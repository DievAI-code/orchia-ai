import React, { useCallback, useEffect, useState } from 'react';
import { ImagePlus, Loader2, Pencil, Plus, Search, Store, Trash2, X, MessageCircle, ShoppingBag, Copy, CheckCircle2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { marketplaceService, type MarketplaceListing, type MarketplaceOrder, type MarketplacePaymentInfo, type ListingType } from '@/services/marketplaceService';
import { supabase } from '@/integrations/supabase/client';
import { MarketplaceExchangePanel } from '@/components/m17/MarketplaceExchangePanel';

type ListingForm = {
  title: string;
  description: string;
  price: string;
  currency: string;
  photos: string[];
  status: string;
  listing_type: ListingType;
  desired_exchange: string;
  linked_plant_id: string;
};

export const Marketplace: React.FC<{ onAskDoctor?: () => void }> = () => {
  const { t, language } = useTranslation();
  const ru = language === 'ru';
  const blank: ListingForm = { title: '', description: '', price: '', currency: 'RUB', photos: [], status: 'active', listing_type: 'sale', desired_exchange: '', linked_plant_id: '' };
  const [items, setItems] = useState<MarketplaceListing[]>([]);
  const [ownedPlants, setOwnedPlants] = useState<Array<{ id: string; name: string; species: string | null; variety: string | null }>>([]);
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [commission, setCommission] = useState(15000);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<ListingForm>(blank);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [editing, setEditing] = useState<string>();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [uid, setUid] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const [paymentOrder, setPaymentOrder] = useState<MarketplaceOrder>();
  const [paymentInfo, setPaymentInfo] = useState<MarketplacePaymentInfo>();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listings, myOrders, currentCommission, canCheckout] = await Promise.all([marketplaceService.list(), marketplaceService.listOrders(), marketplaceService.publicCommission(), marketplaceService.checkoutEnabled()]);
      setItems(listings);
      setOrders(myOrders);
      setCommission(currentCommission);
      setCheckoutEnabled(canCheckout);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
    void supabase.auth.getUser().then(({ data }) => setUid(data.user?.id));
  }, [load]);

  useEffect(() => {
    let active = true;
    if (!uid) {
      setOwnedPlants([]);
      return () => { active = false; };
    }
    void supabase.from('plants').select('id,name,species,variety').eq('user_id', uid).order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.warn('[OrchiLife market] owned plants unavailable:', error.message);
          setOwnedPlants([]);
          return;
        }
        setOwnedPlants(data ?? []);
      });
    return () => { active = false; };
  }, [uid]);

  useEffect(() => {
    const refreshOnFocus = () => { void load(); };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, [load]);

  const photos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(f => f.size <= 2 * 1024 * 1024).slice(0, 6);
    setPhotoFiles(files);
    setForm(x => ({ ...x, photos: [...x.photos.filter(p => !p.startsWith('blob:')), ...files.map(f => URL.createObjectURL(f))] }));
    e.target.value = '';
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const isExchange = form.listing_type === 'exchange';
    if (!form.title.trim() || (!isExchange && (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0))) return;
    setSaving(true);
    setError('');
    try {
      await marketplaceService.save({
        ...form,
        title: form.title.trim(),
        price: isExchange ? 0 : Number(form.price),
        currency: 'RUB',
        linked_plant_id: form.linked_plant_id || null,
        photoFiles,
      }, editing);
      setOpen(false);
      setForm(blank);
      setPhotoFiles([]);
      setEditing(undefined);
      await load();
      setNotice(t('marketplace.listingPublished'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const buy = async (listing: MarketplaceListing) => {
    setBusyId(listing.id);
    setError('');
    try {
      await marketplaceService.createOrder(listing.id);
      await load();
      setNotice(t('marketplace.purchaseRequestSent'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.orderError'));
    } finally {
      setBusyId(undefined);
    }
  };

  const exchangeInterest = async (listing: MarketplaceListing) => {
    window.dispatchEvent(new CustomEvent('orchimarket:offer-exchange', { detail: { listingId: listing.id } }));
  };

  const orderAction = async (order: MarketplaceOrder, action: () => Promise<unknown>, message: string) => {
    setBusyId(order.id);
    setError('');
    try {
      await action();
      await load();
      setNotice(message);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.orderError'));
    } finally {
      setBusyId(undefined);
    }
  };

  const showPayment = async (order: MarketplaceOrder) => {
    setBusyId(order.id);
    try {
      const info = await marketplaceService.paymentInfo(order.id);
      setPaymentInfo(info);
      setPaymentOrder(order);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.paymentInfoError'));
    } finally {
      setBusyId(undefined);
    }
  };

  const openChat = async (otherId: string) => {
    setBusyId(otherId);
    try {
      await marketplaceService.startChat(otherId);
      setNotice(t('marketplace.chatOpened'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.chatError'));
    } finally {
      setBusyId(undefined);
    }
  };

  const shown = items.filter(x => `${x.title} ${x.description} ${x.desired_exchange ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  const statusLabel = (status: string) => t(`marketplace.status.${status}`) || status;

  return <div className="orch-marketplace-page space-y-7">
    <header className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-[#b18462]"><Store className="h-4 w-4" /> ORCHILIFE MARKET</div>
        <h1 className="mt-3 text-3xl font-semibold text-[#eee9df]">{t('marketplace.marketTitle')}</h1>
        <p className="mt-2 text-sm text-slate-400">{t('marketplace.marketSubtitle')}</p>
        <p className="mt-2 text-xs text-[#b18462]">{t('marketplace.freeListingFeeNote', { amount: (commission / 100).toFixed(0) })}</p>
      </div>
      <Button onClick={() => { setForm(blank); setPhotoFiles([]); setEditing(undefined); setOpen(true); }} className="bg-[#b18462] text-[#080908]"><Plus className="mr-2 h-4 w-4" />{t('marketplace.create')}</Button>
    </header>

    {notice && <div className="flex items-center justify-between gap-3 border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200"><span>{notice}</span><button onClick={() => setNotice('')} aria-label={t('common.close')}><X className="h-4 w-4" /></button></div>}
    {error && <div className="border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-200">{error}<button onClick={load} className="ml-3 underline">{t('marketplace.retry')}</button></div>}

    <section className="space-y-4">
      <div className="flex items-center gap-2"><ShoppingBag className="h-5 w-5 text-[#b18462]" /><h2 className="text-xl font-semibold text-[#eee9df]">{t('marketplace.catalog')}</h2></div>
      {!checkoutEnabled && <p className="text-xs text-slate-500">{t('marketplace.salesTemporarilyDisabled')}</p>}
      <div className="relative max-w-xl"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" /><Input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('marketplace.searchPlaceholder2')} className="pl-10 orch-input" /></div>
      {loading ? <Loader2 className="mx-auto my-12 animate-spin text-[#b18462]" /> : shown.length === 0 ? <div className="border border-white/10 bg-[#111412] p-10 text-center"><Store className="mx-auto mb-4 text-[#647568]" /><h3 className="text-lg text-[#eee9df]">{t('marketplace.emptyTitle')}</h3><p className="mt-2 text-sm text-slate-400">{t('marketplace.emptyDesc')}</p></div> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map(x => <article key={x.id} className="overflow-hidden border border-white/10 bg-[#111412]">
          <div className="aspect-[4/3] bg-[#1b201d]">{x.photos?.[0] && <img src={x.photos[0]} alt="" className="h-full w-full object-cover" />}</div>
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-semibold text-[#eee9df]">{x.title}</h3>{x.listing_type !== 'exchange' && <b className="text-[#b18462]">{Number(x.price).toLocaleString()} ₽</b>}</div>
            <span className="inline-flex rounded-full border border-[#b18462]/30 px-2 py-1 text-xs text-[#d8b783]">{t(`marketplace.type.${x.listing_type}`)}</span>
            <p className="text-sm text-slate-400">{x.description}</p>
            {x.listing_type !== 'sale' && x.desired_exchange && <p className="text-xs text-slate-400">{t('marketplace.wantedExchange')}: {x.desired_exchange}</p>}
            <p className="text-xs text-slate-500">{x.seller?.name || x.seller?.nickname || t('marketplace.seller')}</p>
            {x.user_id === uid ? <div className="flex flex-wrap gap-2">
              {x.status === 'active' && <Button size="sm" variant="outline" onClick={() => { setEditing(x.id); setPhotoFiles([]); setForm({ title: x.title, description: x.description, price: String(x.price), currency: 'RUB', photos: x.photos ?? [], status: x.status, listing_type: x.listing_type, desired_exchange: x.desired_exchange ?? '', linked_plant_id: x.linked_plant_id ?? '' }); setOpen(true); }}><Pencil className="mr-1 h-3 w-3" />{t('marketplace.edit')}</Button>}
              {x.status === 'active' && <Button size="sm" variant="outline" onClick={async () => { if (confirm(t('marketplace.confirmDelete'))) { await marketplaceService.remove(x.id); await load(); } }}><Trash2 className="mr-1 h-3 w-3" />{t('marketplace.delete')}</Button>}
            </div> : <div className="flex flex-wrap gap-2">
              {x.listing_type !== 'exchange' && checkoutEnabled && <Button size="sm" disabled={busyId === x.id} onClick={() => buy(x)} className="bg-[#b18462] text-[#080908]">{busyId === x.id ? <Loader2 className="h-4 w-4 animate-spin" /> : t('marketplace.buy')}</Button>}
              {x.listing_type !== 'sale' && <Button size="sm" variant="outline" disabled={busyId === x.id} onClick={() => exchangeInterest(x)}><MessageCircle className="mr-1 h-3 w-3" />{t('marketplace.offerExchange')}</Button>}
            </div>}
          </div>
        </article>)}
      </div>}
    </section>

    <MarketplaceExchangePanel listings={items} uid={uid} />

    <section className="space-y-4">
      <div className="flex items-center gap-2"><MessageCircle className="h-5 w-5 text-[#b18462]" /><h2 className="text-xl font-semibold text-[#eee9df]">{t('marketplace.myOrders')}</h2></div>
      {orders.length === 0 ? <p className="text-sm text-slate-400">{t('marketplace.noOrders')}</p> : <div className="space-y-3">
        {orders.map(order => {
          const isSeller = order.seller_id === uid;
          const otherId = isSeller ? order.buyer_id : order.seller_id;
          const other = isSeller ? order.buyer : order.seller;
          const otherName = other?.name || other?.nickname || t('marketplace.user');
          return <article key={order.id} className="space-y-3 border border-white/10 bg-[#111412] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h3 className="font-semibold text-[#eee9df]">{order.listing?.title || t('marketplace.orchid')}</h3><p className="text-xs text-slate-400">{isSeller ? t('marketplace.buyer') : t('marketplace.seller')}: {otherName}</p></div>
              <span className="rounded-full border border-[#b18462]/30 px-2 py-1 text-xs text-[#d8b783]">{statusLabel(order.status)}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{t('marketplace.saleAmount')}: <b>{Number(order.price_snapshot).toLocaleString()} ₽</b></span><span>{t('marketplace.commission')}: <b>{(order.commission_kopecks / 100).toFixed(0)} ₽</b></span></div>
            {order.status === 'seller_pending' && isSeller && <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busyId === order.id} onClick={() => orderAction(order, () => marketplaceService.respondOrder(order.id, true), t('marketplace.saleAccepted', { amount: (order.commission_kopecks / 100).toFixed(0) }))}>{t('marketplace.acceptSale')}</Button><Button size="sm" variant="outline" disabled={busyId === order.id} onClick={() => orderAction(order, () => marketplaceService.respondOrder(order.id, false), t('marketplace.saleDeclined'))}>{t('marketplace.decline')}</Button></div>}
            {order.status === 'seller_pending' && !isSeller && <Button size="sm" variant="outline" disabled={busyId === order.id} onClick={() => orderAction(order, () => marketplaceService.cancelOrder(order.id), t('marketplace.orderCancelled'))}>{t('marketplace.cancelOrder')}</Button>}
            {order.status === 'awaiting_fee_payment' && isSeller && <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busyId === order.id} onClick={() => showPayment(order)}>{t('marketplace.payCommission')}</Button><Button size="sm" variant="outline" disabled={busyId === order.id} onClick={() => orderAction(order, () => marketplaceService.cancelOrder(order.id), t('marketplace.orderCancelled'))}>{t('marketplace.cancelOrder')}</Button></div>}
            {order.status === 'payment_pending_review' && <p className="text-sm text-amber-300">{t('marketplace.paymentReview')}</p>}
            {(order.status === 'contacts_released' || order.status === 'in_progress') && <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => openChat(otherId)}><MessageCircle className="mr-1 h-3 w-3" />{t('marketplace.openChat')}</Button><Button size="sm" variant="outline" disabled={Boolean(isSeller ? order.seller_completed_at : order.buyer_completed_at) || busyId === order.id} onClick={() => orderAction(order, () => marketplaceService.confirmCompletion(order.id), t('marketplace.completionRecorded'))}>{isSeller ? t('marketplace.confirmSellerCompletion') : t('marketplace.confirmBuyerCompletion')}</Button></div>}
            {order.status === 'completed' && <p className="text-sm text-emerald-300">{t('marketplace.orderCompleted')}</p>}
          </article>;
        })}
      </div>}
    </section>

    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto border border-white/10 bg-[#111412] p-5 sm:p-6">
        <div className="flex justify-between"><h2 className="text-xl text-[#eee9df]">{editing ? t('marketplace.edit') : t('marketplace.create')}</h2><button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')}><X /></button></div>
        <Input required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder={t('marketplace.titlePlaceholder')} />
        <Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder={t('marketplace.descriptionPlaceholder')} />
        <label className="block space-y-1 text-sm text-slate-300">{t('marketplace.listingType')}<select value={form.listing_type} onChange={e => setForm({ ...form, listing_type: e.target.value as ListingType })} className="orch-input w-full px-3 py-2"><option value="sale">{t('marketplace.type.sale')}</option><option value="exchange">{t('marketplace.type.exchange')}</option><option value="sale_or_exchange">{t('marketplace.type.sale_or_exchange')}</option></select></label>
        {form.listing_type !== 'exchange' && <div className="space-y-1"><label className="text-sm text-slate-300">{t('marketplace.priceRub')}</label><Input required type="number" min="1" step="1" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder={t('marketplace.pricePlaceholder')} /><p className="text-xs text-slate-500">{t('marketplace.commissionInfo', { amount: (commission / 100).toFixed(0) })}</p></div>}
        {form.listing_type !== 'sale' && <div className="space-y-1"><label className="text-sm text-slate-300">{t('marketplace.desiredExchange')}</label><Input value={form.desired_exchange} onChange={e => setForm({ ...form, desired_exchange: e.target.value })} placeholder={t('marketplace.desiredExchangePlaceholder')} /></div>}
        {ownedPlants.length > 0 && <label className="block space-y-1 text-sm text-slate-300">{ru ? 'Связать объявление с растением из коллекции' : 'Link this listing to a plant in your collection'}<select value={form.linked_plant_id} onChange={e => setForm({ ...form, linked_plant_id: e.target.value })} className="orch-input w-full px-3 py-2"><option value="">{ru ? 'Не связывать с растением' : 'No linked plant'}</option>{ownedPlants.map(plant => <option key={plant.id} value={plant.id}>{plant.name}{plant.species ? ' · ' + plant.species : ''}{plant.variety ? ' (' + plant.variety + ')' : ''}</option>)}</select><p className="text-xs text-slate-500">{ru ? 'После завершения сделки владение выбранным растением перейдёт покупателю вместе с цифровым паспортом.' : 'When the deal is completed, ownership of this plant will transfer to the buyer together with its digital passport.'}</p></label>}
        <label className="flex items-center gap-2 text-sm text-slate-300"><ImagePlus className="h-4 w-4" />{t('marketplace.addPhotos')}<input type="file" accept="image/*" multiple className="hidden" onChange={photos} /></label>
        {form.photos.length > 0 && <div className="grid grid-cols-4 gap-2">{form.photos.map((p,i)=><img key={i} src={p} alt="" className="aspect-square w-full object-cover" />)}</div>}
        <Button disabled={saving} type="submit" className="w-full bg-[#b18462] text-[#080908]">{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t('marketplace.publishFree')}</Button>
      </form>
    </div>}

    {paymentOrder && paymentInfo && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md space-y-4 border border-white/10 bg-[#111412] p-5">
        <div className="flex items-center justify-between"><h2 className="text-xl font-semibold text-[#eee9df]">{t('marketplace.payCommission')}</h2><button onClick={() => { setPaymentOrder(undefined); setPaymentInfo(undefined); }} aria-label={t('common.close')}><X /></button></div>
        <div className="rounded-xl bg-white/[.04] p-4 text-center"><p className="text-sm text-slate-400">{t('marketplace.commissionForOrchiLife')}</p><p className="mt-1 text-3xl font-bold text-[#d8b783]">{(paymentInfo.commission_kopecks / 100).toFixed(0)} ₽</p></div>
        <div className="space-y-2 text-sm text-slate-300"><p>{t('marketplace.sbpTransfer')}</p><div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 p-3"><span className="font-semibold">{paymentInfo.sbp_phone}</span><Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(paymentInfo.sbp_phone)}><Copy className="mr-1 h-3 w-3" />{t('common.copy')}</Button></div><p>{paymentInfo.recipient_name} {paymentInfo.bank_name && `· ${paymentInfo.bank_name}`}</p><p>{t('marketplace.paymentCode')}: <b>{paymentInfo.payment_code}</b></p><p className="text-xs text-amber-300">{t('marketplace.paymentManualCheck')}</p></div>
        <Button className="w-full bg-[#b18462] text-[#080908]" disabled={busyId === paymentOrder.id} onClick={async () => { setBusyId(paymentOrder.id); try { await marketplaceService.submitPayment(paymentOrder.id); setPaymentOrder(undefined); setPaymentInfo(undefined); await load(); setNotice(t('marketplace.paymentSubmitted')); } catch (e) { setError(e instanceof Error ? e.message : t('marketplace.orderError')); } finally { setBusyId(undefined); } }}><CheckCircle2 className="mr-2 h-4 w-4" />{t('marketplace.iPaid')}</Button>
      </div>
    </div>}
  </div>;
};
