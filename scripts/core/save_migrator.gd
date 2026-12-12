class_name SaveMigrator
extends RefCounted
## Migrates legacy Cultivation Life saves (web export v1 / older web schemas)
## and normalizes Godot v2 save payloads against ContentRegistry definitions.

const CURRENT_SAVE_VERSION: int = 2
const EQUIPMENT_SLOTS: Array[String] = ["weapon", "armor", "helm", "boots", "talisman", "ring"]
const OLD_RANK_MAP: Array[int] = [1, 3, 5, 7, 9]


static func is_future_save_version(data: Variant) -> bool:
	if typeof(data) != TYPE_DICTIONARY:
		return false
	var d: Dictionary = data
	if d.has("save_version") and _is_number(d["save_version"]):
		return int(d["save_version"]) > CURRENT_SAVE_VERSION
	return false


static func is_valid_raw_save(data: Variant) -> bool:
	if typeof(data) != TYPE_DICTIONARY:
		return false
	var d: Dictionary = data
	if is_future_save_version(d):
		return false
	var p_variant: Variant = d.get("player", d.get("p", null))
	var m_variant: Variant = d.get("meta", null)
	if typeof(p_variant) != TYPE_DICTIONARY or typeof(m_variant) != TYPE_DICTIONARY:
		return false
	var p: Dictionary = p_variant
	if not (p.has("stats") and typeof(p["stats"]) == TYPE_DICTIONARY):
		return false
	if not (p.has("age") and _is_number(p["age"])):
		return false
	if not (p.has("realm") and _is_number(p["realm"])):
		return false
	if not (p.has("root") and _is_number(p["root"])):
		return false
	if not (p.has("log") and typeof(p["log"]) == TYPE_ARRAY):
		return false

	var realm_idx := int(p["realm"])
	var root_idx := int(p["root"])
	if not ContentRegistry.realms.is_empty():
		if realm_idx < 0 or realm_idx >= ContentRegistry.realms.size():
			return false
	if not ContentRegistry.roots.is_empty():
		if root_idx < 0 or root_idx >= ContentRegistry.roots.size():
			return false
	return true


static func _is_number(v: Variant) -> bool:
	return typeof(v) == TYPE_INT or typeof(v) == TYPE_FLOAT


static func _as_int(v: Variant, fallback: int = 0) -> int:
	if _is_number(v):
		return int(v)
	return fallback


static func migrate_to_v2(raw: Dictionary) -> Dictionary:
	var save_version := int(raw.get("save_version", raw.get("version", 1)))
	var was_migrated := save_version < CURRENT_SAVE_VERSION or raw.has("p")

	var raw_p_var: Variant = raw.get("player", raw.get("p", {}))
	var raw_meta_var: Variant = raw.get("meta", {})
	var raw_p: Dictionary = (raw_p_var as Dictionary).duplicate(true) if typeof(raw_p_var) == TYPE_DICTIONARY else {}
	var raw_meta: Dictionary = (raw_meta_var as Dictionary).duplicate(true) if typeof(raw_meta_var) == TYPE_DICTIONARY else {}
	var raw_world_var: Variant = raw.get("world", raw_p.get("world", {}))
	var raw_world: Dictionary = (raw_world_var as Dictionary).duplicate(true) if typeof(raw_world_var) == TYPE_DICTIONARY else {}

	var norm_p := normalize_player(raw_p)
	var norm_meta := normalize_meta(raw_meta)

	return {
		"game": "cultivation-life",
		"save_version": CURRENT_SAVE_VERSION,
		"engine": "godot4",
		"app_version": str(raw.get("app_version", "0.22.0-phase0")),
		"saved_at_unix": int(raw.get("saved_at_unix", Time.get_unix_time_from_system())),
		"was_migrated": was_migrated,
		"meta": norm_meta,
		"player": norm_p,
		"world": raw_world,
	}


static func normalize_player(p: Dictionary) -> Dictionary:
	p["age"] = int(p.get("age", 0))
	p["lifespan"] = max(1, int(p.get("lifespan", 70)))
	p["realm"] = int(p.get("realm", 0))
	p["highest"] = max(int(p.get("highest", p["realm"])), p["realm"])
	p["qi"] = max(0, int(p.get("qi", 0)))
	p["root"] = int(p.get("root", 0))
	p["gold"] = max(0, int(p.get("gold", 0)))
	p["generation"] = max(1, int(p.get("generation", 1)))
	p["alive"] = bool(p.get("alive", true))
	p["retired"] = bool(p.get("retired", false))
	p["meditated"] = bool(p.get("meditated", false))
	p["duty"] = bool(p.get("duty", false))
	p["eventCount"] = max(0, int(p.get("eventCount", 0)))
	p["acts"] = max(0, int(p.get("acts", 0)))
	p["social"] = max(0, int(p.get("social", 0)))
	p["affairs"] = max(0, int(p.get("affairs", 0)))
	p["toxin"] = max(0, int(p.get("toxin", 0)))

	# Stats
	var raw_stats: Variant = p.get("stats", {})
	var stats: Dictionary = raw_stats if typeof(raw_stats) == TYPE_DICTIONARY else {}
	for k in ["health", "intelligence", "luck", "karma"]:
		stats[k] = clampi(_as_int(stats.get(k, 50), 50), 0, 100)
	p["stats"] = stats

	# Log sanitization (ensure every element is a Dictionary with int age & String text)
	var clean_log: Array = []
	for item in p.get("log", []):
		if typeof(item) == TYPE_DICTIONARY:
			var entry: Dictionary = item
			clean_log.append({
				"age": _as_int(entry.get("age", 0), 0),
				"text": str(entry.get("text", "")),
				"cls": str(entry.get("cls", "")),
				"fx": str(entry.get("fx", "")),
			})
	p["log"] = clean_log

	# Inventory & legacy v0.2 pill counter
	if not p.has("inv") or typeof(p["inv"]) != TYPE_DICTIONARY:
		p["inv"] = {}
		if p.has("pills") and _as_int(p["pills"], 0) > 0:
			p["inv"]["breakthrough_pill"] = _as_int(p["pills"], 0)
	p.erase("pills")

	var inv: Dictionary = p["inv"]
	for item_id in inv.keys().duplicate():
		var qty := _as_int(inv[item_id], 0)
		if qty <= 0 or (ContentRegistry.is_loaded and not ContentRegistry.has_item(str(item_id))):
			inv.erase(item_id)
		else:
			inv[item_id] = qty

	# Equipment slots
	if not p.has("equip") or typeof(p["equip"]) != TYPE_DICTIONARY:
		p["equip"] = {}
	var equip: Dictionary = p["equip"]
	for slot in EQUIPMENT_SLOTS:
		var eq_id: Variant = equip.get(slot, null)
		if eq_id == null or str(eq_id).is_empty() or not inv.has(str(eq_id)):
			equip[slot] = null
	if not p.has("refine") or typeof(p["refine"]) != TYPE_DICTIONARY:
		p["refine"] = {}

	# Legacy arts -> paths migration (mirrors js/state.js:migrateArts + js/paths.js:migrate)
	_migrate_paths(p)

	# Sects
	var sect_name: Variant = p.get("sect", null)
	if sect_name != null and ContentRegistry.is_loaded and not ContentRegistry.has_sect(str(sect_name)):
		sect_name = null
	p["sect"] = sect_name
	if sect_name == null:
		p["sectRank"] = 0
		p["merit"] = 0
		p["negotiate"] = null
	else:
		var sdef := ContentRegistry.get_sect(str(sect_name))
		var max_rank: int = maxi(0, (sdef.get("ranks", []) as Array).size() - 1)
		p["sectRank"] = clampi(int(p.get("sectRank", 0)), 0, max_rank) if not sdef.is_empty() else maxi(0, int(p.get("sectRank", 0)))
		p["merit"] = max(0, int(p.get("merit", 0)))
	p["board"] = null

	# Family, People, Talents, Status, Strategies, Quests
	if not p.has("children") or typeof(p["children"]) != TYPE_ARRAY:
		p["children"] = []
	for child in p["children"]:
		if typeof(child) == TYPE_DICTIONARY:
			child.erase("art")

	if p.has("partner") and typeof(p["partner"]) == TYPE_DICTIONARY:
		var pt: Dictionary = p["partner"]
		if not (pt.has("bond") and (typeof(pt["bond"]) == TYPE_INT or typeof(pt["bond"]) == TYPE_FLOAT)):
			p["partner"] = null
	else:
		p["partner"] = null

	if not p.has("people") or typeof(p["people"]) != TYPE_ARRAY:
		p["people"] = []
		p["nextNpc"] = 1
	else:
		p["nextNpc"] = max(1, int(p.get("nextNpc", 1)))
		for npc in p["people"]:
			if typeof(npc) == TYPE_DICTIONARY:
				if npc.has("arts") and not npc.has("methods"):
					var arts: Array = npc["arts"]
					var kept: Array = []
					for pid in arts:
						if not ContentRegistry.is_loaded or ContentRegistry.has_path(str(pid)):
							kept.append(pid)
					npc["methods"] = kept
				npc.erase("arts")
				if not npc.has("methods") or typeof(npc["methods"]) != TYPE_ARRAY:
					npc["methods"] = []

	for arr_key in ["talents", "ethos", "status", "stratEquip", "skillOff", "quests", "questsDone"]:
		if not p.has(arr_key) or typeof(p[arr_key]) != TYPE_ARRAY:
			p[arr_key] = []
	for dict_key in ["flags", "strats", "estate"]:
		if not p.has(dict_key) or typeof(p[dict_key]) != TYPE_DICTIONARY:
			p[dict_key] = {}
	if not p["estate"].has("land"):
		p["estate"]["land"] = 0
	if not p["estate"].has("disciples"):
		p["estate"]["disciples"] = 0

	# Dangling pending states without payload
	var pending: Variant = p.get("pending", null)
	if pending == "__battle__" and not p.has("battle"):
		p["pending"] = null
	elif pending == "__raid__" and p.get("raid", null) == null:
		p["pending"] = null
	elif pending == "__offers__" and (not p.has("offers") or typeof(p["offers"]) != TYPE_ARRAY or (p["offers"] as Array).is_empty()):
		p["pending"] = null

	return p


static func normalize_meta(m: Dictionary) -> Dictionary:
	var karma: int = maxi(0, _as_int(m.get("karma", 0), 0))
	var lives: int = maxi(0, _as_int(m.get("lives", 0), 0))

	var clean_upgrades: Dictionary = {}
	var raw_up: Variant = m.get("upgrades", {})
	if typeof(raw_up) == TYPE_DICTIONARY:
		for uid in (raw_up as Dictionary).keys():
			if raw_up[uid] and (not ContentRegistry.is_loaded or ContentRegistry.has_karma_node(str(uid))):
				clean_upgrades[str(uid)] = true

	var clean_ach: Dictionary = {}
	var raw_ach: Variant = m.get("achievements", {})
	if typeof(raw_ach) == TYPE_DICTIONARY:
		for aid in (raw_ach as Dictionary).keys():
			if not ContentRegistry.is_loaded or ContentRegistry.has_achievement(str(aid)):
				clean_ach[str(aid)] = _as_int(raw_ach[aid], 1)

	var spent := _as_int(m.get("spent", 0), 0)
	if clean_upgrades.is_empty() and spent <= 0:
		spent = 0
	else:
		spent = clampi(spent, 0, karma)

	return {
		"karma": karma,
		"lives": lives,
		"spent": spent,
		"upgrades": clean_upgrades,
		"achievements": clean_ach,
	}


static func _migrate_paths(p: Dictionary) -> void:
	if not p.has("customPaths") or typeof(p["customPaths"]) != TYPE_DICTIONARY:
		p["customPaths"] = {}
	if p.has("customArts") and typeof(p["customArts"]) == TYPE_DICTIONARY:
		var custom_arts: Dictionary = p["customArts"]
		for cid in custom_arts.keys():
			if typeof(custom_arts[cid]) == TYPE_DICTIONARY:
				var cdef: Dictionary = (custom_arts[cid] as Dictionary).duplicate(true)
				cdef["kind"] = "common"
				p["customPaths"][cid] = cdef
		p.erase("customArts")

	if not p.has("paths") or typeof(p["paths"]) != TYPE_ARRAY:
		p["paths"] = []

	var paths_arr: Array = p["paths"]
	if p.has("tech") and typeof(p["tech"]) == TYPE_DICTIONARY:
		var tech: Dictionary = p["tech"]
		for tid in tech.keys():
			var pid := str(tid)
			if ContentRegistry.is_loaded and not ContentRegistry.has_path(pid):
				continue
			var already_has := false
			for entry in paths_arr:
				if typeof(entry) == TYPE_DICTIONARY and (entry.get("id") == pid or entry.get("origin") == pid):
					already_has = true
					break
			if not already_has:
				paths_arr.append({
					"id": pid,
					"origin": pid,
					"years": int(tech[tid]),
					"tier": 1,
					"picks": [],
					"pending": [],
				})
		p.erase("tech")
		p.erase("techEquip")
		p.erase("everArt")

	var rank_v := _as_int(p.get("rankV", 0), 0)
	var valid_entries: Array = []
	for entry in paths_arr:
		if typeof(entry) != TYPE_DICTIONARY:
			continue
		var pid := str(entry.get("id", ""))
		if ContentRegistry.is_loaded and not ContentRegistry.has_path(pid) and not p["customPaths"].has(pid):
			continue
		var raw_picks: Variant = entry.get("picks", [])
		var remapped: Array = []
		if typeof(raw_picks) == TYPE_ARRAY:
			for sid in raw_picks:
				var mapped_sid := _remap_skill_id(str(sid)) if rank_v < 22 else str(sid)
				if not remapped.has(mapped_sid):
					if not ContentRegistry.is_loaded or not ContentRegistry.get_skill(mapped_sid).is_empty():
						remapped.append(mapped_sid)
		entry["picks"] = remapped
		if rank_v < 22:
			var old_tier := _as_int(entry.get("tier", 1), 1)
			entry["tier"] = OLD_RANK_MAP[clampi(old_tier - 1, 0, OLD_RANK_MAP.size() - 1)]
		else:
			entry["tier"] = clampi(_as_int(entry.get("tier", 1), 1), 1, 9)
		valid_entries.append(entry)
	p["paths"] = valid_entries
	p["rankV"] = 22

	if not p.has("pathsEver"):
		p["pathsEver"] = (p["paths"] as Array).size()
	else:
		p["pathsEver"] = int(p["pathsEver"])


static func _remap_skill_id(skill_id: String) -> String:
	var regex := RegEx.new()
	regex.compile("^(.+)_(\\d)([a-d])$")
	var m := regex.search(skill_id)
	if m == null:
		return skill_id
	var prefix := m.get_string(1)
	var old_tier := int(m.get_string(2))
	var letter := m.get_string(3)
	var new_rank := OLD_RANK_MAP[clampi(old_tier - 1, 0, OLD_RANK_MAP.size() - 1)]
	var new_letter := "b" if letter == "d" else letter
	return "%s_r%d%s" % [prefix, new_rank, new_letter]
