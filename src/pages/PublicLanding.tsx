import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Heart, Leaf, MessageCircle, Sparkles, Sprout, UserPlus, Users, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/i18n';
import { paymentService, type PaymentRequest, type PaymentSettings } from '@/services/paymentService';
import { siteStatsService, type PublicSiteStats } from '@/services/siteStatsService';

const accessOptions = [
  { value: 'support_only', ru: 'Просто поддержать проект', en: 'Support the project only' },
  { value: 'all_ai', ru: 'Месячный доступ ко всем AI-функциям — 200 ₽ / 30 дней', en: 'All AI features — ₽200 / 30 days' },
] as const;

export default function PublicLanding() {
  const { user } = useAuth();
  const { language } = useTranslation();
  const ru = language === 'ru';
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [amount, setAmount] = useState('200');
  const [requestedAccess, setRequestedAccess] = useState<PaymentRequest['requested_access']>('support_only');
  const [message, setMessage] = useState('');
  const [createdRequest, setCreatedRequest] = useState<PaymentRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [siteStats, setSiteStats] = useState<PublicSiteStats | null>(null);

  useEffect(() => {
    let active = true;
    const loadStats = async () => {
      try {
        const stats = await siteStatsService.getPublicStats();
        if (active) setSiteStats(stats);
      } catch {
        // Keep the public landing usable if the statistics endpoint is temporarily unavailable.
      }
    };
    void loadStats();
    const interval = window.setInterval(() => void loadStats(), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setSettingsLoaded(false);
    paymentService.publicSettings()
      .then(setSettings)
      .catch(() => setMessage(ru ? 'Не удалось загрузить реквизиты.' : 'Could not load payment details.'))
      .finally(() => setSettingsLoaded(true));
  }, [open, ru]);

  const createRequest = async () => {
    if (!user) {
      setMessage(ru ? 'Войдите в аккаунт, чтобы создать заявку и получить код платежа.' : 'Sign in to create a request and receive a payment code.');
      return;
    }
    const value = Number(amount.replace(',', '.'));
    if (!Number.isFinite(value) || value < 10 || value > 1000000) {
      setMessage(ru ? 'Укажите сумму от 10 до 1 000 000 ₽.' : 'Enter an amount between ₽10 and ₽1,000,000.');
      return;
    }
    if (requestedAccess === 'all_ai' && value !== 200) {
      setMessage(ru ? 'Месячный доступ ко всем AI-функциям стоит 200 ₽.' : 'Monthly access to all AI features costs ₽200.');
      return;
    }
    setBusy(true);
    try {
      const request = await paymentService.createRequest(value, requestedAccess);
      setCreatedRequest(request);
      setMessage(ru ? 'Заявка создана. Переведите указанную сумму по СБП и укажите код в комментарии.' : 'Request created. Transfer the amount via SBP and include the code in the comment.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : (ru ? 'Не удалось создать заявку.' : 'Could not create request.'));
    } finally {
      setBusy(false);
    }
  };

  const features = [[Leaf, ru ? 'Коллекция' : 'Collection'], [MessageCircle, ru ? 'Сообщество' : 'Community'], [Sparkles, 'AI Scanner & AI Doctor'], [Heart, ru ? 'Уход за орхидеями' : 'Orchid care']] as const;

  return (
    <main className="min-h-screen bg-[#07130f] text-[#f4eddf]">
      <section className="px-6 py-8 lg:px-16 lg:py-14">
        <div className="mx-auto max-w-6xl">
          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xl font-semibold"><Sprout className="text-[#d8b783]" />{ru ? 'ОрхиЛайф' : 'OrchiLife'}</div>
            {user ? <Link to="/app" className="rounded-full border border-white/20 px-4 py-2 text-sm">{ru ? 'Открыть сад' : 'Open garden'}</Link> : <Link to="/auth" className="rounded-full border border-white/20 px-4 py-2 text-sm">{ru ? 'Войти' : 'Sign in'}</Link>}
          </header>
          <div className="max-w-3xl py-24 sm:py-32">
            <p className="mb-5 text-sm uppercase tracking-[.25em] text-[#d8b783]">OrchiLife</p>
            <h1 className="font-serif text-5xl leading-tight md:text-7xl">{ru ? 'Ваша страсть к орхидеям начинается здесь.' : 'Your passion for orchids starts here.'}</h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#c8d5cb]">{ru ? 'Коллекция, забота, сообщество и умные AI-инструменты для ваших орхидей.' : 'Collection, care, community, and thoughtful AI tools for your orchids.'}</p>
            <div className="mt-8 grid max-w-2xl grid-cols-3 gap-2 sm:gap-3" aria-label={ru ? 'Статистика сообщества' : 'Community statistics'}>
              <article className="rounded-2xl border border-[#d8b783]/20 bg-[#0d211a]/65 p-3 backdrop-blur sm:p-4">
                <Users className="mb-2 h-4 w-4 text-[#d8b783] sm:h-5 sm:w-5" />
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">{siteStats ? siteStats.registeredUsers.toLocaleString(ru ? 'ru-RU' : 'en-US') : '—'}</p>
                <p className="mt-1 text-[10px] leading-tight text-[#aebfb2] sm:text-xs">{ru ? 'Участники' : 'Members'}</p>
              </article>
              <article className="rounded-2xl border border-[#d8b783]/20 bg-[#0d211a]/65 p-3 backdrop-blur sm:p-4">
                <Activity className="mb-2 h-4 w-4 text-emerald-300 sm:h-5 sm:w-5" />
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">{siteStats ? siteStats.onlineUsers.toLocaleString(ru ? 'ru-RU' : 'en-US') : '—'}</p>
                <p className="mt-1 text-[10px] leading-tight text-[#aebfb2] sm:text-xs">{ru ? 'Сейчас онлайн' : 'Online now'}</p>
              </article>
              <article className="rounded-2xl border border-[#d8b783]/20 bg-[#0d211a]/65 p-3 backdrop-blur sm:p-4">
                <UserPlus className="mb-2 h-4 w-4 text-[#d8b783] sm:h-5 sm:w-5" />
                <p className="text-xl font-semibold tabular-nums sm:text-2xl">{siteStats ? siteStats.newUsers30d.toLocaleString(ru ? 'ru-RU' : 'en-US') : '—'}</p>
                <p className="mt-1 text-[10px] leading-tight text-[#aebfb2] sm:text-xs">{ru ? 'За 30 дней' : 'Last 30 days'}</p>
              </article>
            </div>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to={user ? '/app' : '/auth'} className="rounded-full bg-[#c6a36b] px-6 py-3 font-semibold text-[#17251d]">{ru ? 'Начать' : 'Get started'}</Link>
              <button onClick={() => { setMessage(''); setCreatedRequest(null); setOpen(true); }} className="rounded-full border border-[#d8b783]/50 px-6 py-3 font-semibold text-[#d8b783]">{ru ? 'Поддержать проект' : 'Support the project'}</button>
            </div>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-6 pb-20 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(([Icon, label]) => <article key={label} className="rounded-2xl border border-white/10 bg-white/[.04] p-6"><Icon className="mb-8 text-[#d8b783]" /><h2 className="text-xl font-semibold">{label}</h2></article>)}
      </section>
      <footer className="py-4 text-center text-[10px] text-slate-600"><Link to="/admin" className="transition-colors hover:text-slate-400">Admin</Link></footer>

      {open && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
        <section className="relative my-6 w-full max-w-lg rounded-3xl border border-[#d8b783]/30 bg-[#0d211a] p-6 sm:p-7">
          <button onClick={() => setOpen(false)} className="absolute right-5 top-5" aria-label="Close"><X /></button>
          <h2 className="pr-8 text-2xl font-semibold">{ru ? 'Поддержать ОрхиЛайф' : 'Support OrchiLife'}</h2>
          <p className="mt-2 text-sm text-[#b6c9bd]">{ru ? 'Поддержать проект можно любой суммой от 10 ₽. Пробный период: 7 дней — 3 сканирования, 3 диагностики и 10 запросов помощнику. Затем полный AI-доступ стоит 200 ₽ за 30 дней. Сообщество остаётся бесплатным.' : 'Support the project with any amount from ₽10. Trial: 7 days — 3 scans, 3 diagnoses and 10 assistant requests. Then full AI access is ₽200 for 30 days. The community remains free.'}</p>

          {createdRequest ? <div className="mt-5 space-y-3">
            <div className="rounded-2xl border border-[#d8b783]/40 bg-white/[0.04] p-4">
              <p className="text-xs uppercase tracking-wider text-[#d8b783]">{ru ? 'Перевод по СБП' : 'SBP transfer'}</p>
              <p className="mt-2 font-medium">{createdRequest.recipient_name_snapshot}{createdRequest.bank_name_snapshot ? ` · ${createdRequest.bank_name_snapshot}` : ''}</p>
              <p className="mt-2 text-lg font-semibold">{createdRequest.sbp_phone_snapshot}</p>
              <p className="mt-2 text-sm text-[#c8d5cb]">{ru ? 'Сумма' : 'Amount'}: <strong className="text-[#d8b783]">{(createdRequest.amount_kopecks / 100).toLocaleString(ru ? 'ru-RU' : 'en-US')} ₽</strong></p>
            </div>
            <div className="rounded-xl bg-black/30 p-4">
              <p className="text-xs text-[#b6c9bd]">{ru ? 'Код платежа — укажите его в комментарии к переводу:' : 'Payment code — include it in the transfer comment:'}</p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-widest text-[#d8b783]">{createdRequest.payment_code}</p>
            </div>
            <p className="text-sm text-[#b6c9bd]">{ru ? 'После проверки перевода администратор отметит поддержку. Если вы запросили доступ к AI-функциям, администратор рассмотрит его отдельно и откроет нужные возможности.' : 'After verifying the transfer, an administrator will record the support. If you requested AI access, it will be reviewed and enabled separately.'}</p>
          </div> : <div className="mt-5 space-y-4">
            {settings ? <div className="rounded-xl border border-white/10 bg-white/[.04] p-3 text-sm text-[#c8d5cb]">{ru ? 'Получатель' : 'Recipient'}: {settings.recipient_name}<p className="mt-1">{ru ? 'Перевод по СБП на номер телефона будет показан после создания заявки.' : 'The SBP phone number will be shown after creating your request.'}</p></div> : <p className="text-sm text-[#b6c9bd]">{settingsLoaded ? (ru ? 'Приём поддержки временно отключён.' : 'Support is temporarily unavailable.') : (ru ? 'Загружаем реквизиты…' : 'Loading payment details…')}</p>}
            <label className="block text-sm">{ru ? 'Сумма поддержки, ₽' : 'Support amount, RUB'}
              <input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-white/15 bg-black/20 px-4 py-3 text-white outline-none focus:border-[#d8b783]" placeholder="300" />
            </label>
            <label className="block text-sm">{ru ? 'Что вы хотите поддержать?' : 'What would you like to support?'}
              <select value={requestedAccess} onChange={e => setRequestedAccess(e.target.value as PaymentRequest['requested_access'])} className="mt-1 w-full rounded-xl border border-white/15 bg-[#10251d] px-4 py-3 text-white">
                {accessOptions.map(option => <option key={option.value} value={option.value}>{ru ? option.ru : option.en}</option>)}
              </select>
            </label>
            <p className="text-xs text-[#91a99a]">{ru ? 'Месячный доступ стоит 200 ₽ и действует 30 дней после подтверждения перевода администратором. Доступ открывается вручную.' : 'Monthly access costs ₽200 for 30 days after the administrator confirms the transfer. Access is enabled manually.'}</p>
            <button disabled={busy || !settingsLoaded || !settings?.enabled} onClick={createRequest} className="w-full rounded-xl bg-[#c6a36b] px-5 py-3 font-semibold text-[#17251d] disabled:cursor-not-allowed disabled:opacity-50">{busy ? (ru ? 'Создаём заявку…' : 'Creating request…') : user ? (ru ? 'Создать заявку и получить номер СБП' : 'Create request and get SBP number') : (ru ? 'Войти для создания заявки' : 'Sign in to create a request')}</button>
            {!user && <Link to="/auth" className="block text-center text-sm text-[#d8b783]">{ru ? 'Перейти ко входу' : 'Go to sign in'}</Link>}
          </div>}
          {message && <p className="mt-4 text-sm text-[#d8b783]">{message}</p>}
        </section>
      </div>}
    </main>
  );
}
