import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchRole, InvalidPasswordError, loginErrorMessage } from "../auth";
import { fetchPinewoodAPI } from "../api";
import {
  clearSessionPassword,
  getSessionPassword,
  setSessionPassword,
} from "@/lib/auth/session";

/** Minimal in-memory Storage, since these tests run in Node. */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("window", {
    localStorage: memoryStorage(),
    sessionStorage: memoryStorage(),
  });
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const sentAuthorization = () =>
  (fetchMock.mock.calls[0][1]?.headers as Record<string, string>)
    .Authorization;

describe("session password storage", () => {
  it("keeps the organizer password only for this tab", () => {
    setSessionPassword("org-pw", "organizer");
    expect(window.sessionStorage.getItem("organizer_password")).toBe("org-pw");
    expect(window.localStorage.length).toBe(0);
    expect(getSessionPassword()).toBe("org-pw");
  });

  it("keeps the participant password across browser restarts", () => {
    setSessionPassword("part-pw", "participant");
    expect(window.localStorage.getItem("shared_password")).toBe("part-pw");
    expect(window.sessionStorage.length).toBe(0);
    expect(getSessionPassword()).toBe("part-pw");
  });

  it("forgets the other role's password when switching", () => {
    setSessionPassword("part-pw", "participant");
    setSessionPassword("org-pw", "organizer");
    expect(window.localStorage.length).toBe(0);
    setSessionPassword("part-pw", "participant");
    expect(window.sessionStorage.length).toBe(0);
  });

  it("logs out of both", () => {
    setSessionPassword("org-pw", "organizer");
    clearSessionPassword();
    expect(getSessionPassword()).toBeNull();
  });
});

describe("fetchPinewoodAPI", () => {
  it("sends the saved password as the bearer token", async () => {
    setSessionPassword("part-pw", "participant");
    fetchMock.mockResolvedValue(new Response("[]"));
    await fetchPinewoodAPI("/api/racer");
    expect(sentAuthorization()).toBe("Bearer part-pw");
  });

  it("sends no token when logged out", async () => {
    fetchMock.mockResolvedValue(new Response("[]"));
    await fetchPinewoodAPI("/api/racer");
    expect(sentAuthorization()).toBeUndefined();
  });
});

describe("fetchRole", () => {
  it("checks a typed password and returns the server's role", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ role: "organizer" })));
    await expect(fetchRole("typed-pw")).resolves.toBe("organizer");
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/auth\/me$/);
    expect(sentAuthorization()).toBe("Bearer typed-pw");
  });

  it("reports a wrong password", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(fetchRole("nope")).rejects.toBeInstanceOf(InvalidPasswordError);
  });

  it("accepts a password when the server works, whatever the data", async () => {
    // The old login check failed with zero racers (#126); this one never
    // looks at racers.
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ role: "participant" })));
    await expect(fetchRole("pw")).resolves.toBe("participant");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("login error messages (#126)", () => {
  async function messageFor(result: () => Promise<Response>) {
    fetchMock.mockImplementation(result);
    try {
      await fetchRole("pw");
    } catch (e) {
      return loginErrorMessage(e);
    }
    throw new Error("expected fetchRole to fail");
  }

  it("says the password is wrong only for a 401", async () => {
    expect(await messageFor(async () => new Response("{}", { status: 401 }))).toBe(
      "Incorrect password",
    );
  });

  it("says the server can't be reached when it's stopped", async () => {
    expect(
      await messageFor(() => Promise.reject(new TypeError("Failed to fetch"))),
    ).toBe("Can't reach the server. Try again.");
  });

  it("says the server can't be reached on a server error", async () => {
    expect(await messageFor(async () => new Response("{}", { status: 500 }))).toBe(
      "Can't reach the server. Try again.",
    );
  });
});
