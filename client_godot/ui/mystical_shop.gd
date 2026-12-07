extends "flash_screen.gd"

















const Atlas = preload("mystical_atlas.gd")
const Arena = preload("arena_atlas.gd")
const GarageModel = preload("garage_model.gd")
const BagModel = preload("bag_model.gd")
const TankPortrait = preload("tank_portrait.gd")
const TankPreview = preload("tank_preview.gd")
const AccCards = preload("acc_cards.gd")
const FlashTip = preload("flash_tip.gd")
const CTip = preload("ctool_tip.gd")

signal closed
signal buy_asked(tank: int, msbt: int, item: int, ori: int, disc: int)

const SHOW_IN: Array = ["lobby", "hall", "room"]
const MSBT_TANK: int = 1
const MSBT_GIFT: int = 2
const MSBT_SKIN2S: int = 3
const MSBT_SKIN3S: int = 4
const DAY: int = 86400
const TITLE: String = "Cửa Hàng Thần Bí"
const HEADS: Array = ["Gói Ưu Đãi", "Tank", "Trang Phục 3S", "Trang Phục 2S"]
const ORI: String = "Gốc: @num1@"
const AGIO: String = "Mua @num1@ xu"
const LIMIT: String = "Đếm ngược cho HĐ: @time@"
const TIP_651: String = "Chưa có"
const SOON: String = "Chưa mở bán"
const HAS_TEXT: String = "ĐÃ CÓ"
const UNAVAIL_TEXT: String = "Chưa bán"
const BTN_OFF_FILL: Color = Color("5d6875")
const BTN_OFF_EDGE: Color = Color("9aa6b5")
const BTN_OFF_INK: Color = Color("e8edf3")
const CARD_FILL: Color = Color("06203f", 0.72)
const CARD_EDGE: Color = Color("6fd0ff", 0.55)
const HEAD_INK: Color = Color("ffdd1f")
const CARD_Y: float = 58.0
const CARD_H: float = 474.0
const CARD_W: float = 222.0

var _tip: Array = []
var _ctip: CTip = CTip.new()

func chat_busy() -> bool:
	return visible

func _setup() -> void :
	visible = false
	mouse_filter = Control.MOUSE_FILTER_STOP
	_use(Arena.FILE, Arena.R)
	_use(Atlas.FILE, Atlas.R)
	if client != null:
		client.changed.connect(_follow)


func _follow() -> void :
	if visible and (client == null or client.state not in SHOW_IN):
		close()


static func is_open(game: Object, now: int) -> bool:
	return game != null and int(game.mystic_tank) > 0 and int(game.mystic_end) - now > 0


static func limit_text(left: int) -> String:
	if left < 0:
		return ""
	return AccCards.hours_minutes(left) if left < DAY else AccCards.day_hours(left)

func _now() -> int:
	return int(Time.get_unix_time_from_system())

func open() -> void :
	if visible or client == null or client.state not in SHOW_IN or not is_open(client, _now()):
		return
	_hover = ""
	_press = ""
	visible = true
	if pack != null:
		pack.load_bag()
		pack.load_garage()

func close() -> void :
	if not visible:
		return
	visible = false
	closed.emit()


func row() -> Dictionary:
	return Atlas.ROWS.get(str(int(client.mystic_tank)), {}) if client != null else {}


func item_name(item: int) -> String:
	var info: Array = pack.bag.get("items", {}).get(str(item), []) if pack != null else []
	if info.size() >= 10 and not str(info[0]).is_empty():
		return BagModel.clean(str(info[0]))
	return str(Atlas.NAMES.get(str(item), ""))


func has_tank(tank: int) -> bool:
	for inst: Variant in client.tanks.values():
		if inst is Dictionary and int(inst.get("m_tpltId", 0)) == tank and int(inst.get("m_contType", -1)) == GarageModel.OWN:
			return true
	return false


func has_skin(item: int) -> bool:
	if item <= 0:
		return false
	for inst: Variant in client.bags.get(6, []):
		if inst is Dictionary and int(inst.get("m_templateId", 0)) == item and int(inst.get("m_count", 0)) > 0:
			return true
	return false


func buttons(data: Dictionary) -> Array:
	var on: Array = [true, true, true, true]
	if data.is_empty():
		return [false, false, false, false]
	if int(data.gift[0]) <= 0:
		on[0] = false
	if int(data.card[0]) <= 0 or has_tank(int(client.mystic_tank)):
		on[1] = false
	if int(data.s3[0]) <= 0 or has_skin(int(data.s3[0])):
		on[2] = false
	if int(data.s2[0]) <= 0 or has_skin(int(data.s2[0])):
		on[3] = false
	if not on[1] and not on[2]:
		on[0] = false
	return on


static func _short_part(text: String) -> String:
	var s: String = text.strip_edges()
	var open_idx: int = s.rfind("(")
	if open_idx > 0 and s.ends_with(")"):
		var inner: String = s.substr(open_idx + 1, s.length() - open_idx - 2).strip_edges().to_upper()
		if inner not in ["SSS", "SS", "3S", "2S", "S"]:
			s = s.left(open_idx).strip_edges()
	return s


func gift_name(data: Dictionary) -> String:
	var parts: PackedStringArray = PackedStringArray()
	var items: Array = data.gift[3]
	for item: Variant in items:
		var part: String = item_name(int(item))
		if items.size() > 1:
			part = _short_part(part)
		if not part.is_empty():
			parts.append(part)
	return " + ".join(parts)


static func goods(data: Dictionary, k: int) -> Array:
	match k:
		1:
			return [MSBT_GIFT, int(data.gift[0]), int(data.gift[1]), int(data.gift[2]), 0]
		2:
			return [MSBT_TANK, int(data.card[0]), int(data.card[1]), int(data.card[2]), 0]
		3:
			return [MSBT_SKIN3S, int(data.s3[0]), int(data.s3[3]), int(data.s3[4]), int(data.s3[2])]
	return [MSBT_SKIN2S, int(data.s2[0]), int(data.s2[3]), int(data.s2[4]), int(data.s2[2])]



func _v(spec: Array) -> Vector2:
	return Vector2(float(spec[0]), float(spec[1]))

func _paint() -> void :
	if not visible or client == null:
		return
	_tip = []
	var at: Vector2 = _window(float(Atlas.FRAME[0]), float(Atlas.FRAME[1]))
	_fwords(TITLE, ARIAL_BOLD, 20.0, Color.WHITE, "c", at + Vector2(0, 17), float(Atlas.FRAME[0]), 1.5, 26.0)
	var data: Dictionary = row()
	var on: Array = buttons(data)
	for k in range(1, 5):
		_draw_card(at, data, k, bool(on[k - 1]))
	var spec: Array = Atlas.TEXTS["lblLimitTime"]
	var text: String = LIMIT.replace("@time@", limit_text(int(client.mystic_end) - _now()))
	_fwords(text, ARIAL_BOLD, float(spec[4]), Color(str(spec[5])), "l", at + _v(spec), float(spec[2]), 1.5)
	FlashTip.show(self, _tip, _ctip)


func _draw_card(at: Vector2, data: Dictionary, k: int, enabled: bool) -> void :
	var btn: Array = Atlas.AT["btn_buy%d" % k]
	var mid: float = float(btn[0]) + float(btn[2]) / 2.0
	var card_x: float = roundf(mid - CARD_W / 2.0)
	var box: Rect2 = Rect2((at + Vector2(card_x, CARD_Y)) * _f, Vector2(CARD_W, CARD_H) * _f)
	_round(box, CARD_FILL, 14.0, CARD_EDGE, 2.0)
	_fwords(str(HEADS[k - 1]), ARIAL_BOLD, 18.0, HEAD_INK, "c", at + Vector2(mid - CARD_W / 2.0, CARD_Y + 8.0), CARD_W, 1.5, 24.0)
	if data.is_empty():
		return
	var sale: Array = goods(data, k)
	var item_id: int = int(sale[1])
	var blank: bool = item_id <= 0
	var name: String = ""
	var tip_extra: Dictionary = {}
	match k:
		1:
			if blank:
				name = SOON
			else:
				name = gift_name(data)
				if name.is_empty():
					name = item_name(item_id)
				var drawn_combo: bool = false
				if int(data.gift[4]) > 0:
					_draw_tank(int(data.gift[4]), at, "avTank1")
					drawn_combo = true
				if int(data.gift[5]) > 0:
					_draw_skin(int(data.gift[5]), int(data.gift[4]), at, "avSkin1")
					drawn_combo = true
				if not drawn_combo:
					_draw_item_icon(item_id, at + Vector2(card_x + 41.0, 210.0), Vector2(140.0, 140.0))
		2:
			if blank:
				name = SOON
			else:
				name = item_name(item_id)
				_draw_tank(int(client.mystic_tank), at, "avTank2")
		3, 4:
			var skin: Array = data.s3 if k == 3 else data.s2
			if blank:
				name = SOON
			else:
				name = item_name(item_id)
				_draw_skin(int(skin[1]), int(skin[2]), at, "avSkin2" if k == 3 else "avSkin3")
				if pack != null:
					var sface: String = GarageModel.face(pack.garage, int(skin[1]))
					if not sface.is_empty():
						tip_extra = {"type": 29, "face": "l/t/%s.webp" % sface}
	if not blank and pack != null and _press.is_empty():
		var art_rect: Rect2 = Rect2((at + Vector2(card_x + 10.0, CARD_Y + 42.0)) * _f, Vector2(CARD_W - 20.0, 320.0) * _f)
		if art_rect.has_point(get_local_mouse_position()):
			var sim: Dictionary = FlashTip.simulate(item_id, pack.bag, tip_extra)
			sim["tip_opts"] = {"no_time": true}
			_tip = [art_rect, "", "", Color.WHITE, sim]
	_draw_card_name(card_x, at, name)
	if not blank:
		_label("lblOri%d" % k, ORI.replace("@num1@", str(int(sale[2]))), at)
		var line: Array = Atlas.LINES[k - 1]
		_fblit("ms_line", at + _v(line))
	if not blank and enabled:
		_fbutton("buy:%d" % k, "ms_buy", at + _v(btn))
		_label("lblAgio%d" % k, AGIO.replace("@num1@", str(int(sale[3]))), at)
	else:
		var brect: Rect2 = Rect2((at + _v(btn)) * _f, Vector2(float(btn[2]), float(btn[3])) * _f)
		_round(brect, BTN_OFF_FILL, 8.0, BTN_OFF_EDGE, 1.5)
		_fwords(UNAVAIL_TEXT if blank else HAS_TEXT, ARIAL_BOLD, 14.0, BTN_OFF_INK, "c", at + _v(btn) + Vector2(0.0, 8.0), float(btn[2]), 1.0, 22.0)


func _draw_item_icon(item: int, at: Vector2, box: Vector2) -> void :
	if pack == null or item <= 0:
		return
	var row_info: Array = pack.bag.get("items", {}).get(str(item), [])
	var key: String = str(row_info[2]) if row_info.size() >= 10 else ""
	if key.is_empty():
		return
	var pic: Texture2D = pack.picture("l/it/%s.webp" % key)
	if pic == null or pic.get_width() <= 4 or pic.get_height() <= 0:
		return
	var k: float = minf(box.x / pic.get_width(), box.y / pic.get_height())
	var extent: Vector2 = Vector2(pic.get_size()) * k
	draw_texture_rect(pic, Rect2((at + (box - extent) * 0.5) * _f, extent * _f), false)


func _text_wide(text: String, font: Font, px: float) -> float:
	var fsize: int = maxi(6, roundi(px * _f))
	return font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fsize).x / maxf(0.05, _f)


func _clip_text(text: String, font: Font, px: float, max_w: float) -> String:
	var s: String = text.strip_edges()
	if _text_wide(s, font, px) <= max_w:
		return s
	while s.length() > 1 and _text_wide(s + "…", font, px) > max_w:
		s = s.left(s.length() - 1).strip_edges()
	return s + "…"


func _layout_card_name(text: String, font: Font, max_w: float) -> Array:
	var clean: String = text.strip_edges()
	if clean.is_empty():
		return [14.0, []]
	for px: float in [14.0, 12.0, 11.0]:
		if _text_wide(clean, font, px) <= max_w:
			return [px, [clean]]
	var px2: float = 11.0
	var plus_idx: int = clean.find(" + ")
	if plus_idx > 0:
		var left: String = _clip_text(clean.left(plus_idx).strip_edges() + " +", font, px2, max_w)
		var right: String = _clip_text(clean.substr(plus_idx + 3).strip_edges(), font, px2, max_w)
		return [px2, [left, right]]
	var words: PackedStringArray = clean.split(" ", false)
	var line1: String = ""
	var line2: String = ""
	for w: String in words:
		if line2.is_empty():
			var cand: String = w if line1.is_empty() else (line1 + " " + w)
			if _text_wide(cand, font, px2) <= max_w or line1.is_empty():
				line1 = cand
			else:
				line2 = w
		else:
			line2 += " " + w
	if line2.is_empty():
		return [px2, [_clip_text(line1, font, px2, max_w)]]
	return [px2, [_clip_text(line1, font, px2, max_w), _clip_text(line2, font, px2, max_w)]]


func _draw_card_name(card_x: float, at: Vector2, text: String) -> void :
	var box_x: float = card_x + 8.0
	var box_w: float = CARD_W - 16.0
	var font: Font = _face(ARIAL_BOLD)
	var laid: Array = _layout_card_name(text, font, box_w)
	var px: float = float(laid[0])
	var lines: Array = laid[1]
	if lines.size() == 1:
		_fwords(str(lines[0]), ARIAL_BOLD, px, Color.WHITE, "c", at + Vector2(box_x, 412.0), box_w, 1.0, 0.0, false)
	elif lines.size() >= 2:
		_fwords(str(lines[0]), ARIAL_BOLD, px, Color.WHITE, "c", at + Vector2(box_x, 406.0), box_w, 1.0, 14.0, false)
		_fwords(str(lines[1]), ARIAL_BOLD, px, Color.WHITE, "c", at + Vector2(box_x, 420.0), box_w, 1.0, 14.0, false)


func _label(key: String, text: String, at: Vector2) -> void :
	var spec: Array = Atlas.TEXTS[key]
	var font: Font = ARIAL_BOLD if int(spec[6]) == 1 else ARIAL
	_fwords(text, font, float(spec[4]), Color(str(spec[5])), str(spec[7]), at + _v(spec), float(spec[2]), 1.0)


func _spot(at: Vector2, key: String) -> Array:
	var zoom: float = float(Atlas.ZOOM.get(key, 1.0))
	return [at + _v(Atlas.AT[key]) + Vector2(100, 100) * zoom, zoom]


func _draw_tank(tid: int, at: Vector2, key: String) -> void :
	if pack == null:
		return
	var spot: Array = _spot(at, key)
	var c: Vector2 = spot[0]
	var zoom: float = spot[1]
	var ext: int = GarageModel.exterior(pack.garage, pack.index.get("tanks", {}), tid, 1, {})
	var item: int = TankPortrait.halo_item(pack.fx.get("halo_ui", {}), 0, 1)
	if TankPortrait.draw(self, pack, GarageModel.face(pack.garage, ext), item, c * _f, zoom * _f, _time) or pack.state != "ready":
		return
	var art: Dictionary = pack.external_art(pack.art_external(str(ext), tid))
	if TankPreview.ready(art):
		var pod: Vector2 = c + Vector2(0, 46) * zoom
		TankPreview.draw(self, art, (pod - Vector2(0, 52) * zoom) * _f, minf(1.7, 160.0 / TankPreview.extent(art)) * zoom * _f, 4, _time)


func _draw_skin(ext: int, tank: int, at: Vector2, key: String) -> void :
	if pack == null:
		return
	var spot: Array = _spot(at, key)
	var c: Vector2 = spot[0]
	var zoom: float = spot[1]
	var face: String = GarageModel.face(pack.garage, ext)
	var folder: String = "l/t"
	if not face.is_empty() and pack.garage.get("big", []).has(face) and pack.picture("l/tb/%s.webp" % face) != null:
		folder = "l/tb"
	if TankPortrait.draw(self, pack, face, 0, c * _f, zoom * _f, _time, folder) or pack.state != "ready":
		return
	var art: Dictionary = pack.external_art(pack.art_external(str(ext), tank))
	if TankPreview.ready(art):
		var pod: Vector2 = c + Vector2(0, 46) * zoom
		TankPreview.draw(self, art, (pod - Vector2(0, 52) * zoom) * _f, minf(1.7, 160.0 / TankPreview.extent(art)) * zoom * _f, 4, _time)



func _activate(id: String) -> void :
	if id == "cancel":
		close()
		return
	if not id.begins_with("buy:"):
		return
	var data: Dictionary = row()
	var k: int = int(id.substr(4))
	if data.is_empty() or k < 1 or k > 4 or not bool(buttons(data)[k - 1]):
		return
	var sale: Array = goods(data, k)
	if int(sale[1]) <= 0:
		return
	if int(sale[4]) > 0 and not has_tank(int(sale[4])):
		say(TIP_651)
		return
	buy_asked.emit(int(client.mystic_tank), int(sale[0]), int(sale[1]), int(sale[2]), int(sale[3]))

func _unhandled_key_input(event: InputEvent) -> void :

	if not is_visible_in_tree() or not (event is InputEventKey and event.pressed):
		return
	if event.keycode == KEY_ESCAPE:
		close()
		get_viewport().set_input_as_handled()
	elif event.keycode in [KEY_ENTER, KEY_KP_ENTER]:
		get_viewport().set_input_as_handled()
