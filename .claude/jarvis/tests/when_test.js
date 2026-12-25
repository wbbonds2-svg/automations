globalThis.addEventListener=globalThis.addEventListener||(()=>{}); // the page code registers listeners on load
// parseWhen + reminder intents, at a fixed "now" (Fri Dec 18 2026, 9:15 AM local)
const fs=require('fs');const src=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=src.slice(src.indexOf('/* =============== on this PC'),src.indexOf("/* Spotify on the TV: the app calls"));
const S={meta:{},persona:'jarvis',state:'idle'};const said=[];
const stubs={S,SPOT:{ready:()=>false},EARS:()=>false,$:()=>({checked:false}),saveMeta(){},speak(){},showResp(q,a){console.log("    say:",a)},caption(){},setState(){},saveTurn(){},toast(){},notify(){},tone(){},nowIso:()=>'',
  ymd:d=>d.toISOString().slice(0,10),today:()=>new Date().toISOString().slice(0,10),document:{getElementById(){return null}}};
const X=new Function(...Object.keys(stubs),code+';return {parseWhen,instantIntent,TIMERS,sayQuick};')(...Object.values(stubs));
globalThis.renderTimers=()=>{};
const now=new Date(2026,11,18,9,15);const fmt=ms=>new Date(ms).toLocaleString('en-US',{weekday:'short',hour:'numeric',minute:'2-digit'});
for(const t of ['at 3 to call Pam','to call Pam at 3pm','at 3:30 pm to send the invoice','tomorrow at 9 to call the bank','tonight at 8 to text Sam','in 20 minutes to check the oven','to stretch in an hour and a half','at noon to eat','at 7 to go to the gym','at 9 to check email','at 15:45 to leave','to call 3 clients','at 12 to have lunch','in 45 seconds to test']){
  const w=X.parseWhen(t,now);console.log(t.padEnd(36),w?fmt(w.end)+'  | rest: '+w.rest.replace(/\s+/g,' ').trim():'(no time)')}
const out=[];const origSay=X.sayQuick;
for(const c of ['Jarvis, remind me at 3 to call Pam.','remind me in 20 minutes to check the oven','set a reminder for tomorrow at 9am to send the Seva invoice','remind me to buy milk','what reminders do I have','cancel the reminder about the oven','what are my reminders','set a 5 minute timer','cancel all reminders','any reminders']){
  const r=X.instantIntent(c,'text');console.log((r?'HANDLED ':'  ->llm ')+c.padEnd(60),JSON.stringify(X.TIMERS.list.map(x=>x.kind+':'+x.label)))}
process.exit(0);
