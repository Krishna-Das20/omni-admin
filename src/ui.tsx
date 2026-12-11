import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { messageOf } from './api';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `main` is the pink one: at most one on a screen. */
  look?: 'main' | 'plain' | 'danger' | 'quiet';
  busy?: boolean;
};

export function Button({ look = 'plain', busy, children, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`button button-${look} ${rest.className ?? ''}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      {children}
    </button>
  );
}

/** A labelled control. `children` gets the ids that tie the parts together. */
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (props: {
    id: string;
    'aria-describedby'?: string;
    'aria-invalid'?: true;
  }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        ...(note ? { 'aria-describedby': `${id}-note` } : {}),
        ...(error ? { 'aria-invalid': true as const } : {}),
      })}
      {note && (
        <p id={`${id}-note`} className={error ? 'note note-error' : 'note'}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Check({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <strong>{label}</strong>
        {hint && <span className="note">{hint}</span>}
      </span>
    </label>
  );
}

/** One choice out of a few, as a row of joined buttons. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (next: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {options.map(([key, text]) => (
          <label key={key}>
            <input
              type="radio"
              name={name}
              checked={value === key}
              onChange={() => onChange(key)}
            />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Several choices at once, as chips. */
export function Chips<T extends string | number>({
  label,
  hint,
  options,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  options: [T, string][];
  value: T[];
  onChange: (next: T[]) => void;
}) {
  return (
    <fieldset className="chips">
      <legend>{label}</legend>
      {hint && <p className="note">{hint}</p>}
      <div>
        {options.map(([key, text]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={value.includes(key)}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, key] : value.filter((v) => v !== key))
              }
            />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="error-note" role="alert">
      {children}
    </p>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <p className="on-shell" role="status">
      Loading {what}…
    </p>
  );
}

export function LoadFailed({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="card empty" role="alert">
      <p>{message}</p>
      <Button onClick={retry}>Try again</Button>
    </div>
  );
}

/** A question that has to be answered before anything happens. `confirm` may
 * take a while: the button stays disabled until it settles, and a failure is
 * shown here with the dialog still open. */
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
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    return () => node?.close();
  }, []);

  async function run() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await confirm();
    } catch (e) {
      setError(messageOf(e));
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
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="actions">
        <Button onClick={close} disabled={busy} autoFocus>
          Go back
        </Button>
        <Button look={look} busy={busy} disabled={disabled} onClick={run}>
          {action}
        </Button>
      </div>
    </dialog>
  );
}

const ToastContext = createContext<(text: string) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null);
  const show = useCallback((text: string) => setToast({ text, key: Date.now() }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div className="toast-area" role="status" aria-live="polite">
        {toast && (
          <p key={toast.key} className="toast">
            {toast.text}
          </p>
        )}
      </div>
    </ToastContext>
  );
}

export const useToast = () => useContext(ToastContext);
