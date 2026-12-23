"use strict";
/*
 * File: md.edit.js
 * Desc: Source-driven Markdown editing with MD.view parsing and CODE.view colors.
 * Deps: None.
 * Copyright (c) 2026 Andrés Trujillo [Mateus] @byUwUr
 *
 * MIT License (see LICENSE).
 */
(function (global) {
  // ===== INITIALIZATION =====
  if (global.byMDeditor?.initialized) return;

  // ===== METADATA =====
  byMDeditor.VERSION = "3.4"; // 2026-12-22
  // Mirrored helpers are checked by code.view/.github/scripts/check-family.mjs.
  const COMPONENT_NAME = "MD.edit";
  const THEME_FILE = "md";

  // ===== CONSTANTS =====
  const TOOLS = [
    ["undo", "rotate-left"],
    ["redo", "rotate-right"],
    ["bold", "bold"],
    ["italic", "italic"],
    ["strikethrough", "strikethrough"],
    ["inlineCode", "code"],
    ["bulletList", "list-ul"],
    ["orderedList", "list-ol"],
    ["checklist", "list-check"],
    ["link", "link"],
    ["image", "image"],
    ["table", "table"],
    ["codeBlock", "file-code"],
    ["blockquote", "quote-left"],
    ["details", "caret-down"],
    ["horizontalRule", "minus"]
  ];
  const SHORTCUT_KEYS = { bold: "B", italic: "I", undo: "Z", redo: "Shift + Z" };
  const WRAPS = { bold: "**", italic: "*", strikethrough: "~~", inlineCode: "`" };
  const MODES = ["no-code", "clean", "assisted", "source"];
  const FORMAT_TYPES = { bold: "strong", italic: "em", strikethrough: "del", inlineCode: "code" };
  const GFM_TOOLS = ["strikethrough", "checklist", "table"];
  const validateDialect = (value) => {
    if (value !== "gfm" && value !== "commonmark") throw new RangeError("Markdown dialect must be gfm or commonmark.");
    if (value === "commonmark" && global.byMDviewer && !global.byMDviewer.dialects?.includes(value)) throw new Error("CommonMark mode requires a version of MD.view with dialect support.");
  };
  const IMAGE_SIZES = ["default", "original", "xs", "small", "regular", "large", "xl"];
  const TABLE_TOOLS = [
    ["tableRowAbove", "arrow-up"],
    ["tableColumnLeft", "arrow-left"],
    ["tableRowBelow", "arrow-down"],
    ["tableColumnRight", "arrow-right"],
    ["tableRowRemove", "minus"],
    ["tableColumnRemove", "minus"]
  ];
  const MODE_DESCRIPTIONS = {
    "no-code": "descriptionNoCode",
    clean: "descriptionClean",
    assisted: "descriptionAssisted",
    source: "descriptionSource"
  };
  const PALETTES = {
    paletteEssentials: {
      github: "GitHub",
      monokai: "Monokai",
      solarized: "Solarized",
      "high-contrast": "High Contrast"
    },
    paletteEditorClassics: {
      dracula: "Dracula",
      darcula: "Darcula",
      nord: "Nord",
      catppuccin: "Catppuccin",
      "catppuccin-frappe": "Catppuccin Frappé",
      "catppuccin-macchiato": "Catppuccin Macchiato",
      "rose-pine": "Rosé Pine",
      "rose-pine-moon": "Rosé Pine Moon",
      gruvbox: "Gruvbox",
      "gruvbox-material": "Gruvbox Material",
      "tokyo-night": "Tokyo Night",
      "tokyo-storm": "Tokyo Storm",
      "tokyo-moon": "Tokyo Moon",
      one: "One",
      material: "Material",
      "material-ocean": "Material Ocean",
      "night-owl": "Night Owl",
      synthwave: "Synthwave",
      ayu: "Ayu",
      everforest: "Everforest",
      kanagawa: "Kanagawa",
      selenized: "Selenized",
      vscode: "VS Code",
      "monokai-dimmed": "Monokai Dimmed"
    },
    paletteAppInspired: {
      discord: "Discord",
      slack: "Slack"
    },
    paletteColorful: {
      bonyur: "BONYUR",
      sakura: "Sakura",
      bubblegum: "Bubblegum",
      candy: "Candy",
      "rose-gold": "Rose Gold",
      lavender: "Lavender",
      cyberpunk: "Cyberpunk",
      sunset: "Sunset",
      volcano: "Volcano",
      amber: "Amber",
      terminal: "Terminal"
    },
    paletteReadingNature: {
      paper: "Paper",
      ink: "Ink",
      ocean: "Ocean",
      forest: "Forest",
      mint: "Mint",
      ice: "Ice",
      sepia: "Sepia"
    }
  };

  // ===== STATE =====
  const instances = new WeakMap();
  const warnedLanguages = new Set();
  const EXTRA_PALETTES = new Set(
    Object.values(PALETTES)
      .flatMap(Object.keys)
      .filter((name) => !Object.hasOwn(PALETTES.paletteEssentials, name))
  );
  const warnedPalettes = new Set();
  let segmenter;

  // ===== HELPERS =====
  /** Create a detached element with optional classes and plain text. */
  const node = (tag, className = "", text) => {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  };
  const stateKey = (state) => `${state?.fence?.marker || ""}${state?.fence?.length || 0}:${state?.table || 0}`;
  const groupKind = (type) => {
    if (["tableHeader", "tableDelimiter", "tableRow"].includes(type)) return "table";
    if (["fenceOpen", "fenceClose", "code"].includes(type)) return "fence";
    if (["bullet", "task"].includes(type)) return "bullet";
    if (type === "ordered") return "ordered";
    return "single";
  };
  const boundary = (text, index, direction) => {
    if (global.Intl?.Segmenter) {
      segmenter ||= new Intl.Segmenter(undefined, { granularity: "grapheme" });
      const start = Math.max(0, index - 64),
        end = Math.min(text.length, index + 64);
      const offsets = [...segmenter.segment(text.slice(start, end))].map((part) => start + part.index);
      offsets.push(end);
      return direction < 0 ? (offsets.filter((offset) => offset < index).at(-1) ?? 0) : (offsets.find((offset) => offset > index) ?? text.length);
    }
    // Without grapheme segmentation, at least keep UTF-16 surrogate pairs together during deletion.
    let next = index + direction;
    // A low surrogate preceded by a high surrogate is the second half of one code point. Check the halves in caret-travel order.
    if (direction < 0 && /[\uDC00-\uDFFF]/.test(text[next] || "") && /[\uD800-\uDBFF]/.test(text[next - 1] || "")) next--;
    if (direction > 0 && /[\uD800-\uDBFF]/.test(text[index] || "") && /[\uDC00-\uDFFF]/.test(text[next] || "")) next++;
    return Math.max(0, Math.min(text.length, next));
  };

  // ===== APPEARANCE =====
  /** Warn once per optional palette missing its stylesheet in the target document. */
  const warnMissingThemes = (element, palette = element.dataset.theme) => {
    if (!EXTRA_PALETTES.has(palette) || warnedPalettes.has(palette)) return;
    const document = element.ownerDocument;
    if (document.defaultView.getComputedStyle(document.documentElement).getPropertyValue(`--by-${THEME_FILE}-themes-loaded`).trim() === "1") return;
    warnedPalettes.add(palette);
    console.warn(`${COMPONENT_NAME}: Palette "${palette}" requires ${THEME_FILE}.themes.css. Import it after ${THEME_FILE}.css. https://${THEME_FILE}.byuwur.co/`);
  };

  /** Read the explicit mode first. A palette without a mode defaults to light. */
  const getLocalTheme = (target) => {
    if (["light", "dark"].includes(target.dataset.theme)) return target.dataset.theme;
    if (target.classList.contains("dark")) return "dark";
    if (target.classList.contains("light")) return "light";
    return target.dataset.theme ? "light" : null;
  };

  /** Switch the instance mode without replacing its named palette unless one is supplied. */
  const setLocalTheme = (element, mode, palette) => {
    element.removeAttribute("data-by-view-capture");
    element.classList.toggle("light", mode === "light");
    element.classList.toggle("dark", mode === "dark");
    if (palette != null) element.dataset.theme = palette;
    else if (["light", "dark"].includes(element.dataset.theme)) element.dataset.theme = mode;
  };

  /**
   * Validate appearance before changing the container's theme or palette.
   * Return a font size limited to 0.5rem to 3rem, or an empty string to keep the current size.
   * @throws {RangeError} If a supplied theme, palette or font size is invalid.
   */
  const applyAppearance = (element, options) => {
    const { theme, palette, fontSize } = options;
    if (theme != null && !["light", "dark"].includes(theme)) throw new RangeError("Theme must be light or dark.");
    if (palette != null && (typeof palette !== "string" || !/^[a-z][\w-]*$/i.test(palette) || ["light", "dark"].includes(palette))) throw new RangeError("Palette must be a CSS theme name; use theme for light or dark.");
    warnMissingThemes(element, palette ?? element.dataset.theme);
    let size = "";
    if (Number.isFinite(fontSize)) size = `${Math.max(0.5, Math.min(3, fontSize))}rem`;
    if (typeof fontSize === "string") {
      const cssSize = `clamp(0.5rem, ${fontSize}, 3rem)`;
      if (CSS.supports("font-size", cssSize)) size = cssSize;
    }
    if (fontSize != null && !size) throw new RangeError("Font size must be a finite multiplier or a CSS size.");
    // Keep palette identity in data-theme while light/dark classes select its mode.
    if (theme != null || palette != null) setLocalTheme(element, theme ?? getLocalTheme(element) ?? "light", palette);
    return size;
  };

  /** Update motion classes and return whether this render should animate its entrance. */
  const syncMotion = (element, { animations = true, appearAnimation = false }) => {
    const appear = animations && appearAnimation;
    element.classList.toggle("byVIEWmotion", animations);
    element.classList.toggle("byVIEWappear", appear);
    return appear;
  };

  /** Fade one snapshot of this instance while its controls stay live. */
  const fadeTheme = (element, button, apply) => {
    // Two clicks before capture cancel each other.
    if (element.hasAttribute("data-by-view-capture")) {
      element.removeAttribute("data-by-view-capture");
      return;
    }
    let scope = element;
    if (!scope.startViewTransition) scope = element.ownerDocument;
    if (!scope.startViewTransition || scope.activeViewTransition || !CSS.supports("selector(:active-view-transition-type(by-view-theme))")) return apply();
    if (!parseFloat(getComputedStyle(element).getPropertyValue("--by-view-switch-duration"))) return apply();

    element.setAttribute("data-by-view-capture", "");
    const transition = scope.startViewTransition({
      types: ["by-view-theme"],
      update() {
        if (!element.hasAttribute("data-by-view-capture")) return;
        element.removeAttribute("data-by-view-capture");
        if (element.contains(button)) apply();
      }
    });
    transition.ready.catch(() => {
      // A skipped capture still runs the update.
    });
  };

  /** Build the theme button. Its owner binds events and synchronizes the current mode. */
  const createThemeButton = () => {
    const button = node("button", "byVIEWthemeToggle");
    button.type = "button";
    button.innerHTML = /* HTML */ `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M21 12.8A9 9 0 0 1 11.2 3 9 9 0 1 0 21 12.8Z" />
      </svg>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4" />
      </svg>
    `;
    return button;
  };

  // ===== LOCALIZATION =====
  byMDeditor.locales = {
    en: {
      document: "Document",
      placeholder: "Start writing...",
      sourceLabel: "{document} - Markdown source",
      documentFormatting: "Document formatting",
      formatting: "Formatting",
      syntaxVisibility: "Syntax visibility",
      modeNoCode: "No-code",
      modeClean: "Clean",
      modeAssisted: "Assisted",
      modeSource: "Source",
      descriptionNoCode: "Keep Markdown syntax hidden while editing. Use the toolbar to format text.",
      descriptionClean: "Hide Markdown syntax outside the active line or code block.",
      descriptionAssisted: "Keep Markdown syntax visible beside formatted text.",
      descriptionSource: "Edit the complete Markdown source as plain text.",
      colorPalette: "Color palette",
      paletteEssentials: "Essentials",
      paletteEditorClassics: "Editor classics",
      paletteAppInspired: "App inspired",
      paletteColorful: "Colorful",
      paletteReadingNature: "Reading & nature",
      customPalette: "Custom ({palette})",
      preview: "Preview",
      paragraphStyle: "Paragraph style",
      paragraph: "Paragraph",
      heading: "Heading {level}",
      lightTheme: "Switch to light theme",
      textSize: "Text size",
      decreaseTextSize: "Decrease text size",
      resetTextSize: "Reset text size",
      increaseTextSize: "Increase text size",
      darkTheme: "Switch to dark theme",
      undo: "Undo",
      redo: "Redo",
      bold: "Bold",
      italic: "Italic",
      strikethrough: "Strike",
      inlineCode: "Code",
      bulletList: "Bullets",
      orderedList: "Numbered",
      checklist: "Checklist",
      link: "Link",
      image: "Image",
      table: "Table",
      codeBlock: "Code block",
      blockquote: "Quote",
      details: "Details",
      horizontalRule: "Divider",
      readOnlyBlock: "Edit this block in Source mode.",
      completeTask: "Complete {task}",
      task: "task",
      oneTableCell: "Edit one table cell at a time. Use Tab to move between cells.",
      hiddenFences: "Code fences stay hidden. Use Source mode to change the block structure.",
      documentLimit: "This document has reached the two-million-character limit.",
      inlineSelection: "Select text within one paragraph or table cell to apply inline formatting.",
      paragraphOutsideTable: "Paragraph styles apply outside tables. Edit cell text directly.",
      validUrl: "Use a web, email, or relative URL.",
      text: "Text",
      imageDescription: "Image description",
      imageSize: "Image size",
      imageSizeDefault: "Default",
      imageSizeOriginal: "Original",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "Small (160px)",
      imageSizeRegular: "Regular (320px)",
      imageSizeLarge: "Large (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "Link text",
      column: "Column {number}",
      insertTable: "Insert table",
      tableRowAbove: "Row above",
      tableRowBelow: "Row below",
      tableRowRemove: "Remove Row",
      tableColumnLeft: "Column left",
      tableColumnRight: "Column right",
      tableColumnRemove: "Remove Column",
      insertLink: "Insert link",
      insertImage: "Insert image",
      insertCodeBlock: "Insert code block",
      dataRows: "Rows",
      columns: "Columns",
      codeLanguage: "Language",
      plainText: "Plain Text",
      imageUrl: "Image URL",
      url: "URL",
      cancel: "Cancel",
      insert: "Insert",
      oneTableLine: "Markdown table cells use one line. Press Enter for the next row, or Tab for the next cell.",
      pasteTableLine: "Paste one line into a table cell, or use Source for multiple rows.",
      pasteText: "Paste text here, or use Image to insert an image URL.",
      visualNeedsParser: "Visual editing requires the updated MD.view parser. Source editing remains available.",
      previewNeedsViewer: "Load MD.view to enable Preview.",
      readOnlyPreview: "Read-only preview.",
      editingDocument: "Editing document.",
      sourceOnlyWarning: "Visual editing needs MD.view with parseInline() and scanLine(). You can edit Markdown in Source mode."
    },
    es: {
      document: "Documento",
      placeholder: "Empieza a escribir...",
      sourceLabel: "{document} - Fuente Markdown",
      documentFormatting: "Formato del documento",
      formatting: "Formato",
      syntaxVisibility: "Visibilidad de la sintaxis",
      modeNoCode: "Sin código",
      modeClean: "Limpio",
      modeAssisted: "Asistido",
      modeSource: "Fuente",
      descriptionNoCode: "Oculta la sintaxis Markdown al editar. Usa la barra de herramientas para dar formato al texto.",
      descriptionClean: "Oculta la sintaxis Markdown fuera de la línea o el bloque de código activos.",
      descriptionAssisted: "Muestra la sintaxis Markdown junto al texto con formato.",
      descriptionSource: "Edita todo el código fuente Markdown como texto sin formato.",
      colorPalette: "Paleta de colores",
      paletteEssentials: "Esenciales",
      paletteEditorClassics: "Clásicos de editores",
      paletteAppInspired: "Inspirados en aplicaciones",
      paletteColorful: "Coloridos",
      paletteReadingNature: "Lectura y naturaleza",
      customPalette: "Personalizado ({palette})",
      preview: "Vista previa",
      paragraphStyle: "Estilo de párrafo",
      paragraph: "Párrafo",
      heading: "Título {level}",
      lightTheme: "Cambiar al tema claro",
      textSize: "Tamaño del texto",
      decreaseTextSize: "Reducir el tamaño del texto",
      resetTextSize: "Restablecer el tamaño del texto",
      increaseTextSize: "Aumentar el tamaño del texto",
      darkTheme: "Cambiar al tema oscuro",
      undo: "Deshacer",
      redo: "Rehacer",
      bold: "Negrita",
      italic: "Cursiva",
      strikethrough: "Tachado",
      inlineCode: "Código",
      bulletList: "Viñetas",
      orderedList: "Numerada",
      checklist: "Lista de tareas",
      link: "Enlace",
      image: "Imagen",
      table: "Tabla",
      codeBlock: "Bloque de código",
      blockquote: "Cita",
      details: "Detalles",
      horizontalRule: "Separador",
      readOnlyBlock: "Edita este bloque en el modo Fuente.",
      completeTask: "Completar {task}",
      task: "tarea",
      oneTableCell: "Edita una celda a la vez. Usa Tab para moverte entre celdas.",
      hiddenFences: "Los delimitadores de código permanecen ocultos. Usa el modo Fuente para cambiar la estructura del bloque.",
      documentLimit: "Este documento ha alcanzado el límite de dos millones de caracteres.",
      inlineSelection: "Selecciona texto dentro de un mismo párrafo o celda para aplicar formato en línea.",
      paragraphOutsideTable: "Los estilos de párrafo se aplican fuera de las tablas. Edita el texto de las celdas directamente.",
      validUrl: "Usa una URL web, de correo electrónico o relativa.",
      text: "Texto",
      imageDescription: "Descripción de la imagen",
      imageSize: "Tamaño de imagen",
      imageSizeDefault: "Predeterminado",
      imageSizeOriginal: "Original",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "Pequeño (160px)",
      imageSizeRegular: "Normal (320px)",
      imageSizeLarge: "Grande (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "Texto del enlace",
      column: "Columna {number}",
      insertTable: "Insertar tabla",
      tableRowAbove: "Fila arriba",
      tableRowBelow: "Fila abajo",
      tableRowRemove: "Eliminar fila",
      tableColumnLeft: "Columna izquierda",
      tableColumnRight: "Columna derecha",
      tableColumnRemove: "Eliminar columna",
      insertLink: "Insertar enlace",
      insertImage: "Insertar imagen",
      insertCodeBlock: "Insertar bloque de código",
      dataRows: "Filas",
      columns: "Columnas",
      codeLanguage: "Lenguaje",
      plainText: "Texto plano",
      imageUrl: "URL de la imagen",
      url: "URL",
      cancel: "Cancelar",
      insert: "Insertar",
      oneTableLine: "Las celdas Markdown usan una sola línea. Pulsa Enter para pasar a la siguiente fila o Tab para la siguiente celda.",
      pasteTableLine: "Pega una sola línea en una celda o usa Fuente para varias filas.",
      pasteText: "Pega texto aquí o usa Imagen para insertar la URL de una imagen.",
      visualNeedsParser: "La edición visual requiere el analizador actualizado de MD.view. Puedes seguir editando en Fuente.",
      previewNeedsViewer: "Carga MD.view para habilitar la vista previa.",
      readOnlyPreview: "Vista previa de solo lectura.",
      editingDocument: "Editando el documento.",
      sourceOnlyWarning: "La edición visual necesita MD.view con parseInline() y scanLine(). Puedes editar Markdown en el modo Fuente."
    },
    pt: {
      document: "Documento",
      placeholder: "Comece a escrever...",
      sourceLabel: "{document} - Código-fonte Markdown",
      documentFormatting: "Formatação do documento",
      formatting: "Formatação",
      syntaxVisibility: "Visibilidade da sintaxe",
      modeNoCode: "Sem código",
      modeClean: "Limpo",
      modeAssisted: "Assistido",
      modeSource: "Fonte",
      descriptionNoCode: "Oculta a sintaxe Markdown durante a edição. Use a barra de ferramentas para formatar o texto.",
      descriptionClean: "Oculta a sintaxe Markdown fora da linha ou do bloco de código ativo.",
      descriptionAssisted: "Mostra a sintaxe Markdown ao lado do texto formatado.",
      descriptionSource: "Edita todo o código-fonte Markdown como texto simples.",
      colorPalette: "Paleta de cores",
      paletteEssentials: "Essenciais",
      paletteEditorClassics: "Clássicos de editores",
      paletteAppInspired: "Inspirados em aplicativos",
      paletteColorful: "Coloridos",
      paletteReadingNature: "Leitura e natureza",
      customPalette: "Personalizado ({palette})",
      preview: "Prévia",
      paragraphStyle: "Estilo do parágrafo",
      paragraph: "Parágrafo",
      heading: "Título {level}",
      lightTheme: "Mudar para o tema claro",
      textSize: "Tamanho do texto",
      decreaseTextSize: "Diminuir o tamanho do texto",
      resetTextSize: "Redefinir o tamanho do texto",
      increaseTextSize: "Aumentar o tamanho do texto",
      darkTheme: "Mudar para o tema escuro",
      undo: "Desfazer",
      redo: "Refazer",
      bold: "Negrito",
      italic: "Itálico",
      strikethrough: "Tachado",
      inlineCode: "Código",
      bulletList: "Marcadores",
      orderedList: "Numerada",
      checklist: "Lista de tarefas",
      link: "Link",
      image: "Imagem",
      table: "Tabela",
      codeBlock: "Bloco de código",
      blockquote: "Citação",
      details: "Detalhes",
      horizontalRule: "Divisor",
      readOnlyBlock: "Edite este bloco no modo Fonte.",
      completeTask: "Concluir {task}",
      task: "tarefa",
      oneTableCell: "Edite uma célula por vez. Use Tab para navegar entre as células.",
      hiddenFences: "Os delimitadores de código ficam ocultos. Use o modo Fonte para alterar a estrutura do bloco.",
      documentLimit: "Este documento atingiu o limite de dois milhões de caracteres.",
      inlineSelection: "Selecione texto dentro de um único parágrafo ou célula para aplicar formatação em linha.",
      paragraphOutsideTable: "Os estilos de parágrafo se aplicam fora das tabelas. Edite o texto das células diretamente.",
      validUrl: "Use uma URL da web, de e-mail ou relativa.",
      text: "Texto",
      imageDescription: "Descrição da imagem",
      imageSize: "Tamanho da imagem",
      imageSizeDefault: "Padrão",
      imageSizeOriginal: "Original",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "Pequeno (160px)",
      imageSizeRegular: "Normal (320px)",
      imageSizeLarge: "Grande (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "Texto do link",
      column: "Coluna {number}",
      insertTable: "Inserir tabela",
      tableRowAbove: "Linha acima",
      tableRowBelow: "Linha abaixo",
      tableRowRemove: "Remover linha",
      tableColumnLeft: "Coluna à esquerda",
      tableColumnRight: "Coluna à direita",
      tableColumnRemove: "Remover coluna",
      insertLink: "Inserir link",
      insertImage: "Inserir imagem",
      insertCodeBlock: "Inserir bloco de código",
      dataRows: "Linhas",
      columns: "Colunas",
      codeLanguage: "Linguagem",
      plainText: "Texto simples",
      imageUrl: "URL da imagem",
      url: "URL",
      cancel: "Cancelar",
      insert: "Inserir",
      oneTableLine: "As células Markdown usam uma só linha. Pressione Enter para ir à próxima linha ou Tab para a próxima célula.",
      pasteTableLine: "Cole uma só linha em uma célula ou use Fonte para várias linhas da tabela.",
      pasteText: "Cole texto aqui ou use Imagem para inserir a URL de uma imagem.",
      visualNeedsParser: "A edição visual requer o analisador atualizado do MD.view. A edição em Fonte continua disponível.",
      previewNeedsViewer: "Carregue MD.view para habilitar a prévia.",
      readOnlyPreview: "Prévia somente para leitura.",
      editingDocument: "Editando o documento.",
      sourceOnlyWarning: "A edição visual precisa do MD.view com parseInline() e scanLine(). Você pode editar Markdown no modo Fonte."
    },
    fr: {
      document: "Document",
      placeholder: "Commencez à écrire...",
      sourceLabel: "{document} - Source Markdown",
      documentFormatting: "Mise en forme du document",
      formatting: "Mise en forme",
      syntaxVisibility: "Visibilité de la syntaxe",
      modeNoCode: "Sans code",
      modeClean: "Épuré",
      modeAssisted: "Assisté",
      modeSource: "Source",
      descriptionNoCode: "Masque la syntaxe Markdown pendant la rédaction. Utilisez la barre d'outils pour mettre le texte en forme.",
      descriptionClean: "Masque la syntaxe Markdown hors de la ligne ou du bloc de code actif.",
      descriptionAssisted: "Affiche la syntaxe Markdown à côté du texte mis en forme.",
      descriptionSource: "Modifie toute la source Markdown en texte brut.",
      colorPalette: "Palette de couleurs",
      paletteEssentials: "Essentielles",
      paletteEditorClassics: "Classiques des éditeurs",
      paletteAppInspired: "Inspirées des applications",
      paletteColorful: "Colorées",
      paletteReadingNature: "Lecture et nature",
      customPalette: "Personnalisée ({palette})",
      preview: "Aperçu",
      paragraphStyle: "Style de paragraphe",
      paragraph: "Paragraphe",
      heading: "Titre {level}",
      lightTheme: "Passer au thème clair",
      textSize: "Taille du texte",
      decreaseTextSize: "Réduire la taille du texte",
      resetTextSize: "Réinitialiser la taille du texte",
      increaseTextSize: "Augmenter la taille du texte",
      darkTheme: "Passer au thème sombre",
      undo: "Annuler",
      redo: "Rétablir",
      bold: "Gras",
      italic: "Italique",
      strikethrough: "Barré",
      inlineCode: "Code",
      bulletList: "Puces",
      orderedList: "Numérotation",
      checklist: "Liste de tâches",
      link: "Lien",
      image: "Image",
      table: "Tableau",
      codeBlock: "Bloc de code",
      blockquote: "Citation",
      details: "Détails",
      horizontalRule: "Séparateur",
      readOnlyBlock: "Modifiez ce bloc en mode Source.",
      completeTask: "Terminer {task}",
      task: "la tâche",
      oneTableCell: "Modifiez une cellule à la fois. Utilisez Tab pour passer d'une cellule à l'autre.",
      hiddenFences: "Les délimiteurs de code restent masqués. Utilisez le mode Source pour modifier la structure du bloc.",
      documentLimit: "Ce document a atteint la limite de deux millions de caractères.",
      inlineSelection: "Sélectionnez du texte dans un même paragraphe ou une même cellule pour appliquer une mise en forme en ligne.",
      paragraphOutsideTable: "Les styles de paragraphe s'appliquent hors des tableaux. Modifiez directement le texte des cellules.",
      validUrl: "Utilisez une URL web, de courriel ou relative.",
      text: "Texte",
      imageDescription: "Description de l'image",
      imageSize: "Taille de l'image",
      imageSizeDefault: "Par défaut",
      imageSizeOriginal: "Originale",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "Petite (160px)",
      imageSizeRegular: "Normale (320px)",
      imageSizeLarge: "Grande (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "Texte du lien",
      column: "Colonne {number}",
      insertTable: "Insérer un tableau",
      tableRowAbove: "Ligne au-dessus",
      tableRowBelow: "Ligne au-dessous",
      tableRowRemove: "Supprimer la ligne",
      tableColumnLeft: "Colonne à gauche",
      tableColumnRight: "Colonne à droite",
      tableColumnRemove: "Supprimer la colonne",
      insertLink: "Insérer un lien",
      insertImage: "Insérer une image",
      insertCodeBlock: "Insérer un bloc de code",
      dataRows: "Lignes",
      columns: "Colonnes",
      codeLanguage: "Langage",
      plainText: "Texte brut",
      imageUrl: "URL de l'image",
      url: "URL",
      cancel: "Annuler",
      insert: "Insérer",
      oneTableLine: "Une cellule Markdown tient sur une ligne. Appuyez sur Entrée pour passer à la ligne suivante ou sur Tab pour la cellule suivante.",
      pasteTableLine: "Collez une seule ligne dans une cellule ou utilisez Source pour plusieurs lignes du tableau.",
      pasteText: "Collez du texte ici ou utilisez Image pour insérer l'URL d'une image.",
      visualNeedsParser: "L'édition visuelle nécessite l'analyseur à jour d'MD.view. L'édition en mode Source reste disponible.",
      previewNeedsViewer: "Chargez MD.view pour activer l'aperçu.",
      readOnlyPreview: "Aperçu en lecture seule.",
      editingDocument: "Modification du document.",
      sourceOnlyWarning: "L'édition visuelle nécessite MD.view avec parseInline() et scanLine(). Vous pouvez modifier le Markdown en mode Source."
    },
    de: {
      document: "Dokument",
      placeholder: "Beginne zu schreiben...",
      sourceLabel: "{document} - Markdown-Quelltext",
      documentFormatting: "Dokumentformatierung",
      formatting: "Formatierung",
      syntaxVisibility: "Sichtbarkeit der Syntax",
      modeNoCode: "Ohne Code",
      modeClean: "Bereinigt",
      modeAssisted: "Unterstützt",
      modeSource: "Quelltext",
      descriptionNoCode: "Blendet die Markdown-Syntax beim Bearbeiten aus. Formatiere den Text mit der Werkzeugleiste.",
      descriptionClean: "Blendet Markdown-Syntax außerhalb der aktiven Zeile oder des aktiven Codeblocks aus.",
      descriptionAssisted: "Zeigt die Markdown-Syntax neben dem formatierten Text an.",
      descriptionSource: "Bearbeitet den gesamten Markdown-Quelltext als reinen Text.",
      colorPalette: "Farbpalette",
      paletteEssentials: "Grundauswahl",
      paletteEditorClassics: "Editor-Klassiker",
      paletteAppInspired: "Von Apps inspiriert",
      paletteColorful: "Farbenfroh",
      paletteReadingNature: "Lesen und Natur",
      customPalette: "Benutzerdefiniert ({palette})",
      preview: "Vorschau",
      paragraphStyle: "Absatzstil",
      paragraph: "Absatz",
      heading: "Überschrift {level}",
      lightTheme: "Zum hellen Design wechseln",
      textSize: "Schriftgröße",
      decreaseTextSize: "Schrift verkleinern",
      resetTextSize: "Schriftgröße zurücksetzen",
      increaseTextSize: "Schrift vergrößern",
      darkTheme: "Zum dunklen Design wechseln",
      undo: "Rückgängig",
      redo: "Wiederholen",
      bold: "Fett",
      italic: "Kursiv",
      strikethrough: "Durchgestrichen",
      inlineCode: "Code",
      bulletList: "Aufzählung",
      orderedList: "Nummerierung",
      checklist: "Checkliste",
      link: "Link",
      image: "Bild",
      table: "Tabelle",
      codeBlock: "Codeblock",
      blockquote: "Zitat",
      details: "Details",
      horizontalRule: "Trennlinie",
      readOnlyBlock: "Bearbeite diesen Block im Quelltextmodus.",
      completeTask: "{task} abschließen",
      task: "Aufgabe",
      oneTableCell: "Bearbeite eine Zelle nach der anderen. Mit Tab wechselst du zwischen den Zellen.",
      hiddenFences: "Codebegrenzungen bleiben ausgeblendet. Ändere die Blockstruktur im Quelltextmodus.",
      documentLimit: "Dieses Dokument hat die Grenze von zwei Millionen Zeichen erreicht.",
      inlineSelection: "Wähle Text innerhalb eines Absatzes oder einer Tabellenzelle für die Inline-Formatierung aus.",
      paragraphOutsideTable: "Absatzstile gelten außerhalb von Tabellen. Bearbeite den Zellentext direkt.",
      validUrl: "Verwende eine Web-, E-Mail- oder relative URL.",
      text: "Text",
      imageDescription: "Bildbeschreibung",
      imageSize: "Bildgröße",
      imageSizeDefault: "Standard",
      imageSizeOriginal: "Original",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "Klein (160px)",
      imageSizeRegular: "Normal (320px)",
      imageSizeLarge: "Groß (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "Linktext",
      column: "Spalte {number}",
      insertTable: "Tabelle einfügen",
      tableRowAbove: "Zeile darüber",
      tableRowBelow: "Zeile darunter",
      tableRowRemove: "Zeile entfernen",
      tableColumnLeft: "Spalte links",
      tableColumnRight: "Spalte rechts",
      tableColumnRemove: "Spalte entfernen",
      insertLink: "Link einfügen",
      insertImage: "Bild einfügen",
      insertCodeBlock: "Codeblock einfügen",
      dataRows: "Zeilen",
      columns: "Spalten",
      codeLanguage: "Programmiersprache",
      plainText: "Klartext",
      imageUrl: "Bild-URL",
      url: "URL",
      cancel: "Abbrechen",
      insert: "Einfügen",
      oneTableLine: "Markdown-Tabellenzellen bestehen aus einer Zeile. Mit Eingabe wechselst du zur nächsten Zeile, mit Tab zur nächsten Zelle.",
      pasteTableLine: "Füge eine Zeile in eine Tabellenzelle ein oder verwende den Quelltextmodus für mehrere Tabellenzeilen.",
      pasteText: "Füge hier Text ein oder verwende Bild, um eine Bild-URL einzufügen.",
      visualNeedsParser: "Die visuelle Bearbeitung benötigt den aktuellen Parser von MD.view. Die Quelltextbearbeitung bleibt verfügbar.",
      previewNeedsViewer: "Lade MD.view, um die Vorschau zu aktivieren.",
      readOnlyPreview: "Schreibgeschützte Vorschau.",
      editingDocument: "Dokument wird bearbeitet.",
      sourceOnlyWarning: "Die visuelle Bearbeitung benötigt MD.view mit parseInline() und scanLine(). Du kannst Markdown im Quelltextmodus bearbeiten."
    },
    it: {
      document: "Documento",
      placeholder: "Inizia a scrivere...",
      sourceLabel: "{document} - Sorgente Markdown",
      documentFormatting: "Formattazione del documento",
      formatting: "Formattazione",
      syntaxVisibility: "Visibilità della sintassi",
      modeNoCode: "Senza codice",
      modeClean: "Pulito",
      modeAssisted: "Assistito",
      modeSource: "Sorgente",
      descriptionNoCode: "Nascondi la sintassi Markdown durante la scrittura. Usa la barra degli strumenti per formattare il testo.",
      descriptionClean: "Nascondi la sintassi Markdown fuori dalla riga o dal blocco di codice attivo.",
      descriptionAssisted: "Mostra la sintassi Markdown accanto al testo formattato.",
      descriptionSource: "Modifica l'intero sorgente Markdown come testo semplice.",
      colorPalette: "Palette di colori",
      paletteEssentials: "Essenziali",
      paletteEditorClassics: "Classici degli editor",
      paletteAppInspired: "Ispirate alle app",
      paletteColorful: "Colorate",
      paletteReadingNature: "Lettura e natura",
      customPalette: "Personalizzata ({palette})",
      preview: "Anteprima",
      paragraphStyle: "Stile del paragrafo",
      paragraph: "Paragrafo",
      heading: "Titolo {level}",
      lightTheme: "Passa al tema chiaro",
      textSize: "Dimensione del testo",
      decreaseTextSize: "Riduci la dimensione del testo",
      resetTextSize: "Ripristina la dimensione del testo",
      increaseTextSize: "Aumenta la dimensione del testo",
      darkTheme: "Passa al tema scuro",
      undo: "Annulla",
      redo: "Ripeti",
      bold: "Grassetto",
      italic: "Corsivo",
      strikethrough: "Barrato",
      inlineCode: "Codice",
      bulletList: "Elenco puntato",
      orderedList: "Elenco numerato",
      checklist: "Elenco di attività",
      link: "Collegamento",
      image: "Immagine",
      table: "Tabella",
      codeBlock: "Blocco di codice",
      blockquote: "Citazione",
      details: "Dettagli",
      horizontalRule: "Separatore",
      readOnlyBlock: "Modifica questo blocco in modalità Sorgente.",
      completeTask: "Completa {task}",
      task: "attività",
      oneTableCell: "Modifica una cella alla volta. Usa Tab per passare da una cella all'altra.",
      hiddenFences: "I delimitatori del codice restano nascosti. Usa la modalità Sorgente per cambiare la struttura del blocco.",
      documentLimit: "Questo documento ha raggiunto il limite di due milioni di caratteri.",
      inlineSelection: "Seleziona il testo all'interno di un paragrafo o di una cella per applicare la formattazione in linea.",
      paragraphOutsideTable: "Gli stili di paragrafo si applicano fuori dalle tabelle. Modifica direttamente il testo delle celle.",
      validUrl: "Usa un URL web, email o relativo.",
      text: "Testo",
      imageDescription: "Descrizione dell'immagine",
      imageSize: "Dimensione immagine",
      imageSizeDefault: "Predefinita",
      imageSizeOriginal: "Originale",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "Piccola (160px)",
      imageSizeRegular: "Normale (320px)",
      imageSizeLarge: "Grande (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "Testo del collegamento",
      column: "Colonna {number}",
      insertTable: "Inserisci tabella",
      tableRowAbove: "Riga sopra",
      tableRowBelow: "Riga sotto",
      tableRowRemove: "Rimuovi riga",
      tableColumnLeft: "Colonna a sinistra",
      tableColumnRight: "Colonna a destra",
      tableColumnRemove: "Rimuovi colonna",
      insertLink: "Inserisci collegamento",
      insertImage: "Inserisci immagine",
      insertCodeBlock: "Inserisci blocco di codice",
      dataRows: "Righe",
      columns: "Colonne",
      codeLanguage: "Linguaggio",
      plainText: "Testo semplice",
      imageUrl: "URL dell'immagine",
      url: "URL",
      cancel: "Annulla",
      insert: "Inserisci",
      oneTableLine: "Le celle Markdown occupano una sola riga. Premi Invio per la riga successiva o Tab per la cella successiva.",
      pasteTableLine: "Incolla una sola riga in una cella o usa Sorgente per più righe della tabella.",
      pasteText: "Incolla il testo qui o usa Immagine per inserire l'URL di un'immagine.",
      visualNeedsParser: "La modifica visuale richiede il parser aggiornato di MD.view. La modifica in Sorgente resta disponibile.",
      previewNeedsViewer: "Carica MD.view per abilitare l'anteprima.",
      readOnlyPreview: "Anteprima di sola lettura.",
      editingDocument: "Modifica del documento.",
      sourceOnlyWarning: "La modifica visuale richiede MD.view con parseInline() e scanLine(). Puoi modificare Markdown in modalità Sorgente."
    },
    ja: {
      document: "ドキュメント",
      placeholder: "書き始めましょう...",
      sourceLabel: "{document} - Markdownソース",
      documentFormatting: "ドキュメントの書式設定",
      formatting: "書式設定",
      syntaxVisibility: "構文の表示",
      modeNoCode: "構文非表示",
      modeClean: "クリーン",
      modeAssisted: "アシスト",
      modeSource: "ソース",
      descriptionNoCode: "編集中もMarkdownの記号を非表示にします。ツールバーで書式を設定できます。",
      descriptionClean: "編集中の行やコードブロック以外ではMarkdownの記号を非表示にします。",
      descriptionAssisted: "書式付きのテキストとともにMarkdownの記号を表示します。",
      descriptionSource: "Markdownソース全体をプレーンテキストとして編集します。",
      colorPalette: "カラーパレット",
      paletteEssentials: "基本",
      paletteEditorClassics: "定番のエディター",
      paletteAppInspired: "アプリ風",
      paletteColorful: "カラフル",
      paletteReadingNature: "読書と自然",
      customPalette: "カスタム（{palette}）",
      preview: "プレビュー",
      paragraphStyle: "段落のスタイル",
      paragraph: "段落",
      heading: "見出し{level}",
      lightTheme: "ライトテーマに切り替え",
      textSize: "文字サイズ",
      decreaseTextSize: "文字を小さくする",
      resetTextSize: "文字サイズをリセット",
      increaseTextSize: "文字を大きくする",
      darkTheme: "ダークテーマに切り替え",
      undo: "元に戻す",
      redo: "やり直す",
      bold: "太字",
      italic: "斜体",
      strikethrough: "取り消し線",
      inlineCode: "コード",
      bulletList: "箇条書き",
      orderedList: "番号付きリスト",
      checklist: "チェックリスト",
      link: "リンク",
      image: "画像",
      table: "表",
      codeBlock: "コードブロック",
      blockquote: "引用",
      details: "詳細",
      horizontalRule: "区切り線",
      readOnlyBlock: "このブロックはソースモードで編集できます。",
      completeTask: "「{task}」を完了",
      task: "タスク",
      oneTableCell: "表のセルは1つずつ編集してください。Tabキーでセルを移動できます。",
      hiddenFences: "コードの区切り記号は非表示です。ブロックの構造はソースモードで変更できます。",
      documentLimit: "ドキュメントが200万文字の上限に達しました。",
      inlineSelection: "同じ段落または表のセル内でテキストを選択して、書式を設定してください。",
      paragraphOutsideTable: "段落スタイルは表の外に適用されます。セルのテキストは直接編集してください。",
      validUrl: "ウェブ、メール、または相対URLを使用してください。",
      text: "テキスト",
      imageDescription: "画像の説明",
      imageSize: "画像サイズ",
      imageSizeDefault: "既定",
      imageSizeOriginal: "元のサイズ",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "小 (160px)",
      imageSizeRegular: "標準 (320px)",
      imageSizeLarge: "大 (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "リンクのテキスト",
      column: "列{number}",
      insertTable: "表を挿入",
      tableRowAbove: "上に行を追加",
      tableRowBelow: "下に行を追加",
      tableRowRemove: "行を削除",
      tableColumnLeft: "左に列を追加",
      tableColumnRight: "右に列を追加",
      tableColumnRemove: "列を削除",
      insertLink: "リンクを挿入",
      insertImage: "画像を挿入",
      insertCodeBlock: "コードブロックを挿入",
      dataRows: "行数",
      columns: "列数",
      codeLanguage: "プログラミング言語",
      plainText: "プレーンテキスト",
      imageUrl: "画像のURL",
      url: "URL",
      cancel: "キャンセル",
      insert: "挿入",
      oneTableLine: "Markdownの表のセルは1行です。Enterで次の行、Tabで次のセルに移動します。",
      pasteTableLine: "セルには1行だけ貼り付けてください。複数行にはソースモードを使用してください。",
      pasteText: "ここにテキストを貼り付けるか、「画像」で画像のURLを挿入してください。",
      visualNeedsParser: "ビジュアル編集には最新版のMD.viewパーサーが必要です。ソース編集は引き続き使用できます。",
      previewNeedsViewer: "プレビューにはMD.viewを読み込んでください。",
      readOnlyPreview: "読み取り専用のプレビューです。",
      editingDocument: "ドキュメントを編集中です。",
      sourceOnlyWarning: "ビジュアル編集にはparseInline()とscanLine()を備えたMD.viewが必要です。ソースモードでMarkdownを編集できます。"
    },
    zh: {
      document: "文档",
      placeholder: "开始写作...",
      sourceLabel: "{document} - Markdown源码",
      documentFormatting: "文档格式",
      formatting: "格式",
      syntaxVisibility: "语法显示",
      modeNoCode: "隐藏语法",
      modeClean: "简洁",
      modeAssisted: "辅助",
      modeSource: "源码",
      descriptionNoCode: "编辑时隐藏Markdown语法。使用工具栏设置文本格式。",
      descriptionClean: "隐藏当前行或代码块以外的Markdown语法。",
      descriptionAssisted: "在带格式的文本旁显示Markdown语法。",
      descriptionSource: "以纯文本形式编辑完整的Markdown源码。",
      colorPalette: "配色方案",
      paletteEssentials: "基础",
      paletteEditorClassics: "经典编辑器",
      paletteAppInspired: "应用风格",
      paletteColorful: "多彩",
      paletteReadingNature: "阅读与自然",
      customPalette: "自定义（{palette}）",
      preview: "预览",
      paragraphStyle: "段落样式",
      paragraph: "正文",
      heading: "{level}级标题",
      lightTheme: "切换到浅色主题",
      textSize: "文字大小",
      decreaseTextSize: "缩小文字",
      resetTextSize: "重置文字大小",
      increaseTextSize: "放大文字",
      darkTheme: "切换到深色主题",
      undo: "撤销",
      redo: "重做",
      bold: "粗体",
      italic: "斜体",
      strikethrough: "删除线",
      inlineCode: "代码",
      bulletList: "无序列表",
      orderedList: "有序列表",
      checklist: "任务列表",
      link: "链接",
      image: "图片",
      table: "表格",
      codeBlock: "代码块",
      blockquote: "引用",
      details: "详情",
      horizontalRule: "分隔线",
      readOnlyBlock: "请在源码模式下编辑此块。",
      completeTask: "完成{task}",
      task: "任务",
      oneTableCell: "请一次编辑一个单元格。使用Tab键在单元格之间移动。",
      hiddenFences: "代码围栏保持隐藏。请使用源码模式更改代码块结构。",
      documentLimit: "文档已达到两百万字符的上限。",
      inlineSelection: "请在同一段落或表格单元格内选择文本，再设置行内格式。",
      paragraphOutsideTable: "段落样式只适用于表格之外。请直接编辑单元格文本。",
      validUrl: "请使用网页、电子邮件或相对URL。",
      text: "文本",
      imageDescription: "图片说明",
      imageSize: "图片大小",
      imageSizeDefault: "默认",
      imageSizeOriginal: "原始大小",
      imageSizeXS: "XS (96px)",
      imageSizeSmall: "小 (160px)",
      imageSizeRegular: "常规 (320px)",
      imageSizeLarge: "大 (480px)",
      imageSizeXL: "XL (720px)",
      linkText: "链接文本",
      column: "第{number}列",
      insertTable: "插入表格",
      tableRowAbove: "在上方插入行",
      tableRowBelow: "在下方插入行",
      tableRowRemove: "删除行",
      tableColumnLeft: "在左侧插入列",
      tableColumnRight: "在右侧插入列",
      tableColumnRemove: "删除列",
      insertLink: "插入链接",
      insertImage: "插入图片",
      insertCodeBlock: "插入代码块",
      dataRows: "行数",
      columns: "列数",
      codeLanguage: "编程语言",
      plainText: "纯文本",
      imageUrl: "图片URL",
      url: "URL",
      cancel: "取消",
      insert: "插入",
      oneTableLine: "Markdown表格的单元格只能有一行。按Enter移至下一行，按Tab移至下一个单元格。",
      pasteTableLine: "请在单元格中粘贴单行文本，或使用源码模式粘贴多行表格。",
      pasteText: '在此处粘贴文本，或使用"图片"插入图片URL。',
      visualNeedsParser: "可视化编辑需要最新版MD.view解析器。源码编辑仍然可用。",
      previewNeedsViewer: "请加载MD.view以启用预览。",
      readOnlyPreview: "只读预览。",
      editingDocument: "正在编辑文档。",
      sourceOnlyWarning: "可视化编辑需要支持parseInline()和scanLine()的MD.view。您可以在源码模式下编辑Markdown。"
    }
  };

  // Resolve regional tags against loaded dictionaries; automatic detection may fall back quietly.
  const resolveLanguage = (element, requested) => {
    if (typeof requested !== "string" || !requested.trim()) throw new RangeError("Language must be a language tag or auto.");
    const automatic = requested.toLowerCase() === "auto";
    const tag = automatic ? element.closest("[lang]")?.getAttribute("lang") || global.navigator?.language || "en" : requested;
    let canonical;
    try {
      canonical = Intl.getCanonicalLocales(tag)[0].toLowerCase();
    } catch {
      if (!automatic) throw new RangeError("Language must be a valid language tag or auto.");
      canonical = "en";
    }
    let candidate = canonical;
    const available = Object.keys(byMDeditor.locales);
    // Resolve region or script variants through their parent language before falling back to English.
    while (candidate) {
      const matched = available.find((code) => code.toLowerCase() === candidate);
      if (matched) return matched;
      const split = candidate.lastIndexOf("-");
      candidate = split < 0 ? "" : candidate.slice(0, split);
    }
    if (!automatic && !warnedLanguages.has(canonical)) {
      warnedLanguages.add(canonical);
      console.warn(`MD.edit: Translations for "${canonical}" are unavailable. Add a dictionary to byMDeditor.locales. Using English.`);
    }
    return "en";
  };

  // ===== PUBLIC API =====
  // Mount an editor with caller-owned persistence; all selections use UTF-16 source offsets.
  const sourceURL = (input, options) => {
    if (options?.sourceType === "text") return;
    // Recognize whitespace-free HTTP(S) URLs and explicit paths. Excluding // and /* from the root-path case keeps source comments from triggering a fetch.
    if (typeof input === "string") return /^(?:https?:\/\/|\.{1,2}\/|\/(?![/*]))[^\s]+$/i.test(input) ? input : undefined;
    if (input && Object.hasOwn(input, "url") && typeof input.url === "string" && Object.keys(input).length === 1) return input.url.trim() || undefined;
  };
  /**
   * Decode a response as UTF-8 and enforce limitMiB on the bytes read.
   * Compressed or missing headers cannot establish the decoded body size.
   */
  const readSource = async (response, limitMiB) => {
    if (!response.ok) {
      response.body?.cancel().catch(() => {});
      throw new Error(`Unable to load source: HTTP ${response.status}.`);
    }
    if (!response.body) return "";
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        bytes += value.byteLength;
        if (bytes > limitMiB * 1024 * 1024) {
          reader.cancel().catch(() => {});
          throw new RangeError(`Source exceeds ${limitMiB} MiB.`);
        }
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      reader.releaseLock();
    }
  };
  const fetchSource = async (url, signal) => {
    const response = await fetch(url, { signal });
    return { text: await readSource(response, 6), url: response.url };
  };

  function byMDeditor(element, markdown, options = {}) {
    // ===== OPTIONS AND INSTANCE STATE =====
    if (!(element instanceof HTMLElement)) throw new TypeError("byMDeditor: element must be an HTMLElement.");
    // Markdown owns the document. Editable DOM, line records, and Preview are derived views.
    const url = sourceURL(markdown, options);
    let source = markdown ?? element.textContent;
    if (markdown instanceof HTMLElement) source = markdown.textContent;
    if (url) source = "";
    if (typeof source !== "string") throw new TypeError("byMDeditor: Markdown must be a string or HTMLElement.");
    if (source.length > 2000000) throw new RangeError("byMDeditor: maximum document size is 2,000,000 characters.");
    validateDialect(options.dialect === undefined ? "gfm" : options.dialect);
    let language = resolveLanguage(element, options.language ?? "auto");
    const translations = options.translations ?? {};
    if (typeof translations !== "object" || Array.isArray(translations) || Object.values(translations).some((value) => typeof value !== "string")) throw new TypeError("Translations must be an object of text labels.");
    const fontSize = applyAppearance(element, options);
    const previousBody = element.querySelector(":scope > .byEDbody");
    const body = node("div", "byEDbody");
    body.style.fontSize = fontSize || previousBody?.style.fontSize || "";
    body.dataset.defaultFontSize = fontSize || previousBody?.dataset.defaultFontSize || "";
    const painted = element.classList.contains("byVIEWready");
    instances.get(element)?.destroy();
    const {
      animations = true,
      appearAnimation = false,
      toolbar: showToolbar = true,
      credits = true,
      toolbarToggle = true,
      controlsCompact = false,
      syntaxSelect = true,
      previewToggle = true,
      themeToggle = true,
      fontSizeControls = true,
      paletteSelect = true,
      statusBar = false,
      shortcuts = true,
      codeHighlighting = true,
      dialect = "gfm",
      showCodeLanguage = true,
      ...otherOptions
    } = options;
    options = {
      syntax: "clean",
      language: "auto",
      label: null,
      placeholder: null,
      historyLimit: 200,
      ...otherOptions,
      animations,
      appearAnimation,
      toolbar: showToolbar,
      credits,
      toolbarToggle,
      controlsCompact,
      syntaxSelect,
      previewToggle,
      themeToggle,
      fontSizeControls,
      paletteSelect,
      statusBar,
      shortcuts,
      codeHighlighting,
      dialect,
      showCodeLanguage
    };
    options.historyLimit = Math.max(0, Math.min(1000, Math.trunc(Number(options.historyLimit)) || 0));
    let syntax = MODES.includes(options.syntax) ? options.syntax : "clean";
    // Companion capabilities are captured at mount; loading a newer MD viewer requires reinitialization.
    const rich = typeof global.byMDviewer?.parseInline === "function" && typeof global.byMDviewer?.scanLine === "function";
    if (!rich) {
      // console.warn("MD.edit: Visual editing requires MD.view with parseInline() and scanLine(). Source editing remains available. https://byuwur.github.io/md.view/");
      console.warn("MD.edit: Visual editing requires MD.view with parseInline() and scanLine(). Source editing remains available. https://md.byuwur.co/");
      syntax = "source";
    }
    const abort = new AbortController(),
      signal = abort.signal;
    let sourceRequest, documentURL;
    let alive = true,
      previewing = false,
      dirty = false,
      renderedNoCode = false,
      composing = null,
      nativeEdit = null,
      shiftEnter = false,
      dialog = null,
      dialogAbort = null,
      active = null,
      announcement = null;
    let lines = [],
      groups = [],
      position = { anchor: 0, focus: 0 },
      savedPosition = position,
      fullSelection = null;
    let emptyCaret = null;
    let history = [],
      historyIndex = 0,
      historyBytes = 0,
      toolbarFrame = 0,
      motionFrame = 0;
    let codeTimer = 0,
      codeFrame = 0,
      codeJob = null,
      codeQueue = [];
    let eol = source.match(/\r\n|\r|\n/)?.[0] || "\n",
      rawBreaks = [];
    let textMap = new WeakMap(),
      lineMap = new WeakMap(),
      imageMap = new WeakMap();
    let selectedImage = null,
      imageOptions = null,
      selectedCode = null,
      codePicker = null,
      dismissedCode = null,
      selectedTable = null,
      tableOptions = null,
      contextToolbar = null,
      contextObserver = null;
    const metrics = options.onMeasure ? options.onMeasure : null;
    const measure = (operation, started, extra = {}) => metrics?.({ operation, duration: performance.now() - started, ...extra });
    const listen = (target, type, handler, extra = {}) => target.addEventListener(type, handler, { signal, ...extra });

    // ===== LOCALIZATION =====
    const languageText = {};
    for (const [key, englishText] of Object.entries(byMDeditor.locales.en)) {
      languageText[key] = String(translations[key] ?? byMDeditor.locales[language]?.[key] ?? englishText);
    }
    const shortcutModifier = ["Mac", "iPhone", "iPad", "iPod"].some((name) => global.navigator?.platform?.includes(name)) ? "Cmd" : "Ctrl";
    const buttonTitle = (key) => (options.shortcuts && SHORTCUT_KEYS[key] ? `${languageText[key]} (${shortcutModifier} + ${SHORTCUT_KEYS[key]})` : languageText[key]);
    const announce = (key) => {
      announcement = key;
      status.textContent = languageText[key];
    };
    // Update only UI labels; source nodes, selection, composition, and history keep their owners.
    const translateControls = () => {
      for (const root of [bar, toolbar, contextToolbar, imageOptions, codePicker?.parentElement, tableOptions, dialog]) {
        if (!root) continue;
        root.lang = language;
        for (const text of root.querySelectorAll("[data-message]")) {
          const key = text.dataset.message;
          let message = languageText[key];
          if (key === "heading") message = message.replaceAll("{level}", text.closest("option").value);
          if (key === "customPalette") message = message.replaceAll("{palette}", text.value);
          text.textContent = message;
        }
        for (const control of root.querySelectorAll("[data-message-label]")) {
          const key = control.dataset.messageLabel;
          control.title = buttonTitle(key);
          control.setAttribute("aria-label", languageText[key]);
        }
      }
      status.lang = language;
      if (announcement) status.textContent = languageText[announcement];
      surface.setAttribute("aria-label", options.label ?? languageText.document);
      surface.dataset.placeholder = options.placeholder ?? languageText.placeholder;
      raw.setAttribute(
        "aria-label",
        languageText.sourceLabel.replaceAll("{document}", () => options.label ?? languageText.document)
      );
      raw.placeholder = options.placeholder ?? languageText.placeholder;
      toolbar.setAttribute("aria-label", languageText.documentFormatting);
      picker.setAttribute("aria-label", languageText.syntaxVisibility);
      picker.title = languageText[MODE_DESCRIPTIONS[syntax]];
      palettePicker.setAttribute("aria-label", languageText.colorPalette);
      for (const group of palettePicker.querySelectorAll("optgroup")) group.label = languageText[group.dataset.messageGroup];
      heading.setAttribute("aria-label", languageText.paragraphStyle);
      imageOptions?.setAttribute("aria-label", languageText.imageSize);
      if (contextToolbar) {
        let label = languageText.imageSize;
        if (selectedCode) label = languageText.codeLanguage;
        if (selectedTable) label = languageText.table;
        contextToolbar.setAttribute("aria-label", label);
      }
      themeButton.title = languageText[getLocalTheme(element) === "dark" ? "lightTheme" : "darkTheme"];
      themeButton.setAttribute("aria-label", themeButton.title);
      for (const record of lines) {
        if (record.meta.type === "task")
          record.view.querySelector(".byEDtask")?.setAttribute(
            "aria-label",
            languageText.completeTask.replaceAll("{task}", () => record.text.slice(record.meta.bodyFrom) || languageText.task)
          );
        if (record.meta.type === "source") {
          const readOnly = record.view.querySelector(".byEDunsupported");
          if (readOnly) readOnly.title = languageText.readOnlyBlock;
        }
      }
    };

    // ===== CONTROLS =====
    element.replaceChildren();
    element.classList.add("byMDeditor", "byMDdocument");
    const appear = syncMotion(element, options);
    if (painted && !appear) element.classList.add("byVIEWready");
    else {
      // Paint opacity 0 before starting each requested fade.
      element.classList.remove("byVIEWready");
      motionFrame = requestAnimationFrame(() => {
        motionFrame = requestAnimationFrame(() => {
          if (alive) element.classList.add("byVIEWready");
        });
      });
    }
    if (!element.dataset.theme && !element.classList.contains("dark")) element.dataset.theme = "light";
    const header = node("div", "byEDheader"),
      bar = node("div", "byEDbar"),
      toolbar = node("div", "byEDtoolbar"),
      documentArea = node("div", "byEDdocument"),
      info = node("small", "byEDcredits"),
      surface = node("div", "byEDsurface"),
      raw = node("textarea", "byEDsource"),
      preview = node("div", "byEDpreview");
    const status = node("p", "byEDstatus"),
      controls = node("div", "byEDcontrols");
    for (const [text, href] of [
      ["MD.edit", "https://github.com/byuwur/md.edit"],
      ["@byUwUr", "https://byuwur.co"]
    ]) {
      const link = node("a", "", text);
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      if (info.childNodes.length) info.append(` · v${byMDeditor.VERSION} · `);
      info.appendChild(link);
    }
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    surface.contentEditable = "true";
    surface.setAttribute("role", "textbox");
    surface.setAttribute("aria-multiline", "true");
    surface.setAttribute("aria-label", options.label ?? languageText.document);
    surface.dataset.placeholder = options.placeholder ?? languageText.placeholder;
    raw.setAttribute(
      "aria-label",
      languageText.sourceLabel.replaceAll("{document}", () => options.label ?? languageText.document)
    );
    raw.placeholder = options.placeholder ?? languageText.placeholder;
    raw.spellcheck = true;
    toolbar.setAttribute("role", "toolbar");
    toolbar.setAttribute("aria-label", languageText.documentFormatting);
    const button = (key, icon, action, parent = toolbar) => {
      const label = languageText[key];
      const result = node("button", "byEDbutton");
      result.type = "button";
      const glyph = node("i", `fa-solid fa-${icon}`);
      glyph.setAttribute("aria-hidden", "true");
      const caption = node("span", "", label);
      caption.dataset.message = key;
      result.append(glyph, caption);
      result.dataset.messageLabel = key;
      result.setAttribute("aria-label", label);
      result.title = buttonTitle(key);
      listen(result, "click", action);
      parent.appendChild(result);
      return result;
    };
    const toggle = button("formatting", "sliders", () => api.setToolbar(toolbar.hidden), bar);
    toggle.dataset.control = "toolbar";
    const picker = node("select", "byEDselect");
    picker.dataset.control = "syntax";
    picker.setAttribute("aria-label", languageText.syntaxVisibility);
    for (const mode of MODES) {
      const key = {
        "no-code": "modeNoCode",
        clean: "modeClean",
        assisted: "modeAssisted",
        source: "modeSource"
      }[mode];
      const option = node("option", "", languageText[key]);
      option.dataset.message = key;
      option.value = mode;
      option.disabled = !rich && mode !== "source";
      picker.append(option);
    }
    listen(picker, "change", () => api.setSyntaxMode(picker.value));
    const palettePicker = node("select", "byEDselect");
    palettePicker.setAttribute("aria-label", languageText.colorPalette);
    for (const [label, choices] of Object.entries(PALETTES)) {
      const group = node("optgroup");
      group.dataset.messageGroup = label;
      group.label = languageText[label];
      for (const [value, caption] of Object.entries(choices)) {
        const option = node("option", "", caption);
        option.value = value;
        group.append(option);
      }
      palettePicker.append(group);
    }
    const selectPalette = (palette) => {
      if (![...palettePicker.options].some((option) => option.value === palette)) {
        const option = node("option", "", languageText.customPalette.replaceAll("{palette}", palette));
        option.dataset.message = "customPalette";
        option.value = palette;
        palettePicker.append(option);
      }
      palettePicker.value = palette;
    };
    listen(palettePicker, "change", () => api.setPalette(palettePicker.value));
    controls.append(info, palettePicker);
    const previewButton = button("preview", "eye", () => api.setPreview(!previewing), controls);
    previewButton.setAttribute("aria-pressed", "false");
    const themeButton = createThemeButton();
    listen(themeButton, "click", () => {
      fadeTheme(element, themeButton, () => api.setTheme(getLocalTheme(element) === "dark" ? "light" : "dark"));
    });
    controls.append(themeButton);
    const sizes = node("div", "byVIEWfontSizes");
    sizes.setAttribute("role", "group");
    sizes.dataset.messageLabel = "textSize";
    controls.append(sizes);
    const currentSize = () => parseFloat(getComputedStyle(documentArea).fontSize) / parseFloat(getComputedStyle(document.documentElement).fontSize);
    function sizeButton(caption, label, step) {
      const control = node("button", "byVIEWfontSize", caption);
      control.type = "button";
      control.dataset.messageLabel = label;
      listen(control, "click", () => {
        body.style.fontSize = step ? `${Math.max(0.5, Math.min(3, currentSize() + step))}rem` : body.dataset.defaultFontSize;
        syncSizeButtons();
      });
      sizes.append(control);
      return control;
    }
    const decrease = sizeButton("A-", "decreaseTextSize", -0.125);
    sizeButton("A", "resetTextSize", 0);
    const increase = sizeButton("A+", "increaseTextSize", 0.125);
    function syncSizeButtons() {
      const size = currentSize();
      decrease.disabled = size <= 0.5;
      increase.disabled = size >= 3;
    }
    bar.append(picker, controls);
    const heading = node("select", "byEDselect byEDheading");
    heading.setAttribute("aria-label", languageText.paragraphStyle);
    for (let level = 0; level <= 6; level++) {
      const option = node("option");
      const caption = node(level ? `h${level}` : "span", "", level ? languageText.heading.replaceAll("{level}", String(level)) : languageText.paragraph);
      caption.dataset.message = level ? "heading" : "paragraph";
      caption.setAttribute("role", "presentation");
      option.value = String(level);
      option.append(caption);
      heading.append(option);
    }
    listen(heading, "change", () => {
      api.command("heading", Number(heading.value));
    });
    if (!options.tools || options.tools.includes("heading")) toolbar.appendChild(heading);
    const commandButtons = new Map();
    for (const [name, icon] of TOOLS) {
      if (options.tools && !options.tools.includes(name)) continue;
      const control = button(name, icon, () => (["link", "image", "table", "codeBlock"].includes(name) ? openDialog(name) : api.command(name)));
      control.dataset.command = name;
      commandButtons.set(name, control);
      if (GFM_TOOLS.includes(name)) control.disabled = options.dialect === "commonmark";
      if (WRAPS[name]) control.setAttribute("aria-pressed", "false");
    }
    const toolbars = node("div", "byEDtoolbars");
    toolbars.append(bar, toolbar);
    header.appendChild(toolbars);
    documentArea.append(surface, raw, preview);
    body.append(header, documentArea, status);
    element.append(body);
    syncSizeButtons();
    const controlVisibility = {
      credits: info,
      toolbarToggle: toggle,
      syntaxSelect: picker,
      previewToggle: previewButton,
      themeToggle: themeButton,
      fontSizeControls: sizes,
      paletteSelect: palettePicker,
      statusBar: status
    };
    const syncPreviewTheme = () => {
      setLocalTheme(preview, getLocalTheme(element) ?? "light", element.dataset.theme || "github");
    };

    const updateToolbar = () => {
      toolbarFrame = 0;
      if (!alive) return;
      commandButtons.get("undo")?.toggleAttribute("disabled", historyIndex === 0);
      commandButtons.get("redo")?.toggleAttribute("disabled", historyIndex === history.length);
      const controls = [...toolbar.querySelectorAll("button:not(:disabled), select")];
      const entry = controls.find((control) => control.tabIndex === 0) || controls[0];
      for (const control of toolbar.querySelectorAll("button, select")) {
        const index = control === entry ? 0 : -1;
        if (control.tabIndex !== index) control.tabIndex = index;
      }
      if (!dirty && lines.length) heading.value = String(lines[lineAt(position.focus)].meta.level || 0);
      const from = Math.min(position.anchor, position.focus),
        to = Math.max(position.anchor, position.focus);
      // Bound toolbar work while typing plain source. Explicit commands always inspect the owning block.
      const formatting = syntax === "source" && dirty && source.length > 8192 ? null : formattingAt(from);
      for (const [name, marker] of Object.entries(WRAPS)) {
        const pressed = !!formatAt(formatting, name, from, to) || !!literalWrapper(from, to, marker, formatting);
        const button = commandButtons.get(name);
        if (button && button.getAttribute("aria-pressed") !== String(pressed)) button.setAttribute("aria-pressed", String(pressed));
      }
    };
    const scheduleToolbar = () => {
      if (!toolbarFrame) toolbarFrame = requestAnimationFrame(updateToolbar);
    };

    // ===== SOURCE MAPPING =====
    const split = (text, from = 0) => {
      const result = [];
      // Retain each physical separator so edits can preserve mixed source line endings.
      const PATTERN = /\r\n|\r|\n/g;
      let cursor = 0,
        match;
      while ((match = PATTERN.exec(text))) {
        result.push({ text: text.slice(cursor, match.index), eol: match[0], from: from + cursor });
        cursor = PATTERN.lastIndex;
      }
      result.push({ text: text.slice(cursor), eol: "", from: from + cursor });
      return result;
    };
    // Find the physical line owning a source offset without scanning the entire document.
    const lineAt = (offset, records = lines) => {
      let low = 0,
        high = records.length - 1;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if (records[middle].from <= offset) low = middle;
        else high = middle - 1;
      }
      return low;
    };
    // Textareas normalize CRLF to LF. Keep their offsets separate from canonical source.
    const syncRawBreaks = () => {
      rawBreaks = [...source.matchAll(/\r\n/g)].map((match) => match.index);
    };
    // Translate textarea-normalized offsets to/from canonical source positions, accounting for CRLF pairs.
    const rawOffset = (offset, toSource = false) => {
      let low = 0,
        high = rawBreaks.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (rawBreaks[middle] - (toSource ? middle : 0) < offset) low = middle + 1;
        else high = middle;
      }
      return offset + (toSource ? low : -low);
    };
    const updateRawBreaks = (from, to, inserted) => {
      if (!rawBreaks.length && !inserted.includes("\r") && source[from - 1] !== "\r") return;
      const start = Math.max(0, from - 1),
        end = from + inserted.length;
      const changed = [...source.slice(start, end + 2).matchAll(/\r\n/g)].map((match) => start + match.index).filter((offset) => offset <= end);
      const first = start - rawOffset(start),
        last = to + 1 - rawOffset(to + 1),
        delta = inserted.length - (to - from);
      if (changed.length > 10000) rawBreaks = rawBreaks.slice(0, first).concat(changed, rawBreaks.slice(last));
      else rawBreaks.splice(first, last - first, ...changed);
      for (let i = first + changed.length; i < rawBreaks.length; i++) rawBreaks[i] += delta;
    };
    // Associate rendered text nodes with source slices so selections never depend on HTML serialization.
    const mappedText = (parent, record, from, to, className = "") => {
      // An empty inline format still needs a visible caret position between its hidden delimiters.
      if (to < from || (to === from && (className || record.from + from !== emptyCaret))) return;
      const text = document.createTextNode(record.text.slice(from, to));
      textMap.set(text, { record, from, to });
      record.points.push({ node: text, from, to });
      if (className) {
        const span = node("span", className);
        span.append(text);
        if (className === "byEDsyntax") span.setAttribute("aria-hidden", "true");
        parent.appendChild(span);
      } else parent.appendChild(text);
    };
    const firstPoint = (target, end) => {
      if (!target) return null;
      if (syntax === "no-code" && target.nodeType === Node.ELEMENT_NODE && target.matches(".byEDsyntax,.byEDescape,.byEDhardBreak,.byEDunsupportedSource,.byEDunsupported")) return null;
      if (textMap.has(target)) {
        const point = textMap.get(target);
        return point.record.from + (end ? point.to : point.from);
      }
      const children = [...target.childNodes];
      if (end) children.reverse();
      for (const child of children) {
        const found = firstPoint(child, end);
        if (found !== null) return found;
      }
      const record = lineMap.get(target);
      return record ? record.from : null;
    };
    // Translate a native DOM boundary into a source offset, including empty-line placeholder nodes.
    const offsetOf = (target, offset) => {
      if (syntax === "no-code") {
        const readOnly = (target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement)?.closest(".byEDunsupported");
        if (readOnly) {
          const record = lineMap.get(readOnly.closest(".byEDline"));
          return record.from + (offset ? record.text.length : 0);
        }
      }
      if (textMap.has(target)) {
        const item = textMap.get(target);
        return item.record.from + item.from + Math.min(offset, target.length);
      }
      if (target.nodeType === Node.ELEMENT_NODE) {
        const line = lineMap.get(target);
        if (syntax === "no-code" && line?.meta.type === "source") return line.from + (offset ? line.text.length : 0);
        // Element boundaries can sit beside hidden markers. Look for a mapped point inside this element.
        for (let i = offset; i < target.childNodes.length; i++) {
          const point = firstPoint(target.childNodes[i], false);
          if (point !== null) return point;
        }
        for (let i = offset - 1; i >= 0; i--) {
          const point = firstPoint(target.childNodes[i], true);
          if (point !== null) return point;
        }
        // Empty visible bodies still own a caret after their hidden heading/list prefix.
        const record = lineMap.get(target.closest(".byEDline"));
        if (record && record.meta.bodyFrom === record.meta.bodyTo) return record.from + record.meta.bodyFrom;
      }
      return null;
    };
    // ===== SELECTION =====
    // Read the active mode's selection as directed UTF-16 source offsets; toolbar focus retains the last range.
    const selection = () => {
      if (syntax === "source")
        return {
          anchor: rawOffset(raw.selectionDirection === "backward" ? raw.selectionEnd : raw.selectionStart, true),
          focus: rawOffset(raw.selectionDirection === "backward" ? raw.selectionStart : raw.selectionEnd, true)
        };
      const current = document.getSelection();
      if (current && surface.contains(current.anchorNode) && surface.contains(current.focusNode)) {
        // Select All includes source that has no visible caret boundary, such as headings and closing fences.
        if (
          syntax === "no-code" &&
          fullSelection &&
          current.anchorNode === fullSelection.anchorNode &&
          current.anchorOffset === fullSelection.anchorOffset &&
          current.focusNode === fullSelection.focusNode &&
          current.focusOffset === fullSelection.focusOffset
        )
          return position;
        const anchor = offsetOf(current.anchorNode, current.anchorOffset),
          focus = offsetOf(current.focusNode, current.focusOffset);
        if (anchor !== null && focus !== null) return { anchor, focus };
      }
      return position;
    };
    /** Resolve the caret's table cell, retaining its DOM owner at ambiguous source separators. @returns {{record: Object, column: number, cell: HTMLTableCellElement}|null} */
    const tableCellAt = () => {
      const record = lines[lineAt(position.focus)];
      if (!record?.meta.cells) return null;
      const focus = document.getSelection()?.focusNode,
        owner = (focus?.nodeType === Node.ELEMENT_NODE ? focus : focus?.parentElement)?.closest("td,th");
      let column = record.meta.cells.findIndex((cell) => position.focus - record.from <= cell.to);
      if (column < 0) column = record.meta.cells.length - 1;
      if (owner?.parentElement === record.view) column = owner.cellIndex;
      return { record, column, cell: record.view.cells[column] };
    };
    const activate = (record) => {
      if (selectedImage && document.activeElement === surface) {
        const { record: owner, token } = imageMap.get(selectedImage);
        if (Math.min(position.anchor, position.focus) < owner.from + token.from || Math.max(position.anchor, position.focus) > owner.from + token.to) hideContextToolbar();
      }
      if (!record?.meta.cells && selectedTable) hideContextToolbar();
      if (active === record) return;
      const previous = active?.group?.kind === "fence" ? active.group.node : null;
      const next = record?.group?.kind === "fence" ? record.group.node : null;
      if (previous !== next) {
        previous?.classList.remove("is-active");
        next?.classList.add("is-active", "byEDvisited");
        if (next) showCodeToolbar(record);
        else if (selectedCode) hideContextToolbar();
      }
      active?.view?.classList.remove("is-active");
      active = record;
      active?.view?.classList.add("is-active");
      active?.view?.classList.add("byEDvisited");
    };
    // Restore a directed source selection in either editing surface without replacing document content.
    const restore = (next = position, focus = true) => {
      fullSelection = null;
      position = {
        anchor: Math.max(0, Math.min(source.length, next.anchor)),
        focus: Math.max(0, Math.min(source.length, next.focus))
      };
      if (previewing) return;
      if (syntax === "source") {
        if (focus && document.activeElement !== raw) raw.focus({ preventScroll: true });
        raw.setSelectionRange(rawOffset(Math.min(position.anchor, position.focus)), rawOffset(Math.max(position.anchor, position.focus)), position.anchor > position.focus ? "backward" : "forward");
        return;
      }
      const point = (offset) => {
        const index = lineAt(offset);
        let record = lines[index];
        if (syntax === "no-code") {
          // Hidden delimiters project into their own block, even when it has no body rows yet.
          if (record.meta.type === "fenceOpen" && lines[index + 1]?.group === record.group) record = lines[index + 1];
          else if (record.meta.type === "fenceClose" && lines[index - 1]?.meta.type === "code") record = lines[index - 1];
          else if (record.meta.type === "tableDelimiter") record = lines[index + 1]?.group === record.group ? lines[index + 1] : lines[index - 1];
        }
        const relative = Math.max(0, Math.min(record.text.length, offset - record.from));
        const points = syntax === "no-code" ? record.points.filter((item) => !item.node.parentElement.closest(".byEDsyntax,.byEDescape,.byEDhardBreak,.byEDunsupportedSource")) : record.points;
        // Empty cells share a boundary with syntax text; their visible body must own the caret.
        const emptyCell = record.meta.cells && points.find((item) => item.from === relative && item.to === relative && item.node.parentElement.closest(".byEDcell"));
        const right = points.findIndex((item) => item.to >= relative);
        const next = points[right],
          previous = points[right - 1];
        const found = emptyCell || (next && previous && next.from - relative > relative - previous.to ? previous : next) || points.at(-1);
        return found ? [found.node, Math.max(0, Math.min(found.node.length, relative - found.from))] : [record.view, relative ? record.view.childNodes.length : 0];
      };
      if (focus && document.activeElement !== surface) surface.focus({ preventScroll: true });
      // Focusing may restore an old native range; reveal the requested line after its focus handler.
      activate(lines[lineAt(position.focus)]);
      const anchor = point(position.anchor),
        end = point(position.focus);
      document.getSelection()?.setBaseAndExtent(...anchor, ...end);
      if (lines[lineAt(position.focus)].meta.cells && !selectedImage) showTableToolbar();
      if (syntax === "no-code" && position.anchor !== position.focus && Math.min(position.anchor, position.focus) === 0 && Math.max(position.anchor, position.focus) === source.length) {
        const current = document.getSelection();
        fullSelection = {
          anchorNode: current.anchorNode,
          anchorOffset: current.anchorOffset,
          focusNode: current.focusNode,
          focusOffset: current.focusOffset
        };
      }
    };

    // ===== CONTEXT CONTROLS =====
    /** Resolve Home, End and wrapping arrow keys in a horizontal row of controls. */
    const controlIndex = (key, current, count) => {
      if (key === "Home") return 0;
      if (key === "End") return count - 1;
      const step = key === "ArrowRight" ? 1 : -1;
      return (current + step + count) % count;
    };
    const markImageSize = (row, value) => {
      row.dataset.size = value;
      for (const button of row.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", String(button.value === value));
        button.tabIndex = button.value === value ? 0 : -1;
      }
    };
    const imageSizeOptions = (onSelect, controlSignal = signal) => {
      const row = node("div", "byEDimageSizes");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", languageText.imageSize);
      row.dataset.messageLabel = "imageSize";
      for (const value of IMAGE_SIZES) {
        const suffix = ["xs", "xl"].includes(value) ? value.toUpperCase() : value[0].toUpperCase() + value.slice(1);
        const key = `imageSize${suffix}`;
        const button = node("button", "", languageText[key]);
        button.type = "button";
        button.value = value;
        button.dataset.message = key;
        listen(
          button,
          "click",
          () => {
            markImageSize(row, value);
            onSelect?.(value);
          },
          { signal: controlSignal }
        );
        row.append(button);
      }
      listen(
        row,
        "keydown",
        (event) => {
          if (!event.target.matches("button") || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const buttons = [...row.querySelectorAll("button")],
            current = buttons.indexOf(event.target);
          const index = controlIndex(event.key, current, buttons.length);
          for (const button of buttons) button.tabIndex = button === buttons[index] ? 0 : -1;
          buttons[index].focus({ preventScroll: true });
          buttons[index].scrollIntoView({ block: "nearest", inline: "nearest" });
        },
        { signal: controlSignal }
      );
      markImageSize(row, "default");
      return row;
    };
    /** Hide the contextual controls and stop observing their previous target. */
    const hideContextToolbar = () => {
      selectedImage?.classList.remove("is-selected");
      selectedImage = null;
      selectedCode = null;
      selectedTable = null;
      contextObserver?.disconnect();
      if (contextToolbar) contextToolbar.hidden = true;
    };
    /** Position the floating controls within the editor and viewport, including scroll and borders. */
    const positionContextToolbar = () => {
      const target = selectedImage || selectedCode?.group?.node || selectedTable;
      if (!target?.isConnected) return hideContextToolbar();
      let bounds = target.getBoundingClientRect();
      if (selectedTable) {
        const current = document.getSelection();
        if (current?.focusNode && selectedTable.contains(current.focusNode)) {
          const caret = document.createRange();
          caret.setStart(current.focusNode, current.focusOffset);
          caret.collapse(true);
          const rect = caret.getBoundingClientRect();
          if (rect.height) bounds = rect;
        }
      }
      const owner = element.getBoundingClientRect();
      const left = Math.max(0, owner.left),
        right = Math.min(global.innerWidth, owner.right),
        top = Math.max(0, header.getBoundingClientRect().bottom),
        bottom = Math.min(global.innerHeight, owner.bottom);
      contextToolbar.hidden = bounds.bottom <= top || bounds.top >= bottom || bounds.right <= left || bounds.left >= right;
      if (contextToolbar.hidden) return;
      contextToolbar.style.maxWidth = `${Math.max(0, right - left)}px`;
      const x = Math.max(left, Math.min(bounds.left, right - contextToolbar.offsetWidth));
      let y = Math.min(bounds.bottom, bottom) + 6;
      if (y + contextToolbar.offsetHeight > bottom) y = Math.max(top, bounds.top - contextToolbar.offsetHeight - 6);
      contextToolbar.style.left = `${x - owner.left + element.scrollLeft - element.clientLeft}px`;
      contextToolbar.style.top = `${y - owner.top + element.scrollTop - element.clientTop}px`;
    };
    /** Create the shared floating toolbar when an image, code block, or table needs it. */
    const ensureContextToolbar = () => {
      if (contextToolbar) return;
      contextToolbar = node("div", "byEDcontextToolbar");
      contextToolbar.setAttribute("role", "toolbar");
      body.append(contextToolbar);
      listen(contextToolbar, "keydown", (event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        const code = selectedCode;
        restore(position);
        hideContextToolbar();
        // Hiding a selector can expose the hovered fence and immediately fire pointerover again.
        dismissedCode = code;
      });
      listen(contextToolbar, "pointerleave", () => {
        if (selectedCode && active?.group !== selectedCode.group && !contextToolbar.contains(document.activeElement)) hideContextToolbar();
      });
      contextObserver = new ResizeObserver(positionContextToolbar);
    };
    /** Show row and column actions beside the caret's current table cell. */
    const showTableToolbar = () => {
      if (previewing || composing || syntax === "source") return;
      const current = tableCellAt();
      if (!current) return;
      const { record, cell } = current;
      const header = lineMap.get(record.group.content.firstElementChild);
      if (selectedTable !== cell) {
        hideContextToolbar();
        ensureContextToolbar();
        if (!tableOptions) {
          tableOptions = node("div", "byEDtableTools");
          for (const [name, icon] of TABLE_TOOLS) {
            const control = button(name, icon, () => command(name), tableOptions);
            control.dataset.command = name;
            control.tabIndex = name === TABLE_TOOLS[0][0] ? 0 : -1;
          }
          listen(tableOptions, "pointerdown", (event) => {
            if (event.target.closest("button")) event.preventDefault();
          });
          listen(tableOptions, "focusin", (event) => {
            if (!event.target.matches("button")) return;
            for (const control of tableOptions.querySelectorAll("button")) control.tabIndex = control === event.target ? 0 : -1;
          });
          listen(tableOptions, "keydown", (event) => {
            if (!event.target.matches("button") || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const buttons = [...tableOptions.querySelectorAll("button")],
              current = buttons.indexOf(event.target);
            const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[event.key] || (event.key === "Home" ? 1 : -1);
            let index = current;
            if (event.key === "Home") index = -1;
            if (event.key === "End") index = buttons.length;
            do index = (index + step + buttons.length) % buttons.length;
            while (buttons[index].disabled);
            buttons[index].focus({ preventScroll: true });
            buttons[index].scrollIntoView({ block: "nearest", inline: "nearest" });
          });
        }
        contextToolbar.replaceChildren(tableOptions);
        contextToolbar.setAttribute("aria-label", languageText.table);
        contextToolbar.lang = language;
        selectedTable = cell;
        contextObserver.observe(cell);
        contextObserver.observe(element);
      }
      for (const control of tableOptions.querySelectorAll("button")) {
        const name = control.dataset.command;
        if (name === "tableRowRemove") control.disabled = record === header;
        else if (name === "tableColumnRemove") control.disabled = header.meta.cells.length <= 1;
        else if (name.startsWith("tableColumn")) control.disabled = header.meta.cells.length >= 20;
        else control.disabled = record.group.count - 2 >= 100;
        if (control.disabled) control.tabIndex = -1;
      }
      if (!tableOptions.querySelector('button:enabled[tabindex="0"]')) tableOptions.querySelector("button:enabled").tabIndex = 0;
      positionContextToolbar();
    };
    /** Show size controls for an editable image without changing its source selection. @param {HTMLImageElement} image */
    const showImageToolbar = (image) => {
      if (previewing || syntax === "source" || !imageMap.has(image)) return;
      hideContextToolbar();
      ensureContextToolbar();
      imageOptions ||= imageSizeOptions((size) => command("imageSize", size));
      contextToolbar.replaceChildren(imageOptions);
      contextToolbar.setAttribute("aria-label", languageText.imageSize);
      contextToolbar.lang = language;
      selectedImage = image;
      image.classList.add("is-selected");
      markImageSize(imageOptions, imageMap.get(image).token.size || "default");
      positionContextToolbar();
      contextObserver.observe(image);
      contextObserver.observe(element);
    };
    /** Fill a code-language selector, retaining existing aliases and custom info strings. @param {HTMLSelectElement} picker @param {string} [current="plain"] */
    const fillCodeLanguages = (picker, current = "plain") => {
      picker.replaceChildren();
      const languages = ["plain", ...(global.byCODEviewer?.languages || []).filter((value) => value !== "plain")];
      if (!languages.includes(current)) languages.push(current);
      for (const value of languages) {
        const option = node("option", "", value === "plain" ? languageText.plainText : value);
        option.value = value;
        if (value === "plain") option.dataset.message = "plainText";
        picker.append(option);
      }
      picker.value = current;
    };
    /** Show a language selector for the hovered or active code block. @param {Object} record A line in a fenced group. */
    const showCodeToolbar = (record) => {
      if (previewing || composing || syntax === "source" || record?.group?.kind !== "fence") return;
      const opening = lineMap.get(record.group.content.firstElementChild);
      if (opening?.meta.type !== "fenceOpen" || opening === dismissedCode || (selectedCode === opening && !contextToolbar.hidden)) return;
      hideContextToolbar();
      ensureContextToolbar();
      if (!codePicker) {
        const field = node("label", "byEDcodeLanguage"),
          caption = node("span", "", languageText.codeLanguage);
        caption.dataset.message = "codeLanguage";
        codePicker = node("select");
        codePicker.dataset.messageLabel = "codeLanguage";
        codePicker.setAttribute("aria-label", languageText.codeLanguage);
        field.append(caption, codePicker);
        listen(codePicker, "change", () => command("codeLanguage", codePicker.value));
      }
      fillCodeLanguages(codePicker, opening.meta.language || "plain");
      contextToolbar.replaceChildren(codePicker.parentElement);
      contextToolbar.setAttribute("aria-label", languageText.codeLanguage);
      contextToolbar.lang = language;
      selectedCode = opening;
      positionContextToolbar();
      contextObserver.observe(record.group.node);
      contextObserver.observe(element);
    };

    // ===== INCREMENTAL RENDERING =====
    // Parse an unfinished format with a temporary body; map every range back to the real source.
    const editingTokens = (value, offset) => {
      if (emptyCaret === null || emptyCaret <= offset || emptyCaret >= offset + value.length) return global.byMDviewer.parseInline(value, options);
      const at = emptyCaret - offset;
      const tokens = global.byMDviewer.parseInline(value.slice(0, at) + "x" + value.slice(at), options);
      const adjust = (items) => {
        for (const token of items) {
          for (const key of ["from", "to", "bodyFrom", "bodyTo", "sizeFrom"]) if (token[key] > at) token[key]--;
          if (token.children) adjust(token.children);
        }
      };
      adjust(tokens);
      return tokens;
    };
    const renderInline = (target, record, from, to) => {
      const value = record.text.slice(from, to);
      if (value.length > 8192 || record.meta.type === "source") {
        mappedText(target, record, from, to);
        return;
      }
      const render = (parent, tokens) => {
        for (const token of tokens) {
          const start = from + token.from,
            end = from + token.to;
          if (token.type === "text") {
            mappedText(parent, record, start, end);
            continue;
          }
          if (token.type === "escape") {
            const literal = node("span", "byEDliteral");
            mappedText(literal, record, start, from + token.bodyFrom, "byEDescape");
            mappedText(literal, record, from + token.bodyFrom, end);
            record.formats.push({
              type: "escape",
              from: start,
              to: end,
              bodyFrom: from + token.bodyFrom,
              bodyTo: end
            });
            parent.append(literal);
            continue;
          }
          // Entities retain their source spelling; other modes also keep normalized code spans literal.
          if (token.type === "entity" || (syntax !== "no-code" && token.type === "code" && token.text !== value.slice(token.bodyFrom, token.bodyTo))) {
            mappedText(parent, record, start, end, "byEDliteral");
            continue;
          }
          const tag = { strongEm: "strong", link: "span", image: "span" }[token.type] || token.type;
          const wrapper = node(tag, { code: "byMDinlineCode", link: "byMDlink" }[token.type]);
          if (["strong", "strongEm", "em", "del", "code", "image"].includes(token.type) || (syntax === "no-code" && !token.auto && token.type === "link"))
            record.formats.push({
              ...token,
              from: start,
              to: end,
              bodyFrom: from + token.bodyFrom,
              bodyTo: from + token.bodyTo,
              ...(token.size ? { sizeFrom: from + token.sizeFrom } : {})
            });
          mappedText(wrapper, record, start, from + token.bodyFrom, "byEDsyntax");
          if (token.children && !token.auto) render(wrapper, token.children);
          else mappedText(wrapper, record, from + token.bodyFrom, from + token.bodyTo);
          mappedText(wrapper, record, from + token.bodyTo, end, "byEDsyntax");
          if (token.type === "strongEm") {
            const em = node("em");
            em.append(...wrapper.childNodes);
            wrapper.append(em);
          }
          if (token.type === "image") {
            const img = node("img", "byEDimage");
            let src = token.url;
            if (documentURL && !src.startsWith("#")) {
              try {
                src = new URL(src, documentURL).href;
              } catch {
                /* Keep the authored URL. */
              }
            }
            img.src = src;
            img.alt = token.text;
            img.loading = "lazy";
            img.contentEditable = "false";
            img.draggable = false;
            img.tabIndex = 0;
            if (token.title) img.title = token.title;
            if (token.size) {
              img.classList.add("byMDimage");
              img.dataset.size = token.size;
            }
            imageMap.set(img, { record, token: record.formats.at(-1) });
            wrapper.append(img);
            wrapper.classList.add("byEDimageSource");
          }
          parent.appendChild(wrapper);
        }
      };
      const started = metrics ? performance.now() : 0,
        tokens = editingTokens(value, record.from + from);
      measure("parse", started, { characters: value.length, scope: "inline" });
      render(target, tokens);
    };
    // Keep existing inline nodes attached so CSS can finish a marker's closing transition after a reparse.
    const patchLineContent = (target, content, record) => {
      const retained = new WeakMap();
      const sync = (parent, replacement) => {
        let current = parent.firstChild;
        for (const child of [...replacement.childNodes]) {
          const next = current?.nextSibling;
          if (current?.nodeType === Node.TEXT_NODE && child.nodeType === Node.TEXT_NODE) {
            current.data = child.data;
            const mapping = textMap.get(child);
            if (mapping) textMap.set(current, mapping);
            retained.set(child, current);
          } else if (
            current?.nodeType === Node.ELEMENT_NODE &&
            child.nodeType === Node.ELEMENT_NODE &&
            current.tagName === child.tagName &&
            current.className === child.className &&
            ["SPAN", "STRONG", "EM", "DEL", "CODE", "TH", "TD"].includes(child.tagName)
          ) {
            sync(current, child);
          } else if (current) current.replaceWith(child);
          else parent.append(child);
          current = next;
        }
        while (current) {
          const next = current.nextSibling;
          current.remove();
          current = next;
        }
      };
      sync(target, content);
      for (const point of record.points) point.node = retained.get(point.node) || point.node;
    };
    // Render one physical line; ambiguous source mappings deliberately retain literal Markdown.
    const renderLine = (record) => {
      const meta = record.meta,
        type = meta.type;
      let tag = "div";
      if (type === "heading") tag = `h${meta.level}`;
      if (["bullet", "ordered", "task"].includes(type)) tag = "li";
      if (type.startsWith("table")) tag = "tr";
      if (type === "quote") tag = "blockquote";
      if (["code", "fenceOpen", "fenceClose"].includes(type)) tag = "span";
      let view = record.view;
      if (!view || view.tagName.toLowerCase() !== tag) {
        const replacement = node(tag, "byEDline");
        view?.replaceWith(replacement);
        view = replacement;
        record.view = view;
      }
      const target = view;
      const preserveMotion = options.animations && syntax === "clean" && target.classList.contains("byEDvisited") && target.querySelector(".byEDsyntax");
      lineMap.set(target, record);
      if (preserveMotion) view = node(tag);
      else view.replaceChildren();
      target.dataset.type = type;
      target.classList.toggle("byCODEhighlight", type === "code");
      if (record.group?.kind === "fence") record.group.codeCache = null;
      record.points = [];
      record.formats = [];
      if (type === "tableHeader" || type === "tableRow") {
        let cursor = 0;
        for (const [index, cell] of meta.cells.entries()) {
          const td = node(type === "tableHeader" ? "th" : "td");
          if (type === "tableHeader") td.scope = "col";
          mappedText(td, record, cursor, cell.from, "byEDsyntax");
          const body = node("span", "byEDcell");
          renderInline(body, record, cell.from, cell.to);
          if (!body.childNodes.length) {
            const empty = document.createTextNode("");
            body.appendChild(empty);
            textMap.set(empty, { record, from: cell.from, to: cell.from });
            record.points.push({ node: empty, from: cell.from, to: cell.from });
          }
          td.appendChild(body);
          cursor = cell.to;
          if (index === meta.cells.length - 1) mappedText(td, record, cursor, record.text.length, "byEDsyntax");
          if (!td.childNodes.length) td.appendChild(document.createElement("br"));
          view.append(td);
        }
      } else if (type === "tableDelimiter") {
        const td = node("td");
        td.colSpan = meta.state.table;
        mappedText(td, record, 0, record.text.length, "byEDsyntax");
        view.append(td);
      } else if (type === "rule") {
        mappedText(view, record, 0, record.text.length, "byEDsyntax");
        const hr = node("hr");
        hr.contentEditable = "false";
        view.append(hr);
      } else if (type === "source" && syntax === "no-code") {
        // Unsupported structures remain readable without exposing source or pretending their DOM is editable.
        mappedText(view, record, 0, record.text.length, "byEDunsupportedSource");
        const readOnly = node("div", "byEDunsupported");
        readOnly.contentEditable = "false";
        readOnly.title = languageText.readOnlyBlock;
        view.append(readOnly);
        global.byMDviewer(readOnly, record.text, {
          baseURL: documentURL,
          dialect: options.dialect,
          showCodeLanguage: options.showCodeLanguage,
          sourceType: "text",
          toolbar: false,
          statusBar: false,
          animations: false,
          codeHighlighting: false
        });
        // The editor owns the palette; this fragment inherits it instead of starting a nested theme.
        readOnly.classList.remove("byMDdocument");
      } else if (["code", "source", "fenceOpen", "fenceClose"].includes(type)) {
        mappedText(view, record, 0, record.text.length, type.startsWith("fence") ? "byEDsyntax" : "");
      } else {
        mappedText(view, record, 0, meta.bodyFrom, "byEDsyntax");
        if (type === "task") {
          const box = node("input", "byEDtask");
          box.type = "checkbox";
          box.checked = meta.checked;
          box.contentEditable = "false";
          box.setAttribute(
            "aria-label",
            languageText.completeTask.replaceAll("{task}", () => record.text.slice(meta.bodyFrom) || languageText.task)
          );
          view.append(box);
        }
        // An odd run of trailing backslashes leaves one unpaired hard-break marker to map separately from the visible text.
        const hardBreak = record.text.slice(meta.bodyFrom, meta.bodyTo).match(/\\+$/);
        const bodyTo = hardBreak?.[0].length % 2 ? meta.bodyTo - 1 : meta.bodyTo;
        renderInline(view, record, meta.bodyFrom, bodyTo);
        mappedText(view, record, bodyTo, meta.bodyTo, "byEDhardBreak");
        mappedText(view, record, meta.bodyTo, record.text.length, "byEDsyntax");
      }
      // Empty fences expose this caret in No-code without adding a line to the Markdown.
      if (!record.points.length || (syntax === "no-code" && type.startsWith("fence")) || (meta.bodyFrom === meta.bodyTo && !meta.cells && record.points.every((item) => item.node.parentElement.closest(".byEDsyntax")))) {
        const offset = type === "fenceOpen" ? record.text.length : meta.bodyFrom || 0;
        const empty = document.createTextNode("");
        textMap.set(empty, { record, from: offset, to: offset });
        record.points.push({ node: empty, from: offset, to: offset });
        view.append(empty, document.createElement("br"));
      }
      if (preserveMotion) patchLineContent(target, view, record);
      if (active === record) target.classList.add("is-active");
    };
    // Carry the previous line's parser state forward and inspect the next line only for table headers.
    const classify = (record, previous, next) => {
      const started = metrics ? performance.now() : 0;
      record.meta = global.byMDviewer.scanLine(record.text, previous?.meta.state, next?.text || "", options);
      if (emptyCaret > record.from && emptyCaret < record.from + record.text.length && ["rule", "fenceOpen"].includes(record.meta.type)) {
        // In the editor, an empty inline pair accepts typing before it acquires a Markdown body.
        record.meta = global.byMDviewer.scanLine("x", previous?.meta.state, "", options);
        record.meta.bodyTo = record.text.length;
      }
      measure("parse", started, { characters: record.text.length, scope: "line" });
    };
    // Reuse structural groups and editable children so unrelated edits retain DOM identity and selection.
    const reconcile = () => {
      const nextGroups = [],
        used = new Set();
      let current = null;
      for (const record of lines) {
        const kind = groupKind(record.meta.type);
        const join = current && current.kind === kind && (kind !== "single" || current.count < 32) && !(kind === "table" && record.meta.type === "tableHeader") && !(kind === "fence" && record.meta.type === "fenceOpen");
        if (!join) {
          const old = record.group;
          current = old && old.kind === kind && !used.has(old) ? old : { kind, node: null, content: null };
          if (!current.node) {
            const tag = { bullet: "ul", ordered: "ol", fence: "pre" }[kind] ?? "div";
            current.node = node(tag, `byEDgroup byEDgroup-${kind}`);
            if (kind === "table") {
              const table = node("table", "byMDtable");
              current.content = node("tbody");
              table.append(current.content);
              current.node.append(table);
            } else if (kind === "fence") {
              current.content = node("code");
              current.node.spellcheck = false;
              current.node.append(current.content);
            } else current.content = current.node;
          }
          if (kind === "ordered") current.node.start = record.meta.number;
          current.count = 0;
          current.cursor = current.content.firstChild;
          nextGroups.push(current);
          used.add(current);
        }
        current.count++;
        if (record.view !== current.cursor) current.content.insertBefore(record.view, current.cursor);
        current.cursor = record.view.nextSibling;
        record.group = current;
      }
      // Move existing groups only when structure changed. Their editable children retain identity.
      let cursor = surface.firstChild;
      for (const group of nextGroups) {
        if (group.node !== cursor) surface.insertBefore(group.node, cursor);
        cursor = group.node.nextSibling;
      }
      for (const old of groups) if (!used.has(old)) old.node.remove();
      for (const group of nextGroups) {
        delete group.cursor;
        group.node.classList.toggle("is-active", group.kind === "fence" && active?.group === group);
        if (group.kind === "fence" && active?.group === group) group.node.classList.add("byEDvisited");
      }
      groups = nextGroups;
    };

    // Rebuild the derived line/group index from canonical source after initialization or source replacement.
    const build = () => {
      dismissedCode = null;
      renderedNoCode = syntax === "no-code";
      textMap = new WeakMap();
      lineMap = new WeakMap();
      active = null;
      lines = split(source);
      surface.replaceChildren();
      groups = [];
      for (let i = 0; i < lines.length; i++) {
        classify(lines[i], lines[i - 1], lines[i + 1]);
        renderLine(lines[i]);
      }
      reconcile();
      dirty = false;
      surface.dataset.empty = String(!source);
      queueCode();
    };
    // Replace affected lines, shift later offsets, and reclassify only until fence/table context converges.
    const patch = (from, to, inserted) => {
      const started = metrics ? performance.now() : 0;
      const first = lineAt(from),
        last = lineAt(to),
        original = lines[first];
      const combined = original.text.slice(0, from - original.from) + inserted + lines[last].text.slice(to - lines[last].from) + lines[last].eol;
      const replacement = split(combined, original.from);
      // Splitting a terminated fragment adds an empty tail that belongs to the following untouched line.
      if (lines[last].eol) replacement.pop();
      const deleted = lines.slice(first, last + 1);
      if (replacement.length > 10000) lines = lines.slice(0, first).concat(replacement, lines.slice(last + 1));
      else lines.splice(first, last - first + 1, ...replacement);
      for (let i = 0; i < Math.min(deleted.length, replacement.length); i++) {
        replacement[i].view = deleted[i].view;
        replacement[i].group = deleted[i].group;
        replacement[i].meta = deleted[i].meta;
        if (active === deleted[i]) active = replacement[i];
      }
      for (const record of deleted.slice(replacement.length)) record.view.remove();
      const delta = inserted.length - (to - from);
      for (let i = first + replacement.length; i < lines.length; i++) lines[i].from += delta;
      let structural = deleted.length !== replacement.length;
      for (let i = Math.max(0, first - 1); i < lines.length; i++) {
        const record = lines[i],
          old = record.meta,
          previousKey = stateKey(old?.state);
        classify(record, lines[i - 1], lines[i + 1]);
        const changed = i >= first && i < first + replacement.length;
        if (changed || JSON.stringify(old) !== JSON.stringify(record.meta)) {
          structural ||= old?.type !== record.meta.type;
          renderLine(record);
        }
        // Reclassification can stop once fence/table context converges beyond the edited lines.
        if (i >= first + replacement.length && previousKey === stateKey(record.meta.state)) break;
      }
      if (structural || replacement.some((record) => !record.view.parentNode)) reconcile();
      measure("patch", started, { lines: replacement.length });
    };

    // ===== CODE HIGHLIGHTING =====
    const paintCodeLine = (record, parts) => {
      if (!record?.text.length) return false;
      const children = [...record.view.childNodes];
      if (
        children.length === parts.length &&
        parts.every((part, index) => {
          const child = children[index],
            className = part.type === "plain" ? "" : `byCODEtoken byCODE${part.type}`;
          return (child.nodeType === Node.TEXT_NODE ? "" : child.className) === className && child.textContent === record.text.slice(part.from, part.to);
        })
      )
        return false;
      record.points = [];
      record.view.replaceChildren();
      for (const part of parts) mappedText(record.view, record, part.from, part.to, part.type === "plain" ? "" : `byCODEtoken byCODE${part.type}`);
      return true;
    };
    // Consume CODE tokens in short frames and restore selection only if coloring moved its DOM boundary.
    const colorCode = () => {
      codeFrame = 0;
      if (!alive || composing || dirty || previewing || syntax === "source") return;
      const started = performance.now();
      const saved = element.contains(document.activeElement) && surface.contains(document.getSelection()?.focusNode) ? selection() : null;
      let changed = false;
      try {
        // Budget lexical work per frame; one unusually long token can still exceed this slice.
        while ((codeJob || codeQueue.length) && performance.now() - started < 4) {
          if (!codeJob) {
            const group = codeQueue.shift();
            const records = [...group.content.children].map((view) => lineMap.get(view)).filter((record) => record?.meta.type === "code");
            const language = lineMap.get(group.content.firstElementChild)?.meta.language || "plain";
            const text = records.map((record) => record.text).join("\n");
            if (!records.length || (group.codeCache?.text === text && group.codeCache.language === language)) continue;
            codeJob = {
              group,
              records,
              text,
              language,
              iterator: global.byCODEviewer.tokenize(text, language),
              row: 0,
              column: 0,
              parts: [],
              token: null,
              offset: 0
            };
          }
          const job = codeJob;
          if (!job.token) {
            const step = job.iterator.next();
            if (step.done) {
              changed = paintCodeLine(job.records[job.row], job.parts) || changed;
              job.group.codeCache = { text: job.text, language: job.language };
              codeJob = null;
              continue;
            }
            job.token = step.value;
            job.offset = 0;
          }
          const newline = job.token.text.indexOf("\n", job.offset),
            end = newline < 0 ? job.token.text.length : newline;
          const length = end - job.offset;
          if (length) job.parts.push({ type: job.token.type, from: job.column, to: job.column + length });
          job.column += length;
          job.offset = end + (newline < 0 ? 0 : 1);
          if (newline >= 0) {
            changed = paintCodeLine(job.records[job.row++], job.parts) || changed;
            job.column = 0;
            job.parts = [];
          }
          if (job.offset >= job.token.text.length) job.token = null;
        }
      } catch {
        // Highlighting limits or companion failures must not interrupt editable source.
        if (codeJob) {
          codeJob.group.codeCache = { text: codeJob.text, language: codeJob.language };
          codeJob = null;
        }
      }
      if (changed && saved) {
        const current = selection();
        if (current.anchor !== saved.anchor || current.focus !== saved.focus) restore(saved, false);
      }
      measure("highlight", started);
      if (codeJob || codeQueue.length) codeFrame = requestAnimationFrame(colorCode);
    };
    // Cancel obsolete timers, frames, and the current iterator before another highlight pass takes ownership.
    const cancelCode = () => {
      clearTimeout(codeTimer);
      cancelAnimationFrame(codeFrame);
      codeTimer = codeFrame = 0;
      codeJob?.iterator.return?.();
      codeJob = null;
      codeQueue = [];
    };
    // Debounce code coloring independently of text input and skip it while IME owns the active DOM.
    const queueCode = () => {
      cancelCode();
      if (!options.codeHighlighting || typeof global.byCODEviewer?.tokenize !== "function") return;
      codeTimer = setTimeout(() => {
        codeTimer = 0;
        if (!alive || composing || dirty || previewing || syntax === "source") return;
        codeQueue = groups.filter((group) => group.kind === "fence");
        if (codeQueue.length) codeFrame = requestAnimationFrame(colorCode);
      }, 80);
    };

    // ===== TRANSACTIONS AND HISTORY =====
    // Accept an unchanged native text node after input while updating its source offsets and history data.
    const acceptNativeText = (edit) => {
      const { record, point, from, to, inserted } = edit,
        delta = inserted.length - (to - from),
        local = from - record.from,
        pointEnd = point.to;
      record.text = record.text.slice(0, local) + inserted + record.text.slice(to - record.from);
      for (const item of record.points) {
        if (item.node === point.node) item.to += delta;
        else if (item.from >= pointEnd) {
          item.from += delta;
          item.to += delta;
        }
        textMap.set(item.node, { record, from: item.from, to: item.to });
      }
      // Boundaries after the edited text node move together, including an image's size comment.
      for (const token of record.formats) for (const key of ["from", "to", "bodyFrom", "bodyTo", "sizeFrom"]) if (token[key] >= pointEnd) token[key] += delta;
      const index = lineAt(from);
      for (let i = index + 1; i < lines.length; i++) lines[i].from += delta;
      record.meta = edit.meta;
      if (record.meta.type === "task")
        record.view.querySelector(".byEDtask").setAttribute(
          "aria-label",
          languageText.completeTask.replaceAll("{task}", () => record.text.slice(record.meta.bodyFrom) || languageText.task)
        );
    };
    // All committed edits pass here so source, ranges, undo history, and callbacks stay in agreement.
    // Commit one source edit, update derived views and undo state, then notify the application synchronously.
    const change = (from, to, inserted, next, type = "command", remember = true, native = null) => {
      if (!alive || previewing) return false;
      hideContextToolbar();
      dismissedCode = null;
      if (remember && syntax !== "source" && from === to && inserted && !/^[#\s]/.test(inserted)) {
        const record = lines[lineAt(from)];
        // Add the heading separator in the source transaction so typing, paste, and IME agree.
        if (record.meta.type === "heading" && from === record.from + record.text.length && /^ {0,3}#{1,6}$/.test(record.text)) {
          inserted = ` ${inserted}`;
          if (next) next = { anchor: next.anchor + 1, focus: next.focus + 1 };
        }
      }
      // Text edits stay inside visible structure; explicit commands and undo can change that structure.
      if (syntax === "no-code" && remember && (type.startsWith("insert") || type.startsWith("delete") || ["paste", "cut", "composition", "native"].includes(type)) && !(from === 0 && to === source.length && from < to)) {
        const first = lineAt(from),
          last = lineAt(to),
          record = lines[first];
        if (record.meta.cells && (first !== last || !record.meta.cells.some((cell) => from >= record.from + cell.from && to <= record.from + cell.to))) {
          // A native text node can include newly typed spaces that the Markdown parser trims.
          const startPoint = first === last ? record.points.find((point) => from >= record.from + point.from && from <= record.from + point.to && point.node.parentElement.closest(".byEDcell")) : null;
          const cell = startPoint?.node.parentElement.closest(".byEDcell");
          if (!cell || !record.points.some((point) => to >= record.from + point.from && to <= record.from + point.to && cell.contains(point.node))) {
            announce("oneTableCell");
            return false;
          }
        }
        for (let index = first; index <= last; index++) {
          if (lines[index].meta.type === "source") {
            announce("readOnlyBlock");
            return false;
          }
          if (first !== last && lines[index].group.kind === "table") {
            announce("oneTableCell");
            return false;
          }
          if (!["fenceOpen", "fenceClose"].includes(lines[index].meta.type)) continue;
          const opening = record.meta.type === "fenceOpen" ? record : lines[first - 1];
          const closing = record.meta.type === "fenceClose" ? record : lines[first + 1];
          if (from === to && inserted && opening?.meta.type === "fenceOpen" && closing?.meta.type === "fenceClose" && opening.group === closing.group) {
            // Materialize an empty code line only when it is edited; untouched Markdown stays exact.
            from = to = closing.from;
            next = { anchor: from + inserted.length, focus: from + inserted.length };
            inserted += opening.eol || eol;
            break;
          }
          if (from === to && inserted && record.meta.type === "fenceOpen" && record.group.count === 1) {
            from = to = record.from + record.text.length;
            inserted = eol + inserted;
            next = { anchor: from + inserted.length, focus: from + inserted.length };
            break;
          }
          announce("hiddenFences");
          return false;
        }
      }
      if (syntax === "no-code" && !inserted && (type.startsWith("delete") || type === "cut")) {
        // Deleting all visible text in a format must not leave orphaned hidden delimiters.
        const record = lines[lineAt(from)];
        let token;
        while ((token = record.formats.find((item) => record.from + item.bodyFrom === from && record.from + item.bodyTo === to))) {
          from = record.from + token.from;
          to = record.from + token.to;
        }
      }
      if (source.length - (to - from) + inserted.length > 2000000) {
        announce("documentLimit");
        return false;
      }
      const started = metrics ? performance.now() : 0;
      const before = native?.before || { ...selection() },
        removed = source.slice(from, to);
      if (removed === inserted) {
        if (next) restore(next);
        return true;
      }
      const rawFrom = syntax === "source" ? rawOffset(from) : 0,
        rawTo = syntax === "source" ? rawOffset(to) : 0;
      sourceRequest?.abort();
      source = source.slice(0, from) + inserted + source.slice(to);
      const previousEmptyLine = emptyCaret !== null && syntax !== "source" && !(from <= emptyCaret && emptyCaret <= to) ? lines[lineAt(emptyCaret)] : null;
      if (emptyCaret !== null) {
        if (to < emptyCaret) emptyCaret += inserted.length - (to - from);
        else if (from <= emptyCaret) emptyCaret = null;
      }
      // Retain the editing position inside freshly inserted delimiters, even when the line looks like a rule or fence.
      if (next && next.anchor === next.focus && (WRAPS[type] || type === "history")) {
        const at = next.focus;
        emptyCaret = at > 0 && "*_~`".includes(source[at]) && source[at - 1] === source[at] ? at : null;
      }
      updateRawBreaks(from, to, inserted);
      if (surface.dataset.empty !== String(!source)) surface.dataset.empty = String(!source);
      const after = next || { anchor: from + inserted.length, focus: from + inserted.length };
      if (syntax === "source") {
        raw.setRangeText(inserted, rawFrom, rawTo, "end");
        dirty = true;
      } else if (native?.stable) acceptNativeText(native);
      else patch(from, to, inserted);
      if (previousEmptyLine && lines[lineAt(previousEmptyLine.from)] === previousEmptyLine && !(emptyCaret > previousEmptyLine.from && emptyCaret < previousEmptyLine.from + previousEmptyLine.text.length)) {
        // Leaving another unfinished row can restore its normal rule or fence classification.
        patch(previousEmptyLine.from, previousEmptyLine.from, "");
      }
      if (remember) {
        // A new edit forks history at the current undo position, making the previous redo branch unreachable.
        const discarded = history.splice(historyIndex);
        for (const entry of discarded) historyBytes -= entry.removed.length + entry.inserted.length;
        const prior = history.at(-1),
          time = performance.now();
        // Coalesce only adjacent typing within the short time window; structural edits remain separate undo steps.
        if (type === "insertText" && !removed && !/[\r\n]/.test(inserted) && prior?.type === type && prior.from + prior.inserted.length === from && time - prior.time < 750) {
          prior.inserted += inserted;
          prior.after = after;
          prior.time = time;
        } else history.push({ from, removed, inserted, before, after, type, time });
        historyBytes += removed.length + inserted.length;
        // Bound retained source text; with history enabled, one large edit still remains an atomic undo step.
        while (history.length > options.historyLimit || (historyBytes > 2000000 && history.length > 1)) {
          const entry = history.shift();
          historyBytes -= entry.removed.length + entry.inserted.length;
        }
        historyIndex = history.length;
      }
      if (native?.stable) position = after;
      else restore(after);
      queueCode();
      scheduleToolbar();
      measure("edit", (native?.started ?? started) - (native?.inputCost || 0), {
        characters: inserted.length
      });
      options.onChange?.(source);
      return true;
    };
    // Replay the recorded source delta and directed selection without recording a second history entry.
    const undo = (redo = false) => {
      if ((redo && historyIndex >= history.length) || (!redo && historyIndex === 0)) return;
      const entry = history[redo ? historyIndex++ : --historyIndex];
      change(entry.from, entry.from + (redo ? entry.removed.length : entry.inserted.length), redo ? entry.inserted : entry.removed, redo ? entry.after : entry.before, "history", false);
    };
    // Commit only the browser-owned composition delta before normal rendering and history resume.
    const finishComposition = (event) => {
      if (!composing) return;
      const session = composing;
      composing = null;
      const first = Math.min(session.before.anchor, session.before.focus),
        last = Math.max(session.before.anchor, session.before.focus);
      if (session.useSelection) {
        // Empty fence placeholders and selections across rows have no single DOM text value to diff.
        const inserted = event?.data ?? session.data;
        if (!inserted || !change(first, last, inserted, null, "composition", true, { before: session.before })) {
          const lastRow = lineAt(last);
          for (let i = lineAt(first); i <= lastRow; i++) renderLine(lines[i]);
          reconcile();
          restore(session.before);
          queueCode();
        }
        return;
      }
      const next = syntax === "source" ? raw.value : session.record.view.textContent;
      const before = session.value;
      if (next === before) {
        if (syntax !== "source") renderLine(session.record);
        restore(session.before);
        queueCode();
        return;
      }
      let from = 0,
        oldEnd = before.length,
        newEnd = next.length;
      // Repeated text on either side of the selection must not move the commit or its caret.
      const startLimit = syntax === "source" ? rawOffset(first) : first - session.from;
      const endLimit = syntax === "source" ? rawOffset(last) : last - session.from;
      while (from < startLimit && from < newEnd && before[from] === next[from]) from++;
      while (oldEnd > endLimit && newEnd > from && before[oldEnd - 1] === next[newEnd - 1]) {
        oldEnd--;
        newEnd--;
      }
      const inserted = next.slice(from, newEnd),
        start = syntax === "source" ? rawOffset(from, true) : session.from + from;
      const end = syntax === "source" ? rawOffset(oldEnd, true) : session.from + oldEnd;
      // Native composition owns its DOM until commit; restore the canonical textarea before patching it.
      if (syntax === "source") raw.value = source;
      if (!change(start, end, inserted, { anchor: start + inserted.length, focus: start + inserted.length }, "composition", true, { before: session.before })) {
        if (syntax !== "source") renderLine(session.record);
        restore(session.before);
      }
      queueCode();
    };
    // Reconcile native input through the source transaction; HTML is never converted back into Markdown.
    const acceptNativeInput = () => {
      if (composing || !alive) return;
      if (nativeEdit) {
        const edit = nativeEdit;
        nativeEdit = null;
        edit.started = metrics ? performance.now() : 0;
        const local = edit.from - edit.record.from;
        const expected = edit.record.text.slice(0, local) + edit.inserted + edit.record.text.slice(edit.to - edit.record.from);
        const index = lineAt(edit.from),
          started = metrics ? performance.now() : 0;
        const meta = global.byMDviewer.scanLine(expected, lines[index - 1]?.meta.state, lines[index + 1]?.text || "", options);
        measure("parse", started, { characters: expected.length, scope: "line" });
        edit.meta = meta;
        edit.stable = edit.point.node.isConnected && edit.record.view.textContent === expected && meta.type === edit.record.meta.type && meta.bodyFrom === edit.record.meta.bodyFrom;
        const offset = edit.from + edit.inserted.length;
        if (!change(edit.from, edit.to, edit.inserted, { anchor: offset, focus: offset }, edit.type, true, edit)) {
          renderLine(edit.record);
          restore(edit.before);
        }
        return;
      }
      const focus = document.getSelection()?.focusNode;
      const record = lineMap.get((focus?.nodeType === Node.ELEMENT_NODE ? focus : focus?.parentElement)?.closest(".byEDline"));
      // A read-only fragment contains both the hidden Markdown and its rendered text.
      if (syntax === "no-code" && record?.meta.type === "source") return;
      const before = syntax === "source" ? source.replace(/\r\n?/g, "\n") : record?.text;
      const value = syntax === "source" ? raw.value : record?.view.textContent;
      if (value === undefined || value === before) return;
      let from = 0,
        end = before.length,
        nextEnd = value.length;
      while (from < end && from < nextEnd && before[from] === value[from]) from++;
      while (end > from && nextEnd > from && before[end - 1] === value[nextEnd - 1]) {
        end--;
        nextEnd--;
      }
      if (syntax === "source") raw.value = source;
      const start = syntax === "source" ? rawOffset(from, true) : record.from + from,
        stop = syntax === "source" ? rawOffset(end, true) : record.from + end;
      const inserted = value.slice(from, nextEnd),
        caret = start + inserted.length;
      if (!change(start, stop, inserted, { anchor: caret, focus: caret }, "native")) {
        if (syntax === "source") raw.value = source;
        else renderLine(record);
      }
    };

    // ===== FORMATTING =====
    // Source mode has no live visual index after typing. Scan block context only for an explicit formatting command.
    const commandLines = (from, to) => {
      if (!dirty) return lines.slice(lineAt(from), lineAt(to) + 1);
      if (!rich) return [];
      const records = split(source);
      const last = lineAt(to, records);
      for (let i = 0; i <= last; i++) classify(records[i], records[i - 1], records[i + 1]);
      return records.slice(lineAt(from, records), last + 1);
    };
    const formattingAt = (offset, record) => {
      if (syntax !== "source" && !dirty) return lines[lineAt(offset)];
      if (!rich) return null;
      record ||= commandLines(offset, offset)[0];
      const { text, meta } = record;
      const body = meta.cells?.find((cell) => record.from + cell.from <= offset && offset <= record.from + cell.to);
      const start = body?.from ?? meta.bodyFrom,
        end = body?.to ?? meta.bodyTo;
      const formats = [];
      const collect = (tokens) => {
        for (const token of tokens) {
          formats.push(token);
          if (token.children) collect(token.children);
        }
      };
      if (end - start <= 8192 && !["code", "fenceOpen", "fenceClose", "source", "tableDelimiter", "rule"].includes(meta.type)) {
        collect(editingTokens(text.slice(start, end), record.from + start));
      }
      return { from: record.from + start, formats };
    };
    const formatAt = (formatting, name, from, to) => {
      const type = FORMAT_TYPES[name];
      return formatting?.formats.findLast((token) => {
        if (token.type !== type && !(token.type === "strongEm" && (name === "bold" || name === "italic"))) return false;
        const base = formatting.from;
        return (base + token.bodyFrom <= from && to <= base + token.bodyTo) || (base + token.from === from && base + token.to === to);
      });
    };
    const literalWrapper = (from, to, marker, formatting) => {
      const size = marker.length;
      // A manually entered empty pair, or an unparsed selection, can still be toggled from its centre or its whole source range.
      for (const [start, end] of [
        [from - size, to + size],
        [from, to]
      ]) {
        if (start < 0 || end > source.length || end - start < 2 * size || source.slice(start, start + size) !== marker || source.slice(end - size, end) !== marker) continue;
        if (source[start - 1] === marker[0] || source[end] === marker[0] || source.slice(0, start).match(/\\+$/)?.[0].length % 2) continue;
        // A different parsed wrapper or literal code span owns its delimiters.
        if (
          formatting?.formats.some((item) => {
            const a = formatting.from + item.from,
              b = formatting.from + item.to;
            return (item.type === "code" && a <= start && end <= b) || (item.bodyFrom !== undefined && ((a === start && b < end) || (b === end && a > start)));
          })
        )
          continue;
        if (marker === "*" && end - start > 2 && (source[start + 1] === "*" || source[end - 2] === "*")) continue;
        return { start, end };
      }
    };
    /** Include cell padding while finding only parser-recognized separators. @param {string} text Source row. @param {Object[]} cells Parsed cells. @returns {Object[]} Raw cell ranges excluding pipes. */
    const tableCellBounds = (text, cells) =>
      cells.map((cell, index) => {
        const previous = cells[index - 1],
          next = cells[index + 1];
        const from = previous ? previous.to + text.slice(previous.to, cell.from).indexOf("|") + 1 : text.slice(0, cell.from).indexOf("|") + 1;
        const pipe = text.slice(cell.to, next?.from).indexOf("|");
        return { from, to: pipe < 0 ? text.length : cell.to + pipe };
      });
    /** Edit the current cell's table as one source/history transaction. @param {string} name Row or column action. @returns {boolean} Whether the edit was accepted. */
    const editTable = (name) => {
      if (syntax === "source") return false;
      const current = tableCellAt();
      if (!current) return false;
      const { record } = current;
      const rows = [...record.group.content.children].map((view) => {
        const line = lineMap.get(view);
        return {
          text: line.text,
          eol: line.eol,
          cells: line.meta.cells || global.byMDviewer.scanLine(line.text, {}, "| --- |").cells
        };
      });
      if (rows.some((row) => !row.cells)) return false;
      const header = lineMap.get(record.group.content.firstElementChild),
        last = lineMap.get(record.group.content.lastElementChild),
        columns = header.meta.cells.length,
        rowIndex = [...record.group.content.children].indexOf(record.view);
      const column = Math.min(columns - 1, current.column);
      const focusedCommand = tableOptions?.contains(document.activeElement) ? document.activeElement.dataset.command : null;
      let targetRow = rowIndex,
        targetColumn = column;
      if (name.startsWith("tableRow")) {
        if (name === "tableRowRemove") {
          if (rowIndex === 0) return false;
          rows.splice(rowIndex, 1);
          targetRow = rowIndex < rows.length ? rowIndex : rowIndex - 1;
          if (targetRow === 1) targetRow = 0;
        } else {
          if (rows.length - 2 >= 100) return false;
          targetRow = rowIndex === 0 ? 2 : rowIndex + (name === "tableRowBelow" ? 1 : 0);
          const text = `| ${Array(columns).fill(" ").join(" | ")} |`;
          rows.splice(targetRow, 0, {
            text,
            eol: record.eol || rows[Math.max(0, targetRow - 1)].eol || eol
          });
        }
      } else {
        const removing = name === "tableColumnRemove";
        if (removing ? columns <= 1 : columns >= 20) return false;
        const index = column + (name === "tableColumnRight" ? 1 : 0);
        targetColumn = removing ? Math.min(column, columns - 2) : index;
        for (const [rowNumber, row] of rows.entries()) {
          const cells = row.cells,
            bounds = tableCellBounds(row.text, cells);
          if (removing) {
            if (index >= cells.length) continue;
            if (cells.length === 1) {
              row.text = "| |";
              continue;
            }
            const start = index < cells.length - 1 ? bounds[index].from : bounds[index - 1].to,
              end = index < cells.length - 1 ? bounds[index + 1].from : bounds[index].to;
            const outerPipes = row.text.slice(0, cells[0].from).includes("|") || row.text.slice(cells.at(-1).to).includes("|");
            row.text = row.text.slice(0, start) + row.text.slice(end);
            // A one-column table still needs a pipe when its original rows omitted outer borders.
            if (cells.length === 2 && !outerPipes) row.text = `|${row.text}|`;
          } else {
            let content = "";
            if (rowNumber === 0) content = languageText.column.replaceAll("{number}", String(index + 1));
            if (rowNumber === 1) content = "---";
            const offset = index < cells.length ? bounds[index].from : bounds.at(-1).to;
            // Pad short imported rows up to the insertion column without rewriting their existing cells.
            const inserted = index < cells.length ? ` ${content} |` : `${"|  ".repeat(index - cells.length)}| ${content} `;
            row.text = row.text.slice(0, offset) + inserted + row.text.slice(offset);
            // An empty final cell needs an outer pipe so the parser does not treat its separator as the border.
            if (index >= cells.length && !content && !row.text.slice(offset + inserted.length).includes("|")) row.text += "|";
          }
        }
      }
      // Keep structural edits within the visual parser's existing per-line source-mapping limit.
      if (rows.some((row) => row.text.length > 8192)) return false;
      const output = rows.map((row, index) => row.text + (index < rows.length - 1 ? row.eol || eol : "")).join("");
      const target = rows[targetRow],
        cells = global.byMDviewer.scanLine(target.text, { table: columns }).cells;
      const offset = header.from + rows.slice(0, targetRow).reduce((length, row) => length + row.text.length + (row.eol || eol).length, 0) + cells[Math.min(targetColumn, cells.length - 1)].from;
      const changed = change(header.from, last.from + last.text.length, output, { anchor: offset, focus: offset }, name);
      if (changed) {
        showTableToolbar();
        if (focusedCommand) (tableOptions.querySelector(`[data-command="${focusedCommand}"]:enabled`) || tableOptions.querySelector("button:enabled")).focus({ preventScroll: true });
      }
      return changed;
    };
    const command = (name, value) => {
      if (!alive || previewing) return false;
      if (options.dialect === "commonmark" && (GFM_TOOLS.includes(name) || name === "insertTable" || TABLE_TOOLS.some(([action]) => action === name))) return false;
      finishComposition();
      position = selection();
      const from = Math.min(position.anchor, position.focus),
        to = Math.max(position.anchor, position.focus);
      if (name === "undo" || name === "redo") {
        undo(name === "redo");
        return true;
      }
      if (TABLE_TOOLS.some(([action]) => action === name)) return editTable(name);
      if (name === "codeLanguage") {
        if (syntax === "source" || typeof value !== "string" || !/^[\w+#.-]*$/.test(value)) return false;
        const record = selectedCode || lines[lineAt(from)];
        const opening = record?.group?.kind === "fence" ? lineMap.get(record.group.content.firstElementChild) : null;
        if (opening?.meta.type !== "fenceOpen") return false;
        // Change only the info string's language token, preserving the fence, spacing, and code body.
        const prefix = opening.text.match(/^ {0,3}(?:`{3,}|~{3,})[ \t]*/)[0];
        const start = opening.from + prefix.length,
          end = start + opening.text.slice(prefix.length).match(/^\S*/)[0].length,
          nextLanguage = value || "plain",
          delta = nextLanguage.length - (end - start),
          keepToolbar = Boolean(selectedCode);
        /** Map a source offset past the replaced language token without changing selection direction. @param {number} offset @returns {number} */
        const adjust = (offset) => {
          if (offset <= start) return offset;
          if (offset >= end) return offset + delta;
          return start + nextLanguage.length;
        };
        const changed = change(start, end, nextLanguage, { anchor: adjust(position.anchor), focus: adjust(position.focus) }, name);
        if (changed && keepToolbar) {
          showCodeToolbar(lines[lineAt(opening.from)]);
          codePicker.focus({ preventScroll: true });
        }
        return changed;
      }
      if (name === "imageSize") {
        if (!IMAGE_SIZES.includes(value)) return false;
        const selected = selectedImage && imageMap.get(selectedImage);
        const record = selected?.record || formattingAt(from);
        const token = selected?.token || record?.formats.find((item) => item.type === "image" && record.from + item.from <= from && record.from + item.to >= to);
        if (!token) return false;
        const start = record.from + (token.sizeFrom ?? token.to),
          end = record.from + token.to,
          metadata = value === "default" ? "" : `<!-- bymd:size=${value} -->`,
          imageFrom = record.from + token.from,
          keepToolbar = Boolean(selectedImage);
        const changed = change(start, end, metadata, { anchor: imageFrom, focus: start + metadata.length }, name);
        if (changed && keepToolbar) {
          const image = [...surface.querySelectorAll(".byEDimage")].find((item) => {
            const mapping = imageMap.get(item);
            return mapping.record.from + mapping.token.from === imageFrom;
          });
          if (image) {
            showImageToolbar(image);
            imageOptions.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
          }
        }
        return changed;
      }
      const selected = source.slice(from, to);
      const inline = Object.hasOwn(WRAPS, name) || name === "link" || name === "image";
      if (inline && /[\r\n]/.test(selected)) {
        announce("inlineSelection");
        return false;
      }
      // Block styles apply to the intersected lines. The line after a selected newline belongs to the next block.
      const trailingBreak = selected.match(/\r\n$|[\r\n]$/)?.[0] ?? "";
      const limit = Math.max(from, to - trailingBreak.length);
      const records = commandLines(from, limit);
      if (syntax === "no-code" && records.some((record) => record.meta.type === "source")) {
        announce("readOnlyBlock");
        return false;
      }
      const row = records[0];
      if (inline && row?.meta.cells && !row.meta.cells.some((cell) => row.from + cell.from <= from && row.from + cell.to >= to)) {
        announce("inlineSelection");
        return false;
      }
      if (WRAPS[name]) {
        let marker = WRAPS[name];
        const formatting = formattingAt(from, row);
        const token = formatAt(formatting, name, from, to);
        if (token) {
          const start = formatting.from + token.from,
            end = formatting.from + token.to;
          const body = formatting.from + token.bodyFrom,
            stop = formatting.from + token.bodyTo;
          // Removing one style from combined emphasis retains the other pair of delimiters.
          let remaining = "";
          if (token.type === "strongEm") remaining = name === "bold" ? source[start] : source.slice(body - 2, body);
          // A redundant nested style can lose its own pair while the surrounding style remains intact.
          const nestedStyle = formatting.formats.some(
            (outer) => outer !== token && (outer.type === FORMAT_TYPES[name] || (outer.type === "strongEm" && (name === "bold" || name === "italic"))) && outer.bodyFrom <= token.from && outer.bodyTo >= token.to
          );
          if (!nestedStyle && from < to && from >= body && to <= stop && (from > body || to < stop)) {
            // Reopen nested styles on each slice so changing a selection cannot strand a delimiter.
            const tokenBase = token.children?.length ? body - token.children[0].from : formatting.from;
            const slice = (parent, begin, finish) => {
              let result = "",
                cursor = begin;
              for (const child of parent.children || []) {
                const a = tokenBase + child.from,
                  b = tokenBase + child.to;
                if (b <= begin || a >= finish || child.bodyFrom === undefined || (a >= begin && b <= finish)) continue;
                const inner = tokenBase + child.bodyFrom,
                  limit = tokenBase + child.bodyTo;
                result += source.slice(cursor, Math.max(cursor, a));
                if (Math.max(begin, inner) < Math.min(finish, limit)) {
                  result += source.slice(a, inner) + slice(child, Math.max(begin, inner), Math.min(finish, limit)) + source.slice(limit, b);
                }
                cursor = Math.min(finish, b);
              }
              return result + source.slice(cursor, finish);
            };
            // Delimiters next to whitespace cannot open or close emphasis. Keep boundary spaces outside the pair.
            const styled = (text, open, close) => text.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, before, middle, after) => before + (middle ? open + middle + close : "") + after);
            const open = source.slice(start, body).replaceAll("_", "*"),
              close = source.slice(stop, end).replaceAll("_", "*");
            const left = styled(slice(token, body, from), open, close),
              right = styled(slice(token, to, stop), open, close);
            const middle = styled(slice(token, from, to), remaining, remaining);
            const first = start + left.length,
              last = first + middle.length;
            return change(start, end, left + middle + right, position.anchor <= position.focus ? { anchor: first, focus: last } : { anchor: last, focus: first }, name);
          }
          const adjust = (offset) => start + remaining.length + Math.max(0, Math.min(stop - body, offset - body));
          return change(start, end, remaining + source.slice(body, stop) + remaining, { anchor: adjust(position.anchor), focus: adjust(position.focus) }, name);
        }
        // Use a delimiter longer than every selected backtick run so the code body cannot close it early.
        if (name === "inlineCode" && selected.includes("`")) marker = "`".repeat(Math.max(...[...selected.matchAll(/`+/g)].map((match) => match[0].length)) + 1);
        const wrapper = literalWrapper(from, to, marker, formatting);
        if (wrapper) {
          const { start, end } = wrapper;
          const value = source.slice(start + marker.length, end - marker.length);
          const adjust = (offset) => start + Math.min(value.length, Math.max(0, offset - start - marker.length));
          return change(start, end, value, { anchor: adjust(position.anchor), focus: adjust(position.focus) }, name);
        }
        let start = from,
          end = to,
          open = marker,
          close = marker;
        if (from < to && formatting && name !== "inlineCode") {
          // Reapplying a style to a gap joins adjoining spans instead of creating touching delimiter runs.
          for (const item of formatting.formats) {
            if (item.type !== FORMAT_TYPES[name]) continue;
            const base = formatting.from;
            if (base + item.to === from && source.slice(base + item.bodyTo, from) === marker) {
              start = base + item.bodyTo;
              open = "";
            }
            if (base + item.from === to && source.slice(to, base + item.bodyFrom) === marker) {
              end = base + item.bodyFrom;
              close = "";
            }
          }
        }
        const shift = start - from + open.length;
        return change(start, end, open + selected + close, { anchor: position.anchor + shift, focus: position.focus + shift }, name);
      }
      if (["heading", "paragraph", "bulletList", "orderedList", "checklist", "blockquote"].includes(name)) {
        const start = from ? Math.max(source.lastIndexOf("\n", from - 1), source.lastIndexOf("\r", from - 1)) + 1 : 0;
        const remainder = source.slice(limit).search(/[\r\n]/);
        const end = remainder < 0 ? source.length : limit + remainder;
        if (records.some((record) => record.meta.cells || record.meta.type === "tableDelimiter")) {
          announce("paragraphOutsideTable");
          return false;
        }
        const prefix = name === "heading" && Number(value) > 0 ? "#".repeat(Math.min(6, Math.max(1, Number(value)))) + " " : { bulletList: "- ", orderedList: "1. ", checklist: "- [ ] ", blockquote: "> " }[name] || "";
        const original = source.slice(start, end);
        // Match one existing heading, list, task or quote prefix so changing block format can replace just that prefix.
        const PREFIX_PATTERN = /^(?: {0,3}#{1,6}(?:\s+|$)|(?:[-+*]|\d+[.)])\s+(\[[ xX]\]\s+)?|> ?)/;
        // In CommonMark the checkbox spelling is part of the item's text.
        const keepTaskText = options.dialect === "commonmark" ? "$1" : "";
        const output = original
          .split(/(\r\n|\r|\n)/)
          .map((line, index) => (index % 2 || (!line.trim() && /[\r\n]/.test(original)) ? line : prefix + line.replace(PREFIX_PATTERN, keepTaskText)))
          .join("");
        return change(start, end, output, { anchor: start + prefix.length, focus: start + output.length }, name);
      }
      if (name === "link" || name === "image") {
        if (!value?.url) return openDialog(name);
        if (/^[\s\u0000-\u0020]*(?:javascript|data|vbscript):/i.test(value.url.replace(/[\u0000-\u0020]/g, ""))) {
          announce("validUrl");
          return false;
        }
        const label = source.slice(from, to) || value.label || languageText[name === "image" ? "imageDescription" : "linkText"];
        const url = value.url.replaceAll("(", "%28").replaceAll(")", "%29").replace(/\s/g, "%20");
        const opening = name === "image" ? "![" : "[";
        const metadata = name === "image" && IMAGE_SIZES.includes(value.size) && value.size !== "default" ? `<!-- bymd:size=${value.size} -->` : "";
        return change(from, to, `${opening}${label}](${url})${metadata}`, { anchor: from + opening.length, focus: from + opening.length + label.length }, name);
      }
      if (name === "table" || name === "insertTable") {
        if (!value) return openDialog("table");
        const rows = Math.min(100, Math.max(1, Math.trunc(Number(value.rows) || 2))),
          columns = Math.min(20, Math.max(1, Math.trunc(Number(value.columns) || 2)));
        const header = `| ${Array.from({ length: columns }, (_, i) => languageText.column.replaceAll("{number}", String(i + 1))).join(" | ")} |`;
        const separator = `| ${Array(columns).fill("---").join(" | ")} |`;
        const row = `| ${Array(columns).fill(" ").join(" | ")} |`;
        return insertBlock([header, separator, ...Array(rows).fill(row)].join(eol), from, to, name);
      }
      if (name === "codeBlock") {
        if (value === undefined) return openDialog(name);
        const body = source.slice(from, to),
          runs = [...body.matchAll(/`+/g)].map((match) => match[0].length);
        const marker = "`".repeat(Math.max(3, ...runs.map((length) => length + 1)));
        return insertBlock(`${marker}${String(value || "").replace(/[^\w+#.-]/g, "")}${eol}${body}${eol}${marker}`, from, to, name);
      }
      if (name === "details") {
        const start = "<details>" + eol + "<summary>";
        const label = languageText.details;
        const block = start + label + "</summary>" + eol + eol + source.slice(from, to) + eol + eol + "</details>";
        return insertBlock(block, from, to, name, start.length, label.length);
      }
      if (name === "horizontalRule") return insertBlock("---", from, to, name);
      return false;
    };
    // Insert a block with surrounding Markdown line boundaries while preserving the document's newline style.
    const insertBlock = (value, from, to, name, selectFrom = 0, selectLength = value.length) => {
      const left = source.slice(Math.max(0, from - 4), from).replace(/\r\n?/g, "\n"),
        right = source.slice(to, to + 4).replace(/\r\n?/g, "\n");
      const before = from ? eol.repeat(Math.max(0, 2 - left.match(/\n*$/)[0].length)) : "";
      const after = eol.repeat(Math.max(0, 2 - right.match(/^\n*/)[0].length));
      const anchor = from + before.length + selectFrom;
      return change(from, to, before + value + after, { anchor, focus: anchor + selectLength }, name);
    };
    // Own one insertion dialog at a time and retain the source selection while focus is inside it.
    const openDialog = (name) => {
      if (dialog) return;
      hideContextToolbar();
      savedPosition = selection();
      dialogAbort = new AbortController();
      const dialogListen = (target, type, handler) => listen(target, type, handler, { signal: dialogAbort.signal });
      dialog = node("dialog", "byEDdialog");
      const form = node("form");
      form.method = "dialog";
      const titleKey = {
        table: "insertTable",
        link: "insertLink",
        image: "insertImage",
        codeBlock: "insertCodeBlock"
      }[name];
      const title = node("h2");
      const titleIcon = node("i", `fa-solid fa-${TOOLS.find(([key]) => key === name)[1]}`);
      titleIcon.setAttribute("aria-hidden", "true");
      const titleCaption = node("span", "", languageText[titleKey]);
      titleCaption.dataset.message = titleKey;
      title.append(titleIcon, titleCaption);
      const titleId = `byEDdialog-${Math.random().toString(36).slice(2)}`;
      title.id = titleId;
      dialog.setAttribute("aria-labelledby", titleId);
      form.append(title);
      const fields = {};
      const field = (key, label, type, value, max) => {
        const wrapper = node("label", "byEDfield"),
          control = node(type === "select" ? "select" : "input");
        control.name = key;
        if (type !== "select") control.type = type;
        control.value = value;
        control.required = true;
        if (type === "number") {
          control.min = "1";
          control.max = String(max);
        }
        const caption = node("span", "", languageText[label]);
        caption.dataset.message = label;
        wrapper.append(caption, control);
        form.append(wrapper);
        fields[key] = control;
      };
      if (name === "table") {
        field("rows", "dataRows", "number", "2", 100);
        field("columns", "columns", "number", "2", 20);
      } else if (name === "codeBlock") {
        field("language", "codeLanguage", "select", "plain");
        fillCodeLanguages(fields.language);
      } else {
        field("url", name === "image" ? "imageUrl" : "url", "text", "https://");
        field("label", name === "image" ? "imageDescription" : "linkText", "text", source.slice(Math.min(savedPosition.anchor, savedPosition.focus), Math.max(savedPosition.anchor, savedPosition.focus)));
        if (name === "image") {
          const wrapper = node("fieldset", "byEDfield"),
            caption = node("legend", "", languageText.imageSize);
          caption.dataset.message = "imageSize";
          fields.size = imageSizeOptions(null, dialogAbort.signal);
          wrapper.append(caption, fields.size);
          form.append(wrapper);
        }
      }
      const actions = node("div", "byEDdialogActions"),
        cancel = node("button", "byEDdialogCancel"),
        submit = node("button", "byEDdialogConfirm");
      for (const [control, key, icon] of [
        [cancel, "cancel", "xmark"],
        [submit, "insert", "check"]
      ]) {
        const glyph = node("i", `fa-solid fa-${icon}`);
        glyph.setAttribute("aria-hidden", "true");
        const caption = node("span", "", languageText[key]);
        caption.dataset.message = key;
        control.append(glyph, caption);
      }
      cancel.type = "button";
      submit.type = "submit";
      actions.append(cancel, submit);
      form.append(actions);
      dialog.append(form);
      dialog.lang = language;
      body.append(dialog);
      const close = () => {
        const current = dialog;
        dialog = null;
        dialogAbort.abort();
        dialogAbort = null;
        current?.close();
        current?.remove();
        restore(savedPosition);
      };
      dialogListen(cancel, "click", close);
      let outsidePress = false;
      dialogListen(dialog, "pointerdown", (event) => {
        outsidePress = event.target === dialog;
      });
      dialogListen(dialog, "click", (event) => {
        if (outsidePress && event.target === dialog) close();
      });
      dialogListen(dialog, "cancel", (event) => {
        event.preventDefault();
        close();
      });
      dialogListen(form, "submit", (event) => {
        event.preventDefault();
        let value;
        if (name === "table") value = { rows: Number(fields.rows.value), columns: Number(fields.columns.value) };
        else if (name === "codeBlock") value = fields.language.value;
        else {
          value = { url: fields.url.value, label: fields.label.value };
          if (name === "image") value.size = fields.size.dataset.size;
        }
        close();
        command(name, value);
      });
      // Native dialogs use viewport coordinates even when their owner is an editor.
      const area = syntax === "source" ? raw : surface;
      const positionDialog = () => {
        const rect = area.getBoundingClientRect();
        const top = Math.max(0, rect.top),
          left = Math.max(0, rect.left);
        Object.assign(dialog.style, {
          top: `${top}px`,
          left: `${left}px`,
          width: `${Math.max(0, Math.min(global.innerWidth, rect.right) - left)}px`,
          height: `${Math.max(0, Math.min(global.innerHeight, rect.bottom) - top)}px`
        });
      };
      dialogListen(global, "resize", positionDialog);
      listen(document, "scroll", positionDialog, { capture: true, signal: dialogAbort.signal });
      const resizeObserver = new ResizeObserver(positionDialog);
      resizeObserver.observe(area);
      resizeObserver.observe(element);
      dialogAbort.signal.addEventListener("abort", () => resizeObserver.disconnect(), { once: true });
      positionDialog();
      dialog.showModal();
      Object.values(fields)[0].focus();
    };

    // WebKit can omit beforeinput at the visible edge of hidden source syntax.
    // Share that boundary operation with keydown while mobile input retains beforeinput.
    const deleteBoundary = (type, position) => {
      if (syntax !== "no-code" || position.anchor !== position.focus) return false;
      const from = position.focus,
        record = lines[lineAt(from)],
        backward = type === "deleteContentBackward";
      let edge = from,
        token;
      // Walk outward through nested formats before crossing their hidden delimiters.
      while ((token = record.formats.find((item) => (backward ? edge === record.from + item.bodyFrom || edge === record.from + item.to : edge === record.from + item.bodyTo || edge === record.from + item.from)))) {
        const relative = edge - record.from;
        let next;
        if (backward) next = relative === token.to ? token.bodyTo : token.from;
        else next = relative === token.from ? token.bodyFrom : token.to;
        next += record.from;
        if (next === edge) break;
        edge = next;
      }
      if (backward && record.meta.bodyFrom > 0 && edge === record.from + record.meta.bodyFrom && ["heading", "quote", "bullet", "ordered", "task"].includes(record.meta.type)) {
        change(record.from, edge, "", { anchor: record.from, focus: record.from }, type);
        return true;
      }
      if (edge === from) return false;
      change(backward ? boundary(source, edge, -1) : edge, backward ? edge : boundary(source, edge, 1), "", null, type);
      return true;
    };

    // ===== INPUT =====
    const beforeInput = (event) => {
      // Chromium can finish a replacement with insertText after the composing range was detached.
      if (composing?.useSelection && !event.isComposing && event.inputType === "insertText" && event.cancelable) {
        event.preventDefault();
        finishComposition(event);
        return;
      }
      if (composing || event.isComposing || !event.cancelable) return;
      const started = metrics ? performance.now() : 0;
      nativeEdit = null;
      // WebKit can report Shift+Enter as insertParagraph in a contenteditable surface.
      const type = shiftEnter && event.inputType === "insertParagraph" ? "insertLineBreak" : event.inputType;
      shiftEnter = false;
      position = selection();
      if (syntax === "no-code" && position.anchor === position.focus && lines[lineAt(position.focus)]?.meta.type === "source") {
        event.preventDefault();
        announce("readOnlyBlock");
        return;
      }
      let from = Math.min(position.anchor, position.focus),
        to = Math.max(position.anchor, position.focus),
        inserted = null;
      if (["deleteContentBackward", "deleteContentForward"].includes(type) && deleteBoundary(type, position)) {
        event.preventDefault();
        return;
      }
      if (type === "deleteContentBackward" && from === to && syntax !== "source" && syntax !== "no-code") {
        const record = lines[lineAt(from)];
        if (record.formats.some((token) => record.from + token.bodyTo === from && token.to > token.bodyTo)) {
          event.preventDefault();
          change(from, from + 1, "", null, type);
          return;
        }
      }
      const targetRange = syntax !== "source" && event.getTargetRanges?.()[0];
      // Native word edits are safe only when the browser range agrees with the source caret.
      let nativeRangeMatches = true;
      if (targetRange && from === to) {
        let start = offsetOf(targetRange.startContainer, targetRange.startOffset),
          end = offsetOf(targetRange.endContainer, targetRange.endOffset);
        if (start !== null && end !== null) {
          // After replacing a block, WebKit's insertion range can lag behind its selection.
          if (type === "insertText" && from === to) {
            nativeRangeMatches = start === from && end === to;
            start = from;
            end = to;
          }
          // Native deletion ranges can cover only part of a grapheme in Firefox.
          if (from === to && ["deleteContentBackward", "deleteContentForward"].includes(type)) {
            start = type === "deleteContentBackward" ? boundary(source, from, -1) : from;
            end = type === "deleteContentForward" ? boundary(source, to, 1) : to;
          }
          from = start;
          to = end;
        }
      }
      // Keep native caret movement and text nodes for ordinary word input. Punctuation
      // and structural edits still pass through the parser and the mapped DOM patch.
      const wordInput = type === "insertText" && from === to && /^[\p{L}\p{N} ,.;?!'-]+$/u.test(event.data || "") && !(event.data.endsWith("!") && source[to] === "[");
      const wordDelete = ["deleteContentBackward", "deleteContentForward"].includes(type) && from < to && position.anchor === position.focus && /^[\p{L}\p{N} ,.;?!'-]+$/u.test(source.slice(from, to));
      if (syntax !== "source" && event.isTrusted && nativeRangeMatches && (wordInput || wordDelete) && source.length + (event.data?.length || 0) <= 2000000 && !(event.data?.endsWith(" ") && "*_~`".includes(source[to]))) {
        const selected = document.getSelection(),
          target = wordDelete ? targetRange?.startContainer : selected?.focusNode,
          mapped = textMap.get(target);
        const offset = wordDelete ? targetRange.startOffset : selected.focusOffset;
        if (
          mapped &&
          mapped.record.from + mapped.from + offset === from &&
          to <= mapped.record.from + mapped.to &&
          target.length > to - from &&
          !target.parentElement.closest(".byEDsyntax,.byEDliteral,.byEDimageSource") &&
          (wordDelete || /[\p{L}\p{N} ,.;?!'-]$/u.test(target.data.slice(0, offset))) &&
          !/[&@]|:\/\/|\bwww\b/.test(mapped.record.text)
        ) {
          const point = mapped.record.points.find((item) => item.node === target);
          nativeEdit = {
            record: mapped.record,
            point,
            from,
            to,
            type,
            inserted: wordDelete ? "" : event.data,
            before: { ...position },
            inputCost: metrics ? performance.now() - started : 0
          };
          return;
        }
      }
      if (type === "historyUndo" || type === "historyRedo") {
        event.preventDefault();
        undo(type === "historyRedo");
        return;
      }
      if (type === "formatBold" || type === "formatItalic") {
        event.preventDefault();
        command(type === "formatBold" ? "bold" : "italic");
        return;
      }
      if (type === "insertText" || type === "insertReplacementText") {
        inserted = event.data ?? "";
        if (inserted === "|" && syntax !== "source") {
          const record = lines[lineAt(from)];
          // After an even run of backslashes a pipe would start another cell. Escape the typed pipe to keep it in the current cell.
          if (record.meta.cells && !record.formats.some((token) => token.type === "code" && record.from + token.bodyFrom <= from && record.from + token.bodyTo >= to) && source.slice(record.from, from).match(/\\*$/)[0].length % 2 === 0)
            inserted = "\\|";
        }
      } else if (type === "insertParagraph" || type === "insertLineBreak") {
        inserted = eol;
        if (syntax !== "source") {
          const record = lines[lineAt(from)],
            meta = record.meta;
          if (meta.cells) {
            event.preventDefault();
            if (type === "insertLineBreak") {
              announce("oneTableLine");
              return;
            }
            const column = Math.max(
              0,
              meta.cells.findIndex((cell) => from - record.from <= cell.to)
            );
            const next = lines.slice(lineAt(from) + 1).find((line) => line.meta.type !== "tableDelimiter");
            if (next?.group === record.group && next.meta.cells) {
              const offset = next.from + next.meta.cells[Math.min(column, next.meta.cells.length - 1)].from;
              restore({ anchor: offset, focus: offset });
            } else {
              const row = `| ${Array(meta.cells.length).fill(" ").join(" | ")} |`;
              const last = lines[lineAt(from) + 1]?.meta.type === "tableDelimiter" ? lines[lineAt(from) + 1] : record;
              const end = last.from + last.text.length,
                offset = end + eol.length + 2;
              change(end, end, eol + row, { anchor: offset, focus: offset }, "tableRow");
            }
            return;
          }
          if (["bullet", "ordered", "task"].includes(meta.type) && from === to) {
            if (!record.text.slice(meta.bodyFrom).trim()) {
              from = record.from;
              to = record.from + record.text.length;
              inserted = "";
            } else {
              let prefix = record.text.slice(0, meta.bodyFrom);
              if (meta.type === "task") prefix = "- [ ] ";
              if (meta.type === "ordered") prefix = `${meta.number + 1}. `;
              inserted += prefix;
            }
          } else if (type === "insertLineBreak" && !["code", "fenceOpen", "fenceClose"].includes(meta.type)) inserted = "  " + eol;
        }
      } else if (type.startsWith("delete")) {
        inserted = "";
        if (from === to) {
          const backward = type.endsWith("Backward");
          if (type.includes("Word")) {
            if (backward) from = source.slice(0, from).search(/\S+\s*$/);
            else to += source.slice(to).match(/^\s*\S*/)[0].length;
            from = Math.max(0, from);
          } else if (type.includes("Line")) {
            if (backward) from = Math.max(source.lastIndexOf("\n", from - 1) + 1, 0);
            else {
              const next = source.indexOf("\n", to);
              to = next < 0 ? source.length : next;
            }
          } else if (backward) {
            from = boundary(source, from, -1);
            if (source.slice(from - 1, to) === "\r\n") from--;
          } else {
            to = boundary(source, to, 1);
            if (source.slice(from, to + 1) === "\r\n") to++;
          }
        }
      }
      if (inserted !== null) {
        event.preventDefault();
        change(from, to, inserted, null, type);
      } else if (type.startsWith("format") || type.startsWith("insert")) event.preventDefault();
    };
    listen(surface, "change", (event) => {
      if (previewing || syntax === "source" || !event.target.matches(".byEDtask")) return;
      const record = lineMap.get(event.target.closest(".byEDline"));
      const focused = document.activeElement === event.target;
      change(record.from + record.meta.checkFrom, record.from + record.meta.checkFrom + 1, event.target.checked ? "x" : " ", position, "checklist");
      if (focused) record.view.querySelector(".byEDtask")?.focus();
    });
    for (const target of [surface, raw]) {
      // Controls own their keyboard, clipboard and input events. Only editable text reaches the source caret.
      const listenToText = (type, handler) =>
        listen(target, type, (event) => {
          if (previewing || target !== (syntax === "source" ? raw : surface)) return;
          // WebKit can send formatBold to the editing host while a checkbox owns keyboard focus.
          const focused = document.activeElement;
          if (target === surface && surface.contains(focused) && !focused.isContentEditable) {
            if (type === "beforeinput") event.preventDefault();
            return;
          }
          if (event.target === target || event.target.isContentEditable) handler(event);
        });
      listenToText("beforeinput", beforeInput);
      listenToText("input", acceptNativeInput);
      listenToText("compositionstart", () => {
        sourceRequest?.abort();
        position = selection();
        const record = lines[lineAt(position.focus)];
        const multiline = syntax !== "source" && record !== lines[lineAt(position.anchor)];
        composing =
          syntax === "source"
            ? { value: raw.value, before: { ...position } }
            : { record, value: record.text, from: record.from, before: { ...position }, useSelection: multiline || (syntax === "no-code" && record.meta.type.startsWith("fence")) };
        if (multiline) {
          // Let the browser compose on one row. The source transaction replaces the full selection on commit.
          const start = Math.min(position.anchor, position.focus);
          restore({ anchor: start, focus: start });
        }
      });
      listenToText("compositionupdate", (event) => {
        if (composing?.useSelection) composing.data = event.data;
      });
      listenToText("compositionend", finishComposition);
      listenToText("paste", (event) => {
        event.preventDefault();
        finishComposition();
        position = selection();
        const text = event.clipboardData.getData("text/plain");
        const from = Math.min(position.anchor, position.focus),
          to = Math.max(position.anchor, position.focus);
        if (syntax !== "source" && lines[lineAt(from)].meta.cells) {
          if (/[\r\n]/.test(text)) {
            announce("pasteTableLine");
            return;
          }
          change(
            from,
            to,
            // Leave an odd number of backslashes before a pasted pipe so it stays literal inside the table cell.
            text.replace(/(\\*)\|/g, (value, slashes) => (slashes.length % 2 ? value : `${slashes}\\|`)),
            null,
            "paste"
          );
        } else change(from, to, text, null, "paste");
      });
      listenToText("copy", (event) => {
        position = selection();
        const from = Math.min(position.anchor, position.focus),
          to = Math.max(position.anchor, position.focus);
        if (from === to) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", source.slice(from, to));
      });
      listenToText("cut", (event) => {
        position = selection();
        const from = Math.min(position.anchor, position.focus),
          to = Math.max(position.anchor, position.focus);
        if (from === to) return;
        event.preventDefault();
        event.clipboardData.setData("text/plain", source.slice(from, to));
        change(from, to, "", null, "cut");
      });
      listen(target, "drop", (event) => {
        event.preventDefault();
        announce("pasteText");
      });
      listenToText("keydown", (event) => {
        if (event.isComposing || composing) return;
        if (target === surface && event.altKey && event.key === "F10") {
          position = selection();
          const record = lines[lineAt(position.focus)];
          if (record?.meta.cells) {
            event.preventDefault();
            showTableToolbar();
            tableOptions.querySelector("button:enabled").focus({ preventScroll: true });
          }
          return;
        }
        shiftEnter = event.key === "Enter" && event.shiftKey;
        // Handle hidden-syntax deletion here when WebKit would omit beforeinput.
        if (!event.ctrlKey && !event.metaKey && !event.altKey && ["Backspace", "Delete"].includes(event.key) && deleteBoundary(event.key === "Backspace" ? "deleteContentBackward" : "deleteContentForward", selection())) {
          event.preventDefault();
          return;
        }
        if (syntax !== "source" && (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "a") {
          event.preventDefault();
          restore({ anchor: 0, focus: source.length });
          return;
        }
        if (options.shortcuts && (event.ctrlKey || event.metaKey) && !event.altKey) {
          const key = event.key.toLowerCase();
          let name;
          if (key === "b") name = "bold";
          if (key === "i") name = "italic";
          if (key === "z") name = event.shiftKey ? "redo" : "undo";
          if (key === "y") name = "redo";
          if (name) {
            event.preventDefault();
            command(name);
            return;
          }
        }
        if (event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
          position = selection();
          if (syntax !== "source") {
            const cell = document.getSelection()?.focusNode?.parentElement?.closest("td,th");
            if (cell) {
              const cells = [...cell.closest("table").querySelectorAll("tr:not([data-type=tableDelimiter]) > :is(td,th)")],
                index = cells.indexOf(cell) + (event.shiftKey ? -1 : 1);
              if (cells[index]) {
                event.preventDefault();
                const offset = firstPoint(cells[index].querySelector(".byEDcell"), false);
                restore({ anchor: offset, focus: offset });
              }
              return;
            }
          }
          // Tab leaves prose normally. Code and Source use a literal tab only with Alt+Tab avoided.
        }
      });
    }
    // A canceled Enter may never reach beforeinput; discard its modifier state on release.
    listen(element, "keyup", (event) => {
      if (event.key === "Enter") shiftEnter = false;
    });
    // ===== SELECTION AND TOOLBAR EVENTS =====
    listen(
      document,
      "pointerdown",
      (event) => {
        if (!contextToolbar?.contains(event.target) && event.target !== selectedImage && !selectedCode?.group.node.contains(event.target) && !selectedTable?.contains(event.target)) hideContextToolbar();
        if (element.contains(event.target) || !element.contains(document.activeElement)) return;
        position = selection();
        // Empty host space can hit-test to the nearest editable line outside its bounds.
        const caret = document.caretPositionFromPoint?.(event.clientX, event.clientY)?.offsetNode ?? document.caretRangeFromPoint?.(event.clientX, event.clientY)?.startContainer;
        if (surface.contains(caret)) event.preventDefault();
        document.activeElement.blur();
        activate(null);
      },
      { capture: true }
    );
    listen(document, "selectionchange", () => {
      if (!alive || previewing || composing || !element.contains(document.activeElement)) return;
      const started = metrics ? performance.now() : 0;
      const previous = position;
      position = selection();
      if (syntax !== "source" && surface.contains(document.getSelection()?.focusNode)) {
        const record = lines[lineAt(position.focus)];
        activate(record);
        if (record.meta.cells && !selectedImage && (selectedTable || previous.anchor !== position.anchor || previous.focus !== position.focus)) showTableToolbar();
      }
      scheduleToolbar();
      measure("selection", started);
    });
    listen(surface, "focus", () => {
      if (!dirty) activate(lines[lineAt(selection().focus)]);
    });
    listen(element, "focusout", (event) => {
      if (!element.contains(event.relatedTarget)) {
        activate(null);
        hideContextToolbar();
      }
    });
    listen(surface, "pointerdown", (event) => {
      const cell = event.target.closest("td,th");
      if (cell && !event.target.matches(".byEDimage")) {
        const row = cell.closest(".byEDline"),
          column = cell.cellIndex;
        if (composing) finishComposition();
        const record = lineMap.get(row),
          sourceCell = record?.meta.cells?.[column];
        // Browsers can hit-test an empty cell to another row when its only visible node is empty text.
        if (sourceCell && sourceCell.from === sourceCell.to) {
          event.preventDefault();
          const offset = record.from + sourceCell.from;
          restore({ anchor: offset, focus: offset });
        }
        return;
      }
      if (!event.target.matches(".byEDimage")) return;
      event.preventDefault();
      finishComposition();
      const image = event.target,
        mapping = imageMap.get(image);
      if (!image.isConnected || !mapping) return;
      restore({
        anchor: mapping.record.from + mapping.token.from,
        focus: mapping.record.from + mapping.token.to
      });
      showImageToolbar(image);
    });
    listen(surface, "click", (event) => {
      if (!event.target.closest("td,th") || event.target.matches(".byEDimage")) return;
      position = selection();
      showTableToolbar();
    });
    listen(surface, "focusin", (event) => {
      if (event.target.matches(".byEDimage")) showImageToolbar(event.target);
    });
    listen(surface, "pointerover", (event) => {
      const fence = event.target.closest(".byEDgroup-fence");
      if (fence && !fence.contains(event.relatedTarget)) showCodeToolbar(lineMap.get(fence.querySelector(".byEDline")));
    });
    listen(surface, "pointerout", (event) => {
      if (dismissedCode && !dismissedCode.group.node.contains(event.relatedTarget)) dismissedCode = null;
      if (!selectedCode || active?.group === selectedCode.group || contextToolbar.contains(document.activeElement)) return;
      if (!selectedCode.group.node.contains(event.relatedTarget) && !contextToolbar.contains(event.relatedTarget)) hideContextToolbar();
    });
    listen(
      surface,
      "keydown",
      (event) => {
        if (!event.target.matches(".byEDimage") || !["Enter", " ", "Escape"].includes(event.key)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.key === "Escape") {
          hideContextToolbar();
          restore(position);
        } else {
          showImageToolbar(event.target);
          imageOptions.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        }
      },
      { capture: true }
    );
    listen(global, "resize", () => {
      if (selectedImage || selectedCode || selectedTable) positionContextToolbar();
    });
    listen(
      document,
      "scroll",
      () => {
        if (selectedImage || selectedCode || selectedTable) positionContextToolbar();
      },
      { capture: true }
    );
    // Keep the source selection when pointer activation would otherwise move focus into a toolbar button.
    listen(toolbar, "pointerdown", (event) => {
      if (event.target.closest("button")) {
        position = selection();
        event.preventDefault();
      }
    });
    // Expose one toolbar tab stop while arrow keys move among the enabled formatting controls.
    listen(toolbar, "focusin", (event) => {
      if (!event.target.matches("button, select")) return;
      for (const control of toolbar.querySelectorAll("button, select")) control.tabIndex = control === event.target ? 0 : -1;
    });
    listen(toolbar, "keydown", (event) => {
      if (!event.target.matches("button, select") || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const buttons = [...toolbar.querySelectorAll("button:not(:disabled), select")],
        current = buttons.indexOf(event.target);
      const index = controlIndex(event.key, current, buttons.length);
      event.preventDefault();
      buttons[index]?.focus();
    });

    // ===== MODES AND LIFECYCLE =====
    const replaceMarkdown = (value, url) => {
      if (typeof value !== "string") throw new TypeError("byMDeditor.setMarkdown: value must be a string.");
      if (value.length > 2000000) throw new RangeError("Document exceeds 2,000,000 characters.");
      finishComposition();
      hideContextToolbar();
      documentURL = url && ["http://", "https://"].some((prefix) => url.toLowerCase().startsWith(prefix)) ? url : undefined;
      source = value;
      emptyCaret = null;
      eol = source.match(/\r\n|\r|\n/)?.[0] || "\n";
      syncRawBreaks();
      history = [];
      historyIndex = 0;
      historyBytes = 0;
      position = { anchor: 0, focus: 0 };
      savedPosition = position;
      raw.value = source;
      dirty = true;
      if (syntax !== "source" && !previewing) build();
      if (previewing) api.setPreview(true);
      scheduleToolbar();
    };
    const api = {
      // Return the last committed Markdown; active IME text commits on compositionend.
      getMarkdown() {
        return source;
      },
      // Replace source, reset history, and notify onChange even while Preview is visible.
      setMarkdown(value) {
        if (!alive) return;
        replaceMarkdown(value);
        sourceRequest?.abort();
        options.onChange?.(source);
      },
      // Change presentation while retaining source and the directed selection.
      setSyntaxMode(mode) {
        if (!alive) return;
        if (!MODES.includes(mode)) throw new RangeError("Syntax mode must be no-code, clean, assisted, or source.");
        if (mode !== "source" && !rich) {
          announce("visualNeedsParser");
          return;
        }
        finishComposition();
        hideContextToolbar();
        if (!previewing) position = selection();
        // Source mode can retain a hidden visual document built in a different mode.
        const rebuild = renderedNoCode !== (mode === "no-code");
        syntax = mode;
        picker.value = mode;
        element.dataset.syntax = mode;
        picker.title = languageText[MODE_DESCRIPTIONS[mode]];
        raw.value = source;
        raw.classList.add("byVIEWreveal");
        surface.classList.add("byVIEWreveal");
        raw.hidden = mode !== "source" || previewing;
        surface.hidden = mode === "source" || previewing;
        if (mode !== "source" && (dirty || rebuild)) build();
        queueCode();
        if (!previewing) restore(position, false);
        scheduleToolbar();
        announce(MODE_DESCRIPTIONS[mode]);
      },
      setDialect(dialect) {
        if (!alive || dialect === options.dialect) return;
        validateDialect(dialect);
        finishComposition();
        const current = previewing ? savedPosition : selection();
        hideContextToolbar();
        options.dialect = dialect;
        for (const name of GFM_TOOLS) commandButtons.get(name)?.toggleAttribute("disabled", dialect === "commonmark");
        dirty = true;
        if (previewing) api.setPreview(true);
        else if (syntax !== "source") {
          build();
          restore(current, false);
        }
        scheduleToolbar();
      },
      setShowCodeLanguage(visible) {
        if (!alive || options.showCodeLanguage === Boolean(visible)) return;
        options.showCodeLanguage = Boolean(visible);
        if (previewing) api.setPreview(true);
      },
      setToolbar(visible) {
        if (!alive) return;
        toolbar.classList.add("byVIEWreveal");
        toolbar.hidden = !visible || previewing;
        toggle.setAttribute("aria-expanded", String(!toolbar.hidden));
        options.toolbar = Boolean(visible);
      },
      // Change control visibility without replacing the document, selection, or history.
      setControls(visibility = {}) {
        if (!alive) return;
        if (Object.hasOwn(visibility, "controlsCompact")) options.controlsCompact = Boolean(visibility.controlsCompact);
        element.classList.toggle("byEDcompact", options.controlsCompact);
        for (const [name, control] of Object.entries(controlVisibility)) {
          if (Object.hasOwn(visibility, name)) {
            const { [name]: visible = true } = visibility;
            options[name] = Boolean(visible);
          }
          control.hidden = !options[name];
        }
        if (palettePicker.hidden) palettePicker.remove();
        else if (palettePicker.parentNode !== controls) info.after(palettePicker);
        controls.hidden = info.hidden && palettePicker.hidden && previewButton.hidden && themeButton.hidden && sizes.hidden;
        bar.hidden = toggle.hidden && picker.hidden && controls.hidden;
      },
      // Render the actual MD viewer on demand; returning to editing restores its saved selection.
      setPreview(visible) {
        if (!alive) return;
        finishComposition();
        hideContextToolbar();
        if (!previewing) savedPosition = selection();
        if (visible && typeof global.byMDviewer !== "function") {
          announce("previewNeedsViewer");
          return;
        }
        previewing = Boolean(visible);
        preview.classList.add("byVIEWreveal");
        surface.classList.add("byVIEWreveal");
        raw.classList.add("byVIEWreveal");
        preview.hidden = !previewing;
        previewButton.setAttribute("aria-pressed", String(previewing));
        toggle.disabled = previewing;
        raw.hidden = previewing || syntax !== "source";
        surface.hidden = previewing || syntax === "source";
        toolbar.hidden = previewing || !options.toolbar;
        toggle.setAttribute("aria-expanded", String(!toolbar.hidden));
        if (previewing) {
          const started = metrics ? performance.now() : 0;
          syncPreviewTheme();
          global.byMDviewer(preview, source, {
            baseURL: documentURL,
            dialect: options.dialect,
            showCodeLanguage: options.showCodeLanguage,
            sourceType: "text",
            toolbar: false,
            animations: options.animations,
            codeHighlighting: options.codeHighlighting && typeof global.byCODEviewer?.highlight === "function"
          });
          measure("preview", started);
          announce("readOnlyPreview");
        } else {
          if (dirty && syntax !== "source") build();
          restore(savedPosition);
          queueCode();
          announce("editingDocument");
        }
      },
      // Change motion without rebuilding the document or disturbing its selection/history.
      setAnimations(enabled) {
        if (!alive) return;
        options.animations = Boolean(enabled);
        syncMotion(element, options);
        preview.classList.toggle("byVIEWmotion", options.animations);
      },
      setAppearAnimation(enabled) {
        if (!alive) return;
        options.appearAnimation = Boolean(enabled);
        syncMotion(element, options);
      },
      getLanguage() {
        return language;
      },
      // Change the UI language without rebuilding the document or ending native composition.
      setLanguage(value) {
        if (!alive) return;
        language = resolveLanguage(element, value);
        options.language = value;
        for (const [key, englishText] of Object.entries(byMDeditor.locales.en)) {
          languageText[key] = String(translations[key] ?? byMDeditor.locales[language]?.[key] ?? englishText);
        }
        translateControls();
      },
      setTheme(mode) {
        if (!alive) return;
        if (!["light", "dark"].includes(mode)) throw new RangeError("Theme must be light or dark.");
        setLocalTheme(element, mode);
        themeButton.title = languageText[mode === "dark" ? "lightTheme" : "darkTheme"];
        themeButton.setAttribute("aria-label", themeButton.title);
        if (previewing) syncPreviewTheme();
      },
      setPalette(palette) {
        if (!alive) return;
        if (typeof palette !== "string" || !/^[a-z][\w-]*$/i.test(palette) || ["light", "dark"].includes(palette)) throw new RangeError("Palette must be a CSS theme name; use setTheme() for light or dark.");
        warnMissingThemes(element, palette);
        const mode = getLocalTheme(element) ?? "light";
        element.dataset.theme = palette;
        selectPalette(palette);
        api.setTheme(mode);
      },
      command,
      focus() {
        if (alive && !previewing) restore(position);
      },
      getSelection() {
        return { ...selection() };
      },
      setSelection(anchor, focus = anchor) {
        if (alive) restore({ anchor, focus });
      },
      // Commit composition, cancel owned work, and clear the host only while this instance owns it.
      destroy() {
        if (!alive) return;
        // Commit browser-owned IME text before releasing listeners; this may call onChange during teardown.
        finishComposition();
        hideContextToolbar();
        alive = false;
        sourceRequest?.abort();
        dismissedCode = null;
        abort.abort();
        dialogAbort?.abort();
        cancelAnimationFrame(toolbarFrame);
        cancelAnimationFrame(motionFrame);
        dialog?.close();
        cancelCode();
        history = [];
        lines = [];
        groups = [];
        active = null;
        composing = null;
        fullSelection = null;
        dialog = null;
        textMap = new WeakMap();
        lineMap = new WeakMap();
        imageMap = new WeakMap();
        source = "";
        rawBreaks = [];
        raw.value = "";
        surface.replaceChildren();
        preview.replaceChildren();
        if (instances.get(element) === api) {
          instances.delete(element);
          element.replaceChildren();
          element.classList.remove("byMDeditor", "byMDdocument", "byEDcompact", "byVIEWmotion", "byVIEWappear", "byVIEWready");
          element.removeAttribute("data-syntax");
        }
      }
    };
    // ===== MOUNT =====
    instances.set(element, api);
    translateControls();
    syncRawBreaks();
    if (rich && syntax !== "source") build();
    else {
      dirty = true;
      if (!rich) announce("sourceOnlyWarning");
    }
    raw.value = source;
    picker.value = syntax;
    picker.title = languageText[MODE_DESCRIPTIONS[syntax]];
    element.dataset.syntax = syntax;
    raw.hidden = syntax !== "source";
    surface.hidden = syntax === "source";
    preview.hidden = true;
    api.setToolbar(options.toolbar);
    api.setControls(options);
    toolbar.classList.remove("byVIEWreveal");
    api.setPalette(["light", "dark"].includes(element.dataset.theme) ? "github" : element.dataset.theme || "github");
    updateToolbar();
    if (url) {
      const request = new AbortController();
      sourceRequest = request;
      api.ready = fetchSource(url, request.signal)
        .then(({ text, url }) => {
          if (request.signal.aborted) return false;
          replaceMarkdown(text, url);
          return true;
        })
        .catch((error) => {
          if (!request.signal.aborted) {
            const message = document.createElement("p");
            message.setAttribute("role", "alert");
            message.textContent = error.message;
            body.appendChild(message);
          }
          return false;
        })
        .finally(() => {
          sourceRequest = undefined;
        });
    } else api.ready = Promise.resolve(true);
    return api;
  }
  // ===== EXPORT =====
  global.byMDeditor = byMDeditor;
  byMDeditor.initialized = true;
})(typeof window !== "undefined" ? window : this);
