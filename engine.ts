// Engine puro Briscola in 5/6. Posti numerati in senso antiorario: "a destra" = seat + 1.
export type Seme = 'denari' | 'coppe' | 'bastoni' | 'spade';
export type Rango = 'A' | '3' | 'R' | 'C' | 'F' | '7' | '6' | '5' | '4' | '2';
export type Card = `${Seme}:${Rango}`;
export type Seat = number;

export const SEMI: Seme[] = ['denari', 'coppe', 'bastoni', 'spade'];
const RANGHI: Rango[] = ['A', '3', 'R', 'C', 'F', '7', '6', '5', '4', '2']; // dal più forte
const PUNTI: Partial<Record<Rango, number>> = { A: 11, '3': 10, R: 4, C: 3, F: 2 };
export const DECK: Card[] = SEMI.flatMap(s => RANGHI.map(r => `${s}:${r}` as Card));

export const seme = (c: Card) => c.split(':')[0] as Seme;
const rango = (c: Card) => c.split(':')[1] as Rango;
export const punti = (cards: Card[]) => cards.reduce((t, c) => t + (PUNTI[rango(c)] ?? 0), 0);

export interface Rules {
  players: 5 | 6;
  minBid: number; bidStep: number; maxBid: number;
  redealOnBlankHand: boolean;
}
export const DEFAULT_RULES: Rules = { players: 5, minBid: 60, bidStep: 1, maxBid: 120, redealOnBlankHand: true };
const handSize = (r: Rules) => (r.players === 5 ? 7 : 6);
const monteSize = (r: Rules) => 40 - r.players * handSize(r);

export type Phase = 'ASTA' | 'SEME' | 'SCARTO' | 'CHIAMATA' | 'GIRO' | 'FINE';
export interface Play { seat: Seat; card: Card }
export interface Trick { leader: Seat; plays: Play[]; winner?: Seat }
export interface Result {
  points: number[]; declarerSide: Seat[]; declarerPoints: number;
  made: boolean; cappotto: 'chiamante' | 'avversari' | null;
}
export interface State {
  rules: Rules; seed: number; deals: number; dealer: Seat;
  phase: Phase; toAct: Seat | null;
  hands: Card[][]; monte: Card[];
  auction: { bids: { seat: Seat; bid: number | 'passo' }[]; passed: Seat[]; high: number | null; highSeat: Seat | null };
  declarer?: Seat; target?: number; trump?: Seme; called?: Card; partner?: Seat | null;
  trick: Trick; tricks: Trick[]; result?: Result;
}
export type Action =
  | { type: 'BID'; seat: Seat; value: number }
  | { type: 'PASS'; seat: Seat }
  | { type: 'TRUMP'; seat: Seat; seme: Seme }
  | { type: 'DISCARD'; seat: Seat; cards: Card[] }
  | { type: 'CALL'; seat: Seat; card: Card }
  | { type: 'PLAY'; seat: Seat; card: Card };

// PRNG riproducibile (mulberry32). Stato a 32 bit: per il multiplayer usare crypto lato server.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Distribuisce; ogni rimescolamento passa il mazzo a destra. */
export function newHand(seed: number, dealer: Seat, rules: Rules = DEFAULT_RULES): State {
  const random = rng(seed), n = rules.players, h = handSize(rules);
  for (let deals = 1; ; deals++, dealer = (dealer + 1) % n) {
    const d = [...DECK];
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    const hands = Array.from({ length: n }, (_, s) => d.slice(s * h, (s + 1) * h));
    if (rules.redealOnBlankHand && hands.some(x => punti(x) === 0)) continue;
    return {
      rules, seed, deals, dealer, phase: 'ASTA', toAct: (dealer + 1) % n,
      hands, monte: d.slice(n * h),
      auction: { bids: [], passed: [], high: null, highSeat: null },
      trick: { leader: 0, plays: [] }, tricks: [],
    };
  }
}

function combos(cards: Card[], k: number): Card[][] {
  if (k === 0) return [[]];
  return cards.flatMap((c, i) => combos(cards.slice(i + 1), k - 1).map(x => [c, ...x]));
}

export function legalActions(s: State): Action[] {
  const seat = s.toAct;
  if (seat === null) return [];
  const { minBid, bidStep, maxBid } = s.rules;
  switch (s.phase) {
    case 'ASTA': {
      const out: Action[] = [{ type: 'PASS', seat }];
      const from = s.auction.high === null ? minBid : s.auction.high + bidStep;
      for (let value = from; value <= maxBid; value++) out.push({ type: 'BID', seat, value });
      return out;
    }
    case 'SEME': return SEMI.map(x => ({ type: 'TRUMP', seat, seme: x }));
    case 'SCARTO': return combos(s.hands[seat], monteSize(s.rules)).map(cards => ({ type: 'DISCARD', seat, cards }));
    case 'CHIAMATA': return DECK.filter(c => seme(c) === s.trump).map(card => ({ type: 'CALL', seat, card }));
    case 'GIRO': return s.hands[seat].map(card => ({ type: 'PLAY', seat, card }));
    default: return [];
  }
}

function isLegal(s: State, a: Action): boolean {
  if (a.seat !== s.toAct) return false;
  if (a.type === 'DISCARD') {
    return s.phase === 'SCARTO' && a.cards.length === monteSize(s.rules)
      && new Set(a.cards).size === a.cards.length && a.cards.every(c => s.hands[a.seat].includes(c));
  }
  const given = a as unknown as Record<string, unknown>; // indipendente dall'ordine delle chiavi
  return legalActions(s).some(x => Object.entries(x).every(([k, v]) => given[k] === v));
}

export function trickWinner(plays: Play[], trump: Seme): Seat {
  const suit = plays.some(p => seme(p.card) === trump) ? trump : seme(plays[0].card);
  return plays.filter(p => seme(p.card) === suit)
    .sort((a, b) => RANGHI.indexOf(rango(a.card)) - RANGHI.indexOf(rango(b.card)))[0].seat;
}

function score(s: State): Result {
  const points = Array<number>(s.rules.players).fill(0);
  for (const t of s.tricks) points[t.winner!] += punti(t.plays.map(p => p.card));
  points[s.tricks.at(-1)!.winner!] += punti(s.monte);
  const declarerSide = s.partner == null ? [s.declarer!] : [s.declarer!, s.partner];
  const declarerPoints = declarerSide.reduce((t, i) => t + points[i], 0);
  return {
    points, declarerSide, declarerPoints, made: declarerPoints >= s.target!,
    cappotto: declarerPoints === 120 ? 'chiamante' : declarerPoints === 0 ? 'avversari' : null,
  };
}

/** Restituisce un nuovo stato; lancia su azione illegale. */
export function apply(prev: State, a: Action): State {
  if (!isLegal(prev, a)) throw new Error(`Azione illegale in ${prev.phase}: ${JSON.stringify(a)}`);
  const s = structuredClone(prev), n = s.rules.players, au = s.auction;
  const next = (seat: Seat) => (seat + 1) % n;
  switch (a.type) {
    case 'BID':
    case 'PASS': {
      au.bids.push({ seat: a.seat, bid: a.type === 'BID' ? a.value : 'passo' });
      if (a.type === 'BID') { au.high = a.value; au.highSeat = a.seat; }
      else au.passed.push(a.seat);
      if (au.passed.length === n) return newHand(rng(s.seed)() * 2 ** 32, next(s.dealer), s.rules);
      // Al massimo nessuno può rilanciare: l'asta si chiude subito.
      if (au.high === s.rules.maxBid || (au.high !== null && au.passed.length === n - 1)) {
        s.declarer = au.highSeat!; s.target = au.high!;
        s.phase = 'SEME'; s.toAct = s.declarer;
        return s;
      }
      let seat = next(a.seat);
      while (au.passed.includes(seat)) seat = next(seat);
      s.toAct = seat;
      return s;
    }
    case 'TRUMP':
      s.trump = a.seme; s.hands[a.seat].push(...s.monte); s.monte = []; s.phase = 'SCARTO';
      return s;
    case 'DISCARD':
      s.hands[a.seat] = s.hands[a.seat].filter(c => !a.cards.includes(c));
      s.monte = [...a.cards]; s.phase = 'CHIAMATA';
      return s;
    case 'CALL': {
      s.called = a.card;
      const holder = s.hands.findIndex(h => h.includes(a.card));
      s.partner = holder === -1 || holder === s.declarer ? null : holder; // -1 = nello scarto
      s.phase = 'GIRO'; s.trick = { leader: s.declarer!, plays: [] };
      return s;
    }
    case 'PLAY': {
      s.hands[a.seat] = s.hands[a.seat].filter(c => c !== a.card);
      s.trick.plays.push({ seat: a.seat, card: a.card });
      if (s.trick.plays.length < n) { s.toAct = next(a.seat); return s; }
      const winner = trickWinner(s.trick.plays, s.trump!);
      s.tricks.push({ ...s.trick, winner });
      s.trick = { leader: winner, plays: [] };
      s.toAct = winner;
      if (s.tricks.length === handSize(s.rules)) { s.phase = 'FINE'; s.toAct = null; s.result = score(s); }
      return s;
    }
  }
}

/** Unico input di bot e coach: nessuna informazione nascosta, nessun seed. */
export function observe(s: State, seat: Seat) {
  const played = [...s.tricks, s.trick].flatMap(t => t.plays.map(p => p.card));
  const revealed = s.called !== undefined && played.includes(s.called);
  const isDeclarer = seat === s.declarer;
  const soloKnown = isDeclarer && s.called !== undefined && s.partner === null;
  const knownPartner = s.phase === 'FINE' || revealed || soloKnown ? s.partner
    : seat === s.partner ? seat : undefined; // undefined = ignoto
  return structuredClone({
    seat, rules: s.rules, dealer: s.dealer, phase: s.phase, toAct: s.toAct,
    hand: s.hands[seat], handSizes: s.hands.map(h => h.length),
    scarto: (isDeclarer || s.phase === 'FINE') && ['CHIAMATA', 'GIRO', 'FINE'].includes(s.phase) ? s.monte : undefined,
    auction: s.auction, declarer: s.declarer, target: s.target, trump: s.trump, called: s.called,
    knownPartner, trick: s.trick, tricks: s.tricks, result: s.result,
  });
}
export type Observation = ReturnType<typeof observe>;

/** Quote di partita della mano. null: caso non ancora definito (chiamante da solo, tavolo a 6). */
export function quote(s: State): number[] | null {
  const r = s.result, x = s.target;
  if (!r || x === undefined || s.rules.players !== 5 || s.partner == null) return null;
  const base = x === 120 ? 3 : x > 100 ? 1.5 : x > 80 ? 1 : 0.5;
  const q = (r.cappotto && x !== 120 ? 2 * base : base) * (r.made ? 1 : -1);
  return r.points.map((_, i) => (i === s.declarer ? 2 * q : i === s.partner ? q : -q));
}
