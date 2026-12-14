import { Link } from 'react-router';
import { api, type Sponsor } from '../api';
import { formatTime } from '../time';
import { Loading, LoadFailed } from '../ui';
import { useLoad } from '../useLoad';

/** Where a poster is in its life in the app. */
export function stateOf(poster: Sponsor, now = new Date()): [string, string] {
  if (!poster.is_active) return ['draft', 'Switched off'];
  if (new Date(poster.ends_at) < now) return ['cancelled', 'Over'];
  if (new Date(poster.starts_at) > now) return ['scheduled', 'Upcoming'];
  return ['sent', 'In the app now'];
}

export function Sponsors() {
  const { data, error, reload } = useLoad<{ items: Sponsor[] }>(
    (signal) => api('/admin/sponsors', { signal }),
    'sponsors',
  );
  return (
    <>
      <div className="head">
        <h1>Sponsor posters</h1>
        <Link className="button button-main" to="/sponsors/new">
          New poster
        </Link>
      </div>
      {error && !data && <LoadFailed message={error} retry={reload} />}
      {!data && !error && <Loading what="sponsor posters" />}
      {data && data.items.length === 0 && (
        <div className="card empty">
          <p>
            No posters yet. One you add shows in the Sponsors slot on students’ Home until its
            window closes. Images and GIFs both work.
          </p>
        </div>
      )}
      {data && data.items.length > 0 && (
        <ul className="card rows">
          {data.items.map((poster) => {
            const [look, text] = stateOf(poster);
            return (
              <li key={poster.id}>
                <Link to={`/sponsors/${poster.id}`} className="row row-event">
                  {poster.image_url ? (
                    <img src={poster.image_url} alt="" loading="lazy" />
                  ) : (
                    <span className="no-image">No image</span>
                  )}
                  <span className="row-title">
                    <strong>{poster.title}</strong>
                    <span className="badges">
                      <span className={`badge badge-${look}`}>{text}</span>
                      {poster.image_key?.endsWith('.gif') && (
                        <span className="badge badge-draft">GIF</span>
                      )}
                    </span>
                  </span>
                  <span>
                    Priority {poster.priority}
                    <small>Higher is shown first</small>
                  </span>
                  <span>
                    Shown {formatTime(poster.starts_at)}
                    <small>until {formatTime(poster.ends_at)}</small>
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
