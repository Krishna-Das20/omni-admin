/** The Omni backend's /admin API: its shapes, and one function to call it. */

export type Society = { id: string; name: string; logo_url: string | null };

export type Me = {
  email: string;
  name: string | null;
  role: 'admin' | 'society_admin';
  society: Society | null;
  pushes_per_day: number | null;
  pushes_left_today: number | null;
};

export type Session = { token: string; expires_at: string; me: Me };

export type Filtered = {
  type: 'filtered';
  branches: string[];
  years: number[];
  sections: string[];
};
export type Audience = { type: 'all' } | Filtered | { type: 'society'; society_id: string };

export type Reach = { students: number; devices: number; unknown: number };

export type AudienceOptions = {
  branches: string[];
  years: number[];
  sections: { code: string; year: number; branch: string | null }[];
};

export type Status = 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed' | 'cancelled';

export type AnnouncementFields = {
  title: string;
  body: string;
  link: string | null;
  audience: Audience;
  send_push: boolean;
  show_in_buzz: boolean;
};

export type Announcement = AnnouncementFields & {
  id: string;
  author_email: string;
  author_name: string | null;
  society: Society | null;
  audience_society_name: string | null;
  status: Status;
  scheduled_at: string | null;
  sent_at: string | null;
  hidden_at: string | null;
  success_count: number;
  failure_count: number;
  created_at: string;
  updated_at: string;
};

export type EventFields = {
  title: string;
  description: string | null;
  venue: string | null;
  starts_at: string;
  ends_at: string | null;
  registration_url: string | null;
  image_key: string | null;
  feature_from: string;
  feature_until: string;
  rank: number;
  status: 'draft' | 'published';
  society_id: string | null;
};

export type FeaturedEvent = Omit<EventFields, 'society_id'> & {
  id: string;
  society: Society | null;
  image_url: string | null;
};

export type Upload = {
  key: string;
  upload_url: string;
  content_type: string;
  expires_at: string;
  image_url: string;
};

export type SponsorFields = {
  title: string;
  image_key: string | null;
  target_url: string | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  priority: number;
};

export type Sponsor = SponsorFields & {
  id: string;
  image_url: string | null;
};

/** What an uploaded image is for. A sponsor's may be a GIF, which the app plays. */
export type UploadPurpose = 'event' | 'sponsor';

export type AdminSociety = Society & {
  category: string | null;
  description: string | null;
  active: boolean;
  followers: number;
};

export type Role = {
  id: string;
  email: string;
  role: 'admin' | 'society_admin';
  society: Society | null;
  active: boolean;
  created_at: string;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const TIMEOUT_MS = 20_000;

let token: string | null = null;
let onSignedOut: (reason: 'expired' | 'no_access') => void = () => {};

export function setToken(next: string | null) {
  token = next;
}

/** Called when the server stops accepting this session. */
export function whenSignedOut(handler: typeof onSignedOut) {
  onSignedOut = handler;
}

type ErrorBody = {
  error?: { code?: string; message?: string; fields?: { field: string; reason: string }[] };
};

export async function api<T>(
  path: string,
  { method = 'GET', body, signal }: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const sentToken = token;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(API_URL + path, {
      method,
      headers: {
        ...(sentToken ? { Authorization: `Bearer ${sentToken}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      0,
      'offline',
      'Couldn’t reach Omni. Check your connection and try again.',
    );
  }
  if (response.ok) {
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
  const { error } = (await response.json().catch(() => ({}))) as ErrorBody;
  const code = error?.code ?? 'server_error';
  const field = error?.fields?.[0];
  const message = field
    ? `${field.field.replace(/_/g, ' ')}: ${field.reason.replace(/^Value error, /, '')}`
    : (error?.message ?? 'Something went wrong on the server. Try again.');
  // Only for the session the request was made with, not one signed in since.
  if (sentToken && sentToken === token) {
    if (response.status === 401) onSignedOut('expired');
    else if (code === 'no_access') onSignedOut('no_access');
  }
  throw new ApiError(response.status, code, message);
}

export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

/** Sends an image straight to storage and returns its key and address. */
export async function uploadImage(file: File, purpose: UploadPurpose = 'event'): Promise<Upload> {
  const upload = await api<Upload>('/admin/uploads', {
    method: 'POST',
    // Left out for an event's, so the panel still works with a server that
    // doesn't know sponsors yet.
    body: {
      content_type: file.type,
      size: file.size,
      ...(purpose === 'sponsor' ? { purpose } : {}),
    },
  });
  const sent = await fetch(upload.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': upload.content_type },
    body: file,
  }).catch(() => null);
  if (!sent?.ok) {
    throw new ApiError(sent?.status ?? 0, 'upload_failed', 'The image didn’t upload. Try again.');
  }
  return upload;
}
