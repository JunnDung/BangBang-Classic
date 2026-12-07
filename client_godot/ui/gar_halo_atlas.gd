extends RefCounted

const FILE: String = "res://assets/ui/hall/gar_halo.png"

const R: Dictionary = {
	"gar_halo_booth": [730, 2, 207, 150], 
	"gar_halo_frame": [2, 2, 726, 436], 
	"gar_halo_use": [939, 2, 66, 29], 
	"gar_halo_used": [104, 440, 65, 19], 
	"gar_hsb_bk": [2, 440, 100, 20], 
	"gar_hsb_left": [237, 440, 19, 19], 
	"gar_hsb_right": [258, 440, 19, 19], 
	"gar_hsb_thumb": [171, 440, 64, 19], 
}

const SIZE = [730, 440]

const FRAME_AT = [2, 2]

const CLOSE = [691, 15, 24, 24]

const LIST = [20, 46, 690, 380]

const CELL = [230, 380]

const BAR = 19

const NODES = {"btnUse": [82, 307, 66, 29], "imgUsingHalo": [82.5, 312, 65, 19], "booth": [11.5, 98, 207, 150], "avatar": [15, 50, 200, 200]}

const TEXTS = {"lblHaloName": [5, 15, 220, 0, 14, "ffffff", 1, "c"], "lblFrom": [33, 258, 164, 0, 12, "fff333", 1, "c"], "lblRemainTime": [33, 278, 164, 0, 10, "fbfdfb", 1, "c"]}

const GLOW = {"lblHaloName": "0b5f8b", "lblFrom": "0b5a8b", "lblRemainTime": "0b5a8b"}

const HALOS = [[7003002, 5, "Hào Quang Bậc Thầy Tank", "Tự động kích hoạt khi Tank đạt cấp 6"], [5500008, 5, "Vòng Ánh Sáng", "Hào quang ánh sáng rực rỡ dành cho Tank"], [5500007, 5, "Vòng Sáng Vàng", "Hào quang vàng rực rỡ bao quanh chiến xa"], [5500006, 5, "Vòng Sáng Đỏ", "Hào quang đỏ rực đầy uy lực trên chiến trường"], [5500005, 5, "Vòng Sáng Tím", "Hào quang tím huyền bí bao quanh chiến xa"], [5500004, 5, "Vòng Sáng Vô Địch", "Khí chất độc đáo của nhà vô địch giải đấu"], [5500003, 5, "Vòng Sáng Xanh Lá", "Hào quang xanh lục rạng ngời sức sống"], [5500002, 5, "Vòng Sáng Xanh Lam", "Hào quang xanh lam tỏa sáng trên chiến trường"]]
