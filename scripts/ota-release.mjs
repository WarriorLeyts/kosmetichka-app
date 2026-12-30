// Only the OTA job stamps its JS bundle. APK/IPA builds keep the empty placeholder.
// For customer-facing notes add a Russian Git trailer OTA:, OTA-native: or OTA-team:.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { basename } from "node:path";
const app = basename(process.cwd());
const { GITHUB_RUN_NUMBER: run, GITHUB_RUN_ATTEMPT: attempt = "1" } = process.env;
if (!["native", "team"].includes(app) || !/^[1-9]\d*$/.test(run) || !/^[1-9]\d*$/.test(attempt)) throw Error("Invalid OTA release");
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const trailer = key => git("log", "-1", "--format=%(trailers:key=" + key + ",valueonly)");
const files = git("diff", "--name-only", "HEAD^", "HEAD", "--", ".");
const sections = [
  [/voice/i, "голосовые сообщения"], [/chat|message/i, "чат"], [/order/i, "заказы"],
  [/catalog|product/i, "товары"], [/cart/i, "корзина"], [/profile/i, "профиль"],
  [/update|otaCheck/i, "обновление приложения"], [/login|auth/i, "вход"],
].filter(([pattern]) => pattern.test(files)).map(([, label]) => label);
const notes = (process.env.RELEASE_NOTES || trailer("OTA-" + app) || trailer("OTA") ||
  (sections.length ? "Обновлены разделы и функции — " + sections.join(", ") + "." : "Описание выпуска пока недоступно.")).trim();
const number = attempt === "1" ? run : run + "." + attempt;
writeFileSync("src/otaRelease.ts", "export const release: { number: string; notes: string } | undefined = " + JSON.stringify({ number, notes }) + ";\n");
