// 二维码解码验证：真正把 PNG 像素交给解码器，解出的字符串必须等于目标地址。
// 用法：node tools/verify-qr.mjs [png 路径...]（默认校验 assets/qr.png 与分享卡成品）
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { QR_TARGET } from '../assets/qr-data.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECT = 'https://gopai.com.cn/psy/';

function decode(p) {
  const png = PNG.sync.read(readFileSync(p));
  const data = new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.length);
  const r = jsQR(data, png.width, png.height);
  return { text: r?.data || null, w: png.width, h: png.height };
}

const targets = process.argv.slice(2);
if (!targets.length) {
  targets.push(resolve(ROOT, 'assets/qr.png'));
  const dir = resolve(ROOT, 'shots/downloads');
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.png'))) targets.push(resolve(dir, f));
  }
}

console.log(`模块常量 QR_TARGET = ${QR_TARGET}`);
let bad = 0;
for (const p of targets) {
  const { text, w, h } = decode(p);
  const ok = text === EXPECT;
  if (!ok) bad++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${basename(p)}  ${w}×${h}`);
  console.log(`     解码 = ${text}`);
}
console.log(bad ? `结论：${bad} 个未通过` : `结论：全部解出 ${EXPECT}`);
process.exitCode = bad ? 1 : 0;
