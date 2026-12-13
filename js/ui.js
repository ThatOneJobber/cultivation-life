/* Everything that touches the page. Reads state, draws it, and forwards
   button presses to the engine. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const D = G.data, S = G.state, E = G.engine, C = G.cond, I = G.items, X = G.sects, F = G.family, K = G.karma, AC = G.achievements, U = G.util;
  const $ = id => document.getElementById(id);

  const BARS = [
    ["health", "Health", "#e0605e"],
    ["intelligence", "Intelligence", "#5aa9e6"],
    ["luck", "Luck", "#d4af37"],
    ["karma", "Karma", "#b48ee0"],
    ["qi", "Qi", "#3ddc97"]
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

  function buildStats() {
    const box = $("stats");
    box.innerHTML = "";
    BARS.forEach(([k, label, color]) => {
      const r = el("div", "row");
      r.id = "row-" + k;
      r.innerHTML = "<span>" + label + '</span><div class="bar"><div class="fill" id="fill-' + k + '" style="background:' + color + '"></div></div><span class="val" id="val-' + k + '"></span>';
      box.appendChild(r);
    });
    const inv = el("div");
    inv.id = "inv";
    box.appendChild(inv);
  }

  function flash(k, v) {
    if (prev[k] !== undefined && prev[k] !== v) {
      const r = $("row-" + k);
      r.classList.remove("up", "down");
      void r.offsetWidth; // restart the animation
      r.classList.add(v > prev[k] ? "up" : "down");
    }
    prev[k] = v;
  }

  function render() {
    const p = S.p, m = S.meta;
    $("name").textContent = p.name;
    $("sub").textContent = "Age " + p.age + " / " + p.lifespan + " · " + realmLabel(p) + " · " + D.roots[p.root].name + " Root";
    auraFor(p);
    soundFor(p);
    $("meta").innerHTML = "Life #" + m.lives + "<br>Karma " + m.karma;

    // Bars show the effective value (equipment bonuses included).
    ["health", "intelligence", "luck", "karma"].forEach(k => {
      const v = C.value(p, k), bonus = v - p.stats[k];
      $("fill-" + k).style.width = v + "%";
      $("val-" + k).textContent = v;
      $("val-" + k).title = bonus ? "Base " + p.stats[k] + ", equipment " + (bonus > 0 ? "+" : "") + bonus : "";
      flash(k, v);
    });
    const need = D.realms[p.realm].need;
    $("fill-qi").style.width = (need == null ? 100 : Math.min(100, (p.qi / need) * 100)) + "%";
    $("val-qi").textContent = need == null ? "MAX" : p.qi + "/" + need;
    flash("qi", p.qi);

    const inv = $("inv");
    inv.innerHTML = "";
    const info = el("span");
    info.innerHTML = "Gold: <b>" + p.gold + "</b> · Sect: <b>" + esc(p.sect ? p.sect + " · " + X.rankName(p) : "None") + "</b>";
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
    const karmaBtn = el("button", "", "☯ Karma" + (K.available(S.meta) > 0 ? " (" + K.available(S.meta) + ")" : ""));
    karmaBtn.onclick = () => openBag("karma");
    btns.appendChild(karmaBtn);
    if (hasFamily(p)) {
      const famBtn = el("button", "", "👪 Family");
      famBtn.onclick = () => openBag("family");
      btns.appendChild(famBtn);
    }
    inv.appendChild(btns);

    const log = $("log");
    log.innerHTML = "";
    const nameIndex = buildNameIndex(p);
    p.log.slice(-150).forEach(e => {
      const d = el("div", "entry " + e.cls);
      d.appendChild(el("span", "age", "Age " + e.age));
      linkify(d, e.text, nameIndex);
      if (e.fx) d.appendChild(el("span", "fx", e.fx));
      if (e.report) {
        const det = document.createElement("details");
        det.className = "report";
        det.appendChild(el("summary", "", "Battle report"));
        e.report.forEach(t => det.appendChild(el("div", "", t)));
        d.appendChild(det);
      }
      log.appendChild(d);
    });
    log.scrollTop = log.scrollHeight;
    renderActions();
    // The engine knows nothing about the page, so the UI opens the death screen
    // the first time it draws a dead character (including after a reload or import).
    if (!p.alive && deathShownFor !== p) { deathShownFor = p; G.audio.play("death"); showDeath(); }
  }

  // The character's name glows in a colour that deepens with their realm.
  const AURA = ["#c9c9c9", "#9fe3c4", "#3ddc97", "#7fd7ff", "#6fa8ff", "#b48ee0", "#e58bd6", "#ff9d6b", "#ffcf5a", "#fff0a8", "#ffffff"];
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
    if (p.pending === G.raids.PENDING && p.raid) {
      const rc = G.raids.current(p), nm = rc.d.name;
      a.appendChild(el("div", "prompt", (rc.d.world ? "Another world: " : "Raid: ") + nm + " · floor " + (p.raid.floor + 1) + " of " + rc.total));
      a.appendChild(el("div", "ds", rc.d.rule || rc.d.intro));
      a.appendChild(el("div", "ds term", "Loot so far: " + rc.loot + " (lost if you fall)"));
      a.appendChild(el("div", "ds", (rc.next === "boss" ? "The master of this place waits." : "The passage continues.") + " Health " + p.stats.health + "."));
      addBtn(a, p.raid.floor + 1 >= rc.total ? "⚔ Face the master" : "➡ Press on", act(E.raidPress), "gold");
      addBtn(a, "🏃 Retreat with the loot", act(E.raidRetreat), "choice");
      return;
    }
    if (p.pending === "__manuals__" && p.manualOffer) {
      a.appendChild(el("div", "prompt", "The elders lay out their manuals. Choose one, or none (" + G.paths.count(p) + " of " + D.paths.config.maxPaths + " places used)"));
      p.manualOffer.forEach((o, i) => {
        const d = o.custom || G.paths.def(o.id), box = el("div", "offer standard");
        box.appendChild(el("div", "nm", d.name + " · " + (o.custom ? "written for you" : G.paths.typeName(d.type) + ", " + G.paths.gradeName(d.grade))));
        box.appendChild(el("div", "ds", d.desc));
        box.appendChild(el("div", "ds term", I.modText(d.mods, 1)));
        addBtn(box, "Take this manual", act(() => E.takeManual(i)), "choice");
        a.appendChild(box);
      });
      addBtn(a, "Take none, and wait for something better", act(E.declineManuals), "choice");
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
      ev.choices.forEach((c, i) => addBtn(a, G.people.fill(p, c.label), act(() => E.choose(i)), "choice", !C.testAll(p, c.if)));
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
    addBtn(a, X.dutyUndone(p) ? "Age Up ▶ (duty undone)" : "Age Up ▶", act(E.ageUp), "primary");
  }

  /* ---------- bag and market ---------- */
  function openBag(tab) {
    bagTab = tab || "bag";
    $("bag").classList.remove("hidden");
    renderBag();
  }
  function closeBag() { $("bag").classList.add("hidden"); }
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
    if (bagTab === "system" && !G.quests.enabled()) bagTab = "bag";
    
    const tabs = el("div", "tabs");
    [...(G.quests.enabled() ? [["system", "🖥 System"]] : []), ["bag", "🎒 Bag"], ["arts", "📜 Manuals"], ["sect", "🏯 Sect"], ["family", "👪 People"], ["act", "🧭 Do"], ["karma", "☯ Karma"], ["feats", "🏆 Feats"], ["market", "🏮 Market"]].filter(t => t[0] !== "sect" || p.sect).forEach(([id, label]) => {
      const b = el("button", bagTab === id ? "active" : "", label);
      b.onclick = () => { bagTab = id; renderBag(); };
      tabs.appendChild(b);
    });
    const x = el("button", "close", "✕");
    x.onclick = closeBag;
    tabs.appendChild(x);
    card.appendChild(tabs);

    if (bagTab === "system") {
      renderSystem(card, p);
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
          if (!(p.equip[d.slot] === d.id && p.inv[d.id] === 1)) btns.push(button("Sell", bagAct(() => E.sellItem(d.id))));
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
        const label = owned ? "Owned" : locked ? "Locked" : "Buy · " + d.price + "g";
        const row = itemRow(d, 0, [button(label, bagAct(() => E.buyItem(d.id)), owned || !E.canBuy(p, d))]);
        if (locked) row.querySelector(".info").appendChild(el("div", "ds", "Requires the " + D.realms[d.minRealm].name + " realm"));
        card.appendChild(row);
      });
      card.appendChild(el("h3", "", "Cultivation manuals"));
      card.appendChild(el("div", "note", "Great manuals are sold at ruinous prices, only to cultivators. You may follow at most " + D.paths.config.maxPaths + " in a lifetime, so think before you buy."));
      D.paths.paths.filter(d => d.kind === "base" && d.grade <= D.paths.config.shopMaxGrade && (!d.talent || G.talents.has(p, d.talent))).sort((a, b) => a.price - b.price).forEach(d => {
        const has = PA_has(p, d.id), label = has ? "Followed" : p.realm < 1 ? "Cultivators only" : "Buy · " + d.price + "g";
        const row = el("div", "irow"), info = el("div", "info");
        info.appendChild(el("div", "nm", d.name)).appendChild(el("i", "", " · " + D.paths.config.grades[d.grade - 1] + " · " + (d.ethos ? D.paths.ethos[d.ethos].name : "")));
        info.appendChild(el("div", "ds", d.desc));
        row.appendChild(info);
        row.appendChild(button(label, bagAct(() => E.buyPath(d.id)), has || !E.canBuyPath(p, d.id)));
        card.appendChild(row);
      });
      card.appendChild(el("h3", "", "Common manuals"));
      const cultivator = p.realm >= 1 || G.paths.count(p) > 0;
      if (!cultivator) card.appendChild(el("div", "note", "Nobody sells cultivation manuals to a mortal. You would have to be introduced, or find one."));
      else card.appendChild(el("div", "note", "Only common manuals are sold. Better ones are found in the world, and the best ones choose who follows them. They count toward the " + D.paths.config.maxPaths + " you may follow in a lifetime."));
      G.paths.methods().filter(d => d.price && cultivator && (!d.talent || G.talents.has(p, d.talent))).sort((a, b) => a.price - b.price).forEach(d => {
        const locked = p.realm < (d.minRealm || 0), has = PA_has(p, d.id);
        const label = has ? "Followed" : locked ? "Locked" : "Buy · " + d.price + "g";
        card.appendChild(methodRow(p, d, button(label, bagAct(() => E.buyPath(d.id)), has || locked || !E.canBuyPath(p, d.id))));
      });
    }
  }

  /* ---------- the System (manhwa-style status window) ---------- */
  function sysBar(label, value, max, color) {
    const r = el("div", "sysbar");
    r.innerHTML = "<span>" + label + '</span><div class="bar"><div class="fill" style="width:' + Math.max(0, Math.min(100, max ? value / max * 100 : 0)) + "%;background:" + color + '"></div></div><b>' + Math.round(value) + (max ? " / " + Math.round(max) : "") + "</b>";
    return r;
  }
  function renderSystem(card, p) {
    const C = G.cond, wrap = el("div", "syswin");
    wrap.appendChild(el("div", "systitle", "[ STATUS WINDOW ]"));
    wrap.appendChild(el("div", "sysname", p.name));
    wrap.appendChild(el("div", "sysline", "Age " + p.age + " / " + p.lifespan + " · " + realmLabel(p) + " · " + D.roots[p.root].name + " Root"));
    wrap.appendChild(sysBar("HP", p.stats.health, 100, "#e5645a"));
    const need = D.realms[p.realm].need;
    if (need != null) wrap.appendChild(sysBar("QI", p.qi, need, "#6fd7ff"));
    wrap.appendChild(sysBar("INT", C.value(p, "intelligence"), 100, "#b48ee0"));
    wrap.appendChild(sysBar("LUCK", C.value(p, "luck"), 100, "#ffcf5a"));
    wrap.appendChild(sysBar("KARMA", p.stats.karma, 100, "#3ddc97"));
    if (p.toxin) wrap.appendChild(sysBar("TOXIN", p.toxin, 100, p.toxin >= 70 ? "#ff4d4d" : "#b0c24a"));
    wrap.appendChild(el("div", "sysline", "Gold " + p.gold + " · Battles won " + (p.wins || 0) + (p.sect ? " · " + p.sect + ", rank " + p.rank : "")));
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
      nm.appendChild(el("i", "", " · " + PA.tierName(e.tier) + " (rank " + e.tier + "/" + cfg.tierNames.length + ") · " + cfg.grades[d.grade - 1] + (PA.isMethod(d) ? "" : " · great manual") + " · " + e.years + " yrs"));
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
  }
  const PA_has = (p, id) => G.paths.has(p, id);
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
    good: ["Path of the Righteous", "Powers that work while your karma is 60 or higher. Cost: you must keep your hands clean."],
    evil: ["Path of the Wicked", "Powers that work while your karma is 40 or lower. Cost: fate turns against you."],
    neutral: ["Path of Balance", "Powers that work while your karma stays between 41 and 59. Cost: little fire in battle."]
  };
  const BAND_NAME = { good: "righteous", evil: "wicked", neutral: "balanced" };

  function renderKarma(card, p) {
    const m = S.meta, b = K.band(p);
    card.appendChild(el("h3", "", "Karma Tree"));
    card.appendChild(el("div", "note", "Karma you earn when you die can buy permanent upgrades. You may follow only one vow (righteous, wicked or balanced). A path's bonuses work only while your karma in this life matches it, and every path has a price. Right now your karma is " + p.stats.karma + " (" + BAND_NAME[b] + "). You have " + K.available(m) + " karma to spend (" + m.karma + " earned in total)."));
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
        if (n.mods) lines.push("While " + BAND_NAME[n.branch] + ": " + I.modText(n.mods));
        if (n.always) lines.push("Always: " + I.modText(n.always));
        if (n.flow) lines.push((n.flow.gain !== undefined ? "Karma gains x" + n.flow.gain : "") + (n.flow.gain !== undefined && n.flow.loss !== undefined ? ", " : "") + (n.flow.loss !== undefined ? "karma losses x" + n.flow.loss : ""));
        lines.forEach(t => info.appendChild(el("div", "ds fxline", t)));
        row.appendChild(info);
        const why = K.blocked(m, n.id);
        row.appendChild(button(K.owned(m, n.id) ? "Owned" : why ? "Locked" : "Buy", () => { K.buy(n.id); S.save(); render(); renderBag(); }, !!why));
        if (why && why !== "owned") info.appendChild(el("div", "ds", why));
        card.appendChild(row);
      });
    });
    if (Object.keys(m.upgrades).length) {
      const rb = button("Forget all vows (refund " + Math.round((1 - D.karma.respecKeep) * 100) + "%)", () => { if (confirm("Forget every upgrade? You get back " + Math.round((1 - D.karma.respecKeep) * 100) + "% of the karma you spent.")) { K.respec(); S.save(); render(); renderBag(); } });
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

  const openPeople = {};
  function personRow(card, p, n) {
    const PP = G.people;
    const row = el("div", "irow person"), info = el("div", "info");
    row.dataset.pid = n.id;
    const rl = n.rel === "member" ? X.current(p).ranks[n.rank].name + (n.flags && n.flags.backer ? " · your backer" : "") : D.people.relations[n.rel].label;
    const nm = el("div", "nm", n.name);
    nm.appendChild(el("i", "", " · " + rl + (n.cultivator ? " · " + D.realms[n.realm].name : n.rel === "pet" ? " · " + (D.people.pets.find(x => x.id === n.species) || {}).name : n.rel === "child" || n.rel === "pet" ? "" : " · mortal")));
    info.appendChild(nm);
    let ds = "Bond " + n.bond + "/100 · age " + n.age;
    if (n.rel === "child") ds = D.roots[p.children[+n.id.split(":")[1]].root].name + " root · talent " + n.talent + "/100 · " + ds;
    if (n.rel === "pet" && n.level) ds += " · level " + n.level;
    if (n.rel === "partner" && n.pt) {
      const g = G.family.genes(n.pt, p);
      info.appendChild(el("div", "ds", D.roots[g.root].name + " root · intelligence " + g.intelligence + " · luck " + g.luck + " · " + g.look + " · from " + g.origin));
      if (g.talents.length) info.appendChild(el("div", "ds", "Talents: " + g.talents.map(id => G.talents.def(id).name).join(", ")));
    }
    if (n.rel === "child" && n.child && n.child.gifts) info.appendChild(el("div", "ds", "Gifts: intelligence " + n.child.gifts.intelligence + " · luck " + n.child.gifts.luck + (n.child.talents && n.child.talents.length ? " · talents " + n.child.talents.map(id => G.talents.def(id).name).join(", ") : "") + (n.child.note ? " · " + n.child.note : "")));
    info.appendChild(el("div", "ds", ds + (n.trait ? " · " + n.trait.replace("_", "-") : "")));
    if (n.cultivator && n.methods && n.methods.length) info.appendChild(el("div", "ds", "Manuals: " + n.methods.map(id => (G.paths.def(id) || { name: id }).name).join(", ")));
    const bar = el("div", "bondbar"); const fill = el("div", "bondfill"); fill.style.width = n.bond + "%"; bar.appendChild(fill); info.appendChild(bar);
    row.appendChild(info);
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

  function renderFamily(card, p) {
    const PP = G.people;
    card.appendChild(el("div", "note", "Time with people: " + PP.budget(p) + " of " + D.people.config.actionsPerYear + " this year left. Each person you spend time with changes how they feel about you."));
    const groups = PP.groups(p);
    if (!groups.length) card.appendChild(el("div", "note", "You are alone. Friends, rivals, mentors and pets may cross your path."));
    groups.forEach(g => {
      card.appendChild(el("h3", "", g.name + " (" + g.people.length + ")"));
      g.people.forEach(n => personRow(card, p, n));
    });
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
    if (heir) { S.newLife(heir); render(); return; }
    openCreator(c => { S.newLife(null, c); render(); });
  }

  /* ---------- character creator ---------- */
  const CR = { pool: 20, base: 40, maxAdd: 30, heavenly: 12, bg: { commoner: 0, merchant: 3, cultivator: 8 } };
  function openCreator(done) {
    const o = $("creator"), card = $("creatorCard"), roots = D.roots, heav = roots.length - 1;
    const bgs = D.paths.config.birth.backgrounds;
    const f = { name: "", gender: U.chance(0.5) ? "male" : "female", root: null, bg: "commoner", int: 0, luck: 0, talent: null, manual: null };
    const mans = G.paths.methods().filter(d => d.grade <= 2 && !d.talent && !d.chosen), offeredM = [];
    while (offeredM.length < 4 && mans.length) offeredM.push(mans.splice(U.rand(0, mans.length - 1), 1)[0]);
    const offered = [];
    const all = G.talents.all().filter(t => t.rarity === "common" || t.rarity === "rare");
    while (offered.length < 4 && all.length) offered.push(all.splice(U.rand(0, all.length - 1), 1)[0]);
    const cost = () => f.int + f.luck + (f.root === heav ? CR.heavenly : 0) + (CR.bg[f.bg] || 0);
    const draw = () => {
      card.innerHTML = "";
      card.appendChild(el("h2", "", "A new life"));
      card.appendChild(el("p", "", "Let fate decide, or shape the soul yourself. Choosing costs points; you have " + CR.pool + "."));
      const rnd = el("div", "btns");
      rnd.appendChild(button("🎲 Random life", () => { o.classList.add("hidden"); done(null); }));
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
      [["int", "Intelligence"], ["luck", "Luck"]].forEach(([k, label]) => {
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
        o.classList.add("hidden");
        done({ name: f.name.trim() || null, gender: f.gender, root: f.root, bg: f.bg, intelligence: CR.base + f.int, luck: CR.base + f.luck, talent: f.talent, manual: f.manual === null ? undefined : f.manual });
      }, cost() > CR.pool));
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
    const ST = G.settings;
    const refresh = () => {
      $("soundBtn").textContent = "🔊 Sound: " + (ST.get("sound") ? "On" : "Off");
      $("musicBtn").textContent = "🎵 Music: " + (ST.get("music") ? "On" : "Off");
      $("systemBtn").textContent = "🖥 System: " + (ST.get("system") ? "On" : "Off");
      $("textBtn").textContent = "Aa Text: " + ST.TEXT_SIZES[ST.get("textSize")];
    };
    $("soundBtn").onclick = () => { ST.set("sound", !ST.get("sound")); refresh(); G.audio.play("good"); };
    $("musicBtn").onclick = () => { ST.set("music", !ST.get("music")); refresh(); G.audio.syncMusic(); };
    $("systemBtn").onclick = () => { ST.set("system", !ST.get("system")); refresh(); render(); };
    $("textBtn").onclick = () => { ST.set("textSize", (ST.get("textSize") + 1) % ST.TEXT_SIZES.length); refresh(); };
    refresh();
    // Browsers only start audio after a tap, so the first tap also starts the music if it is on.
    document.addEventListener("click", ev => {
      if (!ev.target.closest || !ev.target.closest("button")) return;
      if (ev.target.closest("#soundBtn,#musicBtn")) return;
      G.audio.play("tap");
      if (ST.get("music")) G.audio.syncMusic();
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
      if (fresh) { S.newLife(); render(); openCreator(c => { if (c) { S.meta.lives--; S.newLife(null, c); } render(); }); }
      else render();
      if (!G.settings.get("tutorialDone") && S.meta.lives <= 1 && S.p.age === 0) G.help.open();
    },
    render
  };
})();
