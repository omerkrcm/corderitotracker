/**
 * fetch() + JSON parse that throws a readable Error on a non-2xx response,
 * instead of letting the caller treat a server error payload (e.g.
 * `{ error: "..." }`) as if it were real data — that silently crashes
 * whatever array/field access the caller does next.
 */
export async function fetchJSON<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      body && typeof body === "object" && typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return body as T;
}
