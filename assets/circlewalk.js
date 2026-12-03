/*
  Figure 2 of the post on universality: the random walk on the circle has no
  spectral gap.

  The gate set is {R_z(alpha), R_z(-alpha)} with the uniform measure nu, so
  that the Fourier coefficient of nu at frequency k is cos(k alpha). The bump
  h_s(theta) = 1 + 2 sum_{k >= 1} exp(-k^2 s) cos(k theta), the heat kernel of
  the circle, is convolved ell times with nu:

      f_ell(theta) = 1 + 2 sum_k exp(-k^2 s) cos(k alpha)^ell cos(k theta),

  which is also the average of the translates of the bump by the walk, i.e.
  by the angles j alpha with the binomial weights of the walk after ell steps.
  Frequencies with cos(k alpha) close to +-1, which exist below any bound
  because alpha/pi is approximated by rationals, are hardly attenuated.
*/
(function () {
  "use strict";

  var plot = document.getElementById("cw-plot"), spec = document.getElementById("cw-spec");
  if (!plot || !spec || !plot.getContext) return;

  var ellIn = document.getElementById("cw-ell"), ellOut = document.getElementById("cw-ellv");
  var sIn = document.getElementById("cw-s"), sOut = document.getElementById("cw-sv");
  var outMax = document.getElementById("cw-max"), outMin = document.getElementById("cw-min"), outL2 = document.getElementById("cw-l2");
  var outDelta = document.getElementById("cw-delta"), outGap = document.getElementById("cw-gap"), outK = document.getElementById("cw-k");
  var note = document.getElementById("cw-note");
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-cw-angle]"));

  var THETA_HT = Math.acos(-(1 + Math.SQRT2 / 2) / 2);
  var PHI = (1 + Math.sqrt(5)) / 2;
  var ANGLES = {
    t: { a: Math.PI / 4, text: "α = π/4: the gates generate a finite group of eight rotations. Since cos(4α) = −1, the frequency 4 is not attenuated at all, and δ(ν, <i>t</i>) = 1 for <i>t</i> ≥ 4: the walk alternates between the two cosets of the subgroup of order four and never mixes. For a finite group δ(ν, <i>t</i>) reaches 1 as soon as <i>t</i> exceeds its design strength." },
    fifth: { a: 2 * Math.PI / 5, text: "α = 2π/5: a finite group of five rotations, with cos(5α) = 1, so δ(ν, <i>t</i>) = 1 for <i>t</i> ≥ 5." },
    ht: { a: THETA_HT, text: "α = θ, the angle of <i>HT</i>. The continued fraction of θ/π begins [0; 1, 4, 1, 2, 1, 2, 1, 4, …], with convergents of denominators 5, 6, 17, 23, 63, 86, …; at these frequencies cos(<i>k</i>α) is close to ±1 and the corresponding components of the bump survive." },
    golden: { a: 2 * Math.PI / PHI / PHI, text: "α = 2π/φ², the golden angle. Here α/π = 2/φ² is a quadratic irrational, so it is badly approximable and the gap at scale <i>t</i> decays exactly like 1/<i>t</i><sup>2</sup>; the least attenuated frequencies are the denominators 4, 17, 72, 305, … of its continued fraction, and, more weakly, the Fibonacci numbers." },
    one: { a: 1, text: "α = 1 radian. Since 22/7 and 355/113 approximate π, the frequencies 22 and 355 are almost invariant: 1 − |cos 22| ≈ 3.9 × 10<sup>−5</sup> and 1 − |cos 355| ≈ 4.5 × 10<sup>−10</sup>. The component of the bump at frequency 22 survives thousands of gates." }
  };
  var mode = "one";

  var KF = 160;   // frequencies used for the function
  var KB = 60;    // frequencies shown in the spectrum
  var N = 721;    // samples of theta on [-pi, pi]
  var THETA = new Float64Array(N);
  for (var i = 0; i < N; i++) THETA[i] = -Math.PI + 2 * Math.PI * i / (N - 1);
  var COSK = []; // COSK[k][i] = cos(k theta_i)
  for (var k = 0; k <= KF; k++) { var row = new Float64Array(N); for (i = 0; i < N; i++) row[i] = Math.cos(k * THETA[i]); COSK.push(row); }
  var F = new Float64Array(N), atten = new Float64Array(KB + 1), resp = new Float64Array(KB + 1);
  var fmax = 0, fmin = 0, l2 = 0, l2zero = 0, peak0 = 0, delta = 0, kstar = 1, gap = 0, walkPos = [], walkW = [];

  function binomWeights(ell) { // weights of the walk after ell steps at positions j alpha, j = -ell, -ell+2, ..., ell
    var out = []; // via log-binomials, for stability
    for (var m = 0; m <= ell; m++) {
      var lg = 0;
      for (var r = 1; r <= m; r++) lg += Math.log(ell - m + r) - Math.log(r);
      out.push([2 * m - ell, Math.exp(lg - ell * Math.LN2)]);
    }
    return out;
  }

  function compute() {
    var ell = +ellIn.value, s = Math.pow(10, +sIn.value), a = ANGLES[mode].a;
    peak0 = 1; l2 = 0; l2zero = 0;
    for (var i = 0; i < N; i++) F[i] = 1;
    for (var k = 1; k <= KF; k++) {
      var g = Math.exp(-k * k * s), c = Math.cos(k * a), ck = Math.pow(Math.abs(c), ell) * (c < 0 && ell % 2 ? -1 : 1);
      peak0 += 2 * g;
      var amp = 2 * g * ck;
      l2 += 2 * g * g * ck * ck; l2zero += 2 * g * g;
      if (Math.abs(amp) < 1e-12) continue;
      var row = COSK[k];
      for (i = 0; i < N; i++) F[i] += amp * row[i];
    }
    l2 = Math.sqrt(l2); l2zero = Math.sqrt(l2zero);
    fmax = -Infinity; fmin = Infinity;
    for (i = 0; i < N; i++) { if (F[i] > fmax) fmax = F[i]; if (F[i] < fmin) fmin = F[i]; }
    delta = 0; kstar = 1;
    for (k = 1; k <= KB; k++) {
      resp[k] = Math.abs(Math.cos(k * a));
      atten[k] = Math.pow(resp[k], ell);
      if (resp[k] > delta) { delta = resp[k]; kstar = k; }
    }
    gap = 1 - delta;
    var bw = binomWeights(Math.min(ell, 400));
    walkPos = []; walkW = [];
    bw.forEach(function (p) {
      var th = ((p[0] * a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      walkPos.push(th); walkW.push(p[1]);
    });
  }

  /* ---------- colours ---------- */

  var pal = null;
  function readPalette() {
    var cs = getComputedStyle(document.documentElement);
    var get = function (n, fb) { return cs.getPropertyValue(n).trim() || fb; };
    var paper = get("--os-paper", "#fbfbfd");
    pal = { ink: get("--os-ink", "#14151c"), paper: paper, rule: get("--os-rule", "#dfe1ea"), faint: get("--os-faint", "#80839a"),
      muted: get("--os-muted", "#4a4d5e"), accent: get("--os-accent", "#1f3fb8"), pos: get("--os-div-pos", "#3a5cd8"), neg: get("--os-div-neg", "#a8491c"),
      dark: /^#([0-9a-f]{6})$/i.test(paper) && (parseInt(paper.slice(1, 3), 16) * 0.2126 + parseInt(paper.slice(3, 5), 16) * 0.7152 + parseInt(paper.slice(5, 7), 16) * 0.0722) < 128 };
  }

  /* ---------- drawing ---------- */

  var pctx = plot.getContext("2d"), sctx = spec.getContext("2d");
  var dpr = 1;

  function fmt(v) {
    if (v === 0) return "0";
    var a = Math.abs(v);
    if (a >= 100) return v.toFixed(0);
    if (a >= 10) return v.toFixed(1);
    if (a >= 1) return v.toFixed(2);
    if (a >= 0.01) return v.toFixed(3);
    var e = Math.floor(Math.log10(a)), m = v / Math.pow(10, e);
    return m.toFixed(1) + "×10" + ("" + e).replace("-", "⁻").replace(/\d/g, function (d) { return "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d]; });
  }

  function drawPlot() {
    var w = plot.clientWidth; if (!w || !pal) return;
    var h = Math.round(w * 0.42);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    plot.width = Math.round(w * dpr); plot.height = Math.round(h * dpr);
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pctx.clearRect(0, 0, w, h);
    var L = 40, R = 12, T = 12, B = 26, pw = w - L - R, ph = h - T - B;
    var top = Math.max(fmax, 1.3), bot = Math.min(fmin, 0);
    function X(th) { return L + pw * (th + Math.PI) / (2 * Math.PI); }
    function Y(v) { return T + ph * (top - v) / (top - bot); }

    // grid and ticks
    pctx.font = "10.5px 'IBM Plex Mono', ui-monospace, monospace";
    pctx.strokeStyle = pal.rule; pctx.fillStyle = pal.faint; pctx.lineWidth = 1;
    pctx.textAlign = "center"; pctx.textBaseline = "top";
    [-180, -90, 0, 90, 180].forEach(function (deg) {
      var x = X(deg * Math.PI / 180);
      pctx.beginPath(); pctx.moveTo(x, T); pctx.lineTo(x, T + ph); pctx.stroke();
      pctx.fillText((deg > 0 ? "+" : "") + deg + "°", x, h - B + 7);
    });
    var step = top > 8 ? 5 : top > 3 ? 1 : 0.5;
    pctx.textAlign = "right"; pctx.textBaseline = "middle";
    for (var v = Math.ceil(bot / step) * step; v <= top; v += step) {
      var y = Y(v);
      pctx.beginPath(); pctx.moveTo(L, y); pctx.lineTo(w - R, y); pctx.stroke();
      pctx.fillText("" + Math.round(v * 100) / 100, L - 6, y);
    }
    // the walk's distribution: stems at j alpha
    var wmax = 0;
    for (var i = 0; i < walkW.length; i++) if (walkW[i] > wmax) wmax = walkW[i];
    pctx.strokeStyle = pal.neg; pctx.globalAlpha = 0.75; pctx.lineWidth = 1.2;
    for (i = 0; i < walkPos.length; i++) {
      var x = X(walkPos[i]), hh = ph * 0.28 * walkW[i] / wmax;
      if (hh < 0.5) continue;
      pctx.beginPath(); pctx.moveTo(x, T + ph); pctx.lineTo(x, T + ph - hh); pctx.stroke();
    }
    pctx.globalAlpha = 1;
    // the mean
    pctx.strokeStyle = pal.ink; pctx.setLineDash([3, 3]); pctx.globalAlpha = 0.7;
    pctx.beginPath(); pctx.moveTo(L, Y(1)); pctx.lineTo(w - R, Y(1)); pctx.stroke();
    pctx.setLineDash([]); pctx.globalAlpha = 1;
    // the function
    pctx.strokeStyle = pal.pos; pctx.lineWidth = 1.8;
    pctx.beginPath();
    for (i = 0; i < N; i++) { var xx = X(THETA[i]), yy = Y(F[i]); if (i === 0) pctx.moveTo(xx, yy); else pctx.lineTo(xx, yy); }
    pctx.stroke();
    pctx.fillStyle = pal.muted; pctx.textAlign = "left"; pctx.textBaseline = "bottom";
    pctx.font = "10.5px 'IBM Plex Mono', ui-monospace, monospace";
    pctx.fillText("mean 1", L + 4, Y(1) - 2);
  }

  function drawSpec() {
    var w = spec.clientWidth; if (!w || !pal) return;
    var h = Math.round(w * 0.3);
    spec.width = Math.round(w * dpr); spec.height = Math.round(h * dpr);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.clearRect(0, 0, w, h);
    var L = 40, R = 12, T = 10, B = 24, pw = w - L - R, ph = h - T - B;
    function X(k) { return L + pw * (k - 0.5) / KB; }
    function Y(v) { return T + ph * (1 - v); }
    sctx.font = "10.5px 'IBM Plex Mono', ui-monospace, monospace";
    sctx.strokeStyle = pal.rule; sctx.fillStyle = pal.faint; sctx.lineWidth = 1;
    sctx.textAlign = "right"; sctx.textBaseline = "middle";
    [0, 0.5, 1].forEach(function (v) {
      sctx.beginPath(); sctx.moveTo(L, Y(v)); sctx.lineTo(w - R, Y(v)); sctx.stroke();
      sctx.fillText("" + v, L - 6, Y(v));
    });
    sctx.textAlign = "center"; sctx.textBaseline = "top";
    for (var k = 10; k <= KB; k += 10) sctx.fillText("" + k, X(k), h - B + 6);
    var bw = Math.max(2, pw / KB * 0.55);
    for (k = 1; k <= KB; k++) {
      var x = X(k);
      // one-step response |cos(k alpha)| as a faint outline, the attenuation after ell steps as a bar
      sctx.fillStyle = pal.rule;
      sctx.fillRect(x - bw / 2, Y(resp[k]), bw, Y(0) - Y(resp[k]));
      sctx.fillStyle = atten[k] > 0.5 ? pal.neg : pal.accent;
      sctx.fillRect(x - bw / 2, Y(atten[k]), bw, Y(0) - Y(atten[k]));
    }
  }

  function update() {
    compute();
    var ell = +ellIn.value, s = Math.pow(10, +sIn.value);
    ellOut.textContent = ell;
    sOut.textContent = fmt(s);
    outMax.textContent = fmt(fmax); outMin.textContent = fmt(fmin);
    outL2.textContent = fmt(l2) + (ell ? " (from " + fmt(l2zero) + ")" : "");
    outDelta.textContent = fmt(delta); outGap.textContent = fmt(gap); outK.textContent = "" + kstar;
    var surv = [];
    for (var k = 1; k <= KB; k++) if (atten[k] > 0.5) surv.push(k);
    var txt = ANGLES[mode].text;
    if (ell > 0) txt += " After " + ell + " gates the components of frequency " + (surv.length ? surv.slice(0, 6).join(", ") + (surv.length > 6 ? ", …" : "") + " (below 60) keep more than half of their amplitude" : "below 60 have all lost more than half of their amplitude") + "; the least attenuated frequency below 60 is " + kstar + ", with |cos(" + kstar + "α)| = " + fmt(delta) + ".";
    note.innerHTML = txt;
    drawPlot(); drawSpec();
  }

  function setMode(m) {
    mode = m;
    buttons.forEach(function (b) { b.setAttribute("aria-checked", b.dataset.cwAngle === m ? "true" : "false"); });
    update();
  }
  buttons.forEach(function (b) { b.addEventListener("click", function () { setMode(this.dataset.cwAngle); }); });
  ellIn.addEventListener("input", update);
  sIn.addEventListener("input", update);

  function retheme() { requestAnimationFrame(function () { readPalette(); drawPlot(); drawSpec(); }); }
  new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", retheme);
  }
  if ("ResizeObserver" in window) new ResizeObserver(function () { drawPlot(); drawSpec(); }).observe(plot);
  else window.addEventListener("resize", function () { drawPlot(); drawSpec(); });

  readPalette();
  setMode(mode);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { drawPlot(); drawSpec(); });
})();
