/**
 * Builds an Error from a failed response, using the server's message when it
 * sends one. The server writes these for volunteers (e.g. "Lane 6 isn't on a
 * 5-lane track...", "Racer with 12 does not exist."); request validation
 * errors arrive as an array.
 *
 * Server errors (5xx) always use the fallback: Nest's message for those is
 * just "Internal server error", which says less than the fallback does.
 */
export async function errorFromResponse(res: Response, fallback: string): Promise<Error> {
  if (res.status >= 500) return new Error(fallback);
  try {
    const body = await res.json();
    const message = Array.isArray(body?.message)
      ? [...new Set(body.message)].join(" ")
      : body?.message;
    if (typeof message === "string" && message.trim()) return new Error(message);
  } catch {
    // Not JSON: fall through to the generic message.
  }
  return new Error(fallback);
}
