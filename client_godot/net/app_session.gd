extends RefCounted






const AndroidVoice = preload("res://net/android_voice.gd")
const ClientConfig = preload("res://client_config.gd")

static var native: Variant = null
static var _origin: String = ""
static var _session: String = ""
static var on_login: Callable = Callable()

static func is_native() -> bool:
	if native != null:
		return bool(native)
	return not OS.has_feature("web")

static func _norm_origin(raw: String) -> String:
	var canon: String = ClientConfig.canonical_origin(raw)
	if not canon.is_empty():
		return canon
	return raw.strip_edges().trim_suffix("/")

static func set_session(from_origin: String, value: String) -> void :
	if not is_native():
		return
	var clean: String = _norm_origin(from_origin)
	if clean.is_empty() or not AndroidVoice.session_shape(value):
		forget()
		return
	_origin = clean
	_session = value

static func has_session() -> bool:
	return not _session.is_empty()


static func logged_in() -> void :
	if on_login.is_valid():
		on_login.call()


static func forget() -> void :
	_origin = ""
	_session = ""


static func headers(url: String) -> PackedStringArray:
	if not is_native() or _session.is_empty() or _origin.is_empty():
		return PackedStringArray()
	var target: String = ClientConfig.canonical_origin(url)
	if target.is_empty() or target != _origin:
		return PackedStringArray()
	return PackedStringArray(["Cookie: bb_session=" + _session])
