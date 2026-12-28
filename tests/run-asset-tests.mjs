import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const base = "http://127.0.0.1:8765";
const scenarios = ["cache", "idb", "memory", "shared-zones", "init-busy", "quota", "retry", "timeout", "version", "offline-first", "size", "clear-cache", "network", "memory-retry", "zone-release-inflight", "reinit-zone-reset", "corrupt-cache", "package-budget", "bundled-file", "required-only"];
let failures = 0;
try {
  for (const mode of scenarios) {
    const page = await browser.newPage();
    await page.goto(base + "/tests/asset-manager-scenarios.html?mode=" + mode);
    await page.waitForFunction(() => {
      const value = document.querySelector("#result")?.textContent || "";
      return value.startsWith("PASS:") || value.startsWith("FAIL:");
    }, null, { timeout: 30000 });
    const result = await page.locator("#result").textContent();
    console.log(mode + ": " + result);
    if (!result.startsWith("PASS:")) failures++;
    await page.close();
  }
  const offline = await browser.newPage();
  await offline.goto(base + "/tests/asset-manager-offline.html?phase=seed");
  await offline.waitForFunction(() => {
    const value = document.querySelector("#result")?.textContent || "";
    return value.startsWith("SEEDED:") || value.startsWith("SKIP:") || value.startsWith("FAIL:");
  }, null, { timeout: 30000 });
  const seedResult = await offline.locator("#result").textContent();
  console.log("offline-cache-seed: " + seedResult);
  if (seedResult.startsWith("FAIL:")) failures++;
  if (seedResult.startsWith("SEEDED:")) {
    await offline.goto(base + "/tests/asset-manager-offline.html?phase=verify");
    await offline.waitForFunction(() => {
      const value = document.querySelector("#result")?.textContent || "";
      return value.startsWith("PASS:") || value.startsWith("FAIL:");
    }, null, { timeout: 30000 });
    const relaunchResult = await offline.locator("#result").textContent();
    console.log("offline-relaunch: " + relaunchResult);
    if (!relaunchResult.startsWith("PASS:")) failures++;
  }
  await offline.close();
  const enginePage = await browser.newPage();
  const engineErrors = [];
  enginePage.on("pageerror", error => engineErrors.push(error.message));
  enginePage.on("console", message => { if (message.type() === "error") engineErrors.push(message.text()); });
  const pageFailure = new Promise(resolve => enginePage.once("pageerror", error => resolve(error)));
  await enginePage.goto(base + "/tests/engine-browser-smoke.html");
  const resultReady = enginePage.waitForFunction(() => {
    const value = document.querySelector("#result")?.textContent || "";
    return value.startsWith("PASS:") || value.startsWith("FAIL:");
  }, null, { timeout: 30000 }).then(() => null);
  const earlyFailure = await Promise.race([resultReady, pageFailure]);
  if (earlyFailure) {
    failures++;
    console.error("engine module/page error before test result:", earlyFailure.stack || earlyFailure);
  } else {
    const engineResult = await enginePage.locator("#result").textContent();
    console.log("engine-webgl: " + engineResult);
    if (!engineResult.startsWith("PASS:") || engineErrors.length) {
      failures++;
      console.error("engine browser errors:", engineErrors);
    } else {
      const captures = await enginePage.evaluate(() => window.__captureOpeningArea?.() || null);
      if (!captures?.playerView || !captures?.overview) {
        failures++;
        console.error("Opening-area WebGL review screenshots were not produced");
      } else {
        for (const [name,dataUrl] of [
          ["chernobyl-opening-player.png",captures.playerView],
          ["chernobyl-opening-overview.png",captures.overview]
        ]) {
          const base64 = dataUrl.replace(/^data:image\/png;base64,/,"");
          await writeFile("/tmp/" + name, Buffer.from(base64,"base64"));
          console.log("visual-review-artifact: /tmp/" + name);
        }
      }
    }
  }
  await enginePage.close();
} finally {
  await browser.close();
}
if (failures) process.exitCode = 1;
