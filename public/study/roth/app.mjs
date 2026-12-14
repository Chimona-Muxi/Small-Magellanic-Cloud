import { proof } from "./proof-data.mjs";
import { titles, examples, reasons } from "./lesson.mjs";
import { draw } from "./labs.mjs";

const view = document.getElementById("view");
const track = document.getElementById("track");
const hint = document.getElementById("hint");
const keys = Object.keys(titles);
const escapeHTML = text => text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const math = (tex, displayMode=false) => katex.renderToString(tex,{
  displayMode, strict:"ignore", throwOnError:true, trust:false
});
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
  return `<div class="equation${tag?" numbered":""}" ${tag?`id="${tag}"`:""} data-why="${escapeHTML(why)}">
    <div class="scroll" tabindex="0">${typeset(tex,id,index)}</div>
    ${tag?`<a class="number" href="#${tag}">(${tag})</a>`:""}</div>`;
}

function sectionHTML({id,name,text}) {
  const anchor=id==="E"?"E.1":id;
  let i=0;
  const title=id==="E"?"":`<h3><span>${id}</span> ${prose(name)}</h3>`;
  const body=text.split(/\n\n+/).map(t=>t.startsWith("$$") ?
    equation(t.slice(2,-2),id,i++) : block(t,id)).join("");
  const example=examples[anchor]?`<details class="example" data-key="${id[0]}"><summary>${examples[anchor]}</summary><div class="lab"></div></details>`:"";
  return `<section id="${anchor}">${title}${body}${example}</section>`;
}
function chapterHTML(key) {
  const title=key==="A"?`<h1>Roth 三项等差数列定理</h1>
    <p>如果从 ${math("1")} 到 ${math("N")} 的整数中选出至少 ${math("1\\%")}，一定能找到三个等距的数吗？</p>
    <p><strong>只要 ${math("N")} 足够大，就一定能。</strong> 这里的 ${math("1\\%")} 可以换成任意预先固定的正比例。</p>`:"";
  return `<article id="${key}">${title}<h2>${key}. ${titles[key]}</h2>${proof[key].map(sectionHTML).join("")}</article>`;
}
function appendix() {
  return `<aside id="M">${proof.M.map(({id,text},i)=>
    `<details id="${id}"><summary>${i?"符号与依赖关系":"主要公式"}</summary>
    ${text.split(/\n\n+/).map(t=>block(t,id)).join("")}</details>`).join("")}</aside>`;
}
track.innerHTML=keys.map(key=>`<a href="#${key}" aria-label="${key}. ${titles[key]}" title="${titles[key]}">${key}</a>`).join("");
view.innerHTML=keys.map(chapterHTML).join("")+appendix();

// All chapters stay mounted. Opening an example never replaces the proof.
compact.addEventListener("change",()=>{
  const near=[...view.querySelectorAll("section")].find(s=>s.getBoundingClientRect().bottom>90);
  const before=near?.getBoundingClientRect().top;
  for(const key of keys)for(const {id,text} of proof[key]) {
    const section=document.getElementById(id==="E"?"E.1":id);
    const tex=text.split("$$");
    section.querySelectorAll(".equation .scroll").forEach((el,i)=>{
      el.innerHTML=typeset(tex[2*i+1],id,i);
    });
  }
  if(near)window.scrollBy(0,near.getBoundingClientRect().top-before);
});
const labs=[...view.querySelectorAll(".example")];
function renderLab(details) {
  draw(details.querySelector(".lab"),details.dataset.key);
}
for(const details of labs) {
  details.addEventListener("toggle",()=>{if(details.open)renderLab(details);});
  details.addEventListener("click",event=>{
    if(!event.target.closest("[data-x]"))return;
    for(const other of labs)if(other.open&&other!==details&&"BEF".includes(other.dataset.key))renderLab(other);
  });
}

const symbols=cells(proof.M[1].text).slice(1);
function definition(target) {
  if(!target.matches(".mord.mathnormal"))return;
  const key=target.closest("article")?.id;
  const map={ε:0,ϵ:0,N:1,A:1,α:3,M:4,G:4,B:6,C:6,F:7,β:8,φ:10,S:12,H:14,g:14,L:15,D:16,θ:18,δ:19,z:20,Q:21,p:22,q:22,ℓ:23,R:24,P:27,K:34};
  if(key==="D")map.T=13;
  if(key==="J")Object.assign(map,{U:29,V:29});
  if(key==="K"||key==="L")Object.assign(map,{h:30,c:19,T:31,ϕ:33,t:34});
  const index=map[target.textContent];
  if(Number.isInteger(index))return symbols[index].map(prose).join("　");
}
function explain(target) {
  if(!hint.showPopover||target.closest("a,summary,.lab,aside"))return;
  const info=definition(target);
  const why=target.closest(".equation")?.dataset.why;
  if(!info&&!why)return;
  hint.innerHTML=info||why.split(";").map(escapeHTML).join(" → ");
  hint.showPopover();
  const r=target.getBoundingClientRect();
  hint.style.left=Math.max(12,Math.min(innerWidth-hint.offsetWidth-12,r.left+r.width/2-hint.offsetWidth/2))+"px";
  hint.style.top=(r.bottom+hint.offsetHeight+18<innerHeight?r.bottom+8:Math.max(8,r.top-hint.offsetHeight-8))+"px";
}
view.addEventListener("click",e=>{
  if(!window.getSelection().isCollapsed||!e.target.closest(".katex"))return;
  explain(e.target);
});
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
  hint.hidePopover?.();
  if(!pending){pending=true;requestAnimationFrame(markChapter);}
},{passive:true});
window.addEventListener("resize",markChapter);
function anchor() {
  const target=document.getElementById(location.hash.slice(1));
  if(target?.matches("details"))target.open=true;
  if(target)target.scrollIntoView({block:"start",behavior:"instant"});
  markChapter();
}
window.addEventListener("hashchange",anchor);
document.fonts.ready.then(anchor);
markChapter();

// Unobtrusive keyboard access. Native scrolling and selection remain available.
document.addEventListener("keydown",e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.target.closest("input,select,button,summary,textarea,[contenteditable]"))return;
  if(e.key==="Enter"&&e.target.matches(".equation .scroll"))return explain(e.target);
  if(e.key==="f"&&!e.repeat){
    if(document.fullscreenElement)document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(()=>{});
  }
  if(e.target.closest(".scroll"))return;
  if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
    e.preventDefault();
    const n=active+(e.key==="ArrowRight"?1:-1);
    track.children[n]?.click();
  }
});
