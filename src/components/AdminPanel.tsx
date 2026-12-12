import { useEffect, useState } from 'react';
import { founderService } from '@/services/founderService';
import { paymentService } from '@/services/paymentService';
import { marketplaceService, type MarketplaceOrder, type MarketplaceSettings } from '@/services/marketplaceService';

type RequestRow = Record<string, unknown> & {
  id: string; user_id: string; amount_kopecks: number; payment_code: string;
  status: string; requested_access?: string;
};

export function AdminPanel() {
  const [role, setRole] = useState<'owner' | 'administrator' | 'moderator' | 'user'>('user');
  const [isOwner, setIsOwner] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const [staffRows, setStaffRows] = useState<Awaited<ReturnType<typeof founderService.listUsers>>['rows']>([]);
  const [staffRoles, setStaffRoles] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [marketOrders, setMarketOrders] = useState<MarketplaceOrder[]>([]);
  const [marketReports, setMarketReports] = useState<any[]>([]);
  const [marketSettings, setMarketSettings] = useState<MarketplaceSettings>({ commission_kopecks: 9900, sbp_phone: '', recipient_name: '', bank_name: '', enabled: false });
  const [settings, setSettings] = useState({
    phone: '', recipient: '', bank: '', instructions: 'После перевода укажите код заявки в комментарии.',
    enabled: false,
  });
  const [ai, setAi] = useState({
    userId: '', credits: '', limit: '', until: '', blocked: false, reset: false,
  });
  const [knowledgeSyncing, setKnowledgeSyncing] = useState(false);
  const [knowledgeSync, setKnowledgeSync] = useState({
    offset: 0, imported: 0, scanned: 0, total: 0, embedded: 0, embeddingSkipped: 0, skippedLicense: 0, skippedCreator: 0, finished: false,
  });

  const load = async (ownerAccess = isOwner) => {
    try {
      const [rows, payment, marketConfig, marketRows, exchangeReports] = await Promise.all([
        ownerAccess ? founderService.paymentRequests() : Promise.resolve([]),
        ownerAccess ? paymentService.publicSettings().catch(() => null) : Promise.resolve(null),
        ownerAccess ? marketplaceService.adminSettings().catch(() => null) : Promise.resolve(null),
        ownerAccess ? marketplaceService.listOrders().catch(() => []) : Promise.resolve([]),
        ownerAccess ? marketplaceService.listExchangeReports().catch(() => []) : Promise.resolve([]),
      ]);
      setRequests(rows as RequestRow[]);
      setMarketOrders(marketRows);
      setMarketReports(exchangeReports);
      if (marketConfig) setMarketSettings(marketConfig);
      if (payment) setSettings({
        phone: payment.sbp_phone,
        recipient: payment.recipient_name,
        bank: payment.bank_name,
        instructions: payment.instructions_ru,
        enabled: payment.enabled,
      });
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Admin access denied');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const access = await founderService.getRole();
        if (access.role !== 'owner' && access.role !== 'administrator') {
          if (active) { setRole(access.role); setNote('Доступ к панели не предоставлен.'); }
          return;
        }
        await founderService.authenticate();
        if (!active) return;
        setRole(access.role);
        setIsOwner(access.isOwner);
        setReady(true);
        setNote('Защищённая сессия администратора активна.');
        await load(access.isOwner);
      } catch (error) {
        if (active) setNote(error instanceof Error ? error.message : 'Не удалось открыть панель управления.');
      }
    })();
    return () => { active = false; };
  }, []);

  const saveSettings = async () => {
    setBusy(true);
    try {
      await founderService.updatePaymentSettings({
        p_sbp_phone: settings.phone,
        p_recipient_name: settings.recipient,
        p_bank_name: settings.bank,
        p_qr_image_url: null,
        p_instructions_ru: settings.instructions,
        p_instructions_en: 'Thank you for supporting OrchiLife. Include your request code in the transfer comment.',
        p_enabled: settings.enabled,
      });
      setNote('SBP settings saved.');
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Unable to save SBP settings.');
    } finally {
      setBusy(false);
    }
  };

  const confirmRequest = async (id: string) => {
    setBusy(true);
    try {
      await founderService.confirmPaymentRequest(id);
      setNote('Payment confirmed. AI access is NOT granted automatically; grant it separately below.');
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not confirm payment.');
    } finally {
      setBusy(false);
    }
  };

  const rejectRequest = async (id: string) => {
    setBusy(true);
    try {
      await founderService.rejectPaymentRequest(id, 'Rejected by administrator');
      setNote('Payment request rejected.');
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not reject request.');
    } finally {
      setBusy(false);
    }
  };

  const saveMarketSettings = async () => {
    setBusy(true);
    try {
      await marketplaceService.adminUpdateSettings(marketSettings);
      setNote('Настройки Орхи Маркета сохранены.');
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Не удалось сохранить настройки Орхи Маркета.');
    } finally {
      setBusy(false);
    }
  };

  const confirmMarketPayment = async (id: string) => {
    setBusy(true);
    try {
      await marketplaceService.adminConfirmPayment(id);
      setNote('Комиссия Орхи Маркета подтверждена. Контакты участников разблокированы.');
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Не удалось подтвердить оплату комиссии.');
    } finally {
      setBusy(false);
    }
  };

  const rejectMarketPayment = async (id: string) => {
    setBusy(true);
    try {
      await marketplaceService.adminRejectPayment(id);
      setNote('Платёж не подтверждён. Продавец может повторно отправить заявку после проверки.');
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Не удалось отклонить платёж.');
    } finally {
      setBusy(false);
    }
  };

  const applyAi = async () => {
    if (!ai.userId.trim()) { setNote('Enter the user UUID from a payment request.'); return; }
    setBusy(true);
    try {
      if (ai.credits) {
        const amount = Number(ai.credits);
        if (!Number.isInteger(amount) || amount === 0) throw new Error('Credits must be a non-zero integer.');
        await founderService.adjustCredits(ai.userId.trim(), amount, 'manual support grant');
      }
      if (ai.limit) {
        const limit = Number(ai.limit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 100000) throw new Error('AI limit must be from 1 to 100000.');
        await founderService.setLimitWithAudit(ai.userId.trim(), limit);
      }
      if (ai.until || ai.blocked || ai.reset) {
        await founderService.setEntitlement(ai.userId.trim(), ai.reset ? null : (ai.until ? new Date(ai.until).toISOString() : null), ai.reset ? false : ai.blocked);
      }
      setNote('AI access updated for this user.');
      setAi({ userId: '', credits: '', limit: '', until: '', blocked: false, reset: false });
      await load();
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Unable to update AI access.');
    } finally {
      setBusy(false);
    }
  };

  const syncOrchidKnowledge = async () => {
    setKnowledgeSyncing(true);
    try {
      const result = await founderService.syncOrchidReferenceImages({ limit: 50, offset: knowledgeSync.offset });
      setKnowledgeSync((current) => ({
        offset: result.nextOffset,
        imported: current.imported + result.importedImages,
        scanned: current.scanned + result.scannedOccurrences,
        embedded: current.embedded + result.embeddedImages,
        embeddingSkipped: current.embeddingSkipped + result.embeddingSkipped,
        total: result.totalMatchingOccurrences,
        skippedLicense: current.skippedLicense + result.skippedNoLicense,
        skippedCreator: current.skippedCreator + result.skippedNoCreator,
        finished: result.endOfRecords || result.scannedOccurrences === 0,
      }));
      setNote(`GBIF: добавлено/обновлено фото: ${result.importedImages}; визуальных индексов создано: ${result.embeddedImages}. Авторские права и лицензии сохранены.`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Не удалось обновить фотобазу орхидей.');
    } finally {
      setKnowledgeSyncing(false);
    }
  };

  if (!ready) return (
    <section className="orch-glass mx-auto max-w-md rounded-2xl p-5 space-y-3">
      <h1 className="text-lg font-bold text-white">OrchiLife · Admin</h1>
      <p className="text-sm text-slate-400">{note || 'Проверяем назначенную роль и права доступа…'}</p>
      {role === 'moderator' && <p className="text-xs text-amber-300">Роль модератора активна. Панель модерации будет подключена отдельным разделом.</p>}
    </section>
  );

  return (
    <section className="orch-glass mx-auto max-w-5xl rounded-2xl p-4 sm:p-6 space-y-7">
      <header><h1 className="text-xl font-bold text-white">OrchiLife · Панель управления</h1><p className="mt-1 text-sm text-slate-400">{isOwner ? 'Владелец проекта · полный доступ' : 'Администратор · операционные инструменты'}</p></header>
      {isOwner && (
        <section className="space-y-3 border-b border-white/10 pb-6">
          <div><h2 className="font-semibold text-white">Команда и роли</h2><p className="text-xs text-slate-400">Назначать и снимать роли может только владелец проекта.</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={staffSearch} onChange={e => setStaffSearch(e.target.value)} placeholder="Поиск пользователя по email" className="liquid-input min-w-0 flex-1" />
            <button disabled={busy} onClick={async () => {
              setBusy(true);
              try {
                const [users, assignments] = await Promise.all([
                  founderService.listUsers({ page: 1, perPage: 100, search: staffSearch }),
                  founderService.listRoleAssignments(),
                ]);
                setStaffRows(users.rows);
                setStaffRoles(Object.fromEntries(assignments.map(item => [item.user_id, item.role])));
              } catch (error) { setNote(error instanceof Error ? error.message : 'Не удалось загрузить пользователей.'); }
              finally { setBusy(false); }
            }} className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white">Найти пользователей</button>
          </div>
          {staffRows.map(user => (
            <article key={user.user_id} className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[.04] p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0"><strong className="block truncate text-sm text-white">{user.email || user.user_id}</strong><span className="text-[11px] text-slate-500">{user.user_id}</span></div>
              <div className="flex gap-2">
                <select aria-label="Роль пользователя" value={staffRoles[user.user_id] || 'user'} onChange={e => setStaffRoles(current => ({ ...current, [user.user_id]: e.target.value }))} className="liquid-input min-w-0">
                  <option value="user">Пользователь</option><option value="administrator">Администратор</option><option value="moderator">Модератор</option>
                </select>
                <button disabled={busy} onClick={async () => {
                  setBusy(true);
                  try {
                    const nextRole = staffRoles[user.user_id] || 'user';
                    await founderService.assignRole(user.user_id, nextRole === 'user' ? null : nextRole as 'administrator' | 'moderator');
                    setNote('Роль пользователя обновлена.');
                  } catch (error) { setNote(error instanceof Error ? error.message : 'Не удалось изменить роль.'); }
                  finally { setBusy(false); }
                }} className="rounded-lg bg-orchia-purple px-3 py-2 text-xs font-semibold text-white">Сохранить</button>
              </div>
            </article>
          ))}
        </section>
      )}

      {isOwner && <section className="space-y-3">
        <h2 className="font-semibold text-white">1. Реквизиты СБП</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={settings.phone} onChange={e => setSettings({ ...settings, phone: e.target.value })} placeholder="Номер телефона СБП" className="liquid-input" />
          <input value={settings.recipient} onChange={e => setSettings({ ...settings, recipient: e.target.value })} placeholder="Получатель" className="liquid-input" />
          <input value={settings.bank} onChange={e => setSettings({ ...settings, bank: e.target.value })} placeholder="Банк" className="liquid-input" />
          <input value={settings.instructions} onChange={e => setSettings({ ...settings, instructions: e.target.value })} placeholder="Инструкция к переводу" className="liquid-input" />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={settings.enabled} onChange={e => setSettings({ ...settings, enabled: e.target.checked })} /> Принимать заявки на поддержку</label>
        <button disabled={busy} onClick={saveSettings} className="rounded-xl bg-orchia-purple px-4 py-2 text-sm font-semibold text-white">Сохранить реквизиты</button>
      </section>}

      {isOwner && <section className="space-y-3">
        <h2 className="font-semibold text-white">2. Заявки на поддержку</h2>
        {requests.length === 0 && <p className="text-sm text-slate-400">Заявок пока нет.</p>}
        {requests.map(request => <article key={request.id} className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-white">{request.payment_code} · {(Number(request.amount_kopecks) / 100).toFixed(2)} ₽</strong><span className="text-slate-400">{request.status}</span></div>
          <p className="mt-1 break-all text-xs text-slate-400">User ID: {request.user_id}</p>
          <p className="text-xs text-slate-400">Запрошено: {request.requested_access === 'all_ai' ? 'все AI-функции' : 'только поддержка проекта'}</p>
          {request.status === 'pending' && <div className="mt-3 flex gap-2"><button disabled={busy} onClick={() => confirmRequest(request.id)} className="rounded-lg bg-emerald-700/80 px-3 py-2 text-xs font-semibold">Подтвердить перевод</button><button disabled={busy} onClick={() => rejectRequest(request.id)} className="rounded-lg border border-rose-400/40 px-3 py-2 text-xs text-rose-300">Отклонить</button></div>}
        </article>)}
        <button disabled={busy} onClick={load} className="text-xs text-[#d8b783] underline">Обновить заявки</button>
      </section>}

      <section className="space-y-3">
        <h2 className="font-semibold text-white">3. Открыть AI-функции вручную</h2>
        <p className="text-xs text-slate-400">После проверки перевода укажи User ID из заявки. Можно начислить кредиты, изменить месячный лимит или включить безлимит до выбранной даты. Это открывает AI Assistant, AI Doctor и AI Scanner вместе.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={ai.userId} onChange={e => setAi({ ...ai, userId: e.target.value })} placeholder="User UUID" className="liquid-input sm:col-span-2" />
          <input value={ai.credits} onChange={e => setAi({ ...ai, credits: e.target.value })} placeholder="Добавить / списать кредиты (+/-)" className="liquid-input" />
          <input value={ai.limit} onChange={e => setAi({ ...ai, limit: e.target.value })} placeholder="Месячный лимит (например 100)" className="liquid-input" />
          <label className="text-xs text-slate-300">Доступ до даты и времени<input type="datetime-local" value={ai.until} onChange={e => setAi({ ...ai, until: e.target.value })} className="liquid-input mt-1 w-full" /></label><button type="button" onClick={() => { const d = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16); setAi({ ...ai, until: local, blocked: false, reset: false }); }} className="rounded-lg border border-emerald-500/40 px-3 py-2 text-xs text-emerald-300">Открыть все AI-функции на 30 дней (200 ₽)</button>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={ai.blocked} onChange={e => setAi({ ...ai, blocked: e.target.checked, reset: false })} /> Заблокировать AI</label>
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={ai.reset} onChange={e => setAi({ ...ai, reset: e.target.checked, blocked: false, until: '' })} /> Снять блокировку и временный безлимит</label>
        </div>
        <button disabled={busy} onClick={applyAi} className="rounded-xl bg-orchia-purple px-4 py-2 text-sm font-semibold text-white">Применить доступ</button>
      </section>
      {isOwner && <section className="space-y-4 border-t border-white/10 pt-6">
        <header><h2 className="text-lg font-semibold text-white">4. Орхи Маркет — комиссия и СБП</h2><p className="mt-1 text-xs text-slate-400">Объявления бесплатные. Комиссию {(marketSettings.commission_kopecks / 100).toFixed(0)} ₽ оплачивает продавец только после согласия на продажу. Чат по заказу открывается после ручной проверки перевода.</p></header>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-300">Комиссия, ₽<input type="number" min="0" step="1" value={marketSettings.commission_kopecks / 100} onChange={e => setMarketSettings({ ...marketSettings, commission_kopecks: Math.max(0, Math.round(Number(e.target.value || 0) * 100)) })} className="liquid-input mt-1 w-full" /></label>
          <label className="text-xs text-slate-300">Телефон СБП<input value={marketSettings.sbp_phone} onChange={e => setMarketSettings({ ...marketSettings, sbp_phone: e.target.value })} placeholder="+7..." className="liquid-input mt-1 w-full" /></label>
          <label className="text-xs text-slate-300">Получатель<input value={marketSettings.recipient_name} onChange={e => setMarketSettings({ ...marketSettings, recipient_name: e.target.value })} className="liquid-input mt-1 w-full" /></label>
          <label className="text-xs text-slate-300">Банк<input value={marketSettings.bank_name} onChange={e => setMarketSettings({ ...marketSettings, bank_name: e.target.value })} className="liquid-input mt-1 w-full" /></label>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={marketSettings.enabled} onChange={e => setMarketSettings({ ...marketSettings, enabled: e.target.checked })} /> Включить приём комиссий Орхи Маркета</label>
        <button disabled={busy} onClick={saveMarketSettings} className="rounded-xl bg-orchia-purple px-4 py-2 text-sm font-semibold text-white">Сохранить настройки Маркета</button>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg bg-white/[.04] p-3"><strong className="text-xl text-white">{marketOrders.filter(o => Boolean(o.paid_at)).length}</strong><p className="text-xs text-slate-400">Оплаченных комиссий</p></div>
          <div className="rounded-lg bg-white/[.04] p-3"><strong className="text-xl text-white">{(marketOrders.filter(o => Boolean(o.paid_at)).reduce((sum, o) => sum + o.commission_kopecks, 0) / 100).toFixed(2)} ₽</strong><p className="text-xs text-slate-400">Подтверждённая выручка</p></div>
          <div className="rounded-lg bg-white/[.04] p-3"><strong className="text-xl text-white">{marketOrders.filter(o => o.status === 'payment_pending_review').length}</strong><p className="text-xs text-slate-400">Ожидают проверки</p></div>
        </div>
        <h3 className="font-semibold text-white">Заказы и платежи</h3>
        {marketOrders.length === 0 && <p className="text-sm text-slate-400">Заказов пока нет.</p>}
        {marketOrders.map(order => <article key={order.id} className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-white">{order.listing?.title || 'Орхидея'} · {(order.commission_kopecks / 100).toFixed(2)} ₽</strong><span className="text-slate-400">{order.status}</span></div>
          <p className="mt-1 text-xs text-slate-400">Код: {order.payment_code} · Заказ: {order.id}</p>
          <p className="break-all text-xs text-slate-500">Продавец: {order.seller_id} · Покупатель: {order.buyer_id}</p>
          {order.status === 'payment_pending_review' && <div className="mt-3 flex gap-2"><button disabled={busy} onClick={() => confirmMarketPayment(order.id)} className="rounded-lg bg-emerald-700/80 px-3 py-2 text-xs font-semibold">Подтвердить поступление</button><button disabled={busy} onClick={() => rejectMarketPayment(order.id)} className="rounded-lg border border-rose-400/40 px-3 py-2 text-xs text-rose-300">Не подтверждать</button></div>}
        </article>)}
        <h3 className="font-semibold text-white">Обращения по обменам</h3>
        {marketReports.length === 0 && <p className="text-sm text-slate-400">Жалоб по обменам пока нет.</p>}
        {marketReports.map(report => <article key={report.id} className="rounded-xl border border-amber-400/20 bg-amber-400/[.04] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-white">{report.category} · {report.status}</strong><span className="text-xs text-slate-500">{new Date(report.created_at).toLocaleString()}</span></div>
          <p className="mt-1 break-all text-xs text-slate-500">Сделка: {report.deal_id} · Автор: {report.reporter_id}</p>
          <p className="mt-2 whitespace-pre-wrap text-slate-300">{report.details}</p>
        </article>)}
        <button disabled={busy} onClick={load} className="text-xs text-[#d8b783] underline">Обновить обращения</button>
        <button disabled={busy} onClick={load} className="text-xs text-[#d8b783] underline">Обновить заказы Маркета</button>
      </section>

      </section>}

      {isOwner && <section className="space-y-3 border-t border-white/10 pt-6">
        <header>
          <h2 className="text-lg font-semibold text-white">5. Визуальная база орхидей</h2>
          <p className="mt-1 text-xs text-slate-400">Импорт открытых фотографий Orchidaceae из GBIF по всему миру. Сохраняются автор, лицензия, страна и ссылка на первоисточник. В базу допускаются только изображения с коммерчески совместимыми лицензиями CC0 / CC BY / CC BY-SA; неизвестные и некоммерческие лицензии исключаются.</p>
        </header>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg bg-white/[.04] p-3"><strong className="text-xl text-white">{knowledgeSync.imported}</strong><p className="text-xs text-slate-400">Добавлено / обновлено фото за сессию</p></div>
          <div className="rounded-lg bg-white/[.04] p-3"><strong className="text-xl text-white">{knowledgeSync.scanned}</strong><p className="text-xs text-slate-400">Проверено наблюдений</p></div>
          <div className="rounded-lg bg-white/[.04] p-3"><strong className="text-xl text-white">{knowledgeSync.embedded}</strong><p className="text-xs text-slate-400">Создано визуальных индексов</p></div>
        </div>
        <p className="text-xs text-slate-500">Всего наблюдений GBIF: {knowledgeSync.total.toLocaleString()} · пропущено без лицензии: {knowledgeSync.skippedLicense} · без автора: {knowledgeSync.skippedCreator} · без визуального индекса: {knowledgeSync.embeddingSkipped}. Позиция импорта: {knowledgeSync.offset}.</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={knowledgeSyncing || knowledgeSync.finished} onClick={syncOrchidKnowledge} className="rounded-xl bg-orchia-purple px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{knowledgeSyncing ? 'Импортируем фотографии…' : knowledgeSync.finished ? 'Импорт завершён' : 'Импортировать следующие 50 фото'}</button>
          <button disabled={knowledgeSyncing} onClick={() => setKnowledgeSync({ offset: 0, imported: 0, scanned: 0, total: 0, embedded: 0, embeddingSkipped: 0, skippedLicense: 0, skippedCreator: 0, finished: false })} className="rounded-xl border border-white/15 px-4 py-2 text-sm text-slate-300 disabled:opacity-50">Сбросить счётчик</button>
        </div>
      </section>

      </section>}

      {note && <p className="rounded-lg bg-black/20 p-3 text-sm text-amber-200">{note}</p>}
    </section>
  );
}
