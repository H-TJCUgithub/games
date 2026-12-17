'use strict';

/* 素材上传与分发：手写 multipart 解析，支持 Range 播放 */

const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');

const MAX_UPLOAD = 60 * 1024 * 1024;

function readBody(req, limit) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let size = 0;
    req.on('data', function (chunk) {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('文件超过 60MB 限制'), { code: 'PAYLOAD_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', function () { resolve(Buffer.concat(chunks)); });
    req.on('error', reject);
  });
}

/* 解析 multipart/form-data，返回各字段（文件带 filename） */
function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!match) return [];
  const boundary = '--' + (match[1] || match[2]).trim();
  const parts = [];
  const boundaryBuf = Buffer.from('\r\n' + boundary);
  const firstBoundary = Buffer.from(boundary);

  let start = buffer.indexOf(firstBoundary);
  if (start === -1) return parts;
  start += firstBoundary.length;

  while (start < buffer.length) {
    if (buffer.slice(start, start + 2).toString() === '\r\n') start += 2;
    if (buffer.slice(start, start + 2).toString() === '--') break;

    const headerEnd = buffer.indexOf('\r\n\r\n', start);
    if (headerEnd === -1) break;
    const headerText = buffer.slice(start, headerEnd).toString('utf8');
    const bodyStart = headerEnd + 4;
    const nextBoundary = buffer.indexOf(boundaryBuf, bodyStart);
    const bodyEnd = nextBoundary === -1 ? buffer.length : nextBoundary;
    const data = buffer.slice(bodyStart, bodyEnd);

    const nameMatch = /name="([^"]*)"/i.exec(headerText);
    const fileMatch = /filename="([^"]*)"/i.exec(headerText);
    const typeMatch = /Content-Type:\s*([^\r\n]+)/i.exec(headerText);

    parts.push({
      name: nameMatch ? nameMatch[1] : '',
      filename: fileMatch ? fileMatch[1] : '',
      contentType: typeMatch ? typeMatch[1].trim() : 'application/octet-stream',
      data
    });

    if (nextBoundary === -1) break;
    start = nextBoundary + boundaryBuf.length;
  }
  return parts;
}

function kindOf(mime, filename) {
  if (/^image\//.test(mime)) return 'image';
  if (/^video\//.test(mime)) return 'video';
  if (/^audio\//.test(mime)) return 'audio';
  if (/\.(png|jpe?g|webp|gif)$/i.test(filename)) return 'image';
  if (/\.(mp4|webm|mov)$/i.test(filename)) return 'video';
  if (/\.(mp3|wav|m4a)$/i.test(filename)) return 'audio';
  return 'file';
}

function safeExt(filename, mime) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  if (/^\.[a-z0-9]{1,6}$/.test(ext)) return ext;
  const map = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'video/webm': '.webm', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3' };
  return map[mime] || '.bin';
}

async function handleUpload(req, user) {
  const contentType = req.headers['content-type'] || '';
  if (contentType.indexOf('multipart/form-data') === -1) {
    return { error: '请使用 multipart/form-data 上传' };
  }
  const buffer = await readBody(req, MAX_UPLOAD);
  const parts = parseMultipart(buffer, contentType);
  const filePart = parts.find(function (p) { return p.filename; });
  if (!filePart || !filePart.data.length) return { error: '未收到文件内容' };

  const id = store.uid('m');
  const mime = filePart.contentType || 'application/octet-stream';
  const ext = safeExt(filePart.filename, mime);
  const filePath = path.join(store.UPLOAD_DIR, id + ext);
  fs.writeFileSync(filePath, filePart.data);

  const media = {
    id,
    ownerId: user ? user.id : null,
    name: String(filePart.filename || ('素材' + ext)).slice(0, 120),
    mime,
    kind: kindOf(mime, filePart.filename),
    size: filePart.data.length,
    file: path.basename(filePath),
    createdAt: Date.now()
  };
  store.state.media.push(media);
  store.save();

  return { media: publicMedia(media) };
}

function publicMedia(media) {
  return {
    id: media.id,
    name: media.name,
    mime: media.mime,
    kind: media.kind,
    size: media.size,
    url: '/media/' + media.id,
    createdAt: media.createdAt
  };
}

function serve(req, res, url) {
  const id = url.pathname.replace(/^\/media\//, '').split('/')[0];
  const media = store.state.media.find(function (m) { return m.id === id; });
  if (!media) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: { code: 'NOT_FOUND', message: '素材不存在' } }));
    return;
  }
  const filePath = path.join(store.UPLOAD_DIR, media.file);
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (err) {
    res.writeHead(410, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: { code: 'GONE', message: '素材已过期，请重新上传' } }));
    return;
  }

  const headers = {
    'Content-Type': media.mime,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline; filename="' + encodeURIComponent(media.name) + '"'
  };

  const range = req.headers['range'];
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || end < start) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
        res.end();
        return;
      }
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + stat.size;
      headers['Content-Length'] = String(end - start + 1);
      res.writeHead(206, headers);
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }

  headers['Content-Length'] = String(stat.size);
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function remove(id, user) {
  const media = store.state.media.find(function (m) { return m.id === id; });
  if (!media) return { error: '素材不存在' };
  if (media.ownerId && user && media.ownerId !== user.id) return { error: '无权删除该素材' };
  try { fs.unlinkSync(path.join(store.UPLOAD_DIR, media.file)); } catch (err) { /* 文件可能已清理 */ }
  store.state.media = store.state.media.filter(function (m) { return m.id !== id; });
  store.save();
  return { ok: true };
}

module.exports = { handleUpload, serve, remove, publicMedia, readBody, parseMultipart };
