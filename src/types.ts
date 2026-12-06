export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14; // 11=J, 12=Q, 13=K, 14=A
export type Enhancement = 'none' | 'gold' | 'holo' | 'glass';

export interface PlayingCard {
  id: string;
  suit: Suit;
  rank: Rank;
  enhancement: Enhancement;
  bonusChips: number;
}

export type HandTypeId =
  | 'high_card'
  | 'pair'
  | 'two_pair'
  | 'three_kind'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four_kind'
  | 'straight_flush'
  | 'royal_flush';

export interface HandTypeDef {
  id: HandTypeId;
  nameZh: string;
  nameEn: string;
  baseChips: number;
  baseMult: number;
  levelChips: number;
  levelMult: number;
  example: string;
}

export type Rarity = 'common' | 'uncommon' | 'rare';

export interface OctoJokerDef {
  id: string;
  spriteKey: string;
  nameZh: string;
  nameEn: string;
  shortTagZh: string;
  shortTagEn: string;
  descZh: string;
  descEn: string;
  flavorZh: string;
  flavorEn: string;
  sourceZh: string;
  sourceEn: string;
  rarity: Rarity;
  cost: number;
  /** Optional dynamic state indicator (e.g. Tidal Metronome stacking mult) */
  scales?: boolean;
}

export interface OwnedOctoJoker {
  uid: string;
  defId: string;
  /** Dynamic bonus accumulator for scaling jokers */
  scalingValue: number;
}

export type ConsumableKind = 'ink' | 'star';

export interface ConsumableDef {
  id: string;
  kind: ConsumableKind;
  spriteKey: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  cost: number;
  targetSuit?: Suit;
  targetEnhancement?: Enhancement;
  rankBoost?: number;
  upgradeHand?: HandTypeId;
  maxSelect?: number;
}

export interface OwnedConsumable {
  uid: string;
  defId: string;
}

export type BlindTier = 'small' | 'big' | 'boss';

export type BossEffectId =
  | 'debuff_spades'
  | 'debuff_hearts'
  | 'debuff_diamonds'
  | 'debuff_clubs'
  | 'no_discards'
  | 'must_play_five'
  | 'hand_size_minus_one'
  | 'debuff_faces';

export interface BlindConfig {
  tier: BlindTier;
  ante: number;
  nameZh: string;
  nameEn: string;
  targetScore: number;
  reward: number;
  skipReward?: number;
  spriteKey: string;
  bossEffect?: BossEffectId;
  bossDescZh?: string;
  bossDescEn?: string;
}

export type Screen = 'menu' | 'blind_select' | 'battle' | 'shop' | 'victory' | 'gameover';

export type SortMode = 'rank' | 'suit';

export type Locale = 'zh' | 'en';

export interface ScoreStep {
  kind: 'base' | 'card' | 'joker' | 'debuff';
  cardId?: string;
  jokerUid?: string;
  labelZh: string;
  labelEn: string;
  chipsDelta: number;
  multDelta: number;
  multMultiply: number;
  moneyDelta: number;
  chipsAfter: number;
  multAfter: number;
}

export interface HandEvalResult {
  handType: HandTypeId;
  scoringCardIds: string[];
  baseChips: number;
  baseMult: number;
  level: number;
}

export interface PlayResolution {
  evalResult: HandEvalResult;
  steps: ScoreStep[];
  finalChips: number;
  finalMult: number;
  totalScore: number;
  moneyEarned: number;
  jokerScaleUpdates: Record<string, number>;
}

export interface ShopItemJoker {
  uid: string;
  defId: string;
  cost: number;
  sold: boolean;
}

export interface ShopItemConsumable {
  uid: string;
  defId: string;
  cost: number;
  sold: boolean;
}

export interface RoundRewardBreakdown {
  blindReward: number;
  handsLeftBonus: number;
  interestBonus: number;
  jokerBonus: number;
  total: number;
}

export interface GameState {
  screen: Screen;
  locale: Locale;
  muted: boolean;
  ante: number;
  maxAnte: number;
  endless: boolean;
  blindIndex: number; // 0 = small, 1 = big, 2 = boss
  currentAnteBlinds: BlindConfig[];
  money: number;
  jokers: OwnedOctoJoker[];
  maxJokers: number;
  consumables: OwnedConsumable[];
  maxConsumables: number;
  handLevels: Record<HandTypeId, number>;
  masterDeck: PlayingCard[];

  // Battle state
  drawPile: PlayingCard[];
  hand: PlayingCard[];
  discardPile: PlayingCard[];
  selectedIds: string[];
  playedCards: PlayingCard[];
  sortMode: SortMode;
  roundScore: number;
  handsLeft: number;
  maxHands: number;
  discardsLeft: number;
  maxDiscards: number;
  displayChips: number;
  displayMult: number;
  displayHandLabel: string;
  isResolving: boolean;
  rewardModal: RoundRewardBreakdown | null;

  // Shop state
  shopJokers: ShopItemJoker[];
  shopConsumables: ShopItemConsumable[];
  rerollCost: number;
  freeRerollUsed: boolean;

  // Stats
  bestHandScore: number;
  totalHandsPlayed: number;
  roundsWon: number;
  bestMult: number;
}
