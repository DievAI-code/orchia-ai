import { Heart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';

// Payment data is intentionally never embedded in the client. The public page
// reads only the currently enabled SBP settings and creates requests through RPC.
export const SupportScreen = () => {
  const { language } = useTranslation();
  return <div className="max-w-2xl space-y-5"><div><h1 className="flex items-center gap-2 text-2xl font-bold text-white"><Heart className="text-orchia-pink" />{language === 'ru' ? 'Поддержка ОрхиЛайф' : 'Support OrchiLife'}</h1><p className="mt-2 text-sm text-slate-400">{language === 'ru' ? 'Реквизиты СБП и ваши заявки доступны на публичной странице.' : 'SBP details and your payment requests are available on the public page.'}</p></div><Link to="/" className="inline-flex rounded-2xl bg-orchia-purple px-5 py-3 text-sm font-semibold text-white">{language === 'ru' ? 'Открыть оплату через СБП' : 'Open SBP payment'}</Link></div>;
};
