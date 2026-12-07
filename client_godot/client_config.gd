extends RefCounted

const SERVER_CFG: String = "user://server.cfg"
const DEFAULT_ORIGIN: String = "http://127.0.0.1:8081"

var origin: String = DEFAULT_ORIGIN
var transport_kind: String = "websocket"
var websocket_origin: String = ""
var login_host: String = "127.0.0.1"
var login_port: int = 9000
var local_test_only: bool = false
var timeout_seconds: float = 15.0
var ping_seconds: float = 10.0


const DIRECT_WS: String = ""
const DIRECT_PAGES: Array[String] = []
var fallback_ws_origin: String = ""
var direct_seconds: float = 4.0
var direct_off: bool = false

static var _rx_host: RegEx = null
static var _rx_ipv6: RegEx = null
static var _rx_digits: RegEx = null

static func _ensure_rx() -> void :
	if _rx_host == null:
		_rx_host = RegEx.create_from_string("^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$")
	if _rx_ipv6 == null:
		_rx_ipv6 = RegEx.create_from_string("^[0-9a-fA-F:.]+$")
	if _rx_digits == null:
		_rx_digits = RegEx.create_from_string("^[0-9]{1,5}$")

static func _parse_origin_parts(raw: String, allow_default_scheme: bool) -> Dictionary:
	_ensure_rx()
	var s: String = raw.strip_edges()
	while s.length() >= 2 and ((s.begins_with("\"") and s.ends_with("\"")) or (s.begins_with("'") and s.ends_with("'"))):
		s = s.substr(1, s.length() - 2).strip_edges()
	if s.is_empty():
		return {}
	for ch: String in [" ", "\t", "\r", "\n", "\\"]:
		if s.contains(ch):
			return {}
	var low: String = s.to_lower()
	var scheme: String = ""
	var rest: String = ""
	if low.begins_with("https://"):
		scheme = "https"
		rest = s.substr(8)
	elif low.begins_with("http://"):
		scheme = "http"
		rest = s.substr(7)
	elif s.contains("://"):
		return {}
	elif allow_default_scheme:
		scheme = "http"
		rest = s
	else:
		return {}
	var cut: int = rest.length()
	for sep: String in ["/", "?", "#"]:
		var idx: int = rest.find(sep)
		if idx >= 0 and idx < cut:
			cut = idx
	var authority: String = rest.substr(0, cut)
	if authority.is_empty() or authority.contains("@"):
		return {}
	var host: String = ""
	var port: int = -1
	if authority.begins_with("["):
		var rb: int = authority.find("]")
		if rb <= 1:
			return {}
		var inner: String = authority.substr(1, rb - 1)
		if not inner.contains(":") or _rx_ipv6.search(inner) == null:
			return {}
		host = "[" + inner.to_lower() + "]"
		var tail: String = authority.substr(rb + 1)
		if not tail.is_empty():
			if not tail.begins_with(":"):
				return {}
			var pstr: String = tail.substr(1)
			if pstr.is_empty():
				port = 0
			else:
				if _rx_digits.search(pstr) == null:
					return {}
				port = pstr.to_int()
				if port < 1 or port > 65535:
					return {}
	else:
		var colon: int = authority.find(":")
		if colon >= 0:
			if authority.find(":", colon + 1) >= 0:
				return {}
			host = authority.substr(0, colon).to_lower()
			var pstr2: String = authority.substr(colon + 1)
			if pstr2.is_empty():
				port = 0
			else:
				if _rx_digits.search(pstr2) == null:
					return {}
				port = pstr2.to_int()
				if port < 1 or port > 65535:
					return {}
		else:
			host = authority.to_lower()
		if host.is_empty() or host.length() > 253 or _rx_host.search(host) == null:
			return {}
	return {"scheme": scheme, "host": host, "port": port, "rest": rest.substr(cut)}

static func normalize_origin(raw: String) -> String:
	var parts: Dictionary = _parse_origin_parts(raw, true)
	if parts.is_empty():
		return ""
	var scheme: String = str(parts["scheme"])
	var host: String = str(parts["host"])
	var port: int = int(parts["port"])
	if port <= 0:
		port = 8081 if scheme == "http" else 443
	if (scheme == "http" and port == 80) or (scheme == "https" and port == 443):
		return scheme + "://" + host
	return "%s://%s:%d" % [scheme, host, port]

static func canonical_origin(raw: String) -> String:
	var parts: Dictionary = _parse_origin_parts(raw, false)
	if parts.is_empty():
		return ""
	var scheme: String = str(parts["scheme"])
	var host: String = str(parts["host"])
	var port: int = int(parts["port"])
	if port == 0:
		return ""
	if port < 0 or (scheme == "http" and port == 80) or (scheme == "https" and port == 443):
		return scheme + "://" + host
	return "%s://%s:%d" % [scheme, host, port]

static func origin_from_cli_or_env() -> String:
	var arg_lists: Array = [OS.get_cmdline_user_args(), OS.get_cmdline_args()]
	for args_var: Variant in arg_lists:
		var args: PackedStringArray = args_var
		for i in range(args.size()):
			var a: String = str(args[i]).strip_edges()
			if a.begins_with("--server="):
				var norm: String = normalize_origin(a.substr(9))
				if not norm.is_empty():
					return norm
			elif a.begins_with("--origin="):
				var norm2: String = normalize_origin(a.substr(9))
				if not norm2.is_empty():
					return norm2
			elif (a == "--server" or a == "--origin") and i + 1 < args.size():
				var norm3: String = normalize_origin(str(args[i + 1]))
				if not norm3.is_empty():
					return norm3
	var env_val: String = OS.get_environment("BB_SERVER_ORIGIN").strip_edges()
	if not env_val.is_empty():
		return normalize_origin(env_val)
	return ""

static func project_origin(fallback: String = DEFAULT_ORIGIN) -> String:
	var app: String = str(ProjectSettings.get_setting("bangbang/android_origin", fallback)).strip_edges().trim_suffix("/")
	return app if not app.is_empty() else fallback

static func load_saved_origin(base_proj_origin: String) -> String:
	if OS.has_feature("web") or not FileAccess.file_exists(SERVER_CFG):
		return ""
	var cfg: ConfigFile = ConfigFile.new()
	if cfg.load(SERVER_CFG) != OK:
		return ""
	var saved_base: String = str(cfg.get_value("bangbang", "base_origin", "")).strip_edges().trim_suffix("/")
	if saved_base != base_proj_origin.strip_edges().trim_suffix("/"):
		return ""
	return normalize_origin(str(cfg.get_value("bangbang", "origin", "")))

static func resolve_origin(fallback: String = DEFAULT_ORIGIN) -> String:
	var cli: String = origin_from_cli_or_env()
	if not cli.is_empty():
		return cli
	var proj: String = project_origin(fallback)
	var saved: String = load_saved_origin(proj)
	if not saved.is_empty():
		return saved
	var norm_proj: String = canonical_origin(proj)
	return norm_proj if not norm_proj.is_empty() else proj

func _init() -> void :
	login_host = str(ProjectSettings.get_setting("bangbang/native_login_host", "127.0.0.1"))
	login_port = int(ProjectSettings.get_setting("bangbang/native_login_port", 9000))
	origin = resolve_origin(origin)
	pick_websocket_route()

func set_origin(raw: String, persist: bool = true) -> bool:
	var norm: String = normalize_origin(raw)
	if norm.is_empty():
		return false
	origin = norm
	pick_websocket_route()
	if persist and not OS.has_feature("web"):
		var cfg: ConfigFile = ConfigFile.new()
		cfg.set_value("bangbang", "origin", norm)
		cfg.set_value("bangbang", "base_origin", project_origin(DEFAULT_ORIGIN))
		cfg.save(SERVER_CFG)
	return true

func asset_root() -> String:
	return origin.trim_suffix("/") + "/godot/a/"

func update_page() -> String:
	return origin.trim_suffix("/") + "/godot/app/lc/"

func display_host() -> String:
	if origin.begins_with("http://"):
		return origin.substr(7)
	return origin

func pick_websocket_route() -> void :
	if origin.begins_with("https://"):
		websocket_origin = "wss://" + origin.substr(8)
	elif origin.begins_with("http://"):
		websocket_origin = "ws://" + origin.substr(7)
	else:
		websocket_origin = ""
	fallback_ws_origin = ""
	if origin in DIRECT_PAGES:
		fallback_ws_origin = websocket_origin
		websocket_origin = DIRECT_WS


func direct_ready() -> bool:
	return not fallback_ws_origin.is_empty() and not direct_off

func endpoint(role: String, region: Dictionary = {}) -> Dictionary:
	if role not in ["login", "gate", "comm"]:
		return {}
	if transport_kind == "websocket":
		if not websocket_origin.begins_with("ws://") and not websocket_origin.begins_with("wss://"):
			return {}
		var base: String = fallback_ws_origin if direct_off and not fallback_ws_origin.is_empty() else websocket_origin
		return {"url": base + "/ws/" + role, "origin": origin}
	var host: String = login_host if role == "login" else str(region.get(role + "_realm", "127.0.0.1"))
	var port: int = login_port if role == "login" else int(region.get(role + "_port", 9001))
	if host.is_empty() or port < 1 or port > 65535:
		return {}
	if local_test_only and (host != "127.0.0.1" or port in [9000, 9001, 41843]):
		return {}
	return {"host": host, "port": port}

func server_entry() -> Dictionary:

	return {"sid": 299001, "name": "BangBang", "ip": login_host, "port": login_port, 
		"isDefault": 1, "isMaintaining": 0, "cantCreate": 0, "openDesc": ""}
