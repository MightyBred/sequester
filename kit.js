/* Shared shell: daily number, saved progress, stats, sharing and dialogs. */
(function () {
  'use strict';
  var EPOCH = Date.UTC(2026, 11, 17); // day 1
  var cfg, state, day, practice, toastTimer;

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== false) e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  var memory = {};
  function load(key, fallback) {
    try {
      var v = localStorage.getItem(cfg.key + '.' + key);
      if (v) { var parsed = JSON.parse(v); if (parsed && typeof parsed === 'object') return parsed; }
    } catch (e) { /* storage unavailable or corrupt */ }
    return memory[key] || fallback;
  }
  function save(key, value) {
    memory[key] = value;
    try { localStorage.setItem(cfg.key + '.' + key, JSON.stringify(value)); } catch (e) { /* unavailable */ }
  }

  function today() {
    var d = new Date();
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH) / 864e5) + 1;
  }

  // Seeded random numbers, so everyone gets the same puzzle on the same day.
  function rng(seed) {
    var x = seed >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    var a = (x ^ (x >>> 16)) >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function dialog(title, html) {
    $('dlg-title').textContent = title;
    $('dlg-body').innerHTML = html;
    if (!$('dlg').open) $('dlg').showModal();
  }

  function help() { dialog('How to play', cfg.help); }

  function statsDialog() {
    var s = load('stats', { played: 0, wins: 0, streak: 0, best: 0, last: null });
    var streak = s.last !== null && today() - s.last <= 1 ? s.streak : 0;
    function cell(n, label) { return '<div><b>' + Number(n) + '</b><span>' + label + '</span></div>'; }
    dialog('Stats', '<div class="stats">' + cell(s.played, 'played') + cell(s.wins, 'solved') +
      cell(streak, 'streak') + cell(s.best, 'best') + '</div>');
  }

  // Call once when today's game ends.
  function finish(won) {
    if (practice || state.done) { state.done = true; return; }
    state.done = true;
    persist();
    var s = load('stats', { played: 0, wins: 0, streak: 0, best: 0, last: null });
    if (s.last === day || (s.last !== null && day < s.last)) return;
    s.played += 1;
    if (won) {
      s.wins += 1;
      s.streak = s.wonLast === day - 1 ? s.streak + 1 : 1;
      s.wonLast = day;
      s.best = Math.max(s.best, s.streak);
    } else s.streak = 0;
    s.last = day;
    save('stats', s);
  }

  function persist() { if (!practice) save('today', { day: day, data: state }); }

  function share(lines) {
    var text = [cfg.name + ' #' + day].concat(lines, [location.origin + location.pathname]).join('\n');
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      navigator.share({ text: text }).catch(function () {});
      return;
    }
    function manual() { dialog('Share', '<p id="share-text" class="pre"></p>'); $('share-text').textContent = text; }
    if (!navigator.clipboard) return manual();
    navigator.clipboard.writeText(text).then(function () { toast('Copied'); }, manual);
  }

  // Panel shown under the board once the day is over.
  function result(opts) {
    var box = $('result');
    box.textContent = '';
    box.hidden = false;
    box.appendChild(el('p', { class: 'verdict', text: opts.title }));
    if (opts.detail) box.appendChild(el('p', { class: 'muted', text: opts.detail }));
    box.appendChild(el('div', { class: 'row' }, [
      el('button', { class: 'btn primary', text: 'Share', onclick: function () { share(opts.share); } })
    ]));
  }

  function clock(sec) { return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }

  // A stopwatch kept in the saved state, counting only while the tab is visible.
  function timer(node) {
    var running = false;
    function draw() { node.textContent = clock(state.seconds || 0); }
    setInterval(function () {
      if (running && !state.done && !document.hidden && !$('dlg').open) {
        state.seconds = (state.seconds || 0) + 1;
        draw();
        persist();
      }
    }, 1000);
    draw();
    return { start: function () { running = true; }, draw: draw };
  }

  function start(config) {
    cfg = config;
    var q = new URLSearchParams(location.search).get('day');
    practice = !!q && /^\d{1,6}$/.test(q);
    day = practice ? parseInt(q, 10) : today();
    var saved = practice ? null : load('today', null);
    state = saved && saved.day === day ? saved.data : {};

    var header = el('header', {}, [
      el('div', { class: 'brand' }, [el('h1', { text: cfg.name }), el('span', { class: 'muted', id: 'daynum', text: (practice ? 'Practice #' : '#') + day })]),
      el('div', { class: 'tools' }, [
        el('button', { class: 'link', text: 'How to play', onclick: help }),
        el('button', { class: 'link', text: 'Stats', onclick: statsDialog })
      ])
    ]);
    document.body.insertBefore(header, document.body.firstChild);
    $('dlg-close').addEventListener('click', function () { $('dlg').close(); });
    $('dlg').addEventListener('click', function (ev) { if (ev.target === this) this.close(); });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !practice && today() !== day) location.reload();
    });
    if (!load('seen', null)) { save('seen', { yes: 1 }); help(); }
    return { day: day, practice: practice, state: state };
  }

  window.Kit = { start: start, el: el, $: $, rng: rng, toast: toast, dialog: dialog, finish: finish,
    persist: persist, result: result, share: share, timer: timer, clock: clock };
})();
