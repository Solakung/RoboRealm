import { InputManager } from '../engine/inputManager';

/**
 * Streamlined Genshin-style Multi-touch Mobile Controls:
 * - Floating Virtual Joystick on the left half (clean, no UP/DN clutter)
 * - Right-side Drag-Aim surface + Drag-to-Aim while holding FIRE / BOOST / MSL
 * - Merged DASH/BOOST button (Tap = Dash Dodge, Hold = Boost Flight)
 * - Compact translucent Thumb-Arc layout that never overflows phone screens
 */
export class TouchControlsUI {
  private container: HTMLElement;
  private input: InputManager;
  private stickTouchId: number | null = null;
  private stickOriginX = 0;
  private stickOriginY = 0;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private autoFireOn = false;

  constructor(container: HTMLElement, input: InputManager) {
    this.container = container;
    this.input = input;
    this.render();
  }

  public setVisible(visible: boolean): void {
    this.container.classList.toggle('hidden', !visible);
  }

  private render(): void {
    this.container.innerHTML = `
      <div id="touch-left" class="touch-left-zone"></div>
      <div id="touch-look" class="touch-look-zone"></div>

      <div id="touch-stick" class="touch-stick-zone">
        <div id="touch-knob" class="touch-stick-knob"></div>
      </div>

      <div class="touch-top-utils">
        <button id="tbtn-auto" class="touch-px-btn util-btn">AUTO</button>
        <button id="tbtn-cam" class="touch-px-btn util-btn">CAM</button>
      </div>

      <div class="touch-btn-pad">
        <button id="tbtn-up" class="touch-px-btn alt-up">UP</button>
        <button id="tbtn-over" class="touch-px-btn over">OVR</button>
        <button id="tbtn-missile" class="touch-px-btn missile">MSL</button>
        <button id="tbtn-blade" class="touch-px-btn blade">BLD</button>
        <button id="tbtn-boost" class="touch-px-btn boost">DASH</button>
        <button id="tbtn-lock" class="touch-px-btn lock">LOCK</button>
        <button id="tbtn-fire" class="touch-px-btn fire">FIRE</button>
      </div>
    `;

    const leftZone = this.container.querySelector('#touch-left') as HTMLElement;
    const stick = this.container.querySelector('#touch-stick') as HTMLElement;
    const knob = this.container.querySelector('#touch-knob') as HTMLElement;
    const lookZone = this.container.querySelector('#touch-look') as HTMLElement;

    // Floating Left Virtual Joystick
    const positionStickAt = (clientX: number, clientY: number) => {
      const w = stick.offsetWidth || 104;
      const h = stick.offsetHeight || 104;
      const pad = w * 0.5 + 8;
      const maxX = Math.max(pad, window.innerWidth * 0.44);
      const minY = Math.max(pad, window.innerHeight * 0.36);
      const cx = Math.max(pad, Math.min(maxX, clientX));
      const cy = Math.max(minY, Math.min(window.innerHeight - pad, clientY));
      this.stickOriginX = cx;
      this.stickOriginY = cy;
      stick.style.left = `${Math.round(cx - w * 0.5)}px`;
      stick.style.top = `${Math.round(cy - h * 0.5)}px`;
      stick.style.bottom = 'auto';
      stick.classList.add('active');
    };

    const updateStick = (clientX: number, clientY: number) => {
      const maxR = (stick.offsetWidth || 104) * 0.38;
      let dx = clientX - this.stickOriginX;
      let dy = clientY - this.stickOriginY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
      this.input.setTouchStick(dx / maxR, -dy / maxR);
    };

    const startStick = (e: TouchEvent) => {
      e.preventDefault();
      if (this.stickTouchId === null && e.changedTouches.length > 0) {
        const touch = e.changedTouches[0];
        this.stickTouchId = touch.identifier;
        positionStickAt(touch.clientX, touch.clientY);
        updateStick(touch.clientX, touch.clientY);
      }
    };

    const moveStick = (e: TouchEvent) => {
      if (this.stickTouchId === null) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.stickTouchId) {
          updateStick(touch.clientX, touch.clientY);
        }
      }
    };

    const resetStick = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.stickTouchId) {
          this.stickTouchId = null;
          knob.style.transform = 'translate(0px, 0px)';
          stick.style.left = '';
          stick.style.top = '';
          stick.style.bottom = '';
          stick.classList.remove('active');
          this.input.setTouchStick(0, 0);
        }
      }
    };

    leftZone.addEventListener('touchstart', startStick, { passive: false });
    leftZone.addEventListener('touchmove', moveStick, { passive: false });
    leftZone.addEventListener('touchend', resetStick);
    leftZone.addEventListener('touchcancel', resetStick);

    stick.addEventListener('touchstart', startStick, { passive: false });
    stick.addEventListener('touchmove', moveStick, { passive: false });
    stick.addEventListener('touchend', resetStick);
    stick.addEventListener('touchcancel', resetStick);

    // Right-side drag aim surface
    lookZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.lookTouchId === null && e.changedTouches.length > 0) {
        const touch = e.changedTouches[0];
        this.lookTouchId = touch.identifier;
        this.lastLookX = touch.clientX;
        this.lastLookY = touch.clientY;
      }
    }, { passive: false });

    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.lookTouchId) {
          this.input.addTouchLook(touch.clientX - this.lastLookX, touch.clientY - this.lastLookY);
          this.lastLookX = touch.clientX;
          this.lastLookY = touch.clientY;
        }
      }
    }, { passive: false });

    const endLook = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };
    lookZone.addEventListener('touchend', endLook);
    lookZone.addEventListener('touchcancel', endLook);

    // Hold buttons with optional Drag-to-Aim (FIRE / MSL / UP / DN)
    const bindHold = (id: string, key: 'fire' | 'missile' | 'up' | 'down', allowDragAim = true) => {
      const el = this.container.querySelector(`#${id}`) as HTMLElement;
      let activeTouchId: number | null = null;
      let lastX = 0;
      let lastY = 0;

      const touchDown = (e: TouchEvent) => {
        e.preventDefault();
        if (activeTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          activeTouchId = t.identifier;
          lastX = t.clientX;
          lastY = t.clientY;
        }
        el.classList.add('pressed');
        this.input.setTouchButton(key, true);
      };

      const touchMove = (e: TouchEvent) => {
        if (!allowDragAim || activeTouchId === null) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === activeTouchId) {
            this.input.addTouchLook(t.clientX - lastX, t.clientY - lastY);
            lastX = t.clientX;
            lastY = t.clientY;
          }
        }
      };

      const touchUp = (e: TouchEvent) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === activeTouchId) {
            activeTouchId = null;
            el.classList.remove('pressed');
            this.input.setTouchButton(key, false);
          }
        }
      };

      const mouseDown = (e: MouseEvent) => {
        e.preventDefault();
        el.classList.add('pressed');
        this.input.setTouchButton(key, true);
      };
      const mouseUp = (e: MouseEvent) => {
        e.preventDefault();
        el.classList.remove('pressed');
        this.input.setTouchButton(key, false);
      };

      el.addEventListener('touchstart', touchDown, { passive: false });
      el.addEventListener('touchmove', touchMove, { passive: false });
      el.addEventListener('touchend', touchUp, { passive: false });
      el.addEventListener('touchcancel', touchUp, { passive: false });
      el.addEventListener('mousedown', mouseDown);
      el.addEventListener('mouseup', mouseUp);
      el.addEventListener('mouseleave', mouseUp);
    };

    bindHold('tbtn-fire', 'fire', true);
    bindHold('tbtn-missile', 'missile', true);

    // Smart Right-Side Altitude Button: Hold = Fly Up (UP), Swipe Down >= 22px = Fast Dive (DN)!
    const upEl = this.container.querySelector('#tbtn-up') as HTMLElement;
    let upTouchId: number | null = null;
    let upStartY = 0;
    let isDiving = false;

    const setAltState = (upOn: boolean, downOn: boolean) => {
      this.input.setTouchButton('up', upOn);
      this.input.setTouchButton('down', downOn);
      isDiving = downOn;
      upEl.classList.toggle('diving', downOn);
      upEl.textContent = downOn ? 'DN' : 'UP';
    };

    upEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (upTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        upTouchId = t.identifier;
        upStartY = t.clientY;
        upEl.classList.add('pressed');
        setAltState(true, false);
      }
    }, { passive: false });

    upEl.addEventListener('touchmove', (e) => {
      if (upTouchId === null) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === upTouchId) {
          const dy = t.clientY - upStartY;
          if (!isDiving && dy > 22) {
            setAltState(false, true);
          } else if (isDiving && dy <= 14) {
            setAltState(true, false);
          }
        }
      }
    }, { passive: false });

    const endAltTouch = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === upTouchId) {
          upTouchId = null;
          upEl.classList.remove('pressed');
          setAltState(false, false);
        }
      }
    };
    upEl.addEventListener('touchend', endAltTouch, { passive: false });
    upEl.addEventListener('touchcancel', endAltTouch, { passive: false });

    let upMouseDown = false;
    upEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      upMouseDown = true;
      upStartY = e.clientY;
      upEl.classList.add('pressed');
      setAltState(true, false);
    });
    upEl.addEventListener('mousemove', (e) => {
      if (!upMouseDown) return;
      const dy = e.clientY - upStartY;
      if (!isDiving && dy > 22) setAltState(false, true);
      else if (isDiving && dy <= 14) setAltState(true, false);
    });
    const endAltMouse = (e: MouseEvent) => {
      if (!upMouseDown) return;
      e.preventDefault();
      upMouseDown = false;
      upEl.classList.remove('pressed');
      setAltState(false, false);
    };
    upEl.addEventListener('mouseup', endAltMouse);
    upEl.addEventListener('mouseleave', endAltMouse);

    // Merged DASH / BOOST Button (Genshin Sprint/Dash style: Tap = Quick Dash, Hold >= 150ms = Boost + Drag Aim!)
    const boostEl = this.container.querySelector('#tbtn-boost') as HTMLElement;
    let boostTouchId: number | null = null;
    let boostLastX = 0;
    let boostLastY = 0;
    let boostHoldTimer: number | null = null;
    let isBoostingHold = false;

    const startDashBoost = (clientX: number, clientY: number) => {
      boostEl.classList.add('pressed');
      boostLastX = clientX;
      boostLastY = clientY;
      isBoostingHold = false;
      if (boostHoldTimer !== null) window.clearTimeout(boostHoldTimer);
      boostHoldTimer = window.setTimeout(() => {
        isBoostingHold = true;
        this.input.setTouchButton('boost', true);
        boostEl.textContent = 'BST';
      }, 150);
    };

    const endDashBoost = () => {
      if (boostHoldTimer !== null) {
        window.clearTimeout(boostHoldTimer);
        boostHoldTimer = null;
      }
      boostEl.classList.remove('pressed');
      boostEl.textContent = 'DASH';
      if (isBoostingHold) {
        this.input.setTouchButton('boost', false);
        isBoostingHold = false;
      } else {
        this.input.triggerAction('quickBoost');
      }
    };

    boostEl.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (boostTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        boostTouchId = t.identifier;
        startDashBoost(t.clientX, t.clientY);
      }
    }, { passive: false });

    boostEl.addEventListener('touchmove', (e) => {
      if (boostTouchId === null) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === boostTouchId) {
          this.input.addTouchLook(t.clientX - boostLastX, t.clientY - boostLastY);
          boostLastX = t.clientX;
          boostLastY = t.clientY;
        }
      }
    }, { passive: false });

    const boostTouchUp = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === boostTouchId) {
          boostTouchId = null;
          endDashBoost();
        }
      }
    };
    boostEl.addEventListener('touchend', boostTouchUp, { passive: false });
    boostEl.addEventListener('touchcancel', boostTouchUp, { passive: false });

    let boostMouseDown = false;
    boostEl.addEventListener('mousedown', (e) => {
      e.preventDefault();
      boostMouseDown = true;
      startDashBoost(e.clientX, e.clientY);
    });
    const boostMouseUp = (e: MouseEvent) => {
      if (!boostMouseDown) return;
      e.preventDefault();
      boostMouseDown = false;
      endDashBoost();
    };
    boostEl.addEventListener('mouseup', boostMouseUp);
    boostEl.addEventListener('mouseleave', boostMouseUp);

    // Tap action buttons
    const bindTap = (id: string, action: 'melee' | 'overdrive' | 'camera' | 'lockToggle') => {
      const el = this.container.querySelector(`#${id}`) as HTMLElement;
      const trigger = (e: Event) => {
        e.preventDefault();
        el.classList.add('pressed');
        this.input.triggerAction(action);
        window.setTimeout(() => el.classList.remove('pressed'), 120);
      };
      el.addEventListener('touchstart', trigger, { passive: false });
      el.addEventListener('mousedown', trigger);
    };

    bindTap('tbtn-blade', 'melee');
    bindTap('tbtn-over', 'overdrive');
    bindTap('tbtn-cam', 'camera');
    bindTap('tbtn-lock', 'lockToggle');

    // Auto-Fire Toggle
    const autoBtn = this.container.querySelector('#tbtn-auto') as HTMLElement;
    const toggleAuto = (e: Event) => {
      e.preventDefault();
      this.autoFireOn = !this.autoFireOn;
      this.input.setAutoFire(this.autoFireOn);
      autoBtn.classList.toggle('active', this.autoFireOn);
    };
    autoBtn.addEventListener('touchstart', toggleAuto, { passive: false });
    autoBtn.addEventListener('mousedown', toggleAuto);
  }
}
