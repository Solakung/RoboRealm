import {
  CombatResult,
  GameScreen,
  MechColors,
  MissionDefinition,
  PartSlot,
  PixelQuality,
  RadioMessage,
  SaveData,
  TuneConfig,
} from '../types';
import { bt, t } from '../i18n';
import {
  computeMechStats,
  createStarterSquad,
  getPartById,
  getPartsBySlot,
  PAINT_PRESETS,
  TUNE_BUDGET,
  TUNE_MAX_PER_STAT,
} from '../data/catalog';
import { ARENA_MISSIONS, CAMPAIGN_MISSIONS, getMissionById, RIVAL_PROFILES } from '../data/missions';
import { getPortraitDataUrl } from '../engine/pixelTextures';
import { OpenWorldHudStatus, RoboRealmEngine } from '../engine/combatEngine';
import { audio } from '../engine/audio';
import { decodeLoadoutCode, encodeLoadoutCode, resetSaveData, saveGameData } from '../storage';
import { TouchControlsUI } from './touchControls';

type HangarTab = 'parts' | 'weapons' | 'tune' | 'paint';

const ACHIEVEMENTS: Array<{ id: string; tag: string; th: string; en: string }> = [
  { id: 'first_parry', tag: 'PARRY', th: 'ปัดกระสุนด้วยดาบครั้งแรก', en: 'Deflect enemy fire with blade' },
  { id: 'overclock_ace', tag: 'DODGE', th: 'หลบสโลว์โมชัน Overclock', en: 'Trigger Overclock Dodge' },
  { id: 'acs_breaker', tag: 'BREAK', th: 'ทำลายเกราะ ACS ศัตรู', en: 'Inflict ACS Stagger Break' },
  { id: 'gate_racer', tag: 'RACER', th: 'บินผ่านประตู Gate Chain x3', en: 'Hit Boost Gate Chain x3' },
  { id: 'boss_slayer', tag: 'SLAYER', th: 'โค่นบอสหรือเอซศัตรู', en: 'Defeat a Boss or Rival Ace' },
  { id: 'assault_kicker', tag: 'KICK', th: 'ใช้ Boost Kick กระแทกศัตรู', en: 'Land an AB Boost Kick' },
];

export class AppUIController {
  private root: HTMLElement;
  private engine: RoboRealmEngine;
  private touchUI: TouchControlsUI;
  private save: SaveData;

  private screen: GameScreen = 'title';
  private hangarTab: HangarTab = 'parts';
  private activePartSlot: PartSlot = 'head';
  private activeWeaponSlot: PartSlot = 'primary';
  private sortieTab: 'campaign' | 'arena' = 'campaign';
  private selectedMission: MissionDefinition | null = null;
  private lastResult: CombatResult | null = null;
  private cameFromOpenWorld = false;
  private openWorldStatus: OpenWorldHudStatus = {
    zoneName: 'AEGIS-7 BASE',
    nearBase: true,
    cratesCollected: 0,
    cratesTotal: 6,
    relaysCaptured: 0,
    relaysTotal: 4,
  };

  private showSettings = false;
  private showPause = false;
  private showWorldMap = false;
  private photoModeActive = false;
  private photoPoseUI: 'idle' | 'flight' | 'ultimate' = 'idle';
  private shareCodeMsg = '';
  private activeRadio: RadioMessage | null = null;
  private radioTimeout: number | null = null;

  constructor(root: HTMLElement, engine: RoboRealmEngine, touchUI: TouchControlsUI, save: SaveData) {
    this.root = root;
    this.engine = engine;
    this.touchUI = touchUI;
    this.save = save;
    this.ensureSquad();
    this.applySettings();
    this.render();
  }

  private ensureSquad() {
    if (!Array.isArray(this.save.squadLoadouts) || this.save.squadLoadouts.length !== 3) {
      this.save.squadLoadouts = createStarterSquad(this.save.loadout);
      this.save.activeSquadIndex = 0;
    }
    const idx = Math.max(0, Math.min(2, this.save.activeSquadIndex ?? 0));
    this.save.activeSquadIndex = idx;
    this.save.squadLoadouts[idx] = this.save.loadout;
    return this.save.squadLoadouts;
  }

  private get lang() {
    return this.save.settings.lang;
  }

  private isTouchDevice(): boolean {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  private applySettings(): void {
    const s = this.save.settings;
    this.engine.setPixelQuality(s.pixelQuality);
    audio.setVolumes(s.sfxVolume, s.bgmVolume);
    const inp = this.engine.getInputManager();
    inp.invertY = s.invertY;
    inp.sensitivity = s.sensitivity;

    const scanEl = document.getElementById('scanline-overlay');
    if (scanEl) {
      scanEl.className = s.scanlines ? 'scanlines-on' : 'scanlines-off';
    }
    this.updateTouchVisibility();
  }

  private updateTouchVisibility(): void {
    const show =
      this.screen === 'combat' &&
      !this.showPause &&
      !this.showWorldMap &&
      !this.showSettings &&
      !this.photoModeActive &&
      (this.save.settings.forceTouchControls || this.isTouchDevice());
    this.touchUI.setVisible(show);
  }

  private persist(): void {
    this.ensureSquad();
    saveGameData(this.save);
  }

  public launchOpenWorld(): void {
    audio.playUiClick(true);
    this.selectedMission = null;
    this.cameFromOpenWorld = true;
    this.showPause = false;
    this.showWorldMap = false;
    this.photoModeActive = false;
    this.activeRadio = null;
    this.screen = 'combat';
    this.engine.setSquadLoadouts(this.ensureSquad(), this.save.activeSquadIndex ?? 0);
    this.engine.startOpenWorld(this.save.loadout, this.save.openWorld);
    this.render();
  }

  public handleOpenWorldDock(): void {
    audio.playUiClick(true);
    this.cameFromOpenWorld = true;
    this.showPause = false;
    this.showWorldMap = false;
    this.photoModeActive = false;
    this.activeRadio = null;
    this.screen = 'hangar';
    this.engine.enterHangarMode(this.save.loadout);
    this.render();
  }

  public handlePhotoModeChange(active: boolean): void {
    this.photoModeActive = active;
    if (active) this.photoPoseUI = 'idle';
    this.updateTouchVisibility();
    if (this.screen === 'combat') {
      this.renderCombatHudOverlay();
    }
  }

  public handleSquadChange(idx: number): void {
    const squad = this.ensureSquad();
    if (idx < 0 || idx >= squad.length) return;
    this.save.activeSquadIndex = idx;
    this.save.loadout = squad[idx];
    this.persist();
    if (this.screen === 'combat' && !this.showWorldMap && !this.photoModeActive) {
      this.renderCombatHudOverlay();
    }
  }

  public handleAchievementUnlock(id: string): void {
    if (!Array.isArray(this.save.achievements)) this.save.achievements = [];
    if (this.save.achievements.includes(id)) return;
    this.save.achievements.push(id);
    this.save.credits += 500;
    this.persist();
    const meta = ACHIEVEMENTS.find((a) => a.id === id);
    if (meta) {
      this.showRadio({
        speaker: 'MEDAL // +500 CR',
        portrait: 'iris',
        text: {
          th: `ปลดล็อกเหรียญเกียรติยศ [${meta.tag}] — ${meta.th}! รับโบนัส +500 CR`,
          en: `Achievement unlocked [${meta.tag}] — ${meta.en}! +500 CR awarded.`,
        },
        duration: 4.5,
      });
    }
  }

  public handleOpenWorldReward(payload: { credits: number; crateId?: string; relayId?: string; bossId?: string }): void {
    this.save.credits += payload.credits;
    if (payload.crateId && !this.save.openWorld.collectedCrates.includes(payload.crateId)) {
      this.save.openWorld.collectedCrates.push(payload.crateId);
    }
    if (payload.relayId && !this.save.openWorld.capturedRelays.includes(payload.relayId)) {
      this.save.openWorld.capturedRelays.push(payload.relayId);
    }
    if (payload.bossId && !this.save.openWorld.defeatedBosses.includes(payload.bossId)) {
      this.save.openWorld.defeatedBosses.push(payload.bossId);
    }
    this.persist();
    if (this.screen === 'combat' && !this.showWorldMap && !this.photoModeActive) this.renderCombatHudOverlay();
  }

  public handleOpenWorldStatus(status: OpenWorldHudStatus): void {
    this.openWorldStatus = status;
    if (this.screen === 'combat' && !this.showPause && !this.showSettings && !this.showWorldMap && !this.photoModeActive) {
      this.renderCombatHudOverlay();
    }
  }

  public showRadio(msg: RadioMessage): void {
    this.activeRadio = msg;
    audio.playRadioBlip();
    if (this.radioTimeout !== null) window.clearTimeout(this.radioTimeout);
    this.radioTimeout = window.setTimeout(() => {
      this.activeRadio = null;
      if (this.screen === 'combat' && !this.showWorldMap && !this.photoModeActive) this.renderCombatHudOverlay();
    }, (msg.duration ?? 4.8) * 1000);
    if (this.screen === 'combat' && !this.showWorldMap && !this.photoModeActive) this.renderCombatHudOverlay();
  }

  public togglePause(): void {
    if (this.screen !== 'combat') return;
    if (this.photoModeActive) {
      this.engine.togglePhotoMode();
      return;
    }
    if (this.showWorldMap) {
      this.showWorldMap = false;
      this.engine.setPaused(false);
      this.updateTouchVisibility();
      this.render();
      return;
    }
    this.showPause = !this.showPause;
    this.engine.setPaused(this.showPause);
    this.updateTouchVisibility();
    this.render();
  }

  public toggleWorldMap(): void {
    if (this.screen !== 'combat' || !this.engine.isOpenWorldMode()) return;
    audio.playUiClick(false);
    this.showPause = false;
    this.showWorldMap = !this.showWorldMap;
    this.engine.setPaused(this.showWorldMap);
    if (this.showWorldMap && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    this.updateTouchVisibility();
    this.render();
  }

  public handleCombatEnd(result: CombatResult): void {
    const mission = getMissionById(result.missionId);
    this.save.credits += result.creditsEarned;

    if (result.victory && mission) {
      const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
      const prev = this.save.missionRanks[mission.id];
      if (result.rank !== 'F' && (!prev || rankOrder[result.rank] > rankOrder[prev])) {
        this.save.missionRanks[mission.id] = result.rank;
      }
      if (mission.mode === 'arena' && !this.save.arenaClears.includes(mission.id)) {
        this.save.arenaClears.push(mission.id);
      }
      if (mission.unlockPartId && !this.save.unlockedParts.includes(mission.unlockPartId)) {
        this.save.unlockedParts.push(mission.unlockPartId);
        result.unlockedPartName = getPartById(mission.unlockPartId).name;
      }
    }

    this.persist();
    this.lastResult = result;
    this.activeRadio = null;
    this.showPause = false;
    this.showWorldMap = false;
    this.screen = 'debrief';
    this.engine.enterHangarMode(this.save.loadout);
    this.updateTouchVisibility();
    this.render();
  }

  private render(): void {
    this.updateTouchVisibility();
    if (this.screen === 'title') {
      this.renderTitle();
    } else if (this.screen === 'hangar') {
      this.renderHangar();
    } else if (this.screen === 'sortie') {
      this.renderSortie();
    } else if (this.screen === 'briefing') {
      this.renderBriefing();
    } else if (this.screen === 'combat') {
      this.renderCombatHudOverlay();
    } else if (this.screen === 'debrief') {
      this.renderDebrief();
    }

    if (this.showSettings) {
      this.appendSettingsModal();
    } else if (this.showWorldMap && this.screen === 'combat') {
      this.appendWorldMapModal();
    } else if (this.showPause && this.screen === 'combat') {
      this.appendPauseModal();
    }
  }

  private renderTitle(): void {
    const l = this.lang;
    this.root.innerHTML = `
      <div class="title-screen">
        <div class="title-top-bar">
          <span class="px-badge cyan">PIXEL 3D // SEMI-OPEN WORLD &amp; MISSIONS</span>
          <div style="display:flex;gap:6px;">
            <button id="btn-lang" class="px-btn small">${l === 'th' ? 'TH / EN' : 'EN / TH'}</button>
            <button id="btn-settings" class="px-btn small">${t('settings', l)}</button>
          </div>
        </div>

        <div class="px-panel title-hero">
          <div class="px-badge" style="margin-bottom:8px;">UNIT-09 // VALKYRIE-FRAME</div>
          <h1>${t('gameTitle', l)}</h1>
          <div class="title-sub">${t('gameSubtitle', l)}</div>
          <div class="title-actions">
            <button id="btn-openworld" class="px-btn primary span-2">★ ${t('openWorld', l)}</button>
            <button id="btn-campaign" class="px-btn cyan">${t('campaign', l)}</button>
            <button id="btn-arena" class="px-btn">${t('arena', l)}</button>
            <button id="btn-hangar" class="px-btn span-2">${t('hangar', l)}</button>
          </div>
          <div style="font-size:11px;color:var(--text-muted);">
            ${this.isTouchDevice() ? t('mobileHelp', l) : t('controlsHelp', l)}
          </div>
        </div>

        <div class="title-footer">
          CALLSIGN: KESTREL &nbsp;|&nbsp; ${t('credits', l)}: <strong style="color:var(--gold)">${this.save.credits}</strong> &nbsp;|&nbsp;
          SFX: Cozy Robots SFX by Spaceyyy
        </div>
      </div>
    `;

    this.root.querySelector('#btn-openworld')?.addEventListener('click', () => {
      this.launchOpenWorld();
    });
    this.root.querySelector('#btn-campaign')?.addEventListener('click', () => {
      audio.playUiClick(true);
      this.cameFromOpenWorld = false;
      this.sortieTab = 'campaign';
      this.screen = 'sortie';
      this.render();
    });
    this.root.querySelector('#btn-arena')?.addEventListener('click', () => {
      audio.playUiClick(true);
      this.cameFromOpenWorld = false;
      this.sortieTab = 'arena';
      this.screen = 'sortie';
      this.render();
    });
    this.root.querySelector('#btn-hangar')?.addEventListener('click', () => {
      audio.playUiClick(true);
      this.cameFromOpenWorld = false;
      this.screen = 'hangar';
      this.engine.enterHangarMode(this.save.loadout);
      this.render();
    });
    this.root.querySelector('#btn-settings')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.showSettings = true;
      this.render();
    });
    this.root.querySelector('#btn-lang')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.save.settings.lang = l === 'th' ? 'en' : 'th';
      this.persist();
      this.render();
    });
  }

  private renderHangar(): void {
    const l = this.lang;
    const stats = computeMechStats(this.save.loadout);
    const tuneLeft = stats.tuneBudget - stats.tuneUsed;
    const vexUrl = getPortraitDataUrl('vex');

    let tabBody = '';

    if (this.hangarTab === 'parts' || this.hangarTab === 'weapons') {
      const slots: PartSlot[] =
        this.hangarTab === 'parts' ? ['head', 'core', 'arms', 'legs', 'wings'] : ['primary', 'missile', 'melee'];
      const curSlot = this.hangarTab === 'parts' ? this.activePartSlot : this.activeWeaponSlot;
      const parts = getPartsBySlot(curSlot);
      const equippedId = this.save.loadout[curSlot];

      const slotBtns = slots
        .map(
          (s) =>
            `<button class="px-btn small ${s === curSlot ? 'active' : ''}" data-slot="${s}">${t(s, l)}</button>`
        )
        .join('');

      const cards = parts
        .map((p) => {
          const unlocked = this.save.unlockedParts.includes(p.id);
          const isEq = equippedId === p.id;
          const bonusTags = Object.entries(p.bonus)
            .map(([k, v]) => `+${v} ${k.toUpperCase()}`)
            .join(' ');
          const wpnInfo = p.weaponStats
            ? `DMG ${p.weaponStats.damage}${p.weaponStats.maxLocks ? ` | LOCK x${p.weaponStats.maxLocks}` : ''}`
            : '';

          return `
            <div class="part-card ${isEq ? 'selected' : ''}">
              <div class="part-card-head">
                <div>
                  <span class="px-badge" style="margin-right:6px;">${p.code}</span>
                  <span class="part-name">${p.name}</span>
                </div>
                ${
                  isEq
                    ? `<span class="px-badge cyan">${t('equipped', l)}</span>`
                    : unlocked
                      ? `<button class="px-btn small cyan" data-equip="${p.id}">${t('equip', l)}</button>`
                      : `<button class="px-btn small primary" data-buy="${p.id}" ${this.save.credits < p.cost ? 'disabled' : ''}>${t('buy', l)} ${p.cost}</button>`
                }
              </div>
              <div class="part-desc">${bt(p.desc, l)}</div>
              ${bonusTags || wpnInfo ? `<div style="font-size:11px;color:var(--amber);">${bonusTags} ${wpnInfo}</div>` : ''}
            </div>
          `;
        })
        .join('');

      tabBody = `
        <div class="slot-row">${slotBtns}</div>
        <div class="panel-scroll">${cards}</div>
      `;
    } else if (this.hangarTab === 'tune') {
      const tuneKeys: Array<{ key: keyof TuneConfig; label: string; color: string }> = [
        { key: 'durability', label: t('statAp', l), color: 'cyan' },
        { key: 'mobility', label: t('statMobility', l), color: '' },
        { key: 'thruster', label: t('statThruster', l), color: '' },
        { key: 'firepower', label: t('statFirepower', l), color: '' },
        { key: 'fcs', label: t('statFcs', l), color: 'cyan' },
      ];

      const rows = tuneKeys
        .map((tk) => {
          const val = this.save.loadout.tune[tk.key];
          const pct = Math.round((val / TUNE_MAX_PER_STAT) * 100);
          return `
            <div class="tune-row">
              <div class="tune-row-top">
                <span>${tk.label}</span>
                <span style="color:var(--amber)">${val} / ${TUNE_MAX_PER_STAT}</span>
              </div>
              <div class="tune-controls">
                <button class="px-btn small" data-tune-dec="${tk.key}">-</button>
                <div class="px-meter"><div class="px-meter-fill ${tk.color}" style="width:${pct}%"></div></div>
                <button class="px-btn small" data-tune-inc="${tk.key}">+</button>
              </div>
            </div>
          `;
        })
        .join('');

      tabBody = `
        <div class="panel-scroll">
          <div class="tune-box">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="color:var(--cyan);">${t('tuneBudget', l)}</strong>
              <span class="px-badge" style="font-size:14px;">${tuneLeft} / ${TUNE_BUDGET}</span>
            </div>
            <div style="font-size:11px;color:var(--text-muted);">${t('tuneHint', l)}</div>
            ${rows}
            <div style="display:flex;gap:8px;margin-top:4px;">
              <button id="btn-tune-bal" class="px-btn small cyan" style="flex:1;">${t('balancedTune', l)}</button>
              <button id="btn-tune-rst" class="px-btn small" style="flex:1;">${t('resetTune', l)}</button>
            </div>
          </div>
        </div>
      `;
    } else if (this.hangarTab === 'paint') {
      const col = this.save.loadout.colors;
      const unlockedAch = this.save.achievements ?? [];
      const goldHighlight = unlockedAch.length >= 3;
      const presets = PAINT_PRESETS.map(
        (pr, idx) => {
          const isGold = pr.name === 'GOLD CHROME' && goldHighlight;
          return `
          <button class="px-btn small" data-preset="${idx}" style="justify-content:flex-start;${isGold ? 'border-color:var(--gold);box-shadow:inset 0 0 0 1px var(--gold),3px 3px 0 rgba(0,0,0,0.7);color:var(--gold);' : ''}">
            <span style="display:inline-block;width:12px;height:12px;background:${pr.colors.primary};border:1px solid #fff;"></span>
            <span style="display:inline-block;width:12px;height:12px;background:${pr.colors.secondary};border:1px solid #fff;"></span>
            <span>${isGold ? '★ ' : ''}${pr.name}</span>
          </button>
        `;
        }
      ).join('');

      const achBadges = ACHIEVEMENTS.map((a) => {
        const done = unlockedAch.includes(a.id);
        return `
          <div style="padding:4px 6px;border:1px solid ${done ? 'var(--gold)' : 'var(--border-dim)'};background:${done ? '#261f0a' : '#0b111a'};font-size:10px;color:${done ? 'var(--gold)' : '#5f7388'};" title="${l === 'th' ? a.th : a.en}">
            ${done ? '★' : '□'} ${a.tag}
          </div>
        `;
      }).join('');

      tabBody = `
        <div class="panel-scroll">
          <div class="color-row"><span>${t('colorPrimary', l)}</span><input type="color" class="color-input" data-color="primary" value="${col.primary}" /></div>
          <div class="color-row"><span>${t('colorSecondary', l)}</span><input type="color" class="color-input" data-color="secondary" value="${col.secondary}" /></div>
          <div class="color-row"><span>${t('colorFrame', l)}</span><input type="color" class="color-input" data-color="frame" value="${col.frame}" /></div>
          <div class="color-row"><span>${t('colorEnergy', l)}</span><input type="color" class="color-input" data-color="energy" value="${col.energy}" /></div>
          <div style="margin-top:6px;font-size:11px;color:var(--amber);font-weight:700;">${t('presets', l)}</div>
          <div class="preset-grid">${presets}</div>

          <div style="margin-top:10px;padding:8px;background:#0d1522;border:2px solid var(--border-dim);display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:11px;color:var(--cyan);font-weight:700;">${t('shareCode', l)}</div>
            <div style="display:flex;gap:6px;">
              <button id="btn-copy-code" class="px-btn small cyan" style="flex:1;">${t('copyCode', l)}</button>
              <button id="btn-import-code" class="px-btn small" style="flex:1;">${t('importCode', l)}</button>
            </div>
            ${this.shareCodeMsg ? `<div style="font-size:10px;color:var(--gold);">${this.shareCodeMsg}</div>` : ''}
          </div>

          <div style="margin-top:10px;padding:8px;background:#0d1522;border:2px solid var(--border-dim);display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;">
              <strong style="color:var(--gold);">${t('achievementsTitle', l)}</strong>
              <span class="px-badge ${goldHighlight ? 'rank-s' : ''}">${unlockedAch.length}/${ACHIEVEMENTS.length}</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;">${achBadges}</div>
            <div style="font-size:10px;color:var(--text-muted);">${t('goldChromeHint', l)}</div>
          </div>
        </div>
      `;
    }

    const squad = this.ensureSquad();
    const activeSq = this.save.activeSquadIndex ?? 0;
    const squadBarHtml = `
      <div style="display:flex;align-items:center;gap:6px;padding:6px 8px;background:#0b121c;border-bottom:2px solid var(--border-dim);">
        <span style="font-size:10px;color:var(--amber);font-weight:700;letter-spacing:0.08em;">${t('squadLabel', l)}</span>
        ${squad
          .map(
            (sq, idx) =>
              `<button class="px-btn small ${idx === activeSq ? 'active' : ''}" data-squad-slot="${idx}" style="flex:1;padding:4px 6px;">
                <span style="display:inline-block;width:8px;height:8px;background:${sq.colors.primary};border:1px solid ${sq.colors.energy};"></span>
                U${idx + 1}
              </button>`
          )
          .join('')}
      </div>
    `;

    this.root.innerHTML = `
      <div class="hangar-layout">
        <div class="top-nav">
          <div style="display:flex;align-items:center;gap:10px;">
            <button id="btn-back" class="px-btn small">${t('back', l)}</button>
            <span class="top-nav-title">${t('hangar', l)} // VALKYRIE-FRAME</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="credits-pill">${t('credits', l)}: ${this.save.credits}</span>
            <button id="btn-go-openworld" class="px-btn small primary">${t('returnOpenWorld', l)}</button>
            <button id="btn-go-sortie" class="px-btn small cyan">${t('startSortie', l)}</button>
          </div>
        </div>

        <div id="hangar-drag-area" class="hangar-stage-zone">
          <div class="hangar-hint">${t('dragRotate', l)}</div>
          <div class="px-panel vex-banner">
            <img src="${vexUrl}" class="px-portrait small" alt="Chief Vex" />
            <div>${t('vexGreeting', l)}</div>
          </div>
        </div>

        <div class="px-panel hangar-panel">
          ${squadBarHtml}
          <div class="tab-row">
            <button class="px-btn small ${this.hangarTab === 'parts' ? 'active' : ''}" data-htab="parts">${t('partsTab', l)}</button>
            <button class="px-btn small ${this.hangarTab === 'weapons' ? 'active' : ''}" data-htab="weapons">${t('weaponsTab', l)}</button>
            <button class="px-btn small ${this.hangarTab === 'tune' ? 'active' : ''}" data-htab="tune">${t('tuneTab', l)}</button>
            <button class="px-btn small ${this.hangarTab === 'paint' ? 'active' : ''}" data-htab="paint">${t('paintTab', l)}</button>
          </div>
          ${tabBody}
          <div class="stats-summary">
            <div class="stat-line"><span>AP</span><span class="stat-val">${stats.maxAp}</span></div>
            <div class="stat-line"><span>MAX SPEED</span><span class="stat-val">${Math.round(stats.boostSpeed * 6)}</span></div>
            <div class="stat-line"><span>EN / REGEN</span><span class="stat-val">${stats.maxEn} / ${Math.round(stats.enRegen)}</span></div>
            <div class="stat-line"><span>MAX LOCKS</span><span class="stat-val">x${stats.maxLocks}</span></div>
            <div class="stat-line"><span>GUN PWR</span><span class="stat-val">${Math.round(stats.primaryDamageMult * 100)}%</span></div>
            <div class="stat-line"><span>BLADE PWR</span><span class="stat-val">${Math.round(stats.meleeDamageMult * 100)}%</span></div>
          </div>
        </div>
      </div>
    `;

    // Bind navigation
    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.screen = 'title';
      this.engine.enterTitleMode(this.save.loadout);
      this.render();
    });
    this.root.querySelector('#btn-go-openworld')?.addEventListener('click', () => {
      this.launchOpenWorld();
    });
    this.root.querySelector('#btn-go-sortie')?.addEventListener('click', () => {
      audio.playUiClick(true);
      this.cameFromOpenWorld = false;
      this.screen = 'sortie';
      this.render();
    });

    // Squad Slot Switcher (U1 / U2 / U3)
    this.root.querySelectorAll('[data-squad-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number((el as HTMLElement).dataset.squadSlot);
        const sqList = this.ensureSquad();
        if (idx < 0 || idx >= sqList.length) return;
        this.save.activeSquadIndex = idx;
        this.save.loadout = sqList[idx];
        this.shareCodeMsg = '';
        audio.playUiClick(true);
        this.persist();
        this.engine.setSquadLoadouts(sqList, idx);
        this.engine.updateHangarMech(this.save.loadout);
        this.renderHangar();
      });
    });

    // Interactive 3D pixel mech drag rotation
    const dragArea = this.root.querySelector('#hangar-drag-area') as HTMLElement;
    let dragging = false;
    let lastX = 0;
    dragArea.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging || this.screen !== 'hangar') return;
      this.engine.rotatePreview(e.clientX - lastX);
      lastX = e.clientX;
    });
    window.addEventListener('pointerup', () => {
      dragging = false;
    });

    // Tabs & Slots
    this.root.querySelectorAll('[data-htab]').forEach((el) => {
      el.addEventListener('click', () => {
        audio.playUiClick(false);
        this.hangarTab = (el as HTMLElement).dataset.htab as HangarTab;
        this.shareCodeMsg = '';
        this.renderHangar();
      });
    });

    this.root.querySelectorAll('[data-slot]').forEach((el) => {
      el.addEventListener('click', () => {
        audio.playUiClick(false);
        const slot = (el as HTMLElement).dataset.slot as PartSlot;
        if (this.hangarTab === 'parts') this.activePartSlot = slot;
        else this.activeWeaponSlot = slot;
        this.renderHangar();
      });
    });

    // Buy & Equip Parts
    this.root.querySelectorAll('[data-equip]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.equip!;
        const part = getPartById(id);
        this.save.loadout[part.slot] = id;
        audio.playEquipPart();
        this.persist();
        this.engine.updateHangarMech(this.save.loadout);
        this.renderHangar();
      });
    });

    this.root.querySelectorAll('[data-buy]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.buy!;
        const part = getPartById(id);
        if (this.save.credits >= part.cost) {
          this.save.credits -= part.cost;
          this.save.unlockedParts.push(id);
          this.save.loadout[part.slot] = id;
          audio.playEquipPart();
          this.persist();
          this.engine.updateHangarMech(this.save.loadout);
          this.renderHangar();
        }
      });
    });

    // Tune Allocation Buttons
    const adjustTune = (key: keyof TuneConfig, delta: number) => {
      const tCfg = this.save.loadout.tune;
      const used = tCfg.durability + tCfg.mobility + tCfg.thruster + tCfg.firepower + tCfg.fcs;
      const next = Math.max(0, Math.min(TUNE_MAX_PER_STAT, tCfg[key] + delta));
      const actualDelta = next - tCfg[key];
      if (actualDelta > 0 && used + actualDelta > TUNE_BUDGET) return;
      tCfg[key] = next;
      audio.playUiClick(false);
      this.persist();
      this.renderHangar();
    };

    this.root.querySelectorAll('[data-tune-inc]').forEach((el) => {
      el.addEventListener('click', () => adjustTune((el as HTMLElement).dataset.tuneInc as keyof TuneConfig, 4));
    });
    this.root.querySelectorAll('[data-tune-dec]').forEach((el) => {
      el.addEventListener('click', () => adjustTune((el as HTMLElement).dataset.tuneDec as keyof TuneConfig, -4));
    });
    this.root.querySelector('#btn-tune-bal')?.addEventListener('click', () => {
      this.save.loadout.tune = { durability: 20, mobility: 20, thruster: 20, firepower: 20, fcs: 20 };
      audio.playUiClick(true);
      this.persist();
      this.renderHangar();
    });
    this.root.querySelector('#btn-tune-rst')?.addEventListener('click', () => {
      this.save.loadout.tune = { durability: 0, mobility: 0, thruster: 0, firepower: 0, fcs: 0 };
      audio.playUiClick(false);
      this.persist();
      this.renderHangar();
    });

    // Paint inputs, Presets & Share Codes
    this.root.querySelectorAll('[data-color]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = (el as HTMLInputElement).dataset.color as keyof MechColors;
        this.save.loadout.colors[key] = (el as HTMLInputElement).value;
        this.persist();
        this.engine.updateHangarMech(this.save.loadout);
      });
    });
    this.root.querySelectorAll('[data-preset]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number((el as HTMLElement).dataset.preset);
        this.save.loadout.colors = { ...PAINT_PRESETS[idx].colors };
        audio.playUiClick(true);
        this.persist();
        this.engine.updateHangarMech(this.save.loadout);
        this.renderHangar();
      });
    });
    this.root.querySelector('#btn-copy-code')?.addEventListener('click', () => {
      const code = encodeLoadoutCode(this.save.loadout);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(code)
          .then(() => {
            this.shareCodeMsg = `${t('codeCopied', l)} (${code.slice(0, 14)}...)`;
            audio.playUiClick(true);
            this.renderHangar();
          })
          .catch(() => {
            window.prompt(t('shareCode', l), code);
          });
      } else {
        window.prompt(t('shareCode', l), code);
      }
    });
    this.root.querySelector('#btn-import-code')?.addEventListener('click', () => {
      const raw = window.prompt(t('importCode', l) + ' (RR1-...)');
      if (!raw) return;
      const decoded = decodeLoadoutCode(raw);
      if (!decoded) {
        this.shareCodeMsg = t('codeInvalid', l);
        audio.playDamageAlert();
        this.renderHangar();
        return;
      }
      this.save.loadout = decoded;
      const sqList = this.ensureSquad();
      sqList[this.save.activeSquadIndex ?? 0] = decoded;
      this.shareCodeMsg = 'BUILD IMPORTED!';
      audio.playEquipPart();
      this.persist();
      this.engine.setSquadLoadouts(sqList, this.save.activeSquadIndex ?? 0);
      this.engine.updateHangarMech(this.save.loadout);
      this.renderHangar();
    });
  }

  private renderSortie(): void {
    const l = this.lang;
    const list = this.sortieTab === 'campaign' ? CAMPAIGN_MISSIONS : ARENA_MISSIONS;
    const irisUrl = getPortraitDataUrl('iris');

    const cards = list
      .map((m) => {
        const rank = this.save.missionRanks[m.id];
        const rivalId = m.waves[0]?.spawns[0]?.rivalId;
        const rivalPortrait = rivalId && RIVAL_PROFILES[rivalId] ? getPortraitDataUrl(RIVAL_PROFILES[rivalId].portrait) : null;
        return `
          <div class="mission-card" data-mission="${m.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="px-badge ${m.mode === 'arena' ? 'cyan' : ''}">${m.code}</span>
              ${rank ? `<span class="px-badge rank-s">RANK ${rank}</span>` : `<span style="font-size:11px;color:var(--gold);">${m.reward} ${t('credits', l)}</span>`}
            </div>
            <div style="display:flex;gap:10px;align-items:center;">
              ${rivalPortrait ? `<img src="${rivalPortrait}" class="px-portrait small" alt="${m.code}" />` : ''}
              <div>
                <div style="font-weight:700;font-size:14px;color:#fff;">${bt(m.title, l)}</div>
                <div style="font-size:11px;color:var(--cyan);">${bt(m.subtitle, l)}</div>
              </div>
            </div>
            <div style="font-size:11px;color:var(--text-muted);">${bt(m.objectiveLabel, l)}</div>
          </div>
        `;
      })
      .join('');

    this.root.innerHTML = `
      <div class="center-screen">
        <div class="top-nav">
          <div style="display:flex;align-items:center;gap:10px;">
            <button id="btn-back" class="px-btn small">${t('back', l)}</button>
            <span class="top-nav-title">${t('startSortie', l)} // OPERATION CLOUDLINE</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="credits-pill">${t('credits', l)}: ${this.save.credits}</span>
            <button id="btn-hangar" class="px-btn small cyan">${t('hangar', l)}</button>
          </div>
        </div>

        <div class="sortie-body">
          <div class="px-panel" style="padding:10px;display:flex;align-items:center;gap:12px;">
            <img src="${irisUrl}" class="px-portrait small" alt="Operator Iris" />
            <div style="flex:1;font-size:12px;">${t('irisSortie', l)}</div>
            <div style="display:flex;gap:6px;">
              <button id="tab-campaign" class="px-btn small ${this.sortieTab === 'campaign' ? 'active' : ''}">${t('campaign', l)}</button>
              <button id="tab-arena" class="px-btn small ${this.sortieTab === 'arena' ? 'active' : ''}">${t('arena', l)}</button>
            </div>
          </div>
          <div class="mission-grid">${cards}</div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.screen = 'title';
      this.engine.enterTitleMode(this.save.loadout);
      this.render();
    });
    this.root.querySelector('#btn-hangar')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.screen = 'hangar';
      this.engine.enterHangarMode(this.save.loadout);
      this.render();
    });
    this.root.querySelector('#tab-campaign')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.sortieTab = 'campaign';
      this.renderSortie();
    });
    this.root.querySelector('#tab-arena')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.sortieTab = 'arena';
      this.renderSortie();
    });

    this.root.querySelectorAll('[data-mission]').forEach((el) => {
      el.addEventListener('click', () => {
        const m = getMissionById((el as HTMLElement).dataset.mission!);
        if (!m) return;
        audio.playUiClick(true);
        this.selectedMission = m;
        this.screen = 'briefing';
        this.render();
      });
    });
  }

  private renderBriefing(): void {
    const m = this.selectedMission;
    if (!m) return;
    const l = this.lang;
    const irisUrl = getPortraitDataUrl('iris');

    this.root.innerHTML = `
      <div class="center-screen">
        <div class="px-panel briefing-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="px-badge">${m.code} // ${t('briefingTitle', l)}</span>
            <span class="credits-pill">${t('reward', l)}: ${m.reward} ${t('credits', l)}</span>
          </div>
          <h2 style="font-size:20px;color:#fff;">${bt(m.title, l)}</h2>
          <div style="display:flex;gap:12px;align-items:flex-start;padding:10px;background:#101824;border:2px solid var(--border-dim);">
            <img src="${irisUrl}" class="px-portrait" alt="Iris" />
            <div style="font-size:13px;color:var(--text-main);">${bt(m.briefing, l)}</div>
          </div>
          <div style="padding:8px 10px;background:#13212e;border:2px solid var(--cyan);font-size:12px;">
            <strong style="color:var(--cyan);">${t('objective', l)}:</strong> ${bt(m.objectiveLabel, l)}
          </div>
          <div style="font-size:11px;color:var(--text-muted);">
            ${this.isTouchDevice() ? t('mobileHelp', l) : t('controlsHelp', l)}
          </div>
          <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:4px;">
            <button id="btn-back" class="px-btn">${t('back', l)}</button>
            <button id="btn-launch" class="px-btn primary">${t('launch', l)}</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-back')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.screen = 'sortie';
      this.render();
    });
    this.root.querySelector('#btn-launch')?.addEventListener('click', () => {
      audio.playUiClick(true);
      this.screen = 'combat';
      this.showPause = false;
      this.photoModeActive = false;
      this.activeRadio = null;
      this.engine.setSquadLoadouts(this.ensureSquad(), this.save.activeSquadIndex ?? 0);
      this.engine.startMission(m, this.save.loadout);
      this.render();
    });
  }

  private renderCombatHudOverlay(): void {
    const l = this.lang;
    if (this.photoModeActive) {
      this.root.innerHTML = `
        <div id="photo-drag-layer" style="position:fixed;inset:0;pointer-events:auto;cursor:grab;z-index:12;"></div>
        <div style="position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:20;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:auto;">
          <div style="font-size:10px;color:var(--cyan);background:rgba(9,14,22,0.82);padding:2px 8px;border:1px solid var(--cyan);">${t('photoHint', l)}</div>
          <div class="px-panel" style="padding:6px 8px;display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
            <button id="photo-pose-idle" class="px-btn small ${this.photoPoseUI === 'idle' ? 'active' : ''}">${t('poseIdle', l)}</button>
            <button id="photo-pose-flight" class="px-btn small ${this.photoPoseUI === 'flight' ? 'active' : ''}">${t('poseFlight', l)}</button>
            <button id="photo-pose-ult" class="px-btn small ${this.photoPoseUI === 'ultimate' ? 'active' : ''}">${t('poseUlt', l)}</button>
            <button id="photo-save" class="px-btn small primary">${t('savePng', l)}</button>
            <button id="photo-exit" class="px-btn small danger">${t('exitPhoto', l)}</button>
          </div>
        </div>
      `;

      const dragLayer = this.root.querySelector('#photo-drag-layer') as HTMLElement | null;
      if (dragLayer) {
        let dragging = false;
        let lx = 0;
        let ly = 0;
        dragLayer.addEventListener('pointerdown', (e) => {
          dragging = true;
          lx = e.clientX;
          ly = e.clientY;
          dragLayer.style.cursor = 'grabbing';
          dragLayer.setPointerCapture?.(e.pointerId);
        });
        dragLayer.addEventListener('pointermove', (e) => {
          if (!dragging) return;
          this.engine.orbitPhotoCamera(e.clientX - lx, e.clientY - ly);
          lx = e.clientX;
          ly = e.clientY;
        });
        const stopDrag = () => {
          dragging = false;
          dragLayer.style.cursor = 'grab';
        };
        dragLayer.addEventListener('pointerup', stopDrag);
        dragLayer.addEventListener('pointercancel', stopDrag);
      }

      const setPose = (pose: 'idle' | 'flight' | 'ultimate') => {
        this.photoPoseUI = pose;
        this.engine.setPhotoPose(pose);
        this.renderCombatHudOverlay();
      };
      this.root.querySelector('#photo-pose-idle')?.addEventListener('click', () => setPose('idle'));
      this.root.querySelector('#photo-pose-flight')?.addEventListener('click', () => setPose('flight'));
      this.root.querySelector('#photo-pose-ult')?.addEventListener('click', () => setPose('ultimate'));
      this.root.querySelector('#photo-save')?.addEventListener('click', () => {
        const url = this.engine.capturePhotoDataUrl();
        const a = document.createElement('a');
        a.href = url;
        a.download = `roborealm-photo-${Date.now()}.png`;
        a.click();
        audio.playPickup();
      });
      this.root.querySelector('#photo-exit')?.addEventListener('click', () => {
        this.engine.togglePhotoMode();
      });
      return;
    }

    const m = this.selectedMission;
    const isOW = this.engine.isOpenWorldMode();
    const camLabel = this.engine.getCameraMode() === 'cockpit' ? 'COCKPIT' : 'TPS';
    const ow = this.openWorldStatus;

    const radioHtml = this.activeRadio
      ? `
        <div class="radio-box">
          <img src="${getPortraitDataUrl(this.activeRadio.portrait)}" class="px-portrait small" alt="${this.activeRadio.speaker}" />
          <div>
            <div class="radio-speaker">◉ ${this.activeRadio.speaker}</div>
            <div class="radio-text">${bt(this.activeRadio.text, l)}</div>
          </div>
        </div>
      `
      : '';

    const objHtml = isOW
      ? `
        <div class="combat-obj-box">
          <strong style="color:var(--cyan);">OPEN SECTOR</strong> // ${ow.zoneName}<br />
          <span style="color:var(--gold);">CRATES ${ow.cratesCollected}/${ow.cratesTotal}</span> &nbsp;|&nbsp;
          <span style="color:var(--cyan);">RELAYS ${ow.relaysCaptured}/${ow.relaysTotal}</span> &nbsp;|&nbsp;
          <span style="color:#fff;">${this.save.credits} CR</span>
          ${ow.nearBase ? `<div style="color:var(--cyan);margin-top:2px;">✚ ${t('repairingAtBase', l)}</div>` : ''}
        </div>
      `
      : `
        <div class="combat-obj-box">
          <strong>${m?.code ?? ''}</strong> // ${m ? bt(m.objectiveLabel, l) : ''}
        </div>
      `;

    this.root.innerHTML = `
      <div class="combat-top-bar">
        ${objHtml}
        <div class="combat-quick-btns">
          ${isOW ? `<button id="btn-map" class="px-btn small" style="border-color:var(--gold);color:var(--gold);">MAP [M]</button>` : ''}
          ${isOW && ow.nearBase ? `<button id="btn-dock" class="px-btn small primary">${t('dockHangar', l)}</button>` : ''}
          <button id="btn-photo" class="px-btn small">${t('photoModeBtn', l)}</button>
          <button id="btn-cam" class="px-btn small cyan">${camLabel} [V]</button>
          <button id="btn-pause" class="px-btn small">PAUSE [ESC]</button>
        </div>
      </div>
      ${radioHtml}
      ${!this.isTouchDevice() && !this.save.settings.forceTouchControls && this.engine.getCameraMode() !== 'cockpit' ? `<div class="pointer-banner">${t('pointerHint', l)}</div>` : ''}
    `;

    this.root.querySelector('#btn-map')?.addEventListener('click', () => {
      this.toggleWorldMap();
    });
    this.root.querySelector('#btn-dock')?.addEventListener('click', () => {
      this.handleOpenWorldDock();
    });
    this.root.querySelector('#btn-photo')?.addEventListener('click', () => {
      this.engine.togglePhotoMode();
    });
    this.root.querySelector('#btn-cam')?.addEventListener('click', () => {
      this.engine.toggleCameraMode();
      this.renderCombatHudOverlay();
    });
    this.root.querySelector('#btn-pause')?.addEventListener('click', () => {
      this.togglePause();
    });
  }

  private renderDebrief(): void {
    const res = this.lastResult;
    if (!res) return;
    const l = this.lang;
    const m = getMissionById(res.missionId);
    const mins = Math.floor(res.timeSec / 60);
    const secs = String(Math.floor(res.timeSec % 60)).padStart(2, '0');

    this.root.innerHTML = `
      <div class="center-screen">
        <div class="px-panel briefing-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div class="px-badge ${res.victory ? 'cyan' : ''}" style="margin-bottom:6px;">
                ${res.victory ? t('victory', l) : t('defeat', l)}
              </div>
              <h2 style="font-size:20px;color:#fff;">${m ? bt(m.title, l) : ''}</h2>
            </div>
            <div style="text-align:center;">
              <div style="font-size:10px;color:var(--text-muted);">${t('rank', l)}</div>
              <div class="debrief-rank">${res.rank}</div>
            </div>
          </div>

          <div class="stats-summary" style="border:2px solid var(--border-dim);">
            <div class="stat-line"><span>${t('clearTime', l)}</span><span class="stat-val">${mins}:${secs}</span></div>
            <div class="stat-line"><span>${t('apRemaining', l)}</span><span class="stat-val">${res.apPercent}%</span></div>
            <div class="stat-line"><span>${t('enemiesDown', l)}</span><span class="stat-val">${res.kills}</span></div>
            <div class="stat-line"><span>${t('reward', l)}</span><span class="stat-val" style="color:var(--gold)">+${res.creditsEarned} CR</span></div>
          </div>

          ${
            res.unlockedPartName
              ? `<div style="padding:10px;background:#162b26;border:2px solid var(--cyan);color:var(--cyan);font-weight:700;">★ ${t('unlockedPart', l)}: ${res.unlockedPartName}</div>`
              : ''
          }

          <div style="display:flex;gap:10px;justify-content:flex-end;">
            <button id="btn-retry" class="px-btn">${t('retry', l)}</button>
            <button id="btn-hangar" class="px-btn cyan">${t('hangar', l)}</button>
            <button id="btn-sortie" class="px-btn primary">${t('continue', l)}</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-retry')?.addEventListener('click', () => {
      if (!m) return;
      audio.playUiClick(true);
      this.screen = 'combat';
      this.photoModeActive = false;
      this.engine.setSquadLoadouts(this.ensureSquad(), this.save.activeSquadIndex ?? 0);
      this.engine.startMission(m, this.save.loadout);
      this.render();
    });
    this.root.querySelector('#btn-hangar')?.addEventListener('click', () => {
      audio.playUiClick(false);
      this.screen = 'hangar';
      this.render();
    });
    this.root.querySelector('#btn-sortie')?.addEventListener('click', () => {
      audio.playUiClick(true);
      this.screen = 'sortie';
      this.render();
    });
  }

  private appendWorldMapModal(): void {
    const l = this.lang;
    const data = this.engine.getOpenWorldMapData();
    if (!data) return;

    const waypoints: Array<{ id: string; label: string; sub: string; x: number; y: number; z: number; unlocked: boolean }> = [
      { id: 'base', label: 'AEGIS-7 CITADEL', sub: 'BASE DECK // +AP REPAIR', x: 0, y: 74, z: 18, unlocked: true },
      { id: 'plateau', label: 'EMERALD PLATEAU', sub: 'NW FLOATING ISLAND', x: -330, y: 98, z: -275, unlocked: true },
      ...data.relays.map((r) => ({
        id: r.id,
        label: r.label,
        sub: r.captured ? 'UPLINK ONLINE' : t('captureToUnlock', l),
        x: r.x,
        y: r.y + 16,
        z: r.z,
        unlocked: r.captured,
      })),
    ];

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="px-panel modal-card" style="width:min(680px,95vw);max-height:90vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--border-dim);padding-bottom:8px;">
          <div>
            <div style="font-size:10px;color:var(--cyan);letter-spacing:0.12em;">OPEN SECTOR // ${data.zoneName}</div>
            <h2 style="color:var(--gold);font-size:16px;margin-top:2px;">${t('tacticalMap', l)}</h2>
          </div>
          <button id="map-close" class="px-btn small">X [M]</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;align-items:start;">
          <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
            <canvas id="tactical-map-canvas" width="180" height="180" style="width:100%;max-width:290px;aspect-ratio:1;image-rendering:pixelated;border:3px solid var(--cyan);background:#08121f;cursor:crosshair;"></canvas>
            <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;font-size:10px;color:var(--text-muted);">
              <span><strong style="color:#fff;">▲</strong> YOU</span>
              <span><strong style="color:#3ef0d0;">■</strong> BASE/RELAY</span>
              <span><strong style="color:#ffd23f;">◆</strong> CRATE</span>
              <span><strong style="color:#ff3b4e;">●</strong> BOSS/ENEMY</span>
              <span><strong style="color:#8af7ff;">○</strong> GATE</span>
              <span><strong style="color:#ff4cf0;">◆</strong> PIN</span>
            </div>
            <div style="font-size:10px;color:var(--cyan);">
              ${l === 'th' ? 'คลิกบนแผนที่เพื่อปักหมุด PIN นำทาง' : 'Click map to set PIN'}
            </div>
          </div>

          <div style="display:flex;flex-direction:column;gap:8px;">
            <div style="font-size:11px;color:var(--cyan);font-weight:700;letter-spacing:0.08em;">${t('fastTravel', l)}</div>
            ${waypoints
              .map(
                (w) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;background:#0d1522;border:2px solid ${w.unlocked ? 'var(--cyan)' : 'var(--border-dim)'};">
                <div>
                  <div style="font-size:12px;font-weight:700;color:${w.unlocked ? '#fff' : '#6c7c8c'};">${w.label}</div>
                  <div style="font-size:10px;color:${w.unlocked ? 'var(--cyan)' : '#526273'};">${w.sub}</div>
                </div>
                <button class="px-btn small ${w.unlocked ? 'cyan' : ''}" data-warp="${w.id}" ${w.unlocked ? '' : 'disabled style="opacity:0.4;cursor:not-allowed;"'}>${t('warpNow', l)}</button>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
    this.root.appendChild(modal);

    // Draw 100% Crisp Pixel-Art 5-Biome Topographical Tactical Map onto 180x180 canvas!
    const canvas = modal.querySelector('#tactical-map-canvas') as HTMLCanvasElement | null;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      const S = 180;
      const R = data.worldRadius;
      const toPx = (val: number) => Math.round(((val + R) / (R * 2)) * (S - 16) + 8);
      if (ctx) {
        ctx.imageSmoothingEnabled = false;

        // Deep Cloud Sea backdrop + tactical pixel grid
        ctx.fillStyle = '#091524';
        ctx.fillRect(0, 0, S, S);
        ctx.fillStyle = 'rgba(62, 240, 208, 0.12)';
        for (let g = 18; g < S; g += 18) {
          ctx.fillRect(g, 0, 1, S);
          ctx.fillRect(0, g, S, 1);
        }

        // 5 Sculpted Floating Island Continents (pixel circles)
        const islands = [
          { x: 0, z: 0, r: 155, col: '#2b475e', rim: '#3ef0d0', label: 'AEGIS-7' },
          { x: -380, z: -330, r: 220, col: '#2f6b47', rim: '#69c47f', label: 'EMERALD' },
          { x: 400, z: -340, r: 225, col: '#7a3f28', rim: '#d97a4a', label: 'CANYON' },
          { x: -390, z: 340, r: 215, col: '#313d63', rim: '#7b93e6', label: 'TEMPEST' },
          { x: 410, z: 350, r: 220, col: '#4a5568', rim: '#cbd5e1', label: 'ORBITAL' },
        ];
        for (const isl of islands) {
          const cx = toPx(isl.x);
          const cz = toPx(isl.z);
          const pr = Math.max(8, Math.round((isl.r / (R * 2)) * (S - 16)));
          ctx.fillStyle = isl.rim;
          ctx.fillRect(cx - pr, cz - pr + 2, pr * 2, pr * 2 - 4);
          ctx.fillRect(cx - pr + 2, cz - pr, pr * 2 - 4, pr * 2);
          ctx.fillStyle = isl.col;
          ctx.fillRect(cx - pr + 2, cz - pr + 2, pr * 2 - 4, pr * 2 - 4);
          ctx.fillStyle = '#dfe6ee';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(isl.label, cx, cz + pr + 7);
        }

        // Boost Gates
        ctx.fillStyle = '#8af7ff';
        for (const g of data.boostGates) {
          const gx = toPx(g.x);
          const gz = toPx(g.z);
          ctx.fillRect(gx - 2, gz - 2, 5, 1);
          ctx.fillRect(gx - 2, gz + 2, 5, 1);
          ctx.fillRect(gx - 2, gz - 1, 1, 3);
          ctx.fillRect(gx + 2, gz - 1, 1, 3);
        }

        // Uncollected Salvage Crates
        ctx.fillStyle = '#ffd23f';
        for (const c of data.crates) {
          if (c.collected) continue;
          const cx = toPx(c.x);
          const cz = toPx(c.z);
          ctx.fillRect(cx - 1, cz - 1, 3, 3);
        }

        // Sector Relays
        for (const r of data.relays) {
          const rx = toPx(r.x);
          const rz = toPx(r.z);
          ctx.fillStyle = r.captured ? '#3ef0d0' : '#ff9d2e';
          ctx.fillRect(rx - 2, rz - 2, 5, 5);
          ctx.fillStyle = '#091524';
          ctx.fillRect(rx - 1, rz - 1, 3, 3);
          ctx.fillStyle = r.captured ? '#3ef0d0' : '#ff9d2e';
          ctx.fillRect(rx, rz, 1, 1);
        }

        // Active Enemies & World Bosses
        for (const e of data.enemies) {
          const ex = toPx(e.x);
          const ez = toPx(e.z);
          ctx.fillStyle = e.isBoss ? '#ff2442' : '#ff6b6b';
          const sz = e.isBoss ? 5 : 2;
          ctx.fillRect(ex - Math.floor(sz / 2), ez - Math.floor(sz / 2), sz, sz);
          if (e.isBoss) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(ex, ez, 1, 1);
          }
        }

        // Custom Waypoint Pin (magenta/gold pixel diamond)
        if (data.customWaypoint) {
          const wx = toPx(data.customWaypoint.x);
          const wz = toPx(data.customWaypoint.z);
          ctx.fillStyle = '#ff4cf0';
          ctx.fillRect(wx, wz - 3, 1, 7);
          ctx.fillRect(wx - 3, wz, 7, 1);
          ctx.fillRect(wx - 2, wz - 1, 5, 3);
          ctx.fillRect(wx - 1, wz - 2, 3, 5);
          ctx.fillStyle = '#ffd23f';
          ctx.fillRect(wx - 1, wz - 1, 3, 3);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(wx, wz, 1, 1);
        }

        // Player Mecha Position + Facing Arrow
        const px = toPx(data.player.x);
        const pz = toPx(data.player.z);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px - 2, pz - 2, 5, 5);
        ctx.fillStyle = '#3ef0d0';
        ctx.fillRect(px - 1, pz - 1, 3, 3);
        const fx = Math.round(px - Math.sin(data.player.yaw) * 6);
        const fz = Math.round(pz - Math.cos(data.player.yaw) * 6);
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(fx - 1, fz - 1, 2, 2);
      }

      canvas.addEventListener('click', (ev) => {
        const rect = canvas.getBoundingClientRect();
        const cx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * S;
        const cy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * S;
        const wx = ((cx - 8) / (S - 16)) * (R * 2) - R;
        const wz = ((cy - 8) / (S - 16)) * (R * 2) - R;
        const clampedX = Math.max(-R * 0.92, Math.min(R * 0.92, wx));
        const clampedZ = Math.max(-R * 0.92, Math.min(R * 0.92, wz));
        this.engine.setCustomWaypoint(clampedX, clampedZ);
        modal.remove();
        this.appendWorldMapModal();
      });
    }

    modal.querySelector('#map-close')?.addEventListener('click', () => this.toggleWorldMap());
    modal.querySelectorAll('[data-warp]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.warp;
        const wp = waypoints.find((w) => w.id === id);
        if (!wp || !wp.unlocked) return;
        this.showWorldMap = false;
        this.engine.setPaused(false);
        this.engine.teleportTo(wp.x, wp.y, wp.z, wp.label);
        this.updateTouchVisibility();
        this.render();
      });
    });
  }

  private appendPauseModal(): void {
    const l = this.lang;
    const isOW = this.engine.isOpenWorldMode();
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="px-panel modal-card">
        <h2 style="color:var(--amber);letter-spacing:0.1em;">${t('paused', l)}</h2>
        <div style="font-size:11px;color:var(--text-muted);">${t('controlsHelp', l)}</div>
        <button id="p-resume" class="px-btn primary">${t('resume', l)}</button>
        <button id="p-cam" class="px-btn cyan">${this.engine.getCameraMode() === 'cockpit' ? t('cameraTps', l) : t('cameraCockpit', l)}</button>
        <button id="p-settings" class="px-btn">${t('settings', l)}</button>
        ${!isOW ? `<button id="p-retry" class="px-btn">${t('retry', l)}</button>` : ''}
        <button id="p-abort" class="px-btn danger">${t('abort', l)}</button>
      </div>
    `;
    this.root.appendChild(modal);

    modal.querySelector('#p-resume')?.addEventListener('click', () => this.togglePause());
    modal.querySelector('#p-cam')?.addEventListener('click', () => {
      this.engine.toggleCameraMode();
      this.togglePause();
    });
    modal.querySelector('#p-settings')?.addEventListener('click', () => {
      this.showSettings = true;
      this.render();
    });
    modal.querySelector('#p-retry')?.addEventListener('click', () => {
      if (!this.selectedMission) return;
      this.showPause = false;
      this.photoModeActive = false;
      this.engine.setSquadLoadouts(this.ensureSquad(), this.save.activeSquadIndex ?? 0);
      this.engine.startMission(this.selectedMission, this.save.loadout);
      this.render();
    });
    modal.querySelector('#p-abort')?.addEventListener('click', () => {
      this.showPause = false;
      this.activeRadio = null;
      this.screen = 'hangar';
      this.engine.enterHangarMode(this.save.loadout);
      this.render();
    });
  }

  private appendSettingsModal(): void {
    const l = this.lang;
    const s = this.save.settings;
    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="px-panel modal-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h2 style="color:var(--amber);">${t('settings', l)}</h2>
          <button id="s-close" class="px-btn small">X</button>
        </div>

        <div class="setting-row">
          <span>${t('language', l)}</span>
          <button id="s-lang" class="px-btn small cyan">${s.lang === 'th' ? 'ไทย (TH)' : 'ENGLISH (EN)'}</button>
        </div>

        <div class="setting-row">
          <span>${t('pixelDensity', l)}</span>
          <div style="display:flex;gap:4px;">
            ${(['chunky', 'retro', 'crisp'] as PixelQuality[])
              .map((q) => `<button class="px-btn small ${s.pixelQuality === q ? 'active' : ''}" data-pq="${q}">${q === 'chunky' ? '180p' : q === 'retro' ? '216p' : '270p'}</button>`)
              .join('')}
          </div>
        </div>

        <div class="setting-row">
          <span>${t('scanlines', l)}</span>
          <button id="s-scan" class="px-btn small ${s.scanlines ? 'active' : ''}">${s.scanlines ? t('on', l) : t('off', l)}</button>
        </div>

        <div class="setting-row">
          <span>${t('touchUi', l)}</span>
          <button id="s-touch" class="px-btn small ${s.forceTouchControls ? 'active' : ''}">${s.forceTouchControls ? t('on', l) : t('off', l)}</button>
        </div>

        <div class="setting-row">
          <span>${t('invertY', l)}</span>
          <button id="s-inv" class="px-btn small ${s.invertY ? 'active' : ''}">${s.invertY ? t('on', l) : t('off', l)}</button>
        </div>

        <div class="setting-row">
          <span>${t('bgmVol', l)}</span>
          <input id="s-bgm" type="range" min="0" max="1" step="0.05" value="${s.bgmVolume}" />
        </div>

        <div class="setting-row">
          <span>${t('sfxVol', l)}</span>
          <input id="s-sfx" type="range" min="0" max="1" step="0.05" value="${s.sfxVolume}" />
        </div>

        <button id="s-reset" class="px-btn small danger" style="margin-top:6px;">${t('resetSave', l)}</button>
      </div>
    `;
    this.root.appendChild(modal);

    modal.querySelector('#s-close')?.addEventListener('click', () => {
      this.showSettings = false;
      this.render();
    });
    modal.querySelector('#s-lang')?.addEventListener('click', () => {
      s.lang = s.lang === 'th' ? 'en' : 'th';
      this.persist();
      this.render();
    });
    modal.querySelectorAll('[data-pq]').forEach((el) => {
      el.addEventListener('click', () => {
        s.pixelQuality = (el as HTMLElement).dataset.pq as PixelQuality;
        this.applySettings();
        this.persist();
        this.render();
      });
    });
    modal.querySelector('#s-scan')?.addEventListener('click', () => {
      s.scanlines = !s.scanlines;
      this.applySettings();
      this.persist();
      this.render();
    });
    modal.querySelector('#s-touch')?.addEventListener('click', () => {
      s.forceTouchControls = !s.forceTouchControls;
      this.applySettings();
      this.persist();
      this.render();
    });
    modal.querySelector('#s-inv')?.addEventListener('click', () => {
      s.invertY = !s.invertY;
      this.applySettings();
      this.persist();
      this.render();
    });
    modal.querySelector('#s-bgm')?.addEventListener('input', (e) => {
      s.bgmVolume = Number((e.target as HTMLInputElement).value);
      this.applySettings();
      this.persist();
    });
    modal.querySelector('#s-sfx')?.addEventListener('input', (e) => {
      s.sfxVolume = Number((e.target as HTMLInputElement).value);
      this.applySettings();
      this.persist();
    });
    modal.querySelector('#s-reset')?.addEventListener('click', () => {
      this.save = resetSaveData();
      const sq = this.ensureSquad();
      this.engine.setSquadLoadouts(sq, this.save.activeSquadIndex ?? 0);
      this.showSettings = false;
      this.applySettings();
      this.screen = 'title';
      this.engine.enterTitleMode(this.save.loadout);
      this.render();
    });
  }
}
