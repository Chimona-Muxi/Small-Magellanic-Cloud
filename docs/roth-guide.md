# Roth 定理 · 单页课件使用说明

## 直接使用

双击独立文件 Roth.html。完整证明、示例和 KaTeX 字体均内嵌，Chromium 已在断网状态验证 file:// 打开。网站源码的 index.html 使用 ES Modules，需通过本地服务打开。在项目根目录运行以下命令，然后访问[课件](http://localhost:5226/study/roth/)。

```sh
HOST=127.0.0.1 PORT=5226 npm start
```

A–L 为连续正文，所有证明、公式、关键图形直接可见。正常阅读只需滚动，顶部字母在页内定位。点击编号可跳到引用来源，浏览器返回可恢复位置。右上角 ⋯ 提供全屏、速度、M.1 公式表和 M.2 符号表。点公式可查看当前小节的数学对象与依据。

L.4 证毕后继续下滚，进入[从三项等差数列到更广阔的数学世界](http://localhost:5226/study/roth/#outlook)。图中从 Roth 读到 Szemerédi，向下看 Furstenberg 的多重递归，再转向右边的 Green–Tao 定理。建议另留 1–2 分钟，无需点击。

只有 D.2 与 G.1 提供额外的「推演」入口，各有四个逻辑状态。讲授时可以完全跳过。演示在屏幕内时，左右键切换，空格播放或暂停，A 展开全部演示状态，再按恢复进度。「结论」直达末态，↺ 重置，F 切换全屏，Esc 关闭弹层或收起。默认每步 0.9 秒，播放到末步即停。未打开演示时保留常规滚动。讲者备注另存，未放进投影页面。

## 实验之间的关系

- A.1 可自由选择，三项按正公差逐一枚举。预置只提供可行例。A.3 的曲线为极限形态示意。
- B.1、D.1、E、F.1 共用十点选集。E 的理论 β 滑块独立。F.3 调节的是局部充分条件，不能读成定理阈值。
- C.6 的复向量同步更新 C.7。H.2 双圆为独立相位示意，H.3 是可调 Q 的一般逼近实验。
- H.4、I、J、K 和 L.1–2 共用二十点结构例。在 I.4 改集合、公差和段长。改变选集才重新确定非零频率。J.2 可选段，K 可点柱，L 显示最高密度完整段的映射。小例的理论段长为零，因此使用手选段长，实测误差与理论预算分列。
- L.3、L.4 共用独立的下界与轮数。阈值前两层用 BigInt 精算，其余保留符号。表格过宽时允许局部横向滚动。

## 本地验收与复现

本轮基线为 main 的 2db5514，原证明生成文件通过 SHA-256 核对。A–L 的 136 个展示式与任务书附录逐块相同。M.3 的 24 条检查详见 roth-coverage.md。未调整定理常数或 Fourier 归一化。

```sh
node scripts/build-roth.mjs ../Roth-classroom.html
for f in public/study/roth/*.mjs scripts/*roth.mjs; do node --check "$f" || exit 1; done
node scripts/test-roth.mjs
node scripts/report-roth.mjs
git diff --check
```

浏览器验收脚本导出 verify(page, url, width, height, theme)。本次通过 Playwright 工具在 Chromium 执行。要在已装 Playwright 的开发机重新采集，可在本地服务运行时从仓库根目录执行以下命令。测试环境阻断非本站请求，离线用例对独立 HTML 设置浏览器断网。D.2、G.1 均使用浏览器真实计时测试。报告脚本核对四次运行的真实记录，按节核对正文与展示式，另列 29 项历史素材及 14 条截图规格。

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
    const url=offline?pathToFileURL("../Roth-classroom.html").href:"http://localhost:5226/study/roth/";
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
4. 访问[线上课件](https://smallmagellaniccloud.cyou/study/roth/)，核对 A.2 量词、G.6 三组连续估计、J.3 联动和 L.4。此次改动只在本地验收，未发布。
