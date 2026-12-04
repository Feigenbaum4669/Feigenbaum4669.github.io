/*
  Figure 3 of the post on universality: a universality test for single-qubit
  gate sets, after Sawicki, Mattioli and Zimborás.

  For a set S of gates the page computes, for t = 1, 2, 3, the dimension of the
  commutant C(S^{t,t}) of the operators U^{(x)t} (x) conj(U)^{(x)t}, U in S, and
  compares it with the value 2, 14, 132 for the whole group PU(2). The set is
  universal exactly when the dimension at t = 3 is 132. It also computes
  delta(nu_S, t) for t <= 6, where nu_S is uniform on S together with the
  identity, and the orders of the gates and of their pairwise products.

  Everything reduces to the spin-k representations with k <= 6: the commutant
  of S^{t,t} is the space of S-invariant vectors in U^{2t,2t}, which contains
  spin k with multiplicity m_k(2t), and an S-invariant vector of spin k is a
  common fixed vector of the matrices D^k(g), g in S. The matrices D^k are
  built as the action of SU(2) on homogeneous polynomials of degree 2k in two
  variables, in the orthonormal basis sqrt(C(2k, j)) x^j y^(2k - j).

  The same fixed vectors are harmonic polynomials of degree k on the Bloch
  sphere that every gate leaves invariant. The figure also computes them
  directly, as the fixed polynomials of the rotations of the gates acting on
  the homogeneous polynomials of degree k in (x, y, z), and draws the one of
  lowest degree on the sphere: the feature of the sphere that the gates
  cannot erase, and the reason the set is not universal. The lowest degree
  also places the closure of the generated group among the closed subgroups
  of SO(3): 1 for a fixed axis (cyclic groups, the circle), 2 for a fixed
  line (dihedral groups, O(2)), 3, 4, 6 for the tetrahedral, octahedral and
  icosahedral groups, and none for PU(2) itself.
*/
(function () {
  "use strict";

  var palette = document.getElementById("ck-palette");
  if (!palette) return;
  var buttons = Array.prototype.slice.call(palette.querySelectorAll("[data-ck-gate]"));
  var cells = { 1: document.getElementById("ck-d1"), 2: document.getElementById("ck-d2"), 3: document.getElementById("ck-d3") };
  var barsBox = document.getElementById("ck-bars"), orders = document.getElementById("ck-orders");
  var verdict = document.getElementById("ck-verdict"), setOut = document.getElementById("ck-set");
  var fpBox = document.getElementById("ck-fp"), ladder = document.getElementById("ck-ladder"), closureOut = document.getElementById("ck-closure");
  var sphere = document.getElementById("ck-sphere"), sphereNote = document.getElementById("ck-sphere-note");

  var HAAR = { 1: 2, 2: 14, 3: 132 };
  // multiplicity of spin k in (pi_0 + pi_1)^{(x) n}, n = 2t
  var MULT = { 1: [2, 3, 1], 2: [14, 28, 20, 7, 1], 3: [132, 297, 275, 154, 54, 11, 1] };

  /* ---------- complex numbers and small matrices ---------- */

  function C(re, im) { return [re, im || 0]; }
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cadd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
  function cpow(a, n) { var r = C(1); for (var i = 0; i < n; i++) r = cmul(r, a); return r; }
  function cabs(a) { return Math.hypot(a[0], a[1]); }
  function expi(t) { return [Math.cos(t), Math.sin(t)]; }
  function mat2mul(A, B) {
    var R = [[C(0), C(0)], [C(0), C(0)]];
    for (var i = 0; i < 2; i++) for (var j = 0; j < 2; j++) for (var k = 0; k < 2; k++) R[i][j] = cadd(R[i][j], cmul(A[i][k], B[k][j]));
    return R;
  }
  function su2(U) { // divide by a square root of the determinant
    var det = cadd(cmul(U[0][0], U[1][1]), [-cmul(U[0][1], U[1][0])[0], -cmul(U[0][1], U[1][0])[1]]);
    var r = Math.sqrt(cabs(det)), ph = Math.atan2(det[1], det[0]) / 2, inv = [Math.cos(-ph) / r, Math.sin(-ph) / r];
    return U.map(function (row) { return row.map(function (z) { return cmul(z, inv); }); });
  }
  function rotAngle(U) { // rotation angle of a unitary on the Bloch sphere, in [0, pi]
    var V = su2(U), tr = cadd(V[0][0], V[1][1]);
    return 2 * Math.acos(Math.max(-1, Math.min(1, Math.abs(tr[0]) / 2)));
  }

  var R2 = Math.SQRT1_2;
  var GATES = {
    H: { m: [[C(R2), C(R2)], [C(R2), C(-R2)]], label: "H", desc: "the Hadamard gate, a rotation by π about the axis (1, 0, 1)/√2" },
    S: { m: [[C(1), C(0)], [C(0), C(0, 1)]], label: "S", desc: "the phase gate, a rotation by π/2 about z" },
    T: { m: [[C(1), C(0)], [C(0), expi(Math.PI / 4)]], label: "T", desc: "a rotation by π/4 about z" },
    X: { m: [[C(0), C(1)], [C(1), C(0)]], label: "X", desc: "a rotation by π about x" },
    Z: { m: [[C(1), C(0)], [C(0), C(-1)]], label: "Z", desc: "a rotation by π about z" },
    Rz1: { m: [[expi(-0.5), C(0)], [C(0), expi(0.5)]], label: "R<sub>z</sub>(1)", desc: "a rotation by one radian about z" },
    Rx1: { m: [[C(Math.cos(0.5)), C(0, -Math.sin(0.5))], [C(0, -Math.sin(0.5)), C(Math.cos(0.5))]], label: "R<sub>x</sub>(1)", desc: "a rotation by one radian about x" },
    Rz5: { m: [[expi(-Math.PI / 5), C(0)], [C(0), expi(Math.PI / 5)]], label: "R<sub>z</sub>(2π/5)", desc: "a rotation by 2π/5 about z" },
    Ru3: { m: (function () { // rotation by 2pi/3 about u = (1, 1, 1)/sqrt3, the diagonal of the cube
      var c = Math.cos(Math.PI / 3), sn = Math.sin(Math.PI / 3) / Math.sqrt(3);
      return [[C(c, -sn), C(-sn, -sn)], [C(sn, -sn), C(c, sn)]];
    })(), label: "R<sub>u</sub>(2π/3)", desc: "a rotation by 2π/3 about u = (1, 1, 1)/√3, a diagonal of the cube" },
    Rv5: { m: (function () { // rotation by 2pi/5 about v = (2, 0, 1)/sqrt5, which makes the angle arccos(1/sqrt5) with z: z and v are two five-fold axes of one icosahedron
      var c = Math.cos(Math.PI / 5), sn = Math.sin(Math.PI / 5), vz = 1 / Math.sqrt(5), vx = 2 / Math.sqrt(5);
      return [[C(c, -sn * vz), C(0, -sn * vx)], [C(0, -sn * vx), C(c, sn * vz)]];
    })(), label: "R<sub>v</sub>(2π/5)", desc: "a rotation by 2π/5 about v = (2, 0, 1)/√5, a second five-fold axis of an icosahedron with one axis along z" }
  };

  /* ---------- the spin-k matrices ---------- */

  var binom = [];
  for (var n = 0; n <= 12; n++) { binom[n] = [1]; for (var j = 1; j <= n; j++) binom[n][j] = binom[n][j - 1] * (n - j + 1) / j; }

  function polyPow(p, q, e) { // coefficients of (p x + q y)^e in x^i y^(e-i)
    var out = [];
    for (var i = 0; i <= e; i++) out.push(cmul(C(binom[e][i]), cmul(cpow(p, i), cpow(q, e - i))));
    return out;
  }
  function spin(U, k) {
    var n = 2 * k, g = su2(U), a = g[0][0], b = g[0][1], c = g[1][0], d = g[1][1];
    var D = [];
    for (var i = 0; i <= n; i++) { D.push([]); for (var j = 0; j <= n; j++) D[i].push(C(0)); }
    for (j = 0; j <= n; j++) {
      var p1 = polyPow(a, c, j), p2 = polyPow(b, d, n - j), prod = [];
      for (i = 0; i <= n; i++) prod.push(C(0));
      for (var u = 0; u <= j; u++) for (var v = 0; v <= n - j; v++) prod[u + v] = cadd(prod[u + v], cmul(p1[u], p2[v]));
      for (i = 0; i <= n; i++) D[i][j] = cmul(prod[i], C(Math.sqrt(binom[n][j] / binom[n][i])));
    }
    return D;
  }

  /* ---------- eigenvalues of a Hermitian matrix (real symmetric embedding, Jacobi) ---------- */

  function hermEigenvalues(M) {
    var n = M.length, N = 2 * n, A = [];
    for (var i = 0; i < N; i++) { A.push(new Float64Array(N)); }
    for (i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      A[i][j] = M[i][j][0]; A[i + n][j + n] = M[i][j][0];
      A[i][j + n] = -M[i][j][1]; A[i + n][j] = M[i][j][1];
    }
    for (var sweep = 0; sweep < 60; sweep++) {
      var off = 0;
      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) off += A[i][j] * A[i][j];
      if (off < 1e-24) break;
      for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
        if (Math.abs(A[i][j]) < 1e-300) continue;
        var th = (A[j][j] - A[i][i]) / (2 * A[i][j]);
        var t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        var c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (var k = 0; k < N; k++) { var aki = A[k][i], akj = A[k][j]; A[k][i] = c * aki - s * akj; A[k][j] = s * aki + c * akj; }
        for (k = 0; k < N; k++) { var aik = A[i][k], ajk = A[j][k]; A[i][k] = c * aik - s * ajk; A[j][k] = s * aik + c * ajk; }
      }
    }
    var ev = [];
    for (i = 0; i < N; i++) ev.push(A[i][i]);
    ev.sort(function (p, q) { return p - q; });
    var out = []; // each eigenvalue of M appears twice
    for (i = 0; i < N; i += 2) out.push(ev[i]);
    return out;
  }

  function fixedDim(mats) { // dimension of the common fixed space of unitary matrices
    var n = mats[0].length, M = [];
    for (var i = 0; i < n; i++) { M.push([]); for (var j = 0; j < n; j++) M[i].push(C(0)); }
    mats.forEach(function (D) {
      // M += (D - I)^dagger (D - I)
      for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
        var s = C(0);
        for (var k = 0; k < n; k++) {
          var dki = [D[k][i][0] - (k === i ? 1 : 0), D[k][i][1]], dkj = [D[k][j][0] - (k === j ? 1 : 0), D[k][j][1]];
          s = cadd(s, cmul([dki[0], -dki[1]], dkj));
        }
        M[i][j] = cadd(M[i][j], s);
      }
    });
    var ev = hermEigenvalues(M), count = 0;
    ev.forEach(function (e) { if (e < 1e-8) count++; });
    return count;
  }

  function specNorm(A) { // largest singular value
    var n = A.length, M = [];
    for (var i = 0; i < n; i++) { M.push([]); for (var j = 0; j < n; j++) { var s = C(0); for (var k = 0; k < n; k++) s = cadd(s, cmul([A[k][i][0], -A[k][i][1]], A[k][j])); M[i].push(s); } }
    var ev = hermEigenvalues(M);
    return Math.sqrt(Math.max(0, ev[ev.length - 1]));
  }

  /* ---------- invariant polynomials on the Bloch sphere ---------- */

  function rot3(U) { // the rotation of the Bloch sphere: R_ij = tr(sigma_i U sigma_j U^dagger) / 2
    var g = su2(U), a = g[0][0], b = g[0][1], c = g[1][0], d = g[1][1];
    // g = [[a, b], [c, d]] in SU(2); write g = w I - i (x X + y Y + z Z)
    var w = (a[0] + d[0]) / 2, z = -(a[1] - d[1]) / 2, x = -(b[1] + c[1]) / 2, y = (c[0] - b[0]) / 2;
    // the rotation of the quaternion w + xi + yj + zk
    return [
      [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
      [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
      [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]
    ];
  }
  function axisOf(U) { // unit axis of the rotation, or null for the identity
    var g = su2(U), w = (g[0][0][0] + g[1][1][0]) / 2, z = -(g[0][0][1] - g[1][1][1]) / 2, x = -(g[0][1][1] + g[1][0][1]) / 2, y = (g[1][0][0] - g[0][1][0]) / 2;
    var n = Math.hypot(x, y, z);
    if (n < 1e-9) return null;
    return w < 0 ? [-x / n, -y / n, -z / n] : [x / n, y / n, z / n];
  }

  var MONO = {}; // degree -> { list: [[a, b, c], ...], index: { "a,b,c": i } }
  function monomials(k) {
    if (MONO[k]) return MONO[k];
    var list = [], index = {};
    for (var a = k; a >= 0; a--) for (var b = k - a; b >= 0; b--) { var c = k - a - b; index[a + "," + b + "," + c] = list.length; list.push([a, b, c]); }
    return (MONO[k] = { list: list, index: index });
  }
  function polyMulLinear(poly, L) { // poly: { key: coeff } homogeneous; L = [l0, l1, l2] a linear form
    var out = {};
    Object.keys(poly).forEach(function (key) {
      var e = key.split(",").map(Number), v = poly[key];
      for (var i = 0; i < 3; i++) {
        if (!L[i]) continue;
        var f = e.slice(); f[i]++;
        var nk = f.join(",");
        out[nk] = (out[nk] || 0) + v * L[i];
      }
    });
    return out;
  }
  function polyMatrix(R, k) { // the substitution x_i -> sum_j R_ji x_j on the monomials of degree k
    var m = monomials(k), N = m.list.length, M = [];
    for (var i = 0; i < N; i++) M.push(new Float64Array(N));
    var L = [[R[0][0], R[1][0], R[2][0]], [R[0][1], R[1][1], R[2][1]], [R[0][2], R[1][2], R[2][2]]];
    m.list.forEach(function (e, j) {
      var poly = { "0,0,0": 1 };
      for (var v = 0; v < 3; v++) for (var r = 0; r < e[v]; r++) poly = polyMulLinear(poly, L[v]);
      Object.keys(poly).forEach(function (key) { M[m.index[key]][j] = poly[key]; });
    });
    return M;
  }
  function symEigen(A) { // Jacobi, real symmetric: eigenvalues and eigenvectors (columns of V)
    var n = A.length, V = [], i, j, k;
    for (i = 0; i < n; i++) { V.push(new Float64Array(n)); V[i][i] = 1; }
    A = A.map(function (row) { return Float64Array.from(row); });
    for (var sweep = 0; sweep < 80; sweep++) {
      var off = 0;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
      if (off < 1e-26) break;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
        if (Math.abs(A[i][j]) < 1e-300) continue;
        var th = (A[j][j] - A[i][i]) / (2 * A[i][j]);
        var t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        var c = 1 / Math.sqrt(t * t + 1), sn = t * c;
        for (k = 0; k < n; k++) { var aki = A[k][i], akj = A[k][j]; A[k][i] = c * aki - sn * akj; A[k][j] = sn * aki + c * akj; }
        for (k = 0; k < n; k++) { var aik = A[i][k], ajk = A[j][k]; A[i][k] = c * aik - sn * ajk; A[j][k] = sn * aik + c * ajk; }
        for (k = 0; k < n; k++) { var vki = V[k][i], vkj = V[k][j]; V[k][i] = c * vki - sn * vkj; V[k][j] = sn * vki + c * vkj; }
      }
    }
    var vals = [];
    for (i = 0; i < n; i++) vals.push(A[i][i]);
    return { values: vals, vectors: V };
  }
  function invariantPolys(rots, k) { // basis of the polynomials of degree k fixed by every rotation
    var N = monomials(k).list.length, B = [], i, j, l;
    for (i = 0; i < N; i++) B.push(new Float64Array(N));
    rots.forEach(function (R) {
      var M = polyMatrix(R, k);
      for (i = 0; i < N; i++) M[i][i] -= 1;
      for (i = 0; i < N; i++) for (j = 0; j < N; j++) { var acc = 0; for (l = 0; l < N; l++) acc += M[l][i] * M[l][j]; B[i][j] += acc; }
    });
    var eg = symEigen(B), out = [];
    for (i = 0; i < N; i++) if (eg.values[i] < 1e-9) { var v = new Float64Array(N); for (j = 0; j < N; j++) v[j] = eg.vectors[j][i]; out.push(v); }
    return out;
  }
  function radialPower(k) { // coefficients of (x^2 + y^2 + z^2)^{k/2} on the monomials of degree k
    var poly = { "0,0,0": 1 };
    for (var r = 0; r < k / 2; r++) {
      var next = {};
      Object.keys(poly).forEach(function (key) {
        var e = key.split(",").map(Number);
        for (var i = 0; i < 3; i++) { var f = e.slice(); f[i] += 2; var nk = f.join(","); next[nk] = (next[nk] || 0) + poly[key]; }
      });
      poly = next;
    }
    var m = monomials(k), v = new Float64Array(m.list.length);
    Object.keys(poly).forEach(function (key) { v[m.index[key]] = poly[key]; });
    return v;
  }
  function dfact(n) { var r = 1; for (var i = n; i > 1; i -= 2) r *= i; return r; }
  function sphereMean(poly, k) { // mean over the unit sphere: x^a y^b z^c averages to (a-1)!!(b-1)!!(c-1)!!/(a+b+c+1)!! for even exponents, 0 otherwise
    var m = monomials(k).list, mean = 0;
    for (var i = 0; i < m.length; i++) {
      var e = m[i];
      if (!poly[i] || e[0] % 2 || e[1] % 2 || e[2] % 2) continue;
      mean += poly[i] * dfact(e[0] - 1) * dfact(e[1] - 1) * dfact(e[2] - 1) / dfact(k + 1);
    }
    return mean;
  }
  function polyScale(poly, k) { // max of |f - mean| over a sample of the whole sphere
    var m = monomials(k).list, mean = sphereMean(poly, k), best = 1e-12;
    for (var a = 0; a < 48; a++) for (var b = 0; b < 24; b++) {
      var th = Math.PI * (b + 0.5) / 24, ph = 2 * Math.PI * (a + 0.5) / 48, x = Math.sin(th) * Math.cos(ph), y = Math.sin(th) * Math.sin(ph), z = Math.cos(th), f = -mean;
      for (var i = 0; i < m.length; i++) if (poly[i]) f += poly[i] * Math.pow(x, m[i][0]) * Math.pow(y, m[i][1]) * Math.pow(z, m[i][2]);
      if (Math.abs(f) > best) best = Math.abs(f);
    }
    return best;
  }
  function lowestInvariant(rots, k) { // a non-constant invariant polynomial of degree k, as monomial coefficients, or null
    var basis = invariantPolys(rots, k);
    if (!basis.length) return null;
    var best = null, bestNorm = 1e-6;
    var rk = k % 2 === 0 ? radialPower(k) : null, rkn = 0, i;
    if (rk) { for (i = 0; i < rk.length; i++) rkn += rk[i] * rk[i]; }
    basis.forEach(function (v) {
      var w = Float64Array.from(v), nrm = 0;
      if (rk) { var d = 0; for (i = 0; i < w.length; i++) d += w[i] * rk[i]; for (i = 0; i < w.length; i++) w[i] -= d / rkn * rk[i]; }
      for (i = 0; i < w.length; i++) nrm += w[i] * w[i];
      if (nrm > bestNorm) { bestNorm = nrm; best = w; }
    });
    return best;
  }

  /* ---------- the sphere ---------- */

  var pal = null;
  function hex(str, fb) {
    var m = /^#([0-9a-f]{6})$/i.exec((str || "").trim()), h = m ? m[1] : fb;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function readPalette() {
    var cs = getComputedStyle(document.documentElement);
    var get = function (n, fb) { return cs.getPropertyValue(n).trim() || fb; };
    pal = { pos: hex(get("--os-div-pos", "#3a5cd8"), "3a5cd8"), neg: hex(get("--os-div-neg", "#a8491c"), "a8491c"),
      mid: hex(get("--os-surface", "#f1f2f7"), "f1f2f7"), paper: hex(get("--os-paper", "#fbfbfd"), "fbfbfd"),
      rule: get("--os-rule", "#dfe1ea"), ink: get("--os-ink", "#14151c"), faint: get("--os-faint", "#80839a"), muted: get("--os-muted", "#4d4f5e") };
  }

  var sctx = sphere && sphere.getContext ? sphere.getContext("2d") : null, ssize = 0, sdpr = 1, yaw = 0.7, pitch = 0.42;
  var current = { poly: null, degree: null, axes: [] };

  function resizeSphere() {
    if (!sphere) return;
    var w = sphere.clientWidth;
    if (!w) return;
    sdpr = Math.min(window.devicePixelRatio || 1, 2);
    ssize = Math.round(w * sdpr);
    sphere.width = ssize; sphere.height = ssize;
    drawSphere();
  }

  function drawSphere() {
    if (!sctx || !ssize || !pal) return;
    var c = ssize / 2, R = ssize * 0.44;
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    function proj(p) {
      var xr = p[0] * cy - p[1] * sy, yr = p[0] * sy + p[1] * cy;
      return [c + R * xr, c - R * (yr * sp + p[2] * cp), p[2] * sp - yr * cp];
    }
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, ssize, ssize);
    var img = sctx.createImageData(ssize, ssize), data = img.data;
    var poly = current.poly, deg = current.degree, mono = poly ? monomials(deg).list : null;
    var mean = poly ? sphereMean(poly, deg) : 0;
    // first pass: evaluate on a grid to normalise
    var vals = null, maxAbs = 1e-12;
    if (poly) {
      vals = new Float32Array(ssize * ssize);
      for (var j = 0; j < ssize; j++) for (var i = 0; i < ssize; i++) {
        var u = (i + 0.5 - c) / R, v = (c - j - 0.5) / R, rr = u * u + v * v;
        if (rr > 1) continue;
        var w = Math.sqrt(1 - rr);
        var yr = sp * v - cp * w, z = cp * v + sp * w, p0 = u * cy + yr * sy, p1 = -u * sy + yr * cy;
        var px = [1, p0], py = [1, p1], pz = [1, z];
        for (var e = 2; e <= deg; e++) { px[e] = px[e - 1] * p0; py[e] = py[e - 1] * p1; pz[e] = pz[e - 1] * z; }
        var f = 0;
        for (var m = 0; m < mono.length; m++) if (poly[m]) f += poly[m] * px[mono[m][0]] * py[mono[m][1]] * pz[mono[m][2]];
        f -= mean;
        vals[j * ssize + i] = f;
        if (Math.abs(f) > maxAbs) maxAbs = Math.abs(f);
      }
    }
    for (j = 0; j < ssize; j++) for (i = 0; i < ssize; i++) {
      u = (i + 0.5 - c) / R; v = (c - j - 0.5) / R; rr = u * u + v * v;
      if (rr > 1) continue;
      w = Math.sqrt(1 - rr);
      var shade = 0.82 + 0.18 * Math.max(0, 0.35 * u + 0.5 * v + 0.8 * w); // a light from the upper left
      var col;
      if (poly) {
        var t = Math.max(-1, Math.min(1, vals[j * ssize + i] / (current.scale || maxAbs))); // in [-1, 1]
        var target = t >= 0 ? pal.pos : pal.neg, a = Math.pow(Math.abs(t), 0.85);
        col = [pal.mid[0] + (target[0] - pal.mid[0]) * a, pal.mid[1] + (target[1] - pal.mid[1]) * a, pal.mid[2] + (target[2] - pal.mid[2]) * a];
      } else {
        col = [pal.mid[0], pal.mid[1], pal.mid[2]];
      }
      var o = 4 * (j * ssize + i), edge = Math.min(1, (1 - Math.sqrt(rr)) * R / sdpr);
      data[o] = col[0] * shade; data[o + 1] = col[1] * shade; data[o + 2] = col[2] * shade; data[o + 3] = 255 * Math.max(0, edge);
    }
    sctx.putImageData(img, 0, 0);
    sctx.lineWidth = sdpr; sctx.strokeStyle = pal.rule;
    sctx.beginPath(); sctx.arc(c, c, R, 0, 2 * Math.PI); sctx.stroke();
    // the axes of the gates
    sctx.font = "italic " + Math.round(12 * sdpr) + "px Spectral, Georgia, serif";
    sctx.textAlign = "center"; sctx.textBaseline = "middle";
    current.axes.forEach(function (ax) {
      var qp = proj(ax.n), qm = proj([-ax.n[0], -ax.n[1], -ax.n[2]]), labelSign = qp[2] >= qm[2] ? 1 : -1;
      [1, -1].forEach(function (sg) {
        var q = sg > 0 ? qp : qm, near = q[2] > 0;
        sctx.globalAlpha = near ? 1 : 0.35;
        sctx.fillStyle = pal.ink;
        sctx.beginPath(); sctx.arc(q[0], q[1], 2.6 * sdpr, 0, 2 * Math.PI); sctx.fill();
        if (sg === labelSign) { var tip = proj([sg * ax.n[0] * 1.13, sg * ax.n[1] * 1.13, sg * ax.n[2] * 1.13]); sctx.fillText(ax.label, tip[0], tip[1]); }
        sctx.globalAlpha = 1;
      });
    });
  }

  if (sctx) {
    var dragging = false, lastX = 0, lastY = 0;
    sphere.addEventListener("pointerdown", function (e) { dragging = true; lastX = e.clientX; lastY = e.clientY; if (sphere.setPointerCapture) sphere.setPointerCapture(e.pointerId); });
    sphere.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.01;
      pitch = Math.max(-1.3, Math.min(1.3, pitch + (e.clientY - lastY) * 0.01));
      lastX = e.clientX; lastY = e.clientY; drawSphere();
    });
    var release = function () { dragging = false; };
    sphere.addEventListener("pointerup", release);
    sphere.addEventListener("pointercancel", release);
    var retheme = function () { requestAnimationFrame(function () { readPalette(); drawSphere(); }); };
    new MutationObserver(retheme).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (window.matchMedia) { var mq = window.matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", retheme); }
    if ("ResizeObserver" in window) new ResizeObserver(resizeSphere).observe(sphere); else window.addEventListener("resize", resizeSphere);
    readPalette();
  }

  /* ---------- the test ---------- */

  var selected = ["H", "T"];

  function analyse(names) {
    var mats = names.map(function (nm) { return GATES[nm].m; });
    var inv = [1], delta = [], firstInv = null;
    var ident = [[C(1), C(0)], [C(0), C(1)]];
    for (var k = 1; k <= 6; k++) {
      var Ds = mats.map(function (U) { return spin(U, k); });
      inv[k] = fixedDim(Ds);
      if (inv[k] > 0 && firstInv === null) firstInv = k;
      // nu-hat(k) for nu uniform on S and the identity
      var n = 2 * k + 1, avg = [], all = Ds.concat([spin(ident, k)]);
      for (var i = 0; i < n; i++) { avg.push([]); for (var j = 0; j < n; j++) { var s = C(0); all.forEach(function (D) { s = cadd(s, D[i][j]); }); avg[i].push([s[0] / all.length, s[1] / all.length]); } }
      var nrm = specNorm(avg);
      delta[k] = Math.max(nrm, k > 1 ? delta[k - 1] : 0);
    }
    var dims = {};
    for (var t = 1; t <= 3; t++) { var d = 0; MULT[t].forEach(function (m, kk) { d += m * inv[kk]; }); dims[t] = d; }
    // orders of the gates and of pairwise products
    var ords = [];
    function order(U) {
      var th = rotAngle(U);
      for (var m = 1; m <= 1000; m++) if (Math.abs(Math.sin(m * th / 2)) < 1e-9) return m;
      return Infinity;
    }
    names.forEach(function (nm) { ords.push({ label: GATES[nm].label, order: order(GATES[nm].m) }); });
    for (i = 0; i < names.length; i++) for (j = 0; j < names.length; j++) if (i !== j) {
      ords.push({ label: GATES[names[i]].label + GATES[names[j]].label, order: order(mat2mul(GATES[names[i]].m, GATES[names[j]].m)) });
    }
    // the same invariants as polynomials in (x, y, z): a check, and the lowest one for the sphere
    var rots = mats.map(rot3), dimInv = [1], poly = null;
    for (k = 1; k <= 6; k++) {
      dimInv[k] = invariantPolys(rots, k).length;
      var nk = dimInv[k] - (k >= 2 ? dimInv[k - 2] : 0);
      if (nk !== inv[k] && window.console) console.warn("spin and polynomial counts differ at degree " + k + ": " + inv[k] + " vs " + nk);
    }
    if (firstInv !== null) poly = lowestInvariant(rots, firstInv);
    var axes = [];
    names.forEach(function (nm) { var n = axisOf(GATES[nm].m); if (n) axes.push({ n: n, label: GATES[nm].label.replace(/<[^>]+>/g, "") }); });
    var infinite = ords.some(function (o) { return o.order === Infinity; });
    var gateOrders = names.map(function (nm) { return order(GATES[nm].m); });
    return { inv: inv, delta: delta, dims: dims, firstInv: firstInv, orders: ords, poly: poly, axes: axes, infinite: infinite, gateOrders: gateOrders };
  }

  function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
  function closureOf(r) { // the closure of the generated group, read off the lowest invariant degree and the orders
    var k = r.firstInv;
    if (k === null) return { slot: "none", name: "PU(2) itself", poly: null };
    if (k === 1) {
      if (r.infinite) return { slot: "1", name: "the circle of all rotations about one axis", poly: "the coordinate along the axis, a polynomial of degree 1" };
      var n = r.gateOrders.reduce(function (a, b) { return a * b / gcd(a, b); }, 1);
      return { slot: "1", name: "the cyclic group of order " + n + " of rotations about one axis", poly: "the coordinate along the axis, a polynomial of degree 1" };
    }
    if (k === 2) return { slot: "2", name: r.infinite ? "the group O(2) of all rotations preserving a line, the axis and its reversal" : "a dihedral group, which preserves a line but reverses it", poly: "the square of the coordinate along the line, a polynomial of degree 2" };
    if (k === 3) return { slot: "3", name: "the tetrahedral group", poly: "<i>xyz</i> in suitable coordinates, of degree 3" };
    if (k === 4) return { slot: "4", name: "the octahedral group, the rotations of a cube", poly: "<i>x</i><sup>4</sup> + <i>y</i><sup>4</sup> + <i>z</i><sup>4</sup> in suitable coordinates, of degree 4" };
    if (k === 6) return { slot: "6", name: "the icosahedral group", poly: "a polynomial of degree 6, the lowest degree at which the icosahedron has an invariant" };
    return { slot: "none", name: "a closed subgroup", poly: "a polynomial of degree " + k };
  }

  function fmtOrder(o) { return o === Infinity ? "∞" : "" + o; }

  function update() {
    var r = analyse(selected);
    setOut.innerHTML = "{" + selected.map(function (nm) { return "<i>" + GATES[nm].label + "</i>"; }).join(", ") + "}";
    for (var t = 1; t <= 3; t++) {
      var ok = r.dims[t] === HAAR[t];
      cells[t].textContent = r.dims[t].toLocaleString("en-US");
      cells[t].parentNode.classList.toggle("is-off", !ok);
    }
    var bars = barsBox.querySelectorAll(".os-td-bar");
    for (var k = 1; k <= 6; k++) {
      var b = bars[k - 1], v = r.delta[k];
      b.querySelector(".os-td-fill").style.height = (Math.max(0.02, v) * 100).toFixed(1) + "%";
      b.classList.toggle("is-one", v > 1 - 1e-7);
      b.setAttribute("aria-label", "t = " + k + ": δ = " + v.toFixed(3));
      b.querySelector(".os-td-lab").innerHTML = k + "<span class=\"os-ck-val\">" + (v > 1 - 1e-7 ? "1" : v.toFixed(3)) + "</span>";
    }
    var seen = new Set();
    orders.innerHTML = r.orders.filter(function (o) { if (seen.has(o.label)) return false; seen.add(o.label); return true; })
      .map(function (o) { return "<i>" + o.label + "</i>: " + fmtOrder(o.order); }).join(" · ");

    // invariant harmonic polynomials by degree
    if (fpBox) {
      var fcells = fpBox.querySelectorAll("[data-ck-deg]");
      for (k = 1; k <= 6; k++) { var fc = fcells[k - 1]; fc.textContent = r.inv[k]; fc.classList.toggle("is-on", r.inv[k] > 0); }
    }
    var cl = closureOf(r);
    if (ladder) {
      Array.prototype.forEach.call(ladder.querySelectorAll("[data-deg]"), function (li) { li.classList.toggle("is-here", li.dataset.deg === cl.slot); });
    }
    if (closureOut) closureOut.innerHTML = cl.name;
    current.poly = r.poly; current.degree = r.firstInv; current.axes = r.axes; current.scale = r.poly ? polyScale(r.poly, r.firstInv) : 1;
    if (sphereNote) {
      sphereNote.innerHTML = r.firstInv === null
        ? "No polynomial of degree at most 6 on the sphere is invariant under all the gates: the sphere, as seen by the gates, has no features."
        : "The lowest-degree polynomial on the sphere invariant under all the gates, of degree " + r.firstInv + ", positive in blue and negative in orange. The dots are the axes of the gates.";
    }
    drawSphere();

    var txt, d1 = r.dims[1], d3 = r.dims[3], infinite = r.infinite;
    if (d1 > 2) {
      txt = "<b>Not universal.</b> Already at <i>t</i> = 1 the commutant is too large: dim C(S<sup>1,1</sup>) = " + d1 + " > 2, so the action of the gates on su(2) ≅ ℝ<sup>3</sup> by rotations leaves a line invariant, and the closure of the group they generate is " + cl.name + ", a proper closed subgroup. The invariant polynomial of lowest degree is " + cl.poly + ", so δ(ν<sub>S</sub>, <i>t</i>) = 1 from <i>t</i> = " + r.firstInv + " on." + (infinite ? " The group is infinite, but irreducibility fails." : "");
    } else if (d3 === HAAR[3]) {
      txt = "<b>Universal.</b> dim C(S<sup>3,3</sup>) = 132, the value for the whole group, so by Theorem 2 the gates generate a dense subgroup of PU(2). Consistently, the adjoint action is irreducible, dim C(S<sup>1,1</sup>) = 2, and the group is infinite: " + (infinite ? "a gate or a product of two gates has infinite order (∞ above), i.e. it rotates the Bloch sphere by an angle that is not a rational multiple of π." : "although every gate and every product of two gates has finite order, some longer product must have infinite order.") + " No polynomial of degree at most 6 on the sphere is invariant, and every δ(ν<sub>S</sub>, <i>t</i>) is below 1.";
    } else {
      txt = "<b>Not universal.</b> The adjoint action is irreducible, dim C(S<sup>1,1</sup>) = 2, but dim C(S<sup>3,3</sup>) = " + d3.toLocaleString("en-US") + " > 132, so by Theorem 2 the gates generate a finite group: here " + cl.name + ". Its invariant polynomial of lowest degree is " + cl.poly + ", so δ(ν<sub>S</sub>, <i>t</i>) = 1 from <i>t</i> = " + r.firstInv + " on" + (r.firstInv > 1 ? ", although the set is a (" + r.delta[r.firstInv - 1].toFixed(3) + ")-approximate " + (r.firstInv - 1) + "-design" : "") + "; every product of two gates has finite order.";
    }
    verdict.innerHTML = txt;
  }

  function syncButtons() {
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", selected.indexOf(b.dataset.ckGate) >= 0 ? "true" : "false"); });
  }
  buttons.forEach(function (b) {
    b.addEventListener("click", function () {
      var nm = this.dataset.ckGate, i = selected.indexOf(nm);
      if (i >= 0) { if (selected.length === 1) return; selected.splice(i, 1); } else selected.push(nm);
      syncButtons();
      update();
    });
  });

  syncButtons();
  update();
  resizeSphere();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawSphere);
})();
