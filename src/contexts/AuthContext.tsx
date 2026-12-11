import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    // 1. Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    }).catch((err) => {
      console.error('[ORCHIA Auth] Error getting session:', err);
      setLoading(false);
    });

    // 2. Subscribe to auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    // 3. Cleanup subscription on unmount
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Record only the authenticated user's last activity. The database RPC updates
  // the caller's own profile and exposes aggregate counts only to public visitors.
  useEffect(() => {
    if (!user) return;
    let active = true;
    const ping = async () => {
      try {
        const { error } = await supabase.rpc('ping_user_presence');
        if (error && active) console.debug('[OrchiLife] Presence ping unavailable:', error.message);
      } catch (error) {
        if (active) console.debug('[OrchiLife] Presence ping failed:', error);
      }
    };
    void ping();
    const interval = window.setInterval(() => void ping(), 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [user?.id]);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('[ORCHIA Auth] Error signing out:', err);
    } finally {
      setSession(null);
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
