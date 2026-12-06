import type { Role } from "@/lib/api/auth";

// The password someone typed at login, sent as the API bearer token.
// The organizer password goes in sessionStorage so it's forgotten when the tab
// or browser closes (the check-in laptop may be shared). The participant
// password goes in localStorage so families on phones stay logged in; it's
// shared with everyone anyway.
const PARTICIPANT_KEY = "shared_password";
const ORGANIZER_KEY = "organizer_password";

export function getSessionPassword(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.sessionStorage.getItem(ORGANIZER_KEY) ||
    window.localStorage.getItem(PARTICIPANT_KEY)
  );
}

export function setSessionPassword(password: string, role: Role) {
  if (typeof window === "undefined") return;
  clearSessionPassword();
  if (role === "organizer") {
    window.sessionStorage.setItem(ORGANIZER_KEY, password);
  } else {
    window.localStorage.setItem(PARTICIPANT_KEY, password);
  }
}

export function clearSessionPassword() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ORGANIZER_KEY);
  window.localStorage.removeItem(PARTICIPANT_KEY);
}
