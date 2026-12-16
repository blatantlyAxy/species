## The same one-deer meadow as the Phaser and PixiJS tests, built in Godot 4: a TileMapLayer for the ground,
## a Camera2D that follows the deer, Tweens for the hops, and Godot's own Controls for the panel.
## Godot has no Web Audio synth, so Mayfly's sounds are not here: they would have to be rebuilt or recorded.
extends Node2D

const T := 16
const TURN_COLOURS := [Color("#ffd34e"), Color("#ff8a3d"), Color("#9aa0b8")]
const STEP_TIME := 0.17
const PANEL_H := 300.0

var r := Rules.new()
var plan := {}
var walking := false
var note := "Tap a tile to see the way there."
var note_col := Color("#9aa0b8")

var layer: TileMapLayer
var atlas: TileSetAtlasSource
var seasons: Array[Texture2D] = []
var deer: Sprite2D
var path_node: Node2D
var fx: Node2D
var cam: Camera2D
var following := true
var press_at := Vector2.ZERO
var press_cam := Vector2.ZERO
var pressed := false
var dragged := false
var season_shown := 0

# panel
var lbl_turn: Label
var lbl_season: Label
var bar_energy: ProgressBar
var bar_food: ProgressBar
var num_energy: Label
var num_food: Label
var lbl_steps: Label
var lbl_plan: Label
var lbl_note: Label
var btn_walk: Button
var btn_eat: Button
var btn_rest: Button

func _ready() -> void:
	RenderingServer.set_default_clear_color(Color("#14161f"))
	for i in 4:
		seasons.append(load("res://art/tiles_%d.png" % i))
	var ts := TileSet.new()
	ts.tile_size = Vector2i(T, T)
	atlas = TileSetAtlasSource.new()
	atlas.texture = seasons[0]
	atlas.texture_region_size = Vector2i(T, T)
	for i in 6:
		atlas.create_tile(Vector2i(i, 0))
	ts.add_source(atlas, 0)
	layer = TileMapLayer.new()
	layer.tile_set = ts
	add_child(layer)

	path_node = Node2D.new()
	path_node.draw.connect(_draw_path)
	add_child(path_node)

	deer = Sprite2D.new()
	deer.texture = load("res://art/deer.png")
	add_child(deer)
	fx = Node2D.new()
	add_child(fx)

	cam = Camera2D.new()
	cam.limit_left = 0
	cam.limit_top = 0
	cam.limit_right = Rules.W * T
	add_child(cam)
	cam.make_current()

	_build_panel()
	get_viewport().size_changed.connect(_fit)
	_fit()
	_place_deer()
	cam.position = deer.position
	_refresh()

func _fit() -> void:
	var size := get_viewport_rect().size
	var map_h := size.y - PANEL_H
	var z := maxi(2, mini(floori(size.x / (T * 8.0)), floori(map_h / (T * 9.0))))
	cam.zoom = Vector2(z, z)
	cam.offset = Vector2(0, PANEL_H / 2.0 / z)
	cam.limit_bottom = int(Rules.H * T + PANEL_H / z)

func _place_deer() -> void:
	deer.position = Vector2(r.deer) * T + Vector2(T / 2.0, T / 2.0 - 3.0)
	deer.flip_h = r.facing < 0

func _process(delta: float) -> void:
	if following:
		cam.position = cam.position.lerp(deer.position, 1.0 - pow(0.8, delta * 60.0))

# ---------------------------------------------------------------- drawing

func _refresh() -> void:
	for y in Rules.H:
		for x in Rules.W:
			layer.set_cell(Vector2i(x, y), 0, Vector2i(r.tiles[y][x], 0))
	var s := Rules.season_of(r.turn)
	if s != season_shown:
		season_shown = s
		atlas.texture = seasons[s]
	path_node.queue_redraw()
	_refresh_panel()

func _draw_path() -> void:
	if plan.is_empty():
		return
	var steps: Array = plan.steps
	for i in steps.size():
		var st: Dictionary = steps[i]
		var c := Vector2(st.pos) * T + Vector2(T / 2.0, T / 2.0)
		var col: Color = TURN_COLOURS[mini(st.turn, 2)]
		path_node.draw_rect(Rect2(c + Vector2(-2, -1), Vector2(4, 4)), Color(0.1, 0.11, 0.17, 0.55))
		path_node.draw_rect(Rect2(c + Vector2(-2, -2), Vector2(4, 4)), col)
		if i > 0 and st.turn != steps[i - 1].turn:
			path_node.draw_rect(Rect2(c + Vector2(-4.5, -4.5), Vector2(9, 9)), col, false, 1.0)
	var last: Dictionary = steps[steps.size() - 1]
	path_node.draw_rect(Rect2(Vector2(last.pos) * T + Vector2(0.5, 0.5), Vector2(T - 1, T - 1)), TURN_COLOURS[mini(last.turn, 2)], false, 1.0)

# ---------------------------------------------------------------- input

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			pressed = true
			dragged = false
			press_at = event.position
			press_cam = cam.position
		elif pressed:
			pressed = false
			if not dragged:
				var w := get_global_mouse_position()
				_tap(Vector2i(floori(w.x / T), floori(w.y / T)))
	elif event is InputEventMouseMotion and pressed:
		var d: Vector2 = event.position - press_at
		if dragged or d.length() > 10.0:
			dragged = true
			following = false
			cam.position = press_cam - d / cam.zoom.x
			var view := get_viewport_rect().size / cam.zoom.x
			cam.position = cam.position.clamp(view / 2.0 - cam.offset, Vector2(Rules.W * T, Rules.H * T) - view / 2.0 + Vector2(0, PANEL_H / cam.zoom.x) - cam.offset)
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_UP: _nudge(Vector2i(0, -1))
			KEY_DOWN: _nudge(Vector2i(0, 1))
			KEY_LEFT: _nudge(Vector2i(-1, 0))
			KEY_RIGHT: _nudge(Vector2i(1, 0))
			KEY_ENTER: _walk()
			KEY_E: _eat()
			KEY_R: _rest()
			KEY_ESCAPE:
				plan = {}
				_refresh()

func _tap(p: Vector2i) -> void:
	if walking:
		return
	if not plan.is_empty() and plan.to == p:
		_walk()
		return
	plan = r.plan_to(p)
	if plan.is_empty():
		_say("Your deer is here." if p == r.deer else "Your deer can't get there.", Color("#ffb04e"))
	else:
		_say("Tap the same tile again, or Walk there.")
	_refresh()

func _nudge(d: Vector2i) -> void:
	if walking:
		return
	plan = r.plan_to(r.deer + d)
	if plan.is_empty() or plan.steps.size() != 1:
		plan = {}
		_say("Something is in the way.", Color("#ffb04e"))
		_refresh()
		return
	_walk()

func _say(text: String, col := Color("#9aa0b8")) -> void:
	note = text
	note_col = col

# ---------------------------------------------------------------- actions

func _walk() -> void:
	if plan.is_empty() or walking:
		return
	walking = true
	following = true
	var target: Vector2i = plan.to
	var steps: Array = plan.steps
	var turns := 0
	_refresh()
	for st in steps:
		var res := r.step_to(st.pos)
		if not res.ok:
			_say("Too tired to go on. Rest to get Energy back." if res.why == "tired" else "Something is in the way.", Color("#ffb04e"))
			break
		if res.turn_ended:
			turns += 1
			_pulse(Color("#ffd34e"))
		plan = r.plan_to(target)
		_refresh()
		await _hop(res.turn_ended)
	if r.deer == target:
		_say("Arrived after %d turns of walking." % (turns + 1) if turns > 0 else "Arrived this turn.", Color("#6fdc7a"))
		plan = {}
	walking = false
	_refresh()

func _hop(turn_ended: bool) -> void:
	deer.flip_h = r.facing < 0
	var from := deer.position + Vector2(0, 3)
	var to := Vector2(r.deer) * T + Vector2(T / 2.0, T / 2.0)
	var tw := create_tween()
	tw.tween_method(_hop_frame.bind(from, to), 0.0, 1.0, STEP_TIME + (0.22 if turn_ended else 0.0))
	await tw.finished

func _hop_frame(k: float, from: Vector2, to: Vector2) -> void:
	var e := 0.5 - cos(k * PI) / 2.0
	deer.position = from.lerp(to, e) + Vector2(0, -3.0 - sin(e * PI) * 2.5)

func _eat() -> void:
	if walking:
		return
	var res := r.eat()
	if not res.ok:
		_say(r.eat_preview().why, Color("#ffb04e"))
		_refresh()
		return
	plan = {}
	_say("Ate well: Food +%d. Eating took the rest of the turn." % res.food, Color("#6fdc7a"))
	_refresh()
	walking = true
	var base := deer.position.y
	for i in 7:
		var bit := ColorRect.new()
		bit.color = Color("#4e9a48") if i % 3 else Color("#f2a2b0")
		bit.size = Vector2(1, 1)
		bit.position = deer.position + Vector2(5 * r.facing, 6)
		fx.add_child(bit)
		var t := create_tween()
		t.tween_interval(i * 0.06)
		t.tween_property(bit, "position", bit.position + Vector2(randf_range(-5, 5), -4 - randf() * 6), 0.52)
		t.parallel().tween_property(bit, "modulate:a", 0.0, 0.52)
		t.tween_callback(bit.queue_free)
	var tw := create_tween().set_loops(4)
	tw.tween_property(deer, "position:y", base + 1.5, 0.11)
	tw.tween_property(deer, "position:y", base, 0.11)
	await tw.finished
	_pulse(Color("#6fdc7a"))
	walking = false
	_refresh()

func _rest() -> void:
	if walking:
		return
	var res := r.rest()
	plan = {}
	_say("Rested: Energy +%d before the turn's cost." % res.gained if res.gained > 0 else "Already rested. The turn passes.", Color("#6fdc7a"))
	_refresh()
	walking = true
	for i in 3:
		var z := Label.new()
		z.text = "z"
		z.add_theme_font_size_override("font_size", 32)
		z.add_theme_color_override("font_color", Color("#5ec2ff"))
		z.scale = Vector2(0.25, 0.25)
		z.position = deer.position + Vector2(4, -12)
		fx.add_child(z)
		var t := create_tween()
		t.tween_interval(i * 0.22)
		t.tween_property(z, "position", z.position + Vector2(3 + i * 2, -8), 0.7)
		t.parallel().tween_property(z, "modulate:a", 0.0, 0.7)
		t.tween_callback(z.queue_free)
	var tw := create_tween()
	tw.tween_property(deer, "scale:y", 0.85, 0.26)
	tw.tween_property(deer, "scale:y", 1.0, 0.26)
	await tw.finished
	_pulse(Color("#5ec2ff"))
	walking = false
	_refresh()

func _restart() -> void:
	if walking:
		return
	r = Rules.new()
	plan = {}
	_say("A new deer. Tap a tile to see the way there.")
	_place_deer()
	following = true
	_refresh()

## A ring that opens out from the deer.
func _pulse(col: Color) -> void:
	var ring := Line2D.new()
	ring.width = 1.0
	ring.default_color = col
	ring.position = deer.position + Vector2(0, 3)
	fx.add_child(ring)
	var t := create_tween()
	t.tween_method(_ring_frame.bind(ring), 0.0, 1.0, 0.42)
	t.tween_callback(ring.queue_free)

func _ring_frame(k: float, ring: Line2D) -> void:
	var e := 1.0 - pow(1.0 - k, 3.0)
	var pts := PackedVector2Array()
	for i in 25:
		pts.append(Vector2.from_angle(TAU * i / 24.0) * (4.0 + 10.0 * e))
	ring.points = pts
	ring.modulate.a = 1.0 - e

# ---------------------------------------------------------------- panel

func _box(col: String, radius := 6) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(col)
	sb.set_corner_radius_all(radius)
	return sb

func _label(text := "", col := "#e9ecf5", size := 13) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_color_override("font_color", Color(col))
	l.add_theme_font_size_override("font_size", size)
	return l

func _bar(col: String) -> ProgressBar:
	var b := ProgressBar.new()
	b.show_percentage = false
	b.custom_minimum_size = Vector2(0, 12)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	b.add_theme_stylebox_override("background", _box("#0c0e15", 3))
	b.add_theme_stylebox_override("fill", _box(col, 2))
	return b

func _button(text: String, primary: bool) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 48)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.add_theme_font_size_override("font_size", 15)
	var normal := _box("#3a3510" if primary else "#262a3f", 8)
	normal.border_color = Color("#ffd34e" if primary else "#3d4260")
	normal.set_border_width_all(3)
	b.add_theme_stylebox_override("normal", normal)
	b.add_theme_stylebox_override("hover", normal)
	b.add_theme_stylebox_override("pressed", normal)
	var off := _box("#1a1d2b", 8)
	off.border_color = Color("#343954")
	off.set_border_width_all(3)
	b.add_theme_stylebox_override("disabled", off)
	b.add_theme_color_override("font_color", Color("#ffd34e" if primary else "#e9ecf5"))
	b.add_theme_color_override("font_disabled_color", Color("#6a7088"))
	return b

func _build_panel() -> void:
	var ui := CanvasLayer.new()
	add_child(ui)
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", _box("#1d2030", 0))
	panel.anchor_left = 0
	panel.anchor_right = 1
	panel.anchor_top = 1
	panel.anchor_bottom = 1
	panel.offset_top = -PANEL_H
	panel.mouse_filter = Control.MOUSE_FILTER_STOP
	ui.add_child(panel)
	var pad := MarginContainer.new()
	for side in ["left", "right", "top", "bottom"]:
		pad.add_theme_constant_override("margin_" + side, 12)
	panel.add_child(pad)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 6)
	pad.add_child(col)

	var head := HBoxContainer.new()
	lbl_turn = _label("", "#ffd34e", 15)
	lbl_season = _label("", "#9aa0b8")
	lbl_season.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	lbl_season.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	head.add_child(lbl_turn)
	head.add_child(lbl_season)
	col.add_child(head)

	for which in ["Energy", "Food"]:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 8)
		var title := _label(which)
		title.custom_minimum_size = Vector2(60, 0)
		var bar := _bar("#5ec2ff" if which == "Energy" else "#6fdc7a")
		var num := _label("", "#9aa0b8")
		num.custom_minimum_size = Vector2(30, 0)
		num.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		row.add_child(title)
		row.add_child(bar)
		row.add_child(num)
		col.add_child(row)
		if which == "Energy":
			bar_energy = bar
			num_energy = num
		else:
			bar_food = bar
			num_food = num

	lbl_steps = _label("", "#9aa0b8")
	col.add_child(lbl_steps)

	var box := PanelContainer.new()
	var inner := _box("#0f111a", 6)
	inner.content_margin_left = 10
	inner.content_margin_right = 10
	inner.content_margin_top = 8
	inner.content_margin_bottom = 8
	box.add_theme_stylebox_override("panel", inner)
	box.custom_minimum_size = Vector2(0, 96)
	var plan_col := VBoxContainer.new()
	lbl_plan = _label("", "#c8ccdf")
	lbl_plan.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	lbl_note = _label()
	lbl_note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	plan_col.add_child(lbl_plan)
	plan_col.add_child(lbl_note)
	box.add_child(plan_col)
	col.add_child(box)

	var buttons := HBoxContainer.new()
	buttons.add_theme_constant_override("separation", 8)
	btn_walk = _button("Walk there", true)
	btn_walk.size_flags_stretch_ratio = 1.4
	btn_eat = _button("Eat", false)
	btn_rest = _button("Rest", false)
	btn_walk.pressed.connect(_walk)
	btn_eat.pressed.connect(_eat)
	btn_rest.pressed.connect(_rest)
	buttons.add_child(btn_walk)
	buttons.add_child(btn_eat)
	buttons.add_child(btn_rest)
	col.add_child(buttons)

	var foot := HBoxContainer.new()
	var again := LinkButton.new()
	again.text = "Start over with a new deer"
	again.add_theme_font_size_override("font_size", 11)
	again.add_theme_color_override("font_color", Color("#9aa0b8"))
	again.pressed.connect(_restart)
	foot.add_child(again)
	var info := _label("Godot tile test for Mayfly 2.8.0. No sound.", "#6a7088", 11)
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	foot.add_child(info)
	col.add_child(foot)

func _refresh_panel() -> void:
	lbl_turn.text = "Turn %d" % (r.turn + 1)
	lbl_season.text = "%s, turn %d of %d" % [Rules.SEASON_NAMES[Rules.season_of(r.turn)], r.turn % Rules.SEASON_LEN + 1, Rules.SEASON_LEN]
	bar_energy.value = r.energy
	bar_food.value = r.food
	num_energy.text = str(r.energy)
	num_food.text = str(r.food)
	lbl_steps.text = "Steps this turn: %d of %d left" % [r.steps_left, Rules.STEPS_PER_TURN]
	if plan.is_empty():
		var k: int = r.tiles[r.deer.y][r.deer.x]
		var p := r.eat_preview()
		var what: String = p.why if p.why != "" else "Eating here gives Food +%d for %d Energy." % [p.food, p.energy]
		lbl_plan.text = "On %s. %s" % [Rules.NAMES[k].to_lower(), what]
	else:
		var n: int = plan.steps.size()
		var to: Vector2i = plan.to
		var when := "this turn" if plan.turns == 0 else "%d turns" % (plan.turns + 1)
		var t := "To %s: %d %s, %s\nEnergy %d for the walk" % [Rules.NAMES[r.tiles[to.y][to.x]].to_lower(), n, "step" if n == 1 else "steps", when, plan.energy]
		if plan.turns > 0:
			t += ", plus %d each turn that passes" % Rules.DRAIN_ENERGY
		t += ". You arrive with %d." % maxi(0, plan.arrive)
		if plan.arrive < 0:
			t += " Not enough Energy to get there."
		if plan.turns > 0:
			t += "\nYellow this turn, orange next turn, grey later."
		lbl_plan.text = t
	lbl_note.text = note
	lbl_note.add_theme_color_override("font_color", note_col)
	btn_walk.disabled = plan.is_empty() or walking
	btn_eat.disabled = walking or r.eat_preview().why != ""
	btn_rest.disabled = walking
