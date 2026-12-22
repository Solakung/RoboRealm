import { MissionDefinition, RivalProfile } from '../types';

export const RIVAL_PROFILES: Record<string, RivalProfile> = {
  redline: {
    id: 'redline',
    callsign: 'REDLINE',
    frameName: 'CRIMSON DART',
    portrait: 'redline',
    rank: 'RANK D',
    ap: 920,
    speed: 62,
    aggressiveness: 0.72,
    missileCount: 4,
    loadout: {
      headStyle: 1,
      coreStyle: 0,
      armsStyle: 2,
      legsStyle: 1,
      wingsStyle: 0,
      colors: { primary: '#c92e3d', secondary: '#f2c14e', frame: '#241b21', energy: '#ffe169' },
    },
    introQuote: {
      th: 'เรดไลน์: "หุ่นรับจ้างหน้าใหม่งั้นเรอะ? มาดูกันว่าจะตามความเร็วฉันทันสักกี่วินาที!"',
      en: 'REDLINE: "Fresh mercenary frame? Let us see how many seconds you keep up with my burn!"',
    },
    lowHpQuote: {
      th: 'เรดไลน์: "ชิ... ไอพ่นหลักเสียหาย! แกคุมหุ่นระดับนี้ได้ยังไงเนี่ย?!"',
      en: 'REDLINE: "Tch... main verniers clipped! Who trained a freelancer to fly like this?!"',
    },
    defeatQuote: {
      th: 'เรดไลน์: "เครื่องยนต์ดับ... ฝากไว้ก่อนเถอะเคสเทรล!"',
      en: 'REDLINE: "Thrusters dead... You win this airspace, Kestrel!"',
    },
  },
  bastion: {
    id: 'bastion',
    callsign: 'BASTION-IV',
    frameName: 'IRON AEGIS',
    portrait: 'bastion',
    rank: 'RANK C',
    ap: 1450,
    speed: 44,
    aggressiveness: 0.68,
    missileCount: 6,
    loadout: {
      headStyle: 2,
      coreStyle: 1,
      armsStyle: 1,
      legsStyle: 2,
      wingsStyle: 2,
      colors: { primary: '#495e52', secondary: '#a8b89d', frame: '#1e2622', energy: '#ff7b36' },
    },
    introQuote: {
      th: 'แบสเชียน-4: "ปราการเหล็กแห่งสเตรตัมเปิดระบบยิงแล้ว เตรียมรับห่ามิสไซล์ได้เลย"',
      en: 'BASTION-IV: "Stratum heavy wall online. Brace for full salvo impact."',
    },
    lowHpQuote: {
      th: 'แบสเชียน-4: "เกราะชั้นนอกทะลุ... ไม่เลวเลยนี่นักบินวาลคีรี!"',
      en: 'BASTION-IV: "Outer plating breached... Impressive firepower, Valkyrie!"',
    },
    defeatQuote: {
      th: 'แบสเชียน-4: "ป้อมปราการพ่ายแล้ว... เป็นการดวลที่ยอดเยี่ยม"',
      en: 'BASTION-IV: "The fortress falls... A worthy sortie."',
    },
  },
  mirage: {
    id: 'mirage',
    callsign: 'MIRAGE',
    frameName: 'PHANTOM LOOM',
    portrait: 'mirage',
    rank: 'RANK B',
    ap: 1220,
    speed: 74,
    aggressiveness: 0.85,
    missileCount: 6,
    loadout: {
      headStyle: 3,
      coreStyle: 2,
      armsStyle: 2,
      legsStyle: 1,
      wingsStyle: 3,
      colors: { primary: '#223845', secondary: '#3ef0d0', frame: '#121b24', energy: '#7cf7ff' },
    },
    introQuote: {
      th: 'มิราจ: "เรดาร์ของแกจับได้แค่เงาลวงตาเท่านั้นแหละ คู่แข่งเอ๋ย..."',
      en: 'MIRAGE: "Your FCS is only chasing afterimages, mercenary..."',
    },
    lowHpQuote: {
      th: 'มิราจ: "อ่านทางแดชฉันออกงั้นเหรอ?! น่าสนใจขึ้นแล้วสิ!"',
      en: 'MIRAGE: "You read my quick-boost vector?! Now this gets interesting!"',
    },
    defeatQuote: {
      th: 'มิราจ: "ม่านหมอกจางลงแล้ว... ฉันยอมรับฝีมือแก"',
      en: 'MIRAGE: "The illusion breaks... You truly own the sky."',
    },
  },
  solaris: {
    id: 'solaris',
    callsign: 'SOLARIS',
    frameName: 'GILDED SERAPH',
    portrait: 'solaris',
    rank: 'RANK A',
    ap: 1620,
    speed: 78,
    aggressiveness: 0.92,
    missileCount: 8,
    loadout: {
      headStyle: 3,
      coreStyle: 2,
      armsStyle: 2,
      legsStyle: 1,
      wingsStyle: 1,
      colors: { primary: '#e3b341', secondary: '#fff1c9', frame: '#2e2920', energy: '#4ce8ff' },
    },
    introQuote: {
      th: 'โซลาริส: "ในฐานะแชมป์เปี้ยนแห่งท้องฟ้า ขอทดสอบปีกวาลคีรีของแกหน่อย!"',
      en: 'SOLARIS: "As Stratum Sky Champion, allow me to test those Valkyrie wings!"',
    },
    lowHpQuote: {
      th: 'โซลาริส: "ความเร็วระดับนี้... แกคือเอซตัวจริงแห่งยุคนี้สินะ!"',
      en: 'SOLARIS: "This speed... You really are the ace of this era!"',
    },
    defeatQuote: {
      th: 'โซลาริส: "มงกุฎแห่งอารีน่าเป็นของแกแล้ว เคสเทรล!"',
      en: 'SOLARIS: "The Arena crown is yours, Kestrel!"',
    },
  },
  archon_ace: {
    id: 'archon_ace',
    callsign: 'ZERO-SHADOW',
    frameName: 'ARCHON REPLICA',
    portrait: 'archon',
    rank: 'RANK S',
    ap: 1950,
    speed: 84,
    aggressiveness: 1.0,
    missileCount: 10,
    loadout: {
      headStyle: 1,
      coreStyle: 2,
      armsStyle: 1,
      legsStyle: 1,
      wingsStyle: 1,
      colors: { primary: '#1e222b', secondary: '#d9293e', frame: '#0d1017', energy: '#ff2442' },
    },
    introQuote: {
      th: 'ซีโร่-ชาโดว์: "[PROTOCOL ZERO: เริ่มการจำลองรบระดับสูงสุด ตรวจพบเป้าหมาย เคสเทรล]"',
      en: 'ZERO-SHADOW: "[PROTOCOL ZERO: Apex combat simulation active. Target: KESTREL.]"',
    },
    lowHpQuote: {
      th: 'ซีโร่-ชาโดว์: "[คำเตือน: เตาปฏิกรณ์เกินพิกัด ปลดล็อกลิมิตเตอร์ทั้งหมด]"',
      en: 'ZERO-SHADOW: "[WARNING: Output exceeding limits. Disengaging all safeties.]"',
    },
    defeatQuote: {
      th: 'ซีโร่-ชาโดว์: "[บันทึกข้อมูลการรบเสร็จสิ้น... มนุษย์ยังคงเหนือความคาดหมาย]"',
      en: 'ZERO-SHADOW: "[Combat log archived... Human pilot exceeds projections.]"',
    },
  },
};

export const CAMPAIGN_MISSIONS: MissionDefinition[] = [
  {
    id: 'm01_sortie',
    code: 'OP-01',
    mode: 'campaign',
    title: { th: 'ปฐมบทเหนือทะเลเมฆ', en: 'FIRST SORTIE: CLOUDLINE' },
    subtitle: { th: 'ภารกิจกวาดล้างโดรนลาดตระเวน', en: 'ARCHON DRONE EXTERMINATION' },
    objectiveType: 'exterminate',
    objectiveLabel: { th: 'ทำลายฝูงโดรนอาร์คอนทั้งหมด', en: 'DESTROY ALL ARCHON DRONES' },
    briefing: {
      th: 'ฝูงหุ่นยนต์อัตโนมัติ "อาร์คอน" โผล่ขึ้นมาจากใต้ทะเลเมฆและกำลังบุกหอคอยสกายสไปร์-4 เคสเทรล นำเครื่องวาลคีรีออกสกัดกั้น ทดสอบระบบบูสและมิสไซล์ล็อกหลายเป้าให้เต็มที่!',
      en: 'Autonomous "Archon" drones have surfaced from beneath the Cloud Sea around Sky-Spire 4. Launch your Valkyrie-Frame, intercept all hostiles, and unleash multi-lock missile barrages.',
    },
    sky: 'dawn',
    reward: 1100,
    unlockPartId: 'head_valkyrie',
    parTimeSec: 85,
    introRadio: [
      {
        speaker: 'IRIS // AEGIS-7',
        portrait: 'iris',
        text: {
          th: 'ปล่อยตัวสำเร็จ เคสเทรล! ตรวจพบโดรนอาร์คอนข้างหน้า กดค้างปุ่มมิสไซล์เพื่อล็อกหลายเป้าพร้อมกันได้เลย',
          en: 'Launch confirmed, Kestrel! Archon drones dead ahead. Hold Missile to multi-lock and sweep the sky.',
        },
        duration: 5.5,
      },
    ],
    waves: [
      {
        trigger: 'start',
        spawns: [
          { type: 'drone', count: 5, distance: 155, altitude: 65, spread: 70 },
        ],
      },
      {
        trigger: 'clear_prev',
        radio: {
          speaker: 'IRIS // AEGIS-7',
          portrait: 'iris',
          text: {
            th: 'ระวัง! ตรวจพบฝูงเครื่องสกัดกั้นความเร็วสูงกำลังพุ่งเข้ามาจากขอบฟ้า ใช้ Quick-Boost หลบกระสุนให้ดี',
            en: 'Heads up! Fast Interceptors diving in from the horizon. Use Quick-Boost to evade incoming volleys.',
          },
          duration: 5,
        },
        spawns: [
          { type: 'drone', count: 4, distance: 185, altitude: 85, spread: 90 },
          { type: 'interceptor', count: 2, distance: 205, altitude: 110, spread: 80 },
        ],
      },
    ],
    victoryRadio: {
      speaker: 'IRIS // AEGIS-7',
      portrait: 'iris',
      text: {
        th: 'เคลียร์น่านฟ้าเรียบร้อย! ฝีมือเฉียบขาดเหมือนเดิม เคสเทรล กำลังส่งเครดิตเข้าบัญชีโรงเก็บ',
        en: 'Airspace clear! Sharp flying as always, Kestrel. Transferring sortie credits to your Hangar.',
      },
    },
  },
  {
    id: 'm02_recon',
    code: 'OP-02',
    mode: 'campaign',
    title: { th: 'สัญญาณลับในม่านหมอก', en: 'CLOUDLINE RECON' },
    subtitle: { th: 'ภารกิจสำรวจ & กู้คืนบีคอนสัญญาณ', en: 'SIGNAL BEACON EXPLORATION' },
    objectiveType: 'recon',
    objectiveLabel: { th: 'บินเข้าใกล้เพื่อสแกนบีคอน 4 จุด และเคลียร์ศัตรู', en: 'SCAN 4 RELAY BEACONS & CLEAR AMBUSH' },
    briefing: {
      th: 'สถานีตรวจการณ์ในเขตพายุขาดการติดต่อไปพร้อมสัญญาณลึกลับที่เรียกว่า "โปรโตคอลซีโร่" บินสำรวจเข้าใกล้บีคอนทั้ง 4 จุดเพื่อดาวน์โหลดข้อมูลและกำจัดหน่วยซุ่มโจมตี',
      en: 'Storm-sector relays went dark after broadcasting a "Protocol Zero" cipher. Fly close to all 4 floating Relay Beacons to capture telemetry and eliminate ambush squads.',
    },
    sky: 'storm',
    reward: 1450,
    unlockPartId: 'wpn_gatling',
    beaconCount: 4,
    parTimeSec: 110,
    introRadio: [
      {
        speaker: 'IRIS // AEGIS-7',
        portrait: 'iris',
        text: {
          th: 'มาร์กตำแหน่งบีคอนสีทองทั้ง 4 จุดบนเรดาร์แล้ว บินโฉบเข้าใกล้ในระยะ 28 เมตรเพื่อสแกนข้อมูลได้เลย',
          en: 'All 4 golden Relay Beacons marked on HUD. Fly within 28 meters of each beacon to capture the signal.',
        },
        duration: 5.5,
      },
    ],
    waves: [
      {
        trigger: 'start',
        spawns: [
          { type: 'drone', count: 4, distance: 170, altitude: 70, spread: 130 },
          { type: 'interceptor', count: 2, distance: 200, altitude: 105, spread: 110 },
        ],
      },
      {
        trigger: 'beacons_half',
        radio: {
          speaker: 'IRIS // AEGIS-7',
          portrait: 'iris',
          text: {
            th: 'ได้ข้อมูลครึ่งทางแล้ว! แต่สัญญาณไปปลุกเรือคอร์เวตต์ติดมิสไซล์ของพวกมันขึ้นมาด้วย ระวังตัว!',
            en: 'Half the beacons scanned! Warning — your scan woke up an Archon Missile Corvette!',
          },
          duration: 5,
        },
        spawns: [
          { type: 'corvette', count: 1, distance: 210, altitude: 95, spread: 40 },
          { type: 'drone', count: 3, distance: 165, altitude: 80, spread: 80 },
        ],
      },
    ],
    victoryRadio: {
      speaker: 'IRIS // AEGIS-7',
      portrait: 'iris',
      text: {
        th: 'ดาวน์โหลดข้อมูลครบถ้วน! สัญญาณโปรโตคอลซีโร่มาจากวงแหวนวงโคจรด้านบนจริง ๆ ด้วย...',
        en: 'Full telemetry captured! Protocol Zero is definitely broadcasting from the Orbital Ring above...',
      },
    },
  },
  {
    id: 'm03_redline',
    code: 'OP-03',
    mode: 'campaign',
    title: { th: 'เส้นขอบฟ้าสีเพลิง', en: 'RED HORIZON' },
    subtitle: { th: 'ปะทะนักบินคู่ปรับ REDLINE', en: 'ACE INTERCEPT // REDLINE' },
    objectiveType: 'duel',
    objectiveLabel: { th: 'สกัดกั้นและเอาชนะนักบินเอซ REDLINE', en: 'DEFEAT ROGUE ACE REDLINE' },
    briefing: {
      th: 'นักบินรับจ้างแปรพักตร์โค้ดเนม "เรดไลน์" ถูกจ้างมาดักสกัดข้อมูลที่เราเพิ่งกู้มาได้ เผชิญหน้ากับหุ่นความเร็วสูง Crimson Dart กลางท้องฟ้ายามอัสดง!',
      en: 'Turncoat ace pilot "REDLINE" has intercepted our return corridor in his high-speed Crimson Dart frame. Engage him and his wingmen above the sunset cloudline!',
    },
    sky: 'crimson',
    reward: 1850,
    unlockPartId: 'msl_micro12',
    parTimeSec: 105,
    introRadio: [
      {
        speaker: 'REDLINE',
        portrait: 'redline',
        text: {
          th: 'หุ่นรับจ้างหน้าใหม่งั้นเรอะ? ส่งข้อมูลโปรโตคอลซีโร่มา แล้วฉันจะไว้ชีวิตเครื่องแก!',
          en: 'Fresh mercenary frame? Hand over the Protocol Zero cipher and I might spare your chassis!',
        },
        duration: 5,
      },
      {
        speaker: 'IRIS // AEGIS-7',
        portrait: 'iris',
        text: {
          th: 'ยืนยันเป้าหมาย! หุ่นวาลคีรีดัดแปลง "Crimson Dart" ความเร็วสูงมาก ใช้ดาบพุ่งฟันหรือมิสไซล์ดักทางเอา!',
          en: 'Target confirmed — custom Valkyrie "Crimson Dart"! High agility; trap him with multi-locks or Dash Blade!',
        },
        duration: 5,
      },
    ],
    waves: [
      {
        trigger: 'start',
        spawns: [
          { type: 'rival', count: 1, distance: 170, altitude: 95, rivalId: 'redline', name: 'REDLINE' },
          { type: 'interceptor', count: 2, distance: 195, altitude: 85, spread: 90 },
        ],
      },
    ],
    victoryRadio: {
      speaker: 'VEX // HANGAR',
      portrait: 'vex',
      text: {
        th: 'ฮ่า ๆ สอยเรดไลน์ร่วงเลยเรอะ?! ฉันแงะแบบแปลนฝูงไมโครมิสไซล์ ITANO-12 จากซากมันมาให้แล้ว!',
        en: 'Haha, you actually clipped Redline?! Salvaged his ITANO-12 Micro-Missile pod blueprint for you!',
      },
    },
  },
  {
    id: 'm04_convoy',
    code: 'OP-04',
    mode: 'campaign',
    title: { th: 'คุ้มกันยานลำเลียง HERON-2', en: 'AEGIS CONVOY' },
    subtitle: { th: 'ภารกิจคุ้มกัน (ระบบเกราะเสริมไม่กดดัน)', en: 'LOW-STRESS SKY ESCORT' },
    objectiveType: 'escort',
    objectiveLabel: { th: 'คุ้มกันยาน HERON-2 และทำลายกองเรือโจมตี', en: 'PROTECT HERON-2 & DESTROY RAIDERS' },
    briefing: {
      th: 'ยานลำเลียงเกราะหนัก "เฮรอน-2" กำลังขนส่งแกนพลังงานฝ่าแนวรบ เกราะของเฮรอน-2 หนาพิเศษและมีระบบฟื้นฟูตัวเอง ดังนั้นลุยสกัดกั้นฝูงคอร์เวตต์ศัตรูได้อย่างเต็มที่!',
      en: 'Heavy sky-transport "HERON-2" is carrying reactor cores across the breach. Its reinforced hull slowly auto-repairs, letting you go all-out against enemy missile corvettes!',
    },
    sky: 'dawn',
    reward: 2100,
    unlockPartId: 'wings_seraph',
    escortHp: 2200,
    parTimeSec: 120,
    introRadio: [
      {
        speaker: 'IRIS // AEGIS-7',
        portrait: 'iris',
        text: {
          th: 'เฮรอน-2 เข้าสู่เขตน่านฟ้าแล้ว เกราะยานแข็งแกร่งมาก ไม่ต้องห่วง แค่รีบสอยเรือคอร์เวตต์ศัตรูให้หมด!',
          en: 'Heron-2 is on approach. Her armor is tough with auto-repair — focus on tearing down those Corvettes!',
        },
        duration: 5.5,
      },
    ],
    waves: [
      {
        trigger: 'start',
        spawns: [
          { type: 'corvette', count: 1, distance: 185, altitude: 85, spread: 40 },
          { type: 'drone', count: 5, distance: 165, altitude: 75, spread: 95 },
        ],
      },
      {
        trigger: 'clear_prev',
        radio: {
          speaker: 'IRIS // AEGIS-7',
          portrait: 'iris',
          text: {
            th: 'ระลอกสองมาแล้ว! คอร์เวตต์ 2 ลำพร้อมฝูงเครื่องสกัดกั้น ปกป้องเส้นทางบินไว้!',
            en: 'Second wave inbound! Two heavy Corvettes with Interceptor escorts — keep the corridor clear!',
          },
          duration: 5,
        },
        spawns: [
          { type: 'corvette', count: 2, distance: 215, altitude: 95, spread: 110 },
          { type: 'interceptor', count: 3, distance: 195, altitude: 115, spread: 100 },
        ],
      },
    ],
    victoryRadio: {
      speaker: 'IRIS // AEGIS-7',
      portrait: 'iris',
      text: {
        th: 'เฮรอน-2 ผ่านแนวป้องกันอย่างปลอดภัย! ทางกองบัญชาการอนุมัติปีกพลังงาน SERAPH-6 ให้เครื่องของคุณแล้ว',
        en: 'Heron-2 cleared the corridor safely! Command has authorized the SERAPH-6 energy wings for your frame.',
      },
    },
  },
  {
    id: 'm05_breach',
    code: 'OP-05',
    mode: 'campaign',
    title: { th: 'ทะลวงแนวลิฟต์วงโคจร', en: 'ORBITAL BREACH' },
    subtitle: { th: 'ทำลายป้อมปราการ & ดวลเอซ MIRAGE', en: 'FORTRESS ASSAULT // MIRAGE' },
    objectiveType: 'exterminate',
    objectiveLabel: { th: 'ทำลายป้อมปืนวงโคจรและเอาชนะ MIRAGE', en: 'DESTROY ORBITAL TURRETS & MIRAGE' },
    briefing: {
      th: 'เราบุกมาถึงฐานลิฟต์วงโคจรแล้ว! ทำลายป้อมปืนป้องกันทางอากาศขนาดยักษ์เพื่อเปิดทางขึ้นสู่วงแหวนอวกาศ แต่ระวังหน่วยองครักษ์เงา "มิราจ" ที่เฝ้าเส้นทางนี้ไว้',
      en: 'We have reached the Orbital Elevator perimeter! Smash the heavy defense turret platforms to open the ascent path, and defeat the phantom guardian ace "MIRAGE".',
    },
    sky: 'orbit',
    reward: 2500,
    unlockPartId: 'wpn_rail',
    parTimeSec: 135,
    introRadio: [
      {
        speaker: 'IRIS // AEGIS-7',
        portrait: 'iris',
        text: {
          th: 'เข้าสู่เขตชั้นบรรยากาศบนแล้ว ป้อมปืนวงโคจร 3 ฐานกำลังล็อกเป้าเรา ถล่มให้ราบเลย เคสเทรล!',
          en: 'Entering upper stratosphere. Three Orbital Turret Platforms locking on — tear them apart, Kestrel!',
        },
        duration: 5,
      },
    ],
    waves: [
      {
        trigger: 'start',
        spawns: [
          { type: 'turret', count: 3, distance: 175, altitude: 68, spread: 140 },
          { type: 'interceptor', count: 3, distance: 190, altitude: 105, spread: 100 },
        ],
      },
      {
        trigger: 'clear_prev',
        radio: {
          speaker: 'MIRAGE',
          portrait: 'mirage',
          text: {
            th: 'มาได้ไกลถึงลิฟต์วงโคจรเลยเหรอ... แต่น่านฟ้าเหนือจุดนี้จะเป็นสุสานของแก!',
            en: 'You actually breached the elevator perimeter... The upper sky ends here for you!',
          },
          duration: 5.5,
        },
        spawns: [
          { type: 'rival', count: 1, distance: 185, altitude: 115, rivalId: 'mirage', name: 'MIRAGE' },
          { type: 'drone', count: 4, distance: 170, altitude: 90, spread: 90 },
        ],
      },
    ],
    victoryRadio: {
      speaker: 'IRIS // AEGIS-7',
      portrait: 'iris',
      text: {
        th: 'แนวป้องกันแตกแล้ว! ข้างบนคือใจกลางวงแหวนวงโคจร... ที่ตั้งของต้นกำเนิดโปรโตคอลซีโร่!',
        en: 'Perimeter breached! Straight above lies the Orbital Ring core... the source of Protocol Zero!',
      },
    },
  },
  {
    id: 'm06_omega',
    code: 'OP-06',
    mode: 'campaign',
    title: { th: 'โปรโตคอลซีโร่ // ZERO-WING', en: 'PROTOCOL ZERO // FINAL BOSS' },
    subtitle: { th: 'ศึกตัดสินเหนือวงแหวนวงโคจร', en: 'OMEGA ARCHON BOSS BATTLE' },
    objectiveType: 'boss',
    objectiveLabel: { th: 'ทำลายหุ่นรบยักษ์ OMEGA ARCHON // ZERO-WING', en: 'DESTROY OMEGA ARCHON // ZERO-WING' },
    briefing: {
      th: 'ศึกสุดท้ายแห่งปฏิบัติการ Cloudline! หุ่นรบอัตโนมัติระดับตำนาน "OMEGA ARCHON // ZERO-WING" ตื่นขึ้นเต็มกำลังเหนือวงแหวนอวกาศ ปรับแต่ง TUNE ให้พร้อม แล้วปิดฉากโปรโตคอลซีโร่ให้สิ้นซาก!',
      en: 'Final Operation! The colossal autonomous super-frame "OMEGA ARCHON // ZERO-WING" has awakened atop the Orbital Ring. Perfect your TUNE build and end Protocol Zero forever!',
    },
    sky: 'orbit',
    reward: 4000,
    unlockPartId: 'mel_great',
    parTimeSec: 150,
    introRadio: [
      {
        speaker: 'OMEGA ARCHON',
        portrait: 'archon',
        text: {
          th: '[PROTOCOL ZERO // ยืนยันผู้บุกรุก KESTREL — เริ่มการกวาดล้างท้องฟ้า]',
          en: '[PROTOCOL ZERO // INTRUDER KESTREL IDENTIFIED — COMMENCING SKY PURGE]',
        },
        duration: 5.5,
      },
      {
        speaker: 'IRIS // AEGIS-7',
        portrait: 'iris',
        text: {
          th: 'พลังงานมหาศาลมาก! หลบห่ามิสไซล์ของมันด้วย Quick-Boost แล้วสวนกลับด้วยทุกอย่างที่เรามีเลย เคสเทรล!',
          en: 'Massive output spike! Dodge its missile curtains with Quick-Boost and hit it with everything you have!',
        },
        duration: 5.5,
      },
    ],
    waves: [
      {
        trigger: 'start',
        spawns: [
          { type: 'boss_archon', count: 1, distance: 210, altitude: 115, name: 'OMEGA ARCHON // ZERO-WING' },
          { type: 'drone', count: 3, distance: 175, altitude: 90, spread: 110 },
        ],
      },
    ],
    victoryRadio: {
      speaker: 'IRIS // AEGIS-7',
      portrait: 'iris',
      text: {
        th: 'โอเมก้าอาร์คอนหยุดทำงานแล้ว! สัญญาณโปรโตคอลซีโร่ดับลงทั้งหมด ท้องฟ้ากลับมาเป็นของมนุษยชาติแล้ว เคสเทรล!',
        en: 'Omega Archon neutralized! Protocol Zero signal flatlined. The sky belongs to humanity once more, Kestrel!',
      },
    },
  },
];

export const ARENA_MISSIONS: MissionDefinition[] = [
  {
    id: 'arena_d',
    code: 'ARENA-D',
    mode: 'arena',
    arenaRank: 'RANK D',
    title: { th: 'ดวล 1v1: REDLINE', en: 'DUEL: REDLINE' },
    subtitle: { th: 'เฟรม: CRIMSON DART (สายสปีด)', en: 'FRAME: CRIMSON DART // INTERCEPTOR' },
    objectiveType: 'duel',
    objectiveLabel: { th: 'เอาชนะ REDLINE ในอารีน่า 1v1', en: 'DEFEAT REDLINE IN 1v1 COMBAT' },
    briefing: {
      th: 'คู่ดวลแรงก์ D แห่งสกายโคลอสเซียม — เรดไลน์เน้นความเร็วสูงและการพุ่งโฉบยิงต่อเนื่อง',
      en: 'Sky Colosseum Rank D contender — Redline specializes in high-speed passes and relentless gunfire.',
    },
    sky: 'colosseum',
    reward: 1100,
    parTimeSec: 75,
    introRadio: [{ speaker: 'REDLINE', portrait: 'redline', text: RIVAL_PROFILES.redline.introQuote, duration: 4.5 }],
    waves: [{ trigger: 'start', spawns: [{ type: 'rival', count: 1, distance: 165, altitude: 85, rivalId: 'redline', name: 'REDLINE' }] }],
    victoryRadio: { speaker: 'REDLINE', portrait: 'redline', text: RIVAL_PROFILES.redline.defeatQuote },
  },
  {
    id: 'arena_c',
    code: 'ARENA-C',
    mode: 'arena',
    arenaRank: 'RANK C',
    title: { th: 'ดวล 1v1: BASTION-IV', en: 'DUEL: BASTION-IV' },
    subtitle: { th: 'เฟรม: IRON AEGIS (สายเกราะหนักมิสไซล์)', en: 'FRAME: IRON AEGIS // HEAVY SALVO' },
    objectiveType: 'duel',
    objectiveLabel: { th: 'เอาชนะ BASTION-IV ในอารีน่า 1v1', en: 'DEFEAT BASTION-IV IN 1v1 COMBAT' },
    briefing: {
      th: 'คู่ดวลแรงก์ C — ปราการบินได้เกราะหนาพร้อมชุดยิงมิสไซล์ 6 นัด อาศัยความคล่องตัวเข้าประชิดและฟันทะลุเกราะ!',
      en: 'Rank C heavy juggernaut packing thick armor and 6-cell missile salvos. Flank him and break his guard!',
    },
    sky: 'colosseum',
    reward: 1500,
    unlockPartId: 'core_titan',
    parTimeSec: 85,
    introRadio: [{ speaker: 'BASTION-IV', portrait: 'bastion', text: RIVAL_PROFILES.bastion.introQuote, duration: 4.5 }],
    waves: [{ trigger: 'start', spawns: [{ type: 'rival', count: 1, distance: 165, altitude: 85, rivalId: 'bastion', name: 'BASTION-IV' }] }],
    victoryRadio: { speaker: 'BASTION-IV', portrait: 'bastion', text: RIVAL_PROFILES.bastion.defeatQuote },
  },
  {
    id: 'arena_b',
    code: 'ARENA-B',
    mode: 'arena',
    arenaRank: 'RANK B',
    title: { th: 'ดวล 1v1: MIRAGE', en: 'DUEL: MIRAGE' },
    subtitle: { th: 'เฟรม: PHANTOM LOOM (สายพริ้วหลบไว)', en: 'FRAME: PHANTOM LOOM // EVASIVE ACE' },
    objectiveType: 'duel',
    objectiveLabel: { th: 'เอาชนะ MIRAGE ในอารีน่า 1v1', en: 'DEFEAT MIRAGE IN 1v1 COMBAT' },
    briefing: {
      th: 'คู่ดวลแรงก์ B — นักบินล่องหนที่แดชเปลี่ยนทิศตลอดเวลา เหมาะมากสำหรับทดสอบระบบ FCS และมิสไซล์ติดตาม',
      en: 'Rank B elusive flanker who chains constant quick-boosts. Prime test for your FCS lock speed.',
    },
    sky: 'colosseum',
    reward: 1950,
    unlockPartId: 'wings_halo',
    parTimeSec: 90,
    introRadio: [{ speaker: 'MIRAGE', portrait: 'mirage', text: RIVAL_PROFILES.mirage.introQuote, duration: 4.5 }],
    waves: [{ trigger: 'start', spawns: [{ type: 'rival', count: 1, distance: 165, altitude: 90, rivalId: 'mirage', name: 'MIRAGE' }] }],
    victoryRadio: { speaker: 'MIRAGE', portrait: 'mirage', text: RIVAL_PROFILES.mirage.defeatQuote },
  },
  {
    id: 'arena_a',
    code: 'ARENA-A',
    mode: 'arena',
    arenaRank: 'RANK A',
    title: { th: 'ดวล 1v1: SOLARIS', en: 'DUEL: SOLARIS' },
    subtitle: { th: 'เฟรม: GILDED SERAPH (แชมป์สกายอารีน่า)', en: 'FRAME: GILDED SERAPH // SKY CHAMPION' },
    objectiveType: 'duel',
    objectiveLabel: { th: 'โค่นแชมป์ SOLARIS ในอารีน่า 1v1', en: 'DEFEAT CHAMPION SOLARIS' },
    briefing: {
      th: 'คู่ดวลแรงก์ A — แชมป์เปี้ยนแห่งสเตรตัมผู้ติดปีก Seraph-6 ครบเครื่องทั้งสปีด มิสไซล์ และความแม่นยำ',
      en: 'Rank A reigning Stratum Champion flying a golden Seraph-6 build. Relentless aerial pressure.',
    },
    sky: 'colosseum',
    reward: 2600,
    unlockPartId: 'head_seraph',
    parTimeSec: 95,
    introRadio: [{ speaker: 'SOLARIS', portrait: 'solaris', text: RIVAL_PROFILES.solaris.introQuote, duration: 4.5 }],
    waves: [{ trigger: 'start', spawns: [{ type: 'rival', count: 1, distance: 170, altitude: 95, rivalId: 'solaris', name: 'SOLARIS' }] }],
    victoryRadio: { speaker: 'SOLARIS', portrait: 'solaris', text: RIVAL_PROFILES.solaris.defeatQuote },
  },
  {
    id: 'arena_s',
    code: 'ARENA-S',
    mode: 'arena',
    arenaRank: 'RANK S',
    title: { th: 'ดวล 1v1: ZERO-SHADOW', en: 'DUEL: ZERO-SHADOW' },
    subtitle: { th: 'เฟรม: ARCHON REPLICA (บอสจำลองระดับ S)', en: 'FRAME: ARCHON REPLICA // APEX AI' },
    objectiveType: 'duel',
    objectiveLabel: { th: 'พิชิตหุ่นจำลองระดับ S ZERO-SHADOW', en: 'CONQUER RANK S APEX ZERO-SHADOW' },
    briefing: {
      th: 'บททดสอบสูงสุดแห่งอารีน่า! เอไอจำลองการรบที่ถอดแบบจากโอเมก้าอาร์คอน พร้อมห่ามิสไซล์ 10 นัดและความเร็วระดับขีดสุด',
      en: 'Ultimate Arena trial! Autonomous apex AI frame packing 10-cell missile barrages and blistering speed.',
    },
    sky: 'orbit',
    reward: 3800,
    parTimeSec: 110,
    introRadio: [{ speaker: 'ZERO-SHADOW', portrait: 'archon', text: RIVAL_PROFILES.archon_ace.introQuote, duration: 4.5 }],
    waves: [{ trigger: 'start', spawns: [{ type: 'rival', count: 1, distance: 180, altitude: 100, rivalId: 'archon_ace', name: 'ZERO-SHADOW' }] }],
    victoryRadio: { speaker: 'ZERO-SHADOW', portrait: 'archon', text: RIVAL_PROFILES.archon_ace.defeatQuote },
  },
];

export const ALL_MISSIONS: MissionDefinition[] = [...CAMPAIGN_MISSIONS, ...ARENA_MISSIONS];

export function getMissionById(id: string): MissionDefinition | undefined {
  return ALL_MISSIONS.find((m) => m.id === id);
}
