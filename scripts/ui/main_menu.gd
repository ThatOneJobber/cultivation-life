extends Control
## Main Menu controller: reads save previews and dispatches lifecycle commands
## to GameManager. Never mutates GameState directly.

const XianxiaTheme = preload("res://scripts/ui/xianxia_theme.gd")

@onready var subtitle_label: Label = %SubtitleLabel
@onready var registry_label: Label = %RegistryLabel
@onready var save_preview_label: Label = %SavePreviewLabel
@onready var feedback_label: Label = %FeedbackLabel
@onready var continue_button: Button = %ContinueButton
@onready var new_life_button: Button = %NewLifeButton
@onready var import_button: Button = %ImportButton
@onready var settings_button: Button = %SettingsButton
@onready var quit_button: Button = %QuitButton
@onready var confirm_new_dialog: ConfirmationDialog = %ConfirmNewDialog
@onready var import_file_dialog: FileDialog = %ImportFileDialog
@onready var card: PanelContainer = $MarginContainer/CenterContainer/Card
@onready var settings_panel: PanelContainer = %SettingsPanel
@onready var sound_check: CheckButton = %SoundCheck
@onready var music_check: CheckButton = %MusicCheck
@onready var system_check: CheckButton = %SystemCheck
@onready var close_settings_button: Button = %CloseSettingsButton


func _ready() -> void:
	theme = XianxiaTheme.get_shared()
	if not ContentRegistry.is_loaded:
		GameManager.initialize_core()

	continue_button.pressed.connect(_on_continue_pressed)
	new_life_button.pressed.connect(_on_new_life_pressed)
	import_button.pressed.connect(_on_import_pressed)
	settings_button.pressed.connect(_on_settings_pressed)
	quit_button.pressed.connect(_on_quit_pressed)
	confirm_new_dialog.confirmed.connect(_on_confirm_new_life)
	import_file_dialog.file_selected.connect(_on_import_file_selected)
	close_settings_button.pressed.connect(_close_settings)

	sound_check.toggled.connect(func(v: bool) -> void: GameManager.set_setting("sound", v))
	music_check.toggled.connect(func(v: bool) -> void: GameManager.set_setting("music", v))
	system_check.toggled.connect(func(v: bool) -> void: GameManager.set_setting("system", v))

	EventBus.load_failed.connect(_on_load_failed)
	EventBus.status_message.connect(_on_status_message)
	settings_panel.visible = false
	card.visible = true
	feedback_label.text = ""
	_refresh_view()


func _refresh_view() -> void:
	var summary := ContentRegistry.get_summary()
	subtitle_label.text = "v%s · Hybrid Xianxia Life Simulator & RPG" % str(ProjectSettings.get_setting("application/config/version", "0.22.0"))
	registry_label.text = "Content Registry: %d events · %d manuals · %d items · %d sects" % [
		int(summary.get("events", 0)),
		int(summary.get("paths", 0)),
		int(summary.get("items", 0)),
		int(summary.get("sects", 0)),
	]

	var preview := SaveManager.get_save_preview()
	var has_valid := bool(preview.get("valid", false))
	continue_button.disabled = not has_valid
	if has_valid:
		var r_idx := int(preview.get("realm", 0))
		var realm_name := "Mortal"
		if r_idx >= 0 and r_idx < ContentRegistry.realms.size():
			realm_name = str(ContentRegistry.realms[r_idx].get("name", "Mortal"))
		var status_word := "Alive" if bool(preview.get("alive", true)) else "Passed On"
		save_preview_label.text = "Saved Life #%d: %s · Age %d · %s (%s) · Karma %d" % [
			int(preview.get("lives", 1)),
			str(preview.get("name", "Unknown")),
			int(preview.get("age", 0)),
			realm_name,
			status_word,
			int(preview.get("karma", 0)),
		]
	else:
		save_preview_label.text = "No saved cultivation life found."

	sound_check.set_pressed_no_signal(bool(GameManager.get_setting("sound", true)))
	music_check.set_pressed_no_signal(bool(GameManager.get_setting("music", false)))
	system_check.set_pressed_no_signal(bool(GameManager.get_setting("system", true)))


func _on_continue_pressed() -> void:
	feedback_label.text = ""
	GameManager.continue_saved_life(true)


func _on_new_life_pressed() -> void:
	feedback_label.text = ""
	if SaveManager.has_save():
		confirm_new_dialog.popup_centered()
	else:
		GameManager.start_new_life(true)


func _on_confirm_new_life() -> void:
	GameManager.start_new_life(true)


func _on_import_pressed() -> void:
	feedback_label.text = ""
	import_file_dialog.popup_centered_ratio(0.75)


func _on_import_file_selected(path: String) -> void:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		feedback_label.text = "Cannot open file (error %d)." % FileAccess.get_open_error()
		return
	if f.get_length() > 10 * 1024 * 1024:
		f.close()
		feedback_label.text = "Save file is too large (> 10 MB)."
		return
	var raw := f.get_as_text()
	f.close()
	var err := GameManager.import_save_and_play(raw, true)
	if not err.is_empty():
		feedback_label.text = "Import error: %s" % err


func _on_settings_pressed() -> void:
	settings_panel.visible = true
	card.visible = false


func _close_settings() -> void:
	settings_panel.visible = false
	card.visible = true


func _on_quit_pressed() -> void:
	get_tree().quit()


func _on_load_failed(_slot: String, reason: String) -> void:
	feedback_label.text = "Load failed: %s" % reason
	_refresh_view()


func _on_status_message(message: String, _severity: String) -> void:
	feedback_label.text = message
