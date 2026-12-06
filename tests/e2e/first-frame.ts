import { expect, type Page } from '@playwright/test';

/**
 * Le canevas est relevé à la fin de la première image d'animation qui dessine à l'écran, puis comparé à l'image au repos.
 * Rend la part de la première image qui est dessinée, et la part de ses pixels qui changent ensuite.
 * Demande `?debug=1` dans l'adresse (sonde `window.__jr`, tampon de dessin conservé).
 */
export async function firstFrameAgainstRest(page: Page, url: string) {
  await page.addInitScript(() => {
    type Gl = WebGL2RenderingContext;
    const store = window as unknown as { __firstFrame?: { width: number; height: number; pixels: Uint8Array } };
    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (this: Gl, ...args: unknown[]) => unknown>;
    const bind = proto.bindFramebuffer;
    let target: unknown = null; // cible de dessin en cours : `null` pour l'écran
    proto.bindFramebuffer = function (kind, framebuffer) {
      if (kind !== 0x8ca8) target = framebuffer; // 0x8ca8 : READ_FRAMEBUFFER, qui ne change pas la cible de dessin
      return bind.call(this, kind, framebuffer);
    };
    let armed = false;
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const original = proto[name];
      proto[name] = function (...args) {
        if (target === null && !armed) {
          armed = true;
          // Fin de l'image d'animation en cours : tous ses dessins sont émis, rien d'autre n'a encore pu changer la scène.
          queueMicrotask(() => {
            const width = this.drawingBufferWidth;
            const height = this.drawingBufferHeight;
            const pixels = new Uint8Array(width * height * 4);
            const bound = this.getParameter(this.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
            if (bound) bind.call(this, this.FRAMEBUFFER, null);
            this.readPixels(0, 0, width, height, this.RGBA, this.UNSIGNED_BYTE, pixels);
            if (bound) bind.call(this, this.FRAMEBUFFER, bound);
            store.__firstFrame = { width, height, pixels };
          });
        }
        return original.apply(this, args);
      };
    }
  });
  await page.goto(url);
  await page.waitForFunction(() => window.__jr?.ready === true, null, { timeout: 60_000 });
  // Image au repos : plus aucun rendu depuis 400 ms.
  await expect
    .poll(
      async () => {
        const before = await page.evaluate(() => window.__jr!.renders);
        await page.waitForTimeout(400);
        return (await page.evaluate(() => window.__jr!.renders)) === before;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  const result = await page.evaluate(() => {
    const first = (window as unknown as { __firstFrame?: { width: number; height: number; pixels: Uint8Array } }).__firstFrame;
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    if (!first) return null;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    if (width !== first.width || height !== first.height) return { sameSize: false, drawn: 0, changed: 1, largest: 255 };
    // Tampon conservé en mode debug : l'image au repos se lit à tout moment.
    const now = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, now);
    let drawn = 0;
    let changed = 0;
    let largest = 0;
    for (let i = 0; i < now.length; i += 4) {
      if (first.pixels[i + 3] > 0) drawn += 1;
      const delta = Math.max(Math.abs(now[i] - first.pixels[i]), Math.abs(now[i + 1] - first.pixels[i + 1]), Math.abs(now[i + 2] - first.pixels[i + 2]), Math.abs(now[i + 3] - first.pixels[i + 3]));
      if (delta > largest) largest = delta;
      if (delta > 12) changed += 1;
    }
    const total = width * height;
    return { sameSize: true, drawn: drawn / total, changed: changed / total, largest };
  });
  expect(result, 'aucune image dessinée à l’écran n’a été relevée').not.toBeNull();
  expect(result!.sameSize, 'le canevas a changé de taille entre la première image et l’image au repos').toBe(true);
  return result!;
}
