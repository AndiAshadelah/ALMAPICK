'use strict';
// Encoder QR Code mandiri (mode byte, koreksi galat M, versi 1-10) -> data URL SVG.
// Dipakai agar server PHP tidak membutuhkan pustaka QR apa pun.
(function () {
  var ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];      // kodeword ECC per blok (M), versi 1..10
  var BLK = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];                // jumlah blok (M), versi 1..10

  function rawModules(v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  }
  function alignPos(v) {
    if (v === 1) return [];
    var n = Math.floor(v / 7) + 2, size = v * 4 + 17;
    var step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    var res = [6];
    for (var pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }
  // GF(256), polinomial 0x11D
  var EXP = new Array(512), LOG = new Array(256);
  (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255]; })();
  function gmul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function rsGen(deg) {
    var g = [1];
    for (var i = 0; i < deg; i++) {
      var ng = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= gmul(g[j], EXP[i]); }
      g = ng;
    }
    return g; // g[0] = 1 (koefisien tertinggi)
  }
  function rsRem(data, gen) {
    var deg = gen.length - 1, res = new Array(deg).fill(0);
    for (var i = 0; i < data.length; i++) {
      var f = data[i] ^ res[0];
      res.shift(); res.push(0);
      for (var k = 0; k < deg; k++) res[k] ^= gmul(gen[k + 1], f);
    }
    return res;
  }
  function utf8(s) { return Array.from(new TextEncoder().encode(s)); }

  function makeCodewords(bytes, v) {
    var total = Math.floor(rawModules(v) / 8), blocks = BLK[v - 1], ecc = ECC[v - 1];
    var dataCw = total - ecc * blocks;
    var bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCw * 8;
    for (var t = 0; t < 4 && bits.length < cap; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    for (var pad = 0xec; data.length < dataCw; pad ^= 0xec ^ 0x11) data.push(pad);
    var numShort = blocks - (total % blocks), shortLen = Math.floor(total / blocks);
    var gen = rsGen(ecc), blks = [], k = 0;
    for (var bi = 0; bi < blocks; bi++) {
      var len = shortLen - ecc + (bi < numShort ? 0 : 1);
      var d = data.slice(k, k + len); k += len;
      var e = rsRem(d, gen);
      if (bi < numShort) d.push(0); // tempat kosong agar panjang sama
      blks.push({ d: d, e: e, len: len });
    }
    var out = [];
    for (var c = 0; c < blks[blocks - 1].d.length; c++) for (var r = 0; r < blocks; r++) {
      if (c === shortLen - ecc && r < numShort) continue;
      out.push(blks[r].d[c]);
    }
    for (var c2 = 0; c2 < ecc; c2++) for (var r2 = 0; r2 < blocks; r2++) out.push(blks[r2].e[c2]);
    return out;
  }

  function formatBits(mask) {
    var data = (0 << 3) | mask; // ECC M = 00
    var rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }
  function versionBits(v) {
    var rem = v;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    return (v << 12) | rem;
  }

  function build(codewords, v, mask) {
    var size = v * 4 + 17, m = [], fn = [];
    for (var y = 0; y < size; y++) { m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    function set(x, y, dark) { m[y][x] = dark; fn[y][x] = true; }
    for (var i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    function finder(cx, cy) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
        var x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= size || y >= size) continue;
        var d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4);
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    var ap = alignPos(v), na = ap.length;
    for (var a = 0; a < na; a++) for (var b = 0; b < na; b++) {
      if ((a === 0 && b === 0) || (a === 0 && b === na - 1) || (a === na - 1 && b === 0)) continue;
      for (var dy2 = -2; dy2 <= 2; dy2++) for (var dx2 = -2; dx2 <= 2; dx2++) set(ap[a] + dx2, ap[b] + dy2, Math.max(Math.abs(dx2), Math.abs(dy2)) !== 1);
    }
    // format
    var fb = formatBits(mask);
    function bit(x, n) { return ((x >>> n) & 1) !== 0; }
    for (var k = 0; k <= 5; k++) set(8, k, bit(fb, k));
    set(8, 7, bit(fb, 6)); set(8, 8, bit(fb, 7)); set(7, 8, bit(fb, 8));
    for (var k2 = 9; k2 < 15; k2++) set(14 - k2, 8, bit(fb, k2));
    for (var k3 = 0; k3 < 8; k3++) set(size - 1 - k3, 8, bit(fb, k3));
    for (var k4 = 8; k4 < 15; k4++) set(8, size - 15 + k4, bit(fb, k4));
    set(8, size - 8, true);
    if (v >= 7) {
      var vb = versionBits(v);
      for (var q = 0; q < 18; q++) { var c = bit(vb, q), ax = size - 11 + (q % 3), ay = Math.floor(q / 3); set(ax, ay, c); set(ay, ax, c); }
    }
    // data
    var bi = 0;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var x2 = right - j, upward = ((right + 1) & 2) === 0, y2 = upward ? size - 1 - vert : vert;
        if (!fn[y2][x2] && bi < codewords.length * 8) { m[y2][x2] = ((codewords[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; }
      }
    }
    // mask
    for (var yy = 0; yy < size; yy++) for (var xx = 0; xx < size; xx++) {
      if (fn[yy][xx]) continue;
      var inv;
      switch (mask) {
        case 0: inv = (xx + yy) % 2 === 0; break;
        case 1: inv = yy % 2 === 0; break;
        case 2: inv = xx % 3 === 0; break;
        case 3: inv = (xx + yy) % 3 === 0; break;
        case 4: inv = (Math.floor(xx / 3) + Math.floor(yy / 2)) % 2 === 0; break;
        case 5: inv = (xx * yy) % 2 + (xx * yy) % 3 === 0; break;
        case 6: inv = ((xx * yy) % 2 + (xx * yy) % 3) % 2 === 0; break;
        default: inv = ((xx + yy) % 2 + (xx * yy) % 3) % 2 === 0;
      }
      if (inv) m[yy][xx] = !m[yy][xx];
    }
    return m;
  }
  function penalty(m) {
    var n = m.length, p = 0, dark = 0, x, y, run, i;
    for (y = 0; y < n; y++) for (var dir = 0; dir < 2; dir++) {
      run = 1;
      for (i = 1; i < n; i++) {
        var a = dir ? m[i][y] : m[y][i], b = dir ? m[i - 1][y] : m[y][i - 1];
        if (a === b) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
      }
    }
    for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (m[y][x]) dark++;
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }
  function encode(text) {
    var bytes = utf8(String(text)), v;
    for (v = 1; v <= 10; v++) {
      var cap = Math.floor(rawModules(v) / 8) - ECC[v - 1] * BLK[v - 1];
      var need = Math.ceil((4 + (v < 10 ? 8 : 16) + bytes.length * 8) / 8);
      if (need <= cap) break;
    }
    if (v > 10) throw new Error('Data QR terlalu panjang.');
    var cw = makeCodewords(bytes, v), best = null, bp = Infinity;
    for (var mk = 0; mk < 8; mk++) { var mm = build(cw, v, mk), pp = penalty(mm); if (pp < bp) { bp = pp; best = mm; } }
    return best;
  }
  function svg(text, dark, light) {
    var m = encode(text), n = m.length, q = 4, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (m[y][x]) d += 'M' + (x + q) + ',' + (y + q) + 'h1v1h-1z';
    var s = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" shape-rendering="crispEdges">' +
      '<rect width="100%" height="100%" fill="' + (light || '#ffffff') + '"/><path d="' + d + '" fill="' + (dark || '#0b1b3f') + '"/></svg>';
  }
  var api = {
    encode: encode,
    svg: svg,
    dataUrl: function (text) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(text)); },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.QRLite = api;
})();
