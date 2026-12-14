export const range=n=>Array.from({length:n},(_,i)=>i);
export const sum=a=>a.reduce((s,x)=>s+x,0);
export const mod=(a,m)=>((a%m)+m)%m;
export const phase=t=>[Math.cos(2*Math.PI*t),Math.sin(2*Math.PI*t)];
export const mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
export const scale=([a,b],s)=>[a*s,b*s];
export const plus=([a,b],[c,d])=>[a+c,b+d];
export const totalZ=a=>a.reduce(plus,[0,0]);
export const distance=([a,b],[c,d]=[0,0])=>Math.hypot(a-c,b-d);
export function dft(values,inverse=false){
  const M=values.length;
  return range(M).map(k=>scale(totalZ(values.map((v,x)=>
    mul(Array.isArray(v)?v:[v,0],phase((inverse?1:-1)*k*x/M)))),inverse?1:1/M));
}
export function drawers(num,den,Q){
  const bins=range(Q).map(()=>[]);
  range(Q+1).forEach(i=>bins[Math.floor(mod(i*num,den)*Q/den)].push(i));
  const [r,s]=bins.find(bin=>bin.length>1);
  const q=s-r,p=Math.floor(s*num/den)-Math.floor(r*num/den);
  return {bins,r,s,q,p,error:Math.abs(q*num-p*den)};
}
export function counts(F){
  const pairs=[],M=F.length;
  for(let y=0;y<M;y++)for(let s=0;s<M;s++){
    if(F[y]*F[(y+s)%M]*F[(y+2*s)%M])pairs.push([y,s]);
  }
  return pairs;
}
export function sample(N,A){
  const M=2*N+1,alpha=A.size/N,beta=A.size/M;
  const F=range(M).map(x=>+A.has(x)),H=F.map((_,x)=>x>0&&x<=N?alpha:0);
  const g=F.map((f,i)=>f-H[i]);
  const G=dft(g);
  let k=null;
  if(A.size>0&&A.size<N){
    k=1;
    for(let i=2;i<M;i++)if(distance(G[i])>distance(G[k])+1e-12)k=i;
  }
  const Q=Math.floor(Math.sqrt(N));
  const approximation=k===null?null:drawers(k,M,Q);
  return {N,M,A,alpha,beta,F,H,g,G,k,Q,approximation};
}
export function partition(data,q,len){
  const {N,M,k,A,g}=data;
  const rows=range(q).map(()=>[]);
  for(let x=1;x<=N;x++)rows[(x-1)%q].push(x);
  // In the degenerate case all weights are zero and there is no selected phase.
  const parts=[];
  for(const [r,row] of rows.entries())for(let j=0;j<row.length;j+=len){
    const xs=row.slice(j,j+len),a=xs[0],n=xs.length;
    const za=k===null?null:phase(-k*a/M);
    const points=xs.map(x=>{
      const z=k===null?null:phase(-k*x/M);
      const u=z?scale(z,g[x]):[0,0],v=za?scale(za,g[x]):[0,0];
      return {x,z,g:g[x],u,v,err:distance(u,v)};
    });
    const u=totalZ(points.map(p=>p.u)),v=totalZ(points.map(p=>p.v));
    const count=xs.filter(x=>A.has(x)).length;
    const numerator=count*N-A.size*n;
    parts.push({r:r+1,a,xs,n,tail:n<len,points,count,numerator,h:numerator/N,
      density:count/n,mean:numerator/(N*n),u,v,err:distance(u,v),bound:sum(points.map(p=>p.err))});
  }
  const U=totalZ(parts.map(p=>p.u)),V=totalZ(parts.map(p=>p.v));
  const total=fn=>sum(parts.map(fn));
  const best=parts.filter(p=>!p.tail).reduce((a,p)=>!a||p.count>a.count?p:a,null);
  return {rows,parts,U,V,best,loss:distance(U,V),triangle:total(p=>p.err),pointBound:total(p=>p.bound),
    signed:total(p=>p.numerator)/N,absolute:total(p=>Math.abs(p.numerator))/N,
    positive:total(p=>Math.max(0,p.numerator))/N,negative:total(p=>Math.max(0,-p.numerator))/N,
    tailSize:total(p=>p.tail?p.n:0),tailLoss:total(p=>p.tail?Math.max(0,p.numerator):0)/N};
}
// Exact integer arithmetic for the slider with ε = e/10.
export function rounds(e){return Math.floor(720*(10-e)/(e*e))+1;}
export function threshold(e,previous=1n){
  const denominator=BigInt(e*e);
  const root=(180000n*previous+denominator-1n)/denominator;
  return root*root;
}

// Ordinary integer triples, counted once with a positive difference.
export function triples(N,A){
  const out=[];
  for(let a=1;a<=N;a++)for(let d=1;a+2*d<=N;d++)
    if(A.has(a)&&A.has(a+d)&&A.has(a+2*d))out.push([a,a+d,a+2*d]);
  return out;
}
export const challenges={5:[1,2,4,5],10:[1,2,4,5,10],20:[1,3,6,7,10,12,15,16],30:[2,3,5,6,13,14,17,19,27,30]};
export function sieve(M){
  const grids=range(3).map(()=>range(M).map(()=>range(M).fill(0)));
  for(let k=0;k<M;k++)for(let l=0;l<M;l++)for(let j=0;j<M;j++){
    grids[0][k][l]++;
    if((k+l+j)%M)continue;
    grids[1][k][l]++;
    if((l+2*j)%M===0)grids[2][k][l]++;
  }
  return grids;
}
export function budget(percent){
  return {bound:percent**2/20000,min:Math.ceil(20000/percent**2)};
}
