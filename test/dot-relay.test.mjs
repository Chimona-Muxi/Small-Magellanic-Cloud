import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {relayRequest} from '../dot-relay.mjs';
const code=readFileSync(new URL('../tools/dot-relay/Code.gs',import.meta.url),'utf8');
const sign=(key,msg)=>createHmac('sha256',key).update(msg).digest('hex');
function setup(){
  const props={},sent=[],inbox=[],triggers=[];
  const p={getProperty:k=>props[k]??null,setProperty:(k,v)=>props[k]=v,getProperties:()=>props,deleteProperty:k=>delete props[k]};
  const ctx=vm.createContext({
    PropertiesService:{getScriptProperties:()=>p},
    Utilities:{getUuid:randomUUID,Charset:{UTF_8:'utf8'},formatDate:()=> '2026-12-27',computeHmacSha256Signature:(d,k)=>Array.from(Buffer.from(sign(k,d),'hex'))},
    ScriptApp:{getProjectTriggers:()=>triggers,newTrigger:name=>({timeBased(){return this},everyMinutes(){return this},create(){triggers.push({getHandlerFunction:()=>name})}})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:v=>({setMimeType:()=>JSON.parse(v)})},
    Session:{getEffectiveUser:()=>({getEmail:()=>'me@gmail.com'})},
    MailApp:{getRemainingDailyQuota:()=>90},
    GmailApp:{search:()=>[{getMessages:()=>inbox}],createDraft:(to,subject,body,opts)=>({send(){sent.push({to,body,opts});return {getHeader:()=>'<out'+sent.length+'@test>'}}})}
  });
  vm.runInContext(code,ctx);ctx.install();ctx.install();assert.equal(triggers.length,1);
  const call=(op,extra={},key=props.ADMIN_KEY)=>{
    const data=JSON.stringify({op,ts:Date.now(),...extra});
    return ctx.doPost({postData:{contents:JSON.stringify({data,mac:sign(op==='tick'?sign(key,'dot-tick'):key,data)})}});
  };
  function add(a,ref='',pass=true){
    const id=inbox.length+1;
    inbox.push({getId:()=>id,getDate:()=>new Date(),isInInbox:()=>true,isDraft:()=>false,getFrom:()=>a,
      getHeader:k=>({'Authentication-Results':'mx.google.com; dmarc='+(pass?'pass':'fail')+' header.from=test.com','In-Reply-To':ref}[k]),
      getSubject:()=>'主题',getPlainBody:()=>'正文',getAttachments:()=>[{getSize:()=>5}]});
  }
  return {call,add,sent,props,ctx,scan(){const s=JSON.parse(props.state);s.last=0;props.state=JSON.stringify(s);ctx.minute();}};
}
const cfg={dot:'dot@test.com',users:['a@test.com','b@test.com'],mode:'live',rev:0};
test('bad signatures, stale requests and stale settings fail closed',()=>{
 const {call,props}=setup();
 assert.ok(call('save',cfg,'bad').error); assert.ok(call('status',{ts:0}).error);
 assert.ok(call('save',cfg,sign(props.ADMIN_KEY,'dot-tick')).error);
 assert.equal(call('save',cfg).mode,'live');assert.ok(call('save',cfg).error);
 assert.equal(call('tick').users,undefined);
});
test('two senders, reverse replies, spoof, unknown, duplicate and pause',()=>{
 const {call,add,sent,scan}=setup();call('save',cfg);
 add('a@test.com');add('b@test.com');add('c@test.com');add('a@test.com','',false);scan();
 add(cfg.dot,'<out2@test>');add(cfg.dot,'<out1@test>');add(cfg.dot,'<other@test>');scan();scan();
 assert.deepEqual(sent.map(x=>x.to),[cfg.dot,cfg.dot,'b@test.com','a@test.com']);
 assert.equal(sent[0].opts.attachments.length,1);
 call('save',{rev:1,mode:'off'});add('a@test.com');scan();assert.equal(sent.length,4);
});
test('preview and removed senders cannot forward',()=>{
 const {call,add,sent,scan}=setup();
 call('save',{...cfg,mode:'preview'});add('a@test.com');scan();
 call('save',{...cfg,rev:1});scan();assert.equal(sent.length,0);
 add('a@test.com');scan();call('save',{...cfg,rev:2,users:['b@test.com']});
 add(cfg.dot,'<out1@test>');scan();assert.equal(sent.length,1);
});
test('proxy pins hosts and blocks redirects',async()=>{
 const body={id:'AKfy'+'a'.repeat(48),data:'{}',mac:'0'.repeat(64)};
 await assert.rejects(relayRequest({...body,id:'https://example.com'}));
 const redirect=url=>new Response(null,{status:302,headers:{location:url}});
 await assert.rejects(relayRequest(body,async()=>redirect('https://example.com')));
 const res=await relayRequest(body,async url=>String(url).startsWith('https://script.google.com/')?redirect('https://script.googleusercontent.com/macros/echo?x=1'):Response.json({mode:'off'}));
 assert.equal(res.mode,'off');
});
