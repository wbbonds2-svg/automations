const fs=require('fs');const src=fs.readFileSync(__dirname+'/../index.html','utf8');
const code=src.slice(src.indexOf('const SPOT={'),src.indexOf('/* Windows mic:'));const ups=[];
const LGTV={ready:()=>true,up:async(a,d)=>{ups.push(d);return {woke:true}}};
const SPOT=new Function('S','EARS','voicePath','desk','cq','SP_API','SP_REDIRECT','renderMusic','saveMeta','LGTV','speak','caption',code+';return SPOT')({meta:{},lastVia:'text'},()=>true,async()=>'',{},x=>x,'','',()=>{},()=>{},LGTV,()=>{},()=>{});
SPOT.api=async(m,p)=>p==='/me/player/devices'?{code:200,body:{devices:[]}}:{code:200,body:{}};
(async()=>{for(const d of ['kitchen speaker','basement TV','']){ups.length=0;const r=await Promise.race([SPOT.play('Daft Punk',d),new Promise(x=>setTimeout(()=>x({timeout:true}),3000))]);console.log(JSON.stringify(d).padEnd(18),'TV woken:',ups.length?'yes':'no','|',JSON.stringify(r).slice(0,90))}process.exit(0)})();
