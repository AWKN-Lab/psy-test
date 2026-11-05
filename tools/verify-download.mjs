// 真实点击下载验证：用 Chrome 打开分享卡页 → 点「保存/下载」→ 检查落盘文件与字节数。
// 用法：npm run verify:download （需先 npm start）
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const DOWNLOADS = resolve(ROOT, 'shots/downloads');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8093';
const PROFILE = resolve(ROOT, '.chrome-dl');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));

if (!CHROME) {
  console.error('未找到 Chrome，无法做下载验证');
  process.exit(1);
}
rmSync(PROFILE, { recursive: true, force: true });
rmSync(DOWNLOADS, { recursive: true, force: true });
mkdirSync(DOWNLOADS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${PROFILE}`, 'about:blank'], { stdio: 'ignore' });

async function port() {
  const f = resolve(PROFILE, 'DevToolsActivePort');
  for (let i = 0; i < 80; i++) {
    if (existsSync(f)) return Number(readFileSync(f, 'utf8').split('\n')[0]);
    await sleep(120);
  }
  throw new Error('DevTools 端口未就绪');
}

function cdp(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.rej(new Error(m.error.message)) : p.res(m.result);
    } else if (m.method) {
      events.push(m);
    }
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id;
    pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  return { send, events, open: new Promise((r) => ws.addEventListener('open', r, { once: true })), close: () => ws.close() };
}

try {
  const port_ = await port();
  const res = await fetch(`http://127.0.0.1:${port_}/json/new?${encodeURIComponent(`${BASE}/share.html`)}`, { method: 'PUT' });
  const target = await res.json();
  const { send, events, open, close } = cdp(target.webSocketDebuggerUrl);
  await open;

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS, eventsEnabled: true });
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  let ready = false;
  for (let i = 0; i < 60; i++) {
    const r = await send('Runtime.evaluate', {
      expression: `document.body?.dataset?.ready === '1'`,
      returnByValue: true,
    });
    if (r.result.value) { ready = true; break; }
    await sleep(150);
  }
  console.log(`分享卡页就绪：${ready}`);
  if (!ready) {
    const bad = events.filter((e) => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded');
    for (const e of bad.slice(-6)) {
      const d = e.params?.exceptionDetails || e.params?.entry || {};
      console.log(`  页面报错：${(d.exception?.description || d.text || '').split('\n')[0]}`);
    }
    const tip = await send('Runtime.evaluate', { expression: `document.getElementById('toast')?.textContent || ''`, returnByValue: true });
    console.log(`  页面提示：${tip.result.value}`);
    const res2 = await send('Runtime.evaluate', {
      expression: `(async () => {
        const list = performance.getEntriesByType('resource').map((e) => e.name.replace(location.origin, '')).slice(-12);
        let mod = 'n/a';
        try { mod = (await fetch('./src/scoring.mjs')).status; } catch (e) { mod = 'fetch失败:' + e.message; }
        return { list, mod };
      })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    console.log(`  已加载资源：${JSON.stringify(res2.result.value?.list)}`);
    console.log(`  scoring.mjs 探测：${res2.result.value?.mod}`);
    const meta = await send('Runtime.evaluate', {
      expression: `JSON.stringify({ t: document.title, u: location.href, head: document.body?.innerText?.slice(0, 60) })`,
      returnByValue: true,
    });
    console.log(`  页面身份：${meta.result.value}`);
  }

  const before = readdirSync(DOWNLOADS).filter((f) => !f.endsWith('.crdownload'));
  await send('Runtime.evaluate', {
    expression: `document.getElementById('downloadBtn').click(); 1`,
    returnByValue: true,
  });

  let files = [];
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    files = readdirSync(DOWNLOADS).filter((f) => f.endsWith('.png') && !f.endsWith('.crdownload'));
    if (files.length > before.length || files.length > 0) break;
  }

  const sizeInPage = await send('Runtime.evaluate', {
    expression: `document.body.dataset.downloaded || '0'`,
    returnByValue: true,
  });

  if (!files.length) {
    console.error('FAIL 未产生下载文件');
    process.exitCode = 1;
  } else {
    for (const f of files) {
      const p = resolve(DOWNLOADS, f);
      const st = statSync(p);
      console.log(`OK   文件：${p}`);
      console.log(`     字节数：${st.size}（页面报告 ${sizeInPage.result.value}）`);
    }
  }
  close();
} catch (err) {
  console.error(`下载验证失败：${err.message}`);
  process.exitCode = 1;
} finally {
  chrome.kill();
}
