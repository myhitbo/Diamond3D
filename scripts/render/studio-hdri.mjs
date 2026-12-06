#!/usr/bin/env node
/**
 * Prépare l'éclairage de studio du métal à partir d'une photo HDR (Radiance .hdr, équirectangulaire), par exemple
 * « brown_photostudio_01 » de Poly Haven (CC0, https://polyhaven.com/a/brown_photostudio_01).
 *
 *   node scripts/render/studio-hdri.mjs <source.hdr> <sortie.hdr> [largeur=512] [neutre=1]
 *
 * - réduit l'image à `largeur` × `largeur / 2` par moyenne de surface (aucune lumière perdue) ;
 * - `neutre` (0 à 1) ramène chaque pixel vers sa luminance : le studio photographié a des murs bruns, qui teintaient l'or blanc
 *   et le platine ; à 1, seule la lumière (forme, intensité) reste, et la couleur du métal vient du seul métal ;
 * - écrit un Radiance .hdr compressé par plages (RLE), lisible par RGBELoader de three.js.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [src, out, widthArg = '512', neutralArg = '1'] = process.argv.slice(2);
if (!src || !out) {
  console.error('usage : node scripts/render/studio-hdri.mjs <source.hdr> <sortie.hdr> [largeur] [neutre]');
  process.exit(1);
}

function readHdr(buf) {
  let pos = 0;
  const line = () => {
    const end = buf.indexOf(0x0a, pos);
    const s = buf.toString('latin1', pos, end);
    pos = end + 1;
    return s;
  };
  let l;
  while ((l = line()) !== '') if (!/^#\?|^FORMAT|^EXPOSURE|^GAMMA|^PRIMARIES|^#|^SOFTWARE|^PIXASPECT|^VIEW|^COLORCORR/.test(l)) throw new Error(`en-tête inattendu : ${l}`);
  const m = /-Y (\d+) \+X (\d+)/.exec(line());
  if (!m) throw new Error('dimensions non reconnues');
  const h = +m[1];
  const w = +m[2];
  const rgbe = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = rgbe.subarray(y * w * 4, (y + 1) * w * 4);
    if (buf[pos] === 2 && buf[pos + 1] === 2 && ((buf[pos + 2] << 8) | buf[pos + 3]) === w) {
      pos += 4;
      for (let c = 0; c < 4; c++) {
        let x = 0;
        while (x < w) {
          let n = buf[pos++];
          if (n > 128) {
            n -= 128;
            const v = buf[pos++];
            for (let i = 0; i < n; i++) row[(x++) * 4 + c] = v;
          } else for (let i = 0; i < n; i++) row[(x++) * 4 + c] = buf[pos++];
        }
      }
    } else {
      row.set(buf.subarray(pos, pos + w * 4));
      pos += w * 4;
    }
  }
  const f = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const e = rgbe[i * 4 + 3];
    const s = e ? Math.pow(2, e - 136) : 0;
    for (let c = 0; c < 3; c++) f[i * 3 + c] = rgbe[i * 4 + c] * s;
  }
  return { w, h, f };
}

function toRgbe(r, g, b) {
  const v = Math.max(r, g, b);
  if (v < 1e-32) return [0, 0, 0, 0];
  const e = Math.ceil(Math.log2(v) + 1e-9);
  const s = 256 / Math.pow(2, e);
  return [Math.min(255, Math.floor(r * s)), Math.min(255, Math.floor(g * s)), Math.min(255, Math.floor(b * s)), e + 128];
}

function writeHdr(w, h, f) {
  const parts = [Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`, 'latin1')];
  const chan = new Uint8Array(w);
  for (let y = 0; y < h; y++) {
    const px = [];
    for (let x = 0; x < w; x++) px.push(toRgbe(f[(y * w + x) * 3], f[(y * w + x) * 3 + 1], f[(y * w + x) * 3 + 2]));
    const bytes = [2, 2, w >> 8, w & 255];
    for (let c = 0; c < 4; c++) {
      for (let x = 0; x < w; x++) chan[x] = px[x][c];
      let x = 0;
      while (x < w) {
        let run = 1;
        while (x + run < w && run < 127 && chan[x + run] === chan[x]) run++;
        if (run >= 3) {
          bytes.push(128 + run, chan[x]);
          x += run;
          continue;
        }
        const start = x;
        while (x < w && x - start < 128) {
          if (x + 2 < w && chan[x] === chan[x + 1] && chan[x] === chan[x + 2]) break;
          x++;
        }
        bytes.push(x - start, ...chan.subarray(start, x));
      }
    }
    parts.push(Buffer.from(bytes));
  }
  return Buffer.concat(parts);
}

const { w, h, f } = readHdr(readFileSync(src));
const W = +widthArg;
const H = W / 2;
const neutral = +neutralArg;
if (w % W || h % H) throw new Error(`${w} × ${h} ne se divise pas en ${W} × ${H}`);
const kx = w / W;
const ky = h / H;
const o = new Float32Array(W * H * 3);
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let j = 0; j < ky; j++)
      for (let i = 0; i < kx; i++) {
        const k = ((y * ky + j) * w + x * kx + i) * 3;
        r += f[k];
        g += f[k + 1];
        b += f[k + 2];
      }
    const n = kx * ky;
    r /= n;
    g /= n;
    b /= n;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const k = (y * W + x) * 3;
    o[k] = r + (lum - r) * neutral;
    o[k + 1] = g + (lum - g) * neutral;
    o[k + 2] = b + (lum - b) * neutral;
  }
const buf = writeHdr(W, H, o);
writeFileSync(out, buf);
console.log(`${src} (${w} × ${h}) → ${out} (${W} × ${H}, ${buf.length} octets)`);
