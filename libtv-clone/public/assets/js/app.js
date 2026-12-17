/* LibTV 复刻站 - 真实业务前端（对接 Node API） */
(function () {
  'use strict';

  var API = window.LIBTV_API;
  var RENDER = window.LIBTV_RENDER;

  var state = {
    user: null,
    config: null,
    works: [],
    tag: '全部',
    keyword: ''
  };

  /* ---------------- 基础工具 ---------------- */
  function toast(message, progress) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.innerHTML = '<span class="spinner"></span><span class="msg"></span><span class="progress"><i></i></span>';
      document.body.appendChild(el);
    }
    el.querySelector('.msg').textContent = message;
    el.querySelector('.progress').style.display = progress ? 'block' : 'none';
    el.querySelector('.spinner').style.display = progress ? '' : 'none';
    el.classList.add('show');
  }

  function setToastProgress(value) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.querySelector('.progress i').style.width = Math.max(0, Math.min(100, value)) + '%';
  }

  function hideToast(delay) {
    setTimeout(function () {
      var el = document.getElementById('toast');
      if (el) el.classList.remove('show');
    }, delay || 0);
  }

  function fmtCount(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  function fmtTime(sec) {
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function param(name) {
    return new URLSearchParams(window.location.search).get(name) || '';
  }

  function failToast(err) {
    var message = err && err.message ? err.message : '操作失败，请稍后重试';
    toast(message, false);
    hideToast(2400);
  }

  /* ---------------- 登录弹窗 ---------------- */
  var authModal = null;
  var pendingAction = null;

  function buildAuthModal() {
    if (authModal) return authModal;
    var mask = document.createElement('div');
    mask.className = 'modal-mask';
    mask.id = 'authMask';
    mask.innerHTML = '' +
      '<div class="auth-modal" role="dialog" aria-modal="true" aria-label="登录 LibTV">' +
        '<button class="modal-close" data-auth-close aria-label="关闭">' +
          '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
        '</button>' +
        '<div class="auth-logo">' +
          '<span class="logo-mark"><svg viewBox="0 0 24 24"><path d="M13.5 2 4 14h6l-1.5 8L20 10h-6.5z"/></svg></span>' +
          '<span class="logo-text">Lib<span>TV</span></span>' +
        '</div>' +
        '<h3 id="authTitle">登录 LibTV</h3>' +
        '<p class="auth-sub">账号真实存储在本站服务端，登录后可保存项目、素材与作品</p>' +
        '<div class="auth-tabs"><button class="active" data-mode="login">登录</button><button data-mode="register">注册</button></div>' +
        '<form id="authForm">' +
          '<label class="auth-field"><input id="authAccount" placeholder="手机号或邮箱" autocomplete="username" /></label>' +
          '<label class="auth-field"><input id="authPass" type="password" placeholder="密码（至少 6 位）" autocomplete="current-password" /></label>' +
          '<label class="auth-field" id="authNameField" style="display:none"><input id="authName" placeholder="昵称（可选）" autocomplete="nickname" /></label>' +
          '<button type="submit" class="auth-submit" id="authSubmit">登录</button>' +
        '</form>' +
        '<div class="auth-or">暂不支持短信验证码，请使用账号密码</div>' +
        '<div class="auth-agree">继续即代表同意 <a href="#">《用户协议》</a> 与 <a href="#">《隐私政策》</a></div>' +
      '</div>';
    document.body.appendChild(mask);

    var mode = 'login';
    var account = mask.querySelector('#authAccount');
    var pass = mask.querySelector('#authPass');
    var name = mask.querySelector('#authName');
    var nameField = mask.querySelector('#authNameField');
    var submit = mask.querySelector('#authSubmit');
    var title = mask.querySelector('#authTitle');

    [].slice.call(mask.querySelectorAll('.auth-tabs button')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        mode = btn.getAttribute('data-mode');
        [].slice.call(mask.querySelectorAll('.auth-tabs button')).forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var isRegister = mode === 'register';
        nameField.style.display = isRegister ? '' : 'none';
        submit.textContent = isRegister ? '注册并登录' : '登录';
        title.textContent = isRegister ? '注册 LibTV' : '登录 LibTV';
        pass.setAttribute('autocomplete', isRegister ? 'new-password' : 'current-password');
      });
    });

    mask.querySelector('#authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var acc = account.value.trim();
      var pwd = pass.value;
      if (!acc || !pwd) {
        toast('请填写账号与密码', false);
        hideToast(1600);
        return;
      }
      submit.disabled = true;
      submit.textContent = mode === 'register' ? '注册中…' : '登录中…';
      var task = mode === 'register'
        ? API.register(acc, pwd, name.value.trim())
        : API.login(acc, pwd);
      task.then(function (user) {
        state.user = user;
        paintAuth();
        closeAuth();
        toast(mode === 'register' ? '注册成功，已自动登录' : '登录成功', false);
        hideToast(1200);
        setTimeout(function () {
          if (pendingAction) {
            var action = pendingAction;
            pendingAction = null;
            action();
          } else {
            window.location.reload();
          }
        }, 700);
      }).catch(function (err) {
        toast(err.message || '登录失败', false);
        hideToast(2400);
        submit.disabled = false;
        submit.textContent = mode === 'register' ? '注册并登录' : '登录';
      });
    });

    mask.addEventListener('click', function (e) {
      if (e.target === mask || e.target.closest('[data-auth-close]')) closeAuth();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAuth();
    });

    authModal = mask;
    return mask;
  }

  function openAuth(action) {
    pendingAction = action || null;
    buildAuthModal().classList.add('open');
    var acc = document.getElementById('authAccount');
    if (acc) acc.focus();
  }

  function closeAuth() {
    if (authModal) authModal.classList.remove('open');
  }

  function requireLogin() {
    if (state.user) return true;
    openAuth();
    return false;
  }

  function paintAuth() {
    var user = state.user;
    [].slice.call(document.querySelectorAll('.btn-signup')).forEach(function (btn) {
      if (user) {
        btn.classList.add('logged');
        btn.innerHTML = '<b>' + escapeHtml(user.name.charAt(0)) + '</b>' + escapeHtml(user.name);
      } else {
        btn.classList.remove('logged');
        btn.textContent = '注册 / 登录';
      }
    });
  }

  function initAuthClicks() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('.btn-signup, .js-login');
      if (!btn) return;
      e.preventDefault();
      if (state.user && btn.classList.contains('btn-signup')) {
        var menu = confirm('退出登录？');
        if (!menu) return;
        API.logout().then(function () {
          state.user = null;
          paintAuth();
          toast('已退出登录', false);
          hideToast(1200);
          setTimeout(function () { window.location.reload(); }, 600);
        });
        return;
      }
      openAuth();
    });
  }

  /* ---------------- 卡片模板 ---------------- */
  function cardHTML(item) {
    return '' +
      '<a class="card" href="work.html?id=' + encodeURIComponent(item.id) + '" data-id="' + escapeHtml(item.id) + '">' +
        '<div class="thumb">' +
          (item.cover
            ? '<img loading="lazy" src="' + escapeHtml(item.cover) + '" alt="' + escapeHtml(item.title) + '" />'
            : '<div class="thumb-fallback">本地渲染</div>') +
          '<span class="badge-like' + (item.liked ? ' liked' : '') + '" data-like="' + escapeHtml(item.id) + '">' +
            '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7 3c0 4.9-7 9.3-7 9.3z"/></svg>' +
            '<b>' + fmtCount(item.likes) + '</b>' +
          '</span>' +
          (item.videoUrl ? '<span class="badge-live">可播放</span>' : '') +
          '<span class="badge-time">' + escapeHtml(item.duration || '00:00') + '</span>' +
          '<span class="play-hover"><span><svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg></span></span>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="card-title">' + escapeHtml(item.title) + '</div>' +
          '<div class="card-meta">' +
            (item.avatar
              ? '<img loading="lazy" src="' + escapeHtml(item.avatar) + '" alt="' + escapeHtml(item.author) + '" />'
              : '<span class="avatar-fallback"></span>') +
            '<span class="card-author" data-author="' + escapeHtml(item.author) + '">' + escapeHtml(item.author) + '</span>' +
            '<span class="card-tag">' + escapeHtml(item.tag) + '</span>' +
          '</div>' +
        '</div>' +
      '</a>';
  }

  function bindCards(root) {
    root.addEventListener('click', function (e) {
      var likeEl = e.target.closest('[data-like]');
      if (likeEl) {
        e.preventDefault();
        e.stopPropagation();
        if (!requireLogin()) return;
        var id = likeEl.getAttribute('data-like');
        API.like(id).then(function (data) {
          likeEl.classList.toggle('liked', data.liked);
          likeEl.querySelector('b').textContent = fmtCount(data.likes);
        }).catch(failToast);
        return;
      }
      var authorEl = e.target.closest('[data-author]');
      if (authorEl) {
        e.preventDefault();
        e.stopPropagation();
        window.location.href = 'creator.html?u=' + encodeURIComponent(authorEl.getAttribute('data-author'));
      }
    });
  }

  /* ---------------- 首页 ---------------- */
  function initHome() {
    var grid = document.getElementById('feedGrid');
    var tabsEl = document.getElementById('feedTabs');
    var countEl = document.getElementById('feedCount');
    var searchEl = document.getElementById('feedSearch');
    if (!grid || !tabsEl) return;

    var categories = (state.config && state.config.categories) || ['全部'];
    categories.forEach(function (name) {
      var btn = document.createElement('button');
      btn.className = 'tab' + (name === state.tag ? ' active' : '');
      btn.textContent = name;
      btn.addEventListener('click', function () {
        state.tag = name;
        [].slice.call(tabsEl.children).forEach(function (c) { c.classList.remove('active'); });
        btn.classList.add('active');
        load();
      });
      tabsEl.appendChild(btn);
    });

    var timer = null;
    function load() {
      grid.innerHTML = '<div class="empty">正在加载作品…</div>';
      API.works({ tag: state.tag, q: state.keyword, sort: 'latest' }).then(function (data) {
        state.works = data.items;
        grid.innerHTML = data.items.length
          ? data.items.map(cardHTML).join('')
          : '<div class="empty">没有找到匹配的作品</div>';
        if (countEl) countEl.textContent = String(data.total);
      }).catch(function (err) {
        grid.innerHTML = '<div class="empty">作品加载失败：' + escapeHtml(err.message) + '</div>';
      });
    }

    if (searchEl) {
      searchEl.addEventListener('input', function () {
        state.keyword = searchEl.value.trim();
        clearTimeout(timer);
        timer = setTimeout(load, 320);
      });
      searchEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && searchEl.value.trim()) {
          window.location.href = 'search.html?q=' + encodeURIComponent(searchEl.value.trim());
        }
      });
    }

    bindCards(grid);
    load();
    initSeg();
    initHeroPrompt();
  }

  function initSeg() {
    var seg = document.getElementById('heroSeg');
    if (!seg) return;
    var thumb = seg.querySelector('.seg-thumb');
    var btns = [].slice.call(seg.querySelectorAll('.seg-btn'));

    function move(btn) {
      if (!btn) return;
      btns.forEach(function (b) { b.classList.remove('active'); });
      btn.classList.add('active');
      thumb.style.width = btn.offsetWidth + 'px';
      thumb.style.transform = 'translateX(' + (btn.offsetLeft - 2) + 'px)';
    }

    btns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = btn.getAttribute('data-href');
        if (target) {
          window.location.href = target;
          return;
        }
        move(btn);
        toast('当前为画布创作模式', false);
        hideToast(1200);
      });
    });

    requestAnimationFrame(function () { move(seg.querySelector('.seg-btn.active') || btns[0]); });
  }

  function initHeroPrompt() {
    var input = document.getElementById('agentInput');
    var send = document.getElementById('agentSend');
    var card = document.getElementById('createCard');

    function go() {
      var value = input ? input.value.trim() : '';
      if (!requireLogin()) return;
      API.createProject({ name: value ? value.slice(0, 18) : '未命名画布', mode: 'canvas', prompt: value })
        .then(function (data) {
          window.location.href = 'workspace.html?id=' + data.project.id;
        })
        .catch(function (err) {
          if (err.status === 401) { openAuth(); return; }
          failToast(err);
        });
    }

    if (send) send.addEventListener('click', go);
    if (input) {
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    }
    if (card) {
      card.addEventListener('click', function () {
        if (!requireLogin()) return;
        API.createProject({ name: '未命名画布', mode: 'canvas' })
          .then(function (data) { window.location.href = 'workspace.html?id=' + data.project.id; })
          .catch(failToast);
      });
    }

    [].slice.call(document.querySelectorAll('.quick-tile')).forEach(function (tile) {
      tile.addEventListener('click', function () {
        var label = tile.querySelector('.qt-title').textContent.trim();
        if (!requireLogin()) return;
        API.createProject({ name: label, mode: 'canvas', prompt: label })
          .then(function (data) { window.location.href = 'workspace.html?id=' + data.project.id; })
          .catch(failToast);
      });
    });

    var cta = document.querySelector('.promo-cta');
    if (cta) {
      cta.addEventListener('click', function () {
        toast('会员能力暂未开放，生成与出片当前免费', false);
        hideToast(1800);
      });
    }
  }

  /* ---------------- 项目（画布工作台） ---------------- */
  function initWorkspace() {
    var canvasArea = document.getElementById('canvasArea');
    if (!canvasArea) return;

    if (!state.user) {
      showGate(document.body, '登录后可创建画布，所有节点会实时保存到服务端', true);
      return;
    }

    var promptEl = document.getElementById('wsPrompt');
    var genBtn = document.getElementById('genBtn');
    var titleEl = document.querySelector('.ws-title');
    var projectId = param('id');
    var project = null;
    var selectedNodeId = null;
    var saveTimer = null;

    function setTitle(name) {
      if (!titleEl) return;
      titleEl.innerHTML = escapeHtml(name) + '<small id="wsSaved" title="点击立即保存">已同步</small>';
      var saved = document.getElementById('wsSaved');
      if (saved) {
        saved.addEventListener('click', function (e) {
          e.stopPropagation();
          if (project) persist(true);
        });
      }
    }

    function markSaving(text) {
      var el = document.getElementById('wsSaved');
      if (el) el.textContent = text;
    }

    function persist(immediate) {
      if (!project) return;
      markSaving('保存中…');
      clearTimeout(saveTimer);
      var run = function () {
        API.updateProject(project.id, {
          name: project.name,
          prompt: project.prompt,
          nodes: project.nodes
        }).then(function (data) {
          project.updatedAt = data.project.updatedAt;
          markSaving('已保存');
        }).catch(function (err) {
          markSaving('保存失败');
          failToast(err);
        });
      };
      if (immediate) run(); else saveTimer = setTimeout(run, 600);
    }

    function nodeEl(node) {
      var el = document.createElement('div');
      el.className = 'node' + (node.id === selectedNodeId ? ' selected' : '');
      el.style.left = (node.x || 60) + 'px';
      el.style.top = (node.y || 80) + 'px';
      el.style.width = (node.w || 280) + 'px';
      el.setAttribute('data-node', node.id);

      var head = '<div class="node-head"><span class="dot"></span>' + escapeHtml(node.title || nodeLabel(node.type)) +
        '<span class="node-idx">#' + escapeHtml(String(node.id).slice(-3)) + '</span></div>';

      var body = '';
      if (node.type === 'image') {
        body = '<div class="node-media"><img src="' + escapeHtml(node.url) + '" alt="素材" /></div>' +
          (node.text ? '<div class="node-caption">' + escapeHtml(node.text) + '</div>' : '');
      } else if (node.type === 'video') {
        body = '<div class="node-media"><video src="' + escapeHtml(node.url) + '" controls playsinline preload="metadata"></video></div>' +
          '<div class="node-footer"><span class="pill">可播放</span><span>' + escapeHtml(node.model || '本地渲染') + '</span></div>';
      } else {
        body = '<div class="node-prompt">' + escapeHtml(node.text || '') + '</div>' +
          '<div class="node-footer"><span class="pill">' + escapeHtml(node.model || 'Kling 4.5') + '</span><span>' + escapeHtml(node.duration || '5s') + '</span></div>';
      }
      el.innerHTML = head + body;

      el.addEventListener('click', function (e) {
        if (e.target.closest('video')) return;
        selectedNodeId = node.id;
        renderNodes();
        if (promptEl && typeof node.text === 'string') promptEl.value = node.text;
      });
      return el;
    }

    function nodeLabel(type) {
      return type === 'image' ? '图片节点' : type === 'video' ? '视频节点' : '提示词';
    }

    function renderNodes() {
      [].slice.call(canvasArea.querySelectorAll('.node')).forEach(function (n) { n.remove(); });
      project.nodes.forEach(function (node) { canvasArea.appendChild(nodeEl(node)); });
      drawLinks();
    }

    function drawLinks() {
      var svg = canvasArea.querySelector('.canvas-links');
      if (!svg) return;
      svg.removeAttribute('viewBox');
      svg.innerHTML = '';
      var nodes = [].slice.call(canvasArea.querySelectorAll('.node'));
      for (var i = 0; i < nodes.length - 1; i++) {
        var a = nodes[i].getBoundingClientRect();
        var b = nodes[i + 1].getBoundingClientRect();
        var base = canvasArea.getBoundingClientRect();
        var x1 = a.right - base.left;
        var y1 = a.top - base.top + a.height / 2;
        var x2 = b.left - base.left;
        var y2 = b.top - base.top + b.height / 2;
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        var mid = (x1 + x2) / 2;
        path.setAttribute('d', 'M' + x1 + ' ' + y1 + ' C ' + mid + ' ' + y1 + ', ' + mid + ' ' + y2 + ', ' + x2 + ' ' + y2);
        svg.appendChild(path);
      }
    }

    function addNode(node) {
      node.id = node.id || ('n' + Date.now().toString(36) + Math.floor(Math.random() * 1000));
      node.x = node.x || 60 + Math.floor(Math.random() * 140);
      node.y = node.y || 100 + Math.floor(Math.random() * 160);
      project.nodes.push(node);
      renderNodes();
      persist();
    }

    function boot() {
      var loading = document.createElement('div');
      loading.className = 'canvas-loading';
      loading.textContent = '正在加载项目…';
      canvasArea.appendChild(loading);

      var start = projectId ? API.project(projectId) : API.createProject({ name: '未命名画布', mode: 'canvas' });
      start.then(function (data) {
        project = data.project;
        setTitle(project.name);
        if (promptEl) promptEl.value = project.prompt || '';
        loading.remove();
        renderNodes();
        if (!project.nodes.length) {
          addNode({ type: 'prompt', title: '提示词', text: project.prompt || '雨夜霓虹的重庆街头，少女撑着透明伞回眸，35mm 胶片质感', model: 'Kling 4.5', duration: '5s', x: 56, y: 96, w: 280 });
        }
        if (project.nodes.length) {
          selectedNodeId = project.nodes[0].id;
          if (promptEl && typeof project.nodes[0].text === 'string') promptEl.value = project.nodes[0].text;
          renderNodes();
        }
        if (history.replaceState) {
          history.replaceState(null, '', 'workspace.html?id=' + project.id);
        }
      }).catch(function (err) {
        loading.textContent = '项目加载失败：' + err.message;
        if (err.status === 401) showGate(canvasArea.parentNode, '登录后即可保存画布');
      });
    }

    if (promptEl) {
      promptEl.addEventListener('input', function () {
        if (!project) return;
        var node = selectedNodeId ? project.nodes.find(function (n) { return n.id === selectedNodeId; }) : null;
        if (node) {
          node.text = promptEl.value;
          var el = canvasArea.querySelector('[data-node="' + selectedNodeId + '"] .node-prompt');
          if (el) el.textContent = promptEl.value;
        }
        project.prompt = promptEl.value;
        persist();
      });
    }

    /* 上传素材 */
    var uploadBtn = document.getElementById('uploadBtn');
    var fileInput = document.getElementById('fileInput');
    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;
        toast('正在上传 ' + file.name, true);
        setToastProgress(0);
        API.upload(file, setToastProgress).then(function (data) {
          setToastProgress(100);
          hideToast(600);
          var media = data.media;
          addNode({
            type: media.kind === 'video' ? 'video' : 'image',
            title: media.name,
            url: media.url,
            text: media.name,
            model: '本地素材'
          });
          toast('素材已加入画布', false);
          hideToast(1400);
        }).catch(function (err) {
          failToast(err);
        });
        fileInput.value = '';
      });
    }

    /* 生成 / 本地出片 */
    function localRender(shots, seconds, label) {
      return RENDER.render({ title: label || project.name, shots: shots, seconds: seconds }, {
        onProgress: function (p) {
          toast('本地渲染中 ' + p + '%', true);
          setToastProgress(p);
        }
      });
    }

    function projectShots() {
      return project.nodes.filter(function (n) { return n.type !== 'video'; }).slice(0, 6).map(function (n) {
        return { text: n.text || n.title || '镜头', image: n.type === 'image' ? n.url : null };
      });
    }

    if (genBtn) {
      genBtn.addEventListener('click', function () {
        if (!project) return;
        var prompt = (promptEl && promptEl.value.trim()) || project.prompt || '雨夜霓虹';
        var aiConfigured = state.config && state.config.ai && state.config.ai.configured;

        if (aiConfigured) {
          toast('AI 生成中…', true);
          setToastProgress(15);
          API.createJob({ type: 'image', prompt: prompt, projectId: project.id }).then(function (data) {
            setToastProgress(100);
            hideToast(600);
            if (data.job.status === 'succeeded' && data.job.result) {
              addNode({ type: 'image', title: 'AI 图片', url: data.job.result.url, text: prompt, model: 'AI 生成' });
              toast('AI 图片已加入画布', false);
            } else {
              toast((data.job.error && data.job.error.message) || '生成失败', false);
            }
            hideToast(2000);
          }).catch(failToast);
          return;
        }

        if (!RENDER.supported) {
          toast('当前浏览器不支持本地导出，请使用最新版 Chrome / Edge', false);
          hideToast(2400);
          return;
        }

        var shots = projectShots();
        if (!shots.length) shots = [{ text: prompt }];
        genBtn.disabled = true;
        genBtn.textContent = '渲染中…';
        localRender(shots, Math.min(12, Math.max(4, shots.length * 2.5))).then(function (result) {
          toast('渲染完成，正在保存视频…', true);
          setToastProgress(80);
          return API.upload(RENDER.blobToFile(result.blob, 'render-' + Date.now() + '.webm'), setToastProgress).then(function (data) {
            addNode({ type: 'video', title: '本地渲染成片', url: data.media.url, model: '本地渲染 · ' + Math.round(result.seconds) + 's' });
            setToastProgress(100);
            hideToast(800);
            toast('成片已加入画布（未配置 AI，使用本地渲染）', false);
            hideToast(2600);
          });
        }).catch(function (err) {
          failToast(err);
        }).then(function () {
          genBtn.disabled = false;
          genBtn.textContent = '生成';
        });
      });
    }

    /* 导出成片 */
    var exportBtn = document.querySelector('.ws-header-right .btn-primary');
    if (exportBtn) {
      exportBtn.addEventListener('click', function () {
        if (!project) return;
        var shots = projectShots();
        if (!shots.length) shots = [{ text: project.prompt || project.name }];
        exportBtn.disabled = true;
        toast('正在导出成片…', true);
        setToastProgress(0);
        localRender(shots, Math.min(20, Math.max(6, shots.length * 3)), project.name).then(function (result) {
          var url = URL.createObjectURL(result.blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = (project.name || 'libtv') + '.webm';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          hideToast(600);
          toast('成片已导出到本地（' + Math.round(result.seconds) + ' 秒）', false);
          hideToast(2400);
        }).catch(failToast).then(function () {
          exportBtn.disabled = false;
        });
      });
    }

    /* 标题重命名 */
    if (titleEl) {
      titleEl.style.cursor = 'pointer';
      titleEl.title = '点击重命名项目';
      titleEl.addEventListener('click', function () {
        var next = prompt('项目名称', project ? project.name : '');
        if (!next || !project) return;
        project.name = next.slice(0, 40);
        setTitle(project.name);
        persist(true);
      });
    }

    [].slice.call(document.querySelectorAll('.chip-group')).forEach(function (group) {
      group.addEventListener('click', function (e) {
        var chip = e.target.closest('.chip');
        if (!chip) return;
        [].slice.call(group.querySelectorAll('.chip')).forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
      });
    });

    [].slice.call(document.querySelectorAll('.rail-btn[data-tool]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        [].slice.call(document.querySelectorAll('.rail-btn[data-tool]')).forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
      });
    });

    var zoom = document.getElementById('zoomLevel');
    if (zoom) {
      var level = 82;
      zoom.textContent = level + '%';
      [].slice.call(document.querySelectorAll('.canvas-toolbar button[title="放大"], .canvas-toolbar button[title="缩小"]')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          level += btn.getAttribute('title') === '放大' ? 6 : -6;
          level = Math.max(30, Math.min(200, level));
          zoom.textContent = level + '%';
        });
      });
    }

    var addBtn = document.querySelector('.node-add');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        if (!project) return;
        addNode({
          type: 'prompt',
          title: '提示词',
          text: (promptEl && promptEl.value.trim()) || '新的镜头描述',
          model: 'Kling 4.5',
          duration: '5s'
        });
      });
    }

    window.addEventListener('resize', function () { if (project) drawLinks(); });
    boot();
  }

  /* ---------------- 作品详情 ---------------- */
  function initWork() {
    var root = document.getElementById('watchRoot');
    if (!root) return;
    var id = param('id');
    if (!id) { window.location.href = 'index.html'; return; }

    API.work(id).then(function (data) {
      var item = data.work;
      document.title = item.title + ' - LibTV';
      document.getElementById('wTitle').textContent = item.title;
      document.getElementById('wAuthor').textContent = item.author;
      document.getElementById('wTag').textContent = item.tag;
      if (item.avatar) document.getElementById('wAvatar').src = item.avatar;
      document.getElementById('wDuration').textContent = item.duration;
      document.getElementById('wLikes').textContent = fmtCount(item.likes);
      document.getElementById('wFavs').textContent = fmtCount(item.favorites);
      document.getElementById('wPlays').textContent = fmtCount(item.views) + ' 次播放';
      var coverEl = document.getElementById('wCover');
      if (item.cover) {
        coverEl.src = item.cover;
      } else {
        coverEl.style.display = 'none';
      }
      document.getElementById('wPrompt').textContent = item.prompt || '该作品没有公开提示词。';

      var player = document.getElementById('playerBox');
      if (item.videoUrl) {
        player.classList.add('has-video');
        var video = document.createElement('video');
        video.src = item.videoUrl;
        video.controls = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.className = 'player-video';
        player.insertBefore(video, player.firstChild);
        document.getElementById('bigPlay').style.display = 'none';
      } else {
        var hint = player.querySelector('.play-hint');
        if (hint) hint.textContent = '示例作品未提供源视频，可本地渲染同款';
      }

      API.view(item.id).catch(function () {});

      var likeBtn = document.getElementById('likeBtn');
      if (item.liked) likeBtn.classList.add('on');
      likeBtn.addEventListener('click', function () {
        if (!requireLogin()) return;
        API.like(item.id).then(function (res) {
          likeBtn.classList.toggle('on', res.liked);
          document.getElementById('wLikes').textContent = fmtCount(res.likes);
        }).catch(failToast);
      });

      var favBtn = document.getElementById('favBtn');
      if (item.faved) favBtn.classList.add('on');
      favBtn.addEventListener('click', function () {
        if (!requireLogin()) return;
        API.favorite(item.id).then(function (res) {
          favBtn.classList.toggle('on', res.faved);
          document.getElementById('wFavs').textContent = fmtCount(res.favorites);
        }).catch(failToast);
      });

      var shareBtn = document.getElementById('shareBtn');
      if (shareBtn) {
        shareBtn.addEventListener('click', function () {
          if (navigator.clipboard) navigator.clipboard.writeText(window.location.href);
          toast('作品链接已复制', false);
          hideToast(1400);
        });
      }

      var authorRow = document.querySelector('.author-row');
      if (authorRow) {
        authorRow.addEventListener('click', function (e) {
          if (e.target.closest('button')) {
            if (!requireLogin()) return;
            toast('已关注 ' + item.author, false);
            hideToast(1400);
            return;
          }
          window.location.href = 'creator.html?u=' + encodeURIComponent(item.author);
        });
      }

      /* 本地渲染同款（真实生成可播放视频） */
      var renderBtn = document.getElementById('renderSame');
      if (renderBtn) {
        renderBtn.addEventListener('click', function () {
          if (!RENDER.supported) {
            toast('当前浏览器不支持本地导出视频', false);
            hideToast(2200);
            return;
          }
          var shots = [
            { text: item.prompt || item.title },
            { text: item.tag + ' · ' + item.title },
            { text: 'LibTV 本地渲染 · ' + item.author }
          ];
          renderBtn.disabled = true;
          toast('本地渲染中…', true);
          setToastProgress(0);
          RENDER.render({ title: item.title, shots: shots, seconds: 6 }, {
            onProgress: function (p) { setToastProgress(p); toast('本地渲染中 ' + p + '%', true); }
          }).then(function (result) {
            hideToast(500);
            var url = URL.createObjectURL(result.blob);
            var video = document.createElement('video');
            video.src = url;
            video.controls = true;
            video.autoplay = true;
            video.playsInline = true;
            video.className = 'player-video';
            player.classList.add('has-video');
            var old = player.querySelector('.player-video');
            if (old) old.remove();
            player.insertBefore(video, player.firstChild);
            document.getElementById('bigPlay').style.display = 'none';
            toast('已生成 6 秒样片，可播放或下载', false);
            hideToast(2000);
            renderBtn.disabled = false;
            renderBtn.textContent = '重新渲染';
          }).catch(function (err) {
            failToast(err);
            renderBtn.disabled = false;
          });
        });
      }

      /* 相关作品 */
      API.works({ sort: 'hot' }).then(function (res) {
        var related = res.items.filter(function (w) { return w.id !== item.id; }).slice(0, 4);
        var grid = document.getElementById('relatedGrid');
        grid.innerHTML = related.map(cardHTML).join('');
        bindCards(grid);
      }).catch(function () {});
    }).catch(function (err) {
      root.innerHTML = '<div class="empty">作品加载失败：' + escapeHtml(err.message) + '</div>';
    });
  }

  /* ---------------- 我的项目 ---------------- */
  function initProjects() {
    var grid = document.getElementById('projGrid');
    if (!grid) return;

    if (!state.user) {
      showGate(grid, '登录后可查看、创建和删除你的项目');
      return;
    }

    var filter = '全部';
    var items = [];

    function render() {
      var list = items.filter(function (p) {
        return filter === '全部' || modeLabel(p.mode) === filter;
      });
      grid.innerHTML = list.map(function (p) {
        var cover = '';
        (p.nodes || []).some(function (n) {
          if (n.type === 'image' && n.url) { cover = n.url; return true; }
          return false;
        });
        return '' +
          '<a class="proj-card" href="workspace.html?id=' + encodeURIComponent(p.id) + '">' +
            '<div class="proj-cover">' +
              (cover ? '<img src="' + escapeHtml(cover) + '" alt="" />' : '<span class="proj-empty">空白画布</span>') +
              '<span class="pc-mode">' + escapeHtml(modeLabel(p.mode)) + '</span>' +
            '</div>' +
            '<div class="proj-info">' +
              '<div class="proj-name">' + escapeHtml(p.name) + '</div>' +
              '<div class="proj-meta"><span>' + escapeHtml(timeAgo(p.updatedAt)) + '</span><span class="dot"></span><span>' + (p.nodes || []).length + ' 个节点</span></div>' +
            '</div>' +
          '</a>';
      }).join('') +
        '<a class="proj-new" href="#" id="projNew" style="aspect-ratio:auto">' +
          '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>新建画布' +
        '</a>';

      var newBtn = document.getElementById('projNew');
      if (newBtn) {
        newBtn.addEventListener('click', function (e) {
          e.preventDefault();
          API.createProject({ name: '未命名画布', mode: 'canvas' }).then(function (data) {
            window.location.href = 'workspace.html?id=' + data.project.id;
          }).catch(failToast);
        });
      }
    }

    function modeLabel(mode) {
      return mode === 'chat' ? '对话' : mode === 'code' ? '代码' : '画布';
    }

    function timeAgo(ts) {
      var diff = Date.now() - ts;
      if (diff < 60000) return '刚刚更新';
      if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
      if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
      return Math.floor(diff / 86400000) + ' 天前';
    }

    API.projects().then(function (data) {
      items = data.items;
      render();
    }).catch(failToast);

    [].slice.call(document.querySelectorAll('.seg-tabs-sm button')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        [].slice.call(document.querySelectorAll('.seg-tabs-sm button')).forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        filter = btn.getAttribute('data-filter') || '全部';
        render();
      });
    });

    var search = document.getElementById('projSearch');
    if (search) {
      search.addEventListener('input', function () {
        var kw = search.value.trim();
        [].slice.call(grid.querySelectorAll('.proj-card')).forEach(function (c) {
          var name = c.querySelector('.proj-name').textContent;
          c.style.display = !kw || name.indexOf(kw) > -1 ? '' : 'none';
        });
      });
    }
  }

  /* ---------------- 创作者主页 ---------------- */
  function initCreator() {
    var root = document.getElementById('creatorRoot');
    if (!root) return;
    var name = param('u') || '';

    if (!name) {
      window.location.href = 'index.html';
      return;
    }

    API.creator(name).then(function (data) {
      var c = data.creator;
      document.title = c.name + ' 的主页 - LibTV';
      document.getElementById('cName').textContent = c.name;
      if (c.avatar) document.getElementById('cAvatar').src = c.avatar;
      document.getElementById('cDesc').textContent = 'LibTV 创作者 · ' + c.tag;
      document.getElementById('cWorks').textContent = String(c.stats.works);
      document.getElementById('cLikes').textContent = fmtCount(c.stats.likes);
      document.getElementById('cFans').textContent = fmtCount(c.stats.fans);

      var grid = document.getElementById('creatorGrid');
      grid.innerHTML = c.works.map(cardHTML).join('');
      bindCards(grid);

      var follow = document.getElementById('followBtn');
      var followed = state.user && state.user.followed.indexOf(c.name) > -1;
      follow.textContent = followed ? '已关注' : '关注';
      follow.classList.toggle('on', Boolean(followed));
      follow.addEventListener('click', function () {
        if (!requireLogin()) return;
        followed = !followed;
        follow.textContent = followed ? '已关注' : '关注';
        follow.classList.toggle('on', followed);
        toast(followed ? '已关注 ' + c.name : '已取消关注', false);
        hideToast(1300);
      });
    }).catch(function (err) {
      root.innerHTML = '<div class="empty">创作者不存在：' + escapeHtml(err.message) + '</div>';
    });
  }

  /* ---------------- 模型竞技场 ---------------- */
  function initArena() {
    var grid = document.getElementById('arenaGrid');
    if (!grid) return;

    function load() {
      API.arena().then(function (data) {
        grid.innerHTML = data.pairs.map(function (pair) {
          var total = pair.votes.left + pair.votes.right;
          var rightRate = total ? Math.round((pair.votes.right / total) * 100) : 50;
          return '' +
            '<div class="arena-card" data-pair="' + pair.id + '">' +
              '<div class="arena-shot"><img src="' + escapeHtml(pair.cover) + '" alt="" />' +
                '<span class="an-label"><i></i>A / B 盲测</span>' +
                '<span class="an-model">' + escapeHtml(pair.left) + ' vs ' + escapeHtml(pair.right) + '</span>' +
              '</div>' +
              '<div class="arena-body">' +
                '<div class="arena-prompt">' + escapeHtml(pair.prompt) + '</div>' +
                '<div class="arena-pick">' +
                  '<button data-vote="left" class="' + (pair.myVote === 'left' ? 'voted' : '') + '">A · ' + escapeHtml(pair.left) + '（' + pair.votes.left + '）</button>' +
                  '<button data-vote="right" class="' + (pair.myVote === 'right' ? 'voted' : '') + '">B · ' + escapeHtml(pair.right) + '（' + pair.votes.right + '）</button>' +
                '</div>' +
                '<div class="arena-rate"><span>B 胜率 ' + rightRate + '%</span><span>共 ' + total + ' 票</span></div>' +
              '</div>' +
            '</div>';
        }).join('');

        [].slice.call(grid.querySelectorAll('.arena-pick')).forEach(function (group) {
          group.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-vote]');
            if (!btn) return;
            if (!requireLogin()) return;
            var pairId = group.closest('.arena-card').getAttribute('data-pair');
            API.vote(pairId, btn.getAttribute('data-vote')).then(function () {
              toast('投票已记录', false);
              hideToast(1100);
              load();
            }).catch(failToast);
          });
        });

        var totalEl = document.getElementById('arenaTotal');
        if (totalEl) totalEl.textContent = String(Math.round(data.totalVotes));
      }).catch(failToast);
    }

    load();
    var swap = document.querySelector('.page-hero .btn-secondary');
    if (swap) swap.addEventListener('click', function () { load(); toast('已刷新对比结果', false); hideToast(1200); });
  }

  /* ---------------- 搜索结果 ---------------- */
  function initSearch() {
    var input = document.getElementById('searchInput');
    var grid = document.getElementById('searchGrid');
    if (!input || !grid) return;

    var timer = null;

    function render(keyword) {
      API.search(keyword).then(function (data) {
        document.getElementById('searchCount').textContent = String(data.works.length);
        document.getElementById('searchKeyword').textContent = data.keyword || '全部作品';
        document.getElementById('personList').innerHTML = data.creators.length
          ? data.creators.map(function (p) {
              return '<a class="person-row" href="creator.html?u=' + encodeURIComponent(p.name) + '">' +
                (p.avatar ? '<img src="' + escapeHtml(p.avatar) + '" alt="" />' : '<span class="avatar-fallback"></span>') +
                '<div><div class="pr-name">' + escapeHtml(p.name) + '</div>' +
                '<div class="pr-desc">' + escapeHtml(p.tag) + ' · ' + p.works + ' 个作品 · ' + fmtCount(p.likes) + ' 赞</div></div>' +
                '<span class="pr-right">查看主页 →</span></a>';
            }).join('')
          : '<div class="empty" style="padding:24px 0">没有匹配的创作者</div>';

        grid.innerHTML = data.works.length
          ? data.works.map(cardHTML).join('')
          : '<div class="empty">没有找到相关作品，试试「香水」「动漫」或作者名</div>';
      }).catch(failToast);
    }

    input.value = param('q');
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { render(input.value.trim()); }, 300);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var q = input.value.trim();
        history.replaceState(null, '', q ? 'search.html?q=' + encodeURIComponent(q) : 'search.html');
        render(q);
      }
    });

    var go = document.getElementById('searchGo');
    if (go) go.addEventListener('click', function () { render(input.value.trim()); });

    [].slice.call(document.querySelectorAll('.search-tip a')).forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        input.value = a.textContent.trim();
        render(input.value);
      });
    });

    bindCards(grid);
    render(input.value.trim());
  }

  /* ---------------- 对话创作 ---------------- */
  function initChat() {
    var thread = document.getElementById('chatThread');
    if (!thread) return;

    if (!state.user) {
      showGate(thread, '登录后与 Agent 的对话会保存到服务端');
      return;
    }

    var side = document.querySelector('.chat-side');
    var input = document.getElementById('chatInput');
    var sendBtn = document.getElementById('chatSend');
    var currentId = param('id');
    var chats = [];

    function scrollBottom() { thread.scrollTop = thread.scrollHeight; }

    function msgEl(role, text, engine) {
      var wrap = document.createElement('div');
      wrap.className = 'msg' + (role === 'user' ? ' me' : '');
      var avatar = role === 'user'
        ? '<span class="msg-avatar">' + escapeHtml(state.user.name.charAt(0)) + '</span>'
        : '<span class="msg-avatar agent"><svg viewBox="0 0 24 24"><path d="M13.5 2 4 14h6l-1.5 8L20 10h-6.5z"/></svg></span>';
      var badge = engine === 'local'
        ? '<div class="msg-engine">本地规则模板（未配置 AI）</div>'
        : (engine === 'ai' ? '<div class="msg-engine ai">AI 模型输出</div>' : '');
      wrap.innerHTML = avatar +
        '<div class="msg-body"><div class="bubble" style="white-space:pre-wrap">' + escapeHtml(text) + '</div>' + badge + '</div>';
      return wrap;
    }

    function paintSide() {
      if (!side) return;
      var list = side.querySelectorAll('.chat-thread-item');
      [].slice.call(list).forEach(function (n) { n.remove(); });
      chats.forEach(function (c) {
        var btn = document.createElement('button');
        btn.className = 'chat-thread-item' + (c.id === currentId ? ' active' : '');
        btn.textContent = c.title;
        btn.addEventListener('click', function () { open(c.id); });
        side.appendChild(btn);
      });
    }

    function open(id) {
      currentId = id;
      history.replaceState(null, '', 'chat.html?id=' + id);
      API.chat(id).then(function (data) {
        thread.innerHTML = '';
        if (!data.chat.messages.length) {
          thread.innerHTML = '<div class="chat-welcome"><b>开始新的对话</b><p>描述你想拍的画面、时长与风格，Agent 会给出分镜草稿。未配置 AI 时会使用本地规则模板。</p></div>';
        } else {
          data.chat.messages.forEach(function (m) { thread.appendChild(msgEl(m.role, m.text, m.engine)); });
        }
        paintSide();
        scrollBottom();
      }).catch(failToast);
    }

    function loadChats() {
      API.chats().then(function (data) {
        chats = data.items;
        if (!chats.length) {
          API.createChat('新的创作对话').then(function (res) {
            chats = [{ id: res.chat.id, title: res.chat.title }];
            open(res.chat.id);
          }).catch(failToast);
          return;
        }
        paintSide();
        var target = currentId && chats.some(function (c) { return c.id === currentId; }) ? currentId : chats[0].id;
        open(target);
      }).catch(failToast);
    }

    function submit() {
      var value = (input.value || '').trim();
      if (!value) return;
      input.value = '';
      thread.appendChild(msgEl('user', value));
      scrollBottom();
      var typing = document.createElement('div');
      typing.className = 'msg';
      typing.innerHTML = '<span class="msg-avatar agent"><svg viewBox="0 0 24 24"><path d="M13.5 2 4 14h6l-1.5 8L20 10h-6.5z"/></svg></span>' +
        '<div class="msg-body"><div class="bubble typing"><i></i><i></i><i></i></div></div>';
      thread.appendChild(typing);
      scrollBottom();

      API.sendMessage(currentId, value).then(function (data) {
        typing.remove();
        var last = data.chat.messages[data.chat.messages.length - 1];
        thread.appendChild(msgEl('assistant', last.text, data.engine));
        scrollBottom();
      }).catch(function (err) {
        typing.remove();
        failToast(err);
      });
    }

    if (sendBtn) sendBtn.addEventListener('click', submit);
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submit();
        }
      });
    }

    var newBtn = document.querySelector('.chat-new');
    if (newBtn) {
      newBtn.addEventListener('click', function () {
        API.createChat('新的创作对话').then(function () { loadChats(); }).catch(failToast);
      });
    }

    [].slice.call(document.querySelectorAll('.chat-hint')).forEach(function (hint) {
      hint.addEventListener('click', function () {
        input.value = hint.getAttribute('data-text') || hint.textContent.trim();
        input.focus();
      });
    });

    loadChats();
  }

  /* ---------------- 代码成片 ---------------- */
  function initCode() {
    var view = document.getElementById('codeView');
    if (!view) return;

    var projectId = param('id');
    var project = null;

    function storyboard(shots) {
      var lines = [
        '// LibTV · storyboard.json —— 由项目节点生成（可编辑后重新渲染）',
        '{',
        '  "project": "' + (project ? project.name : '本地渲染示例') + '",',
        '  "aspect": "16:9",',
        '  "fps": 30,',
        '  "shots": ['
      ];
      shots.forEach(function (s, i) {
        lines.push('    { "id": ' + (i + 1) + ', "prompt": "' + String(s.text || '').replace(/"/g, "'").slice(0, 60) + '", "duration": 4 }' + (i < shots.length - 1 ? ',' : ''));
      });
      lines.push('  ],');
      lines.push('  "render": { "resolution": "1280x720", "format": "webm", "engine": "local-canvas" }');
      lines.push('}');
      return lines.join('\n');
    }

    function highlight(code) {
      return escapeHtml(code)
        .replace(/(\/\/[^\n]*)/g, '<span class="tok-com">$1</span>')
        .replace(/"([^"]*)"/g, '<span class="tok-str">"$1"</span>')
        .replace(/\b(true|false|null)\b/g, '<span class="tok-bool">$1</span>')
        .replace(/(^|[\s:,{])(-?\d+(?:\.\d+)?)/g, '$1<span class="tok-num">$2</span>');
    }

    var defaultShots = [
      { text: '雨夜霓虹街头，透明雨伞下的少女背影' },
      { text: '积水中倒映的霓虹，脚步踩碎光斑' },
      { text: '少女回眸，雨滴在伞面炸裂成光' },
      { text: '天台雨停，背影拉长，情绪收束' }
    ];

    var shots = defaultShots;
    var loaded = projectId && state.user
      ? API.project(projectId).then(function (data) {
          project = data.project;
          var nodes = project.nodes.filter(function (n) { return n.type !== 'video'; });
          if (nodes.length) {
            shots = nodes.map(function (n) {
              return { text: n.text || n.title || '镜头', image: n.type === 'image' ? n.url : null };
            });
          }
        }).catch(function () { /* 使用默认分镜 */ })
      : Promise.resolve();

    loaded.then(function () {
      view.innerHTML = highlight(storyboard(shots));
      var titleEl = document.getElementById('codeTitle');
      if (titleEl && project) titleEl.textContent = project.name;
    });

    var bar = document.getElementById('renderBar');
    var percentEl = document.getElementById('renderPercent');
    var stateEl = document.getElementById('renderState');
    var preview = document.getElementById('renderPreview');
    var log = document.getElementById('codeLog');
    var btn = document.getElementById('renderBtn');
    var result = null;

    function logLine(text, cls) {
      var div = document.createElement('div');
      div.className = cls || 'dim';
      div.textContent = text;
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    }

    if (btn) {
      btn.addEventListener('click', function () {
        if (!RENDER.supported) {
          logLine('✗ 当前浏览器不支持 MediaRecorder，无法本地出片', 'err');
          return;
        }
        btn.disabled = true;
        btn.textContent = '渲染中…';
        log.innerHTML = '';
        logLine('› 初始化 Canvas 1280×720 · 30fps');
        logLine('› 分镜数量 ' + shots.length);
        preview.classList.add('rendering');
        if (result) {
          var old = preview.querySelector('video');
          if (old) old.remove();
          result = null;
        }

        RENDER.render({ title: project ? project.name : 'LibTV 本地渲染', shots: shots, seconds: Math.min(24, Math.max(6, shots.length * 3)) }, {
          onProgress: function (p) {
            bar.style.width = p + '%';
            if (percentEl) percentEl.textContent = p + '%';
            if (stateEl) stateEl.textContent = '渲染中 ' + p + '%';
            if (p === 30) logLine('✓ 镜头合成完成');
            if (p === 60) logLine('✓ 运镜与调色已应用');
            if (p === 90) logLine('› 封装容器 webm …');
          }
        }).then(function (res) {
          result = res;
          var url = URL.createObjectURL(res.blob);
          var video = document.createElement('video');
          video.src = url;
          video.controls = true;
          video.autoplay = true;
          video.playsInline = true;
          video.className = 'render-video';
          preview.appendChild(video);
          preview.classList.remove('rendering');
          if (stateEl) stateEl.style.display = 'none';
          bar.style.width = '100%';
          if (percentEl) percentEl.textContent = '100%';
          logLine('✓ 渲染完成：' + (res.blob.size / 1024 / 1024).toFixed(2) + ' MB · ' + Math.round(res.seconds) + ' 秒', 'ok');
          btn.textContent = '重新渲染';
          btn.disabled = false;

          var saveBtn = document.getElementById('saveRender');
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.onclick = function () {
              var a = document.createElement('a');
              a.href = url;
              a.download = (project ? project.name : 'libtv') + '.webm';
              document.body.appendChild(a);
              a.click();
              a.remove();
            };
          }
          var pubBtn = document.getElementById('publishRender');
          if (pubBtn) {
            pubBtn.disabled = false;
            pubBtn.onclick = function () {
              publish(res);
            };
          }
        }).catch(function (err) {
          preview.classList.remove('rendering');
          logLine('✗ 渲染失败：' + err.message, 'err');
          btn.disabled = false;
          btn.textContent = '重新渲染';
        });
      });
    }

    function publish(res) {
      if (!requireLogin()) return;
      var publishBtn = document.getElementById('publishRender');
      publishBtn.disabled = true;
      publishBtn.textContent = '发布中…';
      var title = (document.getElementById('publishTitle') || {}).value || (project ? project.name : '本地渲染作品');
      var tag = (document.getElementById('publishTag') || {}).value || '精选画布';

      var posterFile = null;
      if (res.poster) {
        var base64 = res.poster.split(',')[1];
        var bytes = atob(base64);
        var arr = new Uint8Array(bytes.length);
        for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        posterFile = new File([arr], 'cover.jpg', { type: 'image/jpeg' });
      }

      var jobs = [
        API.upload(RENDER.blobToFile(res.blob, 'render.webm'), function (p) {
          publishBtn.textContent = '上传视频 ' + p + '%';
        })
      ];
      if (posterFile) jobs.push(API.upload(posterFile));

      Promise.all(jobs).then(function (uploaded) {
        var videoMedia = uploaded[0].media;
        var coverMedia = uploaded[1] ? uploaded[1].media : null;
        return API.publish({
          title: title,
          tag: tag,
          duration: fmtTime(res.seconds),
          videoMediaId: videoMedia.id,
          coverMediaId: coverMedia ? coverMedia.id : null,
          prompt: shots.map(function (s) { return s.text; }).join(' / ')
        });
      }).then(function (data) {
        toast('已发布到创作精选', false);
        hideToast(1200);
        setTimeout(function () { window.location.href = 'work.html?id=' + data.work.id; }, 800);
      }).catch(function (err) {
        failToast(err);
        publishBtn.disabled = false;
        publishBtn.textContent = '发布到精选';
      });
    }

    [].slice.call(document.querySelectorAll('.code-tab')).forEach(function (tab) {
      tab.addEventListener('click', function () {
        [].slice.call(document.querySelectorAll('.code-tab')).forEach(function (t) { t.classList.remove('active'); });
        tab.classList.add('active');
        if (tab.textContent.indexOf('grade') > -1) {
          view.innerHTML = highlight([
            '// LibTV · grade.ts',
            'export const grade = {',
            '  lut: "kodak-2383",',
            '  grain: 0.18,',
            '  halation: true,',
            '  contrast: 1.06,',
            '  saturation: 0.94',
            '};'
          ].join('\n'));
        } else if (tab.textContent.indexOf('render') > -1) {
          view.innerHTML = highlight(JSON.stringify({
            resolution: '1280x720',
            fps: 30,
            bitrate: '5Mbps',
            format: 'webm',
            engine: 'local-canvas',
            audio: 'none'
          }, null, 2));
        } else {
          view.innerHTML = highlight(storyboard(shots));
        }
      });
    });
  }

  /* ---------------- 页面公共（促销条 / 抽屉 / 登录门） ---------------- */
  function initPromoBar() {
    var close = document.getElementById('promoClose');
    var bar = document.getElementById('promoBar');
    if (close && bar) {
      close.addEventListener('click', function () {
        bar.classList.add('hide');
        var fab = document.getElementById('fabMenu');
        if (fab) fab.style.top = '16px';
      });
    }

    var digits = document.querySelectorAll('#countdown b');
    if (!digits.length) return;

    function tick() {
      var now = new Date();
      var end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
      var rest = Math.max(0, end - now);
      var h = Math.floor(rest / 3600000);
      var m = Math.floor((rest % 3600000) / 60000);
      var s = Math.floor((rest % 60000) / 1000);
      var ms = Math.floor((rest % 1000) / 10);
      var str = pad(h) + pad(m) + pad(s) + pad(ms);
      for (var i = 0; i < digits.length && i < str.length; i++) digits[i].textContent = str.charAt(i);
    }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    tick();
    setInterval(tick, 60);
  }

  function initDrawer() {
    var drawer = document.getElementById('drawer');
    var mask = document.getElementById('drawerMask');
    var open = document.getElementById('fabMenu');
    var close = document.getElementById('drawerClose');
    if (!drawer || !mask) return;

    function setOpen(value) {
      drawer.classList.toggle('open', value);
      mask.classList.toggle('open', value);
    }
    if (open) open.addEventListener('click', function () { setOpen(true); });
    if (close) close.addEventListener('click', function () { setOpen(false); });
    mask.addEventListener('click', function () { setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  }

  /* 未登录 / 未连接时的页面提示 */
  function showGate(target, message, blocking) {
    if (!target) return;
    var box = document.createElement('div');
    box.className = 'gate' + (blocking ? ' blocking' : '');
    box.innerHTML = '<div class="gate-card"><b>需要登录</b><p>' + escapeHtml(message) + '</p>' +
      '<button class="btn-primary js-login">注册 / 登录</button></div>';
    if (target === document.body) {
      document.body.appendChild(box);
      return;
    }
    if (target.classList && target.classList.contains('chat-thread')) {
      target.innerHTML = '';
      target.appendChild(box);
    } else if (target.id === 'projGrid' || target.id === 'creatorGrid') {
      target.innerHTML = '';
      target.appendChild(box);
    } else {
      target.appendChild(box);
    }
  }

  /* ---------------- 启动 ---------------- */
  function startPages() {
    initHome();
    initWorkspace();
    initWork();
    initProjects();
    initCreator();
    initArena();
    initSearch();
    initChat();
    initCode();
  }

  document.addEventListener('DOMContentLoaded', function () {
    initPromoBar();
    initDrawer();
    initAuthClicks();

    API.config().then(function (cfg) {
      state.config = cfg;
      state.user = cfg.user;
      paintAuth();
      startPages();
    }).catch(function (err) {
      toast('后端未连接：' + err.message, false);
      hideToast(4000);
      startPages();
    });
  });
})();
