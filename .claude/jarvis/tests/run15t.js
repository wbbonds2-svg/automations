const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const J=path.resolve(__dirname,'..');
let mock=fs.readFileSync(__dirname+'/mock12.txt','utf8');
mock=mock.replace("const desktop={window:",`const DL=new Map();window.__cmds=[];window.__mem=new Map();window.__xi=[];
window.__mem.set('/home/lucas/.jarvis-voice/elevenlabs.key',new TextEncoder().encode('test-key'));
window.__wav=sec=>{const sr=24000,n=Math.round(sr*sec),pad=Math.round(sr*.2),tot=n+2*pad,b=new ArrayBuffer(44+tot*2),v=new DataView(b);const w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
 w(0,'RIFF');v.setUint32(4,36+tot*2,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,tot*2,true);
 for(let i=0;i<n;i++)v.setInt16(44+(pad+i)*2,Math.round(Math.sin(i/6)*9000),true);return new Uint8Array(b)};
const desktop={os:{homedir:async()=>'/home/lucas',platform:async()=>'linux'},
 fs:{stat:async p=>{if(window.__mem.has(p))return {size:window.__mem.get(p).length};const r=await fetch('/_test/disk/'+p.replace('/home/lucas/.jarvis-voice/',''));if(!r.ok)throw new Error('ENOENT');return {size:(await r.arrayBuffer()).byteLength}},mkdir:async()=>{},
     writeFile:async(p,d)=>{window.__mem.set(p,typeof d==='string'?new TextEncoder().encode(d):new Uint8Array(d))},
     readFile:async(p,enc)=>{if(window.__mem.has(p)){const b=window.__mem.get(p);return enc==='utf8'?new TextDecoder().decode(b):b.slice()}const rel=p.replace('/home/lucas/.jarvis-voice/','');const r=await fetch('/_test/disk/'+rel);if(!r.ok)throw new Error('ENOENT '+rel);const b=new Uint8Array(await r.arrayBuffer());return enc==='utf8'?new TextDecoder().decode(b):b}},
 childProcess:{exec:async(cmd)=>{window.__cmds.push(cmd);
   if(cmd.includes('api.elevenlabs.io')){const out=cmd.match(/-o "([^"]+)"/)[1];await new Promise(r=>setTimeout(r,250));
     if(cmd.includes('/v1/voices')){window.__mem.set(out,new TextEncoder().encode(JSON.stringify({voices:[{voice_id:'dan',name:'Daniel',labels:{accent:'british',gender:'male'}},{voice_id:'ali',name:'Alice',labels:{accent:'british',gender:'female'}}]})));return {code:0,stdout:'200',stderr:''}}
     const req=(cmd.match(/@"([^"]+xi-req[^"]*)"/)||[])[1];const raw=req&&(MEM.get(req)||(window.__mem.get(req)&&new TextDecoder().decode(window.__mem.get(req))));const body=raw?JSON.parse(raw):{};window.__xi.push({out:out.split('/').pop(),text:body.text,model:body.model_id});
     if(window.__xiFail&&window.__xi.length>=window.__xiFail){window.__mem.set(out,new TextEncoder().encode('{"detail":{"status":"quota_exceeded","message":"You have 0 credits remaining"}}'));return {code:0,stdout:'401',stderr:''}}
     window.__mem.set(out,window.__wav(0.25+String(body.text||'').length*0.045));return {code:0,stdout:'200',stderr:''}}
   const m=cmd.match(/-r (\d+)-(\d+) -o "([^"]+)"/);await new Promise(r=>setTimeout(r,30));if(m)DL.set(m[3],+m[2]-+m[1]+1);return {code:0,stdout:'',stderr:''}},
   spawn(){return {stdout:{on(){}},stderr:{on(){}},on(){},kill:async()=>{}}}},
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

 for(let i=0;i<90;i++){await pg.waitForTimeout(1000);const r=await pg.evaluate(()=>{const {XI,NV}=__g();return {voices:XI.voices.length,acks:Object.keys(NV.acks).filter(k=>k.startsWith('xi:')).length,nv:NV.ready}});if(r.acks>=19&&r.nv){o.boot=r;break}o.boot=r}
 o.xiAcks=await pg.evaluate(()=>{const {NV}=__g();return Object.keys(NV.acks).filter(k=>k.startsWith('xi:')).slice(0,4).map(k=>k+' '+NV.acks[k].duration.toFixed(2))});
 o.primary=await pg.evaluate(()=>{const {XI}=__g();return {primary:XI.primary(),pick:[XI.pick('jarvis'),XI.pick('astra')]}});
 await pg.evaluate(()=>{const c=document.querySelector('#speakAll');if(!c.checked)c.click();window.__xi.length=0});
 const run=async()=>{await pg.fill('#q','give me a quick status');const tA=Date.now();await pg.press('#q','Enter');let first=0;
   for(let i=0;i<900;i++){await pg.waitForTimeout(100);const st=await pg.textContent('#readyTxt');if(!first&&/speaking/i.test(st))first=Date.now()-tA;if(first&&!/speaking|working|thinking/i.test(st))break}
   return {firstAudioMs:first,doneMs:Date.now()-tA,calls:await pg.evaluate(()=>window.__xi.map(x=>x.out+' | '+x.text)),engine:await pg.evaluate(()=>__g().S.lastEngine),dead:await pg.evaluate(()=>__g().XI.dead)}};
 o.stream=await run();
 await pg.evaluate(()=>{window.__xi.length=0;window.__xiFail=2;window.__trace=[];const {S}=__g();let last='';setInterval(()=>{const k=S.lastEngine+'|'+S.speakId+'|'+S.state;if(k!==last){last=k;window.__trace.push(Math.round(performance.now())+' '+k)}},100);
   const NVs=__g().NV;const os=NVs.speak.bind(NVs);NVs.speak=(t,v,sp)=>{window.__trace.push('NV.speak '+t.slice(0,40));return os(t,v,sp)}});
 o.fail=await run();await pg.waitForTimeout(3000);o.trace=await pg.evaluate(()=>window.__trace);o.after=await pg.evaluate(()=>__g().S.lastEngine);
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
