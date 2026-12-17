/* Sequester generator. One juror per row, column and wing; jurors never touch. */
(function (root) {
  'use strict';

  function shuffle(a, rnd) {
    for (var i = a.length - 1; i > 0; i--) { var j = (rnd() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // A hidden seating: cols[r] = column of the juror in row r.
  function seating(n, rnd) {
    var cols = [], used = [];
    function place(r) {
      if (r === n) return true;
      var order = shuffle(Array.from({ length: n }, function (_, i) { return i; }), rnd);
      for (var k = 0; k < n; k++) {
        var c = order[k];
        if (used[c] || (r && Math.abs(cols[r - 1] - c) < 2)) continue;
        used[c] = true; cols[r] = c;
        if (place(r + 1)) return true;
        used[c] = false;
      }
      return false;
    }
    place(0);
    return cols;
  }

  function neighbors(n, i) {
    var r = (i / n) | 0, c = i % n, out = [];
    if (r) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  // Grow one wing outward from each juror, at uneven speeds.
  function wings(n, cols, rnd) {
    var reg = new Array(n * n).fill(-1), weight = [];
    cols.forEach(function (c, r) { reg[r * n + c] = r; weight[r] = 0.5 + rnd(); });
    for (var left = n * n - n; left > 0; left--) {
      var opts = [], total = 0;
      for (var i = 0; i < n * n; i++) {
        if (reg[i] < 0) continue;
        neighbors(n, i).forEach(function (j) {
          if (reg[j] < 0) { opts.push([j, reg[i]]); total += weight[reg[i]]; }
        });
      }
      var x = rnd() * total, k = 0;
      while (x > weight[opts[k][1]] && k < opts.length - 1) { x -= weight[opts[k][1]]; k++; }
      reg[opts[k][0]] = opts[k][1];
    }
    return reg;
  }

  // Up to `limit` solutions, as arrays of columns by row.
  function solutions(n, reg, limit) {
    var out = [], cols = [], usedC = 0, usedR = 0;
    (function place(r) {
      if (out.length >= limit) return;
      if (r === n) { out.push(cols.slice()); return; }
      for (var c = 0; c < n; c++) {
        var w = reg[r * n + c];
        if ((usedC >> c) & 1 || (usedR >> w) & 1 || (r && Math.abs(cols[r - 1] - c) < 2)) continue;
        usedC |= 1 << c; usedR |= 1 << w; cols[r] = c;
        place(r + 1);
        usedC &= ~(1 << c); usedR &= ~(1 << w);
      }
    })(0);
    return out;
  }

  function connected(n, reg, w, without) {
    var cells = [];
    for (var i = 0; i < n * n; i++) if (reg[i] === w && i !== without) cells.push(i);
    var seen = new Set([cells[0]]), q = [cells[0]];
    for (var h = 0; h < q.length; h++) {
      neighbors(n, q[h]).forEach(function (j) {
        if (reg[j] === w && j !== without && !seen.has(j)) { seen.add(j); q.push(j); }
      });
    }
    return seen.size === cells.length;
  }

  // Nudge wing borders until only the hidden seating works.
  function makeUnique(n, reg, cols, rnd) {
    for (var step = 0; step < 400; step++) {
      var found = solutions(n, reg, 2);
      if (found.length === 1) return true;
      var other = found[0].join() === cols.join() ? found[1] : found[0];
      var rows = shuffle(Array.from({ length: n }, function (_, i) { return i; }), rnd), moved = false;
      for (var k = 0; k < n && !moved; k++) {
        var r = rows[k];
        if (other[r] === cols[r]) continue;
        // Move a cell the rival seating uses into a neighbouring wing.
        var cell = r * n + other[r], from = reg[cell];
        var near = shuffle(neighbors(n, cell), rnd);
        for (var m = 0; m < near.length && !moved; m++) {
          if (reg[near[m]] !== from && connected(n, reg, from, cell)) { reg[cell] = reg[near[m]]; moved = true; }
        }
      }
      if (!moved) return false;
    }
    return false;
  }

  // Solve the way a person would. Returns how hard it was, or null if it needs guessing.
  function deduce(n, reg) {
    var open = new Array(n * n).fill(true), placed = [], level = 1;
    var units = [];
    for (var u = 0; u < n; u++) {
      var row = [], col = [], wing = [];
      for (var v = 0; v < n; v++) { row.push(u * n + v); col.push(v * n + u); }
      for (var i = 0; i < n * n; i++) if (reg[i] === u) wing.push(i);
      units.push(row, col, wing);
    }
    function sees(a, b) {
      var ar = (a / n) | 0, ac = a % n, br = (b / n) | 0, bc = b % n;
      return a !== b && (ar === br || ac === bc || reg[a] === reg[b] || (Math.abs(ar - br) < 2 && Math.abs(ac - bc) < 2));
    }
    function live(unit) { return unit.filter(function (i) { return open[i]; }); }
    function done(unit) { return unit.some(function (i) { return placed.indexOf(i) >= 0; }); }
    function single() {
      for (var k = 0; k < units.length; k++) {
        if (done(units[k])) continue;
        var c = live(units[k]);
        if (c.length === 1) {
          placed.push(c[0]);
          for (var i = 0; i < n * n; i++) if (i === c[0] || sees(c[0], i)) open[i] = false;
          return true;
        }
      }
      return false;
    }
    // A square that would leave some row, column or wing with nowhere to go.
    function starve() {
      for (var i = 0; i < n * n; i++) {
        if (!open[i]) continue;
        for (var k = 0; k < units.length; k++) {
          if (done(units[k]) || units[k].indexOf(i) >= 0) continue;
          var c = live(units[k]);
          if (c.length && c.every(function (j) { return sees(i, j); })) { open[i] = false; return true; }
        }
      }
      return false;
    }
    // k wings squeezed into k rows (or columns), or the reverse.
    function squeeze(size) {
      var keys = [function (i) { return (i / n) | 0; }, function (i) { return i % n; }, function (i) { return reg[i]; }];
      var pairs = [[2, 0], [2, 1], [0, 2], [1, 2]];
      for (var p = 0; p < pairs.length; p++) {
        var from = keys[pairs[p][0]], to = keys[pairs[p][1]], masks = [], g;
        for (g = 0; g < n; g++) masks[g] = 0;
        for (var i = 0; i < n * n; i++) if (open[i]) masks[from(i)] |= 1 << to(i);
        var groups = [];
        for (g = 0; g < n; g++) if (masks[g]) groups.push(g);
        var pick = [];
        var hit = (function choose(start, union) {
          if (pick.length === size) {
            var bits = 0, m = union;
            while (m) { bits += m & 1; m >>= 1; }
            if (bits !== size) return false;
            var cut = false;
            for (var j = 0; j < n * n; j++) {
              if (open[j] && (union >> to(j)) & 1 && pick.indexOf(from(j)) < 0) { open[j] = false; cut = true; }
            }
            return cut;
          }
          for (var x = start; x < groups.length; x++) {
            pick.push(groups[x]);
            var ok = choose(x + 1, union | masks[groups[x]]);
            pick.pop();
            if (ok) return true;
          }
          return false;
        })(0, 0);
        if (hit) return true;
      }
      return false;
    }
    while (placed.length < n) {
      if (single()) continue;
      if (squeeze(1)) continue;
      if (squeeze(2)) { level = Math.max(level, 2); continue; }
      if (starve()) { level = Math.max(level, 2); continue; }
      if (squeeze(3)) { level = 3; continue; }
      return null;
    }
    return level;
  }

  // Bigger boards towards the weekend. Day 1 is a Thursday.
  function sizeFor(day) { return [7, 8, 8, 9, 7, 7, 7][(((day - 1) % 7) + 7) % 7]; }

  function generate(day, rng) {
    var n = sizeFor(day);
    var rnd = rng(day * 31 + 5);
    for (var tries = 0; tries < 4000; tries++) {
      var cols = seating(n, rnd);
      var reg = wings(n, cols, rnd);
      var tiny = 0;
      for (var w = 0; w < n; w++) if (reg.filter(function (x) { return x === w; }).length === 1) tiny++;
      if (tiny > 1) continue;
      if (!makeUnique(n, reg, cols, rnd)) continue;
      tiny = 0;
      for (w = 0; w < n; w++) if (reg.filter(function (x) { return x === w; }).length === 1) tiny++;
      if (tiny > 1) continue;
      var sizes = new Array(n).fill(0);
      reg.forEach(function (x) { sizes[x]++; });
      if (Math.max.apply(null, sizes) > n * 2.1) continue;
      var level = deduce(n, reg);
      if (level === null) continue;
      return { n: n, wings: reg, solution: cols, level: level, tries: tries };
    }
    throw new Error('no puzzle for day ' + day);
  }

  var api = { generate: generate, solutions: solutions, deduce: deduce, sizeFor: sizeFor, connected: connected };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Puzzle = api;
})(this);
