import { useEffect, useRef, useState } from 'react';
import { ApiError, messageOf } from '../api';
import logo from '../omni-logo.svg';
import { useSession } from '../session';
import { Button, ErrorNote } from '../ui';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
const GOOGLE_SCRIPT = 'https://accounts.google.com/gsi/client';

let script: Promise<void> | null = null;

function loadGoogle(): Promise<void> {
  if (window.google) return Promise.resolve();
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = GOOGLE_SCRIPT;
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => {
      script = null; // let a retry fetch it again
      tag.remove();
      reject(new Error('blocked'));
    };
    document.head.append(tag);
  });
  return script;
}

export function SignIn() {
  const { signIn, reason } = useSession();
  const holder = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(reason === 'no_access');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (refused || !CLIENT_ID) return;
    let gone = false;
    loadGoogle().then(
      () => {
        if (gone || !holder.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          ux_mode: 'popup',
          callback: async ({ credential }) => {
            setBusy(true);
            setError(null);
            try {
              await signIn(credential);
            } catch (e) {
              if (e instanceof ApiError && e.code === 'no_access') setRefused(true);
              else setError(messageOf(e));
              setBusy(false);
            }
          },
        });
        holder.current.replaceChildren();
        window.google.accounts.id.renderButton(holder.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'signin_with',
          width: 280,
        });
      },
      () => !gone && setError('Google sign-in didn’t load. Check your connection or ad blocker.'),
    );
    return () => {
      gone = true;
    };
  }, [signIn, refused, attempt]);

  if (refused) {
    return (
      <main className="gate">
        <img src={logo} alt="Omni" width="128" height="44" />
        <div className="card">
          <h1>No access</h1>
          <p>
            This Google account can’t use the admin panel. If you post for a society, ask an Omni
            admin to add your email address.
          </p>
          <Button onClick={() => setRefused(false)}>Use another account</Button>
        </div>
      </main>
    );
  }

  return (
    <main className="gate">
      <img src={logo} alt="Omni" width="128" height="44" />
      <div className="card">
        <h1>Omni admin</h1>
        <p>
          {reason === 'expired'
            ? 'Your session ended. Sign in again to carry on.'
            : 'For Omni admins and society admins.'}
        </p>
        {CLIENT_ID ? (
          <div ref={holder} className="google" hidden={busy} />
        ) : (
          <ErrorNote>Google sign-in isn’t set up: VITE_GOOGLE_CLIENT_ID is empty.</ErrorNote>
        )}
        {busy && <p role="status">Signing in…</p>}
        {error && (
          <>
            <ErrorNote>{error}</ErrorNote>
            {!window.google && (
              <Button
                onClick={() => {
                  setError(null);
                  setAttempt((n) => n + 1);
                }}
              >
                Try again
              </Button>
            )}
          </>
        )}
      </div>
    </main>
  );
}
