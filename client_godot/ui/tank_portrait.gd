extends RefCounted













const BOX: float = 200.0
const BOTTOM: Vector2 = Vector2(100, 146)
const SURFACE: Vector2 = Vector2(100, 120)
const MASTER_ITEM: int = 7003002
const MASTER_LEVEL: int = 6
const FPS: float = 24.0
const SQRT3_2: float = 0.8660254037844386
const HEX_UNIT: PackedVector2Array = [
	Vector2(0.0, -1.0),
	Vector2(SQRT3_2, -0.5),
	Vector2(SQRT3_2, 0.5),
	Vector2(0.0, 1.0),
	Vector2(-SQRT3_2, 0.5),
	Vector2(-SQRT3_2, -0.5),
]
const CUT_CACHE_MAX: int = 1024
static var _meta_src: Variant = null
static var _meta_size: int = -1
static var _meta_cache: Dictionary = {}
static var _cut_cache: Dictionary = {}



static func halo_item(known: Dictionary, worn: int, level: int, extra: Dictionary = {}) -> int:
	if worn > 0 and (known.has(str(worn)) or extra.has(str(worn))):
		return worn
	return MASTER_ITEM if level >= MASTER_LEVEL and (known.has(str(MASTER_ITEM)) or extra.has(str(MASTER_ITEM))) else 0


static func level_fx_tier(level: int) -> int:
	if level < 11:
		return 0
	return 6 if level >= 36 else (5 if level >= 31 else (4 if level >= 26 else (3 if level >= 21 else (2 if level >= 16 else 1))))


static func level_fx(canvas: CanvasItem, pack, level: int, at: Vector2, wide: float, f: float, time: float) -> void :
	var tier: int = level_fx_tier(level)
	if pack == null or pack.state != "ready" or tier == 0:
		return
	var anim: Dictionary = pack.effect("ui/level_effect%d" % tier)
	if anim.is_empty():
		return
	var stage: Array = anim.data.get("stage", [80, 40])
	_layer(canvas, anim, at * f, wide / maxf(1.0, float(stage[0])) * f, time)


static func frame_at(count: int, time: float) -> int:
	return int(time * FPS) % maxi(1, count)









static func _face_meta(garage: Dictionary, face: String) -> Array:
	var gsize: int = garage.size()
	if not is_same(garage, _meta_src) or gsize != _meta_size:
		_meta_src = garage
		_meta_size = gsize
		_meta_cache.clear()
	if _meta_cache.has(face):
		return _meta_cache[face]
	var film: Array = movie(garage, face)
	var shrink: float = fit(film)
	var m_origin: Vector2 = movie_origin(film) if not film.is_empty() else Vector2.ZERO
	var edge: float = side(garage, face)
	var shift: Vector2 = skofs1_shift(film)
	var fkey: String = str(film[0]) if not film.is_empty() else ""
	var lt_path: String = "l/t/" + face + ".webp"
	var m_span: float = maxf(BOX, float(film[3])) * shrink if not film.is_empty() else edge
	var m_half: Vector2 = Vector2(float(film[1]), float(film[2])) * 0.5 if film.size() >= 3 else Vector2.ZERO
	var entry: Array = [film, shrink, m_origin, edge, shift, fkey, lt_path, m_span, m_half]
	_meta_cache[face] = entry
	return entry


static func draw(canvas: CanvasItem, pack, face: String, item: int, center: Vector2, zoom: float, time: float, folder: String = "l/t", fetch: bool = true, clip: Rect2 = Rect2(), grow: float = 1.0, still: Texture2D = null, mask: PackedVector2Array = PackedVector2Array()) -> bool:
	if pack == null or face.is_empty():
		return false
	var origin: Vector2 = center - Vector2(BOX, BOX) * 0.5 * zoom
	var keys: Array = pack.halo_ui(item) if item > 0 else []
	var ring: float = zoom * (float(keys[2]) if keys.size() > 2 else 1.0)
	if keys.size() >= 1 and not str(keys[0]).is_empty():
		_layer(canvas, pack.effect(str(keys[0])), origin + BOTTOM * zoom, ring, time, clip, mask)
	var meta: Array = _face_meta(pack.garage, face)
	var film: Array = meta[0]
	var fkey: String = str(meta[5])
	var part: Dictionary = {}
	if not fkey.is_empty() and still == null:
		part = pack.effect(fkey) if fetch else pack.effect_cached(fkey)
	var shrink: float = float(meta[1])
	if not part.is_empty():
		if shrink != 1.0:
			_layer(canvas, part, center - (meta[8] as Vector2) * zoom * shrink, zoom * shrink, time, clip, mask)
		else:
			_layer(canvas, part, origin + (meta[2] as Vector2) * zoom, zoom, time, clip, mask)
	else:
		var pic_path: String = str(meta[6]) if (not fkey.is_empty() or folder == "l/t") else ("%s/%s.webp" % [folder, face])
		var picture: Texture2D = still if still != null else pack.picture(pic_path)
		if picture != null:
			var span: float = float(meta[7]) if (not fkey.is_empty() or folder == "l/t") else BOX
			var spot: Rect2 = Rect2(origin + (Vector2(BOX - span, BOX - span) * 0.5 + (meta[4] as Vector2)) * zoom, Vector2(span, span) * zoom)
			if grow != 1.0:
				spot = Rect2(center + (spot.position - center) * grow, spot.size * grow)
			if not mask.is_empty():
				_cut(canvas, picture, spot, Rect2(Vector2.ZERO, picture.get_size()), clip, mask)
			elif not clip.has_area():
				canvas.draw_texture_rect(picture, spot, false)
			else:
				_cut(canvas, picture, spot, Rect2(Vector2.ZERO, picture.get_size()), clip)
		elif still == null and pack._qh1_fail.has(pic_path):
			return false
	if keys.size() >= 2 and not str(keys[1]).is_empty():
		_layer(canvas, pack.effect(str(keys[1])), origin + SURFACE * zoom, ring, time, clip, mask)
	return true


static func movie(garage: Dictionary, face: String) -> Array:
	var row: Variant = garage.get("swf", {}).get(face, [])
	return row if row is Array and row.size() >= 4 and not str(row[0]).is_empty() else []






const SSK8_FIT: Array[String] = ["face/abao_pf01", "face/dabai104", "face/douwa03_pf02", "face/eling_sss01", "face/gongfuxiongmao_pf02", 
	"face/haiyao_pf02", "face/jinmuyan_pf02", "face/lanpangzi_pf01", "face/libai_pf02", "face/liao_pf12", "face/nazi03", "face/sima03", 
	"face/sishen_pf11", "face/sishi_pf11", "face/wukongsss", "face/xingjue03", "face/zhaoyun_pf01", "face/zhaoyun_pf03", "face/zuozhu03"]
const SSK8_FIT_SET: Dictionary = {
	"face/abao_pf01": true, "face/dabai104": true, "face/douwa03_pf02": true, "face/eling_sss01": true,
	"face/gongfuxiongmao_pf02": true, "face/haiyao_pf02": true, "face/jinmuyan_pf02": true, "face/lanpangzi_pf01": true,
	"face/libai_pf02": true, "face/liao_pf12": true, "face/nazi03": true, "face/sima03": true,
	"face/sishen_pf11": true, "face/sishi_pf11": true, "face/wukongsss": true, "face/xingjue03": true,
	"face/zhaoyun_pf01": true, "face/zhaoyun_pf03": true, "face/zuozhu03": true,
}

static func fit(film: Array) -> float:
	if film.size() < 3:
		return 1.0
	var key: String = str(film[0])
	if not key.begins_with("face/300_") and not SSK8_FIT_SET.has(key):
		return 1.0
	return BOX / maxf(BOX, maxf(float(film[1]), float(film[2])))


static func movie_origin(film: Array) -> Vector2:
	return (Vector2(BOX, BOX) - Vector2(float(film[1]), float(film[2]))) * 0.5 + skofs1_shift(film)




const SKOFS1_SHIFT: Dictionary = {"face/cike_pf01": Vector2(-36, -29), "face/zhaoyun_pf05": Vector2(-33, -27), 
	"face/bika_pf03": Vector2(-42, -24), "face/jinshanshan03": Vector2(-37, -18), "face/jinshanshan_pf01": Vector2(-38, -14), 
	"face/gilgamesh_ss_portrait_v4": Vector2(-38, -14)}

static func skofs1_shift(film: Array) -> Vector2:
	if film.is_empty():
		return Vector2.ZERO
	var shift: Variant = SKOFS1_SHIFT.get(str(film[0]), Vector2.ZERO)
	return shift if shift is Vector2 else Vector2.ZERO


static func side(garage: Dictionary, face: String) -> float:
	return float(garage.get("sides", {}).get(face, BOX))



static func still_rect(film: Array, origin: Vector2, zoom: float, edge: float = BOX) -> Rect2:

	var span: float = maxf(BOX, float(film[3])) * fit(film) if not film.is_empty() else edge
	return Rect2(origin + (Vector2(BOX - span, BOX - span) * 0.5 + skofs1_shift(film)) * zoom, Vector2(span, span) * zoom)


static func hexagon(c: Vector2, r: float) -> PackedVector2Array:
	var points: PackedVector2Array = PackedVector2Array()
	points.resize(6)
	for i in range(6):
		points[i] = c + HEX_UNIT[i] * r
	return points



static func ring(canvas: CanvasItem, pack, item: int, at: Vector2, zoom: float, time: float, layers: int = 0) -> bool:
	var keys: Array = pack.halo_ui(item) if item > 0 else []
	if keys.is_empty():
		return false
	var scale: float = zoom * (float(keys[2]) if keys.size() > 2 else 1.0)
	if layers != 2 and not str(keys[0]).is_empty():
		_layer(canvas, pack.effect(str(keys[0])), at, scale, time)
	if layers != 1 and keys.size() >= 2 and not str(keys[1]).is_empty():
		_layer(canvas, pack.effect(str(keys[1])), at + (SURFACE - BOTTOM) * zoom, scale, time)
	return true


static func _clip_rect_poly(mask: PackedVector2Array, x0: float, y0: float, x1: float, y1: float) -> PackedVector2Array:
	var pts: Array[Vector2] = []
	pts.resize(mask.size())
	for i in range(mask.size()):
		pts[i] = mask[i]
	var nxt: Array[Vector2] = []
	# Left plane: x >= x0
	var n: int = pts.size()
	if n < 3:
		return PackedVector2Array()
	var a: Vector2 = pts[n - 1]
	var ia: bool = a.x >= x0
	for i in range(n):
		var b: Vector2 = pts[i]
		var ib: bool = b.x >= x0
		if ib:
			if not ia:
				nxt.append(a + (b - a) * ((x0 - a.x) / (b.x - a.x)))
			nxt.append(b)
		elif ia:
			nxt.append(a + (b - a) * ((x0 - a.x) / (b.x - a.x)))
		a = b
		ia = ib
	pts = nxt
	n = pts.size()
	if n < 3:
		return PackedVector2Array()
	# Right plane: x <= x1
	nxt = []
	a = pts[n - 1]
	ia = a.x <= x1
	for i in range(n):
		var b: Vector2 = pts[i]
		var ib: bool = b.x <= x1
		if ib:
			if not ia:
				nxt.append(a + (b - a) * ((x1 - a.x) / (b.x - a.x)))
			nxt.append(b)
		elif ia:
			nxt.append(a + (b - a) * ((x1 - a.x) / (b.x - a.x)))
		a = b
		ia = ib
	pts = nxt
	n = pts.size()
	if n < 3:
		return PackedVector2Array()
	# Top plane: y >= y0
	nxt = []
	a = pts[n - 1]
	ia = a.y >= y0
	for i in range(n):
		var b: Vector2 = pts[i]
		var ib: bool = b.y >= y0
		if ib:
			if not ia:
				nxt.append(a + (b - a) * ((y0 - a.y) / (b.y - a.y)))
			nxt.append(b)
		elif ia:
			nxt.append(a + (b - a) * ((y0 - a.y) / (b.y - a.y)))
		a = b
		ia = ib
	pts = nxt
	n = pts.size()
	if n < 3:
		return PackedVector2Array()
	# Bottom plane: y <= y1
	nxt = []
	a = pts[n - 1]
	ia = a.y <= y1
	for i in range(n):
		var b: Vector2 = pts[i]
		var ib: bool = b.y <= y1
		if ib:
			if not ia:
				nxt.append(a + (b - a) * ((y1 - a.y) / (b.y - a.y)))
			nxt.append(b)
		elif ia:
			nxt.append(a + (b - a) * ((y1 - a.y) / (b.y - a.y)))
		a = b
		ia = ib
	if nxt.size() < 3:
		return PackedVector2Array()
	var out: PackedVector2Array = PackedVector2Array()
	out.resize(nxt.size())
	for i in range(nxt.size()):
		out[i] = nxt[i]
	return out


static func _build_uvs(poly: PackedVector2Array, spot: Rect2, from: Rect2, page_size: Vector2) -> PackedVector2Array:
	var n: int = poly.size()
	var uvs: PackedVector2Array = PackedVector2Array()
	uvs.resize(n)
	var inv_x: float = from.size.x / (spot.size.x * page_size.x)
	var inv_y: float = from.size.y / (spot.size.y * page_size.y)
	var bx: float = from.position.x / page_size.x - spot.position.x * inv_x
	var by: float = from.position.y / page_size.y - spot.position.y * inv_y
	for i in range(n):
		var p: Vector2 = poly[i]
		uvs[i] = Vector2(bx + p.x * inv_x, by + p.y * inv_y)
	return uvs


static func _cut(canvas: CanvasItem, page: Texture2D, spot: Rect2, from: Rect2, clip: Rect2, mask: PackedVector2Array = PackedVector2Array()) -> void :
	if not mask.is_empty():
		if page == null or not spot.has_area():
			return
		var page_size: Vector2 = page.get_size()
		if page_size.x <= 0.0 or page_size.y <= 0.0:
			return
		var m_size: int = mask.size()
		var is_hex: bool = m_size == 6 and absf(mask[0].x - mask[3].x) < 0.05 and mask[0].y < mask[3].y and absf(mask[1].x - mask[2].x) < 0.05 and absf(mask[4].x - mask[5].x) < 0.05
		var m_min_x: float
		var m_min_y: float
		var m_max_x: float
		var m_max_y: float
		if is_hex:
			m_min_x = mask[4].x
			m_max_x = mask[1].x
			m_min_y = mask[0].y
			m_max_y = mask[3].y
		else:
			m_min_x = mask[0].x
			m_max_x = mask[0].x
			m_min_y = mask[0].y
			m_max_y = mask[0].y
			for i in range(1, m_size):
				var mp: Vector2 = mask[i]
				if mp.x < m_min_x:
					m_min_x = mp.x
				elif mp.x > m_max_x:
					m_max_x = mp.x
				if mp.y < m_min_y:
					m_min_y = mp.y
				elif mp.y > m_max_y:
					m_max_y = mp.y
		var sx0: float = spot.position.x
		var sy0: float = spot.position.y
		var sx1: float = sx0 + spot.size.x
		var sy1: float = sy0 + spot.size.y
		# Fast reject: disjoint AABBs
		if sx1 <= m_min_x or sx0 >= m_max_x or sy1 <= m_min_y or sy0 >= m_max_y:
			return
		# Fast path: spot strictly inside regular pointy-top hex -> GPU-batchable quad draw
		if is_hex:
			var cx: float = mask[0].x
			var cy: float = (m_min_y + m_max_y) * 0.5
			var rad: float = (m_max_y - m_min_y) * 0.5
			var lim: float = rad * SQRT3_2
			var mdx: float = maxf(absf(sx0 - cx), absf(sx1 - cx))
			var mdy: float = maxf(absf(sy0 - cy), absf(sy1 - cy))
			if mdx <= lim and 0.5 * mdx + SQRT3_2 * mdy <= lim:
				canvas.draw_texture_rect_region(page, spot, from)
				return
		var key: Array = [m_size, mask[0], mask[m_size >> 1], spot, from, page_size]
		var cached: Variant = _cut_cache.get(key)
		if cached is Array:
			var pair: Array = cached as Array
			if not pair.is_empty():
				canvas.draw_colored_polygon(pair[0], Color.WHITE, pair[1], page)
			return
		var poly: PackedVector2Array
		if sx0 <= m_min_x and sx1 >= m_max_x and sy0 <= m_min_y and sy1 >= m_max_y:
			poly = mask
		else:
			poly = _clip_rect_poly(mask, sx0, sy0, sx1, sy1)
		if _cut_cache.size() >= CUT_CACHE_MAX:
			_cut_cache.clear()
		if poly.size() < 3:
			_cut_cache[key] = []
			return
		var uvs: PackedVector2Array = _build_uvs(poly, spot, from, page_size)
		_cut_cache[key] = [poly, uvs]
		canvas.draw_colored_polygon(poly, Color.WHITE, uvs, page)
		return
	var shown: Rect2 = spot.intersection(clip)
	if page == null or not shown.has_area() or not spot.has_area():
		return
	var ratio: Vector2 = from.size / spot.size
	canvas.draw_texture_rect_region(page, shown, Rect2(from.position + (shown.position - spot.position) * ratio, shown.size * ratio))

static func _layer(canvas: CanvasItem, part: Dictionary, at: Vector2, zoom: float, time: float, clip: Rect2 = Rect2(), mask: PackedVector2Array = PackedVector2Array()) -> void :
	if part.is_empty():
		return
	var frames: Array = part.data.frames
	if frames.is_empty():
		return
	var frame: Dictionary = frames[frame_at(frames.size(), time)]
	var page_idx: int = int(frame.page)
	if page_idx < 0 or page_idx >= part.pages.size() or part.pages[page_idx] == null:
		return
	var pivot: Vector2 = Vector2(float(frame.pivot[0]), float(frame.pivot[1]))
	var rect: Rect2 = Rect2(float(frame.rect[0]), float(frame.rect[1]), float(frame.rect[2]), float(frame.rect[3]))
	if rect.size.x <= 0.0 or rect.size.y <= 0.0:
		return
	if clip.has_area() or not mask.is_empty():
		_cut(canvas, part.pages[page_idx], Rect2(at - pivot * zoom, rect.size * zoom), rect, clip, mask)
		return
	canvas.draw_texture_rect_region(part.pages[page_idx], Rect2(at - pivot * zoom, rect.size * zoom), rect)
