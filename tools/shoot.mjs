// 截图脚本：三宽度（375 / 390 / 414）各截首页 + 报告页，另加分享卡原尺寸一张。
// 用 Chrome DevTools Protocol 设置精确移动视口（headless 窗口有 500px 最小宽度限制，
// 单靠 --window-size 无法得到 375 宽的真实布局）。不安装任何 npm 包。
// 用法：npm run shots   （需先 npm start）
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const OUT = resolve(ROOT, 'shots');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8093';
const PROFILE = resolve(ROOT, '.chrome-cdp');

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));
if (!CHROME) {
  console.error('未找到 Chrome，跳过截图');
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
rmSync(PROFILE, { recursive: true, force: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitPort() {
  const file = resolve(PROFILE, 'DevToolsActivePort');
  for (let i = 0; i < 60; i++) {
    if (existsSync(file)) {
      const txt = readFileSync(file, 'utf8').trim().split('\n');
      if (txt[0]) return Number(txt[0]);
    }
    await sleep(150);
  }
  throw new Error('Chrome DevTools 端口未就绪');
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  });
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const mid = ++id;
      pending.set(mid, { res, rej });
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  const open = new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', () => rej(new Error('WebSocket 连接失败')), { once: true });
  });
  return { send, events, open, close: () => ws.close() };
}

async function shootOne(port, job) {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent('about:blank')}`, {
    method: 'PUT',
  });
  const target = await res.json();
  const { send, events, open, close } = cdp(target.webSocketDebuggerUrl);
  await open;

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: job.w,
    height: job.h,
    deviceScaleFactor: 1,
    mobile: job.w < 500,
  });
  await send('Page.navigate', { url: job.url });

  // 等 load 完成
  for (let i = 0; i < 40; i++) {
    if (events.some((e) => e.method === 'Page.loadEventFired')) break;
    await sleep(100);
  }

  // 等首屏渲染出真内容（报告页要等 fetch 完成）
  const probe = `(() => {
    if (document.body?.dataset?.ready === '1') return true;
    const t = document.querySelector('#reportTitle');
    if (t && t.textContent && t.textContent !== '—') return true;
    return !!document.querySelector('#startBtn');
  })()`;
  let rendered = false;
  for (let i = 0; i < 40; i++) {
    const r = await send('Runtime.evaluate', { expression: probe, returnByValue: true });
    if (r.result.value) { rendered = true; break; }
    await sleep(120);
  }
  await sleep(300);

  if (job.after) {
    await send('Runtime.evaluate', { expression: job.after, awaitPromise: true });
    await sleep(600);
  }

  const metrics = await send('Runtime.evaluate', {
    expression: `({ doc: document.documentElement.scrollWidth, win: window.innerWidth, body: document.body.scrollWidth })`,
    returnByValue: true,
  });

  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
    fromSurface: true,
  });
  writeFileSync(resolve(OUT, job.name), Buffer.from(shot.data, 'base64'));
  close();
  await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
  const m = metrics.result.value;
  if (m) {
    const over = m.doc > m.win || m.body > m.win;
    return { rendered, extra: `横向溢出：${over ? `是 doc=${m.doc} body=${m.body} win=${m.win}` : `否 ${m.doc}/${m.win}`}` };
  }
  return { rendered, extra: '' };
}

const WIDTHS = [
  { w: 375, h: 812 },
  { w: 390, h: 844 },
  { w: 414, h: 896 },
];

const jobs = [];
for (const { w, h } of WIDTHS) {
  jobs.push({ name: `home-${w}.png`, url: `${BASE}/`, w, h });
  jobs.push({
    name: `report-${w}.png`,
    url: `${BASE}/?demo=1&name=${encodeURIComponent('小林')}`,
    w,
    h,
  });
  jobs.push({ name: `share-${w}.png`, url: `${BASE}/share.html`, w, h });
}
// 答题页与付费层验收图
jobs.push({ name: 'quiz-390.png', url: `${BASE}/`, w: 390, h: 844, after: `document.getElementById('startBtn').click();` });
// 第二屏解锁前后各一张（演示解锁，不接支付）
const paywallUrl = `${BASE}/?demo=1&name=${encodeURIComponent('小林')}`;
jobs.push({ name: 'paywall-locked-390.png', url: paywallUrl, w: 390, h: 844, after: `document.getElementById('paywall').scrollIntoView({block:'start'}); document.getElementById('paywall').classList.remove('is-unlocked');` });
jobs.push({ name: 'paywall-unlocked-390.png', url: paywallUrl, w: 390, h: 844, after: `document.getElementById('fakePayBtn').click(); document.getElementById('paywall').scrollIntoView({block:'start'});` });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--remote-debugging-port=0',
    `--user-data-dir=${PROFILE}`,
    'about:blank',
  ],
  { stdio: 'ignore' }
);

try {
  const port = await waitPort();
  for (const job of jobs) {
    const r = await shootOne(port, job);
    console.log(`${r.rendered ? 'OK  ' : 'WARN'} ${job.name}  ${job.w}×${job.h}  ${r.extra}`);
  }
} catch (err) {
  console.error(`截图失败：${err.message}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
}
