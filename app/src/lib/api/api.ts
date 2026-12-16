import { DERBY_API_URL } from "../config/apiConfig";
import { getSessionPassword } from "@/lib/auth/session";

export async function fetchPinewoodAPI(path: string, options: RequestInit = {}) {
  // The password typed at login is the bearer token. There's deliberately no
  // fallback token built into the app: anything in NEXT_PUBLIC_* ships to every
  // browser. A caller may pass its own Authorization header (login does).
  const sessionPassword = getSessionPassword();
  const headers = {
    ...(sessionPassword ? { Authorization: `Bearer ${sessionPassword}` } : {}),
    ...(options.headers || {}),
    // A file upload (FormData) needs the browser to set its own multipart
    // Content-Type, including the boundary.
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
  };
  const url = `${DERBY_API_URL}${path}`;
  const res = await fetch(url, { ...options, headers });
  return res;
}
