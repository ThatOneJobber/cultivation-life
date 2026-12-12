extends Node
## Loads, normalizes, indexes, and validates all data-driven JSON content in res://data/.
## Excludes orphaned legacy files (data/techniques.json and data/events/techniques.json).

const JsonHelper = preload("res://scripts/core/json_helper.gd")

const DATA_DIR: String = "res://data"
const EVENTS_DIR: String = "res://data/events"

const EXCLUDED_ROOT_FILES: Array[String] = ["techniques.json"]
const EXCLUDED_EVENT_FILES: Array[String] = ["techniques.json"]

const REQUIRED_ROOT_FILES: Array[String] = [
	"realms.json",
	"roots.json",
	"balance.json",
	"flavor.json",
	"items.json",
	"paths.json",
	"skills.json",
	"skillfx.json",
	"sects.json",
	"missions.json",
	"enemies.json",
	"dungeons.json",
	"people.json",
	"activities.json",
	"talents.json",
	"status.json",
	"strategies.json",
	"quests.json",
	"karma.json",
	"achievements.json",
	"chronicle.json",
]

var is_loaded: bool = false
var validation_errors: Array[String] = []

var realms: Array = []
var roots: Array = []
var balance: Dictionary = {}
var flavor: Dictionary = {}
var items: Array = []
var paths_config: Dictionary = {}
var paths_ethos: Dictionary = {}
var paths: Array = []
var skills_by_path: Dictionary = {}
var skill_fx: Dictionary = {}
var sects: Array = []
var missions: Array = []
var enemies: Array = []
var dungeons_config: Dictionary = {}
var dungeons: Array = []
var people_data: Dictionary = {}
var activities_data: Dictionary = {}
var talents_data: Dictionary = {}
var status_data: Dictionary = {}
var strategies_data: Dictionary = {}
var quests_data: Dictionary = {}
var karma_data: Dictionary = {}
var achievements: Array = []
var chronicle_data: Dictionary = {}
var events: Array = []
var active_event_files: Array[String] = []

var _items_by_id: Dictionary = {}
var _paths_by_id: Dictionary = {}
var _skills_by_id: Dictionary = {}
var _sects_by_name: Dictionary = {}
var _events_by_id: Dictionary = {}
var _enemies_by_id: Dictionary = {}
var _statuses_by_id: Dictionary = {}
var _talents_by_id: Dictionary = {}
var _quests_by_id: Dictionary = {}
var _karma_by_id: Dictionary = {}
var _achievements_by_id: Dictionary = {}


func load_all(base_dir: String = DATA_DIR) -> bool:
	_clear()
	var events_dir := base_dir.path_join("events")

	var raw_roots: Dictionary = {}
	for filename in REQUIRED_ROOT_FILES:
		if filename in EXCLUDED_ROOT_FILES:
			continue
		var full_path := base_dir.path_join(filename)
		var parsed: Variant = _read_json_file(full_path)
		if parsed == null:
			continue
		raw_roots[filename] = parsed

	if validation_errors.is_empty():
		_assign_root_data(raw_roots)
		_load_events(events_dir)
		_build_indexes()
		validate_all()

	is_loaded = validation_errors.is_empty()
	if is_loaded:
		EventBus.content_loaded.emit(get_summary())
	else:
		EventBus.content_validation_failed.emit(validation_errors.duplicate())
	return is_loaded


func get_summary() -> Dictionary:
	return {
		"root_files": REQUIRED_ROOT_FILES.size(),
		"event_files": active_event_files.size(),
		"events": events.size(),
		"realms": realms.size(),
		"roots": roots.size(),
		"items": items.size(),
		"paths": paths.size(),
		"skills": _skills_by_id.size(),
		"sects": sects.size(),
		"missions": missions.size(),
		"enemies": enemies.size(),
		"dungeons": dungeons.size(),
		"talents": _talents_by_id.size(),
		"statuses": _statuses_by_id.size(),
		"quests": _quests_by_id.size(),
		"karma_nodes": _karma_by_id.size(),
		"achievements": achievements.size(),
		"errors": validation_errors.size(),
	}


func get_item(id: String) -> Dictionary:
	return _items_by_id.get(id, {})


func get_path_def(id: String) -> Dictionary:
	return _paths_by_id.get(id, {})


func get_skill(id: String) -> Dictionary:
	return _skills_by_id.get(id, {})


func get_sect(sect_name: String) -> Dictionary:
	return _sects_by_name.get(sect_name, {})


func get_event(id: String) -> Dictionary:
	return _events_by_id.get(id, {})


func get_enemy(id: String) -> Dictionary:
	return _enemies_by_id.get(id, {})


func get_status(id: String) -> Dictionary:
	return _statuses_by_id.get(id, {})


func get_talent(id: String) -> Dictionary:
	return _talents_by_id.get(id, {})


func get_quest(id: String) -> Dictionary:
	return _quests_by_id.get(id, {})


func get_karma_node(id: String) -> Dictionary:
	return _karma_by_id.get(id, {})


func get_achievement(id: String) -> Dictionary:
	return _achievements_by_id.get(id, {})


func has_item(id: String) -> bool:
	return _items_by_id.has(id)


func has_path(id: String) -> bool:
	return _paths_by_id.has(id)


func has_sect(sect_name: String) -> bool:
	return _sects_by_name.has(sect_name)


func has_quest(id: String) -> bool:
	return _quests_by_id.has(id)


func has_karma_node(id: String) -> bool:
	return _karma_by_id.has(id)


func has_achievement(id: String) -> bool:
	return _achievements_by_id.has(id)


func validate_all() -> Array[String]:
	if realms.is_empty():
		validation_errors.append("realms.json must not be empty")
	if roots.is_empty():
		validation_errors.append("roots.json must not be empty")
	if items.is_empty():
		validation_errors.append("items.json must not be empty")
	if paths.is_empty():
		validation_errors.append("paths.json paths array must not be empty")
	if sects.is_empty():
		validation_errors.append("sects.json must not be empty")
	if events.is_empty():
		validation_errors.append("events must not be empty")

	for i in range(realms.size()):
		var r: Variant = realms[i]
		if typeof(r) != TYPE_DICTIONARY or not r.has("name"):
			validation_errors.append("realms[%d] missing name" % i)

	for path_id in skills_by_path.keys():
		if not _paths_by_id.has(path_id):
			validation_errors.append("skills.json references unknown manual '%s'" % str(path_id))

	for ev in events:
		if typeof(ev) != TYPE_DICTIONARY:
			validation_errors.append("event entry is not an object")
			continue
		var eid := str(ev.get("id", ""))
		if eid.is_empty():
			validation_errors.append("event missing id")
		var choices: Variant = ev.get("choices", [])
		if typeof(choices) != TYPE_ARRAY or choices.is_empty():
			validation_errors.append("event '%s' missing choices" % eid)

	return validation_errors.duplicate()


func _clear() -> void:
	is_loaded = false
	validation_errors.clear()
	realms.clear()
	roots.clear()
	balance.clear()
	flavor.clear()
	items.clear()
	paths_config.clear()
	paths_ethos.clear()
	paths.clear()
	skills_by_path.clear()
	skill_fx.clear()
	sects.clear()
	missions.clear()
	enemies.clear()
	dungeons_config.clear()
	dungeons.clear()
	people_data.clear()
	activities_data.clear()
	talents_data.clear()
	status_data.clear()
	strategies_data.clear()
	quests_data.clear()
	karma_data.clear()
	achievements.clear()
	chronicle_data.clear()
	events.clear()
	active_event_files.clear()
	_items_by_id.clear()
	_paths_by_id.clear()
	_skills_by_id.clear()
	_sects_by_name.clear()
	_events_by_id.clear()
	_enemies_by_id.clear()
	_statuses_by_id.clear()
	_talents_by_id.clear()
	_quests_by_id.clear()
	_karma_by_id.clear()
	_achievements_by_id.clear()


func _read_json_file(file_path: String) -> Variant:
	if not FileAccess.file_exists(file_path):
		validation_errors.append("Missing data file: %s" % file_path)
		return null
	var text := FileAccess.get_file_as_string(file_path)
	var json := JSON.new()
	var err := json.parse(text)
	if err != OK:
		validation_errors.append("JSON parse error in %s (line %d): %s" % [file_path, json.get_error_line(), json.get_error_message()])
		return null
	return JsonHelper.normalize_numbers(json.data)
	# (delegated to shared JsonHelper)


func _assign_root_data(raw: Dictionary) -> void:
	realms = _as_array(raw.get("realms.json"), "realms.json")
	roots = _as_array(raw.get("roots.json"), "roots.json")
	balance = _as_dict(raw.get("balance.json"), "balance.json")
	flavor = _as_dict(raw.get("flavor.json"), "flavor.json")
	items = _as_array(raw.get("items.json"), "items.json")

	var paths_root := _as_dict(raw.get("paths.json"), "paths.json")
	paths_config = _as_dict(paths_root.get("config"), "paths.json.config")
	paths_ethos = _as_dict(paths_root.get("ethos"), "paths.json.ethos")
	paths = _as_array(paths_root.get("paths"), "paths.json.paths")

	skills_by_path = _as_dict(raw.get("skills.json"), "skills.json")
	var skillfx_root := _as_dict(raw.get("skillfx.json"), "skillfx.json")
	skill_fx = _as_dict(skillfx_root.get("effects"), "skillfx.json.effects")

	sects = _as_array(raw.get("sects.json"), "sects.json")
	missions = _as_array(raw.get("missions.json"), "missions.json")
	enemies = _as_array(raw.get("enemies.json"), "enemies.json")

	var dungeons_root := _as_dict(raw.get("dungeons.json"), "dungeons.json")
	dungeons_config = _as_dict(dungeons_root.get("config"), "dungeons.json.config")
	dungeons = _as_array(dungeons_root.get("dungeons"), "dungeons.json.dungeons")

	people_data = _as_dict(raw.get("people.json"), "people.json")
	activities_data = _as_dict(raw.get("activities.json"), "activities.json")
	talents_data = _as_dict(raw.get("talents.json"), "talents.json")
	status_data = _as_dict(raw.get("status.json"), "status.json")
	strategies_data = _as_dict(raw.get("strategies.json"), "strategies.json")
	quests_data = _as_dict(raw.get("quests.json"), "quests.json")
	karma_data = _as_dict(raw.get("karma.json"), "karma.json")
	achievements = _as_array(raw.get("achievements.json"), "achievements.json")
	chronicle_data = _as_dict(raw.get("chronicle.json"), "chronicle.json")


func _load_events(events_dir: String) -> void:
	var dir := DirAccess.open(events_dir)
	if dir == null:
		validation_errors.append("Cannot open events directory: %s" % events_dir)
		return
	var files: Array[String] = []
	dir.list_dir_begin()
	var entry := dir.get_next()
	while entry != "":
		if not dir.current_is_dir() and entry.ends_with(".json") and not (entry in EXCLUDED_EVENT_FILES):
			files.append(entry)
		entry = dir.get_next()
	dir.list_dir_end()
	files.sort()

	for filename in files:
		active_event_files.append(filename)
		var parsed: Variant = _read_json_file(events_dir.path_join(filename))
		if parsed == null:
			continue
		if typeof(parsed) != TYPE_ARRAY:
			validation_errors.append("events/%s must contain an array" % filename)
			continue
		for ev in parsed:
			if typeof(ev) == TYPE_DICTIONARY:
				var eid := str(ev.get("id", ""))
				if _events_by_id.has(eid):
					validation_errors.append("Duplicate event id '%s' in events/%s" % [eid, filename])
				else:
					_events_by_id[eid] = ev
					events.append(ev)
			else:
				validation_errors.append("Non-object entry in events/%s" % filename)


func _build_indexes() -> void:
	for it in items:
		if typeof(it) == TYPE_DICTIONARY and it.has("id"):
			var id := str(it["id"])
			if _items_by_id.has(id):
				validation_errors.append("Duplicate item id '%s'" % id)
			_items_by_id[id] = it

	for pdef in paths:
		if typeof(pdef) == TYPE_DICTIONARY and pdef.has("id"):
			var id := str(pdef["id"])
			if _paths_by_id.has(id):
				validation_errors.append("Duplicate path id '%s'" % id)
			_paths_by_id[id] = pdef
			if skills_by_path.has(id) and typeof(skills_by_path[id]) == TYPE_ARRAY:
				for sk in skills_by_path[id]:
					if typeof(sk) == TYPE_DICTIONARY and sk.has("id"):
						var sid := str(sk["id"])
						if _skills_by_id.has(sid):
							validation_errors.append("Duplicate skill id '%s'" % sid)
						var skill_copy: Dictionary = sk.duplicate(true)
						skill_copy["path"] = id
						_skills_by_id[sid] = skill_copy

	for sdef in sects:
		if typeof(sdef) == TYPE_DICTIONARY and sdef.has("name"):
			var sname := str(sdef["name"])
			if _sects_by_name.has(sname):
				validation_errors.append("Duplicate sect name '%s'" % sname)
			_sects_by_name[sname] = sdef

	for edef in enemies:
		if typeof(edef) == TYPE_DICTIONARY and edef.has("id"):
			var eid := str(edef["id"])
			if _enemies_by_id.has(eid):
				validation_errors.append("Duplicate enemy id '%s'" % eid)
			_enemies_by_id[eid] = edef

	for st in _as_array(status_data.get("statuses", []), "status.json.statuses"):
		if typeof(st) == TYPE_DICTIONARY and st.has("id"):
			var stid := str(st["id"])
			if _statuses_by_id.has(stid):
				validation_errors.append("Duplicate status id '%s'" % stid)
			_statuses_by_id[stid] = st

	for tal in _as_array(talents_data.get("talents", []), "talents.json.talents"):
		if typeof(tal) == TYPE_DICTIONARY and tal.has("id"):
			var tid := str(tal["id"])
			if _talents_by_id.has(tid):
				validation_errors.append("Duplicate talent id '%s'" % tid)
			_talents_by_id[tid] = tal

	for q in _as_array(quests_data.get("quests", []), "quests.json.quests"):
		if typeof(q) == TYPE_DICTIONARY and q.has("id"):
			var qid := str(q["id"])
			if _quests_by_id.has(qid):
				validation_errors.append("Duplicate quest id '%s'" % qid)
			_quests_by_id[qid] = q

	for kn in _as_array(karma_data.get("nodes", []), "karma.json.nodes"):
		if typeof(kn) == TYPE_DICTIONARY and kn.has("id"):
			var kid := str(kn["id"])
			if _karma_by_id.has(kid):
				validation_errors.append("Duplicate karma node id '%s'" % kid)
			_karma_by_id[kid] = kn

	for ach in achievements:
		if typeof(ach) == TYPE_DICTIONARY and ach.has("id"):
			var aid := str(ach["id"])
			if _achievements_by_id.has(aid):
				validation_errors.append("Duplicate achievement id '%s'" % aid)
			_achievements_by_id[aid] = ach


func _as_array(val: Variant, label: String) -> Array:
	if typeof(val) == TYPE_ARRAY:
		return val
	validation_errors.append("%s must be an Array" % label)
	return []


func _as_dict(val: Variant, label: String) -> Dictionary:
	if typeof(val) == TYPE_DICTIONARY:
		return val
	validation_errors.append("%s must be a Dictionary" % label)
	return {}
