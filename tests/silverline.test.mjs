import test from "node:test";
import assert from "node:assert/strict";
import { silverline as s } from "../packages/ui/src/silverline.ts";

function luminance(hex) {
  const xs = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return xs[0] * 0.2126 + xs[1] * 0.7152 + xs[2] * 0.0722;
}
function contrast(a, b) {
  const [lo, hi] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
}
for (const [name, fg, bg] of [
  ["primary on canvas", s.ink, s.canvas],
  ["primary on surface", s.ink, s.surface],
  ["secondary on surface", s.secondaryText, s.surface],
  ["secondary on canvas", s.secondaryText, s.canvas],
  ["brand label on brand", s.onBrand, s.brand],
  ["success text", s.successText, s.successSurface],
  ["warning text", s.warningText, s.warningSurface],
  ["danger text", s.dangerText, s.dangerSurface],
]) {
  test("SILVERLINE normal-text contrast: " + name, () => {
    assert.ok(contrast(fg, bg) >= 4.5, "contrast must reach 4.5:1");
  });
}

test("browser CSS uses the same contrast-tested SILVERLINE color roles", async () => {
  const { readFile } = await import("node:fs/promises");
  const css = await readFile(new URL("../apps/web/src/styles/tokens.css", import.meta.url), "utf8");
  const mapping = {
    canvas: "canvas", surface: "surface", ink: "ink", secondaryText: "secondary",
    brand: "brand", onBrand: "on-brand", focus: "focus", successText: "success-text",
    successSurface: "success-surface", warningText: "warning-text", warningSurface: "warning-surface",
    dangerText: "danger-text", dangerSurface: "danger-surface",
  };
  for (const [role, variable] of Object.entries(mapping)) {
    const value = css.match(new RegExp(`--${variable}:\\s*(#[a-fA-F0-9]{6});`))?.[1];
    assert.equal(value?.toUpperCase(), s[role], `CSS token --${variable} matches ${role}`);
  }
});
