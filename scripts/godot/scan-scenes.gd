# Reads serialized PackedScene state without instantiating gameplay nodes or saving scenes.
extends SceneTree

func _initialize() -> void:
	var arguments := OS.get_cmdline_user_args()
	if arguments.size() != 2:
		printerr("ArtRelay scanner requires a scene list and an output file.")
		quit(1)
		return

	var scenes: Variant = JSON.parse_string(FileAccess.get_file_as_string(arguments[0]))
	if not scenes is Array:
		printerr("ArtRelay scanner could not read the scene list.")
		quit(1)
		return

	var scanned: Array[String] = []
	var failed: Array[String] = []
	var references: Array[Dictionary] = []
	for relative_path: String in scenes:
		var packed := ResourceLoader.load("res://" + relative_path, "PackedScene") as PackedScene
		if packed == null:
			failed.append(relative_path)
			continue
		var state := packed.get_state()
		for index in state.get_node_count():
			var instance := state.get_node_instance(index)
			if instance == null or not instance.resource_path.begins_with("res://"):
				continue
			var resource := instance.resource_path.trim_prefix("res://")
			if not resource.get_extension().to_lower() == "glb":
				continue
			var object_path := str(state.get_node_path(index))
			references.append({
				"scene": relative_path,
				"object": str(state.get_node_name(index)) if object_path == "." else object_path,
				"resource": resource,
			})
		scanned.append(relative_path)

	var output := FileAccess.open(arguments[1], FileAccess.WRITE)
	if output == null:
		printerr("ArtRelay scanner could not write its report.")
		quit(1)
		return
	output.store_string(JSON.stringify({"scanned": scanned, "failed": failed, "references": references}))
	output.close()
	quit(0)
