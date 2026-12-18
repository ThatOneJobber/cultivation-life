/* Everything that touches the page. Reads state, draws it, and forwards
   button presses to the engine. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, S = G.state, E = G.engine, C = G.cond, I = G.items, X = G.sects, F = G.family, K = G.karma, AC = G.achievements, U = G.util, ST = G.stats;
  const $ = id => document.getElementById(id);

  const TILES = [
    ["intelligence", "INT"],
    ["luck", "LUCK"],
    ["looks", "LOOKS"],
    ["proficiency", "PROF"],
    ["social", "SOC"],
    ["charisma", "CHAR"],
    ["river", "RIVER"],
    ["steel", "STEEL"],
    ["wealth", "WLTH"],
    ["influence", "INFL"],
    ["ruthlessness", "RUTH"],
    ["karma", "KARMA"]
  ];
  const prev = {};
  let deathShownFor = null; // the life object whose death screen has been shown
  let bagTab = "system";
  const defaultTab = () => (G.quests.enabled() ? "system" : "bag");

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  let codexTab = "stats";
  function buildStats() {
    const nm = $("name");
    if (nm && !nm.parentNode.querySelector(".sys-host-tag")) {
      const tag = el("span", "sys-host-tag", "HOST");
      tag.id = "sysHostTag";
      nm.parentNode.insertBefore(tag, nm);
    }
    const box = $("stats");
    box.innerHTML = "";

    const head = el("div", "sys-head");
    head.innerHTML = '<span id="sysTitle">[ SYSTEM · ATTRIBUTE MATRIX ]</span><span id="sysCapTag"></span>';
    head.onclick = () => openBag("system");
    box.appendChild(head);

    const gauges = el("div", "sys-gauges");
    [
      ["hearts", "HEARTS", "#e0605e"],
      ["qi", "QI", "#6fd7ff"]
    ].forEach(([k, label, color]) => {
      const r = el("div", "row");
      r.id = "row-" + k;
      r.innerHTML = '<span class="lbl">' + label + '</span><div class="bar"><div class="fill" id="fill-' + k + '" style="background:' + color + '"></div></div><span class="val" id="val-' + k + '"></span>';
      gauges.appendChild(r);
    });
    const conRow = el("div", "row");
    conRow.id = "row-constitution";
    conRow.innerHTML = '<span class="lbl">CONSTITUTION</span><div class="bar"><div class="fill" id="fill-body" style="background:#3ddc97"></div><div class="fill mind" id="fill-mind" style="background:#b48ee0"></div></div><span class="val" id="val-constitution"></span>';
    gauges.appendChild(conRow);
    box.appendChild(gauges);

    const mat = el("div", "stat-matrix");
    mat.id = "statMatrix";
    TILES.forEach(([k, short]) => {
      const t = el("div", "stat-tile");
      t.id = "tile-" + k;
      t.innerHTML = '<span class="k">' + short + '</span><span class="v" id="val-' + k + '"></span>';
      mat.appendChild(t);
    });
    box.appendChild(mat);

    const mslots = el("div", "manual-slots");
    mslots.id = "manualSlots";
    [0, 1, 2, 3].forEach(idx => {
      const s = el("div", "mslot");
      s.id = "mslot-" + idx;
      s.onclick = () => openBag("arts");
      mslots.appendChild(s);
    });
    box.appendChild(mslots);

    const inv = el("div");
    inv.id = "inv";
    box.appendChild(inv);

    const rumor = el("div");
    rumor.id = "rumorBar";
    box.appendChild(rumor);
  }

  function flash(k, v) {
    if (prev[k] !== undefined && prev[k] !== v) {
      const r = $((k === "hearts" || k === "qi" || k === "constitution") ? "row-" + k : "tile-" + k);
      if (r) {
        r.classList.remove("up", "down");
        void r.offsetWidth; // restart the animation
        r.classList.add(v > prev[k] ? "up" : "down");
      }
    }
    prev[k] = v;
  }

  function render() {
    const p = S.p, m = S.meta;
    $("name").textContent = p.name;
    const trap = p.realityTrap && p.realityTrap.active ? p.realityTrap : null;
    $("sub").textContent = "Age " + p.age + " / " + p.lifespan + " · " + realmLabel(p) + " · " + (trap && trap.clueKind === "root" ? "??? Root" : D.roots[p.root].name + " Root") + (p.bodyRestored ? " · Body Restored" : "");
    auraFor(p);
    soundFor(p);

    const pr = ST.powerRating(p), uiId = G.settings ? G.settings.currentTheme().id : "highfield";
    const hostWord = uiId === "fate" ? "MASTER" : uiId === "highfield" ? "OPERATOR" : "HOST";
    const sysHeadWord = uiId === "fate" ? "[ COMMAND · SPIRITUAL PARAMETERS ]" : uiId === "highfield" ? "// HIGHFIELD TELEMETRY MATRIX" : "[ SYSTEM · ATTRIBUTE MATRIX ]";
    const badgeWord = uiId === "fate" ? "RANK " : uiId === "highfield" ? "CLASS " : "TIER ";
    if ($("sysHostTag")) $("sysHostTag").textContent = hostWord;
    if ($("sysTitle")) $("sysTitle").textContent = sysHeadWord;
    const ls = G.lifestyles && G.lifestyles.enabled() ? G.lifestyles : null;
    const ld = ls && ls.tier(p) >= 1 ? ls.main(p) : null;
    $("meta").innerHTML = '<div class="tier-badge">' + badgeWord + pr.tier.tier + " · " + pr.tier.name.toUpperCase() + "</div>" +
      (ld ? ' <span class="ls-head-badge" id="lsHeadBadge" title="' + esc(ld.name + " (" + ls.tierName(p) + "): " + ld.tagline) + '">' + ld.icon + " " + esc(ld.name) + " · T" + ls.tier(p) + "</span>" : "") +
      "<br>Life #" + m.lives + " · Earned " + m.karma;
    if ($("lsHeadBadge")) $("lsHeadBadge").onclick = () => openBag("system");
    $("sysCapTag").textContent = "PWR " + ST.fmt(pr.score) + " · CAP " + (ST.isCosmic(p) ? "1000 COSMIC" : "949 MORTAL");

    // 1. Vital System Gauges (Hearts HP Band, Qi, Constitution T:B:M)
    const maxHp = ST.maxHearts(p), hpB = ST.hpBand(maxHp), hpPct = ST.hpPct(p);
    $("fill-hearts").style.width = hpPct + "%";
    $("val-hearts").textContent = ST.fmt(p.stats.health) + " / " + ST.fmt(maxHp) + " · B" + hpB.band;
    $("row-hearts").title = "Hearts (HP): " + ST.fmt(p.stats.health) + " / " + ST.fmt(maxHp) + " · Band " + hpB.band + ": " + hpB.name;
    flash("hearts", p.stats.health);

    const need = D.realms[p.realm].need;
    $("fill-qi").style.width = (need == null ? 100 : Math.min(100, (p.qi / need) * 100)) + "%";
    $("val-qi").textContent = need == null ? "MAX" : ST.fmt(p.qi) + " / " + ST.fmt(need);
    flash("qi", p.qi);

    const con = ST.constitution(p);
    $("fill-body").style.width = Math.min(50, (con.B / 2000) * 100) + "%";
    $("fill-mind").style.width = Math.min(50, (con.M / 2000) * 100) + "%";
    $("val-constitution").textContent = (con.omega ? "Ω" : "T:" + ST.fmt(con.T)) + " (B:" + ST.fmt(con.B) + " M:" + ST.fmt(con.M) + ")";
    $("row-constitution").title = "Constitution (T=B+M, max 2000): Total " + (con.omega ? "Ω" : ST.fmt(con.T)) + ", Body " + ST.fmt(con.B) + "/1000, Mind " + ST.fmt(con.M) + "/1000";
    flash("constitution", con.T);

    // 2. 12-Tile DWS Continuous Attribute Matrix (clean two-line tiles)
    TILES.forEach(([k, short]) => {
      const v = C.value(p, k), tile = $("tile-" + k);
      tile.classList.remove("good", "evil", "gold");
      let badge = "", valTxt = ST.fmt(v);
      if (k === "karma") {
        const hiddenKarma = trap && trap.clueKind === "karma";
        const band = K.band(p);
        tile.classList.add(band === "good" ? "good" : band === "evil" ? "evil" : "gold");
        badge = band === "good" ? "RIGHT" : band === "evil" ? "WICKED" : "NEU";
        valTxt = hiddenKarma ? "—" : ST.fmt(v);
        tile.title = "Karma: " + (hiddenKarma ? "Hidden" : ST.fmt(v) + " (" + BAND_NAME[band] + ")");
      } else if (k === "ruthlessness") {
        const det = C.value(p, "detachment");
        tile.classList.add(v >= 500 ? "evil" : "gold");
        badge = "D " + ST.fmt(det);
        tile.title = "Ruthlessness " + ST.fmt(v) + " (" + ST.ruthlessDesc(v) + ") · Detachment " + ST.fmt(det);
      } else {
        const t = ST.tier(v);
        if (t.tier >= 5 || t.tier === "Ω") tile.classList.add("gold");
        else if (t.tier >= 2) tile.classList.add("good");
        badge = t.tag;
        const base = typeof p.stats[k] === "number" ? p.stats[k] : null;
        const mod = base !== null ? ST.round1(v - base) : 0;
        tile.title = k.charAt(0).toUpperCase() + k.slice(1) + ": " + ST.fmt(v) + " (Tier " + t.tier + ": " + t.name + ")" + (mod ? " · Base " + ST.fmt(base) + ", mod " + (mod > 0 ? "+" : "") + ST.fmt(mod) : "");
      }
      tile.innerHTML = '<div class="tile-top"><span class="k">' + short + '</span><span class="t">' + badge + '</span></div><div class="v" id="val-' + k + '">' + valTxt + "</div>";
      flash(k, v);
    });

    // 3. Cultivation Manual Power Slots (replaces DWS Classes)
    const ms = ST.manualSlots(p);
    [
      ["1ST MANUAL", ms.first, ms.names[0], false],
      ["2ND MANUAL", ms.second, ms.names[1], false],
      ["3RD MANUAL", ms.third, ms.names[2], false],
      ["EXTRA", ms.extra, ms.extraCount ? ms.extraCount + " devoured" : "0 (cap 3)", true]
    ].forEach(([lbl, score, name, isExtra], idx) => {
      const slot = $("mslot-" + idx);
      slot.className = "mslot" + (isExtra && ms.extraCount ? " extra" : !score ? " empty" : "");
      slot.innerHTML = '<div class="ms-top"><span>' + lbl + "</span><span>" + ST.fmt(score) + '</span></div><div class="ms-nm">' + esc(name || "Empty slot") + "</div>";
      slot.title = name ? lbl + ": " + name + " (Power " + ST.fmt(score) + ")" : lbl + ": Open slot";
    });

    const inv = $("inv");
    inv.innerHTML = "";
    const info = el("span");
    info.innerHTML = "Gold: <b>" + (trap && trap.clueKind === "gold" ? "—" : p.gold) + "</b> · Sect: <b>" + esc(p.sect ? p.sect + " · " + X.rankName(p) : "None") + "</b>";
    inv.appendChild(info);
    const btns = el("span", "invbtns");
    const bagBtn = el("button", "", "🎒 Bag (" + I.total(p) + ")");
    bagBtn.onclick = () => openBag("bag");
    const artsBtn = el("button", "", "📜 Manuals (" + G.paths.count(p) + ")");
    artsBtn.onclick = () => openBag("arts");
    const sysOn = G.quests.enabled();
    const sysBtn = el("button", "sysbtn", "🖥 System" + ((p.quests || []).length ? " (" + p.quests.length + ")" : ""));
    sysBtn.onclick = () => openBag("system");
    if (sysOn) btns.appendChild(sysBtn);
    btns.appendChild(bagBtn);
    btns.appendChild(artsBtn);
    if (p.sect) {
      const sectBtn = el("button", "", "🏯 Sect");
      sectBtn.onclick = () => openBag("sect");
      btns.appendChild(sectBtn);
    }
    if (G.school && G.school.isActive(p)) {
      const schBtn = el("button", "", "🏫 School (" + G.school.gradeLetter(p.school.grade) + ")");
      schBtn.onclick = () => openBag("school");
      btns.appendChild(schBtn);
    }
    const karmaBtn = el("button", "", "☯ Karma" + (K.available(S.meta) > 0 ? " (" + K.available(S.meta) + ")" : ""));
    karmaBtn.onclick = () => openBag("karma");
    btns.appendChild(karmaBtn);
    if (hasFamily(p)) {
      const famBtn = el("button", "", "👪 Family");
      famBtn.onclick = () => openBag("family");
      btns.appendChild(famBtn);
    }
    const codexBtn = el("button", "", "📖 Codex");
    codexBtn.onclick = () => openBag("codex");
    btns.appendChild(codexBtn);
    inv.appendChild(btns);

    const rb = $("rumorBar");
    if (rb) {
      if (G.chronicle) G.chronicle.ensure(p);
      const r = p.rumor;
      rb.innerHTML = "";
      if (r && r.text) {
        const tagMap = { school: "ACADEMY", relations: "SOCIAL", sect: "SECT", market: "MARKET", life: "RUMOUR", world: "WORLD" };
        rb.appendChild(el("span", "rumor-tag", (tagMap[r.cat] || "DISPATCH") + " · YR " + (r.year ?? r.age ?? p.age)));
        rb.appendChild(el("span", "rumor-txt", r.text));
      }
    }

    const log = $("log");
    log.innerHTML = "";
    const nameIndex = buildNameIndex(p);
    let newestUnseen = null;
    p.log.forEach(e => {
      if (e && e.replay && !e.seen) {
        e.seen = true;
        newestUnseen = e.replay;
      }
    });
    p.log.slice(-150).forEach(e => {
      const d = el("div", "entry " + e.cls);
      d.appendChild(el("span", "age", "Age " + e.age));
      linkify(d, e.text, nameIndex);
      if (e.fx) d.appendChild(el("span", "fx", e.fx));
      if (e.report || e.replay) {
        const tools = el("div", "log-tools");
        if (e.report) {
          const det = document.createElement("details");
          det.className = "report";
          det.appendChild(el("summary", "", "Battle report"));
          e.report.forEach(t => det.appendChild(el("div", "", t)));
          tools.appendChild(det);
        }
        if (e.replay && G.scene) {
          const rbBtn = button("🎬 Replay", () => G.scene.play(e.replay));
          rbBtn.className = "replay-btn";
          tools.appendChild(rbBtn);
        }
        d.appendChild(tools);
      }
      log.appendChild(d);
    });
    log.scrollTop = log.scrollHeight;
    renderActions();
    if (newestUnseen && G.scene && G.settings.get("battleAnim") !== false && !G.scene.reducedMotion()) {
      G.scene.play(newestUnseen);
    }
    // The engine knows nothing about the page, so the UI opens the death screen
    // the first time it draws a dead character (including after a reload or import).
    if (!p.alive && deathShownFor !== p) { deathShownFor = p; G.audio.play("death"); showDeath(); }
  }

  // The character's name glows in a colour that deepens with their realm.
  const AURA = ["#c9c9c9", "#9fe3c4", "#3ddc97", "#7fd7ff", "#6fa8ff", "#b48ee0", "#e58bd6", "#ff9d6b", "#ffcf5a", "#fff0a8", "#ffffff", "#b8f7ff"];
  function auraFor(p) {
    const c = AURA[Math.min(p.realm, AURA.length - 1)], n = $("name");
    n.style.color = p.realm === 0 ? "var(--gold)" : c;
    n.style.textShadow = p.realm === 0 ? "none" : "0 0 " + (4 + p.realm * 2) + "px " + c;
  }

  // Play a sound for what just happened in the log (not for old entries after a reload).
  let soundLife = null, soundLen = 0;
  function soundFor(p) {
    if (soundLife !== p) { soundLife = p; soundLen = p.log.length; return; }
    const fresh = p.log.slice(soundLen);
    soundLen = p.log.length;
    if (!fresh.length) return;
    const has = f => fresh.some(f);
    G.audio.play(has(e => e.text.startsWith("BREAKTHROUGH")) ? "breakthrough" : has(e => e.text.startsWith("🏆")) ? "achievement" :
      has(e => /PROMOTED/.test(e.text)) ? "promote" : has(e => e.cls === "bad") ? "bad" : has(e => e.cls === "good") ? "good" : has(e => e.cls === "event") ? "event" : "");
  }

  // "Golden Core (Middle)": how far through the realm your qi is.
  function realmLabel(p) {
    const r = D.realms[p.realm];
    if (r.need == null) return r.name;
    const f = p.qi / r.need;
    return r.name + " (" + (f >= 1 ? "Peak" : f >= 2 / 3 ? "Late" : f >= 1 / 3 ? "Middle" : "Early") + ")";
  }

  function addBtn(parent, text, fn, cls, disabled) {
    const b = el("button", cls || "", text);
    if (disabled) b.disabled = true;
    else b.onclick = fn;
    parent.appendChild(b);
    return b;
  }

  const act = fn => () => { fn(); render(); };


  function renderActions() {
    const p = S.p, a = $("actions");
    a.innerHTML = "";
    if (!p.alive) {
      addBtn(a, "View Summary", showDeath);
      addBtn(a, "Reincarnate", () => reincarnate(), "primary");
      return;
    }
    if (p.pending === "__tame__" && p.tameOffer) {
      const o = p.tameOffer;
      a.appendChild(el("div", "prompt", "Beast Tamer: " + o.name + " (" + D.realms[o.realm].name + ")"));
      a.appendChild(el("div", "ds", o.reason + " Contract it as your overworld soldier (" + p.tamedBeasts.length + "/" + G.paths.maxBeasts(p) + ")?"));
      addBtn(a, "🐾 Bind & Contract as Soldier", act(E.tameAccept), "gold");
      addBtn(a, "⚔ Fight it instead", act(E.tameDecline), "choice");
      return;
    }
    if (p.pending === "__snatch__" && p.snatchOffer) {
      const o = p.snatchOffer, SA = G.soulArts;
      a.appendChild(el("div", "prompt", "Borrowed Skin: " + o.name + " lies broken before you (" + D.realms[o.realm].name + ", age " + o.age + ")"));
      a.appendChild(el("div", "ds", "Take over this body and this life? Success " + Math.round(o.chance * 100) + "%. You keep " + Math.round(SA.snatchQiKeep(p) * 100) + "% of your qi, your old body is discarded, and your family and friends will not know your new face. You can only ever wear one stolen body."));
      addBtn(a, "🎭 Seize the body", act(E.snatchAccept), "gold");
      addBtn(a, "Let them go", act(E.snatchDecline), "choice");
      return;
    }
    if (p.pending === "__hosted__" && G.soulArts.hosted(p)) {
      const hs = G.soulArts.hostStatus(p), h = hs.h;
      a.appendChild(el("div", "prompt", "Riding inside " + h.name + " (age " + h.age + ", " + D.realms[h.realm].name + ") · year " + h.years));
      a.appendChild(el("div", "ds", "You cannot steer them. Each year you drain their qi and health into reconstruction essence " + Math.round(hs.frac * 100) + "% ready. Their vigor: " + Math.max(0, Math.round(h.vigor)) + "%."));
      addBtn(a, "👁 Spectate another year", act(E.hostSpectate), "primary");
      addBtn(a, (hs.ready ? "🧬 Drop " : "⚠ Drop early: ") + h.name + " and rebuild my body (" + Math.round(hs.chance * 100) + "%)", act(E.hostDrop), hs.ready ? "gold" : "choice");
      return;
    }
    if (p.pending === "__illusion__" && p.realityTrap) {
      a.appendChild(el("div", "prompt", "Something about this world is wrong. Which detail is missing?"));
      addBtn(a, "My Spiritual Root is missing from my status", act(() => E.solveIllusion("root")), "choice");
      addBtn(a, "My Karma value has vanished", act(() => E.solveIllusion("karma")), "choice");
      addBtn(a, "My Gold count disappeared", act(() => E.solveIllusion("gold")), "choice");
      return;
    }
    if (p.pending === G.raids.PENDING && p.raid) {
      const rc = G.raids.current(p), nm = rc.d.name;
      a.appendChild(el("div", "prompt", (rc.d.world ? "Another world: " : "Raid: ") + nm + " · floor " + (p.raid.floor + 1) + " of " + rc.total));
      a.appendChild(el("div", "ds", rc.d.rule || rc.d.intro));
      a.appendChild(el("div", "ds term", "Loot so far: " + rc.loot + " (lost if you fall)"));
      a.appendChild(el("div", "ds", (rc.next === "boss" ? "The master of this place waits." : "The passage continues.") + " Hearts " + ST.fmt(p.stats.health) + " / " + ST.fmt(ST.maxHearts(p)) + "."));
      addBtn(a, p.raid.floor + 1 >= rc.total ? "⚔ Face the master" : "➡ Press on", act(E.raidPress), "gold");
      addBtn(a, "🏃 Retreat with the loot", act(E.raidRetreat), "choice");
      return;
    }
    if (p.pending === "__manuals__" && p.manualOffer) {
      const multi = p.manualOffer.length > 1;
      const head = !multi && p.manualOffer[0].source ? p.manualOffer[0].source : "A cultivation manual is offered to you.";
      a.appendChild(el("div", "prompt", head + " (" + G.paths.realCount(p) + " of " + D.paths.config.maxPaths + " places used — manuals cannot be removed)"));
      p.manualOffer.forEach((o, i) => {
        const d = o.custom || G.paths.def(o.id), box = el("div", "offer standard");
        const kindTag = o.custom ? "written for you" : (d.kind === "base" ? "great manual · " : "lesser manual · ") + G.paths.gradeName(d) + (d.type ? " · " + G.paths.typeName(d.type) : "") + (d.element ? " · " + d.element : "");
        box.appendChild(el("div", "nm", d.name + " · " + kindTag));
        box.appendChild(el("div", "ds", d.desc));
        let fx = I.modText(d.mods, 1);
        if (d.element) fx += D.roots[p.root].name === d.element ? " (matches your root)" : " (weaker: not your root)";
        box.appendChild(el("div", "ds term", fx));
        addBtn(box, "Accept this manual", act(() => E.takeManual(i)), "choice");
        a.appendChild(box);
      });
      addBtn(a, multi ? "Refuse all — keep my slot free" : "Refuse — keep my slot free", act(E.declineManuals), "choice");
      return;
    }
    if (p.pending === G.tournament.PENDING) {
      a.appendChild(el("div", "prompt", "The recruiters make their offers"));
      p.offers.forEach((o, i) => {
        const box = el("div", "offer " + o.tier);
        box.appendChild(el("div", "nm", o.sect + " · " + o.tier + " contract"));
        box.appendChild(el("div", "ds", G.sects.def(o.sect).desc));
        if (o.reasons && o.reasons.length) box.appendChild(el("div", "ds", "They noticed: " + o.reasons.join(", ") + "."));
        o.terms.lines.forEach(l => box.appendChild(el("div", "ds term", "• " + l)));
        addBtn(box, "Sign with the " + o.sect, act(() => E.acceptOffer(i)), "choice");
        a.appendChild(box);
      });
      addBtn(a, "Decline them all", act(E.declineOffers), "choice");
      return;
    }
    if (p.pending) {
      const ev = E.eventById(p.pending);
      a.appendChild(el("div", "prompt", "What do you do?"));
      const ls = G.lifestyles && G.lifestyles.enabled() ? G.lifestyles : null;
      const fits = ls ? ls.eventFits(p, ev) : [];
      const formed = ls && ls.tier(p) >= 1;
      ev.choices.forEach((c, i) => {
        const b = addBtn(a, G.people.fill(p, c.label), act(() => E.choose(i)), "choice", !C.testAll(p, c.if));
        const f = fits[i];
        if (formed && f && f.fit) {
          b.classList.add(f.aligned ? "ls-aligned" : "ls-opposed");
          const mk = el("span", "ls-cmark " + (f.aligned ? "aligned" : "opposed"), f.aligned ? "✦ Aligned" : "⚡ Against grain");
          b.appendChild(mk);
          b.title = f.aligned
            ? "Aligned with your lifestyle (+success chance and gains)"
            : "Against your lifestyle (harder odds / Heart Knot cost; higher gamble reward if a risk check succeeds)";
        }
      });
      return;
    }
    if (E.isBreakthroughReady(p)) {
      const pill = E.bestPill(p);
      const risky = E.breakthroughIsRisky(p);
      addBtn(a, "⚡ Attempt Breakthrough (" + Math.round(E.breakChance(p) * 100) + "%)" + (pill ? " + pill" : "") + (risky ? " ⚠ low health, failure could be fatal" : ""), act(E.breakthrough), "gold");
    }
    const row = el("div", "btnrow");
    const noArt = !G.paths.hasMethod(p);
    addBtn(row, p.duty ? "On sect duty" : p.meditated ? "Meditated" : noArt ? "🧘 No manual" : "🧘 Meditate", act(E.meditate), "", p.meditated || p.age < 3 || noArt);
    addBtn(row, "🏔 Seclude 10 yrs", act(() => E.seclude(10)), "", !E.canSeclude(p));
    a.appendChild(row);
    if (p.sect) {
      if (p.contract) a.appendChild(el("div", "note", "Contract (" + p.contract.tier + "): " + p.contract.lines.join("; ")));
      const pr = X.promotion(p);
      addBtn(a, pr && pr.ready ? "🎖 Promotion trial available · " + pr.next.name : "📋 Sect Missions", () => openBag("sect"), pr && pr.ready ? "gold" : "");
    }
    if (p.children.length && p.age >= 30) addBtn(a, "👪 Retire and pass on the legacy", () => { if (confirm("Retire from the world? Your life ends here and one of your children continues the bloodline, with your best equipment as an heirloom.")) { E.retire(); render(); } });
    if (p.realityTrap && p.realityTrap.active) addBtn(a, "👁 Inspect surroundings (something feels missing...)", act(E.inspectReality), "choice");
    addBtn(a, X.dutyUndone(p) ? "Age Up ▶ (duty undone)" : "Age Up ▶", act(E.ageUp), "primary");
  }

  /* ---------- bag and market ---------- */
  function openBag(tab) {
    inspected = null;
    bagTab = tab || "bag";
    $("bag").classList.remove("hidden");
    renderBag();
  }
  function closeBag() { inspected = null; $("bag").classList.add("hidden"); }
  const bagAct = fn => () => { fn(); renderBag(); render(); };

  function itemRow(d, count, buttons) {
    const row = el("div", "irow");
    const info = el("div", "info");
    const nm = el("div", "nm", d.name);
    if (count > 1) nm.appendChild(el("i", "", "×" + count));
    info.appendChild(nm);
    info.appendChild(el("div", "ds", d.desc));
    row.appendChild(info);
    buttons.forEach(b => row.appendChild(b));
    return row;
  }
  function button(text, fn, disabled) {
    const b = el("button", "", text);
    if (disabled) b.disabled = true; else b.onclick = fn;
    return b;
  }

  function renderBag() {
    const p = S.p, card = $("bagCard");
    card.innerHTML = "";
    if (bagTab === "sect" && !p.sect) bagTab = "bag";
    if (bagTab === "school" && !(G.school && G.school.isActive(p))) bagTab = "bag";
    if (bagTab === "system" && !G.quests.enabled()) bagTab = "bag";
    
    const tabs = el("div", "tabs");
    [...(G.quests.enabled() ? [["system", "🖥 System"]] : []), ["bag", "🎒 Bag"], ["arts", "📜 Manuals"], ["school", "🏫 School"], ["sect", "🏯 Sect"], ["family", "👪 People"], ["act", "🧭 Do"], ["karma", "☯ Karma"], ["feats", "🏆 Feats"], ["market", "🏮 Market"], ["codex", "📖 Codex"]].filter(t => (t[0] !== "sect" || p.sect) && (t[0] !== "school" || (G.school && G.school.isActive(p)))).forEach(([id, label]) => {
      const b = el("button", !inspected && bagTab === id ? "active" : "", label);
      b.onclick = () => { inspected = null; bagTab = id; renderBag(); };
      tabs.appendChild(b);
    });
    const x = el("button", "close", "✕");
    x.onclick = closeBag;
    tabs.appendChild(x);
    card.appendChild(tabs);

    if (inspected) {
      renderDossier(card, p);
      return;
    }

    if (bagTab === "system") {
      renderSystem(card, p);
    } else if (bagTab === "school") {
      renderSchool(card, p);
    } else if (bagTab === "codex") {
      renderCodex(card, p);
    } else if (bagTab === "bag") {
      card.appendChild(el("h3", "", "Equipment"));
      const hb = el("div", "btnrow");
      hb.appendChild(button("⚙ Equip best", bagAct(E.equipBest)));
      card.appendChild(hb);
      I.SLOTS.forEach(slot => {
        const id = p.equip[slot], d = id && I.def(id);
        const row = el("div", "irow");
        row.appendChild(el("span", "slot", slot));
        const info = el("div", "info");
        const lv = d ? I.refineLevel(p, id) : 0;
        info.appendChild(el("div", "nm", d ? d.name + (lv ? " +" + lv : "") : "(empty)"));
        if (d) {
          info.appendChild(el("div", "ds", d.desc + (lv ? " Refined: effects ×" + I.refineMult(p, id).toFixed(2) + "." : "") + (d.set ? " (" + D.balance.equipment.sets[d.set].name + " set)" : "")));
          if (lv < D.balance.equipment.refine.max) row.appendChild(button("Refine " + I.refineCost(p, id) + "g (" + Math.round(I.refineChance(p, id) * 100) + "%)", bagAct(() => E.refineItem(id)), p.gold < I.refineCost(p, id)));
          row.appendChild(button("Remove", bagAct(() => E.unequipSlot(slot))));
        }
        row.insertBefore(info, row.children[1] || null);
        card.appendChild(row);
      });
      const sb = I.setBonus(p);
      sb.sets.forEach(s => card.appendChild(el("div", "note", "✦ " + s.name + " " + s.n + "/" + s.total + (s.bonus ? ": " + I.modText(s.bonus) : ": wear 2 pieces for a bonus"))));

      card.appendChild(el("h3", "", "Items"));
      // Worn gear is already shown under Equipment, so only list spares here.
      const owned = Object.keys(p.inv).map(I.def).filter(Boolean)
        .filter(d => !(d.type === "equipment" && p.equip[d.slot] === d.id && p.inv[d.id] === 1))
        .sort((a, b) => (a.type === b.type ? 0 : a.type === "consumable" ? -1 : 1));
      if (!owned.length) card.appendChild(el("div", "note", "Your bag is empty. Find items in events, or buy some at the market."));
      owned.forEach(d => {
        const btns = [];
        if (d.type === "consumable" && d.use) btns.push(button("Use", bagAct(() => E.useItem(d.id))));
        else if (d.type === "consumable") btns.push(el("span", "note", d.onBreakthrough ? "Auto" : "For events"));
        else {
          const worn = p.equip[d.slot] === d.id;
          btns.push(button(worn ? "Worn" : "Equip", bagAct(() => E.equipItem(d.id)), worn));
          if (!(p.equip[d.slot] === d.id && p.inv[d.id] === 1)) btns.push(button("Sell · " + I.sellPrice(p, d) + "g", bagAct(() => E.sellItem(d.id))));
        }
        const row = itemRow(d, p.inv[d.id], btns);
        if (d.type === "equipment" && p.equip[d.slot] !== d.id) {
          const cur = p.equip[d.slot], diff = Math.round(I.rating(p, d.id) - (cur ? I.rating(p, cur) : 0));
          row.querySelector(".info").appendChild(el("div", "ds term", (cur ? "Compared with your " + I.def(cur).name + ": " : "Slot is empty: ") + (diff > 0 ? "better (+" + diff + ")" : diff < 0 ? "worse (" + diff + ")" : "about equal")));
        }
        card.appendChild(row);
      });
      const bonus = I.mod(p, "power");
      if (bonus) card.appendChild(el("div", "note", "Fighting power from equipment: +" + bonus));
    } else if (bagTab === "arts") {
      renderArts(card, p);
    } else if (bagTab === "sect") {
      renderSect(card, p);
    } else if (bagTab === "family") {
      renderFamily(card, p);
    } else if (bagTab === "act") {
      renderActivities(card, p);
    } else if (bagTab === "karma") {
      renderKarma(card, p);
    } else if (bagTab === "feats") {
      renderFeats(card, p);
    } else {
      card.appendChild(el("div", "note", "Gold: " + p.gold + (p.pending ? " · Finish what you are doing before shopping." : "")));
      card.appendChild(el("h3", "", "Goods"));
      I.all().filter(d => d.price).sort((a, b) => a.price - b.price).forEach(d => {
        const owned = d.type === "equipment" && I.count(p, d.id) > 0;
        const locked = p.realm < (d.minRealm || 0);
        const pr = I.buyPrice(p, d);
        const label = owned ? "Owned" : locked ? "Locked" : "Buy · " + pr + "g";
        const row = itemRow(d, 0, [button(label, bagAct(() => E.buyItem(d.id)), owned || !E.canBuy(p, d))]);
        if (locked) row.querySelector(".info").appendChild(el("div", "ds", "Requires the " + D.realms[d.minRealm].name + " realm"));
        card.appendChild(row);
      });
      card.appendChild(el("h3", "", "Cultivation manuals"));
      card.appendChild(el("div", "note", "Great manuals are sold at ruinous prices, only to cultivators. You may follow at most " + D.paths.config.maxPaths + " in a lifetime, so think before you buy."));
      D.paths.paths.filter(d => d.kind === "base" && d.grade <= D.paths.config.shopMaxGrade && (!d.talent || G.talents.has(p, d.talent))).sort((a, b) => a.price - b.price).forEach(d => {
        const has = PA_has(p, d.id), pr = G.lifestyles ? G.lifestyles.buyPrice(p, d.price) : d.price, label = has ? "Followed" : p.realm < 1 ? "Cultivators only" : "Buy · " + pr + "g";
        const row = el("div", "irow"), info = el("div", "info");
        info.appendChild(el("div", "nm", d.name)).appendChild(el("i", "", " · " + D.paths.config.grades[d.grade - 1] + " · " + (d.ethos ? D.paths.ethos[d.ethos].name : "")));
        info.appendChild(el("div", "ds", d.desc));
        row.appendChild(info);
        row.appendChild(button(label, () => { if (!confirm("Accept " + d.name + " for " + pr + " gold? Cultivation manuals cannot be removed (" + G.paths.realCount(p) + " of " + D.paths.config.maxPaths + " places used).")) return; E.buyPath(d.id); renderBag(); render(); }, has || !E.canBuyPath(p, d.id)));
        card.appendChild(row);
      });
      card.appendChild(el("h3", "", "Common manuals"));
      const cultivator = p.realm >= 1 || G.paths.count(p) > 0;
      if (!cultivator) card.appendChild(el("div", "note", "Nobody sells cultivation manuals to a mortal. You would have to be introduced, or find one."));
      else card.appendChild(el("div", "note", "Only common manuals are sold. Better ones are found in the world, and the best ones choose who follows them. They count toward the " + D.paths.config.maxPaths + " you may follow in a lifetime."));
      G.paths.methods().filter(d => d.price && cultivator && (!d.talent || G.talents.has(p, d.talent))).sort((a, b) => a.price - b.price).forEach(d => {
        const locked = p.realm < (d.minRealm || 0), has = PA_has(p, d.id), pr = G.lifestyles ? G.lifestyles.buyPrice(p, d.price) : d.price;
        const label = has ? "Followed" : locked ? "Locked" : "Buy · " + pr + "g";
        card.appendChild(methodRow(p, d, button(label, () => { if (!confirm("Accept " + d.name + " for " + pr + " gold? Cultivation manuals cannot be removed (" + G.paths.realCount(p) + " of " + D.paths.config.maxPaths + " places used).")) return; E.buyPath(d.id); renderBag(); render(); }, has || locked || !E.canBuyPath(p, d.id))));
      });
    }
  }

  /* ---------- the System (manhwa-style status window) ---------- */
  function sysBar(label, value, max, color) {
    const r = el("div", "sysbar");
    r.innerHTML = "<span>" + label + '</span><div class="bar"><div class="fill" style="width:' + Math.max(0, Math.min(100, max ? value / max * 100 : 0)) + "%;background:" + color + '"></div></div><b>' + ST.fmt(value) + (max ? " / " + ST.fmt(max) : "") + "</b>";
    return r;
  }
  function sysRow(label, val, note) {
    const d = el("div", "syskv");
    d.innerHTML = '<div class="syskv-top"><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>" + (note ? '<div class="syskv-sub">' + esc(note) + "</div>" : "");
    return d;
  }
  function renderSystem(card, p) {
    const C = G.cond, wrap = el("div", "syswin");
    const maxHp = ST.maxHearts(p), hpB = ST.hpBand(maxHp), con = ST.constitution(p), pr = ST.powerRating(p), ms = ST.manualSlots(p);
    wrap.appendChild(el("div", "systitle", "[ STATUS WINDOW ]"));
    wrap.appendChild(el("div", "sysname", p.name));
    wrap.appendChild(el("div", "sysline", "Age " + p.age + " / " + p.lifespan + " · " + realmLabel(p) + " · " + D.roots[p.root].name + " Root"));
    wrap.appendChild(el("div", "sysline", "Power Rating " + ST.fmt(pr.score) + " · Tier " + pr.tier.tier + " (" + pr.tier.name + ") · Cap " + (ST.isCosmic(p) ? "1000 (Cosmic)" : "949 (Mortal)")));
    wrap.appendChild(sysBar("HEARTS", p.stats.health, maxHp, "#e5645a"));
    wrap.appendChild(el("div", "sysline", "HP Band " + hpB.band + ": " + hpB.name + " · Constitution T:" + (con.omega ? "Ω" : ST.fmt(con.T)) + " (B:" + ST.fmt(con.B) + " / M:" + ST.fmt(con.M) + ")"));
    wrap.appendChild(sysBar("BODY (B)", con.B, 1000, "#3ddc97"));
    wrap.appendChild(sysBar("MIND (M)", con.M, 1000, "#b48ee0"));
    const need = D.realms[p.realm].need;
    if (need != null) wrap.appendChild(sysBar("QI", p.qi, need, "#6fd7ff"));
    wrap.appendChild(sysBar("KARMA", Math.max(0, p.stats.karma), Math.max(100, p.stats.karma), "#3ddc97"));
    if (p.toxin) wrap.appendChild(sysBar("TOXIN", p.toxin, 100, p.toxin >= 70 ? "#ff4d4d" : "#b0c24a"));

    wrap.appendChild(el("div", "systitle sub", "[ ATTRIBUTES ]"));
    const grid = el("div", "sysgrid");
    [
      ["Intelligence", C.value(p, "intelligence")],
      ["Luck", C.value(p, "luck")],
      ["Looks", C.value(p, "looks")],
      ["Social", C.value(p, "social")],
      ["Charisma", C.value(p, "charisma")],
      ["River", C.value(p, "river")],
      ["Steel", C.value(p, "steel")],
      ["Wealth", C.value(p, "wealth")],
      ["Influence", C.value(p, "influence")],
      ["Proficiency", C.value(p, "proficiency")]
    ].forEach(([lbl, v]) => {
      const t = ST.tier(v);
      grid.appendChild(sysRow(lbl, ST.fmt(v), t.tag + " · " + t.name));
    });
    const ruth = C.value(p, "ruthlessness"), det = C.value(p, "detachment");
    grid.appendChild(sysRow("Ruthlessness", ST.fmt(ruth), ST.ruthlessDesc(ruth)));
    grid.appendChild(sysRow("Detachment", "D " + ST.fmt(det), ST.tier(det).tag + " · " + ST.tier(det).name));
    wrap.appendChild(grid);

    wrap.appendChild(el("div", "systitle sub", "[ MANUAL POWER SLOTS ]"));
    const mgrid = el("div", "sysgrid");
    mgrid.appendChild(sysRow("1st Manual", ST.fmt(ms.first), ms.names[0] || "Empty"));
    mgrid.appendChild(sysRow("2nd Manual", ST.fmt(ms.second), ms.names[1] || "Empty"));
    mgrid.appendChild(sysRow("3rd Manual", ST.fmt(ms.third), ms.names[2] || "Empty"));
    mgrid.appendChild(sysRow("Extra Manuals", ST.fmt(ms.extra), ms.extraCount ? ms.extraCount + " devoured" : "0 (baseline cap 3)"));
    wrap.appendChild(mgrid);

    wrap.appendChild(el("div", "sysline", "Gold " + p.gold + " · Battles won " + (p.wins || 0) + (p.sect ? " · " + p.sect + ", " + X.rankName(p) : "") + (p.bodyRestored ? " · Body Restored" : "")));

    if (G.lifestyles && G.lifestyles.enabled()) {
      const ls = G.lifestyles, st = ls.ensure(p), ld = ls.main(p), lt = ls.tier(p);
      const th = (D.balance.lifestyle && D.balance.lifestyle.thresholds) || [0, 5.8, 11.5, 18.0];
      wrap.appendChild(el("div", "systitle sub", "[ LIFESTYLE IDENTITY ]"));
      const lsCard = el("div", "ls-panel");
      if (ld && lt >= 1) {
        const hdr = el("div", "ls-hdr");
        hdr.innerHTML = '<span class="ls-main-nm">' + ld.icon + " " + esc(ld.name) + '</span><span class="ls-tier-pill">Tier ' + lt + " · " + esc(ls.tierName(p)) + "</span>";
        lsCard.appendChild(hdr);
        lsCard.appendChild(el("div", "ls-tagl", ld.tagline));
      } else {
        const hdr = el("div", "ls-hdr");
        hdr.innerHTML = '<span class="ls-main-nm">⚖ Unformed</span><span class="ls-tier-pill">Tier 0 · Threshold ' + ST.fmt(th[1]) + "</span>";
        lsCard.appendChild(hdr);
        lsCard.appendChild(el("div", "ls-tagl", "No fixed identity has crystallized yet; choices and habits shape your lean."));
      }

      const top3 = ls.topLeans(p, 3);
      if (top3.length) {
        const bars = el("div", "ls-bars");
        const nextGoal = th[Math.min(3, lt + 1)] || th[3];
        const barMax = Math.max(nextGoal, top3[0].score, 1);
        top3.forEach(item => {
          const row = el("div", "ls-lean-row" + (ld && item.id === ld.id ? " active" : ""));
          const pct = Math.max(3, Math.min(100, (item.score / barMax) * 100));
          row.innerHTML = '<span class="ls-lnm">' + item.def.icon + " " + esc(item.def.name) + '</span>' +
            '<div class="ls-lbar"><div class="ls-lfill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
            '<b class="ls-lval">' + ST.fmt(item.score) + " / " + ST.fmt(nextGoal) + "</b>";
          bars.appendChild(row);
        });
        lsCard.appendChild(bars);
      }

      if (ld && lt >= 1) {
        const pk = ld.perks && ld.perks[String(lt)] ? ld.perks[String(lt)] : {};
        const rew = [];
        if (pk.mods && Object.keys(pk.mods).length) rew.push(I.modText(pk.mods));
        if (pk.special) {
          const sp = pk.special;
          if (sp.shopDiscount) rew.push("Shop -" + Math.round(sp.shopDiscount * 100) + "%");
          if (sp.sellMult) rew.push("Sell +" + Math.round(sp.sellMult * 100) + "%");
          if (sp.goldToPower) rew.push("Gold-to-Power (capped)");
          if (sp.seclusionMult) rew.push("Seclusion +" + Math.round(sp.seclusionMult * 100) + "%");
          if (sp.meritMult) rew.push("Sect Merit +" + Math.round(sp.meritMult * 100) + "%");
          if (sp.masteryMult) rew.push("Manual Mastery +" + Math.round(sp.masteryMult * 100) + "%");
          if (sp.refineBonus) rew.push("Refine +" + Math.round(sp.refineBonus * 100) + "%");
          if (sp.beastPower) rew.push("Beast Soldiers +" + Math.round(sp.beastPower * 100) + "%");
          if (sp.tameBonus) rew.push("Tame +" + Math.round(sp.tameBonus * 100) + "%");
          if (sp.estateYieldMult) rew.push("Estate +" + Math.round(sp.estateYieldMult * 100) + "%");
          if (sp.breakFailReduce) rew.push("Breakthrough Fail Dmg -" + Math.round(sp.breakFailReduce * 100) + "%");
          if (sp.higherFoePower) rew.push("Vs Stronger Foes +" + Math.round(sp.higherFoePower * 100) + "%");
          if (sp.bullyPower) rew.push("Vs Bullies/Bandits +" + Math.round(sp.bullyPower * 100) + "%");
          if (sp.rivalPower) rew.push("Vs Rivals +" + Math.round(sp.rivalPower * 100) + "%");
          if (sp.combatLootMult) rew.push("Combat Loot +" + Math.round(sp.combatLootMult * 100) + "%");
          if (sp.toxReduce) rew.push("Pill Toxin -" + Math.round(sp.toxReduce * 100) + "%");
          if (sp.auditionFlat) rew.push("Sect Audition +" + Math.round(sp.auditionFlat * 100) + "%");
        }
        if (pk.riders && pk.riders.length) rew.push("Battle Riders: " + pk.riders.join(", "));
        const dMult = Math.round((1 + ((ld.defianceMult || 1.4) - 1) * (lt / 3)) * 100) / 100;
        rew.push("Defiance Gamble: x" + dMult);
        lsCard.appendChild(el("div", "ls-rule good", "Rewards: " + rew.join(" · ")));
        if (ld.penalties && ld.penalties.summary) {
          lsCard.appendChild(el("div", "ls-rule bad", "Penalties: " + ld.penalties.summary));
        }
      }

      if (st.shifts && st.shifts.length) {
        const shTxt = st.shifts.slice(-4).reverse().map(x => {
          const d = ls.def(x.id);
          return "Age " + x.age + " (" + x.reason + ") → " + (d ? d.name : x.id) + " +" + x.delta;
        }).join(" · ");
        lsCard.appendChild(el("div", "ls-shifts", "Recent shifts: " + shTxt));
      }
      wrap.appendChild(lsCard);
    }

    card.appendChild(wrap);

    const sec = t => card.appendChild(el("div", "systitle sub", "[ " + t + " ]"));
    sec("TALENTS");
    if (!(p.talents || []).length) card.appendChild(el("div", "note", "No special talent. Ordinary, for now."));
    (p.talents || []).forEach(id => {
      const t = G.talents.def(id); if (!t) return;
      const row = el("div", "irow"), info = el("div", "info");
      info.appendChild(el("div", "nm", t.name)).appendChild(el("i", "", " · " + G.talents.RARITY[t.rarity]));
      info.appendChild(el("div", "ds", t.desc));
      row.appendChild(info); card.appendChild(row);
    });

    sec("STATUS EFFECTS");
    const sl = G.status.list(p);
    if (!sl.length) card.appendChild(el("div", "note", "You are in good condition."));
    sl.forEach(s => {
      const row = el("div", "irow status sev" + s.d.sev), info = el("div", "info");
      info.appendChild(el("div", "nm", s.d.name)).appendChild(el("i", "", " · " + ["", "mild", "serious", "severe"][s.d.sev] + " · since age " + s.since));
      info.appendChild(el("div", "ds", s.d.desc + " (" + I.modText(s.d.mods) + (s.d.yearly.health ? ", " + s.d.yearly.health + " health a year" : "") + (s.d.yearly.lifespan ? ", " + s.d.yearly.lifespan + " lifespan a year" : "") + ")"));
      const ops = G.status.options(p, s.id);
      if (!ops.length) info.appendChild(el("div", "ds", s.d.natural > 0.1 ? "No cure needed. It should fade with rest." : "Nothing you have or can reach will cure this. Seek a cure: " + [].concat(s.d.cure.items.slice(0, 2).map(i => I.def(i).name), s.d.cure.services.map(v => D.status.config.services[v].label)).join(", ") + "."));
      row.appendChild(info); card.appendChild(row);
      ops.forEach((o, i) => { const r = el("div", "irow"); r.appendChild(el("div", "info", o.label)); r.appendChild(button(o.free ? "Purge" : "Cure", bagAct(() => E.cureStatus(s.id, i)), o.ok === false)); card.appendChild(r); });
    });

    sec("CULTIVATION MANUALS");
    if (!G.paths.count(p)) card.appendChild(el("div", "note", "No manual yet. " + p.pathsEver + "/" + D.paths.config.maxPaths + " taken up this life."));
    G.paths.held(p).forEach(e => {
      const d = G.paths.def(e.id), row = el("div", "irow"), info = el("div", "info");
      info.appendChild(el("div", "nm", d.name)).appendChild(el("i", "", " · " + G.paths.tierName(e.tier) + " · " + e.years + " yrs" + (e.pending.length ? " · skills to choose!" : "")));
      info.appendChild(el("div", "ds", e.picks.map(id => G.paths.skill(id).name).join(", ") || "No skills chosen yet."));
      row.appendChild(info); card.appendChild(row);
    });
    if (p.ethos && p.ethos.length) card.appendChild(el("div", "note", "Nature: " + p.ethos.map(k => D.paths.ethos[k].name).join(", ")));

    sec("SKILLS");
    const sk = G.paths.battleDefs(p);
    if (!sk.length) card.appendChild(el("div", "note", "No skills learned. Follow a cultivation manual."));
    sk.forEach(b => {
      const d = b.def, off = (p.skillOff || []).includes(d.id);
      const row = el("div", "irow" + (off ? "" : " worn")), info = el("div", "info");
      info.appendChild(el("div", "nm", d.name)).appendChild(el("i", "", off ? " · kept out of battle" : " · active"));
      info.appendChild(el("div", "ds", (T_NAMES[d.type] || d.type) + " · " + d.sub));
      row.appendChild(info); card.appendChild(row);
    });
    card.appendChild(el("div", "note", "Battles are fought automatically with the skills of the manuals and paths you follow."));

    sec("QUESTS");
    const act = p.quests || [];
    if (!act.length) card.appendChild(el("div", "note", "No active quests. The System will assign one in time."));
    act.forEach(a => {
      const q = G.quests.def(a.id); if (!q) return;
      const row = el("div", "irow"), info = el("div", "info");
      info.appendChild(el("div", "nm", q.name)).appendChild(el("i", "", " · by age " + a.deadline));
      info.appendChild(el("div", "ds", q.desc));
      G.quests.progress(p, a).forEach(r => info.appendChild(el("div", "ds " + (r.done ? "qdone" : ""), (r.done ? "✔ " : "• ") + r.label)));
      row.appendChild(info); card.appendChild(row);
    });
    if ((p.questsDone || []).length) card.appendChild(el("div", "note", "Quests completed this life: " + p.questsDone.length));

    sec("TITLES");
    const got = AC.all().filter(a => AC.unlocked(S.meta, a.id));
    card.appendChild(el("div", "note", got.length ? got.map(a => a.name).join(" · ") : "None yet. See Feats."));
  }

  /* ---------- School & Academy (ages 6-17) ---------- */
  let clubFocus = "game_club", clubDraft = "", schoolTab = "overview";
  const STAFF_ACTS = {
    principal: [["Petition", "appeal"], ["Submit Essay", "essay"]],
    vice_principal: [["Report Bully", "report"], ["Hall Monitor", "volunteer"], ["Talk Back", "defy"]],
    clerk: [["Run Errands", "errands"], ["Apply Grant", "grant"], ["Ask Gossip", "gossip"]],
    teacher: [["Extra Tutor", "ask_hint"], ["Gift Tea", "gift_tea"], ["Prank", "prank"]]
  };
  function renderSchool(card, p) {
    const SC = G.school, sc = p.school, SD = D.school;
    if (!SC || !SC.isActive(p)) { card.appendChild(el("div", "note", "You are not currently enrolled in an academy.")); return; }
    SC.ensure(p);
    const left = SC.actsLeft(p), busy = left <= 0 || !!p.pending, pow = SC.rawPower(p);
    card.appendChild(el("h3", "", sc.name + " (Age " + p.age + ")"));

    const nav = el("div", "codex-nav");
    [
      ["overview", "📋 Overview & Track"],
      ["students", "👥 Students (" + (sc.peers || []).length + ")"],
      ["faculty", "🎓 Faculty (" + (sc.staff || []).length + ")"],
      ["clubs", "🎭 Clubs & Lore"]
    ].forEach(([id, lbl]) => {
      const b = button(lbl, () => { schoolTab = id; renderBag(); });
      if (schoolTab === id) b.classList.add("active");
      nav.appendChild(b);
    });
    card.appendChild(nav);

    const sum = el("div", "codex-box");
    sum.appendChild(el("h4", "", "Student Record · " + left + " of " + SD.config.actsPerYear + " school acts left"));
    sum.appendChild(el("p", "", "Grade: " + Math.round(sc.grade) + "/100 (" + SC.gradeLetter(sc.grade) + ") · Popularity: " + Math.round(sc.popularity) + "/100 · Raw Power: " + pow + (sc.track ? " · Track: " + (SD.tracks.find(t => t.id === sc.track) || {}).name : "")));
    const actRow = el("div", "btnrow");
    [
      ["📚 Study", () => E.schoolStudy()],
      ["🎲 Slack", () => E.schoolSlack()],
      ["🥋 Spar", () => E.schoolSpar()],
      ["✨ Groom", () => E.schoolGroom()],
      ["😈 Bully", () => E.schoolBully()]
    ].forEach(([lbl, fn]) => actRow.appendChild(button(lbl, bagAct(fn), busy)));
    sum.appendChild(actRow);
    card.appendChild(sum);

    if (schoolTab === "overview") {
      // Age-16 Track Specialization
      card.appendChild(el("h3", "", "Age-16 Future Track" + (p.age < SD.config.trackAge ? " (Unlocks at 16)" : "")));
      if (sc.track) {
        const td = SD.tracks.find(t => t.id === sc.track);
        card.appendChild(el("div", "note", "Active Track: " + td.name + " — " + td.perks));
      } else {
        SC.availableTracks(p).forEach(o => {
          const row = el("div", "irow"), info = el("div", "info");
          info.appendChild(el("div", "nm", o.def.name)).appendChild(el("i", "", " · Grade " + o.def.minGrade + "+" + (o.def.minPower ? ", Power " + o.def.minPower + "+" : "")));
          info.appendChild(el("div", "ds", o.def.desc + " (" + o.def.perks + ")"));
          if (o.why) info.appendChild(el("div", "ds", o.why));
          row.appendChild(info);
          row.appendChild(button(p.age < SD.config.trackAge ? "Age 16+" : o.ok ? "Choose" : "Locked", bagAct(() => E.schoolTrack(o.def.id)), !o.ok));
          card.appendChild(row);
        });
      }
      if (sc.club) {
        const row = el("div", "irow worn"), info = el("div", "info");
        info.appendChild(el("div", "nm", "Club: " + sc.club.name)).appendChild(el("i", "", sc.club.founder ? " · Founder & President" : " · Member"));
        info.appendChild(el("div", "ds", sc.club.desc));
        row.appendChild(info);
        row.appendChild(button("🎉 Club Activity", bagAct(() => E.schoolClubAct()), busy));
        card.appendChild(row);
      }
    } else if (schoolTab === "faculty") {
      card.appendChild(el("h3", "", "Academy Administration & Faculty"));
      (sc.staff || []).forEach(st => {
        const box = el("div", "codex-box");
        const rName = st.cultivator ? D.realms[st.realm || 0].name : "Mortal";
        const head = el("h4", "", st.name + " · " + st.label + (st.subject ? " (" + st.subject + ")" : ""));
        box.appendChild(head);
        box.appendChild(el("div", "ds", "Age " + (st.age || "?") + " · " + (st.gender || "?") + " · " + rName + " · Rapport " + st.rapport + "/100 · Strictness " + st.strict + "/100"));
        const br = el("div", "btnrow");
        (STAFF_ACTS[st.role] || STAFF_ACTS.teacher).forEach(([lbl, k]) => {
          br.appendChild(button(lbl, bagAct(() => E.schoolStaff(st.id, k)), busy));
        });
        br.appendChild(button("🔍 Details", () => inspectChar(st, "school", "faculty")));
        box.appendChild(br);
        card.appendChild(box);
      });
    } else if (schoolTab === "students") {
      card.appendChild(el("h3", "", "Classmates & Student Body (" + (sc.peers || []).length + ")"));
      (sc.peers || []).forEach(peer => {
        const box = el("div", "codex-box");
        const rName = peer.cultivator ? D.realms[peer.realm || 0].name : "Mortal";
        const tags = (peer.sweetheart ? " ♥ Sweetheart" : "") + (peer.fearsYou ? " · ⚡ Cowed" : "") + (peer.club ? " · " + peer.club : "");
        box.appendChild(el("h4", "", peer.name + " · " + (peer.title || peer.role) + tags));
        box.appendChild(el("div", "ds", "Age " + (peer.age || p.age) + " · " + peer.gender + " · " + rName + " · Bond " + peer.bond + "/100 · Grade " + Math.round(peer.grade || 60) + " · Looks " + Math.round(peer.looks || 50) + " · Power " + Math.round(peer.power || 50)));
        const br = el("div", "btnrow");
        const acts = [["Hang Out", "hangout"], ["Study", "study"], ["Flirt", "flirt"], ["Rumor", "rumor"], ["Spar", "spar"], ["Bully", "bully"]];
        const myClubTag = sc.club ? sc.club.name.split(" ")[0] : null;
        if (myClubTag && peer.club !== myClubTag) acts.splice(4, 0, ["Invite Club", "invite_club"]);
        acts.forEach(([lbl, k]) => br.appendChild(button(lbl, bagAct(() => E.schoolPeer(peer.id, k)), busy)));
        br.appendChild(button("🔍 Details", () => inspectChar(peer, "school", "students")));
        box.appendChild(br);
        card.appendChild(box);
      });
    } else {
      // Clubs (Higurashi & slice-of-life inspired)
      card.appendChild(el("h3", "", "School Clubs"));
      if (sc.club) {
        const row = el("div", "irow worn"), info = el("div", "info");
        info.appendChild(el("div", "nm", sc.club.name)).appendChild(el("i", "", sc.club.founder ? " · Founder & President" : " · Member"));
        info.appendChild(el("div", "ds", sc.club.desc));
        row.appendChild(info);
        row.appendChild(button("🎉 Club Activity", bagAct(() => E.schoolClubAct()), busy));
        card.appendChild(row);
      } else {
        SD.clubs.forEach(c => {
          const row = el("div", "irow"), info = el("div", "info");
          info.appendChild(el("div", "nm", c.name)).appendChild(el("i", "", " · " + c.tag));
          info.appendChild(el("div", "ds", c.desc));
          row.appendChild(info);
          row.appendChild(button("Join", bagAct(() => E.schoolJoinClub(c.id)), !!p.pending));
          card.appendChild(row);
        });
        const fBox = el("div", "codex-box");
        fBox.appendChild(el("h4", "", "Found Your Own Club"));
        const inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 32; inp.placeholder = "Custom Club Name (e.g. Hinamizawa Game Club)"; inp.className = "creatorName"; inp.value = clubDraft;
        inp.oninput = () => { clubDraft = inp.value; };
        fBox.appendChild(inp);
        const fr = el("div", "btnrow");
        SD.clubs.forEach(c => fr.appendChild(button((clubFocus === c.id ? "● " : "○ ") + c.tag, () => { clubFocus = c.id; renderBag(); })));
        fBox.appendChild(fr);
        fBox.appendChild(button("✔ Found Club", bagAct(() => E.schoolFoundClub(clubDraft, clubFocus)), !!p.pending));
        card.appendChild(fBox);
      }

      // Curriculum World-Lore Lessons & Quizzes
      card.appendChild(el("h3", "", "Academy Lessons & World Lore (" + sc.lessonsDone.length + "/" + SD.lessons.length + ")"));
      SD.lessons.forEach(l => {
        const done = sc.lessonsDone.includes(l.id);
        const box = el("div", "codex-box");
        box.appendChild(el("h4", "", l.title + (done ? " ✔ Completed" : "")));
        box.appendChild(el("p", "", l.body));
        if (!done) {
          box.appendChild(el("div", "ds", "Test: " + l.q));
          const br = el("div", "btnrow");
          l.opts.forEach((opt, idx) => br.appendChild(button(opt, bagAct(() => E.schoolQuiz(l.id, idx)))));
          box.appendChild(br);
        }
        card.appendChild(box);
      });
    }
  }

  /* ---------- Codex / Information Menu ---------- */
  function codexTable(headers, rows) {
    const t = document.createElement("table");
    t.className = "codex-table";
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    headers.forEach(h => { const th = document.createElement("th"); th.textContent = h; hr.appendChild(th); });
    thead.appendChild(hr);
    t.appendChild(thead);
    const tb = document.createElement("tbody");
    rows.forEach(r => {
      const tr = document.createElement("tr");
      r.forEach((cell, i) => {
        const td = document.createElement("td");
        if (i === r.length - 1 && r.length > 2) td.className = "m";
        td.textContent = cell;
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(tb);
    return t;
  }
  function codexBox(parent, title, intro, tableArgs) {
    const b = el("div", "codex-box");
    b.appendChild(el("h4", "", title));
    if (intro) b.appendChild(el("p", "", intro));
    if (tableArgs && tableArgs.length > 1) b.appendChild(codexTable(tableArgs[0], tableArgs.slice(1)));
    parent.appendChild(b);
    return b;
  }
  function renderCodex(card, p) {
    card.appendChild(el("h3", "", "Cultivation Codex & System Guide"));
    const nav = el("div", "codex-nav");
    [
      ["stats", "📊 Stat System"],
      ["manuals", "📜 Manuals"],
      ["game", "🧭 Realms & Game"],
      ["combat", "⚔ Combat & Effects"]
    ].forEach(([id, lbl]) => {
      const b = button(lbl, () => { codexTab = id; renderBag(); });
      if (codexTab === id) b.classList.add("active");
      nav.appendChild(b);
    });
    card.appendChild(nav);

    // Quick UI Theme Switcher right inside Codex too
    const sg = G.settings;
    const tBox = codexBox(card, "Interface Style", "Switch the home and status UI anytime (also available in the bottom bar): Highfield Tactical HUD, Manhua Cultivation System, or Fate/stay night Visual Novel.");
    const tRow = el("div", "btnrow");
    sg.UI_THEMES.forEach((th, idx) => {
      const b = button((sg.get("uiTheme") === idx ? "● " : "○ ") + th.name, () => { sg.set("uiTheme", idx); const ub = $("uiBtn"); if (ub) ub.textContent = "🎨 UI: " + sg.currentTheme().name; renderBag(); render(); });
      tRow.appendChild(b);
    });
    tBox.appendChild(tRow);

    if (codexTab === "stats") {
      codexBox(card, "Continuous Numeric Scale & Caps",
        "Instead of a 1-100 cap, stats run on a continuous numeric scale. Mortals and lower realms cap standard stats at 949; ascending into Cosmic realms (Tribulation Transcendence, True Immortal, or Body Restoration) unlocks 950-1000. Constitution Body (B) and Mind (M) cap at 1000 each (Total T = B + M, max 2000; Omega at transcendent peak).",
        [["Tier", "Range", "Rank Name", "Typical Standing"],
          ["Tier 0", "0 - 99", "Baseline", "Civilians & untrained mortals"],
          ["Tier 1", "100 - 249", "Exceptional", "Talented outer disciples"],
          ["Tier 2", "250 - 449", "Elite / Superhuman", "Seasoned sect seniors"],
          ["Tier 3", "450 - 649", "Apex Mortal / S-Class", "Famous masters & elders"],
          ["Tier 4", "650 - 799", "Continental Threat", "Sovereigns & grand elders"],
          ["Tier 5", "800 - 949", "Worldbreaker", "Peak of mortal realms"],
          ["Tier 6", "950 - 1000", "Cosmic", "Immortal & Body Restored"],
          ["Tier Ω", "1000+ / ∞", "Beyond Scale", "Transcendent exceptions"]
        ]);
      codexBox(card, "Hearts (Banded HP)",
        "Hearts replace flat 0-100 HP. Base Hearts scale upward on every realm breakthrough and grow further with Body Endurance (B), Vitality gear, and Body Restoration.",
        [["Band", "Hearts Range", "Descriptor"],
          ["Band 0", "0 - 1,000", "Baseline / Fragile"],
          ["Band 1", "1,001 - 5,000", "Elite / Superhuman"],
          ["Band 2", "5,001 - 15,000", "Worldbreaker"],
          ["Band 3", "15,001 - 50,000", "Cosmic"],
          ["Band 4", "50,001+", "Apocalyptic"]
        ]);
      codexBox(card, "Attributes & Cultivation Manual Slots",
        "Cultivation Manuals replace DWS Classes: your 1st, 2nd, and 3rd Manuals show each manual's power score (grade, rank, years, affinity, realm). Extra Manuals stays 0 unless you bypass the 3-manual cap (such as Power of Gluttony).",
        [["Stat", "Role & Gameplay Impact"],
          ["Intelligence", "Qi gain speed, breakthrough odds, battle energy pool, illusion resistance, hybrid merging."],
          ["Luck", "Crit chance, fleeing, random encounter luck, breakthrough odds, rare manual acceptance."],
          ["Looks", "Physical grace & immortal bearing. Grows via cultivation realms, activities, and surges on Body Restoration; helps charm, social, and romance."],
          ["Constitution (T:B:M)", "B = Body endurance (boosts Max Hearts & slows aging). M = Mind endurance (resists heart demons & illusions). T = B + M."],
          ["Proficiency", "Mastery of your manual skills, battle strategies, and combat victories; scales skill damage in combat."],
          ["Social / Charisma", "Social = willingness to engage with people; Charisma = force of presence & poise. Aids bonds, sect auditions, and contract negotiations."],
          ["River / Steel", "River = serenity, guile, and patience (meditation/seclusion flow & qi). Steel = grim determination under pressure (trials & combat grit)."],
          ["Wealth / Influence", "Wealth = usable reserves (gold, gear, pills, sect land/disciples). Influence = political & martial reach across sects and realms."],
          ["Ruthlessness / Detachment", "Measures coldness of method (distinct from mental health) alongside emotional detachment D."],
          ["Karma", "Moral alignment (Wicked <= 40, Neutral 41-59, Righteous >= 60), continuous across lives; fuels Karma Tree vows and end-of-life rewards."]
        ]);
      codexBox(card, "Ruthlessness Scale",
        "Coldness of method — tracks willingness to inflict harm or accept collateral cost.",
        [["Range", "Descriptor", "Conduct"],
          ["0 - 99", "Compassionate", "Avoids harm; restrained"],
          ["100 - 299", "Pragmatic", "Will harm when needed, feels the cost"],
          ["300 - 499", "Coldly utilitarian", "Accepts collateral ruthlessly"],
          ["500 - 699", "Detached / amoral", "Views people as variables"],
          ["700 - 899", "Monstrous", "Mass sacrifice is routine"],
          ["900 - 1000", "Cosmic indifference", "Annihilation logic"]
        ]);
    } else if (codexTab === "manuals") {
      codexBox(card, "How Cultivation Manuals Work",
        "Every life allows at most " + D.paths.config.maxPaths + " cultivation manuals. Because manuals are permanent once learned, every offer—birth, inheritance, sects, events, and the Market—lets you accept or refuse before taking a slot. Every manual advances through 9 ranks (" + D.paths.config.tierNames.join(", ") + ") by years of practice and realm. Each rank offers 3 skills (choose 1, or 2 at ranks 6 & 9). Great manuals also face tribulations at ranks 3, 5, 7, and 9, grant an ethos, may secretly evolve, and two strong ones can merge into a hybrid.");
      codexBox(card, "Unique & Special Manuals",
        "High-grade paths bend the ordinary rules of cultivation:",
        [["Manual", "Signature Mechanic"],
          ["Power of Gluttony", "Devours slain enemies' stats and manuals into your Extra Manuals slot without consuming the 3-manual limit."],
          ["Prohibition Land", "Domain silences all enemy and own foreign manual powers; Rank 9 Absolute Prohibition wipes extra devoured manuals and stolen buffs."],
          ["Beast Tamer", "Binds & contracts dungeon monsters that are weaker, intimidated, or intrigued by you as overworld combat soldiers."],
          ["Reality Master", "Pulls foes into stacked layers of virtual fantasy; if an enemy traps you, inspect surroundings and spot the missing detail or perish."],
          ["Imperial Hegemony", "Suppresses enemy combat stats by 90%, boosts your own stats by 20%, summons past heroes, and opens a Spatial Armory."],
          ["Corpse Refiner", "Extracts refined qi and pills from slain opponents after combat."],
          ["Feast & Elixir Buffer", "Amplifies healing and buff consumables (+35%) while reducing pill toxin buildup (-40%)."],
          ["Gravity Tiger / Cloud Sky / Frostbone King / Lightning Assassin / Phantom Space Spirit King / Summoner", "Distinct elemental and spatial/summoning great manuals with unique rank skills and evolutions."]
        ]);
      const baseList = D.paths.paths.filter(x => x.kind === "base").map(x => [x.name, G.paths.gradeName(x), (x.element || (x.ethos && D.paths.ethos[x.ethos].name) || "Any"), x.desc]);
      codexBox(card, "Great Manuals Reference (" + baseList.length + ")", "Great manuals shape your nature and evolve through chosen skills.", [["Name", "Grade", "Affinity", "Summary"], ...baseList]);
    } else if (codexTab === "game") {
      codexBox(card, "Cultivation Realms (12 Realms)",
        "Gather Qi through meditation, seclusion, manuals, and events, then Attempt Breakthrough when your Qi bar fills. Ascending past True Immortal into Body Restoration sheds centuries of age back to youth (18-24) and permanently elevates your stats and Hearts into the Apocalyptic band.",
        [["#", "Realm", "Qi Required", "Lifespan Gain"],
          ...D.realms.map((r, i) => [String(i + 1), r.name, r.need == null ? "Peak / Final" : ST.fmt(r.need), "+" + r.life + " yrs"])
        ]);
      codexBox(card, "Spiritual Roots",
        "Born once per life (or inherited by an heir). Matching a manual's element boosts its power.",
        [["Root", "Qi Multiplier", "Breakthrough Bonus"],
          ...D.roots.map(r => [r.name, "x" + r.mult, "+" + Math.round(r.brk * 100) + "%"])
        ]);
      codexBox(card, "World Systems & Survival",
        "Pill Toxin builds up from pills (fades ~8/yr); 45+ warns, 70+ hurts Hearts & Looks, 100+ risks fatal overdose. At age 18, unsected youths fight in a 3-5 round tournament with a persistent cast for recruiter contracts. You may join a sect (compulsory missions each year, promotions, land & disciples), marry & raise children to continue your bloodline on death or retirement, raid dungeons & otherworld gates, unlock Feats, and spend earned Karma in the permanent Karma Tree.");
    } else {
      codexBox(card, "Combat & Battle Strategies",
        "Battles run automatically using the active skills chosen from your manuals, equipped weapons/armor (6 slots, refineable to +5, set bonuses), and equipped Battle Strategies (up to 3 slots). High Proficiency raises skill output, Luck boosts crit & flee odds, and Mind + Intelligence help shatter illusion traps.");
      const fxMap = (D.skillfx && D.skillfx.effects) || {};
      const fxRows = Object.keys(fxMap).map(k => [fxMap[k].label || k, fxMap[k].desc || k]);
      codexBox(card, "Battle Skill Riders (" + fxRows.length + ")",
        "Every manual skill carries one or more riders that fire automatically during fights.",
        [["Effect", "Behavior in Battle"], ...fxRows]);
    }
  }

  // A method for sale: grade, kind, effects and what it asks of you.
  function methodRow(p, d, btn) {
    const row = el("div", "irow"), info = el("div", "info");
    info.appendChild(el("div", "nm", d.name)).appendChild(el("i", "", d.element ? " · " + d.element : ""));
    info.appendChild(el("div", "ds gr g" + d.grade, G.paths.gradeName(d) + " grade · " + G.paths.typeName(d) + " · " + d.sub + (d.chosen ? " · chooses its reader" : "")));
    info.appendChild(el("div", "ds", d.desc));
    let fx = I.modText(d.mods, 1);
    if (d.element) fx += D.roots[p.root].name === d.element ? " (matches your root)" : " (weaker: not your root)";
    info.appendChild(el("div", "ds fxline", fx));
    if (p.realm < (d.minRealm || 0)) info.appendChild(el("div", "ds", "Requires the " + D.realms[d.minRealm].name + " realm"));
    row.appendChild(info);
    row.appendChild(btn);
    return row;
  }

  /* ---------- cultivation paths ---------- */
  function renderPaths(card, p) {
    const PA = G.paths, cfg = D.paths.config;
    card.appendChild(el("h3", "", "Cultivation manuals (" + p.pathsEver + "/" + cfg.maxPaths + " of a lifetime)"));
    if (!PA.count(p)) card.appendChild(el("div", "note", "You follow no cultivation manual, and a mortal cannot cultivate without one. A life allows only " + cfg.maxPaths + ", so choose carefully. They are found in the world, given by sects, or bought at the Market."));
    else card.appendChild(el("div", "note", "Each manual has nine ranks: " + cfg.tierNames.join(", ") + ". Every new rank lets you choose a skill, and every skill has its own effect in battle."));
    if (p.ethos && p.ethos.length) card.appendChild(el("div", "note", "Your nature: " + p.ethos.map(k => D.paths.ethos[k].name).join(", ") + "."));
    PA.held(p).forEach((e, i) => {
      const d = PA.def(e.id), row = el("div", "irow worn path"), info = el("div", "info");
      const nm = el("div", "nm", d.name);
      nm.appendChild(el("i", "", " · " + PA.tierName(e.tier) + " (rank " + e.tier + "/" + cfg.tierNames.length + ") · " + cfg.grades[d.grade - 1] + (PA.isMethod(d) ? "" : " · great manual") + (e.borrowed ? " · inherited" : e.devoured ? " · devoured" : "") + (PA.isSuppressed(p, e) ? " · SILENCED" : "") + " · " + e.years + " yrs"));
      info.appendChild(nm);
      info.appendChild(el("div", "ds", d.desc));
      const meth = PA.isMethod(d), last = e.tier >= cfg.tierNames.length, k = meth ? cfg.methodYearsMult : 1;
      info.appendChild(el("div", "ds fxline", I.modText(d.mods, PA.tierMult(p, e, d)) + (d.element ? (D.roots[p.root].name === d.element ? " (matches your root)" : " (weaker: not your root)") : "")));
      if (last) info.appendChild(el("div", "ds", "You have reached the peak of this manual."));
      else if (d.kind === "common" && e.tier >= cfg.commonMaxRank) info.appendChild(el("div", "ds", "A common manual can teach no more."));
      else {
        const trial = PA.trialAt(e.tier + 1);
        info.appendChild(el("div", "ds", "Next rank: " + Math.round(cfg.tierYears[e.tier] * k) + " years of practice and the " + D.realms[cfg.tierRealm[e.tier]].name + " realm." + (!meth && trial ? " A tribulation guards it (" + Math.round(PA.nextTrial(p, e) * 100) + "% to survive)." : "")));
      }
      const got = e.picks.map(id => PA.skill(id)).filter(Boolean);
      if (got.length) {
        const det = el("details", "ds"), sm = el("summary", "", "Skills (" + got.length + ")");
        det.appendChild(sm);
        got.forEach(sk => det.appendChild(el("div", "ds", "Rank " + sk.tier + ": " + sk.name + " · " + G.battle.skillTip(sk, d))));
        info.appendChild(det);
      }
      row.appendChild(info);
      card.appendChild(row);
      if (e.pending.length) {
        const t = e.pending[0], need = PA.picksNeeded(t) - PA.pickedAt(e, t);
        card.appendChild(el("div", "note", "Choose " + need + " skill" + (need === 1 ? "" : "s") + " for the " + PA.tierName(t) + " rank of the " + d.name + (e.pending.length > 1 ? " (" + e.pending.length + " ranks waiting)" : "") + ":"));
        PA.options(e, t).filter(s => !e.picks.includes(s.id)).forEach(s => {
          const r = el("div", "irow"), inf = el("div", "info");
          inf.appendChild(el("div", "nm", s.name)).appendChild(el("i", "", " · " + (s.type ? T_NAMES[s.type] : "Passive")));
          inf.appendChild(el("div", "ds", G.battle.skillTip(s, d)));
          r.appendChild(inf);
          r.appendChild(button("Choose", bagAct(() => E.pickPathSkill(i, s.id))));
          card.appendChild(r);
        });
      }
    });
    PA.mergeOptions(p).forEach(o => {
      const row = el("div", "irow"), info = el("div", "info");
      info.appendChild(el("div", "nm", "Merge: " + o.name));
      info.appendChild(el("div", "ds", "Fuse your two paths into one hybrid. Needs " + cfg.hybrid.minIntelligence + " intelligence and the " + D.realms[4].name + " realm. " + Math.round(PA.mergeChance(p) * 100) + "% chance, and failure hurts."));
      row.appendChild(info);
      row.appendChild(button("Attempt", bagAct(() => E.mergePaths(o.id)), !o.ok));
      card.appendChild(row);
    });
    if (PA_has(p, "power_of_gluttony")) {
      const g = p.gluttony || {};
      card.appendChild(el("h3", "", "Power of Gluttony"));
      card.appendChild(el("div", "note", "Slain enemies defeated in lethal combat have their essence and manuals devoured without using your 3-manual limit. Devoured: " + (g.count || 0) + " foes · Power +" + (g.power || 0) + ", Intelligence +" + (g.intelligence || 0) + ", Luck +" + (g.luck || 0) + "."));
    }
    if (PA_has(p, "prohibition_land")) {
      card.appendChild(el("h3", "", "Prohibition Land"));
      card.appendChild(el("div", "note", "When invoked, enemies cannot use cultivation manual skills, and your own other manuals fall silent."));
      const prRow = el("div", "btnrow");
      prRow.appendChild(button(p.prohibitActive ? "Lift Prohibition Land" : "Invoke Prohibition Land", bagAct(E.toggleProhibit)));
      if (PA.tierOf(p, "prohibition_land") >= 9) prRow.appendChild(button("Absolute Prohibition (Strip Extra Manuals)", bagAct(E.prohibitPurge)));
      card.appendChild(prRow);
    }
    if (PA_has(p, "imperial_hegemony")) {
      card.appendChild(el("h3", "", "Imperial Spatial Armory"));
      card.appendChild(el("div", "note", "Imperial Hegemony debuffs enemy combat stats by 90%, boosts your own stats by 20%, and opens your spatial vault of weapons & spells."));
      const drawn = PA.drawnArmory(p);
      PA.armoryUnlocked(p).forEach(a => {
        const isDrawn = drawn && drawn.id === a.id, r = el("div", "irow" + (isDrawn ? " worn" : "")), inf = el("div", "info");
        inf.appendChild(el("div", "nm", a.name)).appendChild(el("i", "", " · rank " + a.rank + "+"));
        inf.appendChild(el("div", "ds", a.desc));
        r.appendChild(inf);
        r.appendChild(button(isDrawn ? "Drawn" : "Draw", bagAct(() => E.drawArmory(a.id)), isDrawn || PA.isPowerSuppressed(p)));
        card.appendChild(r);
      });
    }
    if (PA_has(p, "beast_tamer")) {
      card.appendChild(el("h3", "", "Contracted Soldiers (" + (p.tamedBeasts || []).length + "/" + PA.maxBeasts(p) + ")"));
      if (!(p.tamedBeasts || []).length) card.appendChild(el("div", "note", "Delve dungeons to bind willing or overwhelmed monsters as overworld soldiers."));
      (p.tamedBeasts || []).forEach((b, idx) => {
        const r = el("div", "irow worn"), inf = el("div", "info");
        inf.appendChild(el("div", "nm", b.name)).appendChild(el("i", "", " · " + D.realms[b.realm].name + " · " + b.kind));
        inf.appendChild(el("div", "ds", "Fights alongside you in battle (+" + (2 + b.realm * 2) + " power)."));
        r.appendChild(inf);
        r.appendChild(button("Release", bagAct(() => E.releaseBeast(idx))));
        card.appendChild(r);
      });
    }
    renderSoulArts(card, p);
  }
  const PA_has = (p, id) => G.paths.has(p, id);

  function renderSoulArts(card, p) {
    const SA = G.soulArts, S_ = SA.ensure(p), I_ = SA.IDS;
    if (PA_has(p, I_.snatch)) {
      card.appendChild(el("h3", "", "Borrowed Skin"));
      card.appendChild(el("div", "note", "After you beat a human foe, you may try to take their body and life. Rank " + SA.rank(p, I_.snatch) + ": " + Math.round(SA.snatchQiKeep(p) * 100) + "% of your qi survives the move. Bodies taken this life: " + S_.bodies + " (only the latest is worn)."));
    }
    if (PA_has(p, I_.egg)) {
      const rk = SA.rank(p, I_.egg), cfgE = D.balance.soulArts.eggs;
      card.appendChild(el("h3", "", "Soul-eggs (" + S_.eggs.length + "/" + SA.maxEggs(p) + ")"));
      card.appendChild(el("div", "note", "If you die with a ripe egg (" + cfgE.incubate + "+ years old), you are born again as a mortal with " + D.realms[SA.rebirthRealm(p)].name + " realm. Reborn " + S_.reborn + " time" + (S_.reborn === 1 ? "" : "s") + ". Each egg costs " + SA.eggCost(p) + " gold plus the hiding place, " + cfgE.qi + " qi and some health. Safer places lose fewer eggs."));
      S_.eggs.forEach((e, i) => {
        const site = SA.siteDef(e.site), r = el("div", "irow worn"), inf = el("div", "info");
        inf.appendChild(el("div", "nm", "Egg " + (i + 1))).appendChild(el("i", "", " · " + (e.years >= cfgE.incubate ? "ripe" : "incubating " + e.years + "/" + cfgE.incubate + " yrs") + " · " + site.name));
        inf.appendChild(el("div", "ds", Math.round((site.safe + cfgE.rankSafe * rk) * 100) + "% chance to survive each year."));
        r.appendChild(inf);
        cfgE.sites.filter(s2 => s2.id !== e.site && !SA.siteOk(p, s2)).forEach(s2 => r.appendChild(button("Move: " + s2.name.replace(/^An? /, "") + (s2.gold ? " (" + s2.gold + "g)" : ""), bagAct(() => E.eggMove(i, s2.id)), p.pending || p.gold < s2.gold)));
        card.appendChild(r);
      });
      cfgE.sites.forEach(s2 => {
        const why = SA.eggIssue(p, s2.id), r = el("div", "irow"), inf = el("div", "info");
        inf.appendChild(el("div", "nm", "Lay an egg: " + s2.name)).appendChild(el("i", "", " · " + Math.round((s2.safe + cfgE.rankSafe * rk) * 100) + "% yearly survival"));
        inf.appendChild(el("div", "ds", s2.desc + (why ? " (" + why + ")" : "")));
        r.appendChild(inf);
        r.appendChild(button("Lay egg", bagAct(() => E.eggCreate(s2.id)), !!why));
        card.appendChild(r);
      });
    }
    if (PA_has(p, I_.host)) {
      card.appendChild(el("h3", "", "Symbiotic Parasite"));
      card.appendChild(el("div", "note", "Slip into someone you know and ride along, unable to steer. Each year you drain their qi and health, and anything they learn is shared with you. When enough essence is stored you can drop them and rebuild your own body. Your own body does not age meanwhile."));
      SA.hostCandidates(p).forEach(c => {
        const r = el("div", "irow"), inf = el("div", "info");
        inf.appendChild(el("div", "nm", c.name)).appendChild(el("i", "", " · " + c.rel + " · age " + c.age + " · " + (c.cultivator ? D.realms[c.realm].name : "mortal")));
        inf.appendChild(el("div", "ds", Math.round(c.chance * 100) + "% chance to get in. A failure hurts you and costs their trust."));
        r.appendChild(inf);
        r.appendChild(button("Enter", () => { closeBag(); act(() => E.hostEnter(c.id))(); }));
        card.appendChild(r);
      });
      if (!SA.hostCandidates(p).length) card.appendChild(el("div", "note", "Nobody here to ride right now (finish what is pending first, or meet someone)."));
    }
    if (PA_has(p, I_.regress)) {
      const rk = SA.rank(p, I_.regress), cfgR = D.balance.soulArts.regress;
      card.appendChild(el("h3", "", "Clock-Turning Regression"));
      card.appendChild(el("div", "note", "On death you turn back " + cfgR.years[Math.max(0, rk - 1)] + " year" + (cfgR.years[Math.max(0, rk - 1)] === 1 ? "" : "s") + ". Regressions left this life: " + SA.regressUsesLeft(p) + ". Stats, gold, items and manuals are kept; people and fame return to how they were."));
    }
  }
  const T_NAMES = { attack: "Attack", defense: "Defense", support: "Support", vitality: "Vitality", cultivation: "Focus" };

  function renderStrategies(card, p) {
    const SG = G.strategies, eq = SG.equipped(p), slots = SG.slots(p);
    card.appendChild(el("h3", "", "Battle strategies"));
    card.appendChild(el("div", "note", "Battles play out on their own, but you decide how your character fights. Equipped " + eq.length + " of " + slots + " strategy slots. Strategies are learned over time (insight, study, victories) and grow stronger with use."));
    const known = SG.all().filter(d => SG.known(p, d.id));
    known.forEach(d => {
      const worn = eq.includes(d.id), row = el("div", "irow" + (worn ? " worn" : "")), info = el("div", "info");
      const nm = el("div", "nm", d.name); nm.appendChild(el("i", "", " · " + d.culture + " · level " + SG.level(p, d.id)));
      info.appendChild(nm);
      info.appendChild(el("div", "ds", d.desc));
      info.appendChild(el("div", "ds term", d.source));
      row.appendChild(info);
      row.appendChild(worn ? button("Set aside", bagAct(() => E.strategyToggle(d.id))) : button(eq.length >= slots ? "No slot" : "Use", bagAct(() => E.strategyToggle(d.id)), eq.length >= slots));
      card.appendChild(row);
    });
    if (!known.length) card.appendChild(el("div", "note", "You know no strategies yet. Insight comes with age and intelligence; you can also study war texts from the Do tab."));
    const sks = G.paths.battleDefs(p).map(b => b.def);
    if (sks.length) {
      card.appendChild(el("div", "note", "Skills you bring to battle (tap to keep one out of fights):"));
      const r = el("div", "btnrow");
      sks.forEach(d => { const off = (p.skillOff || []).includes(d.id); r.appendChild(button((off ? "✗ " : "✓ ") + d.name, bagAct(() => E.skillToggle(d.id)))); });
      card.appendChild(r);
    }
  }

  function renderArts(card, p) {
    renderPaths(card, p);
    renderStrategies(card, p);
  }

  /* ---------- achievements ---------- */
  function renderFeats(card, p) {
    const m = S.meta, all = AC.all();
    card.appendChild(el("h3", "", "Achievements (" + AC.count(m) + "/" + all.length + ")"));
    card.appendChild(el("div", "note", "Each achievement is unlocked once and pays a little karma. Hidden ones reveal themselves when you earn them."));
    const cats = [];
    all.forEach(a => { if (!cats.includes(a.cat)) cats.push(a.cat); });
    cats.forEach(cat => {
      const list = all.filter(a => a.cat === cat);
      card.appendChild(el("h3", "", cat + " (" + list.filter(a => AC.unlocked(m, a.id)).length + "/" + list.length + ")"));
      list.forEach(a => {
        const got = AC.unlocked(m, a.id), row = el("div", "irow" + (got ? " worn" : "")), info = el("div", "info");
        const nm = el("div", "nm", got ? "🏆 " + a.name : a.hidden ? "???" : a.name);
        if (a.reward) nm.appendChild(el("i", "", " · +" + a.reward + " karma"));
        info.appendChild(nm);
        info.appendChild(el("div", "ds", got || !a.hidden ? a.desc : "A hidden achievement."));
        row.appendChild(info);
        card.appendChild(row);
      });
    });
  }

  /* ---------- karma tree ---------- */
  const BRANCH_INFO = {
    trunk: ["Roots of Fate", "Gifts from your past lives, always active."],
    good: ["Path of the Righteous", "Choose this vow at birth. Its benefits are strongest at karma 60 or higher and quarter strength outside that band; its price lasts for the whole life."],
    evil: ["Path of the Wicked", "Choose this vow at birth. Its benefits are strongest at karma 40 or lower and quarter strength outside that band; its price lasts for the whole life."],
    neutral: ["Path of Balance", "Choose this vow at birth. Its benefits are strongest at karma 41–59 and quarter strength outside that band; its price lasts for the whole life."]
  };
  const BAND_NAME = { good: "righteous", evil: "wicked", neutral: "balanced" };

  function appendVowChoices(card, f, redraw) {
    card.appendChild(el("h3", "", "Vow for this life"));
    card.appendChild(el("div", "note", "Your choice is sealed at birth. Owned vows can be chosen again for later lives."));
    const choices = [{ branch: null, name: "No vow", desc: "No vow bonuses or vow burdens." }].concat(K.vows(S.meta).map(branch => {
      const node = K.def(K.vowId(branch)); return { branch, name: node.name, desc: node.desc };
    }));
    const box = el("div", "vow-picker");
    choices.forEach(x => {
      const b = button((f.vow === x.branch ? "● " : "○ ") + x.name, () => { f.vow = x.branch; redraw(); });
      b.classList.add("vow-choice"); box.appendChild(b);
    });
    card.appendChild(box);
    const chosen = choices.find(x => x.branch === f.vow) || choices[0];
    card.appendChild(el("div", "ds vow-desc", chosen.desc));
  }

  function appendTrialChoices(card, f, redraw) {
    if (!K.treeComplete(S.meta)) return;
    card.appendChild(el("h3", "", "Optional one-life trial"));
    card.appendChild(el("div", "note", "Trials unlock after every permanent node is owned. The cost is paid only when you begin this life; trials never increase karma earned."));
    const box = el("div", "vow-picker");
    const none = button((f.trial ? "○ " : "● ") + "No trial", () => { f.trial = null; redraw(); });
    none.classList.add("vow-choice"); box.appendChild(none);
    K.trialDefs().forEach(t => {
      const short = K.available(S.meta) < t.cost;
      const b = button((f.trial === t.id ? "● " : "○ ") + t.name + " · " + t.cost + " karma", () => { f.trial = t.id; redraw(); }, short);
      b.classList.add("vow-choice"); box.appendChild(b);
    });
    card.appendChild(box);
    if (f.trial) {
      const t = K.trialDef(f.trial);
      card.appendChild(el("div", "ds vow-desc", t.desc + " Cost: " + t.cost + " karma, paid when you begin."));
    }
  }

  function renderKarma(card, p) {
    const m = S.meta, b = K.band(p);
    card.appendChild(el("h3", "", "Karma Tree"));
    card.appendChild(el("div", "note", "Karma earned at final death or retirement buys permanent upgrades. This life is bound to the " + (p.vow ? BAND_NAME[p.vow] + " vow" : "no-vow path") + ". Right now your karma is " + p.stats.karma + " (" + BAND_NAME[b] + "). You have " + K.available(m) + " karma to spend (" + m.karma + " earned; " + (m.spent || 0) + " spent on nodes; " + (m.sunk || 0) + " spent on trials)."));
    ["trunk", "good", "evil", "neutral"].forEach(branch => {
      card.appendChild(el("h3", "", BRANCH_INFO[branch][0]));
      card.appendChild(el("div", "note", BRANCH_INFO[branch][1]));
      K.nodes().filter(n => n.branch === branch).forEach(n => {
        const row = el("div", "irow" + (K.owned(m, n.id) ? " worn" : "")), info = el("div", "info");
        const nm = el("div", "nm", n.name);
        nm.appendChild(el("i", "", " · " + n.cost + " karma"));
        info.appendChild(nm);
        info.appendChild(el("div", "ds", n.desc));
        const lines = [];
        if (n.start) lines.push("Each life: " + Object.keys(n.start).map(k => k === "karma" ? "start at karma " + n.start[k] : k === "heavenly" ? "+" + Math.round(n.start[k] * 100) + "% chance of a Heavenly root" : "+" + n.start[k] + " " + k).join(", "));
        if (n.mods) lines.push("Vow benefit (full in-band, quarter out-of-band): " + I.modText(n.mods, n.branch === p.vow && b !== p.vow ? 0.25 : 1));
        if (n.always) lines.push((n.branch === "trunk" ? "Always: " : "Burden while this vow is chosen: ") + I.modText(n.always));
        if (n.flow) lines.push((n.flow.gain !== undefined ? "Karma gains x" + n.flow.gain : "") + (n.flow.gain !== undefined && n.flow.loss !== undefined ? ", " : "") + (n.flow.loss !== undefined ? "karma losses x" + n.flow.loss : ""));
        if (n.branch !== "trunk") {
          const status = p.vow === n.branch ? (b === n.branch ? "This life: full-strength vow." : "This life: vow benefits at quarter strength; its burdens remain." ) : "Not selected for this life.";
          info.appendChild(el("div", "ds vow-status", status));
        }
        lines.forEach(t => info.appendChild(el("div", "ds fxline", t)));
        row.appendChild(info);
        const why = K.blocked(m, n.id);
        row.appendChild(button(K.owned(m, n.id) ? "Owned" : why ? "Locked" : "Buy", () => { K.buy(n.id); S.save(); render(); renderBag(); }, !!why));
        if (why && why !== "owned") info.appendChild(el("div", "ds", why));
        card.appendChild(row);
      });
    });
    if (K.treeComplete(m)) card.appendChild(el("div", "note", "Permanent tree complete. You can accept a one-life trial at birth; trials cost karma and never raise your death payout."));
    if (Object.keys(m.upgrades).length && !p.alive) {
      const rb = button("Forget purchased nodes (refund " + Math.round((1 - D.karma.respecKeep) * 100) + "% of node cost)", () => { if (confirm("Forget every purchased node? You get back " + Math.round((1 - D.karma.respecKeep) * 100) + "% of its cost. Trial payments are never refunded.")) { K.respec(); S.save(); render(); renderBag(); } });
      card.appendChild(rb);
    }
  }

  /* ---------- family ---------- */
  const hasFamily = p => !!p.partner || p.children.length > 0;

  function renderActivities(card, p) {
    if (p.sect) card.appendChild(el("div", "note", "Sect affairs: " + G.activities.affairsLeft(p) + " of " + G.activities.affairsPerYear(p) + " left this year. Higher ranks unlock more duties and holdings. Land: " + (p.estate.land || 0) + ", personal disciples: " + (p.estate.disciples || 0) + "."));
    card.appendChild(el("div", "note", "Spare time: " + G.activities.budget(p) + " of " + D.activities.config.perYear + " activities left this year. Some are risky, and some are not very nice."));
    G.activities.groups(p).forEach(g => {
      card.appendChild(el("h3", "", g.name));
      g.items.forEach(x => {
        const row = el("div", "irow"), info = el("div", "info");
        info.appendChild(el("div", "nm", x.a.label));
        info.appendChild(el("div", "ds", x.why || x.a.desc));
        row.appendChild(info);
        row.appendChild(button("Do it", () => { E.activity(x.a.id); closeBag(); render(); }, !x.ok));
        card.appendChild(row);
      });
    });
  }

  // Names in the log open that person's menu in the People tab.
  function buildNameIndex(p) {
    const map = {};
    G.people.list(p).forEach(n => { if (n.name && n.name.length >= 4 && !map[n.name]) map[n.name] = n.id; });
    const names = Object.keys(map).sort((a, b) => b.length - a.length);
    if (!names.length) return null;
    return { map, re: new RegExp("(" + names.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g") };
  }
  function linkify(node, text, idx) {
    if (!idx) { node.appendChild(document.createTextNode(text)); return; }
    let last = 0, m;
    idx.re.lastIndex = 0;
    while ((m = idx.re.exec(text))) {
      if (m.index > last) node.appendChild(document.createTextNode(text.slice(last, m.index)));
      const a = el("a", "npcname", m[0]), id = idx.map[m[0]];
      a.href = "#"; a.title = "Open " + m[0] + "'s menu";
      a.onclick = ev => { ev.preventDefault(); openPerson(id); };
      node.appendChild(a);
      last = m.index + m[0].length;
    }
    if (last < text.length) node.appendChild(document.createTextNode(text.slice(last)));
  }
  function openPerson(id) {
    openPeople[id] = true;
    openBag("family");
    const row = document.querySelector('#bagCard [data-pid="' + id + '"]');
    if (row) { row.scrollIntoView({ block: "center" }); row.classList.add("flash"); }
  }

  let inspected = null;
  function inspectChar(entity, backTab, backSchoolTab) {
    inspected = { entity, backTab: backTab || bagTab || "family", backSchoolTab };
    if ($("bag").classList.contains("hidden")) $("bag").classList.remove("hidden");
    renderBag();
  }

  function renderDossier(card, p) {
    const c = inspected.entity;
    const backBar = el("div", "dossier-top");
    const backBtn = button("← Back", () => {
      const bt = inspected.backTab, st = inspected.backSchoolTab;
      inspected = null;
      bagTab = bt;
      if (st) schoolTab = st;
      renderBag();
    });
    backBar.appendChild(backBtn);
    if (c.staticId) backBar.appendChild(el("span", "dossier-pill static", "STATIC CHARACTER"));
    if (c.rel === "pet") backBar.appendChild(el("span", "dossier-pill", "SPIRIT BEAST / PET"));
    card.appendChild(backBar);

    const isFac = c.role === "principal" || c.role === "vice_principal" || c.role === "clerk" || c.role === "teacher";
    const realmTxt = c.rel === "pet"
      ? ((D.people.pets.find(x => x.id === c.species) || {}).name || "Beast") + " · Lv." + (c.level || 0)
      : c.cultivator ? D.realms[c.realm || 0].name + (c.substage ? " (" + c.substage + ")" : "") : "Mortal";
    const roleDesc = c.title || (isFac ? c.label : c.rel === "member" && p.sect ? X.current(p).ranks[c.rank || 0].name : D.people.relations[c.rel] ? D.people.relations[c.rel].label : c.role || "Character");
    const gTxt = c.gender ? c.gender.charAt(0).toUpperCase() + c.gender.slice(1) : "Unknown";

    const idBox = el("div", "codex-box");
    idBox.appendChild(el("h4", "", c.name + (roleDesc ? " · " + roleDesc : "") + (c.sweetheart ? " ♥" : "")));
    const lines = [
      "Age: " + (c.age !== undefined ? c.age : "?") + (c.lifespan ? " / " + c.lifespan : "") + " · Gender: " + gTxt,
      "Cultivation Rank: " + realmTxt + (c.trait ? " · Trait: " + String(c.trait).replace("_", "-") : "")
    ];
    if (c.faction || c.subject || c.club || (c.rel === "member" && p.sect)) {
      const fac = c.faction || (c.rel === "member" ? p.sect : "");
      const sub = c.subject ? "Dept: " + c.subject : c.club ? "Club: " + c.club : "";
      lines.push([fac ? "Affiliation: " + fac : "", sub].filter(Boolean).join(" · "));
    }
    if (Array.isArray(c.titles) && c.titles.length) lines.push("Titles: " + c.titles.join(" · "));
    if (isFac) lines.push("Rapport: " + c.rapport + "/100 · Strictness: " + c.strict + "/100");
    else if (typeof c.bond === "number") lines.push("Bond: " + c.bond + "/100" + (c.grade !== undefined ? " · Academy Grade: " + Math.round(c.grade) + "/100 (" + G.school.gradeLetter(c.grade) + ")" : ""));
    lines.forEach(t => idBox.appendChild(el("div", "ds", t)));

    // Status pills
    const statuses = Array.isArray(c.status) && c.status.length ? c.status : (c.cultivator ? ["Cultivator"] : ["Mortal"]);
    const pills = el("div", "dossier-pills");
    statuses.forEach(s => {
      const cls = s === "Sweetheart" || s === "Honors" || s === "Sect Backer" || s === "Dao Partner" ? " good" : s === "Intimidated" || s === "Rival" ? " warn" : s === "Static" ? " static" : "";
      pills.appendChild(el("span", "dossier-pill" + cls, s));
    });
    idBox.appendChild(pills);
    if (c.bio || (c.child && c.child.note)) idBox.appendChild(el("p", "", c.bio || c.child.note));
    card.appendChild(idBox);

    // Cultivation Manuals & Talents
    const mBox = el("div", "codex-box");
    const methods = Array.isArray(c.methods) ? c.methods : [];
    mBox.appendChild(el("h4", "", "Cultivation Manuals (" + methods.length + ") & Talents"));
    if (!methods.length) {
      mBox.appendChild(el("div", "ds", c.rel === "pet" ? "Beasts refine essence by instinct rather than written manuals." : "No cultivation manuals recorded."));
    } else {
      methods.forEach(mid => {
        const md = G.paths.def(mid);
        if (!md) { mBox.appendChild(el("div", "ds", "• " + mid)); return; }
        const gLabel = D.paths.config.grades[(md.grade || 1) - 1] || "Grade " + md.grade;
        mBox.appendChild(el("div", "nm", "• " + md.name + " (" + gLabel + ")"));
        if (md.desc) mBox.appendChild(el("div", "ds", md.desc));
      });
    }
    const tList = Array.isArray(c.talents) ? c.talents : (c.child && c.child.talents) || (c.pt && c.pt.talents) || [];
    if (tList.length) mBox.appendChild(el("div", "ds", "Talents: " + tList.map(id => (G.talents.def(id) || { name: id }).name).join(", ")));
    card.appendChild(mBox);

    // Full Attribute Matrix
    const st = c.stats || (G.people && G.people.genStats(c.realm || 0, c.rel || "classmate", c)) || {};
    const sBox = el("div", "codex-box");
    sBox.appendChild(el("h4", "", "Attributes & Combat Telemetry"));
    const grid = el("div", "stat-matrix");
    const STAT_LIST = [
      ["power", "PWR"], ["looks", "LKS"], ["body", "BODY"], ["mind", "MIND"],
      ["intelligence", "INT"], ["charisma", "CHA"], ["social", "SOC"], ["luck", "LCK"],
      ["steel", "STL"], ["river", "RIV"], ["proficiency", "PRF"], ["influence", "INF"],
      ["ruthlessness", "RUT"], ["detachment", "DET"], ["karma", "KRM"]
    ];
    STAT_LIST.forEach(([k, short]) => {
      if (typeof st[k] !== "number") return;
      const val = st[k];
      const t = k === "karma" ? null : ST.tier(val);
      const badge = k === "karma" ? (val >= 60 ? "RIGHT" : val <= 40 ? "WICKED" : "NEU") : (t ? t.tag : "");
      const tile = el("div", "stat-tile" + (t && t.tier >= 5 ? " gold" : t && t.tier >= 2 ? " good" : ""));
      tile.innerHTML = '<div class="tile-top"><span class="k">' + short + '</span><span class="t">' + badge + '</span></div><div class="v">' + ST.fmt(val) + "</div>";
      grid.appendChild(tile);
    });
    sBox.appendChild(grid);
    card.appendChild(sBox);
  }

  const openPeople = {};
  function personRow(card, p, n) {
    const PP = G.people;
    const row = el("div", "irow person"), info = el("div", "info");
    row.dataset.pid = n.id;
    const rl = n.rel === "member" ? X.current(p).ranks[n.rank || 0].name + (n.flags && n.flags.backer ? " · your backer" : "") : (n.title || D.people.relations[n.rel].label);
    const nm = el("div", "nm", n.name + (n.staticId ? " ★" : ""));
    nm.appendChild(el("i", "", " · " + rl + (n.cultivator ? " · " + D.realms[n.realm].name : n.rel === "pet" ? " · " + (D.people.pets.find(x => x.id === n.species) || {}).name : n.rel === "child" || n.rel === "pet" ? "" : " · mortal")));
    info.appendChild(nm);
    let ds = "Bond " + n.bond + "/100 · age " + n.age + " · " + (n.gender || "?") + (n.stats && n.stats.power ? " · PWR " + ST.fmt(n.stats.power) : "");
    if (n.rel === "child") ds = D.roots[p.children[+n.id.split(":")[1]].root].name + " root · talent " + n.talent + "/100 · " + ds;
    if (n.rel === "pet" && n.level) ds += " · level " + n.level;
    if (n.rel === "partner" && n.pt) {
      const g = G.family.genes(n.pt, p);
      info.appendChild(el("div", "ds", D.roots[g.root].name + " root · int " + ST.fmt(g.intelligence) + " · luck " + ST.fmt(g.luck) + " · looks " + ST.fmt(g.looksVal || 45) + " · " + g.look + " · from " + g.origin));
      if (g.talents.length) info.appendChild(el("div", "ds", "Talents: " + g.talents.map(id => G.talents.def(id).name).join(", ")));
    }
    if (n.rel === "child" && n.child && n.child.gifts) info.appendChild(el("div", "ds", "Gifts: int " + ST.fmt(n.child.gifts.intelligence) + " · luck " + ST.fmt(n.child.gifts.luck) + (n.child.gifts.looks !== undefined ? " · looks " + ST.fmt(n.child.gifts.looks) : "") + (n.child.talents && n.child.talents.length ? " · talents " + n.child.talents.map(id => G.talents.def(id).name).join(", ") : "") + (n.child.note ? " · " + n.child.note : "")));
    info.appendChild(el("div", "ds", ds + (n.trait ? " · " + n.trait.replace("_", "-") : "")));
    if (n.cultivator && n.methods && n.methods.length) info.appendChild(el("div", "ds", "Manuals: " + n.methods.map(id => (G.paths.def(id) || { name: id }).name).join(", ")));
    const bar = el("div", "bondbar"); const fill = el("div", "bondfill"); fill.style.width = n.bond + "%"; bar.appendChild(fill); info.appendChild(bar);
    row.appendChild(info);
    row.appendChild(button("🔍 Details", () => inspectChar(n, bagTab)));
    const open = !!openPeople[n.id];
    row.appendChild(button(open ? "Close" : "Interact", () => { openPeople[n.id] = !open; renderBag(); }));
    card.appendChild(row);
    if (open) {
      const box = el("div", "actbox");
      PP.actions(p, n.id).forEach(x => {
        const cost = x.a.gold ? " (" + x.a.gold + " gold)" : x.a.item ? " (1 " + G.items.def(x.a.item).name + ")" : "";
        const b = button(x.label + cost, () => { E.social(n.id, x.a.id); closeBag(); render(); }, !x.ok);
        if (x.desc || x.why) b.title = x.why || x.desc;
        const line = el("div", "actline"); line.appendChild(b);
        if (x.why) line.appendChild(el("span", "note", " " + x.why)); else if (x.desc) line.appendChild(el("span", "note", " " + x.desc));
        box.appendChild(line);
      });
      card.appendChild(box);
    }
  }

  let worldCat = "all";
  function renderFamily(card, p) {
    const PP = G.people;
    card.appendChild(el("div", "note", "Time with people: " + PP.budget(p) + " of " + D.people.config.actionsPerYear + " this year left. Each person you spend time with changes how they feel about you."));
    const groups = PP.groups(p);
    if (!groups.length) card.appendChild(el("div", "note", "You are alone. Friends, rivals, mentors and pets may cross your path."));
    groups.forEach(g => {
      card.appendChild(el("h3", "", g.name + " (" + g.people.length + ")"));
      g.people.forEach(n => personRow(card, p, n));
    });
    if (G.characters) {
      const known = G.characters.listKnown(p);
      card.appendChild(el("h3", "", "Notable World & Faction Figures (" + known.length + ")"));
      const nav = el("div", "codex-nav");
      [["all", "All"], ["imperial", "👑 Imperial"], ["sect", "🏯 Sects"], ["cult", "🩸 Cults"], ["world", "🌌 World"]].forEach(([cid, lbl]) => {
        const b = button(lbl, () => { worldCat = cid; renderBag(); });
        if (worldCat === cid) b.classList.add("active");
        nav.appendChild(b);
      });
      card.appendChild(nav);
      const shown = worldCat === "all" ? known : known.filter(c => worldCat === "imperial" ? (c.category === "imperial" || c.category === "hegemony") : c.category === worldCat);
      if (!shown.length) card.appendChild(el("div", "note", "No known figures in this category yet."));
      shown.forEach(c => {
        const row = el("div", "irow"), info = el("div", "info");
        info.appendChild(el("div", "nm", c.name + (c.title ? " · " + c.title : ""))).appendChild(el("i", "", " · " + G.characters.formatRank(c) + (c.faction ? " · " + c.faction : "")));
        if (c.bio) info.appendChild(el("div", "ds", c.bio));
        row.appendChild(info);
        row.appendChild(button("🔍 Details", () => inspectChar(c, bagTab)));
        card.appendChild(row);
      });
    }
    card.appendChild(el("div", "note", "When you die, one of your children can carry on your bloodline. They inherit their root, a gift for the mind and luck from their talent, some of your gold and your best manual. Teach and raise them well. Your brothers and sisters, and the surviving parent, stay in your heir's life too."));
  }

  /* ---------- sect ---------- */
  const RISK_LABEL = { low: "Low risk", medium: "Some risk", high: "Dangerous" };
  // Accepting a mission or trial takes a year, so close the window to show the result in the log.
  const takeSect = fn => () => { fn(); closeBag(); render(); };

  function renderSect(card, p) {
    const sect = X.current(p), rank = X.rankDef(p), pr = X.promotion(p), busy = !E.canSectAct(p);
    card.appendChild(el("h3", "", sect.name));
    card.appendChild(el("div", "note", sect.desc));
    if (G.chronicle) {
      const notes = G.chronicle.recentForSect(sect.name, 4);
      if (notes.length) {
        card.appendChild(el("h3", "", "From the sect annals"));
        notes.forEach(n => card.appendChild(el("div", "note", "Year " + n.year + " · " + n.text)));
      }
    }
    const info = el("div", "irow");
    const left = el("div", "info");
    const nm = el("div", "nm", rank.name);
    nm.appendChild(el("i", "", "rank " + (X.rank(p) + 1) + "/" + sect.ranks.length));
    left.appendChild(nm);
    left.appendChild(el("div", "ds fxline", Object.keys(rank.mods).length ? I.modText(rank.mods) : "No rank bonuses yet"));
    left.appendChild(el("div", "ds", "Stipend: " + rank.stipend + " gold a year · Merit: " + p.merit));
    info.appendChild(left);
    card.appendChild(info);
    if (p.contract) card.appendChild(el("div", "note", "Contract (" + p.contract.tier + "): " + p.contract.lines.join("; ")));
    if (p.negotiate) {
      card.appendChild(el("h3", "", "Negotiate terms"));
      card.appendChild(el("div", "note", "Your standing has changed (" + (p.negotiate.why === "promotion" ? "you were promoted" : "your contract ended") + "). You may ask the elders for one concession, about " + Math.round(G.tournament.negotiateChance(p) * 100) + "% likely to succeed. A refusal costs merit."));
      G.tournament.negotiateOptions(p).forEach(o => { const r = el("div", "irow"), inf = el("div", "info"); inf.appendChild(el("div", "nm", o.label)); inf.appendChild(el("div", "ds", o.desc)); r.appendChild(inf); r.appendChild(button("Ask", bagAct(() => E.negotiate(o.id)))); card.appendChild(r); });
    }

    card.appendChild(el("h3", "", "Promotion"));
    if (!pr) card.appendChild(el("div", "note", "You hold the highest rank the sect can give."));
    else {
      const need = [];
      if (!pr.meritOk) need.push((pr.next.merit - p.merit) + " more merit");
      if (!pr.realmOk) need.push("the " + D.realms[pr.next.minRealm].name + " realm");
      const row = el("div", "irow");
      const left2 = el("div", "info");
      left2.appendChild(el("div", "nm", pr.next.name));
      left2.appendChild(el("div", "ds fxline", Object.keys(pr.next.mods).length ? I.modText(pr.next.mods) + " · " + pr.next.stipend + " gold a year" : pr.next.stipend + " gold a year"));
      left2.appendChild(el("div", "ds", pr.ready ? "Merit " + p.merit + "/" + pr.next.merit + ". The trial takes a year and failing hurts." : "Needs " + need.join(" and ") + " (merit " + p.merit + "/" + pr.next.merit + ")"));
      row.appendChild(left2);
      row.appendChild(button(pr.ready ? "Trial · " + Math.round(X.trialChance(p) * 100) + "%" : "Locked", takeSect(E.promotionTrial), !pr.ready || busy));
      card.appendChild(row);
    }

    const slots = X.missionsLeft(p), dutyUndone = X.dutyUndone(p);
    card.appendChild(el("h3", "", "Mission board"));
    const board = X.board(p);
    card.appendChild(el("div", "note", "You can take " + slots + " more mission" + (slots === 1 ? "" : "s") + " this year (up to " + X.missionsFor(p) + " at your rank). Missions do not use up the year, but they take the time you would have meditated. " + X.dutiesFor(p) + " compulsory: skip them and the sect takes merit and blood, and the longer you neglect them the worse it gets." + (p.pending ? " Finish what you are doing first." : "")));
    if (!board.length) card.appendChild(el("div", "note", "No missions are left on the board this year."));
    board.forEach(m => {
      const row = el("div", "irow");
      const left3 = el("div", "info");
      const n = el("div", "nm", m.name);
      n.appendChild(el("i", "risk-" + m.risk, " · " + RISK_LABEL[m.risk] + (m.long ? " · long" : "")));
      if (X.isDuty(p, m.id)) n.appendChild(el("i", "risk-high", " · compulsory"));
      left3.appendChild(n);
      left3.appendChild(el("div", "ds", m.desc));
      row.appendChild(left3);
      row.appendChild(button("Accept", takeSect(() => E.doMission(m.id)), busy));
      card.appendChild(row);
    });

    const roster = G.people.members(p);
    card.appendChild(el("h3", "", "Members (" + roster.length + ")"));
    card.appendChild(el("div", "note", "Seniors can teach and sponsor you; juniors can be mentored or bullied. Offend a senior and you may end up in a mock battle to the death."));
    roster.forEach(n => personRow(card, p, n));

    card.appendChild(el("h3", "", "Ranks"));
    sect.ranks.forEach((r, i) => {
      const row = el("div", "irow" + (i === X.rank(p) ? " worn" : ""));
      const l = el("div", "info");
      l.appendChild(el("div", "nm", (i + 1) + ". " + r.name));
      l.appendChild(el("div", "ds", (i ? "Merit " + r.merit + " · " + D.realms[r.minRealm].name + " · " : "") + r.stipend + " gold a year" + (Object.keys(r.mods).length ? " · " + I.modText(r.mods) : "")));
      row.appendChild(l);
      card.appendChild(row);
    });
  }

  /* ---------- death, saves ---------- */
  function showDeath() {
    closeBag();
    const p = S.p, hi = D.realms[p.highest].name;
    const cause = p.deathCause.charAt(0).toLowerCase() + p.deathCause.slice(1);
    const story = p.name + ", born with a " + D.roots[p.root].name + " root, " + (p.generation > 1 ? "of the bloodline's generation " + p.generation + ", " : "") + (p.sect ? "joined the " + p.sect + " and rose to " + X.rankName(p) : "wandered as a rogue cultivator") +
      ", reached the " + hi + " realm, and " + (p.retired ? "retired and passed the legacy on" : cause) + " at age " + p.age + ".";
    $("deathCard").innerHTML =
      "<h2>" + (p.retired ? "A Legacy Passed On" : "Your Life Has Ended") + "</h2>" +
      '<p class="big">' + esc(p.deathCause) + "</p><p>" + esc(story) + "</p>" +
      "<p>Age: " + p.age + " · Highest realm: " + esc(hi) + "<br>Events lived: " + p.eventCount +
      '<br>Karma earned: <b style="color:var(--gold)">+' + p.karmaGain + "</b> (total " + S.meta.karma + (G.karma.available(S.meta) ? ", " + G.karma.available(S.meta) + " to spend in the ☯ Karma tree" : "") + ")" +
        ((p.feats || []).length ? "<br>🏆 Achievements this life: " + p.feats.map(id => esc(AC.def(id).name)).join(", ") : "") + "</p>" +
      '<div class="btns" id="heirBtns"></div><div class="btns"><button class="primary" id="btnRe">' + (p.children.length ? "Reincarnate as a new soul" : "Reincarnate") + '</button><button id="btnClose">View Life Log</button></div>';
    const legacy = F.legacy(p);
    F.heirs(p).forEach(h => {
      const b = el("button", "gold", "Continue as " + h.name + " (" + h.rootName + ", talent " + h.talent + ")");
      b.onclick = () => reincarnate({ child: p.children[h.index], legacy });
      $("heirBtns").appendChild(b);
    });
    $("btnRe").onclick = () => reincarnate();
    $("btnClose").onclick = () => $("death").classList.add("hidden");
    $("death").classList.remove("hidden");
  }

  function reincarnate(heir) {
    $("death").classList.add("hidden");
    if (heir) {
      openVowPicker(S.p.vow, (vow, trial) => { S.newLife(heir, null, vow, trial); render(); });
      return;
    }
    openCreator((c, vow, trial) => { S.newLife(null, c, vow, trial); render(); }, S.p.vow);
  }

  function openVowPicker(defaultVow, done) {
    const o = $("creator"), card = $("creatorCard");
    const f = { vow: K.vows(S.meta).includes(defaultVow) ? defaultVow : K.defaultVow(S.meta), trial: null };
    const draw = () => {
      card.innerHTML = "";
      card.appendChild(el("h2", "", "A new life"));
      appendVowChoices(card, f, draw);
      appendTrialChoices(card, f, draw);
      const go = el("div", "btns");
      go.appendChild(button("Begin as heir", () => {
        const paid = f.trial ? K.acceptTrial(f.trial) : null;
        if (f.trial && !paid) { draw(); return; }
        o.classList.add("hidden"); done(f.vow, paid);
      }, !!(f.trial && K.available(S.meta) < K.trialDef(f.trial).cost)));
      go.firstChild.classList.add("primary"); card.appendChild(go);
      o.classList.remove("hidden");
    };
    draw();
  }

  /* ---------- character creator ---------- */
  const CR = { pool: 24, base: 45, maxAdd: 35, heavenly: 12, bg: { commoner: 0, merchant: 3, cultivator: 8 } };
  function openCreator(done, defaultVow) {
    const o = $("creator"), card = $("creatorCard"), roots = D.roots, heav = roots.length - 1;
    const bgs = D.paths.config.birth.backgrounds;
    const f = { name: "", gender: U.chance(0.5) ? "male" : "female", root: null, bg: "commoner", int: 0, luck: 0, looks: 0, talent: null, manual: null,
      vow: K.vows(S.meta).includes(defaultVow) ? defaultVow : K.defaultVow(S.meta), trial: null };
    const mans = G.paths.methods().filter(d => d.grade <= 2 && !d.talent && !d.chosen), offeredM = [];
    while (offeredM.length < 4 && mans.length) offeredM.push(mans.splice(U.rand(0, mans.length - 1), 1)[0]);
    const offered = [];
    const all = G.talents.all().filter(t => t.rarity === "common" || t.rarity === "rare");
    while (offered.length < 4 && all.length) offered.push(all.splice(U.rand(0, all.length - 1), 1)[0]);
    const cost = () => f.int + f.luck + f.looks + (f.root === heav ? CR.heavenly : 0) + (CR.bg[f.bg] || 0);
    const draw = () => {
      card.innerHTML = "";
      card.appendChild(el("h2", "", "A new life"));
      card.appendChild(el("p", "", "Let fate decide, or shape the soul yourself. Choosing costs points; you have " + CR.pool + "."));
      appendVowChoices(card, f, draw);
      appendTrialChoices(card, f, draw);
      const rnd = el("div", "btns");
      rnd.appendChild(button("🎲 Random life", () => {
        const paid = f.trial ? K.acceptTrial(f.trial) : null;
        if (f.trial && !paid) { draw(); return; }
        o.classList.add("hidden"); done(null, f.vow, paid);
      }, !!(f.trial && K.available(S.meta) < K.trialDef(f.trial).cost)));
      card.appendChild(rnd);
      card.appendChild(el("h3", "", "Customize (" + (CR.pool - cost()) + " points left)"));
      const nm = document.createElement("input"); nm.type = "text"; nm.maxLength = 24; nm.placeholder = "Name (blank = random)"; nm.value = f.name; nm.className = "creatorName";
      nm.oninput = () => { f.name = nm.value; };
      card.appendChild(nm);
      const g = el("div", "btnrow");
      ["male", "female"].forEach(x => g.appendChild(button((f.gender === x ? "● " : "○ ") + (x === "male" ? "Male" : "Female"), () => { f.gender = x; draw(); })));
      card.appendChild(g);
      card.appendChild(el("div", "note", "Birth family"));
      const b = el("div", "btnrow");
      bgs.forEach(x => b.appendChild(button((f.bg === x.id ? "● " : "○ ") + x.name.replace(/^an? /, "") + (CR.bg[x.id] ? " (" + CR.bg[x.id] + ")" : ""), () => { f.bg = x.id; draw(); })));
      card.appendChild(b);
      card.appendChild(el("div", "note", "Spiritual root"));
      const r = el("div", "btnrow");
      r.appendChild(button((f.root === null ? "● " : "○ ") + "Random", () => { f.root = null; draw(); }));
      roots.forEach((x, i) => r.appendChild(button((f.root === i ? "● " : "○ ") + x.name + (i === heav ? " (" + CR.heavenly + ")" : ""), () => { f.root = i; if (cost() > CR.pool) f.root = null; draw(); })));
      card.appendChild(r);
      [["int", "Intelligence"], ["looks", "Looks"], ["luck", "Luck"]].forEach(([k, label]) => {
        const row = el("div", "btnrow");
        row.appendChild(el("span", "ds", label + " " + (CR.base + f[k]) + " "));
        row.appendChild(button("−", () => { if (f[k] > -10) { f[k]--; draw(); } }));
        row.appendChild(button("+", () => { if (f[k] < CR.maxAdd && cost() < CR.pool) { f[k]++; draw(); } }));
        card.appendChild(row);
      });
      card.appendChild(el("div", "note", "Starting talent"));
      const t = el("div", "btnrow");
      t.appendChild(button((f.talent === null ? "● " : "○ ") + "Random", () => { f.talent = null; draw(); }));
      offered.forEach(x => t.appendChild(button((f.talent === x.id ? "● " : "○ ") + x.name, () => { f.talent = x.id; draw(); })));
      card.appendChild(t);
      if (f.talent) card.appendChild(el("div", "ds", G.talents.def(f.talent).desc));
      card.appendChild(el("div", "note", "Starting cultivation manual (a life allows " + D.paths.config.maxPaths + ")"));
      const mb = el("div", "btnrow");
      mb.appendChild(button((f.manual === null ? "● " : "○ ") + "Random", () => { f.manual = null; draw(); }));
      mb.appendChild(button((f.manual === "none" ? "● " : "○ ") + "None: keep my options open", () => { f.manual = "none"; draw(); }));
      offeredM.forEach(x => mb.appendChild(button((f.manual === x.id ? "● " : "○ ") + x.name, () => { f.manual = x.id; draw(); })));
      card.appendChild(mb);
      if (f.manual && f.manual !== "none") { const d = G.paths.def(f.manual); card.appendChild(el("div", "ds", G.paths.gradeName(d) + " grade, " + G.paths.typeName(d) + ". " + d.desc + " " + I.modText(d.mods, 1))); }
      const go = el("div", "btns");
      go.appendChild(button("✔ Begin this life", () => {
        const paid = f.trial ? K.acceptTrial(f.trial) : null;
        if (f.trial && !paid) { draw(); return; }
        o.classList.add("hidden");
        done({ name: f.name.trim() || null, gender: f.gender, root: f.root, bg: f.bg, intelligence: CR.base + f.int, luck: CR.base + f.luck, looks: CR.base + f.looks, talent: f.talent, manual: f.manual === null ? undefined : f.manual }, f.vow, paid);
      }, cost() > CR.pool || !!(f.trial && K.available(S.meta) < K.trialDef(f.trial).cost)));
      go.firstChild.classList.add("primary");
      card.appendChild(go);
    };
    draw();
    o.classList.remove("hidden");
  }

  function download(filename, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function wireFooter() {
    $("export").onclick = () => download("cultivation-life-save.json", S.exportSave());
    $("import").onclick = () => $("importFile").click();
    $("importFile").onchange = ev => {
      const f = ev.target.files[0];
      ev.target.value = "";
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (!confirm("Replace your current game with this save?")) return;
        const err = S.importSave(String(reader.result));
        if (err) { alert(err); return; }
        $("death").classList.add("hidden");
        closeBag();
        render();
      };
      reader.readAsText(f);
    };
    $("reset").onclick = () => {
      if (!confirm("Erase all progress, including karma, and start over?")) return;
      $("death").classList.add("hidden");
      closeBag();
      S.reset();
      render();
    };
    $("helpBtn").onclick = () => G.help.open();
    $("codexBtn").onclick = () => openBag("codex");
    const SG = G.settings;
    const refresh = () => {
      $("uiBtn").textContent = "🎨 UI: " + SG.currentTheme().name;
      $("soundBtn").textContent = "🔊 Sound: " + (SG.get("sound") ? "On" : "Off");
      if ($("animBtn")) $("animBtn").textContent = "⚔ Anim: " + (SG.get("battleAnim") !== false ? "On" : "Off");
      $("musicBtn").textContent = "🎵 Music: " + (SG.get("music") ? "On" : "Off");
      $("systemBtn").textContent = "🖥 System: " + (SG.get("system") ? "On" : "Off");
      $("textBtn").textContent = "Aa Text: " + SG.TEXT_SIZES[SG.get("textSize")];
    };
    $("uiBtn").onclick = () => { SG.set("uiTheme", (SG.get("uiTheme") + 1) % SG.UI_THEMES.length); refresh(); render(); };
    $("soundBtn").onclick = () => { SG.set("sound", !SG.get("sound")); refresh(); G.audio.play("good"); };
    if ($("animBtn")) $("animBtn").onclick = () => { SG.set("battleAnim", SG.get("battleAnim") === false); refresh(); };
    $("musicBtn").onclick = () => { SG.set("music", !SG.get("music")); refresh(); G.audio.syncMusic(); };
    $("systemBtn").onclick = () => { SG.set("system", !SG.get("system")); refresh(); render(); };
    $("textBtn").onclick = () => { SG.set("textSize", (SG.get("textSize") + 1) % SG.TEXT_SIZES.length); refresh(); };
    refresh();
    // Browsers only start audio after a tap, so the first tap also starts the music if it is on.
    document.addEventListener("click", ev => {
      if (!ev.target.closest || !ev.target.closest("button")) return;
      if (ev.target.closest("#soundBtn,#musicBtn")) return;
      G.audio.play("tap");
      if (SG.get("music")) G.audio.syncMusic();
    }, true);
    // "Install" appears when the browser says this page can be installed as an app.
    window.addEventListener("beforeinstallprompt", ev => {
      ev.preventDefault();
      $("installBtn").hidden = false;
      $("installBtn").onclick = () => { ev.prompt(); $("installBtn").hidden = true; };
    });
    $("bag").onclick = ev => { if (ev.target === $("bag")) closeBag(); }; // click outside to close
  }

  G.ui = {
    init() {
      buildStats();
      wireFooter();
      const fresh = !S.load();
      if (fresh) {
        openCreator((c, vow, trial) => {
          S.newLife(null, c, vow, trial); render();
          if (!G.settings.get("tutorialDone")) G.help.open();
        });
        return;
      }
      render();
      if (!G.settings.get("tutorialDone") && S.meta.lives <= 1 && S.p.age === 0) G.help.open();
    },
    render
  };
})();
