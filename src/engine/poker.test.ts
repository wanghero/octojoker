import { describe, expect, it } from 'vitest';
import type { OwnedOctoJoker, PlayingCard, Rank, Suit } from '../types';
import { createInitialHandLevels } from '../data/hands';
import { evaluatePokerHand, resolvePlayedHand } from './poker';

const card = (id: string, suit: Suit, rank: Rank, enhancement: PlayingCard['enhancement'] = 'none'): PlayingCard => ({
  id,
  suit,
  rank,
  enhancement,
  bonusChips: 0,
});

describe('OctoJoker Poker Evaluator & Scoring Pipeline', () => {
  it('identifies all major poker hand types including wheel straight and royal flush', () => {
    const levels = createInitialHandLevels();

    const royal = [
      card('1', 'spades', 10),
      card('2', 'spades', 11),
      card('3', 'spades', 12),
      card('4', 'spades', 13),
      card('5', 'spades', 14),
    ];
    expect(evaluatePokerHand(royal, levels).handType).toBe('royal_flush');

    const wheel = [
      card('1', 'spades', 14),
      card('2', 'hearts', 2),
      card('3', 'diamonds', 3),
      card('4', 'clubs', 4),
      card('5', 'hearts', 5),
    ];
    expect(evaluatePokerHand(wheel, levels).handType).toBe('straight');

    const pair = [card('1', 'diamonds', 3), card('2', 'spades', 3), card('3', 'hearts', 13)];
    const pairRes = evaluatePokerHand(pair, levels);
    expect(pairRes.handType).toBe('pair');
    expect(pairRes.scoringCardIds).toEqual(['1', '2']);
  });

  it('matches original OCTOJOKER pair score (3♦ + 3♠ => (10+3+3) × 2 = 32)', () => {
    const res = resolvePlayedHand({
      playedCards: [card('a', 'diamonds', 3), card('b', 'spades', 3)],
      remainingHandCards: [],
      jokers: [],
      handLevels: createInitialHandLevels(),
      money: 10,
      handsLeftAfterPlay: 3,
      discardsLeft: 3,
    });
    expect(res.finalChips).toBe(16);
    expect(res.finalMult).toBe(2);
    expect(res.totalScore).toBe(32);
  });

  it('applies Boss Blind debuffs correctly (Eye of Abyss debuffs Spades)', () => {
    const res = resolvePlayedHand({
      playedCards: [card('a', 'diamonds', 3), card('b', 'spades', 3)],
      remainingHandCards: [],
      jokers: [],
      handLevels: createInitialHandLevels(),
      money: 10,
      handsLeftAfterPlay: 3,
      discardsLeft: 3,
      bossEffect: 'debuff_spades',
    });
    // 10 base + 3 (3♦) + 0 (debuffed 3♠) = 13 chips × 2 mult = 26
    expect(res.finalChips).toBe(13);
    expect(res.totalScore).toBe(26);
  });

  it('triggers OctoJokers left-to-right including Kanaloa, Cthulhu, Mimic & Tidal Metronome', () => {
    const flushSpades = [
      card('1', 'spades', 2),
      card('2', 'spades', 5),
      card('3', 'spades', 8),
      card('4', 'spades', 10),
      card('5', 'spades', 14),
    ];
    const jokers: OwnedOctoJoker[] = [
      { uid: 'j1', defId: 'kanaloa', scalingValue: 0 }, // Flush +10 mult
      { uid: 'j2', defId: 'cthulhu', scalingValue: 0 }, // ×2.5 mult, +25 chips per spade (5×25=125)
      { uid: 'j3', defId: 'mimic_octo', scalingValue: 0 }, // copies Cthulhu -> ×2.5 mult, +125 chips
      { uid: 'j4', defId: 'tidal_metronome', scalingValue: 4 }, // scales to +6 mult
    ];
    const res = resolvePlayedHand({
      playedCards: flushSpades,
      remainingHandCards: [],
      jokers,
      handLevels: createInitialHandLevels(),
      money: 10,
      handsLeftAfterPlay: 2,
      discardsLeft: 3,
    });
    // Base flush: 35 chips, 4 mult
    // Cards: 2+5+8+10+11 = 36 => 71 chips
    // Kanaloa: mult 4+10 = 14
    // Cthulhu: chips 71+125=196, mult 14×2.5=35
    // Mimic(Cthulhu): chips 196+125=321, mult 35×2.5=87.5
    // Metronome: scales 4->6, mult 87.5+6=93.5
    expect(res.finalChips).toBe(321);
    expect(res.finalMult).toBe(93.5);
    expect(res.jokerScaleUpdates.j4).toBe(6);
    expect(res.totalScore).toBe(Math.round(321 * 93.5));
  });
});
