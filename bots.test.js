const test=require('node:test'),assert=require('node:assert'),fs=require('fs');
eval(fs.readFileSync('build/core.js','utf8')+fs.readFileSync('bots.js','utf8')+`
const s=SEMI[0], alt=SEMI[1], c=(x,r)=>DECK.find(k=>seme(k)===x&&k.endsWith(':'+r));
const obs=(lead,tricks=[])=>({seat:1,knownPartner:1,declarer:0,trump:s,hand:[c(s,'A'),c(alt,'2')],tricks,trick:{plays:[{seat:0,card:lead}]}});
test('copre il liscio fuori briscola',()=>assert.equal(copertura(obs(c(alt,'4'))),c(s,'A')));
test('copre il primo liscio di briscola',()=>assert.equal(copertura(obs(c(s,'4'))),c(s,'A')));
test('al secondo liscio di briscola povero non copre',()=>assert.equal(copertura(obs(c(s,'4'),[{leader:0,plays:[{seat:0,card:c(s,'2')}]}])),undefined));
`);
