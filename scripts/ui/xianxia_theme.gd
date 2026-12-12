class_name XianxiaTheme
extends RefCounted
## Builds the shared dark jade, parchment, and restrained gold Control theme
## consistent with the original Cultivation Life palette and Part 1.4 visual direction.

const BG_DEEP := Color("#0b1411")
const PANEL_BG := Color("#111f1a")
const PANEL_ALT := Color("#173028")
const JADE := Color("#3ddc97")
const GOLD := Color("#d4af37")
const TEXT_PRIMARY := Color("#dfe9e3")
const TEXT_DIM := Color("#8aa396")
const LINE_BORDER := Color("#24413a")


static func build() -> Theme:
	var theme := Theme.new()
	theme.default_font_size = 18

	var panel_box := StyleBoxFlat.new()
	panel_box.bg_color = PANEL_BG
	panel_box.border_color = LINE_BORDER
	panel_box.set_border_width_all(2)
	panel_box.set_corner_radius_all(10)
	panel_box.set_content_margin_all(18)
	theme.set_stylebox("panel", "PanelContainer", panel_box)

	var btn_normal := StyleBoxFlat.new()
	btn_normal.bg_color = PANEL_ALT
	btn_normal.border_color = LINE_BORDER
	btn_normal.set_border_width_all(1)
	btn_normal.set_corner_radius_all(8)
	btn_normal.set_content_margin_all(12)
	theme.set_stylebox("normal", "Button", btn_normal)

	var btn_hover := btn_normal.duplicate()
	btn_hover.bg_color = Color("#1e4035")
	btn_hover.border_color = GOLD
	theme.set_stylebox("hover", "Button", btn_hover)

	var btn_pressed := btn_normal.duplicate()
	btn_pressed.bg_color = Color("#142b23")
	btn_pressed.border_color = JADE
	theme.set_stylebox("pressed", "Button", btn_pressed)

	var btn_disabled := btn_normal.duplicate()
	btn_disabled.bg_color = Color("#0e1c17")
	btn_disabled.border_color = Color("#1a2f29")
	theme.set_stylebox("disabled", "Button", btn_disabled)

	theme.set_color("font_color", "Button", TEXT_PRIMARY)
	theme.set_color("font_hover_color", "Button", GOLD)
	theme.set_color("font_pressed_color", "Button", JADE)
	theme.set_color("font_disabled_color", "Button", Color("#556b60"))
	theme.set_color("font_color", "Label", TEXT_PRIMARY)
	theme.set_color("default_color", "RichTextLabel", TEXT_PRIMARY)

	return theme


static var _cached_theme: Theme = null


static func get_shared() -> Theme:
	if _cached_theme == null:
		_cached_theme = build()
	return _cached_theme
