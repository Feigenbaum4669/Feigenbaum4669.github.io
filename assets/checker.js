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
*/
(function () {
  "use strict";

  var palette = document.getElementById("ck-palette");
  if (!palette) return;
  var buttons = Array.prototype.slice.call(palette.querySelectorAll("[data-ck-gate]"));
  var cells = { 1: document.getElementById("ck-d1"), 2: document.getElementById("ck-d2"), 3: document.getElementById("ck-d3") };
  var barsBox = document.getElementById("ck-bars"), orders = document.getElementById("ck-orders");
  var verdict = document.getElementById("ck-verdict"), setOut = document.getElementById("ck-set");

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
    Rz5: { m: [[expi(-Math.PI / 5), C(0)], [C(0), expi(Math.PI / 5)]], label: "R<sub>z</sub>(2π/5)", desc: "a rotation by 2π/5 about z" }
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
    return { inv: inv, delta: delta, dims: dims, firstInv: firstInv, orders: ords };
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

    var txt, d1 = r.dims[1], d3 = r.dims[3];
    var infinite = r.orders.some(function (o) { return o.order === Infinity; });
    if (d1 > 2) {
      txt = "<b>Not universal.</b> Already at <i>t</i> = 1 the commutant is too large: dim C(S<sup>1,1</sup>) = " + d1 + " > 2, so the action of the gates on su(2) ≅ ℝ<sup>3</sup> by rotations leaves a line or a plane invariant, and the group they generate lies in the stabiliser of an axis, a proper closed subgroup. Consistently, δ(ν<sub>S</sub>, <i>t</i>) = 1 from <i>t</i> = " + r.firstInv + " on: there is an invariant polynomial of degree " + r.firstInv + "." + (infinite ? " The group is infinite, but irreducibility fails." : " The group is finite.");
    } else if (d3 === HAAR[3]) {
      txt = "<b>Universal.</b> dim C(S<sup>3,3</sup>) = 132, the value for the whole group, so by Theorem 2 the gates generate a dense subgroup of PU(2). Consistently, the adjoint action is irreducible, dim C(S<sup>1,1</sup>) = 2, and the group is infinite: " + (infinite ? "a gate or a product of two gates has infinite order (∞ above), i.e. it rotates the Bloch sphere by an angle that is not a rational multiple of π." : "although every gate and every product of two gates has finite order, some longer product must have infinite order.") + " Every δ(ν<sub>S</sub>, <i>t</i>) is below 1.";
    } else {
      txt = "<b>Not universal.</b> The adjoint action is irreducible, dim C(S<sup>1,1</sup>) = 2, but dim C(S<sup>3,3</sup>) = " + d3.toLocaleString("en-US") + " > 132, so by Theorem 2 the gates generate a finite group: a finite subgroup of SO(3), i.e. a cyclic, dihedral, tetrahedral, octahedral or icosahedral group, none of which is a 6-design. Here the first invariant polynomial has degree " + r.firstInv + ", so δ(ν<sub>S</sub>, <i>t</i>) = 1 from <i>t</i> = " + r.firstInv + " on" + (r.firstInv > 1 ? ", although the set is a (" + r.delta[r.firstInv - 1].toFixed(3) + ")-approximate " + (r.firstInv - 1) + "-design" : "") + "; every product of two gates has finite order.";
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
})();
