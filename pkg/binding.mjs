/*
 * File: pkg/binding.mjs
 * Desc: Mounts, updates and disposes an instance on a host element.
 * Deps: ./index.mjs.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

export function bindView(host, callbacks = {}) {
  let instance;
  let revision = 0;
  let pending = false;
  let disposed = false;
  let previousValue;
  let previousOptions;

  async function update(value, options = {}, defaultValue = "") {
    if (disposed) return;
    if (value === undefined) value = previousOptions ? previousValue : defaultValue;
    const next = { ...options };
    const keys = Object.keys(next);
    if (previousOptions && Object.is(value, previousValue) && keys.length === Object.keys(previousOptions).length && keys.every((key) => Object.hasOwn(previousOptions, key) && Object.is(next[key], previousOptions[key]))) return;

    const current = ++revision;
    pending = true;
    previousValue = value;
    previousOptions = next;
    try {
      let ready;
      if (!instance) {
        const { createInstance } = await import("./index.mjs");
        if (current !== revision) return;
        instance = createInstance(host, value, next, (markdown) => {
          if (disposed) return;
          previousValue = markdown;
          // Typing takes ownership of the document while a URL is loading.
          if (pending) {
            revision++;
            pending = false;
            callbacks.onReady?.(instance);
          }
          callbacks.onChange?.(markdown);
        });
        ready = instance.ready;
      } else {
        ready = instance.update(value, next);
      }
      const rendered = await ready;
      if (current !== revision) return;
      pending = false;
      if (!rendered) throw new Error("The editor could not load this input. See the message in its container.");
    } catch (error) {
      if (current !== revision) return;
      pending = false;
      if (callbacks.onError) callbacks.onError(error);
      else console.error(error);
      return;
    }
    callbacks.onReady?.(instance);
  }

  return {
    get instance() {
      return instance;
    },
    update,
    destroy() {
      if (disposed) return;
      disposed = true;
      revision++;
      instance?.destroy();
      instance = undefined;
    }
  };
}
