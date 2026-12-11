import { Link } from 'react-router';
import { api, type FeaturedEvent } from '../api';
import { formatTime } from '../time';
import { Loading, LoadFailed } from '../ui';
import { useLoad } from '../useLoad';

/** Where an event is in its life in the app. */
export function stateOf(event: FeaturedEvent, now = new Date()): [string, string] {
  if (event.status === 'draft') return ['draft', 'Draft'];
  if (new Date(event.feature_until) <= now) return ['cancelled', 'Over'];
  if (new Date(event.feature_from) > now) return ['scheduled', 'Upcoming'];
  return ['sent', 'In the app now'];
}

export function Events() {
  const { data, error, reload } = useLoad<{ items: FeaturedEvent[] }>(
    (signal) => api('/admin/events', { signal }),
    'events',
  );
  return (
    <>
      <div className="head">
        <h1>Featured events</h1>
        <Link className="button button-main" to="/events/new">
          New event
        </Link>
      </div>
      {error && !data && <LoadFailed message={error} retry={reload} />}
      {!data && !error && <Loading what="events" />}
      {data && data.items.length === 0 && (
        <div className="card empty">
          <p>No events yet. One you publish shows on Home and Campus until its window closes.</p>
        </div>
      )}
      {data && data.items.length > 0 && (
        <ul className="card rows">
          {data.items.map((event) => {
            const [look, text] = stateOf(event);
            return (
              <li key={event.id}>
                <Link to={`/events/${event.id}`} className="row row-event">
                  {event.image_url ? (
                    <img src={event.image_url} alt="" loading="lazy" />
                  ) : (
                    <span className="no-image">No image</span>
                  )}
                  <span className="row-title">
                    <strong>{event.title}</strong>
                    <span className="badges">
                      <span className={`badge badge-${look}`}>{text}</span>
                    </span>
                  </span>
                  <span>
                    {formatTime(event.starts_at)}
                    <small>{event.venue ?? 'No venue'}</small>
                  </span>
                  <span>
                    Position {event.rank}
                    <small>
                      Shown {formatTime(event.feature_from)} to {formatTime(event.feature_until)}
                    </small>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
