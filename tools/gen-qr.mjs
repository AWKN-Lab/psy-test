// 生成分享卡右下角的二维码（构建期一次性产物，指向公网地址）。
// 同时导出两样东西：
//   assets/qr.png        给人看 / 给 <img> 用
//   assets/qr-data.mjs   给 Canvas 用的 data URL（同源内联，不会污染画布导致下载失败）
// 用法：node tools/gen-qr.mjs   （可用 PUBLIC_URL 环境变量覆盖）
import QRCode from 'qrcode';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_TARGET = process.env.PUBLIC_URL || 'https://raw.githack.com/AWKN-Lab/psy-test/main/index.html';
const OUT_PNG = resolve(ROOT, 'assets/qr.png');
const OUT_MOD = resolve(ROOT, 'assets/qr-data.mjs');

mkdirSync(resolve(ROOT, 'assets'), { recursive: true });
await QRCode.toFile(OUT_PNG, URL_TARGET, {
  width: 480,
  margin: 1,
  errorCorrectionLevel: 'M',
  color: { dark: '#1e2233ff', light: '#ffffffff' },
});
const dataUrl = await QRCode.toDataURL(URL_TARGET, {
  width: 480,
  margin: 1,
  errorCorrectionLevel: 'M',
  color: { dark: '#1e2233ff', light: '#ffffffff' },
});
writeFileSync(OUT_MOD, `// 由 tools/gen-qr.mjs 生成，请勿手改。\nexport const QR_TARGET = ${JSON.stringify(URL_TARGET)};\nexport const QR_DATA_URL = ${JSON.stringify(dataUrl)};\n`);

console.log(`二维码已生成：${OUT_PNG}`);
console.log(`内联模块：${OUT_MOD}`);
console.log(`指向：${URL_TARGET}`);
