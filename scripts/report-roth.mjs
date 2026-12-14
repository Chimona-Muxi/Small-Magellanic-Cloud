import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {sections,original,bridges,units} from "../public/study/roth/units.mjs";
import {examples} from "../public/study/roth/lesson.mjs";
const docs=new URL("../docs/",import.meta.url);
const runs=JSON.parse(readFileSync(new URL("roth-browser-results.json",docs),"utf8"));
assert.deepEqual(runs.map(r=>[r.result.width,r.theme,r.mode]),[[1366,"light","local-only"],[390,"light","local-only"],[1920,"dark","local-only"],[1366,"light","file-offline"]]);
for(const {result:r,errors,requests,mode} of runs){
  assert.deepEqual(errors,[]);assert.deepEqual(r.overflow,[]);assert(r.font);
  assert.equal(Object.keys(r.labs).length,30);
  assert.deepEqual(r.units,{"D.2":4,"G.1":4});
  if(mode==="file-offline")assert.equal(requests,1);
}
const evidence=(keys)=>{for(const run of runs)for(const k of keys.split(" "))assert(run.result.checks.includes(k),k);return "通过";};
const rows=[
  "# Roth 定理 · 连续证明版验收",
  "",
  "本轮起点为 main 的 2db5514，与本地备份 b589961 的 Git 树一致。正文取自 proof-data.mjs，渲染与文内插入在 app.mjs，补充推导在 units.mjs，图和实验在 labs.mjs，运算在 model.mjs。均位于 public/study/roth/。本表的章节号同时是页面锚点。原展示式依小节从 0 编号，E 的锚点为 E.1。",
  "",
  "四次 Chromium 验收覆盖本地 1366×768 浅色、1920×1080 深色、390×844 浅色和 1366×768 断网单文件。打开页面后，先于任何点击验证正文、显示式、图与链接。截图条目按任务书的文字规格核验教学功能，未做历史图片的像素级复刻。",
  "",
  "## 49 节正文",
  "",
  "|小节|数学内容|正文块|原式|新增展示式|实验或合并位置|默认可读与实测|",
  "|---|---|---:|---:|---:|---|---|"
];
const shared={"A.5":"路线锚点","C.1":"C.6","C.5":"C.4","G.3":"D.2","H.1":"H.2","I.2":"双约束与引用","I.3":"I.4","I.5":"I.4","K.2":"K.1","K.4":"K.3","L.1":"L.2"};
const map=sections.map(({id,name,text})=>{
  const anchor=id==="E"?"E.1":id;
  const blocks=text.split(/\n\n+/).map((_,i)=>id+"/"+i);
  const additions=blocks.flatMap(key=>(bridges[key]||[]).map(value=>({after:key,value})));
  const extra=additions.filter(x=>Array.isArray(x.value)).length;
  const displays=original[id].map((tex,i)=>({id:id+"/"+i,tex,tag:tex.match(/\\tag\{(\w+)\}/)?.[1]}));
  const lab=[examples[id],id==="E"?"curve":id==="H.2"?"weights":null].filter(Boolean);
  for(const {result:r} of runs){
    assert.equal(r.blocks[id],blocks.length,id);
    assert.deepEqual(r.source[id],displays.map(x=>x.id));
    assert.equal(r.extras[id],extra,id);
    for(const x of lab)assert(r.labs[x]);
  }
  const where=(lab.join("、")||shared[id]||"连续原证")+(units[id]?" · 可选推演":"");
  rows.push("|"+[anchor,name.replaceAll("|","&#124;"),blocks.length,displays.length,extra,where,"原证可见 · 4/4"].join("|")+"|");
  return {id,anchor,name,blocks,displays,additions,where,optional:units[id]?.steps};
});
const catalog=[
 ["A.1","选数可撤销、预置、清空、列冲突","opening full-5 full-10 full-20 full-30"],
 ["A.2","极值函数与极限等价，保留量词","quantifiers"],
 ["A.3","五类截断计数与三种密度形态","density"],
 ["A.4–5","反证目标、局部例与路线锚点","local navigation"],
 ["B.1","数轴、负代表元、模环加法及两种密度","ring small-sync"],
 ["B.2","小模数与正式模数并列表","wrap"],
 ["C.1、C.6","复向量坐标并入变换实验","dft"],
 ["C.2","同余代表元与整数圈","character"],
 ["C.4–5","单位根重数、部分和与合向量","multiplicity same partial"],
 ["C.6–7","复向量、模谱、反演及能量联动","dft"],
 ["D.1","同一集合的有向计数","count small-sync"],
 ["D.2","全乘积、外层和、频率格与两次筛选","bridges sieve"],
 ["E.1","零频预测与理论 β 曲线","beta"],
 ["E.1、F.1","选满区间的边界频谱与中心化共用集合","full-interval small-sync"],
 ["F.1","三行茎图、全群表与 0.4 旧例","center legacy"],
 ["F.2–3","公差枚举和固定下界的局部门槛","odd size"],
 ["G.1–7","乘积差演示、混合频率、置换与三估计连续陈列","bridges permutation three-estimates"],
 ["H.1–2","加权与未加权和、目标与四项向量","weights bridges"],
 ["H.2、H.4","两种公差的顺时针相位、弧与弦","phases chord"],
 ["H.3","两组预置、半开箱宽与碰撞","rational1 rational2 isolated"],
 ["I.1–2","误差与短尾双约束直接引用 J、K","continuous ids"],
 ["I.3–5","余数行、全覆盖、首项相位与短尾","tails partition-sync Dirichlet"],
 ["J.2–3","每点向量、逐段替换、复数差及三角界","vectors UV"],
 ["J.4","理论预算独立于测量数据","budget"],
 ["K.1–4","同一分段的密度、偏差、短尾损失及最大值","signed tail-loss segment-sync degenerate"],
 ["K.5","引理的条件及结论连续显示","continuous original"],
 ["L.1–2","配对编号和公差映射","affine"],
 ["L.3","长度缩短与理论阶梯","stairs levels"],
 ["L.4","阈值双向表、反证与回扣开场","levels original"]
];
rows.push("","## 29 项历史教学素材","","|编号|位置|新增或合并的内容|实测项|结论|","|---:|---|---|---|---|");
catalog.forEach(([anchor,name,keys],j)=>rows.push("|"+[j+1,anchor,name,keys,(j===25?"原有":"新增或合并")+" · "+evidence(keys)].join("|")+"|"));
const refs=[
 ["15:45:22",1,"challenge"],["15:44:25",3,"density"],["15:43:27",13,"curve"],
 ["15:43:11",15,"balance"],["15:40:46",20,"bins"],["15:40:55",22,"partition"],
 ["15:41:08",20,"bins"],["15:41:25",28,"stairs"],["15:41:44",19,"phases"],
 ["15:41:51",28,"stairs"],["15:42:08",20,"bins"],["15:42:44",16,"scale"],
 ["14:07:33",2,null],["15:42:56",15,"balance"]
];
rows.push("","## 14 条截图规格","","|原时间|章节|文件和实验|检查内容|结果|","|---|---|---|---|---|");
for(const [time,n,key] of refs){
  if(key)for(const run of runs)assert(run.result.labs[key]);
  const [id,what,checks]=catalog[n-1];
  rows.push("|"+[time,id,key?"labs.mjs · "+key:"app.mjs · typeset",what,evidence(checks)].join("|")+"|");
}
assert.equal(map.length,49);assert.equal(catalog.length,29);assert.equal(refs.length,14);
rows.push("","## 核对说明","","正文 384 块含 136 个展示式，另有 13 个展开已有论证的展示式。每一块的原始 TeX、插入位置及可选演示数据见 roth-interaction-map.json。附录 M.1、M.2 可随时查阅。M.3 的 24 条数学核查见 roth-coverage.md。延续原仓库对第 9 项的严谨表述，支撑包含于 C，选满区间时可为空。其余量词、常数、归一化沿用原证。","","实测记录见 roth-browser-results.json。自动化验证结构、引用、渲染和有限数值例，未进行机器形式化证明。20 分钟为建议时间，未计时试讲。","");
writeFileSync(new URL("roth-interaction-coverage.md",docs),rows.join("\n"));
writeFileSync(new URL("roth-interaction-map.json",docs),JSON.stringify(map,null,2)+"\n");
