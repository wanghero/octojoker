export interface ChangelogEntry {
  version: string;
  dateZh: string;
  dateEn: string;
  itemsZh: string[];
  itemsEn: string[];
}

export const APP_VERSION = '1.0.3';

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: 'v1.0.3',
    dateZh: '2026年12月5日',
    dateEn: 'Dec 5, 2026',
    itemsZh: [
      '调整战斗顶部消耗牌槽位为紧随章鱼牌栏靠左排布，避免与右上角工具按钮重叠。',
    ],
    itemsEn: [
      'Aligned the battle consumable belt next to the OctoJoker tray so it never collides with top-right utility buttons.',
    ],
  },
  {
    version: 'v1.0.2',
    dateZh: '2026年12月5日',
    dateEn: 'Dec 5, 2026',
    itemsZh: [
      '放大四色像素扑克牌中央花色与角标点数，拉宽手牌间隙提升选牌与视觉辨识度。',
      '调整战斗顶部章鱼牌与消耗牌左对齐排布并优化金币栏留白，彻底消除与顶部工具栏的重叠。',
    ],
    itemsEn: [
      'Enlarged four-color playing card center pips, corner ranks, and hand spacing for clearer readability.',
      'Left-aligned Battle OctoJoker & Consumable trays and improved HUD clearance so nothing overlaps the top utility bar.',
    ],
  },
  {
    version: 'v1.0.1',
    dateZh: '2026年12月5日',
    dateEn: 'Dec 5, 2026',
    itemsZh: [
      '优化深渊商店右上角金币栏与左上角旋转金币间距，彻底消除与顶部按钮的重叠。',
      '调整胜利烟花与光圈转场的画面层次，烟花与雷电在结算弹窗背后绽放，不再遮挡奖励文字。',
      '修复深海满月陨石坑绘制连线，并微调牌堆剩余张数徽标位置使其更紧凑利落。',
    ],
    itemsEn: [
      'Adjusted Abyss Shop coin badge spacing so it never overlaps top utility buttons.',
      'Layered victory fireworks behind the Round Reward modal while keeping pixel iris transitions on top.',
      'Refined pixel moon craters into clean circles and tucked the deck counter cleanly onto the card back.',
    ],
  },
  {
    version: 'v1.0.0',
    dateZh: '2026年12月5日',
    dateEn: 'Dec 5, 2026',
    itemsZh: [
      '完整复刻深海像素风扑克肉鸽《章鱼牌 OCTOJOKER》，纯前端轻量化构建，打开即玩无需等待大体积加载。',
      '内置 24 只神话与深海主题像素章鱼牌、15 种墨水瓶与星核罗盘消耗牌、8 个底注关卡与 8 位深海 Boss 盲注机制。',
      '实现「倍率越高，爆炸越猛」分级像素特效引擎（浪涌、狂潮、雷暴、海啸、深渊核爆）、像素光圈转场与 Web Audio 复古合成音效。',
      '支持四色高对比像素扑克牌、手牌按点数/花色排序、章鱼牌拖拽重排结算顺序、牌型手册、无尽模式与中英双语切换。',
    ],
    itemsEn: [
      'Initial release of OCTOJOKER — a lightweight deep-sea pixel-art poker roguelike built natively for instant browser play.',
      'Features 24 mythological & deep-sea OctoJokers, 15 Ink & Star Core consumables, 8 Antes, and 8 unique Abyssal Boss Blinds.',
      'Added tiered multiplier explosion engine (Surge, Riptide, Tempest, Tsunami, Abyssal Nova), pixel iris transitions, and Web Audio chiptune SFX.',
      'Includes four-color pixel playing cards, rank/suit sorting, drag-to-reorder jokers, Poker Hand guide, Endless Mode, and bilingual ZH/EN UI.',
    ],
  },
];
