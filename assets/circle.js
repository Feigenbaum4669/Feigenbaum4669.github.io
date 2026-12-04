/*
  Figure 1 of the post on universality: the powers of a rotation of the circle.

  The points e^{i n alpha}, n = 0, ..., N, for a chosen angle alpha. When alpha
  is a rational multiple of pi they form a regular polygon and nothing new
  appears after finitely many steps; when it is not, they never repeat and
  fill the circle. The readout gives the number of distinct points and the
  largest gap between neighbouring points on the circle.
*/
(function () {
  "use strict";

  var canvas = document.getElementById("rc-canvas");
  if (!canvas || !canvas.getContext) return;

  var nIn = document.getElementById("rc-N"), nOut = document.getElementById("rc-Nv");
  var outPts = document.getElementById("rc-pts"), outGap = document.getElementById("rc-gap");
  var note = document.getElementById("rc-note");
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-rc-angle]"));

  // The rotation angle of HT on the Bloch sphere: 2 cos(theta) = -1 - sqrt(2)/2.
  var THETA_HT = Math.acos(-(1 + Math.SQRT2 / 2) / 2);
  var GOLDEN = 2 * Math.PI / ((1 + Math.sqrt(5)) / 2) / ((1 + Math.sqrt(5)) / 2); // 2 pi / phi^2
  var ANGLES = {
    t: { a: Math.PI / 4, label: "π/4, the angle of T", text: "α = π/4, the angle by which <i>T</i> rotates the Bloch sphere about the <i>z</i> axis: a rational multiple of π. The powers return to the start after 8 steps, and the orbit is the regular octagon, whatever <i>N</i> is." },
    fifth: { a: 2 * Math.PI / 5, label: "2π/5", text: "α = 2π/5: the regular pentagon. Every rational multiple of π gives a regular polygon, and no gate of finite order can produce more than finitely many states on its own." },
    ht: { a: THETA_HT, label: "the angle of HT", text: "α = θ, the angle by which <i>HT</i> rotates the Bloch sphere about its axis, with 2 cos θ = −1 − √2/2 (θ ≈ 148.6°). By Proposition 2, θ/π is irrational: the powers never return, and they fill the circle." },
    golden: { a: GOLDEN, label: "2π/φ², the golden angle", text: "α = 2π/φ² ≈ 137.5°, the golden angle, φ being the golden ratio. Its fraction of a turn, 1/φ², is the number worst approximated by rationals, and the powers fill the circle most evenly: the largest gap decreases like 1/<i>N</i>." },
    one: { a: 1, label: "1 radian", text: "α = 1 radian, an irrational multiple of π. The gaps shrink unevenly: the points come in nearly regular patterns at the denominators of the continued fraction of 1/(2π), here 6, 19, 25, 44, 333, 710, …" }
  };
  var mode = "ht";

  var pal = null;
  function hex(str, fb) {
    var m = /^#([0-9a-f]{6})$/i.exec((str || "").trim()), h = m ? m[1] : fb;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function readPalette() {
    var cs = getComputedStyle(document.documentElement);
    var get = function (n, fb) { return cs.getPropertyValue(n).trim() || fb; };
    pal = {
      a: hex(get("--os-fig-a", "#0b2a9a"), "0b2a9a"),
      b: hex(get("--os-fig-b", "#a5b3e8"), "a5b3e8"),
      ink: get("--os-ink", "#14151c"), rule: get("--os-rule", "#dfe1ea"), faint: get("--os-faint", "#80839a"),
      accent: get("--os-accent", "#1f3fb8"), neg: get("--os-div-neg", "#a8491c"), paper: get("--os-paper", "#fbfbfd")
    };
  }
  function level(t) {
    var a = pal.a, b = pal.b;
    return "rgb(" + Math.round(a[0] + (b[0] - a[0]) * t) + "," + Math.round(a[1] + (b[1] - a[1]) * t) + "," + Math.round(a[2] + (b[2] - a[2]) * t) + ")";
  }

  var ctx = canvas.getContext("2d"), size = 0, dpr = 1;

  function resize() {
    var w = canvas.clientWidth;
    if (!w) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    size = Math.round(w * dpr);
    canvas.width = size; canvas.height = size;
    update();
  }

  function compute() {
    var N = +nIn.value, alpha = ANGLES[mode].a;
    var angles = [], seen = new Set(), distinct = 0;
    for (var n = 0; n <= N; n++) {
      var a = (n * alpha) % (2 * Math.PI);
      if (a < 0) a += 2 * Math.PI;
      var key = Math.round(a * 1e9);
      if (!seen.has(key)) { seen.add(key); distinct++; }
      angles.push(a);
    }
    var sorted = angles.slice().sort(function (p, q) { return p - q; });
    var gap = 0, gapAt = 0;
    for (var i = 0; i < sorted.length; i++) {
      var next = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 2 * Math.PI;
      var g = next - sorted[i];
      if (g > gap) { gap = g; gapAt = sorted[i]; }
    }
    return { angles: angles, distinct: distinct, gap: gap, gapAt: gapAt, N: N };
  }

  function update() {
    if (!size || !pal) return;
    var r = compute();
    nOut.textContent = r.N;
    outPts.textContent = r.distinct;
    outGap.textContent = (r.gap * 180 / Math.PI).toFixed(r.gap > 0.1 ? 1 : 2) + "°";
    note.innerHTML = ANGLES[mode].text;

    var c = size / 2, R = size * 0.4;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);

    // the circle
    ctx.lineWidth = dpr;
    ctx.strokeStyle = pal.rule;
    ctx.beginPath(); ctx.arc(c, c, R, 0, 2 * Math.PI); ctx.stroke();

    // the largest gap, as an arc just outside the circle
    if (r.distinct > 1) {
      ctx.strokeStyle = pal.neg;
      ctx.lineWidth = 2.5 * dpr;
      ctx.beginPath(); ctx.arc(c, c, R + 9 * dpr, -r.gapAt - r.gap, -r.gapAt); ctx.stroke();
    }

    // the points, in order of n, later ones lighter and smaller
    var N = r.N;
    for (var n = N; n >= 0; n--) {
      var a = r.angles[n], t = N ? n / N : 0;
      var x = c + R * Math.cos(a), y = c - R * Math.sin(a);
      ctx.fillStyle = level(Math.pow(t, 0.8));
      var rad = (N <= 40 ? 5 : N <= 200 ? 3.6 : 2.6) * dpr;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI); ctx.fill();
    }
    // the start and the first few steps, labelled
    ctx.fillStyle = pal.ink;
    ctx.font = Math.round(12 * dpr) + "px 'IBM Plex Mono', ui-monospace, monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var labelled = Math.min(N, N <= 40 ? 6 : 3);
    for (n = 0; n <= labelled; n++) {
      a = r.angles[n];
      ctx.fillText("" + n, c + (R + 22 * dpr) * Math.cos(a), c - (R + 22 * dpr) * Math.sin(a));
    }
    // the angle alpha, as a wedge at the centre
    var alpha = ANGLES[mode].a;
    ctx.strokeStyle = pal.faint; ctx.lineWidth = dpr;
    ctx.setLineDash([3 * dpr, 3 * dpr]);
    ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + R, c); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + R * Math.cos(alpha), c - R * Math.sin(alpha)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(c, c, R * 0.18, -alpha, 0); ctx.stroke();
    ctx.fillStyle = pal.faint;
    ctx.font = "italic " + Math.round(14 * dpr) + "px Spectral, Georgia, serif";
    ctx.fillText("α", c + R * 0.27 * Math.cos(alpha / 2), c - R * 0.27 * Math.sin(alpha / 2));
  }

  function setMode(m) {
    mode = m;
    buttons.forEach(function (b) { b.setAttribute("aria-checked", b.dataset.rcAngle === m ? "true" : "false"); });
    update();
  }

  buttons.forEach(function (b) { b.addEventListener("click", function () { setMode(this.dataset.rcAngle); }); });
  nIn.addEventListener("input", update);

  function retheme() { requestAnimationFrame(function () { readPalette(); update(); }); }
  new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", retheme);
  }
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener("resize", resize);

  readPalette();
  setMode(mode);
  resize();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
})();
