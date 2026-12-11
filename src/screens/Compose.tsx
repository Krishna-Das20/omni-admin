import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  api,
  messageOf,
  type AdminSociety,
  type Announcement,
  type AnnouncementFields,
  type Audience,
  type AudienceOptions,
  type Filtered,
  type Reach,
} from '../api';
import { Confirm } from '../Confirm';
import { count, describeAudience, describeReach, yearName } from '../audience';
import { PhonePreview } from '../PhonePreview';
import { useMe, useSession } from '../session';
import { StatusBadge } from '../StatusBadge';
import { formatTime, fromInput, inHours, sameDay, toInput } from '../time';
import { Button, Check, Chips, Choice, ErrorNote, Field, useToast } from '../ui';
import { useLoad } from '../useLoad';

const TITLE_MAX = 65;
const BODY_MAX = 240;
const NOBODY: Filtered = { type: 'filtered', branches: [], years: [], sections: [] };

/** "Some students" with nothing picked yet. */
const isEmpty = (a: Audience) =>
  a.type === 'filtered' && !a.branches.length && !a.years.length && !a.sections.length;

/** Characters as the server counts them: an emoji is one, not two. */
const length = (text: string) => [...text.trim()].length;

type Problems = Partial<
  Record<'title' | 'body' | 'link' | 'audience' | 'where' | 'when', string>
>;

/** `start` fills the form; `post` is the saved post being edited, if any. */
export function Compose({ start, post }: { start: Announcement | null; post: Announcement | null }) {
  const me = useMe();
  const { refreshMe } = useSession();
  const navigate = useNavigate();
  const toast = useToast();

  // A society's post is always for its followers, even when an Omni admin
  // edits it. A copy made by an Omni admin is an Omni post of its own.
  const owner = post?.society ?? me.society;
  const isOmniPost = owner === null;

  const [title, setTitle] = useState(start?.title ?? '');
  const [body, setBody] = useState(start?.body ?? '');
  const [link, setLink] = useState(start?.link ?? '');
  const [push, setPush] = useState(start?.send_push ?? false);
  const [buzz, setBuzz] = useState(start?.show_in_buzz ?? true);
  const [audience, setAudience] = useState<Audience>(
    owner ? { type: 'society', society_id: owner.id } : (start?.audience ?? { type: 'all' }),
  );
  const scheduled = post?.status === 'scheduled' ? post.scheduled_at : null;
  const [when, setWhen] = useState<'now' | 'later'>(scheduled ? 'later' : 'now');
  const [time, setTime] = useState(() => toInput(scheduled) || inHours(2));

  // What was last tried. From then on each problem shows until it is fixed.
  const [tried, setTried] = useState<'draft' | 'send' | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Once saved, later attempts change that post rather than adding another.
  const savedId = useRef(post?.id ?? null);

  const fields = (): AnnouncementFields => ({
    title: title.trim(),
    body: body.trim(),
    link: link.trim() || null,
    audience,
    send_push: push,
    show_in_buzz: buzz,
  });

  function find(sending: boolean): Problems {
    const found: Problems = {};
    if (!length(title)) found.title = 'Write a title.';
    else if (length(title) > TITLE_MAX) found.title = `Keep it to ${TITLE_MAX} characters.`;
    if (!length(body)) found.body = 'Write what students need to know.';
    else if (length(body) > BODY_MAX) found.body = `Keep it to ${BODY_MAX} characters.`;
    if (link.trim() && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(link.trim())) {
      found.link = 'Use a full address that starts with https://';
    }
    if (!push && !buzz) found.where = 'Choose push, Buzz or both.';
    if (isEmpty(audience)) {
      found.audience = 'Pick at least one branch, year or section, or choose Everyone.';
    }
    if (audience.type === 'society' && !audience.society_id) found.audience = 'Pick a society.';
    if (sending) {
      const at = when === 'later' ? fromInput(time) : new Date().toISOString();
      if (!at) found.when = 'Pick a date and time.';
      else if (when === 'later' && new Date(at) <= new Date()) {
        found.when = 'Pick a time that hasn’t passed.';
      }
      // Another day's count is only known to the server, which refuses it too.
      const countsToday = at && sameDay(at, new Date());
      if (push && countsToday && me.pushes_left_today === 0 && !scheduled) {
        found.where = 'No pushes left today. Post it to Buzz only, or schedule it for another day.';
      }
    }
    return found;
  }
  const problems = tried ? find(tried === 'send') : {};

  function check(sending: boolean): boolean {
    setTried(sending ? 'send' : 'draft');
    return Object.keys(find(sending)).length === 0;
  }

  async function save(): Promise<Announcement> {
    const saved = savedId.current
      ? await api<Announcement>(`/admin/announcements/${savedId.current}`, {
          method: 'PATCH',
          body: fields(),
        })
      : await api<Announcement>('/admin/announcements', { method: 'POST', body: fields() });
    savedId.current = saved.id;
    return saved;
  }

  async function saveDraft() {
    if (!check(false)) return;
    setSaving(true);
    setSaveError(null);
    try {
      await save();
      toast('Draft saved');
      navigate('/announcements');
    } catch (e) {
      setSaveError(messageOf(e));
      setSaving(false);
    }
  }

  async function send() {
    const at = when === 'later' ? fromInput(time) : null;
    const saved = await save();
    await api(`/admin/announcements/${saved.id}/publish`, {
      method: 'POST',
      body: { scheduled_at: at },
    });
    toast(at ? `Scheduled for ${formatTime(at)}` : 'Sending now');
    if (!isOmniPost) refreshMe().catch(() => {});
    navigate('/announcements');
  }

  const counter = (text: string, max: number) => `${length(text)} of ${max} characters`;

  return (
    <>
      <div className="head">
        <div>
          <Link to="/announcements" className="back">
            Announcements
          </Link>
          <h1>{post ? 'Edit announcement' : 'New announcement'}</h1>
          {post && <StatusBadge post={post} />}
        </div>
      </div>
      <div className="split">
        <form
          className="card form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (check(true)) setReviewing(true);
          }}
        >
          <Field label="Title" hint={counter(title, TITLE_MAX)} error={problems.title}>
            {(props) => (
              <input
                {...props}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoComplete="off"
              />
            )}
          </Field>
          <Field label="Message" hint={counter(body, BODY_MAX)} error={problems.body}>
            {(props) => (
              <textarea
                {...props}
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            )}
          </Field>
          <Field label="Link (optional)" error={problems.link}>
            {(props) => (
              <input
                {...props}
                type="url"
                inputMode="url"
                placeholder="https://"
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
            )}
          </Field>

          <fieldset className="group">
            <legend>Where it goes</legend>
            <Check
              label="Push"
              hint={
                me.pushes_left_today === null
                  ? 'A notification on phones with push turned on'
                  : `A notification on phones with push turned on. ${me.pushes_left_today} of ${me.pushes_per_day} left today.`
              }
              checked={push}
              onChange={setPush}
            />
            <Check
              label="Buzz"
              hint="Stays in the app’s Buzz feed"
              checked={buzz}
              onChange={setBuzz}
            />
            {problems.where && <ErrorNote>{problems.where}</ErrorNote>}
          </fieldset>

          {isOmniPost ? (
            <AudiencePicker value={audience} onChange={setAudience} problem={problems.audience} />
          ) : (
            <div className="group">
              <p className="legend">Who gets it</p>
              <p>Students who joined or follow {owner.name}.</p>
            </div>
          )}
          <LiveReach audience={audience} push={push} buzz={buzz} />

          <fieldset className="group">
            <legend>When</legend>
            <Choice
              label="Send it"
              options={[
                ['now', 'Now'],
                ['later', 'Later'],
              ]}
              value={when}
              onChange={setWhen}
            />
            {when === 'later' && (
              <Field label="Date and time" hint="India time" error={problems.when}>
                {(props) => (
                  <input
                    {...props}
                    type="datetime-local"
                    min={toInput(new Date())}
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                  />
                )}
              </Field>
            )}
          </fieldset>

          {saveError && <ErrorNote>{saveError}</ErrorNote>}
          <div className="actions">
            <Button look="main" type="submit" disabled={saving}>
              {when === 'later' ? 'Review and schedule' : 'Review and send'}
            </Button>
            {!scheduled && (
              <Button onClick={saveDraft} busy={saving}>
                Save draft
              </Button>
            )}
            {post && (
              <Button look="danger" onClick={() => setDropping(true)} disabled={saving}>
                {scheduled ? 'Cancel this post' : 'Delete draft'}
              </Button>
            )}
          </div>
        </form>
        <PhonePreview
          title={title}
          body={body}
          link={link.trim() || null}
          source={owner?.name ?? 'Omni'}
          push={push}
          buzz={buzz}
        />
      </div>

      {reviewing && (
        <Review
          audience={audience}
          audienceName={<AudienceName audience={audience} owner={owner?.name} />}
          fields={fields()}
          at={when === 'later' ? fromInput(time) : null}
          confirm={send}
          close={() => setReviewing(false)}
        />
      )}
      {dropping && post && (
        <Confirm
          title={scheduled ? 'Cancel this post?' : 'Delete this draft?'}
          action={scheduled ? 'Cancel this post' : 'Delete draft'}
          look="danger"
          close={() => setDropping(false)}
          confirm={async () => {
            if (scheduled) await api(`/admin/announcements/${post.id}/cancel`, { method: 'POST' });
            else await api(`/admin/announcements/${post.id}`, { method: 'DELETE' });
            toast(scheduled ? 'Post cancelled' : 'Draft deleted');
            if (!isOmniPost) refreshMe().catch(() => {});
            navigate('/announcements');
          }}
        >
          <p>
            {scheduled
              ? `“${post.title}” won’t go out. You can still make a copy of it from the announcements list.`
              : `“${post.title}” can’t be brought back.`}
          </p>
        </Confirm>
      )}
    </>
  );
}

// ── audience ──────────────────────────────────────────────────────────

const loadSocieties = (signal: AbortSignal) =>
  api<{ items: AdminSociety[] }>('/admin/societies', { signal });

function AudienceName({ audience, owner }: { audience: Audience; owner?: string }) {
  const { data } = useLoad(
    async (signal) =>
      audience.type === 'society' && !owner ? (await loadSocieties(signal)).items : [],
    'societies',
  );
  const name =
    audience.type === 'society'
      ? (owner ?? data?.find((s) => s.id === audience.society_id)?.name)
      : null;
  return <>{describeAudience(audience, name)}</>;
}

function AudiencePicker({
  value,
  onChange,
  problem,
}: {
  value: Audience;
  onChange: (next: Audience) => void;
  problem?: string;
}) {
  const options = useLoad<AudienceOptions>(
    (signal) => api('/admin/audience/options', { signal }),
    'options',
  );
  const societies = useLoad(loadSocieties, 'societies');
  // Switching to another kind and back keeps what was picked.
  const [filtered, setFiltered] = useState<Filtered>(value.type === 'filtered' ? value : NOBODY);
  const [societyId, setSocietyId] = useState(value.type === 'society' ? value.society_id : '');
  const [search, setSearch] = useState('');

  function filter(next: Filtered) {
    setFiltered(next);
    onChange(next);
  }

  // The same code (CS12) is a different class each year, so sections are
  // offered for the chosen years only.
  const wanted = search.trim().toUpperCase();
  const offered = [
    ...new Set(
      (options.data?.sections ?? [])
        .filter(
          (s) =>
            filtered.years.includes(s.year) &&
            (!filtered.branches.length || !s.branch || filtered.branches.includes(s.branch)) &&
            s.code.includes(wanted),
        )
        .map((s) => s.code),
    ),
  ];
  const sections = [...new Set([...filtered.sections, ...(wanted ? offered : [])])];
  const failed = options.error ?? societies.error;

  return (
    <fieldset className="group">
      <legend>Who gets it</legend>
      <Choice
        label="Audience"
        options={[
          ['all', 'Everyone'],
          ['filtered', 'Some students'],
          ['society', 'A society'],
        ]}
        value={value.type}
        onChange={(type) =>
          onChange(
            type === 'all'
              ? { type }
              : type === 'filtered'
                ? filtered
                : { type, society_id: societyId },
          )
        }
      />
      {value.type === 'filtered' && options.data && (
        <>
          <Chips
            label="Year"
            hint="None picked means every year"
            options={options.data.years.map((y) => [y, yearName(y)])}
            value={filtered.years}
            onChange={(years) =>
              filter({ ...filtered, years, sections: years.length ? filtered.sections : [] })
            }
          />
          <Chips
            label="Branch"
            hint="None picked means every branch"
            options={options.data.branches.map((b) => [b, b])}
            value={filtered.branches}
            onChange={(branches) => filter({ ...filtered, branches })}
          />
          {filtered.years.length > 0 ? (
            <>
              <Field
                label="Section"
                hint={
                  wanted && !offered.length
                    ? 'No section by that name in the timetable'
                    : 'Type to find one, such as CS12. None picked means every section.'
                }
              >
                {(props) => (
                  <input
                    {...props}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    autoComplete="off"
                  />
                )}
              </Field>
              {sections.length > 0 && (
                <Chips
                  label="Sections"
                  options={sections.slice(0, 40).map((s) => [s, s])}
                  value={filtered.sections}
                  onChange={(next) => filter({ ...filtered, sections: next })}
                />
              )}
            </>
          ) : (
            <p className="note">Pick a year to choose sections.</p>
          )}
        </>
      )}
      {value.type === 'society' && societies.data && (
        <Field label="Society" hint="Students who joined or follow it">
          {(props) => (
            <select
              {...props}
              value={societyId}
              onChange={(e) => {
                setSocietyId(e.target.value);
                onChange({ type: 'society', society_id: e.target.value });
              }}
            >
              <option value="">Pick a society</option>
              {societies.data!.items
                .filter((s) => s.active || s.id === societyId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          )}
        </Field>
      )}
      {failed && value.type !== 'all' && (
        <>
          <ErrorNote>{failed}</ErrorNote>
          <Button
            onClick={() => {
              options.reload();
              societies.reload();
            }}
          >
            Try again
          </Button>
        </>
      )}
      {problem && <ErrorNote>{problem}</ErrorNote>}
    </fieldset>
  );
}

const estimate = (audience: Audience, signal: AbortSignal) =>
  api<Reach>('/admin/audience/estimate', { method: 'POST', body: { audience }, signal });

function Unplaced({ reach }: { reach: Reach }) {
  if (!reach.unknown) return null;
  return (
    <span className="note">
      {count(reach.unknown, 'student')} won’t get it, because Omni doesn’t know their branch, year
      or section yet.
    </span>
  );
}

/** The reach under the form, following the audience as it changes. */
function LiveReach({ audience, push, buzz }: { audience: Audience; push: boolean; buzz: boolean }) {
  const ready = audience.type === 'society' ? Boolean(audience.society_id) : !isEmpty(audience);
  const wanted = ready ? JSON.stringify(audience) : '';
  const [key, setKey] = useState(wanted);
  useEffect(() => {
    const timer = setTimeout(() => setKey(wanted), 300);
    return () => clearTimeout(timer);
  }, [wanted]);
  const { data, error, reload } = useLoad<Reach | null>(
    async (signal) => (key ? estimate(JSON.parse(key) as Audience, signal) : null),
    key,
  );
  if (!ready || (!push && !buzz)) return null;
  return (
    <div className="reach" aria-live="polite">
      {error ? (
        <>
          <p>Couldn’t work out the reach. {error}</p>
          <Button onClick={reload}>Try again</Button>
        </>
      ) : data && key === wanted ? (
        <p>
          {describeReach(data, { send_push: push, show_in_buzz: buzz })}
          <Unplaced reach={data} />
        </p>
      ) : (
        <p>Working out who this reaches…</p>
      )}
    </div>
  );
}

// ── the last step ─────────────────────────────────────────────────────

function Review({
  audience,
  audienceName,
  fields,
  at,
  confirm,
  close,
}: {
  audience: Audience;
  audienceName: ReactNode;
  fields: AnnouncementFields;
  at: string | null;
  confirm: () => Promise<void>;
  close: () => void;
}) {
  // Counted again here: nothing is sent on a number from minutes ago.
  const { data, error, reload } = useLoad<Reach>((signal) => estimate(audience, signal), 'review');
  return (
    <Confirm
      title={at ? 'Schedule this announcement?' : 'Send this announcement now?'}
      action={at ? 'Schedule' : 'Send now'}
      confirm={confirm}
      close={close}
      disabled={!data}
    >
      <dl className="facts">
        <dt>Title</dt>
        <dd>{fields.title}</dd>
        <dt>Audience</dt>
        <dd>{audienceName}</dd>
        <dt>Reach</dt>
        <dd>
          {data ? (
            <>
              {describeReach(data, fields)}
              <Unplaced reach={data} />
            </>
          ) : error ? (
            <>
              {error} <Button onClick={reload}>Try again</Button>
            </>
          ) : (
            'Counting…'
          )}
        </dd>
        {at && (
          <>
            <dt>Goes out</dt>
            <dd>{formatTime(at)}, India time</dd>
          </>
        )}
      </dl>
      {fields.send_push && !at && <p>A push can’t be taken back once it’s sent.</p>}
    </Confirm>
  );
}
