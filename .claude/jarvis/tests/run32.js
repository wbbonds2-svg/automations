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
mock=mock.replace("sample2.json=async(input,o)=>{",`sample2.json=async(input,o)=>{if(/answered a questionnaire/.test(input)){window.__qnPrompt=input;return {summary:'Mission and why: He is building Loopright to reach $10k a month.',brief:'Wants $10k/mo by Dec 2027; CPA firms; hard call-outs.',memories:[{text:'Lucas wants Loopright at $10,000 a month by December 2027.',kind:'goal'},{text:'Lucas charges $1,500 setup plus $300 a month.',kind:'pricing'}],rules:['Call me out hard when I skip sales calls'],monthGoals:{revenue:3000,mrr:null,clients:2}}}
 if(/An incident:/.test(input))return {cause:'The Gmail connection in Make expired.',fix:'Open Make, Connections, reauthorize Gmail. Then run the scenario once.',severity:'high'};
 if(/automation opportunities for THIS client/.test(input)){window.__oppPrompt=input;return [{title:'Intake form to CRM',why:'They re-type web leads',how:'Form to Make to Sheets',value:5200,price:'$900 + $150/mo'},{title:'Review requests',why:'No reviews asked',how:'Text after visit',value:3000,price:'$500 + $100/mo'}]}
 if(/Write (first cold emails|follow-up emails)/.test(input)){window.__draftPrompt=input;const ids=[...input.matchAll(/"id":"([^"]+)"/g)].map(m=>m[1]);return ids.map(id=>({id,subject:/follow-up/.test(input)?'Re: quick idea':'Quick idea for you',body:'Hi there, I noticed your contact form. Lucas'}))}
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
 const o=await pg.evaluate(async()=>{const out={};try{return await (async()=>{const {S}=__g();const {qnFile}=__g().QNF;const W=ms=>new Promise(r=>setTimeout(r,ms));
   S.drawer='mission';openDrawer('mission');await W(200);S.mcTab='plan';renderMission();await W(200);
   out.tab={btn:!!document.querySelector('#drB [data-tab="plan"]'),boxes:document.querySelectorAll('#drB [data-qn]').length,sections:document.querySelectorAll('#drB [data-act="q_sec"]').length,saveDisabled:document.querySelector('#drB [data-act="q_file"]').disabled};
   const ta=document.querySelector('#drB [data-qn="1"]');ta.value='An AI automation agency that runs itself.';ta.dispatchEvent(new Event('input',{bubbles:true}));await W(1200);out.typed=(window.__store['brain/questionnaire']||{answers:{}}).answers['1'];
   // voice interview
   send('Jarvis, start my questionnaire',true);await W(5000);out.asked=document.querySelector('#ra').textContent;out.state=S.qnVoice&&S.qnVoice.n;
   send('Because I want freedom and to help my family',true);await W(800);send('and to prove I can do it.',true);await W(3800);
   out.a2=(window.__store['brain/questionnaire']||{}).answers['2'];out.nextAsked=document.querySelector('#ra').textContent;
   send('skip',true);await W(600);out.afterSkip=S.qnVoice&&S.qnVoice.n;
   send('play Daft Punk on the TV',true);await W(3600);out.musicAsAnswer=(window.__store['brain/questionnaire']||{}).answers[String(out.afterSkip)];
   send('stop',true);await W(600);out.stopped=!S.qnVoice;out.stopReply=document.querySelector('#ra').textContent;
   for(let k=5;k<=9;k++)S.qn.answers[k]='answer '+k;
   const r=await qnFile();out.file={memories:r.memories,rules:r.rules,goals:r.goals&&r.goals.revenue,summary:!!r.summary};await W(400);
   out.vision=(window.__store['brain/vision']||{}).text;out.promptHas=/Q2\. Why does Loopright matter/.test(window.__qnPrompt||'')&&!/Q3\./.test(window.__qnPrompt||'');
   out.inSys=/HIS GOALS AND PLAN/.test(sysPrompt('hi','jarvis'));
   return out})()}catch(e){out.ERROR=String(e.stack||e).slice(0,400);return out}});
 if(process.env.SHOT){await pg.evaluate(()=>{const {S}=__g();S.mcTab='plan';renderMission();const d=[...document.querySelectorAll('#drB details')].find(x=>/Profile, opportunities/.test(x.textContent));if(d){d.open=true;d.scrollIntoView()}});await pg.waitForTimeout(300);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
