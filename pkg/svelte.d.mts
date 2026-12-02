import type { Component } from "svelte";
import type { HTMLAttributes } from "svelte/elements";
import type { Instance, ViewProps } from "./binding.mjs";

export type Props = ViewProps & Omit<HTMLAttributes<HTMLDivElement>, keyof ViewProps | "children">;
declare const MDedit: Component<Props, { getInstance(): Instance | undefined }, "value">;
export default MDedit;
