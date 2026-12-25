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
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+__dirname+'/audio/silence.wav','--autoplay-policy=no-user-gesture-required','--disable-gpu']});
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


 for(let i=0;i<300;i++){await pg.waitForTimeout(1000);const r=await pg.evaluate(()=>{const {NV,VX}=__g();return NV.ready&&VX.ready});if(r)break}

 o.whisperCpu=await pg.evaluate(async()=>{const buf=await (await fetch('/tests/audio/fakemic.wav')).arrayBuffer();const dec=await new OfflineAudioContext(1,1,16000).decodeAudioData(buf);
   const oc=new OfflineAudioContext(1,Math.ceil(dec.duration*16000),16000);const s=oc.createBufferSource();s.buffer=dec;s.connect(oc.destination);s.start();const pcm=(await oc.startRendering()).getChannelData(0);
   const w=new Worker('/voice/stt-worker.js',{type:'module'});const t0=performance.now();const out={};
   return await new Promise(res=>{w.onmessage=async e=>{const m=e.data||{};if(m.type==='need'){const r=await fetch('/_test/disk/'+m.rel);if(r.ok){const b=await r.arrayBuffer();w.postMessage({type:'file',id:m.id,bytes:b},[b])}else{
         // split files: join the 15 MB parts
         const parts=[];for(let i=0;;i++){const p=await fetch('/_test/disk/'+m.rel+'.part'+i);if(!p.ok)break;parts.push(new Uint8Array(await p.arrayBuffer()))}
         if(!parts.length){w.postMessage({type:'file',id:m.id,error:'missing '+m.rel});return}const n=parts.reduce((a,b)=>a+b.length,0),o=new Uint8Array(n);let k=0;for(const p of parts){o.set(p,k);k+=p.length}w.postMessage({type:'file',id:m.id,bytes:o.buffer},[o.buffer])}return}
       if(m.type==='ready'){out.loadMs=Math.round(performance.now()-t0);out.asr=m.asr;w.postMessage({type:'transcribe',audio:pcm.slice(16000*1.6,16000*5.4)});return}
       if(m.type==='text'){if(!out.a){out.a=m.text;out.aMs=m.ms;w.postMessage({type:'transcribe',audio:pcm.slice(16000*5.8,16000*8.8)});return}out.b=m.text;out.bMs=m.ms;w.terminate();res(out)}
       if(m.type==='error'){out.error=m.message;w.terminate();res(out)}};
     w.postMessage({type:'init',asr:'whisper',device:'wasm'});setTimeout(()=>res({...out,timeout:true}),900000)})});
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
