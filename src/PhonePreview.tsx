import mark from './omni-mark-small.svg';

/** How the post looks on a student's phone: the push on the lock screen, and
 * the item in Buzz. */
export function PhonePreview({
  title,
  body,
  link,
  source,
  push,
  buzz,
}: {
  title: string;
  body: string;
  link: string | null;
  source: string;
  push: boolean;
  buzz: boolean;
}) {
  const shownTitle = title.trim() || 'Title';
  const shownBody = body.trim() || 'What students need to know';
  const blank = { title: !title.trim(), body: !body.trim() };
  return (
    <figure className="phone">
      <figcaption>On a student’s phone</figcaption>
      <div className="phone-screen">
        {push && (
          <div className="phone-push">
            <p>
              <img src={mark} alt="" width="20" height="20" />
              Omni <span>now</span>
            </p>
            <strong className={blank.title ? 'ghost' : ''}>{shownTitle}</strong>
            <p className={blank.body ? 'ghost' : ''}>{shownBody}</p>
          </div>
        )}
        {buzz && (
          <div className="phone-buzz">
            <p>Buzz</p>
            <article>
              <span>{source}</span>
              <strong className={blank.title ? 'ghost' : ''}>{shownTitle}</strong>
              <p className={blank.body ? 'ghost' : ''}>{shownBody}</p>
              {link && <p className="phone-link">{link.replace(/^https:\/\//, '')}</p>}
            </article>
          </div>
        )}
        {!push && !buzz && <p className="phone-none">Turn on push or Buzz to send this.</p>}
      </div>
    </figure>
  );
}
