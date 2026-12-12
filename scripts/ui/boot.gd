extends Control
## Boot scene controller: initializes ContentRegistry and core managers,
## displays startup errors if data validation fails, or transitions to Main Menu.

const XianxiaTheme = preload("res://scripts/ui/xianxia_theme.gd")

@onready var status_label: Label = %StatusLabel
@onready var retry_button: Button = %RetryButton


func _ready() -> void:
	theme = XianxiaTheme.get_shared()
	retry_button.pressed.connect(_on_retry_pressed)
	retry_button.visible = false
	call_deferred("_boot_sequence")


func _boot_sequence() -> void:
	status_label.text = "Awakening spiritual veins..."
	var ok := GameManager.initialize_core()
	if not ok:
		var errs := ContentRegistry.validation_errors
		var preview := "\n".join(errs.slice(0, 5))
		status_label.text = "Data validation failed (%d errors):\n%s" % [errs.size(), preview]
		retry_button.visible = true
		return

	var summary := ContentRegistry.get_summary()
	status_label.text = "Loaded %d events, %d manuals, %d realms." % [
		int(summary.get("events", 0)),
		int(summary.get("paths", 0)),
		int(summary.get("realms", 0)),
	]
	GameManager.change_scene(GameManager.SCENE_MAIN_MENU)


func _on_retry_pressed() -> void:
	retry_button.visible = false
	_boot_sequence()
