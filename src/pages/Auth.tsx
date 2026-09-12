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
import { Sparkles, Lock, Mail, ArrowRight, ShieldCheck, AtSign, Leaf, Flower2 } from 'lucide-react';

export default function AuthPage() {
  const { language, t } = useTranslation();
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [loginMode, setLoginMode] = useState<'email' | 'nickname'>('email');
  const [nickname, setNickname] = useState('');

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginMode === 'nickname' && !isSignUp) {
      return showError(t('auth.nicknameUnavailable'));
    }
    if (!email || !password) {
      return showError(t('auth.fillFields'));
    }
    if (isSignUp && password !== confirmPassword) {
      return showError(t('auth.confirmPasswordMismatch'));
    }
    setLoading(true);
    const toastId = showLoading(isSignUp ? t('auth.signUp') : t('auth.signIn'));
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
          showSuccess(t('auth.registrationSuccess'));
          navigate('/');
        } else {
          showSuccess(t('auth.checkEmail'));
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        dismissToast(toastId);
        if (error) throw error;
        showSuccess(t('auth.signedIn'));
        navigate('/');
      }
    } catch (err: unknown) {
      dismissToast(toastId);
      showError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      return showError(t('auth.emailRequired'));
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw error;
      showSuccess(t('auth.resetSent'));
      setIsForgot(false);
    } catch (err: unknown) {
      showError(err instanceof Error ? err.message : t('auth.resetError'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="orchia-auth-page min-h-screen text-slate-100 flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      <div className="orchia-auth-orbit orbit-one" /><div className="orchia-auth-orbit orbit-two" />
      <div className="orchia-auth-leaf leaf-one"><Leaf /></div><div className="orchia-auth-leaf leaf-two"><Flower2 /></div>
      <div className="absolute top-6 right-6 z-20"><LanguageSwitcher variant="compact" /></div>
      <div className="w-full max-w-6xl z-10 grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-20 items-center">
        <div className="hidden lg:block auth-reveal">
          <p className="text-[11px] uppercase tracking-[0.35em] text-[#c6a87b] mb-5">Living Herbarium · Social Network</p>
          <h1 className="font-serif text-6xl xl:text-7xl leading-[0.95] text-[#f0eadf] max-w-xl">Ваш мир<br /><em className="text-[#c99bb9]">орхидей</em><br />начинается здесь.</h1>
          <p className="mt-7 max-w-md text-[#b6c3b5] leading-relaxed">Коллекционируйте, выращивайте и общайтесь с людьми, которые понимают язык цветения.</p>
          <div className="mt-10 flex items-center gap-4 text-xs text-[#8fa08e]"><span className="h-px w-12 bg-[#b38cab]" /> Умный мир ваших орхидей</div>
        </div>
        <div className="space-y-6 auth-reveal auth-reveal-delay">
        <div className="text-center space-y-2 flex flex-col items-center lg:hidden">
          <OrchiaLogo size="lg" />
          <p className="text-xs text-slate-400">
            {t('auth.subtitle')}
          </p>
        </div>
        <div className="orchia-auth-card liquid-glass p-6 sm:p-8 rounded-[2rem] border border-[#b38cab]/25 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <h2 className="text-lg font-bold flex items-center gap-2 text-white">
              <ShieldCheck className="w-5 h-5 text-orchia-turquoise" />
              {isForgot
                ? t('auth.resetPassword')
                : isSignUp ? t('auth.signUp') : t('auth.signIn')}
            </h2>
            {!isForgot && (
              <button onClick={() => { setIsSignUp(!isSignUp); setPassword(''); setConfirmPassword(''); }} className="text-xs text-orchia-turquoise hover:underline">
                {isSignUp ? t('auth.signIn') : t('auth.signUp')}
              </button>
            )}
          </div>
          {isForgot ? (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <Label className="text-xs text-slate-300">{t('auth.email')}</Label>
                <div className="relative mt-1">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <Input type="email" required placeholder="collector@orchia.ai" value={email} onChange={e => setEmail(e.target.value)} className="liquid-input pl-10" />
                </div>
              </div>
              <Button type="submit" disabled={loading} className="w-full h-11 orchia-gradient-btn rounded-xl font-semibold flex items-center justify-center gap-2 mt-2 shadow-lg">
                {loading ? <Sparkles className="animate-spin w-4 h-4" /> : t('auth.sendResetLink')}
              </Button>
              <button type="button" onClick={() => { setIsForgot(false); }} className="w-full text-center text-xs text-slate-400 hover:text-orchia-turquoise">
                {t('auth.backToSignIn')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAuth} className="space-y-4">
            {!isSignUp && <div className="flex p-1 rounded-xl bg-black/20 border border-white/10 gap-1">
              <button type="button" onClick={() => setLoginMode('email')} className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${loginMode === 'email' ? 'bg-[#b38cab]/20 text-[#f0eadf]' : 'text-slate-500'}`}><Mail className="inline w-3.5 h-3.5 mr-2" />{t('auth.emailLogin')}</button>
              <button type="button" onClick={() => setLoginMode('nickname')} className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${loginMode === 'nickname' ? 'bg-[#b38cab]/20 text-[#f0eadf]' : 'text-slate-500'}`}><AtSign className="inline w-3.5 h-3.5 mr-2" />{t('auth.nicknameLogin')}</button>
            </div>}
            <div>
              <Label className="text-xs text-slate-300">{loginMode === 'nickname' && !isSignUp ? t('auth.nickname') : t('auth.email')}</Label>
              <div className="relative mt-1">
                {loginMode === 'nickname' && !isSignUp ? <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /> : <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />}
                <Input type={loginMode === 'nickname' && !isSignUp ? 'text' : 'email'} required placeholder={loginMode === 'nickname' && !isSignUp ? '@your_nickname' : 'collector@orchia.ai'} value={loginMode === 'nickname' && !isSignUp ? nickname : email} onChange={e => loginMode === 'nickname' && !isSignUp ? setNickname(e.target.value) : setEmail(e.target.value)} className="liquid-input pl-10" />
              </div>
              {loginMode === 'nickname' && !isSignUp && <p className="mt-2 text-[11px] text-[#c6a87b]">{t('auth.nicknameUnavailable')}</p>}
            </div>
            <div>
              <Label className="text-xs text-slate-300">{t('auth.password')}</Label>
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
              {loading ? <Sparkles className="animate-spin w-4 h-4" /> : <>{isSignUp ? t('auth.signUp') : t('auth.signIn')}<ArrowRight className="w-4 h-4" /></>}
            </Button>
          </form>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}
