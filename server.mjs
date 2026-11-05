// 零依赖静态服务：仓库根即站点根，本地与 GitHub Pages 目录结构完全一致。
// 仅监听 127.0.0.1:8093（已登记于 D:\awkn-lab\PORTS.md）。启动：npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8093);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

// 根目录只放开站点文件；目录只放开静态资源目录，避免暴露服务端脚本与工具
const ROOT_FILES = new Set(['index.html', 'share.html', 'style.css', 'app.js', 'share.js', 'favicon.ico']);
const DIRS = new Set(['src', 'data', 'assets', 'shots']);

function resolvePath(urlPath) {
  const clean = urlPath.split('?')[0].split('#')[0];
  if (clean === '/' || clean === '') return join(ROOT, 'index.html');
  if (clean === '/share' || clean === '/share/') return join(ROOT, 'share.html');

  const parts = normalize(clean).replace(/^[/\\]+/, '').split(/[/\\]+/).filter(Boolean);
  if (parts.length === 1) {
    if (parts[0] === 'share.html') return join(ROOT, 'share.html');
    return ROOT_FILES.has(parts[0]) ? join(ROOT, parts[0]) : null;
  }
  if (!DIRS.has(parts[0])) return null;
  const full = resolve(ROOT, ...parts);
  return full.startsWith(ROOT) ? full : null;
}

const server = createServer(async (req, res) => {
  const file = resolvePath(req.url || '/');
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('404');
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('404');
  }
});

const t0 = process.hrtime.bigint();
server.listen(PORT, HOST, () => {
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(`心理测评 MVP 已启动：http://${HOST}:${PORT}/  （监听就绪 ${ms.toFixed(1)}ms）`);
  console.log('停止：Ctrl+C');
});
server.on('error', (err) => {
  console.error(`启动失败：${err.code || err.message}（端口 ${PORT} 可能被占用，未自动换端口）`);
  process.exit(1);
});
