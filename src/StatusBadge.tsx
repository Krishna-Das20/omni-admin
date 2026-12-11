import type { Announcement, Status } from './api';

const NAMES: Record<Status, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'Push failed',
  cancelled: 'Cancelled',
};

export function StatusBadge({ post }: { post: Announcement }) {
  return (
    <span className="badges">
      <span className={`badge badge-${post.status}`}>{NAMES[post.status]}</span>
      {post.hidden_at && post.show_in_buzz && (
        <span className="badge badge-cancelled">Hidden from Buzz</span>
      )}
    </span>
  );
}
