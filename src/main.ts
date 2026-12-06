import './styles.css';
import type {
  BossEffectId,
  ConsumableDef,
  GameState,
  OctoJokerDef,
  OwnedOctoJoker,
  PlayingCard,
} from './types';
import { APP_VERSION, CHANGELOG } from './changelog';
import { t } from './i18n';
import { HAND_TYPE_MAP, HAND_TYPES, getHandBaseStats } from './data/hands';
import { OCTOJOKER_MAP } from './data/octojokers';
import { CONSUMABLE_MAP } from './data/consumables';
import { getRankLabel, getSuitSymbol } from './engine/deck';
import { evaluatePokerHand, isCardDebuffed, resolvePlayedHand } from './engine/poker';
import {
  advanceAfterShop,
  buyShopConsumable,
  buyShopJoker,
  clearSavedGame,
  computeRoundReward,
  createNewGameState,
  discardSelectedCards,
  drawUpToLimit,
  getCurrentBlind,
  getSellPrice,
  loadSavedGame,
  openShop,
  reorderOwnedJokers,
  rerollShop,
  saveGameState,
  sellOwnedJoker,
  setSortMode,
  skipCurrentBlind,
  startBattleRound,
  toggleSelectCard,
  useConsumableInBattle,
} from './engine/game';
import { sound } from './engine/audio';
import { getSpriteDataUrl } from './canvas/pixelSprites';
import { AbyssBackdrop } from './canvas/background';

const sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

class OctoJokerApp {
  private state: GameState;
  private usedBossEffects: BossEffectId[] = [];
  private shellEl!: HTMLDivElement;
  private uiLayer!: HTMLDivElement;
  private tooltipEl!: HTMLDivElement;
  private backdrop!: AbyssBackdrop;

  private activeModal: 'none' | 'hand_guide' | 'changelog' = 'none';
  private arenaBannerText = '';
  private arenaBannerTier = 'tier-normal';
  private activeScoringCardId: string | null = null;
  private activeCardPopup: { cardId: string; text: string; kind: 'chips' | 'mult' | 'xmult' | 'debuff' } | null = null;
  private activeJokerUid: string | null = null;
  private activeJokerPopup: { uid: string; text: string; kind: 'chips' | 'mult' | 'xmult' } | null = null;
  private dragJokerIdx: number | null = null;

  constructor(root: HTMLElement) {
    this.state = createNewGameState('zh', false);

    root.innerHTML = `
      <div class="stage-shell" id="stage-shell">
        <canvas id="bg-canvas" class="stage-canvas"></canvas>
        <div id="ui-layer"></div>
        <canvas id="fx-canvas" class="stage-canvas"></canvas>
        <canvas id="iris-canvas" class="stage-canvas"></canvas>
      </div>
      <div id="game-tooltip" class="game-tooltip"></div>
    `;

    this.shellEl = root.querySelector('#stage-shell') as HTMLDivElement;
    this.uiLayer = root.querySelector('#ui-layer') as HTMLDivElement;
    this.tooltipEl = root.querySelector('#game-tooltip') as HTMLDivElement;

    const bgCanvas = root.querySelector('#bg-canvas') as HTMLCanvasElement;
    const fxCanvas = root.querySelector('#fx-canvas') as HTMLCanvasElement;
    const irisCanvas = root.querySelector('#iris-canvas') as HTMLCanvasElement;
    this.backdrop = new AbyssBackdrop(bgCanvas, fxCanvas, this.shellEl, irisCanvas);

    this.syncRouteFromHash();
    window.addEventListener('hashchange', () => {
      this.syncRouteFromHash();
      this.render();
    });

    this.render();
  }

  private syncRouteFromHash() {
    const hash = window.location.hash;
    const path = window.location.pathname;
    if (hash === '#/changelog' || path.endsWith('/changelog')) {
      this.activeModal = 'changelog';
    }
  }

  private openChangelog() {
    sound.playClick();
    this.activeModal = 'changelog';
    if (window.location.hash !== '#/changelog') {
      history.replaceState(null, '', '#/changelog');
    }
    this.render();
  }

  private closeModal() {
    sound.playClick();
    this.activeModal = 'none';
    if (window.location.hash === '#/changelog') {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    this.render();
  }

  private transitionTo(fn: () => void) {
    this.hideTooltip();
    sound.playTransition();
    this.backdrop.triggerIrisTransition(() => {
      fn();
      this.backdrop.setScreen(this.state.screen);
      saveGameState(this.state);
      this.render();
    });
  }

  private showToast(msg: string) {
    const el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = msg;
    this.shellEl.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }

  private showTooltip(html: string, evt: MouseEvent) {
    this.tooltipEl.innerHTML = html;
    this.tooltipEl.classList.add('visible');
    this.positionTooltip(evt);
  }

  private positionTooltip(evt: MouseEvent) {
    const pad = 14;
    const rect = this.tooltipEl.getBoundingClientRect();
    let x = evt.clientX + 14;
    let y = evt.clientY + 14;
    if (x + rect.width + pad > window.innerWidth) {
      x = Math.max(pad, evt.clientX - rect.width - 14);
    }
    if (y + rect.height + pad > window.innerHeight) {
      y = Math.max(pad, evt.clientY - rect.height - 14);
    }
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
  }

  private hideTooltip() {
    this.tooltipEl.classList.remove('visible');
  }

  private buildJokerTooltipHtml(def: OctoJokerDef, owned?: OwnedOctoJoker, price?: number): string {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const rarityLabel =
      def.rarity === 'rare'
        ? L.rarityRare
        : def.rarity === 'uncommon'
          ? L.rarityUncommon
          : L.rarityCommon;
    const pricePart = price !== undefined ? ` · $${price}` : ` · ${L.sellPrefix}$${getSellPrice(def.cost)}`;
    const scaleNote =
      def.scales && owned
        ? `<div style="color:#fde047;margin-bottom:6px;font-size:12px;">${
            zh ? `当前已叠加：+${owned.scalingValue} 倍率` : `Current stack: +${owned.scalingValue} Mult`
          }</div>`
        : '';

    return `
      <div class="tt-name">${zh ? def.nameZh : def.nameEn}</div>
      <div class="tt-meta ${def.rarity}">${rarityLabel}${pricePart}</div>
      <div class="tt-desc">${zh ? def.descZh : def.descEn}</div>
      ${scaleNote}
      <div class="tt-flavor">
        ${zh ? def.flavorZh : def.flavorEn}<br/>
        —— ${zh ? def.sourceZh : def.sourceEn}
      </div>
    `;
  }

  private buildConsumableTooltipHtml(def: ConsumableDef, inBattle: boolean): string {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const hint = inBattle
      ? `<div style="color:#fde047;margin-top:6px;font-size:12px;">${
          def.kind === 'ink' ? L.useInBattleHint : L.clickToUse
        }</div>`
      : '';
    return `
      <div class="tt-name">${zh ? def.nameZh : def.nameEn}</div>
      <div class="tt-meta consumable">${L.consumableTag} · $${def.cost}</div>
      <div class="tt-desc">${zh ? def.descZh : def.descEn}</div>
      ${hint}
    `;
  }

  private bindTooltip(el: HTMLElement, htmlProvider: () => string) {
    el.addEventListener('mouseenter', (e) => this.showTooltip(htmlProvider(), e));
    el.addEventListener('mousemove', (e) => this.positionTooltip(e));
    el.addEventListener('mouseleave', () => this.hideTooltip());
  }

  private async handlePlayHand() {
    if (this.state.isResolving || this.state.selectedIds.length === 0 || this.state.handsLeft <= 0) return;
    const blind = getCurrentBlind(this.state);
    if (blind.bossEffect === 'must_play_five' && this.state.selectedIds.length !== 5) {
      sound.playDebuff();
      this.showToast(t(this.state.locale).mustFiveHint);
      return;
    }

    this.hideTooltip();
    this.state.isResolving = true;
    const selSet = new Set(this.state.selectedIds);
    const played = this.state.hand.filter((c) => selSet.has(c.id));
    const remaining = this.state.hand.filter((c) => !selSet.has(c.id));

    this.state.hand = remaining;
    this.state.playedCards = played;
    this.state.selectedIds = [];
    this.state.handsLeft -= 1;
    this.state.totalHandsPlayed += 1;

    const resolution = resolvePlayedHand({
      playedCards: played,
      remainingHandCards: remaining,
      jokers: this.state.jokers,
      handLevels: this.state.handLevels,
      money: this.state.money,
      handsLeftAfterPlay: this.state.handsLeft,
      discardsLeft: this.state.discardsLeft,
      bossEffect: blind.bossEffect,
    });

    const zh = this.state.locale === 'zh';
    const handDef = HAND_TYPE_MAP[resolution.evalResult.handType];
    this.state.displayHandLabel = `${zh ? handDef.nameZh : handDef.nameEn} Lv.${resolution.evalResult.level}`;
    this.state.displayChips = resolution.evalResult.baseChips;
    this.state.displayMult = resolution.evalResult.baseMult;
    this.arenaBannerText = `${zh ? handDef.nameZh : handDef.nameEn}！`;
    this.arenaBannerTier = 'tier-normal';
    sound.playDeal();
    this.render();
    await sleep(340);

    let combo = 0;
    for (const step of resolution.steps) {
      if (step.kind === 'base') continue;
      combo++;

      if (step.kind === 'debuff' && step.cardId) {
        this.activeScoringCardId = step.cardId;
        this.activeCardPopup = {
          cardId: step.cardId,
          text: zh ? step.labelZh : step.labelEn,
          kind: 'debuff',
        };
        sound.playDebuff();
        this.render();
        await sleep(280);
        continue;
      }

      if (step.kind === 'card' && step.cardId) {
        this.activeScoringCardId = step.cardId;
        this.activeCardPopup = {
          cardId: step.cardId,
          text: zh ? step.labelZh : step.labelEn,
          kind: step.multMultiply > 1 ? 'xmult' : step.multDelta > 0 ? 'mult' : 'chips',
        };
        this.state.displayChips = step.chipsAfter;
        this.state.displayMult = step.multAfter;
        if (step.moneyDelta !== 0) {
          this.state.money = Math.max(0, this.state.money + step.moneyDelta);
        }
        sound.playChipScore(combo);
        this.render();

        const cardEl = this.uiLayer.querySelector(`[data-played-id="${step.cardId}"]`);
        if (cardEl) {
          const r = cardEl.getBoundingClientRect();
          this.backdrop.triggerCardPop(
            r.left + r.width / 2,
            r.top + r.height * 0.35,
            step.multMultiply > 1 ? '#facc15' : step.multDelta > 0 ? '#f87171' : '#60a5fa',
          );
        }
        await sleep(320);
      }

      if (step.kind === 'joker' && step.jokerUid) {
        this.activeScoringCardId = null;
        this.activeCardPopup = null;
        this.activeJokerUid = step.jokerUid;
        this.activeJokerPopup = {
          uid: step.jokerUid,
          text: zh ? step.labelZh : step.labelEn,
          kind: step.multMultiply > 1 ? 'xmult' : step.multDelta > 0 ? 'mult' : 'chips',
        };
        this.state.displayChips = step.chipsAfter;
        this.state.displayMult = step.multAfter;
        if (step.moneyDelta !== 0) {
          this.state.money = Math.max(0, this.state.money + step.moneyDelta);
        }
        if (resolution.jokerScaleUpdates[step.jokerUid] !== undefined) {
          const jObj = this.state.jokers.find((j) => j.uid === step.jokerUid);
          if (jObj) jObj.scalingValue = resolution.jokerScaleUpdates[step.jokerUid];
        }
        sound.playJokerTrigger(step.multMultiply > 1, combo);
        this.render();

        const jEl = this.uiLayer.querySelector(`[data-joker-uid="${step.jokerUid}"]`);
        if (jEl) {
          const r = jEl.getBoundingClientRect();
          this.backdrop.triggerCardPop(
            r.left + r.width / 2,
            r.top + r.height / 2,
            step.multMultiply > 1 ? '#facc15' : step.multDelta > 0 ? '#f87171' : '#60a5fa',
          );
        }
        await sleep(360);
      }
    }

    this.activeScoringCardId = null;
    this.activeCardPopup = null;
    this.activeJokerUid = null;
    this.activeJokerPopup = null;

    const finalMult = resolution.finalMult;
    const L = t(this.state.locale);
    if (finalMult >= 80) {
      this.arenaBannerText = `${L.mult} ×${finalMult}  ${L.tierNames.nova}`;
      this.arenaBannerTier = 'tier-nova';
    } else if (finalMult >= 40) {
      this.arenaBannerText = `${L.mult} ×${finalMult}  ${L.tierNames.tsunami}`;
      this.arenaBannerTier = 'tier-tsunami';
    } else if (finalMult >= 20) {
      this.arenaBannerText = `${L.mult} ×${finalMult}  ${L.tierNames.tempest}`;
      this.arenaBannerTier = 'tier-tempest';
    } else if (finalMult >= 10) {
      this.arenaBannerText = `${L.mult} ×${finalMult}  ${L.tierNames.riptide}`;
      this.arenaBannerTier = 'tier-riptide';
    } else if (finalMult >= 4) {
      this.arenaBannerText = `${L.mult} ×${finalMult}  ${L.tierNames.surge}`;
      this.arenaBannerTier = 'tier-surge';
    } else {
      this.arenaBannerText = `+${resolution.totalScore.toLocaleString()}`;
      this.arenaBannerTier = 'tier-normal';
    }

    this.state.roundScore += resolution.totalScore;
    if (resolution.totalScore > this.state.bestHandScore) {
      this.state.bestHandScore = resolution.totalScore;
    }
    if (finalMult > this.state.bestMult) {
      this.state.bestMult = finalMult;
    }

    sound.playExplosion(finalMult);
    this.backdrop.triggerExplosion(finalMult, 0.5, 0.44);
    this.render();
    await sleep(finalMult >= 20 ? 1050 : 750);

    this.state.discardPile.push(...this.state.playedCards);
    this.state.playedCards = [];
    this.arenaBannerText = '';

    if (this.state.roundScore >= blind.targetScore) {
      this.state.roundsWon += 1;
      drawUpToLimit(this.state);
      this.state.rewardModal = computeRoundReward(this.state);
      this.state.isResolving = false;
      sound.playVictory();
      this.backdrop.triggerWinFireworks();
      saveGameState(this.state);
      this.render();
      return;
    }

    if (this.state.handsLeft <= 0) {
      this.state.isResolving = false;
      this.state.screen = 'gameover';
      clearSavedGame();
      sound.playGameOver();
      this.backdrop.setScreen('gameover');
      this.render();
      return;
    }

    drawUpToLimit(this.state);
    this.state.isResolving = false;
    saveGameState(this.state);
    this.render();
  }

  private render() {
    this.backdrop.setScreen(this.state.screen);
    this.uiLayer.innerHTML = '';

    this.uiLayer.appendChild(this.renderUtilityBar());

    switch (this.state.screen) {
      case 'menu':
        this.uiLayer.appendChild(this.renderMenu());
        break;
      case 'blind_select':
        this.uiLayer.appendChild(this.renderBlindSelect());
        break;
      case 'battle':
        this.uiLayer.appendChild(this.renderBattle());
        break;
      case 'shop':
        this.uiLayer.appendChild(this.renderShop());
        break;
      case 'victory':
        this.uiLayer.appendChild(this.renderEndScreen(true));
        break;
      case 'gameover':
        this.uiLayer.appendChild(this.renderEndScreen(false));
        break;
    }

    if (this.activeModal === 'hand_guide') {
      this.uiLayer.appendChild(this.renderHandGuideModal());
    } else if (this.activeModal === 'changelog') {
      this.uiLayer.appendChild(this.renderChangelogModal());
    }
  }

  private renderUtilityBar(): HTMLElement {
    const L = t(this.state.locale);
    const bar = document.createElement('div');
    bar.className = 'utility-bar';

    if (this.state.screen !== 'menu') {
      const guideBtn = document.createElement('button');
      guideBtn.className = 'util-btn';
      guideBtn.textContent = L.handGuide;
      guideBtn.onclick = () => {
        sound.playClick();
        this.activeModal = 'hand_guide';
        this.render();
      };
      bar.appendChild(guideBtn);
    }

    const soundBtn = document.createElement('button');
    soundBtn.className = 'util-btn';
    soundBtn.textContent = this.state.muted ? L.soundOff : L.soundOn;
    soundBtn.onclick = () => {
      this.state.muted = !this.state.muted;
      sound.muted = this.state.muted;
      if (!this.state.muted) sound.playClick();
      this.render();
    };
    bar.appendChild(soundBtn);

    const langBtn = document.createElement('button');
    langBtn.className = 'util-btn';
    langBtn.textContent = this.state.locale === 'zh' ? 'EN' : '中文';
    langBtn.onclick = () => {
      sound.playClick();
      this.state.locale = this.state.locale === 'zh' ? 'en' : 'zh';
      this.render();
    };
    bar.appendChild(langBtn);

    const verBtn = document.createElement('button');
    verBtn.className = 'util-btn version-pill';
    verBtn.textContent = `v${APP_VERSION}`;
    verBtn.title = L.changelogTitle;
    verBtn.onclick = () => this.openChangelog();
    bar.appendChild(verBtn);

    if (this.state.screen !== 'menu') {
      const menuBtn = document.createElement('button');
      menuBtn.className = 'util-btn';
      menuBtn.textContent = L.menuShort;
      menuBtn.onclick = () => {
        saveGameState(this.state);
        this.transitionTo(() => {
          this.state.screen = 'menu';
        });
      };
      bar.appendChild(menuBtn);
    }

    return bar;
  }

  private renderMenu(): HTMLElement {
    const L = t(this.state.locale);
    const saved = loadSavedGame();
    const wrap = document.createElement('div');
    wrap.className = 'menu-screen';

    const hero = document.createElement('div');
    hero.className = 'menu-hero';
    hero.innerHTML = `
      <h1 class="menu-title-zh">${L.gameTitle}</h1>
      <div class="menu-title-en">${L.gameSubtitle}</div>
    `;
    wrap.appendChild(hero);

    const center = document.createElement('div');
    center.className = 'menu-center';
    center.innerHTML = `<p class="menu-tagline">${L.tagline}</p>`;

    const actions = document.createElement('div');
    actions.className = 'menu-actions';

    const startBtn = document.createElement('button');
    startBtn.className = 'px-btn px-btn-gold';
    startBtn.id = 'btn-start-game';
    startBtn.textContent = L.startGame;
    startBtn.onclick = () => {
      this.usedBossEffects = [];
      clearSavedGame();
      this.transitionTo(() => {
        this.state = createNewGameState(this.state.locale, this.state.muted);
        this.state.screen = 'blind_select';
      });
    };
    actions.appendChild(startBtn);

    if (saved && saved.screen !== 'menu' && saved.screen !== 'gameover') {
      const contBtn = document.createElement('button');
      contBtn.className = 'px-btn';
      contBtn.textContent = `${L.continueGame} (${L.anteLabel} ${saved.ante})`;
      contBtn.onclick = () => {
        this.transitionTo(() => {
          this.state = { ...saved, locale: this.state.locale, muted: this.state.muted };
        });
      };
      actions.appendChild(contBtn);
    }

    const secRow = document.createElement('div');
    secRow.className = 'menu-secondary-row';

    const guideBtn = document.createElement('button');
    guideBtn.className = 'px-btn';
    guideBtn.textContent = L.handGuide;
    guideBtn.onclick = () => {
      sound.playClick();
      this.activeModal = 'hand_guide';
      this.render();
    };
    secRow.appendChild(guideBtn);

    const logBtn = document.createElement('button');
    logBtn.className = 'px-btn';
    logBtn.textContent = L.changelogTitle;
    logBtn.onclick = () => this.openChangelog();
    secRow.appendChild(logBtn);

    actions.appendChild(secRow);
    center.appendChild(actions);
    wrap.appendChild(center);

    const cast = document.createElement('div');
    cast.className = 'menu-cast';
    const castItems: { sprite: string; card?: { rank: 12 | 9; suit: 'clubs' | 'hearts' } }[] = [
      { sprite: 'octo_cthulhu', card: { rank: 12, suit: 'clubs' } },
      { sprite: 'octo_squidward' },
      { sprite: 'octo_ghost' },
      { sprite: 'octo_viking', card: { rank: 9, suit: 'hearts' } },
    ];
    for (const item of castItems) {
      const grp = document.createElement('div');
      grp.className = 'cast-group';

      const img = document.createElement('img');
      img.className = 'pixel-art cast-octo';
      img.src = getSpriteDataUrl(item.sprite, 5);
      img.alt = item.sprite;
      grp.appendChild(img);

      if (item.card) {
        const fakeCard: PlayingCard = {
          id: 'prop',
          rank: item.card.rank,
          suit: item.card.suit,
          enhancement: 'none',
          bonusChips: 0,
        };
        const cardEl = this.createPlayingCardEl(fakeCard, false, false);
        cardEl.classList.add('cast-prop-card');
        grp.appendChild(cardEl);
      }

      cast.appendChild(grp);
    }
    wrap.appendChild(cast);

    const footer = document.createElement('div');
    footer.className = 'menu-footer';
    footer.textContent = `${L.footerCredit} · v${APP_VERSION}`;
    wrap.appendChild(footer);

    return wrap;
  }

  private renderBlindSelect(): HTMLElement {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const wrap = document.createElement('div');
    wrap.className = 'blind-screen';

    const title = document.createElement('h2');
    title.className = 'screen-header-title';
    title.textContent = L.selectBlind;
    wrap.appendChild(title);

    const sub = document.createElement('div');
    sub.className = 'screen-header-sub';
    sub.textContent = `${L.anteLabel} ${this.state.ante}${this.state.endless ? ' ∞' : ` / ${this.state.maxAnte}`}`;
    wrap.appendChild(sub);

    const moneyRow = document.createElement('div');
    moneyRow.className = 'money-hud';
    moneyRow.innerHTML = `<img class="pixel-art" src="${getSpriteDataUrl('coin', 3)}" alt="$" /><span>$${this.state.money}</span>`;
    wrap.appendChild(moneyRow);

    const row = document.createElement('div');
    row.className = 'blind-cards-row';

    this.state.currentAnteBlinds.forEach((blind, idx) => {
      const card = document.createElement('div');
      const isCurrent = idx === this.state.blindIndex;
      const isCleared = idx < this.state.blindIndex;
      card.className = `blind-card ${isCurrent ? 'active' : isCleared ? 'cleared' : 'locked'}`;

      const icon = document.createElement('img');
      icon.className = 'pixel-art blind-icon';
      icon.src = getSpriteDataUrl(blind.spriteKey, 4);
      card.appendChild(icon);

      const name = document.createElement('div');
      name.className = `blind-name ${blind.tier}`;
      name.textContent = zh ? blind.nameZh : blind.nameEn;
      card.appendChild(name);

      const target = document.createElement('div');
      target.className = 'blind-target';
      target.textContent = `${L.target} ${blind.targetScore.toLocaleString()}`;
      card.appendChild(target);

      const reward = document.createElement('div');
      reward.className = 'blind-reward';
      reward.textContent = `${L.reward} $${blind.reward}`;
      card.appendChild(reward);

      if (blind.bossDescZh) {
        const rule = document.createElement('div');
        rule.className = 'blind-boss-rule';
        rule.textContent = zh ? blind.bossDescZh : blind.bossDescEn ?? '';
        card.appendChild(rule);
      }

      const status = document.createElement('div');
      status.className = 'blind-status';
      status.textContent = isCurrent ? L.statusCurrent : isCleared ? L.statusCleared : L.statusLocked;
      card.appendChild(status);

      row.appendChild(card);
    });
    wrap.appendChild(row);

    const currentBlind = getCurrentBlind(this.state);
    const actions = document.createElement('div');
    actions.className = 'blind-actions';

    const playBtn = document.createElement('button');
    playBtn.className = 'px-btn px-btn-gold';
    playBtn.id = 'btn-attack-blind';
    playBtn.textContent = L.attack;
    playBtn.onclick = () => {
      this.transitionTo(() => {
        startBattleRound(this.state);
      });
    };
    actions.appendChild(playBtn);

    if (currentBlind.tier !== 'boss') {
      const skipBtn = document.createElement('button');
      skipBtn.className = 'px-btn';
      skipBtn.id = 'btn-skip-blind';
      skipBtn.textContent = `${L.skip} +$${currentBlind.skipReward ?? 3}`;
      skipBtn.onclick = () => {
        sound.playCoin();
        skipCurrentBlind(this.state);
        saveGameState(this.state);
        this.render();
      };
      actions.appendChild(skipBtn);
    }

    wrap.appendChild(actions);
    return wrap;
  }

  private renderBattle(): HTMLElement {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const blind = getCurrentBlind(this.state);
    const wrap = document.createElement('div');
    wrap.className = 'battle-screen';

    const blindBox = document.createElement('div');
    blindBox.className = 'px-panel battle-blind-box';
    blindBox.innerHTML = `
      <img class="pixel-art blind-icon" src="${getSpriteDataUrl(blind.spriteKey, 4)}" alt="blind" />
      <div class="battle-blind-meta">
        <div class="battle-blind-name">${zh ? blind.nameZh : blind.nameEn}</div>
        <div class="battle-blind-target">${L.target} ${blind.targetScore.toLocaleString()}</div>
        <div class="battle-blind-ante">${L.anteLabel} ${this.state.ante}/${this.state.endless ? '∞' : this.state.maxAnte}</div>
        ${blind.bossDescZh ? `<div class="battle-blind-debuff">${zh ? blind.bossDescZh : blind.bossDescEn}</div>` : ''}
      </div>
    `;
    wrap.appendChild(blindBox);

    const topBar = document.createElement('div');
    topBar.className = 'battle-top-bar';

    const jWrap = document.createElement('div');
    if (this.state.jokers.length > 0) {
      const lbl = document.createElement('div');
      lbl.className = 'belt-label';
      lbl.textContent = `${L.shopJokers} ${this.state.jokers.length}/${this.state.maxJokers} · ${L.dragTip}`;
      jWrap.appendChild(lbl);
    }
    const jBelt = document.createElement('div');
    jBelt.className = 'joker-belt';
    this.state.jokers.forEach((owned, idx) => {
      jBelt.appendChild(this.createOwnedJokerEl(owned, idx, false));
    });
    jWrap.appendChild(jBelt);
    topBar.appendChild(jWrap);

    if (this.state.consumables.length > 0) {
      const cWrap = document.createElement('div');
      const lbl = document.createElement('div');
      lbl.className = 'belt-label';
      lbl.textContent = `${L.yourConsumables} ${this.state.consumables.length}/${this.state.maxConsumables}`;
      cWrap.appendChild(lbl);

      const cBelt = document.createElement('div');
      cBelt.className = 'consumable-belt';
      for (const ownedC of this.state.consumables) {
        const def = CONSUMABLE_MAP[ownedC.defId];
        if (!def) continue;
        const cEl = document.createElement('div');
        cEl.className = `consumable-card kind-${def.kind}`;
        cEl.innerHTML = `
          <img class="pixel-art consumable-sprite" src="${getSpriteDataUrl(def.spriteKey, 3)}" alt="${def.nameZh}" />
          <div class="consumable-short">${zh ? def.nameZh : def.nameEn}</div>
        `;
        this.bindTooltip(cEl, () => this.buildConsumableTooltipHtml(def, true));
        cEl.onclick = () => {
          if (this.state.isResolving) return;
          const res = useConsumableInBattle(this.state, ownedC.uid);
          if (res.ok) {
            sound.playUpgrade();
            this.hideTooltip();
            this.showToast(zh ? res.messageZh ?? L.usedToast : res.messageEn ?? L.usedToast);
            saveGameState(this.state);
            this.render();
          } else {
            sound.playDebuff();
            this.showToast(zh ? res.messageZh ?? L.useInBattleHint : res.messageEn ?? L.useInBattleHint);
          }
        };
        cBelt.appendChild(cEl);
      }
      cWrap.appendChild(cBelt);
      topBar.appendChild(cWrap);
    }
    wrap.appendChild(topBar);

    const moneyArea = document.createElement('div');
    moneyArea.className = 'battle-money-area';
    moneyArea.innerHTML = `
      <div class="money-hud">
        <img class="pixel-art" src="${getSpriteDataUrl('coin', 3)}" alt="$" />
        <span>$${this.state.money}</span>
      </div>
    `;
    wrap.appendChild(moneyArea);

    const pct = Math.min(100, Math.round((this.state.roundScore / Math.max(1, blind.targetScore)) * 100));
    const cleared = this.state.roundScore >= blind.targetScore;
    const scorePanel = document.createElement('div');
    scorePanel.className = 'px-panel battle-score-panel';
    scorePanel.innerHTML = `
      <div class="panel-caption">${L.roundScore}</div>
      <div class="round-score-val">${this.state.roundScore.toLocaleString()}</div>
      <div class="score-progress-track">
        <div class="score-progress-fill ${cleared ? 'cleared' : ''}" style="width: ${pct}%"></div>
      </div>
      <div class="resource-row res-hands">${L.hands} <span class="res-num">${this.state.handsLeft}</span></div>
      <div class="resource-row res-discards">${L.discards} <span class="res-num">${this.state.discardsLeft}</span></div>
    `;
    wrap.appendChild(scorePanel);

    const arena = document.createElement('div');
    arena.className = 'battle-arena';
    const banner = document.createElement('div');
    banner.className = `arena-banner ${this.arenaBannerTier}`;
    banner.textContent = this.arenaBannerText;
    arena.appendChild(banner);

    const playedRow = document.createElement('div');
    playedRow.className = 'played-cards-row';
    for (const pc of this.state.playedCards) {
      const debuffed = isCardDebuffed(pc, blind.bossEffect);
      const cardEl = this.createPlayingCardEl(pc, false, debuffed);
      cardEl.dataset.playedId = pc.id;
      if (this.activeScoringCardId === pc.id) {
        cardEl.classList.add('scoring-active');
      }
      if (this.activeCardPopup && this.activeCardPopup.cardId === pc.id) {
        const pop = document.createElement('div');
        pop.className = `card-float-pop ${this.activeCardPopup.kind}`;
        pop.textContent = this.activeCardPopup.text;
        cardEl.appendChild(pop);
      }
      playedRow.appendChild(cardEl);
    }
    arena.appendChild(playedRow);
    wrap.appendChild(arena);

    const formulaPanel = document.createElement('div');
    formulaPanel.className = 'px-panel battle-formula-panel';
    formulaPanel.innerHTML = `
      <div class="formula-hand-name">${this.state.displayHandLabel}</div>
      <div class="formula-boxes">
        <div class="formula-box">
          <div class="formula-num chips ${this.activeCardPopup?.kind === 'chips' || this.activeJokerPopup?.kind === 'chips' ? 'bump' : ''}">${this.state.displayChips}</div>
          <div class="formula-label chips">${L.chips}</div>
        </div>
        <div class="formula-x">×</div>
        <div class="formula-box">
          <div class="formula-num mult ${this.activeCardPopup?.kind === 'mult' || this.activeCardPopup?.kind === 'xmult' || this.activeJokerPopup?.kind === 'mult' || this.activeJokerPopup?.kind === 'xmult' ? 'bump' : ''}">${this.state.displayMult}</div>
          <div class="formula-label mult">${L.mult}</div>
        </div>
      </div>
      <div class="formula-motto">${L.motto}</div>
    `;
    wrap.appendChild(formulaPanel);

    const previewCol = document.createElement('div');
    previewCol.className = 'battle-preview-col';

    const previewBox = document.createElement('div');
    previewBox.className = 'px-panel preview-box';
    const selectedCards = this.state.hand.filter((c) => this.state.selectedIds.includes(c.id));
    if (selectedCards.length > 0) {
      const ev = evaluatePokerHand(selectedCards, this.state.handLevels);
      const hDef = HAND_TYPE_MAP[ev.handType];
      const mustFiveWarn =
        blind.bossEffect === 'must_play_five' && selectedCards.length !== 5
          ? `<div class="preview-warn">${L.mustFiveHint}</div>`
          : '';
      previewBox.innerHTML = `
        <div class="preview-hand-title">${zh ? hDef.nameZh : hDef.nameEn} Lv.${ev.level}</div>
        <div class="preview-hand-stats">${ev.baseChips} × ${ev.baseMult}</div>
        ${mustFiveWarn}
      `;
    } else {
      previewBox.innerHTML = `<div class="preview-hint">${L.selectHint}</div>`;
    }
    previewCol.appendChild(previewBox);

    const sortRow = document.createElement('div');
    sortRow.className = 'sort-row';

    const rankBtn = document.createElement('button');
    rankBtn.className = `px-btn sort-btn ${this.state.sortMode === 'rank' ? 'active' : ''}`;
    rankBtn.textContent = L.sortRank;
    rankBtn.onclick = () => {
      if (this.state.isResolving) return;
      sound.playSort();
      setSortMode(this.state, 'rank');
      this.render();
    };
    sortRow.appendChild(rankBtn);

    const suitBtn = document.createElement('button');
    suitBtn.className = `px-btn sort-btn ${this.state.sortMode === 'suit' ? 'active' : ''}`;
    suitBtn.textContent = L.sortSuit;
    suitBtn.onclick = () => {
      if (this.state.isResolving) return;
      sound.playSort();
      setSortMode(this.state, 'suit');
      this.render();
    };
    sortRow.appendChild(suitBtn);

    previewCol.appendChild(sortRow);
    wrap.appendChild(previewCol);

    const handZone = document.createElement('div');
    handZone.className = 'hand-zone';
    for (const card of this.state.hand) {
      const isSel = this.state.selectedIds.includes(card.id);
      const debuffed = isCardDebuffed(card, blind.bossEffect);
      const cardEl = this.createPlayingCardEl(card, isSel, debuffed);
      cardEl.dataset.handCardId = card.id;
      cardEl.onclick = () => {
        if (this.state.isResolving || this.state.rewardModal) return;
        const added = toggleSelectCard(this.state, card.id);
        sound.playCardSelect(added);
        this.render();
      };
      if (card.enhancement !== 'none') {
        const enhText =
          card.enhancement === 'gold'
            ? L.enhancementGold
            : card.enhancement === 'holo'
              ? L.enhancementHolo
              : L.enhancementGlass;
        this.bindTooltip(
          cardEl,
          () => `<div class="tt-name">${getRankLabel(card.rank)}${getSuitSymbol(card.suit)}</div><div class="tt-desc">${enhText}</div>`,
        );
      }
      handZone.appendChild(cardEl);
    }
    wrap.appendChild(handZone);

    const actCol = document.createElement('div');
    actCol.className = 'battle-actions-col';

    const btnStack = document.createElement('div');
    btnStack.className = 'battle-btn-stack';

    const canPlay =
      !this.state.isResolving &&
      !this.state.rewardModal &&
      this.state.selectedIds.length > 0 &&
      this.state.handsLeft > 0 &&
      (blind.bossEffect !== 'must_play_five' || this.state.selectedIds.length === 5);

    const playBtn = document.createElement('button');
    playBtn.className = `px-btn ${canPlay ? 'px-btn-play' : ''}`;
    playBtn.id = 'btn-play-hand';
    playBtn.disabled = !canPlay;
    playBtn.textContent = L.playHand;
    playBtn.onclick = () => this.handlePlayHand();
    btnStack.appendChild(playBtn);

    const canDiscard =
      !this.state.isResolving &&
      !this.state.rewardModal &&
      this.state.selectedIds.length > 0 &&
      this.state.discardsLeft > 0;

    const discardBtn = document.createElement('button');
    discardBtn.className = `px-btn ${canDiscard ? 'px-btn-discard' : ''}`;
    discardBtn.id = 'btn-discard-hand';
    discardBtn.disabled = !canDiscard;
    discardBtn.textContent = L.discardHand;
    discardBtn.onclick = () => {
      if (!canDiscard) return;
      sound.playDiscard();
      discardSelectedCards(this.state);
      saveGameState(this.state);
      this.render();
    };
    btnStack.appendChild(discardBtn);
    actCol.appendChild(btnStack);

    const deckEl = document.createElement('div');
    deckEl.className = 'deck-pile';
    deckEl.title = `${L.deckLeft}: ${this.state.drawPile.length}`;
    deckEl.innerHTML = `
      <img class="pixel-art" src="${getSpriteDataUrl('card_back_octo', 3)}" alt="deck" />
      <div class="deck-count">${this.state.drawPile.length}</div>
    `;
    actCol.appendChild(deckEl);

    wrap.appendChild(actCol);

    if (this.state.rewardModal) {
      wrap.appendChild(this.renderRewardModal());
    }

    return wrap;
  }

  private renderRewardModal(): HTMLElement {
    const L = t(this.state.locale);
    const rw = this.state.rewardModal!;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';

    const box = document.createElement('div');
    box.className = 'modal-box';
    box.innerHTML = `
      <h3 class="modal-title">${L.roundRewardTitle}</h3>
      <div class="reward-rows">
        <div class="reward-line"><span>${L.blindRewardLine}</span><span class="val">+$${rw.blindReward}</span></div>
        <div class="reward-line"><span>${L.handsLeftLine}</span><span class="val">+$${rw.handsLeftBonus}</span></div>
        <div class="reward-line"><span>${L.interestLine}</span><span class="val">+$${rw.interestBonus}</span></div>
        ${rw.jokerBonus > 0 ? `<div class="reward-line"><span>${L.jokerBonusLine}</span><span class="val">+$${rw.jokerBonus}</span></div>` : ''}
      </div>
    `;

    const shopBtn = document.createElement('button');
    shopBtn.className = 'px-btn px-btn-gold';
    shopBtn.id = 'btn-enter-shop';
    shopBtn.textContent = L.enterShop;
    shopBtn.onclick = () => {
      sound.playCoin();
      this.transitionTo(() => {
        openShop(this.state);
      });
    };
    box.appendChild(shopBtn);

    backdrop.appendChild(box);
    return backdrop;
  }

  private renderShop(): HTMLElement {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const wrap = document.createElement('div');
    wrap.className = 'shop-screen';

    const header = document.createElement('div');
    header.className = 'shop-header';
    header.innerHTML = `
      <div style="width:120px;"></div>
      <h2 class="shop-title">${L.shopTitle}</h2>
      <div class="money-hud" style="margin-top:26px;">
        <img class="pixel-art" src="${getSpriteDataUrl('coin', 3)}" alt="$" />
        <span>$${this.state.money}</span>
      </div>
    `;
    wrap.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'shop-main-grid';

    const jSection = document.createElement('div');
    const jTitle = document.createElement('div');
    jTitle.className = 'shop-section-title';
    jTitle.textContent = L.shopJokers;
    jSection.appendChild(jTitle);

    const jShelf = document.createElement('div');
    jShelf.className = 'shop-shelf';
    for (const item of this.state.shopJokers) {
      const slot = document.createElement('div');
      slot.className = 'shop-slot';
      if (item.sold) {
        const soldBox = document.createElement('div');
        soldBox.className = 'shop-sold-slot';
        soldBox.textContent = L.soldOut;
        slot.appendChild(soldBox);
      } else {
        const def = OCTOJOKER_MAP[item.defId];
        const card = document.createElement('div');
        card.className = `joker-card rarity-${def.rarity}`;
        card.dataset.shopJokerUid = item.uid;
        card.innerHTML = `
          <img class="pixel-art joker-sprite" src="${getSpriteDataUrl(def.spriteKey, 4)}" alt="${def.nameZh}" />
          <div class="joker-short-tag">${zh ? def.shortTagZh : def.shortTagEn}</div>
        `;
        this.bindTooltip(card, () => this.buildJokerTooltipHtml(def, undefined, item.cost));
        card.onclick = (evt) => {
          const res = buyShopJoker(this.state, item.uid);
          if (res.ok) {
            sound.playCoin();
            this.hideTooltip();
            this.backdrop.triggerTreasureBurst(evt.clientX, evt.clientY);
            this.showToast(L.boughtToast);
            saveGameState(this.state);
            this.render();
          } else {
            sound.playDebuff();
            this.showToast(res.reason === 'full' ? L.jokerSlotsFull : L.notEnoughMoney);
          }
        };
        slot.appendChild(card);

        const price = document.createElement('div');
        price.className = `shop-price ${this.state.money < item.cost ? 'cannot-afford' : ''}`;
        price.textContent = `$${item.cost}`;
        slot.appendChild(price);
      }
      jShelf.appendChild(slot);
    }
    jSection.appendChild(jShelf);
    grid.appendChild(jSection);

    const cSection = document.createElement('div');
    const cTitle = document.createElement('div');
    cTitle.className = 'shop-section-title';
    cTitle.textContent = L.shopConsumables;
    cSection.appendChild(cTitle);

    const cShelf = document.createElement('div');
    cShelf.className = 'shop-shelf';
    for (const item of this.state.shopConsumables) {
      const slot = document.createElement('div');
      slot.className = 'shop-slot';
      if (item.sold) {
        const soldBox = document.createElement('div');
        soldBox.className = 'shop-sold-slot';
        soldBox.style.width = '78px';
        soldBox.textContent = L.soldOut;
        slot.appendChild(soldBox);
      } else {
        const def = CONSUMABLE_MAP[item.defId];
        const card = document.createElement('div');
        card.className = `consumable-card kind-${def.kind}`;
        card.dataset.shopConsumableUid = item.uid;
        card.innerHTML = `
          <img class="pixel-art consumable-sprite" src="${getSpriteDataUrl(def.spriteKey, 4)}" alt="${def.nameZh}" />
          <div class="consumable-short">${zh ? def.nameZh : def.nameEn}</div>
        `;
        this.bindTooltip(card, () => this.buildConsumableTooltipHtml(def, false));
        card.onclick = (evt) => {
          const res = buyShopConsumable(this.state, item.uid);
          if (res.ok) {
            this.hideTooltip();
            if (res.instantUpgradeHand) {
              sound.playUpgrade();
              const h = HAND_TYPE_MAP[res.instantUpgradeHand];
              this.backdrop.triggerCardPop(evt.clientX, evt.clientY, '#c084fc');
              this.showToast(
                `${zh ? h.nameZh : h.nameEn} → Lv.${this.state.handLevels[res.instantUpgradeHand]}!`,
              );
            } else {
              sound.playCoin();
              this.backdrop.triggerCardPop(evt.clientX, evt.clientY, '#5eead4');
              this.showToast(L.boughtToast);
            }
            saveGameState(this.state);
            this.render();
          } else {
            sound.playDebuff();
            this.showToast(res.reason === 'full' ? L.consumableSlotsFull : L.notEnoughMoney);
          }
        };
        slot.appendChild(card);

        const price = document.createElement('div');
        price.className = `shop-price ${this.state.money < item.cost ? 'cannot-afford' : ''}`;
        price.textContent = `$${item.cost}`;
        slot.appendChild(price);
      }
      cShelf.appendChild(slot);
    }
    cSection.appendChild(cShelf);
    grid.appendChild(cSection);

    const controls = document.createElement('div');
    controls.className = 'shop-controls';

    const rerollPrice = this.state.freeRerollUsed ? this.state.rerollCost : 0;
    const rerollBtn = document.createElement('button');
    rerollBtn.className = 'px-btn';
    rerollBtn.id = 'btn-shop-reroll';
    rerollBtn.disabled = this.state.money < rerollPrice;
    rerollBtn.textContent = this.state.freeRerollUsed ? `${L.rerollCost} $${rerollPrice}` : L.rerollFree;
    rerollBtn.onclick = () => {
      if (rerollShop(this.state)) {
        sound.playSort();
        saveGameState(this.state);
        this.render();
      }
    };
    controls.appendChild(rerollBtn);

    const nextBtn = document.createElement('button');
    nextBtn.className = 'px-btn px-btn-gold';
    nextBtn.id = 'btn-shop-next';
    nextBtn.textContent = L.nextRound;
    nextBtn.onclick = () => {
      this.transitionTo(() => {
        advanceAfterShop(this.state, this.usedBossEffects);
      });
    };
    controls.appendChild(nextBtn);

    grid.appendChild(controls);
    wrap.appendChild(grid);

    const ownedArea = document.createElement('div');
    ownedArea.className = 'shop-owned-area';

    const ownedJWrap = document.createElement('div');
    const ownedJTitle = document.createElement('div');
    ownedJTitle.className = 'shop-section-title';
    ownedJTitle.textContent = `${L.yourJokers}   ${this.state.jokers.length}/${this.state.maxJokers}`;
    ownedJWrap.appendChild(ownedJTitle);

    const ownedJRow = document.createElement('div');
    ownedJRow.className = 'owned-row';
    this.state.jokers.forEach((owned, idx) => {
      ownedJRow.appendChild(this.createOwnedJokerEl(owned, idx, true));
    });
    ownedJWrap.appendChild(ownedJRow);
    ownedArea.appendChild(ownedJWrap);

    if (this.state.consumables.length > 0) {
      const ownedCWrap = document.createElement('div');
      const ownedCTitle = document.createElement('div');
      ownedCTitle.className = 'shop-section-title';
      ownedCTitle.textContent = `${L.yourConsumables}  ${this.state.consumables.length}/${this.state.maxConsumables}`;
      ownedCWrap.appendChild(ownedCTitle);

      const ownedCRow = document.createElement('div');
      ownedCRow.className = 'owned-row';
      for (const c of this.state.consumables) {
        const def = CONSUMABLE_MAP[c.defId];
        if (!def) continue;
        const cEl = document.createElement('div');
        cEl.className = `consumable-card kind-${def.kind}`;
        cEl.innerHTML = `
          <img class="pixel-art consumable-sprite" src="${getSpriteDataUrl(def.spriteKey, 3)}" alt="${def.nameZh}" />
          <div class="consumable-short">${zh ? def.nameZh : def.nameEn}</div>
        `;
        this.bindTooltip(cEl, () => this.buildConsumableTooltipHtml(def, false));
        ownedCRow.appendChild(cEl);
      }
      ownedCWrap.appendChild(ownedCRow);
      ownedArea.appendChild(ownedCWrap);
    }

    wrap.appendChild(ownedArea);
    return wrap;
  }

  private renderEndScreen(isVictory: boolean): HTMLElement {
    const L = t(this.state.locale);
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';

    const box = document.createElement('div');
    box.className = 'modal-box';
    box.innerHTML = `
      <img class="pixel-art" style="width:76px;height:76px;" src="${getSpriteDataUrl(isVictory ? 'octo_royal' : 'octo_cthulhu', 5)}" alt="end" />
      <h2 class="modal-title">${isVictory ? L.victoryTitle : L.gameoverTitle}</h2>
      <div style="font-size:14px;color:#b7d3ff;text-align:center;">${isVictory ? L.victorySubtitle : L.gameoverSubtitle}</div>
      <div class="stats-grid">
        <div class="stat-tile"><div class="k">${L.statBestHand}</div><div class="v">${this.state.bestHandScore.toLocaleString()}</div></div>
        <div class="stat-tile"><div class="k">${L.statBestMult}</div><div class="v">×${this.state.bestMult}</div></div>
        <div class="stat-tile"><div class="k">${L.statHandsPlayed}</div><div class="v">${this.state.totalHandsPlayed}</div></div>
        <div class="stat-tile"><div class="k">${L.statRoundsWon}</div><div class="v">${this.state.roundsWon}</div></div>
      </div>
    `;

    const btnRow = document.createElement('div');
    btnRow.style.display = 'flex';
    btnRow.style.gap = '12px';
    btnRow.style.marginTop = '8px';

    if (isVictory) {
      const endlessBtn = document.createElement('button');
      endlessBtn.className = 'px-btn px-btn-gold';
      endlessBtn.textContent = L.endlessBtn;
      endlessBtn.onclick = () => {
        this.transitionTo(() => {
          this.state.endless = true;
          advanceAfterShop(this.state, this.usedBossEffects);
        });
      };
      btnRow.appendChild(endlessBtn);
    }

    const retryBtn = document.createElement('button');
    retryBtn.className = `px-btn ${isVictory ? '' : 'px-btn-gold'}`;
    retryBtn.textContent = L.newRunBtn;
    retryBtn.onclick = () => {
      this.usedBossEffects = [];
      clearSavedGame();
      this.transitionTo(() => {
        this.state = createNewGameState(this.state.locale, this.state.muted);
        this.state.screen = 'blind_select';
      });
    };
    btnRow.appendChild(retryBtn);

    const menuBtn = document.createElement('button');
    menuBtn.className = 'px-btn';
    menuBtn.textContent = L.backMenuBtn;
    menuBtn.onclick = () => {
      this.transitionTo(() => {
        this.state = createNewGameState(this.state.locale, this.state.muted);
      });
    };
    btnRow.appendChild(menuBtn);

    box.appendChild(btnRow);
    wrap.appendChild(box);
    return wrap;
  }

  private renderHandGuideModal(): HTMLElement {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.onclick = (e) => {
      if (e.target === backdrop) this.closeModal();
    };

    const box = document.createElement('div');
    box.className = 'modal-box wide';

    const title = document.createElement('h3');
    title.className = 'modal-title';
    title.textContent = L.handGuide;
    box.appendChild(title);

    const list = document.createElement('div');
    list.className = 'hand-guide-list';
    for (const h of HAND_TYPES) {
      const lv = this.state.handLevels[h.id] ?? 1;
      const stats = getHandBaseStats(h.id, lv);
      const row = document.createElement('div');
      row.className = 'hand-guide-row';
      row.innerHTML = `
        <span class="hg-name">${zh ? h.nameZh : h.nameEn}</span>
        <span class="hg-lv">${L.levelPrefix}${lv}</span>
        <span class="hg-score">${stats.chips} × ${stats.mult}</span>
        <span class="hg-ex">${h.example}</span>
      `;
      list.appendChild(row);
    }
    box.appendChild(list);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'px-btn px-btn-gold';
    closeBtn.style.alignSelf = 'center';
    closeBtn.textContent = L.close;
    closeBtn.onclick = () => this.closeModal();
    box.appendChild(closeBtn);

    backdrop.appendChild(box);
    return backdrop;
  }

  private renderChangelogModal(): HTMLElement {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.onclick = (e) => {
      if (e.target === backdrop) this.closeModal();
    };

    const box = document.createElement('div');
    box.className = 'modal-box wide';

    const title = document.createElement('h3');
    title.className = 'modal-title';
    title.textContent = L.changelogTitle;
    box.appendChild(title);

    const list = document.createElement('div');
    list.className = 'changelog-list';

    CHANGELOG.forEach((entry, idx) => {
      const card = document.createElement('div');
      card.className = 'changelog-card';
      const items = zh ? entry.itemsZh : entry.itemsEn;
      card.innerHTML = `
        <div class="changelog-card-head">
          <div class="changelog-ver-wrap">
            <span class="changelog-ver">${entry.version}</span>
            ${idx === 0 ? `<span class="changelog-current-tag">${L.currentVersionBadge}</span>` : ''}
          </div>
          <span class="changelog-date">${zh ? entry.dateZh : entry.dateEn}</span>
        </div>
        <ul class="changelog-items">
          ${items.map((it) => `<li>${it}</li>`).join('')}
        </ul>
      `;
      list.appendChild(card);
    });
    box.appendChild(list);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'px-btn px-btn-gold';
    closeBtn.style.alignSelf = 'center';
    closeBtn.textContent = L.close;
    closeBtn.onclick = () => this.closeModal();
    box.appendChild(closeBtn);

    backdrop.appendChild(box);
    return backdrop;
  }

  private createPlayingCardEl(card: PlayingCard, selected: boolean, debuffed: boolean): HTMLDivElement {
    const el = document.createElement('div');
    const enhClass = card.enhancement !== 'none' ? `enh-${card.enhancement}` : '';
    el.className = `playing-card suit-${card.suit} ${enhClass} ${selected ? 'selected' : ''} ${debuffed ? 'debuffed' : ''}`;

    const rankStr = getRankLabel(card.rank);
    const suitStr = getSuitSymbol(card.suit);
    const enhMark =
      card.enhancement === 'gold'
        ? '★'
        : card.enhancement === 'holo'
          ? '✦'
          : card.enhancement === 'glass'
            ? '◇'
            : '';

    el.innerHTML = `
      <div class="card-corner top"><span>${rankStr}</span><span class="mini-suit">${suitStr}</span></div>
      ${enhMark ? `<div class="card-enh-badge">${enhMark}</div>` : ''}
      <div class="card-center-suit">${suitStr}</div>
      <div class="card-corner bottom"><span>${rankStr}</span><span class="mini-suit">${suitStr}</span></div>
      ${debuffed ? `<div class="card-debuff-ribbon"><span>${t(this.state.locale).debuffed}</span></div>` : ''}
    `;
    return el;
  }

  private createOwnedJokerEl(owned: OwnedOctoJoker, idx: number, canSell: boolean): HTMLDivElement {
    const L = t(this.state.locale);
    const zh = this.state.locale === 'zh';
    const def = OCTOJOKER_MAP[owned.defId];
    const el = document.createElement('div');
    el.className = `joker-card rarity-${def.rarity} ${this.activeJokerUid === owned.uid ? 'triggered' : ''}`;
    el.dataset.jokerUid = owned.uid;
    el.draggable = !this.state.isResolving;

    const tagText = canSell ? `${L.sellPrefix}$${getSellPrice(def.cost)}` : zh ? def.shortTagZh : def.shortTagEn;

    el.innerHTML = `
      <img class="pixel-art joker-sprite" src="${getSpriteDataUrl(def.spriteKey, 4)}" alt="${def.nameZh}" />
      <div class="${canSell ? 'sell-tag' : 'joker-short-tag'}">${tagText}</div>
      ${def.scales && owned.scalingValue > 0 ? `<div class="joker-scale-badge">+${owned.scalingValue}</div>` : ''}
    `;

    if (this.activeJokerPopup && this.activeJokerPopup.uid === owned.uid) {
      const pop = document.createElement('div');
      pop.className = `card-float-pop ${this.activeJokerPopup.kind}`;
      pop.textContent = this.activeJokerPopup.text;
      el.appendChild(pop);
    }

    this.bindTooltip(el, () => this.buildJokerTooltipHtml(def, owned));

    if (canSell) {
      el.onclick = () => {
        const payout = sellOwnedJoker(this.state, owned.uid);
        if (payout > 0) {
          sound.playCoin();
          this.hideTooltip();
          this.showToast(`${L.soldToast} +$${payout}`);
          saveGameState(this.state);
          this.render();
        }
      };
    }

    el.addEventListener('dragstart', (e) => {
      this.dragJokerIdx = idx;
      el.classList.add('dragging');
      this.hideTooltip();
      e.dataTransfer?.setData('text/plain', String(idx));
    });
    el.addEventListener('dragend', () => {
      this.dragJokerIdx = null;
      el.classList.remove('dragging');
    });
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (this.dragJokerIdx !== null && this.dragJokerIdx !== idx) {
        el.classList.add('drag-over');
      }
    });
    el.addEventListener('dragleave', () => {
      el.classList.remove('drag-over');
    });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drag-over');
      if (this.dragJokerIdx !== null && this.dragJokerIdx !== idx) {
        reorderOwnedJokers(this.state, this.dragJokerIdx, idx);
        sound.playSort();
        saveGameState(this.state);
        this.render();
      }
      this.dragJokerIdx = null;
    });

    return el;
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new OctoJokerApp(appRoot);
}
