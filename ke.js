// ==UserScript==
// @name         TrafPilot CRM UI+ (с ИИ-переводом)
// @namespace    KeyDESK
// @version      3.3.0
// @description  Темы, маркеры, напоминания, часы, статистика + ВСТРОЕННЫЙ перевод и ИИ-ответы (TransDesk)
// @match        *://chat.telegram-agents.ru/*
// @match        *://*.telegram-agents.work/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      translate.googleapis.com
// @connect      openrouter.ai
// @connect      integrate.api.nvidia.com
// @connect      script.google.com
// @connect      script.googleusercontent.com
// ==/UserScript==

(function () {
  'use strict';

  const W = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const API = 'https://backend.telegram-agents.work';

  // ===== НАСТРОЙКИ ТЕГОВ / СИНХРОНИЗАЦИИ =====
  const SYNC_URL = 'https://script.google.com/macros/s/AKfycby9rxi0t8GPipAoHYiLWreNiMgCZiwwtBDmdIG-ceQxwfnHr91UC80jy1icBXA2bkrV/exec';
  const TOKEN = 'f7LiWgDIIHg9-1k6HtZnNIOR';
  const USER = 'Илья';
  const PULL_MS = 120000;
  const SHEET_TZ = 'Europe/Moscow';
  // ===========================================

  const LS = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) {}
    return null;
  };
  const LSj = (k, d) => { try { const v = JSON.parse(LS(k)); return v == null ? d : v; } catch (e) { return d; } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const authH = () => ({ Authorization: 'Bearer ' + (LS('authToken') || '') });

  // ================= НАСТРОЙКИ =================
  const SETTINGS = [
    { key: 'tp_avatar', name: 'avatar', label: 'Превью аватарок', def: true },
    { key: 'tp_dim', name: 'dim', label: 'Затемнение фона меню', def: true },
    { key: 'tp_compact', name: 'compact', label: 'Компактный список чатов', def: false },
    { key: 'tp_hud', name: 'hud', label: 'Счетчик загруженных во вкладке', def: true },
    { key: 'tp_hotkeys', name: 'hotkeys', label: 'Горячие клавиши', def: true },
    { key: 'tp_mkbar', name: 'mkbar', label: 'Фильтр по маркеру над списком', def: true },
    { key: 'tp_overdue', name: 'overdue', label: 'Подсвечивать просроченные чаты', def: true },
    { key: 'tp_wide', name: 'wide', label: 'Широкие сообщения', def: true },
    { key: 'tp_tags', name: 'tags', label: 'Теги в списке чатов', def: true },
    { key: 'tp_tagdate', name: 'tagdate', label: 'Подсвечивать теги с сегодняшней датой', def: true },
    { key: 'tp_tagpast', name: 'tagpast', label: 'Подсвечивать теги с прошедшей датой', def: true },
    { key: 'tp_translate', name: 'translate', label: 'Кнопки перевода на сообщениях', def: true }
  ];
  const getSetting = (key, def) => { const v = LS(key); return v === null ? def : v === '1'; };
  const setSetting = (key, val) => LS(key, val ? '1' : '0');

  const clockMode = () => { const v = LS('tp_clock_mode'); if (v) return v; return LS('tp_clock') === '0' ? 'off' : 'both'; };
  function applySettings() {
    const b = document.body;
    SETTINGS.forEach(s => {
      const on = getSetting(s.key, s.def);
      if (s.name === 'compact') b.classList.toggle('tp-compact', on);
      else b.classList.toggle('tp-off-' + s.name, !on);
    });
    const cm = clockMode();
    b.classList.toggle('tp-clk-head-off', !(cm === 'head' || cm === 'both'));
    b.classList.toggle('tp-clk-panel-off', !(cm === 'panel' || cm === 'both'));
  }

  // ================= ТЕМЫ =================
  const THEMES = {
    default:  { label: 'Стандарт', sw: ['#212121', '#726eff'] },
    midnight: { label: 'Midnight', v: { bg: '#0b1020', panel: '#111831', card: '#18203d', line: '#232d52', inb: '#1c2547', out: '#4b6bff', accent: '#6f8bff' } },
    graphite: { label: 'Graphite', v: { bg: '#16171a', panel: '#1d1f23', card: '#25272c', line: '#32353b', inb: '#2b2e34', out: '#6d68e8', accent: '#8f8aff' } },
    amoled:   { label: 'AMOLED',   v: { bg: '#000000', panel: '#08080a', card: '#111114', line: '#1d1d22', inb: '#18181c', out: '#5f5bd6', accent: '#7c78ff' } },
    forest:   { label: 'Forest',   v: { bg: '#0d1512', panel: '#12201a', card: '#192b23', line: '#24382e', inb: '#1d3028', out: '#238a5a', accent: '#3ecf8e' } },
    sunset:   { label: 'Sunset',   v: { bg: '#16100e', panel: '#1f1512', card: '#2a1c17', line: '#3b2923', inb: '#33231d', out: '#c9552d', accent: '#ff8a4c' } }
  };
  Object.values(THEMES).forEach(t => { if (t.v) t.sw = [t.v.bg, t.v.accent]; });

  function applyTheme(name) {
    const t = THEMES[name] && THEMES[name].v ? name : 'default';
    if (t === 'default') document.documentElement.removeAttribute('data-tp-theme');
    else document.documentElement.setAttribute('data-tp-theme', t);
    LS('tp_theme', t);
  }

  function themeCss() {
    let c = '';
    Object.entries(THEMES).forEach(([k, t]) => {
      if (!t.v) return;
      const v = t.v;
      c += `html[data-tp-theme="${k}"]{--tp-bg:${v.bg};--tp-panel:${v.panel};--tp-card:${v.card};--tp-hover:${v.card};--tp-line:${v.line};--tp-in:${v.inb};--tp-out:${v.out};--tp-accent:${v.accent}}\n`;
    });
    return c;
  }

  // ================= CSS =================
  const TP_CSS = themeCss() + `
:root{--tp-bg:#0e1014;--tp-panel:#161920;--tp-card:#1b1f27;--tp-hover:#1e222b;--tp-line:#262b36;--tp-accent:#7c78ff;--tp-text:#e8eaf0;--tp-dim:#8d94a5}
::-webkit-scrollbar-thumb{background:#3a4050!important;border-radius:6px}

html[data-tp-theme],html[data-tp-theme] body{--bg:var(--tp-bg)!important;--fade:var(--tp-bg)!important}
html[data-tp-theme] body{background:var(--tp-bg)!important;background-color:var(--tp-bg)!important}
html[data-tp-theme] [class*="_horizontal_"],html[data-tp-theme] [class*="_vertical_"]{
  --ft-bg:var(--tp-panel)!important;--ft-primary:var(--tp-accent)!important;--ft-badge-bg:var(--tp-accent)!important;
  --ft-divider:var(--tp-line)!important;--ft-active-bg:color-mix(in srgb,var(--tp-accent) 14%,transparent)!important}
html[data-tp-theme] .css-14z8akf{background-color:var(--tp-panel)!important}
html[data-tp-theme] .MuiCard-root,html[data-tp-theme] .MuiMenu-paper,html[data-tp-theme] .MuiPopover-paper,
html[data-tp-theme] .MuiAutocomplete-paper,html[data-tp-theme] .MuiDialog-paper{background-color:var(--tp-card)!important;background-image:none!important}
html[data-tp-theme] [data-message-bubble]{background-color:var(--tp-in)!important}
html[data-tp-theme] [data-message-bubble].tp-out{background-color:var(--tp-out)!important}
html[data-tp-theme] .MuiDivider-root,html[data-tp-theme] .MuiDivider-root::before,html[data-tp-theme] .MuiDivider-root::after{border-color:var(--tp-line)!important}
html[data-tp-theme] .MuiBadge-colorPrimary .MuiBadge-badge,html[data-tp-theme] .MuiButton-containedPrimary{background-color:var(--tp-accent)!important}
html[data-tp-theme] .MuiIconButton-colorPrimary,html[data-tp-theme] .MuiButton-textPrimary{color:var(--tp-accent)!important}
html[data-tp-theme] input:focus,html[data-tp-theme] textarea:focus{caret-color:var(--tp-accent)}

body.tp-off-avatar #tp-prev,body.tp-off-avatar #tp-box{display:none!important}
body.tp-off-dim .MuiPopover-root>.MuiBackdrop-root,body.tp-off-dim .MuiMenu-root>.MuiBackdrop-root{background:transparent!important;backdrop-filter:none!important}
body.tp-off-hud .tp-un{display:none!important}
body.tp-off-mkbar #tp-mkwrap{display:none!important}
body.tp-clk-head-off #tp-clk-head{display:none!important}
body.tp-clk-panel-off .tp-clk:not(#tp-clk-head){display:none!important}
body.tp-off-overdue .tp-pill{display:none!important}
body.tp-off-overdue [data-index] .tp-od,body.tp-off-overdue [data-index] .tp-od2{box-shadow:revert-layer!important}
body.tp-off-tags [data-tp-note]{display:none!important}
body.tp-off-tags #tp-today-btn,body.tp-off-tagdate #tp-today-btn{display:none!important}
body:not(.tp-off-wide) [data-message-bubble]{max-width:min(560px,86%)!important}
body.tp-off-translate .tp-msg-actions{display:none!important}

[data-index]>div>div{border-radius:12px;margin:2px 6px;transition:background .15s}
[data-index]>div>div:hover{background:var(--tp-hover)!important}
[data-index] img[alt]:not([alt$="bot cover"]){box-shadow:0 0 0 2px var(--tp-line);transition:box-shadow .15s;cursor:zoom-in}
[data-index] img[alt]:not([alt$="bot cover"]):hover{box-shadow:0 0 0 2px var(--tp-accent)}
body.tp-compact [data-index] p:last-of-type{font-size:12px}

[data-tp-note]{flex:0 5 auto;min-width:0;max-width:55%;font-size:.72rem;line-height:1.5;font-weight:600;
  padding:0 7px;border-radius:10px;background:rgba(255,214,102,.16);color:#ffd666;border:1px solid rgba(255,214,102,.35);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
[data-tp-note].today{background:rgba(47,191,113,.22);color:#3ddc84;border-color:rgba(61,220,132,.7);box-shadow:0 0 9px rgba(61,220,132,.35)}
[data-tp-note].past{background:rgba(255,82,82,.14);color:#ff7b7b;border-color:rgba(255,82,82,.5)}

body:not(.tp-off-overdue) [data-index] .tp-od{box-shadow:inset 4px 0 0 #ff9f43!important;border-color:rgba(255,159,67,.6)!important}
body:not(.tp-off-overdue) [data-index] .tp-od2{box-shadow:inset 4px 0 0 #ff5252,0 0 0 1px rgba(255,82,82,.7),0 0 14px rgba(255,82,82,.28)!important;border-color:rgba(255,82,82,.7)!important}
.tp-pill{display:inline-block;margin-left:6px;padding:0 6px;border-radius:8px;font-size:10px;font-weight:700;line-height:16px;background:#ff9f43;color:#201400;vertical-align:middle;white-space:nowrap}
.tp-od2 .tp-pill{background:#ff5252;color:#fff}
.tp-pill.bell{background:var(--tp-accent);color:#fff}

.MuiPopover-root>.MuiBackdrop-root,.MuiMenu-root>.MuiBackdrop-root{
  background:rgba(4,6,10,.62)!important;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);transition:opacity .18s}
.MuiMenu-paper,.MuiPopover-paper{border:1px solid var(--tp-line)!important;border-radius:14px!important;box-shadow:0 16px 48px rgba(0,0,0,.65)!important}
.MuiMenuItem-root{border-radius:8px!important;margin:2px 6px!important}
body.tp-auto .MuiPopover-root,body.tp-auto .MuiMenu-root,body.tp-auto .MuiAutocomplete-popper{opacity:0!important;transition:none!important;pointer-events:none}

#tp-prev{position:fixed;z-index:200000;background:var(--tp-panel);border:1px solid var(--tp-line);border-radius:16px;
  padding:8px;box-shadow:0 18px 50px rgba(0,0,0,.7);display:none;cursor:zoom-in}
#tp-prev img{display:block;width:220px;height:220px;object-fit:cover;border-radius:10px}
#tp-prev div{color:var(--tp-text);font:600 13px/1.3 system-ui,sans-serif;padding:6px 4px 2px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#tp-box{position:fixed;inset:0;z-index:300000;background:rgba(3,4,8,.88);backdrop-filter:blur(6px);display:none;
  align-items:center;justify-content:center;flex-direction:column;gap:12px;cursor:zoom-out}
#tp-box.on{display:flex}
#tp-box img{max-width:86vw;max-height:80vh;border-radius:16px;box-shadow:0 20px 70px #000}
#tp-box span{color:#fff;font:600 15px system-ui,sans-serif}

.tp-hbtn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 10px;margin-right:6px;border-radius:15px;
  border:1px solid var(--tp-line);background:var(--tp-panel);color:var(--tp-text);font:500 13px system-ui,sans-serif;cursor:pointer;flex:0 0 auto;transition:all .15s;position:relative}
.tp-hbtn:hover{border-color:var(--tp-accent);background:var(--tp-hover);color:var(--tp-accent)}
#tp-settings-btn{width:30px;padding:0;font-size:16px}
#tp-mk-btn i{width:9px;height:9px;border-radius:50%;background:var(--tp-accent);display:inline-block}
#tp-rem-btn .n{position:absolute;top:-5px;right:-4px;min-width:16px;height:16px;border-radius:8px;background:#ff5252;color:#fff;font-size:10px;font-weight:700;line-height:16px;text-align:center;padding:0 3px;display:none}
#tp-rem-btn.has .n{display:block}
#tp-rem-btn.here{border-color:var(--tp-accent)}
#tp-today-btn .n{position:absolute;top:-5px;right:-4px;min-width:16px;height:16px;border-radius:8px;background:#2fbf71;color:#04160c;font-size:10px;font-weight:700;line-height:16px;text-align:center;padding:0 3px;display:none}
#tp-today-btn.has .n{display:block}
#tp-today-btn.has{border-color:#2fbf71}

.tp-clk{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 9px;border-radius:13px;border:1px solid var(--tp-line);
  background:var(--tp-panel);color:var(--tp-text);font:500 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto;margin-right:6px}
.tp-clk b{font-variant-numeric:tabular-nums;font-size:13px}
.tp-clk small{color:var(--tp-dim);font-size:10px}
.tp-clk.night{border-color:rgba(255,159,67,.6);background:rgba(255,159,67,.1)}
.tp-clk.unk{opacity:.7}
.tp-clk:empty{display:none}

.tp-pop{position:fixed;z-index:200001;min-width:280px;max-width:340px;background:var(--tp-panel);border:1px solid var(--tp-line);border-radius:14px;
  padding:8px;box-shadow:0 18px 50px rgba(0,0,0,.7);display:none;font-family:system-ui,sans-serif;color:var(--tp-text);max-height:80vh;overflow:auto}
.tp-pop.on{display:block}
.tp-pop h4{font:600 12px system-ui,sans-serif;color:var(--tp-dim);margin:6px 4px 6px;text-transform:uppercase;letter-spacing:.04em}
.tp-pop button.row{display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border:0;background:none;color:var(--tp-text);border-radius:8px;font-size:14px;cursor:pointer;text-align:left}
.tp-pop button.row:hover{background:var(--tp-hover)}
.tp-pop kbd{margin-left:auto;font:11px monospace;color:var(--tp-dim)}
.tp-pop hr{border:0;border-top:1px solid var(--tp-line);margin:6px 0}
.tp-pop input[type=text],.tp-pop input[type=number],.tp-pop input[type=password],.tp-pop input[type=datetime-local]{width:100%;background:var(--tp-bg);color:var(--tp-text);border:1px solid var(--tp-line);
  border-radius:8px;padding:7px 9px;font:13px system-ui,sans-serif;margin:4px 0;color-scheme:dark;box-sizing:border-box}
.tp-pop select{background:var(--tp-bg);color:var(--tp-text);border:1px solid var(--tp-line);border-radius:8px;padding:5px 8px;font:13px system-ui,sans-serif;color-scheme:dark;width:100%;box-sizing:border-box}
.tp-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.tp-btn{border:1px solid var(--tp-line);background:var(--tp-card);color:var(--tp-text);border-radius:8px;padding:7px 8px;font:500 12px system-ui,sans-serif;cursor:pointer}
.tp-btn:hover{border-color:var(--tp-accent);color:var(--tp-accent)}
.tp-btn.pri{background:var(--tp-accent);border-color:var(--tp-accent);color:#fff}
.tp-btn.pri:hover{color:#fff;filter:brightness(1.1)}
#tp-mk-dim{position:fixed;inset:0;z-index:200000;background:rgba(4,6,10,.55);backdrop-filter:blur(2px);display:none}
#tp-mk-dim.on{display:block}

.tp-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:2px 2px 8px}
.tp-stats div{background:var(--tp-card);border:1px solid var(--tp-line);border-radius:10px;padding:6px 4px;text-align:center}
.tp-stats b{display:block;font-size:14px;color:var(--tp-accent)}
.tp-stats span{font-size:10px;color:var(--tp-dim)}
.tp-note{font-size:11px;color:var(--tp-dim);padding:2px 4px 8px;font-style:italic}
.tp-setting-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 4px;border-bottom:1px solid var(--tp-line)}
.tp-setting-row:last-child{border-bottom:0}
.tp-setting-label{color:var(--tp-text);font-size:13px;font-weight:500}
.tp-switch{position:relative;width:36px;height:20px;flex:0 0 auto}
.tp-switch input{opacity:0;width:0;height:0}
.tp-slider{position:absolute;cursor:pointer;inset:0;background-color:var(--tp-line);transition:.3s;border-radius:20px}
.tp-slider:before{position:absolute;content:"";height:14px;width:14px;left:3px;bottom:3px;background-color:#fff;transition:.3s;border-radius:50%}
.tp-switch input:checked+.tp-slider{background-color:var(--tp-accent)}
.tp-switch input:checked+.tp-slider:before{transform:translateX(16px)}
.tp-themes{display:flex;gap:8px;padding:8px 4px;flex-wrap:wrap}
.tp-sw{width:34px;height:34px;border-radius:50%;border:2px solid var(--tp-line);cursor:pointer;position:relative;overflow:hidden;padding:0}
.tp-sw i{position:absolute;right:0;bottom:0;width:60%;height:60%;border-radius:50% 0 0 0}
.tp-sw.on{border-color:var(--tp-accent);box-shadow:0 0 0 2px var(--tp-accent)}
.tp-pop .tp-num{width:70px!important;text-align:center}

#tp-mkwrap{position:relative;flex:0 0 auto}
#tp-mkbar{display:flex;gap:6px;padding:6px 10px;overflow-x:auto;scrollbar-width:none;cursor:grab;scroll-behavior:smooth;user-select:none}
#tp-mkbar.drag{cursor:grabbing;scroll-behavior:auto}
#tp-mkwrap .ar{position:absolute;top:0;bottom:0;width:30px;border:0;cursor:pointer;color:var(--tp-text);font-size:16px;z-index:2;display:none;padding:0}
#tp-mkwrap .ar.on{display:block}
#tp-mkwrap .ar.l{left:0;background:linear-gradient(to right,var(--tp-bg) 55%,transparent)}
#tp-mkwrap .ar.r{right:0;background:linear-gradient(to left,var(--tp-bg) 55%,transparent)}
#tp-mkwrap .ar:hover{color:var(--tp-accent)}
#tp-mkbar::-webkit-scrollbar{display:none}
#tp-mkbar .c{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:13px;border:1px solid var(--tp-line);
  background:transparent;color:var(--tp-text);font:500 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto;transition:all .15s}
#tp-mkbar .c:hover{border-color:var(--tp-accent)}
#tp-mkbar .c i{width:9px;height:9px;border-radius:50%;display:inline-block}
#tp-mkbar .c.on{background:color-mix(in srgb,var(--c) 22%,transparent);border-color:var(--c)}
#tp-mkbar .c.x{color:var(--tp-dim)}
#tp-mkbar .c.busy{opacity:.5;pointer-events:none}

.tp-un{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;
  background:#ffd45e;color:#1a1500;font-size:11px;font-weight:700;line-height:18px;margin-left:2px;box-sizing:border-box}
#tp-tip{position:fixed;z-index:200002;background:rgba(10,12,16,.97);color:#fff;padding:10px 14px;border-radius:10px;
  font:12px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .12s;border:1px solid var(--tp-line);box-shadow:0 8px 24px rgba(0,0,0,.5)}
#tp-toast{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:300001;background:#222733;color:#fff;
  padding:9px 16px;border-radius:10px;font:13px system-ui,sans-serif;opacity:0;transition:opacity .2s;pointer-events:none}
#tp-toast.on{opacity:1}
#tp-alerts{position:fixed;top:14px;right:14px;z-index:300002;display:flex;flex-direction:column;gap:8px;max-width:340px}
.tp-alert{background:var(--tp-card);border:1px solid var(--tp-accent);border-radius:12px;padding:10px 12px;color:var(--tp-text);
  font:13px system-ui,sans-serif;box-shadow:0 12px 36px rgba(0,0,0,.6)}
.tp-alert b{display:block;margin-bottom:2px}
.tp-alert .note{color:var(--tp-dim);margin-bottom:8px;word-break:break-word}
.tp-alert .acts{display:flex;gap:6px;margin-top:6px;flex-wrap:wrap}
.tp-rem-item{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:8px}
.tp-rem-item:hover{background:var(--tp-hover)}
.tp-rem-item .t{flex:1;min-width:0;cursor:pointer}
.tp-rem-item .t b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tp-rem-item .t span{font-size:11px;color:var(--tp-dim)}
.tp-rem-item.due .t span{color:#ff7b7b}
.tp-rem-item button{border:0;background:none;color:var(--tp-dim);cursor:pointer;font-size:15px}
.tp-rem-item button:hover{color:#ff7b7b}
.tp-rem-item button.tab:hover{color:var(--tp-accent)}

.tp-idbtn{position:absolute;right:8px;top:50%;transform:translateY(-50%);height:24px;min-width:30px;max-width:70px;padding:0 8px;border-radius:12px;
  border:1px solid var(--tp-line);background:var(--tp-card);color:var(--tp-text);font:600 12px system-ui,sans-serif;cursor:pointer;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;z-index:1}
.tp-idbtn:hover{border-color:var(--tp-accent);color:var(--tp-accent)}

html[data-tp-theme] svg[data-tpt="out"] path{fill:var(--tp-out)!important}
html[data-tp-theme] svg[data-tpt="in"] path{fill:var(--tp-in)!important}

/* ---- Кнопки перевода на сообщениях ---- */
.tp-msg-actions {
  position: absolute; top: 4px; right: 4px; display: flex; gap: 4px; opacity: 0; transition: opacity 0.2s; z-index: 10;
}
[data-message-bubble]:hover .tp-msg-actions { opacity: 1; }
.tp-msg-btn {
  width: 26px; height: 26px; border-radius: 6px; border: 1px solid rgba(255,255,255,0.15);
  background: rgba(0,0,0,0.3); color: #fff; font-size: 14px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: all 0.15s;
}
.tp-msg-btn:hover { background: var(--tp-accent); border-color: var(--tp-accent); }
.tp-msg-btn.loading { opacity: 0.6; pointer-events: none; }
.tp-translated-text {
  margin-top: 6px; padding: 6px 8px; background: rgba(124, 120, 255, 0.1); border-left: 3px solid var(--tp-accent);
  border-radius: 4px; font-size: 12px; color: var(--tp-text); line-height: 1.4;
}
`;
  const st = document.createElement('style');
  st.id = 'tp-style';
  st.textContent = TP_CSS;
  (document.head || document.documentElement).appendChild(st);
  applyTheme(LS('tp_theme') || 'default');

  // ================= HELPERS =================
  const chatId = () => (location.hash || '').replace(/^#\/?/, '').split(/[?&]/)[0].replace(/_scheduled$/, '');
  const rowOf = id => id && document.querySelector('[data-testid="chat-row-' + (W.CSS && W.CSS.escape ? W.CSS.escape(id) : id) + '"]');
  const isAvatar = el => el && el.tagName === 'IMG' && el.alt && !/bot cover$/.test(el.alt) && !el.closest('[data-message-bubble]');
  const curName = () => { const h = $('h6.MuiTypography-h6'); return h ? h.textContent.trim() : 'Чат'; };
  let toastT;
  function toast(t) {
    const e = $('#tp-toast'); if (!e) return;
    e.textContent = t; e.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2400);
  }
  async function waitFor(fn, ms = 1500) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const r = fn(); if (r) return r; await sleep(40); }
    return null;
  }

  // ================= DOM =================
  function build() {
    if ($('#tp-tip')) return;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="tp-prev"><img alt=""><div></div></div>
      <div id="tp-box"><img alt=""><span></span></div>
      <div id="tp-mk-dim"></div>
      <div id="tp-mk-pop" class="tp-pop"></div>
      <div id="tp-settings-pop" class="tp-pop" style="min-width:290px"></div>
      <div id="tp-rem-pop" class="tp-pop" style="min-width:300px"></div>
      <div id="tp-today-pop" class="tp-pop" style="min-width:300px"></div>
      <div id="tp-tip"></div>
      <div id="tp-toast"></div>
      <div id="tp-alerts"></div>`);
    $('#tp-box').onclick = () => $('#tp-box').classList.remove('on');
    $('#tp-mk-dim').onclick = closePop;
  }

  function closePop() {
    $$('.tp-pop.on').forEach(p => p.classList.remove('on'));
    const d = $('#tp-mk-dim'); if (d) d.classList.remove('on');
  }
  function placePop(pop, btn) {
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 12)) + 'px';
    pop.style.top = (r.bottom + 8) + 'px';
  }
  function showPop(pop, btn) {
    closePop();
    pop.classList.add('on');
    placePop(pop, btn);
    $('#tp-mk-dim').classList.add('on');
  }

  // ================= АВАТАРКИ =================
  let prevT, prevEl = null;
  function openBox(img) {
    const box = $('#tp-box');
    box.firstElementChild.src = img.src;
    box.lastElementChild.textContent = img.alt || '';
    box.classList.add('on');
  }
  document.addEventListener('mouseover', e => {
    if (document.body.classList.contains('tp-off-avatar')) return;
    const img = e.target;
    const prev = $('#tp-prev');
    if (!prev || !img.closest) return;
    if (img.closest('#tp-prev')) { clearTimeout(prevT); return; }
    if (isAvatar(img) && img.closest('[data-index]')) {
      clearTimeout(prevT);
      prevEl = img;
      prev.firstElementChild.src = img.src;
      prev.lastElementChild.textContent = img.alt;
      const r = img.getBoundingClientRect();
      prev.style.display = 'block';
      prev.style.left = Math.min(r.right + 12, innerWidth - 250) + 'px';
      prev.style.top = Math.max(8, Math.min(r.top - 60, innerHeight - 290)) + 'px';
    } else if (prev.style.display === 'block') {
      clearTimeout(prevT);
      prevT = setTimeout(() => { prev.style.display = 'none'; }, 120);
    }
  }, true);
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t.closest) return;
    const clk = t.closest('.tp-clk');
    if (clk) { e.preventDefault(); e.stopPropagation(); editTz(clk.dataset.tag); return; }
    if (document.body.classList.contains('tp-off-avatar')) return;
    if (t.closest('#tp-prev')) { if (prevEl) openBox(prevEl); $('#tp-prev').style.display = 'none'; return; }
    if (isAvatar(t) && !t.closest('[data-index]')) { e.preventDefault(); e.stopPropagation(); openBox(t); return; }
    if (e.altKey && isAvatar(t)) { e.preventDefault(); e.stopPropagation(); openBox(t); }
  }, true);

  // ================= МАРКЕРЫ =================
  let markers = [], mkLoaded = 0;
  async function loadMarkers(force) {
    if (!force && markers.length && Date.now() - mkLoaded < 120000) return markers;
    try {
      const r = await fetch(API + '/markers/', { headers: authH() });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      markers = Array.isArray(j) ? j : (j.items || j.data || []);
      mkLoaded = Date.now();
    } catch (e) { console.warn('[TP] markers', e); }
    return markers;
  }
  async function viaMenu(textRe, subTitle) {
    const row = rowOf(chatId());
    if (!row) return false;
    document.body.classList.add('tp-auto');
    try {
      const r = row.getBoundingClientRect();
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 20 }));
      const item = await waitFor(() => $$('[role=menuitem]').find(x => textRe.test(x.textContent)));
      if (!item) return false;
      item.click();
      if (subTitle) {
        const sub = await waitFor(() => $$('[role=menuitem]').find(x => x.textContent.trim() === subTitle));
        if (!sub) return false;
        sub.click();
      }
      return true;
    } finally {
      await sleep(350);
      document.body.classList.remove('tp-auto');
    }
  }
  async function markerApi(method, path) {
    const url = API + path;
    try {
      const r = await fetch(url, { method, headers: authH() });
      const body = await r.text().catch(() => '');
      if (!r.ok) console.warn('[TP] marker api', method, url, r.status, body);
      return { ok: r.ok, status: r.status, body };
    } catch (e) {
      console.warn('[TP] marker api network error', method, url, e);
      return { ok: false, status: 0, body: String(e) };
    }
  }
  function nudgeRefresh() {
    try { document.dispatchEvent(new Event('visibilitychange')); W.dispatchEvent(new Event('focus')); } catch (e) {}
  }
  async function setMarker(m) {
    closePop();
    const id = chatId();
    if (!id) return toast('Не определил id чата');
    const ok = await viaMenu(/Добавить маркер/, m.title);
    if (ok) return toast('Маркер: ' + m.title);
    const r = await markerApi('POST', `/markers/chats/${encodeURIComponent(id)}/${encodeURIComponent(m.id)}`);
    if (r.ok) { nudgeRefresh(); toast('Маркер: ' + m.title); }
    else toast(`Не удалось поставить маркер (${r.status || 'сеть'})`);
  }
  async function clearMarker() {
    closePop();
    const id = chatId();
    if (!id) return toast('Не определил id чата');
    const ok = await viaMenu(/Удалить маркер/);
    if (ok) return toast('Маркер снят');
    const r = await markerApi('DELETE', `/markers/chats/${encodeURIComponent(id)}`);
    if (r.ok) { nudgeRefresh(); toast('Маркер снят'); }
    else toast(`Не удалось снять маркер (${r.status || 'сеть'})`);
  }
  const markerIcon = color => `<svg width="14" height="14" viewBox="0 0 14 14" style="flex:0 0 auto"><circle cx="7" cy="7" r="6" fill="${esc(color || '#7c78ff')}"/></svg>`;

  async function openMkPop(btn) {
    const pop = $('#tp-mk-pop');
    await loadMarkers();
    pop.innerHTML = '';
    if (!markers.length) pop.innerHTML = '<button class="row" disabled>Маркеры не загрузились</button>';
    markers.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'row';
      b.innerHTML = `${markerIcon(m.color)}${esc(m.title)}${i < 9 ? `<kbd>Alt+${i + 1}</kbd>` : ''}`;
      b.onclick = () => setMarker(m);
      pop.appendChild(b);
    });
    pop.insertAdjacentHTML('beforeend', '<hr>');
    const c = document.createElement('button');
    c.className = 'row';
    c.innerHTML = `${markerIcon('#555')}Снять маркер<kbd>Alt+0</kbd>`;
    c.onclick = clearMarker;
    pop.appendChild(c);
    showPop(pop, btn);
  }

  let mkFilter = null, mkBusy = false;
  async function applyMarkerFilter(m) {
    if (mkBusy) return;
    const btn = $('button[aria-label="Фильтры"]');
    if (!btn) return toast('Кнопка «Фильтры» не найдена');
    mkBusy = true; renderMkBar();
    document.body.classList.add('tp-auto');
    let ok = false;
    try {
      btn.click();
      const input = await waitFor(() => $('input[placeholder="Выберите маркеры"]'), 2000);
      if (!input) throw new Error('no input');
      const root = input.closest('.MuiAutocomplete-root');
      const clr = root && root.querySelector('.MuiAutocomplete-clearIndicator');
      if (clr) { clr.click(); await sleep(120); }
      if (m) {
        const openList = () => { input.focus(); input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); };
        const findOpt = () => $$('[role=option]').find(o => o.textContent.trim() === m.title) || $$('[role=option]').find(o => o.textContent.includes(m.title));
        openList();
        let opt = await waitFor(findOpt, 800);
        if (!opt) {
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
          opt = await waitFor(findOpt, 800);
        }
        if (!opt) throw new Error('no option');
        opt.click();
        await sleep(150);
      }
      ok = true;
    } catch (e) { console.warn('[TP] marker filter', e); }
    finally {
      const bd = $('.MuiPopover-root>.MuiBackdrop-root');
      if (bd) bd.click();
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await sleep(300);
      document.body.classList.remove('tp-auto');
      mkBusy = false;
    }
    if (ok) mkFilter = m ? m.id : null; else toast('Не удалось применить фильтр, используйте кнопку «Фильтры»');
    renderMkBar();
  }
  function renderMkBar() {
    const bar = $('#tp-mkbar');
    if (!bar) return;
    const sig = JSON.stringify([markers.map(m => [m.id, m.title, m.color]), mkFilter, mkBusy]);
    if (bar.dataset.sig === sig) return;
    bar.dataset.sig = sig;
    bar.innerHTML = '';
    const wrap = $('#tp-mkwrap');
    if (!markers.length) { if (wrap) wrap.style.display = 'none'; return; }
    if (wrap) wrap.style.display = '';
    markers.forEach(m => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'c' + (mkFilter === m.id ? ' on' : '') + (mkBusy ? ' busy' : '');
      b.style.setProperty('--c', m.color || '#7c78ff');
      b.innerHTML = `<i style="background:${esc(m.color || '#7c78ff')}"></i>${esc(m.title)}`;
      b.onclick = () => applyMarkerFilter(mkFilter === m.id ? null : m);
      bar.appendChild(b);
    });
    if (mkFilter) {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'c x'; x.textContent = '✕ сбросить';
      x.onclick = () => applyMarkerFilter(null);
      bar.appendChild(x);
    }
    const on = bar.querySelector('.c.on');
    if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    updateMkArrows();
  }
  function updateMkArrows() {
    const bar = $('#tp-mkbar'), wrap = $('#tp-mkwrap');
    if (!bar || !wrap) return;
    const l = wrap.querySelector('.ar.l'), r = wrap.querySelector('.ar.r');
    l.classList.toggle('on', bar.scrollLeft > 4);
    r.classList.toggle('on', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4);
  }
  function injectMkBar() {
    if ($('#tp-mkwrap')) return;
    const tabs = $('[class*="_horizontal_"]');
    if (!tabs || !tabs.parentElement) return;
    const wrap = document.createElement('div');
    wrap.id = 'tp-mkwrap';
    wrap.innerHTML = '<button type="button" class="ar l" aria-label="Влево">‹</button><div id="tp-mkbar"></div><button type="button" class="ar r" aria-label="Вправо">›</button>';
    tabs.parentElement.insertBefore(wrap, tabs.nextSibling);
    const bar = wrap.querySelector('#tp-mkbar');
    const step = () => Math.max(120, bar.clientWidth * 0.7);
    wrap.querySelector('.ar.l').onclick = () => bar.scrollBy({ left: -step() });
    wrap.querySelector('.ar.r').onclick = () => bar.scrollBy({ left: step() });
    bar.addEventListener('scroll', updateMkArrows, { passive: true });
    window.addEventListener('resize', updateMkArrows);
    bar.addEventListener('wheel', e => {
      if (bar.scrollWidth <= bar.clientWidth) return;
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      e.preventDefault();
      bar.scrollLeft += d;
    }, { passive: false });
    let down = false, moved = false, sx = 0, sl = 0;
    bar.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; sx = e.clientX; sl = bar.scrollLeft;
    });
    window.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (!moved && Math.abs(dx) > 5) { moved = true; bar.classList.add('drag'); }
      if (moved) bar.scrollLeft = sl - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false; bar.classList.remove('drag');
      if (moved) setTimeout(() => { moved = false; }, 0);
    });
    bar.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    loadMarkers().then(renderMkBar);
  }

  // ================= ЧАСОВЫЕ ПОЯСА =================
  const TZ_RULES = [
    [/^(kolumb|colomb|kolum)/, 'America/Bogota', 'Колумбия'], [/^boliv/, 'America/La_Paz', 'Боливия'], [/^peru/, 'America/Lima', 'Перу'],
    [/^(ekvad|ecuad)/, 'America/Guayaquil', 'Эквадор'], [/^(chil)/, 'America/Santiago', 'Чили'], [/^argent/, 'America/Argentina/Buenos_Aires', 'Аргентина'],
    [/^(urug)/, 'America/Montevideo', 'Уругвай'], [/^(parag)/, 'America/Asuncion', 'Парагвай'], [/^(venes|venez)/, 'America/Caracas', 'Венесуэла'],
    [/^(meks|mex|mehik|mekh|marian-notas-bot)/, 'America/Mexico_City', 'Мексика'], [/^braz/, 'America/Sao_Paulo', 'Бразилия'], [/^panam/, 'America/Panama', 'Панама'],
    [/^(kostar|costar|kosta)/, 'America/Costa_Rica', 'Коста-Рика'], [/^(gvatem|guatem)/, 'America/Guatemala', 'Гватемала'], [/^(gondur|hondur)/, 'America/Tegucigalpa', 'Гондурас'],
    [/^salvad/, 'America/El_Salvador', 'Сальвадор'], [/^(nikarag|nicarag)/, 'America/Managua', 'Никарагуа'], [/^(kub|cuba)/, 'America/Havana', 'Куба'],
    [/^dominik/, 'America/Santo_Domingo', 'Доминикана'], [/^(puerto|puertor)/, 'America/Puerto_Rico', 'Пуэрто-Рико'], [/^(isp|espa|spai)/, 'Europe/Madrid', 'Испания'],
    [/^portug/, 'Europe/Lisbon', 'Португалия'], [/^(ital)/, 'Europe/Rome', 'Италия'], [/^(german|germ|gerr)/, 'Europe/Berlin', 'Германия'],
    [/^(fran)/, 'Europe/Paris', 'Франция'], [/^(turt|turk|turc|tyrk)/, 'Europe/Istanbul', 'Турция'], [/^(ssha|usa|amerik|america|unitedst)/, 'America/New_York', 'США'],
    [/^(kanad|canad)/, 'America/Toronto', 'Канада'], [/^(rossi|russ)/, 'Europe/Moscow', 'Россия'], [/^ukrain/, 'Europe/Kyiv', 'Украина'],
    [/^(kazah|kazak|kazah)/, 'Asia/Almaty', 'Казахстан']
  ];
  const baseOf = tag => String(tag || '').toLowerCase().replace(/[-_\s]*\d+$/, '').replace(/[^a-z]/g, '');
  const collapse = s => s.replace(/(.)\1+/g, '$1');
  const validTz = tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch (e) { return false; } };
  function parseTzInput(s) {
    s = String(s || '').trim();
    if (!s) return null;
    const m = /^(?:utc|gmt|мск)?\s*([+\-−])\s*(\d{1,2})$/i.exec(s);
    if (m) {
      const sign = m[1] === '+' ? '-' : '+';
      const n = parseInt(m[2], 10);
      if (n === 0) return 'UTC';
      if (n > 14) return null;
      return `Etc/GMT${sign}${n}`;
    }
    return validTz(s) ? s : null;
  }
  function resolveTz(tag) {
    const base = baseOf(tag);
    if (!base) return null;
    const over = LSj('tp_tz_over', {})[base];
    if (over && validTz(over)) return { tz: over, label: base };
    const n = collapse(base);
    for (const [re, tz, label] of TZ_RULES) if (re.test(n)) return { tz, label };
    return null;
  }
  function editTz(tag) {
    const base = baseOf(tag);
    if (!base) return;
    const cur = resolveTz(tag);
    const v = W.prompt(`Часовой пояс для «${base}»\nПример: America/Bogota или -5. Пусто: сбросить.`, cur ? cur.tz : '');
    if (v === null) return;
    const map = LSj('tp_tz_over', {});
    if (!v.trim()) delete map[base];
    else {
      const tz = parseTzInput(v);
      if (!tz) return toast('Не распознал часовой пояс');
      map[base] = tz;
    }
    LS('tp_tz_over', JSON.stringify(map));
    updateClocks();
  }
  const fmtCache = {};
  function wall(tz, d) {
    const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    const p = {};
    f.formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  }
  const offMin = (tz, d) => (wall(tz, d) - Math.floor(d.getTime() / 1000) * 1000) / 60000;
  function fmtClock(tag) {
    const r = resolveTz(tag);
    if (!r) return { html: '🕒 <b>?</b>', title: `Часовой пояс для «${tag}» не определен. Клик: задать`, night: false };
    const now = new Date();
    const w = new Date(wall(r.tz, now));
    const H = w.getUTCHours();
    const hh = String(H).padStart(2, '0'), mm = String(w.getUTCMinutes()).padStart(2, '0');
    const delta = Math.round(offMin(r.tz, now) - offMin('Europe/Moscow', now)) / 60;
    const night = H < 8 || H >= 22;
    const ds = delta === 0 ? 'как МСК' : 'МСК' + (delta > 0 ? '+' : '−') + String(Math.abs(delta)).replace('.', ',') + 'ч';
    return { html: `${night ? '🌙' : '☀️'} <b>${hh}:${mm}</b> <small>${ds}</small>`, title: `${r.label}: у клиента ${hh}:${mm} (${ds}). Клик: изменить`, night };
  }
  function paintClock(el, tag) {
    if (!el) return;
    if (!tag) { if (el.innerHTML) { el.innerHTML = ''; el.dataset.v = ''; } return; }
    const f = fmtClock(tag);
    if (el.dataset.v !== f.html) { el.innerHTML = f.html; el.dataset.v = f.html; }
    el.title = f.title;
    el.dataset.tag = tag;
    el.classList.toggle('night', f.night);
    el.classList.toggle('unk', /\?/.test(f.html));
  }
  function readBotTag() {
    const h = $$('h6').find(x => x.textContent.trim() === 'Бот');
    const p = h && h.nextElementSibling;
    return p && p.textContent.trim() ? { tag: p.textContent.trim(), host: h.parentElement } : null;
  }
  function currentTag() {
    const id = chatId();
    const bt = readBotTag();
    const cache = LSj('tp_bot_tags', {});
    if (bt && id) {
      if (cache[id] !== bt.tag) { cache[id] = bt.tag; LS('tp_bot_tags', JSON.stringify(cache)); }
      return bt.tag;
    }
    return cache[id] || '';
  }
  function updateClocks() {
    const tag = currentTag();
    paintClock($('#tp-clk-head'), tag);
    const bt = readBotTag();
    if (bt) {
      let el = bt.host.nextElementSibling;
      if (!el || !el.classList.contains('tp-clk')) {
        el = document.createElement('span'); el.className = 'tp-clk'; el.style.margin = '4px 0 6px';
        bt.host.insertAdjacentElement('afterend', el);
      }
      paintClock(el, bt.tag);
    }
  }

  // ================= ТЕГИ ЧАТОВ =================
  const LS_KEY = 'tp_notes_v2';
  const CHIP_ATTR = 'data-tp-note';
  const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const SYNC_ON = !/PASTE_/.test(SYNC_URL);
  const info = (...a) => console.log('[TP-notes]', ...a);
  const warn = (...a) => console.warn('[TP-notes]', ...a);

  let db = { notes: {}, names: {}, dirty: {} };
  try {
    const raw = JSON.parse(LS(LS_KEY) || LS('tp_notes_v1') || 'null');
    if (raw && raw.notes && raw.names) db = Object.assign(db, raw);
  } catch (e) {}
  for (const id in db.notes) {
    const n = db.notes[id];
    if (!n.ts) { n.ts = Date.now(); n.by = n.by || USER; db.dirty[id] = 1; }
  }
  let saveTimer = 0;
  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { LS(LS_KEY, JSON.stringify(db)); }, 300);
  }
  function setNote(uuid, name, text) {
    text = (text || '').trim();
    const prev = db.notes[uuid];
    if (prev && prev.t === text) return false;
    if (!prev && !text) return false;
    db.notes[uuid] = { t: text, name: name || (prev && prev.name) || '', ts: Date.now(), by: USER };
    if (name) db.names[name] = uuid;
    db.dirty[uuid] = 1;
    persist();
    schedulePush(1500);
    return true;
  }

  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const p2 = n => String(n).padStart(2, '0');
  function fmtDm(d, mo, y, hh, mm) {
    let s = p2(d) + '.' + p2(mo);
    if (y && y !== new Date().getFullYear()) s += '.' + y;
    if (hh != null && (+hh || +mm)) s += ' ' + p2(hh) + ':' + p2(mm);
    return s;
  }
  function normalizeNote(raw) {
    if (raw == null) return '';
    if (typeof raw === 'number') {
      if (raw > 30000 && raw < 80000) {
        const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(raw) * 86400000);
        return fmtDm(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear());
      }
      return String(raw);
    }
    const s = String(raw).trim();
    let m = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{4})(?:\s+(\d{2}):(\d{2}))?/.exec(s);
    if (m && MONTHS[m[1].toLowerCase()]) return fmtDm(+m[2], MONTHS[m[1].toLowerCase()], +m[3], m[4], m[5]);
    m = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/.exec(s);
    if (m) {
      const d = new Date(s);
      if (!isNaN(d)) {
        const w = new Date(wall(SHEET_TZ, d));
        return fmtDm(w.getUTCDate(), w.getUTCMonth() + 1, w.getUTCFullYear(), w.getUTCHours(), w.getUTCMinutes());
      }
    }
    return s;
  }

  const tagTz = () => (LS('tp_tag_tz') === 'kz' ? 'Asia/Almaty' : 'Europe/Moscow');
  function todayInfo() {
    const w = new Date(wall(tagTz(), new Date()));
    const y = w.getUTCFullYear();
    return { y, dn: Date.UTC(y, w.getUTCMonth(), w.getUTCDate()) / 86400000 };
  }
  function parseTagDate(text) {
    const m = /(?:^|[^\d])(\d{1,2})[./](\d{1,2})(?:[./](\d{4}|\d{2}))?(?!\d)/.exec(String(text || ''));
    if (!m) return null;
    const d = +m[1], mo = +m[2];
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    let y = m[3] ? +m[3] : 0;
    if (y && y < 100) y += 2000;
    return { d, mo, y };
  }
  function tagCalc(text, ti) {
    const p = parseTagDate(text);
    if (!p) return null;
    let y = p.y;
    if (!y) {
      y = ti.y;
      const dn0 = Date.UTC(y, p.mo - 1, p.d) / 86400000;
      if (dn0 < ti.dn - 180) y++;
      else if (dn0 > ti.dn + 185) y--;
    }
    const dn = Date.UTC(y, p.mo - 1, p.d) / 86400000;
    return { dn, st: dn === ti.dn ? 'today' : dn < ti.dn ? 'past' : 'future' };
  }
  function tagEntries() {
    const ti = todayInfo();
    const out = { today: [], past: [] };
    for (const id in db.notes) {
      const n = db.notes[id];
      if (!n || !n.t) continue;
      const c = tagCalc(n.t, ti);
      if (!c) continue;
      if (c.st === 'today') out.today.push({ id, name: n.name, t: n.t, dn: c.dn });
      else if (c.st === 'past') out.past.push({ id, name: n.name, t: n.t, dn: c.dn });
    }
    out.today.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    out.past.sort((a, b) => b.dn - a.dn);
    return out;
  }

  function http(method, url, body) {
    return new Promise((resolve, reject) => {
      const parse = txt => { try { resolve(JSON.parse(txt)); } catch (e) { reject(new Error('не JSON: ' + String(txt).slice(0, 120))); } };
      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method, url, data: body, timeout: 25000,
          headers: body ? { 'Content-Type': 'text/plain;charset=utf-8' } : {},
          onload: r => parse(r.responseText),
          onerror: () => reject(new Error('сетевая ошибка')),
          ontimeout: () => reject(new Error('таймаут'))
        });
      } else {
        fetch(url, { method, body, headers: body ? { 'Content-Type': 'text/plain;charset=utf-8' } : {} })
          .then(r => r.text()).then(parse).catch(reject);
      }
    });
  }

  let pushing = false, pushTimer = 0, lastPull = 0;
  function schedulePush(delay) {
    if (!SYNC_ON) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, delay);
  }
  async function push() {
    const ids = Object.keys(db.dirty);
    if (!SYNC_ON || !ids.length || pushing) return;
    pushing = true;
    const items = ids.filter(id => db.notes[id]).map(id => {
      const n = db.notes[id];
      return { id, name: n.name, note: n.t, by: n.by, ts: n.ts };
    });
    try {
      const j = await http('POST', SYNC_URL, JSON.stringify({ token: TOKEN, items }));
      if (j.ok) {
        for (const it of items) if (db.notes[it.id] && db.notes[it.id].ts === it.ts) delete db.dirty[it.id];
        persist();
        info('отправлено заметок:', items.length);
      } else { warn('сервер отклонил запись:', j.error); schedulePush(30000); }
    } catch (e) { warn('ошибка отправки:', e.message); schedulePush(30000); }
    pushing = false;
  }
  async function pull() {
    if (!SYNC_ON) return;
    lastPull = Date.now();
    try {
      const j = await http('GET', SYNC_URL + '?token=' + encodeURIComponent(TOKEN));
      if (!j.ok) { warn('сервер отклонил чтение:', j.error); return; }
      let changed = false;
      for (const row of j.rows) {
        const id = String(row.id).toLowerCase();
        if (!UUID_RE.test(id)) continue;
        if (row.name && db.names[row.name] !== id) { db.names[row.name] = id; changed = true; }
        const loc = db.notes[id];
        if (loc && (loc.ts >= row.ts || db.dirty[id])) continue;
        const note = normalizeNote(row.note);
        if (!loc && !note) continue;
        db.notes[id] = { t: note, name: row.name, ts: row.ts, by: row.by };
        changed = true;
      }
      if (changed) { persist(); tick(); }
    } catch (e) { warn('ошибка чтения:', e.message); }
  }
  async function syncAll() { await push(); await pull(); }

  function readPanel() {
    const input = document.querySelector('input[placeholder="ID"]');
    if (!input) return null;
    let el = input.parentElement, h6 = null;
    for (let i = 0; i < 12 && el; i++, el = el.parentElement) {
      h6 = el.querySelector('h6');
      if (h6) break;
    }
    if (!el || !h6) return null;
    let uuid = null;
    for (const s of el.querySelectorAll('span')) {
      const m = /^ID:\s*([0-9a-f-]{36})/i.exec(s.textContent.trim());
      if (m) { uuid = m[1].toLowerCase(); break; }
    }
    if (!uuid) return null;
    return { input, uuid, name: h6.textContent.trim() };
  }

  document.addEventListener('input', e => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.placeholder !== 'ID') return;
    const p = readPanel();
    if (p && p.input === t && setNote(p.uuid, p.name, t.value)) tick();
  }, true);

  let lastSeen = { uuid: null, val: null, n: 0 };
  function syncPanel() {
    const p = readPanel();
    if (!p) { lastSeen.uuid = null; return; }
    const v = p.input.value;
    if (lastSeen.uuid === p.uuid && lastSeen.val === v) lastSeen.n++;
    else lastSeen = { uuid: p.uuid, val: v, n: 1 };
    if (v && lastSeen.n === 2 && setNote(p.uuid, p.name, v)) tick();
  }

  const findItems = () => document.querySelectorAll('div[data-index][style*="position"]');
  function noteFor(name) {
    const u = db.names[name];
    return u && db.notes[u] && db.notes[u].t ? db.notes[u] : null;
  }
  function renderTags() {
    const ti = todayInfo();
    const useToday = getSetting('tp_tagdate', true), usePast = getSetting('tp_tagpast', true);
    for (const item of findItems()) {
      const nameP = item.querySelector('p');
      if (!nameP) continue;
      const row = nameP.parentElement;
      const name = (nameP.firstChild ? nameP.firstChild.textContent : nameP.textContent).trim();
      const note = noteFor(name);
      let chip = row.querySelector(':scope > [' + CHIP_ATTR + ']');
      if (!note) { if (chip) chip.remove(); continue; }
      if (!chip) {
        chip = document.createElement('span');
        chip.setAttribute(CHIP_ATTR, '');
        row.appendChild(chip);
      }
      if (chip.textContent !== note.t) chip.textContent = note.t;
      const c = tagCalc(note.t, ti);
      let s = c ? c.st : '';
      if (s === 'today' && !useToday) s = '';
      if (s === 'past' && !usePast) s = '';
      chip.classList.toggle('today', s === 'today');
      chip.classList.toggle('past', s === 'past');
      const title = note.t + (s === 'today' ? '\nПуш сегодня' : s === 'past' ? '\nДата прошла' : '') + (note.by ? '\n· ' + note.by : '');
      if (chip.title !== title) chip.title = title;
    }
  }

  function openFromTag(e) {
    const r = rowOf(e.id);
    if (r) { r.click(); return; }
    const hit = $$('[data-index]').find(w => {
      const p = w.querySelector('p');
      return p && (p.firstChild ? p.firstChild.textContent : p.textContent).trim() === e.name;
    });
    if (hit) {
      const t = hit.querySelector('[data-testid^="chat-row-"]') || (hit.firstElementChild && hit.firstElementChild.firstElementChild);
      if (t) { t.click(); return; }
    }
    openChat(e.id);
  }
  function updateTodayBtn() {
    const btn = $('#tp-today-btn');
    if (!btn) return;
    const e = tagEntries();
    const n = e.today.length;
    btn.classList.toggle('has', n > 0);
    const nEl = btn.querySelector('.n');
    if (nEl && nEl.textContent !== String(n)) nEl.textContent = n;
    const zone = tagTz() === 'Asia/Almaty' ? 'Казахстан' : 'МСК';
    const title = `Пуши на сегодня: ${n}, прошедших дат: ${e.past.length} (${zone}). Alt+T`;
    if (btn.title !== title) btn.title = title;
  }
  function renderTodayPop() {
    const pop = $('#tp-today-pop');
    const e = tagEntries();
    const zone = tagTz() === 'Asia/Almaty' ? 'Казахстан' : 'МСК';
    pop.innerHTML = `<h4>Пуш сегодня (${zone}): ${e.today.length}</h4><div id="tp-td-today"></div><hr><h4>Прошедшие даты: ${e.past.length}</h4><div id="tp-td-past"></div>`;
    const fill = (sel, list, due) => {
      const box = $(sel, pop);
      if (!list.length) { box.innerHTML = '<div style="color:var(--tp-dim);font-size:12px;padding:4px 6px">Пусто</div>'; return; }
      list.slice(0, 40).forEach(x => {
        const it = document.createElement('div');
        it.className = 'tp-rem-item' + (due ? ' due' : '');
        it.innerHTML = `<div class="t"><b>${esc(x.name || x.id)}</b><span>${esc(x.t)}</span></div>`;
        it.querySelector('.t').onclick = () => { closePop(); openFromTag(x); };
        box.appendChild(it);
      });
    };
    fill('#tp-td-today', e.today, false);
    fill('#tp-td-past', e.past, true);
  }
  function toggleToday(btn) {
    const pop = $('#tp-today-pop');
    const open = pop.classList.contains('on');
    closePop();
    if (!open) { renderTodayPop(); showPop(pop, btn || $('#tp-today-btn')); }
  }

  // ================= НАПОМИНАНИЯ =================
  const remLoad = () => LSj('tp_rem', []);
  const remSave = a => LS('tp_rem', JSON.stringify(a));
  function fmtWhen(at) { return new Date(at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function fmtRel(at) {
    const d = Math.round((at - Date.now()) / 60000);
    if (d <= 0) return 'пора';
    if (d < 60) return `через ${d} мин`;
    if (d < 1440) return `через ${Math.floor(d / 60)} ч ${d % 60} мин`;
    return `через ${Math.floor(d / 1440)} д`;
  }
  function askNotif() { try { if ('Notification' in W && W.Notification.permission === 'default') W.Notification.requestPermission(); } catch (e) {} }
  function beep() {
    try {
      const A = W.AudioContext || W.webkitAudioContext;
      const c = new A();
      [0, 0.18].forEach((t, i) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = i ? 988 : 784; o.connect(g); g.connect(c.destination);
        g.gain.setValueAtTime(0.0001, c.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.18, c.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + 0.16);
        o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.17);
      });
      setTimeout(() => c.close && c.close(), 800);
    } catch (e) {}
  }
  function addRem(at, note) {
    const a = remLoad();
    a.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), chatId: chatId(), name: curName(), at, note: note || '', fired: false });
    remSave(a);
    askNotif();
    toast('Напоминание: ' + fmtWhen(at));
    closePop();
    updateRemBadge();
  }
  function openChat(id) { if (id) location.hash = '#' + id; }
  function openChatTab(id) { if (!id) return; W.open(location.origin + location.pathname + location.search + '#' + id, '_blank'); }
  function showAlert(r) {
    const box = $('#tp-alerts');
    if (!box || box.querySelector(`[data-id="${r.id}"]`)) return;
    const el = document.createElement('div');
    el.className = 'tp-alert';
    el.dataset.id = r.id;
    el.innerHTML = `<b>⏰ ${esc(r.name)}</b><div class="note">${esc(r.note || 'Вернуться к чату')}</div>
      <div class="acts"><button class="tp-btn pri" data-a="open">Открыть</button><button class="tp-btn" data-a="tab">↗ В новой вкладке</button><button class="tp-btn" data-a="snz">+15 мин</button><button class="tp-btn" data-a="done">Готово</button></div>`;
    el.onclick = e => {
      const a = e.target.dataset && e.target.dataset.a;
      if (!a) return;
      const list = remLoad();
      const i = list.findIndex(x => x.id === r.id);
      if (a === 'open') openChat(r.chatId);
      if (a === 'tab') openChatTab(r.chatId);
      if (a === 'snz' && i >= 0) { list[i].at = Date.now() + 15 * 60000; list[i].fired = false; remSave(list); }
      if (a === 'done' && i >= 0) { list.splice(i, 1); remSave(list); }
      if (a !== 'open' && a !== 'tab') el.remove();
      updateRemBadge();
    };
    box.appendChild(el);
  }
  function checkRem() {
    const list = remLoad();
    let changed = false;
    list.forEach(r => {
      if (!r.fired && r.at <= Date.now()) {
        r.fired = true; changed = true;
        showAlert(r);
        beep();
        try {
          if ('Notification' in W && W.Notification.permission === 'granted') {
            const n = new W.Notification('⏰ ' + r.name, { body: r.note || 'Вернуться к чату' });
            n.onclick = () => { W.focus(); openChat(r.chatId); };
          }
        } catch (e) {}
      }
    });
    if (changed) remSave(list);
    updateRemBadge();
  }
  function updateRemBadge() {
    const btn = $('#tp-rem-btn');
    if (!btn) return;
    const list = remLoad();
    const n = list.length;
    btn.classList.toggle('has', n > 0);
    const nEl = btn.querySelector('.n');
    if (nEl && nEl.textContent !== String(n)) nEl.textContent = n;
    btn.classList.toggle('here', list.some(r => r.chatId === chatId()));
  }
  function tomorrowAt(hour, tz) {
    const now = new Date();
    const w = new Date(wall(tz, now));
    const target = Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate() + 1, hour, 0, 0);
    return target - offMin(tz, now) * 60000;
  }
  function renderRemPop() {
    const pop = $('#tp-rem-pop');
    const r = resolveTz(currentTag());
    const toLocalInput = ms => { const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
    pop.innerHTML = `
      <h4>Напомнить про: ${esc(curName())}</h4>
      <div class="tp-grid">
        <button class="tp-btn" data-m="15">через 15 мин</button><button class="tp-btn" data-m="30">через 30 мин</button>
        <button class="tp-btn" data-m="60">через 1 час</button><button class="tp-btn" data-m="180">через 3 часа</button>
        <button class="tp-btn" data-t="msk">завтра 10:00 МСК</button>
        ${r ? '<button class="tp-btn" data-t="cl">завтра 10:00 у клиента</button>' : ''}
      </div>
      <input type="datetime-local" id="tp-rem-dt" value="${toLocalInput(Date.now() + 3600000)}">
      <input type="text" id="tp-rem-note" placeholder="Заметка (необязательно)">
      <button class="tp-btn pri" id="tp-rem-set" style="width:100%;margin-top:4px">Поставить на выбранное время</button>
      <hr><h4>Активные (${remLoad().length})</h4><div id="tp-rem-list"></div>`;
    const note = () => $('#tp-rem-note').value.trim();
    pop.querySelectorAll('[data-m]').forEach(b => b.onclick = () => addRem(Date.now() + parseInt(b.dataset.m, 10) * 60000, note()));
    pop.querySelectorAll('[data-t]').forEach(b => b.onclick = () => addRem(tomorrowAt(10, b.dataset.t === 'cl' && r ? r.tz : 'Europe/Moscow'), note()));
    $('#tp-rem-set').onclick = () => {
      const v = new Date($('#tp-rem-dt').value).getTime();
      if (!v || isNaN(v)) return toast('Укажите дату и время');
      addRem(v, note());
    };
    const listEl = $('#tp-rem-list');
    const list = remLoad().sort((a, b) => a.at - b.at);
    if (!list.length) listEl.innerHTML = '<div style="color:var(--tp-dim);font-size:12px;padding:4px 6px">Пока пусто</div>';
    list.forEach(x => {
      const it = document.createElement('div');
      it.className = 'tp-rem-item' + (x.at <= Date.now() ? ' due' : '');
      it.innerHTML = `<div class="t"><b>${esc(x.name)}</b><span>${fmtWhen(x.at)} · ${x.at <= Date.now() ? 'пора' : fmtRel(x.at)}${x.note ? ' · ' + esc(x.note) : ''}</span></div><button class="tab" title="Открыть в новой вкладке">↗</button><button class="del" title="Удалить">✕</button>`;
      it.querySelector('.t').onclick = () => { closePop(); openChat(x.chatId); };
      it.querySelector('.tab').onclick = e => { e.stopPropagation(); openChatTab(x.chatId); };
      it.querySelector('.del').onclick = e => {
        e.stopPropagation();
        remSave(remLoad().filter(y => y.id !== x.id));
        updateRemBadge(); renderRemPop();
      };
      listEl.appendChild(it);
    });
  }

  // ================= СТАТИСТИКА РАБОТЫ =================
  const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const statsLoad = () => { const x = LSj('tp_stats', null); return x && x.day === todayKey() ? x : { day: todayKey(), replies: 0, sum: 0, n: 0, max: 0, chats: {}, seen: [] }; };
  const statsSave = x => LS('tp_stats', JSON.stringify(x));
  const parseHM = t => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const bubbleTime = b => { const el = b.querySelector('time') || b.querySelector('[data-no-copy]') || b; return el ? parseHM(el.textContent) : null; };
  const fmtMin = m => m == null ? '-' : m < 1 ? '<1 мин' : m < 60 ? Math.round(m) + ' мин' : Math.floor(m / 60) + ' ч ' + Math.round(m % 60) + ' мин';

  let lastOverdue = 0;

  function statsSummary() {
    const x = statsLoad();
    return { replies: x.replies, chats: Object.keys(x.chats).length, avg: x.n ? x.sum / x.n : null, max: x.n ? x.max : null, overdue: lastOverdue };
  }

  function trackReplies() {
    const list = $$('[data-message-bubble].tp-out:not([data-tps])');
    if (!list.length) return;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    let x = null;
    list.forEach(b => {
      b.dataset.tps = '1';
      const t = bubbleTime(b);
      if (t === null) return;
      let age = nowMin - t; if (age < 0) age += 1440;
      if (age > 5) return;

      const key = chatId() + '|' + t + '|' + (b.textContent || '').slice(0, 40);
      x = x || statsLoad();
      if (x.seen.includes(key)) return;

      x.seen.push(key); if (x.seen.length > 500) x.seen.shift();
      x.replies++; x.chats[chatId()] = 1;

      const all = $$('[data-message-bubble]');
      let prev = null;
      for (let k = all.indexOf(b) - 1; k >= 0; k--) {
        if (!all[k].classList.contains('tp-out')) { prev = all[k]; break; }
      }
      const pt = prev ? bubbleTime(prev) : null;
      if (pt !== null) {
        let dt = t - pt; if (dt < 0) dt += 1440;
        if (dt <= 720) { x.sum += dt; x.n++; x.max = Math.max(x.max, dt); }
      }
    });
    if (x) statsSave(x);
  }

  function statsToast() {
    const x = statsSummary();
    toast(`Смена: ответов ${x.replies}, чатов ${x.chats}, ср. ответ ${fmtMin(x.avg)}, просрочено ${x.overdue}`);
  }

  // ================= ИНТЕГРАЦИЯ TransDesk (ПЕРЕВОД И ИИ) =================
  function translateTextGoogle(text, targetLang) {
    return new Promise(resolve => {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
      GM_xmlhttpRequest({
        method: 'GET', url, timeout: 10000,
        onload: function (response) {
          try {
            const data = JSON.parse(response.responseText);
            const translation = (data && data[0]) ? data[0].map(part => part && part[0] ? part[0] : '').join('') : '';
            resolve(translation || text);
          } catch (e) { resolve(text); }
        },
        onerror: function () { resolve(text); }
      });
    });
  }

  async function generateAiReply(clientText) {
    const provider = LS('tp_ai_provider') || 'openrouter';
    const apiKey = LS('tp_ai_key') || '';
    const model = LS('tp_ai_model') || 'google/gemma-2-9b-it:free';
    const targetLang = LS('tp_trans_lang') || 'ru';

    if (!apiKey) return toast('Укажите API ключ ИИ в настройках (⚙)');

    toast('Генерация ответа ИИ...');
    const prompt = `You are a helpful, polite support/sales agent. The client wrote: "${clientText}". Write a short, ready-to-send reply in ${targetLang}. Output ONLY the reply text, no explanations or quotes.`;

    const requestData = {
      method: 'POST',
      timeout: 15000,
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({
        model: model,
        messages: [{ role: 'system', content: prompt }, { role: 'user', content: clientText }],
        temperature: 0.3,
        max_tokens: 512
      })
    };

    if (provider === 'openrouter') {
      requestData.url = 'https://openrouter.ai/api/v1/chat/completions';
      requestData.headers['Authorization'] = `Bearer ${apiKey}`;
      requestData.headers['HTTP-Referer'] = window.location.href;
    } else {
      requestData.url = 'https://integrate.api.nvidia.com/v1/chat/completions';
      requestData.headers['Authorization'] = `Bearer ${apiKey}`;
    }

    GM_xmlhttpRequest({
      ...requestData,
      onload: function(response) {
        try {
          const data = JSON.parse(response.responseText);
          let reply = '';
          if (data.choices && data.choices[0] && data.choices[0].message) {
            reply = data.choices[0].message.content.trim();
          } else if (data.error) {
            return toast('Ошибка ИИ: ' + (data.error.message || 'Неверный ответ'));
          }

          if (!reply) return toast('ИИ вернул пустой ответ');

          // Вставляем в поле ввода CRM
          const input = document.querySelector('textarea[placeholder*="Сообщение"], input[placeholder*="Сообщение"], [contenteditable="true"]');
          if (input) {
            input.focus();
            const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set || Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            if (proto) {
              proto.call(input, reply);
            } else {
              input.value = reply;
            }
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            toast('Ответ вставлен в поле ввода!');
          } else {
            toast('Поле ввода не найдено');
          }
        } catch (e) {
          toast('Ошибка парсинга ответа ИИ');
        }
      },
      onerror: function() { toast('Ошибка соединения с ИИ'); },
      ontimeout: function() { toast('Таймаут ответа от ИИ'); }
    });
  }

  function injectMessageActions() {
    if (!getSetting('tp_translate', true)) return;
    $$('[data-message-bubble]:not(.tp-out):not(.tp-actions-added)').forEach(bubble => {
      bubble.classList.add('tp-actions-added');
      bubble.style.position = 'relative';

      const actions = document.createElement('div');
      actions.className = 'tp-msg-actions';
      actions.innerHTML = `
        <button class="tp-msg-btn tp-btn-translate" title="Перевести">🌐</button>
        <button class="tp-msg-btn tp-btn-ai" title="Ответить с ИИ">🤖</button>
      `;
      bubble.appendChild(actions);

      actions.querySelector('.tp-btn-translate').onclick = async (e) => {
        e.stopPropagation();
        const btn = e.target;
        if (btn.classList.contains('loading')) return;
        btn.classList.add('loading');
        btn.textContent = '⏳';

        const text = bubble.innerText;
        const targetLang = LS('tp_trans_lang') || 'ru';
        const translated = await translateTextGoogle(text, targetLang);

        // Удаляем старый перевод если есть
        const oldTrans = bubble.querySelector('.tp-translated-text');
        if (oldTrans) oldTrans.remove();

        const transDiv = document.createElement('div');
        transDiv.className = 'tp-translated-text';
        transDiv.textContent = translated;
        bubble.appendChild(transDiv);

        btn.classList.remove('loading');
        btn.textContent = '🌐';
      };

      actions.querySelector('.tp-btn-ai').onclick = (e) => {
        e.stopPropagation();
        const btn = e.target;
        if (btn.classList.contains('loading')) return;
        btn.classList.add('loading');
        btn.textContent = '⏳';

        const text = bubble.innerText;
        generateAiReply(text).finally(() => {
          btn.classList.remove('loading');
          btn.textContent = '🤖';
        });
      };
    });
  }

  // ================= НАСТРОЙКИ UI =================
  function renderSettings() {
    const pop = $('#tp-settings-pop');
    const st0 = statsSummary();
    pop.innerHTML = `<h4>Статистика за сегодня</h4>
      <div class="tp-stats">
        <div><b>${st0.replies}</b><span>ответов</span></div>
        <div><b>${st0.chats}</b><span>чатов</span></div>
        <div><b>${fmtMin(st0.avg)}</b><span>ср. ответ</span></div>
        <div><b>${st0.overdue}</b><span>просрочено</span></div>
      </div>
      <div class="tp-note">Считаются исходящие сообщения, появившиеся в открытых чатах. (Alt+S для всплывающего итога)</div>
      <h4>Тема оформления</h4>`;

    const th = document.createElement('div');
    th.className = 'tp-themes';
    const cur = LS('tp_theme') || 'default';
    Object.entries(THEMES).forEach(([k, t]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tp-sw' + (cur === k ? ' on' : '');
      b.title = t.label;
      b.style.background = t.sw[0];
      b.innerHTML = `<i style="background:${t.sw[1]}"></i>`;
      b.onclick = () => { applyTheme(k); renderSettings(); };
      th.appendChild(b);
    });
    pop.appendChild(th);

    pop.insertAdjacentHTML('beforeend', '<h4>Функции</h4>');
    SETTINGS.forEach(s => {
      const row = document.createElement('div');
      row.className = 'tp-setting-row';
      row.innerHTML = `<span class="tp-setting-label">${s.label}</span>
        <label class="tp-switch"><input type="checkbox" ${getSetting(s.key, s.def) ? 'checked' : ''} data-setting="${s.key}"><span class="tp-slider"></span></label>`;
      row.querySelector('input').addEventListener('change', e => { setSetting(s.key, e.target.checked); applySettings(); tick(); });
      pop.appendChild(row);
    });

    // Секция ИИ и Перевода (из TransDesk)
    pop.insertAdjacentHTML('beforeend', `
      <h4>🌐 Перевод и ИИ-ответы</h4>
      <div class="tp-setting-row"><span class="tp-setting-label">Провайдер ИИ</span>
        <select id="tp_ai_provider" style="width:150px"><option value="openrouter">OpenRouter</option><option value="nvidia">NVIDIA</option></select>
      </div>
      <div class="tp-setting-row"><span class="tp-setting-label">API Ключ</span>
        <input type="password" id="tp_ai_key" style="width:150px;margin:0" placeholder="sk-... или nvapi-...">
      </div>
      <div class="tp-setting-row"><span class="tp-setting-label">Модель ИИ</span>
        <input type="text" id="tp_ai_model" style="width:150px;margin:0" value="google/gemma-2-9b-it:free">
      </div>
      <div class="tp-setting-row"><span class="tp-setting-label">Язык перевода</span>
        <select id="tp_trans_lang" style="width:150px"><option value="ru">Русский</option><option value="es">Español</option><option value="en">English</option></select>
      </div>
    `);

    // Заполняем значения из LS
    $('#tp_ai_provider').value = LS('tp_ai_provider') || 'openrouter';
    $('#tp_ai_key').value = LS('tp_ai_key') || '';
    $('#tp_ai_model').value = LS('tp_ai_model') || 'google/gemma-2-9b-it:free';
    $('#tp_trans_lang').value = LS('tp_trans_lang') || 'ru';

    // Сохранение значений ИИ
    $('#tp_ai_provider').addEventListener('change', e => LS('tp_ai_provider', e.target.value));
    $('#tp_ai_key').addEventListener('change', e => LS('tp_ai_key', e.target.value.trim()));
    $('#tp_ai_model').addEventListener('change', e => LS('tp_ai_model', e.target.value.trim()));
    $('#tp_trans_lang').addEventListener('change', e => LS('tp_trans_lang', e.target.value));

    const cr = document.createElement('div');
    cr.className = 'tp-setting-row';
    cr.innerHTML = `<span class="tp-setting-label">Часы клиента</span><select style="width:150px"><option value="both">Везде</option><option value="head">В шапке</option><option value="panel">Под ботом</option><option value="off">Выкл</option></select>`;
    const csel = cr.querySelector('select');
    csel.value = clockMode();
    csel.addEventListener('change', () => { LS('tp_clock_mode', csel.value); applySettings(); tick(); });
    pop.appendChild(cr);

    const ib = document.createElement('div');
    ib.className = 'tp-setting-row';
    ib.innerHTML = `<span class="tp-setting-label">Текст кнопки в поле ID</span><input type="text" style="width:90px;margin:0" value="${esc(idBtnText())}">`;
    ib.querySelector('input').addEventListener('change', e => { LS('tp_idbtn_text', e.target.value.trim()); tick(); });
    pop.appendChild(ib);

    const tz = document.createElement('div');
    tz.className = 'tp-setting-row';
    tz.innerHTML = `<span class="tp-setting-label">Часовой пояс для дат тегов</span><select style="width:150px"><option value="msk">МСК</option><option value="kz">Казахстан</option></select>`;
    const sel = tz.querySelector('select');
    sel.value = LS('tp_tag_tz') === 'kz' ? 'kz' : 'msk';
    sel.addEventListener('change', () => { LS('tp_tag_tz', sel.value); tick(); });
    pop.appendChild(tz);

    const od = document.createElement('div');
    od.className = 'tp-setting-row';
    od.innerHTML = `<span class="tp-setting-label">Просрочка после (мин)</span><input type="number" class="tp-num" min="1" max="1440" value="${odMin()}">`;
    od.querySelector('input').addEventListener('change', e => { LS('tp_od_min', String(Math.max(1, parseInt(e.target.value, 10) || 30))); tick(); });
    pop.appendChild(od);

    pop.insertAdjacentHTML('beforeend', '<hr><div class="tp-grid"><button class="tp-btn" id="tp-stat-reset">Сбросить статистику</button></div>');
    $('#tp-stat-reset').onclick = () => { LS('tp_stats', ''); renderSettings(); toast('Статистика сброшена'); };
  }

  function injectUIButtons() {
    const add = $('button[data-add="true"]');
    if (!add || $('#tp-mk-btn')) return;
    const host = add.parentElement;

    const sBtn = document.createElement('button');
    sBtn.id = 'tp-settings-btn'; sBtn.className = 'tp-hbtn'; sBtn.type = 'button';
    sBtn.title = 'Настройки TrafPilot UI+';
    sBtn.textContent = '⚙';
    sBtn.onclick = e => {
      e.stopPropagation();
      const pop = $('#tp-settings-pop');
      const open = pop.classList.contains('on');
      closePop();
      if (!open) { renderSettings(); showPop(pop, sBtn); }
    };

    const rBtn = document.createElement('button');
    rBtn.id = 'tp-rem-btn'; rBtn.className = 'tp-hbtn'; rBtn.type = 'button';
    rBtn.title = 'Напоминания (Alt+R)';
    rBtn.innerHTML = '⏰<span class="n">0</span>';
    rBtn.onclick = e => { e.stopPropagation(); toggleRem(rBtn); };

    const tBtn = document.createElement('button');
    tBtn.id = 'tp-today-btn'; tBtn.className = 'tp-hbtn'; tBtn.type = 'button';
    tBtn.title = 'Пуши на сегодня (Alt+T)';
    tBtn.innerHTML = '📅<span class="n">0</span>';
    tBtn.onclick = e => { e.stopPropagation(); toggleToday(tBtn); };

    const clk = document.createElement('span');
    clk.id = 'tp-clk-head'; clk.className = 'tp-clk';

    const mBtn = document.createElement('button');
    mBtn.id = 'tp-mk-btn'; mBtn.className = 'tp-hbtn'; mBtn.type = 'button';
    mBtn.innerHTML = '<i></i>Маркер';
    mBtn.onclick = e => { e.stopPropagation(); closePop(); openMkPop(mBtn); };

    [sBtn, rBtn, tBtn, clk, mBtn].forEach(el => host.insertBefore(el, add));
    updateRemBadge();
  }

  const idBtnText = () => { const v = LS('tp_idbtn_text'); return v === null || v === '' ? '...' : v; };
  function setInputValue(input, v) {
    const proto = (W.HTMLInputElement || HTMLInputElement).prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    input.focus();
    setter.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.blur();
  }
  function injectIdBtn() {
    const input = $('input[placeholder="ID"]');
    if (!input) return;
    const wrap = input.closest('.MuiFormControl-root') || input.parentElement;
    if (!wrap) return;
    const txt = idBtnText();
    let b = wrap.querySelector(':scope > .tp-idbtn');
    if (!b) {
      if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'tp-idbtn';
      b.onclick = e => {
        e.preventDefault(); e.stopPropagation();
        const i = $('input[placeholder="ID"]');
        if (i) { setInputValue(i, idBtnText()); toast('Тег: ' + idBtnText()); }
      };
      wrap.appendChild(b);
      input.style.paddingRight = '56px';
    }
    if (b.textContent !== txt) b.textContent = txt;
    const t = 'Поставить тег «' + txt + '»';
    if (b.title !== t) b.title = t;
  }

  function toggleRem(btn) {
    const pop = $('#tp-rem-pop');
    const open = pop.classList.contains('on');
    closePop();
    if (!open) { renderRemPop(); showPop(pop, btn || $('#tp-rem-btn')); }
  }

  // ================= ПРОСРОЧЕННЫЕ ЧАТЫ + НЕПРОЧИТКА =================
  const odMin = () => Math.max(1, parseInt(LS('tp_od_min'), 10) || 30);
  const ownText = el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
  function fmtAge(m) {
    if (m >= 1440) return '>1д';
    if (m >= 60) return Math.floor(m / 60) + 'ч';
    return m + 'м';
  }
  function setPill(host, cls, text) {
    let p = host.querySelector('.tp-pill.' + cls);
    if (!text) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('span'); p.className = 'tp-pill ' + cls; host.appendChild(p); }
    if (p.textContent !== text) p.textContent = text;
  }

  function updateRows() {
    const on = getSetting('tp_overdue', true);
    const thr = odMin();
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const rem = remLoad();
    let cnt = 0;
    $$('[data-index]').forEach(w => {
      const row = w.firstElementChild && w.firstElementChild.firstElementChild;
      if (!row) return;
      const ps = row.querySelectorAll('p');
      if (ps.length < 3) return;
      const tp = ps[1], mp = ps[ps.length - 1];
      const timeTxt = ownText(tp);
      const out = /^Вы:/.test(mp.textContent.trim());
      let age = null;
      const tm = /^(\d{1,2}):(\d{2})$/.exec(timeTxt);
      if (tm) { age = nowMin - (+tm[1] * 60 + +tm[2]); if (age < 0) age += 1440; }
      else if (timeTxt) age = 100000;
      const od = on && !out && age !== null && age >= thr;
      const od2 = od && age >= thr * 2;
      row.classList.toggle('tp-od', od);
      row.classList.toggle('tp-od2', od2);
      setPill(tp, 'od', od ? '⏱ ' + fmtAge(age) : '');
      if (od) cnt++;
      const rid = row.getAttribute('data-testid') ? row.getAttribute('data-testid').replace('chat-row-', '') : '';
      setPill(tp, 'bell', rid && rem.some(r => r.chatId === rid) ? '🔔' : '');
    });
    lastOverdue = cnt;
  }
  function stats() {
    const rows = $$('[data-index]');
    let loaded = 0, dialogs = 0, msgs = 0;
    rows.forEach(r => {
      const idx = parseInt(r.getAttribute('data-index'), 10);
      if (!isNaN(idx) && idx + 1 > loaded) loaded = idx + 1;
      const chip = r.querySelector('.MuiChip-label');
      const n = chip ? parseInt(chip.textContent, 10) : NaN;
      if (!isNaN(n) && n > 0) { dialogs++; msgs += n; }
    });
    return { loaded, dialogs, msgs };
  }
  function updateHud() {
    const s = stats();
    $$('button[class*="_itemHorizontal"]').forEach(btn => {
      let chip = btn.querySelector('.tp-un');
      if (btn.getAttribute('aria-pressed') !== 'true' || !s.loaded) { if (chip) chip.remove(); return; }
      if (!chip) { chip = document.createElement('span'); chip.className = 'tp-un'; btn.appendChild(chip); }
      const txt = String(s.loaded);
      if (chip.textContent !== txt) chip.textContent = txt;
      chip.title = `Загружено чатов: ${s.loaded}. С непрочиткой: ${s.dialogs}, сообщений: ${s.msgs}`;
    });
  }
  function updateTitle() {
    const all = $$('button[class*="_itemHorizontal"]')[0];
    const bd = all && all.querySelector('[class*="_badgeInline"]');
    const base = document.title.replace(/^\(\S+\)\s*/, '');
    const n = bd ? bd.textContent.trim() : '';
    const t = n && n !== '0' ? `(${n}) ${base}` : base;
    if (document.title !== t) document.title = t;
  }
  function attachTips() {
    const tip = $('#tp-tip');
    $$('button[class*="_itemHorizontal"]').forEach(btn => {
      if (btn.dataset.tpTip) return;
      btn.dataset.tpTip = '1';
      btn.addEventListener('mouseenter', () => {
        const s = stats();
        const label = (btn.querySelector('[class*="_labelHorizontal"]') || {}).textContent || '';
        const badge = (btn.querySelector('[class*="_badgeInline"]') || {}).textContent || '0';
        const active = btn.getAttribute('aria-pressed') === 'true';
        tip.innerHTML = `<div style="font-weight:600;margin-bottom:6px;font-size:14px">${esc(label)}</div>
          <div style="display:flex;gap:14px">
          <div><div style="opacity:.6;font-size:10px">В категории</div><b>${esc(badge)}</b></div>` + (active ? `
          <div><div style="opacity:.6;font-size:10px">Непрочитка</div><b style="color:#ffd45e">${s.dialogs}</b></div>
          <div><div style="opacity:.6;font-size:10px">Сообщений</div><b>${s.msgs}</b></div>
          <div><div style="opacity:.6;font-size:10px">Просрочено</div><b style="color:#ff7b7b">${lastOverdue}</b></div>` : `
          <div style="opacity:.6;font-size:11px;align-self:end">откройте вкладку для непрочитки</div>`) + `</div>`;
        const r = btn.getBoundingClientRect();
        tip.style.left = Math.min(r.left, innerWidth - 340) + 'px';
        tip.style.top = (r.bottom + 8) + 'px';
        tip.style.opacity = '1';
      });
      btn.addEventListener('mouseleave', () => { tip.style.opacity = '0'; });
    });
  }
  function classifyBubbles() {
    $$('[data-message-bubble]:not([data-tpd])').forEach(b => {
      b.dataset.tpd = '1';
      try { if (getComputedStyle(b).alignSelf === 'flex-end') b.classList.add('tp-out'); } catch (e) {}
    });
    $$('svg[viewBox="0 0 8 17"]:not([data-tpt])').forEach(sv => {
      const b = sv.closest('[data-message-bubble]');
      const out = /(?:^|;)\s*right\s*:/.test(sv.getAttribute('style') || '') || (b && b.classList.contains('tp-out'));
      sv.setAttribute('data-tpt', out ? 'out' : 'in');
    });
  }

  // ================= ХОТКЕИ =================
  document.addEventListener('keydown', async e => {
    if (e.key === 'Escape') { closePop(); const bx = $('#tp-box'); if (bx) bx.classList.remove('on'); }
    if (document.body.classList.contains('tp-off-hotkeys')) return;
    const ae = document.activeElement;
    const typing = /^(INPUT|TEXTAREA)$/.test(ae && ae.tagName) || (ae && ae.isContentEditable);
    if (e.altKey && e.code === 'KeyC') {
      const v = !document.body.classList.contains('tp-compact');
      setSetting('tp_compact', v); applySettings();
      const cb = $('input[data-setting="tp_compact"]'); if (cb) cb.checked = v;
      return;
    }
    if (e.altKey && e.code === 'KeyS') { e.preventDefault(); statsToast(); return; }
    if (e.altKey && e.code === 'KeyR') { e.preventDefault(); toggleRem($('#tp-rem-btn')); return; }
    if (e.altKey && e.code === 'KeyT') { e.preventDefault(); toggleToday($('#tp-today-btn')); return; }
    if (e.altKey && /^[0-9]$/.test(e.key)) {
      e.preventDefault();
      if (e.key === '0') return clearMarker();
      await loadMarkers();
      const m = markers[parseInt(e.key, 10) - 1];
      if (m) setMarker(m);
      return;
    }
    if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const rows = $$('[data-index]').sort((a, b) => a.dataset.index - b.dataset.index);
      const cur = rowOf(chatId());
      const i = cur ? rows.findIndex(r => r.contains(cur) || cur.contains(r)) : -1;
      const next = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      const target = next && (next.querySelector('[data-testid^="chat-row-"]') || next.firstElementChild.firstElementChild);
      if (target) target.click();
      return;
    }
    if (!typing && (e.key === '/' || (e.ctrlKey && e.key.toLowerCase() === 'k'))) {
      const s = $('input[placeholder="Поиск"]');
      if (s) { e.preventDefault(); s.focus(); s.select(); }
    }
  }, true);

  // ================= ЗАПУСК =================
  function tick() {
    if (!document.body) return;
    build();
    applySettings();
    injectUIButtons();
    injectMkBar();
    renderMkBar();
    injectIdBtn();
    attachTips();
    updateHud();
    updateTitle();
    updateRows();
    renderTags();
    updateTodayBtn();
    classifyBubbles();
    updateClocks();
    updateRemBadge();
    trackReplies();
    injectMessageActions(); // <-- Интеграция кнопок перевода/ИИ
  }
  let sched = 0;
  const start = () => {
    let fixed = false;
    for (const id in db.notes) {
      const n = db.notes[id];
      const v = normalizeNote(n.t);
      if (v !== n.t) { n.t = v; fixed = true; }
    }
    if (fixed) persist();

    tick();
    new MutationObserver(() => {
      if (sched) return;
      sched = setTimeout(() => { sched = 0; tick(); }, 250);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener('hashchange', () => setTimeout(tick, 300));
    setInterval(() => { updateRows(); updateClocks(); renderTags(); updateTodayBtn(); }, 20000);
    setInterval(checkRem, 15000);
    setTimeout(checkRem, 1500);

    setInterval(syncPanel, 800);
    setInterval(() => { if (!document.hidden) syncAll(); }, PULL_MS);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - lastPull > 30000) syncAll();
    });
    info('v3.3.0 запущен (с ИИ-переводом), синхронизация:', SYNC_ON ? 'включена' : 'ВЫКЛЮЧЕНА');
    syncAll();
  };
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
