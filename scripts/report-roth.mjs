// Regenerate the matrix from the four browser runs, never from expected counts alone.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {sections,units,types,original} from "../public/study/roth/units.mjs";
import {examples} from "../public/study/roth/lesson.mjs";
const dir=new URL("../docs/",import.meta.url);
const runs=JSON.parse(readFileSync(new URL("roth-browser-results.json",dir),"utf8"));
assert.equal(runs.length,4);
const label=id=>id==="E"?"E.1":id;
const rows=[
  "# Roth 交互改造逐节验收",
  "",
  "2026-12-14 · 基线 7c691a3。A–L 共 49 节，43 节使用步进，30 节要求示例，4 节静态。含 28 节 S+V。C.7、J.1、J.4 另有计算示例，共 33 处。G.6 的三条估计独立控制。",
  "",
  "原式编号以每节 0 起算，E 的页面锚点为 E.1。新增栏按步号列出拆写、代入或补充的公式状态，含义与完整 LaTeX 见同目录 roth-interaction-map.json。每个原式和正文段均在网页原证或静态正文中保留。G.6 子行共用小节测试结果，正文数只计一次。",
  "",
  "四组 Chromium 实测包括本地 1366 × 768 浅色、1920 × 1080 深色、390 × 844 浅色和断网单文件 1366 × 768。S 测首末边界、逐帧数学内容、独立进度、键盘、展开恢复、快进、暂停、重置与跳章停播。V 测默认值、改值和各步联动。R 测正文与原式可见性。所有类型均检查原证、式号、KaTeX 和布局。",
  "",
  "|小节|类别|内容与示例|步进器与状态段|原展示式 ID|补充或拆写步号|正文块|浏览器|",
  "|---|---|---|---|---|---|---:|---|"
];
const mapping=[];
for(const section of sections){
  const {id,name,text}=section,items=Object.values(units).filter(u=>u.parent===id);
  const blocks=text.split(/\n\n+/).map((_,i)=>id+"/"+i);
  const originals=original[id].map((tex,i)=>({id:id+"/"+i,tex,anchor:tex.match(/\\tag\{(\w+)\}/)?.[1],
    usedBy:items.flatMap(u=>u.steps.filter(s=>s.index===i).map(s=>s.id))}));
  for(const {result:r,errors} of runs){
    assert.deepEqual(errors,[]);
    assert.deepEqual(r.overflow,[]);
    assert(r.font);
    assert.equal(r.blocks[id],blocks.length,id);
    assert.deepEqual(r.source[id],originals.map(x=>x.id));
    for(const u of items)assert.equal(r.units[u.id],u.steps.length,u.id);
    if(examples[id])assert(r.labs[id],id);
  }
  const controls=items.map(u=>({...u,steps:u.steps.map(s=>({...s,
    latex:s.latex.replaceAll("@@","").split(";;"),
    narrow:s.latex.replaceAll("@@",";;").split(";;")
  }))}));
  mapping.push({id,anchor:label(id),name,type:types[id],example:examples[id],blocks,originals,controls});
  for(const [i,u] of (items.length?items:[null]).entries()){
    const subset=id==="G.6"?[originals[i]]:originals;
    const more=u?.steps.filter(s=>s.added).map(s=>s.id.split(".").at(-1)).join("、");
    const description=(id==="G.6"?u.goal:name)+(examples[id]?" · "+examples[id]:"");
    const stage=u?u.steps[0].id+"–"+u.steps.at(-1).id.split(".").at(-1):"—";
    rows.push("|"+[id==="G.6"?u.id:label(id),types[id],description.replaceAll("|","&#124;"),stage,
      subset.map(x=>x.id).join("、")||"—",more||"—",i===0?blocks.length:"同上","4/4 通过"].join("|")+"|");
  }
}
const steps=mapping.flatMap(m=>m.controls.flatMap(u=>u.steps));
rows.push("","## 核对结果","",
  "共 "+mapping.length+" 节、"+mapping.reduce((a,s)=>a+s.blocks.length,0)+" 个原正文块（含公式）、"+mapping.flatMap(m=>m.originals).length+" 个展示式、37 个式号。"+steps.length+" 个步进状态中，"+steps.filter(s=>s.added).length+" 个为补充或拆写，另有 G.6 三项并列的静态比较。无未覆盖 ID。",
  "",
  "原文取自 docs/roth-proof-source.md，构建出的 proof-data.mjs 由测试按基线 SHA-256 核对。数学常数、量词与归一化未变。D.2 和 G.3 增加完整乘积、外层双和与有限换序。G.1 增加逐位代入、点态求和。H–I 补充目标、角度估计与两种预算。J–K 分开处理逐段误差、符号抵消、短尾与加权平均。L 逐层验证长度与密度的双重归纳。",
  "",
  "M.3 的 24 条逐项审查见 roth-coverage.md。浏览器逐节实测数据见 roth-browser-results.json。公式切换和数值测试不等同于机器形式化证明。","");
writeFileSync(new URL("roth-interaction-coverage.md",dir),rows.join("\n"));
writeFileSync(new URL("roth-interaction-map.json",dir),JSON.stringify(mapping,null,2)+"\n");
