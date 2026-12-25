const fs=require('fs');const src=fs.readFileSync(''+__dirname+'/../index.html','utf8');
const a=src.indexOf('const SPOT={'),b=src.indexOf('/* Windows mic:');
const code=src.slice(a,b);
const S={meta:{},vsep:'\\'};
const TV={on:false,ups:[]};const LGTV={ready:()=>true,up:async(app,dev)=>{TV.ups.push([app,dev]);TV.on=true;return {woke:true,launched:'Spotify'}}};
const fn=new Function('S','EARS','voicePath','desk','cq','SP_API','SP_REDIRECT','renderMusic','saveMeta','LGTV','speak','caption','HEAR',code+';return SPOT');
const SPOT=fn(S,()=>true,async()=>'',{},x=>x,'','',()=>{},()=>{},LGTV,t=>console.log('   (says)',t),()=>{},{refresh:async()=>{},playlist:()=>null});S.lastVia='voice';
const calls=[];const window_state={active:true};
const art=(n,id)=>({name:n,uri:'spotify:artist:'+id});const trk=(n,ar,id)=>({name:n,uri:'spotify:track:'+id,artists:[{name:ar}]});
SPOT.api=async(m,p,body)=>{calls.push(m+' '+decodeURIComponent(p));
  if(p==='/me/player/devices')return {code:200,body:{devices:[{id:'pc',name:'LUCAS-PC',type:'Computer',is_active:false},...(TV.on?[{id:'tv1',name:'LG webOS TV UP7000',type:'TV',is_active:false}]:[])]}};
  if(p.startsWith('/me/player/play'))return {code:204,body:null};
  if(p==='/me')return {code:200,body:{id:'lucas123'}};
  if(p==='/me/player'&&m==='GET')return window_state.active?{code:200,body:{device:{id:'d1',name:'LG webOS TV UP7000',volume_percent:40,supports_volume:true},is_playing:true,item:{name:'Get Lucky',artists:[{name:'Daft Punk'},{name:'Pharrell Williams'}],album:{name:'Random Access Memories'}},shuffle_state:false,repeat_state:'off'}}:{code:204,body:null};
  if(p.startsWith('/me/player/volume'))return {code:204,body:null};
  if(p.startsWith('/me/player/queue'))return window_state.active?{code:204,body:null}:{code:404,body:{error:{message:'No active device'}}};
  if(p.startsWith('/me/player/shuffle')||p.startsWith('/me/player/repeat'))return {code:204,body:null};
  if(p.startsWith('/artists/dp/top-tracks'))return {code:200,body:{tracks:[{name:'One More Time',uri:'spotify:track:omt',artists:[{name:'Daft Punk'}]}]}};
  if(p.startsWith('/me/playlists'))return {code:200,body:{items:[{name:'Gym Mix',uri:'spotify:playlist:gym'},{name:'Discover Weekly',uri:'spotify:playlist:dw'},null]}};
  if(p.startsWith('/search')){const q=new URLSearchParams(p.split('?')[1]);const qq=q.get('q'),t=q.get('type');
    if(t==='track'&&/track:Get Lucky artist:Daft Punk/.test(qq))return {code:200,body:{tracks:{items:[trk('Get Lucky (Radio Edit)','Daft Punk','x1'),trk('Get Lucky','Daft Punk','gl')]}}};
    if(t==='track,artist'&&/^Daft Punk$/i.test(qq))return {code:200,body:{artists:{items:[art('Daft Punk','dp')]},tracks:{items:[trk('One More Time','Daft Punk','omt')]}}};
    if(t==='track,artist'&&/^weeknd$/i.test(qq))return {code:200,body:{artists:{items:[art('The Weeknd','wk')]},tracks:{items:[trk('Blinding Lights','The Weeknd','bl')]}}};
    if(t==='track,artist'&&/^Blinding Lights$/i.test(qq))return {code:200,body:{artists:{items:[art('Blinding Lights Tribute','zz')]},tracks:{items:[trk('Blinding Lights','The Weeknd','bl')]}}};
    if(t==='playlist')return {code:200,body:{playlists:{items:[null,{name:'Lofi Beats',uri:'spotify:playlist:lofi'}]}}};
    if(t==='album')return {code:200,body:{albums:{items:[{name:'Discovery',uri:'spotify:album:disc',artists:[{name:'Daft Punk'}]}]}}};
    return {code:200,body:{}}}
  return {code:404,body:{}}};
(async()=>{
 for(const [n,f] of [['vol up',()=>SPOT.volume({delta:15})],['vol 120',()=>SPOT.volume({set:120})],['now',()=>SPOT.nowPlaying()],['queue song',()=>SPOT.queue('Get Lucky by Daft Punk')],['queue artist',()=>SPOT.queue('Daft Punk')],['shuffle',()=>SPOT.mode('shuffle',true)],['repeat',()=>SPOT.mode('repeat','track')]]){calls.length=0;console.log(n.padEnd(14),JSON.stringify(await f()),calls.filter(c=>!c.startsWith('GET /search')).join(' ; '))}
 window_state.active=false;
 {const t0=Date.now();const r=await SPOT.play('Daft Punk','basement TV');console.log('TV off → play',JSON.stringify(r),'ups',JSON.stringify(TV.ups),Math.round((Date.now()-t0)/1000)+'s');
  TV.ups.length=0;const r2=await SPOT.play('Daft Punk','basement TV');console.log('TV on → play',JSON.stringify(r2),'ups',JSON.stringify(TV.ups));
  TV.on=false;LGTV.ready=()=>false;const r3=await SPOT.play('Daft Punk','basement TV');console.log('no TV setup',JSON.stringify(r3).slice(0,160));LGTV.ready=()=>true;}for(const [n,f] of [['idle vol',()=>SPOT.volume({delta:15})],['idle now',()=>SPOT.nowPlaying()],['idle queue',()=>SPOT.queue('Get Lucky by Daft Punk')]])console.log(n.padEnd(14),JSON.stringify(await f()));
 for(const q of ['Daft Punk','Get Lucky by Daft Punk','my Discover Weekly playlist','the playlist Gym Mix','lofi beats playlist','my liked songs','the Weeknd','Weeknd songs','Blinding Lights','Discovery album by Daft Punk','some Daft Punk']){calls.length=0;const r=await SPOT.find(q);console.log(q.padEnd(32),JSON.stringify(r))}})();
