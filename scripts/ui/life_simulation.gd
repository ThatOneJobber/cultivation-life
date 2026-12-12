extends Control
## Phase 0 Life Simulation navigation shell.
## Reads GameState + ContentRegistry and dispatches commands to GameManager / SaveManager.
## Phase 1 will expand this scene with full character creation, stats bars, events, and tabs.

const XianxiaTheme = preload("res://scripts/ui/xianxia_theme.gd")

@onready var header_name_label: Label = %HeaderNameLabel
@onready var header_sub_label: Label = %HeaderSubLabel
@onready var header_meta_label: Label = %HeaderMetaLabel
@onready var log_label: RichTextLabel = %LogLabel
@onready var status_banner: Label = %StatusBanner
@onready var age_up_button: Button = %AgeUpButton
@onready var save_button: Button = %SaveButton
@onready var menu_button: Button = %MenuButton


func _ready() -> void:
	theme = XianxiaTheme.get_shared()
	age_up_button.pressed.connect(_on_age_up_pressed)
	save_button.pressed.connect(_on_save_pressed)
	menu_button.pressed.connect(_on_menu_pressed)

	EventBus.year_advanced.connect(_on_year_advanced)
	EventBus.save_completed.connect(_on_save_completed)
	EventBus.save_failed.connect(_on_save_failed)
	EventBus.life_loaded.connect(_on_life_changed)
	EventBus.new_life_started.connect(_on_life_changed)
	EventBus.status_message.connect(_on_status_message)

	_refresh_ui()


func _refresh_ui() -> void:
	if not GameState.has_active_life():
		header_name_label.text = "No Active Cultivator"
		header_sub_label.text = "Return to Main Menu to begin."
		header_meta_label.text = ""
		age_up_button.disabled = true
		save_button.disabled = true
		log_label.text = ""
		return

	var p := GameState.player
	var m := GameState.meta
	var r_idx := GameState.get_realm_index()
	var root_idx := int(p.get("root", 0))

	var realm_name := "Mortal"
	if r_idx >= 0 and r_idx < ContentRegistry.realms.size():
		realm_name = str(ContentRegistry.realms[r_idx].get("name", "Mortal"))
	var root_name := "Fire"
	if root_idx >= 0 and root_idx < ContentRegistry.roots.size():
		root_name = str(ContentRegistry.roots[root_idx].get("name", "Fire"))

	header_name_label.text = str(p.get("name", "Unknown"))
	header_sub_label.text = "Age %d / %d · %s · %s Root" % [
		GameState.get_age(),
		int(p.get("lifespan", 70)),
		realm_name,
		root_name,
	]
	header_meta_label.text = "Life #%d\nKarma %d" % [
		int(m.get("lives", 1)),
		int(m.get("karma", 0)),
	]

	age_up_button.disabled = not TimeManager.can_advance()
	save_button.disabled = false

	var lines: Array[String] = []
	var logs: Array = p.get("log", [])
	var start_i := maxi(0, logs.size() - 100)
	for i in range(start_i, logs.size()):
		var entry: Dictionary = logs[i]
		var age := int(entry.get("age", 0))
		var text := str(entry.get("text", "")).replace("[", "[lb]")
		lines.append("[color=#d4af37]Age %d[/color]  %s" % [age, text])
	log_label.text = "\n\n".join(lines)


func _on_age_up_pressed() -> void:
	status_banner.text = ""
	GameManager.advance_one_year()


func _on_save_pressed() -> void:
	SaveManager.save_game()


func _on_menu_pressed() -> void:
	GameManager.return_to_main_menu()


func _on_year_advanced(_new_age: int, _delta: int) -> void:
	_refresh_ui()


func _on_life_changed(_p: Dictionary, _m: Dictionary) -> void:
	_refresh_ui()


func _on_save_completed(_slot: String, _path: String) -> void:
	status_banner.text = "Progress saved."


func _on_save_failed(_slot: String, reason: String) -> void:
	status_banner.text = "Save failed: %s" % reason


func _on_status_message(message: String, _severity: String) -> void:
	status_banner.text = message
