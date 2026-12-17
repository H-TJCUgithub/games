/* 铁骑 · 冷兵器战场 —— 原创可玩原型（three.js r150） */
(function () {
  'use strict';

  var UP = new THREE.Vector3(0, 1, 0);
  var clock = new THREE.Clock();

  /* ================= 配置 ================= */
  var CLASSES = {
    vanguard: {
      key: 'vanguard', name: '先锋', glyph: '先',
      hp: 140, dmg: 26, speed: 6.2, range: 3.1, arc: Math.PI * 0.68,
      block: 0.7, cd: 0.62, stamina: 100, weapon: '单手刀 · 圆盾',
      desc: '持盾抗线，正面城墙。格挡减伤最高，适合新手。',
      color: 0x9fb0bf, accent: 0x2f6f7a
    },
    cavalry: {
      key: 'cavalry', name: '骠骑', glyph: '骑',
      hp: 130, dmg: 34, speed: 9.8, range: 3.7, arc: Math.PI * 0.55,
      block: 0.25, cd: 0.95, stamina: 120, weapon: '骑枪 · 战马',
      desc: '高机动冲阵，撞击带额外伤害；转身笨重，注意别陷进人堆。',
      color: 0x8e6f4a, accent: 0x3c2a1c, mounted: true
    },
    archer: {
      key: 'archer', name: '神射', glyph: '射',
      hp: 95, dmg: 20, speed: 6.0, range: 34, arc: 0.12,
      block: 0.15, cd: 0.95, stamina: 90, weapon: '角弓 · 箭囊',
      desc: '远程压制，左键射箭，命中造成高伤；近身很脆弱。',
      color: 0x8f9f86, accent: 0x2f3a2a, ranged: true
    },
    medic: {
      key: 'medic', name: '奇行', glyph: '医',
      hp: 115, dmg: 18, speed: 6.9, range: 2.9, arc: Math.PI * 0.7,
      block: 0.5, cd: 0.55, stamina: 110, weapon: '短刀 · 药囊',
      desc: '短刀快攻，脱战自动回血；适合游走补位。',
      color: 0x7f8f6a, accent: 0x3a3f22, regen: 6
    }
  };

  var MAPS = {
    snow: {
      key: 'snow', name: '雪原', sub: '拂晓 · 万骑对冲',
      ground: 0xe4ebf1, ground2: 0xc3d2de, rock: 0x7d8a96,
      fog: 0xb9c9d6, skyTop: 0x7e99ad, skyBottom: 0xeaf2f7,
      sun: 0xffe6c2, sunIntensity: 0.95, amb: 0x8fa6bb
    },
    pass: {
      key: 'pass', name: '关隘', sub: '暮色 · 冲车破门',
      ground: 0x6f5c46, ground2: 0x54452f, rock: 0x4b4038,
      fog: 0x8a6b4f, skyTop: 0x3f4f63, skyBottom: 0xe0a86b,
      sun: 0xffc17a, sunIntensity: 1.05, amb: 0x7a6a58
    }
  };

  /* ================= 渲染基础 ================= */
  var canvas = document.getElementById('scene');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 400);

  var world = new THREE.Group();
  scene.add(world);

  var sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.camera.far = 260;
  scene.add(sun);
  scene.add(sun.target);

  var hemi = new THREE.HemisphereLight(0xffffff, 0x3a3f46, 0.6);
  scene.add(hemi);

  var matCache = {};
  function mat(color, opts) {
    var key = color + '|' + (opts && opts.emissive ? 'e' : '') + '|' + (opts && opts.opacity !== undefined ? opts.opacity : 1);
    if (!matCache[key]) {
      matCache[key] = new THREE.MeshLambertMaterial({
        color: color,
        emissive: opts && opts.emissive ? opts.emissive : 0x000000,
        transparent: opts && opts.opacity !== undefined && opts.opacity < 1,
        opacity: opts && opts.opacity !== undefined ? opts.opacity : 1,
        side: opts && opts.side ? opts.side : THREE.FrontSide
      });
    }
    return matCache[key];
  }

  function box(w, h, d, color, x, y, z, opts) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  function cyl(rt, rb, h, seg, color, x, y, z, opts) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), mat(color, opts));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  function sph(r, color, x, y, z, opts) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(color, opts));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    return m;
  }
  function cone(r, h, seg, color, x, y, z) {
    var m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg || 8), mat(color));
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    return m;
  }

  /* ================= 音效（WebAudio 合成，无外部资源） ================= */
  var audio = {
    ctx: null,
    ready: function () {
      if (!this.ctx) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        this.ctx = new Ctx();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    noise: function (duration, freq, gain) {
      var ctx = this.ready();
      if (!ctx) return;
      var buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = freq || 1200;
      filter.Q.value = 0.8;
      var g = ctx.createGain();
      g.gain.value = gain || 0.18;
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      src.connect(filter).connect(g).connect(ctx.destination);
      src.start();
    },
    tone: function (freq, duration, type, gain) {
      var ctx = this.ready();
      if (!ctx) return;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      g.gain.value = gain || 0.06;
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(g).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    },
    swing: function () { this.noise(0.16, 900, 0.1); },
    hit: function () { this.tone(130, 0.1, 'square', 0.09); this.noise(0.09, 500, 0.12); },
    block: function () { this.tone(680, 0.08, 'triangle', 0.06); this.noise(0.07, 2400, 0.08); },
    hurt: function () { this.tone(90, 0.18, 'sawtooth', 0.08); },
    shoot: function () { this.noise(0.12, 1800, 0.08); },
    death: function () { this.tone(70, 0.35, 'sawtooth', 0.07); },
    win: function () { var self = this; [520, 660, 780].forEach(function (f, i) { setTimeout(function () { self.tone(f, 0.22, 'triangle', 0.07); }, i * 140); }); },
    lose: function () { var self = this; [400, 320, 240].forEach(function (f, i) { setTimeout(function () { self.tone(f, 0.26, 'sawtooth', 0.06); }, i * 160); }); }
  };

  /* ================= 世界搭建 ================= */
  var ZONE = { x: 0, z: 0, r: 11 };
  var state = {
    running: false,
    paused: false,
    over: false,
    timeLeft: 180,
    progress: 0,
    kills: 0,
    deaths: 0,
    mapKey: 'snow',
    classKey: 'vanguard',
    wave: 1,
    waveTimer: 30
  };
  var units = [];
  var projectiles = [];
  var squad = [];
  var formation = 'follow';
  var shake = 0;
  var squadSignature = '';
  var player = null;
  var zoneRing = null;
  var zoneBeam = null;
  var gate = null;
  var ram = null;
  var slashTexture = null;
  var slashLoading = false;
  var torchLights = [];
  var keys = {};
  var cameraYaw = 0;
  var cameraPitch = 0.12;

  function seeded(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function buildSky(map) {
    var c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    var ctx = c.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#' + map.skyTop.toString(16).padStart(6, '0'));
    grad.addColorStop(1, '#' + map.skyBottom.toString(16).padStart(6, '0'));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 128);
    var tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.LinearFilter;
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(220, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    world.add(sky);
    return sky;
  }

  function buildGround(map) {
    var geo = new THREE.PlaneGeometry(210, 210, 42, 42);
    var colors = [];
    var pos = geo.attributes.position;
    var c1 = new THREE.Color(map.ground);
    var c2 = new THREE.Color(map.ground2);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var y = pos.getY(i);
      var n = (Math.sin(x * 0.08) + Math.cos(y * 0.07) + seeded(x * 3 + y * 7) * 0.7) / 3;
      var col = c1.clone().lerp(c2, Math.max(0, Math.min(1, n + 0.5)));
      colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    var ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    world.add(ground);

    /* 地面色斑，增加层次 */
    for (var k = 0; k < 26; k++) {
      var patch = new THREE.Mesh(
        new THREE.CircleGeometry(3 + seeded(k) * 6, 10),
        mat(map.ground2, { opacity: 0.35 })
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set((seeded(k * 2) - 0.5) * 150, 0.01, (seeded(k * 3) - 0.5) * 150);
      world.add(patch);
    }
  }

  function addWall(x, z, w, d, h, color) {
    var wall = box(w, h, d, color, x, h / 2, z);
    world.add(wall);
    /* 垛口 */
    var count = Math.floor(Math.max(w, d) / 2.2);
    for (var i = 0; i < count; i++) {
      var t = (i + 0.5) / count - 0.5;
      var cx = x + (w > d ? t * w : 0);
      var cz = z + (d >= w ? t * d : 0);
      var merlon = box(w > d ? 0.9 : 0.9, 0.55, 0.9, color, cx, h + 0.28, cz);
      world.add(merlon);
    }
  }

  function addTent(x, z, color, scale) {
    var s = scale || 1;
    var base = cyl(0, 1.9 * s, 2.4 * s, 4, color, x, 1.2 * s, z);
    base.rotation.y = Math.PI / 4;
    world.add(base);
    var top = cone(2.2 * s, 1.2 * s, 4, color, x, 3.0 * s, z);
    top.rotation.y = Math.PI / 4;
    world.add(top);
  }

  function addTorch(x, z, color) {
    var pole = cyl(0.07, 0.09, 3.2, 6, 0x3a2a1a, x, 1.6, z);
    world.add(pole);
    var flame = sph(0.22, 0xffb347, x, 3.3, z, { emissive: 0xff8c2a });
    world.add(flame);
    torchLights.push({ mesh: flame, seed: Math.random() * 10 });
    return flame;
  }

  function addRock(x, z, s, color) {
    var rock = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mat(color));
    rock.position.set(x, s * 0.5, z);
    rock.rotation.set(seeded(x) * 3, seeded(z) * 3, seeded(x + z) * 3);
    rock.castShadow = true;
    rock.receiveShadow = true;
    world.add(rock);
  }

  function addBanner(x, z, color) {
    world.add(cyl(0.06, 0.07, 4.4, 6, 0x3b2b1b, x, 2.2, z));
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), mat(color, { side: THREE.DoubleSide }));
    flag.position.set(x + 0.78, 3.7, z);
    world.add(flag);
  }

  function buildGate() {
    var g = new THREE.Group();
    var wood = 0x6a5238;
    g.add(box(15, 7, 1.2, wood, 0, 3.5, 0));
    for (var i = 0; i < 7; i++) {
      g.add(box(0.32, 7, 1.32, 0x4a3826, -6.3 + i * 2.1, 3.5, 0.05));
    }
    g.add(box(17, 1.1, 2.2, 0x5a4632, 0, 7.6, 0));
    g.add(box(17, 0.5, 1.6, 0x3f2f20, 0, 0.6, 0));
    /* 两侧门楼 */
    g.add(box(5, 9, 5, 0x7a6046, -10.5, 4.5, 0));
    g.add(box(5, 9, 5, 0x7a6046, 10.5, 4.5, 0));
    g.add(box(6, 0.9, 6, 0x5a4632, -10.5, 9.4, 0));
    g.add(box(6, 0.9, 6, 0x5a4632, 10.5, 9.4, 0));
    for (var m = 0; m < 5; m++) {
      g.add(box(0.8, 0.7, 0.8, 0x7a6046, -12.4 + m * 1.0, 10.1, 2.4));
      g.add(box(0.8, 0.7, 0.8, 0x7a6046, 8.6 + m * 1.0, 10.1, 2.4));
    }
    g.position.set(0, 0, -14);
    world.add(g);
    gate = { group: g, hp: 480, maxHp: 480, broken: false };

    /* 城头弓手：固定站位，俯射压制 */
    var wallCfg = {
      key: 'archer', name: '神射', glyph: '射',
      hp: 90, dmg: 10, speed: 0, range: 32, arc: 0.12,
      block: 0.1, cd: 1.9, stamina: 90, weapon: '角弓', color: 0x8f9f86, accent: 0x2f3a2a, ranged: true
    };
    [-10.5, 10.5].forEach(function (wx) {
      createUnit('archer', 'enemy', { x: wx, z: -14, y: 9.7, noMove: true, cfg: wallCfg });
    });
  }

  function buildRam() {
    var g = new THREE.Group();
    g.add(box(3.2, 0.5, 5.4, 0x5a3f28, 0, 1.15, 0));
    g.add(box(3.6, 0.32, 5.8, 0x3a2a1c, 0, 3.05, 0));
    for (var l = 0; l < 4; l++) {
      var lx = l % 2 === 0 ? -1.5 : 1.5;
      var lz = l < 2 ? 2.2 : -2.2;
      g.add(box(0.28, 2.0, 0.28, 0x4a3322, lx, 2.05, lz));
    }
    var beam = cyl(0.32, 0.32, 5.0, 10, 0x4a3322, 0, 1.6, 0);
    beam.rotation.x = Math.PI / 2;
    g.add(beam);
    var tipHead = cone(0.4, 0.7, 8, 0x9aa7b2, 0, 1.6, -2.9);
    tipHead.rotation.x = -Math.PI / 2;
    g.add(tipHead);
    for (var w = 0; w < 4; w++) {
      var wx = w % 2 === 0 ? -1.7 : 1.7;
      var wz = w < 2 ? 1.8 : -1.8;
      var wheel = cyl(0.55, 0.55, 0.3, 10, 0x3a2a1c, wx, 0.55, wz);
      wheel.rotation.z = Math.PI / 2;
      g.add(wheel);
    }
    g.position.set(0, 0, 8);
    world.add(g);
    ram = { group: g, cd: 0 };
  }

  function damageGate() {
    if (!gate || gate.broken) return;
    gate.hp = Math.max(0, gate.hp - 55);
    shake = Math.max(shake, 0.32);
    spawnSpark(new THREE.Vector3(0, 2.6, -13.2), 0xb08850);
    audio.hit();
    feed('冲车撞击城门 · 剩余耐久 <b>' + Math.round(gate.hp) + '</b>', 'wave');
    if (gate.hp <= 0) breakGate();
  }

  function breakGate() {
    gate.broken = true;
    gate.group.visible = false;
    shake = 0.7;
    audio.tone(110, 0.5, 'sawtooth', 0.12);
    toast('城门被撞开！攻入城内占领据点');
    feed('城门被撞开，全军突入', 'wave');
    /* 城头弓手下城反击 */
    units.forEach(function (u) {
      if (u.noMove) {
        u.noMove = false;
        u.group.position.set(u.group.position.x > 0 ? 8 : -8, 0, -11);
      }
    });
    for (var i = 0; i < 10; i++) {
      var debris = box(0.4, 0.4, 0.4, 0x5a4632, (Math.random() - 0.5) * 10, 0.8 + Math.random() * 2, -14 + (Math.random() - 0.5) * 3);
      world.add(debris);
    }
  }

  function buildZone() {
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(ZONE.r - 0.5, ZONE.r, 64),
      new THREE.MeshBasicMaterial({ color: 0xd8a24a, transparent: true, opacity: 0.75, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(ZONE.x, 0.03, ZONE.z);
    world.add(ring);
    zoneRing = ring;

    var beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.5, 26, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffca6b, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.set(ZONE.x, 13, ZONE.z);
    world.add(beam);
    zoneBeam = beam;

    var pole = cyl(0.09, 0.11, 6, 8, 0x4a3620, ZONE.x, 3, ZONE.z);
    world.add(pole);
    var flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), mat(0xd8a24a, { side: THREE.DoubleSide }));
    flag.position.set(ZONE.x + 1.1, 5.2, ZONE.z);
    world.add(flag);

    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      addTorch(ZONE.x + Math.cos(a) * (ZONE.r + 2), ZONE.z + Math.sin(a) * (ZONE.r + 2));
    }
  }

  /* 远景场景幕：把场景概念图作为战场天际线 */
  function addBackdrop(mapKey) {
    var tex = new THREE.TextureLoader().load('assets/img/' + (mapKey === 'pass' ? 'bg_pass.jpg' : 'bg_menu.jpg'));
    var backdropMat = new THREE.MeshBasicMaterial({
      map: tex, fog: false, depthWrite: false, transparent: true, opacity: 0.92
    });
    var front = new THREE.Mesh(new THREE.PlaneGeometry(460, 260), backdropMat);
    front.position.set(0, 26, -146);
    world.add(front);
    var back = new THREE.Mesh(new THREE.PlaneGeometry(460, 260), backdropMat);
    back.position.set(0, 26, 146);
    back.rotation.y = Math.PI;
    world.add(back);
  }

  function buildWorld(mapKey) {
    var map = MAPS[mapKey];
    /* 攻城图：城门在北侧，据点在门后 */
    ZONE.z = mapKey === 'pass' ? -30 : 0;
    scene.fog = new THREE.Fog(map.fog, 70, 210);
    sun.color.setHex(map.sun);
    sun.intensity = map.sunIntensity;
    sun.position.set(52, 78, 36);
    hemi.color.setHex(map.amb);
    hemi.groundColor.setHex(map.ground2);

    buildSky(map);
    buildGround(map);

    var wallColor = mapKey === 'snow' ? 0x8d99a4 : 0x6a5741;
    addWall(0, -58, 120, 3, 8, wallColor);
    addWall(-58, 0, 3, 120, 8, wallColor);
    addWall(58, 0, 3, 120, 8, wallColor);
    addWall(-34, 58, 52, 3, 8, wallColor);
    addWall(34, 58, 52, 3, 8, wallColor);

    /* 营地 */
    var allyCamp = mapKey === 'snow' ? 0x3b5a6b : 0x5b4630;
    var enemyCamp = 0x6b2f26;
    for (var i = 0; i < 5; i++) {
      addTent(-16 + i * 8, 48 + (i % 2) * 5, allyCamp, 1);
      addTent(-16 + i * 8, -48 - (i % 2) * 5, enemyCamp, 1);
    }
    addBanner(-22, 42, 0x2f6f7a);
    addBanner(22, 42, 0x2f6f7a);
    addBanner(-22, -42, 0xb8402f);
    addBanner(22, -42, 0xb8402f);

    /* 两侧岩石与雪松/枯树 */
    for (var r = 0; r < 30; r++) {
      var rx = (seeded(r * 5) - 0.5) * 180;
      var rz = (seeded(r * 7) - 0.5) * 180;
      if (Math.abs(rx) < 20 && Math.abs(rz) < 20) continue;
      addRock(rx, rz, 0.8 + seeded(r) * 1.8, map.rock);
    }

    if (mapKey === 'snow') {
      for (var t = 0; t < 18; t++) {
        var tx = (seeded(t * 11) - 0.5) * 170;
        var tz = (seeded(t * 13) - 0.5) * 170;
        if (Math.abs(tx) < 18 && Math.abs(tz) < 18) continue;
        world.add(cyl(0.16, 0.22, 4.2, 6, 0x3a2f22, tx, 2.1, tz));
        for (var l = 0; l < 3; l++) {
          var leaf = cone(1.5 - l * 0.35, 1.9, 7, 0x2f4437, tx, 3.4 + l * 0.95, tz);
          world.add(leaf);
        }
      }
    } else {
      for (var s = 0; s < 12; s++) {
        var sx = (seeded(s * 17) - 0.5) * 170;
        var sz = (seeded(s * 19) - 0.5) * 170;
        if (Math.abs(sx) < 18 && Math.abs(sz) < 18) continue;
        world.add(box(4, 3, 4, 0x4a3a2a, sx, 1.5, sz));
        world.add(box(3.2, 1.2, 3.2, 0x5a4632, sx, 3.4, sz));
      }
    }

    buildZone();
    addBackdrop(mapKey);

    if (mapKey === 'pass') {
      buildGate();
      buildRam();
      addTorch(-9.5, -11.2, 0xffb347);
      addTorch(9.5, -11.2, 0xffb347);
    }
  }

  /* ================= 角色模型 ================= */
  var shieldTexCache = null;
  function shieldTexture() {
    if (shieldTexCache) return shieldTexCache;
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var x = c.getContext('2d');
    x.fillStyle = '#7a2c22';
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#41170f'; x.lineWidth = 14;
    x.beginPath(); x.arc(128, 128, 116, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = '#c9a35a'; x.lineWidth = 5;
    x.beginPath(); x.arc(128, 128, 86, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.arc(128, 128, 54, 0, Math.PI * 2); x.stroke();
    for (var i = 0; i < 300; i++) {
      x.fillStyle = 'rgba(22,12,8,' + (0.05 + Math.random() * 0.16) + ')';
      x.beginPath();
      x.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 9, 0, Math.PI * 2);
      x.fill();
    }
    shieldTexCache = new THREE.CanvasTexture(c);
    return shieldTexCache;
  }

  /* ================= glTF 角色管线（真实网格 + 骨骼动画） ================= */
  var MODEL_SRC = {
    vanguard: { file: 'Knight.glb', gear: ['1H_Sword', 'Round_Shield'], attach: [] },
    cavalry: { file: 'Barbarian.glb', gear: ['Barbarian_Round_Shield'], attach: ['sword_1handed.gltf'] },
    archer: { file: 'Rogue.glb', gear: ['1H_Crossbow'], attach: [] },
    medic: { file: 'Mage.glb', gear: [], attach: ['dagger.gltf'] }
  };
  var GEAR_RE = /sword|shield|crossbow|spellbook|wand|staff/i;
  var ATTACK_CLIP = {
    vanguard: '1H_Melee_Attack_Slice_Diagonal',
    cavalry: '1H_Melee_Attack_Chop',
    archer: '1H_Ranged_Shoot',
    medic: '1H_Melee_Attack_Stab'
  };
  var charTemplates = {};
  var weaponTemplates = {};
  var charLoadState = 'idle';
  var charLoadCbs = [];
  var startQueued = false;

  function prepareTemplate(root, animations) {
    root.updateMatrixWorld(true);
    var bbox = new THREE.Box3().setFromObject(root);
    var rawH = Math.max(0.001, bbox.max.y - bbox.min.y);
    var scale = 1.92 / rawH;
    var holder = new THREE.Group();
    root.scale.setScalar(scale);
    root.position.y = -bbox.min.y * scale;
    holder.add(root);
    holder.traverse(function (o) {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      if (o.geometry) o.geometry.__shared = true;
      if (o.material) {
        o.material.__shared = true;
        if (o.material.map) o.material.map.encoding = THREE.LinearEncoding;
      }
    });
    return { scene: holder, animations: animations || [] };
  }

  /* 异步加载四套角色模板与武器，完成后回调；失败则回退程序化角色 */
  function ensureCharacterModels(cb) {
    if (charLoadState === 'ready') { if (cb) cb(true); return; }
    if (charLoadState === 'failed') { if (cb) cb(false); return; }
    if (cb) charLoadCbs.push(cb);
    if (charLoadState === 'loading') return;
    if (!window.GLTFLoader) { charLoadState = 'failed'; flushLoad(false); return; }
    charLoadState = 'loading';

    var loader = new window.GLTFLoader();
    var keys = Object.keys(MODEL_SRC);
    var pending = keys.length;

    function flushLoad(ok) {
      var list = charLoadCbs.slice();
      charLoadCbs.length = 0;
      list.forEach(function (f) { f(ok); });
    }

    function loadWeapons() {
      var files = [];
      keys.forEach(function (k) {
        MODEL_SRC[k].attach.forEach(function (f) { if (files.indexOf(f) < 0) files.push(f); });
      });
      if (!files.length) { charLoadState = 'ready'; flushLoad(true); return; }
      var left = files.length;
      files.forEach(function (f) {
        function done() {
          left -= 1;
          if (left === 0) { charLoadState = 'ready'; flushLoad(true); }
        }
        loader.load('assets/models/weapons/' + f, function (gltf) {
          weaponTemplates[f] = gltf.scene;
          done();
        }, undefined, done);
      });
    }

    keys.forEach(function (key) {
      loader.load('assets/models/' + MODEL_SRC[key].file, function (gltf) {
        charTemplates[key] = prepareTemplate(gltf.scene, gltf.animations);
        pending -= 1;
        if (pending === 0) loadWeapons();
      }, undefined, function () {
        pending -= 1;
        if (pending > 0) return;
        if (Object.keys(charTemplates).length === 0) { charLoadState = 'failed'; flushLoad(false); }
        else loadWeapons();
      });
    });
  }

  function buildHorse(trim) {
    var horse = new THREE.Group();
    horse.add(box(1.9, 0.72, 0.66, 0x5a3f2a, 0, 1.05, 0));
    horse.add(box(0.5, 0.9, 0.5, 0x5a3f2a, 0, 1.45, 0.72));
    horse.add(box(0.42, 0.4, 0.62, 0x4a3322, 0, 1.85, 0.92));
    horse.add(box(0.16, 1.0, 0.16, 0x4a3322, -0.72, 0.5, 0.24));
    horse.add(box(0.16, 1.0, 0.16, 0x4a3322, 0.72, 0.5, 0.24));
    horse.add(box(0.16, 1.0, 0.16, 0x4a3322, -0.72, 0.5, -0.24));
    horse.add(box(0.16, 1.0, 0.16, 0x4a3322, 0.72, 0.5, -0.24));
    horse.add(box(0.1, 0.7, 0.12, 0x2f2118, 0, 1.0, -0.98));
    horse.add(box(2.0, 0.3, 0.72, trim, 0, 1.42, 0));
    horse.add(box(1.7, 0.46, 0.07, trim, 0, 1.18, 0.35));
    horse.add(box(1.7, 0.46, 0.07, trim, 0, 1.18, -0.35));
    horse.add(box(0.52, 0.4, 0.54, 0x9aa7b2, 0, 1.92, 0.94));
    horse.add(cone(0.08, 0.3, 6, 0xa33a2a, 0, 2.28, 0.9));
    return horse;
  }

  function makeModelCharacter(classKey, team) {
    var cfg = CLASSES[classKey];
    var isAlly = team === 'player';
    var tpl = charTemplates[classKey];
    var g = new THREE.Group();
    var parts = {};

    var inner = window.cloneSkinned ? window.cloneSkinned(tpl.scene) : tpl.scene.clone(true);
    g.add(inner);

    var handR = null;
    var keepGear = MODEL_SRC[classKey].gear;
    inner.traverse(function (o) {
      if (!handR && (o.name === 'handslot.r' || o.name === 'hand.r')) handR = o;
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      o.material = o.material.clone();
      if (o.material.map) o.material.map.encoding = THREE.LinearEncoding;
      if (o.material.emissive) o.material.emissive.setHex(0x000000);
      if (!isAlly && o.material.color) {
        o.material.color.lerp(new THREE.Color(0x8c3a2e), 0.42).multiplyScalar(0.82);
      }
    });

    /* 只保留本职业的那件自带装备，其余（多套刀盾）隐藏 */
    inner.traverse(function (o) {
      if (o === inner || !GEAR_RE.test(o.name || '')) return;
      if (keepGear.indexOf(o.name) >= 0) return;
      o.visible = false;
    });

    MODEL_SRC[classKey].attach.forEach(function (f) {
      var src = weaponTemplates[f];
      if (!src || !handR) return;
      var w = src.clone(true);
      w.traverse(function (o) {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.frustumCulled = false;
        o.material = o.material.clone();
        if (o.material.map) o.material.map.encoding = THREE.LinearEncoding;
        if (!isAlly && o.material.color) o.material.color.lerp(new THREE.Color(0x8c3a2e), 0.32);
      });
      handR.add(w);
    });

    if (cfg.mounted) {
      var horse = buildHorse(isAlly ? 0xd8a24a : 0xc25a48);
      g.add(horse);
      parts.horse = horse;
      inner.position.y = 0.58;
    }

    /* 动画状态机 */
    var clips = {};
    tpl.animations.forEach(function (c) { clips[c.name] = c; });
    var mixer = new THREE.AnimationMixer(inner);
    var actions = {};
    var currentName = '';
    var anim = {
      mixer: mixer,
      play: function (name, opts) {
        opts = opts || {};
        if (!clips[name]) return;
        if (!opts.force && currentName === name) return;
        var next = actions[name];
        if (!next) { next = mixer.clipAction(clips[name]); actions[name] = next; }
        var prev = actions[currentName];
        next.reset();
        next.setLoop(opts.once ? THREE.LoopOnce : THREE.LoopRepeat, opts.once ? 1 : Infinity);
        next.clampWhenFinished = Boolean(opts.once);
        next.timeScale = opts.speed || 1;
        next.setEffectiveWeight(1);
        next.play();
        if (prev && prev !== next) next.crossFadeFrom(prev, opts.fade === undefined ? 0.16 : opts.fade, false);
        currentName = name;
      },
      attack: function () {
        var n = ATTACK_CLIP[classKey];
        if (!clips[n]) n = '1H_Melee_Attack_Chop';
        anim.play(n, { once: true, force: true, speed: 2.6, fade: 0.05 });
      }
    };
    parts.anim = anim;
    anim.play(cfg.mounted ? 'Sit_Chair_Idle' : 'Idle', { fade: 0 });

    var barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x1a1010, transparent: true, opacity: 0.75, depthWrite: false })
    );
    var barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.26, 0.1),
      new THREE.MeshBasicMaterial({ color: isAlly ? 0x5ac98b : 0xd3503f, transparent: true, depthWrite: false })
    );
    barBg.position.set(0, cfg.mounted ? 3.1 : 2.35, 0);
    barFill.position.set(0, cfg.mounted ? 3.1 : 2.35, 0.001);
    g.add(barBg, barFill);
    parts.hpBg = barBg;
    parts.hpFill = barFill;

    return { group: g, parts: parts, height: cfg.mounted ? 3.0 : 2.2 };
  }

  /* 每帧驱动骨骼动作：待机 / 行走 / 奔跑 / 格挡 / 攻击 */
  function updateUnitAnim(unit, dt) {
    var a = unit.parts.anim;
    if (!a) return;
    /* AI 的攻击计时不会自增，这里补上，否则会卡在出刀姿势 */
    if (!unit.isPlayer && unit.attackAnim > 0) {
      unit.attackAnim += dt;
      if (unit.attackAnim > 0.42) unit.attackAnim = 0;
    }
    var moved = 0;
    if (typeof unit._lastX === 'number') {
      var dx = unit.group.position.x - unit._lastX;
      var dz = unit.group.position.z - unit._lastZ;
      moved = Math.min(14, Math.sqrt(dx * dx + dz * dz) / Math.max(0.001, dt));
    }
    unit._lastX = unit.group.position.x;
    unit._lastZ = unit.group.position.z;

    if (unit.attackAnim > 0) {
      if (!unit._atkPlaying) {
        unit._atkPlaying = true;
        a.attack();
      }
    } else {
      unit._atkPlaying = false;
      var want;
      if (unit.cfg.mounted) want = unit.blocking ? 'Blocking' : 'Sit_Chair_Idle';
      else if (unit.blocking) want = 'Blocking';
      else if (moved > 6.2) want = 'Running_A';
      else if (moved > 0.35) want = 'Walking_A';
      else want = 'Idle';
      a.play(want);
    }
    a.mixer.update(dt);
  }

  function makeCharacter(classKey, team) {
    if (charTemplates[classKey]) return makeModelCharacter(classKey, team);
    return makeProceduralCharacter(classKey, team);
  }

  /* 程序化低模角色（模型未就绪时的兜底） */
  function makeProceduralCharacter(classKey, team) {
    var cfg = CLASSES[classKey];
    var isAlly = team === 'player';
    var armor = isAlly ? cfg.color : 0x7d4a42;
    var trim = isAlly ? 0xd8a24a : 0xc25a48;
    var cloth = isAlly ? 0x2f4652 : 0x4a2622;

    var g = new THREE.Group();
    var parts = {};

    /* 腿 */
    parts.legL = box(0.24, 0.72, 0.26, cloth, -0.17, 0.36, 0);
    parts.legR = box(0.24, 0.72, 0.26, cloth, 0.17, 0.36, 0);
    g.add(parts.legL, parts.legR);

    /* 躯干 + 甲裙 */
    var torso = box(0.64, 0.72, 0.38, armor, 0, 1.05, 0);
    g.add(torso);
    g.add(box(0.7, 0.18, 0.42, trim, 0, 1.38, 0));
    g.add(box(0.66, 0.26, 0.4, cloth, 0, 0.68, 0));

    /* 肩甲 */
    g.add(box(0.24, 0.16, 0.4, trim, -0.4, 1.3, 0));
    g.add(box(0.24, 0.16, 0.4, trim, 0.4, 1.3, 0));

    /* 札甲：三层叠压甲片 */
    for (var row = 0; row < 3; row++) {
      for (var col = 0; col < 3; col++) {
        g.add(box(0.18, 0.15, 0.05, row === 1 ? trim : 0x8d97a0, (col - 1) * 0.2, 1.28 - row * 0.17, -0.215));
      }
    }

    /* 头与头盔 */
    g.add(sph(0.19, 0xe0b58f, 0, 1.63, 0));
    var helm = cone(0.26, 0.3, 10, trim, 0, 1.79, 0);
    g.add(helm);
    g.add(box(0.05, 0.16, 0.2, trim, 0, 1.66, -0.19));
    /* 红缨盔饰 */
    g.add(cone(0.07, 0.38, 6, 0xa33a2a, 0, 2.04, 0.02));
    /* 护颊 */
    g.add(box(0.07, 0.2, 0.24, trim, -0.22, 1.66, 0));
    g.add(box(0.07, 0.2, 0.24, trim, 0.22, 1.66, 0));

    /* 手臂 */
    g.add(box(0.16, 0.52, 0.16, armor, -0.4, 1.02, 0));
    g.add(box(0.16, 0.52, 0.16, armor, 0.4, 1.02, 0));

    /* 武器枢轴 */
    var pivot = new THREE.Group();
    pivot.position.set(0.42, 1.05, 0);
    g.add(pivot);
    parts.weaponPivot = pivot;

    if (classKey === 'archer') {
      var bow = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 18, Math.PI * 1.05), mat(0x6b4a2a));
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      bow.position.set(0, 0.1, 0.42);
      pivot.add(bow);
      parts.shield = null;
      /* 箭囊 */
      g.add(cyl(0.12, 0.12, 0.5, 8, 0x5a3a22, -0.34, 1.0, 0.22));
      /* 破边披风 */
      var cloak = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.98), mat(0x7a2f27, { side: THREE.DoubleSide }));
      cloak.position.set(0, 1.12, 0.24);
      cloak.rotation.x = 0.14;
      g.add(cloak);
      parts.cloak = cloak;
    } else if (classKey === 'cavalry') {
      var lance = cyl(0.045, 0.045, 3.4, 8, 0x8a6a3a, 0, 0.2, 1.4);
      lance.rotation.x = Math.PI / 2;
      pivot.add(lance);
      var tip = cone(0.11, 0.42, 8, 0xb9c4cc, 0, 0.2, 3.18);
      tip.rotation.x = Math.PI / 2;
      pivot.add(tip);
      parts.shield = null;
    } else {
      var blade = box(0.07, 0.9, 0.14, 0xc9d4dc, 0, 0.5, 0.1);
      pivot.add(blade);
      pivot.add(box(0.2, 0.1, 0.22, 0x6b4a2a, 0, 0.06, 0.08));
      if (classKey === 'vanguard') {
        var shield = new THREE.Mesh(
          new THREE.CylinderGeometry(0.44, 0.44, 0.08, 16),
          new THREE.MeshStandardMaterial({ map: shieldTexture(), roughness: 0.86, metalness: 0.1 })
        );
        shield.rotation.z = Math.PI / 2;
        shield.position.set(-0.52, 1.02, 0.12);
        g.add(shield);
        g.add(cyl(0.12, 0.12, 0.22, 8, 0xc9c2b4, -0.56, 1.02, 0.12));
        parts.shield = shield;
      } else if (classKey === 'medic') {
        /* 药箱与药囊 */
        g.add(box(0.34, 0.3, 0.18, 0x6b4a2a, 0, 1.16, 0.26));
        g.add(box(0.36, 0.04, 0.2, 0xc9a35a, 0, 1.31, 0.26));
        g.add(sph(0.11, 0x3f5a3a, -0.32, 0.86, 0.16));
        parts.shield = null;
      } else {
        parts.shield = null;
      }
    }

    /* 战马 */
    if (cfg.mounted) {
      var horse = new THREE.Group();
      horse.add(box(1.9, 0.72, 0.66, 0x5a3f2a, 0, 1.05, 0));
      horse.add(box(0.5, 0.9, 0.5, 0x5a3f2a, 0, 1.45, 0.72));
      horse.add(box(0.42, 0.4, 0.62, 0x4a3322, 0, 1.85, 0.92));
      horse.add(box(0.16, 1.0, 0.16, 0x4a3322, -0.72, 0.5, 0.24));
      horse.add(box(0.16, 1.0, 0.16, 0x4a3322, 0.72, 0.5, 0.24));
      horse.add(box(0.16, 1.0, 0.16, 0x4a3322, -0.72, 0.5, -0.24));
      horse.add(box(0.16, 1.0, 0.16, 0x4a3322, 0.72, 0.5, -0.24));
      horse.add(box(0.1, 0.7, 0.12, 0x2f2118, 0, 1.0, -0.98));
      /* 马铠：当胸、搭后、两侧与面甲 */
      horse.add(box(2.0, 0.3, 0.72, trim, 0, 1.42, 0));
      horse.add(box(1.7, 0.46, 0.07, trim, 0, 1.18, 0.35));
      horse.add(box(1.7, 0.46, 0.07, trim, 0, 1.18, -0.35));
      horse.add(box(0.52, 0.4, 0.54, 0x9aa7b2, 0, 1.92, 0.94));
      horse.add(cone(0.08, 0.3, 6, 0xa33a2a, 0, 2.28, 0.9));
      g.add(horse);
      parts.horse = horse;
      torso.position.y = 1.95;
      parts.legL.position.y = 1.26;
      parts.legR.position.y = 1.26;
      parts.legL.position.x = -0.22;
      parts.legR.position.x = 0.22;
      pivot.position.y = 1.95;
      g.children.forEach(function (child) {
        if (child !== horse && child.position.y < 1.5) child.position.y += 0.9;
      });
    }

    /* 头顶血条（敌方显示） */
    var barBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x1a1010, transparent: true, opacity: 0.75, depthWrite: false })
    );
    var barFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.26, 0.1),
      new THREE.MeshBasicMaterial({ color: isAlly ? 0x5ac98b : 0xd3503f, transparent: true, depthWrite: false })
    );
    barBg.position.set(0, 2.35, 0);
    barFill.position.set(0, 2.35, 0.001);
    g.add(barBg, barFill);
    parts.hpBg = barBg;
    parts.hpFill = barFill;

    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); } });

    return { group: g, parts: parts, height: cfg.mounted ? 3.0 : 2.2 };
  }

  /* ================= 单位 ================= */
  function createUnit(classKey, team, opts) {
    opts = opts || {};
    var cfg = opts.cfg || CLASSES[classKey];
    var model = makeCharacter(classKey, team);
    model.group.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    world.add(model.group);

    var unit = {
      id: Math.random().toString(36).slice(2),
      team: team,
      classKey: classKey,
      cfg: cfg,
      group: model.group,
      parts: model.parts,
      height: model.height,
      hp: cfg.hp,
      maxHp: cfg.hp,
      stamina: cfg.stamina,
      maxStamina: cfg.stamina,
      yaw: opts.yaw || (team === 'player' ? Math.PI : 0),
      vel: new THREE.Vector3(),
      attackTimer: 0,
      attackAnim: 0,
      cdTimer: 0,
      blocking: false,
      rollTimer: 0,
      dead: false,
      respawnTimer: 0,
      bot: team === 'enemy' || opts.allyAI,
      ai: { think: 0, target: null, strafe: 1, blockTimer: 0 },
      speed: cfg.speed,
      hitFlash: 0,
      isPlayer: false,
      squad: Boolean(opts.squad),
      slot: opts.slot || 0,
      orderUntil: 0,
      ammo: 5,
      ammoTimer: 0,
      combo: 0,
      comboMul: 1,
      comboTimer: 0,
      chargeCd: 0,
      noMove: Boolean(opts.noMove),
      homeX: opts.x || 0,
      homeY: opts.y || 0,
      homeZ: opts.z || 0,
      formationBlock: false
    };
    model.group.rotation.y = unit.yaw;
    units.push(unit);
    return unit;
  }

  function spawnPositions(team, count) {
    var list = [];
    for (var i = 0; i < count; i++) {
      var angle = (i / count) * Math.PI - Math.PI / 2;
      var spread = 6 + (i % 2) * 3;
      list.push({
        x: Math.cos(angle) * spread,
        z: team === 'player' ? 46 : -46,
        yaw: team === 'player' ? 0 : Math.PI
      });
    }
    return list;
  }

  /* ================= 战斗 ================= */
  function showDamage(pos, value, crit) {
    var v = pos.clone();
    v.y += 2;
    v.project(camera);
    if (v.z > 1) return;
    var el = document.createElement('div');
    el.className = 'dmg' + (crit ? ' crit' : '');
    el.textContent = '-' + value;
    el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
    el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 720);
  }

  function hitmark() {
    var el = document.getElementById('hitmark');
    el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 130);
  }

  function damageUnit(attacker, target, amount, crit) {
    if (target.dead) return;
    var finalDamage = amount;
    if (target.blocking && target.rollTimer <= 0) {
      var toAttacker = new THREE.Vector3().subVectors(attacker.group.position, target.group.position).normalize();
      var facing = new THREE.Vector3(-Math.sin(target.yaw), 0, -Math.cos(target.yaw));
      if (facing.dot(toAttacker) > 0.25) {
        finalDamage = Math.round(amount * (1 - target.cfg.block));
        if (target.isPlayer) audio.block();
        spawnSpark(target.group.position, 0xbfd8e6);
      }
    }
    if (target.formationBlock && !target.blocking) {
      finalDamage = Math.round(finalDamage * 0.7);
    }
    target.hp -= finalDamage;
    target.hitFlash = 0.16;
    showDamage(target.group.position, finalDamage, crit);
    if (target.isPlayer) {
      audio.hurt();
      flashVignette();
    }
    if (attacker.isPlayer) { audio.hit(); hitmark(); }

    if (target.hp <= 0) killUnit(target, attacker);
  }

  function killUnit(unit, killer) {
    unit.dead = true;
    unit.hp = 0;
    unit.blocking = false;
    unit.respawnTimer = unit.isPlayer ? 4 : 5;
    unit.group.visible = false;
    audio.death();
    if (killer) {
      feed('<b>' + unitLabel(killer) + '</b> 击败 ' + unitLabel(unit), unit.isPlayer ? 'wave' : '');
    }
    if (killer && killer.isPlayer) {
      state.kills += 1;
      toast('击杀 +1');
    }
    if (unit.isPlayer) {
      state.deaths += 1;
      toast('你被击倒，4 秒后在营地复活');
      flashVignette(1);
    }
    updateHud();
  }

  function respawn(unit) {
    if (unit.noMove) {
      unit.dead = false;
      unit.hp = unit.maxHp;
      unit.group.visible = true;
      unit.group.position.set(unit.homeX, unit.homeY, unit.homeZ);
      return;
    }
    var pos;
    if (unit.squad && player && !player.dead) {
      pos = {
        x: player.group.position.x + (Math.random() - 0.5) * 6,
        z: player.group.position.z + (Math.random() - 0.5) * 6,
        yaw: player.group.rotation.y
      };
    } else {
      pos = spawnPositions(unit.team, 1)[0];
    }
    unit.dead = false;
    unit.hp = unit.maxHp;
    unit.stamina = unit.maxStamina;
    unit.group.visible = true;
    unit.group.position.set(pos.x + (Math.random() - 0.5) * 4, 0, pos.z + (Math.random() - 0.5) * 4);
    unit.yaw = pos.yaw;
    unit.group.rotation.y = unit.yaw;
    unit.attackTimer = 0;
    unit.cdTimer = 0;
    unit.rollTimer = 0;
  }

  function spawnSpark(pos, color) {
    var geo = new THREE.SphereGeometry(0.08, 6, 5);
    for (var i = 0; i < 6; i++) {
      var s = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 1 }));
      s.position.copy(pos).add(new THREE.Vector3(0, 1.1, 0));
      s.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4 + 1, (Math.random() - 0.5) * 5);
      s.userData.life = 0.45;
      world.add(s);
      projectiles.push({ spark: true, mesh: s, life: 0.45 });
    }
  }

  function startAttack(unit) {
    if (unit.dead || unit.cdTimer > 0 || unit.rollTimer > 0) return;
    if (unit.stamina < 12) return;
    unit.stamina -= 12;
    unit.cdTimer = unit.cfg.cd;
    unit.attackAnim = 0.001;

    /* 玩家三段连击：第三段伤害最高 */
    if (unit.isPlayer) {
      unit.combo = unit.comboTimer > 0 ? Math.min(3, unit.combo + 1) : 1;
      unit.comboTimer = 0.9;
      unit.comboMul = [1, 1.14, 1.42][unit.combo - 1];
      if (unit.combo >= 2) {
        var comboBox = document.getElementById('comboBox');
        var comboNum = document.getElementById('comboNum');
        if (comboBox && comboNum) {
          comboNum.textContent = String(unit.combo);
          comboBox.classList.add('show');
        }
      }
    }

    if (unit.cfg.ranged) {
      audio.shoot();
      setTimeout(function () { if (!unit.dead) shootArrow(unit); }, 120);
    } else {
      audio.swing();
      setTimeout(function () { if (!unit.dead) meleeHit(unit); }, 130);
    }
  }

  function meleeHit(unit) {
    var facing = new THREE.Vector3(-Math.sin(unit.yaw), 0, -Math.cos(unit.yaw));
    var best = null;
    var bestDist = Infinity;
    units.forEach(function (other) {
      if (other.team === unit.team || other.dead) return;
      var to = new THREE.Vector3().subVectors(other.group.position, unit.group.position);
      to.y = 0;
      var dist = to.length();
      if (dist > unit.cfg.range + 0.9) return;
      to.normalize();
      if (facing.dot(to) < Math.cos(unit.cfg.arc / 2)) return;
      if (dist < bestDist) { bestDist = dist; best = other; }
    });
    if (!best) return;
    var crit = Math.random() < 0.18;
    var base = unit.cfg.dmg * (crit ? 1.8 : 1);
    if (unit.isPlayer) base *= unit.comboMul || 1;
    if (unit.cfg.mounted) {
      var speed = unit.vel.length();
      if (speed > 5) base *= 1.35;
    }
    damageUnit(unit, best, Math.round(base), crit);
    spawnSpark(best.group.position, 0xffd08a);

    /* 击退 */
    var push = new THREE.Vector3().subVectors(best.group.position, unit.group.position).setY(0).normalize().multiplyScalar(unit.cfg.mounted ? 1.6 : 0.7);
    best.group.position.add(push);
  }

  function shootArrow(unit) {
    var start = unit.group.position.clone();
    start.y += 1.6;
    var dir;
    if (unit.noMove && player && !player.dead) {
      /* 城头弓手带俯角瞄准 */
      dir = player.group.position.clone().setY(1.2).sub(start).normalize();
    } else {
      dir = new THREE.Vector3(-Math.sin(unit.yaw), 0, -Math.cos(unit.yaw));
    }
    var arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 5), mat(0xd9c9a3));
    arrow.rotation.x = Math.PI / 2;
    arrow.position.copy(start);
    arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    world.add(arrow);
    projectiles.push({
      mesh: arrow,
      dir: dir,
      speed: 42,
      owner: unit,
      life: 1.2
    });
  }

  /* 飞刀：辅助远程武器，独立伤害与弹道 */
  function throwKnife(unit) {
    if (unit.dead || unit.ammo <= 0) {
      toast('飞刀已用尽，等待补充');
      return;
    }
    unit.ammo -= 1;
    unit.ammoTimer = 7;
    var start = unit.group.position.clone();
    start.y += 1.5;
    var dir = new THREE.Vector3(-Math.sin(unit.yaw), 0, -Math.cos(unit.yaw));
    var knife = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), mat(0xc9d4dc));
    knife.position.copy(start);
    knife.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    world.add(knife);
    projectiles.push({ mesh: knife, dir: dir, speed: 34, owner: unit, life: 0.9, damage: 30, crit: true });
    audio.shoot();
  }

  /* 战场播报 */
  function feed(text, cls) {
    var box = document.getElementById('killfeed');
    if (!box) return;
    var div = document.createElement('div');
    if (cls) div.className = cls;
    div.innerHTML = text;
    box.appendChild(div);
    while (box.children.length > 4) box.removeChild(box.firstChild);
    setTimeout(function () { div.remove(); }, 4200);
  }

  /* 亲兵结阵 / 散开 */
  function toggleFormation() {
    formation = formation === 'wall' ? 'follow' : 'wall';
    var ft = document.getElementById('formationText');
    if (ft) ft.textContent = formation === 'wall' ? '盾墙' : '跟随';
    toast(formation === 'wall' ? '亲兵结阵：盾墙' : '亲兵散开：跟随');
    feed(formation === 'wall' ? '亲兵结成盾墙，正面减伤 30%' : '亲兵恢复跟随阵型', 'wave');
    audio.tone(formation === 'wall' ? 300 : 440, 0.16, 'triangle', 0.06);
  }

  /* 亲兵冲锋指令 */
  function orderSquad() {
    if (!player || player.dead) return;
    var until = performance.now() + 9000;
    var count = 0;
    squad.forEach(function (u) { if (!u.dead) { u.orderUntil = until; count += 1; } });
    if (count) {
      toast('亲兵冲锋！');
      feed('你下令亲兵冲锋', 'wave');
      audio.tone(520, 0.18, 'triangle', 0.06);
    } else {
      toast('亲兵全部阵亡，等待重整');
    }
  }

  function unitLabel(u) {
    if (!u) return '战场';
    if (u.isPlayer) return '你';
    return CLASSES[u.classKey].name + (u.team === 'enemy' ? '兵' : '亲兵');
  }

  /* 敌军增援波次 */
  function spawnWave() {
    var alive = 0;
    units.forEach(function (u) { if (u.team === 'enemy' && !u.dead) alive += 1; });
    if (alive >= 10) return;
    var pool = ['vanguard', 'archer', 'cavalry', 'medic'];
    for (var i = 0; i < 2; i++) {
      createUnit(pool[Math.floor(Math.random() * pool.length)], 'enemy', {
        x: (Math.random() - 0.5) * 24,
        z: -46 - Math.random() * 4,
        yaw: Math.PI
      });
    }
    state.wave += 1;
    toast('敌军增援抵达 · 第 ' + state.wave + ' 波');
    feed('敌军增援 · 第 ' + state.wave + ' 波抵达', 'wave');
  }

  function updateProjectiles(dt) {
    for (var i = projectiles.length - 1; i >= 0; i--) {
      var p = projectiles[i];
      if (p.spark) {
        p.life -= dt;
        p.mesh.userData.vel.y -= 9.8 * dt;
        p.mesh.position.addScaledVector(p.mesh.userData.vel, dt);
        p.mesh.material.opacity = Math.max(0, p.life / 0.45);
        if (p.life <= 0) { world.remove(p.mesh); projectiles.splice(i, 1); }
        continue;
      }
      p.life -= dt;
      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      var hit = null;
      for (var u = 0; u < units.length; u++) {
        var target = units[u];
        if (target.dead || target.team === p.owner.team) continue;
        if (p.mesh.position.distanceTo(target.group.position.clone().setY(1.1)) < 1.1) { hit = target; break; }
      }
      if (hit) {
        damageUnit(p.owner, hit, p.damage || p.owner.cfg.dmg, Boolean(p.crit));
        spawnSpark(hit.group.position, 0xffe0a8);
        world.remove(p.mesh);
        projectiles.splice(i, 1);
        continue;
      }
      if (p.life <= 0 || p.mesh.position.length() > 160) {
        world.remove(p.mesh);
        projectiles.splice(i, 1);
      }
    }
  }

  /* ================= AI ================= */
  function followFormation(unit, dt) {
    if (!player || player.dead) return;
    var wall = formation === 'wall';
    var offsets = wall
      ? [[-3.6, -2.4], [-1.2, -2.4], [1.2, -2.4], [3.6, -2.4]]
      : [[-2.5, 1.8], [2.5, 1.8], [-1.5, 3.6], [1.5, 3.6]];
    var off = offsets[unit.slot % offsets.length];
    var rot = player.group.rotation.y;
    var tx = player.group.position.x + Math.cos(rot) * off[0] + Math.sin(rot) * off[1];
    var tz = player.group.position.z - Math.sin(rot) * off[0] + Math.cos(rot) * off[1];
    var to = new THREE.Vector3(tx - unit.group.position.x, 0, tz - unit.group.position.z);
    var dist = to.length();
    if (dist > 1.3) {
      to.normalize();
      unit.group.position.addScaledVector(to, Math.min(unit.speed * 0.95, dist * 3) * dt);
      unit.yaw = Math.atan2(-to.x, -to.z);
      unit.group.rotation.y = unit.yaw;
      unit.vel.copy(to).multiplyScalar(unit.speed);
      unit.formationBlock = false;
    } else {
      unit.vel.multiplyScalar(0.8);
      unit.yaw = player.group.rotation.y;
      unit.group.rotation.y += shortestAngle(unit.yaw - unit.group.rotation.y) * Math.min(1, dt * 8);
      unit.formationBlock = wall;
    }
    clampToArena(unit);
  }

  function updateBot(unit, dt) {
    if (unit.dead) return;

    /* 城头弓手：固定位置，俯射 */
    if (unit.noMove) {
      var tgt = null;
      var td = Infinity;
      units.forEach(function (o) {
        if (o.team === unit.team || o.dead) return;
        var d = o.group.position.distanceTo(unit.group.position);
        if (d < td) { td = d; tgt = o; }
      });
      if (tgt) {
        unit.yaw = Math.atan2(-(tgt.group.position.x - unit.group.position.x), -(tgt.group.position.z - unit.group.position.z));
        unit.group.rotation.y = unit.yaw;
        if (td < unit.cfg.range) startAttack(unit);
      }
      return;
    }

    /* 亲兵：无敌人时跟随阵型，收到冲锋令或近敌时投入战斗 */
    if (unit.squad) {
      unit.formationBlock = false;
      var nearest = null;
      var nearestDist = Infinity;
      units.forEach(function (other) {
        if (other.team === unit.team || other.dead) return;
        var d = other.group.position.distanceTo(unit.group.position);
        if (d < nearestDist) { nearestDist = d; nearest = other; }
      });
      var ordered = unit.orderUntil > performance.now();
      if (ordered && nearestDist > 14) {
        var toZone = new THREE.Vector3(ZONE.x - unit.group.position.x, 0, ZONE.z - unit.group.position.z);
        if (toZone.length() > 2.5) {
          toZone.normalize();
          unit.group.position.addScaledVector(toZone, unit.speed * 0.82 * dt);
          unit.yaw = Math.atan2(-toZone.x, -toZone.z);
          unit.group.rotation.y = unit.yaw;
          unit.vel.copy(toZone).multiplyScalar(unit.speed * 0.82);
          clampToArena(unit);
          return;
        }
      }
      if (!nearest || (nearestDist > 15 && !ordered)) {
        followFormation(unit, dt);
        return;
      }
    }

    var ai = unit.ai;
    ai.think -= dt;
    if (ai.think <= 0 || !ai.target || ai.target.dead) {
      ai.think = 0.4 + Math.random() * 0.5;
      var best = null;
      var bestDist = Infinity;
      units.forEach(function (other) {
        if (other.team === unit.team || other.dead) return;
        var d = other.group.position.distanceTo(unit.group.position);
        if (d < bestDist) { bestDist = d; best = other; }
      });
      ai.target = best;
      ai.strafe = Math.random() > 0.5 ? 1 : -1;
    }

    var target = ai.target;
    if (!target) return;
    var to = new THREE.Vector3().subVectors(target.group.position, unit.group.position);
    to.y = 0;
    var dist = to.length();
    to.normalize();
    unit.yaw = Math.atan2(-to.x, -to.z);
    unit.group.rotation.y = unit.yaw;

    var desired = new THREE.Vector3();
    if (unit.cfg.ranged) {
      if (dist > 16) desired.add(to);
      else if (dist < 9) desired.addScaledVector(to, -1);
      else desired.addScaledVector(new THREE.Vector3(-to.z, 0, to.x), ai.strafe * 0.6);
    } else {
      if (dist > unit.cfg.range - 0.2) desired.add(to);
      else if (dist < unit.cfg.range - 1.6) desired.addScaledVector(to, -0.5);
      if (dist < unit.cfg.range + 0.4) {
        ai.blockTimer -= dt;
        unit.blocking = ai.blockTimer > 0;
        if (ai.blockTimer <= -1.2) ai.blockTimer = Math.random() < 0.35 ? 0.6 : 0;
        startAttack(unit);
      }
    }
    if (unit.cfg.ranged && dist < unit.cfg.range) startAttack(unit);

    var step = unit.speed * 0.62 * dt;
    unit.group.position.addScaledVector(desired.normalize(), step);
    unit.vel.copy(desired).multiplyScalar(unit.speed * 0.62);
    clampToArena(unit);
  }

  function clampToArena(unit) {
    if (unit.noMove) return;
    var p = unit.group.position;
    p.x = Math.max(-56, Math.min(56, p.x));
    p.z = Math.max(-56, Math.min(56, p.z));

    /* 城门未破时阻挡通行 */
    if (state.mode === 'siege' && gate && !gate.broken && Math.abs(p.x) < 9.5 && p.z > -16 && p.z < -11) {
      p.z = unit.team === 'enemy' ? -16 : -11;
    }
    p.y = 0;
  }

  /* ================= 玩家 ================= */
  function updatePlayer(dt) {
    if (player.dead) return;
    var cfg = player.cfg;
    var fwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(UP, cameraYaw);
    var right = new THREE.Vector3(1, 0, 0).applyAxisAngle(UP, cameraYaw);
    var move = new THREE.Vector3();
    if (keys['w'] || keys['arrowup']) move.add(fwd);
    if (keys['s'] || keys['arrowdown']) move.sub(fwd);
    if (keys['d'] || keys['arrowright']) move.add(right);
    if (keys['a'] || keys['arrowleft']) move.sub(right);
    if (keys['q']) cameraYaw += dt * 1.8;
    if (keys['e']) cameraYaw -= dt * 1.8;

    var sprinting = (keys['shift'] && player.stamina > 1 && move.lengthSq() > 0);
    var speed = player.speed * (sprinting ? 1.45 : 1) * (cfg.mounted ? 1 : 1);
    if (sprinting) player.stamina = Math.max(0, player.stamina - 16 * dt);
    else player.stamina = Math.min(player.maxStamina, player.stamina + 12 * dt);

    if (move.lengthSq() > 0) {
      move.normalize();
      player.group.position.addScaledVector(move, speed * dt);
      player.vel.copy(move).multiplyScalar(speed);
      player.yaw = Math.atan2(-move.x, -move.z);
      if (!player.blocking && player.attackAnim <= 0) {
        player.group.rotation.y += shortestAngle(player.yaw - player.group.rotation.y) * Math.min(1, dt * 12);
      }
      /* 走路摆动（仅程序化兜底模型） */
      if (player.parts.legL) {
        var bob = Math.sin(performance.now() * 0.012) * (sprinting ? 0.09 : 0.05);
        player.parts.legL.rotation.x = bob * 2;
        player.parts.legR.rotation.x = -bob * 2;
      }
    } else {
      if (player.parts.legL) {
        player.parts.legL.rotation.x *= 0.85;
        player.parts.legR.rotation.x *= 0.85;
      }
      player.stamina = Math.min(player.maxStamina, player.stamina + 16 * dt);
      player.vel.multiplyScalar(0.8);
    }

    /* 朝向跟随镜头（移动时已处理，静止时缓慢对齐） */
    if (move.lengthSq() === 0 && player.attackAnim <= 0) {
      player.group.rotation.y += shortestAngle(cameraYaw - player.group.rotation.y) * Math.min(1, dt * 6);
      player.yaw = player.group.rotation.y;
    }
    clampToArena(player);

    /* 奇行回血 */
    if (cfg.regen) player.hp = Math.min(player.maxHp, player.hp + cfg.regen * dt);

    /* 攻城：推动冲车撞击城门 */
    if (state.mode === 'siege' && gate && !gate.broken && ram) {
      var ramDist = player.group.position.distanceTo(ram.group.position);
      if (ramDist < 7 && keys['w']) {
        ram.group.position.z = Math.max(-10.2, ram.group.position.z - 3.0 * dt);
        /* 玩家贴在冲车后方一起推进 */
        var pushTarget = ram.group.position.clone().add(new THREE.Vector3(0, 0, 2.6));
        player.group.position.lerp(pushTarget, Math.min(1, dt * 5));
        player.yaw = 0;
        player.group.rotation.y = 0;
        if (ram.group.position.z <= -10) {
          ram.cd -= dt;
          if (ram.cd <= 0) {
            ram.cd = 0.85;
            damageGate();
          }
        }
      }
    }

    /* 连击窗口 / 飞刀补充 */
    if (player.comboTimer > 0) {
      player.comboTimer -= dt;
      if (player.comboTimer <= 0) {
        player.combo = 0;
        var comboBox = document.getElementById('comboBox');
        if (comboBox) comboBox.classList.remove('show');
      }
    }
    if (player.chargeCd > 0) player.chargeCd -= dt;
    if (player.ammoTimer > 0) {
      player.ammoTimer -= dt;
      if (player.ammoTimer <= 0 && player.ammo < 5) {
        player.ammo += 1;
        player.ammoTimer = 7;
      }
    }

    /* 骠骑高速撞击 */
    if (cfg.mounted && player.chargeCd <= 0 && player.vel.length() > 6.4) {
      for (var ci = 0; ci < units.length; ci++) {
        var foe = units[ci];
        if (foe.team === player.team || foe.dead) continue;
        if (foe.group.position.distanceTo(player.group.position) < 2.2) {
          damageUnit(player, foe, 24, true);
          var knock = new THREE.Vector3().subVectors(foe.group.position, player.group.position).setY(0).normalize().multiplyScalar(3.2);
          foe.group.position.add(knock);
          player.chargeCd = 1.1;
          shake = Math.max(shake, 0.24);
          break;
        }
      }
    }

    /* 攻击动画（程序化模型挥武器枢轴；glTF 模型由骨骼动作驱动） */
    if (player.attackAnim > 0 && player.parts.weaponPivot) {
      player.attackAnim += dt;
      var t = Math.min(1, player.attackAnim / 0.28);
      var swing = Math.sin(t * Math.PI);
      player.parts.weaponPivot.rotation.x = -swing * 2.1;
      player.parts.weaponPivot.rotation.z = Math.sin(t * Math.PI * 2) * 0.5;
      if (player.slashMesh) {
        player.slashMesh.visible = t < 0.98;
        player.slashMesh.material.opacity = (1 - t) * 0.95;
        player.slashMesh.rotation.z = -0.85 + t * 1.7;
      }
      if (t >= 1) {
        player.attackAnim = 0;
        player.parts.weaponPivot.rotation.set(0, 0, 0);
        if (player.slashMesh) {
          player.slashMesh.visible = false;
          player.slashMesh.material.opacity = 0;
        }
      }
    } else if (player.attackAnim > 0 && player.slashMesh) {
      player.attackAnim += dt;
      var st = Math.min(1, player.attackAnim / 0.3);
      player.slashMesh.visible = st < 0.98;
      player.slashMesh.material.opacity = (1 - st) * 0.95;
      player.slashMesh.rotation.z = -0.85 + st * 1.7;
      if (st >= 1) {
        player.attackAnim = 0;
        player.slashMesh.visible = false;
        player.slashMesh.material.opacity = 0;
      }
    } else if (player.attackAnim > 0) {
      player.attackAnim += dt;
      if (player.attackAnim >= 0.3) player.attackAnim = 0;
    }
  }

  function shortestAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  /* ================= 相机 ================= */
  function updateCamera(dt) {
    var focus = player.group.position.clone();
    focus.y += player.cfg.mounted ? 2.0 : 1.5;
    var offset = new THREE.Vector3(0, 1.7, 5.2 - (player.cfg.mounted ? 1.2 : 0));
    offset.applyAxisAngle(new THREE.Vector3(1, 0, 0), cameraPitch);
    offset.applyAxisAngle(UP, cameraYaw);
    var desired = focus.clone().add(offset);
    camera.position.lerp(desired, Math.min(1, dt * 9));
    camera.lookAt(focus);

    /* 打击震动 */
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      shake = Math.max(0, shake - dt * 1.6);
    }
    sun.position.set(player.group.position.x + 50, 78, player.group.position.z + 34);
    sun.target.position.copy(player.group.position);
  }

  /* ================= 据点 ================= */
  function updateZone(dt) {
    /* 攻城模式：城门未破时不能占点，只提示撞门 */
    if (state.mode === 'siege' && gate && !gate.broken) {
      var hintEl = document.getElementById('objHint');
      if (hintEl && player) {
        var nearRam = ram ? player.group.position.distanceTo(ram.group.position) < 9 : false;
        hintEl.textContent = nearRam
          ? '推动冲车：按住 W 撞击城门（耐久 ' + Math.round(gate.hp) + '）'
          : '前往前方木质冲车，靠近后按住 W 撞门';
      }
      return;
    }

    var friendly = 0;
    var hostile = 0;
    units.forEach(function (unit) {
      if (unit.dead) return;
      var d = Math.hypot(unit.group.position.x - ZONE.x, unit.group.position.z - ZONE.z);
      if (d > ZONE.r) return;
      if (unit.team === 'player') friendly += 1;
      else hostile += 1;
    });

    var delta = 0;
    if (friendly > 0 && hostile === 0) delta = 3.2 + friendly * 1.5;
    else if (friendly > 0 && hostile > 0) delta = 0.8;
    else if (friendly === 0 && hostile > 0) delta = -(2.6 + hostile * 1.2);
    state.progress = Math.max(0, Math.min(100, state.progress + delta * dt));

    if (zoneRing) {
      var color = state.progress >= 100 ? 0x6bd08a : (hostile > 0 ? 0xc25a48 : 0xd8a24a);
      zoneRing.material.color.setHex(color);
      zoneBeam.material.color.setHex(color);
      zoneBeam.material.opacity = 0.18 + Math.sin(performance.now() * 0.003) * 0.08;
    }

    var hint = document.getElementById('objHint');
    if (hint) {
      if (hostile > 0 && friendly > 0) hint.textContent = '据点内正在混战，双方争夺中';
      else if (hostile > 0) hint.textContent = '敌方正在推进占领，回防据点！';
      else if (friendly > 0) hint.textContent = '正在占领，坚持到 100%';
      else hint.textContent = '站入中央旗圈推进占领';
    }

    if (state.progress >= 100 && !state.over) endGame(true, '据点已占领');
  }

  /* ================= HUD ================= */
  function updateHud() {
    if (!player) return;
    var hp = Math.max(0, Math.round(player.hp));
    document.getElementById('hpFill').style.width = Math.max(0, (hp / player.maxHp) * 100) + '%';
    document.getElementById('hpText').textContent = hp + ' / ' + player.maxHp;
    document.getElementById('spFill').style.width = Math.max(0, (player.stamina / player.maxStamina) * 100) + '%';
    document.getElementById('killText').textContent = String(state.kills);
    document.getElementById('deathText').textContent = String(state.deaths);
    var siegeLocked = state.mode === 'siege' && gate && !gate.broken;
    var objLabel = document.getElementById('objLabel');
    if (objLabel) {
      objLabel.textContent = siegeLocked ? '城门耐久' : (state.mode === 'siege' ? '城内据点' : '据点争夺');
    }
    if (siegeLocked) {
      document.getElementById('objFill').style.width = (gate.hp / gate.maxHp * 100).toFixed(1) + '%';
      document.getElementById('objText').textContent = String(Math.round(gate.hp));
    } else {
      document.getElementById('objFill').style.width = state.progress.toFixed(1) + '%';
      document.getElementById('objText').textContent = Math.round(state.progress) + '%';
    }
    var t = Math.max(0, Math.ceil(state.timeLeft));
    document.getElementById('timeText').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');

    var waveEl = document.getElementById('waveText');
    if (waveEl) waveEl.textContent = String(state.wave);
    var ammoEl = document.getElementById('ammoNum');
    if (ammoEl) ammoEl.textContent = String(player.ammo);

    var sig = squad.map(function (u) { return u.dead ? '0' : '1'; }).join('');
    if (sig !== squadSignature) {
      squadSignature = sig;
      var dots = document.getElementById('squadDots');
      if (dots) {
        dots.innerHTML = squad.map(function (u) {
          return '<i class="' + (u.dead ? 'dead' : '') + '"></i>';
        }).join('');
      }
    }
  }

  var vignetteTimer = 0;
  function flashVignette(strength) {
    var el = document.getElementById('vignette');
    el.style.opacity = String(Math.min(1, strength || 0.75));
    vignetteTimer = 0.35;
  }

  var toastTimer = 0;
  function toast(text) {
    var el = document.getElementById('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1400);
  }

  /* ================= 结束 / 重置 ================= */
  function endGame(win, title) {
    if (state.over) return;
    state.over = true;
    state.running = false;
    if (win) audio.win(); else audio.lose();
    document.getElementById('resTag').textContent = win ? '胜利' : '战败';
    document.getElementById('resTag').className = 'res-tag' + (win ? '' : ' lose');
    document.getElementById('resTitle').textContent = title;
    document.getElementById('resKills').textContent = String(state.kills);
    document.getElementById('resDeaths').textContent = String(state.deaths);
    document.getElementById('resTime').textContent = fmtClock(180 - state.timeLeft);
    document.getElementById('resClass').textContent = CLASSES[state.classKey].name;
    var resultArt = document.getElementById('resultArt');
    if (resultArt) {
      resultArt.src = 'assets/img/bg_' + (state.mapKey === 'pass' ? 'pass' : 'menu') + '.jpg';
    }
    document.getElementById('result').classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  function fmtClock(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function clearWorld() {
    while (world.children.length) {
      var child = world.children.pop();
      child.traverse(function (o) {
        /* 模型模板的几何体/材质被所有克隆共享，不能销毁 */
        if (o.geometry && !o.geometry.__shared) o.geometry.dispose();
        if (o.material && o.material.dispose && !o.material.__shared && !Object.values(matCache).includes(o.material)) o.material.dispose();
      });
    }
    units = [];
    projectiles = [];
    torchLights = [];
    zoneRing = null;
    zoneBeam = null;
    gate = null;
    ram = null;
  }

  /* 刀光特效贴图：从特效设计图裁切第一格 */
  function ensureSlashTexture() {
    if (slashTexture || slashLoading) return;
    slashLoading = true;
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, img.height * 0.26, img.width / 4, img.height * 0.48, 0, 0, 512, 512);
      slashTexture = new THREE.CanvasTexture(c);
      if (player) attachSlash(player);
    };
    img.onerror = function () { slashLoading = false; };
    img.src = 'assets/img/fx_slash.jpg';
  }

  function attachSlash(unit) {
    if (!slashTexture || !unit || unit.slashMesh) return;
    var m = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 1.9),
      new THREE.MeshBasicMaterial({
        map: slashTexture, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0
      })
    );
    m.position.set(0, 1.45, -0.9);
    m.visible = false;
    unit.group.add(m);
    unit.slashMesh = m;
  }

  function startGame(classKey, mapKey) {
    /* 角色模型未就绪时先等加载完，再开局（失败则用程序化兜底） */
    if (charLoadState !== 'ready' && charLoadState !== 'failed') {
      if (!startQueued) {
        startQueued = true;
        toast('正在载入角色模型…');
        ensureCharacterModels(function () {
          startQueued = false;
          startGame(classKey, mapKey);
        });
      }
      return;
    }
    state.classKey = classKey;
    state.mapKey = mapKey;
    state.mode = mapKey === 'pass' ? 'siege' : 'zone';
    state.kills = 0;
    state.deaths = 0;
    state.progress = 0;
    state.timeLeft = 180;
    state.wave = 1;
    state.waveTimer = 30;
    shake = 0;
    state.mode = mapKey === 'pass' ? 'siege' : 'zone';
    formation = 'follow';
    var formationLabel = document.getElementById('formationText');
    if (formationLabel) formationLabel.textContent = '跟随';
    state.over = false;
    state.paused = false;
    state.running = true;
    keys = {};
    cameraYaw = 0;
    cameraPitch = 0.12;

    clearWorld();
    buildWorld(mapKey);

    /* 玩家 */
    var spawn = spawnPositions('player', 1)[0];
    player = createUnit(classKey, 'player', { x: spawn.x, z: spawn.z, yaw: spawn.yaw });
    player.isPlayer = true;
    ensureSlashTexture();
    player.group.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(0x000000); });

    /* 友军亲兵 4 名（按玩家职业搭配） */
    squad = [];
    squadSignature = '';
    var squadPlan = {
      vanguard: ['vanguard', 'vanguard', 'vanguard', 'archer'],
      cavalry: ['cavalry', 'cavalry', 'archer', 'vanguard'],
      archer: ['vanguard', 'vanguard', 'archer', 'medic'],
      medic: ['vanguard', 'vanguard', 'archer', 'medic']
    }[classKey] || ['vanguard', 'archer', 'vanguard', 'medic'];
    squadPlan.forEach(function (key, i) {
      var u = createUnit(key, 'player', {
        x: spawn.x + (i % 2 === 0 ? -3 : 3),
        z: spawn.z + 2 + Math.floor(i / 2) * 3,
        yaw: spawn.yaw,
        allyAI: true,
        squad: true,
        slot: i
      });
      u.ai.think = 0;
      squad.push(u);
    });

    /* 敌军 6 名 */
    var enemyClasses = ['vanguard', 'vanguard', 'cavalry', 'archer', 'medic', 'cavalry'];
    var positions = spawnPositions('enemy', 6);
    enemyClasses.forEach(function (key, i) {
      var pos = positions[i];
      createUnit(key, 'enemy', { x: pos.x, z: pos.z, yaw: pos.yaw });
    });

    var cfg = CLASSES[classKey];
    document.getElementById('hudClassName').textContent = cfg.name;
    document.getElementById('hudWeapon').textContent = cfg.weapon;
    document.getElementById('hudClassIcon').textContent = cfg.glyph;
    document.getElementById('hpText').textContent = cfg.hp + ' / ' + cfg.hp;
    document.getElementById('hpFill').style.width = '100%';
    document.getElementById('spFill').style.width = '100%';

    document.getElementById('menu').classList.add('hidden');
    document.getElementById('result').classList.add('hidden');
    document.getElementById('pause').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');

    updateHud();
    updateCamera(0.016);
    if (canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch (err) { /* 浏览器可能拒绝 */ }
    }
  }

  function restart() {
    startGame(state.classKey, state.mapKey);
  }

  /* ================= 输入 ================= */
  function onKeyDown(e) {
    var k = e.key.toLowerCase();
    keys[k] = true;
    if (!state.running || state.paused || state.over) return;
    if (k === ' ') {
      e.preventDefault();
      if (!player || player.dead || player.rollTimer > 0 || player.stamina < 26) return;
      player.rollTimer = 0.34;
      player.stamina -= 26;
      var fwd = new THREE.Vector3(0, 0, -1).applyAxisAngle(UP, cameraYaw);
      player.group.position.addScaledVector(fwd, 2.1);
      audio.swing();
    }
    if (k === 'f') orderSquad();
    if (k === 'v') toggleFormation();
    if (k === 'g' && player && !player.dead) throwKnife(player);
    if (k === 'j' && player && !player.dead) {
      audio.ready();
      startAttack(player);
    }
    if (k === 'r') restart();
    if (k === 'escape') togglePause(true);
  }

  function onKeyUp(e) {
    keys[e.key.toLowerCase()] = false;
  }

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);

  var dragging = false;
  canvas.addEventListener('mousedown', function (e) {
    if (!state.running || state.paused || state.over) return;
    audio.ready();
    if (e.button === 0) {
      if (player && !player.dead) startAttack(player);
    }
    if (e.button === 2) {
      if (player && !player.dead) player.blocking = true;
    }
  });
  canvas.addEventListener('mouseup', function (e) {
    if (e.button === 2 && player) player.blocking = false;
  });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  canvas.addEventListener('click', function () {
    if (state.running && !document.pointerLockElement && canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch (err) { /* 忽略 */ }
    }
  });

  document.addEventListener('mousemove', function (e) {
    if (document.pointerLockElement === canvas) {
      cameraYaw -= e.movementX * 0.0024;
      cameraPitch = Math.max(-0.35, Math.min(0.65, cameraPitch + e.movementY * 0.0018));
      return;
    }
    if (dragging) {
      cameraYaw -= e.movementX * 0.004;
      cameraPitch = Math.max(-0.35, Math.min(0.65, cameraPitch + e.movementY * 0.002));
    }
  });
  canvas.addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch' || e.button === 1) dragging = true; });
  window.addEventListener('pointerup', function () { dragging = false; });

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ================= 主循环 ================= */
  var menuTime = 0;

  function loop() {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, clock.getDelta());

    if (!state.running || state.paused) {
      if (!state.running) {
        menuTime += dt;
        camera.position.set(Math.sin(menuTime * 0.22) * 15, 5.4, Math.cos(menuTime * 0.22) * 15 + 12);
        camera.lookAt(new THREE.Vector3(0, 2.2, 0));
        if (player && player.parts.legL) {
          player.parts.legL.rotation.x = Math.sin(menuTime * 3) * 0.1;
        }
        if (player && player.parts.anim) {
          player.parts.anim.play(player.cfg.mounted ? 'Sit_Chair_Idle' : 'Idle');
          player.parts.anim.mixer.update(dt);
        }
      }
      renderer.render(scene, camera);
      return;
    }

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      var win = state.progress >= 100 || (state.progress >= 50 && state.kills >= state.deaths);
      endGame(win, win ? '时间结束 · 据点在手' : '时间结束 · 未能占点');
    }

    /* 敌军增援波次 */
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) {
      state.waveTimer = 30;
      spawnWave();
    }

    /* 玩家 */
    if (player && !player.dead) {
      updatePlayer(dt);
      if (player.rollTimer > 0) player.rollTimer -= dt;
    } else if (player && player.dead) {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0) {
        respawn(player);
        toast('已回到战场');
      }
    }

    /* 单位 */
    for (var i = 0; i < units.length; i++) {
      var unit = units[i];
      if (unit.cdTimer > 0) unit.cdTimer -= dt;
      if (unit.stamina < unit.maxStamina) unit.stamina = Math.min(unit.maxStamina, unit.stamina + 10 * dt);
      if (unit.dead) {
        if (!unit.isPlayer) {
          unit.respawnTimer -= dt;
          if (unit.respawnTimer <= 0) respawn(unit);
        }
        continue;
      }
      if (unit.bot) updateBot(unit, dt);
      updateUnitAnim(unit, dt);

      /* 受击闪红（单位材质已独立，仅影响本单位） */
      var flashing = false;
      if (unit.hitFlash > 0) {
        unit.hitFlash -= dt;
        flashing = unit.hitFlash > 0;
      }
      if (unit.flashState !== flashing) {
        unit.flashState = flashing;
        unit.group.traverse(function (o) {
          if (o.isMesh && o.material && o.material.emissive) o.material.emissive.setHex(flashing ? 0x551010 : 0x000000);
        });
      }

      /* 血条朝向相机 */
      var bg = unit.parts.hpBg;
      var fill = unit.parts.hpFill;
      if (bg && fill) {
        var show = !unit.isPlayer && (unit.hp < unit.maxHp || unit.team === 'enemy');
        bg.visible = show;
        fill.visible = show;
        if (show) {
          bg.lookAt(camera.position);
          fill.lookAt(camera.position);
          var ratio = Math.max(0, unit.hp / unit.maxHp);
          fill.scale.x = ratio;
          fill.position.x = -(1 - ratio) * 0.63;
        }
      }
    }

    updateProjectiles(dt);
    updateZone(dt);
    updateCamera(dt);
    updateHud();

    if (vignetteTimer > 0) {
      vignetteTimer -= dt;
      if (vignetteTimer <= 0) document.getElementById('vignette').style.opacity = '0';
    }

    /* 火把闪烁 */
    torchLights.forEach(function (t) {
      t.mesh.material.emissiveIntensity = 0.8 + Math.sin(performance.now() * 0.01 + t.seed) * 0.3;
    });

    renderer.render(scene, camera);
  }

  /* ================= 暂停 ================= */
  function togglePause(show) {
    if (!state.running) return;
    state.paused = show;
    var pauseArt = document.getElementById('pauseArt');
    if (pauseArt) pauseArt.src = 'assets/img/port_' + state.classKey + '.jpg';
    document.getElementById('pause').classList.toggle('hidden', !show);
    if (show && document.pointerLockElement) document.exitPointerLock();
  }

  /* ================= 菜单 ================= */
  function renderMenu() {
    var classKeys = Object.keys(CLASSES);
    document.getElementById('classList').innerHTML = classKeys.map(function (key) {
      var c = CLASSES[key];
      return '<div class="cls' + (key === state.classKey ? ' on' : '') + '" data-cls="' + key + '" style="background-image:url(assets/img/port_' + key + '.jpg)">' +
        '<div class="glyph">' + c.glyph + '</div><b>' + c.name + '</b><span>' + c.weapon.split(' · ')[0] + '</span></div>';
    }).join('');

    document.getElementById('mapList').innerHTML = Object.keys(MAPS).map(function (key) {
      var m = MAPS[key];
      return '<div class="map ' + key + (key === state.mapKey ? ' on' : '') + '" data-map="' + key + '">' +
        '<i></i><div><b>' + m.name + '</b><span>' + m.sub + '</span></div></div>';
    }).join('');

    document.getElementById('classList').addEventListener('click', function (e) {
      var card = e.target.closest('[data-cls]');
      if (!card) return;
      state.classKey = card.getAttribute('data-cls');
      [].slice.call(this.children).forEach(function (c) { c.classList.toggle('on', c === card); });
      var cfg = CLASSES[state.classKey];
      document.getElementById('classDetail').innerHTML =
        '<h3>' + cfg.name + '</h3><p>' + cfg.desc + '</p>' +
        '<div class="stats"><span>生命 <b>' + cfg.hp + '</b></span><span>伤害 <b>' + cfg.dmg + '</b></span>' +
        '<span>速度 <b>' + cfg.speed + '</b></span><span>格挡 <b>' + Math.round(cfg.block * 100) + '%</b></span></div>';
    });

    document.getElementById('mapList').addEventListener('click', function (e) {
      var card = e.target.closest('[data-map]');
      if (!card) return;
      state.mapKey = card.getAttribute('data-map');
      var menuBg = document.querySelector('.menu-bg');
      if (menuBg) {
        menuBg.style.backgroundImage = 'linear-gradient(180deg, rgba(6,8,11,.45), rgba(5,6,10,.86)), url(assets/img/' +
          (state.mapKey === 'pass' ? 'bg_pass.jpg' : 'bg_menu.jpg') + ')';
      }
      [].slice.call(this.children).forEach(function (c) { c.classList.toggle('on', c === card); });
    });

    document.getElementById('startBtn').addEventListener('click', function () {
      audio.ready();
      startGame(state.classKey, state.mapKey);
    });
    document.getElementById('againBtn').addEventListener('click', restart);
    document.getElementById('backBtn').addEventListener('click', function () {
      document.getElementById('result').classList.add('hidden');
      document.getElementById('menu').classList.remove('hidden');
    });
    document.getElementById('resumeBtn').addEventListener('click', function () { togglePause(false); });
    document.getElementById('quitBtn').addEventListener('click', function () {
      state.running = false;
      state.paused = false;
      document.getElementById('pause').classList.add('hidden');
      document.getElementById('hud').classList.add('hidden');
      document.getElementById('menu').classList.remove('hidden');
    });
  }

  /* ================= 启动 ================= */
  function boot() {
    var map = MAPS.snow;
    scene.fog = new THREE.Fog(map.fog, 70, 210);
    sun.color.setHex(map.sun);
    sun.intensity = map.sunIntensity;
    sun.position.set(52, 78, 36);
    hemi.color.setHex(map.amb);
    hemi.groundColor.setHex(map.ground2);

    /* 菜单背景也加载一张真实场景 */
    buildSky(map);
    buildGround(map);
    for (var i = 0; i < 10; i++) {
      addTent(-24 + i * 5.4, 12 + (i % 2) * 4, 0x3b5a6b, 0.9);
      addTent(-24 + i * 5.4, -12 - (i % 2) * 4, 0x6b2f26, 0.9);
    }
    addBanner(-34, 20, 0x2f6f7a);
    addBanner(34, -20, 0xb8402f);
    for (var r = 0; r < 16; r++) {
      addRock((seeded(r * 3) - 0.5) * 90, -40 + (seeded(r * 5) - 0.5) * 60, 1 + seeded(r) * 1.4, 0x7d8a96);
    }

    /* 菜单相机缓慢环绕 */
    var menuPlayer = createUnit('cavalry', 'player', { x: 0, z: 26, yaw: Math.PI });
    menuPlayer.isPlayer = true;
    player = menuPlayer;

    /* 模型就绪后替换菜单里的展示角色为真实模型 */
    ensureCharacterModels(function (ok) {
      if (!ok || !menuPlayer || player !== menuPlayer) return;
      world.remove(menuPlayer.group);
      units = units.filter(function (u) { return u !== menuPlayer; });
      var next = createUnit('vanguard', 'player', { x: 0, z: 26, yaw: Math.PI });
      next.isPlayer = true;
      player = next;
    });

    renderMenu();
    loop();
  }

  boot();
})();
