// Fixes from the afternoon review: pause routing, far-off reminders, TV wake only for the TV.
globalThis.addEventListener=globalThis.addEventListener||(()=>{});
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');
const code=src.slice(src.indexOf('/* =============== on this PC'),src.indexOf("/* Spotify on the TV: the app calls"));
const log=[];let st=null;const S={meta:{},persona:'jarvis',state:'idle'};
const SPOT={ready:()=>true,state:async()=>st};
const stubs={S,SPOT,playOnDevice:async(w,d)=>{log.push('SPOTIFY '+w);return {done:true,device:'TV'}},EARS:()=>true,voicePath:async()=>'',ensureFA:async()=>true,desk:{},saveMeta(){},toast(){},notify(){},tone(){},speak(){},caption(){},showResp(){},setState(){},nowIso:()=>'',document:{getElementById(){return null},hasFocus:()=>false}};
const X=new Function(...Object.keys(stubs),code+';return {mediaRoute,PCCTL,TIMERS};')(...Object.values(stubs));
X.PCCTL.run=async c=>{log.push('PC '+c);return {done:1}};
(async()=>{
  for(const [label,state] of [['Spotify paused on the TV',{device:{id:'d'},is_playing:false}],['Spotify playing',{device:{id:'d'},is_playing:true}],['no Spotify session',null]]){
    st=state;for(const w of ['pause','resume','next']){log.length=0;await X.mediaRoute(w);console.log(label.padEnd(26),w.padEnd(7),'→',log.join(', '))}}
  globalThis.renderTimers=()=>{};const fired=[];X.TIMERS.fire=x=>fired.push(x.label);X.TIMERS.save=()=>{};
  X.TIMERS.list=[];const far={id:'r1',end:Date.now()+30*864e5,label:'renew domain',kind:'reminder'};X.TIMERS.list.push(far);X.TIMERS.arm(far);
  await new Promise(r=>setTimeout(r,300));console.log('reminder in 30 days fired early?',fired.length?'YES (bug)':'no');process.exit(0)})();
