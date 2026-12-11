import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, setToken as setApiToken, whenSignedOut, type Me, type Session } from './api';

/** Kept for this browser tab only, so closing it signs out. */
const KEY = 'omni-admin.session';

export type SignedOutReason = 'expired' | 'no_access' | null;

type State = {
  me: Me | null;
  /** Why the sign-in screen is showing, when there is something to say. */
  reason: SignedOutReason;
  signIn: (idToken: string) => Promise<void>;
  /** Proves it's still the same person, for what the server asks that of. */
  confirmIdentity: (idToken: string) => Promise<void>;
  signOut: () => void;
  /** Re-reads the role and the pushes left today. */
  refreshMe: () => Promise<void>;
};

const Context = createContext<State | null>(null);

function saved(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Session | null;
    return session && new Date(session.expires_at) > new Date() ? session : null;
  } catch {
    return null;
  }
}

function save(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: the session lasts until the page is reloaded.
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => {
    const found = saved();
    setApiToken(found?.token ?? null);
    return found;
  });
  const [reason, setReason] = useState<SignedOutReason>(null);

  const forget = useCallback((why: SignedOutReason) => {
    setApiToken(null);
    save(null);
    setSession(null);
    setReason(why);
    window.google?.accounts.id.disableAutoSelect();
  }, []);

  const signOut = useCallback(() => {
    // Ends it on the server too. Offline, it ends there by itself.
    api('/admin/session', { method: 'DELETE' }).catch(() => {});
    forget(null);
  }, [forget]);

  const enter = useCallback(async (path: string, idToken: string) => {
    const next = await api<Session>(path, { method: 'POST', body: { id_token: idToken } });
    setApiToken(next.token);
    save(next);
    setReason(null);
    setSession(next);
  }, []);

  const signIn = useCallback((idToken: string) => enter('/admin/session', idToken), [enter]);
  const confirmIdentity = useCallback(
    (idToken: string) => enter('/admin/session/confirm', idToken),
    [enter],
  );

  const refreshMe = useCallback(async () => {
    const me = await api<Me>('/admin/me');
    setSession((current) => {
      if (!current) return current;
      const next = { ...current, me };
      save(next);
      return next;
    });
  }, []);

  useEffect(() => whenSignedOut(forget), [forget]);

  // A reloaded tab shows what it remembers, then checks it.
  useEffect(() => {
    if (saved()) refreshMe().catch(() => {});
  }, [refreshMe]);

  const value = useMemo(
    () => ({ me: session?.me ?? null, reason, signIn, confirmIdentity, signOut, refreshMe }),
    [session, reason, signIn, confirmIdentity, signOut, refreshMe],
  );
  return <Context value={value}>{children}</Context>;
}

export function useSession(): State {
  const state = useContext(Context);
  if (!state) throw new Error('useSession outside SessionProvider');
  return state;
}

/** The signed-in person. Only for screens behind the sign-in. */
export function useMe(): Me {
  const { me } = useSession();
  if (!me) throw new Error('not signed in');
  return me;
}
