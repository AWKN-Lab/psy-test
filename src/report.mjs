// 报告组装（纯函数）。规则 R-SC-08 / R-SC-10 / R-TX-01 / R-TX-02。
// 一切选取都基于分数与固定维序，同样作答必得同样文案。

import { DIM_ORDER } from './scoring.mjs';

const LEVEL_TAG = { high: '高', mid: '中', low: '低' };

function pool(dim, kind, level) {
  // 优势/盲点按高低位分池；关系建议、职业、关系匹配不分档
  if (kind === 'strength' || kind === 'blind') {
    const high = level === 'high' || level === 'mid';
    return dim[kind + (high ? 'High' : 'Low')];
  }
  return dim[kind];
}

export function buildReport(scored, copyDoc) {
  const dimMap = Object.fromEntries(copyDoc.dimensions.map((d) => [d.code, d]));
  const combo = copyDoc.combos.find((c) => c.key === scored.comboKey);
  if (!combo) throw new Error(`R-SC-07 组合文案缺失：${scored.comboKey}`);

  // R-SC-08：按偏离 50 的绝对值降序，同分按维序
  const byDev = [...scored.dims].sort((a, b) => {
    const da = Math.abs(a.pct - 50);
    const db = Math.abs(b.pct - 50);
    if (db !== da) return db - da;
    return DIM_ORDER.indexOf(a.code) - DIM_ORDER.indexOf(b.code);
  });

  const pick = (codes, kind, n) =>
    codes.slice(0, n).map((code) => {
      const d = dimMap[code];
      const lvl = scored.dims.find((x) => x.code === code).level;
      const arr = pool(d, kind, lvl);
      return { dim: code, dimName: d.name, level: lvl, text: arr[0] };
    });

  const topCode = scored.ranked[0].code;
  const topDim = scored.ranked[0];

  return {
    nickname: '',
    comboKey: combo.key,
    title: combo.title,
    narrative: `${combo.narrative}（本次${dimMap[topCode].name} ${topDim.pct}/100，落在${LEVEL_TAG[topDim.level]}区间。）`,
    levels: scored.dims.map((d) => ({
      code: d.code,
      name: dimMap[d.code].name,
      pct: d.pct,
      level: d.level,
      tag: LEVEL_TAG[d.level],
      desc: dimMap[d.code].level[d.level],
    })),
    radar: {
      labels: scored.dims.map((d) => dimMap[d.code].name),
      values: scored.dims.map((d) => d.pct),
      codes: scored.dims.map((d) => d.code),
    },
    strengths: pick(byDev.map((d) => d.code), 'strength', 3),
    blinds: pick(byDev.map((d) => d.code), 'blind', 3),
    relationTips: pick(byDev.map((d) => d.code), 'relationTip', 2),
    career: pick(byDev.map((d) => d.code), 'career', 3),
    relationMatch: pick(byDev.map((d) => d.code), 'relation', 3),
  };
}
