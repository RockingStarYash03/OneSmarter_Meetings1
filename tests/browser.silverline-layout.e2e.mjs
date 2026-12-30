/** Test only the responsive participant gallery and screen-share layout, not media throughput. */
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({ root, configFile: false, plugins: [react()], server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
await server.listen();
const address = server.httpServer.address();
assert.equal(typeof address, "object");

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: process.env.BROWSER_NO_SANDBOX === "1" ? ["--no-sandbox", "--disable-dev-shm-usage"] : [],
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("http://127.0.0.1:" + address.port + "/tests/fixtures/silverline-gallery.html");
  await page.getByRole("heading", { name: "13 synthetic participants" }).waitFor();
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.locator(".live-tile").count(), 13);
    assert.equal(await page.getByText("Camera off", { exact: true }).count(), 13);
    assert.equal(await page.locator("video").count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Gallery overflow at " + width);
    await page.getByRole("button", { name: "Presentation layout" }).click();
    assert.equal(await page.locator(".presentation-tile").count(), 1);
    assert.equal(await page.locator(".live-tile").count(), 13);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Presentation overflow at " + width);
    await page.getByRole("button", { name: "Gallery layout" }).click();
  }
  assert.deepEqual(errors, []);
  console.log("PASS: 13 synthetic participant tiles and presentation layout at five viewport widths; no stale camera element or uncaught error");
} finally {
  await browser?.close();
  await server.close();
}
