/* The "How to play" guide. Shown once to new players and reopened with the ? Help button. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});
  const PAGES = [
    ["Welcome, cultivator", "You live a whole cultivator's life one year at a time. You will grow stronger, meet people, make hard choices and one day die. Nothing is permanent except what you carry into your next life: karma, your bloodline and your achievements. There is no ending to win, only how far each life goes."],
    ["Living a year", "<b>Age Up</b> moves one year forward and may bring an event with choices. <b>Meditate</b> (once a year) gains extra qi, with a small risk. <b>Seclude 10 yrs</b> skips ahead in quiet cultivation, stopping if something happens. Keep an eye on your <b>Health</b>: if it falls to 0, you die."],
    ["Activities", "The <b>Do</b> tab lists things to do with spare time, three a year: train in the wilds, hunt, tame beasts, explore, work, gamble, shop, or turn to crime. Risky ones can lead to battles; cruel ones cost karma."],
    ["Sects", "Recruiters judge you: talent, learning, a method of cultivation and your karma all count (the righteous want a clean name, the demonic a ruthless one). Once in, the <b>Sect</b> tab lists every member, from fresh recruits to the master. Seniors can teach you, sponsor you as a backer, or take offence: speak out of turn and you may face a mock battle to the death. Each year the board offers up to three missions, one of them compulsory (skip it and you lose merit). Some missions are long, with choices and fights along the way."],
    ["People", "Open the <b>People</b> tab to see your parents, brothers and sisters, partner, children, friends, rivals, mentors and pets. Each year you can spend time with a few of them: talk, give gifts, ask for help, train, spar, make peace, or worse. Bonds change how they treat you. People have their own stories: they fall ill, get into trouble, marry, betray, or die, and you choose how to respond. Pets give small bonuses once they trust you."],
    ["Battles", "Fights play out <b>automatically</b> using the arts you have equipped: attack, guard, heal, buff or curse. Open the <b>battle report</b> in the log to read how it went. Wounds carry over, and some fights are to the death."],
    ["Status effects", "Environments, poisons and failed breakthroughs can leave <b>status effects</b> (sickness, frostbite, qi deviation, heart demon, curses...). Each has a severity and a cost every year. Cure them with the right item, a cultivation path, or a sect service (medicinal elder, discipline, dark rite), or wait and hope. Some talents resist them."],
    ["Sect life", "Rank brings perks: yearly <b>affairs</b> you may attend, <b>land</b> and <b>disciples</b> that pay gold and merit, treasury and council actions. Outer disciples receive a personal common manual. When you are promoted or your contract expires you may <b>negotiate new terms</b>."],
    ["Recruiters &amp; family", "Recruiters judge your cultivation, family wealth, talent, tournament placing, unusually high stats and how you fight; each sect weighs these differently and tells you what caught their eye. Children blend both parents' root, mind, luck and talents, exaggerated: prodigies happen. Partners have their own root, talents and background."],
    ["Raids &amp; gates", "From the Do tab you can <b>delve a dungeon</b> fit for your realm. A raid is a run of floors: fights, traps, treasure and shrines, ending with a boss. After each floor you choose to press on or retreat with the loot; if you fall, the loot is gone. Rarely a <b>gate</b> opens to another world with its own rules and rewards."],
    ["Battle strategies", "Battles play out automatically, but how you fight is yours to shape. <b>Strategies</b> from Chinese and European military tradition (Sun Tzu, the Thirty-Six Stratagems, Hannibal, Clausewitz and more) are learned over a lifetime through insight, study, victories and events. Equip them in the Arts tab; they level up with use. You can also keep individual skills out of your battles."],
    ["Equipment", "Gear now has six slots (weapon, armor, helm, boots, talisman, ring). Pieces can be <b>refined</b> up to +5 with gold, spare gear can be sold, and wearing 2 or 3 pieces of a <b>set</b> grants a bonus. <b>Equip best</b> dresses you in your strongest gear."],
    ["Paths", "Great manuals are <b>cultivation paths</b>: you can follow only <b>three in a lifetime</b>. Practice and realm unlock tiers, each guarded by a tribulation. At each tier you choose skills. Some skill combinations secretly evolve the path. Two strong paths may be merged into a hybrid by a clever mind. Your paths also shape your <b>nature</b>, and events offer choices that fit it."],
    ["Pills", "Every pill adds <b>toxin</b> (see the System tab). It fades about 8 a year. At 70+ it hurts you, and past 100 you can die of an overdose. Antidotes and purging pills clear it."],
    ["System", "The <b>System</b> shows your status, talents and skills, and hands out <b>quests</b> with deadlines and rewards. Some people are born with <b>talents</b> suited to a path such as blood cultivation or beast taming."],
    ["Tournament", "At 18, if you have no sect, the great sects hold a tournament. Do well and recruiters offer <b>contracts</b>. Read the terms: harsh ones bind you for years and take dues, and breaking them costs health. Place high or be exceptionally talented and the terms improve. Befriend someone and you may later <b>propose</b>."],
    ["Breakthroughs", "Your <b>qi bar</b> fills as you cultivate. When it is full, <b>Attempt Breakthrough</b> to reach the next realm, which gives you more lifespan, power and art slots. Pills improve the odds. Failure hurts, so heal first if you are wounded."],
    ["Gear and arts", "Open <b>🎒 Bag</b> to use pills and equip a weapon, armor, talisman and ring. <b>📜 Arts</b> are techniques you practice and level up. You can equip only a few at a time. The <b>🏮 Market</b> sells common goods and arts for gold. Rarer treasures turn up in events."],
    ["People and places", "Many events can lead you into a <b>sect</b> with ranks, stipends and a mission board, or to a <b>partner and children</b> (👪 Family). Your children can carry on your bloodline when you die, or when you choose to retire."],
    ["After death", "When you die you earn <b>karma</b>. Spend it in the <b>☯ Karma</b> tree: pick one vow (righteous, wicked or balanced) and its bonuses work while your karma matches. <b>🏆 Feats</b> are permanent achievements that pay extra karma."],
    ["Tips", "Meditate most years and rest when health is low. Carry a few healing pills. Not every choice has a safe option. Your save lives in this browser, so use <b>Export Save</b> now and then to keep a backup. You can reopen this guide any time with <b>? Help</b>."]
  ];
  let page = 0;

  function render() {
    const card = document.getElementById("helpCard"), last = page === PAGES.length - 1;
    card.innerHTML = "<h2>" + PAGES[page][0] + "</h2><p>" + PAGES[page][1] + "</p>" +
      '<div class="dots">' + PAGES.map((_, i) => '<span class="' + (i === page ? "on" : "") + '"></span>').join("") + "</div>" +
      '<div class="btns"><button class="primary" id="helpNext">' + (last ? "Begin" : "Next") + "</button>" +
      (page > 0 ? '<button id="helpPrev">Back</button>' : "") + (last ? "" : '<button id="helpSkip">Skip</button>') + "</div>";
    document.getElementById("helpNext").onclick = () => (last ? close() : (page++, render()));
    const prev = document.getElementById("helpPrev"); if (prev) prev.onclick = () => { page--; render(); };
    const skip = document.getElementById("helpSkip"); if (skip) skip.onclick = close;
  }
  function open() { page = 0; document.getElementById("help").classList.remove("hidden"); render(); }
  function close() { document.getElementById("help").classList.add("hidden"); G.settings.set("tutorialDone", true); }

  G.help = { open, close, PAGES };
})();
