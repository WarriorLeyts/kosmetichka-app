import { afterEach, describe, expect, it, vi } from "vitest";
const runtime = vi.hoisted(() => ({ os: "ios" }));
vi.mock("react-native", () => ({ Platform: { get OS() { return runtime.os; } } }));
import { onBrowserOnline } from "./browserOnline";

afterEach(() => vi.unstubAllGlobals());
describe("product reconnect events across platforms", () => {
  it.each(["ios", "android"])("does not call browser APIs on %s even though window exists", os => {
    runtime.os = os;
    vi.stubGlobal("window", {});
    const listener = vi.fn();
    expect(() => onBrowserOnline(listener)()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
  it("refreshes on a browser reconnect and removes its listener on leaving", () => {
    runtime.os = "web";
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const listener = vi.fn();
    const off = onBrowserOnline(listener);
    target.dispatchEvent(new Event("online"));
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    target.dispatchEvent(new Event("online"));
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it("allows rendering without browser globals", () => {
    runtime.os = "web";
    vi.stubGlobal("window", undefined);
    expect(() => onBrowserOnline(() => {})()).not.toThrow();
  });
});
