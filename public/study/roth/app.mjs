import { render, change, dependencies } from "./labs.mjs";
import { proof } from "./proof-data.mjs";
import { titles, examples, reasons } from "./lesson.mjs";
import { units, original, bridges } from "./units.mjs";
import { ProofStepper } from "./stepper.mjs";

const view = document.getElementById("view");
const track = document.getElementById("track");

const keys = Object.keys(titles);
const escapeHTML = text => text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const math = (tex, displayMode=false) => {try { return katex.renderToString(tex,{
  displayMode, strict:"ignore", throwOnError:true, trust:false
}); } catch(error) {
  console.error("KaTeX",tex,error);
  return '<span class="math-error">'+escapeHTML(tex)+'</span>';
}};
const raw = String.raw;
const references = new Set([
  ...Object.values(proof).flat().map(s=>s.id),
  ...Object.values(proof).flat().flatMap(s=>[...s.text.matchAll(/\\tag\{(\w+)\}/g)].map(m=>m[1]))
]);

function prose(text) {
  return text.split("$").map((s,i)=>{
    if(i%2) return math(s);
    return escapeHTML(s).replace(/\*\*(.*?)\*\*/g,"<strong>$1</strong>")
      .replace(/(?<![A-Za-z])([A-L]\.?\d+)(?!\d)/g, (name,id)=>
        references.has(id)?`<a class="cite" href="#${id}">${name}</a>`:name);
  }).join("");
}

function cells(text) {
  return text.split("\n").filter(line=>line.startsWith("|")&&!line.startsWith("|---"))
    .map(row=>row.slice(1,-1).split("|").map(s=>s.trim()));
}
function table(rows) {
  const tr=(r,tag)=>"<tr>"+r.map(t=>`<${tag}>${prose(t)}</${tag}>`).join("")+"</tr>";
  return `<div class="scroll"><table><thead>${tr(rows[0],"th")}</thead>
    <tbody>${rows.slice(1).map(r=>tr(r,"td")).join("")}</tbody></table></div>`;
}
function block(text,id) {
  if(text.startsWith("\x60\x60\x60")) {
    const lines=text.split("\n").slice(1,-1);
    if(id==="A.5") {
      return "<ol class='route'>"+lines.filter(l=>!l.trim().startsWith("↓")).map((l,i)=>
        `<li>${escapeHTML(l)}${lines[2*i+1]?`<br><span>${escapeHTML(lines[2*i+1].trim().slice(1))}</span>`:""}</li>`).join("")+"</ol>";
    }
    if(id==="I.4") return table([["余数类","完整段","完整段","剩余段"],...lines.slice(0,3).map((l,i)=>{
      const chunks=l.match(/\[.*?\]/g);
      return ["$R_"+(i+1)+"$",...chunks.map(c=>"$"+c.replaceAll("[","\\{").replaceAll("]","\\}")+"$"),...(chunks.length===2?["—"]:[])];
    })]);
    return "<ul>"+lines.map(l=>"<li>"+escapeHTML(l)+"</li>").join("")+"</ul>";
  }
  if(text.startsWith("|"))return table(cells(text));
  if(text.startsWith("- "))return "<ul>"+text.split("\n").map(l=>"<li>"+prose(l.slice(2))+"</li>").join("")+"</ul>";
  return "<p>"+prose(text)+"</p>";
}

const compact=matchMedia("(max-width: 620px)");
// Break at relations or separate declarations. Keep the same terms, signs and indices.
function narrowMath(tex,id,index) {
  const gather=value=>raw`\begin{gathered}${value}\end{gathered}`;
  const newline=raw`\\[3pt]`;
  const group=id+"/"+index;
  switch(group) {
    case "C.1/0":
      return gather(tex.replace("\\qquad",newline).replace("T(u)=","T(u)"+newline+"="));
    case "B.1/1": case "H.1/3": case "I.4/0":
    case "J.3/0": case "K.5/0": case "L.3/0":
      return gather(tex.replaceAll("\\qquad",newline));
    case "D.2/1": case "F.2/2": case "J.2/0":
      return gather(tex.replace("=",newline+"="));
    case "H.2/0": case "H.2/1": case "H.4/2":
      return gather(tex.replaceAll("=",newline+"="));
    case "E/3":
      return tex.replaceAll("aligned","gathered").replaceAll("&","");
    case "G.1/0":
      return tex.replace("abc-uvw&","&abc-uvw"+newline+"&");
    case "G.1/1":
      return tex.replace("-H(y)",newline+raw`&\quad-H(y)`);
    case "G.2/1": case "G.2/2":
      return gather(tex.replace("+L(H,H",newline+"+L(H,H").replace("+|L(H,H",newline+"+|L(H,H"));
    case "G.6/0": case "G.6/1": case "G.6/2":
      return tex.replace("{aligned}","{aligned}&").replace("&=",newline+"&=")
        .replace("^{1/2}\\left(","^{1/2}"+newline+raw`&\qquad{}\times\left(`);
    case "J.2/1":
      return tex.replace("&\\le",newline+"&\\le").replace("{aligned}","{aligned}&");
    default:return tex;
  }
}
// Retain the entire aligned environment so that KaTeX aligns every relation vertically.
function typeset(tex,id,index) {
  tex=tex.replace(/\\tag\{\w+\}/,"").trim();
  if(tex.startsWith("\\boxed{")&&tex.endsWith("}"))tex=tex.slice(7,-1);
  // Separate quantified clauses more than a quantifier and its variable.
  if(tex.startsWith("\\forall")) {
    const clauses=tex.split(/\\ (?=\\(?:forall|exists)\b)/);
    const paired=id==="A.2" || (id==="H.3" && compact.matches);
    tex=clauses.map((clause,i)=>{
      const gap=i===0?"":paired && i===2?raw`\\[3pt]`:raw`\quad `;
      return gap+clause.replace(/^\\(forall|exists)\s*/,raw`\$1\,`);
    }).join("");
    if(id==="A.2" || id==="H.3" || compact.matches) {
      tex=raw`\begin{gathered}${tex.replace(":\\quad",raw`:\\[4pt]`)}\end{gathered}`;
    }
  }
  if(id==="F.2"&&index===3)tex=raw`\begin{gathered}${tex.replace("=2m^2",raw`\\=2m^2`)}\end{gathered}`;
  if(id==="F.3"&&index===2)tex=raw`\begin{gathered}${tex.replace(",\\qquad",raw`,\\[3pt]`)}\end{gathered}`;
  return math(compact.matches?narrowMath(tex,id,index):tex,true);
}

function equation(tex,id,index) {
  const tag=tex.match(/\\tag\{(\w+)\}/)?.[1];
  const why=reasons[id].split("|")[index];
  return `<div data-original="${id}/${index}" class="equation${tag?" numbered":""}" ${tag?`id="${tag}"`:""} data-why="${escapeHTML(why)}">
    <div class="scroll" tabindex="0">${typeset(tex,id,index)}</div>
    ${tag?`<a class="number" href="#${tag}">(${tag})</a>`:""}</div>`;
}


function addedMath(tex){
  const rows=tex.replaceAll("@@",compact.matches?";;":"").split(";;");
  return math(rows.length===1?rows[0]:raw`\begin{gathered}${rows.join(raw`\\[4pt]`)}\end{gathered}`,true);
}
function display(tex){
  return `<div class="equation supplement"><div class="scroll" data-tex="${escapeHTML(tex)}" tabindex="0">${addedMath(tex)}</div></div>`;
}
const jump=id=>id==="E"?"E.1":id;
const link=id=>`<a class="cite" href="#${jump(id)}">${jump(id)}</a>`;
function stage(u){
  const actions={prev:"←",next:"→",play:"播放",last:"结论",reset:"↺",full:"展开演示"};
  const names={prev:"上一步",next:"下一步",reset:"重置",last:"直接到结论"};
  return `<details class="optional"><summary>${u.id==="G.1"?"推演乘积差":"推演两次筛选"}</summary>
    <div data-unit="${u.id}" tabindex="-1">
    <div class="frames" aria-live="polite">${u.steps.map((s,i)=>`<div class="frame" data-step="${u.id}.0${i+1}" aria-hidden="${!!i}">
      <div class="context">${i+1} / ${u.steps.length}　${s.title}</div>
      ${s.latex.map(display).join("")}
      <div>${prose(s.reason)}</div></div>`).join("")}</div>
    <div class="actions">${Object.entries(actions).map(([key,label])=>`<button data-action="${key}" ${names[key]?'aria-label="'+names[key]+'"':""}>${label}</button>`).join("")}</div>
    </div></details>`;
}
function sectionHTML({id,name,text}){
  let i=0;
  const lab=key=>`<div class="lab graphic" data-lab="${key}">${render(key)}</div>`;
  const body=text.split(/\n\n+/).map((t,n)=>{
    const key=id+"/"+n;
    const primary=t.startsWith("$$")?equation(t.slice(2,-2),id,i++):block(t,id);
    const extra=(bridges[key]||[]).map(item=>Array.isArray(item)?display(item[0]):block(item,id)).join("");
    const insert=key==="A.3/1"?lab("density"):key==="H.2/1"?lab("weights"):key==="E/13"?lab("curve"):"";
    return `<div data-block="${key}">${primary}</div>${extra}${insert}`;
  }).join("");
  const title=id==="E"?"":`<h3><span>${id}</span> ${prose(name)}</h3>`;
  const experiment=examples[id]&&id!=="A.3"?lab(examples[id]):"";
  return `<section id="${jump(id)}" data-id="${id}">${title}${body}${experiment}${units[id]?stage(units[id]):""}</section>`;
}

function chapterHTML(key) {
  const title=key==="A"?`
    <button class="course-qr" popovertarget="large-qr" aria-label="放大课件二维码">
      <img src="./course-qr.svg" alt="扫码打开 Roth 定理课件" width="164" height="164">
    </button>
    <button class="course-qr" id="large-qr" popover popovertarget="large-qr" popovertargetaction="hide" aria-label="收起课件二维码">
      <img src="./course-qr.svg" alt="扫码打开 Roth 定理课件">
    </button>
    <h1>Roth <span>三项等差数列定理</span></h1>
    <p>如果从 ${math("1")} 到 ${math("N")} 的整数中选出至少 ${math("1\\%")}，一定能找到三个等距的数吗？</p>
    <p><strong>只要 ${math("N")} 足够大，就一定能。</strong> 这里的 ${math("1\\%")} 可以换成任意预先固定的正比例。</p>`:"";
  return `<article id="${key}">${title}<h2>${key}. ${titles[key]}</h2>${proof[key].map(sectionHTML).join("")}</article>`;
}
function outlook(){
  return `<article id="outlook" aria-labelledby="outlook-title">
    <h2 id="outlook-title">从三项等差数列到更广阔的数学世界</h2>
    <p><strong>Roth 定理</strong>保证正上密度的自然数集合含有非平凡三项等差数列。能找到一百项吗？</p>
    <p>${prose(raw`**Szemerédi 定理**　给定整数 $k\ge 3$ 和 $\varepsilon\in(0,1]$，当 $N\ge N_0(k,\varepsilon)$ 时，每个密度至少为 $\varepsilon$ 的 $A\subseteq I_N$ 都含有`)}</p>
    ${display(raw`a,\ a+d,\ a+2d,\ \ldots,\ a+(k-1)d,\qquad @@d\in\mathbb N^+.`)}
    <figure aria-label="等差数列定理的发展脉络">
      <div class="lineage">
        <strong>Roth<small>${math("k=3")}</small></strong>
        <span>推广长度</span>
        <strong>Szemerédi<small>任意有限 ${math("k")}</small></strong>
        <span>转向素数</span>
        <strong>Green–Tao<small>素数中的等差数列</small></strong>
        <div class="recurrence"><span>对应原理</span><strong>Furstenberg<small>遍历论中的多重递归</small></strong></div>
      </div>
    </figure>
    <p>${prose(raw`**无限版与遍历论**　正上密度的自然数集合含有任意长的有限等差数列。$k=3$ 就是 Roth 定理。`)}</p>
    <p>${prose(raw`**Furstenberg 多重递归定理**　设 $T$ 保持概率测度 $\mu$。若 $\mu(E)>0$，对上述 $k$，存在 $d\in\mathbb N^+$ 使`)}</p>
    ${display(raw`\mu\bigl(E\cap T^{-d}E\cap\cdots@@\cap T^{-(k-1)d}E\bigr)>0.`)}
    <p>${prose(raw`同一条轨道在 $0,d,\ldots,(k-1)d$ 时刻都落在 $E$ 中。对应原理把这种等时回返与整数中的等差数列联系起来。这条遍历论证法不能靠直接令 $N=\infty$ 得到。`)}</p>
    <p><strong>Green–Tao 定理</strong>　素数集合虽然在自然数中密度为零，却仍然包含任意长的有限等差数列。</p>
  </article>`;
}
function appendix() {
  return `<aside id="M">${proof.M.map(({id,text},i)=>
    `<details id="${id}"><summary>${i?"符号与依赖关系":"主要公式"}</summary>
    ${text.split(/\n\n+/).map(t=>block(t,id)).join("")}</details>`).join("")}</aside>`;
}
track.innerHTML=keys.map(key=>`<a href="#${key}" aria-label="${key}. ${titles[key]}" title="${titles[key]}">${key}</a>`).join("");
view.innerHTML=keys.map(chapterHTML).join("")+outlook()+appendix();

const chapters=keys.map(key=>document.getElementById(key));
let active=-1, pending=false;
function markChapter() {
  pending=false;
  const current=Math.max(0,chapters.findLastIndex(item=>item.getBoundingClientRect().top<=96));
  if(active===current)return;
  track.children[active]?.removeAttribute("aria-current");
  active=current;
  track.children[current].setAttribute("aria-current","location");
}
window.addEventListener("scroll",()=>{

  if(!pending){pending=true;requestAnimationFrame(markChapter);}
},{passive:true});
window.addEventListener("resize",markChapter);


const reader=document.getElementById("reader");
const sectionsDOM=[...view.querySelectorAll("section")];
const find=id=>document.getElementById(id);
const players=[...document.querySelectorAll("[data-unit]")].map(el=>new ProofStepper(el,units[el.dataset.unit]));
const owner=el=>players.find(p=>p.root===el?.closest("[data-unit]"));

let chosen=null;
function nearest(elements){
  return elements.find(el=>el.getBoundingClientRect().bottom>Math.min(innerHeight*.38,270))||elements.at(-1);
}
function current(){
  return players.find(p=>{
    const r=p.root.getBoundingClientRect();
    return p.root.closest("details").open&&r.top<innerHeight-30&&r.bottom>90;
  });
}
for(const p of players){
  const d=p.root.closest("details");
  d.addEventListener("toggle",()=>{
    if(!d.open)p.pause();
    else if(document.activeElement===d.querySelector("summary"))p.root.focus({preventScroll:true});
    p.onChange();
  });
  p.onChange=()=>{
    if(p.unit.id==="D.2"){
      const graphs=view.querySelectorAll('[data-lab="filter"] svg');
      graphs.forEach((el,i)=>el.classList.toggle("selected-grid",d.open&&!p.expanded&&i===Math.max(0,p.index-1)));
    }
  };
}
function refreshExamples(target){
  const lab=target.closest("[data-lab]"),id=lab.dataset.lab;
  const {key,v}=target.dataset;
  change(key,v??target.value);
  const group=dependencies.find(a=>a.includes(id))||[id];
  // Preserve the active range element during pointer capture and keep the
  // current panel in view when a shared graph higher up changes height.
  const y=lab.getBoundingClientRect().top;
  for(const name of group){
    const panel=view.querySelector('[data-lab="'+name+'"]');
    const temp=document.createElement("div");
    temp.innerHTML=render(name);
    if(name===id&&target.type==="range"){
      const replacement=temp.querySelector('[data-key="'+key+'"]');
      const host=target.parentNode;
      host.firstChild.textContent=replacement.parentNode.firstChild.textContent;
      // Morph only siblings, never detach the dragged native slider.
      let from=replacement.parentNode,to=host;
      while(to!==panel){
        const a=[...from.parentNode.childNodes],b=[...to.parentNode.childNodes];
        if(a.length!==b.length)break;
        b.forEach((node,i)=>{if(node!==to)node.replaceWith(a[i]);});
        from=from.parentNode;to=to.parentNode;
      }
      if(to===panel)continue;
    }
    panel.replaceChildren(...temp.childNodes);
  }
  const same=lab.querySelector('[data-key="'+key+'"]'+(v===undefined?"":'[data-v="'+v+'"]'));
  same?.focus({preventScroll:true});
  window.scrollBy(0,lab.getBoundingClientRect().top-y);
}
view.addEventListener("change",e=>{if(e.target.matches(".lab select"))refreshExamples(e.target);});
view.addEventListener("input",e=>{if(e.target.matches(".lab input[type=range]"))refreshExamples(e.target);});
function keep(el,fn){
  const top=el?.getBoundingClientRect().top;
  fn();
  if(el)window.scrollBy(0,el.getBoundingClientRect().top-top);
}
function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(error=>console.warn(error.message));
}
const symbols=cells(proof.M[1].text).slice(1);
const glossary={
  A:[0,1,2,3],B:[1,2,3,4,5,6,7,8],C:[4,5,9,10,11],D:[4,7,11,12,13],
  E:[7,8,11,12],F:[3,6,7,8,12,14],G:[8,14,15,16,17],H:[14,17,18,19,20,21,22],
  I:[19,20,21,22,23,24,25,26,27,28],J:[14,20,26,27,29,30],K:[19,23,26,27,28,30,31,32],L:[0,3,19,23,27,33,34]
};
function dictionary(id){
  const key=id[0];
  const local={
    "A.1":"$a,b,c$ 为整数三项，$d$ 为相邻差。",
    "B.2":"$a,b,c$ 在原区间内。$s$ 是群公差。",
    "C.4":"$r$ 是单位复数公比，$m$ 为整数。",
    "G.1":"$a,b,c,u,v,w$ 先表示六个数。代入时为两组三个函数值，$s$ 是群公差。",
    "H.2":"此处常相位 $c$ 为单位复数。后文密度增量另记为 $c$。",
    "H.3":"$r,s$ 是抽屉中相撞的两个整数编号，$0\\le r<s\\le Q$。此处 $\\theta$ 是任意实数。",
    "H.4":"$j$ 是从首项起走过的非负整数步数，$t$ 是实角度。",
    "L.4":"$j$ 为反向阈值层号，$N_0(\\varepsilon)$ 为定理阈值，$N_0$ 为初始轮长度。"
  }[id]||({
    C:"$U,u,v$ 是群上复值函数。$k,l$ 为频率，$x$ 为整数代表元，$y,s$ 为群元素。",
    D:"$a,b$ 为首项与公差的标准代表元，$s$ 为群公差，$k,l,j$ 是三个频率编号。",
    G:"$k,l,j$ 为频率编号，$a,b$ 是 $y,s$ 的标准代表元。$u,v,w$ 为群上复函数。",
    I:"$r$ 是余数行号，$j$ 为段内从零开始的步数，$a_P$ 是该段的整数首项。",
    J:"$U,V$ 是本章的复数和。$P$ 是一个整数段，$\\mathcal P$ 是全体段的集合。",
    L:"$a$ 为整数首项，$j$ 从一开始编号，$d$ 是新集合的正公差，$i$ 是迭代轮数。"
  }[key]||"");
  return `<strong>${jump(id)} · 符号</strong>${local?block(local,id):""}${table([["符号","含义与依赖"],...glossary[key].map(j=>symbols[j])])}`;
}
function openReader(s,why){
  ProofStepper.stop();
  find("local").innerHTML=(why?"<p>"+prose(why.replaceAll(";"," → "))+"</p>":"")+dictionary(s.dataset.id);
  if(!find("appendices").children.length){
    for(const item of find("M").children){
      const copy=item.cloneNode(true);
      copy.removeAttribute("id");
      copy.open=false;
      find("appendices").append(copy);
    }
  }
  reader.showModal();
  reader.scrollTop=0;
}
find("more").onclick=()=>openReader(chosen&&current()===chosen?chosen.root.closest("section"):nearest(sectionsDOM));
find("speed").onchange=e=>{ProofStepper.stop();ProofStepper.delay=+e.target.value;};
find("screen").onclick=()=>{reader.close();fullscreen();};
for(const [i,li] of [...document.querySelectorAll(".route li")].entries()){
  const id=["A.4","D.2","F.1","G5","H4","J2","K5","L.4"][i];
  if(id)li.insertAdjacentHTML("afterbegin",link(id)+"　");
}
view.addEventListener("focusin",e=>{if(owner(e.target))chosen=owner(e.target);});
view.addEventListener("click",e=>{
  const el=e.target;
  const p=owner(el);
  if(p)chosen=p;
  if(el.closest("[data-action]")){
    const action=el.closest("[data-action]").dataset.action;
    const was=p.expanded;
    p.act(action);
    if(was&&!p.expanded)p.root.scrollIntoView({block:"start"});
  }else if(el.closest(".lab [data-v]"))refreshExamples(el.closest("[data-v]"));
  else if(el.closest("section .katex")&&!el.closest("a,summary,.lab")&&window.getSelection().isCollapsed)
    openReader(el.closest("section"),el.closest("[data-why]")?.dataset.why);
});
document.addEventListener("keydown",e=>{
  if(reader.open||find("large-qr").offsetWidth||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.defaultPrevented)return;
  const el=e.target,key=e.key.toLowerCase();
  if(el.closest("input,select,textarea,[contenteditable],.lab,summary"))return;
  if(key==="enter"&&el.matches("section .equation .scroll"))return openReader(el.closest("section"),el.closest("[data-why]")?.dataset.why);
  if(el.closest(".scroll")&&key.startsWith("arrow"))return;
  if(key===" "&&el.closest("button:not([data-action]),a"))return;
  if(key==="f"&&!e.repeat)return fullscreen();
  const p=current();
  if(key==="escape"){
    ProofStepper.stop();
    if(p?.expanded){p.act("full");p.root.scrollIntoView({block:"start"});}
    else if(document.fullscreenElement)document.exitFullscreen();
    return;
  }
  const action={arrowleft:"prev",arrowright:"next"," ":"play",a:"full"}[key];
  if(!p||!action||e.repeat&&["full","play"].includes(action))return;
  e.preventDefault();
  chosen=p;
  p.act(action);
  if(action==="full"&&!p.expanded)p.root.scrollIntoView({block:"start"});
});
function anchor(){
  ProofStepper.stop();
  const target=find(location.hash.slice(1));
  chosen=owner(target)||null;
  if(target?.matches("details"))target.open=true;

  target?.scrollIntoView({block:"start",behavior:"instant"});
  markChapter();
}
history.scrollRestoration="manual";
document.addEventListener("click",e=>{
  const a=e.target.closest('a[href^="#"]');
  if(!a||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(reader.open)reader.close();
  const p=current();
  history.replaceState({y:scrollY,unit:p?.unit.id,expanded:p?.expanded,offset:p?.root.getBoundingClientRect().top},"");
  history.pushState(null,"",a.hash);
  anchor();
});
window.addEventListener("popstate",e=>{
  if(!e.state)return anchor();
  ProofStepper.stop();
  chosen=players.find(p=>p.unit.id===e.state.unit);
  if(chosen){
    if(chosen.expanded!==e.state.expanded)chosen.act("full");
    scrollBy(0,chosen.root.getBoundingClientRect().top-e.state.offset);
  }
  else scrollTo(0,e.state.y);
  markChapter();
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)ProofStepper.stop();});
window.addEventListener("pagehide",()=>ProofStepper.stop());
compact.addEventListener("change",()=>keep(nearest(sectionsDOM),()=>{
  for(const el of document.querySelectorAll("[data-original]")){
    const [id,i]=el.dataset.original.split("/");
    el.querySelector(".scroll").innerHTML=typeset(original[id][i],id,+i);
  }
  for(const el of view.querySelectorAll("[data-tex]"))el.innerHTML=addedMath(el.dataset.tex);
}));
document.fonts.ready.then(anchor);
markChapter();
