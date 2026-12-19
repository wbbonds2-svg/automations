globalThis.addEventListener=globalThis.addEventListener||(()=>{}); // the page code registers listeners on load
// Custom routines: save (normalized), trigger by phrase, steps run through the instant commands, list, delete.
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');
const code=src.slice(src.indexOf('/* =============== on this PC'),src.indexOf("/* Spotify on the TV: the app calls"));
const log=[];const S={meta:{},persona:'jarvis',state:'idle',perm:{'full-access':'granted'},events:[],calLoaded:true};
const stubs={S,ask:(q,o)=>log.push(['ASK',q]),SPOT:{ready:()=>false,devices:[]},VX:{mode:'wake'},EARS:()=>true,$:()=>({checked:false}),saveMeta:p=>Object.assign(S.meta,p),speak:t=>log.push(['SPEAK',t]),
  showResp:(q,a)=>log.push(['SHOW',a]),caption(){},setState(){},saveTurn(){},toast(){},notify(){},tone(){},nowIso:()=>'now',needsList:()=>[],hm:()=>'',ymd:()=>'',today:()=>'',NAME:()=>'Lucas',inApp:()=>true,
  document:{getElementById(){return null},hasFocus:()=>false},voicePath:async()=>'',ensureFA:async()=>true,desk:{},fetch:async()=>({text:async()=>''}),btoa:s=>Buffer.from(s,'binary').toString('base64')};
const X=new Function(...Object.keys(stubs),code+';return {instantIntent,saveRoutine,routines,LGTV,PCCTL};')(...Object.values(stubs));
X.LGTV.ready=()=>true;X.LGTV.up=async(app,n)=>{log.push(['TV UP',app||'(on)'])
;return {woke:true,launched:app}};X.PCCTL.run=async c=>{log.push(['PC',c]);return {volume:20}};
console.log(JSON.stringify(X.saveRoutine('Jarvis, Movie Time!',['turn on the TV','open Netflix on the TV','set the computer volume to 20','give me an update'])));
console.log(JSON.stringify(X.routines()));
(async()=>{for(const c of ['movie time','Jarvis, movie time.','what routines do I have']){log.length=0;const r=X.instantIntent(c,'voice');await new Promise(x=>setTimeout(x,9000));console.log((r?'HANDLED ':'  ->llm ')+c,'\n   ',JSON.stringify(log))}
  console.log(X.instantIntent('delete the movie time routine','voice'),JSON.stringify(X.routines()));process.exit(0)})();
