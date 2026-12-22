export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/** An error from the API, with per-field messages when the input was invalid. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

/**
 * Validation errors arrive as ["email: Enter a valid email address", ...].
 * Turns them into { email: "Enter a valid email address" } for the form.
 */
function parseError(status: number, body: unknown): ApiError {
  const raw = (body as { message?: unknown })?.message;
  const messages = Array.isArray(raw) ? raw.map(String) : raw ? [String(raw)] : [];
  const fieldErrors: Record<string, string> = {};
  for (const m of messages) {
    const i = m.indexOf(': ');
    if (i > 0) {
      const field = m.slice(0, i).split('.')[0];
      fieldErrors[field] ??= m.slice(i + 2);
    }
  }
  const message =
    status === 429
      ? 'Too many attempts. Please wait a minute and try again.'
      : messages.length && Object.keys(fieldErrors).length === 0
        ? messages[0]
        : status >= 500
          ? 'Something went wrong on our side. Please try again.'
          : 'Please fix the highlighted fields.';
  return new ApiError(status, message, fieldErrors);
}

export async function apiFetch<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: {
        ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the BloodLink server. Is the API running?');
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw parseError(res.status, body);
  return body as T;
}

/** "+923001234567" → "0300 1234567", the way people in Pakistan write it. */
export function formatPhone(phone: string): string {
  const local = phone.startsWith('+92') ? `0${phone.slice(3)}` : phone;
  return /^\d{11}$/.test(local) ? `${local.slice(0, 4)} ${local.slice(4)}` : phone;
}
