/** Times are typed and shown in India time, whatever the device is set to, and
 * sent as UTC. India has had one offset all year round since 1945. */

const ZONE = 'Asia/Kolkata';
const OFFSET = '+05:30';

const shown = new Intl.DateTimeFormat('en-IN', {
  timeZone: ZONE,
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const shownWithYear = new Intl.DateTimeFormat('en-IN', {
  timeZone: ZONE,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** A UTC time as an <input type="datetime-local"> value, in India time. */
export function toInput(iso: string | Date | null): string {
  if (!iso) return '';
  const p = Object.fromEntries(
    parts.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** What was typed in an <input type="datetime-local">, as UTC. */
export function fromInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const at = new Date(`${value.slice(0, 16)}:00${OFFSET}`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

/** "14 Dec, 6:30 pm", with the year when it isn't this one. */
export function formatTime(iso: string, now = new Date()): string {
  const sameYear = toInput(iso).slice(0, 4) === toInput(now).slice(0, 4);
  return (sameYear ? shown : shownWithYear).format(new Date(iso));
}

/** Whether two times fall on the same day in India. */
export function sameDay(a: string | Date, b: string | Date): boolean {
  return toInput(a).slice(0, 10) === toInput(b).slice(0, 10);
}

/** India time `hours` from now, on the hour: a starting value for a form. */
export function inHours(hours: number, now = new Date()): string {
  const at = new Date(now.getTime() + hours * 3_600_000);
  return `${toInput(at).slice(0, 13)}:00`;
}
