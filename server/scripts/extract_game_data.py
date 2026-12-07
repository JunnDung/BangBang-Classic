#!/usr/bin/env python3
"""
Extract official Bang Bang game data from:
  1. D:\\Github\\BangBang_Offline-main\\data\\xmlpack\\*.xml (98 official XML tables)
  2. D:\\Github\\BangBang_Offline-main\\data\\bangbang.sqlite3 (cosmetic shop, captures)
  3. D:\\Github\\BangBang_Offline-main\\server\\normal_shop_catalog.json (shop offers & boxes)
  4. server/public/godot/a/ (Vietnamese localized JSONs + 132 map.json headers + FX/skill indexes)

Outputs clean, compact JSON files under server/data/:
  - tanks.json
  - skills.json
  - buffs.json
  - maps.json
  - npcs.json
  - items.json
  - shop.json
  - misc.json
"""

from __future__ import annotations

import glob
import json
import os
import re
import sqlite3
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
SERVER_DIR = SCRIPT_DIR.parent
ROOT_DIR = SERVER_DIR.parent
OUT_DIR = SERVER_DIR / "data"

OFFLINE_DIR = Path(os.environ.get("BANGBANG_OFFLINE_DIR", r"D:\Github\BangBang_Offline-main"))
XML_DIR = OFFLINE_DIR / "data" / "xmlpack"
SQLITE_PATH = OFFLINE_DIR / "data" / "bangbang.sqlite3"
NORMAL_SHOP_PATH = OFFLINE_DIR / "server" / "normal_shop_catalog.json"
PVE_BALANCE_PATH = OFFLINE_DIR / "server" / "pve_balance_config.json"
WORLD_BOSS_MAP_PATH = OFFLINE_DIR / "server" / "world_boss_map_40002.json"
WORLD_BOSS_CHANGES_PATH = OFFLINE_DIR / "server" / "world_boss_template_changes.json"

ASSET_DIR = SERVER_DIR / "public" / "godot" / "a"
LOBBY_DIR = ASSET_DIR / "l"
MAPS_DIR = ASSET_DIR / "m"

LINK_BULLET_IDS = {352501, 474501, 475501, 391211, 991211, 328401}
TRACE_BULLET_IDS = {300, 301}
BUFF_STEALTH_IDS = {
    4301, 30105, 305202, 307132, 322201, 322303, 330131, 345403, 358902, 368403,
    376111, 384208, 390201, 390304, 393311, 401202, 443201, 443303, 444201, 444303,
    451403, 452403, 458201, 458303, 470131, 476202, 490902, 510501, 510502, 510503,
    510504, 510505, 510506, 510507, 510508, 510509, 608403, 651403, 676111, 10001002, 10300072,
}
# Exact status buff arrays from client_godot/battle/battle_state.gd:62-75, 3124
BUFF_DISAPPEAR_IDS = {
    310302, 326304, 329304, 330143, 339336, 344104, 349302, 354404, 356302, 357402,
    367303, 371306, 371401, 375302, 375306, 384311, 384333, 404351, 439336, 450104,
    459304, 462304, 463302, 464302, 470143, 471104, 472336, 481404, 482404, 485302,
    486302, 487402, 488402, 607303, 611302, 612306, 612401, 971306, 971401, 613304,
    675302, 675306, 9375306,
}
BUFF_REVERSAL_IDS = {
    319311, 380126, 619131, 619302, 680126, 10001381, 10200561, 10200891,
}
NO_COLLIDE_IDS = {
    392302, 402, 403, 406, 104401, 511111, 309207, 309210, 309215, 402207, 402210,
    402215, 321202, 321205, 321303, 621202, 621205, 621303, 322304, 443304, 444304,
    458304, 469210, 332210, 339204, 339206, 341201, 341202, 341203, 442201, 442202,
    442203, 344206, 450206, 471206, 348204, 460204, 461204, 648204, 354126, 481126,
    482126, 356303, 485303, 486303, 357208, 487208, 488208, 371123, 371124, 612123,
    612124, 372102, 372103, 614102, 614103, 374413, 674413, 375101, 375102, 675101,
    675102, 380214, 380215, 380302, 680214, 680215, 680302, 382304, 407321, 439204,
    439206, 472204, 472206, 390104, 391214, 330135, 330310, 470135, 470310,
}
COSMIC_BASE = 7000
COSMIC_MAPS = {
    1: 504, 2: 505, 3: 403, 4: 702, 5: 30103, 6: 404, 7: 211, 8: 703, 9: 504, 10: 31203,
    11: 302, 12: 702, 13: 31201, 14: 212, 15: 31303, 16: 301, 17: 301, 18: 31501, 19: 211, 20: 31503,
    21: 502, 22: 701, 23: 31401, 24: 212, 25: 30103, 26: 602, 27: 601, 28: 31201, 29: 502, 30: 31302,
}
# Exact PVE Chapters 1-9 catalog (49 Normal + 44 Hard aliases from pve_catalog.py)
PVE_CHAPTERS: dict[int, tuple[int, ...]] = {
    1: (201, 204, 205, 203, 206),
    2: (211, 212, 213, 401, 402, 403),
    3: (404, 405, 406, 301, 302, 303),
    4: (701, 702, 703, 304, 305, 306),
    5: (501, 502, 503, 504, 505, 506),
    6: (601, 602, 603, 30101, 30102, 30103),
    7: (31201, 31202, 31203, 31301, 31302, 31303),
    8: (31401, 31402, 31403, 31501, 31502, 31503),
    9: (31601, 31602),
}
PVE_HARD_TO_NORMAL: dict[int, int] = {
    5211: 211, 5212: 212, 5213: 213, 5401: 401, 5402: 402, 5403: 403,
    5404: 404, 5405: 405, 5406: 406, 5301: 301, 5302: 302, 5303: 303,
    5701: 701, 5702: 702, 5703: 703, 5304: 304, 5305: 305, 5306: 306,
    5501: 501, 5502: 502, 5503: 503, 5504: 504, 5505: 505, 5506: 506,
    5601: 601, 5602: 602, 5603: 603, 31101: 30101, 31102: 30102, 31103: 30103,
    32201: 31201, 32202: 31202, 32203: 31203, 32301: 31301, 32302: 31302, 32303: 31303,
    32401: 31401, 32402: 31402, 32403: 31403, 32501: 31501, 32502: 31502, 32503: 31503,
    32601: 31601, 32602: 31602,
}
PVE_NAMES: dict[int, str] = {
    201: "Lính đánh thuê gian ác", 204: "Đột kích sấm sét", 205: "Trận chiến quyết liệt",
    203: "Mỏ vàng", 206: "Anh hùng cứu mỹ nhân",
    211: "Thoát khỏi trại giam", 212: "Nhảy vực cầu sinh", 213: "Thoát khỏi miệng hổ",
    401: "Tàu ngầm đáng sợ", 402: "Con đường dũng sĩ", 403: "Nhện đấu Tank Siêu Cấp",
    404: "Truy kích cường địch", 405: "Bảo vệ cầu", 406: "Xe lửa cuồng bạo",
    301: "Cuộc chiến bờ biển", 302: "Phá hủy đạn đạo", 303: "Chiến hạm trọng yếu",
    701: "Sân bay gặp nạn", 702: "Nhà ga phục kích", 703: "Chiến hạm cuồng phong",
    304: "Rừng dã chiến", 305: "Công xưởng tank", 306: "Tank cuồng bạo",
    501: "Người ngoài hành tinh xâm lược", 502: "Giải cứu sinh tử", 503: "Thu hồi trạm không gian",
    504: "Phản công tuyệt địa", 505: "Đại chiến người ngoài hành tinh", 506: "Trận chiến thủ lĩnh",
    601: "Giải cứu nữ vương", 602: "Thu hồi động cơ", 603: "Chiến binh Sith",
    30101: "Người phán quyết", 30102: "Behemoth Tinh Không", 30103: "Bá Tước Dooku",
    31201: "Resident Evil", 31202: "Tìm kiếm bệnh dịch", 31203: "Lính sinh hóa",
    31301: "Thành phố chết", 31302: "Red Bee", 31303: "Sống hay chết",
    31401: "Hoang mạc chết chóc", 31402: "Căn cứ hoang mạc", 31403: "Bình minh đẫm máu",
    31501: "Trở lại thành phố", 31502: "Bóng ma căn cứ", 31503: "Nguồn gốc tận thế",
    31601: "Mê cung kinh hoàng", 31602: "Nữ thần báo thù",
}
PVE_CITIES: dict[int, int] = {
    201: 10100, 204: 10200, 205: 10300, 203: 10400, 206: 10500,
    211: 20100, 212: 20200, 213: 20300, 401: 20400, 402: 20500, 403: 20600,
    404: 30100, 405: 30200, 406: 30300, 301: 30400, 302: 30500, 303: 30600,
    701: 40100, 702: 40200, 703: 40300, 304: 40400, 305: 40500, 306: 40600,
    501: 50100, 502: 50200, 503: 50300, 504: 50400, 505: 50500, 506: 50600,
    601: 60100, 602: 60200, 603: 60300, 30101: 60400, 30102: 60500, 30103: 60600,
    31201: 70100, 31202: 70200, 31203: 70300, 31301: 70400, 31302: 70500, 31303: 70600,
    31401: 80100, 31402: 80200, 31403: 80300, 31501: 80400, 31502: 80500, 31503: 80600,
    31601: 90100, 31602: 90200,
}
PVE_CHAPTER_FALLBACK_BOSS: dict[int, int] = {
    1: 1120, 2: 422, 3: 348, 4: 1332, 5: 566, 6: 3110312, 7: 3120106, 8: 3150311, 9: 3160211,
}


def simplify_route(pts: list[Any]) -> list[list[int]]:
    if not pts:
        return []
    clean = [[int(p[0]), int(p[1])] for p in pts if isinstance(p, (list, tuple)) and len(p) >= 2]
    if len(clean) <= 2:
        return clean
    out = [clean[0]]
    for i in range(1, len(clean) - 1):
        b, p, a = clean[i - 1], clean[i], clean[i + 1]
        if (p[0] - b[0], p[1] - b[1]) != (a[0] - p[0], a[1] - p[1]):
            out.append(p)
    out.append(clean[-1])
    return out


def parse_int(val: Any, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        return int(val)
    except (ValueError, TypeError):
        try:
            return int(float(val))
        except (ValueError, TypeError):
            return default


def parse_float(val: Any, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    try:
        return float(val)
    except (ValueError, TypeError):
        return default


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def write_json(path: Path, data: Any) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


def parse_xml_table(filename: str) -> list[dict[str, str]]:
    path = XML_DIR / filename
    if not path.exists():
        print(f"  [WARN] Missing XML: {path}")
        return []
    tree = ET.parse(path)
    root = tree.getroot()
    # Structure: <LocalDatas><LocalData><g_*><entry>...</entry></g_*></LocalData></LocalDatas>
    rows: list[dict[str, str]] = []
    local_datas = list(root)
    if not local_datas:
        return rows
    containers = list(local_datas[0])
    if not containers:
        return rows
    for entry in containers[0]:
        row: dict[str, str] = {}
        if entry.attrib:
            row.update(entry.attrib)
        for child in entry:
            if child.text is not None:
                row[child.tag] = child.text
        rows.append(row)
    return rows


def clean_bb_text(s: str) -> str:
    if not s:
        return ""
    return s.strip()


def load_asset_catalogs() -> dict[str, Any]:
    return {
        "asset_index": read_json(ASSET_DIR / "index.json", {}),
        "fx_index": read_json(ASSET_DIR / "e" / "index.json", {}),
        "info_index": read_json(ASSET_DIR / "i" / "index.json", {}),
        "lobby_index": read_json(LOBBY_DIR / "index.json", {}),
        "garage": read_json(LOBBY_DIR / "garage.json", {}),
        "garagex": read_json(LOBBY_DIR / "garagex.json", {}),
        "bag": read_json(LOBBY_DIR / "bag.json", {}),
        "bagx": read_json(LOBBY_DIR / "bagx.json", {}),
        "quest": read_json(LOBBY_DIR / "quest.json", {}),
        "crystal": read_json(LOBBY_DIR / "crystal.json", {}),
        "crystalx": read_json(LOBBY_DIR / "crystalx.json", {}),
        "rank": read_json(LOBBY_DIR / "rank.json", {}),
        "bxh": read_json(LOBBY_DIR / "bxh.json", {}),
        "events": read_json(LOBBY_DIR / "events.json", {}),
        "eventsx": read_json(LOBBY_DIR / "eventsx.json", {}),
        "fair": read_json(LOBBY_DIR / "fair.json", {}),
        "helper": read_json(LOBBY_DIR / "helper.json", {}),
    }


def apply_world_boss_changes(table_name: str, rows: list[dict[str, str]]) -> list[dict[str, str]]:
    changes = read_json(WORLD_BOSS_CHANGES_PATH, [])
    if not changes:
        return rows
    result = [dict(r) for r in rows]
    for ch in changes:
        if ch.get("table") != table_name:
            continue
        key = ch.get("key", {})
        found = [r for r in result if all(r.get(k) == v for k, v in key.items())]
        if ch.get("operation") == "insert":
            if not found:
                new_row = {k: str(v["after"]) for k, v in ch.get("fields", {}).items() if v.get("after") is not None}
                result.append(new_row)
        elif found:
            row = found[0]
            for field, vals in ch.get("fields", {}).items():
                if vals.get("after") is None:
                    row.pop(field, None)
                else:
                    row[field] = str(vals["after"])
    return result


def extract_tanks(cat: dict[str, Any]) -> dict[str, Any]:
    base_rows = parse_xml_table("TankBaseTemplate_table.xml")
    up_rows = parse_xml_table("TankUpTemplate_table.xml")
    stth_rows = parse_xml_table("TankStrengthenTemplate_table.xml")
    ext_rows = parse_xml_table("TankExternalTemplate_table.xml")
    skin_attr_rows = parse_xml_table("TankSkinAttrTemplate_table.xml")
    skin_qual_rows = parse_xml_table("SkinQualityAttrTemplate_table.xml")

    garage = cat["garage"]
    garagex = cat["garagex"]
    lobby_tanks: dict[str, str] = cat["lobby_index"].get("tanks", {})
    killer_tips: dict[str, str] = cat["lobby_index"].get("killer_tips", {})
    asset_tanks: dict[str, int] = cat["asset_index"].get("tanks", {})
    fx_preload: dict[str, list[int]] = cat["fx_index"].get("preload", {}).get("tanks", {})
    normal_bullets = set(garage.get("normal_bullets", []))

    # 1. Index TankUpTemplate by (tankId, level)
    up_by_tank: dict[int, dict[int, dict[str, Any]]] = {}
    for r in up_rows:
        tid = parse_int(r.get("nTankId"))
        lv = parse_int(r.get("nLevel"), 1)
        if tid <= 0:
            continue
        cost = []
        for idx in range(1, 5):
            iid = parse_int(r.get(f"nItemId{idx}"))
            cnt = parse_int(r.get(f"iItemCount{idx}"))
            if iid > 0 and cnt > 0:
                cost.append([iid, cnt])
        up_by_tank.setdefault(tid, {})[lv] = {
            "externalId": parse_int(r.get("nExternal")),
            "hp": parse_int(r.get("iHp")),
            "attack": parse_int(r.get("iAttack")),
            "egAttack": parse_int(r.get("iEgAtk")),
            "centesis": parse_int(r.get("iCentesis")),
            "egCentesis": parse_int(r.get("iEgCtsis")),
            "armor": parse_int(r.get("iArmor")),
            "egArmor": parse_int(r.get("iEgArmor")),
            "fireIntervalMs": parse_int(r.get("iFireInterv"), 750),
            "speed": parse_int(r.get("iSpeed"), 165),
            "mp": parse_int(r.get("iMp"), 0),
            "mpRecover": parse_int(r.get("iMpRecover"), 0),
            "mpRecInterv": parse_int(r.get("iMpRecInterv"), 0),
            "fireRange": parse_int(r.get("nFireRange"), 480),
            "salePrice": parse_int(r.get("iSalePrice")),
            "enterSkill": parse_int(r.get("nEnterSkill")),
            "upCost": cost,
        }

    # Merge garage.json levels & ups costs (authoritative for Vietnamese client + extra tanks)
    g_costs: list[list[int]] = garage.get("costs", [])

    def decode_cost_idx(cidx: int) -> list[list[int]]:
        if 0 <= cidx < len(g_costs):
            row = g_costs[cidx]
            out = []
            for i in range(0, min(4, len(row)) - 1, 2):
                if int(row[i]) > 0 and int(row[i + 1]) > 0:
                    out.append([int(row[i]), int(row[i + 1])])
            return out
        return []

    for tid_s, lv_map in garage.get("levels", {}).items():
        tid = parse_int(tid_s)
        if tid <= 0:
            continue
        t_levels = up_by_tank.setdefault(tid, {})
        ups_map = garage.get("ups", {}).get(tid_s, {})
        for lv_s, arr in lv_map.items():
            lv = parse_int(lv_s, 1)
            if len(arr) < 11:
                continue
            cur = t_levels.get(lv, {})
            cur.update({
                "hp": int(arr[0]),
                "attack": int(arr[1]),
                "egAttack": int(arr[2]),
                "centesis": int(arr[3]),
                "egCentesis": int(arr[4]),
                "armor": int(arr[5]),
                "egArmor": int(arr[6]),
                "fireIntervalMs": int(arr[7]) or cur.get("fireIntervalMs", 750),
                "speed": int(arr[8]) or cur.get("speed", 165),
                "fireRange": int(arr[9]) or cur.get("fireRange", 480),
                "externalId": int(arr[10]) or cur.get("externalId", 0),
                "mp": cur.get("mp", 0),
                "mpRecover": cur.get("mpRecover", 0),
                "mpRecInterv": cur.get("mpRecInterv", 0),
                "salePrice": cur.get("salePrice", 100),
            })
            if lv_s in ups_map:
                c = decode_cost_idx(int(ups_map[lv_s]))
                if c:
                    cur["upCost"] = c
            t_levels[lv] = cur

    # 2. Index TankStrengthenTemplate + garage.json strengthen (cumulative hp/atk bonus + cost)
    stth_by_tank: dict[str, dict[str, dict[str, Any]]] = {}
    # Prefer garage.json strengthen first because client garage_model.gd matches it verbatim
    for tid_s, lv_map in garage.get("strengthen", {}).items():
        for tlv_s, step_map in lv_map.items():
            for slv_s, arr in step_map.items():
                if len(arr) < 2:
                    continue
                cost = decode_cost_idx(int(arr[2])) if len(arr) > 2 else []
                stth_by_tank.setdefault(tid_s, {}).setdefault(tlv_s, {})[slv_s] = {
                    "hp": int(arr[0]),
                    "atk": int(arr[1]),
                    "cost": cost,
                }
    # Fill any missing rows from XML TankStrengthenTemplate
    xml_stth_raw: dict[tuple[int, int], list[tuple[int, int, int, list[list[int]]]]] = {}
    for r in stth_rows:
        tid = parse_int(r.get("nTankId"))
        tlv = parse_int(r.get("nTankLevel"), 1)
        slv = parse_int(r.get("nLevel"), 1)
        cost = []
        for idx in (1, 2):
            iid = parse_int(r.get(f"nItemId{idx}"))
            cnt = parse_int(r.get(f"iItemCount{idx}"))
            if iid > 0 and cnt > 0:
                cost.append([iid, cnt])
        xml_stth_raw.setdefault((tid, tlv), []).append(
            (slv, parse_int(r.get("nHpValue")), parse_int(r.get("nAttackValue")), cost)
        )
    for (tid, tlv), entries in xml_stth_raw.items():
        tid_s, tlv_s = str(tid), str(tlv)
        if tid_s in stth_by_tank and tlv_s in stth_by_tank[tid_s]:
            continue
        # Official TankStrengthenTemplate stores the total bonus at each nLevel (not incremental)
        entries.sort(key=lambda x: x[0])
        for slv, hp_v, atk_v, cost in entries:
            stth_by_tank.setdefault(tid_s, {}).setdefault(tlv_s, {})[str(slv)] = {
                "hp": hp_v,
                "atk": atk_v,
                "cost": cost,
            }

    # 3. Skin skill overrides (from garage.json skins) & skin normal-attack bullets (from e/index.json preload.skins)
    skin_skill_overrides: dict[str, list[int]] = {}
    for ext_s, skills in garage.get("skins", {}).items():
        if ext_s == "10614":
            continue
        if isinstance(skills, list) and any(int(x) > 0 for x in skills):
            skin_skill_overrides[ext_s] = [int(x) for x in skills]

    fx_preload_skins: dict[str, list[int]] = cat["fx_index"].get("preload", {}).get("skins", {})
    all_normal_bullets: set[int] = set(normal_bullets) | {
        int(x) for x in cat["fx_index"].get("normal_bullets", []) if int(x) > 0
    }
    skin_normal_bullets: dict[str, int] = {}
    for ext_s, arr in fx_preload_skins.items():
        if ext_s == "10614" or not isinstance(arr, list) or not arr:
            continue
        chosen_nb = 0
        for sid in arr:
            sid_i = int(sid)
            if sid_i in all_normal_bullets:
                chosen_nb = sid_i
                break
        if not chosen_nb and int(arr[0]) > 0 and (int(arr[0]) % 100 in (0, 10)):
            chosen_nb = int(arr[0])
        if chosen_nb > 0:
            skin_normal_bullets[str(ext_s)] = chosen_nb

    # Map skin itemId -> [tankId, externalId, quality]
    skin_items_map: dict[str, list[int]] = {}
    for item_s, arr in garage.get("skin_items", {}).items():
        if isinstance(arr, list) and len(arr) >= 2:
            skin_items_map[item_s] = [int(arr[0]), int(arr[1]), int(arr[2]) if len(arr) > 2 else 4]

    # Reverse index (tankId, externalId) -> itemId
    ext_to_skin_item: dict[tuple[int, int], int] = {}
    for item_s, arr in skin_items_map.items():
        ext_to_skin_item[(arr[0], arr[1])] = int(item_s)

    # 4. Build external lookup (compact)
    externals: dict[str, dict[str, Any]] = {}
    for r in ext_rows:
        eid = parse_int(r.get("nId"))
        if eid <= 0:
            continue
        externals[str(eid)] = {
            "id": eid,
            "turretId": parse_int(r.get("nCrenelId")),
            "bodyId": parse_int(r.get("nBodyId")),
            "deadMp3": r.get("szDeadMp3", ""),
            "hitMp3": r.get("szHitMp3", ""),
        }

    # 5. Build tank records merging XML TankBaseTemplate + garage.json + asset index
    base_by_id: dict[int, dict[str, str]] = {}
    for r in base_rows:
        tid = parse_int(r.get("nTankId"))
        if tid > 0:
            base_by_id[tid] = r

    all_tank_ids = sorted(
        set(base_by_id.keys())
        | {parse_int(k) for k in garage.get("tanks", {}).keys()}
        | {parse_int(k) for k in asset_tanks.keys()}
    )

    tanks: dict[str, dict[str, Any]] = {}
    for tid in all_tank_ids:
        if tid <= 0:
            continue
        tid_s = str(tid)
        xr = base_by_id.get(tid, {})
        gr = garage.get("tanks", {}).get(tid_s, {})

        name_vi = clean_bb_text(lobby_tanks.get(tid_s, ""))
        name_zh = clean_bb_text(xr.get("szName", ""))
        name = name_vi or name_zh or f"Tank {tid}"

        # Skills: [s1 (E), s2 (Space), s3 (Passive or R), s4 (R)]
        g_skills = gr.get("skills", [])
        s1 = parse_int(xr.get("nSkill1")) or (int(g_skills[0]) if len(g_skills) > 0 else 0)
        s2 = parse_int(xr.get("nSkill2")) or (int(g_skills[1]) if len(g_skills) > 1 else 0)
        s3 = parse_int(xr.get("nSkill3")) or (int(g_skills[2]) if len(g_skills) > 2 else 0)
        s4 = parse_int(xr.get("nSkill4")) or (int(g_skills[3]) if len(g_skills) > 3 else 0)

        # Normal fire bullet skill ID
        bullet_skill = parse_int(xr.get("nBullet"))
        if not bullet_skill:
            preload = fx_preload.get(tid_s, [])
            for sid in preload:
                if sid in normal_bullets or sid % 100 == 0:
                    bullet_skill = int(sid)
                    break
            if not bullet_skill and preload:
                bullet_skill = int(preload[0])
            if not bullet_skill and s1 > 1000:
                bullet_skill = (s1 // 1000) * 1000 + 100

        # Skip empty/unimplemented ghost stub tanks (e.g. 10000116 with all-zero skills & no bullet)
        if s1 == 0 and s2 == 0 and s3 == 0 and s4 == 0 and bullet_skill == 0:
            continue

        # Default external ID
        lv1 = up_by_tank.get(tid, {}).get(1, {})
        default_ext = (
            parse_int(asset_tanks.get(tid_s))
            or parse_int(lv1.get("externalId"))
            or 123
        )

        # Skins list for this tank
        looks = garage.get("looks", {}).get(tid_s, [])
        lv_skins = garage.get("level_skins", {}).get(tid_s, {})
        lv_skin_by_ext: dict[int, tuple[int, int]] = {}
        for unlock_lv_s, lrow in lv_skins.items():
            if isinstance(lrow, list) and len(lrow) >= 2:
                lv_skin_by_ext[int(lrow[1])] = (int(unlock_lv_s), int(lrow[0]))

        skins_list: list[dict[str, Any]] = []
        seen_ext: set[int] = set()
        if default_ext > 0:
            seen_ext.add(default_ext)
            skins_list.append({
                "externalId": default_ext,
                "quality": 1,
                "name": "Mặc định",
                "itemId": 0,
                "normalBulletSkillId": skin_normal_bullets.get(str(default_ext), 0),
                "skillOverrides": skin_skill_overrides.get(str(default_ext), []),
                "isLevelSkin": False,
                "unlockLevel": 1,
            })
        for lk in looks:
            if not isinstance(lk, list) or len(lk) < 3:
                continue
            eid = int(lk[0])
            if eid <= 0 or eid in seen_ext:
                continue
            seen_ext.add(eid)
            lv_info = lv_skin_by_ext.get(eid)
            item_id = ext_to_skin_item.get((tid, eid), lv_info[1] if lv_info else 0)
            skins_list.append({
                "externalId": eid,
                "quality": int(lk[1]),
                "name": str(lk[2]),
                "itemId": item_id,
                "normalBulletSkillId": skin_normal_bullets.get(str(eid), 0),
                "skillOverrides": skin_skill_overrides.get(str(eid), []),
                "isLevelSkin": lv_info is not None,
                "unlockLevel": lv_info[0] if lv_info else 0,
            })

        # Slot mapping: 0=normal, 1=E, 2=Space, 3=Passive (if s4>0 else 0), 10=R (s4 if s4>0 else s3)
        r_skill = s4 if s4 > 0 else s3
        passive_skill = s3 if s4 > 0 else 0

        levels_out = {str(lv): data for lv, data in sorted(up_by_tank.get(tid, {}).items())}
        if not levels_out:
            levels_out["1"] = {
                "externalId": default_ext,
                "hp": 2200,
                "attack": 220,
                "egAttack": 120,
                "centesis": 30,
                "egCentesis": 18,
                "armor": 150,
                "egArmor": 150,
                "fireIntervalMs": 800,
                "speed": 170,
                "mp": 0,
                "mpRecover": 0,
                "mpRecInterv": 0,
                "fireRange": 480,
                "salePrice": 100,
                "upCost": [],
            }

        attrs = gr.get("attrs") or [
            parse_int(xr.get(f"nAttr{i}"), 500) for i in range(1, 7)
        ]

        raw_tank_desc = clean_bb_text(gr.get("desc", "")) or clean_bb_text(xr.get("szDesc", ""))
        if tid in TANK_DESC_VI and (not raw_tank_desc or CJK_RE.search(raw_tank_desc)):
            raw_tank_desc = TANK_DESC_VI[tid]
        tanks[tid_s] = {
            "id": tid,
            "name": name,
            "nameZh": name_zh,
            "type": parse_int(gr.get("type"), parse_int(xr.get("nType"), 1)),
            "cls": parse_int(gr.get("cls"), parse_int(xr.get("nClassification"), 1)),
            "desc": raw_tank_desc,
            "pos": clean_bb_text(gr.get("pos", "")) or clean_bb_text(xr.get("szDescription", "")),
            "hard": parse_int(gr.get("hard"), parse_int(xr.get("nHard"), 1)),
            "sort": parse_int(gr.get("sort"), parse_int(xr.get("nSortValue"), 0)),
            "minLv": parse_int(xr.get("nTankMinLv"), 1),
            "lvLimit": parse_int(xr.get("nLvLimit"), max((int(k) for k in levels_out), default=5)),
            "chipId": parse_int(xr.get("nChipId")),
            "defaultExternal": default_ext,
            "bulletSkillId": bullet_skill,
            "skills": [s1, s2, s3, s4],
            "skillSlots": {
                "0": bullet_skill,
                "1": s1,
                "2": s2,
                "3": passive_skill,
                "10": r_skill,
            },
            "attrs": [int(x) for x in attrs[:6]],
            "stars": {
                "survival": parse_int(xr.get("nSurvivalStars"), 3),
                "output": parse_int(xr.get("nOutputStars"), 3),
                "assist": parse_int(xr.get("nAssistStars"), 3),
            },
            "killerTips": clean_bb_text(killer_tips.get(tid_s, "") or xr.get("szKillerTips", "")),
            "levels": levels_out,
            "strengthen": stth_by_tank.get(tid_s, {}),
            "skins": skins_list,
        }

    # Skin quality passive bonus attributes: [activeType, skinAttrType, attrType, valType, attrVal]
    # Prefer official SkinQualityAttrTemplate XML so nValueType (1=flat, 2=pct) and nSkinAttrType (1=stat, 2=born_buff) are exact.
    skin_quality_attrs: dict[str, list[list[Any]]] = {}
    for r in skin_qual_rows:
        tid_i = parse_int(r.get("nTankId"))
        if tid_i <= 0:
            continue
        skin_quality_attrs.setdefault(str(tid_i), []).append([
            parse_int(r.get("nActiveType")),
            parse_int(r.get("nSkinAttrType")),
            parse_int(r.get("nAttrType")),
            parse_int(r.get("nValueType")),
            parse_float(r.get("fAttrValue")),
        ])
    for tid_s, arr in garagex.get("skin", {}).items():
        if tid_s not in skin_quality_attrs and isinstance(arr, list):
            converted = []
            for row in arr:
                if isinstance(row, list) and len(row) >= 4:
                    sat = int(row[1])
                    vt = 2 if sat == 1 else 0
                    converted.append([int(row[0]), sat, int(row[2]), vt, float(row[3])])
            if converted:
                skin_quality_attrs[tid_s] = converted

    return {
        "tanks": tanks,
        "skinItems": skin_items_map,
        "skinSkillOverrides": skin_skill_overrides,
        "skinNormalBullets": skin_normal_bullets,
        "skinQualityAttrs": skin_quality_attrs,
        "externals": externals,
    }


def summarize_effect_chain(
    root_eff_id: int,
    effects: dict[str, dict[str, Any]],
    props: dict[str, dict[str, Any]],
    buffs: dict[str, dict[str, Any]],
    skill_row: dict[str, Any],
) -> dict[str, Any]:
    harm_type = 0
    damage_scale = 0.0
    flat_damage = 0.0
    heal_scale = 0.0
    flat_heal = 0.0
    buff_ids: list[int] = []
    aoe_radius = 0
    is_dash = False
    is_blink = False
    is_knockback = False
    is_pull = False
    dash_distance = 0
    dash_speed = 0
    is_summon = False
    summon_npc_id = 0
    summon_prop_id = 0
    summon_duration_ms = 0
    ground_zone_radius = 0
    ground_zone_duration_ms = 0
    ground_zone_tick_ms = 0
    is_cleanse = False
    is_lifesteal = False

    visited: set[int] = set()
    visited_props: set[int] = set()
    queue: list[int] = [root_eff_id] if root_eff_id > 0 else []
    hops = 0
    while queue and hops < 24:
        eid = queue.pop(0)
        if eid <= 0 or eid in visited:
            continue
        visited.add(eid)
        hops += 1
        eff = effects.get(str(eid))
        if not eff:
            continue
        et = eff["effectType"]
        if eff["range1"] > aoe_radius:
            aoe_radius = eff["range1"]

        if et == 1:  # Normal weapon damage
            harm_type = eff["harmType"] or harm_type or 1
            damage_scale = max(damage_scale, eff["addVal"] or eff["addValB"] or 1.0)
            if 0 < eff["val"] < 50000:
                flat_damage = max(flat_damage, eff["val"])
        elif et == 2:  # Skill direct damage
            harm_type = eff["harmType"] or harm_type or 2
            flat_damage = max(flat_damage, eff["val"])
            damage_scale = max(damage_scale, eff["addVal"] or 0.0, eff["addValB"] or 0.0)
            if damage_scale == 0.0 and flat_damage == 0.0:
                damage_scale = 1.0
        elif et == 3:  # Percent HP damage
            harm_type = eff["harmType"] or harm_type or 1
            damage_scale = max(damage_scale, eff["val"])
        elif et == 11:  # Heal
            flat_heal = max(flat_heal, eff["val"])
            heal_scale = max(heal_scale, eff["addVal"] or 0.0, eff["addValB"] or 0.0)
        elif et == 12:  # Apply Buff
            bid = int(eff["val"])
            if bid > 0 and bid not in buff_ids:
                buff_ids.append(bid)
        elif et == 13:  # Remove buff / cleanse
            is_cleanse = True
        elif et == 16:  # Blink / teleport
            is_blink = True
            is_dash = True
            dash_distance = max(dash_distance, int(skill_row.get("range", 0)) or 300)
        elif et in (18, 77):  # Dash / Throw / Charge / Roll
            is_dash = True
            spd = int(eff["val"])
            dist = int(eff["valB"])
            if spd > 0:
                dash_speed = max(dash_speed, spd)
            if dist > 0:
                dash_distance = max(dash_distance, dist)
            if eff["targetFlag"] in (1, 9):
                is_knockback = True
            sub_e = int(eff.get("valE", 0))
            if sub_e > 0 and sub_e not in visited and str(sub_e) in effects:
                queue.append(sub_e)
        elif et in (20, 29, 81, 82):  # Pull / Hook / Knockback displacement
            if eff["targetFlag"] in (1, 3, 9):
                is_pull = True
            else:
                is_knockback = True
            if int(eff["val"]) > 0:
                dash_speed = max(dash_speed, int(eff["val"]))
            sub_e = int(eff.get("valE", 0))
            if sub_e > 0 and sub_e not in visited and str(sub_e) in effects:
                queue.append(sub_e)
        elif et == 21:  # Summon / Spawn AI NPC / Turret
            is_summon = True
            if int(eff["val"]) > 0 and summon_npc_id == 0:
                summon_npc_id = int(eff["val"])
            dur_raw = int(eff["valB"])
            if dur_raw > 0:
                summon_duration_ms = max(summon_duration_ms, dur_raw * 1000 if dur_raw < 100 else dur_raw)
        elif et == 52:  # Spawn Prop (AoE zone / mine / airstrike / trap)
            pid = int(eff["val"])
            if pid > 0 and pid not in visited_props:
                visited_props.add(pid)
                if summon_prop_id == 0:
                    summon_prop_id = pid
                prop = props.get(str(pid))
                if prop:
                    if prop.get("selectRange", 0) > aoe_radius:
                        aoe_radius = prop["selectRange"]
                    if prop.get("selectRange", 0) > ground_zone_radius:
                        ground_zone_radius = prop["selectRange"]
                    if prop.get("lifeTimeMs", 0) > ground_zone_duration_ms:
                        ground_zone_duration_ms = prop["lifeTimeMs"]
                    if prop.get("coolTimeMs", 0) > 0 and ground_zone_tick_ms == 0:
                        ground_zone_tick_ms = prop["coolTimeMs"]
                    if prop.get("enemyEffectId", 0) > 0:
                        queue.append(prop["enemyEffectId"])
                    if prop.get("teamEffectId", 0) > 0:
                        queue.append(prop["teamEffectId"])
        elif et in (73, 78, 79):  # Lifesteal / Vampire / Resource drain
            is_lifesteal = True
            heal_scale = max(heal_scale, eff["addVal"] or eff["addValB"] or 0.0)
        elif et == 76:  # Trigger sub-effect / zone
            sub = int(eff["val"])
            if sub > 0 and sub not in visited and str(sub) in effects:
                queue.append(sub)

        if eff["nextId"] > 0 and eff["nextId"] not in visited:
            queue.append(eff["nextId"])

    if aoe_radius <= 0 and skill_row.get("selectRange", 0) > 0:
        aoe_radius = skill_row["selectRange"]

    # Inspect attached buffs for authentic behavior flags
    is_stealth = False
    is_radar = False
    is_shield = False
    is_invuln = False
    is_stun = False
    is_silence = False
    is_speed = False
    is_slow = False
    for bid in buff_ids:
        bf = buffs.get(str(bid))
        if not bf:
            continue
        cat_b = bf.get("category", "")
        et_b = bf.get("effectType", 0)
        if cat_b == "stealth":
            is_stealth = True
        elif cat_b == "reveal" or et_b == 26:
            is_radar = True
        elif cat_b == "shield":
            is_shield = True
        elif cat_b == "invuln":
            is_invuln = True
        elif cat_b == "stun":
            is_stun = True
        elif cat_b == "silence":
            is_silence = True
        elif cat_b == "speed":
            is_speed = True
        elif cat_b == "slow":
            is_slow = True

    sid = int(skill_row.get("id", 0))
    bid = int(skill_row.get("bulletId", 0))
    volley_count = max(1, int(skill_row.get("volley", 1)))
    shot_count = max(1, int(skill_row.get("count", 1)))
    volley_interval_ms = int(skill_row.get("intervalMs", 0))
    is_link = (sid in LINK_BULLET_IDS) or (bid in LINK_BULLET_IDS)
    is_homing = (sid in TRACE_BULLET_IDS) or (bid in TRACE_BULLET_IDS) or (skill_row.get("selectType") == 3)
    is_pierce = (skill_row.get("rangeType") == 1 and skill_row.get("width", 0) > 0)
    is_channel = (skill_row.get("readyTimeMs", 0) > 0) or (volley_count > 1 and volley_interval_ms > 0)
    is_projectile = bid > 0 or skill_row.get("flyRange", 0) > 0
    is_self_buff = (
        skill_row.get("selectType") in (0, 2, 4, 5, 6, 7, 8, 9, 12, 13)
        and flat_damage == 0
        and damage_scale == 0
        and (len(buff_ids) > 0 or flat_heal > 0 or heal_scale > 0 or is_cleanse)
    )
    if is_dash and dash_distance <= 0:
        dash_distance = min(480, max(180, int(skill_row.get("range", 0)) or 280))
    if is_dash and dash_speed <= 0:
        dash_speed = 900

    return {
        "harmType": harm_type,
        "damageScale": round(damage_scale, 4),
        "flatDamage": round(flat_damage, 2),
        "healScale": round(heal_scale, 4),
        "flatHeal": round(flat_heal, 2),
        "buffIds": buff_ids[:6],
        "aoeRadius": aoe_radius,
        "isDash": is_dash,
        "isBlink": is_blink,
        "isKnockback": is_knockback,
        "isPull": is_pull,
        "dashDistance": dash_distance,
        "dashSpeed": dash_speed,
        "isSummon": is_summon,
        "summonNpcId": summon_npc_id,
        "summonPropId": summon_prop_id,
        "summonDurationMs": summon_duration_ms,
        "groundZoneRadius": ground_zone_radius,
        "groundZoneDurationMs": ground_zone_duration_ms,
        "groundZoneTickMs": ground_zone_tick_ms,
        "isLink": is_link,
        "isHoming": is_homing,
        "isPierce": is_pierce,
        "isChannel": is_channel,
        "isCleanse": is_cleanse,
        "isStealth": is_stealth,
        "isRadar": is_radar,
        "isShield": is_shield,
        "isInvuln": is_invuln,
        "isLifesteal": is_lifesteal,
        "isStun": is_stun,
        "isSilence": is_silence,
        "isSpeed": is_speed,
        "isSlow": is_slow,
        "volleyCount": volley_count,
        "volleyIntervalMs": volley_interval_ms,
        "shotCount": shot_count,
        "projectileBulletId": bid,
        "isProjectile": is_projectile,
        "isSelfBuff": is_self_buff,
    }


def extract_skills(cat: dict[str, Any], buffs_data: dict[str, Any]) -> dict[str, Any]:
    skill_rows = parse_xml_table("SkillTemplate_table.xml")
    effect_rows = parse_xml_table("EffectTemplate_table.xml")
    bullet_rows = parse_xml_table("BulletExhibit_table.xml")
    prop_rows = parse_xml_table("PropsTemplate_table.xml")
    cmd_rows = parse_xml_table("CommanderSkillTemplate_table.xml")

    garage_skills: dict[str, list[Any]] = cat["garage"].get("skills", {})
    info_skills: dict[str, list[Any]] = cat["info_index"].get("skills", {})
    info_cast: dict[str, list[Any]] = cat["info_index"].get("cast", {})
    fx_skills: dict[str, dict[str, Any]] = cat["fx_index"].get("skills", {})

    buffs_map = buffs_data.get("buffs", {})

    # 1. Effects
    effects: dict[str, dict[str, Any]] = {}
    for r in effect_rows:
        eid = parse_int(r.get("nId"))
        if eid <= 0:
            continue
        effects[str(eid)] = {
            "id": eid,
            "effectType": parse_int(r.get("iEffect")),
            "val": parse_float(r.get("fEffectVal")),
            "valB": parse_float(r.get("nEffectValB")),
            "valC": parse_float(r.get("nEffectValC")),
            "valD": parse_float(r.get("nEffectValD")),
            "valE": parse_float(r.get("nEffectValE")),
            "targetFlag": parse_int(r.get("nTargetFlag")),
            "nextId": parse_int(r.get("nNextId")),
            "nextRate": parse_int(r.get("nNextRate"), 100),
            "harmType": parse_int(r.get("iHarmType")),
            "rangeType": parse_int(r.get("nRangeType")),
            "range1": parse_int(r.get("iRange1")),
            "range2": parse_int(r.get("iRange2")),
            "addType": parse_int(r.get("iAddType")),
            "addVal": parse_float(r.get("fAddVal")),
            "addTypeB": parse_int(r.get("iAddTypeB")),
            "addValB": parse_float(r.get("fAddValB")),
            "buildingAmend": parse_int(r.get("nBuildingAmend"), 100),
            "burstHarm": parse_int(r.get("iBurstHarm")),
        }

    # 2. Bullets
    bullets: dict[str, dict[str, Any]] = {}
    for r in bullet_rows:
        bid = parse_int(r.get("nBulletId"))
        if bid <= 0:
            continue
        bullets[str(bid)] = {
            "id": bid,
            "image": r.get("szBulletImage", ""),
            "fireSound": r.get("szFireSound", ""),
            "explodeSound": r.get("szExplodeSound", ""),
            "explodeFile": r.get("szExplodeFileName", ""),
            "isSkill": parse_int(r.get("iIsSkill")),
            "isNeedDirection": parse_int(r.get("iIsNeedDirection")),
            "shake": parse_int(r.get("nShake")),
            "speed": 900 if parse_int(r.get("iIsSkill")) else 850,
        }

    # 2.5 Props (needed before summarizing skill effect chains!)
    props: dict[str, dict[str, Any]] = {}
    for r in prop_rows:
        pid = parse_int(r.get("nTemplateId"))
        if pid <= 0:
            continue
        props[str(pid)] = {
            "id": pid,
            "name": clean_bb_text(r.get("szName", "")),
            "type": parse_int(r.get("nType")),
            "coolTimeMs": parse_int(r.get("iCoolTime")),
            "lifeTimeMs": parse_int(r.get("iLifeTime")),
            "inheritOwner": parse_int(r.get("isInheritOwner")),
            "enemyEffectId": parse_int(r.get("nEnemyEffectId")),
            "teamEffectId": parse_int(r.get("nTeamEffectId")),
            "selectRange": parse_int(r.get("iSelectRange")),
            "invisible": parse_int(r.get("iInvisible")),
            "deleteByEffect": parse_int(r.get("isDeleteByEffect")),
        }

    # 3. Skills (XML + i/index.json + garage.json Vietnamese names)
    skills: dict[str, dict[str, Any]] = {}
    for r in skill_rows:
        sid = parse_int(r.get("nId"))
        if sid <= 0:
            continue
        sid_s = str(sid)
        g_row = garage_skills.get(sid_s, [])
        i_row = info_skills.get(sid_s, [])
        c_row = info_cast.get(sid_s, [])
        fx_row = fx_skills.get(sid_s, {})

        name_vi = clean_bb_text(str(g_row[0])) if len(g_row) > 0 and g_row[0] else ""
        desc_vi = clean_bb_text(str(g_row[1])) if len(g_row) > 1 and g_row[1] else ""
        name = name_vi or clean_bb_text(r.get("szName", ""))
        desc = desc_vi or clean_bb_text(r.get("szDesc", ""))

        bullet_id = parse_int(r.get("iBulletEffectId")) or parse_int(fx_row.get("b"))
        cool_ms = parse_int(r.get("iCoolTime")) or (parse_int(i_row[1]) if len(i_row) > 1 else 0)
        mp_cost = parse_int(r.get("iMpCost")) or (parse_int(i_row[3]) if len(i_row) > 3 else 0)
        eff_id = parse_int(r.get("fEffect"))

        rec = {
            "id": sid,
            "name": name,
            "type": parse_int(r.get("nType")),
            "desc": desc,
            "icon": r.get("szIconPath1", "") or (str(i_row[0]) if len(i_row) > 0 else ""),
            "level": parse_int(r.get("nLevel"), 1),
            "mpCost": mp_cost,
            "coolTimeMs": cool_ms,
            "readyTimeMs": parse_int(r.get("iReadyTime")),
            "lifeTimeMs": parse_int(r.get("iLifeTime")),
            "range": parse_int(r.get("iRange")) or (parse_int(c_row[3]) if len(c_row) > 3 else 0),
            "flyRange": parse_int(r.get("iFlyRange")),
            "selectType": parse_int(r.get("iSType")) if r.get("iSType") is not None else (parse_int(c_row[0]) if len(c_row) > 0 else 0),
            "selectLimit": parse_int(r.get("iSelectLimit")) or (parse_int(c_row[1]) if len(c_row) > 1 else 0),
            "selectRange": parse_int(r.get("iSelectRange")) or (parse_int(c_row[2]) if len(c_row) > 2 else 0),
            "rangeType": parse_int(r.get("iSRangeType")),
            "rangeParam": parse_int(r.get("iSRangeParam")),
            "width": parse_int(r.get("iWidth")),
            "count": parse_int(r.get("iCount"), 1),
            "volley": parse_int(r.get("iVolley"), 1),
            "intervalMs": parse_int(r.get("iInterval")),
            "stackCount": parse_int(r.get("iStackCount"), 1),
            "stackCoolTimeMs": parse_int(r.get("iStackCoolTime")),
            "effectId": eff_id,
            "bulletId": bullet_id,
            "skillEffectId": parse_int(r.get("iSkillEffectId")),
            "isAssist": parse_int(r.get("isAssist")),
            "useInStun": parse_int(r.get("iUseInStun")),
        }
        rec["effectSummary"] = summarize_effect_chain(eff_id, effects, props, buffs_map, rec)
        skills[sid_s] = rec

    # Supplement any newer skills present in i/index.json or garage.json but absent from XML (e.g. tanks 10000122-124)
    extra_sids = (set(info_skills.keys()) | set(garage_skills.keys())) - set(skills.keys())
    for sid_s in sorted(extra_sids, key=lambda x: parse_int(x)):
        sid = parse_int(sid_s)
        if sid <= 0:
            continue
        g_row = garage_skills.get(sid_s, [])
        i_row = info_skills.get(sid_s, [])
        c_row = info_cast.get(sid_s, [])
        fx_row = fx_skills.get(sid_s, {})
        bullet_id = parse_int(fx_row.get("b"))
        rec = {
            "id": sid,
            "name": clean_bb_text(str(g_row[0])) if len(g_row) > 0 else f"Skill {sid}",
            "type": 1,
            "desc": clean_bb_text(str(g_row[1])) if len(g_row) > 1 else "",
            "icon": str(i_row[0]) if len(i_row) > 0 else "",
            "level": 1,
            "mpCost": parse_int(i_row[3]) if len(i_row) > 3 else 0,
            "coolTimeMs": parse_int(i_row[1]) if len(i_row) > 1 else 0,
            "readyTimeMs": 0,
            "lifeTimeMs": 0,
            "range": parse_int(c_row[3]) if len(c_row) > 3 else 480,
            "flyRange": parse_int(c_row[3]) if len(c_row) > 3 else 480,
            "selectType": parse_int(c_row[0]) if len(c_row) > 0 else 1,
            "selectLimit": parse_int(c_row[1]) if len(c_row) > 1 else 2,
            "selectRange": parse_int(c_row[2]) if len(c_row) > 2 else 48,
            "rangeType": 0,
            "rangeParam": 0,
            "width": 48,
            "count": 1,
            "volley": 1,
            "intervalMs": 0,
            "stackCount": parse_int(i_row[4], 1) if len(i_row) > 4 else 1,
            "stackCoolTimeMs": parse_int(i_row[2]) if len(i_row) > 2 else 0,
            "effectId": 0,
            "bulletId": bullet_id,
            "skillEffectId": 0,
            "isAssist": 0,
            "useInStun": 0,
        }
        rec["effectSummary"] = summarize_effect_chain(0, effects, props, buffs_map, rec)
        if rec["effectSummary"]["damageScale"] == 0 and not rec["effectSummary"]["isSelfBuff"]:
            rec["effectSummary"]["harmType"] = 2
            rec["effectSummary"]["damageScale"] = 1.0
        skills[sid_s] = rec

    # Fix missing/stub passive skill 370101 referenced by Kurumi (10000095)
    if "370101" not in skills or skills["370101"].get("name") == "Skill 370101":
        r_370401 = skills.get("370401", {})
        cur_370 = skills.get("370101", {})
        rec = {
            "id": 370101,
            "name": "Tinh Linh Thời Không (Bị động)",
            "type": 3,
            "desc": "Tốc độ bay và sát thương đánh thường tăng 50%; mỗi lần đánh thường trúng giảm 0.5s hồi chiêu E.",
            "icon": cur_370.get("icon") or r_370401.get("icon", "skill_370401"),
            "level": 1,
            "mpCost": 0,
            "coolTimeMs": 0,
            "readyTimeMs": 0,
            "lifeTimeMs": 0,
            "range": 0,
            "flyRange": 0,
            "selectType": 0,
            "selectLimit": 0,
            "selectRange": 0,
            "rangeType": 0,
            "rangeParam": 0,
            "width": 0,
            "count": 1,
            "volley": 1,
            "intervalMs": 0,
            "stackCount": 1,
            "stackCoolTimeMs": 0,
            "effectId": 0,
            "bulletId": 0,
            "skillEffectId": 0,
            "isAssist": 0,
            "useInStun": 0,
        }
        rec["effectSummary"] = summarize_effect_chain(0, effects, props, buffs_map, rec)
        skills["370101"] = rec

    # 4. Commander skills (props already built above)
    commander_skills: list[dict[str, Any]] = []
    for r in cmd_rows:
        cid = parse_int(r.get("nComSkillId"))
        if cid <= 0:
            continue
        commander_skills.append({
            "comSkillId": cid,
            "skillId": parse_int(r.get("nSkillTpltId")),
            "unlockLv": parse_int(r.get("nUnlockLv"), 1),
        })

    return {
        "skills": skills,
        "effects": effects,
        "bullets": bullets,
        "props": props,
        "commanderSkills": commander_skills,
    }


def categorize_buff(
    effect_type: int,
    type_param: int,
    aspect: int,
    val_a: float,
    ban_bits: int,
) -> str:
    if effect_type in (30, 36, 62):
        return "stun"
    if effect_type in (35, 66) or ban_bits >= 0:
        return "silence"
    if effect_type == 21:
        return "invuln"
    if effect_type == 28:
        return "shield"
    if effect_type == 56:
        return "stealth"
    if effect_type == 32:
        return "stealth" if aspect >= 1 else "reveal"
    if effect_type in (27, 60):
        return "dot"
    if effect_type == 38:
        return "hot" if aspect >= 1 else "dot"
    if effect_type == 29:
        return "hot" if aspect >= 1 and val_a > 1 else "armor"
    if effect_type == 54:
        return "cc_immune"
    if effect_type == 201:
        if type_param == 11:
            return "speed" if val_a >= 0 else "slow"
        if type_param in (1, 3, 4, 5, 8, 9, 10, 16):
            return "atk"
        if type_param in (2, 6, 7, 12, 20):
            return "armor"
    return "other"


def extract_buffs(cat: dict[str, Any]) -> dict[str, Any]:
    buff_rows = apply_world_boss_changes(
        "client_BuffTemplate_table", parse_xml_table("BuffTemplate_table.xml")
    )
    info_buffs: dict[str, list[Any]] = cat["info_index"].get("buffs", {})
    info_ban: dict[str, int] = cat["info_index"].get("ban", {})

    buffs: dict[str, dict[str, Any]] = {}
    for r in buff_rows:
        bid = parse_int(r.get("nBuffId"))
        if bid <= 0:
            continue
        bid_s = str(bid)
        et = parse_int(r.get("nEffectType"))
        tp = parse_int(r.get("nTypeParam"))
        aspect = parse_int(r.get("iAspect"))
        val_a = parse_float(r.get("fEffectValA"))
        ban_bits = parse_int(info_ban.get(bid_s), -1) if bid_s in info_ban else -1
        i_row = info_buffs.get(bid_s, [])

        buffs[bid_s] = {
            "id": bid,
            "name": clean_bb_text(r.get("szBuffName", "")),
            "desc": clean_bb_text(r.get("szBuffDesc", "")),
            "aspect": aspect,
            "isShow": parse_int(r.get("isShow")),
            "effectType": et,
            "typeParam": tp,
            "persistTimeMs": parse_int(r.get("iPersistTime")),
            "useNum": parse_int(r.get("iUseNum"), -1),
            "valType": parse_int(r.get("iValType")),
            "valA": val_a,
            "valB": parse_float(r.get("fEffectValB")),
            "fixParam": parse_float(r.get("fFixParam")),
            "stackCount": parse_int(r.get("iStackCount"), 1),
            "coolTimeMs": parse_int(r.get("iCoolTime")),
            "logicType": parse_int(r.get("nLogicType")),
            "deadExist": parse_int(r.get("iDeadExist")),
            "removeEffect": parse_int(r.get("nRemoveEffect")),
            "banBits": ban_bits,
            "icon": r.get("szBuffIcon", "") or (str(i_row[0]) if len(i_row) > 0 else ""),
            "swf": r.get("szBuffSwf", ""),
            "category": categorize_buff(et, tp, aspect, val_a, ban_bits),
        }

    # Include any extra buffs from i/index.json not present in XML
    for bid_s, i_row in info_buffs.items():
        if bid_s in buffs:
            continue
        bid = parse_int(bid_s)
        if bid <= 0:
            continue
        ban_bits = parse_int(info_ban.get(bid_s), -1) if bid_s in info_ban else -1
        buffs[bid_s] = {
            "id": bid,
            "name": f"Buff {bid}",
            "desc": "",
            "aspect": 0,
            "isShow": 1,
            "effectType": 0,
            "typeParam": 0,
            "persistTimeMs": 3000,
            "useNum": -1,
            "valType": 0,
            "valA": 0.0,
            "valB": 0.0,
            "stackCount": 1,
            "coolTimeMs": 0,
            "logicType": 0,
            "deadExist": 0,
            "removeEffect": 0,
            "banBits": ban_bits,
            "icon": str(i_row[0]) if len(i_row) > 0 else "",
            "swf": "",
            "category": "silence" if ban_bits >= 0 else "other",
        }

    return {"buffs": buffs}


def resolve_mode_key(map_type: int, mode_type: int, header_mode: int) -> str:
    if map_type == 9:
        return "world_boss"
    if map_type in (7, 8) or header_mode == 5:
        return "fun"
    if map_type == 2 or (map_type == 0 and header_mode == 3):
        return "pve"
    if mode_type == 1:
        return "base"
    if mode_type == 2:
        return "occupy"
    if mode_type == 3:
        return "kill"
    if mode_type == 4:
        return "death_rounds"
    if header_mode == 4:
        return "kill"
    if header_mode == 2:
        return "occupy"
    if header_mode == 3:
        return "pve"
    return "kill"


def extract_maps(cat: dict[str, Any]) -> dict[str, Any]:
    map_rows = parse_xml_table("MapTemplate_table.xml")
    drop_rows = parse_xml_table("MapDropTemplate_table.xml")
    solo_rows = parse_xml_table("SoloPveTemplate_table.xml")
    vi_maps: dict[str, dict[str, Any]] = read_json(ROOT_DIR / "client_godot" / "assets" / "i18n" / "maps.json", {})

    drops_by_map: dict[int, list[int]] = {}
    for r in drop_rows:
        mid = parse_int(r.get("nMapId"))
        if mid <= 0:
            continue
        items = [parse_int(r.get(f"nItemId{i}")) for i in range(1, 5)]
        drops_by_map[mid] = [x for x in items if x > 0]

    solo_by_map: dict[int, dict[str, int]] = {}
    for r in solo_rows:
        mid = parse_int(r.get("nId"))
        if mid > 0:
            solo_by_map[mid] = {
                "time1": parse_int(r.get("iTime1")),
                "time2": parse_int(r.get("iTime2")),
                "dead1": parse_int(r.get("iDead1")),
                "dead2": parse_int(r.get("iDead2")),
                "beHarm": parse_int(r.get("iBeHarm")),
            }

    # Scan all playable map.json headers on disk
    json_headers: dict[int, dict[str, Any]] = {}
    if MAPS_DIR.exists():
        for child in MAPS_DIR.iterdir():
            if not child.is_dir():
                continue
            mid = parse_int(child.name)
            mp = child / "map.json"
            if mid > 0 and mp.exists():
                doc = read_json(mp, {})
                h = doc.get("header", {})
                has_flags = False
                for ch in doc.get("chunks", []):
                    if ch.get("tag") == 7 and ch.get("data", {}).get("flags"):
                        has_flags = True
                json_headers[mid] = {
                    "width": parse_int(h.get("mapWidth"), 1800),
                    "height": parse_int(h.get("mapHeight"), 1368),
                    "gameMode": parse_int(h.get("gameMode")),
                    "gameSecond": parse_int(h.get("gameSecond")),
                    "killNum": parse_int(h.get("killNum")),
                    "winTarget": parse_int(doc.get("win_target")),
                    "hasFlags": has_flags,
                }

    xml_by_id: dict[int, dict[str, str]] = {}
    for r in map_rows:
        mid = parse_int(r.get("nMapId"))
        if mid > 0:
            xml_by_id[mid] = r

    all_ids = sorted(set(xml_by_id.keys()) | set(json_headers.keys()))
    maps: dict[str, dict[str, Any]] = {}
    for mid in all_ids:
        xr = xml_by_id.get(mid, {})
        vm = vi_maps.get(str(mid), {})
        jh = json_headers.get(mid)
        map_type = parse_int(xr.get("iMapType")) or parse_int(vm.get("type"))
        mode_type = parse_int(xr.get("nModeType")) or parse_int(vm.get("modeType"))
        header_mode = jh["gameMode"] if jh else 0
        mode_key = resolve_mode_key(map_type, mode_type, header_mode)
        if mode_key == "occupy" and jh and not jh["hasFlags"] and mode_type == 1:
            mode_key = "base"
        if mid == 70:
            mode_key = "escort"

        win_param = (
            parse_int(xr.get("iWinParam"))
            or parse_int(vm.get("win"))
            or (jh["winTarget"] if jh else 0)
            or (jh["killNum"] if jh else 0)
        )
        duration_sec = parse_int(xr.get("iTime")) or (jh["gameSecond"] if jh else 0) or 300
        red_num = parse_int(xr.get("nRedNum"), 5)
        blue_num = parse_int(xr.get("nBuleNum"), 5)
        max_players = max(2, red_num + blue_num)

        buff_list = [parse_int(x) for x in xr.get("szBuffs", "").split(",") if parse_int(x) > 0]
        spell_list = [parse_int(x) for x in xr.get("szSpells", "").split(",") if parse_int(x) > 0]

        training_fallbacks = {
            82: 80, 103: 10, 150: 101, 151: 18, 152: 4,
            153: 1, 166: 12, 167: 14, 168: 169, 175: 7,
        }
        fb_base = training_fallbacks.get(mid, 0) if jh is None else 0

        maps[str(mid)] = {
            "id": mid,
            "name": clean_bb_text(str(vm.get("name", ""))) or clean_bb_text(xr.get("szMapName", "")) or f"Map {mid}",
            "nameZh": clean_bb_text(xr.get("szMapName", "")),
            "mapType": map_type,
            "modeType": mode_type,
            "headerGameMode": header_mode,
            "modeKey": mode_key,
            "gameModeName": clean_bb_text(str(vm.get("mode", ""))) or clean_bb_text(xr.get("szGameMode", "")),
            "winDesc": clean_bb_text(str(vm.get("goal", ""))) or clean_bb_text(xr.get("szWinDesc", "")),
            "winParam": win_param,
            "rounds": parse_int(vm.get("rounds")),
            "durationSec": duration_sec,
            "redNum": red_num,
            "blueNum": blue_num,
            "minNum": parse_int(xr.get("nMinNum"), 1),
            "maxPlayers": max_players,
            "lifeCount": parse_int(xr.get("iLifeCount"), -1),
            "expBase": parse_int(xr.get("fExp"), 60),
            "goldenBase": parse_int(xr.get("iGolden"), 150),
            "openBattleLevel": parse_int(xr.get("nOpenBattleLevel")),
            "visualRange": parse_int(xr.get("nVisualrange")),
            "hasMapJson": (jh is not None) or (fb_base > 0),
            "baseMapId": fb_base,
            "width": jh["width"] if jh else 1800,
            "height": jh["height"] if jh else 1368,
            "backgroundImg": xr.get("szBackgroundImgFile", ""),
            "smallMapImg": xr.get("szSmallMapImgFile", ""),
            "chapter": parse_int(xr.get("nChapter")),
            "difficulty": parse_int(xr.get("nDifficulty")),
            "nextMapId": parse_int(xr.get("nNextMapId")),
            "buffs": buff_list,
            "spells": spell_list,
            "drops": drops_by_map.get(mid, []),
            "soloPve": solo_by_map.get(mid),
        }

    return {"maps": maps}


def extract_npcs(skills_data: dict[str, Any] | None = None) -> dict[str, Any]:
    npc_rows = parse_xml_table("NpcTemplate_table.xml")
    ai_rows = parse_xml_table("AINpcTemplate_table.xml")
    arms_rows = parse_xml_table("AINpcArmsTemplate_table.xml")
    lv_rows = parse_xml_table("AINpcLevelTemplate_table.xml")

    skills_map = (skills_data or {}).get("skills", {})
    effects_map = (skills_data or {}).get("effects", {})

    npcs: dict[str, dict[str, Any]] = {}
    for r in npc_rows:
        tid = parse_int(r.get("nTemplateId"))
        if tid <= 0:
            continue
        itype = parse_int(r.get("iType"))
        hp = parse_int(r.get("iHp"))
        width = parse_int(r.get("iWidth"))
        height = parse_int(r.get("iHeight"))
        props_id = parse_int(r.get("nPropsId"))
        alert_range = parse_int(r.get("iAlertRange"))
        name_clean = clean_bb_text(r.get("szName", ""))
        name_low = name_clean.lower()
        img_low = (r.get("szImageFile") or "").lower()

        is_explosive = itype == 5
        is_heal_station = itype == 6 and ("xưởng" not in name_low) and ("kelong" not in img_low) and ("room" not in img_low)
        is_marker = itype in (51, 52, 53)
        is_destructible = hp > 0 and not is_marker
        is_obstacle = (itype in (1, 3, 4, 5, 6, 7)) and (width > 0 and height > 0)
        is_ordinary_obstacle = itype == 1 and hp > 0

        death_damage = 0
        death_radius = 0
        if is_explosive:
            sk = skills_map.get(str(props_id)) if props_id > 0 else None
            eff = effects_map.get(str(sk.get("effectId"))) if (sk and sk.get("effectId")) else None
            if eff:
                raw_dmg = round(float(eff.get("val") or 0))
                # Skill 73 poison explosion has base 30 + DoT ticks -> ensure meaningful AoE detonation
                death_damage = raw_dmg if raw_dmg >= 100 else 300
                death_radius = int(eff.get("range1") or 144)
            else:
                death_damage = 500 if props_id == 200 else 300
                death_radius = 144

        npcs[str(tid)] = {
            "id": tid,
            "name": name_clean,
            "width": width,
            "height": height,
            "hp": hp,
            "attack": parse_int(r.get("iAttack")),
            "egAtk": parse_int(r.get("iEgAtk")),
            "bdArmor": parse_int(r.get("iBdArmor")),
            "type": itype,
            "equipLevel": parse_int(r.get("iEquipLevel")),
            "intervalMs": parse_int(r.get("nInterval"), 1000),
            "propsId": props_id,
            "score": parse_int(r.get("iScore")),
            "alertRange": alert_range,
            "antiStealthRange": parse_int(r.get("nAntiStealthRange")),
            "singleBattleExp": parse_int(r.get("nSingleBattleExp")),
            "campBattleExp": parse_int(r.get("nCampBattleExp")),
            "singleBattleGold": parse_int(r.get("nSingleBattleGold")),
            "campBattleGold": parse_int(r.get("nCampBattleGold")),
            "opCampId": parse_int(r.get("nOpCampId")),
            "isBase": itype == 3,
            "isTower": itype == 4,
            "isMarker": is_marker,
            "isDestructible": is_destructible,
            "isObstacle": is_obstacle,
            "isOrdinaryObstacle": is_ordinary_obstacle,
            "isExplosive": is_explosive,
            "isHealStation": is_heal_station,
            "deathDamage": death_damage,
            "deathRadius": death_radius,
            "healRadius": (alert_range or 144) if is_heal_station else 0,
        }

    arms_by_id: dict[int, dict[str, Any]] = {}
    for r in arms_rows:
        aid = parse_int(r.get("nTemplateId"))
        if aid <= 0:
            continue
        buff_ids = [parse_int(r.get(f"iBuffId{i}")) for i in (1, 2, 3)]
        arms_by_id[aid] = {
            "exhibitId": parse_int(r.get("exhibitId")),
            "width": parse_int(r.get("iWidth"), 72),
            "height": parse_int(r.get("iHeight"), 72),
            "speed": parse_int(r.get("iSpeed"), 100),
            "fireIntervalMs": parse_int(r.get("iFireInterv"), 1500),
            "atkCoef": parse_float(r.get("fAtkCoef"), 1.0),
            "hpCoef": parse_float(r.get("fHpCoef"), 1.0),
            "ctsisCoef": parse_float(r.get("fCtsisCoef"), 1.0),
            "armorCoef": parse_float(r.get("fArmorCoef"), 1.0),
            "egAtkCoef": parse_float(r.get("fEgAtkCoef"), 1.0),
            "egArmorCoef": parse_float(r.get("fEgArmorCoef"), 1.0),
            "bdAtkCoef": parse_float(r.get("fBdAtkCoef"), 1.0),
            "bdArmorCoef": parse_float(r.get("fBdArmorCoef"), 1.0),
            "alertRange": parse_int(r.get("iAlertRange"), 500),
            "fireRange": parse_int(r.get("iFireRange"), 400),
            "trackRange": parse_int(r.get("iTrackRange"), 600),
            "skillId": parse_int(r.get("nSkillId")),
            "buffIds": [b for b in buff_ids if b > 0],
            "aiScript": r.get("szAIScript", ""),
            "isBuilding": parse_int(r.get("isBuilding")) == 1,
        }

    lv_by_id: dict[int, dict[str, int]] = {}
    for r in lv_rows:
        lid = parse_int(r.get("nLevelId"))
        if lid <= 0:
            continue
        lv_by_id[lid] = {
            "k": parse_int(r.get("iK"), 100),
            "hp": parse_int(r.get("iHp"), 500),
            "attack": parse_int(r.get("iAttack"), 50),
            "armor": parse_int(r.get("iArmor"), 25),
            "egAtk": parse_int(r.get("iEgAtk"), 50),
            "egArmor": parse_int(r.get("iEgArmor"), 25),
            "bdAtk": parse_int(r.get("iBdAtk"), 50),
            "bdArmor": parse_int(r.get("iBdArmor"), 25),
            "centesis": parse_int(r.get("iCtsis"), 0),
        }

    ai_npcs: dict[str, dict[str, Any]] = {}
    for r in ai_rows:
        tid = parse_int(r.get("nTemplateId"))
        if tid <= 0:
            continue
        level_id = parse_int(r.get("nLevelId"))
        arms_id = parse_int(r.get("nArmsId"))
        lv = lv_by_id.get(level_id, {"k": 100, "hp": 500, "attack": 50, "armor": 25, "egAtk": 50, "egArmor": 25, "bdAtk": 50, "bdArmor": 25, "centesis": 0})
        arm = arms_by_id.get(arms_id, {})
        stats = {
            "k": lv.get("k", 100),
            "hp": max(1, round(lv["hp"] * arm.get("hpCoef", 1.0))),
            "attack": max(1, round(lv["attack"] * arm.get("atkCoef", 1.0))),
            "armor": round(lv["armor"] * arm.get("armorCoef", 1.0)),
            "egAtk": round(lv["egAtk"] * arm.get("egAtkCoef", 1.0)),
            "egArmor": round(lv["egArmor"] * arm.get("egArmorCoef", 1.0)),
            "bdAtk": round(lv["bdAtk"] * arm.get("bdAtkCoef", 1.0)),
            "bdArmor": round(lv["bdArmor"] * arm.get("bdArmorCoef", 1.0)),
            "centesis": round(lv["centesis"] * arm.get("ctsisCoef", 1.0)),
            "speed": arm.get("speed", 100),
            "width": arm.get("width", 72),
            "height": arm.get("height", 72),
            "fireIntervalMs": arm.get("fireIntervalMs", 1500),
            "fireRange": arm.get("fireRange", 420),
            "alertRange": arm.get("alertRange", 520),
            "trackRange": arm.get("trackRange", 640),
            "skillId": arm.get("skillId", 0),
            "buffIds": arm.get("buffIds", []),
            "aiScript": arm.get("aiScript", ""),
            "isBuilding": arm.get("isBuilding", False),
            "exhibitId": arm.get("exhibitId", 0),
        }
        ai_npcs[str(tid)] = {
            "id": tid,
            "name": clean_bb_text(r.get("szName", "")) or f"NPC {tid}",
            "levelId": level_id,
            "armsId": arms_id,
            "type": parse_int(r.get("nType")),
            "aiType": parse_int(r.get("nAIType")),
            "reliveMs": parse_int(r.get("iRelive")),
            "score": parse_int(r.get("iScore")),
            "dropId": parse_int(r.get("iDropId")),
            "target": parse_int(r.get("iTarget")),
            "isShowName": parse_int(r.get("isShowName")),
            "singleBattleExp": parse_int(r.get("nSingleBattleExp")),
            "campBattleExp": parse_int(r.get("nCampBattleExp")),
            "singleBattleGold": parse_int(r.get("nSingleBattleGold")),
            "campBattleGold": parse_int(r.get("nCampBattleGold")),
            "stats": stats,
        }

    return {"npcs": npcs, "aiNpcs": ai_npcs}


def extract_items(cat: dict[str, Any]) -> dict[str, Any]:
    item_rows = parse_xml_table("ItemTemplate_table.xml")
    present_rows = parse_xml_table("ItemPresentTemplate_table.xml")

    bag_items: dict[str, list[Any]] = cat["bag"].get("items", {})
    bag_more: dict[str, list[Any]] = cat["bag"].get("more", {})
    bag_presents: dict[str, list[list[int]]] = cat["bag"].get("presents", {})
    halo_items_g: dict[str, list[Any]] = cat["garage"].get("halo_items", {})
    halos_map: dict[str, int] = cat["lobby_index"].get("halos", {})
    avatars_map: dict[str, str] = cat["lobby_index"].get("avatars", {})
    ornate_map: dict[str, str] = cat["bagx"].get("ornate", {})

    items: dict[str, dict[str, Any]] = {}
    for r in item_rows:
        iid = parse_int(r.get("nItemId"))
        if iid <= 0:
            continue
        iid_s = str(iid)
        b_row = bag_items.get(iid_s)
        m_row = bag_more.get(iid_s)

        name_vi = ""
        desc_vi = ""
        icon_vi = ""
        if b_row and len(b_row) >= 4:
            name_vi = clean_bb_text(str(b_row[0]))
            desc_vi = clean_bb_text(str(b_row[1]))
            icon_vi = str(b_row[2])
        elif m_row and len(m_row) >= 2:
            name_vi = clean_bb_text(str(m_row[0]))
            icon_vi = str(m_row[1])

        raw_icon = icon_vi or r.get("szIconPath1", "")
        clean_icon = re.sub(r"\.(?:png|jpe?g|webp)$", "", str(raw_icon or "").strip(), flags=re.I)
        items[iid_s] = {
            "id": iid,
            "name": name_vi or clean_bb_text(r.get("szName", "")) or f"Item {iid}",
            "nameZh": clean_bb_text(r.get("szName", "")),
            "type": parse_int(r.get("nType")),
            "contType": parse_int(r.get("nContType")),
            "desc": desc_vi or clean_bb_text(r.get("szDesc", "")),
            "icon": clean_icon,
            "stackMax": parse_int(r.get("iStackMax"), 1),
            "saleCoinType": parse_int(r.get("nSaleCoinType")),
            "salePrice": parse_int(r.get("iSalePrice")),
            "quality": parse_int(r.get("iQuality"), 1),
            "autoUse": parse_int(r.get("nAutoUse")),
            "canBuy": parse_int(r.get("iCanBuy")),
            "reuseA": parse_int(r.get("iReuseA")),
            "reuseB": parse_int(r.get("iReuseB")),
            "reuseC": parse_int(r.get("iReuseC")),
            "reuseD": parse_int(r.get("iReuseD")),
            "reuseE": parse_int(r.get("iReuseE")),
            "timeLimit": r.get("szTimeLimit", ""),
        }

    # Include any extra items present in bag.json (items/more) not in XML
    garage_skin_items: dict[str, list[Any]] = cat["garage"].get("skin_items", {})
    for iid_s, b_row in bag_items.items():
        if iid_s in items:
            continue
        iid = parse_int(iid_s)
        if iid <= 0 or len(b_row) < 6:
            continue
        sk_info = garage_skin_items.get(iid_s)
        it_type = parse_int(b_row[4])
        r_a = parse_int(b_row[9]) if len(b_row) > 9 else 0
        r_b = 0
        if sk_info and len(sk_info) >= 2:
            it_type = 29
            r_a = int(sk_info[0])
            r_b = int(sk_info[1])
        items[iid_s] = {
            "id": iid,
            "name": clean_bb_text(str(b_row[0])),
            "nameZh": "",
            "type": it_type,
            "contType": 6 if sk_info else parse_int(b_row[5]),
            "desc": clean_bb_text(str(b_row[1])),
            "icon": re.sub(r"\.(?:png|jpe?g|webp)$", "", str(b_row[2]).strip(), flags=re.I),
            "stackMax": 1 if sk_info else 999,
            "saleCoinType": 2,
            "salePrice": 0,
            "quality": parse_int(b_row[3], 1),
            "autoUse": 0,
            "canBuy": 1,
            "reuseA": r_a,
            "reuseB": r_b,
            "reuseC": 0,
            "reuseD": 0,
            "reuseE": 0,
            "timeLimit": "",
        }
    for iid_s, m_row in bag_more.items():
        if iid_s in items:
            continue
        iid = parse_int(iid_s)
        if iid <= 0 or len(m_row) < 4:
            continue
        sk_info = garage_skin_items.get(iid_s)
        is_skin = bool(sk_info and len(sk_info) >= 2)
        items[iid_s] = {
            "id": iid,
            "name": clean_bb_text(str(m_row[0])),
            "nameZh": "",
            "type": 29 if is_skin else 0,
            "contType": 6 if is_skin else parse_int(m_row[3]),
            "desc": f"Trang phục đặc biệt {m_row[0]}." if is_skin else "",
            "icon": re.sub(r"\.(?:png|jpe?g|webp)$", "", str(m_row[1]).strip(), flags=re.I),
            "stackMax": 1,
            "saleCoinType": 2,
            "salePrice": 0,
            "quality": int(sk_info[2]) if (is_skin and len(sk_info) > 2) else parse_int(m_row[2], 3),
            "autoUse": 0,
            "canBuy": 1,
            "reuseA": int(sk_info[0]) if is_skin else 0,
            "reuseB": int(sk_info[1]) if is_skin else 0,
            "reuseC": 0,
            "reuseD": 0,
            "reuseE": 0,
            "timeLimit": "",
        }

    # Phase 12: Ensure Viễn Chinh & Boss Quân Đoàn chests (2004602-2004604) exist with full metadata in items.json
    phase12_expedition_chests = {
        "2004603": ("Rương Viễn Chinh Đồng", "Rương thưởng chinh phục ải Viễn Chinh (Đồng). Nhấp đúp để mở nhận Bạc, Xu Khóa và nguyên liệu cường hóa chiến xa.", "gift_shenmiqiu02", 3, 1000),
        "2004604": ("Rương Viễn Chinh Bạc", "Rương thưởng chinh phục ải Viễn Chinh (Bạc). Nhấp đúp để mở nhận nhiều Bạc, Xu Khóa, Thạch Anh, Phiếu Skin và Bóng Thần Bí.", "gift_shenmiqiu03", 4, 2000),
        "2004602": ("Rương Viễn Chinh Vàng", "Rương thưởng cao cấp từ Viễn Chinh và Boss Quân Đoàn (Vàng). Nhấp đúp để mở nhận lượng lớn Bạc, Xu Khóa, Bóng Thần Bí, Phiếu Skin và cơ hội nhận Tank hiếm!", "gift_pvp2", 5, 5000),
    }
    for cid_s, (cname, cdesc, cicon, cqual, csale) in phase12_expedition_chests.items():
        items[cid_s] = {
            "id": int(cid_s),
            "name": cname,
            "nameZh": "",
            "type": 27,
            "contType": 2,
            "desc": cdesc,
            "icon": cicon,
            "stackMax": 999,
            "saleCoinType": 2,
            "salePrice": csale,
            "quality": cqual,
            "autoUse": 0,
            "canBuy": 0,
            "reuseA": 0,
            "reuseB": 0,
            "reuseC": 0,
            "reuseD": 0,
            "reuseE": 0,
            "timeLimit": "",
        }

    # Phase 13 Track 1: Differentiate duplicate crystal names & clean Vietnamese descs (5610024/5610044, 5620102/5620206)
    phase13_crystal_fixes = {
        "5610024": ("Tinh thể lõi lực lượng cấp 4", "Tấn công vật lý +12"),
        "5610044": ("Tinh thể lõi năng lượng cấp 4", "Tấn công năng lượng +12"),
        "5620102": ("Tinh thể lam tốc độ chạy cấp 2", "Tốc độ di chuyển +0.3%"),
        "5620206": ("Tinh thể lam tốc độ bắn cấp 2", "Tốc độ bắn +0.3%"),
    }
    for cid_s, (cname, cdesc) in phase13_crystal_fixes.items():
        if cid_s in items:
            items[cid_s]["name"] = cname
            items[cid_s]["desc"] = cdesc

    # Item presents / gift boxes contents (merge bag.json presents + all 2,024 XML ItemPresentTemplate rows)
    presents: dict[str, list[dict[str, int]]] = {}
    for pid_s, entries in bag_presents.items():
        presents[pid_s] = [
            {"kind": int(e[0]), "id": int(e[1]), "count": int(e[2])}
            for e in entries
            if len(e) >= 3
        ]
    xml_presents: dict[str, list[dict[str, int]]] = {}
    for r in present_rows:
        pid = parse_int(r.get("nPresentId") or r.get("nItemId"))
        give_type = parse_int(r.get("nGiveType"), 1)
        reuse_a = parse_int(r.get("nReuseA"))
        cnt = max(1, parse_int(r.get("iCount"), 1))
        if pid > 0 and reuse_a > 0:
            xml_presents.setdefault(str(pid), []).append({
                "kind": give_type,
                "id": reuse_a,
                "count": cnt,
            })
    for pid_s, rows in xml_presents.items():
        if pid_s not in presents or len(rows) > len(presents[pid_s]):
            presents[pid_s] = rows

    # Halos
    halo_items: list[dict[str, Any]] = []
    for hid_s, visual_id in sorted(halos_map.items(), key=lambda kv: parse_int(kv[0])):
        hid = parse_int(hid_s)
        ginfo = halo_items_g.get(hid_s, [])
        halo_items.append({
            "itemId": hid,
            "haloVisualId": int(visual_id),
            "name": str(ginfo[0]) if ginfo else items.get(hid_s, {}).get("name", f"Halo {hid}"),
        })

    return {
        "items": items,
        "presents": presents,
        "haloItems": halo_items,
        "avatars": avatars_map,
        "decorates": ornate_map,
    }


CJK_RE = re.compile(r"[\u4e00-\u9fff]")

TANK_DESC_VI: dict[int, str] = {
    10000003: "Công nghệ sinh học thế hệ đầu, sử dụng năng lượng tái tạo tinh khiết không ô nhiễm.",
    10000029: "Giáp bức xạ tinh thần lực, bậc thầy hồi phục và hỗ trợ đồng đội trên chiến trường.",
    10000032: "Công nghệ sinh học mới nhất, hoàn toàn che giấu mọi dấu vết cơ khí.",
    10000040: "Khi ngứa thì tốt nhất đừng dùng móng vuốt thép để gãi!",
    10000043: "Nhân vật huyền thoại của đất Việt, sức mạnh vô song không gì sánh nổi!",
    10000045: "Ném bong bóng và lướt sóng giữa chiến trường là niềm vui lớn nhất của cuộc đời!",
    10000046: "Đội chiếc mũ rơm ra khơi — người đàn ông mang ước mơ trở thành Vua Hải Tặc!",
    10000049: "Chiến binh biến hình tốc độ cao, linh hoạt áp đảo mọi chiến tuyến!",
    10000052: "Kẻ duy vật kiên định, tuyệt đối không tin vào mấy chuyện ma quỷ hư vô!",
    10000053: "Ai cũng gọi tôi là Superman, thực ra tôi vẫn là chàng SuperBoy trẻ trung!",
    10000055: "Biệt danh Ninja Sao Chép chính là ta — không kỹ thuật nào qua nổi con mắt này!",
    10000058: "Tượng đá mới là vĩnh hằng, còn tình yêu chỉ là thoáng qua!",
    10000061: "Sa ngã chỉ là con đường dẫn ta tới sức mạnh tối thượng!",
    10000062: "Tự do là quyền thiêng liêng của mọi sinh vật có tri giác.",
    10000066: "Dù cả thế giới có ập tới, ta vẫn vung kiếm tiến về phía trước!",
    10000070: "Cái chết mới chính là vẻ đẹp đích thực của chiến trường.",
    10000071: "Thử đoán xem, kẻ ngươi vừa bắn trúng có thật sự là ta không?",
    10000075: "Chiến thần vô song giáng lâm nhân thế!",
    10000078: "Tất cả những kẻ trước mặt đều chỉ là mục tiêu dưới lưỡi kiếm của ta!",
    10000081: "Rượu nhập hào tràng, bảy phần hóa ánh trăng, ba phần thành kiếm khí vang danh thiên hạ.",
    10000086: "Thiên hạ chẳng phải của yêu, chẳng phải của người, mà là của muôn loài chúng sinh.",
    10000100: "Kẻ mạnh nhờ công nghệ tối tân — chiến binh Wakanda không biết sợ hãi là gì!",
}

SHOP_ITEM_DESC_VI: dict[int, str] = {
    # Avatars (GT=3)
    2801034: "Tôn thờ đạo sát thủ, ẩn mình trong bóng tối để thực thi công lý! Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2801041: "Dáng vẻ uy nghiêm, một mình cản vạn quân, toàn thân đầy khí phách anh hùng! Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802001: "Cô gái đội mũ nồi đỏ đầy khí chất và mạnh mẽ. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802002: "Cô gái nhà bên dễ thương với mái tóc buộc đuôi ngựa. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802003: "Công chúa bộ lạc Maya tràn đầy sức sống hoang dã. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802005: "Cô gái sở hữu siêu năng lực bí ẩn, đừng dại mà chọc giận cô ấy! Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802010: "Dù không cần đũa phép, cô vẫn có thể dễ dàng thi triển ma thuật. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802011: "Học viên ưu tú của học viện Ninja, được rất nhiều người ngưỡng mộ. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802012: "Tinh thần hiệp sĩ cao quý luôn chảy trong huyết quản của nàng. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802014: "Nữ thần trí tuệ và chiến tranh cùng năm hộ vệ bất bại. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802015: "Tiên nữ Chức Nữ xinh đẹp dịu dàng trong truyền thuyết Ngưu Lang Chức Nữ. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802017: "Không khí năm mới rộn ràng, chúc mọi chỉ huy vạn sự như ý! Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802018: "Sự kết hợp hoàn hảo giữa vẻ trí thức sắc sảo và phong cách đồng phục cuốn hút. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    2802019: "Thiếu nữ linh xà duyên dáng đầy bí ẩn trong truyền thuyết Bạch Xà. Vào Kho → Thời trang để thay đổi diện mạo nhân vật.",
    # Material (GT=5)
    4000001: "Dùng để chuyển đổi cấp sao, cấp cường hóa và cấp độ của Trợ Thủ. Cấu trúc tinh vi giúp bảo toàn dữ liệu an toàn tuyệt đối.",
    # Decor (GT=8)
    2900001: "Vật phẩm trang trí thay đổi khung viền và hình nền hồ sơ. Cảm nhận không khí Tết rộn ràng với khung viền đầy may mắn!",
    2900002: "Vật phẩm trang trí thay đổi khung viền và hình nền hồ sơ. Cùng người thương bước qua cánh cửa tình yêu đến vương quốc huyền bí!",
    2900005: "Vật phẩm trang trí thay đổi khung viền và hình nền hồ sơ. Trời xanh, thảm cỏ, cánh diều và bạn bè — ký ức thật tuyệt đẹp!",
    2900006: "Vật phẩm trang trí thay đổi khung viền và hình nền hồ sơ. Thế giới đại dương sống động dưới làn nước trong xanh!",
    2900009: "Vật phẩm trang trí thay đổi khung viền và hình nền hồ sơ. Đêm Trung Thu trăng tròn gió mát thật tuyệt vời!",
}

SKIN_GRADE_BY_QUALITY: dict[int, str] = {1: "B", 2: "A", 3: "S", 4: "SS", 5: "SSS"}


def localize_shop_desc(
    raw_desc: str,
    *,
    goods_type: int,
    template_oid: int,
    name: str,
    tank_id: int,
    tanks_map: dict[str, Any],
    skin_items: dict[str, list[Any]],
    garage_skins: dict[str, list[int]],
    skills_map: dict[str, Any],
) -> str:
    """Guarantee clean Vietnamese descriptions (ZERO raw Chinese CJK) for every shop item."""
    desc = clean_bb_text(raw_desc)
    if goods_type == 2 and template_oid in TANK_DESC_VI and (not desc or CJK_RE.search(desc)):
        return TANK_DESC_VI[template_oid]
    if template_oid in SHOP_ITEM_DESC_VI and (not desc or CJK_RE.search(desc)):
        return SHOP_ITEM_DESC_VI[template_oid]
    if desc and not CJK_RE.search(desc):
        return desc

    tank_obj = tanks_map.get(str(tank_id)) or tanks_map.get(str(template_oid)) or {}
    tank_name = str(tank_obj.get("name") or "").strip()

    if goods_type == 6:
        sk = skin_items.get(str(template_oid), [])
        ext_id = sk[1] if len(sk) > 1 else 0
        qual = sk[2] if len(sk) > 2 else 4
        if not tank_name and len(sk) > 0:
            tk_ref = tanks_map.get(str(sk[0]), {})
            tank_name = str(tk_ref.get("name") or "").strip()

        grade_m = re.search(r"(?:皮肤)?评级[：:]\s*(?:#COLOR_[0-9a-fA-F]+_)?(SSS|SS|S|A|B)", raw_desc or "")
        grade = grade_m.group(1) if grade_m else SKIN_GRADE_BY_QUALITY.get(qual, "S")

        if "第二代型号" in (raw_desc or "") or "4级" in (raw_desc or ""):
            feat = f"Phiên bản nâng cấp thế hệ II của {tank_name or name}, cải thiện hệ thống vũ khí và phòng thủ."
            obtain = "Đạt Tank cấp 4 nhận ngay hoặc mua tại Cửa hàng"
        elif "第三代型号" in (raw_desc or "") or "5级" in (raw_desc or ""):
            feat = f"Phiên bản nâng cấp thế hệ III của {tank_name or name}, nâng cấp toàn diện hỏa lực và giáp bảo vệ."
            obtain = "Đạt Tank cấp 5 nhận ngay hoặc mua tại Cửa hàng"
        else:
            target = tank_name or "chiến xa"
            feat = f"Trang phục hạng {grade} đặc biệt dành cho {target}, mang diện mạo và phong cách chiến đấu nổi bật."
            obtain = "Mua tại Cửa hàng hoặc tham gia Sự kiện" if "活动" in (raw_desc or "") else "Mua trực tiếp tại Cửa hàng"

        parts = [
            f"Trang phục: {name} | Hạng: {grade}",
            feat,
            f"Nguồn nhận: {obtain}.",
        ]

        ov_ids = garage_skins.get(str(ext_id), []) if ext_id else []
        ov_names: list[str] = []
        for sid in ov_ids:
            sk_doc = skills_map.get(str(sid))
            if sk_doc:
                sn = clean_bb_text(str(sk_doc.get("name") or ""))
                if sn and not CJK_RE.search(sn) and sn not in ov_names:
                    ov_names.append(sn)
        if ov_names:
            parts.append("Hiệu ứng tiến hóa kỹ năng: " + ", ".join(ov_names) + ".")
        elif "进化效果" in (raw_desc or ""):
            parts.append("Hiệu ứng tiến hóa: Đổi mới kỹ năng và hiệu ứng chiến đấu đặc biệt!")

        out = "\n".join(parts)
        return re.sub(r"[\u4e00-\u9fff]+", "", out).strip()

    if goods_type == 2:
        pos = clean_bb_text(str(tank_obj.get("pos") or ""))
        if pos and not CJK_RE.search(pos):
            return f"Chiến xa {name} ({pos}) — mở khóa vĩnh viễn để sử dụng trong mọi chế độ chiến đấu!"
        return f"Chiến xa {name} — mở khóa vĩnh viễn để sử dụng trong mọi chế độ chiến đấu!"
    if goods_type == 3:
        return f"Thời trang {name} — vào Kho → Thời trang để thay đổi diện mạo nhân vật."
    if goods_type == 8:
        return f"Trang trí {name} — thay đổi khung viền và hình nền hồ sơ cá nhân."
    if goods_type == 5:
        return f"Nguyên liệu {name} — dùng để cường hóa, nâng cấp và tiến hóa trang bị chiến xa."
    return f"Vật phẩm {name} — sử dụng trong Kho để nhận thưởng và hỗ trợ chiến đấu."


def extract_shop(
    cat: dict[str, Any],
    tanks_data: dict[str, Any],
    items_data: dict[str, Any],
    skills_data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Build complete unified shop catalog covering all 8 tabs expected by shop_model.gd:
      gt=1: Đề cử (Featured)
      gt=2: Tank (goods_type=2)
      gt=7: Skin (goods_type=6)
      gt=3: Thời trang / Avatars (goods_type=3)
      gt=9: Trang trí / Backgrounds (goods_type=8)
      gt=4: Vật phẩm (goods_type=4)
      gt=5: Nguyên liệu (goods_type=5)
      gt=6: Trợ thủ (goods_type=4)
    """
    normal_shop = read_json(NORMAL_SHOP_PATH, {"offers": [], "boxes": {}})
    lobby_tanks: dict[str, str] = cat["lobby_index"].get("tanks", {})
    bag_items: dict[str, Any] = cat["bag"].get("items", {})
    bag_more: dict[str, Any] = cat["bag"].get("more", {})
    bagx_ornate: dict[str, str] = cat["bagx"].get("ornate", {})
    garage_faces: dict[str, str] = cat["garage"].get("faces", {})
    garage_swf: dict[str, Any] = cat["garage"].get("swf", {})
    garage_skins: dict[str, list[int]] = cat["garage"].get("skins", {})
    asset_tanks: dict[str, int] = cat["asset_index"].get("tanks", {})
    skin_items: dict[str, list[int]] = tanks_data.get("skinItems", {})
    items_map: dict[str, Any] = items_data.get("items", {})
    tanks_map: dict[str, Any] = tanks_data.get("tanks", {})
    skills_map: dict[str, Any] = (skills_data or {}).get("skills", {})

    def has_art(rel: str) -> bool:
        if (ASSET_DIR / rel).exists():
            return True
        if rel.startswith("l/t/") and rel.endswith(".webp"):
            stem = rel[4:-5]
            if stem in garage_swf and (ASSET_DIR / f"e/{garage_swf[stem][0]}.json").exists():
                return True
            if (ASSET_DIR / f"e/face/{stem}.json").exists():
                return True
        return False

    def can_client_describe(goods_type: int, template_oid: int) -> bool:
        tid_s = str(template_oid)
        if goods_type == 2:
            if tid_s not in lobby_tanks:
                return False
            ext = asset_tanks.get(tid_s)
            face = garage_faces.get(str(ext), "")
            return bool(face and has_art(f"l/t/{face}.webp"))
        if tid_s not in bag_items and tid_s not in bag_more:
            return False
        if goods_type == 6:
            sk = skin_items.get(tid_s)
            face = garage_faces.get(str(sk[1]), "") if sk else ""
            if face and has_art(f"l/t/{face}.webp"):
                return True
            # Require either valid tank portrait or valid item icon
            row = bag_items.get(tid_s)
            more = bag_more.get(tid_s)
            ikey = str(row[2]) if (row and len(row) > 2) else (str(more[1]) if (more and len(more) > 1) else "")
            return bool(ikey and has_art(f"l/it/{ikey}.webp"))
        if goods_type == 8:
            orn = bagx_ornate.get(tid_s, "")
            if orn and has_art(f"l/or/{orn}.webp"):
                return True
            row = bag_items.get(tid_s)
            ikey = str(row[2]) if (row and len(row) > 2) else ""
            return bool(ikey and (has_art(f"l/or/{ikey}.webp") or has_art(f"l/it/{ikey}.webp")))
        row = bag_items.get(tid_s)
        more = bag_more.get(tid_s)
        if row and len(row) >= 6:
            ikey = str(row[2])
            if not ikey:
                return False
            return has_art(f"l/av/{ikey}.webp") if parse_int(row[5]) == 4 else has_art(f"l/it/{ikey}.webp")
        if more and len(more) >= 2:
            ikey = str(more[1])
            return bool(ikey and has_art(f"l/it/{ikey}.webp"))
        return False

    goods: list[dict[str, Any]] = []
    seen_gid: set[int] = set()
    seen_tab_tid: set[tuple[int, int]] = set()

    def add_good(rec: dict[str, Any]) -> None:
        gid = int(rec["goodsId"])
        tab = int(rec["firstLabel"])
        tid = int(rec["templateOid"])
        gt_kind = int(rec["goodsType"])
        if gid <= 0 or tid <= 0 or gid in seen_gid:
            return
        if (tab, tid) in seen_tab_tid:
            return
        if not can_client_describe(gt_kind, tid):
            return
        seen_gid.add(gid)
        seen_tab_tid.add((tab, tid))
        goods.append(rec)

    def make_good(
        *,
        goods_id: int,
        first_label: int,
        second_label: int,
        goods_type: int,
        template_oid: int,
        name: str,
        desc: str,
        coin_type: int,
        price1: int,
        price2: int = 0,
        price3: int = 0,
        count1: int = 1,
        coin_type2: int = 0,
        price2_1: int = 0,
        price2_2: int = 0,
        price2_3: int = 0,
        is_new: int = 0,
        is_hot: int = 0,
        is_agio: int = 0,
        agio_price1: int = 0,
        can_use_gift: int = 0,
        grant_kind: str = "item",
        container_type: int = 2,
        max_count: int = 99,
        auto_use: bool = False,
        box_id: int = 0,
        tank_id: int = 0,
    ) -> dict[str, Any]:
        loc_desc = localize_shop_desc(
            desc,
            goods_type=goods_type,
            template_oid=template_oid,
            name=name,
            tank_id=tank_id,
            tanks_map=tanks_map,
            skin_items=skin_items,
            garage_skins=garage_skins,
            skills_map=skills_map,
        )
        return {
            "goodsId": goods_id,
            "firstLabel": first_label,
            "secondLabel": second_label,
            "goodsType": goods_type,
            "templateOid": template_oid,
            "name": name,
            "desc": loc_desc,
            "limitLevel": 0,
            "vipLevel": 0,
            "count1": count1,
            "count2": 0,
            "count3": 0,
            "coinType": coin_type,
            "price1": price1,
            "price2": price2,
            "price3": price3,
            "coinType2": coin_type2,
            "price2_1": price2_1,
            "price2_2": price2_2,
            "price2_3": price2_3,
            "isNew": is_new,
            "isHot": is_hot,
            "isAgio": is_agio,
            "agioPrice1": agio_price1,
            "agioPrice2": 0,
            "agioPrice3": 0,
            "agioPrice2_1": 0,
            "agioPrice2_2": 0,
            "agioPrice2_3": 0,
            "isLimitTime": 0,
            "isLimitCount": 0,
            "canUseGift": can_use_gift,
            "grantKind": grant_kind,
            "containerType": container_type,
            "maxCount": max_count,
            "autoUse": auto_use,
            "boxId": box_id,
            "tankId": tank_id,
        }

    # 1. Official normal_shop_catalog.json offers (tabs 1, 2, 4, 5, 6, 7)
    for idx, off in enumerate(normal_shop.get("offers", [])):
        tab = parse_int(off.get("tab"), 1)
        gid = parse_int(off.get("goodsId"))
        tid = parse_int(off.get("itemId"))
        grant_kind = str(off.get("grantKind", "item"))
        cont = parse_int(off.get("containerType"), 2)

        if grant_kind == "tank":
            goods_type = 2
            tank_id = tid
        elif grant_kind == "skin" or tab == 7 or cont == 6:
            goods_type = 6
            sk = skin_items.get(str(tid), [])
            tank_id = sk[0] if sk else 0
        elif tab == 5 or cont == 3:
            goods_type = 5
            tank_id = 0
        else:
            goods_type = 4
            tank_id = 0

        payments = off.get("payments", [])
        p1 = payments[0] if len(payments) > 0 else {"coinType": 2, "price": 1000, "quantity": 1}
        p2 = payments[1] if len(payments) > 1 else None

        add_good(make_good(
            goods_id=gid,
            first_label=tab,
            second_label=1,
            goods_type=goods_type,
            template_oid=tid,
            name=clean_bb_text(str(off.get("name", ""))),
            desc=clean_bb_text(str(off.get("description", ""))),
            coin_type=parse_int(p1.get("coinType"), 2),
            price1=parse_int(p1.get("price"), 100),
            count1=max(1, parse_int(p1.get("quantity"), 1)),
            coin_type2=parse_int(p2.get("coinType"), 0) if p2 else 0,
            price2_1=parse_int(p2.get("price"), 0) if p2 else 0,
            is_hot=1 if tab == 1 else 0,
            is_new=1 if idx < 8 else 0,
            can_use_gift=1 if off.get("canUseGift") else 0,
            grant_kind=grant_kind,
            container_type=cont,
            max_count=parse_int(off.get("maxCount"), 99),
            auto_use=bool(off.get("autoUse")),
            box_id=parse_int(off.get("boxId")),
            tank_id=tank_id,
        ))

    # 2. SQLite cosmetic_shop_catalog (tabs 3=Avatar, 9=Decorate) + cShopQuery skins
    if SQLITE_PATH.exists():
        conn = sqlite3.connect(str(SQLITE_PATH))
        cur = conn.cursor()
        row = cur.execute("SELECT value FROM settings WHERE name='cosmetic_shop_catalog'").fetchone()
        if row:
            cosmetic = json.loads(row[0])
            for cid_s, info in sorted(cosmetic.items(), key=lambda kv: parse_int(kv[0])):
                cid = parse_int(info.get("id") or cid_s)
                label = parse_int(info.get("label"), 3)
                cont = parse_int(info.get("container"), 4 if label == 3 else 7)
                goods_type = 3 if label == 3 else 8
                it = items_map.get(str(cid), {})
                add_good(make_good(
                    goods_id=70_000_000 + cid,
                    first_label=label,
                    second_label=1,
                    goods_type=goods_type,
                    template_oid=cid,
                    name=it.get("name", f"Cosmetic {cid}"),
                    desc=it.get("desc", ""),
                    coin_type=2,  # Silver/Golden
                    price1=100,
                    price2=250,
                    price3=600,
                    count1=1,
                    grant_kind="item",
                    container_type=cont,
                    max_count=1,
                ))

        # Parse cShopQuery capture for official skin prices
        cap_row = cur.execute(
            "SELECT payload FROM http_bootstrap WHERE name='live_netzone.id.vn_capi_cShopQuery.php_'"
        ).fetchone()
        if cap_row and cap_row[0]:
            try:
                root = ET.fromstring(cap_row[0])
                for elem in root.findall("row"):
                    a = elem.attrib
                    gt_type = parse_int(a.get("goods_type"))
                    tid = parse_int(a.get("template_oid"))
                    if gt_type == 6 and tid > 0:
                        sk = skin_items.get(str(tid), [])
                        it = items_map.get(str(tid), {})
                        add_good(make_good(
                            goods_id=parse_int(a.get("goods_id")),
                            first_label=7,
                            second_label=1,
                            goods_type=6,
                            template_oid=tid,
                            name=it.get("name", f"Skin {tid}"),
                            desc=it.get("desc", ""),
                            coin_type=parse_int(a.get("coin_type"), 1),
                            price1=max(100, parse_int(a.get("price1"), 1800)),
                            coin_type2=2,
                            price2_1=max(5000, parse_int(a.get("price1"), 1800) * 10),
                            is_new=parse_int(a.get("is_new")),
                            can_use_gift=1,
                            grant_kind="skin",
                            container_type=6,
                            max_count=1,
                            tank_id=sk[0] if sk else 0,
                        ))
            except ET.ParseError:
                pass
        conn.close()

    # 3. Add all remaining playable tanks to Tab 2 (Tank) so every tank is buyable
    for tid_s, tank in sorted(tanks_data["tanks"].items(), key=lambda kv: (-kv[1]["sort"], kv[1]["id"])):
        tid = tank["id"]
        gid = 80_000_000 + (tid - 10_000_000)
        base_cash = 360 + (tank["hard"] * 120)
        base_silver = 50_000 + (tank["hard"] * 25_000)
        add_good(make_good(
            goods_id=gid,
            first_label=2,
            second_label=1,
            goods_type=2,
            template_oid=tid,
            name=tank["name"],
            desc=tank["desc"] or tank["pos"],
            coin_type=1,
            price1=base_cash,
            coin_type2=2,
            price2_1=base_silver,
            can_use_gift=1,
            grant_kind="tank",
            container_type=0,
            max_count=1,
            tank_id=tid,
        ))

    # 4. Add remaining valid skin items to Tab 7 (Skin) so players can buy skins for any tank
    for skin_item_s, sk in sorted(skin_items.items(), key=lambda kv: parse_int(kv[0])):
        sid = parse_int(skin_item_s)
        tank_id = sk[0]
        qual = sk[2] if len(sk) > 2 else 4
        it = items_map.get(skin_item_s, {})
        price_cash = {2: 400, 3: 800, 4: 1500, 5: 2500}.get(qual, 1200)
        add_good(make_good(
            goods_id=85_000_000 + (sid % 1_000_000),
            first_label=7,
            second_label=1,
            goods_type=6,
            template_oid=sid,
            name=it.get("name", f"Skin {sid}"),
            desc=it.get("desc", ""),
            coin_type=1,
            price1=price_cash,
            coin_type2=2,
            price2_1=price_cash * 20,
            can_use_gift=1,
            grant_kind="skin",
            container_type=6,
            max_count=1,
            tank_id=tank_id,
        ))

    # 5. Add halo items to Tab 4 (Vật phẩm)
    for halo in items_data.get("haloItems", []):
        hid = halo["itemId"]
        it = items_map.get(str(hid), {})
        add_good(make_good(
            goods_id=86_000_000 + (hid % 1_000_000),
            first_label=4,
            second_label=1,
            goods_type=4,
            template_oid=hid,
            name=halo["name"],
            desc=it.get("desc", "Vòng sáng trang trí cho Tank"),
            coin_type=1,
            price1=500,
            coin_type2=2,
            price2_1=20000,
            can_use_gift=1,
            grant_kind="item",
            container_type=9,
            max_count=1,
        ))

    # 6. Also feature top 6 popular tanks + 6 popular items in Tab 1 (Đề cử)
    featured_tanks = [10000001, 10000003, 10000019, 10000008, 10000029, 10000031, 10000044, 10000051]
    for tid in featured_tanks:
        tank = tanks_data["tanks"].get(str(tid))
        if not tank:
            continue
        add_good(make_good(
            goods_id=81_000_000 + (tid - 10_000_000),
            first_label=1,
            second_label=1,
            goods_type=2,
            template_oid=tid,
            name=tank["name"],
            desc=tank["desc"] or tank["pos"],
            coin_type=1,
            price1=360,
            coin_type2=2,
            price2_1=50000,
            is_hot=1,
            can_use_gift=1,
            grant_kind="tank",
            container_type=0,
            max_count=1,
            tank_id=tid,
        ))

    # 7. Phase 12: Ensure 5 Event Cross-Link Shop Goods exist (Growth Fund, Monthly Card, VIP Week/Month, Bonfire Wood)
    phase12_shop_goods = [
        dict(
            goods_id=6000523,
            first_label=1,
            second_label=1,
            goods_type=4,
            template_oid=2003166,
            name="Quỹ Trưởng Thành",
            desc="Kích hoạt Quỹ Trưởng Thành nhận ngay 100 Mảnh Sắt + 50 Hồng Bảo và mở khóa 8 mốc thưởng thăng cấp siêu giá trị!",
            coin_type=1,
            price1=999,
            is_new=1,
            is_hot=1,
            can_use_gift=0,
            grant_kind="item",
            container_type=2,
            max_count=1,
        ),
        dict(
            goods_id=6000524,
            first_label=4,
            second_label=1,
            goods_type=4,
            template_oid=2600008,
            name="Thẻ Tháng Xu Khóa",
            desc="Kích hoạt Thẻ Tháng 30 ngày — mỗi ngày đăng nhập nhận ngay 100 Xu và hưởng trọn Phúc Lợi Thẻ Tháng!",
            coin_type=1,
            price1=300,
            is_new=1,
            is_hot=1,
            can_use_gift=0,
            grant_kind="item",
            container_type=2,
            max_count=1,
        ),
        dict(
            goods_id=6000525,
            first_label=1,
            second_label=1,
            goods_type=4,
            template_oid=2200002,
            name="Thẻ VIP Tuần",
            desc="Kích hoạt 7 ngày đặc quyền VIP, nhận thêm EXP, Bạc, Thể Lực và Quà VIP Hàng Ngày.",
            coin_type=1,
            price1=100,
            is_hot=1,
            can_use_gift=0,
            grant_kind="item",
            container_type=2,
            max_count=99,
        ),
        dict(
            goods_id=6000526,
            first_label=1,
            second_label=1,
            goods_type=4,
            template_oid=2200003,
            name="Thẻ VIP Tháng",
            desc="Kích hoạt 30 ngày đặc quyền VIP, nhận thêm EXP, Bạc, Thể Lực và Quà VIP Hàng Ngày.",
            coin_type=1,
            price1=300,
            is_hot=1,
            can_use_gift=0,
            grant_kind="item",
            container_type=2,
            max_count=99,
        ),
        dict(
            goods_id=6000527,
            first_label=5,
            second_label=1,
            goods_type=5,
            template_oid=3205525,
            name="Củi Lửa Trại",
            desc="Dùng để nhóm Lửa Trại trong Tiệc Lửa Trại, tích lũy điểm nhận quà mốc và đổi vật phẩm hiếm.",
            coin_type=1,
            price1=10,
            coin_type2=2,
            price2_1=2000,
            is_hot=1,
            can_use_gift=1,
            grant_kind="item",
            container_type=2,
            max_count=99,
        ),
    ]
    for gspec in phase12_shop_goods:
        add_good(make_good(**gspec))

    return {
        "goods": goods,
        "boxes": normal_shop.get("boxes", {}),
    }


def extract_misc(cat: dict[str, Any]) -> dict[str, Any]:
    # 1. Sprays
    spray_rows = parse_xml_table("SprayTemplate_table.xml")
    bag_sprays: dict[str, list[str]] = cat["bag"].get("sprays", {})
    sprays: list[dict[str, Any]] = []
    for r in spray_rows:
        sid = parse_int(r.get("nId"))
        if sid <= 0:
            continue
        b = bag_sprays.get(str(sid), [])
        sprays.append({
            "id": sid,
            "name": b[0] if len(b) > 0 else clean_bb_text(r.get("szName", "")),
            "desc": b[1] if len(b) > 1 else clean_bb_text(r.get("szDesc", "")),
            "image": b[2] if len(b) > 2 else r.get("szImagePath", ""),
        })

    # 2. Honors
    honor_rows = parse_xml_table("HonorTemplate_table.xml")
    bag_honors: dict[str, list[str]] = cat["bag"].get("honors", {})
    honors_by_id: dict[int, dict[str, Any]] = {}
    for r in honor_rows:
        hid = parse_int(r.get("nId"))
        if hid <= 0:
            continue
        b = bag_honors.get(str(hid), [])
        honors_by_id[hid] = {
            "id": hid,
            "name": b[0] if len(b) > 0 else clean_bb_text(r.get("szName", "")),
            "desc": b[1] if len(b) > 1 else clean_bb_text(r.get("szDesc", "")),
            "resPath": b[2] if len(b) > 2 else r.get("szResPath", ""),
            "effectPath": r.get("szEffectPath", ""),
            "quality": parse_int(r.get("nQuality")),
        }
    for hid_s, b in bag_honors.items():
        hid = parse_int(hid_s)
        if hid > 0 and hid not in honors_by_id:
            honors_by_id[hid] = {
                "id": hid,
                "name": b[0] if len(b) > 0 else f"Honor {hid}",
                "desc": b[1] if len(b) > 1 else "",
                "resPath": b[2] if len(b) > 2 else "",
                "effectPath": "",
                "quality": 0,
            }
    honors = [honors_by_id[k] for k in sorted(honors_by_id.keys())]

    # 3. Quests
    quest_rows = parse_xml_table("QuestTemplate_table.xml")
    vi_quests: dict[str, list[Any]] = cat["quest"].get("quests", {})
    quests: list[dict[str, Any]] = []
    seen_q: set[int] = set()
    # Phase 12: Sync LAN-scaled Bonfire quest thresholds (7101/7103/7105/7107 -> 2400/7200/12000/16800)
    bonfire_quest_thresholds = {7101: 2400, 7103: 7200, 7105: 12000, 7107: 16800}
    for r in quest_rows:
        qid = parse_int(r.get("nQuestId"))
        if qid <= 0 or qid in seen_q:
            continue
        seen_q.add(qid)
        vq = vi_quests.get(str(qid), [])
        reward_items = []
        for idx in range(1, 6):
            iid = parse_int(r.get(f"nItemId{idx}"))
            cnt = parse_int(r.get(f"nItemCount{idx}"))
            if iid > 0 and cnt > 0:
                reward_items.append({"itemId": iid, "count": cnt})
        chk_desc = clean_bb_text(str(vq[3])) if len(vq) > 3 and vq[3] else clean_bb_text(r.get("szCheckDesc", ""))
        chk_cnt = parse_int(r.get("nCheckCount"), 1)
        if qid in bonfire_quest_thresholds:
            chk_cnt = bonfire_quest_thresholds[qid]
            chk_desc = f"Đạt {chk_cnt} điểm"
        quests.append({
            "id": qid,
            "type": parse_int(r.get("nType")),
            "name": clean_bb_text(str(vq[1])) if len(vq) > 1 and vq[1] else clean_bb_text(r.get("szName", "")),
            "desc": clean_bb_text(str(vq[2])) if len(vq) > 2 and vq[2] else clean_bb_text(r.get("szDesc", "")),
            "checkDesc": chk_desc,
            "checkType": parse_int(r.get("nCheckType")),
            "checkId": parse_int(r.get("nCheckId")),
            "checkCount": chk_cnt,
            "startLevel": parse_int(r.get("nStartLevel"), 1),
            "levelMin": parse_int(r.get("nLevelMin"), 1),
            "levelMax": parse_int(r.get("nLevelMax"), 99),
            "fizz": parse_int(r.get("iFizz")),
            "rewardExp": parse_int(r.get("nRewardExp")),
            "rewardGolden": parse_int(r.get("nRewardGolden")),
            "rewardGift": parse_int(r.get("nRewardGift")),
            "items": reward_items,
        })

    # 4. Achievements
    ach_rows = parse_xml_table("AchievementTemplate_table.xml")
    vi_acem: dict[str, list[Any]] = cat["bagx"].get("acem", {})
    achievements: list[dict[str, Any]] = []
    for r in ach_rows:
        aid = parse_int(r.get("nAchievementId"))
        if aid <= 0:
            continue
        va = vi_acem.get(str(aid), [])
        achievements.append({
            "id": aid,
            "type": parse_int(r.get("nType")),
            "object": parse_int(r.get("nObject")),
            "score": parse_int(r.get("nScore")),
            "name": clean_bb_text(str(va[0])) if len(va) > 0 and va[0] else clean_bb_text(r.get("szName", "")),
            "checkDesc": clean_bb_text(str(va[1])) if len(va) > 1 and va[1] else clean_bb_text(r.get("szCheckDesc", "")),
            "icon": str(va[2]) if len(va) > 2 and va[2] else r.get("szIcoin", ""),
            "checkType": parse_int(r.get("nCheckType")),
            "checkId": parse_int(r.get("nCheckId")),
            "checkCount": parse_int(r.get("nCheckCount"), 1),
            "honorId": parse_int(r.get("nHonorId")),
        })

    # 5. Talents
    t_rows = parse_xml_table("TalentTemplate_table.xml")
    tg_rows = parse_xml_table("TalentGroupTemplate_table.xml")
    tl_rows = parse_xml_table("TalentLogicTemplate_table.xml")
    talents_list = []
    for r in t_rows:
        tid = parse_int(r.get("nId"))
        if tid <= 0:
            continue
        talents_list.append({
            "id": tid,
            "name": clean_bb_text(r.get("szName", "")),
            "seriesId": parse_int(r.get("nSeriesId")),
            "grpId": parse_int(r.get("nGrpId")),
            "grpSlot": parse_int(r.get("nGrpSlot")),
            "maxLv": parse_int(r.get("nMaxLv"), 1),
            "showLv": parse_int(r.get("nShowLv")),
            "openLv": parse_int(r.get("nOpenLv")),
            "needPoint": parse_int(r.get("nNeedPoint")),
            "icon": r.get("szIcon", ""),
            "desc": clean_bb_text(r.get("szDesc", "")),
        })
    talent_groups = [
        {
            "seriesId": parse_int(r.get("nSeriesId")),
            "grpId": parse_int(r.get("nGrpId")),
            "maxLv": parse_int(r.get("nMaxLv")),
        }
        for r in tg_rows
    ]
    talent_logic: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for r in tl_rows:
        tid_s = str(parse_int(r.get("nId")))
        lv_s = str(parse_int(r.get("nLv"), 1))
        entries = []
        for idx in (1, 2):
            tt = parse_int(r.get(f"nTalType{idx}"))
            at = parse_int(r.get(f"nAttrType{idx}"))
            vt = parse_int(r.get(f"nValType{idx}"))
            fv = parse_float(r.get(f"fVal{idx}"))
            if tt > 0 or at > 0 or fv != 0.0:
                entries.append({"talType": tt, "attrType": at, "valType": vt, "val": fv})
        talent_logic.setdefault(tid_s, {})[lv_s] = entries

    # 6. Crystals
    ca_rows = parse_xml_table("CrystalAttrTemplate_table.xml")
    cs_rows = parse_xml_table("CrystalSchemeTemplate_table.xml")
    crystal_attr_groups: dict[str, list[dict[str, Any]]] = {}
    for r in ca_rows:
        gid_s = str(parse_int(r.get("nAttrGroupId")))
        crystal_attr_groups.setdefault(gid_s, []).append({
            "attrType": parse_int(r.get("nAttrType")),
            "valType": parse_int(r.get("nValueType")),
            "val": parse_float(r.get("fAttrValue")),
        })
    crystal_slots = [
        {
            "posId": parse_int(r.get("nPosId")),
            "minLevel": parse_int(r.get("nMinLevel"), 1),
            "crystalType": parse_int(r.get("nCrystalType")),
        }
        for r in cs_rows
    ]
    crystals = {
        "items": cat["crystal"].get("items", {}),
        "slots": crystal_slots,
        "attrNames": cat["crystal"].get("attrs", {}),
        "attrGroups": crystal_attr_groups,
        "convert": cat["crystalx"].get("convert", []),
        "recommend": cat["crystal"].get("rmd", {}),
        "pieceItemId": cat["crystal"].get("piece", 8000024),
    }

    # 7. BattleExp
    bexp_rows = parse_xml_table("BattleExpTemplate_table.xml")
    battle_exp: dict[str, list[dict[str, Any]]] = {}
    for r in bexp_rows:
        mode_s = str(parse_int(r.get("nMode"), 1))
        battle_exp.setdefault(mode_s, []).append({
            "level": parse_int(r.get("nLevel"), 1),
            "exp": parse_int(r.get("nExp")),
            "atkAddRate": parse_float(r.get("fAtkAddRate")),
            "maxHpAddRate": parse_float(r.get("fMaxHpAddRate")),
            "coolTimeReduceRate": parse_float(r.get("fSkillCoolTimeReduceRate")),
            "desc": clean_bb_text(r.get("szDesc", "")),
        })
    for mode_s in battle_exp:
        battle_exp[mode_s].sort(key=lambda x: x["level"])

    # 8. CharLevel (row 0 has no nLevel tag -> level 0, matching pvpresult_atlas.gd NEED_EXP[level])
    cl_rows = parse_xml_table("CharLevelTemplate_table.xml")
    char_levels = [
        {
            "level": parse_int(r.get("nLevel"), 0),
            "needExp": parse_int(r.get("iNeedExp")),
            "needMilExp": parse_int(r.get("iNeedMilExp")),
            "thew": parse_int(r.get("iThew")),
        }
        for r in cl_rows
    ]

    # 9. Military Ranks
    mr_rows = parse_xml_table("MilitaryRankTemplate_table.xml")
    military_ranks = [
        {
            "rankId": parse_int(r.get("nRankId")),
            "attrGroupId": parse_int(r.get("nAttrGroupId")),
            "attrIndex": parse_int(r.get("nAttrIndex")),
            "name": clean_bb_text(r.get("szRankName", "")),
            "icon": r.get("szIcon", ""),
            "tankStar": parse_int(r.get("nTankStar")),
        }
        for r in mr_rows
        if parse_int(r.get("nRankId")) > 0
    ]

    # 10. PVP Sections
    pvp_rows = parse_xml_table("PvpSectionTemplate_table.xml")
    bxh_sections: dict[str, list[Any]] = cat["bxh"].get("sections", {})
    pvp_sections = []
    for r in pvp_rows:
        sid = parse_int(r.get("nSectonId"))
        if sid <= 0:
            continue
        vi = bxh_sections.get(str(sid), [])
        pvp_sections.append({
            "mode": parse_int(r.get("nSectionMode"), 1),
            "sectionId": sid,
            "name": str(vi[0]) if vi else clean_bb_text(r.get("szSectionName", "")),
            "score": parse_int(r.get("iSectonScore"), 1000),
            "minScore": parse_int(r.get("iSectonMinScore"), 1000),
            "winScore": parse_int(r.get("iWinScore"), 10),
            "failScore": parse_int(r.get("iFailScore"), -10),
            "frameId": parse_int(r.get("nFrameId")),
        })

    # 11. Faces (chat emotes)
    face_rows = parse_xml_table("FaceTemplate_table.xml")
    faces = [
        {
            "id": parse_int(r.get("nFaceId")),
            "file": r.get("szFileName", ""),
            "priority": parse_int(r.get("iPrioirty")),
        }
        for r in face_rows
        if parse_int(r.get("nFaceId")) > 0
    ]

    return {
        "sprays": sprays,
        "honors": honors,
        "quests": quests,
        "achievements": achievements,
        "talents": {
            "talents": talents_list,
            "groups": talent_groups,
            "logic": talent_logic,
        },
        "crystals": crystals,
        "battleExp": battle_exp,
        "charLevels": char_levels,
        "militaryRanks": military_ranks,
        "pvpSections": pvp_sections,
        "faces": faces,
    }


def classify_scene_item(iid: int, name: str, file_name: str, prop: dict[str, Any]) -> str:
    low = (name + " " + file_name).lower()
    if iid in (102, 13) or "xiuli" in low or "heal" in low or "hp" in low or "修理" in name or "回血" in name:
        return "hp"
    if iid in (103, 213) or "hudun" in low or "cap" in low or "护盾" in name or "钢盔" in name:
        return "shield"
    if iid == 108 or "jiasu" in low or "speed" in low or "加速" in name:
        return "speed"
    if iid in (104, 211) or "hongxing" in low or "starup" in low or "红星" in name or "攻击" in name:
        return "atk"
    if iid == 107 or "weizhuang" in low or "隐形" in name or "隐身" in name:
        return "stealth"
    if "card" in low or "欢乐" in name or "score" in low or "积分" in name:
        return "happy_card"
    if iid in (100, 101, 200, 212) or "dilei" in low or "zhadan" in low or "boom" in low or "地雷" in name:
        return "bomb"
    if prop and prop.get("type") == 2:
        return "zone"
    if iid < 100:
        return "ammo"
    return "other"


def extract_battle_world(cat: dict[str, Any], skills_data: dict[str, Any]) -> dict[str, Any]:
    si_rows = apply_world_boss_changes(
        "client_SceneItem_Templet", parse_xml_table("SceneItem_Templet.xml")
    )
    portal_rows = parse_xml_table("PortalTemplate_table.xml")
    solo_rows = parse_xml_table("SoloPveTemplate_table.xml")
    city_rows = parse_xml_table("CityTemplate_table.xml")
    map_drop_rows = apply_world_boss_changes(
        "client_MapDropTemplate_table", parse_xml_table("MapDropTemplate_table.xml")
    )
    second_drop_rows = parse_xml_table("SecondDropTemplate_table.xml")
    props_map = skills_data.get("props", {})

    scene_items: dict[str, dict[str, Any]] = {}
    for r in si_rows:
        iid = parse_int(r.get("nItemId"))
        if iid <= 0:
            continue
        prop = props_map.get(str(iid), {})
        name = clean_bb_text(r.get("szName", "")) or prop.get("name", "") or f"SceneItem {iid}"
        file_name = r.get("szFileName", "")
        scene_items[str(iid)] = {
            "id": iid,
            "name": name,
            "fileName": file_name,
            "coverSwf": r.get("szCoverSwf", ""),
            "coverEnemySwf": r.get("szCoverEnemySwf", ""),
            "coverNeutralSwf": r.get("szCoverNeutralSwf", ""),
            "removeSwf": r.get("szRemoveSwf", ""),
            "campRadius": parse_int(r.get("nCampRadius")),
            "tankId": parse_int(r.get("nTankId")),
            "propType": prop.get("type", 0),
            "enemyEffectId": prop.get("enemyEffectId", 0),
            "teamEffectId": prop.get("teamEffectId", 0),
            "coolTimeMs": prop.get("coolTimeMs", 0),
            "lifeTimeMs": prop.get("lifeTimeMs", 120000),
            "selectRange": prop.get("selectRange", 60) or parse_int(r.get("nCampRadius"), 60),
            "pickupKind": classify_scene_item(iid, name, file_name, prop),
        }

    # Standard airdrop / ground pickup SceneItem IDs verified in SceneItem_Templet
    airdrop_pickups = [
        scene_items[str(pid)]
        for pid in (102, 103, 104, 107, 108, 211, 213)
        if str(pid) in scene_items
    ]

    portals: dict[str, dict[str, Any]] = {}
    for r in portal_rows:
        pid = parse_int(r.get("nId"))
        if pid <= 0:
            continue
        portals[str(pid)] = {
            "id": pid,
            "alertRange": parse_int(r.get("nAlertRange"), 72),
            "openImage": r.get("szOpenImage", ""),
            "closeImage": r.get("szCloseImage", ""),
            "cdImage": r.get("szCDImage", ""),
        }

    solo_pve: dict[str, dict[str, int]] = {}
    for r in solo_rows:
        mid = parse_int(r.get("nId"))
        if mid <= 0:
            continue
        solo_pve[str(mid)] = {
            "mapId": mid,
            "time1": parse_int(r.get("iTime1")),
            "time2": parse_int(r.get("iTime2")),
            "dead1": parse_int(r.get("iDead1")),
            "dead2": parse_int(r.get("iDead2")),
            "beHarm": parse_int(r.get("iBeHarm")),
            "baseHp1": parse_int(r.get("iBaseHp1")),
            "baseHp2": parse_int(r.get("iBaseHp2")),
        }

    cities: list[dict[str, Any]] = []
    for r in city_rows:
        cid = parse_int(r.get("nId"))
        if cid <= 0:
            continue
        cities.append({
            "id": cid,
            "countryId": parse_int(r.get("nCountryId")),
            "cityType": parse_int(r.get("nCityType")),
            "mapId": parse_int(r.get("nMapId")),
            "heroMapId": parse_int(r.get("nHeroMapId")),
            "preId": parse_int(r.get("nPreId")),
            "levelMin": parse_int(r.get("nLevelMin"), 1),
            "btScoreNeed": clean_bb_text(r.get("szBtScoreNeed", "")),
            "guiImage": r.get("szGuiImage", ""),
        })

    map_drops: dict[str, list[int]] = {}
    for r in map_drop_rows:
        mid = parse_int(r.get("nMapId"))
        if mid <= 0:
            continue
        items = [parse_int(r.get(f"nItemId{i}")) for i in range(1, 7)]
        map_drops[str(mid)] = [x for x in items if x > 0]

    second_drops: dict[str, list[dict[str, int]]] = {}
    for r in second_drop_rows:
        did = parse_int(r.get("nID"))
        iid = parse_int(r.get("nItemID"))
        if did <= 0 or iid <= 0:
            continue
        second_drops.setdefault(str(did), []).append({
            "itemId": iid,
            "minCount": max(1, parse_int(r.get("iCountMin"), 1)),
            "maxCount": max(1, parse_int(r.get("iCountMax"), 1)),
            "rate": parse_int(r.get("iDropRate"), 10000),
            "bind": parse_int(r.get("iBind")),
        })

    pve_balance = read_json(PVE_BALANCE_PATH, {})
    world_boss_map = read_json(WORLD_BOSS_MAP_PATH, {})

    # MapOutputItems.xml (<g_MapOutputItems><map mapId="..."><items><item itemId="..."/></items></map></g_MapOutputItems>)
    map_output_items: dict[str, list[int]] = {}
    moi_path = XML_DIR / "MapOutputItems.xml"
    if moi_path.exists():
        try:
            moi_tree = ET.parse(moi_path)
            moi_root = moi_tree.getroot()
            for mp_el in moi_root.iter("map"):
                mid = parse_int(mp_el.attrib.get("mapId"))
                if mid <= 0:
                    continue
                iids = [parse_int(it.attrib.get("itemId")) for it in mp_el.iter("item")]
                iids = [x for x in iids if x > 0]
                if iids:
                    map_output_items[str(mid)] = iids
        except ET.ParseError:
            pass

    # Cosmic Secret Realm maps (7001..7030 -> COSMIC_MAPS underlying PVE map.json)
    cosmic_maps: list[dict[str, Any]] = []
    for floor, base_mid in sorted(COSMIC_MAPS.items()):
        cosmic_maps.append({
            "mapId": COSMIC_BASE + floor,
            "floor": floor,
            "baseMapId": base_mid,
            "name": f"Bí Cảnh Vũ Trụ No.{floor}",
            "durationSec": 300,
            "difficultyScale": round(1.0 + (floor - 1) * 0.08, 2),
        })

    # Phase 6: PVE Chapters 1-9 Scripted Encounter & Boss Data (49 Normal + 44 Hard aliases)
    pbt_path = ROOT_DIR / "client_godot" / "battle" / "pve_boss_table.gd"
    boss_table: dict[int, str] = {}
    if pbt_path.exists():
        pbt_txt = pbt_path.read_text(encoding="utf-8", errors="ignore")
        for m in re.finditer(r'"(\d+)":\s*\[\s*\d+\s*,\s*"([^"]*)"\s*\]', pbt_txt):
            boss_table[int(m.group(1))] = m.group(2)

    dialogs_path = ROOT_DIR / "client_godot" / "assets" / "i18n" / "dialogs.json"
    dialog_rows: dict[str, Any] = read_json(dialogs_path, {}).get("rows", {})

    # Open SQLite once to extract authentic battle_map_* hazards & PVE ambush definitions
    sqlite_maps: dict[int, dict[str, Any]] = {}
    if SQLITE_PATH.exists():
        con = sqlite3.connect(str(SQLITE_PATH))
        try:
            for name, val in con.execute("SELECT name, value FROM settings WHERE name LIKE 'battle_map_%'").fetchall():
                try:
                    mid_i = int(name.split("_")[-1])
                    sqlite_maps[mid_i] = json.loads(val)
                except (ValueError, json.JSONDecodeError):
                    pass
        finally:
            con.close()

    normal_to_hard = {norm: hard for hard, norm in PVE_HARD_TO_NORMAL.items()}
    pve_scripts: dict[str, dict[str, Any]] = {}
    for chapter, mids in PVE_CHAPTERS.items():
        for mid in mids:
            mj = read_json(MAPS_DIR / str(mid) / "map.json", {})
            raw_zones, raw_rules, raw_waves, raw_paths, raw_logic, raw_t2 = [], [], [], [], [], []
            for ch in mj.get("chunks", []):
                tag = ch.get("tag")
                d = ch.get("data", {})
                if tag == 2:
                    raw_t2 = d.get("npcs", [])
                elif tag == 8:
                    raw_zones = d.get("zones", [])
                elif tag == 9:
                    raw_rules = d.get("npcCreateRules", [])
                    raw_paths = d.get("paths", [])
                    raw_logic = d.get("findPathLogic", [])
                elif tag == 10:
                    raw_waves = d.get("waves", [])

            # Normalize tag 8 ambush / trigger zones
            zones_out: list[dict[str, Any]] = []
            ambush_talks: list[int] = []
            for z_idx, z in enumerate(raw_zones):
                bx = parse_int(z.get("beginX"))
                by = parse_int(z.get("beginY"))
                zw = parse_int(z.get("width"))
                zh = parse_int(z.get("height"))
                scripts = z.get("scripts") or []
                z_talks: list[int] = []
                z_spawns: list[int] = []
                z_removes: list[int] = []
                for sc in scripts:
                    st = parse_int(sc.get("type"))
                    pa = parse_int(sc.get("paramA"))
                    if st == 6 and str(pa) in dialog_rows:
                        z_talks.append(pa)
                        if pa not in ambush_talks:
                            ambush_talks.append(pa)
                    elif st in (1, 4, 11) and pa > 0:
                        z_spawns.append(pa)
                    elif st in (2, 7) and pa > 0:
                        z_removes.append(pa)
                zones_out.append({
                    "id": parse_int(z.get("nId"), z_idx),
                    "x1": bx,
                    "y1": by,
                    "x2": bx + zw,
                    "y2": by + zh,
                    "width": zw,
                    "height": zh,
                    "centerX": bx + zw // 2,
                    "centerY": by + zh // 2,
                    "talkIds": z_talks,
                    "spawnRuleIds": z_spawns,
                    "removeNpcIds": z_removes,
                })

            # Group tag 9 rules by waveIndex and collect bosses & talk IDs
            rules_by_wave: dict[int, list[dict[str, Any]]] = {}
            all_nids: set[int] = set()
            for r in raw_rules:
                widx = parse_int(r.get("waveIndex"), 1)
                nids = [parse_int(x) for x in (r.get("npcIds") or []) if parse_int(x) > 0]
                all_nids.update(nids)
                rules_by_wave.setdefault(widx, []).append({
                    "camp": parse_int(r.get("camp")),
                    "x": parse_int(r.get("posX")),
                    "y": parse_int(r.get("posY")),
                    "beginSecond": parse_int(r.get("beginSecond")),
                    "intervalSecond": parse_int(r.get("intervalSecond")),
                    "reliveCount": parse_int(r.get("reliveCount")),
                    "findPathLogicId": parse_int(r.get("findPathLogicId")),
                    "createPointId": parse_int(r.get("createPointId")),
                    "npcIds": nids,
                })
            for n in raw_t2:
                tid = parse_int(n.get("templetId") or n.get("templateId"))
                if tid > 0:
                    all_nids.add(tid)

            wave_talks_by_idx: dict[int, list[int]] = {}
            all_talks: list[int] = []
            for w in raw_waves:
                widx = parse_int(w.get("waveIndex"), 1)
                wt = []
                for sc in (w.get("scripts") or []):
                    st = parse_int(sc.get("type"))
                    pa = parse_int(sc.get("paramA"))
                    if st == 6 and str(pa) in dialog_rows:
                        wt.append(pa)
                        if pa not in all_talks:
                            all_talks.append(pa)
                wave_talks_by_idx[widx] = wt
            for pa in ambush_talks:
                if pa not in all_talks:
                    all_talks.append(pa)

            wave_indices = sorted(set(rules_by_wave.keys()) | set(wave_talks_by_idx.keys()))
            if not wave_indices:
                wave_indices = [1]
            waves_out = []
            for widx in wave_indices:
                sp = rules_by_wave.get(widx, [])
                enemy_cnt = sum(len(s["npcIds"]) for s in sp if s["camp"] != 1)
                waves_out.append({
                    "waveIndex": widx,
                    "talkIds": wave_talks_by_idx.get(widx, []),
                    "enemyCount": enemy_cnt,
                    "spawns": sp,
                })

            # Phase 13 (T2-2A): Exclude CNY event bonus horses {5000, 5001, 5002} and any NPC missing from a/l/ainpc.json["t"]
            # so Ch.5 / Hard / Cosmic maps spawn visible Alien Boss 566 (ext=1002) instead of invisible 5001!
            ainpc_valid_ids = {parse_int(k) for k in ((cat.get("ainpc") or {}).get("t") or {}).keys()}
            if not ainpc_valid_ids and (ASSET_DIR / "l" / "ainpc.json").exists():
                ainpc_valid_ids = {
                    parse_int(k)
                    for k in (json.loads((ASSET_DIR / "l" / "ainpc.json").read_text(encoding="utf-8")).get("t") or {}).keys()
                }
            excluded_event_bosses = {5000, 5001, 5002}
            bosses_out = [
                {"templateId": bid, "name": boss_table[bid]}
                for bid in sorted((all_nids & set(boss_table.keys())) - excluded_event_bosses)
                if not ainpc_valid_ids or bid in ainpc_valid_ids
            ]
            if not bosses_out:
                fb_id = PVE_CHAPTER_FALLBACK_BOSS.get(chapter, 1120)
                bosses_out = [{"templateId": fb_id, "name": boss_table.get(fb_id, f"Boss {fb_id}"), "fallback": True}]

            # Categorize verified 1580 talk IDs into intro / ambush / boss / victory
            intro_talks = wave_talks_by_idx.get(wave_indices[0], [])[:2] if wave_indices else []
            if not intro_talks and all_talks:
                intro_talks = all_talks[:1]
            boss_talks = wave_talks_by_idx.get(wave_indices[-1], [])[:2] if len(wave_indices) > 1 else []
            if not boss_talks and len(all_talks) >= 2:
                boss_talks = [all_talks[-1]]
            victory_talks = [all_talks[-1]] if all_talks else []

            # Simplify patrol paths for compact JSON
            patrol_paths = []
            for p_idx, p in enumerate(raw_paths):
                pts_raw = p.get("points") or p.get("pathPoints") or []
                pts = []
                for pt in pts_raw:
                    if isinstance(pt, dict):
                        pts.append([parse_int(pt.get("x") or pt.get("iCenterX")), parse_int(pt.get("y") or pt.get("iCenterY"))])
                    elif isinstance(pt, (list, tuple)) and len(pt) >= 2:
                        pts.append([parse_int(pt[0]), parse_int(pt[1])])
                patrol_paths.append({
                    "id": parse_int(p.get("nId") or p.get("pathId"), p_idx + 1),
                    "beginPointId": parse_int(p.get("beginPointId")),
                    "endPointId": parse_int(p.get("endPointId")),
                    "points": simplify_route(pts),
                })

            pve_scripts[str(mid)] = {
                "mapId": mid,
                "canonicalMapId": mid,
                "hardMapId": normal_to_hard.get(mid, 0),
                "isHard": False,
                "difficultyScale": 1.0,
                "chapter": chapter,
                "cityId": PVE_CITIES.get(mid, 0),
                "name": PVE_NAMES.get(mid, f"PVE {mid}"),
                "zones": zones_out,
                "waves": waves_out,
                "bosses": bosses_out,
                "primaryBossId": bosses_out[0]["templateId"],
                "bossPhases": [
                    {"hpRatio": 0.50, "kind": "enrage_adds", "atkMult": 1.25, "speedMult": 1.15, "summonCount": 2},
                    {"hpRatio": 0.25, "kind": "barrage_frenzy", "atkMult": 1.45, "barrageCount": 6, "aoeRadius": 220},
                ],
                "talks": {
                    "intro": intro_talks,
                    "ambush": ambush_talks,
                    "boss": boss_talks,
                    "victory": victory_talks,
                    "all": all_talks,
                },
                "patrolPaths": patrol_paths,
                "findPathLogic": raw_logic,
                "coopScaling": {"hpPerExtraHuman": 0.45, "dmgPerExtraHuman": 0.15},
            }

    # Phase 6: Special Map Hazards (Maps 1, 17, 18, 20, 21, 35, 36, 40, 170 from bangbang.sqlite3)
    map_hazards: dict[str, dict[str, Any]] = {}

    if 1 in sqlite_maps:
        d1 = sqlite_maps[1]
        gate_links = []
        for n in d1.get("npcs", []):
            if n.get("removes") or n.get("spider_nest"):
                gate_links.append({
                    "instance": parse_int(n.get("instance")),
                    "templateId": parse_int(n.get("template")),
                    "x": parse_int(n.get("x")),
                    "y": parse_int(n.get("y")),
                    "camp": parse_int(n.get("camp")),
                    "removes": [parse_int(x) for x in (n.get("removes") or [])],
                    "spiderNestPoint": parse_int(n.get("spider_nest")),
                })
        map_hazards["1"] = {
            "mapId": 1,
            "type": "maya",
            "name": "Maya Tiên Tri",
            "spiderNests": [
                {
                    "templateId": parse_int(sn.get("template"), 2104),
                    "point": parse_int(sn.get("point")),
                    "x": parse_int(sn["position"][0]),
                    "y": parse_int(sn["position"][1]),
                    "count": 2,
                    "hp": 139,
                    "speed": 140,
                    "detonateDamage": 500,
                    "detonateRadius": 144,
                }
                for sn in d1.get("spider_nests", [])
            ],
            "gateLinks": gate_links,
            "chieftains": [
                {
                    "templateId": parse_int(rb.get("template"), 2102),
                    "camp": parse_int(rb.get("camp")),
                    "x": parse_int(rb["position"][0]),
                    "y": parse_int(rb["position"][1]),
                }
                for rb in d1.get("robos", [])
            ],
            "questDurationMs": 90000,
            "questRewardScore": 3,
            "airDropIntervalMs": 60000,
        }

    if 17 in sqlite_maps:
        d17 = sqlite_maps[17]
        map_hazards["17"] = {
            "mapId": 17,
            "type": "fastfood",
            "name": "Fastfood KFC",
            "mascots": [
                {
                    "templateId": parse_int(m.get("template")),
                    "camp": parse_int(m.get("camp")),
                    "x": parse_int(m["position"][0]),
                    "y": parse_int(m["position"][1]),
                    "hp": 5000,
                    "speed": 60,
                    "healIntervalMs": 10000,
                    "healRadius": 216,
                    "healFlat": 300,
                    "healRatio": 0.05,
                    "healSkillId": 1000058,
                    "colorBuffId": 249 if parse_int(m.get("camp")) == 1 else 250,
                    "route": simplify_route(
                        (m.get("paths") or [{}])[0].get("points", []) if m.get("paths") else []
                    ),
                }
                for m in d17.get("mascots", [])
            ],
        }

    if 18 in sqlite_maps:
        d18 = sqlite_maps[18]
        map_hazards["18"] = {
            "mapId": 18,
            "type": "totems",
            "name": "Hoang Dã Đại Địa",
            "respawnMs": 30000,
            "staticTotemTemplates": [1171, 1172],
            "totems": [
                {
                    "templateId": parse_int(t.get("template")),
                    "camp": parse_int(t.get("camp")),
                    "x": parse_int(t["position"][0]),
                    "y": parse_int(t["position"][1]),
                    "respawnMs": 30000,
                }
                for t in d18.get("totems", [])
            ],
        }

    for escort_mid, escort_label in ((20, "Bò sữa chạy nhanh"), (36, "Khu Mỏ Bức Xạ")):
        if escort_mid in sqlite_maps:
            de = sqlite_maps[escort_mid]
            map_hazards[str(escort_mid)] = {
                "mapId": escort_mid,
                "type": "escort",
                "name": escort_label,
                "herdRadius": 240,
                "baseSpeed": 100,
                "extraHerderSpeed": 12,
                "herderBuffId": 50313,
                "movingBuffId": 50315,
                "respawnMs": 3000,
                "scoreOnArrival": 1,
                "barns": [
                    {
                        "templateId": parse_int(b.get("template")),
                        "camp": parse_int(b.get("camp")),
                        "x": parse_int(b["position"][0]),
                        "y": parse_int(b["position"][1]),
                    }
                    for b in de.get("barns", [])
                ],
                "escorts": [
                    {
                        "templateId": parse_int(c.get("template")),
                        "name": c.get("name") or ("Bò Sữa" if escort_mid == 20 else "Xe Mỏ"),
                        "camp": parse_int(c.get("camp")),
                        "barnCamp": parse_int(c.get("barn_camp")),
                        "x": parse_int(c["position"][0]),
                        "y": parse_int(c["position"][1]),
                        "route": simplify_route(c.get("route", [])),
                    }
                    for c in de.get("cows", [])
                ],
            }

    if 21 in sqlite_maps:
        d21 = sqlite_maps[21]
        map_hazards["21"] = {
            "mapId": 21,
            "type": "lightning",
            "name": "Sấm Vang Dội",
            "energyPillarReach": 60,
            "energyPillars": [
                {
                    "templateId": parse_int(et.get("template")),
                    "camp": parse_int(et.get("camp")),
                    "x": parse_int(et["position"][0]),
                    "y": parse_int(et["position"][1]),
                    "reach": 60,
                    "buffRadius": 300,
                    "cooldownMs": 30000,
                    "allyBuffIds": [10001321, 10001322],
                    "selfBuffId": 10001323,
                    "skillId": 1000132,
                }
                for et in d21.get("energy_towers", [])
            ],
            "electricTowers": [
                {
                    "templateId": parse_int(el.get("template")),
                    "camp": parse_int(el.get("camp")),
                    "x": parse_int(el["position"][0]),
                    "y": parse_int(el["position"][1]),
                    "range": 450,
                    "chainRadius": 360,
                    "maxTargets": 5,
                    "cooldownMs": 5000,
                    "markBuffId": 10001141,
                    "damage": 150,
                    "delayMs": 1000,
                    "skillId": 1000114,
                    "chainSkillId": 1001114,
                }
                for el in d21.get("electric_towers", [])
            ],
        }

    if 35 in sqlite_maps:
        d35 = sqlite_maps[35]
        map_hazards["35"] = {
            "mapId": 35,
            "type": "portals",
            "name": "Pháo Đài Star",
            "oneWay": True,
            "portals": [
                {
                    "index": parse_int(p.get("index")),
                    "x": parse_int(p["position"][0]),
                    "y": parse_int(p["position"][1]),
                    "templateId": parse_int(p.get("template"), 3),
                    "initialState": parse_int(p.get("state")),
                    "cooldownMs": parse_int(p.get("cooldown_ms"), 5000),
                    "radius": parse_int(p.get("radius"), 72),
                    "destinations": [parse_int(x) for x in (p.get("destinations") or [])],
                }
                for p in d35.get("portals", [])
            ],
            "robos": [
                {
                    "templateId": parse_int(rb.get("template")),
                    "camp": parse_int(rb.get("camp")),
                    "x": parse_int(rb["position"][0]),
                    "y": parse_int(rb["position"][1]),
                }
                for rb in d35.get("robos", [])
            ],
        }

    if 40 in sqlite_maps:
        d40 = sqlite_maps[40]
        map_hazards["40"] = {
            "mapId": 40,
            "type": "death_city",
            "name": "Thành Tận Thế",
            "oneWay": False,
            "portals": [
                {
                    "index": parse_int(p.get("index")),
                    "x": parse_int(p["position"][0]),
                    "y": parse_int(p["position"][1]),
                    "templateId": parse_int(p.get("template"), 3),
                    "initialState": parse_int(p.get("state"), 1),
                    "cooldownMs": parse_int(p.get("cooldown_ms"), 1000),
                    "radius": parse_int(p.get("radius"), 72),
                    "destinations": [parse_int(x) for x in (p.get("destinations") or [])],
                }
                for p in d40.get("portals", [])
            ],
            "baseBuffs": [108001, 108002, 108003],
            "vents": {
                "firstDueMs": 30000,
                "intervalMs": 20000,
                "warnMs": 2000,
                "durationMs": 5000,
                "radius": 120,
                "burstDamage": 50,
                "tickDamage": 25,
                "tickMs": 500,
                "warnTemplate": 10301001,
                "activeTemplate": 10301002,
                "stunBuffId": 10301004,
                "areaBuffs": [10301006, 10301007],
            },
            "radiation": {
                "safeCenter": [parse_int(d40.get("width"), 2184) // 2, parse_int(d40.get("height"), 1680) // 2],
                "safeRadius": 300,
                "warnBeforeMs": 5000,
                "minPctPerSec": 5,
                "maxPctPerSec": 10,
                "safeBuffs": [10301021, 10301023],
                "unsafeBuffId": 10301022,
            },
        }

    if 170 in sqlite_maps:
        d170 = sqlite_maps[170]
        mj170 = read_json(MAPS_DIR / "170" / "map.json", {})
        qs_zones = []
        for ch in mj170.get("chunks", []):
            if ch.get("tag") == 8:
                for z in ch.get("data", {}).get("zones", []):
                    bx, by = parse_int(z.get("beginX")), parse_int(z.get("beginY"))
                    zw, zh = parse_int(z.get("width")), parse_int(z.get("height"))
                    qs_zones.append({"x1": bx, "y1": by, "x2": bx + zw, "y2": by + zh, "slowRatio": 0.30})
        if not qs_zones:
            qs_zones = [
                {"x1": 960, "y1": 576, "x2": 2088, "y2": 1392, "slowRatio": 0.30},
            ]
        map_hazards["170"] = {
            "mapId": 170,
            "type": "quicksand",
            "name": "Bão Cát",
            "tornadoTemplateId": 3260216,
            "tornadoSpeed": 100,
            "tornadoReach": 120,
            "tornadoClientReach": 132,
            "liftBuffId": 10400191,
            "selfBuffId": 10400192,
            "slowBuffId": 10400193,
            "guardBuffId": 10400196,
            "bonusBuffs": [10400231, 10400232, 10400233],
            "quicksandSlowZones": qs_zones,
            "tornadoes": [
                {
                    "templateId": parse_int(td.get("template"), 3260216),
                    "point": parse_int(td.get("point")),
                    "x": parse_int(td["position"][0]),
                    "y": parse_int(td["position"][1]),
                    "spawnMs": parse_int(td.get("spawn_ms")),
                    "route": simplify_route(td.get("route", [])),
                }
                for td in d170.get("tornadoes", [])
            ],
        }

    return {
        "sceneItems": scene_items,
        "airdropPickups": airdrop_pickups,
        "portals": portals,
        "soloPve": solo_pve,
        "cities": cities,
        "mapDrops": map_drops,
        "mapOutputItems": map_output_items,
        "cosmicMaps": cosmic_maps,
        "pveScripts": pve_scripts,
        "pveHardToNormal": {str(k): v for k, v in PVE_HARD_TO_NORMAL.items()},
        "mapHazards": map_hazards,
        "secondDrops": second_drops,
        "pveBalance": pve_balance,
        "worldBossMap": world_boss_map,
    }


def extract_systems(
    cat: dict[str, Any],
    tanks_data: dict[str, Any],
    items_data: dict[str, Any],
) -> dict[str, Any]:
    # 1. ItemConvertTemplate
    ic_rows = parse_xml_table("ItemConvertTemplate_table.xml")
    item_converts: list[dict[str, Any]] = []
    for r in ic_rows:
        cid = parse_int(r.get("nId"))
        if cid <= 0:
            continue
        mats = []
        for idx in range(1, 6):
            mid = parse_int(r.get(f"nItemId{idx}"))
            cnt = parse_int(r.get(f"iCount{idx}"))
            if mid > 0 and cnt > 0:
                mats.append({"itemId": mid, "count": cnt})
        item_converts.append({
            "id": cid,
            "type": parse_int(r.get("nType")),
            "materials": mats,
            "coinType": parse_int(r.get("nCoinType")),
            "price": parse_int(r.get("iPrice")),
            "newItemId": parse_int(r.get("nNewItemId")),
            "newItemCount": max(1, parse_int(r.get("nNewItemCount"), 1)),
            "tankId": parse_int(r.get("nTankId")),
            "heft": parse_int(r.get("nHeft")),
            "convertMax": parse_int(r.get("nConvertMax")),
            "actType": parse_int(r.get("nActType")),
            "dropId": parse_int(r.get("nDropId")),
        })

    # Phase 12: Canonical ĐỔI Tab 0 (type=4 Vật phẩm) exchange recipes:
    # 910001..910012 (Vàng 8000005 / Ấn ký vinh quang 8000008 -> items) + 9903161..9903164 (Huy chương may mắn 2003161)
    existing_convert_ids = {c["id"] for c in item_converts}
    phase12_type4_converts = [
        {"id": 910001, "type": 4, "materials": [{"itemId": 8000005, "count": 10}], "coinType": 2, "price": 2000, "newItemId": 8000009, "newItemCount": 1, "tankId": 0, "heft": 1200, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910002, "type": 4, "materials": [{"itemId": 8000005, "count": 5}], "coinType": 2, "price": 1000, "newItemId": 2600004, "newItemCount": 2, "tankId": 0, "heft": 1190, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910003, "type": 4, "materials": [{"itemId": 8000005, "count": 10}], "coinType": 2, "price": 2000, "newItemId": 3000148, "newItemCount": 10, "tankId": 0, "heft": 1180, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910004, "type": 4, "materials": [{"itemId": 8000005, "count": 10}], "coinType": 2, "price": 2000, "newItemId": 3000147, "newItemCount": 10, "tankId": 0, "heft": 1170, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910005, "type": 4, "materials": [{"itemId": 8000005, "count": 15}], "coinType": 2, "price": 3000, "newItemId": 3000151, "newItemCount": 20, "tankId": 0, "heft": 1160, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910006, "type": 4, "materials": [{"itemId": 8000005, "count": 12}], "coinType": 2, "price": 2000, "newItemId": 3700005, "newItemCount": 3, "tankId": 0, "heft": 1150, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910007, "type": 4, "materials": [{"itemId": 8000005, "count": 12}], "coinType": 2, "price": 2000, "newItemId": 3800005, "newItemCount": 3, "tankId": 0, "heft": 1140, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910008, "type": 4, "materials": [{"itemId": 8000005, "count": 15}], "coinType": 2, "price": 3000, "newItemId": 4400005, "newItemCount": 2, "tankId": 0, "heft": 1130, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910009, "type": 4, "materials": [{"itemId": 8000005, "count": 10}], "coinType": 2, "price": 2000, "newItemId": 8000024, "newItemCount": 50, "tankId": 0, "heft": 1120, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910010, "type": 4, "materials": [{"itemId": 8000008, "count": 20}], "coinType": 2, "price": 5000, "newItemId": 3000006, "newItemCount": 20, "tankId": 0, "heft": 1110, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910011, "type": 4, "materials": [{"itemId": 8000008, "count": 20}], "coinType": 2, "price": 5000, "newItemId": 3000055, "newItemCount": 20, "tankId": 0, "heft": 1100, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 910012, "type": 4, "materials": [{"itemId": 8000008, "count": 50}], "coinType": 2, "price": 20000, "newItemId": 2003104, "newItemCount": 1, "tankId": 0, "heft": 1090, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 9903161, "type": 4, "materials": [{"itemId": 2003161, "count": 2}], "coinType": 0, "price": 0, "newItemId": 2600004, "newItemCount": 5, "tankId": 0, "heft": 1500, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 9903162, "type": 4, "materials": [{"itemId": 2003161, "count": 5}], "coinType": 0, "price": 0, "newItemId": 3000148, "newItemCount": 20, "tankId": 0, "heft": 1490, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 9903163, "type": 4, "materials": [{"itemId": 2003161, "count": 5}], "coinType": 0, "price": 0, "newItemId": 3000151, "newItemCount": 25, "tankId": 0, "heft": 1480, "convertMax": 0, "actType": 0, "dropId": 0},
        {"id": 9903164, "type": 4, "materials": [{"itemId": 2003161, "count": 10}], "coinType": 2, "price": 10000, "newItemId": 2003163, "newItemCount": 1, "tankId": 0, "heft": 1470, "convertMax": 0, "actType": 0, "dropId": 0},
    ]
    for rec in phase12_type4_converts:
        if rec["id"] not in existing_convert_ids:
            item_converts.append(rec)

    # 2. TankSkinChipTemplate
    sc_rows = parse_xml_table("TankSkinChipTemplate_table.xml")
    skin_chips: dict[str, dict[str, int]] = {}
    for r in sc_rows:
        iid = parse_int(r.get("nID"))
        if iid <= 0:
            continue
        skin_chips[str(iid)] = {
            "itemId": iid,
            "schedule": parse_int(r.get("nSchedule"), 150),
            "cashCost": parse_int(r.get("nCashCost"), 99),
            "tokenCost": parse_int(r.get("nTokenCost"), 1),
            "batchCashCost": parse_int(r.get("nBatchCashCost"), 980),
            "batchTokenCost": parse_int(r.get("nBatchTokenCost"), 10),
            "skinRate2": parse_int(r.get("nSkinRate2")),
            "skinRate3": parse_int(r.get("nSkinRate3")),
            "skinRate4": parse_int(r.get("nSkinRate4")),
        }

    # 3. MysticalShopTemplate (Phase 10: enrich ALL 26 rows with verified skin3SId/skin3SExt, skin2SId/skin2SExt, cardId & giftId)
    ms_rows = parse_xml_table("MysticalShopTemplate_table.xml")
    gar_faces = cat["garage"].get("faces", {})
    gar_skin_items = cat["garage"].get("skin_items", {})
    asset_exts = cat["asset_index"].get("externals", {})
    all_items_map = items_data.get("items", {})
    all_tanks_map = tanks_data.get("tanks", {})

    def _skin_valid_render(iid_i: int, ext_i: int) -> bool:
        if iid_i <= 0 or ext_i <= 0 or str(iid_i) not in all_items_map:
            return False
        if str(ext_i) not in asset_exts:
            return False
        face = gar_faces.get(str(ext_i), "")
        return bool(face and (ASSET_DIR / "l" / "t" / f"{face}.webp").exists())

    def _pick_tank_skins(tid_i: int) -> tuple[tuple[int, int, str], tuple[int, int, str]]:
        """Pick best renderable (skin3SId, ext, name) [q>=4] and (skin2SId, ext, name) [q in 2..3]."""
        s3_cands: list[tuple[int, int, int, int, str]] = []
        s2_cands: list[tuple[int, int, int, int, str]] = []
        for iid_s, it in all_items_map.items():
            if parse_int(it.get("type")) != 29:
                continue
            if parse_int(it.get("reuseA")) != tid_i:
                continue
            ext_i = parse_int(it.get("reuseB"))
            iid_i = parse_int(iid_s)
            if not _skin_valid_render(iid_i, ext_i):
                continue
            q = parse_int(it.get("quality"), 3)
            in_gar = 1 if iid_s in gar_skin_items else 0
            nm = str(it.get("name") or f"Skin {iid_i}")
            if q >= 4:
                s3_cands.append((in_gar, q, iid_i, ext_i, nm))
            elif q in (2, 3):
                s2_cands.append((in_gar, q, iid_i, ext_i, nm))
        s3_cands.sort(key=lambda x: (-x[0], -x[1], -x[2]))
        s2_cands.sort(key=lambda x: (-x[0], -x[1], -x[2]))
        best3 = (s3_cands[0][2], s3_cands[0][3], s3_cands[0][4]) if s3_cands else (0, 0, "")
        best2 = (s2_cands[0][2], s2_cands[0][3], s2_cands[0][4]) if s2_cands else (0, 0, "")
        return best3, best2

    MS_GIFT_FALLBACK: dict[int, int] = {
        10000001: 2003104,
        10000003: 2003102,
        10000032: 2003102,
    }
    MS_CARD_FALLBACK: dict[int, int] = {
        10000003: 2001635,
    }

    mystical_shop: list[dict[str, Any]] = []
    for r in ms_rows:
        tid = parse_int(r.get("nTankId"))
        if tid <= 0 or str(tid) not in all_tanks_map:
            continue
        gift_id = parse_int(r.get("nGiftId")) or MS_GIFT_FALLBACK.get(tid, 0)
        card_id = parse_int(r.get("nTankCardId")) or MS_CARD_FALLBACK.get(tid, 0)
        raw_s3 = parse_int(r.get("nSkin3SId"))
        raw_s2 = parse_int(r.get("nSkin2SId"))

        best3, best2 = _pick_tank_skins(tid)

        # Keep valid raw_s3 if renderable, else use best3
        s3_id, s3_ext, s3_name = 0, 0, ""
        if raw_s3 > 0 and str(raw_s3) in all_items_map:
            rext = parse_int(all_items_map[str(raw_s3)].get("reuseB"))
            if _skin_valid_render(raw_s3, rext):
                s3_id, s3_ext, s3_name = raw_s3, rext, str(all_items_map[str(raw_s3)].get("name") or "")
        if s3_id == 0:
            s3_id, s3_ext, s3_name = best3

        # Keep valid raw_s2 if renderable, else use best2
        s2_id, s2_ext, s2_name = 0, 0, ""
        if raw_s2 > 0 and str(raw_s2) in all_items_map:
            rext2 = parse_int(all_items_map[str(raw_s2)].get("reuseB"))
            if _skin_valid_render(raw_s2, rext2):
                s2_id, s2_ext, s2_name = raw_s2, rext2, str(all_items_map[str(raw_s2)].get("name") or "")
        if s2_id == 0:
            s2_id, s2_ext, s2_name = best2

        card_name = str((all_items_map.get(str(card_id)) or {}).get("name") or all_tanks_map[str(tid)].get("name") or "")
        gift_items = [x for x in (card_id, s3_id) if x > 0]

        mystical_shop.append({
            "tankId": tid,
            "giftId": gift_id,
            "giftOrigPrice": parse_int(r.get("nGiftOrginalPrice"), 18000) or 18000,
            "giftDiscPrice": parse_int(r.get("nGiftDiscountPrice"), 10000) or 10000,
            "giftItems": gift_items,
            "giftTankId": tid,
            "giftSkinExt": s3_ext,
            "tankCardId": card_id,
            "cardName": card_name,
            "tankOrigPrice": parse_int(r.get("nTankOrginalPrice"), 15000) or 15000,
            "tankDiscPrice": parse_int(r.get("nTankDiscountPrice"), 10000) or 10000,
            "skin3SId": s3_id,
            "skin3SExt": s3_ext,
            "skin3SName": s3_name,
            "skin3SOrigPrice": parse_int(r.get("nSkin3SOrginalPrice"), 14400) or 14400,
            "skin3SDiscPrice": parse_int(r.get("nSkin3SDiscountPrice"), 8000) or 8000,
            "skin2SId": s2_id,
            "skin2SExt": s2_ext,
            "skin2SName": s2_name,
            "skin2SOrigPrice": parse_int(r.get("nSkin2SOrginalPrice"), 3000) or 3000,
            "skin2SDiscPrice": parse_int(r.get("nSkin2SDiscountPrice"), 2000) or 2000,
        })

    # 4. Tank Rent List (from http_bootstrap cTankRentList.php + l/garagex.json rent)
    # Includes exact snake_case keys required by client_godot/ui/tank_rent.gd (msg 1157) + camelCase aliases
    rent_by_tank: dict[int, dict[str, Any]] = {}
    for entry in cat["garagex"].get("rent", []):
        tid = parse_int(entry.get("tank_id"))
        if tid > 0:
            tlv = parse_int(entry.get("tank_lv"), 4)
            ht = parse_int(entry.get("hire_time"), 24)
            ct = parse_int(entry.get("coin_type"), 2)
            pr = parse_int(entry.get("price"), 1000)
            agio = parse_int(entry.get("agio_price"), 0)
            bc = parse_int(entry.get("back_chip"), 0)
            vfl = parse_int(entry.get("vip_freelv"), 0)
            rent_by_tank[tid] = {
                "tank_id": tid,
                "tank_lv": tlv,
                "hire_time": ht,
                "coin_type": ct,
                "price": pr,
                "agio_price": agio,
                "back_chip": bc,
                "vip_freelv": vfl,
                "tankId": tid,
                "tankLv": tlv,
                "hireTime": ht,
                "coinType": ct,
                "vipFreeLv": vfl,
            }
    if SQLITE_PATH.exists():
        conn = sqlite3.connect(str(SQLITE_PATH))
        row = conn.execute(
            "SELECT payload FROM http_bootstrap WHERE name='live_netzone.id.vn_capi_cTankRentList.php_noCache=1'"
        ).fetchone()
        conn.close()
        if row and row[0]:
            try:
                parsed = json.loads(row[0].decode("utf-8", errors="replace"))
                for item in parsed:
                    tid = parse_int(item.get("tank_id"))
                    if tid > 0 and tid not in rent_by_tank:
                        rent_by_tank[tid] = {
                            "tank_id": tid,
                            "tank_lv": 4,
                            "hire_time": 24,
                            "coin_type": 2,
                            "price": 1000,
                            "agio_price": 0,
                            "back_chip": 0,
                            "vip_freelv": 0,
                            "tankId": tid,
                            "tankLv": 4,
                            "hireTime": 24,
                            "coinType": 2,
                            "vipFreeLv": 0,
                        }
            except Exception:
                pass
    tank_rent_list = [rent_by_tank[k] for k in sorted(rent_by_tank.keys())]

    # 5. SignInTemplate + NewSignInTemplate
    si_rows = parse_xml_table("SignInTemplate_table.xml")
    sign_in_by_month: dict[str, list[dict[str, int]]] = {}
    for r in si_rows:
        month = parse_int(r.get("nMonth"), 1)
        cond = parse_int(r.get("nCond"))
        iid = parse_int(r.get("nItemId1"))
        if iid <= 0:
            continue
        sign_in_by_month.setdefault(str(month), []).append({
            "month": month,
            "day": cond,
            "type": parse_int(r.get("nType")),
            "itemId": iid,
        })
    for m in sign_in_by_month:
        sign_in_by_month[m].sort(key=lambda x: (x["type"], x["day"]))

    nsi_rows = parse_xml_table("NewSignInTemplate_table.xml")
    new_sign_in = [
        {
            "day": parse_int(r.get("nCond")),
            "type": parse_int(r.get("nType")),
            "itemId": parse_int(r.get("nItemId1")),
        }
        for r in nsi_rows
        if parse_int(r.get("nItemId1")) > 0
    ]

    # 6. RouletteTemplate
    rl_rows = parse_xml_table("RouletteTemplate_table.xml")
    roulette = [
        {
            "id": parse_int(r.get("nID")),
            "type": parse_int(r.get("nType")),
            "needItemId": parse_int(r.get("nNeedItemId")),
            "itemId": parse_int(r.get("nItemID")),
            "count": max(1, parse_int(r.get("iCount"), 1)),
            "dropRate": parse_int(r.get("nDropRate"), 100),
            "dropLimitCount": parse_int(r.get("nDropLimitCount")),
            "specialType": parse_int(r.get("nSpecialType")),
            "buyItemId": parse_int(r.get("nBuyItemID")),
        }
        for r in rl_rows
        if parse_int(r.get("nID")) > 0
    ]

    # 7. StageTemplate
    st_rows = parse_xml_table("StageTemplate_table.xml")
    stages = [
        {
            "id": parse_int(r.get("nStage")),
            "type": parse_int(r.get("nType")),
            "request": parse_int(r.get("nRequest")),
            "charLv": parse_int(r.get("nCharLv")),
            "rewardItemId": parse_int(r.get("nReward")),
            "count": max(1, parse_int(r.get("nCount"), 1)),
            "param": parse_int(r.get("nParam")),
        }
        for r in st_rows
        if parse_int(r.get("nStage")) > 0
    ]

    # 8. DailyBattleSettleTemplate
    dbs_rows = parse_xml_table("DailyBattleSettleTemplate_table.xml")
    daily_battle_settle = []
    for r in dbs_rows:
        show_items = []
        for token in r.get("szShowItems", "").split(","):
            parts = token.strip().split("$")
            if len(parts) >= 2 and parse_int(parts[0]) > 0:
                show_items.append({"itemId": parse_int(parts[0]), "count": max(1, parse_int(parts[1], 1))})
        daily_battle_settle.append({
            "count": parse_int(r.get("nCount"), 1),
            "settleType": parse_int(r.get("nSettleType")),
            "exp": parse_int(r.get("nExp")),
            "golden": parse_int(r.get("nGolden")),
            "firstDropId": parse_int(r.get("nFirstDropId")),
            "showItems": show_items,
            "request": clean_bb_text(r.get("szRequest", "")),
            "content": clean_bb_text(r.get("szContent", "")),
        })

    # 9. VipTemplate (Phase 12: sync VIP11/VIP12 points to 200000/300000 matching events.json & persistence.js)
    vip_rows = parse_xml_table("VipTemplate_table.xml")
    vip_levels = []
    vip_point_overrides = {11: 200000, 12: 300000}
    for idx, r in enumerate(vip_rows):
        lv = parse_int(r.get("nId"), idx)
        pts = vip_point_overrides.get(lv, parse_int(r.get("nPoint")))
        vip_levels.append({
            "level": lv,
            "points": pts,
            "addExp": parse_int(r.get("nAddExp")),
            "addCoin": parse_int(r.get("nAddCoin")),
            "addToken": parse_int(r.get("nAddToken")),
            "addPveDrop": parse_int(r.get("nAddPveDrop")),
            "extraLife": parse_int(r.get("nExtraLife")),
            "vipGift": parse_int(r.get("nVipGift")),
            "extraThew": parse_int(r.get("nExtraThew")),
            "tenSweep": parse_int(r.get("nTenSweep")),
            "extraLottery": parse_int(r.get("nExtraLottery")),
            "rdReliveTime": parse_int(r.get("nRdReliveTime")),
        })

    # 10. BoosterTemplate + BoosterLevelTemplate + l/helper.json
    bt_rows = parse_xml_table("BoosterTemplate_table.xml")
    bl_rows = parse_xml_table("BoosterLevelTemplate_table.xml")
    helper_json = cat["helper"]
    items_map = items_data.get("items", {})

    boosters: dict[str, dict[str, Any]] = {}
    for r in bt_rows:
        bid = parse_int(r.get("nId"))
        if bid <= 0:
            continue
        boosters[str(bid)] = {
            "id": bid,
            "name": items_map.get(str(bid), {}).get("name", f"Helper {bid}"),
            "type": parse_int(r.get("nType"), 1),
            "aptitude": parse_int(r.get("nAptitude"), 1),
            "levelLimit": parse_int(r.get("iLevelLimit"), 20),
            "rankLimit": parse_int(r.get("iRankLimit"), 4),
            "upLevelLimit": parse_int(r.get("iUpLevelLimit"), 20),
            "hp": parse_int(r.get("iHp")),
            "attack": parse_int(r.get("iAttack")),
            "armor": parse_int(r.get("iArmor")),
            "centesis": parse_int(r.get("iCtsis")),
            "move": parse_int(r.get("iMove")),
            "fireRate": parse_int(r.get("iFireRate")),
            "hpCoef": parse_int(r.get("iHpCoef"), 100),
            "attackCoef": parse_int(r.get("iAttackCoef"), 50),
            "armorCoef": parse_int(r.get("iArmorCoef"), 50),
            "centesisCoef": parse_int(r.get("iCtsCoef"), 50),
            "typeA": parse_int(r.get("nTypeA")),
            "valueA": parse_int(r.get("iValueA")),
            "addA": parse_int(r.get("iAddA")),
            "typeB": parse_int(r.get("nTypeB")),
            "valueB": parse_int(r.get("iValueB")),
            "addB": parse_int(r.get("iAddB")),
        }
    # Merge any extra helpers present in l/helper.json tpl (e.g. 4100000+ item IDs!)
    for bid_s, arr in helper_json.get("tpl", {}).items():
        if bid_s in boosters or not isinstance(arr, list) or len(arr) < 17:
            continue
        bid = parse_int(bid_s)
        if bid <= 0:
            continue
        boosters[bid_s] = {
            "id": bid,
            "name": items_map.get(bid_s, {}).get("name", f"Helper {bid}"),
            "type": int(arr[0]),
            "aptitude": int(arr[1]),
            "levelLimit": int(arr[2]),
            "rankLimit": int(arr[3]),
            "upLevelLimit": int(arr[4]),
            "attack": int(arr[5]),
            "centesis": int(arr[6]),
            "armor": int(arr[7]),
            "hp": int(arr[8]),
            "typeA": int(arr[9]),
            "valueA": int(arr[10]),
            "addA": int(arr[11]),
            "typeB": int(arr[12]),
            "valueB": int(arr[13]),
            "addB": int(arr[14]),
            "move": int(arr[15]),
            "fireRate": int(arr[16]),
            "hpCoef": 100,
            "attackCoef": 50,
            "armorCoef": 50,
            "centesisCoef": 50,
        }

    booster_levels = [
        {
            "level": parse_int(r.get("nLevel"), idx),
            "exp": parse_int(r.get("iExp"), 100),
            "k": parse_int(r.get("iK"), 100),
        }
        for idx, r in enumerate(bl_rows)
    ]

    # 11. GuildTemplate + GuildSkillTemplate
    gt_rows = parse_xml_table("GuildTemplate_table.xml")
    gs_rows = parse_xml_table("GuildSkillTemplate_table.xml")
    guild_levels = [
        {
            "level": parse_int(r.get("nLevel"), 1),
            "teamCount": parse_int(r.get("nTeamCount"), 2),
            "nextCoin": parse_int(r.get("iNextCoin")),
            "giftId": parse_int(r.get("nGiftId")),
            "giftMerit": parse_int(r.get("iGiftMerit")),
        }
        for r in gt_rows
        if parse_int(r.get("nLevel")) > 0
    ]
    guild_levels.sort(key=lambda x: x["level"])

    guild_skills = [
        {
            "guildSkillId": parse_int(r.get("nGuildSkillId")),
            "pvpSkillId": parse_int(r.get("nSkillTpltPvpId")),
            "pveSkillId": parse_int(r.get("nSkillTpltPveId")),
            "level": parse_int(r.get("nLevel"), 1),
            "needGuildLevel": parse_int(r.get("nNeedGuildLevel"), 1),
            "needMerit": parse_int(r.get("nNeedMerit")),
            "levelMax": parse_int(r.get("nLevelMax"), 9),
            "charLevelMin": parse_int(r.get("nCharLevelMin"), 1),
            "weight": parse_int(r.get("nWeight")),
            "researchFee": parse_int(r.get("nResearchFee")),
        }
        for r in gs_rows
        if parse_int(r.get("nGuildSkillId")) > 0
    ]

    # 12. Phase 3 remaining official XML tables:
    # GuildBoss, TankSoul*, RareTank, Fund, YCard*, ChatFilter, SystemTip, Master-Apprentice (Condition+SocialAward), Activity
    gb_rows = parse_xml_table("GuildBossTemplate_table.xml")
    guild_boss = [
        {
            "bossId": parse_int(r.get("nBossId")),
            "mapId": parse_int(r.get("nMapId")),
            "needTank1Level": parse_int(r.get("nNeedTank1Level"), 1),
            "needTank1Cnt": parse_int(r.get("nNeedTank1Cnt"), 1),
            "needTank2Level": parse_int(r.get("nNeedTank2Level"), 1),
            "needTank2Cnt": parse_int(r.get("nNeedTank2Cnt"), 1),
            "awardBaseDmgRate": parse_float(r.get("fAwardBaseDmgRate"), 0.01),
            "awardBaseItem": parse_int(r.get("nAwardBaseItem")),
            "awardRandItem": parse_int(r.get("nAwardRandItem")),
            "bossAvatar": r.get("szBossAvatar", ""),
            "showId": parse_int(r.get("nShowId"), 1),
        }
        for r in gb_rows
        if parse_int(r.get("nBossId")) > 0
    ]

    tank_soul = {
        "templates": [
            {
                "id": parse_int(r.get("nTankSoulId")),
                "schedule": parse_int(r.get("nSchedule"), 150),
                "itemCost": parse_int(r.get("nItemCost"), 10),
                "batchItemCost": parse_int(r.get("nBatchItemCost"), 100),
            }
            for r in parse_xml_table("TankSoulTemplate_table.xml")
            if parse_int(r.get("nTankSoulId")) > 0
        ],
        "levels": [
            {
                "level": parse_int(r.get("nLevel"), 1),
                "nextExp": parse_int(r.get("nNextExp"), 50),
                "strength": parse_int(r.get("nStrength"), 200),
            }
            for r in parse_xml_table("TankSoulLevelTemplate_table.xml")
        ],
        "combines": [
            {
                "id": parse_int(r.get("nCombineId")),
                "desc": clean_bb_text(r.get("szDesc", "")),
                "tank1": parse_int(r.get("nTank1")),
                "tank2": parse_int(r.get("nTank2")),
                "skillId": parse_int(r.get("nSkillId")),
            }
            for r in parse_xml_table("TankSoulCombineTemplate_table.xml")
            if parse_int(r.get("nCombineId")) > 0
        ],
        "upgrades": [
            {
                "id": parse_int(r.get("nTankSoulId")),
                "level": parse_int(r.get("nLevel"), 1),
                "consumeItem1": parse_int(r.get("nConsumeItem1")),
                "consumeCount1": parse_int(r.get("nConsumeItemCount1")),
                "consumeItem2": parse_int(r.get("nConsumeItem2")),
                "consumeCount2": parse_int(r.get("nConsumeItemCount2")),
                "strength": parse_int(r.get("nStrength")),
                "agility": parse_int(r.get("nAgility")),
                "defence": parse_int(r.get("nDefence")),
                "activeSkill": parse_int(r.get("nActiveSkill")),
                "passiveSkill": parse_int(r.get("nPassiveSkill")),
            }
            for r in parse_xml_table("TankSoulUpgradeTemplate_table.xml")
        ],
        "skills": [
            {
                "id": parse_int(r.get("nSkillId")),
                "desc": clean_bb_text(r.get("szDesc", "")),
                "source": r.get("szSource", ""),
                "effectType1": parse_int(r.get("nEffectType1")),
                "effectVal1": parse_int(r.get("iEffectVal1")),
                "effectType2": parse_int(r.get("nEffectType2")),
                "effectVal2": parse_int(r.get("iEffectVal2")),
            }
            for r in parse_xml_table("TankSoulSkillTemplate_table.xml")
            if parse_int(r.get("nSkillId")) > 0
        ],
        "pve": [
            {
                "id": parse_int(r.get("nId")),
                "chapter": clean_bb_text(r.get("szChapter", "")),
                "mapName": clean_bb_text(r.get("szMapName", "")),
                "thew": parse_int(r.get("nThew"), 5),
                "rcmScore": parse_int(r.get("nRcmScore"), 1000),
                "dayLimit": parse_int(r.get("nDayLimit"), 3),
                "dropId": parse_int(r.get("nDropId")),
                "items": [parse_int(r.get(f"nItem{i}")) for i in range(1, 5) if parse_int(r.get(f"nItem{i}")) > 0],
            }
            for r in parse_xml_table("TankSoulPveTemplate_table.xml")
            if parse_int(r.get("nId")) > 0
        ],
    }

    rare_tanks = [
        {
            "id": parse_int(r.get("nRareId")),
            "type": parse_int(r.get("nType")),
            "param": parse_int(r.get("nParam")),
            "ad": r.get("szAd", ""),
            "condition": parse_int(r.get("nCondition")),
        }
        for r in parse_xml_table("RareTankTemplate_table.xml")
        if parse_int(r.get("nRareId")) > 0
    ]

    fund_rewards = [
        {
            "day": parse_int(r.get("nDay")),
            "money": parse_int(r.get("nMoney")),
            "type": parse_int(r.get("nType")),
            "desc": clean_bb_text(r.get("szDesc", "")),
        }
        for r in parse_xml_table("FundTemplate_table.xml")
    ]

    ycards = [
        {
            "id": parse_int(r.get("nId")),
            "name": clean_bb_text(r.get("szName", "")),
            "cardType": parse_int(r.get("nCardType"), 1),
            "effModel": parse_int(r.get("nEffModel"), 1),
            "sort": parse_int(r.get("nSort")),
            "icon": r.get("szIcon", ""),
            "buffs": [parse_int(x) for x in r.get("szBuffs", "").split(",") if parse_int(x) > 0],
            "cards": [parse_int(r.get(f"nCard{i}")) for i in (1, 2, 3) if parse_int(r.get(f"nCard{i}")) > 0],
        }
        for r in parse_xml_table("YCardTemplate_table.xml")
        if parse_int(r.get("nId")) > 0
    ]

    ycard_levels = [
        {
            "id": parse_int(r.get("nId")),
            "level": parse_int(r.get("nLv"), 1),
            "chipId": parse_int(r.get("nLvUpChipId")),
            "chipCount": parse_int(r.get("nChipCnt")),
            "itemId": parse_int(r.get("nLvUpItemId")),
            "itemCount": parse_int(r.get("nItemCnt")),
            "effType": parse_int(r.get("nEffType")),
            "attrType": parse_int(r.get("nAttrType")),
            "valType": parse_int(r.get("nValType")),
            "val": parse_float(r.get("fVal")),
            "desc": clean_bb_text(r.get("szDesc", "")),
            "battleDesc": clean_bb_text(r.get("szBattleDesc", "")),
        }
        for r in parse_xml_table("YCardLevelTemplate_table.xml")
        if parse_int(r.get("nId")) > 0
    ]

    chat_filters = [
        clean_bb_text(r.get("szWords", ""))
        for r in parse_xml_table("ChatFilter_table.xml")
        if clean_bb_text(r.get("szWords", ""))
    ]

    system_tips: dict[str, dict[str, Any]] = {}
    for idx, r in enumerate(parse_xml_table("SystemTip_table.xml")):
        tid = parse_int(r.get("iId"), idx)
        system_tips[str(tid)] = {
            "id": tid,
            "type": parse_int(r.get("iType"), 1),
            "content": clean_bb_text(r.get("szContent", "")),
        }

    master_conditions = [
        {
            "condId": parse_int(r.get("nCondId")),
            "condIndex": parse_int(r.get("nCondIndex")),
            "relType": parse_int(r.get("nRelType"), 1),
            "subject": parse_int(r.get("nCondSubject")),
            "condType": parse_int(r.get("nCondType")),
            "val1": parse_int(r.get("nCondValue1")),
            "val2": parse_int(r.get("nCondValue2")),
            "srcAward": parse_int(r.get("nSrcAward")),
            "tgtAward": parse_int(r.get("nTgtAward")),
            "amity": parse_int(r.get("nAmity")),
            "comment": clean_bb_text(r.get("szComment", "")),
        }
        for r in parse_xml_table("ConditionTemplate_table.xml")
        if parse_int(r.get("nCondId")) > 0
    ]

    social_awards = []
    for r in parse_xml_table("SocialAwardTemplate_table.xml"):
        aid = parse_int(r.get("nAwardId"))
        if aid <= 0:
            continue
        items = []
        for idx in (1, 2, 3):
            iid = parse_int(r.get(f"nItem{idx}"))
            cnt = parse_int(r.get(f"nItemCount{idx}"))
            if iid > 0 and cnt > 0:
                items.append({"itemId": iid, "count": cnt})
        social_awards.append({
            "awardId": aid,
            "exp": parse_int(r.get("nExp")),
            "gold": parse_int(r.get("nGold")),
            "thew": parse_int(r.get("nThew")),
            "items": items,
        })

    act_rows = apply_world_boss_changes(
        "client_ActivityTemplate_table", parse_xml_table("ActivityTemplate_table.xml")
    )
    activities = [
        {
            "id": parse_int(r.get("nId")),
            "name": clean_bb_text(r.get("szName", "")),
            "desc": clean_bb_text(r.get("szDesc", "")),
            "type": parse_int(r.get("nType")),
            "level": parse_int(r.get("nLevel"), 1),
            "duration": parse_int(r.get("nDuration"), 60),
            "startTime": r.get("szStartTime", ""),
            "timeDesc": clean_bb_text(r.get("szTimeDesc", "")),
            "dropItems": [parse_int(x) for x in r.get("szDropItems", "").split("$") if parse_int(x) > 0],
            "isHide": parse_int(r.get("isHide")),
        }
        for r in act_rows
        if parse_int(r.get("nId")) > 0
    ]

    limit_awards = [
        {
            "awardId": parse_int(r.get("nAwardId")),
            "propId": parse_int(r.get("nPropId")),
            "itemId": parse_int(r.get("nItemId")),
            "count": max(1, parse_int(r.get("iItemCount"), 1)),
            "rate": parse_int(r.get("nGetRate"), 100000),
        }
        for r in parse_xml_table("LimitAwardTemplate_table.xml")
        if parse_int(r.get("nAwardId")) > 0
    ]

    # Phase 6: Territory War 15-Castle Config (matches client_godot/ui/territory_map_atlas.gd & territory_map.gd)
    territory_levels = [0, 6, 5, 5, 4, 4, 4, 4, 3, 2, 2, 3, 3, 2, 2, 3]
    territory_pos_u = [0, 0.5, 0.365, 0.635, 0.264, 0.785, 0.215, 0.785, 0.104, 0.06, 0.06, 0.06, 0.94, 0.94, 0.94, 0.94]
    territory_pos_v = [0, 0.43, 0.464, 0.464, 0.152, 0.193, 0.736, 0.736, 0.026, 0.329, 0.6, 0.872, 0.057, 0.329, 0.6, 0.872]
    territory_up = [0, 0, 1, 1, 2, 3, 2, 3, 4, 4, 6, 6, 5, 5, 7, 7]
    territory_level_names = {
        "1": "Cứ Điểm Tiếp Viện",
        "2": "Thánh Sơn",
        "3": "Thánh Địa",
        "4": "Thánh Cảnh",
        "5": "Thánh Vực",
        "6": "Vĩnh Hằng",
    }
    territory_names = {
        1: "Thành Vĩnh Hằng",
        2: "Bạch Hổ Thánh Vực",
        3: "Thanh Long Thánh Vực",
        4: "Băng Tuyết Thánh Cảnh",
        5: "Liệt Diễm Thánh Cảnh",
        6: "Phong Lôi Thánh Cảnh",
        7: "Huyền Vũ Thánh Cảnh",
        8: "Bắc Phong Thánh Địa",
        9: "Tây Sơn Thánh Sơn",
        10: "Hắc Ám Thánh Sơn",
        11: "Nam Hải Thánh Địa",
        12: "Đông Cực Thánh Địa",
        13: "Thái Dương Thánh Sơn",
        14: "Tinh Vân Thánh Sơn",
        15: "Thiên Không Thánh Địa",
    }
    territory_battle_map_by_lv = {6: 1202, 5: 1202, 4: 12, 3: 14, 2: 10, 1: 1}
    territory_children: dict[int, list[int]] = {s: [] for s in range(1, 16)}
    for s in range(1, 16):
        p = territory_up[s]
        if 1 <= p <= 15:
            territory_children[p].append(s)
    territory_castles = []
    for slot in range(1, 16):
        lv = territory_levels[slot]
        territory_castles.append({
            "slot": slot,
            "name": territory_names[slot],
            "level": lv,
            "levelName": territory_level_names[str(lv)],
            "up": territory_up[slot],
            "children": territory_children[slot],
            "posU": territory_pos_u[slot],
            "posV": territory_pos_v[slot],
            "requestMapId": 1201000 + slot,
            "battleMapId": territory_battle_map_by_lv.get(lv, 12),
            "rewardScore": lv * 50,
            "dailyTaxGolden": lv * 5000,
        })
    territory_config = {
        "roomType": 12,
        "warQuestId": 1200,
        "corpsActType": 30,
        "corpsActIds": [3001, 3002],
        "ruleTipId": 165,
        "levelNames": territory_level_names,
        "castles": territory_castles,
    }

    return {
        "itemConverts": item_converts,
        "skinChips": skin_chips,
        "mysticalShop": mystical_shop,
        "tankRentList": tank_rent_list,
        "signIn": sign_in_by_month,
        "newSignIn": new_sign_in,
        "eventsConfig": {
            "week": cat["events"].get("week", []),
            "marks": cat["events"].get("marks", []),
            "vip": cat["events"].get("vip", []),
            "vipGift": cat["events"].get("vip_gift", []),
            "vipLevel": cat["eventsx"].get("vip_level", []),
            "vipMore": cat["eventsx"].get("vip_more", []),
            "vipCards": cat["events"].get("vip_cards", []),
            "accum": cat["events"].get("accum", []),
            "first": cat["events"].get("first", []),
            "card": cat["events"].get("card", {}),
            "growth": cat["events"].get("growth", {}),
            "growthBack": cat["eventsx"].get("growth_back", []),
            "sign": cat["events"].get("sign", []),
        },
        "limitAwards": limit_awards,
        "territory": territory_config,
        "roulette": roulette,
        "fairConfig": cat["fair"],
        "stages": stages,
        "dailyBattleSettle": daily_battle_settle,
        "vip": vip_levels,
        "boosters": boosters,
        "boosterLevels": booster_levels,
        "helperConfig": {
            "exp": helper_json.get("exp", []),
            "cost": helper_json.get("cost", {}),
            "mats": helper_json.get("mats", {}),
        },
        "guildLevels": guild_levels,
        "guildSkills": guild_skills,
        "guildBoss": guild_boss,
        "tankSoul": tank_soul,
        "rareTanks": rare_tanks,
        "fund": fund_rewards,
        "yCards": ycards,
        "yCardLevels": ycard_levels,
        "chatFilters": chat_filters,
        "systemTips": system_tips,
        "masterConditions": master_conditions,
        "socialAwards": social_awards,
        "activities": activities,
    }


def extract_tank_kits(
    tanks_data: dict[str, Any],
    skills_data: dict[str, Any],
    buffs_data: dict[str, Any],
    npcs_data: dict[str, Any],
) -> dict[str, Any]:
    """Build structured per-tank authentic kit profiles for ALL 96 tanks by analyzing
    all 91 D:\\Github\\BangBang_Offline-main\\server\\*_actions.py modules + skills.json + buffs.json.
    """
    tanks = tanks_data["tanks"]
    skills = skills_data["skills"]
    buffs = buffs_data["buffs"]
    ai_npcs = npcs_data["aiNpcs"]

    # Map skill IDs & 3-digit prefixes -> tankId
    skill_to_tank: dict[int, int] = {}
    prefix_to_tank: dict[int, int] = {}
    for tid_s, t in tanks.items():
        tid = int(tid_s)
        for sid in [t["bulletSkillId"]] + t["skills"]:
            if sid > 1000:
                skill_to_tank[sid] = tid
                prefix_to_tank[sid // 1000] = tid

    # Parse all *_actions.py modules
    action_by_tank: dict[int, dict[str, Any]] = {}
    srv_dir = OFFLINE_DIR / "server"
    if srv_dir.exists():
        for p in sorted(srv_dir.glob("*_actions.py")):
            if p.name in ("economy_actions.py", "robo_actions.py"):
                continue
            txt = p.read_text(encoding="utf-8", errors="ignore")
            votes: dict[int, int] = {}
            for num_s in re.findall(r"\b(\d{6})\b", txt):
                num = int(num_s)
                if num in skill_to_tank:
                    tid = skill_to_tank[num]
                    votes[tid] = votes.get(tid, 0) + 1
            if not votes:
                continue
            tid = max(votes.items(), key=lambda kv: kv[1])[0]
            first_line = txt.splitlines()[0].strip('"\' ') if txt else ""
            low = txt.lower()
            m_slots = re.search(r"SLOTS\s*=\s*\{([^}]+)\}", txt)
            base_sids = {int(x) for x in re.findall(r"\d{5,7}", m_slots.group(1))} if m_slots else set()
            base_prefixes = {b // 1000 for b in base_sids if b > 1000}
            all_nums = {int(x) for x in re.findall(r"\b(\d{5,7})\b", txt)}
            extra_skills = sorted(
                n for n in all_nums
                if str(n) in skills and n not in base_sids and (n // 1000) in base_prefixes
            )
            summon_npcs = sorted(
                n for n in all_nums
                if str(n) in ai_npcs and (n >= 100000 or n in (20001, 20003, 20006, 20017))
            )
            stealth_buffs = sorted(n for n in all_nums if n in BUFF_STEALTH_IDS)
            link_bullets = sorted(n for n in all_nums if n in LINK_BULLET_IDS)

            action_by_tank[tid] = {
                "file": p.name,
                "doc": first_line,
                "hasSwap": ("1579" in txt or "swap_skill" in low or "recast" in first_line.lower()),
                "hasHook": ("50357" in txt or bool(link_bullets) or "hook" in first_line.lower() or "pull" in first_line.lower()),
                "hasStealth": (bool(stealth_buffs) or "stealth" in first_line.lower()),
                "hasSummon": (bool(summon_npcs) or any(w in first_line.lower() for w in ("clone", "turret", "summon", "minion", "pet"))),
                "hasTrap": any(w in first_line.lower() for w in ("trap", "mine", "bomb")),
                "hasBeam": any(w in first_line.lower() for w in ("beam", "laser", "channel")),
                "hasTransform": any(w in first_line.lower() for w in ("gatling", "transform", "mode", "rage", "form")),
                "hasShield": "shield" in first_line.lower() or "shield" in low,
                "hasHeal": "heal" in first_line.lower() or "lifesteal" in low,
                "hasBounce": "bounce" in first_line.lower() or "ricochet" in low,
                "hasPierce": "pierc" in first_line.lower(),
                "extraSkills": extra_skills,
                "summonNpcs": summon_npcs,
                "stealthBuffs": stealth_buffs,
                "linkBullets": link_bullets,
                "low": low,
            }

    # Explicit curated iconic overrides for flagship Bang Bang tanks (Phase 3 + Phase 5 deep 96-tank mechanics:
    # windwall, vortex, chainLightning, rewind, multiClone, execute + recast/hook/stealth/summon/beam/heal/transform!)
    ICONIC_OVERRIDES: dict[int, dict[str, Any]] = {
        10000001: {  # Iron Man
            "archetype": "artillery_beam",
            "slotOverrides": {
                "1": {"kind": "aoe_zone"},
                "2": {"kind": "beam", "beam": {"enabled": True, "durationMs": 2200, "tickMs": 300, "range": 620, "width": 84}},
                "10": {"kind": "volley", "volley": {"count": 1, "shots": 1, "intervalMs": 0, "spreadDeg": 0, "homing": False, "pierce": True, "bounce": False}},
            },
        },
        10000003: {  # Panda
            "archetype": "dash_fighter",
            "passive": {"lifestealRate": 0.12},
            "slotOverrides": {
                "1": {"kind": "buff"},
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 960, "wallCross": True, "knockback": True}},
                "10": {
                    "kind": "dash",
                    "dash": {"enabled": True, "isBlink": False, "distance": 420, "speed": 920, "wallCross": False, "knockback": True},
                    "vortex": {"enabled": True, "radius": 200, "durationMs": 2400, "tickMs": 400, "pullStrength": 70, "damageRatio": 0.34, "slowRatio": 0.25},
                },
            },
        },
        10000008: {  # Spider Man
            "archetype": "hook_bruiser",
            "slotOverrides": {
                "2": {"kind": "hook", "hook": {"enabled": True, "bulletId": 303301, "pullBuffId": 50357, "pullSpeed": 960}},
                "1": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.25, "durationMs": 3500, "teamAoe": False}},
                "10": {"kind": "vortex", "vortex": {"enabled": True, "radius": 220, "durationMs": 2800, "tickMs": 400, "pullStrength": 78, "damageRatio": 0.35, "slowRatio": 0.35}},
            },
        },
        10000029: {  # Chopper
            "archetype": "shield_support",
            "slotOverrides": {
                "1": {"kind": "heal", "heal": {"enabled": True, "hpRatio": 0.22, "flatHp": 200, "teamAoe": True, "radius": 280}},
                "2": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.30, "durationMs": 4000, "teamAoe": True}},
            },
        },
        10000030: {  # Dark Knight (Batman)
            "archetype": "assassin_stealth",
            "passive": {"stealthAmbushBonus": 0.35},
            "slotOverrides": {
                "1": {"kind": "stealth", "stealth": {"enabled": True, "buffId": 305202, "durationMs": 4000, "ambushBonus": 0.35, "breakOnAttack": True}},
                "2": {"kind": "volley", "volley": {"count": 1, "shots": 5, "intervalMs": 0, "spreadDeg": 36, "homing": False, "pierce": False, "bounce": False}},
                "10": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1150, "wallCross": True, "knockback": False}},
            },
        },
        10000031: {  # Captain America
            "archetype": "shield_support",
            "slotOverrides": {
                "1": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.85, "damageRatio": 0.95}},
                "2": {
                    "kind": "windwall",
                    "shield": {"enabled": True, "amountRatio": 0.22, "durationMs": 3500, "teamAoe": False},
                    "windwall": {"enabled": True, "width": 160, "durationMs": 3500, "distance": 95, "blockEnemyOnly": True},
                },
                "10": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.32, "durationMs": 4500, "teamAoe": True}},
            },
        },
        10000033: {  # Pea Shooter
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {
                    "kind": "trap",
                    "summon": {"enabled": True, "npcId": 0, "propId": 307201, "count": 2, "maxActive": 3, "durationMs": 15000, "role": "turret"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 14000, "npcId": 0, "damageRatio": 0.42, "role": "turret"},
                },
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 307301, "durationMs": 6000, "atkBonus": 0.35, "speedBonus": -0.2, "armorBonus": 0.25}},
            },
        },
        10000034: {  # Hulk
            "archetype": "transform_brawler",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 950, "wallCross": True, "knockback": True}},
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 308501, "durationMs": 8000, "atkBonus": 0.35, "speedBonus": 0.2, "armorBonus": 0.40}},
                "10": {"kind": "aoe_zone", "execute": {"enabled": True, "missingHpScale": 0.35, "thresholdRatio": 0.25, "bonusMult": 1.45}},
            },
        },
        10000036: {  # Ngo Khong (Wukong)
            "archetype": "assassin_stealth",
            "passive": {"stealthAmbushBonus": 0.30},
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1150, "wallCross": True, "knockback": False}},
                "2": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.25, "durationMs": 3500, "teamAoe": False}},
                "10": {"kind": "multi_clone", "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 8000, "npcId": 0, "damageRatio": 0.45, "role": "clone"}},
            },
        },
        10000037: {  # Ho Lo
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.26, "durationMs": 4000, "teamAoe": False}},
                "10": {
                    "kind": "multi_clone",
                    "summon": {"enabled": True, "npcId": 0, "propId": 311401, "count": 2, "maxActive": 3, "durationMs": 12000, "role": "turret"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 12000, "npcId": 0, "damageRatio": 0.42, "role": "turret"},
                },
            },
        },
        10000039: {  # Thor
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 4, "bounceRadius": 250, "decayRatio": 0.82, "damageRatio": 0.95}},
                "2": {"kind": "aoe_zone", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 220, "decayRatio": 0.80, "damageRatio": 0.85}},
                "10": {"kind": "aoe_zone", "execute": {"enabled": True, "missingHpScale": 0.40, "thresholdRatio": 0.30, "bonusMult": 1.50}},
            },
        },
        10000040: {  # Nguoi Soi (Wolf)
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 380, "speed": 1050, "wallCross": False, "knockback": False}},
                "2": {"kind": "windwall", "windwall": {"enabled": True, "width": 160, "durationMs": 3200, "distance": 95, "blockEnemyOnly": True}},
                "10": {"kind": "vortex", "vortex": {"enabled": True, "radius": 200, "durationMs": 2400, "tickMs": 400, "pullStrength": 70, "damageRatio": 0.35, "slowRatio": 0.30}},
            },
        },
        10000042: {  # Songoku
            "archetype": "transform_brawler",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 380, "speed": 1050, "wallCross": False, "knockback": True}},
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 316301, "durationMs": 8000, "atkBonus": 0.40, "speedBonus": 0.22, "armorBonus": 0.25}},
                "10": {
                    "kind": "dash",
                    "dash": {"enabled": True, "isBlink": True, "distance": 420, "speed": 1180, "wallCross": True, "knockback": True},
                    "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.65},
                },
            },
        },
        10000044: {  # Naruto
            "archetype": "dash_fighter",
            "passive": {"nthShot": 4},
            "slotOverrides": {
                "1": {
                    "kind": "multi_clone",
                    "volley": {"count": 1, "shots": 3, "intervalMs": 0, "spreadDeg": 24, "homing": False, "pierce": True, "bounce": False},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 8000, "npcId": 0, "damageRatio": 0.42, "role": "clone"},
                },
                "2": {
                    "kind": "vortex",
                    "dash": {"enabled": True, "isBlink": False, "distance": 400, "speed": 1000, "wallCross": False, "knockback": True},
                    "vortex": {"enabled": True, "radius": 220, "durationMs": 2600, "tickMs": 400, "pullStrength": 78, "damageRatio": 0.36, "slowRatio": 0.30},
                },
                "10": {"kind": "volley", "execute": {"enabled": True, "missingHpScale": 0.40, "thresholdRatio": 0.28, "bonusMult": 1.55}},
            },
        },
        10000046: {  # Luffy
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 980, "wallCross": False, "knockback": True},
                      "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.55}},
                "2": {"kind": "volley", "volley": {"count": 3, "shots": 1, "intervalMs": 120, "spreadDeg": 0, "homing": False, "pierce": True, "bounce": False}},
                "10": {"kind": "transform", "transform": {"enabled": True, "buffId": 320101, "durationMs": 7000, "atkBonus": 0.35, "speedBonus": 0.25, "armorBonus": 0.30}},
            },
        },
        10000047: {  # Pikachu
            "archetype": "assassin_stealth",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1200, "wallCross": True, "knockback": False}},
                "2": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.80, "damageRatio": 0.90}},
            },
        },
        10000048: {  # Assassin
            "archetype": "assassin_stealth",
            "passive": {"stealthAmbushBonus": 0.45},
            "slotOverrides": {
                "1": {"kind": "stealth", "stealth": {"enabled": True, "buffId": 322201, "durationMs": 4000, "ambushBonus": 0.45, "breakOnAttack": True}},
                "2": {
                    "kind": "dash",
                    "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 1050, "wallCross": True, "knockback": False},
                    "recastSwap": {"enabled": True, "swapSkillId": 322311, "windowMs": 4000, "style": "followup_dash"},
                    "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.65},
                },
            },
        },
        10000050: {  # Tho San Thoi Gian (Time Hunter)
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {
                    "kind": "rewind",
                    "rewind": {"enabled": True, "windowMs": 4500, "healLostHpRatio": 0.45, "swapSkillId": 325211},
                    "recastSwap": {"enabled": True, "swapSkillId": 325211, "windowMs": 4500, "style": "rewind"},
                },
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 230, "durationMs": 3000, "tickMs": 400, "pullStrength": 80, "damageRatio": 0.35, "slowRatio": 0.30}},
                "10": {"kind": "vortex", "vortex": {"enabled": True, "radius": 260, "durationMs": 3200, "tickMs": 400, "pullStrength": 90, "damageRatio": 0.42, "slowRatio": 0.35}},
            },
        },
        10000052: {  # Xe Bi Ngo (Pumpkin)
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {"kind": "aoe_zone"},
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 327301, "durationMs": 6000, "atkBonus": 0.30, "speedBonus": 0.20, "armorBonus": 0.25}},
                "10": {"kind": "multi_clone", "multiClone": {"enabled": True, "count": 3, "maxActive": 3, "durationMs": 9000, "npcId": 0, "damageRatio": 0.38, "role": "clone"}},
            },
        },
        10000055: {  # Kakashi
            "archetype": "assassin_stealth",
            "passive": {"stealthAmbushBonus": 0.30},
            "slotOverrides": {
                "1": {"kind": "stealth", "stealth": {"enabled": True, "buffId": 330131, "durationMs": 3500, "ambushBonus": 0.30, "breakOnAttack": True}},
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1200, "wallCross": True, "knockback": False}},
            },
        },
        10000056: {  # Quan Cong (Guan Yu)
            "archetype": "transform_brawler",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 380, "speed": 980, "wallCross": False, "knockback": True}},
                "2": {
                    "kind": "transform",
                    "transform": {"enabled": True, "buffId": 331301, "durationMs": 7000, "atkBonus": 0.30, "speedBonus": 0.25, "armorBonus": 0.25},
                    "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.75},
                },
            },
        },
        10000057: {  # Dracula
            "archetype": "hook_bruiser",
            "passive": {"lifestealRate": 0.22},
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 340, "speed": 1050, "wallCross": True, "knockback": False}},
                "2": {"kind": "hook", "hook": {"enabled": True, "bulletId": 332301, "pullBuffId": 50357, "pullSpeed": 900}},
                "10": {"kind": "aoe_zone", "execute": {"enabled": True, "missingHpScale": 0.35, "thresholdRatio": 0.25, "bonusMult": 1.45}},
            },
        },
        10000060: {  # Minion
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {
                    "kind": "multi_clone",
                    "summon": {"enabled": True, "npcId": 0, "propId": 335201, "count": 2, "maxActive": 3, "durationMs": 12000, "role": "turret"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 12000, "npcId": 0, "damageRatio": 0.42, "role": "turret"},
                },
            },
        },
        10000061: {  # Thien Than (Angel)
            "archetype": "shield_support",
            "slotOverrides": {
                "1": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.85, "damageRatio": 0.85}},
                "2": {"kind": "heal", "heal": {"enabled": True, "hpRatio": 0.22, "flatHp": 200, "teamAoe": True, "radius": 280}},
            },
        },
        10000064: {  # Than Chet (Ichigo)
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1200, "wallCross": True, "knockback": False}},
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 339301, "durationMs": 7000, "atkBonus": 0.38, "speedBonus": 0.25, "armorBonus": 0.20}},
                "10": {
                    "kind": "volley",
                    "volley": {"count": 1, "shots": 1, "intervalMs": 0, "spreadDeg": 0, "homing": False, "pierce": True, "bounce": False},
                    "execute": {"enabled": True, "missingHpScale": 0.55, "thresholdRatio": 0.32, "bonusMult": 1.70},
                },
            },
        },
        10000065: {  # Tien Ca (Mermaid)
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "vortex", "vortex": {"enabled": True, "radius": 210, "durationMs": 2800, "tickMs": 400, "pullStrength": 70, "damageRatio": 0.35, "slowRatio": 0.30}},
            },
        },
        10000066: {  # Edwina Knight (Saber)
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "windwall", "windwall": {"enabled": True, "width": 170, "durationMs": 3500, "distance": 110, "blockEnemyOnly": True}},
                "2": {"kind": "beam", "beam": {"enabled": True, "durationMs": 1800, "tickMs": 250, "range": 620, "width": 96},
                      "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}},
            },
        },
        10000068: {  # Razor
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "aoe_zone"},
                "2": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 4, "bounceRadius": 250, "decayRatio": 0.82, "damageRatio": 0.92}},
                "10": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 4, "bounceRadius": 260, "decayRatio": 0.85, "damageRatio": 1.05}},
            },
        },
        10000071: {  # Joker
            "archetype": "assassin_stealth",
            "slotOverrides": {
                "1": {"kind": "trap", "summon": {"enabled": True, "npcId": 0, "propId": 451201, "count": 1, "maxActive": 3, "durationMs": 15000, "role": "trap"}},
                "10": {"kind": "multi_clone", "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 9000, "npcId": 0, "damageRatio": 0.45, "role": "clone"}},
            },
        },
        10000073: {  # Baymax
            "archetype": "shield_support",
            "slotOverrides": {
                "1": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.32, "durationMs": 4500, "teamAoe": True}},
                "2": {"kind": "heal", "heal": {"enabled": True, "hpRatio": 0.25, "flatHp": 250, "teamAoe": True, "radius": 320}},
            },
        },
        10000075: {  # Lu Bo
            "archetype": "dash_fighter",
            "slotOverrides": {
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 420, "speed": 1020, "wallCross": True, "knockback": True}},
                "10": {"kind": "aoe_zone", "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.32, "bonusMult": 1.65}},
            },
        },
        10000077: {  # Zoro
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 380, "speed": 1100, "wallCross": True, "knockback": False}},
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 420, "speed": 1150, "wallCross": True, "knockback": False},
                      "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.65}},
                "10": {"kind": "windwall", "windwall": {"enabled": True, "width": 170, "durationMs": 3200, "distance": 100, "blockEnemyOnly": True}},
            },
        },
        10000078: {  # Mikasa
            "archetype": "hook_bruiser",
            "slotOverrides": {
                "1": {
                    "kind": "hook",
                    "hook": {"enabled": True, "bulletId": 352501, "pullBuffId": 50357, "pullSpeed": 1020},
                    "recastSwap": {"enabled": True, "swapSkillId": 352501, "windowMs": 3500, "style": "followup_dash"},
                },
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 1120, "wallCross": True, "knockback": False},
                      "execute": {"enabled": True, "missingHpScale": 0.40, "thresholdRatio": 0.28, "bonusMult": 1.50}},
            },
        },
        10000079: {  # Thuy Tinh
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {
                    "kind": "windwall",
                    "windwall": {"enabled": True, "width": 180, "durationMs": 4000, "distance": 120, "blockEnemyOnly": True},
                    "summon": {"enabled": True, "npcId": 353201, "propId": 0, "count": 1, "maxActive": 2, "durationMs": 8000, "role": "wall"},
                    "recastSwap": {"enabled": True, "swapSkillId": 353501, "windowMs": 5000, "style": "recall"},
                },
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 220, "durationMs": 3000, "tickMs": 400, "pullStrength": 75, "damageRatio": 0.35, "slowRatio": 0.35}},
            },
        },
        10000080: {  # Doraemon
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {"kind": "trap", "summon": {"enabled": True, "npcId": 0, "propId": 354201, "count": 1, "maxActive": 3, "durationMs": 15000, "role": "trap"}},
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 220, "durationMs": 3000, "tickMs": 400, "pullStrength": 80, "damageRatio": 0.36, "slowRatio": 0.30}},
                "10": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 460, "speed": 1250, "wallCross": True, "knockback": False}},
            },
        },
        10000081: {  # Kiem Than (Sword God)
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 1080, "wallCross": False, "knockback": False}},
                "10": {"kind": "aoe_zone", "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.65}},
            },
        },
        10000082: {  # Na Tra (Nezha)
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 230, "decayRatio": 0.82, "damageRatio": 0.90}},
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 356301, "durationMs": 6000, "atkBonus": 0.35, "speedBonus": 0.25, "armorBonus": 0.20}},
                "10": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 420, "speed": 1100, "wallCross": True, "knockback": True},
                       "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}},
            },
        },
        10000083: {  # Doctor Strange
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {
                    "kind": "multi_clone",
                    "summon": {"enabled": True, "npcId": 357201, "propId": 0, "count": 2, "maxActive": 3, "durationMs": 10000, "role": "turret"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 10000, "npcId": 357201, "damageRatio": 0.44, "role": "turret"},
                    "recastSwap": {"enabled": True, "swapSkillId": 357211, "windowMs": 4500, "style": "second_stage"},
                },
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 230, "durationMs": 3000, "tickMs": 400, "pullStrength": 75, "damageRatio": 0.36, "slowRatio": 0.30}},
                "10": {
                    "kind": "rewind",
                    "rewind": {"enabled": True, "windowMs": 4500, "healLostHpRatio": 0.50, "swapSkillId": 357411},
                    "recastSwap": {"enabled": True, "swapSkillId": 357411, "windowMs": 4500, "style": "rewind"},
                },
            },
        },
        10000084: {  # Gia Cat Luong (Zhuge Liang)
            "archetype": "summoner_turret",
            "slotOverrides": {
                "1": {
                    "kind": "multi_clone",
                    "summon": {"enabled": True, "npcId": 0, "propId": 358501, "count": 2, "maxActive": 3, "durationMs": 12000, "role": "turret"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 12000, "npcId": 0, "damageRatio": 0.42, "role": "turret"},
                },
                "2": {
                    "kind": "chain_lightning",
                    "heal": {"enabled": True, "hpRatio": 0.20, "flatHp": 180, "teamAoe": True, "radius": 280},
                    "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.80, "damageRatio": 0.88},
                },
                "10": {"kind": "vortex", "vortex": {"enabled": True, "radius": 240, "durationMs": 3000, "tickMs": 400, "pullStrength": 70, "damageRatio": 0.38, "slowRatio": 0.30}},
            },
        },
        10000085: {  # Athena
            "archetype": "shield_support",
            "slotOverrides": {
                "1": {
                    "kind": "windwall",
                    "shield": {"enabled": True, "amountRatio": 0.30, "durationMs": 4000, "teamAoe": True},
                    "windwall": {"enabled": True, "width": 170, "durationMs": 3500, "distance": 100, "blockEnemyOnly": True},
                },
                "2": {"kind": "heal", "heal": {"enabled": True, "hpRatio": 0.24, "flatHp": 220, "teamAoe": True, "radius": 300}},
            },
        },
        10000086: {  # Cuu Vi Ho (Nine-Tailed Fox)
            "archetype": "assassin_stealth",
            "slotOverrides": {
                "1": {"kind": "volley", "volley": {"count": 1, "shots": 3, "intervalMs": 0, "spreadDeg": 24, "homing": True, "pierce": False, "bounce": False}},
                "2": {
                    "kind": "multi_clone",
                    "dash": {"enabled": True, "isBlink": True, "distance": 340, "speed": 1150, "wallCross": True, "knockback": False},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 8000, "npcId": 0, "damageRatio": 0.44, "role": "clone"},
                },
            },
        },
        10000092: {  # Hades
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 1020, "wallCross": False, "knockback": False},
                      "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}},
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 220, "durationMs": 2800, "tickMs": 400, "pullStrength": 75, "damageRatio": 0.38, "slowRatio": 0.30}},
            },
        },
        10000093: {  # Sasuke
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.80, "damageRatio": 0.95}},
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 400, "speed": 1200, "wallCross": True, "knockback": False}},
                "10": {
                    "kind": "multi_clone",
                    "summon": {"enabled": True, "npcId": 368402, "propId": 0, "count": 2, "maxActive": 3, "durationMs": 10000, "role": "clone"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 10000, "npcId": 368402, "damageRatio": 0.48, "role": "clone"},
                },
            },
        },
        10000094: {  # Lac Long Quan
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 400, "speed": 1050, "wallCross": True, "knockback": True}},
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 230, "durationMs": 3000, "tickMs": 400, "pullStrength": 80, "damageRatio": 0.38, "slowRatio": 0.32}},
                "10": {"kind": "beam", "beam": {"enabled": True, "durationMs": 2000, "tickMs": 260, "range": 600, "width": 88}},
            },
        },
        10000095: {  # Kurumi
            "archetype": "summoner_turret",
            "passive": {"cdrOnHitMs": 500},
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 260, "speed": 980, "wallCross": False, "knockback": False}},
                "2": {
                    "kind": "rewind",
                    "rewind": {"enabled": True, "windowMs": 4500, "healLostHpRatio": 0.45, "swapSkillId": 370311},
                    "recastSwap": {"enabled": True, "swapSkillId": 370311, "windowMs": 4500, "style": "rewind"},
                },
                "10": {
                    "kind": "multi_clone",
                    "summon": {"enabled": True, "npcId": 370402, "propId": 0, "count": 2, "maxActive": 3, "durationMs": 9000, "role": "clone"},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 9000, "npcId": 370402, "damageRatio": 0.46, "role": "clone"},
                },
            },
        },
        10000096: {  # Kirito
            "archetype": "assassin_stealth",
            "passive": {"lifestealRate": 0.15, "stealthAmbushBonus": 0.30},
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1150, "wallCross": True, "knockback": False}},
                "10": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 420, "speed": 1180, "wallCross": True, "knockback": True},
                       "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.65}},
            },
        },
        10000097: {  # Magneto
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "vortex", "vortex": {"enabled": True, "radius": 220, "durationMs": 2600, "tickMs": 380, "pullStrength": 85, "damageRatio": 0.36, "slowRatio": 0.30}},
                "2": {"kind": "vortex", "vortex": {"enabled": True, "radius": 260, "durationMs": 3400, "tickMs": 400, "pullStrength": 95, "damageRatio": 0.42, "slowRatio": 0.35}},
                "10": {"kind": "aoe_zone"},
            },
        },
        10000100: {  # Black Panther
            "archetype": "assassin_stealth",
            "passive": {"stealthAmbushBonus": 0.40},
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 1020, "wallCross": True, "knockback": False},
                      "recastSwap": {"enabled": True, "swapSkillId": 375210, "windowMs": 3500, "style": "followup_dash"}},
                "2": {"kind": "windwall", "windwall": {"enabled": True, "width": 160, "durationMs": 3200, "distance": 100, "blockEnemyOnly": True}},
            },
        },
        10000101: {  # Sniper
            "archetype": "sniper_trap",
            "slotOverrides": {
                "1": {"kind": "trap", "summon": {"enabled": True, "npcId": 0, "propId": 376201, "count": 1, "maxActive": 3, "durationMs": 20000, "role": "mine"}},
                "2": {
                    "kind": "volley",
                    "recastSwap": {"enabled": True, "swapSkillId": 376310, "windowMs": 6000, "style": "recast_shot"},
                    "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.32, "bonusMult": 1.65},
                },
            },
        },
        10000102: {  # Saitama
            "archetype": "transform_brawler",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 420, "speed": 1100, "wallCross": False, "knockback": True}},
                "2": {
                    "kind": "transform",
                    "transform": {"enabled": True, "buffId": 377301, "durationMs": 6000, "atkBonus": 0.45, "speedBonus": 0.25, "armorBonus": 0.20},
                    "execute": {"enabled": True, "missingHpScale": 0.60, "thresholdRatio": 0.35, "bonusMult": 1.85},
                },
            },
        },
        10000105: {  # Hoa Than (Fire God)
            "archetype": "hook_bruiser",
            "slotOverrides": {
                "10": {"kind": "aoe_zone", "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}},
            },
        },
        10000107: {  # Hikari
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 380, "speed": 1080, "wallCross": False, "knockback": False}},
                "2": {"kind": "windwall", "windwall": {"enabled": True, "width": 180, "durationMs": 3800, "distance": 115, "blockEnemyOnly": True}},
            },
        },
        10000108: {  # Shadowblade
            "archetype": "hook_bruiser",
            "passive": {"stealthAmbushBonus": 0.35},
            "slotOverrides": {
                "1": {"kind": "hook", "hook": {"enabled": True, "bulletId": 383201, "pullBuffId": 50357, "pullSpeed": 960}},
                "2": {
                    "kind": "multi_clone",
                    "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1150, "wallCross": True, "knockback": False},
                    "multiClone": {"enabled": True, "count": 2, "maxActive": 3, "durationMs": 9000, "npcId": 0, "damageRatio": 0.45, "role": "clone"},
                },
                "10": {"kind": "vortex", "vortex": {"enabled": True, "radius": 220, "durationMs": 2800, "tickMs": 400, "pullStrength": 80, "damageRatio": 0.36, "slowRatio": 0.30}},
            },
        },
        10000109: {  # Thach Than (Stone God)
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 360, "speed": 980, "wallCross": True, "knockback": True}},
                "2": {"kind": "windwall", "windwall": {"enabled": True, "width": 180, "durationMs": 3800, "distance": 110, "blockEnemyOnly": True}},
            },
        },
        10000110: {  # Aquaman
            "archetype": "dash_fighter",
            "passive": {"nthShot": 3},
            "slotOverrides": {
                "1": {
                    "kind": "vortex",
                    "dash": {"enabled": True, "isBlink": False, "distance": 340, "speed": 960, "wallCross": False, "knockback": True},
                    "vortex": {"enabled": True, "radius": 220, "durationMs": 3000, "tickMs": 400, "pullStrength": 78, "damageRatio": 0.36, "slowRatio": 0.30},
                },
                "2": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.30, "durationMs": 4000, "teamAoe": False}},
            },
        },
        10000111: {  # Tsubasa
            "archetype": "dash_fighter",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 380, "speed": 1100, "wallCross": False, "knockback": False}},
                "2": {"kind": "windwall", "windwall": {"enabled": True, "width": 165, "durationMs": 3200, "distance": 100, "blockEnemyOnly": True}},
            },
        },
        10000112: {  # Chu Du
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.82, "damageRatio": 0.92}},
                "2": {"kind": "aoe_zone"},
            },
        },
        10000113: {  # Nu Than Thoi Gian (Time Goddess)
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "vortex", "vortex": {"enabled": True, "radius": 210, "durationMs": 2800, "tickMs": 400, "pullStrength": 70, "damageRatio": 0.34, "slowRatio": 0.35}},
                "2": {
                    "kind": "rewind",
                    "rewind": {"enabled": True, "windowMs": 4500, "healLostHpRatio": 0.50, "swapSkillId": 389311},
                    "recastSwap": {"enabled": True, "swapSkillId": 389311, "windowMs": 4500, "style": "rewind"},
                },
                "10": {"kind": "shield", "shield": {"enabled": True, "amountRatio": 0.35, "durationMs": 4000, "teamAoe": True}},
            },
        },
        10000114: {  # Night Wing
            "archetype": "assassin_stealth",
            "passive": {"stealthAmbushBonus": 0.35},
            "slotOverrides": {
                "1": {"kind": "stealth", "stealth": {"enabled": True, "buffId": 390201, "durationMs": 4000, "ambushBonus": 0.35, "breakOnAttack": True},
                      "recastSwap": {"enabled": True, "swapSkillId": 390211, "windowMs": 4000, "style": "followup_dash"}},
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 360, "speed": 1150, "wallCross": True, "knockback": False},
                      "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}},
            },
        },
        10000115: {  # Daredevil
            "archetype": "hook_bruiser",
            "passive": {"lifestealRate": 0.15},
            "slotOverrides": {
                "1": {"kind": "hook", "hook": {"enabled": True, "bulletId": 391211, "pullBuffId": 50357, "pullSpeed": 980}},
                "2": {"kind": "dash", "dash": {"enabled": True, "isBlink": False, "distance": 340, "speed": 1020, "wallCross": False, "knockback": False},
                      "execute": {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}},
                "10": {"kind": "aoe_zone", "vortex": {"enabled": True, "radius": 200, "durationMs": 2400, "tickMs": 400, "pullStrength": 65, "damageRatio": 0.34, "slowRatio": 0.30}},
            },
        },
        10000122: {  # Lang Kinh (Prism)
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "beam", "beam": {"enabled": True, "durationMs": 1600, "tickMs": 260, "range": 580, "width": 72}},
                "2": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.85, "damageRatio": 0.90}},
                "10": {"kind": "windwall", "windwall": {"enabled": True, "width": 190, "durationMs": 4000, "distance": 120, "blockEnemyOnly": True}},
            },
        },
        10000123: {  # Loi Dinh (Thunder)
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {"kind": "dash", "dash": {"enabled": True, "isBlink": True, "distance": 380, "speed": 1200, "wallCross": True, "knockback": False}},
                "2": {"kind": "transform", "transform": {"enabled": True, "buffId": 394301, "durationMs": 7000, "atkBonus": 0.35, "speedBonus": 0.25, "armorBonus": 0.20}},
                "10": {"kind": "chain_lightning", "chainLightning": {"enabled": True, "maxBounces": 4, "bounceRadius": 260, "decayRatio": 0.85, "damageRatio": 1.00}},
            },
        },
        10000124: {  # Vo Han (Infinity / Gojo)
            "archetype": "mage_burst",
            "slotOverrides": {
                "1": {
                    "kind": "vortex",
                    "vortex": {"enabled": True, "radius": 230, "durationMs": 3000, "tickMs": 400, "pullStrength": 85, "damageRatio": 0.38, "slowRatio": 0.35},
                    "recastSwap": {"enabled": True, "swapSkillId": 395211, "windowMs": 4000, "style": "followup_dash"},
                },
                "2": {"kind": "windwall", "windwall": {"enabled": True, "width": 180, "durationMs": 3800, "distance": 100, "blockEnemyOnly": True}},
                "10": {"kind": "beam", "beam": {"enabled": True, "durationMs": 2000, "tickMs": 260, "range": 660, "width": 96},
                       "execute": {"enabled": True, "missingHpScale": 0.50, "thresholdRatio": 0.30, "bonusMult": 1.65}},
            },
        },
    }

    kits: dict[str, dict[str, Any]] = {}
    for tid_s, t in sorted(tanks.items(), key=lambda kv: int(kv[0])):
        tid = int(tid_s)
        act = action_by_tank.get(tid)
        curated = ICONIC_OVERRIDES.get(tid, {})
        slots_map = t["skillSlots"]
        slot_behaviors: dict[str, dict[str, Any]] = {}
        tags: set[str] = set()

        for slot_k in ("0", "1", "2", "10"):
            sid = int(slots_map.get(slot_k, 0))
            sk = skills.get(str(sid)) if sid > 0 else None
            es = (sk or {}).get("effectSummary") or {}

            kind = "projectile"
            recast_swap = None
            hook = None
            stealth = None
            summon = None
            dash = None
            beam = None
            shield = None
            heal = None
            transform = None
            volley = None
            windwall = None
            vortex = None
            chain_lightning = None
            rewind = None
            multi_clone = None
            execute = None
            reversal = None
            disappear = None
            no_collide = None
            tornado_lift = None
            energy_pillar = None

            sk_text_low = ((sk or {}).get("name", "") + " " + (sk or {}).get("desc", "")).lower()

            if slot_k == "0":
                kind = "projectile"
                if (act and (act["hasBounce"] or act["hasPierce"])) or sid == 386100 or es.get("shotCount", 1) > 1:
                    volley = {
                        "count": es.get("volleyCount", 1),
                        "shots": es.get("shotCount", 1),
                        "intervalMs": es.get("volleyIntervalMs", 0),
                        "spreadDeg": 18 if es.get("shotCount", 1) > 1 else 0,
                        "homing": bool(es.get("isHoming")),
                        "pierce": bool(es.get("isPierce") or (act and act["hasPierce"])),
                        "bounce": bool(sid == 386100 or (act and act["hasBounce"])),
                    }
            else:
                if es.get("isLink") or es.get("isPull"):
                    kind = "hook"
                    hook = {
                        "enabled": True,
                        "bulletId": es.get("projectileBulletId") or sid,
                        "pullBuffId": 50357,
                        "pullSpeed": es.get("dashSpeed") or 920,
                    }
                    tags.add("hook")
                elif es.get("isStealth"):
                    kind = "stealth"
                    st_bid = next((b for b in es.get("buffIds", []) if b in BUFF_STEALTH_IDS), (es.get("buffIds") or [0])[0])
                    bf = buffs.get(str(st_bid), {})
                    stealth = {
                        "enabled": True,
                        "buffId": st_bid,
                        "durationMs": bf.get("persistTimeMs") or 4000,
                        "ambushBonus": 0.35,
                        "breakOnAttack": True,
                    }
                    tags.add("stealth")
                elif es.get("isSummon"):
                    kind = "summon"
                    summon = {
                        "enabled": True,
                        "npcId": es.get("summonNpcId") or (act["summonNpcs"][0] if (act and act["summonNpcs"]) else 0),
                        "propId": es.get("summonPropId", 0),
                        "count": 1,
                        "maxActive": 3,
                        "durationMs": es.get("summonDurationMs") or 10000,
                        "role": "turret" if (act and "turret" in act["doc"].lower()) else "minion",
                    }
                    tags.add("summon")
                elif es.get("isDash") or es.get("isBlink"):
                    kind = "blink" if es.get("isBlink") else "dash"
                    dash = {
                        "enabled": True,
                        "isBlink": bool(es.get("isBlink")),
                        "distance": es.get("dashDistance") or 320,
                        "speed": es.get("dashSpeed") or 950,
                        "wallCross": bool(es.get("isBlink")),
                        "knockback": bool(es.get("isKnockback")),
                    }
                    tags.add(kind)
                elif es.get("isShield") or es.get("isInvuln"):
                    kind = "shield"
                    shield = {
                        "enabled": True,
                        "amountRatio": 0.28,
                        "durationMs": 4000,
                        "teamAoe": bool(es.get("aoeRadius", 0) >= 180),
                    }
                    tags.add("shield")
                elif es.get("flatHeal", 0) > 0 or es.get("healScale", 0) > 0:
                    kind = "heal"
                    heal = {
                        "enabled": True,
                        "hpRatio": min(0.35, max(0.15, es.get("healScale", 0.2))),
                        "flatHp": es.get("flatHeal", 150),
                        "teamAoe": bool(es.get("aoeRadius", 0) >= 150),
                        "radius": es.get("aoeRadius") or 240,
                    }
                    tags.add("heal")
                elif es.get("isChannel"):
                    kind = "beam"
                    beam = {
                        "enabled": True,
                        "durationMs": max(1500, (sk or {}).get("readyTimeMs", 0) + 1800),
                        "tickMs": max(200, es.get("volleyIntervalMs", 300)),
                        "range": (sk or {}).get("range") or 560,
                        "width": (sk or {}).get("width") or 72,
                    }
                    tags.add("beam")
                elif es.get("groundZoneDurationMs", 0) > 1000 and es.get("groundZoneRadius", 0) > 0:
                    kind = "aoe_zone"
                    tags.add("aoe_zone")
                elif es.get("isSelfBuff"):
                    kind = "buff"
                    tags.add("buff")
                elif es.get("volleyCount", 1) > 1 or es.get("shotCount", 1) > 1 or es.get("isHoming") or es.get("isPierce"):
                    kind = "volley"
                    volley = {
                        "count": es.get("volleyCount", 1),
                        "shots": es.get("shotCount", 1),
                        "intervalMs": es.get("volleyIntervalMs", 150),
                        "spreadDeg": 24 if es.get("shotCount", 1) > 1 else 0,
                        "homing": bool(es.get("isHoming")),
                        "pierce": bool(es.get("isPierce")),
                        "bounce": False,
                    }
                    tags.add("volley")

                # Detect authentic 1579 slot-swap recast skill matching this slot's 100s digit (2xx=E, 3xx=Space, 4xx=R)
                if act and act["hasSwap"] and sid > 1000:
                    slot_band = (sid // 100) % 10
                    cand = [
                        xs for xs in act["extraSkills"]
                        if (xs // 1000) == (sid // 1000) and ((xs // 100) % 10) == slot_band and xs != sid
                    ]
                    if cand:
                        recast_swap = {
                            "enabled": True,
                            "swapSkillId": cand[0],
                            "windowMs": 4000,
                            "style": "followup_dash" if kind in ("dash", "blink", "hook") else "second_stage",
                        }
                        tags.add("recast_swap")

                # Auto-detect Phase 5 advanced mechanics from skill descriptions/effects across all 96 tanks
                if any(w in sk_text_low for w in ("chặn đạn", "cản đạn", "tường gió", "màn chắn", "màn khúc xạ", "挡子弹", "风墙")):
                    windwall = {"enabled": True, "width": 160, "durationMs": 3500, "distance": 110, "blockEnemyOnly": True}
                    tags.add("windwall")
                if any(w in sk_text_low for w in ("hút kẻ địch", "kéo kẻ địch vào tâm", "lốc xoáy", "hố đen", "xoáy nước", "吸引", "漩涡", "黑洞")):
                    vortex = {"enabled": True, "radius": 220, "durationMs": 3000, "tickMs": 400, "pullStrength": 75, "damageRatio": 0.35, "slowRatio": 0.30}
                    tags.add("vortex")
                if any(w in sk_text_low for w in ("nảy giữa kẻ địch", "tia sét nảy", "chuỗi sét", "闪电链", "弹射")):
                    chain_lightning = {"enabled": True, "maxBounces": 3, "bounceRadius": 240, "decayRatio": 0.80, "damageRatio": 0.90}
                    tags.add("chain_lightning")
                if any(w in sk_text_low for w in ("thời gian hồi tố", "thời gian đảo ngược", "quay về vị trí", "回溯")):
                    rewind = {"enabled": True, "windowMs": 4500, "healLostHpRatio": 0.45, "swapSkillId": (recast_swap["swapSkillId"] if recast_swap else 0)}
                    tags.add("rewind")
                if any(w in sk_text_low for w in ("kết liễu", "máu đã mất", "máu càng thấp", "已损失生命", "斩杀")):
                    execute = {"enabled": True, "missingHpScale": 0.45, "thresholdRatio": 0.30, "bonusMult": 1.60}
                    tags.add("execute")

                # Phase 6: Auto-detect exact client BUFF_REVERSAL / BUFF_DISAPPEAR / NO_COLLIDE on this skill's buffIds or prefix+band
                sk_buffs = set(es.get("buffIds", []))
                sk_prefix = sid // 1000 if sid > 1000 else 0
                sk_band = (sid // 100) % 10 if sid > 1000 else -1
                if sk_prefix > 0:
                    for cand_set in (BUFF_REVERSAL_IDS, BUFF_DISAPPEAR_IDS, NO_COLLIDE_IDS):
                        for cb in cand_set:
                            if cb // 1000 == sk_prefix and ((cb // 100) % 10 == sk_band or (slot_k == "1" and (cb // 100) % 10 == 1)):
                                sk_buffs.add(cb)
                rev_hit = sorted(sk_buffs & BUFF_REVERSAL_IDS)
                if rev_hit:
                    rbf = buffs.get(str(rev_hit[0]), {})
                    reversal = {"enabled": True, "buffId": rev_hit[0], "durationMs": max(1500, parse_int(rbf.get("persistTimeMs"), 2500))}
                    tags.add("reversal")
                dis_hit = sorted(sk_buffs & BUFF_DISAPPEAR_IDS)
                if dis_hit:
                    dbf = buffs.get(str(dis_hit[0]), {})
                    disappear = {"enabled": True, "buffId": dis_hit[0], "durationMs": max(600, parse_int(dbf.get("persistTimeMs"), 1000))}
                    tags.add("disappear")
                nc_hit = sorted(sk_buffs & NO_COLLIDE_IDS)
                if nc_hit:
                    nbf = buffs.get(str(nc_hit[0]), {})
                    nc_dur = parse_int(nbf.get("persistTimeMs"), 2000)
                    no_collide = {"enabled": True, "buffId": nc_hit[0], "durationMs": nc_dur if nc_dur > 0 else 2500}
                    tags.add("no_collide")

                # Curated Phase 6 reversal / tornadoLift / energyPillar hooks for classic confusion/wind/barrier kits
                if (tid, slot_k) in (
                    (10000045, "2"), (10000058, "10"), (10000074, "10"),
                    (10000071, "2"), (10000038, "2"), (10000086, "10"),
                    (10000105, "1"), (10000113, "1"),
                ) and not reversal:
                    rev_map = {
                        10000045: (319311, 3000), 10000105: (380126, 2000),
                        10000058: (10001381, 2500), 10000074: (10200891, 2500),
                        10000071: (10200891, 2500), 10000038: (10001381, 2000),
                        10000086: (10200891, 2500), 10000113: (619302, 2000),
                    }
                    rbid, rdur = rev_map[tid]
                    reversal = {"enabled": True, "buffId": rbid, "durationMs": rdur}
                    tags.add("reversal")
                if (tid, slot_k) in ((10000080, "2"), (10000065, "1"), (10000107, "10"), (10000050, "2"), (10000094, "2")):
                    tornado_lift = {"enabled": True, "buffId": 10400191, "durationMs": 1500, "radius": 180}
                    tags.add("tornado_lift")
                if (tid, slot_k) in ((10000079, "1"), (10000037, "10"), (10000109, "2"), (10000122, "10")):
                    energy_pillar = {"enabled": True, "templateId": 1703, "enemyTemplateId": 1704, "reach": 60, "durationMs": 5000}
                    tags.add("energy_pillar")

            kill_reset_slot_for_tank = {
                10000036: 1, 10000048: 1, 10000078: 1, 10000096: 1,
                10000100: 1, 10000108: 1, 10000114: 1, 10000115: 1,
            }.get(tid, 0)

            behavior = {
                "skillId": sid,
                "kind": kind,
                "recastSwap": recast_swap,
                "hook": hook,
                "stealth": stealth,
                "summon": summon,
                "dash": dash,
                "beam": beam,
                "shield": shield,
                "heal": heal,
                "transform": transform,
                "volley": volley,
                "windwall": windwall,
                "vortex": vortex,
                "chainLightning": chain_lightning,
                "rewind": rewind,
                "multiClone": multi_clone,
                "execute": execute,
                "reversal": reversal,
                "disappear": disappear,
                "noCollide": no_collide,
                "tornadoLift": tornado_lift,
                "energyPillar": energy_pillar,
                "killReset": (kill_reset_slot_for_tank > 0 and str(kill_reset_slot_for_tank) == slot_k),
            }
            if behavior["killReset"]:
                tags.add("kill_reset")
            # Merge curated iconic slot overrides if defined
            ov = curated.get("slotOverrides", {}).get(slot_k)
            if ov:
                behavior.update(ov)
                if ov.get("kind"):
                    tags.add(ov["kind"])
                if ov.get("recastSwap"):
                    tags.add("recast_swap")
                for tag_k, field_k in (
                    ("windwall", "windwall"),
                    ("vortex", "vortex"),
                    ("chain_lightning", "chainLightning"),
                    ("rewind", "rewind"),
                    ("multi_clone", "multiClone"),
                    ("execute", "execute"),
                    ("reversal", "reversal"),
                    ("disappear", "disappear"),
                    ("no_collide", "noCollide"),
                    ("tornado_lift", "tornadoLift"),
                    ("energy_pillar", "energyPillar"),
                ):
                    if ov.get(field_k):
                        tags.add(tag_k)
            slot_behaviors[slot_k] = behavior

        # Passive metadata
        passive_sid = int(slots_map.get("3", 0))
        passive_triggers: list[str] = []
        if act:
            if "on_bullet_hit" in act["low"]:
                passive_triggers.append("on_hit")
            if "on_target_death" in act["low"]:
                passive_triggers.append("on_kill")
            if "on_damage" in act["low"]:
                passive_triggers.append("on_damaged")
        if "stealth" in tags:
            passive_triggers.append("on_stealth_break")
        if not passive_triggers:
            passive_triggers.append("on_hit")

        cur_passive = curated.get("passive", {})
        passive_info = {
            "skillId": passive_sid,
            "triggers": sorted(set(passive_triggers)),
            "nthShot": cur_passive.get("nthShot", 0),
            "stealthAmbushBonus": cur_passive.get("stealthAmbushBonus", 0.35 if "stealth" in tags else 0.0),
            "lifestealRate": cur_passive.get("lifestealRate", 0.12 if (act and act["hasHeal"] and "heal" not in tags) else 0.0),
            "cdrOnHitMs": cur_passive.get("cdrOnHitMs", 0),
        }

        # Determine archetype
        archetype = curated.get("archetype")
        if not archetype:
            if "stealth" in tags:
                archetype = "assassin_stealth"
            elif "hook" in tags:
                archetype = "hook_bruiser"
            elif "summon" in tags or "trap" in tags:
                archetype = "summoner_turret"
            elif "beam" in tags:
                archetype = "artillery_beam"
            elif "heal" in tags or (t["cls"] == 3 and "shield" in tags):
                archetype = "shield_support"
            elif "transform" in tags:
                archetype = "transform_brawler"
            elif "dash" in tags or "blink" in tags:
                archetype = "dash_fighter"
            elif t["type"] == 2:
                archetype = "mage_burst"
            else:
                archetype = "marksman"

        kits[tid_s] = {
            "tankId": tid,
            "name": t["name"],
            "actionModule": act["file"] if act else None,
            "archetype": archetype,
            "summary": (act["doc"] if act and act["doc"] else (t["pos"] or t["desc"] or t["name"])),
            "tags": sorted(tags),
            "killResetSlot": {
                10000036: 1, 10000048: 1, 10000078: 1, 10000096: 1,
                10000100: 1, 10000108: 1, 10000114: 1, 10000115: 1,
            }.get(tid, 0),
            "passive": passive_info,
            "slotBehaviors": slot_behaviors,
        }

    return {"kits": kits}


def main() -> int:
    print(f"[extract] XML source: {XML_DIR}")
    print(f"[extract] SQLite source: {SQLITE_PATH}")
    print(f"[extract] Godot assets: {ASSET_DIR}")
    print(f"[extract] Output dir: {OUT_DIR}")

    if not XML_DIR.exists():
        print(f"[ERROR] XML directory not found: {XML_DIR}", file=sys.stderr)
        return 1

    cat = load_asset_catalogs()

    tanks_data = extract_tanks(cat)
    buffs_data = extract_buffs(cat)
    skills_data = extract_skills(cat, buffs_data)

    # Phase 9: Validate skinSkillOverrides & skinNormalBullets against skills.json (removes invalid ext=10614 etc.)
    valid_skills_map = skills_data.get("skills", {})
    clean_ov: dict[str, list[int]] = {}
    for ext_s, arr in (tanks_data.get("skinSkillOverrides") or {}).items():
        if not isinstance(arr, list):
            continue
        filtered = [int(x) if (int(x) > 0 and str(int(x)) in valid_skills_map) else 0 for x in arr]
        if any(x > 0 for x in filtered):
            clean_ov[ext_s] = filtered
    tanks_data["skinSkillOverrides"] = clean_ov

    clean_nb: dict[str, int] = {}
    for ext_s, nb_id in (tanks_data.get("skinNormalBullets") or {}).items():
        nb_i = int(nb_id or 0)
        if nb_i > 0 and str(nb_i) in valid_skills_map:
            clean_nb[ext_s] = nb_i
    tanks_data["skinNormalBullets"] = clean_nb

    for tk in (tanks_data.get("tanks") or {}).values():
        for sk in tk.get("skins") or []:
            es = str(sk.get("externalId") or "")
            sk["skillOverrides"] = clean_ov.get(es, [])
            sk["normalBulletSkillId"] = clean_nb.get(es, 0)

    # Sync a/e/index.json skill_ids & inherited skin FX (idempotent)
    scripts_dir_p9 = str(Path(__file__).resolve().parent)
    if scripts_dir_p9 not in sys.path:
        sys.path.insert(0, scripts_dir_p9)
    import sync_skin_fx
    fx_sync_stats = sync_skin_fx.sync_e_index(tanks_data, skills_data)
    print(f"[extract] Skin FX sync applied: {fx_sync_stats}")

    maps_data = extract_maps(cat)
    npcs_data = extract_npcs(skills_data)
    items_data = extract_items(cat)
    shop_data = extract_shop(cat, tanks_data, items_data, skills_data)
    misc_data = extract_misc(cat)
    battle_world_data = extract_battle_world(cat, skills_data)
    systems_data = extract_systems(cat, tanks_data, items_data)
    tank_kits_data = extract_tank_kits(tanks_data, skills_data, buffs_data, npcs_data)

    outputs = [
        ("tanks.json", tanks_data),
        ("skills.json", skills_data),
        ("buffs.json", buffs_data),
        ("maps.json", maps_data),
        ("npcs.json", npcs_data),
        ("items.json", items_data),
        ("shop.json", shop_data),
        ("misc.json", misc_data),
        ("battle_world.json", battle_world_data),
        ("systems.json", systems_data),
        ("tank_kits.json", tank_kits_data),
    ]

    total_bytes = 0
    for fn, payload in outputs:
        sz = write_json(OUT_DIR / fn, payload)
        total_bytes += sz
        print(f"  wrote server/data/{fn} ({sz / 1024:.1f} KB)")

    # Phase 6: Copy official SystemTip_table.xml into server/data/ for /xml/SystemTip_table.xml (incl. Tip 165 Territory Rules)
    sys_tip_src = XML_DIR / "SystemTip_table.xml"
    if sys_tip_src.exists():
        raw_xml = sys_tip_src.read_text(encoding="utf-8", errors="replace")
        (OUT_DIR / "SystemTip_table.xml").write_text(raw_xml, encoding="utf-8")
        print(f"  wrote server/data/SystemTip_table.xml ({len(raw_xml.encode('utf-8')) / 1024:.1f} KB)")

    # Phase 8: Keep client & server user-visible JSONs 100% Vietnamese (idempotent)
    scripts_dir = str(Path(__file__).resolve().parent)
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    import localize_data_vi
    loc_counts = localize_data_vi.localize_all()
    print(f"[extract] Vietnamese localization applied: {loc_counts}")

    playable_maps = sum(1 for m in maps_data["maps"].values() if m["hasMapJson"])
    print(
        f"[extract] DONE ({total_bytes / 1024:.1f} KB total): "
        f"tanks={len(tanks_data['tanks'])}, tankKits={len(tank_kits_data['kits'])}, "
        f"skills={len(skills_data['skills'])}, effects={len(skills_data['effects'])}, "
        f"bullets={len(skills_data['bullets'])}, buffs={len(buffs_data['buffs'])}, "
        f"maps={len(maps_data['maps'])} (playable={playable_maps}, cosmic={len(battle_world_data['cosmicMaps'])}), "
        f"npcs={len(npcs_data['npcs'])}, aiNpcs={len(npcs_data['aiNpcs'])}, "
        f"items={len(items_data['items'])}, shopGoods={len(shop_data['goods'])}, "
        f"sceneItems={len(battle_world_data['sceneItems'])}, portals={len(battle_world_data['portals'])}, "
        f"soloPve={len(battle_world_data['soloPve'])}, cities={len(battle_world_data['cities'])}, "
        f"secondDrops={len(battle_world_data['secondDrops'])}, mapOutputItems={len(battle_world_data['mapOutputItems'])}, "
        f"itemConverts={len(systems_data['itemConverts'])}, skinChips={len(systems_data['skinChips'])}, "
        f"boosters={len(systems_data['boosters'])}, guildSkills={len(systems_data['guildSkills'])}, "
        f"guildBoss={len(systems_data['guildBoss'])}, yCards={len(systems_data['yCards'])}, "
        f"chatFilters={len(systems_data['chatFilters'])}, systemTips={len(systems_data['systemTips'])}, "
        f"activities={len(systems_data['activities'])}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
