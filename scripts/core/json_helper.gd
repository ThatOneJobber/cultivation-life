class_name JsonHelper
extends RefCounted
## Shared JSON parsing and number-normalization utilities.
## Godot JSON.parse() yields float for all numbers; this converts exact integers
## back to int so array indexing and integer Dictionary checks match JS semantics.


static func normalize_numbers(value: Variant) -> Variant:
	match typeof(value):
		TYPE_FLOAT:
			var f: float = value
			if is_finite(f) and floor(f) == f and absf(f) <= 9007199254740991.0:
				return int(f)
			return f
		TYPE_ARRAY:
			var arr: Array = value
			var out: Array = []
			out.resize(arr.size())
			for i in range(arr.size()):
				out[i] = normalize_numbers(arr[i])
			return out
		TYPE_DICTIONARY:
			var dict: Dictionary = value
			var out: Dictionary = {}
			for k in dict.keys():
				out[k] = normalize_numbers(dict[k])
			return out
		_:
			return value
