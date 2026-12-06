import type { BlindConfig, BossEffectId } from '../types';

interface BossTemplate {
  effect: BossEffectId;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  spriteKey: string;
}

export const BOSS_TEMPLATES: BossTemplate[] = [
  {
    effect: 'debuff_spades',
    nameZh: '深渊之眼',
    nameEn: 'Eye of Abyss',
    descZh: '黑桃不计分',
    descEn: 'Spades are debuffed',
    spriteKey: 'boss_eye',
  },
  {
    effect: 'debuff_hearts',
    nameZh: '赤潮之吻',
    nameEn: 'Crimson Tide',
    descZh: '红桃不计分',
    descEn: 'Hearts are debuffed',
    spriteKey: 'boss_crimson',
  },
  {
    effect: 'debuff_diamonds',
    nameZh: '晶簇吞噬者',
    nameEn: 'Crystal Maw',
    descZh: '方块不计分',
    descEn: 'Diamonds are debuffed',
    spriteKey: 'boss_crystal',
  },
  {
    effect: 'debuff_clubs',
    nameZh: '幽暗海带',
    nameEn: 'Kelp Warden',
    descZh: '梅花不计分',
    descEn: 'Clubs are debuffed',
    spriteKey: 'boss_kelp',
  },
  {
    effect: 'no_discards',
    nameZh: '高压海沟',
    nameEn: 'Trench Crush',
    descZh: '本回合 0 次弃牌',
    descEn: 'Start with 0 discards',
    spriteKey: 'boss_trench',
  },
  {
    effect: 'must_play_five',
    nameZh: '触手枷锁',
    nameEn: 'Tentacle Bind',
    descZh: '每次必须打满 5 张',
    descEn: 'Must play exactly 5 cards',
    spriteKey: 'boss_bind',
  },
  {
    effect: 'hand_size_minus_one',
    nameZh: '墨雾迷障',
    nameEn: 'Ink Shroud',
    descZh: '手牌上限 -1',
    descEn: 'Hand size -1 this round',
    spriteKey: 'boss_shroud',
  },
  {
    effect: 'debuff_faces',
    nameZh: '拉莱耶之影',
    nameEn: "Shadow of R'lyeh",
    descZh: '人头牌 J/Q/K 不计分',
    descEn: 'Face cards are debuffed',
    spriteKey: 'boss_rlyeh',
  },
];

// Target score curve tuned so Ante 1 matches original exactly (250 / 375 / 500)
const ANTE_BASE_SCORES = [
  250,    // Ante 1
  650,    // Ante 2
  1600,   // Ante 3
  3800,   // Ante 4
  8500,   // Ante 5
  18000,  // Ante 6
  38000,  // Ante 7
  75000,  // Ante 8
];

export function getBaseScoreForAnte(ante: number): number {
  if (ante <= ANTE_BASE_SCORES.length) {
    return ANTE_BASE_SCORES[ante - 1];
  }
  const extra = ante - ANTE_BASE_SCORES.length;
  return Math.round(75000 * Math.pow(2.2, extra) / 100) * 100;
}

export function generateBlindsForAnte(ante: number, usedBossEffects: BossEffectId[]): BlindConfig[] {
  const base = getBaseScoreForAnte(ante);
  const smallTarget = base;
  const bigTarget = Math.round(base * 1.5);
  const bossTarget = Math.round(base * 2);

  // Ante 1 defaults to "深渊之眼" (Eye of Abyss) on first run to echo the original showcase
  let boss: BossTemplate;
  if (ante === 1 && usedBossEffects.length === 0) {
    boss = BOSS_TEMPLATES[0];
  } else {
    const candidates = BOSS_TEMPLATES.filter((b) => !usedBossEffects.includes(b.effect));
    const pool = candidates.length > 0 ? candidates : BOSS_TEMPLATES;
    boss = pool[Math.floor(Math.random() * pool.length)];
  }

  return [
    {
      tier: 'small',
      ante,
      nameZh: '小盲注',
      nameEn: 'Small Blind',
      targetScore: smallTarget,
      reward: 6,
      skipReward: 3 + Math.min(3, Math.floor((ante - 1) / 2)),
      spriteKey: 'blind_small',
    },
    {
      tier: 'big',
      ante,
      nameZh: '大盲注',
      nameEn: 'Big Blind',
      targetScore: bigTarget,
      reward: 8,
      skipReward: 4 + Math.min(4, Math.floor((ante - 1) / 2)),
      spriteKey: 'blind_big',
    },
    {
      tier: 'boss',
      ante,
      nameZh: boss.nameZh,
      nameEn: boss.nameEn,
      targetScore: bossTarget,
      reward: 12,
      spriteKey: boss.spriteKey,
      bossEffect: boss.effect,
      bossDescZh: boss.descZh,
      bossDescEn: boss.descEn,
    },
  ];
}
