import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HashRouter } from 'react-router';
import { App } from './App';
import type { Announcement, FeaturedEvent, Me, Sponsor } from './api';
import { SessionProvider } from './session';
import { ToastProvider } from './ui';

const ROBOTICS = { id: 's1', name: 'Robotics Society', logo_url: null };
const ADMIN: Me = {
  email: 'omni@gmail.com',
  name: 'Asha',
  role: 'admin',
  society: null,
  pushes_per_day: null,
  pushes_left_today: null,
};
const SOCIETY: Me = {
  email: 'robotics@gmail.com',
  name: 'Ravi',
  role: 'society_admin',
  society: ROBOTICS,
  pushes_per_day: 2,
  pushes_left_today: 2,
};

const post = (over: Partial<Announcement> = {}): Announcement => ({
  id: 'a1',
  title: 'Library open late',
  body: 'Till 2 am.',
  link: null,
  audience: { type: 'all' },
  send_push: true,
  show_in_buzz: true,
  author_email: 'omni@gmail.com',
  author_name: 'Asha',
  society: null,
  audience_society_name: null,
  status: 'sent',
  scheduled_at: '2026-12-11T10:00:00Z',
  sent_at: '2026-12-11T10:00:00Z',
  hidden_at: null,
  success_count: 5,
  failure_count: 1,
  created_at: '2026-12-11T09:00:00Z',
  updated_at: '2026-12-11T10:00:00Z',
  ...over,
});

type Call = { method: string; path: string; body: unknown };
type Answer = unknown | ((call: Call) => unknown);

/** A pretend server: what it was asked, and what it says back. An answer of
 * `[status, body]` is an error. */
let calls: Call[];
let answers: Record<string, Answer>;

beforeEach(() => {
  calls = [];
  answers = {
    'POST /admin/audience/estimate': { students: 41, devices: 30, unknown: 0 },
    'GET /admin/audience/options': {
      branches: ['CSE', 'IT'],
      years: [1, 2, 3, 4],
      sections: [{ code: 'CS12', year: 3, branch: 'CSE' }],
    },
    'GET /admin/societies': {
      items: [{ ...ROBOTICS, category: 'technology', description: null, active: true, followers: 12 }],
    },
    'GET /admin/roles': { items: [] },
    'GET /admin/events': { items: [] },
    'GET /admin/sponsors': { items: [] },
    'GET /admin/announcements': { items: [], next_cursor: null },
  };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = url.replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '');
    const call = {
      method: init.method ?? 'GET',
      path,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
    };
    calls.push(call);
    const found = answers[`${call.method} ${path}`];
    if (found === undefined) throw new Error(`no answer for ${call.method} ${path}`);
    const value = await (typeof found === 'function' ? found(call) : found);
    const [status, body] = Array.isArray(value) ? value : [200, value];
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
});

afterEach(() => vi.unstubAllGlobals());

const sent = (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key);

function open(me: Me | null, path = '/announcements') {
  if (me) {
    answers['GET /admin/me'] ??= me;
    sessionStorage.setItem(
      'omni-admin.session',
      JSON.stringify({
        token: 't',
        expires_at: new Date(Date.now() + 3_600_000).toISOString(),
        me,
      }),
    );
  }
  window.location.hash = `#${path}`;
  render(
    <SessionProvider>
      <ToastProvider>
        <HashRouter>
          <App />
        </HashRouter>
      </ToastProvider>
    </SessionProvider>,
  );
  return userEvent.setup();
}

async function write(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Title'), 'Workshop on Friday');
  await user.type(screen.getByLabelText('Message'), 'Bring a laptop.');
}

describe('who sees what', () => {
  it('asks for a sign-in when nobody is signed in', () => {
    open(null);
    expect(screen.getByRole('heading', { name: 'Omni admin' })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('gives an Omni admin every screen', async () => {
    open(ADMIN);
    const nav = await screen.findByRole('navigation');
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Announcements',
      'Events',
      'Sponsors',
      'Societies',
    ]);
  });

  it('gives a society admin announcements only, with the pushes left', async () => {
    open(SOCIETY, '/societies');
    expect(await screen.findByRole('heading', { name: 'Announcements' })).toBeInTheDocument();
    expect(screen.getByText('2 of 2 pushes left today')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(sent('GET /admin/societies')).toEqual([]);
  });

  it('shows no access once the role is gone', async () => {
    const gone = [403, { error: { code: 'no_access', message: 'No access' } }];
    answers['GET /admin/me'] = gone;
    answers['GET /admin/announcements'] = gone;
    open(SOCIETY);
    expect(await screen.findByRole('heading', { name: 'No access' })).toBeInTheDocument();
    expect(sessionStorage.getItem('omni-admin.session')).toBeNull();
  });

  it('asks for a new sign-in when the session has ended', async () => {
    const ended = [401, { error: { code: 'token_expired', message: 'Expired' } }];
    answers['GET /admin/me'] = ended;
    answers['GET /admin/announcements'] = ended;
    open(ADMIN);
    expect(await screen.findByText(/Your session ended/)).toBeInTheDocument();
  });
});

describe('proving who you are', () => {
  it('ends the session on the server when signing out', async () => {
    answers['DELETE /admin/session'] = [204, null];
    const user = open(ADMIN);
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('heading', { name: 'Omni admin' })).toBeInTheDocument();
    expect(sent('DELETE /admin/session')).toHaveLength(1);
    expect(sessionStorage.getItem('omni-admin.session')).toBeNull();
  });

  it('asks for Google again when the server does, then sends with the new token', async () => {
    // The button itself is Google's; this stands in for pressing it.
    let press: (response: { credential: string }) => void = () => {};
    let hint: string | undefined;
    vi.stubGlobal('google', {
      accounts: {
        id: {
          initialize: (o: { callback: typeof press; login_hint?: string }) => {
            press = o.callback;
            hint = o.login_hint;
          },
          renderButton: () => {},
          disableAutoSelect: () => {},
        },
      },
    });
    let confirmed = false;
    answers['POST /admin/announcements'] = post({ id: 'n1', status: 'draft' });
    answers['PATCH /admin/announcements/n1'] = post({ id: 'n1', status: 'draft' });
    answers['POST /admin/announcements/n1/publish'] = () =>
      confirmed
        ? post({ id: 'n1', status: 'sending' })
        : [403, { error: { code: 'confirm_identity', message: 'Confirm' } }];
    answers['POST /admin/session/confirm'] = () => {
      confirmed = true;
      const expires_at = new Date(Date.now() + 3_600_000).toISOString();
      return { token: 'new-token', expires_at, me: ADMIN };
    };
    const user = open(ADMIN, '/announcements/new');
    await write(user);
    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    const send = await screen.findByRole('button', { name: 'Send now' });
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);
    expect(await screen.findByText(/Confirm it’s you and this goes ahead/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send now' })).toBeNull();
    await waitFor(() => expect(hint).toBe('omni@gmail.com'));

    press({ credential: 'google-proof' });
    expect(await screen.findByText('Sending now')).toBeInTheDocument();
    expect(sent('POST /admin/session/confirm')[0]?.body).toEqual({ id_token: 'google-proof' });
    expect(sent('POST /admin/announcements')).toHaveLength(1);
    expect(sessionStorage.getItem('omni-admin.session')).toContain('new-token');
  });
});

describe('announcements', () => {
  it('lists status, author, audience, time in India and delivery', async () => {
    answers['GET /admin/announcements'] = { items: [post()], next_cursor: null };
    open(ADMIN);
    const row = await screen.findByRole('link', { name: /Library open late/ });
    expect(row).toHaveTextContent('Sent');
    expect(row).toHaveTextContent('Omni, Asha');
    expect(row).toHaveTextContent('Everyone');
    expect(row).toHaveTextContent(/Sent 11 Dec.*3:30 pm/);
    expect(row).toHaveTextContent('5 phones got it, 1 didn’t');
  });

  it('repeats the audience and reach, then sends once however often it is clicked', async () => {
    let finish = () => {};
    const wait = new Promise<void>((resolve) => (finish = resolve));
    answers['POST /admin/announcements'] = post({ id: 'n1', status: 'draft', sent_at: null });
    answers['POST /admin/announcements/n1/publish'] = async () => {
      await wait;
      return post({ id: 'n1', status: 'sending' });
    };
    const user = open(ADMIN, '/announcements/new');
    await write(user);
    await user.click(screen.getByRole('checkbox', { name: /^Push/ }));
    await user.click(screen.getByRole('button', { name: 'Review and send' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('AudienceEveryone');
    expect(
      await within(dialog).findByText('30 phones will get a push, and 41 students can see it in Buzz.'),
    ).toBeInTheDocument();
    expect(sent('POST /admin/announcements')).toEqual([]);

    const button = within(dialog).getByRole('button', { name: 'Send now' });
    await user.dblClick(button);
    expect(button).toBeDisabled();
    await user.click(button);
    finish();
    expect(await screen.findByText('Sending now')).toBeInTheDocument();
    expect(sent('POST /admin/announcements').map((c) => c.body)).toEqual([
      {
        title: 'Workshop on Friday',
        body: 'Bring a laptop.',
        link: null,
        audience: { type: 'all' },
        send_push: true,
        show_in_buzz: true,
      },
    ]);
    expect(sent('POST /admin/announcements/n1/publish')).toHaveLength(1);
  });

  it('retries a failed send on the same post instead of making a second one', async () => {
    let tries = 0;
    answers['POST /admin/announcements'] = post({ id: 'n1', status: 'draft' });
    answers['PATCH /admin/announcements/n1'] = post({ id: 'n1', status: 'draft' });
    answers['POST /admin/announcements/n1/publish'] = () =>
      tries++ ? post({ id: 'n1' }) : [500, { error: { code: 'server_error', message: 'Broke' } }];
    const user = open(ADMIN, '/announcements/new');
    await write(user);
    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    const send = await screen.findByRole('button', { name: 'Send now' });
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);
    expect(await screen.findByText('Broke')).toBeInTheDocument();
    await user.click(send);
    expect(await screen.findByText('Sending now')).toBeInTheDocument();
    expect(sent('POST /admin/announcements')).toHaveLength(1);
  });

  it('sends a time typed in India time as UTC', async () => {
    answers['POST /admin/announcements'] = post({ id: 'n1', status: 'draft' });
    answers['POST /admin/announcements/n1/publish'] = post({ id: 'n1', status: 'scheduled' });
    const user = open(ADMIN, '/announcements/new');
    await write(user);
    await user.click(screen.getByRole('radio', { name: 'Later' }));
    const time = screen.getByLabelText('Date and time');
    const year = new Date().getFullYear() + 1;
    await user.clear(time);
    await user.type(time, `${year}-01-15T18:30`);
    await user.click(screen.getByRole('button', { name: 'Review and schedule' }));
    const schedule = await screen.findByRole('button', { name: 'Schedule' });
    await waitFor(() => expect(schedule).toBeEnabled());
    await user.click(schedule);
    await waitFor(() =>
      expect(sent('POST /admin/announcements/n1/publish')[0]?.body).toEqual({
        scheduled_at: `${year}-01-15T13:00:00.000Z`,
      }),
    );
  });

  it('gives a society admin no audience to pick, only their followers', async () => {
    const user = open(SOCIETY, '/announcements/new');
    await write(user);
    expect(screen.getByText('Students who joined or follow Robotics Society.')).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Everyone' })).toBeNull();
    await waitFor(() =>
      expect(sent('POST /admin/audience/estimate')[0]?.body).toEqual({
        audience: { type: 'society', society_id: 's1' },
      }),
    );
  });

  it('stops a society admin’s third push of the day before the review', async () => {
    const user = open({ ...SOCIETY, pushes_left_today: 0 }, '/announcements/new');
    await write(user);
    await user.click(screen.getByRole('checkbox', { name: /^Push/ }));
    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    expect(await screen.findByText(/No pushes left today/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('won’t send an empty post, or one over the limits', async () => {
    const user = open(ADMIN, '/announcements/new');
    await user.click(await screen.findByRole('button', { name: 'Review and send' }));
    expect(screen.getByText('Write a title.')).toBeInTheDocument();
    // Each message goes as soon as its field is right; the others stay.
    await user.type(screen.getByLabelText('Title'), 'x');
    expect(screen.queryByText('Write a title.')).toBeNull();
    expect(screen.getByText('Write what students need to know.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Title'), 'x'.repeat(65));
    expect(screen.getByText('Keep it to 65 characters.')).toBeInTheDocument();
  });

  it('deletes a draft after a confirm', async () => {
    const draft = post({ status: 'draft', scheduled_at: null, sent_at: null });
    answers['GET /admin/announcements/a1'] = draft;
    answers['DELETE /admin/announcements/a1'] = [204, null];
    const user = open(ADMIN, '/announcements/a1');
    await user.click(await screen.findByRole('button', { name: 'Delete draft' }));
    expect(sent('DELETE /admin/announcements/a1')).toHaveLength(0);
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete draft' }));
    expect(await screen.findByText('Draft deleted')).toBeInTheDocument();
    expect(sent('DELETE /admin/announcements/a1')).toHaveLength(1);
    expect(sent('POST /admin/announcements/a1/cancel')).toHaveLength(0);
  });

  it('wants a choice before aiming at some students', async () => {
    const user = open(ADMIN, '/announcements/new');
    await write(user);
    await user.click(screen.getByRole('radio', { name: 'Some students' }));
    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    expect(screen.getByText(/Pick at least one branch/)).toBeInTheDocument();
    await user.click(await screen.findByRole('checkbox', { name: '3rd year' }));
    await user.click(screen.getByRole('checkbox', { name: 'CSE' }));
    await user.click(screen.getByRole('button', { name: 'Review and send' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('CSE, 3rd year');
  });
});

describe('events and societies', () => {
  it('drops each event problem once it is fixed', async () => {
    const user = open(ADMIN, '/events/new');
    await user.click(await screen.findByRole('button', { name: 'Save draft' }));
    expect(screen.getByText('Name the event.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Name'), 'KIIT Fest');
    expect(screen.queryByText('Name the event.')).toBeNull();
    expect(screen.getByText('Pick when it starts.')).toBeInTheDocument();
  });

  it('saves a featured event with its window in UTC', async () => {
    answers['POST /admin/events'] = {} as FeaturedEvent;
    const user = open(ADMIN, '/events/new');
    await user.type(await screen.findByLabelText('Name'), 'KIIT Fest');
    await user.type(screen.getByLabelText('Starts'), '2027-01-15T10:00');
    await user.type(screen.getByLabelText('Show until'), '2027-01-17T22:00');
    await user.click(screen.getByRole('radio', { name: 'Published' }));
    await user.click(screen.getByRole('button', { name: 'Publish event' }));
    await waitFor(() =>
      expect(sent('POST /admin/events')[0]?.body).toMatchObject({
        title: 'KIIT Fest',
        starts_at: '2027-01-15T04:30:00.000Z',
        feature_until: '2027-01-17T16:30:00.000Z',
        rank: 1,
        status: 'published',
      }),
    );
  });

  it('gives a society admin access by email, and takes it away after a confirm', async () => {
    const role = {
      id: 'r1',
      email: 'ravi@gmail.com',
      role: 'society_admin',
      society: ROBOTICS,
      active: true,
      created_at: '2026-12-11T09:00:00Z',
    };
    answers['POST /admin/roles'] = () => {
      answers['GET /admin/roles'] = { items: [role] };
      return role;
    };
    answers['PATCH /admin/roles/r1'] = { ...role, active: false };
    const user = open(ADMIN, '/societies');
    await user.click(await screen.findByRole('button', { name: 'Add an admin' }));
    await user.type(screen.getByLabelText('Admin’s email'), 'Ravi@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Give access' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('ravi@gmail.com will be able to send announcements');
    expect(sent('POST /admin/roles')).toEqual([]);
    await user.click(within(dialog).getByRole('button', { name: 'Give access' }));
    expect(sent('POST /admin/roles')[0]?.body).toEqual({
      email: 'ravi@gmail.com',
      society_id: 's1',
    });

    await user.click(await screen.findByRole('button', { name: 'Remove ravi@gmail.com' }));
    expect(sent('PATCH /admin/roles/r1')).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Remove admin' }));
    await waitFor(() => expect(sent('PATCH /admin/roles/r1')[0]?.body).toEqual({ active: false }));
  });
});

describe('sponsor posters', () => {
  const GIF_KEY = `sponsors/${'a'.repeat(32)}.gif`;
  const poster = (over: Partial<Sponsor> = {}): Sponsor => ({
    id: 'p1',
    title: 'Campus Cafe',
    image_key: null,
    image_url: null,
    target_url: null,
    starts_at: new Date(Date.now() - 86_400_000).toISOString(),
    ends_at: new Date(Date.now() + 86_400_000).toISOString(),
    is_active: true,
    priority: 0,
    ...over,
  });
  const file = (name: string, type: string, size = 100) =>
    new File([new Uint8Array(size)], name, { type });
  const pick = (label: string, f: File) =>
    fireEvent.change(screen.getByLabelText(label), { target: { files: [f] } });

  beforeEach(() => {
    // jsdom has no object URLs; the form uses one to preview the file.
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('uploads a GIF for a poster and saves it with its window in UTC', async () => {
    answers['POST /admin/uploads'] = {
      key: GIF_KEY,
      upload_url: 'https://r2.test/put/gif',
      content_type: 'image/gif',
      expires_at: '2027-01-01T00:00:00Z',
      image_url: `https://img.test/${GIF_KEY}`,
    };
    answers['PUT /put/gif'] = {};
    answers['POST /admin/sponsors'] = {} as Sponsor;
    const user = open(ADMIN, '/sponsors/new');
    await user.type(await screen.findByLabelText('Name'), 'Campus Cafe');
    await user.type(screen.getByLabelText('Link (optional)'), 'https://example.com/cafe');
    await user.type(screen.getByLabelText('Show until'), '2027-01-17T22:00');
    const gif = file('promo.gif', 'image/gif', 3000);
    pick('Choose an image or GIF', gif);

    expect(await screen.findByAltText('The poster’s image')).toHaveAttribute('src', 'blob:preview');
    // The server is told it is for a poster, which is what lets a GIF through,
    // and the file goes straight to storage with the type it was signed for.
    expect(sent('POST /admin/uploads')[0]?.body).toEqual({
      content_type: 'image/gif',
      size: 3000,
      purpose: 'sponsor',
    });
    expect(sent('PUT /put/gif')[0]?.body).toBe(gif);

    await user.click(screen.getByRole('button', { name: 'Add poster' }));
    await waitFor(() =>
      expect(sent('POST /admin/sponsors')[0]?.body).toMatchObject({
        title: 'Campus Cafe',
        image_key: GIF_KEY,
        target_url: 'https://example.com/cafe',
        ends_at: '2027-01-17T16:30:00.000Z',
        priority: 0,
        is_active: true,
      }),
    );
  });

  it('stops a file that is not an image, or is over 5 MB, before asking the server', async () => {
    open(ADMIN, '/sponsors/new');
    await screen.findByLabelText('Name');
    pick('Choose an image or GIF', file('notes.txt', 'text/plain'));
    expect(await screen.findByText('Use a JPEG, PNG, WebP or GIF image.')).toBeInTheDocument();
    pick('Choose an image or GIF', file('huge.gif', 'image/gif', 5 * 1024 * 1024 + 1));
    expect(await screen.findByText(/^Use an image under 5 MB/)).toBeInTheDocument();
    expect(sent('POST /admin/uploads')).toEqual([]);
  });

  it('keeps an event’s upload as it was: no GIF, and no purpose sent', async () => {
    answers['POST /admin/uploads'] = {
      key: `events/${'b'.repeat(32)}.png`,
      upload_url: 'https://r2.test/put/png',
      content_type: 'image/png',
      expires_at: '2027-01-01T00:00:00Z',
      image_url: 'https://img.test/e.png',
    };
    answers['PUT /put/png'] = {};
    open(ADMIN, '/events/new');
    await screen.findByLabelText('Name');
    pick('Choose an image', file('poster.gif', 'image/gif'));
    expect(await screen.findByText('Use a JPEG, PNG or WebP image.')).toBeInTheDocument();
    expect(sent('POST /admin/uploads')).toEqual([]);

    pick('Choose an image', file('poster.png', 'image/png', 500));
    await waitFor(() => expect(sent('POST /admin/uploads')).toHaveLength(1));
    // An older server refuses fields it doesn't know, so none is added.
    expect(sent('POST /admin/uploads')[0]?.body).toEqual({ content_type: 'image/png', size: 500 });
  });

  it('shows where each poster is in its life', async () => {
    const day = 86_400_000;
    answers['GET /admin/sponsors'] = {
      items: [
        poster({ id: 'p1', title: 'Live one', image_key: GIF_KEY, image_url: 'https://img.test/a.gif' }),
        poster({ id: 'p2', title: 'Pulled one', is_active: false }),
        poster({
          id: 'p3',
          title: 'Old one',
          starts_at: new Date(Date.now() - 3 * day).toISOString(),
          ends_at: new Date(Date.now() - day).toISOString(),
        }),
        poster({
          id: 'p4',
          title: 'Next one',
          starts_at: new Date(Date.now() + day).toISOString(),
          ends_at: new Date(Date.now() + 3 * day).toISOString(),
        }),
      ],
    };
    open(ADMIN, '/sponsors');
    const rows = await screen.findAllByRole('listitem');
    const text = (i: number) => rows[i]?.textContent ?? '';
    expect(text(0)).toContain('In the app now');
    expect(text(0)).toContain('GIF');
    expect(text(1)).toContain('Switched off');
    expect(text(2)).toContain('Over');
    expect(text(3)).toContain('Upcoming');
  });

  it('switches a poster off, and deletes it only after a confirm', async () => {
    answers['GET /admin/sponsors'] = { items: [poster()] };
    answers['PATCH /admin/sponsors/p1'] = {} as Sponsor;
    answers['DELETE /admin/sponsors/p1'] = [204, null];
    const user = open(ADMIN, '/sponsors/p1');
    await user.click(await screen.findByRole('checkbox', { name: /Show it/ }));
    await user.click(screen.getByRole('button', { name: 'Save poster' }));
    await waitFor(() =>
      expect(sent('PATCH /admin/sponsors/p1')[0]?.body).toMatchObject({ is_active: false }),
    );

    await user.click(await screen.findByRole('link', { name: /Campus Cafe/ }));
    await user.click(await screen.findByRole('button', { name: 'Delete poster' }));
    expect(sent('DELETE /admin/sponsors/p1')).toEqual([]);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete poster' }));
    await waitFor(() => expect(sent('DELETE /admin/sponsors/p1')).toHaveLength(1));
  });

  it('keeps a society admin out of the sponsors screens', async () => {
    open(SOCIETY, '/sponsors');
    expect(await screen.findByRole('heading', { name: 'Announcements' })).toBeInTheDocument();
    expect(sent('GET /admin/sponsors')).toEqual([]);
  });
});
