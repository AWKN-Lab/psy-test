# 心理测评 H5：五维人格倾向

35 题五维人格倾向测评。真题目、真评分、真报告，不含命理内容。

线上地址：<https://gopai.com.cn/psy/>
分享卡二维码指向该地址；本地 `npm start` 与线上部署走同一套相对路径（站点部署在 `/psy/` 子路径下）。

## 本地三步

```bash
git clone https://github.com/AWKN-Lab/psy-test.git
cd psy-test
npm start
```

打开 <http://127.0.0.1:8093/>。零依赖，不需要 `npm install`；仅监听 127.0.0.1，端口在 `D:\awkn-lab\PORTS.md` 登记。

| 命令 | 作用 |
|---|---|
| `npm start` | 启动静态服务（127.0.0.1:8093） |
| `npm run gen` | 重新生成题库 / 文案 / 规则表 |
| `npm run check` | 42 项自检（含运行时题库异常、黄金样本交叉直算） |
| `npm run qr` | 重新生成分享卡二维码（`PUBLIC_URL` 可覆盖目标地址） |
| `npm run verify:qr` | 真解码 `assets/qr.png` 与分享卡 PNG，核对解出地址 |
| `npm run shots` | 三宽度截图到 `shots/`（需先 npm start） |
| `npm run verify:download` | 真实点击下载并核验落盘字节数 |

仓库根就是站点根：本地 `npm start` 与线上 `/psy/` 部署走同一套相对路径。

## 三级结构（系统 → 组件 → 模块）

### L1 系统层

用户价值：6 分钟内拿到一份能读懂的人格画像，而不是一段玄学描述。
核心流程：昵称 → 35 题作答 → 逐题折算 → 维度归一 → 最高两维组合 → 报告（免费首屏 + 加锁次屏）→ 分享卡 PNG 下载。
边界：不收集手机号 / 身份证 / 位置；数据只落 localStorage；不接支付。

### L2 组件层

| 组件 | 职责 | 输入 | 输出 | 验收 |
|---|---|---|---|---|
| C1 内容生产 | 题库与文案的唯一源 | `tools/gen-content.mjs` | `data/*.json` | `npm run check` C01–C22 |
| C2 计分引擎 | 作答折算与分档 | `questions.json` + 作答 | 五维 pct / 分档 / 组合键 | C23–C27、C31–C32 |
| C3 报告组装 | 按分数选文案 | C2 输出 + `copy.json` | 标题 / 描述 / 优势 / 盲点 / 建议 | C28 |
| C4 H5 界面 | 三屏流转 + 分享卡下载 | `data/` + `src/` + `assets/` | 页面 + 1080×1440 PNG | 三宽度无溢出 + 下载落盘 |
| C5 分发 | 二维码与 Pages | `tools/gen-qr.mjs` | `assets/qr.png` + 公网 URL | curl 200 |

### L3 模块层

| 模块 | 文件 | 要点 |
|---|---|---|
| M1 题库生成 | `tools/gen-content.mjs` | 35 题写死在脚本内；换题只改这里再 `npm run gen` |
| M2 计分 | `src/scoring.js` | 纯函数，浏览器与自检共用 |
| M3 报告 | `src/report.js` | 选取确定性：同样作答必得同样文案 |
| M4 雷达图 | `src/radar.js` | 手写 SVG，320×280 viewBox，标签居中不裁切 |
| M5 前端 | `app.js` + `index.html` | 一屏一题，240ms 自动翻页，进度落 localStorage |
| M6 分享卡 | `src/sharecard.js` + `share.js` + `share.html` | Canvas 直绘 1080×1440，`toBlob` + `a[download]` |
| M7 二维码 | `tools/gen-qr.mjs` | 构建期生成静态 PNG，运行时不联网 |
| M8 自检 | `tools/selfcheck.mjs` | 42 项，含独立直算参考与异常题库回归 |

## 计分（一句话）

每维 7 题，反向题按 `6 − 得分` 折算，求和后 `pct = round((sum − 7) / 28 × 100)`，
`≥ 67` 高 / `34–66` 中 / `≤ 33` 低；最高两维按 pct 降序取前二（同分按 O,C,E,A,N 维序）。

规则编号见 `data/rules.json`（R-SC-01~10 计分、R-TX-01~05 文案），工程组织结构参考
`tieban-shenshu`（作答→配数→取数→逐号核对）与 `liangxiangrun-bazi`（规则编号 + 校验清单），
两个参考仓库仅用于结构，未搬运任何命理内容。

### C2 / M2：运行时计分入口

`scoreAnswers` 在折算答案之前核对题库：必须是 35 个不重复题号、五个已知维度各 7 题、题号前缀与维度相符、方向为 +1 或 −1。题库异常抛出 `ScoringError`，不组装报告。恢复方式是重新加载符合契约的题库；合法题库的题序、答题与计分规则不变。

复跑 `npm run check`。同一套 42 项检查，原引擎通过 31 项：9 种异常题库误出报告，另 2 种抛出普通运行时错误。修复后通过 42 项；临时去掉重复题号检查再跑，仅 C31-duplicate 失败。合法题库倒序后报告相同，原黄金样本不变。

## 分享卡

- 页面内 Canvas 直绘 1080×1440，含昵称、画像标题、五维雷达、三个优势关键词、二维码、免责声明；
- 「保存到相簿 / 下载图片」走 `canvas.toBlob` + `a[download]`；iOS 不触发下载时提示长按保存；
- 「复制分享文案」给一段含画像标题的短句；
- 二维码目标地址在 `tools/gen-qr.mjs` 的 `PUBLIC_URL`，当前指向 https://gopai.com.cn/psy/；
  二维码以 data URL 形式内联进 Canvas，避免跨域图片弄脏画布导致下载失败。

## 换题 / 换文案

1. 编辑 `tools/gen-content.mjs` 的 `QUESTIONS`（保持每维 7 题、`direction` 取 ±1）或 `COPY` / `COMBOS`；
2. `npm run gen`；
3. `npm run check`，若分数基线变化，删除 `data/golden_expect.json` 后重跑以重新冻结。

## 数据与隐私

- localStorage `psy_mvp_v1`：昵称 + 35 题作答；
- localStorage `psy_share_v1`：昵称 + 画像标题 + 优势关键词 + 五维分数（供分享卡读取）；
- 无任何网络上报，无第三方统计。

## 已知未覆盖

- 分档阈值是设计阈值，不是人群常模分位；真正分位需常模样本（TODO）。
- 付费解锁是演示按钮，未接支付（TODO 接支付）。
- 二维码是本地静态图，换域名需重新 `npm run qr` 并重新部署。
- 无账号体系、无跨设备同步、无后台管理。

## 免责声明

每页底部固定一行「本测评为性格倾向参考，不构成心理诊断」：
`index.html` 的 `<footer class="disclaimer">`（`position: fixed`，滚动不隐藏），
`share.html` 页面底部与分享卡图片内同款文案。
