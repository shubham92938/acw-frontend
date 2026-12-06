import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, onSessionExpired } from '@erp/lib/api';

const AuthContext = createContext(null);

export function hasPerm(user, perm) {
  if (!user) return false;
  const p = user.permissions || [];
  if (p.includes('*')) return true;
  return p.includes(perm);
}

export function AuthProvider({ children }) {
  const qc = useQueryClient();
  const [expired, setExpired] = useState(false);
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api('/auth/me'),
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => onSessionExpired(() => {
    if (qc.getQueryData(['me'])) setExpired(true);
  }), [qc]);

  /**
   * After a successful sign-in: drop every other user's cached data, then write the new
   * session into the existing ['me'] query so the mounted observer (and the route guards)
   * see it immediately. (Clearing the whole cache would orphan that observer.)
   */
  const startSession = useCallback(async () => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    qc.setQueryData(['me'], await api('/auth/me'));
    setExpired(false);
  }, [qc]);

  const login = useCallback(async (email, password) => {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    await startSession();
    return data;
  }, [startSession]);

  const loginWithGoogle = useCallback(async (credential) => {
    await api('/auth/google', { method: 'POST', body: { credential } });
    await startSession();
  }, [startSession]);

  const logout = useCallback(async () => {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* session may already be gone */ }
    qc.setQueryData(['me'], null);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
    setExpired(false);
  }, [qc]);

  const value = useMemo(() => {
    const user = me.data?.user || null;
    return {
      user,
      company: me.data?.company,
      isLoading: me.isPending,
      isAuthenticated: Boolean(user),
      expired,
      can: (...perms) => perms.some((p) => hasPerm(user, p)),
      login, loginWithGoogle, logout,
      refresh: () => me.refetch(),
      clearExpired: () => { setExpired(false); qc.setQueryData(['me'], null); },
    };
  }, [me.data, me.isPending, expired, login, loginWithGoogle, logout, me, qc]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** Renders children only if the user has any of the given permissions. */
export function Can({ perm, children, fallback = null }) {
  const { can } = useAuth();
  const perms = Array.isArray(perm) ? perm : [perm];
  return can(...perms) ? children : fallback;
}
