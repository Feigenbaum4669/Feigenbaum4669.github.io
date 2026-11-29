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

  Target mode: a click on the sphere (or the "New target" button) chooses a
  state and draws a ball of trace-distance radius eps around it. The slider
  then runs up to the first L at which a net point lands in the ball, and the
  shortest circuit reaching that point is drawn gate by gate: H is a half-turn
  about the axis (x + z) / sqrt 2, T an eighth-turn about z.
*/
(function () {
  "use strict";

  var canvas = document.getElementById("enet-canvas");
  if (!canvas || !canvas.getContext) return;

  var slider = document.getElementById("enet-L");
  var outL = document.getElementById("enet-Lv");
  var outN = document.getElementById("enet-N");
  var outE = document.getElementById("enet-eps");
  var epsIn = document.getElementById("enet-e");
  var outEv = document.getElementById("enet-ev");
  var btnTarget = document.getElementById("enet-target");
  var btnClear = document.getElementById("enet-clear");
  var outHit = document.getElementById("enet-hit");
  var hitRow = document.getElementById("enet-hitrow");
  var circuitEl = document.getElementById("enet-circuit");

  var LMAX = 33;
  var EPS = ["1.000", "0.924", "0.916", "0.824", "0.707", "0.558", "0.401", "0.401",
    "0.401", "0.262", "0.262", "0.209", "0.209", "0.154", "0.142", "0.142", "0.142",
    "0.142", "0.142", "0.130", "0.079", "0.076", "0.076", "0.074", "0.066", "0.045",
    "0.042", "0.039", "0.039", "0.036", "0.031", "0.029", "0.029", "0.028"];

  /* ---- Breadth-first search over states, modulo global phase ---- */

  var R2 = Math.SQRT1_2;
  var xs = [], ys = [], zs = [], ds = [], parent = [], gate = []; // gate: 0 = H, 1 = T
  var seen = new Set();

  function visit(ar, ai, br, bi, d, from, g) {
    var x = 2 * (ar * br + ai * bi);
    var y = 2 * (ar * bi - ai * br);
    var z = (ar * ar + ai * ai) - (br * br + bi * bi);
    var key = Math.round(x * 1e6) + "," + Math.round(y * 1e6) + "," + Math.round(z * 1e6);
    if (seen.has(key)) return false;
    seen.add(key);
    xs.push(x); ys.push(y); zs.push(z); ds.push(d); parent.push(from); gate.push(g);
    return true;
  }

  visit(1, 0, 0, 0, 0, -1, -1);
  var frontier = [[1, 0, 0, 0, 0]];
  for (var d = 1; d <= LMAX; d++) {
    var next = [];
    for (var i = 0; i < frontier.length; i++) {
      var s = frontier[i], ar = s[0], ai = s[1], br = s[2], bi = s[3], from = s[4];
      // H = (X + Z) / sqrt 2
      var h = [(ar + br) * R2, (ai + bi) * R2, (ar - br) * R2, (ai - bi) * R2];
      if (visit(h[0], h[1], h[2], h[3], d, from, 0)) { h.push(xs.length - 1); next.push(h); }
      // T = diag(1, e^{i pi/4})
      var t = [ar, ai, br * R2 - bi * R2, br * R2 + bi * R2];
      if (visit(t[0], t[1], t[2], t[3], d, from, 1)) { t.push(xs.length - 1); next.push(t); }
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
      ink: cs.getPropertyValue("--os-ink").trim() || "#14151c",
      hot: cs.getPropertyValue("--os-div-neg").trim() || "#a8491c",
      paper: cs.getPropertyValue("--os-paper").trim() || "#fbfbfd",
      surface: cs.getPropertyValue("--os-surface").trim() || "#f1f2f7"
    };
  }

  /* ---- The target, its ball, and the circuit that reaches it ---- */

  var target = null;      // [x, y, z] on the sphere
  var eps = epsIn ? +epsIn.value : 0.1;
  var hit = -1;           // index of the net point first landing in the ball
  var hitL = -1;          // its depth: the first L at which the ball is hit
  var path = [];          // [{p: [x,y,z], g: gate}] from |0> to the hit point, g = gate applied to reach p
  var pathShown = 0;      // fraction of the path drawn (animated)
  var bloomL = -1, bloomT0 = 0;   // the level whose points are being born, and when
  var pulseT0 = 0;                // when the ball was hit (ring pulse)
  var now = 0;                    // timestamp of the frame being drawn
  var HAX = [R2, 0, R2];  // axis of the H rotation

  function rot(p, n, ang) { // Rodrigues: rotate p about unit axis n by ang
    var c = Math.cos(ang), s = Math.sin(ang), dot = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
    var cx = n[1] * p[2] - n[2] * p[1], cy_ = n[2] * p[0] - n[0] * p[2], cz = n[0] * p[1] - n[1] * p[0];
    return [p[0] * c + cx * s + n[0] * dot * (1 - c), p[1] * c + cy_ * s + n[1] * dot * (1 - c), p[2] * c + cz * s + n[2] * dot * (1 - c)];
  }

  function coveringLength(e) { // smallest L with EPS[L] <= e, or -1
    for (var L = 0; L <= LMAX; L++) if (+EPS[L] <= e) return L;
    return -1;
  }

  function findHit() {
    hit = -1; hitL = -1; path = [];
    if (!target) return;
    var thr = 1 - 2 * eps * eps; // trace distance <= eps  <=>  dot >= 1 - 2 eps^2
    var bestDot = -2;
    for (var i = 0; i < xs.length; i++) {
      var dot = xs[i] * target[0] + ys[i] * target[1] + zs[i] * target[2];
      if (dot < thr) continue;
      if (hit < 0 || ds[i] < hitL || (ds[i] === hitL && dot > bestDot)) { hit = i; hitL = ds[i]; bestDot = dot; }
    }
    if (hit < 0) return;
    var chain = [];
    for (var j = hit; j >= 0; j = parent[j]) chain.push(j);
    chain.reverse();
    for (var q = 0; q < chain.length; q++) {
      var idx = chain[q];
      path.push({ p: [xs[idx], ys[idx], zs[idx]], g: gate[idx] });
    }
  }

  function circuitWord() {
    var w = "";
    for (var q = 1; q < path.length; q++) w += path[q].g === 0 ? "H" : "T";
    return w;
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

  // Projection of a unit vector to canvas coordinates; depth > 0 faces the viewer
  function project(p, c, R, cy, sy, cp, sp) {
    var xr = p[0] * cy - p[1] * sy, yr = p[0] * sy + p[1] * cy;
    return { x: c + R * xr, y: c - R * (yr * sp + p[2] * cp), depth: -(yr * cp - p[2] * sp) };
  }

  function strokeCurve(pts, c, R, cy, sy, cp, sp, color, width, dash, alpha) {
    // draws a polyline on the sphere, the far parts faded
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash || []);
    for (var pass = 0; pass < 2; pass++) {
      ctx.globalAlpha = (pass === 0 ? 0.28 : 1) * (alpha === undefined ? 1 : alpha);
      ctx.beginPath();
      var open = false;
      for (var i = 0; i < pts.length; i++) {
        var q = project(pts[i], c, R, cy, sy, cp, sp);
        var near = q.depth > 0;
        if (near !== (pass === 1)) { open = false; continue; }
        if (!open) { ctx.moveTo(q.x, q.y); open = true; } else ctx.lineTo(q.x, q.y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
  }

  function draw() {
    if (!size || !palette) return;
    var L = slider ? +slider.value : 26;
    var n = upTo[L];
    var c = size / 2, R = size * 0.43;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    now = performance.now();

    // A faint shading gives the disc some volume
    var grad = ctx.createRadialGradient(c - R * 0.38, c - R * 0.42, R * 0.12, c, c, R * 1.02);
    grad.addColorStop(0, palette.paper);
    grad.addColorStop(1, palette.surface);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c, c, R, 0, 2 * Math.PI);
    ctx.fill();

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

    // In target mode, the H axis as well
    if (target) {
      var a1 = project(HAX, c, R, cy, sy, cp, sp), a2 = project([-HAX[0], -HAX[1], -HAX[2]], c, R, cy, sy, cp, sp);
      ctx.setLineDash([3 * dpr, 4 * dpr]);
      ctx.strokeStyle = palette.rule;
      ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
      ctx.setLineDash([]);
    }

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
        var rr = pass === 1 ? r * (0.82 + 0.25 * depth) : r;   // nearer points a little larger
        if (di === bloomL && now - bloomT0 < 420) rr *= 1 + 1.4 * (1 - (now - bloomT0) / 420);
        var sx = c + R * xr, syy = c - R * (yr * sp + z * cp);
        if (di <= 8 || rr > 3.2 * dpr) {
          ctx.beginPath();
          ctx.arc(sx, syy, rr * 0.62, 0, 2 * Math.PI);
          ctx.fill();
        } else {
          ctx.fillRect(sx - rr / 2, syy - rr / 2, rr, rr);
        }
      }
    }
    ctx.globalAlpha = 1;

    if (target) {
      // the ball: a circle of angular radius 2 asin(eps) about the target
      var th0 = 2 * Math.asin(Math.min(1, eps));
      var u = Math.abs(target[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      var e1 = [u[1] * target[2] - u[2] * target[1], u[2] * target[0] - u[0] * target[2], u[0] * target[1] - u[1] * target[0]];
      var ln = Math.hypot(e1[0], e1[1], e1[2]); e1 = [e1[0] / ln, e1[1] / ln, e1[2] / ln];
      var e2 = [target[1] * e1[2] - target[2] * e1[1], target[2] * e1[0] - target[0] * e1[2], target[0] * e1[1] - target[1] * e1[0]];
      var ring = [], ct = Math.cos(th0), st = Math.sin(th0);
      for (var m = 0; m <= 64; m++) {
        var ph = (m / 64) * 2 * Math.PI, cph = Math.cos(ph), sph = Math.sin(ph);
        ring.push([ct * target[0] + st * (cph * e1[0] + sph * e2[0]), ct * target[1] + st * (cph * e1[1] + sph * e2[1]), ct * target[2] + st * (cph * e1[2] + sph * e2[2])]);
      }
      strokeCurve(ring, c, R, cy, sy, cp, sp, palette.hot, 1.2 * dpr, [3 * dpr, 3 * dpr]);

      // the circuit, drawn as the arcs of its rotations, up to the fraction pathShown
      if (path.length > 1 && L >= hitL) {
        var segs = path.length - 1, shown = pathShown * segs;
        for (var q = 1; q < path.length; q++) {
          var frac = Math.max(0, Math.min(1, shown - (q - 1)));
          if (frac <= 0) break;
          var p0 = path[q - 1].p, g = path[q].g, ang = g === 0 ? Math.PI : Math.PI / 4, axis = g === 0 ? HAX : [0, 0, 1];
          var arc = [], steps = g === 0 ? 24 : 8;
          for (var k2 = 0; k2 <= steps; k2++) arc.push(rot(p0, axis, ang * frac * k2 / steps));
          strokeCurve(arc, c, R, cy, sy, cp, sp, g === 0 ? palette.ink : palette.hot, 2 * dpr);
          if (frac >= 1 && q < path.length - 1) {
            var mid = project(path[q].p, c, R, cy, sy, cp, sp);
            ctx.globalAlpha = mid.depth > 0 ? 1 : 0.35;
            ctx.fillStyle = palette.paper;
            ctx.strokeStyle = g === 0 ? palette.ink : palette.hot;
            ctx.lineWidth = 1.5 * dpr;
            ctx.beginPath(); ctx.arc(mid.x, mid.y, 2.6 * dpr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
        if (pathShown >= 1) {
          var hp = project(path[path.length - 1].p, c, R, cy, sy, cp, sp);
          ctx.globalAlpha = hp.depth > 0 ? 1 : 0.35;
          ctx.fillStyle = palette.hot;
          ctx.beginPath(); ctx.arc(hp.x, hp.y, 4 * dpr, 0, 2 * Math.PI); ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          // the state itself, travelling along the arc being drawn
          var qi = Math.min(segs, Math.floor(shown) + 1), fr = shown - (qi - 1);
          var gq = path[qi].g, pq = rot(path[qi - 1].p, gq === 0 ? HAX : [0, 0, 1], (gq === 0 ? Math.PI : Math.PI / 4) * fr);
          var mp = project(pq, c, R, cy, sy, cp, sp);
          ctx.globalAlpha = mp.depth > 0 ? 1 : 0.4;
          ctx.fillStyle = gq === 0 ? palette.ink : palette.hot;
          ctx.strokeStyle = palette.paper; ctx.lineWidth = 2 * dpr;
          ctx.beginPath(); ctx.arc(mp.x, mp.y, 5 * dpr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }

      // a ring pulse when the ball is hit
      if (pulseT0 && now - pulseT0 < 700) {
        var pu = (now - pulseT0) / 700, thp = th0 * (1 + 1.6 * pu), ring2 = [], ctp = Math.cos(thp), stp = Math.sin(thp);
        for (var m2 = 0; m2 <= 48; m2++) {
          var ph2 = (m2 / 48) * 2 * Math.PI, c2 = Math.cos(ph2), s2 = Math.sin(ph2);
          ring2.push([ctp * target[0] + stp * (c2 * e1[0] + s2 * e2[0]), ctp * target[1] + stp * (c2 * e1[1] + s2 * e2[1]), ctp * target[2] + stp * (c2 * e1[2] + s2 * e2[2])]);
        }
        strokeCurve(ring2, c, R, cy, sy, cp, sp, palette.hot, 1.5 * dpr, null, 1 - pu);
      }

      // the target itself
      var tp = project(target, c, R, cy, sy, cp, sp);
      ctx.globalAlpha = tp.depth > 0 ? 1 : 0.35;
      ctx.strokeStyle = palette.hot; ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath(); ctx.moveTo(tp.x - 6 * dpr, tp.y); ctx.lineTo(tp.x + 6 * dpr, tp.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tp.x, tp.y - 6 * dpr); ctx.lineTo(tp.x, tp.y + 6 * dpr); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Poles
    ctx.fillStyle = palette.faint;
    ctx.font = "italic " + Math.round(15 * dpr) + "px Spectral, Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("|0⟩", c, c - R * cp - 9 * dpr);
    ctx.textBaseline = "top";
    ctx.fillText("|1⟩", c, c + R * cp + 9 * dpr);
    if (target) {
      var hl = project(HAX, c, R, cy, sy, cp, sp);
      ctx.font = "italic " + Math.round(13 * dpr) + "px Spectral, Georgia, serif";
      ctx.textBaseline = "middle"; ctx.textAlign = hl.x > c ? "left" : "right";
      ctx.globalAlpha = hl.depth > 0 ? 1 : 0.5;
      ctx.fillText("H", hl.x + (hl.x > c ? 7 : -7) * dpr, hl.y);
      ctx.globalAlpha = 1;
    }
  }

  var lastL = -1;
  function updateReadout() {
    var L = slider ? +slider.value : 26;
    if (L > lastL) { bloomL = L; bloomT0 = performance.now(); }
    lastL = L;
    if (outL) outL.textContent = L;
    if (outN) outN.textContent = upTo[L].toLocaleString("en-US");
    if (outE) outE.textContent = EPS[L];
    if (outEv) outEv.textContent = eps.toFixed(2);
    if (outHit) {
      if (!target) {
        outHit.textContent = "Click anywhere on the sphere to pick a target state, and watch a circuit reach it.";
      } else {
        var cl = coveringLength(eps);
        var cov = cl < 0 ? "beyond ℓ = " + LMAX : "ℓ(S, ε) = " + cl;
        if (hit < 0) outHit.textContent = "No point within ε of the target up to ℓ = " + LMAX + ". Raise ε.";
        else if (L < hitL) outHit.textContent = "The ball is still empty at ℓ = " + L + "; the first hit comes at ℓ = " + hitL + ". Every state is hit by " + cov + ".";
        else {
          var dot = xs[hit] * target[0] + ys[hit] * target[1] + zs[hit] * target[2];
          var dist = Math.sqrt(Math.max(0, (1 - dot) / 2));
          outHit.textContent = "Hit at ℓ = " + hitL + ", at trace distance " + dist.toFixed(3) + " from the target. Every state is hit by " + cov + ".";
        }
      }
    }
    if (circuitEl) {
      while (circuitEl.firstChild) circuitEl.removeChild(circuitEl.firstChild);
      var show = target && hit >= 0 && L >= hitL && path.length > 1;
      circuitEl.style.display = show ? "" : "none";
      if (show) {
        var k0 = document.createElement("span"); k0.className = "os-circ-ket"; k0.textContent = "|0⟩"; circuitEl.appendChild(k0);
        for (var q = 1; q < path.length; q++) {
          var g = document.createElement("span");
          g.className = "os-gate " + (path[q].g === 0 ? "os-gate-h" : "os-gate-t");
          g.textContent = path[q].g === 0 ? "H" : "T";
          circuitEl.appendChild(g);
        }
        var k1 = document.createElement("span"); k1.className = "os-circ-ket"; k1.textContent = "≈ target"; circuitEl.appendChild(k1);
        syncGates();
      }
    }
  }

  function syncGates() {
    if (!circuitEl) return;
    var boxes = circuitEl.querySelectorAll(".os-gate"), shown = pathShown * boxes.length;
    for (var i = 0; i < boxes.length; i++) {
      boxes[i].classList.toggle("is-done", i + 1 <= shown);
      boxes[i].classList.toggle("is-live", i < shown && i + 1 > shown);
    }
  }

  /* ---- Interaction ---- */

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dragging = false, moved = false, visible = true, raf = 0, last = 0, lastX = 0, lastY = 0, downX = 0, downY = 0;
  var vyaw = 0, vpitch = 0, lastMoveT = 0;   // drag velocity, for the inertia after release

  function tick(t) {
    raf = 0;
    if (reduceMotion || dragging || !visible || document.hidden) { last = 0; return; }
    var dt = last ? Math.min(64, t - last) : 16;
    last = t;
    if (Math.abs(vyaw) > 0.00004 || Math.abs(vpitch) > 0.00004) {
      yaw += vyaw * dt;
      pitch = Math.max(-1.3, Math.min(1.3, pitch + vpitch * dt));
      var decay = Math.pow(0.9955, dt);
      vyaw *= decay; vpitch *= decay;
    } else {
      vyaw = vpitch = 0;
      yaw += dt * 0.00011;
    }
    draw();
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (!raf && !reduceMotion) raf = requestAnimationFrame(tick);
  }

  // Sweeps the slider from `from` to `to`, then calls done; one sweep at a time
  var sweepRaf = 0;
  function cancelSweep() { if (sweepRaf) { cancelAnimationFrame(sweepRaf); sweepRaf = 0; } }
  function sweep(from, to, dur, done) {
    cancelSweep();
    if (!slider) { if (done) done(); return; }
    if (reduceMotion || to === from) { slider.value = to; updateReadout(); draw(); if (done) done(); return; }
    var t0 = 0;
    var step = function (t) {
      if (!t0) t0 = t;
      var u = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - u, 3);
      slider.value = Math.round(from + (to - from) * e);
      updateReadout(); draw();
      if (u < 1) sweepRaf = requestAnimationFrame(step); else { sweepRaf = 0; if (done) done(); }
    };
    slider.value = from; updateReadout(); draw();
    sweepRaf = requestAnimationFrame(step);
  }

  // Reveals the circuit arc by arc
  var pathRaf = 0;
  function revealPath() {
    if (pathRaf) { cancelAnimationFrame(pathRaf); pathRaf = 0; }
    if (reduceMotion || path.length < 2) { pathShown = 1; syncGates(); draw(); return; }
    pathShown = 0;
    var t0 = 0, dur = 120 * (path.length - 1) + 300;
    var step = function (t) {
      if (!t0) t0 = t;
      pathShown = Math.min(1, (t - t0) / dur);
      syncGates();
      draw();
      if (pathShown < 1) pathRaf = requestAnimationFrame(step);
      else { pathRaf = 0; pulseT0 = performance.now(); start(); }
    };
    pathRaf = requestAnimationFrame(step);
  }

  function setTarget(p, animate) {
    target = p;
    findHit();
    pathShown = 0;
    if (btnClear) btnClear.style.display = "";
    if (hit >= 0 && animate && slider) {
      sweep(0, hitL, 350 + 55 * hitL, revealPath);
    } else {
      if (slider && hit >= 0 && +slider.value < hitL) slider.value = hitL;
      updateReadout();
      revealPath();
    }
    updateReadout();
  }

  function clearTarget() {
    target = null; hit = -1; hitL = -1; path = []; pathShown = 0;
    cancelSweep();
    if (btnClear) btnClear.style.display = "none";
    updateReadout();
    draw();
  }

  function randomTarget() {
    var z = 2 * Math.random() - 1, ph = 2 * Math.PI * Math.random(), r = Math.sqrt(1 - z * z);
    return [r * Math.cos(ph), r * Math.sin(ph), z];
  }

  // Inverse of the projection, for a click on the near hemisphere; null outside the disc
  function unproject(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var c = size / 2, R = size * 0.43;
    var u = ((clientX - rect.left) * dpr - c) / R, v = -(((clientY - rect.top) * dpr - c) / R);
    var w2 = 1 - u * u - v * v;
    if (w2 < 0) return null;
    var w = Math.sqrt(w2);
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var yr = sp * v - cp * w, z = cp * v + sp * w;
    return [u * cy + yr * sy, -u * sy + yr * cy, z];
  }

  if (slider) {
    slider.addEventListener("input", function () {
      cancelSweep();
      updateReadout();
      if (target && hit >= 0 && +slider.value >= hitL && pathShown < 1 && !pathRaf) revealPath();
      draw();
    });
  }
  if (epsIn) {
    epsIn.addEventListener("input", function () {
      eps = +epsIn.value;
      if (target) { findHit(); pathShown = 1; }
      updateReadout();
      draw();
    });
  }
  if (btnTarget) btnTarget.addEventListener("click", function () { setTarget(randomTarget(), true); });
  if (btnClear) btnClear.addEventListener("click", clearTarget);

  canvas.addEventListener("pointerdown", function (e) {
    dragging = true; moved = false; vyaw = vpitch = 0;
    lastX = downX = e.clientX; lastY = downY = e.clientY; lastMoveT = performance.now();
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 4) moved = true;
    if (!moved) return;
    var tnow = performance.now(), dtm = Math.max(1, tnow - lastMoveT);
    var dyaw = (e.clientX - lastX) * 0.01, dpitch = (e.clientY - lastY) * 0.01;
    yaw += dyaw;
    pitch = Math.max(-1.3, Math.min(1.3, pitch + dpitch));
    vyaw = 0.6 * vyaw + 0.4 * (dyaw / dtm);
    vpitch = 0.6 * vpitch + 0.4 * (dpitch / dtm);
    lastX = e.clientX; lastY = e.clientY; lastMoveT = tnow;
    draw();
  });
  function release(e) {
    if (!dragging) return;
    dragging = false;
    last = 0;
    if (performance.now() - lastMoveT > 80) vyaw = vpitch = 0;   // a held pointer leaves no spin
    vyaw = Math.max(-0.02, Math.min(0.02, vyaw)); vpitch = Math.max(-0.02, Math.min(0.02, vpitch));
    if (!moved && e && e.type === "pointerup") {
      var p = unproject(e.clientX, e.clientY);
      if (p) setTarget(p, true);
    }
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
  if (btnClear) btnClear.style.display = "none";
  updateReadout();
  resize();
  start();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  // On load, let the net fill in: sweep the slider from 0 to its initial value once.
  if (slider && !reduceMotion) {
    var initial = +slider.value;
    var stopIntro = function () { if (sweepRaf) { cancelSweep(); slider.value = initial; updateReadout(); draw(); } };
    slider.addEventListener("pointerdown", stopIntro, { once: true });
    slider.addEventListener("keydown", stopIntro, { once: true });
    sweep(0, initial, 1800);
  }
})();
