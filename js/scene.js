/* Animated parchment battle-replay player (UI-only; never loaded in Node vm or build.js).
   Reads compact replay frames recorded by js/battle.js and draws pixel art via Game.sprites. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const SP = () => G.sprites;

  const SPEEDS = [1, 2, 4];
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

  let timer = null;
  let speedIdx = 0;
  let curReplay = null;
  let frameIdx = -1;
  let lastM = null;
  let lastF = null;
  let els = null;
  let floatLaneIdx = { left: 0, right: 0 };
  let floatQueueTimers = [];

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
    floatLaneIdx = { left: 0, right: 0 };
  }

  function close() {
    clearTimer();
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

    // 3. Framed Pixel Stage
    const stage = document.createElement("div");
    stage.className = "bs-stage";
    const bg = SP().sceneFor(rp.ctx);
    bg.className = "bs-bg";
    stage.appendChild(bg);

    const banner = document.createElement("div");
    banner.className = "bs-skill hidden";
    stage.appendChild(banner);

    const summonZone = document.createElement("div");
    summonZone.className = "bs-summons";
    stage.appendChild(summonZone);

    const pWrap = document.createElement("div");
    pWrap.className = "bs-actor left";
    const pShadow = document.createElement("div"); pShadow.className = "bs-shadow";
    const pSpr = SP().spriteFor("player", rp.me.align, { realm: rp.me.realm });
    pSpr.className = "bs-spr";
    pWrap.appendChild(pShadow);
    pWrap.appendChild(pSpr);
    stage.appendChild(pWrap);

    const fWrap = document.createElement("div");
    fWrap.className = "bs-actor right";
    const fShadow = document.createElement("div"); fShadow.className = "bs-shadow";
    const fSpr = SP().spriteFor("enemy", rp.foe.kind, { id: rp.foe.id, name: rp.foe.name, realm: rp.foe.realm, methods: rp.foe.methods, boss: rp.foe.boss });
    fSpr.className = "bs-spr";
    fWrap.appendChild(fShadow);
    fWrap.appendChild(fSpr);
    stage.appendChild(fWrap);

    const fxLayer = document.createElement("div");
    fxLayer.className = "bs-fxlayer";
    stage.appendChild(fxLayer);

    const endRibbon = document.createElement("div");
    endRibbon.className = "bs-end hidden";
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
      if (frameIdx < curReplay.ev.length - 1) {
        clearTimer();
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
      banner, summonZone, pWrap, fWrap, fxLayer, endRibbon, stripL, stripR, turnLbl, skipBtn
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

  function renderSummons(summons, beasts) {
    els.summonZone.innerHTML = "";
    const list = (summons && summons.length) ? summons : (beasts || []).map(n => [n, 0]);
    list.slice(0, 3).forEach(([nm, isHero]) => {
      const w = document.createElement("div");
      w.className = "bs-summon";
      w.title = nm;
      const cv = SP().spriteFor("summon", isHero);
      w.appendChild(cv);
      els.summonZone.appendChild(w);
    });
  }

  function animActor(el, cls, ms) {
    el.classList.remove("lunge-r", "lunge-l", "shake", "dodge-hop");
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms || 300);
  }

  function showSlash(sideRight, riders) {
    const glow = (riders || []).map(r => RIDER_GLOW[r]).find(Boolean) || "#9ee8ff";
    const arc = document.createElement("div");
    arc.className = "bs-slash " + (sideRight ? "right" : "left");
    arc.style.setProperty("--arc-glow", glow);
    arc.innerHTML = '<svg viewBox="0 0 80 80" width="84" height="84"><path d="M16 10 Q66 34 52 72 Q46 42 12 20 Z" fill="#ffffff" stroke="' + glow + '" stroke-width="3"/></svg>';
    els.fxLayer.appendChild(arc);
    setTimeout(() => arc.remove(), 340);
  }

  const FLOAT_LANES = [
    { x: 0, y: 0 },
    { x: 10, y: 36 },
    { x: -10, y: 72 },
    { x: 6, y: 108 }
  ];

  function showFloat(sideRight, txt, kind) {
    if (!els || !els.fxLayer) return;
    const side = sideRight ? "right" : "left";
    const dur = Math.max(460, Math.round(920 / Math.sqrt(SPEEDS[speedIdx])));
    const layerRect = els.fxLayer.getBoundingClientRect();
    const baseTop = layerRect.top + layerRect.height * 0.10;
    const liveRects = Array.from(els.fxLayer.querySelectorAll(".bs-float." + side)).map(el => el.getBoundingClientRect());
    const boxH = kind === "crit" ? 32 : 28;
    const startIdx = floatLaneIdx[side];
    let pick = -1;
    for (let k = 0; k < FLOAT_LANES.length; k++) {
      const idx = (startIdx + k) % FLOAT_LANES.length;
      const candTop = baseTop + FLOAT_LANES[idx].y - 14; // allow for upward rise
      const candBot = baseTop + FLOAT_LANES[idx].y + boxH + 4;
      const clash = liveRects.some(r => !(r.bottom <= candTop || r.top - 14 >= candBot));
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
    lastM = f.mH; lastF = f.fH;

    els.turnLbl.textContent = "Round " + (f.t || 1);
    renderAtk(els.pAtk, curReplay.me.atk, f.mA || 0);
    renderAtk(els.fAtk, curReplay.foe.atk, f.fA || 0);
    renderHp(els.hpMe, els.txtMe, f.mH, f.mM, Math.abs(dM) >= 0.05 ? dM : 0);
    renderHp(els.hpFoe, els.txtFoe, f.fH, f.fM, Math.abs(dF) >= 0.05 ? dF : 0);
    renderStrip(els.stripL, f.mX);
    renderStrip(els.stripR, f.fX);
    renderSummons(f.mS, curReplay.beasts);

    if (f.s && f.k !== "end") {
      els.banner.textContent = f.s;
      els.banner.classList.remove("hidden");
    } else {
      els.banner.classList.add("hidden");
    }

    if (quiet) {
      if (f.k === "end") {
        els.endRibbon.textContent = (f.s || "FINISHED") + " · " + curReplay.foe.name;
        els.endRibbon.className = "bs-end " + (curReplay.res || "win");
      }
      return;
    }

    const tgtRight = f.w === 0;
    if (f.k === "atk") {
      animActor(tgtRight ? els.pWrap : els.fWrap, tgtRight ? "lunge-r" : "lunge-l", 240);
      animActor(tgtRight ? els.fWrap : els.pWrap, "shake", 280);
      showSlash(tgtRight, f.fx);
      showFloat(tgtRight, (f.c ? "CRIT! " : "") + "-" + fmt(f.n), f.c ? "crit" : "dmg");
      G.audio && G.audio.play(f.c ? "crit" : "hit");
    } else if (f.k === "dodge") {
      animActor(tgtRight ? els.pWrap : els.fWrap, tgtRight ? "lunge-r" : "lunge-l", 220);
      animActor(tgtRight ? els.fWrap : els.pWrap, "dodge-hop", 280);
      showFloat(tgtRight, "DODGE", "miss");
      G.audio && G.audio.play("dodge");
    } else if (f.k === "block") {
      animActor(tgtRight ? els.pWrap : els.fWrap, tgtRight ? "lunge-r" : "lunge-l", 200);
      showSlash(tgtRight, f.fx);
      showFloat(tgtRight, "BLOCK", "shield");
      G.audio && G.audio.play("block");
    } else if (f.k === "heal" || f.k === "revive") {
      showFloat(!tgtRight, (f.k === "revive" ? "REBIRTH +" : "+") + fmt(f.n), "heal");
      G.audio && G.audio.play("heal");
    } else if (f.k === "shield") {
      showFloat(!tgtRight, f.n ? "SHIELD +" + Math.round(f.n) : "GUARD", "shield");
      G.audio && G.audio.play("block");
    } else if (f.k === "dot") {
      animActor(tgtRight ? els.fWrap : els.pWrap, "shake", 240);
      showFloat(tgtRight, "-" + fmt(f.n), "debuff");
    } else if (f.k === "status" || f.k === "prohibit" || f.k === "illusion") {
      showFloat(tgtRight, (f.s || "EFFECT").toUpperCase(), f.d ? "debuff" : "shield");
    } else if (f.k === "end") {
      els.endRibbon.textContent = (f.s || "FINISHED") + " · " + curReplay.foe.name;
      els.endRibbon.className = "bs-end " + (curReplay.res || "win");
      els.skipBtn.textContent = "Close ✕";
    }
  }

  function stepNext() {
    if (!curReplay) return;
    frameIdx++;
    if (frameIdx >= curReplay.ev.length) return;
    applyFrame(curReplay.ev[frameIdx], false);
    if (frameIdx < curReplay.ev.length - 1) {
      const delay = Math.round(720 / SPEEDS[speedIdx]);
      timer = setTimeout(stepNext, delay);
    } else {
      els.skipBtn.textContent = "Close ✕";
    }
  }

  function play(replay) {
    if (!replay || !Array.isArray(replay.ev) || !replay.ev.length) return;
    clearTimer();
    curReplay = replay;
    frameIdx = -1;
    lastM = replay.me.hp;
    lastF = replay.foe.hp;
    buildPanel(replay);
    renderAtk(els.pAtk, replay.me.atk, 0);
    renderAtk(els.fAtk, replay.foe.atk, replay.foe.atkDelta || 0);
    renderHp(els.hpMe, els.txtMe, replay.me.hp, replay.me.max, 0);
    renderHp(els.hpFoe, els.txtFoe, replay.foe.hp, replay.foe.max, 0);
    renderSummons(null, replay.beasts);
    timer = setTimeout(stepNext, 260);
  }

  function reducedMotion() {
    return typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  G.scene = { play, close, reducedMotion, isOpen: () => !!curReplay };
})();
