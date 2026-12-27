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
        <button id="tbtn-ab" class="touch-px-btn util-btn">AB</button>
        <button id="tbtn-tag" class="touch-px-btn util-btn">TAG</button>
        <button id="tbtn-mode" class="touch-px-btn util-btn">MODE</button>
        <button id="tbtn-auto" class="touch-px-btn util-btn">AUTO</button>
        <button id="tbtn-cam" class="touch-px-btn util-btn">CAM</button>
      </div>

      <div class="touch-btn-pad">
        <div id="touch-thruster" class="touch-thruster-rail" aria-label="Altitude Thruster Lever">
          <div class="thruster-zone-ab">AB</div>
          <div class="thruster-detent"></div>
          <div class="thruster-center-mark"></div>
          <div id="touch-thruster-fill" class="thruster-fill"></div>
          <div id="touch-thruster-knob" class="thruster-knob"><span>THR</span></div>
        </div>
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

    // Fighter-Jet / Drone Vertical Thruster Lever with Afterburner Detent Gate (0.65)!
    // - Up 0.08..0.65 => ECO Hover/Climb (0 EN drain, Cyan)
    // - Up > 0.65..1.0 => AB! Afterburner Boost Climb (drains EN, Amber/Orange)
    // - Down -0.08..-1.0 => Aerodynamic Dive (0 EN drain, Crimson)
    // - Release => Spring-returns smoothly to center (0)
    const thrusterRail = this.container.querySelector('#touch-thruster') as HTMLElement;
    const thrusterKnob = this.container.querySelector('#touch-thruster-knob') as HTMLElement;
    const thrusterFill = this.container.querySelector('#touch-thruster-fill') as HTMLElement;
    const thrusterLabel = thrusterKnob.querySelector('span') as HTMLElement;
    let thrusterTouchId: number | null = null;

    const applyThrusterVal = (rawVal: number) => {
      const clamped = Math.max(-1, Math.min(1, rawVal));
      this.input.setTouchAltitude(clamped);

      const railH = thrusterRail.clientHeight || 118;
      const halfTravel = (railH - 28) * 0.5;
      const offsetY = -clamped * halfTravel;
      thrusterKnob.style.transform = `translateY(${Math.round(offsetY)}px)`;

      // Visual fill bar from center outward
      if (clamped > 0.05) {
        thrusterFill.style.bottom = '50%';
        thrusterFill.style.top = 'auto';
        thrusterFill.style.height = `${Math.round(clamped * 46)}%`;
      } else if (clamped < -0.05) {
        thrusterFill.style.top = '50%';
        thrusterFill.style.bottom = 'auto';
        thrusterFill.style.height = `${Math.round(-clamped * 46)}%`;
      } else {
        thrusterFill.style.height = '0%';
      }

      const isAB = clamped > 0.65;
      const isEco = clamped > 0.08 && !isAB;
      const isDive = clamped < -0.08;
      thrusterRail.classList.toggle('zone-ab', isAB);
      thrusterRail.classList.toggle('zone-eco', isEco);
      thrusterRail.classList.toggle('zone-dive', isDive);

      if (isAB) thrusterLabel.textContent = 'AB!';
      else if (isEco) thrusterLabel.textContent = 'ECO';
      else if (isDive) thrusterLabel.textContent = 'DIV';
      else thrusterLabel.textContent = 'THR';
    };

    const updateThrusterFromClientY = (clientY: number) => {
      const rect = thrusterRail.getBoundingClientRect();
      const centerY = rect.top + rect.height * 0.5;
      const halfSpan = Math.max(20, (rect.height - 24) * 0.5);
      const val = (centerY - clientY) / halfSpan;
      applyThrusterVal(val);
    };

    const resetThruster = () => {
      thrusterRail.classList.remove('active');
      applyThrusterVal(0);
    };

    thrusterRail.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (thrusterTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        thrusterTouchId = t.identifier;
        thrusterRail.classList.add('active');
        updateThrusterFromClientY(t.clientY);
      }
    }, { passive: false });

    thrusterRail.addEventListener('touchmove', (e) => {
      if (thrusterTouchId === null) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === thrusterTouchId) {
          updateThrusterFromClientY(t.clientY);
        }
      }
    }, { passive: false });

    const endThrusterTouch = (e: TouchEvent) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === thrusterTouchId) {
          thrusterTouchId = null;
          resetThruster();
        }
      }
    };
    thrusterRail.addEventListener('touchend', endThrusterTouch, { passive: false });
    thrusterRail.addEventListener('touchcancel', endThrusterTouch, { passive: false });

    let thrusterMouseDown = false;
    thrusterRail.addEventListener('mousedown', (e) => {
      e.preventDefault();
      thrusterMouseDown = true;
      thrusterRail.classList.add('active');
      updateThrusterFromClientY(e.clientY);
    });
    window.addEventListener('mousemove', (e) => {
      if (!thrusterMouseDown) return;
      updateThrusterFromClientY(e.clientY);
    });
    window.addEventListener('mouseup', () => {
      if (!thrusterMouseDown) return;
      thrusterMouseDown = false;
      resetThruster();
    });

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
    const bindTap = (id: string, action: 'melee' | 'overdrive' | 'camera' | 'lockToggle' | 'modeSwitch' | 'assaultBoost' | 'squadCycle') => {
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

    bindTap('tbtn-ab', 'assaultBoost');
    bindTap('tbtn-tag', 'squadCycle');
    bindTap('tbtn-mode', 'modeSwitch');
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
