/**
 * 资产注册表构建 + 完整性校验
 * 扫描 GameAssets 下所有 asset.json，校验真实文件，输出 AssetRegistry.json 与报告
 *
 * 用法: node build_registry.mjs [项目根]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.argv[2] || process.cwd();
const GA = path.join(ROOT, 'GameAssets');

const STATUS = ['待生产', '生产中', '待验证', '验证失败', '验收通过', '环境阻塞'];
const MAGIC = {
  '.glb': Buffer.from('glTF'),
  '.gltf': null,
  '.png': Buffer.from([0x89, 0x50, 0x4e, 0x47]),
  '.jpg': Buffer.from([0xff, 0xd8, 0xff]),
  '.wav': Buffer.from('RIFF'),
  '.blend': Buffer.from('BLENDER'),
  '.fbx': null
};

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16);
}

function checkMagic(file) {
  const ext = path.extname(file).toLowerCase();
  // Blender 5.x 默认 zstd 压缩，旧版为 BLENDER 明文头
  if (ext === '.blend') {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(8);
    fs.readSync(fd, buf, 0, 8, 0);
    fs.closeSync(fd);
    const zstd = buf.subarray(0, 4).toString('hex') === '28b52ffd';
    const plain = buf.subarray(0, 7).toString('ascii') === 'BLENDER';
    return { ok: zstd || plain, note: zstd ? 'zstd 压缩 blend' : (plain ? '明文 blend' : '未知头 ' + buf.toString('hex')) };
  }
  const sig = MAGIC[ext];
  if (!sig) return { ok: true, note: '无签名要求' };
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(sig.length);
  fs.readSync(fd, buf, 0, sig.length, 0);
  fs.closeSync(fd);
  const ok = buf.equals(sig);
  return { ok, note: ok ? '签名正确' : '签名不匹配 ' + buf.toString('hex') };
}

const allFiles = walk(GA);
const assetFiles = allFiles.filter(f => path.basename(f) === 'asset.json');

const report = {
  generatedAt: new Date().toISOString(),
  root: GA,
  summary: { assets: 0, passed: 0, failed: 0, totalBytes: 0 },
  assets: [],
  errors: [],
  warnings: []
};

const referenced = new Set();

for (const af of assetFiles) {
  const dir = path.dirname(af);
  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(af, 'utf8'));
  } catch (e) {
    report.errors.push(`${af} 不是合法 JSON: ${e.message}`);
    continue;
  }

  const issues = [];
  const asset = { id: meta.id, name: meta.name, type: meta.type, status: meta.status, dir: path.relative(ROOT, dir).replaceAll('\\', '/') };

  if (!meta.id) issues.push('缺少 id');
  if (!meta.name) issues.push('缺少 name');
  if (!STATUS.includes(meta.status)) issues.push(`status 非法: ${meta.status}`);

  // 校验声明的文件
  const fileEntries = Object.entries(meta.files || {});
  const fileChecks = [];
  for (const [kind, rel] of fileEntries) {
    const p = path.resolve(dir, rel);
    const exists = fs.existsSync(p);
    if (exists) referenced.add(path.resolve(p));
    const rec = { kind, path: path.relative(ROOT, p).replaceAll('\\', '/'), exists };
    if (exists) {
      const st = fs.statSync(p);
      rec.size = st.size;
      rec.sha256 = sha256(p);
      if (st.size === 0) issues.push(`${kind} 文件为空`);
      const m = checkMagic(p);
      rec.signature = m.note;
      if (!m.ok) issues.push(`${kind} 文件签名异常: ${m.note}`);
      report.summary.totalBytes += st.size;
    } else {
      issues.push(`${kind} 文件缺失: ${rel}`);
    }
    fileChecks.push(rec);
  }
  asset.files = fileChecks;

  // 校验预览图
  const previews = (meta.previews || []).map(rel => {
    const p = path.resolve(dir, rel);
    const exists = fs.existsSync(p);
    if (exists) referenced.add(path.resolve(p));
    if (!exists) issues.push(`预览图缺失: ${rel}`);
    return { path: path.relative(ROOT, p).replaceAll('\\', '/'), exists, size: exists ? fs.statSync(p).size : 0 };
  });
  asset.previews = previews;
  asset.gaps = meta.gaps || [];
  asset.blockers = meta.blockers || [];

  if (issues.length) {
    asset.result = '失败';
    report.summary.failed += 1;
    report.errors.push(...issues.map(i => `[${meta.id}] ${i}`));
  } else {
    asset.result = '通过';
    report.summary.passed += 1;
  }
  report.summary.assets += 1;
  report.assets.push(asset);
}

// 未被任何资产引用的文件
const orphans = allFiles.filter(f => !referenced.has(path.resolve(f)) && path.basename(f) !== 'asset.json');
const byExt = {};
for (const f of orphans) {
  const e = path.extname(f).toLowerCase() || '(none)';
  byExt[e] = (byExt[e] || 0) + 1;
}
report.unreferencedFiles = { total: orphans.length, byExtension: byExt };

report.summary.totalBytes = Number((report.summary.totalBytes / 1024 / 1024).toFixed(2));

fs.writeFileSync(path.join(GA, 'AssetRegistry.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(GA, 'Tests', 'registry-report.json'), JSON.stringify(report, null, 2));

console.log('资产总数      ' + report.summary.assets);
console.log('校验通过      ' + report.summary.passed);
console.log('校验失败      ' + report.summary.failed);
console.log('声明文件总量  ' + report.summary.totalBytes + ' MB');
console.log('未引用文件    ' + orphans.length + ' ' + JSON.stringify(byExt));
if (report.errors.length) {
  console.log('\n问题清单:');
  report.errors.forEach(e => console.log('  - ' + e));
}
process.exit(report.summary.failed > 0 ? 1 : 0);
