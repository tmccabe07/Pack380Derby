import { fetchPinewoodAPI } from "./api";
import { errorFromResponse } from "./errors";

export type Role = "organizer" | "participant";

/** Thrown when the server rejects the password (401). */
export class InvalidPasswordError extends Error {
  constructor() {
    super("Incorrect password");
  }
}

/**
 * Asks the server which role a password has. With no password, uses the one
 * saved at login. The server decides; the app only uses the answer to show or
 * hide organizer controls.
 */
export async function fetchRole(password?: string): Promise<Role> {
  const res = await fetchPinewoodAPI(
    "/api/auth/me",
    password ? { headers: { Authorization: `Bearer ${password}` } } : {},
  );
  if (res.status === 401) throw new InvalidPasswordError();
  if (!res.ok) throw await errorFromResponse(res, "Failed to check password");
  const body = (await res.json()) as { role: Role };
  return body.role;
}
