extends SceneTree

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 1 or not args[0].is_valid_float():
		printerr("Usage: pass the expected shared chair backrest height.")
		quit(2)
		return
	var expected := args[0].to_float()
	var tavern := preload("res://scenes/tavern.tscn").instantiate()
	var camp := preload("res://scenes/camp.tscn").instantiate()
	var chairs := {
		"tavern/Furniture/Chair_A": _height(tavern, "Furniture/Chair_A"),
		"tavern/Furniture/Chair_B": _height(tavern, "Furniture/Chair_B"),
		"camp/Props/Chair": _height(camp, "Props/Chair"),
	}
	var original_copy := _height(tavern, "Furniture/Chair_Copy")
	var table := tavern.get_node_or_null("Furniture/Table")
	var valid := is_equal_approx(original_copy, 0.79) and table != null
	valid = valid and table.find_child("Top", true, false) != null
	for height: float in chairs.values():
		valid = valid and is_equal_approx(height, expected)
	tavern.free()
	camp.free()
	print("Shared chairs: ", chairs, " · independent copy: ", original_copy)
	if valid:
		print("ARTRELAY_SCENE_REPLACEMENT_OK")
	quit(0 if valid else 1)

func _height(scene: Node, path: String) -> float:
	var instance := scene.get_node_or_null(path)
	if instance == null:
		return INF
	var backrest := instance.find_child("Backrest", true, false) as Node3D
	return backrest.position.y if backrest != null else INF
