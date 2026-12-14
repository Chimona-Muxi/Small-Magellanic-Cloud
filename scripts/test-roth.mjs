// Run with node scripts/test-roth.mjs. No package installation required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { proof } from "../public/study/roth/proof-data.mjs";
import { reasons, titles, examples } from "../public/study/roth/lesson.mjs";
import { draw, resetLab } from "../public/study/roth/labs.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const ctx = {};
runInNewContext(read("../public/study/roth/katex/katex.min.js"), ctx);
const math = (tex, displayMode) => ctx.katex.renderToString(tex, {displayMode, strict:"ignore"});
const sections = Object.values(proof).slice(0,12).flat();
assert.equal(sections.length,49);
assert.equal(proof.M.length,2);
let formulas=0, inline=0;
for(const {id,text,name} of [...sections,...proof.M]) {
  const body = (name+"\n"+text).replace(/\$\$([\s\S]+?)\$\$/g,(_,tex)=>{
    math(tex,true);formulas++;return "";
  });
  for(const [,tex] of body.matchAll(/\$([^$]+?)\$/g)){math(tex,false);inline++;}
  const n=text.split("$$").length;
  if(n>1)assert.equal((n-1)/2,reasons[id].split("|").length,id);
}
assert.equal(formulas,136);
assert.equal(Object.keys(titles).length,12);
for(const id of Object.keys(examples))assert.ok(sections.some(section=>(section.id==="E"?"E.1":section.id)===id));
console.log({sections:sections.length,formulas,inline});
const lab={querySelector:()=>null};
const select=(key,value)=>lab.onchange({target:{dataset:{select:key},value}});
draw(lab,"H");
for(let Q=2;Q<=7;Q++){
  select("Q",Q);
  for(let n=0;n<=100;n++){
    select("theta",n);
    const [,r,s,q,p]=lab.innerHTML.match(/r = (\d+)，s = (\d+).*q = (\d+)，p = (\d+)/).map(Number);
    assert.ok(r<s&&q===s-r&&q<=Q&&Math.abs(q*n-p*100)*Q<100);
    assert.equal(p,Math.floor(s*n/100)-Math.floor(r*n/100));
  }
}
draw(lab,"I");
for(let q=2;q<=5;q++)for(let l=2;l<=5;l++){
  select("q",q);select("len",l);
  const chunks=[...lab.innerHTML.matchAll(/<span class="(tail|)">(.*?)<\/span>/g)].map(([,tail,body])=>{
    const a=body.split("　").map(Number);
    assert.equal(!!tail,a.length<l);
    assert.ok(a.length<=l&&a.every((x,i)=>x===a[0]+i*q));
    return a;
  });
  assert.deepEqual(chunks.flat().sort((a,b)=>a-b),Array.from({length:20},(_,i)=>i+1));
}
draw(lab,"L");
for(let e=3;e<=10;e++){
  select("eps",e);
  const t=Number(lab.innerHTML.match(/max="(\d+)"/)[1]);
  assert.ok(720*e+(t-1)*e*e<=7200&&720*e+t*e*e>7200);
}
resetLab();
draw(lab,"B");
let count=0;
for(let mask=0;mask<1024;mask++){
  for(let i=0;i<10;i++){
    const hit=lab.innerHTML.includes('data-x="'+(i+1)+'" aria-pressed="true"');
    if(hit!==!!(mask&(1<<i))) lab.onclick({target:{dataset:{x:String(i+1)},matches:()=>true}});
  }
  const A=Array.from({length:10},(_,i)=>i+1).filter(x=>mask&(1<<(x-1)));
  const T=Number(lab.innerHTML.match(/三项共 (\d+) 组/)[1]);
  const M=21;
  let S=0;
  for(const a of A)for(const b of A)if(A.includes((2*b-a+M)%M))S++;
  assert.equal(S,A.length+2*T);
  const coeff=k=>["cos","sin"].map(fn=>A.reduce((sum,x)=>sum+Math[fn](-2*Math.PI*k*x/M),0)/M);
  let energy=0, cubic=0;
  for(let k=0;k<M;k++){
    const [u,v]=coeff(k),[w,z]=coeff(-2*k);
    energy+=u*u+v*v;
    cubic+=(u*u-v*v)*w-2*u*v*z;
  }
  assert.ok(Math.abs(energy-A.length/M)<1e-10);
  assert.ok(Math.abs(cubic*M*M-S)<1e-9);
  count++;
}
console.log("Passed", count,"subsets, 606 rational inputs, 16 partitions, 8 iteration bounds.");
