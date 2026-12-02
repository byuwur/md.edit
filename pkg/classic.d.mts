import type { byMDeditor as initialize } from "./index.mjs";

declare global {
  var byMDeditor: typeof initialize;
}
