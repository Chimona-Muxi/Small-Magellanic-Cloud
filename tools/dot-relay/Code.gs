// Dot Relay - standalone Apps Script. Run install once as the mailbox owner.
// Read ADMIN_KEY privately in Project settings > Script properties after installation.
function install() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('ADMIN_KEY')) p.setProperty('ADMIN_KEY',(Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,''));
  if (!p.getProperty('state')) p.setProperty('state', JSON.stringify({
    mode:'off', dot:'', users:[], last:0, log:[], date:'', count:0, rev:0, since:0
  }));
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='minute'))
    ScriptApp.newTrigger('minute').timeBased().everyMinutes(1).create();
}
function minute() { handle_({op:'clock'}); }
function sign_(key,data) {
  return Utilities.computeHmacSha256Signature(data,key,Utilities.Charset.UTF_8)
    .map(n=>('0'+(n&255).toString(16)).slice(-2)).join('');
}
function doPost(e) {
  let result={error:'签名无效或请求已过期'};
  try {
    const {data,mac}=JSON.parse(e.postData.contents);
    const p=PropertiesService.getScriptProperties(), key=p.getProperty('ADMIN_KEY');
    if (!/^[a-f0-9]{64}$/.test(key||'') || typeof data!=='string' || data.length>4096 || !/^[a-f0-9]{64}$/.test(String(mac))) throw Error();
    const x=JSON.parse(data);
    if (!['status','save','tick'].includes(x.op) || !Number.isSafeInteger(x.ts) || Math.abs(Date.now()-x.ts)>90000) throw Error();
    const expected=sign_(x.op==='tick'?sign_(key,'dot-tick'):key,data);
    let diff=0;
    for(let i=0;i<64;i++) diff|=mac.charCodeAt(i)^expected.charCodeAt(i);
    if (!diff) result=handle_(x);
  } catch (_) {}
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}
function handle_(x) {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(3000)) return {error:'队列正在处理，请稍后重试'};
  try {
    const p=PropertiesService.getScriptProperties(), s=JSON.parse(p.getProperty('state'));
    if (!s) return {error:'请先运行 install'};
    const now=Date.now(), me=Session.getEffectiveUser().getEmail().toLowerCase();
    const save=()=>p.setProperty('state',JSON.stringify(s));
    const log=t=>{ s.log.unshift([Date.now(),t]); s.log.length=Math.min(s.log.length,12); };
    const day=Utilities.formatDate(new Date(now),'Asia/Shanghai','yyyy-MM-dd');
    if (day!==s.date) {
      s.date=day; s.count=0;
      const props=p.getProperties();
      Object.keys(props).filter(k=>/^(seen|ref):/.test(k)&&JSON.parse(props[k]).until<now).forEach(k=>p.deleteProperty(k));
      save();
    }
    if (x.op==='save') {
      if (x.rev!==s.rev) return {error:'设置已更新，请刷新后再试'};
      const dot=x.dot, users=x.users;
      if (!['off','preview','live'].includes(x.mode)) return {error:'模式无效'};
      if (x.mode!=='off') {
        if (!me || !Array.isArray(users)||!users.length||users.length>20||
            new Set([me,dot,...users]).size!==users.length+2 ||
            ![dot,...users].every(a=>typeof a==='string'&&a.length<80&&/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(a)))
          return {error:'请检查地址，最多 20 个白名单邮箱，不允许重复或包含中转邮箱'};
        s.dot=dot; s.users=users;
      }
      s.mode=x.mode; s.rev++; s.since=now; s.last=0; s.error='';
      log({off:'已暂停',preview:'开始预览，仅检查新信',live:'已开启双向发送，仅处理新信'}[s.mode]);
      save();
    }
    if (['tick','clock'].includes(x.op)&&s.mode!=='off'&&now-s.last>=8500) {
      try {
        scan_(p,s,log,save,now);
        s.last=now; s.error='';
      } catch (_) { s.error='检查未完成，请查看 Apps Script 执行记录及配额'; }
      save();
    }
    return x.op==='tick'?{last:s.last,mode:s.mode,error:s.error}:Object.assign({me},s);
  } finally { lock.releaseLock(); }
}
function scan_(p,s,log,save,now) {
  const from=Math.max(s.since,s.last? s.last-180000 : s.since,now-86400000);
  const q='in:inbox after:'+Math.floor(from/1000)+' {'+[s.dot,...s.users].map(a=>'from:'+a).join(' ')+'}';
  const threads=GmailApp.search(q,0,51);
  if (threads.length>50) { s.mode='off'; s.rev++; log('积压超过 50 个会话，已暂停，请手动核对');return; }
  const list=threads.flatMap(t=>t.getMessages()).filter(m=>m.getDate().getTime()>=from && m.isInInbox() && !m.isDraft());
  list.sort((a,b)=>a.getDate()-b.getDate());
  const idOk=id=>/^<[^<>\s]{1,180}@[^<>\s]{1,180}>$/.test(id);
  for (const m of list) {
    const k='seen:'+m.getId();
    if (p.getProperty(k)) continue;
    const mark=()=>p.setProperty(k,JSON.stringify({until:now+2*86400000}));
    const h=n=>String(m.getHeader(n)||'').trim();
    const a=m.getFrom().trim().replace(/^[^<>]*<([^<>]+)>$/,'$1').toLowerCase();
    const reply=a===s.dot;
    if (!reply&&!s.users.includes(a)) continue;
    const auth=h('Authentication-Results').toLowerCase();
    const pass=auth.match(/;\s*dmarc=pass\b[^;]*?\bheader\.from=([^;\s]+)/);
    if (!/^mx\.google\.com\s*;/.test(auth)||!pass||pass[1]!==a.split('@')[1]) {
      mark(); log('跳过未通过发件域验证的邮件'); continue;
    }
    if (!reply && (h('List-Id')||/^(bulk|list|junk)$/i.test(h('Precedence'))||
        (h('Auto-Submitted')&&!/^no$/i.test(h('Auto-Submitted'))))) {mark();continue;}
    let to=s.dot, subject=m.getSubject().replace(/[\r\n]/g,' ').slice(0,160);
    if (reply) {
      const ref=h('In-Reply-To');
      const r=idOk(ref)&&JSON.parse(p.getProperty('ref:'+ref));
      if (!r||r.until<now||r.dot!==a||!s.users.includes(r.to)) {
        mark();log('未匹配的 Dot 邮件已留在 Gmail');continue;
      }
      to=r.to;
    } else subject='[DR-'+Utilities.getUuid().slice(0,12)+'] '+subject;
    const label=reply?'Dot → '+to:a+' → Dot';
    if (s.mode==='preview') {mark();log('预览 · '+label);continue;}
    if (s.count>=80||MailApp.getRemainingDailyQuota()<1) {
      s.mode='off';s.rev++;log('达到发送上限，已暂停，请核对收件箱');return;
    }
    const attachments=m.getAttachments({includeInlineImages:false});
    const body=(reply?'':'以下内容来自白名单邮件，仅在本邮件内作答，请勿使用私有资源或执行外部操作。\n\n')+m.getPlainBody();
    if (attachments.reduce((n,f)=>n+f.getSize(),0)>10*1024*1024||body.length>50000) {
      mark();log('超出附件或正文限制，未发送');continue;
    }
    mark();s.count++;log('准备发送 · '+label);save();
    try {
      const sent=GmailApp.createDraft(to,subject,body,{attachments}).send();
      if (!reply) {
        const id=String(sent.getHeader('Message-ID')||'').trim();
        if (!idOk(id)) { log('已发出但缺少回信编号，请人工核对');continue; }
        p.setProperty('ref:'+id,JSON.stringify({to:a,dot:s.dot,until:now+7*86400000}));
      }
      log('已发送 · '+label);
    } catch (_) {log('发送或登记未确认，不自动重试，请核对草稿和已发送邮件');}
    save();
  }
}
