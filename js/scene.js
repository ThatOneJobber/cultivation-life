/* Animated parchment battle-replay player (UI-only; never loaded in Node vm or build.js).
   Reads compact replay frames recorded by js/battle.js and draws pixel art via Game.sprites. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const SP = () => G.sprites;

  const SPEEDS = [1, 2, 4];
  const MAX_VFX = 8;
  const HITSTOP_MS = { hit: 34, crit: 56, finisher: 72 };
  const WINDUP_MS = { crit: 88, finisher: 118 };
  const SHAKE_MS = { crit: 92, finisher: 118 };
  const KIND_LABEL = { beast: "Beast", spirit: "Spirit", human: "Cultivator", construct: "Construct", person: "Duelist" };
  const RIDER_GLOW = {
    burn: "#ff7a29", flame: "#ff7a29",
    poison: "#47d466",
    bleed: "#e83b48", lifesteal: "#e83b48",
    stun: "#ffd43b",
    soul: "#b46ef5", illusion: "#b46ef5", hex: "#b46ef5",
    prohibit: "#d94545", silence: "#d94545",
    spirit: "#6de1ff", summon: "#6de1ff", summon_hero: "#f6d776"
  };
  const FX_NAME = {
    buff: "Attack Up", guard: "Guard", dodge: "Evasion", shield: "Qi Shield",
    bleed: "Bleeding", burn: "Burning", poison: "Poisoned", lifesteal: "Lifesteal",
    pierce: "Armor Pierce", keen: "Keen Edge", sunder: "Sundered", stun: "Stunned",
    drain: "Energy Drain", execute: "Execute", flurry: "Flurry", recoil: "Reckless",
    opener: "Ambush", desperate: "Last Stand", mark: "Marked", silence: "Silenced",
    hex: "Weakened", reflect: "Reflect", riposte: "Riposte", cleanse: "Cleansed",
    absorb: "Qi Absorb", stoneskin: "Stoneskin", regen: "Regeneration", lifebloom: "Lifebloom",
    rally: "Qi Rally", haste: "Haste", charge: "Charged", fortune: "Fortune",
    free: "Free Cast", revive: "Rebirth", summon: "Summoned Ally", summon_hero: "Past Hero",
    prohibit: "Manual Sealed", illusion: "Virtual Layer", armory: "Imperial Armory"
  };

  const FX_FLOAT = {
    burn: "BURNING", poison: "POISONED", bleed: "BLEEDING", stun: "STUNNED",
    prohibit: "SEALED", silence: "SILENCED", sunder: "SUNDERED", hex: "WEAKENED",
    mark: "MARKED", illusion: "ILLUSION!", cleanse: "CLEANSED", buff: "SHARPENED",
    haste: "HASTENED", fortune: "FORTUNE", charge: "CHARGED", regen: "REGEN",
    absorb: "ABSORB", reflect: "REFLECT", riposte: "RIPOSTE", stoneskin: "STONESKIN"
  };

  let timer = null;
  let speedIdx = 0;
  let curReplay = null;
  let frameIdx = -1;
  let lastM = null;
  let lastF = null;
  let lastMSh = 0;
  let lastFSh = 0;
  let lastFoeLow = false;
  let lastSummonCnt = 0;
  let els = null;
  let floatLaneIdx = { left: 0, right: 0 };
  let floatQueueTimers = [];
  let vfxTimers = [];
  let beatTimers = [];
  let critShakesThisReplay = 0;
  let finisherShookThisReplay = false;

  const fmt = n => {
    const r = Math.round((Number(n) || 0) * 10) / 10;
    return Number.isInteger(r) ? r.toFixed(1) : r.toFixed(1);
  };
  const rootEl = () => document.getElementById("battleScene");

  function dangerFor(rp) {
    const mePow = Math.max(1, rp.me.atk || 1) * Math.max(1, rp.me.hp || rp.me.max || 1);
    const foePow = Math.max(1, rp.foe.atk || 1) * Math.max(1, rp.foe.max || rp.foe.hp || 1);
    const ratio = mePow / foePow;
    if (ratio >= 2.5) return { cls: "trivial", tag: "Trivial" };
    if (ratio >= 1.35) return { cls: "easy", tag: "Easy" };
    if (ratio >= 0.75) return { cls: "matched", tag: "Matched" };
    if (ratio >= 0.42) return { cls: "hard", tag: "Dangerous" };
    return { cls: "deadly", tag: "Deadly" };
  }

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = null; }
    floatQueueTimers.forEach(t => clearTimeout(t));
    floatQueueTimers = [];
    vfxTimers.forEach(t => clearTimeout(t));
    vfxTimers = [];
    beatTimers.forEach(t => clearTimeout(t));
    beatTimers = [];
    floatLaneIdx = { left: 0, right: 0 };
    if (els && els.stage) els.stage.classList.remove("bs-beat-crit", "bs-beat-revive", "bs-slowmo", "bs-hitstop", "bs-shake-crit", "bs-shake-finisher");
    if (els) [els.pWrap, els.fWrap].forEach(el => {
      if (!el) return;
      el.classList.remove("bs-anticipate");
      el.style.removeProperty("--bs-anticipation-ms");
      el.style.removeProperty("--bs-motion-ms");
      el.style.removeProperty("--bs-pose-ms");
    });
  }

  function close() {
    clearTimer();
    if (els && els.fxLayer) els.fxLayer.innerHTML = "";
    curReplay = null;
    const o = rootEl();
    if (o) o.classList.add("hidden");
  }

  function buildPanel(rp) {
    const o = rootEl();
    if (!o) return;
    o.innerHTML = "";

    const card = document.createElement("div");
    card.className = "bs-card";

    // 1. Header: Player + atk | Realm+Kind danger label | Enemy + atk
    const head = document.createElement("div");
    head.className = "bs-head";

    const pSide = document.createElement("div");
    pSide.className = "bs-hside left";
    pSide.innerHTML = '<div class="bs-hname"></div><div class="bs-hatk"></div>';
    pSide.querySelector(".bs-hname").textContent = rp.me.name;

    const mid = document.createElement("div");
    const dg = dangerFor(rp);
    mid.className = "bs-hmid " + dg.cls;
    const kLbl = rp.foe.boss ? "Boss" : (KIND_LABEL[rp.foe.kind] || "Foe");
    mid.innerHTML = '<span class="bs-orn">❖</span><div class="bs-hmid-txt"><div>Realm ' + rp.foe.realm + " · " + kLbl + '</div><div class="bs-hsub">' + dg.tag + '</div></div><span class="bs-orn">❖</span>';

    const fSide = document.createElement("div");
    fSide.className = "bs-hside right";
    fSide.innerHTML = '<div class="bs-hname"></div><div class="bs-hatk"></div>';
    fSide.querySelector(".bs-hname").textContent = rp.foe.name;

    head.appendChild(pSide);
    head.appendChild(mid);
    head.appendChild(fSide);
    card.appendChild(head);

    // 2. Dual HP Bars
    const bars = document.createElement("div");
    bars.className = "bs-hprow";
    bars.innerHTML =
      '<div class="bs-hpbox"><div class="bs-hpfill me" id="bsHpMe"></div><div class="bs-hptxt" id="bsTxtMe"></div></div>' +
      '<div class="bs-hpbox"><div class="bs-hpfill foe" id="bsHpFoe"></div><div class="bs-hptxt" id="bsTxtFoe"></div></div>';
    card.appendChild(bars);

    // 3. Framed Pixel Stage (top 28px reserved for skill banner)
    const stage = document.createElement("div");
    stage.className = "bs-stage";
    const bgInfo = SP().sceneLayers ? SP().sceneLayers(rp.ctx) : { key: "mountain", tod: "day", weather: "none", skyCv: SP().sceneFor(rp.ctx), midCv: null, fgCv: null };
    stage.dataset.bg = bgInfo.key;
    stage.dataset.tod = bgInfo.tod;
    bgInfo.skyCv.className = "bs-bg sky";
    stage.appendChild(bgInfo.skyCv);
    if (bgInfo.midCv) { bgInfo.midCv.className = "bs-bg mid"; stage.appendChild(bgInfo.midCv); }
    if (bgInfo.fgCv) { bgInfo.fgCv.className = "bs-bg fg"; stage.appendChild(bgInfo.fgCv); }

    const weatherEl = document.createElement("div");
    weatherEl.className = "bs-weather" + (bgInfo.weather && bgInfo.weather !== "none" ? " w-" + bgInfo.weather : "");
    if (bgInfo.weather && bgInfo.weather !== "none" && !reducedMotion()) {
      for (let wi = 0; wi < 8; wi++) {
        const pt = document.createElement("span");
        pt.style.left = ((wi * 13 + 5) % 96) + "%";
        pt.style.animationDelay = ((wi * 0.29) % 1.8).toFixed(2) + "s";
        weatherEl.appendChild(pt);
      }
    }
    stage.appendChild(weatherEl);

    const bannerRow = document.createElement("div");
    bannerRow.className = "bs-banner-row";
    const banner = document.createElement("div");
    banner.className = "bs-skill hidden";
    bannerRow.appendChild(banner);
    stage.appendChild(bannerRow);

    const introCard = document.createElement("div");
    introCard.className = "bs-intro hidden";
    const scDef = rp.foe.staticId && G.data && G.data.characters && G.data.characters.characters
      ? G.data.characters.characters.find(c => c.id === rp.foe.staticId) : null;
    const roleTag = scDef && scDef.title ? scDef.title : (rp.foe.boss ? "Realm " + rp.foe.realm + " · Boss" : "");
    if (rp.foe.boss || (scDef && scDef.title)) {
      introCard.innerHTML = '<div class="bs-intro-k">' + (rp.foe.boss ? "★ BOSS ENCOUNTER ★" : "★ CHALLENGER ★") +
        '</div><div class="bs-intro-n"></div><div class="bs-intro-t"></div>';
      introCard.querySelector(".bs-intro-n").textContent = rp.foe.name;
      introCard.querySelector(".bs-intro-t").textContent = roleTag;
    }
    stage.appendChild(introCard);

    const summonZone = document.createElement("div");
    summonZone.className = "bs-summons";
    stage.appendChild(summonZone);

    const pWrap = document.createElement("div");
    pWrap.className = "bs-actor left bs-player-idle";
    const pShadow = document.createElement("div"); pShadow.className = "bs-shadow";
    const pSpr = SP().spriteFor("player", rp.me.align, rp.me);
    pSpr.className = "bs-spr";
    const pSt = document.createElement("div"); pSt.className = "bs-stfx";
    pWrap.appendChild(pShadow);
    pWrap.appendChild(pSpr);
    pWrap.appendChild(pSt);
    stage.appendChild(pWrap);

    const fWrap = document.createElement("div");
    fWrap.className = "bs-actor right" + (rp.foe.boss ? " is-boss" : "");
    const fShadow = document.createElement("div"); fShadow.className = "bs-shadow";
    const fSpr = SP().spriteFor("enemy", rp.foe.kind, rp.foe);
    fSpr.className = "bs-spr";
    const fSt = document.createElement("div"); fSt.className = "bs-stfx";
    fWrap.appendChild(fShadow);
    fWrap.appendChild(fSpr);
    fWrap.appendChild(fSt);
    stage.appendChild(fWrap);

    const fxLayer = document.createElement("div");
    fxLayer.className = "bs-fxlayer";
    stage.appendChild(fxLayer);

    const endRibbon = document.createElement("div");
    endRibbon.className = "bs-end hidden";
    endRibbon.onclick = close;
    stage.appendChild(endRibbon);

    card.appendChild(stage);

    // 4. Icon Strips under stage (player left | enemy right)
    const strips = document.createElement("div");
    strips.className = "bs-strips";
    const stripL = document.createElement("div"); stripL.className = "bs-strip left";
    const stripR = document.createElement("div"); stripR.className = "bs-strip right";
    strips.appendChild(stripL);
    strips.appendChild(stripR);
    card.appendChild(strips);

    // 5. Footer Controls: Turn pill + Speed (x1/x2/x4) + Skip/Close
    const ctrl = document.createElement("div");
    ctrl.className = "bs-ctrl";
    const turnLbl = document.createElement("span");
    turnLbl.className = "bs-turn";
    turnLbl.textContent = "Round 1";

    const btnRow = document.createElement("div");
    btnRow.className = "bs-btns";

    const spdBtn = document.createElement("button");
    spdBtn.className = "bs-btn";
    spdBtn.id = "bsSpeedBtn";
    spdBtn.textContent = "▶ x" + SPEEDS[speedIdx];
    spdBtn.onclick = () => {
      speedIdx = (speedIdx + 1) % SPEEDS.length;
      spdBtn.textContent = "▶ x" + SPEEDS[speedIdx];
    };

    const skipBtn = document.createElement("button");
    skipBtn.className = "bs-btn";
    skipBtn.id = "bsSkipBtn";
    skipBtn.textContent = "Skip ⏭";
    skipBtn.onclick = () => {
      if (!curReplay) { close(); return; }
      if (els && els.introCard) els.introCard.classList.add("hidden");
      if (els && els.fWrap) els.fWrap.classList.remove("bs-enter");
      if (frameIdx < curReplay.ev.length - 1) {
        clearTimer();
        if (els && els.fxLayer) els.fxLayer.innerHTML = "";
        frameIdx = curReplay.ev.length - 1;
        applyFrame(curReplay.ev[frameIdx], true);
        skipBtn.textContent = "Close ✕";
      } else {
        close();
      }
    };

    const closeBtn = document.createElement("button");
    closeBtn.className = "bs-btn";
    closeBtn.id = "bsCloseBtn";
    closeBtn.textContent = "✕";
    closeBtn.title = "Close battle animation";
    closeBtn.onclick = close;

    btnRow.appendChild(spdBtn);
    btnRow.appendChild(skipBtn);
    btnRow.appendChild(closeBtn);
    ctrl.appendChild(turnLbl);
    ctrl.appendChild(btnRow);
    card.appendChild(ctrl);

    o.appendChild(card);
    o.classList.remove("hidden");

    els = {
      pAtk: pSide.querySelector(".bs-hatk"),
      fAtk: fSide.querySelector(".bs-hatk"),
      hpMe: document.getElementById("bsHpMe"),
      txtMe: document.getElementById("bsTxtMe"),
      hpFoe: document.getElementById("bsHpFoe"),
      txtFoe: document.getElementById("bsTxtFoe"),
      stage, banner, introCard, summonZone, pWrap, fWrap, pSpr, fSpr, pSt, fSt, fxLayer, endRibbon, stripL, stripR, turnLbl, skipBtn
    };
  }

  function renderAtk(node, base, delta) {
    const val = fmt(Math.max(0, (base || 0) + (delta || 0)));
    let html = "⚔ " + val;
    if (delta) {
      const cls = delta > 0 ? "pos" : "neg";
      html += ' <span class="' + cls + '">(' + (delta > 0 ? "+" : "") + fmt(delta) + ")</span>";
    }
    node.innerHTML = html;
  }

  function renderHp(fillEl, txtEl, hp, max, delta) {
    const pct = Math.max(0, Math.min(100, (hp / Math.max(1, max)) * 100));
    fillEl.style.width = pct + "%";
    let html = fmt(hp) + "/" + fmt(max);
    if (delta) {
      const cls = delta > 0 ? "pos" : "neg";
      html += ' <span class="' + cls + '">(' + (delta > 0 ? "+" : "") + fmt(delta) + ")</span>";
    }
    txtEl.innerHTML = html;
  }

  function renderStrip(container, fxList) {
    container.innerHTML = "";
    (fxList || []).forEach(([id, num, debuff]) => {
      const sq = document.createElement("div");
      sq.className = "bs-ico" + (debuff ? " debuff" : "");
      sq.title = (FX_NAME[id] || id) + " (" + (debuff ? "-" : "") + num + ")";
      const img = document.createElement("img");
      img.src = SP().iconFor(id);
      img.alt = id;
      sq.appendChild(img);
      if (num > 0) {
        const b = document.createElement("span");
        b.className = "bs-cnt";
        b.textContent = (debuff ? "-" : "") + num;
        sq.appendChild(b);
      }
      container.appendChild(sq);
    });
  }

  function renderSummons(summons, beasts, pulseNew) {
    els.summonZone.innerHTML = "";
    const list = (summons && summons.length) ? summons : (beasts || []).map(n => [n, 0]);
    const capped = list.slice(0, 3);
    capped.forEach(([nm, isHero], idx) => {
      const w = document.createElement("div");
      w.className = "bs-summon" + (pulseNew && idx === capped.length - 1 ? " bs-summon-in" : "");
      w.title = nm;
      const cv = SP().spriteFor("summon", isHero);
      w.appendChild(cv);
      els.summonZone.appendChild(w);
    });
    return capped.length;
  }

  function renderActorStatuses(stEl, sprEl, fxList, opts) {
    if (!stEl) return;
    const ids = new Set((fxList || []).map(x => x[0]));
    const active = [];
    // Strict priority order, capped to at most 3 overlays so sprites stay clearly readable
    if (ids.has("prohibit") || ids.has("silence")) active.push("prohibit");
    if (ids.has("shield") || ids.has("reflect")) active.push("shield");
    if (ids.has("stoneskin") || (opts && opts.frost && (ids.has("guard") || ids.has("absorb")))) active.push("ice");
    if (ids.has("burn")) active.push("burn");
    if (ids.has("poison")) active.push("poison");
    if (ids.has("stun")) active.push("stun");
    if (ids.has("bleed")) active.push("bleed");
    if (ids.has("illusion") || ids.has("dodge")) active.push("illusion");
    if (ids.has("summon") || ids.has("summon_hero") || ids.has("buff") || ids.has("haste")) active.push("aura");
    const capped = active.slice(0, 3);
    const sig = capped.join(",");
    if (stEl.dataset.sig === sig) return;
    stEl.dataset.sig = sig;
    stEl.innerHTML = "";
    capped.forEach(k => {
      if (k === "illusion" && sprEl && typeof sprEl.toDataURL === "function") {
        const img = document.createElement("img");
        img.className = "bs-st-clone";
        if (!sprEl.dataset.snap) sprEl.dataset.snap = sprEl.toDataURL();
        img.src = sprEl.dataset.snap;
        img.alt = "";
        stEl.appendChild(img);
        return;
      }
      const n = document.createElement("div");
      n.className = "bs-st bs-st-" + k;
      if (k === "burn") n.innerHTML = "<span></span><span></span><span></span>";
      else if (k === "poison") n.innerHTML = "<span></span><span></span><span></span>";
      else if (k === "bleed") n.innerHTML = "<span></span><span></span><span></span>";
      else if (k === "stun") n.innerHTML = "<span>✦</span><span>★</span><span>✦</span>";
      else if (k === "prohibit") n.innerHTML = "<i>封</i>";
      stEl.appendChild(n);
    });
  }

  function animActor(el, cls, ms) {
    if (!el || reducedMotion()) return;
    el.classList.remove("lunge-r", "lunge-l", "shake", "dodge-hop");
    void el.offsetWidth;
    const duration = Math.max(60, Math.round((ms || 300) / SPEEDS[speedIdx]));
    el.style.setProperty("--bs-motion-ms", duration + "ms");
    el.classList.add(cls);
    setTimeout(() => {
      el.classList.remove(cls);
      el.style.removeProperty("--bs-motion-ms");
    }, duration);
  }

  function applyPose(el, pose) {
    if (!el || !pose || reducedMotion()) return;
    const cls = "pose-" + pose;
    el.classList.remove("pose-atk", "pose-cast", "pose-guard", "pose-channel");
    void el.offsetWidth;
    const duration = Math.max(80, Math.round(390 / SPEEDS[speedIdx]));
    el.style.setProperty("--bs-pose-ms", duration + "ms");
    el.classList.add(cls);
    setTimeout(() => {
      el.classList.remove(cls);
      el.style.removeProperty("--bs-pose-ms");
    }, duration);
  }

  function scaledMs(ms, min) { return Math.max(min || 16, Math.round(ms / SPEEDS[speedIdx])); }

  function cueAnticipation(frame, kind, done) {
    const actor = frame.w === 0 ? els.pWrap : els.fWrap;
    if (!actor || reducedMotion()) { done(); return; }
    const duration = scaledMs(WINDUP_MS[kind], 24);
    actor.style.setProperty("--bs-anticipation-ms", duration + "ms");
    actor.classList.add("bs-anticipate");
    timer = setTimeout(() => {
      if (actor) {
        actor.classList.remove("bs-anticipate");
        actor.style.removeProperty("--bs-anticipation-ms");
      }
      timer = null;
      if (curReplay) done();
    }, duration);
  }

  function cueHitStop(kind) {
    if (!els || !els.stage || reducedMotion()) return;
    const start = scaledMs(88, 18), hold = scaledMs(HITSTOP_MS[kind], 18);
    const startTimer = setTimeout(() => {
      if (!els || !els.stage || !curReplay) return;
      els.stage.classList.add("bs-hitstop");
      const endTimer = setTimeout(() => {
        if (els && els.stage) els.stage.classList.remove("bs-hitstop");
      }, hold);
      beatTimers.push(endTimer);
    }, start);
    beatTimers.push(startTimer);
  }

  function cueScreenShake(kind) {
    if (!els || !els.stage || reducedMotion()) return;
    // Per-replay shake budget: up to three critical hits, plus the finisher.
    if (kind === "crit" && critShakesThisReplay >= 3) return;
    if (kind === "finisher" && finisherShookThisReplay) return;
    if (kind === "crit") critShakesThisReplay++;
    else finisherShookThisReplay = true;
    const cls = kind === "finisher" ? "bs-shake-finisher" : "bs-shake-crit";
    els.stage.classList.remove("bs-shake-crit", "bs-shake-finisher");
    void els.stage.offsetWidth;
    const duration = scaledMs(SHAKE_MS[kind], 28);
    els.stage.style.setProperty("--bs-shake-ms", duration + "ms");
    els.stage.classList.add(cls);
    const shakeTimer = setTimeout(() => {
      if (els && els.stage) {
        els.stage.classList.remove(cls);
        els.stage.style.removeProperty("--bs-shake-ms");
      }
    }, duration);
    beatTimers.push(shakeTimer);
  }

  const shieldAmt = list => { const s = (list || []).find(x => x[0] === "shield"); return s ? (s[1] || 0) : 0; };

  function pruneVfx() {
    if (!els || !els.fxLayer) return;
    const live = els.fxLayer.querySelectorAll(".bs-vfx,.bs-slash");
    for (let i = 0; i <= live.length - MAX_VFX; i++) live[i].remove();
  }

  function trackVfxNode(d, ms) {
    const dur = Math.max(140, Math.round((ms || 460) / SPEEDS[speedIdx]));
    d.style.animationDuration = dur + "ms";
    const rm = () => { if (d.parentNode) d.remove(); };
    d.addEventListener("animationend", rm, { once: true });
    const t = setTimeout(() => { vfxTimers = vfxTimers.filter(x => x !== t); rm(); }, dur + 50);
    vfxTimers.push(t);
  }

  function vfxNode(boxCls, animCls, svgInner, ms) {
    if (!els || !els.fxLayer) return null;
    pruneVfx();
    const d = document.createElement("div");
    d.className = "bs-vfx " + boxCls + " " + animCls;
    d.innerHTML = '<svg viewBox="0 0 100 100">' + svgInner + "</svg>";
    els.fxLayer.appendChild(d);
    trackVfxNode(d, ms);
    return d;
  }

  function triggerBeat(cls, baseMs) {
    if (!els || !els.stage || reducedMotion()) return;
    els.stage.classList.add(cls);
    const dur = Math.max(90, Math.round(baseMs / SPEEDS[speedIdx]));
    const t = setTimeout(() => {
      beatTimers = beatTimers.filter(x => x !== t);
      if (els && els.stage) els.stage.classList.remove(cls);
    }, dur);
    beatTimers.push(t);
  }

  function renderEndCard(rp, f) {
    if (!els || !els.endRibbon || !rp) return;
    const res = rp.res || "win";
    const title = res === "win" ? "VICTORY" : res === "lose" ? "DEFEAT" : res === "draw" ? "DRAW" : "ESCAPED";
    const rounds = (f && f.t) || 1;
    const evs = rp.ev || [];
    let maxHit = 0, crits = 0, revives = 0;
    evs.forEach(e => {
      if (e.k === "atk" && e.w === 0) {
        if ((e.n || 0) > maxHit) maxHit = e.n;
        if (e.c) crits++;
      }
      if (e.k === "revive") revives++;
    });
    const fallback = res === "win" ? "Victory secured · No spoils dropped."
      : res === "lose" ? "Driven back · Regroup and recover."
      : res === "draw" ? "Stalemate · Both sides withdrew."
      : "Escaped intact · No spoils.";
    const lootTxt = (rp.loot && String(rp.loot).trim()) || fallback;

    const tags = [];
    if (maxHit > 0) tags.push("Best hit " + fmt(maxHit));
    if (crits > 0) tags.push(crits + (crits === 1 ? " Crit" : " Crits"));
    if (revives > 0) tags.push("Rebirth");
    if (rp.beasts && rp.beasts.length) tags.push(rp.beasts.length + " Beast" + (rp.beasts.length > 1 ? "s" : ""));

    els.endRibbon.className = "bs-end " + res;
    els.endRibbon.innerHTML = "";
    const h = document.createElement("div"); h.className = "bs-end-res"; h.textContent = title;
    const sub = document.createElement("div"); sub.className = "bs-end-sub"; sub.textContent = (rp.foe ? rp.foe.name : "Foe") + " · " + rounds + " round" + (rounds > 1 ? "s" : "");
    const loot = document.createElement("div"); loot.className = "bs-end-loot"; loot.textContent = lootTxt;
    els.endRibbon.appendChild(h);
    els.endRibbon.appendChild(sub);
    els.endRibbon.appendChild(loot);
    if (tags.length) {
      const tr = document.createElement("div"); tr.className = "bs-end-tags";
      tags.forEach(t => { const s = document.createElement("span"); s.className = "bs-end-tag"; s.textContent = t; tr.appendChild(s); });
      els.endRibbon.appendChild(tr);
    }
    const hint = document.createElement("div"); hint.className = "bs-end-tap"; hint.textContent = "Tap card or Close ✕";
    els.endRibbon.appendChild(hint);
  }

  const targetSide = right => right ? "right" : "left";
  const casterSide = right => right ? "left" : "right";
  const siphonAnim = right => right ? "v-siphon-l" : "v-siphon-r";

  // Dedicated distinct visual per battle rider in R (plus skill-keyword fallbacks).
  const VFX = {
    bleed: t => vfxNode(targetSide(t), "v-burst", '<path d="M18 16 L84 82 M78 18 L24 78" stroke="#e82b3b" stroke-width="6" stroke-linecap="round"/><path d="M22 20 L80 78" stroke="#ffd2d6" stroke-width="2"/><circle cx="32" cy="72" r="5" fill="#c9182b"/><circle cx="68" cy="78" r="4" fill="#c9182b"/><circle cx="52" cy="86" r="6" fill="#ff4d5e"/>'),
    burn: t => vfxNode(targetSide(t), "v-rise", '<path d="M50 8 C64 30 82 40 72 70 C64 88 36 88 28 70 C18 44 36 28 50 8 Z" fill="#ff6a1a" stroke="#fff275" stroke-width="2.5"/><path d="M50 28 C58 44 66 56 58 76 C50 84 42 84 38 72 C34 54 44 42 50 28 Z" fill="#ffe66d"/><circle cx="24" cy="36" r="4" fill="#ff9e3b"/><circle cx="76" cy="30" r="3.5" fill="#ffd43b"/>'),
    poison: t => vfxNode(targetSide(t), "v-rise", '<circle cx="38" cy="64" r="18" fill="rgba(54,196,86,.55)" stroke="#9cffad" stroke-width="2"/><circle cx="62" cy="58" r="16" fill="rgba(34,158,64,.62)" stroke="#70f58c" stroke-width="2"/><circle cx="50" cy="40" r="14" fill="rgba(82,224,110,.55)" stroke="#c7ffd1" stroke-width="2"/><circle cx="34" cy="24" r="4.5" fill="#9cffad"/><circle cx="66" cy="20" r="5.5" fill="#68eb82"/>'),
    lifesteal: t => vfxNode("wide", siphonAnim(t), '<path d="M84 52 Q50 26 16 54 Q50 42 84 52 Z" fill="rgba(224,42,68,.55)" stroke="#ff8598" stroke-width="2.5"/><circle cx="74" cy="48" r="6" fill="#ff3b5c"/><circle cx="52" cy="38" r="7" fill="#ff637d"/><circle cx="26" cy="50" r="8" fill="#ff99aa"/>'),
    pierce: t => vfxNode(targetSide(t) + (t ? "" : " flip"), "v-pierce", '<polygon points="6,46 66,42 96,50 66,58 6,54" fill="#ffffff" stroke="#5be3ff" stroke-width="2.5"/><polygon points="58,32 96,50 58,68 72,50" fill="#a8f3ff"/>'),
    keen: t => vfxNode(targetSide(t), "v-burst", '<path d="M12 22 Q54 44 88 82 Q52 54 12 22 Z" fill="#ffffff" stroke="#8cecff" stroke-width="2.5"/><path d="M88 20 Q48 48 16 84 Q50 56 88 20 Z" fill="#ffffff" stroke="#ffe066" stroke-width="2.5"/><polygon points="50,30 56,44 70,50 56,56 50,70 44,56 30,50 44,44" fill="#fff7b8"/>'),
    sunder: t => vfxNode(targetSide(t), "v-drop", '<polygon points="44,4 58,4 66,58 50,92 34,58" fill="#ffcf4d" stroke="#8c3f00" stroke-width="3"/><polygon points="24,54 48,46 54,68 30,78" fill="#a67c52" stroke="#1e140c" stroke-width="2"/><polygon points="76,56 54,48 48,70 72,80" fill="#a67c52" stroke="#1e140c" stroke-width="2"/>'),
    stun: t => vfxNode(targetSide(t), "v-ring", '<ellipse cx="50" cy="42" rx="36" ry="14" fill="none" stroke="#ffd84a" stroke-width="3.5" stroke-dasharray="10 6"/><polygon points="24,24 27,31 34,31 28,35 30,42 24,38 18,42 20,35 14,31 21,31" fill="#fff275"/><polygon points="76,24 79,31 86,31 80,35 82,42 76,38 70,42 72,35 66,31 73,31" fill="#ffd43b"/>'),
    drain: t => vfxNode("wide", siphonAnim(t), '<path d="M88 38 C64 20 36 74 12 46" fill="none" stroke="#b66cff" stroke-width="5" stroke-linecap="round"/><path d="M86 58 C60 40 34 86 14 58" fill="none" stroke="#62d6ff" stroke-width="3.5" stroke-linecap="round"/><circle cx="22" cy="50" r="8" fill="#d9a6ff" stroke="#ffffff" stroke-width="2"/>'),
    execute: t => vfxNode(targetSide(t) + " sky", "v-drop", '<rect x="38" y="0" width="24" height="72" fill="rgba(255,68,68,.55)"/><polygon points="34,4 66,4 62,74 50,96 38,74" fill="#fff5b8" stroke="#d91e2a" stroke-width="3"/><rect x="14" y="84" width="72" height="6" rx="3" fill="#ffcf4d"/>'),
    flurry: t => vfxNode(targetSide(t) + (t ? "" : " flip"), "v-burst", '<path d="M12 18 Q62 24 84 44" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/><path d="M86 38 Q42 46 14 66" fill="none" stroke="#8cecff" stroke-width="6" stroke-linecap="round"/><path d="M18 62 Q64 68 88 86" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>'),
    recoil: t => vfxNode(casterSide(t), "v-burst", '<polygon points="50,12 60,34 84,26 68,48 88,64 62,64 64,88 48,68 28,86 36,62 12,54 34,40 20,18 44,32" fill="rgba(255,94,58,.7)" stroke="#ffd43b" stroke-width="2.5"/>'),
    opener: t => vfxNode(targetSide(t) + (t ? "" : " flip"), "v-pierce", '<polygon points="10,20 92,48 22,56" fill="#2c2440" stroke="#c68cff" stroke-width="2.5"/><polygon points="18,74 90,52 14,44" fill="#181326" stroke="#ffffff" stroke-width="2"/>'),
    desperate: t => vfxNode(casterSide(t), "v-rise", '<path d="M22 86 L34 22 L48 54 L54 10 L66 54 L80 26 L86 86 Z" fill="rgba(217,36,48,.58)" stroke="#ffdf5d" stroke-width="2.5"/><circle cx="50" cy="48" r="16" fill="none" stroke="#ff5c6c" stroke-width="3"/>'),
    mark: t => vfxNode(targetSide(t), "v-ring", '<circle cx="50" cy="50" r="30" fill="none" stroke="#ff3b4e" stroke-width="3.5"/><circle cx="50" cy="50" r="14" fill="none" stroke="#ffd2d6" stroke-width="2"/><line x1="50" y1="8" x2="50" y2="92" stroke="#ff3b4e" stroke-width="3"/><line x1="8" y1="50" x2="92" y2="50" stroke="#ff3b4e" stroke-width="3"/>'),
    silence: t => vfxNode(targetSide(t), "v-ring", '<circle cx="50" cy="46" r="28" fill="rgba(46,20,74,.65)" stroke="#d08cff" stroke-width="3.5"/><line x1="28" y1="24" x2="72" y2="68" stroke="#ff6ec7" stroke-width="6" stroke-linecap="round"/><line x1="72" y1="24" x2="28" y2="68" stroke="#ff6ec7" stroke-width="6" stroke-linecap="round"/>'),
    hex: t => vfxNode(targetSide(t), "v-drop", '<polygon points="50,12 84,74 16,74" fill="none" stroke="#b66cff" stroke-width="3.5"/><polygon points="50,86 16,26 84,26" fill="none" stroke="#7c3aed" stroke-width="3.5"/><circle cx="50" cy="50" r="12" fill="rgba(168,85,247,.55)"/>'),
    reflect: t => vfxNode(casterSide(t), "v-prism", '<polygon points="50,12 78,34 78,68 50,88 22,68 22,34" fill="rgba(96,192,255,.32)" stroke="#b8ecff" stroke-width="3.5"/><line x1="30" y1="26" x2="70" y2="74" stroke="#ffffff" stroke-width="2.5"/><line x1="38" y1="20" x2="76" y2="62" stroke="#8cecff" stroke-width="2"/>'),
    riposte: t => vfxNode(casterSide(t), "v-ring", '<polygon points="18,80 74,16 84,22 26,84" fill="#e6f7ff" stroke="#48a8ff" stroke-width="2.5"/><polygon points="82,80 26,16 16,22 74,84" fill="#ffffff" stroke="#ffd84a" stroke-width="2.5"/>'),
    cleanse: t => vfxNode(casterSide(t), "v-rise", '<ellipse cx="50" cy="76" rx="34" ry="10" fill="none" stroke="#7ce8ff" stroke-width="3"/><ellipse cx="50" cy="52" rx="26" ry="8" fill="none" stroke="#c4f6ff" stroke-width="2.5"/><circle cx="34" cy="34" r="5" fill="#a8f5ff"/><circle cx="64" cy="26" r="6" fill="#ffffff"/><circle cx="50" cy="18" r="4" fill="#8ef0d4"/>'),
    absorb: t => vfxNode(casterSide(t), "v-ring", '<circle cx="50" cy="50" r="34" fill="none" stroke="#3be8c4" stroke-width="3" stroke-dasharray="16 8"/><circle cx="50" cy="50" r="20" fill="rgba(59,232,196,.28)" stroke="#fff5b8" stroke-width="3"/><circle cx="50" cy="50" r="8" fill="#ffffff"/>'),
    stoneskin: t => vfxNode(casterSide(t), "v-burst", '<polygon points="24,28 50,14 76,28 82,66 50,88 18,66" fill="rgba(166,138,100,.62)" stroke="#e6d3b3" stroke-width="3.5"/><path d="M50 14 L50 88 M18 50 L82 50" stroke="#523f2c" stroke-width="2.5"/>'),
    regen: t => vfxNode(casterSide(t), "v-rise", '<path d="M34 78 Q30 46 50 28 Q54 56 34 78 Z" fill="#4df28a" stroke="#c7ffd8" stroke-width="2"/><path d="M68 72 Q70 42 52 20 Q48 48 68 72 Z" fill="#2cc96b" stroke="#c7ffd8" stroke-width="2"/><rect x="46" y="42" width="8" height="24" rx="2" fill="#ffffff"/><rect x="38" y="50" width="24" height="8" rx="2" fill="#ffffff"/>'),
    lifebloom: t => vfxNode(casterSide(t), "v-ring", '<ellipse cx="50" cy="28" rx="11" ry="20" fill="rgba(255,156,196,.7)" stroke="#fff0f6" stroke-width="2"/><ellipse cx="50" cy="72" rx="11" ry="20" fill="rgba(255,156,196,.7)" stroke="#fff0f6" stroke-width="2"/><ellipse cx="28" cy="50" rx="20" ry="11" fill="rgba(128,245,176,.7)" stroke="#e8fff1" stroke-width="2"/><ellipse cx="72" cy="50" rx="20" ry="11" fill="rgba(128,245,176,.7)" stroke="#e8fff1" stroke-width="2"/><circle cx="50" cy="50" r="10" fill="#ffe066"/>'),
    rally: t => vfxNode(casterSide(t), "v-rise", '<rect x="36" y="10" width="28" height="82" fill="rgba(255,208,64,.36)"/><rect x="47" y="12" width="6" height="76" fill="#fff2a6"/><polygon points="53,16 86,28 53,42" fill="#ff9d2e" stroke="#fff2a6" stroke-width="2"/>'),
    haste: t => vfxNode(casterSide(t) + (t ? "" : " flip"), "v-pierce", '<line x1="10" y1="30" x2="78" y2="30" stroke="#7ceeff" stroke-width="5" stroke-linecap="round"/><line x1="20" y1="50" x2="92" y2="50" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/><line x1="12" y1="70" x2="76" y2="70" stroke="#7ceeff" stroke-width="5" stroke-linecap="round"/>'),
    charge: t => vfxNode(casterSide(t), "v-burst", '<circle cx="50" cy="50" r="22" fill="rgba(255,214,64,.48)" stroke="#ffffff" stroke-width="3"/><polygon points="54,10 38,48 52,48 44,88 68,44 52,44" fill="#ffe659" stroke="#ff941a" stroke-width="2"/>'),
    fortune: t => vfxNode(casterSide(t), "v-rise", '<circle cx="28" cy="64" r="11" fill="#ffd43b" stroke="#996500" stroke-width="2"/><rect x="24" y="60" width="8" height="8" fill="#996500"/><circle cx="70" cy="52" r="11" fill="#ffe66d" stroke="#996500" stroke-width="2"/><rect x="66" y="48" width="8" height="8" fill="#996500"/><polygon points="50,16 55,28 68,32 55,36 50,48 45,36 32,32 45,28" fill="#fff7b8"/>'),
    free: t => vfxNode(casterSide(t), "v-ring", '<circle cx="50" cy="50" r="32" fill="none" stroke="#9effe2" stroke-width="3" stroke-dasharray="6 6"/><circle cx="50" cy="50" r="20" fill="rgba(168,255,232,.25)" stroke="#ffffff" stroke-width="2"/>'),
    summon: t => vfxNode(casterSide(t), "v-rise", '<ellipse cx="50" cy="78" rx="38" ry="12" fill="rgba(78,224,255,.28)" stroke="#7ceeff" stroke-width="3"/><path d="M50 18 C64 34 62 56 50 72 C38 56 36 34 50 18 Z" fill="rgba(168,246,255,.78)" stroke="#ffffff" stroke-width="2"/>'),
    summon_hero: t => vfxNode(casterSide(t) + " sky", "v-drop", '<path d="M22 88 L22 36 Q50 4 78 36 L78 88 Z" fill="rgba(255,212,74,.26)" stroke="#ffd84a" stroke-width="3.5"/><polygon points="50,18 56,78 44,78" fill="#fff4b8" stroke="#d99a16" stroke-width="2"/>'),
    prohibit: t => vfxNode(targetSide(t) + " sky", "v-drop", '<circle cx="50" cy="50" r="34" fill="rgba(155,22,28,.82)" stroke="#ffd86b" stroke-width="4"/><line x1="12" y1="22" x2="88" y2="78" stroke="#ffd86b" stroke-width="3" stroke-dasharray="6 4"/><line x1="88" y1="22" x2="12" y2="78" stroke="#ffd86b" stroke-width="3" stroke-dasharray="6 4"/><text x="50" y="61" text-anchor="middle" font-size="34" font-weight="bold" fill="#ffd86b">封</text>', 540),
    illusion: t => vfxNode("wide", "v-prism", '<polygon points="14,50 42,16 58,50 42,84" fill="rgba(192,102,255,.45)" stroke="#ffffff" stroke-width="2"/><polygon points="44,50 64,14 86,50 64,86" fill="rgba(88,224,255,.45)" stroke="#ff94e8" stroke-width="2"/>', 500),
    armory: t => vfxNode(targetSide(t) + " sky", "v-drop", '<ellipse cx="50" cy="14" rx="40" ry="9" fill="#3a2818" stroke="#ffd84a" stroke-width="3"/><polygon points="24,18 28,62 24,78 20,62" fill="#e6f4ff" stroke="#48a8ff" stroke-width="1.5"/><polygon points="50,16 55,68 50,88 45,68" fill="#fff4b8" stroke="#d99a16" stroke-width="2"/><polygon points="76,18 80,62 76,78 72,62" fill="#e6f4ff" stroke="#ff7a29" stroke-width="1.5"/>', 520)
  };

  function showSlash(sideRight, riders, skillName) {
    const nm = String(skillName || "");
    if (/thunder|lightning/i.test(nm)) {
      vfxNode(targetSide(sideRight) + " sky", "v-drop", '<polygon points="58,2 34,42 52,42 36,92 70,36 52,36" fill="#fff7b8" stroke="#ffd43b" stroke-width="3"/>');
      return;
    }
    if (/frost|ice|snow/i.test(nm)) {
      vfxNode(targetSide(sideRight), "v-burst", '<polygon points="26,24 44,54 22,74" fill="#d4f7ff" stroke="#5cc8ff" stroke-width="2"/><polygon points="50,14 62,56 44,80" fill="#ffffff" stroke="#45b6fe" stroke-width="2"/><polygon points="76,24 80,68 58,72" fill="#b8f0ff" stroke="#45b6fe" stroke-width="2"/>');
      return;
    }
    if (/gravity|crush/i.test(nm)) {
      vfxNode(targetSide(sideRight), "v-drop", '<ellipse cx="50" cy="76" rx="40" ry="12" fill="rgba(104,48,168,.55)" stroke="#d9a6ff" stroke-width="3"/><rect x="34" y="14" width="32" height="58" rx="4" fill="rgba(72,24,118,.68)" stroke="#c68cff" stroke-width="2.5"/>');
      return;
    }
    const glow = (riders || []).map(r => RIDER_GLOW[r]).find(Boolean) || "#9ee8ff";
    pruneVfx();
    const arc = document.createElement("div");
    arc.className = "bs-slash " + (sideRight ? "right" : "left");
    arc.style.setProperty("--arc-glow", glow);
    arc.innerHTML = '<svg viewBox="0 0 80 80" width="96" height="96"><path d="M16 10 Q66 34 52 72 Q46 42 12 20 Z" fill="#ffffff" stroke="' + glow + '" stroke-width="3"/></svg>';
    els.fxLayer.appendChild(arc);
    trackVfxNode(arc, 340);
  }

  function showRiders(tgtRight, f, withSlash) {
    const list = (f && f.fx) || [];
    let matched = 0;
    list.slice(0, 3).forEach(r => {
      if (VFX[r]) { VFX[r](tgtRight); matched++; }
    });
    if (!matched) {
      if (withSlash) showSlash(tgtRight, list, f && f.s);
      else if (f && f.k === "shield") vfxNode(casterSide(tgtRight), "v-burst", '<path d="M50 16 L80 28 V54 C80 72 64 84 50 90 C36 84 20 72 20 54 V28 Z" fill="rgba(88,188,255,.32)" stroke="#b8ecff" stroke-width="3"/>');
      else if (f && (f.k === "heal" || f.k === "revive")) VFX.regen(tgtRight);
    }
  }

  const FLOAT_LANES = [
    { x: 0, y: 0 },
    { x: 10, y: 34 },
    { x: -10, y: 68 }
  ];

  function showFloat(sideRight, txt, kind) {
    if (!els || !els.fxLayer) return;
    const side = sideRight ? "right" : "left";
    const dur = Math.max(460, Math.round(920 / Math.sqrt(SPEEDS[speedIdx])));
    const layerRect = els.fxLayer.getBoundingClientRect();
    // Strictly below the reserved 28px top skill banner strip
    const baseTop = layerRect.top + 38;
    const liveRects = Array.from(els.fxLayer.querySelectorAll(".bs-float." + side)).map(el => el.getBoundingClientRect());
    const boxH = kind === "crit" ? 30 : 26;
    const startIdx = floatLaneIdx[side];
    let pick = -1;
    for (let k = 0; k < FLOAT_LANES.length; k++) {
      const idx = (startIdx + k) % FLOAT_LANES.length;
      const candTop = baseTop + FLOAT_LANES[idx].y - 10;
      const candBot = baseTop + FLOAT_LANES[idx].y + boxH + 4;
      const clash = liveRects.some(r => !(r.bottom <= candTop || r.top - 10 >= candBot));
      if (!clash) { pick = idx; break; }
    }
    if (pick === -1) {
      const t = setTimeout(() => {
        floatQueueTimers = floatQueueTimers.filter(x => x !== t);
        if (curReplay && els && els.fxLayer) showFloat(sideRight, txt, kind);
      }, 65);
      floatQueueTimers.push(t);
      return;
    }
    floatLaneIdx[side] = (pick + 1) % FLOAT_LANES.length;
    const f = document.createElement("div");
    f.className = "bs-float " + side + (kind ? " " + kind : "");
    f.textContent = txt;
    f.style.setProperty("--fx", FLOAT_LANES[pick].x + "px");
    f.style.setProperty("--fy", FLOAT_LANES[pick].y + "px");
    f.style.animationDuration = dur + "ms";
    els.fxLayer.appendChild(f);
    setTimeout(() => { if (f.parentNode) f.remove(); }, dur + 30);
  }

  function applyFrame(f, quiet) {
    if (!els || !curReplay || !f) return;
    const dM = lastM !== null ? f.mH - lastM : 0;
    const dF = lastF !== null ? f.fH - lastF : 0;
    const curMSh = shieldAmt(f.mX), curFSh = shieldAmt(f.fX);
    const brokenM = lastMSh > 0 && curMSh === 0 && (f.k === "atk" || f.k === "dot") && f.w === 1;
    const brokenF = lastFSh > 0 && curFSh === 0 && (f.k === "atk" || f.k === "dot") && f.w === 0;
    const foeLowNow = f.fH > 0 && f.fH <= f.fM * 0.25;
    const becameLow = foeLowNow && !lastFoeLow && f.k !== "end";
    lastM = f.mH; lastF = f.fH; lastMSh = curMSh; lastFSh = curFSh; lastFoeLow = foeLowNow;

    els.turnLbl.textContent = "Round " + (f.t || 1);
    renderAtk(els.pAtk, curReplay.me.atk, f.mA || 0);
    renderAtk(els.fAtk, curReplay.foe.atk, f.fA || 0);
    renderHp(els.hpMe, els.txtMe, f.mH, f.mM, Math.abs(dM) >= 0.05 ? dM : 0);
    renderHp(els.hpFoe, els.txtFoe, f.fH, f.fM, Math.abs(dF) >= 0.05 ? dF : 0);
    renderStrip(els.stripL, f.mX);
    renderStrip(els.stripR, f.fX);
    renderActorStatuses(els.pSt, els.pSpr, f.mX, { frost: (f.k === "illusion" || /frost|ice/i.test((curReplay.foe.methods || []).join(" "))) });
    renderActorStatuses(els.fSt, els.fSpr, f.fX, { frost: /frost|ice/i.test((curReplay.foe.methods || []).concat([curReplay.foe.id || ""]).join(" ")) });
    const nextSumCnt = (f.mS && f.mS.length) || (curReplay.beasts || []).length;
    const gotSummon = nextSumCnt > lastSummonCnt || f.k === "summon";
    lastSummonCnt = renderSummons(f.mS, curReplay.beasts, !quiet && gotSummon);
    if (els.fWrap) els.fWrap.classList.toggle("bs-stagger", foeLowNow && !reducedMotion());

    const mName = (f.mi !== undefined && curReplay.mns && curReplay.mns[f.mi]) || f.mn || "";
    const bannerTxt = (mName && f.s && mName.toLowerCase() !== f.s.toLowerCase()) ? mName + " · " + f.s : (f.s || mName || "");
    if (bannerTxt && f.k !== "end") {
      els.banner.textContent = bannerTxt;
      els.banner.classList.remove("hidden");
    } else {
      els.banner.classList.add("hidden");
    }

    if (quiet) {
      if (f.k === "end") renderEndCard(curReplay, f);
      return;
    }

    const tgtRight = f.w === 0;
    const poseFallback = f.k === "atk" ? "atk" : f.k === "shield" ? "guard" : (f.k === "heal" || f.k === "revive") ? "channel" : (f.k === "prohibit" || f.k === "illusion" || f.k === "summon" || f.k === "status") ? "cast" : "";
    const actorPose = f.st || poseFallback;
    if (actorPose && f.k !== "dot" && f.k !== "end") {
      const actEl = (f.k === "heal" || f.k === "shield" || f.k === "summon" || f.k === "revive") ? (tgtRight ? els.fWrap : els.pWrap) : (tgtRight ? els.pWrap : els.fWrap);
      applyPose(actEl, actorPose);
    }
    if (f.k === "atk") {
      animActor(tgtRight ? els.pWrap : els.fWrap, tgtRight ? "lunge-r" : "lunge-l", 240);
      animActor(tgtRight ? els.fWrap : els.pWrap, "shake", 280);
      showRiders(tgtRight, f, true);
      showFloat(tgtRight, (f.c ? "CRIT! " : "") + "-" + fmt(f.n), f.c ? "crit" : "dmg");
      if (f.c) triggerBeat("bs-beat-crit", 280);
      G.audio && G.audio.play(f.c ? "crit" : "hit");
    } else if (f.k === "dodge") {
      animActor(tgtRight ? els.pWrap : els.fWrap, tgtRight ? "lunge-r" : "lunge-l", 220);
      animActor(tgtRight ? els.fWrap : els.pWrap, "dodge-hop", 280);
      showFloat(tgtRight, "DODGE", "miss");
      G.audio && G.audio.play("dodge");
    } else if (f.k === "block") {
      animActor(tgtRight ? els.pWrap : els.fWrap, tgtRight ? "lunge-r" : "lunge-l", 200);
      showRiders(tgtRight, f, true);
      showFloat(tgtRight, "BLOCK", "shield");
      G.audio && G.audio.play("block");
    } else if (f.k === "heal" || f.k === "revive") {
      showRiders(tgtRight, f, false);
      showFloat(!tgtRight, (f.k === "revive" ? "REBIRTH +" : "+") + fmt(f.n), "heal");
      if (f.k === "revive") { triggerBeat("bs-beat-revive", 440); VFX.lifebloom(tgtRight); }
      G.audio && G.audio.play("heal");
    } else if (f.k === "shield") {
      showRiders(tgtRight, f, false);
      showFloat(!tgtRight, f.n ? "SHIELD +" + Math.round(f.n) : "GUARD", "shield");
      G.audio && G.audio.play("block");
    } else if (f.k === "dot") {
      animActor(tgtRight ? els.fWrap : els.pWrap, "shake", 240);
      showRiders(tgtRight, f, false);
      showFloat(tgtRight, "-" + fmt(f.n), "debuff");
    } else if (f.k === "summon") {
      showRiders(tgtRight, { fx: (f.fx && f.fx.length) ? f.fx : ["summon"] }, false);
      showFloat(!tgtRight, f.s || "SUMMON", "shield");
    } else if (f.k === "status" || f.k === "prohibit" || f.k === "illusion") {
      showRiders(tgtRight, f, false);
      const fxKey = (f.fx && f.fx[0]) || (f.k === "prohibit" ? "prohibit" : f.k === "illusion" ? "illusion" : "");
      const tag = FX_FLOAT[fxKey] || (f.d ? "AFFLICTED" : "BUFFED");
      // Avoid floating the exact skill name already displayed in the top banner
      if (tag.toLowerCase() !== String(f.s || "").trim().toLowerCase()) {
        showFloat(f.d ? tgtRight : !tgtRight, tag, f.d ? "debuff" : "shield");
      }
    } else if (f.k === "end") {
      renderEndCard(curReplay, f);
      els.skipBtn.textContent = "Close ✕";
      return;
    }

    // Extra phase beats: shield break shatter & enemy <25% HP stagger
    if (brokenF || brokenM) {
      const sideRight = !!brokenF;
      vfxNode(targetSide(sideRight), "v-burst", '<polygon points="22,26 48,14 44,48 20,58" fill="#a8ecff" stroke="#ffffff" stroke-width="2"/><polygon points="78,28 54,16 58,48 80,58" fill="#78d4ff" stroke="#ffffff" stroke-width="2"/><polygon points="30,66 50,52 70,66 50,88" fill="#5be3ff" stroke="#1e3c5c" stroke-width="2"/>', 420);
      showFloat(sideRight, "SHIELD BREAK!", "shield");
    }
    if (becameLow) {
      showFloat(true, "STAGGERED!", "debuff");
    }
  }

  function stepNext() {
    if (!curReplay) return;
    frameIdx++;
    if (frameIdx >= curReplay.ev.length) return;
    const f = curReplay.ev[frameIdx];
    const nextF = curReplay.ev[frameIdx + 1];
    const isFinalBlow = nextF && nextF.k === "end" && (f.k === "atk" || f.k === "dot" || f.k === "illusion");
    const impactKind = isFinalBlow ? "finisher" : f.c ? "crit" : "hit";
    const showWindup = f.k === "atk" && (isFinalBlow || f.c) && !reducedMotion();
    const applyCurrentFrame = () => {
      if (!curReplay) return;
      applyFrame(f, false);
      if (f.k === "atk") {
        cueHitStop(impactKind);
        if (impactKind !== "hit") cueScreenShake(impactKind);
      }
      continueReplay();
    };
    const continueReplay = () => {
      if (frameIdx < curReplay.ev.length - 1) {
        if (isFinalBlow && !reducedMotion()) triggerBeat("bs-slowmo", 500);
        const baseMs = isFinalBlow && !reducedMotion() ? 1050 : 720;
        const delay = Math.max(90, Math.round(baseMs / SPEEDS[speedIdx]));
        timer = setTimeout(stepNext, delay);
      } else {
        els.skipBtn.textContent = "Close ✕";
      }
    };
    if (showWindup) cueAnticipation(f, impactKind, applyCurrentFrame);
    else applyCurrentFrame();
  }

  function play(replay) {
    if (!replay || !Array.isArray(replay.ev) || !replay.ev.length) return;
    clearTimer();
    curReplay = replay;
    frameIdx = -1;
    critShakesThisReplay = 0;
    finisherShookThisReplay = false;
    lastM = replay.me.hp;
    lastF = replay.foe.hp;
    lastMSh = 0; lastFSh = 0; lastFoeLow = false;
    lastSummonCnt = (replay.beasts || []).length;
    buildPanel(replay);
    renderAtk(els.pAtk, replay.me.atk, 0);
    renderAtk(els.fAtk, replay.foe.atk, replay.foe.atkDelta || 0);
    renderHp(els.hpMe, els.txtMe, replay.me.hp, replay.me.max, 0);
    renderHp(els.hpFoe, els.txtFoe, replay.foe.hp, replay.foe.max, 0);
    renderSummons(null, replay.beasts, false);
    const hasCard = !!(els.introCard && els.introCard.innerHTML);
    const introMs = reducedMotion() ? 20 : Math.round((hasCard ? 580 : 340) / SPEEDS[speedIdx]);
    if (!reducedMotion() && els.fWrap) els.fWrap.classList.add("bs-enter");
    if (hasCard && !reducedMotion()) els.introCard.classList.remove("hidden");
    timer = setTimeout(() => {
      if (els && els.introCard) els.introCard.classList.add("hidden");
      if (els && els.fWrap) els.fWrap.classList.remove("bs-enter");
      stepNext();
    }, introMs);
  }

  function reducedMotion() {
    return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  G.scene = { play, close, reducedMotion, showRiders, riderKeys: () => Object.keys(VFX), isOpen: () => !!curReplay };
})();
