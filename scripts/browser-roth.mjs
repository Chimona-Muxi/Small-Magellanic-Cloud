// Pass a Playwright Page. No dependencies are loaded by the lesson.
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
    // Drive exactly one interval tick at a time, including the 600 ms setting.
    await q.addInitScript(()=>{
      const timers=new Map();let counter=0;
      window.setInterval=(fn,delay)=>{timers.set(++counter,{fn,delay});return counter;};
      window.clearInterval=id=>timers.delete(id);
      window.tick=()=>[...timers.values()].forEach(t=>t.fn());
      window.registered=()=>[...timers.values()].map(t=>t.delay);
    });
    await q.goto(url);
    await q.waitForSelector("[data-unit]");
    await q.evaluate(()=>document.fonts.ready);
    await q.waitForTimeout(120);
    const result=await q.evaluate(async()=>{
      const all=(s,el=document)=>[...el.querySelectorAll(s)];
      const find=id=>document.getElementById(id);
      const must=(v,label)=>{if(!v)throw Error(label);};
      const select=(el,val)=>{
        el.value=String(val);el.dispatchEvent(new Event(el.type==="range"?"input":"change",{bubbles:true}));
      };
      const key=k=>document.body.dispatchEvent(new KeyboardEvent("keydown",{key:k,bubbles:true,cancelable:true}));
      const visible=e=>!!(e?.getClientRects().length&&getComputedStyle(e).visibility==="visible");
      const valid=(el,id)=>{
        must(!el.querySelector(".katex-error,.math-error"),"KaTeX "+id);
        const html=el.querySelector(".katex-display .katex-html");
        must(visible(html)&&html.textContent.trim()&&!/\\(begin|frac|sum|widehat|end|boxed|quad)|@@|;;/.test(html.textContent),"formula "+id);
        return html.textContent;
      };
      const units={},labs={},source={},blocks={},overflow=[];
      const players=all("[data-unit]");
      must(players.length===45&&all("section").length===49,"outline");
      must(new Set(all("[id]").map(e=>e.id)).size===all("[id]").length,"duplicate ids");
      must(all('a[href^="#"]').every(a=>find(a.hash.slice(1))),"missing target");
      select(find("speed"),600);
      for(const el of players){
        const id=el.dataset.unit;
        const frames=all(".frame",el),idx=()=>+el.dataset.index;
        const btn=action=>el.querySelector('[data-action="'+action+'"]');
        const click=k=>btn(k).click();
        el.scrollIntoView({block:"start"});
        click("reset");
        const h=el.offsetHeight;
        const before=players.map(e=>e.dataset.index).join();
        click("prev");must(idx()===0&&btn("prev").disabled,id+" first");
        key("ArrowRight");must(idx()===1,id+" key forward "+idx());
        key("ArrowLeft");must(idx()===0,id+" key back");
        click("next");click("prev");must(!idx(),id+" buttons");
        const seen=[];
        for(const [i,f] of frames.entries()){
          must(idx()===i&&all('.frame[aria-hidden=false]',el).length===1,id+" visibility "+i);
          const tex=valid(f,f.dataset.step);
          must(seen.at(-1)!==tex&&Math.abs(el.offsetHeight-h)<=1,id+" change "+i);
          seen.push(tex);
          if(i===1){
            key("a");must(visible(el.querySelector(".source"))&&frames.every(visible),id+" expand");
            key("a");must(idx()===i&&!visible(el.querySelector(".source")),id+" restore");
          }
          click("next");
        }
        must(idx()===frames.length-1&&btn("next").disabled&&btn("play").disabled,id+" last");
        click("reset");click("last");must(idx()===frames.length-1,id+" skip");
        click("reset");key(" ");window.tick();key(" ");window.tick();
        must(idx()===1&&!window.registered().length,id+" pause");
        click("play");click("prev");must(!window.registered().length&&!idx(),id+" manual");
        click("play");click("full");must(!window.registered().length,id+" expansion stop");click("full");
        click("play");find("track").firstElementChild.click();must(!window.registered().length,id+" jump");
        click("play");must(window.registered().join()==="600",id+" speed");
        for(let i=0;i<=frames.length;i++)window.tick();
        must(idx()===frames.length-1&&!window.registered().length,id+" autoplay");
        click("reset");must(players.map(e=>e.dataset.index).join()===before,id+" independent");
        units[id]=frames.length;
      }
      for(const chapter of all("article")){
        const button=chapter.querySelector(".chapter-toggle");
        button.click();must(all(".source",chapter).every(visible),"chapter "+chapter.id);
        button.click();must(all(".source",chapter).every(e=>!visible(e)),"collapse "+chapter.id);
      }
      find("readAll").click();
      for(const link of all(".number")){
        const tag=link.hash.slice(1);
        must(find(tag)===link.parentElement&&visible(find(tag)),tag);
      }
      for(const s of all("section")){
        const id=s.dataset.id;
        source[id]=all("[data-original]",s).map(e=>{valid(e,e.dataset.original);return e.dataset.original;});
        blocks[id]=all("[data-block]",s).map(e=>{must(visible(e)&&e.textContent.trim(),"prose "+e.dataset.block);return e.dataset.block;}).length;
        for(const f of all(".frame",s))valid(f,f.dataset.step);
        for(const e of all(".equation .scroll",s))if(e.scrollWidth>e.clientWidth+3)overflow.push(e.closest(".frame")?.dataset.step||e.parentElement.dataset.original);
      }
      must(Object.values(source).flat().length===136&&Object.values(blocks).reduce((a,b)=>a+b)===384,"source");
      find("collapse").click();
      for(const d of all(".example")){
        const id=d.closest("section").dataset.id;
        d.open=true;d.dispatchEvent(new Event("toggle"));
        const lab=d.querySelector(".lab");
        const check=()=>must(visible(lab)&&lab.innerText.trim()&&!/undefined|NaN|Infinity/.test(lab.innerHTML),"lab "+id);
        check();
        const initial=lab.innerText+" "+lab.querySelector("svg")?.innerHTML;
        const control=lab.querySelector('[data-select="re"]')||lab.querySelector('input[type=range],select');
        if(control){
          const val=control.value;
          const selector='[data-select="'+control.dataset.select+'"]';
          if(control.type==="range")select(control,control.max);
          else select(control,control.options[(control.selectedIndex+1)%control.options.length].value);
          check();must(initial!==lab.innerText+" "+lab.querySelector("svg")?.innerHTML,id+" unchanged");
          select(lab.querySelector(selector),val);
        }else{
          const b=lab.querySelector('button[aria-pressed=false]'),key=b.dataset.x?('[data-x="'+b.dataset.x+'"]'):('[data-val="'+lab.querySelector("button[aria-pressed=true]").dataset.val+'"]');
          b.click();check();must(initial!==lab.innerText+" "+lab.querySelector("svg")?.innerHTML,id+" unchanged");
          lab.querySelector(key).click();
        }
        const u=d.closest("section").querySelector("[data-unit]");
        if(u){
          const next=u.querySelector('[data-action="next"]');
          const seen=new Set([lab.innerHTML]);
          while(!next.disabled){next.click();check();seen.add(lab.innerHTML);}
          must(seen.size>1,"no numerical link "+id);
          u.querySelector('[data-action="reset"]').click();
        }
        labs[id]=true;
        d.open=false;
      }
      const by=id=>find(id).querySelector(".example");
      const show=id=>{const d=by(id);d.open=true;d.dispatchEvent(new Event("toggle"));return d;};
      const b=show("B.1"),f=show("F.1");
      b.querySelector('[data-x="1"]').click();
      must(f.querySelector('[data-x="1"]').ariaPressed==="false"&&b.innerText.includes("F([1]) = 0"),"BF sync");
      b.querySelector('[data-x="1"]').click();b.open=f.open=false;
      const j=show("J.3"),k=show("K.4"),l=show("L.1"),h=show("H.4");
      const toggle=x=>j.querySelector('[data-x="'+x+'"]').click();
      const initial=j.innerText;
      for(const x of [1,2,4,6,7,8,9,10,12,19])toggle(x);
      must(h.innerText.includes("未选相位")&&k.innerText.includes("无正偏差")&&j.innerText.includes("差之和 ≈ 0"),"empty");
      for(let x=1;x<=20;x++)toggle(x);
      must(h.innerText.includes("未选相位")&&k.innerText.includes("无正偏差"),"full");
      for(const x of [3,5,11,13,14,15,16,17,18,20])toggle(x);
      must(j.innerText===initial,"restore set");
      select(j.querySelector('[data-select="q"]'),8);select(j.querySelector('[data-select="len"]'),10);
      must(k.innerText.includes("没有完整段")&&l.innerText.includes("没有完整段"),"no full");
      select(j.querySelector('[data-select="len"]'),3);
      j.querySelector('[data-set="auto"][data-val="1"]').click();
      must(k.innerText.includes("采用实际逼近公差"),"sync");
      const old=j.innerText;
      j.querySelector("select").focus();
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));
      must(j.innerText===old&&!players.some(p=>+p.dataset.index),"input keyboard");
      find("more").click();must(find("reader").open&&all("#appendices details").length===2,"reader");
      find("reader").close();
      must(!all(".math-error,.katex-error").length,"errors");
      must(document.documentElement.scrollWidth===innerWidth,"overflow");
      return {units,labs,source,blocks,overflow,font:document.fonts.check("20px KaTeX_Main"),width:innerWidth};
    });
    return {result,errors,requests:requests.length};
  }finally{if(offline)await q.context().setOffline(false);await q.close();}
}
