import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, messageOf, uploadImage, type Sponsor, type SponsorFields } from '../api';
import { Confirm } from '../Confirm';
import { fromInput, inHours, toInput } from '../time';
import { Button, Check, ErrorNote, Field, Loading, LoadFailed, useToast } from '../ui';
import { useLoad } from '../useLoad';

// A poster may be a GIF, which the app plays. An event's image may not.
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const IMAGE_MAX = 5 * 1024 * 1024;

type Data = { poster: Sponsor | null };

export function SponsorPage() {
  const { id = 'new' } = useParams();
  const { data, error, reload } = useLoad<Data>(async (signal) => {
    // There are few enough posters that the list is the only read there is.
    if (id === 'new') return { poster: null };
    const all = await api<{ items: Sponsor[] }>('/admin/sponsors', { signal });
    return { poster: all.items.find((p) => p.id === id) ?? null };
  }, id);
  if (!data) {
    return error ? <LoadFailed message={error} retry={reload} /> : <Loading what="the poster" />;
  }
  if (id !== 'new' && !data.poster) {
    return (
      <div className="card empty">
        <p>That poster doesn’t exist any more.</p>
        <Link className="button button-plain" to="/sponsors">
          Back to sponsor posters
        </Link>
      </div>
    );
  }
  return <SponsorForm key={id} poster={data.poster} />;
}

type Problems = Partial<Record<'title' | 'from' | 'until' | 'url' | 'priority', string>>;

function SponsorForm({ poster }: { poster: Sponsor | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle] = useState(poster?.title ?? '');
  const [url, setUrl] = useState(poster?.target_url ?? '');
  const [from, setFrom] = useState(() => toInput(poster?.starts_at ?? null) || inHours(0));
  const [until, setUntil] = useState(() => toInput(poster?.ends_at ?? null));
  const [priority, setPriority] = useState(String(poster?.priority ?? 0));
  const [active, setActive] = useState(poster?.is_active ?? true);
  const [imageKey, setImageKey] = useState(poster?.image_key ?? null);
  const [imageUrl, setImageUrl] = useState(poster?.image_url ?? null);
  const [uploading, setUploading] = useState(false);
  // Once saving was tried, each problem shows until it is fixed.
  const [tried, setTried] = useState(false);
  const [imageProblem, setImageProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (imageUrl?.startsWith('blob:')) URL.revokeObjectURL(imageUrl);
    },
    [imageUrl],
  );

  async function pickImage(file: File | undefined) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) {
      setImageProblem('Use a JPEG, PNG, WebP or GIF image.');
      return;
    }
    if (file.size > IMAGE_MAX) {
      setImageProblem('Use an image under 5 MB. A GIF this big is slow on a phone anyway.');
      return;
    }
    setImageProblem(null);
    setUploading(true);
    try {
      const upload = await uploadImage(file, 'sponsor');
      setImageKey(upload.key);
      // The browser plays a GIF in an <img>, so this is what the app will show.
      setImageUrl(URL.createObjectURL(file));
    } catch (e) {
      setImageProblem(messageOf(e));
    } finally {
      setUploading(false);
      if (picker.current) picker.current.value = '';
    }
  }

  function check(): { problems: Problems; fields: SponsorFields | null } {
    const found: Problems = {};
    const at = { from: fromInput(from), until: fromInput(until) };
    if (!title.trim()) found.title = 'Name the poster.';
    if (!at.from) found.from = 'Pick when the app starts showing it.';
    if (!at.until) found.until = 'Pick when the app stops showing it.';
    else if (at.from && at.until < at.from) found.until = 'Pick a time after it starts showing.';
    if (url.trim() && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(url.trim())) {
      found.url = 'Use a full address that starts with https://';
    }
    const level = Number(priority);
    if (!Number.isInteger(level) || level < 0 || level > 999) {
      found.priority = 'Use a whole number from 0 to 999.';
    }
    if (Object.keys(found).length) return { problems: found, fields: null };
    const fields: SponsorFields = {
      title: title.trim(),
      image_key: imageKey,
      target_url: url.trim() || null,
      starts_at: at.from!,
      ends_at: at.until!,
      is_active: active,
      priority: level,
    };
    return { problems: found, fields };
  }
  const problems = tried ? check().problems : {};

  async function save() {
    setTried(true);
    const body = check().fields;
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      await api(poster ? `/admin/sponsors/${poster.id}` : '/admin/sponsors', {
        method: poster ? 'PATCH' : 'POST',
        body,
      });
      toast(active ? 'Poster saved' : 'Poster saved, switched off');
      navigate('/sponsors');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="head">
        <div>
          <Link to="/sponsors" className="back">
            Sponsor posters
          </Link>
          <h1>{poster ? 'Edit poster' : 'New poster'}</h1>
        </div>
      </div>
      <form
        className="card form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label="Name" hint="Shown over the poster, and read out by screen readers" error={problems.title}>
          {(props) => (
            <input
              {...props}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Link (optional)" hint="Where a tap takes the student" error={problems.url}>
          {(props) => (
            <input
              {...props}
              type="url"
              inputMode="url"
              placeholder="https://"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          )}
        </Field>

        <fieldset className="group">
          <legend>Image</legend>
          {imageUrl && <img className="event-image" src={imageUrl} alt="The poster’s image" />}
          <div className="actions">
            <label className="button button-plain file" aria-busy={uploading || undefined}>
              {uploading ? 'Uploading…' : imageKey ? 'Change image' : 'Choose an image or GIF'}
              <input
                ref={picker}
                type="file"
                accept={IMAGE_TYPES.join(',')}
                disabled={uploading}
                onChange={(e) => void pickImage(e.target.files?.[0])}
              />
            </label>
            {imageKey && !uploading && (
              <Button
                onClick={() => {
                  setImageKey(null);
                  setImageUrl(null);
                }}
              >
                Remove image
              </Button>
            )}
          </div>
          <p className="note">
            JPEG, PNG, WebP or GIF, up to 5 MB. A GIF plays in the app. It shows 16:9, so the
            edges of a taller one are cut off. With no image, the name shows on its own.
          </p>
          {imageProblem && <ErrorNote>{imageProblem}</ErrorNote>}
        </fieldset>

        <fieldset className="group">
          <legend>In the app</legend>
          <div className="pair">
            <Field label="Show from" hint="India time" error={problems.from}>
              {(props) => (
                <input
                  {...props}
                  type="datetime-local"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              )}
            </Field>
            <Field label="Show until" hint="India time" error={problems.until}>
              {(props) => (
                <input
                  {...props}
                  type="datetime-local"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              )}
            </Field>
          </div>
          <Field label="Priority" hint="Higher is shown first" error={problems.priority}>
            {(props) => (
              <input
                {...props}
                className="short"
                type="number"
                min={0}
                max={999}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              />
            )}
          </Field>
          <Check
            label="Show it"
            hint="Turn off to pull the poster at once, whatever the dates say."
            checked={active}
            onChange={setActive}
          />
        </fieldset>

        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="actions">
          <Button look="main" type="submit" busy={busy} disabled={uploading}>
            {poster ? 'Save poster' : 'Add poster'}
          </Button>
          {poster && (
            <Button look="danger" onClick={() => setDeleting(true)} disabled={busy}>
              Delete poster
            </Button>
          )}
        </div>
      </form>
      {deleting && poster && (
        <Confirm
          title="Delete this poster?"
          action="Delete poster"
          look="danger"
          close={() => setDeleting(false)}
          confirm={async () => {
            await api(`/admin/sponsors/${poster.id}`, { method: 'DELETE' });
            toast('Poster deleted');
            navigate('/sponsors');
          }}
        >
          <p>“{poster.title}” leaves the app straight away and can’t be brought back.</p>
        </Confirm>
      )}
    </>
  );
}
