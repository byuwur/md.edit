/*
 * File: __tests__/rendering.cjs
 * Desc: Bounded, offline checks for the public MD editor renderer contract.
 * Deps: node:assert/strict, node:path, node:test, playwright.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */
const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { chromium, firefox, webkit } = require("playwright");
const engine = process.env.BROWSER_ENGINE || "chromium";
assert.ok(["chromium", "firefox", "webkit"].includes(engine), "Unsupported BROWSER_ENGINE");

test("MD editor library", { timeout: 30000 }, async (t) => {
  const browser = await { chromium, firefox, webkit }[engine].launch({
    timeout: 10000,
    ...(engine === "chromium" ? { channel: process.env.BROWSER_CHANNEL, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {})
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Load authored files directly; CDN availability is not part of this contract.
  // Optional icon glyphs do not participate in source/history checks.
  await page.route("**/*", (route) => (route.request().url().endsWith("fontawesome.min.css") ? route.fulfill({ body: "", contentType: "text/css" }) : route.abort()));
  // ===== BROWSER FIXTURE =====
  await page.setContent(/* HTML */ `
    <!doctype html>
    <html lang="en">
      <meta charset="UTF-8" />
      <div id="viewer"></div>
    </html>
  `);
  // Exercise the real published companion APIs, checked out beside the editor in CI.
  await page.addStyleTag({ path: path.join(__dirname, "../../md.view/md.css") });
  await page.addScriptTag({ path: path.join(__dirname, "../../md.view/md.js") });
  await page.addStyleTag({ path: path.join(__dirname, "../../code.view/code.css") });
  await page.addScriptTag({ path: path.join(__dirname, "../../code.view/code.js") });
  await page.addStyleTag({ path: path.join(__dirname, "../md.edit.css") });
  await page.addScriptTag({ path: path.join(__dirname, "../md.edit.js") });
  await page.evaluate(() => {
    window.root = document.getElementById("viewer");
  });

  // ===== RENDERING BEHAVIOR =====
  await t.test("host list resets preserve editing markers and task checkboxes", async (t) => {
    const reset = await page.addStyleTag({ content: "ul, ol, li { list-style: none } li { display: block }" });
    t.after(() => reset.evaluate((node) => node.remove()));
    const markers = await page.evaluate(() => {
      const editor = byMDeditor(root, "- bullet\n- [x] done\n\n3. third");
      const markers = [...root.querySelectorAll(".byEDsurface li")].map((item) => getComputedStyle(item).listStyleType);
      editor.destroy();
      return markers;
    });
    assert.deepEqual(markers, ["disc", "none", "decimal"]);
  });

  await t.test("dialect changes preserve Markdown, selection and undo across editing and Preview", async () => {
    if (!(await page.evaluate(() => byMDviewer.dialects?.includes("commonmark")))) {
      assert.equal(
        await page.evaluate(() => {
          try {
            byMDeditor(root, "x", { dialect: "commonmark" });
          } catch (error) {
            return error.message.includes("dialect support");
          }
        }),
        true
      );
      return;
    }
    const source = ["~~old~~ www.example.org", "", "- [x] ready", "", "A | B", "--- | ---", "1 | 2", "", "```js", "run();", "```"].join("\r\n");
    const result = await page.evaluate((source) => {
      const changes = [];
      const editor = byMDeditor(root, source, { onChange: (value) => changes.push(value) });
      const surface = root.querySelector(".byEDsurface");
      const preview = root.querySelector(".byEDpreview");
      const features = () => ["del", ".byMDlink", "input[type=checkbox]", "table"].map((s) => !!surface.querySelector(s));
      const before = features();
      editor.setSelection(5, 2);
      editor.command("bold");
      const edited = editor.getMarkdown(),
        selection = editor.getSelection();
      editor.setDialect("commonmark");
      const preserved = JSON.stringify(editor.getSelection()) === JSON.stringify(selection);
      const core = features();
      const disabled = ["strikethrough", "checklist", "table"].every((name) => root.querySelector('[data-command="' + name + '"]').disabled && editor.command(name) === false);
      editor.setPreview(true);
      const corePreview = !preview.querySelector("del,table,input[type=checkbox],a");
      editor.setDialect("gfm");
      const gfmPreview = !!preview.querySelector("del") && !!preview.querySelector("table") && !!preview.querySelector("pre.byMDshowLanguage");
      editor.setShowCodeLanguage(false);
      const code = preview.querySelector("pre");
      const hidden = !code.classList.contains("byMDshowLanguage") && code.textContent === "run();\n";
      editor.setPreview(false);
      const unchanged = changes.length === 1 && editor.getMarkdown() === edited;
      editor.command("undo");
      return { before, core, disabled, corePreview, gfmPreview, hidden, preserved, unchanged, undo: editor.getMarkdown() === source };
    }, source);
    assert.deepEqual(result, { before: [true, true, true, true], core: [false, false, false, false], disabled: true, corePreview: true, gfmPreview: true, hidden: true, preserved: true, unchanged: true, undo: true });
  });

  await t.test("toggling a No-code task preserves nested task text and creates one edit per toggle", async () => {
    const source = ["- [x] Draft the guide.", "  - [x] Check the examples.", "  - [ ] Review the image captions.", "- [ ] Publish the guide."].join("\r\n");
    const unchecked = source.replace("[x]", "[ ]");
    await page.evaluate((source) => {
      window.changes = [];
      window.editor = byMDeditor(root, source, { syntax: "no-code", onChange: (value) => changes.push(value) });
      editor.setSelection(source.indexOf("Check the examples."));
    }, source);
    const task = page.locator(".byEDtask").first();
    await task.click();
    assert.equal(await page.evaluate(() => editor.getMarkdown()), unchecked);
    await task.press("Space");
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    assert.deepEqual(await page.evaluate(() => changes), [unchecked, source]);
    await page.evaluate(() => editor.command("undo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), unchecked);
    await page.evaluate(() => editor.command("redo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);

    // A native input notification without a text mutation must also leave the read-only row intact.
    await page.evaluate(() => {
      editor.setSelection(editor.getMarkdown().indexOf("Check the examples."));
      root.querySelector(".byEDsurface").dispatchEvent(new Event("input", { bubbles: true }));
      editor.setPreview(true);
    });
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    assert.equal(await page.locator(".byEDpreview").getByText("Check the examples.", { exact: true }).count(), 1);
  });

  await t.test("Details wraps the selected source in one undoable edit", async () => {
    const result = await page.evaluate(() => {
      const source = "Title\r\n\r\n**selected**";
      const editor = byMDeditor(root, source, { syntax: "source", language: "en" });
      editor.setSelection(source.indexOf("**"), source.length);
      root.querySelector('[data-command="details"]').click();
      const value = editor.getMarkdown(),
        selection = editor.getSelection();
      const summary = value.slice(selection.anchor, selection.focus);
      editor.setPreview(true);
      const rendered = !!root.querySelector(".byEDpreview details > summary") && !!root.querySelector(".byEDpreview details strong");
      editor.setPreview(false);
      editor.command("undo");
      return [value, summary, rendered, editor.getMarkdown()];
    });
    assert.equal(result[0], "Title\r\n\r\n<details>\r\n<summary>Details</summary>\r\n\r\n**selected**\r\n\r\n</details>\r\n\r\n");
    assert.equal(result[1], "Details");
    if (await page.evaluate(() => !!byMDviewer.dialects)) assert.equal(result[2], true);
    assert.equal(result[3], "Title\r\n\r\n**selected**");
  });

  await t.test("typing replaces only the selected occurrence in every editing mode", async () => {
    const rows = [
      "# same",
      "> same",
      "- same",
      "1. same",
      "- [x] same",
      "**outer __same__ tail** and *same*",
      "~~same~~ and `same`",
      "[same](url)",
      "",
      "| A | B |",
      "| --- | --- |",
      "| same | same |",
      "",
      "~~~js",
      "same",
      "~~~",
      "",
      "same"
    ];
    const source = rows.join("\r\n");
    for (const syntax of ["no-code", "clean", "assisted", "source"]) {
      await page.evaluate(
        ({ source, syntax }) => {
          window.editor = byMDeditor(root, source, { syntax, animations: false });
        },
        { source, syntax }
      );
      for (const { index } of source.matchAll(/same/g)) {
        await page.evaluate((start) => editor.setSelection(start + 3, start + 1), index);
        await page.keyboard.insertText("X");
        const expected = source.slice(0, index + 1) + "X" + source.slice(index + 3);
        assert.equal(await page.evaluate(() => editor.getMarkdown()), expected, syntax + " at " + index);
        await page.evaluate(() => editor.command("undo"));
        assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
      }
    }
  });

  await t.test("inline styles toggle empty pairs, selected text and the caret in every mode", async () => {
    for (const syntax of ["source", "assisted", "clean", "no-code"]) {
      for (const [name, marker] of [
        ["bold", "**"],
        ["italic", "*"],
        ["strikethrough", "~~"]
      ]) {
        const button = page.locator('[data-command="' + name + '"]');
        for (const [source, at] of [
          ["", 0],
          ["alpha beta", 6]
        ]) {
          await page.evaluate(
            ({ source, syntax, at }) => {
              window.editor = byMDeditor(root, source, { syntax, animations: false });
              editor.setSelection(at);
            },
            { source, syntax, at }
          );
          const paired = source.slice(0, at) + marker.repeat(2) + source.slice(at);
          const message = [syntax, name, source].join(" ");
          await button.click();
          assert.deepEqual(await page.evaluate(() => [editor.getMarkdown(), editor.getSelection()]), [paired, { anchor: at + marker.length, focus: at + marker.length }], message);
          await page.waitForFunction((name) => root.querySelector('[data-command="' + name + '"]').getAttribute("aria-pressed") === "true", name);
          await button.click();
          assert.deepEqual(await page.evaluate(() => [editor.getMarkdown(), editor.getSelection()]), [source, { anchor: at, focus: at }], message);
          await page.evaluate(() => editor.command("undo"));
          assert.equal(await page.evaluate(() => editor.getMarkdown()), paired);
          await page.keyboard.insertText("Hi");
          assert.equal(await page.evaluate(() => editor.getMarkdown()), source.slice(0, at) + marker + "Hi" + marker + source.slice(at), message);
        }
        const test = await page.evaluate(
          ({ syntax, marker, name }) => {
            const editor = byMDeditor(root, "one word", { syntax, animations: false });
            editor.setSelection(8, 4);
            editor.command(name);
            const formatted = editor.getMarkdown();
            editor.command(name);
            const plain = editor.getMarkdown(),
              direction = editor.getSelection();
            editor.setMarkdown("left " + marker + "word" + marker + " right");
            editor.setSelection(5 + marker.length + 2);
            editor.command(name);
            const caret = editor.getMarkdown();
            editor.setMarkdown("left " + marker.repeat(2) + " right");
            editor.setSelection(5 + marker.length);
            editor.command(name);
            return [formatted, plain, direction, caret, editor.getMarkdown()];
          },
          { syntax, marker, name }
        );
        assert.deepEqual(test, ["one " + marker + "word" + marker, "one word", { anchor: 8, focus: 4 }, "left word right", "left  right"], syntax + " " + name);
      }
    }
  });

  await t.test("partial style selections retain neighboring text and nested emphasis", async () => {
    for (const syntax of ["source", "clean", "assisted", "no-code"]) {
      const rows = await page.evaluate((syntax) => {
        const editor = byMDeditor(root, "", { syntax, animations: false });
        return [
          ["**cat dog**", "dog", "bold"],
          ["*word*", "or", "italic"],
          ["~~word~~", "or", "strikethrough"],
          ["**one _two_ three**", "wo", "bold"],
          ["**outer __inner__ tail**", "nn", "bold"]
        ].map(([source, part, name]) => {
          editor.setMarkdown(source);
          const start = source.indexOf(part);
          editor.setSelection(start + part.length, start);
          editor.command(name);
          const value = editor.getMarkdown();
          if (source === "*word*" || source === "~~word~~") {
            editor.command(name);
            if (editor.getMarkdown() !== source) throw new Error("Adjacent styles did not rejoin: " + editor.getMarkdown());
            editor.command("undo");
          }
          editor.command("undo");
          return [value, editor.getMarkdown() === source];
        });
      }, syntax);
      assert.deepEqual(
        rows,
        [
          ["**cat** dog", true],
          ["*w*or*d*", true],
          ["~~w~~or~~d~~", true],
          ["**one _t_**_wo_ **three**", true],
          ["**outer inner tail**", true]
        ],
        syntax
      );
    }
  });

  await t.test("formatting and resizing commands use the current nested span, image, cell or paragraph", async () => {
    const source = ["prefix **outer __inner__ tail** and **inner**", "![A](a)<!-- bymd:size=small --> ![A](b)<!-- bymd:size=small -->", "", "| A | B |", "| --- | --- |", "| same | same |", "", "first", "second"].join("\r\n");
    for (const syntax of ["no-code", "clean", "assisted", "source"]) {
      await page.evaluate(
        ({ source, syntax }) => {
          window.editor = byMDeditor(root, source, { syntax, animations: false });
          editor.setSelection(source.indexOf("inner") + 2);
          editor.command("bold");
        },
        { source, syntax }
      );
      assert.equal(await page.evaluate(() => editor.getMarkdown()), source.replace("__inner__", "inner"), syntax);
      // Type earlier on the same line, then resize the second image after its offsets have moved.
      const images = "start " + source.slice(source.indexOf("![A]"));
      await page.evaluate((images) => {
        editor.setMarkdown(images);
        editor.setSelection(2);
      }, images);
      await page.keyboard.type("XX");
      const typed = images.replace("start", "stXXart");
      if (syntax !== "source") await page.locator(".byEDimage").first().focus();
      await page.evaluate((typed) => {
        editor.setSelection(typed.lastIndexOf("![A]") + 2);
        editor.command("imageSize", "xl");
      }, typed);
      assert.equal(await page.evaluate(() => editor.getMarkdown()), typed.replace("(b)<!-- bymd:size=small", "(b)<!-- bymd:size=xl"), syntax);
      const result = await page.evaluate((typed) => {
        editor.command("undo");
        editor.setSelection(typed.indexOf("same"), typed.lastIndexOf("same") + 4);
        const crossCell = editor.command("bold");
        editor.setSelection(typed.indexOf("first"), typed.indexOf("second"));
        editor.command("heading", 2);
        return [crossCell, editor.getMarkdown()];
      }, typed);
      assert.deepEqual(result, [false, typed.replace("first", "## first")], syntax);
    }
  });

  await t.test("controls and hidden No-code boundaries keep edits in their owning block", async () => {
    const source = ["before **one** gap **two** end", "- [ ] task", "  - [ ] nested", "~~~js", "~~~", "after"].join("\r\n");
    for (const syntax of ["no-code", "clean", "assisted"]) {
      await page.evaluate(
        ({ source, syntax }) => {
          window.editor = byMDeditor(root, source, { syntax, animations: false });
          editor.setSelection(source.indexOf("one") + 1);
        },
        { source, syntax }
      );
      const task = page.locator(".byEDtask").first();
      await task.press("Control+b");
      assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
      await task.press("Space");
      assert.equal(await page.evaluate(() => editor.getMarkdown()), source.replace("[ ] task", "[x] task"));
    }
    await page.evaluate((source) => {
      editor.setSyntaxMode("no-code");
      editor.setMarkdown(source);
      editor.setSelection(source.indexOf("**one") + 1);
    }, source);
    assert.equal(await page.evaluate(() => editor.getSelection().focus), source.indexOf("one"));
    await page.evaluate((source) => editor.setSelection(3, source.indexOf("after") + 2), source);
    await page.keyboard.insertText("X");
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    await page.locator('.byEDgroup-fence [data-type="fenceClose"]').click();
    await page.keyboard.insertText("X");
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source.replace("~~~js\r\n", "~~~js\r\nX\r\n"));
    await page.evaluate(() => editor.command("undo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
  });

  if (engine === "chromium")
    await t.test("native IME commits at the original caret or selection in every mode", async () => {
      const cdp = await page.context().newCDPSession(page);
      const source = "one **aaa**\r\ntwo **aaa**\r\nend";
      const first = source.indexOf("aaa") + 1;
      try {
        for (const syntax of ["no-code", "clean", "assisted", "source"]) {
          for (const last of [first, source.lastIndexOf("aaa") + 2]) {
            await page.evaluate(
              ({ source, syntax, first, last }) => {
                window.changes = [];
                window.editor = byMDeditor(root, source, { syntax, animations: false, onChange: (text) => changes.push(text) });
                editor.setSelection(last, first);
                window.neighbor = root.querySelector(".byEDline:last-child");
              },
              { source, syntax, first, last }
            );
            await cdp.send("Input.imeSetComposition", { text: "a", selectionStart: 1, selectionEnd: 1 });
            assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
            await cdp.send("Input.insertText", { text: "a" });
            const expected = source.slice(0, first) + "a" + source.slice(last);
            assert.deepEqual(await page.evaluate(() => [editor.getMarkdown(), changes, editor.getSelection()]), [expected, [expected], { anchor: first + 1, focus: first + 1 }], syntax);
            if (syntax !== "source") assert.equal(await page.evaluate(() => neighbor.isConnected), true);
            await page.evaluate(() => editor.command("undo"));
            assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
            await page.evaluate(() => editor.command("redo"));
            assert.equal(await page.evaluate(() => editor.getMarkdown()), expected);
          }
        }
      } finally {
        await cdp.detach();
      }
    });

  await t.test("both toolbar rows stay together when the page or editor scrolls", async () => {
    const result = await page.evaluate(() => {
      const host = document.createElement("div");
      document.body.prepend(host);
      host.style.width = "28rem";
      const editor = byMDeditor(host, "# Section\n\n- A list item\n\n".repeat(40), { animations: false });
      const bar = host.querySelector(".byEDbar");
      const toolbar = host.querySelector(".byEDtoolbar");
      const credits = host.querySelector(".byEDcredits");

      function pinned(top) {
        const controls = bar.getBoundingClientRect();
        const tools = toolbar.getBoundingClientRect();
        const info = credits.getBoundingClientRect();
        return Math.abs(controls.top - top) <= 1 && Math.abs(tools.top - controls.bottom) <= 1 && info.top >= controls.top && info.bottom <= controls.bottom;
      }

      window.scrollTo(0, 240);
      const pagePinned = window.scrollY > 0 && pinned(0);
      window.scrollTo(0, 0);
      host.style.height = "24rem";
      host.style.overflow = "auto";
      host.scrollTop = 240;
      const top = host.getBoundingClientRect().top + host.clientTop;
      const embedPinned = host.scrollTop > 0 && pinned(top);
      editor.setToolbar(false);
      const collapsed = toolbar.hidden && Math.abs(host.querySelector(".byEDheader").getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom) <= 1;
      host.style.width = "60rem";
      const group = bar.querySelector(".byEDcontrols");
      function creditsBefore(control) {
        const info = credits.getBoundingClientRect();
        const next = control.getBoundingClientRect();
        const gutter = parseFloat(getComputedStyle(credits).marginInlineEnd);
        return gutter > 0 && Math.abs(next.left - info.right - parseFloat(getComputedStyle(group).columnGap) - gutter) <= 1 && info.top < next.bottom && info.bottom > next.top;
      }
      const beforePalette = creditsBefore(group.querySelector("select"));
      editor.setControls({ paletteSelect: false });
      const beforePreview = creditsBefore(group.querySelector('[data-message-label="preview"]'));
      editor.setControls({ paletteSelect: true });
      const paletteRestored = creditsBefore(group.querySelector("select"));
      editor.setControls({ toolbarToggle: false, syntaxSelect: false, paletteSelect: false, previewToggle: false, themeToggle: false, fontSizeControls: false });
      const info = credits.getBoundingClientRect();
      const creditsOnly = info.height > 0 && Math.abs(bar.getBoundingClientRect().right - parseFloat(getComputedStyle(bar).paddingRight) - info.right) <= 1;
      editor.setControls({ credits: false });
      const emptyBarHidden = bar.hidden;
      editor.destroy();
      host.remove();
      return { pagePinned, embedPinned, collapsed, beforePalette, beforePreview, paletteRestored, creditsOnly, emptyBarHidden };
    });
    assert.deepEqual(result, { pagePinned: true, embedPinned: true, collapsed: true, beforePalette: true, beforePreview: true, paletteRestored: true, creditsOnly: true, emptyBarHidden: true });
  });

  await t.test("live motion settings and preview theme follow the editor", async () => {
    const result = await page.evaluate(() => {
      const host = document.body.appendChild(document.createElement("div"));
      const editor = byMDeditor(host, "# Preview", { animations: false });
      editor.setAppearAnimation(true);
      const disabled = host.matches(".byVIEWappear, .byVIEWmotion");
      editor.setAnimations(true);
      const enabled = host.matches(".byVIEWmotion.byVIEWappear");
      editor.setPreview(true);
      const preview = host.querySelector(".byEDpreview");
      const heading = preview.querySelector("h1");
      editor.setTheme("dark");
      const dark = preview.matches(".dark:not(.light)");
      editor.setTheme("light");
      const light = preview.matches(".light:not(.dark)");
      const retained = heading === preview.querySelector("h1");
      editor.destroy();
      host.remove();
      return { disabled, enabled, dark, light, retained };
    });
    assert.deepEqual(result, { disabled: false, enabled: true, dark: true, light: true, retained: true });
  });

  await t.test("both toolbars and every editing mode follow the configured text size", async () => {
    for (const fontSize of [0.5, 3]) {
      const sizes = await page.evaluate((fontSize) => {
        const host = document.body.appendChild(document.createElement("div"));
        const editor = byMDeditor(host, "- example", { fontSize, animations: false });
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const measure = (selector, property) => parseFloat(getComputedStyle(host.querySelector(selector))[property]) / rem;
        const visual = measure(".byEDline", "fontSize");
        const control = measure(".byVIEWfontSize", "fontSize");
        const formatting = measure(".byEDtoolbar button", "fontSize");
        const decreaseDisabled = host.querySelector('[data-message-label="decreaseTextSize"]').disabled;
        const increaseDisabled = host.querySelector('[data-message-label="increaseTextSize"]').disabled;
        const indent = measure(".byEDgroup-bullet", "paddingLeft");
        const visualPadding = measure(".byEDsurface", "paddingLeft");
        editor.setSyntaxMode("source");
        const source = measure(".byEDsource", "fontSize");
        const sourcePadding = measure(".byEDsource", "paddingLeft");
        editor.setPreview(true);
        const preview = measure(".byEDpreview li", "fontSize");
        const frame = measure(".byEDpreview", "fontSize");
        editor.destroy();
        host.remove();
        return { visual, control, formatting, decreaseDisabled, increaseDisabled, indent, source, preview, frame, visualPadding, sourcePadding };
      }, fontSize);
      assert.deepEqual(sizes, {
        visual: fontSize,
        control: 0.875 * fontSize,
        formatting: 0.75 * fontSize,
        decreaseDisabled: fontSize === 0.5,
        increaseDisabled: fontSize === 3,
        indent: 1.75 * fontSize,
        source: 0.875 * fontSize,
        preview: fontSize,
        frame: fontSize,
        visualPadding: 1.5,
        sourcePadding: 1.5
      });
    }
  });

  await t.test("large controls leave room for editing on a narrow screen", async (t) => {
    const viewport = page.viewportSize();
    t.after(() => page.setViewportSize(viewport));
    const hostStyle = await page.addStyleTag({ content: "select { display: block; }" });
    t.after(() => hostStyle.evaluate((style) => style.remove()));
    await page.setViewportSize({ width: 320, height: 480 });
    await page.evaluate(() => {
      window.editor = byMDeditor(root, "Large text", { fontSize: 2.875, animations: false });
    });
    const group = page.getByRole("group", { name: "Text size", exact: true });
    const increase = group.getByRole("button", { name: "Increase text size" });
    await increase.click();
    assert.equal(await increase.isDisabled(), true);
    const singleLine = await page.locator(".byEDheading").evaluate((select) => {
      return select.offsetHeight <= select.parentElement.querySelector("button").offsetHeight;
    });
    assert.ok(singleLine, "The paragraph label and arrow stay on one line");
    const fits = await page.evaluate(() => {
      const tools = root.querySelector(".byEDtoolbars");
      return tools.scrollHeight > tools.clientHeight && tools.clientHeight <= innerHeight / 2 && document.documentElement.scrollWidth <= innerWidth;
    });
    assert.equal(fits, true);
    await page.getByRole("button", { name: "Divider", exact: true }).focus();
    assert.ok(await page.locator(".byEDtoolbars").evaluate((tools) => tools.scrollTop > 0));
    await group.getByRole("button", { name: "Reset text size" }).click();
    assert.equal(await increase.isEnabled(), true);
    await page.evaluate(() => editor.destroy());
  });

  await t.test("text size resets to the configured or inherited size and preserves the edit", async (t) => {
    t.after(() =>
      page.evaluate(() => {
        editor.destroy();
        root.style.removeProperty("font-size");
      })
    );
    await page.evaluate(() => {
      root.style.fontSize = "20px";
      window.editor = byMDeditor(root, "Selected text", { fontSize: "1.2em", animations: false });
      editor.setSelection(0, 8);
      editor.command("bold");
    });
    const size = () => page.locator("#viewer .byEDsurface").evaluate((surface) => getComputedStyle(surface).fontSize);
    const group = page.getByRole("group", { name: "Text size", exact: true });
    const selection = await page.evaluate(() => editor.getSelection());
    assert.equal(await size(), "24px");
    await group.getByRole("button", { name: "Increase text size" }).press("Enter");
    assert.equal(await size(), "26px");
    assert.deepEqual(await page.evaluate(() => editor.getSelection()), selection);
    assert.equal(await page.evaluate(() => editor.getMarkdown()), "**Selected** text");
    await page.locator('[data-command="link"]').click();
    assert.equal(await page.getByRole("dialog").evaluate((dialog) => getComputedStyle(dialog).fontSize), "26px");
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      editor.command("undo");
      editor.setPreview(true);
    });
    assert.equal(await page.locator(".byEDpreview p").innerText(), "Selected text");
    await group.getByRole("button", { name: "Decrease text size" }).press("Space");
    assert.equal(await page.locator(".byEDpreview p").evaluate((p) => getComputedStyle(p).fontSize), "24px");

    await page.evaluate(() => {
      window.editor = byMDeditor(root, "Next document");
      root.style.fontSize = "25px";
      editor.setLanguage("es");
    });
    assert.equal(await size(), "24px");
    await page.getByRole("button", { name: "Restablecer el tamaño del texto" }).click();
    assert.equal(await size(), "30px");
    await page.evaluate(() => {
      editor.destroy();
      window.editor = byMDeditor(root, "Inherited");
    });
    await group.getByRole("button", { name: "Decrease text size" }).click();
    assert.equal(await size(), "23px");
    await group.getByRole("button", { name: "Reset text size" }).click();
    assert.equal(await size(), "25px");
  });

  await t.test("editing commits exact source and undo/redo restores it", async () => {
    const source = "# Core\r\n\r\nOriginal";
    await page.evaluate((source) => {
      window.changes = [];
      window.editor = byMDeditor(root, source, {
        syntax: "source",
        animations: false,
        onChange: (value) => changes.push(value)
      });
    }, source);
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    await page.locator(".byEDsource").fill("# Changed\n\nText");
    assert.equal(await page.evaluate(() => editor.getMarkdown()), "# Changed\n\nText");
    assert.equal(await page.evaluate(() => changes.at(-1)), "# Changed\n\nText");
    await page.evaluate(() => editor.command("undo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    await page.evaluate(() => editor.command("redo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), "# Changed\n\nText");
  });

  await t.test("mode changes and preview preserve the authoritative source", async () => {
    const source = "# Core\r\n\r\n**keep** this\r\n";
    await page.evaluate((source) => editor.setMarkdown(source), source);
    for (const mode of ["assisted", "clean", "no-code", "source"]) {
      await page.evaluate((mode) => editor.setSyntaxMode(mode), mode);
      assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    }
    await page.evaluate(() => editor.setPreview(true));
    assert.equal(await page.locator(".byEDpreview h1").textContent(), "Core");
    assert.equal(await page.evaluate(() => editor.command("bold")), false);
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
  });

  await t.test("code language changes preserve fenced source, selection, and undo history", async () => {
    const source = '# Before\r\n\r\n  ~~~~js title="demo"\r\nconst n = 1;\r\n  ~~~~\r\n\r\nAfter\r\n';
    const anchor = source.indexOf("const") + 8,
      focus = anchor - 6;
    await page.evaluate(
      ({ source, anchor, focus }) => {
        window.editor = byMDeditor(root, source, { animations: false });
        editor.setSelection(anchor, focus);
      },
      { source, anchor, focus }
    );
    const picker = page.locator(".byEDcontextToolbar select");
    assert.equal(await picker.inputValue(), "js", "Existing language aliases remain selected");
    await picker.selectOption("python");
    const expected = source.replace("~~~~js", "~~~~python");
    assert.equal(await page.evaluate(() => editor.getMarkdown()), expected);
    assert.deepEqual(await page.evaluate(() => editor.getSelection()), {
      anchor: anchor + 4,
      focus: focus + 4
    });
    await page.evaluate(() => editor.command("undo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    assert.deepEqual(await page.evaluate(() => editor.getSelection()), { anchor, focus });
    await page.evaluate(() => editor.command("redo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), expected);
    assert.equal(await page.evaluate(() => editor.command("codeLanguage", "bad\nlanguage")), false);
    await page.evaluate(() => editor.setSelection(0));
    assert.equal(await page.evaluate(() => editor.command("codeLanguage", "json")), false, "Prose has no code language to change");
    await page.locator(".byEDgroup-fence").hover();
    await picker.selectOption("plain");
    assert.equal(await page.evaluate(() => editor.getMarkdown()), expected.replace("~~~~python", "~~~~plain"));
    assert.deepEqual(await page.evaluate(() => editor.getSelection()), { anchor: 0, focus: 0 }, "Hover controls retain the prose caret");
    await page.evaluate(() => {
      editor.setSyntaxMode("no-code");
      editor.setSelection(editor.getMarkdown().indexOf("const"));
    });
    await picker.selectOption("json");
    assert.equal(await page.locator('[data-type="fenceOpen"]').isVisible(), false);
    assert.equal(await page.evaluate(() => editor.getMarkdown()), expected.replace("~~~~python", "~~~~json"));
    await picker.press("Escape");
    assert.equal(await picker.isVisible(), false);
    await page.evaluate(() => editor.setPreview(true));
    assert.equal(await picker.isVisible(), false);
  });

  await t.test("image and code controls share their popup without losing sizing or translations", async () => {
    await page.route("https://image.test/logo.svg", (route) =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#777"/></svg>'
      })
    );
    const source = "![Sample](https://image.test/logo.svg)\r\n\r\n~~~js\r\nlet n = 1;\r\n~~~";
    await page.evaluate((source) => {
      window.editor = byMDeditor(root, source, { animations: false });
    }, source);
    const image = page.locator(".byEDimage");
    await image.click();
    await page.locator(".byEDcontextToolbar").getByRole("button", { name: "Small (160px)", exact: true }).click();
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source.replace(")", `)<!-- bymd:size=small -->`));
    await page.evaluate(() => editor.setLanguage("es"));
    await page.keyboard.press("Escape");
    await page.locator(".byEDgroup-fence").hover();
    assert.equal(await page.locator(".byEDcontextToolbar select").getAttribute("aria-label"), "Lenguaje");
    await page.evaluate(() => editor.setLanguage("fr"));
    await image.click();
    assert.equal(await page.locator(".byEDcontextToolbar").getByRole("button", { name: "Petite (160px)", exact: true }).getAttribute("aria-pressed"), "true");
    await image.focus();
    await image.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-pressed")), "true");
    await page.evaluate(() => editor.command("undo"));
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
    assert.equal(await page.locator(".byEDstatus").isVisible(), false);
    await page.evaluate(() => {
      editor.setSyntaxMode("assisted");
      editor.setControls({ statusBar: true });
    });
    assert.equal(await page.locator(".byEDstatus").isVisible(), true);
  });

  await t.test("table actions preserve cell source, mixed line endings, selection, and atomic history", async () => {
    const source = "\uFEFFBefore\r\n\r\n| Name  | Role |\r\n| :--- | ---: |\n| A\\|B | `x|y` |\r| Sam | Designer |\n\nAfter\r\n";
    const anchor = source.indexOf("x|y") + 3,
      focus = anchor - 3;
    const expected = {
      tableRowAbove: source.replace("| A\\|B", "|   |   |\r| A\\|B"),
      tableRowBelow: source.replace("\r| Sam", "\r|   |   |\r| Sam"),
      tableRowRemove: source.replace("| A\\|B | `x|y` |\r", ""),
      tableColumnLeft: source.replace("| Role |", "| Column 2 | Role |").replace("| ---: |", "| --- | ---: |").replace("| `x|y` |", "|  | `x|y` |").replace("| Designer |", "|  | Designer |"),
      tableColumnRight: source.replace("| Role |", "| Role | Column 3 |").replace("| ---: |", "| ---: | --- |").replace("| `x|y` |", "| `x|y` |  |").replace("| Designer |", "| Designer |  |"),
      tableColumnRemove: source.replace(" Role |", "").replace(" ---: |", "").replace(" `x|y` |", "").replace(" Designer |", "")
    };
    for (const syntax of ["no-code", "clean", "assisted"]) {
      for (const [action, markdown] of Object.entries(expected)) {
        await page.evaluate(
          ({ source, syntax, anchor, focus }) => {
            window.changes = [];
            window.editor = byMDeditor(root, source, {
              syntax,
              language: "en",
              animations: false,
              onChange: (value) => changes.push(value)
            });
            editor.setSelection(anchor, focus);
          },
          { source, syntax, anchor, focus }
        );
        assert.equal(await page.evaluate((action) => editor.command(action), action), true, `${syntax}: ${action}`);
        assert.equal(await page.evaluate(() => editor.getMarkdown()), markdown, `${syntax}: ${action}`);
        assert.equal(await page.evaluate(() => changes.length), 1, "One callback per action");
        await page.evaluate(() => editor.command("undo"));
        assert.equal(await page.evaluate(() => editor.getMarkdown()), source);
        assert.deepEqual(await page.evaluate(() => editor.getSelection()), { anchor, focus });
        await page.evaluate(() => editor.command("redo"));
        assert.equal(await page.evaluate(() => editor.getMarkdown()), markdown);
      }
    }
  });

  await t.test("table controls follow the current cell, support keyboards, and guard the header and final column", async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    const source = "Before\n\n| A | B |\n| --- | --- |\n| one | two |\n\nAfter";
    await page.evaluate((source) => {
      window.editor = byMDeditor(root, source, { syntax: "no-code", animations: false });
      editor.setSelection(source.indexOf("two"));
    }, source);
    const popup = page.locator(".byEDcontextToolbar"),
      surface = page.locator(".byEDsurface");
    await popup.getByRole("button", { name: "Column left", exact: true }).click();
    assert.equal(await page.locator('[data-type="tableHeader"] th').count(), 3);
    assert.equal(await page.locator('[data-type="tableRow"] td').count(), 3);
    await popup.getByRole("button", { name: "Remove Column", exact: true }).click();
    assert.equal(await page.evaluate(() => editor.getMarkdown()), source, "Adding/removing a column retains existing padding exactly");
    await surface.press("Alt+F10");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Row above");
    await page.keyboard.press("ArrowDown");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Row below");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Column right");
    await page.keyboard.press("End");
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Remove Column");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator('[data-type="tableHeader"] th').count(), 1);
    assert.equal(await popup.getByRole("button", { name: "Remove Column", exact: true }).isDisabled(), true);
    await page.keyboard.press("Escape");
    await popup.waitFor({ state: "hidden" });
    assert.equal(await surface.evaluate((element) => element === document.activeElement), true);
    await page.evaluate(() => editor.command("tableRowRemove"));
    assert.equal(await page.locator('[data-type="tableRow"]').count(), 0);
    assert.equal(await popup.getByRole("button", { name: "Remove Row", exact: true }).isDisabled(), true);
    assert.equal(await page.evaluate(() => editor.command("tableRowRemove")), false);
    assert.equal(await page.evaluate(() => editor.command("tableColumnRemove")), false);
    await page.evaluate(() => editor.setLanguage("es"));
    await popup.getByRole("button", { name: "Fila abajo", exact: true }).click();
    assert.equal(await page.locator('[data-type="tableRow"]').count(), 1);
    const bounds = await popup.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 361, "Controls fit the narrow viewport");
    await page.evaluate(() => editor.setPreview(true));
    assert.equal(await popup.isVisible(), false);
    assert.equal(await page.evaluate(() => editor.command("tableColumnRight")), false);
    await page.evaluate(() => {
      editor.setPreview(false);
      editor.setSyntaxMode("source");
    });
    assert.equal(await popup.isVisible(), false);
    assert.equal(await page.evaluate(() => editor.command("tableRowBelow")), false);
    await page.setViewportSize({ width: 1280, height: 720 });
  });

  await t.test("table popup follows the caret and edits the actual cell after pointer and keyboard moves", async () => {
    const source = "| A | B | C |\n| --- | --- | --- |\n|   |   | last |\n| one | two | three |\n| four | five | six |\n\nAfter";
    const inserted = source
      .replace("| A | B | C |", "| A | Column 2 | B | C |")
      .replace("| --- | --- | --- |", "| --- | --- | --- | --- |")
      .replace("|   |   | last |", "|   |  |   | last |")
      .replace("| one | two | three |", "| one |  | two | three |")
      .replace("| four | five | six |", "| four |  | five | six |");
    const popup = page.locator(".byEDcontextToolbar");
    for (const syntax of ["no-code", "clean", "assisted"]) {
      await page.evaluate(
        ({ source, syntax }) => {
          window.editor = byMDeditor(root, source, {
            syntax,
            language: "en",
            animations: false,
            toolbar: false
          });
        },
        { source, syntax }
      );
      const cells = page.locator('[data-type="tableRow"]').first().locator("td");
      await cells.nth(0).click();
      assert.equal(await page.evaluate(() => editor.getSelection().focus), source.indexOf("|   |   | last |") + 4);
      const left = await popup.boundingBox();
      await cells.nth(1).click();
      assert.equal(await page.evaluate(() => editor.getSelection().focus), source.indexOf("|   |   | last |") + 8);
      const middle = await popup.boundingBox();
      assert.ok(middle.x > left.x + 100, `${syntax}: popup follows columns within one row`);
      const grid = await popup.locator("button").evaluateAll((buttons) =>
        buttons.map((button) => ({
          label: button.getAttribute("aria-label"),
          x: button.offsetLeft,
          y: button.offsetTop
        }))
      );
      assert.deepEqual(
        grid.map((button) => button.label),
        ["Row above", "Column left", "Row below", "Column right", "Remove Row", "Remove Column"]
      );
      assert.equal(grid[0].y, grid[1].y);
      assert.equal(grid[2].y, grid[3].y);
      assert.equal(grid[4].y, grid[5].y);
      assert.ok(grid[0].y < grid[2].y && grid[2].y < grid[4].y && grid[0].x < grid[1].x);
      await page.keyboard.type("X");
      assert.deepEqual(await cells.locator(".byEDcell").allTextContents(), ["", "X", "last"], `${syntax}: the empty cell owns typing`);
      await page.evaluate(() => editor.command("undo"));
      await popup.getByRole("button", { name: "Column left", exact: true }).click();
      assert.equal(await page.evaluate(() => editor.getMarkdown()), inserted, `${syntax}: insert beside the clicked empty cell`);
      await page.keyboard.press("Tab");
      await popup.getByRole("button", { name: "Column right", exact: true }).click();
      assert.deepEqual(await page.locator('[data-type="tableHeader"] .byEDcell').allTextContents(), ["A", "Column 2", "B", "Column 4", "C"], `${syntax}: use the cell reached by Tab`);
      await page.evaluate(() => {
        editor.command("undo");
        editor.command("undo");
      });
      for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
      const nextRow = await popup.boundingBox();
      assert.ok(nextRow.y > middle.y, `${syntax}: popup follows the caret to another row`);
      await popup.getByRole("button", { name: "Remove Row", exact: true }).click();
      assert.equal(await page.evaluate(() => editor.getMarkdown()), source.replace("| one | two | three |\n", ""), `${syntax}: remove the caret's row`);
      await page.evaluate(() => editor.setSelection(editor.getMarkdown().indexOf("last") + 1));
      const beforeArrow = await popup.boundingBox();
      await page.keyboard.press("ArrowRight");
      await page.waitForFunction((x) => document.querySelector(".byEDcontextToolbar").getBoundingClientRect().x > x, beforeArrow.x);
      assert.ok((await popup.boundingBox()).x > beforeArrow.x, `${syntax}: popup follows the caret inside one cell`);
      await page.evaluate(() => editor.setSelection(editor.getMarkdown().indexOf("After")));
      assert.equal(await popup.isVisible(), false, "Leaving the table dismisses its controls");
    }
  });

  await t.test("column edits handle borderless tables, short rows, and adjacent tables", async () => {
    const source = "A | B | C\r\n:--- | ---: | :---:\n`x|y` | v\\|w\r\n| only |\n\n| Keep |\n| --- |\n| exact |";
    await page.evaluate((source) => {
      window.editor = byMDeditor(root, source, { animations: false });
      editor.setSelection(source.indexOf("C"));
      editor.command("tableColumnRight");
    }, source);
    assert.deepEqual(
      await page
        .locator(".byEDgroup-table")
        .first()
        .locator("tr:not([data-type=tableDelimiter])")
        .evaluateAll((rows) => rows.map((row) => row.cells.length)),
      [4, 4, 4]
    );
    assert.ok((await page.evaluate(() => editor.getMarkdown())).endsWith("\n\n| Keep |\n| --- |\n| exact |"));
    await page.evaluate(() => {
      editor.command("undo");
      editor.setSelection(editor.getMarkdown().indexOf("B"));
      editor.command("tableColumnRemove");
      editor.command("tableColumnRemove");
    });
    assert.equal(await page.locator(".byEDgroup-table").count(), 2);
    assert.equal(await page.locator(".byEDgroup-table").first().locator("th .byEDcell").textContent(), "A");
    assert.ok((await page.evaluate(() => editor.getMarkdown())).includes("`x|y`"), "Code-span pipes remain inside their cell");
    const limits = await page.evaluate(() => {
      editor.setMarkdown("");
      editor.command("table", { rows: 100, columns: 20 });
      editor.setSelection(editor.getMarkdown().indexOf("Column 1"));
      return ["tableRowAbove", "tableRowBelow", "tableColumnLeft", "tableColumnRight"].map((action) => editor.command(action));
    });
    assert.deepEqual(limits, [false, false, false, false], "Structural controls respect the existing insertion limits");
  });

  await t.test("code fences resize with syntax reveal and collapse without changing source", async () => {
    const result = await page.evaluate(async () => {
      const source = "Before\n\n~~~js\nconst flag = true;\n~~~\n\nAfter";
      window.editor = byMDeditor(root, source, { animations: true });
      editor.setSelection(0);
      await new Promise(requestAnimationFrame);
      const group = root.querySelector(".byEDgroup-fence");
      const collapsed = group.getBoundingClientRect().height;
      // Seeking real CSS transitions makes both intermediate layouts deterministic.
      /** Sample and finish the fence-row transitions. @returns {Promise<Object>} Intermediate and final block heights. */
      const sample = async () => {
        await new Promise(requestAnimationFrame);
        const transitions = group.getAnimations({ subtree: true }).filter((animation) => ["block-size", "height"].includes(animation.transitionProperty));
        for (const animation of transitions) {
          animation.pause();
          animation.currentTime = animation.effect.getTiming().duration / 2;
        }
        const middle = group.getBoundingClientRect().height;
        for (const animation of transitions) animation.finish();
        await Promise.all(transitions.map((animation) => animation.finished));
        await new Promise(requestAnimationFrame);
        return { count: transitions.length, middle, end: group.getBoundingClientRect().height };
      };
      editor.setSelection(source.indexOf("const"));
      const opening = await sample();
      editor.setSelection(0);
      const closing = await sample();
      editor.setAnimations(false);
      editor.setSelection(source.indexOf("const"));
      return {
        supported: CSS.supports("interpolate-size", "allow-keywords"),
        collapsed,
        opening,
        closing,
        immediate: group.getBoundingClientRect().height,
        source: editor.getMarkdown(),
        expected: source
      };
    });
    assert.equal(result.source, result.expected);
    assert.ok(result.opening.end > result.collapsed, JSON.stringify(result));
    assert.equal(result.closing.end, result.collapsed, JSON.stringify(result));
    assert.equal(result.immediate, result.opening.end);
    if (result.supported) {
      assert.equal(result.opening.count, 2);
      assert.equal(result.closing.count, 2);
      assert.ok(result.opening.middle > result.collapsed && result.opening.middle < result.opening.end);
      assert.ok(result.closing.middle > result.collapsed && result.closing.middle < result.opening.end);
    }
  });

  await t.test("preview keeps untrusted content inert and disposal removes owned UI", async () => {
    await page.evaluate(() => {
      editor.setMarkdown(
        `<img src="x" onerror="window.injected=1" />

          [bad](javascript:alert(1))`
      );
      editor.setPreview(true);
    });
    assert.equal(await page.locator(".byEDpreview img, .byEDpreview script, .byEDpreview a[href^='javascript:']").count(), 0);
    assert.equal(await page.evaluate(() => window.injected), undefined);
    await page.evaluate(() => editor.destroy());
    assert.equal(await page.locator("#viewer").evaluate((element) => element.childNodes.length), 0);
  });

  await t.test("loads a source URL through the public API", async () => {
    const url = "https://files.test/sample";
    await page.route(url, (route) =>
      route.fulfill({
        contentType: "text/plain",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: "# Editable file\n\n[Guide](./guide.md) ![Logo](./logo.png)"
      })
    );
    const displayed = await page.evaluate(async (url) => {
      const editor = byMDeditor(root, url);
      await editor.ready;
      editor.setPreview(true);
      return editor.getMarkdown();
    }, url);
    assert.match(displayed, /Editable file/);
    if (await page.evaluate(() => !!byMDviewer.dialects)) {
      assert.equal(await page.locator(".byEDpreview a.byMDlink").getAttribute("href"), new URL("./guide.md", url).href);
      assert.equal(await page.locator(".byEDpreview img").getAttribute("src"), new URL("./logo.png", url).href);
    }
  });

  await t.test("a local edit takes precedence over the initial URL", async () => {
    const result = await page.evaluate(async () => {
      const editor = byMDeditor(root, "./pending.md", { syntax: "source" });
      editor.setMarkdown("my edit");
      return [await editor.ready, editor.getMarkdown()];
    });
    assert.deepEqual(result, [false, "my edit"]);
  });

  await t.test("rejecting a replacement preserves the pending document", async () => {
    const result = await page.evaluate(async () => {
      const editor = byMDeditor(root, "https://files.test/sample", { syntax: "source" });
      const errors = [];
      for (const value of [null, "x".repeat(2000001)]) {
        try {
          editor.setMarkdown(value);
        } catch (error) {
          errors.push(error.name);
        }
      }
      return [errors, await editor.ready, editor.getMarkdown()];
    });
    assert.deepEqual(result[0], ["TypeError", "RangeError"]);
    assert.equal(result[1], true);
    assert.match(result[2], /Editable file/);
  });

  assert.deepEqual(errors, [], "No uncaught browser errors");
});
