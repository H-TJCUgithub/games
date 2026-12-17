/**
 * 程序化 PBR 贴图生成器 v2
 * 输出真实 PNG：albedo / normal / roughness / metallic / ao
 * 采用周期性值噪声，四边严格无缝平铺，无混合模糊
 *
 * 用法: node gen_textures.mjs [输出根目录]
 */
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

/* ---------------- PNG 编码 ---------------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function writePNG(file, w, h, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const out = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
  return out.length;
}

/* ---------------- 周期性噪声（严格无缝） ---------------- */
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** period 为整数格数，索引取模保证四边接缝完全一致；实例按 (seed,period) 缓存，避免逐像素重建 */
const noiseCache = new Map();
function pnoise(seed, period) {
  const key = seed + ':' + period;
  const cached = noiseCache.get(key);
  if (cached) return cached;
  const rnd = mulberry(seed);
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const at = (x, y) => g[((y % period) + period) % period * period + (((x % period) + period) % period)];
  const fn = (u, v) => {
    const x = u * period, y = v * period;
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
  noiseCache.set(key, fn);
  return fn;
}

/** 多倍频叠加，所有周期均为整数 => 整体仍无缝 */
function fbm(seed, periods, u, v, gain = 0.55) {
  let sum = 0, amp = 1, norm = 0;
  for (let i = 0; i < periods.length; i++) {
    const n = pnoise(seed + i * 7919, periods[i]);
    sum += n(u, v) * amp;
    norm += amp;
    amp *= gain;
  }
  return sum / norm;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));

/* ---------------- 贴图生成 ---------------- */
function genMaps(size, fn) {
  const n = size * size;
  const albedo = Buffer.alloc(n * 3);
  const height = new Float32Array(n);
  const rough = new Float32Array(n);
  const metal = new Float32Array(n);
  const ao = new Float32Array(n);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const r = fn(x / size, y / size);
      albedo[i * 3] = clamp255(r.r);
      albedo[i * 3 + 1] = clamp255(r.g);
      albedo[i * 3 + 2] = clamp255(r.b);
      height[i] = r.h ?? 0.5;
      rough[i] = r.rough ?? 0.6;
      metal[i] = r.metal ?? 0;
      ao[i] = r.ao ?? 1;
    }
  }

  const normal = Buffer.alloc(n * 3);
  const S = 6.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const l = height[y * size + ((x - 1 + size) % size)];
      const r = height[y * size + ((x + 1) % size)];
      const u = height[((y - 1 + size) % size) * size + x];
      const d = height[((y + 1) % size) * size + x];
      let nx = (l - r) * S, ny = (u - d) * S, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      normal[i * 3] = clamp255((nx / len * 0.5 + 0.5) * 255);
      normal[i * 3 + 1] = clamp255((ny / len * 0.5 + 0.5) * 255);
      normal[i * 3 + 2] = clamp255((nz / len * 0.5 + 0.5) * 255);
    }
  }

  const gray = (arr) => {
    const b = Buffer.alloc(n * 3);
    for (let i = 0; i < n; i++) {
      const v = clamp255(arr[i] * 255);
      b[i * 3] = v; b[i * 3 + 1] = v; b[i * 3 + 2] = v;
    }
    return b;
  };

  return { albedo, normal, roughness: gray(rough), metallic: gray(metal), ao: gray(ao) };
}

/* ---------------- 材质定义 ---------------- */
const MATERIALS = {
  /* 锻铁札甲：冷灰钢底 + 锻打凹坑 + 边角锈斑 */
  'M_iron_lamellar': {
    size: 1024,
    make: () => (u, v) => {
      const dent = fbm(11, [8, 16, 32], u, v, 0.5);
      const pit = fbm(23, [96, 192], u, v, 0.6);
      const rustN = fbm(37, [4, 8, 16], u, v, 0.55);
      const rust = smoothstep(0.56, 0.82, rustN) * smoothstep(0.3, 0.9, pit);

      const base = 0.30 + dent * 0.13 - pit * 0.10;
      let r = base * 0.98, g = base * 1.02, b = base * 1.10;
      r = lerp(r, 0.40, rust * 0.85);
      g = lerp(g, 0.22, rust * 0.85);
      b = lerp(b, 0.11, rust * 0.85);

      return {
        r: r * 255, g: g * 255, b: b * 255,
        h: dent * 0.55 + pit * 0.45,
        rough: clamp01(0.34 + rust * 0.42 + pit * 0.12),
        metal: clamp01(0.94 - rust * 0.72),
        ao: clamp01(0.70 + dent * 0.18 + pit * 0.12)
      };
    }
  },

  /* 精钢刀身：亮钢 + 横向研磨纹 */
  'M_steel_blade': {
    size: 1024,
    make: () => (u, v) => {
      const grind = fbm(51, [2, 4, 8], u, v * 0.06, 0.5);
      const fine = fbm(63, [128, 256], u, v * 0.5, 0.6);
      const stain = smoothstep(0.62, 0.9, fbm(71, [4, 8], u, v, 0.5));
      const base = 0.52 + grind * 0.16 + fine * 0.06 - stain * 0.16;
      return {
        r: base * 255 * 0.99,
        g: base * 255 * 1.01,
        b: base * 255 * 1.06,
        h: grind * 0.45 + fine * 0.55,
        rough: clamp01(0.14 + fine * 0.10 + stain * 0.34),
        metal: clamp01(0.98 - stain * 0.3),
        ao: clamp01(0.86 + grind * 0.14)
      };
    }
  },

  /* 硬皮：鞣制皮面，细皱纹与毛孔 */
  'M_leather': {
    size: 512,
    make: () => (u, v) => {
      const wrinkle = fbm(101, [10, 20, 40], u, v, 0.55);
      const pore = fbm(113, [128, 256], u, v, 0.6);
      const base = 0.26 + wrinkle * 0.16 + pore * 0.04;
      return {
        r: base * 255 * 1.26,
        g: base * 255 * 0.94,
        b: base * 255 * 0.66,
        h: wrinkle * 0.72 + pore * 0.28,
        rough: clamp01(0.58 + pore * 0.18),
        metal: 0.0,
        ao: clamp01(0.74 + wrinkle * 0.26)
      };
    }
  },

  /* 麻布战袍：机织纹 + 折痕 + 污渍 */
  'M_cloth': {
    size: 512,
    make: () => (u, v) => {
      const weave = (Math.sin(u * Math.PI * 2 * 128) * Math.sin(v * Math.PI * 2 * 128)) * 0.5 + 0.5;
      const fold = fbm(131, [6, 12, 24], u, v, 0.55);
      const soil = smoothstep(0.55, 0.85, fbm(149, [3, 6], u, v, 0.5));
      const base = 0.46 + weave * 0.06 + fold * 0.12 - soil * 0.16;
      return {
        r: base * 255 * 1.04,
        g: base * 255 * 0.96,
        b: base * 255 * 0.82,
        h: weave * 0.45 + fold * 0.55,
        rough: clamp01(0.88 + weave * 0.05),
        metal: 0.0,
        ao: clamp01(0.78 + fold * 0.22)
      };
    }
  },

  /* 皮肤：低对比斑驳 + 微孔 */
  'M_skin': {
    size: 512,
    make: () => (u, v) => {
      const mottle = fbm(163, [10, 20, 40], u, v, 0.55);
      const pore = fbm(179, [160, 256], u, v, 0.6);
      const base = 0.72 + mottle * 0.11 + pore * 0.035;
      return {
        r: base * 255 * 0.94,
        g: base * 255 * 0.75,
        b: base * 255 * 0.64,
        h: mottle * 0.72 + pore * 0.28,
        rough: clamp01(0.48 + pore * 0.14),
        metal: 0.0,
        ao: clamp01(0.84 + mottle * 0.16)
      };
    }
  },

  /* 硬木：盾面年轮 + 纵向纤维 */
  'M_wood': {
    size: 512,
    make: () => (u, v) => {
      const warp = fbm(191, [4, 8, 16], u, v, 0.55);
      const bands = Math.sin((v * 22 + warp * 4.2) * Math.PI) * 0.5 + 0.5;
      const fiber = fbm(199, [64, 128], u, v * 0.4, 0.6);
      const base = 0.28 + bands * 0.11 + fiber * 0.06;
      return {
        r: base * 255 * 1.28,
        g: base * 255 * 0.92,
        b: base * 255 * 0.62,
        h: bands * 0.75 + fiber * 0.25,
        rough: clamp01(0.55 + fiber * 0.16),
        metal: 0.0,
        ao: clamp01(0.78 + bands * 0.22)
      };
    }
  },

  /* 青铜：甲缘与盾钉 */
  'M_bronze': {
    size: 512,
    make: () => (u, v) => {
      const dent = fbm(211, [8, 16, 32], u, v, 0.5);
      const patina = smoothstep(0.52, 0.86, fbm(223, [5, 10, 20], u, v, 0.55));
      const base = 0.42 + dent * 0.12;
      let r = base * 1.05, g = base * 0.78, b = base * 0.42;
      r = lerp(r, 0.20, patina * 0.8);
      g = lerp(g, 0.36, patina * 0.8);
      b = lerp(b, 0.30, patina * 0.8);
      return {
        r: r * 255, g: g * 255, b: b * 255,
        h: dent,
        rough: clamp01(0.30 + patina * 0.45),
        metal: clamp01(0.92 - patina * 0.6),
        ao: clamp01(0.80 + dent * 0.20)
      };
    }
  }
};

/* ---------------- 主流程 ---------------- */
const outRoot = process.argv[2] || path.resolve('GameAssets/Textures/PBR');
const manifest = {
  generatedAt: new Date().toISOString(),
  generator: 'gen_textures.mjs v2',
  seamless: true,
  textures: []
};

for (const [name, def] of Object.entries(MATERIALS)) {
  const size = def.size;
  const maps = genMaps(size, def.make());
  const dir = path.join(outRoot, name);
  const files = {};
  for (const kind of ['albedo', 'normal', 'roughness', 'metallic', 'ao']) {
    const file = path.join(dir, `${name}_${kind}.png`);
    const bytes = writePNG(file, size, size, maps[kind]);
    files[kind] = { file: path.relative(process.cwd(), file).replaceAll('\\', '/'), bytes };
  }
  manifest.textures.push({ id: name, resolution: `${size}x${size}`, maps: files });
  const total = Object.values(files).reduce((s, f) => s + f.bytes, 0);
  console.log(`[OK] ${name} ${size}x${size} 五张图 ${(total / 1024).toFixed(0)} KB`);
}

fs.writeFileSync(path.join(outRoot, 'texture-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\n清单已写入 ${path.join(outRoot, 'texture-manifest.json')}`);
