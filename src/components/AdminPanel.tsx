import { useEffect, useState } from 'react';
import { founderService } from '@/services/founderService';
import { paymentService, type PaymentSettings } from '@/services/paymentService';

type RequestRow = Record<string, unknown> & {
  id: string; user_id: string; amount_kopecks: number; payment_code: string;
  status: string; requested_access?: string;
};

export function AdminPanel() {
  const [password, setPassword] = useState('');
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [settings, setSettings] = useState({
    phone: '', recipient: '', bank: '', instructions: 'После перевода укажите код заявки в комментарии.',
    enabled: false,
  });
  const [ai, setAi] = useState({
    userId: '', credits: '', limit: '', until: '', blocked: false, reset: false,
  });

  const load = async () => {
    try {
      const [rows, payment] = await Promise.all([
        founderService.paymentRequests(),
        paymentService.publicSettings().catch(() => null),
      ]);
      setRequests(rows as RequestRow[]);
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

  const login = async () => {
    try {
      await founderService.authenticate(password);
      setReady(true);
      setPassword('');
      setNote('Admin session active for 20 minutes.');
      await load();
    } catch {
      setNote('Invalid admin password.');
    }
  };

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

  if (!ready) return (
    <section className="orch-glass mx-auto max-w-md rounded-2xl p-5 space-y-3">
      <h1 className="text-lg font-bold text-white">OrchiLife · Admin</h1>
      <p className="text-sm text-slate-400">Вход в панель управления. Все изменения проверяются сервером.</p>
      <input value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Admin password" className="liquid-input w-full" />
      <button disabled={!password || busy} onClick={login} className="w-full rounded-xl bg-orchia-purple px-4 py-3 font-semibold text-white">Войти</button>
      {note && <p className="text-xs text-amber-300">{note}</p>}
    </section>
  );

  return (
    <section className="orch-glass mx-auto max-w-5xl rounded-2xl p-4 sm:p-6 space-y-7">
      <header><h1 className="text-xl font-bold text-white">OrchiLife · Управление поддержкой</h1><p className="mt-1 text-sm text-slate-400">Оплата по номеру телефона через СБП. Подтверждение перевода и открытие AI-функций — отдельные действия.</p></header>

      <section className="space-y-3">
        <h2 className="font-semibold text-white">1. Реквизиты СБП</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input value={settings.phone} onChange={e => setSettings({ ...settings, phone: e.target.value })} placeholder="Номер телефона СБП" className="liquid-input" />
          <input value={settings.recipient} onChange={e => setSettings({ ...settings, recipient: e.target.value })} placeholder="Получатель" className="liquid-input" />
          <input value={settings.bank} onChange={e => setSettings({ ...settings, bank: e.target.value })} placeholder="Банк" className="liquid-input" />
          <input value={settings.instructions} onChange={e => setSettings({ ...settings, instructions: e.target.value })} placeholder="Инструкция к переводу" className="liquid-input" />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={settings.enabled} onChange={e => setSettings({ ...settings, enabled: e.target.checked })} /> Принимать заявки на поддержку</label>
        <button disabled={busy} onClick={saveSettings} className="rounded-xl bg-orchia-purple px-4 py-2 text-sm font-semibold text-white">Сохранить реквизиты</button>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold text-white">2. Заявки на поддержку</h2>
        {requests.length === 0 && <p className="text-sm text-slate-400">Заявок пока нет.</p>}
        {requests.map(request => <article key={request.id} className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-white">{request.payment_code} · {(Number(request.amount_kopecks) / 100).toFixed(2)} ₽</strong><span className="text-slate-400">{request.status}</span></div>
          <p className="mt-1 break-all text-xs text-slate-400">User ID: {request.user_id}</p>
          <p className="text-xs text-slate-400">Запрошено: {request.requested_access === 'all_ai' ? 'все AI-функции' : 'только поддержка проекта'}</p>
          {request.status === 'pending' && <div className="mt-3 flex gap-2"><button disabled={busy} onClick={() => confirmRequest(request.id)} className="rounded-lg bg-emerald-700/80 px-3 py-2 text-xs font-semibold">Подтвердить перевод</button><button disabled={busy} onClick={() => rejectRequest(request.id)} className="rounded-lg border border-rose-400/40 px-3 py-2 text-xs text-rose-300">Отклонить</button></div>}
        </article>)}
        <button disabled={busy} onClick={load} className="text-xs text-[#d8b783] underline">Обновить заявки</button>
      </section>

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
      {note && <p className="rounded-lg bg-black/20 p-3 text-sm text-amber-200">{note}</p>}
    </section>
  );
}
