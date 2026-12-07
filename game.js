/* زيزو فايت — قتال شوارع | street fighter, phone-first */
(() => {
  'use strict';

  // ---------------------------------------------------------------- constants
  const VH = 1000;                  // fighter height in world units
  const GRAV = 5600;
  const JUMP_V = 2050;
  const WALK_F = 660, WALK_B = 470;
  const HP_MAX = 100;
  const ROUND_TIME = 60;
  const WINS_NEEDED = 2;
  const MAX_ROUNDS = 3;

  const ATK = {
    punch: { startup: 0.085, active: 0.08, total: 0.34, reach: 560, dmg: 6, kb: 130, stun: 0.26, shake: 5, hi: 250, lo: 780 },
    kick:  { startup: 0.16,  active: 0.10, total: 0.56, reach: 700, dmg: 11, kb: 300, stun: 0.42, shake: 10, hi: 140, lo: 700 },
    finisher: { startup: 0.24, active: 0.20, total: 1.05, reach: 830, dmg: 34, kb: 720, stun: 1.15, shake: 24, hi: 100, lo: 820 }
  };

  // sheet: 4 columns, cell 820x660, feet line at y=620, character 520px tall
  const CELL_W = 820, CELL_H = 660, CELLS = 4, SHEET_GROUND = 620, CHAR_PX = 520;

  const FOES = [
    { key: 'f', img: 'foe',  name: 'البلطجي', hp: 100, dmg: 0.50, spd: 1.00, reach: 1.00, ai: 1.00 },
    { key: 'g', img: 'foe2', name: 'الجبل',   hp: 130, dmg: 0.62, spd: 0.86, reach: 1.06, ai: 1.12 },
    { key: 'h', img: 'foe3', name: 'المعلم',  hp: 115, dmg: 0.56, spd: 1.14, reach: 1.10, ai: 1.24 }
  ];

  const FR = {
    p: { idle: 0, punchWind: 1, punch: 2, kickWind: 3, kick: 4, block: 5, hit: 6, ko: 7, fin: 8 },
    f: { idle: 0, punch: 1, kick: 2, hit: 3, ko: 4 }
  };

  // ---------------------------------------------------------------- dom
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d', { alpha: false });
  const $ = (id) => document.getElementById(id);
  const hud = $('hud'), pad = $('pad'), bannerEl = $('banner');
  const menuEl = $('menu'), overEl = $('over'), pauseEl = $('pause'), howEl = $('how');
  const elTimer = $('timer'), hp1 = $('hp1'), hp2 = $('hp2'), lag1 = $('lag1'), lag2 = $('lag2');
  const foeNameEl = $('foeName'), foeIdxEl = $('foeIdx'), meterEl = $('meterFill'), btnF = $('btnF');

  // ---------------------------------------------------------------- sizing
  let CW = 0, CH = 0, DPR = 1, S = 1, groundY = 0, limit = 1000;
  let bg = null;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    CW = w; CH = h;
    cv.width = Math.round(w * DPR);
    cv.height = Math.round(h * DPR);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    groundY = Math.round(h * 0.70);
    const charPx = Math.max(160, Math.min(h * 0.255, 320));
    S = charPx / VH;                       // px per world unit
    limit = Math.max(320, (w / S) / 2 - 300);
    paintBackdrop();
  }
  window.addEventListener('resize', () => { resize(); }, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(resize, 150), { passive: true });

  // ---------------------------------------------------------------- backdrop
  function paintBackdrop() {
    const c = document.createElement('canvas');
    c.width = Math.round(CW * DPR); c.height = Math.round(CH * DPR);
    const g = c.getContext('2d');
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const W = CW, H = CH, gy = groundY;

    // sky
    const sky = g.createLinearGradient(0, 0, 0, gy + 10);
    sky.addColorStop(0, '#04081c');
    sky.addColorStop(0.34, '#0b1338');
    sky.addColorStop(0.60, '#2a2350');
    sky.addColorStop(0.82, '#7c3a3f');
    sky.addColorStop(1, '#d4703a');
    g.fillStyle = sky; g.fillRect(0, 0, W, gy + 10);

    // stars
    let seed = 1234;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, y = rnd() * gy * 0.5;
      g.globalAlpha = 0.15 + rnd() * 0.5;
      g.fillStyle = '#ffffff';
      g.fillRect(x, y, 1.4, 1.4);
    }
    g.globalAlpha = 1;

    // moon
    const mx = W * 0.74, my = gy * 0.20, mr = Math.max(20, W * 0.075);
    const halo = g.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 4.2);
    halo.addColorStop(0, 'rgba(255,232,190,0.34)');
    halo.addColorStop(0.45, 'rgba(255,214,150,0.10)');
    halo.addColorStop(1, 'rgba(255,214,150,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(mx, my, mr * 4.2, 0, 7); g.fill();
    const mg = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr);
    mg.addColorStop(0, '#fff8e6'); mg.addColorStop(1, '#ffd9a0');
    g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();

    // far skyline
    function skyline(baseY, maxH, fill, windowAlpha, density) {
      let x = -20;
      while (x < W + 40) {
        const bw = 26 + rnd() * 58;
        const bh = maxH * (0.35 + rnd() * 0.65);
        g.fillStyle = fill;
        g.fillRect(x, baseY - bh, bw, bh);
        if (windowAlpha > 0) {
          for (let wy = baseY - bh + 10; wy < baseY - 8; wy += 13) {
            for (let wx = x + 5; wx < x + bw - 6; wx += 11) {
              if (rnd() > density) continue;
              g.globalAlpha = windowAlpha * (0.35 + rnd() * 0.65);
              g.fillStyle = rnd() > 0.25 ? '#ffd166' : '#9fd8ff';
              g.fillRect(wx, wy, 3.4, 4.4);
            }
          }
          g.globalAlpha = 1;
        }
        x += bw + 4 + rnd() * 8;
      }
    }
    skyline(gy - 6, gy * 0.46, '#0a1030', 0.55, 0.42);
    skyline(gy - 2, gy * 0.30, '#070b22', 0.35, 0.55);

    // street
    const st = g.createLinearGradient(0, gy, 0, H);
    st.addColorStop(0, '#3a2733');
    st.addColorStop(0.18, '#241b2c');
    st.addColorStop(1, '#0d0a16');
    g.fillStyle = st; g.fillRect(0, gy, W, H - gy);

    // warm reflection of the sky on the road
    const refl = g.createLinearGradient(0, gy, 0, gy + (H - gy) * 0.55);
    refl.addColorStop(0, 'rgba(212,112,58,0.34)');
    refl.addColorStop(1, 'rgba(212,112,58,0)');
    g.fillStyle = refl; g.fillRect(0, gy, W, (H - gy) * 0.55);

    // curb line
    g.fillStyle = 'rgba(255,214,150,0.30)';
    g.fillRect(0, gy - 2, W, 2.5);

    // asphalt grain
    for (let i = 0; i < 2200; i++) {
      const x = rnd() * W, y = gy + rnd() * (H - gy);
      g.globalAlpha = 0.015 + rnd() * 0.05;
      g.fillStyle = rnd() > 0.5 ? '#ffffff' : '#000000';
      g.fillRect(x, y, 2, 2);
    }
    g.globalAlpha = 1;

    // wet reflections under the lamps
    for (const lx of [W * 0.14 + 23, W * 0.86 + 23]) {
      const rg = g.createLinearGradient(0, gy, 0, gy + (H - gy) * 0.85);
      rg.addColorStop(0, 'rgba(255,226,160,0.20)');
      rg.addColorStop(0.5, 'rgba(255,226,160,0.07)');
      rg.addColorStop(1, 'rgba(255,226,160,0)');
      g.fillStyle = rg;
      g.fillRect(lx - 26, gy, 52, (H - gy) * 0.85);
    }

    // lane dashes
    g.fillStyle = 'rgba(255,232,190,0.13)';
    const dashY = gy + (H - gy) * 0.62;
    for (let x = -30; x < W + 60; x += 78) g.fillRect(x, dashY, 44, 3.5);

    // crosswalk
    g.fillStyle = 'rgba(240,238,230,0.12)';
    const cwY = gy + (H - gy) * 0.86;
    for (let x = 10; x < W; x += 52) g.fillRect(x, cwY, 30, (H - cwY) * 0.9);

    // curb shadow line
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, gy + 3, W, 5);

    // puddles
    for (const [px, pw] of [[W * 0.30, W * 0.22], [W * 0.74, W * 0.16]]) {
      const py = gy + (H - gy) * (0.34 + rnd() * 0.2);
      g.globalAlpha = 0.16;
      g.fillStyle = '#9fd8ff';
      g.beginPath(); g.ellipse(px, py, pw * 0.5, pw * 0.10, 0, 0, 7); g.fill();
      g.globalAlpha = 1;
    }

    // lamps
    for (const lx of [W * 0.14, W * 0.86]) {
      g.fillStyle = '#050810';
      g.fillRect(lx - 2.5, gy - gy * 0.52, 5, gy * 0.52);
      g.fillRect(lx - 2.5, gy - gy * 0.52, 26, 4);
      const lampX = lx + 23, lampY = gy - gy * 0.52 + 6;
      const lg = g.createRadialGradient(lampX, lampY, 2, lampX, lampY, 70);
      lg.addColorStop(0, 'rgba(255,226,160,0.55)');
      lg.addColorStop(1, 'rgba(255,226,160,0)');
      g.fillStyle = lg; g.beginPath(); g.arc(lampX, lampY, 70, 0, 7); g.fill();
      g.fillStyle = '#ffe7b0'; g.beginPath(); g.arc(lampX, lampY, 4.5, 0, 7); g.fill();
    }

    // vignette
    const vg = g.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.85);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);

    bg = c;
  }

  // ---------------------------------------------------------------- assets
  const IMG = { pl: null, foe: null };
  let assetsReady = false;
  const SPRITE_FILES = ['sprites_a.js?v=5', 'sprites_b.js?v=5', 'sprites_c.js?v=5'];
  function loadScript(src) {
    return new Promise((res) => {
      const s = document.createElement('script');
      s.src = src; s.onload = () => res(); s.onerror = () => res();
      document.head.appendChild(s);
    });
  }
  function loadAssets() {
    Promise.all(SPRITE_FILES.map(loadScript)).then(() => {
      const SPR = window.SPR || {};
      const jobs = [['pl', 'pl.png?v=5'], ['foe', 'foe.png?v=5'], ['foe2', 'foe2.png?v=5'], ['foe3', 'foe3.png?v=5']].map(([k, src]) => new Promise((res) => {
        const im = new Image();
        im.onload = () => { IMG[k] = im; res(); };
        im.onerror = () => res();
        im.src = SPR[k] || src;
      }));
      return Promise.all(jobs);
    }).then(() => { assetsReady = true; });
  }

  // ---------------------------------------------------------------- audio
  const Sound = {
    on: true, ac: null, master: null, musicGain: null, musicTimer: 0, step: 0,
    init() {
      if (this.ac) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ac.destination);
      this.musicGain = this.ac.createGain();
      this.musicGain.gain.value = 0.0;
      this.musicGain.connect(this.master);
    },
    resume() { if (this.ac && this.ac.state === 'suspended') this.ac.resume(); },
    setOn(v) {
      this.on = v;
      if (this.master) this.master.gain.value = v ? 0.9 : 0;
    },
    noise(dur, freq, q, gain, type) {
      if (!this.ac || !this.on) return;
      const ac = this.ac, len = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ac.createBufferSource(); src.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); g.gain.value = gain;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start();
    },
    tone(freq, dur, gain, type, slideTo) {
      if (!this.ac || !this.on) return;
      const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ac.currentTime + dur);
      g.gain.value = gain;
      g.gain.exponentialRampToValueAtTime(0.0008, ac.currentTime + dur);
      o.connect(g); g.connect(this.master);
      o.start(); o.stop(ac.currentTime + dur + 0.02);
    },
    whoosh() { this.noise(0.16, 900, 0.9, 0.10, 'bandpass'); },
    hit(heavy) {
      this.noise(heavy ? 0.20 : 0.12, heavy ? 260 : 420, 0.7, heavy ? 0.30 : 0.20, 'lowpass');
      this.tone(heavy ? 78 : 120, heavy ? 0.22 : 0.13, heavy ? 0.34 : 0.22, 'sine', heavy ? 44 : 70);
    },
    block() { this.noise(0.09, 2200, 1.4, 0.16, 'bandpass'); this.tone(520, 0.08, 0.10, 'square', 380); },
    bell() { this.tone(880, 0.55, 0.20, 'sine'); setTimeout(() => this.tone(1320, 0.5, 0.14, 'sine'), 90); },
    ko() { this.tone(220, 0.7, 0.30, 'sawtooth', 60); this.noise(0.5, 180, 0.6, 0.22, 'lowpass'); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.32, 0.16, 'triangle'), i * 110)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => this.tone(f, 0.36, 0.16, 'triangle'), i * 130)); },
    tickMusic(dt) {
      if (!this.ac || !this.on) return;
      this.musicTimer -= dt;
      if (this.musicTimer > 0) return;
      this.musicTimer = 0.30;
      const step = this.step++ % 8;
      const notes = [110, 110, 146.8, 110, 130.8, 110, 98, 110];
      if (step % 2 === 0) this.tone(notes[step], 0.26, 0.05, 'triangle');
      if (step % 4 === 0) { this.tone(60, 0.16, 0.09, 'sine', 40); }
      if (step === 6) this.noise(0.06, 5200, 1.2, 0.03, 'highpass');
    }
  };

  // ---------------------------------------------------------------- state
  const game = {
    mode: 'menu',      // menu | intro | fight | roundEnd | matchEnd | pause
    round: 1,
    timer: ROUND_TIME,
    t: 0,
    freeze: false,
    shake: 0,
    banner: 0,
    paused: false,
    foeIdx: 0,
    meter: 0,
    slow: 0,
    flash: 0
  };

  function mkFighter(kind, x, face) {
    return {
      kind, x, y: 0, vy: 0, face, hp: HP_MAX, state: 'idle', t: 0,
      spd: 1, dmgMul: 1, reachMul: 1,
      atk: null, hitDone: false, blocking: false, stun: 0, kbv: 0,
      wins: 0, walk: 0, flash: 0
    };
  }
  const player = mkFighter('p', -240, 1);
  const foe = mkFighter('f', 240, -1);

  const parts = [];

  function resetRound() {
    player.x = -240; foe.x = 240;
    const cfg = FOES[game.foeIdx];
    foe.kind = cfg.key;
    foe.hp = cfg.hp; foe.dmgMul = cfg.dmg; foe.spd = cfg.spd; foe.reachMul = cfg.reach;
    for (const f of [player, foe]) {
      f.y = 0; f.vy = 0; f.state = 'idle'; f.t = 0; f.atk = null;
      f.hitDone = false; f.blocking = false; f.stun = 0; f.kbv = 0; f.walk = 0; f.flash = 0;
    }
    player.hp = HP_MAX;
    player.face = 1; foe.face = -1;
    parts.length = 0;
    game.timer = ROUND_TIME;
    ai.t = 0; ai.intent = 'wait';
    updateHud(true);
  }

  function startMatch() {
    Sound.init(); Sound.resume();
    player.wins = 0; foe.wins = 0; game.round = 1; game.foeIdx = 0; game.meter = 0;
    resetRound();
    menuEl.classList.add('hide'); overEl.classList.add('hide'); pauseEl.classList.add('hide');
    hud.classList.add('on'); pad.classList.add('on');
    beginRound();
  }

  function beginRound() {
    resetRound();
    game.mode = 'intro'; game.t = 0;
    showBanner(FOES[game.foeIdx].name, 1100, false);
    Sound.bell();
  }

  function arabicNum(n) { return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]); }

  function showBanner(text, ms, small) {
    bannerEl.textContent = text;
    bannerEl.classList.toggle('small', !!small);
    bannerEl.classList.add('on');
    game.banner = ms / 1000;
  }
  function hideBanner() { bannerEl.classList.remove('on'); }

  // ---------------------------------------------------------------- hud
  let lastHp = [HP_MAX, HP_MAX];
  function updateHud(force) {
    const p1 = Math.max(0, player.hp) / HP_MAX, p2 = Math.max(0, foe.hp) / HP_MAX;
    hp1.style.transform = 'scaleX(' + p1 + ')';
    hp2.style.transform = 'scaleX(' + p2 + ')';
    if (force) { lag1.style.transform = 'scaleX(' + p1 + ')'; lag2.style.transform = 'scaleX(' + p2 + ')'; }
    else {
      lag1.style.transform = 'scaleX(' + p1 + ')';
      lag2.style.transform = 'scaleX(' + p2 + ')';
    }
    lastHp = [player.hp, foe.hp];
    elTimer.textContent = arabicNum(Math.max(0, Math.ceil(game.timer)));
    foeNameEl.textContent = FOES[game.foeIdx].name;
    foeIdxEl.textContent = arabicNum(game.foeIdx + 1) + ' / ' + arabicNum(FOES.length);
    meterEl.style.transform = 'scaleX(' + Math.min(1, game.meter / 100) + ')';
    const ready = game.meter >= 100;
    btnF.classList.toggle('ready', ready);
    btnF.textContent = ready ? 'فينشر جاهز' : 'فينشر';
  }

  // ---------------------------------------------------------------- input
  const keys = Object.create(null);
  const press = { punch: false, kick: false, jump: false, fin: false };
  let touchMove = 0, touchBlock = false;

  window.addEventListener('keydown', (e) => {
    if (e.repeat) { return; }
    const k = e.key.toLowerCase();
    keys[k] = true;
    if (k === 'j') press.punch = true;
    if (k === 'k') press.kick = true;
    if (k === 'f') press.fin = true;
    if (k === ' ' || k === 'w' || k === 'arrowup') { press.jump = true; e.preventDefault(); }
    if (k === 'arrowleft' || k === 'arrowright' || k === 'a' || k === 'd') e.preventDefault();
    if (k === 'escape' || k === 'p') togglePause();
  }, { passive: false });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; }, { passive: true });

  function bindHold(el, on, off) {
    const down = (e) => { e.preventDefault(); Sound.init(); Sound.resume(); on(); };
    const up = (e) => { if (e) e.preventDefault(); off && off(); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
  bindHold($('btnL'), () => { touchMove = -1; }, () => { if (touchMove === -1) touchMove = 0; });
  bindHold($('btnR'), () => { touchMove = 1; }, () => { if (touchMove === 1) touchMove = 0; });
  bindHold($('btnB'), () => { touchBlock = true; }, () => { touchBlock = false; });
  bindHold($('btnP'), () => { press.punch = true; });
  bindHold($('btnK'), () => { press.kick = true; });
  bindHold($('btnJ'), () => { press.jump = true; });
  bindHold($('btnF'), () => { press.fin = true; });

  function playerCtrl() {
    const c = { move: 0, jump: false, punch: false, kick: false, block: false };
    if (keys['arrowleft'] || keys['a']) c.move -= 1;
    if (keys['arrowright'] || keys['d']) c.move += 1;
    if (touchMove) c.move = touchMove;
    c.block = !!keys['l'] || touchBlock;
    if (press.punch) { c.punch = true; press.punch = false; }
    if (press.kick) { c.kick = true; press.kick = false; }
    if (press.jump) { c.jump = true; press.jump = false; }
    if (press.fin) { c.fin = true; press.fin = false; }
    return c;
  }

  // ---------------------------------------------------------------- ai
  const ai = { t: 0, intent: 'wait', aggr: 0.55 };
  let aiEnabled = true;
  const testCtrl = { move: 0, jump: false, punch: false, kick: false, block: false };

  function aiCtrl(f, dt) {
    const c = { move: 0, jump: false, punch: false, kick: false, block: false };
    if (f.state === 'hit' || f.state === 'ko' || game.mode !== 'fight') return c;
    const dist = Math.abs(player.x - f.x);
    const dir = Math.sign(player.x - f.x) || 1;

    // react to an incoming attack
    if (player.state === 'attack' && player.t <= player.atk.startup + 0.03 && dist < 720) {
      const r = Math.random();
      if (r < 0.36) { ai.intent = 'block'; ai.t = 0.24; }
      else if (r < 0.42) { ai.intent = 'back'; ai.t = 0.24; }
    }

    ai.t -= dt;
    if (ai.t <= 0) {
      const r = Math.random();
      const aiMul = FOES[game.foeIdx].ai;
      if (dist > 620) {
        ai.intent = r < 0.84 ? 'fwd' : 'wait'; ai.t = (0.42 + Math.random() * 0.42) / aiMul;
      } else if (dist > 430) {
        ai.intent = r < 0.50 ? 'fwd' : r < 0.66 ? 'kick' : r < 0.80 ? 'punch' : 'back';
        ai.t = (0.42 + Math.random() * 0.42) / aiMul;
      } else {
        ai.intent = r < 0.28 ? 'punch' : r < 0.44 ? 'kick' : r < 0.62 ? 'block' : r < 0.82 ? 'back' : 'wait';
        ai.t = (0.42 + Math.random() * 0.42) / aiMul;
      }
    }

    switch (ai.intent) {
      case 'fwd': c.move = dir; break;
      case 'back': c.move = -dir; break;
      case 'punch': if (dist < 580) c.punch = true; else c.move = dir; break;
      case 'kick': if (dist < 720) c.kick = true; else c.move = dir; break;
      case 'block': c.block = true; break;
      default: break;
    }
    if (c.move === dir && Math.abs(f.x + dir * 90) > limit) c.move = 0;
    return c;
  }

  // ---------------------------------------------------------------- fighter logic
  function setState(f, s) { f.state = s; f.t = 0; }

  function startAttack(f, kind) {
    const a = ATK[kind];
    f.atk = { kind, ...a };
    f.hitDone = false;
    setState(f, 'attack');
    Sound.whoosh();
  }

  function stepFighter(f, dt, c) {
    f.t += dt;
    f.flash = Math.max(0, f.flash - dt * 3.2);

    if (f.state === 'ko') {
      f.x = clamp(f.x + f.kbv * dt, -limit, limit);
      f.kbv *= Math.pow(0.01, dt);
      return;
    }

    // hit stun
    if (f.state === 'hit') {
      f.x += f.kbv * dt;
      f.kbv *= Math.pow(0.02, dt);
      f.x = clamp(f.x, -limit, limit);
      if (f.t >= f.stun) setState(f, 'idle');
      return;
    }

    // air physics
    if (f.y > 0 || f.vy !== 0) {
      f.vy -= GRAV * dt;
      f.y += f.vy * dt;
      if (f.y <= 0) {
        f.y = 0; f.vy = 0;
        if (f.state === 'jump') setState(f, 'idle');
        spawnDust(f.x, 6);
      }
    }

    // attacking
    if (f.state === 'attack') {
      const a = f.atk;
      if (!f.hitDone && f.t >= a.startup && f.t <= a.startup + a.active) {
        const other = f === player ? foe : player;
        const dx = (other.x - f.x) * f.face;
        if (dx > -60 && dx < a.reach * (f.reachMul || 1) && other.state !== 'ko') {
          const dy = Math.abs(other.y - f.y);
          if (dy < 380) { f.hitDone = true; applyHit(f, other, a); }
        }
      }
      if (f.t >= a.total) { setState(f, 'idle'); f.atk = null; }
      return;
    }

    if (game.mode !== 'fight') {
      if (f.state !== 'idle') setState(f, 'idle');
      f.blocking = false;
      return;
    }

    // block
    f.blocking = !!c.block && f.y === 0;
    if (f.blocking) {
      if (f.state !== 'block') setState(f, 'block');
      f.walk = 0;
      return;
    }
    if (f.state === 'block') setState(f, 'idle');

    // attacks
    if (c.fin && f.y === 0 && f.kind === 'p' && game.meter >= 100) {
      game.meter = 0; game.slow = 0.5; game.flash = 1;
      updateHud();
      startAttack(f, 'finisher');
      return;
    }
    if (c.punch && f.y === 0) { startAttack(f, 'punch'); return; }
    if (c.kick && f.y === 0) { startAttack(f, 'kick'); return; }

    // jump
    if (c.jump && f.y === 0) {
      f.vy = JUMP_V; f.y = 1; setState(f, 'jump'); spawnDust(f.x, 8); return;
    }

    // walk
    const dir = c.move | 0;
    if (dir) {
      const speed = (dir === f.face ? WALK_F : WALK_B) * (f.spd || 1);
      f.x = clamp(f.x + dir * speed * dt, -limit, limit);
      f.walk += dt;
      if (f.state !== 'walk') setState(f, 'walk');
      if (Math.random() < dt * 8) spawnDust(f.x - dir * 40, 1);
    } else if (f.state === 'walk') setState(f, 'idle');
  }

  function applyHit(att, def, a) {
    const front = def.face !== att.face;   // facing the attacker
    const blocked = def.blocking && front && def.y === 0;
    const hx = att.x + att.face * a.reach * 0.72;
    const hy = def.y + (a.lo + a.hi) / 2;

    const mul = att.kind === 'p' ? 1.0 : (att.dmgMul || 0.8);
    if (att.kind === 'p') game.meter = Math.min(100, game.meter + (a.kind === 'finisher' ? 0 : a.kind === 'kick' ? 13 : 9));
    else game.meter = Math.min(100, game.meter + 4);
    if (blocked) {
      def.hp -= a.dmg * mul * 0.14;
      def.x = clamp(def.x + att.face * a.kb * 0.25, -limit, limit);
      def.flash = 0.6;
      spawnSparks(hx, hy, 4, '#9fd8ff');
      game.shake = Math.max(game.shake, 3);
      Sound.block();
    } else {
      def.hp -= a.dmg * mul;
      def.flash = 1;
      setState(def, 'hit');
      def.stun = a.stun;
      def.kbv = a.kb * att.face;
      spawnSparks(hx, hy, a.dmg > 8 ? 14 : 9, a.dmg > 8 ? '#ffd166' : '#ffffff');
      game.shake = Math.max(game.shake, a.shake);
      Sound.hit(a.dmg > 8);
    }

    if (def.hp <= 0) {
      def.hp = 0;
      setState(def, 'ko');
      def.kbv = a.kb * att.face * 1.6;
      Sound.ko();
      game.shake = 14;
      endRound(def === player ? foe : player);
    }
    updateHud();
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ---------------------------------------------------------------- particles
  function spawnSparks(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 300 + Math.random() * 900;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 200, life: 0.32 + Math.random() * 0.25, max: 0.6, color, size: 2 + Math.random() * 3, g: 1400 });
    }
  }
  function spawnDust(x, n) {
    for (let i = 0; i < n; i++) {
      parts.push({ x: x + (Math.random() - 0.5) * 90, y: 6, vx: (Math.random() - 0.5) * 120, vy: 40 + Math.random() * 90, life: 0.4, max: 0.5, color: '#c9b8a0', size: 2 + Math.random() * 2.5, g: 200 });
    }
  }
  function stepParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y < 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.7; }
    }
  }

  // ---------------------------------------------------------------- rounds
  function endRound(winner) {
    if (game.mode !== 'fight') return;
    game.mode = 'roundEnd';
    game.t = 0;
    updateHud();
    if (winner === player) {
      player.wins++;
      const last = game.foeIdx >= FOES.length - 1;
      if (last) { game.winner = 'p'; game.next = 'match'; showBanner('خلصت كل الخصوم!', 1700, false); }
      else { game.next = 'next'; showBanner('كسبت ' + FOES[game.foeIdx].name, 1500, false); }
    } else {
      foe.wins++;
      game.winner = 'f'; game.next = 'match';
      showBanner(winner === foe ? 'خسرت' : 'تعادل', 1500, false);
    }
  }

  function endMatch() {
    game.mode = 'matchEnd';
    const w = game.winner;
    const title = w === 'p' ? 'كسبت' : w === 'f' ? 'خسرت' : 'تعادل';
    $('overTitle').textContent = title;
    $('overSub').textContent = arabicNum(player.wins) + ' / ' + arabicNum(FOES.length);
    overEl.classList.remove('hide');
    pad.classList.remove('on');
    if (w === 'p') { Sound.win(); best.wins = (best.wins || 0) + 1; saveBest(); $('menuWins').textContent = best.wins ? arabicNum(best.wins) : '—'; }
    else Sound.lose();
  }

  // ---------------------------------------------------------------- persistence
  const best = { wins: 0, sound: true };
  function loadBest() {
    try {
      const s = JSON.parse(localStorage.getItem('zizoFightBest') || '{}');
      best.wins = s.wins || 0; best.sound = s.sound !== false;
    } catch (e) { /* ignore */ }
    $('menuWins').textContent = best.wins ? arabicNum(best.wins) : '—';
    $('btnSound').textContent = 'الصوت: ' + (best.sound ? 'مفتوح' : 'مقفول');
    Sound.on = best.sound;
  }
  function saveBest() {
    try { localStorage.setItem('zizoFightBest', JSON.stringify(best)); } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------- pause
  function togglePause() {
    if (game.mode === 'pause') { resume(); return; }
    if (game.mode !== 'fight' && game.mode !== 'intro') return;
    game.prevMode = game.mode;
    game.mode = 'pause';
    pauseEl.classList.remove('hide');
    pad.classList.remove('on');
  }
  function resume() {
    if (game.mode !== 'pause') return;
    game.mode = game.prevMode || 'fight';
    pauseEl.classList.add('hide');
    pad.classList.add('on');
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (game.mode === 'fight' || game.mode === 'intro')) togglePause();
  });

  // ---------------------------------------------------------------- loop
  let last = 0;
  function frame(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function update(dt) {
    if (game.freeze) return;
    let dtf = dt;
    if (game.slow > 0) { game.slow -= dt; dtf = dt * 0.34; }
    if (game.flash > 0) game.flash = Math.max(0, game.flash - dt * 1.6);
    stepParts(dtf);

    if (game.banner > 0) { game.banner -= dt; if (game.banner <= 0) hideBanner(); }
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 60);

    if (game.mode === 'intro') {
      game.t += dt;
      if (game.t > 1.35) {
        game.mode = 'fight';
        showBanner('يلا!', 600, false);
        Sound.resume();
      }
    } else if (game.mode === 'fight') {
      game.timer -= dt;
      updateHud();
      if (game.timer <= 0) {
        game.timer = 0;
        const w = player.hp === foe.hp ? 'd' : player.hp > foe.hp ? 'p' : 'f';
        if (w === 'p') endRound(player); else if (w === 'f') endRound(foe); else endRound(null);
      }
    } else if (game.mode === 'roundEnd') {
      game.t += dt;
      if (game.t > 2.3) {
        if (game.next === 'match') endMatch();
        else if (game.next === 'next') { game.foeIdx++; beginRound(); }
        else { game.round++; beginRound(); }
      }
    }

    // facing
    if (player.state !== 'attack' && player.state !== 'hit' && player.state !== 'ko') player.face = foe.x >= player.x ? 1 : -1;
    if (foe.state !== 'attack' && foe.state !== 'hit' && foe.state !== 'ko') foe.face = player.x >= foe.x ? 1 : -1;

    const pc = playerCtrl();
    const fc = aiEnabled ? aiCtrl(foe, dt) : testCtrl;
    stepFighter(player, dtf, pc);
    stepFighter(foe, dtf, fc);

    // keep them from overlapping
    const dx = foe.x - player.x;
    const minGap = 380;
    if (Math.abs(dx) < minGap && player.y < 260 && foe.y < 260) {
      const push = (minGap - Math.abs(dx)) / 2 * Math.sign(dx || 1);
      player.x = clamp(player.x - push, -limit, limit);
      foe.x = clamp(foe.x + push, -limit, limit);
    }

    // keep them within a punch's range so they always read as facing each other
    const gapNow = Math.abs(foe.x - player.x);
    const maxGap = 620;
    if (gapNow > maxGap) {
      const ex = (gapNow - maxGap) / 2 * Math.sign(foe.x - player.x || 1);
      player.x = clamp(player.x + ex, -limit, limit);
      foe.x = clamp(foe.x - ex, -limit, limit);
    }

    if (game.mode === 'fight' && Sound.on) Sound.tickMusic(dt);
  }

  // ---------------------------------------------------------------- render
  function frameIndex(f) {
    const m = FR[f.kind === 'p' ? 'p' : 'f'];
    if (f.state === 'ko') return m.ko;
    if (f.state === 'hit') return m.hit;
    if (f.state === 'block') return f.kind === 'p' ? m.block : m.idle;
    if (f.state === 'attack') {
      const a = f.atk;
      if (a.kind === 'finisher') return m.fin;
      if (a.kind === 'punch') return f.kind === 'p' ? (f.t < a.startup ? m.punchWind : m.punch) : m.punch;
      return f.kind === 'p' ? (f.t < a.startup ? m.kickWind : m.kick) : m.kick;
    }
    if (f.state === 'jump') return f.kind === 'p' ? m.kickWind : m.kick;
    return m.idle;
  }

  function drawFighter(f) {
    const img = f.kind === 'p' ? IMG.pl : (f.kind === 'f' ? IMG.foe : f.kind === 'g' ? IMG.foe2 : IMG.foe3);
    if (!img) return;
    const k = (VH * S) / CHAR_PX;             // sheet px -> screen px
    const idx = frameIndex(f);
    const col = idx % CELLS, row = Math.floor(idx / CELLS);
    const sx = col * CELL_W, sy = row * CELL_H;
    const screenX = CW / 2 + f.x * S;
    let bob = 0;
    if (f.state === 'walk') bob = Math.abs(Math.sin(f.walk * 11)) * 9 * k;
    if (f.state === 'idle') bob = Math.sin(performance.now() / 620 + (f.kind === 'p' ? 0 : 1.7)) * 3 * k;
    const dx = screenX - (CELL_W / 2) * k;
    const dy = groundY - f.y * S - SHEET_GROUND * k - bob;

    // shadow
    const sw = 300 * k * (1 - Math.min(0.55, f.y / 1400));
    ctx.save();
    ctx.globalAlpha = 0.42 * (1 - Math.min(0.7, f.y / 1600));
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(screenX, groundY + 6, sw, sw * 0.20, 0, 0, 7);
    ctx.fill();
    ctx.restore();

    ctx.save();
    if (f.face === -1) {
      ctx.translate(screenX, 0);
      ctx.scale(-1, 1);
      ctx.translate(-screenX, 0);
    }
    ctx.drawImage(img, sx, sy, CELL_W, CELL_H, dx, dy, CELL_W * k, CELL_H * k);
    ctx.restore();


  }

  function render() {
    const shakeX = game.shake ? (Math.random() - 0.5) * game.shake : 0;
    const shakeY = game.shake ? (Math.random() - 0.5) * game.shake * 0.6 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    if (bg) ctx.drawImage(bg, 0, 0, CW, CH);
    else { ctx.fillStyle = '#050a24'; ctx.fillRect(0, 0, CW, CH); }

    const order = [player, foe].sort((a, b) => a.y - b.y);
    for (const f of order) drawFighter(f);

    // particles
    for (const p of parts) {
      const px = CW / 2 + p.x * S, py = groundY - p.y * S;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
      ctx.fillStyle = p.color;
      const r = Math.max(1, p.size * S * 1.6);
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (game.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, game.flash * 0.6);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, CW, CH);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- ui wiring
  $('btnStart').addEventListener('click', () => { Sound.init(); Sound.resume(); startMatch(); });
  $('btnAgain').addEventListener('click', () => { overEl.classList.add('hide'); startMatch(); });
  $('btnHome').addEventListener('click', () => {
    overEl.classList.add('hide'); hud.classList.remove('on'); pad.classList.remove('on');
    game.mode = 'menu'; menuEl.classList.remove('hide');
  });
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', () => { pauseEl.classList.add('hide'); startMatch(); });
  $('btnQuit').addEventListener('click', () => {
    pauseEl.classList.add('hide'); hud.classList.remove('on'); pad.classList.remove('on');
    game.mode = 'menu'; menuEl.classList.remove('hide');
  });
  $('btnSound').addEventListener('click', () => {
    best.sound = !best.sound; saveBest();
    Sound.init(); Sound.setOn(best.sound);
    $('btnSound').textContent = 'الصوت: ' + (best.sound ? 'مفتوح' : 'مقفول');
  });
  $('btnHow').addEventListener('click', () => howEl.classList.remove('hide'));
  $('btnHowClose').addEventListener('click', () => howEl.classList.add('hide'));

  // ---------------------------------------------------------------- boot
  resize();
  loadAssets();
  loadBest();
  updateHud(true);
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });

  // ---------------------------------------------------------------- debug hooks
  window.__zf = {
    game, player, foe,
    start: () => startMatch(),
    step: (dt) => update(dt || 1 / 60),
    render: () => render(),
    freeze: (v) => { game.freeze = !!v; },
    pose: (who, state, t) => {
      const f = who === 'p' ? player : foe;
      f.state = state; f.t = t || 0;
      if (state === 'attack') f.atk = { kind: 'punch', ...ATK.punch };
      if (state === 'ko') f.hp = 0;
    },
    attack: (who, kind, t) => {
      const f = who === 'p' ? player : foe;
      f.atk = { kind, ...ATK[kind] };
      f.hitDone = true; f.state = 'attack'; f.t = t || ATK[kind].startup + 0.02;
    },
    ai: (v) => { aiEnabled = !!v; },
    ctrl: testCtrl,
    hp: () => [player.hp, foe.hp],
    wins: () => [player.wins, foe.wins],
    state: () => [player.state, foe.state],
    setHp: (who, v) => { (who === 'p' ? player : foe).hp = v; updateHud(true); },
    place: (px, fx) => { player.x = px; foe.x = fx; },
    round: (n) => { game.round = n; beginRound(); },
    foe: (i) => { game.foeIdx = i; beginRound(); },
    meter: (v) => { game.meter = v === undefined ? 100 : v; updateHud(); },
    match: (w) => { player.wins = w === 'p' ? 2 : 0; foe.wins = w === 'p' ? 0 : 2; game.winner = w; hud.classList.add('on'); endMatch(); },
    mode: () => game.mode,
    ui: { menu: menuEl, over: overEl, hud, pad }
  };
})();
