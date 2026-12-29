const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs');
const html=fs.readFileSync('briscola-in-5.html','utf8');
const esiti={};
for(let k=0;k<30;k++){
  const err=[],vc=new VirtualConsole();vc.on('jsdomError',e=>err.push(String(e.detail?.stack||e.message).slice(0,300)));
  let coda=[];
  const d=new JSDOM(html,{runScripts:'dangerously',virtualConsole:vc,beforeParse(w){
    Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto});w.structuredClone=structuredClone;
    w.setTimeout=f=>{coda=[f];return 1};w.clearTimeout=()=>{coda=[]};}});
  const w=d.window,$=i=>w.document.getElementById(i);
  let esito='';
  if(k%2){w.document.getElementById('np').value='6';w.document.getElementById('nuova').click()}
  for(let n=0;n<600&&!esito;n++){
    if(err.length)esito='errore '+err[0];
    else if(coda.length){const f=coda.shift();try{f()}catch(e){esito='eccezione '+e.stack.slice(0,300)}}
    else if($('offri')){ if(k%3===0)$('v').value=+$('v').min+[0,10,40][n%3]; $('offri').click(); }
    else if($('avanti'))$('avanti').click();
    else if(w.eval('S.phase')==='FINE')esito='mano completata'+($('storico').children.length===(k%2?6:7)?'':' (storico errato)');
    else if(w.eval('S.toAct')===0){const p=w.eval('S.phase');
      if(p==='SEME')w.document.querySelector('[data-s]').click();
      else if(p==='SCARTO'){ if($('scarta').disabled){const q=[...$('mano').children].filter(c=>!c.classList.contains('scelta'));q[0].click()} else $('scarta').click(); }
      else if(p==='CHIAMATA')$('azioni').children[0].click();
      else if(p==='GIRO')$('mano').children[0].click();
      else esito='bloccato in '+p; }
    else esito='bot fermo '+w.eval('S.phase');
  }
  esito=esito||'limite';esiti[esito]=(esiti[esito]||0)+1;
}
console.log(esiti);
