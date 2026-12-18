/* Small shared helpers. Everything lives under the global `Game` namespace so the
   game works when index.html is simply double-clicked (no module loader needed). */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = (G.util = {
    // Replaceable so tests can use a seeded generator.
    random: () => Math.random(),
    rand: (a, b) => Math.floor(U.random() * (b - a + 1)) + a,
    chance: x => U.random() < x,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    pick: arr => arr[U.rand(0, arr.length - 1)],
    shuffle: arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = U.rand(0, i), t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    // Platform-independent maths. Math.pow/log10 may differ in the last bit between Node/V8 builds and
    // operating systems, which makes seeded simulations diverge. These use only + - * / and sqrt, which are
    // exact IEEE operations everywhere, so a seed gives the same result on every machine.
    pow(x, y) {
      if (!(x > 0)) return Math.pow(x, y);
      const neg = y < 0; if (neg) y = -y;
      const whole = Math.floor(y); let frac = y - whole, r = 1, b = x;
      for (let n = whole; n > 0; n = Math.floor(n / 2)) { if (n % 2) r *= b; b *= b; }
      let root = x;
      for (let i = 0; i < 40 && frac > 0; i++) { root = Math.sqrt(root); frac *= 2; if (frac >= 1) { r *= root; frac -= 1; } }
      return neg ? 1 / r : r;
    },
    log10(x) {
      if (!(x > 0) || !isFinite(x)) return Math.log10(x);
      let e = 0, f = 0.5, r = 0;
      while (x >= 2) { x /= 2; e++; }
      while (x < 1) { x *= 2; e--; }
      for (let i = 0; i < 52; i++) { x *= x; if (x >= 2) { x /= 2; r += f; } f /= 2; }
      return (e + r) * 0.30102999566398119521;
    },
    hasOwn: (o, k) => Object.prototype.hasOwnProperty.call(o, k)
  });
})();
