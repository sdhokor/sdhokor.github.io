/* 포켓몬 도감 · 명예의 전당 — 미니앱 (데이터: window.PK_*) */
(function(){
'use strict';

/* ───────── 공통 도우미 ───────── */
const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; }); }
function pad4(n){ return String(n).padStart(4, '0'); }
function pctStr(a, b){ if(!b) return '0%'; const v = a / b * 100; return (v === 0 ? '0' : (v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v))) + '%'; }
function pctVal(a, b){ return b ? (a / b * 100) : 0; }
function pctColor(p){
  const v = Math.max(0, Math.min(100, p));
  const stops = [[0,224,90,71],[35,232,148,58],[65,226,198,71],[100,111,211,120]];
  for(let i=0;i<stops.length-1;i++){
    const a=stops[i], b=stops[i+1];
    if(v>=a[0] && v<=b[0]){
      const t=(v-a[0])/(b[0]-a[0]||1);
      const r=Math.round(a[1]+(b[1]-a[1])*t);
      const g=Math.round(a[2]+(b[2]-a[2])*t);
      const bl=Math.round(a[3]+(b[3]-a[3])*t);
      return 'rgb('+r+','+g+','+bl+')';
    }
  }
  return 'rgb(111,211,120)';
}
function pctPill(a, b){
  const p = pctVal(a, b);
  const col = pctColor(p);
  return '<span class="pct-pill" style="--pc:'+col+'">'+pctStr(a,b)+'</span>';
}
function nineGenProgress(){
  let sum = 0; let clearedGens = 0;
  for(let g=1; g<=9; g++){
    const tot = derived.genTot[g], c = derived.genC[g];
    sum += (tot ? c / tot : 0);
    const hasClr = VGROUPS.some(function(gr){ return gr.gen===g && gr.kind!=='soon' && groupCleared(gr); });
    if(hasClr) clearedGens++;
  }
  return { pct: sum / 9 * 100, clearedGens: clearedGens };
}
function fmtPct(v){ return (v === 0 ? '0' : v.toFixed(1).replace(/\.0$/, '')) + '%'; }
let toastTimer = null, toastAct = null;
function hideToast(){ const t = $('#toast'); if(t) t.classList.remove('show', 'has-act'); document.body.classList.remove('toast-on'); toastAct = null; }
function toast(msg, ms){
  const t = $('#toast'); if(!t) return;
  toastAct = null; t.classList.remove('has-act');
  t.innerHTML = '<span class="toast-msg">' + esc(msg) + '</span>';
  t.classList.add('show'); document.body.classList.add('toast-on');
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, ms || 1900);
}
/* 실행 취소 토스트 — 토스트를 탭하면 직전 상태로 되돌린다 */
function toastUndo(msg, undoFn, ms){
  const t = $('#toast'); if(!t) return;
  toastAct = (typeof undoFn === 'function') ? undoFn : null;
  t.innerHTML = '<span class="toast-msg">' + esc(msg) + '</span>' +
    (toastAct ? '<span class="toast-sep" aria-hidden="true">·</span><button type="button" class="toast-act" aria-label="실행 취소">실행 취소</button>' : '');
  t.classList.add('show'); t.classList.toggle('has-act', !!toastAct); document.body.classList.add('toast-on');
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, ms || 4500);
}
function runToastUndo(){ if(!toastAct) return; const fn = toastAct; hideToast(); fn(); }

/* ───────── 데이터 ───────── */
const DEX = window.PK_DEX;                 // [id, ko, en, gen, cls, t1, t2, prev, cond, games(18)]
const GD  = window.PK_GAMES;               // { meta, rows:{code:[[...]]} }
const HOF_INIT = window.PK_HOF_INIT;
const HMD = window.PK_HM;
const CHECKS = window.PK_CHECKS;
const EVENTS = window.PK_EVENTS || { title:'배포 박스', note:'', items:[] };
const WIKI  = window.PK_WIKI || { source:'', versions:{} };   // 버전별 발매일·기종·특징·팁 (data/wiki_meta.js)
const BADGES = window.PK_BADGES || { sets:{}, ver:{} };        // 버전별 체육관 배지 (data/badges.js · v18)
const LORE  = window.DEX_LORE || {};                          // 1~1025 도감 생태·기본 정보·공식 도감 설명 (data/dex_lore.js)
const REG_META = window.PK_REG_META || {cols:10, rows:6, cell:96};
const REG_LIST = window.PK_REGIONAL_FORMS || [];
const REG_BY_ID = {};
const REG_BY_KEY = {};
REG_LIST.forEach(function(rf){
  (REG_BY_ID[rf.id] = REG_BY_ID[rf.id] || []).push(rf);
  REG_BY_KEY[rf.key] = rf;
});
function regFormsForVer(id, vcode){
  const list = REG_BY_ID[id]; if(!list) return [];
  return list.filter(function(rf){ return rf.vers && rf.vers.indexOf(vcode) >= 0; });
}
function regCaught(key){
  try { return localStorage.getItem('pk.rf.' + key) === '1'; } catch(e){ return false; }
}
function setRegCaught(key, on){
  try { if(on) localStorage.setItem('pk.rf.' + key, '1'); else localStorage.removeItem('pk.rf.' + key); } catch(e){}
}
function regSpr(idx, shiny, size){
  const cols = REG_META.cols || 10, rows = REG_META.rows || 6;
  const col = idx % cols, row = Math.floor(idx / cols);
  const bx = (col * 100 / (cols - 1 || 1)).toFixed(4);
  const by = (row * 100 / (rows - 1 || 1)).toFixed(4);
  const file = shiny ? 'sprites/atlas_reg_s.webp' : 'sprites/atlas_reg_n.webp';
  return '<span class="spr reg-spr" style="width:' + size + 'px;height:' + size + 'px;background-image:url(' + file + ');background-size:' + (cols * 100) + '% ' + (rows * 100) + '%;background-position:' + bx + '% ' + by + '%" aria-hidden="true"></span>';
}
function verForm(id, vcode){
  const vrfs = vcode ? regFormsForVer(id, vcode) : [];
  return vrfs.length ? vrfs[0] : null;
}
/* 버전별 실제 타입 — 해당 버전에 리전폼이 있으면 그 폼의 타입(예: 썬 알로라 닥트리오 = 땅·강철) */
function verTypes(id, vcode){
  const rf = verForm(id, vcode);
  if(rf) return [rf.t1, rf.t2].filter(Boolean);
  const d = DEXA[id];
  return d ? [d.t1, d.t2].filter(Boolean) : [];
}
function verSpr(id, vcode, shiny, size){
  const rf = verForm(id, vcode);
  return rf ? regSpr(rf.idx, shiny, size) : spr(id, shiny, size);
}
function groupSelectHTML(groups, selId, selKey, ariaLabel){
  const opts = groups.map(function(gg){
    const done = gg.kind !== 'soon' && groupCleared(gg);
    const lbl = gg.label + (KIND_TAG[gg.kind] ? ' (' + KIND_TAG[gg.kind] + ')' : '') + (done ? ' ✓' : '');
    return '<option value="' + esc(gg.id) + '"' + (gg.id === selId ? ' selected' : '') + '>' + esc(lbl) + '</option>';
  }).join('');
  return '<div class="gsel-wrap"><select class="sel gsel" data-sel="' + esc(selKey) + '" aria-label="' + esc(ariaLabel || '세대·작품 선택') + '">' + opts + '</select></div>';
}
function pokeballSvg(caught, size){
  const sz = size || 18;
  if(caught){
    return '<svg class="pball on" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10.5" fill="#FFFFFF" stroke="#1F2937" stroke-width="2"/>' +
      '<path d="M1.8 12A10.2 10.2 0 0 1 22.2 12Z" fill="#EF4444" stroke="#1F2937" stroke-width="1.6"/>' +
      '<path d="M1.5 12H22.5" stroke="#1F2937" stroke-width="2.2"/>' +
      '<circle cx="12" cy="12" r="3.6" fill="#FFFFFF" stroke="#1F2937" stroke-width="2"/>' +
      '<circle cx="12" cy="12" r="1.4" fill="#FEE2E2"/>' +
      '<path d="M7 6.5A6.2 6.2 0 0 1 11.2 4.6" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.6" stroke-linecap="round"/>' +
    '</svg>';
  }
  return '<svg class="pball off" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="10.5" fill="#2A2D33" stroke="#6B7280" stroke-width="1.8"/>' +
    '<path d="M1.8 12A10.2 10.2 0 0 1 22.2 12Z" fill="#4B5563" stroke="#6B7280" stroke-width="1.3"/>' +
    '<path d="M1.8 12H22.2" stroke="#6B7280" stroke-width="2"/>' +
    '<circle cx="12" cy="12" r="3.5" fill="#2A2D33" stroke="#6B7280" stroke-width="1.8"/>' +
  '</svg>';
}
function regionalSectionHTML(id, vcode){
  const list = REG_BY_ID[id]; if(!list || !list.length) return '';
  const cards = list.map(function(rf){
    const rc = regCaught(rf.key);
    const matchVer = vcode && rf.vers && rf.vers.indexOf(vcode) >= 0;
    return '<div class="reg-card' + (rc ? ' caught' : '') + (matchVer ? ' cur-ver' : '') + '" data-reg-key="' + esc(rf.key) + '">' +
      '<div class="reg-sprs">' + regSpr(rf.idx, false, 56) + '</div>' +
      '<div class="reg-info">' +
        '<div class="reg-top"><span class="kbadge reg ' + esc(rf.region) + '">' + esc(rf.form) + '</span>' + (matchVer ? '<span class="kbadge reg-cur">이 버전</span>' : '') + '</div>' +
        '<div class="reg-types">' + tpill(rf.t1) + (rf.t2 ? tpill(rf.t2) : '') + '</div>' +
        '<div class="reg-note">' + esc(rf.note) + '</div>' +
      '</div>' +
      '<button type="button" class="tgl reg-tgl' + (rc ? ' on' : '') + '" data-act="reg-caught" data-key="' + esc(rf.key) + '" aria-pressed="' + rc + '" aria-label="' + esc(rf.form) + ' 포획 체크">' + pokeballSvg(rc, 20) + '</button>' +
    '</div>';
  }).join('');
  return '<div class="msec"><h4>리전폼 (' + list.length + ')</h4><div class="reg-list">' + cards + '</div></div>';
}

/* 한글 초성 검색 */
const CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
function toChoseong(s){
  let out = '';
  for(let i = 0; i < s.length; i++){
    const code = s.charCodeAt(i) - 0xAC00;
    if(code >= 0 && code <= 11171) out += CHO[Math.floor(code / 588)];
    else out += s[i];
  }
  return out;
}
function isChoseongOnly(q){ return /^[ㄱ-ㅎ]+$/.test(q); }
function matchPokeQuery(d, q){
  if(!q) return true;
  if(isChoseongOnly(q)) return toChoseong(d.ko).indexOf(q) !== -1;
  return d.ko.toLowerCase().indexOf(q) !== -1 || d.en.toLowerCase().indexOf(q) !== -1;
}

const META = GD.meta.slice();
const META_BY = {};
const GCODES = [];
META.forEach(function(m, i){ m.idx = i; META_BY[m.code] = m; GCODES.push(m.code); });

const BADGE = {R:'R', S:'S', E:'E', LG:'LG', PT:'PT', HG:'HG', B:'B', B2:'B2', X:'X', OR:'OR', SUN:'썬', US:'US', LP:'LP', SW:'SW', BD:'BD', LA:'LA', V:'V', LZA:'ZA', W:'W'};
const WMETA = {code:'W', name:'10세대 W', gen:10, dexName:'미출시 · Pokémon Winds and Waves (2027 예정)', n:0, note:'', moves:[], sub:[], idx:-1};
const NOTE_SHORT = {};

/* ───────── 버전 · 묶음 레이어 (2026-12-30 전 버전 분리 개편) ───────── */
const VERSIONS = window.PK_VERSIONS || {groups:[], attribution:''};
const PARTIES = window.PK_PARTIES || {};
const VGROUPS = VERSIONS.groups.slice();
const VER_BY = {};
const VER_ORDER = [];
VGROUPS.forEach(function(g){
  g.versions.forEach(function(v){ v.group = g; VER_BY[v.code] = v; VER_ORDER.push(v.code); });
});
const REAL_GROUPS = VGROUPS.filter(function(g){ return g.kind !== 'soon'; });
const REAL_VERS = REAL_GROUPS.reduce(function(a, g){ return a + g.versions.length; }, 0);
const KIND_TAG = {remake:'리메이크', seq:'후속작', ultra:'울트라', legends:'레전즈'};
function groupOf(code){ const v = VER_BY[code]; return v ? v.group : null; }
function groupById(id){ for(let i = 0; i < VGROUPS.length; i++){ if(VGROUPS[i].id === id) return VGROUPS[i]; } return null; }
function sheetOf(code){ const v = VER_BY[code]; const g = v && v.group; if(g && g.dexCode && META_BY[g.dexCode]) return g.dexCode; return META_BY[code] ? code : null; }
function primaryOf(g){ for(let i = 0; i < g.versions.length; i++){ if(g.versions[i].code === g.dexCode) return g.versions[i].code; } return g.versions[0].code; }
function versionName(code){ if(VER_BY[code]) return VER_BY[code].name; if(META_BY[code]) return META_BY[code].name; return code === 'W' ? '10세대 W' : code; }
function groupCleared(g){ return g.versions.some(function(v){ return hofState[v.code] && hofState[v.code].clear; }); }
function groupClearCount(g){ return g.versions.filter(function(v){ return hofState[v.code] && hofState[v.code].clear; }).length; }
function clearedCount(){ return VER_ORDER.filter(function(c){ return VER_BY[c] && !VER_BY[c].soon && hofState[c] && hofState[c].clear; }).length; }
function groupShort(g){
  if(g.kind === 'remake') return g.region + ' 리메이크';
  if(g.kind === 'seq') return '하나 2장';
  if(g.kind === 'ultra') return '알로라 울트라';
  if(g.kind === 'soon') return '미출시';
  return g.region;
}

const DEXA = new Array(1026);
const NAME2ID = {};
DEX.forEach(function(r){
  DEXA[r[0]] = { id:r[0], ko:r[1], en:r[2], gen:r[3], cls:r[4], t1:r[5], t2:r[6], prev:r[7], cond:r[8], games:r[9], prevId:0, kids:[] };
  NAME2ID[r[1]] = r[0];
});
DEX.forEach(function(r){
  const o = DEXA[r[0]];
  if(o.prev && NAME2ID[o.prev]){ o.prevId = NAME2ID[o.prev]; DEXA[o.prevId].kids.push(o.id); }
});

const ROWS = {};       // code -> array of row objects
const ROW_BY_NAT = {}; // code -> Map(nat -> row)
GCODES.forEach(function(code){
  const arr = GD.rows[code].map(function(r, i){
    return { i:i, subdex:r[0], local:r[1], nat:r[2], kind:r[3], summary:r[4], method:r[5], level:r[6], rate:r[7], prev:r[8], cond:r[9], held0:r[10], memo:r[11], locs:r[12] };
  });
  ROWS[code] = arr;
  const map = new Map();
  arr.forEach(function(r){ map.set(r.nat, r); });
  ROW_BY_NAT[code] = map;
});

const MOVEKO = {};
Object.keys(HMD.games).forEach(function(code){ HMD.games[code].moves.forEach(function(mv){ MOVEKO[mv[0]] = mv[1]; }); });
const HMSET = {};
Object.keys(HMD.games).forEach(function(code){
  const st = {};
  const L = HMD.games[code].learners;
  Object.keys(L).forEach(function(mv){ st[mv] = new Set(L[mv]); });
  HMSET[code] = st;
});
function hmLearns(code, mv, pid){ const s = HMSET[code]; return !!(s && s[mv] && s[mv].has(pid)); }

/* 스프라이트 아틀라스: 세대별 16열, 96px 타일 */
const ATL = {1:[1,10], 2:[152,7], 3:[252,9], 4:[387,7], 5:[494,10], 6:[650,5], 7:[722,6], 8:[810,6], 9:[906,8]};
function sprStyle(id, shiny, size){
  const d = DEXA[id]; if(!d) return '';
  const a = ATL[d.gen]; const idx = id - a[0]; const col = idx % 16; const row = Math.floor(idx / 16); const rows = a[1];
  return 'width:' + size + 'px;height:' + size + 'px;background-image:url(sprites/atlas_' + (shiny ? 's' : 'n') + '_g' + d.gen + '.webp);background-size:' + (16 * size) + 'px ' + (rows * size) + 'px;background-position:' + (-col * size) + 'px ' + (-row * size) + 'px';
}
function spr(id, shiny, size){ return '<span class="spr" style="' + sprStyle(id, shiny, size) + '" aria-hidden="true"></span>'; }

/* ───────── v21: 세대별 전국도감 (독립 기록 · 지역도감 + 전국도감 해금) ─────────
   · 세대마다 전국도감 범위(#1~#GEN_MAX)를 따로 가진다. 포획 체크는 pk.gd.<세대>.<전국번호>에 저장.
   · 같은 세대 안의 여러 버전(예: 루비·사파이어·에메랄드, 썬·울트라썬)은 하나의 세대 도감 기록을 공유한다.
   · 세대 대표(메인 묶음)의 지역도감을 위 섹션에, 그 세대 전국도감 범위에서 지역도감 밖인 종은
     아래 '전국도감 해금' 섹션에 둔다. (3세대: 호연도감 + 호연 외 · 전국도감 해금) */
const GEN_MAX = {1:151, 2:251, 3:386, 4:493, 5:649, 6:721, 7:809, 8:905, 9:1025};
const GEN_SHEETS = {};
const GEN_INFO = (function(){
  for(let g = 1; g <= 9; g++) GEN_SHEETS[g] = GCODES.filter(function(code){ return META_BY[code].gen === g; });
  const out = {};
  for(let g = 1; g <= 9; g++){
    const groups = VGROUPS.filter(function(x){ return x.gen === g && x.kind !== 'soon'; });
    const grp = groups.filter(function(x){ return x.kind === 'main'; })[0] || groups[0] || null;
    const sheet = (grp && grp.dexCode && ROWS[grp.dexCode]) ? grp.dexCode : (GEN_SHEETS[g][0] || null);
    const meta = sheet ? META_BY[sheet] : null;
    const rows = sheet ? ROWS[sheet] : [];
    const nats = []; const seen = new Set(); const localByNat = {};
    rows.forEach(function(r){ if(!seen.has(r.nat)){ seen.add(r.nat); nats.push(r.nat); localByNat[r.nat] = r.local; } });
    const extras = [];
    for(let n = 1; n <= GEN_MAX[g]; n++){ if(!seen.has(n)) extras.push(n); }
    out[g] = {
      gen:g, max:GEN_MAX[g], group:grp, sheet:sheet,
      dexName: meta ? meta.dexName : (g + '세대 도감'),
      label: grp ? grp.label : (g + '세대'),
      region: grp ? grp.region : (g + '세대'),
      vcode: (grp && grp.dexCode && VER_BY[grp.dexCode]) ? grp.dexCode : ((grp && grp.versions && grp.versions[0]) ? grp.versions[0].code : ''),
      nats: nats, localByNat: localByNat, extras: extras
    };
  }
  return out;
})();
function genOfVersion(code){ const v = VER_BY[code]; return (v && v.group) ? v.group.gen : 0; }
function genOfSpecies(id){ const d = DEXA[id]; return d ? d.gen : 0; }

/* 타입 배지 색 — 글자 대비 4.5:1 이상이 되도록 조정 (v9) */
const TCOL = {'노말':'#7b7466','불꽃':'#c15424','물':'#3476c5','전기':'#d4a400','풀':'#33853c','얼음':'#3aa9bf','격투':'#b8462b','독':'#8b3a96','땅':'#b38d33','비행':'#6370b8','에스퍼':'#bf4c7d','벌레':'#697d15','바위':'#978740','고스트':'#5f4c87','드래곤':'#4c4bc0','악':'#534233','강철':'#698294','페어리':'#ab5796'};
const TDARK = {'전기':1,'얼음':1,'땅':1,'바위':1,'강철':1};
function tpill(t){ if(!t) return ''; const c = TCOL[t] || '#888'; return '<span class="tpill' + (TDARK[t] ? ' dk' : '') + '" style="background:' + c + '">' + esc(t) + '</span>'; }
function tlist(d){ return '<span class="typelist">' + tpill(d.t1) + tpill(d.t2) + '</span>'; }

function kindBadge(kind){
  if(!kind) return '';
  if(kind === '야생') return '<span class="kbadge wild">야생</span>';
  if(kind === '진화') return '<span class="kbadge evo">진화</span>';
  if(kind === '게임 내 입수') return '<span class="kbadge game">게임 내 입수</span>';
  if(kind.indexOf('상대판') === 0) return '<span class="kbadge excl">상대판 독점</span>';
  if(kind.indexOf('특수') === 0) return '<span class="kbadge spec">특수</span>';
  return '<span class="kbadge">' + esc(kind) + '</span>';
}
function rowLine(r){
  if(r.kind === '진화') return '진화: ' + (r.prev || '?') + (r.cond ? ' → ' + r.cond : '');
  const parts = [r.summary, r.method, r.level, r.rate].filter(Boolean);
  return parts.join(' · ') || r.cond || '';
}

/* ───────── 저장소 (localStorage 키 구조) ─────────
   모든 기록은 localStorage의 'pk.' 키에 문자열로 저장한다. (sessionStorage 'pk.ui'는 기기별 화면 상태 — 동기화 대상 아님)
     pk.d.<전국도감번호>        '1' 포획 · '2' 이로치 · '3' 둘 다            전국도감 수동 등록 비트마스크
     pk.g.<버전코드>.<블록번호>   '0'~'3' 문자 64개 — 64종씩 묶은 버전 도감 포획(1)/이로치(2) 비트
     pk.hof.<버전코드>          JSON {tid, date, clear, memo, party:[{id,nick,shiny}×6], puser}
                                 puser=true  → party는 사용자가 직접 정한 '플레이 멤버'
                                 puser=false/없음 → party는 초기 시드(HOF_INIT) — 화면에는 '오늘 추천 멤버'로만 노출
     pk.ms.<항목id>             '1' 미스어블 체크
     pk.bk.<항목id>             '1' 뱅크 체크리스트
     pk.ev.<항목id>             '1' 배포 HOME 대피 체크
     (localStorage pk.google.sess — Google 로그인 세션(30일 유지, v22). 백업·동기화에서는 제외)
     pk.badges.<버전코드>       JSON 배열 — 획득한 배지 id (예: ["kanto-boulder","kanto-cascade"])
   값이 바뀔 때마다 PK_SYNC(동기화 어댑터, sync.js)에 알린다 — 어댑터가 없으면 아무 일도 하지 않음. */
const STORE_PREFIX = (window.PK_CONFIG && window.PK_CONFIG.storagePrefix) || 'pk.';
const STORAGE_KEYS = {
  gdex:  'pk.gd.<세대>.<전국도감번호> — 세대별 전국도감 1 포획 · 2 이로치 비트마스크 (v21)',
  dex:   'pk.d.<전국도감번호> — 예전 전국도감 수동 등록 비트마스크 (읽기·마이그레이션용으로 보존)',
  game:  'pk.g.<버전코드>.<블록번호> — 예전 버전 도감 비트 문자열 (읽기·마이그레이션용으로 보존)',
  hof:   'pk.hof.<버전코드> — JSON {tid,date,clear,memo,party[6],puser}',
  miss:  'pk.ms.<항목id> — 미스어블 체크',
  bank:  'pk.bk.<항목id> — 뱅크 체크리스트',
  event: 'pk.ev.<항목id> — 배포 HOME 대피',
  google: 'localStorage pk.google.sess — Google 로그인 세션(30일 유지) · 백업/동기화 제외',
  badges: 'pk.badges.<버전코드> — JSON 배열(획득한 배지 id) · 체육관 배지 체크',
  ui:    'sessionStorage pk.ui — 화면 상태(탭·선택 버전), 기기별 임시값'
};
const Storage = {
  get: function(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set: function(k, v){
    try { localStorage.setItem(k, v); } catch(e){ toast('저장하지 못했어요'); return false; }
    if(k.indexOf(STORE_PREFIX) === 0 && window.PK_SYNC && typeof window.PK_SYNC.notify === 'function') window.PK_SYNC.notify(k, Storage.snapshot);
    return true;
  },
  del: function(k){
    try { localStorage.removeItem(k); } catch(e){}
    if(k.indexOf(STORE_PREFIX) === 0 && window.PK_SYNC && typeof window.PK_SYNC.notify === 'function') window.PK_SYNC.notify(k, Storage.snapshot);
  },
  keys: function(prefix){
    const out = [];
    try {
      for(let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i);
        if(k && k.indexOf(prefix || STORE_PREFIX) === 0) out.push(k);
      }
    } catch(e){}
    return out;
  },
  snapshot: function(){
    const o = {};
    Storage.keys().forEach(function(k){
      if(k.indexOf('pk.pin.') === 0) return;   /* 구 PIN 잠금 잔여 키(pk.pin.*)는 백업/동기화에서 제외 (v10부터 Google 로그인) */
      if(k.indexOf('pk.sync.') === 0) return;  /* 동기화 토큰·설정은 백업/동기화에 절대 포함하지 않음 (v20) */
      if(k.indexOf('pk.mig.') === 0) return;   /* 일회성 마이그레이션 플래그 제외 */
      if(k.indexOf('pk.google.') === 0) return; /* Google 로그인 세션(pk.google.sess)은 백업/동기화에 포함하지 않음 (v22) */
      o[k] = localStorage.getItem(k);
    });
    return o;
  },
  validKey: function(k){ return typeof k === 'string' && /^pk\.(d|gd|g|hof|ms|bk|ev|badges|rf)\./.test(k); }
};
function lsGet(k){ return Storage.get(k); }
function lsSet(k, v){ return Storage.set(k, v); }
function lsDel(k){ Storage.del(k); }

const CHUNK = 64;
/* v21: 세대별 전국도감이 기록의 원본이다. genDex[세대][전국번호] = 비트마스크(1 포획 · 2 이로치)
   버전 도감(gameState[시트])은 같은 세대 기록을 시트 행 순서로 비춘 캐시 — 같은 세대의 여러 버전이 하나의 기록을 공유한다. */
let genDex = {};
let gameState = {};
let hofState = {};
let msState = new Set();
let bkState = new Set();
let evState = new Set();
let badgeState = {};   // 버전코드 → Set(획득한 배지 id)

function genBits(g, id){ return (genDex[g] && genDex[g][id]) || 0; }
function genCaught(g, id){ return !!(genBits(g, id) & 1); }
function genShiny(g, id){ return !!(genBits(g, id) & 2); }
/* 호환용 — 세대를 따로 주지 않으면 그 포켓몬의 원래 세대 기록을 본다 */
function dexCaught(id){ return genCaught(genOfSpecies(id), id); }
function dexShiny(id){ return genShiny(genOfSpecies(id), id); }
function genDexHasKeys(){
  try{ for(let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if(k && k.indexOf('pk.gd.') === 0) return true; } }catch(e){}
  return false;
}
function genDexMigrated(){ try{ return localStorage.getItem('pk.mig.gd.v1') === '1'; }catch(e){ return true; } }
function loadGenDex(){
  genDex = {};
  for(let g = 1; g <= 9; g++) genDex[g] = {};
  try{
    for(let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i); if(!k || k.indexOf('pk.gd.') !== 0) continue;
      const parts = k.slice(6).split('.'); const g = parseInt(parts[0], 10), id = parseInt(parts[1], 10);
      if(g >= 1 && g <= 9 && id >= 1 && id <= 1025){ const v = parseInt(localStorage.getItem(k), 10) || 0; if(v) genDex[g][id] = v & 3; }
    }
  }catch(e){}
  if(!genDexHasKeys() && !genDexMigrated()) migrateGenDex();
}
/* v21 일회성 마이그레이션 — 기존 pk.d(전국도감 수동) · pk.g(버전 게임 체크) · 예전 초기 시드(레드/실버/바이올렛)를
   세대별 기록으로 옮긴다. 기존 키(pk.d.* · pk.g.*)는 지우지 않고 그대로 남겨 되돌리기·백업 호환을 지킨다. */
function migrateGenDex(){
  function put(g, id, bits){ if(g >= 1 && g <= 9 && id >= 1 && id <= 1025 && bits) genDex[g][id] = (genDex[g][id] || 0) | (bits & 3); }
  /* 1) 명시적으로 저장된 pk.d.<전국번호> → 그 포켓몬의 원래 세대 */
  for(let id = 1; id <= 1025; id++){
    const raw = lsGet('pk.d.' + id);
    if(raw != null){ const v = parseInt(raw, 10) || 0; if(v) put(DEXA[id].gen, id, v); }
  }
  /* 2) 예전 초기값(저장 키가 없을 때만 보이던 값) — 교차 세대 오염 없이 원래 세대에만 */
  for(let id = 1; id <= 151; id++){ if(lsGet('pk.d.' + id) == null) put(1, id, 1); }
  for(let id = 152; id <= 251; id++){ if(lsGet('pk.d.' + id) == null) put(2, id, id === 154 ? 3 : 1); }
  /* 3) 버전 시트에 명시적으로 저장된 pk.g.<시트>.<블록> → 그 시트의 세대 */
  GCODES.forEach(function(code){
    const meta = META_BY[code]; const rows = ROWS[code]; const n = rows.length; const nch = Math.ceil(n / CHUNK);
    const expChunk = new Set();
    for(let c = 0; c < nch; c++){
      const raw = lsGet('pk.g.' + code + '.' + c); if(raw == null) continue;
      expChunk.add(c);
      for(let k = 0; k < raw.length && c * CHUNK + k < n; k++){
        const d = parseInt(raw[k], 10); if(!d) continue;
        put(meta.gen, rows[c * CHUNK + k].nat, d);
      }
    }
    /* 4) 예전 초기값은 사용자가 직접 저장한 적 없는 블록에만 적용:
       레드(관동 151) · 실버(성도 신규 152~251 · #154 이로치) · 바이올렛(held0 400종) */
    rows.forEach(function(r, i){
      if(expChunk.has(Math.floor(i / CHUNK))) return;
      if(r.held0) put(meta.gen, r.nat, 1);
      if(code === 'R') put(1, r.nat, 1);
      if(code === 'S' && DEXA[r.nat].gen === 2) put(2, r.nat, r.nat === 154 ? 3 : 1);
    });
  });
  for(let g = 1; g <= 9; g++){
    Object.keys(genDex[g]).forEach(function(id){ const v = genDex[g][id]; if(v) lsSet('pk.gd.' + g + '.' + id, String(v)); });
  }
  try{ localStorage.setItem('pk.mig.gd.v1', '1'); }catch(e){}
}
function writeGenDex(g, nat, val){
  if(val){ genDex[g][nat] = val & 3; lsSet('pk.gd.' + g + '.' + nat, String(val & 3)); }
  else { delete genDex[g][nat]; lsDel('pk.gd.' + g + '.' + nat); }
}
/* 세대 기록이 바뀌면 같은 세대 모든 버전 시트 캐시(gameState)도 함께 맞춘다 */
function syncGameStateNat(g, nat){
  const bits = genBits(g, nat);
  (GEN_SHEETS[g] || []).forEach(function(code){
    const r = ROW_BY_NAT[code].get(nat); if(!r) return;
    if(gameState[code]) gameState[code][r.i] = bits;
  });
}
function toggleGenDexBit(g, id, bit){
  const cur = genBits(g, id); const next = (cur & bit) ? (cur & ~bit) : (cur | bit);
  writeGenDex(g, id, next);
  syncGameStateNat(g, id);
  return next;
}
function initState(){
  loadGenDex();
  gameState = {};
  GCODES.forEach(function(code){
    const meta = META_BY[code]; const rows = ROWS[code]; const n = rows.length; const arr = new Uint8Array(n);
    for(let i = 0; i < n; i++) arr[i] = genBits(meta.gen, rows[i].nat) & 3;
    gameState[code] = arr;
  });
  hofState = {};
  VER_ORDER.forEach(function(code){ hofState[code] = loadHof(code); });
  msState = new Set(); bkState = new Set(); evState = new Set();
  try{
    for(let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if(!k) continue;
      if(k.indexOf('pk.ms.') === 0) msState.add(k.slice(6));
      else if(k.indexOf('pk.bk.') === 0) bkState.add(k.slice(6));
      else if(k.indexOf('pk.ev.') === 0) evState.add(k.slice(6));
    }
  }catch(e){}
  badgeState = {};
  VER_ORDER.forEach(function(code){ const s = loadBadges(code); if(s) badgeState[code] = s; });
}

let userParty = {};   // 버전코드 → true면 party가 사용자가 직접 정한 '플레이 멤버' (false면 초기 시드 = 오늘 추천 멤버)
function emptyParty(){ const a = []; for(let i = 0; i < 6; i++) a.push({id:null, nick:'', shiny:false}); return a; }
function normParty(arr){
  const out = (Array.isArray(arr) ? arr : []).slice(0, 6).map(function(p){ return {id:(p && p.id) || null, nick:(p && p.nick) || '', shiny:!!(p && p.shiny)}; });
  while(out.length < 6) out.push({id:null, nick:'', shiny:false});
  return out;
}
function samePartyIds(a, b){
  for(let i = 0; i < 6; i++){
    if(((a[i] && a[i].id) || null) !== ((b[i] && b[i].id) || null)) return false;
  }
  return true;
}
const HOF_IS_PLAY = {R:true, S:true, V:true};   /* 레드·은·바이올렛: 명예의 전당 멤버 = 플레이 멤버 */
function loadHof(code){
  const init = HOF_INIT[code] || {tid:'', date:'', clear:false, memo:'', party:[]};
  const initParty = normParty(init.party);
  const st = {tid:String(init.tid || ''), date:String(init.date || ''), clear:!!init.clear, memo:String(init.memo || ''), party:initParty.slice()};
  let claimed = !!HOF_IS_PLAY[code];
  const v = lsGet('pk.hof.' + code);
  if(v){
    try{
      const o = JSON.parse(v);
      if(o && typeof o === 'object'){
        if('tid' in o) st.tid = String(o.tid == null ? '' : o.tid);
        if('date' in o) st.date = String(o.date == null ? '' : o.date);
        if('clear' in o) st.clear = !!o.clear;
        if('memo' in o) st.memo = String(o.memo == null ? '' : o.memo);
        if(Array.isArray(o.party)) st.party = normParty(o.party);
        if(typeof o.puser === 'boolean'){
          claimed = o.puser || (!!HOF_IS_PLAY[code] && samePartyIds(st.party, initParty));
        }else{
          claimed = !!HOF_IS_PLAY[code] || !samePartyIds(st.party, initParty);   /* 예전 저장값 호환: 시드와 다르면 직접 고른 파티 */
        }
      }
    }catch(e){}
  }
  userParty[code] = claimed;
  return st;
}
function saveHof(code){
  const st = hofState[code];
  lsSet('pk.hof.' + code, JSON.stringify({
    tid:st.tid, date:st.date, clear:st.clear, memo:st.memo || '',
    party:st.party.slice(0, 6).map(function(p){ return {id:p.id || null, nick:p.nick || '', shiny:!!p.shiny}; }),
    puser: !!userParty[code]
  }));
}
/* 내 플레이 멤버 — 직접 정하기 전(userParty=false)에는 빈 6칸으로 본다 */
function playParty(code){
  if(!hofState[code]) return emptyParty();
  return userParty[code] ? hofState[code].party : emptyParty();
}
function inPlay(code, id){ return playParty(code).some(function(p){ return p.id === id; }); }
function playFull(code){ return playParty(code).every(function(p){ return p.id; }); }
/* 처음으로 내 파티를 건드릴 때는 초기 시드가 아니라 빈 6칸에서 시작한다 (사용자가 고른 것만 남게) */
function ensurePlay(code){
  const st = hofState[code];
  if(!userParty[code]){ st.party = emptyParty(); userParty[code] = true; }
  return st;
}

/* 진행 상태(파생) — 세대별 전국도감(genDex)이 원본, 버전 시트(gameState)는 같은 세대 기록의 캐시 */
let derived = { anyGame:new Uint8Array(1026), anyShiny:new Uint8Array(1026), dc:0, ds:0, genTot:new Array(10).fill(0), genC:new Array(10).fill(0), gc:{} };

function recompute(){
  const ag = new Uint8Array(1026), as = new Uint8Array(1026);
  const gc = {};
  GCODES.forEach(function(code){
    const rows = ROWS[code]; const st = gameState[code]; const m = META_BY[code];
    let c = 0, s = 0;
    const subs = m.sub.length ? m.sub.map(function(x){ return {k:x.k, n:x.n, c:0}; }) : [];
    for(let i = 0; i < rows.length; i++){
      const b = st[i]; const nat = rows[i].nat;
      if(b & 1){ ag[nat] = 1; c++; if(subs.length && rows[i].subdex){ const sd = String(rows[i].subdex); for(let j = 0; j < subs.length; j++){ if(sd.indexOf(subs[j].k) !== -1) subs[j].c++; } } }
      if(b & 2){ as[nat] = 1; s++; }
    }
    gc[code] = {c:c, s:s, subs:subs};
  });
  const genTot = new Array(10).fill(0), genC = new Array(10).fill(0);
  const caughtAny = new Uint8Array(1026), shinyAny = new Uint8Array(1026);
  for(let id = 1; id <= 1025; id++){
    const d = DEXA[id]; genTot[d.gen]++;
    if(genCaught(d.gen, id)) genC[d.gen]++;
    for(let g = 1; g <= 9; g++){
      const b = genBits(g, id);
      if(b & 1) caughtAny[id] = 1;
      if(b & 2) shinyAny[id] = 1;
    }
  }
  let dc = 0, ds = 0;
  for(let id = 1; id <= 1025; id++){ if(caughtAny[id]) dc++; if(shinyAny[id]) ds++; }
  derived = {anyGame:ag, anyShiny:as, dc:dc, ds:ds, genTot:genTot, genC:genC, gc:gc, caughtAny:caughtAny, shinyAny:shinyAny};
}

function setGameBit(code, i, bit, on){
  const meta = META_BY[code]; const nat = ROWS[code][i].nat; const g = meta.gen;
  const prev = genBits(g, nat);
  const next = on ? (prev | bit) : (prev & ~bit);
  if(next === prev) return false;
  writeGenDex(g, nat, next);
  syncGameStateNat(g, nat);
  return true;
}

/* ───────── v10/v20: 포획 축하 애니메이션 (순수 CSS/Canvas · 외부 라이브러리 없음) ─────────
   · 포획 체크: 클릭 지점에서 콘페티/별빛 파티클 버스트(30~46개) — 사각·점·리본·별이 두 번에 나눠 흩날림 + 몬스터볼 pop/shake + 테두리 글로우 펄스
   · 이로치 체크: 골드 별(✦) 위주로 더 화려하게
   · 세대/버전 도감 100% · 묶음 클리어 마일스톤: 화면 위에서 떨어지는 풀 콘페티 샤워(캔버스 1장 재사용, ~2.0초)
   · prefers-reduced-motion: reduce 면 모두 생략, 동시 파티클 상한(420)으로 연타에도 렉·누수 없음 */
const FX = (function(){
  const MIN_BURST = 30, MAX_BURST = 46, MAX_LIVE = 420, SHOWER_MS = 2000, MAX_SHOWER = 150;
  const GOLD = '#F2D08A', WHITE = '#FFFFFF';
  const SPARK = ['#E05A47', '#6FD378', '#7AB2FF', '#F6C453', '#C792EA'];
  let layer = null, live = 0;
  let canvas = null, cctx = null, raf = 0;
  function reduce(){ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function ensureLayer(){
    if(layer && layer.isConnected) return layer;
    layer = $('#fxLayer');
    if(!layer){ layer = document.createElement('div'); layer.id = 'fxLayer'; layer.setAttribute('aria-hidden', 'true'); document.body.appendChild(layer); }
    return layer;
  }
  function ensureCanvas(){
    if(canvas && canvas.isConnected) return canvas;
    canvas = $('#fxShower');
    if(!canvas){ canvas = document.createElement('canvas'); canvas.id = 'fxShower'; canvas.setAttribute('aria-hidden', 'true'); document.body.appendChild(canvas); }
    cctx = canvas.getContext('2d');
    return canvas;
  }
  function paletteOf(colors, shiny){
    const out = [];
    (colors || []).forEach(function(c){ if(c){ out.push(c, c); } });
    if(shiny) out.push(GOLD, GOLD, '#FFE9B8', WHITE, '#FFD36E', '#F2D08A');
    else out.push(GOLD, WHITE, GOLD);
    SPARK.forEach(function(c){ if(out.indexOf(c) === -1) out.push(c); });
    return out;
  }
  function burst(x, y, opts){
    opts = opts || {};
    if(reduce()) return 0;
    const shiny = !!opts.shiny;
    const want = Math.max(MIN_BURST, Math.min(MAX_BURST, Math.floor(opts.count || (shiny ? 44 : 34))));
    if(live >= MAX_LIVE) return 0;
    const L = ensureLayer();
    const pal = paletteOf(opts.colors, shiny);
    const made = Math.min(want, MAX_LIVE - live);
    for(let i = 0; i < made; i++){
      /* 두 갈래로 살짝 엇갈리게 터뜨려 더 풍성하게 흩날린다 */
      const a = (Math.PI * 2 * i / made) + (Math.random() - 0.5) * 0.85;
      const dist = 46 + Math.random() * (shiny ? 124 : 96);
      const dx = Math.cos(a) * dist * (0.82 + Math.random() * 0.4);
      const dy = Math.sin(a) * dist * (0.82 + Math.random() * 0.4) - 20 - Math.random() * 34;
      const dur = Math.round(820 + Math.random() * 460);
      const delay = Math.random() < 0.42 ? Math.round(40 + Math.random() * 130) : 0;
      const col = pal[Math.floor(Math.random() * pal.length)];
      const el = document.createElement('span');
      const shapeRoll = shiny ? (i % 3 === 0 ? ' star' : (i % 7 === 0 ? ' rib' : (i % 5 === 0 ? ' dot' : ''))) : ['', '', ' dot', ' rib', ' star'][i % 5];
      el.className = 'fx-p' + shapeRoll;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.setProperty('--dx', dx.toFixed(1) + 'px');
      el.style.setProperty('--dy', dy.toFixed(1) + 'px');
      el.style.setProperty('--rot', Math.round((Math.random() < 0.5 ? -1 : 1) * (320 + Math.random() * 760)) + 'deg');
      el.style.setProperty('--sway', Math.round((Math.random() - 0.5) * 44) + 'px');
      el.style.setProperty('--lift', Math.round(8 + Math.random() * 26) + 'px');
      el.style.setProperty('--fall', Math.round(10 + Math.random() * 42) + 'px');
      el.style.setProperty('--col', col);
      el.style.setProperty('--dur', dur + 'ms');
      if(delay) el.style.setProperty('--dly', delay + 'ms');
      if(shapeRoll === ' star'){
        el.textContent = Math.random() < 0.3 ? '✧' : '✦';
        el.style.color = col;
        el.style.fontSize = (9 + Math.random() * 10).toFixed(1) + 'px';
      } else if(shapeRoll === ' rib'){
        el.style.setProperty('--w', (2.5 + Math.random() * 1.5).toFixed(1) + 'px');
        el.style.setProperty('--h', (12 + Math.random() * 9).toFixed(1) + 'px');
      } else {
        el.style.setProperty('--w', (4.5 + Math.random() * 5.5).toFixed(1) + 'px');
        el.style.setProperty('--h', (6 + Math.random() * 8).toFixed(1) + 'px');
      }
      L.appendChild(el);
      live++;
      setTimeout(function(){ if(el.parentNode) el.parentNode.removeChild(el); live = Math.max(0, live - 1); }, dur + delay + 70);
    }
    return made;
  }
  function pulse(el, shiny){
    if(!el || !el.classList || reduce()) return;
    el.classList.remove('fx-catch', 'fx-shiny');
    void el.offsetWidth;
    el.classList.add('fx-catch'); if(shiny) el.classList.add('fx-shiny');
    clearTimeout(el.__fxT);
    el.__fxT = setTimeout(function(){ el.classList.remove('fx-catch', 'fx-shiny'); }, 820);
  }
  /* 포획 체크 하나 — el: 글로우가 걸릴 카드/행/컨테이너, e: 클릭 이벤트(좌표), colors: 타입 색 */
  function catchCheck(el, e, colors, shiny){
    if(reduce()) return;
    pulse(el, shiny);
    let x, y;
    if(e && typeof e.clientX === 'number' && (e.clientX || e.clientY)){ x = e.clientX; y = e.clientY; }
    else {
      const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      x = r ? r.left + r.width / 2 : (window.innerWidth || 390) / 2;
      y = r ? r.top + r.height / 2 : (window.innerHeight || 844) / 2;
    }
    burst(x, y, { colors: colors, shiny: shiny });
  }
  function drawStar(c, r){
    c.beginPath();
    for(let i = 0; i < 8; i++){
      const rr = (i % 2 === 0) ? r : r * 0.38;
      const a = i * Math.PI / 4;
      if(i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath(); c.fill();
  }
  function shower(opts){
    opts = opts || {};
    if(reduce()) return false;
    const c = ensureCanvas(); if(!cctx) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth || 390, H = window.innerHeight || 844;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    c.style.display = 'block';
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pal = paletteOf(opts.colors, true).concat(['#E05A47', '#6FD378', '#7AB2FF', '#F6C453']);
    const N = Math.min(MAX_SHOWER, Math.floor(opts.count || 90));
    const parts = [];
    for(let i = 0; i < N; i++){
      parts.push({
        x: Math.random() * W, y: -24 - Math.random() * H * 0.7,
        w: 4 + Math.random() * 6, h: 7 + Math.random() * 8,
        vx: (Math.random() - .5) * 1.7, vy: 1.6 + Math.random() * 3.2,
        rot: Math.random() * Math.PI * 2, vr: (Math.random() - .5) * .42,
        col: pal[Math.floor(Math.random() * pal.length)],
        star: Math.random() < .34, sway: Math.random() * Math.PI * 2, sw: 0.5 + Math.random() * 1.1
      });
    }
    const dur = opts.duration || SHOWER_MS;
    const t0 = performance.now();
    cancelAnimationFrame(raf);
    function tick(now){
      const t = now - t0;
      cctx.clearRect(0, 0, W, H);
      cctx.globalAlpha = t > dur - 380 ? Math.max(0, (dur - t) / 380) : 1;
      for(let i = 0; i < parts.length; i++){
        const p = parts[i];
        p.x += p.vx + Math.sin(t / 230 + p.sway) * p.sw;
        p.y += p.vy; p.vy += .045; p.rot += p.vr;
        if(p.y > H + 26) continue;
        cctx.save(); cctx.translate(p.x, p.y); cctx.rotate(p.rot); cctx.fillStyle = p.col;
        if(p.star) drawStar(cctx, p.w * 0.95); else cctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        cctx.restore();
      }
      if(t < dur){ raf = requestAnimationFrame(tick); }
      else { cctx.clearRect(0, 0, W, H); cctx.globalAlpha = 1; c.style.display = 'none'; raf = 0; }
    }
    raf = requestAnimationFrame(tick);
    return true;
  }
  function active(){
    return { particles: live, shower: !!(canvas && canvas.style.display === 'block'), reduced: reduce() };
  }
  return { catchCheck: catchCheck, burst: burst, shower: shower, pulse: pulse, active: active };
})();

/* ───────── v10: 세대/버전 도감 100% · 묶음 클리어 마일스톤 ───────── */
function milestoneSnapshot(){
  const m = { gen:{}, sheet:{}, group:{} };
  for(let g = 1; g <= 9; g++) m.gen[g] = derived.genTot[g] > 0 && derived.genC[g] >= derived.genTot[g];
  GCODES.forEach(function(code){ const meta = META_BY[code]; const dg = derived.gc[code]; m.sheet[code] = !!(meta && dg && meta.n && dg.c >= meta.n); });
  VGROUPS.forEach(function(gr){ if(gr.kind !== 'soon') m.group[gr.id] = groupCleared(gr); });
  return m;
}
function celebrateMilestones(before){
  if(!before) return false;
  const after = milestoneSnapshot();
  const hits = [];
  for(let g = 1; g <= 9; g++) if(after.gen[g] && !before.gen[g]) hits.push(g + '세대 전국도감 100% 달성!');
  GCODES.forEach(function(code){ if(after.sheet[code] && !before.sheet[code]) hits.push(versionName(code) + ' 도감 100% 달성!'); });
  VGROUPS.forEach(function(gr){ if(after.group[gr.id] && !before.group[gr.id]) hits.push(gr.label + ' 클리어!'); });
  if(!hits.length) return false;
  FX.shower();
  toast('🎉 ' + hits[0] + (hits.length > 1 ? ' (+' + (hits.length - 1) + '개)' : ''), 3400);
  return true;
}
function dexTypeColors(id, vcode){ const ts = vcode ? verTypes(id, vcode) : (DEXA[id] ? [DEXA[id].t1, DEXA[id].t2].filter(Boolean) : []); return ts.map(function(t){ return TCOL[t] || null; }); }

let slotFxMap = {};
let slotFxTimer = 0;
function markSlotFx(indices, kind){
  slotFxMap = {};
  (indices || []).forEach(function(idx){ if(idx >= 0 && idx < 6) slotFxMap[idx] = kind || 'pick'; });
  clearTimeout(slotFxTimer);
  slotFxTimer = setTimeout(function(){ slotFxMap = {}; }, 750);
}
function addToParty(code, id){
  if(!hofState[code] || !DEXA[id]) return false;
  if(inPlay(code, id)){ toast(DEXA[id].ko + '은(는) 이미 플레이 멤버에 있어요'); return false; }
  if(playFull(code)){ toast('플레이 멤버 6칸이 가득 찼어요'); return false; }
  const st = ensurePlay(code);
  const slot = st.party.findIndex(function(p){ return !p.id; });
  if(slot < 0){ toast('플레이 멤버 6칸이 가득 찼어요'); return false; }
  st.party[slot] = {id:id, nick:'', shiny:false};
  saveHof(code);
  markSlotFx([slot], 'pick');
  toast(DEXA[id].ko + ' → ' + versionName(code) + ' 플레이 멤버 ' + (slot + 1) + '번');
  return true;
}

/* ───────── UI 상태 ───────── */
function defaultUi(){
  return {
    tab:'home', game:'R', hmGame:'HG', rec:'classic', homeRec:'',
    dex:{q:'', gen:'', type:'', uncaught:false, regional:false, view:'grid', sort:'num'},
    ver:{q:'', kind:'', uncaught:false, shiny:false},
    hm:{q:'', moves:[]},
    check:{sub:'bank', mg:'all', evf:'all'}
  };
}
let ui = defaultUi();
function loadUi(){
  const def = defaultUi();
  try{
    const s = JSON.parse(sessionStorage.getItem('pk.ui') || 'null');
    if(s && typeof s === 'object'){
      if(typeof s.tab === 'string') def.tab = s.tab;
      if(VER_BY[s.game]) def.game = s.game;
      if(VER_BY[s.hmGame]) def.hmGame = s.hmGame;
      if(typeof s.rec === 'string') def.rec = s.rec;
      if(typeof s.homeRec === 'string') def.homeRec = s.homeRec;
      def.dex = Object.assign(def.dex, s.dex || {});
      if('shiny' in def.dex) delete def.dex.shiny;   /* v10: 이로치만 필터 제거 */
      if(def.dex.view !== 'list' && def.dex.view !== 'grid') def.dex.view = 'grid';
      if(['num', 'nat', 'name', 'uncaught'].indexOf(def.dex.sort) < 0) def.dex.sort = 'num';
      if(!/^[1-9]$/.test(String(def.dex.gen || ''))) def.dex.gen = '';
      def.ver = Object.assign(def.ver, s.ver || {});
      def.hm = Object.assign(def.hm, s.hm || {});
      def.check = Object.assign(def.check, s.check || {});
      if(!Array.isArray(def.hm.moves)) def.hm.moves = [];
    }
  }catch(e){}
  ui = def;
}
function saveUi(){ try{ sessionStorage.setItem('pk.ui', JSON.stringify(ui)); }catch(e){} }

/* ───────── D-day ───────── */
function dueText(due){
  const diff = new Date(due).getTime() - Date.now();
  if(diff <= 0) return '기한 종료';
  const dt = new Date(due); const md = (dt.getMonth() + 1) + '/' + dt.getDate();
  const hh = String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
  return md + ' ' + hh + ' 마감 · D-' + Math.ceil(diff / 86400000);
}
function calcDdayText(){
  const diff = new Date(CHECKS.deadline).getTime() - Date.now();
  return diff <= 0 ? '종료' : 'D-' + Math.floor(diff / 86400000);
}
function tickDday(){
  const dl = new Date(CHECKS.deadline).getTime(); const now = Date.now(); let diff = dl - now;
  let dTxt, cTxt;
  if(diff <= 0){ dTxt = '종료'; cTxt = '뱅크·무버 서비스 종료'; }
  else{
    const d = Math.floor(diff / 86400000); const h = Math.floor(diff % 86400000 / 3600000); const mi = Math.floor(diff % 3600000 / 60000); const s = Math.floor(diff % 60000 / 1000);
    dTxt = 'D-' + d; cTxt = [h, mi, s].map(function(x){ return String(x).padStart(2, '0'); }).join(':');
  }
  $$('.js-dday').forEach(function(el){ el.textContent = dTxt; });
  $$('.js-ddayclock').forEach(function(el){ el.textContent = cTxt; });
  $$('.js-due').forEach(function(el){ el.textContent = dueText(el.dataset.due); });
}

/* ───────── 헤더 ───────── */
function updateHeader(){
  const ng = nineGenProgress();
  const p = ng.pct / 100; const C = 84.82;
  const arc = $('#lensArc'); if(arc){ arc.setAttribute('stroke-dasharray', (p * C).toFixed(1) + ' ' + C.toFixed(1)); arc.setAttribute('stroke', pctColor(ng.pct)); }
  const dot = $('#lensDot'); if(dot){ dot.setAttribute('fill', ng.pct >= 100 ? '#6FD378' : '#D9B27C'); }
  const cleared = clearedCount();
  const sub = $('#hdrSub'); if(sub) sub.textContent = '9세대 ' + fmtPct(ng.pct) + ' · ' + ng.clearedGens + '/9세대 클리어';
}

/* ───────── 홈 · 플레이 멤버 / 오늘 추천 멤버 ───────── */
/* 초기 시드(data/hof.js)에 미리 들어 있던 멤버 — 사용자가 직접 고른 파티가 아니라 '오늘 추천 멤버'로 보여 준다 */
function seedParty(code){
  const init = HOF_INIT[code];
  if(!init || !Array.isArray(init.party)) return [];
  return init.party.filter(function(p){ return p && p.id && DEXA[p.id]; });
}
function seedRec(code){
  const ps = seedParty(code);
  if(!ps.length) return null;
  return {
    title: versionName(code) + ' 기존 멤버',
    sub: '처음에 잡혀 있던 멤버 — 그대로 내 플레이 멤버로 담을 수 있어요',
    m: ps.map(function(p){ return [p.id, (p.shiny ? '이로치 ✦ · ' : '') + '기존에 잡혀 있던 멤버']; })
  };
}
function recGet(code, rk){
  if(rk === 'seed') return seedRec(code);
  return (PARTIES[code] && PARTIES[code][rk]) ? PARTIES[code][rk] : null;
}
function recTabList(code){
  const out = [];
  if(seedRec(code)) out.push(['seed', '기존 멤버']);
  REC_TABS.forEach(function(k){ if(PARTIES[code] && PARTIES[code][k[0]]) out.push(k); });
  return out;
}
/* ───────── v18: 리포트 현황 — 체육관 배지 ───────── */
function badgeSetOf(code){
  const sid = BADGES.ver ? BADGES.ver[code] : null;
  return (sid && BADGES.sets && BADGES.sets[sid]) ? BADGES.sets[sid] : null;
}
function loadBadges(code){
  const set = badgeSetOf(code); if(!set) return null;
  const out = new Set();
  const raw = lsGet('pk.badges.' + code);
  if(raw){
    try{
      const arr = JSON.parse(raw);
      if(Array.isArray(arr)){
        arr.forEach(function(id){ if(set.items.some(function(b){ return b.id === id; })) out.add(id); });
      }
    }catch(e){}
  }
  return out;
}
function badgeGot(code){ return badgeState[code] || new Set(); }
function badgeCount(code){
  const set = badgeSetOf(code); if(!set) return 0;
  const got = badgeGot(code); let n = 0;
  set.items.forEach(function(b){ if(got.has(b.id)) n++; });
  return n;
}
function badgeLabel(set){ return set.kind === 'stamp' ? '스탬프' : (set.kind === 'noble' ? '왕·여왕' : '배지'); }
function reportHeadText(code){
  const myP = playParty(code);
  const n = myP.filter(function(p){ return p && p.id; }).length;
  const set = badgeSetOf(code);
  return '멤버 ' + n + '/6 · ' + (set ? badgeLabel(set) + ' ' + badgeCount(code) + '/' + set.items.length : '배지 준비 중');
}
function saveBadges(code){
  const set = badgeSetOf(code); if(!set) return;
  const got = badgeGot(code);
  const arr = set.items.filter(function(b){ return got.has(b.id); }).map(function(b){ return b.id; });
  if(arr.length) lsSet('pk.badges.' + code, JSON.stringify(arr));
  else lsDel('pk.badges.' + code);
}
function updateBadgeCounts(code){
  const set = badgeSetOf(code); if(!set) return;
  const c = badgeCount(code);
  $$('[data-badge-count="' + code + '"]').forEach(function(el){ el.textContent = c + '/' + set.items.length; });
  $$('[data-badge-head="' + code + '"]').forEach(function(el){ el.textContent = reportHeadText(code); });
}
function badgeTrayHTML(code){
  const set = badgeSetOf(code);
  if(!set) return '<div class="bdg-head"><b>배지</b><span class="bdg-count">준비 중</span></div><div class="bdg-none">이 작품은 아직 배지 정보가 없어요 — 미르·랭크 같은 새 기록 방식이 확인되면 추가할게요.</div>';
  const got = badgeGot(code);
  const cards = set.items.map(function(b){
    const on = got.has(b.id);
    const tip = b.ko + ' · ' + b.leader + ' (' + b.type + ') · ' + b.gym;
    return '<button type="button" class="bdg' + (on ? ' on' : '') + '" data-act="badge-toggle" data-g="' + code + '" data-id="' + esc(b.id) + '" aria-pressed="' + on + '" aria-label="' + esc(b.ko + ' ' + (on ? '획득' : '미획득')) + '" title="' + esc(tip) + '">' +
      '<span class="bdg-ic"><img src="' + esc(b.img) + '" alt="" width="44" height="44" loading="lazy" decoding="async" draggable="false"></span>' +
      '<span class="bdg-nm">' + esc(b.ko) + '</span>' +
      '<span class="bdg-sub">' + esc(b.leader) + '</span>' +
    '</button>';
  }).join('');
  const note = set.kind === 'noble'
    ? '<span class="bdg-note">※ 체육관 배지가 없는 작품 — 왕과 여왕 5명 진정 · 대체 아이콘</span>'
    : (set.kind === 'stamp' ? '<span class="bdg-note">※ 그랜드트라이얼 완료 스탬프 · 대체 아이콘</span>' : '');
  return '<div class="bdg-head"><b>' + esc(set.title) + '</b><span class="bdg-count" data-badge-count="' + code + '">' + badgeCount(code) + '/' + set.items.length + '</span></div>' +
    '<div class="bdg-grid">' + cards + '</div>' + note;
}
function homePartyHTML(code){
  const myP = playParty(code);
  const byGen = {};
  VER_ORDER.forEach(function(c){
    const v = VER_BY[c]; if(!v || v.soon) return;
    const gg = v.group || {}; const gn = gg.gen || 0;
    (byGen[gn] = byGen[gn] || []).push(v);
  });
  const optgroups = Object.keys(byGen).map(Number).sort(function(a, b){ return a - b; }).map(function(gn){
    const opts = byGen[gn].map(function(v){
      const done = hofState[v.code] && hofState[v.code].clear;
      const region = (v.group && v.group.region) ? v.group.region : '';
      const label = v.name + (region ? ' · ' + region : '') + (done ? ' ✓ 클리어' : '');
      return '<option value="' + v.code + '"' + (v.code === code ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
    return '<optgroup label="' + gn + '세대">' + opts + '</optgroup>';
  }).join('');
  const SWAP_SVG = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h14"/><path d="m14 4 4 4-4 4"/><path d="M20 16H6"/><path d="m10 12-4 4 4 4"/></svg>';
  const slots = [];
  for(let i = 0; i < 6; i++){
    const p = myP[i];
    if(p && p.id && DEXA[p.id]){
      const nm = p.nick || DEXA[p.id].ko;
      const tys = verTypes(p.id, code).map(tpill).join('');
      slots.push('<div class="hp-cell">' +
        '<button type="button" class="hp-slot filled" data-act="home-mon-info" data-g="' + code + '" data-i="' + i + '" aria-label="' + esc(nm) + ' 상세 설명 보기">' +
          verSpr(p.id, code, !!p.shiny, 46) +
          '<span class="hp-nm">' + esc(nm) + '</span>' +
          '<span class="hp-ty">' + tys + '</span>' +
        '</button>' +
        '<button type="button" class="hp-swap" data-act="home-slot" data-g="' + code + '" data-i="' + i + '" aria-label="' + esc(nm) + ' 교체">' + SWAP_SVG + '<span>교체</span></button>' +
      '</div>');
    } else {
      slots.push('<div class="hp-cell"><button type="button" class="hp-slot empty" data-act="home-slot" data-g="' + code + '" data-i="' + i + '" aria-label="' + (i + 1) + '번 플레이 멤버 고르기"><span class="hp-plus">+</span></button></div>');
    }
  }
  const n = myP.filter(function(p){ return p && p.id; }).length;
  return '<div class="card home-party">' +
    '<div class="hp-head"><span class="hp-title">나의 포켓몬</span><span class="hp-ver" data-badge-head="' + code + '">' + esc(reportHeadText(code)) + '</span></div>' +
    '<div class="gsel-wrap home-vsel"><select class="sel gsel" data-sel="home-ver" aria-label="나의 포켓몬 버전 선택">' + optgroups + '</select></div>' +
    '<div class="hp-grid">' + slots.join('') + '</div>' +
    '<div class="hp-foot"><span class="hp-hint">' + (n ? '포켓몬 탭 = 상세 설명 · 교체 = 변경' : '아직 정한 멤버가 없어요 — 빈 칸을 누르거나 아래 추천 멤버에서 담으세요') + '</span>' +
      '<button type="button" class="hp-edit" data-act="goto-hof-game" data-g="' + code + '">전당에서 편집 →</button></div>' +
    '<div class="hp-badges">' + badgeTrayHTML(code) + '</div>' +
  '</div>';
}
function homeRecHTML(code){
  const tabsAvail = recTabList(code);
  let rk = ui.homeRec;
  if(!tabsAvail.some(function(t){ return t[0] === rk; })) rk = tabsAvail.length ? tabsAvail[0][0] : 'classic';
  const head = '<div class="hp-head"><span class="hp-title">오늘 추천 멤버</span><span class="hp-ver">' + esc(versionName(code)) + ' · 내 플레이 멤버에 담기</span></div>';
  if(!tabsAvail.length) return '<div class="card home-rec">' + head + '<div class="small muted">이 버전은 아직 추천 데이터가 없어요.</div></div>';
  return '<div class="card home-rec">' + head +
    recSectionHTML(code, rk, {act:'home-rec-tab', head:'추천 구성', note:true, home:true}) +
  '</div>';
}
function wikiInfoHTML(code){
  const wm = WIKI.versions ? WIKI.versions[code] : null;
  if(!wm) return '';
  const row = function(k, v){ return v ? '<div class="wiki-row"><span class="wk">' + k + '</span><span class="wv">' + esc(v) + '</span></div>' : ''; };
  const rel = '일본 ' + (wm.jp || '—') + ' · 한국 ' + (wm.kr || '—');
  return '<details class="wiki-fold"><summary class="wiki-sum"><b>작품 정보</b><span class="small muted">' + esc(wm.platform) + ' · ' + esc(wm.region) + ' · ' + esc(wm.jp) + '</span><span class="wiki-arrow" aria-hidden="true">▸</span></summary>' +
    '<div class="wiki-body">' +
      row('발매일', rel) + row('기종', wm.platform) + row('무대', wm.region) +
      row('버전 특징', wm.diff) + row('추천 스타팅', wm.starter) + row('팁', wm.tip) +
      '<div class="wiki-src">출처: ' + esc(WIKI.source || '한국어 포켓몬 위키') + '</div>' +
    '</div></details>';
}
/* ───────── 타입 상성 (18타입 · 6세대 이후 기준) · 플레이 멤버 분석 ───────── */
const TYPE_LIST = ['노말','불꽃','물','전기','풀','얼음','격투','독','땅','비행','에스퍼','벌레','바위','고스트','드래곤','악','강철','페어리'];
const TYPE_CHART = {
  '노말': {'바위':0.5,'고스트':0,'강철':0.5},
  '불꽃': {'불꽃':0.5,'물':0.5,'풀':2,'얼음':2,'벌레':2,'바위':0.5,'드래곤':0.5,'강철':2},
  '물': {'불꽃':2,'물':0.5,'풀':0.5,'땅':2,'바위':2,'드래곤':0.5},
  '전기': {'물':2,'전기':0.5,'풀':0.5,'땅':0,'비행':2,'드래곤':0.5},
  '풀': {'불꽃':0.5,'물':2,'풀':0.5,'독':0.5,'땅':2,'비행':0.5,'벌레':0.5,'바위':2,'드래곤':0.5,'강철':0.5},
  '얼음': {'불꽃':0.5,'물':0.5,'풀':2,'얼음':0.5,'땅':2,'비행':2,'드래곤':2,'강철':0.5},
  '격투': {'노말':2,'얼음':2,'독':0.5,'비행':0.5,'에스퍼':0.5,'벌레':0.5,'바위':2,'고스트':0,'악':2,'강철':2,'페어리':0.5},
  '독': {'풀':2,'독':0.5,'땅':0.5,'바위':0.5,'고스트':0.5,'강철':0,'페어리':2},
  '땅': {'불꽃':2,'전기':2,'풀':0.5,'독':2,'비행':0,'벌레':0.5,'바위':2,'강철':2},
  '비행': {'전기':0.5,'풀':2,'격투':2,'벌레':2,'바위':0.5,'강철':0.5},
  '에스퍼': {'격투':2,'독':2,'에스퍼':0.5,'악':0,'강철':0.5},
  '벌레': {'불꽃':0.5,'풀':2,'격투':0.5,'독':0.5,'비행':0.5,'에스퍼':2,'고스트':0.5,'악':2,'강철':0.5,'페어리':0.5},
  '바위': {'불꽃':2,'얼음':2,'격투':0.5,'땅':0.5,'비행':2,'벌레':2,'강철':0.5},
  '고스트': {'노말':0,'에스퍼':2,'고스트':2,'악':0.5},
  '드래곤': {'드래곤':2,'강철':0.5,'페어리':0},
  '악': {'격투':0.5,'독':0.5,'비행':0.5,'에스퍼':2,'고스트':2,'악':0.5,'페어리':0.5},
  '강철': {'불꽃':0.5,'물':0.5,'전기':0.5,'얼음':2,'바위':2,'강철':0.5,'페어리':2},
  '페어리': {'불꽃':0.5,'격투':2,'독':0.5,'드래곤':2,'악':2,'강철':0.5}
};
function typeEffect(atk, defTypes){
  let m = 1;
  for(let i = 0; i < defTypes.length; i++){
    const t = defTypes[i]; if(!t) continue;
    const row = TYPE_CHART[atk]; const v = row && row[t];
    if(v != null) m *= v;
  }
  return m;
}
function defProfile(types){
  const weak = [], resist = [], immune = [];
  TYPE_LIST.forEach(function(atk){
    const m = typeEffect(atk, types);
    if(m === 0) immune.push({t:atk, m:m});
    else if(m < 1) resist.push({t:atk, m:m});
    else if(m > 1) weak.push({t:atk, m:m});
  });
  weak.sort(function(a, b){ return b.m - a.m; });
  resist.sort(function(a, b){ return a.m - b.m; });
  return {weak:weak, resist:resist, immune:immune};
}
function fmtMult(m){ return (m === 0.25 ? '0.25' : String(m)) + '×'; }
function teamAnalysisHTML(code){
  const party = playParty(code).filter(function(p){ return p && p.id && DEXA[p.id]; });
  const vshort = VER_BY[code] ? VER_BY[code].short : '';
  const head = '<div class="sec-h" style="margin:0 0 10px"><h2>플레이 멤버 타입 분석</h2><span class="sub">' + esc(vshort) + (party.length ? ' · ' + party.length + '마리' : '') + '</span></div>';
  if(!party.length){
    return '<div class="card team-an" id="teamAn">' + head +
      '<div class="small muted" style="line-height:1.6">플레이 멤버를 정하면 약점(2×·4×) · 내성(0.5×·0.25×) · 무효(0×)를 한눈에 정리해 드려요. 위 빈 칸을 누르거나 아래 추천에서 담아 보세요.</div></div>';
  }
  const members = party.map(function(p){
    const d = DEXA[p.id]; const types = verTypes(p.id, code);
    return {id:p.id, ko:d.ko, nick:p.nick || '', shiny:!!p.shiny, types:types, prof:defProfile(types)};
  });
  const n = members.length;
  const stat = TYPE_LIST.map(function(atk){
    let weak = 0, quad = 0, resist = 0, quarter = 0, immune = 0;
    members.forEach(function(mb){
      const m = typeEffect(atk, mb.types);
      if(m === 0) immune++;
      else if(m >= 4){ weak++; quad++; }
      else if(m > 1) weak++;
      else if(m <= 0.25){ resist++; quarter++; }
      else if(m < 1) resist++;
    });
    return {t:atk, weak:weak, quad:quad, resist:resist, quarter:quarter, immune:immune};
  });
  const weakTypes = stat.filter(function(s){ return s.weak > 0; }).sort(function(a, b){ return (b.weak - a.weak) || (b.quad - a.quad); });
  const resTypes  = stat.filter(function(s){ return s.resist > 0; }).sort(function(a, b){ return (b.resist - a.resist) || (b.quarter - a.quarter); });
  const immTypes  = stat.filter(function(s){ return s.immune > 0; }).sort(function(a, b){ return b.immune - a.immune; });
  const hotAt = Math.max(2, Math.ceil(n / 2));
  const chip = function(s, kind){
    const cnt = kind === 'weak' ? s.weak : (kind === 'resist' ? s.resist : s.immune);
    const lab = kind === 'weak' ? '약점' : (kind === 'resist' ? '내성' : '무효');
    const hot = kind === 'weak' && s.weak >= hotAt;
    let extra = '';
    if(kind === 'weak' && s.quad) extra = '<i class="tm-quad" title="4배 약점 멤버 있음">4×</i>';
    else if(kind === 'resist' && s.quarter) extra = '<i class="tm-quad res" title="0.25배 내성 멤버 있음">¼×</i>';
    return '<span class="tm-chip ' + kind + (hot ? ' hot' : '') + '" aria-label="' + esc(s.t) + ' ' + lab + ' ' + cnt + '마리">' + tpill(s.t) + '<b class="tm-cnt">' + cnt + '</b>' + extra + '</span>';
  };
  const row = function(kind, label, sub, list){
    return '<div class="tm-row"><div class="tm-lab"><b>' + label + '</b><span>' + sub + '</span></div><div class="tm-chips">' +
      (list.length ? list.map(function(s){ return chip(s, kind); }).join('') : '<span class="tm-none">없음</span>') + '</div></div>';
  };
  const mrows = members.map(function(mb){
    const p = mb.prof;
    const wr = p.weak.map(function(x){ return '<span class="tm-m' + (x.m >= 4 ? ' quad' : '') + '">' + tpill(x.t) + '<b>' + fmtMult(x.m) + '</b></span>'; }).join('');
    const rr = p.resist.map(function(x){ return '<span class="tm-m res">' + tpill(x.t) + '<b>' + fmtMult(x.m) + '</b></span>'; }).join('');
    const ir = p.immune.map(function(x){ return '<span class="tm-m imm">' + tpill(x.t) + '<b>0×</b></span>'; }).join('');
    return '<div class="tm-mem">' +
      '<div class="tm-mem-h">' + spr(mb.id, mb.shiny, 36) + '<b>' + esc(mb.nick || mb.ko) + '</b>' + (mb.nick ? '<span class="muted small">' + esc(mb.ko) + '</span>' : '') + '<span class="typelist">' + mb.types.map(tpill).join('') + '</span></div>' +
      '<div class="tm-line"><span class="tl-k">약점</span><span class="tl-v">' + (wr || '<i class="tm-none">없음</i>') + '</span></div>' +
      (rr ? '<div class="tm-line"><span class="tl-k">내성</span><span class="tl-v">' + rr + '</span></div>' : '') +
      (ir ? '<div class="tm-line"><span class="tl-k">무효</span><span class="tl-v">' + ir + '</span></div>' : '') +
    '</div>';
  }).join('');
  return '<div class="card team-an" id="teamAn">' + head +
    '<div class="tm-rows">' +
      row('weak', '약점', '2×·4×', weakTypes) +
      row('resist', '내성', '0.5×·0.25×', resTypes) +
      row('immune', '무효', '0×', immTypes) +
    '</div>' +
    '<details class="tm-mems"><summary class="tm-mems-sum"><span>멤버별 약점 · 내성</span><span class="small muted">' + n + '마리</span><span class="tm-arw" aria-hidden="true">▸</span></summary>' +
      '<div class="tm-mem-list">' + mrows + '</div></details>' +
    '<div class="tiny muted tm-note">칩의 숫자는 그 타입에 약한(내성인) 멤버 수예요. 같은 타입에 약한 멤버가 겹치면 그 타입을 보완하는 멤버를 고려해 보세요.</div>' +
  '</div>';
}

function homeHTML(){
  const dc = derived.dc, ds = derived.ds;
  const ng = nineGenProgress();
  const curCode = VER_BY[ui.game] ? ui.game : 'R';
  const partyCard = homePartyHTML(curCode);
  const teamCard = teamAnalysisHTML(curCode);
  const recCard = homeRecHTML(curCode);
  const genbars = [];
  for(let g = 1; g <= 9; g++){
    const tot = derived.genTot[g], c = derived.genC[g];
    const gp = pctVal(c, tot);
    const col = pctColor(gp);
    const contrib = (gp / 9).toFixed(1);
    const hasClr = VGROUPS.some(function(gr){ return gr.gen===g && gr.kind!=='soon' && groupCleared(gr); });
    genbars.push('<button type="button" class="genbar" data-act="goto-dex-gen" data-v="' + g + '" aria-label="' + g + '세대 전국도감 열기">' +
      '<span class="gname">' + g + '세대' + (hasClr ? '<i class="gclr-dot" title="클리어 완료"></i>' : '') + '</span>' +
      '<span class="bar"><i style="width:' + gp.toFixed(1) + '%;background:' + col + '"></i></span>' +
      '<span class="gnum"><b class="gcnt">' + c + '/' + tot + '</b>' + pctPill(c, tot) + '<span class="gcontrib">+' + contrib + '%</span></span>' +
    '</button>');
  }
  const cleared = clearedCount();
  const doneGroups = REAL_GROUPS.filter(groupCleared).length;
  const gcards = VGROUPS.map(function(g){
    const soon = g.kind === 'soon';
    const done = !soon && groupCleared(g);
    const clr = groupClearCount(g);
    const sh = g.dexCode && derived.gc[g.dexCode] ? derived.gc[g.dexCode] : null;
    const sm = g.dexCode ? META_BY[g.dexCode] : null;
    const p = sh && sm && sm.n ? (sh.c / sm.n * 100) : 0;
    const vstrip = g.versions.map(function(v){
      const st = hofState[v.code]; const on = !!(st && st.clear); const cur = v.code === ui.game;
      const langBadge = v.lang ? '<span class="vlang ' + v.lang.toLowerCase() + '">' + v.lang + '</span>' : '';
      return '<button type="button" class="vlogo-btn' + (on ? ' on' : '') + (cur ? ' cur' : '') + '" data-act="goto-game" data-g="' + v.code + '" aria-label="' + esc(v.name) + (on ? ' 클리어' : ' 미클리어') + '">' +
        '<span class="vlogo-box">' + (v.logo ? '<img src="' + esc(v.logo) + '" alt="" loading="lazy" decoding="async">' : '<span class="vlogo-fallback">' + esc(v.short) + '</span>') + langBadge + '</span>' +
        '<span class="vlogo-nm">' + esc(v.short) + (v.soon ? ' <span class="soon-dot">예정</span>' : '') + '</span>' +
        (on ? '<span class="vlogo-ck">✓</span>' : '') +
      '</button>';
    }).join('');
    return '<div class="gcard' + (done ? ' done' : '') + (soon ? ' soon' : '') + '">' +
      '<button type="button" class="gcard-head" data-act="goto-group" data-g="' + g.id + '">' +
        '<span class="ghead-l"><span class="ggen">' + g.gen + '세대</span><b>' + esc(g.region) + '</b>' +
          (KIND_TAG[g.kind] ? '<span class="gkind">' + KIND_TAG[g.kind] + '</span>' : '') +
          '<span class="gsub">' + esc(g.sub) + '</span></span>' +
        (soon ? '<span class="gstat soon">미출시</span>' : (done ? '<span class="gstat ok">✓ 완료</span>' : (clr ? '<span class="gstat">' + clr + ' 클리어</span>' : '<span class="gstat">미완료</span>'))) +
      '</button>' +
      '<div class="vlogo-grid' + (g.versions.length === 1 ? ' single' : '') + '">' + vstrip + '</div>' +
      (sh ? '<div class="gprog"><span class="bar"><i style="width:' + p.toFixed(1) + '%;background:' + pctColor(p) + '"></i></span><span class="gprog-num"><b class="gcnt">' + esc(sm.dexName) + ' ' + sh.c + '/' + sm.n + '</b> ' + pctPill(sh.c, sm.n) + '</span></div>' : '') +
    '</div>';
  }).join('');

  const initDday = calcDdayText();
  const heroCol = pctColor(ng.pct);
  return '' +
  '<div class="sec"><div class="card hero">' +
    '<div class="sec-h" style="margin:0 0 8px"><h2>9세대 클리어 진행</h2><span class="sub">세대당 11.1% · 합계 100%</span></div>' +
    '<div class="row hero-top" style="align-items:baseline">' +
      '<span class="big hero-pct" style="color:' + heroCol + '">' + fmtPct(ng.pct) + '</span>' +
      '<span class="muted hero-sub">/ 100%</span>' +
      '<span class="right hero-dexnum"><b>' + dc + '</b><span class="muted"> / 1,025마리</span></span>' +
    '</div>' +
    '<div class="bar lg" style="margin-top:10px"><i style="width:' + ng.pct.toFixed(2) + '%;background:linear-gradient(90deg,#E05A47,' + heroCol + ')"></i></div>' +
    '<div class="hero-stats">' +
      '<div><b>' + ng.clearedGens + '/9</b><span>세대 클리어</span></div>' +
      '<div><b>' + doneGroups + '/' + REAL_GROUPS.length + '</b><span>묶음 완료</span></div>' +
      '<div><b>' + dc + '</b><span>포획 수</span></div>' +
      '<div><b style="color:var(--gold)">' + ds + '</b><span>✦ 이로치</span></div>' +
    '</div>' +
    '<div class="genbars">' + genbars.join('') + '</div>' +
    '<div class="small muted" style="margin-top:8px">총 9세대가 각각 1/9(11.1%) 비중으로 합산돼 100%가 돼요. 세대별 전국도감이 따로 기록되고, 같은 세대의 버전들은 그 세대 도감을 함께 씁니다.</div>' +
  '</div></div>' +

  '<div class="sec">' + partyCard + teamCard + recCard + '</div>' + '<div class="sec"><button type="button" class="card ddaycard" style="width:100%;text-align:left" data-act="goto-check" data-sub="bank">' +
    '<div><div class="dday pix js-dday">' + esc(initDday) + '</div><small class="js-ddayclock pix muted">00:00:00</small></div>' +
    '<div class="dmeta"><b>포켓몬 뱅크 · 포켓무버 종료</b><span>2027-02-26 12:00 KST · 우선순위 체크리스트 보기 →</span></div>' +
  '</button></div>' +

  '<div class="sec"><div class="sec-h"><h2>지금 1순위</h2><span class="sub">2~3시간 컷</span></div>' +
  '<button type="button" class="card priority-card" style="width:100%;text-align:left;display:block" data-act="goto-check" data-sub="bank">' +
    '<div class="prio-row"><span class="prio-no">1</span><span>썬·문 특별체험판 → <b>지우개굴닌자</b> <span class="muted">(40~60분)</span></span></div>' +
    '<div class="prio-row"><span class="prio-no">2</span><span>Z-A 코드 <b>CELEBRATE30TH</b> · <b>ENJ0YH0L1DAYS</b></span></div>' +
    '<div class="prio-row"><span class="prio-no">3</span><span><b>얼루기</b> 1~2마리 → 뱅크 → HOME <span class="muted">(5분)</span></span></div>' +
  '</button></div>' +

  '<div class="sec"><div class="sec-h"><h2>세대별 도감 현황</h2><span class="sub">묶음 ' + doneGroups + '/' + REAL_GROUPS.length + ' · 클리어 ' + cleared + '/' + REAL_VERS + '</span></div>' +
  '<div class="gcards">' + gcards + '</div></div>';
}

/* ───────── 전국도감 ───────── */
const MAG_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m19.5 19.5-3.5-3.5"/></svg>';
const VIEW_GRID_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/></svg>';
const VIEW_LIST_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6.5h11"/><path d="M9 12h11"/><path d="M9 17.5h11"/><circle cx="4.7" cy="6.5" r="1.15" fill="currentColor" stroke="none"/><circle cx="4.7" cy="12" r="1.15" fill="currentColor" stroke="none"/><circle cx="4.7" cy="17.5" r="1.15" fill="currentColor" stroke="none"/></svg>';
const DEX_SORTS = [['num', '도감순'], ['nat', '전국번호순'], ['name', '이름순'], ['uncaught', '미포획 우선']];

function ensureDexGen(){
  let g = parseInt(ui.dex.gen, 10);
  if(!(g >= 1 && g <= 9)){ g = genOfVersion(ui.game) || 1; ui.dex.gen = String(g); saveUi(); }
  return g;
}
function curDexGen(){ return ensureDexGen(); }

function dexHTML(){
  const u = ui.dex; const cg = curDexGen(); const info = GEN_INFO[cg];
  const gens = [];
  for(let g = 1; g <= 9; g++) gens.push('<button type="button" class="chip small ' + (cg === g ? 'on' : '') + '" data-act="dex-gen" data-v="' + g + '" aria-pressed="' + (cg === g) + '">' + g + '세대</button>');
  const types = ['', '노말', '불꽃', '물', '전기', '풀', '얼음', '격투', '독', '땅', '비행', '에스퍼', '벌레', '바위', '고스트', '드래곤', '악', '강철', '페어리'].map(function(t){ return '<option value="' + t + '"' + (u.type === t ? ' selected' : '') + '>' + (t || '타입 전체') + '</option>'; }).join('');
  const sorts = DEX_SORTS.map(function(k){ return '<option value="' + k[0] + '"' + (u.sort === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('');
  const isList = u.view === 'list';
  const hasFilter = !!(String(u.q || '').trim() || u.type || u.uncaught || u.regional || (u.sort && u.sort !== 'num'));
  return '' +
  '<div class="dex-tools" id="dexTools">' +
    '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
    '<input id="dexQ" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="이름·초성·번호 검색 (피카츄 / ㅍㅋㅊ / 25)" value="' + esc(u.q) + '"></div>' +
    '<div class="chips scroll">' + gens.join('') + '</div>' +
    '<div class="filter-row">' +
      '<select class="sel" data-sel="dex-type" aria-label="타입">' + types + '</select>' +
      '<select class="sel" data-sel="dex-sort" aria-label="정렬">' + sorts + '</select>' +
      '<button type="button" class="tgl-chip ' + (u.uncaught ? 'on' : '') + '" data-act="dex-uncaught" aria-pressed="' + (!!u.uncaught) + '">미포획만</button>' +
      '<button type="button" class="tgl-chip reg ' + (u.regional ? 'on' : '') + '" data-act="dex-regional" aria-pressed="' + (!!u.regional) + '">리전폼</button>' +
      (hasFilter ? '<button type="button" class="tgl-chip reset" data-act="dex-reset" aria-label="도감 필터 초기화">초기화</button>' : '') +
    '</div>' +
  '</div>' +
  '<div class="gen-dex-title"><b>' + cg + '세대 전국도감</b><span>#1–#' + info.max + ' · ' + esc(info.label) + '</span></div>' +
  '<div class="dex-sumrow" id="dexSumRow">' +
    '<div class="count-line" id="dexCount"></div>' +
    '<div class="viewseg" role="group" aria-label="보기 방식">' +
      '<button type="button" class="vs-btn' + (!isList ? ' on' : '') + '" data-act="dex-view" data-v="grid" aria-pressed="' + (!isList) + '" aria-label="그리드 보기" title="그리드 보기">' + VIEW_GRID_SVG + '</button>' +
      '<button type="button" class="vs-btn' + (isList ? ' on' : '') + '" data-act="dex-view" data-v="list" aria-pressed="' + isList + '" aria-label="리스트 보기" title="리스트 보기">' + VIEW_LIST_SVG + '</button>' +
    '</div>' +
  '</div>' +
  '<div class="tap-hint">카드 탭 = ' + cg + '세대 도감 포획 토글 · 돋보기 = 상세 정보' + (isList ? ' · 상세에서 좌우 스와이프/방향키로 이동' : '') + '</div>' +
  '<div class="dex-sections" id="dexList"></div>';
}
function filterGenDex(){
  const g = curDexGen(); const info = GEN_INFO[g]; const u = ui.dex; const vcode = info.vcode;
  const q = String(u.q || '').trim().toLowerCase(); const qn = q.replace(/^#/, ''); const num = /^\d+$/.test(qn) ? parseInt(qn, 10) : null;
  function pass(d){
    if(u.type && verTypes(d.id, vcode).indexOf(u.type) < 0) return false;
    if(u.uncaught && genCaught(g, d.id)) return false;
    if(u.regional && !REG_BY_ID[d.id]) return false;
    if(q){
      if(num !== null){ if(d.id !== num) return false; }
      else if(!matchPokeQuery(d, q)) return false;
    }
    return true;
  }
  const main = info.nats.map(function(n){ return {d:DEXA[n], local: info.localByNat[n]}; }).filter(function(it){ return pass(it.d); });
  const extra = info.extras.map(function(n){ return {d:DEXA[n], local:null}; }).filter(function(it){ return pass(it.d); });
  if(u.sort === 'nat'){
    const cmp = function(a, b){ return a.d.id - b.d.id; };
    main.sort(cmp); extra.sort(cmp);
  } else if(u.sort === 'name'){
    const cmp = function(a, b){ return a.d.ko.localeCompare(b.d.ko, 'ko') || (a.d.id - b.d.id); };
    main.sort(cmp); extra.sort(cmp);
  } else if(u.sort === 'uncaught'){
    const cmp = function(a, b){ return ((genCaught(g, a.d.id) ? 1 : 0) - (genCaught(g, b.d.id) ? 1 : 0)) || (a.d.id - b.d.id); };
    main.sort(cmp); extra.sort(cmp);
  }
  return {gen:g, info:info, main:main, extra:extra, vcode:vcode};
}
function dexCardHTML(d, g, local){
  const gg = g || curDexGen(); const info = GEN_INFO[gg];
  const c = genCaught(gg, d.id), s = genShiny(gg, d.id);
  const showShiny = s;   /* 이로치로 등록한 종은 이로치 스프라이트로 */
  const vcode = info ? info.vcode : '';
  const rfs = REG_BY_ID[d.id];
  const regDot = rfs ? '<span class="reg-dot" title="리전폼 ' + rfs.length + '종">리전</span>' : '';
  const types = vcode ? verTypes(d.id, vcode) : [d.t1, d.t2].filter(Boolean);
  const sprHtml = vcode ? verSpr(d.id, vcode, showShiny, 64) : spr(d.id, showShiny, 64);
  return '<div class="dexcard' + (c ? ' caught' : ' uncaught') + (s ? ' shinyc' : '') + '" data-id="' + d.id + '" data-gen="' + gg + '">' +
    '<button type="button" class="dex-card-btn" data-act="dex-quick-caught" data-id="' + d.id + '" data-gen="' + gg + '" aria-label="' + gg + '세대 도감 #' + pad4(d.id) + ' ' + esc(d.ko) + (c ? ' 포획 해제' : ' 포획 체크') + '">' +
      '<span class="no">#' + pad4(d.id) + regDot + '</span>' +
      '<span class="marks">' + '<span class="mk ball' + (c ? ' on' : ' off') + '">' + pokeballSvg(c, 16) + '</span>' + (s ? '<span class="mk s">✦</span>' : '') + '</span>' +
      '<span class="dex-spr-wrap">' + sprHtml + '</span>' +
      '<span class="nm">' + esc(d.ko) + '</span>' +
      '<span class="ty">' + types.map(tpill).join('') + '</span>' +
    '</button>' +
    '<button type="button" class="dex-mag" data-act="dex-open" data-id="' + d.id + '" data-gen="' + gg + '" aria-label="' + esc(d.ko) + ' 상세 정보">' + MAG_SVG + '</button>' +
  '</div>';
}
/* 리스트 뷰 — 한 줄에 스프라이트·번호·이름·타입 배지·몬스터볼 */
function dexRowHTML(d, g, local){
  const gg = g || curDexGen(); const info = GEN_INFO[gg];
  const c = genCaught(gg, d.id), s = genShiny(gg, d.id);
  const vcode = info ? info.vcode : '';
  const rfs = REG_BY_ID[d.id];
  const regDot = rfs ? '<span class="reg-dot" title="리전폼 ' + rfs.length + '종">리전</span>' : '';
  const types = vcode ? verTypes(d.id, vcode) : [d.t1, d.t2].filter(Boolean);
  const sprHtml = vcode ? verSpr(d.id, vcode, s, 44) : spr(d.id, s, 44);
  const localTag = (local != null && info) ? '<span class="kbadge">' + esc(info.region) + ' #' + String(local).padStart(3, '0') + '</span>' : '';
  return '<div class="dexrow' + (c ? ' caught' : ' uncaught') + (s ? ' shinyc' : '') + '" data-id="' + d.id + '" data-gen="' + gg + '">' +
    '<button type="button" class="dex-row-btn" data-act="dex-quick-caught" data-id="' + d.id + '" data-gen="' + gg + '" aria-label="' + gg + '세대 도감 #' + pad4(d.id) + ' ' + esc(d.ko) + (c ? ' 포획 해제' : ' 포획 체크') + '">' +
      '<span class="dr-spr">' + sprHtml + '</span>' +
      '<span class="dr-info">' +
        '<span class="dr-l1"><span class="dr-no">#' + pad4(d.id) + '</span>' + localTag + regDot + '<span class="dr-nm">' + esc(d.ko) + '</span>' + (s ? '<span class="dr-s">✦</span>' : '') + '</span>' +
        '<span class="dr-ty">' + types.map(tpill).join('') + '</span>' +
      '</span>' +
      '<span class="dr-ball">' + pokeballSvg(c, 22) + '</span>' +
    '</button>' +
    '<button type="button" class="dex-mag dr-mag" data-act="dex-open" data-id="' + d.id + '" data-gen="' + gg + '" aria-label="' + esc(d.ko) + ' 상세 정보">' + MAG_SVG + '</button>' +
  '</div>';
}
function genDexSectionTexts(f){
  const g = f.gen, info = f.info;
  let mainC = 0, extraC = 0;
  info.nats.forEach(function(n){ if(genCaught(g, n)) mainC++; });
  info.extras.forEach(function(n){ if(genCaught(g, n)) extraC++; });
  const filt = (f.main.length !== info.nats.length || f.extra.length !== info.extras.length);
  const mainSub = esc(info.label) + ' · ' + info.nats.length + '종 · 포획 ' + mainC + '/' + info.nats.length + (filt ? ' · 표시 ' + f.main.length : '');
  const extraSub = '#1–#' + info.max + ' 중 ' + esc(info.region) + '도감 밖 · ' + info.extras.length + '종 · 포획 ' + extraC + '/' + info.extras.length + (filt ? ' · 표시 ' + f.extra.length : '');
  return {mainCaught:mainC, extraCaught:extraC, mainSub:mainSub, extraSub:extraSub};
}
/* 현재 세대 기준 요약 — 포획 N / 전체 M (남은 K종) */
function dexSummaryHTML(f){
  const g = f.gen, info = f.info;
  let caught = 0, shiny = 0;
  for(let id = 1; id <= info.max; id++){ if(genCaught(g, id)) caught++; if(genShiny(g, id)) shiny++; }
  const total = info.max, remain = total - caught;
  const p = total ? caught / total * 100 : 0;
  const shown = f.main.length + f.extra.length;
  const filtered = shown !== total;
  return '<div class="ds-main">' +
      '<span class="ds-item"><span class="ds-k">포획</span> <b>' + caught.toLocaleString('ko-KR') + '</b></span>' +
      '<span class="ds-sep" aria-hidden="true">/</span>' +
      '<span class="ds-item"><span class="ds-k">전체</span> <b>' + total.toLocaleString('ko-KR') + '</b></span>' +
      '<span class="ds-remain">(남은 <b>' + remain.toLocaleString('ko-KR') + '</b>종)</span>' +
    '</div>' +
    '<div class="ds-sub">' + g + '세대 전국도감 (#1–#' + total + ')' + (filtered ? ' · 필터 ' + shown.toLocaleString('ko-KR') + '마리' : '') + ' · ✦ 이로치 ' + shiny + '</div>' +
    '<div class="bar ds-bar"><i style="width:' + p.toFixed(1) + '%;background:' + pctColor(p) + '"></i></div>';
}
function updateDexCount(){
  const cnt = $('#dexCount'); if(!cnt) return;
  cnt.innerHTML = dexSummaryHTML(filterGenDex());
}
function updateGenDexSectionCounts(f){
  const t = genDexSectionTexts(f);
  const m = document.querySelector('#dexList .dex-sec[data-sec="main"] .dex-sec-sub'); if(m) m.innerHTML = t.mainSub;
  const x = document.querySelector('#dexList .dex-sec[data-sec="extra"] .dex-sec-sub'); if(x) x.innerHTML = t.extraSub;
}
function updateDexList(){
  const f = filterGenDex(); const g = f.gen; const info = f.info;
  const el = $('#dexList'); if(!el) return;
  const isList = ui.dex.view === 'list';
  const t = genDexSectionTexts(f);
  const sec = function(key, title, sub, items){
    const cards = items.length ? items.map(function(it){ return isList ? dexRowHTML(it.d, g, it.local) : dexCardHTML(it.d, g); }).join('') : '<div class="empty">조건에 맞는 포켓몬이 없어요.</div>';
    return '<section class="dex-sec" data-sec="' + key + '">' +
      '<div class="dex-sec-h"><h3>' + title + '</h3><span class="dex-sec-sub">' + sub + '</span></div>' +
      '<div class="dexgrid' + (isList ? ' list' : '') + '">' + cards + '</div>' +
    '</section>';
  };
  let html = '';
  if(info.nats.length) html += sec('main', '<span class="dex-sec-nm">' + esc(info.dexName) + '</span><i class="dex-sec-tag">지역도감</i>', t.mainSub, f.main);
  if(info.extras.length) html += sec('extra', '<span class="dex-sec-nm">' + esc(info.region) + ' 외 · 전국도감 해금</span><i class="dex-sec-tag">추가</i>', t.extraSub, f.extra);
  el.innerHTML = html || '<div class="empty">조건에 맞는 포켓몬이 없어요.</div>';
  updateDexCount();
}
/* 카드 하나·행 하나의 포획 표시만 제자리 갱신 */
function updateDexItemEl(id, g){
  const gg = g || curDexGen();
  const c = genCaught(gg, id), s = genShiny(gg, id);
  const card = document.querySelector('.dexcard[data-id="' + id + '"]');
  if(card){
    card.classList.toggle('caught', c); card.classList.toggle('uncaught', !c);
    card.classList.remove('just-caught'); void card.offsetWidth; if(c) card.classList.add('just-caught');
    const marks = card.querySelector('.marks');
    if(marks) marks.innerHTML = '<span class="mk ball' + (c ? ' on' : ' off') + '">' + pokeballSvg(c, 16) + '</span>' + (s ? '<span class="mk s">✦</span>' : '');
    const btn = card.querySelector('.dex-card-btn');
    if(btn) btn.setAttribute('aria-label', gg + '세대 도감 #' + pad4(id) + ' ' + DEXA[id].ko + (c ? ' 포획 해제' : ' 포획 체크'));
  }
  const row = document.querySelector('.dexrow[data-id="' + id + '"]');
  if(row){
    row.classList.toggle('caught', c); row.classList.toggle('uncaught', !c);
    const ball = row.querySelector('.dr-ball'); if(ball) ball.innerHTML = pokeballSvg(c, 22);
    const sEl = row.querySelector('.dr-s'); if(sEl) sEl.style.display = s ? '' : 'none';
    const btn = row.querySelector('.dex-row-btn');
    if(btn) btn.setAttribute('aria-label', gg + '세대 도감 #' + pad4(id) + ' ' + DEXA[id].ko + (c ? ' 포획 해제' : ' 포획 체크'));
  }
}
function refreshDexAfterToggle(id, g){
  const gg = g || curDexGen();
  if(ui.dex.uncaught || ui.dex.sort === 'uncaught'){ updateDexList(); return; }
  updateDexItemEl(id, gg);
  updateDexCount();
  updateGenDexSectionCounts(filterGenDex());
}

/* ───────── 버전 도감 ───────── */
function gameChips(selected, act, withW){
  return GCODES.map(function(c){
    return '<button type="button" class="chip small ' + (c === selected ? 'on' : '') + '" data-act="' + act + '" data-g="' + c + '">' + esc(META_BY[c].name) + '</button>';
  }).join('') + (withW ? '<button type="button" class="chip small ' + (selected === 'W' ? 'on' : '') + '" data-act="' + act + '" data-g="W">10세대 W</button>' : '');
}
function verHTML(){
  const code = VER_BY[ui.game] ? ui.game : 'R';
  const v = VER_BY[code]; const g = v.group; const sheet = sheetOf(code);
  const gchips = VGROUPS.map(function(gg){
    const on = gg.id === g.id; const done = gg.kind !== 'soon' && groupCleared(gg);
    return '<button type="button" class="chip small gchip' + (on ? ' on' : '') + '" data-act="pick-group" data-g="' + gg.id + '">' + esc(gg.label) + (done ? ' <span class="gchk">✓</span>' : '') + '</button>';
  }).join('');
  const vtiles = g.versions.map(function(vv){
    const st = hofState[vv.code]; const on = !!st.clear; const cur = vv.code === code;
    return '<button type="button" class="vtile' + (cur ? ' on' : '') + (on ? ' done' : '') + '" data-act="pick-game" data-g="' + vv.code + '" aria-pressed="' + cur + '" aria-label="' + esc(vv.name) + (on ? ' 클리어' : '') + '">' +
      '<span class="vtile-logo">' + (vv.logo ? '<img src="' + esc(vv.logo) + '" alt="" decoding="async">' : '<span class="vlogo-fallback">' + esc(vv.short) + '</span>') + (vv.lang ? '<span class="vlang ' + vv.lang.toLowerCase() + '">' + vv.lang + '</span>' : '') + '</span>' +
      '<span class="vtile-nm">' + esc(vv.short) + '</span>' +
      (on ? '<span class="vtile-ck">✓ 클리어</span>' : '') +
    '</button>';
  }).join('');
  const headChips = groupSelectHTML(VGROUPS, g.id, 'pick-group', '세대·작품 선택') + '<div class="vsel">' + vtiles + '</div>';
  if(!sheet){
    return headChips +
      '<div class="card ghead">' +
        '<div class="ghead-top">' + (v.logo ? '<div class="glogo-plate"><img src="' + esc(v.logo) + '" alt=""></div>' : '') +
          '<div class="grow"><div class="ghead-lab">' + esc(g.label) + '</div><h2 class="pix">' + esc(v.name) + '</h2>' +
          '<div class="small muted">' + esc(g.sub) + '</div></div>' +
        '</div>' +
        '<div class="notebox">아직 출시되지 않은 작품이에요. 명예의 전당 탭에서 TID·클리어 날짜·파티만 미리 적어 둘 수 있어요.</div>' +
        wikiInfoHTML(code) +
      '</div>';
  }
  const m = META_BY[sheet]; const dg = derived.gc[sheet]; const st = hofState[code]; const u = ui.ver;
  const kinds = [['', '입수 전체'], ['야생', '야생'], ['진화', '진화'], ['게임 내 입수', '게임 내 입수'], ['특수(교환/이벤트/고정)', '특수(교환·이벤트·고정)'], ['상대판 독점(교환)', '상대판 독점(교환)']]
    .map(function(k){ return '<option value="' + esc(k[0]) + '"' + (u.kind === k[0] ? ' selected' : '') + '>' + esc(k[1]) + '</option>'; }).join('');
  const subs = dg.subs.length ? '<div class="subdex">' + dg.subs.map(function(s){
    return '<div class="sd"><b>' + esc(s.k) + '</b><span class="bar"><i style="width:' + (s.n ? (s.c / s.n * 100).toFixed(1) : 0) + '%"></i></span><span>' + s.c + '/' + s.n + ' ' + pctStr(s.c, s.n) + '</span></div>';
  }).join('') + '</div>' : '';
  const shared = g.versions.length > 1 ? ' · 도감 진행은 ' + esc(g.label) + ' 묶음 공통 (' + esc(m.name) + ' 시트)' : '';
  return headChips +
  '<div class="card ghead">' +
    '<div class="ghead-top">' +
      (v.logo ? '<div class="glogo-plate"><img src="' + esc(v.logo) + '" alt=""></div>' : '') +
      '<div class="grow"><div class="ghead-lab">' + esc(g.label) + (KIND_TAG[g.kind] ? ' · ' + KIND_TAG[g.kind] : '') + '</div>' +
        '<h2 class="pix">' + esc(v.name) + '</h2>' +
        '<div class="chips-inline">' +
          (st.clear ? '<span class="status-chip ok">✓ 클리어' + (st.date ? ' ' + esc(st.date) : '') + '</span>' : '<span class="status-chip">미클리어</span>') +
          (NOTE_SHORT[sheet] ? '<span class="status-chip warn" title="' + esc(m.note) + '">' + NOTE_SHORT[sheet] + '</span>' : '') +
          (st.tid ? '<span class="status-chip">TID ' + esc(st.tid) + '</span>' : '') +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="small muted" style="margin-top:8px">' + esc(m.dexName) + ' · ' + m.gen + '세대' + shared + '</div>' +
    wikiInfoHTML(code) +
    '<div class="stats"><div><b>' + m.n + '</b><span>도감 수록</span></div><div><b>' + dg.c + '</b><span>포획</span></div><div><b>' + (m.n - dg.c) + '</b><span>남음</span></div><div><b style="color:' + pctColor(pctVal(dg.c, m.n)) + '">' + pctStr(dg.c, m.n) + '</b><span>진행률</span></div></div>' +
    '<div class="bar"><i style="width:' + (m.n ? (dg.c / m.n * 100).toFixed(2) : 0) + '%;background:' + pctColor(pctVal(dg.c, m.n)) + '"></i></div>' +
    '<div class="row" style="margin-top:8px"><span class="small muted">✦ 이로치 ' + dg.s + '마리</span><button type="button" class="btn sm right" data-act="goto-hof-game">명예의 전당 파티 →</button></div>' +
    subs +
    (m.note ? '<div class="notebox">※ ' + esc(m.note) + '</div>' : '') +
  '</div>' +
  ((recTabList(code).length) ? ('<details class="ver-rec-fold"><summary class="ver-rec-sum"><b>추천 포켓몬</b><span class="small muted">기존 멤버 · 불도저 · 컨셉 · 낭만픽</span></summary>' + recSectionHTML(code, ui.rec || 'classic', {note:true}) + '</details>') : '') +
  '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
  '<input id="verQ" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="' + esc(v.name) + ' 도감에서 검색 (이름·초성·번호)" value="' + esc(u.q) + '"></div>' +
  '<div class="filter-row">' +
    '<select class="sel" data-sel="ver-kind" aria-label="입수 구분">' + kinds + '</select>' +
    '<button type="button" class="tgl-chip ' + (u.uncaught ? 'on' : '') + '" data-act="ver-uncaught">미획득만</button>' +
    '<button type="button" class="tgl-chip gold ' + (u.shiny ? 'on' : '') + '" data-act="ver-shiny">✦ 이로치만</button>' +
  '</div>' +
  '<div class="count-line" id="verCount"></div>' +
  '<div class="vlist" id="verList"></div>';
}
function filterVer(){
  const sheet = sheetOf(ui.game); if(!sheet) return [];
  const u = ui.ver; const rows = ROWS[sheet]; const st = gameState[sheet];
  const q = String(u.q || '').trim().toLowerCase(); const qn = q.replace(/^#/, ''); const num = /^\d+$/.test(qn) ? parseInt(qn, 10) : null;
  const out = [];
  for(let i = 0; i < rows.length; i++){
    const r = rows[i]; const b = st[i];
    if(u.kind && r.kind !== u.kind) continue;
    if(u.uncaught && (b & 1)) continue;
    if(u.shiny && !(b & 2)) continue;
    if(q){
      const d = DEXA[r.nat];
      if(num !== null){ if(d.id !== num && r.local !== num) continue; }
      else if(!matchPokeQuery(d, q)) continue;
    }
    out.push(r);
  }
  return out;
}
function updateVerList(){
  const code = ui.game; const sheet = sheetOf(code); const el = $('#verList'); if(!el) return;
  const m = sheet ? META_BY[sheet] : null; const dg = sheet ? derived.gc[sheet] : null; const st = sheet ? gameState[sheet] : null;
  const list = filterVer();
  el.innerHTML = list.map(function(r){
    const b = st[r.i]; const c = !!(b & 1), s = !!(b & 2); const d = DEXA[r.nat];
    const evoTargets = (d.kids || []).filter(function(kid){ return ROW_BY_NAT[sheet] && ROW_BY_NAT[sheet].has(kid); });
    const evoBtn = evoTargets.length ? '<button type="button" class="tgl evo-btn" data-act="g-evolve" data-g="' + code + '" data-i="' + r.i + '" data-next="' + evoTargets[0] + '" title="' + esc(DEXA[evoTargets[0]].ko) + ' 진화 포획" aria-label="' + esc(DEXA[evoTargets[0]].ko) + ' 진화">↑</button>' : '';
    const vrfs = regFormsForVer(r.nat, code);
    const vregBadge = vrfs.length ? '<span class="kbadge reg ' + esc(vrfs[0].region) + '">' + esc(vrfs[0].regionLabel) + '폼</span>' : '';
    const vSprHTML = vrfs.length ? regSpr(vrfs[0].idx, s && ui.ver.shiny, 48) : spr(r.nat, s && ui.ver.shiny, 48);
    return '<div class="vrow' + (c ? ' caught' : ' uncaught') + '" data-row-i="' + r.i + '">' +
      '<button type="button" class="vrow-spr" data-act="g-caught" data-g="' + code + '" data-i="' + r.i + '" aria-label="' + esc(d.ko) + ' 바로 포획">' + vSprHTML + '</button>' +
      '<div class="vinfo" data-act="row-open" data-g="' + code + '" data-i="' + r.i + '" role="button" tabindex="0">' +
        '<div class="l1"><span class="lno">#' + String(r.local).padStart(3, '0') + '</span><span class="vname">' + esc(d.ko) + '</span>' + vregBadge + kindBadge(r.kind) + (r.subdex ? '<span class="kbadge">' + esc(r.subdex) + '</span>' : '') + '</div>' +
        '<div class="l2">' + esc(rowLine(r)) + '</div>' +
      '</div>' +
      '<div class="vtoggles">' +
        evoBtn +
        '<button type="button" class="tgl ball-tgl' + (c ? ' on' : '') + '" data-act="g-caught" data-g="' + code + '" data-i="' + r.i + '" aria-pressed="' + c + '" aria-label="일반 포획 체크">' + pokeballSvg(c, 22) + '</button>' +
        '<button type="button" class="tgl shiny' + (s ? ' on' : '') + '" data-act="g-shiny" data-g="' + code + '" data-i="' + r.i + '" aria-pressed="' + s + '" aria-label="이로치 포획 체크">✦</button>' +
      '</div>' +
    '</div>';
  }).join('') || '<div class="empty">' + (sheet ? '조건에 맞는 포켓몬이 없어요.' : '이 작품은 아직 도감 데이터가 없어요.') + '</div>';
  const cnt = $('#verCount'); if(cnt && sheet) cnt.innerHTML = '<b>' + list.length + '</b>종 표시 · 포획 ' + dg.c + '/' + m.n + ' (' + pctStr(dg.c, m.n) + ') · ✦ 이로치 ' + dg.s;
}
function updateVerCount(){
  const code = ui.game; const sheet = sheetOf(code); const el = $('#verCount'); if(!el || !sheet) return;
  const m = META_BY[sheet]; const dg = derived.gc[sheet];
  el.innerHTML = '<b>' + filterVer().length + '</b>종 표시 · 포획 ' + dg.c + '/' + m.n + ' (' + pctStr(dg.c, m.n) + ') · ✦ 이로치 ' + dg.s;
}

/* ───────── 모달 ───────── */
let modalCtx = null;
function modalOpen(html, opts){
  opts = opts || {};
  const root = $('#modalRoot');
  const cls = 'modal' + (opts.cls ? ' ' + opts.cls : '') + (opts.dir ? (opts.dir < 0 ? ' nav-l' : ' nav-r') : '');
  const st = opts.tc ? ' style="--tc:' + esc(opts.tc) + '"' : '';
  root.innerHTML = '<div class="mback" data-act="mback"><div class="' + cls + '"' + st + ' role="dialog" aria-modal="true">' + html + '</div></div>';
  root.classList.add('open');
  document.body.classList.add('modal-open');
  root.scrollTop = 0;
}
function closeModal(){
  const root = $('#modalRoot');
  root.classList.remove('open'); root.innerHTML = '';
  document.body.classList.remove('modal-open');
  modalCtx = null;
}
/* 상세 모달 이전/다음 이동 (버튼 · 키보드 ←→ · 터치 스와이프 공용) */
function dexModalNav(dir){
  if(!modalCtx) return;
  if(modalCtx.type === 'dex'){
    const nid = modalCtx.id + dir;
    if(nid < 1 || nid > 1025) return;
    modalCtx.id = nid; renderDexModal(dir);
  } else if(modalCtx.type === 'row'){
    const sheet = sheetOf(modalCtx.code) || modalCtx.code;
    const ni = modalCtx.i + dir;
    if(!ROWS[sheet] || ni < 0 || ni >= ROWS[sheet].length) return;
    modalCtx.i = ni; renderRowModal(dir);
  }
}
function dexNavRowHTML(id, extra){
  const prev = id > 1 ? DEXA[id - 1] : null, next = id < 1025 ? DEXA[id + 1] : null;
  return '<div class="mnav-row' + (extra ? ' ' + extra : '') + '">' +
    '<button type="button" class="mnav prev" data-act="dex-nav" data-dir="-1" data-id="' + (id - 1) + '"' + (prev ? '' : ' disabled') + ' aria-label="이전 ' + (prev ? '#' + pad4(prev.id) + ' ' + esc(prev.ko) : '없음') + '">' +
      '<span class="mnav-ar" aria-hidden="true">←</span>' +
      '<span class="mnav-tx"><span class="mnav-lab">이전</span><span class="mnav-nm">' + (prev ? '#' + pad4(prev.id) + ' ' + esc(prev.ko) : '없음') + '</span></span>' +
    '</button>' +
    '<span class="mnav-pos" title="좌우 스와이프 · 방향키로 이동"><b>#' + pad4(id) + '</b><small>/ 1025</small></span>' +
    '<button type="button" class="mnav next" data-act="dex-nav" data-dir="1" data-id="' + (id + 1) + '"' + (next ? '' : ' disabled') + ' aria-label="다음 ' + (next ? '#' + pad4(next.id) + ' ' + esc(next.ko) : '없음') + '">' +
      '<span class="mnav-tx"><span class="mnav-lab">다음</span><span class="mnav-nm">' + (next ? '#' + pad4(next.id) + ' ' + esc(next.ko) : '없음') + '</span></span>' +
      '<span class="mnav-ar" aria-hidden="true">→</span>' +
    '</button>' +
  '</div>';
}
function rowNavRowHTML(code, i, extra){
  const sheet = sheetOf(code) || code; const rows = ROWS[sheet] || [];
  const prev = i > 0 && rows[i - 1] ? DEXA[rows[i - 1].nat] : null;
  const next = i < rows.length - 1 && rows[i + 1] ? DEXA[rows[i + 1].nat] : null;
  return '<div class="mnav-row' + (extra ? ' ' + extra : '') + '">' +
    '<button type="button" class="mnav prev" data-act="row-nav" data-g="' + code + '" data-i="' + (i - 1) + '"' + (prev ? '' : ' disabled') + ' aria-label="이전 ' + (prev ? '#' + pad4(prev.id) + ' ' + esc(prev.ko) : '없음') + '">' +
      '<span class="mnav-ar" aria-hidden="true">←</span>' +
      '<span class="mnav-tx"><span class="mnav-lab">이전</span><span class="mnav-nm">' + (prev ? '#' + pad4(prev.id) + ' ' + esc(prev.ko) : '없음') + '</span></span>' +
    '</button>' +
    '<span class="mnav-pos" title="좌우 스와이프 · 방향키로 이동"><b>' + (i + 1) + '</b><small>/ ' + rows.length + '</small></span>' +
    '<button type="button" class="mnav next" data-act="row-nav" data-g="' + code + '" data-i="' + (i + 1) + '"' + (next ? '' : ' disabled') + ' aria-label="다음 ' + (next ? '#' + pad4(next.id) + ' ' + esc(next.ko) : '없음') + '">' +
      '<span class="mnav-tx"><span class="mnav-lab">다음</span><span class="mnav-nm">' + (next ? '#' + pad4(next.id) + ' ' + esc(next.ko) : '없음') + '</span></span>' +
      '<span class="mnav-ar" aria-hidden="true">→</span>' +
    '</button>' +
  '</div>';
}

function shortCond(c){
  if(!c) return '';
  let s = String(c).trim();
  if(s.indexOf('리프의돌') >= 0 && s.indexOf('특수 바위') >= 0) return '리프의돌 / 이끼바위';
  if(s.indexOf('얼음의돌') >= 0 && s.indexOf('특수 바위') >= 0) return '얼음의돌 / 얼음바위';
  if(s.indexOf('페어리타입 기술 습득') >= 0) return '페어리기술 + 친밀도↑';
  if(s.indexOf('레벨업 + 친밀도↑') === 0) return s.replace('레벨업 + 친밀도↑', '친밀도↑');
  if(s.indexOf(' 또는 ') >= 0){
    const parts = s.split(' 또는 ').map(function(x){ return x.trim(); });
    return parts.slice(0, 2).join(' / ');
  }
  return s;
}
function evoArrowSVG(cond){
  const label = shortCond(cond);
  return '<div class="evo-edge">' +
    '<svg class="evo-arrow-svg" viewBox="0 0 36 14" width="32" height="14" aria-hidden="true">' +
      '<path d="M2 7H29" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M24 2.5L31.5 7L24 11.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>' +
    (label ? '<span class="evo-cond">' + esc(label) + '</span>' : '') +
  '</div>';
}
function buildChain(id){
  let root = id; const seen = new Set([id]);
  while(DEXA[root].prevId && !seen.has(DEXA[root].prevId)){ root = DEXA[root].prevId; seen.add(root); }
  function renderNode(cur){
    const d = DEXA[cur];
    const btn = '<button type="button" class="evo' + (cur === id ? ' cur' : '') + '" data-act="open-dex" data-id="' + cur + '">' +
      spr(cur, false, 40) +
      '<span class="evo-nm">' + esc(d.ko) + '</span>' +
    '</button>';
    const kids = d.kids || [];
    if(!kids.length) return '<div class="evo-step">' + btn + '</div>';
    if(kids.length === 1){
      const k = kids[0];
      return '<div class="evo-step">' + btn + '</div>' + evoArrowSVG(DEXA[k].cond) + renderNode(k);
    }
    const many = kids.length >= 4;
    const branchRows = kids.map(function(k){
      return '<div class="evo-branch-row">' + evoArrowSVG(DEXA[k].cond) + renderNode(k) + '</div>';
    }).join('');
    return '<div class="evo-step">' + btn + '</div><div class="evo-branches' + (many ? ' many' : '') + '">' + branchRows + '</div>';
  }
  const rootKids = (DEXA[root].kids || []).length;
  return '<div class="evo-tree' + (rootKids >= 4 ? ' has-many' : '') + '">' + renderNode(root) + '</div>';
}

/* 도감 설명 섹션 (생태 · 기본 정보 · 공식 도감 설명 · 나무위키 바로가기) */
function loreFixed1(v){ return (Math.round(v * 10) / 10).toFixed(1); }
function dexLoreHTML(id, d){
  const lo = LORE[id] || LORE[String(id)] || null;
  const fl = (lo && lo.fl) ? lo.fl.filter(function(x){ return x && x[1]; }) : [];
  const eco = (lo && lo.eco) ? String(lo.eco) : '';
  let out = '';
  const prose = function(t){
    return String(t).split(/\n+/).map(function(p){ return '<p class="lore-p">' + esc(p) + '</p>'; }).join('');
  };
  const flRows = function(list){
    return list.map(function(x){
      return '<div class="lore-fl-row"><span class="lore-fl-ver">' + esc(x[0] || '도감') + '</span><span class="lore-fl-txt">' + esc(x[1]) + '</span></div>';
    }).join('');
  };

  // 1) 생태 / 설명
  if(eco){
    out += '<div class="msec"><h4>생태</h4><div class="lore-prose">' + prose(eco) + '</div></div>';
  } else if(fl.length){
    out += '<div class="msec"><h4>생태 / 설명</h4><div class="lore-fl">' + flRows([fl[0]]) + '</div></div>';
  } else {
    out += '<div class="msec"><h4>생태 / 설명</h4><div class="small muted">생태·설명 정보가 아직 정리되지 않았어요. 아래 나무위키에서 더 볼 수 있어요.</div></div>';
  }

  // 2) 기본 정보
  if(lo){
    const items = [];
    const add = function(k, v, wide){
      if(v == null || v === '') return;
      items.push('<div class="lore-item' + (wide ? ' wide' : '') + '"><span class="lk">' + esc(k) + '</span><span class="lv">' + v + '</span></div>');
    };
    if(lo.g) add('분류', esc(lo.g), true);
    const hw = [];
    if(lo.h != null) hw.push(esc(loreFixed1(+lo.h)) + 'm');
    if(lo.w != null) hw.push(esc(loreFixed1(+lo.w)) + 'kg');
    if(hw.length) add('키 · 무게', hw.join(' · '));
    if(lo.cr != null) add('포획률', esc(String(lo.cr)));
    if(lo.ab && lo.ab.length){
      let v = esc(lo.ab.join(' · '));
      if(lo.ha) v += ' <span class="sub">· 숨겨진 특성 ' + esc(lo.ha) + '</span>';
      add('특성', v, true);
    } else if(lo.ha){
      add('특성', '<span class="sub">숨겨진 특성 </span>' + esc(lo.ha), true);
    }
    if(lo.sex && lo.sex.length === 2){
      const m = lo.sex[0], f = lo.sex[1];
      let v;
      if(!m && !f) v = '성별 없음';
      else if(!m) v = '암컷만 (100%)';
      else if(!f) v = '수컷만 (100%)';
      else v = '수컷 ' + m + '% · 암컷 ' + f + '%';
      add('성비', esc(v));
    }
    if(lo.eg && lo.eg.length) add('알그룹', esc(lo.eg.join(', ')));
    if(lo.hatch != null) add('부화 걸음수', esc(Number(lo.hatch).toLocaleString('ko-KR')) + '걸음');
    if(lo.fr != null) add('기초 친밀도', esc(String(lo.fr)));
    if(lo.j) add('일칭', esc(lo.j) + (lo.jr ? ' <span class="sub">' + esc(lo.jr) + '</span>' : ''));
    if(d && d.en) add('영칭', esc(String(d.en).charAt(0) + String(d.en).slice(1).toLowerCase()));
    if(items.length) out += '<div class="msec"><h4>기본 정보</h4><div class="lore-grid">' + items.join('') + '</div></div>';
  }

  // 3) 공식 도감 설명 — 생태가 있으면 전부, 없으면 첫 줄을 위 '생태 / 설명'에 썼으므로 나머지
  const rest = eco ? fl : fl.slice(1);
  if(rest.length){
    out += '<div class="msec"><h4>공식 도감 설명</h4><div class="lore-fl">' + flRows(rest) + '</div></div>';
  }

  // 4) 나무위키 바로가기
  const namu = 'https://namu.wiki/w/' + encodeURIComponent(d.ko);
  out += '<div class="msec"><a class="lore-namu" href="' + esc(namu) + '" target="_blank" rel="noopener noreferrer">나무위키에서 더 보기 ↗</a>' +
    '<div class="tiny muted" style="margin-top:5px;text-align:center">도감 설명·기본 정보 출처: 포켓몬 위키(pokemon.fandom.com/ko)</div></div>';
  return out;
}

function openDexModal(id, shiny, opts){ opts = opts || {}; modalCtx = {type:'dex', id:id, shiny:!!shiny, vcode:opts.vcode || '', gen:opts.gen || 0}; renderDexModal(); }
function renderDexModal(dir){
  if(!modalCtx || modalCtx.type !== 'dex') return;
  const id = modalCtx.id; const d = DEXA[id];
  const vcode = modalCtx.vcode || '';
  const rf = vcode ? verForm(id, vcode) : null;
  const dTypes = rf ? [rf.t1, rf.t2].filter(Boolean) : [d.t1, d.t2].filter(Boolean);
  const tc = TCOL[dTypes[0]] || '#D9B27C';
  const gen = modalCtx.gen || d.gen;
  const c = genCaught(gen, id), s = genShiny(gen, id);
  const manC = !!(genBits(gen, id) & 1);
  const gcCodes = [], gsCodes = [];
  (GEN_SHEETS[gen] || []).forEach(function(code){ const r = ROW_BY_NAT[code].get(id); if(!r) return; const b = gameState[code][r.i]; if(b & 1) gcCodes.push(code); if(b & 2) gsCodes.push(code); });

  const gl = [];
  GCODES.forEach(function(code, gi){
    const av = d.games.charAt(gi); const r = ROW_BY_NAT[code].get(id);
    if(av === '0' && !r) return;
    const m = META_BY[code];
    gl.push('<div class="gl"><span class="gbadge sm">' + BADGE[code] + '</span><div class="gi"><b>' + esc(m.name) + '</b> ' +
      (av === '2' ? '<span class="kbadge excl">◐ 상대판 독점</span>' : '') + (r ? ' ' + kindBadge(r.kind) : '') +
      '<div class="gsub">' + (r ? esc(rowLine(r)) : '(시트 데이터 없음)') + '</div></div>' +
      (r ? '<button type="button" class="gopen" data-act="go-ver-row" data-g="' + code + '" data-id="' + id + '">열기</button>' : '') + '</div>');
  });

  const hmLines = [];
  Object.keys(HMD.games).forEach(function(code){
    const gg = HMD.games[code]; const learned = [];
    gg.moves.forEach(function(mv){ if(hmLearns(code, mv[0], id)) learned.push(mv[1]); });
    if(learned.length) hmLines.push('<div class="hmline"><b>' + esc(META_BY[code].name) + '</b> — ' + esc(learned.join(', ')) + '</div>');
  });

  const html = '<div class="mhandle"></div>' +
  '<button type="button" class="mclose-x" data-act="mclose" aria-label="닫기">×</button>' +
  '<div class="mhead">' +
    '<div class="pix muted small">#' + pad4(id) + ' · ' + d.gen + '세대 · ' + esc(d.cls) + (rf ? ' · ' + esc(rf.form) : '') + '</div>' +
    '<div class="mname">' + esc(d.ko) + ' <span class="men-inline">' + esc(d.en) + '</span></div>' +
    '<div class="typelist" style="margin-top:6px">' + dTypes.map(tpill).join('') + '</div>' +
    (rf ? '<div class="reg-note form-banner"><b>' + esc(rf.regionLabel) + '의 모습</b> · ' + esc(rf.note) + '</div>' : '') +
  '</div>' +
  dexNavRowHTML(id, 'top') +
  '<div class="spr-duo">' +
    '<div class="spr-col' + (c ? ' on' : '') + '">' +
      '<div class="spr-stage">' + (vcode ? verSpr(id, vcode, false, 88) : spr(id, false, 88)) + '</div>' +
      '<button type="button" class="tgl duo-btn ball' + (c ? ' on' : '') + '" data-act="dex-caught" data-id="' + id + '">' + pokeballSvg(c, 18) + ' 포획</button>' +
    '</div>' +
    '<div class="spr-col shiny' + (s ? ' on' : '') + '">' +
      '<div class="spr-stage shiny"><span class="sh-spark">✦</span>' + (vcode ? verSpr(id, vcode, true, 88) : spr(id, true, 88)) + '</div>' +
      '<button type="button" class="tgl duo-btn shiny' + (s ? ' on' : '') + '" data-act="dex-shiny-t" data-id="' + id + '">' + (s ? '✦ 포획' : '✦ 포획') + '</button>' +
    '</div>' +
  '</div>' +
  '<div class="small muted" style="margin-top:8px"><b>' + gen + '세대 전국도감</b>: ' + (manC ? '포획 O' : '미포획') +
    ' · ' + gen + '세대 게임 체크: ' + (gcCodes.length ? gcCodes.map(function(x){ return BADGE[x]; }).join(' · ') : '없음') +
    (gsCodes.length ? ' · 이로치: ' + gsCodes.map(function(x){ return BADGE[x]; }).join(' · ') : '') + '</div>' +
  '<div class="msec"><h4>진화</h4><div class="evoline">' + buildChain(id) + '</div></div>' +
  regionalSectionHTML(id, vcode) +
  dexLoreHTML(id, d) +
  '<div class="msec"><h4>버전별 획득 경로 (18개 도감 시트)</h4><div class="gloc">' + (gl.join('') || '<div class="empty">수록된 게임이 없어요.</div>') + '</div></div>' +
  '<div class="msec"><h4>비전기술(필드기술)로 배우는 게임</h4>' + (hmLines.join('') || '<div class="hmline">비전기술로 배우는 게임이 없어요.</div>') + '</div>' +
  dexNavRowHTML(id, 'bottom');
  modalOpen(html, {dir: dir, tc: tc});
}

function openRowModal(code, i, shiny){ modalCtx = {type:'row', code:code, i:i, shiny:!!shiny}; renderRowModal(); }
function renderRowModal(dir){
  if(!modalCtx || modalCtx.type !== 'row') return;
  const vcode = modalCtx.code, i = modalCtx.i;
  const sheet = sheetOf(vcode) || vcode;
  const row = ROWS[sheet][i]; const d = DEXA[row.nat];
  const b = gameState[sheet][i]; const c = !!(b & 1), s = !!(b & 2);
  let locs;
  if(row.locs && row.locs.length){
    locs = '<ul class="spawnlist">' + row.locs.map(function(l){ return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
  } else {
    const parts = [row.summary, row.method, row.level, row.rate].filter(Boolean);
    locs = '<div class="small muted">' + (parts.length ? esc(parts.join(' · ')) : '출현 장소 데이터가 없어요. (이 게임은 공개 야생 데이터가 없어 출현 장소가 비어 있습니다)') + '</div>';
  }
  const inParty = inPlay(vcode, row.nat);
  const meta = [];
  if(row.prev) meta.push('진화 전: ' + esc(row.prev) + (row.cond ? ' → ' + esc(row.cond) : ''));
  if(row.method) meta.push('조우 방법: ' + esc(row.method));
  if(row.level) meta.push('레벨: ' + esc(row.level));
  if(row.rate) meta.push('출현률: ' + esc(row.rate));
  if(row.summary && !(row.locs && row.locs.length)) meta.push('출현 장소: ' + esc(row.summary));
  const rTypes = verTypes(row.nat, vcode);
  const rForm = verForm(row.nat, vcode);
  const tc = TCOL[rTypes[0]] || '#D9B27C';
  const html = '<div class="mhandle"></div>' +
  '<button type="button" class="mclose-x" data-act="mclose" aria-label="닫기">×</button>' +
  '<div class="mhead">' +
    '<div class="pix muted small">' + esc(versionName(vcode)) + ' · 지방 #' + row.local + ' · 전국 #' + pad4(row.nat) + (rForm ? ' · ' + esc(rForm.form) : '') + '</div>' +
    '<div class="mname">' + esc(d.ko) + ' <span class="men-inline">' + esc(d.en) + '</span></div>' +
    '<div class="typelist" style="margin-top:6px">' + rTypes.map(tpill).join('') + ' ' + kindBadge(row.kind) + (row.subdex ? ' <span class="kbadge">' + esc(row.subdex) + '</span>' : '') + '</div>' +
  '</div>' +
  rowNavRowHTML(vcode, i, 'top') +
  '<div class="spr-duo">' +
    '<div class="spr-col' + (c ? ' on' : '') + '">' +
      '<div class="spr-stage">' + verSpr(row.nat, vcode, false, 88) + '</div>' +
      '<button type="button" class="tgl duo-btn ball' + (c ? ' on' : '') + '" data-act="row-caught" data-g="' + vcode + '" data-i="' + i + '">' + pokeballSvg(c, 18) + ' 포획</button>' +
    '</div>' +
    '<div class="spr-col shiny' + (s ? ' on' : '') + '">' +
      '<div class="spr-stage shiny"><span class="sh-spark">✦</span>' + verSpr(row.nat, vcode, true, 88) + '</div>' +
      '<button type="button" class="tgl duo-btn shiny' + (s ? ' on' : '') + '" data-act="row-shiny" data-g="' + vcode + '" data-i="' + i + '">' + (s ? '✦ 포획' : '✦ 포획') + '</button>' +
    '</div>' +
  '</div>' +
  '<div class="msec"><h4>진화</h4><div class="evoline">' + buildChain(row.nat) + '</div></div>' +
  regionalSectionHTML(row.nat, vcode) +
  '<div class="msec"><h4>입수 정보</h4>' + (meta.length ? meta.map(function(x){ return '<div class="small">' + x + '</div>'; }).join('') : '<div class="small muted">입수 정보가 없어요.</div>') + '</div>' +
  '<div class="msec"><h4>출현 장소 전체' + (row.locs && row.locs.length ? ' (' + row.locs.length + '곳)' : '') + '</h4>' + locs + '</div>' +
  '<div class="row" style="margin-top:10px;gap:8px">' +
    '<button type="button" class="btn sm teal grow" data-act="add-party" data-g="' + vcode + '" data-id="' + row.nat + '"' + (inParty ? ' disabled' : '') + '>' + (inParty ? '이미 플레이 멤버' : '플레이 멤버에 추가') + '</button>' +
    '<button type="button" class="btn sm grow" data-act="open-dex" data-id="' + row.nat + '">전국도감에서 보기</button>' +
  '</div>' +
  rowNavRowHTML(vcode, i, 'bottom');
  modalOpen(html, {dir: dir, tc: tc});
}

function hofCovHTML(code){
  const sheet = sheetOf(code);
  const m = sheet ? META_BY[sheet] : null;
  if(!sheet || !m.moves.length){
    return '<div class="small muted">' + esc(versionName(code)) + ((!sheet || code === 'W') ? '은(는) 아직 미출시 작품 — 파티·TID·메모만 미리 적어 둘 수 있어요.' : '은(는) 비전기술이 없는 게임이에요' + (HMD.noHM[sheet] ? ' — ' + esc(HMD.noHM[sheet]) : '') + '.') + '</div>';
  }
  if(!HMD.games[sheet]){
    return '<div class="small muted">' + esc(versionName(code)) + '은(는) 비전기술이 없는 게임이에요' + (HMD.noHM[sheet] ? ' — ' + esc(HMD.noHM[sheet]) : '') + '.</div>';
  }
  const cov = hmCoverage(sheet, code); const g = HMD.games[sheet];
  if(!cov.party.length) return '<div class="small muted">아직 이 버전의 플레이 멤버가 없어요 — 위 슬롯을 채우거나 아래 추천에서 담으면 비전 기술 커버를 계산해 줄게요.</div>';
  const chips = cov.moves.map(function(mv){
    const on = cov.cov[mv].length > 0; const lab = g.moves.find(function(x){ return x[0] === mv; })[2];
    return '<span class="hm-move ' + (on ? 'cov' : 'miss') + '"><span class="lab">' + esc(lab) + '</span>' + esc(MOVEKO[mv]) + '</span>';
  }).join('');
  return '<div class="hof-cov-h"><span class="k">파티 커버</span><b class="num">' + cov.covered.length + ' / ' + cov.moves.length + '</b>' +
    (cov.missing.length ? '<span class="tag miss">빠진 기술 ' + esc(cov.missing.map(function(x){ return MOVEKO[x]; }).join(', ')) + '</span>' : '<span class="tag ok">전부 커버</span>') + '</div>' +
    '<div class="hm-moves">' + chips + '</div>' +
    (cov.missing.length ? '<button type="button" class="btn sm teal" data-act="goto-hm-game" data-g="' + code + '">빠진 기술 추천 보기 →</button>' : '');
}
const REC_TABS = [['classic','불도저'], ['concept','컨셉 파티'], ['underdog','낭만·약체']];
/* 추천 파티 구성 — opts: {act:'rec-tab'|'home-rec-tab', head, note, home} */
function recSectionHTML(code, rk, opts){
  opts = opts || {};
  const tabsAvail = recTabList(code);
  if(!tabsAvail.length) return '<div class="recsec"><div class="rec-h"><b>' + (opts.head || '추천 파티 구성') + '</b><span class="small muted">이 작품은 아직 추천 파티 데이터가 없어요.</span></div></div>';
  if(!tabsAvail.some(function(t){ return t[0] === rk; })) rk = tabsAvail.some(function(t){ return t[0] === 'classic'; }) ? 'classic' : tabsAvail[0][0];
  const cur = recGet(code, rk);
  if(!cur) return '<div class="recsec"><div class="rec-h"><b>' + (opts.head || '추천 파티 구성') + '</b><span class="small muted">추천 데이터를 찾지 못했어요.</span></div></div>';
  const tabAct = opts.act || 'rec-tab';
  const tabs = tabsAvail.map(function(k){
    const on = rk === k[0];
    return '<button type="button" class="rec-tab' + (on ? ' on' : '') + '" data-act="' + tabAct + '" data-k="' + k[0] + '" data-g="' + code + '" role="tab" aria-selected="' + on + '">' + k[1] + '</button>';
  }).join('');
  const full = playFull(code);
  const rows = cur.m.map(function(pair){
    const id = pair[0], why = pair[1]; const d = DEXA[id]; if(!d) return '';
    const inParty = inPlay(code, id);
    return '<div class="rec-row">' +
      '<span class="rec-spr">' + verSpr(id, code, false, 44) + '</span>' +
      '<span class="rec-info grow"><span class="rec-l1"><b>' + esc(d.ko) + '</b><span class="rec-no">#' + String(id).padStart(4, '0') + '</span></span>' +
        '<span class="rec-why">' + esc(why) + '</span></span>' +
      '<button type="button" class="rec-add" data-act="rec-add" data-g="' + code + '" data-id="' + id + '"' + (inParty || (full && !inParty) ? ' disabled' : '') + '>' + (inParty ? '담김' : (full ? '가득' : '+ 담기')) + '</button>' +
    '</div>';
  }).join('');
  const pending = pendingLoad && pendingLoad.g === code && pendingLoad.k === rk;
  const actions = pending
    ? '<div class="rec-confirm"><span>지금 플레이 멤버 6칸을 이 구성으로 덮어쓸까요?</span><span class="row"><button type="button" class="btn sm primary" data-act="rec-load-confirm">덮어쓰기</button><button type="button" class="btn sm" data-act="rec-load-cancel">취소</button></span></div>'
    : '<div class="rec-actions"><button type="button" class="btn sm teal" data-act="rec-load" data-g="' + code + '" data-k="' + rk + '">이 ' + cur.m.length + '마리로 플레이 멤버 채우기</button><span class="small muted">한 마리씩은 + 담기</span></div>';
  const note = opts.note === false ? '' : '<div class="tiny muted" style="margin-top:8px">정석=불도저 기준(스타팅·전설 포함) · 컨셉=타입/테마 통일 · 약체=비주류·저평가 챌린지. 기존 멤버=처음에 잡혀 있던 시드. 모든 이름·도감번호는 전국도감(DEX) 기준이고 해당 묶음 도감에 수록된 종만 담았어요.</div>';
  return '<div class="recsec">' +
    '<div class="rec-h"><b>' + (opts.head || '추천 파티 구성') + '</b><span class="small muted">' + esc(cur.sub || '') + '</span></div>' +
    '<div class="rec-tabs' + (tabsAvail.length >= 4 ? ' cols4' : (tabsAvail.length === 2 ? ' cols2' : '')) + '" role="tablist">' + tabs + '</div>' +
    '<div class="rec-title">' + esc(cur.title) + '</div>' +
    actions +
    '<div class="rec-list">' + rows + '</div>' +
    note +
  '</div>';
}
function applyRecParty(code, kind){
  const rec = recGet(code, kind); if(!rec) return;
  const st = hofState[code];
  st.party = [0,1,2,3,4,5].map(function(i){ const mm = rec.m[i]; return {id: mm ? mm[0] : null, nick:'', shiny:false}; });
  userParty[code] = true;
  saveHof(code); pendingLoad = null;
  markSlotFx([0,1,2,3,4,5].filter(function(i){ return !!st.party[i].id; }), 'pick');
  toast(rec.title + ' ' + rec.m.length + '마리를 플레이 멤버에 담았어요');
}
function hofHTML(){
  const code = VER_BY[ui.game] ? ui.game : 'R'; const v = VER_BY[code]; const g = v.group; const st = hofState[code];
  const sheet = sheetOf(code);
  const cleared = clearedCount();
  const doneGroups = REAL_GROUPS.filter(groupCleared).length;
  const board = VGROUPS.map(function(gg){
    const soon = gg.kind === 'soon'; const done = !soon && groupCleared(gg); const clr = groupClearCount(gg);
    const tiles = gg.versions.map(function(vv){
      const s2 = hofState[vv.code]; const on = !!(s2 && s2.clear); const c = vv.code === code;
      return '<button type="button" class="hbar-tile' + (on ? ' on' : '') + (c ? ' cur' : '') + '" data-act="pick-game" data-g="' + vv.code + '" aria-pressed="' + c + '" aria-label="' + esc(vv.name) + (on ? ' 클리어' : ' 미클리어') + '" title="' + esc(vv.name) + (on ? ' · 클리어' : ' · 미클리어') + '">' +
        (vv.logo ? '<img src="' + esc(vv.logo) + '" alt="" loading="lazy" decoding="async">' : '<span class="vlogo-fallback sm">' + esc(vv.short) + '</span>') +
        (on ? '<span class="hbar-dot">✓</span>' : '') +
      '</button>';
    }).join('');
    return '<div class="hgroup' + (done ? ' done' : '') + (soon ? ' soon' : '') + '">' +
      '<div class="hgroup-l"><span class="hg-gen">' + gg.gen + '세대</span><b>' + esc(groupShort(gg)) + '</b>' +
        (soon ? '<span class="hg-tag soon">미출시</span>' : (done ? '<span class="hg-tag ok">✓ 완료</span>' : (clr ? '<span class="hg-tag">' + clr + ' 클리어</span>' : ''))) + '</div>' +
      '<div class="hgroup-row">' + tiles + '</div>' +
    '</div>';
  }).join('');
  const myParty = playParty(code);
  const slots = myParty.map(function(p, i){
    const fx = slotFxMap[i] ? (slotFxMap[i] === 'swap' ? ' just-swapped' : ' just-picked') : '';
    if(p.id && DEXA[p.id]){
      const d = DEXA[p.id];
      const sh = !!p.shiny;
      return '<div class="slot full' + (sh ? ' shiny' : '') + fx + '" data-act="slot-pick" data-i="' + i + '" data-slot-i="' + i + '">' +
        '<span class="rm" data-act="slot-clear" data-i="' + i + '" role="button" aria-label="' + (i + 1) + '번 슬롯 비우기">✕</span>' +
        '<span class="sh-tgl' + (sh ? ' on' : '') + '" data-act="slot-shiny" data-i="' + i + '" role="button" aria-pressed="' + (sh ? 'true' : 'false') + '" aria-label="이로치 전환">✦</span>' +
        verSpr(p.id, code, sh, 56) +
        '<div class="smeta"><div class="sno">#' + String(p.id).padStart(4, '0') + (sh ? ' · 이로치' : '') + '</div><div class="sname">' + esc(d.ko) + '</div>' +
        '<input class="nick" type="text" placeholder="별명" value="' + esc(p.nick) + '" data-nick="' + i + '" maxlength="12" autocomplete="off" enterkeyhint="done"></div>' +
      '</div>';
    }
    return '<button type="button" class="slot' + fx + '" data-act="slot-pick" data-i="' + i + '" data-slot-i="' + i + '"><span class="empty-msg"><span class="plus">+</span> ' + (i + 1) + '번 슬롯 · 비어 있음</span></button>';
  }).join('');
  const rk = ui.rec || 'classic';
  const hasSeed = !!seedRec(code);
  return '' +
  '<div class="card hall-board">' +
    '<div class="hall-h"><h2>클리어 현황</h2><span class="sub"><b class="num">' + cleared + '</b> / ' + REAL_VERS + ' <span class="muted small">· 묶음 ✓ ' + doneGroups + '/' + REAL_GROUPS.length + '</span></span></div>' +
    board +
  '</div>' +
  '<div class="card hof-card">' +
    '<div class="hof-head">' +
      '<div class="hof-id">' +
        (v.logo ? '<div class="glogo-plate hof-logo"><img src="' + esc(v.logo) + '" alt=""></div>' : '') +
        '<div class="grow"><div class="hof-kicker">' + esc(g.label) + '</div>' +
          '<h2 class="hof-name">' + esc(v.name) + '</h2>' +
          '<p class="hof-dex">' + (sheet ? esc(META_BY[sheet].dexName) + ' · ' + META_BY[sheet].gen + '세대' : esc(g.sub)) + (st.clear && st.date ? ' · ' + esc(st.date) + ' 클리어' : '') + '</p></div>' +
      '</div>' +
      '<button type="button" class="clear-toggle' + (st.clear ? ' on' : '') + '" data-act="hof-clear" aria-pressed="' + (st.clear ? 'true' : 'false') + '">' + (st.clear ? '✓ 클리어' : '미클리어') + '</button>' +
    '</div>' +
    '<div class="hof-fields">' +
      '<div class="field"><label for="hofTid">트레이너 ID</label><input type="text" inputmode="numeric" id="hofTid" value="' + esc(st.tid) + '" placeholder="예: 10000" autocomplete="off"></div>' +
      '<div class="field"><label for="hofDate">클리어 날짜</label><input type="text" id="hofDate" value="' + esc(st.date) + '" placeholder="예: 26.01.29." autocomplete="off"></div>' +
      '<div class="field memo"><label for="hofMemo">메모</label><input type="text" id="hofMemo" value="' + esc(st.memo) + '" placeholder="한 줄 메모 (예: 스타팅 리자몽 · 18시간 컷)" maxlength="90" autocomplete="off"></div>' +
    '</div>' +
    '<div class="hof-badges">' + badgeTrayHTML(code) + '</div>' +
    '<div class="hof-party-head"><b>플레이 멤버</b><span>' + (userParty[code] ? '꾹 눌러 순서 변경 · 별명·클리어는 자동 저장' : '아직 직접 정하지 않음 — 슬롯을 편집하거나 아래 추천에서 담으세요') + '</span></div>' +
    (!userParty[code] && hasSeed ? '<div class="hof-play-note">기존에 잡혀 있던 멤버는 아래 <b>추천 파티 구성 · 기존 멤버</b>에 있어요. 한 번에 담으려면 <b>이 ' + seedParty(code).length + '마리로 플레이 멤버 채우기</b>를 누르세요.</div>' : '') +
    '<div class="slots">' + slots + '</div>' +
    '<div id="hofCov">' + hofCovHTML(code) + '</div>' +
    recSectionHTML(code, rk, {note:true}) +
    '<div class="hof-foot"><button type="button" class="btn sm" data-act="hof-reset">엑셀 초기값으로 되돌리기</button><span class="small muted" style="margin-left:auto">수정하면 바로 저장돼요</span></div>' +
  '</div>' +
  '<div class="card memobox">' +
    '<b>리셋병 방지 메모</b><br>' +
    '· 도감작·리빙덱은 <b style="color:var(--ink)">기본 이름</b> — 나중에 후회 없음.<br>' +
    '· 스토리 파티 별명은 10년 뒤에도 안 민망한 것만. 고민되면 기본 이름 (작명가에게 가면 무료 무제한 수정 가능).<br>' +
    '· <b style="color:var(--ink)">TID 노가다 금지.</b> 1~6세대 5자리 하나 확률 1/65,536 — 처음 걸린 번호를 운명 번호로. 엑셀 기본 TID: R 10000 · 은 10000 · E 33333 · V 432001.' +
  '</div>';
}

let pickSlot = 0;
let pendingLoad = null;   // {g:버전코드, k:추천탭} — 덮어쓰기 확인 대기
function openSlotPicker(i, code){
  const c = code || ui.game;
  const sh = sheetOf(c);
  const v = VER_BY[c];
  const defaultScope = sh ? 'ver' : (v && v.group && v.group.gen ? ('gen:' + v.group.gen) : 'all');
  pickSlot = i; modalCtx = {type:'pick', i:i, code: c, q:'', scope: defaultScope}; renderPickModal();
}
function renderPickModal(){
  const code = (modalCtx && modalCtx.code) ? modalCtx.code : ui.game;
  const sh = sheetOf(code);
  const cur = playParty(code)[pickSlot] || {id:null, nick:'', shiny:false};
  const sc = modalCtx.scope || (sh ? 'ver' : 'all');
  const scopeChips = [];
  if(sh && ROWS[sh]){
    scopeChips.push('<button type="button" class="chip small' + (sc === 'ver' ? ' on' : '') + '" data-act="pick-scope" data-s="ver">이 버전 (' + ROWS[sh].length + ')</button>');
  }
  scopeChips.push('<button type="button" class="chip small' + (sc === 'all' ? ' on' : '') + '" data-act="pick-scope" data-s="all">전체</button>');
  for(let g = 1; g <= 9; g++){
    scopeChips.push('<button type="button" class="chip small' + (sc === ('gen:' + g) ? ' on' : '') + '" data-act="pick-scope" data-s="gen:' + g + '">' + g + '세대</button>');
  }
  const html = '<div class="mhandle"></div>' +
  '<div class="mhead"><div class="grow"><div class="pix muted small">' + esc(versionName(code)) + ' · 플레이 멤버 ' + (pickSlot + 1) + '번 슬롯</div><div class="mname" style="font-size:17px">포켓몬 선택</div></div>' +
    (cur.id ? '<button type="button" class="btn sm" data-act="slot-clear-modal" data-i="' + pickSlot + '">비우기</button>' : '') +
    '<button type="button" class="mclose-x" data-act="mclose" aria-label="닫기">×</button></div>' +
  '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
  '<input id="pickQ" type="search" inputmode="search" autocomplete="off" placeholder="이름·초성·번호 검색 (피카츄 / ㅍㅋㅊ / 25)" value="' + esc(modalCtx.q || '') + '"></div>' +
  '<div class="chips scroll" style="margin-top:6px">' + scopeChips.join('') + '</div>' +
  '<div class="count-line" id="pickCount"></div><div id="pickList"></div>' +
  '<div class="pick-foot"><button type="button" class="btn sm" data-act="goto-hof-game" data-g="' + code + '">' + esc(versionName(code)) + ' 명예의 전당에서 편집 →</button></div>';
  modalOpen(html, {cls:'pick-modal'});
  updatePickList();
}
function updatePickList(){
  const code = (modalCtx && modalCtx.code) ? modalCtx.code : ui.game;
  const sh = sheetOf(code);
  const sc = (modalCtx && modalCtx.scope) || (sh ? 'ver' : 'all');
  const q = String(modalCtx.q || '').trim().toLowerCase(); const qn = q.replace(/^#/, ''); const num = /^\d+$/.test(qn) ? parseInt(qn, 10) : null;
  const out = [];
  if(sc === 'ver' && sh && ROWS[sh]){
    const rows = ROWS[sh];
    for(let k = 0; k < rows.length; k++){
      const r = rows[k]; const d = DEXA[r.nat]; if(!d) continue;
      if(q){
        if(num !== null){ if(d.id !== num && r.local !== num) continue; }
        else if(!matchPokeQuery(d, q)) continue;
      }
      out.push({d:d, local:r.local, code:code});
    }
  } else {
    const genFilter = sc.indexOf('gen:') === 0 ? parseInt(sc.slice(4), 10) : null;
    for(let id = 1; id <= 1025; id++){
      const d = DEXA[id];
      if(genFilter && d.gen !== genFilter) continue;
      if(q){
        if(num !== null){ if(d.id !== num) continue; }
        else if(!matchPokeQuery(d, q)) continue;
      }
      out.push({d:d, local:null, code:code});
    }
  }
  const el = $('#pickList'); if(!el) return;
  el.innerHTML = out.map(function(item){
    const d = item.d;
    const vrfs = sc === 'ver' ? regFormsForVer(d.id, item.code) : [];
    const sp = vrfs.length ? regSpr(vrfs[0].idx, false, 40) : spr(d.id, false, 40);
    const numTxt = item.local !== null ? ('#' + String(item.local).padStart(3, '0') + ' · 전국 #' + d.id) : ('#' + String(d.id).padStart(4, '0'));
    const t1 = vrfs.length ? vrfs[0].t1 : d.t1;
    const t2 = vrfs.length ? vrfs[0].t2 : d.t2;
    const regTag = vrfs.length ? ' <span class="kbadge reg ' + esc(vrfs[0].region) + '">' + esc(vrfs[0].regionLabel) + '</span>' : '';
    return '<div class="learnrow" style="cursor:pointer" data-act="pick-species" data-id="' + d.id + '">' + sp +
      '<div class="grow"><span class="lname">' + esc(d.ko) + '</span>' + regTag + ' <span class="lnat">' + numTxt + '</span> <span class="typelist" style="vertical-align:middle">' + tpill(t1) + (t2 ? tpill(t2) : '') + '</span></div>' +
      '<span class="muted">›</span></div>';
  }).join('') || '<div class="empty">찾는 포켓몬이 없어요.</div>';
  const cnt = $('#pickCount');
  const scopeLabel = sc === 'ver' ? '이 버전' : (sc.indexOf('gen:') === 0 ? sc.slice(4) + '세대' : '전체');
  if(cnt) cnt.innerHTML = scopeLabel + ' <b>' + out.length + '</b>종 전체 표시' + (q ? ' (검색됨)' : '');
}

/* ───────── 비전기술 ───────── */
function hmCoverage(sheet, verCode){
  const g = HMD.games[sheet]; const moves = g.moves.map(function(mv){ return mv[0]; });
  const party = playParty(verCode || sheet).filter(function(p){ return p.id; });
  const cov = {}; moves.forEach(function(mv){ cov[mv] = []; });
  party.forEach(function(p){ moves.forEach(function(mv){ if(hmLearns(sheet, mv, p.id)) cov[mv].push(p.id); }); });
  const covered = moves.filter(function(mv){ return cov[mv].length > 0; });
  const missing = moves.filter(function(mv){ return cov[mv].length === 0; });
  return {moves:moves, cov:cov, covered:covered, missing:missing, party:party};
}
function hmMinCombo(code, missingMoves){
  if(!missingMoves.length) return [];
  const m = missingMoves.length; const full = (1 << m) - 1;
  const solve = function(rows){
    const bestByMask = new Map();
    rows.forEach(function(r){
      let mask = 0;
      for(let k = 0; k < m; k++){ if(hmLearns(code, missingMoves[k], r.nat)) mask |= (1 << k); }
      if(!mask) return;
      const prev = bestByMask.get(mask);
      if(prev == null || r.nat < prev) bestByMask.set(mask, r.nat);
    });
    const dp = new Array(1 << m).fill(null); dp[0] = [];
    bestByMask.forEach(function(pid, mask){
      for(let s = full; s >= 0; s--){
        if(dp[s] === null) continue;
        const ns = s | mask;
        const cand = dp[s].concat([pid]);
        if(dp[ns] === null || cand.length < dp[ns].length || (cand.length === dp[ns].length && cand.join(',') < dp[ns].join(','))) dp[ns] = cand;
      }
    });
    return dp[full] || [];
  };
  /* 전설·환상은 빼고 먼저 (실제로 데려갈 수 있는 일반 포켓몬 위주). 그래도 안 되면 전체로. */
  const normal = ROWS[code].filter(function(r){ return DEXA[r.nat].cls === '일반'; });
  const a = solve(normal); if(a.length) return a;
  return solve(ROWS[code]);
}
function hmHTML(){
  let code = ui.hmGame; if(!VER_BY[code] || !sheetOf(code)) code = 'HG';
  const sheet = sheetOf(code) || 'HG';
  const v = VER_BY[code]; const grp = v.group;
  const m = META_BY[sheet]; const hg = HMD.games[sheet];
  const gchips = REAL_GROUPS.map(function(gg){
    const on = gg.id === grp.id;
    return '<button type="button" class="chip small ' + (on ? 'on' : '') + '" data-act="hm-game" data-g="' + primaryOf(gg) + '">' + esc(gg.label) + '</button>';
  }).join('');
  const vers = grp.versions.length > 1 ? '<div class="chips hm-vers">' + grp.versions.map(function(vv){
    return '<button type="button" class="chip small ' + (vv.code === code ? 'on' : '') + '" data-act="hm-ver" data-g="' + vv.code + '">' + esc(vv.short) + '</button>';
  }).join('') + '</div>' : '';
  const chips = groupSelectHTML(REAL_GROUPS, grp.id, 'hm-group', '세대·작품 선택') + vers;

  if(!hg){
    return chips + '<div class="card"><div class="row"><span class="gbadge">' + BADGE[sheet] + '</span><h2 class="pix" style="font-size:16px">' + esc(v.name) + '</h2></div>' +
      '<div class="hm-summary" style="margin-top:8px">이 게임은 비전머신(HM)이 없어요.</div>' +
      '<div class="small muted">' + esc(HMD.noHM[sheet] || '') + '</div></div>';
  }

  const cov = hmCoverage(sheet, code);
  const combos = hmMinCombo(sheet, cov.missing);
  const g = hg;
  const moveChips = g.moves.map(function(mv){
    const on = cov.cov[mv[0]].length > 0; const sel = ui.hm.moves.indexOf(mv[0]) !== -1;
    return '<button type="button" class="hm-move ' + (on ? 'cov' : 'miss') + (sel ? ' sel' : '') + '" data-act="hm-move" data-mv="' + mv[0] + '" aria-pressed="' + sel + '"><span class="lab">' + esc(mv[2]) + '</span>' + esc(mv[1]) + ' ' + (on ? '✓' : '✕') + '</button>';
  }).join('');

  let comboHTML;
  if(cov.missing.length === 0){
    comboHTML = '<div class="hm-summary">현재 파티만으로 모든 필드 기술 커버! 추가 0마리.</div>';
  } else if(!combos.length){
    comboHTML = '<div class="small muted">빠진 기술을 배우는 포켓몬이 이 게임 도감 안에 없어요.</div>';
  } else {
    const partyFull = playFull(code);
    comboHTML = '<div class="hm-summary">빠진 기술 <b>' + cov.missing.length + '</b>개를 덮는 최소 <b>' + combos.length + '</b>마리 <span class="muted small">(이 게임 도감 안에서)</span></div><div class="combo">' +
      combos.map(function(pid){
        const learns = cov.missing.filter(function(mv){ return hmLearns(sheet, mv, pid); });
        const inParty = inPlay(code, pid);
        const d = DEXA[pid];
        return '<div class="combo-item">' + verSpr(pid, code, false, 56) +
          '<div class="grow"><div class="cname">' + esc(d.ko) + ' <span class="lnat">#' + String(pid).padStart(4, '0') + '</span></div>' +
          '<div class="mchips">' + learns.map(function(mv){ return '<span class="mchip on">' + esc(MOVEKO[mv]) + '</span>'; }).join('') + '</div></div>' +
          '<button type="button" class="add-btn" data-act="hm-add" data-g="' + code + '" data-id="' + pid + '"' + (inParty || partyFull ? ' disabled' : '') + '>' + (inParty ? '파티에 있음' : (partyFull ? '파티 가득' : '+ 파티')) + '</button></div>';
      }).join('') + '</div>';
  }

  const moveDetails = g.moves.map(function(mv){
    const ids = hg.learners[mv[0]] || [];
    const shown = ids.slice(0, 80);
    return '<details class="movedet"><summary><span class="lab">' + esc(mv[2]) + '</span><span class="nm">' + esc(mv[1]) + '</span><span class="muted small">' + ids.length + '종</span><span class="arrow">▸</span></summary>' +
      '<div class="mbody"><div class="wrap">' + shown.map(function(pid){ return '<button type="button" class="chip small" data-act="open-dex" data-id="' + pid + '">' + esc(DEXA[pid].ko) + '</button>'; }).join('') + '</div>' +
      (ids.length > shown.length ? '<div class="small muted" style="margin-top:6px">외 ' + (ids.length - shown.length) + '종 — 위 검색으로 찾아보세요.</div>' : '') + '</div></details>';
  }).join('');

  return chips +
  '<div class="card" style="margin-bottom:10px">' +
    '<div class="row"><span class="gbadge">' + BADGE[sheet] + '</span><h2 class="pix" style="font-size:16px">' + esc(v.name) + ' · 필수 필드 기술 ' + cov.moves.length + '개</h2></div>' +
    '<div class="small muted" style="margin-top:2px">기준 파티 = [' + esc(v.name) + '] 내 플레이 멤버 ' + cov.party.length + '마리 · 기술 칩을 누르면 아래 배우는 포켓몬이 걸러져요</div>' +
    '<div class="hm-moves">' + moveChips + '</div>' +
    '<div class="hm-summary">현재 파티 커버 <b>' + cov.covered.length + '/' + cov.moves.length + '</b>' +
      (cov.missing.length ? ' — 빠진 기술: <b style="color:var(--bad)">' + esc(cov.missing.map(function(x){ return MOVEKO[x]; }).join(', ')) + '</b>' : ' — 전부 커버!') + '</div>' +
    comboHTML +
    '<div class="small muted" style="margin-top:8px">' + esc(HMD.extra.note) + '</div>' +
  '</div>' +
  '<div class="card" style="margin-bottom:10px">' +
    '<div class="sec-h" style="margin-bottom:6px"><h2>포켓몬별 배우는 기술</h2><span class="sub">' + esc(m.name) + ' 도감 기준</span></div>' +
    '<div class="searchbox"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
    '<input id="hmQ" type="search" inputmode="search" autocomplete="off" placeholder="포켓몬 이름·번호 검색" value="' + esc(ui.hm.q) + '"></div>' +
    '<div class="count-line" id="hmCount"></div><div id="hmList"></div>' +
  '</div>' +
  '<div class="sec-h"><h2>기술별 배우는 포켓몬</h2><span class="sub">펼쳐서 보기</span></div>' + moveDetails;
}
function updateHmList(){
  const code = ui.hmGame; const sheet = sheetOf(code); const hg = sheet ? HMD.games[sheet] : null; if(!hg) return;
  const q = String(ui.hm.q || '').trim().toLowerCase(); const qn = q.replace(/^#/, ''); const num = /^\d+$/.test(qn) ? parseInt(qn, 10) : null;
  const sel = ui.hm.moves; const rows = ROWS[sheet]; const res = [];
  for(let j = 0; j < rows.length; j++){
    const r = rows[j];
    if(sel.length && !sel.every(function(mv){ return hmLearns(sheet, mv, r.nat); })) continue;
    if(q){
      const d = DEXA[r.nat];
      if(num !== null){ if(d.id !== num) continue; }
      else if(!matchPokeQuery(d, q)) continue;
    }
    res.push(r);
  }
  const shown = res.slice(0, 80); const full = playFull(code);
  const cnt = $('#hmCount'); const el = $('#hmList'); if(!el) return;
  cnt.innerHTML = '조건에 맞는 <b>' + res.length + '</b>종' + (res.length > shown.length ? ' (상위 80종 표시 — 검색으로 좁혀보세요)' : '') + (sel.length ? ' · 선택 기술: ' + esc(sel.map(function(x){ return MOVEKO[x]; }).join(', ')) : '');
  el.innerHTML = shown.map(function(r){
    const d = DEXA[r.nat]; const inParty = inPlay(code, r.nat);
    const chips = hg.moves.map(function(mv){ return '<span class="mchip ' + (hmLearns(sheet, mv[0], r.nat) ? 'on' : 'off') + '">' + esc(mv[1]) + '</span>'; }).join('');
    return '<div class="learnrow">' + verSpr(r.nat, code, false, 40) +
      '<div class="grow"><div><span class="lname">' + esc(d.ko) + '</span> <span class="lnat">#' + String(r.nat).padStart(4, '0') + '</span></div><div class="mchips">' + chips + '</div></div>' +
      '<button type="button" class="add-btn" data-act="hm-add" data-g="' + code + '" data-id="' + r.nat + '"' + (inParty || full ? ' disabled' : '') + '>' + (inParty ? '파티에 있음' : (full ? '가득' : '+ 파티')) + '</button></div>';
  }).join('') || '<div class="empty">조건에 맞는 포켓몬이 없어요.</div>';
}

/* ───────── 체크(뱅크 / 미스어블) ───────── */
function chkItemHTML(kind, it, tier, done){
  const due = it.due ? '<span class="badge due js-due" data-due="' + it.due + '">' + dueText(it.due) + '</span>' : '';
  const tag = (it.tag && it.tag !== it.cat) ? '<span class="badge">' + esc(it.tag) + '</span>' : '';
  return '<div class="chkitem' + (done ? ' done' : '') + '" data-act="chk-toggle" data-k="' + kind + '" data-id="' + it.id + '" role="checkbox" aria-checked="' + done + '" tabindex="0">' +
    '<span class="chkbox" aria-hidden="true">✓</span>' +
    '<div class="grow"><div class="ctitle">' + esc(it.title) + '</div>' +
      '<div class="cmeta">' + (tier ? '<span class="badge tier">' + tier + '순위</span>' : '') + (it.cat ? '<span class="badge cat">' + esc(it.cat) + '</span>' : '') + (it.badge ? '<span class="badge">' + esc(it.badge) + '</span>' : '') + tag + due + '</div>' +
      '<div class="cdetail">' + esc(it.detail) + '</div></div></div>';
}
function bankHTML(){
  const B = CHECKS.bank;
  const total = B.tiers.reduce(function(a, t){ return a + t.items.length; }, 0);
  const done = B.tiers.reduce(function(a, t){ return a + t.items.filter(function(it){ return bkState.has(it.id); }).length; }, 0);
  let h = '<div class="card bank-banner"><div><div class="big pix js-dday">' + esc(calcDdayText()) + '</div><small class="js-ddayclock pix muted">00:00:00</small></div>' +
    '<div class="grow"><b>포켓몬 뱅크 · 포켓무버 종료</b><div class="small muted">2027-02-26 12:00 KST</div>' +
    '<div class="small" style="margin-top:4px"><b>' + done + '/' + total + '</b> 체크</div>' +
    '<div class="bar" style="margin-top:4px"><i style="width:' + (total ? done / total * 100 : 0) + '%"></i></div></div></div>' +
    '<div class="small muted" style="margin:0 2px 8px">' + esc(B.intro) + '</div>';
  B.tiers.forEach(function(t){
    h += '<div class="tier-h"><h3>' + esc(t.title) + '</h3><span class="tsub">' + esc(t.sub || '') + '</span></div>';
    t.items.forEach(function(it){ h += chkItemHTML('bk', it, t.tier, bkState.has(it.id)); });
  });
  h += '<div class="card note-card" style="margin-top:12px"><h3>1~2월 수업 스케줄 현실</h3><ul>' + B.notes.schedule.map(function(x){ return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
  h += '<div class="card note-card" style="margin-top:10px"><h3>보유 3DS 4대</h3><div class="dev">' + B.notes.devices.map(function(d){
    return '<div><b>' + esc(d.name) + '</b><span class="dtag">' + esc(d.tag) + '</span><p>' + esc(d.detail) + '</p></div>';
  }).join('') + '</div></div>';
  h += '<div style="margin-top:10px">' + B.notes.corrections.map(function(x){ return '<div class="corr">※ ' + esc(x) + '</div>'; }).join('') + '</div>';
  return h;
}
function missHTML(){
  const u = ui.check; const groups = CHECKS.miss;
  const countOf = function(g){ return g.items.filter(function(it){ return msState.has(it.id); }).length; };
  const total = groups.reduce(function(a, g){ return a + g.items.length; }, 0);
  const done = groups.reduce(function(a, g){ return a + countOf(g); }, 0);
  let chips = '<div class="chips scroll"><button type="button" class="chip small ' + (u.mg === 'all' ? 'on' : '') + '" data-act="chk-mg" data-v="all">전체 <span class="cnt">' + done + '/' + total + '</span></button>';
  GCODES.forEach(function(code){
    const g = groups.find(function(x){ return x.g === code; }); if(!g) return;
    chips += '<button type="button" class="chip small ' + (u.mg === code ? 'on' : '') + '" data-act="chk-mg" data-v="' + code + '">' + esc(META_BY[code].name) + ' <span class="cnt">' + countOf(g) + '/' + g.items.length + '</span></button>';
  });
  chips += '</div>';
  const list = u.mg === 'all' ? groups : groups.filter(function(g){ return g.g === u.mg; });
  let body = '';
  list.forEach(function(g){
    if(u.mg === 'all'){
      body += '<div class="tier-h"><span class="gbadge sm">' + BADGE[g.g] + '</span><h3>' + esc(META_BY[g.g].name) + '</h3><span class="tsub">' + countOf(g) + '/' + g.items.length + ' 체크</span></div>';
    }
    g.items.forEach(function(it){ body += chkItemHTML('ms', it, 0, msState.has(it.id)); });
  });
  return chips + (body || '<div class="empty">항목이 없어요.</div>');
}
function eventHTML(){
  const f = ui.check.evf || 'all';
  const total = EVENTS.items.length;
  const done = EVENTS.items.filter(function(it){ return evState.has(it.id); }).length;
  const shinyN = EVENTS.items.filter(function(it){ return it.shiny; }).length;
  const list = EVENTS.items.filter(function(it){
    if(f === 'shiny' && !it.shiny) return false;
    if(f === 'todo' && evState.has(it.id)) return false;
    return true;
  });
  return '<div class="card" style="margin-bottom:10px">' +
    '<div class="row" style="margin-bottom:6px"><h2 class="pix" style="font-size:16px">' + esc(EVENTS.title) + '</h2><span class="right small muted">HOME 대피 <b>' + done + '/' + total + '</b></span></div>' +
    '<div class="bar" style="margin-bottom:6px"><i style="width:' + (total ? (done / total * 100).toFixed(1) : 0) + '%"></i></div>' +
    '<div class="small muted">' + esc(EVENTS.note) + '</div>' +
  '</div>' +
  '<div class="chips">' +
    '<button type="button" class="chip small ' + (f === 'all' ? 'on' : '') + '" data-act="ev-filter" data-v="all">전체 ' + total + '</button>' +
    '<button type="button" class="chip small ' + (f === 'shiny' ? 'on' : '') + '" data-act="ev-filter" data-v="shiny">✦ 이로치 ' + shinyN + '</button>' +
    '<button type="button" class="chip small ' + (f === 'todo' ? 'on' : '') + '" data-act="ev-filter" data-v="todo">미대피 ' + (total - done) + '</button>' +
  '</div>' +
  '<div class="ev-grid">' + (list.map(function(it){
    const d = evState.has(it.id);
    return '<div class="ev-card' + (it.shiny ? ' shiny' : '') + (d ? ' done' : '') + '" data-act="ev-toggle" data-id="' + it.id + '" role="checkbox" aria-checked="' + d + '" tabindex="0">' +
      '<div class="ev-top"><span class="ev-row">' + it.row + '행</span><span class="ev-chk">✓</span></div>' +
      spr(it.dex, it.shiny, 64) +
      '<div class="ev-name">' + (it.shiny ? '✦ ' : '') + esc(it.name) + '</div>' +
      '<div class="ev-sub">#' + String(it.dex).padStart(4, '0') + ' · ' + esc(it.memo) + '</div>' +
      '<span class="ev-tag">' + esc(it.tag) + '</span>' +
    '</div>';
  }).join('') || '<div class="empty" style="grid-column:1/-1">해당하는 포켓몬이 없어요.</div>') + '</div>';
}
function checkHTML(){
  const u = ui.check;
  const body = u.sub === 'event' ? eventHTML() : (u.sub === 'miss' ? missHTML() : bankHTML());
  return '<div class="subtabs">' +
    '<button type="button" class="subtab ' + (u.sub === 'bank' ? 'on' : '') + '" data-act="chk-sub" data-v="bank">뱅크 D-day</button>' +
    '<button type="button" class="subtab ' + (u.sub === 'event' ? 'on' : '') + '" data-act="chk-sub" data-v="event">배포 박스</button>' +
    '<button type="button" class="subtab ' + (u.sub === 'miss' ? 'on' : '') + '" data-act="chk-sub" data-v="miss">미스어블</button>' +
  '</div>' + body;
}

/* ───────── 백업 · 설정 ───────── */
let pendingImport = null;
function stateCounts(){
  const c = {gdex:0, dex:0, game:0, rf:0, hof:0, play:0, ms:0, bk:0, ev:0, badges:0};
  Storage.keys().forEach(function(k){
    if(k.indexOf('pk.gd.') === 0) c.gdex++;
    else if(k.indexOf('pk.d.') === 0) c.dex++;
    else if(k.indexOf('pk.g.') === 0) c.game++;
    else if(k.indexOf('pk.rf.') === 0) c.rf++;
    else if(k.indexOf('pk.hof.') === 0){ c.hof++; const code = k.slice(7); if(userParty[code]) c.play++; }
    else if(k.indexOf('pk.ms.') === 0) c.ms++;
    else if(k.indexOf('pk.bk.') === 0) c.bk++;
    else if(k.indexOf('pk.ev.') === 0) c.ev++;
    else if(k.indexOf('pk.badges.') === 0) c.badges++;
  });
  return c;
}
/* 예전 백업(pk.d.* · pk.g.*)을 v21 세대별 기록(pk.gd.*)으로 합치기 — 이미 세대 기록이 있는 기기에 예전 스냅샷을 불러올 때 */
function mergeLegacySnapshot(map){
  let touched = 0;
  Object.keys(map).forEach(function(k){
    const v = map[k]; if(typeof v !== 'string') return; let m;
    if((m = /^pk\.d\.(\d+)$/.exec(k))){
      const id = +m[1]; const b = parseInt(v, 10) || 0;
      if(!DEXA[id] || !b) return;
      const g = DEXA[id].gen; writeGenDex(g, id, genBits(g, id) | b); touched++;
    } else if((m = /^pk\.g\.([A-Za-z]+)\.(\d+)$/.exec(k))){
      const code = m[1], c = +m[2]; if(!META_BY[code] || !ROWS[code]) return;
      const rows = ROWS[code]; const g = META_BY[code].gen;
      for(let i = 0; i < v.length && c * CHUNK + i < rows.length; i++){
        const d = parseInt(v[i], 10); if(!d) continue;
        const nat = rows[c * CHUNK + i].nat; writeGenDex(g, nat, genBits(g, nat) | d); touched++;
      }
    }
  });
  return touched;
}
/* 스냅샷({pk.* 키: 문자열값})을 로컬에 합친다 — 가져오기·클라우드 동기화 공용. 반환값: 반영한 키 수 */
function importSnapshot(map, opts){
  opts = opts || {};
  if(!map || typeof map !== 'object') return 0;
  let n = 0;
  Object.keys(map).forEach(function(k){
    if(!Storage.validKey(k) || typeof map[k] !== 'string') return;
    try{ localStorage.setItem(k, map[k]); n++; }catch(e){}
  });
  const keys = Object.keys(map);
  const hasGd = keys.some(function(k){ return k.indexOf('pk.gd.') === 0; });
  const hasLegacy = keys.some(function(k){ return k.indexOf('pk.d.') === 0 || k.indexOf('pk.g.') === 0; });
  if(n && hasLegacy && !hasGd && genDexHasKeys()) mergeLegacySnapshot(map);
  if(n){ initState(); recompute(); }
  return n;
}
function openBackup(){ pendingImport = null; modalCtx = {type:'backup'}; renderBackup(); }
function renderBackup(){
  const c = stateCounts();
  const html = '<div class="mhandle"></div>' +
  '<div class="mhead"><div class="grow"><div class="mname pix" style="font-size:18px">백업 · 설정</div>' +
    '<div class="small muted">체크 기록을 JSON으로 내보내고 불러올 수 있어요. GitHub Pages(sdhokor/sdhokor.github.io)로 옮겨도 같은 JSON 그대로 이식됩니다.</div></div>' +
    '<button type="button" class="mclose-x" data-act="mclose" aria-label="닫기">×</button></div>' +
  '<div class="bk-sec"><h4>진행률 JSON</h4>' +
    '<div class="small" style="margin-bottom:8px">세대별 전국도감 ' + c.gdex + '개 항목 · 리전폼 ' + c.rf + ' · 명예의 전당 ' + c.hof + '(플레이 멤버 ' + c.play + ') · 배지 ' + c.badges + '버전 · 배포 HOME ' + c.ev + ' · 미스어블 ' + c.ms + ' · 뱅크 ' + c.bk + (c.dex || c.game ? ' · 예전 기록 키 보존(pk.d ' + c.dex + ' · pk.g ' + c.game + '블록)' : '') + '</div>' +
    '<div class="row" style="gap:8px;flex-wrap:wrap">' +
      '<button type="button" class="btn primary" data-act="export-json">JSON 내보내기</button>' +
      '<label class="btn file-label">JSON 불러오기<input type="file" id="impFile" accept=".json,application/json"></label>' +
    '</div>' +
    '<div class="small muted" style="margin-top:6px">내보내면 파일로 저장/공유 시트가 열려요. 불러오기는 지금 값을 덮어써요.</div>' +
    (pendingImport ? '<div class="bk-sec" style="margin-top:8px;border-color:var(--warn)"><div class="small"><b>' + Object.keys(pendingImport.valid).length + '개 항목</b>을 불러와 지금 기록에 덮어쓸까요?' + (pendingImport.invalid ? ' (허용되지 않는 키 ' + pendingImport.invalid + '개 무시)' : '') + '</div>' +
      '<div class="row" style="margin-top:6px;gap:8px"><button type="button" class="btn sm primary" data-act="import-apply">적용</button><button type="button" class="btn sm" data-act="import-cancel">취소</button></div></div>' : '') +
  '</div>' +
  '<div class="bk-sec"><h4>리셋병 방지 메모</h4><div class="small" style="line-height:1.6">' +
    '· <b>도감작·리빙덱은 기본 이름</b> — 안 질리고 검색·정리 깔끔, 나중에 후회 없음.<br>' +
    '· <b>스토리 파티 별명</b>은 10년 뒤에도 안 민망한 고전·신화·테마급만. 고민되면 기본 이름. (작명가에게 가면 무료 무제한 수정 가능 — 별명 때문에 세이브 리셋할 필요 0%)<br>' +
    '· <b>TID 노가다 금지</b> — 1~6세대에서 원하는 5자리 하나 확률 1/65,536. 처음 걸린 번호를 내 운명 번호로. 엑셀 TID: R 10000 · 은 10000 · E 33333 · V 432001.' +
  '</div></div>' +
  '<div class="bk-sec"><h4>저장 · 동기화</h4><div class="small" style="line-height:1.6">' +
    '저장 위치: 이 브라우저의 localStorage <b>pk.*</b> 키 · 화면 상태는 sessionStorage pk.ui<br>' +
    '<span class="small muted">' + esc(STORAGE_KEYS.gdex) + '<br>' + esc(STORAGE_KEYS.hof) + '<br>' + esc(STORAGE_KEYS.badges) + '<br>' + esc(STORAGE_KEYS.miss) + ' · ' + esc(STORAGE_KEYS.bank) + ' · ' + esc(STORAGE_KEYS.event) + '<br>' + esc(STORAGE_KEYS.dex) + '<br>' + esc(STORAGE_KEYS.game) + '</span><br>' +
    '클라우드 동기화: ' + esc(syncStatusText()) + '<br>' +
    '<span class="small muted">배포: GitHub Pages ' + esc((window.PK_CONFIG && window.PK_CONFIG.pagesUrl) || 'https://sdhokor.github.io/pokedex/') + ' (' + esc((window.PK_CONFIG && window.PK_CONFIG.repo) || 'sdhokor/sdhokor.github.io') + ') · 동기화 어댑터는 sync.js 참고</span>' +
  '</div></div>' +
  '<div class="bk-sec"><h4>클라우드 동기화 · GitHub 비밀 Gist</h4>' + gistSyncHTML() + '</div>' +
  '<div class="bk-sec"><h4>로그인 · 보호</h4>' + googleSettingsHTML() + '</div>' +
  '<div class="bk-sec"><h4>데이터 · 출처</h4><div class="small muted" style="line-height:1.6">' +
    '· 원본: pokemon project.xlsm (Google Drive 정본 · 2026-08-17 수정)의 대시보드·명예의 전당·전국도감 1,025·18게임 시트 전체를 옮겼어요. 원본 엑셀은 건드리지 않음.<br>' +
    '· 스프라이트: PokeAPI/sprites (pokemon/{id}.png · shiny/{id}.png) 1,025 × 2 = 2,050장(96×96)을 세대별 WebP 아틀라스 18장으로 묶음. pkmnquiz.com도 같은 PokeAPI/pokesprite 계열 스프라이트를 쓰는 것을 확인. 1~7세대(1~905)는 96×96 도트, 8·9세대 일부(906~1025)는 PokeAPI가 제공하는 96×96 렌더.<br>' +
    '· 비전기술: PokeAPI 버전그룹 machine 데이터(2026-12-23 조회). 같은 세대 일부 버전(에메랄드/리프그린 등)은 학습 목록이 같게 나올 수 있음. HG 박치기는 HGSS 기술가르침 기준, BDSP는 Pokétch 필드기술 8종.<br>' +
    '· 미스어블·뱅크: 2026-12-21 교차 확인 문서(Bulbapedia·Serebii·공식 공지) 반영. 브다(BD)는 원작 DP 기준 추정, 아르세우스·바이올렛·Z-A는 공개 야생 데이터가 없어 출현 장소가 비어 있음.<br>' +
    '· 버전 로고: ' + esc(VERSIONS.attribution || '') + '<br>' +
    '· 작품 정보: ' + esc(WIKI.source || '한국어 포켓몬 위키') + ' — 버전별 발매일·기종·지방·특징·스타팅/팁 (data/wiki_meta.js).<br>' +
    '· 버전 분리: 2026-12-30 — 39개 버전 슬롯(리메이크·후속작·울트라·레전즈 별도 묶음) + 10세대 미출시 자리. 묶음 안 1개 버전만 클리어해도 묶음 완료 ✓. 추천 파티(정석·컨셉·약체)는 해당 묶음 도감 시트에 수록된 종만 사용.' +
    ' · 배지 마크: PokeAPI/sprites 공식 배지 아이콘(1~60 · 70~77)을 WebP로 번들, 알로라 섬 스탬프·히스이 왕과 여왕은 대체 SVG. 배지 체크는 pk.badges.<버전코드>에 저장.' +
    ' · 플레이 멤버(내가 직접 고른 6마리)와 오늘 추천 멤버(기존 시드 + 추천 구성) 분리.' +
  '</div></div>';
  modalOpen(html);
}
function exportJson(){
  const keys = Storage.snapshot();
  const cfg = window.PK_CONFIG || {};
  const payload = {app:'pokemon-dex', appId:cfg.appId || 'pokemon-dex', repo:cfg.repo || 'sdhokor/sdhokor.github.io', name:'pokemon-dex', schemaVersion:cfg.schemaVersion || 2, version:2, exportedAt:new Date().toISOString(), keys:keys};
  const blob = new Blob([JSON.stringify(payload, null, 1)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const d = new Date(); const stamp = '' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
  const a = document.createElement('a'); a.href = url; a.download = 'pokemon-dex-backup-' + stamp + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
  toast('JSON 백업 내보내기 — ' + Object.keys(keys).length + '개 항목');
}
function handleImportFile(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = function(){
    try{
      const obj = JSON.parse(reader.result);
      const src = (obj && obj.keys && typeof obj.keys === 'object') ? obj.keys : (obj && typeof obj === 'object' ? obj : null);
      if(!src) throw new Error('bad');
      const valid = {}; let invalid = 0;
      Object.keys(src).forEach(function(k){
        if(Storage.validKey(k) && typeof src[k] === 'string') valid[k] = src[k]; else invalid++;
      });
      pendingImport = {valid:valid, invalid:invalid};
      renderBackup();
    }catch(e){ toast('JSON을 읽을 수 없어요'); }
  };
  reader.readAsText(file);
}

/* ───────── 렌더 ───────── */
let lastTab = null;
function animateCount(el, target, ms){
  if(!el || isNaN(target) || target <= 0) return;
  if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches){ el.textContent = String(target); return; }
  const start = performance.now();
  const dur = ms || 620;
  function step(now){
    const t = Math.min(1, (now - start) / dur);
    const e = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(target * e));
    if(t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}
function renderApp(){
  if(!VER_BY[ui.game]) ui.game = 'R';
  if(!VER_BY[ui.hmGame] || !sheetOf(ui.hmGame)) ui.hmGame = 'HG';
  recompute();
  updateHeader();
  const v = $('#view');
  const changed = (lastTab !== ui.tab);
  lastTab = ui.tab;
  if(ui.tab === 'dex'){ v.innerHTML = dexHTML(); updateDexList(); }
  else if(ui.tab === 'ver'){ v.innerHTML = verHTML(); updateVerList(); }
  else if(ui.tab === 'hof'){ v.innerHTML = hofHTML(); }
  else if(ui.tab === 'hm'){ v.innerHTML = hmHTML(); updateHmList(); }
  else if(ui.tab === 'check'){ v.innerHTML = checkHTML(); }
  else { ui.tab = 'home'; v.innerHTML = homeHTML(); }
  if(changed){
    v.classList.remove('view-enter');
    void v.offsetWidth;
    v.classList.add('view-enter');
    if(ui.tab === 'home'){
      const ng = nineGenProgress();
      const big = v.querySelector('.hero .big');
      if(big && ng.pct > 0){
        if(!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)){
          const start = performance.now();
          (function step(now){
            const t = Math.min(1, (now - start) / 650);
            const e = 1 - Math.pow(1 - t, 3);
            big.textContent = fmtPct(ng.pct * e);
            if(t < 1) requestAnimationFrame(step);
          })(start);
        }
      }
      const stats = v.querySelectorAll('.hero-stats b');
      if(stats[2]) animateCount(stats[2], derived.dc, 620);
      if(stats[3]) animateCount(stats[3], derived.ds, 620);
    }
  }
  $$('#tabbar .tab').forEach(function(b){ b.classList.toggle('on', b.dataset.tab === ui.tab); });
  const onChip = v.querySelector('.chips.scroll .chip.on');
  if(onChip && onChip.parentElement && onChip.parentElement.clientWidth){ const box = onChip.parentElement; box.scrollLeft = Math.max(0, onChip.offsetLeft - (box.clientWidth - onChip.offsetWidth) / 2); }
  tickDday();
  syncTopbarH();
}
function setTab(tab){
  ui.tab = tab; saveUi(); renderApp(); window.scrollTo(0, 0);
}
function refreshModalIfOpen(){
  if(!modalCtx) return;
  const mEl = $('#modalRoot .modal'); const st = mEl ? mEl.scrollTop : 0;
  if(modalCtx.type === 'dex') renderDexModal();
  else if(modalCtx.type === 'row') renderRowModal();
  else return;
  const m2 = $('#modalRoot .modal'); if(m2) m2.scrollTop = st;
}

/* ───────── 이벤트 ───────── */
let lastChkTap = { key:'', at:0 };   /* v22: 체크리스트 더블탭 방지용 — 마지막으로 누른 항목과 시각 */
document.addEventListener('click', function(e){
  const ggBtn = (e.target && e.target.closest) ? e.target.closest('#lockRoot [data-gg]') : null;
  if(ggBtn){ GoogleGate.action(ggBtn.dataset.gg); return; }
  if(e.target && e.target.closest && e.target.closest('input,select,textarea,label')) return;
  const t = e.target.closest ? e.target.closest('[data-act]') : null;
  if(!t) return;
  const act = t.dataset.act;
  switch(act){
    case 'mback':
      if(!e.target.closest('.modal')) closeModal();
      return;
    case 'mclose': closeModal(); return;
    case 'goto': setTab(t.dataset.tab); return;
    case 'goto-check':
      ui.tab = 'check'; if(t.dataset.sub) ui.check.sub = t.dataset.sub; saveUi(); renderApp(); window.scrollTo(0, 0); return;
    case 'goto-game':
      ui.game = t.dataset.g; ui.tab = 'ver'; pendingLoad = null;
      ui.ver = {q:'', kind:'', uncaught:false, shiny:false}; saveUi(); renderApp(); window.scrollTo(0, 0); return;
    case 'goto-group': {
      const gg = groupById(t.dataset.g); if(!gg) return;
      ui.game = primaryOf(gg); ui.tab = 'ver'; pendingLoad = null;
      ui.ver = {q:'', kind:'', uncaught:false, shiny:false}; saveUi(); renderApp(); window.scrollTo(0, 0); return;
    }
    case 'pick-group': {
      const gg = groupById(t.dataset.g); if(!gg) return;
      ui.game = primaryOf(gg); pendingLoad = null;
      ui.ver = {q:'', kind:'', uncaught:false, shiny:false}; saveUi(); renderApp(); return;
    }
    case 'goto-hof-game': {
      if(t.dataset.g && VER_BY[t.dataset.g]) ui.game = t.dataset.g;
      if(modalCtx) closeModal();
      ui.tab = 'hof'; pendingLoad = null; saveUi(); renderApp(); window.scrollTo(0, 0); return;
    }
    case 'home-ver': {
      const g = t.dataset.g;
      if(VER_BY[g] && ui.game !== g){ ui.game = g; pendingLoad = null; saveUi(); renderApp(); }
      return;
    }
    case 'home-slot': {
      const g = t.dataset.g || ui.game;
      openSlotPicker(+t.dataset.i, VER_BY[g] ? g : ui.game);
      return;
    }
    case 'home-mon-info': {
      const g = (t.dataset.g && VER_BY[t.dataset.g]) ? t.dataset.g : ui.game;
      const p = playParty(g)[+t.dataset.i];
      if(p && p.id && DEXA[p.id]) openDexModal(p.id, !!p.shiny, {vcode:g, gen: genOfVersion(g)});
      return;
    }
    case 'home-rec-tab': {
      ui.homeRec = t.dataset.k || 'classic'; pendingLoad = null;
      saveUi(); renderApp(); return;
    }
    case 'badge-toggle': {
      const code = (t.dataset.g && VER_BY[t.dataset.g]) ? t.dataset.g : ui.game;
      const set = badgeSetOf(code); if(!set) return;
      const id = t.dataset.id;
      const item = set.items.filter(function(x){ return x.id === id; })[0]; if(!item) return;
      if(!badgeState[code]) badgeState[code] = new Set();
      const st = badgeState[code];
      const before = st.has(id);
      if(before) st.delete(id); else st.add(id);
      saveBadges(code);
      const on = !before;
      t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on));
      t.setAttribute('aria-label', item.ko + (on ? ' 획득' : ' 미획득'));
      if(on){ t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); if(navigator.vibrate) try{ navigator.vibrate(12); }catch(_){} }
      updateBadgeCounts(code);
      toastUndo(item.ko + (on ? ' 획득 ✓' : ' 획득 해제'), function(){
        if(!badgeState[code] || badgeState[code].has(id) === before) return;
        if(before) badgeState[code].add(id); else badgeState[code].delete(id);
        saveBadges(code); renderApp();
      });
      return;
    }
    case 'goto-hm-game':
      if(VER_BY[t.dataset.g] && sheetOf(t.dataset.g)) ui.hmGame = t.dataset.g;
      ui.tab = 'hm'; ui.hm = {q:'', moves:[]}; saveUi(); renderApp(); window.scrollTo(0, 0); return;

    /* 도감 */
    case 'goto-dex-gen':
      ui.dex.gen = String(t.dataset.v || '1');
      ui.tab = 'dex';
      saveUi(); renderApp(); window.scrollTo(0, 0); return;
    case 'dex-gen': ui.dex.gen = t.dataset.v; saveUi(); renderApp(); window.scrollTo(0, 0); return;
    case 'dex-view': {
      const v = t.dataset.v === 'list' ? 'list' : 'grid';
      if(ui.dex.view !== v){ ui.dex.view = v; saveUi(); renderApp(); }
      return;
    }
    case 'dex-uncaught': ui.dex.uncaught = !ui.dex.uncaught; saveUi(); renderApp(); return;
    case 'dex-regional': ui.dex.regional = !ui.dex.regional; saveUi(); renderApp(); return;
    case 'dex-reset':
      ui.dex.q = ''; ui.dex.type = ''; ui.dex.uncaught = false; ui.dex.regional = false; ui.dex.sort = 'num';
      saveUi(); renderApp(); toast('도감 필터를 초기화했어요'); return;
    case 'reg-caught': {
      const rk = t.dataset.key; if(!rk) return;
      const rf = REG_BY_KEY[rk];
      const before = regCaught(rk); const on = !before;
      setRegCaught(rk, on);
      t.classList.toggle('on', on); t.setAttribute('aria-pressed', on); t.innerHTML = pokeballSvg(on, 20);
      const rcard = t.closest('.reg-card'); if(rcard) rcard.classList.toggle('caught', on);
      if(on) FX.catchCheck(rcard || t, e, rf ? [TCOL[rf.t1], rf.t2 ? TCOL[rf.t2] : null] : [], false);
      toastUndo(((rf ? DEXA[rf.id].ko + ' ' + rf.form : rk) + (on ? ' 포획됨' : ' 포획 해제됨')), function(){
        setRegCaught(rk, before);
        refreshModalIfOpen();
      });
      return;
    }
    case 'pick-scope': {
      if(modalCtx && modalCtx.type === 'pick'){
        modalCtx.scope = t.dataset.s || 'all';
        const chips = document.querySelectorAll('[data-act="pick-scope"]');
        chips.forEach(function(el){ el.classList.toggle('on', el.dataset.s === modalCtx.scope); });
        updatePickList();
      }
      return;
    }
    case 'dex-quick-caught': {
      const id = +t.dataset.id; const g = +t.dataset.gen || curDexGen();
      const before = genCaught(g, id);
      const msBefore = milestoneSnapshot();
      toggleGenDexBit(g, id, 1); recompute();
      const nowCaught = genCaught(g, id);
      updateHeader();
      refreshDexAfterToggle(id, g);
      if(nowCaught){
        const cardEl = document.querySelector('#dexList [data-id="' + id + '"]') || t.closest('.dexcard, .dexrow') || t;
        FX.catchCheck(cardEl, e, dexTypeColors(id, GEN_INFO[g] ? GEN_INFO[g].vcode : ''), false);
      }
      toastUndo(g + '세대 도감 #' + pad4(id) + ' ' + DEXA[id].ko + (nowCaught ? ' 포획됨' : ' 포획 해제됨'), function(){
        if(genCaught(g, id) === before) return;
        toggleGenDexBit(g, id, 1); recompute(); updateHeader(); refreshDexAfterToggle(id, g);
      });
      if(nowCaught) celebrateMilestones(msBefore);
      return;
    }
    case 'dex-open': {
      const id = +t.dataset.id; const prev = modalCtx; const opts = {};
      if(prev && prev.type === 'row'){ opts.vcode = prev.code; opts.gen = genOfVersion(prev.code); }
      else if(prev && prev.type === 'dex'){ opts.vcode = prev.vcode || ''; opts.gen = prev.gen || 0; }
      else if(t.dataset.gen){ opts.gen = +t.dataset.gen; opts.vcode = GEN_INFO[opts.gen] ? GEN_INFO[opts.gen].vcode : ''; }
      else { opts.gen = curDexGen(); opts.vcode = GEN_INFO[opts.gen] ? GEN_INFO[opts.gen].vcode : ''; }
      closeModal(); openDexModal(id, false, opts); return;
    }
    case 'dex-nav': {
      const nid = +t.dataset.id;
      if(nid >= 1 && nid <= 1025 && modalCtx && modalCtx.type === 'dex'){
        const dir = nid > modalCtx.id ? 1 : -1;
        modalCtx.id = nid; renderDexModal(dir);
      }
      return;
    }
    case 'row-nav': {
      const code = t.dataset.g; const ni = +t.dataset.i; const rowSheet = sheetOf(code) || code;
      if(ROWS[rowSheet] && ni >= 0 && ni < ROWS[rowSheet].length && modalCtx && modalCtx.type === 'row'){
        const dir = ni > modalCtx.i ? 1 : -1;
        modalCtx.i = ni; renderRowModal(dir);
      }
      return;
    }
    case 'modal-shiny': if(modalCtx){ modalCtx.shiny = !modalCtx.shiny; refreshModalIfOpen(); } return;
    case 'dex-caught': {
      const id = +t.dataset.id;
      const g = (modalCtx && modalCtx.type === 'dex') ? (modalCtx.gen || DEXA[id].gen) : genOfSpecies(id);
      const vcode = (modalCtx && modalCtx.vcode) ? modalCtx.vcode : (GEN_INFO[g] ? GEN_INFO[g].vcode : '');
      const before = genCaught(g, id);
      const msBefore = milestoneSnapshot();
      toggleGenDexBit(g, id, 1); recompute();
      const nowC = genCaught(g, id);
      updateHeader(); refreshDexAfterToggle(id, g); refreshModalIfOpen();
      if(nowC){
        const col = document.querySelector('#modalRoot .spr-col:not(.shiny)') || t;
        FX.catchCheck(col, e, dexTypeColors(id, vcode), false);
      }
      toastUndo(g + '세대 도감 #' + pad4(id) + ' ' + DEXA[id].ko + (nowC ? ' 포획됨' : ' 포획 해제됨'), function(){
        if(genCaught(g, id) === before) return;
        toggleGenDexBit(g, id, 1); recompute(); updateHeader(); refreshDexAfterToggle(id, g); refreshModalIfOpen();
      });
      if(nowC) celebrateMilestones(msBefore);
      return;
    }
    case 'dex-shiny-t': {
      const id = +t.dataset.id;
      const g = (modalCtx && modalCtx.type === 'dex') ? (modalCtx.gen || DEXA[id].gen) : genOfSpecies(id);
      const before = genShiny(g, id);
      toggleGenDexBit(g, id, 2); recompute(); updateHeader(); renderApp(); refreshModalIfOpen();
      if(genShiny(g, id)){
        const col = document.querySelector('#modalRoot .spr-col.shiny') || t;
        FX.catchCheck(col, e, null, true);
      }
      toastUndo(g + '세대 도감 #' + pad4(id) + ' ' + DEXA[id].ko + ' 이로치 ' + (genShiny(g, id) ? '포획됨' : '포획 해제됨'), function(){
        if(genShiny(g, id) === before) return;
        toggleGenDexBit(g, id, 2); recompute(); updateHeader(); renderApp(); refreshModalIfOpen();
      });
      return;
    }
    case 'go-ver-row': {
      const code = t.dataset.g; const id = +t.dataset.id; const d = DEXA[id];
      ui.game = code; ui.tab = 'ver'; ui.ver = {q:d.ko, kind:'', uncaught:false, shiny:false}; saveUi(); closeModal(); renderApp(); window.scrollTo(0, 0); return;
    }

    /* 버전 */
    case 'pick-game':
      if(ui.game !== t.dataset.g){ ui.game = t.dataset.g; pendingLoad = null; ui.ver = {q:'', kind:'', uncaught:false, shiny:false}; saveUi(); renderApp(); if(ui.tab === 'ver') window.scrollTo(0, 0); }
      return;
    case 'rec-tab': ui.rec = t.dataset.k; pendingLoad = null; saveUi(); renderApp(); return;
    case 'rec-add': {
      const g = (t.dataset.g && VER_BY[t.dataset.g]) ? t.dataset.g : ui.game;
      if(addToParty(g, +t.dataset.id)){ renderApp(); }
      return;
    }
    case 'rec-load': {
      const g = (t.dataset.g && VER_BY[t.dataset.g]) ? t.dataset.g : ui.game;
      const k = t.dataset.k || ui.rec || 'classic';
      if(!recGet(g, k)) return;
      if(playParty(g).some(function(p){ return p.id; })){ pendingLoad = {g:g, k:k}; renderApp(); }
      else { applyRecParty(g, k); renderApp(); }
      return;
    }
    case 'rec-load-confirm': if(pendingLoad){ applyRecParty(pendingLoad.g, pendingLoad.k); renderApp(); } return;
    case 'rec-load-cancel': pendingLoad = null; renderApp(); return;
    case 'ver-uncaught': ui.ver.uncaught = !ui.ver.uncaught; saveUi(); renderApp(); return;
    case 'ver-shiny': ui.ver.shiny = !ui.ver.shiny; saveUi(); renderApp(); return;
    case 'row-open': openRowModal(t.dataset.g, +t.dataset.i); return;
    case 'g-caught': {
      const code = sheetOf(t.dataset.g) || t.dataset.g, i = +t.dataset.i;
      const before = !!(gameState[code][i] & 1); const on = !before;
      const msBefore = milestoneSnapshot();
      setGameBit(code, i, 1, on); recompute();
      const rowEl = t.closest('.vrow');
      if(rowEl){
        rowEl.classList.toggle('caught', on);
        rowEl.classList.toggle('uncaught', !on);
        const btn = rowEl.querySelector('.tgl.ball-tgl');
        if(btn){ btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); btn.innerHTML = pokeballSvg(on, 22); }
      }
      updateHeader();
      if(ui.ver.uncaught && on) updateVerList(); else updateVerCount();
      if(on){
        const fresh = document.querySelector('#verList .vrow[data-row-i="' + i + '"]') || rowEl || t;
        FX.catchCheck(fresh, e, dexTypeColors(ROWS[code][i].nat, code), false);
      }
      const nm = DEXA[ROWS[code][i].nat].ko;
      toastUndo(nm + (on ? ' 포획됨' : ' 포획 해제됨'), function(){
        if(!!(gameState[code][i] & 1) !== before){ setGameBit(code, i, 1, before); recompute(); }
        updateHeader();
        if(ui.tab === 'ver') updateVerList(); else updateVerCount();
        if(modalCtx && modalCtx.type === 'row') refreshModalIfOpen();
      });
      if(on) celebrateMilestones(msBefore);
      return;
    }
    case 'g-shiny': {
      const code = sheetOf(t.dataset.g) || t.dataset.g, i = +t.dataset.i;
      const before = !!(gameState[code][i] & 2); const on = !before;
      setGameBit(code, i, 2, on); recompute();
      const rowEl = t.closest('.vrow');
      if(rowEl){
        const btn = rowEl.querySelector('.tgl.shiny');
        if(btn){ btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); }
      }
      updateHeader();
      if(ui.ver.shiny && !on) updateVerList(); else updateVerCount();
      if(on){
        const fresh = document.querySelector('#verList .vrow[data-row-i="' + i + '"]') || rowEl || t;
        FX.catchCheck(fresh, e, null, true);
      }
      const nm = DEXA[ROWS[code][i].nat].ko;
      toastUndo(nm + ' 이로치 ' + (on ? '포획됨' : '포획 해제됨'), function(){
        if(!!(gameState[code][i] & 2) !== before){ setGameBit(code, i, 2, before); recompute(); }
        updateHeader();
        if(ui.tab === 'ver') updateVerList(); else updateVerCount();
        if(modalCtx && modalCtx.type === 'row') refreshModalIfOpen();
      });
      return;
    }
    case 'g-evolve': {
      const code = sheetOf(t.dataset.g) || t.dataset.g, i = +t.dataset.i, nextNat = +t.dataset.next;
      const targetRow = ROW_BY_NAT[code] && ROW_BY_NAT[code].get(nextNat);
      if(!targetRow) return;
      const tgtBefore = !!(gameState[code][targetRow.i] & 1);
      const msBefore = milestoneSnapshot();
      setGameBit(code, targetRow.i, 1, true); recompute();
      const tgtEl = document.querySelector('.vrow[data-row-i="' + targetRow.i + '"]');
      if(tgtEl){
        tgtEl.classList.add('caught', 'just-caught');
        tgtEl.classList.remove('uncaught');
        const btn = tgtEl.querySelector('.tgl.ball-tgl');
        if(btn){ btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true'); btn.innerHTML = pokeballSvg(true, 22); }
      }
      updateHeader(); updateVerCount();
      if(!tgtBefore){
        const fresh = document.querySelector('#verList .vrow[data-row-i="' + targetRow.i + '"]') || tgtEl || t;
        FX.catchCheck(fresh, e, dexTypeColors(nextNat, code), false);
      }
      const curNat = ROWS[code][i].nat;
      toastUndo(DEXA[curNat].ko + ' → ' + DEXA[nextNat].ko + ' 진화 포획됨', function(){
        if(!!(gameState[code][targetRow.i] & 1) !== tgtBefore){ setGameBit(code, targetRow.i, 1, tgtBefore); recompute(); }
        updateHeader(); if(ui.tab === 'ver') updateVerList(); else updateVerCount();
      });
      if(!tgtBefore) celebrateMilestones(msBefore);
      return;
    }
    case 'row-caught': {
      const code = sheetOf(t.dataset.g) || t.dataset.g, i = +t.dataset.i;
      const before = !!(gameState[code][i] & 1); const on = !before;
      const msBefore = milestoneSnapshot();
      setGameBit(code, i, 1, on); recompute();
      const rowEl = document.querySelector('.vrow[data-row-i="' + i + '"]');
      if(rowEl){
        rowEl.classList.toggle('caught', on);
        rowEl.classList.toggle('uncaught', !on);
        const btn = rowEl.querySelector('.tgl:not(.shiny):not(.evo-btn)');
        if(btn){ btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on); btn.innerHTML = pokeballSvg(on, 22); }
      }
      updateHeader(); updateVerCount(); refreshModalIfOpen();
      if(on){
        const col = document.querySelector('#modalRoot .spr-col:not(.shiny)') || t;
        FX.catchCheck(col, e, dexTypeColors(ROWS[code][i].nat, code), false);
      }
      const nm = DEXA[ROWS[code][i].nat].ko;
      toastUndo(nm + (on ? ' 포획됨' : ' 포획 해제됨'), function(){
        if(!!(gameState[code][i] & 1) !== before){ setGameBit(code, i, 1, before); recompute(); }
        updateHeader();
        if(ui.tab === 'ver') updateVerList(); else updateVerCount();
        refreshModalIfOpen();
      });
      if(on) celebrateMilestones(msBefore);
      return;
    }
    case 'row-shiny': {
      const code = sheetOf(t.dataset.g) || t.dataset.g, i = +t.dataset.i; const on = !(gameState[code][i] & 2);
      const msBefore = milestoneSnapshot();
      setGameBit(code, i, 2, on); renderApp(); refreshModalIfOpen();
      if(on){
        const col = document.querySelector('#modalRoot .spr-col.shiny') || t;
        FX.catchCheck(col, e, null, true);
      }
      if(on) celebrateMilestones(msBefore);
      return;
    }
    case 'add-party': {
      if(addToParty(t.dataset.g, +t.dataset.id)){ renderApp(); refreshModalIfOpen(); }
      return;
    }

    /* 명예의 전당 */
    case 'slot-pick': openSlotPicker(+t.dataset.i, ui.game); return;
    case 'slot-shiny': {
      const i = +t.dataset.i; const cur = playParty(ui.game)[i];
      if(cur && cur.id){ const st = ensurePlay(ui.game); const p = st.party[i]; p.shiny = !p.shiny; saveHof(ui.game); markSlotFx([i], 'pick'); renderApp(); toast(DEXA[p.id].ko + (p.shiny ? ' · 이로치 ✦' : ' · 일반')); }
      return;
    }
    case 'slot-clear': {
      const i = +t.dataset.i; const cur = playParty(ui.game)[i];
      if(cur && cur.id){ const st = ensurePlay(ui.game); st.party[i] = {id:null, nick:'', shiny:false}; saveHof(ui.game); renderApp(); }
      return;
    }
    case 'slot-clear-modal': {
      const i = +t.dataset.i; const cur = playParty(ui.game)[i];
      if(cur && cur.id){ const st = ensurePlay(ui.game); st.party[i] = {id:null, nick:'', shiny:false}; saveHof(ui.game); }
      closeModal(); renderApp(); return;
    }
    case 'pick-species': {
      const id = +t.dataset.id;
      const code = (modalCtx && modalCtx.code && VER_BY[modalCtx.code]) ? modalCtx.code : ui.game;
      const slot = modalCtx ? modalCtx.i : pickSlot;
      if(playParty(code).some(function(p, k){ return k !== slot && p.id === id; })){ toast(DEXA[id].ko + '은(는) 이미 플레이 멤버에 있어요'); return; }
      const st = ensurePlay(code);
      st.party[slot] = {id:id, nick:(st.party[slot] && st.party[slot].nick) || '', shiny:!!(st.party[slot] && st.party[slot].shiny)};
      saveHof(code); markSlotFx([slot], 'pick'); closeModal(); renderApp();
      toast(DEXA[id].ko + ' → ' + versionName(code) + ' 플레이 멤버 ' + (slot + 1) + '번'); return;
    }
    case 'hof-clear': {
      const wasClear = hofState[ui.game].clear;
      const grpBefore = milestoneSnapshot().group;
      hofState[ui.game].clear = !wasClear; saveHof(ui.game); renderApp();
      if(!wasClear){
        const grpAfter = milestoneSnapshot().group;
        const doneGr = VGROUPS.filter(function(gr){ return gr.kind !== 'soon' && grpAfter[gr.id] && !grpBefore[gr.id]; });
        FX.shower();
        toast('🎉 ' + versionName(ui.game) + ' 클리어!' + (doneGr.length ? ' ' + doneGr[0].label + ' 묶음 완료' : ''), 3400);
      }
      return;
    }
    case 'hof-reset': {
      lsDel('pk.hof.' + ui.game);
      hofState[ui.game] = loadHof(ui.game);   /* 초기 시드 복원 + userParty=false → 오늘 추천 멤버로만 노출 */
      pendingLoad = null;
      renderApp(); toast('초기 추천값으로 되돌렸어요'); return;
    }

    /* 비전 */
    case 'hm-game': ui.hmGame = t.dataset.g; ui.hm = {q:'', moves:[]}; saveUi(); renderApp(); window.scrollTo(0, 0); return;
    case 'hm-ver': ui.hmGame = t.dataset.g; ui.hm.q = ''; saveUi(); renderApp(); return;
    case 'hm-move': {
      const mv = t.dataset.mv; const k = ui.hm.moves.indexOf(mv);
      if(k >= 0) ui.hm.moves.splice(k, 1); else ui.hm.moves.push(mv);
      saveUi(); renderApp(); return;
    }
    case 'hm-add': if(addToParty(t.dataset.g, +t.dataset.id)){ renderApp(); } return;

    /* 체크 */
    case 'chk-sub': ui.check.sub = t.dataset.v; saveUi(); renderApp(); return;
    case 'chk-mg': ui.check.mg = t.dataset.v; saveUi(); renderApp(); return;
    case 'ev-filter': ui.check.evf = t.dataset.v; saveUi(); renderApp(); return;
    case 'ev-toggle': {
      const id = t.dataset.id;
      if(evState.has(id)){ evState.delete(id); lsDel('pk.ev.' + id); }
      else { evState.add(id); lsSet('pk.ev.' + id, '1'); toast('HOME 대피 체크 ✓'); }
      renderApp();
      return;
    }
    case 'chk-toggle': {
      const kind = t.dataset.k, id = t.dataset.id;
      /* v22: iOS에서 같은 항목을 0.45초 안에 두 번 누르면(더블탭) 두 번째 탭은 무시 — 방금 체크한 항목이 곧바로 풀리는 것 방지 */
      const tapKey = kind + ':' + id, tapNow = Date.now();
      if(tapKey === lastChkTap.key && tapNow - lastChkTap.at < 450) return;
      lastChkTap = { key: tapKey, at: tapNow };
      const set = kind === 'bk' ? bkState : msState; const pk = kind === 'bk' ? 'pk.bk.' : 'pk.ms.';
      if(set.has(id)){ set.delete(id); lsDel(pk + id); } else { set.add(id); lsSet(pk + id, '1'); }
      renderApp();
      if(kind === 'bk' && set.has(id) && id === 'bk_01') toast('1순위 체크 ✓');
      return;
    }
    case 'google-logout': closeModal(); GoogleGate.signOut(); return;
    case 'google-login': closeModal(); GoogleGate.api().open(); return;
    case 'export-json': exportJson(); return;
    case 'sync-connect': {
      const tok = (($('#gistToken') && $('#gistToken').value) || '').trim();
      const gid = (($('#gistId') && $('#gistId').value) || '').trim();
      if(!tok){ toast('GitHub 토큰을 입력해 주세요'); return; }
      if(!window.PK_SYNC_GIST){ toast('동기화 모듈을 불러오지 못했어요'); return; }
      const btn = $('#modalRoot [data-act="sync-connect"]');
      if(btn){ btn.disabled = true; btn.textContent = '연결 중…'; }
      window.PK_SYNC_GIST.connect(tok, gid).then(function(){
        return window.PK_SYNC.pull().then(function(){
          return window.PK_SYNC.pushAll(Storage.snapshot);
        });
      }).then(function(){
        renderApp(); renderBackup();
        toast('클라우드 동기화 연결됨 · 비밀 Gist에 올렸어요');
      }).catch(function(err){
        const b = $('#modalRoot [data-act="sync-connect"]');
        if(b){ b.disabled = false; b.textContent = '연결하고 동기화'; }
        toast('동기화 연결 실패: ' + ((err && err.message) || err || '오류'));
      });
      return;
    }
    case 'sync-pull': {
      if(!window.PK_SYNC || !window.PK_SYNC.status().connected){ toast('먼저 토큰으로 연결해 주세요'); return; }
      window.PK_SYNC.pull().then(function(n){
        renderApp(); renderBackup();
        if(!n) toast('클라우드에 새로 받을 기록이 없어요');
      });
      return;
    }
    case 'sync-push': {
      if(!window.PK_SYNC || !window.PK_SYNC.status().connected){ toast('먼저 토큰으로 연결해 주세요'); return; }
      window.PK_SYNC.pushAll(Storage.snapshot).then(function(ok){
        renderBackup();
        toast(ok ? '클라우드에 올렸어요' : ('올리지 못했어요: ' + (window.PK_SYNC.status().lastError || '오류')));
      });
      return;
    }
    case 'sync-disconnect': {
      if(window.PK_SYNC_GIST) window.PK_SYNC_GIST.disconnect();
      renderBackup();
      toast('클라우드 동기화 연결을 해제했어요 · 기록은 이 기기에 그대로 있어요');
      return;
    }
    case 'import-cancel': pendingImport = null; renderBackup(); return;
    case 'import-apply': {
      if(!pendingImport) return;
      const n = importSnapshot(pendingImport.valid, {source:'import'});
      pendingImport = null;
      closeModal(); renderApp();
      toast(n + '개 항목을 불러왔어요'); return;
    }
    default: return;
  }
});

document.addEventListener('change', function(e){
  const t = e.target;
  if(t.dataset && t.dataset.sel === 'dex-type'){ ui.dex.type = t.value; saveUi(); renderApp(); }
  else if(t.dataset && t.dataset.sel === 'dex-sort'){ ui.dex.sort = t.value; saveUi(); updateDexList(); }
  else if(t.dataset && t.dataset.sel === 'ver-kind'){ ui.ver.kind = t.value; saveUi(); updateVerList(); }
  else if(t.dataset && t.dataset.sel === 'home-ver'){
    const g = t.value;
    if(VER_BY[g] && ui.game !== g){ ui.game = g; pendingLoad = null; saveUi(); renderApp(); }
  }
  else if(t.dataset && t.dataset.sel === 'pick-group'){
    const gg = groupById(t.value); if(!gg) return;
    ui.game = primaryOf(gg); pendingLoad = null;
    ui.ver = {q:'', kind:'', uncaught:false, shiny:false}; saveUi(); renderApp();
  }
  else if(t.dataset && t.dataset.sel === 'hm-group'){
    const gg = groupById(t.value); if(!gg) return;
    ui.hmGame = primaryOf(gg); ui.hm = {q:'', moves:[]}; saveUi(); renderApp(); window.scrollTo(0, 0);
  }
  else if(t.id === 'impFile'){ handleImportFile(t.files && t.files[0]); t.value = ''; }
});

document.addEventListener('input', function(e){
  const t = e.target;
  if(t.id === 'dexQ'){ ui.dex.q = t.value; saveUi(); updateDexList(); }
  else if(t.id === 'verQ'){ ui.ver.q = t.value; saveUi(); updateVerList(); }
  else if(t.id === 'hmQ'){ ui.hm.q = t.value; saveUi(); updateHmList(); }
  else if(t.id === 'pickQ'){ if(modalCtx) modalCtx.q = t.value; updatePickList(); }
  else if(t.dataset && t.dataset.nick != null){ const i = +t.dataset.nick; const p = playParty(ui.game)[i]; if(p && p.id){ const st = ensurePlay(ui.game); st.party[i].nick = t.value; saveHof(ui.game); } }
  else if(t.id === 'hofTid'){ const v = t.value.replace(/[^\d]/g, ''); if(v !== t.value) t.value = v; hofState[ui.game].tid = v; saveHof(ui.game); }
  else if(t.id === 'hofDate'){ hofState[ui.game].date = t.value; saveHof(ui.game); }
  else if(t.id === 'hofMemo'){ hofState[ui.game].memo = t.value; saveHof(ui.game); }
});

document.addEventListener('keydown', function(e){
  if(GoogleGate.isOpen()){
    if(e.key === 'Tab') return;   /* 게이트 화면 안에서 포커스 이동만 허용 */
    if(e.key === 'Escape') e.preventDefault();
    return;
  }
  if(e.key === 'Escape'){ closeModal(); return; }
  if((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && modalCtx && (modalCtx.type === 'dex' || modalCtx.type === 'row')){
    if(e.target && e.target.closest && e.target.closest('input, select, textarea')) return;
    e.preventDefault(); dexModalNav(e.key === 'ArrowLeft' ? -1 : 1); return;
  }
  if((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('chkitem')){
    e.preventDefault(); e.target.click();
  }
});

/* ───────── Google 로그인 게이트 (v10) ─────────
   · 웹 버전(sdhokor.github.io)에서만 켜진다. 피클 미니앱·로컬(file://·localhost)에서는 바로 열리고 ⚙ 백업에 안내만 보여 준다.
   · e클래스와 같은 Google Identity Services(CLIENT_ID) 를 쓴다. 스크립트는 이 호스트에서만 동적으로 넣는다(오프라인 미니앱에서 네트워크 시도 없음).
   · ID 토큰(JWT payload)을 클라이언트에서 검증: aud === CLIENT_ID · email_verified === true · email(소문자) === sdhokor@gmail.com · exp > now
   · 통과하면 localStorage 'pk.google.sess' 에 30일간 유지(v22). 로그아웃하거나 30일이 지나면 다시 잠근다.
   · 정적 GitHub Pages라 소스 자체를 숨기는 서버 측 차단은 아니다 README 4절 참고. */
const GoogleGate = (function(){
  const CLIENT_ID = '1030410103' + '401-9cglrc85uds9ol8mg83n9jvkfaaf0agj.apps.googleusercontent.com';
  const ALLOWED_EMAIL = 'sdhokor@gmail.com';
  const SESS_KEY = 'pk.google.sess';
  const SESS_DAYS = 30;      /* v22: 한 번 로그인하면 이 기기 브라우저에서 30일간 유지(최대 30일) */
  const GSI_SRC = 'https://accounts.google.com/gsi/client';
  const PAGES_HOST = 'sdhokor.github.io';
  let st = null;             // null = 닫힘. 열려 있으면 { mode:'need'|'denied'|'expired', deniedEmail:'', msg:'' }
  let gsiState = 'idle';     // idle | loading | ready | error
  let gsiTimer = null, expiryTimer = null;

  function gateEnabled(){ return location.hostname === PAGES_HOST || window.PK_GOOGLE_FORCE_GATE === true; }
  function isOpen(){ return !!st; }

  function b64urlDecode(s){
    let x = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while(x.length % 4) x += '=';
    const bin = atob(x);
    const bytes = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if(window.TextDecoder) return new TextDecoder('utf-8').decode(bytes);
    return decodeURIComponent(escape(bin));
  }
  function decodeJwt(tok){
    if(typeof tok !== 'string') return null;
    const parts = tok.split('.');
    if(parts.length < 2) return null;
    try{ const p = JSON.parse(b64urlDecode(parts[1])); return (p && typeof p === 'object') ? p : null; }catch(e){ return null; }
  }
  function validatePayload(p){
    if(!p) return { ok:false, reason:'invalid' };
    if(p.aud !== CLIENT_ID) return { ok:false, reason:'invalid' };
    if(p.email_verified !== true) return { ok:false, reason:'unverified', email:String(p.email || '') };
    const email = String(p.email || '').toLowerCase();
    if(email !== ALLOWED_EMAIL) return { ok:false, reason:'denied', email:String(p.email || ''), name:String(p.name || '') };
    const exp = Number(p.exp || 0);
    if(!exp || exp * 1000 <= Date.now()) return { ok:false, reason:'expired', email:email };
    return { ok:true, email:email, name:String(p.name || ''), picture:String(p.picture || ''), exp:exp };
  }

  function peekSession(){
    let raw = null, legacy = false;
    try{ raw = localStorage.getItem(SESS_KEY); }catch(e){}
    if(!raw){ try{ raw = sessionStorage.getItem(SESS_KEY); if(raw) legacy = true; }catch(e){} }   /* v21 이하(sessionStorage) 세션 호환 */
    if(!raw) return { exists:false };
    try{
      const o = JSON.parse(raw);
      if(!o || o.email !== ALLOWED_EMAIL || !o.exp) return { exists:true, invalid:true };
      if(o.exp * 1000 <= Date.now()) return { exists:true, expired:true };
      if(legacy){ try{ localStorage.setItem(SESS_KEY, raw); sessionStorage.removeItem(SESS_KEY); }catch(e){} }
      return { exists:true, expired:false, session:o };
    }catch(e){ return { exists:false }; }
  }
  function currentSession(){ const p = peekSession(); return (p.exists && !p.expired) ? p.session : null; }
  function loggedIn(){ return !!currentSession(); }
  function writeSession(ok){
    /* ok.exp는 방금 검증을 통과한 Google ID 토큰의 만료(약 1시간). 저장하는 세션은 이 기기 브라우저에서 30일 유지한다. */
    const until = Math.floor((Date.now() + SESS_DAYS * 24 * 60 * 60 * 1000) / 1000);
    const s = JSON.stringify({ email:ok.email, name:ok.name, picture:ok.picture, exp:until, at:Date.now() });
    try{ localStorage.setItem(SESS_KEY, s); try{ sessionStorage.removeItem(SESS_KEY); }catch(e){} }
    catch(e){ try{ sessionStorage.setItem(SESS_KEY, s); }catch(_){} }   /* localStorage를 못 쓰는 환경은 탭 유지로 대체 */
  }
  function clearSession(){
    try{ localStorage.removeItem(SESS_KEY); }catch(e){}
    try{ sessionStorage.removeItem(SESS_KEY); }catch(e){}   /* v21 이하(sessionStorage) 잔여 세션도 함께 삭제 */
  }

  function startExpiryWatch(){
    if(expiryTimer) return;
    expiryTimer = setInterval(function(){
      if(!gateEnabled() || st) return;
      if(!currentSession()) openGate('expired', { msg:'다시 로그인해 주세요.' });
    }, 15000);
  }

  function renderGate(){
    const root = $('#lockRoot'); if(!root) return;
    if(!st){ root.classList.remove('open'); root.innerHTML = ''; document.body.classList.remove('modal-open'); return; }
    let inner = '';
    if(st.mode === 'denied'){
      inner = '<div class="ggate-alert err" role="alert">' +
          '<b>허용되지 않은 계정입니다</b>' +
        '</div>' +
        '<button type="button" class="btn sm ggate-switch" data-gg="switch">다른 계정</button>';
    } else {
      let alert = '';
      if(st.mode === 'expired'){
        alert = '<div class="ggate-alert" role="alert"><b>로그인이 만료됐어요</b></div>';
      } else if(st.msg){
        alert = '<div class="ggate-alert err" role="alert"><span>' + esc(st.msg) + '</span></div>';
      } else if(gsiState === 'error'){
        alert = '<button type="button" class="btn sm primary ggate-retry" data-gg="retry">다시 시도</button>';
      }
      const ballSvg = '<svg class="ggate-pokeball" viewBox="0 0 64 64" aria-hidden="true">' +
        '<defs>' +
          '<radialGradient id="pbTop" cx="38%" cy="28%" r="72%">' +
            '<stop offset="0%" stop-color="#FF5A4E"/>' +
            '<stop offset="55%" stop-color="#D9382C"/>' +
            '<stop offset="100%" stop-color="#8E1C14"/>' +
          '</radialGradient>' +
          '<radialGradient id="pbBot" cx="42%" cy="32%" r="75%">' +
            '<stop offset="0%" stop-color="#FFFFFF"/>' +
            '<stop offset="70%" stop-color="#E4E4E8"/>' +
            '<stop offset="100%" stop-color="#B8B8C2"/>' +
          '</radialGradient>' +
          '<radialGradient id="pbCore" cx="38%" cy="32%" r="65%">' +
            '<stop offset="0%" stop-color="#FFFFFF"/>' +
            '<stop offset="100%" stop-color="#D8D8E0"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<circle cx="32" cy="32" r="29" fill="url(#pbBot)" stroke="#141418" stroke-width="2.5"/>' +
        '<path d="M3 32 A29 29 0 0 1 61 32 Z" fill="url(#pbTop)"/>' +
        '<path d="M3 32 A29 29 0 0 1 61 32" fill="none" stroke="#141418" stroke-width="2.5"/>' +
        '<rect x="3" y="29" width="58" height="6" fill="#141418"/>' +
        '<ellipse cx="23" cy="17" rx="7" ry="4" transform="rotate(-24 23 17)" fill="rgba(255,255,255,.32)"/>' +
        '<circle cx="32" cy="32" r="10.5" fill="#141418"/>' +
        '<circle cx="32" cy="32" r="6.8" fill="url(#pbCore)" stroke="#23232A" stroke-width="1"/>' +
        '<circle cx="32" cy="32" r="3" fill="#FFFFFF" opacity=".9"/>' +
      '</svg>';
      inner = alert +
        '<div class="ggate-ball-wrap" role="button" aria-label="Google 계정으로 로그인">' +
          ballSvg +
          '<div id="gbtn" class="ggate-btn-overlay" aria-label="Google 계정 로그인"></div>' +
        '</div>';
    }
    root.innerHTML = '<div class="lock-screen ggate-screen" role="dialog" aria-modal="true" aria-label="POKÉDEX 로그인">' +
      '<div class="ggate-minimal">' +
        '<div class="ggate-wordmark">POKÉDEX</div>' +
        inner +
      '</div>' +
    '</div>';
    root.classList.add('open');
    document.body.classList.add('modal-open');
    if(gsiState === 'ready' && st.mode !== 'denied') mountButton();
  }

  function mountButton(){
    if(!st || st.mode === 'denied') return;
    const el = $('#gbtn'); if(!el) return;
    if(!(window.google && google.accounts && google.accounts.id)) return;
    try{
      google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_button: false });
      el.innerHTML = '';
      google.accounts.id.renderButton(el, {
        type: 'icon', theme: 'outline', size: 'large', shape: 'circle', locale: 'ko'
      });
      el.classList.add('ready');
      gsiState = 'ready';
    }catch(e){ gsiState = 'error'; if(st) renderGate(); }
  }
  function waitForGsi(n){
    if(gsiState === 'error') return;
    if(window.google && google.accounts && google.accounts.id){
      gsiState = 'ready';
      if(st && st.mode !== 'denied') mountButton();
      return;
    }
    if(n > 40){ gsiState = 'error'; if(st) renderGate(); return; }
    gsiTimer = setTimeout(function(){ waitForGsi(n + 1); }, 150);
  }
  function ensureGsi(){
    if(window.google && google.accounts && google.accounts.id){ gsiState = 'ready'; mountButton(); return; }
    if(gsiState === 'loading') return;
    gsiState = 'loading';
    const old = document.getElementById('gsiScript'); if(old) old.parentNode.removeChild(old);
    const sc = document.createElement('script');
    sc.id = 'gsiScript'; sc.src = GSI_SRC; sc.async = true; sc.defer = true;
    sc.onerror = function(){ gsiState = 'error'; if(st) renderGate(); };
    sc.onload = function(){ waitForGsi(0); };
    document.head.appendChild(sc);
    waitForGsi(0);
  }

  function onCredential(resp){
    const token = resp && resp.credential;
    if(!token || !st) return;
    const v = validatePayload(decodeJwt(token));
    if(v.ok){
      writeSession(v);
      st = null;
      gsiState = 'ready';
      renderGate();
      toast('Google 로그인됨 · ' + SESS_DAYS + '일간 유지 · ' + v.email);
      return;
    }
    if(v.reason === 'denied'){
      st.mode = 'denied'; st.deniedEmail = v.email || ''; st.msg = '';
      try{ if(window.google && google.accounts && google.accounts.id && google.accounts.id.disableAutoSelect) google.accounts.id.disableAutoSelect(); }catch(e){}
      renderGate();
      return;
    }
    st.mode = v.reason === 'expired' ? 'expired' : 'need';
    st.deniedEmail = '';
    st.msg = v.reason === 'expired' ? '다시 로그인해 주세요.' : (v.reason === 'unverified' ? '이메일 인증이 되지 않은 계정이에요.' : '로그인 정보를 확인할 수 없어요. 다시 시도해 주세요.');
    renderGate();
  }

  function action(kind){
    if(!st) return;
    if(kind === 'switch'){ st.mode = 'need'; st.deniedEmail = ''; st.msg = ''; renderGate(); ensureGsi(); return; }
    if(kind === 'retry'){ gsiState = 'idle'; st.mode = 'need'; st.msg = ''; renderGate(); ensureGsi(); return; }
  }
  function openGate(mode, opts){
    opts = opts || {};
    st = { mode: mode || 'need', deniedEmail: opts.email || '', msg: opts.msg || '' };
    renderGate();
    if(st.mode !== 'denied' && gsiState !== 'ready') ensureGsi();
  }
  function boot(){
    if(!gateEnabled()) return;
    startExpiryWatch();
    const p = peekSession();
    if(p.exists && !p.expired && !p.invalid) return;   /* 이 탭에서 이미 통과(만료 전) */
    if(p.exists) clearSession();
    if(p.expired) openGate('expired', { msg:'다시 로그인해 주세요.' });
    else openGate('need');
  }
  function signOut(){
    clearSession();
    try{ if(window.google && google.accounts && google.accounts.id && google.accounts.id.disableAutoSelect) google.accounts.id.disableAutoSelect(); }catch(e){}
    if(gateEnabled()) openGate('need');
    else toast('로그아웃했어요');
  }
  function api(){
    return { boot: boot, isOpen: isOpen, gateEnabled: gateEnabled, loggedIn: loggedIn, session: currentSession,
             open: function(){ openGate('need'); }, signOut: signOut, action: action,
             handleCredential: onCredential, decode: decodeJwt, validate: validatePayload,
             clientId: CLIENT_ID, allowedEmail: ALLOWED_EMAIL, keys: { sess: SESS_KEY } };
  }
  return { boot: boot, isOpen: isOpen, gateEnabled: gateEnabled, signOut: signOut, action: action, api: api };
})();
function googleSettingsHTML(){
  if(!GoogleGate.gateEnabled()){
    return '<div class="pin-state"><span class="pin-pill">미니앱 · 로컬</span><span class="small muted">이 화면에서는 로그인 없이 열려요</span></div>' +
      '<div class="small muted" style="line-height:1.55">웹 버전(<b>sdhokor.github.io/pokedex</b>)에서는 지정된 Google 계정 로그인으로 보호됩니다.</div>';
  }
  const s = GoogleGate.api().session();
  if(s){
    return '<div class="pin-state"><span class="pin-pill on">로그인됨</span><span class="small"><b>' + esc(s.email) + '</b>' + (s.name ? ' · ' + esc(s.name) : '') + '</span></div>' +
      '<div class="pin-actions"><button type="button" class="btn sm" data-act="google-logout">로그아웃</button></div>' +
      '<div class="small muted" style="margin-top:8px;line-height:1.55">이 기기 브라우저에서 ' + esc(new Date(s.exp * 1000).toLocaleString('ko-KR')) + '까지 (최대 30일) 유지돼요. 로그아웃하거나 만료되면 다시 로그인하면 돼요.</div>';
  }
  return '<div class="pin-state"><span class="pin-pill">로그아웃됨</span></div>' +
    '<div class="pin-actions"><button type="button" class="btn sm primary" data-act="google-login">Google 로그인</button></div>';
}

/* ───────── 동기화 어댑터 연결 (sync.js) · 외부 공개 API ───────── */
function syncStatusText(){
  if(!window.PK_SYNC) return '어댑터 없음 (기기 로컬 저장만)';
  const st = window.PK_SYNC.status();
  if(!st.connected) return '연결 안 됨 — 지금은 이 기기 localStorage에만 저장 (토큰을 넣으면 비밀 Gist로 백업)';
  return '연결됨 · ' + st.name + (st.busy ? ' · 저장 중…' : (st.pending ? ' · 대기 ' + st.pending + '건' : '')) + (st.lastPushAt ? ' · 마지막 저장 ' + st.lastPushAt : '') + (st.lastError ? ' · 오류: ' + st.lastError : '');
}
function gistSyncHTML(){
  const cfg = (window.PK_SYNC_GIST && window.PK_SYNC_GIST.cfg) ? window.PK_SYNC_GIST.cfg() : null;
  const st = window.PK_SYNC ? window.PK_SYNC.status() : null;
  const connected = !!(st && st.connected);
  if(cfg){
    return '<div class="sync-box">' +
      '<div class="sync-state"><span class="pin-pill' + (connected ? ' on' : '') + '">' + (connected ? '연결됨' : '대기') + '</span>' +
      '<span class="small"><b>' + (cfg.login ? '@' + esc(cfg.login) : 'GitHub') + '</b> · Gist <code>' + esc(String(cfg.gistId || '').slice(0, 10) || '—') + '</code></span></div>' +
      '<div class="small muted" style="line-height:1.55;margin-top:6px">' + esc(syncStatusText()) + '</div>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">' +
        '<button type="button" class="btn sm primary" data-act="sync-pull">클라우드에서 불러오기</button>' +
        '<button type="button" class="btn sm" data-act="sync-push">지금 올리기</button>' +
        '<button type="button" class="btn sm" data-act="sync-disconnect">연결 해제</button>' +
      '</div>' +
      '<div class="small muted" style="margin-top:6px">토큰은 이 브라우저 localStorage에만 저장돼요. 다른 기기에서는 같은 토큰·Gist ID를 넣으면 기록을 받아와요.</div>' +
    '</div>';
  }
  return '<div class="sync-box">' +
    '<div class="small muted" style="line-height:1.55;margin-bottom:8px">GitHub 비밀(secret) Gist에 기록을 백업해 기기 변경·캐시 삭제에도 복원할 수 있어요. 토큰을 넣기 전에는 꺼져 있고, 토큰은 이 브라우저 localStorage에만 보관됩니다(코드에 저장 안 됨). 필요한 권한은 <b>gist</b> 하나예요.</div>' +
    '<div class="sync-fields">' +
      '<input id="gistToken" type="password" placeholder="GitHub 개인 액세스 토큰 (gist 권한)" autocomplete="off" spellcheck="false" autocapitalize="off">' +
      '<input id="gistId" type="text" placeholder="기존 Gist ID (선택 — 비우면 새 비밀 Gist 생성)" autocomplete="off" spellcheck="false" autocapitalize="off">' +
    '</div>' +
    '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">' +
      '<button type="button" class="btn sm primary" data-act="sync-connect">연결하고 동기화</button>' +
      '<a class="btn sm" href="https://github.com/settings/tokens/new?scopes=gist&description=pokedex-cloud-sync" target="_blank" rel="noopener noreferrer">토큰 발급 ↗</a>' +
    '</div>' +
    '<div class="small muted" style="margin-top:6px">토큰 발급 페이지에서 <b>gist</b> 권한만 체크해 만든 토큰을 위에 붙여넣고 연결하세요.</div>' +
  '</div>';
}
function syncRefresh(){
  window.PK_SYNC.onRemote = function(map){
    const n = importSnapshot(map);
    renderApp();
    if(n) toast('클라우드에서 ' + n + '개 항목을 불러왔어요');
    return n;
  };
  window.PK_SYNC_AUTOSTART();
  if(window.PK_SYNC_GIST && window.PK_SYNC_GIST.boot) window.PK_SYNC_GIST.boot();
}
window.PK_APP = {
  version: '2.4.13',
  repo: (window.PK_CONFIG && window.PK_CONFIG.repo) || 'sdhokor/sdhokor.github.io',
  pagesUrl: (window.PK_CONFIG && window.PK_CONFIG.pagesUrl) || 'https://sdhokor.github.io/pokedex/',
  storageKeys: STORAGE_KEYS,
  storage: Storage,
  sync: window.PK_SYNC || null,
  syncRefresh: syncRefresh,
  snapshot: function(){ return Storage.snapshot(); },
  importSnapshot: function(map){ const n = importSnapshot(map); renderApp(); return n; },
  exportJson: exportJson,
  google: GoogleGate.api()
};

/* ───────── v9: 실행 취소 토스트 · 맨 위로 버튼 · 상세 모달 스와이프 ───────── */
function syncTopbarH(){
  const tb = $('#topbar'); if(!tb) return;
  const h = Math.round(tb.getBoundingClientRect().height);
  if(h > 0) document.documentElement.style.setProperty('--topbar-h', h + 'px');
}
function initV9UI(){
  const tEl = $('#toast');
  if(tEl) tEl.addEventListener('click', function(e){
    if(e.target && e.target.closest && e.target.closest('.toast-act')) e.stopPropagation();
    runToastUndo();
  });
  const btnTop = $('#btnTop');
  let topShown = false;
  const onScroll = function(){
    const show = window.scrollY > 520;
    if(show !== topShown){ topShown = show; if(btnTop) btnTop.classList.toggle('show', show); }
  };
  window.addEventListener('scroll', onScroll, {passive:true});
  if(btnTop) btnTop.addEventListener('click', function(){
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({top:0, behavior: reduce ? 'auto' : 'smooth'});
  });
  window.addEventListener('resize', syncTopbarH);
  syncTopbarH();
  initSlotDrag();
  /* 상세 모달 좌우 스와이프 */
  const root = $('#modalRoot'); if(!root) return;
  let sx = 0, sy = 0, st = 0, armed = false;
  root.addEventListener('touchstart', function(e){
    armed = false;
    if(!modalCtx || (modalCtx.type !== 'dex' && modalCtx.type !== 'row')) return;
    if(!e.touches || e.touches.length !== 1) return;
    const tg = e.target;
    if(tg && tg.closest && tg.closest('.evoline, .chips, input, select, textarea, .lore-namu, .spawnlist')) return;
    armed = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
  }, {passive:true});
  root.addEventListener('touchend', function(e){
    if(!armed) return; armed = false;
    const t = e.changedTouches && e.changedTouches[0]; if(!t) return;
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if(Date.now() - st > 900) return;
    if(Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    dexModalNav(dx < 0 ? 1 : -1);
  }, {passive:true});
}

/* ───────── v14: 플레이 멤버 꾹 눌러 순서 변경 (iOS Safari 터치 + 데스크톱 마우스 호환) ───────── */
function initSlotDrag(){
  const view = $('#view'); if(!view) return;
  let timer = 0, active = false, suppressClick = false, mode = '';
  let dragEl = null, dragIdx = -1, targetIdx = -1, pid = null;
  let startX = 0, startY = 0;

  function clearDrop(){
    view.querySelectorAll('.slot.drop-target').forEach(function(el){ el.classList.remove('drop-target'); });
    targetIdx = -1;
  }
  function cleanup(){
    clearTimeout(timer); timer = 0;
    if(dragEl){
      dragEl.classList.remove('dragging');
      dragEl.style.transform = '';
      dragEl = null;
    }
    clearDrop();
    document.body.classList.remove('slot-drag-active');
    active = false; dragIdx = -1; pid = null; mode = '';
  }
  function findDropSlot(cx, cy){
    const slots = view.querySelectorAll('.slots .slot[data-slot-i]');
    let best = -1, bestEl = null, bestD = 1e9;
    slots.forEach(function(el){
      const idx = +el.dataset.slotI;
      if(idx === dragIdx) return;
      const r = el.getBoundingClientRect();
      if(cx >= r.left - 20 && cx <= r.right + 20 && cy >= r.top - 20 && cy <= r.bottom + 20){
        const mx = r.left + r.width / 2, my = r.top + r.height / 2;
        const d = Math.hypot(cx - mx, cy - my);
        if(d < bestD){ bestD = d; best = idx; bestEl = el; }
      }
    });
    return { idx: best, el: bestEl };
  }
  function startHold(slotEl, cx, cy, m, pointerId){
    cleanup();
    dragEl = slotEl;
    dragIdx = +slotEl.dataset.slotI;
    mode = m;
    pid = pointerId;
    startX = cx; startY = cy;
    timer = setTimeout(function(){
      if(!dragEl) return;
      active = true;
      suppressClick = true;
      dragEl.classList.add('dragging');
      dragEl.style.transform = 'translate3d(0px,-4px,0) scale(1.06)';
      document.body.classList.add('slot-drag-active');
      if(navigator.vibrate) try{ navigator.vibrate(18); }catch(_){}
    }, 200);
  }
  function moveDrag(e, cx, cy){
    if(!dragEl) return;
    const dx = cx - startX, dy = cy - startY;
    if(!active){
      if(Math.hypot(dx, dy) > 16){ cleanup(); }
      return;
    }
    if(e.cancelable) e.preventDefault();
    dragEl.style.transform = 'translate3d(' + dx + 'px,' + (dy - 4) + 'px,0) scale(1.06)';
    const hit = findDropSlot(cx, cy);
    if(hit.idx !== targetIdx){
      clearDrop();
      if(hit.idx >= 0 && hit.el){ hit.el.classList.add('drop-target'); targetIdx = hit.idx; }
    }
  }
  function finishDrag(){
    if(!dragEl) return;
    const wasActive = active;
    const fromIdx = dragIdx, toIdx = targetIdx;
    cleanup();
    if(wasActive && fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx){
      const code = VER_BY[ui.game] ? ui.game : 'R';
      const st = ensurePlay(code);
      const tmp = st.party[fromIdx];
      st.party[fromIdx] = st.party[toIdx];
      st.party[toIdx] = tmp;
      saveHof(code);
      markSlotFx([fromIdx, toIdx], 'swap');
      renderApp();
      toast((fromIdx + 1) + '번 ↔ ' + (toIdx + 1) + '번 순서 변경');
    }
    if(wasActive){
      setTimeout(function(){ suppressClick = false; }, 180);
    }
  }

  function validSlotTarget(target){
    const slotEl = target && target.closest ? target.closest('.slots .slot.full[data-slot-i]') : null;
    if(!slotEl) return null;
    if(target.closest && target.closest('.nick, .rm, .sh-tgl')) return null;
    return slotEl;
  }

  view.addEventListener('click', function(e){
    if(suppressClick){
      suppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  view.addEventListener('contextmenu', function(e){
    if(validSlotTarget(e.target)){ e.preventDefault(); }
  });

  /* 터치(iOS Safari 핵심) */
  view.addEventListener('touchstart', function(e){
    if(!e.touches || e.touches.length !== 1) return;
    const slotEl = validSlotTarget(e.target);
    if(!slotEl) return;
    const t = e.touches[0];
    startHold(slotEl, t.clientX, t.clientY, 'touch', t.identifier);
  }, {passive:true});

  window.addEventListener('touchmove', function(e){
    if(mode !== 'touch' || !e.touches || !e.touches.length) return;
    const t = e.touches[0];
    moveDrag(e, t.clientX, t.clientY);
  }, {passive:false});

  window.addEventListener('touchend', function(){
    if(mode === 'touch') finishDrag();
  });
  window.addEventListener('touchcancel', function(){
    if(mode === 'touch') cleanup();
  });

  /* 마우스(데스크톱) */
  view.addEventListener('mousedown', function(e){
    if(e.button !== 0 || mode === 'touch') return;
    const slotEl = validSlotTarget(e.target);
    if(!slotEl) return;
    startHold(slotEl, e.clientX, e.clientY, 'mouse', 0);
  });

  window.addEventListener('mousemove', function(e){
    if(mode !== 'mouse') return;
    moveDrag(e, e.clientX, e.clientY);
  });

  window.addEventListener('mouseup', function(){
    if(mode === 'mouse') finishDrag();
  });
}

/* ───────── 시작 ───────── */
loadUi();
initState();
recompute();
$('#btnDday').addEventListener('click', function(){ ui.tab = 'check'; ui.check.sub = 'bank'; saveUi(); renderApp(); window.scrollTo(0, 0); });
$('#btnBackup').addEventListener('click', openBackup);
initV9UI();
renderApp();
syncRefresh();
GoogleGate.boot();
setInterval(tickDday, 1000);

})();
