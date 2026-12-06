import type {
  BossEffectId,
  GameState,
  HandTypeId,
  Locale,
  OwnedConsumable,
  OwnedOctoJoker,
  PlayingCard,
  Rank,
  RoundRewardBreakdown,
  ShopItemConsumable,
  ShopItemJoker,
  SortMode,
} from '../types';
import { createInitialHandLevels, HAND_TYPE_MAP } from '../data/hands';
import { generateBlindsForAnte } from '../data/blinds';
import { OCTOJOKERS, OCTOJOKER_MAP } from '../data/octojokers';
import { CONSUMABLES, CONSUMABLE_MAP } from '../data/consumables';
import { createStandardDeck, shuffleCards, sortHandCards } from './deck';

const STORAGE_KEY = 'octojoker_save_v1';

let uidCounter = 1;
export function nextUid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${uidCounter++}`;
}

export function getSellPrice(cost: number): number {
  return Math.max(1, Math.floor(cost / 2));
}

export function createNewGameState(locale: Locale = 'zh', muted = false): GameState {
  const masterDeck = createStandardDeck();
  return {
    screen: 'menu',
    locale,
    muted,
    ante: 1,
    maxAnte: 8,
    endless: false,
    blindIndex: 0,
    currentAnteBlinds: generateBlindsForAnte(1, []),
    money: 10,
    jokers: [],
    maxJokers: 5,
    consumables: [],
    maxConsumables: 2,
    handLevels: createInitialHandLevels(),
    masterDeck,

    drawPile: [],
    hand: [],
    discardPile: [],
    selectedIds: [],
    playedCards: [],
    sortMode: 'rank',
    roundScore: 0,
    handsLeft: 4,
    maxHands: 4,
    discardsLeft: 3,
    maxDiscards: 3,
    displayChips: 0,
    displayMult: 0,
    displayHandLabel: '',
    isResolving: false,
    rewardModal: null,

    shopJokers: [],
    shopConsumables: [],
    rerollCost: 2,
    freeRerollUsed: false,

    bestHandScore: 0,
    totalHandsPlayed: 0,
    roundsWon: 0,
    bestMult: 0,
  };
}

export function getCurrentBlind(state: GameState) {
  return state.currentAnteBlinds[state.blindIndex] ?? state.currentAnteBlinds[0];
}

export function getHandSizeLimit(state: GameState): number {
  const blind = getCurrentBlind(state);
  return blind?.bossEffect === 'hand_size_minus_one' ? 7 : 8;
}

export function startBattleRound(state: GameState): void {
  const blind = getCurrentBlind(state);
  const deckClone: PlayingCard[] = state.masterDeck.map((c) => ({ ...c }));
  state.drawPile = shuffleCards(deckClone);
  state.discardPile = [];
  state.hand = [];
  state.selectedIds = [];
  state.playedCards = [];
  state.roundScore = 0;
  state.handsLeft = state.maxHands;
  state.discardsLeft = blind.bossEffect === 'no_discards' ? 0 : state.maxDiscards;
  state.displayChips = 0;
  state.displayMult = 0;
  state.displayHandLabel = '';
  state.isResolving = false;
  state.rewardModal = null;
  state.screen = 'battle';
  drawUpToLimit(state);
}

export function drawUpToLimit(state: GameState): number {
  const limit = getHandSizeLimit(state);
  let drawn = 0;
  while (state.hand.length < limit) {
    if (state.drawPile.length === 0 && state.discardPile.length > 0) {
      state.drawPile = shuffleCards(state.discardPile);
      state.discardPile = [];
    }
    if (state.drawPile.length === 0) break;
    const next = state.drawPile.pop()!;
    state.hand.push(next);
    drawn++;
  }
  state.hand = sortHandCards(state.hand, state.sortMode);
  return drawn;
}

export function setSortMode(state: GameState, mode: SortMode): void {
  state.sortMode = mode;
  state.hand = sortHandCards(state.hand, mode);
}

export function toggleSelectCard(state: GameState, cardId: string): boolean {
  const idx = state.selectedIds.indexOf(cardId);
  if (idx >= 0) {
    state.selectedIds.splice(idx, 1);
    return false;
  }
  if (state.selectedIds.length >= 5) {
    return false;
  }
  state.selectedIds.push(cardId);
  return true;
}

export function discardSelectedCards(state: GameState): boolean {
  if (state.discardsLeft <= 0 || state.selectedIds.length === 0) return false;
  const sel = new Set(state.selectedIds);
  const removed = state.hand.filter((c) => sel.has(c.id));
  state.hand = state.hand.filter((c) => !sel.has(c.id));
  state.discardPile.push(...removed);
  state.selectedIds = [];
  state.discardsLeft--;
  drawUpToLimit(state);
  return true;
}

export function computeRoundReward(state: GameState): RoundRewardBreakdown {
  const blind = getCurrentBlind(state);
  const blindReward = blind.reward;
  const handsLeftBonus = state.handsLeft * 2;
  const interestBonus = Math.min(5, Math.floor(Math.max(0, state.money) / 5));
  const bankerCount = state.jokers.filter((j) => j.defId === 'abyss_banker').length;
  const jokerBonus = bankerCount * 4;
  return {
    blindReward,
    handsLeftBonus,
    interestBonus,
    jokerBonus,
    total: blindReward + handsLeftBonus + interestBonus + jokerBonus,
  };
}

function rollShopJokers(owned: OwnedOctoJoker[], ante: number): ShopItemJoker[] {
  const ownedIds = new Set(owned.map((j) => j.defId));
  const candidates = OCTOJOKERS.filter((j) => !ownedIds.has(j.id));
  const pool = candidates.length >= 3 ? candidates : [...OCTOJOKERS];

  const pickWeighted = (list: typeof pool) => {
    const weights = list.map((j) => {
      if (j.rarity === 'common') return 60;
      if (j.rarity === 'uncommon') return 28 + ante * 3;
      return 12 + ante * 4;
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  };

  const chosen: ShopItemJoker[] = [];
  const remaining = [...pool];
  for (let i = 0; i < 3 && remaining.length > 0; i++) {
    const picked = pickWeighted(remaining);
    chosen.push({
      uid: nextUid('sj'),
      defId: picked.id,
      cost: picked.cost,
      sold: false,
    });
    const idx = remaining.findIndex((x) => x.id === picked.id);
    if (idx >= 0) remaining.splice(idx, 1);
  }
  return chosen;
}

function rollShopConsumables(): ShopItemConsumable[] {
  const inks = CONSUMABLES.filter((c) => c.kind === 'ink');
  const stars = CONSUMABLES.filter((c) => c.kind === 'star');
  const pickOne = (arr: typeof CONSUMABLES) => arr[Math.floor(Math.random() * arr.length)];

  const roll = Math.random();
  const c1 = roll < 0.7 ? pickOne(inks) : pickOne(stars);
  const pool2 = roll < 0.7 ? stars : CONSUMABLES.filter((c) => c.id !== c1.id);
  const c2 = pickOne(pool2);

  return [
    { uid: nextUid('sc'), defId: c1.id, cost: c1.cost, sold: false },
    { uid: nextUid('sc'), defId: c2.id, cost: c2.cost, sold: false },
  ];
}

export function openShop(state: GameState): void {
  if (state.rewardModal) {
    state.money += state.rewardModal.total;
    state.rewardModal = null;
  }
  state.screen = 'shop';
  state.freeRerollUsed = false;
  state.rerollCost = 2;
  state.shopJokers = rollShopJokers(state.jokers, state.ante);
  state.shopConsumables = rollShopConsumables();
}

export function rerollShop(state: GameState): boolean {
  const cost = state.freeRerollUsed ? state.rerollCost : 0;
  if (state.money < cost) return false;
  state.money -= cost;
  if (!state.freeRerollUsed) {
    state.freeRerollUsed = true;
  } else {
    state.rerollCost += 1;
  }
  state.shopJokers = rollShopJokers(state.jokers, state.ante);
  state.shopConsumables = rollShopConsumables();
  return true;
}

export function buyShopJoker(state: GameState, shopUid: string): { ok: boolean; reason?: 'money' | 'full' } {
  const item = state.shopJokers.find((s) => s.uid === shopUid && !s.sold);
  if (!item) return { ok: false };
  if (state.jokers.length >= state.maxJokers) return { ok: false, reason: 'full' };
  if (state.money < item.cost) return { ok: false, reason: 'money' };
  state.money -= item.cost;
  item.sold = true;
  state.jokers.push({
    uid: nextUid('j'),
    defId: item.defId,
    scalingValue: 0,
  });
  return { ok: true };
}

export function sellOwnedJoker(state: GameState, jokerUid: string): number {
  const idx = state.jokers.findIndex((j) => j.uid === jokerUid);
  if (idx < 0) return 0;
  const owned = state.jokers[idx];
  const def = OCTOJOKER_MAP[owned.defId];
  const payout = getSellPrice(def?.cost ?? 4);
  state.jokers.splice(idx, 1);
  state.money += payout;
  return payout;
}

export function reorderOwnedJokers(state: GameState, fromIndex: number, toIndex: number): void {
  if (fromIndex === toIndex) return;
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= state.jokers.length || toIndex >= state.jokers.length) return;
  const [moved] = state.jokers.splice(fromIndex, 1);
  state.jokers.splice(toIndex, 0, moved);
}

export function buyShopConsumable(
  state: GameState,
  shopUid: string,
): { ok: boolean; instantUpgradeHand?: HandTypeId; reason?: 'money' | 'full' } {
  const item = state.shopConsumables.find((s) => s.uid === shopUid && !s.sold);
  if (!item) return { ok: false };
  const def = CONSUMABLE_MAP[item.defId];
  if (!def) return { ok: false };
  if (state.money < item.cost) return { ok: false, reason: 'money' };

  if (def.kind === 'star' && def.upgradeHand) {
    state.money -= item.cost;
    item.sold = true;
    state.handLevels[def.upgradeHand] = (state.handLevels[def.upgradeHand] ?? 1) + 1;
    return { ok: true, instantUpgradeHand: def.upgradeHand };
  }

  if (state.consumables.length >= state.maxConsumables) {
    return { ok: false, reason: 'full' };
  }
  state.money -= item.cost;
  item.sold = true;
  state.consumables.push({
    uid: nextUid('con'),
    defId: item.defId,
  });
  return { ok: true };
}

export function useConsumableInBattle(
  state: GameState,
  consumableUid: string,
): { ok: boolean; messageZh?: string; messageEn?: string } {
  const idx = state.consumables.findIndex((c) => c.uid === consumableUid);
  if (idx < 0) return { ok: false };
  const owned: OwnedConsumable = state.consumables[idx];
  const def = CONSUMABLE_MAP[owned.defId];
  if (!def) return { ok: false };

  if (def.kind === 'star' && def.upgradeHand) {
    state.handLevels[def.upgradeHand] = (state.handLevels[def.upgradeHand] ?? 1) + 1;
    state.consumables.splice(idx, 1);
    const h = HAND_TYPE_MAP[def.upgradeHand];
    return {
      ok: true,
      messageZh: `${h.nameZh} 升至 Lv.${state.handLevels[def.upgradeHand]}！`,
      messageEn: `${h.nameEn} → Lv.${state.handLevels[def.upgradeHand]}!`,
    };
  }

  const maxSel = def.maxSelect ?? 1;
  if (state.selectedIds.length === 0 || state.selectedIds.length > maxSel) {
    return {
      ok: false,
      messageZh: `请先选中 1${maxSel > 1 ? `~${maxSel}` : ''} 张手牌再使用`,
      messageEn: `Select 1${maxSel > 1 ? `-${maxSel}` : ''} card(s) first`,
    };
  }

  const targetIds = new Set(state.selectedIds);
  const applyToCard = (card: PlayingCard) => {
    if (def.targetSuit) {
      card.suit = def.targetSuit;
    }
    if (def.targetEnhancement) {
      card.enhancement = def.targetEnhancement;
    }
    if (def.rankBoost) {
      const nextR = card.rank === 14 ? 14 : ((card.rank + def.rankBoost) as Rank);
      card.rank = Math.min(14, nextR) as Rank;
    }
  };

  for (const c of state.hand) {
    if (targetIds.has(c.id)) applyToCard(c);
  }
  for (const c of state.masterDeck) {
    if (targetIds.has(c.id)) applyToCard(c);
  }

  state.consumables.splice(idx, 1);
  state.hand = sortHandCards(state.hand, state.sortMode);
  return {
    ok: true,
    messageZh: `${def.nameZh} 生效！`,
    messageEn: `${def.nameEn} applied!`,
  };
}

export function advanceAfterShop(state: GameState, usedBossEffects: BossEffectId[]): void {
  if (state.blindIndex < 2) {
    state.blindIndex += 1;
    state.screen = 'blind_select';
  } else {
    const currentBoss = state.currentAnteBlinds[2]?.bossEffect;
    if (currentBoss && !usedBossEffects.includes(currentBoss)) {
      usedBossEffects.push(currentBoss);
    }
    if (state.ante >= state.maxAnte && !state.endless) {
      state.screen = 'victory';
      return;
    }
    state.ante += 1;
    state.blindIndex = 0;
    state.currentAnteBlinds = generateBlindsForAnte(state.ante, usedBossEffects);
    state.screen = 'blind_select';
  }
}

export function skipCurrentBlind(state: GameState): boolean {
  const blind = getCurrentBlind(state);
  if (blind.tier === 'boss') return false;
  state.money += blind.skipReward ?? 3;
  state.blindIndex += 1;
  return true;
}

export function saveGameState(state: GameState): void {
  try {
    if (state.screen === 'menu' || state.screen === 'gameover') return;
    const copy = { ...state, isResolving: false };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !parsed.currentAnteBlinds || !parsed.masterDeck) return null;
    parsed.isResolving = false;
    return parsed;
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
