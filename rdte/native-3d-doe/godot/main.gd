extends Node

func rect(x: float, y: float, w: float, h: float, c: Color):
	var r = ColorRect.new()
	r.position = Vector2(x,y)
	r.size = Vector2(w,h)
	r.color = c
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(r)

func _ready():
	var args = OS.get_cmdline_user_args()
	var cells = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	var c = cells[int(args[1])]
	var mode = args[2]
	var n = float(c.n)
	var w = float(c.width)
	var h = float(c.height)
	DisplayServer.window_set_size(Vector2i(int(w),int(h)))
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	Engine.max_fps = 0
	if mode == "3d":
		var cam = Camera3D.new()
		add_child(cam)
		cam.position = Vector3(n*1.6,n*1.5,n*1.6)
		cam.look_at(Vector3(n/2,0,n/2),Vector3.UP)
		cam.projection = Camera3D.PROJECTION_ORTHOGONAL
		cam.size = n*1.7
		cam.current = true
		var env = WorldEnvironment.new()
		env.environment = Environment.new()
		env.environment.background_mode = Environment.BG_COLOR
		env.environment.background_color = Color8(16,24,32)
		add_child(env)
		for t in c.tiles:
			var m = MeshInstance3D.new()
			var cube = BoxMesh.new()
			cube.size = Vector3(0.85,float(t.h)*0.3,0.85)
			m.mesh = cube
			m.position = Vector3(t.x,float(t.h)*0.15,t.z)
			var mat = StandardMaterial3D.new()
			mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			mat.albedo_color = Color8(int(t.rgb[0]),int(t.rgb[1]),int(t.rgb[2]))
			m.material_override = mat
			add_child(m)
	else:
		rect(0,0,w,h,Color8(16,24,32))
		var k = minf(w,h)/(n*2.7)
		for t in c.tiles:
			var co = Color8(int(t.rgb[0]),int(t.rgb[1]),int(t.rgb[2]))
			if mode == "2d":
				rect(w/2+(float(t.x)-n/2)*k,h/2+(float(t.z)-n/2)*k,k-1,k-1,co)
			else:
				var x = w/2+float(t.x-t.z)*k/2
				var y = h/2-n*k/4+float(t.x+t.z)*k/4
				var hh = float(t.h)*k/3
				rect(x-k/3,y-hh,k*0.66,hh,co.darkened(0.5))
				rect(x-k/3,y-hh-k/4,k*0.66,k/4,co)
	var samples = []
	var last = Time.get_ticks_usec()
	for frame in range(40):
		await RenderingServer.frame_post_draw
		var now = Time.get_ticks_usec()
		if frame >= 10:
			samples.append(float(now-last)/1000.0)
		last = now
	var image = get_viewport().get_texture().get_image()
	if image.save_png(args[3]) != OK:
		get_tree().quit(2)
		return
	samples.sort()
	print(JSON.stringify({"framework":"godot","mode":mode,"n":c.n,"width":w,"height":h,"frame_interval_p50_ms":samples[15],"frame_interval_p95_ms":samples[28],"samples":samples.size()}))
	get_tree().quit(0)
