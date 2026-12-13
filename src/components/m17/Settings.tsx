import React, { useEffect, useState } from 'react';
import { Bell, ChevronRight, Database, Download, Flower2, Globe, Palette, Settings as SettingsIcon, Shield, Sun, Moon, Trash2, X, User } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslation } from '@/i18n';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { supabase } from '@/integrations/supabase/client';
import { showError, showSuccess } from '@/utils/toast';

type Section = 'language' | 'appearance' | 'welcome' | 'notifications' | 'privacy' | 'data';
type Preferences = { theme: 'light' | 'dark'; watering: boolean; doctor: boolean; community: boolean; analytics: boolean };
const STORAGE_KEY = 'orchia-settings';
const defaults: Preferences = { theme: 'dark', watering: true, doctor: true, community: true, analytics: false };
function loadPreferences(): Preferences { try { const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); return { ...defaults, ...stored, theme: stored.theme === 'light' ? 'light' : 'dark' }; } catch { return defaults; } }

export const Settings: React.FC<{ onCollectionDeleted?: () => void }> = ({ onCollectionDeleted }) => {
  const { t, language } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState<Section | null>(null);
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [welcomeNameMode, setWelcomeNameMode] = useState<'name' | 'nickname'>('name');
  const [hasNickname, setHasNickname] = useState(false);
  const [welcomeSaving, setWelcomeSaving] = useState(false);
  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)); }, [preferences]);
  useEffect(() => { if (theme === 'light' || theme === 'dark') setPreferences((current) => current.theme === theme ? current : { ...current, theme }); }, [theme]);
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('profiles').select('nickname, welcome_name_mode').eq('id', user.id).maybeSingle();
      if (!active || !data) return;
      setHasNickname(!!data.nickname);
      setWelcomeNameMode(data.welcome_name_mode === 'nickname' && data.nickname ? 'nickname' : 'name');
    })();
    return () => { active = false; };
  }, []);
  const saveWelcomeNameMode = async (mode: 'name' | 'nickname') => {
    if (!hasNickname && mode === 'nickname') return;
    setWelcomeSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const { error } = await supabase.from('profiles').update({ welcome_name_mode: mode }).eq('id', user.id);
      if (error) throw error;
      setWelcomeNameMode(mode);
      showSuccess(language === 'ru' ? 'Приветствие обновлено.' : 'Welcome display updated.');
    } catch (error) {
      showError(error instanceof Error ? error.message : (language === 'ru' ? 'Не удалось сохранить настройку.' : 'Could not save setting.'));
    } finally { setWelcomeSaving(false); }
  };
  const copy = language === 'ru' ? {
    subtitle: 'Личные параметры ботанического архива.', archive: 'АРХИВ / ПАРАМЕТРЫ', appearanceDesc: 'Светлая и тёмная тема Living Herbarium', themeTitle: 'Тема архива', themeBody: 'Выберите тёплый ivory-архив или глубокий botanical dark.', light: 'Светлая', dark: 'Тёмная', notificationsDesc: 'Напоминания об уходе и важные события', privacyDesc: 'Управление приватностью и аналитикой', dataDesc: 'Экспорт или безопасное удаление данных коллекции', watering: 'Напоминания о поливе', doctor: 'Результаты AI-Доктора', community: 'Активность сообщества', analytics: 'Анонимная аналитика использования', privacyBody: 'Ваши растения и журнал ухода защищены правилами доступа Supabase. Управлять публичностью отдельных растений можно в коллекции.', export: 'Экспортировать мои данные', delete: 'Удалить данные коллекции', exportDone: 'Архив данных подготовлен', dangerTitle: 'Удаление коллекции', dangerBody: 'Будут безвозвратно удалены все ваши растения и связанные записи. Аккаунт останется активным.', typeDelete: 'Введите УДАЛИТЬ для подтверждения', cancel: 'Отмена', deleteNow: 'Удалить коллекцию', deleted: 'Данные коллекции удалены',
  } : {
    subtitle: 'Personal settings for your botanical archive.', archive: 'ARCHIVE / PREFERENCES', appearanceDesc: 'Light and dark Living Herbarium themes', themeTitle: 'Archive theme', themeBody: 'Choose warm ivory archive or deep botanical dark.', light: 'Light', dark: 'Dark', notificationsDesc: 'Care reminders and important events', privacyDesc: 'Privacy and analytics controls', dataDesc: 'Export or safely delete collection data', watering: 'Watering reminders', doctor: 'AI Doctor results', community: 'Community activity', analytics: 'Anonymous usage analytics', privacyBody: 'Your plants and care journal are protected by Supabase access policies. Individual plant visibility is managed in Collection.', export: 'Export my data', delete: 'Delete collection data', exportDone: 'Data archive prepared', dangerTitle: 'Delete collection', dangerBody: 'All your plants and related records will be permanently deleted. Your account will remain active.', typeDelete: 'Type DELETE to confirm', cancel: 'Cancel', deleteNow: 'Delete collection', deleted: 'Collection data deleted',
  };
  const labels: Record<Section, { icon: React.ElementType; title: string; desc: string }> = {
    language: { icon: Globe, title: t('settings.language'), desc: t('settings.languageDesc') }, appearance: { icon: Palette, title: t('settings.appearance'), desc: copy.appearanceDesc }, welcome: { icon: User, title: language === 'ru' ? 'Приветствие' : 'Welcome', desc: language === 'ru' ? 'Какое имя показывать на главной странице' : 'Choose the name shown on the home screen' }, notifications: { icon: Bell, title: t('settings.notifications'), desc: copy.notificationsDesc }, privacy: { icon: Shield, title: t('settings.privacy'), desc: copy.privacyDesc }, data: { icon: Database, title: t('settings.data'), desc: copy.dataDesc },
  };
  const toggle = (key: keyof Preferences) => setPreferences(p => ({ ...p, [key]: !p[key] }));
  const exportData = async () => {
    setBusy(true);
    try {
      const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error('Not authenticated');
      const { data: plants, error } = await supabase.from('plants').select('*').eq('user_id', user.id); if (error) throw error;
      const ids = (plants || []).map(p => p.id);
      const related = ids.length ? await Promise.all([supabase.from('plant_photos').select('*').in('plant_id', ids), supabase.from('plant_scans').select('*').eq('user_id', user.id), supabase.from('watering_schedules').select('*').eq('user_id', user.id), supabase.from('watering_logs').select('*').eq('user_id', user.id)]) : [];
      const failed = related.find(r => r.error); if (failed?.error) throw failed.error;
      const payload = { exported_at: new Date().toISOString(), account: { id: user.id, email: user.email }, plants: plants || [], plant_photos: related[0]?.data || [], plant_scans: related[1]?.data || [], watering_schedules: related[2]?.data || [], watering_logs: related[3]?.data || [] };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = `orchia-archive-${new Date().toISOString().slice(0, 10)}.json`; link.click(); URL.revokeObjectURL(url); showSuccess(copy.exportDone);
    } catch (e) { showError(e instanceof Error ? e.message : 'Export failed'); } finally { setBusy(false); }
  };
  const deleteCollection = async () => {
    const required = language === 'ru' ? 'УДАЛИТЬ' : 'DELETE'; if (confirmation !== required) return; setBusy(true);
    try { const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error('Not authenticated'); const { error } = await supabase.from('plants').delete().eq('user_id', user.id); if (error) throw error; setConfirmDelete(false); setConfirmation(''); onCollectionDeleted?.(); showSuccess(copy.deleted); }
    catch (e) { showError(e instanceof Error ? e.message : 'Delete failed'); } finally { setBusy(false); }
  };
  const switchRow = (key: 'watering' | 'doctor' | 'community' | 'analytics', label: string) => <label className="settings-switch-row"><span>{label}</span><input type="checkbox" checked={preferences[key]} onChange={() => toggle(key)} /><span aria-hidden="true" /></label>;
  return <section className="herb-settings" data-testid="settings-screen">
    <header className="herb-settings-header"><div><p>{copy.archive}</p><h1><SettingsIcon />{t('settings.title')}</h1><span>{copy.subtitle}</span></div><Flower2 aria-hidden="true" /></header>
    <div className="herb-settings-ledger">{(Object.keys(labels) as Section[]).map((id, index) => { const row = labels[id], Icon = row.icon, expanded = open === id; return <div className="herb-settings-entry" key={id}>
      <button type="button" data-testid={`settings-${id}`} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : id)}><span className="herb-settings-index">0{index + 1}</span><Icon /><span><strong>{row.title}</strong><small>{row.desc}</small></span><ChevronRight className={expanded ? 'is-open' : ''} /></button>
      {expanded && <div className="herb-settings-panel" data-testid={`panel-${id}`}>
        {id === 'language' && <LanguageSwitcher variant="select" className="herb-language-control" />}
        {id === 'appearance' && <div className="settings-theme-option"><span className="settings-theme-copy"><strong>{copy.themeTitle}</strong><small>{copy.themeBody}</small></span><div className="settings-theme-picker" role="group" aria-label={copy.themeTitle}><button type="button" className={theme === 'light' ? 'is-selected' : ''} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun />{copy.light}</button><button type="button" className={theme !== 'light' ? 'is-selected' : ''} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon />{copy.dark}</button></div></div>}
        {id === 'welcome' && <div className="space-y-3"><div><strong>{language === 'ru' ? 'Имя в приветствии' : 'Name in greeting'}</strong><p className="text-sm opacity-70">{language === 'ru' ? 'Выберите имя профиля или ваш никнейм. Изменение действует только на главной странице.' : 'Choose your profile name or nickname. This only changes the home screen greeting.'}</p></div><select aria-label={language === 'ru' ? 'Имя в приветствии' : 'Name in greeting'} value={welcomeNameMode} disabled={welcomeSaving} onChange={e => void saveWelcomeNameMode(e.target.value === 'nickname' ? 'nickname' : 'name')} className="w-full rounded-xl border border-white/15 bg-[#171d19] px-3 py-2 text-sm text-white"><option value="name">{language === 'ru' ? 'Имя профиля' : 'Profile name'}</option><option value="nickname" disabled={!hasNickname}>{language === 'ru' ? 'Никнейм' : 'Nickname'}{!hasNickname ? (language === 'ru' ? ' (сначала добавьте в профиль)' : ' (add one in your profile first)') : ''}</option></select></div>}
                {id === 'notifications' && <div className="space-y-1">{switchRow('watering', copy.watering)}{switchRow('doctor', copy.doctor)}{switchRow('community', copy.community)}</div>}
        {id === 'privacy' && <div className="space-y-4"><p>{copy.privacyBody}</p>{switchRow('analytics', copy.analytics)}</div>}
        {id === 'data' && <div className="settings-data-actions"><button type="button" onClick={exportData} disabled={busy}><Download />{copy.export}</button><button type="button" className="danger" onClick={() => setConfirmDelete(true)}><Trash2 />{copy.delete}</button></div>}
      </div>}
    </div>; })}</div>
    {confirmDelete && <div className="settings-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-data-title"><div className="settings-confirm"><button className="close" onClick={() => setConfirmDelete(false)} aria-label={copy.cancel}><X /></button><p className="eyebrow">DANGER / ARCHIVE</p><h2 id="delete-data-title">{copy.dangerTitle}</h2><p>{copy.dangerBody}</p><label>{copy.typeDelete}<input autoFocus value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label><div><button onClick={() => setConfirmDelete(false)}>{copy.cancel}</button><button className="danger" disabled={busy || confirmation !== (language === 'ru' ? 'УДАЛИТЬ' : 'DELETE')} onClick={deleteCollection}>{copy.deleteNow}</button></div></div></div>}
  </section>;
};