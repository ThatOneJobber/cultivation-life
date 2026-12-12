extends SceneTree
## Headless Godot test runner for Cultivation Life.
## Run: godot --headless --path . --script tests/test_runner.gd

const TestCaseScript = preload("res://tests/test_case.gd")

const SUITES: Array[String] = [
	"res://tests/unit/test_content_registry.gd",
	"res://tests/unit/test_time_manager.gd",
	"res://tests/save_compatibility/test_save_manager.gd",
	"res://tests/integration/test_phase0_boot.gd",
]


func _initialize() -> void:
	call_deferred("_run_all")


func _run_all() -> void:
	var total_suites := 0
	var failed_suites := 0
	var total_assertions := 0

	print("=== Cultivation Life Headless Test Runner ===")
	for path in SUITES:
		total_suites += 1
		var script_res: Script = load(path)
		if script_res == null:
			printerr("[FAIL] Could not load suite: %s" % path)
			failed_suites += 1
			continue
		var suite: Variant = script_res.new()
		suite.run()
		total_assertions += suite.assertions_passed + suite.failures.size()
		if suite.failures.is_empty():
			print("[PASS] %s (%d assertions)" % [path, suite.assertions_passed])
		else:
			failed_suites += 1
			printerr("[FAIL] %s (%d failures):" % [path, suite.failures.size()])
			for msg in suite.failures:
				printerr("  - %s" % msg)

	print("=== Summary: %d/%d suites passed (%d assertions) ===" % [
		total_suites - failed_suites, total_suites, total_assertions
	])
	quit(1 if failed_suites > 0 else 0)
