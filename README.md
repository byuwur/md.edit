# MD.edit

<!--
  File: README.md
  Desc: Introduces MD.edit and documents its usage and setup.
  Deps: None.
  Copyright (c) 2026 Andres Trujillo [Mateus] byUwUr
-->

Edit Markdown visually or as source and preview the result.

[Live playground](https://mdedit.byuwur.co/) · [HTML quick start](#quick-start) · [npm and frameworks](#npm-and-frameworks)

![MD.edit preview](prev.jpg)

## Index

1. [Quick start](#quick-start)
2. [Try it](#try-it)
3. [Downloads](#downloads)
4. [API and options](#api-and-options)
5. [Themes](#themes)
6. [Checks and releases](#checks-and-releases)
7. [Related projects](#related-projects)
8. [License](#license)

## Quick start

### <img src="https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/html5/html5-original.svg" width="18" alt="" /> HTML

```html
<link href="https://cdn.jsdelivr.net/gh/byuwur/md.view@latest/md.min.css" rel="stylesheet" />
<link href="https://cdn.jsdelivr.net/gh/byuwur/code.view@latest/code.min.css" rel="stylesheet" />
<link href="https://cdn.jsdelivr.net/gh/byuwur/md.edit@latest/md.edit.min.css" rel="stylesheet" />
<script src="https://cdn.jsdelivr.net/gh/byuwur/code.view@latest/code.min.js" defer></script>
<script src="https://cdn.jsdelivr.net/gh/byuwur/md.view@latest/md.min.js" defer></script>
<script src="https://cdn.jsdelivr.net/gh/byuwur/md.edit@latest/md.edit.min.js" defer></script>

<div id="document" class="light" data-theme="github"></div>
<script>
  document.addEventListener("DOMContentLoaded", () => {
    const editor = byMDeditor(document.getElementById("document"), "# Hello\n\nStart writing.", {
      syntax: "clean",
      onChange(markdown) {
        // Your application handles saving.
      }
    });

    // Read this when your application saves or submits the document.
    const markdown = editor.getMarkdown();
  });
</script>
```

Pin a published tag in place of `@latest` for a fixed version. Visual modes require MD.view; source editing works on its own. Without CODE.view, fenced code stays editable as plain text. Your application owns saving.

### Offline use and Content Security Policy

For an offline host, serve `md.edit.js`, `md.edit.css`, `md.js`, and `md.css` locally, plus `code.js` and `code.css` when highlighting is wanted. MD is required for visual modes and Preview; CODE is optional. Extra palettes require local `md.themes.css`. Remove the Font Awesome `@import` from your local editor stylesheet to use text labels, or host that stylesheet and its referenced fonts locally. Keep `controlsCompact: false` when omitting icons. Content images also need local URLs for offline display.

Allow the script and style origins in your CSP. Authorize inline initialization and custom theme CSS separately, or move them into local files. The controls use static HTML templates and do not support enforced Trusted Types. Font Awesome needs `font-src`, and Markdown images need their origins in `img-src`.

### npm and frameworks

Use plain JavaScript, a web component or an adapter for React, Vue, Svelte, Angular or Solid.

```sh
npm install @byuwur/md.edit
```

The examples import the base stylesheet. Add `@byuwur/md.edit/themes.css` for optional palettes. The package uses modern ES modules with top-level await. Mount it on the client. The browser uses the first loaded copy of this library’s classic global.

| Entry                                 | Verified consumer versions                                               |
| ------------------------------------- | ------------------------------------------------------------------------ |
| Vanilla JS and native custom elements | Modern browsers with ES modules and top-level await. No framework peer.  |
| React                                 | 16.8.0 through 19.x (hooks)                                              |
| Vue                                   | 2.7.16, or 3.2.38 through 3.x (Markdown model binding and undo)          |
| Svelte                                | 5.59.0 through 5.x (component source and compiled client/server entries) |
| Solid                                 | 1.5.0 through 1.x (typed package exports)                                |
| Angular core and forms                | 21.2.26 through 22.x (partially compiled with Angular 21.2.26)           |

Optional peers use minimum versions only. Check the table for Vue 3 compatibility. Solid 2.0.5 lacks the required exports. TypeScript consumers need a resolver that understands package exports and `.d.mts`. The early React, Vue and Solid boundaries were checked with TypeScript 4.7.4 and NodeNext resolution. Preact/compat, Next.js, Nuxt, SvelteKit and Astro are application recipes.

The npm entry depends on MD.view for preview and visual modes. In a classic-script host, source mode can run with MD.edit alone. Load CODE.view when you want highlighted fences.

MD.view installs with the editor. React uses `value` and `onChange`, Vue supports `v-model`, Svelte supports `bind:value`, and Angular supports `FormControl`. Reflected user edits keep the active document. Changing an initialization-only setting or loading a new URL can recreate the native editor and reset undo history.

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/javascript/javascript-original.svg" width="18" alt="" /> Vanilla JS</summary>

`src/main.js`

```javascript
import { createInstance } from "@byuwur/md.edit";
import "@byuwur/md.edit/style.css";

const host = document.createElement("div");
document.body.append(host);
const view = createInstance(host, "# Example");
await view.ready;
// Call view.update(value, options) for changes and view.destroy() on unmount.
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/react/react-original.svg" width="18" alt="" /> React</summary>

`src/App.jsx`

```jsx
import React, { useState } from "react";
import MDedit from "@byuwur/md.edit/react";
import "@byuwur/md.edit/style.css";

export default function App() {
  const [value, setValue] = useState("# Example");
  return <MDedit value={value} onChange={setValue} />;
}
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/angular/angular-original.svg" width="18" alt="" /> Angular</summary>

`src/main.ts`

```typescript
import { Component } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { bootstrapApplication } from "@angular/platform-browser";
import MDedit from "@byuwur/md.edit/angular";
import "@byuwur/md.edit/style.css";

@Component({
  selector: "app-root",
  standalone: true,
  imports: [FormsModule, MDedit],
  template: '<MDedit [(ngModel)]="value" />'
})
class App {
  value = "# Example";
}

bootstrapApplication(App).catch(console.error);
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/vuejs/vuejs-original.svg" width="18" alt="" /> Vue</summary>

`src/App.vue`

```vue
<script setup>
import { ref } from "vue";
import MDedit from "@byuwur/md.edit/vue";
import "@byuwur/md.edit/style.css";

const value = ref("# Example");
</script>

<template>
  <MDedit v-model="value" />
</template>
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/svelte/svelte-original.svg" width="18" alt="" /> Svelte</summary>

`src/App.svelte`

```svelte
<script>
  import MDedit from "@byuwur/md.edit/svelte";
  import "@byuwur/md.edit/style.css";

  let value = $state("# Example");
</script>

<MDedit bind:value />
```

</details>

<details>
<summary><img src="https://github.com/solidjs.png?size=48" width="18" alt="" /> Solid</summary>

`src/App.jsx`

```jsx
import { createSignal } from "solid-js";
import MDedit from "@byuwur/md.edit/solid";
import "@byuwur/md.edit/style.css";

export default function App() {
  const [value, setValue] = createSignal("# Example");
  return <MDedit value={value()} onChange={setValue} />;
}
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/preactjs/preact-www@f934b07c6929c03bc72701a9c141afdacfed481e/src/assets/app-icon.png" width="18" alt="" /> Preact</summary>

Use a Preact project with `@preact/preset-vite`, which aliases React to `preact/compat`.

`src/app.jsx`

```jsx
import React, { useState } from "react";
import MDedit from "@byuwur/md.edit/react";
import "@byuwur/md.edit/style.css";

export function App() {
  const [value, setValue] = useState("# Example");
  return <MDedit value={value} onChange={setValue} />;
}

export default App;
```

</details>

<details>
<summary><img src="https://assets.vercel.com/image/upload/v1662130559/nextjs/Icon_dark_background.png" width="18" alt="" /> Next.js</summary>

`app/page.jsx`

```jsx
"use client";

import React, { useState } from "react";
import MDedit from "@byuwur/md.edit/react";
import "@byuwur/md.edit/style.css";

export default function App() {
  const [value, setValue] = useState("# Example");
  return <MDedit value={value} onChange={setValue} />;
}
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/nuxt/nuxt.com@1f83e35d457732b156cc3be1a6f0c726c1496220/public/icon.png" width="18" alt="" /> Nuxt</summary>

`app/app.vue`

```vue
<script setup>
import { ref } from "vue";
import MDedit from "@byuwur/md.edit/vue";
import "@byuwur/md.edit/style.css";

const value = ref("# Example");
</script>

<template>
  <MDedit v-model="value" />
</template>
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/sveltejs/svelte.dev@7fb7bc77f670eab419ca992eccc2b8d7b01138f6/apps/svelte.dev/static/favicon.png" width="18" alt="" /> SvelteKit</summary>

`src/routes/+page.svelte`

```svelte
<script>
  import MDedit from "@byuwur/md.edit/svelte";
  import "@byuwur/md.edit/style.css";

  let value = $state("# Example");
</script>

<MDedit bind:value />
```

</details>

<details>
<summary><img src="https://github.com/withastro.png?size=48" width="18" alt="" /> Astro</summary>

`src/pages/index.astro`

```astro
---
import { MDedit } from "@byuwur/md.edit/element";
import "@byuwur/md.edit/style.css";
---

<MDedit value={"# Example"} />
<script>
  import { defineElement } from "@byuwur/md.edit/element";
  defineElement();
</script>
```

</details>

<details>
<summary><img src="https://cdn.jsdelivr.net/gh/webcomponents/webcomponents-icons@9e5e637a1951c1e27dd06ca7076fb28ced4e8f77/logo/logo_48x48.png" width="18" alt="" /> Web Components</summary>

The native HTML tag is `<by-md-edit>`. `defineElement()` registers it and returns its constructor.

`src/main.js`

```javascript
import { defineElement } from "@byuwur/md.edit/element";
import "@byuwur/md.edit/style.css";

const MDedit = defineElement();
const element = new MDedit();
element.value = "# Example";
document.body.append(element);
```

</details>

## Try it

[Playground](https://mdedit.byuwur.co/)

The library contains no tracking. The [privacy policy](https://byuwur.co/privacy/dotview) and [cookie policy](https://byuwur.co/cookies/dotview) apply only to the hosted landing page and playground.

Run `node __tests__/serve.cjs` and open [the local playground](http://127.0.0.1:4173) to try editing, file import, starter export and Print / PDF.

## Downloads

[ZIP](https://github.com/byuwur/md.edit/releases/latest/download/md.edit.zip) · [Minified ZIP](https://github.com/byuwur/md.edit/releases/latest/download/md.edit.minified.zip)

## API and options

1. [API](#api)
2. [Options](#options)
3. [Languages](#languages)
4. [Supported Markdown and limits](#supported-markdown-and-limits)

The second argument accepts a string or an `HTMLElement` containing Markdown. Omit it to use the target's text. Each container owns its own state, history, and selection; initializing it again destroys its previous editor.

Inline documents stay local. URL loading makes one request for the initial document.

### API

A source string beginning with `https://`, `http://`, `/`, `./`, or `../` and containing no whitespace loads a file. Use `{ url: "example.md" }` for a bare filename. To display a URL string literally, pass `{ sourceType: "text" }` in the options.

```javascript
const editor = byMDeditor(target, "./example.md");
await editor.ready;
```

Editing the document or passing valid text to `setMarkdown()` cancels a pending initial load. Relative URLs resolve against the page. Cross-origin files require CORS. A failed or superseded load resolves `ready` to `false`. Remote files are limited to 6 MiB each.

```javascript
editor.getMarkdown();
editor.setMarkdown("# Another document"); // Replaces the source and clears undo history.
editor.setSyntaxMode("assisted");
editor.setDialect("gfm");
editor.setToolbar(false);
editor.setControls({ syntaxSelect: false, previewToggle: false, themeToggle: false });
editor.setAnimations(false);
editor.setAppearAnimation(true); // Requires animations to be enabled.
editor.setPreview(true);
editor.setTheme("dark");
editor.setPalette("github");
editor.getLanguage(); // Resolved language tag.
editor.setLanguage("es");
editor.focus();
editor.destroy();
```

`getMarkdown()` returns the last committed source. During IME composition, the browser owns the composing text until `compositionend`; reading the source does not interrupt it.

`onChange` is synchronous. Debounce expensive application work such as storage or remote requests outside the editor. Mode, theme, and selection changes do not call it.

`setControls(options)` also accepts `controlsCompact: true` for icon-only buttons; `false` restores their labels. It changes the visibility of `credits`, `toolbarToggle`, `syntaxSelect`, `previewToggle`, `themeToggle`, `fontSizeControls`, `paletteSelect`, and `statusBar` without rebuilding the document or resetting selection/history. Omitted keys retain their current values; `false` hides a control. Use `setToolbar()` for the formatting tools themselves. An empty control bar is hidden automatically.

`getSelection()` returns `{ anchor, focus }`. `setSelection(anchor, focus = anchor)` accepts UTF-16 source offsets, like JavaScript string indexes; reverse ranges preserve their direction. No-code projects positions inside hidden syntax onto visible text; read-only blocks expose their source boundaries. Select All still includes the complete Markdown.

`command(name, value?)` exposes the same formatting actions:

| Commands                                                                              | Value                                                                                                                                        |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `bold`, `italic`, `strikethrough`, `inlineCode`                                       | None                                                                                                                                         |
| `heading`                                                                             | Level 1-6; `0` means paragraph                                                                                                               |
| `paragraph`, `bulletList`, `orderedList`, `checklist`, `blockquote`, `horizontalRule` | None                                                                                                                                         |
| `link`, `image`                                                                       | `{ url, label }`; images also accept optional `size`; omit to open the insertion dialog                                                      |
| `imageSize`                                                                           | `"default"`, `"original"`, `"xs"`, `"small"`, `"regular"`, `"large"`, or `"xl"`; resize the selected image or the image containing the caret |
| `table`                                                                               | `{ rows, columns }`; omit for the size dialog; rows exclude the header                                                                       |
| `tableRowAbove`, `tableRowBelow`, `tableRowRemove`                                    | None; insert/remove a data row at the current cell in a visual editing mode                                                                  |
| `tableColumnLeft`, `tableColumnRight`, `tableColumnRemove`                            | None; insert/remove a column at the current cell in a visual editing mode                                                                    |
| `codeBlock`                                                                           | Language string, or `""` for plain code; omit for the language dialog                                                                        |
| `codeLanguage`                                                                        | Language string, or `"plain"` for plain code; change the hovered or current fenced block in a visual editing mode                            |
| `undo`, `redo`                                                                        | None                                                                                                                                         |

`destroy()` removes owned DOM and listeners and releases history. Keep the source before destroying if your application needs it. Read the library version with `byMDeditor.VERSION`.

Initialization and `setMarkdown()` throw `TypeError` for unsupported source types and `RangeError` above the document-size limit. `setSyntaxMode()`, `setTheme()`, and `setPalette()` throw `RangeError` for invalid names. `command()` returns `false` when an operation is unavailable, including in Preview; a command that opens a dialog may return before insertion. There is no asynchronous `ready` controller.

`language` and `setLanguage()` reject malformed language tags with `RangeError`. `translations` must be an object of string values; invalid overrides throw `TypeError` before replacing an existing editor.

Destroying an editor commits any active composition before cleanup, so `onChange` may run during teardown. Dispose the editor before removing its host, and keep application callbacks valid through that step. Duplicate script imports preserve the installed API.

### Options

| Option             | Default                                 | Meaning                                                                                                                     |
| ------------------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `dialect`          | `"gfm"`                                 | Markdown dialect for editing and Preview. Use `"commonmark"` for core syntax.                                               |
| `showCodeLanguage` | `true`                                  | Display a fence’s declared language in Preview.                                                                             |
| `syntax`           | `"clean"`                               | `"no-code"`, `"clean"`, `"assisted"`, or `"source"`.                                                                        |
| `language`         | `"auto"`                                | Controls language; a language tag such as `"es"`, or automatic detection.                                                   |
| `translations`     | `{}`                                    | Per-instance text overrides, using the keys in `byMDeditor.locales.en`.                                                     |
| `animations`       | `true`                                  | Animate editor interactions and theme backgrounds. Overrides the system motion preference.                                  |
| `appearAnimation`  | `false`                                 | Fade the editor in on each mount when `animations` is enabled.                                                              |
| `toolbar`          | `true`                                  | Show formatting tools; users can collapse them.                                                                             |
| `toolbarToggle`    | `true`                                  | Show the Formatting button that opens or closes the toolbar.                                                                |
| `credits`          | `true`                                  | Show attribution beside the controls in the sticky toolbar.                                                                 |
| `controlsCompact`  | `false`                                 | Hide button labels while retaining icons, tooltips, and accessible names.                                                   |
| `syntaxSelect`     | `true`                                  | Show the editing-mode selector.                                                                                             |
| `previewToggle`    | `true`                                  | Show the Preview button.                                                                                                    |
| `themeToggle`      | `true`                                  | Show the light/dark theme switch.                                                                                           |
| `fontSizeControls` | `true`                                  | Show the buttons that decrease, reset, or increase the size of the entire editor.                                           |
| `statusBar`        | `false`                                 | Show editing status and guidance.                                                                                           |
| `shortcuts`        | `true`                                  | Enable Ctrl/Cmd+B, I, Z, Shift+Z, and Y.                                                                                    |
| `codeHighlighting` | `true`                                  | Use CODE.view for fenced-code colors while editing and in Preview.                                                          |
| `theme`            | Container theme, otherwise light        | `"light"` or `"dark"`; named palettes use container attributes below.                                                       |
| `palette`          | Container palette, otherwise `"github"` | `"github"`, `"monokai"`, `"solarized"`, `"high-contrast"`, or a custom CSS theme name.                                      |
| `fontSize`         | Container size                          | Number in rem or a CSS size such as `"1.25em"` or `"20px"`; bounded to `0.5rem`-`3rem`.                                     |
| `paletteSelect`    | `true`                                  | Show the palette selector; themes remain available through the API when hidden.                                             |
| `label`            | Localized "Document"                    | Accessible name for the editable document; an explicit value survives language changes.                                     |
| `placeholder`      | Localized "Start writing..."            | Hint for an empty editing surface; an explicit value survives language changes.                                             |
| `tools`            | All tools                               | Array of command names, plus `"heading"` for the paragraph-style selector.                                                  |
| `historyLimit`     | `200`                                   | Maximum undo entries, clamped to 0 to 1000. History also has a two-million-character budget; one large entry may exceed it. |
| `onChange`         | -                                       | Called with the complete Markdown after a committed edit or `setMarkdown()`.                                                |
| `onMeasure`        | -                                       | Optional development callback receiving `{ operation, duration, ... }` samples in milliseconds.                             |

The control bar and formatting toolbar stay together at the top while you scroll, including when buttons wrap. For a smaller toolbar: `tools: ["heading", "bold", "italic", "link", "undo", "redo"]`. Set `controlsCompact: true` to hide button labels. Button titles include the supported Ctrl/Cmd shortcuts for Bold, Italic, Undo, and Redo when `shortcuts` is enabled. The paragraph-style menu previews the document's heading sizes in browsers supporting customizable selects; other browsers keep the standard text menu.

Use `editor.setAnimations(false)` to change motion without recreating the editor or resetting selection/history.

#### Syntax and Preview

**No-code** keeps Markdown delimiters hidden, including in the active line or code block. Format text with the toolbar. An inline formatting command at an empty caret inserts selected placeholder text for you to replace. **Clean** hides completed delimiters and reveals them in the active line. Code fences reveal together and resize their block with the syntax transition when animations are enabled and the browser supports intrinsic-size transitions. **Assisted** keeps them visible in a muted color, with stronger contrast on the active line. **Source** is a normal Markdown textarea. Clean remains the default.

Hover or edit a fenced code block to show its floating language selector. The selector is also reachable with Tab; Escape returns to editing. Changing the language preserves the code, fence markers, source line endings, and directed selection, and creates one undo step. Existing aliases and custom languages remain selectable. Plain Text disables code colors. Source and Preview do not show these controls.

For a fixed No-code interface, use `syntax: "no-code", syntaxSelect: false, previewToggle: false`. Visibility options hide controls; `setSyntaxMode()`, `setPreview()`, `setTheme()`, and `setPalette()` remain available to the host application.

Switching modes preserves the source exactly. Preview is read-only and uses the actual viewer, including its URL safety rules and optional code highlighting. Leaving Preview restores the editing selection. Preview renders on request, never during typing.

In Clean mode, placing the caret inside a code block reveals both fences, including the opening language such as `~~~javascript`. They hide again when you leave the block.

Code colors follow the fence language and selected palette. The editor reuses CODE's scanner for multiline strings and comments, debounces highlighting, and applies colors in short animation-frame slices. Typing and IME composition keep ownership of the caret; coloring never changes the Markdown or undo history. Source mode stays plain text.

#### Formatting

Use the toolbar for headings, paragraphs, bold, italic, strike, inline code, lists, checklists, links, images, tables, fences, quotes, and dividers. Commands act on the current selection. Inline formatting stays within one paragraph or table cell; paragraph styles apply outside tables.

Bold, Italic, and Strike toggle the selected text. With an empty selection, the first click leaves the caret between the markers for typing. Clicking the same button again removes the empty pair. With the caret inside nested formatting, a style button toggles the innermost matching span. Checking a task in a visual mode changes its own Markdown marker in one undo step.

In visual modes, typing text after a bare heading marker adds the required space (`###` then `Title` becomes `### Title`). Source mode keeps exactly what you type.

Enter inserts one line break, continues a list, or exits an empty list item. Press it twice to separate paragraphs. Shift+Enter inserts a Markdown hard break. In a table, Tab/Shift+Tab move between cells; Enter moves to the next row and adds a row at the end. Literal pipes are escaped for you. Shift+Enter and multiline paste leave a cell unchanged because Markdown tables use single-line cells. Tab leaves ordinary prose normally.

Backspace at a closing formatting boundary removes a delimiter before deleting the word. Undo/redo share one history across modes; consecutive text input is grouped. Pasting accepts plain text/Markdown rather than HTML. Copy and Cut return the selected Markdown, including delimiters.

#### Table rows and columns

Click or move the caret into a table cell in No-code, Clean, or Assisted mode to show its floating controls beside the caret. The left column contains Row above, Row below, and Remove Row; the right contains Column left, Column right, and Remove Column. Every action uses the caret's current cell, including empty cells. Header actions insert data rows below the header; the header and final column cannot be removed. Tables can have up to 100 data rows and 20 columns through these controls.

Press Alt+F10 inside a cell to focus the controls. Arrow keys move through the two-column grid; Home/End move to the first/last enabled action. Enter or Space applies one, and Escape returns to editing. The controls stay within the viewport and follow `controlsCompact`. Each action creates one undo step, preserves unaffected cell source and line endings, and moves the caret into a nearby or inserted cell. Source and Preview hide these controls.

#### Image sizes

Click an image in No-code, Clean, or Assisted mode to open its floating row of size buttons. The row scrolls horizontally when space is tight. Keyboard users can focus the image and press Enter or Space to focus the current size, use arrow keys or Home/End to move between choices, and press Enter or Space to apply one; Escape closes the toolbar. Clicking elsewhere dismisses it. The image insertion dialog offers the same choices:

- **Default:** unchanged image behavior; no size metadata.
- **Original:** natural image width.
- **XS:** 96px; **Small:** 160px; **Regular:** 320px; **Large:** 480px; **XL:** 720px.

Explicit sizes preserve proportions and shrink to fit the document. Resizing changes only an optional comment immediately after the image, preserving its alt text, URL, and title:

```markdown
![A logo](logo.png "Original title")
```

Each resize is one undo step in the shared history. Source mode edits this same Markdown, and Preview uses the viewer's matching image sizes while remaining read-only. Default removes the size comment. Images without metadata keep the editor's existing display behavior, including its height limit.

Image sizing requires MD viewer 2.8 or newer in both JavaScript and CSS. Other Markdown engines supporting HTML comments show the image normally and ignore the sizing; engines that escape raw HTML may expose the comment.

### Languages

All eight control languages and required messages are built into `md.edit.js`; no language pack is needed.

| Language  | Tag  |
| --------- | ---- |
| English   | `en` |
| Español   | `es` |
| Português | `pt` |
| Français  | `fr` |
| Deutsch   | `de` |
| Italiano  | `it` |
| 日本語    | `ja` |
| 简体中文  | `zh` |

`language: "auto"` uses the nearest ancestor's `lang` attribute, then the browser language. Regional tags fall back to their base language (`es-MX` → `es`, `pt-BR` → `pt`). Unavailable languages use English; explicitly requesting one also warns that its dictionary is missing. Nothing is downloaded automatically.

```javascript
const editor = byMDeditor(target, markdown, {
  language: "es",
  translations: { formatting: "Formato del texto", preview: "Vista final" }
});
editor.setLanguage("fr");
```

Language changes update buttons, tooltips, dialog labels, placeholders, and accessibility messages. Markdown, selection, undo history, open dialog values, and active IME composition stay intact; `onChange` is not called. Existing document text and code-language identifiers are never translated. Explicit `label`, `placeholder`, and `translations` values remain application-owned.

Register a custom dictionary on `byMDeditor.locales` before mounting an editor, or before calling `setLanguage()`. Keys match `byMDeditor.locales.en`; missing messages fall back to English. Templates use `{document}`, `{level}`, `{palette}`, `{task}`, and `{number}` where applicable. Messages are plain text, never HTML.

The translated sample documents and language names live only in `index.html`. The playground's **Language** setting switches controls and untouched examples; edited or imported documents stay intact. **Restore sample** loads the example in the selected language. The rest of the landing page stays in English.

### Supported Markdown and limits

The editor defaults to GitHub Flavored Markdown. `editor.setDialect("commonmark")` switches the current document to core syntax and disables the table, checklist, and strikethrough commands. Switching back to `"gfm"` restores them. Source, selection, and undo history survive the switch. The playground remembers the dialect and code-language preference across visits.

Choose **Details** to wrap a selection in a collapsible README section. Type over the selected summary to name it, then open Preview to expand or collapse it. Both dialects follow MD.view’s supported HTML rules. Full-document Preview also resolves reference definitions, nested lists, and relative links and images in fetched READMEs. Use `editor.setShowCodeLanguage(false)` to hide fence labels.

Dialect switching and code-language labels require MD.view 4 or newer. With an older companion, the editor keeps its existing GFM editing behavior. The local playground server loads the sibling MD.view checkout.

Visual editing supports ATX headings, emphasis/strike, ordinary code spans, flat lists and checklists, single-level quotes, links, image descriptions, GFM tables, fences, and dividers. Tables can be inserted with 1-100 data rows and 1-20 columns. Source editing preserves other constructs.

The toolbar covers these formatting commands, rather than every viewer setting or Markdown structure. The default playground document demonstrates all six heading levels and each editable formatting feature, including mixed emphasis, autolinks, an image, both list types, tasks, tables, quotes, a hard break, a divider, and highlighted code.

Complex nesting, indented code, comments, document markers, escapes/entities, and code spans with normalized whitespace remain literal where visual editing would lose source mapping. Lines longer than 8,192 characters stay literal. Soft-wrapped source lines are separate editing lines; Preview applies the viewer's paragraph rules. Source remains the fallback for unsupported extensions.

In No-code mode, unsupported block structures render as read-only fragments through the actual Markdown viewer; edit those blocks in Source. Escape backslashes and hard-break backslashes stay hidden, while entity spellings retain their literal source representation. Code contents remain visible; only their Markdown fences are hidden.

Ordinary No-code edits preserve hidden table separators and code fences; table controls update separators with their columns, while Source can edit either structure directly. Empty fenced blocks accept typing and paste without changing their source until the first edit.

Unchanged source preserves delimiters, whitespace, BOM, and mixed line endings. The source limit is 2,000,000 UTF-16 characters. Formatting deliberately changes only the selected source region.

Keyboard access, labeled controls, native dialogs, focus indicators, reduced motion, and forced-color styling are included. Tab enters/leaves the formatting toolbar; Left/Right and Home/End move between its tools. Source mode is the reliable raw-text alternative for assistive technology. Synthetic IME checks are automated; real mobile keyboards and screen readers still need device testing. This is not a claim of a completed WCAG audit.

## Themes

The editor shares MD.view’s themes. Use `theme` for light or dark mode and `palette` for the color scheme. GitHub is the default palette. Monokai, Solarized and High Contrast are also built in. Load [md.themes.css](https://github.com/byuwur/md.view/blob/main/md.themes.css) after the base stylesheet for the other palettes.

Options override container settings. Omit an option or pass `null` to keep its current value. Invalid appearance values throw `RangeError` before replacing the document.

**A-** and **A+** resize the current editor in `0.125rem` steps between `0.5rem` and `3rem`. Both toolbars, dialogs, and the document in visual, Source, and Preview modes scale together. **A** resets to the configured `fontSize` or the inherited container size. Set `fontSize` to a number in rem or a CSS length such as `20px` or `1.25em`.

```html
<div id="viewer" class="dark" data-theme="github"></div>
```

Use **Copy CSS** in the playground to export appearance settings. Set `--by-view-document-bg` for the outer background and `--by-view-container-bg` for panels and controls. Define custom palette variables on the component’s mode class and `[data-theme]` selector. For example:

```css
.byMDeditor.dark[data-theme="my-ocean"] {
  --by-view-bg: #102a43;
  --by-view-text: #f0f6fc;
}
```

### Palette names

`github`, `monokai`, `solarized`, `high-contrast`, `dracula`, `darcula`, `nord`, `catppuccin`, `catppuccin-frappe`, `catppuccin-macchiato`, `rose-pine`, `rose-pine-moon`, `gruvbox`, `gruvbox-material`, `tokyo-night`, `tokyo-storm`, `tokyo-moon`, `one`, `material`, `material-ocean`, `night-owl`, `synthwave`, `ayu`, `everforest`, `kanagawa`, `selenized`, `vscode`, `monokai-dimmed`, `discord`, `slack`, `bonyur`, `sakura`, `bubblegum`, `candy`, `rose-gold`, `lavender`, `cyberpunk`, `sunset`, `volcano`, `amber`, `terminal`, `paper`, `ink`, `ocean`, `forest`, `mint`, `ice`, `sepia`.

## Checks and releases

Use Node.js 24 LTS and run these commands from the repository root. For playground checks, check out the companion repositories beside this repository using the tags in [the rendering workflow](.github/workflows/rendering.yml).

```sh
npm ci
npx playwright install chromium
npm run test:core
node .github/scripts/build.mjs --tag v0.0.0-local
npm run release:test
```

[CI](.github/workflows/rendering.yml) runs Chromium, Firefox and WebKit by default. Manual runs can target one browser.

The [release workflow](.github/workflows/release.yml) tests the regular and minified ZIPs. Both contain the runtime files, README and license. The build manifest records the version and source commit. The local build writes `dist/assets/` and `dist/RELEASE_NOTES.md`. Use `--offline` for local minification. Publish by pushing a version tag matching the library’s `VERSION` (for example, `v2` for version 2).

Run `npm run verify:package` to pack, install and check this package in a fresh consumer. It prints the tested tarball path and SHA-512. For the first public npm release, verify that the tag and its commit on `main` both passed the release checks before running `npm publish <verified-tarball-path> --access public --ignore-scripts`. For subsequent releases, configure the npm trusted publisher for this repository, workflow `release.yml`, environment `npm`. A matching tag waits for the same commit to pass the release workflow on `main` before publishing the GitHub release and then the verified npm tarball. To retry an unpublished npm version, dispatch the workflow on that tag. The retry requires the same passing checks and a published GitHub release for that commit. Publish MD.view first. For local work before publication, install development dependencies with `npm install --ignore-scripts --no-save --package-lock=false <md.view-tarball>`, then verify the editor with `npm run verify:package -- <md.view-tarball>`.

## Related projects

[CODE.view](https://github.com/byuwur/code.view) · [CSV.view](https://github.com/byuwur/csv.view) · [DIFF.view](https://github.com/byuwur/diff.view) · [JSON.view](https://github.com/byuwur/json.view) · [LOG.view](https://github.com/byuwur/log.view) · [MD.view](https://github.com/byuwur/md.view) · [XML.view](https://github.com/byuwur/xml.view) · [YAML.view](https://github.com/byuwur/yaml.view)

## License

[MIT](LICENSE.md) (c) Andres Trujillo [Mateus] byUwUr
