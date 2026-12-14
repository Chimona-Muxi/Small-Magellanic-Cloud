import {range,sum,mod,phase,dft,distance,plus,drawers,counts,sample,partition,rounds,threshold,triples,challenges,sieve,budget} from "./model.mjs";

const nums=n=>range(n).map(x=>x+1);
const fmt=x=>String(+x.toFixed(5));
const z=([a,b])=>fmt(a)+(Number(fmt(b))<0?"":"+")+fmt(b)+"i";
const regular=[1,3,4,7,9],large=[1,2,4,6,7,8,9,10,12,19];
const st={N:30,x:1,add:3,k:1,t:1,m:2,n:6,index:0,re:1,im:0,freq:-1,y:1,s:3,beta:20,eps:1,
  interval:10,Q:5,rational:0,j:2,q:3,len:3,part:0,auto:0,exclude:0,pick:1,e:6,round:81,phaseQ:5};
let challenge=new Set(challenges[30]),small=sample(10,new Set(regular)),data=sample(20,new Set(large));
const vector=[[1,0],[0,1],[-1,0],[2,0],[0,-1]];
const controls=(...items)=>`<div class="controls">${items.join("")}</div>`;
const caption=s=>`<p class="caption">${s}</p>`;
const btn=(key,value,label,pressed,cls="")=>`<button type="button" class="${cls}" data-key="${key}" data-v="${value}" ${pressed===undefined?"":`aria-pressed="${pressed}"`}>${label}</button>`;
const slider=(title,key,min,max)=>`<label>${title} <input type="range" min="${min}" max="${max}" data-key="${key}" value="${st[key]}"></label>`;
const select=(title,key,values)=>`<label>${title} <select data-key="${key}">${values.map(n=>`<option ${n===st[key]?"selected":""}>${n}</option>`).join("")}</select></label>`;
const row=(arr,tag)=>"<tr>"+arr.map(v=>`<${tag}>${v}</${tag}>`).join("")+"</tr>";
const table=(heads,rows)=>`<div class="scroll" tabindex="0"><table>${row(heads,"th")}${rows.map(r=>row(r,"td")).join("")}</table></div>`;
const grid=(N,A,key,hits=[])=>`<div class="cells">${nums(N).map(x=>btn(key,x,x,A.has(x),hits.includes(x)?"conflict":"")).join("")}</div>`;
const svg=(body,title,h=200,w=600)=>`<svg role="img" aria-label="${title}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const line=(x,y,a,b,c="rule",width=1)=>`<path d="M${x} ${y}L${a} ${b}" stroke="var(--${c})" stroke-width="${width}"/>`;
const dot=(x,y,r,c="accent")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${c})"/>`;
const label=(x,y,v,c="ink",size=15)=>`<text text-anchor="middle" x="${x}" y="${y}" font-size="${size}" fill="var(--${c})">${v}</text>`;
const path=(points,c="accent",w=2)=>`<polyline fill="none" stroke="var(--${c})" stroke-width="${w}" points="${points.join(" ")}"/>`;
const axis=(N,xs,hits=[])=>svg(line(18,13,582,13,"sub")+nums(N).map(x=>{
  const a=18+564*(x-1)/(N-1);
  return dot(a,13,xs.includes(x)?6:2,hits.includes(x)?"amber":xs.includes(x)?"accent":"sub")+label(a,38,x);
}).join(""),"整数数轴",46);
const magnitude=v=>dft(v).map(a=>distance(a));
const group=(...panels)=>'<div class="paired">'+panels.join("")+'</div>';
const fraction=(n,d)=>`${n}/${d} ≈ ${fmt(n/d)}`;
const list=a=>a.length?a.join("，"):"∅";
function stems(series,names,max,negative=false){
  const step=negative?109:83,n=series[0].length;
  return svg(series.map((a,i)=>{
    const y=step*i+62;
    return label(21,y-14,names[i],"ink",17)+line(46,y,585,y,"sub")+a.map((v,j)=>{
      const x=48+534*j/(n-1),Y=y-46*v/max,c=v<0?"amber":"accent";
      return line(x,y,x,Y,c,2)+dot(x,Y,3,c)+(i===series.length-1?label(x,y+(negative?45:21),j,"sub",14):"");
    }).join("");
  }).join(""),names.join("、")+" 同轴茎图",step*series.length+12);
}
// Mathematical positive angles go up at the rightmost point (SVG y goes down).
function circle(turns,names,title,ray=false){
  const xy=(v,r)=>[145+r*Math.cos(2*Math.PI*v),123-r*Math.sin(2*Math.PI*v)];
  const groups=new Map();
  turns.forEach((v,i)=>{
    const key=Math.round(mod(v,1)*1e7)%1e7;
    if(!groups.has(key))groups.set(key,{v,ids:[]});
    groups.get(key).ids.push(names[i]);
  });
  return svg(line(37,123,253,123)+line(145,15,145,231)+
    '<circle cx="145" cy="123" r="85" fill="none" stroke="var(--sub)"/>'+
    [...groups.values()].map(({v,ids})=>{
      const [x,y]=xy(v,108);
      return (ray?line(145,123,...xy(v,85),"accent",1.7):"")+dot(...xy(v,85),4)+
        label(x,y+5,ids.length>1?"×"+ids.length:ids[0],"ink",14);
    }).join("")+label(145,259,title),title,270,290);
}
function polygon(vs,title,scale){
  const a=[[0,0]];
  vs.forEach(v=>a.push(plus(a.at(-1),v)));
  const size=scale||Math.max(1,...a.flat().map(Math.abs));
  const xy=([x,y])=>[145+98*x/size,123-98*y/size];
  return svg(line(25,123,265,123)+line(145,10,145,235)+
    path(a.map(xy),"accent",2)+a.map(v=>dot(...xy(v),3)).join("")+
    line(...xy(a[0]),...xy(a.at(-1)),"amber",2.5)+dot(...xy(a.at(-1)),4,"amber")+
    label(145,259,title),title,270,290);
}
function opening(){
  const {N}=st,T=triples(N,challenge),hits=T.flat();
  return controls(select("N","N",[5,10,20,30]),btn("preset",1,"载入示例"),btn("preset",0,"清空"))+
    grid(N,challenge,"number",hits)+axis(N,[...challenge],hits)+
    `<p>|A| = ${challenge.size}　α = ${fraction(challenge.size,N)}　T(A) = ${T.length}</p>`+
    (T.length?`<div class="conflicts">${T.map(t=>"("+t.join(", ")+")").join("　")}</div>`:"当前没有非平凡三项。")+
    caption("可自由增删整数。标记表示参与冲突的点。示例只展示一种选法，不主张最优。");
}
function densities(){
  const labels=["正自然密度","正下密度，无自然密度","正上密度，下密度为零"];
  const graphs=labels.map((title,i)=>{
    const f=x=>i===0?.55+.35*Math.sin(19*x)/(1+9*x):i===1?.56+.25*Math.sin(18*x):.43*(1+Math.sin(18*x));
    return svg(line(12,14,12,113,"sub")+line(12,113,187,113,"sub")+
      [i===0?.55:i===1?.31:0,i===0?.55:i===1?.81:.86].map(v=>line(13,113-v*99,186,113-v*99,"rule",1.5)).join("")+
      path(range(161).map(j=>[13+1.08*j,113-99*f(j/160)]))+label(98,137,title,"ink",13),title,146,197);
  });
  return table(["集合","前 N 项的计数","自然密度"],[["正整数","N","1"],["偶数","⌊N/2⌋","1/2"],["3 的倍数","⌊N/3⌋","1/3"],["平方数","⌊√N⌋","0"],["2 的幂","⌊log₂N⌋ + 1","0"]])+
    '<div class="curves">'+graphs.join("")+'</div>'+caption("极限形态示意，横轴为增长的 N，纵轴为比例。曲线不对应某个集合的实际前缀。正自然密度 ⇒ 正下密度 ⇒ 正上密度。");
}
function ten(){
  return controls(btn("ten",1,"原例 0.5"),btn("ten",2,"原例 0.4"),btn("ten",3,"选满区间"),btn("ten",0,"清空"))+
    grid(10,small.A,"small")+caption(`共用十点例　α = ${small.A.size}/10，β = ${small.A.size}/21，T(A) = ${triples(10,small.A).length}。仅示意，不要求满足反设。`);
}
function ring(){
  const {x,add}=st,r=mod(x,21),s=mod(x+add,21);
  const graph=svg('<circle cx="300" cy="142" r="106" fill="none" stroke="var(--rule)"/>'+range(21).map(j=>{
    const [a,b]=phase(j/21);
    return dot(300+106*a,142-106*b,small.F[j]?7:3,j>0&&j<=10?"accent":"sub")+
      label(300+129*a,147-129*b,j,j===r||j===s?"amber":"ink",16);
  }).join("")+label(300,132,`[${x}]₂₁ = [${r}]₂₁`)+label(300,162,`[${x}] + [${add}] = [${s}]`,"amber"),"模 21 的标准代表元",288);
  return ten()+controls(select("代表元 x","x",range(53).map(j=>j-20)),select("加数","add",range(21)))+
    axis(10,[...small.A])+graph+caption("环上着色的 1 至 10 表示 C，大点表示 B，环内加法在模 21 的群上进行。")+
    table(["整数 u","f(u)","[u]₂₁","F([u])"],[r,r+21,r-21].map(v=>[v,+small.A.has(v),"["+r+"]",small.F[r]]));
}
function transform(){
  const co=dft(vector),back=dft(co,true),{freq}=st;
  return controls(select("点 x","index",range(5)),select("实部","re",range(7).map(j=>j-3)),select("虚部","im",range(7).map(j=>j-3)))+
    caption("M = 5　逐点向量 ("+vector.map(z).join("，")+")　→　频率坐标的模")+
    stems([co.map(a=>distance(a))],["|Û|"],Math.max(1,...co.map(a=>distance(a))))+
    table(["x 或 k","U([x])","Û(k) ≈","反演 ≈"],vector.map((a,j)=>[j,z(a),z(co[j]),z(back[j])]))+
    select("频率 k","freq",range(15).map(x=>x-7))+`<p>Û(${freq}) = Û(${mod(freq,5)}) ≈ ${z(co[mod(freq,5)])}</p>`+
    caption("零频为平均值 "+z(co[0])+"，最大反演误差 "+Math.max(...back.map((v,i)=>distance(v,vector[i]))).toExponential(2)+"，检验容差 10⁻⁹。");
}
function filter(){
  return '<div class="curves">'+sieve(7).map((g,i)=>svg(g.map((row,k)=>row.map((n,l)=>
    (n?`<rect x="${9+26*l}" y="${6+26*k}" width="24" height="24" fill="var(--accent)" opacity=".14"/>`:"")+
    label(21+26*l,23+26*k,n||"·",n?"accent":"sub")).join("")).join("")+
    label(100,208,["独立编号","对 a 求和","再对 b 求和"][i]+" · "+sum(g.flat())), "频率筛选",220,200)).join("")+'</div>'+
    caption("M = 7，每行固定 k，每列固定 l。格内为可用的 j 的个数。首项与公差各筛一次，每次留下的和都贡献因子 M。");
}
function spectrum(curve=false){
  const {beta}=st,{bound,min}=budget(beta);
  const b=beta/100,x=45+510*b/.5,y=150-120*bound/.125;
  const plot=svg(line(45,20,45,150,"sub")+line(45,150,560,150,"sub")+
    path(range(101).map(j=>[45+5.1*j,150-120*(j/100)**2]))+dot(555,30,5,"paper")+line(x,150,x,y,"amber")+dot(x,y,5,"amber")+
    label(27,32,"⅛")+label(45,173,"0")+label(555,173,"½")+label(582,156,"β")+label(156,42,"理论下界 β²/2"),"理论下界曲线",184);

  if(curve)return plot+slider("理论 β","beta",1,49)+`<p>β = ${b}　D_F ≥ ${bound}　M ≥ ${min}</p>`+
    caption("独立参数，0 < β < 1/2。规模下界向上取整，M 还须为奇数。结论以 AP-free 为前提，不能反推。");
  const series=[small.F,small.H,small.g].map(magnitude);
  return ten()+stems(series,["|F̂|","|Ĥ|","|ĝ|"],Math.max(.01,...series.flat()))+
    caption("实测模谱，横轴 k = 0,…,20。三行同尺度。非零频峰值依次约为 "+series.map(v=>fmt(Math.max(...v.slice(1)))).join("、")+"。");
}
function balance(){
  const {F,H,g,A,G}=small;
  const rows=[["x",...range(21)],["F",...F],["H",...H],["g",...g.map(fmt)]];
  return ten()+stems([F,H,g],["F","H","g"],1,true)+
    '<div class="scroll" tabindex="0"><table class="transpose">'+rows.map(r=>row(r,"td")).join("")+'</table></div>'+
    caption(`标准代表元 0 至 20，同轴同尺度。ΣF = ΣH = ${A.size}，Σg ≈ ${fmt(sum(g))}，ĝ(0) ≈ ${z(G[0])}，S(F) = ${counts(F).length}。`);
}


function early(id){
  const {k,t,m,n,y,s,interval:N,eps}=st;
  switch(id){
    case "challenge":return opening();
    case "density":return densities();
    case "local":return axis(20,[2,4,6,8,10,13,17,19],[2,4,6,8,10])+caption("局部密度示意　8/20 → 5/5。偶数段 P = {2,4,6,8,10} 全选，集合含三项，未满足反设。");
    case "ring":return ring();
    case "wrap":return table(["(1,4,2)","1 + 2 − 2 × 4","模结果","判断"],[["M = 5","−5","0","绕回的假三项"],["M = 11","−5","6","排除"]]);
    case "character":return controls(select("k","k",range(7)),select("t","t",[-2,-1,0,1,2]))+
      group(circle(range(7).map(j=>k*j/7),range(7),"M = 7，标号为 x",true),circle([k/7,k*(1+7*t)/7],[1,1+7*t],"代表元 1 与 "+(1+7*t),true))+
      caption("圆上 × 表示重数。代表元平移 7t，额外旋转 "+k*t+" 个整圈，相位仍约为 "+z(phase(k/7))+"。");
    case "roots":{
      const turns=range(n).map(j=>j*m/6),vs=turns.map(phase);
      return controls(select("m = k − l","m",range(7)),slider("项数","n",1,6))+
        group(circle(turns,range(n),"单位根与重数",true),polygon(vs,"首尾相接 · 合向量"))+
        caption(`M = 6，前 ${n} 项之和 ≈ ${z(vs.reduce(plus,[0,0]))}。全部六项之和为 ${m%6?0:6}。`);
    }
    case "transform":return transform();
    case "energy":{
      const norm=a=>sum(a.map(v=>distance(v)**2)),left=norm(dft(vector)),right=norm(vector)/5;
      return caption(`沿用 C.6 的向量。频率能量 ≈ ${fmt(left)}，空间能量 / 5 ≈ ${fmt(right)}，差的模 ${Math.abs(left-right).toExponential(2)}，容差 10⁻⁹。`);
    }
    case "count":{
      const xs=[y,(y+s)%21,(y+2*s)%21],vals=xs.map(j=>small.F[j]),T=triples(10,small.A);
      return ten()+controls(select("首项 y","y",range(21)),select("公差 s","s",range(21)))+
        `<p>${xs.map(x=>"["+x+"]").join(" → ")}　${vals.join(" × ")} = ${+vals.every(Boolean)}</p>`+
        caption((s?`反向取 y = [${xs[2]}]，s = [${21-s}]`:"零公差为平凡项")+`。枚举 441 对，S(F) = ${small.A.size} + 2 × ${T.length} = ${counts(small.F).length}。正向三项 ${list(T.map(a=>"("+a+")"))}。`);
    }
    case "filter":return filter();
    case "spectrum":return spectrum();
    case "balance":return balance();
    case "interval":return select("区间长度","interval",nums(14))+
      table(["公差","平凡","正向","反向"],[[0,N,0,0],...nums(Math.floor((N-1)/2)).map(j=>[j,0,N-2*j,N-2*j])])+
      caption("直接枚举 "+counts(range(2*N+1).map(x=>+(x>0&&x<=N))).length+" 项，⌈N²/2⌉ = "+Math.ceil(N*N/2)+"。");
    case "scale":return slider("另取固定下界 ε","eps",1,10)+`<p>ε = ${eps/10}　α ≥ ${eps/10}　N ≥ ${Math.ceil(400/(eps*eps))}</p>`+
      caption("本次参数只说明 F4 的充分条件。实际 α 由 N 与 A 决定，最终阈值还要满足 L.4。");
    case "permute":return svg(range(7).map(j=>{
      const x=58+80*j,Y=58+80*mod(-2*j,7);
      return line(x,30,Y,108,j%2?"accent":"sub",1.5)+label(x,22,j)+label(x,130,j);
    }).join(""),"上排 j，下排负二倍取模",140);
  }
}
function phases(weights=false){
  const v=[.5,-.5,.5,-.5],w=v.map((a,j)=>a*(-1)**(j+1));
  const arrows=(a,title)=>svg(a.map((v,i)=>{
    const y=20+25*i,x=142+140*v,d=Math.sign(v)*8;
    return label(23,y+4,i+1)+line(142,y,x,y,"accent",2)+path([[x-d,y-4],[x,y],[x-d,y+4]])+label(254,y+4,v);
  }).join("")+label(143,129,title+" "+sum(a)),title,145,290);
  if(weights)return group(arrows(v,"原和"),arrows(w,"乘 (−1)ˣ 后"))+
    caption("四项独立示意，向量沿实轴。每项模长保持 1/2，加权后全部向左。");
  return group(...[1,st.phaseQ].map(q=>{
      const xs=range(5).map(i=>1+i*q);
      return circle(xs.map(x=>-.21*x),xs,"q = "+q+" · 顺时针 "+(fmt(mod(21*q,100)*3.6)+"°"),true);
    }))+slider("第二组公差 q","phaseQ",1,9)+caption("独立例 θ = 0.21，点旁标注整数 x。正式证明的 θ 仍由已选频率确定。");
}
function bins(){
  const [num,den]=st.rational?[8,21]:[37,100],Q=st.Q;
  const {r,s,p,q,bins,error}=drawers(num,den,Q);
  return controls(btn("ratio",0,"37/100",!st.rational),btn("ratio",1,"8/21",!!st.rational),slider("Q","Q",1,12))+
    `<p>θ = ${num}/${den}　Q = ${Q}　${Q+1} 个编号</p>`+
    `<div class="bins" style="--n:${Q}">${bins.map((items,h)=>`<div><small>${h}/${Q}</small>${items.map(j=>`<span class="${j===r||j===s?"hit":""}">${j} · ${mod(j*num,den)}/${den}</span>`).join("")}</div>`).join("")}</div>`+
    caption("每格左闭右开，顶部标左端点。格内为编号与小数部分。")+
    svg(line(114,22,486,22,"accent",2)+line(114,13,114,31,"accent",2)+dot(486,22,5,"accent")+dot(486,22,3,"paper")+label(300,15,"宽度 1/"+Q), "半开箱宽",38)+
    `r = ${r}，s = ${s}，q = ${q}，p = ${p}<p>|qθ − p| = ${error}/${den} ≈ ${fmt(error/den)} &lt; 1/${Q}</p>`+
    caption("独立引理实验。两点同箱，所以距离严格小于箱宽。");
}
function chord(){
  const {k,M,Q,approximation:ap}=data;
  if(!ap)return caption("共享集合的平衡函数为零，未选非零频率。");
  const j=st.j,t=-2*Math.PI*j*(ap.q*k/M-ap.p),r=77;
  const pts=range(101).map(h=>[300+r*Math.cos(t*h/100),94-r*Math.sin(t*h/100)]);
  return caption(`二十点小例　实测 θ = ${k}/41，Q = ${Q}，抽屉给出 (p,q) = (${ap.p},${ap.q})。旋转首相位到 1。`)+
    slider("累计步数 j","j",0,Math.floor(19/ap.q))+
    svg('<circle cx="300" cy="94" r="77" fill="none" stroke="var(--rule)"/>'+path(pts,"accent",3)+line(...pts[0],...pts.at(-1),"amber",2)+dot(...pts[0],4)+dot(...pts.at(-1),4,"amber"),"累计弧与弦",186)+
    `j = ${j}　弦长 ≈ ${fmt(2*Math.abs(Math.sin(t/2)))}　累计弧长 ≈ ${fmt(Math.abs(t))}　上界 ≈ ${fmt(2*Math.PI*j/Q)}`;
}
function split(d){
  const {rows,parts,tailSize}=d;
  return grid(20,data.A,"big")+controls(slider("手选 q","q",1,8),slider("段长 ℓ","len",1,10),
    ...(data.k?[btn("auto",+!st.auto,st.auto?"改用手选":"采用抽屉公差")]:[]))+
    axis(20,[...data.A],parts.filter(p=>p.tail).flatMap(p=>p.xs))+
    `<div class="parts scroll">${rows.map((row,h)=>`<div>R${h+1} ${parts.filter(p=>p.r===h+1).map(p=>`<span class="${p.tail?"tail":""}">${p.xs.join("　")}</span>`).join("")} ${row.length} = ${Math.floor(row.length/st.len)} × ${st.len} + ${row.length%st.len}</div>`).join("")}</div>`+
    caption(`末行对应余数 0。${parts.length} 段无重叠，覆盖 ${new Set(parts.flatMap(p=>p.xs)).size} 点。虚线短尾 ${tailSize} 点，元素为 ${list(parts.filter(p=>p.tail).flatMap(p=>p.xs))}。完整段跨度 ${(st.len-1)*rows.length}。`)+
    caption("各段首项相位约为 "+(data.k?parts.map(p=>z(p.points[0].z)).join("，"):"未定义"));
}
function deviations(d,tails){
  const {parts,positive,negative,absolute,signed,best,tailLoss}=d;
  const max=Math.max(1,...parts.map(p=>Math.abs(p.h)));
  const graph=svg(line(26,78,580,78)+line(26,213,580,213)+line(26,78-62*data.alpha,580,78-62*data.alpha,"sub")+
    parts.map((p,j)=>{
      const unit=550/parts.length,x=29+unit*(j+.5),H=213-p.h*59/max,c=p.tail?"amber":"accent";
      const fade=tails&&st.exclude&&p.tail;
      return `<g data-key="part" data-v="${j}" style="cursor:pointer" opacity="${fade?.22:1}">
        <rect x="${x-unit*.48}" y="0" width="${unit*.96}" height="290" fill="${st.part===j?"var(--wash)":"transparent"}"/>
        ${line(x,78,x,78-62*p.density,c,unit*.48)+label(x,104,j+1)}
        ${line(x,213,x,H,p.h<0?"amber":"accent",unit*.48)+label(x,H+(p.h>0?-7:14),fmt(p.h),"ink",12)}
        ${label(x,302,(p.tail?"尾":"")+String(j+1),"sub",13)}</g>`;
    }).join("")+label(300,135,"数量偏差 h(P)"),"局部密度与数量偏差，点击选择段",312);
  const p=parts[st.part],bestIdx=parts.indexOf(best);
  return caption("局部密度，横线为全局 α = "+data.alpha+"。下图保留各段相同编号。")+graph+
    controls(select("第几段","pick",nums(parts.length)),...(tails?[btn("exclude",+!st.exclude,st.exclude?"恢复短尾":"排除短尾")]:[]),
      ...(best?.numerator>0?[btn("part",bestIdx,"选最高密度完整段")]:[]))+
    `<p>P = {${p.xs}}　入选 ${p.count}/${p.n}　h = ${fmt(p.h)}　平均偏差 ≈ ${fmt(p.mean)}</p>`+
    `Σh = ${signed}　Σ|h| = ${absolute}　T₊ = ${positive}　T₋ = ${negative}`+
    (tails?caption(`短尾正贡献 ${tailLoss}，扣除后剩 ${fmt(positive-tailLoss)}。`+(best?.numerator>0?`最大完整段局部密度 ${best.count}/${best.n}，实际增量约 ${fmt(best.mean)}。`:"没有正偏差完整段。")):
    table(["段","元素","入选/长度","密度 ≈","h","平均 ≈"],parts.map((p,j)=>[j+1,p.xs.join(","),p.count+"/"+p.n,fmt(p.density),fmt(p.h),fmt(p.mean)])));
}


function linked(id){
  const ap=data.approximation,auto=st.auto&&ap;
  const q=auto?ap.q:st.q,d=partition(data,q,st.len),p=d.parts[st.part];
  const head=caption(`共享结构示意　N = 20，α = ${data.alpha}，${ap?"实测 θ = "+data.k+"/41":"g 恒为零，未选相位"}。${auto?"抽屉":"手选"}公差 ${q}，手选段长 ${st.len}。理论 ℓ(20) = 0，规模条件不成立。`);
  if(id==="partition")return head+split(d);
  if(id==="vectors"){
    const scale=Math.max(1,sum(p.points.map(v=>Math.abs(v.g))));
    return head+select("第几段","pick",nums(d.parts.length))+caption(`P = {${p.xs}}　首项 ${p.a}。青线逐点相加，另一色表示合向量。`)+
      group(polygon(p.points.map(a=>a.u),"原和 ≈ "+z(p.u),scale),polygon(p.points.map(a=>a.v),"替换后 ≈ "+z(p.v),scale))+
      table(["x","g","z ≈","gz ≈","gzₐ ≈","误差 ≈"],p.points.map(v=>[v.x,fmt(v.g),v.z?z(v.z):"—",z(v.u),z(v.v),fmt(v.err)]));
  }
  if(id==="errors"){
    const {U,V,parts,triangle,loss,pointBound}=d;
    return head+group(polygon(parts.map(a=>a.u),"U ≈ "+z(U),10),polygon(parts.map(a=>a.v),"V ≈ "+z(V),10))+
      `<p>U − V ≈ ${z([U[0]-V[0],U[1]-V[1]])}　|U − V| ≈ ${fmt(loss)}</p>逐段误差之和 ≈ ${fmt(triangle)}　逐点误差之和 ≈ ${fmt(pointBound)}`+
      table(["段","原和 ≈","替换后 ≈","误差 ≈"],parts.map((v,j)=>[j+1,z(v.u),z(v.v),fmt(v.err)]));
  }
  if(id==="affine"){
    const best=d.best;
    if(!best)return head+"没有完整段。";
    const xs=best.xs,js=nums(best.n),chosen=js.filter(j=>data.A.has(xs[j-1]));
    const tri=triples(best.n,new Set(chosen))[0]||(best.n>=3?[1,2,3]:[]);
    const row=a=>controls(...a.map((x,j)=>btn("affine",js[j],x,data.A.has(xs[j]),(tri.includes(js[j])?"mapped ":"")+(st.affine===js[j]?"paired-point":""))));
    return head+'<div class="aligned-map">原段 P'+row(xs)+"连续编号"+row(js)+'</div>' +caption(`实心为入选点。|A ∩ P| = |A′| = ${best.count}，密度均为 ${best.count}/${best.n}。`)+
      (tri.length?caption(`下划线的编号 ${tri} 映到 ${tri.map(j=>xs[j-1])}，公差 ${tri[1]-tri[0]} → ${(tri[1]-tri[0])*q}。${tri.every(j=>chosen.includes(j))?"该示例含三项，仅说明映射。":"仅展示位置关系，三点未全部入选。"}`):"段长不足三。");
  }
  return head+deviations(d,id==="tails");
}
function iteration(id){
  const {e,round}=st,t=rounds(e),r=Math.min(round,t),K=threshold(e);
  if(id==="levels")return table(["反向预留","正向迭代"],[
    ["K₀ → K₁ → … → Kₜ","N₀ ≥ Kₜ → N₁ ≥ Kₜ₋₁ → …"],
    ["ℓ(Kⱼ) ≥ Kⱼ₋₁","每次调用前 Nᵢ ≥ Kₜ₋ᵢ ≥ K₀"],
    [`K₀ = ${K}，K₁ = ${threshold(e,K)}`,`第 ${r} 轮后 Nᵢ ≥ K₍${t-r}₎`]
  ])+caption("沿用 L.3 的 ε。更高层按 L3 保留递归符号。");
  const value=j=>(720*e+j*e*e)/7200;
  const X=j=>24+244*j/t,Y=j=>174-140*(value(j)-e/10)/(value(t)-e/10);
  const shape=range(4).map(j=>line(35,23+43*j,264-49*j,23+43*j,"accent",8)+label(148,45+43*j,["N₀","N₁","…","Nₜ"][j])).join("");
  const stairs=path([[X(0),Y(0)],...nums(t).flatMap(j=>[[X(j),Y(j-1)],[X(j),Y(j)]])])+
    line(18,Y(t)+(value(t)-1)*140/(value(t)-e/10),278,Y(t)+(value(t)-1)*140/(value(t)-e/10),"amber",2)+
    label(12,174-140*(1-e/10)/(value(t)-e/10)+5,1,"amber")+dot(X(r),Y(r),5)+label(156,18,"末轮 > 1","amber");
  return group(svg(shape+label(144,215,"长度缩短 · 非等比例"),"区间缩短",230,290),
    svg(stairs+label(144,215,"理论下界 ε + ic"),"理论密度下界阶梯",230,290))+
    controls(slider("ε = "+e+"/10","e",1,10),slider("轮数 i","round",0,t))+
    `<p>c = ${e*e}/7200　t = ${t}　i = ${r}</p>ε + ic = ${720*e+r*e*e}/7200 ${r===t?"&gt; 1，矛盾":"≤ 1"}`+
    caption("阶梯仅在各轮长度足够时成立。越过 1 的是反证中的下界，实际密度不会超过 1。");
}
export function render(id){
  if(id==="weights")return phases(true);
  if(id==="curve")return spectrum(true);
  if(id==="phases")return phases();
  if(id==="bins")return bins();
  if(id==="chord")return chord();
  if(id==="budget")return caption("证明中的理论预算　|U| ≥ δN，损失至多 δN/8，|V| ≥ 7δN/8。")+
    svg(line(20,16,510,16,"accent",16)+line(510,16,580,16,"amber",16)+label(254,49,"保留至少 7/8")+label(546,49,"≤ 1/8"),"理论误差预算",60);
  if(["stairs","levels"].includes(id))return iteration(id);
  if(["partition","vectors","errors","deviation","tails","affine"].includes(id))return linked(id);
  return early(id);
}
function toggle(A,x){if(A.has(x))A.delete(x);else A.add(x);}
export function change(key,value){
  const v=Number(value);
  if(key==="N"||key==="preset"){
    if(key==="N")st.N=v;
    challenge=new Set(key==="preset"&&!v?[]:challenges[st.N]);
  }else if(key==="number")toggle(challenge,v);
  else if(key==="ten")small=sample(10,new Set([[],regular,[1,3,5,7],nums(10)][v]));
  else if(key==="small"){toggle(small.A,v);small=sample(10,small.A);}
  else if(key==="big"){toggle(data.A,v);data=sample(20,data.A);st.j=0;}
  else if(key==="ratio"){st.rational=v;st.Q=v?10:5;}
  else if(key==="affine"){
    st.affine=v;
  }else st[key]=v;
  if(key==="index")[st.re,st.im]=vector[v];
  if(["re","im"].includes(key))vector[st.index]=[st.re,st.im];
  if(key==="q")st.auto=0;
  if(key==="e")st.round=rounds(v);
  if(["auto","q","len","big"].includes(key)){st.part=0;st.pick=1;st.affine=0;}
  if(key==="pick")st.part=v-1;
  if(key==="part")st.pick=v+1;
}
export const dependencies=[
  ["ring","count","balance","spectrum"],["transform","energy"],
  ["chord","partition","vectors","errors","deviation","tails","affine"],["stairs","levels"]
];
