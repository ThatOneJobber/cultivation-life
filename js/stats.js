/* Delusional Wall Street continuous stat system + Cultivation Manuals + Looks.
   No DOM access.

   Replaces the 1-100 cap with a continuous numeric scale:
   - Standard stats: 0-949 for mortals / non-cosmic cultivators; 950-1000 unlocked
     at cosmic realms (Tribulation Transcendence+, or Body Restoration).
   - Hearts (HP): Banded continuous HP (0-1,000 -> 50,001+), scaling by realm & Body (B).
   - Constitution: T:B:M where B (Body) and M (Mind) cap at 1000 each and T = B + M (max 2000;
     Body Restoration at T >= 2000 displays as Omega).
   - Cultivation Manual slots replace classes: First, Second, Third Manual, plus
     Extra Manuals (0 unless bypassing the 3-manual cap, e.g. Power of Gluttony).
*/
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const U = G.util;

  const round1 = v => Math.round((Number(v) || 0) * 10) / 10;
  function fmt(v) {
    if (v === Infinity || v === "Ω") return "Ω";
    const n = round1(v);
    if (Math.abs(n) >= 1000 && Number.isInteger(n)) return n.toLocaleString("en-US");
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  // Realm base HP across the canonical HP Bands (Band 0..Band 4).
  const REALM_HP = [100, 220, 480, 1100, 2400, 4600, 7800, 12500, 19000, 30000, 46000, 70000];
  const realmBaseHp = r => REALM_HP[U.clamp(Math.floor(r || 0), 0, REALM_HP.length - 1)];

  const HP_BANDS = [
    { max: 1000, band: 0, name: "Baseline / Fragile" },
    { max: 5000, band: 1, name: "Elite / Superhuman" },
    { max: 15000, band: 2, name: "Worldbreaker" },
    { max: 50000, band: 3, name: "Cosmic" },
    { max: Infinity, band: 4, name: "Apocalyptic" }
  ];
  function hpBand(hp) {
    const v = Math.max(0, Number(hp) || 0);
    return HP_BANDS.find(b => v <= b.max) || HP_BANDS[HP_BANDS.length - 1];
  }

  const TIERS = [
    { min: 0, max: 99.99, tier: 0, tag: "T0", name: "Baseline" },
    { min: 100, max: 249.99, tier: 1, tag: "T1", name: "Exceptional" },
    { min: 250, max: 449.99, tier: 2, tag: "T2", name: "Elite / Superhuman" },
    { min: 450, max: 649.99, tier: 3, tag: "T3", name: "Apex Mortal / S-Class" },
    { min: 650, max: 799.99, tier: 4, tag: "T4", name: "Continental Threat" },
    { min: 800, max: 949.99, tier: 5, tag: "T5", name: "Worldbreaker" },
    { min: 950, max: 1000, tier: 6, tag: "T6", name: "Cosmic" },
    { min: 1000.01, max: Infinity, tier: "Ω", tag: "TΩ", name: "Beyond Scale" }
  ];
  function tier(v) {
    const n = Math.max(0, Number(v) || 0);
    return TIERS.find(t => n <= t.max) || TIERS[TIERS.length - 1];
  }
  const tierFillPct = v => {
    const n = Math.max(0, Number(v) || 0), t = tier(n);
    if (t.tier === "Ω" || n >= 1000) return 100;
    const span = (t.tier === 6 ? 1000 : Math.ceil(t.max)) - t.min;
    return span > 0 ? U.clamp(((n - t.min) / span) * 100, 4, 100) : 100;
  };

  const RUTHLESS_SCALE = [
    { max: 99.99, name: "Compassionate / restrained" },
    { max: 299.99, name: "Pragmatic but conflicted" },
    { max: 499.99, name: "Coldly utilitarian" },
    { max: 699.99, name: "Detached / amoral" },
    { max: 899.99, name: "Monstrous" },
    { max: Infinity, name: "Cosmic indifference" }
  ];
  const ruthlessDesc = v => (RUTHLESS_SCALE.find(x => (Number(v) || 0) <= x.max) || RUTHLESS_SCALE[0]).name;

  // Stat-Cap Policy: 0-949 for mortals / non-cosmic cultivators; 950-1000 unlocked at cosmic realms (9+) or Body Restoration.
  const isCosmic = p => !!(p && (p.realm >= 9 || p.bodyRestored));
  const cap = p => (isCosmic(p) ? 1000 : 949);

  // Continuous stored stats (plus legacy health, intelligence, luck, karma).
  const STORED_KEYS = [
    "health", "intelligence", "luck", "karma",
    "looks", "social", "charisma", "ruthlessness", "detachment",
    "influence", "proficiency", "river", "steel", "body", "mind"
  ];
  // Keys subject to the 0..949 / 0..1000 standard stat cap.
  const STD_CAP_KEYS = ["intelligence", "luck", "looks", "social", "charisma", "ruthlessness", "detachment", "influence", "proficiency", "river", "steel"];

  const itemMod = (p, k) => (G.items && G.items.mod ? G.items.mod(p, k) : 0);

  function maxHearts(p) {
    if (!p) return 100;
    const b = p.stats && typeof p.stats.body === "number" ? p.stats.body + itemMod(p, "body") : 40;
    const vit = Math.max(-0.5, itemMod(p, "vitality"));
    const pow = Math.max(0, itemMod(p, "power"));
    const base = realmBaseHp(p.realm) + b * 1.5 + pow * 2;
    return Math.max(20, Math.round(base * (1 + vit * 0.4) * (p.bodyRestored ? 1.25 : 1)));
  }

  const hpScale = p => maxHearts(p) / 100;
  const hpPct = p => (p && p.stats ? U.clamp(round1((p.stats.health / Math.max(1, maxHearts(p))) * 100), 0, 100) : 100);

  function clampStat(p, key, v) {
    v = round1(v);
    if (key === "health" || key === "hearts") return U.clamp(v, 0, maxHearts(p));
    if (key === "karma") return U.clamp(v, -1000, 1000);
    if (key === "body" || key === "mind") return U.clamp(v, 0, 1000);
    return U.clamp(v, 0, cap(p));
  }

  // Power rating of a single cultivation manual entry (0-949 mortal, up to 1000 cosmic).
  function manualPower(p, e) {
    if (!e || !G.paths) return 0;
    if (G.paths.isSuppressed && G.paths.isSuppressed(p, e)) return 0;
    const d = G.paths.def(e.id);
    if (!d) return 0;
    const kindBonus = d.kind === "hybrid" ? 95 : d.kind === "evolved" ? 65 : d.kind === "base" ? 30 : 0;
    let raw = d.grade * 78 + (e.tier || 1) * 34 + Math.min(120, (e.years || 0) * 2.2) + ((e.picks && e.picks.length) || 0) * 9 + (p.realm || 0) * 18 + kindBonus;
    if (d.element && G.data.roots && G.data.roots[p.root]) {
      raw *= G.data.roots[p.root].name === d.element ? 1.08 : 0.92;
    }
    return clampStat(p, "proficiency", raw);
  }

  function manualSlots(p) {
    const held = G.paths && G.paths.held ? G.paths.held(p) : (p.paths || []);
    const core = held.filter(e => !e.devoured);
    const dev = held.filter(e => e.devoured);
    const slots = [0, 1, 2].map(i => (core[i] ? manualPower(p, core[i]) : 0));
    let extra = 0;
    if (dev.length && !(G.paths && G.paths.isPowerSuppressed && G.paths.isPowerSuppressed(p))) {
      const avg = dev.reduce((s, e) => s + manualPower(p, e), 0) / dev.length;
      extra = clampStat(p, "proficiency", avg + (dev.length - 1) * 35);
    }
    return {
      first: slots[0], second: slots[1], third: slots[2], extra,
      names: [0, 1, 2].map(i => (core[i] && G.paths.def(core[i].id) ? G.paths.def(core[i].id).name : null)),
      extraCount: dev.length
    };
  }

  // Wealth (0-949/1000): derived from liquid gold, gear/pill reserves, sect estate holdings, and rank stipend.
  function wealth(p) {
    if (!p) return 0;
    let invVal = 0;
    if (G.items && p.inv) {
      Object.keys(p.inv).forEach(id => {
        const d = G.items.def(id);
        if (d && d.price) invVal += d.price * p.inv[id] * 0.55;
      });
    }
    const es = p.estate || {};
    const raw = (p.gold || 0) + invVal + (es.land || 0) * 600 + (es.disciples || 0) * 350 + (p.sect ? (p.sectRank || 0) * 180 : 0);
    if (raw <= 0) return 0;
    return clampStat(p, "influence", 115 * Game.util.log10(1 + raw / 8));
  }

  function constitution(p) {
    const b = get(p, "body"), m = get(p, "mind"), total = round1(b + m);
    return { B: b, M: m, T: total, omega: !!(p.bodyRestored && total >= 2000) };
  }

  // Canonical Read: applies equipment/path/status/talent modifiers, Imperial Hegemony (+20%), and Body Restoration bonuses.
  function get(p, key) {
    if (!p || !p.stats) return 0;
    if (key === "hearts") return round1(p.stats.health);
    if (key === "maxHearts") return maxHearts(p);
    if (key === "health") return hpPct(p);
    if (key === "wealth") return wealth(p);
    if (key === "constitution") return round1(get(p, "body") + get(p, "mind"));
    if (key === "manual1" || key === "manual2" || key === "manual3" || key === "extraManuals") {
      const ms = manualSlots(p);
      return key === "manual1" ? ms.first : key === "manual2" ? ms.second : key === "manual3" ? ms.third : ms.extra;
    }
    if (key === "powerRating") return powerRating(p).score;

    let v = (p.stats[key] || 0) + itemMod(p, key);
    if (key === "proficiency") {
      const held = p.paths || [];
      const picks = held.reduce((s, e) => s + ((e.picks && e.picks.length) || 0), 0);
      const stratLv = p.strats ? Object.values(p.strats).reduce((s, x) => s + (x.level || 0), 0) : 0;
      v += picks * 5 + (p.wins || 0) * 2.5 + stratLv * 4 + (p.realm || 0) * 14 + Math.max(0, itemMod(p, "power")) * 0.4;
      if (G.paths && G.paths.has && G.paths.has(p, "power_of_gluttony") && p.gluttony && !G.paths.isPowerSuppressed(p)) {
        v += (p.gluttony.power || 0) * 0.6;
      }
    } else if (key === "looks" && p.bodyRestored) {
      v += 45;
    } else if (key === "charisma") {
      v += Math.max(0, (p.stats.looks || 0) - 50) * 0.12 + (p.realm || 0) * 6;
    } else if (key === "influence") {
      v += (p.sect ? (p.sectRank || 0) * 35 : 0) + ((p.estate && p.estate.land) || 0) * 25 + ((p.estate && p.estate.disciples) || 0) * 18 + (p.realm || 0) * 16;
    }

    if (STD_CAP_KEYS.includes(key) && G.paths && G.paths.has && G.paths.has(p, "imperial_hegemony") && !G.paths.isPowerSuppressed(p) && !(p.battle && p.battle.me && p.battle.me.fx && p.battle.me.fx.prohibit)) {
      v *= 1.2;
    }
    return clampStat(p, key, v);
  }

  // Rule H: Power Rating averages active manuals and Proficiency, mapped to a Normalized Power Tier.
  function powerRating(p) {
    const ms = manualSlots(p), prof = get(p, "proficiency");
    const vals = [ms.first, ms.second, ms.third].filter(x => x > 0);
    if (ms.extra > 0) vals.push(ms.extra);
    vals.push(prof);
    const score = round1(vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length));
    return { score, tier: tier(score) };
  }

  // Populates/migrates missing DWS continuous stats coherently on new lives and old saves.
  function ensure(p) {
    if (!p || !p.stats) return;
    const s = p.stats, r = p.realm || 0, scale = r * 28;
    const fill = (k, defVal) => { if (typeof s[k] !== "number" || !Number.isFinite(s[k])) s[k] = round1(defVal); };
    fill("intelligence", 45 + scale * 0.6);
    fill("luck", 45 + scale * 0.5);
    fill("karma", 50);
    fill("looks", 42 + scale * 0.65 + (p.bodyRestored ? 150 : 0));
    fill("social", 40 + (p.people ? Math.min(60, p.people.length * 4) : 0) + scale * 0.4);
    fill("charisma", 38 + scale * 0.65);
    fill("ruthlessness", s.karma <= 35 ? 240 + r * 35 : s.karma >= 65 ? 25 + r * 10 : 60 + r * 20);
    fill("detachment", 20 + r * 18);
    fill("influence", (p.sect ? 25 + (p.sectRank || 0) * 35 : 10) + scale * 0.7);
    fill("proficiency", 15 + (p.paths ? p.paths.length * 25 : 0) + (p.wins || 0) * 4 + scale * 0.5);
    fill("river", 35 + scale * 0.55);
    fill("steel", 35 + (p.wins || 0) * 3 + scale * 0.6);
    fill("body", 40 + r * 42 + (p.bodyRestored ? 140 : 0));
    fill("mind", 40 + r * 42 + (p.bodyRestored ? 140 : 0));
    if (typeof s.health !== "number" || !Number.isFinite(s.health)) s.health = maxHearts(p);
    // Old saves capped health at <= 100 even in higher realms; rescale cleanly to Banded Hearts on first load.
    if (!s._dwsScaled) {
      if (s.health <= 100) s.health = Math.max(1, round1((s.health / 100) * maxHearts(p)));
      s._dwsScaled = true;
    }
    STORED_KEYS.forEach(k => { s[k] = clampStat(p, k, s[k]); });
  }

  G.stats = {
    STORED_KEYS, STD_CAP_KEYS, REALM_HP, HP_BANDS, TIERS, RUTHLESS_SCALE,
    round1, fmt, realmBaseHp, hpBand, tier, tierFillPct, ruthlessDesc,
    isCosmic, cap, maxHearts, hpScale, hpPct, clampStat,
    manualPower, manualSlots, wealth, constitution, powerRating, get, ensure
  };
})();
