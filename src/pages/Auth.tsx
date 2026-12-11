import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import { ArrowRight, Lock, Mail, ShieldCheck, Sparkles, Flower2, ShoppingBag, Users } from 'lucide-react';

export default function AuthPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgot, setIsForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return showError(t('auth.fillFields'));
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
          options: { emailRedirectTo: 'https://orchia-ai.vercel.app' },
        });
        dismissToast(toastId);
        if (error) throw error;
        if (data.session) {
          showSuccess(t('auth.registrationSuccess'));
          navigate('/app');
        } else {
          showSuccess(t('auth.checkEmail'));
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        dismissToast(toastId);
        if (error) throw error;
        showSuccess(t('auth.signedIn'));
        navigate('/app');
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
    if (!email) return showError(t('auth.emailRequired'));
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
    <main className="orchia-auth-page relative flex min-h-screen min-h-[100dvh] items-center justify-center overflow-hidden px-4 py-8 text-[var(--text)] sm:px-8">
      <div className="auth-layout relative z-10 mx-auto flex w-full max-w-md flex-col items-center gap-6">
        <header className="auth-brand flex w-full flex-col items-center text-center">
          <OrchiaLogo size="lg" />
          <div className="auth-language-switch mt-3">
            <LanguageSwitcher variant="compact" />
          </div>
        </header>

        <section className="auth-panel w-full min-w-0">
          <div className="orchia-auth-card liquid-glass overflow-hidden rounded-[1.5rem] border border-[var(--border-color)] shadow-2xl">
            <div className="auth-card-accent" />
            <div className="space-y-5 p-5 sm:p-7">
              <header className="space-y-1.5">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--primary-color)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
                  {isForgot ? t('auth.resetPassword') : isSignUp ? t('auth.signUp') : t('auth.signIn')}
                </h1>
                <p className="text-sm leading-5 text-[var(--text-muted)]">
                  {isForgot ? t('auth.emailRequired') : t('auth.subtitle')}
                </p>
              </header>

              {isForgot ? (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="auth-email" className="text-sm text-[var(--text)]">{t('auth.email')}</Label>
                    <div className="auth-input-wrap">
                      <Mail aria-hidden="true" />
                      <Input id="auth-email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} className="liquid-input" />
                    </div>
                  </div>
                  <Button type="submit" disabled={loading} className="orchia-gradient-btn h-12 w-full rounded-xl text-sm font-semibold">
                    {loading ? <Sparkles className="h-4 w-4 animate-spin" /> : <>{t('auth.sendResetLink')}<ArrowRight className="ml-2 h-4 w-4" /></>}
                  </Button>
                  <button type="button" onClick={() => setIsForgot(false)} className="auth-text-link w-full">
                    {t('auth.backToSignIn')}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAuth} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="auth-email" className="text-sm text-[var(--text)]">{t('auth.email')}</Label>
                    <div className="auth-input-wrap">
                      <Mail aria-hidden="true" />
                      <Input id="auth-email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} className="liquid-input" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="auth-password" className="text-sm text-[var(--text)]">{t('auth.password')}</Label>
                    <div className="auth-input-wrap">
                      <Lock aria-hidden="true" />
                      <Input id="auth-password" type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} required placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} className="liquid-input" />
                    </div>
                  </div>

                  {isSignUp && (
                    <div className="space-y-2">
                      <Label htmlFor="auth-confirm-password" className="text-sm text-[var(--text)]">{t('auth.confirmPassword')}</Label>
                      <div className="auth-input-wrap">
                        <Lock aria-hidden="true" />
                        <Input id="auth-confirm-password" type="password" autoComplete="new-password" required placeholder="••••••••" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="liquid-input" />
                      </div>
                    </div>
                  )}

                  {!isSignUp && (
                    <div className="flex justify-end">
                      <button type="button" onClick={() => setIsForgot(true)} className="auth-text-link">
                        {t('auth.forgotPassword')}
                      </button>
                    </div>
                  )}

                  <Button type="submit" disabled={loading} className="orchia-gradient-btn h-12 w-full rounded-xl text-sm font-semibold">
                    {loading ? <Sparkles className="h-4 w-4 animate-spin" /> : <>{isSignUp ? t('auth.signUp') : t('auth.signIn')}<ArrowRight className="ml-2 h-4 w-4" /></>}
                  </Button>
                </form>
              )}

              {!isForgot && (
                <div className="auth-switch border-t border-[var(--border-color)] pt-4 text-center text-sm">
                  <span className="text-[var(--text-muted)]">
                    {isSignUp ? t('auth.signIn') : t('auth.signUp')}
                  </span>
                  <button
                    type="button"
                    onClick={() => { setIsSignUp(!isSignUp); setPassword(''); setConfirmPassword(''); }}
                    className="ml-2 font-semibold text-[var(--accent-warm)] transition-colors hover:underline"
                  >
                    {isSignUp ? t('auth.backToSignIn') : t('auth.signUp')}
                  </button>
                </div>
              )}

              <div className="text-center">
                <Link to="/admin" className="text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text)]">
                  {t('nav.admin') || 'Админ'}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
