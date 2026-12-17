/* LibTV 前端 API 客户端：所有数据都走真实后端 */
(function () {
  'use strict';

  var TOKEN_KEY = 'libtv-token';
  var token = '';
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (err) { token = ''; }

  var user = null;

  function ApiError(code, message, status) {
    this.name = 'ApiError';
    this.code = code || 'UNKNOWN';
    this.message = message || '请求失败';
    this.status = status || 0;
  }
  ApiError.prototype = Object.create(Error.prototype);

  function setToken(value) {
    token = value || '';
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (err) { /* 忽略隐私模式限制 */ }
  }

  function url(path) {
    return path;
  }

  function handle(resp) {
    return resp.text().then(function (text) {
      var json = null;
      try { json = text ? JSON.parse(text) : null; } catch (err) { json = null; }
      if (!resp.ok || !json || json.ok === false) {
        var error = (json && json.error) || {};
        throw new ApiError(error.code || 'HTTP_' + resp.status, error.message || ('请求失败（' + resp.status + '）'), resp.status);
      }
      return json.data;
    });
  }

  function request(method, path, body) {
    var headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    var payload;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    return fetch(url(path), {
      method: method,
      headers: headers,
      body: payload,
      credentials: 'same-origin'
    }).then(handle);
  }

  /* 上传：XHR 以获得真实进度 */
  function upload(file, onProgress) {
    return new Promise(function (resolve, reject) {
      var fd = new FormData();
      fd.append('file', file, file.name || 'upload.bin');
      var xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media');
      if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.withCredentials = true;
      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = function (e) {
          if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
        };
      }
      xhr.onload = function () {
        var json = null;
        try { json = JSON.parse(xhr.responseText); } catch (err) { json = null; }
        if (xhr.status >= 200 && xhr.status < 300 && json && json.ok) resolve(json.data);
        else {
          var err = (json && json.error) || {};
          reject(new ApiError(err.code || 'UPLOAD_FAILED', err.message || '上传失败', xhr.status));
        }
      };
      xhr.onerror = function () { reject(new ApiError('NETWORK', '网络异常，上传失败')); };
      xhr.send(fd);
    });
  }

  var api = {
    ApiError: ApiError,
    setToken: setToken,
    getToken: function () { return token; },
    getUser: function () { return user; },
    setUser: function (value) { user = value; },

    health: function () { return request('GET', '/api/health'); },
    config: function () { return request('GET', '/api/config'); },

    register: function (account, password, name) {
      return request('POST', '/api/auth/register', { account: account, password: password, name: name }).then(function (data) {
        setToken(data.token);
        user = data.user;
        return data.user;
      });
    },
    login: function (account, password) {
      return request('POST', '/api/auth/login', { account: account, password: password }).then(function (data) {
        setToken(data.token);
        user = data.user;
        return data.user;
      });
    },
    logout: function () {
      return request('POST', '/api/auth/logout').then(function (data) {
        setToken('');
        user = null;
        return data;
      });
    },
    me: function () {
      return request('GET', '/api/auth/me').then(function (data) {
        user = data.user;
        if (!data.user) setToken('');
        return data.user;
      });
    },

    works: function (params) {
      var qs = [];
      Object.keys(params || {}).forEach(function (k) {
        if (params[k] !== undefined && params[k] !== '' && params[k] !== '全部') {
          qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
        }
      });
      return request('GET', '/api/works' + (qs.length ? '?' + qs.join('&') : ''));
    },
    work: function (id) { return request('GET', '/api/works/' + encodeURIComponent(id)); },
    like: function (id) { return request('POST', '/api/works/' + encodeURIComponent(id) + '/like'); },
    favorite: function (id) { return request('POST', '/api/works/' + encodeURIComponent(id) + '/favorite'); },
    view: function (id) { return request('POST', '/api/works/' + encodeURIComponent(id) + '/view'); },
    publish: function (payload) { return request('POST', '/api/works', payload); },

    projects: function () { return request('GET', '/api/projects'); },
    project: function (id) { return request('GET', '/api/projects/' + encodeURIComponent(id)); },
    createProject: function (payload) { return request('POST', '/api/projects', payload || {}); },
    updateProject: function (id, payload) { return request('PATCH', '/api/projects/' + encodeURIComponent(id), payload); },
    deleteProject: function (id) { return request('DELETE', '/api/projects/' + encodeURIComponent(id)); },

    upload: upload,
    mediaList: function () { return request('GET', '/api/media'); },
    deleteMedia: function (id) { return request('DELETE', '/api/media/' + encodeURIComponent(id)); },

    jobs: function () { return request('GET', '/api/jobs'); },
    createJob: function (payload) { return request('POST', '/api/jobs', payload); },

    chats: function () { return request('GET', '/api/chats'); },
    createChat: function (title) { return request('POST', '/api/chats', { title: title }); },
    chat: function (id) { return request('GET', '/api/chats/' + encodeURIComponent(id)); },
    sendMessage: function (id, text) { return request('POST', '/api/chats/' + encodeURIComponent(id) + '/messages', { text: text }); },

    search: function (q) { return request('GET', '/api/search?q=' + encodeURIComponent(q || '')); },
    creator: function (name) { return request('GET', '/api/creators/' + encodeURIComponent(name)); },
    arena: function () { return request('GET', '/api/arena'); },
    vote: function (pairId, side) { return request('POST', '/api/arena/' + encodeURIComponent(pairId) + '/vote', { side: side }); }
  };

  window.LIBTV_API = api;
})();
