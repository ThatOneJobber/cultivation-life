/* Original 16-bit style xianxia pixel art for the animated battle scene.
   UI-only (touches <canvas>); never loaded in Node tools/vm or tools/build.js.
   Stage A + Stage B:
   - Modular 32x32 part compositor covering all 34 enemy recipes (distinct silhouettes & bosses),
     custom player (gender, root, bg, sect emblem, elder hunch, all 7 armors, 5 helms, 9 enlarged weapons),
     and named/cast NPCs via c.look + motifs in data/characters.json.
   - Priority-ordered sceneFor(ctx) / sceneLayers(ctx) covering every battle context in the game,
     with time-of-day shading, multi-layer parallax, and weather selection. */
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

  // Shared material ramp contract for every humanoid recipe. Outfit palettes
  // provide cloth base/shadow/highlight/accent; fixed tokens keep skin, hair,
  // metal and outline swaps scoped to their own materials.
  const HUMANOID_MATERIAL_TOKENS = Object.freeze({
    skin: "f", hair: "h", clothBase: "R", clothShadow: "r",
    clothHighlight: "S", clothAccent: "C", metal: "M", outline: "O"
  });

  function composeParts(partsList, pal, scale, w, h, mirror) {
    const W = w || 32, H = h || 32, sc = scale || 4;
    const buf = Array.from({ length: H }, () => new Array(W).fill(null));
    (partsList || []).forEach(spec => {
      if (!spec) return;
      const id = Array.isArray(spec) ? spec[0] : spec;
      const ox = Array.isArray(spec) ? (spec[1] || 0) : 0;
      const oy = Array.isArray(spec) ? (spec[2] || 0) : 0;
      // Optional per-part overrides keep a weapon or emblem palette from
      // recolouring the robe, face, or any other layer beneath it.
      const localPal = Array.isArray(spec) && spec[3] ? spec[3] : null;
      const g = PARTS[id];
      if (!g) return;
      for (let y = 0; y < g.length; y++) {
        const py = oy + y;
        if (py < 0 || py >= H) continue;
        const row = g[y];
        for (let x = 0; x < row.length; x++) {
          const px = ox + x;
          if (px < 0 || px >= W) continue;
          const ch = row[x];
          if (ch === ".") continue;
          const col = (localPal && localPal[ch]) || pal[ch];
          if (col) buf[py][mirror ? (W - 1 - px) : px] = col;
        }
      }
    });
    const cv = document.createElement("canvas");
    cv.width = W * sc;
    cv.height = H * sc;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!buf[y][x]) continue;
        ctx.fillStyle = buf[y][x];
        ctx.fillRect(x * sc, y * sc, sc, sc);
      }
    }
    return cv;
  }

  function drawAura(cv, color, cxRatio) {
    if (!color) return;
    const ctx = cv.getContext("2d");
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cv.width * (cxRatio || 0.5), cv.height * 0.91, cv.width * 0.34, cv.height * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- Palettes (Roots, Alignments, Sects, Armors, Weapons, Helms) ---------- */
  const ALIGN_PAL = {
    orthodox: { R: "#d8e6f5", r: "#8caed4", S: "#4974a8", T: "#254166", B: "#36271f" },
    demonic:  { R: "#4d1b28", r: "#2e0f17", S: "#c43547", T: "#751422", B: "#1c0e13" },
    rogue:    { R: "#8a6849", r: "#5e432d", S: "#c49b5a", T: "#3e2b1d", B: "#2a1d14" }
  };
  const SECT_PAL = {
    "Azure Cloud Sect":       { R: "#d9ecfa", r: "#84b6e3", S: "#3c7ab8", emblem: "#6be3ff", badge: "cloud" },
    "Heavenly Sword Pavilion":{ R: "#edf4fa", r: "#b6cbe0", S: "#5b8cc4", emblem: "#9ee8ff", badge: "sword" },
    "Verdant Pill Pavilion":  { R: "#35734e", r: "#204a32", S: "#d9b452", emblem: "#6ef29c", badge: "pill" },
    "Golden Ledger Guild":    { R: "#423322", r: "#291f14", S: "#f0c248", emblem: "#ffd84a", badge: "coin" },
    "Hundred Beasts Valley":  { R: "#7a4c2d", r: "#4f301b", S: "#c98b44", emblem: "#e3c598", badge: "pelt" },
    "Blood Moon Sect":        { R: "#631724", r: "#3b0c14", S: "#d43b4e", emblem: "#ff4f5e", badge: "moon" },
    "Shadow Lotus Cult":      { R: "#271b3b", r: "#170f24", S: "#cc4d82", emblem: "#d96bff", badge: "lotus" }
  };
  const BG_PAL = {
    commoner:    { R: "#7d644c", r: "#544130", S: "#a68963" },
    merchant:    { R: "#8a5a32", r: "#5c391d", S: "#e0b34c" },
    cultivator:  { R: "#445a78", r: "#2a3a52", S: "#b8cde3" },
    noble:       { R: "#4c3970", r: "#30234a", S: "#ebbf52" },
    sect_family: { R: "#3c6978", r: "#26444f", S: "#d4b56a" }
  };
  const ARMOR_PAL = {
    leather_vest:       { R: "#754c2e", r: "#4d301b", S: "#a67749", C: "#8c613b" },
    jade_robe:          { R: "#4da37c", r: "#2c6b4f", S: "#c2f5d8", C: "#7cd1a8" },
    boar_hide_mail:     { R: "#613e2a", r: "#3b2417", S: "#c79b52", C: "#7d543b" },
    scale_jerkin:       { R: "#3c6957", r: "#244236", S: "#82b89a", C: "#568c76" },
    dragonscale_armor:  { R: "#8c2626", r: "#521313", S: "#f0c248", C: "#b53636" },
    blackiron_plate:    { R: "#424a59", r: "#272c36", S: "#98a7bd", C: "#657185" },
    starfall_vestments: { R: "#262b59", r: "#171a3b", S: "#c9e6ff", C: "#5663b8" }
  };
  const ROOT_TRIM = ["#ff6b3d", "#e3c567", "#52b6f5", "#4fc982", "#c49452", "#fff2a6"];
  const AURA_COLS = ["#7f8c8d", "#4fc98a", "#5ca8f5", "#b278f5", "#f0c654"];
  const auraColor = realm => AURA_COLS[Math.min(AURA_COLS.length - 1, Math.floor((realm || 0) / 2))];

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

  /* ---------- Modular Left-Facing Enemy & Human Parts (32x32 grids) ---------- */
  const PARTS = {
    /* Enlarged Beasts */
    q_body: [
      "..OOOOOOOOOOOOOO....",
      ".OaaaaaaaaaaaaaaOO..",
      "OaaaaaabbbbbbaaaaaO.",
      "OaaaaaabbbbbbaaaaaO.",
      "OaaOOOaaaaaaaaaaaaO.",
      "OaaO..OaaaOOOaaaaO..",
      "OaaO..OaaO...OaaO...",
      "OaaO..OaaO...OaaO...",
      "OaaO..OaaO...OaaO...",
      "OWWO..OWWO...OWWO...",
      "OOOO..OOOO...OOOO..."
    ],
    q_stripes: ["...b...b...b...b..","..b...b...b...b...","......b.......b...",".................."],
    q_mane_frost: ["..OO.OO.OO.",".OccOccOccO","OcccccccccO",".OOOOOOOOO."],
    q_head_wolf: ["......OO...OO.",".....OaO..OaO.","....OaaOOOaaO.","...OaaaaaaaaO.","..OaaEEaaaaaO.",".OOaaaaaaaaaO.","OWWWaaaaaaaaO.",".OOOOOOOOOOO.."],
    q_head_fox: [".....OO....OO.","....OccO..OccO","...OaaaOOOOaaO","..OaaaaaaaaaO.",".OaaEEaaaaaaO.",".OOaaaaaaaaaO.","..OWWaaaaaaaO.","...OOOOOOOOOO."],
    q_tail_bush: ["..OOOO.",".OaaaaO","OaaaOO.","OaaO...","OaO....","OO....."],
    q_tails_3: ["..OOO..OOO...",".OccO.OccOO..","OaaaO.OaaaOcO","OaaOO.OaaOOO.","OOOO..OOOO..."],
    q_tails_5: ["..OO...OO...OO.",".OccO.OccO.OccO","OaaO.OaaO.OaaaO",".OaaOOaaOOaaOO.","..OOOOOOOOOO..."],
    moon_crown: [".OO..OO.","OGGGGGGO",".OOGGOO."],
    boar_body: ["...OOOOOOOOOOOOOOOO...","..OaaaaaaaaaaaaaaaaOO.",".OaaaaaaabbbbaaaaaaaaO","OaaaaaaaabbbbaaaaaaaaO","OaaaaOOOaaaaaaaaaaaaO.","OaaaO...OaaaOOOaaaaO..","OaaO....OaaO...OaaO...","OWWO....OWWO...OWWO...","OOOO....OOOO...OOOO..."],
    boar_head: [".....OOOOOOO..","...OOaaaaaaaO.","..OaaaEEaaaaO.",".OaaaaaaaaaaO.","OWWWaaaaaaaOO.",".OOOOWWWOOOO.."],
    boar_ridge: [".O.O.O.O.O.O.","ObbbbbbbbbbbO"],
    bear_body: ["....OOOOOOOOOOOOOO....","..OOaaaaaaaaaaaaaaOO..",".OaaaaaaaaaaaaaaaabbO.","OaaaaOOOOaaaaaaaaabbO.","OaaOO....OaaaaaaaabbO.","OaaO.....OaaaOOOaaaaO.","OaaO.....OaaO...OaaO..","OWWO.....OWWO...OWWO..","OOOO.....OOOO...OOOO.."],
    bear_plates: ["..OOOOOOOOOO..",".OMMMMMMMMMMO.","OMMccccccccMMO",".OOOOOOOOOOOO."],
    bear_head: ["..OO.....OO..",".OaaOOOOOaaO.","OaaaaaaaaaaaO","OaaEEaaaEEaaO","OaaaOWWWOaaaO",".OOOOOOOOOOO."],
    qilin_body: ["...OOOOOOOOOOOOO....","..OaaaaaaaaaaaaaOO..",".OaaabbbbbbaaaaaaaO.",".OaaabbbbbbaaaaaaaO.","OaaOOaaaaaaaaaaaaO..","OaaO..OaaOOaaaO..OO.","OaO...OaO..OaO......","OaO...OaO..OaO......","OGGO..OGGO.OGGO.....","OOOO..OOOO.OOOO....."],
    qilin_head: ["....OOOOO...","...OaaaaaO..","..OaaEEaaO..",".OaaaaaaaO..","OOOWaaaaaO..",".OOOOOOOO..."],
    qilin_antlers: ["OG..G.O.G..GO",".OGGGO.OGGGO.","..OGGO.OGGO..","...OO...OO..."],
    behemoth_body: [".....OOOOOOOOOOOOOOOO....","...OOaaaaaaaaaaaaaaaaOO..","..OaaaaaaccccccccaaaaaaO.",".OaaaaaacGGGccGGGcaaaaaaO","OaaaaaaacGGGGGGGGcaaaaaaO","OaaaaOOaaaaccccacaaaaaaaO","OaaaO..OaaaaaaOOOaaaaaaaO","OaaaO..OaaaaaO...OaaaaaO.","OWWWO..OWWWWO....OWWWWWO.","OOOOO..OOOOOO....OOOOOOO."],
    behemoth_head: ["...OOOOOOOOO..","..OaaaaaaaaaO.",".OaaEEaaaEEaaO",".OaaaOWWWOaaaO","..OOOOOOOOOOO."],
    behemoth_horns: ["OWO......OWO","OWWO....OWWO",".OWWOOOOOWWO","..OOOOOOOOO."],
    serp_coil: [".........OOOOOO......","......OOOaaaaaaOO....","....OOaaabbbbbaaaO...","...OaaaOOaaaaaOOaaO..","..OaaaO...OOOO..OaaO.","..OaaaOO.......OOaaO.","...OaaaaOOOOOOOaaaaO.","....OOaaaaaaaaaaaaOO.","......OOOOOOOOOOOO..."],
    serp_head: ["...OOOOOOO...",".OOaaaaaaaO..","OaaEEaaaaaO..","OaaaaaaaaaO..",".OWWWOaaaaO..","ccOO.OOOOO..."],
    pyth_crest: [".OGGGGO.","OGcGGcGO"],
    lizard_body: ["..OOOOOOOOOOOOOOO...",".OaaaaabbbbbbaaaaOO.","OaaaaaabbbbbbaaaaaaO","OaaOOOaaaaaaaaaOOOO.","OaaO...OaaaOOaO.....","OWWO...OWWO.OWO.....","OOOO...OOOO.OOO....."],
    flame_ridge: [".O..O..O..O..O.","OG.OG.OG.OG.OG.","ORRORRORRORRORO"],
    flame_tail: ["..OOO.",".OGGGO","ORRRRO",".OOOO."],
    dragon_body: ["......OOOOOOOOOOOOO....","....OOaaaaaaaaaaaaaOO..","...OaaaabbbbbbbbaaaaaO.","..OaaaaabGGGGGGbaaaaaO.","..OaaaOOaaaaaaaaaaOOaO.",".OaaaO..OaaaOOaaaO..OO.",".OWWWO..OWWO..OWWO.....",".OOOOO..OOOO..OOOO....."],
    wings_dragon: ["OOOOO......OOOOO","ObbbOO....OObbbO",".ObbbbO..ObbbbO.","..ObbbOOOObbbO..","...ObbbbbbbbO...","....OOOOOOOO...."],
    dragon_horns: ["OG..O..OG..O",".OGGO...OGGO","..OO.....OO."],
    bird_body: ["...OOOOOOOOO....","..OaaaaaaaaaO...",".OaaaabbbbaaaO..",".OaaaabbbbaaaO..","..OaaaaaaaaaaO..","...OOOaaaaOOO...",".....OaOOaO.....","....OWWOOWWO....","....OOOOOOOO...."],
    eagle_head: ["..OOOOOO..",".OaaaaaaO.","OOaEEaaaO.","OWWWaaaaO.",".OOOOOOO.."],
    wings_eagle: ["OOOO.............OOOO","OaaaOOO.......OOOaaaO",".OaaaaOOO...OOOaaaaO.","..OaaaaaOOOOOaaaaaO..","...ObbbbbbbbbbbbbO...","....OOOOOOOOOOOOO...."],
    wings_roc: ["OOOOO................OOOOO","OaaaaOOO..........OOOaaaaO",".OaaaaGGGO......OGGGaaaaO.","..OaaaaGGGOOOOOOGGGaaaaO..","...ObbbbbbbbbbbbbbbbbbO...","....OOOOOOOOOOOOOOOOOO...."],
    roc_crest: [".G.G.G.","OaaaaaO"],

    /* Enemy Human Stances (unchanged clear distinct enemy silhouettes) */
    h_brawler_stance: [".OOOO........OOOO.","OffffO..OO..OffffO","OffffOORRRROOffffO",".OOOOORRRRRROOOOO.",".....ORrrrrRO.....",".....ORrRRrRO.....","....OBBBOOBBBO....","....OBbO..OBbO....","....OOOO..OOOO...."],
    h_thug_hunch: ["....OOOOOOOOO...","...ORRRRRRRRRO..","..OaORRRRRRROaO.","..OffORSSSSROaO.","...OOORrrrrROO..",".....ORrRRrRO...","....OBBO..OBBO..","....OBbO..OBbO..","....OOOO..OOOO.."],
    h_bandit_cloak: ["....OOOOOOOOO.....","...ORRRRRRRRROOOOO","..OaORSSSSSSROSSS.","..OffORRRRRROOOOO.","...OOORrrrrRO.....","....ORRrrRRRO.....","....OBBO..OBBO....","....OOOO..OOOO...."],
    h_chief_fur: ["..OOOOOOOOOOOOOOOO..",".OMMMMRRRRRRRMMMMMO.","OMMccMORSSSSROMccMMO",".OOOOOORRRRRROOOOOO.",".....ORrRRRRrRO.....","....ORRrr..rrRRO....","....OBBO....OBBO....","....OOOO....OOOO...."],
    h_rogue_cape: ["....OOOOOOOOOO....","...ORRRRRRRRRRO...","..OaORSSSSSSROaO..","..OffORRRRRROGGGO.","...OOORrrrrROGYGO.","....ORRRrrRRROOO..","...ORRrr..rrRRO...","...OBBO....OBBO...","...OOOO....OOOO..."],
    h_renegade_sash: ["....OOOOOOOOOO.....","...ORRRRRRRRRROOOO.","..OaORSSSSSSROSSSO.","..OffORRRRRRO.OOO..","...OOORrrrrRO......","....ORRrrRRRO......","....ORrr.rrRRO.....","....OBBO..OBBO.....","....OOOO..OOOO....."],
    h_blood_hunched: [".....OOOOOOOOO...","....ORRRRRRRRRO..","...OaaRRSSSSRRaO.","..OffORRRRRRRRO..","...OOORrRRRRrRO..","....ORRrRRRRrRRO.","....ORRrrrrrrRRO.","....OBBO....OBBO.","....OOOO....OOOO."],
    h_elder_wings: [".OO..........OO.",".OROO......OORO.","OORROOOOOOOORROO","ORRRRRSSSSRRRRRO","ORRRRSSSSSSRRRRO",".ORRRRRRRRRRRRO.",".ORRrrRRRRrrRRO.","..ORrRRRRRRrRO..","..OBBO....OBBO..","..OOOO....OOOO.."],
    h_crow_mantle: ["O..OO......OO..O","ORORROOOOOORRORO",".ORRRRRSSRRRRRO.",".ORRRSSSSSSRRRO.","..ORRRRRRRRRRO..","..ORrRRrrRRrRO..",".ORrRRRRRRRRrRO.",".ORRrr....rrRRO.","..OBBO....OBBO..","..OOOO....OOOO.."],
    h_sage_flowing: ["....OOOOOOOOOO....","..OORRRRRRRRRROO..",".ORRRRRSSSSRRRRRO.","OffORRRRRRRRRRROff",".OOORRrRRRRRrRROO.","...ORRrRRRRRrRRO..","..ORRrRRRRRRRrRRO.","..ORRrrrrrrrrrRRO.","...OBBO.....OBBO..","...OOOO.....OOOO.."],
    h_emperor_plate: [".GGGGGGGGGGGGGGGG.","OGRRRRRRRRRRRRRRGO","OGRRRRSSSSSSSRRRGO",".OORRRRRSSRRRRROO.","...ORRRRRRRRRRO...","..ORRrRRRRRRRrRO..","..ORrRRRRRRRRrRO..","..ORRRRRRRRRRRRO..","...OBBO....OBBO...","...OOOO....OOOO..."],

    /* Player & Named NPC Bodies, Collars, Motifs & Elder Frame (32x32 box preserved) */
    npc_body_m: [
      "...OOOOOOOOOO...",
      "..OaRRRRRRRRaO..",
      ".OffORSSSSSSROf.",
      ".OOOORRRRRRRROO.",
      "....ORrRRRRrRO..",
      "...ORRrrRRrrRO..",
      "...OBBO...OBBO..",
      "...OOOO...OOOO.."
    ],
    npc_body_f: [
      "....OOOOOOOO....",
      "...OaRRRRRRaO...",
      "..OffOSSSSOffO..",
      "..OOORRRRRROOO..",
      "....ORrRRrRO....",
      "...ORRRRRRRRO...",
      "...ORRrrrrRRO...",
      "....OBBOOBBO....",
      "....OOOOOOOO...."
    ],
    npc_body_elder: [ // Subtle hunched shoulder + stooping robes (unchanged 32x32 hitbox)
      "....OOOOOOOOOO...",
      "...OaRRRRRRRRaO..",
      ".OffORSSSSSSRRRO.",
      ".OOOORRRRRRRRRRO.",
      "....ORrRRRRRrRRO.",
      "....ORrRRRRRrRO..",
      "...OBBO....OBBO..",
      "...OOOO....OOOO.."
    ],
    npc_cloak: [".OOOOOO.","OccccccO","OccccccO","OccccccO","OccccccO",".OOOOOO."],
    npc_shroud: ["..OOOOOO.",".OccccOO.","OccccOO..","OccccO...","OcOOcO...","OO..OO..."],
    collar_high: ["OO......OO","OSOOOOOOSO","ORRRRRRRRO"],
    collar_pelt: ["OO.OOOO.OO","OCCCCCCCCO",".OOOOOOOO."],
    motif_dragon: [".G.GG.G.","G.GGGG.G",".G.GG.G."],
    motif_lotus: ["..S..S..",".SSSSSS.","..SSSS.."],
    motif_sword: ["...WW...","...GG...","...WW..."],
    motif_cloud: [".SS..SS.","SSSSSSSS"],
    elder_beard: ["...OOOO.","..OWWWWO","..OWWWWO","...OOOO."],

    wings_seraph: ["OWWW........WWWO","OWWWO......OWWWO",".OWWWO....OWWWO.","..OWWOOOOOOWWO..","...OYYYYYYYYO...","....OOOOOOOO...."],
    wings_shadow: ["O..O........O..O","OccOO......OOccO",".OcccOO..OOcccO.","..OccccOOccccO..","...OccccccccO...","....OOOOOOOO...."],
    horns_demon: ["OG........GO","OGGO....OGGO",".OO......OO."],

    head_bare: ["...OOOOOO...","..OffffffO..",".OffEEffEEO.",".OffffffffO.","..OffffffO..","...OOOOOO..."],
    hair_short: ["...OOOOOO...","..OhhhhhhO..",".OhhhhhhhhO.",".OhhOOOOhhO."],
    hair_long: ["...OOOOOO...","..OhhhhhhO..",".OhhhhhhhhO.",".OhhOOOOhhOh",".Oh......Ohh",".Oh......Ohh","..O.......O."],
    hair_topknot: [".....OOOO...","....OhhhhO..","...OhhhhhhO.","..OhhhhhhhO.","..OhOOOOOhO."],
    hair_bun: ["....OOOOOO..","...OGhhhhO..","..OhhhhhhhO.",".OhhOOOOhhO.",".Oh......Oh."],
    hair_twin: [".OO.OOOOOO.OO","OhhOhhhhhhOhh","Oh.OhhhhhhO.h","Oh.OhOOOOOh.h","O...O....O..O"],
    hair_wild: ["..O..OO..O..",".OhOOhhhOhO.","OhhhhhhhhhhO",".OhOOOOOOOh."],
    hair_braid: ["...OOOOOO...","..OhhhhhhO..",".OhhhhhhhhOh",".OhOOOOOOOhh","..........Oh","..........OO"],
    mask_cloth: [".ObbbbbbO.",".ObbbbbbO.","..OOOOOO.."],
    mask_half: [".OWWO.....",".OWWO.....","..OO......"],
    mask_theater: [".OWWORRRO.",".OWWORRRO.","..OOOOOO.."],
    head_bandana: ["...OOOOOO...","..OhhhhhhO..",".OSSSSSSSSO.","..OffEEffO..","..OffffffO..","...OOOOOO..."],
    head_conical: [".....OOOO.....","..OOOMMMMOOO..",".OMMMMMMMMMMO.","OMMMMMMMMMMMMO","..OObbbbbbOO..","...ObbEEbbO...","...ObbbbbbO...","....OOOOOO...."],
    head_spiked: ["..O..OO..O..",".OhOOhhhOhO.",".OSSSSSSSSO.","..OffEEffO..","..OffffffO..","...OOOOOO..."],
    head_hood: ["...OOOOOOOO...","..ORRRRRRRRO..",".ORROOffOORRO.",".ORR.OEEO.RRO.","..OR.OffO.RO..","...OOOOOOOO..."],
    head_horn_crown: [".OG......GO.",".OGGOOOOGGO.","..OhhhhhhO..","..OffEEffO..","..OffffffO..","...OOOOOO..."],
    head_hermit: ["...OOOOOOOO...","..OWWWWWWWWO..",".OWWWffEEffWO.",".OWWWffffffWO.","..OWWWWWWWWO..","...OWWWWWWO..."],
    head_emperor: ["..GGGGGGGGGG..",".OGGYYYYYYGGO.",".OYOOhhhhOOYO.","..OOffEEffOO..","...OffffffO...","....OOOOOO...."],
    helm_iron_cap: ["...OOOOOO...","..OMMMMMMO..",".OMMMMMMMMO."],
    helm_jade_circlet: ["..OCCCCCCOO.","..OCGGGGCCO."],
    helm_storm_crown: [".OG..OO..GO.",".OGGOGGOGGO.","..OOOOOOOO.."],
    helm_dragon: ["OG........GO","OGGOOOOOOGGO",".OMMMGGMMMO."],
    helm_sage_crown: ["....OOOO....","...OGGGGO...","..OGWWWWGO.."],
    helm_veil: ["..OOOOOOOO..",".OWWWSSWWWO.",".OWWOOOOOWO."],
    helm_coin_cap: ["...OOOOOO...","..OGGGGGGO..",".OGGGGGGGGO."],

    /* Enlarged (~1.5-2x) Held Weapons Anchored Directly in the Hand (left-facing; mirrored right on player!) */
    wp_sword: [
      "...OO..",
      "..OWWO.",
      "..OWGO.",
      "..OWGO.",
      "..OWGO.",
      "..OWGO.",
      "..OWGO.",
      "..OWGO.",
      "..OWGO.",
      ".OOGGO.",
      "OGGGGG.",
      "...OGO.",
      "...OGO.",
      "...OOO."
    ],
    wp_saber: [
      "......OO.",
      "....OOWO.",
      "...OWWGO.",
      "..OWWGO..",
      ".OWWGO...",
      ".OWGO....",
      ".OWGO....",
      "..OWGO...",
      "..OOGGO..",
      "...OGGGO.",
      "....OGO..",
      "....OOO.."
    ],
    wp_greatsword: [
      "..OOO..",
      ".OWWWO.",
      ".OWGWO.",
      ".OWGWO.",
      ".OWGWO.",
      ".OWGWO.",
      ".OWGWO.",
      ".OWGWO.",
      ".OWGWO.",
      ".OWWWO.",
      "OGGGGGO",
      "..OGO..",
      "..OGO..",
      "..OOO.."
    ],
    wp_spear: [
      "...OO...",
      "..OWWO..",
      ".OWWWWO.",
      ".OWWWWO.",
      "..OWWO..",
      "..ORRO..",
      ".ORRRRO.",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OOO.."
    ],
    wp_staff: [
      "..OOOO..",
      ".OGCCGO.",
      "OGWWWWGO",
      ".OGCCGO.",
      "..OOMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OOO.."
    ],
    wp_blood_staff: [
      "..OOOO..",
      ".OGEEGO.",
      "OGGGGGGO",
      ".OGEEGO.",
      "..OOMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OOO.."
    ],
    wp_halberd: [
      ".OOOOO..",
      "OWWWWGO.",
      "OWWWWWO.",
      ".OWWWGO.",
      "..OOGO..",
      ".OROMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OMO..",
      "...OOO.."
    ],
    wp_daggers_pair: [
      ".OO.......OO.",
      "OWGO.....OWGO",
      ".OWGO.....OWO",
      "..OGOO...OGO.",
      "...OGO...OO..",
      "...OO........"
    ],
    wp_fan: [
      "..OOOOOO..",
      ".OWGGGGWO.",
      "OWWGGGGWWO",
      "OWGGGGGGWO",
      ".OGGGGGGO.",
      "..OGGGGO..",
      "...OGGO..."
    ],
    wp_flame: [
      "...OO...",
      "..OGGO..",
      ".OGWWGO.",
      "OGWWWWGO",
      "ORRRRRRO",
      ".ORRRRO.",
      "..OOOO.."
    ],
    wp_club: [".OOOO.","OMWWMO","OMWWMO",".OMMO.","..OMO.","..OMO.","..OMO.","..OOO."],
    wp_cleaver: [".OOOOO.","OWWWWMO","OWWWWMO","OWWWWMO","..OWMO.","...OGO.","...OOO."],
    blade_halo: ["W...........W","O.....W.....O","......O......",".............","W...........W","O...........O"],
    flying_swords_4: ["W..............W","W......WW......W","G......GG......G","................","W..............W","G..............G"],

    /* Spirits & Constructs */
    sp_ghost: [".....OOOOOOOO.....","...OOssssssssOO...","..OshhhhhhhhhhsO..","..OshOEEssOEEhsO..","..OshsssssssshsO..","..OshssSSSSsshsO..","G.OssssssssssssO.G","..OssssssssssssO..","...OssOssssOssO...","...OsO.OssO.OsO...","....O...OO...O...."],
    sp_puppet: ["....OOOOOOOOOO....","...OMMMMMMMMMMO...","..OOffGYGfffffOO..","...OffGYGfffffO...",".OOORRYGYYRRRRRRO.","OWWORRRRRRRRRRRRO.",".OO.ORSSSSSSSSRO..","....ORRRRRRRRRRO..","....ORrRRRRRRrRO..","...OBBO.....OBBO..","...OOOO.....OOOO.."],
    sp_wraith: ["....OOOOOOOOOO....","..OOssssssssssOO..",".OssOEEssssEEOssO.",".OssssOWWWWOssssO.","OOsssssSSSSsssssOO","OWWOOssssssssOOWWO","OWWW.OsssSSsssO...",".OW..OsssOOsssO...",".....OssO..OssO...","......OO....OO...."],
    sp_demon: ["..OG........GO..","..OGGOOOOOOGGO..","...OssssssssO...","..OssOGGGGOssO..","..OssOEEssEEsO..",".OOssssssssssOO.","OsssSSSSSSSSsssO","OsssSssssssSsssO",".OsssSssssSsssO.","..OsssOOOOsssO..","...OssO..OssO..."],
    sp_phantom: [".G....OOOOOO....G.","..G.OOssssssOO.G..","...OsssEEEEsssO...","GG.OssssSSssssO.GG",".OOssssssssssssOO.","OsssSSGGGGGGSSsssO",".OsssssSSSSsssssO.","..OssssOOOOssssO..","..OsssO....OsssO..","...OOO......OOO..."],
    sp_mirage: ["....OOOOOOOO....","...OWWWORRRRO...","..OWWEOORREERO..","...OWWWORRRRO...","..OOssssssssOO..",".OssssGGGGssssO.","OsssssGGGGsssssO","OsssssSSSSsssssO",".OssssssssssssO.","..OssOssssOssO..","...OO......OO..."],
    mirage_shards: ["G............G","G............G","..............","..G........G.."],
    cn_guardian: ["....GGGGGGGG....","..GG..OOOO..GG..",".G..ORRRRRRRO..G","G..ORsCCCCCsRO.G","G..OROCWWWCORO.G",".G..ORsCCCsRO..G","..G.ORrrrrrrO.G.","....ORRRRRRRO...","...GG.ORrRO.GG..","......OOOOO....."],
    cn_gauntlets: ["OOOO..........OOOO","ORRRO........ORRRO","OGGRO........ORGGO","OOOO..........OOOO"],
    cn_giant: [".....OOOOOOOOOO.....","....ORRRRRRRRRRO....","...ORROEEOOEEORRO...","..OOORRRRRRRRRROOO..",".ORRRRrrCCCCrrRRRRO.","ORRRrrRRRGGrrrRRRrrO","ORRO.ORRsRRsRRO.ORRO","OBBO.ORRRRRRRRO.OBBO","OOOO..ORrROORrRO.OOO","......ORrROORrRO....",".....OBBBBOOBBBBO...",".....OOOOOOOOOOOO..."]
  };

  /* ---------- All 34 Distinct Enemy Recipes ---------- */
  const ENEMY_RECIPES = {
    wolf: { pal: { O: "#14121b", a: "#6f778d", b: "#4b5163", c: "#8c96ad", E: "#ffcf4d", W: "#eef2f8" }, parts: [["q_tail_bush", 23, 12], ["q_body", 8, 17], ["q_head_wolf", 2, 11]] },
    wild_boar: { boss: true, pal: { O: "#1a110d", a: "#784932", b: "#4d2b1b", c: "#3a1f13", E: "#ff4f42", W: "#fff3db" }, parts: [["boar_ridge", 10, 12], ["boar_body", 8, 15], ["boar_head", 2, 13]] },
    mountain_tiger: { pal: { O: "#1b110d", a: "#e3953d", b: "#26160e", c: "#ffd48a", E: "#fff076", W: "#f5efe2" }, parts: [["q_tail_bush", 23, 12], ["q_body", 8, 17], ["q_stripes", 9, 18], ["q_head_wolf", 2, 11]] },
    venom_serpent: { pal: { O: "#0f1e14", a: "#42b554", b: "#20592b", c: "#ff4d6d", E: "#ffe866", W: "#d9ffd9" }, parts: [["serp_coil", 7, 17], ["serp_head", 3, 11]] },
    spirit_fox: { pal: { O: "#1b1224", a: "#b47ec9", b: "#6c3f80", c: "#e8c4ff", E: "#fff2a6", W: "#f5ecfc" }, parts: [["q_tails_3", 17, 10], ["q_body", 8, 17], ["q_head_fox", 2, 11]] },
    iron_back_bear: { pal: { O: "#151214", a: "#5d463a", b: "#3b2a22", c: "#b5c2d1", M: "#788596", E: "#ffaa4a", W: "#e6dcc8" }, parts: [["bear_body", 6, 17], ["bear_plates", 10, 14], ["bear_head", 2, 11]] },
    thunder_eagle: { pal: { O: "#18141e", a: "#8c653e", b: "#4a331d", c: "#78e0ff", E: "#ffe666", W: "#ffe39e" }, parts: [["wings_eagle", 6, 11], ["bird_body", 9, 16], ["eagle_head", 7, 10]] },
    ghost_wolf_alpha: { pal: { O: "#102033", a: "#78b8e6", b: "#386b99", c: "#d4f4ff", E: "#ffffff", W: "#e8fbff" }, parts: [["q_tail_bush", 23, 12], ["q_body", 8, 17], ["q_mane_frost", 8, 13], ["q_head_wolf", 2, 10]] },
    flame_lizard: { pal: { O: "#240d0c", a: "#e34f36", b: "#8f1f14", c: "#ff8c3b", R: "#c42318", G: "#ffd84a", E: "#fff275", W: "#ffbe7a" }, parts: [["flame_tail", 24, 14], ["flame_ridge", 10, 13], ["lizard_body", 8, 17], ["serp_head", 2, 12]] },
    jade_python: { pal: { O: "#0d2116", a: "#3dc47e", b: "#19633d", c: "#a8ffcb", G: "#ffd85c", E: "#ffcf4d", W: "#e8fff0" }, parts: [["serp_coil", 7, 17], ["serp_head", 3, 11], ["pyth_crest", 4, 9]] },
    moon_fox_matriarch: { boss: true, pal: { O: "#1a1126", a: "#c996eb", b: "#703c94", c: "#f2dbff", G: "#ffec99", E: "#ffffff", W: "#ffffff" }, parts: [["q_tails_5", 14, 7], ["q_body", 8, 17], ["q_head_fox", 2, 10], ["moon_crown", 4, 7]] },
    ice_qilin: { boss: true, pal: { O: "#0e1d2e", a: "#62bce8", b: "#2b6b9c", G: "#c4f2ff", E: "#ffffff", W: "#e6faff" }, parts: [["qilin_body", 7, 17], ["qilin_head", 3, 11], ["qilin_antlers", 3, 7]] },
    void_roc: { boss: true, pal: { O: "#140e24", a: "#5d438a", b: "#322052", G: "#b278ff", E: "#78e8ff", W: "#d9c2ff" }, parts: [["wings_roc", 3, 9], ["bird_body", 9, 16], ["eagle_head", 7, 10], ["roc_crest", 8, 8]] },
    dragon_spawn: { boss: true, pal: { O: "#0d1a2b", a: "#3c8ce0", b: "#1d4a8a", G: "#ffcf4d", E: "#fff5b8", W: "#ffffff" }, parts: [["wings_dragon", 9, 8], ["dragon_body", 6, 17], ["serp_head", 2, 11], ["dragon_horns", 3, 8]] },
    chaos_behemoth: { boss: true, pal: { O: "#1c0e14", a: "#592836", b: "#2b1019", c: "#9c2d42", G: "#ff8c3b", E: "#ffe066", W: "#f2d9b8" }, parts: [["behemoth_body", 4, 17], ["behemoth_head", 3, 11], ["behemoth_horns", 4, 7]] },

    village_bully: { pal: { O: "#171411", h: "#473324", f: "#e8bf9a", E: "#221814", a: "#8c6d4f", R: "#8a6a4a", r: "#5e4630", B: "#2b1f16" }, parts: [["h_brawler_stance", 7, 17], ["hair_short", 10, 11], ["head_bare", 10, 12]] },
    thug: { pal: { O: "#171411", h: "#2b201b", f: "#deb38e", E: "#221814", S: "#c44536", a: "#594b42", R: "#423730", r: "#2b231e", M: "#788496", W: "#d9e0ea", B: "#211914" }, parts: [["h_thug_hunch", 8, 17], ["head_bandana", 10, 11], ["wp_club", 3, 13]] },
    bandit: { pal: { O: "#171411", b: "#422222", M: "#c79e5c", f: "#dfb58f", E: "#1f1512", S: "#b83535", a: "#4d4238", R: "#3d332b", r: "#29211b", W: "#dbe3eb", G: "#c9963b", B: "#211914" }, parts: [["h_bandit_cloak", 8, 17], ["head_conical", 9, 9], ["wp_saber", 2, 10]] },
    bandit_chief: { boss: true, pal: { O: "#1a1110", h: "#2b1c17", S: "#d45a3b", f: "#dca882", E: "#ffd447", c: "#8c7056", R: "#4d221c", r: "#2e1410", M: "#7d6854", W: "#eef2f7", G: "#d9a74a", B: "#241612" }, parts: [["h_chief_fur", 6, 17], ["head_spiked", 10, 10], ["wp_cleaver", 2, 13]] },
    rogue_cultivator: { pal: { O: "#14181f", h: "#362c2b", f: "#e5c09b", E: "#221a16", S: "#ff8c3b", a: "#3a6275", R: "#2b4a59", r: "#1b303b", G: "#ff5c33", Y: "#e3b448", W: "#fff3b8", B: "#1e2229" }, parts: [["h_rogue_cape", 8, 17], ["hair_topknot", 9, 9], ["head_bare", 10, 11], ["wp_flame", 2, 14]] },
    sect_renegade: { pal: { O: "#141821", h: "#2a2e38", f: "#e4c29e", E: "#ff6b6b", S: "#63b3ed", a: "#d2dce8", R: "#7c94b3", r: "#4d6280", W: "#eef5ff", G: "#ffd447", B: "#202733" }, parts: [["h_renegade_sash", 8, 17], ["hair_topknot", 9, 9], ["head_bare", 10, 11], ["wp_sword", 4, 8]] },
    blood_cultivator: { pal: { O: "#1a0c12", f: "#cfab9b", E: "#ff3b4d", S: "#d4af52", a: "#6e1c2b", R: "#4f121e", r: "#300911", G: "#e0314b", M: "#4f393e", B: "#1c090e" }, parts: [["h_blood_hunched", 8, 17], ["head_hood", 10, 11], ["wp_blood_staff", 3, 9]] },
    demonic_elder: { boss: true, pal: { O: "#170a10", h: "#331622", f: "#d9b4a3", E: "#ff384c", S: "#e0b64f", R: "#7d1930", r: "#3b0b17", G: "#ff5c33", W: "#ffccd2", B: "#1a090e" }, parts: [["h_elder_wings", 8, 16], ["head_horn_crown", 10, 10], ["wp_flame", 2, 14]] },
    heretic_patriarch: { boss: true, pal: { O: "#170e21", h: "#362547", f: "#dec4b4", E: "#c778ff", S: "#ffd447", R: "#341c47", r: "#1f102b", G: "#e5b84b", W: "#eef4ff", B: "#1b1124" }, parts: [["blade_halo", 9, 8], ["h_crow_mantle", 8, 16], ["head_horn_crown", 10, 10], ["wp_greatsword", 2, 8]] },
    sword_hermit: { boss: true, pal: { O: "#151a24", f: "#ebd1b5", E: "#5ca8f5", S: "#80e8ff", R: "#f0f6fc", r: "#9eb8d4", G: "#9ee8ff", W: "#ffffff", B: "#2a3545" }, parts: [["flying_swords_4", 8, 8], ["h_sage_flowing", 7, 16], ["head_hermit", 10, 10], ["wp_sword", 3, 8]] },
    ancient_sovereign: { boss: true, pal: { O: "#17111a", h: "#262129", f: "#e6c8a8", E: "#ffe066", S: "#f5c249", R: "#221d38", r: "#141124", G: "#ffd43b", Y: "#ffdf6b", M: "#a8b5c7", W: "#ffffff", B: "#1c1724" }, parts: [["h_emperor_plate", 7, 16], ["head_emperor", 9, 10], ["wp_halberd", 2, 7]] },

    restless_ghost: { pal: { O: "#141d26", h: "#212b38", s: "#94a6b8", S: "#c4d7eb", E: "#7df2ff", G: "#80f5ff" }, parts: [["sp_ghost", 7, 11]] },
    corpse_puppet: { pal: { O: "#171821", f: "#8fa695", M: "#2b3247", G: "#ffe066", Y: "#e54834", R: "#263b52", r: "#182738", S: "#b89548", W: "#d9e6dc", B: "#161a24" }, parts: [["sp_puppet", 7, 12]] },
    blood_wraith: { boss: true, pal: { O: "#210a10", s: "#a3949c", S: "#c43f54", E: "#ff4f5e", W: "#ffd4d9" }, parts: [["sp_wraith", 7, 11]] },
    heart_demon: { boss: true, pal: { O: "#1c0a26", s: "#2f1942", S: "#9c4dcc", G: "#ff477e", E: "#ffe066" }, parts: [["sp_demon", 8, 11]] },
    tribulation_phantom: { boss: true, pal: { O: "#161d2e", s: "#7c8ea6", S: "#b8cee8", G: "#ffd84a", E: "#fff8c4" }, parts: [["sp_phantom", 7, 10]] },
    illusion_sovereign: { boss: true, pal: { O: "#1b1026", W: "#f5f5fa", R: "#d93848", E: "#ffd84a", s: "#5a4278", S: "#a47ec9", G: "#7de8ff" }, parts: [["mirage_shards", 9, 10], ["sp_mirage", 8, 11], ["wp_fan", 1, 14]] },
    formation_guardian: { boss: true, pal: { O: "#1a1712", R: "#8c8273", r: "#5e564b", s: "#b5ac9c", C: "#4df2c6", W: "#ffffff", G: "#ffd85c" }, parts: [["cn_gauntlets", 7, 16], ["cn_guardian", 8, 11]] },
    stone_giant: { boss: true, pal: { O: "#161a1d", R: "#6f7a85", r: "#4a525c", s: "#98a4b3", C: "#54e0b8", G: "#a6ffe6", E: "#ffd84a", B: "#2c3138" }, parts: [["cn_giant", 6, 11]] }
  };

  /* ---------- Named / Cast NPC Look Defaults ---------- */
  const CAST_ROLE_LOOK = {
    bully:  { hair: "#3d281f", hairStyle: "short", robe: "#6e4232", trim: "#c94b3b", weapon: "fists" },
    rich:   { hair: "#211c29", hairStyle: "topknot", robe: "#5b3b75", trim: "#ffd447", weapon: "fan", motif: "lotus" },
    friend: { hair: "#2e2a24", hairStyle: "short", robe: "#49755a", trim: "#c4e8a6", weapon: "ironbark_staff" },
    crush:  { hair: "#1f1b2b", hairStyle: "bun", robe: "#4c72a6", trim: "#f5c2d4", weapon: "spirit_blade", motif: "lotus" },
    genius: { hair: "#d4dce8", hairStyle: "long", robe: "#eaf2fc", trim: "#5ca8f5", weapon: "spirit_blade", motif: "sword" }
  };

  // Returns [partId, ox, oy, localPalette] anchored at the hand (x=8, y=19).
  function weaponPartFor(wId, atkSub) {
    if (wId === "iron_sword")        return ["wp_sword", 4, 8, { W: "#c4cedb", G: "#b89048" }];
    if (wId === "spirit_blade")      return ["wp_sword", 4, 8, { W: "#8cf0ff", G: "#5ca8f5" }];
    if (wId === "cold_iron_saber")   return ["wp_saber", 2, 10, { W: "#9ee8ff", G: "#54749c" }];
    if (wId === "thunderwood_sword") return ["wp_sword", 4, 8, { W: "#ffe466", G: "#8c592b" }];
    if (wId === "void_splitter")     return ["wp_greatsword", 4, 8, { W: "#7354a8", G: "#d48cff" }];
    if (wId === "heavenpiercer")     return ["wp_greatsword", 4, 8, { W: "#fff8c4", G: "#ffd43b" }];
    if (wId === "ironbark_staff")    return ["wp_staff", 4, 8, { M: "#6e4c2e", C: "#52e39a", G: "#d4a448" }];
    if (wId === "twin_jade_daggers") return ["wp_daggers_pair", 3, 16, { W: "#5ce89e", G: "#ffd84a" }];
    if (wId === "wolf_fang_spear")   return ["wp_spear", 4, 6, { W: "#f5efe0", R: "#d93434", M: "#634c3b" }];
    if (wId === "fan")               return ["wp_fan", 2, 14, { W: "#f5f5fa", G: "#e5b84b" }];
    if (wId === "orb")               return ["wp_flame", 2, 14, { R: "#4c9aff", G: "#9ee8ff", W: "#ffffff" }];
    if (wId === "blood_staff")       return ["wp_blood_staff", 4, 8, { M: "#472c32", G: "#d93448", E: "#ffe066" }];
    if (wId === "halberd")           return ["wp_halberd", 3, 7, { M: "#7a8699", G: "#ffd447", W: "#f0f7ff" }];
    if (wId === "swords_halo")       return ["flying_swords_4", 8, 8, { W: "#ffffff", G: "#80e8ff" }];
    if (wId === "fists")             return null;
    if (atkSub === "blade")          return ["wp_sword", 4, 8, { W: "#b8c7d9", G: "#967042" }];
    if (atkSub === "spell")          return ["wp_flame", 2, 14, { R: "#4c9aff", G: "#8cf0ff", W: "#ffffff" }];
    if (atkSub === "soul")           return ["wp_flame", 2, 14, { R: "#7b40b8", G: "#d48cff", W: "#f2dbff" }];
    return null;
  }

  function composeHumanoid(cfg, scale, mirrorRight) {
    const pal = {
      O: "#17111a",
      [HUMANOID_MATERIAL_TOKENS.skin]: cfg.skin || "#e6c3a1",
      E: cfg.eyes || "#221814",
      [HUMANOID_MATERIAL_TOKENS.hair]: cfg.hair || "#2b2029",
      a: cfg.robe || "#6b5440",
      [HUMANOID_MATERIAL_TOKENS.clothBase]: cfg.robe || "#6b5440",
      [HUMANOID_MATERIAL_TOKENS.clothShadow]: cfg.robeDark || cfg.robe || "#453427",
      [HUMANOID_MATERIAL_TOKENS.clothHighlight]: cfg.trim || "#c9a252",
      [HUMANOID_MATERIAL_TOKENS.clothAccent]: cfg.collarCol || cfg.armorAccent || cfg.trim || "#c9a252",
      c: cfg.cloak || "#33263d",
      M: cfg.metal || "#9aa6b8",
      B: cfg.boots || "#261b14",
      W: "#eef4fa",
      G: cfg.gold || "#ffd447",
      Y: cfg.wingsGold || "#ffd866",
      b: cfg.maskCol || "#2b222e"
    };
    const parts = [];
    // Draw order is intentional: back silhouette (wings/cloak), body and
    // chest details, collar, face/head, facial hair/horns, hair, mask,
    // headgear, then the foreground held weapon. Later layers cover earlier ones.
    if (cfg.wings === "seraph") parts.push(["wings_seraph", 8, 12]);
    else if (cfg.wings === "dragon") parts.push(["wings_dragon", 8, 11]);
    else if (cfg.wings === "shadow") parts.push(["wings_shadow", 8, 12]);

    if (cfg.cloak) parts.push([cfg.motif === "shroud" ? "npc_shroud" : "npc_cloak", 14, 17]);

    const bodyPart = cfg.elder ? "npc_body_elder" : (cfg.female ? "npc_body_f" : "npc_body_m");
    parts.push([bodyPart, 8, 17]);

    // Motif / per-sect chest emblem & collar accents (kept strictly inside 32x32 frame)
    if (cfg.motif === "dragon") parts.push(["motif_dragon", 11, 20]);
    else if (cfg.motif === "lotus") parts.push(["motif_lotus", 11, 20]);
    else if (cfg.motif === "sword") parts.push(["motif_sword", 11, 20]);
    else if (cfg.motif === "cloud") parts.push(["motif_cloud", 11, 20]);
    else if (cfg.motif === "shadowfire") parts.push(["motif_dragon", 11, 20, { G: "#ff5938" }]);
    else if (cfg.sectBadge === "cloud") parts.push(["motif_cloud", 11, 20]);
    else if (cfg.sectBadge === "sword") parts.push(["motif_sword", 11, 20]);
    else if (cfg.sectBadge === "lotus" || cfg.sectBadge === "moon") parts.push(["motif_lotus", 11, 20]);
    const coinHeadpiece = cfg.sectBadge === "coin";

    if (cfg.collar === "high") parts.push(["collar_high", 10, 16]);
    else if (cfg.collar === "pelt" || cfg.sectBadge === "pelt" || cfg.motif === "fur") parts.push(["collar_pelt", 10, 16]);

    const hy = cfg.elder ? 12 : 11;
    parts.push(["head_bare", 10, hy]);
    if (cfg.elder && !cfg.female) parts.push(["elder_beard", 10, hy + 4]);
    if (cfg.horns === "demon" || cfg.horns === "dragon") parts.push(["horns_demon", 10, hy - 3]);

    const hs = cfg.hairStyle || (cfg.female ? "bun" : "topknot");
    if (hs === "long") parts.push(["hair_long", 10, hy]);
    else if (hs === "bun") parts.push(["hair_bun", 10, hy - 1]);
    else if (hs === "twin") parts.push(["hair_twin", 9, hy - 1]);
    else if (hs === "wild") parts.push(["hair_wild", 9, hy - 1]);
    else if (hs === "braid") parts.push(["hair_braid", 10, hy]);
    else if (hs === "short") parts.push(["hair_short", 10, hy]);
    else parts.push(["hair_topknot", 10, hy - 2]);

    if (coinHeadpiece) parts.push(["helm_coin_cap", 10, hy - 2]);

    if (cfg.mask === "theater") parts.push(["mask_theater", 11, hy + 2]);
    else if (cfg.mask === "half") parts.push(["mask_half", 11, hy + 2]);
    else if (cfg.mask === "cloth") parts.push(["mask_cloth", 11, hy + 3]);

    if (cfg.helm === "iron_cap") parts.push(["helm_iron_cap", 10, hy - 1]);
    else if (cfg.helm === "jade_circlet") parts.push(["helm_jade_circlet", 10, hy + 1]);
    else if (cfg.helm === "storm_crown") parts.push(["helm_storm_crown", 10, hy - 3]);
    else if (cfg.helm === "dragon_helm") parts.push(["helm_dragon", 10, hy - 3]);
    else if (cfg.helm === "sage_crown") parts.push(["helm_sage_crown", 10, hy - 3]);
    else if (cfg.helm === "emperor") parts.push(["head_emperor", 9, hy - 1]);
    else if (cfg.helm === "veil") parts.push(["helm_veil", 10, hy - 1]);
    else if (cfg.helm === "hood") parts.push(["head_hood", 9, hy - 1]);

    const wp = weaponPartFor(cfg.weapon, cfg.atkSub);
    if (wp) {
      parts.push([wp[0], wp[1], wp[2], wp[3]]);
    }
    const cv = composeParts(parts, pal, scale || 4, 32, 32, !!mirrorRight);
    if (cfg.aura) drawAura(cv, cfg.aura, mirrorRight ? 0.48 : 0.52);
    return cv;
  }

  function darkenHex(hex, factor) {
    if (!hex || hex[0] !== "#" || hex.length !== 7) return hex;
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(8, Math.round(((n >> 16) & 255) * factor));
    const g = Math.max(8, Math.round(((n >> 8) & 255) * factor));
    const b = Math.max(8, Math.round((n & 255) * factor));
    return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }

  function buildPlayerLook(align, opts) {
    const eq = (opts && opts.equip) || {};
    const sectPal = opts && opts.sect && SECT_PAL[opts.sect];
    const bgPal = opts && opts.bg && BG_PAL[opts.bg];
    const basePal = (eq.a && ARMOR_PAL[eq.a]) || sectPal || bgPal || ALIGN_PAL[align] || ALIGN_PAL.rogue;
    const rootCol = ROOT_TRIM[Math.max(0, Math.min(ROOT_TRIM.length - 1, opts.root || 0))];
    const fem = opts.gender === "female";
    const elder = (opts.age || 0) >= 65 && !opts.restored;
    const hair = opts.restored ? "#22192b" : elder ? "#dbe2eb" : (opts.root === 0 ? "#361e1b" : opts.root === 5 ? "#f0e2a8" : "#241d29");
    return {
      female: fem,
      elder,
      hair,
      hairStyle: fem ? (opts.restored ? "long" : "bun") : (opts.bg === "commoner" && !opts.sect ? "short" : elder ? "long" : "topknot"),
      robe: basePal.R,
      robeDark: basePal.r,
      trim: eq.a ? basePal.S : (opts.restored ? "#ffe880" : (sectPal || bgPal ? basePal.S : rootCol)),
      cloak: eq.a === "starfall_vestments" ? "#3b4794" : eq.a === "dragonscale_armor" ? "#6b1919" : null,
      armorAccent: basePal.C,
      sectBadge: sectPal ? sectPal.badge : null,
      collar: eq.a === "dragonscale_armor" ? "high" : eq.a === "boar_hide_mail" ? "pelt" : "none",
      helm: eq.h || (opts.restored ? "jade_circlet" : "none"),
      weapon: eq.w || null,
      atkSub: opts.atkSub || "strike",
      aura: (opts.realm || 0) > 0 ? auraColor(opts.realm) : (opts.restored ? "#ffdf6b" : null)
    };
  }

  function resolveNpcLook(opts) {
    const chList = (G.data.characters && G.data.characters.characters) || [];
    const sc = opts.staticId ? chList.find(c => c.id === opts.staticId) : null;
    const lk = (sc && sc.look) || null;
    const castKey = opts.npcRel && CAST_ROLE_LOOK[opts.npcRel] ? opts.npcRel : null;
    const roleLk = castKey ? CAST_ROLE_LOOK[castKey] : null;
    const fem = ((sc && sc.gender) || opts.npcGender) === "female";
    const age = (sc && sc.age) || opts.npcAge || 28;
    const sectName = (sc && (sc.sect || sc.faction)) || opts.npcSect;
    const sectPal = sectName && SECT_PAL[sectName];
    const robe = (lk && lk.robe) || (roleLk && roleLk.robe) || (sectPal && sectPal.R) || (opts.npcRel === "rival" ? "#592638" : "#4d5c6e");
    const hair = (lk && lk.hair) || (roleLk && roleLk.hair) || (age >= 65 ? "#e0e6ef" : "#262029");
    const elder = age >= 65 && age < 900 && !((sc && sc.realm >= 11));
    return {
      female: fem,
      elder,
      skin: (lk && lk.skin) || "#e5c29e",
      hair,
      hairStyle: (lk && lk.hairStyle) || (roleLk && roleLk.hairStyle) || (fem ? "bun" : (age >= 65 ? "long" : "topknot")),
      robe,
      robeDark: darkenHex(robe, 0.68),
      trim: (lk && lk.trim) || (roleLk && roleLk.trim) || (sectPal && sectPal.S) || "#cfa452",
      cloak: (lk && lk.cloak) || null,
      wings: (lk && lk.wings) || "none",
      horns: (lk && lk.horns) || "none",
      mask: (lk && lk.mask) || "none",
      helm: (lk && lk.helm) || "none",
      motif: (lk && lk.motif) || (roleLk && roleLk.motif) || "none",
      collar: (lk && lk.collar) || "none",
      sectBadge: !lk && sectPal ? sectPal.badge : null,
      weapon: (lk && lk.weapon) || (roleLk && roleLk.weapon) || "iron_sword",
      aura: (lk && lk.aura) || ((opts.realm || 0) >= 2 ? auraColor(opts.realm) : null)
    };
  }

  function spriteFor(kind, id, opts) {
    opts = opts || {};
    if (kind === "player") return composeHumanoid(buildPlayerLook(id, opts), 4, true);
    if (kind === "summon") {
      const pal = id ? { O: "#2b1d0c", s: "#f6d776", E: "#ffffff" } : { O: "#142636", s: "#6de1ff", E: "#e6fbff" };
      return paintGrid(SUMMON_GRID, pal, 4);
    }
    if (kind === "npc" || opts.staticId || opts.npcGender || id === "person") {
      return composeHumanoid(resolveNpcLook(opts), 4, false);
    }

    const eid = opts.id || "";
    const ek = kind === "enemy" ? id : kind;
    const recipe = ENEMY_RECIPES[eid] ||
      (ek === "beast" ? ENEMY_RECIPES.wolf :
        ek === "spirit" ? ENEMY_RECIPES.restless_ghost :
          ek === "construct" ? ENEMY_RECIPES.formation_guardian :
            ENEMY_RECIPES.bandit);
    const cv = composeParts(recipe.parts, recipe.pal, 4, 32, 32, false);
    if (opts.boss && !recipe.boss) drawAura(cv, "#f2c65a", 0.5);
    return cv;
  }

  /* ---------- Stage B: Priority-Ordered Backdrops, Time-of-Day, Parallax Layers & Weather ---------- */
  function strHash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // Documented strict priority order matching every inventoried battle context:
  // 1. Mindscape / Mirage Theater  2. R16-R18 Secret Chamber  3. Clockwork / Tribulation Sky
  // 4. Specific Dungeons & Gates   5. Tournament Arena       6. Academy Courtyard
  // 7. Sect Burning Gates          8. Sect Hall vs Yard      9. Ruins / Graveyard
  // 10. Town Alley vs Market Day   11. Forest Road / Snow Peak / Bamboo Woods  12. Mountain Fallback
  function pickBackdropKey(context) {
    const c = context || {};
    const cid = c.ctxId || c.id || "";
    const eid = c.enemyId || c.id || "";
    const rid = c.raid || "";

    if (cid === "heart_demon_whisper" || eid === "heart_demon") return "mindscape";
    if (cid === "mirage_sovereign_ambush" || eid === "illusion_sovereign" || rid === "mirror_court") return "mirage_theater";
    if (/r18|r16|furnace|pleasure|dual/i.test(cid)) return "r18_chamber";
    if (rid === "clockwork_heaven" || cid === "clockwork_heaven") return "clockwork_heaven";
    if (eid === "tribulation_phantom" || cid === "tribulation") return "tribulation";

    const dungeonKeys = ["wolf_den", "bandit_fort", "miasma_swamp", "sunken_vault", "blood_cathedral", "dragon_tomb", "frozen_world", "ghost_hell", "beast_primeval"];
    if (dungeonKeys.includes(rid)) return rid;
    if (dungeonKeys.includes(cid)) return cid;

    if (/^tf_/.test(cid)) return "tournament";
    if (/^school_/.test(cid)) return "academy";
    if (cid === "sect_war" || cid === "mi_infil_2" || cid === "mi_infil_3b") return "sect_war";
    if (["senior_scolds_you", "mock_battle_challenge", "duty_watchdog", "mi_elder_2", "mi_envoy_2", "sect_mock", "sect_spar", "mentor_test"].includes(cid)) return "sect_hall";
    if (["sect_yearly_tournament", "ethos_duel_challenge", "sparring_partner", "mi_renegade_2", "sibling_fight", "rival_frames_you"].includes(cid) || (c.src === "social" && c.sect)) return "sect_yard";
    if (cid === "explore_ruins" || cid === "mi_temple_3" || c.kind === "construct") return "ruins";
    if (cid === "old_battlefield_graveyard" || (c.kind === "spirit" && !c.raid)) return "graveyard";
    if (["thief_in_night", "assassin", "parent_debt", "ghost_story", "rob_traveller", "kill_stranger", "hunter_arrives"].includes(cid)) return "town_alley";
    if (["ambush", "bandits", "bandit_king", "caravan_job", "mi_pilgrims_2", "rare_pine_bandits", "friend_in_danger", "friend_slain", "mentor_in_trouble", "partner_attacked", "demonic_cultivator", "rival_ambush"].includes(cid)) return "forest_road";
    if (["street_fight", "bully", "village_under_attack", "rival_provocation", "duel_challenge", "conscription"].includes(cid) || (c.kind === "human" && !c.raid && !c.sect)) return "town_day";
    if (cid === "ancient_beast_sleeps" || cid === "ancient_rival" || cid === "moonlit_duel" || eid === "ice_qilin") return "snow_peak";
    if (["practice_woods", "hunt", "tame_beast", "wolf_pelt_trade", "hungry_wolves", "bounty_board", "demon_beast_hunt", "mi_beast_1", "spirit_spring"].includes(cid) || c.kind === "beast") return "bamboo_woods";
    return "mountain";
  }

  function pickTod(key, c) {
    if (["mindscape", "mirage_theater", "r18_chamber", "town_alley", "ghost_hell", "graveyard", "blood_cathedral", "dragon_tomb"].includes(key) || (c && c.ctxId === "moonlit_duel")) return "night";
    if (["tribulation", "sect_war", "bandit_fort", "miasma_swamp"].includes(key)) return "dusk";
    if (["tournament", "academy", "town_day", "sect_yard"].includes(key)) return "day";
    const modes = ["dawn", "day", "dusk", "night"];
    const h = strHash((c && (c.ctxId || c.id || c.enemyId) || key) + ":" + ((c && c.age) || 0));
    return modes[h % modes.length];
  }

  function pickWeather(key) {
    if (key === "frozen_world" || key === "snow_peak") return "snow";
    if (key === "sect_war" || key === "dragon_tomb" || key === "r18_chamber") return "embers";
    if (key === "tribulation" || key === "ruins") return "rain";
    if (key === "bamboo_woods" || key === "academy" || key === "forest_road") return "leaves";
    if (key === "miasma_swamp" || key === "ghost_hell" || key === "graveyard") return "mist";
    if (key === "tournament" || key === "mirage_theater") return "petals";
    return "none";
  }

  const SKY_PRESETS = {
    day:   ["#4b7ca8", "#5f93bf", "#76aad4", "#92c0e3", "#b2d6f0", "#d4ebf7"],
    dawn:  ["#3f436e", "#63537d", "#94647a", "#c97d76", "#eba67a", "#f7cc94"],
    dusk:  ["#292242", "#472c54", "#70385c", "#9e4959", "#c96751", "#eb9363"],
    night: ["#101526", "#171f36", "#1e2a47", "#263659", "#30446e", "#3c5482"]
  };

  function makeCanvas(w, h) {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    return [cv, (x, y, rw, rh, col) => { ctx.fillStyle = col; ctx.fillRect(x * 2, y * 2, rw * 2, rh * 2); }, ctx];
  }

  function sceneLayers(context) {
    const c = context || {};
    const key = pickBackdropKey(c);
    const tod = pickTod(key, c);
    const weather = pickWeather(key);
    const isBoss = c.floorType === "boss";

    const [skyCv, sPx] = makeCanvas(320, 192);
    const [midCv, mPx] = makeCanvas(320, 192);
    const [fgCv, fPx] = makeCanvas(320, 192);

    // 1. Sky layer (per biome or time-of-day)
    let sky = SKY_PRESETS[tod] || SKY_PRESETS.day;
    if (key === "mindscape") sky = ["#290826", "#420b3a", "#5e114f", "#7a1863", "#521245", "#240824"];
    else if (key === "mirage_theater") sky = ["#260f2b", "#3d163d", "#541e4d", "#6e2959", "#4a1b3d", "#2b0f26"];
    else if (key === "r18_chamber") sky = ["#260a10", "#380f17", "#4a151e", "#591b24", "#3b1017", "#24090e"];
    else if (key === "clockwork_heaven") sky = ["#182742", "#263b5e", "#38527a", "#4e6b94", "#6e87ab", "#94a8c4"];
    else if (key === "tribulation") sky = ["#121029", "#1d183d", "#292154", "#382c6e", "#493787", "#5e46a1"];
    else if (key === "ghost_hell") sky = ["#17070c", "#260b12", "#38101a", "#4d1723", "#360f17", "#1e080d"];
    else if (key === "miasma_swamp") sky = ["#182924", "#21362e", "#2b453a", "#375748", "#476b57", "#5c826a"];
    else if (key === "frozen_world") sky = ["#2e4e6e", "#3f658a", "#527da6", "#6c97bf", "#8db4d6", "#b5d4eb"];
    else if (key === "sunken_vault") sky = ["#0e242b", "#14333b", "#1c444d", "#24575e", "#2e6b70", "#3a8082"];
    else if (key === "blood_cathedral") sky = ["#1f0b12", "#2e101b", "#401524", "#541b2e", "#3d1220", "#260b14"];
    else if (key === "wolf_den" || key === "dragon_tomb") sky = ["#111524", "#181e30", "#20273d", "#29324d", "#333e5c", "#3e4a6b"];
    sky.forEach((col, i) => sPx(0, i * 11, 160, 12, col));
    if (tod === "night" && key !== "mindscape" && key !== "r18_chamber") {
      sPx(124, 10, 10, 10, "#f5ecd0"); sPx(127, 10, 8, 8, sky[1]); // crescent moon
      [[18,8],[44,18],[76,12],[102,22],[146,14]].forEach(([sx, sy]) => sPx(sx, sy, 1, 1, "#ffffff"));
    } else if (key !== "mindscape" && key !== "r18_chamber" && key !== "wolf_den" && key !== "dragon_tomb" && key !== "blood_cathedral") {
      sPx(16, 12, 30, 4, "rgba(255,255,255,0.28)");
      sPx(98, 16, 36, 4, "rgba(255,255,255,0.24)");
    }

    // 2. Parallax Midground layer + 3. Foreground/Ground layer per context
    if (key === "mindscape") {
      // Heart-Demon Mindscape: inverted floating shards & fractured glowing abyss, NO horizon ground!
      [[18,16,10,18],[58,8,14,12],[104,20,12,20],[136,12,10,14],[36,54,16,14],[84,48,18,16],[128,60,14,12]].forEach(([x,y,w,h]) => {
        mPx(x, y, w, h, "#17051a"); mPx(x + 1, y + 1, w - 2, h - 2, "#b52894"); mPx(x + 3, y + 3, 2, 2, "#ff9ee8");
      });
      // Mirror cracks & floating void stepping runes directly under characters (no solid ground strip)
      for (let i = 0; i < 160; i += 20) fPx(i, 46 + (i % 3) * 8, 12, 1, "#ff477e");
      fPx(18, 72, 34, 4, "#8a1c6e"); fPx(20, 72, 30, 2, "#ff78d4");
      fPx(106, 72, 38, 4, "#8a1c6e"); fPx(108, 72, 34, 2, "#ff78d4");
    } else if (key === "mirage_theater") {
      // Draped curtains, broken mirrors & floating illusion stage
      for (let x = 0; x < 160; x += 26) mPx(x, 0, 12, 42, "#5c1324");
      [[28,12,18,28],[70,8,20,32],[114,14,18,26]].forEach(([x,y,w,h]) => {
        mPx(x, y, w, h, "#2d1a40"); mPx(x+2, y+2, w-4, h-4, "#6dd8ff"); mPx(x+4, y+4, 3, h-8, "#ffffff");
      });
      fPx(0, 0, 160, 8, "#7d1424"); fPx(0, 8, 160, 2, "#ffd447"); // theater valance
      fPx(0, 62, 160, 34, "#402145"); fPx(0, 62, 160, 2, "#ffd447");
      for (let x = 0; x < 160; x += 16) fPx(x, 64, 1, 32, "#29142e");
    } else if (key === "r18_chamber") {
      // Red-lantern cellar / pleasure-furnace chamber
      mPx(16, 10, 14, 52, "#4d2323"); mPx(130, 10, 14, 52, "#4d2323");
      [38, 80, 122].forEach(lx => {
        mPx(lx, 0, 1, 14, "#1a0a0d");
        mPx(lx - 4, 14, 9, 10, "#e03131"); mPx(lx - 2, 16, 5, 6, "#ffba38");
      });
      fPx(70, 44, 20, 18, "#6e1c1c"); fPx(74, 48, 12, 8, "#ff922b"); // dual furnace glow
      fPx(0, 62, 160, 34, "#3b2323"); fPx(0, 62, 160, 2, "#8c2b2b");
    } else if (key === "tribulation") {
      // Violent storm clouds, triple jagged sky bolts striking scorched ritual basalt slabs
      mPx(14, 6, 46, 8, "#221a47"); mPx(92, 8, 52, 8, "#221a47");
      [[26, 12, 50], [78, 8, 54], [126, 14, 48]].forEach(([bx, by, bot]) => {
        mPx(bx, by, 2, 16, "#fff7c2"); mPx(bx - 4, by + 16, 6, 2, "#ffe25c");
        mPx(bx - 4, by + 18, 2, bot - by - 18, "#ffd43b");
        fPx(bx - 8, 62, 12, 2, "#fff275"); // scorched spark impact
      });
      fPx(0, 62, 160, 34, "#302a42"); fPx(0, 62, 160, 3, "#6d608c");
      [20, 68, 118].forEach(rx => fPx(rx, 68, 18, 3, "#1f192e"));
    } else if (key === "clockwork_heaven") {
      // Distinct celestial bronze astrolabe arches, rotating brass cogs & golden piston pillars!
      const gear = (gx, gy, r, toothCol, rimCol) => {
        mPx(gx - 2, gy - 2, r + 4, 2, toothCol); mPx(gx - 2, gy + r, r + 4, 2, toothCol);
        mPx(gx - 2, gy, 2, r, toothCol); mPx(gx + r, gy, 2, r, toothCol);
        mPx(gx, gy, r, r, rimCol); mPx(gx + 4, gy + 4, r - 8, r - 8, sky[2]);
        mPx(gx + Math.floor(r / 2) - 2, gy + Math.floor(r / 2) - 2, 4, 4, "#ffe066");
      };
      gear(22, 14, 18, "#8c6b2e", "#d4a948");
      gear(112, 18, 22, "#735929", "#e0b85c");
      gear(68, 8, 14, "#967432", "#c4963b");
      mPx(78, 24, 2, 38, "#c4963b"); // central pendulum rod
      fPx(0, 62, 160, 34, "#594b36"); fPx(0, 62, 160, 3, "#d9b04c");
      for (let x = 0; x < 160; x += 20) fPx(x, 65, 2, 31, "#3b3022");
    } else if (key === "tournament") {
      // Grand Arena with spectator stands & colorful sect banners!
      mPx(0, 34, 160, 28, "#6b5d4d");
      for (let x = 6; x < 156; x += 6) {
        mPx(x, 38, 4, 6, x % 12 ? "#c94b3b" : "#4275b5"); mPx(x + 1, 35, 2, 3, "#e6c3a1"); // crowd!
      }
      [14, 46, 110, 142].forEach((bx, idx) => {
        fPx(bx, 18, 2, 44, "#4a3828");
        fPx(bx + 2, 20, 10, 14, idx % 2 ? "#c93434" : "#3a78b8");
        fPx(bx + 4, 24, 6, 3, "#ffd447");
      });
      fPx(0, 62, 160, 34, "#9e8e74"); fPx(0, 62, 160, 3, "#c4963b");
      for (let x = 20; x < 160; x += 24) fPx(x, 65, 1, 31, "#7d6f59");
    } else if (key === "academy") {
      // Qinghe Academy: curved tiled wall, red wooden pillars, ink plaque
      mPx(10, 26, 140, 36, "#dfd7c4"); mPx(6, 22, 148, 5, "#2d5948");
      [18, 56, 100, 138].forEach(rx => fPx(rx, 27, 4, 35, "#8c2626"));
      fPx(68, 34, 24, 10, "#2b2117"); fPx(70, 36, 20, 6, "#f0d47a");
      fPx(0, 62, 160, 34, "#8a8576"); fPx(0, 62, 160, 2, "#4a6650");
    } else if (key === "sect_war") {
      // Burning sect gate, towering smoke & red blaze sky
      mPx(24, 22, 112, 40, "#4a2422"); mPx(18, 18, 124, 6, "#1f1515");
      [34, 68, 92, 122].forEach(fx => {
        mPx(fx, 36, 10, 26, "#e84828"); mPx(fx + 2, 40, 6, 20, "#ffd43b");
      });
      fPx(0, 62, 160, 34, "#4d3830"); fPx(0, 62, 160, 3, "#8a3622");
    } else if (key === "sect_hall") {
      // Interior Jade-Tile Sect Hall + hanging calligraphy scroll & incense brazier
      mPx(0, 8, 160, 54, "#cfc4ac");
      mPx(64, 14, 32, 34, "#241d17"); mPx(66, 16, 28, 30, "#f2ebd9"); mPx(78, 22, 4, 18, "#2b2117");
      [12, 40, 116, 144].forEach(rx => fPx(rx, 8, 6, 54, "#8c2424"));
      fPx(0, 62, 160, 34, "#7a8c84"); fPx(0, 62, 160, 2, "#4f5e57");
      for (let x = 0; x < 160; x += 20) fPx(x, 64, 1, 32, "#5b6b64");
    } else if (key === "sect_yard") {
      for (let x = 0; x < 160; x += 4) mPx(x, 42 + Math.round(Math.sin(x * 0.05) * 6), 4, 24, "#526a82");
      fPx(22, 40, 14, 22, "#5c422c"); fPx(24, 44, 10, 2, "#9ee8ff"); // sword rack
      fPx(124, 36, 12, 26, "#787266"); fPx(127, 42, 6, 12, "#d9b44a"); // carved stele
      fPx(0, 62, 160, 34, "#968a78"); fPx(0, 62, 160, 2, "#5f564a");
    } else if (key === "ruins" || key === "sunken_vault") {
      const sunk = key === "sunken_vault";
      if (sunk) { // Sea-caustic waves overhead, swaying kelp ribbons & jade-locked underwater coffer
        [18, 64, 112].forEach(wx => mPx(wx, 6, 26, 2, "rgba(130,245,235,0.35)"));
        [14, 138].forEach(kx => { mPx(kx, 26, 3, 36, "#1c6b4e"); mPx(kx + 3, 32, 2, 24, "#2d9c72"); });
        fPx(70, 50, 20, 12, "#244d47"); fPx(72, 52, 16, 8, "#3dc79b"); fPx(78, 54, 4, 4, "#ffd84a"); // jade vault coffer
      }
      [16, 48, 104, 134].forEach((pxX, i) => {
        const h = 24 + (i % 2) * 14;
        mPx(pxX, 62 - h, 10, h, sunk ? "#2e635f" : "#6b6e68");
        mPx(pxX + 2, 66 - h, 6, 4, "#5cf0d8");
      });
      fPx(0, 62, 160, 34, sunk ? "#1c3d3b" : "#5c594f");
      fPx(0, 62, 160, 3, sunk ? "#2c736b" : "#3d6e52");
    } else if (key === "ghost_hell") {
      // Horned underworld hell-gate, stacked bone cairns, crimson-green spirit fire & cracked volcanic slate
      mPx(46, 16, 6, 46, "#2b0d14"); mPx(108, 16, 6, 46, "#2b0d14"); // hell gate pillars
      mPx(36, 12, 88, 6, "#5c1622"); mPx(32, 8, 8, 6, "#8c2232"); mPx(120, 8, 8, 6, "#8c2232");
      [[22,52],[134,54]].forEach(([bx,by]) => { fPx(bx, by, 10, 10, "#dfd7c4"); fPx(bx+2, by+3, 2, 2, "#1c0a10"); }); // bone cairns
      [[42,42],[112,38]].forEach(([wx,wy]) => { fPx(wx, wy, 4, 6, "#e83b48"); fPx(wx+1, wy+2, 2, 3, "#a6ff9e"); }); // spectral hellfire
      fPx(0, 62, 160, 34, "#240e13"); fPx(0, 62, 160, 3, "#78202c");
    } else if (key === "graveyard") {
      // Moonlit misty cemetery with crooked carved gravestones, dry weeping tree & cyan soul wisps
      mPx(118, 18, 6, 44, "#242c33"); mPx(104, 14, 34, 6, "#1d2429"); // dry dead tree
      for (let x = 14; x < 110; x += 22) { mPx(x, 42 + (x % 7), 8, 20, "#4c5666"); mPx(x + 2, 46 + (x % 7), 4, 2, "#738299"); }
      [[26,38],[76,34],[136,44]].forEach(([wx,wy]) => { fPx(wx, wy, 3, 4, "#6be3ff"); fPx(wx+1, wy+1, 1, 2, "#ffffff"); });
      fPx(0, 62, 160, 34, "#2f3d33"); fPx(0, 62, 160, 3, "#485e4c");
    } else if (key === "blood_cathedral") {
      [26, 70, 114].forEach(ax => { mPx(ax, 10, 20, 40, "#1c0a12"); mPx(ax+3, 14, 14, 32, "#a61c2e"); });
      fPx(0, 62, 160, 34, "#2e1018"); fPx(0, 62, 160, 2, "#751929");
    } else if (key === "bandit_fort") {
      for (let x = 0; x < 160; x += 6) mPx(x, 34, 5, 28, "#4d3320");
      mPx(116, 18, 26, 44, "#3b2617");
      fPx(0, 62, 160, 34, "#755f47"); fPx(0, 62, 160, 3, "#54412c");
    } else if (key === "miasma_swamp") {
      [14, 42, 118, 145].forEach(tx => { mPx(tx, 26, 4, 36, "#17241e"); mPx(tx-6, 22, 16, 8, "#1c2b23"); });
      fPx(0, 62, 160, 34, "#283b2c"); fPx(0, 62, 160, 3, "#3b5e3d");
      [[22,72,26,6],[96,78,32,7]].forEach(([x,y,w,h]) => { fPx(x,y,w,h,"#459c56"); fPx(x+4,y+2,2,1,"#9eff8f"); });
    } else if (key === "wolf_den" || key === "dragon_tomb" || key === "frozen_world") {
      const snow = key === "frozen_world", tomb = key === "dragon_tomb";
      for (let sx = 12; sx < 150; sx += 24) mPx(sx, 0, 5, 16 + (sx % 9), snow ? "#5c92bd" : tomb ? "#292030" : "#181d2e");
      if (tomb) {
        [24, 130].forEach(gx => { mPx(gx, 14, 6, 48, "#7a5e2b"); mPx(gx + 1, 16, 2, 44, "#ffd447"); });
        mPx(40, 10, 80, 6, "#8c6b2e"); // gilded dragon beam arch
        fPx(70, 48, 20, 14, "#8a6220"); fPx(72, 50, 16, 10, "#ffd447"); fPx(78, 52, 4, 4, "#ff3b4d"); // imperial gold coffer + ruby
        fPx(12, 54, 10, 8, "#e6dec8"); // dragon skull / rib pile
      } else if (!snow) {
        mPx(4, 20, 10, 42, "#242838"); mPx(146, 20, 10, 42, "#242838"); // cavern rock arch walls
        fPx(16, 54, 12, 8, "#e3dac8"); fPx(18, 56, 2, 2, "#1c1512"); // gnawed skull & bones
        [124, 134, 142].forEach(pxX => fPx(pxX, 48, 2, 14, "#593e28")); // wooden stake spikes
        mPx(44, 38, 2, 2, "#9eff66"); mPx(50, 38, 2, 2, "#9eff66"); // glowing cave eyes
      }
      fPx(12, 50, 5, 12, snow ? "#78d9ff" : tomb ? "#ffd447" : "#4ca68a");
      fPx(140, 48, 5, 14, snow ? "#78d9ff" : tomb ? "#e8593c" : "#7b5be0");
      fPx(0, 62, 160, 34, snow ? "#a8cee6" : tomb ? "#33283b" : "#3a3d4d");
      fPx(0, 62, 160, 3, snow ? "#e8f7ff" : tomb ? "#8c6936" : "#5c6078");
    } else if (key === "town_alley" || key === "town_day") {
      const house = (hx, w, h, roof) => {
        const y = 62 - h;
        mPx(hx, y + 6, w, h - 6, key === "town_alley" ? "#6b6570" : "#d9ccb4");
        mPx(hx - 2, y + 2, w + 4, 5, roof);
        fPx(hx + w - 10, y + 10, 5, 5, key === "town_alley" ? "#ffb84d" : "#7fa4bf");
      };
      house(4, 32, 34, "#7a362e"); house(38, 22, 26, "#4c5c6e");
      house(102, 24, 28, "#5c4a38"); house(128, 28, 36, "#7a362e");
      fPx(0, 62, 160, 34, key === "town_alley" ? "#4d4c5c" : "#8c7f6c");
    } else if (key === "snow_peak") {
      for (let x = 0; x < 160; x += 2) {
        const h = Math.round(28 + Math.sin(x * 0.05) * 14);
        mPx(x, h, 2, 62 - h, "#6785a3"); mPx(x, h, 2, 5, "#eef7ff");
      }
      fPx(0, 62, 160, 34, "#cfe3f2"); fPx(0, 62, 160, 3, "#ffffff");
    } else if (key === "forest_road") {
      [12, 28, 128, 144].forEach(tx => { mPx(tx, 16, 4, 46, "#422b1a"); mPx(tx - 6, 10, 16, 12, "#2a5233"); });
      fPx(0, 62, 160, 34, "#4b693c"); fPx(28, 62, 104, 34, "#8a7052"); fPx(44, 62, 72, 34, "#a18564");
    } else if (key === "beast_primeval") {
      for (let x = 0; x < 160; x += 2) mPx(x, 38 + Math.round(Math.cos(x * 0.06) * 8), 2, 26, "#421e22");
      [10, 26, 126, 142].forEach(bx => { mPx(bx, 10, 7, 52, "#4a241c"); mPx(bx - 6, 14, 18, 6, "#2c7a47"); });
      fPx(0, 62, 160, 34, "#36522e"); fPx(0, 62, 160, 3, "#c44d2b");
    } else if (key === "bamboo_woods") {
      [8, 20, 34, 120, 134, 148].forEach((bx, idx) => {
        mPx(bx, 6, 3, 56, idx % 2 ? "#254d34" : "#336946");
        mPx(bx - 4, 12 + (idx % 3) * 6, 7, 3, "#498f5e");
      });
      fPx(0, 62, 160, 34, "#546b43"); fPx(0, 62, 160, 3, "#3b522e");
    } else {
      // Mountain Peak fallback with tapered pine silhouettes (no blocky green rectangles)
      for (let x = 0; x < 160; x += 2) {
        const h1 = Math.round(32 + Math.sin(x * 0.045) * 14 + Math.cos(x * 0.11) * 5);
        mPx(x, h1, 2, 62 - h1, "#4e667f");
      }
      const drawPine = (bx, by, h) => {
        for (let i = 0; i < h; i++) {
          const w = Math.max(1, Math.floor(i * 0.55));
          fPx(bx - w, by + i, w * 2 + 1, 1, i % 3 === 0 ? "#243b30" : "#1a2b22");
        }
        fPx(bx, by + h, 1, 4, "#2b1d15");
      };
      [10, 22, 134, 148].forEach((tx, idx) => drawPine(tx, 46 + (idx % 2) * 3, 13));
      fPx(0, 62, 160, 34, "#867258"); fPx(0, 62, 160, 3, "#546b46");
    }

    // Boss chamber torches / ritual banners on left & right flanks
    if (isBoss && key !== "mindscape") {
      [18, 138].forEach(tx => {
        fPx(tx, 46, 3, 16, "#3b281c");
        fPx(tx - 1, 41, 5, 5, "#ff7828");
        fPx(tx, 42, 3, 3, "#ffe866");
      });
    }

    return { key, tod, weather, skyCv, midCv, fgCv };
  }

  function sceneFor(context) {
    const L = sceneLayers(context);
    const cv = document.createElement("canvas");
    cv.width = 320; cv.height = 192;
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(L.skyCv, 0, 0);
    ctx.drawImage(L.midCv, 0, 0);
    ctx.drawImage(L.fgCv, 0, 0);
    return cv;
  }

  /* ---------- Pixel Icons for Every Rider & Effect (12x12 scaled 2x -> 24x24) ---------- */
  const ICON_GRID = {
    sword: { pal: { O: "#1a141b", W: "#e8eff7", G: "#9eb3c7", H: "#c9963b" }, g: ["........OO..",".......OWO..","......OWGO..",".....OWGO...","....OWGO....","...OWGO.....","..OOGHO.....","..OHHO......",".OHOOO......","OHO.........","OO..........","............"] },
    buff: { pal: { O: "#291a08", G: "#ffd84a", R: "#ff8c3b", W: "#fff8c4" }, g: [".....OO.....","....OWWO....","...OWGGWO...","..OWGGGGWO..","..OOOGGOOO..","....OGGO....","....ORRO....","....ORRO....","....OGGO....","....OOOO....","............","............"] },
    shield: { pal: { O: "#0f2036", B: "#3fa4ff", C: "#87e0ff", W: "#ffffff" }, g: ["...OOOOOO...","..OBCCCCBO..",".OBCCWWCCBO.",".OBCWWWWCBO.","OBCCWWWWCCBO","OBCCCCCCCCBO","OBCBBBBBBCBO",".OBBBBBBBBO.",".OOBBBBBBOO.","..OOBBBBOO..","...OOOOOO...","............"] },
    guard: { pal: { O: "#1b1c24", M: "#8a99ad", W: "#dce5f2", G: "#cfa348" }, g: ["..OOOOOOOO..",".OGGGGGGGGO.",".OGMMMMMMGO.",".OGMWWWMMGO.",".OGMWWMMMGO.",".OGMMMMMMGO.","..OGMMMMGO..","..OGMMMMGO..","...OGMMGO...","....OGGO....",".....OO.....","............"] },
    dodge: { pal: { O: "#0e2226", C: "#7defff", B: "#3bb2d6", W: "#ffffff" }, g: ["......OOO...","....OOWWCO..","...OWWCCBOO.","..OWCCBOOOOO","....OOCWWBCO","..OOOOCCBBBO",".OWWCCCCBOO.","..OOBBBOO...","....OOOO....","............","............","............"] },
    bleed: { pal: { O: "#24080c", R: "#d92b3a", L: "#ff7a85" }, g: [".....OO.....","....ORRO....","...ORLRO....","...ORLRRO...","..ORLRRRRO..","..ORRRRRRO..","..ORRRRRRO..","..ORRRRRRO..","...ORRRRO...","....OOOO....","............","............"] },
    burn: { pal: { O: "#29100e", R: "#e54834", Y: "#ffba38", W: "#fff3b8" }, g: [".....OO.....","....ORRO....","....ORYO....","...ORYYRO...","..ORRYYWRO..","..ORYWWWRO..",".ORRYYYYYRO.",".ORRYWWWYRO.","..ORRRRRRO..","...OOOOOO...","............","............"] },
    poison: { pal: { O: "#102412", G: "#47c459", L: "#a6f783" }, g: [".....OO.....","....OGGO....","...OGLGO....","...OGLGGO...","..OGLGGGGO..","..OGGGGGGO..","..OGGGGGGO..","...OGGGGO...","....OOOO....","..OO....OO..",".OGGO..OGGO.","..OO....OO.."] },
    lifesteal: { pal: { O: "#260912", R: "#e02b58", P: "#ff8fb1", W: "#ffdce8" }, g: ["..OO....OO..",".ORRO..ORRO.","ORWWROORRRRO","ORRRRRRRRRRO","ORRRRRRRRRRO",".ORRRRRRRRO.","..ORRRRRRO..","...ORRRRO...","....ORRO....",".....OO.....","....OWWO....",".....OO....."] },
    pierce: { pal: { O: "#1a1724", W: "#f0f7ff", C: "#78d9ff" }, g: ["......OO....",".....OWCO...","....OWCOO...","...OWCO.....","..OWCO..OO..",".OWCO..OCCO.","OWCO..OCCCCO","OOO....OCCO.","........OO..","............","............","............"] },
    keen: { pal: { O: "#1d1a0d", Y: "#ffea59", W: "#ffffff", G: "#d99d26" }, g: [".....OO.....","....OWYO....","....OWYO....","..OOOWYOOO..",".OGYYWWYYGO.","OOWWWWWWWWOO",".OGYYWWYYGO.","..OOOWYOOO..","....OWYO....","....OWYO....",".....OO.....","............"] },
    sunder: { pal: { O: "#211610", M: "#a19488", C: "#ffb866", D: "#5e534a" }, g: ["..OOOO.OOOO.",".OMMMO.ODDO.",".OMMO.OCODO.",".OMO.OCO.DO.",".OO.OCO..OO.","...OCO......",".OO.OCO.OO..",".OMO.OCODO..",".OMMO.ODDO..","..OOO.OOOO..","............","............"] },
    stun: { pal: { O: "#261d09", Y: "#ffd43b", W: "#fff7c2" }, g: ["......OOOO..",".....OYYWO..","....OYYWO...","...OYYWOO...","..OYYYYYYO..","..OOOYYWO...","....OYYWO...","...OYYWO....","..OYYWO.....","..OWOO......","...O........","............"] },
    drain: { pal: { O: "#1a0e29", P: "#a55eea", C: "#6be3ff" }, g: ["...OOOOOO...","..OPPPPPPO..",".OPOCCCCOPO.",".OPOCCCCOPO.","..OOCCCCOO..","....OCCO....","..OOCCCCOO..",".OPOCCCCOPO.","..OPPPPPPO..","...OOOOOO...","............","............"] },
    execute: { pal: { O: "#240a0a", R: "#c92a2a", W: "#e9ecef", G: "#ffd43b" }, g: ["..OO....OO..",".ORRO..ORRO.","..ORROORRO..","...OORROO...","....OWWO....","...OWGGWO...","..OWGGGGWO..","...OWGGWO...","..ORROORRO..",".ORRO..ORRO.","..OO....OO..","............"] },
    flurry: { pal: { O: "#142029", C: "#7de8ff", W: "#ffffff" }, g: [".......OO...",".....OOWCO..","...OOWWCO...",".OOWWCOO.OO.","..OO..OOWCO.","....OOWWCO..","..OOWWCOO...","....OO..OO..",".....OOWCO..","....OWWCO...",".....OOO....","............"] },
    recoil: { pal: { O: "#260909", R: "#ff4d4d", Y: "#ffc947" }, g: ["....OOOO....","...ORYYRO...","..ORYWWYRO..",".ORYYYYYYRO.",".ORRYYYYRRO.","..ORRRRRRO..","...OORROO...",".OO..OO..OO.","ORRO....ORRO",".OO......OO.","............","............"] },
    opener: { pal: { O: "#1a1426", Y: "#ffe066", B: "#66d9e8" }, g: ["........OO..","......OOBO..","....OOBBBO..","..OOBYYBBO..",".OOBYYYYBO..","..OOBYYBBO..","....OOBBBO..","......OOBO..","........OO..","............","............","............"] },
    desperate: { pal: { O: "#26080c", R: "#e03131", W: "#fff5f5" }, g: ["...OOOOOO...","..ORRRRRRO..",".ORWWOOWWRO.",".ORWO..OWRO.",".ORRRRRRRRO.","..OROOOOORO.","..ORWWWWRO..","...ORRRRO...","....OOOO....","............","............","............"] },
    mark: { pal: { O: "#29100e", R: "#ff5c4d", Y: "#ffd454" }, g: [".....OO.....","...OORROO...","..ORROORRO..",".ORROYYORRO.",".ORYYYYYYRO.","OORRYWWYRROO",".ORYYYYYYRO.",".ORROYYORRO.","..ORROORRO..","...OORROO...",".....OO.....","............"] },
    silence: { pal: { O: "#261212", G: "#d9b45a", R: "#e84848" }, g: ["..OOOOOOOO..",".OGGGGGGGGO.",".OGOOOOOOGO.",".OGORRRRROO.",".OGORRWWGRO.",".OGORRRRROO.",".OGOOOOOOGO.",".OGGGGGGGGO.","..OOOOOOOO..","............","............","............"] },
    hex: { pal: { O: "#1d0f26", P: "#b967e8", p: "#703399", W: "#efd9ff" }, g: ["...OOOOOO...","..OPWWWWPO..",".OPWWPPWWPO.",".OPOOppOOPO.",".OPOOppOOPO.","..OPPPPPPO..","...OPOOOPO..","...OPPPPP...","....OOOO....","............","............","............"] },
    reflect: { pal: { O: "#102430", C: "#78f0ff", W: "#ffffff" }, g: ["...OOOOOO...","..OCCCCCCOO.",".OCWWCCCCCO.",".OCWCCCCCCCO",".OCCCCCCCCCO",".OCCCWWCCCCO",".OCCCCWCCCCO","..OCCCCCCCO.","...OOOOOOO..","............","............","............"] },
    riposte: { pal: { O: "#1a1824", W: "#eef5ff", R: "#ff6b6b", G: "#e5b84b" }, g: [".OO......OO.","OWWO....ORRO",".OWWO..ORRO.","..OWWOORRO..","...OWWWRO...","....OWRO....","...OGGOGGO..","..OGGO.OGGO.",".OOGO...OGOO","............","............","............"] },
    cleanse: { pal: { O: "#0d2926", C: "#66f2d8", W: "#ffffff" }, g: [".....OO.....","....OWWO....","...OWCCWO...","..OWWWWWWO..",".OWCCWWCCWO.","..OWWWWWWO..","...OWCCWO...","....OWWO....",".....OO.....","............","............","............"] },
    absorb: { pal: { O: "#0f2036", B: "#4c9aff", C: "#8ce8ff" }, g: ["...OOOOOO...",".OOBCCCCBOO.","OBCCOOOOCBO.","OBCO.OO.OBCO","OBCO.OO.OBCO",".OBOOOOOCBO.","..OOBCCBOO..","....OOOO....","............","............","............","............"] },
    stoneskin: { pal: { O: "#1a1f24", S: "#828c99", L: "#bcc7d4" }, g: ["...OOOOOO...","..OLLLLLLO..",".OLLSSSSLLO.",".OLSSSSSSLO.",".OSSSSSSSSO.",".OSSOSSSOSSO",".OSSSSSSSSO.","..OSSSSSSO..","...OOOOOO...","............","............","............"] },
    regen: { pal: { O: "#13291a", G: "#3ddc97", W: "#c2ffe4" }, g: ["..OOO..OOO..",".OGGGOOGGGO.","OGWGGGGGGGGO","OGWGGGGGGGGO","OGGGGGGGGGGO",".OGGGGGGGGO.","..OGGGGGGO..","...OGGGGO...","....OGGO....",".....OO.....","............","............"] },
    lifebloom: { pal: { O: "#13291a", G: "#52e39a", Y: "#ffea78", C: "#78e0ff" }, g: ["...OOOOOO...","..OCCCCCCOO.",".OCGGYYGGCO.",".OCGYYYYGCO.",".OCGYYYYGCO.",".OCGGGGGGCO.","..OCCCCCCCO.","...OGGGGO...","....OGGO....",".....OO.....","............","............"] },
    rally: { pal: { O: "#142636", C: "#6de1ff", Y: "#ffdf6b" }, g: ["....OOOO....","...OYYYYO...","..OYYCCYYO..",".OYCCCCCCYO.",".OYCCCCCCYO.","..OYYCCYYO..","...OYYYYO...","....OOOO....","....OYYO....",".....OO.....","............","............"] },
    haste: { pal: { O: "#12262b", C: "#80e8ff", W: "#ffffff" }, g: [".......OOO..",".....OOWWWO.","....OWWWCCO.","...OWWCCCO..","..OWWCCOO...",".OWWCCOOOO..","OWWWCCCCCCO.",".OOOOOWCCO..",".....OCCO...","......OO....","............","............"] },
    charge: { pal: { O: "#291a0a", Y: "#ffd43b", R: "#ff7828", W: "#ffffff" }, g: [".....OO.....","....OWWO....","...OWYYWO...","..OWYYYYWO..",".OORRRRRROO.","....OYYO....","....OYYO....","....OYYO....","....OOOO....","............","............","............"] },
    fortune: { pal: { O: "#241908", G: "#ffd447", W: "#fff8cc" }, g: ["....OOOO....","..OOGGGGOO..",".OGGWWWWGGO.",".OGWWGGWWGO.",".OGWGGGGWGO.",".OGWWGGWWGO.",".OGGWWWWGGO.","..OOGGGGOO..","....OOOO....","............","............","............"] },
    free: { pal: { O: "#102430", C: "#7df2ff", W: "#ffffff" }, g: ["..OOO..OOO..",".OCCCOOCCCO.","OCWWCOCOOWCO","OCWCCOOCCWCO",".OCCCOOCCCO.","..OOOOOOOO..","............","............","............","............","............","............"] },
    summon: { pal: { O: "#102536", C: "#6be3ff", W: "#e8fcff" }, g: ["....OOOO....","..OOCCCCOO..",".OCCWWWWCCO.",".OCWWCCWWCO.",".OCCCCCCCCO.","..OCCCCCCO..","..OCCOOCCO..","...OCCOO....","....OCCO....",".....OO.....","............","............"] },
    summon_hero: { pal: { O: "#291d08", G: "#ffd447", W: "#fff8cf" }, g: [".OO..OO..OO.",".OGGGGGGGGO.",".OGWWWWWWGO.","..OGGGGGGO..","...OGWWGO...","..OGGGGGGO..","..OGGGGGGO..","...OGGGGO...","....OOOO....","............","............","............"] },
    prohibit: { pal: { O: "#29140a", G: "#e5b84b", R: "#d94545" }, g: ["....OOOO....","...OGGGGO...","..OGOOOOOG..","..OGO..OGO..",".OORRRRRROO.",".ORRRRRRRRO.",".ORRRYYRRRO.",".ORRRYYRRRO.",".ORRRRRRRRO.",".OOOOOOOOOO.","............","............"] },
    illusion: { pal: { O: "#1f0f2e", P: "#c778ff", C: "#80e8ff", W: "#ffffff" }, g: ["..OOOOOOOO..",".OPPPWWPPPO.","OPPCCCCCCPPO","OPCWCCCCWCPO","OPPCCCCCCPPO",".OPPPWWPPPO.","..OOOOOOOO..","............","............","............","............","............"] },
    armory: { pal: { O: "#1f180e", G: "#f2c14e", W: "#e8f0f8" }, g: [".OO..OO..OO.","OWO..OWO.OWO","OWO..OWO.OWO","OWO..OWO.OWO","OGO..OGO.OGO","OO...OO..OO.",".OGGGGGGGGO.",".OGGGGGGGGO.","..OOOOOOOO..","............","............","............"] },
    revive: { pal: { O: "#261408", Y: "#ffdf5c", R: "#ff6b35", W: "#ffffff" }, g: [".....OO.....","....OWWO....","...OWYYWO...","..OWYYYYWO..",".ORYYYYYYRO.","..ORRYYRRO..","...ORRRRO...","....ORRO....",".....OO.....","............","............","............"] }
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

  G.sprites = { spriteFor, sceneFor, sceneLayers, iconFor, ENEMY_RECIPES, PARTS };
})();
