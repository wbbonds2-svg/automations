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
mock=mock.replace("sample2.json=async(input,o)=>{",`sample2.json=async(input,o)=>{if(/automation opportunities for THIS client/.test(input)){window.__oppPrompt=input;return [{title:'Intake form to CRM',why:'They re-type web leads',how:'Form to Make to Sheets',value:5200,price:'$900 + $150/mo'},{title:'Review requests',why:'No reviews asked',how:'Text after visit',value:3000,price:'$500 + $100/mo'}]}
 if(/Write (first cold emails|follow-up emails)/.test(input)){window.__draftPrompt=input;const ids=[...input.matchAll(/"id":"([^"]+)"/g)].map(m=>m[1]);return ids.map(id=>({id,subject:/follow-up/.test(input)?'Re: quick idea':'Quick idea for you',body:'Hi there, I noticed your contact form. Lucas'}))}
 if(/real small businesses/.test(input)){window.__leadPrompt=input;window.__leadWeb=!!(o&&o.webSearch);return [
 {firm:'Harbor Ledger CPA',industry:'CPA',city:'Gig Harbor',website:'https://harborledger.com',contact:'Dana Ruiz',email:'info@harborledger.com',emailSource:'https://harborledger.com/contact',opportunity:'Contact form only, no booking',value:4800,score:8,evidence:'https://harborledger.com/contact'},
 {firm:'Puyallup Books & Tax',industry:'Bookkeeping',city:'Puyallup',website:'https://www.puyallupbooks.com/about',email:'',opportunity:'No client portal',value:'$3,600',score:7},
 {firm:'Nowebsite Tax',industry:'Tax prep',city:'Tacoma',website:'',email:'x@y.com',score:9},
 {firm:'Existing Firm LLC',industry:'CPA',city:'Tacoma',website:'https://existingfirm.com',score:6},
 {firm:'Blocked Marketing',industry:'Marketing',city:'Seattle',website:'https://blockedmkt.com',score:6},
 {firm:'Facebook Only Co',industry:'Marketing',city:'Kent',website:'https://facebook.com/fbonly',score:5}]}`);
mock=mock.replace('const sample2=async(input,o)=>{',()=>'const sample2=async(input,o)=>{'+fs.readFileSync(__dirname+'/inject37a.js','utf8'));
mock=mock.replace('sample2.json=async(input,o)=>{',()=>'sample2.json=async(input,o)=>{'+fs.readFileSync(__dirname+'/inject37b.js','utf8'));
mock=mock.replace('const _ex=desktop.childProcess.exec;',()=>fs.readFileSync(__dirname+'/inject37c.js','utf8')+'\nconst _ex=desktop.childProcess.exec;');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
 await ctx.route('**/fonts.googleapis.com/**',r=>r.abort());
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{const t=m.text();if(/error/i.test(m.type())&&!/ERR_FAILED|404|net::|Unknown model class/.test(t))errs.push(t.slice(0,200))});
 await pg.addInitScript(mock);await pg.goto('http://localhost:8765/index.html');await pg.waitForTimeout(3000);for(let i=0;i<30&&!(await pg.evaluate(()=>{try{return !!__g().S.metaReady}catch(e){return false}}));i++)await pg.waitForTimeout(500);await pg.waitForTimeout(1000);
 const o=await pg.evaluate(async()=>{const out={};try{return await (async()=>{const {S,WEB,findLeads,learnSkill}=__g();const {growthPlan}=__g().GROW;const W=ms=>new Promise(r=>setTimeout(r,ms));const tool=n=>toolSet().find(t=>t.name===n)||[...TOOLS,...TOOLS_V4,...__g().TOOLS_V5].find(t=>t.name===n);
   out.readyBefore=WEB.ready();await WEB.save('BSA-test-key');out.readyAfter=WEB.ready();
   const g=await growthPlan('sales');out.plan={research:g.research,headline:g.headline};await W(300);const pd=window.__store['plans/sales-'+new Date().toISOString().slice(0,10)]||Object.entries(window.__store).find(([k])=>k.startsWith('plans/sales'))[1];out.planSources=pd.sources;out.planMode=pd.mode;
   out.promptHasResults=(window.__jsonIn||[]).some(x=>/LIVE WEB RESULTS/.test(x)&&/brave-result\.example/.test(x));
   out.search=await tool('search_web').execute({query:'what do AI automation agencies charge'});
   await learnSkill('cold calling');await W(300);const rep=Object.values(window.__store).find(v=>v&&/^Skill:/.test(v.title||''));out.skill=rep&&rep.text.split('Watch:')[1];
   S.leads=[];const added=await findLeads(5);out.leads=added;
   out.braveCalls=(window.__brave||[]).length;out.cmd=(window.__brave||[])[0];
   return out})()}catch(e){out.ERROR=String(e.stack||e).slice(0,500);return out}});
 if(process.env.SHOT){await pg.screenshot({path:process.env.SHOT});return console.log(JSON.stringify(o,null,1)),b.close();await pg.evaluate(()=>{const {S}=__g();S.mcTab='clients';renderMission();const d=[...document.querySelectorAll('#drB details')].find(x=>/Profile, opportunities/.test(x.textContent));if(d){d.open=true;d.scrollIntoView()}});await pg.waitForTimeout(300);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
