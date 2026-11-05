// Canvas 分享卡：1080×1440 PNG，全部本地绘制（不依赖截图工具）。
// 内容：昵称 + 画像标题 + 五维雷达图 + 三个优势关键词 + 免责声明 + 右下角二维码。

export const CARD_W = 1080;
export const CARD_H = 1440;

const FONT = '"PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';
const INK = '#1e2233';
const INK_2 = '#565c72';
const INK_3 = '#8a90a6';
const ACCENT = '#5348d6';

function drawRadar(ctx, cx, cy, r, labels, values) {
  const n = values.length;
  const pt = (i, ratio) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + Math.cos(a) * r * ratio, cy + Math.sin(a) * r * ratio];
  };

  ctx.save();
  // 同心五边形
  ctx.strokeStyle = '#dcdfec';
  ctx.lineWidth = 2;
  for (const ring of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const [x, y] = pt(i, ring);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }
  // 轴线
  ctx.strokeStyle = '#e7e9f2';
  ctx.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, 1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  // 数据面
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, Math.max(0.1, values[i] / 100));
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(83, 72, 214, 0.16)';
  ctx.fill();
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 5;
  ctx.stroke();
  // 顶点
  ctx.fillStyle = ACCENT;
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, Math.max(0.1, values[i] / 100));
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // 标签
  ctx.fillStyle = INK_2;
  ctx.font = `26px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(i, 1.24);
    ctx.fillText(`${labels[i]} ${values[i]}`, x, y);
  }
  ctx.restore();
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const ch of [...text]) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function drawShareCard(ctx, data, qrImage) {
  const PAD = 88;
  ctx.clearRect(0, 0, CARD_W, CARD_H);

  // 背景：底色 + 两处柔光
  ctx.fillStyle = '#f7f6fc';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const g1 = ctx.createRadialGradient(CARD_W, 0, 0, CARD_W, 0, 900);
  g1.addColorStop(0, 'rgba(217, 211, 255, 0.95)');
  g1.addColorStop(1, 'rgba(217, 211, 255, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, CARD_W, 760);
  const g2 = ctx.createRadialGradient(0, CARD_H, 0, 0, CARD_H, 780);
  g2.addColorStop(0, 'rgba(255, 232, 214, 0.85)');
  g2.addColorStop(1, 'rgba(255, 232, 214, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, CARD_H - 700, CARD_W, 700);

  // 品牌
  ctx.fillStyle = ACCENT;
  ctx.font = `600 26px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '4px';
  ctx.fillText('五维人格测评', PAD, 108);
  ctx.letterSpacing = '0px';

  // 昵称
  ctx.fillStyle = INK_3;
  ctx.font = `34px ${FONT}`;
  const who = data.nickname ? `${data.nickname}的画像` : '你的画像';
  ctx.fillText(who, PAD, 214);

  // 标题（最多两行）
  ctx.fillStyle = INK;
  ctx.font = `700 92px ${FONT}`;
  const titleLines = wrap(ctx, data.title, CARD_W - PAD * 2);
  let y = 330;
  for (const line of titleLines.slice(0, 2)) {
    ctx.fillText(line, PAD, y);
    y += 104;
  }

  // 分隔线
  const ruleY = y + 8;
  const rule = ctx.createLinearGradient(PAD, ruleY, PAD + 132, ruleY);
  rule.addColorStop(0, ACCENT);
  rule.addColorStop(1, 'rgba(124, 108, 240, 0.2)');
  ctx.fillStyle = rule;
  ctx.fillRect(PAD, ruleY, 132, 6);

  // 雷达图
  const cx = CARD_W / 2;
  const cy = 760;
  drawRadar(ctx, cx, cy, 190, data.radar.labels, data.radar.values);

  // 三个优势关键词（胶囊，单行居中）
  const kwY = 1096;
  ctx.font = `600 34px ${FONT}`;
  const gaps = 20;
  const widths = data.keywords.map((k) => ctx.measureText(k).width + 72);
  const total = widths.reduce((a, b) => a + b, 0) + gaps * (widths.length - 1);
  let x = (CARD_W - total) / 2;
  for (let i = 0; i < data.keywords.length; i++) {
    const w = widths[i];
    ctx.fillStyle = 'rgba(83, 72, 214, 0.10)';
    ctx.beginPath();
    ctx.roundRect(x, kwY - 46, w, 66, 33);
    ctx.fill();
    ctx.fillStyle = ACCENT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.keywords[i], x + w / 2, kwY - 12);
    x += w + gaps;
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 二维码
  if (qrImage) {
    const qs = 168;
    const qx = CARD_W - PAD - qs;
    const qy = 1188;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(qx - 12, qy - 12, qs + 24, qs + 24, 20);
    ctx.fill();
    ctx.drawImage(qrImage, qx, qy, qs, qs);
    ctx.fillStyle = INK_3;
    ctx.font = `22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('扫码自测', qx + qs / 2, qy + qs + 44);
  }

  // 免责声明
  ctx.fillStyle = INK_3;
  ctx.font = `23px ${FONT}`;
  ctx.textAlign = 'left';
  wrap(ctx, data.disclaimer, CARD_W - PAD - 260).forEach((line, i) => {
    ctx.fillText(line, PAD, 1330 + i * 34);
  });
  if (data.date) {
    ctx.fillStyle = '#a8adc0';
    ctx.font = `21px ${FONT}`;
    ctx.fillText(data.date, PAD, 1408);
  }
}

export function buildShareText(data, url) {
  const dims = data.levels.map((l) => `${l.name}${l.pct}`).join(' / ');
  return `我的五维人格画像是「${data.title}」。${dims}。你也来测一次：${url}`;
}
