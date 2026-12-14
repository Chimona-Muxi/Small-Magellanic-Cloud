const range = n => Array.from({length:n}, (_,i) => i);
const fmt = x => String(+x.toFixed(3));
const total = a => a.reduce((s,x)=>s+x,0);
const defaults = {A:0,B:0,C:7,k:1,l:3,D:0,E:1,F:2,G:0,H:0,theta:37,Q:5,q:3,len:3,J:0,K:0,L:0,eps:6,round:0};
let state, selected;
export function resetLab() {
  state = {...defaults};
  selected = new Set([1,3,5,7]);
}
resetLab();
const svg = (body,label,h=216) => `<svg viewBox="0 0 480 ${h}" role="img" aria-label="${label}">${body}</svg>`;
const line = (x,y,X,Y,c="rule",w=1) => `<path d="M${x} ${y}L${X} ${Y}" stroke="var(--${c})" stroke-width="${w}"/>`;
const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${c})"/>`;
const label = (x,y,t,c="ink",s=16) => `<text x="${x}" y="${y}" text-anchor="middle" fill="var(--${c})" font-size="${s}">${t}</text>`;
const choice = (key,values,labels=values) => `<div class="choice">${values.map((v,i)=>`<button data-set="${key}" data-val="${v}" aria-pressed="${state[key]===v}">${labels[i]}</button>`).join("")}</div>`;
const select = (name,key,values) => `<label>${name} <select data-select="${key}">${values.map(v=>`<option ${state[key]===v?"selected":""}>${v}</option>`).join("")}</select></label>`;
function triples(S) {
  const list=[];
  for (let a=1;a<=10;a++) for(let d=1;a+2*d<=10;d++)
    if ([a,a+d,a+2*d].every(x=>S.has(x))) list.push([a,a+d,a+2*d]);
  return list;
}
function grid() {
  return `<div class="cells">${range(10).map(i=>`<button aria-label="切换整数 ${i+1}" aria-pressed="${selected.has(i+1)}" data-x="${i+1}">${i+1}</button>`).join("")}</div>`;
}
function spectrum(full) {
  const a=full?1:selected.size/10;
  return range(11).map(k=>{
    function coeff(type) {
      const v=range(10).map(i=> (type!==1?Number(full||selected.has(i+1)):0) - (type!==0?a:0));
      return Math.hypot(...["cos","sin"].map(fn=>total(v.map((x,i)=>x*Math[fn](-2*Math.PI*k*(i+1)/21)))))/21;
    }
    return [0,1,2].map(coeff);
  });
}
function partition(q,len) {
  return range(q).map(r=>{
    const row=range(20).map(i=>i+1).filter(x=>(x-1)%q===r);
    return range(Math.ceil(row.length/len)).map(i=>row.slice(i*len,(i+1)*len));
  });
}
function drawers() {
  const {theta,Q}=state;
  const bins=range(Q).map(()=>[]);
  range(Q+1).forEach(i=>bins[Math.floor((i*theta%100)*Q/100)].push(i));
  const hit=bins.find(b=>b.length>1);
  const [r,s]=hit, q=s-r, p=Math.floor(s*theta/100)-Math.floor(r*theta/100);
  return `<div class="controls">${select("θ × 100","theta",range(101))}${select("Q","Q",[2,3,4,5,6,7])}</div>
  <div class="bins" style="--n:${Q}">${bins.map((b,i)=>`<div><small>${i}/${Q}</small>${b.map(j=>`<span class="${[r,s].includes(j)?"hit":""}">${j} · ${(j*theta%100/100).toFixed(2)}</span>`).join("")}</div>`).join("")}</div>
  <p>θ = ${theta/100}，每列从标记值起，左闭右开。格内为编号与小数部分。</p>
  <b>r = ${r}，s = ${s}　→　q = ${q}，p = ${p}</b><p>|qθ − p| = ${Math.abs(q*theta-100*p)/100} &lt; 1/${Q}</p>`;
}
function circle(turns,cx,cy,r,n=1) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" stroke="var(--rule)" fill="none"/>`+
    line(cx-r-9,cy,cx+r+9,cy)+line(cx,cy-r-9,cx,cy+r+9)+range(n).map(i=>{
      const t=2*Math.PI*turns*(i+1), x=cx+r*Math.cos(t),y=cy+r*Math.sin(t);
      return `<g class="turn" style="--angle:${-360*turns*(i+1)}deg;transform-origin:${cx}px ${cy}px">${line(cx,cy,x,y,"accent",2)+dot(x,y,5,"accent")}</g>`;
    }).join("");
}
function bars(vals, names,scale=1) {
  const w=444/vals.length;
  return svg(line(18,101,462,101,"sub")+vals.map((v,i)=>{
    const x=18+(i+.5)*w, y=101-69*v/scale, color=v>=0?"accent":"amber";
    return line(x,101,x,y,color,w*.53)+label(x,y+(v>=0?-9:19),fmt(v),color,14)+label(x,210,names[i],"sub",14);
  }).join(""), "各项相对零线的偏差");
}
const data = {
 A(){
    const seq=[[2,5,8],[1,5,9],[4,5,6]], [a,b,c]=seq[state.A], d=b-a;
    const X=i=>16+44*i;
    const arc=(u,v)=>`<path class="arc" pathLength="1" d="M${X(u)} 116Q${X((u+v)/2)} 6 ${X(v)} 116" fill="none" stroke="var(--accent)" stroke-width="2.5"/>`+label(X((u+v)/2),45,"+"+d,"accent",19);
    return ["三项等距 · 整数示意",svg(line(16,116,456,116,"rule",2)+arc(a,b)+arc(b,c)+range(11).map(i=>{
      const hit=seq[state.A].includes(i);
      return dot(X(i),116,hit?10:4,hit?"accent":"sub")+label(X(i),151,i,hit?"accent":"sub",18);
    }).join("")+label(236,205,`${a} + ${c} = 2 × ${b}`,"ink",23),"两个相等的间距"),
    choice("A",[2,0,1],["公差 1","公差 3","公差 4"]),"中间项保持不动，两端与它相距同样远。"];
 },
 B(){
   return ["模 21 · 点击改变集合 B",`<div class="residues">${range(21).map(i=>i>0&&i<=10?
    `<button data-x="${i}" aria-pressed="${selected.has(i)}">${i}</button>`:`<span>${i}</span>`).join("")}</div>
    <p>可选的 1 至 10 属于 C，实色为 B。</p><b>[22]₂₁ = [1]₂₁　 f(22) = 0　 F([22]₂₁) = ${+selected.has(1)}</b>`,
    "","正公差三项共 "+triples(selected).length+" 组　"+triples(selected).map(x=>"("+x.join(",")+")").join(" ")];
 },
 C(){
   const {C:M,k,l}=state, step=(k-l)/M;
   return ["正交性 · 单位根求和",svg(circle(-step,130,108,86,M)+label(346,90,"k − l = "+(k-l))+label(346,138,"求和 = "+(k===l?M:0),"accent",29),"单位根向量与和"),
   `<div class="controls">${select("M","C",[5,7,9,11])}${select("k","k",range(M))}${select("l","l",range(M))}</div>`,
   k===l?"每个向量都指向 1，叠在同一位置。":"向量按单位根对称分布，重合时按重数计。"];
 },
 D(){
   const stage=state.D;
   let sums=range(7).map(k=>range(7).map(l=>range(7).filter(j=>(!stage||(k+l+j)%7===0)&&(stage<2||(l+2*j)%7===0)).length));
   return ["M = 7 · 逐次筛选",svg(sums.map((row,k)=>row.map((v,l)=>dot(36+l*29,21+k*29,v===7?11:v?7:2,v?"accent":"rule")).join("")).join("")+
   label(349,69,"保留的 (k, l, j)") + label(349,128,total(sums.flat()),"accent",45)+label(349,169,["全部独立","k+l+j ≡ 0","再令 l+2j ≡ 0"][stage]),"行 k 列 l，圆点表示保留的 j 的个数"),
   choice("D",[0,1,2],["全部","对 a 求和","再对 b 求和"]), "行 k，列 l。每格可选的 j 有 "+["7 个。","1 个。","0 或 1 个，亮点满足 k = j，l ≡ −2j。"][stage]];
 },
 E(){
   const specs=spectrum(state.E);
   return ["频谱示意 · M = 21",svg(line(18,175,465,175)+specs.map((row,k)=>row.map((v,t)=>line(30+41*k+8*t,175,30+41*k+8*t,175-320*v,["sub","amber","accent"][t],6)).join("")+label(38+k*41,200,k)).join(""),"F H g 的傅里叶系数模"),
    choice("E",[1,0],["填满区间","使用 B 章集合"]), "横轴为 k，柱从左到右为 F、H、g 的系数模。其余频率由共轭对称确定。"];
 },
 F(){
   const a=selected.size/10;
   const balance=total(range(10).map(i=>10*Number(selected.has(i+1))-selected.size))/10;
   const vals=range(10).map(i=>[+selected.has(i+1),a,+selected.has(i+1)-a][state.F]);
   return ["中心化示意 · 点击整数改集合",bars(vals,range(10).map(i=>i+1))+grid(),
   choice("F",[0,1,2],["F","H","g = F − H"]),
   `α = ${a}　∑g = ${balance}　正公差三项 ${triples(selected).length} 组。C 外三个函数均为零。`];
 },
 G(){
   let rows=[["g","F","F"],["H","g","F"],["H","H","g"]];
   return ["逐项替换 · 三线性估计",svg(rows.map((row,r)=>row.map((f,i)=>label(54+65*i,46+65*r,f,f==="g"?"accent":"ink",f==="g"?32:23)).join("")+label(326,46+65*r,["≤ M² D β","≤ M² D β √α","≤ M² D αβ"][r],state.G===r?"accent":"sub",23)+
    (state.G===r?line(16,21+65*r,16,52+65*r,"accent",5):"")).join(""),"三个位置依次出现偏差函数"),
   choice("G",[0,1,2],["第一项","第二项","第三项"]),
   ["提取 |ĝ(j)|，两组 F 的平方和均为 β。","提取 |ĝ(−2j)|，其余两组平方和为 αβ 与 β。","提取 |ĝ(j)|，两组 H 的平方和均为 αβ。"][state.G]];
 },
 H(){
   return ["独立示意 · 与本轮频率无关",
    state.H===0?drawers():state.H===1?svg(circle(.21,118,104,75,4)+circle(1.05,361,104,75,4)+label(118,210,"q = 1  ·  75.6°")+label(361,210,"q = 5  ·  18°"),"两组顺时针旋转的相位")+"<p>θ = 0.21，从 1 顺时针走四步。378° 与 18° 的终点相同。</p>":
    bars(state.H===2?[.5,-.5,.5,-.5]:[-.5,-.5,-.5,-.5],[1,2,3,4])+`<p>${state.H===2?"普通和为 0。":"乘 (−1)ˣ 后总和为 −2。"}这里的 1/2 并非奇数模群的频率。</p>`,
    choice("H",[0,1,2,3],["抽屉","旋转","普通和","加权和"]),""];
 },
 I(){
    const {q,len}=state, rows=partition(q,len);
    const rem=total(rows.flat().map(p=>p.length<len?p.length:0));
    return ["仅演示划分结构 · N = 20",`<div class="parts">${rows.map((row,i)=>`<div>R${i+1} ${row.map(p=>`<span class="${p.length<len?"tail":""}">${p.join("　")}</span>`).join("")}</div>`).join("")}</div>`,
    `<div class="controls">${select("q","q",[2,3,4,5])}${select("示意段长","len",[2,3,4,5])}</div>`,
    `共 ${rows.flat(2).length} 点，虚线短尾 ${rem} 点 &lt; qℓ = ${q*len}。理论 ℓ(20) = 0，未达规模条件。`];
 },
 J(){
   const replaced=state.J>0;
   return ["分段替换 · 示意相位",svg([0,1,2].map(i=>{
     const x=82+158*i, angle=.02+.25*i;
     return circle(0,x,92,57,0)+range(3).map(j=>{
       const t=2*Math.PI*(angle+(replaced?0:j*.035));
       const from=replaced?j*.035*360:0;
       return `<g style="--angle:${from}deg;transform-origin:${x}px 92px" class="${state.J===1?"turn":""}">${line(x,92,x+57*Math.cos(t),92+57*Math.sin(t),j?"amber":"accent",j?2:4)}</g>`;
     }).join("")+label(x,183,"P"+(i+1)+" · "+(replaced?"首项":"原相位"));
   }).join(""),"每组相位分别靠拢本组首项",195),
   choice("J",[0,1,2],["原和 U","逐段替换 V","误差界"]),
   ["示意三段，每段内相位相近。","替换后同段三条射线重合，不同段首项各异。","正式条件 I5 下，误差 ≤ δN/8，因此 |V| ≥ 7δN/8。"][state.J]];
 },
 K(){
   const ps=partition(3,3).flat(), A=[1,4,7,10,2,8,6,9,12,19];
   const h=ps.map(p=>p.filter(x=>A.includes(x)).length-p.length/2);
   return ["偏差示意 · N = 20，α = 1/2",bars(h,ps.map(p=>p[0]),1.5)+`<p>A = {${A.slice().sort((a,b)=>a-b).join(", ")}}</p>`,
   choice("K",range(ps.length),ps.map((_,i)=>i+1)),
   `第 ${state.K+1} 段 {${ps[state.K]}}，h = ${h[state.K]}。横轴为首项。∑h = ${total(h)}，∑|h| = ${total(h.map(Math.abs))}。`];
 },
 L(){
    const e=state.eps,t=Math.floor(720*(10-e)/(e*e))+1;
    const i=Math.min(t,state.round);
    const numerator=720*e+i*e*e;
    return ["反证下界 · 非实际密度",state.L===0?`<div class="controls">${select("ε × 10","eps",[3,4,5,6,7,8,9,10])}<label>第 ${i} / ${t} 轮 <input type="range" min="0" max="${t}" value="${i}" data-select="round"></label></div>
      <div class="gauge"><div style="width:${numerator/72}%"></div></div><b>ε + ic = ${numerator}/7200 ${numerator>7200?"&gt; 1，矛盾":"≤ 1"}</b>
      <p>若起点 N ≥ K<sub>${t}</sub>，则 N<sub>${i}</sub> ≥ K<sub>${t-i}</sub>。</p>`:state.L===1?
      svg(range(5).map(j=>label(62+j*89,45,j+1,j%2?"sub":"accent",23)+line(62+j*89,64,62+j*89,136,j%2?"rule":"accent",2)+label(62+j*89,170,4+j*3,j%2?"sub":"accent",23)).join(""),"1、3、5 映为 4、10、16"):
      "<p>从一次所需的 K₀ 出发，倒推起点。</p><b>K₀　←　K₁　←　…　←　Kₜ</b><p>每一步只需 ℓ(Kⱼ) ≥ Kⱼ₋₁。实际长度从右向左推进，阈值由左向右构造。</p>",
      choice("L",[0,1,2],["密度下界","仿射编号","反向阈值"]),
      ["滑到最后一轮查看矛盾。","φ(j) = 4 + (j − 1) × 3，公差 2 变为 6。","只显示层级，避免巨数溢出。"][state.L]];
 }
};
export function draw(node,key) {
  const [title,figure,controls,caption]=data[key]();
  node.innerHTML=`<h4>${title}</h4><div class="graphic">${figure}</div>${controls}<div class="caption">${caption}</div>`;
  function update(target) {
    const d=target.dataset;
    if (d.x) selected.has(+d.x)?selected.delete(+d.x):selected.add(+d.x);
    else if (d.set) state[d.set]=+d.val;
    else if (d.select) {
      state[d.select]=+target.value;
      if(d.select==="C"){state.k%=state.C;state.l%=state.C;}
      if(d.select==="eps") state.round=0;
    } else return;
    const focus=d.x?`[data-x="${d.x}"]`:d.set?`[data-set="${d.set}"][data-val="${d.val}"]`:`[data-select="${d.select}"]`;
    draw(node,key);
    node.querySelector(focus)?.focus({preventScroll:true});
  }
  node.onclick=e=>{if(e.target.matches("button"))update(e.target)};
  node.onchange=e=>update(e.target);
}
