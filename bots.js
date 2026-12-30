// Bot semplici: ricevono solo l'Observation.
const BV = { A: 10, '3': 8, R: 5, C: 4, F: 3 };
const rk = c => c.split(':')[1];
const forza = c => ['A','3','R','C','F','7','6','5','4','2'].indexOf(rk(c)); // 0 = più forte
function migliorSeme(hand) {
  return SEMI.map(s => {
    const t = hand.filter(c => seme(c) === s);
    const fuori = hand.filter(c => seme(c) !== s && rk(c) === 'A').length;
    const h = x => +t.some(c => rk(c) === x), e = x => hand.filter(c => seme(c) !== s && rk(c) === x).length;
    // Regressione su 1121 mani simulate: punti che il lato del chiamante realizza nella mediana.
    return { s, stima: Math.round(59 + 5 * t.length + 10 * h('A') + 10 * h('3') + 5 * h('R') + 1.5 * e('A') - 2.5 * e('3')) };
  }).sort((a, b) => b.stima - a.stima)[0];
}
const costo = (c, o) => (seme(c) === o.trump ? 100 : 0) + punti([c]) * 3 + (10 - forza(c));
function botAction(o) {
  const seat = o.seat, hand = o.hand;
  if (o.phase === 'ASTA') {
    const min = o.auction.high === null ? o.rules.minBid : o.auction.high + o.rules.bidStep;
    const value = Math.min(min + 1, o.rules.maxBid);
    return value <= migliorSeme(hand).stima ? { type: 'BID', seat, value } : { type: 'PASS', seat };
  }
  if (o.phase === 'SEME') return { type: 'TRUMP', seat, seme: migliorSeme(hand).s };
  const perCosto = [...hand].sort((a, b) => costo(a, o) - costo(b, o));
  if (o.phase === 'SCARTO') return { type: 'DISCARD', seat, cards: perCosto.slice(0, 40 - o.rules.players * (o.rules.players === 5 ? 7 : 6)) };
  if (o.phase === 'CHIAMATA') {
    const card = DECK.find(c => seme(c) === o.trump && !hand.includes(c)) ?? DECK.find(c => seme(c) === o.trump);
    return { type: 'CALL', seat, card };
  }
  return { type: 'PLAY', seat, card: copertura(o) ?? scegliCarta(o) };
}
// Vero se nessuna carta non ancora vista può superare c (briscola "franca").
function franca(c, o) {
  const viste = new Set([...o.hand, ...(o.scarto ?? []), ...o.tricks.flatMap(t => t.plays).map(p => p.card), ...o.trick.plays.map(p => p.card)]);
  return seme(c) === o.trump && !DECK.some(u => !viste.has(u) && seme(u) === o.trump && forza(u) < forza(c));
}
// Convenzione di tavolo: il socio copre se la presa vale almeno 4, se il chiamante esce liscio non di briscola,
// o al suo primo liscio di briscola.
function copertura(o) {
  const t = o.trick.plays;
  if (o.knownPartner !== o.seat || !t.length) return undefined;
  const w = trickWinner(t, o.trump);
  if (w === o.declarer && franca(t.find(p => p.seat === w).card, o)) return undefined;
  const liscioChiamante = t[0].seat === o.declarer && !punti([t[0].card]);
  const giaUscitoBriscola = o.tricks.some(k => k.leader === o.declarer && seme(k.plays[0].card) === o.trump);
  const chiede = liscioChiamante && (seme(t[0].card) !== o.trump || !giaUscitoBriscola);
  if (!chiede && punti(t.map(p => p.card)) < 4) return undefined;
  return o.hand.filter(c => franca(c, o) && trickWinner([...t, { seat: o.seat, card: c }], o.trump) === o.seat)
    .sort((a, b) => forza(b) - forza(a))[0];
}
// Strategia usata dentro le simulazioni.
function politica(hand, trick, me, x) {
  const costoC = c => punti([c]) * 10 + (seme(c) === x.trump ? 15 : 0) + 9 - forza(c);
  const ord = [...hand].sort((a, b) => costoC(a) - costoC(b));
  if (!trick.length) return ord[0];
  const win = trickWinner(trick, x.trump), last = trick.length === x.n - 1;
  const lato = s => s === x.declarer || s === x.partner;
  if (lato(win) === lato(me)) {
    const wc = trick.find(p => p.seat === win).card;
    if (last || (seme(wc) === x.trump && forza(wc) <= 1)) {
      const carico = ord.filter(c => seme(c) !== x.trump).sort((a, b) => punti([b]) - punti([a]))[0];
      if (carico && punti([carico])) return carico;
    }
    return ord[0];
  }
  const v = ord.find(c => trickWinner([...trick, { seat: me, card: c }], x.trump) === me);
  if (!v) return ord[0];
  const posta = punti(trick.map(p => p.card)), pv = punti([v]), soglia = seme(v) === x.trump ? 3 : 1;
  return posta + (last ? pv : 0) >= soglia && (last || pv <= 4 || posta >= 10) ? v : ord[0];
}
// Monte Carlo: distribuisce le carte non viste in modi compatibili e simula il resto della mano.
function scegliCarta(o, K = 250) {
  if (o.hand.length === 1) return o.hand[0];
  const n = o.rules.players, me = o.seat, fatte = [...o.tricks.flatMap(t => t.plays), ...o.trick.plays];
  const note = new Set([...o.hand, ...fatte.map(p => p.card), ...(o.scarto ?? [])]);
  const ignote = DECK.filter(c => !note.has(c));
  const presi = Array(n).fill(0);
  for (const t of o.tricks) presi[t.winner] += punti(t.plays.map(p => p.card));
  const totale = o.hand.map(() => 0);
  for (let k = 0; k < K; k++) {
    const d = [...ignote];
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    // Il chiamante quasi mai scarta briscole: chi non vede lo scarto lo ipotizza senza.
    const sotto = o.scarto ? [] : d.filter(c => seme(c) !== o.trump).slice(0, d.length - o.handSizes.reduce((s, q, i) => s + (i === me ? 0 : q), 0));
    const mazzo = d.filter(c => !sotto.includes(c));
    const mani = o.handSizes.map((q, i) => (i === me ? [...o.hand] : mazzo.splice(0, q)));
    const scarto = o.scarto ?? sotto;
    const holder = fatte.find(p => p.card === o.called)?.seat ?? mani.findIndex(m => m.includes(o.called));
    const x = { n, trump: o.trump, declarer: o.declarer, partner: holder < 0 || holder === o.declarer ? null : holder };
    o.hand.forEach((prima, idx) => {
      const H = mani.map(m => [...m]), pts = [...presi];
      H[me].splice(H[me].indexOf(prima), 1);
      let trick = [...o.trick.plays, { seat: me, card: prima }], turno = me;
      for (;;) {
        if (trick.length === n) {
          const w = trickWinner(trick, o.trump);
          pts[w] += punti(trick.map(p => p.card));
          if (H.every(h => !h.length)) { pts[w] += punti(scarto); break; }
          trick = []; turno = w;
        } else turno = (turno + 1) % n;
        const c = politica(H[turno], trick, turno, x);
        H[turno].splice(H[turno].indexOf(c), 1);
        trick.push({ seat: turno, card: c });
      }
      const lato = pts[x.declarer] + (x.partner === null ? 0 : pts[x.partner]);
      const valore = (lato >= o.target ? 200 : 0) + lato;
      totale[idx] += me === x.declarer || me === x.partner ? valore : -valore;
    });
  }
  // A parità (entro mezzo punto): non sprecare briscole; se l'alleato ha già la presa sicura, caricagli i punti.
  const max = Math.max(...totale), t = o.trick.plays;
  const w = t.length ? trickWinner(t, o.trump) : null;
  const sicura = w !== null && franca(t.find(p => p.seat === w).card, o)
    && (me === o.declarer ? w === o.knownPartner : o.knownPartner === me && w === o.declarer);
  const spreco = c => (seme(c) === o.trump ? 1000 - forza(c) : 0) + (sicura ? -punti([c]) : punti([c]) * 10) - forza(c) / 100;
  return o.hand.filter((_, i) => totale[i] >= max - K / 2).sort((a, c) => spreco(a) - spreco(c))[0];
}
