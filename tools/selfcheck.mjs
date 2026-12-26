// 自检脚本。照 liangxiangrun-bazi 的「规则编号 + 校验清单」组织：
// 产物不信任自己，另写一份逐题直算的参考实现交叉核对。
// 用法：node tools/selfcheck.mjs      退出码 0 = 全过，1 = 有 FAIL

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ScoringError, scoreAnswers, DIM_ORDER, sumToPct, levelOf } from '../src/scoring.js';
import { buildReport } from '../src/report.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const load = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));

const qdoc = load('data/questions.json');
const copyDoc = load('data/copy.json');
const rulesDoc = load('data/rules.json');

const results = [];
const check = (id, name, fn) => {
  try {
    const detail = fn();
    results.push({ id, name, ok: true, detail });
  } catch (err) {
    results.push({ id, name, ok: false, detail: err.message });
  }
};
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

// ---- 参考实现：逐题手算，不经过 scoring.mjs ----
function reference(sumAnswers) {
  const byDim = {};
  for (const q of qdoc.questions) {
    const raw = sumAnswers[q.id];
    const used = q.direction === -1 ? 6 - raw : raw;
    byDim[q.dim] = (byDim[q.dim] || 0) + used;
  }
  return Object.fromEntries(DIM_ORDER.map((c) => [c, Math.round(((byDim[c] - 7) / 28) * 100)]));
}

const makeAnswers = (fn) => Object.fromEntries(qdoc.questions.map((q) => [q.id, fn(q)]));
const answersAll = (v) => makeAnswers(() => v);
const answersAlt = makeAnswers((q) => (q.index % 2 ? 1 : 5));

// 固定种子随机，供组合覆盖测试
function lcg(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

const GOLDEN_PATH = resolve(ROOT, 'data/golden_expect.json');

// ========== 题库层 ==========
check('C01', '题数 35', () => must(qdoc.questions.length === 35, `实际 ${qdoc.questions.length}`) || '35');
check('C02', '每维 7 题', () => {
  for (const c of DIM_ORDER) {
    const n = qdoc.questions.filter((q) => q.dim === c).length;
    must(n === 7, `${c} 有 ${n} 题`);
  }
  return '5 维各 7';
});
check('C03', '题 ID 唯一', () => {
  const ids = new Set(qdoc.questions.map((q) => q.id));
  must(ids.size === 35, `唯一 ${ids.size}`);
  return '35 个唯一';
});
check('C04', '题 ID 与维度匹配', () => {
  qdoc.questions.forEach((q) => must(q.id.startsWith(`Q-${q.dim}-`), q.id));
  return '一致';
});
check('C05', 'direction 只取 ±1', () => {
  qdoc.questions.forEach((q) => must(q.direction === 1 || q.direction === -1, q.id));
  return '全部合法';
});
check('C06', '每维至少 1 道反向题', () => {
  const rev = DIM_ORDER.map((c) => qdoc.questions.filter((q) => q.dim === c && q.direction === -1).length);
  rev.forEach((n, i) => must(n >= 1, `${DIM_ORDER[i]} 无反向题`));
  const total = rev.reduce((a, b) => a + b, 0);
  must(total >= 10 && total <= 20, `反向总数 ${total} 超出 10–20`);
  return `${rev.join('/')}，合计 ${total}`;
});
check('C07', '题面长度 8–60 字', () => {
  for (const q of qdoc.questions) {
    const n = [...q.text].length;
    must(n >= 8 && n <= 60, `${q.id} 长度 ${n}`);
  }
  return '全部合规';
});
check('C08', 'Likert 5 档', () => {
  must(qdoc.meta.likert.length === 5, '档数不对');
  qdoc.meta.likert.forEach((l, i) => must(l.value === i + 1, `值 ${l.value}`));
  return '1–5 连续';
});
check('C09', '维度定义 5 个且代码固定', () => {
  must(qdoc.meta.dimensions.map((d) => d.code).join('') === DIM_ORDER.join(''), '维序不符');
  return 'O,C,E,A,N';
});

// ========== 规则层 ==========
check('C10', '规则编号唯一', () => {
  const ids = rulesDoc.rules.map((r) => r.id);
  must(new Set(ids).size === ids.length, '有重复编号');
  return `${ids.length} 条`;
});
check('C11', 'R-SC-01~10 齐备', () => {
  for (let i = 1; i <= 10; i++) {
    const id = `R-SC-${String(i).padStart(2, '0')}`;
    must(rulesDoc.rules.some((r) => r.id === id), `缺 ${id}`);
  }
  return '10 条计分规则';
});
check('C12', 'R-TX-01~05 齐备', () => {
  for (let i = 1; i <= 5; i++) {
    const id = `R-TX-${String(i).padStart(2, '0')}`;
    must(rulesDoc.rules.some((r) => r.id === id), `缺 ${id}`);
  }
  return '5 条文案规则';
});

// ========== 文案层 ==========
check('C13', '组合文案 10 种', () => must(copyDoc.combos.length === 10, `实际 ${copyDoc.combos.length}`) || '10');
check('C14', '组合键唯一且按维序', () => {
  const keys = copyDoc.combos.map((c) => c.key);
  must(new Set(keys).size === 10, '键重复');
  const expect = [];
  for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) expect.push(`${DIM_ORDER[i]}+${DIM_ORDER[j]}`);
  must(expect.every((k) => keys.includes(k)), `缺组合：${expect.filter((k) => !keys.includes(k))}`);
  return 'C(5,2)=10 全齐';
});
check('C15', '每个组合有标题', () => copyDoc.combos.forEach((c) => must(c.title && c.title.length >= 4, c.key)) || '10/10');
check('C16', '组合叙事 ≥ 60 字', () => {
  for (const c of copyDoc.combos) {
    const n = [...c.narrative].length;
    must(n >= 60, `${c.key} 仅 ${n} 字`);
  }
  return `最短 ${Math.min(...copyDoc.combos.map((c) => [...c.narrative].length))} 字`;
});
check('C17', '每维三档描述齐', () => {
  for (const d of copyDoc.dimensions) {
    for (const l of ['high', 'mid', 'low']) must(d.level[l] && d.level[l].length >= 10, `${d.code}.${l}`);
  }
  return '5×3';
});
check('C18', '每维优势池 ≥ 2', () => {
  for (const d of copyDoc.dimensions) {
    must(d.strengthHigh.length >= 2 && d.strengthLow.length >= 2, d.code);
  }
  return '5×2×2';
});
check('C19', '每维盲点池 ≥ 2', () => {
  for (const d of copyDoc.dimensions) {
    must(d.blindHigh.length >= 2 && d.blindLow.length >= 2, d.code);
  }
  return '5×2×2';
});
check('C20', '每维关系建议池 ≥ 2', () => {
  for (const d of copyDoc.dimensions) must(d.relationTip.length >= 2, d.code);
  return '5×2';
});
check('C21', '每维职业池 ≥ 2', () => {
  for (const d of copyDoc.dimensions) must(d.career.length >= 2, d.code);
  return '5×2';
});
check('C22', '每维关系匹配池 ≥ 2', () => {
  for (const d of copyDoc.dimensions) must(d.relation.length >= 2, d.code);
  return '5×2';
});

// ========== 计分层（交叉直算） ==========
const golden = {};
for (const [name, ans] of [['all1', answersAll(1)], ['all5', answersAll(5)], ['alt', answersAlt]]) {
  check(`C23-${name}`, `${name} 作答与直算一致`, () => {
    const got = scoreAnswers(qdoc, ans);
    const ref = reference(ans);
    for (const d of got.dims) must(d.pct === ref[d.code], `${d.code} 引擎 ${d.pct} ≠ 直算 ${ref[d.code]}`);
    golden[name] = {
      dims: Object.fromEntries(got.dims.map((d) => [d.code, d.pct])),
      levels: Object.fromEntries(got.dims.map((d) => [d.code, levelOf(d.pct)])),
      comboKey: got.comboKey,
    };
    return got.dims.map((d) => `${d.code}${d.pct}`).join(' ');
  });
}
check('C26', '缺答被拦截', () => {
  const ans = answersAll(3);
  delete ans[qdoc.questions[0].id];
  let thrown = false;
  try { scoreAnswers(qdoc, ans); } catch (e) { thrown = /R-SC-09/.test(e.message); }
  must(thrown, '未按 R-SC-09 拒绝');
  return '拒绝出报告';
});
check('C27', '越界值被拦截', () => {
  const bad = [];
  for (const v of [0, 6]) {
    const ans = answersAll(3);
    ans[qdoc.questions[0].id] = v;
    try { scoreAnswers(qdoc, ans); bad.push(`未拒 ${v}`); } catch (e) { if (!/R-SC-01/.test(e.message)) bad.push(`错码 ${v}`); }
  }
  must(bad.length === 0, bad.join('; '));
  return '0 与 6 均拒绝';
});

// ========== 报告层 ==========
check('C28', '报告条数与 10 组合可出', () => {
  const seen = new Set();
  const rand = lcg(20261104);
  for (let i = 0; i < 240; i++) {
    const ans = makeAnswers(() => 1 + Math.floor(rand() * 5));
    const r = buildReport(scoreAnswers(qdoc, ans), copyDoc);
    must(r.strengths.length === 3, '优势条数');
    must(r.blinds.length === 3, '盲点条数');
    must(r.relationTips.length === 2, '关系建议条数');
    must(r.career.length === 3 && r.relationMatch.length === 3, '付费条目');
    must(r.narrative && r.title, '标题或描述缺失');
    seen.add(r.comboKey);
  }
  must(seen.size === 10, `只覆盖 ${seen.size}/10 组合`);
  return '240 组抽样覆盖 10/10';
});

// ========== 红线层 ==========
const FORBIDDEN = ['八字', '命理', '占卜', '算命', '运势', '五行', '大运', '流年', '神煞', '星盘', '塔罗', '风水', '正财', '偏财', '紫微', '斗数'];
check('C29', '禁词为零且免责声明在位', () => {
  const texts = [JSON.stringify(qdoc), JSON.stringify(copyDoc)];
  for (const f of ['index.html', 'share.html', 'app.js', 'share.js', 'src/sharecard.js']) {
    const p = resolve(ROOT, f);
    if (existsSync(p)) texts.push(readFileSync(p, 'utf8'));
  }
  const hit = FORBIDDEN.filter((w) => texts.some((t) => t.includes(w)));
  must(hit.length === 0, `命中禁词：${hit.join('、')}`);
  const disc = copyDoc.disclaimer;
  const html = resolve(ROOT, 'index.html');
  const share = resolve(ROOT, 'share.html');
  must(existsSync(html) && readFileSync(html, 'utf8').includes(disc), 'index.html 缺免责声明');
  must(existsSync(share) && readFileSync(share, 'utf8').includes(disc), 'share.html 缺免责声明');
  return '0 禁词，两页免责声明在位';
});

// C2/M2 入口契约：题库坏了不能照常算出报告。用真实题库和真实报告组装函数。
const baselineRows = qdoc.questions;
const replaceRow = (index, patch) => baselineRows.map((q, i) => i === index ? { ...q, ...patch } : q);
const fullAnswers = Object.fromEntries(baselineRows.map((q) => [q.id, q.direction === 1 ? 5 : 1]));
const otherDim = baselineRows.find((q) => q.dim !== baselineRows[0].dim).dim;
const wrongId = `Q-${otherDim}-moved`;
const cases = [
  ['empty', []],
  ['short', baselineRows.slice(1)],
  ['extra', [...baselineRows, baselineRows[0]]],
  ['duplicate', [baselineRows[1], ...baselineRows.slice(1)]],
  ['uneven', replaceRow(0, { dim: otherDim, id: wrongId })],
  ['unknown-dim', replaceRow(0, { dim: 'X', id: 'Q-X-01' })],
  ['mismatched-id', replaceRow(0, { id: wrongId })],
  ['blank-id', replaceRow(0, { id: 'Q-O- ' })],
  ['direction', replaceRow(0, { direction: 0 })],
  ['null-row', [null, ...baselineRows.slice(1)]],
  ['missing-list', undefined],
];
for (const [name, questions] of cases) {
  check(`C31-${name}`, '异常题库不出报告', () => {
    const answers = { ...fullAnswers, [wrongId]: 5, 'Q-X-01': 5, 'Q-O- ': 5 };
    try { buildReport(scoreAnswers({ questions }, answers), copyDoc); }
    catch (e) {
      must(e instanceof ScoringError && e.message.includes('题库无效'), `错因：${e.message}`);
      return '已拒绝';
    }
    throw new Error('异常题库仍生成了报告');
  });
}
check('C32', '有效题库换序后仍生成相同报告', () => {
  const forward = buildReport(scoreAnswers(qdoc, fullAnswers), copyDoc);
  const reverse = buildReport(scoreAnswers({ questions: [...baselineRows].reverse() }, fullAnswers), copyDoc);
  must(forward.radar.values.every((v) => v === 100), '满分样本不符');
  must(JSON.stringify(forward) === JSON.stringify(reverse), '题序影响了报告');
  return '五维均为 100，换序报告一致';
});

// 冻结黄金基准：首次写入，之后每次比对
const oldGolden = existsSync(GOLDEN_PATH) ? load('data/golden_expect.json') : null;
if (!oldGolden) writeFileSync(GOLDEN_PATH, JSON.stringify(golden, null, 2) + '\n', 'utf8');
check('C30', '黄金基准未漂移', () => {
  if (!oldGolden) return '首次写入基准';
  must(JSON.stringify(oldGolden) === JSON.stringify(golden), '分数与冻结基准不一致');
  return '一致';
});

const pass = results.filter((r) => r.ok).length;
const fail = results.length - pass;
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id.padEnd(10)} ${r.name}  —  ${r.detail}`);
}
console.log(`\n合计 ${results.length} 项：${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
