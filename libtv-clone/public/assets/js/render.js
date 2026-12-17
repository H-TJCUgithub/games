/* LibTV 本地出片：Canvas 逐帧绘制 + MediaRecorder 导出真实视频文件 */
(function () {
  'use strict';

  var W = 1280;
  var H = 720;

  function supported() {
    return typeof window.MediaRecorder !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      Boolean(HTMLCanvasElement.prototype.captureStream);
  }

  function pickMime() {
    var candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4'
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (window.MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < String(str).length; i++) {
      h ^= String(str).charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function palette(seed) {
    var palettes = [
      ['#0b1020', '#123b57', '#04caf6', '#ec4899'],
      ['#160d1f', '#3a1b4a', '#6a5cff', '#04caf6'],
      ['#101a14', '#1d3b2a', '#7ee0ff', '#a6e3a1'],
      ['#1a1010', '#3d1f1f', '#ff9f6b', '#ec4899']
    ];
    return palettes[seed % palettes.length];
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function loadImage(src) {
    return new Promise(function (resolve) {
      if (!src) { resolve(null); return; }
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  function drawCover(ctx, img, scale, offsetX, offsetY) {
    var ratio = Math.max(W / img.width, H / img.height) * scale;
    var w = img.width * ratio;
    var h = img.height * ratio;
    ctx.drawImage(img, (W - w) / 2 + offsetX, (H - h) / 2 + offsetY, w, h);
  }

  function drawScene(ctx, ctxState) {
    var scene = ctxState.scene;
    var t = ctxState.local;
    var seed = hash(scene.text + ctxState.index);
    var pal = palette(seed);

    var grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, pal[0]);
    grad.addColorStop(0.55, pal[1]);
    grad.addColorStop(1, pal[0]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    /* 霓虹光斑 */
    for (var i = 0; i < 7; i++) {
      var s = hash(scene.text + i);
      var cx = (s % W) + Math.sin(t * 0.8 + i) * 40;
      var cy = ((s >> 8) % H) + Math.cos(t * 0.6 + i) * 30;
      var r = 90 + ((s >> 16) % 160);
      var glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      glow.addColorStop(0, (i % 2 ? pal[2] : pal[3]) + 'AA');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    /* 运动中的雨线 */
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.2;
    for (var j = 0; j < 90; j++) {
      var jx = (hash(scene.text + 'x' + j) % W);
      var jy = ((hash(scene.text + 'y' + j) + t * 900) % (H + 120)) - 60;
      ctx.beginPath();
      ctx.moveTo(jx, jy);
      ctx.lineTo(jx - 5, jy + 26);
      ctx.stroke();
    }

    if (ctxState.image) {
      var zoom = 1.06 + Math.min(t, 4) * 0.02;
      drawCover(ctx, ctxState.image, zoom, Math.sin(t * 0.4) * 16, Math.cos(t * 0.33) * 10);
      ctx.fillStyle = 'rgba(8,10,16,0.35)';
      ctx.fillRect(0, 0, W, H);
    }

    /* 电影黑边 */
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, 54);
    ctx.fillRect(0, H - 54, W, 54);

    /* 标题与镜头说明 */
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '600 21px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(ctxState.title, 46, 36);

    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 15px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('本地渲染 · LibTV', W - 46, 35);

    /* 镜头编号 */
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(4,202,246,0.9)';
    ctx.fillRect(46, H - 118, 3, 46);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = '600 22px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    wrapText(ctx, scene.text, 60, H - 92, W - 190, 30, 2);

    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '500 13px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillText('镜头 ' + (ctxState.index + 1) + ' / ' + ctxState.total, 60, H - 34);

    /* 颗粒质感 */
    for (var k = 0; k < 140; k++) {
      var gx = (hash('g' + k + ctxState.frame) % W);
      var gy = (hash('h' + k + ctxState.frame) % H);
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      ctx.fillRect(gx, gy, 1.6, 1.6);
    }

    /* 暗角 */
    var vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.85);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var chars = String(text).split('');
    var line = '';
    var lines = [];
    for (var i = 0; i < chars.length; i++) {
      var test = line + chars[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = chars[i];
        if (lines.length === maxLines) break;
      } else {
        line = test;
      }
    }
    if (line && lines.length < maxLines) lines.push(line);
    lines.forEach(function (item, index) {
      ctx.fillText(item, x, y + index * lineHeight);
    });
  }

  function render(options, hooks) {
    var opts = options || {};
    var shots = (opts.shots || []).filter(function (s) { return s && (s.text || s.image); });
    if (!shots.length) shots = [{ text: opts.title || 'LibTV 本地渲染' }];

    var per = Number(opts.shotSeconds || 3);
    var total = Math.min(60, Math.max(2, Number(opts.seconds || shots.length * per)));
    var perShot = total / shots.length;

    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');

    var mime = pickMime();
    var stream = canvas.captureStream(30);
    var recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 5000000 } : { videoBitsPerSecond: 5000000 });
    var chunks = [];
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };

    /* 预加载所有同源图片素材（按镜头下标对齐） */
    var images = new Array(shots.length);
    var preload = shots.map(function (shot, i) {
      return loadImage(shot.image).then(function (img) { images[i] = img; return null; });
    });

    return Promise.all(preload).then(function () {
      return new Promise(function (resolve, reject) {
        var startAt = 0;
        var frame = 0;
        var finished = false;

        function stop() {
          if (finished) return;
          finished = true;
          try { if (recorder.state !== 'inactive') recorder.stop(); } catch (err) { /* 忽略 */ }
        }

        recorder.onerror = function (event) {
          reject(event.error || new Error('录制失败'));
        };

        recorder.onstop = function () {
          var blob = new Blob(chunks, { type: mime || 'video/webm' });
          if (!blob.size) {
            reject(new Error('录制结果为空，请重试'));
            return;
          }
          var posterCanvas = document.createElement('canvas');
          posterCanvas.width = W;
          posterCanvas.height = H;
          posterCanvas.getContext('2d').drawImage(canvas, 0, 0, W, H);
          var poster = null;
          try { poster = posterCanvas.toDataURL('image/jpeg', 0.82); } catch (err) { poster = null; }
          resolve({ blob: blob, poster: poster, mime: blob.type, seconds: total, width: W, height: H });
        };

        function draw(now) {
          if (!startAt) startAt = now;
          var elapsed = (now - startAt) / 1000;
          var ratio = Math.min(1, elapsed / total);
          var index = Math.min(shots.length - 1, Math.floor(elapsed / perShot));
          var local = elapsed - index * perShot;
          var scene = shots[index] || shots[0];

          drawScene(ctx, {
            scene: scene,
            image: images[index] || null,
            index: index,
            total: shots.length,
            local: local,
            title: opts.title || 'LibTV 本地渲染',
            frame: frame
          });

          /* 进度条 */
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(0, H - 3, W, 3);
          ctx.fillStyle = '#04caf6';
          ctx.fillRect(0, H - 3, W * ratio, 3);

          frame += 1;
          if (hooks && hooks.onProgress) hooks.onProgress(Math.round(ratio * 100));

          if (elapsed >= total) {
            stop();
            return;
          }
          requestAnimationFrame(draw);
        }

        recorder.start(200);
        requestAnimationFrame(draw);

        if (opts.signal) {
          opts.signal.addEventListener('abort', function () {
            stop();
            reject(new Error('渲染已取消'));
          });
        }
      });
    });
  }

  function blobToFile(blob, filename) {
    try {
      return new File([blob], filename, { type: blob.type });
    } catch (err) {
      blob.name = filename;
      return blob;
    }
  }

  window.LIBTV_RENDER = {
    supported: supported(),
    render: render,
    blobToFile: blobToFile,
    pickMime: pickMime
  };
})();
