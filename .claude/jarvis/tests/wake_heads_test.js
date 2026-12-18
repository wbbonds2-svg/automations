// Wake-word parsing (incl. a name split in two) and the heads-up queue for new mail.
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');
const W=new Function(src.slice(src.indexOf('const JV=new Set('),src.indexOf('const STOPW='))+';return wakeParse')();
for(const t of ['Jarvis, play Daft Punk','Hey Jarvis what time is it','jar vis play some music','Jar vis.','Astra, any ideas?','as tra what do you think','Travis, turn it up','I put the jar in the vis','Extra cheese please','the jar was full'])console.log(t.padEnd(32),JSON.stringify(W(t)));
const said=[];const S={meta:{},persona:'jarvis',state:'idle'};const VX={mode:'wake'};
const H=new Function('S','VX','inApp','$','caption','speak',src.slice(src.indexOf('const HEADS={'),src.indexOf('/* tray icon (Windows system tray)'))+';return HEADS')(S,VX,()=>true,()=>({checked:false}),()=>{},t=>said.push(t));
const hour=new Date().getHours();console.log('(test hour',hour,'— heads-ups only speak 7-22)');
H.mail([{id:'a',status:'open',from:'Old <o@x.com>'}],true);                 // cache: ignored
H.mail([{id:'a',status:'open',from:'Old <o@x.com>'}],false);                // first real load: remembered, silent
H.mail([{id:'a',status:'open'},{id:'b',status:'open',from:'Pam Smith <pam@seva.org>',subject:'Re: Re: Your automation offer'}],false);
H.mail([{id:'a',status:'open'},{id:'b',status:'open'},{id:'c',status:'open',priority:'fyi',from:'News'}],false); // fyi: silent
H.mail([{id:'d',status:'open',from:'x'},{id:'e',status:'open',from:'y'},{id:'b',status:'open'}],false);
S.state='speaking';H.say('the PSSC website job is done.');console.log('queued while speaking:',H.q.length);S.state='idle';H.pump();
console.log(said);process.exit(0);
