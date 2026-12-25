import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRefreshSignal, FORCE_MS, POLL_MS } from "../dataVersion";

describe("refresh signal (#89)", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  const setup = () => {
    const server = { version: "a", hidden: false };
    const fetchVersion = vi.fn(async () => server.version);
    const subscribe = createRefreshSignal({ fetchVersion, isHidden: () => server.hidden });
    return { server, fetchVersion, subscribe };
  };
  const tick = () => vi.advanceTimersByTimeAsync(POLL_MS);

  it("tells every listener once per change, with one request for all of them", async () => {
    const { server, fetchVersion, subscribe } = setup();
    const one = vi.fn();
    const two = vi.fn();
    subscribe(one);
    subscribe(two);
    await tick();
    expect(one).not.toHaveBeenCalled();

    server.version = "b";
    await tick();
    await tick();

    expect(one).toHaveBeenCalledTimes(1);
    expect(two).toHaveBeenCalledTimes(1);
    expect(fetchVersion).toHaveBeenCalledTimes(4);
  });

  it("reloads once a minute even without a change", async () => {
    const { subscribe } = setup();
    const listener = vi.fn();
    subscribe(listener);
    await vi.advanceTimersByTimeAsync(FORCE_MS);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while hidden or once nobody is listening", async () => {
    const { server, fetchVersion, subscribe } = setup();
    server.hidden = true;
    const stop = subscribe(vi.fn());
    await tick();
    expect(fetchVersion).not.toHaveBeenCalled();
    server.hidden = false;
    await tick();
    expect(fetchVersion).toHaveBeenCalledTimes(1);
    stop();
    await tick();
    expect(fetchVersion).toHaveBeenCalledTimes(1);
  });
});
