import { useEffect, useRef, useState } from 'react';
import { Button, ErrorNote } from './ui';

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

/** Google's own button. `onToken` gets proof of who pressed it. */
export function GoogleButton({
  onToken,
  email,
  hidden,
}: {
  onToken: (idToken: string) => void;
  /** Who it should be, to save them picking the account. */
  email?: string;
  hidden?: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const latest = useRef(onToken);
  latest.current = onToken;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let gone = false;
    loadGoogle().then(
      () => {
        if (gone || !holder.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          ux_mode: 'popup',
          login_hint: email,
          callback: ({ credential }) => {
            if (!gone) latest.current(credential);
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
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [email, attempt]);

  if (!CLIENT_ID) {
    return <ErrorNote>Google sign-in isn’t set up: VITE_GOOGLE_CLIENT_ID is empty.</ErrorNote>;
  }
  if (failed) {
    return (
      <>
        <ErrorNote>Google sign-in didn’t load. Check your connection or ad blocker.</ErrorNote>
        <Button
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </Button>
      </>
    );
  }
  return <div ref={holder} className="google" hidden={hidden} />;
}
