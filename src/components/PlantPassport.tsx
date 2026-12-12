import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { supabase } from '@/integrations/supabase/client';
import { showError, showSuccess } from '@/utils/toast';
import type { Database, Json } from '@/integrations/supabase/types';
import { Activity, CalendarDays, Check, Edit3, Flower2, Globe2, History, Image as ImageIcon, Leaf, Link2, Loader2, Plus, Save, ShieldCheck, Sprout, X } from 'lucide-react';
import type { OrchidPlant } from '@/components/OrchidCard';

type PlantEvent = Database['public']['Tables']['plant_events']['Row'];
type PlantPhoto = Database['public']['Tables']['plant_photos']['Row'];
type PlantScan = Database['public']['Tables']['plant_scans']['Row'];
type PassportDetails = {
  grex: string;
  parentage: string;
  breeder: string;
  originType: string;
  originCountry: string;
  originDetails: string;
  sourceUrl: string;
  provenance: 'owner_reported' | 'source_linked' | 'unknown';
};

const emptyPassport: PassportDetails = {
  grex: '', parentage: '', breeder: '', originType: 'unknown',
  originCountry: '', originDetails: '', sourceUrl: '', provenance: 'owner_reported',
};

const eventOptions = ['bloom', 'repotting', 'division', 'keiki', 'treatment', 'acquisition', 'exhibition', 'note'] as const;

interface PlantPassportProps { plant: OrchidPlant; }

export const PlantPassport: React.FC<PlantPassportProps> = ({ plant }) => {
  const { language } = useTranslation();
  const ru = language === 'ru';
  const [details, setDetails] = useState<PassportDetails>(emptyPassport);
  const [events, setEvents] = useState<PlantEvent[]>([]);
  const [photos, setPhotos] = useState<PlantPhoto[]>([]);
  const [scans, setScans] = useState<PlantScan[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [eventSaving, setEventSaving] = useState(false);
  const [eventType, setEventType] = useState<(typeof eventOptions)[number]>('bloom');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDescription, setEventDescription] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [shareWithNextOwner, setShareWithNextOwner] = useState(false);

  const passportId = useMemo(() => 'OL-' + plant.id.replace(/-/g, '').slice(0, 10).toUpperCase(), [plant.id]);
  const tr = (ruText: string, enText: string) => ru ? ruText : enText;

  const loadPassport = useCallback(async () => {
    setLoading(true);
    const [eventsResult, photosResult, scansResult] = await Promise.all([
      supabase.from('plant_events').select('*').eq('plant_id', plant.id).order('event_date', { ascending: false }),
      supabase.from('plant_photos').select('*').eq('plant_id', plant.id).order('created_at', { ascending: false }),
      supabase.from('plant_scans').select('*').eq('plant_id', plant.id).order('created_at', { ascending: false }),
    ]);
    if (eventsResult.error) {
      console.warn('[OrchiLife passport] events load failed:', eventsResult.error.message);
      setEvents([]);
    } else {
      const rows = (eventsResult.data || []) as PlantEvent[];
      setEvents(rows.filter((row) => row.event_type !== 'passport_details'));
      const saved = rows.find((row) => row.event_type === 'passport_details');
      const metadata = saved?.metadata && typeof saved.metadata === 'object' && !Array.isArray(saved.metadata)
        ? saved.metadata as Record<string, unknown> : {};
      setDetails({
        grex: typeof metadata.grex === 'string' ? metadata.grex : '',
        parentage: typeof metadata.parentage === 'string' ? metadata.parentage : '',
        breeder: typeof metadata.breeder === 'string' ? metadata.breeder : '',
        originType: typeof metadata.originType === 'string' ? metadata.originType : 'unknown',
        originCountry: typeof metadata.originCountry === 'string' ? metadata.originCountry : '',
        originDetails: typeof metadata.originDetails === 'string' ? metadata.originDetails : '',
        sourceUrl: typeof metadata.sourceUrl === 'string' ? metadata.sourceUrl : '',
        provenance: metadata.provenance === 'source_linked' || metadata.provenance === 'unknown' ? metadata.provenance : 'owner_reported',
      });
    }
    if (photosResult.error) console.warn('[OrchiLife passport] photos load failed:', photosResult.error.message);
    if (scansResult.error) console.warn('[OrchiLife passport] scans load failed:', scansResult.error.message);
    setPhotos((photosResult.data || []) as PlantPhoto[]);
    setScans((scansResult.data || []) as PlantScan[]);
    setLoading(false);
  }, [plant.id]);

  useEffect(() => { void loadPassport(); }, [loadPassport]);

  const savePassport = async () => {
    if (details.provenance === 'source_linked' && !/^https?:\/\//i.test(details.sourceUrl.trim())) {
      showError(ru ? 'Добавьте ссылку на источник или выберите другой статус.' : 'Add a source link or choose a different status.');
      return;
    }
    setSaving(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('authentication_required');
      const metadata: Json = { ...details, version: 1 };
      const { error } = await supabase.from('plant_events').insert({
        plant_id: plant.id, user_id: user.id, event_type: 'passport_details',
        title: 'Plant passport details', description: 'Passport details updated by the current owner.',
        event_date: new Date().toISOString(), metadata,
      });
      if (error) throw error;
      await loadPassport();
      setEditing(false);
      showSuccess(ru ? 'Паспорт сохранён.' : 'Passport saved.');
    } catch (error) {
      console.error('[OrchiLife passport] save failed:', error);
      showError(ru ? 'Не удалось сохранить паспорт.' : 'Could not save passport.');
    } finally { setSaving(false); }
  };

  const addEvent = async () => {
    if (!eventTitle.trim()) return;
    setEventSaving(true);
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('authentication_required');
      const { error } = await supabase.from('plant_events').insert({
        plant_id: plant.id, user_id: user.id, event_type: eventType,
        title: eventTitle.trim(), description: eventDescription.trim() || null,
        event_date: new Date(eventDate + 'T12:00:00').toISOString(),
        metadata: { recorded_in: 'plant_passport' },
        share_with_next_owner: shareWithNextOwner,
      });
      if (error) throw error;
      setEventTitle(''); setEventDescription(''); setShareWithNextOwner(false); setShowEventForm(false);
      await loadPassport();
      showSuccess(ru ? 'Событие добавлено.' : 'Event added.');
    } catch (error) {
      console.error('[OrchiLife passport] event save failed:', error);
      showError(ru ? 'Не удалось добавить событие.' : 'Could not add event.');
    } finally { setEventSaving(false); }
  };

  const toggleEventSharing = async (event: PlantEvent, enabled: boolean) => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('authentication_required');
      const { error } = await supabase.from('plant_events')
        .update({ share_with_next_owner: enabled })
        .eq('id', event.id)
        .eq('plant_id', plant.id)
        .eq('user_id', user.id);
      if (error) throw error;
      setEvents((current) => current.map((item) =>
        item.id === event.id ? { ...item, share_with_next_owner: enabled } : item
      ));
    } catch (error) {
      console.error('[OrchiLife passport] event sharing update failed:', error);
      showError(ru ? 'Не удалось изменить настройки передачи события.' : 'Could not update event-sharing settings.');
    }
  };

  const togglePhotoSharing = async (photo: PlantPhoto, enabled: boolean) => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('authentication_required');
      const { error } = await supabase.from('plant_photos')
        .update({ share_with_next_owner: enabled })
        .eq('id', photo.id).eq('plant_id', plant.id).eq('user_id', user.id);
      if (error) throw error;
      setPhotos(current => current.map(item => item.id === photo.id ? { ...item, share_with_next_owner: enabled } : item));
    } catch (error) {
      console.error('[OrchiLife passport] photo sharing update failed:', error);
      showError(ru ? 'Не удалось изменить передачу фотографии.' : 'Could not update photo-sharing settings.');
    }
  };

  const toggleScanSharing = async (scan: PlantScan, enabled: boolean) => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) throw new Error('authentication_required');
      const { error } = await supabase.from('plant_scans')
        .update({ share_with_next_owner: enabled })
        .eq('id', scan.id).eq('plant_id', plant.id).eq('user_id', user.id);
      if (error) throw error;
      setScans(current => current.map(item => item.id === scan.id ? { ...item, share_with_next_owner: enabled } : item));
    } catch (error) {
      console.error('[OrchiLife passport] scan sharing update failed:', error);
      showError(ru ? 'Не удалось изменить передачу AI-диагностики.' : 'Could not update scan-sharing settings.');
    }
  };

  const label = (value: string) => {
    const labels: Record<string, { ru: string; en: string }> = {
      bloom: { ru: 'Цветение', en: 'Bloom' }, repotting: { ru: 'Пересадка', en: 'Repotting' },
      division: { ru: 'Деление', en: 'Division' }, keiki: { ru: 'Детка', en: 'Keiki' },
      treatment: { ru: 'Обработка', en: 'Treatment' }, acquisition: { ru: 'Приобретение', en: 'Acquisition' },
      exhibition: { ru: 'Выставка', en: 'Exhibition' }, note: { ru: 'Заметка', en: 'Note' },
      ownership_transfer: { ru: 'Передача новому владельцу', en: 'Ownership transfer' },
      unknown: { ru: 'Не указано', en: 'Not specified' }, purchased: { ru: 'Покупка', en: 'Purchased' },
      gift: { ru: 'Подарок', en: 'Gift' }, division_origin: { ru: 'Делёнка', en: 'Division' },
      seed: { ru: 'Выращена из семян', en: 'Seed-grown' }, rescue: { ru: 'Спасённое растение', en: 'Rescued plant' },
      owner_reported: { ru: 'Со слов владельца', en: 'Owner reported' },
      source_linked: { ru: 'Указан внешний источник', en: 'External source linked' },
    };
    return labels[value]?.[ru ? 'ru' : 'en'] || value;
  };

  const dateLabel = (value: string | null) => value
    ? new Date(value).toLocaleDateString(ru ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

  return (
    <section className="orch-card mt-6 space-y-5 rounded-3xl border border-[#d8b783]/25 bg-[#0b2119]/75 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d8b783]/25 bg-[#d8b783]/10 text-[#dfc18b]"><ShieldCheck className="h-5 w-5" /></div>
          <div><p className="text-[10px] uppercase tracking-[.24em] text-[#d8b783]">{tr('Цифровой паспорт', 'Digital plant passport')}</p><h3 className="mt-1 font-serif text-xl text-[#f5efdf]">{plant.name}</h3></div>
        </div>
        <Badge variant="outline" className="border-[#d8b783]/30 bg-[#d8b783]/[.07] font-mono text-[10px] tracking-wider text-[#e2c48e]">{passportId}</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/[.025] p-4"><div className="mb-2 flex items-center gap-2 text-[#d8b783]"><Flower2 className="h-4 w-4" /><span className="text-[10px] uppercase tracking-wider">{tr('Ботаническое имя', 'Botanical name')}</span></div><p className="text-sm font-medium text-[#f5efdf]">{[plant.genus, plant.species].filter(Boolean).join(' ') || plant.species || '—'}</p>{plant.variety && <p className="mt-1 text-xs italic text-[#bdcbbf]">{plant.variety}</p>}</div>
        <div className="rounded-2xl border border-white/10 bg-white/[.025] p-4"><div className="mb-2 flex items-center gap-2 text-[#d8b783]"><CalendarDays className="h-4 w-4" /><span className="text-[10px] uppercase tracking-wider">{tr('В коллекции с', 'In collection since')}</span></div><p className="text-sm font-medium text-[#f5efdf]">{plant.addedAt || '—'}</p></div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
        <div className="flex items-center gap-2"><Leaf className="h-4 w-4 text-[#d8b783]" /><span className="text-sm font-semibold text-[#f5efdf]">{tr('Происхождение и родословная', 'Origin and parentage')}</span></div>
        {!editing ? <Button size="sm" variant="outline" className="border-[#d8b783]/30 bg-transparent text-[#e2c48e] hover:bg-[#d8b783]/10" onClick={() => setEditing(true)}><Edit3 className="mr-1.5 h-3.5 w-3.5" />{tr('Заполнить', 'Edit passport')}</Button> :
          <div className="flex gap-2"><Button size="sm" variant="ghost" className="text-[#bdcbbf]" onClick={() => { setEditing(false); void loadPassport(); }}><X className="mr-1 h-3.5 w-3.5" />{tr('Отмена', 'Cancel')}</Button><Button size="sm" className="bg-[#d4b477] text-[#17271e] hover:bg-[#e6ca94]" onClick={() => void savePassport()} disabled={saving}>{saving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1 h-3.5 w-3.5" />}{tr('Сохранить', 'Save')}</Button></div>}
      </div>

      {editing ? <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-xs text-[#bdcbbf]">{tr('Грекс / название гибрида', 'Grex / hybrid name')}<Input value={details.grex} onChange={(e) => setDetails(v => ({ ...v, grex: e.target.value }))} placeholder="Phalaenopsis ..." /></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf]">{tr('Селекционер', 'Breeder')}<Input value={details.breeder} onChange={(e) => setDetails(v => ({ ...v, breeder: e.target.value }))} placeholder={tr('Имя или питомник', 'Name or nursery')} /></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf] sm:col-span-2">{tr('Родители / родословная', 'Parents / parentage')}<Textarea value={details.parentage} onChange={(e) => setDetails(v => ({ ...v, parentage: e.target.value }))} rows={2} placeholder={tr('Материнское и отцовское растение, если известны', 'Seed and pollen parents, if known')} /></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf]">{tr('Как получено растение', 'How the plant was acquired')}<select value={details.originType} onChange={(e) => setDetails(v => ({ ...v, originType: e.target.value }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"><option value="unknown">{label('unknown')}</option><option value="purchased">{label('purchased')}</option><option value="gift">{label('gift')}</option><option value="division_origin">{label('division_origin')}</option><option value="seed">{label('seed')}</option><option value="rescue">{label('rescue')}</option></select></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf]">{tr('Страна происхождения', 'Country of origin')}<Input value={details.originCountry} onChange={(e) => setDetails(v => ({ ...v, originCountry: e.target.value }))} placeholder={tr('Если известна', 'If known')} /></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf] sm:col-span-2">{tr('Питомник, продавец или подробности', 'Nursery, seller or details')}<Textarea value={details.originDetails} onChange={(e) => setDetails(v => ({ ...v, originDetails: e.target.value }))} rows={2} /></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf] sm:col-span-2">{tr('Ссылка на источник или документ', 'Source or document link')}<Input value={details.sourceUrl} onChange={(e) => setDetails(v => ({ ...v, sourceUrl: e.target.value }))} placeholder="https://" /></label>
        <label className="space-y-1.5 text-xs text-[#bdcbbf] sm:col-span-2">{tr('Статус сведений', 'Information status')}<select value={details.provenance} onChange={(e) => setDetails(v => ({ ...v, provenance: e.target.value as PassportDetails['provenance'] }))} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"><option value="owner_reported">{label('owner_reported')}</option><option value="source_linked">{label('source_linked')}</option><option value="unknown">{label('unknown')}</option></select></label>
        <p className="text-[11px] leading-5 text-[#aebeb2] sm:col-span-2">{tr('Ссылка на документ не означает, что он проверен OrchiLife. Проверка подлинности будет отдельным этапом.', 'A linked document is not verified by OrchiLife. Authenticity checks will be a separate step.')}</p>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        {[
          [tr('Грекс / гибрид', 'Grex / hybrid'), details.grex],
          [tr('Селекционер', 'Breeder'), details.breeder],
          [tr('Родители', 'Parentage'), details.parentage],
          [tr('Получено', 'Acquisition'), label(details.originType)],
          [tr('Страна происхождения', 'Country of origin'), details.originCountry],
          [tr('Питомник / подробности', 'Nursery / details'), details.originDetails],
        ].map(([title, value]) => <div key={title} className="rounded-xl border border-white/10 bg-white/[.025] p-3"><p className="text-[10px] uppercase tracking-wider text-[#9fb1a4]">{title}</p><p className="mt-1 whitespace-pre-wrap text-sm text-[#f1eadb]">{value || '—'}</p></div>)}
        <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d8b783]/15 bg-[#d8b783]/[.04] p-3"><span className="flex items-center gap-2 text-xs text-[#c8d3c9]"><ShieldCheck className="h-4 w-4 text-[#d8b783]" />{label(details.provenance)}</span>{/^https?:\/\//i.test(details.sourceUrl) && <a href={details.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[#e2c48e] underline underline-offset-2"><Link2 className="h-3 w-3" />{tr('Открыть источник', 'Open source')}</a>}</div>
      </div>}

      <div className="border-t border-white/10 pt-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><History className="h-4 w-4 text-[#d8b783]" /><span className="text-sm font-semibold text-[#f5efdf]">{tr('Жизненный путь растения', 'Plant life timeline')}</span><Badge variant="outline" className="border-white/10 text-[#bdcbbf]">{events.length}</Badge></div><Button size="sm" variant="outline" className="border-[#d8b783]/30 bg-transparent text-[#e2c48e] hover:bg-[#d8b783]/10" onClick={() => setShowEventForm(v => !v)}>{showEventForm ? '−' : <Plus className="mr-1 h-3.5 w-3.5" />}{tr('Добавить событие', 'Add event')}</Button></div>
        {showEventForm && <div className="mb-4 space-y-3 rounded-2xl border border-[#d8b783]/20 bg-black/10 p-4">
          <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-xs text-[#bdcbbf]">{tr('Тип события', 'Event type')}<select value={eventType} onChange={(e) => setEventType(e.target.value as typeof eventType)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground">{eventOptions.map(x => <option key={x} value={x}>{label(x)}</option>)}</select></label><label className="space-y-1 text-xs text-[#bdcbbf]">{tr('Дата', 'Date')}<Input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} /></label></div>
          <Input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder={tr('Краткое название события', 'Event title')} />
          <Textarea value={eventDescription} onChange={(e) => setEventDescription(e.target.value)} rows={2} placeholder={tr('Подробности, наблюдения, условия...', 'Details, observations, conditions...')} />
          <label className="flex items-start gap-2 text-xs leading-5 text-[#bdcbbf]"><input type="checkbox" checked={shareWithNextOwner} onChange={(e) => setShareWithNextOwner(e.target.checked)} className="mt-1 accent-[#d8b783]" /><span>{tr('Разрешить передать это событие следующему владельцу растения вместе с паспортом.', 'Allow this event to be shared with the next plant owner together with the passport.')}</span></label>
          <div className="flex justify-end"><Button size="sm" className="bg-[#d4b477] text-[#17271e] hover:bg-[#e6ca94]" onClick={() => void addEvent()} disabled={eventSaving || !eventTitle.trim()}>{eventSaving ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Check className="mr-1 h-3.5 w-3.5" />}{tr('Сохранить событие', 'Save event')}</Button></div>
        </div>}
        {loading ? <div className="flex items-center gap-2 py-4 text-sm text-[#bdcbbf]"><Loader2 className="h-4 w-4 animate-spin" />{tr('Загружаем историю…', 'Loading timeline…')}</div> : events.length ? <ol className="space-y-3">{events.map(event => <li key={event.id} className="relative flex gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3"><span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#d8b783]/20 bg-[#d8b783]/[.07] text-[#d8b783]"><Sprout className="h-4 w-4" /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium text-[#f5efdf]">{event.event_type === 'ownership_transfer' ? label(event.event_type) : (event.title || label(event.event_type))}</p><time className="text-[10px] text-[#9fb1a4]">{dateLabel(event.event_date)}</time></div>{event.description && <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#bdcbbf]">{event.description}</p>}<p className="mt-1 text-[10px] uppercase tracking-wider text-[#d8b783]">{label(event.event_type)}</p>{event.event_type !== 'ownership_transfer' && <label className="mt-2 inline-flex items-center gap-2 text-[10px] leading-4 text-[#9fb1a4]"><input type="checkbox" checked={Boolean(event.share_with_next_owner)} onChange={(e) => void toggleEventSharing(event, e.target.checked)} className="accent-[#d8b783]" />{tr('Передать это событие следующему владельцу', 'Share this event with the next owner')}</label>}</div></li>)}</ol> : <p className="rounded-xl border border-dashed border-white/15 p-4 text-sm text-[#9fb1a4]">{tr('История пока пуста. Добавьте первое цветение, пересадку или другое важное событие.', 'The timeline is empty. Add the first bloom, repotting or another milestone.')}</p>}
      </div>
      <section className="border-t border-white/10 pt-4">
        <div className="mb-3 flex items-center gap-2"><ImageIcon className="h-4 w-4 text-[#d8b783]" /><span className="text-sm font-semibold text-[#f5efdf]">{tr('Фотографии и AI-диагностики', 'Photos and AI diagnoses')}</span></div>
        <p className="mb-4 text-[11px] leading-5 text-[#9fb1a4]">{tr('Каждую фотографию и полный отчёт AI можно передавать отдельно. По умолчанию всё закрыто.', 'Each photo and the full AI report can be shared separately. Everything is private by default.')}</p>
        {photos.length > 0 && <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{photos.map(photo => <article key={photo.id} className="overflow-hidden rounded-xl border border-white/10 bg-white/[.025]">
          <img src={photo.image_url} alt={photo.caption || tr('Фото растения', 'Plant photo')} loading="lazy" className="h-28 w-full object-cover" />
          <div className="space-y-2 p-2.5"><p className="truncate text-xs text-[#e9e1d1]">{photo.caption || dateLabel(photo.taken_at || photo.created_at)}</p><label className="flex items-start gap-2 text-[10px] leading-4 text-[#9fb1a4]"><input type="checkbox" checked={Boolean(photo.share_with_next_owner)} onChange={e => void togglePhotoSharing(photo, e.target.checked)} className="mt-0.5 accent-[#d8b783]" />{tr('Передать фото', 'Share photo')}</label></div>
        </article>)}</div>}
        {scans.length > 0 && <div className="space-y-2">{scans.map(scan => <article key={scan.id} className="flex gap-3 rounded-xl border border-white/10 bg-white/[.025] p-3">
          <img src={scan.image_url} alt={tr('Фото AI-диагностики', 'AI diagnosis photo')} loading="lazy" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-[#d8b783]"><Activity className="h-3.5 w-3.5" /><span className="text-xs font-medium">{scan.scan_type}</span>{scan.health_score !== null && <Badge variant="outline" className="border-white/10 text-[10px] text-[#bdcbbf]">{scan.health_score}/100</Badge>}</div><p className="mt-1 text-[10px] text-[#9fb1a4]">{dateLabel(scan.created_at)}{scan.risk_level ? ' · ' + scan.risk_level : ''}</p><label className="mt-2 inline-flex items-start gap-2 text-[10px] leading-4 text-[#9fb1a4]"><input type="checkbox" checked={Boolean(scan.share_with_next_owner)} onChange={e => void toggleScanSharing(scan, e.target.checked)} className="mt-0.5 accent-[#d8b783]" />{tr('Передать фото и полный отчёт AI', 'Share image and full AI report')}</label></div>
        </article>)}</div>}
        {photos.length === 0 && scans.length === 0 && <p className="rounded-xl border border-dashed border-white/15 p-3 text-xs text-[#9fb1a4]">{tr('Фото и диагностики появятся здесь после сохранения в истории растения.', 'Photos and diagnoses will appear here once saved to the plant history.')}</p>}
      </section>
      <p className="flex items-start gap-2 text-[10px] leading-5 text-[#8fa294]"><Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />{tr('Паспорт передаётся новому владельцу после подтверждённой сделки. История передаётся только для событий, которые владелец отметил как доступные следующему владельцу.', 'The passport transfers after a confirmed deal. Only timeline events explicitly shared by the current owner are included.')}</p>
    </section>
  );
};
