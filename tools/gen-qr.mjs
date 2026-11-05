// 生成分享卡右下角的二维码（构建期一次性产物，指向公网地址）。
// 用法：node tools/gen-qr.mjs   （可用 PUBLIC_URL 环境变量覆盖）
import QRCode from 'qrcode';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_TARGET = process.env.PUBLIC_URL || 'https://awkn-lab.github.io/psy-test/';
const OUT = resolve(ROOT, 'assets/qr.png');

mkdirSync(resolve(ROOT, 'assets'), { recursive: true });
await QRCode.toFile(OUT, URL_TARGET, {
  width: 480,
  margin: 1,
  errorCorrectionLevel: 'M',
  color: { dark: '#1e2233ff', light: '#ffffffff' },
});
console.log(`二维码已生成：${OUT}`);
console.log(`指向：${URL_TARGET}`);
