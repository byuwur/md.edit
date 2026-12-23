/*
 * File: __tests__/serve.cjs
 * Desc: Checks serve for md.edit.
 * Deps: node:http, node:fs/promises, node:path.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 */

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");

// Exported local starters resolve companion files from sibling checkouts.
const files = {
  "/": "index.html",
  "/index.html": "index.html",
  "/assets/favicon.png": "assets/favicon.png",
  "/md.edit.js": "md.edit.js",
  "/md.edit.css": "md.edit.css",
  "/LICENSE": "LICENSE",
  "/md.js": "../md.view/md.js",
  "/md.css": "../md.view/md.css",
  "/md.themes.css": "../md.view/md.themes.css",
  "/code.js": "../code.view/code.js",
  "/code.css": "../code.view/code.css"
};
// ===== PROJECT ASSETS =====
for (const [name, repo] of [
  ["md", "md.view"],
  ["code", "code.view"]
]) {
  for (const extension of ["js", "css", "themes.css"]) {
    files[`/${repo}/${name}.${extension}`] = `../${repo}/${name}.${extension}`;
  }
}
// ===== TEST SERVER =====
const server = http.createServer(async (request, response) => {
  const file = files[new URL(request.url, "http://localhost").pathname];
  if (!file) {
    response.writeHead(404);
    response.end();
    return;
  }
  try {
    let content = await fs.readFile(path.join(__dirname, "..", file));
    if (file === "index.html") {
      content = content.toString().replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@byuwur\/(md\.view|code\.view)@latest\/([\w.]+)\.min\.(css|js)/g, "/$1/$2.$3");
    }
    let contentType = "text/javascript";
    if (file.endsWith(".html")) contentType = "text/html; charset=UTF-8";
    if (file.endsWith(".css")) contentType = "text/css";
    if (file.endsWith(".png")) contentType = "image/png";
    if (file === "LICENSE") contentType = "text/plain; charset=UTF-8";
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store"
    });
    response.end(content);
  } catch {
    response.writeHead(500);
    response.end("Development companion files are unavailable.");
  }
});
if (require.main === module) server.listen(Number(process.env.PORT) || 4173, "127.0.0.1", () => console.log(`Editor playground at http://127.0.0.1:${server.address().port}`));
module.exports = server;
