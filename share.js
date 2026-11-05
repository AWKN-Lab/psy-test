// 分享卡：Canvas 本地生成 1080×1440 PNG，提供下载与文案复制。
import { scoreAnswers } from './src/scoring.mjs';
import { buildReport } from './src/report.mjs';
import { drawShareCard, buildShareText, CARD_W, CARD_H } from './src/sharecard.mjs';
import { QR_DATA_URL, QR_TARGET } from './assets/qr-data.mjs';

const SHARE_KEY = 'psy_share_v1';
const PUBLIC_URL = QR_TARGET;
const DISCLAIMER = '本测评为性格倾向参考，不构成心理诊断';

const $ = (id) => document.getElementById(id);

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-show'), 2200);
}

function keywordOf(text) {
  const head = String(text).split(/[，。；]/)[0];
  return head.length > 14 ? `${head.slice(0, 14)}…` : head;
}

async function loadData() {
  let saved = null;
  try {
    const raw = localStorage.getItem(SHARE_KEY);
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  if (saved && saved.title && saved.levels) return saved;

  // 没有本机结果时，现场算一份演示结果（不改动用户的作答记录）
  const [qdoc, copyDoc] = await Promise.all([
    fetch('./data/questions.json').then((r) => r.json()),
    fetch('./data/copy.json').then((r) => r.json()),
  ]);
  const target = { O: [5, 1], C: [3, 3], E: [5, 2], A: [3, 2], N: [3, 3] };
  const answers = {};
  for (const q of qdoc.questions) {
    const [pos, neg] = target[q.dim];
    answers[q.id] = q.direction === 1 ? pos : neg;
  }
  const r = buildReport(scoreAnswers(qdoc, answers), copyDoc);
  return {
    nickname: '演示用户',
    title: r.title,
    comboKey: r.comboKey,
    radar: r.radar,
    levels: r.levels,
    strengths: r.strengths.map((s) => s.text),
    date: new Date().toLocaleDateString('zh-CN'),
  };
}

function loadImage(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

let data = null;
let canvas = null;

async function boot() {
  data = await loadData();
  if (!Array.isArray(data.strengths) || data.strengths.length < 3) {
    data.strengths = (data.levels || []).slice(0, 3).map((l) => l.name);
  }
  data.keywords = data.strengths.slice(0, 3).map(keywordOf);
  data.disclaimer = DISCLAIMER;

  canvas = $('card');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const qr = await loadImage(QR_DATA_URL);
  drawShareCard(ctx, data, qr);

  $('shareMeta').textContent = `${CARD_W}×${CARD_H} · ${data.title} · 二维码指向公网页`;

  $('downloadBtn').addEventListener('click', () => {
    canvas.toBlob((blob) => {
      if (!blob) {
        toast('生成失败，请刷新重试');
        return;
      }
      const name = `psy-${(data.title || 'report').replace(/[^\w\u4e00-\u9fa5]/g, '')}.png`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast(`已生成 ${Math.round(blob.size / 1024)} KB，文件名 ${name}`);
      if (isIOS()) {
        $('iosTip').hidden = false;
        toast('iOS：若未自动保存，长按图片存储到相簿');
      }
      document.body.dataset.downloaded = String(blob.size);
    }, 'image/png');
  });

  $('copyBtn').addEventListener('click', async () => {
    const text = buildShareText(data, PUBLIC_URL);
    try {
      await navigator.clipboard.writeText(text);
      toast('分享文案已复制');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? '分享文案已复制' : '复制失败，请手动选择文案');
    }
  });

  document.body.dataset.ready = '1';
}

boot().catch((err) => toast(`加载失败：${err.message}`));
