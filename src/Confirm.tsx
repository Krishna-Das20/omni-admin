import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ApiError, messageOf } from './api';
import { GoogleButton } from './GoogleButton';
import { useMe, useSession } from './session';
import { Button, ErrorNote } from './ui';

/** A question that has to be answered before anything happens. `confirm` may
 * take a while: the button stays disabled until it settles, and a failure is
 * shown here with the dialog still open. When the server wants proof that it's
 * still the same person, that is asked for here too, and then it carries on. */
export function Confirm({
  title,
  action,
  look = 'main',
  confirm,
  close,
  children,
  disabled,
}: {
  title: string;
  action: string;
  look?: 'main' | 'danger';
  confirm: () => Promise<void>;
  close: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  const me = useMe();
  const { confirmIdentity } = useSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [proving, setProving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    return () => node?.close();
  }, []);

  async function run(idToken?: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (idToken) {
        await confirmIdentity(idToken);
        setProving(false);
      }
      await confirm();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'confirm_identity') setProving(true);
      else setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
      {proving && (
        <div className="proof" role="group" aria-label="Confirm it’s you">
          <p>It’s been a while since you signed in. Confirm it’s you and this goes ahead.</p>
          <GoogleButton email={me.email} onToken={(idToken) => void run(idToken)} hidden={busy} />
          {busy && <p role="status">Checking…</p>}
        </div>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="actions">
        <Button onClick={close} disabled={busy} autoFocus>
          Go back
        </Button>
        {!proving && (
          <Button look={look} busy={busy} disabled={disabled} onClick={() => void run()}>
            {action}
          </Button>
        )}
      </div>
    </dialog>
  );
}
