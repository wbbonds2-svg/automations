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

 for(let i=0;i<150;i++){await pg.waitForTimeout(1000);const n=await pg.evaluate(()=>Object.keys(__g().NV.acks).length);if(n>=19)break}
 o.acks=await pg.evaluate(()=>{const {NV}=__g();return Object.keys(NV.acks).map(k=>k+' '+NV.acks[k].duration.toFixed(2))});
 await pg.evaluate(()=>{window.__evt=[];window.__ta=performance.now();
   new MutationObserver(()=>__evt.push([Math.round(performance.now()-window.__ta),document.querySelector('#readyTxt').textContent])).observe(document.querySelector('#readyTxt'),{childList:true,characterData:true,subtree:true})});
 o.cmd=await pg.evaluate(async()=>{const {NV,VX,S,actx}=__g();window.__ta=performance.now();VX.heard({mode:'wake',text:'Jarvis, check my calendar for today.'});return {ackUntil:+(NV.ackUntil-actx.currentTime).toFixed(2),mute:VX.muteUntil-Date.now()}});
 for(let i=0;i<600;i++){await pg.waitForTimeout(200);const st=await pg.textContent('#readyTxt');if(i>10&&!/speaking|working|thinking|looking/i.test(st))break}
 o.cmdEvt=await pg.evaluate(()=>__evt.slice(0,8));
 o.q=await pg.evaluate(async()=>{const {NV,VX,S,actx}=__g();window.__evt=[];window.__ta=performance.now();NV.ackUntil=0;VX.heard({mode:'wake',text:'Jarvis, how was my week overall?'});return {ackUntil:NV.ackUntil,fill:!!S.fillT}});
 await pg.waitForTimeout(2600);o.qFill=await pg.evaluate(()=>{const {NV,S,actx}=__g();return {left:+(NV.ackUntil-actx.currentTime).toFixed(2),state:S.state}});
 for(let i=0;i<600;i++){await pg.waitForTimeout(200);const st=await pg.textContent('#readyTxt');if(!/speaking|working|thinking|looking/i.test(st))break}
 o.qEvt=await pg.evaluate(()=>__evt.slice(0,8));
 o.wake=await pg.evaluate(()=>{const {NV,VX,S,actx}=__g();NV.ackUntil=0;VX.heard({mode:'wake',text:'Jarvis.'});return {left:+(NV.ackUntil-actx.currentTime).toFixed(2),state:S.state,mute:VX.muteUntil-Date.now()}});
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
