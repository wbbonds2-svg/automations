// news: which questions route to a live lookup, and the feed backup (Google News RSS, Reddit RSS, Hacker News API) with canned answers
const fs=require('fs');const src=fs.readFileSync(__dirname+'/../index.html','utf8');
const wl=src.split('\n').find(l=>l.startsWith('const WX_RX='))||'';const rx=wl+'\n'+src.slice(src.indexOf('const WORLD_RX='),src.indexOf('function liveKind'));const lk=src.slice(src.indexOf('function liveKind'),src.indexOf('// "who is Ashlyn"'));
const fn=new Function('knowsName',rx+lk+';return liveKind');const liveKind=fn(()=>false);
for(const q of ['Is there anything major in the world that should know about right now like big things happening','anything big happening today','what are the headlines','whats going on in the world','current events','any news about the Seahawks','what is on my calendar','what is happening with my clients','how old is Drake'])console.log((liveKind(q)||'-').padEnd(8),q);
const nj=src.slice(src.indexOf('const NEWS_UA='),src.indexOf('/* learn a skill'));
const G=`<rss><channel><item><title>Big storm hits Seattle - The Seattle Times</title><source url="x">The Seattle Times</source><pubDate>Fri, 18 Dec 2026</pubDate><link>https://news.google.com/a</link></item><item><title><![CDATA[Fed holds rates & signals cuts - Reuters]]></title><source>Reuters</source></item></channel></rss>`;
const R=`<feed><entry><title>Small business owners: what automation saved you the most time?</title><link href="https://www.reddit.com/r/smallbusiness/comments/1"/></entry></feed>`;
const cmds=[];const desk={childProcess:{exec:async c=>{cmds.push(c);const u=c.match(/"(https:[^"]+)"/)[1];if(/news\.google/.test(u))return {stdout:G};if(/reddit/.test(u))return {stdout:R};if(/topstories/.test(u))return {stdout:'[11,12]'};if(/item\/11/.test(u))return {stdout:'{"title":"Show HN: an AI agent","url":"https://x.dev","score":300}'};return {stdout:'{"title":"Other","score":5}'}}}};
const N=new Function('desk','S',nj+';return {getNews,headlineText,rssItems}')(desk,{vsep:'\\'});
(async()=>{const g=await N.getNews({});console.log(g.source,JSON.stringify(g.items));console.log('say:',N.headlineText(g));
  const t=await N.getNews({topic:'Seahawks'});console.log(t.source,cmds.slice(-1)[0].slice(0,150));
  const r=await N.getNews({source:'reddit',subreddit:'r/smallbusiness'});console.log(r.source,JSON.stringify(r.items));
  const h=await N.getNews({source:'hackernews'});console.log(h.source,JSON.stringify(h.items));
  console.log('curl.exe used:',cmds.every(c=>c.startsWith('curl.exe -s -L')));})();
