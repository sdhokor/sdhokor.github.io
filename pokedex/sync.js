/*
  포켓몬 도감 · 명예의 전당 — 배포 · 동기화 설정 (앱 코드와 분리)

  · 배포: GitHub Pages  https://sdhokor.github.io/pokedex/   (저장소 sdhokor/sdhokor.github.io · 경로 /pokedex/)
  · 저장: localStorage 키 'pk.*' (키 구조는 app.js 맨 위 '저장소' 절 참고)
  · 이 파일을 페이지보다 먼저 불러오면 app.js가 window.PK_CONFIG · window.PK_SYNC를 읽는다.
  · 클라우드 동기화(기기 변경·캐시 삭제에도 기록 보존)는 adapter 객체를 끼우면 켜진다.

  adapter 규약
  ┌─────────────────────────────────────────────────────────────────────
  │ {
  │   name: 'gist' | 'supabase' | 'firebase' …,          // 표시용 이름
  │   pull(): Promise<{ [key:string]: string } | null>,   // 서버에 저장된 전체 pk.* 스냅샷
  │   push(snapshot: { [key:string]: string }, changed: string[]): Promise<any>,
  │                                                       // 스냅샷 전체 + 이번에 바뀐 키 목록
  │   onStatus?: (status) => void                         // 상태 바뀔 때 알림(선택)
  │ }
  └─────────────────────────────────────────────────────────────────────
  끼우는 곳 (둘 중 하나)
    1) 페이지보다 먼저:  window.PK_SYNC.setAdapter({ name:'gist', pull, push })
    2) 배포 시 config.js에서:  PK_CONFIG.sync.adapter = {...}  ← 이 파일의 init()이 자동 등록
*/
(function(){
  'use strict';

  window.PK_CONFIG = window.PK_CONFIG || {
    appId: 'pokemon-dex',
    title: '포켓몬 도감 · 명예의 전당',
    repo: 'sdhokor/sdhokor.github.io',
    pagesUrl: 'https://sdhokor.github.io/pokedex/',
    storagePrefix: 'pk.',
    schemaVersion: 2,
    sync: { enabled: false, endpoint: '', adapter: null, debounceMs: 900 }
  };

  function nowIso(){ return new Date().toISOString(); }

  var Sync = {
    adapter: null,
    queue: [],
    timer: null,
    busy: false,
    lastPushAt: '',
    lastPullAt: '',
    lastError: '',
    /* app.js가 등록: 서버 스냅샷을 로컬에 합치고 화면을 다시 그린다 */
    onRemote: null,

    setAdapter: function(adapter){
      this.adapter = adapter || null;
      this.lastError = '';
      this._notify();
      return this;
    },
    status: function(){
      var a = window.PK_CONFIG && window.PK_CONFIG.sync ? window.PK_CONFIG.sync : {};
      return {
        configured: !!(window.PK_CONFIG && window.PK_CONFIG.sync && window.PK_CONFIG.sync.enabled),
        connected: !!this.adapter,
        name: this.adapter ? (this.adapter.name || 'adapter') : '',
        pending: this.queue.length,
        busy: this.busy,
        lastPushAt: this.lastPushAt,
        lastPullAt: this.lastPullAt,
        lastError: this.lastError,
        endpoint: a.endpoint || ''
      };
    },
    _notify: function(){
      if(this.adapter && typeof this.adapter.onStatus === 'function'){
        try{ this.adapter.onStatus(this.status()); }catch(e){}
      }
    },
    /* 값이 바뀔 때마다 app.js가 호출. 여러 번 저장돼도 debounce 후 한 번만 push */
    notify: function(key, getSnapshot){
      if(!this.adapter || typeof this.adapter.push !== 'function') return;
      if(this.queue.indexOf(key) === -1) this.queue.push(key);
      var self = this;
      var ms = (window.PK_CONFIG && window.PK_CONFIG.sync && window.PK_CONFIG.sync.debounceMs) || 900;
      clearTimeout(this.timer);
      this.timer = setTimeout(function(){ self.flush(getSnapshot); }, ms);
    },
    flush: function(getSnapshot){
      if(!this.adapter || typeof this.adapter.push !== 'function') return Promise.resolve(false);
      if(this.busy || !this.queue.length) return Promise.resolve(false);
      var keys = this.queue.slice();
      var snap = typeof getSnapshot === 'function' ? getSnapshot() : {};
      var self = this;
      this.busy = true; this._notify();
      return Promise.resolve()
        .then(function(){ return self.adapter.push(snap, keys); })
        .then(function(){
          self.queue = self.queue.filter(function(k){ return keys.indexOf(k) === -1; });
          self.lastPushAt = nowIso(); self.lastError = '';
          return true;
        })
        .catch(function(err){
          self.lastError = String((err && err.message) || err || 'push 실패');
          return false;
        })
        .then(function(ok){ self.busy = false; self._notify(); return ok; });
    },
    /* 수동 "지금 올리기" — 대기 큐와 상관없이 전체 스냅샷을 한 번에 올린다 */
    pushAll: function(getSnapshot){
      if(!this.adapter || typeof this.adapter.push !== 'function') return Promise.resolve(false);
      if(this.busy) return Promise.resolve(false);
      var snap = typeof getSnapshot === 'function' ? getSnapshot() : {};
      var self = this;
      this.busy = true; this._notify();
      return Promise.resolve()
        .then(function(){ return self.adapter.push(snap, Object.keys(snap)); })
        .then(function(){ self.queue = []; self.lastPushAt = nowIso(); self.lastError = ''; return true; })
        .catch(function(err){
          self.lastError = String((err && err.message) || err || 'push 실패');
          return false;
        })
        .then(function(ok){ self.busy = false; self._notify(); return ok; });
    },
    /* 서버 스냅샷을 받아 onRemote(스냅샷)로 넘긴다. 반환값: 합친 키 개수 */
    pull: function(){
      if(!this.adapter || typeof this.adapter.pull !== 'function') return Promise.resolve(0);
      var self = this;
      return Promise.resolve()
        .then(function(){ return self.adapter.pull(); })
        .then(function(map){
          self.lastPullAt = nowIso(); self.lastError = '';
          if(!map || typeof map !== 'object'){ self._notify(); return 0; }
          var n = (typeof self.onRemote === 'function') ? (self.onRemote(map) || 0) : 0;
          self._notify();
          return n;
        })
        .catch(function(err){
          self.lastError = String((err && err.message) || err || 'pull 실패');
          self._notify();
          return 0;
        });
    }
  };

  window.PK_SYNC = Sync;

  /* config.js 등에서 adapter를 미리 심어 두었다면 시작 시 한 번 당겨온다 */
  window.PK_SYNC_AUTOSTART = function(){
    var cfg = window.PK_CONFIG && window.PK_CONFIG.sync;
    if(cfg && cfg.enabled && cfg.adapter && !Sync.adapter) Sync.setAdapter(cfg.adapter);
    if(Sync.adapter) Sync.pull();
  };

  /* ───────── v20: GitHub 비밀(secret) Gist 어댑터 ─────────
     · 토큰은 사용자가 ⚙ 백업·설정 화면에서 직접 넣은 값을 이 브라우저의 localStorage(pk.sync.gist.v1)에만 보관한다.
       코드·저장소·스냅샷(pk.*)에는 절대 들어가지 않는다.
     · Gist 파일에는 pk.* 스냅샷 JSON만 저장하고, 토큰은 GitHub API 요청 헤더로만 보낸다.
     · 토큰이 없으면 어댑터가 등록되지 않아 기존처럼 localStorage에만 저장된다(자동 비활성화). */
  var GIST_FILE = 'pokemon-dex-sync.json';
  var GIST_CFG_KEY = 'pk.sync.gist.v1';
  function gistCfg(){
    try{ var o = JSON.parse(localStorage.getItem(GIST_CFG_KEY) || 'null'); return (o && typeof o.token === 'string' && o.token) ? o : null; }catch(e){ return null; }
  }
  function saveGistCfg(o){ try{ localStorage.setItem(GIST_CFG_KEY, JSON.stringify(o)); }catch(e){} }
  function clearGistCfg(){ try{ localStorage.removeItem(GIST_CFG_KEY); }catch(e){} }
  function ghFetch(token, path, opts){
    opts = opts || {};
    var headers = {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if(opts.body) headers['Content-Type'] = 'application/json';
    return fetch('https://api.github.com' + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    }).then(function(res){
      return res.text().then(function(txt){
        var data = null; try{ data = txt ? JSON.parse(txt) : null; }catch(e){}
        if(!res.ok){
          var msg = (data && data.message) || ('HTTP ' + res.status);
          var err = new Error(msg); err.status = res.status; throw err;
        }
        return data;
      });
    });
  }
  function makeSnapshotBody(snapshot){
    return JSON.stringify({app:'pokemon-dex', schemaVersion:2, updatedAt: nowIso(), keys: snapshot || {}});
  }
  function parseSnapshotBody(txt){
    if(!txt) return null;
    try{
      var o = JSON.parse(txt);
      if(o && o.keys && typeof o.keys === 'object') return o.keys;
      if(o && typeof o === 'object') return o;
    }catch(e){}
    return null;
  }
  function createGistAdapter(cfg){
    var token = cfg.token, gistId = cfg.gistId || '', login = cfg.login || '';
    var adapter = {
      name: 'GitHub Gist 비공개' + (login ? ' (@' + login + ')' : ''),
      bridge: 'gist',
      gistId: gistId,
      pull: function(){
        if(!gistId) return Promise.resolve(null);
        return ghFetch(token, '/gists/' + encodeURIComponent(gistId)).then(function(g){
          var f = g && g.files ? g.files[GIST_FILE] : null;
          if(!f) return null;
          if(f.truncated && f.raw_url) return fetch(f.raw_url).then(function(r){ return r.text(); }).then(parseSnapshotBody);
          return parseSnapshotBody(f.content);
        }).catch(function(err){
          if(err && err.status === 404) return null;
          throw err;
        });
      },
      push: function(snapshot, changed){
        var body = makeSnapshotBody(snapshot);
        if(!gistId){
          var files = {}; files[GIST_FILE] = {content: body};
          return ghFetch(token, '/gists', {
            method: 'POST',
            body: {description: '포켓몬 도감 · 클라우드 동기화 (비공개)', public: false, files: files}
          }).then(function(g){
            if(!g || !g.id) throw new Error('Gist를 만들지 못했어요');
            gistId = g.id; adapter.gistId = gistId;
            var cur = gistCfg() || {token: token};
            cur.token = token; cur.gistId = gistId; cur.login = login;
            saveGistCfg(cur);
            return g;
          });
        }
        var patch = {}; patch[GIST_FILE] = {content: body};
        return ghFetch(token, '/gists/' + encodeURIComponent(gistId), {method: 'PATCH', body: {files: patch}});
      }
    };
    return adapter;
  }
  function gistConnect(token, gistId){
    token = String(token || '').trim();
    gistId = String(gistId || '').trim();
    if(!token) return Promise.reject(new Error('GitHub 토큰을 입력해 주세요'));
    return ghFetch(token, '/user').then(function(user){
      var login = (user && user.login) || '';
      var cfg = {token: token, gistId: gistId, login: login, at: nowIso()};
      if(!gistId) return cfg;
      return ghFetch(token, '/gists/' + encodeURIComponent(gistId)).then(function(g){
        if(!g || !g.id) throw new Error('Gist를 찾을 수 없어요');
        if(g.public === true) throw new Error('공개 Gist예요 — 비밀(secret) Gist ID를 넣어 주세요');
        return cfg;
      });
    }).then(function(cfg){
      saveGistCfg(cfg);
      var adapter = createGistAdapter(cfg);
      if(window.PK_SYNC && window.PK_SYNC.setAdapter) window.PK_SYNC.setAdapter(adapter);
      return adapter;
    });
  }
  function gistDisconnect(){
    clearGistCfg();
    if(window.PK_SYNC && window.PK_SYNC.setAdapter) window.PK_SYNC.setAdapter(null);
  }
  function gistBoot(){
    var cfg = gistCfg();
    if(!cfg) return false;
    if(window.PK_SYNC && !window.PK_SYNC.adapter){
      var adapter = createGistAdapter(cfg);
      window.PK_SYNC.setAdapter(adapter);
      window.PK_SYNC.pull();
    }
    return true;
  }
  window.PK_SYNC_GIST = {
    connect: gistConnect,
    disconnect: gistDisconnect,
    boot: gistBoot,
    cfg: function(){
      var c = gistCfg();
      return c ? {login: c.login || '', gistId: c.gistId || '', at: c.at || ''} : null;
    }
  };
})();
