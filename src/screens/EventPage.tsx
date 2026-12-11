import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  api,
  messageOf,
  uploadImage,
  type AdminSociety,
  type EventFields,
  type FeaturedEvent,
} from '../api';
import { Confirm } from '../Confirm';
import { fromInput, inHours, toInput } from '../time';
import { Button, Choice, ErrorNote, Field, Loading, LoadFailed, useToast } from '../ui';
import { useLoad } from '../useLoad';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_MAX = 5 * 1024 * 1024;

type Data = { event: FeaturedEvent | null; societies: AdminSociety[] };

export function EventPage() {
  const { id = 'new' } = useParams();
  const { data, error, reload } = useLoad<Data>(async (signal) => {
    // There are few enough events that the list is the only read there is.
    const [events, societies] = await Promise.all([
      id === 'new' ? null : api<{ items: FeaturedEvent[] }>('/admin/events', { signal }),
      api<{ items: AdminSociety[] }>('/admin/societies', { signal }),
    ]);
    return {
      event: events?.items.find((e) => e.id === id) ?? null,
      societies: societies.items,
    };
  }, id);
  if (!data) {
    return error ? <LoadFailed message={error} retry={reload} /> : <Loading what="the event" />;
  }
  if (id !== 'new' && !data.event) {
    return (
      <div className="card empty">
        <p>That event doesn’t exist any more.</p>
        <Link className="button button-plain" to="/events">
          Back to events
        </Link>
      </div>
    );
  }
  return <EventForm key={id} {...data} />;
}

type Problems = Partial<
  Record<
    | 'title'
    | 'starts'
    | 'ends'
    | 'from'
    | 'until'
    | 'url'
    | 'rank',
    string
  >
>;

function EventForm({ event, societies }: Data) {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [venue, setVenue] = useState(event?.venue ?? '');
  const [societyId, setSocietyId] = useState(event?.society?.id ?? '');
  const [starts, setStarts] = useState(() => toInput(event?.starts_at ?? null));
  const [ends, setEnds] = useState(() => toInput(event?.ends_at ?? null));
  const [url, setUrl] = useState(event?.registration_url ?? '');
  const [from, setFrom] = useState(() => toInput(event?.feature_from ?? null) || inHours(0));
  const [until, setUntil] = useState(() => toInput(event?.feature_until ?? null));
  const [rank, setRank] = useState(String(event?.rank ?? 1));
  const [status, setStatus] = useState(event?.status ?? 'draft');
  const [imageKey, setImageKey] = useState(event?.image_key ?? null);
  const [imageUrl, setImageUrl] = useState(event?.image_url ?? null);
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
      setImageProblem('Use a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > IMAGE_MAX) {
      setImageProblem('Use an image under 5 MB.');
      return;
    }
    setImageProblem(null);
    setUploading(true);
    try {
      const upload = await uploadImage(file);
      setImageKey(upload.key);
      setImageUrl(URL.createObjectURL(file));
    } catch (e) {
      setImageProblem(messageOf(e));
    } finally {
      setUploading(false);
      if (picker.current) picker.current.value = '';
    }
  }

  function check(): { problems: Problems; fields: EventFields | null } {
    const found: Problems = {};
    const at = {
      starts: fromInput(starts),
      ends: fromInput(ends),
      from: fromInput(from),
      until: fromInput(until),
    };
    if (!title.trim()) found.title = 'Name the event.';
    if (!at.starts) found.starts = 'Pick when it starts.';
    if (at.starts && at.ends && at.ends < at.starts) found.ends = 'It ends before it starts.';
    if (!at.from) found.from = 'Pick when the app starts showing it.';
    if (!at.until) found.until = 'Pick when the app stops showing it.';
    else if (at.from && at.until <= at.from) found.until = 'Pick a time after it starts showing.';
    if (url.trim() && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(url.trim())) {
      found.url = 'Use a full address that starts with https://';
    }
    const position = Number(rank);
    if (!Number.isInteger(position) || position < 1 || position > 999) {
      found.rank = 'Use a whole number from 1.';
    }
    if (Object.keys(found).length) return { problems: found, fields: null };
    const fields: EventFields = {
      title: title.trim(),
      description: description.trim() || null,
      venue: venue.trim() || null,
      starts_at: at.starts!,
      ends_at: at.ends,
      registration_url: url.trim() || null,
      image_key: imageKey,
      feature_from: at.from!,
      feature_until: at.until!,
      rank: position,
      status,
      society_id: societyId || null,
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
      await api(event ? `/admin/events/${event.id}` : '/admin/events', {
        method: event ? 'PATCH' : 'POST',
        body,
      });
      toast(status === 'published' ? 'Event published' : 'Draft saved');
      navigate('/events');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="head">
        <div>
          <Link to="/events" className="back">
            Featured events
          </Link>
          <h1>{event ? 'Edit event' : 'New event'}</h1>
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
        <Field label="Name" error={problems.title}>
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
        <Field label="Description (optional)">
          {(props) => (
            <textarea
              {...props}
              rows={4}
              maxLength={4000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          )}
        </Field>
        <div className="pair">
          <Field label="Venue (optional)">
            {(props) => (
              <input
                {...props}
                maxLength={120}
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
              />
            )}
          </Field>
          <Field label="Society (optional)">
            {(props) => (
              <select {...props} value={societyId} onChange={(e) => setSocietyId(e.target.value)}>
                <option value="">None</option>
                {societies
                  .filter((s) => s.active || s.id === societyId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            )}
          </Field>
        </div>
        <div className="pair">
          <Field label="Starts" hint="India time" error={problems.starts}>
            {(props) => (
              <input
                {...props}
                type="datetime-local"
                value={starts}
                onChange={(e) => setStarts(e.target.value)}
              />
            )}
          </Field>
          <Field label="Ends (optional)" hint="India time" error={problems.ends}>
            {(props) => (
              <input
                {...props}
                type="datetime-local"
                value={ends}
                onChange={(e) => setEnds(e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Registration link (optional)" error={problems.url}>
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
          {imageUrl && <img className="event-image" src={imageUrl} alt="The event’s image" />}
          <div className="actions">
            <label className="button button-plain file" aria-busy={uploading || undefined}>
              {uploading ? 'Uploading…' : imageKey ? 'Change image' : 'Choose an image'}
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
          <p className="note">JPEG, PNG or WebP, up to 5 MB</p>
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
          <Field label="Position" hint="1 is shown first" error={problems.rank}>
            {(props) => (
              <input
                {...props}
                className="short"
                type="number"
                min={1}
                max={999}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
              />
            )}
          </Field>
          <Choice
            label="Status"
            options={[
              ['draft', 'Draft'],
              ['published', 'Published'],
            ]}
            value={status}
            onChange={setStatus}
          />
        </fieldset>

        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="actions">
          <Button look="main" type="submit" busy={busy} disabled={uploading}>
            {status === 'published' ? 'Publish event' : 'Save draft'}
          </Button>
          {event && (
            <Button look="danger" onClick={() => setDeleting(true)} disabled={busy}>
              Delete event
            </Button>
          )}
        </div>
      </form>
      {deleting && event && (
        <Confirm
          title="Delete this event?"
          action="Delete event"
          look="danger"
          close={() => setDeleting(false)}
          confirm={async () => {
            await api(`/admin/events/${event.id}`, { method: 'DELETE' });
            toast('Event deleted');
            navigate('/events');
          }}
        >
          <p>“{event.title}” leaves the app straight away and can’t be brought back.</p>
        </Confirm>
      )}
    </>
  );
}
