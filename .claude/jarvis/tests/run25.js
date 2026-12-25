const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const J=path.resolve(__dirname,'..');
let mock=fs.readFileSync(__dirname+'/mock12.txt','utf8');
mock=mock.replace("const desktop={window:",`const DL=new Map();window.__cmds=[];
const desktop={os:{homedir:async()=>'/home/lucas',platform:async()=>'linux'},
 fs:{stat:async p=>{const r=await fetch('/_test/disk/'+p.replace('/home/lucas/.jarvis-voice/',''));if(!r.ok)throw new Error('ENOENT');return {size:(await r.arrayBuffer()).byteLength}},mkdir:async()=>{},
     readFile:async p=>{const rel=p.replace('/home/lucas/.jarvis-voice/','');const r=await fetch('/_test/disk/'+rel);if(!r.ok)throw new Error('ENOENT '+rel);return new Uint8Array(await r.arrayBuffer())}},
 childProcess:{exec:async(cmd)=>{window.__cmds.push(cmd);const m=cmd.match(/-r (\\d+)-(\\d+) -o "([^"]+)"/);await new Promise(r=>setTimeout(r,30));DL.set(m[3],+m[2]-+m[1]+1);return {code:0,stdout:'',stderr:''}}},
 window:`).replace("permissions:{state:async n=>n?'granted':{notifications:'granted',shortcuts:'granted'},request:async()=>({notifications:'granted',shortcuts:'granted'}),",
 "permissions:{state:async n=>n?'granted':{'full-access':'granted',notifications:'granted',shortcuts:'granted'},request:async()=>({'full-access':'granted',notifications:'granted',shortcuts:'granted'}),");
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net/npm/ blob:; connect-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:";
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json'};
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+__dirname+'/audio/silence.wav','--autoplay-policy=no-user-gesture-required']});
 const ctx=await b.newContext({viewport:{width:1440,height:900}});await ctx.grantPermissions(['microphone'],{origin:'http://localhost:8765'});
 const seen=[];
 await ctx.route('**/fonts.googleapis.com/**',r=>r.abort());0&&await ctx.route('**/*',async r=>{const u=new URL(r.request().url());let f=null,cors=false;
   if(u.host==='jarvis.test')f=J+decodeURIComponent(u.pathname);
   else if(u.host==='cdn.jsdelivr.net'&&u.pathname.startsWith('/npm/@huggingface/transformers@3.8.1/dist/')){f=J+'/voice/'+path.basename(u.pathname);cors=true}
   seen.push(u.host+u.pathname.slice(0,60));
   if(!f||!fs.existsSync(f))return r.fulfill({status:404,body:'nf'});
   const h={'content-type':types[path.extname(f)]||'application/octet-stream','content-security-policy':CSP};if(cors)h['access-control-allow-origin']='*';
   r.fulfill({status:200,headers:h,body:fs.readFileSync(f)})});
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{const t=m.text();if(/error|warn/i.test(m.type())&&!/ERR_FAILED|404|net::|Unknown model class/.test(t))errs.push(t.slice(0,200))});
 pg.on('worker',w=>console.log('worker',w.url()));
 await pg.addInitScript(mock);await pg.goto('http://localhost:8765/index.html');await pg.waitForTimeout(2500);
 const o={card:await pg.evaluate(()=>!document.querySelector('#vsetup').hidden),cardText:await pg.textContent('#vsetup')};
 const t0=Date.now();let heard=null;
 for(let i=0;i<150&&!heard;i++){await pg.waitForTimeout(500);heard=await pg.evaluate(()=>{const s=(window.__samples||[]).filter(x=>!x.web&&/online|hear me|voice is working/i.test(x.head));return s.length?s[s.length-1].head.slice(-120):null})}
 o.ms=Date.now()-t0;o.heard=heard;o.cmds=(await pg.evaluate(()=>window.__cmds)).length;o.cmd0=await pg.evaluate(()=>window.__cmds[0]);
 o.hint=await pg.textContent('#vhint');o.st=await pg.textContent('#stVoice');o.meta=await pg.evaluate(()=>{const m=window.__store['brain/meta'];return {voiceSetup:m.voiceSetup,handsFree:m.handsFree}});
 o.jsdelivr=seen.filter(s=>s.startsWith('cdn.jsdelivr')).length;
 for(let i=0;i<120;i++){await pg.waitForTimeout(1000);if(/British neural voice/.test(await pg.evaluate(()=>{document.querySelector('#openV2').click();return document.querySelector('#drB').innerText})))break}
 await pg.click('#drX');await pg.evaluate(()=>{const c=document.querySelector('#speakAll');if(!c.checked)c.click()});


 await pg.waitForTimeout(3000);
 o.engine=await pg.evaluate(async()=>{const {S}=__g();const out={};
   // a fake Claude for the engine and the package
   const real=window.sample;
   const day=new Date().toISOString().slice(0,10);
   window.__pkgCalls=0;
   // the page holds sample in its own closure; drive the engine through its functions instead
   const mk=(t,ind)=>({title:t,industry:ind,problem:'Front desks re-key 40 intake forms a week.',how:'Form → AI extract → CRM → reminder texts.',tools:['Make','Twilio','OpenAI'],whyPay:'Saves 10 hours a week.',setupFee:'$1,500',mrr:'$400/mo',difficulty:'medium (two APIs)',sell:'Cold email office managers.',whyNow:'New vision models read forms reliably.'});
   out.dup1=ideaDup('Dental Intake Autopilot','Dental clinics');
   S.ideas.unshift({id:'eng-a',...mk('Dental Intake Autopilot','Dental clinics'),source:'idea-engine',status:'new',day,at:new Date().toISOString(),kind:'automation'});
   S.ideas.unshift({id:'eng-b',...mk('HVAC Quote Chaser','HVAC contractors'),source:'idea-engine',status:'new',day,at:new Date(Date.now()+1000).toISOString(),kind:'automation'});
   out.dup2=ideaDup('Dental Intake Autopilot Pro','dental clinics');out.notDup=ideaDup('Roofing Storm Lead Router','Roofers');
   S.drawer='mission';S.mcTab='ideas';openDrawer('mission');await new Promise(r=>setTimeout(r,300));S.mcTab='ideas';renderMission();await new Promise(r=>setTimeout(r,200));
   const body=document.querySelector('#drB').innerText;out.hasEngine=/Idea Engine/.test(body);out.cards=(body.match(/Dental Intake Autopilot|HVAC Quote Chaser/g)||[]).length;out.buttons=[...document.querySelectorAll('#drB [data-act="i_st"]')].slice(0,5).map(b=>b.textContent);
   out.oldSections=/Your ideas/.test(body)&&/Astra's lab/.test(body);
   return out});
 o.tools=await pg.evaluate(async()=>{const {S}=__g();const T=[...__g().TOOLS_V5];const g=T.find(t=>t.name==='get_ideas'),st=T.find(t=>t.name==='set_idea_status');
   const before=await g.execute({limit:3});const r1=await st.execute({idea:'newest',status:'rejected'});const r2=await st.execute({idea:'nonexistent thing',status:'approved'});const r3=await st.execute({idea:'Dental',status:'interested'});
   return {before:before.ideas.map(x=>x.title+' · '+x.status),r1,r2,r3}});
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
