import { formatTime, fromInput, inHours, sameDay, toInput } from './time';

it('reads what was typed as India time', () => {
  expect(fromInput('2026-12-14T18:30')).toBe('2026-12-14T13:00:00.000Z');
  expect(fromInput('2026-12-14T02:00')).toBe('2026-12-13T20:30:00.000Z');
  expect(fromInput('')).toBeNull();
  expect(fromInput('2026-99-99T18:30')).toBeNull();
});

it('gives back the same value it was given', () => {
  expect(toInput(fromInput('2026-12-14T00:05'))).toBe('2026-12-14T00:05');
  expect(toInput(null)).toBe('');
});

it('shows India time, with the year only when it differs', () => {
  const now = new Date('2026-12-12T00:00:00Z');
  expect(formatTime('2026-12-14T13:00:00Z', now)).toMatch(/^14 Dec, 6:30.pm$/);
  expect(formatTime('2026-12-31T20:00:00Z', now)).toMatch(/^1 Jan 2027, 1:30.am$/);
});

it('turns the day over at midnight in India', () => {
  expect(sameDay('2026-12-11T18:29:00Z', '2026-12-11T18:31:00Z')).toBe(false);
  expect(sameDay('2026-12-11T18:31:00Z', '2026-12-12T18:29:00Z')).toBe(true);
});

it('starts a form on the hour', () => {
  expect(inHours(2, new Date('2026-12-12T04:10:00Z'))).toBe('2026-12-12T11:00');
});
