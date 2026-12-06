extends SceneTree

const EXPECTED_MESHES := 6
const MODEL_PATH := "res://art/generated/chair.glb"

func _initialize() -> void:
	var asset := load(MODEL_PATH) as PackedScene
	if asset == null:
		printerr("ArtRelay Godot: cannot load imported PackedScene: ", MODEL_PATH)
		quit(1)
		return

	var model := asset.instantiate()
	root.add_child.call_deferred(model)
	_verify_model.call_deferred(model)

func _verify_model(model: Node) -> void:
	var instance_count := 0
	var surfaces := 0
	var vertices := 0
	var meshes := model.find_children("*", "MeshInstance3D", true, false)
	if model is MeshInstance3D:
		meshes.push_front(model)
	for node in meshes:
		var mesh := (node as MeshInstance3D).mesh
		if mesh == null or mesh.get_surface_count() == 0:
			continue
		instance_count += 1
		for surface in mesh.get_surface_count():
			surfaces += 1
			var arrays := mesh.surface_get_arrays(surface)
			vertices += (arrays[Mesh.ARRAY_VERTEX] as PackedVector3Array).size()
	if not model.is_inside_tree() or instance_count != EXPECTED_MESHES or vertices == 0:
		printerr("ArtRelay Godot: unexpected model geometry: meshes=", instance_count, " vertices=", vertices)
		quit(1)
		return
	print("ARTRELAY_GODOT_IMPORT_OK meshes=", instance_count, " surfaces=", surfaces, " vertices=", vertices)
	quit(0)
