import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { Sparkles, Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';

export default function AuthPage() {
  const { language, t } = useTranslation();
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      return showError(language === 'ru' ? 'Заполните поля' : 'Fill fields');
    }
    if (isSignUp && password !== confirmPassword) {
      return showError(language === 'ru' ? 'Пароли не совпадают' : 'Passwords do not match');
    }
    setLoading(true);
    const toastId = showLoading(isSignUp ? 'Регистрация...' : 'Вход...');
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: 'https://orchia-ai.vercel.app',
          },
        });
        dismissToast(toastId);
        if (error) throw error;
        if (data.session) {
          showSuccess(language === 'ru' ? 'Регистрация успешна!' : 'Success!');
          navigate('/');
        } else {
          showSuccess(language === 'ru' ? 'Проверьте почту для подтверждения' : 'Check email');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        dismissToast(toastId);
        if (error) throw error;
        showSuccess(language === 'ru' ? 'Вход выполнен!' : 'Signed in!');
        navigate('/');
      }
    } catch (err: any) {
      dismissToast(toastId);
      showError(err?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      return showError(language === 'ru' ? 'Введите email' : 'Enter your email');
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
      showSuccess(language === 'ru' ? 'Ссылка для восстановления отправлена' : 'Reset link sent');
      setIsForgot(false);
    } catch (err: any) {
      showError(err?.message || 'Error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-6 right-6 z-20"><LanguageSwitcher variant="compact" /></div>
      <div className="w-full max-w-md z-10 space-y-6">
        <div className="text-center space-y-2 flex flex-col items-center">
          <OrchiaLogo size="lg" />
          <p className="text-xs text-slate-400">
            {language === 'ru' ? 'Платформа орхидей с искусственным интеллектом' : 'Orchid intelligence sanctuary with AI'}
          </p>
        </div>
        <div className="liquid-glass p-8 rounded-3xl border border-orchia-purple/30 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <h2 className="text-lg font-bold flex items-center gap-2 text-white">
              <ShieldCheck className="w-5 h-5 text-orchia-turquoise" />
              {isForgot
                ? (language === 'ru' ? 'Восстановление пароля' : 'Reset Password')
                : isSignUp ? (language === 'ru' ? 'Регистрация' : 'Sign Up') : (language === 'ru' ? 'Вход' : 'Sign In')}
            </h2>
            {!isForgot && (
              <button onClick={() => { setIsSignUp(!isSignUp); setPassword(''); setConfirmPassword(''); }} className="text-xs text-orchia-turquoise hover:underline">
                {isSignUp ? (language === 'ru' ? 'Войти' : 'Sign In') : (language === 'ru' ? 'Регистрация' : 'Sign Up')}
              </button>
            )}
          </div>
          {isForgot ? (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <Label className="text-xs text-slate-300">Email</Label>
                <div className="relative mt-1">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input type="email" required placeholder="collector@orchia.ai" value={email} onChange={e => setEmail(e.target.value)} className="liquid-input pl-10" />
                </div>
              </div>
              <Button type="submit" disabled={loading} className="w-full h-11 orchia-gradient-btn rounded-xl font-semibold flex items-center justify-center gap-2 mt-2 shadow-lg">
                {loading ? <Sparkles className="animate-spin w-4 h-4" /> : (language === 'ru' ? 'Отправить ссылку' : 'Send reset link')}
              </Button>
              <button type="button" onClick={() => { setIsForgot(false); }} className="w-full text-center text-xs text-slate-400 hover:text-orchia-turquoise">
                {language === 'ru' ? 'Вернуться ко входу' : 'Back to sign in'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAuth} className="space-y-4">
            <div>
              <Label className="text-xs text-slate-300">Email</Label>
              <div className="relative mt-1">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input type="email" required placeholder="collector@orchia.ai" value={email} onChange={e => setEmail(e.target.value)} className="liquid-input pl-10" />
              </div>
            </div>
            <div>
              <Label className="text-xs text-slate-300">Password</Label>
              <div className="relative mt-1">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input type="password" required placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} className="liquid-input pl-10" />
              </div>
            </div>
            {isSignUp && (
              <div>
                <Label className="text-xs text-slate-300">{t('auth.confirmPassword')}</Label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input type="password" required placeholder="••••••••" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="liquid-input pl-10" />
                </div>
              </div>
            )}
            {!isSignUp && (
              <div className="flex justify-end">
                <button type="button" onClick={() => { setIsForgot(true); }} className="text-xs text-orchia-turquoise hover:underline">
                  {t('auth.forgotPassword')}
                </button>
              </div>
            )}
            <Button type="submit" disabled={loading} className="w-full h-11 orchia-gradient-btn rounded-xl font-semibold flex items-center justify-center gap-2 mt-2 shadow-lg">
              {loading ? <Sparkles className="animate-spin w-4 h-4" /> : <>{isSignUp ? (language === 'ru' ? 'Зарегистрироваться' : 'Sign Up') : (language === 'ru' ? 'Войти' : 'Sign In')}<ArrowRight className="w-4 h-4" /></>}
            </Button>
          </form>
          )}
        </div>
      </div>
    </div>
  );
}
