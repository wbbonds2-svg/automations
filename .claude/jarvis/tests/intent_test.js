const fs=require('fs');const src=fs.readFileSync(''+__dirname+'/../index.html','utf8');
const a=src.indexOf('/* =============== on this PC'),b=src.indexOf("/* Spotify on the TV: the app calls");
let code=src.slice(a,b);
const log=[];
const S={meta:{},persona:'jarvis',state:'idle',perm:{'full-access':'granted'}};
const SPOT={ready:()=>true,devices:[{name:'LG webOS TV UP7000'}]};
const stubs={S,SPOT,EARS:()=>true,voicePath:async()=>'',ensureFA:async()=>true,desk:{childProcess:{spawn(){return {on(){}}},exec:async()=>({})}},$:()=>({checked:false}),saveMeta(){},speak(){},showResp(){},caption(){},setState(x){S.state=x},saveTurn(){},toast(){},notify(){},tone(){},
 playOnDevice:async(q,d)=>{log.push(['PLAY',q,d]);return {done:1,device:'TV'}},nowIso:()=>'',document:{getElementById(){return null}}};
const fn=new Function(...Object.keys(stubs),code+';return {instantIntent,parseDur,pcTarget,TIMERS};');
const X=fn(...Object.values(stubs));
X.TIMERS.add=(sec,label)=>{log.push(['TIMER',sec,label]);return {set:sec+'s',label}};
globalThis.renderTimers=()=>{};
const cases=['Jarvis, what time is it?','What is the date today','set a timer for 5 minutes','Set a 10 minute timer for the pizza','timer for 90 seconds','set a timer for 1 hour and 30 minutes','set a timer for half an hour','start a timer for two minutes for tea','cancel the timer','play Daft Punk on basement TV','Jarvis play Get Lucky by Daft Punk on the basement TV','play my Discover Weekly playlist','play Songs on the Radio','pause the music','pause','next song','skip','resume','play music on the TV','go back','open YouTube','open spotify','open loopright.com','open the pod bay doors','what is the weather like','how much time is left'];
for(const c of cases){log.length=0;const r=X.instantIntent(c,'voice');console.log(r?'HANDLED':'  ->llm ',c.padEnd(52),JSON.stringify(log))}
console.log(X.parseDur('2-minute'),X.parseDur('an hour and a half'),X.parseDur('45 seconds'));
