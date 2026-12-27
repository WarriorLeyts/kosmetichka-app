import { test } from "node:test";
import assert from "node:assert/strict";
import { requiredApk } from "../src/apkRelease.ts";

const apk = { applicationId: "ru.kosmetichkaopt.team", runtimeVersion: "2", build: 230, sha256: "a".repeat(64) };
test("only newer Team native releases trigger Android installation", () => {
  assert.equal(requiredApk(apk, "1", "220")?.build, 230);
  assert.equal(requiredApk(apk, "2", "220"), null);
  assert.equal(requiredApk(apk, "3", "220"), null);
  assert.equal(requiredApk(apk, "1", "230"), null);
  assert.equal(requiredApk(apk, "1", "231"), null);
  assert.equal(requiredApk(apk, null, "220"), null);
  for (const patch of [{ applicationId: "ru.kosmetichkaopt.app" }, { runtimeVersion:"NaN" }, { sha256: "" }, { build: 1.5 }]) {
    assert.equal(requiredApk({ ...apk, ...patch }, "1", "220"), null);
  }
});
