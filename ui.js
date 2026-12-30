const $ = id => document.getElementById(id);
const nomi = n => ['Tu', 'Anna', 'Bruno', 'Carla', 'Dino', 'Elena'].slice(0, n);
const RN = { A: 'Asso', '3': '3', R: 'Re', C: 'Cavallo', F: 'Fante' };
const SN = { denari: 'Denari', coppe: 'Coppe', bastoni: 'Bastoni', spade: 'Spade' };
const nome = c => `${RN[rk(c)] ?? rk(c)} di ${SN[seme(c)]}`;
const fmt = q => (q > 0 ? '+' : '') + String(q).replace('.', ',');
let totali = [], S, scelte = [], dalMonte = [], pausa = false, avviso = '', partenza, mosse, timer;
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
function nuova(dealer) {
  clearTimeout(timer);
  const players = +$('np').value, sd = seed();
  if (totali.length !== players) totali = Array(players).fill(0);
  dealer = dealer ?? players - 1;
  S = newHand(sd, dealer % players, { ...DEFAULT_RULES, players });
  partenza = { seed: sd, dealer: dealer % players, players }; mosse = [];
  scelte = []; dalMonte = []; pausa = false;
  avviso = S.deals > 1 ? 'Rimescolato: un giocatore aveva solo scartine.' : '';
  render();
}
function fai(a) {
  const prima = S, presi = S.tricks.length;
  S = apply(S, a); mosse.push(a); scelte = [];
  if (prima.phase === 'ASTA' && S.phase === 'ASTA' && S.auction.bids.length === 0) {
    avviso = 'Tutti hanno passato: rimescolato, il mazziere passa a destra.';
    partenza = { seed: S.seed, dealer: (prima.dealer + 1) % S.rules.players, players: S.rules.players }; mosse = [];
  }
  if (a.type === 'TRUMP' && a.seat === 0) dalMonte = prima.monte;
  if (S.tricks.length > presi) { pausa = true; calaLeCarte(); }
  if (prima.phase !== 'FINE' && S.phase === 'FINE') quote(S)?.forEach((q, i) => (totali[i] += q));
  render();
}
// Se chi esce ha solo briscole e l'altra squadra non ne ha più, le prese restanti sono decise.
function calaLeCarte() {
  if (S.phase !== 'GIRO' || S.trick.plays.length) return;
  const lato = i => i === S.declarer || i === S.partner, briscola = c => seme(c) === S.trump;
  if (!S.hands[S.toAct].every(briscola) || S.hands.some((h, i) => lato(i) !== lato(S.toAct) && h.some(briscola))) return;
  avviso = ` Carte calate: le ultime ${S.hands[S.toAct].length} prese erano già decise.`;
  while (S.phase !== 'FINE') {
    const h = S.hands[S.toAct], a = { type: 'PLAY', seat: S.toAct, card: h.find(c => !briscola(c)) ?? h[0] };
    S = apply(S, a); mosse.push(a);
  }
}
const carta = (c, extra = '', tag = 'span') =>
  `<${tag} class="carta ${extra}" data-c="${c}" title="${nome(c)}" aria-label="${nome(c)}"><img src="data:image/jpeg;base64,${IMG[c]}" alt="">${punti([c]) ? `<i>${punti([c])}</i>` : ''}</${tag}>`;
function render() {
  const o = observe(S, 0), N = nomi(S.rules.players), fine = o.phase === 'FINE';
  const presi = N.map((_, i) => o.tricks.filter(t => t.winner === i).reduce((x, t) => x + punti(t.plays.map(p => p.card)), 0));
  const stato = [`Mazziere: ${N[o.dealer]}`];
  if (o.declarer !== undefined) stato.push(`Chiamante: ${N[o.declarer]}, obiettivo ${o.target} (avversari ${121 - o.target})`);
  if (o.trump) stato.push(`Briscola: ${SN[o.trump]}`);
  if (o.called) stato.push(`Carta chiamata: ${nome(o.called)}`);
  if (o.knownPartner === 0) stato.push('Sei il socio');
  else if (o.knownPartner != null) stato.push(`Socio: ${N[o.knownPartner]}`);
  else if (o.knownPartner === null) stato.push('Il chiamante è solo');
  $('stato').innerHTML = stato.map(x => `<span>${x}</span>`).join('');
  const pos = (i, r) => { const a = 2 * Math.PI * i / N.length; return `left:${50 + r * Math.sin(a)}%;top:${50 + r * Math.cos(a)}%`; };
  const posto = i => {
    const b = [...o.auction.bids].reverse().find(x => x.seat === i);
    const info = o.phase === 'ASTA' ? (b ? b.bid : '') : `${presi[i]} punti`;
    return `<div class="posto ${o.toAct === i && !pausa ? 'turno' : ''}" style="${pos(i, 39)}"><strong>${N[i]}</strong><em>${[i === o.dealer ? 'mazziere' : '', i === o.declarer ? 'chiama' : ''].join(' ')}</em><span>${o.handSizes[i]} carte</span><span>${info}</span></div>`;
  };
  $('avversari').innerHTML = N.map((_, i) => i).slice(1).reverse().map(posto).join('');
  $('io').innerHTML = posto(0);
  const t = pausa || fine ? o.tricks.at(-1) : o.trick;
  $('banco').innerHTML = t.plays.map(p => `<figure style="${pos(p.seat, 19)}" title="${N[p.seat]}">${carta(p.card)}</figure>`).join('');
  const mio = o.toAct === 0 && !pausa;
  let msg = avviso, az = '';
  if (pausa) { msg = `Presa a ${N[t.winner]}: ${punti(t.plays.map(p => p.card))} punti.`; az = '<button id="avanti">Continua</button>'; }
  else if (fine) {
    const r = o.result, lato = r.declarerSide.map(i => N[i]).join(' e ');
    msg = `${lato}: ${r.declarerPoints} punti su ${o.target}. ${r.made ? 'Chiamata riuscita.' : 'Chiamata fallita.'}${r.cappotto ? ' Cappotto!' : ''}` + avviso;
    az = `<button id="prossima">Prossima mano</button><p>Monte: ${o.scarto.map(nome).join(', ')} (${punti(o.scarto)} punti, a ${N[o.tricks.at(-1).winner]}).</p><p>Punti: ${N.map((n, i) => `${n} ${r.points[i]}`).join(', ')}.</p><p>${quote(S) ? `Quote della mano: ${N.map((n, i) => `${n} ${fmt(quote(S)[i])}`).join(', ')}.` : 'Mano non conteggiata: punteggio non definito per questo caso.'}</p><p>Partita: ${N.map((n, i) => `${n} ${fmt(totali[i])}`).join(', ')}.</p><details><summary>Dati della mano, da incollare se trovi un errore</summary><textarea readonly rows="4">${JSON.stringify({ ...partenza, mosse })}</textarea></details>`;
  } else if (mio && o.phase === 'ASTA') {
    const min = o.auction.high === null ? o.rules.minBid : o.auction.high + 1;
    msg += ` Asta: ${o.auction.high === null ? 'nessuna offerta' : `offerta ${o.auction.high} di ${N[o.auction.highSeat]}`}.`;
    az = `<input id="v" type="number" min="${min}" max="120" value="${min}" aria-label="Offerta"><button id="offri">Offri</button><button id="passa">Passa</button>`;
  } else if (mio && o.phase === 'SEME') { msg = 'Dichiara il seme di briscola, a monte coperto.'; az = SEMI.map(s => `<button data-s="${s}">${SN[s]}</button>`).join(''); }
  else if (mio && o.phase === 'SCARTO') { const k = 40 - S.rules.players * (S.rules.players === 5 ? 7 : 6); msg = `Scegli ${k} carte da scartare. Il pallino segna quelle arrivate dal monte.`; az = `<button id="scarta" ${scelte.length === k ? '' : 'disabled'}>Scarta (${scelte.length}/${k})</button>`; }
  else if (mio && o.phase === 'CHIAMATA') { msg = 'Chiama la carta del socio.'; az = DECK.filter(c => seme(c) === o.trump).map(c => carta(c, '', 'button')).join(''); }
  else if (mio) msg = 'Tocca a te.';
  else msg += ` Gioca ${N[o.toAct]}…`;
  $('msg').textContent = msg; $('azioni').innerHTML = az;
  $('mano').innerHTML = [...o.hand].sort((a, b) => SEMI.indexOf(seme(a)) - SEMI.indexOf(seme(b)) || forza(a) - forza(b))
    .map(c => carta(c, `${scelte.includes(c) ? 'scelta' : ''} ${o.phase === 'SCARTO' && dalMonte.includes(c) ? 'monte' : ''}`, 'button')).join('');
  $('storico').innerHTML = o.tricks.map(x => `<li>${x.plays.map(p => `${N[p.seat]}: ${nome(p.card)}`).join(', ')}. Presa a ${N[x.winner]}.</li>`).join('');
  clearTimeout(timer);
  if (!pausa && !fine && o.toAct !== 0) timer = setTimeout(() => fai(botAction(observe(S, S.toAct))), 650);
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  const c = el.dataset.c, seat = 0;
  if (el.id === 'nuova') return nuova();
  if (el.id === 'prossima') return nuova(S.dealer + 1);
  if (el.id === 'avanti') { pausa = false; return render(); }
  if (S.toAct !== 0 || pausa) return;
  if (el.id === 'passa') fai({ type: 'PASS', seat });
  else if (el.id === 'offri') {
    const value = +$('v').value;
    if (legalActions(S).some(a => a.value === value)) fai({ type: 'BID', seat, value });
    else $('msg').textContent = `Offerta non valida: un numero intero da ${$('v').min} a 120.`;
  }
  else if (el.dataset.s) fai({ type: 'TRUMP', seat, seme: el.dataset.s });
  else if (el.id === 'scarta') fai({ type: 'DISCARD', seat, cards: scelte });
  else if (c && S.phase === 'CHIAMATA' && el.parentElement.id === 'azioni') fai({ type: 'CALL', seat, card: c });
  else if (c && S.phase === 'SCARTO') { scelte = scelte.includes(c) ? scelte.filter(x => x !== c) : [...scelte, c]; render(); }
  else if (c && S.phase === 'GIRO') fai({ type: 'PLAY', seat, card: c });
});
nuova();
