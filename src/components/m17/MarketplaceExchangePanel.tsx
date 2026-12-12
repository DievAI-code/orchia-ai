import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, PackageCheck, RefreshCw, X, MessageCircle, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { marketplaceService, type MarketplaceListing } from '@/services/marketplaceService';

type Props = { listings: MarketplaceListing[]; uid?: string };
type Proposal = {
  id: string; listing_id: string; proposer_id: string; offered_listing_id: string | null;
  message: string; status: string; listing?: { id: string; user_id: string; title: string };
  offered_listing?: { id: string; title: string } | null; proposer?: { name: string | null; nickname: string | null };
};
type Deal = {
  id: string; listing_id: string; offered_listing_id: string | null; owner_id: string; proposer_id: string;
  status: string; listing?: { title: string }; offered_listing?: { title: string } | null; conversation_id?: string | null;
  owner?: { name: string | null; nickname: string | null }; proposer?: { name: string | null; nickname: string | null };
};

export const MarketplaceExchangePanel: React.FC<Props> = ({ listings, uid }) => {
  const { t } = useTranslation();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [targetId, setTargetId] = useState('');
  const [offeredId, setOfferedId] = useState('');
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [reportDealId, setReportDealId] = useState('');
  const [reportCategory, setReportCategory] = useState('other');
  const [reportDetails, setReportDetails] = useState('');
  const ownOffers = useMemo(() => listings.filter(x => x.user_id === uid && x.status === 'active' && x.listing_type !== 'sale'), [listings, uid]);

  const load = useCallback(async () => {
    if (!uid) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const [nextProposals, nextDeals] = await Promise.all([
        marketplaceService.listExchangeProposals(), marketplaceService.listExchangeDeals(),
      ]);
      setProposals(nextProposals as Proposal[]);
      setDeals(nextDeals as Deal[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('marketplace.exchangeLoadError'));
    } finally { setLoading(false); }
  }, [uid, t]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const refresh = () => { void load(); };
    const openOffer = (event: Event) => {
      const detail = (event as CustomEvent<{ listingId: string }>).detail;
      if (detail?.listingId) { setTargetId(detail.listingId); setOfferedId(''); setMessage(''); setOpen(true); }
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('orchimarket:offer-exchange', openOffer);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('orchimarket:offer-exchange', openOffer);
    };
  }, [load]);

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id); setError('');
    try { await action(); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : t('marketplace.exchangeActionError')); }
    finally { setBusy(''); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId) return;
    await run(targetId, async () => {
      await marketplaceService.createExchangeProposal(targetId, offeredId || null, message.trim());
      setOpen(false); setMessage(''); setOfferedId('');
    });
  };

  const statusText = (status: string) => t(`marketplace.exchangeStatus.${status}`) || status;
  const openDealChat = async (deal: Deal) => {
    await run(deal.id, async () => {
      const conversationId = await marketplaceService.exchangeChat(deal.id);
      window.location.assign(`/messages?conversation=${encodeURIComponent(conversationId)}`);
    });
  };
  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reportDealId || reportDetails.trim().length < 10) return;
    await run(reportDealId, async () => {
      await marketplaceService.reportExchangeIssue(reportDealId, reportCategory, reportDetails.trim());
      setReportDealId(''); setReportDetails(''); setReportCategory('other');
    });
  };
  const person = (profile?: { name: string | null; nickname: string | null }) => profile?.name || profile?.nickname || t('marketplace.user');

  if (!uid) return null;
  return <section className="space-y-4 border-t border-white/10 pt-6">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2"><RefreshCw className="h-5 w-5 text-[#b18462]" /><h2 className="text-xl font-semibold text-[#eee9df]">{t('marketplace.exchangeCenter')}</h2></div>
      <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-1 h-3 w-3" />{t('common.retry')}</Button>
    </div>
    <p className="text-sm text-slate-400">{t('marketplace.exchangeCenterDesc')}</p>
    {error && <p className="border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
    {loading ? <Loader2 className="mx-auto animate-spin text-[#b18462]" /> : <>
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-[#d8b783]">{t('marketplace.exchangeProposals')}</h3>
        {proposals.length === 0 ? <p className="text-sm text-slate-500">{t('marketplace.exchangeNoProposals')}</p> : proposals.map(p => {
          const isOwner = p.listing?.user_id === uid;
          return <article key={p.id} className="space-y-2 border border-white/10 bg-[#111412] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <b className="text-sm text-[#eee9df]">{p.listing?.title || t('marketplace.exchangeListing')}</b>
              <span className="rounded-full border border-[#b18462]/30 px-2 py-1 text-xs text-[#d8b783]">{statusText(p.status)}</span>
            </div>
            <p className="text-xs text-slate-400">{isOwner ? t('marketplace.exchangeFrom', { name: person(p.proposer) }) : t('marketplace.exchangeToListing')}</p>
            {p.offered_listing?.title && <p className="text-sm text-slate-300">{t('marketplace.exchangeOffered')}: {p.offered_listing.title}</p>}
            {p.message && <p className="text-sm text-slate-400">{p.message}</p>}
            {p.status === 'pending' && isOwner && <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={busy === p.id} onClick={() => void run(p.id, () => marketplaceService.respondExchangeProposal(p.id, true))}><Check className="mr-1 h-3 w-3" />{t('marketplace.exchangeAccept')}</Button>
              <Button size="sm" variant="outline" disabled={busy === p.id} onClick={() => void run(p.id, () => marketplaceService.respondExchangeProposal(p.id, false))}><X className="mr-1 h-3 w-3" />{t('marketplace.exchangeDecline')}</Button>
            </div>}
            {p.status === 'pending' && !isOwner && <Button size="sm" variant="outline" disabled={busy === p.id} onClick={() => void run(p.id, () => marketplaceService.cancelExchangeProposal(p.id))}>{t('marketplace.exchangeCancelProposal')}</Button>}
          </article>;
        })}
      </div>
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-[#d8b783]">{t('marketplace.exchangeDeals')}</h3>
        {deals.length === 0 ? <p className="text-sm text-slate-500">{t('marketplace.exchangeNoDeals')}</p> : deals.map(d => {
          const isOwner = d.owner_id === uid;
          return <article key={d.id} className="space-y-2 border border-white/10 bg-[#111412] p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <b className="text-sm text-[#eee9df]">{d.listing?.title || t('marketplace.exchangeListing')}</b>
              <span className="rounded-full border border-[#b18462]/30 px-2 py-1 text-xs text-[#d8b783]">{statusText(d.status)}</span>
            </div>
            {d.offered_listing?.title && <p className="text-sm text-slate-400">{t('marketplace.exchangeFor')}: {d.offered_listing.title}</p>}
            <p className="text-xs text-slate-500">{isOwner ? t('marketplace.exchangePartner', { name: person(d.proposer) }) : t('marketplace.exchangePartner', { name: person(d.owner) })}</p>
            <div className="flex flex-wrap gap-2">
              {!['cancelled','declined'].includes(d.status) && <Button size="sm" variant="outline" disabled={busy === d.id} onClick={() => void openDealChat(d)}><MessageCircle className="mr-1 h-3 w-3" />{t('marketplace.exchangeDealChat')}</Button>}
              {!['cancelled','declined'].includes(d.status) && <Button size="sm" variant="outline" disabled={busy === d.id} onClick={() => { setReportDealId(d.id); setReportDetails(''); setReportCategory('other'); }}><Flag className="mr-1 h-3 w-3" />{t('marketplace.exchangeReport')}</Button>}
              {isOwner && ['agreed','preparing'].includes(d.status) && <Button size="sm" disabled={busy === d.id} onClick={() => void run(d.id, () => marketplaceService.dispatchExchangeDeal(d.id))}><PackageCheck className="mr-1 h-3 w-3" />{t('marketplace.exchangeDispatched')}</Button>}
              {!isOwner && d.status === 'dispatched' && <Button size="sm" disabled={busy === d.id} onClick={() => void run(d.id, () => marketplaceService.confirmExchangeReceived(d.id))}><Check className="mr-1 h-3 w-3" />{t('marketplace.exchangeReceived')}</Button>}
              {['agreed','preparing'].includes(d.status) && <Button size="sm" variant="outline" disabled={busy === d.id} onClick={() => void run(d.id, () => marketplaceService.cancelExchangeDeal(d.id))}>{t('marketplace.exchangeCancelDeal')}</Button>}
            </div>
          </article>;
        })}
      </div>
    </>}
    {reportDealId && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
      <form onSubmit={submitReport} className="w-full max-w-lg space-y-4 border border-white/10 bg-[#111412] p-5">
        <div className="flex items-center justify-between"><h3 className="text-lg font-semibold text-[#eee9df]">{t('marketplace.exchangeReportTitle')}</h3><button type="button" onClick={() => setReportDealId('')} aria-label={t('common.close')}><X /></button></div>
        <label className="block space-y-1 text-sm text-slate-300">{t('marketplace.exchangeReportCategory')}
          <select value={reportCategory} onChange={e => setReportCategory(e.target.value)} className="orch-input w-full px-3 py-2">
            <option value="shipping">{t('marketplace.exchangeReport.shipping')}</option><option value="condition">{t('marketplace.exchangeReport.condition')}</option><option value="communication">{t('marketplace.exchangeReport.communication')}</option><option value="fraud_suspicion">{t('marketplace.exchangeReport.fraud')}</option><option value="other">{t('marketplace.exchangeReport.other')}</option>
          </select>
        </label>
        <Textarea value={reportDetails} onChange={e => setReportDetails(e.target.value)} placeholder={t('marketplace.exchangeReportDetails')} maxLength={3000} />
        <Button type="submit" className="w-full bg-[#b18462] text-[#080908]" disabled={busy === reportDealId || reportDetails.trim().length < 10}>{t('marketplace.exchangeReportSubmit')}</Button>
      </form>
    </div>}
    {open && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4">
      <form onSubmit={submit} className="w-full max-w-lg space-y-4 border border-white/10 bg-[#111412] p-5">
        <div className="flex items-center justify-between"><h3 className="text-lg font-semibold text-[#eee9df]">{t('marketplace.exchangeOfferTitle')}</h3><button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')}><X /></button></div>
        <p className="text-sm text-slate-400">{listings.find(x => x.id === targetId)?.title || t('marketplace.exchangeListing')}</p>
        <label className="block space-y-1 text-sm text-slate-300">{t('marketplace.exchangeChooseOffer')}
          <select value={offeredId} onChange={e => setOfferedId(e.target.value)} className="orch-input w-full px-3 py-2">
            <option value="">{t('marketplace.exchangeNoPlant')}</option>
            {ownOffers.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
        </label>
        <Textarea value={message} onChange={e => setMessage(e.target.value)} placeholder={t('marketplace.exchangeMessagePlaceholder')} maxLength={2000} />
        <p className="text-xs text-emerald-300">{t('marketplace.exchangeFreeNotice')}</p>
        <Button type="submit" className="w-full bg-[#b18462] text-[#080908]" disabled={busy === targetId}>{busy === targetId && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{t('marketplace.exchangeSend')}</Button>
      </form>
    </div>}
  </section>;
};
