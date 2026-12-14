// Playwright browser acceptance. Browser automation is a development-only dependency.
export async function verify(page,url,width=1366,height=768,theme="light"){
  const q=await page.context().newPage(),errors=[],requests=[];
  const offline=url.startsWith("file:");
  q.on("pageerror",e=>errors.push(e.message));
  q.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  q.on("requestfailed",r=>errors.push(r.url()));
  q.on("request",r=>{if(!r.url().startsWith("data:"))requests.push(r.url());});
  try{
    await q.setViewportSize({width,height});
    await q.emulateMedia({colorScheme:theme,reducedMotion:"reduce"});
    if(offline)await q.context().setOffline(true);
    else await q.route("**/*",r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort());
    await q.goto(url);
    await q.waitForSelector("section");
    await q.evaluate(()=>document.fonts.ready);
    await q.waitForTimeout(180);
    const result=await q.evaluate(()=>{
      const all=(s,el=document)=>[...el.querySelectorAll(s)];
      const find=id=>document.getElementById(id);
      const must=(v,label)=>{if(!v)throw Error(label);};
      const visible=e=>!!(e?.getClientRects().length&&getComputedStyle(e).visibility==="visible");
      const labs={},units={},source={},blocks={},overflow=[],extras={},checks=[];
      const lab=id=>document.querySelector('[data-lab="'+id+'"]');
      const txt=id=>lab(id).innerText;
      const ctl=(id,k)=>lab(id).querySelector('[data-key="'+k+'"]');
      const set=(id,k,v)=>{
        const el=ctl(id,k);
        el.value=v;el.dispatchEvent(new Event(el.type==="range"?"input":"change",{bubbles:true}));
      };
      const click=(id,k,v)=>lab(id).querySelector('[data-key="'+k+'"][data-v="'+v+'"]').dispatchEvent(new MouseEvent("click",{bubbles:true}));
      const test=(label,value)=>{must(value,label);checks.push(label);};
      const validate=(el,id)=>{
        for(const e of all(el.matches(".equation")?".scroll":".equation .scroll",el)){
          const html=e.querySelector(".katex-html");
          must(visible(html)&&html.textContent.trim()&&!/\\(begin|frac|sum|widehat|end|boxed|quad)|@@|;;/.test(html.textContent),id+" math");
          if(e.scrollWidth>e.clientWidth+3)overflow.push(id);
        }
      };
      // This entire census precedes the first click, including optional summaries.
      test("continuous",all("section").length===49&&!all(".source,.optional[open],.chapter-toggle").length);
      const end=find("outlook");
      test("outlook",end.previousElementSibling.id==="L"&&end.nextElementSibling.id==="M"
        &&end.querySelector("h2").textContent==="从三项等差数列到更广阔的数学世界"
        &&all("figure",end).length===1&&all("figure strong",end).length===4
        &&all(".equation",end).length===2&&!all("button,details,input",end).length
        &&["Roth","Szemerédi","Furstenberg","Green–Tao"].every(name=>end.innerText.includes(name))
        &&end.scrollWidth===end.clientWidth);
      validate(end,"outlook");
      test("ids",new Set(all("[id]").map(e=>e.id)).size===all("[id]").length&&all('a[href^="#"]').every(a=>find(a.hash.slice(1))));
      for(const s of all("section")){
        const id=s.dataset.id;
        blocks[id]=all("[data-block]",s).map((el,i)=>{
          must(visible(el)&&!el.closest("details")&&el.textContent.trim()&&el.dataset.block===id+"/"+i,id+" body "+i);
          validate(el,id);return el.dataset.block;
        }).length;
        source[id]=all("[data-original]",s).map(el=>el.dataset.original);
        extras[id]=all(":scope > .supplement",s).length;
        all(":scope > .supplement",s).forEach(el=>{must(visible(el),id+" supplement");validate(el,id);});
      }
      test("original",Object.values(source).flat().length===136&&Object.values(blocks).reduce((a,b)=>a+b)===384&&all(".number").length===37);
      test("bridges",extras["D.2"]===3&&extras["G.3"]===4&&extras["G.1"]===1&&extras["G.2"]===1);
      test("quantifiers",find("A.2").querySelectorAll('[data-original="A.2/1"] .katex-display').length===1);
      test("three-estimates",all("[data-original]",find("G.6")).length===3);
      for(const e of all("[data-lab]")){
        must(visible(e)&&e.innerText.trim()&&!/NaN|Infinity|undefined/.test(e.innerHTML),e.dataset.lab);
        labs[e.dataset.lab]=true;
      }
      test("no-errors",!all(".math-error,.katex-error").length&&document.documentElement.scrollWidth===innerWidth);
      test("reading-keys",document.body.dispatchEvent(new KeyboardEvent("keydown",{key:" ",cancelable:true,bubbles:true})));
      test("opening",txt("challenge").includes("10/30")&&txt("challenge").includes("T(A) = 0"));
      for(const n of [5,10,20,30]){
        set("challenge","N",n);
        must(txt("challenge").includes("T(A) = 0"),"preset "+n);
        click("challenge","preset",0);
        for(let j=1;j<=n;j++)click("challenge","number",j);
        test("full-"+n,txt("challenge").includes("T(A) = "+Math.floor((n-1)**2/4))&&all(".conflict",lab("challenge")).length===n);
        click("challenge","preset",1);
      }
      test("density",all("svg",lab("density")).length===3&&txt("density").includes("平方数")&&txt("density").includes("上密度"));
      test("local",txt("local").includes("5/5"));
      set("ring","x",22);
      test("ring",txt("ring").includes("-20")&&txt("ring").includes("22"));
      test("wrap",txt("wrap").includes("绕回")&&txt("wrap").includes("11"));
      set("character","k",0);test("character",lab("character").textContent.includes("×7"));set("character","k",2);
      test("multiplicity",lab("roots").textContent.includes("×2"));
      set("roots","m",0);test("same",txt("roots").includes("之和为 6"));
      set("roots","n",4);test("partial",txt("roots").includes("前 4 项"));
      const energy=txt("energy");
      set("transform","re",3);set("transform","im",2);set("transform","freq",-2);
      test("dft",txt("transform").includes("Û(-2) = Û(3)")&&energy!==txt("energy"));
      set("count","s",0);test("count",txt("count").includes("零公差")&&txt("count").includes("= 7"));
      test("sieve",["343","49","7"].every((a,j)=>all("svg",lab("filter"))[j].textContent.endsWith(a)));
      const before=txt("spectrum");set("curve","beta",25);
      test("beta",txt("curve").includes("M ≥ 32")&&txt("curve").includes("0.03125")&&txt("spectrum")===before);
      test("center",txt("balance").includes("5/21")&&all("tr",lab("balance")).every(r=>r.children.length===22));
      click("spectrum","ten",3);
      test("full-interval",txt("spectrum").includes("、0。")&&txt("balance").includes("10/10")&&txt("count").includes("= 50"));
      click("balance","ten",2);test("legacy",txt("balance").includes("0.6")&&txt("balance").includes("-0.4"));
      click("balance","ten",1);click("ring","small",1);
      test("small-sync",["balance","spectrum","count","ring"].every(id=>txt(id).includes("4/21")));
      set("interval","interval",9);test("odd",txt("interval").includes("41"));
      test("size",txt("scale").includes("400"));set("scale","eps",2);must(txt("scale").includes("100"),"size change");
      test("permutation",all("path",lab("permute")).map(e=>(Number(e.getAttribute("d").split("L")[1].split(" ")[0])-58)/80).join()==="0,5,3,1,6,4,2");
      test("weights",lab("weights").textContent.includes("−2")||lab("weights").textContent.includes("-2"));
      test("phases",["75.6°","18°"].every(a=>lab("phases").textContent.includes(a)));
      set("phases","phaseQ",2);must(lab("phases").textContent.includes("151.2°"),"phase change");
      test("rational1",txt("bins").includes("r = 0，s = 3")&&txt("bins").includes("11/100"));
      click("bins","ratio",1);
      test("rational2",txt("bins").includes("r = 0，s = 8，q = 8，p = 3")&&txt("bins").includes("1/21"));
      const prev=txt("chord");
      set("bins","Q",3);test("isolated",all(".bins > div",lab("bins")).length===3&&txt("chord")===prev);
      set("chord","j",0);test("chord",txt("chord").includes("弦长 ≈ 0"));
      test("tails",txt("partition").includes("短尾 2 点")&&txt("partition").includes("19，20"));
      test("vectors",all("svg",lab("vectors")).length===2&&txt("vectors").includes("1,4,7"));
      test("UV",txt("errors").includes("6.01863")&&txt("errors").includes("6.48911"));
      test("budget",txt("budget").includes("7δN/8"));
      test("signed",txt("deviation").includes("Σh = 0")&&txt("tails").includes("正贡献 0.5"));
      click("deviation","part",1);
      test("segment-sync",txt("vectors").includes("10,13,16")&&txt("tails").includes("10,13,16"));
      click("tails","exclude",1);test("tail-loss",txt("tails").includes("剩 2.5")&&lab("tails").querySelectorAll('g[opacity="0.22"]').length===2);
      click("affine","affine",2);test("affine",all(".paired-point",lab("affine")).length===2);
      const base=txt("errors");
      set("partition","q",4);set("partition","len",5);
      test("partition-sync",txt("errors")!==base&&txt("tails").includes("短尾正贡献 0"));
      set("partition","q",8);set("partition","len",10);must(txt("affine").includes("没有完整段"),"no complete segment");
      set("partition","q",3);set("partition","len",3);click("partition","auto",1);
      test("Dirichlet",txt("deviation").includes("抽屉公差 1"));
      for(const j of [1,2,4,6,7,8,9,10,12,19])click("partition","big",j);
      test("degenerate",txt("chord").includes("未选")&&txt("tails").includes("没有正偏差")&&txt("errors").includes("未选相位"));
      test("stairs",all("svg",lab("stairs")).length===2&&txt("stairs").includes("矛盾"));
      set("stairs","e",1);set("stairs","round",0);
      test("levels",txt("levels").includes("6481")&&txt("stairs").includes("≤ 1"));
      set("stairs","round",6481);must(txt("stairs").includes("7201/7200"),"strict threshold");
      test("stable",!all("[data-lab]").some(el=>/undefined|Infinity|NaN/.test(el.innerHTML))&&document.documentElement.scrollWidth===innerWidth);
      return {blocks,source,extras,overflow,units,labs,checks,width:innerWidth,font:document.fonts.check("20px KaTeX_Main")};
    });
    const press=key=>q.keyboard.press(key);
    for(const id of ["D.2","G.1"]){
      const unit=q.locator('[data-unit="'+id+'"]'),idx=()=>unit.getAttribute("data-index");
      const btn=k=>unit.locator('[data-action="'+k+'"]');
      const click=k=>btn(k).evaluate(e=>e.click());
      await q.locator('[id="'+id+'"] summary').click();
      await unit.evaluate(e=>e.scrollIntoView({block:"center"}));
      await unit.evaluate(e=>e.closest("details").querySelector("summary").blur());
      if(!await btn("prev").isDisabled())throw Error(id+" first");
      await press("ArrowRight");if(await idx()!=="1")throw Error(id+" keyboard "+await idx());
      await press("ArrowLeft");if(await idx()!=="0")throw Error(id+" back");
      await click("next");await click("full");
      const frames=await unit.evaluate(u=>[...u.querySelectorAll(".frame")].map(f=>{
        if(f.offsetHeight===0||getComputedStyle(f).visibility==="hidden"||[...f.querySelectorAll(".scroll")].some(x=>x.scrollWidth>x.clientWidth+3))throw Error(f.dataset.step+" visibility/overflow");
        return f.querySelector(".katex-html").textContent;
      }));
      if(new Set(frames).size!==4)throw Error(id+" duplicate");
      await click("full");if(await idx()!=="1")throw Error(id+" restore");
      await click("last");if(await idx()!=="3"||!await btn("next").isDisabled())throw Error(id+" end");
      await click("reset");await click("play");await q.waitForTimeout(1050);await click("play");
      await q.waitForTimeout(960);if(await idx()!=="1")throw Error(id+" pause");
      await click("play");await q.waitForTimeout(1950);
      if(await idx()!=="3"||await btn("play").textContent()!=="播放")throw Error(id+" stop");
      await click("reset");result.units[id]=frames.length;
      await unit.evaluate(el=>el.closest("details").open=false);
    }
    await q.locator("#more").click();
    if(!await q.locator("#reader").isVisible()||await q.locator("#appendices details").count()!==2)throw Error("M");
    await press("Escape");await q.evaluate(()=>document.activeElement.blur());
    await press("f");await q.waitForTimeout(200);
    if(!await q.evaluate(()=>!!document.fullscreenElement))throw Error("fullscreen");
    await press("Escape");await q.waitForTimeout(150);
    if(await q.evaluate(()=>!!document.fullscreenElement))throw Error("exit fullscreen");
    for(const a of await q.locator("#track a").all()){
      await a.click();if(!q.url().endsWith("#"+await a.innerText()))throw Error("nav");
    }
    await q.locator('a[href="#G5"].cite').first().evaluate(e=>e.click());
    if(!q.url().endsWith("#G5"))throw Error("reference");
    await q.goBack();if(!q.url().endsWith("#L"))throw Error("history");
    result.checks.push("M","fullscreen","navigation","history");
    return {result,errors,requests:requests.length};
  }finally{if(offline)await q.context().setOffline(false);await q.close();}
}
