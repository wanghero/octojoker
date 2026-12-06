import type {
  BossEffectId,
  HandEvalResult,
  HandTypeId,
  OwnedOctoJoker,
  PlayingCard,
  PlayResolution,
  ScoreStep,
} from '../types';
import { getHandBaseStats, HAND_TYPE_MAP } from '../data/hands';
import { OCTOJOKER_MAP } from '../data/octojokers';
import { getCardBaseChips } from './deck';

export function isCardDebuffed(card: PlayingCard, bossEffect?: BossEffectId): boolean {
  if (!bossEffect) return false;
  switch (bossEffect) {
    case 'debuff_spades':
      return card.suit === 'spades';
    case 'debuff_hearts':
      return card.suit === 'hearts';
    case 'debuff_diamonds':
      return card.suit === 'diamonds';
    case 'debuff_clubs':
      return card.suit === 'clubs';
    case 'debuff_faces':
      return card.rank >= 11 && card.rank <= 13;
    default:
      return false;
  }
}

function checkStraight(cards: PlayingCard[]): boolean {
  if (cards.length !== 5) return false;
  const ranks = cards.map((c) => c.rank).sort((a, b) => a - b);
  const unique = new Set(ranks);
  if (unique.size !== 5) return false;
  // Standard consecutive
  if (ranks[4] - ranks[0] === 4) return true;
  // Ace-low wheel: A, 2, 3, 4, 5 -> [2, 3, 4, 5, 14]
  if (ranks[0] === 2 && ranks[1] === 3 && ranks[2] === 4 && ranks[3] === 5 && ranks[4] === 14) {
    return true;
  }
  return false;
}

export function evaluatePokerHand(
  cards: PlayingCard[],
  handLevels: Record<HandTypeId, number>,
): HandEvalResult {
  if (cards.length === 0) {
    const stats = getHandBaseStats('high_card', handLevels.high_card ?? 1);
    return {
      handType: 'high_card',
      scoringCardIds: [],
      baseChips: stats.chips,
      baseMult: stats.mult,
      level: handLevels.high_card ?? 1,
    };
  }

  const byRank = new Map<number, PlayingCard[]>();
  for (const c of cards) {
    const list = byRank.get(c.rank) ?? [];
    list.push(c);
    byRank.set(c.rank, list);
  }
  const groups = [...byRank.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);

  const isFlush = cards.length === 5 && cards.every((c) => c.suit === cards[0].suit);
  const isStraight = checkStraight(cards);

  let handType: HandTypeId = 'high_card';
  let scoringCards: PlayingCard[] = [];

  if (isFlush && isStraight) {
    const ranks = cards.map((c) => c.rank).sort((a, b) => a - b);
    const isRoyal = ranks[0] === 10 && ranks[4] === 14;
    handType = isRoyal ? 'royal_flush' : 'straight_flush';
    scoringCards = cards;
  } else if (groups[0][1].length >= 4) {
    handType = 'four_kind';
    scoringCards = groups[0][1];
  } else if (groups[0][1].length === 3 && groups.length >= 2 && groups[1][1].length >= 2) {
    handType = 'full_house';
    scoringCards = [...groups[0][1], ...groups[1][1]];
  } else if (isFlush) {
    handType = 'flush';
    scoringCards = cards;
  } else if (isStraight) {
    handType = 'straight';
    scoringCards = cards;
  } else if (groups[0][1].length === 3) {
    handType = 'three_kind';
    scoringCards = groups[0][1];
  } else if (groups[0][1].length === 2 && groups.length >= 2 && groups[1][1].length === 2) {
    handType = 'two_pair';
    scoringCards = [...groups[0][1], ...groups[1][1]];
  } else if (groups[0][1].length === 2) {
    handType = 'pair';
    scoringCards = groups[0][1];
  } else {
    handType = 'high_card';
    // Highest rank card scores
    const highest = [...cards].sort((a, b) => b.rank - a.rank)[0];
    scoringCards = [highest];
  }

  // Preserve visual left-to-right order of played cards
  const scoringSet = new Set(scoringCards.map((c) => c.id));
  const orderedScoringIds = cards.filter((c) => scoringSet.has(c.id)).map((c) => c.id);

  const level = handLevels[handType] ?? 1;
  const stats = getHandBaseStats(handType, level);
  return {
    handType,
    scoringCardIds: orderedScoringIds,
    baseChips: stats.chips,
    baseMult: stats.mult,
    level,
  };
}

export interface ResolveContext {
  playedCards: PlayingCard[];
  remainingHandCards: PlayingCard[];
  jokers: OwnedOctoJoker[];
  handLevels: Record<HandTypeId, number>;
  money: number;
  handsLeftAfterPlay: number; // 0 means this was the last hand of the round
  discardsLeft: number;
  bossEffect?: BossEffectId;
}

export function resolvePlayedHand(ctx: ResolveContext): PlayResolution {
  const evalResult = evaluatePokerHand(ctx.playedCards, ctx.handLevels);
  const steps: ScoreStep[] = [];
  const handDef = HAND_TYPE_MAP[evalResult.handType];

  let chips = evalResult.baseChips;
  let mult = evalResult.baseMult;
  let moneyEarned = 0;
  let currentMoney = ctx.money;
  const jokerScaleUpdates: Record<string, number> = {};

  steps.push({
    kind: 'base',
    labelZh: `${handDef.nameZh} Lv.${evalResult.level}`,
    labelEn: `${handDef.nameEn} Lv.${evalResult.level}`,
    chipsDelta: evalResult.baseChips,
    multDelta: evalResult.baseMult,
    multMultiply: 1,
    moneyDelta: 0,
    chipsAfter: chips,
    multAfter: mult,
  });

  const scoringSet = new Set(evalResult.scoringCardIds);
  const activeScoringCards: PlayingCard[] = [];

  // Step 1: Score each participating card left-to-right
  for (const card of ctx.playedCards) {
    if (!scoringSet.has(card.id)) continue;

    if (isCardDebuffed(card, ctx.bossEffect)) {
      steps.push({
        kind: 'debuff',
        cardId: card.id,
        labelZh: '封印',
        labelEn: 'Debuffed',
        chipsDelta: 0,
        multDelta: 0,
        multMultiply: 1,
        moneyDelta: 0,
        chipsAfter: chips,
        multAfter: mult,
      });
      continue;
    }

    activeScoringCards.push(card);
    let cDelta = getCardBaseChips(card.rank) + card.bonusChips;
    let mDelta = 0;
    let mMul = 1;
    let dMoney = 0;

    if (card.enhancement === 'gold') {
      cDelta += 30;
      dMoney += 2;
    } else if (card.enhancement === 'holo') {
      mDelta += 6;
    } else if (card.enhancement === 'glass') {
      mMul = 2;
    }

    chips += cDelta;
    mult += mDelta;
    if (mMul !== 1) {
      mult = Math.round(mult * mMul * 10) / 10;
    }
    moneyEarned += dMoney;
    currentMoney += dMoney;

    const partsZh: string[] = [`+${cDelta}`];
    const partsEn: string[] = [`+${cDelta}`];
    if (mDelta > 0) {
      partsZh.push(`+${mDelta}倍`);
      partsEn.push(`+${mDelta}M`);
    }
    if (mMul > 1) {
      partsZh.push(`×${mMul}`);
      partsEn.push(`×${mMul}`);
    }
    if (dMoney > 0) {
      partsZh.push(`+$${dMoney}`);
      partsEn.push(`+$${dMoney}`);
    }

    steps.push({
      kind: 'card',
      cardId: card.id,
      labelZh: partsZh.join(' '),
      labelEn: partsEn.join(' '),
      chipsDelta: cDelta,
      multDelta: mDelta,
      multMultiply: mMul,
      moneyDelta: dMoney,
      chipsAfter: chips,
      multAfter: mult,
    });
  }

  // Helper to apply one OctoJoker definition for a given owned slot
  const applyJokerEffect = (owned: OwnedOctoJoker, defId: string, scaleValue: number) => {
    let cDelta = 0;
    let mDelta = 0;
    let mMul = 1;
    let dMoney = 0;

    switch (defId) {
      case 'squidward':
        mDelta = 4;
        break;
      case 'kanaloa':
        if (
          evalResult.handType === 'flush' ||
          evalResult.handType === 'straight_flush' ||
          evalResult.handType === 'royal_flush'
        ) {
          mDelta = 10;
        }
        break;
      case 'krabby_chef':
        cDelta = 50;
        break;
      case 'pearl_red': {
        const count = activeScoringCards.filter((c) => c.rank >= 2 && c.rank <= 4).length;
        cDelta = count * 12;
        mDelta = count * 2;
        break;
      }
      case 'tri_siren':
        if (evalResult.handType === 'three_kind' || evalResult.handType === 'full_house') {
          mDelta = 12;
        }
        break;
      case 'cthulhu': {
        mMul = 2.5;
        const spades = activeScoringCards.filter((c) => c.suit === 'spades').length;
        cDelta = spades * 25;
        break;
      }
      case 'viking_kraken':
        if (
          evalResult.handType === 'straight' ||
          evalResult.handType === 'straight_flush' ||
          evalResult.handType === 'royal_flush'
        ) {
          mMul = 2;
        }
        break;
      case 'frost_phantom':
        mDelta = ctx.discardsLeft * 3;
        break;
      case 'lantern_diamond': {
        const cnt = activeScoringCards.filter((c) => c.suit === 'diamonds').length;
        mDelta = cnt * 3;
        break;
      }
      case 'crimson_heart': {
        const cnt = activeScoringCards.filter((c) => c.suit === 'hearts').length;
        mDelta = cnt * 3;
        break;
      }
      case 'emerald_kelp': {
        const cnt = activeScoringCards.filter((c) => c.suit === 'clubs').length;
        cDelta = cnt * 35;
        break;
      }
      case 'ink_spade': {
        const cnt = activeScoringCards.filter((c) => c.suit === 'spades').length;
        cDelta = cnt * 35;
        break;
      }
      case 'takoyaki_gold':
        mDelta = Math.floor(Math.max(0, currentMoney) / 5) * 3;
        break;
      case 'twin_suckers':
        if (evalResult.handType === 'pair' || evalResult.handType === 'two_pair') {
          mDelta = 6;
        }
        break;
      case 'tide_gambler':
        if (ctx.handsLeftAfterPlay === 0) {
          mMul = 2.5;
        }
        break;
      case 'architeuthis': {
        const faces = activeScoringCards.filter((c) => c.rank >= 11 && c.rank <= 13).length;
        if (faces > 0) {
          mMul = Math.round(Math.pow(1.5, faces) * 100) / 100;
        }
        break;
      }
      case 'blue_ring':
        mMul = 3;
        if (currentMoney >= 1) {
          dMoney = -1;
        }
        break;
      case 'doc_octo': {
        const aces = activeScoringCards.filter((c) => c.rank === 14).length;
        cDelta = aces * 40;
        mDelta = aces * 4;
        break;
      }
      case 'abyss_banker':
        cDelta = 20;
        break;
      case 'tidal_metronome': {
        const nextScale = scaleValue + 2;
        jokerScaleUpdates[owned.uid] = nextScale;
        mDelta = nextScale;
        break;
      }
      case 'royal_seahorse':
        if (
          evalResult.handType === 'full_house' ||
          evalResult.handType === 'four_kind' ||
          evalResult.handType === 'straight_flush' ||
          evalResult.handType === 'royal_flush'
        ) {
          mMul = 3.5;
        }
        break;
      case 'jester_jelly':
        if (ctx.playedCards.length <= 3) {
          mDelta = 8;
        }
        break;
      case 'ink_alchemist':
        cDelta = ctx.remainingHandCards.length * 15;
        break;
    }

    if (cDelta === 0 && mDelta === 0 && mMul === 1 && dMoney === 0) {
      return;
    }

    chips += cDelta;
    mult += mDelta;
    if (mMul !== 1) {
      mult = Math.round(mult * mMul * 10) / 10;
    }
    moneyEarned += dMoney;
    currentMoney += dMoney;

    const partsZh: string[] = [];
    const partsEn: string[] = [];
    if (cDelta > 0) {
      partsZh.push(`+${cDelta}筹`);
      partsEn.push(`+${cDelta}C`);
    }
    if (mDelta > 0) {
      partsZh.push(`+${mDelta}倍`);
      partsEn.push(`+${mDelta}M`);
    }
    if (mMul > 1) {
      partsZh.push(`×${mMul}`);
      partsEn.push(`×${mMul}`);
    }
    if (dMoney < 0) {
      partsZh.push(`-$${Math.abs(dMoney)}`);
      partsEn.push(`-$${Math.abs(dMoney)}`);
    }

    steps.push({
      kind: 'joker',
      jokerUid: owned.uid,
      labelZh: partsZh.join(' '),
      labelEn: partsEn.join(' '),
      chipsDelta: cDelta,
      multDelta: mDelta,
      multMultiply: mMul,
      moneyDelta: dMoney,
      chipsAfter: chips,
      multAfter: mult,
    });
  };

  // Step 2: Score owned OctoJokers left-to-right
  for (let i = 0; i < ctx.jokers.length; i++) {
    const owned = ctx.jokers[i];
    const def = OCTOJOKER_MAP[owned.defId];
    if (!def) continue;

    if (owned.defId === 'mimic_octo') {
      if (i > 0) {
        const left = ctx.jokers[i - 1];
        if (left && left.defId !== 'mimic_octo') {
          const leftScale = jokerScaleUpdates[left.uid] ?? left.scalingValue;
          // Do not mutate left's scaling when mimic copies
          const snapshotBefore = jokerScaleUpdates[owned.uid];
          applyJokerEffect(owned, left.defId, leftScale);
          if (left.defId === 'tidal_metronome') {
            if (snapshotBefore === undefined) {
              delete jokerScaleUpdates[owned.uid];
            } else {
              jokerScaleUpdates[owned.uid] = snapshotBefore;
            }
          }
        }
      }
    } else {
      applyJokerEffect(owned, owned.defId, owned.scalingValue);
    }
  }

  const finalMult = Math.round(mult * 10) / 10;
  const totalScore = Math.round(chips * finalMult);

  return {
    evalResult,
    steps,
    finalChips: chips,
    finalMult,
    totalScore,
    moneyEarned,
    jokerScaleUpdates,
  };
}
