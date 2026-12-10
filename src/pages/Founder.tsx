import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { founderService, FounderUserRow } from '@/services/founderService';
import { OrchiaLogo } from '@/components/OrchiaLogo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

import { showSuccess, showError, showLoading, dismissToast } from '@/utils/toast';
import {
  Sparkles,
  ShieldCheck,
  Crown,
  ChevronLeft,
  LogOut,
  Lock,
  Search,
  Users,
  Activity,
  Database,
  Sliders,
  RefreshCw,
} from 'lucide-react';

function planToLabel(plan: string | null): string {
  if (plan === 'pro') return 'PRO';
  if (plan === 'master_pro') return 'MASTER PRO';
  return 'FREE';
}

function isPremium(plan: string | null): boolean {
  return plan === 'pro' || plan === 'master_pro';
}

function StatusItem({ label, value, tone }: { label: string; value: string; tone: 'good' | 'warn' }) {
  const dot =
    tone === 'good'
      ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.7)]'
      : 'bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.7)]';
  return (
    <div className="liquid-glass rounded-2xl px-4 py-3 border border-orchia-purple/20">
      <div className="flex items-center gap-2 mb-1">
        <span className={`w-2 h-2 rounded-full ${dot}`} />
        <span className="text-[11px] uppercase tracking-wider text-slate-400">{label}</span>
      </div>
      <p className="text-sm font-semibold text-slate-100">{value}</p>
    </div>
  );
}

function SysRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-xs text-slate-400">{label}</span>
      <span className="text-sm font-medium text-slate-100 truncate">{value}</span>
    </div>
  );
}

// ============================================================================
// Founder Cabinet component
// ============================================================================

interface ConfirmState {
  kind: 'deactivate' | 'activate' | 'limit';
  user: FounderUserRow;
}

interface LimitDialogState {
  user: FounderUserRow;
  value: string;
}
export default function Founder() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const [page, setPage] = useState(1);
  const [perPage] = useState(20);
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<FounderUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [founderNameEmail, setFounderNameEmail] = useState('');

  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [limitDialog, setLimitDialog] = useState<LimitDialogState | null>(null);
  const [limitBusy, setLimitBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [system] = useState<{
    aiProvider: string;
    aiModel: string;
    geminiProxy: string;
    database: string;
    auth: string;
  }>({
    aiProvider: 'Google Gemini',
    aiModel: import.meta.env.VITE_GEMINI_MODEL || 'gemini-3.8-flash',
    geminiProxy: window.location.origin.includes('localhost') ? 'local' : 'production',
    database: 'Supabase · PostgreSQL',
    auth: 'Supabase Auth',
  });

  const loadUsers = useCallback(
    async (opts?: { page?: number; q?: string }) => {
      setLoadingUsers(true);
      try {
        const p = opts?.page ?? page;
        const q = opts?.q ?? search;
        const res = await founderService.listUsers({ page: p, perPage, search: q });
        setUsers(res.rows);
        setTotal(res.total);
        setPage(res.page);
      } catch (e) {
        console.error('[ORCHIA Founder] loadUsers error:', e);
        showError(t('founder.actionError'));
      } finally {
        setLoadingUsers(false);
      }
    },
    [page, search, perPage, t]
  );

  useEffect(() => {
    if (user) {
      setFounderNameEmail(user.user_metadata?.full_name || user.email || t('founder.name'));
    }
  }, [user, t]);

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadUsers({ page: 1, q: search });
  };

  const nextPage = () => {
    if (page * perPage < total) loadUsers({ page: page + 1, q: search });
  };
  const prevPage = () => {
    if (page > 1) loadUsers({ page: page - 1, q: search });
  };

  const runPlanToggle = async (u: FounderUserRow, next: string) => {
    setActionBusy(true);
    try {
      await founderService.setUserPlan(u.user_id, next);
      if (next === 'pro' || next === 'master_pro') {
        showSuccess(t('founder.premiumActivated'));
      } else {
        showSuccess(t('founder.premiumDeactivated'));
      }
      loadUsers();
    } catch (e) {
      console.error(e);
      showError(t('founder.actionError'));
    } finally {
      setActionBusy(false);
      setConfirm(null);
    }
  };

  const runLimitChange = async (userId: string, raw: string) => {
    setLimitBusy(true);
    try {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 1) {
        showError(t('founder.actionError'));
        setLimitDialog(null);
        return;
      }
      await founderService.setUserLimit(userId, parsed);
      showSuccess(t('founder.limitUpdated'));
      setLimitDialog(null);
      loadUsers();
    } catch (e) {
      console.error(e);
      showError(t('founder.actionError'));
    } finally {
      setLimitBusy(false);
    }
  };

  const changePassword = async () => {
    if (pwNew.length < 8) {
      showError(t('founder.passwordTooShort'));
      return;
    }
    if (pwNew !== pwConfirm) {
      showError(t('founder.passwordMismatch'));
      return;
    }
    setPwBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pwNew });
      if (error) throw error;
      showSuccess(t('founder.passwordChanged'));
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
    } catch (e) {
      console.error(e);
      showError(t('founder.passwordError'));
    } finally {
      setPwBusy(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/auth');
  };

  const remaining = (u: FounderUserRow) =>
    Math.max(0, (u.effective_limit ?? 0) - (u.current_usage ?? 0));

  return (

    <div className="min-h-screen orchia-botanical-space text-slate-100 overflow-x-hidden">
      {/* Ambient liquid glass background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[32rem] h-[32rem] rounded-full bg-orchia-purple/30 blur-[120px]" />
        <div className="absolute top-1/3 -right-40 w-[28rem] h-[28rem] rounded-full bg-orchia-turquoise/20 blur-[120px]" />
        <div className="absolute bottom-0 left-1/4 w-[24rem] h-[24rem] rounded-full bg-fuchsia-500/10 blur-[120px]" />
      </div>

      <div className="relative max-w-6xl mx-auto px-4 py-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-2 text-slate-300 hover:text-slate-100 transition-colors"
              aria-label={t('founder.backHome')}
            >
              <ChevronLeft className="w-5 h-5" />
              <OrchiaLogo className="h-8 w-auto" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-sm text-slate-400">{t('founder.title')}</span>
            <LanguageSwitcher />
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-slate-300 hover:text-slate-100"
            >
              <LogOut className="w-4 h-4 mr-2" />
              {t('founder.logout')}
            </Button>
          </div>
        </header>

        {/* Founder identity */}
        <section className="liquid-glass rounded-3xl p-6 md:p-8 mb-8 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orchia-purple/60 to-orchia-turquoise/40 flex items-center justify-center text-2xl">
              👩‍💼
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight">{t('founder.name')}</h1>
              <p className="text-sm text-orchia-turquoise">{t('founder.role')}</p>
            </div>
          </div>
          <div className="sm:ml-auto text-left sm:text-right">
            <p className="text-xs uppercase tracking-widest text-slate-500">{founderNameEmail}</p>
            <Badge className="mt-1 bg-orchia-purple/20 text-orchia-turquoise border border-orchia-turquoise/30">
              <Crown className="w-3 h-3 mr-1" /> Founder
            </Badge>
          </div>
        </section>

        <Tabs defaultValue="project" className="space-y-6">
          <TabsList className="liquid-glass w-full grid grid-cols-2 md:grid-cols-4 gap-1 p-1">
            <TabsTrigger value="project">{t('founder.section.project')}</TabsTrigger>
            <TabsTrigger value="users">{t('founder.section.users')}</TabsTrigger>
            <TabsTrigger value="security">{t('founder.section.security')}</TabsTrigger>
            <TabsTrigger value="system">{t('founder.section.system')}</TabsTrigger>
          </TabsList>

          {/* PROJECT */}
          <TabsContent value="project" className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatusItem label={t('founder.projectStatus')} value={t('founder.premiumYes')} tone="good" />
              <StatusItem label={t('founder.productionStatus')} value={system.geminiProxy === 'production' ? 'Live' : 'Dev'} tone="good" />
              <StatusItem label={t('founder.supabaseStatus')} value="Connected" tone="good" />
              <StatusItem label={t('founder.aiStatus')} value={system.aiProvider} tone="good" />
            </div>
            <Card className="liquid-glass border border-orchia-purple/20">
              <CardContent className="pt-6">
                <h3 className="text-sm font-semibold text-slate-200 mb-3">{t('founder.section.premium')}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">
                  {t('founder.subtitle')}
                </p>
              </CardContent>
            </Card>
          </TabsContent>


          {/* USERS */}
          <TabsContent value="users" className="space-y-4">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('founder.searchPlaceholder')}
                  className="pl-9 liquid-glass border-orchia-purple/20"
                />
              </div>
              <Button type="submit" className="bg-orchia-turquoise/90 hover:bg-orchia-turquoise text-[#0B0716]">
                <Search className="w-4 h-4 mr-2" /> {t('founder.searchLabel')}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => loadUsers({ page: 1, q: '' })}
                className="border-orchia-purple/30 text-slate-300"
              >
                <RefreshCw className="w-4 h-4" />
              </Button>
            </form>

            <div className="flex items-center justify-between text-sm text-slate-400 px-1">
              <span>{t('founder.totalUsers', { count: total })}</span>
              <span>{t('founder.page', { page })}</span>
            </div>

            <Card className="liquid-glass border border-orchia-purple/20">
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-orchia-purple/20 text-left text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3 font-medium">{t('founder.email')}</th>
                      <th className="px-4 py-3 font-medium">{t('founder.plan')}</th>
                      <th className="px-4 py-3 font-medium">{t('founder.usage')}</th>
                      <th className="px-4 py-3 font-medium">{t('founder.premium')}</th>
                      <th className="px-4 py-3 font-medium">{t('founder.created')}</th>
                      <th className="px-4 py-3 font-medium text-right">{t('founder.limit')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingUsers ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8">
                          <div className="flex items-center justify-center gap-2 text-slate-400">
                            <Sparkles className="w-4 h-4 text-orchia-turquoise animate-pulse" />
                            {t('founder.loadingUsers')}
                          </div>
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          {t('founder.noUsers')}
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.user_id} className="border-b border-orchia-purple/10 hover:bg-orchia-purple/5">
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-100 truncate max-w-[10rem]">{u.email}</div>
                            <div className="text-[10px] text-slate-500 font-mono truncate max-w-[10rem]">{u.user_id}</div>
                          </td>

                          <td className="px-4 py-3">
                            <Badge
                              className={
                                isPremium(u.plan)
                                  ? 'bg-orchia-turquoise/20 text-orchia-turquoise border border-orchia-turquoise/30'
                                  : 'bg-slate-500/20 text-slate-300 border border-slate-500/30'
                              }
                            >
                              {isPremium(u.plan) && <Crown className="w-3 h-3 mr-1" />}
                              {planToLabel(u.plan)}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="text-slate-200">{u.current_usage ?? 0}</span>
                            <span className="text-slate-500"> / </span>
                            <span className="text-slate-200">
                              {u.effective_limit === null || u.effective_limit === undefined ? t('founder.unlimited') : u.effective_limit}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant={u.is_premium ? 'default' : 'outline'}
                              className={
                                u.is_premium
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                  : 'text-slate-400 border-slate-600/40'
                              }
                            >
                              {u.is_premium ? t('founder.premiumActive') : t('founder.premiumInactive')}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                            {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-xs text-slate-400">↳ {remaining(u)}</span>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-orchia-purple/30 text-slate-300"
                                disabled={actionBusy}
                                onClick={() => setLimitDialog({ user: u, value: String(u.effective_limit ?? 15) })}
                              >
                                <Sliders className="w-3 h-3 mr-1" /> {t('founder.limit')}
                              </Button>
                              {u.is_premium ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-red-400/30 text-red-300 hover:bg-red-500/10"
                                  disabled={actionBusy}
                                  onClick={() => setConfirm({ kind: 'deactivate', user: u })}
                                >
                                  {t('founder.deactivate')}
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  className="bg-orchia-turquoise/90 hover:bg-orchia-turquoise text-[#0B0716]"
                                  disabled={actionBusy}
                                  onClick={() => setConfirm({ kind: 'activate', user: u })}
                                >
                                  <Sparkles className="w-3 h-3 mr-1" /> {t('founder.activate')}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                {t('founder.totalUsers', { count: total })} · {t('founder.perPage', { count: perPage })}
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" className="border-orchia-purple/30 text-slate-300" onClick={prevPage} disabled={page <= 1 || loadingUsers}>
                  ←
                </Button>
                <span className="text-sm text-slate-300">{page}</span>
                <Button size="sm" variant="outline" className="border-orchia-purple/30 text-slate-300" onClick={nextPage} disabled={page * perPage >= total || loadingUsers}>
                  →
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* SECURITY */}
          <TabsContent value="security" className="space-y-4">
            <Card className="liquid-glass border border-orchia-purple/20">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-orchia-turquoise" />
                  <h3 className="text-base font-semibold text-slate-100">{t('founder.security.title')}</h3>
                </div>
                <Separator className="bg-orchia-purple/20" />
                <div className="space-y-3 max-w-md">
                  <Label htmlFor="pw-current">{t('founder.security.currentPassword')}</Label>
                  <Input
                    id="pw-current"
                    type="password"
                    value={pwCurrent}
                    onChange={(e) => setPwCurrent(e.target.value)}
                    className="bg-white/5 border-orchia-purple/20"
                  />
                  <Label htmlFor="pw-new">{t('founder.security.newPassword')}</Label>
                  <Input
                    id="pw-new"
                    type="password"
                    value={pwNew}
                    onChange={(e) => setPwNew(e.target.value)}
                    className="bg-white/5 border-orchia-purple/20"
                  />
                  <Label htmlFor="pw-confirm">{t('founder.security.confirmPassword')}</Label>
                  <Input
                    id="pw-confirm"
                    type="password"
                    value={pwConfirm}
                    onChange={(e) => setPwConfirm(e.target.value)}
                    className="bg-white/5 border-orchia-purple/20"
                  />
                  <Button
                    onClick={changePassword}
                    disabled={pwBusy || !pwCurrent || !pwNew || !pwConfirm}
                    className="mt-2 bg-orchia-turquoise/90 hover:bg-orchia-turquoise text-[#0B0716]"
                  >
                    <Lock className="w-4 h-4 mr-2" />
                    {pwBusy ? t('founder.security.saving') : t('founder.security.changePassword')}
                  </Button>
                  <p className="text-[11px] text-slate-500">{t('founder.security.passwordHint')}</p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* SYSTEM */}
          <TabsContent value="system" className="space-y-4">
            <Card className="liquid-glass border border-orchia-purple/20">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-4">
                  <Activity className="w-5 h-5 text-orchia-turquoise" />
                  <h3 className="text-base font-semibold text-slate-100">{t('founder.section.system')}</h3>
                </div>
                <Separator className="bg-orchia-purple/20 mb-2" />
                <SysRow label={t('founder.system.aiProvider')} value={system.aiProvider} />
                <SysRow label={t('founder.system.aiModel')} value={system.aiModel} />
                <SysRow label={t('founder.system.geminiProxy')} value={system.geminiProxy} />
                <SysRow label={t('founder.system.database')} value={system.database} />
                <SysRow label={t('founder.system.auth')} value={system.auth} />
              </CardContent>
            </Card>
            <Card className="liquid-glass border border-orchia-purple/20">
              <CardContent className="pt-6">
                <div className="flex items-center gap-2 mb-2">
                  <Users className="w-5 h-5 text-orchia-turquoise" />
                  <span className="text-sm font-semibold text-slate-100">{t('founder.totalUsers', { count: total })}</span>
                </div>
                <p className="text-sm text-slate-400">{t('founder.subtitle')}</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Confirmation dialog */}
        <AlertDialog
          open={confirm !== null}
          onOpenChange={(o) => {
            if (!o) setConfirm(null);
          }}
        >
          <AlertDialogContent className="bg-[#151026] border border-orchia-purple/40 text-slate-100">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {confirm?.kind === 'deactivate'
                  ? t('founder.confirmDeactivateTitle')
                  : confirm?.kind === 'activate'
                  ? t('founder.confirmActivateTitle')
                  : t('founder.confirmLimitTitle')}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-slate-400">
                {confirm?.kind === 'deactivate'
                  ? t('founder.confirmDeactivateBody', {
                      email: confirm?.user?.email ?? '',
                      plan: confirm?.user?.plan ? planToLabel(confirm.user.plan) : 'FREE',
                    })
                  : confirm?.kind === 'activate'
                  ? t('founder.confirmActivateBody', { email: confirm?.user?.email ?? '' })
                  : t('founder.confirmLimitBody')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-orchia-purple/30 text-slate-300 bg-transparent">
                {t('founder.cancel')}
              </AlertDialogCancel>
              <AlertDialogAction
                className="bg-orchia-turquoise/90 hover:bg-orchia-turquoise text-[#0B0716]"
                disabled={actionBusy}
                onClick={() => {
                  if (!confirm) return;
                  if (confirm.kind === 'limit') {
                    setLimitDialog({ user: confirm.user, value: String(confirm.user.effective_limit ?? 15) });
                    setConfirm(null);
                  } else {
                    const next = confirm.kind === 'activate' ? 'pro' : 'free';
                    runPlanToggle(confirm.user, next);
                  }
                }}
              >
                {t('founder.confirm')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Limit dialog */}
        <Dialog
          open={limitDialog !== null}
          onOpenChange={(o) => {
            if (!o) setLimitDialog(null);
          }}
        >
          <DialogContent className="bg-[#151026] border border-orchia-purple/40 text-slate-100">
            <DialogHeader>
              <DialogTitle>{t('founder.limitTitle')}</DialogTitle>
              <DialogDescription className="text-slate-400">
                {limitDialog?.user?.email ?? ''} · {t('founder.limitDescription')}
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-5 gap-2">
              {[5, 15, 30, 50, 100].map((n) => (
                <Button
                  key={n}
                  size="sm"
                  variant={limitDialog?.value === String(n) ? 'default' : 'outline'}
                  className={
                    limitDialog?.value === String(n)
                      ? 'bg-orchia-turquoise text-[#0B0716]'
                      : 'border-orchia-purple/30 text-slate-300'
                  }
                  onClick={() => setLimitDialog((prev) => (prev ? { ...prev, value: String(n) } : prev))}
                >
                  {n}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                max={1000}
                value={limitDialog?.value ?? ''}
                onChange={(e) =>
                  setLimitDialog((prev) => (prev ? { ...prev, value: e.target.value } : prev))
                }
                className="bg-white/5 border-orchia-purple/20"
              />
              <span className="text-xs text-slate-500">{t('founder.unlimitedHint')}</span>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                className="border-orchia-purple/30 text-slate-300"
                onClick={() => setLimitDialog(null)}
                disabled={limitBusy}
              >
                {t('founder.cancel')}
              </Button>
              <Button
                className="bg-orchia-turquoise/90 hover:bg-orchia-turquoise text-[#0B0716]"
                disabled={limitBusy || !limitDialog}
                onClick={() => limitDialog && runLimitChange(limitDialog.user.user_id, limitDialog.value)}
              >
                {limitBusy ? t('founder.saving') : t('founder.save')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Signature */}
        <footer className="mt-10 pt-6 border-t border-orchia-purple/20 text-center">
          <p className="text-[11px] uppercase tracking-widest text-slate-500">
            ORCHIA AI · {t('signature.foundedBy')}
          </p>
        </footer>
      </div>
    </div>
  );
}

