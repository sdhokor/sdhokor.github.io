/*
  포켓몬 도감 · 명예의 전당 — 배포 · 동기화 설정 (앱 코드와 분리)

  · 배포: GitHub Pages  https://sdhokor.github.io/pokedex/   (저장소 sdhokor/pokedex)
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
    repo: 'sdhokor/pokedex',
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
})();
