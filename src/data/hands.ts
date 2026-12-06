import type { HandTypeDef, HandTypeId } from '../types';

export const HAND_TYPES: HandTypeDef[] = [
  {
    id: 'royal_flush',
    nameZh: '皇家同花顺',
    nameEn: 'Royal Flush',
    baseChips: 120,
    baseMult: 10,
    levelChips: 45,
    levelMult: 4,
    example: 'A♠ K♠ Q♠ J♠ 10♠',
  },
  {
    id: 'straight_flush',
    nameZh: '同花顺',
    nameEn: 'Straight Flush',
    baseChips: 100,
    baseMult: 8,
    levelChips: 40,
    levelMult: 4,
    example: '9♦ 8♦ 7♦ 6♦ 5♦',
  },
  {
    id: 'four_kind',
    nameZh: '四条',
    nameEn: 'Four of a Kind',
    baseChips: 60,
    baseMult: 7,
    levelChips: 30,
    levelMult: 3,
    example: 'Q♠ Q♥ Q♦ Q♣',
  },
  {
    id: 'full_house',
    nameZh: '葫芦',
    nameEn: 'Full House',
    baseChips: 40,
    baseMult: 4,
    levelChips: 25,
    levelMult: 2,
    example: 'K♠ K♥ K♦ 7♣ 7♦',
  },
  {
    id: 'flush',
    nameZh: '同花',
    nameEn: 'Flush',
    baseChips: 35,
    baseMult: 4,
    levelChips: 18,
    levelMult: 2,
    example: 'A♥ J♥ 9♥ 5♥ 2♥',
  },
  {
    id: 'straight',
    nameZh: '顺子',
    nameEn: 'Straight',
    baseChips: 30,
    baseMult: 4,
    levelChips: 30,
    levelMult: 3,
    example: '8♣ 7♦ 6♥ 5♠ 4♣',
  },
  {
    id: 'three_kind',
    nameZh: '三条',
    nameEn: 'Three of a Kind',
    baseChips: 30,
    baseMult: 3,
    levelChips: 20,
    levelMult: 2,
    example: '9♠ 9♥ 9♦',
  },
  {
    id: 'two_pair',
    nameZh: '两对',
    nameEn: 'Two Pair',
    baseChips: 20,
    baseMult: 2,
    levelChips: 20,
    levelMult: 1,
    example: 'J♦ J♠ 4♥ 4♣',
  },
  {
    id: 'pair',
    nameZh: '对子',
    nameEn: 'Pair',
    baseChips: 10,
    baseMult: 2,
    levelChips: 15,
    levelMult: 1,
    example: '8♠ 8♦',
  },
  {
    id: 'high_card',
    nameZh: '高牌',
    nameEn: 'High Card',
    baseChips: 5,
    baseMult: 1,
    levelChips: 10,
    levelMult: 1,
    example: 'A♠',
  },
];

export const HAND_TYPE_MAP: Record<HandTypeId, HandTypeDef> = Object.fromEntries(
  HAND_TYPES.map((h) => [h.id, h]),
) as Record<HandTypeId, HandTypeDef>;

export function createInitialHandLevels(): Record<HandTypeId, number> {
  return {
    royal_flush: 1,
    straight_flush: 1,
    four_kind: 1,
    full_house: 1,
    flush: 1,
    straight: 1,
    three_kind: 1,
    two_pair: 1,
    pair: 1,
    high_card: 1,
  };
}

export function getHandBaseStats(id: HandTypeId, level: number): { chips: number; mult: number } {
  const def = HAND_TYPE_MAP[id];
  const extra = Math.max(0, level - 1);
  return {
    chips: def.baseChips + extra * def.levelChips,
    mult: def.baseMult + extra * def.levelMult,
  };
}
