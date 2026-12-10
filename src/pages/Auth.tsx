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
import { ArrowRight, Lock, Mail, ShieldCheck, Sparkles, Flower2, Sprout, Users } from 'lucide-react';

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
      <div className="absolute right-4 top-4 z-30 sm:right-7 sm:top-7">
        <LanguageSwitcher variant="compact" />
      </div>

      <div className="auth-layout relative z-10 mx-auto grid w-full max-w-6xl items-center gap-8 lg:grid-cols-[1.05fr_0.85fr] lg:gap-16">
        <section className="auth-intro hidden min-w-0 lg:block">
          <div className="mb-10">
            <OrchiaLogo size="xl" />
          </div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.28em] text-[var(--accent-warm)]">
            OrchiLife
          </p>
          <h1 className="max-w-xl text-5xl font-semibold leading-[1.08] tracking-tight text-[var(--text)] xl:text-6xl">
            {t('app.tagline')}
          </h1>
          <p className="mt-7 max-w-lg text-base leading-8 text-[var(--text-muted)]">
            {t('dash.body')}
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <div className="auth-feature"><Flower2 aria-hidden="true" /><span>{t('nav.collection')}</span></div>
            <div className="auth-feature"><Users aria-hidden="true" /><span>{t('nav.community')}</span></div>
            <div className="auth-feature"><Sprout aria-hidden="true" /><span>{t('nav.marketplace')}</span></div>
          </div>
        </section>

        <section className="auth-panel w-full min-w-0">
          <div className="mb-6 flex flex-col items-center text-center lg:hidden">
            <OrchiaLogo size="lg" />
            <p className="mt-3 max-w-xs text-sm leading-6 text-[var(--text-muted)]">
              {t('auth.subtitle')}
            </p>
          </div>

          <div className="orchia-auth-card liquid-glass overflow-hidden rounded-[1.75rem] border border-[var(--border-color)] shadow-2xl">
            <div className="auth-card-accent" />
            <div className="space-y-6 p-6 sm:p-9">
              <header className="space-y-2">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--primary-color)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
                  {isForgot ? t('auth.resetPassword') : isSignUp ? t('auth.signUp') : t('auth.signIn')}
                </h2>
                <p className="text-sm leading-6 text-[var(--text-muted)]">
                  {isForgot ? t('auth.emailRequired') : t('auth.subtitle')}
                </p>
              </header>

              {isForgot ? (
                <form onSubmit={handleForgot} className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="auth-email" className="text-sm text-[var(--text)]">{t('auth.email')}</Label>
                    <div className="auth-input-wrap">
                      <Mail aria-hidden="true" />
                      <Input id="auth-email" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} className="liquid-input" />
                    </div>
                  </div>
                  <Button type="submit" disabled={loading} className="orchia-gradient-btn h-12 w-full rounded-xl text-sm font-semibold shadow-lg">
                    {loading ? <Sparkles className="h-4 w-4 animate-spin" /> : <>{t('auth.sendResetLink')}<ArrowRight className="ml-2 h-4 w-4" /></>}
                  </Button>
                  <button type="button" onClick={() => setIsForgot(false)} className="auth-text-link w-full">
                    {t('auth.backToSignIn')}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAuth} className="space-y-5">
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
                      <Input id="auth-password" type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} required minLength={6} placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} className="liquid-input" />
                    </div>
                  </div>

                  {isSignUp && (
                    <div className="space-y-2">
                      <Label htmlFor="auth-confirm-password" className="text-sm text-[var(--text)]">{t('auth.confirmPassword')}</Label>
                      <div className="auth-input-wrap">
                        <Lock aria-hidden="true" />
                        <Input id="auth-confirm-password" type="password" autoComplete="new-password" required minLength={6} placeholder="••••••••" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="liquid-input" />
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

                  <Button type="submit" disabled={loading} className="orchia-gradient-btn h-12 w-full rounded-xl text-sm font-semibold shadow-lg">
                    {loading ? <Sparkles className="h-4 w-4 animate-spin" /> : <>{isSignUp ? t('auth.signUp') : t('auth.signIn')}<ArrowRight className="ml-2 h-4 w-4" /></>}
                  </Button>
                </form>
              )}

              {!isForgot && (
                <div className="auth-switch border-t border-[var(--border-color)] pt-5 text-center text-sm">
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
          <p className="mt-5 text-center text-[11px] text-[var(--text-muted)]">
            {t('auth.subtitle')}
          </p>
        </section>
      </div>
    </main>
  );
}
