// 计分引擎（纯函数，浏览器与自检共用）
// 链条：作答 → 逐题折算（配数）→ 维度求和（取数）→ 归一化分档 → 最高两维组合
// 规则编号见 data/rules.json，R-SC-01 ~ R-SC-07。

export const DIM_ORDER = ['O', 'C', 'E', 'A', 'N'];
const SUM_MIN = 7;
const SUM_MAX = 35;
const SPAN = SUM_MAX - SUM_MIN;

export class ScoringError extends Error {}

function assertValue(v, id) {
  if (!Number.isInteger(v) || v < 1 || v > 5) {
    throw new ScoringError(`R-SC-01 不合规作答：${id}=${v}`);
  }
}

// R-SC-02：反向题 6−v，正向题原值
export function itemValue(q, v) {
  assertValue(v, q.id);
  return q.direction === -1 ? 6 - v : v;
}

// R-SC-05：分档
export function levelOf(pct) {
  if (pct >= 67) return 'high';
  if (pct <= 33) return 'low';
  return 'mid';
}

export function sumToPct(sum) {
  // R-SC-04
  return Math.round(((sum - SUM_MIN) / SPAN) * 100);
}

// C2/M2：导入或改题时可能缺行或重复；先核题库结构，再折算。
function checkedQuestions(qdoc) {
  const qs = qdoc?.questions;
  const perDim = 7;
  if (!Array.isArray(qs) || qs.length !== perDim * DIM_ORDER.length) {
    throw new ScoringError('题库无效：必须有 35 题，不生成报告');
  }
  const ids = new Set();
  const counts = new Map(DIM_ORDER.map((code) => [code, 0]));
  for (const q of qs) {
    if (!q || !counts.has(q.dim) || typeof q.id !== 'string' ||
        !q.id.startsWith(`Q-${q.dim}-`) || !q.id.slice(`Q-${q.dim}-`.length).trim() ||
        ids.has(q.id) || (q.direction !== 1 && q.direction !== -1)) {
      throw new ScoringError('题库无效：请核对题号、维度和计分方向，不生成报告');
    }
    ids.add(q.id);
    counts.set(q.dim, counts.get(q.dim) + 1);
  }
  if ([...counts.values()].some((n) => n !== perDim)) {
    throw new ScoringError('题库无效：每个维度必须有 7 题，不生成报告');
  }
  return qs;
}

/**
 * @param {{questions: Array<{id:string, dim:string, direction:number}>}} qdoc
 * @param {Record<string, number>} answers
 */
export function scoreAnswers(qdoc, answers) {
  const questions = checkedQuestions(qdoc);
  const missing = questions.filter((q) => answers[q.id] === undefined);
  if (missing.length) {
    throw new ScoringError(`R-SC-09 缺答 ${missing.length} 题，不生成报告`);
  }

  const sums = Object.fromEntries(DIM_ORDER.map((c) => [c, 0]));
  const detail = [];
  for (const q of questions) {
    const v = itemValue(q, answers[q.id]);
    sums[q.dim] += v;
    detail.push({ id: q.id, dim: q.dim, raw: answers[q.id], used: v });
  }

  const dims = DIM_ORDER.map((code) => {
    const sum = sums[code];
    const pct = sumToPct(sum);
    return { code, sum, pct, level: levelOf(pct) };
  });

  const ranked = [...dims].sort((a, b) => {
    if (b.pct !== a.pct) return b.pct - a.pct;
    return DIM_ORDER.indexOf(a.code) - DIM_ORDER.indexOf(b.code);
  });
  const top2 = ranked.slice(0, 2).map((d) => d.code);
  const comboKey = DIM_ORDER.filter((c) => top2.includes(c)).join('+');

  return { dims, ranked, top2, comboKey, detail, answered: questions.length };
}
