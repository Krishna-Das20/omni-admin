import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, messageOf, type Announcement, type Status } from '../api';
import { audienceOf, count } from '../audience';
import { useMe } from '../session';
import { StatusBadge } from '../StatusBadge';
import { formatTime } from '../time';
import { Button, Choice, ErrorNote, Loading, LoadFailed } from '../ui';
import { useLoad } from '../useLoad';

type Page = { items: Announcement[]; next_cursor: string | null };

const FILTERS: [Status | 'any', string][] = [
  ['any', 'All'],
  ['draft', 'Drafts'],
  ['scheduled', 'Scheduled'],
  ['sent', 'Sent'],
];

/** Still changing by itself: being sent, or due to be. */
export const isMoving = (post: Announcement, now = Date.now()) =>
  post.status === 'sending' ||
  (post.status === 'scheduled' && new Date(post.scheduled_at!).getTime() <= now + 2000);

export function whenOf(post: Announcement): string {
  if (post.sent_at) return `Sent ${formatTime(post.sent_at)}`;
  if (post.status === 'scheduled') {
    return isMoving(post) ? 'Going out now' : `Goes out ${formatTime(post.scheduled_at!)}`;
  }
  return `Written ${formatTime(post.created_at)}`;
}

export function deliveryOf(post: Announcement): string {
  if (!post.sent_at) return post.send_push ? (post.show_in_buzz ? 'Push and Buzz' : 'Push') : 'Buzz';
  if (!post.send_push) return 'Buzz only';
  const got = `${count(post.success_count, 'phone')} got it`;
  return post.failure_count ? `${got}, ${post.failure_count.toLocaleString('en-IN')} didn’t` : got;
}

export function Announcements() {
  const me = useMe();
  const [status, setStatus] = useState<Status | 'any'>('any');
  const query = status === 'any' ? '' : `status=${status}`;
  const { data, error, reload, setData } = useLoad<Page>(
    (signal) => api(`/admin/announcements?${query}`, { signal }),
    query,
  );
  const [moreError, setMoreError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  // While a post is going out, look again until it has. Only the first page:
  // what is moving is always among the newest shown.
  const paged = useRef(false);
  const moving = data?.items.some((post) => isMoving(post)) ?? false;
  useEffect(() => {
    if (!moving || paged.current) return;
    const timer = setInterval(reload, 3000);
    return () => clearInterval(timer);
  }, [moving, reload]);

  const more = useCallback(async () => {
    if (!data?.next_cursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await api<Page>(
        `/admin/announcements?${query}&cursor=${encodeURIComponent(data.next_cursor)}`,
      );
      paged.current = true;
      const seen = new Set(data.items.map((post) => post.id));
      setData({
        items: [...data.items, ...next.items.filter((post) => !seen.has(post.id))],
        next_cursor: next.next_cursor,
      });
    } catch (e) {
      setMoreError(messageOf(e));
    } finally {
      setLoadingMore(false);
    }
  }, [data, query, setData]);

  return (
    <>
      <div className="head">
        <div>
          <h1>Announcements</h1>
          {me.pushes_left_today !== null && (
            <p className="on-shell">
              {me.pushes_left_today} of {me.pushes_per_day} pushes left today
            </p>
          )}
        </div>
        <Link className="button button-main" to="/announcements/new">
          New announcement
        </Link>
      </div>
      <Choice
        label="Show"
        options={FILTERS}
        value={status}
        onChange={(next) => {
          paged.current = false;
          setStatus(next);
        }}
      />
      {error && !data && <LoadFailed message={error} retry={reload} />}
      {!data && !error && <Loading what="announcements" />}
      {data && data.items.length === 0 && (
        <div className="card empty">
          <p>
            {status === 'any'
              ? 'Nothing posted yet. Write the first one and students see it in Omni.'
              : 'Nothing here.'}
          </p>
        </div>
      )}
      {data && data.items.length > 0 && (
        <ul className="card rows">
          {data.items.map((post) => (
            <li key={post.id}>
              <Link to={`/announcements/${post.id}`} className="row row-post">
                <span className="row-title">
                  <strong>{post.title}</strong>
                  <StatusBadge post={post} />
                </span>
                <span>
                  {audienceOf(post)}
                  <small>
                    {post.society?.name ?? 'Omni'}, {post.author_name ?? post.author_email}
                  </small>
                </span>
                <span>
                  {whenOf(post)}
                  <small>{deliveryOf(post)}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data?.next_cursor && (
        <Button onClick={more} busy={loadingMore}>
          Show older
        </Button>
      )}
      {moreError && <ErrorNote>{moreError}</ErrorNote>}
    </>
  );
}
