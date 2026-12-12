class_name TestCase
extends RefCounted
## Lightweight assertion base class for headless Godot unit/integration tests.

var failures: Array[String] = []
var assertions_passed: int = 0


func assert_true(cond: bool, msg: String = "") -> void:
	if cond:
		assertions_passed += 1
	else:
		failures.append("Expected true: %s" % msg)


func assert_false(cond: bool, msg: String = "") -> void:
	if not cond:
		assertions_passed += 1
	else:
		failures.append("Expected false: %s" % msg)


func assert_eq(actual: Variant, expected: Variant, msg: String = "") -> void:
	if typeof(actual) == typeof(expected) and actual == expected:
		assertions_passed += 1
	elif (typeof(actual) == TYPE_INT or typeof(actual) == TYPE_FLOAT) and (typeof(expected) == TYPE_INT or typeof(expected) == TYPE_FLOAT) and actual == expected:
		assertions_passed += 1
	else:
		failures.append("%s (expected=%s [%s], actual=%s [%s])" % [msg, str(expected), type_string(typeof(expected)), str(actual), type_string(typeof(actual))])


func assert_ne(actual: Variant, not_expected: Variant, msg: String = "") -> void:
	if actual != not_expected:
		assertions_passed += 1
	else:
		failures.append("%s (did not expect %s)" % [msg, str(not_expected)])


func assert_empty(col: Variant, msg: String = "") -> void:
	if col.is_empty():
		assertions_passed += 1
	else:
		failures.append("%s (expected empty, got size %d)" % [msg, col.size()])


func assert_not_empty(col: Variant, msg: String = "") -> void:
	if not col.is_empty():
		assertions_passed += 1
	else:
		failures.append("%s (expected non-empty)" % msg)
