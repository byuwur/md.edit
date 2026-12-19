/*
 * File: pkg/index.mjs
 * Desc: Exports the package entry points for ES module consumers.
 * Deps: @byuwur/md.view, ../md.edit.js.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

import "@byuwur/md.view";

if (typeof window !== "undefined") await import("../md.edit.js");

export const byMDeditor =
  typeof window !== "undefined"
    ? window.byMDeditor
    : () => {
        throw new Error("md.edit requires a browser to render.");
      };
export default byMDeditor;

const owners = new WeakMap();

const CONTROLS = ["credits", "toolbarToggle", "syntaxSelect", "previewToggle", "themeToggle", "fontSizeControls", "paletteSelect", "statusBar", "controlsCompact"];
const SETTERS = {
  dialect: ["setDialect", "gfm"],
  showCodeLanguage: ["setShowCodeLanguage", true],
  language: ["setLanguage", "auto"],
  syntax: ["setSyntaxMode", "clean"],
  toolbar: ["setToolbar", true],
  animations: ["setAnimations", true],
  appearAnimation: ["setAppearAnimation", false]
};

export function createInstance(host, value, options = {}, onChange) {
  if (typeof HTMLElement === "undefined" || !(host instanceof HTMLElement)) throw new TypeError("createInstance requires a browser HTMLElement.");
  const initialText = value === undefined && !owners.has(host) ? host.textContent : "";
  let target, api, ready, previous;
  const observer = new MutationObserver(() => {
    if (target && target.parentNode !== host) instance.destroy();
  });
  let writing = false,
    composing = false,
    pending,
    changeListener = options.onChange;

  function mount(input, settings, literal = false) {
    const next = host.ownerDocument.createElement("div");
    if (input === undefined) next.textContent = initialText;
    if (host.hasAttribute("data-theme")) next.dataset.theme = host.dataset.theme;
    for (const mode of ["light", "dark"]) next.classList.toggle(mode, host.classList.contains(mode));
    host.append(next);
    let controller;
    try {
      controller = byMDeditor(next, input, {
        ...settings,
        sourceType: literal ? "text" : settings.sourceType,
        onChange(text) {
          if (target !== next) return;
          value = text;
          ready = Promise.resolve(true);
          changeListener?.(text);
          if (!writing) onChange?.(text);
        }
      });
    } catch (error) {
      next.remove();
      throw error;
    }
    owners.get(host)?.destroy();
    host.replaceChildren(next);
    target = next;
    api = controller;
    changeListener = settings.onChange;
    ready = api.ready.then((done) => done && next.parentNode === host);
    owners.set(host, instance);
    observer.observe(host, { childList: true });
    const setMarkdown = api.setMarkdown;
    api.setMarkdown = (text) => {
      writing = true;
      try {
        setMarkdown(text);
      } finally {
        writing = false;
      }
    };
    next.addEventListener("compositionstart", () => {
      composing = true;
    });
    next.addEventListener("compositionend", () => {
      composing = false;
      const apply = pending;
      pending = undefined;
      apply?.run();
    });
  }

  const instance = {
    get api() {
      return api;
    },
    get ready() {
      return pending?.ready ?? ready;
    },
    getValue() {
      return api.getMarkdown();
    },
    update(input, options = {}) {
      if (target?.parentNode !== host) return Promise.resolve(false);
      const next = { ...options };
      const changes = {};
      for (const key of new Set([...Object.keys(previous), ...Object.keys(next)])) {
        if (!Object.is(previous[key], next[key])) changes[key] = next[key];
      }
      const keys = Object.keys(changes);
      const sourceChanged = !Object.is(input, value) || "sourceType" in changes;
      const remote = input && next.sourceType !== "text" && ((typeof input === "object" && "url" in input) || (typeof input === "string" && /^(?:https?:\/\/|\.{1,2}\/|\/(?![/*]))[^\s]+$/i.test(input)));
      const remount = keys.some((key) => !CONTROLS.includes(key) && !(key in SETTERS) && !["onChange", "sourceType", "theme", "palette", "label", "placeholder"].includes(key));
      pending?.cancel();
      pending = undefined;
      if (composing && (remount || sourceChanged || "syntax" in changes || "dialect" in changes)) {
        const reflected = Object.is(input, value);
        let run, cancel;
        const ready = new Promise((resolve, reject) => {
          cancel = () => resolve(false);
          run = () => {
            try {
              resolve(instance.update(reflected ? value : input, options));
            } catch (error) {
              reject(error);
            }
          };
        });
        pending = { ready, run, cancel };
        return ready;
      }
      if (remount || (sourceChanged && remote)) {
        const selection = !sourceChanged && target.contains(document.activeElement) ? api.getSelection() : null;
        mount(input, next, !sourceChanged && input === api.getMarkdown());
        if (selection) api.setSelection(selection.anchor, selection.focus);
      } else {
        for (const key of keys) {
          if (key in SETTERS) {
            const [method, fallback] = SETTERS[key];
            api[method](changes[key] ?? fallback);
          }
        }
        if ("palette" in changes) {
          const initial = host.dataset.theme;
          api.setPalette(next.palette ?? (initial && !["light", "dark"].includes(initial) ? initial : "github"));
        }
        if ("theme" in changes) api.setTheme(next.theme ?? (host.classList.contains("dark") || host.dataset.theme === "dark" ? "dark" : "light"));
        if (["label", "placeholder", "language"].some((key) => key in changes)) {
          const locale = byMDeditor.locales[api.getLanguage()];
          const message = (key) => next.translations?.[key] ?? locale?.[key] ?? byMDeditor.locales.en[key];
          const label = next.label ?? message("document");
          const placeholder = next.placeholder ?? message("placeholder");
          const surface = target.querySelector('[contenteditable="true"]');
          const source = target.querySelector("textarea");
          surface.setAttribute("aria-label", label);
          surface.dataset.placeholder = placeholder;
          source.setAttribute(
            "aria-label",
            message("sourceLabel").replaceAll("{document}", () => label)
          );
          source.placeholder = placeholder;
        }
        if (keys.some((key) => CONTROLS.includes(key))) {
          const visibility = Object.fromEntries(keys.filter((key) => CONTROLS.includes(key)).map((key) => [key, next[key] ?? !["statusBar", "controlsCompact"].includes(key)]));
          api.setControls(visibility);
        }
        changeListener = next.onChange;
        if (sourceChanged) {
          const text = input instanceof HTMLElement ? input.textContent : (input ?? initialText);
          if (text !== api.getMarkdown() || value !== text) api.setMarkdown(text);
          ready = Promise.resolve(true);
        }
      }
      value = input;
      previous = next;
      return ready;
    },
    destroy() {
      if (!target) return;
      observer.disconnect();
      if (owners.get(host) === instance) owners.delete(host);
      const old = target;
      target = undefined;
      old.remove();
      composing = false;
      pending?.cancel();
      pending = undefined;
      api.destroy();
    }
  };
  previous = { ...options };
  mount(value, previous);
  return instance;
}
