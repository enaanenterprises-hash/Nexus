/**
 * Rasterises a DOM subtree to a canvas through an SVG foreignObject: computed styles are inlined,
 * images and the page's @font-face files are embedded as data URLs, so the bitmap matches what the
 * browser paints for the live element.
 */

const defaultStyleCache = new Map<string, CSSStyleDeclaration>();
let sandbox: HTMLIFrameElement | null = null;
let fontCssPromise: Promise<string> | null = null;
const dataUrlCache = new Map<string, Promise<string>>();

function defaultsFor(tag: string, ns: string | null): CSSStyleDeclaration {
  const key = `${ns ?? ""}:${tag}`;
  const cached = defaultStyleCache.get(key);
  if (cached) return cached;
  if (!sandbox) {
    sandbox = document.createElement("iframe");
    sandbox.setAttribute("aria-hidden", "true");
    sandbox.tabIndex = -1;
    sandbox.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(sandbox);
  }
  const doc = sandbox.contentDocument!;
  const el = ns ? doc.createElementNS(ns, tag) : doc.createElement(tag);
  doc.body.appendChild(el);
  const cs = sandbox.contentWindow!.getComputedStyle(el);
  const snapshot = {} as Record<string, string>;
  for (let i = 0; i < cs.length; i++) snapshot[cs[i]!] = cs.getPropertyValue(cs[i]!);
  el.remove();
  const frozen = { getPropertyValue: (p: string) => snapshot[p] ?? "" } as unknown as CSSStyleDeclaration;
  defaultStyleCache.set(key, frozen);
  return frozen;
}

function toDataUrl(url: string): Promise<string> {
  const hit = dataUrlCache.get(url);
  if (hit) return hit;
  const p = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`fetch ${url}`);
      return r.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    );
  dataUrlCache.set(url, p);
  return p;
}

async function fontCss(): Promise<string> {
  if (fontCssPromise) return fontCssPromise;
  fontCssPromise = (async () => {
    const rules: Array<{ css: string; base: string }> = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let list: CSSRuleList;
      try {
        list = sheet.cssRules;
      } catch {
        continue;
      }
      const base = sheet.href || location.href;
      for (const rule of Array.from(list)) {
        if (rule instanceof CSSFontFaceRule) rules.push({ css: rule.cssText, base });
      }
    }
    const embedded = await Promise.all(
      rules.map(async ({ css, base }) => {
        const urls = Array.from(css.matchAll(/url\(["']?([^"')]+)["']?\)/g)).map((m) => m[1]!);
        let out = css;
        for (const u of urls) {
          if (u.startsWith("data:")) continue;
          try {
            out = out.replace(u, await toDataUrl(new URL(u, base).href));
          } catch {
            /* keep the URL; that face falls back like any unloaded font */
          }
        }
        return out;
      }),
    );
    return embedded.join("\n");
  })();
  return fontCssPromise;
}

// Only the properties that change how a card paints. Copying every computed property makes each
// row's SVG several megabytes, and decoding that is slower than the DOM wall it replaces.
const PAINT_PROPS = new Set([
  "color",
  "background-color",
  "background-image",
  "background-size",
  "background-position",
  "background-repeat",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-stretch",
  "line-height",
  "letter-spacing",
  "font-variant-numeric",
  "text-overflow",
  "white-space",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "box-shadow",
  "opacity",
  "overflow",
  "object-fit",
  "object-position",
  "display",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "width",
  "height",
  "min-width",
  "max-width",
  "aspect-ratio",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "flex-direction",
  "flex-wrap",
  "justify-content",
  "align-items",
  "align-content",
  "align-self",
  "gap",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "box-sizing",
  "transform",
]);

function inlineStyles(source: Element, target: Element, parent: CSSStyleDeclaration | null = null) {
  const cs = getComputedStyle(source);
  const defaults = defaultsFor(source.localName, source.namespaceURI === "http://www.w3.org/1999/xhtml" ? null : source.namespaceURI);
  const parts: string[] = [];
  for (const prop of PAINT_PROPS) {
    const value = cs.getPropertyValue(prop);
    if (!value) continue;
    // Keep non-defaults, and anything that differs from the parent so inheritance cannot leak.
    if (value !== defaults.getPropertyValue(prop) || (parent && value !== parent.getPropertyValue(prop))) {
      parts.push(`${prop}:${value}`);
    }
  }
  // Animations and transitions would replay in the snapshot; freeze them.
  parts.push("animation:none", "transition:none");
  (target as HTMLElement | SVGElement).setAttribute("style", parts.join(";"));
  const s = source.children;
  const t = target.children;
  for (let i = 0; i < s.length; i++) inlineStyles(s[i]!, t[i]!, cs);
}

export interface RasterOptions {
  /** Device pixels per CSS pixel. */
  scale: number;
  /** Extra CSS px above the element (for content that overflows upward, like traces). */
  padTop: number;
  /** Selector for descendants to drop from the snapshot (animated overlays drawn elsewhere). */
  omit?: string;
}

export async function rasterizeElement(el: HTMLElement, { scale, padTop, omit }: RasterOptions): Promise<HTMLCanvasElement> {
  const width = el.offsetWidth;
  const height = el.offsetHeight + padTop;
  const clone = el.cloneNode(true) as HTMLElement;
  inlineStyles(el, clone);
  if (omit) clone.querySelectorAll(omit).forEach((n) => n.remove());

  const images = Array.from(clone.querySelectorAll("img"));
  const sources = Array.from(el.querySelectorAll("img"));
  await Promise.all(
    images.map(async (img, i) => {
      const src = sources[i]?.currentSrc || sources[i]?.src;
      if (src) img.setAttribute("src", await toDataUrl(src));
      img.removeAttribute("srcset");
      img.removeAttribute("loading");
    }),
  );

  clone.style.margin = "0";
  clone.style.position = "absolute";
  clone.style.left = "0";
  clone.style.top = `${padTop}px`;
  const wrapper = document.createElement("div");
  wrapper.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  wrapper.setAttribute(
    "style",
    `position:relative;width:${width}px;height:${height}px;overflow:hidden;` +
      `font-family:${getComputedStyle(el).fontFamily};-webkit-font-smoothing:antialiased;`,
  );
  const style = document.createElement("style");
  style.textContent = await fontCss();
  wrapper.appendChild(style);
  wrapper.appendChild(clone);

  const xhtml = new XMLSerializer().serializeToString(wrapper);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">` +
    `<foreignObject x="0" y="0" width="${width}" height="${height}">${xhtml}</foreignObject></svg>`;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Throws for a tainted canvas, which tells the caller to keep the DOM version.
  ctx.getImageData(0, 0, 1, 1);
  return canvas;
}

export function disposeRasterSandbox() {
  sandbox?.remove();
  sandbox = null;
  defaultStyleCache.clear();
}
