extends SceneTree

# Headless batch PNG/JPG/WebP -> WebP converter (with optional crop, trim_alpha, fit, cover).
# Usage: Godot.exe --headless --script server/scripts/convert_to_webp.gd -- <manifest.json>
# Manifest JSON: Array of {
#   "src": "...", "dst": "...",
#   "crop": [x, y, w, h] (optional),
#   "trim_alpha": bool (optional),
#   "fit": [w, h] (optional: scale preserving aspect, centered on transparent w x h),
#   "cover": [w, h] (optional: center-crop & scale to fill exact w x h),
#   "quality": 0.90 (optional), "lossless": false (optional)
# }

func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	if args.is_empty():
		printerr("[convert_to_webp] Missing manifest path after `--`")
		quit(2)
		return
	var manifest_path: String = args[0]
	var raw: String = FileAccess.get_file_as_string(manifest_path)
	if raw.is_empty():
		printerr("[convert_to_webp] Failed to read manifest: ", manifest_path)
		quit(2)
		return
	var jobs: Variant = JSON.parse_string(raw)
	if not (jobs is Array):
		printerr("[convert_to_webp] Manifest is not a JSON array")
		quit(2)
		return
	var ok_count: int = 0
	var fail_count: int = 0
	for item: Variant in jobs:
		if not (item is Dictionary):
			continue
		var src: String = str(item.get("src", ""))
		var dst: String = str(item.get("dst", ""))
		var quality: float = float(item.get("quality", 0.90))
		var lossless: bool = bool(item.get("lossless", false))
		if src.is_empty() or dst.is_empty():
			fail_count += 1
			continue
		var bytes: PackedByteArray = FileAccess.get_file_as_bytes(src)
		if bytes.is_empty():
			printerr("[convert_to_webp] Empty/unreadable src: ", src)
			fail_count += 1
			continue
		var img: Image = Image.new()
		var err: int = ERR_FILE_CORRUPT
		if bytes.size() >= 4 and bytes[0] == 0x89 and bytes[1] == 0x50 and bytes[2] == 0x4E and bytes[3] == 0x47:
			err = img.load_png_from_buffer(bytes)
		elif bytes.size() >= 3 and bytes[0] == 0xFF and bytes[1] == 0xD8 and bytes[2] == 0xFF:
			err = img.load_jpg_from_buffer(bytes)
		elif bytes.size() >= 12 and bytes.slice(0, 4).get_string_from_ascii() == "RIFF" and bytes.slice(8, 12).get_string_from_ascii() == "WEBP":
			err = img.load_webp_from_buffer(bytes)
		else:
			err = img.load_png_from_buffer(bytes)
			if err != OK:
				err = img.load_jpg_from_buffer(bytes)
		if err != OK or img.is_empty():
			printerr("[convert_to_webp] Decode failed (", err, "): ", src)
			fail_count += 1
			continue
		var crop: Variant = item.get("crop")
		if crop is Array and (crop as Array).size() == 4:
			var rect := Rect2i(int(crop[0]), int(crop[1]), int(crop[2]), int(crop[3]))
			rect.size.x = mini(rect.size.x, img.get_width() - rect.position.x)
			rect.size.y = mini(rect.size.y, img.get_height() - rect.position.y)
			if rect.size.x > 0 and rect.size.y > 0:
				img = img.get_region(rect)
		if bool(item.get("trim_alpha", false)):
			if img.get_format() != Image.FORMAT_RGBA8:
				img.convert(Image.FORMAT_RGBA8)
			var used: Rect2i = img.get_used_rect()
			if used.size.x > 0 and used.size.y > 0:
				img = img.get_region(used)
		var fit: Variant = item.get("fit")
		if fit is Array and (fit as Array).size() == 2:
			var tw: int = int(fit[0])
			var th: int = int(fit[1])
			if tw > 0 and th > 0:
				if img.get_format() != Image.FORMAT_RGBA8:
					img.convert(Image.FORMAT_RGBA8)
				var scale: float = minf(float(tw) / float(img.get_width()), float(th) / float(img.get_height()))
				var nw: int = maxi(1, roundi(float(img.get_width()) * scale))
				var nh: int = maxi(1, roundi(float(img.get_height()) * scale))
				img.resize(nw, nh, Image.INTERPOLATE_LANCZOS)
				var canvas: Image = Image.create_empty(tw, th, false, Image.FORMAT_RGBA8)
				canvas.fill(Color(0, 0, 0, 0))
				canvas.blit_rect(img, Rect2i(0, 0, nw, nh), Vector2i((tw - nw) / 2, (th - nh) / 2))
				img = canvas
		var cover: Variant = item.get("cover")
		if cover is Array and (cover as Array).size() == 2:
			var tw: int = int(cover[0])
			var th: int = int(cover[1])
			if tw > 0 and th > 0:
				var sw: float = float(img.get_width())
				var sh: float = float(img.get_height())
				var target_ar: float = float(tw) / float(th)
				var src_ar: float = sw / sh
				if src_ar > target_ar:
					var cw: int = maxi(1, roundi(sh * target_ar))
					var cx: int = maxi(0, (img.get_width() - cw) / 2)
					img = img.get_region(Rect2i(cx, 0, mini(cw, img.get_width() - cx), img.get_height()))
				else:
					var ch: int = maxi(1, roundi(sw / target_ar))
					var cy: int = maxi(0, (img.get_height() - ch) / 2)
					img = img.get_region(Rect2i(0, cy, img.get_width(), mini(ch, img.get_height() - cy)))
				img.resize(tw, th, Image.INTERPOLATE_LANCZOS)
		DirAccess.make_dir_recursive_absolute(dst.get_base_dir())
		var save_err: int = img.save_webp(dst, lossless, quality)
		if save_err != OK:
			printerr("[convert_to_webp] Save failed (", save_err, "): ", dst)
			fail_count += 1
			continue
		ok_count += 1
	print("[convert_to_webp] Done: ok=", ok_count, " fail=", fail_count)
	quit(0 if fail_count == 0 else 1)
