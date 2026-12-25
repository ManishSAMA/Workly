/** A failed first refresh must not look like "signed out": that would throw people out on a bad network. */
import { afterEach, expect, it, vi } from "vitest";
import { refreshSession } from "./refresh";
import { sessionStore } from "./session-store";

afterEach(() => vi.unstubAllGlobals());

it("keeps trying possible when the server cannot be reached", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  await refreshSession();
  expect(sessionStore.getState().status).toBe("unreachable");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
  await refreshSession();
  expect(sessionStore.getState().status).toBe("unreachable");
});

it("signs out when the server says that the session ended", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
  await refreshSession();
  expect(sessionStore.getState().status).toBe("signed-out");
});
