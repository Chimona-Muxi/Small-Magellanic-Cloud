# Roth 定理 · 单页课件使用说明

## 直接使用

双击独立文件 Roth.html。完整证明、示例和 KaTeX 字体均内嵌，Chromium 已在断网状态验证 file:// 打开。网站源码的 index.html 使用 ES Modules，需通过本地服务打开。在项目根目录运行以下命令，然后访问[课件](http://localhost:5226/study/roth/)。

```sh
HOST=127.0.0.1 PORT=5226 npm start
```

字母 A–L 在同一篇文稿内定位。每章标题旁可一次展开或收起全章。点右上角 ⋯ 可以全文展开、回到逐步阅读、切换全屏、调速及查阅 M.1 和 M.2。公式中的对象依当前小节解释。点式号或依据链接可查看原文，浏览器返回可恢复刚才的位置。演讲备注仅在独立文档中。

|操作|结果|
|---|---|
|←、→|当前推导后退或前进一步|
|空格|播放或暂停，默认每步 0.9 秒，末步停住|
|A|展开全部步骤和本节原证，再按一次恢复进度|
|结论、↺|直达最后一步、回到第一步|
|F、Esc|切换全屏、关闭弹层或收起推导，浏览器也可优先退出全屏|
|点击公式、聚焦展示式后按 Enter|查看当前小节符号和原式依据|

导航、手动移动、展开与页面隐藏均停止播放。可在要操作的推导内单击正文选择当前单元。原生选择器和滑块保留自身按键。图表随同节证明变化，选集独立于正式证明参数。B、D.1、E、F.1 共用十点例。E 默认显示选满区间的边界例。H.4 至 L.2 使用二十点例，手选公差与抽屉公差可切换。表格过宽时可局部横向滚动。

## 本地验收与复现

基线为 7c691a3，原证明生成文件通过 SHA-256 核对。A–L 的 136 个展示式与任务书附录逐块相同。M.3 的 24 条检查详见 roth-coverage.md。未调整定理常数或 Fourier 归一化。

```sh
node scripts/build-roth.mjs ../Roth.html
for f in public/study/roth/*.mjs scripts/*roth.mjs; do node --check "$f" || exit 1; done
node scripts/test-roth.mjs
node scripts/report-roth.mjs
git diff --check
```

浏览器验收脚本导出 verify(page, url, width, height, theme)。本次通过 Playwright 工具在 Chromium 执行。要在已装 Playwright 的开发机重新采集，可在本地服务运行时从仓库根目录执行以下命令。测试环境阻断非本站请求，离线用例对独立 HTML 设置浏览器断网。浏览器逐步测试用可控定时器推进，另以原生计时抽测 G.1。报告脚本核对四次运行的真实记录，无法沿用不匹配的节数或状态数。

```sh
node --input-type=module <<'JS'
import { chromium } from "playwright";
import { verify } from "./scripts/browser-roth.mjs";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
const browser=await chromium.launch();
try {
  const page=await browser.newPage(), runs=[];
  for (const [width,height,theme,offline] of [[1366,768,"light"],[390,844,"light"],[1920,1080,"dark"],[1366,768,"light",true]]) {
    const url=offline?pathToFileURL("../Roth.html").href:"http://localhost:5226/study/roth/";
    runs.push({mode:offline?"file-offline":"local-only",theme,...await verify(page,url,width,height,theme)});
  }
  writeFileSync("docs/roth-browser-results.json",JSON.stringify(runs,null,2)+"\n");
} finally { await browser.close(); }
JS
node scripts/report-roth.mjs
```

## 交付与发布

1. 在 GitHub Desktop 检查本轮文件。保留已有未跟踪的旧讲稿 docs/roth-talk.md，不勾选它。新讲者备注独立交付。
2. 确定要发布时，提交本轮课件、脚本、文档和变更记录，执行 Push origin。
3. 在 Render 查看 Small-Magellanic-Cloud 的部署记录。若未自动启动，选 Manual Deploy → Deploy latest commit，等新提交显示 Live。
4. 访问[线上课件](https://smallmagellaniccloud.cyou/study/roth/)，核对 G.6 三组控制、J.3 数值联动及 L.4。此次只核验了现网原版可访问，没有发布此次改动。
