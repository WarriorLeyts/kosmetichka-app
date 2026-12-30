import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { waveHtml } from "./waves";

it("keeps the native offline animation in sync with the site", () => {
  const web = readFileSync("src/components/auth/AuthShell.web.tsx", "utf8");
  const loop = web.slice(web.indexOf("const strands"), web.indexOf("const restart")).trim();
  expect(loop).toContain("bezierCurveTo");
  expect(waveHtml(true, false, 300)).toContain(loop.replace("time: number", "time").replace("reduce.matches", "reduce"));
});

it.each([true, false])("uses the website background for dark=%s", dark => {
  const css = readFileSync("app/login.css", "utf8");
  const backgrounds = css.split("\n").filter(l => l.includes("background: radial-gradient"));
  const html = waveHtml(dark, true, 180);
  expect(html).toContain(backgrounds[dark ? 1 : 0].trim());
  expect(html).toContain("reduce = true");
  expect(html).toContain("height:180px");
});

it.each([true, false])("preserves violet and pink sign-in waves for dark=%s", dark => {
  const html = waveHtml(dark, false, 300);
  for (const color of ["#8d30ff", "#ff8ccb", "#9546ec", "#ff53a3"]) {
    expect(html).toContain(color);
  }
  expect(html).toContain(dark ? "#913AFF" : "#efe4ff");
});
