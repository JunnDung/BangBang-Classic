extends "league_reward.gd"






const CORPS_TITLE: String = "THƯỞNG LÃNH THỔ CHIẾN"
const CORPS_PRIZES: Array = [
	["castle_1", "Thành Vĩnh Hằng (Hạng 1 Quân Đoàn)", [
		["gift", 1500], ["money", 50000],
		[2004051, 10, "Huy chương vinh dự Team", "xunzhang_laodong", 2],
		[8000014, 10, "Tinh Thể Năng Lượng", "nengliangshuijing", 3],
		[2000164, 3, "Rương Kim Cương", "gift_shenmiqiu05", 4],
	]],
	["castle_2", "Thánh Vực (Hạng 2 Quân Đoàn)", [
		["gift", 1000], ["money", 35000],
		[2004051, 7, "Huy chương vinh dự Team", "xunzhang_laodong", 2],
		[8000014, 6, "Tinh Thể Năng Lượng", "nengliangshuijing", 3],
		[2000163, 3, "Rương Vàng", "gift_shenmiqiu04", 3],
	]],
	["castle_3", "Thánh Địa (Hạng 3 Quân Đoàn)", [
		["gift", 700], ["money", 25000],
		[2004051, 5, "Huy chương vinh dự Team", "xunzhang_laodong", 2],
		[8000014, 4, "Tinh Thể Năng Lượng", "nengliangshuijing", 3],
		[3000052, 15, "Hồng Bảo", "icon_upitem_f_02", 1],
	]],
	["castle_4", "Thánh Sơn (Hạng 4 – 5 Quân Đoàn)", [
		["gift", 400], ["money", 15000],
		[2004051, 3, "Huy chương vinh dự Team", "xunzhang_laodong", 2],
		[2000001, 20, "Thẻ Tinh Thể", "jingshika", 0],
		[3000001, 40, "Mảnh Sắt", "icon_upitem_a_01", 0],
	]],
	["castle_part", "Thưởng Tham Gia Lãnh Thổ Chiến", [
		["gift", 150], ["money", 8000],
		[2004051, 1, "Huy chương vinh dự Team", "xunzhang_laodong", 2],
		[2000001, 10, "Thẻ Tinh Thể", "jingshika", 0],
		[3000001, 20, "Mảnh Sắt", "icon_upitem_a_01", 0],
	]],
]

func prizes() -> Array:
	return CORPS_PRIZES

func _draw_title(o: Vector2) -> void :
	var spot: Array = Atlas.TITLE
	var at: Vector2 = o + _v(spot)
	_fwords(CORPS_TITLE, ARIAL_BOLD, 24.0, TITLE_SHADOW, "c", at + Vector2(0, 2), float(spot[2]), 3.0, float(spot[3]), true, TITLE_SHADOW)
	_fwords(CORPS_TITLE, ARIAL_BOLD, 24.0, TITLE_INK, "c", at, float(spot[2]), 3.0, float(spot[3]), true, Color.WHITE)
