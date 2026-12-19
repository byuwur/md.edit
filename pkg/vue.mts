/*
 * File: pkg/vue.mts
 * Desc: Connects Vue props and component lifecycle hooks to the package binding.
 * Deps: vue, ./binding.mjs.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

import type { ComponentPublicInstance, HTMLAttributes } from "vue";
import { defineComponent, h, onBeforeUnmount, onMounted, ref, watchEffect } from "vue";
import type { Binding, Instance, Value, ViewProps } from "./binding.mjs";
import { bindView } from "./binding.mjs";

export type Props = ViewProps & { modelValue?: Value; "onUpdate:modelValue"?: (value: string) => void } & Omit<HTMLAttributes, keyof ViewProps | "innerHTML" | "textContent">;

type ViewComponent = new () => ComponentPublicInstance<Props> & { readonly instance: Instance | undefined };

const MDedit: ViewComponent = defineComponent({
  name: "MDedit",
  model: { prop: "modelValue", event: "update:modelValue" },
  props: ["modelValue", "value", "defaultValue", "options"],
  emits: ["ready", "error", "change", "update:modelValue"],
  setup(props, { emit, expose }) {
    const host = ref<HTMLDivElement>();
    const revision = ref(0);
    let binding: Binding | undefined;
    let stop: (() => void) | undefined;
    expose({
      get instance() {
        return binding?.instance;
      }
    });
    onMounted(() => {
      binding = bindView(host.value!, {
        onReady: (instance) => emit("ready", instance),
        onError: (error) => emit("error", error),
        onChange(markdown) {
          emit("update:modelValue", markdown);
          emit("change", markdown);
          if (props.modelValue !== undefined || props.value !== undefined) revision.value++;
        }
      });
      stop = watchEffect(() => {
        revision.value;
        const value = props.modelValue === undefined ? props.value : props.modelValue;
        void binding?.update(value, props.options, props.defaultValue);
      });
    });
    onBeforeUnmount(() => {
      stop?.();
      binding?.destroy();
    });
    return () => h("div", { ref: host });
  }
}) as unknown as ViewComponent;

export default MDedit;
