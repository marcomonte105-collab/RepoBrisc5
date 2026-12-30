const fs=require('fs');
eval(fs.readFileSync('build/core.js','utf8')+fs.readFileSync('bots.js','utf8').replace('K = 250','K = 30')+`
const [from,to]=process.argv.slice(2).map(Number);
for(let seed=from;seed<to;seed++){
  let r=seed>>>0; Math.random=()=>((r=(Math.imul(r,1664525)+1013904223)>>>0)/4294967296);
  let S=newHand(seed,seed%5,DEFAULT_RULES), who=S.toAct, m=0;
  const hand=[...S.hands[who]], tr=migliorSeme(hand).s;
  S=apply(S,{type:'BID',seat:who,value:80});
  while(S.phase==='ASTA') S=apply(S,{type:'PASS',seat:S.toAct});
  while(S.phase!=='FINE'){ r=(seed*7919+ ++m*104729)>>>0; S=apply(S,botAction(observe(S,S.toAct))); }
  const t=hand.filter(c=>seme(c)===tr), has=x=>+t.some(c=>c.endsWith(':'+x)), est=x=>hand.filter(c=>seme(c)!==tr&&c.endsWith(':'+x)).length;
  console.log(JSON.stringify([1,t.length,has('A'),has('3'),has('R'),est('A'),est('3'),S.result.declarerPoints]));
}`);
