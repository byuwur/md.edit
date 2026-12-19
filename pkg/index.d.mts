/*
 * File: pkg/index.d.mts
 * Desc: Declares the public options, input values and instance API.
 * Deps: None.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

export interface URLSource {
  url: string;
}

export type Palette =
  | "github"
  | "monokai"
  | "solarized"
  | "high-contrast"
  | "dracula"
  | "darcula"
  | "nord"
  | "catppuccin"
  | "catppuccin-frappe"
  | "catppuccin-macchiato"
  | "rose-pine"
  | "rose-pine-moon"
  | "gruvbox"
  | "gruvbox-material"
  | "tokyo-night"
  | "tokyo-storm"
  | "tokyo-moon"
  | "one"
  | "material"
  | "material-ocean"
  | "night-owl"
  | "synthwave"
  | "ayu"
  | "everforest"
  | "kanagawa"
  | "selenized"
  | "vscode"
  | "monokai-dimmed"
  | "discord"
  | "slack"
  | "bonyur"
  | "sakura"
  | "bubblegum"
  | "candy"
  | "rose-gold"
  | "lavender"
  | "cyberpunk"
  | "sunset"
  | "volcano"
  | "amber"
  | "terminal"
  | "paper"
  | "ink"
  | "ocean"
  | "forest"
  | "mint"
  | "ice"
  | "sepia"
  | (string & {});

export type Language = "auto" | "en" | "es" | "pt" | "fr" | "de" | "it" | "ja" | "zh" | (string & {});

export type Syntax = "no-code" | "clean" | "assisted" | "source";
export type ImageSize = "default" | "original" | "xs" | "small" | "regular" | "large" | "xl";
export type Tool = "heading" | "bold" | "italic" | "strikethrough" | "inlineCode" | "bulletList" | "orderedList" | "checklist" | "link" | "image" | "table" | "codeBlock" | "blockquote" | "details" | "horizontalRule" | "undo" | "redo";
export type Command = Tool | "paragraph" | "imageSize" | "codeLanguage" | "tableRowAbove" | "tableRowBelow" | "tableRowRemove" | "tableColumnLeft" | "tableColumnRight" | "tableColumnRemove";
export interface Measurement {
  operation: "parse" | "patch" | "highlight" | "edit" | "selection" | "preview";
  duration: number;
  scope?: "inline" | "line";
  characters?: number;
  lines?: number;
}
export type Value = string | URLSource | HTMLElement | null;

export interface Options {
  /** @default "gfm" */
  dialect?: "gfm" | "commonmark";
  /** Show the language declared on fenced code in Preview. @default true */
  showCodeLanguage?: boolean;
  /** Treat URL-shaped strings as literal content. */
  sourceType?: "auto" | "text";
  /** @default "clean" */
  syntax?: Syntax;
  /** @default "auto" */
  language?: Language;
  /** @default {} */
  translations?: Record<string, string>;
  /** @default true */
  animations?: boolean;
  /** @default false */
  appearAnimation?: boolean;
  /** @default true */
  toolbar?: boolean;
  /** @default true */
  toolbarToggle?: boolean;
  /** @default true */
  credits?: boolean;
  /** @default false */
  controlsCompact?: boolean;
  /** @default true */
  syntaxSelect?: boolean;
  /** @default true */
  previewToggle?: boolean;
  /** @default true */
  themeToggle?: boolean;
  /** @default true */
  fontSizeControls?: boolean;
  /** @default false */
  statusBar?: boolean;
  /** @default true */
  shortcuts?: boolean;
  /** @default true */
  codeHighlighting?: boolean;
  /** @default Container theme, otherwise light */
  theme?: "light" | "dark" | null;
  /** @default Container palette, otherwise "github" */
  palette?: Palette | null;
  /** @default Container size */
  fontSize?: number | string | null;
  /** @default true */
  paletteSelect?: boolean;
  /** @default Localized "Document" */
  label?: string | null;
  /** @default Localized "Start writing..." */
  placeholder?: string | null;
  /** @default All tools */
  tools?: readonly Tool[];
  /** @default 200 */
  historyLimit?: number;
  /** @default - */
  onChange?: (value: string) => void;
  /** @default - */
  onMeasure?: (sample: Measurement) => void;
}

export interface Controller {
  readonly ready: Promise<boolean>;
  getMarkdown(): string;
  setMarkdown(value: string): void;
  setSyntaxMode(mode: Syntax): void;
  setDialect(dialect: "gfm" | "commonmark"): void;
  setShowCodeLanguage(visible: boolean): void;
  setToolbar(visible: boolean): void;
  setControls(changes: Pick<Options, "controlsCompact" | "credits" | "toolbarToggle" | "syntaxSelect" | "previewToggle" | "themeToggle" | "fontSizeControls" | "paletteSelect" | "statusBar">): void;
  setPreview(visible: boolean): void;
  setAnimations(enabled: boolean): void;
  setAppearAnimation(enabled: boolean): void;
  getLanguage(): string;
  setLanguage(language: Language): void;
  setTheme(mode: "light" | "dark"): void;
  setPalette(palette: Palette): void;
  getSelection(): { anchor: number; focus: number };
  setSelection(anchor: number, focus?: number): void;
  command(name: "heading", level: number): boolean;
  command(name: "imageSize", size: ImageSize): boolean;
  command(name: "codeBlock" | "codeLanguage", language?: string): boolean;
  command(name: "link" | "image", value?: { url: string; label?: string; size?: ImageSize }): boolean;
  command(name: "table", value?: { rows: number; columns: number }): boolean;
  command(name: Exclude<Command, "heading" | "imageSize" | "codeBlock" | "codeLanguage" | "link" | "image" | "table">): boolean;
  focus(): void;
  destroy(): void;
}

export const byMDeditor: {
  (host: HTMLElement, value?: Value, options?: Options): Controller;
  readonly VERSION: string;
  readonly initialized: true;
  locales: Record<string, Record<string, string>>;
};
export default byMDeditor;

export interface Instance {
  readonly ready: Promise<boolean>;
  readonly api: Controller;
  update(value: Value | undefined, options?: Options): Promise<boolean>;
  getValue(): string;
  destroy(): void;
}

/** Replaces an earlier instance on this host. Each update supplies a complete options snapshot. */
export function createInstance(host: HTMLElement, value?: Value, options?: Options, onChange?: (value: string) => void): Instance;
