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
mock=mock.replace('sample2.json=async(input,o)=>{',()=>'sample2.json=async(input,o)=>{'+fs.readFileSync(__dirname+'/inject33.js','utf8'));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
 await ctx.route('**/fonts.googleapis.com/**',r=>r.abort());
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{const t=m.text();if(/error/i.test(m.type())&&!/ERR_FAILED|404|net::|Unknown model class/.test(t))errs.push(t.slice(0,200))});
 await pg.addInitScript(mock);await pg.goto('http://localhost:8765/index.html');await pg.waitForTimeout(3000);for(let i=0;i<30&&!(await pg.evaluate(()=>{try{return !!__g().S.metaReady}catch(e){return false}}));i++)await pg.waitForTimeout(500);await pg.waitForTimeout(1000);
 const o=await pg.evaluate(async()=>{const out={};try{return await (async()=>{const {S,consolidate}=__g();const W=ms=>new Promise(r=>setTimeout(r,ms));
   const now=new Date().toISOString();const put=(id,text,kind)=>{window.__store['mem/'+id]={text,kind,at:now,source:'test'}};
   put('m1','On 2026-12-18, Senior Tech paid Lucas $400 for a website rebuild.','business');put('m2','As of 2026-12-18, Senior Tech has made two payments to Lucas totaling $700 ($400 and $300).','business');
   put('m3','As of 2026-12-18, Lucas has $0 revenue and no paying clients.','business');put('m4','Lucas prefers casual, short drafts.','preference');put('m5','Lucas runs Loopright Automations.','profile');
   S.mem=Object.entries(window.__store).filter(([k])=>k.startsWith('mem/')).map(([k,v])=>({id:k.slice(4),...v}));
   const v0=S.meta.version||1;const toasts=[];const ot=window.toast;
   await consolidate(true);await W(400);
   out.run1={version:S.meta.version,v0,m1:window.__store['mem/m1'].archived,m1into:window.__store['mem/m1'].mergedInto,m2:window.__store['mem/m2'].text,m3:window.__store['mem/m3'].archived,items:(S.meta.lastRun||{}).items,promptRule:/SUPERSEDED/.test(window.__cPrompt||'')};
   window.__cEmpty=true;S.mem=Object.entries(window.__store).filter(([k])=>k.startsWith('mem/')).map(([k,v])=>({id:k.slice(4),...v}));const v1=S.meta.version;
   await consolidate(true);await W(400);out.run2={versionSame:S.meta.version===v1,lastRun:S.meta.lastRun&&{merged:S.meta.lastRun.merged,items:S.meta.lastRun.items.length}};
   openDrawer('brain');await W(300);out.drawer=(document.querySelector('#bdig')||{}).innerText;
   return out})()}catch(e){out.ERROR=String(e.stack||e).slice(0,400);return out}});
 if(process.env.SHOT){await pg.evaluate(()=>{const {S}=__g();S.mcTab='money';renderMission()});await pg.waitForTimeout(300);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
