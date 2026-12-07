extends RefCounted



static func _xml(part: Dictionary) -> Dictionary:
	var value: Variant = part.data.get("xml")
	return value if value is Dictionary else {}

static func _swf(part: Variant) -> Dictionary:
	if not part is Dictionary or not part.has("data"):
		return {}
	var runtime: Variant = part.data.get("runtime")
	return runtime.swf if runtime is Dictionary and runtime.get("swf") is Dictionary else {}


static func _idle_frame(layer: Dictionary, time: float) -> int:
	var count: int = maxi(1, int(layer.count))
	var cached: Variant = layer.get("_idle_range")
	if not (cached is Array):
		var labels: Variant = layer.get("labels")
		if labels is Dictionary and (labels as Dictionary).has("idle"):
			var first: int = int((labels as Dictionary)["idle"])
			var last: int = count
			for value: Variant in (labels as Dictionary).values():
				if int(value) > first:
					last = mini(last, int(value))
			cached = [first, maxi(1, last - first)]
		else:
			cached = [-1, count]
		layer["_idle_range"] = cached
	var pair: Array = cached as Array
	var start: int = int(pair[0])
	if start >= 0:
		return clampi(start + int(time * 24.0) % int(pair[1]), 0, count - 1)
	return int(time * 12.0) % int(pair[1])

static func ready(art: Dictionary) -> bool:
	return art.has("body") and ( not _swf(art.body).is_empty() or art.body.data.frames.size() >= 8)


static func extent(art: Dictionary) -> float:
	if art.has("_extent"):
		return float(art["_extent"])
	var body: Dictionary = art.body
	var frames: Array = body.data.frames
	if frames.is_empty():
		return 100.0
	var swf: Dictionary = _swf(body)
	var most: float = 40.0
	if swf.is_empty():
		var r: Array = frames[0].rect
		most = maxf(40.0, maxf(float(r[2]), float(r[3])))
	else:
		for layer: Dictionary in swf.get("layers", []):
			var m: Array = layer.matrix
			var r: Array = frames[clampi(int(layer.first), 0, frames.size() - 1)].rect
			most = maxf(most, maxf(float(r[2]) * Vector2(m[0], m[1]).length(), float(r[3]) * Vector2(m[2], m[3]).length()))
	art["_extent"] = most
	return most

static func _frame(canvas: CanvasItem, part: Dictionary, index: int, world: Transform2D) -> void :
	var frames: Array = part.data.frames
	if frames.is_empty():
		return
	var frame: Dictionary = frames[clampi(index, 0, frames.size() - 1)]
	var page_idx: int = int(frame.page)
	if page_idx < 0 or page_idx >= part.pages.size() or part.pages[page_idx] == null:
		return
	var r: Array = frame.rect
	var pivot: Array = frame.pivot
	canvas.draw_set_transform_matrix(world)
	canvas.draw_texture_rect_region(part.pages[page_idx], Rect2( - float(pivot[0]), - float(pivot[1]), float(r[2]), float(r[3])), Rect2(r[0], r[1], r[2], r[3]))


static func draw(canvas: CanvasItem, art: Dictionary, at: Vector2, zoom: float, direction: int, time: float) -> void :
	var step: int = posmod(direction - 1, 8)
	var angle: float = step * PI / 4
	var base: Transform2D = Transform2D(0.0, Vector2(zoom, zoom), 0.0, at)
	var body: Dictionary = art.body
	var body_swf: Dictionary = _swf(body)
	if body_swf.is_empty():
		var xml: Dictionary = _xml(body)
		var total: int = body.data.frames.size()
		if total > 0:
			var per: int = int(xml.get("a", 0))
			if per <= 0:
				per = maxi(1, total / 8)
			var first: int = mini(step * per, total - 1)
			var count: int = clampi(total - first, 1, per)
			var attack: int = int(xml.get("g", 0)) - 1
			var loop: int = attack if attack > 0 and attack < count else count

			var index: int = int(time * 12.0) % loop if int(xml.get("e", 0)) == 1 else 0
			_frame(canvas, body, first + index, base)
	else:
		var shown: int = 0
		for layer: Dictionary in body_swf.get("layers", []):
			if str(layer.name) == "body":
				shown = _idle_frame(layer, time)
		for layer: Dictionary in body_swf.get("layers", []):
			var index: int = shown
			if str(layer.name) != "body":
				var labels: Variant = layer.get("labels")
				index = _idle_frame(layer, time) if labels is Dictionary and labels.has("idle") else mini(shown, int(layer.count) - 1)
			var scale: Variant = layer.get("_scale")
			var ofs: Variant = layer.get("_ofs")
			if not (scale is Vector2):
				var m: Array = layer.matrix
				scale = Vector2(Vector2(m[0], m[1]).length(), Vector2(m[2], m[3]).length())
				ofs = Vector2(m[4], m[5])
				layer["_scale"] = scale
				layer["_ofs"] = ofs
			_frame(canvas, body, int(layer.first) + index, base * Transform2D(angle, scale as Vector2, 0.0, ofs as Vector2))
	if not art.has("turret"):
		canvas.draw_set_transform_matrix(Transform2D.IDENTITY)
		return
	var turret: Dictionary = art.turret
	var turret_swf: Dictionary = _swf(turret)
	if turret_swf.is_empty():
		var xml: Dictionary = _xml(turret)
		var total: int = turret.data.frames.size()
		var interval: int = int(xml.get("b", turret.data.get("timeline", {}).get("ticks_per_frame", 0)))
		var index: int = 0
		if interval > 0 and total > 1 and int(xml.get("d", 0)) == 1:
			index = int(time * 24.0 / interval) % total
		var fixed: int = int(xml.get("e", 0))
		_frame(canvas, turret, index, base * Transform2D(deg_to_rad(fixed) if fixed != 0 else angle, Vector2.ZERO))
	elif turret_swf.has("idle"):
		var segment: Dictionary = turret_swf.idle
		var local: Variant = segment.get("_local")
		if not (local is Transform2D):
			var m: Array = segment.matrix
			local = Transform2D(Vector2(m[0], m[1]), Vector2(m[2], m[3]), Vector2(m[4], m[5]))
			segment["_local"] = local
		_frame(canvas, turret, int(segment.first) + int(time * 24.0) % maxi(1, int(segment.count)), base * Transform2D(angle, Vector2.ZERO) * (local as Transform2D))
	elif turret_swf.has("layers"):
		for layer: Dictionary in turret_swf.get("layers", []):
			var local: Variant = layer.get("_local")
			if not (local is Transform2D):
				var m: Array = layer.matrix
				local = Transform2D(Vector2(m[0], m[1]), Vector2(m[2], m[3]), Vector2(m[4], m[5]))
				layer["_local"] = local
			var index: int = int(time * 24.0) % maxi(1, int(layer.count))
			_frame(canvas, turret, int(layer.first) + index, base * Transform2D(angle, Vector2.ZERO) * (local as Transform2D))
	canvas.draw_set_transform_matrix(Transform2D.IDENTITY)
