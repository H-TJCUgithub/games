'use strict';

/* LibTV 服务入口：真实后端（账号 / 项目 / 素材 / 作品 / AI 任务） */

const http = require('node:http');
const { URL } = require('node:url');
const api = require('./api');
const statics = require('./static');
const media = require('./media');
const store = require('./store');

const PORT = Number(process.env.PORT || 8000);
const HOST = '0.0.0.0';

const server = http.createServer(function (req, res) {
  let url;
  try {
    url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');

  if (url.pathname.indexOf('/api/') === 0) {
    api.handle(req, res, url).catch(function (err) {
      console.error('[server] 未捕获异常：', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      }
      res.end(JSON.stringify({ ok: false, error: { code: 'INTERNAL_ERROR', message: '服务器内部错误' } }));
    });
    return;
  }

  if (url.pathname.indexOf('/media/') === 0) {
    media.serve(req, res, url);
    return;
  }

  statics.serve(req, res, url);
});

server.listen(PORT, HOST, function () {
  console.log('[server] LibTV 服务已启动: http://' + HOST + ':' + PORT);
  console.log('[server] 数据目录: ' + store.ROOT);
});

/* 平台停止实例时落盘，降低数据丢失概率 */
['SIGTERM', 'SIGINT'].forEach(function (signal) {
  process.on(signal, function () {
    try { store.saveNow(); } catch (err) { /* 忽略落盘异常 */ }
    process.exit(0);
  });
});
