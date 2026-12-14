import {range,sum,mod,phase,dft,distance,plus,drawers,counts,sample,partition,rounds,threshold} from "./model.mjs";
const fmt = x => String(+x.toFixed(5));
const complex = ([a,b]) => fmt(a)+(Number(fmt(b))<0?"":"+")+fmt(b)+"i";
const state={a:1,b:4,c:7,terms:8,x:1,M:5,index:0,re:1,im:0,k:1,t:1,m:2,n:6,freq:1,y:1,s:0,modulus:7,full:1,N:10,odd:7,pair:1,theta:37,Q:5,j:1,q:3,len:3,auto:0,part:0,eps:6,round:0,layer:1,map:1};
const sets={10:new Set([1,3,5,7]),20:new Set([1,2,4,6,7,8,9,10,12,19])};
const vector=[[1,0],[0,1],[-1,0],[2,0],[0,-1]];
const svg = (body,label,h=216) => `<svg viewBox="0 0 480 ${h}" role="img" aria-label="${label}">${body}</svg>`;
const line = (x,y,X,Y,c="rule",w=1) => `<path d="M${x} ${y}L${X} ${Y}" stroke="var(--${c})" stroke-width="${w}"/>`;
const dot = (x,y,r,c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--${c})"/>`;
const label = (x,y,t,c="ink",s=16) => `<text x="${x}" y="${y}" text-anchor="middle" fill="var(--${c})" font-size="${s}">${t}</text>`;
const choice = (key,values,labels=values) => `<div class="choice">${values.map((v,i)=>`<button data-set="${key}" data-val="${v}" aria-pressed="${state[key]===v}">${labels[i]}</button>`).join("")}</div>`;
const select = (name,key,values) => `<label>${name} <select data-select="${key}">${values.map(v=>`<option ${state[key]===v?"selected":""}>${v}</option>`).join("")}</select></label>`;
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

const nums=n=>range(n).map(i=>i+1);
const control=(...args)=>'<div class="controls">'+args.join(" ")+'</div>';
const grid=N=>`<div class="cells">${nums(N).map(x=>`<button data-sample="${N}" data-x="${x}" aria-pressed="${sets[N].has(x)}">${x}</button>`).join("")}</div>`;
const note=t=>`<p class="caption">${t}</p>`;
const row=(values,tag)=>"<tr>"+values.map(x=>`<${tag}>${x}</${tag}>`).join("")+"</tr>";
const table=(header,rows)=>`<div class="scroll" tabindex="0"><table>${row(header,"th")}${rows.map(r=>row(r,"td")).join("")}</table></div>`;
const mark=(value,active)=>active?`<strong class="focus-value">${value}</strong>`:value;
const axes=(xs,n=10)=>svg(line(24,30,456,30,"sub")+nums(n).map(x=>{
  const X=24+432*(x-1)/(n-1),on=xs.includes(x);
  return dot(X,30,on?6:3,on?"accent":"sub")+label(X,56,x);
}).join(""),"整数数轴",68);
const inspect=(a,b)=>distance(a,b).toExponential(2);
function series(id,i){
  const {a,b,c,terms,x,M,k,t,n,m,freq,y,s,modulus,odd,pair,N}=state;
  const small=sample(10,sets[10]);
  const {F,H,g,alpha,beta}=small;
  const header=note("共用小例 N = 10，M = 21，仅作示意，未满足大 N 条件。")+grid(10);
  if(id==="A.1"){
    const d=b-a,e=c-b;
    return control(...["a","b","c"].map(k=>select(k,k,nums(10))))+axes([a,b,c])+
      `b − a = ${d}，c − b = ${e}<p>a + c = ${a+c}，2b = ${2*b}</p><p>${d!==e?"两差不同":d===0?"零公差，平凡":d>0?"正向非平凡三项":"反向非平凡三项"}</p>`;
  }
  if(id==="A.3")return select("项数","terms",nums(10).slice(3))+bars(nums(terms).map(j=>j%2?.2:.8),nums(terms))+
    note("独立数列示意，奇数项 0.2，偶数项 0.8。普通极限不存在，上极限为 0.8。此交替数列不代表截断密度。");
  if(id==="B.1")return header+select("x","x",nums(10))+axes([x])+
    `${x} ↦ [${x}]₂₁，f(${x}) = F([${x}]) = ${F[x]}<p>${mark("f(22) = 0，F([22]) = F([1]) = "+F[1],i===5)}</p>
    A → B，入选代表元为 ${nums(10).filter(x=>F[x]).join("、")||"∅"}<p>I₁₀ → C，代表元为 1 至 10</p>α = ${sets[10].size}/10，β = ${sets[10].size}/21`;
  if(id==="B.2")return choice("M",[5,11])+`<p>独立例 N = 5，(1, 4, 2)</p>1 + 2 − 2 × 4 = −5 ≡ ${mod(-5,M)} (mod ${M})<p>${M===5?"出现假的模三项":"模数为 2N + 1，假三项被排除"}</p>`;
  if(["C.1","C.6","C.7"].includes(id)){
    const co=dft(vector),back=dft(co,true);
    const values=range(7).map(j=>j-3);
    const edit=control(select("x","index",range(5)),select("实部","re",values),select("虚部","im",values));
    const head=note("独立复函数，M = 5。三处共用坐标，数值取近似。")+edit;
    if(id==="C.1")return head+table(["x","u([x])","T(u) 坐标"],vector.map((v,j)=>[j,complex(v),mark(complex(v),j===state.index)]));
    if(id==="C.6")return head+select("k","freq",range(15).map(x=>x-7))+
      `<p>Û(${freq}) = Û(${mod(freq,5)}) ≈ ${complex(co[mod(freq,5)])}，均值 ≈ ${complex(co[0])}</p>`+
      table(["x","U([x])","反演值 ≈","误差"],vector.map((v,j)=>[j,complex(v),complex(back[j]),inspect(back[j],v)]));
    const left=sum(co.map(z=>distance(z)**2)),right=sum(vector.map(z=>distance(z)**2))/5;
    return head+`<p>频率平方和 ≈ ${fmt(left)}，空间平方和 / 5 ≈ ${fmt(right)}</p>绝对误差 ${Math.abs(left-right).toExponential(2)}`;
  }
  if(id==="C.2")return control(select("k","k",range(7)),select("t","t",[-2,-1,0,1,2]))+
    svg(circle(k/7,120,100,76)+circle(k*(1+7*t)/7,360,100,76),"两个代表元的单位相位")+
    `M = 7，x = 1 与 x′ = ${1+7*t}，相差 ${k*t} 圈，相位均约 ${complex(phase(k/7))}`;
  if(id==="C.4"){
    const points=[[0,0]];
    for(const j of range(n))points.push(plus(points.at(-1),phase(j*m/6)));
    const sc=85/Math.max(1,...points.flat().map(Math.abs));
    const xy=([x,y])=>[240+x*sc,106-y*sc];
    return control(select("m","m",range(7)),select("项数","n",nums(6)))+
      svg(range(n).map(j=>line(...xy(points[j]),...xy(points[j+1]),"accent",2)+dot(...xy(points[j+1]),4,"accent")).join("")+
      line(240,106,...xy(points.at(-1)),"amber",3)+dot(240,106,3,"ink"),"向量首尾相接及合向量")+
      `M = 6，依次取指数余数 ${range(n).map(j=>j*m%6).join("、")}<p>合向量 ≈ ${complex(points.at(-1))}，重复方向逐次计入。</p>`;
  }
  if(id==="D.1"){
    const pairs=counts(F),trips=pairs.filter(([,s])=>s>=1&&s<10);
    const xs=[y,(y+s)%21,(y+2*s)%21];
    return header+control(select("y","y",range(21)),select("s","s",range(21)))+
      `<p>${xs.join(" → ")}　${xs.map(x=>F[x]).join(" × ")} = ${+xs.every(x=>F[x])}</p>${s?"反向首项与公差 ("+xs[2]+", "+(21-s)+")":"平凡项"}
      <p>441 对逐一枚举，S(F) = ${sets[10].size} + 2 × ${trips.length} = ${pairs.length}</p>`+
      note("正向三项 "+(trips.map(([a,d])=>[a,a+d,a+2*d].join("·")).join("，")||"无"));
  }
  if(id==="D.2"){
    const triples=range(modulus**3).map(x=>[Math.floor(x/modulus**2),Math.floor(x/modulus)%modulus,x%modulus]);
    const first=triples.filter(([k,l,j])=>(k+l+j)%modulus===0);
    const lists=[triples,first,first.filter(([,l,j])=>(l+2*j)%modulus===0)];
    const which=i>=10?2:i===9?1:0;
    return select("独立筛选例 M","modulus",[3,5,7,9])+`<p>${lists.map((a,n)=>mark(a.length,n===which)).join(" → ")}</p>`+
      table(["筛选","(k, l, j) 前九组"],lists.map((a,n)=>[mark(["全部","首项和","再取公差和"][n],which===n),a.slice(0,9).map(t=>"("+t+")").join(" ")]));
  }
  if(id==="E"){
    const d=state.full?sample(10,new Set(nums(10))):small;
    const peak=v=>Math.max(...dft(v).slice(1).map(z=>distance(z)));
    return note("N = 10，M = 21。选满区间含非平凡三项，仅观察边界。")+choice("full",[1,0],["整个区间","共用选集"])+
      bars([peak(d.F),peak(d.H),peak(d.g)],["F","H","g"])+note("三者的最大非零频率系数模（近似）。"+(d.alpha===1?"F = H，g 恒为零。":""));
  }
  if(id==="F.1")return header+`<p>α = ${alpha}，β ≈ ${fmt(beta)}，Σg ≈ ${fmt(sum(g))}，ĝ(0) ≈ ${complex(small.G[0])}</p>`+
    table(["[x]","F","H","g"],range(21).map(x=>[x,F[x],H[x],mark(fmt(g[x]),i>0&&g[x]!==0)]));
  if(id==="F.2"){
    const d=nums(Math.floor((N-1)/2)),count=counts(range(2*N+1).map(x=>+(x>0&&x<=N))).length;
    return select("独立例 N","N",nums(15))+`<p>${N%2?"奇":"偶"}数长度，平凡项 ${N}，枚举总计 ${count}，向上取整 ⌈N²/2⌉ = ${Math.ceil(N*N/2)}</p>`+
      table(["正公差","正向","反向"],d.map(j=>[j,N-2*j,N-2*j]));
  }
  if(id==="G.5"){
    const perm=range(odd).map(j=>mod(-2*j,odd));
    return select("M","odd",[3,5,7,9,11])+`<p>${perm.join("，")}，不同像共 ${new Set(perm).size} 个</p>`+
      table(["j","−2j mod M"],perm.map((v,j)=>[j,v]));
  }
  if(id==="H.2")return note("独立四项例，+½、−½、+½、−½ 的和为 0，乘交替相位后四项均为 −½，和为 −2。")+
    choice("pair",[1,5],["q = 1","q = 5"])+svg(circle(-.21*pair,240,106,83,4),"每步旋转的四个相位")+
    `独立例 θ = 0.21，每步最短旋转 ${fmt(360*Math.abs(.21*pair-Math.round(.21*pair)))}°`;
  if(id==="H.3"){
    const {theta,Q}=state;
    const {bins,r,s,q,p,error}=drawers(theta,100,Q);
    return note("独立抽屉例。左闭右开，每列标左端点，格内为编号与小数部分。")+
      control(select("θ × 100","theta",range(101)),select("Q","Q",nums(9)))+
      `<div class="bins" style="--n:${Q}">${bins.map((b,h)=>`<div><small>${h}/${Q}</small>${b.map(j=>`<span class="${[r,s].includes(j)?"hit":""}">${j} · ${j*theta%100/100}</span>`).join("")}</div>`).join("")}</div>
      r = ${r}，s = ${s}，p = ${p}，q = ${q} <p>|qθ − p| = ${error}/100 &lt; 1/${Q}</p>`;
  }
}


function linked(id,i){
  const d=sample(20,sets[20]),{k,approximation:ap,Q,alpha}=d;
  const q=state.auto&&ap?ap.q:state.q,len=state.len;
  const {parts,rows,best,U,V,loss,triangle,pointBound,signed,absolute,positive,negative,tailSize,tailLoss}=partition(d,q,len);
  const which=Math.min(parts.length-1,state.part);
  const current=parts[which];
  const selectPart=select("段号","part",range(parts.length));
  const head=note("共享示意 N = 20，M = 41。小例不满足规模条件，理论界仅在假设下成立。数值约至五位小数。")+grid(20)+
    note("α = "+alpha+"，"+(counts(d.F).length>sets[20].size?"含非平凡三项。":"无非平凡三项。")+
      (ap?`最大非零频模 ≈ ${fmt(distance(d.G[k]))}，θ = ${k}/41，Q = ${Q}，抽屉给出 p = ${ap.p}，q = ${ap.q}。`:"g 恒为零，无大非零系数，未选相位。"));
  if(id==="H.4"){
    if(!ap)return head;
    const j=Math.min(state.j,Math.floor(19/ap.q));
    const end=phase(-j*ap.q*k/41);
    return head+select("步数 j","j",range(Math.floor(19/ap.q)+1))+
      svg(circle(-j*ap.q*k/41,240,106,83)+line(323,106,240+83*end[0],106-83*end[1],"amber",3),"以首相位为一的弦长")+
      `实际弦长 ≈ ${fmt(distance([1,0],end))}，上界 2πj/Q ≈ ${fmt(2*Math.PI*j/Q)}`;
  }
  const controls=head+(ap?choice("auto",[0,1],["手选公差","抽屉公差"]):"")+
    control(state.auto&&ap?"q = "+q:select("q","q",nums(8)),select("段长","len",nums(10)))+
    note((state.auto&&ap?"采用实际逼近公差。":"手选公差，仅演示分段。")+"手选段长，理论 ℓ(20) 为 0。");
  const grouped=`<div class="parts scroll">${rows.map((r,h)=>`<div>R${h+1}　${parts.map((p,n)=>p.r===h+1?
    `<span class="${p.tail?"tail":""} ${n===which?"chosen":""}">${p.xs.join("　")}</span>`:"").join("")}　${r.length} = ${Math.floor(r.length/len)} × ${len} + ${r.length%len}</div>`).join("")}</div>`;
  const summary=note(`${parts.length} 段，共 ${sum(parts.map(p=>p.n))} 点，不同点 ${new Set(parts.flatMap(p=>p.xs)).size} 个，虚线为短尾，共 ${tailSize} 点。`);
  const sums=`<p>U ≈ ${complex(U)}，V ≈ ${complex(V)}</p>`;
  const balance=`<p>Σh = ${signed}，Σ|h| = ${absolute}，T₊ = ${positive}，T₋ = ${negative}</p>`;
  const maximum=best?`<p>最大密度完整段 {${best.xs}}，局部密度 ${best.count}/${best.n}，平均偏差 ≈ ${fmt(best.mean)}。${best.numerator<=0?"无正偏差完整段。":""}</p>`:"<p>没有完整段，请缩短示例段长。</p>";
  switch(id){
    case "I.3":return controls+axes(rows[0],20)+table(["余数行","整数"],rows.map((r,h)=>[h+1===q?"R"+q+"（余 0）":"R"+(h+1),r.join("，")]))+summary;
    case "I.4":return controls+grouped+summary;
    case "I.5":return controls+summary+table(["段","首项","首相位 ≈","最大弦长 ≈"],parts.map(p=>[p.xs.join(","),p.a,k?complex(p.points[0].z):"—",k?fmt(Math.max(...p.points.map(v=>distance(v.z,p.points[0].z)))):"—"]));
    case "J.1":return controls+selectPart+axes(current.xs,20)+grouped+summary+sums;
    case "J.2":return controls+selectPart+`<p>首项 ${current.a}，原和 ≈ ${complex(current.u)}，替换和 ≈ ${complex(current.v)}，差的模 ≈ ${fmt(current.err)}</p>`+
      table(["x","g","z ≈","gz ≈","gzₐ ≈","误差 ≈"],current.points.map(v=>[v.x,fmt(v.g),v.z?complex(v.z):"—",complex(v.u),complex(v.v),fmt(v.err)]));
    case "J.3":return controls+sums+`<p>|U − V| ≈ ${fmt(loss)}，逐段误差之和 ≈ ${fmt(triangle)}，逐点误差之和 ≈ ${fmt(pointBound)}</p>`+
      table(["段号","原和 ≈","替换和 ≈","误差 ≈"],parts.map((p,j)=>[j,complex(p.u),complex(p.v),fmt(p.err)]));
    case "J.4":return controls+sums+balance+note("理论预算为信号下界的 1/8，保留至少 7/8。下图只表示理论比例。")+'<div class="gauge"><div style="width:87.5%"></div></div>';
    case "K.1":return controls+table(["段","长度","入选","密度 ≈","h","h/长度 ≈"],parts.map(p=>[p.xs.join(","),p.n,p.count,fmt(p.density),fmt(p.h),fmt(p.mean)]))+balance;
    case "K.2":return controls+balance+bars(parts.map(p=>p.h),range(parts.length),Math.max(1,...parts.map(p=>Math.abs(p.h))))+note("横轴为段号，正负为数量偏差的符号。");
    case "K.3":return controls+grouped+summary+balance+`短尾正贡献 ${tailLoss}，完整段正贡献 ${fmt(positive-tailLoss)}，正完整段 ${parts.filter(p=>!p.tail&&p.numerator>0).length} 条。`;
    case "K.4":return controls+maximum+table(["完整段","平均偏差 ≈"],parts.filter(p=>!p.tail).map(p=>[mark(p.xs.join(","),p===best),fmt(p.mean)]));
    case "L.1":
    case "L.2":{
      if(!best)return controls+maximum;
      const triples=[];
      for(let j=1;j<=len;j++)for(let t=1;j+2*t<=len;t++)triples.push([j,j+t,j+2*t]);
      const tri=triples[(state.map-1)%triples.length]||[];
      const show=id==="L.2";
      const mapped=tri.map(j=>best.xs[j-1]);
      const info=!tri.length?"段长不足三。":`${tri.join(" → ")} 映到 ${mapped.join(" → ")}，公差 ${mapped[1]-mapped[0]}。${mapped.every(x=>d.A.has(x))?"三点均入选，此小例含三项。":"仅演示位置映射，三点未全部入选。"}`;
      return controls+maximum+(show?(tri.length?select("候选三项","map",nums(triples.length)):"")+note(info):"")+
        axes(show?mapped:best.xs,20)+table(["j","φ(j)","j ∈ A′"],best.xs.map((x,j)=>[mark(j+1,show&&tri.includes(j+1)),mark(x,show&&tri.includes(j+1)),d.A.has(x)?"是":"否"]));
    }
  }
}
function iteration(id){
  const {eps}=state,t=rounds(eps),r=Math.min(state.round,t),b=(720*eps+r*eps**2)/7200;
  const head=note("独立参数演示，证明中固定的 ε 不随控件改变。")+select("10ε","eps",nums(10))+
    `<p>ε = ${eps}/10，c = ${eps**2}/7200，t = ${t}</p>`;
  if(id==="L.3")return head+`<label>轮数 <input aria-label="轮数" data-select="round" type="range" value="${r}" min="0" max="${t}"></label>
    <p>i = ${r}，理论下界 ${720*eps+r*eps**2}/7200 ${b>1?"&gt; 1，产生矛盾":"≤ 1"}</p><div class="gauge"><div style="width:${100*Math.min(b,1)}%"></div></div>`+note("条形至多画到 1。下界以完成相应轮数为条件，超出部分不代表实际密度。");
  const layer=Math.min(t,state.layer);
  const K0=threshold(eps);
  return head+`<p>K₀ = ${K0}，K₁ = ${threshold(eps,K0)}</p>`+
    select("反向层 j","layer",nums(t))+
    `<p>ℓ(K<sub>${layer}</sub>) ≥ K<sub>${layer-1}</sub></p><p>第 ${t-layer} 轮前至少 K<sub>${layer}</sub>，下一轮至少 K<sub>${layer-1}</sub>。</p>`+note("更高层保留精确递归符号，初始阈值取第 "+t+" 层。");
}
export function draw(el,id,step){
  const html=id==="L.3"||id==="L.4"?iteration(id):id==="H.4"||"IJKL".includes(id[0])?linked(id,step):series(id,step);
  const value=reading(id,step);
  el.innerHTML=(value?'<strong class="reading">'+value+'</strong>':"")+'<div class="graphic">'+html+'</div>';
}
export function change(target){
  const {sample:N,x,set,val,select:key}=target.dataset;
  if(x){
    const A=sets[N];
    if(A.has(+x))A.delete(+x);else A.add(+x);
  }else if(set)state[set]=+val;
  else if(key){
    state[key]=+target.value;
    if(key==="index")[state.re,state.im]=vector[state.index];
    if(key==="re"||key==="im")vector[state.index]=[state.re,state.im];
    if(key==="eps"){state.round=0;state.layer=1;}
  }else return false;
  if(N==="20"||set==="auto"||key==="q"||key==="len"){
    state.part=0;state.map=1;state.j=0;
  }
  return true;
}


// A live value beside the open example follows the mathematical operation.
// The symbolic proof never reads from the sample.
function reading(id,i){
  const {x,M,k,t,m,n,index,freq,y,s,N,odd,pair,theta,Q}=state;
  if(id==="A.3")return i<2?"奇、偶两支的极限分别为 0.2 与 0.8":"在这个数列里，0.4 以下的阈值会被所有偶数项超过。";
  if(id==="B.2")return i<4?"|−5| "+(M===5?"=":"<")+" "+M:"2 的模逆元为 "+(M+1)/2;
  if(id==="C.1")return i===1?"2u 在该点的值为 "+complex(vector[index].map(a=>2*a)):i===4?"五个复坐标，维数 5":"第 "+(index+1)+" 个坐标为 "+complex(vector[index]);
  if(id==="C.2")return [`角度 ${k}/7 圈`,`代表元增加 ${7*t}`,`多转 ${k*t} 个整圈`,"两侧模长均为 1",`取 y = s = [1]，乘积约为 ${complex(phase(2*k/7))}`][i];
  if(id==="C.4")return i<3?`公比 ≈ ${complex(phase(m/6))}，${m%6===0?"属于零类":"属于非零类"}`:`已累加 ${n} 项，全部六项之和为 ${m%6===0?6:0}`;
  if(id==="C.6"||id==="C.7"){
    const co=dft(vector);
    if(id==="C.7")return i<3?"未归一化平方和 ≈ "+fmt(sum(vector.map(z=>distance(z)**2))):"频率能量 ≈ "+fmt(sum(co.map(z=>distance(z)**2)));
    if(i===1)return "投影内积 ≈ "+complex(co[mod(freq,5)].map(v=>5*v));
    if(i===4)return "在选中点反演 ≈ "+complex(dft(co,true)[index]);
    return i===6?"零频均值 ≈ "+complex(co[0]):"标准频率 "+mod(freq,5)+" 的坐标 ≈ "+complex(co[mod(freq,5)]);
  }
  if(id==="G.5")return i<3?"相邻像之差模 M 为 "+(odd-2):"重排前后编号平方和均为 "+sum(range(odd).map(j=>j*j));
  if(id==="F.2")return i<3?"最大正公差 "+Math.floor((N-1)/2):"当前长度走"+(N%2?"奇数":"偶数")+"分支，计数 "+Math.ceil(N*N/2);
  if(["B.1","D.1","E","F.1"].includes(id)){
    const d=sample(10,id==="E"&&state.full?new Set(nums(10)):sets[10]);
    const {A,F,alpha,beta}=d;
    if(id==="B.1")return i<4?`${x} 与 ${x+21} 同余，只有前者在区间内`:i===6?`分子 ${A.size}，分母 10 和 21`:`F([${x}]) = ${F[x]}`;
    if(id==="D.1")return [`取 (${y}, ${s})`,`当前贡献 ${F[y]*F[(y+s)%21]*F[(y+2*s)%21]}`,`零公差贡献 ${A.size}`,`非零公差贡献 ${counts(F).length-A.size}`,`总计 ${counts(F).length}`,counts(F).length===A.size?"此选集仅有平凡项":"小例含非平凡项，不能用 D2"][i];
    if(id==="E")return i<3?["零频","全部能量","非零频能量"][i]+" ≈ "+fmt(i===2?beta-beta*beta:beta):"实测 S(F) = "+counts(F).length+"，平凡项 "+A.size;
    return [`入选 ${A.size} 点`,`仅在 C 上减 ${alpha}`,"区间外三个函数均为 0",`两部分数量偏差为 ±${fmt(A.size*(1-alpha))}`,"零频为 0"][i];
  }
  if(id==="H.2")return i<2?["原和 0","相位加权和 −2"][i]:`独立例 qθ = ${fmt(.21*pair)}，离最近整数 ${fmt(Math.abs(.21*pair-Math.round(.21*pair)))}`;
  if(id==="H.3"){
    const a=drawers(theta,100,Q);
    return i<3?`${Q+1} 个编号，${Q} 个抽屉`:i<6?`同箱编号 ${a.r} 与 ${a.s}，间距 ${a.error}/100`:`q = ${a.q}，p = ${a.p}`;
  }
  if(id==="L.3"||id==="L.4")return i<2?"初始下界 "+state.eps+"/10":"达到矛盾需要 "+rounds(state.eps)+" 轮的规模保证";
  if(!"HIJKL".includes(id[0])||id==="I.3")return "";
  const d=sample(20,sets[20]),ap=d.approximation;
  if(id==="H.4")return !ap?"":i<4?`Q = ${d.Q}，q = ${ap.q}，p = ${ap.p}`:`实角绝对值 ≈ ${fmt(2*Math.PI*state.j*ap.error/41)}`;
  const q=state.auto&&ap?ap.q:state.q;
  const r=partition(d,q,state.len);
  const p=r.parts[state.part]||r.parts[0];
  const best=r.best;
  switch(id){
    case "I.4":return [`共 ${r.rows.length} 行`,`完整段 ${r.parts.filter(a=>!a.tail).length} 条`,`短尾 ${r.tailSize} 点`,`共 ${r.parts.length} 段`,"不交覆盖 20 点"][i];
    case "I.5":return i<2?"各段首项 "+r.parts.map(a=>a.a).join("、"):`短尾点数 ${r.tailSize}，qℓ = ${q*state.len}`;
    case "J.1":return i===0?"整数点共 20 个":`重排为 ${r.parts.length} 组，保留 ${r.tailSize} 个短尾点`;
    case "J.2":return i<2?"本段首项 "+p.a:i===2?"逐点误差和 ≈ "+fmt(p.bound):"本段实际误差 ≈ "+fmt(p.err);
    case "J.3":return ["原和的模","差的模","逐段误差和","逐点误差和","总点数","总误差"][i]+" ≈ "+fmt([distance(r.U),r.loss,r.triangle,r.pointBound,20,r.loss][i]);
    case "J.4":return i<4?"替换和的模 ≈ "+fmt(distance(r.V)):i===4?"绝对偏差总量 "+r.absolute:"带符号总和 "+r.signed;
    case "K.1":return i<3?"各段入选数 "+r.parts.map(a=>a.count).join("、"):i===3?"全局密度 "+d.alpha:"绝对偏差总量 "+r.absolute;
    case "K.2":return i===2?"正负相抵 "+r.signed:i===3?"绝对偏差总量 "+r.absolute:"正总量 "+r.positive+"，负总量的绝对值 "+r.negative;
    case "K.3":return i<2?"短尾正贡献 "+r.tailLoss:"扣除短尾后 "+fmt(r.positive-r.tailLoss);
    case "K.4":return i<5?"正完整段总长 "+sum(r.parts.filter(a=>!a.tail&&a.h>0).map(a=>a.n)):best?"最大平均偏差 ≈ "+fmt(best.mean):"无完整段";
    case "L.1":return !best?"":i<4?`第一个编号映到 ${best.a}，公差 ${q}`:`新集合基数 ${best.count}，长度 ${best.n}`;
    case "L.2":return i<4?"映射的斜率 "+q:"正公差放大为原来的 "+q+" 倍";
  }
}
