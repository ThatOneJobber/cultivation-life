# Gameplay Rules — Cultivation Life

**Baseline Source of Truth:** Original v0.22.0 web implementation (`js/*.js` + `data/*.json`), preserved untouched during migration.

---

## 1. Phase 0 Rules Implemented in Godot

- **Time Advancement (`TimeManager`):**
  - Time advances in discrete 1-year steps (`advance_years(1)`).
  - Advancement is blocked if the character is dead (`alive == false`) or an unresolved pending interaction exists (`pending != null`).
  - Advancing a year increments `player.age` and resets yearly action budgets/flags (`meditated = false`, `duty = false`, `social = 0`, `acts = 0`, `affairs = 0`).
- **Character Initialization (`GameManager.start_new_life` — Phase 0 Stub):**
  - Increments `meta.lives`, rolls name/gender/root from `ContentRegistry.flavor` and `ContentRegistry.roots`, initializes `GameState.create_blank_player`, logs birth, and persists immediately via `SaveManager`.
  - *(Full point-buy character creation, birth backgrounds, talents, and family generation arrive in Phase 1.)*

---

## 2. Preserved Reference Rules (Pending Phases 1–3 Port)

- **Realms & Qi (`data/realms.json`, `data/roots.json`, `js/engine.js`):** 11 realms, 6 roots (`Heavenly` 1.8x qi mult, +0.15 breakthrough), passive qi starts at age >= 6 with at least 1 manual.
- **Manuals (`data/paths.json`, `data/skills.json`, `js/paths.js`):** Max 3 non-common manuals per life, 9 ranks, tribulations at ranks 3/5/7/9 for great manuals, ethos shifts, hidden evolutions, and rank-5+ hybrid merging.
- **Breakthroughs & Toxin (`data/balance.json`, `js/engine.js`):** Auto-consumes best breakthrough pill; failure damages health/qi/lifespan and risks heart demons from realm 4+; pill toxin decays `-8/yr` and harms/kills at `70+` / `100+`.
- **Legacy & Karma (`data/karma.json`, `js/family.js`, `js/karma.js`):** Death or retirement (`age >= 30` with children) awards karma for permanent upgrades across 1 trunk + 3 exclusive vow branches, or continues as an heir child.
