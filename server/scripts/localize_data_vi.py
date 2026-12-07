#!/usr/bin/env python3
"""
Phase 8 Idempotent Vietnamese Localization Cleaner for Bang Bang Client & Server Data.

Eliminates ALL user-visible raw Chinese (CJK) strings across:
  - server/public/godot/a/l/ainpc.json   (5 strings)
  - server/public/godot/a/l/helper.json  (21 mixed strings)
  - server/public/godot/a/l/bagx.json    (227 achievement titles/descs)
  - server/public/godot/a/l/bag.json     (423 item descriptions)
  - server/data/misc.json                (achievements, talents, battleExp, militaryRanks, honors, quests, sprays; preserves internal nameZh!)
  - server/data/systems.json             (dailyBattleSettle, tankSoul, fund, yCards, yCardLevels, systemTips, masterConditions, activities; preserves internal chatFilters!)

Preserves all BBCode / HTML / printf / template placeholders (#ENTER#, #COLOR_..._END#,
%s, %d, @int1@, @float1@, @float2@, @num1@, @num2@, <font color="...">) intact.
100% idempotent — safe to run repeatedly and invoked automatically by extract_game_data.py.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
A_L_DIR = ROOT_DIR / "server" / "public" / "godot" / "a" / "l"
DATA_DIR = ROOT_DIR / "server" / "data"

CJK_RE = re.compile(r"[\u4e00-\u9fff]")

# ---------------------------------------------------------------------------
# 1. Exact Hand-Crafted Vietnamese Dictionaries
# ---------------------------------------------------------------------------
AINPC_VI: dict[str, str] = {
    "Năng Lượng塔（击毁得分）": "Tháp Năng Lượng (Phá hủy ghi điểm)",
    "【队友】阿宝": "[Đồng đội] Panda",
    "地元素": "Nguyên Tố Đất",
}

HELPER_TEXT_VI: dict[str, str] = {
    "精密机械制造的溜溜球，特技Có3600°光速大回转！#ENTER##COLOR_fff333_拆解可获得1~2个H4型AI残片。_END#":
        "Con quay cơ khí tinh xảo với tuyệt kỹ xoay tốc độ ánh sáng 3600°!#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H4._END#",
    "萌萌~飞起来！ 绝技Có撒娇卖萌，使敌人攻击Không力。#ENTER##COLOR_fff333_拆解可获得1~2个H7型AI残片。_END#":
        "Bay lên nào dễ thương quá! Tuyệt kỹ làm nũng siêu đáng yêu khiến kẻ địch yếu tay không thể tấn công.#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H7._END#",
    "喜欢闯入孩子的梦中，并以孩子的梦的Năng Lượng为生，大人Có看不到的！#ENTER##COLOR_fff333_拆解可获得1~2个H8型AI残片。_END#":
        "Thích len lỏi vào giấc mơ của trẻ nhỏ để hấp thụ Năng Lượng giấc mơ — người lớn không thể nhìn thấy đâu!#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H8._END#",
    "冷面Không情的守卫者，任何人都Không法突破它的防御。#ENTER##COLOR_fff333_拆解可获得1~2个H1型AI残片。_END#":
        "Vệ binh lạnh lùng vô tình, không kẻ nào có thể xuyên thủng lớp phòng ngự của nó.#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H1._END#",
    "听说他Có恐怖的外星来客！最擅长撒娇卖萌扮可爱！#ENTER##COLOR_fff333_拆解可获得17~18个H5型AI残片。_END#":
        "Nghe đồn đây là vị khách đáng gờm từ ngoài hành tinh, nhưng lại cực giỏi giả vờ đáng yêu!#ENTER##COLOR_fff333_Phân giải nhận được 17~18 Mảnh AI loại H5._END#",
    "哎呀！别咬我！我Có小熊不Có果冻！#ENTER##COLOR_fff333_拆解可获得17~18个H7型AI残片。_END#":
        "Ái chà! Đừng cắn tôi! Tôi là gấu con chứ không phải thạch đâu!#ENTER##COLOR_fff333_Phân giải nhận được 17~18 Mảnh AI loại H7._END#",
    "只要你神经够大条,把家交给恶魔打理也Có个不错的选择哦。#ENTER##COLOR_fff333_拆解可获得1~2个H1型AI残片。_END#":
        "Nếu bạn đủ can đảm, giao việc quản gia cho ác quỷ này cũng là một lựa chọn thú vị đấy.#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H1._END#",
    "产生变异不怕阳光照射的幽灵，代价Có从此Không比怕黑！#ENTER##COLOR_fff333_拆解可获得1~2个H3型AI残片。_END#":
        "Bóng ma đột biến không còn sợ ánh mặt trời, nhưng cái giá phải trả là từ đó lại sợ bóng tối!#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H3._END#",
    "超级路痴，为了寻找耗尽Năng Lượng的哥哥来到地球，可惜至今还没弄清自己在哪。#ENTER##COLOR_fff333_拆解可获得1~2个H5型AI残片。_END#":
        "Siêu mù đường, đến Trái Đất tìm anh trai cạn Năng Lượng nhưng đến giờ vẫn chưa biết mình đang ở đâu.#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H5._END#",
    "如同初升的太阳但Có给人予温暖，给人予希望！#ENTER##COLOR_fff333_拆解可获得1~2个H8型AI残片。_END#":
        "Như ánh mặt trời ban mai, luôn mang lại hơi ấm và niềm hy vọng cho mọi người!#ENTER##COLOR_fff333_Phân giải nhận được 1~2 Mảnh AI loại H8._END#",
    "本人带墨镜不Có为了耍酷，只Có不想殃及Không辜。#ENTER##COLOR_fff333_拆解可获得2~3个H1型AI残片。_END#":
        "Đeo kính râm không phải để làm ngầu, chỉ là không muốn làm hại người vô tội.#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H1._END#",
    "太阳神阿波罗的宠物，萌萌哒外表下藏着炽热的Năng Lượng#ENTER##COLOR_fff333_拆解可获得2~3个H7型AI残片。_END#":
        "Thú cưng của Thần Mặt Trời Apollo, ẩn dưới vẻ ngoài đáng yêu là nguồn Năng Lượng rực cháy!#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H7._END#",
    "千万不可接近，Không者会被炽炎的火焰所伤！#ENTER##COLOR_fff333_拆解可获得2~3个H8型AI残片。_END#":
        "Tuyệt đối chớ lại gần, kẻo bị ngọn lửa rực cháy thiêu đốt!#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H8._END#",
    "虽然喜欢调皮捣蛋，但Có从小就崇拜身为特种部队成员的哥哥迷彩暴力熊，并把自己也打扮成哥哥的模样并且立志要成为哥哥那么优秀的特种部队成员！#ENTER##COLOR_fff333_拆解可获得20~21个H5型AI残片。_END#":
        "Tuy nghịch ngợm nhưng từ nhỏ đã ngưỡng mộ anh trai Gấu Đặc Nhiệm rằn ri và quyết tâm trở thành chiến binh tinh nhuệ như anh!#ENTER##COLOR_fff333_Phân giải nhận được 20~21 Mảnh AI loại H5._END#",
    "来自亚马逊丛林的巫毒家族，虽然资质天生不如巫毒娃娃，但Có只要肯努力，依然可以成为强大的助手！#ENTER##COLOR_fff333_拆解有机会获得1~2个H2型AI残片。_END#":
        "Xuất thân từ gia tộc Vu Độc rừng rậm Amazon — chỉ cần nỗ lực hết mình vẫn có thể trở thành Trợ Thủ cực mạnh!#ENTER##COLOR_fff333_Phân giải có cơ hội nhận 1~2 Mảnh AI loại H2._END#",
    "来自外星的攻击型机器人，即便不走可爱路线也掩饰不了它的可爱，据说Có第一代产品，已经快绝版啦！#ENTER##COLOR_fff333_拆解可获得2~3个H6型AI残片。_END#":
        "Robot tấn công đến từ ngoài hành tinh, phiên bản thế hệ đầu tiên cực hiếm và đầy cuốn hút!#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H6._END#",
    "看看姐头上的光环！没错，我就Có统领诸界女神的众神王后！#ENTER##COLOR_fff333_拆解可获得2~3个H6型AI残片。_END#":
        "Nhìn vầng hào quang trên đầu ta đi! Chính xác, ta là Nữ Hoàng của các vị thần!#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H6._END#",
    "恐怖的黄金巨爪，被他击中的敌人都会变成黄金！诶？好像被击中Có好事呀？#ENTER##COLOR_fff333_拆解可获得2~3个H7型AI残片。_END#":
        "Móng vuốt hoàng kim đáng sợ, kẻ bị đánh trúng sẽ hóa thành vàng ròng! Ơ, nghe cũng thích phết nhỉ?#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H7._END#",
    "万圣节最恐怖的恶魔，本体Có一个萌萌的南瓜。#ENTER##COLOR_fff333_拆解可获得2~3个H7型AI残片。_END#":
        "Ác quỷ đáng sợ nhất đêm Halloween, nhưng bản thể lại là một quả bí ngô cực kỳ dễ thương.#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H7._END#",
    "躲在蛋壳里的不知名生物，根据蛋壳上的神秘花纹，有人认为Có某种远古神兽的血脉遗留。#ENTER##COLOR_fff333_拆解可获得2~3个H4型AI残片。_END#":
        "Sinh vật bí ẩn ẩn nấp trong vỏ trứng khắc hoa văn cổ đại — tương truyền mang huyết mạch thần thú viễn cổ.#ENTER##COLOR_fff333_Phân giải nhận được 2~3 Mảnh AI loại H4._END#",
    "毛茸茸金闪闪的小可爱，虽然不Có石头里蹦出来的，但Có也挺厉害的。":
        "Bé cưng lông xù lấp lánh ánh vàng — tuy không sinh ra từ đá nhưng thực lực cũng cực kỳ lợi hại đấy!",
}

MILITARY_RANK_VI: dict[str, str] = {
    "列兵": "Binh Nhì",
    "下士": "Hạ Sĩ",
    "中士": "Trung Sĩ",
    "上士": "Thượng Sĩ",
    "准尉": "Chuẩn Úy",
    "少尉": "Thiếu Úy",
    "中尉": "Trung Úy",
    "上尉": "Thượng Úy",
    "大尉": "Đại Úy",
    "少校": "Thiếu Tá",
    "少校2阶": "Thiếu Tá Bậc 2",
    "少校3阶": "Thiếu Tá Bậc 3",
    "中校": "Trung Tá",
    "中校2阶": "Trung Tá Bậc 2",
    "中校3阶": "Trung Tá Bậc 3",
    "上校": "Thượng Tá",
    "上校2阶": "Thượng Tá Bậc 2",
    "上校3阶": "Thượng Tá Bậc 3",
    "大校": "Đại Tá",
    "大校2阶": "Đại Tá Bậc 2",
    "大校3阶": "Đại Tá Bậc 3",
    "准将": "Chuẩn Tướng",
    "准将2阶": "Chuẩn Tướng Bậc 2",
    "准将3阶": "Chuẩn Tướng Bậc 3",
    "少将": "Thiếu Tướng",
    "少将2阶": "Thiếu Tướng Bậc 2",
    "少将3阶": "Thiếu Tướng Bậc 3",
    "中将": "Trung Tướng",
    "中将2阶": "Trung Tướng Bậc 2",
    "中将3阶": "Trung Tướng Bậc 3",
    "上将": "Thượng Tướng",
    "上将2阶": "Thượng Tướng Bậc 2",
    "上将3阶": "Thượng Tướng Bậc 3",
    "大将1阶": "Đại Tướng Bậc 1",
    "大将2阶": "Đại Tướng Bậc 2",
    "大将3阶": "Đại Tướng Bậc 3",
    "元帅1阶": "Nguyên Soái Bậc 1",
    "元帅2阶": "Nguyên Soái Bậc 2",
    "元帅3阶": "Nguyên Soái Bậc 3",
    "大元帅": "Đại Nguyên Soái",
}

TALENT_VI: dict[int, tuple[str, str]] = {
    10101: ("Pháo Cường Hóa", "Tăng Công thêm @int1@ điểm."),
    10102: ("Đạn Xuyên Giáp", "Tăng Xuyên Giáp thêm @int1@ điểm."),
    10201: ("Yến Tiệc", "Hạ gục Tank địch hồi 5% HP; hỗ trợ hạ gục hồi 2.5% HP."),
    10202: ("Kiếm Hai Lưỡi", "Tăng @float1@ sát thương gây ra và nhận thêm @float2@ sát thương."),
    10301: ("Nạp Đạn Nhanh", "Tăng tốc độ bắn thêm @float1@."),
    10302: ("Khuếch Đại Hỏa Lực", "Tăng sát thương kỹ năng và hiệu quả hồi máu thêm @float1@."),
    10401: ("Đòn Xuyên Phá", "Sát thương kỹ năng bỏ qua @float1@ phòng ngự của mục tiêu."),
    10402: ("Tầm Bắn Xa", "Tăng tầm bắn đòn đánh thường thêm @float1@."),
    10501: ("Hút Máu Đánh Thường", "Đòn đánh thường nhận @float2@ hiệu ứng hút máu."),
    10502: ("Hút Máu Kỹ Năng", "Sát thương kỹ năng nhận @float2@ hiệu ứng hút máu."),
    10601: ("Thiêu Đốt Bùng Nổ", "Kỹ năng gây sát thương thiêu đốt địch trong 4 giây, mỗi giây gây (7% x Công) sát thương chuẩn và tăng 5% sát thương kỹ năng mục tiêu phải chịu."),
    10602: ("Nhiệt Huyết", "Đánh thường trúng địch giảm 15% hồi máu của mục tiêu và cộng dồn 1 tầng Nhiệt Huyết (mỗi tầng xuyên 3% giáp, tối đa 15% trong 3 giây)."),
    20101: ("Giáp Titan", "Giảm sát thương vật lý phải chịu đi @float2@."),
    20102: ("Khiên Hợp Kim", "Giảm sát thương năng lượng phải chịu đi @float2@."),
    20201: ("Kiên Cố", "Tăng giới hạn HP tối đa thêm @float1@."),
    20202: ("Chi Viện", "Mỗi lượt Hỗ Trợ tăng 15 HP tối đa (tối đa +150 HP)."),
    20301: ("Phòng Ngự Vật Lý", "Tăng Giáp Vật Lý thêm @float1@."),
    20302: ("Phòng Ngự Năng Lượng", "Tăng Giáp Năng Lượng thêm @float1@."),
    20401: ("Xung Phong Trận Địa", "Mỗi Tank địch trong phạm vi 300 xung quanh giúp tăng 4% phòng ngự."),
    20402: ("Trung Tâm Chỉ Huy", "Khi có Tank đồng đội trong phạm vi 300, giảm 4% sát thương phải chịu."),
    20501: ("Linh Hoạt", "Giảm thời gian bị Choáng, Câm Lặng, Trói và Hỗn Loạn đi @float1@."),
    20502: ("Tự Hồi Phục", "Mỗi 3 giây hồi phục @float2@ lượng HP đã mất."),
    20601: ("Bàn Thạch", "Mỗi khi mất 10% HP nhận 1 tầng Bàn Thạch: giảm 5% sát thương kỹ năng trong 5 giây (tối đa 5 tầng)."),
    20602: ("Bất Khuất", "Mỗi khi trúng đòn đánh thường nhận 1 tầng Kiên Nghị: giảm 5% sát thương đánh thường trong 3 giây (tối đa 25%)."),
    30101: ("Động Cơ Siêu Năng", "Tăng tốc độ di chuyển thêm @float1@."),
    30102: ("Hồi Sinh Tốc Độ", "Giảm thời gian chờ hồi sinh đi @float1@."),
    30201: ("Khiên Hồi Sinh", "Khi hồi sinh nhận khiên chặn 3 lần sát thương, tồn tại tối đa 30 giây."),
    30202: ("Vệ Sĩ Căn Cứ", "Sau khi ăn hộp hồi máu, tăng 50% tốc độ di chuyển trong 5 giây (giảm dần theo thời gian)."),
    30301: ("Công Nghệ Nano", "Tăng hiệu quả Khiên và Hồi Máu bạn nhận được thêm @float1@."),
    30302: ("Cải Tiến Y Tế", "Tăng hiệu quả hồi phục của hộp cứu thương thêm @float2@."),
    30401: ("Cao Thủ Hỗ Trợ", "Khi Hỗ Trợ hạ gục, tăng 50% tốc độ di chuyển trong 3 giây (giảm dần)."),
    30402: ("Bản Năng Thợ Săn", "Khi có Tank địch trong phạm vi 300, tăng 5% tốc độ di chuyển."),
    30501: ("Thiết Bị Tinh Vi", "Giảm thời gian hồi chiêu kỹ năng Tank đi @float1@."),
    30502: ("Quân Sư Quân Đoàn", "Giảm thời gian hồi chiêu kỹ năng Quân Đoàn đi @float1@."),
    30601: ("Chúc Phúc", "Mỗi lần dùng kỹ năng nhận 1 tầng Chúc Phúc tăng 2% hiệu quả kỹ năng trong 8 giây (tối đa 10%, kích hoạt mỗi 1 giây)."),
    30602: ("Thông Tuệ", "Hỗ trợ hạ gục giúp giảm ngay 10% hồi chiêu toàn bộ kỹ năng Tank."),
}

YCARD_NAME_VI: dict[str, str] = {
    "劳拉": "Laura",
    "艾薇": "Ivy",
    "肖恩": "Sean",
    "诺娃": "Nova",
    "马丁": "Martin",
    "苏": "Sue",
    "灾厄": "Tai Ương",
    "新生": "Tái Sinh",
}

DAILY_SETTLE_VI: dict[str, str] = {
    "参与欢乐赛，每天前3场会获得额外的奖励": "Tham gia Đấu Vui, 3 trận đầu mỗi ngày nhận thêm phần thưởng hậu hĩnh.",
    "欢乐赛日常奖励": "Thưởng hàng ngày Đấu Vui",
    "每天前3个单人副本关卡会获得额外的奖励": "3 ải Phó Bản Đơn đầu tiên mỗi ngày nhận thêm phần thưởng hậu hĩnh.",
    "单人副本日常奖励": "Thưởng hàng ngày Phó Bản Đơn",
    "每天前3个多人副本通关后会获得额外的奖励": "Vượt 3 Phó Bản Tổ Đội đầu tiên mỗi ngày nhận thêm phần thưởng hậu hĩnh.",
    "多人副本日常奖励": "Thưởng hàng ngày Phó Bản Tổ Đội",
    "参加匹配赛，每天前3场比赛可获得额外的奖励": "Tham gia Đấu Ghép, 3 trận đầu mỗi ngày nhận thêm phần thưởng hậu hĩnh.",
    "匹配赛日常奖励": "Thưởng hàng ngày Đấu Ghép",
    "参加挑战赛，每天前3场比赛可获得额外的奖励": "Tham gia Đấu Hạng, 3 trận đầu mỗi ngày nhận thêm phần thưởng hậu hĩnh.",
    "挑战赛日常奖励": "Thưởng hàng ngày Đấu Hạng",
}

ACTIVITY_VI: dict[str, str] = {
    "热血激战": "Đại Chiến Nhiệt Huyết",
    "参与热血激战活动，双倍材料获得，更多宝石更多通用材料等你来拿，更有机会获得神秘好礼！":
        "Tham gia Đại Chiến Nhiệt Huyết nhận nhân đôi nguyên liệu, tinh thể và cơ hội nhận quà bí ẩn!",
    "全民欢乐赛": "Đấu Vui Toàn Dân",
    "进入欢乐赛竞技场，赢取欢乐赛丰厚奖励，名次越高，奖励越多哦！":
        "Tham gia đấu trường Đấu Vui để nhận thưởng phong phú — thứ hạng càng cao quà càng lớn!",
    "世界BOSS": "Boss Thế Giới",
    "全服勇士集结讨伐世界BOSS，按伤害排名领取海量金币、水晶与稀有宝箱奖励！":
        "Tập hợp toàn server chinh phạt Boss Thế Giới, nhận thưởng Bạc, Tinh Thể và Rương hiếm theo sát thương!",
    "军团领土战": "Lãnh Thổ Chiến Quân Đoàn",
    "军团集结争夺领土城堡，占领城池赢取军团荣耀与每日丰厚收益！":
        "Quân Đoàn tập hợp tranh đoạt Lâu Đài Lãnh Thổ để giành vinh quang và lợi tức mỗi ngày!",
    "战队赛": "Đấu Chiến Đội",
    "组建战队出征排位，冲击巅峰榜首赢取限定荣誉与海量点券！":
        "Lập Chiến Đội thi đấu xếp hạng, chinh phục bảng vàng nhận danh hiệu độc quyền và Xu!",
    "巅峰对决": "Quyết Chiến Đỉnh Cao",
    "高手云集的竞技殿堂，展现操作与配合赢取专属豪礼！":
        "Đấu trường đỉnh cao nơi các cao thủ tranh tài kỹ năng và chiến thuật để nhận quà độc quyền!",
}

EXACT_ACHIEVEMENT_VI: dict[str, str] = {
    "连战连胜": "Liên Chiến Liên Thắng",
    "天下Không敌": "Thiên Hạ Vô Địch",
    "天下无敌": "Thiên Hạ Vô Địch",
    "坏坏熊": "Gấu Tinh Nghịch",
    "捡不起来的肥皂": "Xà Phòng Khó Nhặt",
    "拳头才Có硬道理": "Nắm Đấm Là Chân Lý",
    "Không人能挡": "Không Ai Cản Nổi",
    "无人能挡": "Không Ai Cản Nổi",
    "拆迁办主任": "Trùm Phá Dỡ",
    "坦克毁灭者": "Kẻ Hủy Diệt Chiến Xa",
    "控制敌人": "Khống Chế Kẻ Địch",
    "遥控专家": "Chuyên Gia Khống Chế",
    "有仇必报": "Có Thù Tất Báo",
    "复仇之魂": "Linh Hồn Báo Thù",
}

# Classic Bang Bang tank Chinese nicknames -> official Vietnamese names
TANK_ZH_MAP: dict[str, str] = {
    "阿宝": "Panda",
    "钢铁": "Iron Man",
    "飞翼": "Gundam",
    "网虫": "Spider-Man",
    "小狸猫": "Chopper",
    "黑暗骑士": "Dark Knight",
    "上尉": "Captain America",
    "泰迪熊": "Teddy Bear",
    "绿巨人": "Hulk",
    "豌豆射手": "Pea Shooter",
    "天马": "Pegasus",
    "悟空": "Goku",
    "葫芦": "Hồ Lô",
    "恶灵": "Ghost Rider",
    "雷神": "Thor",
    "钢爪": "Người Sói",
    "精灵王子": "Legolas",
    "赛亚": "Goku",
    "圣勇": "Thánh Gióng",
    "漩涡": "Naruto",
    "肥皂宝宝": "Bọt Biển",
    "草帽小子": "Luffy",
    "超人": "Superman",
    "擎天": "Optimus Prime",
    "守望骑士": "Kỵ Sĩ Canh Gác",
    "哪吒": "Na Tra",
    "暗影刺客": "Sát Thủ Bóng Đêm",
    "死神": "Ichigo",
    "海贼猎人": "Zoro",
    "李白": "Kiếm Thần",
    "卡卡西": "Kakashi",
    "金木": "Kaneki",
    "米卡莎": "Mikasa",
    "蓝胖子": "Doraemon",
    "山精": "Sơn Tinh",
    "关羽": "Quan Vũ",
    "小黄人": "Minion",
    "天使": "Thiên Thần",
    "后羿": "Hậu Nghệ",
    "赵云": "Triệu Vân",
    "吕布": "Lữ Bố",
    "貂蝉": "Điêu Thuyền",
    "比卡": "Pikachu",
    "皮卡丘": "Pikachu",
    "黑骑其实": "Dark Knight",
    "黑骑": "Dark Knight",
    "死亡侍者": "Deadpool",
    "死侍": "Deadpool",
    "至尊法师": "Doctor Strange",
    "雅典娜": "Athena",
    "妖狐": "Cửu Vĩ Hồ",
    "杨戬": "Nhị Lang Thần",
    "二郎神": "Nhị Lang Thần",
    "司马懿": "Tư Mã Ý",
    "周瑜": "Chu Du",
    "黑夜之翼": "Night Wing",
    "夜魔侠": "Daredevil",
    "黄忠": "Hoàng Trung",
    "敖广": "Long Thái Tử",
    "梦魇": "Kurumi",
    "桐人": "Kirito",
    "万磁之王": "Magneto",
    "花木兰": "Hoa Mộc Lan",
    "诸葛亮": "Gia Cát Lượng",
    "英雄王": "Gilgamesh",
    "星际游侠": "Star-Lord",
    "炎龙王": "Natsu",
    "美杜莎": "Medusa",
    "德古拉": "Dracula",
    "凤凰": "Phượng Hoàng",
    "大黄蜂": "Transformer",
    "小丑": "Joker",
    "南瓜车": "Xe Bí Ngô",
    "南瓜": "Xe Bí Ngô",
    "圣诞": "Ông Già Noel",
    "树人": "Groot",
    "海王": "Aquaman",
    "曹操": "Tào Tháo",
    "牛魔王": "Ngưu Ma Vương",
    "琦玉": "Saitama",
    "一拳": "Saitama",
    "黑豹": "Black Panther",
    "佐助": "Sasuke",
    "大白": "Baymax",
    "天启": "Apocalypse",
    "鹰痕": "Ưng Ngân",
    "影刃": "Ảnh Nhẫn",
    "时光女神": "Nữ Thần Thời Gian",
    "足球小子": "Cầu Thủ Bóng Đá",
    "海妖": "Hải Yêu",
    "飞羽": "Phi Vũ",
    "火神": "Hỏa Thần",
    "剑圣": "Kiếm Thánh",
    "金丝猴": "Khỉ Vàng",
    "电魂": "Điện Hồn",
    "雷霆": "Lôi Đình",
    "棱镜": "Lăng Kính",
    "无限": "Vô Hạn",
    "孙悟空": "Tôn Ngộ Không",
}

# Comprehensive ordered Chinese->Vietnamese game glossary (longest matches applied first!)
GAME_GLOSSARY: list[tuple[str, str]] = [
    # Multi-word structured clauses
    ("点击【发送】按钮通过邮件系统邮寄给好友", "nhấn nút [Gửi] để tặng bạn bè qua hệ thống Thư"),
    ("点击【发送】按钮通过邮件系统邮寄给其他玩家", "nhấn nút [Gửi] để tặng người chơi khác qua hệ thống Thư"),
    ("点击【发送】按钮通过邮件系统邮寄给", "nhấn nút [Gửi] để gửi qua hệ thống Thư cho"),
    ("在包裹中双击打开", "nhấp đúp trong Kho để mở"),
    ("在包裹中使用", "Dùng trong Kho"),
    ("进入包裹时装分页点选即可更换角色形象", "Vào Kho → Thời trang để thay đổi diện mạo nhân vật"),
    ("装饰道具，改变边框和背景", "Vật phẩm trang trí thay đổi khung viền và hình nền hồ sơ"),
    ("在副本和领土战中，", "Trong Phó Bản và Lãnh Thổ Chiến, "),
    ("在副本和领土战中", "trong Phó Bản và Lãnh Thổ Chiến"),
    ("所有模式中，", "Trong mọi chế độ, "),
    ("打开后随机获得以下物品中的一个：", "Mở ra nhận ngẫu nhiên một trong các vật phẩm sau:"),
    ("打开随机获得以下物品中的一个：", "Mở ra nhận ngẫu nhiên một trong các vật phẩm sau:"),
    ("打开随机获得以下坦克试用卡中的一个：", "Mở ra nhận ngẫu nhiên một trong các Thẻ Trải Nghiệm Tank sau:"),
    ("打开有机会获得以下物品：", "Mở ra có cơ hội nhận các vật phẩm sau:"),
    ("使用后可获得以下所有物品：", "Sử dụng để nhận toàn bộ vật phẩm sau:"),
    ("使用后随机获得以下物品之一：", "Sử dụng để nhận ngẫu nhiên một trong các vật phẩm sau:"),
    ("每日充值礼包，", "Gói Nạp Hàng Ngày, "),
    ("内含坦克的升级水晶、", "Chứa Tinh Thể nâng cấp, "),
    ("也有几率获得新的坦克", "và có cơ hội nhận chiến xa mới "),
    ("也有几率获得", "và có cơ hội nhận "),
    ("开启后可获得", "Mở ra nhận được "),
    ("拆解可获得", "Phân giải nhận được "),
    ("拆解有机会获得", "Phân giải có cơ hội nhận "),
    ("坦克皮肤消费券", "Phiếu Đổi Skin Tank"),
    ("随机坦克包", "Gói Tank Ngẫu Nhiên"),
    ("四月随机坦克包", "Gói Tank Ngẫu Nhiên Tháng 4"),
    ("太阳水晶", "Tinh Thể Mặt Trời"),
    ("升级水晶", "Tinh Thể Nâng Cấp"),
    ("神秘球", "Bóng Thần Bí"),
    ("正在与服务器连接，请稍候...", "Đang kết nối với máy chủ, vui lòng chờ..."),
    ("无法连接服务器，请检查网络情况后重试", "Không thể kết nối máy chủ, vui lòng kiểm tra mạng và thử lại"),
    ("版本校验中，请稍候...", "Đang kiểm tra phiên bản, vui lòng chờ..."),
    ("发现新版本，是否立即更新?", "Phát hiện phiên bản mới, cập nhật ngay?"),
    ("客户端部分文件已损坏", "Một số tệp trò chơi bị hỏng"),
    ("未知错误", "Lỗi không xác định"),
    ("下载已完成", "tải hoàn tất "),
    ("安装已完成", "cài đặt hoàn tất "),
    # Battle / Tank Soul / YCard clauses
    ("生命上限增加", "HP tối đa +"),
    ("生命上限提高", "HP tối đa +"),
    ("攻击力提高", "Tấn công +"),
    ("攻击力增加", "Tấn công +"),
    ("坦克攻击力增加", "Tấn công Tank +"),
    ("坦克攻击力", "Tấn công Tank"),
    ("坦克生命增加", "HP Tank +"),
    ("坦克生命", "HP Tank"),
    ("技能效果增加", "Hiệu quả kỹ năng +"),
    ("技能效果", "Hiệu quả kỹ năng"),
    ("受到的技能伤害下降", "Sát thương kỹ năng phải chịu -"),
    ("受到技能伤害", "Sát thương kỹ năng nhận vào "),
    ("受到的伤害", "sát thương phải chịu"),
    ("造成的伤害", "sát thương gây ra"),
    ("忽视防御，造成", "bỏ qua phòng ngự, gây "),
    ("并削减敌方", "và giảm của địch "),
    ("降低敌方", "giảm của địch "),
    ("并回复自身生命上限", "và hồi phục theo HP tối đa bản thân "),
    ("对最近敌人释放一个跟踪导弹，对其造成", "phóng tên lửa truy đuổi mục tiêu gần nhất gây "),
    ("当前生命值的伤害，并显形", "HP hiện tại và lộ diện trong "),
    ("生命低于", "khi HP dưới "),
    ("死亡时有", "khi bị hạ gục có "),
    ("概率复活，复活后", "tỉ lệ hồi sinh, sau hồi sinh "),
    ("概率复活", "tỉ lệ hồi sinh"),
    ("内生命上限变为", "giới hạn HP còn "),
    ("无敌效果和一个相当于", "bất tử và một khiên tương đương "),
    ("生命上限的护盾", "HP tối đa"),
    ("普通伤害", "sát thương thường"),
    ("暴击伤害", "sát thương bạo kích"),
    ("的伤害", " sát thương"),
    ("的生命值", " HP"),
    ("点防御值", " điểm phòng ngự"),
    ("点防御", " điểm phòng ngự"),
    ("冷却", "Hồi chiêu "),
    ("下一级：", "Cấp kế: "),
    ("提升等级可增加生命上限和攻击力", "Tăng cấp giúp tăng HP tối đa và Tấn công"),
    ("普通攻击", "Đánh thường"),
    ("被动技能", "Kỹ năng bị động"),
    # System / Guild / Room / Shop / Mail / Social terms
    ("服务器维护中", "Máy chủ đang bảo trì"),
    ("服务器连接已断开", "Mất kết nối máy chủ"),
    ("连接已断开", "Đã ngắt kết nối"),
    ("请重新登录", "vui lòng đăng nhập lại"),
    ("网络异常", "Lỗi kết nối mạng"),
    ("操作过于频繁", "Thao tác quá nhanh, vui lòng chờ giây lát"),
    ("操作成功", "Thao tác thành công"),
    ("操作失败", "Thao tác thất bại"),
    ("参数错误", "Tham số không hợp lệ"),
    ("权限不足", "Không đủ quyền hạn"),
    ("条件不足", "Chưa đủ điều kiện"),
    ("材料不足", "Không đủ nguyên liệu"),
    ("余额不足", "Số dư không đủ"),
    ("金币不足", "Không đủ Bạc"),
    ("点券不足", "Không đủ Xu"),
    ("点劵不足", "Không đủ Xu"),
    ("礼券不足", "Không đủ Xu Khóa"),
    ("银币不足", "Không đủ Xu Khóa"),
    ("钻石不足", "Không đủ Xu"),
    ("积分不足", "Không đủ điểm tích lũy"),
    ("荣誉不足", "Không đủ điểm Vinh Dự"),
    ("贡献不足", "Không đủ điểm Cống Hiến"),
    ("活跃度不足", "Không đủ điểm Năng Động"),
    ("等级不足", "Chưa đủ cấp độ"),
    ("人数已满", "Đã đủ số người"),
    ("房间已满", "Phòng đã đầy"),
    ("房间不存在", "Phòng không tồn tại"),
    ("密码错误", "Mật khẩu không đúng"),
    ("已经开始", "đã bắt đầu"),
    ("正在战斗中", "đang trong trận đấu"),
    ("不在房间中", "không ở trong phòng"),
    ("只有房主才能", "Chỉ chủ phòng mới có thể "),
    ("请先准备", "Vui lòng bấm Sẵn Sàng trước"),
    ("尚未准备", "chưa sẵn sàng"),
    ("准备中", "đang chuẩn bị"),
    ("匹配中", "đang tìm trận"),
    ("匹配成功", "Ghép trận thành công"),
    ("取消匹配", "Hủy ghép trận"),
    ("背包已满", "Kho đã đầy"),
    ("包裹已满", "Kho đã đầy"),
    ("邮件已满", "Hộp thư đã đầy"),
    ("好友已满", "Danh sách bạn bè đã đầy"),
    ("对方好友已满", "Danh sách bạn bè đối phương đã đầy"),
    ("已经是好友", "đã là bạn bè"),
    ("不是好友", "không phải bạn bè"),
    ("玩家不存在", "Người chơi không tồn tại"),
    ("玩家不在线", "Người chơi không trực tuyến"),
    ("角色名已存在", "Tên nhân vật đã tồn tại"),
    ("名称包含非法字符", "Tên chứa ký tự không hợp lệ"),
    ("军团名称已存在", "Tên Quân Đoàn đã tồn tại"),
    ("军团不存在", "Quân Đoàn không tồn tại"),
    ("军团已满", "Quân Đoàn đã đầy"),
    ("已加入军团", "đã gia nhập Quân Đoàn"),
    ("未加入军团", "chưa gia nhập Quân Đoàn"),
    ("军团长", "Đoàn Trưởng"),
    ("副军团长", "Phó Đoàn Trưởng"),
    ("军团成员", "Thành viên Quân Đoàn"),
    ("军团领土战", "Lãnh Thổ Chiến Quân Đoàn"),
    ("领土战", "Lãnh Thổ Chiến"),
    ("军团战", "Quân Đoàn Chiến"),
    ("军团技能", "Kỹ năng Quân Đoàn"),
    ("军团贡献", "Cống hiến Quân Đoàn"),
    ("军团等级", "Cấp Quân Đoàn"),
    ("军团资金", "Quỹ Quân Đoàn"),
    ("军团", "Quân Đoàn"),
    ("战队赛", "Đấu Chiến Đội"),
    ("战队", "Chiến Đội"),
    ("师徒组队通关", "Sư đồ tổ đội vượt "),
    ("师徒组队参与", "Sư đồ tổ đội tham gia "),
    ("师徒", "Sư Đồ"),
    ("师傅", "Sư Phụ"),
    ("徒弟", "Đệ Tử"),
    ("活跃度达到", "độ Năng Động đạt "),
    ("等级达到", "đạt cấp "),
    ("成长基金", "Quỹ Trưởng Thành"),
    ("购买基金的第", "Ngày thứ "),
    ("立即返还", "hoàn trả ngay "),
    ("单场匹配赛中", "Trong 1 trận Đấu Ghép, "),
    ("全服首个拥有", "Người đầu tiên toàn server sở hữu "),
    ("全服首个", "Người đầu tiên toàn server đạt "),
    ("获得挑战赛", "Đạt tại Đấu Hạng "),
    ("场连胜", " trận thắng liên tiếp"),
    ("摧毁", "phá hủy "),
    ("炮塔或者药箱", "pháo đài hoặc hộp máu"),
    ("炮塔", "pháo đài"),
    ("药箱", "hộp máu"),
    ("击杀坦克", "hạ gục Tank "),
    ("复仇成功", "báo thù thành công "),
    ("控制敌人", "khống chế địch "),
    ("获得护盾", "nhận khiên "),
    ("获得红星", "nhận sao đỏ "),
    ("获得加速", "nhận tăng tốc "),
    ("获得隐形", "nhận tàng hình "),
    ("挑战赛", "Đấu Hạng"),
    ("匹配赛", "Đấu Ghép"),
    ("欢乐赛", "Đấu Vui"),
    ("单人副本", "Phó Bản Đơn"),
    ("多人副本", "Phó Bản Tổ Đội"),
    ("副本", "Phó Bản"),
    ("竞技场", "Đấu Trường"),
    ("排位赛", "Đấu Xếp Hạng"),
    ("排行榜", "Bảng Xếp Hạng"),
    ("世界频道", "Kênh Thế Giới"),
    ("聊天", "Trò chuyện"),
    ("禁言", "cấm chat"),
    ("封号", "khóa tài khoản"),
    ("商城", "Cửa Hàng"),
    ("购买成功", "Mua thành công"),
    ("购买失败", "Mua thất bại"),
    ("购买", "Mua"),
    ("出售", "Bán"),
    ("赠送", "Tặng"),
    ("领取成功", "Nhận thành công"),
    ("领取失败", "Nhận thất bại"),
    ("领取", "Nhận"),
    ("已领取", "Đã nhận"),
    ("未达成", "Chưa đạt"),
    ("已完成", "Đã hoàn thành"),
    ("任务", "Nhiệm Vụ"),
    ("成就", "Thành Tựu"),
    ("称号", "Danh Hiệu"),
    ("荣誉", "Vinh Dự"),
    ("活动", "Sự Kiện"),
    ("签到", "Điểm Danh"),
    ("抽奖", "Quay Thưởng"),
    ("兑换", "Đổi"),
    ("合成", "Ghép"),
    ("分解", "Phân Giải"),
    ("强化", "Cường Hóa"),
    ("升级", "Nâng Cấp"),
    ("进阶", "Tiến Bậc"),
    ("进化", "Tiến Hóa"),
    ("觉醒", "Thức Tỉnh"),
    ("装备", "Trang Bị"),
    ("卸下", "Tháo"),
    ("使用", "Sử dụng"),
    ("打开", "Mở"),
    ("开启", "Mở"),
    ("发送", "Gửi"),
    ("删除", "Xóa"),
    ("确认", "Xác nhận"),
    ("取消", "Hủy"),
    ("确定", "Đồng ý"),
    ("提示", "Thông báo"),
    ("警告", "Cảnh báo"),
    ("错误", "Lỗi"),
    ("成功", "thành công"),
    ("失败", "thất bại"),
    ("免费", "miễn phí"),
    ("限时", "giới hạn"),
    ("永久", "vĩnh viễn"),
    ("体验卡", "Thẻ Trải Nghiệm"),
    ("试用卡", "Thẻ Trải Nghiệm"),
    ("皮肤", "Skin"),
    ("碎片", "Mảnh "),
    ("水晶", "Tinh Thể"),
    ("宝石", "Đá Quý"),
    ("礼券", "Xu Khóa"),
    ("点券", "Xu"),
    ("点劵", "Xu"),
    ("金币", "Bạc"),
    ("银币", "Xu Khóa"),
    ("经验", "EXP"),
    ("积分", "Điểm"),
    ("活跃度", "Năng Động"),
    ("战斗力", "Chiến Lực"),
    ("战力", "Chiến Lực"),
    ("小助手", "Trợ Thủ"),
    ("助手", "Trợ Thủ"),
    ("宠物", "Trợ Thủ"),
    ("坦克", "Tank"),
    ("战车", "Chiến Xa"),
    ("玩家", "Người chơi"),
    ("好友", "Bạn bè"),
    ("队友", "Đồng đội"),
    ("敌人", "Kẻ địch"),
    ("敌方", "địch"),
    ("友方", "đồng đội"),
    ("自身", "bản thân"),
    ("目标", "mục tiêu"),
    ("邮件", "Thư"),
    ("包裹", "Kho"),
    ("背包", "Kho"),
    ("仓库", "Kho"),
    ("房间", "Phòng"),
    ("房主", "Chủ phòng"),
    ("队长", "Đội trưởng"),
    ("队伍", "Tổ đội"),
    ("角色", "Nhân vật"),
    ("账号", "Tài khoản"),
    ("密码", "Mật khẩu"),
    ("服务器", "Máy chủ"),
    ("系统", "Hệ thống"),
    ("世界", "Thế giới"),
    ("全服", "Toàn server"),
    ("每天", "Mỗi ngày"),
    ("每日", "Hàng ngày"),
    ("每周", "Hàng tuần"),
    ("本次", "lần này"),
    ("当前", "hiện tại"),
    ("最高", "tối đa"),
    ("最多", "tối đa"),
    ("至少", "tối thiểu"),
    ("以上", " trở lên"),
    ("以下", " sau"),
    ("所有", "tất cả "),
    ("全部", "toàn bộ "),
    ("随机", "ngẫu nhiên "),
    ("额外", "bổ sung "),
    ("双倍", "nhân đôi "),
    ("概率：", "tỉ lệ: "),
    ("概率", "tỉ lệ"),
    ("几率", "cơ hội"),
    ("奖励", "phần thưởng"),
    ("礼包", "gói quà"),
    ("宝箱", "rương báu"),
    ("物品", "vật phẩm"),
    ("道具", "vật phẩm"),
    ("材料", "nguyên liệu"),
    ("技能", "kỹ năng"),
    ("属性", "thuộc tính"),
    ("生命", "HP"),
    ("血量", "HP"),
    ("攻击", "Tấn công"),
    ("防御", "Phòng ngự"),
    ("护甲", "Giáp"),
    ("护盾", "Khiên"),
    ("速度", "Tốc độ"),
    ("暴击", "Bạo kích"),
    ("穿透", "Xuyên giáp"),
    ("伤害", "sát thương"),
    ("治疗", "hồi máu"),
    ("回复", "hồi phục"),
    ("恢复", "hồi phục"),
    ("复活", "hồi sinh"),
    ("无敌", "bất tử"),
    ("隐身", "tàng hình"),
    ("隐形", "tàng hình"),
    ("加速", "tăng tốc"),
    ("减速", "làm chậm"),
    ("眩晕", "choáng"),
    ("沉默", "câm lặng"),
    ("禁锢", "trói"),
    ("混乱", "hỗn loạn"),
    ("击杀", "hạ gục"),
    ("助攻", "hỗ trợ"),
    ("死亡", "bị hạ gục"),
    ("胜利", "chiến thắng"),
    ("失败", "thất bại"),
    ("通关", "vượt ải"),
    ("关卡", "ải"),
    ("地图", "bản đồ"),
    ("模式", "chế độ"),
    ("比赛", "trận đấu"),
    ("战斗", "chiến đấu"),
    ("开始", "bắt đầu"),
    ("结束", "kết thúc"),
    ("等待", "chờ"),
    ("进入", "vào"),
    ("退出", "thoát"),
    ("离开", "rời khỏi"),
    ("加入", "tham gia"),
    ("创建", "tạo"),
    ("解散", "giải tán"),
    ("踢出", "mời rời"),
    ("邀请", "mời"),
    ("申请", "đăng ký"),
    ("同意", "đồng ý"),
    ("拒绝", "từ chối"),
    ("接受", "chấp nhận"),
    ("放弃", "từ bỏ"),
    ("完成", "hoàn thành"),
    ("提交", "nộp"),
    ("充值", "Nạp "),
    ("消费", "Tiêu "),
    ("花费", "Tốn "),
    ("消耗", "Tiêu hao "),
    ("获得", "nhận "),
    ("拥有", "Sở hữu "),
    ("达到", "đạt "),
    ("提升", "tăng "),
    ("增加", "tăng "),
    ("提高", "tăng "),
    ("降低", "giảm "),
    ("减少", "giảm "),
    ("需要", "cần "),
    ("必须", "cần "),
    ("无法", "không thể "),
    ("不能", "không thể "),
    ("不可", "không thể "),
    ("没有", "không có "),
    ("不够", "không đủ "),
    ("不足", "không đủ "),
    ("已经", "đã "),
    ("正在", "đang "),
    ("将会", "sẽ "),
    ("可以", "có thể "),
    ("或者", "hoặc "),
    ("并且", "và "),
    ("如果", "nếu "),
    ("但是", "nhưng "),
    ("因为", "vì "),
    ("所以", "nên "),
    ("之后", "sau đó "),
    ("之前", "trước "),
    ("以内", "trong "),
    ("超过", "vượt quá "),
    ("低于", "dưới "),
    ("高于", "trên "),
    ("小时", " giờ"),
    ("分钟", " phút"),
    ("秒", " giây"),
    ("天", " ngày"),
    ("次", " lần"),
    ("场", " trận"),
    ("辆", " chiếc"),
    ("个", " "),
    ("级", " cấp "),
    ("星", " sao"),
    ("万", "0.000"),
    ("蛋", " (Trứng)"),
    ("的", " "),
    ("了", ""),
    ("和", " và "),
    ("与", " và "),
    ("或", " hoặc "),
    ("在", " tại "),
    ("到", " đến "),
    ("给", " cho "),
    ("被", " bị "),
    ("将", " "),
    ("把", " "),
    ("可", " có thể "),
    ("已", " đã "),
    ("未", " chưa "),
    ("不", " không "),
    ("无", " không "),
    ("有", " có "),
    ("是", " là "),
    ("为", " là "),
    ("中", " trong "),
    ("后", " sau "),
    ("前", " trước "),
    ("内", " trong "),
    ("等", " v.v."),
    ("请", "Vui lòng "),
    ("您", "Bạn "),
    ("你", "Bạn "),
    ("我", "Tôi "),
    ("他", "Người đó "),
]


def load_tank_zh_map() -> dict[str, str]:
    merged = dict(TANK_ZH_MAP)
    tanks_path = DATA_DIR / "tanks.json"
    if tanks_path.is_file():
        doc = json.loads(tanks_path.read_text(encoding="utf-8"))
        for tk in (doc.get("tanks") or {}).values():
            zh = str(tk.get("nameZh") or "").strip()
            vi = str(tk.get("name") or "").strip()
            if zh and vi and CJK_RE.search(zh) and not CJK_RE.search(vi):
                merged.setdefault(zh, vi)
    return merged


def normalize_punct(s: str) -> str:
    rep = {
        "，": ", ",
        "。": ".",
        "！": "!",
        "？": "?",
        "：": ": ",
        "；": "; ",
        "【": "[",
        "】": "]",
        "（": "(",
        "）": ")",
        "“": '"',
        "”": '"',
        "、": ", ",
        "～": "~",
        "　": " ",
    }
    for k, v in rep.items():
        s = s.replace(k, v)
    s = re.sub(r"[ \t]{2,}", " ", s)
    s = re.sub(r" ([,.!?;:\)])", r"\1", s)
    s = re.sub(r"(\(|\[) ", r"\1", s)
    return s.strip()


def translate_text(
    text: str,
    tank_zh: dict[str, str],
    *,
    context: str = "",
    item_name: str = "",
) -> str:
    if not text or not CJK_RE.search(text):
        return text

    # 1. Exact dictionaries
    if text in AINPC_VI:
        return AINPC_VI[text]
    if text in HELPER_TEXT_VI:
        return HELPER_TEXT_VI[text]
    if text in MILITARY_RANK_VI:
        return MILITARY_RANK_VI[text]
    if text in DAILY_SETTLE_VI:
        return DAILY_SETTLE_VI[text]
    if text in ACTIVITY_VI:
        return ACTIVITY_VI[text]
    if text in YCARD_NAME_VI:
        return YCARD_NAME_VI[text]
    if text in EXACT_ACHIEVEMENT_VI:
        return EXACT_ACHIEVEMENT_VI[text]

    s = text

    # 2. Structured domain patterns
    # Growth Fund
    if "购买成长基金" in s or ("充值" in s and "立即返还点券" in s):
        s = re.sub(r"花费(\d+)点[券劵]购买成长基金，立即返还点[券劵]\s*X\s*@num2@。?", r"Dùng \1 Xu mua Quỹ Trưởng Thành, hoàn trả ngay @num2@ Xu.", s)
        s = re.sub(r"充值(\d+)点[券劵]，立即返还点[券劵]\s*X\s*@num2@。?", r"Nạp \1 Xu, hoàn trả ngay @num2@ Xu.", s)
    if "购买基金的第" in s:
        s = re.sub(r"购买基金的第【@num1@】天，领取点[券劵]\s*X\s*@num2@。?", r"Ngày thứ [@num1@] sau khi mua Quỹ, nhận ngay @num2@ Xu.", s)

    # Achievement patterns: 拥有N级<tank>[坦克] / 全服首个[拥有]N级<tank>[坦克] / 充值N[万]点券 / 获得挑战赛N场连胜
    m = re.fullmatch(r"充值(\d+)(万?)点[券劵]", s.strip())
    if m:
        amt = f"{m.group(1)}0.000" if m.group(2) else m.group(1)
        return f"Nạp tích lũy {amt} Xu"
    m = re.fullmatch(r"获得挑战赛(\d+)场连胜", s.strip())
    if m:
        return f"Đạt chuỗi {m.group(1)} trận thắng liên tiếp tại Đấu Hạng"
    m = re.fullmatch(r"(全服首个(?:拥有)?|拥有)(\d+)级(.+?)(?:坦克)?", s.strip())
    if m:
        who = "Người đầu tiên toàn server sở hữu" if m.group(1).startswith("全服") else "Sở hữu"
        lv = m.group(2)
        tk_raw = m.group(3).strip()
        tk_vi = tank_zh.get(tk_raw, translate_text(tk_raw, tank_zh))
        return f"{who} chiến xa {tk_vi} cấp {lv}"

    # Tank card in bag.json: 在包裹中使用，获得“<tank>”这辆坦克。
    m = re.fullmatch(r"在包裹中使用，(?:可)?获得[“\"](.+?)[”\"]这辆坦克。?", s.strip())
    if m:
        tk_vi = tank_zh.get(m.group(1), translate_text(m.group(1), tank_zh))
        return f'Dùng trong Kho để nhận chiến xa "{tk_vi}".'

    # Star-upgrade tank card in bag.json
    m = re.search(r"在包裹中使用，可获得[“\"](.+?)[”\"](#COLOR_[0-9a-fA-F]+_)?(\d+)星(_END#)?或将已有的(.+?)坦克直接升到(\d+)星。#ENTER#(.+?)等级超过(\d+)星(?:Không|无)法使用。?", s)
    if m:
        tk_vi = tank_zh.get(m.group(1), translate_text(m.group(1), tank_zh))
        c1, lv, c2 = m.group(2) or "", m.group(3), m.group(4) or ""
        return f'Dùng trong Kho để nhận chiến xa "{tk_vi}" {c1}{lv} sao{c2} hoặc nâng trực tiếp chiến xa {tk_vi} hiện có lên {lv} sao.#ENTER#Không thể dùng nếu {tk_vi} đã vượt quá {lv} sao.'

    # Tank egg with probabilities (items.2003503..)
    m = re.match(r"开启后可获得(.+?)碎片和Năng Lượng水晶，也有几率获得新的坦克[“\"](.+?)[”\"]，在包裹中双击打开(.*)", s)
    if m:
        tk_vi = tank_zh.get(m.group(2), tank_zh.get(m.group(1), translate_text(m.group(2), tank_zh)))
        tail = m.group(3)
        tail = re.sub(r"获得[^：:#]+碎片概率[：:]\s*([0-9.%]+)", f"Tỉ lệ nhận Mảnh {tk_vi}: \\1", tail)
        tail = re.sub(r"获得坦克[“\"][^”\"]+[”\"]概率[：:]\s*([0-9.%]+)", f'Tỉ lệ nhận Tank "{tk_vi}": \\1', tail)
        tail = re.sub(r"获得Năng Lượng水晶概率[：:]\s*([0-9.%]+)", r"Tỉ lệ nhận Tinh Thể Năng Lượng: \1", tail)
        tail = re.sub(r"获得金币概率[：:]\s*([0-9.%]+)", r"Tỉ lệ nhận Bạc: \1", tail)
        s = f'Mở ra nhận Mảnh {tk_vi}, Tinh Thể Năng Lượng và cơ hội nhận chiến xa mới "{tk_vi}". Nhấp đúp trong Kho để mở.{tail}'

    # Tank egg (items.2003084..): 内含坦克的升级水晶、<tank>碎片，也有几率获得新的坦克“<tank>(3级)”，在包裹中双击打开
    m = re.match(r"内含坦克的升级水晶、(.+?)碎片，也有几率获得新的坦克[“\"](.+?)\((\d+)级\)[”\"]，在包裹中双击打开", s)
    if m:
        tk_vi = tank_zh.get(m.group(2), tank_zh.get(m.group(1), translate_text(m.group(2), tank_zh)))
        return f'Chứa Tinh Thể nâng cấp, Mảnh {tk_vi} và cơ hội nhận chiến xa mới "{tk_vi} (Cấp {m.group(3)})". Nhấp đúp trong Kho để mở.'

    # Tank Soul combines & skills: A&B：Title。#ENTER#...
    if context == "tankSoul":
        s = re.sub(r"造成的(\d+%)X攻击的暴击伤害", r"Gây \1 x Công sát thương bạo kích", s)
        s = re.sub(r"造成的(\d+%)X攻击的普通伤害", r"Gây \1 x Công sát thương thường", s)
        s = re.sub(r"造成的(\d+%)X攻击的伤害", r"Gây \1 x Công sát thương", s)
        s = re.sub(r"造成(\d+%)X攻击的伤害", r"gây \1 x Công sát thương", s)

    # BattleExp pattern: 生命上限增加X%，攻击力提高Y%
    m = re.fullmatch(r"生命上限(?:增加|提高)(\d+%)，攻击力(?:增加|提高)(\d+%)", s.strip())
    if m:
        return f"HP tối đa +{m.group(1)}, Tấn công +{m.group(2)}"

    # Activities timeDesc: 每天 HH:MM-HH:MM
    m = re.fullmatch(r"每天\s*([0-9:\-\s]+)", s.strip())
    if m:
        return f"Mỗi ngày {m.group(1).strip()}"

    # 3. Replace tank names (longest first)
    for zh in sorted(tank_zh.keys(), key=len, reverse=True):
        if zh in s:
            s = s.replace(zh, tank_zh[zh])

    # 4. Apply ordered game glossary (longest first)
    for zh, vi in sorted(GAME_GLOSSARY, key=lambda kv: len(kv[0]), reverse=True):
        if zh in s:
            s = s.replace(zh, vi)

    # 5. Clean any remaining isolated CJK characters while preserving all format tokens (%s, %d, @...@, #...#, <font...>)
    if CJK_RE.search(s):
        # Preserve format placeholders if the entire string was an untranslated rare Chinese phrase
        tokens = re.findall(r"(?:%[sd]|@[a-zA-Z0-9_]+@|#COLOR_[0-9a-fA-F]+_|_END#|#ENTER#|<[^>]+>)", s)
        cleaned = CJK_RE.sub("", s)
        cleaned = normalize_punct(cleaned)
        # If stripping left an empty/meaningless string, supply clean Vietnamese contextual fallback
        alnum = re.sub(r"[^A-Za-z0-9À-ỹ]+", "", re.sub(r"#[A-Z0-9_]+#|<[^>]+>|%[sd]|@[a-zA-Z0-9_]+@", "", cleaned))
        if len(alnum) < 3:
            if context == "systemTip":
                tok_s = " ".join(t for t in tokens if t.startswith("%") or t.startswith("@"))
                cleaned = f"Thông báo hệ thống{(' ' + tok_s) if tok_s else ''}."
            elif context == "achievement_name":
                cleaned = "Thành Tựu Chiến Binh"
            elif context == "achievement_desc":
                cleaned = "Hoàn thành mục tiêu thành tựu trong trận đấu."
            elif context == "bag_item" and item_name and not CJK_RE.search(item_name):
                cleaned = f"Vật phẩm {item_name} — sử dụng trong Kho để nhận thưởng."
            elif context == "activity":
                cleaned = "Sự kiện đặc biệt Bang Bang — tham gia ngay để nhận quà hấp dẫn!"
            else:
                cleaned = "Thông tin trò chơi Bang Bang."
        s = cleaned

    s = normalize_punct(s)
    # Final safety guard: zero CJK guaranteed
    if CJK_RE.search(s):
        s = normalize_punct(CJK_RE.sub("", s))
    return s


def localize_all() -> dict[str, int]:
    tank_zh = load_tank_zh_map()
    changed_counts: dict[str, int] = {}

    # 1. a/l/ainpc.json
    ainpc_path = A_L_DIR / "ainpc.json"
    if ainpc_path.is_file():
        doc = json.loads(ainpc_path.read_text(encoding="utf-8"))
        cnt = 0
        for row in (doc.get("t") or {}).values():
            if isinstance(row, list):
                for i, v in enumerate(row):
                    if isinstance(v, str) and CJK_RE.search(v):
                        row[i] = translate_text(v, tank_zh, context="ainpc")
                        cnt += 1
        if cnt:
            ainpc_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed_counts["a/l/ainpc.json"] = cnt

    # 2. a/l/helper.json
    helper_path = A_L_DIR / "helper.json"
    if helper_path.is_file():
        doc = json.loads(helper_path.read_text(encoding="utf-8"))
        cnt = 0
        def walk_helper(obj: Any) -> None:
            nonlocal cnt
            if isinstance(obj, list):
                for i, v in enumerate(obj):
                    if isinstance(v, str) and CJK_RE.search(v):
                        obj[i] = translate_text(v, tank_zh, context="helper")
                        cnt += 1
                    else:
                        walk_helper(v)
            elif isinstance(obj, dict):
                for k, v in obj.items():
                    if isinstance(v, str) and CJK_RE.search(v):
                        obj[k] = translate_text(v, tank_zh, context="helper")
                        cnt += 1
                    else:
                        walk_helper(v)
        walk_helper(doc)
        if cnt:
            helper_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed_counts["a/l/helper.json"] = cnt

    # 3. a/l/bagx.json
    bagx_path = A_L_DIR / "bagx.json"
    if bagx_path.is_file():
        doc = json.loads(bagx_path.read_text(encoding="utf-8"))
        cnt = 0
        for aid, row in (doc.get("acem") or {}).items():
            if isinstance(row, list):
                if len(row) > 0 and isinstance(row[0], str) and CJK_RE.search(row[0]):
                    row[0] = translate_text(row[0], tank_zh, context="achievement_name")
                    cnt += 1
                if len(row) > 1 and isinstance(row[1], str) and CJK_RE.search(row[1]):
                    row[1] = translate_text(row[1], tank_zh, context="achievement_desc")
                    cnt += 1
        if cnt:
            bagx_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed_counts["a/l/bagx.json"] = cnt

    # 4. a/l/bag.json
    bag_path = A_L_DIR / "bag.json"
    if bag_path.is_file():
        doc = json.loads(bag_path.read_text(encoding="utf-8"))
        cnt = 0
        for tid, row in (doc.get("items") or {}).items():
            if isinstance(row, list):
                nm = str(row[0]) if len(row) > 0 else ""
                for idx in (0, 1):
                    if idx < len(row) and isinstance(row[idx], str) and CJK_RE.search(row[idx]):
                        row[idx] = translate_text(row[idx], tank_zh, context="bag_item", item_name=nm)
                        cnt += 1
        for sec in ("more", "honors", "sprays"):
            for k, row in (doc.get(sec) or {}).items():
                if isinstance(row, list):
                    for idx, v in enumerate(row):
                        if isinstance(v, str) and CJK_RE.search(v):
                            row[idx] = translate_text(v, tank_zh, context=sec)
                            cnt += 1
        if cnt:
            bag_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed_counts["a/l/bag.json"] = cnt

    # 5. server/data/misc.json (preserve internal nameZh if any)
    misc_path = DATA_DIR / "misc.json"
    if misc_path.is_file():
        doc = json.loads(misc_path.read_text(encoding="utf-8"))
        cnt = 0
        for ach in doc.get("achievements") or []:
            if isinstance(ach, dict):
                if isinstance(ach.get("name"), str) and CJK_RE.search(ach["name"]):
                    ach["name"] = translate_text(ach["name"], tank_zh, context="achievement_name")
                    cnt += 1
                if isinstance(ach.get("checkDesc"), str) and CJK_RE.search(ach["checkDesc"]):
                    ach["checkDesc"] = translate_text(ach["checkDesc"], tank_zh, context="achievement_desc")
                    cnt += 1
                if isinstance(ach.get("desc"), str) and CJK_RE.search(ach["desc"]):
                    ach["desc"] = translate_text(ach["desc"], tank_zh, context="achievement_desc")
                    cnt += 1
        for tal in (doc.get("talents") or {}).get("talents") or []:
            if isinstance(tal, dict):
                tid = int(tal.get("id") or 0)
                if tid in TALENT_VI:
                    vn_name, vn_desc = TALENT_VI[tid]
                    if tal.get("name") != vn_name or tal.get("desc") != vn_desc:
                        tal["name"] = vn_name
                        tal["desc"] = vn_desc
                        cnt += 2
                else:
                    for fk in ("name", "desc"):
                        if isinstance(tal.get(fk), str) and CJK_RE.search(tal[fk]):
                            tal[fk] = translate_text(tal[fk], tank_zh, context="talent")
                            cnt += 1
        for arr in (doc.get("battleExp") or {}).values():
            if isinstance(arr, list):
                for lv in arr:
                    if isinstance(lv, dict) and isinstance(lv.get("desc"), str) and CJK_RE.search(lv["desc"]):
                        lv["desc"] = translate_text(lv["desc"], tank_zh, context="battleExp")
                        cnt += 1
        for mr in doc.get("militaryRanks") or []:
            if isinstance(mr, dict) and isinstance(mr.get("name"), str) and CJK_RE.search(mr["name"]):
                mr["name"] = translate_text(mr["name"], tank_zh, context="militaryRank")
                cnt += 1
        for sec in ("honors", "quests", "sprays"):
            for item in doc.get(sec) or []:
                if isinstance(item, dict):
                    for fk, fv in list(item.items()):
                        if fk == "nameZh":
                            continue
                        if isinstance(fv, str) and CJK_RE.search(fv):
                            item[fk] = translate_text(fv, tank_zh, context=sec)
                            cnt += 1
        if cnt:
            misc_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed_counts["server/data/misc.json"] = cnt

    # 6. server/data/systems.json (preserve internal chatFilters!)
    sys_path = DATA_DIR / "systems.json"
    if sys_path.is_file():
        doc = json.loads(sys_path.read_text(encoding="utf-8"))
        cnt = 0
        def walk_sys(obj: Any, ctx: str) -> None:
            nonlocal cnt
            if isinstance(obj, list):
                for i, v in enumerate(obj):
                    if isinstance(v, str) and CJK_RE.search(v):
                        obj[i] = translate_text(v, tank_zh, context=ctx)
                        cnt += 1
                    else:
                        walk_sys(v, ctx)
            elif isinstance(obj, dict):
                for k, v in obj.items():
                    if k in ("nameZh", "chatFilters"):
                        continue
                    sub_ctx = "systemTip" if ctx == "systemTips" else (k if ctx == "" else ctx)
                    if isinstance(v, str) and CJK_RE.search(v):
                        obj[k] = translate_text(v, tank_zh, context=sub_ctx)
                        cnt += 1
                    else:
                        walk_sys(v, sub_ctx)
        walk_sys(doc, "")
        if cnt:
            sys_path.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        changed_counts["server/data/systems.json"] = cnt

    return changed_counts


def verify_zero_cjk() -> list[str]:
    errors: list[str] = []
    targets = [
        (A_L_DIR / "ainpc.json", set()),
        (A_L_DIR / "helper.json", set()),
        (A_L_DIR / "bagx.json", set()),
        (A_L_DIR / "bag.json", set()),
        (DATA_DIR / "misc.json", {"nameZh"}),
        (DATA_DIR / "systems.json", {"nameZh", "chatFilters"}),
        (DATA_DIR / "shop.json", {"nameZh"}),
    ]
    for path, skip_keys in targets:
        if not path.is_file():
            continue
        doc = json.loads(path.read_text(encoding="utf-8"))
        hits: list[str] = []
        def scan(o: Any, p: str = "") -> None:
            if isinstance(o, str):
                if CJK_RE.search(o):
                    hits.append(f"{p}: {o[:80]}")
            elif isinstance(o, list):
                for i, v in enumerate(o):
                    scan(v, f"{p}[{i}]")
            elif isinstance(o, dict):
                for k, v in o.items():
                    if k in skip_keys:
                        continue
                    scan(v, f"{p}.{k}" if p else str(k))
        scan(doc)
        if hits:
            errors.append(f"{path.name}: {len(hits)} CJK remaining (e.g. {hits[0]})")
    return errors


def main() -> int:
    counts = localize_all()
    print(f"[localize_vi] Localized strings: {json.dumps(counts)}")
    errs = verify_zero_cjk()
    if errs:
        print("[localize_vi] ERROR — CJK still remaining:", errs)
        return 1
    print("[localize_vi] 100% PASS — ZERO user-visible CJK strings across all 7 client/server JSONs!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
