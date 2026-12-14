import { proof } from "./proof-data.mjs";
export const types = {
  "A.1": "V",
  "A.2": "S",
  "A.3": "S+V",
  "A.4": "R",
  "A.5": "R",
  "B.1": "S+V",
  "B.2": "S+V",
  "C.1": "S+V",
  "C.2": "S+V",
  "C.3": "R",
  "C.4": "S+V",
  "C.5": "S",
  "C.6": "S+V",
  "C.7": "S",
  "D.1": "S+V",
  "D.2": "S+V",
  "E": "S+V",
  "F.1": "S+V",
  "F.2": "S+V",
  "F.3": "S",
  "G.1": "S",
  "G.2": "S",
  "G.3": "S",
  "G.4": "S",
  "G.5": "S+V",
  "G.6": "S",
  "G.7": "S",
  "H.1": "S",
  "H.2": "S+V",
  "H.3": "S+V",
  "H.4": "S+V",
  "I.1": "S",
  "I.2": "S",
  "I.3": "V",
  "I.4": "S+V",
  "I.5": "S+V",
  "J.1": "S",
  "J.2": "S+V",
  "J.3": "S+V",
  "J.4": "S",
  "K.1": "S+V",
  "K.2": "S+V",
  "K.3": "S+V",
  "K.4": "S+V",
  "K.5": "R",
  "L.1": "S+V",
  "L.2": "S+V",
  "L.3": "S+V",
  "L.4": "S+V"
};

export const sections = Object.values(proof).flat().filter(s=>s.id[0]!=="M");
export const original = Object.fromEntries(sections.map(({id,text})=>
  [id,text.split("$$").filter((_,i)=>i%2)]));
export const units = {};
const raw=String.raw;
// Each line specifies an original display index (or + for new material),
// a relation, a short title and the local reason. Omitted TeX reuses the source.
function unit(id,given,goal,use,lines) {
  const parent=id.replace(/[abc]$/,"");
  const next=({"G.6a":"G.6b","G.6b":"G.6c"})[id]||sections[sections.findIndex(s=>s.id===parent)+1]?.id;
  const refs=given.split(" ");
  const steps=lines.trim().split("\n").map((line,i)=>{
    const [meta,tex]=line.trim().split(" :: ");
    const [source,relation,title,...why]=meta.split(" ");
    const key=id+"."+String(i+1).padStart(2,"0");
    const index=source==="+"?null:Number(source);
    const latex=tex||original[parent][index];
    if(!latex||!why.length)throw Error(key+" "+line);
    return {id:key,title,reason:why.join(" "),relation,latex,index,refs,
      sourceBlocks:[index===null?"new/"+key:parent+"/"+index],added:!!tex};
  });
  units[id]={id,parent,steps,refs,goal,use,next};
}
unit("G.1","F1 F4","让乘积差的每一项恰好含一个 $g$","在三个不同位置分别提取最大系数。",raw`
0 起点 比较两项 让左边的三个因子依次换成右边的因子。 :: abc-uvw
0 恒等 添两对零 同一括号内正负抵消，两个乘积之差不变。 :: abc\underbrace{-ubc+ubc}_{0}\underbrace{-uvc+uvc}_{0}-uvw
0 恒等 提取公因式 相邻两项配对，差值依次出现在第一、第二、第三位。 :: \underline{(a-u)}bc+u\underline{(b-v)}c+uv\underline{(c-w)}
1 代入 固定首项与公差 令 $y,s\in G$，上下两行逐列相减。 :: (a,b,c)=(F(y),F(y+s),F(y+2s));;(u,v,w)=(H(y),H(y+s),H(y+2s))
1 恒等 第一处差 由平衡函数的定义，第一项保留后两个真实因子。 :: (a-u)bc=\underline{g(y)}F(y+s)F(y+2s)
1 恒等 第二处差 第一位已换成背景，第二位取差。 :: u(b-v)c=H(y)\underline{g(y+s)}F(y+2s)
1 恒等 第三处差 前两位都已换成背景，最后一位取差。 :: uv(c-w)=H(y)H(y+s)\underline{g(y+2s)}
1 恒等 逐点合并 每一行仅有一个平衡函数，其余是示性函数或背景。
+ 定义 双重求和 规定三个位置分别取首项、中项、末项，计数不除以群的大小。 :: L(u,v,w):=\sum_{y,s\in G}u(y)v(y+s)w(y+2s)
+ 恒等 逐项求和 对每对 $y,s$ 的等式求和，用线性拆成三项。 :: S(F)-S(H);;=L(g,F,F)+L(H,g,F)+L(H,H,g)
`);


unit("A.2","A.1","按依赖顺序陈述有限版","先验证它足以推出无限版。",raw`
1 起点 固定下界 整个证明中下界保持不变。 :: \underline{\forall\,\varepsilon\in(0,1]}
1 目标 统一阈值 只允许依赖这个下界，具体构造留到 L.4。 :: \forall\,\varepsilon\in(0,1]\quad\underline{\exists\,N_0(\varepsilon)\in\mathbb N^+}
1 条件 任取长度 达到阈值后的每个长度都要成立。 :: \underline{\forall\,N\ge N_0(\varepsilon)}\quad I_N=\{1,\ldots,N\}
1 条件 任取子集 阈值不能依赖尚未选出的集合。 :: \forall\,N\ge N_0(\varepsilon)\quad\underline{\forall\,A\subseteq I_N}
0 定义 检查密度 每次选择决定实际密度，只讨论达到下界的情形。 :: \alpha:=|A|/N,\qquad\underline{\alpha\ge\varepsilon}
1 目标 非平凡三项 要找的是正公差的三个数，反向排列给出同一组数。 :: \alpha\ge\varepsilon\Longrightarrow\exists\,a,d\in\mathbb N^+;;\{a,a+d,a+2d\}\subseteq A
`);
unit("A.3","A.2","假定有限版成立，推出无限版","回到有限问题，用反证建立阈值。",raw`
0 定义 截断密度 令 $A_\infty\subseteq\mathbb N^+$，考察越来越长的截断。 :: d_N=|A_\infty\cap I_N|/N
0 定义 上极限 看各个尾部的上确界的极限，无需整个序列收敛。
+ 假设 取正下界 记正的上密度为 $d^*$，留下一半余量。 :: d^*=\overline d(A_\infty)>0,\quad\varepsilon=d^*/2
+ 推出 任意远处 若某个尾部全低于下界，则上极限至多为它，矛盾。 :: \forall\,R\in\mathbb N^+\quad\exists\,N\ge R:\ d_N\ge\varepsilon
+ 条件 使用有限版 此处以有限版为前提，取它给出的阈值作为起点。 :: R=N_0(\varepsilon),\quad A=A_\infty\cap I_N,\quad |A|\ge\varepsilon N
+ 推出 包含关系 截断里找到的非平凡三项也在无限集合内。 :: \{a,a+d,a+2d\}\subseteq A\subseteq A_\infty,\quad d>0
`);
unit("B.1","A.4","在群中忠实记录整数集合","还需排除绕回产生的假三项。",raw`
0 定义 选整数 保留整数上的示性函数，区间外取零。 :: x\in I_N,\qquad f=1_A:\mathbb Z\to\{0,1\}
0 定义 取同余类 取奇数模数，整数代表元映到群元素。 :: M=2N+1,\quad G=\mathbb Z/M\mathbb Z,\quad x\mapsto[x]_M
1 定义 两个像 集合的像包含在区间的像中。
+ 推出 验证单射 同像时差是模数的倍数，绝对值又小于模数。 :: [x]_M=[x']_M\Rightarrow M\mid x-x';;|x-x'|\le N-1<M\Rightarrow x=x'
2 定义 群函数 只在集合的像上取一。
2 恒等 限定代表元 单射给出区间内的对应，区间外不能直接照搬。 :: x\in I_N\Rightarrow f(x)=F([x]_M);;F([x+M]_M)=F([x]_M)
3 定义 两种密度 分子相等，分母分别是区间长度和群阶。
`);
unit("B.2","B.1","恢复整数等式并保证互异","可以在群上安全计数。",raw`
+ 推出 正向 先取 $a,b,c\in I_N$，对整数等式取模。 :: a+c=2b\Rightarrow [a]_M+[c]_M=2[b]_M
+ 等价 反向起点 群等式只给出整除性。 :: [a]_M+[c]_M=2[b]_M\iff M\mid(a+c-2b)
0 不等式 两端估计 分别令正项取最小、负项取最大，再反过来。
+ 推出 排除绕回 范围内唯一的模数倍数是零。 :: |a+c-2b|<M\Rightarrow a+c-2b=0
+ 推出 消去二 奇数模数下二有逆元，负二也可逆。 :: M=2N+1\Rightarrow\gcd(2,M)=1
+ 推出 三项互异 相邻相等将迫使公差为零，首末相等则两倍公差为零。 :: s\ne0\Rightarrow 2s\ne0\Rightarrow |\{y,y+s,y+2s\}|=3
`);
unit("C.1","B.1","确定群上函数空间的维数","构造同样多的正交向量。",raw`
0 定义 依次取值 每个标准代表元给出一个坐标。 :: \mathcal V=\{u:G\to\mathbb C\};;T(u)=(u([x]_M))_{0\le x<M}
+ 恒等 线性 每个坐标都按相同方式作线性组合。 :: T(au+bv)=aT(u)+bT(v),\quad a,b\in\mathbb C
+ 推出 单射 所有坐标相等就确定了同一个函数。 :: T(u)=T(v)\Rightarrow\forall y\in G,\ u(y)=v(y)
+ 推出 满射 反过来将任意向量的坐标逐一赋给群元素。 :: w\in\mathbb C^M,\quad u([x]_M)=w_x\ (0\le x<M)@@\Rightarrow T(u)=w
+ 推出 维数 线性双射保持维数。 :: \mathcal V\simeq\mathbb C^M,\quad\dim\mathcal V=M
`);
unit("C.2","C.1","构造模长为一的群函数","用几何级数检验正交性。",raw`
0 定义 整数频率 暂用整数代表元写出复指数。
+ 等价 更换代表元 同一个群元素的两个代表元相差整倍模数。 :: [x']_M=[x]_M\iff x'=x+tM,\ t\in\mathbb Z
1 恒等 整圈旋转 频率与平移倍数均为整数，所以额外因子等于一。
+ 恒等 模长 指数纯虚，共轭把频率改成相反数。 :: |\varphi_k(y)|=1,\quad\overline{\varphi_k(y)}=\varphi_{-k}(y)
2 恒等 和变乘积 取 $y=[a]_M,s=[b]_M$，利用指数加法公式。
`);
unit("C.4","C.2","筛出模数的整倍频率","将这个筛选用于两个基函数的内积。",raw`
+ 定义 公比 整数频率保证绕整圈。 :: r=e^{2\pi im/M},\quad r^M=e^{2\pi im}=1
1 分支 零类 此时每个加数都是一。 :: m\equiv0\pmod M\Rightarrow r=1,\quad\sum_{x=0}^{M-1}r^x=M
0 分支 非零类 这时才能除以一减公比。 :: m\not\equiv0\pmod M\Rightarrow r\ne1;;(1-r)\sum_{x=0}^{M-1}r^x=1-r^M
0 恒等 几何和 分子为零，分母非零。
1 推出 筛选规则 合并两个互斥分支。
`);
unit("C.5","C1 C.3 C.1","从正交性得到一组基","投影时须除以平方长度。",raw`
0 定义 代入内积 取 $0\le k,l<M$，共轭作用在第二个变量。 :: \langle\varphi_k,\varphi_l\rangle=\sum_{x=0}^{M-1}\varphi_k([x]_M)\overline{\varphi_l([x]_M)}
0 恒等 共轭变号 逐项写出两个复指数。 :: \langle\varphi_k,\varphi_l\rangle=\sum_{x=0}^{M-1}e^{2\pi ikx/M}e^{-2\pi ilx/M}
0 恒等 合并指数 同一个自变量的系数相减。 :: \langle\varphi_k,\varphi_l\rangle=\sum_{x=0}^{M-1}e^{2\pi i(k-l)x/M}
0 推出 筛选 标准编号同余就是相等，由 C1 得正交性。 :: \langle\varphi_k,\varphi_l\rangle=M1_{\{k=l\}}
+ 推出 线性无关 零组合与任意一个基向量取内积，只剩对应系数。 :: \sum_k c_k\varphi_k=0@@\Rightarrow 0=Mc_l\Rightarrow c_l=0
+ 推出 正交基 非零正交向量的个数等于空间维数，平方范数为群阶。 :: \#\{\varphi_0,\ldots,\varphi_{M-1}\}=M=\dim\mathcal V,@@\quad\|\varphi_l\|^2=M
`);
unit("C.6","C.5 C.3","求出展开系数并反演","用系数度量能量。",raw`
+ 起点 按基展开 正交基给出唯一的坐标。 :: U=\sum_{k=0}^{M-1}c_k\varphi_k
0 恒等 取内积 线性展开后只有第 $l$ 项保留。
+ 恒等 解出坐标 将内积除以基向量的平方范数。 :: c_l=\langle U,\varphi_l\rangle/M
1 定义 变换 展开共轭，保留负号和归一化因子。
2 恒等 反演 将坐标代回展开式，正指数不再乘归一化因子。
+ 恒等 编号延拓 负频率也按模数取标准代表元，整数圈不改变指数。 :: \widehat U(k+tM)=\widehat U(k),\qquad t\in\mathbb Z
+ 恒等 零频率 指数恒为一，系数等于函数平均值。 :: \widehat U(0)=\frac1M\sum_{y\in G}U(y)
`);
unit("C.7","C3 C.5","把空间平方和换成频率能量","稍后控制混合计数中的两个因子。",raw`
0 定义 平方和 从未归一化内积出发。 :: \sum_y|U(y)|^2=\langle U,U\rangle
0 恒等 两次反演 内积的两个位置各用一个独立编号。 :: \langle U,U\rangle=\left\langle\sum_k\widehat U(k)\varphi_k,\sum_l\widehat U(l)\varphi_l\right\rangle
0 恒等 展开双和 第二个位置共轭线性。 :: \langle U,U\rangle=\sum_{k,l}\widehat U(k)\overline{\widehat U(l)}\langle\varphi_k,\varphi_l\rangle
0 恒等 只留对角 正交性消去不同编号的交叉项，每项带出群阶。 :: \sum_y|U(y)|^2=M\sum_k|\widehat U(k)|^2
1 推出 归一化 两侧除以群阶，得到 Parseval 恒等式。
`);


unit("D.1","B.2","把有序群计数还原到整数","用反演计算同一个计数。",raw`
0 定义 枚举有序对 每对首项与公差都参加求和，不作归一化。
+ 等价 示性乘积 三个位置都落在像集时恰好贡献一。 :: F(y)F(y+s)F(y+2s)=1@@\iff y,y+s,y+2s\in B
+ 恒等 平凡项 示性函数的三次方仍是自身。 :: s=0:\quad\sum_y F(y)^3=|B|=|A|
+ 推出 反向配对 由 B.2 排除假三项，记正公差三项组数为 $T(A)$。 :: s\ne0:\quad(y,s)\longleftrightarrow(y+2s,-s)
1 恒等 合并 每组非平凡三项有正反两种方向。
2 推出 代入反设 在无非平凡三项的假设下只剩平凡贡献。
`);
function filterProof(mixed){
  const [u,v,w]=mixed?["u","v","w"]:["F","F","F"];
  const count=mixed?"L(u,v,w)":"S(F)";
  const product=raw`${u}(y)${v}(y+s)${w}(y+2s)`;
  const coeff=raw`\widehat ${u}(k)\widehat ${v}(l)\widehat ${w}(j)`;
  const freq=raw`\sum_{k,l,j=0}^{M-1}`;
  const space=raw`\sum_{a,b=0}^{M-1}`;
  const exp=raw`e^{2\pi i[ka+l(a+b)+j(a+2b)]/M}`;
  const comb=raw`e^{2\pi i[(k+l+j)a+(l+2j)b]/M}`;
  unit(mixed?"G.3":"D.2",mixed?"G1 D.2 C1":"C3 D.1 C1",mixed?"沿用两次筛选，保留三个函数的位置":"将三重频率和缩为单和",
    mixed?"接下来分别控制最大系数和能量。":"复数平方来自两个相同因子，没有取共轭。",raw`
+ 定义 固定代表元 对首项和公差分别选标准代表元，所有频率也取标准编号。 :: y=[a]_M,\ s=[b]_M,\quad 0\le a,b<M
0 恒等 首项 用第一个编号作反演。 :: ${u}(y)=\sum_{k=0}^{M-1}\widehat ${u}(k)e^{2\pi ika/M}
0 恒等 中项 平移一次，第二个编号独立。 :: ${v}(y+s)=\sum_{l=0}^{M-1}\widehat ${v}(l)e^{2\pi il(a+b)/M}
0 恒等 末项 平移两次，第三个编号也独立。 :: ${w}(y+2s)=\sum_{j=0}^{M-1}\widehat ${w}(j)e^{2\pi ij(a+2b)/M}
0 恒等 分配相乘 每个三元编号都出现一次，指数直接相加。 :: ${product};;=${freq}${coeff}@@\,${exp}
+ 恒等 加外层和 对所有首项与公差求和，频率仍在内层。 :: ${count}=${space}${freq}${coeff};;{}\cdot ${exp}
+ 恒等 合并同类项 分别收集两个代表元的系数。 :: ka+l(a+b)+j(a+2b);;=(k+l+j)a+(l+2j)b
+ 恒等 有限换序 把三个频率移到外层，两个代表元移到内层。 :: ${count}=${freq}${coeff};;{}\cdot ${space}${comb}
${mixed?1:2} 恒等 分离变量 指数拆成两因子，两个有限和可以独立计算。
+ 推出 第一次筛选 对首项使用 C1，不满足第一个同余式时贡献为零。 :: \sum_{a=0}^{M-1}e^{2\pi i(k+l+j)a/M}@@=M1_{\{k+l+j\equiv0\bmod M\}}
+ 推出 第二次筛选 对公差再用 C1，留下的每项获得两个群阶因子。 :: k+l+j\equiv0\pmod M;;\sum_{b=0}^{M-1}e^{2\pi i(l+2j)b/M}@@=M1_{\{l+2j\equiv0\bmod M\}}
+ 等价 联立求解 先解第二式再代回第一式，标准编号下首末相等。 :: l\equiv-2j,\quad k\equiv-l-j\equiv j\pmod M;;0\le k,j<M\Rightarrow k=j
${mixed?2:4} 推出 单一自由编号 负频率周期延拓，两个筛选因子相乘。${mixed?"中间位置仍属于第二个函数。":"把自由编号改记为 $k$，两份相同系数作复数平方。"}
`);
}
filterProof(false);
filterProof(true);
unit("E","D2 D3 C4","探索支线 · 直接估计非零频率","区间边界本身也有频谱，主线改为减去背景。",raw`
0 恒等 零频 群上示性函数的平均值是群密度。
1 恒等 总能量 示性函数的模平方等于自身，使用 C4。
2 恒等 扣除零频 从总能量中扣去平均值的平方。
3 恒等 分离计数零项 反设给出真实计数，零频贡献是群密度的立方乘群阶平方。 :: \alpha N=M^2\left(\beta^3+\sum_{k=1}^{M-1}\widehat F(k)^2\widehat F(-2k)\right)
3 恒等 移项 利用 $|A|=\beta M$。 :: \sum_{k=1}^{M-1}\widehat F(k)^2\widehat F(-2k)=\frac\beta M-\beta^3
+ 不等式 充分规模 由 $M\le3N$ 知 $\beta\ge\varepsilon/3$，以下条件只用于本支线。 :: N\ge9/\varepsilon^2\Rightarrow M\ge2/\beta^2;;\Rightarrow|\beta/M-\beta^3|\ge\beta^3/2
+ 定义 提取上界 奇模数保证负二倍仍为非零频率。 :: D_F=\max_{1\le k<M}|\widehat F(k)|,@@\quad|\widehat F(-2k)|\le D_F\ (1\le k<M)
4 不等式 控制三次和 三角不等式后用非零频能量估计。
+ 推出 边界的影响 除以正群密度。即使选满区间，零填充也能产生非零频率。 :: D_F\ge\beta^2/2
`);
unit("F.1","B.1 C2","消除区间内的平均背景","比较真实计数与背景计数。",raw`
+ 起点 原区间密度 先确定背景高度，区间外保持为零。 :: \alpha=|A|/N,\quad H(y)=\alpha1_C(y)
0 定义 中心化 只在区间的像上减去实际密度，不再除以标准差。
1 分支 三个区域 区分入选、未选和区间外，立刻得到 $|g|\le1$。
2 恒等 正负相抵 两部分贡献按点数加权，利用 $|B|=\alpha N$。
3 推出 消去零频 区间外为零，群上的和等于区间上的和。
`);
unit("F.2","F1 D1","求确定性背景的加权计数","与反设下仅有的平凡贡献比较。",raw`
0 恒等 提出权重 三个位置各贡献一个固定因子。
+ 分支 正反配对 零公差在每个点贡献一次，非零时反向再贡献一次。 :: d=0:\ N,\qquad @@d>0:\ (a,a+d,a+2d)@@\leftrightarrow(a+2d,a+d,a)
+ 等价 可取首项 末项不能越过区间右端。 :: 1\le d\le\lfloor(N-1)/2\rfloor,\quad 1\le a\le N-2d
1 恒等 汇总 固定正公差有 $N-2d$ 个首项。
2 分支 偶数长度 令 $N=2m$，正公差最多为 $m-1$，求等差和。
3 分支 奇数长度 令 $N=2m+1$，正公差最多为 $m$。
4 推出 统一下界 向上取整涵盖两支，再乘确定性权重。
`);
unit("F.3","D2 F3","得到只需统一规模条件的计数差","将差分配到三个位置。",raw`
0 不等式 相减 背景用下界，真实计数由反设确定。
+ 目标 保留一半 让线性项至多消耗下界的一半。 :: \alpha N\le\alpha^3N^2/4
+ 等价 解出长度 除以正量得到依赖本轮密度的条件。 :: \alpha N\le\alpha^3N^2/4\iff N\ge4/\alpha^2
1 不等式 统一条件 因为 $\alpha\ge\varepsilon$，采用更强且事先确定的条件。 :: N\ge4/\varepsilon^2\ge4/\alpha^2
2 推出 计数缺口 扣除线性项后下界仍为正，取绝对值允许交换顺序。
`);
unit("G.2","G.1 F4","把计数下界传递到混合项","分别用同一套频率筛选公式。",raw`
0 定义 三个位置 固定另外两项时，对余下的一项线性。
+ 恒等 对角取值 三个位置用同一函数便恢复原计数。 :: L(U,U,U)=S(U)
+ 恒等 点态求和 对 G.1 中三个差值的位置分别求和。 :: S(F)-S(H)@@=\sum_{y,s\in G}\bigl[g(y)F(y+s)F(y+2s);;{}+H(y)g(y+s)F(y+2s);;{}+H(y)H(y+s)g(y+2s)\bigr]
1 恒等 合并记号 依次读出差值所在的槽位。
+ 不等式 三角不等式 和的模不超过模的和。 :: |S(F)-S(H)|;;\le |L(g,F,F)|+|L(H,g,F)|+|L(H,H,g)|
2 推出 代回缺口 左端由 F4 给出下界。
`);
unit("G.4","C4 F1","准备一个最大值和两项能量","只需确认负二倍编号保持能量。",raw`
0 定义 有限最大值 标准频率只有有限个，最大值能取到。
+ 不等式 周期延拓 任意整数编号先化为标准代表元。 :: n=k+tM,\ 0\le k<M@@\Rightarrow|\widehat g(n)|=|\widehat g(k)|\le D
1 恒等 真实能量 示性函数的模平方仍是它本身，利用 C4。
2 恒等 背景能量 在 $N$ 个点上模平方为 $\alpha^2$，其余为零。
`);
unit("G.5","B.2 C.6","验证负二倍是频率置换","可把重排后的平方和送回 Parseval。",raw`
+ 定义 编号映射 每个像取唯一的标准代表元。 :: \sigma(j)=(-2j)\bmod M,\quad 0\le j<M
+ 推出 同像条件 同余意味着差被模数整除。 :: \sigma(j_1)=\sigma(j_2)\Rightarrow M\mid2(j_1-j_2)
+ 推出 消去二 因为模数与二互素，标准编号同余必相同。 :: \gcd(M,2)=1\Rightarrow M\mid j_1-j_2\Rightarrow j_1=j_2
+ 推出 有限双射 单射的像恰有全部编号那么多。 :: \{\sigma(j):0\le j<M\}=\{0,\ldots,M-1\}
0 恒等 整体换序 等式比较整组和，单个对应项可以不同。
`);
for(const [i,triple] of ["gFF","HgF","HHg"].entries()){
  const factors=[...triple].map((f,k)=>raw`\widehat ${f}(${k===1?"-2j":"j"})`);
  const [a,b]=factors.filter((_,k)=>k!==i);
  const lhs="|L("+[...triple].join(",")+")|";
  const roots=(x,y)=>raw`\sqrt{\sum_j|${x}|^2}@@\sqrt{\sum_j|${y}|^2}`;
  const norm=["\\sqrt\\beta\\sqrt\\beta","\\sqrt{\\alpha\\beta}\\sqrt\\beta","\\sqrt{\\alpha\\beta}\\sqrt{\\alpha\\beta}"][i];
  const bound=["\\beta","\\beta\\sqrt\\alpha","\\alpha\\beta"][i];
  const line=(meta,tex)=>i+" "+meta+" :: "+lhs+"\\le M^2D"+tex;
  unit("G.6"+"abc"[i],"G4 G.4"+(i===1?"":" G.5"),"第"+"一二三"[i]+"项 · 控制 $"+lhs+"$",
    ["保留两份真实能量。","保留一份背景和一份真实能量。","两份背景能量也服从同一上界。"][i],[
    i+" 恒等 代入混合公式 频率遍历标准编号，第二位取负二倍。 :: "+lhs+raw`=M^2\left|\sum_j${factors.join("")}\right|`,
    i+" 不等式 逐项取模 三角不等式把乘积的模拆开。 :: "+lhs+raw`\le M^2\sum_j${factors.map(f=>"|"+f+"|").join("")}`,
    line("不等式 提取最大值 第"+"一二三"[i]+"因子是平衡函数的系数，周期延拓后模也不超过最大值。",raw`\sum_j|${a}||${b}|`),
    line("不等式 柯西不等式 对余下两个非负实数列应用 Cauchy–Schwarz。",roots(a,b)),
    ...(i===1?[]:[line("不等式 重排平方和 由 G.5，负二倍编号在整个求和中恰好遍历一遍。",roots(a,b).replace("-2j","j"))]),
    line("不等式 代入能量 用 G.4 中的两条 Parseval 结果代换平方和。",norm),
    line("不等式 合并根式 群密度和区间密度都非负，平方根可相乘。",bound),
    ...(i?[line("不等式 统一上界 区间密度及其平方根均不超过一。","\\beta")]:[])
    ].join("\n"));
}
unit("G.7","G3 G.6 F2","选定非零大系数","转回整数区间，寻找承载偏差的长段。",raw`
0 不等式 三项相加 每项都不超过同一上界，左侧沿用 F4。
1 恒等 代入群密度 把 $\beta$ 换成 $\alpha N/M$。
2 不等式 除以正量 两边除以 $3M\alpha N$，方向不变。
+ 不等式 比较尺度 由 $N\ge1$ 得到统一的长度比。 :: M=2N+1\le3N\Rightarrow N/(12M)\ge1/36
3 不等式 正下界 再代入固定密度下界。
4 推出 选频率 最大值在某个 $1\le k_0<M$ 处取得，因为零频系数为零。
`);


unit("H.1","G5 C2 F2","把非零大系数还原为整数上的信号","寻找使相位缓慢变化的公差。",raw`
+ 起点 锁定频率 集合和长度已给定，取达到最大值的非零标准编号。 :: |\widehat g(k_0)|\ge\alpha^2/36,\quad 1\le k_0<M
0 定义 展开系数 注意负指数与群阶分母。
1 恒等 限制支撑 区间像以外平衡函数为零，仅需整数一到 $N$。
2 不等式 恢复总和 乘群阶后用 $M\ge2N$ 和 $\alpha\ge\varepsilon$。
3 定义 固定相位 只有 $\delta$ 仅依赖固定下界，频率和相位依赖本轮集合。
4 恒等 对比两种和 普通和恰为零，加权后却留下线性规模的信号。
+ 目标 待证的局部增量 寻找正整数公差的长段。段长稍后确定，以下尚待证明。 :: \exists\,P\subseteq I_N,\quad |P|=\ell(N),\quad q\ge1;;\frac1{|P|}\sum_{x\in P}g([x]_M)\ge\frac\delta4
`);
unit("H.2","H2 F1","把相关性转化为对公差的要求","对固定相位使用抽屉原理寻找整数逼近。",raw`
+ 示例 四个实数 仅作独立示意，正负相消。 :: v=(1,-1,1,-1)/2,\quad\sum_{x=1}^4 v_x=0
+ 示例 乘单位相位 取交替符号后四项同向，大相关本身不保证精确周期。 :: w_x=(-1)^x,\quad\sum_{x=1}^4v_xw_x=-2
0 恒等 普通偏差 回到证明。在任意非空段内求和，入选点每个贡献一。
1 条件 理想常相位 若段内相位恒为单位复数 $c$，提出后取模便消去它。
+ 近似 缓慢变化 实际只期望段内近似。长等差数列还可重新编号并保留三项结构。 :: z_x\approx z_{a_P}\Rightarrow\sum_{x\in P}g([x]_M)z_x@@\approx z_{a_P}\sum_{x\in P}g([x]_M)
2 恒等 相邻相位比 令 $x,x+q\in I_N$，消去共同因子。 :: \frac{z_{x+q}}{z_x}=\frac{e^{-2\pi i\theta(x+q)}}{e^{-2\pi i\theta x}}@@=e^{-2\pi i\theta q}
+ 目标 接近整圈 证明中的相位已锁定。主动选逼近尺度，再找满足要求的整数。 :: (N,A)\to g\to k_0\to\theta,\quad N\to Q;;(\theta,Q)\to(p,q),\qquad q\theta\approx p\in\mathbb Z
`);
unit("H.3","H.2","寻找误差小于抽屉宽度的有理逼近","应用时只选尺度，保持频率不变。",raw`
+ 起点 任意实数 先证明一般结论，记小数部分为实数减去下取整。 :: \theta\in\mathbb R,\quad Q\in\mathbb N^+,\quad\{u\}=u-\lfloor u\rfloor
1 构造 编号放点 共 $Q+1$ 个编号，重合的点仍分别计数。
2 构造 半开抽屉 等分单位区间，每个点只归入一个抽屉。
+ 推出 必有碰撞 编号多于抽屉数，取同箱两个编号并排序。 :: 0\le r<s\le Q,\quad\lfloor Q\{r\theta\}\rfloor=\lfloor Q\{s\theta\}\rfloor
3 不等式 严格距离 由于右端不在抽屉内，两点距离严格小于宽度。
4 恒等 展开取整 把含实数的部分与整数部分分别合并。
+ 定义 取编号差 两个下取整之差是整数，编号差为正且不大于尺度。 :: q=s-r\in\{1,\ldots,Q\},@@\quad p=\lfloor s\theta\rfloor-\lfloor r\theta\rfloor\in\mathbb Z
0 推出 代回距离 得到所需的带量词结论。
`);
unit("H.4","H1 H3","将逼近误差换成弦长上界","由允许损失倒推可用段长。",raw`
0 定义 选尺度 取平方根量级，同时照顾段长与短尾。
+ 推出 选择公差 对已定的 $\theta=k_0/M$ 调用 H3。 :: p\in\mathbb Z,\quad 1\le q\le Q,\quad |q\theta-p|<1/Q
1 恒等 分离首项 取非负整数 $j$，两端均在区间内。 :: z_{x+jq}=e^{-2\pi i\theta(x+jq)}=z_xe^{-2\pi ijq\theta}
1 恒等 乘整数圈 因 $jp$ 是整数，额外因子等于一。 :: z_{x+jq}=z_xe^{-2\pi ijq\theta}e^{2\pi ijp}@@=z_xe^{-2\pi ij(q\theta-p)}
2 恒等 取弦长 提出首项后使用单位模长。
3 恒等 欧拉公式 对任意实数 $t$，按实部与虚部计算距离。 :: |e^{it}-1|=\sqrt{(\cos t-1)^2+\sin^2t}
3 恒等 半角公式 平方和化简后，开平方保留绝对值。 :: |e^{it}-1|=\sqrt{2-2\cos t}=2|\sin(t/2)|
+ 不等式 中值定理 正弦导数绝对值至多为一，零点情形直接成立。 :: |\sin(t/2)-\sin0|\le|t|/2\Rightarrow |e^{it}-1|\le|t|
4 不等式 代回实角 令 $t=-2\pi j(q\theta-p)$，再用逼近界，零步用弱不等式。
5 推出 累计变化 上界与段内步数成正比。
`);
unit("I.1","H2 H4","控制每点损失并保留正段长","同一选择还必须限制短尾总量。",raw`
+ 目标 分配预算 主动只允许损失原信号下界的八分之一，平摊给所有点。 :: \delta N\longrightarrow\frac{\delta N}8\longrightarrow\frac\delta8
+ 等价 反解步数 让 H4 直接满足逐点预算。 :: \frac{2\pi j}Q\le\frac\delta8\iff j\le\frac{\delta Q}{16\pi}
0 定义 保守取整 取 $100>16\pi$ 留出余量，常数选择并不唯一。
1 不等式 确保非空 对初始长度施加统一条件。 :: N\ge\lceil100/\delta\rceil^2\Rightarrow Q\ge\lceil100/\delta\rceil\Rightarrow\ell\ge1
2 不等式 检验段内界 段内 $0\le j\le\ell-1<\ell$，再利用长度定义与 $2\pi/100<1/8$。
`);
unit("I.2","I1 H.4","同时约束尾部规模与迭代长度","按公差分成至多平方根数量级的行。",raw`
+ 起点 两个约束 从逼近定理与段长定义各取一个上界。 :: q\le Q,\qquad\ell\le\delta Q/100
0 不等式 乘积上界 平方根选取保证平方不超过原长，供 K.3 排除短尾。
+ 定义 长度和跨度 相邻点之间有一个公差，间隔数比点数少一。 :: |P|=\ell,\qquad\max P-\min P=(\ell-1)q
+ 推出 单调性 固定正的 $\delta$，开方、正比例乘法和下取整均保序。 :: N'\ge N\Rightarrow\ell(N')\ge\ell(N)
1 推出 无界性 平方根趋于无穷，下取整至多损失一个单位，供 L.4 反向选阈值。
`);
unit("I.4","I.3 I1","将每行切段且不丢任何点","分别估计段内相位与全体短尾。",raw`
+ 等价 带余除法 用段长除每行元素数，余数小于段长。 :: |R_r|=m_r\ell+b_r,\quad 0\le b_r<\ell
+ 构造 完整段 按行内顺序每次取固定个数，行内公差不变。 :: P_{r,t}=\{r+(t\ell+j)q:0\le j<\ell\},@@\quad 0\le t<m_r
+ 构造 保留剩余 仅在余数为正时补一个短段。 :: b_r>0:@@\quad P_{r,*}=\{r+(m_r\ell+j)q:0\le j<b_r\}
+ 定义 合并为段族 行间互不相交，每行切割也无重叠。 :: \mathcal P=\mathcal P_{\rm full}\sqcup\mathcal P_{\rm rem}
0 推出 不交覆盖 每个整数出现且只出现一次，短尾也参与总和。
`);
unit("I.5","I4 I.1 I2","分开记录两种用途不同的估计","先用段内界去相位，稍后才用短尾界。",raw`
+ 定义 逐段选首项 每段用自己的首项作参照，首项相位可以不同。 :: a_P=\min P,\quad x=a_P+jq,@@\quad 0\le j<|P|\le\ell
0 不等式 段内误差 步数落在 I.1 的范围，供 J.2 使用。
+ 不等式 统计短尾 每行至多有一个短尾，长度严格小于段长。 :: \sum_{P\in\mathcal P_{\rm rem}}|P|=\sum_{r=1}^q b_r\le q(\ell-1)
1 不等式 总量控制 使用 I2，为 K.3 控制正偏差损失。
`);
unit("J.1","H2 I4","按段精确重排加权和","接下来才开始近似。",raw`
+ 起点 整数和 首先保留每个整数上的原相位。 :: \sum_{x=1}^N g([x]_M)z_x
+ 恒等 改写索引 用不交并取代原区间，完整段和短尾都在。 :: \sum_{x\in\bigsqcup_{P\in\mathcal P}P}g([x]_M)z_x
0 恒等 有限重排 没有更换任何权重，按所属段逐项求和。
`);
unit("J.2","J.1 I5 F.1","控制单段替换误差","用不交覆盖累计误差。",raw`
+ 近似 固定一段 尝试统一成该段首项的相位，下面精确估计两者之差。 :: \sum_{x\in P}g([x]_M)z_x\quad\approx\quad z_{a_P}\sum_{x\in P}g([x]_M)
0 恒等 精确相减 把首项相位移进求和并提取共同因子。
1 不等式 三角不等式 对差取模，由和的模过渡到模的和。 :: \left|\sum_{x\in P}g([x]_M)(z_x-z_{a_P})\right|;;\le\sum_{x\in P}|g([x]_M)|\,|z_x-z_{a_P}|
+ 不等式 逐点控制 由 F.1 与 I5，每项损失不超过预算。 :: |g([x]_M)|\,|z_x-z_{a_P}|\le1\cdot\delta/8
1 不等式 按点累加 该段有多少个点就使用多少份预算。 :: \left|\sum_{x\in P}g([x]_M)(z_x-z_{a_P})\right|@@\le\sum_{x\in P}\delta/8=\delta|P|/8
`);
unit("J.3","J.2 I4","控制全部段的替换误差","信号下界仍能保留八分之七。",raw`
0 定义 两个复数 原和记为 $U$，逐段替换后的和记为 $V$。
1 恒等 展开差 用 J.1 精确重排后逐段相减。 :: U-V=\sum_{P\in\mathcal P}\sum_{x\in P}g([x]_M)(z_x-z_{a_P})
1 不等式 段间三角 先对每段的差取模，再累加。 :: |U-V|\le\sum_P\left|\sum_{x\in P}g([x]_M)(z_x-z_{a_P})\right|
+ 不等式 段内三角 用模的乘法性控制每个点。 :: |U-V|\le\sum_P\sum_{x\in P}|g([x]_M)|\,|z_x-z_{a_P}|
1 不等式 代入逐段误差 每段的点数就是该段的预算份数。 :: |U-V|\le\frac\delta8\sum_{P\in\mathcal P}|P|
2 推出 总误差 所有段的长度总和恰为原区间长度。
`);
unit("J.4","H2 J1 F2","消去相位并比较两种求和","只需处理实数偏差，频率分析到此结束。",raw`
+ 恒等 拆回原和 给替换和加回误差。 :: U=V+(U-V)
+ 不等式 反三角 由三角不等式移项，方向是替换和的下界。 :: |U|\le |V|+|U-V|\Rightarrow |V|\ge |U|-|U-V|
0 不等式 扣除损失 将 H2 和 J1 同时代入。
1 不等式 代回替换和 外层三角不等式后，首项相位模长为一。
2 推出 绝对值之和 实数段和的绝对值合计仍大。
3 恒等 带符号总和 不交覆盖与中心化给出完全抵消。
+ 定义 对照 记每段的普通和为实数偏差，注意绝对值位置。 :: h(P):=\sum_{x\in P}g([x]_M);;\sum_P|h(P)|\ge7\delta N/8,\qquad\sum_Ph(P)=0
`);


unit("K.1","J2 J3 F1","把实数段和翻译成密度差","从抵消中分离正偏差。",raw`
0 定义 数量偏差 此处只在整数段上求和，结果为实数。
1 恒等 展开示性函数 段内每个整数都属于原区间。 :: h(P)=\sum_{x\in P}(1_A(x)-\alpha)
1 恒等 分开计数 第一项数入选点，第二项累计背景。 :: h(P)=|A\cap P|-\alpha|P|
2 等价 平均偏差 段非空，除以长度得到局部密度减全局密度。
3 推出 两种和 用同一符号重写 J2 与 J3。
`);
unit("K.2","K2","证明正贡献至少占绝对总量的一半","还要排除正贡献集中在短尾的可能。",raw`
+ 分类 按符号分段 零偏差不影响两种和。 :: h(P)>0,\qquad h(P)<0,\qquad h(P)=0
0 定义 两个非负量 对负段的和取相反数。
1 恒等 带符号和 正总量减去负偏差的绝对总量。 :: T_+-T_-=\sum_Ph(P)=0
1 不等式 绝对总量 绝对值之和则把两份非负量加起来。 :: T_++T_-=\sum_P|h(P)|\ge7\delta N/8
+ 恒等 等量分担 利用差为零，任一份都是总量的一半。 :: T_+=T_-=\tfrac12\sum_P|h(P)|
2 推出 正贡献下界 将绝对总量的下界除以二。
`);
unit("K.3","K3 I6","排除剩余段对正贡献的影响","在非空的正完整段族上取加权平均。",raw`
0 不等式 单段限制 每点偏差的模不超过一。
1 不等式 短尾损失 只统计短尾中的正项，再用 I6 控制点数。
2 定义 正完整段 同时要求长度足够且有正偏差。
+ 恒等 精确扣除 正贡献分成完整段与短尾两部分。 :: \sum_{P\in\mathcal P_+}h(P)=T_+-\sum_{P\in\mathcal P_{\rm rem}}\max(h(P),0)
3 不等式 代入界 用正贡献下界减去损失上界，通分后仍至少有四分之一。
4 推出 完整段仍有贡献 因右端严格为正，正完整段族必非空。
`);
unit("K.4","K4 K1 I4","从数量偏差得到固定密度增量","得到可反复应用的局部结论。",raw`
+ 反设 否定平均下界 假定每一条正完整段的平均偏差都太小。 :: \forall\,P\in\mathcal P_+,\quad h(P)/|P|<\delta/4
+ 不等式 恢复长度 乘以正的段长，严格不等号保留。 :: h(P)<\delta |P|/4\quad(P\in\mathcal P_+)
+ 不等式 严格求和 正完整段族有限且非空，求和仍严格。 :: \sum_{P\in\mathcal P_+}h(P)<\frac\delta4\sum_{P\in\mathcal P_+}|P|
0 不等式 总长度 各段不交，合起来至多覆盖全区间。
1 反证 冲突 这与 K4 给出的非严格下界矛盾。
2 推出 存在完整段 因而至少有一个正完整段满足反设的否定。
3 推出 密度增量 代入 K1 和 $\delta=\varepsilon^2/18$，增量只依赖固定下界。
`);
unit("L.1","K.5","将选中的完整段拉回连续区间","还需检查新集合仍无非平凡三项。",raw`
0 起点 选择长段 由引理选取公差为正的完整段，记首项为 $a$。
1 定义 仿射映射 从一开始编号，每走一步增加一个公差。
+ 推出 单射 两个像相同，因公差非零可约去。 :: \phi(j)=\phi(k)\Rightarrow(j-k)q=0\Rightarrow j=k
+ 推出 满射 段内任一点都有对应的整数编号。 :: x=a+rq,\quad0\le r<\ell\Rightarrow x=\phi(r+1)
2 定义 拉回集合 保留像落在原集合内的编号。
+ 恒等 保基数 限制双射仍给出一一对应。 :: \phi:A'\overset{\sim}{\longrightarrow}A\cap P,\qquad|A'|=|A\cap P|
3 推出 转移密度 新区间长度就是完整段元素数，沿用 K5。
`);
unit("L.2","L.1","证明仿射重编号保持无三项性质","若新长度达到阈值，便可重复引理。",raw`
+ 反设 新集合有三项 可按递增次序排列，取正整数公差。 :: j,j+d,j+2d\in A',\qquad d>0
0 代入 映回首项 由原像的定义，像必在原集合内。 :: \phi(j)=a+(j-1)q\in A
0 代入 映回中项 编号差乘以原公差。 :: \phi(j+d)=\phi(j)+dq\in A
0 代入 映回末项 三个像均在原集合，仍等距。
+ 反证 正公差 两个正整数相乘仍为正，违反原集合的反设。 :: \phi(j+2d)-\phi(j+d)@@=\phi(j+d)-\phi(j)=dq>0
+ 推出 保留假设 密度也保持下界，再次使用引理仍需长度条件。 :: A'\ \text{AP-free},\qquad\alpha'\ge\alpha+c\ge\varepsilon
`);
unit("L.3","L1 L.2","确定造成矛盾所需的轮数","这只是条件推论，必须保证能迭代足够多轮。",raw`
+ 定义 初始数据 下标零表示初始轮次，与定理的阈值函数分开。 :: (N_0,A_0,\alpha_0)=(N,A,\alpha),\quad\alpha_0\ge\varepsilon
0 推出 单轮更新 每当 $N_i\ge K_0$，可用引理与仿射拉回。
+ 归纳 累计增量 每轮至少增加同一个正常数。 :: \alpha_i\ge\alpha_0+ic\Rightarrow\alpha_{i+1}\ge\alpha_0+(i+1)c
1 推出 条件下界 若能完成 $t$ 轮，则反复应用归纳结论。
2 定义 越过临界值 下取整后再加一，即使商为整数也严格超过它。
+ 反证 条件矛盾 理论下界超过一，真实密度至多为一。仍需验证轮数可行。 :: t>(1-\varepsilon)/c\Rightarrow\varepsilon+tc>1
`);
unit("L.4","K.5 I3 L2","反向确定规模，再正向验证每一轮","由 A.3 同时得到正上密度的无限版。",raw`
0 目标 反向预留 从一次引理所需的 $K_0$ 出发，每层须能支撑下一次缩短。
1 构造 显式阈值 先抵消长度定义中的比例，再平方抵消开方。
+ 不等式 处理平方根 达到该层时，开方后的下取整不小于指定整数。 :: N\ge K_j\Rightarrow\lfloor\sqrt N\rfloor\ge\lceil100K_{j-1}/\delta\rceil
+ 推出 处理下取整 目标为整数，最后一次向下取整仍不低于它。 :: \frac{\delta\lfloor\sqrt N\rfloor}{100}\ge K_{j-1}\Rightarrow\ell(N)\ge K_{j-1}
+ 起点 初始规模 原长事先取到最高层，足以开始。 :: N=N_0\ge K_t\ge K_0
+ 归纳 正向下降 对 $0\le i<t$，本层允许使用引理，长度至少落在下一层。 :: N_i\ge K_{t-i}\ge K_0\Rightarrow N_{i+1}=\ell(N_i)\ge K_{t-i-1}
+ 归纳 同步保持性质 每轮仿射拉回同时保持无三项和密度下界。 :: A_i\ \text{AP-free},\qquad\alpha_i\ge\varepsilon+ic
+ 反证 末轮 若未更早矛盾，末轮仍有正长度，却要求密度大于一。 :: N_t\ge K_0\ge1,\qquad1\ge\alpha_t\ge\varepsilon+tc>1
+ 推出 统一阈值 所有递归参数只依赖固定下界，与具体集合无关。 :: N_0(\varepsilon):=K_t,\qquad c=\varepsilon^2/72
2 结论 解除反设 到达阈值后无法存在反设的集合，有限版成立。
`);
