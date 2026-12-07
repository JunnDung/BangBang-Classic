extends SceneTree

# Headless Tank Halo Asset Builder (Godot 4.7.2)
# Usage: Godot.exe --headless --script server/scripts/build_halo_assets.gd -- <manifest.json>
# Supported ops:
#   1. repack_atlas: { op, src_png, dst_webp, dst_json, page_file, max_width, frames: [{sx, sy, w, h, pivot: [px, py]}] }
#   2. hue_shift_atlas: { op, src_webp, src_json, dst_webp, dst_json, page_file, hue_shift (float 0..1) | mode: "rainbow" }
#   3. crop_icon: { op, src_webp, dst_webp, crop: [x, y, w, h], size: 64 }

func _load_image(src_path: String) -> Image:
	var bytes: PackedByteArray = FileAccess.get_file_as_bytes(src_path)
	if bytes.is_empty():
		return null
	var img: Image = Image.new()
	var err: int = ERR_FILE_CORRUPT
	if bytes.size() >= 4 and bytes[0] == 0x89 and bytes[1] == 0x50 and bytes[2] == 0x4E and bytes[3] == 0x47:
		err = img.load_png_from_buffer(bytes)
	elif bytes.size() >= 12 and bytes.slice(0, 4).get_string_from_ascii() == "RIFF" and bytes.slice(8, 12).get_string_from_ascii() == "WEBP":
		err = img.load_webp_from_buffer(bytes)
	else:
		err = img.load_png_from_buffer(bytes)
	if err != OK or img.is_empty():
		return null
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	return img


func _save_json(dst_path: String, data: Dictionary) -> bool:
	DirAccess.make_dir_recursive_absolute(dst_path.get_base_dir())
	var f: FileAccess = FileAccess.open(dst_path, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data))
	f.close()
	return true


func _do_repack_atlas(job: Dictionary) -> bool:
	var src_img: Image = _load_image(str(job.get("src_png", "")))
	if src_img == null:
		printerr("[build_halo_assets] Failed to load src_png: ", job.get("src_png", ""))
		return false
	var frames_in: Array = job.get("frames", [])
	var max_w: int = int(job.get("max_width", 2048))
	var pad: int = 1

	# Shelf-pack into <= max_w width
	var cur_x: int = pad
	var cur_y: int = pad
	var row_h: int = 0
	var out_w: int = 0
	var placed: Array = []
	for fr: Variant in frames_in:
		if not (fr is Dictionary):
			continue
		var fw: int = maxi(1, int(fr.get("w", 1)))
		var fh: int = maxi(1, int(fr.get("h", 1)))
		if cur_x + fw + pad > max_w and cur_x > pad:
			cur_x = pad
			cur_y += row_h + pad
			row_h = 0
		placed.append({
			"sx": int(fr.get("sx", 0)),
			"sy": int(fr.get("sy", 0)),
			"dx": cur_x,
			"dy": cur_y,
			"w": fw,
			"h": fh,
			"pivot": fr.get("pivot", [0, 0]),
		})
		cur_x += fw + pad
		out_w = maxi(out_w, cur_x)
		row_h = maxi(row_h, fh)
	var out_h: int = cur_y + row_h + pad
	out_w = maxi(out_w, 2)
	out_h = maxi(out_h, 2)

	var canvas: Image = Image.create_empty(out_w, out_h, false, Image.FORMAT_RGBA8)
	canvas.fill(Color(0, 0, 0, 0))
	var out_frames: Array = []
	for p: Dictionary in placed:
		var sx: int = int(p.sx)
		var sy: int = int(p.sy)
		var fw: int = int(p.w)
		var fh: int = int(p.h)
		var clamp_w: int = mini(fw, src_img.get_width() - sx)
		var clamp_h: int = mini(fh, src_img.get_height() - sy)
		if clamp_w > 0 and clamp_h > 0:
			canvas.blit_rect(src_img, Rect2i(sx, sy, clamp_w, clamp_h), Vector2i(int(p.dx), int(p.dy)))
		out_frames.append({
			"page": 0,
			"pivot": p.pivot,
			"rect": [int(p.dx), int(p.dy), fw, fh],
		})

	var dst_webp: String = str(job.get("dst_webp", ""))
	DirAccess.make_dir_recursive_absolute(dst_webp.get_base_dir())
	var err: int = canvas.save_webp(dst_webp, false, 0.90)
	if err != OK:
		printerr("[build_halo_assets] save_webp failed: ", dst_webp, " err=", err)
		return false

	var atlas_doc: Dictionary = {
		"count": out_frames.size(),
		"format": "swf_atlas",
		"frames": out_frames,
		"pages": [{"file": str(job.get("page_file", "")), "size": [out_w, out_h]}],
		"stage": [1, 1],
	}
	return _save_json(str(job.get("dst_json", "")), atlas_doc)


func _shift_pixel_bytes(data: PackedByteArray, width: int, rect: Array, hue_shift: float, sat_mul: float) -> void:
	var rx: int = int(rect[0])
	var ry: int = int(rect[1])
	var rw: int = int(rect[2])
	var rh: int = int(rect[3])
	for y in range(ry, ry + rh):
		var row_off: int = y * width * 4
		for x in range(rx, rx + rw):
			var idx: int = row_off + x * 4
			var a: int = data[idx + 3]
			if a == 0:
				continue
			var r: float = float(data[idx]) / 255.0
			var g: float = float(data[idx + 1]) / 255.0
			var b: float = float(data[idx + 2]) / 255.0
			var cmax: float = maxf(r, maxf(g, b))
			var cmin: float = minf(r, minf(g, b))
			var delta: float = cmax - cmin
			if delta <= 0.002:
				continue
			var h: float = 0.0
			if cmax == r:
				h = fmod((g - b) / delta, 6.0) / 6.0
			elif cmax == g:
				h = ((b - r) / delta + 2.0) / 6.0
			else:
				h = ((r - g) / delta + 4.0) / 6.0
			if h < 0.0:
				h += 1.0
			var s: float = clampf((delta / cmax) * sat_mul, 0.0, 1.0)
			var v: float = cmax
			var nh: float = fposmod(h + hue_shift, 1.0)
			var sector: float = nh * 6.0
			var i_sec: int = int(floor(sector)) % 6
			var f_sec: float = sector - floor(sector)
			var p: float = v * (1.0 - s)
			var q: float = v * (1.0 - s * f_sec)
			var t: float = v * (1.0 - s * (1.0 - f_sec))
			var nr: float = v
			var ng: float = t
			var nb: float = p
			match i_sec:
				1:
					nr = q; ng = v; nb = p
				2:
					nr = p; ng = v; nb = t
				3:
					nr = p; ng = q; nb = v
				4:
					nr = t; ng = p; nb = v
				5:
					nr = v; ng = p; nb = q
			data[idx] = clampi(int(round(nr * 255.0)), 0, 255)
			data[idx + 1] = clampi(int(round(ng * 255.0)), 0, 255)
			data[idx + 2] = clampi(int(round(nb * 255.0)), 0, 255)


func _do_hue_shift_atlas(job: Dictionary) -> bool:
	var src_img: Image = _load_image(str(job.get("src_webp", "")))
	if src_img == null:
		printerr("[build_halo_assets] Failed to load src_webp: ", job.get("src_webp", ""))
		return false
	var raw_json: String = FileAccess.get_file_as_string(str(job.get("src_json", "")))
	var doc: Variant = JSON.parse_string(raw_json)
	if not (doc is Dictionary):
		printerr("[build_halo_assets] Failed to parse src_json: ", job.get("src_json", ""))
		return false
	var w: int = src_img.get_width()
	var h: int = src_img.get_height()
	var data: PackedByteArray = src_img.get_data()
	var frames: Array = doc.get("frames", [])
	var mode: String = str(job.get("mode", "fixed"))
	var base_shift: float = float(job.get("hue_shift", 0.0))
	var sat_mul: float = float(job.get("sat_mul", 1.0))
	var total: int = maxi(1, frames.size())

	for i in range(frames.size()):
		var fr: Dictionary = frames[i]
		var rect: Array = fr.get("rect", [0, 0, 0, 0])
		if rect.size() != 4:
			continue
		var shift: float = base_shift
		if mode == "rainbow":
			shift = float(i) / float(total)
		_shift_pixel_bytes(data, w, rect, shift, sat_mul)

	var out_img: Image = Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, data)
	var dst_webp: String = str(job.get("dst_webp", ""))
	DirAccess.make_dir_recursive_absolute(dst_webp.get_base_dir())
	var err: int = out_img.save_webp(dst_webp, false, 0.90)
	if err != OK:
		printerr("[build_halo_assets] save_webp failed: ", dst_webp, " err=", err)
		return false

	var out_doc: Dictionary = (doc as Dictionary).duplicate(true)
	out_doc["pages"] = [{"file": str(job.get("page_file", "")), "size": [w, h]}]
	return _save_json(str(job.get("dst_json", "")), out_doc)


func _do_crop_icon(job: Dictionary) -> bool:
	var src_img: Image = _load_image(str(job.get("src_webp", "")))
	if src_img == null:
		printerr("[build_halo_assets] Failed to load icon src: ", job.get("src_webp", ""))
		return false
	var crop: Array = job.get("crop", [0, 0, src_img.get_width(), src_img.get_height()])
	var rect := Rect2i(int(crop[0]), int(crop[1]), int(crop[2]), int(crop[3]))
	rect.size.x = mini(rect.size.x, src_img.get_width() - rect.position.x)
	rect.size.y = mini(rect.size.y, src_img.get_height() - rect.position.y)
	var sub: Image = src_img.get_region(rect)
	var used: Rect2i = sub.get_used_rect()
	if used.size.x > 0 and used.size.y > 0:
		sub = sub.get_region(used)
	var sz: int = int(job.get("size", 64))
	var pad: int = 3
	var inner: int = maxi(8, sz - pad * 2)
	var scale: float = minf(float(inner) / float(sub.get_width()), float(inner) / float(sub.get_height()))
	var nw: int = maxi(1, roundi(float(sub.get_width()) * scale))
	var nh: int = maxi(1, roundi(float(sub.get_height()) * scale))
	sub.resize(nw, nh, Image.INTERPOLATE_LANCZOS)
	var canvas: Image = Image.create_empty(sz, sz, false, Image.FORMAT_RGBA8)
	canvas.fill(Color(0, 0, 0, 0))
	canvas.blit_rect(sub, Rect2i(0, 0, nw, nh), Vector2i((sz - nw) / 2, (sz - nh) / 2))
	var dst_webp: String = str(job.get("dst_webp", ""))
	DirAccess.make_dir_recursive_absolute(dst_webp.get_base_dir())
	var err: int = canvas.save_webp(dst_webp, false, 0.92)
	if err != OK:
		printerr("[build_halo_assets] save icon failed: ", dst_webp, " err=", err)
		return false
	return true


func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	if args.is_empty():
		printerr("[build_halo_assets] Missing manifest path after `--`")
		quit(2)
		return
	var raw: String = FileAccess.get_file_as_string(args[0])
	var jobs: Variant = JSON.parse_string(raw)
	if not (jobs is Array):
		printerr("[build_halo_assets] Invalid manifest JSON")
		quit(2)
		return
	var ok_count: int = 0
	var fail_count: int = 0
	for item: Variant in jobs:
		if not (item is Dictionary):
			continue
		var op: String = str(item.get("op", ""))
		var ok: bool = false
		match op:
			"repack_atlas":
				ok = _do_repack_atlas(item)
			"hue_shift_atlas":
				ok = _do_hue_shift_atlas(item)
			"crop_icon":
				ok = _do_crop_icon(item)
			_:
				printerr("[build_halo_assets] Unknown op: ", op)
		if ok:
			ok_count += 1
		else:
			fail_count += 1
	print("[build_halo_assets] Done: ok=", ok_count, " fail=", fail_count)
	quit(0 if fail_count == 0 else 1)
