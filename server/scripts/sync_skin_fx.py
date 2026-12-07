#!/usr/bin/env python3
"""
Phase 9 Idempotent Skin Skill FX Sync for server/public/godot/a/e/index.json.

Ensures:
  1. All 32 Legendary / Tứ Linh / Chu Du skin skill overrides
     (10912: 934011..934041, 10913: 985101..985401, 10914: 991101..991401,
      10915: 974101..974401, 10929: 971101..971401, 10930/10931/10932: 976101..978401)
     + their 8 custom normal-attack bullets (934010, 985100, 991100, 974100, 971100, 976100..978100)
     + all playable tank base skills & skin overrides (incl. 10000122..10000124 & 370101)
     are registered in a/e/index.json["skill_ids"].
  2. Any skin skill override missing FX keys present on its base tank skill cleanly inherits
     those FX keys in a/e/index.json["skills"] (preserving all existing custom skin FX!).
  3. Invalid ghost skin preload entry "10614" (non-existent skills 319500..319701) is removed
     from a/e/index.json["preload"]["skins"].

100% idempotent — invoked automatically by extract_game_data.py and safe to run standalone.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
E_INDEX_PATH = ROOT_DIR / "server" / "public" / "godot" / "a" / "e" / "index.json"
TANKS_PATH = ROOT_DIR / "server" / "data" / "tanks.json"
SKILLS_PATH = ROOT_DIR / "server" / "data" / "skills.json"


def sync_e_index(
    tanks_data: dict[str, Any] | None = None,
    skills_data: dict[str, Any] | None = None,
) -> dict[str, int]:
    if not E_INDEX_PATH.is_file():
        return {"added_skill_ids": 0, "updated_skills_fx": 0, "removed_invalid_preloads": 0}

    if tanks_data is None:
        tanks_data = json.loads(TANKS_PATH.read_text(encoding="utf-8"))
    if skills_data is None:
        skills_data = json.loads(SKILLS_PATH.read_text(encoding="utf-8"))

    skills_map: dict[str, Any] = skills_data.get("skills") or {}
    eidx: dict[str, Any] = json.loads(E_INDEX_PATH.read_text(encoding="utf-8"))

    e_skills: dict[str, Any] = eidx.setdefault("skills", {})
    e_skill_ids_list: list[int] = [int(x) for x in (eidx.get("skill_ids") or [])]
    e_skill_ids: set[int] = set(e_skill_ids_list)
    preload_skins: dict[str, Any] = (eidx.get("preload") or {}).get("skins") or {}

    added_ids = 0
    updated_fx = 0
    removed_preloads = 0

    def ensure_skill_id(sid: int) -> None:
        nonlocal added_ids
        if sid > 0 and str(sid) in skills_map and sid not in e_skill_ids:
            e_skill_ids.add(sid)
            added_ids += 1

    def inherit_fx(skin_sid: int, base_sid: int) -> None:
        nonlocal updated_fx
        if skin_sid <= 0 or base_sid <= 0 or str(skin_sid) not in skills_map:
            return
        base_fx = e_skills.get(str(base_sid))
        if not isinstance(base_fx, dict) or not base_fx:
            return
        cur_fx = e_skills.get(str(skin_sid))
        if not isinstance(cur_fx, dict):
            e_skills[str(skin_sid)] = dict(base_fx)
            updated_fx += 1
        else:
            changed = False
            for k, v in base_fx.items():
                if k not in cur_fx:
                    cur_fx[k] = v
                    changed = True
            if changed:
                updated_fx += 1

    skin_nb_map: dict[str, Any] = tanks_data.get("skinNormalBullets") or {}
    skin_ov_map: dict[str, Any] = tanks_data.get("skinSkillOverrides") or {}

    for tk in (tanks_data.get("tanks") or {}).values():
        base_nb = int(tk.get("bulletSkillId") or 0)
        base_skills = [int(x) for x in (tk.get("skills") or [])]
        ensure_skill_id(base_nb)
        for bs in base_skills:
            ensure_skill_id(bs)

        for sk in tk.get("skins") or []:
            ext_s = str(sk.get("externalId") or "")
            nb = int(sk.get("normalBulletSkillId") or skin_nb_map.get(ext_s) or 0)
            if nb > 0:
                ensure_skill_id(nb)
                inherit_fx(nb, base_nb)
            ovs = sk.get("skillOverrides") or skin_ov_map.get(ext_s) or []
            for idx, sid in enumerate(ovs):
                sid_i = int(sid)
                if sid_i <= 0:
                    continue
                ensure_skill_id(sid_i)
                base_sid = base_skills[idx] if idx < len(base_skills) else 0
                inherit_fx(sid_i, base_sid)

    # Also clean invalid preload.skins entries whose non-zero skills don't exist in skills.json (e.g. ext 10614)
    for ext_s in list(preload_skins.keys()):
        arr = preload_skins.get(ext_s)
        if not isinstance(arr, list):
            continue
        nonzero = [int(x) for x in arr if int(x) > 0]
        if nonzero and all(str(x) not in skills_map for x in nonzero):
            del preload_skins[ext_s]
            removed_preloads += 1

    if added_ids > 0 or updated_fx > 0 or removed_preloads > 0:
        eidx["skill_ids"] = sorted(e_skill_ids)
        E_INDEX_PATH.write_text(
            json.dumps(eidx, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    return {
        "added_skill_ids": added_ids,
        "updated_skills_fx": updated_fx,
        "removed_invalid_preloads": removed_preloads,
    }


def main() -> int:
    stats = sync_e_index()
    print(f"[sync_skin_fx] {json.dumps(stats)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
