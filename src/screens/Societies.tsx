import { useState } from 'react';
import { api, messageOf, type AdminSociety, type Role } from '../api';
import { Confirm } from '../Confirm';
import { count } from '../audience';
import { Button, ErrorNote, Field, Loading, LoadFailed, useToast } from '../ui';
import { useLoad } from '../useLoad';

type Data = { societies: AdminSociety[]; roles: Role[] };

export function Societies() {
  const { data, error, reload } = useLoad<Data>(async (signal) => {
    const [societies, roles] = await Promise.all([
      api<{ items: AdminSociety[] }>('/admin/societies', { signal }),
      api<{ items: Role[] }>('/admin/roles', { signal }),
    ]);
    return { societies: societies.items, roles: roles.items };
  }, 'societies');
  const [adding, setAdding] = useState(false);
  const toast = useToast();

  if (!data) {
    return error ? <LoadFailed message={error} retry={reload} /> : <Loading what="societies" />;
  }
  const active = data.roles.filter((r) => r.active);
  const omni = active.filter((r) => r.role === 'admin');

  return (
    <>
      <div className="head">
        <h1>Societies</h1>
        {!adding && (
          <Button look="main" onClick={() => setAdding(true)}>
            Add society
          </Button>
        )}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {adding && (
        <AddSociety
          categories={[...new Set(data.societies.flatMap((s) => s.category ?? []))].sort()}
          close={() => setAdding(false)}
          done={(name) => {
            setAdding(false);
            toast(`${name} added`);
            reload();
          }}
        />
      )}
      {data.societies.length === 0 && !adding && (
        <div className="card empty">
          <p>No societies yet. Add one, then give its admin access by email.</p>
        </div>
      )}
      {data.societies.length > 0 && (
        <ul className="card rows">
          {data.societies.map((society) => (
            <SocietyRow
              key={society.id}
              society={society}
              admins={active.filter((r) => r.society?.id === society.id)}
              changed={(text) => {
                toast(text);
                reload();
              }}
            />
          ))}
        </ul>
      )}
      <section className="card">
        <h2>Omni admins</h2>
        <ul className="people">
          {omni.map((r) => (
            <li key={r.id}>{r.email}</li>
          ))}
        </ul>
        <p className="note">
          Omni admins can do everything in this panel, so they’re only added and removed on the
          server.
        </p>
      </section>
    </>
  );
}

function AddSociety({
  categories,
  close,
  done,
}: {
  /** Those in use, offered so the same one isn't spelled two ways. */
  categories: string[];
  close: () => void;
  done: (name: string) => void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setProblem('Name the society.');
        setBusy(true);
        setProblem(null);
        try {
          await api('/admin/societies', {
            method: 'POST',
            body: { name: name.trim(), category: category.trim() || null },
          });
          done(name.trim());
        } catch (error) {
          setProblem(messageOf(error));
          setBusy(false);
        }
      }}
    >
      <h2>Add a society</h2>
      <div className="pair">
        <Field label="Name" error={problem}>
          {(props) => (
            <input
              {...props}
              autoFocus
              maxLength={120}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setProblem(null);
              }}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Category (optional)">
          {(props) => (
            <input
              {...props}
              list="categories"
              maxLength={40}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          )}
        </Field>
        <datalist id="categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div className="actions">
        <Button look="main" type="submit" busy={busy}>
          Add society
        </Button>
        <Button onClick={close} disabled={busy}>
          Go back
        </Button>
      </div>
    </form>
  );
}

function SocietyRow({
  society,
  admins,
  changed,
}: {
  society: AdminSociety;
  admins: Role[];
  changed: (text: string) => void;
}) {
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState<Role | null>(null);
  const [switching, setSwitching] = useState(false);
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const address = email.trim().toLowerCase();

  function askToGrant() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) {
      return setProblem('Enter a full email address.');
    }
    setProblem(null);
    setConfirming(true);
  }

  return (
    <li className="society">
      <div>
        <h2>{society.name}</h2>
        <p className="note">
          {society.category ? `${society.category}, ` : ''}
          {count(society.followers, 'follower')}
        </p>
        {!society.active && <span className="badge badge-cancelled">Turned off</span>}
      </div>
      <div>
        {admins.length > 0 ? (
          <ul className="people">
            {admins.map((role) => (
              <li key={role.id}>
                {role.email}
                <Button
                  look="quiet"
                  onClick={() => setRevoking(role)}
                  aria-label={`Remove ${role.email}`}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note">No admins, so nobody can post for it.</p>
        )}
        {granting ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              askToGrant();
            }}
          >
            <Field
              label="Admin’s email"
              hint="The KIIT or Gmail address they sign in to Google with"
              error={problem}
            >
              {(props) => (
                <input
                  {...props}
                  type="email"
                  autoFocus
                  autoComplete="off"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setProblem(null);
                  }}
                />
              )}
            </Field>
            <div className="actions">
              <Button type="submit">Give access</Button>
              <Button
                look="quiet"
                onClick={() => {
                  setGranting(false);
                  setProblem(null);
                }}
              >
                Go back
              </Button>
            </div>
          </form>
        ) : (
          <div className="actions">
            {society.active && <Button onClick={() => setGranting(true)}>Add an admin</Button>}
            <Button look="quiet" onClick={() => setSwitching(true)}>
              {society.active ? 'Turn off' : 'Turn on'}
            </Button>
          </div>
        )}
      </div>
      {confirming && (
        <Confirm
          title="Give this person access?"
          action="Give access"
          close={() => setConfirming(false)}
          confirm={async () => {
            await api('/admin/roles', {
              method: 'POST',
              body: { email: address, society_id: society.id },
            });
            setConfirming(false);
            setGranting(false);
            setEmail('');
            changed(`${address} can now post for ${society.name}`);
          }}
        >
          <p>
            <strong>{address}</strong> will be able to send announcements to everyone who joined or
            follows {society.name}, without anyone checking them first.
          </p>
        </Confirm>
      )}
      {revoking && (
        <Confirm
          title="Remove this admin?"
          action="Remove admin"
          look="danger"
          close={() => setRevoking(null)}
          confirm={async () => {
            await api(`/admin/roles/${revoking.id}`, { method: 'PATCH', body: { active: false } });
            setRevoking(null);
            changed(`${revoking.email} removed`);
          }}
        >
          <p>
            {revoking.email} loses access straight away. Posts they’ve already scheduled for{' '}
            {society.name} still go out unless you cancel them.
          </p>
        </Confirm>
      )}
      {switching && (
        <Confirm
          title={society.active ? `Turn off ${society.name}?` : `Turn on ${society.name}?`}
          action={society.active ? 'Turn off' : 'Turn on'}
          look={society.active ? 'danger' : 'main'}
          close={() => setSwitching(false)}
          confirm={async () => {
            await api(`/admin/societies/${society.id}`, {
              method: 'PATCH',
              body: { active: !society.active },
            });
            setSwitching(false);
            changed(`${society.name} turned ${society.active ? 'off' : 'on'}`);
          }}
        >
          <p>
            {society.active
              ? 'It disappears from the app and its admins can’t sign in here. You can turn it back on.'
              : 'It shows in the app again and its admins can post.'}
          </p>
        </Confirm>
      )}
    </li>
  );
}
