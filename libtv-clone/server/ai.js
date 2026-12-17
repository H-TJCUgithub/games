'use strict';

/* AI 生成适配层：OpenAI 兼容接口，未配置 Key 时明确报错，不伪造结果 */

const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');

const BASE = (process.env.LIBTV_AI_BASE || process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const KEY = process.env.LIBTV_AI_KEY || process.env.OPENAI_API_KEY || '';
const IMAGE_MODEL = process.env.LIBTV_IMAGE_MODEL || 'gpt-image-1';
const CHAT_MODEL = process.env.LIBTV_CHAT_MODEL || 'gpt-4o-mini';
const VIDEO_ENDPOINT = process.env.LIBTV_VIDEO_ENDPOINT || '';
const VIDEO_KEY = process.env.LIBTV_VIDEO_KEY || KEY;

function configured() {
  return Boolean(KEY);
}

function status() {
  return {
    configured: configured(),
    base: configured() ? BASE : '',
    imageModel: IMAGE_MODEL,
    chatModel: CHAT_MODEL,
    video: Boolean(VIDEO_ENDPOINT)
  };
}

function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function saveMedia(buffer, mime, name, ownerId) {
  const id = store.uid('m');
  const extMap = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/webm': '.webm' };
  const ext = extMap[mime] || '.bin';
  const file = id + ext;
  fs.writeFileSync(path.join(store.UPLOAD_DIR, file), buffer);
  const media = {
    id,
    ownerId: ownerId || null,
    name: String(name || 'AI 生成素材').slice(0, 120),
    mime,
    kind: mime.indexOf('video') === 0 ? 'video' : 'image',
    size: buffer.length,
    file,
    createdAt: Date.now(),
    ai: true
  };
  store.state.media.push(media);
  store.save();
  return { id, url: '/media/' + id, kind: media.kind, mime };
}

async function generateImage(prompt, size, ownerId) {
  if (!configured()) throw fail('AI_NOT_CONFIGURED', '未配置 AI 服务：请在部署环境变量中设置 LIBTV_AI_KEY');
  const body = {
    model: IMAGE_MODEL,
    prompt: String(prompt),
    n: 1,
    size: size || '1024x1024'
  };
  const resp = await fetch(BASE + '/images/generations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000)
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw fail('AI_PROVIDER_ERROR', '图像服务返回 ' + resp.status + '：' + text.slice(0, 300));
  }
  let data;
  try { data = JSON.parse(text); } catch (err) { throw fail('AI_PROVIDER_ERROR', '图像服务返回了非 JSON 响应'); }
  const item = data.data && data.data[0];
  if (!item) throw fail('AI_PROVIDER_ERROR', '图像服务未返回结果');

  let buffer = null;
  let mime = 'image/png';
  if (item.b64_json) {
    buffer = Buffer.from(item.b64_json, 'base64');
  } else if (item.url) {
    const imgResp = await fetch(item.url, { signal: AbortSignal.timeout(120000) });
    if (!imgResp.ok) throw fail('AI_PROVIDER_ERROR', '下载生成图片失败：' + imgResp.status);
    mime = imgResp.headers.get('content-type') || 'image/png';
    buffer = Buffer.from(await imgResp.arrayBuffer());
  }
  if (!buffer) throw fail('AI_PROVIDER_ERROR', '图像服务未返回可保存的图片');
  return saveMedia(buffer, mime, 'AI 图片 · ' + String(prompt).slice(0, 40), ownerId);
}

async function chat(messages, ownerId) {
  if (!configured()) throw fail('AI_NOT_CONFIGURED', '未配置 AI 服务：请在部署环境变量中设置 LIBTV_AI_KEY');
  const resp = await fetch(BASE + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ model: CHAT_MODEL, messages, temperature: 0.8 }),
    signal: AbortSignal.timeout(120000)
  });
  const text = await resp.text();
  if (!resp.ok) throw fail('AI_PROVIDER_ERROR', '对话服务返回 ' + resp.status + '：' + text.slice(0, 300));
  let data;
  try { data = JSON.parse(text); } catch (err) { throw fail('AI_PROVIDER_ERROR', '对话服务返回了非 JSON 响应'); }
  const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!content) throw fail('AI_PROVIDER_ERROR', '对话服务未返回内容');
  void ownerId;
  return content;
}

async function generateVideo(prompt, ownerId) {
  if (!VIDEO_ENDPOINT) {
    throw fail('VIDEO_NOT_CONFIGURED', '未配置视频模型接口：请设置 LIBTV_VIDEO_ENDPOINT（需返回视频 URL）');
  }
  const resp = await fetch(VIDEO_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + VIDEO_KEY },
    body: JSON.stringify({ prompt: String(prompt) }),
    signal: AbortSignal.timeout(180000)
  });
  const text = await resp.text();
  if (!resp.ok) throw fail('AI_PROVIDER_ERROR', '视频服务返回 ' + resp.status + '：' + text.slice(0, 300));
  let data;
  try { data = JSON.parse(text); } catch (err) { throw fail('AI_PROVIDER_ERROR', '视频服务返回了非 JSON 响应'); }
  const url = data.url || (data.data && data.data[0] && data.data[0].url);
  if (!url) throw fail('AI_PROVIDER_ERROR', '视频服务未返回视频地址');
  const videoResp = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!videoResp.ok) throw fail('AI_PROVIDER_ERROR', '下载生成视频失败：' + videoResp.status);
  const buffer = Buffer.from(await videoResp.arrayBuffer());
  return saveMedia(buffer, videoResp.headers.get('content-type') || 'video/mp4', 'AI 视频 · ' + String(prompt).slice(0, 36), ownerId);
}

module.exports = { status, configured, generateImage, chat, generateVideo };
