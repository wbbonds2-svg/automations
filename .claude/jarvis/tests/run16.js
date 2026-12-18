const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const J=path.resolve(__dirname,'..');
let mock=fs.readFileSync(__dirname+'/mock12.txt','utf8');
mock=mock.replace("const desktop={window:",`const DL=new Map();window.__cmds=[];
const desktop={os:{homedir:async()=>'/home/lucas',platform:async()=>'linux'},
 fs:{stat:async p=>{const r=await fetch('/_test/disk/'+p.replace('/home/lucas/.jarvis-voice/',''));if(!r.ok)throw new Error('ENOENT');return {size:(await r.arrayBuffer()).byteLength}},mkdir:async()=>{},
     readFile:async p=>{const rel=p.replace('/home/lucas/.jarvis-voice/','');const r=await fetch('/_test/disk/'+rel);if(!r.ok)throw new Error('ENOENT '+rel);return new Uint8Array(await r.arrayBuffer())}},
 childProcess:{exec:async(cmd)=>{window.__cmds.push(cmd);const m=cmd.match(/-r (\\d+)-(\\d+) -o "([^"]+)"/);await new Promise(r=>setTimeout(r,30));DL.set(m[3],+m[2]-+m[1]+1);return {code:0,stdout:'',stderr:''}}},
 tray:{set:async o=>{(window.__tray=window.__tray||[]).push(o);return true},remove:async()=>{}},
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

 for(let i=0;i<150;i++){await pg.waitForTimeout(1000);const n=await pg.evaluate(()=>Object.keys(__g().NV.acks).length);if(n>=19)break}

 await pg.waitForTimeout(1500);
 o.tray=await pg.evaluate(()=>{const T=window.__tray||[];return {count:T.length,last:T.length?{tip:T[T.length-1].toolTip,menu:T[T.length-1].menu.map(m=>m.label||'-'),png:T[T.length-1].icon.slice(0,22)}:null}});
 o.trayStates=await pg.evaluate(async()=>{const {S}=__g();const seen=[];for(const st of ['listening','working','speaking','idle']){const n=(window.__tray||[]).length;setState(st);await new Promise(r=>setTimeout(r,120));const T=window.__tray;seen.push(T.length>n?T[T.length-1].toolTip:'(no update)')}return seen});
 o.pause=await pg.evaluate(async()=>{const {VX}=__g();const T=window.__tray;await T[T.length-1].menu[0].click();await new Promise(r=>setTimeout(r,400));const L=window.__tray[window.__tray.length-1];const r={mode:VX.mode,tip:L.toolTip,first:L.menu[0].label};
   await L.menu[0].click();await new Promise(r=>setTimeout(r,400));const L2=window.__tray[window.__tray.length-1];r.after={mode:VX.mode,tip:L2.toolTip,first:L2.menu[0].label};return r});
 o.voiceCmds=await pg.evaluate(async()=>{const {S,NV}=__g();const out={};S.lastSpoken='Two replies are waiting on you.';const sub=t=>{document.querySelector('#q').value=t;document.querySelector('#askf').requestSubmit()};
   sub('say that again');await new Promise(r=>setTimeout(r,300));out.again=document.querySelector('#ra').textContent;const s0=S.meta.nspeed_jarvis;sub('talk a bit slower');await new Promise(r=>setTimeout(r,500));out.slower=[s0,S.meta.nspeed_jarvis,document.querySelector('#ra').textContent];sub('normal speed');await new Promise(r=>setTimeout(r,500));out.normal=S.meta.nspeed_jarvis;return out});
 o.clap=await pg.evaluate(async()=>{const {VX,S}=__g();stopSpeak();await new Promise(r=>setTimeout(r,800));S.meta.clap=true;setState('idle');const F=512;const mkf=k=>{const f=new Float32Array(F);for(let j=0;j<F;j++)f[j]=(Math.random()-.5)*.01+(k?Math.exp(-j/60)*.9*Math.sin(j*1.7):0);return f};
   const seq=[...Array(15).fill(0),1,...Array(10).fill(0),1,...Array(15).fill(0)];for(const k of seq){VX.frame(mkf(k));await new Promise(r=>setTimeout(r,32))}
   await new Promise(r=>setTimeout(r,200));const st=S.state;S.meta.clap=false;setState('idle');
   for(const k of seq){VX.frame(mkf(k));await new Promise(r=>setTimeout(r,32))}return {onWithClap:st,offWithoutSwitch:S.state}});
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
