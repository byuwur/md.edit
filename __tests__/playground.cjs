/*
 * File: __tests__/playground.cjs
 * Desc: One smoke check for the real playground's preview and copied starter.
 * Deps: node:assert/strict, node:fs/promises, node:path, node:test, playwright.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { chromium, firefox, webkit } = require("playwright");
const engine = process.env.BROWSER_ENGINE || "chromium";
assert.ok(["chromium", "firefox", "webkit"].includes(engine), "Unsupported BROWSER_ENGINE");
const root = path.join(__dirname, "..");

test("MD editor playground loads, updates, and copies a starter", { timeout: 30000 }, async (t) => {
  const browser = await { chromium, firefox, webkit }[engine].launch({
    timeout: 10000,
    ...(engine === "chromium"
      ? {
          channel: process.env.BROWSER_CHANNEL,
          executablePath: process.env.CHROMIUM_EXECUTABLE_PATH
        }
      : {})
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.copiedHTML = value;
        }
      }
    });
  });
  // ===== PROJECT ASSETS =====
  // Use real local companions behind the page's declared URLs, without contacting the CDN.
  const projects = {
    "spa.js": process.env.SPA_ASSETS_ROOT || path.join(root, "../spa.js"),
    "code.view": path.join(root, "../code.view"),
    "md.view": path.join(root, "../md.view"),
    "md.edit": root
  };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const remote = url.origin === "https://cdn.jsdelivr.net" && url.pathname.match(/^\/(?:gh\/byuwur|npm\/@byuwur)\/([^@/]+)@[^/]+\/(.+)$/);
    const directory = url.origin === "https://playground.test" ? root : remote && projects[remote[1]];
    if (!directory) return route.abort();
    const file = remote ? remote[2] : url.pathname.slice(1) || "index.html";
    const target = path.resolve(directory, file);
    if (!target.startsWith(path.resolve(directory) + path.sep)) return route.abort();
    let body;
    try {
      body = await fs.readFile(target);
    } catch (error) {
      // Project distributions are generated; test their authored counterparts locally.
      if (error.code !== "ENOENT") throw error;
      const suffix = [".min.js", ".min.css"].find((ext) => target.endsWith(ext));
      if (!suffix) throw error;
      body = await fs.readFile(target.slice(0, -suffix.length) + path.extname(target));
    }
    const contentType =
      {
        ".html": "text/html",
        ".css": "text/css",
        ".js": "text/javascript",
        ".json": "application/json",
        ".svg": "image/svg+xml"
      }[path.extname(file)] || "application/octet-stream";
    return route.fulfill({ body, contentType: `${contentType}; charset=UTF-8` });
  });
  // ===== BROWSER INTERACTIONS =====
  await page.goto("https://playground.test/index.html");
  const config = JSON.parse(await page.locator("#options-json").inputValue());
  assert.equal(config.sourceType, "text");
  assert.equal(config.historyLimit, 200);
  assert.equal(config.shortcuts, true);
  assert.equal(config.codeHighlighting, true);
  await page.locator("#preview-bg").evaluate((input) => {
    input.value = "transparent";
    input.dispatchEvent(new Event("change"));
  });
  assert.equal(JSON.parse(await page.locator("#options-json").inputValue()).backgroundColor, "transparent");
  await page.locator("#reset-appearance").evaluate((button) => button.click());
  assert.equal(JSON.parse(await page.locator("#options-json").inputValue()).backgroundColor, null);
  const commands = await page.locator("#editor .byEDtoolbar [data-command]").evaluateAll((buttons) => buttons.map((button) => button.dataset.command));
  assert.deepEqual(config.tools, ["heading", ...commands]);
  assert.equal(await page.locator("#latest-release").getAttribute("href"), "https://github.com/byuwur/md.edit/releases/latest");
  assert.equal(await page.locator("#download-release").getAttribute("href"), "https://github.com/byuwur/md.edit/releases/latest/download/md.edit.zip");
  assert.equal(await page.locator("#download-minified").getAttribute("href"), "https://github.com/byuwur/md.edit/releases/latest/download/md.edit.minified.zip");
  await page.locator("#editor.byMDeditor").waitFor();
  const editor = page.locator("#editor.byVIEWready");
  const credits = editor.locator(".byEDcredits");
  assert.equal(await credits.innerText(), `MD.edit · v${await page.evaluate(() => byMDeditor.VERSION)} · @byUwUr`);
  await page.locator("#viewer-settings > summary").click();
  const dialect = page.getByLabel("Markdown dialect");
  const showLanguage = page.getByRole("switch", { name: "Show language on code blocks in Preview" });
  if (await page.evaluate(() => !!byMDviewer.dialects)) {
    await dialect.selectOption("commonmark");
    await showLanguage.uncheck();
    await page.reload();
    await page.locator("#editor.byMDeditor").waitFor();
    await page.locator("#viewer-settings").evaluate((group) => {
      group.open = true;
    });
    assert.equal(await dialect.inputValue(), "commonmark");
    assert.equal(await showLanguage.isChecked(), false);
    assert.equal(JSON.parse(await page.locator("#options-json").inputValue()).showCodeLanguage, false);
    assert.equal(await editor.locator('[data-command="table"]').isDisabled(), true);
    await dialect.selectOption("gfm");
    await showLanguage.check();
  }
  const creditsToggle = page.getByRole("switch", { name: "Credits", exact: true });
  assert.equal(await creditsToggle.isChecked(), true);
  await creditsToggle.uncheck();
  assert.equal(await credits.isVisible(), false);
  await creditsToggle.check();
  assert.equal(await credits.isVisible(), true);
  const textSize = editor.getByRole("group", { name: "Text size", exact: true });
  await textSize.getByRole("button", { name: "Increase text size" }).click();
  assert.equal(JSON.parse(await page.locator("#options-json").inputValue()).fontSize, "1.125rem");
  await textSize.getByRole("button", { name: "Reset text size" }).click();
  assert.equal(JSON.parse(await page.locator("#options-json").inputValue()).fontSize, null);
  const textSizeToggle = page.getByRole("switch", { name: "Text size controls" });
  assert.equal(await textSize.isVisible(), true);
  await textSizeToggle.uncheck();
  assert.equal(await textSize.isVisible(), false);
  assert.equal(JSON.parse(await page.locator("#options-json").inputValue()).fontSizeControls, false);
  await textSizeToggle.check();
  assert.equal(await textSize.isVisible(), true);
  const colors = await editor.evaluate(async (viewer) => {
    const surface = viewer.querySelector(".byEDsurface");
    const background = () => getComputedStyle(surface).backgroundColor;
    const toggle = viewer.querySelector(".byVIEWthemeToggle");
    const light = background();
    toggle.scrollIntoView({ block: "center" });
    toggle.click();
    const transition = viewer.activeViewTransition || document.activeViewTransition;
    await transition?.ready;
    const dark = background();
    const animations = document.getAnimations();
    const fades = animations.filter((animation) => animation.animationName === "by-view-theme-fade");
    const move = animations.find((animation) => animation.transitionProperty === "transform" && animation.effect.target === toggle);
    const switchDuration = move?.effect.getTiming().duration;
    const changingColors = animations.some(({ transitionProperty, effect }) => {
      if (!transitionProperty || !viewer.contains(effect.target)) return false;
      return transitionProperty.includes("color") || transitionProperty.startsWith("--");
    });
    const durations = fades.map((fade) => fade.effect.getTiming().duration);
    const rect = toggle.getBoundingClientRect();
    const clickable = toggle.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    await transition?.finished;
    const theme = JSON.parse(document.getElementById("options-json").value).theme;
    toggle.click();
    await (viewer.activeViewTransition || document.activeViewTransition)?.finished;
    return { light, dark, theme, durations, switchDuration, clickable, changingColors, restored: background() };
  });
  assert.notEqual(colors.light, colors.dark);
  assert.deepEqual(colors.durations, [250]);
  assert.equal(colors.switchDuration, 300);
  assert.equal(colors.changingColors, false);
  assert.equal(colors.clickable, true);
  assert.equal(colors.theme, "dark");
  assert.equal(colors.restored, colors.light);
  await page.evaluate(() => playgroundEditor.setPreview(true));
  const sameHeading = await editor.evaluate((root) => {
    const heading = root.querySelector(".byEDpreview h1");
    playgroundEditor.setTheme("dark");
    playgroundEditor.setPalette("monokai");
    const preview = root.querySelector(".byEDpreview");
    return heading && heading === preview.querySelector("h1") && preview.matches('.dark[data-theme="monokai"]');
  });
  assert.equal(sameHeading, true);
  await page.evaluate(() => playgroundEditor.setPreview(false));
  await page.selectOption("#document-source", "custom");
  await page.evaluate(() => {
    File.prototype.text = () =>
      new Promise((resolve) => {
        window.finishFileRead = () => resolve("older file");
      });
  });
  await page.locator("#file").setInputFiles({
    name: "old.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("older file")
  });
  const surface = page.locator("#editor .byEDsurface");
  await surface.click();
  await surface.press("ControlOrMeta+A");
  await surface.pressSequentially("PLAYGROUND_CORE");
  await page.waitForFunction(() => playgroundEditor.getMarkdown() === "PLAYGROUND_CORE");
  await page.evaluate(() => window.finishFileRead());
  assert.equal(await page.evaluate(() => playgroundEditor.getMarkdown()), "PLAYGROUND_CORE");
  await page.locator("#copy-integration").click();
  await page.waitForFunction(() => typeof window.copiedHTML === "string");
  assert.match(await page.evaluate(() => window.copiedHTML), /md\.edit(?:\.min)?\.js/);
  const readme = (await fs.readFile(path.join(root, "README.md"), "utf8")).replaceAll("\r\n", "\n");
  const choices = page.getByRole("group", { name: "Starter framework" });
  const FRAMEWORKS = ["HTML", "Vanilla JS", "React", "Angular", "Vue", "Svelte", "Solid", "Preact", "Next.js", "Nuxt", "SvelteKit", "Astro", "Web Components"];
  assert.deepEqual(
    (await choices.locator("label").allTextContents()).map((label) => label.trim()),
    FRAMEWORKS
  );
  // Read all viewport coordinates together so scrolling cannot split the measurements across frames.
  const [firstChoice, secondChoice, row, codeBox] = await choices.evaluate((group) => {
    const [first, second] = group.querySelectorAll("label");
    return [first, second, group, document.querySelector("#get-started .code-box")].map((element) => element.getBoundingClientRect().toJSON());
  });
  assert.equal(firstChoice.y, secondChoice.y);
  assert.ok(secondChoice.x > firstChoice.x && row.y + row.height <= codeBox.y + 1);
  for (const label of await choices.locator("label").all()) {
    const name = (await label.innerText()).trim();
    if (name === "HTML") continue;
    await label.click();
    await page.locator("#get-started .copy-button").click();
    const source = await page.evaluate(() => window.copiedHTML);
    const lines = await page.locator("#integration-code .byCODEtext").allTextContents();
    assert.equal(lines.join("\n"), source, name);
    const file = await page.locator("#starter-filename").innerText();
    const section = readme.split(" " + name + "</summary>")[1]?.split("</details>")[0];
    assert.ok(section?.includes(file) && section.includes("\n" + source + "\n"), name + " README quick start");
    if (name === "SvelteKit") {
      const [fileDownload] = await Promise.all([page.waitForEvent("download"), page.locator("#download-html").click()]);
      assert.equal(fileDownload.suggestedFilename(), "+page.svelte");
      assert.equal(await fs.readFile(await fileDownload.path(), "utf8"), source);
    }
  }
  await choices.locator('label[for="starter-html"]').click();
  assert.equal(await page.locator("#html-assets").isVisible(), true);
  assert.deepEqual(errors, [], "No uncaught playground errors");
  assert.equal(await page.locator('link[href$="/code.view@latest/code.min.css"]').count(), 1);
  assert.equal(await page.locator('script[src$="/code.view@latest/code.min.js"]').count(), 1);
  await page.locator("#site-theme").click();
  assert.ok(await page.locator('#integration-code.dark[data-theme="monokai"] .byCODEtext').first().isVisible());
  const note = page.locator("#integration-note");
  assert.ok(await note.evaluate((el) => el === el.parentElement.lastElementChild));
  await page.locator('label[for="starter-preact"]').click();
  assert.match(await note.innerText(), /preact\/compat/);
  await page.locator('label[for="starter-html"]').click();
  assert.doesNotMatch(await note.innerText(), /preact/i);
});
