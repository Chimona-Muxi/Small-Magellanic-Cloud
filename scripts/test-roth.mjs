// node scripts/test-roth.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createHash } from "node:crypto";
import { proof } from "../public/study/roth/proof-data.mjs";
import { reasons, titles, examples } from "../public/study/roth/lesson.mjs";
import { sections, units, bridges, original } from "../public/study/roth/units.mjs";
import { render } from "../public/study/roth/labs.mjs";
import { range,sum,mod,dft,distance,scale,mul,totalZ,drawers,counts,sample,partition,rounds,threshold,triples,challenges,sieve,budget } from "../public/study/roth/model.mjs";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const ctx={};
runInNewContext(read("../public/study/roth/katex/katex.min.js"),ctx);
const math=(tex,displayMode)=>ctx.katex.renderToString(tex,{displayMode,strict:"ignore",throwOnError:true,trust:false});
assert.equal(createHash("sha256").update(read("../public/study/roth/proof-data.mjs")).digest("hex"),"74d92dc3c8850b2efaf2a028b67544b32d0de029b4d99e81e25224f621d74283");
assert.equal(new Set(sections.map(s=>s.id)).size,49);
assert.equal(sections.length,49);
assert.equal(proof.M.length,2);
assert.equal(Object.keys(titles).length,12);
const states=Object.values(units).flatMap(u=>u.steps);
assert.deepEqual(Object.keys(units),["D.2","G.1"]);
for(const u of Object.values(units))assert.equal(u.steps.length,4);
const tags=new Set();
let formulas=0,inline=0,blocks=0;
for(const {id,text,name} of [...sections,...proof.M]){
  const body=(name+"\n"+text).replace(/\$\$([\s\S]+?)\$\$/g,(_,tex)=>{
    math(tex,true);formulas++;return "";
  });
  for(const [,tex] of body.matchAll(/\$([^$]+?)\$/g)){math(tex,false);inline++;}
  if(id[0]==="M")continue;
  for(const [,tag] of text.matchAll(/\\tag\{(\w+)\}/g)){assert(!tags.has(tag));tags.add(tag);}
  const displays=text.split(/\n\n+/).filter(t=>t.startsWith("$$"));
  blocks+=text.split(/\n\n+/).length;
  assert.deepEqual(displays.map(t=>t.slice(2,-2)),original[id]);
  if(displays.length)assert.equal(displays.length,reasons[id].split("|").length,id);
}
assert.equal(formulas,136);
assert.equal(tags.size,37);
const extras=Object.values(bridges).flat().filter(Array.isArray).flat();
for(const tex of [...extras,...states.flatMap(s=>s.latex)])for(const compact of [false,true]){
  const rows=tex.replaceAll("@@",compact?";;":"").split(";;");
  math(rows.length===1?rows[0]:"\\begin{gathered}"+rows.join("\\\\[4pt]")+"\\end{gathered}",true);
}
for(const name of [...Object.values(examples),"weights","curve"]){
  const html=render(name);
  assert(html&&html.trim(),name);assert.doesNotMatch(html,/undefined|NaN|Infinity/);
}
console.log({sections:sections.length,formulas,inline,blocks,tags:tags.size,additional:extras.length});
for(const [N,A] of Object.entries(challenges)){
  assert.equal(triples(+N,new Set(A)).length,0);
  const full=triples(+N,new Set(range(+N).map(x=>x+1)));
  assert.equal(full.length,Math.floor((N-1)**2/4));
  console.log("AP-free",N,A.length,"full T",full.length);
}
assert.deepEqual(budget(20),{min:50,bound:.02});
assert.deepEqual(sieve(7).map(grid=>sum(grid.flat())),[343,49,7]);
for(const input of [[8,21,10,8,3,1],[37,100,5,3,1,11]]){
  const [n,m,Q,q,p,error]=input,d=drawers(n,m,Q);
  assert.deepEqual([d.r,d.s,d.q,d.p,d.error],[0,q,q,p,error]);
}
const ten=sample(10,new Set([1,3,4,7,9]));
assert.equal(ten.alpha,.5);assert.equal(ten.beta,5/21);assert.equal(sum(ten.g),0);assert.equal(distance(ten.G[0]),0);
const data=sample(20,new Set([1,2,4,6,7,8,9,10,12,19])),demo=partition(data,3,3);
assert.deepEqual(demo.parts.filter(p=>p.tail).flatMap(p=>p.xs),[19,20]);
assert.deepEqual([demo.signed,demo.absolute,demo.positive,demo.negative,demo.tailLoss],[0,6,3,3,.5]);
console.log("N=20", {k:data.k,U:demo.U,V:demo.V,error:demo.loss,triangle:demo.triangle,tail:demo.tailSize});
const tolerance=1e-9;
let peak=0;
function near(a,b){
  const e=Math.abs(a-b);assert(e<tolerance,a+" vs "+b);peak=Math.max(e,peak);
}
function energy(v){return sum(v.map(z=>distance(z)**2));}
let cases=0,partitions=0,collisions=0,affine=0;
for(let N=1;N<=10;N++)for(let mask=0;mask<2**N;mask++){
  const A=new Set(range(N).filter(i=>mask&(1<<i)).map(i=>i+1));
  const d=sample(N,A),{M,F,H,g,G,k}=d;
  const C=dft(F),inverse=dft(C,true);
  const mixed=(a,b,c)=>scale(totalZ(range(M).map(j=>mul(mul(a[j],b[mod(-2*j,M)]),c[j]))),M*M);
  const S=counts(F).length;
  let T=0;
  for(const x of A)for(let r=1;x+2*r<=N;r++)if(A.has(x+r)&&A.has(x+2*r))T++;
  assert.equal(S,A.size+2*T);
  for(const [i,x] of inverse.entries())near(distance(x,[F[i],0]),0);
  near(energy(C),d.beta);near(energy(dft(H)),d.alpha*d.beta);
  near(energy(G),sum(g.map(x=>x*x))/M);
  near(distance(G[0]),0);
  assert.equal(k===null,A.size===0||A.size===N);
  if(k)near(distance(G[k]),Math.max(...G.slice(1).map(z=>distance(z))));
  near(distance(mixed(C,C,C),[S,0]),0);
  const B=dft(H);
  const parts=[mixed(G,C,C),mixed(B,G,C),mixed(B,B,G)];
  const factor=M*M*Math.max(...G.map(z=>distance(z)))*d.beta;
  parts.forEach((z,i)=>assert(distance(z)<=factor*[1,Math.sqrt(d.alpha),d.alpha][i]+tolerance));
  near(distance(totalZ(parts),[S-d.alpha**3*Math.ceil(N*N/2),0]),0);
  cases++;
}
for(let M=3;M<=101;M+=2)assert.equal(new Set(range(M).map(j=>mod(-2*j,M))).size,M);
for(let Q=1;Q<=21;Q++)for(let n=-100;n<=200;n++){
  const {r,s,p,q,error,bins}=drawers(n,100,Q);
  assert(q>0&&q<=Q&&r<s&&q===s-r&&Math.abs(q*n-p*100)===error&&error*Q<100);
  bins.forEach((b,j)=>b.forEach(l=>assert(j*100<=mod(l*n,100)*Q&&mod(l*n,100)*Q<(j+1)*100)));
  collisions++;
}
for(const A of [[],range(20).map(x=>x+1),[1,2,4,6,7,8,9,10,12,19],[1],[19,20],[3,9,15]]){
  const d=sample(20,new Set(A));
  for(let q=1;q<=20;q++)for(let len=1;len<=20;len++){
    const r=partition(d,q,len);
    assert.deepEqual(r.parts.flatMap(p=>p.xs).sort((a,b)=>a-b),range(20).map(x=>x+1));
    assert(r.tailSize<=q*(len-1));
    assert(r.loss<=r.triangle+tolerance&&r.triangle<=r.pointBound+tolerance);
    assert.equal(r.signed,0);near(r.positive,r.negative);near(r.absolute,2*r.positive);
    assert(r.tailLoss<=r.tailSize);
    near(r.positive-r.tailLoss,sum(r.parts.filter(p=>!p.tail&&p.h>0).map(p=>p.h)));
    if(d.k)near(distance(r.U,scale(d.G[d.k],41)),0);
    const full=r.parts.filter(p=>!p.tail);
    if(full.length)near(r.best.density,Math.max(...full.map(p=>p.xs.filter(x=>A.includes(x)).length/len)));
    else assert.equal(r.best,null);
    for(const p of r.parts){
      assert(p.n>0&&p.n<=len&&p.xs.every((x,j)=>x===p.a+j*q));
      near(p.mean,p.density-d.alpha);
      if(d.k)near(distance(p.v,scale(p.points[0].z,p.h)),0);
      for(let j=0;j<p.n;j++)for(let step=1;j+2*step<p.n;step++){
        const [a,b,c]=[j,j+step,j+2*step].map(h=>p.xs[h]);
        assert(a+c===2*b&&b-a===q*step&&b>a);affine++;
      }
    }
    partitions++;
  }
}
for(let e=1;e<=10;e++){
  const t=rounds(e);
  assert(720*e+(t-1)*e*e<=7200&&720*e+t*e*e>7200);
  near((e/10)**2/18/4,e*e/7200);
  let K=1n;
  for(let j=0;j<5;j++){
    const next=threshold(e,K);
    const root=(180000n*K+BigInt(e*e-1))/BigInt(e*e);
    assert(root**2n===next&&root*BigInt(e*e)/180000n>=K&&next>=threshold(e));K=next;
  }
}
const z=[[1,2],[0,-2],[4,5],[1,0],[-2,1]];
dft(dft(z),true).forEach((x,j)=>near(distance(x,z[j]),0));
near(energy(dft(z)),energy(z)/z.length);
console.log({cases,partitions,collisions,affine,tolerance,peak,permutations:50,thresholdChecks:50});
