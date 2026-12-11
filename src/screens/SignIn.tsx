import { useState } from 'react';
import { ApiError, messageOf } from '../api';
import { GoogleButton } from '../GoogleButton';
import logo from '../omni-logo.svg';
import { useSession } from '../session';
import { Button, ErrorNote } from '../ui';

export function SignIn() {
  const { signIn, reason } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(reason === 'no_access');
  const [busy, setBusy] = useState(false);

  async function enter(idToken: string) {
    setBusy(true);
    setError(null);
    try {
      await signIn(idToken);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'no_access') setRefused(true);
      else setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <img src={logo} alt="Omni" width="128" height="44" />
      {refused ? (
        <div className="card">
          <h1>No access</h1>
          <p>
            This Google account can’t use the admin panel. If you post for a society, ask an Omni
            admin to add your email address.
          </p>
          <Button onClick={() => setRefused(false)}>Use another account</Button>
        </div>
      ) : (
        <div className="card">
          <h1>Omni admin</h1>
          <p>
            {reason === 'expired'
              ? 'Your session ended. Sign in again to carry on.'
              : 'For Omni admins and society admins.'}
          </p>
          <GoogleButton onToken={enter} hidden={busy} />
          {busy && <p role="status">Signing in…</p>}
          {error && <ErrorNote>{error}</ErrorNote>}
        </div>
      )}
    </main>
  );
}
