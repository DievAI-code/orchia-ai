import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';

import { aiRouter } from '@/services/ai/aiRouter';
import { supabaseService } from '@/services/supabaseService';
import { profileService } from '@/services/profileService';
import { wateringService } from '@/services/wateringService';
import { founderService } from '@/services/founderService';
import { validateNickname } from '@/utils/nicknameValidation';
import { searchOrchidKnowledge, buildOrchidKnowledgeContext, fetchKnowledgeContext, OrchidKnowledge } from '@/services/orchidKnowledgeService';
import type { WateringStatus, WateringLogRow } from '@/types/watering';
import { toOrchidPlant } from '@/services/plantAdapter';
import type { Database } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { siteStatsService, type PublicSiteStats } from '@/services/siteStatsService';
import type { PlantScanRow, CareTaskRow } from '@/services/supabaseService';
type PlantPhotoRow = Database['public']['Tables']['plant_photos']['Row'];
import { OrchidPlant, OrchidCard } from '@/components/OrchidCard';
import { PlantPassport } from '@/components/PlantPassport';
import { HealthRing } from '@/components/HealthRing';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { PeopleList } from '@/components/people/PeopleList';
// M17 premium UX modules
import { Community as M17Community } from '@/components/m17/Community';
import { Marketplace as M17Marketplace } from '@/components/m17/Marketplace';
import { Settings as M17Settings } from '@/components/m17/Settings';
import { SupportScreen } from '@/components/m17/SupportScreen';
import { AdvertisingScreen } from '@/components/m17/AdvertisingScreen';
import { NotificationsScreen } from '@/components/m17/NotificationsScreen';
import { ChatMessage, OrchidAnalysisResult, OrchidIdentificationResult, OrchidScanResult, OrchidTaxonomyReference } from '@/services/ai/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { compressImageFile, prepareDoctorImageFile } from '@/utils/image';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  Flower2,
  Sparkles,
  Stethoscope,
  Calendar,
  BookOpen,
  Dna,
  ShoppingBag,
  User,
  Plus,
  Camera,
  Send,
  Droplet,
  ShieldCheck,
  Search,
  Leaf,
  RefreshCw,
  Zap,
  Check,
  Menu,
  X,
  ChevronLeft,
  Bell,
  MessageSquare,
  LogOut,
  ChevronRight,
  Activity,
  Image as ImageIcon,
  Upload,
  Trash2,
  AlertCircle,
  Wrench,
  CircleUser,
  Settings,
  Lock,
  Info,
  Feather,
  Globe,
  Loader2,
  ImagePlus,
  ClipboardList,
  Droplets,
  Grid2x2,
  ArrowLeft,
  CalendarDays,
  TriangleAlert,
  HeartPulse,
  Settings as SettingsIcon,
  Palette,
  Smartphone,
  BarChart3,
  Gauge,
  Shield,
  Users,
  Heart,
  Megaphone,
  Gem,
  CalendarClock,
} from 'lucide-react';

function confidencePercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  // Accept either normalized fractions (0..1) or percentages (0..100).
  const percent = value >= 0 && value <= 1 ? value * 100 : value;
  return percent >= 0 && percent <= 100 ? Math.round(percent) : null;
}

function cleanHybridName(value: unknown): string {
  if (typeof value !== 'string') return '';
  const cleaned = value.trim().replace(/[()]/g, '').trim();
  if (!cleaned || /^(?:null|undefined|unknown|n\/a|-)$/i.test(cleaned)) return '';
  return cleaned;
}

function readAIError(error: unknown): { code?: string; status?: number | string; message?: string } {
  if (!error || typeof error !== 'object') return {};
  const value = error as Record<string, unknown>;
  const structured = value.structuredError;
  const nested = value.error;
  const structuredRecord = structured && typeof structured === 'object' ? structured as Record<string, unknown> : undefined;
  const nestedRecord = nested && typeof nested === 'object' ? nested as Record<string, unknown> : undefined;
  const code = structuredRecord?.code ?? nestedRecord?.code ?? value.code;
  const status = structuredRecord?.status ?? nestedRecord?.status ?? value.status;
  const message = value.message;
  return {
    code: typeof code === 'string' ? code : undefined,
    status: typeof status === 'number' || typeof status === 'string' ? status : undefined,
    message: typeof message === 'string' ? message : undefined,
  };
}

// Localize automatically-generated diagnostic fallbacks (English) injected by the
// Gemini safety/sanity layer so RU users don't see English strings like
// "Roots were not visible...". UI locale is passed via `t`/`language`.
type LocalizeT = (k: string, vars?: Record<string, unknown>) => string;
interface LocalizeCtx {
  t: LocalizeT;
  language: string;
}
function localizeSign(ctx: LocalizeCtx, sign: string): string {
  const s = (sign || '').trim().toLowerCase();
  if (!s) return sign;
  if (ctx.language === 'ru') {
    if (s.includes('roots were not visible')) return ctx.t('doctor.rootsNotVisible');
    if (s.includes('leaf visibly yellowing')) {
      const m = s.match(/^(\d+)\s*leaf/);
      return ctx.t('doctor.leafYellowing', { count: m ? m[1] : 1 });
    }
    if (s.includes('required automated correction') || s.includes('need re-analysis') || s.includes('repeated analysis'))
      return ctx.t('doctor.correctionRequired');
  }
  return sign;
}

export default function Index() {
  const { t, language } = useTranslation();

  const { user, session, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [siteStats, setSiteStats] = useState<PublicSiteStats | null>(null);

  useEffect(() => {
    let active = true;
    const refreshStats = async () => {
      try {
        const stats = await siteStatsService.getPublicStats();
        if (active) setSiteStats(stats);
      } catch {
        // Keep navigation responsive when aggregate statistics are temporarily unavailable.
      }
    };
    void refreshStats();
    const interval = window.setInterval(() => void refreshStats(), 30_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  // Navigation (variant 6 permanent left sidebar destinations)
  type TabId =
    | 'home'
    | 'collection'
    | 'care'
    | 'scanner'
    | 'identify'
    | 'chat'
    | 'health'
    | 'profile'
    | 'community'
    | 'marketplace'
    | 'journal'
    | 'breeding'
    | 'pricing'
    | 'settings'
    | 'notifications'
    | 'support'
    | 'advertising'
    | 'people';
  const pathTab: Partial<Record<string, TabId>> = {
    '/app': 'home', '/collection': 'collection', '/community': 'community',
    '/marketplace': 'marketplace', '/settings': 'settings', '/people': 'people',
  };
  const [activeTab, setActiveTab] = useState<TabId>(() => pathTab[location.pathname] || 'home');
  const selectTab = (tab: TabId) => {
    setActiveTab(tab);
    const tabPath: Partial<Record<TabId, string>> = {
      home: '/app', collection: '/collection', community: '/community',
      marketplace: '/marketplace', settings: '/settings', people: '/people',
    };
    const nextPath = tabPath[tab];
    if (nextPath && location.pathname !== nextPath) navigate(nextPath);
  };

  // Real user plants (loaded from Supabase, never demo data).
  const [plants, setPlants] = useState<OrchidPlant[]>([]);
  const [collectionLoading, setCollectionLoading] = useState(true);

  // Founder status — resolved server-side (RPC admin_founder_status). Only the
  // two authorized founder emails are granted access; non-founders never see
  // the Founder Console entry in the sidebar.
  const [adminRole, setAdminRole] = useState<'owner' | 'administrator' | 'moderator' | 'user'>('user');

  useEffect(() => {
    if (!user) {
      setAdminRole('user');
      return;
    }
    let active = true;
    founderService
      .getRole()
      .then(({ role }) => {
        if (active) setAdminRole(role);
      })
      .catch(() => {
        if (active) setAdminRole('user');
      });
    return () => {
      active = false;
    };
  }, [user]);

  const loadPlants = useMemo(
    () =>
      async function () {
        setCollectionLoading(true);
        try {
          const rows = await supabaseService.listUserPlants();
          setPlants((rows ?? []).map((r) => toOrchidPlant(r)));
        } catch (e) {
          console.error('[ORCHIA] loadPlants error', e);
          showError(t('error.analysis'));
        } finally {
          setCollectionLoading(false);
        }
      },
    [t]
  );

  useEffect(() => {
    loadPlants();
     
  }, [loadPlants]);

  // Profile display helpers (derived from the authenticated user).
  const displayName =
    (user?.user_metadata?.full_name as string) || user?.email?.split('@')[0] || t('profile.guestName');
  const displayEmail = user?.email || '';
  const initials =
    (displayName
      .split(' ')
      .map((p) => (p[0] || '').toUpperCase())
      .slice(0, 2)
      .join('') || 'OA');

  // ===== Real user profile (profiles table, created by handle_new_user trigger) =====
  const [profileRow, setProfileRow] = useState<Database['public']['Tables']['profiles']['Row'] | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Edit form state
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editVisibility, setEditVisibility] = useState<'public' | 'limited' | 'private'>('limited');
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);

  const profileName = profileRow?.name || displayName;
  const profileNickname = profileRow?.nickname ?? null;
  const welcomeNameMode = profileRow?.welcome_name_mode === 'nickname' ? 'nickname' : 'name';
  const welcomeDisplayName = welcomeNameMode === 'nickname' && profileNickname
    ? `@${profileNickname}`
    : (profileName || profileNickname || user?.email?.split('@')[0] || t('profile.guestName'));
  const profileInitials =
    (profileName
      .split(' ')
      .map((p) => (p[0] || '').toUpperCase())
      .slice(0, 2)
      .join('') || initials || 'OA');

  const loadProfile = useMemo(
    () =>
      async function () {
        if (!user) {
          setProfileRow(null);
          setProfileLoading(false);
          return;
        }
        setProfileLoading(true);
        setProfileError(null);
        try {
          const row = await profileService.getCurrentProfile();
          if (!row) {
            setProfileRow(null);
            setProfileError(t('profile.missingProfile'));
          } else {
            setProfileRow(row);
          }
        } catch (e) {
          console.error('[ORCHIA] loadProfile error', e);
          setProfileError(t('profile.loadFailed'));
        } finally {
          setProfileLoading(false);
        }
      },
    [user, t]
  );

  useEffect(() => {
    loadProfile();
     
  }, [loadProfile, user]);

  const resetEditForm = (row: NonNullable<typeof profileRow>) => {
    setEditName(row.name ?? '');
    setEditNickname(row.nickname ?? '');
    setEditBio(row.bio ?? '');
    setEditVisibility(row.profile_visibility === 'public' || row.profile_visibility === 'private' ? row.profile_visibility : 'limited');
    setNicknameError(null);
  };

  const handleStartEdit = () => {
    if (!profileRow) return;
    resetEditForm(profileRow);
    setIsEditingProfile(true);
  };

  const handleCancelEdit = () => {
    setIsEditingProfile(false);
    setNicknameError(null);
  };

  const handleSaveProfile = async () => {
    if (!profileRow) return;
    setNicknameError(null);

    // Validate nickname via the single reusable helper.
    let nicknameToSave: string | null = null;
    if (editNickname.trim() !== '') {
      const nickResult = validateNickname(editNickname);
      if (nickResult.status === 'ok') {
        nicknameToSave = nickResult.value;
      } else {
        if (nickResult.reason === 'invalid_chars') setNicknameError(t('profile.error.nicknameInvalid'));
        else if (nickResult.reason === 'too_short') setNicknameError(t('profile.error.nicknameTooShort'));
        else if (nickResult.reason === 'too_long') setNicknameError(t('profile.error.nicknameTooLong'));
        return;
      }
    }

    setIsSavingProfile(true);
    try {
      const result = await profileService.updateCurrentProfile({
        name: editName.trim() || null,
        nickname: nicknameToSave,
        bio: editBio.trim() || null,
        avatar_url: profileRow.avatar_url,
        profile_visibility: editVisibility,
      });

      if (result.ok) {
        setProfileRow(result.profile);
        setIsEditingProfile(false);
        showSuccess(t('profile.saved'));
      } else if (result.code === 'nickname_taken') {
        setNicknameError(t('profile.error.nicknameTaken'));
      } else if (result.code === 'missing_profile') {
        setProfileError(t('profile.missingProfile'));
      } else if (result.code === 'unauthenticated') {
        setProfileError(t('profile.loadFailed'));
      } else {
        showError(t('error.generic'));
      }
    } catch {
      showError(t('error.generic'));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user || !profileRow || avatarUploading) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showError(language === 'ru' ? 'Выберите изображение JPG, PNG или WebP.' : 'Choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError(language === 'ru' ? 'Размер фотографии не должен превышать 5 МБ.' : 'The photo must be 5 MB or smaller.');
      return;
    }
    setAvatarUploading(true);
    let uploadedPath: string | null = null;
    try {
      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      uploadedPath = `${user.id}/avatar-${Date.now()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(uploadedPath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type,
      });
      if (uploadError) throw uploadError;
      const { data: publicUrlData } = supabase.storage.from('avatars').getPublicUrl(uploadedPath);
      const result = await profileService.updateCurrentProfile({
        name: profileRow.name,
        nickname: profileRow.nickname,
        bio: profileRow.bio,
        avatar_url: publicUrlData.publicUrl,
        profile_visibility: profileRow.profile_visibility === 'public' || profileRow.profile_visibility === 'private'
          ? profileRow.profile_visibility
          : 'limited',
      });
      if (!result.ok || !result.profile) throw new Error(result.message || 'Profile update failed');
      setProfileRow(result.profile);
      const previousUrl = profileRow.avatar_url || '';
      const previousPath = previousUrl.split('/storage/v1/object/public/avatars/')[1]?.split('?')[0];
      if (previousPath?.startsWith(`${user.id}/`)) {
        await supabase.storage.from('avatars').remove([decodeURIComponent(previousPath)]);
      }
      showSuccess(language === 'ru' ? 'Аватар обновлён.' : 'Profile photo updated.');
    } catch (error) {
      if (uploadedPath) await supabase.storage.from('avatars').remove([uploadedPath]);
      console.error('[ORCHILIFE] avatar upload failed', error);
      showError(language === 'ru' ? 'Не удалось загрузить аватар. Попробуйте ещё раз.' : 'Could not upload the profile photo. Please try again.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user || !profileRow || !profileRow.avatar_url || avatarUploading) return;
    setAvatarUploading(true);
    try {
      const result = await profileService.updateCurrentProfile({
        name: profileRow.name,
        nickname: profileRow.nickname,
        bio: profileRow.bio,
        avatar_url: null,
        profile_visibility: profileRow.profile_visibility === 'public' || profileRow.profile_visibility === 'private'
          ? profileRow.profile_visibility
          : 'limited',
      });
      if (!result.ok || !result.profile) throw new Error(result.message || 'Profile update failed');
      setProfileRow(result.profile);
      const previousPath = profileRow.avatar_url.split('/storage/v1/object/public/avatars/')[1]?.split('?')[0];
      if (previousPath?.startsWith(`${user.id}/`)) {
        await supabase.storage.from('avatars').remove([decodeURIComponent(previousPath)]);
      }
      showSuccess(language === 'ru' ? 'Аватар удалён.' : 'Profile photo removed.');
    } catch (error) {
      console.error('[ORCHILIFE] avatar removal failed', error);
      showError(language === 'ru' ? 'Не удалось удалить аватар.' : 'Could not remove the profile photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const [selectedPlant, setSelectedPlant] = useState<OrchidPlant | null>(null);
  const [selectedPlantIsPublic, setSelectedPlantIsPublic] = useState(true);
  const [isSavingPlantVisibility, setIsSavingPlantVisibility] = useState(false);

  useEffect(() => {
    if (!selectedPlant?.id) return;
    let active = true;
    supabase.from('plants').select('is_public').eq('id', selectedPlant.id).maybeSingle()
      .then(({ data }) => { if (active && data) setSelectedPlantIsPublic(data.is_public); });
    return () => { active = false; };
  }, [selectedPlant?.id]);

  const handleTogglePlantVisibility = async () => {
    if (!selectedPlant || isSavingPlantVisibility) return;
    const nextValue = !selectedPlantIsPublic;
    setIsSavingPlantVisibility(true);
    const { error } = await supabase.from('plants').update({ is_public: nextValue }).eq('id', selectedPlant.id);
    setIsSavingPlantVisibility(false);
    if (error) { showError(t('plant.visibility.saveError')); return; }
    setSelectedPlantIsPublic(nextValue);
    showSuccess(t(nextValue ? 'plant.visibility.publicSaved' : 'plant.visibility.privateSaved'));
  };

  // Open the watering schedule for a specific plant (uses the real plant.id).
  const handleOpenWatering = (p: OrchidPlant) => {
    setSelectedPlant(p);
    navigate(`/watering?plantId=${encodeURIComponent(p.id)}`);
  };

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<OrchidPlant | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // AI monthly limit exhausted modal
  const [limitBlocked, setLimitBlocked] = useState(false);

  const handleDeletePlant = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await supabaseService.deletePlant(deleteTarget.id);
      setPlants((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
      showSuccess(t('collection.deleteSuccess'));
    } catch (e) {
      console.error(e);
      showError(t('founder.actionError'));
    } finally {
      setDeleteBusy(false);
    }
  };

  // Plant details view
  const [detailView, setDetailView] = useState<OrchidPlant | null>(null);
  const openPlant = (p: OrchidPlant) => {
    setSelectedPlant(p);
    setDetailView(p);
  };

  // ===== M22.1 — Plant Growth Memory: real historical records for the selected plant =====
  const [journeyScans, setJourneyScans] = useState<PlantScanRow[]>([]);
  const [journeyPhotos, setJourneyPhotos] = useState<PlantPhotoRow[]>([]);
  const [journeyCareLogs, setJourneyCareLogs] = useState<WateringLogRow[]>([]);
  const [journeyCareTasks, setJourneyCareTasks] = useState<CareTaskRow[]>([]);

  useEffect(() => {
    const id = selectedPlant?.id;
    if (!id) {
      setJourneyScans([]);
      setJourneyPhotos([]);
      setJourneyCareLogs([]);
      setJourneyCareTasks([]);
      return;
    }
    let active = true;
    (async () => {
      const [scansRes, photosRes] = await Promise.all([
        supabase.from('plant_scans').select('*').eq('plant_id', id).order('created_at', { ascending: true }),
        supabase.from('plant_photos').select('*').eq('plant_id', id).order('created_at', { ascending: true }),
      ]);
      const logs = await wateringService.getLogs(id);
      const tasks = await supabaseService.getCareTasks();
      if (!active) return;
      setJourneyScans((scansRes.data as PlantScanRow[] | null) || []);
      setJourneyPhotos((photosRes.data as PlantPhotoRow[] | null) || []);
      setJourneyCareLogs(logs);
      setJourneyCareTasks(tasks.filter((task) => task.plant_id === id));
    })();
    return () => {
      active = false;
    };
  }, [selectedPlant?.id]);

  const [addDetecting, setAddDetecting] = useState(false);

  // Add Orchid — file upload (wizard step 1), downscaled + compressed
  const handleAddUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setAddFromScannerScanId(null);
    setAddScannerResult(null);
    setAddImage(compressed);
  };
  const addFileRef = useRef<HTMLInputElement>(null);
  const handleAddUploadClick = () => addFileRef.current?.click();

  // Add Orchid — botanical identification only. Health assessment belongs to AI Doctor.
  const handleAddDetect = async () => {
    if (!addImage) return;
    setAddDetecting(true);
    try {
      const result = await aiRouter.identifyOrchid(addImage, 'image/jpeg', language);
      const id = result.data;
      if (id.is_orchid === false) {
        setAddScannerResult(null);
        showError(id.reason || (language === 'ru' ? 'На фото не удалось подтвердить орхидею.' : 'The photo does not show a confirmed orchid.'));
        return;
      }
      setAddScannerResult(id);
      const namedRank = id.cultivar || id.grex || id.hybrid || id.variety || '';
      const scientificName = [id.genus, id.species].filter(Boolean).join(' ').trim();
      setAddDetected({
        species: id.species || '',
        genus: id.genus || '',
        variety: namedRank,
        confidence: id.confidence,
        uncertainty: id.uncertainty,
      });
      setAddInfo((v) => ({
        ...v,
        species: scientificName,
        genus: id.genus || '',
        variety: namedRank,
      }));
      showSuccess(t('add.aiDetected'));
    } catch (err: unknown) {
      const { code, status, message } = readAIError(err);
      if (code === 'LIMIT_REACHED' || status === 429) {
        setLimitBlocked(true);
        return;
      }
      showError(message || t('error.analysis'));
    } finally {
      setAddDetecting(false);
    }
  };

  // Add Orchid — save to the user's real collection
  const handleAddSave = async () => {
    if (!addInfo.name.trim()) {
      showError(t('add.name'));
      return;
    }
    setAddSaving(true);
    try {
      const created = await supabaseService.createPlant({
        name: addInfo.name.trim(),
        species: addInfo.species.trim() || null,
        variety: addInfo.variety.trim() || null,
        genus: addInfo.genus.trim() || null,
        acquired_at: addInfo.acquired || null,
        cover_image_url: addImage || null,
        health_score: addDetected?.health_score ?? null,
        health_status: addDetected?.health_status ?? 'unknown',
        bloom_status: 'resting',
        notes:
          [addInfo.location, addInfo.potSize, addInfo.substrate, addInfo.notes].filter(Boolean).join(' · ') || null,
      });
      if (!created) throw new Error('create_failed');
      if (addFromScannerScanId) {
        try { await supabaseService.linkScannerResultToPlant(addFromScannerScanId, created.id); }
        catch (linkError) { console.warn('[OrchiLife] Could not attach Scanner result to plant passport', linkError); showError(language === 'ru' ? 'Растение добавлено, но скан не удалось прикрепить к паспорту.' : 'Plant added, but the Scanner result could not be attached to its passport.'); }
      } else if (addScannerResult) {
        try {
          const imagePath = addImage ? await supabaseService.uploadScanHistoryImage(addImage) : null;
          await supabaseService.saveScannerResult({ plant_id: created.id, image_url: imagePath, scan_result: addScannerResult });
        } catch (saveError) {
          console.warn('[OrchiLife] Could not save Scanner identification to the new plant passport', saveError);
          showError(language === 'ru' ? 'Растение добавлено, но ботаническую историю не удалось сохранить.' : 'Plant added, but botanical history could not be saved.');
        }
      }
      setAddFromScannerScanId(null);
      setAddScannerResult(null);
      setPlants((prev) => [toOrchidPlant(created), ...prev]);
      setShowAddWizard(false);
      setAddStep(1);
      setAddImage(null);
      setAddInfo({ name: '', species: '', variety: '', genus: '', acquired: '', location: '', potSize: '', substrate: '', notes: '' });
      setAddDetected(null);
      setActiveTab('collection');
      showSuccess(t('add.saved', { name: created.name }));
    } catch (e) {
      console.error(e);
      showError(t('founder.actionError'));
    } finally {
      setAddSaving(false);
    }
  };


  // Add Orchid wizard state
  const [showAddWizard, setShowAddWizard] = useState(false);
  const [addStep, setAddStep] = useState<1 | 2 | 3>(1);
  const [addImage, setAddImage] = useState<string | null>(null);
  const [addInfo, setAddInfo] = useState({
    name: '',
    species: '',
    variety: '',
    genus: '',
    acquired: '',
    location: '',
    potSize: '',
    substrate: '',
    notes: '',
  });
  const [addScannerResult, setAddScannerResult] = useState<OrchidIdentificationResult | null>(null);
  const [addDetected, setAddDetected] = useState<{
    species?: string;
    genus?: string;
    variety?: string;
    health_score?: number;
    health_status?: 'healthy' | 'attention' | 'critical';
    confidence?: number;
    uncertainty?: string;
    detected_signs?: string[];
    recommendations?: string[];
    follow_up_days?: number;
  } | null>(null);
  const [addSaving, setAddSaving] = useState(false);


  // AI Doctor State
  const [scanImage, setScanImage] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanResult, setScanResult] = useState<OrchidAnalysisResult | null>(null);
  const [scanReferences, setScanReferences] = useState<OrchidTaxonomyReference[]>([]);
  const [idResult, setIdResult] = useState<OrchidIdentificationResult | null>(null);
  // M13 — ORCHID GATE (is this an orchid?) result and the safe non-orchid fallback UI.
  const [gateDenied, setGateDenied] = useState(false);

  // Curated ORCHIA Knowledge Base enrichment for the identified orchid (M6.3).
  const [scanKnowledge, setScanKnowledge] = useState<string | null>(null);

  // ===== M16 — AI Doctor consultation (multi-photo + description + follow-up) =====
  const [doctorPhotos, setDoctorPhotos] = useState<string[]>([]);
  const [doctorDescription, setDoctorDescription] = useState('');
  const [doctorPlantId, setDoctorPlantId] = useState<string>('');
  const [doctorLoading, setDoctorLoading] = useState(false);
  const [doctorsGateDenied, setDoctorsGateDenied] = useState(false);
  const [doctorResult, setDoctorResult] = useState<OrchidScanResult | null>(null);
  const [doctorHistory, setDoctorHistory] = useState<PlantScanRow[]>([]);
  const [doctorHistoryLoading, setDoctorHistoryLoading] = useState(false);
  // Follow-up conversational AI Doctor within the active consultation context.
  const [doctorMsgs, setDoctorMsgs] = useState<ChatMessage[]>([]);
  const [doctorMsgInput, setDoctorMsgInput] = useState('');
  const [doctorMsgLoading, setDoctorMsgLoading] = useState(false);
  const MAX_DOCTOR_PHOTOS = 5;
  // AI Scanner: botanical identification with a five-item standalone history.
  const [scannerImage, setScannerImage] = useState<string | null>(null);
  const [scannerCurrentRecordId, setScannerCurrentRecordId] = useState<string | null>(null);
  const [addFromScannerScanId, setAddFromScannerScanId] = useState<string | null>(null);
  const [scannerLoading, setScannerLoading] = useState(false);
  const [scannerResult, setScannerResult] = useState<OrchidIdentificationResult | null>(null);
  const [scannerHistory, setScannerHistory] = useState<PlantScanRow[]>([]);
  const [scannerHistoryLoading, setScannerHistoryLoading] = useState(false);
  const refreshScannerHistory = async () => {
    if (!user) return;
    setScannerHistoryLoading(true);
    try { setScannerHistory(await supabaseService.getScannerHistory()); }
    catch { showError(language === 'ru' ? 'Не удалось загрузить историю' : 'Could not load history'); }
    finally { setScannerHistoryLoading(false); }
  };
  const handleScannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setScannerImage(await compressImageFile(file)); setScannerResult(null); }
    catch { showError(language === 'ru' ? 'Не удалось подготовить фото' : 'Could not prepare photo'); }
    finally { e.target.value = ''; }
  };
  const handleRunScanner = async () => {
    if (!scannerImage || !scannerImage.startsWith('data:')) return;
    setScannerLoading(true);
    setScannerCurrentRecordId(null);
    try {
      const response = await aiRouter.identifyOrchid(scannerImage, 'image/jpeg', language);
      setScannerResult(response.data);
      if (response.data.is_orchid === false) {
        showError(response.data.reason || (language === 'ru' ? 'На фото не удалось подтвердить орхидею.' : 'The photo does not show a confirmed orchid.'));
        return;
      }
      try {
        const path = await supabaseService.uploadScanHistoryImage(scannerImage);
        const saved = await supabaseService.saveScannerResult({ image_url: path, scan_result: response.data });
        if (saved) setScannerCurrentRecordId(saved.id);
        await refreshScannerHistory();
      } catch (historyError) {
        console.warn('[OrchiLife] Scanner history save failed', historyError);
        showError(language === 'ru' ? 'Распознавание завершено, но история не сохранена.' : 'Identification completed, but history could not be saved.');
      }
    } catch (err: unknown) {
      const info = readAIError(err);
      if (info.code === 'LIMIT_REACHED' || info.status === 429) setLimitBlocked(true);
      else showError(info.message || t('error.analysis'));
    } finally { setScannerLoading(false); }
  };
  const handleAddScannerResultToCollection = async () => {
    if (!scannerResult || scannerResult.is_orchid === false || !scannerImage) return;
    let imageData = scannerImage;
    if (!imageData.startsWith('data:')) {
      try {
        const response = await fetch(imageData);
        if (!response.ok) throw new Error('scanner_history_image_unavailable');
        const blob = await response.blob();
        imageData = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(new Error('scanner_history_image_read_failed'));
          reader.readAsDataURL(blob);
        });
        if (!imageData.startsWith('data:')) throw new Error('scanner_history_image_conversion_failed');
      } catch {
        showError(language === 'ru' ? 'Не удалось подготовить фотографию из истории. Обновите историю и повторите.' : 'Could not prepare the photo from history. Refresh the history and try again.');
        return;
      }
    }
    const namedRank = scannerResult.cultivar || scannerResult.grex || scannerResult.hybrid || scannerResult.variety || '';
    const scientificName = [scannerResult.genus, scannerResult.species].filter(Boolean).join(' ').trim();
    setAddImage(imageData);
    setAddScannerResult(scannerResult);
    setAddInfo((value) => ({ ...value, name: scientificName || (language === 'ru' ? 'Моя орхидея' : 'My orchid'), species: scientificName, genus: scannerResult.genus || '', variety: namedRank }));
    setAddDetected({ genus: scannerResult.genus || '', species: scannerResult.species || '', variety: namedRank, confidence: scannerResult.confidence, uncertainty: scannerResult.uncertainty });
    setShowAddWizard(true);
    setAddFromScannerScanId(scannerCurrentRecordId);
    setAddStep(1);
  };
  useEffect(() => {
    if (activeTab !== 'identify' || !user) return;
    void refreshScannerHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, user]);


  useEffect(() => {
    let active = true;
    if (activeTab !== 'scanner' || !user) return;
    setDoctorHistoryLoading(true);
    supabaseService.getScanHistory(30)
      .then((rows) => { if (active) setDoctorHistory(rows); })
      .catch((error) => console.warn('[OrchiLife] AI Doctor history load failed', error))
      .finally(() => { if (active) setDoctorHistoryLoading(false); });
    return () => { active = false; };
  }, [activeTab, user]);

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: '1',
      role: 'assistant',
      content: t('chat.welcome'),
      timestamp: new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  // Care Reminders (real watering schedules for all user plants)
  const [careSchedules, setCareSchedules] = useState<
    Array<{ plant: OrchidPlant; next_watering_at: string | null }>
  >([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const schedules = await wateringService.getSchedules();
        const map = new Map(plants.map((p) => [p.id, p]));
        setCareSchedules(
          schedules
            .filter((s) => s.reminder_enabled && s.next_watering_at)
            .map((s) => ({ plant: map.get(s.plant_id), next_watering_at: s.next_watering_at }))
            .filter((x): x is { plant: OrchidPlant; next_watering_at: string } => !!x.plant)
        );
      } catch (e) {
        console.warn('[ORCHIA] care reminders', e);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, plants.length]);


  // Search filter
  const [searchQuery, setSearchQuery] = useState('');
  const [collectionFilter, setCollectionFilter] = useState<'all' | 'healthy' | 'attention' | 'care'>('all');

  // Favorites — client-side only (no schema change). Persisted in localStorage per user.
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('orchia:favorites') || '[]');
    } catch {
      return [];
    }
  });
  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('orchia:favorites', JSON.stringify(next));
      } catch { /* ignore quota/private-mode errors */ }
      return next;
    });
  };
  const handleToggleFavorite = (plant: OrchidPlant) => toggleFavorite(plant.id);
  // Handle Photo Upload (downscaled + compressed before sending to Gemini)
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageFile(file);
    setScanImage(compressed);
  };

  // AI monthly limit gate — server-authoritative check-and-increment via RPC.
  // Returns false (and blocks the action) when the free monthly limit is exhausted.
  // Run AI Doctor Analysis
  const handleAnalyzeOrchid = async () => {
    if (!scanImage) {
      showError(t('doctor.uploadPrompt'));
      return;
    }
    // The monthly AI scan limit is checked & incremented atomically SERVER-SIDE
    // by the gemini-proxy edge function (consume_ai_usage with p_action='scan')
    // BEFORE the image is sent to the model. So no separate client-side
    // reservation here — doing both would double-charge the scan quota.
    setScanLoading(true);
    setScanReferences([]);
    const toastId = showLoading(t('doctor.analyzing'));
    try {
      // M13 two-stage pipeline in ONE edge-function call (one 'scan' usage):
      // Stage 1 = ORCHID GATE (is it an orchid?), Stage 2 = full diagnostic (only if orchid).
      // M23.3 — reference Knowledge Base context when a real species is known
      // (e.g. scan launched from a selected collection plant). FAIL-OPEN: absent
      // species/description → null → pipeline runs exactly as before.
      const scanKnowledge = await fetchKnowledgeContext({
        species: selectedPlant?.species,
        language: (language === 'ru' ? 'ru' : 'en'),
      });
      const scanRes = await aiRouter.scanOrchidWithGate(scanImage, 'image/jpeg', language, scanKnowledge ?? undefined);
      const gate = scanRes.data.gate;
      setGateDenied(false);

      if (!gate.is_orchid) {
        // NOT an orchid → stop. No identification, no health analysis, no KB.
        setScanResult(null);
        setIdResult(null);
        setScanReferences([]);
        setScanKnowledge(null);
        setGateDenied(true);
        dismissToast(toastId);
        showSuccess(t('doctor.notOrchidTitle'));
        return;
      }

      if (!scanRes.data.scan) {
        showError(t('error.analysis'));
        dismissToast(toastId);
        return;
      }

      setScanResult(scanRes.data.scan.analysis);
      setIdResult(scanRes.data.scan.identification);
      setScanReferences(scanRes.data.scan.reference_sources ?? []);

      // Retrieval layer (fail-open): enrich the diagnosed orchid with curated
      // care/problems knowledge from the ORCHIA Knowledge Base. Never breaks the flow.
      let kbContext: string | null = null;
      try {
        const identified = (scanRes.data.scan.identification?.genus || '') + ' ' + (scanRes.data.scan.identification?.species || '');
        const kb = await searchOrchidKnowledge(identified.trim());
        if (kb) kbContext = buildOrchidKnowledgeContext(kb, language);
      } catch {
        kbContext = null;
      }
      setScanKnowledge(kbContext);

      dismissToast(toastId);
      showSuccess(t('doctor.scanSuccess', { score: scanRes.data.scan.analysis.health_score }));
    } catch (err: unknown) {
      dismissToast(toastId);
      // The edge function returns 429 / LIMIT_REACHED when the monthly scan
      // quota is exhausted — show the existing limit modal (with a link to /premium)
      // instead of a generic error. The image is NOT sent to the model in that case.
      const { code, status, message } = readAIError(err);
      if (code === 'LIMIT_REACHED' || status === 429) {
        setLimitBlocked(true);
        return;
      }
      showError(message || t('error.analysis'));
    } finally {
      setScanLoading(false);
    }
  };

  // ===== M16 — AI Doctor multi-photo consultation =====
  const doctorSelectedPlant = useMemo(
    () => (doctorPlantId ? plants.find((p) => p.id === doctorPlantId) ?? null : null),
    [doctorPlantId, plants]
  );

  const handleDoctorPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = MAX_DOCTOR_PHOTOS - doctorPhotos.length;
    if (remaining <= 0) {
      showError(t('doctor.maxPhotos'));
      return;
    }
    const toProcess = files.slice(0, remaining);
    try {
      // Normalize every input (including already-small iPhone HEIC/HEIF photos)
      // to JPEG and enforce the 1280px/quality budget before it enters state.
      const results = await Promise.all(toProcess.map((f) => prepareDoctorImageFile(f)));
      setDoctorPhotos((prev) => [...prev, ...results].slice(0, MAX_DOCTOR_PHOTOS));
    } catch {
      showError(language === 'ru'
        ? 'Не удалось подготовить фото. Сохраните снимок как JPG и попробуйте снова.'
        : 'Could not prepare this photo. Save it as JPG and try again.');
    } finally {
      e.target.value = '';
    }
  };

  const handleDoctorRemovePhoto = (index: number) => {
    setDoctorPhotos((prev) => prev.filter((_, i) => i !== index));
    setDoctorResult(null);
  };

  const handleRunDoctor = async () => {
    if (!doctorPhotos.length) {
      showError(t('doctor.photoRequired'));
      return;
    }
    setDoctorLoading(true);
    setDoctorsGateDenied(false);
    setDoctorResult(null);
    const toastId = showLoading(t('doctor.multiAnalyzing'));
    try {
      const images = doctorPhotos.map((b64) => ({
        base64: b64,
        mimeType: 'image/jpeg',
      }));
      // Leave headroom for prompts and JSON framing under the 10 MB Edge limit.
      if (images.reduce((total, image) => total + image.base64.length, 0) > 7_000_000) {
        dismissToast(toastId);
        showError(language === 'ru'
          ? 'Фотографии слишком большие. Уменьшите количество снимков и повторите анализ.'
          : 'The photos are too large. Remove one or more photos and try again.');
        return;
      }
      const consult = {
        userDescription: doctorDescription || undefined,
        plant: doctorSelectedPlant
          ? {
              id: doctorSelectedPlant.id,
              name: doctorSelectedPlant.name,
              species: doctorSelectedPlant.species,
              genus: doctorSelectedPlant.genus,
            }
          : undefined,
      };
      // M23.2 — retrieve reference Knowledge Base context (FAIL-OPEN: when the KB
      // is unavailable/empty or the retrieval errors, we simply pass null and the
      // existing AI Doctor pipeline runs exactly as before).
      // Knowledge retrieval is optional: never let a slow KB request block photo diagnosis.
      const knowledgePromise = fetchKnowledgeContext({
        species: consult.plant?.species,
        symptoms: consult.userDescription,
        language: (language === 'ru' ? 'ru' : 'en'),
      }).catch(() => null);
      const knowledgeContext = await Promise.race([
        knowledgePromise,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 5000)),
      ]);
      const res = await aiRouter.scanOrchidWithGateMulti(images, language, consult, knowledgeContext ?? undefined);
      const gate = res.data.gate;
      if (!gate.is_orchid) {
        setDoctorResult(null);
        setDoctorsGateDenied(true);
        setDoctorMsgs([]);
        dismissToast(toastId);
        showSuccess(t('doctor.notOrchidTitle'));
        return;
      }
      if (!res.data.scan) {
        dismissToast(toastId);
        showError(t('error.analysis'));
        return;
      }
      setDoctorResult(res.data.scan);
      setDoctorMsgs([]);

      // Save every successful Doctor scan, even when it is not linked to a collection plant.
      // Photo storage is private and best-effort: a storage hiccup must not discard the diagnosis.
      let imagePath: string | null = null;
      try {
        imagePath = await supabaseService.uploadScanHistoryImage(doctorPhotos[0]);
      } catch (imageError) {
        console.warn('[OrchiLife] AI Doctor photo archive failed; saving result without thumbnail', imageError);
      }
      const saved = await supabaseService.saveScanResult({
        plant_id: consult.plant?.id ?? null,
        image_url: imagePath,
        scan_type: 'ai_doctor',
        health_score: res.data.scan.analysis.health_score,
        status: res.data.scan.analysis.overall_status,
        analysis: res.data.scan.analysis,
        recommendations: res.data.scan.analysis.recommendations,
        risk_level: res.data.scan.analysis.risk_level,
        scan_result: res.data.scan,
      });
      if (saved) {
        try {
          setDoctorHistory(await supabaseService.getScanHistory(30));
        } catch (historyError) {
          console.warn('[OrchiLife] AI Doctor history refresh failed', historyError);
        }
        showSuccess(language === 'ru' ? 'Результат сохранён в истории сканирований' : 'Result saved to scan history');
      } else {
        dismissToast(toastId);
        showError(language === 'ru'
          ? 'Диагноз готов, но сохранить его в истории не удалось'
          : 'Diagnosis is ready, but it could not be saved to history');
      }
    } catch (err: unknown) {
      dismissToast(toastId);
      const { code, status, message } = readAIError(err);
      if (code === 'LIMIT_REACHED' || status === 429) {
        setLimitBlocked(true);
        return;
      }
      showError(message || t('error.analysis'));
    } finally {
      setDoctorLoading(false);
    }
  };


  // Follow-up AI Doctor consultation in the context of the current plant photos + previous analysis.
  const handleDoctorFollowUp = async (customText?: string) => {
    const text = customText || doctorMsgInput;
    if (!text.trim() || doctorMsgLoading) return;
    const plant = doctorSelectedPlant;
    const timeFmt = (lang: string) => new Date().toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `doc-u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: timeFmt(language),
    };
    const updated = [...doctorMsgs, userMsg];
    setDoctorMsgs(updated);
    setDoctorMsgInput('');
    setDoctorMsgLoading(true);
    try {
      const prevAnalysis = doctorResult?.analysis;
      const planContext = plant
        ? {
            name: plant.name,
            species: plant.species || plant.genus || 'Orchid',
            genus: plant.genus || '',
            notes: plant.notes || '',
            health_status: prevAnalysis?.overall_status || 'unknown',
            health_score: prevAnalysis?.health_score || 0,
          }
        : {
            name: doctorResult?.identification?.genus || 'Orchid',
            species: doctorResult?.identification?.species || '',
            genus: doctorResult?.identification?.genus || '',
            health_status: prevAnalysis?.overall_status || 'unknown',
            health_score: prevAnalysis?.health_score || 0,
          };
      const systemNote =
        `The user is asking a FOLLOW-UP question about the same orchid they previously analyzed. ` +
        `Previous analysis: overall_status=${planContext.health_status}, health_score=${planContext.health_score}. ` +
        `Visually confirmed signs earlier: ${JSON.stringify(prevAnalysis?.detected_signs || [])}. ` +
        `User description: ${doctorDescription || '(none)'}. ` +
        `Answer in the context of this plant and the earlier findings, and only about the specific question.`;
      const chatMessages: ChatMessage[] = [
        { id: 'sys', role: 'assistant', content: systemNote },
        ...updated,
      ];
      const assistantId = `doc-a-${Date.now()}`;
      setDoctorMsgs((prev) => [...prev, {
        id: assistantId, role: 'assistant', content: '', timestamp: timeFmt(language),
      }]);
      const res = await aiRouter.chat(chatMessages, planContext, language, (chunk, replace) => {
        setDoctorMsgs((prev) => prev.map((message) =>
          message.id === assistantId ? { ...message, content: replace ? chunk : message.content + chunk } : message
        ));
      });
      setDoctorMsgs((prev) => prev.map((message) =>
        message.id === assistantId ? { ...message, content: res.data || message.content } : message
      ));
    } catch (err: unknown) {
      const { code, status } = readAIError(err);
      if (code === 'LIMIT_REACHED' || status === 429) {
        setLimitBlocked(true);
        return;
      }
      setDoctorMsgs((prev) => [...prev, {
        id: `doc-e-${Date.now()}`,
        role: 'assistant',
        content: t('error.analysis'),
        timestamp: '',
      }]);
    } finally {
      setDoctorMsgLoading(false);
    }
  };


  // Send Chat Message
  const handleSendMessage = async (customPrompt?: string) => {
    const text = customPrompt || chatInput;
    if (!text.trim() || chatLoading) return;

    // The monthly AI chat limit is checked & incremented atomically SERVER-SIDE
    // by the gemini-proxy edge function (consume_ai_usage with p_action='chat')
    // BEFORE the request reaches the model. The client does NOT consume here —
    // doing both would double-charge the chat quota. When the limit is exceeded
    // the edge function returns 429/LIMIT_REACHED, which is handled below.

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
    };

    const newMsgs = [...messages, userMsg];
    const assistantId = (Date.now() + 1).toString();
    setMessages([...newMsgs, {
      id: assistantId, role: 'assistant', content: '',
      timestamp: new Date().toLocaleTimeString(language === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }),
    }]);
    setChatInput('');
    setChatLoading(true);

    try {
      // Send only the last 10 messages to reduce input tokens (UI history stays full).
      const chatWindow = newMsgs.slice(-10);

      // Retrieval layer (fail-open): enrich the chat with ORCHIA Knowledge Base
      // when the question concerns an orchid. Errors never break the chat flow.
      let orchidKnowledge: string | undefined;
      const knowledgeStartedAt = performance.now();
      let knowledgeSearchEnabled = false;
      try {
        // Skip multi-step knowledge-base retrieval for greetings and general questions.
        // Retrieve curated orchid facts only when a plant is selected or the message
        // is clearly about orchid care, keeping unrelated chat responsive.
        const needsOrchidKnowledge = Boolean(selectedPlant?.species) ||
          /орхиде|orchid|phalaenopsis|phal\b|dendrobium|cattleya|vanda|oncidium|paphiopedilum|корн|лист|цвет|бутон|полив|субстрат|гни|пятн|вредител|удобрен|пересад|влажност|температур|root|leaf|bloom|flower|watering|substrate|rot|pest|fertiliz|repot|humidity/i.test(text);
        knowledgeSearchEnabled = needsOrchidKnowledge;
        if (needsOrchidKnowledge) {
          const searchTerm = selectedPlant?.species || text.trim();
          const kb = await searchOrchidKnowledge(searchTerm);
          if (kb) orchidKnowledge = buildOrchidKnowledgeContext(kb, language);
        }
      } catch {
        orchidKnowledge = undefined;
      }
      // Safe performance telemetry only: no prompt, user text, or account data.
      console.info(
        `[ORCHILIFE AI] knowledge retrieval ms=${Math.round(performance.now() - knowledgeStartedAt)} enabled=${knowledgeSearchEnabled} found=${Boolean(orchidKnowledge)}`
      );

      const response = await aiRouter.chat(
        chatWindow,
        {
          name: selectedPlant?.name || t('profile.name'),
          species: selectedPlant?.species || 'Orchid',
          health_status: selectedPlant?.health_status || 'healthy',
          health_score: selectedPlant?.health_score ?? 75,
          orchidKnowledge,
        },
        language,
        (chunk, replace) => {
          setMessages((prev) => prev.map((message) =>
            message.id === assistantId ? { ...message, content: replace ? chunk : message.content + chunk } : message
          ));
        }
      );

      setMessages((prev) => prev.map((message) =>
        message.id === assistantId ? { ...message, content: response.data || message.content } : message
      ));
    } catch (err: unknown) {
      // The edge function returns 429 / LIMIT_REACHED when the monthly chat quota
      // is exhausted — show the existing limit modal (with a link to /premium)
      // instead of a generic error. The request is NOT sent to the model in that case.
      const { code, status, message } = readAIError(err);
      if (code === 'LIMIT_REACHED' || status === 429) {
        setLimitBlocked(true);
        return;
      }
      showError(message || t('error.answer'));
    } finally {
      setChatLoading(false);
    }
  };

  // M17 Information Architecture — grouped destinations with section labels.
  const navGroups: { section: string | null; items: { id: TabId; label: string; icon: typeof Home; badge?: string; route?: string }[] }[] = [
    // MAIN
    {
      section: t('m17.groupMain'),
      items: [
        { id: 'home', label: t('nav.home'), icon: Home },
        { id: 'community', label: t('nav.community'), icon: Users },
        { id: 'collection', label: t('nav.collection'), icon: Flower2 },
        { id: 'care', label: t('nav.care'), icon: Calendar },
        { id: 'chat', label: t('nav.chat'), icon: Sparkles },
        { id: 'identify', label: language === 'ru' ? 'AI Сканер' : 'AI Scanner', icon: Camera, badge: 'AI' },
        { id: 'scanner', label: t('nav.doctor'), icon: Stethoscope, badge: 'AI' },
      ],
    },
    // COMMUNITY
    {
      section: t('m17.groupCommunity'),
      items: [
        { id: 'chat', label: t('nav.messages'), icon: MessageSquare, route: '/messages' },
        { id: 'notifications', label: t('nav.notifications'), icon: Bell },
      ],
    },
    // DISCOVER
    {
      section: t('m17.groupDiscover'),
      items: [
        { id: 'marketplace', label: t('nav.marketplace'), icon: ShoppingBag },
        { id: 'people', label: t('nav.people'), icon: Users, route: '/people' },
      ],
    },
    // SYSTEM
    {
      section: t('m17.groupSystem'),
      items: [
        { id: 'profile', label: t('nav.profile'), icon: User },
        { id: 'settings', label: t('nav.settings'), icon: SettingsIcon },
      ],
    },
  ];

  const mobileNav: { id: TabId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'collection', label: t('nav.collection'), icon: Flower2 },
    { id: 'people', label: t('nav.people'), icon: Users },
    { id: 'identify', label: language === 'ru' ? 'Сканер' : 'Scanner', icon: Camera },
    { id: 'scanner', label: t('nav.doctor'), icon: Stethoscope },
    { id: 'community', label: t('nav.community'), icon: Users },
    { id: 'settings', label: t('nav.settings'), icon: SettingsIcon },
  ];

  const quickChatPrompts = [
    t('chat.prompt1'),
    t('chat.prompt2'),
    t('chat.prompt3'),
    t('chat.prompt4'),
    t('chat.prompt5'),
  ];

  const filteredPlants = plants.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.species.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) return false;
    if (collectionFilter === 'healthy') return (p.health_score || 0) >= 80;
    if (collectionFilter === 'attention') return (p.health_score || 0) < 80;
    if (collectionFilter === 'care') return !!p.next_care && new Date(p.next_care) >= new Date();
    return true;
  });


  // ---- M20 Daily Experience (real data only, no fake events) ----
  const dailyAttention = plants.filter((p) => (p.health_score || 0) < 80);
  const dailyUpcoming = plants
    .map((p) => ({ plant: p, date: p.next_care ? new Date(p.next_care) : null }))
    .filter((x): x is { plant: OrchidPlant; date: Date } => !!x.date && x.date.getTime() >= Date.now() && !isNaN(x.date.getTime()))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const dailyAnalyses = plants
    .map((p) => ({ plant: p, date: p.last_analysis ? new Date(p.last_analysis) : null }))
    .filter((x): x is { plant: OrchidPlant; date: Date } => !!x.date && !isNaN(x.date.getTime()))
    .sort((a, b) => b.date.getTime() - a.date.getTime());
  const dailyFavorites = plants.filter((p) => favoriteIds.includes(p.id));
  const dailyHasActivity =
    dailyAttention.length > 0 ||
    dailyUpcoming.length > 0 ||
    dailyAnalyses.length > 0 ||
    dailyFavorites.length > 0;
  const formatCareDay = (d: Date) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diffDays = Math.round((d.getTime() - startOfToday) / 86400000);
    if (diffDays <= 0) return t("dash.upcomingToday");
    if (diffDays === 1) return t("dash.upcomingTomorrow");
    return t("dash.upcomingDays", { days: diffDays });
  };

  return (
    <div className="min-h-screen orchia-botanical-space text-slate-900 dark:text-slate-100 flex flex-col md:flex-row antialiased herb-dashboard-shell">

      {/* Desktop Sidebar Navigation */}
      <aside className="hidden md:flex flex-col w-64 lg:w-72 orch-glass herb-dashboard-sidebar border-r border-white/10 p-6 z-20 shrink-0 h-screen sticky top-0 justify-between">
        <div className="space-y-6">
          {/* Brand Logo & Language Switcher */}
          <div className="flex items-center justify-between px-2 pt-1">
            <OrchiaLogo size="md" animate="bloom" />
            <LanguageSwitcher />
          </div>

          {/* Navigation Links (grouped) */}
          <nav className="space-y-5" aria-label={t('m17.groupMain')}>
            {navGroups.map((group, gi) => (
              <div key={gi}>
                {group.section && (
                  <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {group.section}
                  </p>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    if (item.route) {
                      return (
                        <Link
                          key={item.id}
                          to={item.route}
                          className="group w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium text-slate-400 hover:text-slate-100 hover:bg-white/5 transition-all"
                        >
                          <Icon className="w-[18px] h-[18px] text-slate-500 group-hover:text-[var(--orchia-copper)]" />
                          <span className="flex-1 text-left">{item.label}</span>
                        </Link>
                      );
                    }
                    return (
                      <button
                        key={item.id}
                        onClick={() => selectTab(item.id as TabId)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`group w-full flex items-center gap-3 px-3.5 py-2.5 rounded-sm text-sm font-medium transition-all ${
                          isActive
                            ? 'orch-nav-active herb-dashboard-nav-active text-white font-semibold'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                        }`}
                      >
                        <Icon className={`w-[18px] h-[18px] transition-colors ${isActive ? 'text-[var(--orchia-copper)]' : 'text-slate-500 group-hover:text-slate-300'}`} />
                        <span className="flex-1 text-left">{item.label}</span>
                        {item.badge && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-orchia-purple/30 text-orchia-pink border border-orchia-purple/40">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-3 pt-6 border-t border-white/10">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs space-y-2">
            <div className="flex items-center gap-2 text-white font-bold">
                <OrchiaLogo size="sm" animate="bloom" />
              <span>{t('app.name')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 px-2">
            <span className="text-[10px] text-slate-600 font-mono">v2.0</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-h-screen pb-24 md:pb-8 z-10 overflow-y-auto">
        <header className="orchilife-header">
          <span className="brand-tagline">{t('app.tagline')}</span>
          <div className="header-actions">
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-400/5 px-2.5 py-1 text-[10px] text-slate-300 sm:text-xs"
              aria-label={language === 'ru' ? 'Пользователей онлайн' : 'Users online'}
              title={language === 'ru' ? 'Сейчас на сайте' : 'Online now'}
              aria-live="polite"
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
              <span className="tabular-nums">{siteStats ? siteStats.onlineUsers.toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US') : '—'}</span>
              <span>{language === 'ru' ? 'онлайн' : 'online'}</span>
            </div>
            <details className="orchilife-menu md:hidden">
              <summary className="orchilife-icon-button" aria-label={t('m17.groupMain')}><Menu className="h-5 w-5" /></summary>
              <nav aria-label={t('m17.groupMain')}>
                {navGroups.flatMap(group => group.items).filter(i => i.id !== 'settings').map(item => (
                  item.route
                    ? <Link key={`${item.id}-${item.route}`} to={item.route} className="herb-nav-item">{item.label}</Link>
                    : <button key={item.id} type="button" className="herb-nav-item" onClick={(event) => {
                        selectTab(item.id);
                        event.currentTarget.closest('details')?.removeAttribute('open');
                      }}>{item.label}</button>
                ))}
              </nav>
            </details>
            <LanguageSwitcher />
            <button type="button" className="orchilife-icon-button" onClick={() => selectTab('notifications')} aria-label={t('nav.notifications')}><Bell className="h-5 w-5" /></button>
            <button type="button" className="orchilife-icon-button hidden md:inline-flex" onClick={() => selectTab('settings')} aria-label={t('nav.settings')}><SettingsIcon className="h-5 w-5" /></button>
            <button type="button" className="orchilife-icon-button" onClick={() => selectTab('profile')} aria-label={t('nav.profile')}><User className="h-5 w-5" /></button>
          </div>
        </header>
        <div className="orch-page max-w-6xl mx-auto p-4 sm:p-6 md:p-10 space-y-8">

          {/* Top Mobile Bar */}
          <div className="md:hidden flex items-center justify-between py-2 border-b border-slate-200/60 dark:border-slate-800">
            <OrchiaLogo size="sm" animate="bloom" />
            <div className="flex items-center gap-2">
              <LanguageSwitcher />
              <Button
                size="sm"
                onClick={() => setActiveTab('identify')}
                className="orchia-gradient-btn rounded-full text-xs font-semibold px-3 h-8 flex items-center gap-1"
              >
                <Camera className="w-3.5 h-3.5" /> {t('home.scanOrchid')}
              </Button>
            </div>
          </div>

          {/* ========================================================
              TAB 1: HOME DASHBOARD
             ======================================================== */}
          {activeTab === 'home' && (
            <div className="space-y-8 animate-in fade-in-50 duration-300">

              {/* Hero Banner — digital garden */}
              <div className="relative rounded-xl overflow-hidden orchid-hero orch-panel border border-[var(--orchia-line)] p-6 sm:p-10 herb-dashboard-hero">
                <div className="relative max-w-2xl space-y-5">
                  <div className="inline-flex items-center gap-2 border-b border-[var(--orchia-copper)]/50 pb-2 text-xs uppercase tracking-[.18em] text-[var(--orchia-copper)]">
                    <Leaf className="h-3.5 w-3.5" />
                    <span>{t('home.instantScanBadge')}</span>
                  </div>

                  <h1 className="orch-title text-3xl sm:text-4xl lg:text-[2.6rem] font-extrabold tracking-tight leading-tight">
                    {t('dash.goodMorning')} {welcomeDisplayName}
                  </h1>

                  <p className="text-sm sm:text-base text-slate-300 font-light leading-relaxed max-w-xl">
                    {t('dash.body')}
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <Button
                      onClick={() => setActiveTab('identify')}
                      className="orch-btn-primary rounded-sm px-6 font-semibold text-sm h-11"
                    >
                      <Camera className="w-4 h-4 mr-2" /> {t('home.scanOrchid')}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setActiveTab('collection')}
                      className="orch-btn-secondary rounded-sm border-[var(--orchia-line)] text-sm h-11 px-5"
                    >
                      <Flower2 className="w-4 h-4 mr-2 opacity-80" /> {t('home.viewCollection')} ({plants.length})
                    </Button>
                  </div>

                  {plants.length === 0 && (
                    <div className="pt-3">
                      <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/5 border border-white/10 text-sm text-slate-200">
                        <Sparkles className="w-4 h-4 text-orchia-turquoise" />
                        <span>{t('dash.emptyStory')}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="orchilife-quick-actions">
                <button type="button" onClick={() => selectTab('community')}><ImagePlus />{t('community.createPost')}</button>
                <button type="button" onClick={() => { setAddFromScannerScanId(null); setAddScannerResult(null); setShowAddWizard(true); }}><Plus />{t('collection.addOrchid')}</button>
                <button type="button" onClick={() => selectTab('journal')}><BookOpen />{t('nav.journal')}</button>
                <button type="button" onClick={() => selectTab('chat')}><Sparkles />{t('nav.chat')}</button>
                <button type="button" onClick={() => selectTab('marketplace')}><ShoppingBag />{t('nav.marketplace')}</button>
              </div>

              {/* Collection register — quiet museum labels, without SaaS glow. */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="herb-register-cell p-5 flex items-center gap-3">
                  <div className="herb-register-icon">
                    <Flower2 className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-3xl font-black text-white leading-none">{plants.length}</p>
                    <p className="text-[11px] text-slate-400 mt-1.5">{t('dash.statPlants')}</p>
                  </div>
                </div>

                <div className="herb-register-cell p-5 flex items-center gap-3">
                  <div className="herb-register-icon">
                    <HeartPulse className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-3xl font-black text-white leading-none">
                      {plants.length ? `${Math.round(plants.reduce((s, p) => s + (p.health_score || 0), 0) / plants.length)}%` : t('dash.statEmpty')}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1.5">{t('dash.statAvgHealth')}</p>
                  </div>
                </div>

                <div className="herb-register-cell p-5 flex items-center gap-3">
                  <div className="herb-register-icon">
                    <TriangleAlert className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-3xl font-black text-white leading-none">
                      {plants.filter((p) => (p.health_score || 0) < 80).length}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1.5">{t('dash.statAttention')}</p>
                  </div>
                </div>

                <div className="herb-register-cell p-5 flex items-center gap-3">
                  <div className="herb-register-icon herb-register-icon-ai">
                    <CalendarDays className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-3xl font-black text-white leading-none">
                      {plants.length
                        ? Math.max(1, plants.filter((p) => p.next_care && new Date(p.next_care) >= new Date()).length)
                        : 0}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1.5">{t('dash.statUpcoming')}</p>
                  </div>
                </div>
              </div>

              {/* Big Featured AI Doctor Card */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

                {/* Main Scan Banner */}
                <div className="lg:col-span-2 relative bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-orchia-card flex flex-col justify-between overflow-hidden">
                  <div className="absolute top-0 right-0 w-64 h-64 bg-orchia-turquoise/10 rounded-full blur-2xl pointer-events-none" />

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2.5 rounded-2xl bg-orchia-soft text-orchia-turquoise">
                          <Stethoscope className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-lg font-bold text-orchia-violet dark:text-white">{t('home.doctorBannerTitle')}</h2>
                          <p className="text-xs text-slate-400">{t('home.doctorBannerSub')}</p>
                        </div>
                      </div>
                      <Badge className="bg-orchia-soft text-orchia-purple border-orchia-lilac/30 text-xs">
                        {t('home.instantScanBadge')}
                      </Badge>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300 font-light leading-relaxed max-w-lg">
                      {t('home.doctorBannerDesc')}
                    </p>
                  </div>

                  <div className="pt-6 flex items-center gap-4">
                    <Button
                      onClick={() => setActiveTab('scanner')}
                      className="orchia-gradient-btn rounded-2xl px-6 text-sm font-semibold h-11"
                    >
                      <Camera className="w-4 h-4 mr-2" /> {t('home.startHealthCheck')}
                    </Button>
                    <span className="text-xs text-slate-400">{t('home.recognizedSpecies')}</span>
                  </div>
                </div>

                {/* Health Score Glance */}
                <div className="orch-glass rounded-3xl p-6 flex flex-col items-center justify-center text-center space-y-4">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('home.collectionHealth')}</span>
                  {(() => {
                    const avg = plants.length
                      ? Math.round(plants.reduce((s, p) => s + (p.health_score || 0), 0) / plants.length)
                      : 0;
                    return (
                      <HealthRing score={avg} size={130} strokeWidth={9} label={t('home.flourishing')} />
                    );
                  })()}
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-white">{t('home.collectionGood')}</h4>
                    <p className="text-xs text-slate-400">
                      {plants.length
                        ? t('home.collectionSummary', {
                            healthy: plants.filter((p) => (p.health_score || 0) >= 80).length,
                            attention: plants.filter((p) => (p.health_score || 0) < 80).length,
                          })
                        : t('collection.emptyTitle2')}
                    </p>
                  </div>
                </div>

              </div>

              {/* M20 — Daily Experience */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-orchia-turquoise/15 text-orchia-turquoise">
                    <CalendarDays className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">{t('dash.dailyTitle')}</h3>
                    <p className="text-xs text-slate-400">{t('dash.dailySubtitle')}</p>
                  </div>
                </div>

                {!dailyHasActivity ? (
                  <div className="orch-glass rounded-3xl p-8 sm:p-10 text-center border border-white/10">
                    <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/15 flex items-center justify-center">
                      <Flower2 className="w-7 h-7 text-emerald-300" />
                    </div>
                    <p className="mt-4 text-base font-semibold text-white">{t('dash.dailyCalm')}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Plants requiring attention */}
                    <div className="orch-glass rounded-3xl p-5 border border-white/10">
                      <div className="flex items-center gap-2.5 mb-3">
                        <div className="p-2 rounded-xl bg-rose-500/15 text-rose-400">
                          <TriangleAlert className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-white uppercase tracking-wide">{t('dash.dailyAttention')}</h4>
                      </div>
                      {dailyAttention.length > 0 ? (
                        <ul className="space-y-2">
                          {dailyAttention.slice(0, 4).map((p) => (
                            <li key={p.id} className="flex items-center gap-2 text-sm text-white/90">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                              <span className="truncate">{p.name}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400">{t('dash.dailyNoAttention')}</p>
                      )}
                    </div>

                    {/* Nearest watering / care */}
                    <div className="orch-glass rounded-3xl p-5 border border-white/10">
                      <div className="flex items-center gap-2.5 mb-3">
                        <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-300">
                          <Droplet className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-white uppercase tracking-wide">{t('dash.dailyCare')}</h4>
                      </div>
                      {dailyUpcoming.length > 0 ? (
                        <ul className="space-y-2">
                          {dailyUpcoming.slice(0, 4).map(({ plant, date }) => (
                            <li key={plant.id} className="flex items-center justify-between gap-2 text-sm">
                              <span className="truncate text-white/90">{plant.name}</span>
                              <span className="shrink-0 text-xs font-semibold text-orchia-turquoise">{formatCareDay(date)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400">{t('dash.dailyNoCare')}</p>
                      )}
                    </div>

                    {/* Recent AI analyses */}
                    <div className="orch-glass rounded-3xl p-5 border border-white/10">
                      <div className="flex items-center gap-2.5 mb-3">
                        <div className="p-2 rounded-xl bg-orchia-purple/25 text-orchia-pink">
                          <HeartPulse className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-white uppercase tracking-wide">{t('dash.dailyAnalyses')}</h4>
                      </div>
                      {dailyAnalyses.length > 0 ? (
                        <ul className="space-y-2">
                          {dailyAnalyses.slice(0, 4).map(({ plant }) => (
                            <li key={plant.id} className="flex items-center gap-2 text-sm text-white/90">
                              <span className="w-1.5 h-1.5 rounded-full bg-orchia-turquoise shrink-0" />
                              <span className="truncate">{plant.name}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400">{t('dash.dailyNoAnalyses')}</p>
                      )}
                    </div>

                    {/* Favorites */}
                    <div className="orch-glass rounded-3xl p-5 border border-white/10">
                      <div className="flex items-center gap-2.5 mb-3">
                        <div className="p-2 rounded-xl bg-orchia-pink/15 text-orchia-pink">
                          <Heart className="w-4 h-4" />
                        </div>
                        <h4 className="text-sm font-bold text-white uppercase tracking-wide">{t('dash.dailyFavorites')}</h4>
                      </div>
                      {dailyFavorites.length > 0 ? (
                        <ul className="space-y-2">
                          {dailyFavorites.slice(0, 4).map((p) => (
                            <li key={p.id} className="flex items-center gap-2 text-sm text-white/90">
                              <span className="w-1.5 h-1.5 rounded-full bg-orchia-pink shrink-0" />
                              <span className="truncate">{p.name}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-slate-400">{t('dash.dailyNoFavorites')}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Today Care Section */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-300">
                      <Droplet className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white">{t('home.todayCare')}</h3>
                      <p className="text-xs text-slate-400">{t('dash.todayCareSub')}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => setActiveTab('care')}
                    className="text-xs font-semibold text-orchia-purple hover:text-orchia-pink"
                  >
                    {t('home.viewAllTasks')} →
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(() => {
                    const tasks: { icon: string; key: string; title: string; onScan: boolean }[] = [];
                    plants.forEach((p) => {
                      const needAttention = (p.health_score || 0) < 80;
                      tasks.push({
                        icon: 'drop',
                        key: 'water-' + p.id,
                        title: t('dash.wateringTask', { name: p.name }),
                        onScan: false,
                      });
                      if (needAttention) {
                        tasks.push({
                          icon: 'scan',
                          key: 'diag-' + p.id,
                          title: t('dash.diagnosisTask', { name: p.name }),
                          onScan: true,
                        });
                      }
                    });
                    return tasks.slice(0, 6).map((task) => (
                      <button
                        type="button"
                        key={task.key}
                        onClick={() => {
                          const plant = plants.find((p) => task.key.includes(p.id));
                          if (task.onScan) {
                            setSelectedPlant(plant || null);
                            setActiveTab('scanner');
                          } else if (plant) {
                            handleOpenWatering(plant);
                          }
                        }}
                        className="orch-glass orch-glass-hover rounded-2xl p-4 flex items-center gap-3 text-left text-xs transition-colors"
                      >
                        <div className={`p-2.5 rounded-xl ${task.onScan ? 'bg-orchia-purple/25 text-orchia-pink' : 'bg-emerald-500/15 text-emerald-300'}`}>
                          {task.onScan ? <Search className="w-4 h-4" /> : <Droplet className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <strong className="block text-white font-semibold truncate">{task.title}</strong>
                          <span className="text-slate-400">{t('dash.today')}</span>
                        </div>
                      </button>
                    ));
                  })()}
                  {plants.length === 0 && (
                    <div className="orch-glass rounded-2xl p-4 text-sm text-slate-400 sm:col-span-3">
                      {t('dash.todayEmpty')}
                    </div>
                  )}
                </div>
              </div>

              {/* My Collection Preview Grid */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-orchia-pink/15 text-orchia-pink">
                      <Flower2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white">{t('dash.yourCollection')}</h3>
                      <p className="text-xs text-slate-400">{t('dash.collectionPreviewSub')}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() => setActiveTab('collection')}
                    className="text-xs font-semibold text-orchia-purple hover:text-orchia-pink"
                  >
                    {t('common.viewAll')} ({plants.length}) →
                  </Button>
                </div>

                {plants.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAddFromScannerScanId(null);
                      setAddScannerResult(null);
                      setShowAddWizard(true);
                    }}
                    className="orch-glass orch-glass-hover w-full rounded-3xl p-8 flex flex-col items-center justify-center text-center gap-3"
                  >
                    <div className="p-4 rounded-2xl bg-orchia-turquoise/15 text-orchia-turquoise">
                      <Plus className="w-7 h-7" />
                    </div>
                    <p className="text-sm font-semibold text-white">{t('dash.collectionEmptyTitle')}</p>
                    <p className="text-xs text-slate-400 max-w-sm">{t('dash.collectionEmptyDesc')}</p>
                    <span className="text-xs font-semibold text-orchia-turquoise">{t('dash.addPlant')}</span>
                  </button>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {plants.map((plant) => (
                      <OrchidCard
                        key={plant.id}
                        plant={plant}
                        onSelect={(p) => {
                          setSelectedPlant(p);
                          setActiveTab('collection');
                        }}
                        onScan={(p) => {
                          setSelectedPlant(p);
                          setActiveTab('scanner');
                        }}
                        onWatering={handleOpenWatering}
                      />
                    ))}
                  </div>
                )}
              </div>

            </div>
          )}

          {/* ========================================================
              TAB 2: MY COLLECTION
             ======================================================== */}
          {activeTab === 'collection' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">

              {/* Header Bar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                    {t('collection.title')}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-400">
                    {t('collection.subtitle', { count: plants.length })}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    onClick={() => { setAddFromScannerScanId(null); setAddScannerResult(null); setShowAddWizard(true); }}
                    variant="outline"
                    className="rounded-2xl border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs font-semibold h-10 px-4"
                  >
                    <Plus className="w-4 h-4 mr-1.5" /> {t('collection.addOrchid')}
                  </Button>
                  <Button
                    onClick={() => setActiveTab('scanner')}
                    className="orchia-gradient-btn rounded-2xl text-xs font-semibold h-10 px-5 shadow-orchia"
                  >
                    <Camera className="w-4 h-4 mr-1.5" /> {t('collection.scanOrchid')}
                  </Button>
                </div>
              </div>

              {/* Search filter bar */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                  placeholder={t('collection.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 rounded-2xl bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-sm h-11"
                />
              </div>

              {/* Status filter tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {([
                  { key: 'all', label: t('collection.filterAll') },
                  { key: 'healthy', label: t('collection.filterHealthy') },
                  { key: 'attention', label: t('collection.filterAttention') },
                  { key: 'care', label: t('collection.filterCare') },
                ] as const).map((f) => {
                  const active = collectionFilter === f.key;
                  const count =
                    f.key === 'all'
                      ? plants.length
                      : f.key === 'healthy'
                        ? plants.filter((p) => (p.health_score || 0) >= 80).length
                        : f.key === 'attention'
                          ? plants.filter((p) => (p.health_score || 0) < 80).length
                          : plants.filter((p) => p.next_care && new Date(p.next_care) >= new Date()).length;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setCollectionFilter(f.key)}
                      className={`inline-flex items-center gap-2 px-4 h-9 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'orchia-gradient-btn border-transparent shadow-orchia'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {f.label}
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                          active ? 'bg-white/20 text-white' : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Plant Cards Grid */}
              {filteredPlants.length === 0 && !collectionLoading ? (
                <div className="orch-glass rounded-3xl p-10 sm:p-14 text-center space-y-4 border border-white/10">
                  <div className="mx-auto w-16 h-16 rounded-3xl bg-gradient-to-br from-[#7c3aed]/30 to-[#10b981]/20 flex items-center justify-center">
                    <Flower2 className="w-8 h-8 text-orchia-pink" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-xl font-bold text-white">{t('collection.emptyTitle2')}</h3>
                    <p className="text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
                      {t('collection.emptyDesc2')}
                    </p>
                  </div>
                  <Button
                    onClick={() => { setAddFromScannerScanId(null); setAddScannerResult(null); setShowAddWizard(true); }}
                    className="orchia-gradient-btn rounded-2xl px-6 text-sm font-semibold h-11"
                  >
                    <Plus className="w-4 h-4 mr-2" /> {t('collection.addFirst')}
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {filteredPlants.map((plant) => (
                    <OrchidCard
                      key={plant.id}
                      plant={plant}
                      isFavorite={favoriteIds.includes(plant.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onSelect={openPlant}
                      onScan={(p) => {
                        setSelectedPlant(p);
                        setActiveTab('scanner');
                      }}
                      onWatering={handleOpenWatering}
                      onEdit={() => setShowAddWizard(true)}
                      onDiagnose={(p) => {
                        setSelectedPlant(p);
                        setActiveTab('scanner');
                      }}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </div>
              )}

              {/* Selected Plant Detail Drawer */}
              {selectedPlant && (
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card space-y-6 mt-8">
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-4">
                      <img
                        src={selectedPlant.cover_image}
                        alt={selectedPlant.name}
                        className="w-16 h-16 rounded-2xl object-cover shadow-sm border"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl font-bold text-orchia-violet dark:text-white">{selectedPlant.name}</h2>
                          <Badge className="bg-orchia-soft text-teal-700 text-[10px]">{t(`bloom.${selectedPlant.bloom_status}`)}</Badge>
                        </div>
                        <p className="text-xs text-slate-500 italic">{selectedPlant.species}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <Button
                        size="sm"
                        onClick={() => setActiveTab('scanner')}
                        className="orchia-gradient-btn rounded-xl text-xs font-semibold"
                      >
                        <Sparkles className="w-3.5 h-3.5 mr-1.5" /> {t('collection.diagnose', { name: selectedPlant.name })}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          showSuccess(t('collection.waterSuccess', { name: selectedPlant.name }));
                        }}
                        className="rounded-xl text-xs font-semibold"
                      >
                        <Droplet className="w-3.5 h-3.5 mr-1.5 text-cyan-500" /> {t('collection.logWater')}
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-white/10 bg-slate-900/40 p-4 mb-5">
                    <div className="flex items-center gap-2 text-sm text-white">
                      {selectedPlantIsPublic ? <Globe className="w-4 h-4 text-emerald-300" /> : <Lock className="w-4 h-4 text-amber-300" />}
                      <span>{t(selectedPlantIsPublic ? 'plant.visibility.public' : 'plant.visibility.private')}</span>
                    </div>
                    <Button size="sm" variant="outline" onClick={handleTogglePlantVisibility} disabled={isSavingPlantVisibility} className="rounded-xl">
                      {isSavingPlantVisibility ? t('common.saving') : t(selectedPlantIsPublic ? 'plant.visibility.makePrivate' : 'plant.visibility.makePublic')}
                    </Button>
                  </div>

                  {(() => {
                    const score = selectedPlant.health_score ?? 0;
                    const emotional =
                      score >= 80
                        ? t('gallery.status.healthy')
                        : score >= 60
                          ? t('gallery.status.attention')
                          : t('gallery.status.critical');
                    const statusText = t('gallery.status.pattern')
                      .replace('{score}', String(score))
                      .replace('{state}', t(`gallery.status.${selectedPlant.health_status ?? 'healthy'}`));
                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                          <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.healthIndex')}</span>
                          <strong className="text-sm text-orchia-violet dark:text-white font-bold">{statusText}</strong>
                        </div>
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                          <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.lastWatered')}</span>
                          <strong className="text-sm text-slate-700 dark:text-slate-200 font-semibold">{selectedPlant.last_watered || '—'}</strong>
                        </div>
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                          <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.nextCare')}</span>
                          <strong className="text-sm text-slate-700 dark:text-slate-200 font-semibold">{selectedPlant.next_care || '—'}</strong>
                        </div>
                        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl">
                          <span className="text-[11px] text-slate-400 block uppercase font-medium">{t('collection.foliageStatus')}</span>
                          <strong className="text-sm text-emerald-600 font-semibold">{emotional}</strong>
                        </div>
                      </div>
                    );
                  })()}

                        <PlantPassport key={selectedPlant.id} plant={selectedPlant} />

                        {/* История растения — timeline */}
                        <div className="orch-card rounded-3xl p-5 mt-4">
                          <div className="flex items-center gap-2 mb-4">
                            <CalendarClock className="w-4 h-4 text-orchia-turquoise" />
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">{t('gallery.history')}</h3>
                          </div>
                          {(() => {
                            const entries = [
                              { icon: CalendarDays, label: t('gallery.timeline.added'), value: selectedPlant.addedAt },
                              { icon: HeartPulse, label: t('gallery.timeline.ai'), value: selectedPlant.last_analysis },
                              { icon: Droplet, label: t('gallery.timeline.watering'), value: selectedPlant.last_watered },
                              { icon: CalendarClock, label: t('gallery.timeline.care'), value: selectedPlant.next_care },
                            ].filter((e) => e.value);
                            if (entries.length === 0) {
                              return <p className="text-sm text-slate-400 leading-relaxed">{t('gallery.historyEmpty')}</p>;
                            }
                            return (
                              <ol className="relative border-l border-white/10 ml-2 pl-5 space-y-4">
                                {entries.map((e, i) => {
                                  const Icon = e.icon;
                                  return (
                                    <li key={i} className="relative">
                                      <span className="absolute -left-[27px] top-0 flex h-6 w-6 items-center justify-center rounded-full bg-slate-800/80 border border-white/10">
                                        <Icon className="h-3 w-3 text-orchia-turquoise" />
                                      </span>
                                      <p className="text-[11px] text-slate-400">{e.label}</p>
                                      <p className="text-sm text-white font-medium">{e.value}</p>
                                    </li>
                                  );
                                })}
                              </ol>
                            );
                          })()}
                        </div>
                        {/* M21 — Plant Journey: сегодня */}
                        <div className="orch-card rounded-3xl p-5 mt-4">
                          <div className="flex items-center gap-2 mb-4">
                            <CalendarClock className="w-4 h-4 text-orchia-turquoise" />
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                              {t('journey.today', { name: selectedPlant.name })}
                            </h3>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="p-3 rounded-2xl bg-slate-800/60 border border-white/10">
                              <p className="text-[11px] uppercase tracking-wider text-slate-400">{t('journey.status')}</p>
                              <p className="text-sm text-white font-medium mt-0.5">
                                {t(`gallery.status.${selectedPlant.health_status ?? 'healthy'}`)}
                              </p>
                            </div>
                            <div className="p-3 rounded-2xl bg-slate-800/60 border border-white/10">
                              <p className="text-[11px] uppercase tracking-wider text-slate-400">{t('journey.care')}</p>
                              <p className="text-sm text-white font-medium mt-0.5">{selectedPlant.next_care || t('gallery.passportNotAvailable')}</p>
                            </div>
                          </div>
                        </div>

                        {/* Botanical passport history — linked AI Scanner identifications */}
                        {(() => {
                          const identifications = journeyScans
                            .filter((scan) => scan.scan_type === 'ai_scanner')
                            .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
                          return (
                            <div className="orch-card rounded-3xl p-5 mt-4">
                              <div className="flex items-center gap-2 mb-4">
                                <Dna className="w-4 h-4 text-orchia-turquoise" />
                                <h3 className="text-sm font-bold text-white uppercase tracking-wide">{language === 'ru' ? 'Ботанический паспорт — история определений' : 'Botanical passport — identification history'}</h3>
                              </div>
                              {identifications.length ? (
                                <ul className="space-y-2">
                                  {identifications.map((scan) => {
                                    const result = scan.scan_result as unknown as OrchidIdentificationResult | null;
                                    const name = [result?.genus, result?.species].filter(Boolean).join(' ') || (language === 'ru' ? 'Орхидея' : 'Orchid');
                                    const grex = result?.grex || result?.cultivar || result?.hybrid || '';
                                    return (
                                      <li key={scan.id} className="rounded-2xl bg-slate-800/60 border border-white/10 p-3">
                                        <p className="text-sm font-semibold text-white">{name}</p>
                                        {grex && <p className="text-xs text-slate-300 mt-1">{grex}</p>}
                                        <p className="text-[11px] text-slate-500 mt-1">{scan.created_at ? new Date(scan.created_at).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</p>
                                      </li>
                                    );
                                  })}
                                </ul>
                              ) : (
                                <p className="text-sm text-slate-400 rounded-2xl bg-slate-800/40 border border-white/10 p-4">{language === 'ru' ? 'История ботанических определений появится после сканирования этого растения.' : 'Botanical identification history will appear after scanning this plant.'}</p>
                              )}
                            </div>
                          );
                        })()}

                        {/* M22.1 — Health Evolution (real plant_scans history) */}
                        {(() => {
                          const points = journeyScans
                            .filter((s) => s.scan_type === 'ai_doctor')
                            .map((s) => ({ date: s.created_at, score: s.health_score }))
                            .filter((p): p is { date: string; score: number } => !!p.date && typeof p.score === 'number');
                          const locale = language === 'ru' ? 'ru-RU' : 'en-US';
                          return (
                            <div className="orch-card rounded-3xl p-5 mt-4">
                              <div className="flex items-center gap-2 mb-4">
                                <Activity className="w-4 h-4 text-orchia-turquoise" />
                                <h3 className="text-sm font-bold text-white uppercase tracking-wide">{t('journey.healthEvolution')}</h3>
                              </div>
                              {points.length > 1 ? (
                                <div className="flex items-end gap-3">
                                  {points.map((p, i) => {
                                    const barClass = p.score >= 85 ? 'bg-emerald-500/70' : p.score >= 70 ? 'bg-amber-500/70' : 'bg-rose-500/70';
                                    return (
                                      <div key={i} className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
                                        <span className="text-[10px] text-slate-300">{p.score}</span>
                                        <div
                                          className={`w-full rounded-xl ${barClass}`}
                                          style={{ height: `${Math.max(10, p.score)}px` }}
                                        />
                                        <span className="text-[9px] text-slate-500 truncate w-full text-center">
                                          {new Date(p.date).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-sm text-slate-400 rounded-2xl bg-slate-800/40 border border-white/10 p-4">
                                  {t('journey.healthEvolutionEmpty')}
                                </p>
                              )}
                            </div>
                          );
                        })()}

                        {/* M22.1 — Photo History (real plant_photos) */}
                        <div className="orch-card rounded-3xl p-5 mt-4">
                          <div className="flex items-center gap-2 mb-4">
                            <ImageIcon className="w-4 h-4 text-orchia-turquoise" />
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">{t('journey.photoHistory')}</h3>
                          </div>
                          {journeyPhotos.length > 0 ? (
                            <div className="grid grid-cols-3 gap-2">
                              {journeyPhotos.map((photo, i) => (
                                <img
                                  key={photo.id || i}
                                  src={photo.image_url}
                                  alt={photo.caption || selectedPlant.name}
                                  className="w-full aspect-square rounded-xl object-cover border border-white/10"
                                  loading="lazy"
                                />
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-slate-400 rounded-2xl bg-slate-800/40 border border-white/10 p-4">
                              {t('journey.photoHistoryEmpty')}
                            </p>
                          )}
                        </div>

                        {/* M22.1 — AI Memory (real plant_scans history) */}
                        <div className="orch-card rounded-3xl p-5 mt-4">
                          <div className="flex items-center gap-2 mb-4">
                            <Sparkles className="w-4 h-4 text-orchia-turquoise" />
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">{t('journey.aiMemory')}</h3>
                          </div>
                          {journeyScans.some((scan) => scan.scan_type === 'ai_doctor') ? (
                            <ul className="space-y-2">
                              {[...journeyScans].filter((scan) => scan.scan_type === 'ai_doctor').reverse().map((scan) => {
                                const score = scan.health_score ?? null;
                                const rawStatus = String(scan.status || 'healthy');
                                const statusKey = ['healthy', 'attention', 'critical'].includes(rawStatus) ? rawStatus : 'healthy';
                                const scoreClass = (score ?? 0) >= 85 ? 'text-emerald-400' : (score ?? 0) >= 70 ? 'text-amber-400' : 'text-rose-400';
                                return (
                                  <li key={scan.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-800/60 border border-white/10 p-3">
                                    <div className="min-w-0">
                                      <p className="text-[11px] uppercase tracking-wider text-slate-400">
                                        {scan.created_at
                                          ? new Date(scan.created_at).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', { day: '2-digit', month: 'short', year: 'numeric' })
                                          : '—'}
                                      </p>
                                      <p className="text-xs text-white font-medium mt-0.5">{t(`gallery.status.${statusKey}`)}</p>
                                    </div>
                                    <span className={`text-sm font-bold shrink-0 ${scoreClass}`}>
                                      {score != null ? `${score}%` : '—'}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : (
                            <p className="text-sm text-slate-400 rounded-2xl bg-slate-800/40 border border-white/10 p-4">
                              {t('journey.aiMemoryEmpty')}
                            </p>
                          )}
                        </div>
                        {/* M22.1 — Care History (watering logs + care tasks) */}
                        <div className="orch-card rounded-3xl p-5 mt-4">
                          <div className="flex items-center gap-2 mb-4">
                            <Droplet className="w-4 h-4 text-orchia-turquoise" />
                            <h3 className="text-sm font-bold text-white uppercase tracking-wide">{t('journey.careHistory')}</h3>
                          </div>
                          {(() => {
                            const dateFmt = (iso: string) =>
                              new Date(iso).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', {
                                day: 'numeric',
                                month: 'short',
                              });
                            const waterItems = journeyCareLogs
                              .filter((log) => !!log.watered_at)
                              .map((log) => ({
                                id: `water-${log.id}`,
                                when: log.watered_at as string,
                                title: t('journey.careHistoryWater'),
                                done: true,
                              }));
                            const taskItems = journeyCareTasks
                              .filter((task) => !!task.due_at)
                              .map((task) => ({
                                id: `task-${task.id}`,
                                when: task.due_at,
                                title: task.title,
                                done: !!task.completed,
                              }));
                            const items = [...waterItems, ...taskItems].sort(
                              (a, b) => new Date(b.when).getTime() - new Date(a.when).getTime()
                            );
                            if (items.length === 0) {
                              return (
                                <p className="text-sm text-slate-400 rounded-2xl bg-slate-800/40 border border-white/10 p-4">
                                  {t('journey.careHistoryEmpty')}
                                </p>
                              );
                            }
                            return (
                              <ol className="relative border-l border-white/10 ml-2 pl-5 space-y-4">
                                {items.map((item) => (
                                  <li key={item.id} className="relative">
                                    <span
                                      className={`absolute -left-[27px] top-0 flex h-6 w-6 items-center justify-center rounded-full border ${
                                        item.done
                                          ? 'bg-emerald-500/20 border-emerald-500/40'
                                          : 'bg-amber-500/20 border-amber-500/40'
                                      }`}
                                    >
                                      {item.done ? (
                                        <Droplet className="h-3 w-3 text-emerald-400" />
                                      ) : (
                                        <CalendarClock className="h-3 w-3 text-amber-400" />
                                      )}
                                    </span>
                                    <p className="text-[11px] text-slate-400">{dateFmt(item.when)}</p>
                                    <p className="text-sm text-white font-medium">{item.title}</p>
                                  </li>
                                ))}
                              </ol>
                            );
                          })()}
                        </div>


                </div>
              )}

            </div>
          )}


          {/* AI SCANNER — botanical identification only */}
          {activeTab === 'identify' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <header className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2"><Camera className="w-7 h-7 text-orchia-turquoise" />{language === 'ru' ? 'AI Сканер орхидей' : 'AI Orchid Scanner'}</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">{language === 'ru' ? 'Определяет вид, гибрид, Grex и культивар. Не диагностирует болезни и не оценивает здоровье.' : 'Identifies species, hybrid, Grex and cultivar. It does not diagnose disease or assess health.'}</p>
              </header>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <section className="rounded-3xl border border-[#d8b783]/30 bg-white/70 dark:bg-slate-900/70 p-5 space-y-4">
                  <input type="file" accept="image/*" onChange={handleScannerUpload} className="block w-full text-sm text-slate-500" />
                  {scannerImage && <img src={scannerImage} alt="Orchid" className="w-full max-h-80 rounded-2xl object-contain bg-slate-100 dark:bg-slate-950" />}
                  <Button onClick={handleRunScanner} disabled={!scannerImage?.startsWith('data:') || scannerLoading} className="w-full orchia-gradient-btn rounded-2xl py-6 font-bold">{scannerLoading ? (language === 'ru' ? 'Определяем…' : 'Identifying…') : (language === 'ru' ? 'Определить орхидею' : 'Identify orchid')}</Button>
                  <p className="text-xs text-slate-500">{language === 'ru' ? 'Можно сканировать без добавления в коллекцию. Хранятся 5 последних самостоятельных сканирований.' : 'You can scan without adding to your collection. The five latest standalone scans are retained.'}</p>
                </section>
                <section className="rounded-3xl border border-[#d8b783]/30 bg-white/70 dark:bg-slate-900/70 p-5 space-y-4">
                  <h2 className="text-sm font-bold text-orchia-violet dark:text-white">{language === 'ru' ? 'Результат идентификации' : 'Identification result'}</h2>
                  {scannerResult ? <>
                    <p className="text-xl font-bold text-slate-800 dark:text-white">{scannerResult.is_orchid === false ? (language === 'ru' ? 'Это не похоже на орхидею' : 'This does not appear to be an orchid') : ([scannerResult.genus, scannerResult.species].filter(Boolean).join(' ') || (language === 'ru' ? 'Определение не подтверждено' : 'Identification not confirmed'))}</p>
                    {scannerResult.is_orchid === false && <p className="text-sm text-slate-500">{scannerResult.reason}</p>}
                    {scannerResult.is_orchid !== false && (() => {
                      const labels: Record<string, string> = { genus: language === 'ru' ? 'Род' : 'Genus', species: language === 'ru' ? 'Вид' : 'Species', hybrid: language === 'ru' ? 'Гибрид' : 'Hybrid', grex: 'Grex', cultivar: language === 'ru' ? 'Культивар' : 'Cultivar', variety: language === 'ru' ? 'Разновидность' : 'Variety' };
                      const names: Record<string, string> = { genus: scannerResult.genus, species: scannerResult.species, hybrid: scannerResult.hybrid, grex: scannerResult.grex || '', cultivar: scannerResult.cultivar || '', variety: scannerResult.variety || '' };
                      const keys = ['genus', 'species', 'hybrid', 'grex', 'cultivar', 'variety'];
                      const valid = (value: string) => Boolean(value && !/^(?:null|undefined|unknown|n\\/a|-)$/i.test(value.trim()));
                      const confidenceFor = (rank: string) => {
                        const value = scannerResult.rank_confidence?.[rank as keyof NonNullable<typeof scannerResult.rank_confidence>];
                        if (typeof value === 'number') return confidencePercent(value);
                        return scannerResult.taxonomic_rank === rank ? confidencePercent(scannerResult.confidence) : null;
                      };
                      return <div className="rounded-2xl border border-slate-200/70 dark:border-slate-700/70 p-3 space-y-2">
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{language === 'ru' ? 'Точность по уровням определения' : 'Confidence by identification level'}</p>
                        {keys.map((rank) => {
                          const value = confidenceFor(rank);
                          const identified = valid(names[rank]);
                          const raw = scannerResult.rank_confidence?.[rank as keyof NonNullable<typeof scannerResult.rank_confidence>];
                          const confirmedLevel = scannerResult.taxonomic_rank === rank || (typeof raw === 'number' && raw > 0);
                          return <div key={rank} className="flex items-center justify-between gap-3 text-xs"><span className="text-slate-500">{labels[rank]}</span><span className="text-right font-medium text-slate-700 dark:text-slate-200">{identified ? names[rank] : (language === 'ru' ? 'не установлен' : 'not established')}{value !== null && confirmedLevel ? <span className="ml-2 text-orchia-turquoise">{value}%</span> : null}</span></div>;
                        })}
                      </div>;
                    })()}
                    {scannerResult.hybrid && <p className="text-sm"><b>{language === 'ru' ? 'Тип / гибрид' : 'Type / hybrid'}:</b> {scannerResult.hybrid}</p>}
                    {!!scannerResult.visual_features?.length && <ul className="list-disc pl-5 text-sm space-y-1">{scannerResult.visual_features.map((item, i) => <li key={i}>{item}</li>)}</ul>}
                    {!!scannerResult.identification_limitations?.length && <p className="text-xs text-amber-700 dark:text-amber-300">{scannerResult.identification_limitations.join(' ')}</p>}
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/50 p-3 space-y-2">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{language === 'ru' ? 'Проверить по международным источникам' : 'Cross-check with international references'}</p>
                      {(scannerResult.genus || scannerResult.species) && <a className="block text-xs text-orchia-turquoise underline" href={"https://powo.science.kew.org/search?q=" + encodeURIComponent([scannerResult.genus, scannerResult.species].filter(Boolean).join(' '))} target="_blank" rel="noreferrer">{language === 'ru' ? 'Kew POWO — таксономия и синонимы (поиск)' : 'Kew POWO — taxonomy and synonyms (search)'}</a>}
                      {(scannerResult.grex || scannerResult.hybrid) && <a className="block text-xs text-orchia-turquoise underline" href="https://apps.rhs.org.uk/horticulturaldatabase/orchidregister/orchidresults.asp" target="_blank" rel="noreferrer">{language === 'ru' ? 'RHS International Orchid Register — проверка Grex и родителей' : 'RHS International Orchid Register — check Grex and parentage'}</a>}
                      {!!scannerResult.reference_sources?.length && <ul className="space-y-2">{scannerResult.reference_sources.map((source, index) => <li key={source.source + index} className="rounded-xl border border-slate-200/60 dark:border-slate-700/60 p-2.5 space-y-1"><a className="text-xs font-semibold text-orchia-turquoise underline" href={source.url} target="_blank" rel="noreferrer">{source.source}</a><p className="text-xs text-slate-700 dark:text-slate-200">{source.scientific_name}{source.rank ? ` · ${source.rank}` : ''}</p><p className="text-[11px] text-slate-500">{source.verification_status === 'matched' ? (language === 'ru' ? 'Найдено совпадение в источнике' : 'A matching record was found') : (language === 'ru' ? 'Поисковая ссылка — совпадение не подтверждено' : 'Search link only — match not verified')}{source.taxonomic_status ? ` · ${source.taxonomic_status}` : ''}{typeof source.confidence === 'number' ? ` · ${source.confidence}%` : ''}</p></li>)}</ul>}
                      <p className="text-[11px] text-slate-500">{language === 'ru' ? 'Совпадение POWO/GBIF подтверждает только указанную таксономическую запись. Оно не подтверждает Grex, культивар или происхождение конкретного экземпляра. Поисковые ссылки RHS требуют отдельной проверки.' : 'A POWO/GBIF match verifies only the listed taxonomic record. It does not prove a Grex, cultivar, or the provenance of this individual plant. RHS search links require separate verification.'}</p>
                    </div>
                    <Button onClick={handleAddScannerResultToCollection} disabled={scannerLoading || scannerResult.is_orchid === false || !scannerImage || (!scannerImage.startsWith('data:') && !scannerCurrentRecordId)} className="w-full rounded-xl"><Plus className="w-4 h-4 mr-2" />{language === 'ru' ? 'Добавить в коллекцию' : 'Add to collection'}</Button>
                  </> : <p className="text-sm text-slate-500 py-8 text-center">{language === 'ru' ? 'Загрузите фото и запустите распознавание.' : 'Upload a photo and start identification.'}</p>}
                </section>
              </div>
              <section className="rounded-3xl border border-[#d8b783]/25 bg-white/70 dark:bg-slate-900/70 p-5 space-y-3">
                <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-bold text-orchia-violet dark:text-white">{language === 'ru' ? 'Последние 5 сканирований' : 'Last 5 scans'}</h2><p className="text-xs text-slate-500">{language === 'ru' ? 'История самостоятельных распознаваний' : 'Standalone identification history'}</p></div><Button size="sm" variant="outline" onClick={refreshScannerHistory} disabled={scannerHistoryLoading}><RefreshCw className="w-3.5 h-3.5 mr-1.5" />{language === 'ru' ? 'Обновить' : 'Refresh'}</Button></div>
                {scannerHistoryLoading ? <p className="text-xs text-slate-500">{language === 'ru' ? 'Загрузка…' : 'Loading…'}</p> : scannerHistory.length ? <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">{scannerHistory.map((entry) => { const saved = entry.scan_result as unknown as OrchidIdentificationResult | null; return <button key={entry.id} type="button" disabled={!saved} onClick={() => { setScannerResult(saved); setScannerImage(entry.image_url || null); setScannerCurrentRecordId(entry.id); }} className="flex items-center gap-3 rounded-2xl border border-slate-200/70 dark:border-slate-700/70 p-3 text-left disabled:opacity-50">{entry.image_url ? <img src={entry.image_url} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" /> : <Flower2 className="w-6 h-6" />}<span className="min-w-0 flex-1"><span className="block text-xs font-semibold truncate text-slate-800 dark:text-white">{[saved?.genus, saved?.species].filter(Boolean).join(' ') || (language === 'ru' ? 'Орхидея' : 'Orchid')}</span><span className="block text-[11px] text-slate-500 mt-1">{entry.created_at ? new Date(entry.created_at).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US') : ''}</span></span></button>; })}</div> : <p className="text-xs text-slate-500 py-2">{language === 'ru' ? 'История пока пуста.' : 'No scans yet.'}</p>}
              </section>
            </div>
          )}

          {/* ========================================================
              TAB 3: AI DOCTOR (DIAGNOSIS SCANNER)
             ======================================================== */}
          {activeTab === 'scanner' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">

              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Stethoscope className="w-7 h-7 text-orchia-turquoise" />
                  {t('doctor.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('doctor.subtitle')}
                </p>
              </div>

              <section className="rounded-3xl border border-[#d8b783]/25 bg-white/70 dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-orchia-violet dark:text-white">
                      {language === 'ru' ? 'История сканирований' : 'Scan history'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {language === 'ru' ? 'Ваши предыдущие заключения AI-Доктора' : 'Your previous AI Doctor reports'}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="rounded-xl" disabled={doctorHistoryLoading} onClick={async () => {
                    setDoctorHistoryLoading(true);
                    try { setDoctorHistory(await supabaseService.getScanHistory(30)); }
                    catch { showError(language === 'ru' ? 'Не удалось загрузить историю' : 'Could not load history'); }
                    finally { setDoctorHistoryLoading(false); }
                  }}>
                    <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${doctorHistoryLoading ? 'animate-spin' : ''}`} />
                    {language === 'ru' ? 'Обновить' : 'Refresh'}
                  </Button>
                </div>
                {doctorHistoryLoading ? (
                  <p className="text-xs text-slate-500 py-3">{language === 'ru' ? 'Загружаем историю…' : 'Loading history…'}</p>
                ) : doctorHistory.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {doctorHistory.map((entry) => {
                      const savedResult = entry.scan_result as unknown as OrchidScanResult | null;
                      const identification = savedResult?.identification;
                      const scientificName = identification
                        ? [identification.genus, identification.species].filter(Boolean).join(' ') || identification.grex || identification.cultivar || (language === 'ru' ? 'Орхидея' : 'Orchid')
                        : (language === 'ru' ? 'Предыдущее сканирование' : 'Previous scan');
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          disabled={!savedResult}
                          onClick={() => {
                            if (!savedResult) return;
                            setDoctorResult(savedResult);
                            setDoctorPhotos([]);
                            setDoctorsGateDenied(false);
                            setDoctorMsgs([]);
                          }}
                          className="flex items-center gap-3 rounded-2xl border border-slate-200/70 dark:border-slate-700/70 bg-white/70 dark:bg-slate-950/40 p-3 text-left hover:border-[#d8b783]/60 transition-colors disabled:opacity-60"
                        >
                          {entry.image_url ? (
                            <img src={entry.image_url} alt="" className="w-14 h-14 rounded-xl object-cover shrink-0" />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-orchia-turquoise/10 flex items-center justify-center shrink-0">
                              <Stethoscope className="w-5 h-5 text-orchia-turquoise" />
                            </div>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{scientificName}</span>
                            <span className="block text-[11px] text-slate-500 mt-1">
                              {entry.created_at ? new Date(entry.created_at).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US') : ''}
                            </span>
                            <span className="block text-[11px] text-slate-500 mt-1">
                              {language === 'ru' ? 'Состояние' : 'Health'}: {entry.health_score ?? '—'}/100
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 py-3">
                    {language === 'ru' ? 'Здесь будут храниться все ваши сканирования, даже если растение не добавлено в коллекцию.' : 'Your scans will appear here, including scans not linked to a collection plant.'}
                  </p>
                )}
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">

                {/* AI Doctor Consultation Card (M16) */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-orchia-card space-y-6">

                  {/* Plant selector */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {t('doctor.plantLabel')}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setDoctorPlantId('')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          doctorPlantId === '' ? 'bg-orchia-turquoise/10 border-orchia-turquoise text-orchia-turquoise' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {t('doctor.noPlantRequired')}
                      </button>
                      {plants.slice(0, 12).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setDoctorPlantId(p.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors max-w-full truncate ${
                            doctorPlantId === p.id ? 'bg-orchia-turquoise/10 border-orchia-turquoise text-orchia-turquoise' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                    {plants.length === 0 && (
                      <p className="text-xs text-slate-400">
                        {t('doctor.startWithPlant')}{' '}
                        <button type="button" className="text-orchia-turquoise underline" onClick={() => setActiveTab('collection')}>
                          {t('doctor.myCollection')}
                        </button>
                      </p>
                    )}
                  </div>

                  {/* Photo grid */}
                  <div className="space-y-3">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {t('doctor.addPhoto')}
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      {doctorPhotos.map((photo, i) => (
                        <div key={i} className="relative group aspect-square rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
                          <img src={photo} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                          <span className="absolute top-1 left-1 text-[10px] font-bold text-white bg-black/50 rounded-md px-1.5 py-0.5">
                            {t('doctor.photoCount', { n: i + 1 })}
                          </span>
                          <button
                            type="button"
                            aria-label={t('doctor.removePhoto')}
                            onClick={() => handleDoctorRemovePhoto(i)}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {doctorPhotos.length < MAX_DOCTOR_PHOTOS && (
                        <label className="aspect-square rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center cursor-pointer hover:border-orchia-turquoise transition-colors text-slate-400">
                          <Camera className="w-6 h-6 mb-1" />
                          <span className="text-[10px] font-semibold px-1 text-center">+ {t('doctor.addPhoto')}</span>
                          <input type="file" accept="image/*" multiple className="hidden" onChange={handleDoctorPhotoUpload} />
                        </label>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">{t('doctor.maxPhotos')}</p>
                    <div className="rounded-xl bg-orchia-soft/60 dark:bg-slate-800/50 p-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      <Leaf className="inline w-3.5 h-3.5 mr-1 text-orchia-turquoise" />
                      {t('doctor.photosHint')}
                    </div>
                  </div>

                  {/* User description */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {t('doctor.additionalInfo')}
                    </label>
                    <textarea
                      value={doctorDescription}
                      onChange={(e) => setDoctorDescription(e.target.value)}
                      placeholder={t('doctor.descriptionPlaceholder')}
                      rows={4}
                      className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-orchia-turquoise resize-none"
                    />
                  </div>

                  <Button
                    onClick={handleRunDoctor}
                    disabled={!doctorPhotos.length || doctorLoading}
                    className="w-full orchia-gradient-btn rounded-2xl py-6 font-bold text-base shadow-orchia"
                  >
                    {doctorLoading ? (
                      <span className="flex items-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin" />
                        {t('doctor.multiAnalyzing')}
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        {t('doctor.analyzeBtn')}
                      </span>
                    )}
                  </Button>
                </div>

                {/* Results Card */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-orchia-card space-y-6">
                  {doctorsGateDenied ? (
                    <div className="space-y-5 text-center py-4">
                      <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <TriangleAlert className="w-8 h-8 text-slate-400" />
                      </div>
                      <div className="space-y-1">
                        <strong className="block text-base font-bold text-orchia-violet dark:text-white">
                          {t('doctor.notOrchidDoctorTitle')}
                        </strong>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                          {t('doctor.notOrchidDoctorSub')}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setDoctorsGateDenied(false);
                          setDoctorResult(null);
                          setDoctorMsgs([]);
                        }}
                        className="rounded-xl text-xs mx-auto"
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                        {t('doctor.changePhoto')}
                      </Button>
                    </div>
                  ) : doctorResult ? (
                    <div className="space-y-6">
                      {/* AI Doctor conclusion header */}
                      <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7c3aed]/30 to-[#10b981]/20 flex items-center justify-center shrink-0">
                          <Stethoscope className="w-5 h-5 text-orchia-pink" />
                        </div>
                        <div>
                          <span className="text-[11px] font-bold text-orchia-turquoise uppercase tracking-wider block">
                            {t('doctor.doctorsConclusion')}
                          </span>
                          {doctorResult.identification?.genus && (
                            <h3 className="text-lg font-extrabold text-orchia-violet dark:text-white">
                              {[doctorResult.identification.genus, doctorResult.identification.species].filter(Boolean).join(' ')}
                              {cleanHybridName(doctorResult.identification.hybrid) ? <span className="text-sm font-normal text-slate-500">({cleanHybridName(doctorResult.identification.hybrid)})</span> : null}
                            </h3>
                          )}
                          {(doctorResult.identification.grex || doctorResult.identification.cultivar || doctorResult.identification.variety || doctorResult.identification.hybrid_parentage?.length) ? (
                            <div className="mt-1 space-y-1 text-xs text-slate-500">
                              {doctorResult.identification.grex ? <p><strong>Grex:</strong> <span className="italic">{doctorResult.identification.grex}</span></p> : null}
                              {doctorResult.identification.cultivar ? <p><strong>{language === 'ru' ? 'Культивар:' : 'Cultivar:'}</strong> <span className="italic">{doctorResult.identification.cultivar}</span></p> : null}
                              {doctorResult.identification.variety ? <p><strong>{language === 'ru' ? 'Разновидность:' : 'Variety:'}</strong> <span className="italic">{doctorResult.identification.variety}</span></p> : null}
                              {doctorResult.identification.hybrid_parentage?.length ? <p><strong>{language === 'ru' ? 'Родительские формы:' : 'Parentage:'}</strong> {doctorResult.identification.hybrid_parentage.join(' × ')}</p> : null}
                            </div>
                          ) : null}
                          {doctorResult.identification.candidate_names?.length ? (
                            <div className="mt-2 text-xs text-slate-500">
                              <p className="font-semibold">{language === 'ru' ? 'Возможные варианты определения' : 'Possible identification candidates'}</p>
                              {doctorResult.identification.candidate_names.map((candidate, candidateIndex) => (
                                <p key={candidate.name + candidateIndex}>{candidate.name} · {candidate.rank} · {Math.round(candidate.confidence)}% — {candidate.basis}</p>
                              ))}
                            </div>
                          ) : null}
                          {doctorResult.identification.identification_limitations?.length ? (
                            <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                              {doctorResult.identification.identification_limitations.join(' ')}
                            </p>
                          ) : null}
                          {confidencePercent(doctorResult.identification?.confidence) !== null && (
                            <div className="text-xs text-slate-500">
                              {t('doctor.confidence', { percent: confidencePercent(doctorResult.identification.confidence) })}
                            </div>
                          )}
                          {doctorResult.identification.taxonomic_rank && doctorResult.identification.taxonomic_rank !== 'unknown' ? (
                            <div className="text-[11px] text-slate-500">
                              {language === 'ru' ? 'Уровень определения: ' : 'Identification level: '}
                              {({
                                genus: language === 'ru' ? 'род' : 'genus',
                                species: language === 'ru' ? 'вид' : 'species',
                                hybrid: language === 'ru' ? 'гибрид' : 'hybrid',
                                grex: 'grex',
                                cultivar: language === 'ru' ? 'культивар' : 'cultivar',
                                variety: language === 'ru' ? 'разновидность' : 'variety',
                              } as Record<string, string>)[doctorResult.identification.taxonomic_rank] || doctorResult.identification.taxonomic_rank}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {doctorResult.reference_sources?.length ? (
                        <div className="rounded-2xl border border-[#d8b783]/25 bg-[#d8b783]/5 p-4 space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#b89562]">
                            {language === 'ru' ? 'Таксономическая сверка по открытым источникам' : 'Taxonomy cross-check from open sources'}
                          </h4>
                          <ul className="space-y-1.5">
                            {doctorResult.reference_sources.map((reference, idx) => (
                              <li key={reference.source + reference.url + idx} className="text-sm">
                                <a href={reference.url} target="_blank" rel="noopener noreferrer" className="text-orchia-turquoise underline underline-offset-2">
                                  {reference.source}: <span className="italic">{reference.scientific_name}</span>
                                </a>
                                {reference.rank ? <span className="ml-1 text-xs text-slate-500">({reference.rank})</span> : null}
                                {typeof reference.confidence === 'number' ? <span className="ml-1 text-xs text-slate-500">· {reference.confidence}%</span> : null}
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] leading-relaxed text-slate-500">
                            {language === 'ru'
                              ? 'Сверка помогает проверить научное название. Она не доказывает сорт, гибрид или происхождение конкретного экземпляра.'
                              : 'These references help check the scientific name. They do not prove the cultivar, hybrid, or provenance of this individual plant.'}
                          </p>
                        </div>
                      ) : null}

                      {/* Health score */}
                      <div className="flex items-center gap-5">
                        <HealthRing score={doctorResult.analysis.health_score} size={96} strokeWidth={8} showLabel={false} />
                        <div className="space-y-1">
                          <div className="flex items-baseline gap-1">
                            <span className="text-3xl font-extrabold text-orchia-violet dark:text-white">
                              {doctorResult.analysis.health_score}
                            </span>
                            <span className="text-sm text-slate-400">/ 100</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge className={`text-[10px] ${doctorResult.analysis.overall_status === 'healthy' ? 'bg-emerald-50 text-emerald-600' : doctorResult.analysis.overall_status === 'attention' ? 'bg-amber-50 text-amber-600' : 'bg-red-50 text-red-600'}`}>
                              {doctorResult.analysis.overall_status === 'healthy' ? <Check className="w-3 h-3" /> : <TriangleAlert className="w-3 h-3" />}
                              {doctorResult.analysis.overall_status === 'healthy' ? t('status.healthy') : doctorResult.analysis.overall_status === 'attention' ? t('status.attention') : t('status.critical')}
                            </Badge>
                          </div>
                          {doctorResult.analysis.overall_status !== 'healthy' && (
                            <p className="text-xs text-slate-500">{t('doctor.damageSignsFound')}</p>
                          )}
                        </div>
                      </div>

                      {/* What I see (visually confirmed) */}
                      {doctorResult.analysis.detected_signs.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <TriangleAlert className="w-3.5 h-3.5 text-amber-500" /> {t('doctor.whatISee')}
                          </h4>
                          <ul className="space-y-1.5">
                            {doctorResult.analysis.detected_signs.map((sign, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                                <TriangleAlert className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                                <span>{localizeSign({ t, language }, sign)}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Possible causes */}
                      {doctorResult.analysis.possible_causes.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">{t('doctor.possibleCauses')}</h4>
                          <ul className="space-y-1.5">
                            {doctorResult.analysis.possible_causes.map((cause, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-orchia-turquoise mt-2 shrink-0" />
                                <span>{cause}</span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-xs italic text-slate-400">{t('doctor.probableCauses')}</p>
                        </div>
                      )}

                      {/* Recommendations */}
                      {doctorResult.analysis.recommendations.length > 0 && (
                        <div className="space-y-2 rounded-2xl bg-orchia-soft/60 dark:bg-slate-800/50 p-4">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-orchia-turquoise flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" /> {t('doctor.whatToDoNow')}
                          </h4>
                          <ol className="space-y-1.5 list-decimal list-inside">
                            {doctorResult.analysis.recommendations.map((rec, idx) => (
                              <li key={idx} className="text-sm text-slate-700 dark:text-slate-200">{rec}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {/* Owner reported (user description as context only) */}
                      {doctorDescription.trim() && (
                        <div className="space-y-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5" /> {t('doctor.userReported')}
                          </h4>
                          <p className="text-sm text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{doctorDescription}</p>
                          <p className="text-[11px] italic text-slate-400">{t('doctor.reportedAsContext')}</p>
                        </div>
                      )}

                      {/* FOLLOW-UP AI Doctor chat */}
                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <Stethoscope className="w-4 h-4 text-orchia-pink" />
                          <h4 className="text-sm font-bold text-orchia-violet dark:text-white">{t('doctor.followUpQuestion')}</h4>
                        </div>
                        <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                          {doctorMsgs.map((m) => (
                            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                                m.role === 'user'
                                  ? 'bg-orchia-turquoise/15 text-slate-800 dark:text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              }`}>
                                {m.content}
                              </div>
                            </div>
                          ))}
                          {doctorMsgLoading && (
                            <div className="flex items-center gap-2 text-xs text-slate-400">
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" /> {t('doctor.consulting')}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <textarea
                            value={doctorMsgInput}
                            onChange={(e) => setDoctorMsgInput(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleDoctorFollowUp(); } }}
                            placeholder={t('doctor.consultPlaceholder')}
                            rows={2}
                            className="flex-1 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orchia-turquoise resize-none"
                          />
                          <Button
                            onClick={() => handleDoctorFollowUp()}
                            disabled={doctorMsgLoading}
                            className="orchia-gradient-btn rounded-2xl px-4 shrink-0"
                          >
                            <Send className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : gateDenied ? (


                    <div className="space-y-5 text-center py-4">
                      <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <TriangleAlert className="w-8 h-8 text-slate-400" />
                      </div>
                      <div className="space-y-1">
                        <strong className="block text-base font-bold text-orchia-violet dark:text-white">
                          {t('doctor.notOrchidTitle')}
                        </strong>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                          {t('doctor.notOrchidSub')}
                        </p>
                        <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                          {t('doctor.notOrchidHint')}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setGateDenied(false);
                          setScanImage(null);
                          setScanResult(null);
                          setIdResult(null);
                          setScanKnowledge(null);
                        }}
                        className="rounded-xl text-xs mx-auto"
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                        {t('doctor.changePhoto')}
                      </Button>
                    </div>
                  ) : scanResult || idResult ? (
                    <div className="space-y-6">

                      {/* Botanical Specimen Identification */}
                      {idResult && (
                        <div className="space-y-1 border-b border-slate-100 dark:border-slate-800 pb-4">
                          <span className="text-[11px] font-bold text-orchia-turquoise uppercase tracking-wider">
                            {t('doctor.botanicalSpecimen')}
                          </span>
                          <h3 className="text-xl font-extrabold text-orchia-violet dark:text-white">
                            {[idResult.genus, idResult.species].filter((part) => typeof part === 'string' && part.trim() && !/^(?:null|undefined|unknown)$/i.test(part.trim())).join(' ')} {cleanHybridName(idResult.hybrid) ? <span className="text-sm font-normal text-slate-500">({cleanHybridName(idResult.hybrid)})</span> : null}
                          </h3>
                          {confidencePercent(idResult.confidence) !== null && <div className="text-xs text-slate-500">{t('doctor.confidence', { percent: confidencePercent(idResult.confidence) })}</div>}
                        </div>
                      )}

                      {scanReferences.length > 0 && (
                        <div className="rounded-2xl border border-[#d8b783]/25 bg-[#d8b783]/5 p-4 space-y-2 text-left">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#b89562]">
                            {language === 'ru' ? 'Таксономическая сверка по открытым источникам' : 'Taxonomy cross-check from open sources'}
                          </h4>
                          <ul className="space-y-1.5">
                            {scanReferences.map((reference, idx) => (
                              <li key={reference.source + reference.url + idx} className="text-sm">
                                <a href={reference.url} target="_blank" rel="noopener noreferrer" className="text-orchia-turquoise underline underline-offset-2">
                                  {reference.source}: <span className="italic">{reference.scientific_name}</span>
                                </a>
                                {reference.rank ? <span className="ml-1 text-xs text-slate-500">({reference.rank})</span> : null}
                                {typeof reference.confidence === 'number' ? <span className="ml-1 text-xs text-slate-500">· {reference.confidence}%</span> : null}
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] leading-relaxed text-slate-500">
                            {language === 'ru'
                              ? 'Сверка помогает проверить научное название, но не подтверждает сорт или происхождение конкретного растения.'
                              : 'These references help check the scientific name, but do not prove the cultivar or provenance of this individual plant.'}
                          </p>
                        </div>
                      )}

                      {/* Premium Diagnostic Result — M15 */}
                      {scanResult && (
                        <div className="space-y-5">
                          {/* Status and health score overview */}
                          <div className="flex items-center justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{t('doctor.assessment')}</span>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold capitalize ${
                                  scanResult.overall_status === 'healthy'
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    : scanResult.overall_status === 'attention'
                                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                                    : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                                }`}>
                                  {scanResult.overall_status === 'healthy' ? <Check className="w-3.5 h-3.5" /> : <TriangleAlert className="w-3.5 h-3.5" />}
                                  {scanResult.overall_status === 'healthy' ? t('status.healthy') : scanResult.overall_status === 'attention' ? t('status.attention') : t('status.critical')}
                                </span>
                              </div>
                            </div>
                            <HealthRing score={scanResult.health_score} size={96} strokeWidth={8} showLabel={false} />
                          </div>

                          {/* Health score + short explanation */}
                          <div className="flex items-center gap-3">
                            <div className="text-4xl font-black text-slate-800 dark:text-white leading-none">
                              {scanResult.health_score}
                              <span className="text-base font-bold text-slate-400">/100</span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {scanResult.overall_status === 'healthy'
                                ? t('doctor.healthyAndRobust')
                                : t('doctor.damageSignsFound')}
                            </p>
                          </div>

                          {/* Detected signs */}
                          {scanResult.detected_signs.length > 0 && (
                            <div className="space-y-2">
                              <strong className="text-xs font-bold text-slate-700 dark:text-slate-300 block uppercase">{t('doctor.detectedSigns')}</strong>
                              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                                {scanResult.detected_signs.map((sign, idx) => (
                                  <li key={idx} className="flex items-start gap-2">
                                    <TriangleAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                    <span>{localizeSign({ t, language }, sign)}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}


                          {/* Confirmed visual observations */}
                          {scanResult.visual_observations && (() => {
                            const vo = scanResult.visual_observations;
                            const obs: Array<[boolean | undefined, string]> = [
                              [vo.yellow_leaves, t('doctor.observedYellowLeaf')],
                              [vo.brown_spots, t('doctor.observedBrownSpots')],
                              [vo.black_spots, t('doctor.observedBlackSpots')],
                              [vo.wilting, t('doctor.observedWilting')],
                              [vo.wrinkling, t('doctor.observedWrinkling')],
                              [vo.root_rot_visible, t('doctor.observedRootRot')],
                              [vo.pests_visible, t('doctor.observedPests')],
                              [vo.sunburn_signs, t('doctor.observedSunburn')],
                              [vo.fungal_like_signs, t('doctor.observedFungal')],
                              [vo.bacterial_like_signs, t('doctor.observedBacterial')],
                              [vo.dehydration_signs, t('doctor.observedDehydration')],
                              [vo.overwatering_signs, t('doctor.observedOverwatering')],
                            ];
                            const shown = obs.filter(([v]) => v === true);
                            if (!shown.length && vo.roots_visible !== false) {
                              return null;
                            }
                            return (
                              <div className="space-y-2">
                                <strong className="text-xs font-bold text-slate-700 dark:text-slate-300 block uppercase">{t('doctor.visualObservations')}</strong>
                                {shown.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {shown.map(([, key]) => (
                                      <span key={key} className="inline-flex items-center gap-1 rounded-full bg-red-50 dark:bg-red-950/40 border border-red-200/60 dark:border-red-800/40 px-2.5 py-1 text-[11px] font-medium text-red-700 dark:text-red-300">
                                        <TriangleAlert className="w-3 h-3" />
                                        {key}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {vo.roots_visible === false && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">{t('doctor.rootsNotVisible')}</p>
                                )}
                              </div>
                            );
                          })()}

                          {/* Actionable Recommendations — what to do now */}
                          {scanResult.recommendations.length > 0 && (
                            <div className="p-4 rounded-2xl bg-orchia-soft/40 border border-orchia-turquoise/20 space-y-2">
                              <strong className="text-xs font-bold text-orchia-violet dark:text-white block flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-orchia-purple" />
                                {t('doctor.whatToDoNow')}
                              </strong>
                              <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                                {scanResult.recommendations.map((rec, idx) => (
                                  <li key={idx} className="flex items-start gap-2">
                                    <span className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-orchia-turquoise/10 text-orchia-turquoise text-[10px] font-bold">{idx + 1}</span>
                                    <span>{rec}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}

                          {/* Possible causes (visual fact vs cause) — M14 */}
                          {scanResult.possible_causes.length > 0 && (
                            <div className="p-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/50 dark:border-amber-800/40 space-y-2">
                              <strong className="text-xs font-bold text-slate-700 dark:text-slate-300 block uppercase">
                                {t('doctor.possibleCauses')}
                              </strong>
                              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                                {scanResult.possible_causes.map((cause, idx) => (
                                  <li key={idx} className="flex items-start gap-2">
                                    <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                    <span>{cause}</span>
                                  </li>
                                ))}
                              </ul>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                {t('doctor.causeNotConfirmed')}
                              </p>
                            </div>
                          )}

                          {/* Accuracy / uncertainty — compact */}
                          {(scanResult.visual_observations?.image_quality || (idResult?.uncertainty && idResult.uncertainty !== 'low')) && (
                            <div className="rounded-2xl p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                              <div className="flex items-center gap-1.5">
                                <Gauge className="w-3.5 h-3.5 text-slate-400" />
                                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wide">{t('doctor.accuracyAnalysis')}</span>
                              </div>
                              {scanResult.visual_observations?.image_quality === 'poor' || scanResult.visual_observations?.image_quality === 'low' ? (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('doctor.accuracyLow')}</p>
                              ) : scanResult.visual_observations?.image_quality === 'medium' ? (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('doctor.accuracyMedium')}</p>
                              ) : (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('doctor.accuracyGood')}</p>
                              )}
                              {idResult?.uncertainty && idResult.uncertainty !== 'low' && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-medium">{t('doctor.uncertaintyLabel')}:</span> {idResult.uncertainty}
                                </p>
                              )}
                            </div>
                          )}


                          <div className="text-[11px] text-slate-400">
                            {t('doctor.followUpDays', { days: scanResult.follow_up_days || 7 })}
                          </div>
                        </div>
                      )}

                    </div>
                  ) : (
                    <div className="h-72 flex flex-col items-center justify-center text-center text-slate-400 space-y-3">
                      <div className="p-4 rounded-full bg-slate-50 dark:bg-slate-800 text-slate-300">
                        <Flower2 className="w-10 h-10" />
                      </div>
                      <p className="text-sm font-medium">{t('doctor.emptyTitle')}</p>
                      <p className="text-xs text-slate-500 max-w-xs">
                        {t('doctor.emptyDesc')}
                      </p>
                    </div>
                    )}
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 4: ORCHID AI CHAT
             ======================================================== */}
          {activeTab === 'chat' && (
            <div className="orch-chat-screen space-y-6 animate-in fade-in-50 duration-300">

              <header>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Sparkles className="w-7 h-7 text-orchia-pink" />
                  {t('chat.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('chat.subtitle')}
                </p>
              </header>

              {/* Quick Prompts */}
              <div className="orch-chat-prompts flex flex-wrap gap-2">
                {quickChatPrompts.map((prompt, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSendMessage(prompt)}
                    className="text-xs px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-orchia-turquoise hover:text-orchia-violet transition-all shadow-xs"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Chat Container */}
              <div className="orch-chat-panel bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 shadow-orchia-card space-y-4">

                <div className="orch-chat-history h-96 overflow-y-auto space-y-4 pr-2">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`orch-chat-message max-w-[85%] rounded-3xl p-4 text-sm leading-relaxed ${
                          m.role === 'user'
                            ? 'orchia-gradient-btn text-white rounded-br-none shadow-orchia'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 rounded-bl-none border border-slate-200/70 dark:border-slate-700'
                        }`}
                      >
                        <p className="whitespace-pre-line">{m.content}</p>
                        <span className="text-[10px] opacity-70 block text-right mt-1.5">{m.timestamp}</span>
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-2xl text-xs flex items-center gap-2.5 text-slate-500">
                        <span className="orch-thinking" aria-hidden="true">
                          <span className="orch-thinking-dot" />
                          <span className="orch-thinking-dot" />
                          <span className="orch-thinking-dot" />
                        </span>
                        {t('chat.thinking')}
                      </div>
                    </div>
                  )}
                </div>

                <Separator className="dark:bg-slate-800" />

                {/* Input Area */}
                <div className="orch-chat-composer flex gap-2">
                  <Input
                    placeholder={t('chat.placeholder')}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 h-12 text-sm"
                  />
                  <Button
                    onClick={() => handleSendMessage()}
                    disabled={chatLoading || !chatInput.trim()}
                    className="orchia-gradient-btn rounded-2xl h-12 px-6 shadow-orchia font-bold"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 5: CARE SCHEDULE
             ======================================================== */}
          {activeTab === 'care' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Calendar className="w-7 h-7 text-orchia-turquoise" />
                  {t('care.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('care.subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                {/* Today */}
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4 shadow-orchia-card">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-orchia-violet dark:text-white">{t('care.today')}</h3>
                    <Badge className="bg-orchia-soft text-teal-700 text-[10px]">{t('care.tasksCount', { count: 2 })}</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-cyan-50 dark:bg-cyan-950/30 rounded-2xl border border-cyan-500/20 text-xs space-y-1">
                      <strong className="block font-semibold text-cyan-900 dark:text-cyan-200">{t('care.waterLunaTitle')}</strong>
                      <p className="text-slate-600 dark:text-slate-400">{t('care.waterLunaDesc')}</p>
                    </div>
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-500/20 text-xs space-y-1">
                      <strong className="block font-semibold text-amber-900 dark:text-amber-200">{t('care.inspectMayaTitle')}</strong>
                      <p className="text-slate-600 dark:text-slate-400">{t('care.inspectMayaDesc')}</p>
                    </div>
                  </div>
                </div>

                {/* This Week */}
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4 shadow-orchia-card">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-orchia-violet dark:text-white">{t('care.next3Days')}</h3>
                    <Badge variant="outline" className="text-[10px]">{t('care.tasksCount', { count: 1 })}</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-purple-50 dark:bg-purple-950/30 rounded-2xl border border-purple-500/20 text-xs space-y-1">
                      <strong className="block font-semibold text-purple-900 dark:text-purple-200">{t('care.fertilizeAuroraTitle')}</strong>
                      <p className="text-slate-600 dark:text-slate-400">{t('care.fertilizeAuroraDesc')}</p>
                    </div>
                  </div>
                </div>

                {/* Upcoming */}
                <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl space-y-4 shadow-orchia-card">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-base text-orchia-violet dark:text-white">{t('care.next2Weeks')}</h3>
                    <Badge variant="outline" className="text-[10px]">{t('common.done')}</Badge>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-2xl text-xs space-y-1">
                      <strong className="block font-semibold text-slate-800 dark:text-slate-200">{t('care.stakeLunaTitle')}</strong>
                      <p className="text-slate-500">{t('care.stakeLunaDesc')}</p>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 6: JOURNAL
             ======================================================== */}
          {activeTab === 'journal' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <BookOpen className="w-7 h-7 text-orchia-pink" />
                  {t('journal.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('journal.subtitle')}
                </p>
              </div>

              <div className="relative pl-6 border-l-2 border-orchia-soft space-y-6">

                <div className="relative space-y-2">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-orchia-turquoise border-2 border-white dark:border-slate-900 shadow-sm" />
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{t('journal.today')}</span>
                      <Badge className="bg-orchia-soft text-teal-700 text-[10px]">{t('journal.aiScanBadge')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-orchia-violet dark:text-white mt-1">{t('journal.lunaScoreTitle')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t('journal.lunaScoreDesc')}</p>
                  </div>
                </div>

                <div className="relative space-y-2">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-orchia-pink border-2 border-white dark:border-slate-900 shadow-sm" />
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{t('journal.daysAgo3')}</span>
                      <Badge variant="outline" className="text-[10px]">{t('journal.hydrationBadge')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-orchia-violet dark:text-white mt-1">{t('journal.wateredTitle')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t('journal.wateredDesc')}</p>
                  </div>
                </div>

                <div className="relative space-y-2">
                  <span className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-orchia-lilac border-2 border-white dark:border-slate-900 shadow-sm" />
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>{t('journal.daysAgo12')}</span>
                      <Badge variant="outline" className="text-[10px]">{t('journal.repotBadge')}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-orchia-violet dark:text-white mt-1">{t('journal.repotTitle')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{t('journal.repotDesc')}</p>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 7: BREEDING LAB
             ======================================================== */}
          {activeTab === 'breeding' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-orchia-violet dark:text-white flex items-center gap-2">
                  <Dna className="w-7 h-7 text-orchia-purple" />
                  {t('breeding.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {t('breeding.subtitle')}
                </p>
              </div>

              <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card text-center space-y-6">
                <div className="max-w-md mx-auto space-y-3">
                  <div className="p-4 bg-orchia-soft text-orchia-purple rounded-3xl w-16 h-16 mx-auto flex items-center justify-center">
                    <Dna className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-bold text-orchia-violet dark:text-white">{t('breeding.engineTitle')}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {t('breeding.engineDesc')}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border text-xs text-left">
                    <span className="text-slate-400 font-semibold uppercase block text-[10px]">{t('breeding.mother')}</span>
                    <strong className="text-sm text-slate-800 dark:text-slate-100 font-bold block mt-1">Luna (Harlequin)</strong>
                    <span className="text-slate-500">{t('breeding.motherDesc')}</span>
                  </div>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border text-xs text-left">
                    <span className="text-slate-400 font-semibold uppercase block text-[10px]">{t('breeding.father')}</span>
                    <strong className="text-sm text-slate-800 dark:text-slate-100 font-bold block mt-1">Aurora (Stardust)</strong>
                    <span className="text-slate-500">{t('breeding.fatherDesc')}</span>
                  </div>
                </div>

                <Button
                  onClick={() => showSuccess(t('breeding.previewGenerated'))}
                  className="orchia-gradient-btn rounded-2xl px-8 font-bold text-sm h-11 shadow-orchia"
                >
                  <Sparkles className="w-4 h-4 mr-2" /> {t('breeding.predictBtn')}
                </Button>
              </div>
            </div>
          )}

          {/* ========================================================
              TAB 8: MARKETPLACE
             ======================================================== */}
          {activeTab === 'marketplace' && (
            <M17Marketplace onAskDoctor={() => setActiveTab('scanner')} />
          )}

          {/* ========================================================
              TAB 9: PRO PRICING PLANS
             ======================================================== */}
          {activeTab === 'pricing' && (
            <div className="space-y-8 animate-in fade-in-50 duration-300">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <Badge className="bg-orchia-gradient text-white text-xs px-3 py-1">{t('pricing.badge')}</Badge>
                <h1 className="text-3xl sm:text-4xl font-extrabold text-orchia-violet dark:text-white">
                  {t('pricing.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500">
                  {t('pricing.subtitle')}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">

                {/* Free Tier */}
                <div className="p-8 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl shadow-orchia-card space-y-6 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100">{t('pricing.freeTitle')}</h3>
                      <span className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2 block">{t('pricing.freePrice')}</span>
                      <p className="text-xs text-slate-400">{t('pricing.freeDesc')}</p>
                    </div>

                    <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-500" /> {t('pricing.freeF1')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-500" /> {t('pricing.freeF2')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-500" /> {t('pricing.freeF3')}
                      </li>
                    </ul>
                  </div>

                  <Button variant="outline" className="w-full rounded-2xl h-11 text-xs font-semibold">
                    {t('pricing.currentPlan')}
                  </Button>
                </div>

                {/* Pro Tier */}
                <div className="relative p-8 bg-white dark:bg-slate-900 border-2 border-orchia-purple rounded-3xl shadow-orchia-glow space-y-6 flex flex-col justify-between">
                  <div className="absolute -top-3 right-6">
                    <span className="bg-orchia-gradient text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-sm uppercase tracking-wider">
                      {t('common.mostPopular')}
                    </span>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xl font-bold text-orchia-purple">{t('pricing.proTitle')}</h3>
                      <div className="flex items-baseline gap-1 mt-2">
                        <span className="text-3xl font-extrabold text-orchia-violet dark:text-white">{t('pricing.proPrice')}</span>
                        <span className="text-xs text-slate-400">{t('pricing.proPeriod')}</span>
                      </div>
                      <p className="text-xs text-slate-500">{t('pricing.proYearly')}</p>
                    </div>

                    <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF1')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF2')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF3')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF4')}
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-orchia-turquoise font-bold" /> {t('pricing.proF5')}
                      </li>
                    </ul>
                  </div>

                  <Button
                    onClick={() => showSuccess(t('pricing.subscribedSuccess'))}
                    className="w-full orchia-gradient-btn rounded-2xl h-11 text-xs font-bold shadow-orchia"
                  >
                    {t('pricing.upgradeBtn')}
                  </Button>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================
              TAB 10: USER PROFILE
             ======================================================== */}
          {activeTab === 'profile' && (
            <div className="space-y-8 animate-in fade-in-50 duration-300 max-w-2xl">

              {/* Header */}
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
                  <User className="w-7 h-7 text-orchia-turquoise" />
                  {t('profile.title')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">{t('profile.subtitle')}</p>
              </div>

              {/* Avatar header — exclusive Founder identity */}
              <div className={adminRole === 'owner'
                ? "relative overflow-hidden rounded-3xl border border-[#d9bd82]/70 bg-[linear-gradient(125deg,rgba(49,35,53,0.96),rgba(22,25,39,0.97)_58%,rgba(75,55,43,0.88))] p-6 sm:p-7 shadow-[0_12px_42px_rgba(8,8,18,0.32),inset_0_1px_0_rgba(255,230,184,0.16)]"
                : "orch-glass rounded-3xl p-6 sm:p-7 flex items-center gap-4"}>
                {adminRole === 'owner' && <div className="pointer-events-none absolute -right-10 -top-14 h-40 w-40 rounded-full bg-[#d9bd82]/10 blur-3xl" />}
                <div className={adminRole === 'owner'
                  ? "relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#e7cd98] bg-[linear-gradient(145deg,#8b704b,#3e3148)] text-xl font-bold text-[#fff3d6] shadow-[0_0_0_4px_rgba(217,189,130,0.13),0_0_28px_rgba(217,189,130,0.28)]"
                  : "relative w-16 h-16 shrink-0 rounded-full font-orchia-gradient-violet flex items-center justify-center text-white text-xl font-bold border border-white/20 shadow-[0_0_20px_rgba(124,58,237,0.35)]"}>
                  {profileRow?.avatar_url ? (
                    <img src={profileRow.avatar_url} alt={profileName} className="h-full w-full rounded-full object-cover" />
                  ) : adminRole === 'owner' ? (
                    <Gem className="h-8 w-8 text-[#f4dfb2] drop-shadow-[0_1px_8px_rgba(244,223,178,0.55)]" strokeWidth={1.7} />
                  ) : (
                    isEditingProfile && editName.trim()
                      ? (editName.trim().split(' ').map((p) => (p[0] || '').toUpperCase()).slice(0, 2).join('') || 'OA')
                      : profileInitials
                  )}
                  {adminRole === 'owner' && profileRow?.avatar_url && (
                    <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-[#e7cd98] bg-[#35283b] shadow-md">
                      <Gem className="h-3.5 w-3.5 text-[#f4dfb2]" strokeWidth={1.8} />
                    </span>
                  )}
                </div>
                <div className="relative min-w-0">
                  <h3 className={adminRole === 'owner' ? "text-lg font-bold text-[#fff0cf] truncate" : "text-lg font-bold text-white truncate"}>
                    {isEditingProfile ? editName.trim() || '—' : profileName}
                  </h3>
                  <p className={adminRole === 'owner' ? "text-xs text-[#e2cfaa]/80 truncate" : "text-xs text-slate-400 truncate"}>
                    {profileNickname ? `@${profileNickname}` : displayEmail}
                  </p>
                  {adminRole === 'owner' && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#d9bd82]/55 bg-[#d9bd82]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#f1d8a5]">
                      <Gem className="h-3.5 w-3.5" />
                      {language === 'ru' ? 'Основатель OrchiLife' : 'OrchiLife Founder'}
                    </div>
                  )}
                </div>
                {adminRole === 'owner' && <div className="relative ml-auto hidden shrink-0 sm:block"><Gem className="h-8 w-8 text-[#d9bd82]/70" /></div>}
              </div>

              {(adminRole === 'owner' || adminRole === 'administrator') && (
                <section className="orch-glass rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ShieldCheck className="w-5 h-5 text-[#d8b783]" />
                      <div>
                        <h2 className="text-sm font-bold text-white">{language === 'ru' ? 'Панель управления' : 'Administration panel'}</h2>
                        <p className="text-xs text-slate-400">{adminRole === 'owner' ? (language === 'ru' ? 'Владелец проекта' : 'Project owner') : (language === 'ru' ? 'Администратор' : 'Administrator')}</p>
                      </div>
                    </div>
                    <Button type="button" onClick={() => navigate('/admin')} className="orchia-gradient-btn rounded-xl">
                      {language === 'ru' ? 'Открыть' : 'Open'}
                    </Button>
                  </div>
                </section>
              )}

              {/* Personal */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('profile.personalInfo')}</h2>
                  {!isEditingProfile && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleStartEdit}
                      className="border-white/15 text-slate-200 hover:bg-white/10 rounded-xl h-8 text-xs"
                    >
                      {t('profile.edit')}
                    </Button>
                  )}
                </div>

                {isEditingProfile ? (
                  <div className="orch-glass rounded-2xl p-4 space-y-4">
                    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[.04] p-3">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border border-white/15 bg-white/5 flex items-center justify-center">
                        {profileRow?.avatar_url ? <img src={profileRow.avatar_url} alt={profileName} className="h-full w-full object-cover" /> : adminRole === 'owner' ? <Gem className="h-7 w-7 text-[#f4dfb2]" /> : <span className="text-sm font-bold text-white">{profileInitials}</span>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white">{language === 'ru' ? 'Фотография профиля' : 'Profile photo'}</p>
                        <p className="text-[11px] text-slate-400">{language === 'ru' ? 'JPG, PNG или WebP · до 5 МБ' : 'JPG, PNG, or WebP · up to 5 MB'}</p>
                      </div>
                      <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarUpload} />
                      <Button type="button" variant="outline" size="sm" disabled={avatarUploading} onClick={() => avatarInputRef.current?.click()} className="border-white/15 text-slate-200 hover:bg-white/10">
                        {avatarUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                        {language === 'ru' ? (profileRow?.avatar_url ? 'Заменить' : 'Загрузить') : (profileRow?.avatar_url ? 'Change' : 'Upload')}
                      </Button>
                      {profileRow?.avatar_url && <Button type="button" variant="ghost" size="sm" disabled={avatarUploading} onClick={handleRemoveAvatar} className="text-rose-300 hover:bg-rose-500/10">{language === 'ru' ? 'Удалить' : 'Remove'}</Button>}
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-400">{t('profile.name')}</label>
                      <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="liquid-input" />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-400">{t('profile.nickname')}</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">@</span>
                        <Input
                          value={editNickname}
                          onChange={(e) => setEditNickname(e.target.value.replace(/^@+/, ''))}
                          className="liquid-input pl-7"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">{t('profile.nicknameHint')}</p>
                      {nicknameError && (
                        <p className="text-xs text-rose-300 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5" /> {nicknameError}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-400">{t('profile.bio')}</label>
                      <Textarea
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        className="liquid-input min-h-[80px]"
                        placeholder={t('profile.bioPlaceholder')}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs text-slate-400">{t('profile.visible')}</label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditVisibility('public')}
                          className={`rounded-2xl p-3 text-left border transition-colors ${
                            editVisibility === 'public'
                              ? 'border-orchia-turquoise bg-orchia-turquoise/10'
                              : 'border-white/10 hover:bg-white/5'
                          }`}
                        >
                          <span className="text-sm font-bold text-white flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5" /> {t('profile.visibility.public')}
                          </span>
                          <span className="text-[11px] text-slate-400 block mt-1">{t('profile.visibility.publicDesc')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditVisibility('limited')}
                          className={`rounded-2xl p-3 text-left border transition-colors ${
                            editVisibility === 'limited'
                              ? 'border-orchia-turquoise bg-orchia-turquoise/10'
                              : 'border-white/10 hover:bg-white/5'
                          }`}
                        >
                          <span className="text-sm font-bold text-white flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" /> {t('profile.visibility.limited')}
                          </span>
                          <span className="text-[11px] text-slate-400 block mt-1">{t('profile.visibility.limitedDesc')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditVisibility('private')}
                          className={`rounded-2xl p-3 text-left border transition-colors ${
                            editVisibility === 'private'
                              ? 'border-orchia-turquoise bg-orchia-turquoise/10'
                              : 'border-white/10 hover:bg-white/5'
                          }`}
                        >
                          <span className="text-sm font-bold text-white flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" /> {t('profile.visibility.private')}
                          </span>
                          <span className="text-[11px] text-slate-400 block mt-1">{t('profile.visibility.privateDesc')}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-1">
                      <Button
                        variant="outline"
                        onClick={handleCancelEdit}
                        disabled={isSavingProfile}
                        className="border-white/15 text-slate-200 hover:bg-white/10 rounded-xl"
                      >
                        {t('common.cancel')}
                      </Button>
                      <Button
                        onClick={handleSaveProfile}
                        disabled={isSavingProfile}
                        className="orchia-gradient-btn rounded-xl disabled:opacity-60"
                      >
                        {isSavingProfile && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                        {isSavingProfile ? t('profile.saving') : t('common.save')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="orch-glass rounded-2xl divide-y divide-white/10">
                    <ProfileRow icon={User} label={t('profile.name')} value={profileName} />
                    {profileNickname ? (
                      <ProfileRow icon={User} label={t('profile.nickname')} value={`@${profileNickname}`} />
                    ) : null}
                    {profileRow?.bio ? (
                      <ProfileRow icon={Feather} label={t('profile.bio')} value={profileRow.bio} />
                    ) : null}
                    <ProfileRow
                      icon={(profileRow?.profile_visibility ?? profileRow?.visibility) === 'private' ? Lock : (profileRow?.profile_visibility === 'limited' ? Users : Globe)}
                      label={t('profile.visible')}
                      value={t(`profile.visibility.${profileRow?.profile_visibility ?? (profileRow?.visibility === 'private' ? 'private' : 'limited')}`)}
                    />
                    <ProfileRow icon={LogOut} label={t('profile.email')} value={displayEmail} />
                  </div>
                )}
              </section>

              {/* Preferences */}
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('profile.preferences')}</h2>
                <div className="orch-glass rounded-2xl divide-y divide-white/10">
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3 text-sm">
                      <Feather className="w-4 h-4 text-orchia-purple" />
                      <span className="text-white">{t('profile.language')}</span>
                    </div>
                    <LanguageSwitcher variant="select" />
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm">
                    <div className="flex items-center gap-3">
                      <Bell className="w-4 h-4 text-orchia-pink" />
                      <span className="text-white">{t('profile.notifications')}</span>
                    </div>
                    <span className="text-xs text-slate-400">{t('common.enabled')}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm">
                    <div className="flex items-center gap-3">
                      <Settings className="w-4 h-4 text-emerald-300" />
                      <span className="text-white">{t('profile.appearance')}</span>
                    </div>
                    <span className="text-xs text-slate-300 capitalize">{t('profile.darkMode')}</span>
                  </div>
                </div>
              </section>

              {/* About */}
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('profile.section.about')}</h2>
                <div className="orch-glass rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-3">
                    <OrchiaLogo size="sm" />
                    <span className="text-sm font-bold text-white">{t('app.name')}</span>
                  </div>
                  <p className="text-xs text-slate-500">{t('profile.version', { version: '2.5.0' })}</p>
                </div>
              </section>

              {/* Account */}
              <section className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">{t('profile.account')}</h2>
                <div className="orch-glass rounded-2xl">
                  <button
                    type="button"
                    onClick={signOut}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-sm text-rose-300 hover:bg-rose-500/10 rounded-2xl transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{t('profile.logout')}</span>
                  </button>
                </div>
              </section>

            </div>
          )}

          {/* ========================================================
              TAB 11: PEOPLE
              ======================================================== */}
          {activeTab === 'people' && (
            <div className="space-y-6 animate-in fade-in-50 duration-300">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white flex items-center gap-2">
                  <Users className="w-7 h-7 text-orchia-turquoise" />
                  {t('nav.people')}
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">{t('social.people.subtitle')}</p>
              </div>
              <PeopleList />
            </div>
          )}

          {/* ========================================================
              TAB 11: COMMUNITY
              ======================================================== */}
          {activeTab === 'community' && (
            <M17Community onAskDoctor={() => setActiveTab('scanner')} />
          )}


          {/* ========================================================
              TAB 13: SETTINGS (SYSTEM)
             ======================================================== */}
          {activeTab === 'settings' && (
            <M17Settings onCollectionDeleted={() => setPlants([])} />
          )}

          {/* ========================================================
              TAB 14: NOTIFICATIONS
             ======================================================== */}
          {activeTab === 'notifications' && (
            <NotificationsScreen />
          )}

          {/* ========================================================
              TAB 15: SUPPORT ORCHIA / MY LEVEL
             ======================================================== */}
          {activeTab === 'support' && (
            <SupportScreen />
          )}

          {/* ========================================================
              TAB 16: ADVERTISING & PARTNERSHIPS
             ======================================================== */}
          {activeTab === 'advertising' && (
            <AdvertisingScreen />
          )}


        </div>
      </main>

      {/* Mobile Bottom Navigation Bar — adapted to the new IA */}
      <div className="orchilife-mobile-nav md:hidden fixed bottom-0 left-0 right-0 bg-[#111412] border-t border-[#b18462]/30 px-3 py-2 z-50 flex items-center justify-around shadow-[0_-8px_24px_rgba(0,0,0,.35)]">
        <button
          onClick={() => selectTab('home')}
          className={`flex min-h-11 flex-1 flex-col items-center gap-1 text-[10px] py-1 ${activeTab === 'home' ? 'text-[#b18462] font-bold' : 'text-slate-400'}`}
          aria-label={t('nav.home')}
        >
          <Home className="w-5 h-5" />
          <span>{t('nav.home')}</span>
        </button>

        <button
          onClick={() => selectTab('collection')}
          className={`flex min-h-11 flex-1 flex-col items-center gap-1 text-[10px] py-1 ${activeTab === 'collection' ? 'text-[#b18462] font-bold' : 'text-slate-400'}`}
          aria-label={t('nav.collection')}
        >
          <Flower2 className="w-5 h-5" />
          <span>{t('nav.collection')}</span>
        </button>

        {/* Center Floating AI Scan FAB */}
        <button
          onClick={() => setActiveTab('scanner')}
          className="relative -top-4 flex h-12 w-12 items-center justify-center rounded-full border border-[#b18462] bg-[#1b201d] text-[#eee9df] shadow-[0_8px_18px_rgba(0,0,0,.45)] transition-transform active:scale-95"
          aria-label={t('nav.doctor')}
        >
          <Camera className="w-6 h-6" />
        </button>

        <button
          onClick={() => selectTab('community')}
          className={`flex min-h-11 flex-1 flex-col items-center gap-1 text-[10px] py-1 ${activeTab === 'community' ? 'text-[#b18462] font-bold' : 'text-slate-400'}`}
          aria-label={t('nav.community')}
        >
          <Users className="w-5 h-5" />
          <span>{t('nav.community')}</span>
        </button>

        <button
          onClick={() => selectTab('profile')}
          className={`flex min-h-11 flex-1 flex-col items-center gap-1 text-[10px] py-1 ${activeTab === 'profile' ? 'text-[#b18462] font-bold' : 'text-slate-400'}`}
          aria-label={t('nav.profile')}
        >
          <User className="w-5 h-5" />
          <span>{t('nav.profile')}</span>
        </button>
      </div>

      {/* ===== DELETE CONFIRMATION MODAL ===== */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('collection.deleteTitle')}
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="orch-glass rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-orchia-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-rose-500/15 text-rose-300">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{t('collection.deleteTitle')}</h3>
                  <p className="text-xs text-slate-400 truncate max-w-[16rem]">{deleteTarget.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{t('collection.deleteDesc')}</p>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <Button variant="outline" onClick={() => setDeleteTarget(null)} className="border-white/15 text-slate-200 hover:bg-white/10">
                {t('common.cancel')}
              </Button>
              <Button onClick={handleDeletePlant} disabled={deleteBusy} className="bg-rose-500/90 hover:bg-rose-500 text-white disabled:opacity-60">
                {deleteBusy ? t('common.loading') : t('common.delete')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ===== AI LIMIT EXHAUSTED MODAL ===== */}
      {limitBlocked && (
        <div
          className="fixed inset-0 z-[92] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('premium.limitTitle')}
          onClick={() => setLimitBlocked(false)}
        >
          <div
            className="orch-glass rounded-3xl w-full max-w-sm p-6 space-y-4 shadow-orchia-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-amber-500/15 text-amber-300">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">{t('premium.limitTitle')}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLimitBlocked(false)}
                aria-label={t('common.close')}
                className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{t('premium.limitDesc')}</p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch justify-end gap-2.5">
              <Button variant="outline" onClick={() => setLimitBlocked(false)} className="border-white/15 text-slate-200 hover:bg-white/10">
                {t('common.cancel')}
              </Button>
              <Link to="/premium" className="inline-flex">
                <Button onClick={() => setLimitBlocked(false)} className="orchia-gradient-btn w-full">
                  {t('premium.goPremium')}
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* ===== ADD ORCHID WIZARD (multi-step) ===== */}
      {showAddWizard && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={t('collection.addOrchid')}
          onClick={() => { setAddFromScannerScanId(null); setAddScannerResult(null); setShowAddWizard(false); }}
        >
          <div
            className="orch-glass rounded-3xl w-full max-w-2xl my-auto p-6 sm:p-8 space-y-6 shadow-orchia-card"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-orchia-violet/20 text-orchia-purple">
                  <Flower2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-white">{t('collection.addOrchid')}</h3>
                  <p className="text-xs text-slate-400">{t('add.step1Desc')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setAddFromScannerScanId(null); setAddScannerResult(null); setShowAddWizard(false); }}
                aria-label={t('common.close')}
                className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-2">
              {([1, 2, 3] as const).map((s) => (
                <div key={s} className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      addStep >= s ? 'bg-gradient-to-r from-orchia-purple to-emerald-400' : ''
                    }`}
                  />
                </div>
              ))}
            </div>

            {/* -------- STEP 1: Photo upload -------- */}
            {addStep === 1 && (
              <div className="space-y-5">
                <p className="text-sm text-slate-300 font-medium">{t('add.step1')}</p>
                <label
                  className={`block w-full cursor-pointer rounded-3xl border-2 border-dashed transition-colors overflow-hidden ${
                    addImage
                      ? 'border-emerald-400/40 bg-emerald-400/5'
                      : 'border-white/15 bg-white/5 hover:border-orchia-purple/50'
                  }`}
                >
                  {addImage ? (
                    <div className="relative h-64 w-full group">
                      <img src={addImage} alt={t('add.step1')} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="flex items-center gap-2 text-sm font-semibold text-white">
                          <ImagePlus className="w-4 h-4" /> {t('doctor.changePhoto')}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
                      <div className="p-4 rounded-2xl bg-orchia-violet/15 text-orchia-purple">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                      <p className="text-base font-semibold text-white">{t('add.dragDrop')}</p>
                      <p className="text-xs text-slate-400">{t('add.step1Desc')}</p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <Button
                          type="button"
                          onClick={handleAddUploadClick}
                          className="bg-orchia-violet/20 hover:bg-orchia-violet/30 text-white border border-white/10"
                        >
                          <Upload className="w-4 h-4 mr-2" /> {t('add.upload')}
                        </Button>
                        <Button
                          type="button"
                          onClick={handleAddUploadClick}
                          className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 border border-white/10"
                        >
                          <Camera className="w-4 h-4 mr-2" /> {t('add.takePhoto')}
                        </Button>
                      </div>
                    </div>
                  )}
                  <input ref={addFileRef} type="file" accept="image/*" className="hidden" onChange={handleAddUpload} />
                </label>

                {addImage && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddDetect}
                    disabled={addDetecting}
                    className="w-full border-white/15 text-slate-200 hover:bg-white/10"
                  >
                    {addDetecting ? (
                      <span className="flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" /> {t('doctor.analyzing')}
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4" /> {t('add.aiDetected')}
                      </span>
                    )}
                  </Button>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setAddFromScannerScanId(null); setAddScannerResult(null); setShowAddWizard(false); }}
                    className="border-white/15 text-slate-200 hover:bg-white/10"
                  >
                    {t('common.cancel')}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => addImage && setAddStep(2)}
                    disabled={!addImage}
                    className="orchia-gradient-btn text-white"
                  >
                    {t('common.continue')} <ChevronRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              </div>
            )}

            {/* -------- STEP 2: Plant information -------- */}
            {addStep === 2 && (
              <div className="space-y-4">
                <p className="text-sm text-slate-300 font-medium">{t('add.step2')}</p>

                {addDetected && (
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-2xl bg-emerald-500/10 text-emerald-200 text-xs">
                    <Sparkles className="w-4 h-4 text-emerald-300" />
                    {t('add.aiDetected')}: {addDetected.genus || ''} {addDetected.species || ''}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label={t('add.name')} required>
                    <Input
                      value={addInfo.name}
                      onChange={(e) => setAddInfo((v) => ({ ...v, name: e.target.value }))}
                      placeholder={t('add.name')}
                      className="orch-input"
                    />
                  </Field>
                  <Field label={t('add.species')}>
                    <Input
                      value={addInfo.species}
                      onChange={(e) => setAddInfo((v) => ({ ...v, species: e.target.value }))}
                      placeholder={t('add.species')}
                      className="orch-input"
                    />
                  </Field>
                  <Field label={t('add.acquired')}>
                    <Input
                      type="date"
                      value={addInfo.acquired}
                      onChange={(e) => setAddInfo((v) => ({ ...v, acquired: e.target.value }))}
                      className="orch-input"
                    />
                  </Field>
                  <Field label={t('add.location')}>
                    <Input
                      value={addInfo.location}
                      onChange={(e) => setAddInfo((v) => ({ ...v, location: e.target.value }))}
                      placeholder={t('add.location')}
                      className="orch-input"
                    />
                  </Field>
                  <Field label={t('add.potSize')}>
                    <Input
                      value={addInfo.potSize}
                      onChange={(e) => setAddInfo((v) => ({ ...v, potSize: e.target.value }))}
                      placeholder={t('add.potSize')}
                      className="orch-input"
                    />
                  </Field>
                  <Field label={t('add.substrate')}>
                    <Input
                      value={addInfo.substrate}
                      onChange={(e) => setAddInfo((v) => ({ ...v, substrate: e.target.value }))}
                      placeholder={t('add.substrate')}
                      className="orch-input"
                    />
                  </Field>
                </div>
                <Field label={t('add.notes')}>
                  <Input
                    value={addInfo.notes}
                    onChange={(e) => setAddInfo((v) => ({ ...v, notes: e.target.value }))}
                    placeholder={t('add.notes')}
                    className="orch-input"
                  />
                </Field>

                <div className="flex items-center justify-between gap-2.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAddStep(1)}
                    className="border-white/15 text-slate-200 hover:bg-white/10"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1.5" /> {t('common.back')}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setAddStep(3)}
                    disabled={!addInfo.name.trim()}
                    className="orchia-gradient-btn text-white"
                  >
                    {t('common.continue')} <ChevronRight className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              </div>
            )}


            {/* -------- STEP 3: Confirmation -------- */}
            {addStep === 3 && (
              <div className="space-y-5">
                <p className="text-sm text-slate-300 font-medium">{t('add.step3')}</p>

                <div className="flex items-center gap-4 p-4 rounded-3xl bg-white/5 border border-white/10">
                  {addImage ? (
                    <img src={addImage} alt={addInfo.name} className="w-20 h-20 rounded-2xl object-cover" />
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-orchia-violet/20 flex items-center justify-center text-3xl">
                      🌱
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-white truncate">{addInfo.name || '—'}</p>
                    <p className="text-xs text-slate-400 truncate">{addInfo.species || '—'}</p>
                  </div>
                </div>

                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/5">
                    <span className="text-slate-400">{t('add.initialHealth')}</span>
                    {addDetected?.health_score != null ? (
                      <span className="flex items-center gap-2 font-semibold">
                        <span
                          className={`w-2 h-2 rounded-full shadow-[0_0_8px_currentColor] ${
                            addDetected.health_score >= 80
                              ? 'bg-emerald-400 text-emerald-400'
                              : addDetected.health_score >= 60
                              ? 'bg-amber-400 text-amber-400'
                              : 'bg-rose-400 text-rose-400'
                          }`}
                        />
                        <span className="text-white">{addDetected.health_score} / 100</span>
                        <span className="text-xs capitalize text-slate-400">
                          {t(`status.${addDetected.health_status || 'healthy'}`)}
                        </span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 text-emerald-300 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_currentColor]" />
                        75 / 100
                      </span>
                    )}
                  </div>
                  {addDetected?.confidence != null && (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/5">
                      <span className="text-slate-400">{t('add.aiConfidence')}</span>
                      <span className="text-white font-semibold">
                        {confidencePercent(addDetected.confidence) !== null ? `${confidencePercent(addDetected.confidence)}%` : '—'}
                      </span>
                    </div>
                  )}
                  {addDetected?.uncertainty && (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/5">
                      <span className="text-slate-400">{t('add.aiUncertainty')}</span>
                      <span className="text-white font-semibold">{addDetected.uncertainty}</span>
                    </div>
                  )}
                  {addDetected?.detected_signs?.length ? (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/5">
                      <span className="text-slate-400">{t('add.aiSigns')}</span>
                      <span className="text-white text-right">{addDetected.detected_signs.slice(0, 3).join(', ')}</span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/5">
                    <span className="text-slate-400">{t('add.careProfile')}</span>
                    <span className="text-white font-semibold">{t('health.title')}</span>
                  </div>
                  {addInfo.location && (
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/5">
                      <span className="text-slate-400">{t('add.location')}</span>
                      <span className="text-white truncate">{addInfo.location}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setAddStep(2)}
                    className="border-white/15 text-slate-200 hover:bg-white/10"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1.5" /> {t('common.back')}
                  </Button>
                  <Button
                    type="button"
                    onClick={handleAddSave}
                    disabled={addSaving}
                    className="orchia-gradient-btn text-white"
                  >
                    {addSaving ? (
                      <span className="flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin" /> {t('add.adding')}
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <Plus className="w-4 h-4" /> {t('add.toCollection')}
                      </span>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
        {required && <span className="text-rose-400"> *</span>}
      </label>
      {children}
    </div>
  );
}

function ProfileRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5 text-sm">
      <Icon className="w-4 h-4 text-slate-500" />
      <div className="flex-1 flex items-center justify-between gap-3 min-w-0">
        <span className="text-slate-300">{label}</span>
        <span className="text-white truncate">{value || '—'}</span>
      </div>
    </div>
  );
}
