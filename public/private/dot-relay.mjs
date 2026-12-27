const space = document.querySelector("[data-private-space]");
const open = document.querySelector("[data-dot-open]");
const box = document.createElement("dialog");
box.id = "dot-relay";
box.setAttribute("aria-labelledby","dr-title");
box.innerHTML = `<style>
#dot-relay{color-scheme:dark;background:#111d2a;color:#eff7ff;border:1px solid #405365;border-radius:20px;width:min(540px,94vw);max-height:90dvh;padding:24px;box-sizing:border-box;font:15px/1.6 system-ui}
#dot-relay::backdrop{background:#030910aa}
#dot-relay h2{font:600 23px/1.4 system-ui;margin:0;color:inherit}
#dot-relay header,#dot-relay section{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#dot-relay label{display:block;margin:13px 0 8px}
#dot-relay input,#dot-relay textarea{box-sizing:border-box;display:block;background:#091421;color:inherit;border:1px solid #42566a;border-radius:9px;width:100%;padding:10px;font:inherit;margin-top:4px}
#dot-relay button{background:#213449;color:inherit;border:1px solid #43576d;padding:8px 13px;border-radius:20px;font:inherit;cursor:pointer}
#dot-relay button:disabled{opacity:.5}
#dot-relay button[data-id=connect],#dot-relay button[data-id=preview]{background:#9be6d4;color:#092733}
#dot-relay small,#dot-relay summary{color:#adbfce;font-size:13px}
#dot-relay summary{cursor:pointer}
#dot-relay output{display:block;margin:14px 0;color:#9be6d4;overflow-wrap:anywhere}
#dot-relay pre{white-space:pre-wrap;font:13px/1.8 system-ui;overflow-wrap:anywhere;max-height:150px;overflow:auto}
#dot-relay [hidden]{display:none!important}
@media(prefers-color-scheme:light){#dot-relay{background:#f6f9fc;color:#152c40;color-scheme:light}#dot-relay input,#dot-relay textarea,#dot-relay button{background:#fff;border-color:#b3c6d6}#dot-relay small,#dot-relay summary,#dot-relay output{color:#27645e}}
</style>
<header><h2 id="dr-title">Dot 邮件中转</h2><button data-id="close">关闭</button></header>
<small>Google 云端每分钟检查 · 本机可加速 · 北京时间统计</small>
<div data-id="setup">
<label>Apps Script 部署网址<input data-id="url" type="url" placeholder="https://script.google.com/macros/s/…/exec"></label>
<label>管理密钥<input data-id="key" type="password" autocomplete="off" placeholder="64 位密钥，关闭窗口后清除"></label>
<section><button data-id="connect">连接中转</button></section>
<details><summary>首次配置</summary>运行 install 后，在脚本项目设置的脚本属性中复制 ADMIN_KEY，并部署为网络应用。不要在这里填写 Gmail 密码。网址仅保存在当前浏览器。</details>
</div>
<output role="status" data-id="notice"></output>
<div data-id="controls" hidden>
<small data-id="stats"></small>
<label>Dot 收信地址<input type="email" data-id="dot"></label>
<label>白名单邮箱<textarea rows="2" data-id="users" placeholder="仅限本人控制的邮箱，逗号或换行分隔"></textarea></label>
<small>保存时从新邮件开始。预览不会发信。自动模式会以你的身份转交正文及普通附件，并回传匹配的回复。</small>
<section style="margin:14px 0"><button data-id="preview">保存并预览</button><button data-id="live">自动转发…</button><button data-id="off">暂停</button></section>
<section><button data-id="refresh">刷新记录</button><button data-id="boost">开启 10 秒加速</button></section>
<pre data-id="log"></pre></div>`;
document.body.append(box);
const el = id => box.querySelector('[data-id="'+id+'"]');
const hex = b => Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");
const enc = new TextEncoder();
async function sign(key,text) {
  const k = await crypto.subtle.importKey("raw",enc.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",k,enc.encode(text)));
}
let rev, timer, controller, busy=false;
const notice = msg=>el("notice").textContent=msg;
function stop() {
  clearInterval(timer); timer=null; el("boost").textContent="开启 10 秒加速";
}
function reset() {
  controller?.abort();stop();
  for(const k of ["key","dot","users"]) el(k).value="";
  for(const k of ["stats","log","notice"]) el(k).textContent="";
  el("setup").hidden=false;el("controls").hidden=true;
}
open.onclick=()=>{if(!space.hidden){el("url").value=localStorage.getItem("dot-url")||"";box.showModal();}};
el("close").onclick=()=>box.close();
box.onclose=reset;
new MutationObserver(()=>{if(space.hidden)box.close();}).observe(space,{attributes:true,attributeFilter:["hidden"]});
window.addEventListener("pagehide",()=>{box.close();reset();});
async function call(op,mode) {
  if(busy){ if(op!=="tick")notice("正在同步，请稍后重试"); return; }
  busy=true;
  controller=new AbortController();
  const {signal}=controller;
  try {
    const id=el("url").value.trim().match(/^https:\/\/script\.google\.com\/macros\/s\/(AKfy[\w-]{30,180})\/exec$/)?.[1];
    let key=el("key").value.trim();
    if(!id||!/^[0-9a-f]{64}$/.test(key))throw Error("请检查网址和管理密钥");
    const req={op,ts:Date.now()};
    if(op==="save"){
      const users=el("users").value.toLowerCase().split(/[,，;；\s]+/).filter(Boolean);
      const dot=el("dot").value.trim().toLowerCase();
      if(mode==="live"&&!confirm("允许将 "+users.join(", ")+" 的新邮件和附件发送给 "+dot+"，并将回复转回对应邮箱？Dot 可能按你的权限执行指令，请只添加本人控制的地址。"))return;
      Object.assign(req,{rev,mode,dot,users});
    }
    if(op==="tick")key=await sign(key,"dot-tick");
    const data=JSON.stringify(req),mac=await sign(key,data);
    if(op!=="tick")notice("正在连接…");
    const r=await fetch("/api/private/dot-relay",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,mac,data}),signal});
    const x=await r.json();
    if(signal.aborted)return;
    if(r.status===401){box.close();return;}
    if(!r.ok||!x.mode)throw Error(x.error||"未连接");
    const time=t=>new Date(t).toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
    if(op!=="tick"){
      rev=x.rev;el("setup").hidden=true;el("controls").hidden=false;
      localStorage.setItem("dot-url",el("url").value.trim());
      el("dot").value=x.dot;el("users").value=x.users.join(", ");
      el("stats").textContent=x.me+" · 今日发送尝试 "+x.count+" / 80";
      el("log").textContent=x.log.map(([t,v])=>time(t)+"  "+v).join("\n")||"暂无转发记录";
    }
    if(x.mode==="off")stop();
    notice(({live:"自动转发",preview:"仅预览",off:"已暂停"})[x.mode]+" · "+(x.last?"上次检查 "+time(x.last):"等待检查")+" "+(x.error||""));
  }catch(e){if(!signal.aborted){stop();notice(e.message);}}
  finally{busy=false;}
}
el("connect").onclick=el("refresh").onclick=()=>call("status");
for(const mode of ["off","preview","live"])el(mode).onclick=()=>call("save",mode);
el("boost").onclick=()=>{
  if(timer)return stop();
  timer=setInterval(()=>call("tick"),10000);
  el("boost").textContent="停止本机加速";
  call("tick");
};
