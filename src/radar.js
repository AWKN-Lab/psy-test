// 雷达图（手写 SVG，无外部依赖）。5 维固定顺序 O,C,E,A,N。
// 同一份函数供报告页与分享卡复用，保证两处图形一致。
// 画布留白 320×280，标签一律水平居中，任何宽度下都不会被 viewBox 裁掉。

const W = 320;
const H = 280;
const CX = 160;
const CY = 140;
const R = 80;
const LABEL_R = 1.2;
const RINGS = [0.25, 0.5, 0.75, 1];

function point(i, ratio, total, radius = R) {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / total;
  return [CX + Math.cos(angle) * radius * ratio, CY + Math.sin(angle) * radius * ratio];
}

const round = (n) => Math.round(n * 100) / 100;

export function radarSvg(radar, opts = {}) {
  const total = radar.values.length;
  const accent = opts.accent || '#5348d6';

  const rings = RINGS.map((r) => {
    const pts = radar.values.map((_, i) => point(i, r, total).map(round).join(','));
    return `<polygon points="${pts.join(' ')}" fill="none" stroke="#dcdfec" stroke-width="1"/>`;
  }).join('');

  const axes = radar.values
    .map((_, i) => {
      const [x, y] = point(i, 1, total).map(round);
      return `<line x1="${CX}" y1="${CY}" x2="${x}" y2="${y}" stroke="#e7e9f2" stroke-width="1"/>`;
    })
    .join('');

  const shape = radar.values
    .map((v, i) => point(i, Math.max(0.1, v / 100), total).map(round).join(','))
    .join(' ');

  const dots = radar.values
    .map((v, i) => {
      const [x, y] = point(i, Math.max(0.1, v / 100), total).map(round);
      return `<circle cx="${x}" cy="${y}" r="3" fill="${accent}"/>`;
    })
    .join('');

  const labels = radar.labels
    .map((label, i) => {
      const [x, y] = point(i, LABEL_R, total).map(round);
      return `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" fill="#565c72">${escapeXml(label)} ${radar.values[i]}</text>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="五维人格雷达图">
  <g>${rings}${axes}<polygon points="${shape}" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>${dots}</g>
  ${labels}
</svg>`;
}

function escapeXml(s) {
  return String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
}
