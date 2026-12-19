if(/second-brain memory/.test(input)){window.__cPrompt=input;if(window.__cEmpty)return {merge:[],archive:[]};
 const ids=[...input.matchAll(/\[([^\]]+)\] [0-9-]+ \((\w+)\)\*? ([^\n]+)/g)].map(m=>({id:m[1],t:m[3]}));
 const a=ids.find(x=>/paid Lucas \$400/.test(x.t)),b=ids.find(x=>/totaling \$700/.test(x.t)),z=ids.find(x=>/\$0 revenue/.test(x.t));
 return {merge:a&&b?[{ids:[b.id,a.id],text:'Senior Tech paid Lucas $700 in two payments ($400 and $300) on 2026-12-18.'}]:[],archive:z?[{id:z.id,why:'superseded by the payments'}]:[]}}
