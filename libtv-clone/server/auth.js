'use strict';

/* 账号、密码与会话 */

const crypto = require('node:crypto');
const store = require('./store');

const SESSION_TTL = 1000 * 60 * 60 * 24 * 30;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 32).toString('hex');
}

function verifyPassword(password, user) {
  const attempt = hashPassword(password, user.salt);
  const a = Buffer.from(attempt, 'hex');
  const b = Buffer.from(user.passHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function normalizeAccount(account) {
  return String(account || '').trim().toLowerCase();
}

function isPhone(account) {
  return /^1\d{10}$/.test(account);
}

function isMail(account) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account);
}

function register(account, password, name) {
  const acc = normalizeAccount(account);
  if (!isPhone(acc) && !isMail(acc)) {
    return { error: '账号需为手机号或邮箱' };
  }
  if (String(password || '').length < 6) {
    return { error: '密码至少 6 位' };
  }
  const exists = store.state.users.some(function (u) { return u.account === acc; });
  if (exists) return { error: '该账号已注册，请直接登录' };

  const salt = crypto.randomBytes(16).toString('hex');
  const user = {
    id: store.uid('u'),
    account: acc,
    name: String(name || '').trim() || (isPhone(acc) ? '创作者' + acc.slice(-4) : acc.split('@')[0]),
    salt,
    passHash: hashPassword(password, salt),
    liked: [],
    faved: [],
    followed: [],
    createdAt: Date.now()
  };
  store.state.users.push(user);
  store.save();
  return { user };
}

function login(account, password) {
  const acc = normalizeAccount(account);
  const user = store.state.users.find(function (u) { return u.account === acc; });
  if (!user) return { error: '账号不存在，请先注册' };
  if (!verifyPassword(password, user)) return { error: '密码不正确' };
  return { user };
}

function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  store.state.sessions.push({ token, userId: user.id, createdAt: Date.now() });
  /* 仅保留最近 500 个会话，避免文件无限增长 */
  if (store.state.sessions.length > 500) {
    store.state.sessions = store.state.sessions.slice(-500);
  }
  store.save();
  return token;
}

function destroySession(token) {
  const before = store.state.sessions.length;
  store.state.sessions = store.state.sessions.filter(function (s) { return s.token !== token; });
  if (before !== store.state.sessions.length) store.save();
}

function readToken(req) {
  const header = req.headers['authorization'] || '';
  if (header.indexOf('Bearer ') === 0) return header.slice(7).trim();
  const cookie = req.headers['cookie'] || '';
  const hit = cookie.split(';').map(function (c) { return c.trim(); }).find(function (c) {
    return c.indexOf('libtv_token=') === 0;
  });
  return hit ? decodeURIComponent(hit.slice('libtv_token='.length)) : '';
}

function currentUser(req) {
  const token = readToken(req);
  if (!token) return null;
  const session = store.state.sessions.find(function (s) { return s.token === token; });
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL) return null;
  return store.state.users.find(function (u) { return u.id === session.userId; }) || null;
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    account: user.account,
    liked: user.liked,
    faved: user.faved,
    followed: user.followed
  };
}

module.exports = {
  register,
  login,
  createSession,
  destroySession,
  readToken,
  currentUser,
  publicUser,
  hashPassword,
  verifyPassword
};
