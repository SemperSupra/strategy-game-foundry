extends Node3D
func refuse(m: String):
	push_error(m)
	get_tree().quit(2)

func find_type(n: Node, type_: String) -> Node:
	if n.is_class(type_):
		return n
	for child in n.get_children():
		var found = find_type(child,type_)
		if found != null:
			return found
	return null

func _ready():
	var args = OS.get_cmdline_user_args()
	var doc = GLTFDocument.new()
	var state = GLTFState.new()
	var status = doc.append_from_file(args[0],state)
	if status != OK:
		refuse("GLB import failed "+str(status))
		return
	var root = doc.generate_scene(state)
	if root == null:
		refuse("no scene")
		return
	add_child(root)
	var skeleton = find_type(root,"Skeleton3D") as Skeleton3D
	var mesh = find_type(root,"MeshInstance3D") as MeshInstance3D
	var player = find_type(root,"AnimationPlayer") as AnimationPlayer
	if skeleton == null or mesh == null or player == null:
		refuse("missing mesh/skin/animation")
		return
	if skeleton.get_bone_count() != 2 or mesh.get_blend_shape_count() != 1:
		refuse("skin/morph count")
		return
	var bone = skeleton.find_bone("tip_joint")
	if bone < 0:
		refuse("tip joint unavailable")
		return
	var clips = player.get_animation_list()
	var clip = ""
	for name_ in clips:
		if name_.ends_with("bend_extend"):
			clip = name_
	if clip == "":
		refuse("missing animation")
		return
	player.play(clip)
	player.pause()
	player.seek(0.0,true)
	skeleton.force_update_all_bone_transforms()
	var start = skeleton.get_bone_global_pose(bone).origin
	var weight_start = mesh.get_blend_shape_value(0)
	player.seek(0.5,true)
	skeleton.force_update_all_bone_transforms()
	var mid = skeleton.get_bone_global_pose(bone).origin
	var weight_mid = mesh.get_blend_shape_value(0)
	var delta = mid-start
	# Imported orientation may differ; require displacement magnitude, not arbitrary assumed axis.
	if abs(delta.length()-0.25)>0.0001 or abs(weight_start)>0.0001 or abs(weight_mid-0.5)>0.0001:
		refuse("animation witness "+str(delta)+" "+str(weight_start)+" "+str(weight_mid))
		return
	var cam = Camera3D.new()
	add_child(cam)
	cam.position = Vector3(0,1,5)
	cam.look_at(Vector3(0,1,0),Vector3.UP)
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 2.4
	cam.current = true
	var env = WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color8(16,24,32)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color.WHITE
	env.environment.ambient_light_energy = 1.0
	add_child(env)
	var light = DirectionalLight3D.new()
	add_child(light)
	light.rotation_degrees = Vector3(-20,10,0)
	light.light_energy=1.5
	for i in range(10):
		await RenderingServer.frame_post_draw
	var image = get_viewport().get_texture().get_image()
	if image.save_png(args[1]) != OK:
		refuse("capture failed")
		return
	print(JSON.stringify({"candidate":"godot","joints":skeleton.get_bone_count(),"morph":weight_mid,"tipDisplacement":delta.length(),"tipVector":[delta.x,delta.y,delta.z],"clip":clip,"scope":"native GLB import, pose/morph readback and rendering; no deformed vertex or picking claim"}))
	get_tree().quit(0)
