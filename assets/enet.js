/*
  Figure 1 on the home page and in the blog post on spectral gaps, t-designs
  and ε-nets.

  Single-qubit pure states reachable from |0> with at most L gates from {H, T},
  drawn on the Bloch sphere. The set is an epsilon-net: every pure state lies
  within trace distance epsilon of one of its points.

  EPS[L] is that epsilon, the exact covering radius in trace distance, rounded to three
  decimals. It was computed offline from the same breadth-first search: the
  largest empty spherical cap is bounded by a facet of the convex hull of the
  Bloch vectors (scipy.spatial.ConvexHull), and an angle theta on the Bloch
  sphere corresponds to the trace distance sin(theta / 2).
*/
(function () {
  "use strict";

  var canvas = document.getElementById("enet-canvas");
  if (!canvas || !canvas.getContext) return;

  var slider = document.getElementById("enet-L");
  var outL = document.getElementById("enet-Lv");
  var outN = document.getElementById("enet-N");
  var outE = document.getElementById("enet-eps");

  var LMAX = 33;
  var EPS = ["1.000", "0.924", "0.916", "0.824", "0.707", "0.558", "0.401", "0.401",
    "0.401", "0.262", "0.262", "0.209", "0.209", "0.154", "0.142", "0.142", "0.142",
    "0.142", "0.142", "0.130", "0.079", "0.076", "0.076", "0.074", "0.066", "0.045",
    "0.042", "0.039", "0.039", "0.036", "0.031", "0.029", "0.029", "0.028"];

  /* ---- Breadth-first search over states, modulo global phase ---- */

  var R2 = Math.SQRT1_2;
  var xs = [], ys = [], zs = [], ds = [];
  var seen = new Set();

  function visit(ar, ai, br, bi, d) {
    var x = 2 * (ar * br + ai * bi);
    var y = 2 * (ar * bi - ai * br);
    var z = (ar * ar + ai * ai) - (br * br + bi * bi);
    var key = Math.round(x * 1e6) + "," + Math.round(y * 1e6) + "," + Math.round(z * 1e6);
    if (seen.has(key)) return false;
    seen.add(key);
    xs.push(x); ys.push(y); zs.push(z); ds.push(d);
    return true;
  }

  visit(1, 0, 0, 0, 0);
  var frontier = [[1, 0, 0, 0]];
  for (var d = 1; d <= LMAX; d++) {
    var next = [];
    for (var i = 0; i < frontier.length; i++) {
      var s = frontier[i], ar = s[0], ai = s[1], br = s[2], bi = s[3];
      // H = (X + Z) / sqrt 2
      var h = [(ar + br) * R2, (ai + bi) * R2, (ar - br) * R2, (ai - bi) * R2];
      if (visit(h[0], h[1], h[2], h[3], d)) next.push(h);
      // T = diag(1, e^{i pi/4})
      var t = [ar, ai, br * R2 - bi * R2, br * R2 + bi * R2];
      if (visit(t[0], t[1], t[2], t[3], d)) next.push(t);
    }
    frontier = next;
  }

  var upTo = new Array(LMAX + 1).fill(0); // number of states with depth <= L
  for (var k = 0; k < ds.length; k++) upTo[ds[k]]++;
  for (var L = 1; L <= LMAX; L++) upTo[L] += upTo[L - 1];

  /* ---- Colours from the page's theme tokens ---- */

  var palette = null;

  function parseColor(str, fallback) {
    var m = /^#([0-9a-f]{6})$/i.exec((str || "").trim());
    var hex = m ? m[1] : fallback;
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  }

  function readPalette() {
    var cs = getComputedStyle(document.documentElement);
    var a = parseColor(cs.getPropertyValue("--os-fig-a"), "0b2a9a");
    var b = parseColor(cs.getPropertyValue("--os-fig-b"), "a5b3e8");
    var levels = [];
    for (var L = 0; L <= LMAX; L++) {
      var t = Math.pow(L / LMAX, 0.85);
      levels.push("rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," +
        Math.round(a[1] + (b[1] - a[1]) * t) + "," + Math.round(a[2] + (b[2] - a[2]) * t) + ")");
    }
    palette = {
      levels: levels,
      back: parseFloat(cs.getPropertyValue("--os-fig-back")) || 0.2,
      rule: cs.getPropertyValue("--os-rule").trim() || "#dfe1ea",
      faint: cs.getPropertyValue("--os-faint").trim() || "#80839a",
      ink: cs.getPropertyValue("--os-ink").trim() || "#14151c"
    };
  }

  /* ---- Drawing ---- */

  var ctx = canvas.getContext("2d");
  var size = 0, dpr = 1;
  var yaw = 0.62, pitch = 0.36;

  function resize() {
    var w = canvas.clientWidth;
    if (!w) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = Math.round(w * dpr);
    canvas.width = size;
    canvas.height = size;
    draw();
  }

  function draw() {
    if (!size || !palette) return;
    var L = slider ? +slider.value : 26;
    var n = upTo[L];
    var c = size / 2, R = size * 0.43;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // Sphere outline, z axis and equator
    ctx.lineWidth = dpr;
    ctx.strokeStyle = palette.rule;
    ctx.beginPath();
    ctx.arc(c, c, R, 0, 2 * Math.PI);
    ctx.stroke();

    ctx.setLineDash([3 * dpr, 4 * dpr]);
    ctx.beginPath();
    ctx.moveTo(c, c - R * cp);
    ctx.lineTo(c, c + R * cp);
    ctx.stroke();
    ctx.beginPath();
    for (var j = 0; j <= 96; j++) {
      var th = (j / 96) * 2 * Math.PI;
      var ex = Math.cos(th), ey = Math.sin(th);
      var x1 = ex * cy - ey * sy, y1 = ex * sy + ey * cy;
      var px = c + R * x1, py = c - R * (y1 * sp);
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Points: far hemisphere first, faded; then the near one
    for (var pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = pass === 0 ? palette.back : 1;
      var cur = -1, r = 0;
      for (var i = 0; i < n; i++) {
        var x = xs[i], y = ys[i], z = zs[i];
        var xr = x * cy - y * sy, yr = x * sy + y * cy;
        var depth = -(yr * cp - z * sp);      // > 0 faces the viewer
        if ((depth > 0) !== (pass === 1)) continue;
        var di = ds[i];
        if (di !== cur) {
          cur = di;
          ctx.fillStyle = palette.levels[di];
          r = Math.max(1.15, 4.6 - 0.105 * di) * dpr * (pass === 0 ? 0.85 : 1);
        }
        var sx = c + R * xr, syy = c - R * (yr * sp + z * cp);
        if (di <= 8) {
          ctx.beginPath();
          ctx.arc(sx, syy, r * 0.62, 0, 2 * Math.PI);
          ctx.fill();
        } else {
          ctx.fillRect(sx - r / 2, syy - r / 2, r, r);
        }
      }
    }
    ctx.globalAlpha = 1;

    // Poles
    ctx.fillStyle = palette.faint;
    ctx.font = "italic " + Math.round(15 * dpr) + "px Spectral, Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("|0⟩", c, c - R * cp - 9 * dpr);
    ctx.textBaseline = "top";
    ctx.fillText("|1⟩", c, c + R * cp + 9 * dpr);
  }

  function updateReadout() {
    var L = +slider.value;
    if (outL) outL.textContent = L;
    if (outN) outN.textContent = upTo[L].toLocaleString("en-US");
    if (outE) outE.textContent = EPS[L];
  }

  /* ---- Interaction ---- */

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dragging = false, visible = true, raf = 0, last = 0, lastX = 0, lastY = 0;

  function tick(t) {
    raf = 0;
    if (reduceMotion || dragging || !visible || document.hidden) { last = 0; return; }
    var dt = last ? Math.min(64, t - last) : 16;
    last = t;
    yaw += dt * 0.00011;
    draw();
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (!raf && !reduceMotion) raf = requestAnimationFrame(tick);
  }

  if (slider) {
    slider.addEventListener("input", function () {
      updateReadout();
      draw();
    });
  }

  canvas.addEventListener("pointerdown", function (e) {
    dragging = true;
    lastX = e.clientX; lastY = e.clientY;
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    yaw += (e.clientX - lastX) * 0.01;
    pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - lastY) * 0.01));
    lastX = e.clientX; lastY = e.clientY;
    draw();
  });
  function release() {
    if (!dragging) return;
    dragging = false;
    last = 0;
    start();
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start();
    }).observe(canvas);
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) { last = 0; start(); }
  });

  // Follow the site's light/dark switch and the OS setting
  function retheme() {
    requestAnimationFrame(function () { readPalette(); draw(); });
  }
  new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", retheme);
  }

  if ("ResizeObserver" in window) {
    new ResizeObserver(resize).observe(canvas);
  } else {
    window.addEventListener("resize", resize);
  }

  readPalette();
  if (slider) updateReadout();
  resize();
  start();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  // On load, let the net fill in: sweep the slider from 0 to its initial value once.
  // Stops as soon as the reader touches the slider or the sphere.
  if (slider && !reduceMotion) {
    var target = +slider.value, t0 = 0, introRaf = 0, DUR = 1800;
    var stop = function () { if (introRaf) { cancelAnimationFrame(introRaf); introRaf = 0; slider.value = target; updateReadout(); draw(); } };
    slider.addEventListener("pointerdown", stop, { once: true });
    slider.addEventListener("keydown", stop, { once: true });
    canvas.addEventListener("pointerdown", stop, { once: true });
    var step = function (t) {
      if (!t0) t0 = t;
      var u = Math.min(1, (t - t0) / DUR);
      var e = 1 - Math.pow(1 - u, 3);
      slider.value = Math.round(target * e);
      updateReadout();
      draw();
      introRaf = u < 1 ? requestAnimationFrame(step) : 0;
    };
    slider.value = 0;
    updateReadout();
    introRaf = requestAnimationFrame(step);
  }
})();
