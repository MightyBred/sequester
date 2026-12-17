(function () {
  'use strict';
  var K = window.Kit;
  var JUROR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4.6"/><path d="M3.5 22c0-5 3.8-8.5 8.5-8.5s8.5 3.5 8.5 8.5z"/></svg>';

  var game = K.start({
    key: 'sequester',
    name: 'Sequester',
    help: '<p>The jury is sequestered. Give every juror a room so that:</p>' +
      '<p>• each <b>row</b> and each <b>column</b> holds exactly one juror<br>• each colored <b>wing</b> holds exactly one juror<br>• no two jurors <b>touch</b>, not even at a corner</p>' +
      '<p>Tap once to cross a room out, twice to seat a juror, again to clear. Drag to cross out several.</p>' +
      '<p class="muted">Every puzzle can be solved by logic alone. No guessing needed.</p>'
  });
  var state = game.state;
  var p = window.Puzzle.generate(game.day, K.rng);
  var n = p.n;
  // 0 empty, 1 crossed out, 2 juror
  if (!state.cells || state.cells.length !== n * n) state.cells = new Array(n * n).fill(0);

  var app = K.$('app');
  var timeNode = K.el('span');
  var countNode = K.el('span', { class: 'muted' });
  var board = K.el('div', { id: 'board', role: 'grid', 'aria-label': n + ' by ' + n + ' hotel' });
  var undoBtn = K.el('button', { class: 'btn', text: 'Undo', onclick: undo });
  var controls = K.el('div', { class: 'row' }, [undoBtn,
    K.el('button', { class: 'btn', text: 'Clear', onclick: clearAll }),
    K.el('button', { class: 'btn', text: 'Hint', onclick: hint })]);
  app.appendChild(K.el('div', { class: 'meta' }, [countNode, timeNode]));
  app.appendChild(board);
  app.appendChild(controls);
  var timer = K.timer(timeNode);
  var history = [];

  board.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
  board.style.gridTemplateRows = 'repeat(' + n + ', 1fr)';
  var cells = p.wings.map(function (w, i) {
    var r = (i / n) | 0, c = i % n, cls = 'cell';
    if (c === n - 1) cls += ' last-c'; else if (p.wings[i + 1] !== w) cls += ' edge-r';
    if (r === n - 1) cls += ' last-r'; else if (p.wings[i + n] !== w) cls += ' edge-b';
    var b = K.el('button', { class: cls, 'data-i': i });
    b.style.setProperty('--wing', 'var(--w' + w + ')');
    board.appendChild(b);
    return b;
  });

  function conflicts() {
    var js = [], bad = {};
    state.cells.forEach(function (v, i) { if (v === 2) js.push(i); });
    for (var a = 0; a < js.length; a++) {
      for (var b = a + 1; b < js.length; b++) {
        var x = js[a], y = js[b];
        var dr = Math.abs(((x / n) | 0) - ((y / n) | 0)), dc = Math.abs(x % n - y % n);
        if (!dr || !dc || p.wings[x] === p.wings[y] || (dr < 2 && dc < 2)) bad[x] = bad[y] = true;
      }
    }
    return { jurors: js, bad: bad };
  }

  function paint() {
    var info = conflicts();
    cells.forEach(function (b, i) {
      var v = state.cells[i];
      if (b._v !== v) {
        b.innerHTML = v === 2 ? JUROR : v === 1 ? '<span class="x" aria-hidden="true">✕</span>' : '';
        b._v = v;
      }
      b.classList.toggle('bad', !!info.bad[i]);
      b.setAttribute('aria-label', 'Row ' + (((i / n) | 0) + 1) + ', column ' + (i % n + 1) + ', wing ' + (p.wings[i] + 1) + ', ' + ['empty', 'crossed out', 'juror'][v] + (info.bad[i] ? ', conflict' : ''));
    });
    countNode.textContent = info.jurors.length + ' of ' + n + ' jurors';
    undoBtn.disabled = !history.length;
    controls.hidden = !!state.done;
    if (state.done) showResult();
  }

  function showResult() {
    var hints = state.hints || 0;
    var line = n + '×' + n + ' in ' + K.clock(state.seconds || 0) + (hints ? ' · ' + hints + (hints === 1 ? ' hint' : ' hints') : ' · no hints');
    K.result({ title: 'Jury sequestered', detail: line, share: ['⚖️ ' + line] });
  }

  function commit() {
    var info = conflicts();
    if (!state.done && info.jurors.length === n && !Object.keys(info.bad).length) K.finish(true);
    K.persist();
    paint();
  }

  function setCell(i, v) {
    if (state.done || state.cells[i] === v) return;
    state.cells[i] = v;
    cells[i].classList.remove('hinted');
    timer.start();
  }
  function snapshot() { history.push(state.cells.slice()); if (history.length > 300) history.shift(); }
  function tap(i) {
    if (state.done) return;
    snapshot();
    setCell(i, (state.cells[i] + 1) % 3);
    commit();
  }
  function undo() { if (history.length && !state.done) { state.cells = history.pop(); commit(); } }
  function clearAll() {
    if (state.done || !state.cells.some(Boolean)) return;
    snapshot();
    state.cells = state.cells.map(function () { return 0; });
    commit();
  }

  function hint() {
    if (state.done) return;
    var solved = p.solution.map(function (c, r) { return r * n + c; });
    var wrong = -1;
    state.cells.forEach(function (v, i) {
      var isJuror = solved.indexOf(i) >= 0;
      if (wrong < 0 && ((v === 2 && !isJuror) || (v === 1 && isJuror))) wrong = i;
    });
    snapshot();
    var target = wrong;
    if (wrong >= 0) { setCell(wrong, 0); K.toast('That mark was wrong. Cleared it.'); }
    else {
      target = solved.filter(function (i) { return state.cells[i] !== 2; })[0];
      if (target === undefined) { history.pop(); return; }
      setCell(target, 2);
      K.toast('A juror belongs here.');
    }
    state.hints = (state.hints || 0) + 1;
    cells[target].classList.add('hinted');
    commit();
  }

  // Tap to cycle, or drag from an empty room to cross out a run of rooms.
  var drag = null;
  function cellAt(ev) {
    var t = document.elementFromPoint(ev.clientX, ev.clientY);
    t = t && t.closest('.cell');
    return t ? Number(t.getAttribute('data-i')) : null;
  }
  board.addEventListener('pointerdown', function (ev) {
    var i = cellAt(ev);
    if (i === null || ev.button > 0) return;
    drag = { from: i, moved: false };
    board.style.touchAction = 'none';
  });
  window.addEventListener('pointermove', function (ev) {
    if (!drag || state.done) return;
    var i = cellAt(ev);
    if (i === null || (i === drag.from && !drag.moved)) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.paint = state.cells[drag.from] === 0;
      snapshot();
      if (drag.paint) setCell(drag.from, 1);
    }
    if (drag.paint && state.cells[i] === 0) { setCell(i, 1); commit(); }
  });
  window.addEventListener('pointerup', function () {
    if (drag && !drag.moved) tap(drag.from);
    drag = null;
  });
  window.addEventListener('pointercancel', function () { drag = null; });
  board.addEventListener('dragstart', function (ev) { ev.preventDefault(); });
  // Keyboard users get click events with no pointer behind them.
  board.addEventListener('click', function (ev) {
    var b = ev.target.closest('.cell');
    if (b && ev.detail === 0) tap(Number(b.getAttribute('data-i')));
  });

  paint();
})();
