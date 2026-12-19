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
 const o=await pg.evaluate(async()=>{const out={};try{return await (async()=>{const {S}=__g();const T=[...__g().TOOLS_V5];const tool=n=>T.find(t=>t.name===n);const W=ms=>new Promise(r=>setTimeout(r,ms));
   const now=new Date().toISOString(),day=new Date().toISOString().slice(0,10),m=day.slice(0,7);
   S.leads=[{id:'a',firm:'Hot Lead CPA',status:'interested',value:6000,at:now,statusAt:now},{id:'b',firm:'Due Books',status:'contacted',nextContact:day,value:3000,at:now},{id:'c',firm:'Won Co',status:'won',value:4000,statusAt:now,at:now},{id:'d',firm:'New One',status:'new',at:now}];
   S.clients=[{id:'st',name:'Senior Tech',mrr:300,requests:[]},{id:'mm',name:'Match Media',mrr:0,requests:[{id:'r1',title:'Swap the hero photo',status:'proposed'}]}];
   S.ledger=[{type:'income',amount:750,what:'Senior Tech site',date:day,at:now},{type:'income',amount:300,what:'Senior Tech monthly retainer',date:day,at:now},{type:'expense',amount:40,what:'gas',date:day,at:now}];
   S.invoices=[{id:'i1',client:'Match Media',amount:1200,due:'2026-12-01',status:'open'}];
   S.outbox=[{id:'x',status:'review',kind:'cold',to:'a@b.com',firm:'Due Books',at:now}];S.meta.postal='';
   out.noGoals=typeof tool('business_status').execute({}).goals;
   out.set=await tool('set_goals').execute({revenue:10000,mrr:2000,clients:3});
   out.setBad=await tool('set_goals').execute({});
   const b=tool('business_status').execute({});out.money=b.money;out.goals=b.goals;out.pipeline=b.pipeline;out.today=b.today;out.focus=b.focus.map(f=>f.title);
   out.mrr=await tool('set_client_mrr').execute({client:'match',mrr:450});out.mrrBad=await tool('set_client_mrr').execute({client:'nobody',mrr:5});
   S.drawer='mission';openDrawer('mission');await W(200);S.mcTab='needs';renderMission();await W(150);let body=document.querySelector('#drB').innerText;out.needsFocus=/What to focus on/i.test(body);out.needsCards=(body.match(/Collect|Book a call|follow-up|Approve/g)||[]).length;
   S.mcTab='money';renderMission();await W(150);body=document.querySelector('#drB').innerText;out.byClient=(body.match(/BY CLIENT[\s\S]{0,260}/i)||[''])[0];out.moneyTab={mrr:/monthly recurring/i.test(body),goals:/This month's goals/i.test(body),pace:/behind pace|on pace/.test(body)};
   document.querySelector('#gRev').value='12000';document.querySelector('#drB [data-act="m_goals"]').click();await W(400);out.savedGoal=(window.__store['brain/meta'].goals||{}).revenue;

   return out})()}catch(e){out.ERROR=String(e.stack||e).slice(0,400);return out}});
 if(process.env.SHOT){await pg.evaluate(()=>{const {S}=__g();S.mcTab='money';renderMission()});await pg.waitForTimeout(300);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
