const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const J=path.resolve(__dirname,'..');
let mock=fs.readFileSync(__dirname+'/mock11.txt','utf8').replace("window.__lastInput=JSON.stringify(input).slice(-1500)","window.__lastInput=JSON.stringify(input).slice(-4000);(window.__askLog=window.__askLog||[]).push(JSON.stringify(input).slice(-2600,-1900))");
mock=mock.replace("if(p==='/me/player/devices')",`if(p==='/me/playlists')return [200,{items:[{name:'Chill Mix',uri:'spotify:playlist:chill',tracks:{total:40}},{name:'Throwbacks',uri:'spotify:playlist:tb',tracks:{total:25}},{name:'Pam Bonds Favorites',uri:'spotify:playlist:pam',tracks:{total:9}}]}];
  if(p==='/me/player'&&o.request==='GET')return [200,{device:{id:'d1',name:'LG webOS TV UP7000'},is_playing:true,shuffle_state:false}];
  if(p==='/me/player/shuffle'){window.__shuf=u.search;return [204,null]}
  if(p==='/me/player/devices')`);
mock=mock.replace("const desktop={window:",`const DL=new Map();window.__cmds=[];
const desktop={os:{homedir:async()=>'/home/lucas',platform:async()=>'linux'},
 fs:{stat:async p=>{const r=await fetch('/_test/disk/'+p.replace('/home/lucas/.jarvis-voice/',''));if(!r.ok)throw new Error('ENOENT');return {size:(await r.arrayBuffer()).byteLength}},mkdir:async()=>{},
     readFile:async p=>{const rel=p.replace('/home/lucas/.jarvis-voice/','');const r=await fetch('/_test/disk/'+rel);if(!r.ok)throw new Error('ENOENT '+rel);return new Uint8Array(await r.arrayBuffer())}},
 childProcess:{exec:async(cmd)=>{window.__cmds.push(cmd);const m=cmd.match(/-r (\\d+)-(\\d+) -o "([^"]+)"/);await new Promise(r=>setTimeout(r,30));DL.set(m[3],+m[2]-+m[1]+1);return {code:0,stdout:'',stderr:''}}},
 window:`).replace("permissions:{state:async n=>n?'granted':{notifications:'granted',shortcuts:'granted'},request:async()=>({notifications:'granted',shortcuts:'granted'}),",
 "permissions:{state:async n=>n?'granted':{'full-access':'granted',notifications:'granted',shortcuts:'granted'},request:async()=>({'full-access':'granted',notifications:'granted',shortcuts:'granted'}),");
const CSP="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://cdn.jsdelivr.net/npm/ blob:; connect-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:";
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json'};
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+__dirname+'/audio/fakemic.wav','--autoplay-policy=no-user-gesture-required']});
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
 await pg.click('#openV2');await pg.waitForTimeout(500);
 await pg.fill('#spid','0123456789abcdef0123456789abcdef');await pg.click('[data-act="spconn"]');await pg.waitForTimeout(1500);
 const href=await pg.getAttribute('a[href*="accounts.spotify.com/authorize"]','href');const au=new URL(href);o.auth={client:au.searchParams.get('client_id'),redirect:au.searchParams.get('redirect_uri'),scope:au.searchParams.get('scope'),pkce:au.searchParams.get('code_challenge_method'),spawn:await pg.evaluate(()=>window.__spawn.args.slice(-1)[0])};
 await pg.evaluate(st=>window.__spawn.emit('LINE:GET /callback?code=CODE1&state='+st+' HTTP/1.1\r\n'),au.searchParams.get('state'));await pg.waitForTimeout(2000);
 o.afterAuth=(await pg.innerText('#drB')).match(/SPOTIFY ON YOUR TV[\s\S]{0,160}/)?.[0];await pg.click('#drX');
 const say=async(t,ms)=>{await pg.evaluate(t=>{window.__spBody=null;send(t,true)},t);await pg.waitForTimeout(ms||3500);return {samples:await pg.evaluate(()=>{const a=(window.__samples||[]).slice(window.__sn||0).map(x=>x.head.slice(-80));window.__sn=(window.__samples||[]).length;return a}),confirm:await pg.evaluate(()=>{const {S}=__g();return S.hearConfirm&&S.hearConfirm.text}),reply:await pg.textContent('#ra'),body:await pg.evaluate(()=>window.__spBody),shuf:await pg.evaluate(()=>window.__shuf)}};
 await pg.evaluate(()=>{window.__sn=(window.__samples||[]).length});o.t1=await say('shuffle my chill micks on the basement TV');o.pl1=await pg.evaluate(()=>__g().HEAR.pl.length);
 o.t2=await say('play my chill mix playlist');
 o.t3=await say('play ham bond favorites',2000);o.t3.asks=await pg.evaluate(()=>window.__askLog);o.t3.pending=await pg.evaluate(()=>{const {S}=__g();return S.hearConfirm&&S.hearConfirm.text});
 o.t4=await say('yes',3500);
 o.t5=await say('shuffle my chilled mix',1500);o.t5.pending=await pg.evaluate(()=>{const {S}=__g();return S.hearConfirm&&S.hearConfirm.text});o.t6=await say('no',1500);o.t6.pending=await pg.evaluate(()=>{const {S}=__g();return S.hearConfirm});
 o.typed=await pg.evaluate(async()=>{document.querySelector('#q').value='shuffle my chill micks';document.querySelector('#askf').requestSubmit();await new Promise(r=>setTimeout(r,3000));return document.querySelector('#ra').textContent});
 o.claude=await pg.evaluate(async()=>{const {S}=__g();window.__lastInput='';send('dig through my emails and find harbour ledger',true);await new Promise(r=>setTimeout(r,4000));return {raw:S.heardRaw,sent:(window.__lastInput||'').slice(-900)}});
 console.log(JSON.stringify(o,null,1));console.log('ERR',errs.slice(0,8));await b.close()})();
