extends Node
## Holds the active game session state: persistent meta-progression (`meta`),
## current character lifetime state (`player`), and world state (`world`).
## Pure state container — no UI dependencies and no direct disk I/O.

var meta: Dictionary = {}
var player: Dictionary = {}
var world: Dictionary = {}
var meta_hydrated: bool = false


func _ready() -> void:
	reset_all()


func reset_all() -> void:
	meta = create_default_meta()
	player = {}
	world = {}
	meta_hydrated = false
	EventBus.life_reset.emit()


func create_default_meta() -> Dictionary:
	return {
		"karma": 0,
		"lives": 0,
		"spent": 0,
		"upgrades": {},
		"achievements": {},
	}


func create_blank_player(character_name: String = "Li Wei", gender: String = "male", root_index: int = 0) -> Dictionary:
	return {
		"name": character_name,
		"gender": gender,
		"age": 0,
		"lifespan": 70,
		"realm": 0,
		"highest": 0,
		"qi": 0,
		"root": root_index,
		"stats": {
			"health": 85,
			"intelligence": 50,
			"luck": 50,
			"karma": 50,
		},
		"gold": 10,
		"inv": {},
		"equip": {
			"weapon": null,
			"armor": null,
			"helm": null,
			"boots": null,
			"talisman": null,
			"ring": null,
		},
		"refine": {},
		"sect": null,
		"sectRank": 0,
		"merit": 0,
		"board": null,
		"contract": null,
		"negotiate": null,
		"estate": {"land": 0, "disciples": 0},
		"partner": null,
		"children": [],
		"generation": 1,
		"people": [],
		"nextNpc": 1,
		"social": 0,
		"acts": 0,
		"affairs": 0,
		"talents": [],
		"paths": [],
		"rankV": 22,
		"pathsEver": 0,
		"ethos": [],
		"customPaths": {},
		"status": [],
		"strats": {},
		"stratEquip": [],
		"skillOff": [],
		"quests": [],
		"questsDone": [],
		"raid": null,
		"toxin": 0,
		"flags": {},
		"log": [],
		"meditated": false,
		"duty": false,
		"pending": null,
		"alive": true,
		"deathCause": null,
		"retired": false,
		"eventCount": 0,
	}


func set_session(new_player: Dictionary, new_meta: Dictionary, new_world: Dictionary = {}, from_disk: bool = false) -> void:
	player = new_player.duplicate(true)
	meta = new_meta.duplicate(true)
	meta_hydrated = from_disk or meta_hydrated
	if not new_world.is_empty():
		world = new_world.duplicate(true)
	elif player.has("world") and typeof(player["world"]) == TYPE_DICTIONARY:
		world = (player["world"] as Dictionary).duplicate(true)
	else:
		world = {}


func has_active_life() -> bool:
	return not player.is_empty() and player.has("age") and player.has("stats")


func is_alive() -> bool:
	return has_active_life() and bool(player.get("alive", false))


func get_age() -> int:
	return int(player.get("age", 0))


func get_realm_index() -> int:
	return int(player.get("realm", 0))


const MAX_LOG_ENTRIES: int = 500


func add_log(text: String, cls: String = "", fx: String = "") -> void:
	if not has_active_life():
		return
	var log_arr: Array = player.get("log", [])
	log_arr.append({
		"age": get_age(),
		"text": text,
		"cls": cls,
		"fx": fx,
	})
	if log_arr.size() > MAX_LOG_ENTRIES:
		log_arr = log_arr.slice(log_arr.size() - MAX_LOG_ENTRIES)
	player["log"] = log_arr
