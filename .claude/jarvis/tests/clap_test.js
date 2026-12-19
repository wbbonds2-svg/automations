// Double-clap detector on synthetic audio: claps out of quiet, speech-like sound, a single clap, a slow pair.
const src=require('fs').readFileSync(__dirname+'/../index.html','utf8');const a=src.indexOf('const CLAP={'),b=src.indexOf('const VX={');
const mk=()=>new Function(src.slice(a,b)+';return CLAP')();
const SR=16000,F=512,ms=F/SR*1000;
function frames(spec){const out=[];let t=0;for(const [kind,dur] of spec){const n=Math.round(dur/ms);for(let i=0;i<n;i++){const f=new Float32Array(F);
  for(let j=0;j<F;j++){const noise=(Math.random()-.5)*.01;let x=noise;
    if(kind==='clap'&&i===0)x+=Math.exp(-j/60)*.9*Math.sin(j*1.7);           // ~4 ms sharp transient
    if(kind==='speech')x+=.25*Math.sin(j/3+i)*(.6+.4*Math.sin(i/2));          // sustained voiced sound
    f[j]=x}out.push({f,t});t+=ms}}return out}
function run(name,spec){const C=mk();let hits=0;for(const {f,t} of frames(spec)){let s=0,pk=0;for(let i=0;i<f.length;i+=4){const x=f[i];s+=x*x;if(Math.abs(x)>pk)pk=Math.abs(x)}if(C.feed(pk,Math.sqrt(s/(f.length/4)),t))hits++}console.log(name.padEnd(34),hits)}
run('double clap (0.35 s apart) → 1',[['q',500],['clap',350],['clap',300],['q',500]]);
run('single clap → 0',[['q',500],['clap',400],['q',800]]);
run('claps 1.2 s apart → 0',[['q',500],['clap',1200],['clap',300],['q',300]]);
run('talking → 0',[['q',300],['speech',1500],['q',200],['speech',900],['q',300]]);
run('clap during talking → 0',[['speech',600],['clap',300],['speech',600]]);
run('two double claps → 2',[['q',400],['clap',300],['clap',2000],['clap',300],['clap',400]]);
