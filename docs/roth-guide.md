# Roth 定理 · 单页课件说明

## 开课

- 断网时直接用浏览器打开 Roth.html。它包含证明、图形、控件、KaTeX 及 20 款 WOFF2 字体，无需安装、登录或启动服务器。不要单独拷贝网站源码里的 index.html。
- 站内从学习工具选择 Roth 定理，或打开 [本地课件](http://localhost:5226/study/roth/)。在仓库根目录运行以下命令启动。要求 Node.js 18 或以上，课件无需另装 Python 或 npm 包。

```sh
HOST=127.0.0.1 PORT=5226 npm start
```

若 5226 已被占用，可将命令中的端口换成 5232，再访问同一端口。停止服务按 Control+C。单文件离线版随时可独立运行。

## 阅读与定位

A–L 全部正文默认展开。字母导航与交叉引用使用同页锚点，如 [三项估计](http://localhost:5226/study/roth/#G.6) 和 [大系数界](http://localhost:5226/study/roth/#G5)。左右方向键也可定位到相邻章节。沿用浏览器的滚动、查找、缩放和历史记录。F 切换全屏，Esc 退出。站内小图标返回学习工具，离线版小图标返回文首。

正文里的折叠行可展开数学示例。B、E、F 共用一个示意集合。H 的小数示例独立于正式推导。I 用小参数解释切分，L 显示反设下界和阈值层级。点可识别的数学符号查看定义，点行间公式其他位置查看依据，也可聚焦公式后按 Enter。文末可展开主要公式和符号表。

## 改动与复现

课件内容和控件使用中文，学习入口提供站点七种语言。课件读取站点外观偏好，未设置时跟随系统。

|路径|用途|
|---|---|
|public/study/index.html、public/preferences.mjs、public/site.mjs|学习入口、七语标题与摘要、加载新文案版本|
|public/study/roth/index.html、roth.css、app.mjs|单页正文、锚点导航、公式排版与查阅|
|public/study/roth/lesson.mjs、labs.mjs、proof-data.mjs|章节与推理依据、交互演示、生成的统一正文|
|public/study/roth/katex/|KaTeX 0.16.22、仅保留 WOFF2 引用的样式、字体、MIT 许可 LICENSE.txt。离线版末尾内嵌同一许可。|
|docs/roth-proof-source.md、roth-coverage.md|去除个人记录和工程上下文的数学源稿、逐节对照和检查结果|
|docs/roth-guide.md|本指南|
|scripts/build-roth.mjs、scripts/test-roth.mjs|生成正文与离线版、数学与交互数据回归|
|README.md、CHANGELOG.md|站点地图与发布记录|

修改数学原稿后执行下列命令。仅生成网页数据时省略输出路径。式号、推导行数如有变化，同步检查 lesson.mjs 的依据标注。浏览器加载的是生成后的数据。

```sh
node scripts/build-roth.mjs ../Roth.html
node scripts/test-roth.mjs
for f in public/study/roth/*.mjs public/site.mjs public/preferences.mjs scripts/*roth.mjs; do node --check "$f" || exit 1; done
git diff --check
```

## 2026-12-14 单页版验收

- A–L 共 49 个证明小节，136 组行间公式与任务书一致，37 个式号可定位。原稿 M.3 的核验清单留在文档中。
- Node 回归测试遍历十点区间的 1,024 个子集核对计数、Parseval 及傅里叶三次和。另测 606 组抽屉参数、16 种切分、8 个轮数边界。
- Chromium 浏览器离线模式下从本地 HTML 打开，依次在 1366×768 浅色、1920×1080 深色、390×844 手机视口验证 12 个同页锚点和 12 个示例的展开与收起。无 HTTP 请求、脚本错误或正文行间公式横向溢出。验证了示例集合联动、重合小数分箱和公式依据。较窄的屏幕和文末表格保留横向滚动。
- 未在教室实体投影仪、真机手机或 Safari 中测试。

## 发布

1. 在 GitHub Desktop 同步 main 分支，核对提交范围并完成测试。
2. 提交至 main 后执行 Push origin。Render 已配置自动部署。
3. 核对 Render 构建与启动日志，等待服务状态为 Live 后，从 [学习入口](https://smallmagellaniccloud.cyou/study/) 进入 [课件](https://smallmagellaniccloud.cyou/study/roth/)，验证 G.6、H 的抽屉和 L.4。
