extends RefCounted











const BagModel = preload("bag_model.gd")
const WIDE: float = 252.0
const BEGIN_Y: float = 10.0
const LABEL: float = 16.0
const PARA: float = 10.0
const X: float = 5.0
const TEXT_WIDE: float = 244.0
const ICON: float = 50.0
const SPACE: float = 120.0
const FIRST: float = 5.0
const GOLD: float = 22.0
const GOLD_X: float = 65.0
const TITLE_PX: float = 14.0
const PX: float = 12.0
const DEC: Color = Color("cccccc")
const PRESENT: Color = Color("ffcc00")
const SELL: Color = Color("2097c8")
const DROP: Color = Color("ffff00")
const EFFECT: Color = Color("00ff00")
const LIMIT: Color = Color("c70000")
const QUALITY: Dictionary = {2: Color("15ee19"), 3: Color("06fffc"), 4: Color("ff6eff")}
const ORANGE: Color = Color("f18819")
const BIND_SIDE: float = 30.0
const TIME_START: int = 4
const SYS_BIND: int = 1
const T_PRESENT: int = 20
const T_DROP: int = 27
const T_AVATAR: int = 28
const T_DECORATE: int = 30
const T_AVATAR_CARD: int = 32
const T_GIVE_ITEM: int = 52
const T_TANK_SKIN: int = 29
const T_LADDER_FRAME: int = 64
const GIVE_ITEM: int = 1
const GIVE_COIN: int = 2
const GIVE_TANK: int = 3

const WORDS: Dictionary = {"ITEM_TEXT1": "[Thưởng]", "ITEM_TEXT2": "[Giới thiệu]", "ITEM_TEXT3": "[Hiệu quả]", 
	"ITEM_TEXT6": "[Có thể nhận những VP sau]", "ITEM_TEXT10": "[Giới Hạn Dùng]", "ITEM_TEXT11": "Có tank [@name@]", 
	"TIP_6": "Hiệu lực vĩnh viễn", "TIP_7": "Ngày", "TIP_8": "Thời gian có hiệu lực", "TIP_9": "Quá hạn", "TIP_223": "Thời hạn: @time@", 
	"TIP_382": "Dùng xong nhận được thời trang @time@ ngày", "TIP_453": "@text1@x@num1@", "TIP_483": "Nhấp bán VP trong túi", 
	"CONTROL_TEXT38": "@name@ (skin)"}

const COIN_NAMES: Dictionary = {1: "Xu", 2: "Bạc", 3: "Xu Khóa", 4: "Huy chương", 7: "Xu Vàng"}

const TANK_FACES: Dictionary = {"10000001": "gangtiexia03", "10000002": "shuren01", "10000003": "gongfuxiongmao03", "10000008": "zhizhuxia03", "10000019": "gaoda03", "10000029": "qiaoba03_vn", "10000030": "bianfuxia03", "10000031": "meiguoduizhang03", "10000032": "taidixiong03", "10000033": "wandousheshou03", "10000034": "lvjuren03", "10000035": "xingshi03", "10000036": "wukong03", "10000037": "huluwa03", "10000038": "eling03", "10000039": "leishen03_garage_v2", "10000040": "jinganglang03", "10000041": "wangzi03", "10000042": "saiya03", "10000043": "shengyong03", "10000044": "xuanwo03", "10000045": "feizao03", "10000046": "lufei03_vn", "10000047": "bika03", "10000048": "cike03", "10000049": "dahuangfeng03", "10000050": "shikonglieren03", "10000051": "shanjing03", "10000052": "nangua_pf01", "10000053": "chaoren03_vn", "10000054": "shengdan_pf01", "10000055": "kakaxi03", "10000056": "guanyu03", "10000057": "degula03", "10000058": "meidusha03", "10000059": "fenghuang03", "10000060": "minions", "10000061": "tianshi01", "10000062": "qingtianzhu01", "10000063": "houyi02", "10000064": "sishen03", "10000065": "haishen03", "10000066": "shouwang03", "10000067": "zhaoyun03", "10000068": "dianhun01", "10000069": "duxie03", "10000070": "sishi03", "10000071": "xiaochou03", "10000072": "tianqi03", "10000073": "dabai03", "10000074": "diaochan03", "10000075": "lvbu03", "10000076": "jinmuyan03", "10000077": "suolong03", "10000078": "sanli03", "10000079": "haiyao03", "10000080": "lanpangzi03", "10000081": "libai03", "10000082": "nezha01", "10000083": "boshi01", "10000084": "zhuge01", "10000085": "yadianna01", "10000086": "yaohu01", "10000087": "yangjian01", "10000088": "jinshanshan01", "10000089": "xingjue01", "10000090": "nazi01", "10000091": "caocao01", "10000092": "mingwang01", "10000093": "zuozhu01", "10000094": "longtaizi_pf01", "10000095": "kuangsan01", "10000096": "tongren01", "10000097": "laowan01", "10000098": "sima", "10000099": "huamulan01", "10000100": "heibao01", "10000101": "jujishou01", "10000102": "qiyu01", "10000103": "niumo01", "10000104": "yinghen01", "10000105": "liao01", "10000106": "aisha01", "10000107": "qifeizhixin01", "10000108": "yingren01", "10000109": "yankai01", "10000110": "haiwang01", "10000111": "zuqiuxiaozi01", "10000112": "zhouyu01", "10000113": "shiguangnvshen01", "10000114": "heiqi01", "10000115": "yemo01", "10000116": "aisha02", "10000122": "lingjing01_t", "10000123": "leiting01_t", "10000124": "vohan01_t"}

static func _tank_face_path(tid: int, data: Dictionary, ctx: Dictionary) -> String:
	if tid <= 0:
		return ""
	var tkey: String = str(tid)
	var custom: String = str(ctx.get("tank_faces", {}).get(tkey, ""))
	if not custom.is_empty():
		return custom if custom.ends_with(".webp") else "l/t/%s.webp" % custom
	var face: String = str(TANK_FACES.get(tkey, ""))
	if not face.is_empty():
		return "l/t/%s.webp" % face
	var items: Dictionary = data.get("items", {})
	for row: Variant in items.values():
		if row is Array and (row as Array).size() >= 10 and int(row[9]) == tid and not str(row[2]).is_empty():
			return "l/it/%s.webp" % str(row[2])
	return ""

static func tint(quality: int) -> Color:
	if quality <= 1:
		return Color.WHITE
	return QUALITY.get(quality, ORANGE)







static func layout(rec: Dictionary, data: Dictionary, ctx: Dictionary, tall: Callable) -> Dictionary:
	var ops: Array = []
	var y: float = BEGIN_Y
	var kind: int = int(rec.get("type", 0))
	var id: int = int(rec.get("id", 0))
	var row: Array = data.get("items", {}).get(str(id), [])

	ops.append(["label", str(rec.get("name", "")), Vector2(X, y), TITLE_PX, tint(int(rec.get("quality", 0))), true, 0.0])
	y += LABEL
	if bool(rec.get("bind", false)):
		ops.append(["cell", "itp_bind", Rect2(WIDE - BIND_SIDE - 1.0, 4.0, BIND_SIDE, BIND_SIDE)])
	y += PARA
	var desc: String = str(rec.get("desc", ""))
	if kind == T_DROP:
		ops.append(["label", WORDS.ITEM_TEXT6, Vector2(X, y), PX, DROP, false, 0.0])
		y += LABEL
	elif not desc.is_empty():
		ops.append(["label", WORDS.ITEM_TEXT2, Vector2(X, y), PX, DEC, false, 0.0])
		y += LABEL
	var rows: Array = (ctx.rich as Callable).call(desc) if ctx.has("rich") and not desc.is_empty() else []
	if not rows.is_empty():
		var line: float = float(ctx.get("line", LABEL))
		ops.append(["rich", rows, Vector2(X + 2.0, y), PX, line])
		y += rows.size() * line + 6.0
	else:
		var high: float = float(tall.call(desc, TEXT_WIDE, PX)) if not desc.is_empty() and not ctx.has("rich") else 0.0
		if high > 0.0:
			ops.append(["para", desc, Vector2(X, y), TEXT_WIDE, PX, DEC])
			y += high + 6.0
	var sale: int = int(row[7]) if row.size() >= 10 else 0
	if sale > 0:
		ops.append(["label", WORDS.TIP_483, Vector2(X, y), PX, SELL, false, 0.0])
		y += LABEL
	match kind:
		T_PRESENT:
			y = _presents(ops, y, id, data, ctx)
			var need: int = int(rec.get("reuse", 0))
			if need >= 10000000 and ctx.get("tanks", {}).has(str(need)) and not ctx.get("owned", []).has(need):
				y += PARA
				ops.append(["label", WORDS.ITEM_TEXT10, Vector2(X, y), PX, LIMIT, false, 0.0])
				y += LABEL
				var tank: String = str(ctx.get("tanks", {}).get(str(need), need))
				ops.append(["label", WORDS.ITEM_TEXT11.replace("@name@", tank), Vector2(X, y), PX, Color.WHITE, false, 0.0])
				y += LABEL
		T_AVATAR:
			y = _effect(ops, y, BagModel.avatar_fx(ctx.get("fx", {}), id))
			y += LABEL
			if not str(rec.get("art", "")).is_empty():
				ops.append(["pic", str(rec.art), Rect2(0, y, 135, 180)])
			y += 180.0 + LABEL
		T_DECORATE:
			y = _decorate(ops, y, id, ctx)
		T_TANK_SKIN:
			y += LABEL
			if not str(rec.get("face", "")).is_empty():
				ops.append(["face", str(rec.face), Rect2(26, y, 200, 200)])
			y += 200.0
		T_LADDER_FRAME:
			y += LABEL
			if not str(rec.get("art", "")).is_empty():
				ops.append(["pic", str(rec.art), Rect2(76, y, 100, 100)])
			y += 120.0
		T_GIVE_ITEM:
			var target: Array = data.get("items", {}).get(str(int(rec.get("reuse", 0))), [])
			if target.size() >= 10 and int(target[4]) == T_DECORATE:
				y = _decorate(ops, y, int(rec.reuse), ctx)

	if not bool(ctx.get("no_time", false)):
		y += LABEL
		var life: int = int(rec.get("life", 0))
		var span: String
		if life == 0:
			var limit: String = str(data.get("limits", {}).get(str(id), "0")).strip_edges()
			var now_ts: int = int(ctx.get("now", int(Time.get_unix_time_from_system())))
			span = WORDS.TIP_6 if limit.is_empty() or limit == "0" or _is_past_limit(limit, now_ts) else WORDS.TIP_223.replace("@time@", limit)
		elif int(rec.get("flag", 0)) & TIME_START:
			var left: int = life - int(ctx.get("now", 0))
			span = WORDS.TIP_9 if left < 0 else WORDS.TIP_8 + str(ceili(left / 86400.0)) + WORDS.TIP_7
		elif kind == T_AVATAR_CARD:
			span = WORDS.TIP_382.replace("@time@", str(life))
		else:
			span = WORDS.TIP_8 + str(life) + WORDS.TIP_7
		ops.append(["label", span, Vector2(X, y), PX, Color.WHITE, false, 0.0])
		y += LABEL

	if sale > 1:
		var coin: String = str(ctx.get("coins", {}).get(str(int(row[8])), ""))
		var spot: Vector2 = Vector2(WIDE - GOLD_X, y - LABEL)
		if not coin.is_empty():
			ops.append(["cell", coin, Rect2(spot, Vector2(GOLD, GOLD))])
		ops.append(["label", str(sale), spot + Vector2(GOLD, 0), PX, DEC, true, 0.0])
	return {"wide": WIDE, "high": y + LABEL, "ops": ops}


static func _is_past_limit(limit: String, now_ts: int) -> bool:
	var norm: String = limit.strip_edges()
	while norm.contains("  "):
		norm = norm.replace("  ", " ")
	var ts: int = int(Time.get_unix_time_from_datetime_string(norm.replace(" ", "T")))
	return ts > 0 and now_ts > 0 and ts < now_ts


static func _presents(ops: Array, y: float, id: int, data: Dictionary, ctx: Dictionary) -> float:
	var gifts: Array = data.get("presents", {}).get(str(id), [])
	if gifts.is_empty():
		return y
	y += PARA
	ops.append(["label", WORDS.ITEM_TEXT1, Vector2(X, y), PX, PRESENT, false, 0.0])
	y += LABEL + FIRST
	var skins: Array = data.get("skins", [])
	for i in range(gifts.size()):
		if i % 2 == 0 and i != 0:
			y += ICON + LABEL
		var gift: Array = gifts[i]
		var x0: float = X + SPACE * float(i % 2)
		var cell: Rect2 = Rect2(x0 + (SPACE - ICON) / 2.0, y, ICON, ICON)
		var count: String = str(int(gift[2]))
		match int(gift[0]):
			GIVE_COIN:
				var name: String = str(COIN_NAMES.get(int(gift[1]), ""))
				ops.append(["label", WORDS.TIP_453.replace("@text1@", name).replace("@num1@", count), Vector2(x0, y + ICON), PX, Color.WHITE, false, SPACE])
				var big: String = str(ctx.get("bigs", {}).get(str(int(gift[1])), ""))
				if not big.is_empty():
					ops.append(["cell", big, cell])
			GIVE_ITEM:
				var item: Array = data.get("items", {}).get(str(int(gift[1])), [])
				var more: Array = data.get("more", {}).get(str(int(gift[1])), [])
				if item.size() >= 10 or more.size() >= 4:
					var name: String = str(item[0]) if item.size() >= 10 else str(more[0])
					if skins.has(int(gift[1])):
						name = WORDS.CONTROL_TEXT38.replace("@name@", name)
					var quality: int = int(item[3]) if item.size() >= 10 else int(more[2])
					ops.append(["label", WORDS.TIP_453.replace("@text1@", name).replace("@num1@", count), Vector2(x0, y + ICON), PX, tint(quality), false, SPACE])
					var key: String = str(item[2]) if item.size() >= 10 else str(more[1])
					if not key.is_empty():
						var fashion: bool = item.size() >= 10 and int(item[5]) == 4
						ops.append(["pic", ("l/av/" if fashion else "l/it/") + key + ".webp", cell])
					elif item.size() >= 10 and int(item[9]) > 0:
						var fallback_pic: String = _tank_face_path(int(item[9]), data, ctx)
						if not fallback_pic.is_empty():
							ops.append(["pic", fallback_pic, cell])
			GIVE_TANK:
				var tid: int = int(gift[1])
				var tank: String = str(ctx.get("tanks", {}).get(str(tid), ""))
				if not tank.is_empty():
					ops.append(["label", tank, Vector2(x0, y + ICON), PX, PRESENT, false, SPACE])
				var tank_pic: String = _tank_face_path(tid, data, ctx)
				if not tank_pic.is_empty():
					ops.append(["pic", tank_pic, cell])
	return y + ICON + LABEL


static func _effect(ops: Array, y: float, text: String) -> float:
	if text.is_empty():
		return y
	y += PARA
	ops.append(["label", WORDS.ITEM_TEXT3, Vector2(X, y), PX, EFFECT, false, 0.0])
	y += LABEL
	ops.append(["label", text, Vector2(X, y), PX, EFFECT, false, 0.0])
	return y + LABEL


static func _decorate(ops: Array, y: float, id: int, ctx: Dictionary) -> float:
	y = _effect(ops, y, BagModel.decor_fx(ctx.get("fx", {}), id))
	y += LABEL
	var stem: String = str(ctx.get("ornate", {}).get(str(id), ""))
	if not stem.is_empty():
		ops.append(["pic", "l/or/%s.webp" % stem, Rect2((WIDE - 180.0) / 2.0, y, 180, 240)])
	var me: String = str(ctx.get("me", ""))
	if not me.is_empty():
		ops.append(["pic", "l/av/%s.webp" % me, Rect2((WIDE - 126.0) / 2.0, y + 54.0, 126, 168)])
	return y + 250.0



static func place(mouse: Vector2, size: Vector2, stage: Vector2) -> Vector2:
	var at: Vector2 = Vector2(mouse.x - size.x, mouse.y)
	if at.x < 0.0:
		at.x = mouse.x
	if mouse.y > stage.y - size.y:
		at.y = mouse.y - size.y
	at.y = maxf(0.0, at.y)
	return at
