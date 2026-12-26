// 页面逻辑：首页 → 一屏一题 → 报告两屏。数据只走 localStorage（昵称 + 作答）。
import { scoreAnswers } from './src/scoring.js';
import { buildReport } from './src/report.js';
import { radarSvg } from './src/radar.js';

const STORE_KEY = 'psy_mvp_v1';
const SHARE_KEY = 'psy_share_v1';
const TOTAL = 35;

const $ = (id) => document.getElementById(id);
const state = { qdoc: null, copyDoc: null, answers: {}, idx: 0, report: null, nickname: '' };
let advanceTimer;

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('is-show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('is-show'), 2200);
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function saveStore() {
  localStorage.setItem(
    STORE_KEY,
    JSON.stringify({ nickname: state.nickname, answers: state.answers, updatedAt: Date.now() })
  );
}

function show(screenId) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('is-active'));
  $(screenId).classList.add('is-active');
  $('topbar').hidden = screenId !== 'screen-quiz';
}

function answeredCount() {
  return Object.keys(state.answers).length;
}

function firstUnanswered() {
  const i = state.qdoc.questions.findIndex((q) => state.answers[q.id] === undefined);
  return i < 0 ? 0 : i;
}

// ---------- 答题 ----------
function renderQuestion() {
  // 返回上一题或重新开始后，旧题不能再触发翻页。
  clearTimeout(advanceTimer);
  const q = state.qdoc.questions[state.idx];
  $('qindex').textContent = `第 ${state.idx + 1} 题`;
  $('qtext').textContent = q.text;
  $('stepLabel').textContent = `${state.idx + 1} / ${TOTAL}`;
  $('progressBar').style.width = `${((state.idx + 1) / TOTAL) * 100}%`;
  $('prevBtn').disabled = state.idx === 0;

  const box = $('options');
  box.innerHTML = '';
  for (const l of state.qdoc.meta.likert) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option' + (state.answers[q.id] === l.value ? ' is-picked' : '');
    btn.innerHTML = `<span class="dot"></span><span>${l.label}</span>`;
    btn.addEventListener('click', () => pick(q, l.value, btn));
    box.appendChild(btn);
  }
}

function pick(q, value, btn) {
  state.answers[q.id] = value;
  saveStore();
  btn.parentElement.querySelectorAll('.option').forEach((o) => o.classList.remove('is-picked'));
  btn.classList.add('is-picked');
  // 240ms 内允许改选，只按最后一次选择翻一页。
  clearTimeout(advanceTimer);
  advanceTimer = setTimeout(() => {
    if (state.idx < TOTAL - 1) {
      state.idx += 1;
      renderQuestion();
    } else {
      finish();
    }
  }, 240);
}

function finish() {
  const missing = state.qdoc.questions.filter((q) => state.answers[q.id] === undefined);
  if (missing.length) {
    state.idx = state.qdoc.questions.indexOf(missing[0]);
    renderQuestion();
    toast(`还有 ${missing.length} 题没答，已跳到下一题`);
    return;
  }
  try {
    const scored = scoreAnswers(state.qdoc, state.answers);
    state.report = buildReport(scored, state.copyDoc);
    state.report.nickname = state.nickname;
    renderReport();
    show('screen-report');
    window.scrollTo({ top: 0 });
  } catch (err) {
    toast(`出报告失败：${err.message}`);
  }
}

// ---------- 报告 ----------
function renderList(el, items) {
  el.innerHTML = items.map((it) => `<li>${it.text}</li>`).join('');
}

function renderReport() {
  const r = state.report;
  $('reportOwner').textContent = r.nickname ? `${r.nickname}的画像` : '你的画像';
  $('reportTitle').textContent = r.title;
  $('reportKey').textContent = `${r.comboKey.replace('+', ' + ')} 两维最突出`;
  $('narrative').textContent = r.narrative;
  $('radar').innerHTML = radarSvg(r.radar);

  $('dimLegend').innerHTML = r.levels
    .map(
      (d) =>
        `<li><span>${d.name} ${d.pct}</span><span class="tag ${d.level}">${d.tag}</span></li>`
    )
    .join('');

  renderList($('strengths'), r.strengths);
  renderList($('blinds'), r.blinds);
  renderList($('relationTips'), r.relationTips);
  renderList($('careerList'), r.career);
  renderList($('relationList'), r.relationMatch);

  $('paywall').classList.remove('is-unlocked');

  localStorage.setItem(
    SHARE_KEY,
    JSON.stringify({
      nickname: r.nickname,
      title: r.title,
      comboKey: r.comboKey,
      radar: r.radar,
      levels: r.levels,
      strengths: r.strengths.map((s) => s.text),
      date: new Date().toLocaleDateString('zh-CN'),
    })
  );
}

// ---------- 演示数据（截图与验收用，不影响真实作答） ----------
function demoAnswers() {
  const target = { O: [5, 1], C: [3, 3], E: [5, 2], A: [3, 2], N: [3, 3] };
  const out = {};
  for (const q of state.qdoc.questions) {
    const [pos, neg] = target[q.dim];
    out[q.id] = q.direction === 1 ? pos : neg;
  }
  return out;
}

// ---------- 启动 ----------
async function boot() {
  const [qdoc, copyDoc] = await Promise.all([
    fetch('./data/questions.json').then((r) => r.json()),
    fetch('./data/copy.json').then((r) => r.json()),
  ]);
  state.qdoc = qdoc;
  state.copyDoc = copyDoc;

  const params = new URLSearchParams(location.search);
  const stored = loadStore();
  if (stored) {
    state.nickname = stored.nickname || '';
    state.answers = stored.answers || {};
    $('nickname').value = state.nickname;
  }

  // 先绑定全部交互，再处理演示直达（否则演示模式下按钮无监听）
  bindEvents();

  const n = answeredCount();
  if (n > 0) $('startBtn').textContent = `继续测评（已答 ${n} / ${TOTAL}）`;

  if (params.get('demo') === '1') {
    state.nickname = params.get('name') || '演示用户';
    state.answers = demoAnswers();
    finish();
  }
}

function bindEvents() {
  $('startBtn').addEventListener('click', () => {
    state.nickname = $('nickname').value.trim().slice(0, 12);
    saveStore();
    state.idx = firstUnanswered();
    renderQuestion();
    show('screen-quiz');
  });
  $('prevBtn').addEventListener('click', () => {
    if (state.idx > 0) {
      state.idx -= 1;
      renderQuestion();
    }
  });
  $('restartBtn').addEventListener('click', () => {
    state.answers = {};
    state.idx = 0;
    saveStore();
    renderQuestion();
  });
  $('toPaywallBtn').addEventListener('click', () => {
    $('paywall').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  $('fakePayBtn').addEventListener('click', () => {
    $('paywall').classList.add('is-unlocked');
    toast('MVP 未接支付（TODO）。这是演示解锁。');
  });
  $('shareBtn').addEventListener('click', () => window.open('./share.html', '_blank'));
  $('retestBtn').addEventListener('click', () => {
    state.answers = {};
    state.idx = 0;
    saveStore();
    show('screen-intro');
    $('startBtn').textContent = '开始测评';
    window.scrollTo({ top: 0 });
  });
  $('backTopBtn').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
}

boot().catch((err) => toast(`加载失败：${err.message}`));
