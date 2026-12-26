import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it } from "vitest";

const shim = readFileSync("src/objectHasOwn.js", "utf8");

it("supports navigation records on engines without Object.hasOwn", () => {
  const obj = Object.assign(Object.create(null), { hasOwnProperty: null, route: undefined });
  const symbol = Symbol();
  obj[symbol] = true;
  const has = runInNewContext("delete Object.hasOwn;\n" + shim + "\nObject.hasOwn");
  expect(has(obj, "route")).toBe(true);
  expect(has(obj, symbol)).toBe(true);
  expect(has(Object.create(obj), "route")).toBe(false);
  expect(has("abc", 1)).toBe(true);
  expect(() => has(null, "x")).toThrow();
});

it("leaves a built-in implementation untouched", () => {
  expect(runInNewContext("const original = Object.hasOwn;\n" + shim + "\nObject.hasOwn === original")).toBe(true);
});
