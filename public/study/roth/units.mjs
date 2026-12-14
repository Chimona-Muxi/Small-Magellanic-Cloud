import { proof } from "./proof-data.mjs";
const raw=String.raw;
export const sections=Object.values(proof).flat().filter(s=>s.id[0]!=="M");
export const original=Object.fromEntries(sections.map(({id,text})=>[id,text.split("$$").filter((_,i)=>i%2)]));

// Shared identities for the article and its two optional demonstrations.
// ;; is a line break and @@ a narrow-screen break.
function product(mixed){
  const [u,v,w]=mixed?["u","v","w"]:["F","F","F"];
  const coeff=raw`\widehat ${u}(k)\widehat ${v}(l)\widehat ${w}(j)`;
  const lhs=mixed?"L(u,v,w)":"S(F)";
  const space=raw`\sum_{a,b=0}^{M-1}`,freq=raw`\sum_{k,l,j=0}^{M-1}`;
  const exponential=raw`e^{2\pi i[(k+l+j)a+(l+2j)b]/M}`;
  return [
    raw`${u}(y)${v}(y+s)${w}(y+2s);;=${freq}${coeff}@@\,e^{2\pi i[ka+l(a+b)+j(a+2b)]/M}`,
    raw`${lhs}=${space}${freq}${coeff};;{}\cdot ${exponential}`,
    raw`${lhs}=${freq}${coeff};;{}\cdot ${space}${exponential}`
  ];
}
const D=product(false),G=product(true);
const substitution=raw`(a,b,c)=(F(y),F(y+s),F(y+2s));;(u,v,w)=(H(y),H(y+s),H(y+2s))`;
const phaseTarget=raw`P\subseteq I_N,\quad q\ge1,\quad |P|=\ell(N),;;\frac{1}{|P|}\sum_{x\in P}g([x]_M)\ge\frac{\delta}4.`;
// Text and formula additions are placed immediately after the named source paragraph.
export const bridges={
  "A.1/3":["在区间 $I_N=\\{1,\\ldots,N\\}$ 里，能选出多少个数，同时避开所有正公差的三项？下面用 $T(A)$ 统计正公差三项组数，每组只计一次。"],
  "A.2/5":[raw`记 $r_3(N)$ 为 $I_N$ 中不含非平凡三项的子集的最大基数。有限集合只有有限多个子集，最大值一定存在。定理等价于`,
    [raw`\lim_{N\to\infty}\frac{r_3(N)}N=0.`],
    raw`事实上，对每个固定的 $\varepsilon>0$，定理正好要求充分大时 $r_3(N)<\varepsilon N$。反过来，这个严格不等式排除了密度至少 $\varepsilon$ 的反例。趋零的是比例，$r_3(N)$ 本身至少为一。`],
  "A.3/1":[raw`写 $d_N=|A_\infty\cap I_N|/N$。下密度是 $\liminf d_N$，上密度是 $\limsup d_N$。二者相等时，公共值就是自然密度。`],
  "A.4/1":[raw`**待证的中间目标**　找一条足够长的整数等差数列 $P$，使 $|A\cap P|/|P|\ge\alpha+c$，其中 $c>0$ 仅依赖 $\varepsilon$。沿它重新编号必须保留 AP-free，才有机会反复提高密度。`],
  "B.2/5":["这一步让群上的加法忠实记录整数三项。接下来的问题是怎样同时处理所有首项与公差。"],
  "C.1/3":[raw`现在用逐点取值描述一个函数。若换成能把平移化为乘法的基，计数中的三个平移就能一起计算。`],
  "C.5/2":[[raw`\sum_k c_k\varphi_k=0@@\ \Longrightarrow\ 0=\sum_k c_k\langle\varphi_k,\varphi_l\rangle=Mc_l.`],
    raw`逐一取 $l$ 可知所有坐标都为零。投影到这组基上求坐标时，要除以平方长度 $M$。`],
  "C.7/4":["反演把乘积写成频率和，平方和恒等式则控制这些系数的大小。先用第一件工具来数三项。"],
  "D.2/2":["三个编号各自独立。把乘积按分配律写全，得到",[D[0]]],
  "D.2/4":["先对首项和公差的标准代表元求和，再把三个频率移到外层。",[D[1]],[D[2]]],
  "D.2/12":[raw`如果只有零频，右侧就是 $M^2\beta^3$。反设却要求计数只有 $\alpha N$。哪些频率抵消了这部分差距？`],
  "E/0":["无非平凡三项 → 计数偏离零频预测 → 某个非零频率显著。关键是分辨这种结构究竟来自选集还是区间边界。"],
  "E/14":[raw`先预览下一节的参照 $H=\alpha1_C$ 与差 $g=F-H$。选满区间时，所有非零频率上的差都消失，即使 $F$ 仍有明显的频率峰。`],
  "F.1/8":[raw`在 $I_N$ 上均匀取一点，令 $X=1_A(x)$，则 $\mathbb EX=\alpha$。这里做的正是 $X-\mathbb EX$，再把差延拓为区间外的零。`],
  "F.3/7":["若能把每一份计数差都写成含有一个平衡函数的乘积，就可以检测偏差自身的频率。"],
  "G.1/2":[[substitution]],
  "G.2/2":[[raw`S(F)-S(H)=\sum_{y,s\in G}@@\bigl[g(y)F(y+s)F(y+2s);;{}+H(y)g(y+s)F(y+2s);;{}+H(y)H(y+s)g(y+2s)\bigr].`]],
  "G.3/1":["与 D.2 相同，先固定两个代表元，逐项相乘。",[G[0]],
    [raw`ka+l(a+b)+j(a+2b);;=(k+l+j)a+(l+2j)b.`],[G[1]],[G[2]]],
  "H.1/13":[raw`**还要证明什么？**　寻找一条正整数公差的长等差数列，使段内的普通平均偏差达到一个固定正值。这里的长度将在 I.1 确定。`,[phaseTarget]],
  "H.2/10":[raw`依赖顺序是 $(N,A)\to g\to k_0\to\theta$。另由 $N$ 选择逼近尺度 $Q$。给定 $\theta,Q$ 后才寻找整数 $p,q$。`],
  "I.2/5":[raw`**两种预算**　段内相位误差 $\le\delta/8$ → J.2 控制替换损失。短尾点数 $\le q\ell\le\delta N/100$ → K.3 保留足够多的正贡献。长度无界 → L.4 预留迭代规模。`],
  "I.3/4":["下面沿每一行切段。在 I.4 的同一幅图中，可以改变公差和段长，观察每个整数的归属。"],
  "J.3/2":[[raw`U-V=\sum_{P\in\mathcal P}\sum_{x\in P}@@g([x]_M)(z_x-z_{a_P}).`]],
  "J.4/9":["现在只剩实数的正负抵消。怎样确保正偏差落在足够长的段上？"],
  "K.4/8":[raw`回看 K.3 的完整段。证明保证的是某段的平均偏差至少为固定的 $\delta/4$。小例标出的最大值只报告实测偏差，不能替代这一保证。`],
  "K.5/7":["G5 检测到的频率相关，至此已经转化为普通整数长等差数列上的密度增量。"],
  "L.3/0":[raw`下文递推式的第零轮写作 $N_0=N_0^{\rm init}$，带参数的 $N_0(\varepsilon)$ 专指定理阈值。`],
  "L.3/8":[raw`密度每次至少增加同一个 $c$，区间长度却在缩短。必须在选取初始长度之前，先反向算清每一步所需的最小保障。`],
  "L.4/10":["**回到开场**　固定任意正比例，哪怕只有百分之一，只要区间足够长，就必有非平凡三项。上密度为正的无限集合由 A.3 得到相同结论。",
    "计数异常 → Fourier 检测结构 → 整数逼近利用结构 → 局部密度提高 → 有限次迭代产生矛盾。"]
};
const frame=(title,reason,...latex)=>({title,reason,latex});
export const units={
  "D.2":{id:"D.2",steps:[
    frame("独立展开","三个位置各取一个编号，先不施加任何同余约束。",D[0]),
    frame("整理与换序","分别收集两个代表元的系数。所有和均为有限和。",D[1],D[2]),
    frame("正交筛选","首项和要求第一个同余式，公差和要求第二个。每次非零贡献都是群阶。",raw`k+l+j\equiv0\pmod M;;l+2j\equiv0\pmod M`),
    frame("一个自由编号","首末频率相同，两个正交和贡献群阶的平方。两个相同系数作复数平方。",raw`k=j,\quad l\equiv-2j\pmod M;;S(F)=M^2\sum_{k=0}^{M-1}\widehat F(k)^2\widehat F(-2k)`)
  ]},
  "G.1":{id:"G.1",steps:[
    frame("比较乘积","把三个因子依次替换，保留每次的差。","abc-uvw"),
    frame("添两对零","括号中的两对正负项分别抵消。",raw`abc\underbrace{-ubc+ubc}_{0}\underbrace{-uvc+uvc}_{0}-uvw`),
    frame("相邻配对","每一项只含一个差值。",raw`\underline{(a-u)}bc+u\underline{(b-v)}c+uv\underline{(c-w)}`),
    frame("代入与求和","逐列取差得到平衡函数。对所有首项、公差求和，按三个位置分别记账。",substitution,
      raw`g=F-H,\qquad (a-u,b-v,c-w);;=(g(y),g(y+s),g(y+2s))`,
      raw`L(u,v,w):=\sum_{y,s\in G}@@u(y)v(y+s)w(y+2s);;S(F)-S(H)=L(g,F,F)@@+L(H,g,F)+L(H,H,g)`)
  ]}
};
