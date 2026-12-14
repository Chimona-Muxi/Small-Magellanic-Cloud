export const proof = {
  "A": [
    {
      "id": "A.1",
      "name": "三项等差数列",
      "text": "令 $\\mathbb N^+=\\{1,2,\\ldots\\}$。三个整数 $a,b,c$ 按顺序构成等差数列，当且仅当\n\n$$b-a=c-b\\iff a+c=2b.$$\n\n**非平凡**意味着三项互不相同。将它们按升序写成 $a,a+d,a+2d$，其中 $d\\in\\mathbb N^+$。\n\n公差为零时，三项都是 $a$，这是平凡情形。负公差对应同一数列的反向排列。"
    },
    {
      "id": "A.2",
      "name": "有限版 Roth 定理",
      "text": "令 $I_N:=\\{1,\\ldots,N\\}$，其中 $N\\in\\mathbb N^+$。对 $A\\subseteq I_N$，定义实际密度\n\n$$\\alpha:=\\frac{|A|}{N}.$$\n\nRoth 定理的有限形式为：\n\n$$\\boxed{\\forall\\varepsilon\\in(0,1]\\ \\exists N_0(\\varepsilon)\\in\\mathbb N^+\\ \\forall N\\ge N_0(\\varepsilon)\\ \\forall A\\subseteq I_N:\\quad \\frac{|A|}{N}\\ge\\varepsilon\\ \\Longrightarrow\\ A\\text{ 含非平凡三项等差数列}.}$$\n\n关键在于**先固定密度下界，再确定区间长度的门槛**。单独知道一个有限集合的密度为正，还不能保证其中有非平凡三项等差数列。\n\n- $\\varepsilon$ 是证明一开始固定的常数，与 $N$ 和 $A$ 无关；\n- $\\alpha$ 是当前集合的实际密度，可以依赖 $N,A$；始终有 $0<\\varepsilon\\le\\alpha\\le1$；\n- 最终阈值 $N_0$ 必须仅依赖 $\\varepsilon$，不能依赖某个具体集合的频率、公差或实际密度。"
    },
    {
      "id": "A.3",
      "name": "无限版及其与有限版的关系",
      "text": "对于 $A_\\infty\\subseteq\\mathbb N^+$，上密度定义为\n\n$$\\overline d(A_\\infty):=\\limsup_{N\\to\\infty}\\frac{|A_\\infty\\cap I_N|}{N}.$$\n\n对有界实数序列 $(a_N)$，$\\limsup a_N=\\lim_{K\\to\\infty}\\sup_{N\\ge K}a_N$。例如序列 $a_N$ 在奇数项取 $1/2$、偶数项取 $1/4$，其上极限是 $1/2$，即使普通极限不存在。上密度不要求所有充分大的截断都具有同样密度。\n\n无限版：若 $\\overline d(A_\\infty)>0$，则 $A_\\infty$ 含非平凡三项等差数列。\n\n由有限版推出：设 $d^*=\\overline d(A_\\infty)>0$，固定 $\\varepsilon=d^*/2$。根据上极限定义，存在任意大的 $N$ 满足 $|A_\\infty\\cap I_N|/N\\ge\\varepsilon$；否则该比例最终小于 $\\varepsilon$，上极限至多为 $\\varepsilon$，矛盾。选取其中 $N\\ge N_0(\\varepsilon)$，将有限版应用于 $A_\\infty\\cap I_N$ 即可。"
    },
    {
      "id": "A.4",
      "name": "反证框架",
      "text": "固定任意 $\\varepsilon\\in(0,1]$。考虑 $A\\subseteq I_N$，假设 $\\alpha\\ge\\varepsilon$ 且 $A$ 不含非平凡三项等差数列（简称 AP-free）。我们对满足若干统一规模条件的 $N$ 建立密度增量引理，最终选定仅依赖 $\\varepsilon$ 的初始阈值，使 AP-free 假设必然导致矛盾。\n\n不是先把某个 $N$ 固定，再任意改变它；每个引理都对所有达到统一阈值的 $N$ 成立。"
    },
    {
      "id": "A.5",
      "name": "证明路线",
      "text": "```text\n假设 A 密度 ≥ ε，却无非平凡三项等差数列\n  ↓ 将整数集合嵌入循环群（不产生假的三项等差数列）\n有限傅里叶分析：将等差数列计数化为傅里叶系数的三次和\n  ↓ 比较真实计数与均匀密度背景的加权计数\n构造平衡函数 g：消除平均背景\n  ↓ 三线性分解 + 三角不等式 + Cauchy–Schwarz + Parseval\n发现 g 存在大非零傅里叶系数（频率信息）\n  ↓ 狄利克雷逼近：找一个特殊整数公差 q\n复指数沿短等差数列缓慢变化\n  ↓ 划分整个区间、逐段近似常数并控制误差\n普通求和的局部偏差总量很大（空间信息）\n  ↓ 正负偏差平衡 + 排除短剩余段 + 加权平均\n存在一条长等差数列，A 在其上的密度至少增加 ε²/72\n  ↓ 重新编号，仍然 AP-free；有限次迭代\n密度超过 1，矛盾。\n```"
    }
  ],
  "B": [
    {
      "id": "B.1",
      "name": "示性函数与循环群",
      "text": "整数上的示性函数记为 $f:\\mathbb Z\\to\\mathbb C$，定义为 $f(x)=1$ 当 $x\\in A$，否则 $f(x)=0$。\n\n令\n\n$$M:=2N+1,\\qquad G:=\\mathbb Z/M\\mathbb Z.$$\n\n$[x]_M$ 表示整数 $x$ 的模 $M$ 同余类，而非整数 $x$ 本身。$G$ 有 $M$ 个元素，标准整数代表元为 $0,1,\\ldots,M-1$。群加法满足 $[x]_M+[y]_M=[x+y]_M$；$2[x]_M=[2x]_M$。不同整数可以表示同一个群元素。\n\n定义两个群中的集合：\n\n$$B:=\\{[a]_M:a\\in A\\},\\qquad C:=\\{[x]_M:x\\in I_N\\}.$$\n\n这是定义，并非由傅里叶分析推出来的。由于 $1\\le x\\le N<M$，嵌入 $x\\mapsto[x]_M$ 在 $I_N$ 上单射：若 $x,x'\\in I_N$ 且 $x\\equiv x'\\pmod M$，则 $M\\mid(x-x')$，而 $|x-x'|\\le N-1<M$，故 $x=x'$。\n\n所以 $B\\subseteq C\\subseteq G$，且 $|B|=|A|,\\ |C|=N$。\n\n在 $G$ 上定义\n\n$$F:=1_B:G\\to\\mathbb C,\\qquad F(y)=\\begin{cases}1,&y\\in B,\\\\0,&y\\notin B.\\end{cases}$$\n\n$F$ 和 $f$ 不是同一个定义域上的函数。例：若 $N=10,M=21,1\\in A$，则 $F([22]_{21})=F([1]_{21})=1$，但 $f(22)=0$。\n\n原集合密度与群内密度不同：\n\n$$\\alpha=\\frac{|A|}{N},\\qquad \\beta:=\\frac{|B|}{M}=\\frac{\\alpha N}{M}.$$"
    },
    {
      "id": "B.2",
      "name": "为什么用 $M=2N+1$？不产生假的等差数列",
      "text": "任取 $a,b,c\\in I_N$。整数等式 $a+c=2b$ 显然推出 $[a]_M+[c]_M=2[b]_M$。\n\n反过来，若 $[a]_M+[c]_M=2[b]_M$，则 $M\\mid(a+c-2b)$。又\n\n$$-2N+2\\le a+c-2b\\le2N-2,$$\n\n所以 $|a+c-2b|\\le2N-2<M$。在绝对值小于 $M$ 的整数中，唯一能被 $M$ 整除的是 0，故 $a+c=2b$。\n\n因此，在 $C$ 内研究群中的三项等差关系，与研究原整数区间中的三项等差关系完全等价。选取较大的模数是为了防止绕回产生虚假数列。\n\n此外 $M$ 为奇数，故 $\\gcd(2,M)=1$。如果 $s\\in G\\setminus\\{[0]_M\\}$，则 $y,y+s,y+2s$ 两两不同：若第一、第二项相等或第二、第三项相等，则 $s=0$；若第一、第三项相等，则 $2s=0$，因 2 在模 $M$ 下可逆而推出 $s=0$，均矛盾。奇数模数还将在 Fourier 求和换序中发挥作用。"
    }
  ],
  "C": [
    {
      "id": "C.1",
      "name": "函数空间及维数",
      "text": "令 $\\mathcal V:=\\{u:G\\to\\mathbb C\\}$，按逐点加法和数乘构成复线性空间。\n\n定义映射\n\n$$T:\\mathcal V\\longrightarrow\\mathbb C^M,\\qquad T(u)=(u([0]_M),u([1]_M),\\ldots,u([M-1]_M)).$$\n\n它是线性映射；标准代表元给出了所有群元素，因此 $T(u)=T(v)$ 蕴含 $u=v$（单射）。任意 $M$ 元复数组都可以指定一个函数在所有群元素上的取值（满射）。故 $T$ 是线性同构，$\\dim_{\\mathbb C}\\mathcal V=M$。"
    },
    {
      "id": "C.2",
      "name": "定义复指数基函数（character）",
      "text": "对于整数编号 $k\\in\\{0,\\ldots,M-1\\}$，定义\n\n$$\\varphi_k:G\\to\\mathbb C,\\qquad \\varphi_k([x]_M):=e^{2\\pi ikx/M}.$$\n\n定义良好：若 $[x]_M=[x']_M$，则 $x'=x+tM$（$t\\in\\mathbb Z$），于是\n\n$$e^{2\\pi ikx'/M}=e^{2\\pi ikx/M}e^{2\\pi ikt}=e^{2\\pi ikx/M}.$$\n\n因此其值不依赖代表元。且对 $y,s\\in G$，取代表元 $a,b\\in\\mathbb Z$，有\n\n$$\\varphi_k(y+s)=e^{2\\pi ik(a+b)/M}=\\varphi_k(y)\\varphi_k(s).$$\n\n另外 $|\\varphi_k(y)|=1$，$\\varphi_0(y)=1$。"
    },
    {
      "id": "C.3",
      "name": "内积：本证明采用未归一化内积",
      "text": "$$\\langle u,v\\rangle:=\\sum_{y\\in G}u(y)\\overline{v(y)}.$$\n\n约定内积对第一个变量线性、对第二个变量共轭线性。它具有共轭对称性，$\\langle u,u\\rangle=\\sum|u(y)|^2\\ge0$，且为零当且仅当 $u=0$。不要在后面混用归一化内积，否则 $M$ 的因子会错。"
    },
    {
      "id": "C.4",
      "name": "复指数几何级数",
      "text": "任取 $m\\in\\mathbb Z$。若 $m\\equiv0\\pmod M$，则每一项均为 1，因此总和为 $M$。\n\n若 $m\\not\\equiv0\\pmod M$，令 $r=e^{2\\pi im/M}$，则 $r\\ne1$ 且 $r^M=1$，故\n\n$$\\sum_{x=0}^{M-1}r^x=\\frac{1-r^M}{1-r}=0.$$\n\n综上：\n\n$$\\boxed{\\sum_{x=0}^{M-1}e^{2\\pi imx/M}=\\begin{cases}M,&m\\equiv0\\pmod M,\\\\0,&m\\not\\equiv0\\pmod M.\\end{cases}}\\tag{C1}$$"
    },
    {
      "id": "C.5",
      "name": "正交性与基",
      "text": "对标准编号 $k,l$，\n\n$$\\begin{aligned}\\langle\\varphi_k,\\varphi_l\\rangle\n&=\\sum_{x=0}^{M-1}e^{2\\pi ikx/M}e^{-2\\pi ilx/M}\\\\\n&=\\sum_{x=0}^{M-1}e^{2\\pi i(k-l)x/M}\\\\\n&=\\begin{cases}M,&k=l,\\\\0,&k\\ne l.\\end{cases}\\end{aligned}$$\n\n这里 $k-l\\equiv0\\pmod M$ 在标准编号范围内等价于 $k=l$。每个 $\\varphi_k$ 非零，故这 $M$ 个两两正交的向量线性无关（对线性组合取与某个基函数的内积即可证明），而空间维数恰好为 $M$，所以它们构成一组正交基，不是单位正交基；$\\|\\varphi_k\\|^2=M$。"
    },
    {
      "id": "C.6",
      "name": "傅里叶系数及反演",
      "text": "任取 $U:G\\to\\mathbb C$。由基的性质，存在唯一的系数 $c_k$ 使 $U=\\sum_{k=0}^{M-1}c_k\\varphi_k$。两边与 $\\varphi_l$ 取内积，得\n\n$$\\langle U,\\varphi_l\\rangle=\\sum_{k=0}^{M-1}c_k\\langle\\varphi_k,\\varphi_l\\rangle=Mc_l.$$\n\n定义 $\\widehat U(l):=c_l$，得到傅里叶系数公式\n\n$$\\boxed{\\widehat U(k)=\\frac1M\\sum_{x=0}^{M-1}U([x]_M)e^{-2\\pi ikx/M}}\\tag{C2}$$\n\n和傅里叶反演公式\n\n$$\\boxed{U(y)=\\sum_{k=0}^{M-1}\\widehat U(k)\\varphi_k(y)}\\tag{C3}$$\n\n其中 $y\\in G$，$k$ 是整数编号。若用整数代表元 $a$ 表示 $y=[a]_M$，则 $U([a]_M)=\\sum_k\\widehat U(k)e^{2\\pi ika/M}$。\n\n对任意 $k\\in\\mathbb Z$，可以用 C2 作为定义的周期延拓，因为 $e^{-2\\pi i(k+tM)x/M}=e^{-2\\pi ikx/M}$，所以 $\\widehat U(k+tM)=\\widehat U(k)$。后文的 $\\widehat U(-2k)$ 按此解释，也就是取模 $M$ 后的唯一标准编号。负频率不是非法下标。\n\n特别地，$\\widehat U(0)=M^{-1}\\sum_{y\\in G}U(y)$，是群上的平均值。"
    },
    {
      "id": "C.7",
      "name": "Parseval 恒等式",
      "text": "利用反演及内积的半双线性（第一个变量线性、第二个变量共轭线性）：\n\n$$\\begin{aligned}\\sum_{y\\in G}|U(y)|^2\n&=\\langle U,U\\rangle\\\\\n&=\\sum_{k=0}^{M-1}\\sum_{l=0}^{M-1}\\widehat U(k)\\overline{\\widehat U(l)}\\langle\\varphi_k,\\varphi_l\\rangle\\\\\n&=M\\sum_{k=0}^{M-1}|\\widehat U(k)|^2.\\end{aligned}$$\n\n两边除以 $M$，得\n\n$$\\boxed{\\sum_{k=0}^{M-1}|\\widehat U(k)|^2=\\frac1M\\sum_{y\\in G}|U(y)|^2.}\\tag{C4}$$\n\n这是有限傅里叶分析中函数平方和与系数平方和的关系。对示性函数尤其有用。"
    }
  ],
  "D": [
    {
      "id": "D.1",
      "name": "用示性函数计数",
      "text": "对任意 $U:G\\to\\mathbb C$，定义未归一化的三项求和值\n\n$$S(U):=\\sum_{y\\in G}\\sum_{s\\in G}U(y)U(y+s)U(y+2s).$$\n\n注意 $y,s$ 都是群元素，不是未经说明的普通整数；求和有 $M^2$ 个有序对。\n\n对 $U=F$，乘积在三项均属于 $B$ 时取 1，否则取 0。因此 $S(F)$ 是群中由首项和公差指定的三项等差数列总数（包含平凡数列和反向排列）。\n\n当 $s=0$ 时，$F(y)^3=F(y)$，贡献 $|B|=|A|$。\n\n当 $s\\ne0$ 时，由 B.2 三项互不相同且对应整数等差数列。每条普通整数中正公差的三项等差数列，恰对应两个群中的有序排列：正向和反向。反过来所有非零公差的群内计数都来自这样的整数数列。\n\n设 $T(A):=|\\{(a,d)\\in\\mathbb N^+\\times\\mathbb N^+:a,a+d,a+2d\\in A\\}|$，则\n\n$$\\boxed{S(F)=|A|+2T(A).}\\tag{D1}$$\n\nAP-free 假设下 $T(A)=0$，故\n\n$$\\boxed{S(F)=|A|=\\alpha N.}\\tag{D2}$$"
    },
    {
      "id": "D.2",
      "name": "三个独立编号的傅里叶展开",
      "text": "固定 $y=[a]_M,s=[b]_M$，其中 $a,b\\in\\{0,\\ldots,M-1\\}$。三个函数值分别展开：\n\n$$\\begin{aligned}\nF(y)&=\\sum_{k=0}^{M-1}\\widehat F(k)e^{2\\pi ika/M},\\\\\nF(y+s)&=\\sum_{l=0}^{M-1}\\widehat F(l)e^{2\\pi il(a+b)/M},\\\\\nF(y+2s)&=\\sum_{j=0}^{M-1}\\widehat F(j)e^{2\\pi ij(a+2b)/M}.\n\\end{aligned}$$\n\n虽然 $a+b,a+2b$ 未必在标准代表元范围内，但复指数基函数定义良好，因此上述公式成立。必须使用三个独立频率编号，不能事先将三者都写成同一编号。\n\n相乘之后整理指数：\n\n$$ka+l(a+b)+j(a+2b)=(k+l+j)a+(l+2j)b.$$\n\n所有求和有限，可以交换次序。因此\n\n$$\\begin{aligned}S(F)\n&=\\sum_{k,l,j=0}^{M-1}\\widehat F(k)\\widehat F(l)\\widehat F(j)\\\\\n&\\quad\\cdot\\left(\\sum_{a=0}^{M-1}e^{2\\pi i(k+l+j)a/M}\\right)\\\\\n&\\quad\\cdot\\left(\\sum_{b=0}^{M-1}e^{2\\pi i(l+2j)b/M}\\right).\\end{aligned}$$\n\n由 C1，两括号中的和均为 $M$ 当且仅当\n\n$$\\begin{cases}k+l+j\\equiv0\\pmod M,\\\\l+2j\\equiv0\\pmod M.\\end{cases}$$\n\n否则至少一个括号为 0。第二式给出 $l\\equiv-2j$，代入第一式得 $k-j\\equiv0$；因 $k,j$ 都是标准整数编号，故 $k=j$。对每个 $j$，唯一满足条件的 $l$ 是 $-2j$ 的标准代表元。\n\n最终得到\n\n$$\\boxed{S(F)=M^2\\sum_{k=0}^{M-1}\\widehat F(k)^2\\widehat F(-2k).}\\tag{D3}$$\n\n这里的平方是复数的平方，不是模平方；只有在之后进行绝对值估计时才出现模平方。$M^2$ 来自两次几何级数求和，不可漏掉。"
    }
  ],
  "E": [
    {
      "id": "E",
      "name": "初步大傅里叶系数结果（探索性推导，非最终主线）",
      "text": "**探索性推导。** 这一节说明为什么要改变参照函数。后面的主证明不依赖这一节的结论。\n\n由 $F=1_B$：\n\n$$\\widehat F(0)=\\frac{|B|}{M}=\\beta.$$\n\n由 Parseval 及 $|F|^2=F$：\n\n$$\\sum_{k=0}^{M-1}|\\widehat F(k)|^2=\\frac{|B|}{M}=\\beta,$$\n\n所以\n\n$$\\sum_{k=1}^{M-1}|\\widehat F(k)|^2=\\beta-\\beta^2.$$\n\n在 AP-free 假设下，将 D2 代入 D3 并分离零频率：\n\n$$\\begin{aligned}\\alpha N&=M^2\\left(\\beta^3+\\sum_{k=1}^{M-1}\\widehat F(k)^2\\widehat F(-2k)\\right),\\\\\n\\sum_{k=1}^{M-1}\\widehat F(k)^2\\widehat F(-2k)&=\\frac\\beta M-\\beta^3.\\end{aligned}$$\n\n若 $M\\ge2/\\beta^2$，则 $\\beta/M\\le\\beta^3/2$，故左侧和的模至少为 $\\beta^3/2$。设 $D_F:=\\max_{1\\le k<M}|\\widehat F(k)|$。\n\n因为 $M$ 为奇数，若 $k\\ne0\\pmod M$，则 $-2k\\ne0\\pmod M$，从而\n\n$$\\begin{aligned}\\frac{\\beta^3}{2}&\\le\\left|\\sum_{k=1}^{M-1}\\widehat F(k)^2\\widehat F(-2k)\\right|\\\\\n&\\le D_F\\sum_{k=1}^{M-1}|\\widehat F(k)|^2\\\\\n&=D_F(\\beta-\\beta^2)\\le D_F\\beta.\\end{aligned}$$\n\n除以 $\\beta>0$，得 $D_F\\ge\\beta^2/2$。\n\n这里也能给出统一规模条件：$M\\le3N$，$\\beta\\ge\\varepsilon/3$；例如 $N\\ge9/\\varepsilon^2$ 足以保证 $M\\ge2/\\beta^2$。此条件仅属于探索性推导，不是后面主线的额外必要假设。\n\n**为什么这个结果不够？** $F$ 在整个 $G$ 中并不是均匀背景：它在 $C$ 外恒为 0。即便 $A$ 在原区间 $I_N$ 中分布很均匀，函数 $\\alpha1_C$ 自身也可能有非零频率成分。$F$ 的大系数可能主要反映区间边界和零填充，不能直接当作 $A$ 在原区间中存在明显密度增量的证据。因此必须减去正确的参照函数，而不是简单地减去群密度 $\\beta$。"
    }
  ],
  "F": [
    {
      "id": "F.1",
      "name": "定义参照函数和平衡函数",
      "text": "$$\\boxed{H:=\\alpha1_C,\\qquad g:=F-H=1_B-\\alpha1_C.}\\tag{F1}$$\n\n$F,H,g$ 全部定义在 $G$ 上，值属于 $\\mathbb R\\subset\\mathbb C$。分段写为\n\n$$g(y)=\\begin{cases}1-\\alpha,&y\\in B,\\\\-\\alpha,&y\\in C\\setminus B,\\\\0,&y\\notin C.\\end{cases}$$\n\n因此 $|g(y)|\\le1$。且\n\n$$\\begin{aligned}\\sum_{y\\in G}g(y)&=|B|(1-\\alpha)-(N-|B|)\\alpha\\\\\n&=|B|-\\alpha N=0.\\end{aligned}$$\n\n所以\n\n$$\\boxed{\\widehat g(0)=0,\\qquad \\sum_{x=1}^{N}g([x]_M)=0.}\\tag{F2}$$\n\n第二式成立是因为 $g$ 在 $C$ 之外为零。\n\n**本质是中心化（centering），不是一般意义下的归一化或标准化。** 类似概率统计的 $X-\\mathbb EX$；在均匀随机选取 $C$ 中一个元素时，$\\mathbb E[F]=\\alpha$。但这里整个 $G$ 中仍须保留正确的支撑区间，不能把 $g$ 写成 $F-\\alpha$ 在整个群上减常数。\n\n示例（仅展示中心化，不要求 AP-free）：$N=10,A=\\{1,3,5,7\\}$，$\\alpha=0.4$。在 $I_N$ 中，示性函数在这四个点为 1，在其余点为 0；平衡函数分别为 $0.6$ 与 $-0.4$。总和 $4\\cdot0.6-6\\cdot0.4=0$，区间外取 0。该例含三项等差数列，不应当作反证集合的例子。"
    },
    {
      "id": "F.2",
      "name": "参照函数的加权计数",
      "text": "因为 $H=\\alpha1_C$，每个乘积含三个 $\\alpha$，所以\n\n$$S(H)=\\alpha^3 S(1_C).$$\n\n这是确定性权重计数，不必称为随机抽样的精确期望；特别是平凡三项重复同一元素时，随机模型的概率与 $\\alpha^3$ 未必相同。\n\n计算整个整数区间 $I_N$ 的三项等差数列数目。公差为零贡献 $N$。固定正整数公差 $d$ 时，要求 $1\\le a\\le N-2d$，故有 $N-2d$ 个起点；当 $d\\le\\lfloor(N-1)/2\\rfloor$ 时才有正贡献。反向排列贡献同样多。因此\n\n$$S(1_C)=N+2\\sum_{d=1}^{\\lfloor(N-1)/2\\rfloor}(N-2d).$$\n\n计算闭式：若 $N=2m$，则求和上限 $m-1$，\n\n$$2m+2\\left[2m(m-1)-2\\frac{(m-1)m}{2}\\right]=2m^2=\\frac{N^2}{2}.$$\n\n若 $N=2m+1$，则求和上限 $m$，\n\n$$2m+1+2\\left[(2m+1)m-2\\frac{m(m+1)}2\\right]=2m^2+2m+1=\\frac{N^2+1}{2}.$$\n\n所以\n\n$$\\boxed{S(1_C)=\\left\\lceil\\frac{N^2}{2}\\right\\rceil,\\qquad S(H)\\ge\\frac{\\alpha^3N^2}{2}.}\\tag{F3}$$\n\n这里是在计算整个区间 $C$，不是在计算 $B$ 或 $A$。"
    },
    {
      "id": "F.3",
      "name": "真实计数与参照计数的差距",
      "text": "根据 D2，AP-free 假设下 $S(F)=\\alpha N$，所以\n\n$$S(H)-S(F)\\ge\\frac{\\alpha^3N^2}{2}-\\alpha N.$$\n\n我们希望 $\\alpha N\\le\\alpha^3N^2/4$。由于 $\\alpha,N>0$，等价于 $N\\ge4/\\alpha^2$。\n\n注意不能把依赖当前集合的 $\\alpha$ 当成独立于 $N$ 的常数。因为固定了 $\\varepsilon$ 且 $\\alpha\\ge\\varepsilon$，所以只要统一要求\n\n$$N\\ge\\frac4{\\varepsilon^2},$$\n\n就自动有 $N\\ge4/\\alpha^2$。于是\n\n$$\\boxed{S(H)-S(F)\\ge\\frac{\\alpha^3N^2}{4},\\qquad |S(F)-S(H)|\\ge\\frac{\\alpha^3N^2}{4}.}\\tag{F4}$$\n\n这个下界表示真实集合只有平凡数列的线性数量，而均匀背景有二次量级的加权计数，因此两者不能非常相似。"
    }
  ],
  "G": [
    {
      "id": "G.1",
      "name": "添项减项：把计数差变成含 $g$ 的项",
      "text": "对任意六个复数 $a,b,c,u,v,w$，有恒等式\n\n$$\\begin{aligned}abc-uvw&=abc-ubc+ubc-uvc+uvc-uvw\\\\&=(a-u)bc+u(b-v)c+uv(c-w).\\end{aligned}$$\n\n固定任意 $y,s\\in G$，把 $(a,b,c)$ 替换为 $(F(y),F(y+s),F(y+2s))$，把 $(u,v,w)$ 替换为对应的 $H$ 值，由 $g=F-H$ 得\n\n$$\\begin{aligned}&F(y)F(y+s)F(y+2s)-H(y)H(y+s)H(y+2s)\\\\&=g(y)F(y+s)F(y+2s)\\\\&\\quad+H(y)g(y+s)F(y+2s)\\\\&\\quad+H(y)H(y+s)g(y+2s).\\end{aligned}$$\n\n对 $y,s\\in G$ 求和即得原计数差。这是严格恒等式，未进行任何估计。右边每项恰含一个 $g$ 因子。"
    },
    {
      "id": "G.2",
      "name": "定义三线性形式 $L$",
      "text": "对任意三个函数 $u,v,w:G\\to\\mathbb C$，定义\n\n$$\\boxed{L(u,v,w):=\\sum_{y,s\\in G}u(y)v(y+s)w(y+2s).}\\tag{G1}$$\n\n由定义 $L(U,U,U)=S(U)$；$L$ 对每一个函数变量分别线性。上一步可写成\n\n$$\\boxed{S(F)-S(H)=L(g,F,F)+L(H,g,F)+L(H,H,g).}\\tag{G2}$$\n\n结合 F4 和三角不等式：\n\n$$\\boxed{\\frac{\\alpha^3N^2}{4}\\le |L(g,F,F)|+|L(H,g,F)|+|L(H,H,g)|.}\\tag{G3}$$"
    },
    {
      "id": "G.3",
      "name": "推导混合函数的傅里叶表达式",
      "text": "任取 $u,v,w:G\\to\\mathbb C$，令 $y=[a]_M,s=[b]_M$，其中 $a,b\\in\\{0,\\ldots,M-1\\}$。\n\n$$\\begin{aligned}u(y)&=\\sum_{k=0}^{M-1}\\widehat u(k)e^{2\\pi ika/M},\\\\v(y+s)&=\\sum_{l=0}^{M-1}\\widehat v(l)e^{2\\pi il(a+b)/M},\\\\w(y+2s)&=\\sum_{j=0}^{M-1}\\widehat w(j)e^{2\\pi ij(a+2b)/M}.\\end{aligned}$$\n\n相乘并对所有 $a,b$ 求和，交换有限和的顺序：\n\n$$\\begin{aligned}L(u,v,w)&=\\sum_{k,l,j=0}^{M-1}\\widehat u(k)\\widehat v(l)\\widehat w(j)\\\\&\\quad\\cdot\\left(\\sum_{a=0}^{M-1}e^{2\\pi i(k+l+j)a/M}\\right)\\\\&\\quad\\cdot\\left(\\sum_{b=0}^{M-1}e^{2\\pi i(l+2j)b/M}\\right).\\end{aligned}$$\n\n由 C1，只有 $k+l+j\\equiv0$ 且 $l+2j\\equiv0\\pmod M$ 的项保留下来。正如 D.2，这等价于标准编号 $k=j$ 以及 $l\\equiv-2j\\pmod M$。两括号均为 $M$。\n\n故\n\n$$\\boxed{L(u,v,w)=M^2\\sum_{j=0}^{M-1}\\widehat u(j)\\widehat v(-2j)\\widehat w(j).}\\tag{G4}$$\n\n取 $u=v=w=F$ 即恢复 D3。这是同一个计数公式的推广，并非全新的傅里叶工具。"
    },
    {
      "id": "G.4",
      "name": "定义最大系数模及两项 Parseval 结果",
      "text": "下文简写 $\\sum_j$ 时，编号均取 $0,\\ldots,M-1$。\n\n$$D:=\\max_{0\\le k\\le M-1}|\\widehat g(k)|.$$\n\n因为 $\\widehat g(0)=0$ 且 $M\\ge3$，也可写作 $D=\\max_{1\\le k<M}|\\widehat g(k)|$。在证明 $D>0$ 前不能断言达到最大值的所有编号都非零；之后才可以。按周期延拓，任意整数编号 $k$ 都有 $|\\widehat g(k)|\\le D$。\n\n对 $F$，由 Parseval：\n\n$$\\sum_{j=0}^{M-1}|\\widehat F(j)|^2=\\frac1M\\sum_{y\\in G}|F(y)|^2=\\frac{|B|}{M}=\\beta.$$\n\n对 $H$，因其在 $C$ 上恒为 $\\alpha$，在外为零，\n\n$$\\sum_{j=0}^{M-1}|\\widehat H(j)|^2=\\frac1M\\sum_{y\\in G}|H(y)|^2=\\frac{N\\alpha^2}{M}=\\alpha\\beta.$$"
    },
    {
      "id": "G.5",
      "name": "为什么 $j\\mapsto-2j\\pmod M$ 是编号的置换？",
      "text": "若标准整数编号 $j_1,j_2$ 满足 $-2j_1\\equiv-2j_2\\pmod M$，则 $M\\mid2(j_1-j_2)$。由于 $\\gcd(2,M)=1$，推出 $M\\mid(j_1-j_2)$，因二者均在 $0,\\ldots,M-1$ 中而得到 $j_1=j_2$。所以该映射单射；有限集合大小均为 $M$，故也是满射。\n\n例如 $M=7$，标准编号 $0,1,2,3,4,5,6$ 依次映到 $0,5,3,1,6,4,2$。\n\n因此对于任意 $U$，有\n\n$$\\sum_{j=0}^{M-1}|\\widehat U(-2j)|^2=\\sum_{j=0}^{M-1}|\\widehat U(j)|^2.$$\n\n这只是换序，并不是每个 $|\\widehat U(-2j)|$ 都等于 $|\\widehat U(j)|$。"
    },
    {
      "id": "G.6",
      "name": "分别估计三个三线性形式",
      "text": "**第一项：** 由 G4、三角不等式、$D$ 的定义和 Cauchy–Schwarz：\n\n$$\\begin{aligned}|L(g,F,F)|&=M^2\\left|\\sum_j\\widehat g(j)\\widehat F(-2j)\\widehat F(j)\\right|\\\\&\\le M^2D\\sum_j|\\widehat F(-2j)||\\widehat F(j)|\\\\&\\le M^2D\\left(\\sum_j|\\widehat F(-2j)|^2\\right)^{1/2}\\left(\\sum_j|\\widehat F(j)|^2\\right)^{1/2}\\\\&=M^2D\\sqrt\\beta\\sqrt\\beta\\\\&=M^2D\\beta.\\end{aligned}$$\n\n这里及以下未另写上下限的频率和 $\\sum_j$ 都表示 $j=0,\\ldots,M-1$。\n\n**第二项：**\n\n$$\\begin{aligned}|L(H,g,F)|&=M^2\\left|\\sum_j\\widehat H(j)\\widehat g(-2j)\\widehat F(j)\\right|\\\\&\\le M^2D\\sum_j|\\widehat H(j)||\\widehat F(j)|\\\\&\\le M^2D\\left(\\sum_j|\\widehat H(j)|^2\\right)^{1/2}\\left(\\sum_j|\\widehat F(j)|^2\\right)^{1/2}\\\\&=M^2D\\sqrt{\\alpha\\beta}\\sqrt\\beta\\\\&=M^2D\\beta\\sqrt\\alpha\\\\&\\le M^2D\\beta.\\end{aligned}$$\n\n最后一步使用 $0<\\alpha\\le1$。\n\n**第三项：**\n\n$$\\begin{aligned}|L(H,H,g)|&=M^2\\left|\\sum_j\\widehat H(j)\\widehat H(-2j)\\widehat g(j)\\right|\\\\&\\le M^2D\\sum_j|\\widehat H(j)||\\widehat H(-2j)|\\\\&\\le M^2D\\left(\\sum_j|\\widehat H(j)|^2\\right)^{1/2}\\left(\\sum_j|\\widehat H(-2j)|^2\\right)^{1/2}\\\\&=M^2D\\alpha\\beta\\\\&\\le M^2D\\beta.\\end{aligned}$$\n\n使用的柯西不等式为 $\\sum_j a_jb_j\\le(\\sum_j a_j^2)^{1/2}(\\sum_j b_j^2)^{1/2}$，这里 $a_j,b_j$ 为各傅里叶系数的模，都是非负实数。"
    },
    {
      "id": "G.7",
      "name": "合并不等式，推出大系数",
      "text": "G3 与三项上界合并，得\n\n$$\\frac{\\alpha^3N^2}{4}\\le 3M^2D\\beta.$$\n\n代入 $\\beta=\\alpha N/M$：\n\n$$\\frac{\\alpha^3N^2}{4}\\le3MD\\alpha N.$$\n\n由于 $\\alpha,N,M>0$，除以 $3M\\alpha N$：\n\n$$D\\ge\\frac{\\alpha^2N}{12M}.$$\n\n又 $M=2N+1\\le3N$（$N\\ge1$），故\n\n$$\\boxed{D\\ge\\frac{\\alpha^2}{36}\\ge\\frac{\\varepsilon^2}{36}>0.}$$\n\n有限个编号的最大值能够取得，且零频率系数为零，所以存在非零标准整数编号 $k_0\\in\\{1,\\ldots,M-1\\}$，满足\n\n$$\\boxed{|\\widehat g(k_0)|\\ge\\frac{\\alpha^2}{36}.}\\tag{G5}$$\n\n到这里完成第一大核心引理：若 $A$ 密度至少 $\\varepsilon$，无非平凡三项等差数列，且 $N\\ge4/\\varepsilon^2$，其平衡函数必有较大的非零傅里叶系数。\n\n注意：此处保留了 $\\beta$ 因子，所以得到 $\\alpha^2/36$，而不是采用更粗的 $\\alpha^3/108$。后续常数全部与 G5 一致。"
    }
  ],
  "H": [
    {
      "id": "H.1",
      "name": "将大傅里叶系数还原为普通整数求和",
      "text": "从此选定一个满足 G5 的 $k_0$，在本轮 $N,A$ 中不再改变。\n\n由 C2：\n\n$$\\widehat g(k_0)=\\frac1M\\sum_{x=0}^{M-1}g([x]_M)e^{-2\\pi ik_0x/M}.$$\n\n因 $g$ 在 $C$ 外为零，而标准代表元中 $C$ 恰好对应 $1,\\ldots,N$，可缩小求和区间：\n\n$$\\widehat g(k_0)=\\frac1M\\sum_{x=1}^{N}g([x]_M)e^{-2\\pi ik_0x/M}.$$\n\n于是\n\n$$\\left|\\sum_{x=1}^{N}g([x]_M)e^{-2\\pi ik_0x/M}\\right|\\ge\\frac{\\alpha^2M}{36}\\ge\\frac{\\varepsilon^2N}{18}.$$\n\n最后一步用 $M\\ge2N$ 及 $\\alpha\\ge\\varepsilon$。\n\n定义固定常数及本轮的频率参数：\n\n$$\\boxed{\\delta:=\\frac{\\varepsilon^2}{18},\\qquad\\theta:=\\frac{k_0}{M},\\qquad z_x:=e^{-2\\pi i\\theta x}\\quad(x\\in I_N).}\\tag{H1}$$\n\n其中 $\\delta$ 仅依赖 $\\varepsilon$，与 $N,A$ 无关；$\\theta$ 依赖选定的 $k_0,M$，不能任意改变。$z_x$ 是模为 1 的复数。\n\n把普通和与加权和放在一起比较：\n\n$$\\boxed{\\sum_{x=1}^{N}g([x]_M)=0,\\qquad\\left|\\sum_{x=1}^{N}g([x]_M)z_x\\right|\\ge\\delta N.}\\tag{H2}$$\n\n这两个式子均成立在原整数区间，而不是一个随便选的频率或子集上。"
    },
    {
      "id": "H.2",
      "name": "相关性的意义，以及为什么要找特殊公差",
      "text": "普通和为零，说明正负偏差相互抵消；加权和有线性量级的下界，说明 $g$ 与该复指数波存在相关性。这里不能简单断言它具有精确的周期或某个特定奇偶模式，只能断言这种非零 Fourier 相关性。\n\n独立示例：令 $(a_1,a_2,a_3,a_4)=(1/2,-1/2,1/2,-1/2)$，普通和为 0。乘 $(-1)^x=e^{-\\pi ix}$ 后，四项都等于 $-1/2$，和为 $-2$，模为 2。乘单位复数只改变方向、不改变模。此例仅为直觉，并非宣称该频率恰好是本证明奇数模群中的一个频率。\n\n对任意非空整数子集 $P\\subseteq I_N$，根据 F1，\n\n$$\\sum_{x\\in P}g([x]_M)=|A\\cap P|-\\alpha|P|=|P|\\left(\\frac{|A\\cap P|}{|P|}-\\alpha\\right).$$\n\n如果这个普通和显著为正，就得到局部密度增量。我们的目标不是仅找任意子集（取 $A$ 自身当然有密度 1），而是找一个足够长的**整数等差数列** $P$，因为它重新编号后可以保持 AP-free 性质，进而迭代。\n\n若在某条 $P$ 上 $z_x$ 恒等于模为 1 的常数 $c$，则\n\n$$\\left|\\sum_{x\\in P}g([x]_M)z_x\\right|=\\left|c\\sum_{x\\in P}g([x]_M)\\right|=\\left|\\sum_{x\\in P}g([x]_M)\\right|.$$\n\n一般无法使它完全相同，但只要足够接近即可。对正整数 $q$，要求 $x,x+q\\in I_N$ 时，\n\n$$z_{x+q}=z_xe^{-2\\pi i\\theta q},\\qquad \\frac{z_{x+q}}{z_x}=e^{-2\\pi i\\theta q}.$$\n\n若 $q\\theta=p$ 为整数，比例为 1；若 $q\\theta$ 很接近整数 $p$，比例就很接近 1。这解释了为何寻找公差 $q$，而不是试图修改已经确定的频率 $\\theta$。\n\n例如，假设 $\\theta=0.21$，连续整数每步旋转 $75.6^\\circ$（顺时针）；若选 $q=5$，则 $q\\theta=1.05$，每步转 $378^\\circ$，等效只旋转 $18^\\circ$。这个示意并不要求 $\\theta=0.21$ 来自当前集合；实际 $\\theta=k_0/M$ 始终受限。"
    },
    {
      "id": "H.3",
      "name": "狄利克雷逼近定理（抽屉原理版本）",
      "text": "定理：\n\n$$\\boxed{\\forall\\theta\\in\\mathbb R\\ \\forall Q\\in\\mathbb N^+\\ \\exists p\\in\\mathbb Z\\ \\exists q\\in\\{1,\\ldots,Q\\}:\\quad |q\\theta-p|<\\frac1Q.}\\tag{H3}$$\n\n量词顺序：先给定 $\\theta,Q$，再找 $p,q$。在这个独立定理中对所有实数 $\\theta$ 成立，并不意味着在 Roth 定理里可以自由改变已确定的 $\\theta=k_0/M$。能够自主选择的是 $Q$，再由定理保证 $p,q$ 存在。\n\n**严格证明：** 任意给定 $\\theta\\in\\mathbb R,Q\\in\\mathbb N^+$。定义小数部分 $\\{t\\}:=t-\\lfloor t\\rfloor\\in[0,1)$。考虑 $Q+1$ 个带编号的数\n\n$$\\{0\\theta\\},\\{\\theta\\},\\ldots,\\{Q\\theta\\}.$$\n\n注意这里可以有相同的数值，但编号不同，依然有 $Q+1$ 个对象。将 $[0,1)$ 划分成 $Q$ 个两两不交的半开区间\n\n$$\\left[\\frac{h}{Q},\\frac{h+1}{Q}\\right),\\quad h=0,\\ldots,Q-1.$$\n\n由抽屉原理，存在两个整数编号 $0\\le r<s\\le Q$，使 $\\{r\\theta\\},\\{s\\theta\\}$ 在同一区间。该区间为半开区间、长度 $1/Q$，所以两数距离严格小于 $1/Q$：\n\n$$|\\{s\\theta\\}-\\{r\\theta\\}|<\\frac1Q.$$\n\n按定义展开：\n\n$$\\begin{aligned}|\\{s\\theta\\}-\\{r\\theta\\}|&=|s\\theta-\\lfloor s\\theta\\rfloor-r\\theta+\\lfloor r\\theta\\rfloor|\\\\&=|(s-r)\\theta-(\\lfloor s\\theta\\rfloor-\\lfloor r\\theta\\rfloor)|.\\end{aligned}$$\n\n令 $q:=s-r$，$p:=\\lfloor s\\theta\\rfloor-\\lfloor r\\theta\\rfloor$，显然 $1\\le q\\le Q$，$p\\in\\mathbb Z$。代回即得 H3，证毕。\n\n具体例：$\\theta=0.37,Q=5$，六个小数部分为 $0,0.37,0.74,0.11,0.48,0.85$。编号 0 和 3 落在 $[0,0.2)$，取 $q=3,p=1$，得到 $|3\\cdot0.37-1|=0.11<0.2$。此例只说明抽屉原理的应用。"
    },
    {
      "id": "H.4",
      "name": "应用定理，控制沿等差数列的累计相位变化",
      "text": "现在回到 Roth 定理，已确定 $\\theta$，主动选取\n\n$$\\boxed{Q:=\\lfloor\\sqrt N\\rfloor.}$$\n\nH3 保证存在整数 $p,q$，满足 $1\\le q\\le Q$ 及 $|q\\theta-p|<1/Q$。选定一组这样的 $p,q$；本轮不再任意更换。\n\n任取整数 $x\\in I_N$ 和非负整数 $j$，要求 $x+jq\\in I_N$。由指数性质及 $e^{2\\pi ijp}=1$（$j,p$ 均为整数）：\n\n$$\\begin{aligned}z_{x+jq}&=e^{-2\\pi i\\theta(x+jq)}\\\\&=z_xe^{-2\\pi ijq\\theta}\\\\&=z_xe^{-2\\pi ijq\\theta}e^{2\\pi ijp}\\\\&=z_xe^{-2\\pi ij(q\\theta-p)}.\\end{aligned}$$\n\n因此\n\n$$|z_{x+jq}-z_x|=|z_x|\\,|e^{-2\\pi ij(q\\theta-p)}-1|=|e^{-2\\pi ij(q\\theta-p)}-1|.$$\n\n对任意实数 $t$，\n\n$$\\begin{aligned}|e^{it}-1|&=\\sqrt{(\\cos t-1)^2+\\sin^2 t}\\\\&=\\sqrt{2-2\\cos t}\\\\&=2|\\sin(t/2)|\\le|t|.\\end{aligned}$$\n\n其中 $|\\sin u|\\le|u|$ 可由中值定理（$\\sin u-\\sin0=u\\cos\\xi$）得到。代入实数 $t=-2\\pi j(q\\theta-p)$（注意不含虚数单位 $i$），得\n\n$$\\begin{aligned}|z_{x+jq}-z_x|&\\le2\\pi j|q\\theta-p|\\\\&\\le\\frac{2\\pi j}{Q}.\\end{aligned}$$\n\n即\n\n$$\\boxed{|z_{x+jq}-z_x|\\le\\frac{2\\pi j}{Q}.}\\tag{H4}$$\n\n当 $j=0$ 时双方为 0，所以用弱不等式统一表述；对 $j>0$ 还可写出严格的上界。这里的距离是复平面弦长，而非未取模的角度。"
    }
  ],
  "I": [
    {
      "id": "I.1",
      "name": "选择允许误差及等差数列长度",
      "text": "原始相关性下界为 $\\delta N$。后面希望近似误差不超过 $\\delta N/8$，所以主动要求同一段内复指数与首项的距离不超过 $\\delta/8$；8 并非定理给出的特殊数值，只是方便留余量。\n\n由 H4，只需 $2\\pi j/Q\\le\\delta/8$，即 $j\\le\\delta Q/(16\\pi)$。由于 $16\\pi<100$，选取\n\n$$\\boxed{\\ell=\\ell(N):=\\left\\lfloor\\frac{\\delta Q}{100}\\right\\rfloor=\\left\\lfloor\\frac{\\delta\\lfloor\\sqrt N\\rfloor}{100}\\right\\rfloor.}\\tag{I1}$$\n\n100 同样只是方便的保守常数。要求统一的初始规模条件\n\n$$N\\ge\\left\\lceil\\frac{100}{\\delta}\\right\\rceil^2.$$\n\n于是 $Q\\ge\\lceil100/\\delta\\rceil$，从而 $\\delta Q/100\\ge1$，$\\ell\\ge1$。此条件仅依赖 $\\varepsilon$。\n\n任取整数 $a,j$，$0\\le j\\le\\ell-1$ 且 $a,a+jq\\in I_N$，则\n\n$$\\begin{aligned}|z_{a+jq}-z_a|&\\le\\frac{2\\pi j}{Q}\\\\&\\le\\frac{2\\pi\\ell}{Q}\\\\&\\le\\frac{2\\pi\\delta}{100}\\\\&\\le\\frac\\delta8.\\end{aligned}$$\n\n即在任意一条长度至多 $\\ell$、公差为 $q$、完整包含于 $I_N$ 的等差数列上，$z_x$ 近似于该段首项处的值。"
    },
    {
      "id": "I.2",
      "name": "为什么选 $Q=\\lfloor\\sqrt N\\rfloor$？",
      "text": "公差 $q\\le Q$，长度 $\\ell\\le\\delta Q/100$。故\n\n$$\\boxed{q\\ell\\le\\frac{\\delta Q^2}{100}\\le\\frac{\\delta N}{100}.}\\tag{I2}$$\n\n每条长度 $\\ell$ 的等差数列的首末项跨度为 $(\\ell-1)q\\le q\\ell$。后面更重要的是用 I2 控制所有剩余段元素的总数。\n\n同时因为 $\\delta>0$ 固定，函数 $\\ell(N)$ 随正整数 $N$ 单调不减，并满足\n\n$$\\boxed{\\lim_{N\\to\\infty}\\ell(N)=+\\infty.}\\tag{I3}$$\n\n所以在最终确定初始阈值时，可以保证新长度满足下一轮所需条件。注意不是在一轮已经给定 $N$ 后还能随意改变 $N$。"
    },
    {
      "id": "I.3",
      "name": "按模 $q$ 的余数分类",
      "text": "用 $R_r$ 区分余数类和整数区间。对于 $r\\in\\{1,\\ldots,q\\}$，定义\n\n$$R_r:=\\{x\\in I_N:x\\equiv r\\pmod q\\}.$$\n\n其中 $r=q$ 表示余数 0。因为 $q\\le Q\\le N$，这些余数类非空。它们两两不交并覆盖 $I_N$，且 $R_r=\\{r,r+q,r+2q,\\ldots\\}\\cap I_N$，是一条普通整数等差数列。\n\n例：$N=20,q=3$ 时，\n\n$$\\begin{aligned}R_1&=\\{1,4,7,10,13,16,19\\},\\\\R_2&=\\{2,5,8,11,14,17,20\\},\\\\R_3&=\\{3,6,9,12,15,18\\}.\\end{aligned}$$"
    },
    {
      "id": "I.4",
      "name": "把每个余数类再切成完整段和剩余段",
      "text": "由带余除法，存在唯一非负整数 $m_r,b_r$ 使 $|R_r|=m_r\\ell+b_r$ 且 $0\\le b_r<\\ell$。按照从小到大的顺序，把 $R_r$ 切成 $m_r$ 个长度恰为 $\\ell$ 的完整段；若 $b_r>0$，再保留一个长度为 $b_r$ 的剩余段。\n\n若想写出每个段的精确定义：完整段为 $\\{r+(h\\ell+j)q:0\\le j<\\ell\\}$，其中整数 $h=0,\\ldots,m_r-1$；非空剩余段为 $\\{r+(m_r\\ell+j)q:0\\le j<b_r\\}$，其中 $j$ 都为整数。带余除法保证这些段不重不漏。\n\n例如（仅示意切分方式，$N=20,q=3,\\ell=3$ 不必满足理论参数公式）：\n\n```text\nR1: [1,4,7]   [10,13,16]  [19]\nR2: [2,5,8]   [11,14,17]  [20]\nR3: [3,6,9]   [12,15,18]\n      完整段       完整段     剩余段\n```\n\n令 $\\mathcal P$ 为所有非空完整段和剩余段组成的有限集合族。$P\\in\\mathcal P$ 是一个集合（普通整数等差数列），$x\\in P$ 才是整数。令 $\\mathcal P_{\\rm full}:=\\{P\\in\\mathcal P:|P|=\\ell\\}$，$\\mathcal P_{\\rm rem}:=\\{P\\in\\mathcal P:|P|<\\ell\\}$。\n\n由划分定义：\n\n$$\\boxed{I_N=\\bigsqcup_{P\\in\\mathcal P}P,\\qquad\\sum_{P\\in\\mathcal P}|P|=N,\\qquad1\\le|P|\\le\\ell.}\\tag{I4}$$\n\n符号 $\\bigsqcup$ 表示不交并。不能在这一阶段就直接丢掉剩余段，否则对原始全区间的求和重写不再是恒等式。"
    },
    {
      "id": "I.5",
      "name": "划分的两个重要性质",
      "text": "对任意 $P\\in\\mathcal P$，定义首项 $a_P:=\\min P$。任意 $x\\in P$ 可表示成 $x=a_P+jq$，其中整数 $0\\le j\\le|P|-1\\le\\ell-1$。由 I.1：\n\n$$\\boxed{\\forall P\\in\\mathcal P\\ \\forall x\\in P:\\quad |z_x-z_{a_P}|\\le\\frac\\delta8.}\\tag{I5}$$\n\n只要求同一段内部接近，**不同段的首项复指数不一定相近**。\n\n每个余数类至多有一个剩余段，长度严格小于 $\\ell$，所以\n\n$$\\boxed{\\sum_{P\\in\\mathcal P_{\\rm rem}}|P|\\le q\\ell\\le\\frac{\\delta N}{100}.}\\tag{I6}$$\n\n前面同时控制 $q$ 与 $\\ell$ 的原因，就是为了不让短剩余段占掉过多偏差信息。"
    }
  ],
  "J": [
    {
      "id": "J.1",
      "name": "从全区间求和到逐段求和",
      "text": "由 I4 的不交划分，H2 中的加权和严格等于\n\n$$\\sum_{x=1}^{N}g([x]_M)z_x=\\sum_{P\\in\\mathcal P}\\sum_{x\\in P}g([x]_M)z_x.$$\n\n这里没有近似，求和只被重新组织。"
    },
    {
      "id": "J.2",
      "name": "每一段的近似误差",
      "text": "对固定的 $P\\in\\mathcal P$，令所有 $z_x$ 近似由首项 $z_{a_P}$ 代替。精确误差为\n\n$$\\sum_{x\\in P}g([x]_M)z_x-z_{a_P}\\sum_{x\\in P}g([x]_M)=\\sum_{x\\in P}g([x]_M)(z_x-z_{a_P}).$$\n\n取模、利用三角不等式、$|g([x]_M)|\\le1$ 和 I5：\n\n$$\\begin{aligned}\\left|\\sum_{x\\in P}g([x]_M)(z_x-z_{a_P})\\right|&\\le\\sum_{x\\in P}|g([x]_M)||z_x-z_{a_P}|\\\\&\\le\\sum_{x\\in P}\\frac\\delta8\\\\&=\\frac{\\delta|P|}{8}.\\end{aligned}$$\n\n所以每段误差至多为长度的 $\\delta/8$ 倍。"
    },
    {
      "id": "J.3",
      "name": "总误差",
      "text": "定义两个复数（与前面任意函数符号 $U$ 区分，这是局部新定义）：\n\n$$U:=\\sum_{x=1}^{N}g([x]_M)z_x,\\qquad V:=\\sum_{P\\in\\mathcal P}z_{a_P}\\sum_{x\\in P}g([x]_M).$$\n\n$U$ 是替换前的原加权和，$V$ 是逐段替换后的和。再利用三角不等式及 I4：\n\n$$\\begin{aligned}|U-V|&=\\left|\\sum_{P\\in\\mathcal P}\\sum_{x\\in P}g([x]_M)(z_x-z_{a_P})\\right|\\\\&\\le\\sum_{P\\in\\mathcal P}\\left|\\sum_{x\\in P}g([x]_M)(z_x-z_{a_P})\\right|\\\\&\\le\\frac\\delta8\\sum_{P\\in\\mathcal P}|P|\\\\&=\\frac{\\delta N}{8}.\\end{aligned}$$\n\n因此\n\n$$\\boxed{|U-V|\\le\\frac{\\delta N}{8}.}\\tag{J1}$$"
    },
    {
      "id": "J.4",
      "name": "原来的大加权和没有被误差破坏",
      "text": "H2 给出 $|U|\\ge\\delta N$。由 $U=V+(U-V)$ 及三角不等式，$|U|\\le|V|+|U-V|$，故\n\n$$|V|\\ge|U|-|U-V|\\ge\\delta N-\\frac{\\delta N}{8}=\\frac78\\delta N.$$\n\n代回 $V$ 的定义，再用三角不等式及 $|z_{a_P}|=1$：\n\n$$\\begin{aligned}\\frac78\\delta N&\\le\\left|\\sum_{P\\in\\mathcal P}z_{a_P}\\sum_{x\\in P}g([x]_M)\\right|\\\\&\\le\\sum_{P\\in\\mathcal P}|z_{a_P}|\\left|\\sum_{x\\in P}g([x]_M)\\right|\\\\&=\\sum_{P\\in\\mathcal P}\\left|\\sum_{x\\in P}g([x]_M)\\right|.\\end{aligned}$$\n\n最终得到\n\n$$\\boxed{\\sum_{P\\in\\mathcal P}\\left|\\sum_{x\\in P}g([x]_M)\\right|\\ge\\frac78\\delta N.}\\tag{J2}$$\n\n这个式子已经完全没有复指数因子了。从这里起只研究普通整数集合的密度。\n\n另外，从 F2 及 I4 可知\n\n$$\\boxed{\\sum_{P\\in\\mathcal P}\\sum_{x\\in P}g([x]_M)=0.}\\tag{J3}$$\n\nJ2 是各段先取模再求和；J3 是不取模直接求和，绝不能混淆两者。"
    }
  ],
  "K": [
    {
      "id": "K.1",
      "name": "局部偏差的定义及其密度意义",
      "text": "对任意 $P\\in\\mathcal P$，定义实数\n\n$$h(P):=\\sum_{x\\in P}g([x]_M).$$\n\n由于 $P\\subseteq I_N$，对于 $x\\in P$ 有 $g([x]_M)=1_A(x)-\\alpha$。所以\n\n$$\\begin{aligned}h(P)&=\\sum_{x\\in P}(1_A(x)-\\alpha)\\\\&=|A\\cap P|-\\alpha|P|\\\\&=|P|\\left(\\frac{|A\\cap P|}{|P|}-\\alpha\\right).\\end{aligned}$$\n\n这里 $1_A$ 是普通整数上的示性函数，也就是 B.1 的 $f$；$1_A(x)=F([x]_M)$ 对 $x\\in I_N$ 成立。\n\n因为 $P$ 非空，局部密度与整体密度的差正是\n\n$$\\boxed{\\frac{h(P)}{|P|}=\\frac{|A\\cap P|}{|P|}-\\alpha.}\\tag{K1}$$\n\n$h(P)>0$ 表示这一段的密度比原密度高，$h(P)<0$ 表示比原密度低。J2、J3 变成\n\n$$\\boxed{\\sum_{P\\in\\mathcal P}|h(P)|\\ge\\frac78\\delta N,\\qquad\\sum_{P\\in\\mathcal P}h(P)=0.}\\tag{K2}$$"
    },
    {
      "id": "K.2",
      "name": "正负偏差总量相等，且都很大",
      "text": "定义两个非负实数：\n\n$$T_+:=\\sum_{\\substack{P\\in\\mathcal P\\\\h(P)>0}}h(P),\\qquad T_-:=-\\sum_{\\substack{P\\in\\mathcal P\\\\h(P)<0}}h(P).$$\n\n零偏差段贡献为零，因此 K2 等价于\n\n$$T_+-T_-=0,\\qquad T_++T_-\\ge\\frac78\\delta N.$$\n\n由第一个式子得 $T_+=T_-$，代入第二个式子，得 $2T_+\\ge7\\delta N/8$。所以\n\n$$\\boxed{T_+=T_-\\ge\\frac7{16}\\delta N.}\\tag{K3}$$\n\n这说明不是只有负偏差大；总和为零迫使正偏差的总量同样大。"
    },
    {
      "id": "K.3",
      "name": "排除短剩余段",
      "text": "仅知道有正偏差仍然不够，因为高密度可能集中在极短的剩余段中，无法用于迭代。因此需要之前 I6 对剩余段规模的估计。\n\n对任意 $P$，由 $|g([x]_M)|\\le1$ 得\n\n$$|h(P)|\\le\\sum_{x\\in P}|g([x]_M)|\\le|P|.$$\n\n于是所有剩余段的正偏差之和至多为\n\n$$\\sum_{\\substack{P\\in\\mathcal P_{\\rm rem}\\\\h(P)>0}}h(P)\\le\\sum_{P\\in\\mathcal P_{\\rm rem}}|P|\\le\\frac{\\delta N}{100}.$$\n\n定义有正偏差的完整段组成的集合族\n\n$$\\mathcal P_+:=\\{P\\in\\mathcal P_{\\rm full}:h(P)>0\\}.$$\n\n从 K3 的全部正偏差中减去剩余段的正偏差，得到\n\n$$\\begin{aligned}\\sum_{P\\in\\mathcal P_+}h(P)&\\ge\\frac7{16}\\delta N-\\frac{\\delta N}{100}\\\\&=\\frac{171}{400}\\delta N\\\\&\\ge\\frac{\\delta N}{4}.\\end{aligned}$$\n\n因此\n\n$$\\boxed{\\sum_{P\\in\\mathcal P_+}h(P)\\ge\\frac{\\delta N}{4}.}\\tag{K4}$$\n\n特别地，右边严格为正，所以 $\\mathcal P_+$ 非空。只在此阶段排除剩余段；此前计算总误差时已经保留了它们。"
    },
    {
      "id": "K.4",
      "name": "加权平均推出一条密度更高的完整段",
      "text": "因为这些段互不相交并包含于 $I_N$，\n\n$$\\sum_{P\\in\\mathcal P_+}|P|\\le N.$$\n\n假设每一个 $P\\in\\mathcal P_+$ 都满足 $h(P)/|P|<\\delta/4$，则 $h(P)<(\\delta/4)|P|$。由于 $\\mathcal P_+$ 有限且非空，对所有这些严格不等式求和：\n\n$$\\sum_{P\\in\\mathcal P_+}h(P)<\\frac\\delta4\\sum_{P\\in\\mathcal P_+}|P|\\le\\frac{\\delta N}4,$$\n\n与 K4 矛盾。因此存在 $P\\in\\mathcal P_+$，满足\n\n$$\\frac{h(P)}{|P|}\\ge\\frac\\delta4.$$\n\n结合 K1，得\n\n$$\\boxed{\\frac{|A\\cap P|}{|P|}\\ge\\alpha+\\frac\\delta4=\\alpha+\\frac{\\varepsilon^2}{72}.}\\tag{K5}$$\n\n此处得到的是**密度的绝对增量**，不是把原密度乘以 $1+\\varepsilon^2/72$，也不是集合元素数目的增量。新集合元素数量可能减少，但相对于新区间的比例增加。"
    },
    {
      "id": "K.5",
      "name": "将整个核心结论陈述为一个引理",
      "text": "固定 $\\varepsilon\\in(0,1]$，令\n\n$$\\delta=\\frac{\\varepsilon^2}{18},\\qquad c=\\frac\\delta4=\\frac{\\varepsilon^2}{72},\\qquad \\ell(N)=\\left\\lfloor\\frac{\\delta\\lfloor\\sqrt N\\rfloor}{100}\\right\\rfloor.$$\n\n令一次密度增量所需的统一规模阈值为\n\n$$K_0:=\\max\\left\\{1,\\left\\lceil\\frac4{\\varepsilon^2}\\right\\rceil,\\left\\lceil\\frac{100}{\\delta}\\right\\rceil^2\\right\\}.$$\n\n**密度增量引理：** 对所有 $N\\ge K_0$ 及 $A\\subseteq I_N$，若 $A$ 的密度 $\\alpha\\ge\\varepsilon$ 且 AP-free，则存在一条包含于 $I_N$ 的普通整数等差数列 $P$，其公差 $q\\ge1$，长度恰为 $\\ell(N)$，且\n\n$$\\frac{|A\\cap P|}{|P|}\\ge\\alpha+c.$$\n\n$K_0,c,\\ell(\\cdot)$ 的定义均仅依赖 $\\varepsilon$（长度函数另以 $N$ 为自变量）。不同轮次找到的频率、公差、等差数列都可以不同，但 $c$ 与规模控制统一不变。\n\n至此完成密度增量。证明 Roth 定理还需要处理重新编号、保持 AP-free、以及区间缩短的迭代问题。"
    }
  ],
  "L": [
    {
      "id": "L.1",
      "name": "将等差数列重新变成连续整数区间",
      "text": "由 K5 找到\n\n$$P=\\{a,a+q,\\ldots,a+(\\ell-1)q\\}\\subseteq I_N,$$\n\n其中 $a=\\min P$、$q\\in\\mathbb N^+$、$\\ell=\\ell(N)$。\n\n定义双射\n\n$$\\phi:I_\\ell\\to P,\\qquad\\phi(j):=a+(j-1)q.$$\n\n因为 $q>0$，若 $\\phi(j_1)=\\phi(j_2)$ 则 $q(j_1-j_2)=0$，故 $j_1=j_2$（单射）；$P$ 的定义又保证其每一个元素都是某个 $j\\in I_\\ell$ 的像（满射）。\n\n定义新的整数集合\n\n$$A':=\\{j\\in I_\\ell:\\phi(j)\\in A\\}=\\phi^{-1}(A\\cap P).$$\n\n由双射，$|A'|=|A\\cap P|$，新密度为\n\n$$\\boxed{\\alpha':=\\frac{|A'|}{\\ell}=\\frac{|A\\cap P|}{|P|}\\ge\\alpha+c.}\\tag{L1}$$"
    },
    {
      "id": "L.2",
      "name": "证明重新编号不产生非平凡三项等差数列",
      "text": "假设 $A'$ 中有 $j,j+d,j+2d$，其中 $d\\in\\mathbb N^+$，则通过 $\\phi$ 映射回去，得到\n\n$$\\begin{aligned}\\phi(j)&=a+(j-1)q,\\\\\\phi(j+d)&=a+(j-1)q+dq,\\\\\\phi(j+2d)&=a+(j-1)q+2dq.\\end{aligned}$$\n\n它们均属于 $A\\cap P\\subseteq A$，且公差为 $dq>0$，构成非平凡三项等差数列，违背 AP-free 假设。\n\n因此 $A'$ 仍然 AP-free。这正是必须选取等差数列而不是任意子集的根本原因。\n\n本轮发生的变化：\n\n| 项目 | 原对象 | 新对象 |\n|---|---|---|\n| 区间 | $I_N$ | $I_{\\ell(N)}$ |\n| 集合 | $A$ | $A'$ |\n| 长度 | $N$ | $\\ell(N)$ |\n| 密度 | $\\alpha$ | $\\alpha'\\ge\\alpha+c$ |\n| 非平凡三项等差数列 | 无 | 仍然无 |\n\n在同一个密度下界 $\\varepsilon$ 下，新密度自动 $\\alpha'\\ge\\alpha\\ge\\varepsilon$。因此只要新长度仍达到 $K_0$，便可再应用同一个引理。"
    },
    {
      "id": "L.3",
      "name": "迭代次数：密度终将超过 1",
      "text": "令初始集合 $A_0:=A$，初始长度 $N_0^{\\rm init}:=N$，初始密度 $\\alpha_0:=|A_0|/N$。（这里用上标 init 与定理最终阈值 $N_0(\\varepsilon)$ 区分。）\n\n只要规模条件允许，依次迭代得到 $A_i\\subseteq I_{N_i}$，其中 $N_i$ 为第 $i$ 轮新区间长度（记 $N_0=N_0^{\\rm init}$ 仅限 L.3–L.4 的迭代记号），并且\n\n$$N_{i+1}=\\ell(N_i),\\qquad\\alpha_{i+1}\\ge\\alpha_i+c,\\qquad A_{i+1}\\text{ 仍 AP-free}.$$\n\n由归纳法，经过 $t$ 次后：\n\n$$\\boxed{\\alpha_t\\ge\\alpha_0+tc\\ge\\varepsilon+tc.}\\tag{L2}$$\n\n对任意正整数 $i$，集合 $A_i\\subseteq I_{N_i}$ 的密度至多为 1。选取一个只依赖 $\\varepsilon$ 的正整数\n\n$$t:=\\left\\lfloor\\frac{1-\\varepsilon}{c}\\right\\rfloor+1.$$\n\n则 $t>(1-\\varepsilon)/c$，从而 $\\varepsilon+tc>1$，L2 与密度上限矛盾。\n\n这一步仍需证明可以执行足够多轮；不能以密度超过 1 的形式直接跳过长度条件。"
    },
    {
      "id": "L.4",
      "name": "最后的严谨性问题：如何保证连续迭代 $t$ 次？",
      "text": "由 I3，$\\ell(N)$ 单调不减且 $\\ell(N)\\to\\infty$。$\\varepsilon,\\delta,c,t,K_0$ 已由给定密度下界确定。\n\n递归选择正整数 $K_1,\\ldots,K_t$，使每个 $j=1,\\ldots,t$ 满足\n\n$$K_j\\ge K_0,\\qquad\\ell(K_j)\\ge K_{j-1}.$$\n\n这些整数存在，因为 $\\ell(N)\\to\\infty$。若希望完全显式，可采用\n\n$$\\boxed{K_j:=\\max\\left\\{K_0,\\left\\lceil\\frac{100K_{j-1}}\\delta\\right\\rceil^2\\right\\}.}\\tag{L3}$$\n\n验证：若 $N\\ge K_j$，则 $\\lfloor\\sqrt N\\rfloor\\ge\\lceil100K_{j-1}/\\delta\\rceil$，故 $\\delta\\lfloor\\sqrt N\\rfloor/100\\ge K_{j-1}$。因 $K_{j-1}$ 为整数，取整后仍有 $\\ell(N)\\ge K_{j-1}$。\n\n现在事先把原区间长度要求为 $N\\ge K_t$。则第一次迭代前 $N\\ge K_0$，可以应用引理；第一次迭代后长度 $N_1=\\ell(N)\\ge K_{t-1}$。依次归纳：若第 $i$ 轮前的长度 $N_i\\ge K_{t-i}$（$0\\le i<t$），则 $N_i\\ge K_0$，允许再应用一次引理，并得到 $N_{i+1}\\ge K_{t-i-1}$。所有中间密度保持至少 $\\varepsilon$，所有集合仍 AP-free。\n\n所以至少能进行 $t$ 次（如果更早出现密度矛盾，证明已经完成），最终有 $N_t\\ge K_0\\ge1$，并由 L2 得 $\\alpha_t>1$，矛盾。\n\n令 Roth 定理的阈值 $N_0(\\varepsilon):=K_t$。它仅依赖 $\\varepsilon$，不依赖具体集合 $A$，从而有限版的所有量词均已得到保证。\n\n$$\\boxed{\\text{Roth 定理得证。}\\quad\\square}$$\n\n有限版推出无限版的论证已在 A.3 完成。这里构造的阈值只用于证明存在性，不代表 Roth 的原始定量界或已知最优界。"
    }
  ],
  "M": [
    {
      "id": "M.1",
      "name": "一页公式总表",
      "text": "| 步骤 | 核心结果 |\n|---|---|\n| 密度 | $\\alpha=\\vert A\\vert /N\\ge\\varepsilon>0$，$M=2N+1$，$\\beta=\\alpha N/M$ |\n| 傅里叶系数 | $\\widehat U(k)=M^{-1}\\sum_{x=0}^{M-1}U([x]_M)e^{-2\\pi ikx/M}$ |\n| 反演 | $U(y)=\\sum_{k=0}^{M-1}\\widehat U(k)\\varphi_k(y)$ |\n| Parseval | $\\sum_k\\vert \\widehat U(k)\\vert ^2=M^{-1}\\sum_{y\\in G}\\vert U(y)\\vert ^2$ |\n| 实际计数 | $S(F)=\\vert A\\vert +2T(A)=\\alpha N$（AP-free 时） |\n| Fourier 计数 | $S(F)=M^2\\sum_k\\widehat F(k)^2\\widehat F(-2k)$ |\n| 平衡函数 | $g=F-\\alpha1_C$，$\\sum_{x=1}^Ng([x]_M)=0$，$\\widehat g(0)=0$，$\\vert g\\vert \\le1$ |\n| 参照计数 | $S(H)=\\alpha^3\\lceil N^2/2\\rceil$ |\n| 计数差下界 | $S(H)-S(F)\\ge\\alpha^3N^2/4$ |\n| 三线性计数 | $L(u,v,w)=M^2\\sum_j\\widehat u(j)\\widehat v(-2j)\\widehat w(j)$ |\n| 三线性分解 | $S(F)-S(H)=L(g,F,F)+L(H,g,F)+L(H,H,g)$ |\n| Parseval 特例 | $\\sum_k\\vert \\widehat F(k)\\vert ^2=\\beta$，$\\sum_k\\vert \\widehat H(k)\\vert ^2=\\alpha\\beta$ |\n| 计数差上界 | $\\alpha^3N^2/4\\le3M^2D\\beta$，$D=\\max_k\\vert \\widehat g(k)\\vert $ |\n| 大傅里叶系数 | 存在 $k_0\\ne0$，$\\vert \\widehat g(k_0)\\vert \\ge\\alpha^2/36$ |\n| 相关性 | $\\delta=\\varepsilon^2/18$，$\\theta=k_0/M$，$z_x=e^{-2\\pi i\\theta x}$，$\\vert \\sum_{x=1}^Ng([x]_M)z_x\\vert \\ge\\delta N$ |\n| 狄利克雷逼近 | $Q=\\lfloor\\sqrt N\\rfloor$，$1\\le q\\le Q$，$\\vert q\\theta-p\\vert <1/Q$ |\n| 相位距离 | $\\vert z_{x+jq}-z_x\\vert \\le2\\pi j/Q$ |\n| 长度选择 | $\\ell(N)=\\lfloor\\delta Q/100\\rfloor$，$\\ell(N)\\to\\infty$ |\n| 段内近似 | $\\vert z_x-z_{a_P}\\vert \\le\\delta/8$ |\n| 剩余段规模 | $\\sum_{P\\in\\mathcal P_{\\rm rem}}\\vert P\\vert \\le q\\ell\\le\\delta N/100$ |\n| 不交划分 | $I_N=\\bigsqcup_{P\\in\\mathcal P}P$，$\\sum_P\\vert P\\vert =N$ |\n| 总误差 | $\\vert U-V\\vert \\le\\delta N/8$，$\\vert V\\vert \\ge7\\delta N/8$ |\n| 去掉复指数 | $\\sum_P\\vert h(P)\\vert \\ge7\\delta N/8$，$\\sum_Ph(P)=0$ |\n| 正偏差 | $T_+=T_-\\ge7\\delta N/16$ |\n| 完整段正偏差 | $\\sum_{P\\in\\mathcal P_+}h(P)\\ge\\delta N/4$ |\n| 密度增量 | $\\vert A\\cap P\\vert /\\vert P\\vert \\ge\\alpha+c$，$c=\\delta/4=\\varepsilon^2/72$ |\n| 重新编号 | $\\phi(j)=a+(j-1)q$，$A'=\\phi^{-1}(A\\cap P)$ 仍 AP-free |\n| 迭代 | $\\alpha_t\\ge\\alpha_0+tc\\ge\\varepsilon+tc>1$ |\n| 统一阈值 | $K_j\\ge K_0$，$\\ell(K_j)\\ge K_{j-1}$，初始 $N\\ge K_t$ |"
    },
    {
      "id": "M.2",
      "name": "符号表及依赖关系",
      "text": "| 符号 | 含义、范围与依赖 |\n|---|---|\n| $\\varepsilon$ | 预先固定的密度下界，$0<\\varepsilon\\le1$ |\n| $N,A$ | 本轮给定的长度与整数子集，$A\\subseteq I_N$ |\n| $I_N$ | 整数区间 $\\{1,\\ldots,N\\}$ |\n| $\\alpha$ | 当前实际密度，依赖 $A,N$；迭代时变化 |\n| $M,G$ | $M=2N+1$；$G=\\mathbb Z/M\\mathbb Z$ |\n| $[x]_M$ | 群元素；$x$ 是整数代表元 |\n| $B,C$ | 分别是 $A,I_N$ 在 $G$ 中的像 |\n| $f,F$ | 整数上的 $1_A$、群上的 $1_B$ |\n| $\\beta$ | $\\vert B\\vert /M$，群密度，不等于原密度 $\\alpha$ |\n| $\\mathcal V$ | 群上复值函数空间，维数 $M$ |\n| $\\varphi_k$ | 复指数基函数，整数频率编号 $k$ |\n| $\\widehat U(k)$ | 函数 $U$ 的 Fourier 系数；周期为 $M$ |\n| $S(U)$ | 未归一化三项计数形式 |\n| $T(A)$ | 普通整数中正公差的非平凡三项等差数列个数 |\n| $H,g$ | $H=\\alpha1_C$；$g=F-H$ |\n| $L(u,v,w)$ | 未归一化三线性求和形式 |\n| $D$ | $g$ 的最大 Fourier 系数模 |\n| $k_0$ | 由大系数引理选定的非零频率编号 |\n| $\\theta$ | $k_0/M$，本轮固定，但依赖本轮集合与频率；不是自由变量 |\n| $\\delta,c$ | $\\varepsilon^2/18,\\varepsilon^2/72$，全证明固定 |\n| $z_x$ | $e^{-2\\pi i\\theta x}$，对整数 $x\\in I_N$ 定义 |\n| $Q$ | 自主选取的整数 $\\lfloor\\sqrt N\\rfloor$ |\n| $p,q$ | 由狄利克雷逼近定理选出；$p\\in\\mathbb Z$，$1\\le q\\le Q$ |\n| $\\ell$ | $\\ell(N)=\\lfloor\\delta Q/100\\rfloor$，新区间长度，不依赖具体频率 |\n| $R_r$ | 模 $q$ 的余数类，$r=q$ 表示余数零 |\n| $m_r,b_r$ | $\\vert R_r\\vert =m_r\\ell+b_r$ 中的商和余数 |\n| $\\mathcal P$ | 全区间的等差数列段集合族，包括剩余段 |\n| $P,a_P$ | 一个非空段及其首项 $a_P=\\min P$ |\n| $\\mathcal P_{\\rm full},\\mathcal P_{\\rm rem}$ | 完整段与剩余段集合族 |\n| $U,V$ | J 节中局部定义的两个复数（不是函数空间） |\n| $h(P)$ | 该段的未归一化实数偏差 |\n| $T_+,T_-$ | 正偏差、负偏差绝对总量（非负） |\n| $\\mathcal P_+$ | 正偏差的完整段集合族 |\n| $\\phi,A'$ | 双射 $I_\\ell\\to P$ 与重新编号后的整数集合 |\n| $K_0,K_j,t$ | 统一规模阈值、递归阈值及迭代次数，仅依赖 $\\varepsilon$ |\n\n依赖顺序：\n\n```text\nε → δ,c,K0,t,长度函数 ℓ(·),各级阈值 Kj\n给定 N,A → M,G,α,β,B,C,F,H,g\n给定 g → 选定非零 k0 → θ → z_x\n给定 N → Q；给定 θ,Q → 选定 p,q\n给定 N,δ → ℓ；给定 N,q,ℓ → 划分 P 集合族\n给定 A 与划分 → h(P) → 找到某个密度更高的完整段 P\n给定 P,A → A' 及新区间长度 ℓ(N)\n```"
    }
  ]
};
