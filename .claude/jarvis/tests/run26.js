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
mock=mock.replace("sample2.json=async(input,o)=>{",`sample2.json=async(input,o)=>{if(/real small businesses/.test(input)){window.__leadPrompt=input;window.__leadWeb=!!(o&&o.webSearch);return [
 {firm:'Harbor Ledger CPA',industry:'CPA',city:'Gig Harbor',website:'https://harborledger.com',contact:'Dana Ruiz',email:'info@harborledger.com',emailSource:'https://harborledger.com/contact',opportunity:'Contact form only, no booking',value:4800,score:8,evidence:'https://harborledger.com/contact'},
 {firm:'Puyallup Books & Tax',industry:'Bookkeeping',city:'Puyallup',website:'https://www.puyallupbooks.com/about',email:'',opportunity:'No client portal',value:'$3,600',score:7},
 {firm:'Nowebsite Tax',industry:'Tax prep',city:'Tacoma',website:'',email:'x@y.com',score:9},
 {firm:'Existing Firm LLC',industry:'CPA',city:'Tacoma',website:'https://existingfirm.com',score:6},
 {firm:'Blocked Marketing',industry:'Marketing',city:'Seattle',website:'https://blockedmkt.com',score:6},
 {firm:'Facebook Only Co',industry:'Marketing',city:'Kent',website:'https://facebook.com/fbonly',score:5}]}`);
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
 await ctx.route('**/fonts.googleapis.com/**',r=>r.abort());
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{const t=m.text();if(/error/i.test(m.type())&&!/ERR_FAILED|404|net::|Unknown model class/.test(t))errs.push(t.slice(0,200))});
 await pg.addInitScript(mock);await pg.goto('http://localhost:8765/index.html');await pg.waitForTimeout(3000);
 const o=await pg.evaluate(async()=>{const {S}=__g();const T=[...__g().TOOLS_V5];const tool=n=>T.find(t=>t.name===n);const out={};
   S.leads=[{id:'existing-firm',firm:'Existing Firm, LLC',website:'https://www.existingfirm.com/',status:'sent',at:'2026-12-01T00:00:00Z',value:2000},
            {id:'old-new',firm:'Olympia Numbers',website:'https://olynumbers.com',status:'new',score:6,at:'2026-12-10T00:00:00Z',value:3000}];
   S.dnc=[{firm:'Blocked Marketing',domain:'blockedmkt.com',email:''}];
   const now=new Date(2026,11,18,15);
   out.dates=['today','tomorrow','friday','monday','in 3 days','in two weeks','next week','jan 5','12/31','2027-02-01','whenever'].map(x=>x+'='+leadDate(x,now));
   out.dup={sameDomain:!!leadDup({firm:'Whatever',website:'http://existingfirm.com/contact'}),sameName:!!leadDup({firm:'existing firm inc'}),dnc:(leadDup({firm:'X',website:'https://blockedmkt.com'})||{}).dnc,fresh:leadDup({firm:'Brand New CPA',website:'https://brandnew.com'})};
   const {findLeads}=__g().CRM;out.found=await findLeads(10);out.web=window.__leadWeb;out.promptSkips=/Existing Firm/.test(window.__leadPrompt)&&/Blocked Marketing/.test(window.__leadPrompt)&&/never guess/.test(window.__leadPrompt);
   const h=S.leads.find(l=>l.firm==='Harbor Ledger CPA');out.harbor=h&&{status:h.status,value:h.value,email:h.email,emailSource:h.emailSource,evidence:h.evidence};
   out.pbValue=(S.leads.find(l=>/Puyallup Books/.test(l.firm))||{}).value;out.pbSite=(S.leads.find(l=>/Puyallup Books/.test(l.firm))||{}).website;
   out.stored=Object.keys(window.__store).filter(k=>k.startsWith('leads/')).sort();
   out.add1=await tool('add_lead').execute({firm:'harbor ledger cpa'});
   out.add2=await tool('add_lead').execute({firm:'Lakewood Dental Group',website:'https://lakewooddental.com',note:'Met at the chamber mixer'});
   out.u1=await tool('update_lead').execute({lead:'Harbor',status:'contacted',next_contact:'in 3 days',note:'Left a voicemail'});
   out.u2=await tool('update_lead').execute({lead:'harborledger.com',status:'interested'});
   out.u3=await tool('update_lead').execute({lead:'Lakewood',status:'unsubscribe'});
   out.u4=await tool('update_lead').execute({lead:'nobody here',status:'won'});
   out.u5=await tool('update_lead').execute({lead:'Olympia',status:'banana'});
   out.u6=await tool('update_lead').execute({lead:'Olympia',next_contact:'today'});
   out.dncStore=Object.keys(window.__store).filter(k=>k.startsWith('dnc/'));out.lakewoodStill=!!window.__store['leads/lakewood-dental-group'];
   out.harborStore=(({status,lastContact,nextContact,notes})=>({status,lastContact,nextContact,notes:(notes||[]).length}))(window.__store['leads/harbor-ledger-cpa']||{});
   const g=await tool('get_leads').execute({});out.get={open:g.open,pipeline:g.pipelineValue,due:g.followupsDue,byStage:g.byStage,first:g.leads.map(l=>l.firm+' · '+l.stage)};
   out.due=(await tool('get_leads').execute({stage:'due'})).leads.map(l=>l.firm);
   out.needs=needsList().filter(n=>n.k==='leaddue').map(n=>n.title);
   S.drawer='mission';S.mcTab='leads';openDrawer('mission');await new Promise(r=>setTimeout(r,300));S.mcTab='leads';renderMission();await new Promise(r=>setTimeout(r,200));
   const body=document.querySelector('#drB').innerText;out.tab={tabBtn:!!document.querySelector('#drB [data-tab="leads"]'),open:/open leads/i.test(body),cards:(body.match(/Harbor Ledger CPA|Olympia Numbers|Puyallup Books/g)||[]).length,lakewoodHidden:!/Lakewood/.test(body),dateInputs:document.querySelectorAll('#drB [data-lnext]').length};
   // click a stage button and the Due filter
   const btn=[...document.querySelectorAll('#drB [data-act="l_st"]')].find(x=>x.dataset.st==='meeting');out.clickId=btn&&btn.dataset.id;btn&&btn.click();await new Promise(r=>setTimeout(r,400));
   out.afterClick=(window.__store['leads/'+out.clickId]||{}).status;
   const di=document.querySelector('#drB [data-lnext]');if(di){di.value='2027-01-04';di.dispatchEvent(new Event('change',{bubbles:true}));await new Promise(r=>setTimeout(r,300));out.dateSet=(window.__store['leads/'+di.dataset.lnext]||{}).nextContact}
   document.querySelector('#drB [data-act="l_f"][data-id="due"]').click();await new Promise(r=>setTimeout(r,200));out.dueView=document.querySelector('#drB').innerText.match(/Olympia Numbers|Harbor Ledger CPA/g);
   out.autoSend=document.querySelector('#drB')?null:null;S.mcTab='needs';renderMission();out.autoSendBox=document.querySelector('#drB [data-set="autoSend"]').checked;out.needsNote=/wait for your OK/.test(document.querySelector('#drB').innerText);
   return out});
 if(process.env.SHOT){await pg.evaluate(()=>{const {S}=__g();S.mcTab='leads';S.leadFilter='all';renderMission()});await pg.waitForTimeout(300);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
