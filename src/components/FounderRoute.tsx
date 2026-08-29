import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { founderService } from '@/services/founderService';
import { Sparkles } from 'lucide-react';

/**
 * FounderRoute — client route guard for /founder.
 *
 * Layers:
 *   1. Not authenticated             -> redirect /auth
 *   2. Authenticated, founder check  -> re-checks SERVER-SIDE via
 *      admin_founder_status() RPC (never trusts client state/localStorage).
 *   3. Not a founder                 -> 403 Access Denied
 *   4. Is a founder                  -> render children
 *
 * NOTE: this guard is UX-only. Every administrative RPC also enforces founder
 * authorization server-side, so the cabinet is safe even if this route guard
 * were bypassed.
 */
export const FounderRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading, session } = useAuth();
  const [founder, setFounder] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    if (user && session) {
      founderService
        .isFounder()
        .then((isF) => {
          if (active) setFounder(isF);
        })
        .catch(() => {
          if (active) setFounder(false);
        });
    } else {
      setFounder(false);
    }
    return () => {
      active = false;
    };
  }, [user, session]);

  if (loading || (user && founder === null)) {
    return (
      <div className="min-h-screen bg-[#0B0716] flex flex-col items-center justify-center text-slate-100">
        <div className="relative flex flex-col items-center gap-4">
          <Sparkles className="w-10 h-10 text-orchia-turquoise animate-spin" />
          <span className="text-sm font-semibold tracking-wider text-slate-400">ORCHIA AI...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (founder !== true) {
    // Authenticated but not a founder -> Access Denied.
    return (
      <div className="min-h-screen bg-[#0B0716] flex items-center justify-center px-6 text-center">
        <div className="liquid-glass rounded-3xl p-10 max-w-md w-full">
          <p className="text-6xl mb-4">🔐</p>
          <h1 className="text-2xl font-bold text-slate-100 mb-2">403</h1>
          <p className="text-slate-400">Access Denied — Founder only</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
