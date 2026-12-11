import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, type Announcement } from '../api';
import { Confirm } from '../Confirm';
import { audienceOf } from '../audience';
import { PhonePreview } from '../PhonePreview';
import { StatusBadge } from '../StatusBadge';
import { formatTime } from '../time';
import { Button, Loading, LoadFailed, useToast } from '../ui';
import { useLoad } from '../useLoad';
import { deliveryOf, isMoving } from './Announcements';
import { Compose } from './Compose';

/** One post: the form while it can still change, the record once it's out.
 * /announcements/new starts a blank one, or a copy with ?from=<id>. */
export function AnnouncementPage() {
  const { id = 'new' } = useParams();
  const [search] = useSearchParams();
  const isNew = id === 'new';
  const source = isNew ? search.get('from') : id;

  const { data, error, reload } = useLoad<Announcement | null>(
    async (signal) => (source ? api(`/admin/announcements/${source}`, { signal }) : null),
    source ?? '',
  );

  const moving = !isNew && data !== null && isMoving(data);
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(reload, 2000);
    return () => clearInterval(timer);
  }, [moving, reload]);

  if (source && !data) {
    return error ? (
      <LoadFailed message={error} retry={reload} />
    ) : (
      <Loading what="the announcement" />
    );
  }
  if (isNew) return <Compose key={`new ${source}`} start={data} post={null} />;
  const post = data!;
  if (post.status === 'draft' || (post.status === 'scheduled' && !moving)) {
    return <Compose key={post.id} start={post} post={post} />;
  }
  return <Record post={post} reload={reload} />;
}

function Record({ post, reload }: { post: Announcement; reload: () => void }) {
  const [hiding, setHiding] = useState(false);
  const toast = useToast();
  const navigate = useNavigate();
  const inBuzz = post.show_in_buzz && post.sent_at !== null && post.hidden_at === null;

  return (
    <>
      <div className="head">
        <div>
          <Link to="/announcements" className="back">
            Announcements
          </Link>
          <h1>{post.title}</h1>
          <StatusBadge post={post} />
        </div>
      </div>
      <div className="split">
        <div className="card">
          <dl className="facts">
            <dt>Audience</dt>
            <dd>{audienceOf(post)}</dd>
            <dt>Posted by</dt>
            <dd>
              {post.society?.name ?? 'Omni'}, {post.author_name ?? post.author_email}
            </dd>
            {post.sent_at && (
              <>
                <dt>Sent</dt>
                <dd>{formatTime(post.sent_at)}</dd>
              </>
            )}
            <dt>Delivery</dt>
            <dd>{deliveryOf(post)}</dd>
            {post.hidden_at && post.show_in_buzz && (
              <>
                <dt>Hidden</dt>
                <dd>{formatTime(post.hidden_at)}</dd>
              </>
            )}
            {post.link && (
              <>
                <dt>Link</dt>
                <dd>
                  <a href={post.link} target="_blank" rel="noreferrer">
                    {post.link}
                  </a>
                </dd>
              </>
            )}
          </dl>
          {post.status === 'failed' && (
            <p className="note">
              No phone got the push. {inBuzz && 'Students can still see the post in Buzz. '}
              To try again, make a copy and send it.
            </p>
          )}
          <div className="actions">
            <Button onClick={() => navigate(`/announcements/new?from=${post.id}`)}>
              Make a copy
            </Button>
            {inBuzz && (
              <Button look="danger" onClick={() => setHiding(true)}>
                Hide from Buzz
              </Button>
            )}
          </div>
        </div>
        <PhonePreview
          title={post.title}
          body={post.body}
          link={post.link}
          source={post.society?.name ?? 'Omni'}
          push={post.send_push}
          buzz={post.show_in_buzz}
        />
      </div>
      {hiding && (
        <Confirm
          title="Hide this from Buzz?"
          action="Hide from Buzz"
          look="danger"
          close={() => setHiding(false)}
          confirm={async () => {
            await api(`/admin/announcements/${post.id}/cancel`, { method: 'POST' });
            setHiding(false);
            toast('Hidden from Buzz');
            reload();
          }}
        >
          <p>
            Students will no longer see “{post.title}” in Buzz, and it can’t be put back.
            {post.send_push && ' Pushes already delivered stay on their phones.'}
          </p>
        </Confirm>
      )}
    </>
  );
}
