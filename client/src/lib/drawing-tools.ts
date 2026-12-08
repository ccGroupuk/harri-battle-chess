// Canvas helpers for the Piece Studio. Kept free of React so they can be tested.

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function hexToRgba(hex: string): RGBA {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full.slice(0, 6), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 255 };
}

// Flood fill on raw RGBA pixels (as in ImageData.data). Fills every pixel
// connected to (x, y) whose colour is within `tolerance` of the start pixel.
// Returns the number of pixels changed.
export function floodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  fill: RGBA,
  tolerance = 48,
): number {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x < 0 || y < 0 || x >= width || y >= height) return 0;
  const start = (y * width + x) * 4;
  const sr = data[start],
    sg = data[start + 1],
    sb = data[start + 2],
    sa = data[start + 3];
  if (sr === fill.r && sg === fill.g && sb === fill.b && sa === fill.a) return 0;

  const matches = (i: number) => {
    const a = data[i + 3];
    // Treat all fully transparent pixels as the same colour.
    if (sa === 0 && a === 0) return true;
    return (
      Math.abs(data[i] - sr) <= tolerance &&
      Math.abs(data[i + 1] - sg) <= tolerance &&
      Math.abs(data[i + 2] - sb) <= tolerance &&
      Math.abs(a - sa) <= tolerance
    );
  };

  const seen = new Uint8Array(width * height);
  const stack: number[] = [x, y];
  let changed = 0;
  while (stack.length) {
    const cy = stack.pop()!;
    const cx = stack.pop()!;
    let lx = cx;
    while (lx >= 0 && !seen[cy * width + lx] && matches((cy * width + lx) * 4)) lx--;
    lx++;
    let rx = cx;
    while (rx < width && !seen[cy * width + rx] && matches((cy * width + rx) * 4)) rx++;
    rx--;
    if (rx < lx) continue;
    for (let px = lx; px <= rx; px++) {
      const p = cy * width + px;
      seen[p] = 1;
      const i = p * 4;
      data[i] = fill.r;
      data[i + 1] = fill.g;
      data[i + 2] = fill.b;
      data[i + 3] = fill.a;
      changed++;
      for (const ny of [cy - 1, cy + 1]) {
        if (ny >= 0 && ny < height) {
          const q = ny * width + px;
          if (!seen[q] && matches(q * 4)) stack.push(px, ny);
        }
      }
    }
  }
  return changed;
}

// The server accepts images up to 95,000 characters. Try WebP, then PNG, then
// smaller sizes until the drawing fits.
export const MAX_IMAGE_CHARS = 95_000;

export function exportDrawing(canvas: HTMLCanvasElement): string | null {
  const attempt = (c: HTMLCanvasElement) => {
    const webp = c.toDataURL("image/webp", 0.9);
    if (webp.startsWith("data:image/webp") && webp.length <= MAX_IMAGE_CHARS) return webp;
    const png = c.toDataURL("image/png");
    if (png.length <= MAX_IMAGE_CHARS) return png;
    return null;
  };
  let out = attempt(canvas);
  for (const size of [128, 96]) {
    if (out) break;
    const small = document.createElement("canvas");
    small.width = size;
    small.height = size;
    small.getContext("2d")!.drawImage(canvas, 0, 0, size, size);
    out = attempt(small);
  }
  return out;
}

export function isBlank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext("2d")!;
  const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return false;
  return true;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Turns an <svg> element on the page into an image that can be drawn on a canvas.
export function svgElementToDataUrl(svg: SVGSVGElement, size: number): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(size));
  clone.setAttribute("height", String(size));
  clone.removeAttribute("class");
  const xml = new XMLSerializer().serializeToString(clone);
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
}
