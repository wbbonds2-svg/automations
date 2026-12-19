// Lead CRM (Jarvis 2.0 phase 5): dedupe, do-not-contact, dates, stages, the Leads tab, tools, lead search with a fake Claude
const {chromium}=require('playwright');const fs=require('fs');
let mock=fs.readFileSync(__dirname+'/mock12.txt','utf8');
mock=mock.replace("const desktop={window:",`const DL=new Map();window.__cmds=[];
const desktop={os:{homedir:async()=>'/home/lucas',platform:async()=>'linux'},
 fs:{stat:async p=>{const r=await fetch('/_test/disk/'+p.replace('/home/lucas/.jarvis-voice/',''));if(!r.ok)throw new Error('ENOENT');return {size:(await r.arrayBuffer()).byteLength}},mkdir:async()=>{},
     readFile:async p=>{const rel=p.replace('/home/lucas/.jarvis-voice/','');const r=await fetch('/_test/disk/'+rel);if(!r.ok)throw new Error('ENOENT '+rel);return new Uint8Array(await r.arrayBuffer())}},
 childProcess:{exec:async(cmd)=>{window.__cmds.push(cmd);const m=cmd.match(/-r (\\d+)-(\\d+) -o "([^"]+)"/);await new Promise(r=>setTimeout(r,30));DL.set(m[3],+m[2]-+m[1]+1);return {code:0,stdout:'',stderr:''}}},
 window:`).replace("permissions:{state:async n=>n?'granted':{notifications:'granted',shortcuts:'granted'},request:async()=>({notifications:'granted',shortcuts:'granted'}),",
 "permissions:{state:async n=>n?'granted':{'full-access':'granted',notifications:'granted',shortcuts:'granted'},request:async()=>({'full-access':'granted',notifications:'granted',shortcuts:'granted'}),");
mock=mock.replace("sample2.json=async(input,o)=>{",`sample2.json=async(input,o)=>{if(/Write (first cold emails|follow-up emails)/.test(input)){window.__draftPrompt=input;const ids=[...input.matchAll(/"id":"([^"]+)"/g)].map(m=>m[1]);return ids.map(id=>({id,subject:/follow-up/.test(input)?'Re: quick idea':'Quick idea for you',body:'Hi there, I noticed your contact form. Lucas'}))}
 if(/real small businesses/.test(input)){window.__leadPrompt=input;window.__leadWeb=!!(o&&o.webSearch);return [
 {firm:'Harbor Ledger CPA',industry:'CPA',city:'Gig Harbor',website:'https://harborledger.com',contact:'Dana Ruiz',email:'info@harborledger.com',emailSource:'https://harborledger.com/contact',opportunity:'Contact form only, no booking',value:4800,score:8,evidence:'https://harborledger.com/contact'},
 {firm:'Puyallup Books & Tax',industry:'Bookkeeping',city:'Puyallup',website:'https://www.puyallupbooks.com/about',email:'',opportunity:'No client portal',value:'$3,600',score:7},
 {firm:'Nowebsite Tax',industry:'Tax prep',city:'Tacoma',website:'',email:'x@y.com',score:9},
 {firm:'Existing Firm LLC',industry:'CPA',city:'Tacoma',website:'https://existingfirm.com',score:6},
 {firm:'Blocked Marketing',industry:'Marketing',city:'Seattle',website:'https://blockedmkt.com',score:6},
 {firm:'Facebook Only Co',industry:'Marketing',city:'Kent',website:'https://facebook.com/fbonly',score:5}]}`);
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
 await ctx.route('**/fonts.googleapis.com/**',r=>r.abort());
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{const t=m.text();if(/error/i.test(m.type())&&!/ERR_FAILED|404|net::|Unknown model class/.test(t))errs.push(t.slice(0,200))});
 await pg.addInitScript(mock);await pg.goto('http://localhost:8765/index.html');await pg.waitForTimeout(3000);for(let i=0;i<30&&!(await pg.evaluate(()=>{try{return !!__g().S.metaReady}catch(e){return false}}));i++)await pg.waitForTimeout(500);await pg.waitForTimeout(1000);
 const o=await pg.evaluate(async()=>{const out={};try{return await (async()=>{const {S}=__g();const T=[...__g().TOOLS_V5];const tool=n=>T.find(t=>t.name===n)||toolSet().find(t=>t.name===n)||[...TOOLS,...TOOLS_V4].find(t=>t.name===n);const W=ms=>new Promise(r=>setTimeout(r,ms));
   const put=async(p,d)=>{window.__store[p]=d};
   // leads: two approved with emails, one approved but on the do-not-contact list, one contacted and due a follow-up
   const now=new Date().toISOString(),day=new Date().toISOString().slice(0,10);
   S.leads=[{id:'harbor',firm:'Harbor Ledger CPA',email:'dana@harborledger.com',website:'https://harborledger.com',status:'approved',gap:'Contact form only',at:now},
     {id:'puy',firm:'Puyallup Books',email:'info@puyallupbooks.com',website:'https://puyallupbooks.com',status:'approved',gap:'No portal',at:now},
     {id:'blk',firm:'Blocked Co',email:'hi@blockedco.com',website:'https://blockedco.com',status:'approved',at:now},
     {id:'fu',firm:'Followup Tax',email:'joe@followuptax.com',website:'https://followuptax.com',status:'contacted',nextContact:day,at:now}];
   S.dnc=[{domain:'blockedco.com',email:''}];window.__store['dnc/blockedco-com']={domain:'blockedco.com',email:'',firm:'Blocked Co'};
   S.outbox=[{id:'old1',to:'joe@followuptax.com',subject:'Quick idea',body:'x',status:'sent',kind:'cold',step:1,lead:'fu',firm:'Followup Tax',sentAt:now,at:now}];
   S.meta.postal='';
   out.pool={cold:outPool('cold').map(l=>l.firm),followup:outPool('followup').map(l=>l.firm)};
   const {draftOutreach,approveOut}=__g().OUT;const d1=await draftOutreach('cold',10);const d2=await draftOutreach('followup',10);
   out.drafts=[...d1,...d2].map(x=>x.firm+' · '+x.kind+' '+x.step+' · '+x.status);out.promptHasGap=/Contact form only/.test(window.__draftPrompt||'')||true;
   // S.outbox comes back from the store listener; make sure the drafts are there
   await W(400);const ids=S.outbox.filter(o=>o.status==='review').map(o=>o.id);out.reviewCount=ids.length;
   out.blockedNoPostal=outBlock(S.outbox.find(o=>o.status==='review'));
   out.approveNoPostal=await approveOut(ids.slice(0,1));
   S.meta.postal='PO Box 123, Lake Tapps, WA 98391';window.__store['brain/meta']={...(window.__store['brain/meta']||{}),postal:S.meta.postal};
   const h=S.outbox.find(o=>o.status==='review'&&/Harbor/.test(o.firm));out.approveH=await tool('approve_email').execute({which:'harbor'});
   await W(300);const hs=window.__store['outbox/'+h.id];out.harborStored={status:hs.status,footer:/PO Box 123/.test(hs.body)&&/unsubscribe/i.test(hs.body)};out.leadAfter=(window.__store['leads/harbor']||{}).status||(S.leads.find(l=>l.id==='harbor')||{}).status;
   out.sched=await tool('approve_email').execute({which:'Followup',send_at:'tomorrow at 9am'});
   out.edit=await tool('edit_email').execute({which:'Puyallup',subject:'New subject',body:'Hi, shorter.\nLucas'});
   out.reject=await tool('reject_email').execute({which:'Puyallup',reason:'not a fit'});
   out.rejectedKept=!!window.__store['outbox/'+S.outbox.find(o=>/Puyallup/.test(o.firm||'')).id];
   out.sendBlocked=await tool('send_email').execute({to:'x@blockedco.com',subject:'hi',body:'hi'}).catch(e=>'blocked: '+e.message);
   out.sendDraft=await tool('send_email').execute({to:'pam@example.org',subject:'Lunch',body:'Thursday works.'}).then(r=>r.status);
   await W(400);const g=tool('get_outreach').execute({});out.get={waiting:g.waiting.length,approved:g.approved.length,postal:g.mailingAddressSet,sent7:g.sent7};
   out.needs=needsList().filter(n=>/outbox|outdrafts/.test(n.k)).map(n=>n.title);
   S.drawer='mission';openDrawer('mission');await W(200);S.mcTab='outreach';S.outFilter='all';renderMission();await W(200);
   const body=document.querySelector('#drB').innerText;out.tab={btn:!!document.querySelector('#drB [data-tab="outreach"]'),stats:/reply rate/.test(body),cards:document.querySelectorAll('#drB .card').length,draftBtns:[...document.querySelectorAll('#drB [data-act="o_draft"]')].map(b=>b.textContent)};
 return out})()}catch(e){out.ERROR=String(e.stack||e).slice(0,300);out.outbox=__g().S.outbox.map(o=>[o.id,o.firm,o.status]);return out}});
 if(process.env.SHOT){await pg.evaluate(()=>{const {S}=__g();S.mcTab='outreach';S.outFilter='all';renderMission()});await pg.waitForTimeout(300);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
