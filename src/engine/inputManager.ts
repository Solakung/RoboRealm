export interface InputState {
  moveX: number; // -1..1 (right positive)
  moveZ: number; // -1..1 (forward positive)
  moveY: number; // -1..1 (up positive)
  lookDeltaX: number;
  lookDeltaY: number;
  firePrimary: boolean;
  autoFireEnabled: boolean;
  missileHold: boolean;
  missileReleased: boolean;
  boostHold: boolean;
  quickBoostPressed: boolean;
  meleePressed: boolean;
  overdrivePressed: boolean;
  cameraTogglePressed: boolean;
  lockTogglePressed: boolean;
  lockSwitchDir: number; // -1 left, 0 none, 1 right
  pausePressed: boolean;
  dockPressed: boolean;
  mapTogglePressed: boolean;
  modeSwitchPressed: boolean;
  assaultBoostPressed: boolean;
  photoModePressed: boolean;
  squadSlotPressed: number; // 0 none, 1|2|3 slot
  squadCyclePressed: boolean;
}

/**
 * Unified Desktop (Keyboard + Mouse + Gamepad) & Mobile Touch input manager.
 * Supports Pointer Lock on click, fallback drag-aiming, Hard-Lock targeting,
 * and ergonomic mobile touch controls (floating stick + drag-aim buttons + auto-fire).
 */
export class InputManager {
  private keys = new Set<string>();
  private mouseFire = false;
  private mouseMissile = false;
  private prevMissile = false;
  private prevPadButtons: Record<number, boolean> = {};
  private touchMissile = false;
  private touchFire = false;
  private touchBoost = false;
  private touchUp = false;
  private touchDown = false;
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private touchMoveY = 0;
  private autoFire = false;

  private pendingLookX = 0;
  private pendingLookY = 0;
  private pendingQuickBoost = false;
  private pendingMelee = false;
  private pendingOverdrive = false;
  private pendingCamToggle = false;
  private pendingLockToggle = false;
  private pendingLockSwitch = 0;
  private pendingPause = false;
  private pendingDock = false;
  private pendingMapToggle = false;
  private pendingModeSwitch = false;
  private pendingAssaultBoost = false;
  private pendingPhotoMode = false;
  private pendingSquadSlot = 0;
  private pendingSquadCycle = false;

  private targetCanvas: HTMLElement;
  private active = false;
  private draggingMouse = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  public invertY = false;
  public sensitivity = 1.0;

  constructor(targetCanvas: HTMLElement) {
    this.targetCanvas = targetCanvas;
    this.bindEvents();
  }

  public setActive(enabled: boolean): void {
    this.active = enabled;
    if (!enabled) {
      this.keys.clear();
      this.mouseFire = false;
      this.mouseMissile = false;
      this.touchFire = false;
      this.touchMissile = false;
      this.touchBoost = false;
      this.touchUp = false;
      this.touchDown = false;
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.touchMoveY = 0;
      this.pendingLookX = 0;
      this.pendingLookY = 0;
      this.pendingLockToggle = false;
      this.pendingLockSwitch = 0;
      if (document.pointerLockElement === this.targetCanvas) {
        document.exitPointerLock?.();
      }
    }
  }

  public isPointerLocked(): boolean {
    return document.pointerLockElement === this.targetCanvas;
  }

  public requestPointerLock(): void {
    if (!this.active) return;
    if (this.targetCanvas.requestPointerLock) {
      try {
        this.targetCanvas.requestPointerLock();
      } catch {
        // Fallback to drag-aim silently
      }
    }
  }

  // Mobile Touch hooks called by TouchControls UI
  public setTouchStick(x: number, z: number): void {
    const mag = Math.hypot(x, z);
    const deadzone = 0.12;
    if (mag < deadzone) {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      return;
    }
    const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
    this.touchMoveX = Math.max(-1, Math.min(1, (x / mag) * scaled));
    this.touchMoveZ = Math.max(-1, Math.min(1, (z / mag) * scaled));
  }

  public setTouchAltitude(y: number): void {
    const dz = 0.08;
    if (Math.abs(y) < dz) {
      this.touchMoveY = 0;
      return;
    }
    const sign = y < 0 ? -1 : 1;
    const scaled = Math.min(1, (Math.abs(y) - dz) / (1 - dz));
    this.touchMoveY = sign * scaled;
  }

  public addTouchLook(dx: number, dy: number): void {
    this.pendingLookX += dx * 1.45;
    this.pendingLookY += dy * 1.45;
  }

  public setAutoFire(enabled: boolean): void {
    this.autoFire = enabled;
  }

  public isAutoFire(): boolean {
    return this.autoFire;
  }

  public setTouchButton(btn: 'fire' | 'missile' | 'boost' | 'up' | 'down', down: boolean): void {
    if (btn === 'fire') this.touchFire = down;
    else if (btn === 'missile') this.touchMissile = down;
    else if (btn === 'boost') this.touchBoost = down;
    else if (btn === 'up') this.touchUp = down;
    else if (btn === 'down') this.touchDown = down;
  }

  public triggerAction(
    action:
      | 'quickBoost'
      | 'melee'
      | 'overdrive'
      | 'camera'
      | 'lockToggle'
      | 'lockSwitchLeft'
      | 'lockSwitchRight'
      | 'pause'
      | 'dock'
      | 'map'
      | 'modeSwitch'
      | 'assaultBoost'
      | 'photoMode'
      | 'squadCycle'
  ): void {
    if (action === 'quickBoost') this.pendingQuickBoost = true;
    else if (action === 'melee') this.pendingMelee = true;
    else if (action === 'overdrive') this.pendingOverdrive = true;
    else if (action === 'camera') this.pendingCamToggle = true;
    else if (action === 'lockToggle') this.pendingLockToggle = true;
    else if (action === 'lockSwitchLeft') this.pendingLockSwitch = -1;
    else if (action === 'lockSwitchRight') this.pendingLockSwitch = 1;
    else if (action === 'pause') this.pendingPause = true;
    else if (action === 'dock') this.pendingDock = true;
    else if (action === 'map') this.pendingMapToggle = true;
    else if (action === 'modeSwitch') this.pendingModeSwitch = true;
    else if (action === 'assaultBoost') this.pendingAssaultBoost = true;
    else if (action === 'photoMode') this.pendingPhotoMode = true;
    else if (action === 'squadCycle') this.pendingSquadCycle = true;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape') {
        this.pendingPause = true;
        return;
      }
      if (!this.keys.has(e.code)) {
        if (e.code === 'KeyC') this.pendingQuickBoost = true;
        if (e.code === 'KeyQ' || e.code === 'KeyF') this.pendingMelee = true;
        if (e.code === 'KeyR') this.pendingOverdrive = true;
        if (e.code === 'KeyV') this.pendingCamToggle = true;
        if (e.code === 'KeyT' || e.code === 'Tab') this.pendingLockToggle = true;
        if (e.code === 'KeyH') this.pendingDock = true;
        if (e.code === 'KeyM') this.pendingMapToggle = true;
        if (e.code === 'KeyX') this.pendingModeSwitch = true;
        if (e.code === 'KeyZ') this.pendingAssaultBoost = true;
        if (e.code === 'KeyP') this.pendingPhotoMode = true;
        if (e.code === 'Digit1') this.pendingSquadSlot = 1;
        if (e.code === 'Digit2') this.pendingSquadSlot = 2;
        if (e.code === 'Digit3') this.pendingSquadSlot = 3;
      }
      this.keys.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.targetCanvas.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if (e.button === 0) {
        this.mouseFire = true;
        this.draggingMouse = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      } else if (e.button === 1) {
        e.preventDefault();
        this.pendingLockToggle = true;
      } else if (e.button === 2) {
        this.mouseMissile = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseFire = false;
        this.draggingMouse = false;
      } else if (e.button === 2) {
        this.mouseMissile = false;
      }
    });

    this.targetCanvas.addEventListener('contextmenu', (e) => {
      if (this.active) e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.active) return;
      if (document.pointerLockElement === this.targetCanvas) {
        this.pendingLookX += e.movementX;
        this.pendingLookY += e.movementY;
      } else if (this.draggingMouse || this.mouseMissile) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.pendingLookX += dx * 1.3;
        this.pendingLookY += dy * 1.3;
      } else {
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });
  }

  public poll(dt: number): InputState {
    let moveX = this.touchMoveX;
    let moveZ = this.touchMoveZ;
    let moveY = this.touchMoveY + (this.touchUp ? 1 : 0) - (this.touchDown ? 1 : 0);

    if (this.keys.has('KeyD')) moveX += 1;
    if (this.keys.has('KeyA')) moveX -= 1;
    if (this.keys.has('KeyW')) moveZ += 1;
    if (this.keys.has('KeyS')) moveZ -= 1;
    if (this.keys.has('Space')) moveY += 1;
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) moveY -= 1;

    // Arrow key camera fallback for laptop trackpad users
    const arrowSpeed = 420 * dt;
    if (this.keys.has('ArrowLeft')) this.pendingLookX -= arrowSpeed;
    if (this.keys.has('ArrowRight')) this.pendingLookX += arrowSpeed;
    if (this.keys.has('ArrowUp')) this.pendingLookY -= arrowSpeed;
    if (this.keys.has('ArrowDown')) this.pendingLookY += arrowSpeed;

    // Full Gamepad support (Xbox / PlayStation / Generic)
    let padFire = false;
    let padMissile = false;
    let padBoost = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads[0];
    if (gp) {
      const dz = (v: number) => (Math.abs(v) > 0.16 ? v : 0);
      const edge = (idx: number): boolean => {
        const now = Boolean(gp.buttons[idx]?.pressed);
        const fired = now && !this.prevPadButtons[idx];
        this.prevPadButtons[idx] = now;
        return fired;
      };
      moveX += dz(gp.axes[0] ?? 0);
      moveZ -= dz(gp.axes[1] ?? 0);
      this.pendingLookX += dz(gp.axes[2] ?? 0) * 650 * dt;
      this.pendingLookY += dz(gp.axes[3] ?? 0) * 520 * dt;
      if (gp.buttons[7]?.pressed) padFire = true;     // RT / R2
      if (gp.buttons[5]?.pressed) padMissile = true;  // RB / R1
      if (gp.buttons[6]?.pressed) padBoost = true;    // LT / L2
      if (gp.buttons[0]?.pressed) moveY += 1;         // A / Cross (Jump / Climb)
      if (gp.buttons[1]?.pressed) moveY -= 1;         // B / Circle (Dive / Descend)
      if (edge(2)) this.pendingMelee = true;          // X / Square (Melee Combo)
      if (edge(3)) this.pendingCamToggle = true;      // Y / Triangle (Cockpit / TPS)
      if (edge(4)) this.pendingQuickBoost = true;     // LB / L1 (Quick-Boost / Overclock Dodge)
      if (edge(8)) this.pendingMapToggle = true;      // View / Share (World Map)
      if (edge(9)) this.pendingPause = true;          // Menu / Options (Pause)
      if (edge(10)) this.pendingOverdrive = true;     // L3 (Overdrive Ultimate!)
      if (edge(11)) this.pendingLockToggle = true;    // R3 (Hard-Lock)
      if (edge(12)) this.pendingModeSwitch = true;    // D-Pad Up (Combat Stance Switch)
      if (edge(13)) this.pendingAssaultBoost = true;  // D-Pad Down (Assault Boost Cruise)
      if (edge(15)) this.pendingSquadCycle = true;    // D-Pad Right (Squad Tag-In Cycle)
    }

    const missileNow = this.mouseMissile || this.touchMissile || this.keys.has('KeyE') || padMissile;
    const missileReleased = this.prevMissile && !missileNow;
    this.prevMissile = missileNow;

    const sens = 0.0032 * this.sensitivity;
    const lookDeltaX = this.pendingLookX * sens;
    const lookDeltaY = this.pendingLookY * sens * (this.invertY ? -1 : 1);
    this.pendingLookX = 0;
    this.pendingLookY = 0;

    const state: InputState = {
      moveX: Math.max(-1, Math.min(1, moveX)),
      moveZ: Math.max(-1, Math.min(1, moveZ)),
      moveY: Math.max(-1, Math.min(1, moveY)),
      lookDeltaX,
      lookDeltaY,
      firePrimary: this.mouseFire || this.touchFire || this.keys.has('KeyJ') || padFire,
      autoFireEnabled: this.autoFire,
      missileHold: missileNow,
      missileReleased,
      boostHold: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost || padBoost,
      quickBoostPressed: this.pendingQuickBoost,
      meleePressed: this.pendingMelee,
      overdrivePressed: this.pendingOverdrive,
      cameraTogglePressed: this.pendingCamToggle,
      lockTogglePressed: this.pendingLockToggle,
      lockSwitchDir: this.pendingLockSwitch,
      pausePressed: this.pendingPause,
      dockPressed: this.pendingDock,
      mapTogglePressed: this.pendingMapToggle,
      modeSwitchPressed: this.pendingModeSwitch,
      assaultBoostPressed: this.pendingAssaultBoost,
      photoModePressed: this.pendingPhotoMode,
      squadSlotPressed: this.pendingSquadSlot,
      squadCyclePressed: this.pendingSquadCycle,
    };

    this.pendingQuickBoost = false;
    this.pendingMelee = false;
    this.pendingOverdrive = false;
    this.pendingCamToggle = false;
    this.pendingLockToggle = false;
    this.pendingLockSwitch = 0;
    this.pendingPause = false;
    this.pendingDock = false;
    this.pendingMapToggle = false;
    this.pendingModeSwitch = false;
    this.pendingAssaultBoost = false;
    this.pendingPhotoMode = false;
    this.pendingSquadSlot = 0;
    this.pendingSquadCycle = false;

    return state;
  }
}
