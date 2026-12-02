import { createComponent, createEffect, createSignal, mergeProps, onCleanup, onMount, splitProps } from "solid-js";
import { Dynamic } from "solid-js/web";
import { bindView } from "./binding.mjs";
import type { JSX } from "solid-js";
import type { ViewProps } from "./binding.mjs";

export type Props = ViewProps & Omit<JSX.HTMLAttributes<HTMLDivElement>, keyof ViewProps | "ref" | "children" | "innerHTML" | "textContent">;

export default function MDedit(props: Props): JSX.Element {
  const [local, attributes] = splitProps(props, ["value", "defaultValue", "options", "onReady", "onError", "onChange"]);
  const [revision, reconcile] = createSignal(0);
  let host!: HTMLDivElement;
  onMount(() => {
    const binding = bindView(host, {
      get onReady() { return local.onReady; },
      get onError() { return local.onError; },
      onChange(markdown) {
        local.onChange?.(markdown);
        if (local.value !== undefined) reconcile(count => count + 1);
      }
    });
    createEffect(() => {
      revision();
      void binding.update(local.value, local.options, local.defaultValue);
    });
    onCleanup(() => binding.destroy());
  });
  return createComponent(Dynamic, mergeProps(attributes, { component: "div" as const, ref: (element: HTMLDivElement) => { host = element; } }));
}
