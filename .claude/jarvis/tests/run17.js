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

 for(let i=0;i<120;i++){await pg.waitForTimeout(1000);if(await pg.evaluate(()=>__g().VX.ready))break}
 o.quiet=await pg.evaluate(async()=>{const {VX}=__g();const buf=await (await fetch('/tests/audio/fakemic.wav')).arrayBuffer();
   const ctx=new OfflineAudioContext(1,1,16000);const dec=await ctx.decodeAudioData(buf);const oc=new OfflineAudioContext(1,Math.ceil(dec.duration*16000),16000);const src=oc.createBufferSource();src.buffer=dec;src.connect(oc.destination);src.start();
   const pcm=(await oc.startRendering()).getChannelData(0);const clip=pcm.slice(0,16000*4.6);let pk=0;for(const x of clip)pk=Math.max(pk,Math.abs(x));
   const got=[];window.__wm=[];const om=VX.w.onmessage;VX.w.onmessage=e=>{const m=e.data||{};window.__wm.push(JSON.stringify(m).slice(0,160));if(m.type==='text'&&m.mode==='file')got.push(m.text);else om.call(VX.w,e)};
   const run=async(scale,raw)=>{const n=got.length;const a=clip.map(x=>x*scale);VX.w.postMessage({type:'transcribe',audio:a,raw});for(let i=0;i<200&&got.length===n;i++)await new Promise(r=>setTimeout(r,100));return got[n]};
   const out={peak:+pk.toFixed(3)};const full=pcm;const seg=pcm.slice(16000*1.6,16000*5.4);const runA=async(arr,scale,raw)=>{const n=got.length;VX.w.postMessage({type:'transcribe',audio:arr.map(x=>x*scale),raw});for(let i=0;i<200&&got.length===n;i++)await new Promise(r=>setTimeout(r,100));return got[n]};out.full=await runA(full,1,true);out.seg=await runA(seg,1,true);out.segQuietRaw=await runA(seg,.02,true);out.segQuietLeveled=await runA(seg,.02,false);out.segVeryQuietRaw=await runA(seg,.006,true);out.segVeryQuietLeveled=await runA(seg,.006,false);out.normal=await run(1,true);out.quietRaw=await run(0.02,true);out.quietLeveled=await run(0.02,false);out.veryQuietRaw=await run(0.006,true);out.veryQuietLeveled=await run(0.006,false);VX.w.onmessage=om;out.msgs=window.__wm.slice(0,8);out.dur=+dec.duration.toFixed(2);return out});
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
