'use strict';

/* 轻量 JSON 数据库：无外部依赖，写入系统临时目录（平台只保证临时目录可写） */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const seed = require('./seed');

const ROOT = process.env.LIBTV_DATA_DIR || path.join(os.tmpdir(), 'libtv-data');
const DB_FILE = path.join(ROOT, 'db.json');
const UPLOAD_DIR = path.join(ROOT, 'uploads');

fs.mkdirSync(ROOT, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* 分类与作品种子在服务端维护，保证接口与站点数据一致 */
const categories = seed.categories.slice();

let state = {
  users: [],
  sessions: [],
  projects: [],
  media: [],
  works: [],
  chats: [],
  jobs: [],
  votes: {}
};

function load() {
  try {
    if (!fs.existsSync(DB_FILE)) return;
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw);
    state = Object.assign(state, parsed);
  } catch (err) {
    console.warn('[store] 读取数据库失败，使用空状态：', err.message);
  }
}

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(function () {
    saveTimer = null;
    try {
      fs.writeFileSync(DB_FILE, JSON.stringify(state));
    } catch (err) {
      console.warn('[store] 写入数据库失败：', err.message);
    }
  }, 120);
}

function saveNow() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(state));
  } catch (err) {
    console.warn('[store] 写入数据库失败：', err.message);
  }
}

function uid(prefix) {
  return prefix + '_' + crypto.randomBytes(8).toString('hex');
}

function seedWorks() {
  if (state.works.length) return;
  state.works = seed.works.map(function (w) {
    return {
      id: w.id,
      title: w.title,
      author: w.author,
      authorId: null,
      tag: w.tag,
      duration: w.duration,
      cover: w.cover,
      avatar: w.avatar,
      likes: w.likes,
      favorites: Math.round(w.likes * 0.42) + 3,
      views: w.likes * 26 + 120,
      videoUrl: '',
      prompt: '',
      seeded: true,
      createdAt: Date.now() - 86400000 * 3
    };
  });
  saveNow();
}

load();
seedWorks();

module.exports = {
  get state() { return state; },
  categories,
  uid,
  save,
  saveNow,
  UPLOAD_DIR,
  ROOT
};
