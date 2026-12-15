/* Original 16-bit style xianxia pixel art for the animated battle scene.
   UI-only (touches <canvas>); never loaded in Node tools/vm or tools/build.js.
   Includes: 7 context backdrops, player cultivator (3 alignments + realm aura),
   all enemy kinds (beast, spirit, human, construct, boss beasts & humanoid bosses)
   with element tinting (fire/poison/ice/ghost), summons, and icons for every rider. */
(function () {
  const G = (globalThis.Game = globalThis.Game || {});

  function paintGrid(rows, pal, scale) {
    const h = rows.length, w = rows[0].length, sc = scale || 1;
    const cv = document.createElement("canvas");
    cv.width = w * sc;
    cv.height = h * sc;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) {
      const r = rows[y];
      for (let x = 0; x < w; x++) {
        const ch = r[x];
        if (ch === "." || !pal[ch]) continue;
        ctx.fillStyle = pal[ch];
        ctx.fillRect(x * sc, y * sc, sc, sc);
      }
    }
    return cv;
  }

  /* ---------- Realm & Alignment Palettes ---------- */
  const ALIGN_PAL = {
    orthodox: { R: "#e9eff7", r: "#a8c0df", S: "#5b82b8", T: "#2f4e7c", B: "#3a2920" },
    demonic:  { R: "#461b26", r: "#2b1018", S: "#b82d3f", T: "#6e1320", B: "#1b0e12" },
    rogue:    { R: "#8a6849", r: "#5e432d", S: "#c49b5a", T: "#3e2b1d", B: "#2a1d14" }
  };
  const AURA_COLS = ["#7f8c8d", "#4fc98a", "#5ca8f5", "#b278f5", "#f0c654"];
  const auraColor = realm => AURA_COLS[Math.min(AURA_COLS.length - 1, Math.floor((realm || 0) / 2))];

  /* ---------- 1. Player Sprite (24x24 grid, 3/4 rear cultivator with slung sword) ---------- */
  const PLAYER_GRID = [
    ".........OOOO...........",
    "........OHhhHO..........",
    ".......OHhhhhHO.........",
    ".......OHKkkKHO.........",
    ".......OHhhhhHO.OO......",
    "......OOOHhhHO.OggO.....",
    ".....ObbOssssOOggO......",
    "....ObbORRRRRROgO.......",
    "....ObORRRRRRRrO........",
    "...OOORrrSSSSrrRO.......",
    "...ORRRrSTTTTSrRRO......",
    "..ORRRRrSTTTTSrrRRO.....",
    "..ORrrRrSSSSSSrRrRO.....",
    "..OrrRRrrrrrrRRRRrO.....",
    "..O.ORRRRRRRRRRrROO.....",
    "....ORRRrrrRRRRrO.......",
    "....ORRrr.rRRRrrO.......",
    "....ORrr..rRRRRrO.......",
    "....ORr...rRRrrRO.......",
    "...OBBO...OBBOOBO.......",
    "...OBbO...OBbO..........",
    "...OOOO...OOOO..........",
    "........................",
    "........................"
  ];

  /* ---------- 2. Enemy Grids (24x24, left-facing) ---------- */
  const BEAST_GRID = [
    "................OO..OO..",
    "...............OaO.OaO..",
    "..............OaaOOaaO..",
    ".............OaaaaaaaO..",
    "............OaaEEaaaO...",
    ".........OOOaaaaaaaaOO..",
    "........OaaaaaaaaaaaaO..",
    "......OOaaWWaaaaaaaaaOO.",
    ".....OaaOOaaaaaaaaaaaaO.",
    "....OOOO.OaaaaabbbbaaaO.",
    "........OaaaaaabbbbaaaO.",
    ".......OaaaaaaabbbaaaaaO",
    "......OaaOOOaaaaaaaaaaaO",
    ".....OaaO...OaaaaaaaaOO.",
    "....OaaO....OaaOOaaaO...",
    "....OaO.....OaO..OaaO...",
    "...OaaO....OaaO..OaaO...",
    "...OWWO....OWWO..OWWO...",
    "...OOOO....OOOO..OOOO...",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................"
  ];

  const BOSS_BEAST_GRID = [
    "............OO.....OO...",
    "...........OYYO...OYYO..",
    "..........OaaYO..OaaYO..",
    ".........OaaaaOOOOaaaO..",
    "........OaaaEEaaaaaaaOO.",
    ".......OOaaaaaaaaaaaaWW.",
    "......OaaWWaaaaaaaaaWWO.",
    "....OOO..OaaabbbbbbaaaO.",
    "..OOaaO..OaaabbbbbbbaaaO",
    ".OWWaaOO.OaaYYbbbbbYYaaO",
    "..OOOO.OOaaaaaaaaaaaaaaa",
    "......OaaaaaaaaaaaaaaaOO",
    ".....OaaaaOOOOOOOOaaaaO.",
    "....OaaaO.........OaaaO.",
    "...OaaaO..........OaaaO.",
    "...OaOO...........OOaOO.",
    "..OWWO.............OWWO.",
    "..OOOO.............OOOO.",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................"
  ];

  const SPIRIT_GRID = [
    ".........OOOOOO.........",
    ".......OOssssssOO.......",
    "......OssssssssssO......",
    ".....OssssssSSssssO.....",
    "....OssssOOsssOOsssO....",
    "....OsssOEEOsOEEOsssO...",
    "....OssssOOsssOOsssO....",
    "....OssssssssssssssO....",
    "...OsssSSssssssSSsssO...",
    "...OsssSssssssssSsssO...",
    "..OssssSssssssssSssssO..",
    "..OsssssSSSSSSSSsssssO..",
    "..OssssssssssssssssssO..",
    "...OsssSSssssssSSsssO...",
    "...OsssSssOssOssSsssO...",
    "....OsssO.OssO.OsssO....",
    "....OsssO..OO..OsssO....",
    ".....OsssO....OsssO.....",
    "......OssO....OssO......",
    ".......OO..OO..OO.......",
    "..........O..O..........",
    "........................",
    "........................",
    "........................"
  ];

  const HUMAN_GRID = [
    ".........OOOOOO.........",
    "......OOOhhhhhhOOO......",
    "....OOhhhhhhhhhhhhOO....",
    "...ObbbbbbbbbbbbbbbbO...",
    "....OOOOOffffffOOOOO....",
    "........OffEEffO........",
    ".......OOffffffOO.......",
    "......OaaRRRRRRaaO......",
    "..OO.OaaaRRRRRRaaaO.....",
    ".OGGOOaaaRrrRRRaaaO.....",
    "OGgGOOaaaSSSSSSaaaO.....",
    ".OGOO.OaaRRRRRRaaO......",
    "......OaaRRrrRRaaO......",
    "......O..OrrrrrOO.......",
    ".........ORrRRrO........",
    "........ORRrrRRrO.......",
    "........ORrr.rRrO.......",
    ".......OBBO...OBBO......",
    ".......OBbO...OBbO......",
    ".......OOOO...OOOO......",
    "........................",
    "........................",
    "........................",
    "........................"
  ];

  const CONSTRUCT_GRID = [
    ".......OOOOOOOOOO.......",
    "......ORRRRRRRRRRO......",
    ".....ORRsOOOOOOsRRO.....",
    ".....ORROEEOOEEORRO.....",
    ".....ORRsOOOOOOsRRO.....",
    "...OOORRRRRRRRRRRROOO...",
    "..ORRRRrCCCCCCCCrRRRRO..",
    ".ORRrrRRrCCCCCCrRRrrRRO.",
    ".ORRrrRRRrrCCrrRRRrrRRO.",
    ".ORRrrRRRRRRRRRRRRrrRRO.",
    ".ORRO.ORRsRRRRRsRRO.ORRO",
    ".OBBO.ORRRRRRRRRRRO.OBBO",
    ".OOOO..OrrRRRRRrrO..OOOO",
    ".......ORrRO.ORrRO......",
    ".......ORrRO.ORrRO......",
    ".......ORrRO.ORrRO......",
    "......OORrRO.ORrROO.....",
    "......OBBBBO.OBBBBO.....",
    "......OOOOOO.OOOOOO.....",
    "........................",
    "........................",
    "........................",
    "........................",
    "........................"
  ];

  const BOSS_GRID = [
    "......OO........OO......",
    ".....OGGO..OO..OGGO.....",
    ".....OGgOOGYYGOOGgO.....",
    "......OOGGGGGGGGOO......",
    "......OOOhhhhhhOOO......",
    ".......OOffEEffOO.......",
    "......OOOffffffOOO......",
    "....OOaaRRRRRRRRaaOO....",
    "..OOaaaRRRRSSRRRRaaaOO..",
    ".OGGOaaRRRSSSSRRRaaOGGO.",
    "OGgGOaaRRRrrrrRRRaaOGgO.",
    ".OGOO.OaaRRRRRRaaO..OO..",
    ".....OaaaRRrrRRaaaO.....",
    "....OaaaORRrrRROaaaO....",
    "....Oaa.ORRRRRRO.aaO....",
    "....OO..ORRrrRRO..OO....",
    "........ORr..rRO........",
    ".......OBBO..OBBO.......",
    ".......OBbO..OBbO.......",
    ".......OOOO..OOOO.......",
    "........................",
    "........................",
    "........................",
    "........................"
  ];

  const SUMMON_GRID = [
    "......OOOO......",
    "....OOssssOO....",
    "...OssssssssO...",
    "..OssOEEssEEO...",
    "..OssssssssssO..",
    "...OssssssssO...",
    "....OOssssOO....",
    "......OsssO.....",
    ".......OssO.....",
    "........OO......"
  ];

  function detectElement(opts) {
    const tag = [opts.id || "", opts.name || "", ...(opts.methods || [])].join(" ");
    if (/fire|flame|blazing|crimson_lotus|heart_of_the_sun|dragon/i.test(tag)) return "fire";
    if (/poison|venom|toxin|thorn_vine|ever_spring/i.test(tag)) return "poison";
    if (/frost|ice|qilin|snow|glacial/i.test(tag)) return "ice";
    if (/thunder|lightning|storm/i.test(tag)) return "thunder";
    if (/blood|crimson/i.test(tag)) return "blood";
    return "none";
  }

  function spriteFor(kind, id, opts) {
    opts = opts || {};
    if (kind === "player") {
      const a = ALIGN_PAL[id] || ALIGN_PAL.rogue;
      const pal = Object.assign({
        O: "#17111a", H: "#2a2029", h: "#41323d", K: "#e8c8a2", k: "#c49c74",
        s: "#d9c28e", g: "#b7c9d8"
      }, a);
      const cv = paintGrid(PLAYER_GRID, pal, 4);
      const ctx = cv.getContext("2d");
      if (opts.realm > 0) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = auraColor(opts.realm);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cv.width * 0.46, cv.height * 0.88, cv.width * 0.3, cv.height * 0.09, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return cv;
    }
    if (kind === "summon") {
      const pal = id ? { O: "#2b1d0c", s: "#f6d776", E: "#ffffff" } : { O: "#142636", s: "#6de1ff", E: "#e6fbff" };
      return paintGrid(SUMMON_GRID, pal, 4);
    }

    const ek = kind === "enemy" ? id : kind;
    const elem = detectElement(opts);
    const isBoss = !!opts.boss;

    if (ek === "construct") {
      const pal = elem === "fire"
        ? { O: "#1d1212", R: "#8c4b41", r: "#5e2d26", s: "#b86b5c", C: "#ff8c42", E: "#ffe074", B: "#3a1e1a" }
        : elem === "ice"
          ? { O: "#131c26", R: "#5e7a99", r: "#3d546e", s: "#92b3d4", C: "#78e5ff", E: "#ffffff", B: "#283647" }
          : { O: "#191c22", R: "#7c8699", r: "#515a6b", s: "#a9b5cc", C: "#5cf0e3", E: "#fff4a8", B: "#333945" };
      return paintGrid(CONSTRUCT_GRID, pal, 4);
    }

    if (ek === "spirit") {
      const pal = elem === "fire"
        ? { O: "#260f0d", s: "#e0533c", S: "#ff9b5e", E: "#fff5b8" }
        : elem === "poison"
          ? { O: "#0f2414", s: "#41b853", S: "#9ef58e", E: "#f2ff9e" }
          : elem === "ice"
            ? { O: "#102033", s: "#6ec8f5", S: "#c4ecff", E: "#ffffff" }
            : elem === "blood"
              ? { O: "#210c14", s: "#9aa4b2", S: "#c43f54", E: "#ff5c6c" }
              : { O: "#1b1f26", s: "#8d96a5", S: "#c4ccd9", E: "#d9f4ff" };
      return paintGrid(SPIRIT_GRID, pal, 4);
    }

    if (ek === "beast") {
      let pal;
      if (elem === "fire") pal = { O: "#240d0c", a: "#e34f36", b: "#942117", E: "#ffe666", W: "#ffbe7a", Y: "#ffaa33" };
      else if (elem === "poison") pal = { O: "#0e1f12", a: "#46b857", b: "#1d6329", E: "#d9ff66", W: "#bfe8c1", Y: "#7cf266" };
      else if (elem === "ice") pal = { O: "#102133", a: "#6ec8f5", b: "#2c6ea8", E: "#ffffff", W: "#dcf4ff", Y: "#a8e6ff" };
      else if (/tiger/i.test(opts.id || "")) pal = { O: "#181014", a: "#e39c4c", b: "#2f1b13", E: "#fff076", W: "#efe7d8", Y: "#ffd966" };
      else if (/bear/i.test(opts.id || "")) pal = { O: "#141012", a: "#634b3f", b: "#3b2a22", E: "#ffaa4a", W: "#d9cbb8", Y: "#d99f5e" };
      else if (/fox/i.test(opts.id || "")) pal = { O: "#1d1424", a: "#b47ec9", b: "#6c3f80", E: "#fff2a6", W: "#f2e6fa", Y: "#e3b8ff" };
      else pal = { O: "#15131c", a: "#6f778d", b: "#474c5e", E: "#ffcf4d", W: "#e8ebf2", Y: "#d6b85a" };
      return paintGrid(isBoss ? BOSS_BEAST_GRID : BEAST_GRID, pal, 4);
    }

    // human / bandit / demonic / person / sovereign boss
    const demon = /demonic|blood|cult|renegade|heretic/i.test(opts.id || "");
    let pal;
    if (elem === "fire") {
      pal = { O: "#1f0e0e", h: "#4a1b1b", b: "#702419", f: "#e2b290", E: "#ffe266", a: "#a83324", R: "#d94534", r: "#8c1f16", S: "#f5c249", G: "#ffd580", g: "#fff6cc", B: "#291111", Y: "#ff9d3b" };
    } else if (elem === "poison") {
      pal = { O: "#0f1e13", h: "#233b27", b: "#1e5229", f: "#d9bd96", E: "#b5ff5c", a: "#327a41", R: "#3ea652", r: "#20592b", S: "#a4e866", G: "#bfe8c9", g: "#ecffef", B: "#182b1d", Y: "#82e86b" };
    } else if (elem === "ice") {
      pal = { O: "#101b29", h: "#283c54", b: "#2e5e8a", f: "#e4ceb4", E: "#8ce8ff", a: "#4284ba", R: "#64b6e8", r: "#2d6896", S: "#d4f0ff", G: "#bde6ff", g: "#ffffff", B: "#1b2c3d", Y: "#9ee8ff" };
    } else if (demon) {
      pal = { O: "#170e14", h: "#3a1e28", b: "#261219", f: "#dcb290", E: "#ff4f5e", a: "#522531", R: "#8a2232", r: "#52141e", S: "#d4af52", G: "#cfd6e0", g: "#f5f8fc", B: "#201317", Y: "#e35b6a" };
    } else {
      pal = { O: "#171411", h: "#b88e52", b: "#6e4e28", f: "#e2ba94", E: "#241914", a: "#4e5c6b", R: isBoss ? "#3a4d78" : "#59483b", r: isBoss ? "#25314f" : "#3a2e25", S: "#d6a449", G: "#c3cdd9", g: "#eef3f7", B: "#261b14", Y: "#f2cd5c" };
    }
    return paintGrid(isBoss ? BOSS_GRID : HUMAN_GRID, pal, 4);
  }

  /* ---------- 3. Seven Pixel Backdrops (160x96 quantized to 320x192) ---------- */
  function pickBackdropKey(context) {
    const c = context || {};
    const tag = [c.raid || "", c.id || "", c.kind || ""].join(" ");
    if (/clockwork_heaven|tribulation|void_roc|ancient_sovereign|thunder_eagle/i.test(tag)) return "tribulation";
    if (/miasma_swamp|venom|serpent|python/i.test(tag)) return "swamp";
    if (/frozen_world|dragon_tomb|wolf_den|sunken_vault|ghost_hell|ghost|wraith|corpse|construct|formation_guardian|stone_giant|flame_lizard/i.test(tag)) return "cave";
    if (/mirror_court|blood_cathedral/i.test(tag) || (c.sect && c.kind === "human")) return "courtyard";
    if (c.kind === "human" && !c.raid) return "town";
    if (c.kind === "beast" && !c.world) return "bamboo";
    return "mountain";
  }

  function sceneFor(context) {
    const cv = document.createElement("canvas");
    cv.width = 320;
    cv.height = 192;
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x * 2, y * 2, w * 2, h * 2); };
    const mode = pickBackdropKey(context);

    if (mode === "tribulation") {
      ["#15142b", "#201c3d", "#2c2552", "#3a2f66", "#4c3b7a", "#634c8f"].forEach((col, i) => px(0, i * 10, 160, 10, col));
      // Lightning bolts
      const bolt = (bx) => {
        px(bx, 0, 2, 16, "#fff5b8"); px(bx - 3, 14, 5, 2, "#fff5b8");
        px(bx - 3, 16, 2, 14, "#ffe25c"); px(bx - 3, 28, 6, 2, "#ffe25c");
        px(bx + 1, 30, 2, 18, "#ffd43b");
      };
      bolt(38); bolt(122);
      // Cracked stone altar & floating rune stones
      px(18, 28, 7, 10, "#2f2a4d"); px(132, 22, 8, 12, "#2f2a4d");
      px(0, 62, 160, 34, "#3b354d");
      px(0, 62, 160, 3, "#6d608c");
      for (let i = 0; i < 160; i += 16) px(i, 66, 1, 30, "#292338");
      for (let i = 0; i < 28; i++) px((i * 37) % 156, 68 + ((i * 19) % 24), 3, 1, "#544c6e");
      return cv;
    }

    if (mode === "swamp") {
      ["#1e2e2a", "#263b34", "#2f4a3f", "#3b5c4d", "#4c705d", "#628770"].forEach((col, i) => px(0, i * 10, 160, 10, col));
      // Distant cypress silhouettes & mist
      [14, 42, 118, 145].forEach(tx => {
        px(tx, 26, 4, 36, "#17241e");
        px(tx - 6, 24, 16, 6, "#1c2b23");
        px(tx - 3, 20, 10, 4, "#23362c");
      });
      px(0, 50, 160, 10, "rgba(162,217,172,0.28)");
      // Mire & poison pools
      px(0, 62, 160, 34, "#283b2c");
      px(0, 62, 160, 3, "#3b5e3d");
      [[22, 72, 26, 6], [96, 78, 32, 7], [58, 86, 24, 4]].forEach(([x, y, w, h]) => {
        px(x, y, w, h, "#459c56"); px(x + 4, y + 2, 2, 1, "#9eff8f"); px(x + w - 8, y + 3, 2, 1, "#9eff8f");
      });
      return cv;
    }

    if (mode === "cave") {
      ["#131726", "#1a2033", "#222940", "#2a334d", "#333f5e", "#3d4c6e"].forEach((col, i) => px(0, i * 10, 160, 10, col));
      // Stalactites hanging cleanly from ceiling (anchored at y=0)
      [12, 28, 49, 76, 98, 121, 144].forEach((sx, idx) => {
        const len = 14 + (idx % 3) * 8;
        px(sx, 0, 6, Math.floor(len * 0.55), "#121521");
        px(sx + 1, 0, 4, Math.floor(len * 0.8), "#1d2236");
        px(sx + 2, 0, 2, len, "#28304a");
      });
      // Glowing crystals on cave floor flanks
      const crystal = (cx, cy, c1, c2) => {
        px(cx, cy, 4, 12, c1); px(cx + 1, cy + 2, 2, 8, c2);
        px(cx + 4, cy + 5, 3, 7, c1); px(cx + 5, cy + 6, 1, 5, c2);
      };
      const frost = /frozen|ice/i.test((context && context.raid) || "");
      crystal(12, 52, frost ? "#42a5db" : "#3dc79b", frost ? "#c4f2ff" : "#b8ffe5");
      crystal(138, 50, frost ? "#42a5db" : "#7b5be0", frost ? "#c4f2ff" : "#e3c7ff");
      px(0, 62, 160, 34, "#404354");
      px(0, 62, 160, 3, "#5d6278");
      for (let i = 0; i < 36; i++) px((i * 31 + 5) % 156, 68 + ((i * 13) % 25), 3, 1, i % 2 ? "#2f3240" : "#565a70");
      return cv;
    }

    if (mode === "courtyard") {
      ["#3b5375", "#516c91", "#6c87a8", "#94a4b8", "#c2b3a3", "#dfc6a6"].forEach((col, i) => px(0, i * 10, 160, 10, col));
      // Grounded distant hall wall & curved eaves
      px(18, 42, 124, 20, "#dfd7c4");
      px(14, 38, 132, 5, "#2f3a4a");
      px(24, 34, 112, 4, "#232c38");
      // Vermilion sect pillars grounded directly to courtyard tiles at y=62
      [22, 52, 102, 132].forEach(rx => { px(rx, 43, 5, 19, "#8c2626"); px(rx + 1, 43, 1, 19, "#ba3a3a"); });
      px(72, 46, 16, 16, "#4d3524");
      // Paved courtyard stone slabs
      px(0, 62, 160, 34, "#968a78");
      px(0, 62, 160, 2, "#6b6153");
      for (let y = 70; y < 96; y += 8) px(0, y, 160, 1, "#7a6f60");
      for (let x = 16; x < 160; x += 24) px(x, 64, 1, 32, "#7a6f60");
      return cv;
    }

    if (mode === "town") {
      ["#5789b8", "#6d9ec9", "#86b3d9", "#a3c9e8", "#c4dff2", "#dfeef7"].forEach((col, i) => px(0, i * 10, 160, 10, col));
      px(24, 10, 26, 4, "#f4f8fc"); px(108, 14, 30, 4, "#f4f8fc");
      // Left & right town shops grounded at y=62
      const house = (hx, w, h, roof) => {
        const y = 62 - h;
        px(hx, y + 6, w, h - 6, "#d9ccb4");
        px(hx - 2, y + 2, w + 4, 5, roof);
        px(hx + 2, y, w - 4, 3, roof);
        px(hx + 4, y + 10, 6, 7, "#4d3a2c");
        px(hx + w - 10, y + 10, 5, 5, "#ffe49e");
      };
      house(4, 32, 34, "#7a362e"); house(38, 22, 26, "#4c5c6e");
      house(102, 24, 28, "#5c4a38"); house(128, 28, 36, "#7a362e");
      // Cobble road
      px(0, 62, 160, 34, "#8c7f6c");
      px(0, 62, 160, 3, "#586e46");
      for (let i = 0; i < 40; i++) px((i * 23 + 9) % 154, 67 + ((i * 15) % 26), 4, 2, i % 2 ? "#736756" : "#a39682");
      return cv;
    }

    if (mode === "bamboo") {
      ["#385947", "#487059", "#5b876d", "#729e82", "#8fb89b", "#b0d1b8"].forEach((col, i) => px(0, i * 10, 160, 10, col));
      // Tall bamboo stalks anchored into the ground
      [8, 18, 29, 44, 114, 128, 140, 151].forEach((bx, idx) => {
        const col = idx % 2 ? "#254d34" : "#336946";
        px(bx, 6, 3, 56, col);
        for (let y = 14; y < 60; y += 9) px(bx - 1, y, 5, 1, "#183322");
        px(bx - 4, 10 + (idx % 3) * 6, 5, 2, "#3f7d53");
        px(bx + 2, 16 + (idx % 3) * 5, 6, 2, "#3f7d53");
      });
      px(0, 62, 160, 34, "#546b43");
      px(0, 62, 160, 3, "#3b522e");
      for (let i = 0; i < 36; i++) px((i * 27) % 156, 68 + ((i * 13) % 25), 4, 1, i % 2 ? "#425734" : "#6a8254");
      return cv;
    }

    // Default fallback: Misty Mountain Peak (clean sky, no detached artifacts)
    ["#55789b", "#6489ad", "#779bbd", "#8eb0cf", "#aac7df", "#c7dceb"].forEach((col, i) => px(0, i * 10, 160, 10, col));
    px(16, 12, 34, 5, "#dce8f2"); px(22, 10, 20, 3, "#edf3f8");
    px(96, 16, 42, 5, "#dce8f2"); px(106, 14, 24, 3, "#edf3f8");
    for (let x = 0; x < 160; x += 2) {
      const h1 = Math.round(32 + Math.sin(x * 0.045) * 14 + Math.cos(x * 0.11) * 5);
      px(x, h1, 2, 62 - h1, "#4e667f");
      const h2 = Math.round(42 + Math.cos(x * 0.055 + 1.2) * 11 + Math.sin(x * 0.14) * 4);
      px(x, h2, 2, 62 - h2, "#3a4f66");
    }
    px(0, 52, 160, 10, "rgba(210,226,238,0.45)");
    const drawPine = (bx, by, h) => {
      for (let i = 0; i < h; i++) {
        const w = Math.max(1, Math.floor(i * 0.55));
        px(bx - w, by + i, w * 2 + 1, 1, i % 3 === 0 ? "#243b30" : "#1a2b22");
      }
      px(bx, by + h, 1, 5, "#2b1d15");
    };
    [10, 22, 33, 128, 140, 151].forEach((tx, idx) => drawPine(tx, 46 + (idx % 2) * 4, 14));
    px(0, 62, 160, 34, "#867258");
    px(0, 62, 160, 3, "#546b46");
    px(0, 65, 160, 2, "#3d4d32");
    for (let i = 0; i < 42; i++) px((i * 29 + 7) % 156, 67 + ((i * 17) % 27), (i % 3) + 2, 1, i % 2 ? "#705d45" : "#9c876c");
    return cv;
  }

  /* ---------- 4. Pixel Icons for Every Rider & Effect (12x12 scaled 2x -> 24x24) ---------- */
  const ICON_GRID = {
    sword: {
      pal: { O: "#1a141b", W: "#e8eff7", G: "#9eb3c7", H: "#c9963b" },
      g: [
        "........OO..",
        ".......OWO..",
        "......OWGO..",
        ".....OWGO...",
        "....OWGO....",
        "...OWGO.....",
        "..OOGHO.....",
        "..OHHO......",
        ".OHOOO......",
        "OHO.........",
        "OO..........",
        "............"
      ]
    },
    buff: {
      pal: { O: "#291a08", G: "#ffd84a", R: "#ff8c3b", W: "#fff8c4" },
      g: [
        ".....OO.....",
        "....OWWO....",
        "...OWGGWO...",
        "..OWGGGGWO..",
        "..OOOGGOOO..",
        "....OGGO....",
        "....ORRO....",
        "....ORRO....",
        "....OGGO....",
        "....OOOO....",
        "............",
        "............"
      ]
    },
    shield: { // Distinct glowing Qi barrier orb for shield amount
      pal: { O: "#0f2036", B: "#3fa4ff", C: "#87e0ff", W: "#ffffff" },
      g: [
        "...OOOOOO...",
        "..OBCCCCBO..",
        ".OBCCWWCCBO.",
        ".OBCWWWWCBO.",
        "OBCCWWWWCCBO",
        "OBCCCCCCCCBO",
        "OBCBBBBBBCBO",
        ".OBBBBBBBBO.",
        ".OOBBBBBBOO.",
        "..OOBBBBOO..",
        "...OOOOOO...",
        "............"
      ]
    },
    guard: { // Distinct metal/gold buckler for guard turns
      pal: { O: "#1b1c24", M: "#8a99ad", W: "#dce5f2", G: "#cfa348" },
      g: [
        "..OOOOOOOO..",
        ".OGGGGGGGGO.",
        ".OGMMMMMMGO.",
        ".OGMWWWMMGO.",
        ".OGMWWMMMGO.",
        ".OGMMMMMMGO.",
        "..OGMMMMGO..",
        "..OGMMMMGO..",
        "...OGMMGO...",
        "....OGGO....",
        ".....OO.....",
        "............"
      ]
    },
    dodge: { // Distinct wind-step plume for evasion
      pal: { O: "#0e2226", C: "#7defff", B: "#3bb2d6", W: "#ffffff" },
      g: [
        "......OOO...",
        "....OOWWCO..",
        "...OWWCCBOO.",
        "..OWCCBOOOOO",
        "....OOCWWBCO",
        "..OOOOCCBBBO",
        ".OWWCCCCBOO.",
        "..OOBBBOO...",
        "....OOOO....",
        "............",
        "............",
        "............"
      ]
    },
    bleed: {
      pal: { O: "#24080c", R: "#d92b3a", L: "#ff7a85" },
      g: [
        ".....OO.....",
        "....ORRO....",
        "...ORLRO....",
        "...ORLRRO...",
        "..ORLRRRRO..",
        "..ORRRRRRO..",
        "..ORRRRRRO..",
        "..ORRRRRRO..",
        "...ORRRRO...",
        "....OOOO....",
        "............",
        "............"
      ]
    },
    burn: {
      pal: { O: "#29100e", R: "#e54834", Y: "#ffba38", W: "#fff3b8" },
      g: [
        ".....OO.....",
        "....ORRO....",
        "....ORYO....",
        "...ORYYRO...",
        "..ORRYYWRO..",
        "..ORYWWWRO..",
        ".ORRYYYYYRO.",
        ".ORRYWWWYRO.",
        "..ORRRRRRO..",
        "...OOOOOO...",
        "............",
        "............"
      ]
    },
    poison: {
      pal: { O: "#102412", G: "#47c459", L: "#a6f783" },
      g: [
        ".....OO.....",
        "....OGGO....",
        "...OGLGO....",
        "...OGLGGO...",
        "..OGLGGGGO..",
        "..OGGGGGGO..",
        "..OGGGGGGO..",
        "...OGGGGO...",
        "....OOOO....",
        "..OO....OO..",
        ".OGGO..OGGO.",
        "..OO....OO.."
      ]
    },
    lifesteal: {
      pal: { O: "#260912", R: "#e02b58", P: "#ff8fb1", W: "#ffdce8" },
      g: [
        "..OO....OO..",
        ".ORRO..ORRO.",
        "ORWWROORRRRO",
        "ORRRRRRRRRRO",
        "ORRRRRRRRRRO",
        ".ORRRRRRRRO.",
        "..ORRRRRRO..",
        "...ORRRRO...",
        "....ORRO....",
        ".....OO.....",
        "....OWWO....",
        ".....OO....."
      ]
    },
    pierce: {
      pal: { O: "#1a1724", W: "#f0f7ff", C: "#78d9ff" },
      g: [
        "......OO....",
        ".....OWCO...",
        "....OWCOO...",
        "...OWCO.....",
        "..OWCO..OO..",
        ".OWCO..OCCO.",
        "OWCO..OCCCCO",
        "OOO....OCCO.",
        "........OO..",
        "............",
        "............",
        "............"
      ]
    },
    keen: {
      pal: { O: "#1d1a0d", Y: "#ffea59", W: "#ffffff", G: "#d99d26" },
      g: [
        ".....OO.....",
        "....OWYO....",
        "....OWYO....",
        "..OOOWYOOO..",
        ".OGYYWWYYGO.",
        "OOWWWWWWWWOO",
        ".OGYYWWYYGO.",
        "..OOOWYOOO..",
        "....OWYO....",
        "....OWYO....",
        ".....OO.....",
        "............"
      ]
    },
    sunder: {
      pal: { O: "#211610", M: "#a19488", C: "#ffb866", D: "#5e534a" },
      g: [
        "..OOOO.OOOO.",
        ".OMMMO.ODDO.",
        ".OMMO.OCODO.",
        ".OMO.OCO.DO.",
        ".OO.OCO..OO.",
        "...OCO......",
        ".OO.OCO.OO..",
        ".OMO.OCODO..",
        ".OMMO.ODDO..",
        "..OOO.OOOO..",
        "............",
        "............"
      ]
    },
    stun: {
      pal: { O: "#261d09", Y: "#ffd43b", W: "#fff7c2" },
      g: [
        "......OOOO..",
        ".....OYYWO..",
        "....OYYWO...",
        "...OYYWOO...",
        "..OYYYYYYO..",
        "..OOOYYWO...",
        "....OYYWO...",
        "...OYYWO....",
        "..OYYWO.....",
        "..OWOO......",
        "...O........",
        "............"
      ]
    },
    drain: {
      pal: { O: "#1a0e29", P: "#a55eea", C: "#6be3ff" },
      g: [
        "...OOOOOO...",
        "..OPPPPPPO..",
        ".OPOCCCCOPO.",
        ".OPOCCCCOPO.",
        "..OOCCCCOO..",
        "....OCCO....",
        "..OOCCCCOO..",
        ".OPOCCCCOPO.",
        "..OPPPPPPO..",
        "...OOOOOO...",
        "............",
        "............"
      ]
    },
    execute: {
      pal: { O: "#240a0a", R: "#c92a2a", W: "#e9ecef", G: "#ffd43b" },
      g: [
        "..OO....OO..",
        ".ORRO..ORRO.",
        "..ORROORRO..",
        "...OORROO...",
        "....OWWO....",
        "...OWGGWO...",
        "..OWGGGGWO..",
        "...OWGGWO...",
        "..ORROORRO..",
        ".ORRO..ORRO.",
        "..OO....OO..",
        "............"
      ]
    },
    flurry: {
      pal: { O: "#142029", C: "#7de8ff", W: "#ffffff" },
      g: [
        ".......OO...",
        ".....OOWCO..",
        "...OOWWCO...",
        ".OOWWCOO.OO.",
        "..OO..OOWCO.",
        "....OOWWCO..",
        "..OOWWCOO...",
        "....OO..OO..",
        ".....OOWCO..",
        "....OWWCO...",
        ".....OOO....",
        "............"
      ]
    },
    recoil: {
      pal: { O: "#260909", R: "#ff4d4d", Y: "#ffc947" },
      g: [
        "....OOOO....",
        "...ORYYRO...",
        "..ORYWWYRO..",
        ".ORYYYYYYRO.",
        ".ORRYYYYRRO.",
        "..ORRRRRRO..",
        "...OORROO...",
        ".OO..OO..OO.",
        "ORRO....ORRO",
        ".OO......OO.",
        "............",
        "............"
      ]
    },
    opener: {
      pal: { O: "#1a1426", Y: "#ffe066", B: "#66d9e8" },
      g: [
        "........OO..",
        "......OOBO..",
        "....OOBBBO..",
        "..OOBYYBBO..",
        ".OOBYYYYBO..",
        "..OOBYYBBO..",
        "....OOBBBO..",
        "......OOBO..",
        "........OO..",
        "............",
        "............",
        "............"
      ]
    },
    desperate: {
      pal: { O: "#26080c", R: "#e03131", W: "#fff5f5", O2: "#ff922b" },
      g: [
        "...OOOOOO...",
        "..ORRRRRRO..",
        ".ORWWOOWWRO.",
        ".ORWO..OWRO.",
        ".ORRRRRRRRO.",
        "..OROOOOORO.",
        "..ORWWWWRO..",
        "...ORRRRO...",
        "....OOOO....",
        "............",
        "............",
        "............"
      ]
    },
    mark: {
      pal: { O: "#29100e", R: "#ff5c4d", Y: "#ffd454" },
      g: [
        ".....OO.....",
        "...OORROO...",
        "..ORROORRO..",
        ".ORROYYORRO.",
        ".ORYYYYYYRO.",
        "OORRYWWYRROO",
        ".ORYYYYYYRO.",
        ".ORROYYORRO.",
        "..ORROORRO..",
        "...OORROO...",
        ".....OO.....",
        "............"
      ]
    },
    silence: {
      pal: { O: "#261212", G: "#d9b45a", R: "#e84848" },
      g: [
        "..OOOOOOOO..",
        ".OGGGGGGGGO.",
        ".OGOOOOOOGO.",
        ".OGORRRRROO.",
        ".OGORRWWGRO.",
        ".OGORRRRROO.",
        ".OGOOOOOOGO.",
        ".OGGGGGGGGO.",
        "..OOOOOOOO..",
        "............",
        "............",
        "............"
      ]
    },
    hex: {
      pal: { O: "#1d0f26", P: "#b967e8", p: "#703399", W: "#efd9ff" },
      g: [
        "...OOOOOO...",
        "..OPWWWWPO..",
        ".OPWWPPWWPO.",
        ".OPOOppOOPO.",
        ".OPOOppOOPO.",
        "..OPPPPPPO..",
        "...OPOOOPO..",
        "...OPPPPP...",
        "....OOOO....",
        "............",
        "............",
        "............"
      ]
    },
    reflect: {
      pal: { O: "#102430", C: "#78f0ff", W: "#ffffff" },
      g: [
        "...OOOOOO...",
        "..OCCCCCCOO.",
        ".OCWWCCCCCO.",
        ".OCWCCCCCCCO",
        ".OCCCCCCCCCO",
        ".OCCCWWCCCCO",
        ".OCCCCWCCCCO",
        "..OCCCCCCCO.",
        "...OOOOOOO..",
        "............",
        "............",
        "............"
      ]
    },
    riposte: {
      pal: { O: "#1a1824", W: "#eef5ff", R: "#ff6b6b", G: "#e5b84b" },
      g: [
        ".OO......OO.",
        "OWWO....ORRO",
        ".OWWO..ORRO.",
        "..OWWOORRO..",
        "...OWWWRO...",
        "....OWRO....",
        "...OGGOGGO..",
        "..OGGO.OGGO.",
        ".OOGO...OGOO",
        "............",
        "............",
        "............"
      ]
    },
    cleanse: {
      pal: { O: "#0d2926", C: "#66f2d8", W: "#ffffff" },
      g: [
        ".....OO.....",
        "....OWWO....",
        "...OWCCWO...",
        "..OWWWWWWO..",
        ".OWCCWWCCWO.",
        "..OWWWWWWO..",
        "...OWCCWO...",
        "....OWWO....",
        ".....OO.....",
        "............",
        "............",
        "............"
      ]
    },
    absorb: {
      pal: { O: "#0f2036", B: "#4c9aff", C: "#8ce8ff" },
      g: [
        "...OOOOOO...",
        ".OOBCCCCBOO.",
        "OBCCOOOOCBO.",
        "OBCO.OO.OBCO",
        "OBCO.OO.OBCO",
        ".OBOOOOOCBO.",
        "..OOBCCBOO..",
        "....OOOO....",
        "............",
        "............",
        "............",
        "............"
      ]
    },
    stoneskin: {
      pal: { O: "#1a1f24", S: "#828c99", L: "#bcc7d4" },
      g: [
        "...OOOOOO...",
        "..OLLLLLLO..",
        ".OLLSSSSLLO.",
        ".OLSSSSSSLO.",
        ".OSSSSSSSSO.",
        ".OSSOSSSOSSO",
        ".OSSSSSSSSO.",
        "..OSSSSSSO..",
        "...OOOOOO...",
        "............",
        "............",
        "............"
      ]
    },
    regen: {
      pal: { O: "#13291a", G: "#3ddc97", W: "#c2ffe4" },
      g: [
        "..OOO..OOO..",
        ".OGGGOOGGGO.",
        "OGWGGGGGGGGO",
        "OGWGGGGGGGGO",
        "OGGGGGGGGGGO",
        ".OGGGGGGGGO.",
        "..OGGGGGGO..",
        "...OGGGGO...",
        "....OGGO....",
        ".....OO.....",
        "............",
        "............"
      ]
    },
    lifebloom: {
      pal: { O: "#13291a", G: "#52e39a", Y: "#ffea78", C: "#78e0ff" },
      g: [
        "...OOOOOO...",
        "..OCCCCCCOO.",
        ".OCGGYYGGCO.",
        ".OCGYYYYGCO.",
        ".OCGYYYYGCO.",
        ".OCGGGGGGCO.",
        "..OCCCCCCCO.",
        "...OGGGGO...",
        "....OGGO....",
        ".....OO.....",
        "............",
        "............"
      ]
    },
    rally: {
      pal: { O: "#142636", C: "#6de1ff", Y: "#ffdf6b" },
      g: [
        "....OOOO....",
        "...OYYYYO...",
        "..OYYCCYYO..",
        ".OYCCCCCCYO.",
        ".OYCCCCCCYO.",
        "..OYYCCYYO..",
        "...OYYYYO...",
        "....OOOO....",
        "....OYYO....",
        ".....OO.....",
        "............",
        "............"
      ]
    },
    haste: {
      pal: { O: "#12262b", C: "#80e8ff", W: "#ffffff" },
      g: [
        ".......OOO..",
        ".....OOWWWO.",
        "....OWWWCCO.",
        "...OWWCCCO..",
        "..OWWCCOO...",
        ".OWWCCOOOO..",
        "OWWWCCCCCCO.",
        ".OOOOOWCCO..",
        ".....OCCO...",
        "......OO....",
        "............",
        "............"
      ]
    },
    charge: {
      pal: { O: "#291a0a", Y: "#ffd43b", R: "#ff7828", W: "#ffffff" },
      g: [
        ".....OO.....",
        "....OWWO....",
        "...OWYYWO...",
        "..OWYYYYWO..",
        ".OORRRRRROO.",
        "....OYYO....",
        "....OYYO....",
        "....OYYO....",
        "....OOOO....",
        "............",
        "............",
        "............"
      ]
    },
    fortune: {
      pal: { O: "#241908", G: "#ffd447", W: "#fff8cc" },
      g: [
        "....OOOO....",
        "..OOGGGGOO..",
        ".OGGWWWWGGO.",
        ".OGWWGGWWGO.",
        ".OGWGGGGWGO.",
        ".OGWWGGWWGO.",
        ".OGGWWWWGGO.",
        "..OOGGGGOO..",
        "....OOOO....",
        "............",
        "............",
        "............"
      ]
    },
    free: {
      pal: { O: "#102430", C: "#7df2ff", W: "#ffffff" },
      g: [
        "..OOO..OOO..",
        ".OCCCOOCCCO.",
        "OCWWCOCOOWCO",
        "OCWCCOOCCWCO",
        ".OCCCOOCCCO.",
        "..OOOOOOOO..",
        "............",
        "............",
        "............",
        "............",
        "............",
        "............"
      ]
    },
    summon: {
      pal: { O: "#102536", C: "#6be3ff", W: "#e8fcff" },
      g: [
        "....OOOO....",
        "..OOCCCCOO..",
        ".OCCWWWWCCO.",
        ".OCWWCCWWCO.",
        ".OCCCCCCCCO.",
        "..OCCCCCCO..",
        "..OCCOOCCO..",
        "...OCCOO....",
        "....OCCO....",
        ".....OO.....",
        "............",
        "............"
      ]
    },
    summon_hero: {
      pal: { O: "#291d08", G: "#ffd447", W: "#fff8cf" },
      g: [
        ".OO..OO..OO.",
        ".OGGGGGGGGO.",
        ".OGWWWWWWGO.",
        "..OGGGGGGO..",
        "...OGWWGO...",
        "..OGGGGGGO..",
        "..OGGGGGGO..",
        "...OGGGGO...",
        "....OOOO....",
        "............",
        "............",
        "............"
      ]
    },
    prohibit: {
      pal: { O: "#29140a", G: "#e5b84b", R: "#d94545" },
      g: [
        "....OOOO....",
        "...OGGGGO...",
        "..OGOOOOOG..",
        "..OGO..OGO..",
        ".OORRRRRROO.",
        ".ORRRRRRRRO.",
        ".ORRRYYRRRO.",
        ".ORRRYYRRRO.",
        ".ORRRRRRRRO.",
        ".OOOOOOOOOO.",
        "............",
        "............"
      ]
    },
    illusion: {
      pal: { O: "#1f0f2e", P: "#c778ff", C: "#80e8ff", W: "#ffffff" },
      g: [
        "..OOOOOOOO..",
        ".OPPPWWPPPO.",
        "OPPCCCCCCPPO",
        "OPCWCCCCWCPO",
        "OPPCCCCCCPPO",
        ".OPPPWWPPPO.",
        "..OOOOOOOO..",
        "............",
        "............",
        "............",
        "............",
        "............"
      ]
    },
    armory: {
      pal: { O: "#1f180e", G: "#f2c14e", W: "#e8f0f8" },
      g: [
        ".OO..OO..OO.",
        "OWO..OWO.OWO",
        "OWO..OWO.OWO",
        "OWO..OWO.OWO",
        "OGO..OGO.OGO",
        "OO...OO..OO.",
        ".OGGGGGGGGO.",
        ".OGGGGGGGGO.",
        "..OOOOOOOO..",
        "............",
        "............",
        "............"
      ]
    },
    revive: {
      pal: { O: "#261408", Y: "#ffdf5c", R: "#ff6b35", W: "#ffffff" },
      g: [
        ".....OO.....",
        "....OWWO....",
        "...OWYYWO...",
        "..OWYYYYWO..",
        ".ORYYYYYYRO.",
        "..ORRYYRRO..",
        "...ORRRRO...",
        "....ORRO....",
        ".....OO.....",
        "............",
        "............",
        "............"
      ]
    }
  };

  const iconCache = {};
  function iconFor(fxId) {
    const key = ICON_GRID[fxId] ? fxId : "sword";
    if (!iconCache[key]) {
      const def = ICON_GRID[key] || ICON_GRID.sword;
      iconCache[key] = paintGrid(def.g, def.pal, 2).toDataURL();
    }
    return iconCache[key];
  }

  G.sprites = { spriteFor, sceneFor, iconFor };
})();
