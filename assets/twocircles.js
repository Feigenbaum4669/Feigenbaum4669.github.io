/*
  Figure 2 of the post on universality: two circles of rotations fill the
  sphere.

  HT rotates the Bloch sphere by the angle theta, 2 cos(theta) = -1 - sqrt2/2,
  about the axis n, and TH = H (HT) H by the same angle about the axis H n.
  Since theta/pi is irrational, the powers of HT are dense in the circle of
  all rotations about n, and likewise for TH. The figure applies the powers
  (HT)^j, j < N, to |0>, then the powers of TH to every point obtained, and
  so on, alternating; the set after D alternations is the set of states
  (TH)^{j_D} ... (TH)^{j_2} (HT)^{j_1} |0>, coloured by the alternation at
  which each state first appears. The readout gives the farthest point from
  |0> and the fraction of the sphere within 10 degrees of a point.
*/
(function () {
  "use strict";

  var canvas = document.getElementById("tc-canvas");
  if (!canvas || !canvas.getContext) return;

  var dIn = document.getElementById("tc-D"), dOut = document.getElementById("tc-Dv");
  var nIn = document.getElementById("tc-N"), nOut = document.getElementById("tc-Nv");
  var outPts = document.getElementById("tc-pts"), outFar = document.getElementById("tc-far"), outCov = document.getElementById("tc-cov");
  var note = document.getElementById("tc-note");

  var THETA = Math.acos(-(1 + Math.SQRT2 / 2) / 2);
  var s = 1 / Math.sqrt(5 - 2 * Math.SQRT2);
  // The axis of HT is n = (1, 1 - sqrt2, 1)/sqrt(5 - 2 sqrt2), taken on the side of |0>,
  // with HT = R_n(-theta); TH = H (HT) H is the rotation by -theta about H n.
  var AX_N = [s, -(Math.SQRT2 - 1) * s, s];
  var AX_M = [AX_N[2], -AX_N[1], AX_N[0]];

  function rotation(axis, angle) { // Rodrigues
    var x = axis[0], y = axis[1], z = axis[2], c = Math.cos(angle), sn = Math.sin(angle), C = 1 - c;
    return [
      c + x * x * C, x * y * C - z * sn, x * z * C + y * sn,
      y * x * C + z * sn, c + y * y * C, y * z * C - x * sn,
      z * x * C - y * sn, z * y * C + x * sn, c + z * z * C
    ];
  }
  function apply(R, p) {
    return [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];
  }

  // the geometry quoted in the notes: the angle from |0> to n and the angle between the axes
  var DEG = 180 / Math.PI;
  var D0 = Math.acos(AX_N[2]) * DEG, BETA = Math.acos(AX_N[0] * AX_M[0] + AX_N[1] * AX_M[1] + AX_N[2] * AX_M[2]) * DEG;
  function deg(x) { return x.toFixed(1) + "°"; }

  var pts = [], steps = [], D = 0, N = 0, farthest = 0, coverage = 0;

  var MAXPTS = 30000;
  function clampN() { // keep N^D within the budget of points
    var cap = Math.max(2, Math.min(400, Math.floor(Math.pow(MAXPTS, 1 / (+dIn.value)))));
    nIn.max = cap;
    if (+nIn.value > cap) nIn.value = cap;
  }

  function build() {
    clampN();
    D = +dIn.value; N = +nIn.value;
    pts = [[0, 0, 1]]; steps = [0];
    var prev = [[0, 0, 1]];
    for (var k = 1; k <= D; k++) {
      var axis = k % 2 ? AX_N : AX_M, R = [], next = [];
      for (var j = 1; j < N; j++) R.push(rotation(axis, -j * THETA));
      for (var i = 0; i < prev.length; i++) {
        next.push(prev[i]);
        for (j = 0; j < R.length; j++) {
          var q = apply(R[j], prev[i]);
          next.push(q); pts.push(q); steps.push(k);
        }
      }
      prev = next;
    }
    farthest = 0;
    for (i = 0; i < pts.length; i++) { var a = Math.acos(Math.max(-1, Math.min(1, pts[i][2]))); if (a > farthest) farthest = a; }
    coverage = cover(10 * Math.PI / 180);
  }

  // Fraction of a Fibonacci grid of the sphere within angle r of some point,
  // with a spatial hash on bands of latitude and longitude.
  function cover(r) {
    var G = 1500, cr = Math.cos(r), hit = 0;
    var B = Math.max(4, Math.floor(Math.PI / r)), bins = new Map();
    function key(p) {
      var th = Math.acos(Math.max(-1, Math.min(1, p[2]))), ph = Math.atan2(p[1], p[0]) + Math.PI;
      return Math.min(B - 1, Math.floor(th / Math.PI * B)) * 4 * B + Math.min(2 * B - 1, Math.floor(ph / (2 * Math.PI) * 2 * B));
    }
    for (var i = 0; i < pts.length; i++) {
      var k = key(pts[i]), arr = bins.get(k);
      if (arr) arr.push(pts[i]); else bins.set(k, [pts[i]]);
    }
    var golden = Math.PI * (3 - Math.sqrt(5));
    for (var g = 0; g < G; g++) {
      var z = 1 - 2 * (g + 0.5) / G, rr = Math.sqrt(1 - z * z), ph = g * golden;
      var p = [rr * Math.cos(ph), rr * Math.sin(ph), z];
      var th = Math.acos(z), bi = Math.min(B - 1, Math.floor(th / Math.PI * B));
      var pj = Math.floor(((Math.atan2(p[1], p[0]) + Math.PI) / (2 * Math.PI)) * 2 * B);
      var found = false;
      for (var di = -1; di <= 1 && !found; di++) {
        var ii = bi + di; if (ii < 0 || ii >= B) continue;
        var near = ii === 0 || ii === B - 1; // polar bands: check all longitudes
        for (var dj = -(near ? 2 * B : 2); dj <= (near ? 2 * B : 2) && !found; dj++) {
          var jj = ((pj + dj) % (2 * B) + 2 * B) % (2 * B);
          var arr2 = bins.get(ii * 4 * B + jj);
          if (!arr2) continue;
          for (var q = 0; q < arr2.length; q++) {
            if (arr2[q][0] * p[0] + arr2[q][1] * p[1] + arr2[q][2] * p[2] >= cr) { found = true; break; }
          }
        }
      }
      if (found) hit++;
    }
    return hit / G;
  }

  /* ---------- Colours ---------- */

  var pal = null;
  function hex(str, fb) {
    var m = /^#([0-9a-f]{6})$/i.exec((str || "").trim()), h = m ? m[1] : fb;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function readPalette() {
    var cs = getComputedStyle(document.documentElement);
    var get = function (n, fb) { return cs.getPropertyValue(n).trim() || fb; };
    var a = hex(get("--os-fig-a", "#0b2a9a"), "0b2a9a"), b = hex(get("--os-fig-b", "#a5b3e8"), "a5b3e8");
    var levels = [];
    for (var k = 0; k <= 6; k++) {
      var t = k / 6;
      levels.push("rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," + Math.round(a[1] + (b[1] - a[1]) * t) + "," + Math.round(a[2] + (b[2] - a[2]) * t) + ")");
    }
    pal = { levels: levels, ink: get("--os-ink", "#14151c"), rule: get("--os-rule", "#dfe1ea"), faint: get("--os-faint", "#80839a"),
      accent: get("--os-accent", "#1f3fb8"), neg: get("--os-div-neg", "#a8491c"), back: parseFloat(get("--os-fig-back", "0.2")) || 0.2 };
  }

  /* ---------- Drawing ---------- */

  var ctx = canvas.getContext("2d"), size = 0, dpr = 1, yaw = 0.9, pitch = 0.36;

  function resize() {
    var w = canvas.clientWidth;
    if (!w) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = Math.round(w * dpr);
    canvas.width = size; canvas.height = size;
    draw();
  }

  function draw() {
    if (!size || !pal) return;
    var c = size / 2, R = size * 0.43;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function proj(p) {
      var xr = p[0] * cy - p[1] * sy, yr = p[0] * sy + p[1] * cy;
      return [c + R * xr, c - R * (yr * sp + p[2] * cp), -(yr * cp - p[2] * sp)];
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.lineWidth = dpr; ctx.strokeStyle = pal.rule;
    ctx.beginPath(); ctx.arc(c, c, R, 0, 2 * Math.PI); ctx.stroke();

    // the two axes, as dashed diameters
    [[AX_N, "n", pal.accent], [AX_M, "Hn", pal.neg]].forEach(function (ax) {
      var a = proj(ax[0]), b = proj([-ax[0][0], -ax[0][1], -ax[0][2]]);
      ctx.strokeStyle = ax[2]; ctx.lineWidth = 1.4 * dpr; ctx.setLineDash([5 * dpr, 4 * dpr]);
      ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      ctx.fillStyle = ax[2];
      ctx.font = "italic " + Math.round(14 * dpr) + "px Spectral, Georgia, serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var tip = proj([ax[0][0] * 1.13, ax[0][1] * 1.13, ax[0][2] * 1.13]);
      ctx.fillText(ax[1], tip[0], tip[1]);
    });

    // the points: far side first and faded, later steps first and lighter
    var n = pts.length, P = new Array(n);
    for (var i = 0; i < n; i++) P[i] = proj(pts[i]);
    var rad = (n <= 100 ? 4.2 : n <= 1000 ? 3 : n <= 5000 ? 2.2 : 1.6) * dpr;
    for (var pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = pass ? 0.95 : pal.back;
      for (var k = D; k >= 0; k--) {
        ctx.fillStyle = pal.levels[Math.min(6, k === 0 ? 0 : k)];
        var r = k === 0 ? 5 * dpr : rad * (1 - 0.08 * (k - 1));
        for (i = 0; i < n; i++) {
          if (steps[i] !== k) continue;
          var p = P[i];
          if ((p[2] > 0) !== (pass === 1)) continue;
          if (n > 3000 && k > 0) ctx.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r);
          else { ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 2 * Math.PI); ctx.fill(); }
        }
      }
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = pal.faint;
    ctx.font = "italic " + Math.round(15 * dpr) + "px Spectral, Georgia, serif";
    ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText("|0⟩", c, c - R * cp - 9 * dpr);
    ctx.textBaseline = "top";
    ctx.fillText("|1⟩", c, c + R * cp + 9 * dpr);
  }

  function update() {
    build();
    dOut.textContent = D; nOut.textContent = N;
    outPts.textContent = pts.length.toLocaleString("en-US");
    outFar.textContent = (farthest * 180 / Math.PI).toFixed(1) + "°";
    outCov.textContent = (coverage * 100).toFixed(coverage > 0.995 ? 1 : 0) + "%";
    var txt, gates = "circuits of at most " + (2 * (N - 1) * D) + " gates";
    if (D === 1) txt = "One alternation: the states (<i>HT</i>)<sup><i>j</i></sup>|0⟩, <i>j</i> &lt; <i>N</i>, lie on the circle of angular radius " + deg(D0) + " about the axis <i>n</i>, which passes through |0⟩; as <i>N</i> grows they fill it. The farthest of them is at most " + deg(2 * D0) + " from |0⟩.";
    else if (D === 2) txt = "Two alternations: each point of the circle is carried around the axis <i>Hn</i>, " + deg(BETA) + " away from <i>n</i>, so the circle sweeps out the band of points between " + deg(D0 - BETA) + " and " + deg(D0 + BETA) + " from <i>Hn</i>: a cap of radius " + deg(D0 + BETA) + " around <i>Hn</i> with a hole of radius " + deg(D0 - BETA) + " at its centre, reaching " + deg(2 * D0 + BETA) + " from |0⟩. The points are the states (<i>TH</i>)<sup><i>j</i><sub>2</sub></sup>(<i>HT</i>)<sup><i>j</i><sub>1</sub></sup>|0⟩, " + gates + ".";
    else {
      var radius = D0 + (D - 1) * BETA, axis = D % 2 ? "<i>n</i>" : "<i>Hn</i>";
      txt = D + " alternations: the previous region is swept around " + axis + ". It contains the point " + axis + ", and its farthest point from " + axis + " lies " + deg(BETA) + " farther out than at the previous alternation, so the result is the cap of angular radius " + (radius >= 180 ? "180°: the whole sphere" : deg(radius) + " around " + axis + ", leaving a cap of radius " + deg(180 - radius) + " around −" + axis + " empty") + ". The points are the states (" + (D % 2 ? "<i>HT</i>" : "<i>TH</i>") + ")<sup><i>j</i><sub>" + D + "</sub></sup> ⋯ (<i>HT</i>)<sup><i>j</i><sub>1</sub></sup>|0⟩ with all <i>j</i><sub><i>i</i></sub> &lt; <i>N</i>, " + gates + ".";
    }
    note.innerHTML = txt;
    draw();
  }

  dIn.addEventListener("input", update);
  nIn.addEventListener("input", update);

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dragging = false, visible = true, raf = 0, last = 0, lastX = 0, lastY = 0;
  function tick(t) {
    raf = 0;
    if (reduceMotion || dragging || !visible || document.hidden) { last = 0; return; }
    var dt = last ? Math.min(64, t - last) : 16;
    last = t; yaw += dt * 0.00009; draw();
    raf = requestAnimationFrame(tick);
  }
  function start() { if (!raf && !reduceMotion) raf = requestAnimationFrame(tick); }
  canvas.addEventListener("pointerdown", function (e) {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    yaw += (e.clientX - lastX) * 0.01;
    pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - lastY) * 0.01));
    lastX = e.clientX; lastY = e.clientY; draw();
  });
  function release() { if (!dragging) return; dragging = false; last = 0; start(); }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; if (visible) start(); }).observe(canvas);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { last = 0; start(); } });
  function retheme() { requestAnimationFrame(function () { readPalette(); draw(); }); }
  new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", retheme);
  }
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener("resize", resize);

  readPalette();
  update();
  resize();
  start();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
})();
