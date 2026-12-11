import type { Announcement, Audience, Reach } from './api';

const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th'];

export const yearName = (year: number) => `${ORDINAL[year] ?? year} year`;

function list(items: string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Who an audience is, in words: "CSE and IT, 3rd year, section CS12". */
export function describeAudience(audience: Audience, societyName?: string | null): string {
  if (audience.type === 'all') return 'Everyone';
  if (audience.type === 'society') return `${societyName ?? 'Society'} followers`;
  const parts = [
    list(audience.branches),
    audience.years.length
      ? `${list(audience.years.map((y) => ORDINAL[y] ?? String(y)))} year`
      : '',
    audience.sections.length
      ? `section${audience.sections.length > 1 ? 's' : ''} ${list(audience.sections)}`
      : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Everyone';
}

export const audienceOf = (a: Announcement) => describeAudience(a.audience, a.audience_society_name);

export const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

/** What a post will do: the line repeated before anything is sent. */
export function describeReach(
  reach: Reach,
  { send_push, show_in_buzz }: { send_push: boolean; show_in_buzz: boolean },
): string {
  const buzz = `${count(reach.students, 'student')} can see it in Buzz`;
  const push = `${count(reach.devices, 'phone')} will get a push`;
  if (send_push && show_in_buzz) return `${push}, and ${buzz}.`;
  return `${send_push ? push : buzz}.`;
}
