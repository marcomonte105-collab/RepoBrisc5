import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHand, apply, legalActions, observe, trickWinner, punti, DECK, DEFAULT_RULES } from './engine.ts';
import type { State, Action } from './engine.ts';

const cards = (s: State) => [...s.hands.flat(), ...s.monte,
  ...s.tricks.flatMap(t => t.plays), ...s.trick.plays].map(x => typeof x === 'string' ? x : x.card);

for (const players of [5, 6] as const) {
  test(`mani casuali a ${players}: invarianti`, () => {
    for (let seed = 1; seed <= 300; seed++) {
      let s = newHand(seed, 0, { ...DEFAULT_RULES, players }), k = seed;
      while (s.phase !== 'FINE') {
        const acts = legalActions(s);
        k = (k * 48271) % 2147483647;
        // in asta passa spesso, per arrivare a fine asta rapidamente
        const a: Action = s.phase === 'ASTA' && k % 3 ? acts[0] : acts[k % acts.length];
        s = apply(s, a);
        assert.equal(new Set(cards(s)).size, 40);
        assert.equal(cards(s).length, 40);
      }
      assert.equal(s.result!.points.reduce((x, y) => x + y), 120);
    }
  });
}

test('presa: briscola batte asso di uscita; fuori seme non vince', () => {
  assert.equal(trickWinner([{ seat: 0, card: 'coppe:A' }, { seat: 1, card: 'denari:2' }], 'denari'), 1);
  assert.equal(trickWinner([{ seat: 0, card: 'coppe:2' }, { seat: 1, card: 'spade:A' }], 'denari'), 0);
  assert.equal(punti(DECK), 120);
});

test('asta a 120 chiude subito; tutti passano ruota il mazziere', () => {
  const s = newHand(7, 0);
  assert.equal(apply(s, { type: 'BID', seat: s.toAct!, value: 120 }).phase, 'SEME');
  let p = s;
  for (let i = 0; i < 5; i++) p = apply(p, { type: 'PASS', seat: p.toAct! });
  assert.equal(p.phase, 'ASTA');
  assert.notEqual(p.dealer, s.dealer);
});

test('observe non espone mani altrui né seed', () => {
  const o = observe(newHand(3, 0), 2) as Record<string, unknown>;
  for (const key of ['hands', 'monte', 'seed', 'partner']) assert.ok(!(key in o));
  assert.equal(o.scarto, undefined);
});

import { quote } from './engine.ts';
test('quote: fasce, cappotto, casi indefiniti', () => {
  const s = (target: number, made: boolean, cappotto: any = null, partner: any = 1) =>
    ({ rules: { players: 5 }, target, declarer: 0, partner, result: { made, cappotto, points: [0, 0, 0, 0, 0] } }) as any;
  for (const [x, q] of [[60, .5], [80, .5], [81, 1], [100, 1], [101, 1.5], [119, 1.5], [120, 3]])
    assert.deepEqual(quote(s(x, true)), [2 * q, q, -q, -q, -q]);
  assert.deepEqual(quote(s(90, false, 'avversari')), [-4, -2, 2, 2, 2]);
  assert.deepEqual(quote(s(120, true, 'chiamante')), [6, 3, -3, -3, -3]);
  assert.equal(quote(s(90, true, null, null)), null);
});
