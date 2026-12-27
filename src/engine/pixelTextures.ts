import * as THREE from 'three';
import { PortraitId, SkyTheme } from '../types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function toPixelTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function shadeHex(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return '#' + c.getHexString();
}

function tintHex(hex: string, mixHex: string, amount: number): string {
  const c = new THREE.Color(hex);
  const m = new THREE.Color(mixHex);
  c.lerp(m, amount);
  return '#' + c.getHexString();
}

const armorTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a crisp 16x16 pixel-art mecha armor plating texture with panel seams,
 * rivets, bevel highlight, and subtle dither shading.
 */
export function getArmorPixelTexture(baseHex: string, accentHex = '#ffffff'): THREE.CanvasTexture {
  const key = `${baseHex}_${accentHex}`;
  const cached = armorTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(16, 16);
  const dark = shadeHex(baseHex, 0.58);
  const midDark = shadeHex(baseHex, 0.8);
  const light = tintHex(baseHex, '#ffffff', 0.25);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 16, 16);

  // Subtle Bayer-like dither shading along bottom-right
  ctx.fillStyle = midDark;
  for (let y = 10; y < 15; y++) {
    for (let x = 1; x < 15; x++) {
      if ((x + y) % 2 === 0) ctx.fillRect(x, y, 1, 1);
    }
  }

  // Top & left crisp pixel bevel highlight
  ctx.fillStyle = light;
  ctx.fillRect(1, 1, 13, 1);
  ctx.fillRect(1, 1, 1, 12);

  // Outer panel seam border
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 16, 1);
  ctx.fillRect(0, 15, 16, 1);
  ctx.fillRect(0, 0, 1, 16);
  ctx.fillRect(15, 0, 1, 16);

  // Diagonal tech groove & rivets
  ctx.fillRect(2, 6, 12, 1);
  ctx.fillStyle = light;
  ctx.fillRect(2, 7, 12, 1);

  // Corner pixel rivets
  ctx.fillStyle = dark;
  ctx.fillRect(2, 2, 1, 1);
  ctx.fillRect(13, 2, 1, 1);
  ctx.fillRect(2, 13, 1, 1);
  ctx.fillRect(13, 13, 1, 1);

  // Small warning/accent vent stripe
  ctx.fillStyle = accentHex;
  ctx.fillRect(10, 3, 3, 2);

  const tex = toPixelTexture(c);
  armorTexCache.set(key, tex);
  return tex;
}

/**
 * Generates a pixel-art mechanical inner-frame texture with vents and metallic cross-bracing.
 */
export function getFramePixelTexture(baseHex: string): THREE.CanvasTexture {
  const key = `frame_${baseHex}`;
  const cached = armorTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(16, 16);
  const dark = shadeHex(baseHex, 0.45);
  const light = tintHex(baseHex, '#cbd5e1', 0.25);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 16, 16);

  // Slotted radiator vents
  ctx.fillStyle = dark;
  for (let y = 2; y < 14; y += 3) {
    ctx.fillRect(2, y, 12, 1);
  }
  ctx.fillStyle = light;
  for (let y = 3; y < 14; y += 3) {
    ctx.fillRect(3, y, 10, 1);
  }
  // Border
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 16, 1);
  ctx.fillRect(0, 15, 16, 1);
  ctx.fillRect(0, 0, 1, 16);
  ctx.fillRect(15, 0, 1, 16);

  const tex = toPixelTexture(c);
  armorTexCache.set(key, tex);
  return tex;
}

/**
 * Generates a glowing pixel energy texture (visors, thrusters, energy blades).
 */
export function getEnergyPixelTexture(hex: string): THREE.CanvasTexture {
  const key = `energy_${hex}`;
  const cached = armorTexCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(8, 8);
  const bright = tintHex(hex, '#ffffff', 0.65);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 8, 8);
  ctx.fillStyle = bright;
  ctx.fillRect(1, 2, 6, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(2, 3, 4, 2);

  const tex = toPixelTexture(c);
  armorTexCache.set(key, tex);
  return tex;
}

/**
 * Generates a tiling 64x64 dithered pixel cloud-sea texture.
 */
export function createCloudSeaTexture(theme: SkyTheme): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const palettes: Record<SkyTheme, [string, string, string, string]> = {
    dawn: ['#344a63', '#526b85', '#8fa5b8', '#e6c39c'],
    storm: ['#1b2838', '#2a3d52', '#445d75', '#7691a8'],
    crimson: ['#331e2c', '#592e3b', '#9e4d47', '#eb8d52'],
    orbit: ['#0d1829', '#192b45', '#2c496e', '#5882b0'],
    colosseum: ['#26394d', '#3e5c76', '#7496b0', '#c2d8e8'],
  };
  const [c0, c1, c2, c3] = palettes[theme];

  ctx.fillStyle = c0;
  ctx.fillRect(0, 0, 64, 64);

  // Deterministic pseudo-random fluffy pixel cloud blobs
  const blobs = [
    [10, 12, 12], [28, 18, 15], [50, 10, 13], [16, 38, 16],
    [42, 44, 15], [56, 34, 11], [6, 56, 12], [32, 58, 13],
    [22, 28, 10], [48, 22, 10],
  ];

  for (const [bx, by, r] of blobs) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > r) continue;
        const px = (bx + dx + 64) % 64;
        const py = (by + dy + 64) % 64;
        const ratio = dist / r;
        if (ratio < 0.42) {
          ctx.fillStyle = c3;
          ctx.fillRect(px, py, 1, 1);
        } else if (ratio < 0.72) {
          ctx.fillStyle = (px + py) % 2 === 0 ? c2 : c3;
          ctx.fillRect(px, py, 1, 1);
        } else if (ratio < 0.92) {
          ctx.fillStyle = (px + py) % 2 === 0 ? c1 : c2;
          ctx.fillRect(px, py, 1, 1);
        } else if ((px + py) % 2 === 0) {
          ctx.fillStyle = c1;
          ctx.fillRect(px, py, 1, 1);
        }
      }
    }
  }

  return toPixelTexture(c, 18, 18);
}

/**
 * Generates a crisp 32x32 pixel megastructure tower facade texture with illuminated windows and girders.
 */
export function createStructureTexture(accentHex = '#ff9d2e'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(32, 32);
  ctx.fillStyle = '#242e3b';
  ctx.fillRect(0, 0, 32, 32);

  // Horizontal girders
  ctx.fillStyle = '#171f29';
  for (let y = 0; y < 32; y += 8) {
    ctx.fillRect(0, y, 32, 2);
  }
  // Vertical pillars
  ctx.fillRect(0, 0, 2, 32);
  ctx.fillRect(15, 0, 2, 32);
  ctx.fillRect(30, 0, 2, 32);

  // Panel highlight
  ctx.fillStyle = '#364557';
  for (let y = 2; y < 32; y += 8) {
    ctx.fillRect(2, y, 13, 1);
    ctx.fillRect(17, y, 13, 1);
  }

  // Illuminated pixel windows / beacon lights
  ctx.fillStyle = accentHex;
  const lights = [
    [4, 4], [7, 4], [10, 4], [20, 4], [26, 4],
    [5, 12], [11, 12], [19, 12], [22, 12],
    [4, 20], [8, 20], [21, 20], [25, 20],
    [6, 28], [10, 28], [24, 28],
  ];
  for (const [x, y] of lights) {
    ctx.fillRect(x, y, 2, 2);
  }

  return toPixelTexture(c, 2, 6);
}

/**
 * Generates crisp 32x32 tiling pixel-art terrain textures for sculpted 3D Open World landscapes.
 */
export function createTerrainPixelTexture(
  biome: 'grass' | 'canyon' | 'storm' | 'plaza' | 'cliff',
  repeat = 16
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(32, 32);

  if (biome === 'grass') {
    ctx.fillStyle = '#3f6e49';
    ctx.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const h = (x * 37 + y * 17 + x * y) % 19;
        if (h < 4) {
          ctx.fillStyle = '#538a56';
          ctx.fillRect(x, y, 1, 1);
        } else if (h === 5) {
          ctx.fillStyle = '#70ab63';
          ctx.fillRect(x, y, 2, 1);
        } else if (h === 12) {
          ctx.fillStyle = '#2d5239';
          ctx.fillRect(x, y, 1, 2);
        } else if (h === 18 && (x + y) % 3 === 0) {
          // Tiny wildflower/moss highlight pixel
          ctx.fillStyle = '#d4c66a';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  } else if (biome === 'canyon') {
    ctx.fillStyle = '#8c5338';
    ctx.fillRect(0, 0, 32, 32);
    // Terraced pixel sediment strata
    for (let y = 0; y < 32; y++) {
      ctx.fillStyle = y % 6 === 0 ? '#693927' : y % 6 === 1 ? '#b06d46' : '#8c5338';
      ctx.fillRect(0, y, 32, 1);
      for (let x = 0; x < 32; x++) {
        const h = (x * 23 + y * 41) % 17;
        if (h < 3) {
          ctx.fillStyle = '#c98859';
          ctx.fillRect(x, y, 2, 1);
        } else if (h === 9) {
          ctx.fillStyle = '#522c1f';
          ctx.fillRect(x, y, 2, 1);
        }
      }
    }
  } else if (biome === 'storm') {
    ctx.fillStyle = '#263747';
    ctx.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const h = (x * 29 + y * 13) % 23;
        if (h < 4) {
          ctx.fillStyle = '#384f63';
          ctx.fillRect(x, y, 2, 1);
        } else if (h === 11) {
          ctx.fillStyle = '#182430';
          ctx.fillRect(x, y, 2, 2);
        } else if (h === 22 && x % 4 === 0) {
          // Subtle glowing storm-ore mineral pixel
          ctx.fillStyle = '#3ef0d0';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  } else if (biome === 'plaza') {
    ctx.fillStyle = '#33404f';
    ctx.fillRect(0, 0, 32, 32);
    // Clean geometric industrial tile seams
    ctx.fillStyle = '#1f2933';
    for (let i = 0; i < 32; i += 8) {
      ctx.fillRect(0, i, 32, 1);
      ctx.fillRect(i, 0, 1, 32);
    }
    ctx.fillStyle = '#47596e';
    for (let y = 1; y < 32; y += 8) {
      for (let x = 1; x < 32; x += 8) {
        ctx.fillRect(x, y, 6, 1);
        ctx.fillRect(x, y, 1, 6);
      }
    }
    ctx.fillStyle = '#ff9d2e';
    ctx.fillRect(14, 14, 4, 4);
  } else {
    // cliff basalt rock
    ctx.fillStyle = '#3d4752';
    ctx.fillRect(0, 0, 32, 32);
    for (let y = 0; y < 32; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? '#2b333d' : '#4f5d6b';
      ctx.fillRect(0, y, 32, 1);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5c6b7a' : '#232a33';
      ctx.fillRect((i * 19) % 30, (i * 11) % 30, 3, 2);
    }
  }

  return toPixelTexture(c, repeat, repeat);
}

/**
 * Generates a dithered 64x128 vertical sky dome pixel texture with pixel sun/moon and clouds.
 */
export function createSkyDomeTexture(theme: SkyTheme): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const stops: Record<SkyTheme, [string, string, string, string, string]> = {
    dawn: ['#122238', '#234263', '#496e8c', '#c97e57', '#f7be74'],
    storm: ['#0b131f', '#152438', '#253c52', '#425d73', '#6b8599'],
    crimson: ['#140c1c', '#2e1629', '#6b2533', '#bf4b3b', '#f29446'],
    orbit: ['#050812', '#0b1426', '#162847', '#264673', '#4a7cb0'],
    colosseum: ['#10243d', '#1e4269', '#3b6c94', '#79a8c4', '#c5e2f0'],
  };
  const colors = stops[theme];

  // Draw crisp retro 16-bit multi-band sky gradient (clean horizontal pixel bands, no stretched checker blocks)
  const totalBands = 14;
  for (let y = 0; y < 128; y++) {
    const bandIdx = Math.floor((y / 128) * totalBands);
    const t = bandIdx / (totalBands - 1);
    const scaled = t * (colors.length - 1);
    const idx = Math.min(colors.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const col = new THREE.Color(colors[idx]).lerp(new THREE.Color(colors[idx + 1]), frac);
    ctx.fillStyle = '#' + col.getHexString();
    ctx.fillRect(0, y, 256, 1);
  }

  // Pixel stars in upper sky
  if (theme === 'orbit' || theme === 'crimson' || theme === 'dawn') {
    ctx.fillStyle = '#e2f1ff';
    for (let i = 0; i < 85; i++) {
      const sx = (i * 53 + 17) % 256;
      const sy = (i * 19 + 5) % 46;
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  // Crisp pixel sun/orb near horizon
  const sunX = 64;
  const sunY = theme === 'orbit' ? 36 : 62;
  const sunR = theme === 'orbit' ? 9 : 11;
  const sunColor = theme === 'orbit' ? '#8ce8ff' : '#fff0c2';
  const haloColor = theme === 'orbit' ? '#3876ad' : '#f7a54a';
  for (let dy = -sunR - 4; dy <= sunR + 4; dy++) {
    for (let dx = -sunR - 4; dx <= sunR + 4; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= sunR) {
        ctx.fillStyle = sunColor;
        ctx.fillRect(sunX + dx, sunY + dy, 1, 1);
      } else if (d <= sunR + 4 && (dx + dy) % 2 === 0) {
        ctx.fillStyle = haloColor;
        ctx.fillRect(sunX + dx, sunY + dy, 1, 1);
      }
    }
  }

  return toPixelTexture(c);
}

/**
 * Generates pixelated billboard sprite textures for explosions, smoke, flares, and slashes.
 */
export function createPixelParticleTexture(kind: 'explosion' | 'smoke' | 'spark' | 'ring'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(16, 16);
  ctx.clearRect(0, 0, 16, 16);

  if (kind === 'explosion') {
    const drawCircle = (cx: number, cy: number, r: number, color: string) => {
      ctx.fillStyle = color;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.hypot(x - cx, y - cy);
          if (d <= r) ctx.fillRect(x, y, 1, 1);
        }
      }
    };
    drawCircle(7.5, 7.5, 7, '#a8201a');
    drawCircle(7.5, 7.5, 5.5, '#ff6b1a');
    drawCircle(7.5, 7.5, 3.8, '#ffd23f');
    drawCircle(7.5, 7.5, 2.0, '#ffffff');
  } else if (kind === 'smoke') {
    for (let y = 1; y < 15; y++) {
      for (let x = 1; x < 15; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d < 5.5) {
          ctx.fillStyle = d < 3 ? '#dce4ed' : '#8e9eb0';
          ctx.fillRect(x, y, 1, 1);
        } else if (d < 6.8 && (x + y) % 2 === 0) {
          ctx.fillStyle = '#5e6d7d';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  } else if (kind === 'spark') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(7, 2, 2, 12);
    ctx.fillRect(2, 7, 12, 2);
    ctx.fillStyle = '#ffbe3b';
    ctx.fillRect(5, 5, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(6, 6, 4, 4);
  } else {
    // ring
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d >= 5 && d <= 7.2) {
          ctx.fillStyle = d < 6 ? '#ffffff' : '#3ef0d0';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  return toPixelTexture(c);
}

const portraitCache = new Map<PortraitId, string>();

/**
 * Procedurally renders crisp 24x24 pixel-art pilot/operator portraits for Radio & Arena UI.
 */
export function getPortraitDataUrl(id: PortraitId): string {
  const cached = portraitCache.get(id);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(24, 24);

  const bgMap: Record<PortraitId, [string, string]> = {
    iris: ['#102330', '#18364a'],
    vex: ['#241b12', '#382a1a'],
    kestrel: ['#13202e', '#1f3347'],
    redline: ['#2e1017', '#4a1923'],
    bastion: ['#1b2421', '#2b3833'],
    mirage: ['#12262b', '#1b3c45'],
    solaris: ['#2e240f', '#4a3a18'],
    archon: ['#1f0b12', '#3d101f'],
  };

  const [bg1, bg2] = bgMap[id];
  ctx.fillStyle = bg1;
  ctx.fillRect(0, 0, 24, 24);
  // Subtle scanline stripes in background
  ctx.fillStyle = bg2;
  for (let y = 0; y < 24; y += 2) {
    ctx.fillRect(0, y, 24, 1);
  }

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  if (id === 'iris') {
    // Tactical operator with cyan headset & bob hair
    px(5, 17, 14, 7, '#223344'); // jacket
    px(8, 17, 8, 7, '#141e29');  // collar
    px(9, 14, 6, 4, '#f0c4a8');  // neck
    px(6, 5, 12, 11, '#2a3d52'); // hair back
    px(8, 7, 8, 9, '#f5cfb5');   // face
    px(6, 4, 12, 4, '#395673');  // hair top
    px(7, 6, 2, 7, '#395673');   // hair left
    px(15, 6, 2, 7, '#395673');  // hair right
    px(9, 10, 2, 2, '#1a2736');  // eye L
    px(13, 10, 2, 2, '#1a2736'); // eye R
    px(10, 10, 1, 1, '#58f2e0'); // eye shine
    px(14, 10, 1, 1, '#58f2e0');
    px(11, 13, 2, 1, '#c97b6d'); // mouth
    // Headset + mic
    px(5, 8, 2, 5, '#3ef0d0');
    px(17, 8, 2, 5, '#3ef0d0');
    px(14, 13, 4, 1, '#7cf7e4');
  } else if (id === 'vex') {
    // Veteran chief mechanic with goggles & stubble
    px(4, 17, 16, 7, '#4a3520'); // coveralls
    px(8, 17, 8, 7, '#ff9d2e');  // work vest stripe
    px(9, 15, 6, 3, '#d9a482');  // neck
    px(7, 6, 10, 10, '#e3b08f'); // face
    px(7, 4, 10, 3, '#6e7b85');  // grey hair
    px(7, 13, 10, 3, '#525c63'); // beard/stubble
    px(10, 14, 4, 1, '#b87c62'); // grin
    // Amber welding goggles on forehead
    px(6, 6, 12, 3, '#2d3742');
    px(7, 7, 4, 2, '#ffae33');
    px(13, 7, 4, 2, '#ffae33');
    // Eyes
    px(9, 10, 2, 1, '#1a222b');
    px(13, 10, 2, 1, '#1a222b');
  } else if (id === 'archon') {
    // OMEGA ARCHON AI Core — glowing crimson mono-eye & angular crown
    px(4, 16, 16, 8, '#1a1e26');
    px(6, 5, 12, 12, '#282e3b');
    px(4, 3, 4, 5, '#b82538');
    px(16, 3, 4, 5, '#b82538');
    px(8, 8, 8, 5, '#0b0e14');
    px(9, 9, 6, 3, '#ff2a44');
    px(11, 10, 2, 1, '#ffffff');
    px(10, 15, 4, 2, '#ff2a44');
  } else {
    // Masked / Helmeted Ace Pilot portraits with distinct visors & trim
    const styleMap: Record<string, { helmet: string; trim: string; visor: string; suit: string }> = {
      kestrel: { helmet: '#d8e2eb', trim: '#ff9d2e', visor: '#3ef0d0', suit: '#263547' },
      redline: { helmet: '#c92a38', trim: '#f7d154', visor: '#ffea75', suit: '#3b151c' },
      bastion: { helmet: '#495e52', trim: '#9db8a2', visor: '#ff7336', suit: '#24302a' },
      mirage: { helmet: '#243a47', trim: '#3ef0d0', visor: '#7cf7ff', suit: '#16252e' },
      solaris: { helmet: '#e8b948', trim: '#fff2cc', visor: '#32d9ff', suit: '#3d3017' },
    };
    const st = styleMap[id] ?? styleMap.kestrel;
    px(4, 17, 16, 7, st.suit);
    px(6, 17, 12, 2, st.trim);
    px(6, 5, 12, 12, st.helmet);
    px(8, 4, 8, 2, st.helmet);
    px(11, 4, 2, 4, st.trim);   // crest
    px(7, 9, 10, 4, '#0f1621');  // visor recess
    px(8, 10, 8, 2, st.visor);   // glowing visor
    px(9, 10, 3, 1, '#ffffff');  // visor glint
    px(8, 14, 8, 3, '#2d3745');  // respirator mask
    px(10, 15, 4, 1, st.trim);
  }

  // Pixel border
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 23, 23);

  const url = c.toDataURL('image/png');
  portraitCache.set(id, url);
  return url;
}
