import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, BookOpen, Flower2, Globe2, Heart, Leaf, MessageCircle, Search, ShieldCheck, Sparkles, Sprout, UserPlus, Users, X } from 'lucide-react';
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

  const features = [
    { icon: Flower2, title: ru ? 'Паспорт каждой орхидеи' : 'A passport for every orchid', body: ru ? 'Сохраняйте происхождение, фотографии цветения и всю историю растения.' : 'Keep origin, bloom photographs and the complete story of each plant.' },
    { icon: Search, title: ru ? 'Находите редкие растения' : 'Discover rare orchids', body: ru ? 'Ищите интересные экземпляры в коллекциях других участников.' : 'Find remarkable plants in other members’ collections.' },
    { icon: Sparkles, title: ru ? 'AI-помощь и диагностика' : 'AI care and diagnosis', body: ru ? 'Получайте рекомендации с учётом вида и истории вашей орхидеи.' : 'Get guidance informed by species and your orchid’s history.' },
    { icon: Globe2, title: ru ? 'Мир коллекционеров' : 'A world of collectors', body: ru ? 'Общайтесь, участвуйте в выставках и открывайте новые знакомства.' : 'Connect, join exhibitions and meet fellow enthusiasts.' },
    { icon: ShieldCheck, title: ru ? 'Обмен с историей' : 'Trusted exchanges', body: ru ? 'Передавайте растение вместе с его цифровой историей и записями.' : 'Pass a plant on together with its digital history and records.' },
    { icon: BookOpen, title: ru ? 'Знания без границ' : 'Knowledge without borders', body: ru ? 'Открывайте ботанические знания и опыт сообщества со всего мира.' : 'Explore botanical knowledge and experience from around the world.' },
  ];

  return (
    <main className="min-h-screen overflow-hidden bg-[#07130f] text-[#f5efdf]">
      <section className="relative isolate min-h-[720px] overflow-hidden border-b border-[#d8b783]/20 sm:min-h-[780px]">
        <div className="absolute inset-0 -z-20 bg-[url('/images/ChatGPT%20.jpg')] bg-cover bg-[center_42%] sm:bg-center" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(4,17,12,.96)_0%,rgba(5,20,14,.82)_48%,rgba(5,18,13,.28)_100%)]" />
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#07130f_0%,transparent_36%,rgba(4,14,10,.12)_100%)]" />
        <div className="mx-auto max-w-7xl px-5 pb-24 pt-6 sm:px-8 lg:px-12 lg:pb-32 lg:pt-8">
          <header className="flex items-center justify-between border-b border-white/15 pb-5">
            <Link to="/" className="group flex items-center gap-3" aria-label="OrchiLife">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d8b783]/55 bg-[#0b2119]/65 text-[#e2c48e] shadow-lg backdrop-blur"><Sprout className="h-6 w-6" /></span>
              <span><span className="block font-serif text-2xl tracking-wide text-[#f5efdf]">{ru ? 'ОрхиЛайф' : 'OrchiLife'}</span><span className="block text-[9px] uppercase tracking-[.28em] text-[#d8b783]">The orchid world</span></span>
            </Link>
            {user
              ? <Link to="/app" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#d8b783]/55 bg-[#0b2119]/55 px-5 text-sm font-medium text-[#f5efdf] backdrop-blur transition hover:bg-[#17372a]">{ru ? 'Открыть мой сад' : 'Open my garden'} <ArrowRight className="h-4 w-4 text-[#d8b783]" /></Link>
              : <Link to="/auth" className="inline-flex min-h-11 items-center rounded-full border border-[#d8b783]/55 bg-[#0b2119]/55 px-5 text-sm font-medium text-[#f5efdf] backdrop-blur transition hover:bg-[#17372a]">{ru ? 'Войти' : 'Sign in'}</Link>}
          </header>

          <div className="grid min-h-[570px] items-center gap-12 py-16 lg:grid-cols-[minmax(0,1fr)_300px] lg:py-20">
            <div className="max-w-3xl">
              <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#d8b783]/35 bg-[#0b2119]/55 px-4 py-2 text-[10px] font-medium uppercase tracking-[.24em] text-[#e3c58f] backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-[#d8b783]" /> {ru ? 'Международное сообщество орхидей' : 'The international orchid community'}
              </div>
              <h1 className="max-w-3xl font-serif text-5xl font-medium leading-[1.08] tracking-[-.035em] text-[#fff8e9] sm:text-6xl lg:text-7xl">
                {ru ? <>Ваша страсть к орхидеям <span className="italic text-[#e4c58e]">начинается здесь.</span></> : <>Your passion for orchids <span className="italic text-[#e4c58e]">starts here.</span></>}
              </h1>
              <p className="mt-7 max-w-2xl text-base leading-8 text-[#e0e6dc] sm:text-lg">
                {ru ? 'Не просто выращивайте орхидеи. Сохраняйте их историю, находите единомышленников и открывайте мир орхидей вместе с OrchiLife.' : 'More than growing orchids. Preserve their stories, find your people and explore the orchid world together with OrchiLife.'}
              </p>
              <div className="mt-9 flex flex-wrap gap-3">
                <Link to={user ? '/app' : '/auth'} className="group inline-flex min-h-14 items-center gap-3 rounded-full bg-[#d4b477] px-7 text-sm font-semibold text-[#17271e] shadow-[0_12px_35px_rgba(0,0,0,.24)] transition hover:bg-[#e6ca94]">{ru ? 'Войти в мир OrchiLife' : 'Enter OrchiLife'} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></Link>
                <a href="#discover" className="inline-flex min-h-14 items-center rounded-full border border-white/30 bg-[#0a1c15]/45 px-7 text-sm font-medium text-[#f5efdf] backdrop-blur transition hover:border-[#d8b783]/70 hover:bg-[#0a1c15]/70">{ru ? 'Открыть возможности' : 'Explore the platform'}</a>
              </div>
              <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-white/15 pt-6 text-xs text-[#d5dfd5]">
                <span className="inline-flex items-center gap-2"><Leaf className="h-4 w-4 text-[#d8b783]" /> {ru ? 'Ваша коллекция' : 'Your collection'}</span>
                <span className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-[#d8b783]" /> {ru ? 'Ваше сообщество' : 'Your community'}</span>
                <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 text-[#d8b783]" /> AI {ru ? 'инструменты' : 'tools'}</span>
              </div>
            </div>

            <aside className="hidden lg:block">
              <div className="rounded-[2rem] border border-[#e1c48f]/35 bg-[#071a13]/65 p-6 shadow-[0_25px_80px_rgba(0,0,0,.3)] backdrop-blur-xl">
                <p className="text-[10px] uppercase tracking-[.24em] text-[#d8b783]">{ru ? 'Растёт вместе с вами' : 'Growing with you'}</p>
                <div className="mt-7 space-y-6">
                  <div><p className="font-serif text-4xl text-[#f5efdf] tabular-nums">{siteStats ? siteStats.registeredUsers.toLocaleString(ru ? 'ru-RU' : 'en-US') : '—'}</p><p className="mt-1 text-xs text-[#b8c8bc]">{ru ? 'Участников сообщества' : 'Community members'}</p></div>
                  <div className="h-px bg-white/10" />
                  <div><p className="font-serif text-4xl text-[#f5efdf] tabular-nums">{siteStats ? siteStats.onlineUsers.toLocaleString(ru ? 'ru-RU' : 'en-US') : '—'}</p><p className="mt-1 text-xs text-[#b8c8bc]">{ru ? 'Сейчас онлайн' : 'Online now'}</p></div>
                  <div className="h-px bg-white/10" />
                  <div><p className="font-serif text-4xl text-[#f5efdf] tabular-nums">{siteStats ? siteStats.newUsers30d.toLocaleString(ru ? 'ru-RU' : 'en-US') : '—'}</p><p className="mt-1 text-xs text-[#b8c8bc]">{ru ? 'Новых участников за 30 дней' : 'New members in 30 days'}</p></div>
                </div>
                <p className="mt-7 border-t border-[#d8b783]/25 pt-5 text-xs leading-6 text-[#c5d1c7]">{ru ? 'Место, где каждая орхидея и каждый коллекционер имеют свою историю.' : 'A place where every orchid and every collector has a story.'}</p>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section id="discover" className="relative mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <div className="max-w-2xl">
          <p className="text-[10px] uppercase tracking-[.28em] text-[#d8b783]">{ru ? 'Больше, чем приложение' : 'More than an app'}</p>
          <h2 className="mt-4 font-serif text-4xl leading-tight text-[#f5efdf] sm:text-5xl">{ru ? 'Всё о мире орхидей — в одном месте' : 'The orchid world, brought together'}</h2>
          <p className="mt-5 max-w-xl text-sm leading-7 text-[#b8c8bc] sm:text-base">{ru ? 'От первой фотографии до истории редкого гибрида — инструменты и люди, которые помогают вашей коллекции расти.' : 'From your first photograph to the story of a rare hybrid — tools and people to help your collection flourish.'}</p>
        </div>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body }, index) => (
            <article key={title} className="group relative overflow-hidden rounded-[1.5rem] border border-[#d8b783]/20 bg-[linear-gradient(145deg,rgba(20,49,37,.82),rgba(8,25,19,.88))] p-6 shadow-[0_14px_45px_rgba(0,0,0,.12)] transition duration-200 hover:-translate-y-1 hover:border-[#d8b783]/55 sm:p-7">
              <div className="flex items-center justify-between"><span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d8b783]/25 bg-[#d8b783]/[.08] text-[#dfc18b]"><Icon className="h-5 w-5" /></span><span className="font-serif text-sm text-[#d8b783]/55">0{index + 1}</span></div>
              <h3 className="mt-7 font-serif text-2xl text-[#f5efdf]">{title}</h3>
              <p className="mt-3 text-sm leading-7 text-[#b8c8bc]">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 pb-20 sm:px-8 lg:px-12">
        <div className="relative overflow-hidden rounded-[2rem] border border-[#d8b783]/30 bg-[#10291e] px-7 py-12 sm:px-12 sm:py-16">
          <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full border border-[#d8b783]/15" />
          <div className="absolute -right-8 -top-12 h-48 w-48 rounded-full border border-[#d8b783]/15" />
          <div className="relative max-w-2xl">
            <p className="text-[10px] uppercase tracking-[.28em] text-[#d8b783]">{ru ? 'Ваш следующий шаг' : 'Your next step'}</p>
            <h2 className="mt-4 font-serif text-4xl leading-tight text-[#fff8e9] sm:text-5xl">{ru ? 'У каждой орхидеи есть история. Начните свою.' : 'Every orchid has a story. Start yours.'}</h2>
            <p className="mt-5 text-sm leading-7 text-[#c5d1c7]">{ru ? 'Создайте свою коллекцию, познакомьтесь с другими увлечёнными людьми и откройте новые возможности ухода за растениями.' : 'Build your collection, meet passionate people and discover new ways to care for your plants.'}</p>
            <Link to={user ? '/app' : '/auth'} className="mt-8 inline-flex min-h-12 items-center gap-3 rounded-full bg-[#d4b477] px-6 text-sm font-semibold text-[#17271e] transition hover:bg-[#e6ca94]">{ru ? 'Присоединиться к OrchiLife' : 'Join OrchiLife'} <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#d8b783]/20 bg-[#06110d]">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-8 text-xs text-[#9eafa3] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <div><p className="font-serif text-lg text-[#e5d7bd]">{ru ? 'ОрхиЛайф' : 'OrchiLife'}</p><p className="mt-1">{ru ? 'Ваша страсть к орхидеям начинается здесь.' : 'Your passion for orchids starts here.'}</p></div>
          <div className="flex flex-wrap items-center gap-5"><a href="#discover" className="transition hover:text-[#e3c58f]">{ru ? 'Возможности' : 'Discover'}</a><button onClick={() => { setMessage(''); setCreatedRequest(null); setOpen(true); }} className="transition hover:text-[#e3c58f]">{ru ? 'Поддержать проект' : 'Support the project'}</button><Link to={user ? '/app' : '/auth'} className="transition hover:text-[#e3c58f]">{user ? (ru ? 'Мой сад' : 'My garden') : (ru ? 'Войти' : 'Sign in')}</Link></div>
          <p>© {new Date().getFullYear()} OrchiLife</p>
        </div>
      </footer>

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
