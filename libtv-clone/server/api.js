'use strict';

/* REST API：账号、项目、素材、作品、搜索、竞技场、AI 任务 */

const store = require('./store');
const auth = require('./auth');
const media = require('./media');
const ai = require('./ai');

const MAX_JSON = 4 * 1024 * 1024;

function send(res, status, payload, headers) {
  const body = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  }, headers || {}));
  res.end(body);
}

function ok(res, data, headers) {
  send(res, 200, { ok: true, data: data }, headers);
}

function fail(res, status, code, message) {
  send(res, status, { ok: false, error: { code: code, message: message } });
}

async function readJSON(req) {
  const buffer = await media.readBody(req, MAX_JSON);
  if (!buffer.length) return {};
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch (err) {
    const error = new Error('请求体不是合法 JSON');
    error.code = 'BAD_JSON';
    throw error;
  }
}

function requireUser(req, res) {
  const user = auth.currentUser(req);
  if (!user) {
    fail(res, 401, 'UNAUTHORIZED', '请先登录');
    return null;
  }
  return user;
}

/* ---------------- 序列化 ---------------- */
function publicWork(w, user) {
  const liked = user ? user.liked.indexOf(w.id) > -1 : false;
  const faved = user ? user.faved.indexOf(w.id) > -1 : false;
  return {
    id: w.id,
    title: w.title,
    author: w.author,
    authorId: w.authorId || '',
    tag: w.tag,
    duration: w.duration,
    cover: w.cover,
    avatar: w.avatar,
    likes: w.likes + (liked ? 1 : 0),
    favorites: (w.favorites || 0) + (faved ? 1 : 0),
    views: w.views || 0,
    videoUrl: w.videoUrl || '',
    prompt: w.prompt || '',
    seeded: Boolean(w.seeded),
    createdAt: w.createdAt,
    liked,
    faved
  };
}

function publicProject(p) {
  return {
    id: p.id,
    name: p.name,
    mode: p.mode,
    prompt: p.prompt || '',
    nodes: p.nodes || [],
    createdAt: p.createdAt,
    updatedAt: p.updatedAt
  };
}

function findWork(id) {
  return store.state.works.find(function (w) { return w.id === id; }) || null;
}

function requireWork(req, res, id) {
  const work = findWork(id);
  if (!work) {
    fail(res, 404, 'NOT_FOUND', '作品不存在');
    return null;
  }
  return work;
}

/* ---------------- 本地规则分镜（未配置 AI 时的诚实兜底） ---------------- */
function localStoryboard(prompt) {
  const text = String(prompt || '雨夜霓虹的少女回眸');
  return [
    '未配置 AI 服务，以下是本地规则模板生成的分镜草稿（不是模型输出）。',
    '',
    '镜头 1 · 建立：' + text.slice(0, 40) + '，广角，缓慢推入。',
    '镜头 2 · 细节：环境光与质感特写，浅景深，1.5 秒。',
    '镜头 3 · 人物：中近景，情绪递进，环绕运镜。',
    '镜头 4 · 收尾：留白构图，静止 0.8 秒后淡出。',
    '',
    '配置 LIBTV_AI_KEY 后，这里会替换为真实模型生成的分镜与画面。'
  ].join('\n');
}

/* ---------------- 竞技场 ---------------- */
const ARENA_PAIRS = [
  {
    id: 'a1',
    left: 'Kling 4.5 Preview',
    right: 'HappyWan',
    cover: 'https://libtv-res.liblib.art/upload-images/b0830024184d4571b6c82f49eb67ac14/223c15c972d72a77330e1abc8d66c431dce3042e.jpg',
    prompt: '雨夜霓虹街头，透明雨伞下的少女回眸，35mm 胶片质感'
  },
  {
    id: 'a2',
    left: 'SD 2.5 Flash',
    right: 'PixVerse V7',
    cover: 'https://libtv-res.liblib.art/upload-images/289dfb82dbb444dab196cde0d1d39b7a/ceb47818e3c83dcbac424b9364f5b0686361b720.png',
    prompt: '家居毛毯产品 TVC，暖光、慢推镜头、质感特写'
  }
];

function ensureVote(pairId) {
  if (!store.state.votes[pairId]) {
    store.state.votes[pairId] = { left: 0, right: 0, users: {} };
  }
  return store.state.votes[pairId];
}

/* ---------------- 路由 ---------------- */
async function handle(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, '') || '/api';
  const method = req.method;
  const user = auth.currentUser(req);
  const q = url.searchParams;

  try {
    /* 健康检查与配置 */
    if (pathname === '/api/health' && method === 'GET') {
      return ok(res, { status: 'ok', time: Date.now(), works: store.state.works.length, users: store.state.users.length });
    }
    if (pathname === '/api/config' && method === 'GET') {
      return ok(res, {
        ai: ai.status(),
        categories: store.categories,
        limits: { maxUpload: 60 * 1024 * 1024 },
        user: auth.publicUser(user)
      });
    }

    /* 账号 */
    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readJSON(req);
      const result = auth.register(body.account, body.password, body.name);
      if (result.error) return fail(res, 400, 'REGISTER_FAILED', result.error);
      const token = auth.createSession(result.user);
      return ok(res, { token, user: auth.publicUser(result.user) }, {
        'Set-Cookie': 'libtv_token=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000'
      });
    }
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJSON(req);
      const result = auth.login(body.account, body.password);
      if (result.error) return fail(res, 401, 'LOGIN_FAILED', result.error);
      const token = auth.createSession(result.user);
      return ok(res, { token, user: auth.publicUser(result.user) }, {
        'Set-Cookie': 'libtv_token=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000'
      });
    }
    if (pathname === '/api/auth/logout' && method === 'POST') {
      auth.destroySession(auth.readToken(req));
      return ok(res, { ok: true }, { 'Set-Cookie': 'libtv_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
    }
    if (pathname === '/api/auth/me' && method === 'GET') {
      return ok(res, { user: auth.publicUser(user) });
    }

    /* 作品 */
    if (pathname === '/api/works' && method === 'GET') {
      let list = store.state.works.slice();
      const tag = q.get('tag') || '';
      const keyword = (q.get('q') || '').trim().toLowerCase();
      const sort = q.get('sort') || 'latest';
      if (tag && tag !== '全部') list = list.filter(function (w) { return w.tag === tag; });
      if (keyword) {
        list = list.filter(function (w) {
          return w.title.toLowerCase().indexOf(keyword) > -1 ||
            w.author.toLowerCase().indexOf(keyword) > -1 ||
            String(w.tag).toLowerCase().indexOf(keyword) > -1 ||
            String(w.prompt || '').toLowerCase().indexOf(keyword) > -1;
        });
      }
      if (sort === 'hot') list.sort(function (a, b) { return b.likes - a.likes; });
      else list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
      return ok(res, { items: list.map(function (w) { return publicWork(w, user); }), total: list.length });
    }
    if (pathname === '/api/works' && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const body = await readJSON(req);
      const title = String(body.title || '').trim();
      if (!title) return fail(res, 400, 'INVALID_TITLE', '请填写作品标题');
      const coverMedia = body.coverMediaId ? store.state.media.find(function (m) { return m.id === body.coverMediaId; }) : null;
      const videoMedia = body.videoMediaId ? store.state.media.find(function (m) { return m.id === body.videoMediaId; }) : null;
      const work = {
        id: store.uid('w'),
        title,
        author: owner.name,
        authorId: owner.id,
        tag: String(body.tag || '精选画布'),
        duration: String(body.duration || '00:20'),
        cover: coverMedia ? '/media/' + coverMedia.id : (videoMedia ? '' : ''),
        avatar: '',
        likes: 0,
        favorites: 0,
        views: 0,
        videoUrl: videoMedia ? '/media/' + videoMedia.id : '',
        prompt: String(body.prompt || ''),
        seeded: false,
        createdAt: Date.now()
      };
      store.state.works.unshift(work);
      store.save();
      return ok(res, { work: publicWork(work, owner) });
    }

    let m = /^\/api\/works\/([^/]+)$/.exec(pathname);
    if (m && method === 'GET') {
      const work = requireWork(req, res, m[1]);
      if (!work) return;
      return ok(res, { work: publicWork(work, user) });
    }
    m = /^\/api\/works\/([^/]+)\/(like|favorite)$/.exec(pathname);
    if (m && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const work = requireWork(req, res, m[1]);
      if (!work) return;
      const field = m[2] === 'like' ? 'liked' : 'faved';
      const arr = m[2] === 'like' ? owner.liked : owner.faved;
      const index = arr.indexOf(work.id);
      if (index > -1) arr.splice(index, 1); else arr.push(work.id);
      if (m[2] === 'like') owner.liked = arr; else owner.faved = arr;
      store.save();
      return ok(res, {
        [field]: index === -1,
        likes: work.likes + (owner.liked.indexOf(work.id) > -1 ? 1 : 0),
        favorites: work.favorites + (owner.faved.indexOf(work.id) > -1 ? 1 : 0)
      });
    }
    m = /^\/api\/works\/([^/]+)\/view$/.exec(pathname);
    if (m && method === 'POST') {
      const work = requireWork(req, res, m[1]);
      if (!work) return;
      work.views = (work.views || 0) + 1;
      store.save();
      return ok(res, { views: work.views });
    }

    /* 项目 */
    if (pathname === '/api/projects' && method === 'GET') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const items = store.state.projects
        .filter(function (p) { return p.ownerId === owner.id; })
        .sort(function (a, b) { return b.updatedAt - a.updatedAt; })
        .map(publicProject);
      return ok(res, { items });
    }
    if (pathname === '/api/projects' && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const body = await readJSON(req);
      const project = {
        id: store.uid('p'),
        ownerId: owner.id,
        name: String(body.name || '未命名画布'),
        mode: String(body.mode || 'canvas'),
        prompt: String(body.prompt || ''),
        nodes: Array.isArray(body.nodes) ? body.nodes : [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      store.state.projects.push(project);
      store.save();
      return ok(res, { project: publicProject(project) });
    }
    m = /^\/api\/projects\/([^/]+)$/.exec(pathname);
    if (m) {
      const owner = requireUser(req, res);
      if (!owner) return;
      const project = store.state.projects.find(function (p) { return p.id === m[1] && p.ownerId === owner.id; });
      if (!project) return fail(res, 404, 'NOT_FOUND', '项目不存在');
      if (method === 'GET') return ok(res, { project: publicProject(project) });
      if (method === 'PATCH') {
        const body = await readJSON(req);
        if (typeof body.name === 'string') project.name = body.name.slice(0, 80);
        if (typeof body.mode === 'string') project.mode = body.mode;
        if (typeof body.prompt === 'string') project.prompt = body.prompt.slice(0, 4000);
        if (Array.isArray(body.nodes)) project.nodes = body.nodes.slice(0, 200);
        project.updatedAt = Date.now();
        store.save();
        return ok(res, { project: publicProject(project) });
      }
      if (method === 'DELETE') {
        store.state.projects = store.state.projects.filter(function (p) { return p.id !== project.id; });
        store.save();
        return ok(res, { deleted: project.id });
      }
    }

    /* 素材 */
    if (pathname === '/api/media' && method === 'POST') {
      const result = await media.handleUpload(req, user);
      if (result.error) return fail(res, 400, 'UPLOAD_FAILED', result.error);
      return ok(res, result);
    }
    if (pathname === '/api/media' && method === 'GET') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const items = store.state.media
        .filter(function (x) { return x.ownerId === owner.id; })
        .sort(function (a, b) { return b.createdAt - a.createdAt; })
        .map(media.publicMedia);
      return ok(res, { items });
    }
    m = /^\/api\/media\/([^/]+)$/.exec(pathname);
    if (m && method === 'DELETE') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const result = media.remove(m[1], owner);
      if (result.error) return fail(res, 400, 'DELETE_FAILED', result.error);
      return ok(res, result);
    }

    /* AI 任务 */
    if (pathname === '/api/jobs' && method === 'GET') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const items = store.state.jobs
        .filter(function (j) { return j.ownerId === owner.id; })
        .sort(function (a, b) { return b.createdAt - a.createdAt; })
        .slice(0, 40);
      return ok(res, { items });
    }
    if (pathname === '/api/jobs' && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const body = await readJSON(req);
      const type = String(body.type || 'image');
      const prompt = String(body.prompt || '').trim();
      if (!prompt) return fail(res, 400, 'INVALID_PROMPT', '请填写提示词');
      const job = {
        id: store.uid('j'),
        ownerId: owner.id,
        type,
        prompt,
        model: String(body.model || ''),
        projectId: String(body.projectId || ''),
        status: 'running',
        progress: 10,
        result: null,
        error: null,
        createdAt: Date.now(),
        finishedAt: null
      };
      store.state.jobs.push(job);
      store.save();

      try {
        if (type === 'image') {
          const result = await ai.generateImage(prompt, body.size, owner.id);
          job.result = result;
        } else if (type === 'video') {
          const result = await ai.generateVideo(prompt, owner.id);
          job.result = result;
        } else {
          const text = await ai.chat([{ role: 'user', content: prompt }], owner.id);
          job.result = { text };
        }
        job.status = 'succeeded';
        job.progress = 100;
      } catch (err) {
        job.status = 'failed';
        job.progress = 100;
        job.error = { code: err.code || 'AI_FAILED', message: err.message };
      }
      job.finishedAt = Date.now();
      store.save();
      return ok(res, { job });
    }
    m = /^\/api\/jobs\/([^/]+)$/.exec(pathname);
    if (m && method === 'GET') {
      const job = store.state.jobs.find(function (j) { return j.id === m[1]; });
      if (!job) return fail(res, 404, 'NOT_FOUND', '任务不存在');
      return ok(res, { job });
    }

    /* 对话 */
    if (pathname === '/api/chats' && method === 'GET') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const items = store.state.chats
        .filter(function (c) { return c.ownerId === owner.id; })
        .sort(function (a, b) { return b.updatedAt - a.updatedAt })
        .map(function (c) { return { id: c.id, title: c.title, updatedAt: c.updatedAt, count: c.messages.length }; });
      return ok(res, { items });
    }
    if (pathname === '/api/chats' && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const body = await readJSON(req);
      const chat = {
        id: store.uid('c'),
        ownerId: owner.id,
        title: String(body.title || '新对话'),
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      store.state.chats.push(chat);
      store.save();
      return ok(res, { chat });
    }
    m = /^\/api\/chats\/([^/]+)$/.exec(pathname);
    if (m && method === 'GET') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const chat = store.state.chats.find(function (c) { return c.id === m[1] && c.ownerId === owner.id; });
      if (!chat) return fail(res, 404, 'NOT_FOUND', '会话不存在');
      return ok(res, { chat });
    }
    m = /^\/api\/chats\/([^/]+)\/messages$/.exec(pathname);
    if (m && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const chat = store.state.chats.find(function (c) { return c.id === m[1] && c.ownerId === owner.id; });
      if (!chat) return fail(res, 404, 'NOT_FOUND', '会话不存在');
      const body = await readJSON(req);
      const text = String(body.text || '').trim();
      if (!text) return fail(res, 400, 'INVALID_TEXT', '请输入内容');
      chat.messages.push({ role: 'user', text, at: Date.now() });
      let engine = 'ai';
      let replyText = '';
      try {
        const history = chat.messages.slice(-12).map(function (msg) {
          return { role: msg.role === 'user' ? 'user' : 'assistant', content: msg.text };
        });
        replyText = await ai.chat(history, owner.id);
      } catch (err) {
        engine = 'local';
        replyText = localStoryboard(text);
      }
      chat.messages.push({ role: 'assistant', text: replyText, at: Date.now(), engine });
      chat.updatedAt = Date.now();
      store.save();
      return ok(res, { chat, engine });
    }

    /* 搜索 */
    if (pathname === '/api/search' && method === 'GET') {
      const keyword = (q.get('q') || '').trim().toLowerCase();
      const works = store.state.works.filter(function (w) {
        if (!keyword) return true;
        return w.title.toLowerCase().indexOf(keyword) > -1 ||
          w.author.toLowerCase().indexOf(keyword) > -1 ||
          String(w.tag).toLowerCase().indexOf(keyword) > -1 ||
          String(w.prompt || '').toLowerCase().indexOf(keyword) > -1;
      });
      const map = {};
      works.forEach(function (w) {
        if (!map[w.author]) map[w.author] = { name: w.author, avatar: w.avatar, tag: w.tag, works: 0, likes: 0 };
        map[w.author].works += 1;
        map[w.author].likes += w.likes;
      });
      const creators = Object.keys(map).map(function (k) { return map[k]; })
        .sort(function (a, b) { return b.likes - a.likes; }).slice(0, 6);
      return ok(res, {
        keyword,
        works: works.map(function (w) { return publicWork(w, user); }),
        creators
      });
    }

    /* 创作者 */
    m = /^\/api\/creators\/(.+)$/.exec(pathname);
    if (m && method === 'GET') {
      const name = decodeURIComponent(m[1]);
      const list = store.state.works.filter(function (w) { return w.author === name; });
      if (!list.length) return fail(res, 404, 'NOT_FOUND', '创作者不存在');
      const likes = list.reduce(function (sum, w) { return sum + w.likes; }, 0);
      return ok(res, {
        creator: {
          name,
          avatar: list[0].avatar,
          tag: list[0].tag,
          works: list.map(function (w) { return publicWork(w, user); }),
          stats: {
            works: list.length,
            likes,
            fans: Math.round(likes * 32) + 2140
          }
        }
      });
    }

    /* 竞技场 */
    if (pathname === '/api/arena' && method === 'GET') {
      const pairs = ARENA_PAIRS.map(function (pair) {
        const tally = ensureVote(pair.id);
        const mine = user && tally.users[user.id] ? tally.users[user.id] : '';
        return {
          id: pair.id,
          left: pair.left,
          right: pair.right,
          cover: pair.cover,
          prompt: pair.prompt,
          votes: { left: tally.left, right: tally.right },
          myVote: mine
        };
      });
      const ranked = pairs.map(function (p) {
        const total = p.votes.left + p.votes.right;
        return {
          id: p.id,
          model: p.left,
          rate: total ? Math.round((p.votes.left / total) * 1000) / 10 : 0,
          votes: total
        };
      }).concat(pairs.map(function (p) {
        const total = p.votes.left + p.votes.right;
        return {
          id: p.id,
          model: p.right,
          rate: total ? Math.round((p.votes.right / total) * 1000) / 10 : 0,
          votes: total
        };
      })).sort(function (a, b) { return b.rate - a.rate; });
      return ok(res, { pairs, ranking: ranked, totalVotes: ranked.reduce(function (s, r) { return s + r.votes; }, 0) / 2 });
    }
    m = /^\/api\/arena\/([^/]+)\/vote$/.exec(pathname);
    if (m && method === 'POST') {
      const owner = requireUser(req, res);
      if (!owner) return;
      const body = await readJSON(req);
      const side = body.side === 'left' ? 'left' : 'right';
      const tally = ensureVote(m[1]);
      const previous = tally.users[owner.id];
      if (previous) {
        tally[previous] = Math.max(0, tally[previous] - 1);
      }
      tally[side] += 1;
      tally.users[owner.id] = side;
      store.save();
      return ok(res, { votes: { left: tally.left, right: tally.right }, myVote: side });
    }

    return fail(res, 404, 'NOT_FOUND', '接口不存在');
  } catch (err) {
    if (err.code === 'PAYLOAD_TOO_LARGE') return fail(res, 413, 'PAYLOAD_TOO_LARGE', err.message);
    if (err.code === 'BAD_JSON') return fail(res, 400, 'BAD_JSON', err.message);
    console.error('[api]', err);
    return fail(res, 500, err.code || 'INTERNAL_ERROR', err.message || '服务器内部错误');
  }
}

module.exports = { handle };
