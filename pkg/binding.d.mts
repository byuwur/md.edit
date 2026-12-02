import type { Instance, Options, Value } from "./index.mjs";
export type { Instance, Options, Value };

export interface ViewProps {
  value?: Value;
  options?: Options;
  defaultValue?: Value;
  onChange?: (value: string) => void;
  onReady?: (instance: Instance) => void;
  onError?: (error: unknown) => void;
}

export type Callbacks = Pick<ViewProps, "onReady" | "onError" | "onChange">;

export interface Binding {
  readonly instance: Instance | undefined;
  update(value: Value | undefined, options?: Options, defaultValue?: Value): Promise<void>;
  destroy(): void;
}

export function bindView(host: HTMLElement, callbacks?: Callbacks): Binding;
