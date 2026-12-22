import { CameraMode } from '../types';

export interface HudTargetInfo {
  id: string;
  label: string;
  screenX: number; // normalized 0..1
  screenY: number; // normalized 0..1
  inFront: boolean;
  distance: number;
  hpRatio: number;
  lockCount: number;
  isBoss: boolean;
  isFriendly?: boolean;
  isBeacon?: boolean;
  isCrate?: boolean;
  isBase?: boolean;
  worldDx: number; // relative to player on XZ plane
  worldDz: number;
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
  boosting: boolean;
  quickBoosting: boolean;
  damageFlash: number; // 0..1
  hitMarkerTimer: number;
  recoilBloom: number;
  missileReadyRatio: number; // 0..1
  meleeReadyRatio: number; // 0..1
  activeLockCount: number;
  maxLocks: number;
  missileCharging: boolean;
  objectiveText: string;
  zoneName?: string;
  radarRange?: number;
  escortHpRatio?: number;
  bossName?: string;
  bossHpRatio?: number;
  targets: HudTargetInfo[];
  timeSec: number;
  kills: number;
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

    const cx = Math.floor(w * 0.5);
    const cy = Math.floor(h * 0.5);

    // 1. Speed lines when boosting
    if (snap.boosting || snap.quickBoosting) {
      ctx.fillStyle = snap.quickBoosting ? 'rgba(62, 240, 208, 0.42)' : 'rgba(255, 224, 150, 0.22)';
      const lineCount = snap.quickBoosting ? 18 : 10;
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
        const boxHalf = tgt.isBoss ? 11 : tgt.isBase ? 9 : tgt.isBeacon || tgt.isCrate ? 8 : 7;
        const col =
          tgt.isFriendly || tgt.isBase
            ? '#3ef0d0'
            : tgt.isCrate || tgt.isBeacon
              ? '#ffd23f'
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

        if (tgt.isBase || tgt.isCrate || tgt.isBeacon) {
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

        // HP bar under enemy bracket
        if (!tgt.isBeacon && !tgt.isCrate && !tgt.isBase && tgt.hpRatio < 1) {
          const bw = boxHalf * 2;
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.fillRect(tx - boxHalf, ty + boxHalf + 2, bw + 1, 2);
          ctx.fillStyle = tgt.isFriendly ? '#3ef0d0' : '#ff4757';
          ctx.fillRect(tx - boxHalf, ty + boxHalf + 2, Math.max(1, Math.round((bw + 1) * tgt.hpRatio)), 2);
        }

        // Distance readout
        this.drawText(`${Math.round(tgt.distance)}M`, tx, ty + boxHalf + 5, col, 'center');
      } else if (!tgt.isCrate || tgt.distance < 320) {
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
        const col = tgt.isFriendly || tgt.isBase ? '#3ef0d0' : tgt.isBeacon || tgt.isCrate ? '#ffd23f' : '#ff4757';
        ctx.fillStyle = col;
        ctx.fillRect(rx - 1, ry - 1, 3, 3);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(rx, ry, 1, 1);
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

    // Active multi-lock count below reticle
    if (snap.activeLockCount > 0 || snap.missileCharging) {
      this.drawText(`LOCK ${snap.activeLockCount}/${snap.maxLocks}`, cx, cy + fcsR + 4, '#ff9d2e', 'center');
    }

    // 5. Left & Right Ace-Combat Style Speed / Altitude Tapes + Stance tag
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
    this.drawText(`${Math.round(snap.altitude * 4)}`, cx + 51, cy - 2, '#3ef0d0', 'left');
    this.drawText(snap.grounded ? 'GND' : 'ALT', cx + 51, tapeY - 6, snap.grounded ? '#ffd23f' : '#8fa6bd', 'left');

    // 6. Top Compass, Sector Zone Name & Boss / Escort Bar
    const deg = ((Math.round((-snap.headingRad * 180) / Math.PI) % 360) + 360) % 360;
    ctx.fillStyle = 'rgba(10, 16, 24, 0.65)';
    ctx.fillRect(cx - 38, 4, 76, 9);
    this.drawRectStroke(cx - 38, 4, 76, 9, 'rgba(62, 240, 208, 0.45)');
    this.drawText(`HDG ${String(deg).padStart(3, '0')}`, cx, 6, '#edf2f7', 'center');

    if (snap.zoneName && !snap.bossName) {
      this.drawText(snap.zoneName, cx, 16, '#ffd23f', 'center');
    }

    if (snap.bossName && snap.bossHpRatio !== undefined) {
      const bw = Math.min(140, w - 80);
      const bx = Math.floor((w - bw) * 0.5);
      ctx.fillStyle = 'rgba(15, 8, 12, 0.8)';
      ctx.fillRect(bx, 18, bw, 6);
      ctx.fillStyle = '#ff3b4e';
      ctx.fillRect(bx + 1, 19, Math.max(1, Math.round((bw - 2) * snap.bossHpRatio)), 4);
      this.drawRectStroke(bx, 18, bw, 6, '#ff9d2e');
      this.drawText(snap.bossName, cx, 26, '#ff9d2e', 'center');
    } else if (snap.escortHpRatio !== undefined) {
      const bw = 96;
      const bx = Math.floor((w - bw) * 0.5);
      ctx.fillStyle = 'rgba(10, 20, 24, 0.8)';
      ctx.fillRect(bx, 18, bw, 5);
      ctx.fillStyle = '#3ef0d0';
      ctx.fillRect(bx + 1, 19, Math.max(1, Math.round((bw - 2) * snap.escortHpRatio)), 3);
      this.drawText('HERON-2 HULL', cx, 25, '#3ef0d0', 'center');
    }

    // 7. Bottom-Left AP / EN / Weapon Ready Bars
    const panelX = 6;
    const panelY = h - 34;
    ctx.fillStyle = 'rgba(10, 15, 22, 0.78)';
    ctx.fillRect(panelX, panelY, 92, 29);
    this.drawRectStroke(panelX, panelY, 92, 29, 'rgba(255, 157, 46, 0.55)');

    const apRatio = Math.max(0, Math.min(1, snap.ap / Math.max(1, snap.maxAp)));
    const enRatio = Math.max(0, Math.min(1, snap.en / Math.max(1, snap.maxEn)));
    const apCol = apRatio < 0.3 ? '#ff3b4e' : '#3ef0d0';

    this.drawText('AP', panelX + 3, panelY + 3, apCol);
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 14, panelY + 3, 52, 5);
    ctx.fillStyle = apCol;
    ctx.fillRect(panelX + 14, panelY + 3, Math.round(52 * apRatio), 5);
    this.drawText(`${Math.ceil(snap.ap)}`, panelX + 89, panelY + 3, '#edf2f7', 'right');

    this.drawText('EN', panelX + 3, panelY + 11, '#ff9d2e');
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 14, panelY + 11, 52, 5);
    ctx.fillStyle = '#ff9d2e';
    ctx.fillRect(panelX + 14, panelY + 11, Math.round(52 * enRatio), 5);
    this.drawText(`${Math.round(enRatio * 100)}%`, panelX + 89, panelY + 11, '#ffd27a', 'right');

    // Missile & Blade readiness micro-bars
    this.drawText('MSL', panelX + 3, panelY + 20, snap.missileReadyRatio >= 1 ? '#ffd23f' : '#6c7c8c');
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 18, panelY + 21, 24, 3);
    ctx.fillStyle = snap.missileReadyRatio >= 1 ? '#ffd23f' : '#8a6b28';
    ctx.fillRect(panelX + 18, panelY + 21, Math.round(24 * snap.missileReadyRatio), 3);

    this.drawText('BLD', panelX + 47, panelY + 20, snap.meleeReadyRatio >= 1 ? '#3ef0d0' : '#6c7c8c');
    ctx.fillStyle = '#1b2633';
    ctx.fillRect(panelX + 62, panelY + 21, 24, 3);
    ctx.fillStyle = snap.meleeReadyRatio >= 1 ? '#3ef0d0' : '#286b66';
    ctx.fillRect(panelX + 62, panelY + 21, Math.round(24 * snap.meleeReadyRatio), 3);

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

    // 9. Damage Flash Vignette (pixelated border flash)
    if (snap.damageFlash > 0.02) {
      const a = Math.min(0.65, snap.damageFlash * 0.65);
      ctx.fillStyle = `rgba(255, 42, 68, ${a.toFixed(2)})`;
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
      ctx.fillRect(0, 0, 4, h);
      ctx.fillRect(w - 4, 0, 4, h);
    }
  }

  private drawCockpitOverlay(w: number, h: number, cx: number, cy: number, snap: HudSnapshot): void {
    const ctx = this.ctx;

    // Angled heavy steel pixel canopy struts (left & right)
    ctx.fillStyle = '#111720';
    for (let y = 0; y < h; y++) {
      const topInset = Math.floor(Math.max(0, 18 - y * 0.25));
      const botInset = Math.floor(Math.max(0, (y - h * 0.72) * 0.45));
      const strutW = 4 + topInset + botInset;
      ctx.fillRect(0, y, strutW, 1);
      ctx.fillRect(w - strutW, y, strutW, 1);
    }
    // Top canopy header visor bar
    ctx.fillRect(0, 0, w, 3);
    // Bottom instrument console bezel
    ctx.fillRect(Math.floor(w * 0.28), h - 10, Math.floor(w * 0.44), 10);

    // Pixel highlight trim on canopy struts
    ctx.fillStyle = '#2c3d4f';
    ctx.fillRect(0, 3, w, 1);
    ctx.fillRect(Math.floor(w * 0.28), h - 10, Math.floor(w * 0.44), 1);

    // Glowing cockpit telemetry indicator LEDs along console
    const apLow = snap.ap / Math.max(1, snap.maxAp) < 0.35;
    ctx.fillStyle = apLow && Math.floor(snap.timeSec * 8) % 2 === 0 ? '#ff3b4e' : '#3ef0d0';
    ctx.fillRect(cx - 24, h - 6, 8, 2);
    ctx.fillStyle = snap.boosting ? '#ff9d2e' : '#32485c';
    ctx.fillRect(cx - 10, h - 6, 20, 2);
    ctx.fillStyle = '#3ef0d0';
    ctx.fillRect(cx + 16, h - 6, 8, 2);

    // Artificial Horizon Pitch Ladder in center
    const pitchOffset = Math.round(snap.pitchRad * 32);
    ctx.fillStyle = 'rgba(62, 240, 208, 0.32)';
    for (const step of [-16, 0, 16]) {
      const ly = cy + pitchOffset + step;
      if (ly > 24 && ly < h - 24) {
        const half = step === 0 ? 28 : 18;
        ctx.fillRect(cx - half, ly, 8, 1);
        ctx.fillRect(cx + half - 8, ly, 8, 1);
      }
    }
  }
}
