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
import { resetSaveData, saveGameData } from '../storage';
import { TouchControlsUI } from './touchControls';

type HangarTab = 'parts' | 'weapons' | 'tune' | 'paint';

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
  private activeRadio: RadioMessage | null = null;
  private radioTimeout: number | null = null;

  constructor(root: HTMLElement, engine: RoboRealmEngine, touchUI: TouchControlsUI, save: SaveData) {
    this.root = root;
    this.engine = engine;
    this.touchUI = touchUI;
    this.save = save;
    this.applySettings();
    this.render();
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
      !this.showSettings &&
      (this.save.settings.forceTouchControls || this.isTouchDevice());
    this.touchUI.setVisible(show);
  }

  private persist(): void {
    saveGameData(this.save);
  }

  public launchOpenWorld(): void {
    audio.playUiClick(true);
    this.selectedMission = null;
    this.cameFromOpenWorld = true;
    this.showPause = false;
    this.activeRadio = null;
    this.screen = 'combat';
    this.engine.startOpenWorld(this.save.loadout, this.save.openWorld);
    this.render();
  }

  public handleOpenWorldDock(): void {
    audio.playUiClick(true);
    this.cameFromOpenWorld = true;
    this.showPause = false;
    this.activeRadio = null;
    this.screen = 'hangar';
    this.engine.enterHangarMode(this.save.loadout);
    this.render();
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
    if (this.screen === 'combat') this.renderCombatHudOverlay();
  }

  public handleOpenWorldStatus(status: OpenWorldHudStatus): void {
    this.openWorldStatus = status;
    if (this.screen === 'combat' && !this.showPause && !this.showSettings) {
      this.renderCombatHudOverlay();
    }
  }

  public showRadio(msg: RadioMessage): void {
    this.activeRadio = msg;
    audio.playRadioBlip();
    if (this.radioTimeout !== null) window.clearTimeout(this.radioTimeout);
    this.radioTimeout = window.setTimeout(() => {
      this.activeRadio = null;
      if (this.screen === 'combat') this.renderCombatHudOverlay();
    }, (msg.duration ?? 4.8) * 1000);
    if (this.screen === 'combat') this.renderCombatHudOverlay();
  }

  public togglePause(): void {
    if (this.screen !== 'combat') return;
    this.showPause = !this.showPause;
    this.engine.setPaused(this.showPause);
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
          ${l === 'th' ? 'เดินบนดาดฟ้า-บิน 3 มิติ • โลกเปิด 4 โซน • ปรับแต่ง TUNE • มุมมองห้องนักบิน' : 'WALK &amp; FLY 3D PIXEL MECHA • 4-ZONE OPEN SECTOR • TUNE • COCKPIT VIEW'}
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
      const presets = PAINT_PRESETS.map(
        (pr, idx) => `
          <button class="px-btn small" data-preset="${idx}" style="justify-content:flex-start;">
            <span style="display:inline-block;width:12px;height:12px;background:${pr.colors.primary};border:1px solid #fff;"></span>
            <span style="display:inline-block;width:12px;height:12px;background:${pr.colors.secondary};border:1px solid #fff;"></span>
            <span>${pr.name}</span>
          </button>
        `
      ).join('');

      tabBody = `
        <div class="panel-scroll">
          <div class="color-row"><span>${t('colorPrimary', l)}</span><input type="color" class="color-input" data-color="primary" value="${col.primary}" /></div>
          <div class="color-row"><span>${t('colorSecondary', l)}</span><input type="color" class="color-input" data-color="secondary" value="${col.secondary}" /></div>
          <div class="color-row"><span>${t('colorFrame', l)}</span><input type="color" class="color-input" data-color="frame" value="${col.frame}" /></div>
          <div class="color-row"><span>${t('colorEnergy', l)}</span><input type="color" class="color-input" data-color="energy" value="${col.energy}" /></div>
          <div style="margin-top:6px;font-size:11px;color:var(--amber);font-weight:700;">${t('presets', l)}</div>
          <div class="preset-grid">${presets}</div>
        </div>
      `;
    }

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
        audio.playUiClick(true);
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
          audio.playUiClick(true);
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

    // Paint inputs & Presets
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
      this.activeRadio = null;
      this.engine.startMission(m, this.save.loadout);
      this.render();
    });
  }

  private renderCombatHudOverlay(): void {
    const l = this.lang;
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
          ${isOW && ow.nearBase ? `<button id="btn-dock" class="px-btn small primary">${t('dockHangar', l)}</button>` : ''}
          <button id="btn-cam" class="px-btn small cyan">${camLabel} [V]</button>
          <button id="btn-pause" class="px-btn small">PAUSE [ESC]</button>
        </div>
      </div>
      ${radioHtml}
      ${!this.isTouchDevice() && !this.save.settings.forceTouchControls && this.engine.getCameraMode() !== 'cockpit' ? `<div class="pointer-banner">${t('pointerHint', l)}</div>` : ''}
    `;

    this.root.querySelector('#btn-dock')?.addEventListener('click', () => {
      this.handleOpenWorldDock();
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
      this.showSettings = false;
      this.applySettings();
      this.screen = 'title';
      this.engine.enterTitleMode(this.save.loadout);
      this.render();
    });
  }
}
