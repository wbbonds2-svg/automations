// Questions (Dec 25): Jarvis and Astra ask him multiple-choice questions with a pick and a default; tap, type or answer out loud; answers become memories
const {chromium}=require('playwright');const fs=require('fs');
let mock=fs.readFileSync(__dirname+'/mock12.txt','utf8');
mock=mock.replace("const desktop={window:",`const DL=new Map();window.__cmds=[];
const desktop={os:{homedir:async()=>'/home/lucas',platform:async()=>'linux'},
 fs:{stat:async p=>{const r=await fetch('/_test/disk/'+p.replace('/home/lucas/.jarvis-voice/',''));if(!r.ok)throw new Error('ENOENT');return {size:(await r.arrayBuffer()).byteLength}},mkdir:async()=>{},
     readFile:async p=>{const rel=p.replace('/home/lucas/.jarvis-voice/','');const r=await fetch('/_test/disk/'+rel);if(!r.ok)throw new Error('ENOENT '+rel);return new Uint8Array(await r.arrayBuffer())}},
 childProcess:{exec:async(cmd)=>{window.__cmds.push(cmd);const m=cmd.match(/-r (\\d+)-(\\d+) -o "([^"]+)"/);await new Promise(r=>setTimeout(r,30));DL.set(m[3],+m[2]-+m[1]+1);return {code:0,stdout:'',stderr:''}}},
 window:`);
mock=mock.replace("permissions:{state:async n=>n?'granted':{notifications:'granted',shortcuts:'granted'},request:async()=>({notifications:'granted',shortcuts:'granted'}),",
 "permissions:{state:async n=>n?'granted':{'full-access':'granted',notifications:'granted',shortcuts:'granted'},request:async()=>({'full-access':'granted',notifications:'granted',shortcuts:'granted'}),");
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1440,height:900}});
 await ctx.route('**/fonts.googleapis.com/**',r=>r.abort());
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{const t=m.text();if(/error/i.test(m.type())&&!/ERR_FAILED|404|net::|Unknown model class/.test(t))errs.push(t.slice(0,200))});
 await pg.addInitScript(mock);await pg.goto('http://localhost:8765/index.html');await pg.waitForTimeout(3000);for(let i=0;i<30&&!(await pg.evaluate(()=>{try{return !!__g().S.metaReady}catch(e){return false}}));i++)await pg.waitForTimeout(500);await pg.waitForTimeout(1000);
 const o=await pg.evaluate(async()=>{const out={};try{return await (async()=>{const {S,TOOLS_V5,ASK}=__g();const W=ms=>new Promise(r=>setTimeout(r,ms));const st=()=>window.__store;
   const tool=n=>TOOLS_V5.find(t=>t.name===n);
   const qdocs=()=>Object.entries(st()).filter(([k])=>k.startsWith('questions/')).map(([k,v])=>({id:k.slice(10),...v}));
   // 1. the chat saves a question
   const r1=await tool('ask_lucas').execute({question:'PSSC still owes $1,000. Want me to draft a friendly payment nudge?',why:'Invoice is open since Dec 1',options:['Draft it now','Wait until January 5','I\'ll handle it'],recommended:0,if_no_answer:'I draft it on January 5 for your approval.',due:'tomorrow'});
   await W(300);const d1=st()['questions/'+r1.id];out.saved={ok:r1.ok,opts:d1&&d1.options.length,rec:d1&&d1.rec,due:d1&&d1.due,src:d1&&d1.source,status:d1&&d1.status};
   out.dup=(await tool('ask_lucas').execute({question:'PSSC still owes $1,000 — want me to draft a friendly payment nudge?'})).duplicate;
   out.sys=/ASK HIM QUESTIONS/.test(sysPrompt('hi','jarvis'))&&sysPrompt('hi','jarvis').includes(r1.id);
   out.greet=/question for you/.test(greetText());
   // 2. Needs you shows it; tap the recommended option
   openDrawer('mission');S.mcTab='needs';renderMission();await W(200);
   const card=[...document.querySelectorAll('#drB .card')].find(c=>/PSSC still owes/.test(c.textContent));
   out.card={has:!!card,rec:!!(card&&card.querySelector('[data-act="a_pick"].p')&&/recommended/.test(card.querySelector('[data-act="a_pick"].p').textContent)),fallback:card&&/If you don't answer by/.test(card.textContent),input:!!(card&&card.querySelector('input.inp'))};
   card.querySelector('[data-act="a_pick"][data-k="1"]').click();await W(500);
   out.tapped=st()['questions/'+r1.id];out.tapped={status:out.tapped.status,answer:out.tapped.answer,via:out.tapped.via};
   out.mem=Object.values(st()).some(v=>v&&typeof v.text==='string'&&/Asked "PSSC still owes.*Lucas answered: Wait until January 5/.test(v.text));
   out.sys2=/HIS RECENT ANSWERS[\s\S]*Wait until January 5/.test(sysPrompt('hi','jarvis'));
   // 3. typed answer, and the mailing address lands in the footer setting
   const r3=await ASK.askQ({question:'What mailing address should go at the bottom of cold emails?',field:'postal'},'shift:debrief');await W(200);renderMission();await W(200);
   const in3=document.querySelector('#qa-'+r3.id);in3.value='PO Box 123, Lake Tapps, WA 98391';document.querySelector(`[data-act="a_type"][data-id="${r3.id}"]`).click();await W(500);
   out.typed={status:st()['questions/'+r3.id].status,postal:S.meta.postal,from:/debrief shift/.test(document.querySelector('#drB').textContent)||st()['questions/'+r3.id].source};
   // 4. past due with a default: the default stands
   const r4=await ASK.askQ({question:'Should the Jarvis Sender switch on January 3?',options:['Yes','No'],recommended:0,if_no_answer:'It stays off.',due:'2026-01-01'},'shift:morning');await W(700);
   out.defaulted=st()['questions/'+r4.id].status;
   // 5. out loud
   const a=await ASK.askQ({question:'What got in the way of the calls this week?',options:['Holidays','Not sure what to say','Calls make me nervous'],recommended:-1},'astra');
   const c=await ASK.askQ({question:'How often should I ask you questions?',options:['A few a day','One a day','Only when it matters'],recommended:1,if_no_answer:'One a day.'},'jarvis');await W(300);
   closeDrawer();send('Jarvis, ask me my questions',true);await W(700);out.v1=document.querySelector('#ra').textContent;out.vstate=!!S.qVoice;
   send('the second one',true);await W(700);out.va=st()['questions/'+a.id]&&st()['questions/'+a.id].answer;out.v2=document.querySelector('#ra').textContent;
   send('go with your pick',true);await W(700);out.vc=st()['questions/'+c.id]&&st()['questions/'+c.id].answer;out.v3=document.querySelector('#ra').textContent;out.vdone=!S.qVoice;
   // free-text answer by voice, then stop
   const d=await ASK.askQ({question:'Who is your best client so far, and why?'},'jarvis');await W(200);
   send('any questions for me?',true);await W(700);out.v4=document.querySelector('#ra').textContent;
   send('Seva, because they pay on time and refer people',true);await W(700);out.vd=st()['questions/'+d.id]&&st()['questions/'+d.id].answer;
   // 6. the daily questionnaire question, answered, fills the questionnaire
   const r6=await ASK.maybeDailyQ(true);await W(300);const d6=st()['questions/'+r6.id];out.daily={qn:d6&&d6.qn,src:d6&&d6.source,q:d6&&d6.q.slice(0,40)};
   await ASK.answerQ(r6.id,'A done-for-you automation agency for CPA firms','tap');await W(400);out.qnSaved=(st()['brain/questionnaire']||{answers:{}}).answers[String(d6.qn)];
   out.again=await ASK.maybeDailyQ(false);
   // 7. matching
   const fake={options:[{label:'Draft it now'},{label:'Wait until January 5'}],rec:0};out.match=[ASK.qMatch(fake,'option two'),ASK.qMatch(fake,'wait until january'),ASK.qMatch(fake,'sure'),ASK.qMatch(fake,'something else entirely')];
   out.prio=['ask_lucas','answer_question'].every(n=>toolSet().some(t=>t.name===n));
   return out})()}catch(e){out.ERROR=String(e.stack||e).slice(0,500);return out}});
 if(process.env.SHOT){await pg.evaluate(async()=>{const {S,ASK}=__g();await ASK.askQ({question:'Second Gift Engine: approve it, pass, or change it?',why:'Deep Lab built it Sunday; it is waiting in Projects.',options:['Approve: show Seva and Senior Tech first','Pass','Change it'],recommended:0,if_no_answer:'It stays parked and Deep Lab builds something else Sunday.',due:'2026-12-27'},'astra');openDrawer('mission');S.mcTab='needs';renderMission()});await pg.waitForTimeout(400);await pg.screenshot({path:process.env.SHOT})}
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
