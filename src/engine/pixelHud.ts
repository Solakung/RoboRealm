import { CameraMode } from '../types';

export interface HudTargetInfo {
  id: string;
  label: string;
  screenX: number; // normalized 0..1
  screenY: number; // normalized 0..1
  inFront: boolean;
  distance: number;
  hpRatio: number;
  staggerRatio?: number; // 0..1 Armored Core ACS strain gauge
  staggered?: boolean; // true during ACS OVERLOAD BREAK (1.75x DMG!)
  lockCount: number;
  isHardLocked?: boolean;
  isTelegraphing?: boolean;
  isBoss: boolean;
  isFriendly?: boolean;
  isBeacon?: boolean;
  isCrate?: boolean;
  isBase?: boolean;
  worldDx: number; // relative to player on XZ plane
  worldDz: number;
}

export interface HudDamagePopup {
  screenX: number; // 0..1
  screenY: number; // 0..1
  text: string;
  color: string;
  big?: boolean;
}

export interface HudOverdriveCutin {
  progress: number; // 0..1
  title: string;
  subtitle: string;
  coreStyle: number;
  primaryColor: string;
  secondaryColor: string;
  energyColor: string;
}

export interface CockpitTelemetry {
  coreStyle: number;
  headStyle: number;
  coreName: string;
  headName: string;
  primaryColor: string;
  secondaryColor: string;
  energyColor: string;
  stickX: number; // -1..1
  stickY: number; // -1..1
  throttle: number; // -1..1.5
  strafeX: number; // -1..1
  firingPrimary: boolean;
  missileHolding: boolean;
  missileFlash: number; // 0..1
  meleeActive: boolean;
  altInput: number; // -1..1
  walkBobX: number;
  walkBobY: number;
  bootProgress: number; // 0..1
}

export interface HudSnapshot {
  cameraMode: CameraMode;
  ap: number;
  maxAp: number;
  en: number;
  maxEn: number;
  speed: number;
  altitude: number;
  headingRad: number;
  pitchRad: number;
  rollRad: number;
  grounded: boolean;
  groundSkating?: boolean;
  falling?: boolean;
  boosting: boolean;
  quickBoosting: boolean;
  damageFlash: number; // 0..1
  hitMarkerTimer: number;
  recoilBloom: number;
  missileReadyRatio: number; // 0..1
  meleeReadyRatio: number; // 0..1
  overdriveReadyRatio?: number; // 0..1
  combatStance?: 'assault' | 'mobility' | 'aegis';
  enRedline?: boolean;
  assaultBoosting?: boolean;
  braking?: boolean;
  legClassTag?: string;
  squadIndex?: number;
  gateChainCount?: number;
  gateChainTimerRatio?: number;
  timeOfDayLabel?: string;
  photoMode?: boolean;
  activeLockCount: number;
  maxLocks: number;
  missileCharging: boolean;
  hardLockedLabel?: string;
  objectiveText: string;
  zoneName?: string;
  radarRange?: number;
  escortHpRatio?: number;
  bossName?: string;
  bossHpRatio?: number;
  bossStaggerRatio?: number;
  bossStaggered?: boolean;
  comboCount?: number;
  comboTimerRatio?: number; // 0..1
  overclockRatio?: number; // >0 during Wuthering Waves / Silver Palace Perfect Dodge Slow-Mo!
  gateBoostRatio?: number; // >0 after flying through an Aerial Boost Gate
  bannerAlert?: string;
  damagePopups?: HudDamagePopup[];
  overdriveCutin?: HudOverdriveCutin;
  targets: HudTargetInfo[];
  timeSec: number;
  kills: number;
  cockpit?: CockpitTelemetry;
}

// Compact 3x5 / 4x5 crisp pixel font bitmaps for HUD readouts (100% razor-sharp pixels!)
const FONT_3X5: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  G: ['111', '100', '101', '101', '111'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  J: ['001', '001', '001', '101', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['101', '111', '111', '101', '101'],
  N: ['110', '101', '101', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  Q: ['111', '101', '101', '111', '001'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  W: ['101', '101', '111', '111', '101'],
  X: ['101', '101', '010', '101', '101'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  '-': ['000', '000', '111', '000', '000'],
  ':': ['000', '010', '000', '010', '000'],
  '/': ['001', '001', '010', '100', '100'],
  '%': ['101', '001', '010', '100', '101'],
  '.': ['000', '000', '000', '000', '010'],
  '[': ['110', '100', '100', '100', '110'],
  ']': ['011', '001', '001', '001', '011'],
  ' ': ['000', '000', '000', '000', '000'],
};

/**
 * Renders the 100% Pixel-Art Combat HUD & Cockpit Overlay onto a low-resolution canvas
 * matched directly to the 3D pixel framebuffer.
 */
export class PixelHudRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.imageSmoothingEnabled = false;
  }

  public resize(w: number, h: number): void {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx.imageSmoothingEnabled = false;
    }
  }

  public clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private drawText(text: string, x: number, y: number, color: string, align: 'left' | 'center' | 'right' = 'left'): void {
    const str = text.toUpperCase();
    const totalW = str.length * 4 - 1;
    let cx = Math.round(align === 'center' ? x - totalW * 0.5 : align === 'right' ? x - totalW : x);
    const cy = Math.round(y);

    // 1px dark drop shadow for crisp readability over bright clouds
    const drawPass = (ox: number, oy: number, col: string) => {
      this.ctx.fillStyle = col;
      let px = cx + ox;
      for (let i = 0; i < str.length; i++) {
        const glyph = FONT_3X5[str[i]] ?? FONT_3X5[' '];
        for (let r = 0; r < 5; r++) {
          const row = glyph[r];
          for (let c = 0; c < 3; c++) {
            if (row[c] === '1') {
              this.ctx.fillRect(px + c, cy + oy + r, 1, 1);
            }
          }
        }
        px += 4;
      }
    };
    drawPass(1, 1, 'rgba(6, 10, 16, 0.85)');
    drawPass(0, 0, color);
  }

  private drawRectStroke(x: number, y: number, w: number, h: number, color: string): void {
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    this.ctx.fillStyle = color;
    this.ctx.fillRect(rx, ry, rw, 1);
    this.ctx.fillRect(rx, ry + rh - 1, rw, 1);
    this.ctx.fillRect(rx, ry, 1, rh);
    this.ctx.fillRect(rx + rw - 1, ry, 1, rh);
  }

  public render(snap: HudSnapshot): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (snap.photoMode) return;

    const cx = Math.floor(w * 0.5);
    const cy = Math.floor(h * 0.5);

    // 1. Speed lines when boosting or Assault Boosting
    if (snap.boosting || snap.quickBoosting || snap.assaultBoosting) {
      ctx.fillStyle = snap.assaultBoosting
        ? 'rgba(255, 198, 64, 0.44)'
        : snap.quickBoosting
          ? 'rgba(62, 240, 208, 0.42)'
          : 'rgba(255, 224, 150, 0.22)';
      const lineCount = snap.assaultBoosting ? 20 : snap.quickBoosting ? 18 : 10;
      const seed = Math.floor(snap.timeSec * 30);
      for (let i = 0; i < lineCount; i++) {
        const ang = ((i * 73 + seed * 19) % 360) * (Math.PI / 180);
        const r1 = Math.min(w, h) * 0.34;
        const r2 = Math.min(w, h) * 0.56;
        const x1 = Math.round(cx + Math.cos(ang) * r1);
        const y1 = Math.round(cy + Math.sin(ang) * r1);
        const x2 = Math.round(cx + Math.cos(ang) * r2);
        const y2 = Math.round(cy + Math.sin(ang) * r2);
        // Bresenham-ish pixel dash
        const steps = 8;
        for (let s = 0; s <= steps; s++) {
          const px = Math.round(x1 + ((x2 - x1) * s) / steps);
          const py = Math.round(y1 + ((y2 - y1) * s) / steps);
          ctx.fillRect(px, py, 1, 1);
        }
      }
    }

    // 2. Cockpit View Pixel Canopy Frame & Pitch Ladder
    if (snap.cameraMode === 'cockpit') {
      this.drawCockpitOverlay(w, h, cx, cy, snap);
    }

    // 3. Target Lock-on Boxes & Off-screen Chevrons
    for (const tgt of snap.targets) {
      if (tgt.inFront && tgt.screenX >= 0.03 && tgt.screenX <= 0.97 && tgt.screenY >= 0.04 && tgt.screenY <= 0.96) {
        const tx = Math.round(tgt.screenX * w);
        const ty = Math.round(tgt.screenY * h);
        const boxHalf = tgt.isHardLocked
          ? tgt.isBoss
            ? 13
            : 10
          : tgt.isBoss
            ? 11
            : tgt.isBase
              ? 9
              : tgt.isBeacon || tgt.isCrate
                ? 8
                : 7;
        const col =
          tgt.isFriendly || tgt.isBase
            ? '#3ef0d0'
            : tgt.isCrate || tgt.isBeacon
              ? '#ffd23f'
              : tgt.isHardLocked
                ? '#ff3b4e'
                : tgt.lockCount > 0
                  ? '#ff3b4e'
                  : '#ff9d2e';

        // Corner brackets (pixel crisp)
        ctx.fillStyle = col;
        ctx.fillRect(tx - boxHalf, ty - boxHalf, 4, 1);
        ctx.fillRect(tx - boxHalf, ty - boxHalf, 1, 4);
        ctx.fillRect(tx + boxHalf - 3, ty - boxHalf, 4, 1);
        ctx.fillRect(tx + boxHalf, ty - boxHalf, 1, 4);
        ctx.fillRect(tx - boxHalf, ty + boxHalf, 4, 1);
        ctx.fillRect(tx - boxHalf, ty + boxHalf - 3, 1, 4);
        ctx.fillRect(tx + boxHalf - 3, ty + boxHalf, 4, 1);
        ctx.fillRect(tx + boxHalf, ty + boxHalf - 3, 1, 4);

        // Hard-Lock secondary outer reticle + gold center ticks
        if (tgt.isHardLocked) {
          const outer = boxHalf + 2;
          ctx.fillStyle = '#ffd23f';
          ctx.fillRect(tx - outer, ty - outer, 3, 1);
          ctx.fillRect(tx - outer, ty - outer, 1, 3);
          ctx.fillRect(tx + outer - 2, ty - outer, 3, 1);
          ctx.fillRect(tx + outer, ty - outer, 1, 3);
          ctx.fillRect(tx - outer, ty + outer, 3, 1);
          ctx.fillRect(tx - outer, ty + outer - 2, 1, 3);
          ctx.fillRect(tx + outer - 2, ty + outer, 3, 1);
          ctx.fillRect(tx + outer, ty + outer - 2, 1, 3);
          ctx.fillRect(tx - boxHalf - 2, ty, 2, 1);
          ctx.fillRect(tx + boxHalf + 1, ty, 2, 1);
          this.drawText('LOCK', tx, ty - outer - 6, '#ffd23f', 'center');
        } else if (tgt.isBase || tgt.isCrate || tgt.isBeacon) {
          this.drawText(tgt.label, tx, ty - boxHalf - 6, col, 'center');
        }

        // Multi-lock diamond indicator when locked!
        if (tgt.lockCount > 0) {
          ctx.fillStyle = '#ff3b4e';
          ctx.fillRect(tx, ty - boxHalf - 3, 1, 1);
          ctx.fillRect(tx - 1, ty - boxHalf - 2, 3, 1);
          ctx.fillRect(tx, ty - boxHalf - 1, 1, 1);
          this.drawText(`X${tgt.lockCount}`, tx + boxHalf + 3, ty - 2, '#ff5c6c', 'left');
        }

        // HP + Armored Core ACS Stagger bars under enemy bracket
        if (!tgt.isBeacon && !tgt.isCrate && !tgt.isBase && (tgt.hpRatio < 1 || tgt.isHardLocked || (tgt.staggerRatio ?? 0) > 0.05)) {
          const bw = boxHalf * 2;
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(tx - boxHalf, ty + boxHalf + 2, bw + 1, 2);
          ctx.fillStyle = tgt.isFriendly ? '#3ef0d0' : tgt.staggered ? '#ffd23f' : '#ff4757';
          ctx.fillRect(tx - boxHalf, ty + boxHalf + 2, Math.max(1, Math.round((bw + 1) * tgt.hpRatio)), 2);

          if ((tgt.staggerRatio ?? 0) > 0.02 || tgt.staggered) {
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(tx - boxHalf, ty + boxHalf + 4, bw + 1, 1);
            ctx.fillStyle = tgt.staggered ? (Math.floor(snap.timeSec * 18) % 2 === 0 ? '#ffffff' : '#ff3b4e') : '#ffd23f';
            ctx.fillRect(tx - boxHalf, ty + boxHalf + 4, Math.max(1, Math.round((bw + 1) * (tgt.staggered ? 1 : tgt.staggerRatio ?? 0))), 1);
          }
          if (tgt.staggered) {
            this.drawText('BREAK!', tx, ty - boxHalf - (tgt.isHardLocked ? 14 : 6), '#ffd23f', 'center');
          }
        }

        // Boss/Rival Attack Telegraph Warning (for timing Overclock Dodge [C] or Blade Parry [Q]!)
        if (tgt.isTelegraphing) {
          const blinkGold = Math.floor(snap.timeSec * 20) % 2 === 0;
          const warnCol = blinkGold ? '#ffd23f' : '#ff2442';
          const wy = ty - boxHalf - (tgt.isHardLocked ? 18 : 12);
          ctx.fillStyle = 'rgba(18, 8, 12, 0.9)';
          ctx.fillRect(tx - 5, wy - 1, 11, 7);
          this.drawRectStroke(tx - 5, wy - 1, 11, 7, warnCol);
          this.drawText('!', tx, wy, warnCol, 'center');
          this.drawRectStroke(tx - boxHalf - 3, ty - boxHalf - 3, boxHalf * 2 + 7, boxHalf * 2 + 7, warnCol);
        }

        // Distance readout
        this.drawText(`${Math.round(tgt.distance)}M`, tx, ty + boxHalf + 6, col, 'center');
      } else if (!tgt.isCrate || tgt.distance < 320 || tgt.isHardLocked) {
        // Off-screen directional indicator pinned near edge
        let dx = tgt.screenX - 0.5;
        let dy = tgt.screenY - 0.5;
        if (!tgt.inFront) {
          dx = -dx;
          dy = -dy;
        }
        const ang = Math.atan2(dy, dx);
        const rx = Math.round(cx + Math.cos(ang) * (w * 0.42));
        const ry = Math.round(cy + Math.sin(ang) * (h * 0.4));
        const col = tgt.isHardLocked
          ? '#ffd23f'
          : tgt.isFriendly || tgt.isBase
            ? '#3ef0d0'
            : tgt.isBeacon || tgt.isCrate
              ? '#ffd23f'
              : '#ff4757';
        ctx.fillStyle = col;
        if (tgt.isHardLocked) {
          ctx.fillRect(rx - 2, ry - 2, 5, 5);
          ctx.fillStyle = '#ff3b4e';
          ctx.fillRect(rx - 1, ry - 1, 3, 3);
        } else {
          ctx.fillRect(rx - 1, ry - 1, 3, 3);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(rx, ry, 1, 1);
        }
      }
    }

    // 3.5 Floating Pixel Damage Numbers (Genshin / WuWa / Silver Palace combat juice!)
    if (snap.damagePopups && snap.damagePopups.length > 0) {
      for (const pop of snap.damagePopups) {
        if (pop.screenX < 0.02 || pop.screenX > 0.98 || pop.screenY < 0.04 || pop.screenY > 0.94) continue;
        const px = Math.round(pop.screenX * w);
        const py = Math.round(pop.screenY * h);
        this.drawText(pop.text, px + 1, py + 1, '#080c12', 'center');
        this.drawText(pop.text, px, py, pop.color, 'center');
      }
    }

    // 4. Center FCS Reticle & Multi-Lock Ring
    const bloom = Math.round(snap.recoilBloom * 4);
    const fcsR = snap.missileCharging ? 28 : 16;
    const retCol = snap.missileCharging ? '#ff9d2e' : '#3ef0d0';

    // Outer FCS lock-on circle (pixel dotted)
    ctx.fillStyle = snap.missileCharging ? 'rgba(255, 157, 46, 0.85)' : 'rgba(62, 240, 208, 0.45)';
    for (let i = 0; i < 24; i++) {
      if (!snap.missileCharging && i % 2 === 1) continue;
      const a = (i / 24) * Math.PI * 2;
      ctx.fillRect(Math.round(cx + Math.cos(a) * fcsR), Math.round(cy + Math.sin(a) * fcsR), 1, 1);
    }

    // Inner crosshairs
    ctx.fillStyle = retCol;
    ctx.fillRect(cx - 7 - bloom, cy, 4, 1);
    ctx.fillRect(cx + 4 + bloom, cy, 4, 1);
    ctx.fillRect(cx, cy - 7 - bloom, 1, 4);
    ctx.fillRect(cx, cy + 4 + bloom, 1, 4);
    ctx.fillRect(cx, cy, 1, 1);

    // Hit marker X
    if (snap.hitMarkerTimer > 0) {
      ctx.fillStyle = '#ffd23f';
      for (const s of [-1, 1]) {
        ctx.fillRect(cx + s * 3, cy + s * 3, 1, 1);
        ctx.fillRect(cx + s * 5, cy + s * 5, 1, 1);
        ctx.fillRect(cx + s * 3, cy - s * 3, 1, 1);
        ctx.fillRect(cx + s * 5, cy - s * 5, 1, 1);
      }
    }

    // Active Hard-Lock & Multi-Lock status near reticle
    if (snap.activeLockCount > 0 || snap.missileCharging) {
      this.drawText(`LOCK ${snap.activeLockCount}/${snap.maxLocks}`, cx, cy + fcsR + 4, '#ff9d2e', 'center');
    } else if (snap.hardLockedLabel) {
      this.drawText(`TGT:${snap.hardLockedLabel.slice(0, 12)}`, cx, cy + fcsR + 4, '#ffd23f', 'center');
    }

    // 5. Left & Right Ace-Combat Style Speed / Altitude Tapes + Stance tag (GND / FALL / ALT)
    if (snap.falling) {
      // Crisp upward vertical falling wind streaks along screen edges!
      ctx.fillStyle = 'rgba(220, 238, 255, 0.32)';
      const fallSeed = Math.floor(snap.timeSec * 36);
      for (let i = 0; i < 10; i++) {
        const sx = i < 5 ? 16 + ((i * 29 + fallSeed * 3) % 44) : w - 60 + ((i * 31 + fallSeed * 5) % 44);
        const sy = ((i * 53 - fallSeed * 11) % h + h) % h;
        ctx.fillRect(sx, sy, 1, 7);
      }
    }

    const tapeY = cy - 22;
    const tapeH = 44;
    ctx.fillStyle = 'rgba(10, 16, 24, 0.5)';
    ctx.fillRect(cx - 64, tapeY, 16, tapeH);
    ctx.fillRect(cx + 49, tapeY, 16, tapeH);
    ctx.fillStyle = 'rgba(62, 240, 208, 0.55)';
    ctx.fillRect(cx - 48, tapeY, 1, tapeH);
    ctx.fillRect(cx + 48, tapeY, 1, tapeH);
    this.drawText(`${Math.round(snap.speed * 6)}`, cx - 50, cy - 2, '#3ef0d0', 'right');
    this.drawText('SPD', cx - 50, tapeY - 6, '#8fa6bd', 'right');
    this.drawText(`${Math.round(snap.altitude * 4)}`, cx + 51, cy - 2, snap.falling ? '#ff9d2e' : '#3ef0d0', 'left');
    const altTag = snap.groundSkating ? 'SKT' : snap.grounded ? 'GND' : snap.falling ? 'FALL' : 'ALT';
    const altCol = snap.groundSkating ? '#3ef0d0' : snap.grounded ? '#ffd23f' : snap.falling ? '#ff5c6c' : '#8fa6bd';
    this.drawText(altTag, cx + 51, tapeY - 6, altCol, 'left');

    // 6. Top Compass, Sector Zone Name & Boss / Escort Bar + ACS Stagger
    const deg = ((Math.round((-snap.headingRad * 180) / Math.PI) % 360) + 360) % 360;
    ctx.fillStyle = 'rgba(10, 16, 24, 0.65)';
    ctx.fillRect(cx - 38, 4, 76, 9);
    this.drawRectStroke(cx - 38, 4, 76, 9, 'rgba(62, 240, 208, 0.45)');
    this.drawText(`HDG ${String(deg).padStart(3, '0')}`, cx, 6, '#edf2f7', 'center');

    if (snap.zoneName && !snap.bossName) {
      const tod = snap.timeOfDayLabel ? ` // ${snap.timeOfDayLabel}` : '';
      this.drawText(`${snap.zoneName}${tod}`, cx, 16, '#ffd23f', 'center');
    }

    if ((snap.gateChainCount ?? 0) > 0 && !snap.bossName) {
      const gw = 76;
      const gx = Math.floor((w - gw) * 0.5);
      const gy = snap.zoneName ? 24 : 18;
      ctx.fillStyle = 'rgba(8, 22, 30, 0.85)';
      ctx.fillRect(gx, gy, gw, 8);
      this.drawRectStroke(gx, gy, gw, 8, '#3ef0d0');
      ctx.fillStyle = '#3ef0d0';
      ctx.fillRect(gx + 2, gy + 5, Math.round((gw - 4) * Math.max(0, Math.min(1, snap.gateChainTimerRatio ?? 0))), 2);
      this.drawText(`GATE CHAIN X${snap.gateChainCount}`, cx, gy + 1, '#ffd23f', 'center');
    }

    if (snap.bossName && snap.bossHpRatio !== undefined) {
      const bw = Math.min(144, w - 80);
      const bx = Math.floor((w - bw) * 0.5);
      ctx.fillStyle = 'rgba(15, 8, 12, 0.85)';
      ctx.fillRect(bx, 18, bw, 6);
      ctx.fillStyle = snap.bossStaggered ? '#ffd23f' : '#ff3b4e';
      ctx.fillRect(bx + 1, 19, Math.max(1, Math.round((bw - 2) * snap.bossHpRatio)), 4);
      this.drawRectStroke(bx, 18, bw, 6, snap.bossStaggered ? '#ffffff' : '#ff9d2e');
      if (snap.bossStaggerRatio !== undefined) {
        ctx.fillStyle = 'rgba(12, 16, 24, 0.85)';
        ctx.fillRect(bx + 8, 25, bw - 16, 2);
        ctx.fillStyle = snap.bossStaggered ? '#ffffff' : '#ffd23f';
        ctx.fillRect(bx + 8, 25, Math.round((bw - 16) * (snap.bossStaggered ? 1 : snap.bossStaggerRatio)), 2);
      }
      this.drawText(
        snap.bossStaggered ? `${snap.bossName} // ACS BREAK!` : snap.bossName,
        cx,
        29,
        snap.bossStaggered ? '#ffd23f' : '#ff9d2e',
        'center'
      );
    } else if (snap.escortHpRatio !== undefined) {
      const bw = 96;
      const bx = Math.floor((w - bw) * 0.5);
      ctx.fillStyle = 'rgba(10, 20, 24, 0.8)';
      ctx.fillRect(bx, 18, bw, 5);
      ctx.fillStyle = '#3ef0d0';
      ctx.fillRect(bx + 1, 19, Math.max(1, Math.round((bw - 2) * snap.escortHpRatio)), 3);
      this.drawText('HERON-2 HULL', cx, 25, '#3ef0d0', 'center');
    }

    // 6.5 Dynamic Style Rank & Hit Combo Counter (WuWa / Silver Palace / DMC style!)
    if ((snap.comboCount ?? 0) >= 2 && !snap.overdriveCutin) {
      const hits = snap.comboCount ?? 0;
      const rank = hits >= 28 ? 'SS' : hits >= 18 ? 'S' : hits >= 12 ? 'A' : hits >= 7 ? 'B' : hits >= 4 ? 'C' : 'D';
      const rankCol = hits >= 18 ? '#ff4cf0' : hits >= 12 ? '#ffd23f' : hits >= 7 ? '#ff9d2e' : '#3ef0d0';
      const boxW = 48;
      const boxX = w - boxW - 7;
      const boxY = 30;
      ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
      ctx.fillRect(boxX, boxY, boxW, 18);
      this.drawRectStroke(boxX, boxY, boxW, 18, rankCol);
      this.drawText(`${hits} HIT`, boxX + 4, boxY + 3, '#edf2f7', 'left');
      this.drawScaledText(rank, boxX + boxW - 4, boxY + 2, 2, rankCol, 'right');
      ctx.fillStyle = '#1b2633';
      ctx.fillRect(boxX + 3, boxY + 13, boxW - 6, 2);
      ctx.fillStyle = rankCol;
      ctx.fillRect(boxX + 3, boxY + 13, Math.round((boxW - 6) * (snap.comboTimerRatio ?? 1)), 2);
    }

    // 7. Bottom-Left Tactical Stance Pill + Squad Tag + AB/BRK/LegClass + AP / EN / 4-Weapon Ready Bars
    const panelX = 6;
    const panelY = h - 41;
    let pillX = panelX;
    if (snap.combatStance) {
      const stLabel =
        snap.combatStance === 'assault' ? 'X:ATK+' : snap.combatStance === 'mobility' ? 'X:SPD+' : 'X:DEF+';
      const stCol =
        snap.combatStance === 'assault' ? '#ff5c6c' : snap.combatStance === 'mobility' ? '#3ef0d0' : '#ffd23f';
      ctx.fillStyle = 'rgba(10, 15, 22, 0.85)';
      ctx.fillRect(pillX, panelY - 10, 34, 8);
      this.drawRectStroke(pillX, panelY - 10, 34, 8, stCol);
      this.drawText(stLabel, pillX + 17, panelY - 8, stCol, 'center');
      pillX += 36;
    }
    if (snap.squadIndex !== undefined) {
      const sqTag = `U${snap.squadIndex + 1}`;
      ctx.fillStyle = 'rgba(10, 15, 22, 0.85)';
      ctx.fillRect(pillX, panelY - 10, 14, 8);
      this.drawRectStroke(pillX, panelY - 10, 14, 8, '#3ef0d0');
      this.drawText(sqTag, pillX + 7, panelY - 8, '#3ef0d0', 'center');
      pillX += 16;
    }
    if (snap.assaultBoosting) {
      ctx.fillStyle = 'rgba(40, 26, 4, 0.9)';
      ctx.fillRect(pillX, panelY - 10, 14, 8);
      this.drawRectStroke(pillX, panelY - 10, 14, 8, '#ffd23f');
      this.drawText('AB', pillX + 7, panelY - 8, '#ffd23f', 'center');
      pillX += 16;
    } else if (snap.braking) {
      ctx.fillStyle = 'rgba(38, 12, 16, 0.9)';
      ctx.fillRect(pillX, panelY - 10, 18, 8);
      this.drawRectStroke(pillX, panelY - 10, 18, 8, '#ff5c6c');
      this.drawText('BRK', pillX + 9, panelY - 8, '#ff5c6c', 'center');
      pillX += 20;
    }
    if (snap.legClassTag) {
      const lw = snap.legClassTag.length * 4 + 4;
      ctx.fillStyle = 'rgba(10, 15, 22, 0.8)';
      ctx.fillRect(pillX, panelY - 10, lw, 8);
      this.drawRectStroke(pillX, panelY - 10, lw, 8, '#6f879e');
      this.drawText(snap.legClassTag, pillX + lw * 0.5, panelY - 8, '#b8cbe0', 'center');
    }

    ctx.fillStyle = 'rgba(10, 15, 22, 0.8)';
    ctx.fillRect(panelX, panelY, 94, 36);
    this.drawRectStroke(panelX, panelY, 94, 36, snap.enRedline ? '#ff2442' : 'rgba(255, 157, 46, 0.55)');

    const apRatio = Math.max(0, Math.min(1, snap.ap / Math.max(1, snap.maxAp)));
    const enRatio = Math.max(0, Math.min(1, snap.en / Math.max(1, snap.maxEn)));
    const apCol = apRatio < 0.3 ? '#ff3b4e' : '#3ef0d0';

    this.drawText('AP', panelX + 3, panelY + 3, apCol);
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 14, panelY + 3, 52, 5);
    ctx.fillStyle = apCol;
    ctx.fillRect(panelX + 14, panelY + 3, Math.round(52 * apRatio), 5);
    this.drawText(`${Math.ceil(snap.ap)}`, panelX + 91, panelY + 3, '#edf2f7', 'right');

    const redFlash = Boolean(snap.enRedline) && Math.floor(snap.timeSec * 16) % 2 === 0;
    const enCol = snap.enRedline ? (redFlash ? '#ffffff' : '#ff2442') : '#ff9d2e';
    this.drawText('EN', panelX + 3, panelY + 11, enCol);
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 14, panelY + 11, 52, 5);
    ctx.fillStyle = enCol;
    ctx.fillRect(panelX + 14, panelY + 11, Math.round(52 * enRatio), 5);
    if (snap.enRedline) {
      this.drawText('REDLINE', panelX + 91, panelY + 11, redFlash ? '#ffffff' : '#ff3b4e', 'right');
    } else {
      this.drawText(`${Math.round(enRatio * 100)}%`, panelX + 91, panelY + 11, '#ffd27a', 'right');
    }

    // Missile [E], Melee Blade [Q], Overdrive Ultimate [R] readiness bars
    this.drawText('E:MSL', panelX + 3, panelY + 20, snap.missileReadyRatio >= 1 ? '#ffd23f' : '#6c7c8c');
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 25, panelY + 21, 20, 3);
    ctx.fillStyle = snap.missileReadyRatio >= 1 ? '#ffd23f' : '#8a6b28';
    ctx.fillRect(panelX + 25, panelY + 21, Math.round(20 * snap.missileReadyRatio), 3);

    this.drawText('Q:BLD', panelX + 48, panelY + 20, snap.meleeReadyRatio >= 1 ? '#3ef0d0' : '#6c7c8c');
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 70, panelY + 21, 20, 3);
    ctx.fillStyle = snap.meleeReadyRatio >= 1 ? '#3ef0d0' : '#286b66';
    ctx.fillRect(panelX + 70, panelY + 21, Math.round(20 * snap.meleeReadyRatio), 3);

    const ovrRatio = snap.overdriveReadyRatio ?? 1;
    const ovrPulse = ovrRatio >= 1 && Math.floor(snap.timeSec * 6) % 2 === 0;
    this.drawText('R:ULT', panelX + 3, panelY + 28, ovrRatio >= 1 ? (ovrPulse ? '#ffffff' : '#ff4cf0') : '#6c7c8c');
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 25, panelY + 29, 65, 3);
    ctx.fillStyle = ovrRatio >= 1 ? (ovrPulse ? '#ffd23f' : '#ff4cf0') : '#692a66';
    ctx.fillRect(panelX + 25, panelY + 29, Math.round(65 * ovrRatio), 3);

    // 8. Bottom-Right Pixel Radar Minimap
    const radR = 16;
    const radCx = w - radR - 7;
    const radCy = h - radR - 7;
    ctx.fillStyle = 'rgba(10, 18, 26, 0.78)';
    ctx.fillRect(radCx - radR, radCy - radR, radR * 2 + 1, radR * 2 + 1);
    this.drawRectStroke(radCx - radR, radCy - radR, radR * 2 + 1, radR * 2 + 1, 'rgba(62, 240, 208, 0.55)');
    ctx.fillStyle = 'rgba(62, 240, 208, 0.18)';
    ctx.fillRect(radCx - radR + 1, radCy, radR * 2 - 1, 1);
    ctx.fillRect(radCx, radCy - radR + 1, 1, radR * 2 - 1);

    const cosH = Math.cos(snap.headingRad);
    const sinH = Math.sin(snap.headingRad);
    const radarRange = snap.radarRange ?? 280;
    for (const tgt of snap.targets) {
      const rx = tgt.worldDx * cosH - tgt.worldDz * sinH;
      const rz = tgt.worldDx * sinH + tgt.worldDz * cosH;
      const nx = Math.max(-1, Math.min(1, rx / radarRange));
      const nz = Math.max(-1, Math.min(1, rz / radarRange));
      const px = Math.round(radCx + nx * (radR - 2));
      const py = Math.round(radCy + nz * (radR - 2));
      ctx.fillStyle =
        tgt.isFriendly || tgt.isBase
          ? '#3ef0d0'
          : tgt.isBeacon || tgt.isCrate
            ? '#ffd23f'
            : tgt.isBoss
              ? '#ff3b4e'
              : '#ff8a3d';
      const dotSize = tgt.isBoss || tgt.isBase ? 2 : 1;
      ctx.fillRect(px, py, dotSize, dotSize);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(radCx, radCy - 1, 1, 2);
    ctx.fillRect(radCx - 1, radCy + 1, 3, 1);

    // 8.5 Overclock Perfect Dodge / Mach Boost Gate / Banner Alert
    if ((snap.overclockRatio ?? 0) > 0.02) {
      const oc = snap.overclockRatio ?? 0;
      ctx.fillStyle = `rgba(62, 240, 208, ${(oc * 0.42).toFixed(2)})`;
      ctx.fillRect(0, 0, w, 3);
      ctx.fillRect(0, h - 3, w, 3);
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w - 3, 0, 3, h);
      ctx.fillStyle = 'rgba(8, 22, 32, 0.85)';
      ctx.fillRect(cx - 56, cy - 42, 112, 11);
      this.drawRectStroke(cx - 56, cy - 42, 112, 11, '#3ef0d0');
      this.drawText('OVERCLOCK DODGE!', cx, cy - 39, '#ffd23f', 'center');
    } else if ((snap.gateBoostRatio ?? 0) > 0.02 || snap.bannerAlert) {
      const msg = snap.bannerAlert ?? 'MACH GATE BOOST // EN 100%';
      const bw = Math.min(w - 20, msg.length * 4 + 14);
      ctx.fillStyle = 'rgba(8, 18, 28, 0.84)';
      ctx.fillRect(cx - Math.floor(bw / 2), cy - 42, bw, 11);
      this.drawRectStroke(cx - Math.floor(bw / 2), cy - 42, bw, 11, '#ffd23f');
      this.drawText(msg, cx, cy - 39, '#3ef0d0', 'center');
    }

    // 9. Damage Flash Vignette (pixelated border flash)
    if (snap.damageFlash > 0.02) {
      const a = Math.min(0.65, snap.damageFlash * 0.65);
      ctx.fillStyle = `rgba(255, 42, 68, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
      ctx.fillRect(0, 0, 4, h);
      ctx.fillRect(w - 4, 0, 4, h);
    }

    // 10. GENSHIN IMPACT / WUTHERING WAVES 100% PIXEL-ART ULTIMATE CUTSCENE OVERLAY!
    if (snap.overdriveCutin) {
      this.drawOverdriveCutscene(w, h, cx, cy, snap.overdriveCutin, snap.timeSec);
    }
  }

  private drawScaledText(
    text: string,
    x: number,
    y: number,
    scale: number,
    color: string,
    align: 'left' | 'center' | 'right' = 'left'
  ): void {
    const clean = text.toUpperCase();
    const charW = 4 * scale;
    const totalW = clean.length * charW - scale;
    let cursorX = Math.round(x);
    if (align === 'center') cursorX = Math.round(x - totalW / 2);
    else if (align === 'right') cursorX = Math.round(x - totalW);
    const startY = Math.round(y);
    this.ctx.fillStyle = color;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const glyph = FONT_3X5[ch] ?? FONT_3X5[' '];
      for (let r = 0; r < glyph.length; r++) {
        const row = glyph[r];
        for (let c = 0; c < row.length; c++) {
          if (row[c] === '1') {
            this.ctx.fillRect(cursorX + c * scale, startY + r * scale, scale, scale);
          }
        }
      }
      cursorX += charW;
    }
  }

  /**
   * 100% Pixel-Art Anime Burst Cutscene Overlay (Genshin Impact / Wuthering Waves inspired!).
   * Features: sliding black cinema letterbox bars, diagonal speed slashes, dynamic pixel mecha
   * visor & wing-emblem cut-in banner, scaled pixel ultimate title, and 2-frame impact flash!
   */
  private drawOverdriveCutscene(
    w: number,
    h: number,
    cx: number,
    cy: number,
    cut: HudOverdriveCutin,
    timeSec: number
  ): void {
    const ctx = this.ctx;
    const p = Math.max(0, Math.min(1, cut.progress));
    const energy = cut.energyColor;
    const secondary = cut.secondaryColor;
    const primary = cut.primaryColor;

    // 1. Sliding Cinema Letterbox Bars (in 0..0.12, hold, slide out 0.88..1.0)
    const barAlpha = p < 0.12 ? p / 0.12 : p > 0.88 ? (1 - p) / 0.12 : 1;
    const barH = Math.round(Math.max(16, h * 0.13) * barAlpha);
    ctx.fillStyle = '#05080d';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
    if (barH > 2) {
      ctx.fillStyle = energy;
      ctx.fillRect(0, barH, w, 1);
      ctx.fillRect(0, h - barH - 1, w, 1);
    }

    // 2. Sweeping Pixel Speed-Lines & Starlight Rays (during Stage 1 & 2 charge)
    if (p < 0.72) {
      ctx.fillStyle = energy;
      for (let i = 0; i < 14; i++) {
        const seed = i * 37.3 + Math.floor(timeSec * 30) * 11;
        const ly = barH + 4 + Math.floor(((seed * 19) % Math.max(1, h - barH * 2 - 8)));
        const lx = Math.floor(((seed * 43 + p * 460) % (w + 90)) - 60);
        const len = 18 + (i % 4) * 14;
        ctx.fillRect(lx, ly, len, i % 3 === 0 ? 2 : 1);
      }
      ctx.fillStyle = secondary;
      ctx.fillRect(8, barH + 5, 10, 1);
      ctx.fillRect(8, barH + 5, 1, 8);
      ctx.fillRect(w - 18, barH + 5, 10, 1);
      ctx.fillRect(w - 9, barH + 5, 1, 8);
    }

    // 3. ANIME PIXEL CUT-IN BANNER (0.10..0.70): Slides across lower-mid with pixel mecha crest & title!
    if (p >= 0.1 && p <= 0.7) {
      const slideIn = p < 0.2 ? (p - 0.1) / 0.1 : p > 0.62 ? (0.7 - p) / 0.08 : 1;
      const clamped = Math.max(0, Math.min(1, slideIn));
      const stripH = 34;
      const stripY = h - barH - stripH - 7;
      const slideOffset = Math.round((1 - clamped) * w * 0.45);

      ctx.fillStyle = 'rgba(7, 11, 18, 0.92)';
      ctx.fillRect(0, stripY, w, stripH);
      ctx.fillStyle = energy;
      ctx.fillRect(0, stripY, w, 2);
      ctx.fillRect(0, stripY + stripH - 2, w, 2);
      ctx.fillStyle = secondary;
      ctx.fillRect(0, stripY + 3, Math.round(w * clamped), 1);

      // Left Pixel Mecha Visor & Wing Emblem Cut-In Portrait (100% crisp pixel geometry!)
      const px = 14 - slideOffset;
      const py = stripY + 4;
      ctx.fillStyle = '#0d1522';
      ctx.fillRect(px, py, 34, 26);
      this.drawRectStroke(px, py, 34, 26, energy);

      // Glowing energy wings behind mecha head
      ctx.fillStyle = energy;
      ctx.fillRect(px + 2, py + 7, 7, 3);
      ctx.fillRect(px + 4, py + 11, 5, 2);
      ctx.fillRect(px + 25, py + 7, 7, 3);
      ctx.fillRect(px + 25, py + 11, 5, 2);

      // Armored pixel mecha helmet silhouette
      ctx.fillStyle = primary;
      ctx.fillRect(px + 11, py + 5, 12, 16);
      ctx.fillRect(px + 9, py + 9, 16, 9);
      ctx.fillStyle = secondary;
      ctx.fillRect(px + 7, py + 4, 5, 2);
      ctx.fillRect(px + 22, py + 4, 5, 2);
      ctx.fillRect(px + 15, py + 3, 4, 3);

      // Blazing anime visor eyes + horizontal lens flare!
      ctx.fillStyle = '#0b1018';
      ctx.fillRect(px + 11, py + 11, 12, 4);
      ctx.fillStyle = energy;
      if (cut.coreStyle === 2) {
        ctx.fillRect(px + 14, py + 12, 6, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 16, py + 12, 2, 2);
      } else {
        ctx.fillRect(px + 12, py + 12, 4, 2);
        ctx.fillRect(px + 18, py + 12, 4, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(px + 13, py + 12, 2, 1);
        ctx.fillRect(px + 19, py + 12, 2, 1);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 5, py + 12, 24, 1);

      const tx = 56 + slideOffset;
      this.drawText(cut.subtitle, tx, stripY + 6, secondary, 'left');
      this.drawScaledText(cut.title, tx + 1, stripY + 15, 2, '#05080d', 'left');
      this.drawScaledText(cut.title, tx, stripY + 14, 2, '#ffffff', 'left');
      this.drawText('OVERDRIVE // MAX RESONANCE', w - 10, Math.max(2, barH - 8), energy, 'right');
    }

    // 4. IMPACT RELEASE FLASH FRAME (0.67..0.78) — Crisp Genshin/WuWa burst detonation flash!
    if (p >= 0.67 && p <= 0.78) {
      const fProg = (p - 0.67) / 0.11;
      const flashAlpha = fProg < 0.28 ? fProg / 0.28 : 1 - (fProg - 0.28) / 0.72;
      ctx.fillStyle = `rgba(255, 255, 255, ${(flashAlpha * 0.72).toFixed(2)})`;
      ctx.fillRect(0, barH, w, h - barH * 2);
      ctx.fillStyle = energy;
      ctx.fillRect(0, cy - 2, w, 4);
      ctx.fillRect(cx - 2, barH, 4, h - barH * 2);
    }

    // 5. Release Phase Title Stamp in bottom letterbox
    if (p > 0.68 && barH >= 10) {
      this.drawText(`>> ${cut.title} <<`, cx, h - barH + 5, '#ffd23f', 'center');
    }
  }

  private drawCockpitOverlay(w: number, h: number, cx: number, cy: number, snap: HudSnapshot): void {
    const ctx = this.ctx;
    const cp = snap.cockpit;
    const coreStyle = cp?.coreStyle ?? 0;
    const headStyle = cp?.headStyle ?? 0;
    const primary = cp?.primaryColor ?? '#dfe6ee';
    const secondary = cp?.secondaryColor ?? '#ff9d2e';
    const energy = cp?.energyColor ?? '#3ef0d0';

    // Kinetic cockpit motion: walking footsteps, weapon recoil, boost pullback, damage jolt
    const dmgShakeX = snap.damageFlash > 0.1 ? Math.round((Math.sin(snap.timeSec * 90) > 0 ? 2 : -2) * snap.damageFlash) : 0;
    const dmgShakeY = snap.damageFlash > 0.1 ? Math.round((Math.cos(snap.timeSec * 75) > 0 ? 1 : -1) * snap.damageFlash) : 0;
    const bobX = Math.round((cp?.walkBobX ?? 0) * 2.2) + dmgShakeX;
    const bobY = Math.round((cp?.walkBobY ?? 0) * 2.4) + (snap.quickBoosting ? 2 : snap.boosting ? 1 : 0) + dmgShakeY;

    // 1. PER-CORE CANOPY ARCHITECTURE (Distinct interior per equipped Core!)
    if (coreStyle === 1) {
      // === TITAN-CORE: HEAVY ARMORED BUNKER COCKPIT ===
      ctx.fillStyle = '#0e131a';
      for (let y = 0; y < h; y++) {
        const topW = Math.floor(Math.max(0, 26 - y * 0.42));
        const botW = Math.floor(Math.max(0, (y - h * 0.62) * 0.55));
        const strut = 7 + topW + botW;
        ctx.fillRect(0, y, strut, 1);
        ctx.fillRect(w - strut, y, strut, 1);
      }
      // Heavy top armored visor bulkhead
      ctx.fillRect(0, 0, w, 9);
      ctx.fillStyle = '#253140';
      ctx.fillRect(0, 9, w, 2);
      // Colored armor plate accents & pixel rivets along heavy pillars
      ctx.fillStyle = primary;
      ctx.fillRect(2, 12, 3, h - 24);
      ctx.fillRect(w - 5, 12, 3, h - 24);
      ctx.fillStyle = secondary;
      for (let y = 18; y < h - 22; y += 16) {
        ctx.fillRect(3, y, 2, 2);
        ctx.fillRect(w - 5, y, 2, 2);
      }
      // Hazard stripes at upper inner corners
      ctx.fillStyle = secondary;
      ctx.fillRect(22, 6, 8, 2);
      ctx.fillRect(w - 30, 6, 8, 2);
    } else if (coreStyle === 2) {
      // === NOVA-REACTOR: PANORAMIC 360° LINEAR MONITOR COCKPIT ===
      // Sleek minimal panoramic side bezels with glowing hex-monitor seams
      ctx.fillStyle = 'rgba(8, 16, 26, 0.72)';
      for (let y = 0; y < h; y++) {
        const edgeW = 3 + Math.floor(Math.max(0, 10 - y * 0.22)) + Math.floor(Math.max(0, (y - h * 0.78) * 0.35));
        ctx.fillRect(0, y, edgeW, 1);
        ctx.fillRect(w - edgeW, y, edgeW, 1);
      }
      // Glowing panoramic monitor seam lines (thin high-tech angled rails)
      ctx.fillStyle = energy;
      for (let y = 14; y < h - 38; y += 2) {
        const inset = 12 + Math.floor(Math.abs(y - cy) * 0.08);
        ctx.fillRect(inset, y, 1, 1);
        ctx.fillRect(w - inset - 1, y, 1, 1);
      }
      // Upper reactor monitor header
      ctx.fillStyle = '#0c1622';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillStyle = energy;
      ctx.fillRect(24, 4, 28, 1);
      ctx.fillRect(w - 52, 4, 28, 1);
    } else {
      // === AEGIS-LIGHT: SLEEK FIGHTER-JET CANOPY ===
      ctx.fillStyle = '#111822';
      for (let y = 0; y < h; y++) {
        const topInset = Math.floor(Math.max(0, 20 - y * 0.3));
        const botInset = Math.floor(Math.max(0, (y - h * 0.7) * 0.48));
        const strutW = 5 + topInset + botInset;
        ctx.fillRect(0, y, strutW, 1);
        ctx.fillRect(w - strutW, y, strutW, 1);
      }
      ctx.fillRect(0, 0, w, 5);
      // Colored canopy trim stripes
      ctx.fillStyle = '#2d3f54';
      ctx.fillRect(0, 5, w, 1);
      ctx.fillStyle = secondary;
      ctx.fillRect(2, 16, 2, 34);
      ctx.fillRect(w - 4, 16, 2, 34);
      ctx.fillStyle = energy;
      ctx.fillRect(4, 20, 1, 22);
      ctx.fillRect(w - 5, 20, 1, 22);
    }

    // 2. PER-HEAD OPTIC VISOR SIGNATURE (Top of Windshield)
    if (headStyle === 2) {
      // CYCLOPS-R: Iconic sweeping glowing Mono-Eye optical scanner!
      const scanX = cx + Math.round(Math.sin(snap.timeSec * 2.2) * 32);
      const scanY = 17;
      ctx.fillStyle = 'rgba(10, 16, 24, 0.55)';
      ctx.fillRect(cx - 42, scanY - 2, 84, 5);
      ctx.fillStyle = energy;
      ctx.fillRect(scanX - 3, scanY - 1, 7, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(scanX - 1, scanY, 3, 1);
    } else if (headStyle === 1) {
      // VALKYRIE-X: Sharp twin V-crest optic brackets
      ctx.fillStyle = secondary;
      for (let i = 0; i < 8; i++) {
        ctx.fillRect(cx - 44 - i, 12 + Math.floor(i * 0.5), 2, 1);
        ctx.fillRect(cx + 42 + i, 12 + Math.floor(i * 0.5), 2, 1);
      }
    } else if (headStyle === 3) {
      // SERAPH-PRIME: Glowing dual command crown telemetry bars
      ctx.fillStyle = energy;
      ctx.fillRect(cx - 46, 6, 3, 9);
      ctx.fillRect(cx + 43, 6, 3, 9);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 45, 7, 1, 6);
      ctx.fillRect(cx + 44, 7, 1, 6);
    }

    // 3. ARTIFICIAL HORIZON PITCH LADDER (Center Glass)
    const pitchOffset = Math.round(snap.pitchRad * 34);
    ctx.fillStyle = 'rgba(62, 240, 208, 0.32)';
    for (const step of [-16, 0, 16]) {
      const ly = cy + pitchOffset + step;
      if (ly > 24 && ly < h - 42) {
        const half = step === 0 ? 30 : 18;
        ctx.fillRect(cx - half, ly, 8, 1);
        ctx.fillRect(cx + half - 8, ly, 8, 1);
      }
    }

    // 4. INTERACTIVE PILOT DASHBOARD CONSOLE + ANIMATED LEVERS & BUTTONS (Bottom Center)
    const compact = w < 250;
    const dashW = compact ? Math.min(116, w - 44) : Math.min(182, w - 196);
    const dashH = 30;
    const dashX = Math.floor(cx - dashW * 0.5) + bobX;
    const dashY = h - dashH + bobY;

    // Angled steel cockpit console housing
    ctx.fillStyle = '#101721';
    ctx.fillRect(dashX + 4, dashY, dashW - 8, dashH);
    ctx.fillRect(dashX, dashY + 4, dashW, dashH - 4);
    // Bevel top highlight & inner console recess
    ctx.fillStyle = '#33485e';
    ctx.fillRect(dashX + 4, dashY, dashW - 8, 1);
    ctx.fillRect(dashX + 2, dashY + 2, 2, 2);
    ctx.fillRect(dashX + dashW - 4, dashY + 2, 2, 2);
    ctx.fillStyle = '#090e14';
    ctx.fillRect(dashX + 8, dashY + 4, dashW - 16, dashH - 6);

    // Frame color accent strips on dashboard shoulders
    ctx.fillStyle = primary;
    ctx.fillRect(dashX + 2, dashY + 6, 4, 10);
    ctx.fillRect(dashX + dashW - 6, dashY + 6, 4, 10);

    // Mini Live Oscilloscope / Reactor Telemetry Wave (center top of console)
    const scopeW = Math.min(54, dashW - 56);
    const scopeX = Math.floor(cx - scopeW * 0.5) + bobX;
    const scopeY = dashY + 6;
    ctx.fillStyle = '#0d1c24';
    ctx.fillRect(scopeX, scopeY, scopeW, 7);
    this.drawRectStroke(scopeX, scopeY, scopeW, 7, '#1f4552');
    const activity = snap.quickBoosting ? 3 : snap.boosting || cp?.firingPrimary ? 2.4 : 1.0;
    ctx.fillStyle = snap.ap / Math.max(1, snap.maxAp) < 0.3 ? '#ff3b4e' : energy;
    for (let sx = 1; sx < scopeW - 1; sx += 2) {
      const wave = Math.sin(snap.timeSec * (10 + activity * 5) + sx * 0.55) * activity;
      const wy = Math.max(scopeY + 1, Math.min(scopeY + 5, Math.round(scopeY + 3 + wave)));
      ctx.fillRect(scopeX + sx, wy, 1, 1);
    }

    // 5. SIX TACTILE ANIMATED CONSOLE BUTTONS (Physically depress + glow when used!)
    const buttons: Array<{ label: string; active: boolean; color: string; cover?: boolean }> = [
      { label: 'F', active: Boolean(cp?.firingPrimary), color: '#ffd23f' },
      {
        label: 'M',
        active: Boolean(cp?.missileHolding) || (cp?.missileFlash ?? 0) > 0.05,
        color: (cp?.missileFlash ?? 0) > 0.05 ? '#ffffff' : '#ff3b4e',
        cover: true,
      },
      { label: 'B', active: Boolean(cp?.meleeActive), color: energy },
      { label: 'T', active: snap.boosting, color: '#ff9d2e' },
      { label: 'Q', active: snap.quickBoosting, color: '#7cf7ff' },
      { label: 'A', active: Math.abs(cp?.altInput ?? 0) > 0.1 || snap.grounded, color: snap.grounded ? '#ffd23f' : '#3ef0d0' },
    ];

    const btnW = 10;
    const btnGap = 2;
    const totalBtnW = buttons.length * btnW + (buttons.length - 1) * btnGap;
    const btnStartX = Math.floor(cx - totalBtnW * 0.5) + bobX;
    const btnBaseY = dashY + 15;

    buttons.forEach((b, idx) => {
      const bx = btnStartX + idx * (btnW + btnGap);
      const pressOffset = b.active ? 1 : 0; // Physically presses down 1 pixel!

      // Button socket shadow
      ctx.fillStyle = '#05080d';
      ctx.fillRect(bx, btnBaseY, btnW, 10);

      // Guarded missile safety cover flips open when active!
      if (b.cover) {
        ctx.fillStyle = '#a82032';
        if (b.active) {
          // Flipped UP above button
          ctx.fillRect(bx, btnBaseY - 2, btnW, 2);
        } else {
          // Closed guard rim
          ctx.fillRect(bx, btnBaseY, btnW, 1);
        }
      }

      // Button cap (bright & sunk when pressed, raised dark steel when idle)
      ctx.fillStyle = b.active ? b.color : '#1f2d3d';
      ctx.fillRect(bx + 1, btnBaseY + 1 + pressOffset, btnW - 2, 8 - pressOffset);

      // Top highlight lip (disappears when pressed down!)
      if (!b.active) {
        ctx.fillStyle = '#48607a';
        ctx.fillRect(bx + 1, btnBaseY + 1, btnW - 2, 1);
      }

      // Status LED dot on button
      ctx.fillStyle = b.active ? '#ffffff' : '#3a4d61';
      ctx.fillRect(bx + 4, btnBaseY + 3 + pressOffset, 2, 1);
      // Button glyph
      this.drawText(b.label, bx + 4, btnBaseY + 4 + pressOffset, b.active ? '#0b1017' : '#8ea4bc');
    });

    // 6. LEFT ANIMATED THROTTLE LEVER + PILOT LEFT HAND
    if (!compact) {
      const railX = dashX + 14;
      const railTop = dashY - 6;
      const railH = 26;
      const throt = Math.max(-1, Math.min(1.4, cp?.throttle ?? 0));
      const strafeShift = Math.round((cp?.strafeX ?? 0) * 3);
      // Map throttle: -1 (bottom/back) -> +1.4 (pushed far forward/up!)
      const normT = (throt + 1) / 2.4;
      const handleY = Math.round(railTop + railH - 6 - normT * (railH - 8));
      const handleX = railX + strafeShift;

      // Slotted mechanical throttle track
      ctx.fillStyle = '#182230';
      ctx.fillRect(railX - 4, railTop, 10, railH);
      ctx.fillStyle = '#070b10';
      ctx.fillRect(railX, railTop + 2, 2, railH - 4);
      // Illuminated thrust level bar next to rail
      const fillH = Math.max(2, Math.round(normT * (railH - 4)));
      ctx.fillStyle = snap.quickBoosting ? '#7cf7ff' : snap.boosting ? '#ff9d2e' : energy;
      ctx.fillRect(railX - 3, railTop + railH - 2 - fillH, 2, fillH);

      // Lever stalk connecting base to grip
      ctx.fillStyle = '#4b5f75';
      ctx.fillRect(railX, handleY + 4, 2, Math.max(2, railTop + railH - handleY - 4));

      // Per-core Throttle Grip + Pilot Gloved Left Hand
      const gripW = coreStyle === 1 ? 16 : 14;
      const gx = handleX - Math.floor(gripW * 0.5) + 1;
      // Grip bar
      ctx.fillStyle = coreStyle === 2 ? energy : '#2d3d4f';
      ctx.fillRect(gx, handleY, gripW, 5);
      ctx.fillStyle = '#5c748f';
      ctx.fillRect(gx + 1, handleY, gripW - 2, 1);
      // Pilot gloved fingers gripping throttle (uses mech trim + energy cuff!)
      ctx.fillStyle = '#263342'; // glove dark body
      ctx.fillRect(gx + 2, handleY + 1, gripW - 4, 5);
      ctx.fillStyle = secondary; // knuckle armor accent
      ctx.fillRect(gx + 3, handleY + 2, gripW - 6, 2);
      // Wrist & forearm entering bottom-left
      ctx.fillStyle = '#1c2633';
      ctx.fillRect(gx + 3, handleY + 6, gripW - 6, Math.max(4, h - (handleY + 6)));
      ctx.fillStyle = cp?.meleeActive ? '#ffffff' : energy; // blade trigger LED on left thumb!
      ctx.fillRect(gx + gripW - 3, handleY + 1, 2, 2);

      // 7. RIGHT ANIMATED FLIGHT STICK + PILOT RIGHT HAND
      const stickBaseX = dashX + dashW - 16;
      const stickBaseY = dashY + 20;
      const recoilJolt = cp?.firingPrimary ? Math.round((Math.sin(snap.timeSec * 85) > 0 ? 1 : 0) + snap.recoilBloom * 1.6) : 0;
      const tipX = stickBaseX + Math.round((cp?.stickX ?? 0) * 6);
      const tipY = stickBaseY - 14 + Math.round((cp?.stickY ?? 0) * 5) + recoilJolt;

      // Armored gimbal socket boot
      ctx.fillStyle = '#182230';
      ctx.fillRect(stickBaseX - 6, stickBaseY - 2, 13, 8);
      ctx.fillStyle = '#090e14';
      ctx.fillRect(stickBaseX - 4, stickBaseY, 9, 4);

      // Articulated joystick shaft drawn in crisp pixel steps from base -> tip
      const shaftSteps = 8;
      ctx.fillStyle = '#4e637a';
      for (let i = 0; i <= shaftSteps; i++) {
        const sx = Math.round(stickBaseX + ((tipX - stickBaseX) * i) / shaftSteps);
        const sy = Math.round(stickBaseY + ((tipY - stickBaseY) * i) / shaftSteps);
        ctx.fillRect(sx - 1, sy, 3, 2);
      }

      // Flight stick top head (trigger + missile hat switch)
      ctx.fillStyle = '#253345';
      ctx.fillRect(tipX - 3, tipY - 5, 7, 8);
      ctx.fillStyle = '#536b85';
      ctx.fillRect(tipX - 2, tipY - 5, 5, 1);

      // Live glowing Trigger / Missile Hat LED on stick top!
      ctx.fillStyle =
        cp?.missileHolding || (cp?.missileFlash ?? 0) > 0.1
          ? '#ff3b4e'
          : cp?.firingPrimary
            ? '#ffd23f'
            : energy;
      ctx.fillRect(tipX - 1, tipY - 4, 3, 2);

      // Pilot gloved right hand gripping stick (squeezes trigger on fire!)
      ctx.fillStyle = '#263342';
      ctx.fillRect(tipX - 4, tipY - 1, 9, 7);
      ctx.fillStyle = primary;
      ctx.fillRect(tipX - 3, tipY, 7, 2);
      // Index trigger finger pulls inward while firing!
      ctx.fillStyle = cp?.firingPrimary ? '#ffd23f' : '#3e5166';
      ctx.fillRect(tipX - 4 + (cp?.firingPrimary ? 1 : 0), tipY - 2, 2, 2);
      // Right forearm cuff
      ctx.fillStyle = '#1c2633';
      ctx.fillRect(tipX - 3, tipY + 6, 7, Math.max(4, h - (tipY + 6)));
      ctx.fillStyle = secondary;
      ctx.fillRect(tipX - 3, tipY + 7, 7, 1);
    }

    // Core frame code stamped cleanly on lower bezel
    if (cp?.coreName) {
      this.drawText(`${cp.coreName}`, cx + bobX, dashY + 26, '#5c7691', 'center');
    }

    // 7.5 Low-AP Cockpit Damage Cracks & Pulsing HULL CRITICAL Warning
    const hullRatio = snap.ap / Math.max(1, snap.maxAp);
    if (hullRatio < 0.32) {
      const pulse = Math.floor(snap.timeSec * 10) % 2 === 0;
      const crackCol = pulse ? '#e6f6ff' : 'rgba(255, 59, 78, 0.9)';
      const drawCrack = (pts: Array<[number, number]>) => {
        ctx.fillStyle = crackCol;
        for (let i = 0; i < pts.length - 1; i++) {
          const [x1, y1] = pts[i];
          const [x2, y2] = pts[i + 1];
          const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
          for (let s = 0; s <= steps; s++) {
            const px = Math.round(x1 + ((x2 - x1) * s) / steps);
            const py = Math.round(y1 + ((y2 - y1) * s) / steps);
            ctx.fillRect(px, py, 1, 1);
          }
        }
      };
      // Upper-left canopy fracture
      drawCrack([
        [10, 8],
        [22, 16],
        [29, 28],
        [44, 34],
      ]);
      drawCrack([
        [22, 16],
        [36, 14],
        [48, 22],
      ]);
      // Upper-right canopy fracture (deeper when AP < 18%)
      drawCrack([
        [w - 12, 10],
        [w - 26, 20],
        [w - 34, 32],
      ]);
      if (hullRatio < 0.18) {
        drawCrack([
          [w - 26, 20],
          [w - 42, 16],
          [w - 50, 26],
        ]);
      }
      // Pulsing HULL CRITICAL alert strip
      if (pulse) {
        ctx.fillStyle = 'rgba(42, 4, 10, 0.88)';
        ctx.fillRect(cx - 32, 22, 64, 9);
        this.drawRectStroke(cx - 32, 22, 64, 9, '#ff2442');
        this.drawText('HULL CRITICAL', cx, 24, '#ffd23f', 'center');
      }
    }

    // 8. COCKPIT OPTIC BOOT-UP SCAN TRANSITION (when switching into Pilot View!)
    if (cp && cp.bootProgress < 1) {
      const p = cp.bootProgress;
      const openH = Math.floor(h * 0.5 * p);
      ctx.fillStyle = 'rgba(6, 12, 18, 0.85)';
      ctx.fillRect(0, 0, w, Math.max(0, cy - openH));
      ctx.fillRect(0, Math.min(h, cy + openH), w, Math.max(0, h - (cy + openH)));
      ctx.fillStyle = energy;
      ctx.fillRect(0, Math.max(0, cy - openH), w, 1);
      ctx.fillRect(0, Math.min(h - 1, cy + openH), w, 1);
      this.drawText(`OPTIC LINK // ${cp.headName}`, cx, cy - 14, energy, 'center');
    }
  }
}
