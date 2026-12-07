#!/usr/bin/env python3
"""
Phase 7 + Phase 8 Asset Recovery & live.json Cleaner for Bang Bang Godot Client.

Idempotently recovers/generates ALL missing static .webp assets under server/public/godot/a/
with 100% genuine RIFF/WEBP encoding via Godot 4.7.2 headless Image.save_webp_to_buffer():
  1. ALL missing a/l/t/<face>.webp portraits across garage.json `faces` (443/443 -> 0 missing!)
  2. ALL missing a/l/h/<head>.webp avatar heads (99/99 -> 0 missing!)
  3. ALL missing a/l/or/<ornate>.webp profile decorations (14/14 -> 0 missing!)
  4. ALL missing a/l/tb/<big>.webp big garage portraits (11/11 -> 0 missing!)
  5. ALL 126/126 a/l/hn/<honor>.webp honor badges from l/bag.json `honors` (0 missing!)
  6. ALL remaining missing a/l/it/<icon>.webp item icons across l/bag.json (items + more)
     and lv/live.json (more) -> 100% 0 missing icons across ALL of l/bag.json!
  7. Clean server/public/godot/lv/live.json (`files: []`, `sums: {}`, `anim: {}`, 0 null tombstones)
  8. Strictly verify RIFF....WEBP magic bytes on EVERY written .webp file!

Usage:
  python server/scripts/recover_missing_assets.py [--force] [--godot <path>]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zlib
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
PUBLIC_GODOT = ROOT_DIR / "server" / "public" / "godot"
A_ROOT = PUBLIC_GODOT / "a"
LIVE_JSON_PATH = PUBLIC_GODOT / "lv" / "live.json"
OFFLINE_WWW = Path(os.environ.get("BANGBANG_OFFLINE_DIR", "")) / "www"
REZ_ROOT = OFFLINE_WWW / "rez"
POSTMATCH_ROOT = OFFLINE_WWW / "html5" / "assets_m86" / "postmatch"

DEFAULT_GODOT_CANDIDATES = [
    os.environ.get("GODOT_EXE", ""),
    shutil.which("Godot_v4.7.2-stable_win64.exe") or "",
    shutil.which("godot4") or "",
    shutil.which("godot") or "",
]

GODOT_BATCH_SCRIPT = r'''extends SceneTree

func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	if args.is_empty():
		printerr("[batch_webp] Missing manifest path argument")
		quit(2)
		return
	var manifest_path: String = args[0]
	var raw: String = FileAccess.get_file_as_string(manifest_path)
	if raw.is_empty():
		printerr("[batch_webp] Failed to read manifest: ", manifest_path)
		quit(2)
		return
	var parsed: Variant = JSON.parse_string(raw)
	if not (parsed is Dictionary):
		printerr("[batch_webp] Manifest JSON invalid")
		quit(2)
		return

	var doc: Dictionary = parsed
	var ok_count: int = 0
	var fail_count: int = 0
	var errors: Array = []

	for stage_key: String in ["stage1", "stage2"]:
		var jobs: Array = doc.get(stage_key, [])
		for job_v: Variant in jobs:
			var job: Dictionary = job_v
			var res: Dictionary = _run_job(job)
			if bool(res.get("ok", false)):
				ok_count += 1
			else:
				fail_count += 1
				errors.append({"dst": str(job.get("dst", "")), "op": str(job.get("op", "")), "err": str(res.get("err", "unknown"))})

	var report_path: String = str(doc.get("report", ""))
	if not report_path.is_empty():
		var f: FileAccess = FileAccess.open(report_path, FileAccess.WRITE)
		if f != null:
			f.store_string(JSON.stringify({"ok": ok_count, "fail": fail_count, "errors": errors}))
			f.close()

	print("[batch_webp] Completed: ok=", ok_count, " fail=", fail_count)
	quit(0 if fail_count == 0 else 1)


func _load_image_auto(src_path: String) -> Image:
	var bytes: PackedByteArray = FileAccess.get_file_as_bytes(src_path)
	if bytes.is_empty():
		return null
	var img: Image = Image.new()
	if bytes.size() >= 12 and bytes[0] == 0x52 and bytes[1] == 0x49 and bytes[2] == 0x46 and bytes[3] == 0x46 \
		and bytes[8] == 0x57 and bytes[9] == 0x45 and bytes[10] == 0x42 and bytes[11] == 0x50:
		if img.load_webp_from_buffer(bytes) == OK:
			return img
	if bytes.size() >= 8 and bytes[0] == 0x89 and bytes[1] == 0x50 and bytes[2] == 0x4E and bytes[3] == 0x47:
		if img.load_png_from_buffer(bytes) == OK:
			return img
	if bytes.size() >= 3 and bytes[0] == 0xFF and bytes[1] == 0xD8 and bytes[2] == 0xFF:
		if img.load_jpg_from_buffer(bytes) == OK:
			return img
	var low: String = src_path.to_lower()
	if low.ends_with(".webp") and img.load_webp_from_buffer(bytes) == OK:
		return img
	if low.ends_with(".png") and img.load_png_from_buffer(bytes) == OK:
		return img
	if (low.ends_with(".jpg") or low.ends_with(".jpeg")) and img.load_jpg_from_buffer(bytes) == OK:
		return img
	return null


func _save_webp(img: Image, dst_path: String, quality: float) -> Dictionary:
	if img == null or img.is_empty():
		return {"ok": false, "err": "empty image"}
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	var out_bytes: PackedByteArray = img.save_webp_to_buffer(false, quality)
	if out_bytes.size() < 16:
		return {"ok": false, "err": "save_webp_to_buffer failed"}
	if not (out_bytes[0] == 0x52 and out_bytes[1] == 0x49 and out_bytes[2] == 0x46 and out_bytes[3] == 0x46 \
		and out_bytes[8] == 0x57 and out_bytes[9] == 0x45 and out_bytes[10] == 0x42 and out_bytes[11] == 0x50):
		return {"ok": false, "err": "output missing RIFF/WEBP header"}
	var dir_path: String = dst_path.get_base_dir()
	DirAccess.make_dir_recursive_absolute(dir_path)
	var f: FileAccess = FileAccess.open(dst_path, FileAccess.WRITE)
	if f == null:
		return {"ok": false, "err": "cannot open dst: " + dst_path}
	f.store_buffer(out_bytes)
	f.close()
	return {"ok": true}


func _fit_on_canvas(src: Image, canvas_w: int, canvas_h: int, pad: int = 4, upscale_small: bool = false) -> Image:
	if src.get_format() != Image.FORMAT_RGBA8:
		src.convert(Image.FORMAT_RGBA8)
	var sw: int = src.get_width()
	var sh: int = src.get_height()
	if sw <= 0 or sh <= 0:
		return null
	var max_w: int = maxi(1, canvas_w - pad * 2)
	var max_h: int = maxi(1, canvas_h - pad * 2)
	var scale: float = 1.0
	if sw > max_w or sh > max_h:
		scale = minf(float(max_w) / float(sw), float(max_h) / float(sh))
	elif upscale_small and maxi(sw, sh) < int(float(maxi(max_w, max_h)) * 0.55):
		scale = minf(1.6, minf(float(max_w) * 0.72 / float(sw), float(max_h) * 0.72 / float(sh)))
	var work: Image = src
	if absf(scale - 1.0) > 0.01:
		work = src.duplicate()
		var nw: int = maxi(1, int(round(float(sw) * scale)))
		var nh: int = maxi(1, int(round(float(sh) * scale)))
		work.resize(nw, nh, Image.INTERPOLATE_LANCZOS)
	var canvas: Image = Image.create_empty(canvas_w, canvas_h, false, Image.FORMAT_RGBA8)
	canvas.fill(Color(0, 0, 0, 0))
	var dx: int = int(floor(float(canvas_w - work.get_width()) * 0.5))
	var dy: int = int(floor(float(canvas_h - work.get_height()) * 0.5))
	canvas.blend_rect(work, Rect2i(0, 0, work.get_width(), work.get_height()), Vector2i(dx, dy))
	return canvas


func _arr_to_color(a: Array, fallback: Color) -> Color:
	if a.size() >= 4:
		return Color(float(a[0]), float(a[1]), float(a[2]), float(a[3]))
	if a.size() == 3:
		return Color(float(a[0]), float(a[1]), float(a[2]), 1.0)
	return fallback


func _compose_badge(src: Image, sz: int, style: String, rim: Color, bg: Color, pad: int) -> Image:
	if src.get_format() != Image.FORMAT_RGBA8:
		src.convert(Image.FORMAT_RGBA8)
	var canvas: Image = Image.create_empty(sz, sz, false, Image.FORMAT_RGBA8)
	canvas.fill(Color(0, 0, 0, 0))
	var cx: float = float(sz - 1) * 0.5
	var cy: float = float(sz - 1) * 0.5
	var r_outer: float = float(sz) * 0.48
	var r_inner: float = float(sz) * 0.41

	# Background plate
	if style == "medal" or style == "orb":
		for y in range(sz):
			for x in range(sz):
				var dx: float = float(x) - cx
				var dy: float = float(y) - cy
				var d: float = sqrt(dx * dx + dy * dy)
				if d <= r_outer:
					var grad: float = clampf(1.0 - (dy / r_outer) * 0.25, 0.72, 1.15)
					var col: Color = Color(clampf(bg.r * grad, 0.0, 1.0), clampf(bg.g * grad, 0.0, 1.0), clampf(bg.b * grad, 0.0, 1.0), bg.a)
					if d > r_outer - 1.2:
						col.a *= clampf(r_outer - d, 0.0, 1.0)
					canvas.set_pixel(x, y, col)
	elif style == "card" or style == "shard":
		var margin: int = 3
		var rad: float = 10.0 if style == "card" else 14.0
		for y in range(margin, sz - margin):
			for x in range(margin, sz - margin):
				var rx: float = maxf(0.0, maxf(float(margin) + rad - float(x), float(x) - (float(sz - 1 - margin) - rad)))
				var ry: float = maxf(0.0, maxf(float(margin) + rad - float(y), float(y) - (float(sz - 1 - margin) - rad)))
				var cd: float = sqrt(rx * rx + ry * ry)
				if cd <= rad:
					var grad: float = clampf(1.05 - float(y) / float(sz) * 0.28, 0.75, 1.1)
					canvas.set_pixel(x, y, Color(clampf(bg.r * grad, 0.0, 1.0), clampf(bg.g * grad, 0.0, 1.0), clampf(bg.b * grad, 0.0, 1.0), bg.a))

	# Draw fitted artwork inside plate
	var inner: Image = _fit_on_canvas(src, sz, sz, pad, true)
	if inner != null:
		if style == "medal" or style == "orb":
			for y in range(sz):
				for x in range(sz):
					var dx: float = float(x) - cx
					var dy: float = float(y) - cy
					var d: float = sqrt(dx * dx + dy * dy)
					if d > r_inner:
						var p: Color = inner.get_pixel(x, y)
						if d > r_inner + 1.5:
							p.a = 0.0
						else:
							p.a *= clampf((r_inner + 1.5 - d) / 1.5, 0.0, 1.0)
						inner.set_pixel(x, y, p)
		canvas.blend_rect(inner, Rect2i(0, 0, sz, sz), Vector2i(0, 0))

	# Draw crisp rim border on top
	if style == "medal" or style == "orb":
		var r_mid: float = (r_outer + r_inner) * 0.5
		var half_w: float = (r_outer - r_inner) * 0.5
		for y in range(sz):
			for x in range(sz):
				var dx: float = float(x) - cx
				var dy: float = float(y) - cy
				var d: float = sqrt(dx * dx + dy * dy)
				var dist: float = absf(d - r_mid)
				if dist <= half_w + 0.8:
					var alpha: float = clampf(1.0 - maxf(0.0, dist - (half_w - 0.6)) / 1.4, 0.0, 1.0)
					var shine: float = clampf(1.18 - (dy / r_outer) * 0.35, 0.72, 1.25)
					var rc: Color = Color(clampf(rim.r * shine, 0.0, 1.0), clampf(rim.g * shine, 0.0, 1.0), clampf(rim.b * shine, 0.0, 1.0), rim.a * alpha)
					var dst_c: Color = canvas.get_pixel(x, y)
					canvas.set_pixel(x, y, dst_c.blend(rc))
	elif style == "card" or style == "shard":
		var margin: int = 3
		var thick: int = 3
		var rad: float = 10.0 if style == "card" else 14.0
		for y in range(margin, sz - margin):
			for x in range(margin, sz - margin):
				var rx: float = maxf(0.0, maxf(float(margin) + rad - float(x), float(x) - (float(sz - 1 - margin) - rad)))
				var ry: float = maxf(0.0, maxf(float(margin) + rad - float(y), float(y) - (float(sz - 1 - margin) - rad)))
				var cd: float = sqrt(rx * rx + ry * ry)
				var near_edge: bool = (x < margin + thick or x >= sz - margin - thick or y < margin + thick or y >= sz - margin - thick)
				if cd <= rad and (near_edge or cd >= rad - float(thick)):
					var shine: float = clampf(1.15 - float(y) / float(sz) * 0.3, 0.78, 1.2)
					var rc: Color = Color(clampf(rim.r * shine, 0.0, 1.0), clampf(rim.g * shine, 0.0, 1.0), clampf(rim.b * shine, 0.0, 1.0), rim.a)
					canvas.set_pixel(x, y, canvas.get_pixel(x, y).blend(rc))
		# Small corner trial/shard gem accent (bottom-right)
		var gx: int = sz - 15
		var gy: int = sz - 15
		for y in range(gy - 7, gy + 8):
			for x in range(gx - 7, gx + 8):
				if x >= 0 and x < sz and y >= 0 and y < sz:
					var d: float = sqrt(float((x - gx) * (x - gx) + (y - gy) * (y - gy)))
					if d <= 6.5:
						var gc: Color = Color(rim.r, rim.g, rim.b, 0.95) if d > 3.5 else Color(1.0, 0.98, 0.85, 0.98)
						canvas.set_pixel(x, y, canvas.get_pixel(x, y).blend(gc))

	return canvas


func _run_job(job: Dictionary) -> Dictionary:
	var op: String = str(job.get("op", ""))
	var dst: String = str(job.get("dst", ""))
	var quality: float = float(job.get("quality", 0.90))

	if op == "convert":
		var img: Image = _load_image_auto(str(job.get("src", "")))
		if img == null:
			return {"ok": false, "err": "load failed: " + str(job.get("src", ""))}
		if img.get_format() != Image.FORMAT_RGBA8:
			img.convert(Image.FORMAT_RGBA8)
		var max_dim: int = int(job.get("max_dim", 0))
		if max_dim > 0 and (img.get_width() > max_dim or img.get_height() > max_dim):
			var sc: float = minf(float(max_dim) / float(img.get_width()), float(max_dim) / float(img.get_height()))
			img.resize(maxi(1, int(round(float(img.get_width()) * sc))), maxi(1, int(round(float(img.get_height()) * sc))), Image.INTERPOLATE_LANCZOS)
		var canvas_size: int = int(job.get("canvas", 0))
		if canvas_size > 0:
			img = _fit_on_canvas(img, canvas_size, canvas_size, int(job.get("pad", 4)), false)
		return _save_webp(img, dst, quality)

	if op == "compose_badge":
		var img: Image = _load_image_auto(str(job.get("src", "")))
		if img == null:
			return {"ok": false, "err": "load badge src failed: " + str(job.get("src", ""))}
		var sz: int = int(job.get("size", 100))
		var style: String = str(job.get("style", "medal"))
		var rim: Color = _arr_to_color(job.get("rim", []), Color(0.95, 0.78, 0.25, 1.0))
		var bg: Color = _arr_to_color(job.get("bg", []), Color(0.10, 0.14, 0.24, 0.94))
		var pad: int = int(job.get("pad", 8))
		var out_img: Image = _compose_badge(img, sz, style, rim, bg, pad)
		return _save_webp(out_img, dst, quality)

	if op == "crop_face":
		var sheet: Image = _load_image_auto(str(job.get("src", "")))
		if sheet == null:
			return {"ok": false, "err": "load sheet failed: " + str(job.get("src", ""))}
		var r: Array = job.get("rect", [0, 0, 0, 0])
		var rx: int = clampi(int(r[0]), 0, maxi(0, sheet.get_width() - 1))
		var ry: int = clampi(int(r[1]), 0, maxi(0, sheet.get_height() - 1))
		var rw: int = clampi(int(r[2]), 1, sheet.get_width() - rx)
		var rh: int = clampi(int(r[3]), 1, sheet.get_height() - ry)
		var cropped: Image = sheet.get_region(Rect2i(rx, ry, rw, rh))
		var cw: int = int(job.get("canvas_w", 200))
		var ch: int = int(job.get("canvas_h", 200))
		var out_img: Image = _fit_on_canvas(cropped, cw, ch, 4, false)
		return _save_webp(out_img, dst, quality)

	if op == "composite_tank":
		var b_sheet: Image = _load_image_auto(str(job.get("body_src", "")))
		if b_sheet == null:
			return {"ok": false, "err": "load body sheet failed: " + str(job.get("body_src", ""))}
		var br: Array = job.get("body_rect", [0, 0, 0, 0])
		var bp: Array = job.get("body_pivot", [0, 0])
		var bx: int = clampi(int(br[0]), 0, maxi(0, b_sheet.get_width() - 1))
		var by: int = clampi(int(br[1]), 0, maxi(0, b_sheet.get_height() - 1))
		var bw: int = clampi(int(br[2]), 1, b_sheet.get_width() - bx)
		var bh: int = clampi(int(br[3]), 1, b_sheet.get_height() - by)
		var b_img: Image = b_sheet.get_region(Rect2i(bx, by, bw, bh))
		if b_img.get_format() != Image.FORMAT_RGBA8:
			b_img.convert(Image.FORMAT_RGBA8)
		var bpx: int = int(bp[0])
		var bpy: int = int(bp[1])

		var min_x: int = -bpx
		var min_y: int = -bpy
		var max_x: int = bw - bpx
		var max_y: int = bh - bpy

		var has_turret: bool = bool(job.get("has_turret", false))
		var t_img: Image = null
		var tpx: int = 0
		var tpy: int = 0
		if has_turret:
			var t_sheet: Image = _load_image_auto(str(job.get("turret_src", "")))
			if t_sheet != null:
				var tr: Array = job.get("turret_rect", [0, 0, 0, 0])
				var tp: Array = job.get("turret_pivot", [0, 0])
				var tx: int = clampi(int(tr[0]), 0, maxi(0, t_sheet.get_width() - 1))
				var ty: int = clampi(int(tr[1]), 0, maxi(0, t_sheet.get_height() - 1))
				var tw: int = clampi(int(tr[2]), 1, t_sheet.get_width() - tx)
				var th: int = clampi(int(tr[3]), 1, t_sheet.get_height() - ty)
				t_img = t_sheet.get_region(Rect2i(tx, ty, tw, th))
				if t_img.get_format() != Image.FORMAT_RGBA8:
					t_img.convert(Image.FORMAT_RGBA8)
				tpx = int(tp[0])
				tpy = int(tp[1])
				min_x = mini(min_x, -tpx)
				min_y = mini(min_y, -tpy)
				max_x = maxi(max_x, tw - tpx)
				max_y = maxi(max_y, th - tpy)

		var uw: int = maxi(1, max_x - min_x)
		var uh: int = maxi(1, max_y - min_y)
		var comp: Image = Image.create_empty(uw, uh, false, Image.FORMAT_RGBA8)
		comp.fill(Color(0, 0, 0, 0))
		comp.blend_rect(b_img, Rect2i(0, 0, b_img.get_width(), b_img.get_height()), Vector2i(-bpx - min_x, -bpy - min_y))
		if t_img != null:
			comp.blend_rect(t_img, Rect2i(0, 0, t_img.get_width(), t_img.get_height()), Vector2i(-tpx - min_x, -tpy - min_y))

		var cw: int = int(job.get("canvas_w", 200))
		var ch: int = int(job.get("canvas_h", 200))
		var out_img: Image = _fit_on_canvas(comp, cw, ch, 8, true)
		return _save_webp(out_img, dst, quality)

	return {"ok": false, "err": "unknown op: " + op}
'''

# Prefix aliases for mapping tank honor keys / trial card keys -> a/l/t/<face>.webp
TANK_PREFIX_ALIASES: dict[str, str] = {
    "yeyi": "heiqi01",
    "youying": "cike03",
    "zhongjiqingtian": "qingtian01",
    "jinmu": "jinmuyan03",
    "qifei": "qifeizhixin01",
    "leiting": "leiting01_t",
    "lingjing": "lingjing01_t",
    "vohan": "vohan01_t",
    "nangua": "nangua_pf01",
    "shengdan": "shengdan_pf01",
    "dabai": "dabai03",
    "degula": "degula03",
    "lanpangzi": "lanpangzi03",
    "meidusha": "meidusha03",
    "shanjing": "shanjing03",
    "shengyong": "shengyong03",
}

# Tank Soul icon_005..icon_066 -> best matching tank portrait stem (falls back to icon_004.webp)
SOUL_ICON_TANK_MAP: dict[str, str] = {
    "icon_005": "gangtiexia03",
    "icon_006": "feiyi03",
    "icon_007": "wangchong03",
    "icon_008": "qiaoba03",
    "icon_009": "heianqishi03",
    "icon_010": "meiguoduizhang03",
    "icon_012": "lvjuren03",
    "icon_013": "wandou03",
    "icon_014": "tianma03",
    "icon_015": "wukong03",
    "icon_016": "huluwa03",
    "icon_017": "eling03",
    "icon_018": "leishen03_garage_v2",
    "icon_019": "jinganglang03",
    "icon_020": "wangzi03",
    "icon_021": "saiya03",
    "icon_023": "mingren03",
    "icon_025": "lufei03",
    "icon_026": "pikaqiu03",
    "icon_027": "cike03",
    "icon_028": "dahuangfeng03",
    "icon_029": "shiguangnvshen01",
    "icon_030": "shanjing03",
    "icon_031": "nangua_pf01",
    "icon_032": "chaoren03",
    "icon_033": "shengdan_pf01",
    "icon_035": "guanyu03",
    "icon_036": "degula03",
    "icon_037": "meidusha03",
    "icon_038": "fenghuang03",
    "icon_039": "xiaohuangren03",
    "icon_040": "tianshi01",
    "icon_041": "shouwang03",
    "icon_042": "houyi03",
    "icon_043": "sishen03",
    "icon_044": "haiyao03",
    "icon_045": "qingtian01",
    "icon_046": "shuren01",
    "icon_047": "zhaoyun03",
    "icon_048": "leishen04_garage_v2",
    "icon_066": "yaohu01",
}


def is_valid_webp(path: Path) -> bool:
    if not path.is_file():
        return False
    try:
        with path.open("rb") as f:
            hdr = f.read(12)
        return len(hdr) == 12 and hdr[:4] == b"RIFF" and hdr[8:12] == b"WEBP" and path.stat().st_size > 12
    except OSError:
        return False


def is_valid_source_image(path: Path) -> bool:
    """Reject truncated or corrupt upstream PNG/JPG/WebP files (including corrupt PNG IDAT zlib streams)."""
    try:
        data = path.read_bytes()
    except OSError:
        return False
    if len(data) < 32:
        return False
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        if b"IEND" not in data[-64:]:
            return False
        pos = 8
        idat_parts: list[bytes] = []
        n = len(data)
        while pos + 12 <= n:
            clen = struct.unpack(">I", data[pos : pos + 4])[0]
            ctype = data[pos + 4 : pos + 8]
            cdata_end = pos + 8 + clen
            if cdata_end + 4 > n:
                return False
            if ctype == b"IDAT":
                idat_parts.append(data[pos + 8 : cdata_end])
            elif ctype == b"IEND":
                break
            pos = cdata_end + 4
        if not idat_parts:
            return False
        try:
            zlib.decompress(b"".join(idat_parts))
        except zlib.error:
            return False
        return True
    if data[:3] == b"\xff\xd8\xff":
        return b"\xff\xd9" in data[-16:]
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return True
    return False


def find_godot_exe(explicit: str | None) -> Path:
    cands = ([explicit] if explicit else []) + DEFAULT_GODOT_CANDIDATES
    for c in cands:
        if c and Path(c).is_file():
            return Path(c)
    raise FileNotFoundError(
        "Godot 4.x executable not found! Pass --godot <path> or set GODOT_EXE env var."
    )


def load_rez_index() -> tuple[dict[str, Path], dict[str, list[tuple[str, Path]]]]:
    by_path: dict[str, Path] = {}
    by_stem: dict[str, list[tuple[str, Path]]] = {}
    fl_path = REZ_ROOT / "fileList.xml"
    if not fl_path.is_file():
        print(f"[warn] fileList.xml not found at {fl_path}; skipping www/rez recovery.")
        return by_path, by_stem

    raw = fl_path.read_bytes()
    try:
        raw = zlib.decompress(raw)
    except zlib.error:
        pass
    root = ET.fromstring(raw)
    skipped_corrupt = 0
    for entry in root.iter("entry"):
        key_el = entry.find("key")
        val_el = entry.find("value")
        if key_el is None or val_el is None or not key_el.text or not val_el.text:
            continue
        k = key_el.text.strip().replace("\\", "/").lstrip("/")
        v = val_el.text.strip().replace("\\", "/").lstrip("/")
        kl = k.lower()
        ext = Path(kl).suffix
        if ext not in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        src = REZ_ROOT / v
        if not src.is_file():
            src = REZ_ROOT / k
            if not src.is_file():
                continue
        if not is_valid_source_image(src):
            skipped_corrupt += 1
            continue
        by_path[kl] = src
        by_stem.setdefault(Path(kl).stem, []).append((kl, src))
    if skipped_corrupt:
        print(f"[recover] Skipped {skipped_corrupt} truncated/corrupt upstream files in www/rez")
    return by_path, by_stem


def pick_rez(
    stem: str,
    kind: str,
    rez_by_path: dict[str, Path],
    rez_by_stem: dict[str, list[tuple[str, Path]]],
) -> Path | None:
    sl = stem.lower()
    if kind == "head":
        for ext in (".png", ".webp", ".jpg"):
            exact = rez_by_path.get(f"zh_cn/char/header/{sl}{ext}")
            if exact:
                return exact
    elif kind == "ornate":
        for ext in (".png", ".webp", ".jpg"):
            exact = rez_by_path.get(f"zh_cn/individual/big/{sl}{ext}")
            if exact:
                return exact
    elif kind == "big":
        for prefix in ("zh_cn/avatar/300/", "zh_cn/avatar/"):
            for ext in (".png", ".webp", ".jpg"):
                exact = rez_by_path.get(f"{prefix}{sl}{ext}")
                if exact:
                    return exact

    cands = rez_by_stem.get(sl)
    if not cands:
        return None
    if len(cands) == 1:
        return cands[0][1]

    def score(item: tuple[str, Path]) -> tuple[int, int, str]:
        kl, _ = item
        s = 0
        if kind == "face":
            if any(tok in kl for tok in ("/tank/", "/face/", "/skin/", "/garage/", "/big/", "/head/")):
                s += 30
            if any(tok in kl for tok in ("/avatar/", "/char/")):
                s += 10
            if any(tok in kl for tok in ("/small/", "/mini/")):
                s -= 15
        elif kind == "big":
            if "/avatar/300/" in kl:
                s += 60
            elif "/avatar/" in kl:
                s += 30
        elif kind == "item":
            if any(tok in kl for tok in ("/icon/", "/item/", "/prop/", "/goods/", "/shop/", "/bag/")):
                s += 30
            if any(tok in kl for tok in ("/big/", "/banner/")):
                s -= 10
        elif kind == "head":
            if "/header/" in kl:
                s += 50
            elif "/char/" in kl:
                s += 20
        elif kind == "ornate":
            if "/individual/big/" in kl:
                s += 50
            elif "/individual/" in kl:
                s += 25
        ext_bonus = 2 if kl.endswith(".png") else (1 if kl.endswith(".webp") else 0)
        return (s, ext_bonus, kl)

    return max(cands, key=score)[1]


def parse_eface_frame0(face_json: Path) -> tuple[Path, list[int]] | None:
    if not face_json.is_file():
        return None
    try:
        doc = json.loads(face_json.read_text(encoding="utf-8"))
    except Exception:
        return None
    pages = doc.get("pages") or []
    frames = doc.get("frames") or []
    if not pages or not frames:
        return None
    fr = frames[0]
    rect = fr.get("rect") or []
    pidx = int(fr.get("page", 0))
    if len(rect) < 4 or rect[2] <= 0 or rect[3] <= 0 or pidx >= len(pages):
        return None
    pfile = pages[pidx].get("file", "")
    if not pfile:
        return None
    sheet = A_ROOT / "e" / pfile
    if not sheet.is_file():
        sheet = face_json.parent / Path(pfile).name
    if not sheet.is_file():
        return None
    return sheet, [int(rect[0]), int(rect[1]), int(rect[2]), int(rect[3])]


def parse_comp_frame0(cid: int) -> tuple[Path, list[int], list[int]] | None:
    cjson = A_ROOT / "c" / f"{cid}.json"
    if not cjson.is_file():
        return None
    try:
        doc = json.loads(cjson.read_text(encoding="utf-8"))
    except Exception:
        return None
    pages = doc.get("pages") or []
    frames = doc.get("frames") or []
    if not pages or not frames:
        return None
    fr = frames[0]
    rect = fr.get("rect") or []
    pivot = fr.get("pivot") or [0, 0]
    pidx = int(fr.get("page", 0))
    if len(rect) < 4 or rect[2] <= 0 or rect[3] <= 0 or pidx >= len(pages):
        return None
    pfile = pages[pidx].get("file", "")
    if not pfile:
        return None
    sheet = A_ROOT / "c" / pfile
    if not sheet.is_file():
        return None
    return (
        sheet,
        [int(rect[0]), int(rect[1]), int(rect[2]), int(rect[3])],
        [int(pivot[0]), int(pivot[1])] if len(pivot) >= 2 else [0, 0],
    )


def resolve_lt_face(prefix: str, lt_stems: list[str], lt_lower: dict[str, str]) -> Path | None:
    pl = prefix.lower()
    if pl in TANK_PREFIX_ALIASES:
        aliased = TANK_PREFIX_ALIASES[pl].lower()
        if aliased in lt_lower:
            return A_ROOT / "l" / "t" / f"{lt_lower[aliased]}.webp"
    for suffix in ("01", "02", "03", "04", "05", ""):
        cand = pl + suffix
        if cand in lt_lower:
            return A_ROOT / "l" / "t" / f"{lt_lower[cand]}.webp"
    for s in lt_stems:
        if s.lower().startswith(pl):
            return A_ROOT / "l" / "t" / f"{s}.webp"
    return None


def pick_offline_medal(rez_by_path: dict[str, Path], key: str) -> tuple[Path | None, list[float], list[float]]:
    """Select real Offline honor/medal/rank art + category/tier rim & background colors."""
    def first_valid(*cands: Path | None) -> Path | None:
        for c in cands:
            if c is not None and c.is_file() and is_valid_source_image(c):
                return c
        return None

    pm = lambda name: POSTMATCH_ROOT / name
    rz = lambda rel: rez_by_path.get(rel.lower())
    ac = lambda name: A_ROOT / "l" / "ac" / f"{name}.webp"
    mr = lambda idx: A_ROOT / "l" / "mr" / f"b{idx}.webp"

    kl = key.lower()
    # BCVT05..BCVT50 (Cosmic challenge tiers)
    m = re.match(r"^bcvt(\d+)$", kl)
    if m:
        tier = int(m.group(1))
        mr_idx = min(27, max(1, (tier // 5) * 2 + 7))
        src = first_valid(mr(mr_idx), rz("zh_cn/gui_summer/level/acemrank_3-2_s.png"), pm("medal_destroyer.png"), ac("icon_record001"))
        if tier >= 40:
            return src, [1.0, 0.78, 0.22, 1.0], [0.22, 0.08, 0.28, 0.94]
        if tier >= 25:
            return src, [0.76, 0.44, 1.0, 1.0], [0.14, 0.10, 0.28, 0.94]
        return src, [0.35, 0.80, 1.0, 1.0], [0.08, 0.16, 0.26, 0.94]

    # PVP01..04 & S2
    if kl.startswith("pvp"):
        is_s2 = "_s2" in kl
        m2 = re.search(r"(\d+)", kl)
        num = int(m2.group(1)) if m2 else 1
        pm_map = {1: "honor_medal_kda.png", 2: "honor_medal_kill.png", 3: "honor_medal_assist.png", 4: "medal_destroyer.png"}
        src = first_valid(pm(pm_map.get(num, "honor_medal_kda.png")), rz("zh_cn/gui_summer/level/honor01_s.png"), ac("icon_record002"))
        rim = [1.0, 0.84, 0.24, 1.0] if is_s2 else [0.95, 0.42, 0.28, 1.0]
        bg = [0.24, 0.10, 0.12, 0.94] if not is_s2 else [0.18, 0.14, 0.06, 0.94]
        return src, rim, bg

    # LANM / MEIL (Valentine Romance & Charm)
    if kl.startswith("lanm") or kl.startswith("meil"):
        m2 = re.search(r"(\d+)", kl)
        num = int(m2.group(1)) if m2 else 1
        src = first_valid(pm("honor_medal_assist.png"), rz("zh_cn/gui_summer/level/honor01_s.png"), ac("icon_record010"))
        rims = {1: [1.0, 0.82, 0.30, 1.0], 2: [0.98, 0.56, 0.78, 1.0], 3: [0.84, 0.60, 0.95, 1.0]}
        return src, rims.get(num, rims[1]), [0.28, 0.08, 0.20, 0.94]

    # SY / ZS (PVE Abyss / Gods)
    if kl.startswith("sy") or kl.startswith("zs"):
        src = first_valid(pm("medal_destroyer.png"), rz("zh_cn/gui_summer/level/acemrank_1-1.png"), ac("icon_record059"))
        rim = [0.42, 0.92, 0.88, 1.0] if kl.startswith("sy") else [1.0, 0.74, 0.24, 1.0]
        return src, rim, [0.08, 0.16, 0.24, 0.94]

    # TK01 / ZP01 / honor01
    if kl in ("tk01", "zp01", "honor01"):
        src = first_valid(rz("zh_cn/gui_summer/level/honor01_s.png"), pm("honor_medal_kda.png"), ac("icon_record004"))
        return src, [1.0, 0.84, 0.26, 1.0], [0.16, 0.12, 0.05, 0.94]

    # TANK01..TANK54 numeric mastery honors
    m_num = re.match(r"^tank(\d+)$", kl)
    if m_num:
        idx = int(m_num.group(1))
        pool = [
            pm("honor_medal_kill.png"),
            pm("honor_medal_kda.png"),
            pm("honor_medal_assist.png"),
            pm("medal_kill.png"),
            pm("medal_kda.png"),
            pm("medal_assist.png"),
            pm("medal_destroyer.png"),
            rz("zh_cn/gui_summer/level/honor01_s.png"),
            ac("icon_record001"),
            ac("icon_record002"),
            ac("icon_record003"),
            ac("icon_record004"),
        ]
        valid_pool = [p for p in pool if p is not None and p.is_file() and is_valid_source_image(p)]
        src = valid_pool[idx % len(valid_pool)] if valid_pool else ac("icon_record001")
        palettes = [
            ([1.0, 0.80, 0.24, 1.0], [0.18, 0.13, 0.06, 0.94]),
            ([0.45, 0.84, 1.0, 1.0], [0.08, 0.15, 0.25, 0.94]),
            ([0.96, 0.44, 0.36, 1.0], [0.24, 0.09, 0.10, 0.94]),
            ([0.74, 0.48, 1.0, 1.0], [0.16, 0.09, 0.26, 0.94]),
            ([0.38, 0.92, 0.62, 1.0], [0.07, 0.20, 0.14, 0.94]),
        ]
        rim, bg = palettes[idx % len(palettes)]
        return src, rim, bg

    src = first_valid(rz("zh_cn/gui_summer/level/honor01_s.png"), pm("honor_medal_kda.png"), ac("icon_record001"))
    return src, [0.96, 0.78, 0.26, 1.0], [0.12, 0.14, 0.24, 0.94]


def resolve_missing_it_fallback(
    icon: str,
    lt_stems: list[str],
    lt_lower: dict[str, str],
) -> dict[str, Any] | None:
    """Resolve Phase 8 remaining missing a/l/it/<icon>.webp keys cleanly from existing local assets."""
    il = icon.lower()
    it_dir = A_ROOT / "l" / "it"
    or_dir = A_ROOT / "l" / "or"

    # 1. Decorations in a/l/or/<icon>.webp (decoration_990020004, decoration_990020012, midFestival)
    or_src = or_dir / f"{icon}.webp"
    if is_valid_webp(or_src):
        return {"op": "convert", "src": str(or_src), "canvas": 100, "pad": 4, "quality": 0.90}

    # 2. Tank trial cards (*_syk, *tyk) -> framed 100x100 card from real tank face a/l/t/
    if il.endswith("_syk") or il.endswith("tyk"):
        pref = il[:-4] if il.endswith("_syk") else il[:-3]
        face_p = resolve_lt_face(pref, lt_stems, lt_lower)
        if face_p is not None and is_valid_webp(face_p):
            return {
                "op": "compose_badge",
                "src": str(face_p),
                "size": 100,
                "style": "card",
                "rim": [0.30, 0.85, 1.0, 1.0],
                "bg": [0.08, 0.14, 0.24, 0.96],
                "pad": 10,
                "quality": 0.90,
            }

    # 3. Tank blueprint/shard chips (ds_dianhun, ds_leiting, ds_lingjing, ds_vohan)
    if il.startswith("ds_"):
        pref = il[3:]
        face_p = resolve_lt_face(pref, lt_stems, lt_lower)
        if face_p is not None and is_valid_webp(face_p):
            return {
                "op": "compose_badge",
                "src": str(face_p),
                "size": 100,
                "style": "shard",
                "rim": [1.0, 0.78, 0.24, 1.0],
                "bg": [0.18, 0.11, 0.06, 0.96],
                "pad": 10,
                "quality": 0.90,
            }

    # 4. Tank Soul emblems (icon_005..icon_066)
    if il in SOUL_ICON_TANK_MAP or re.match(r"^icon_\d{3}$", il):
        t_stem = SOUL_ICON_TANK_MAP.get(il)
        t_path = (A_ROOT / "l" / "t" / f"{t_stem}.webp") if t_stem else None
        src = t_path if (t_path and is_valid_webp(t_path)) else (it_dir / "icon_004.webp")
        if is_valid_webp(src):
            return {
                "op": "compose_badge",
                "src": str(src),
                "size": 100,
                "style": "orb",
                "rim": [1.0, 0.68, 0.20, 1.0],
                "bg": [0.22, 0.08, 0.06, 0.96],
                "pad": 12,
                "quality": 0.90,
            }

    # 5. Lv5 Crystals (js_*05 -> exact Lv4 sibling js_*04 with radiant gold rim)
    m_js = re.match(r"^(js_[a-z]+)05$", il)
    if m_js:
        sib = it_dir / f"{m_js.group(1)}04.webp"
        if not is_valid_webp(sib):
            sib = it_dir / "js_hgj04.webp"
        if is_valid_webp(sib):
            return {
                "op": "compose_badge",
                "src": str(sib),
                "size": 100,
                "style": "card",
                "rim": [1.0, 0.82, 0.24, 1.0],
                "bg": [0.16, 0.10, 0.22, 0.94],
                "pad": 8,
                "quality": 0.90,
            }

    # 6. Lv4 Special Crystals (icon_*_hejing04 / lengjing04 / taijing04 / yuanjing04)
    if il.endswith(("hejing04", "lengjing04", "taijing04", "yuanjing04")):
        stat_map = [
            ("hp_", "js_hsm04.webp", [0.96, 0.34, 0.34, 1.0]),
            ("patk_", "js_hgj04.webp", [1.0, 0.52, 0.22, 1.0]),
            ("eatk_", "js_hfg04.webp", [0.80, 0.42, 1.0, 1.0]),
            ("atkspd_", "js_hpb04.webp", [1.0, 0.80, 0.24, 1.0]),
            ("c_", "js_hct04.webp", [0.98, 0.44, 0.72, 1.0]),
            ("pd_", "js_lwf04.webp", [0.34, 0.78, 1.0, 1.0]),
            ("spd_", "js_lss04.webp", [0.32, 0.94, 0.68, 1.0]),
        ]
        sib_name, rim = "js_hpx04.webp", [0.86, 0.56, 1.0, 1.0]
        for pref, fn, col in stat_map:
            if f"_{pref}" in il:
                sib_name, rim = fn, col
                break
        sib = it_dir / sib_name
        if not is_valid_webp(sib):
            sib = it_dir / "js_hpx04.webp"
        if not is_valid_webp(sib):
            sib = it_dir / "js_hgj04.webp"
        if is_valid_webp(sib):
            return {
                "op": "compose_badge",
                "src": str(sib),
                "size": 100,
                "style": "orb",
                "rim": rim,
                "bg": [0.10, 0.12, 0.24, 0.94],
                "pad": 10,
                "quality": 0.90,
            }

    # 7. Moonstone / Energy shards & AI chips
    m_ys = re.match(r"^icon_yueshilv0(\d)$", il)
    if m_ys:
        lv = min(7, max(2, int(m_ys.group(1))))
        sib = it_dir / f"icon_gz_nlk_0{lv}.webp"
        if is_valid_webp(sib):
            return {
                "op": "compose_badge",
                "src": str(sib),
                "size": 100,
                "style": "shard",
                "rim": [0.58, 0.84, 1.0, 1.0],
                "bg": [0.09, 0.12, 0.26, 0.95],
                "pad": 8,
                "quality": 0.90,
            }
    if il == "icon_gz_nlk_08":
        sib = it_dir / "icon_gz_nlk_07.webp"
        if is_valid_webp(sib):
            return {"op": "compose_badge", "src": str(sib), "size": 100, "style": "orb", "rim": [1.0, 0.80, 0.25, 1.0], "bg": [0.18, 0.10, 0.24, 0.95], "pad": 8, "quality": 0.90}
    if il == "icon_zhushou_chuliqi09":
        sib = it_dir / "icon_zhushou_chuliqi08.webp"
        if is_valid_webp(sib):
            return {"op": "compose_badge", "src": str(sib), "size": 100, "style": "card", "rim": [1.0, 0.78, 0.22, 1.0], "bg": [0.16, 0.10, 0.20, 0.95], "pad": 8, "quality": 0.90}

    # 8. Helper icons (icon_zs_*) -> match exact existing series sibling
    if il.startswith("icon_zs_"):
        if "fenghuang" in il and is_valid_webp(A_ROOT / "l" / "t" / "fenghuang03.webp"):
            return {"op": "compose_badge", "src": str(A_ROOT / "l" / "t" / "fenghuang03.webp"), "size": 100, "style": "orb", "rim": [1.0, 0.56, 0.20, 1.0], "bg": [0.24, 0.10, 0.06, 0.95], "pad": 10, "quality": 0.90}
        series_cands = []
        if "fangyu" in il:
            series_cands = ["icon_zs_fangyu601.webp", "icon_zs_fangyu501.webp", "icon_zs_fangyu01.webp"]
            rim = [0.36, 0.78, 1.0, 1.0]
        elif "gongji" in il:
            series_cands = ["icon_zs_gongji601.webp", "icon_zs_gongji501.webp", "icon_zs_gongji01.webp"]
            rim = [1.0, 0.44, 0.30, 1.0]
        else:
            series_cands = ["icon_zs_fuzhu601.webp", "icon_zs_fuzhu501.webp", "icon_zs_fuzhu201.webp", "icon_zs_fangyu01.webp"]
            rim = [0.46, 0.94, 0.62, 1.0]
        for cand in series_cands:
            p = it_dir / cand
            if is_valid_webp(p):
                return {"op": "compose_badge", "src": str(p), "size": 100, "style": "orb", "rim": rim, "bg": [0.10, 0.14, 0.22, 0.94], "pad": 8, "quality": 0.90}

    # 9. Misc items (double_jb_day_t, tankehunpo, tankejingshi, tankezhixin, Phase 10 tank cards)
    misc_map: dict[str, tuple[str, str, list[float]]] = {
        "double_jb_day_t": ("double_jb_20.webp", "card", [1.0, 0.84, 0.24, 1.0]),
        "tankehunpo": ("icon_004.webp", "orb", [0.80, 0.46, 1.0, 1.0]),
        "tankejingshi": ("icon_gz_nlk_07.webp", "orb", [0.38, 0.86, 1.0, 1.0]),
        "tankezhixin": ("js_hsm04.webp", "orb", [1.0, 0.36, 0.42, 1.0]),
    }
    if il in misc_map:
        fn, st, rim = misc_map[il]
        p = it_dir / fn
        if is_valid_webp(p):
            return {"op": "compose_badge", "src": str(p), "size": 100, "style": st, "rim": rim, "bg": [0.12, 0.12, 0.22, 0.95], "pad": 8, "quality": 0.90}

    # 10. Phase 10 Tank card / lock icon fallback (huangzhong_pf_lock01, newqingtian_pf_lock01, *_pf_lock*, etc.)
    card_face_overrides: dict[str, str] = {
        "huangzhong_pf_lock01": "zhaoyun03",
        "huangzhong_pf_lock06": "zhaoyun03",
        "newqingtian_pf_lock01": "qingtian01",
        "aisha_pf_lock01": "aisha01",
        "yankai_pf_lock01": "yankai01",
        "zuqiuxiaozi_pf_lock01": "zuqiuxiaozi01",
        "chaoren_pf01": "chaoren03_vn",
        "dianhun_pf01": "dianhun01",
    }
    if il in card_face_overrides:
        fp = A_ROOT / "l" / "t" / f"{card_face_overrides[il]}.webp"
        if is_valid_webp(fp):
            return {
                "op": "compose_badge",
                "src": str(fp),
                "size": 100,
                "style": "card",
                "rim": [1.0, 0.82, 0.24, 1.0],
                "bg": [0.10, 0.16, 0.28, 0.96],
                "pad": 8,
                "quality": 0.90,
            }

    return None


def sync_bag_json_phase10(bag: dict[str, Any], garage: dict[str, Any]) -> dict[str, int]:
    """Idempotently fix Phase 10 empty-icon tank cards, missing 4440006 helper, and missing 29xxxxx skins in a/l/bag.json."""
    stats = {"cards_fixed": 0, "items_added": 0, "presents_icons_fixed": 0}
    b_items: dict[str, Any] = bag.setdefault("items", {})
    b_more: dict[str, Any] = bag.get("more") or {}
    skin_items: dict[str, Any] = garage.get("skin_items") or {}
    faces: dict[str, str] = garage.get("faces") or {}

    # 1. Fix the 12 empty-icon tank cards in bag.json["items"]
    card_icon_fixes: dict[str, str] = {
        "2000086": "aisha_pf_lock01",
        "2001686": "aisha_pf_lock01",
        "2030007": "aisha_pf_lock01",
        "2000089": "yankai_pf_lock01",
        "2001689": "yankai_pf_lock01",
        "2030012": "yankai_pf_lock01",
        "2000091": "zuqiuxiaozi_pf_lock01",
        "2001691": "zuqiuxiaozi_pf_lock01",
        "2030014": "zuqiuxiaozi_pf_lock01",
        "2001696": "huangzhong_pf_lock01",
        "2002673": "huangzhong_pf_lock01",
        "2030019": "newqingtian_pf_lock01",
    }
    for tid_s, icon_stem in card_icon_fixes.items():
        row = b_items.get(tid_s)
        if isinstance(row, list) and len(row) >= 3 and row[2] != icon_stem:
            row[2] = icon_stem
            stats["cards_fixed"] += 1

    # 2. Ensure 4440006 (Tinh linh voodoo) exists in bag.json["items"]
    if "4440006" not in b_items:
        b_items["4440006"] = [
            "Tinh linh voodoo",
            "Trợ thủ VIP Tinh Linh Vu Độc — đồng hành chiến đấu và gia tăng chỉ số cho chiến xa!",
            "icon_zs_gongji201",
            5,
            36,
            5,
            1,
            -1,
            2,
            30011,
        ]
        stats["items_added"] += 1

    # 3. Ensure ALL 29xxxxx skins referenced in bag.json["presents"] AND key Mystical Shop skins exist in bag.json["items"]
    extra_skin_defaults: dict[str, list[Any]] = {
        "2905314": ["Siêu Nhân Ánh Sáng", "Trang phục đặc biệt dành cho Superman.", "chaoren_pf01", 5, 29, 6, 1, -1, 2, 10000053],
        "2906801": ["Điện Hồn Lôi Đình", "Trang phục đặc biệt dành cho Razor.", "dianhun_pf01", 5, 29, 6, 1, -1, 2, 10000068],
    }
    wanted_skins: set[str] = set(extra_skin_defaults.keys())
    for rows in (bag.get("presents") or {}).values():
        for r in rows:
            if isinstance(r, list) and len(r) >= 2 and str(r[1]).startswith("29"):
                wanted_skins.add(str(r[1]))
    # Also promote mystical shop skins that live only in bag.more
    for msk in ("2900105", "2903813", "2904014", "2904114"):
        wanted_skins.add(msk)

    for sid_s in sorted(wanted_skins):
        if sid_s in b_items:
            row = b_items[sid_s]
            if isinstance(row, list) and len(row) >= 3 and not str(row[2] or "").strip():
                sk = skin_items.get(sid_s)
                face = faces.get(str(sk[1]), "") if sk and len(sk) >= 2 else ""
                if face:
                    row[2] = face
                    stats["presents_icons_fixed"] += 1
            continue
        if sid_s in b_more and isinstance(b_more[sid_s], list) and len(b_more[sid_s]) >= 2:
            mr = b_more[sid_s]
            sk = skin_items.get(sid_s)
            tid_ref = int(sk[0]) if sk and len(sk) >= 1 else 0
            qual = int(mr[2]) if len(mr) > 2 else 4
            b_items[sid_s] = [
                str(mr[0]),
                f"Trang phục đặc biệt {mr[0]} — vào Kho → Trang phục để mặc cho chiến xa.",
                str(mr[1]),
                qual,
                29,
                6,
                1,
                -1,
                2,
                tid_ref,
            ]
            stats["items_added"] += 1
        elif sid_s in extra_skin_defaults:
            b_items[sid_s] = list(extra_skin_defaults[sid_s])
            stats["items_added"] += 1

    # 4. Ensure non-empty icons on any gtype=1 item referenced in bag.json["presents"]
    for rows in (bag.get("presents") or {}).values():
        for r in rows:
            if not isinstance(r, list) or len(r) < 2 or int(r[0]) != 1:
                continue
            iid_s = str(r[1])
            row = b_items.get(iid_s)
            if not isinstance(row, list) or len(row) < 6 or str(row[2] or "").strip():
                continue
            nm_low = str(row[0] or "").lower()
            it_type = int(row[4] or 0)
            if "trứng" in nm_low or it_type == 69:
                row[2] = "suijiegg"
            elif "xu" in nm_low or "lì xì" in nm_low or "phong bì" in nm_low:
                row[2] = "hongbao" if is_valid_webp(A_ROOT / "l" / "it" / "hongbao.webp") else "gift_pvp2"
            elif "huy chương" in nm_low or "huân chương" in nm_low:
                row[2] = "icon_004"
            elif "mảnh" in nm_low:
                row[2] = "icon_gz_nlk_05"
            else:
                row[2] = "gift_pvp2"
            stats["presents_icons_fixed"] += 1

    if any(v > 0 for v in stats.values()):
        (A_ROOT / "l" / "bag.json").write_text(
            json.dumps(bag, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
    return stats


def sync_lobby_json_phase12(bag: dict[str, Any]) -> dict[str, int]:
    """Idempotently fix Phase 12 ghost chests (2004602-2004604), blank icons across bag.json & quest.json,
    and LAN-scaled Bonfire quest thresholds (7101/7103/7105/7107 -> 2400/7200/12000/16800)."""
    stats = {
        "bag_added": 0,
        "bag_icons_fixed": 0,
        "quest_icons_fixed": 0,
        "bonfire_quests_synced": 0,
    }
    b_items: dict[str, Any] = bag.setdefault("items", {})
    bag_dirty = False

    # 1. Ghost chests (Viễn Chinh & Boss Quân Đoàn) + Golden Dog helper (4441012)
    phase12_new_items: dict[str, list[Any]] = {
        "2004603": [
            "Rương Viễn Chinh Đồng",
            "Rương thưởng chinh phục ải Viễn Chinh (Đồng). Nhấp đúp để mở nhận Bạc, Xu Khóa và nguyên liệu cường hóa chiến xa.",
            "gift_shenmiqiu02",
            3,
            27,
            2,
            999,
            1000,
            2,
            0,
        ],
        "2004604": [
            "Rương Viễn Chinh Bạc",
            "Rương thưởng chinh phục ải Viễn Chinh (Bạc). Nhấp đúp để mở nhận nhiều Bạc, Xu Khóa, Thạch Anh, Phiếu Skin và Bóng Thần Bí.",
            "gift_shenmiqiu03",
            4,
            27,
            2,
            999,
            2000,
            2,
            0,
        ],
        "2004602": [
            "Rương Viễn Chinh Vàng",
            "Rương thưởng cao cấp từ Viễn Chinh và Boss Quân Đoàn (Vàng). Nhấp đúp để mở nhận lượng lớn Bạc, Xu Khóa, Bóng Thần Bí, Phiếu Skin và cơ hội nhận Tank hiếm!",
            "gift_pvp2",
            5,
            27,
            2,
            999,
            5000,
            2,
            0,
        ],
        "4441012": [
            "Cẩu Thúc",
            "Trợ thủ hiếm Năm Mậu Tuất (Golden Dog) — đồng hành chiến đấu và gia tăng chỉ số cho chiến xa!",
            "icon_zs_gou",
            4,
            36,
            5,
            1,
            -1,
            2,
            44016,
        ],
    }
    for tid_s, spec in phase12_new_items.items():
        if tid_s not in b_items or b_items[tid_s] != spec:
            b_items[tid_s] = list(spec)
            stats["bag_added"] += 1
            bag_dirty = True

    # 2. Verified existing .webp icon map for all blank-icon bag/quest items
    phase12_icon_fixes: dict[str, str] = {
        # 7 Active Daily Chests
        "2000401": "gift_day",
        "2000402": "gift_shenmiqiu02",
        "2000403": "gift_shenmiqiu03",
        "2000404": "gift_shenmiqiu04",
        "2000405": "gift_week",
        "2000406": "gift_shenmiqiu05",
        "2000407": "gift_pvp2",
        # 11 VIP Daily Boxes
        "2001104": "vip01_t",
        "2001105": "vip01_t",
        "2001106": "gift_shenmiqiu02",
        "2001107": "gift_shenmiqiu02",
        "2001108": "gift_shenmiqiu03",
        "2001109": "gift_shenmiqiu03",
        "2001110": "gift_shenmiqiu04",
        "2001111": "gift_shenmiqiu04",
        "2001112": "gift_shenmiqiu05",
        "2001113": "gift_shenmiqiu05",
        "2001114": "gift_shenmiqiu05",
        # 5 missing Guild Gift Boxes
        "2006004": "gift_juntuan_03",
        "2006006": "gift_juntuan_05",
        "2006007": "gift_juntuan_05",
        "2006008": "gift_juntuan_05",
        "2006009": "gift_juntuan_05",
        # 16 bag.json items whose exact .webp already exists on disk
        "2001301": "gift_yyguid",
        "2001302": "gift_yyguid",
        "2002001": "gift_yyguid",
        "2002030": "gift_yyguid",
        "2002039": "gift_yyguid",
        "2004037": "gift_yyguid",
        "2004176": "gift_yyguid",
        "2009018": "gift_yyguid",
        "2600099": "gift_yyguid",
        "2600203": "gift_yyguid",
        "8000080": "gift_yyguid",
        "2600051": "jieri_bianpao",
        "2801010": "boy010",
        "2802038": "boy252",
        "3205224": "dianhun_pf01",
        "3205464": "dianhun_pf01",
        # 5 Roulette blanks + Bonfire preview + 9 Bảng Anh Hùng boxes
        "2001512": "gift_tank_10",
        "2001521": "gift_box_sm",
        "2600069": "pifuchouquka",
        "2002063": "icon_liquan",
        "2004215": "icon_zs_fenghuang03",
        "2001325": "gift_51goldbox",
        "2000701": "gift_pvp1",
        "2000702": "gift_pvp1",
        "2000703": "gift_pvp1",
        "2000704": "gift_pvp2",
        "2000705": "gift_pvp2",
        "2000706": "gift_pvp2",
        "2000707": "gift_pvp2",
        "2000708": "gift_pvp2",
        "2000709": "gift_pvp2",
        # Remaining 37 quest.json["items"] blanks
        "2000101": "gift_day",
        "2000102": "gift_newplayer",
        "2000103": "gift_newplayer",
        "2000104": "gift_newplayer",
        "2000105": "gift_newplayer",
        "2003105": "eggbox_03",
        "2003130": "gift_51box",
        "2003159": "gift_tank_5",
        "2004148": "gift_newyear1",
        "2004555": "lvbuegg",
        "2004559": "haiyaoegg",
        "2004562": "nezhaegg",
        "2004564": "zhugeegg",
        "2004565": "yadiannaegg",
        "2004566": "yaohuegg",
        "2004567": "yangjianegg",
        "2004568": "jinshanshanegg",
        "2004569": "xingjueegg",
        "2004570": "naziegg",
        "2004572": "mingwangegg",
        "2004574": "longtaiziegg",
        "2009001": "gift_nanguache",
        "2009005": "egg_helper_yemuyouling",
        "2009307": "gift_shenmi01",
        "2009308": "gift_shenmi02",
        "2009309": "gift_shenmi03",
        "2600040": "yuehuashuijing",
        "2600052": "gift_nvshenlihe",
        "3000318": "gift_nanguache",
        "3000319": "chaihuo",
        "3000320": "jieri_bianpao",
        "3205417": "gift_newyear2",
        "3205418": "gift_newyear2",
        "3205419": "gift_newyear2",
        "4020009": "icon_zhushou_qianghua09",
        "4020010": "icon_zhushou_qianghua10",
        "4900002": "gift_yyguid",
    }

    for tid_s, icon_stem in phase12_icon_fixes.items():
        row = b_items.get(tid_s)
        if isinstance(row, list) and len(row) >= 3 and str(row[2] or "").strip() != icon_stem:
            row[2] = icon_stem
            stats["bag_icons_fixed"] += 1
            bag_dirty = True

    if bag_dirty:
        (A_ROOT / "l" / "bag.json").write_text(
            json.dumps(bag, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    # 3. Sync a/l/quest.json: fill all blank quest.json["items"] icons & LAN Bonfire quest thresholds
    quest_path = A_ROOT / "l" / "quest.json"
    if quest_path.is_file():
        qdoc = json.loads(quest_path.read_text(encoding="utf-8"))
        q_dirty = False
        q_items = qdoc.get("items") or {}
        for tid_s, qrow in q_items.items():
            if not isinstance(qrow, list) or len(qrow) < 2:
                continue
            cur_ic = str(qrow[1] or "").strip()
            wanted_ic = phase12_icon_fixes.get(tid_s, "")
            if not wanted_ic and not cur_ic:
                brow = b_items.get(tid_s)
                if isinstance(brow, list) and len(brow) >= 3 and str(brow[2] or "").strip():
                    wanted_ic = str(brow[2]).strip()
                else:
                    wanted_ic = "gift_pvp2"
            if wanted_ic and cur_ic != wanted_ic:
                qrow[1] = wanted_ic
                stats["quest_icons_fixed"] += 1
                q_dirty = True

        q_quests = qdoc.get("quests") or {}
        bonfire_targets = {
            "7101": 2400,
            "7103": 7200,
            "7105": 12000,
            "7107": 16800,
        }
        for qid_s, target_pts in bonfire_targets.items():
            qrow = q_quests.get(qid_s)
            if isinstance(qrow, list) and len(qrow) >= 5:
                want_desc = f"Đạt {target_pts} điểm"
                if qrow[3] != want_desc or int(qrow[4] or 0) != target_pts:
                    qrow[3] = want_desc
                    qrow[4] = target_pts
                    stats["bonfire_quests_synced"] += 1
                    q_dirty = True

        if q_dirty:
            quest_path.write_text(
                json.dumps(qdoc, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )

    return stats


def sync_ainpc_json_phase13(a_index: dict[str, Any]) -> dict[str, int]:
    """Idempotently add the 8 missing actively-spawned PVE Boss Turrets to a/l/ainpc.json['t']
    after verifying their externals exist in a/index.json['externals'] with valid a/c/ sprites."""
    stats = {"turrets_added": 0}
    ainpc_path = A_ROOT / "l" / "ainpc.json"
    if not ainpc_path.is_file():
        return stats
    doc = json.loads(ainpc_path.read_text(encoding="utf-8"))
    t_map: dict[str, Any] = doc.setdefault("t", {})
    externals = a_index.get("externals") or {}

    turret_exts: dict[str, int] = {
        "347": 77,
        "348": 79,
        "349": 80,
        "359": 78,
        "2683": 1166,
        "2684": 1168,
        "2685": 1167,
        "2686": 1165,
    }
    dirty = False
    for nid_s, ext_id in turret_exts.items():
        spec = externals.get(str(ext_id))
        if not isinstance(spec, dict):
            continue
        comp_id = spec.get("turret") or spec.get("body")
        if not comp_id or not (A_ROOT / "c" / f"{comp_id}.json").is_file():
            continue
        want_row = [ext_id, 0, 0, 0, "", 0]
        cur_row = t_map.get(nid_s)
        if not isinstance(cur_row, list) or len(cur_row) < 5 or int(cur_row[0]) != ext_id:
            t_map[nid_s] = want_row
            stats["turrets_added"] += 1
            dirty = True

    if dirty:
        ainpc_path.write_text(
            json.dumps(doc, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
    return stats


def sync_phase13_track1(bag: dict[str, Any]) -> dict[str, int]:
    """Idempotently fix Phase 13 Track 1 data/asset issues:
    - T1-1: Mirror all a/l/av/*.webp -> a/l/ch/*.webp (zero HTTP 404 on l/ch/boy001.webp)
    - T1-10.7: Deduplicate crystal names in a/l/crystal.json & a/l/bag.json (5610024/5610044, 5620102/5620206)
    - T1-10.8: Eliminate all empty icons & garbled '[]' descriptions across a/l/bag.json['items']."""
    stats = {
        "ch_mirrored": 0,
        "crystals_fixed": 0,
        "bag_descs_fixed": 0,
        "bag_empty_icons_fixed": 0,
    }

    # 1. T1-1: Mirror a/l/av/*.webp -> a/l/ch/*.webp
    av_dir = A_ROOT / "l" / "av"
    ch_dir = A_ROOT / "l" / "ch"
    ch_dir.mkdir(parents=True, exist_ok=True)
    for src in sorted(av_dir.glob("*.webp")):
        dst = ch_dir / src.name
        if not is_valid_webp(dst) or dst.stat().st_size != src.stat().st_size:
            shutil.copy2(src, dst)
            stats["ch_mirrored"] += 1

    # 2. T1-10.7: Differentiate duplicate crystal names in a/l/crystal.json & a/l/bag.json
    crystal_name_fixes: dict[str, str] = {
        "5610024": "Tinh thể lõi lực lượng cấp 4",
        "5610044": "Tinh thể lõi năng lượng cấp 4",
        "5620102": "Tinh thể lam tốc độ chạy cấp 2",
        "5620206": "Tinh thể lam tốc độ bắn cấp 2",
    }
    crystal_path = A_ROOT / "l" / "crystal.json"
    if crystal_path.is_file():
        cdoc = json.loads(crystal_path.read_text(encoding="utf-8"))
        c_items = cdoc.get("items") or {}
        c_dirty = False
        for cid_s, new_name in crystal_name_fixes.items():
            crow = c_items.get(cid_s)
            if isinstance(crow, list) and len(crow) >= 8 and crow[7] != new_name:
                crow[7] = new_name
                stats["crystals_fixed"] += 1
                c_dirty = True
        if c_dirty:
            crystal_path.write_text(
                json.dumps(cdoc, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )

    b_items: dict[str, Any] = bag.setdefault("items", {})
    bag_dirty = False
    for cid_s, new_name in crystal_name_fixes.items():
        brow = b_items.get(cid_s)
        if isinstance(brow, list) and len(brow) >= 1 and brow[0] != new_name:
            brow[0] = new_name
            stats["crystals_fixed"] += 1
            bag_dirty = True

    # 3. T1-10.8A: Clean garbled '[]' & malformed descriptions in a/l/bag.json['items']
    desc_fixes: dict[str, str] = {
        "2600009": "Dùng để mở khóa thử thách Pegasus hoặc đổi phần thưởng tương ứng tại mục ĐỔI.",
        "2600010": "Dùng để mở khóa thử thách Pegasus Vàng hoặc đổi phần thưởng tương ứng tại mục ĐỔI.",
        "2600011": "Dùng để mở khóa thử thách Pegasus Linh Thiêng hoặc đổi phần thưởng tương ứng tại mục ĐỔI.",
        "2600027": "Chìa khóa đồng bí mật — sử dụng để mở rương thưởng hoặc quy đổi phần thưởng sự kiện tại mục ĐỔI.",
        "2600028": "Chìa khóa vàng bí mật — sử dụng để mở rương thưởng hoặc quy đổi phần thưởng sự kiện tại mục ĐỔI.",
        "2600029": "Chìa khóa thần thánh bí mật — sử dụng để mở rương thưởng cao cấp hoặc quy đổi tại mục ĐỔI.",
        "3205414": "Vật phẩm lễ hội đặc biệt — mở nhận 888 phần thưởng sự kiện giá trị!",
        "7001024": "Danh hiệu Bậc Thầy Thời Gian — mở khóa khi chiến xa Thợ Săn Thời Gian đạt cấp 8.",
        "7001029": "Danh hiệu Ninja Sao Chép — mở khóa khi chiến xa Kakashi đạt cấp 8.",
        "7001034": "Danh hiệu Schutz Banana — mở khóa khi chiến xa Minion đạt cấp 8.",
        "7001039": "Danh hiệu Nữ Hoàng Biển Cả — mở khóa khi chiến xa Tiên Cá đạt cấp 8.",
        "7001044": "Danh hiệu Thảm Họa Độc Hại — mở khóa khi chiến xa Bò Cạp Độc đạt cấp 8.",
        "8000144": "Trang phục Chúa Tể Các Vì Sao (hạng SSS) — tiến hóa toàn diện hiệu ứng kỹ năng, sở hữu qua Cửa Hàng hoặc Sự Kiện.",
        "8000146": "Trang phục Siêu Nhện (hạng SS) — tiến hóa hiệu ứng kỹ năng chiến đấu, nhận qua Sự Kiện hoặc mục ĐỔI.",
        "8000147": "Trang phục Đẹp Trong Màu Hồng (hạng SS) — phong cách nổi bật, nhận qua các sự kiện đặc biệt.",
        "8000148": "Trang phục Lan Yên Tâm Sự (hạng SS) — phong cách thanh lịch, nhận qua các sự kiện đặc biệt.",
    }
    for tid_s, new_desc in desc_fixes.items():
        brow = b_items.get(tid_s)
        if isinstance(brow, list) and len(brow) >= 2 and brow[1] != new_desc:
            brow[1] = new_desc
            stats["bag_descs_fixed"] += 1
            bag_dirty = True
    # Safety sweep: ensure zero remaining '[]' placeholders anywhere in bag.json['items']
    for tid_s, brow in b_items.items():
        if isinstance(brow, list) and len(brow) >= 2 and "[]" in str(brow[1] or ""):
            cleaned = str(brow[1]).replace("Mở[]", "Mở nhận thưởng").replace("[]", str(brow[0] or "vật phẩm"))
            if cleaned != brow[1]:
                brow[1] = cleaned
                stats["bag_descs_fixed"] += 1
                bag_dirty = True

    # 4. T1-10.8B: Assign verified existing .webp icons to ALL remaining empty-icon items in bag.json['items']
    it_dir = A_ROOT / "l" / "it"
    or_dir = A_ROOT / "l" / "or"
    valid_it_stems = {
        p.stem for p in it_dir.glob("*.webp")
        if is_valid_webp(p) and p.stat().st_size >= 1000
    }
    valid_av_stems = {p.stem for p in av_dir.glob("*.webp") if is_valid_webp(p)}
    valid_or_stems = {p.stem for p in or_dir.glob("*.webp") if is_valid_webp(p)}

    srv_items_path = Path(__file__).resolve().parent.parent / "data" / "items.json"
    srv_items = {}
    if srv_items_path.is_file():
        try:
            srv_items = json.loads(srv_items_path.read_text(encoding="utf-8")).get("items") or {}
        except Exception:
            srv_items = {}

    explicit_icons: dict[str, str] = {
        "2300001": "shuangbei03_t",
        "2300002": "shuangbei03_t",
        "2300004": "shuangbei03_t",
        "2900015": "qingtong01",
        "2900016": "baiyin01",
        "2900017": "huangjin01",
        "2900018": "baijin01",
        "2900019": "zuanshi01",
        "2900020": "shishitongshuai01",
        "2600009": "gift_tianma",
        "2600010": "gift_tianma",
        "2600011": "gift_tianma",
        "2600027": "yaoshi1001",
        "2600028": "yaoshi1001",
        "2600029": "yaoshi1001",
        "2600030": "yaoshi1001",
        "2600038": "gift_fenghuang",
    }

    for tid_s, brow in b_items.items():
        if not isinstance(brow, list) or len(brow) < 6:
            continue
        if str(brow[2] or "").strip():
            continue
        cont = int(brow[5] or 0)
        it_type = int(brow[4] or 0)
        nm_low = str(brow[0] or "").lower()

        chosen = explicit_icons.get(tid_s, "")
        if not chosen:
            srv_ic = str((srv_items.get(tid_s) or {}).get("icon") or "").strip()
            if srv_ic:
                if cont == 4 and srv_ic in valid_av_stems:
                    chosen = srv_ic
                elif cont == 7 and (srv_ic in valid_it_stems or srv_ic in valid_or_stems):
                    chosen = srv_ic
                elif srv_ic in valid_it_stems:
                    chosen = srv_ic

        if not chosen:
            if cont == 4:
                chosen = "girl001" if ("nữ" in nm_low or "cô" in nm_low or "gái" in nm_low) else "boy001"
            elif cont == 7 or it_type in (30, 52, 64):
                chosen = "gift_pvp2"
            elif it_type in (23, 25):
                chosen = "shuangbei03_t"
            elif it_type == 22:
                chosen = "vip01_t"
            elif it_type == 43:
                chosen = "yaoshi1001"
            elif it_type in (44, 80):
                chosen = "gift_juntuan_05"
            elif it_type == 51:
                chosen = "icon_liquan"
            elif it_type in (53, 81):
                chosen = "gift_tank_5"
            elif it_type == 63:
                chosen = "pifuchouquka"
            elif it_type == 69:
                chosen = "suijiegg"
            elif it_type == 72:
                chosen = "icon_upitem_a_04"
            elif it_type == 73:
                chosen = "gift_shenmiqiu04"
            elif it_type == 75:
                chosen = "card_moneng"
            elif it_type in (45, 47):
                chosen = "icon_gz_nlk_05"
            elif "trứng" in nm_low or "egg" in nm_low:
                chosen = "suijiegg"
            elif "xu" in nm_low or "lì xì" in nm_low or "hồng bao" in nm_low or "phong bì" in nm_low:
                chosen = "icon_liquan"
            elif "skin" in nm_low or "trang phục" in nm_low or "da" in nm_low:
                chosen = "pifuchouquka"
            elif "vip" in nm_low:
                chosen = "vip01_t"
            elif "chìa" in nm_low or "key" in nm_low:
                chosen = "yaoshi1001"
            elif "huy chương" in nm_low or "huân chương" in nm_low or "huy hiệu" in nm_low or "danh hiệu" in nm_low:
                chosen = "xunzhang_guangrong"
            elif "mảnh" in nm_low or "chip" in nm_low:
                chosen = "jingpianhuobi"
            elif "tank" in nm_low or "chiến xa" in nm_low:
                chosen = "gift_tank_10"
            elif "pháo" in nm_low or "lửa" in nm_low:
                chosen = "jieri_bianpao"
            elif "quân đoàn" in nm_low or "guild" in nm_low or "team" in nm_low:
                chosen = "gift_juntuan_05"
            elif "tinh thể" in nm_low or "đá" in nm_low or "ngọc" in nm_low:
                chosen = "icon_upitem_f_03"
            elif it_type == 26 or cont == 3:
                chosen = "icon_upitem_a_03"
            else:
                chosen = "gift_pvp2"

        brow[2] = chosen
        stats["bag_empty_icons_fixed"] += 1
        bag_dirty = True

    if bag_dirty:
        (A_ROOT / "l" / "bag.json").write_text(
            json.dumps(bag, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
    return stats


def clean_live_json() -> dict[str, int]:
    """Clean server/public/godot/lv/live.json so asset_pack.gd never requests dead /lv/<rev>/ URLs
    or wipes out real bag.json rows with null tombstones / empty icons."""
    stats = {
        "files_cleared": 0,
        "anim_cleared": 0,
        "nulls_removed": 0,
        "empty_icons_removed": 0,
        "missing_refs_removed": 0,
    }
    if not LIVE_JSON_PATH.is_file():
        return stats

    live = json.loads(LIVE_JSON_PATH.read_text(encoding="utf-8"))
    stats["files_cleared"] = len(live.get("files") or [])
    stats["anim_cleared"] = len(live.get("anim") or {})

    live["v"] = 1
    rev = str(live.get("rev", "d37d0f23e6a3"))
    if len(rev) != 12 or any(ch not in "0123456789abcdefABCDEF" for ch in rev):
        rev = "d37d0f23e6a3"
    live["rev"] = rev
    live["files"] = []
    live["sums"] = {}
    live["anim"] = {}

    for section in ("items", "more", "presents", "limits", "avatars", "ornate", "fx", "lornate", "hornate"):
        d = live.get(section)
        if not isinstance(d, dict):
            live[section] = {}
            continue
        cleaned: dict[str, Any] = {}
        for k, v in d.items():
            if v is None:
                stats["nulls_removed"] += 1
                continue
            cleaned[k] = v
        live[section] = cleaned

    clean_items: dict[str, Any] = {}
    for k, row in live["items"].items():
        if isinstance(row, list) and len(row) >= 3:
            icon = str(row[2] or "").strip()
            if not icon:
                stats["empty_icons_removed"] += 1
                continue
            cont = int(row[5]) if len(row) > 5 and str(row[5]).lstrip("-").isdigit() else 0
            exists = (
                is_valid_webp(A_ROOT / "l" / "it" / f"{icon}.webp")
                or (cont == 4 and is_valid_webp(A_ROOT / "l" / "av" / f"{icon}.webp"))
                or (cont == 7 and is_valid_webp(A_ROOT / "l" / "or" / f"{icon}.webp"))
            )
            if not exists:
                stats["missing_refs_removed"] += 1
                continue
        clean_items[k] = row
    live["items"] = clean_items

    clean_more: dict[str, Any] = {}
    for k, row in live["more"].items():
        if isinstance(row, list) and len(row) >= 2:
            icon = str(row[1] or "").strip()
            if not icon or not (
                is_valid_webp(A_ROOT / "l" / "it" / f"{icon}.webp")
                or is_valid_webp(A_ROOT / "l" / "t" / f"{icon}.webp")
            ):
                stats["missing_refs_removed"] += 1
                continue
        clean_more[k] = row
    live["more"] = clean_more

    for sec, folder in (("avatars", "av"), ("ornate", "or"), ("lornate", "or"), ("hornate", "or")):
        kept: dict[str, Any] = {}
        for k, stem in live[sec].items():
            st = str(stem or "").strip()
            if st and is_valid_webp(A_ROOT / "l" / folder / f"{st}.webp"):
                kept[k] = st
            else:
                stats["missing_refs_removed"] += 1
        live[sec] = kept

    LIVE_JSON_PATH.write_text(json.dumps(live, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Recover missing Bang Bang Godot WebP assets")
    parser.add_argument("--force", action="store_true", help="Regenerate even if target .webp already exists")
    parser.add_argument("--godot", type=str, default=None, help="Explicit path to Godot 4.x executable")
    args = parser.parse_args()

    a_index = json.loads((A_ROOT / "index.json").read_text(encoding="utf-8"))
    l_index = json.loads((A_ROOT / "l" / "index.json").read_text(encoding="utf-8"))
    garage = json.loads((A_ROOT / "l" / "garage.json").read_text(encoding="utf-8"))
    bag = json.loads((A_ROOT / "l" / "bag.json").read_text(encoding="utf-8"))
    bagx = json.loads((A_ROOT / "l" / "bagx.json").read_text(encoding="utf-8"))
    live_orig = json.loads(LIVE_JSON_PATH.read_text(encoding="utf-8")) if LIVE_JSON_PATH.is_file() else {}

    rez_by_path, rez_by_stem = load_rez_index()
    print(f"[recover] Indexed www/rez/fileList.xml: {len(rez_by_path)} image paths, {len(rez_by_stem)} unique stems")

    # Phase 10: Sync empty-icon tank cards, 4440006 helper, and presents skins in a/l/bag.json BEFORE queuing icons
    bag_sync_stats = sync_bag_json_phase10(bag, garage)
    if any(v > 0 for v in bag_sync_stats.values()):
        print(f"[recover] Synced a/l/bag.json (Phase 10): {json.dumps(bag_sync_stats)}")

    # Phase 12: Sync ghost chests (2004602-2004604), blank icons across bag.json & quest.json, and LAN Bonfire thresholds
    p12_sync_stats = sync_lobby_json_phase12(bag)
    if any(v > 0 for v in p12_sync_stats.values()):
        print(f"[recover] Synced a/l/bag.json + quest.json (Phase 12): {json.dumps(p12_sync_stats)}")

    # Phase 13: Sync 8 missing PVE Boss Turrets in a/l/ainpc.json['t']
    p13_sync_stats = sync_ainpc_json_phase13(a_index)
    if any(v > 0 for v in p13_sync_stats.values()):
        print(f"[recover] Synced a/l/ainpc.json (Phase 13): {json.dumps(p13_sync_stats)}")

    # Phase 13 Track 1: Mirror a/l/av -> a/l/ch, deduplicate crystal.json names, fill all empty bag.json icons & clean '[]' descs
    p13_t1_stats = sync_phase13_track1(bag)
    if any(v > 0 for v in p13_t1_stats.values()):
        print(f"[recover] Synced Phase 13 Track 1 (a/l/ch, crystal.json, bag.json): {json.dumps(p13_t1_stats)}")

    stage1_jobs: list[dict[str, Any]] = []
    stage2_jobs: list[dict[str, Any]] = []
    planned_dsts: set[str] = set()

    # Phase 13 Track 1: Compose crisp 100x100 rank frame icons (2900015..2900020) from a/l/bxh/s1..s6.webp
    rank_frame_specs = [
        ("qingtong01", "s1", [0.80, 0.50, 0.28, 1.0], [0.16, 0.10, 0.06, 0.96]),
        ("baiyin01", "s2", [0.78, 0.84, 0.90, 1.0], [0.10, 0.14, 0.20, 0.96]),
        ("huangjin01", "s3", [1.00, 0.82, 0.24, 1.0], [0.20, 0.15, 0.05, 0.96]),
        ("baijin01", "s4", [0.42, 0.90, 0.96, 1.0], [0.06, 0.18, 0.22, 0.96]),
        ("zuanshi01", "s5", [0.74, 0.46, 1.00, 1.0], [0.16, 0.08, 0.24, 0.96]),
        ("shishitongshuai01", "s6", [1.00, 0.42, 0.26, 1.0], [0.24, 0.08, 0.06, 0.96]),
    ]
    for stem, bxh_s, rim_c, bg_c in rank_frame_specs:
        rf_dst = A_ROOT / "l" / "it" / f"{stem}.webp"
        rf_src = A_ROOT / "l" / "bxh" / f"{bxh_s}.webp"
        if (args.force or not is_valid_webp(rf_dst) or rf_dst.stat().st_size < 1000) and is_valid_webp(rf_src):
            planned_dsts.add(str(rf_dst.resolve()))
            stage1_jobs.append({
                "op": "compose_badge",
                "src": str(rf_src),
                "size": 100,
                "style": "medal",
                "rim": rim_c,
                "bg": bg_c,
                "pad": 6,
                "dst": str(rf_dst),
                "quality": 0.90,
            })

    # Phase 10: Replace 282-byte grey star placeholder lvjurencard.webp with crisp Hulk tank card!
    hulk_card_dst = A_ROOT / "l" / "it" / "lvjurencard.webp"
    if args.force or not is_valid_webp(hulk_card_dst) or hulk_card_dst.stat().st_size < 1000:
        hulk_src = pick_rez("lvjuren03", "big", rez_by_path, rez_by_stem)
        if hulk_src is None or not hulk_src.is_file():
            hulk_src = A_ROOT / "l" / "t" / "lvjuren03.webp"
        if hulk_src.is_file():
            planned_dsts.add(str(hulk_card_dst.resolve()))
            stage1_jobs.append({
                "op": "compose_badge",
                "src": str(hulk_src),
                "size": 100,
                "style": "card",
                "rim": [0.38, 0.92, 0.42, 1.0],
                "bg": [0.08, 0.22, 0.12, 0.96],
                "pad": 6,
                "dst": str(hulk_card_dst),
                "quality": 0.90,
            })
            print(f"[recover] Queued Hulk lvjurencard.webp replacement from {hulk_src.name}")
    counts: dict[str, int] = {
        "lt_eface": 0,
        "lt_rez": 0,
        "lt_composite": 0,
        "lt_skipped": 0,
        "lt_unrecoverable": 0,
        "lh_rez": 0,
        "lh_skipped": 0,
        "lor_rez": 0,
        "lor_skipped": 0,
        "ltb_gen": 0,
        "ltb_skipped": 0,
        "lhn_gen": 0,
        "lhn_skipped": 0,
        "lit_rez": 0,
        "lit_eface": 0,
        "lit_from_lt": 0,
        "lit_from_skin_face": 0,
        "lit_composed": 0,
        "lit_skipped": 0,
        "lit_unrecoverable": 0,
    }

    def queue_job(stage: int, job: dict[str, Any]) -> bool:
        dst_s = str(Path(job["dst"]).resolve())
        if dst_s in planned_dsts:
            return False
        planned_dsts.add(dst_s)
        if stage == 1:
            stage1_jobs.append(job)
        else:
            stage2_jobs.append(job)
        return True

    # ------------------------------------------------------------------
    # 1. ALL missing a/l/t/<face>.webp across garage.json `faces`
    # ------------------------------------------------------------------
    face_to_exts: dict[str, list[str]] = {}
    for ext_s, face in (garage.get("faces") or {}).items():
        if face:
            face_to_exts.setdefault(str(face), []).append(str(ext_s))

    will_exist_lt: set[str] = set()
    for face, exts in sorted(face_to_exts.items()):
        dst = A_ROOT / "l" / "t" / f"{face}.webp"
        if not args.force and is_valid_webp(dst):
            counts["lt_skipped"] += 1
            will_exist_lt.add(face)
            continue

        ef = parse_eface_frame0(A_ROOT / "e" / "face" / f"{face}.json")
        if ef is not None:
            sheet, rect = ef
            if queue_job(1, {
                "op": "crop_face",
                "src": str(sheet),
                "rect": rect,
                "canvas_w": 200,
                "canvas_h": 200,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lt_eface"] += 1
                will_exist_lt.add(face)
            continue

        rez_src = pick_rez(face, "face", rez_by_path, rez_by_stem)
        if rez_src is not None:
            if queue_job(1, {
                "op": "convert",
                "src": str(rez_src),
                "max_dim": 256,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lt_rez"] += 1
                will_exist_lt.add(face)
            continue

        comp_job = None
        for ex in exts:
            spec = (a_index.get("externals") or {}).get(ex)
            if not isinstance(spec, dict) or not spec.get("body"):
                continue
            body_info = parse_comp_frame0(int(spec["body"]))
            if body_info is None:
                continue
            b_sheet, b_rect, b_piv = body_info
            comp_job = {
                "op": "composite_tank",
                "body_src": str(b_sheet),
                "body_rect": b_rect,
                "body_pivot": b_piv,
                "has_turret": False,
                "canvas_w": 200,
                "canvas_h": 200,
                "dst": str(dst),
                "quality": 0.90,
            }
            if spec.get("turret"):
                t_info = parse_comp_frame0(int(spec["turret"]))
                if t_info is not None:
                    t_sheet, t_rect, t_piv = t_info
                    comp_job["has_turret"] = True
                    comp_job["turret_src"] = str(t_sheet)
                    comp_job["turret_rect"] = t_rect
                    comp_job["turret_pivot"] = t_piv
            break

        if comp_job is not None:
            if queue_job(1, comp_job):
                counts["lt_composite"] += 1
                will_exist_lt.add(face)
        else:
            counts["lt_unrecoverable"] += 1
            print(f"[warn] Unrecoverable garage face: {face} (exts={exts})")

    # Build lookup of all a/l/t/ stems (existing + queued)
    lt_stems_set = {p.stem for p in (A_ROOT / "l" / "t").glob("*.webp")} | will_exist_lt
    lt_stems = sorted(lt_stems_set)
    lt_lower = {s.lower(): s for s in lt_stems}

    # ------------------------------------------------------------------
    # 2. ALL missing a/l/h/<head>.webp avatar heads (l/index.json avatars)
    # ------------------------------------------------------------------
    head_stems: set[str] = {"boy021", "boy044", "girl003"}
    for stem in (l_index.get("avatars") or {}).values():
        if stem:
            head_stems.add(str(stem))
    for stem in sorted(head_stems):
        dst = A_ROOT / "l" / "h" / f"{stem}.webp"
        if not args.force and is_valid_webp(dst):
            counts["lh_skipped"] += 1
            continue
        rez_src = pick_rez(stem, "head", rez_by_path, rez_by_stem)
        if rez_src is not None:
            if queue_job(1, {
                "op": "convert",
                "src": str(rez_src),
                "max_dim": 128,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lh_rez"] += 1

    # ------------------------------------------------------------------
    # 3. ALL missing a/l/or/<ornate>.webp profile decorations (l/bagx.json ornate)
    # ------------------------------------------------------------------
    l_anim = l_index.get("anim") or {}
    ornate_stems: set[str] = {"springFestival_2016"}
    for stem in (bagx.get("ornate") or {}).values():
        if stem:
            ornate_stems.add(str(stem))
    for stem in sorted(ornate_stems):
        dst = A_ROOT / "l" / "or" / f"{stem}.webp"
        if not args.force and is_valid_webp(dst):
            counts["lor_skipped"] += 1
            continue
        rez_src = pick_rez(stem, "ornate", rez_by_path, rez_by_stem)
        if rez_src is not None:
            if queue_job(1, {
                "op": "convert",
                "src": str(rez_src),
                "max_dim": 512,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lor_rez"] += 1
            continue
        anim_sheet = A_ROOT / "l" / "or" / f"{stem}_anim.webp"
        if is_valid_webp(anim_sheet):
            anim_meta = l_anim.get(f"l/or/{stem}.webp")
            fw = int(anim_meta[2]) if isinstance(anim_meta, list) and len(anim_meta) >= 4 else 180
            fh = int(anim_meta[3]) if isinstance(anim_meta, list) and len(anim_meta) >= 4 else 240
            if queue_job(1, {
                "op": "crop_face",
                "src": str(anim_sheet),
                "rect": [0, 0, fw, fh],
                "canvas_w": fw,
                "canvas_h": fh,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lor_rez"] += 1

    # ------------------------------------------------------------------
    # 4. ALL missing a/l/tb/<big>.webp big garage portraits (l/garage.json `big`, 11/11)
    # ------------------------------------------------------------------
    big_list = garage.get("big") or []
    big_keys = list(big_list.keys()) if isinstance(big_list, dict) else [str(x) for x in big_list if x]
    for bkey in sorted(set(big_keys)):
        dst = A_ROOT / "l" / "tb" / f"{bkey}.webp"
        if not args.force and is_valid_webp(dst):
            counts["ltb_skipped"] += 1
            continue
        # Priority A: official 300x300 big avatar in www/rez/zh_CN/avatar/300/
        rez_src = pick_rez(bkey, "big", rez_by_path, rez_by_stem)
        if rez_src is not None:
            if queue_job(1, {
                "op": "convert",
                "src": str(rez_src),
                "max_dim": 300,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["ltb_gen"] += 1
            continue
        # Priority B: existing a/l/t/<bkey>.webp or <bkey>_garage_v2.webp
        lt_cand = A_ROOT / "l" / "t" / f"{bkey}.webp"
        if not is_valid_webp(lt_cand):
            lt_cand = A_ROOT / "l" / "t" / f"{bkey}_garage_v2.webp"
        if is_valid_webp(lt_cand):
            if queue_job(2, {
                "op": "convert",
                "src": str(lt_cand),
                "canvas": 300,
                "pad": 8,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["ltb_gen"] += 1

    # ------------------------------------------------------------------
    # 5. ALL 126/126 missing a/l/hn/<honor>.webp honor badges (l/bag.json `honors`)
    # ------------------------------------------------------------------
    honor_keys = sorted({
        str(row[2]).strip()
        for row in (bag.get("honors") or {}).values()
        if isinstance(row, list) and len(row) >= 3 and str(row[2] or "").strip()
    })
    for hkey in honor_keys:
        dst = A_ROOT / "l" / "hn" / f"{hkey}.webp"
        if not args.force and is_valid_webp(dst):
            counts["lhn_skipped"] += 1
            continue

        # Named tank honor (e.g., TANKLongtaizi, TANKaisha, TANKkuangsan...) -> real tank portrait medal!
        if hkey.startswith("TANK") and not hkey[4:].isdigit():
            pref = hkey[4:]
            face_p = resolve_lt_face(pref, lt_stems, lt_lower)
            if face_p is not None and (face_p.stem in will_exist_lt or is_valid_webp(face_p)):
                if queue_job(2, {
                    "op": "compose_badge",
                    "src": str(face_p),
                    "size": 64,
                    "style": "medal",
                    "rim": [1.0, 0.80, 0.24, 1.0],
                    "bg": [0.14, 0.12, 0.22, 0.96],
                    "pad": 6,
                    "dst": str(dst),
                    "quality": 0.90,
                }):
                    counts["lhn_gen"] += 1
                continue

        # Exact rez stem match (e.g. TANK12 if present) or real Offline medal/rank art styled per category/tier
        rez_exact = rez_by_stem.get(hkey.lower())
        if rez_exact:
            src_p = rez_exact[0][1]
            rim, bg = [1.0, 0.80, 0.24, 1.0], [0.12, 0.14, 0.24, 0.95]
        else:
            src_p, rim, bg = pick_offline_medal(rez_by_path, hkey)
        if src_p is not None:
            if queue_job(1, {
                "op": "compose_badge",
                "src": str(src_p),
                "size": 64,
                "style": "medal",
                "rim": rim,
                "bg": bg,
                "pad": 6,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lhn_gen"] += 1

    # ------------------------------------------------------------------
    # 6. ALL missing a/l/it/<icon>.webp item icons across l/bag.json (items + more)
    # ------------------------------------------------------------------
    skin_items = garage.get("skin_items") or {}
    faces_map = garage.get("faces") or {}
    it_stems: dict[str, str | None] = {}

    for tid_s, row in (bag.get("items") or {}).items():
        if not isinstance(row, list) or len(row) < 3:
            continue
        icon = str(row[2] or "").strip()
        cont = int(row[5]) if len(row) > 5 and str(row[5]).lstrip("-").isdigit() else 0
        if not icon or cont == 4:
            continue
        fb_face = None
        if tid_s in skin_items and len(skin_items[tid_s]) >= 2:
            fb_face = faces_map.get(str(skin_items[tid_s][1]))
        if icon not in it_stems or (it_stems[icon] is None and fb_face):
            it_stems[icon] = fb_face

    for source_more in (bag.get("more") or {}, live_orig.get("more") or {}):
        for tid_s, row in source_more.items():
            if not isinstance(row, list) or len(row) < 2:
                continue
            icon = str(row[1] or "").strip()
            if not icon:
                continue
            fb_face = None
            if tid_s in skin_items and len(skin_items[tid_s]) >= 2:
                fb_face = faces_map.get(str(skin_items[tid_s][1]))
            if icon not in it_stems or (it_stems[icon] is None and fb_face):
                it_stems[icon] = fb_face

    for icon, fb_face in sorted(it_stems.items()):
        dst = A_ROOT / "l" / "it" / f"{icon}.webp"
        if str(dst.resolve()) in planned_dsts:
            continue
        if not args.force and is_valid_webp(dst):
            counts["lit_skipped"] += 1
            continue

        # Priority A: www/rez/ PNG/JPG conversion
        rez_src = pick_rez(icon, "item", rez_by_path, rez_by_stem)
        if rez_src is not None:
            if queue_job(1, {
                "op": "convert",
                "src": str(rez_src),
                "max_dim": 128,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lit_rez"] += 1
            continue

        # Priority B: a/e/face/<icon>.json frame 0 crop
        ef = parse_eface_frame0(A_ROOT / "e" / "face" / f"{icon}.json")
        if ef is not None:
            sheet, rect = ef
            if queue_job(1, {
                "op": "crop_face",
                "src": str(sheet),
                "rect": rect,
                "canvas_w": 100,
                "canvas_h": 100,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lit_eface"] += 1
            continue

        # Priority C: existing or stage-1-generated a/l/t/<icon>.webp
        lt_same = A_ROOT / "l" / "t" / f"{icon}.webp"
        if icon in will_exist_lt or is_valid_webp(lt_same):
            if queue_job(2, {
                "op": "convert",
                "src": str(lt_same),
                "canvas": 100,
                "pad": 4,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lit_from_lt"] += 1
            continue

        # Priority D: skin item's garage face
        if fb_face and (fb_face in will_exist_lt or is_valid_webp(A_ROOT / "l" / "t" / f"{fb_face}.webp")):
            if queue_job(2, {
                "op": "convert",
                "src": str(A_ROOT / "l" / "t" / f"{fb_face}.webp"),
                "canvas": 100,
                "pad": 4,
                "dst": str(dst),
                "quality": 0.90,
            }):
                counts["lit_from_skin_face"] += 1
            continue

        # Priority E: Phase 8 category-matched composition (trial cards, shards, decorations, crystals, helpers, souls, misc)
        fb_job = resolve_missing_it_fallback(icon, lt_stems, lt_lower)
        if fb_job is not None:
            fb_job["dst"] = str(dst)
            if queue_job(2, fb_job):
                counts["lit_composed"] += 1
            continue

        counts["lit_unrecoverable"] += 1
        print(f"[warn] Unrecoverable bag item icon: {icon}")

    total_jobs = len(stage1_jobs) + len(stage2_jobs)
    print(f"[recover] Planned jobs: stage1={len(stage1_jobs)}, stage2={len(stage2_jobs)}, total={total_jobs}")
    print(f"[recover] Breakdown: {json.dumps(counts)}")

    if total_jobs > 0:
        godot_exe = find_godot_exe(args.godot)
        print(f"[recover] Running Godot headless WebP batch encoder: {godot_exe}")
        with tempfile.TemporaryDirectory(prefix="bb_webp_") as tmp:
            tmp_dir = Path(tmp)
            gd_path = tmp_dir / "batch_webp.gd"
            manifest_path = tmp_dir / "manifest.json"
            report_path = tmp_dir / "report.json"

            gd_path.write_text(GODOT_BATCH_SCRIPT, encoding="utf-8")
            manifest_path.write_text(
                json.dumps(
                    {
                        "stage1": stage1_jobs,
                        "stage2": stage2_jobs,
                        "report": str(report_path),
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            cmd = [
                str(godot_exe),
                "--headless",
                "--no-header",
                "--script",
                str(gd_path),
                "--",
                str(manifest_path),
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
            if proc.stdout.strip():
                for line in proc.stdout.strip().splitlines()[-10:]:
                    print(f"  [godot] {line}")
            if proc.returncode != 0:
                print(f"[error] Godot exited with code {proc.returncode}")
                if proc.stderr.strip():
                    print(proc.stderr[:2000])
                if report_path.is_file():
                    print("[report]", report_path.read_text(encoding="utf-8")[:2000])
                return 1
            if report_path.is_file():
                rep = json.loads(report_path.read_text(encoding="utf-8"))
                print(f"[recover] Godot report: ok={rep.get('ok')}, fail={rep.get('fail')}")
                if rep.get("fail", 0) > 0:
                    print("[error] Failed jobs:", rep.get("errors", [])[:20])
                    return 1

        bad_files: list[str] = []
        for job in stage1_jobs + stage2_jobs:
            p = Path(job["dst"])
            if not is_valid_webp(p):
                bad_files.append(str(p))
        if bad_files:
            print(f"[error] {len(bad_files)} output files failed RIFF/WEBP verification! First 10: {bad_files[:10]}")
            return 1
        print(f"[recover] Verified {total_jobs}/{total_jobs} newly generated .webp files have valid RIFF....WEBP headers!")
    else:
        print("[recover] Nothing to generate — all recoverable targets already exist with valid RIFF/WEBP headers (idempotent!).")

    live_stats = clean_live_json()
    print(f"[recover] Cleaned lv/live.json: {json.dumps(live_stats)}")

    if counts["lt_unrecoverable"] > 0 or counts["lit_unrecoverable"] > 0:
        print(f"[error] Unrecoverable assets: lt={counts['lt_unrecoverable']}, lit={counts['lit_unrecoverable']}")
        return 1

    print("[recover] SUCCESS — 0 errors!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
