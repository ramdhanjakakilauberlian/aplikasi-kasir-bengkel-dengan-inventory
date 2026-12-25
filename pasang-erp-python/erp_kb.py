"""
ERP Kilau Berlian di dalam website (dipanggil oleh server.py, hanya pustaka bawaan Python).

    /erp              aplikasi ERP (login sama dengan admin website)
    /erp/api          data ERP (SQLite di folder data rahasia: kilau-berlian-data/erp.sqlite3)
    /erp/foto/<id>    foto kendaraan & tanda tangan
    /kelola-website   tombol di ERP -> editor website (/#admin)
    /antri            halaman antrian untuk pelanggan (tanpa login, dibuka dari QR di bengkel)

Fitur AI (opsional): pip install anthropic, lalu isi variabel lingkungan ANTHROPIC_API_KEY.
"""
import json, os, re, secrets, sqlite3, sys, threading, time
from datetime import datetime, timedelta

ROOT = DATA = APP = FOTO = DBFILE = None
_sessions = None
_slock = None
_db = None
_dblock = threading.Lock()

KHUSUS_MANAJER = ("cfg", "jasa", "periode")
MAX_API = 2 * 1024 * 1024
MAX_FOTO = 10 * 1024 * 1024
MAX_AI = 30 * 1024 * 1024
MIME = {"js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "png": "image/png", "jpg": "image/jpeg",
        "webp": "image/webp", "svg": "image/svg+xml", "json": "application/json", "html": "text/html; charset=utf-8"}
SEG_RE = re.compile(r"^[A-Za-z0-9_\-.]{1,120}$")
FILE_RE = re.compile(r"^/erp/((?:js|img|vendor)/[A-Za-z0-9_\-.]+|kb-host\.js)$")
FOTO_RE = re.compile(r"^/erp/foto/([a-f0-9]{16,64})$")
TIKET_RE = re.compile(r"^[a-f0-9]{20}$")
PANTAU_RE = re.compile(r"^/pantau/([a-f0-9]{32})/?$")
PFOTO_RE = re.compile(r"^/pantau/foto/([a-f0-9]{32})/([a-f0-9]{16,64})$")
LAYANAN = ("Servis berkala", "Perbaikan mesin", "Body repair & cat", "Lainnya")
_antri_ip = {}        # ip -> [waktu ambil antrian], batas wajar per HP/jaringan
_antri_lock = threading.Lock()
_ktp_ip = {}          # ip -> [waktu baca KTP]
_ktp_hari = {"tgl": "", "n": 0}
_kenal = {}           # token -> (pelangganId, kadaluarsa): a returning customer recognised from their KTP
_est = {}             # token -> (data estimasi, kadaluarsa): a self-estimate waiting to be attached to a ticket
_est_ip = {}
_est_hari = {"tgl": "", "n": 0}
NIK_RE = re.compile(r"(?:\bNIK\b\s*[:.]?\s*)?\d[\d\s.\-]{11,}\d|\bNIK\b\s*[:.]?", re.I)   # NIK (label and 12+ digits) never leaves this server


class ErpError(Exception):
    def __init__(self, msg, status=400):
        super().__init__(msg)
        self.status = status


# ---------------------------------------------------------------- setup
def init(root, data, sessions, lock):
    """Called once by server.py."""
    global ROOT, DATA, APP, FOTO, DBFILE, _sessions, _slock, _db
    ROOT, DATA, _sessions, _slock = root, data, sessions, lock
    APP = os.path.join(root, "erp-app")
    FOTO = os.path.join(data, "erp-foto")
    DBFILE = os.path.join(data, "erp.sqlite3")
    os.makedirs(FOTO, exist_ok=True)
    _db = sqlite3.connect(DBFILE, check_same_thread=False, isolation_level=None)
    _db.execute("PRAGMA journal_mode=WAL")
    _db.executescript("""
        CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, parent TEXT NOT NULL, doc_id TEXT NOT NULL,
                                         data TEXT NOT NULL, rev INTEGER NOT NULL, updated REAL NOT NULL);
        CREATE INDEX IF NOT EXISTS docs_parent ON docs(parent);
        CREATE TABLE IF NOT EXISTS leases (path TEXT PRIMARY KEY, holder TEXT NOT NULL, until_ms INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
        INSERT OR IGNORE INTO meta (k, v) VALUES ('rev', 0);
    """)


def ai_aktif():
    if not os.environ.get("ANTHROPIC_API_KEY"):
        return False
    try:
        import anthropic  # noqa: F401
        return True
    except ImportError:
        return False


# ---------------------------------------------------------------- document store
def cek_path(path, dokumen):
    seg = path.split("/") if isinstance(path, str) else []
    ok = 0 < len(path or "") <= 250 and 0 < len(seg) <= 8 and all(SEG_RE.match(s) and s not in (".", "..") for s in seg)
    if not ok or (len(seg) % 2 == 0) != dokumen:  # document: even number of segments
        raise ErpError("Alamat data tidak sah: %s" % path)
    return seg


def boleh_tulis(path, manajer):
    if not manajer and path.split("/")[0] in KHUSUS_MANAJER:
        raise ErpError("Hanya manajer yang boleh mengubah data ini.", 403)


def rev():
    return _db.execute("SELECT v FROM meta WHERE k='rev'").fetchone()[0]


def _naik_rev():
    _db.execute("UPDATE meta SET v = v + 1 WHERE k='rev'")
    return rev()


def _enc(d):
    if not isinstance(d, dict):
        raise ErpError("Isi dokumen harus berupa objek.")
    return json.dumps(d, ensure_ascii=False, separators=(",", ":"))


def op_get(path):
    cek_path(path, True)
    r = _db.execute("SELECT data FROM docs WHERE path=?", (path,)).fetchone()
    return {"exists": True, "data": json.loads(r[0])} if r else {"exists": False}


def op_set(path, data, manajer):
    seg = cek_path(path, True)
    boleh_tulis(path, manajer)
    js = _enc(data)
    _db.execute("BEGIN IMMEDIATE")
    try:
        r = _naik_rev()
        _db.execute("INSERT INTO docs (path, parent, doc_id, data, rev, updated) VALUES (?,?,?,?,?,?) "
                    "ON CONFLICT(path) DO UPDATE SET data=excluded.data, rev=excluded.rev, updated=excluded.updated",
                    (path, "/".join(seg[:-1]), seg[-1], js, r, time.time()))
        _db.execute("DELETE FROM leases WHERE path=?", (path,))  # writing ends the numbering lease
        _db.execute("COMMIT")
    except Exception:
        _db.execute("ROLLBACK")
        raise
    return {"ok": True}


def op_update(path, data, manajer):
    cek_path(path, True)
    boleh_tulis(path, manajer)
    if not isinstance(data, dict):
        raise ErpError("Isi perubahan harus berupa objek.")
    _db.execute("BEGIN IMMEDIATE")
    try:
        r = _db.execute("SELECT data FROM docs WHERE path=?", (path,)).fetchone()
        if not r:
            raise ErpError("Data tidak ditemukan: %s" % path, 404)
        d = json.loads(r[0])
        d.update(data)  # shallow merge of top-level fields
        _db.execute("UPDATE docs SET data=?, rev=?, updated=? WHERE path=?", (_enc(d), _naik_rev(), time.time(), path))
        _db.execute("COMMIT")
    except Exception:
        _db.execute("ROLLBACK")
        raise
    return {"ok": True}


def op_delete(path, manajer):
    cek_path(path, True)
    boleh_tulis(path, manajer)
    _db.execute("BEGIN IMMEDIATE")
    try:
        if _db.execute("DELETE FROM docs WHERE path=?", (path,)).rowcount:
            _naik_rev()
        _db.execute("COMMIT")
    except Exception:
        _db.execute("ROLLBACK")
        raise
    return {"ok": True}


def op_acquire(path, holder, ttl):
    """Short lease so two devices never take the same WO/invoice number."""
    cek_path(path, True)
    holder = str(holder)[:120]
    ttl = max(1000, min(int(ttl or 5000), 60000))
    now = int(time.time() * 1000)
    _db.execute("BEGIN IMMEDIATE")
    try:
        r = _db.execute("SELECT holder, until_ms FROM leases WHERE path=?", (path,)).fetchone()
        if r and r[0] != holder and r[1] > now:
            _db.execute("COMMIT")
            return {"acquired": False}
        _db.execute("INSERT INTO leases (path, holder, until_ms) VALUES (?,?,?) "
                    "ON CONFLICT(path) DO UPDATE SET holder=excluded.holder, until_ms=excluded.until_ms", (path, holder, now + ttl))
        _db.execute("COMMIT")
        return {"acquired": True}
    except Exception:
        _db.execute("ROLLBACK")
        raise


def _banding(a, b):
    num = (int, float)
    if isinstance(a, num) and isinstance(b, num) and not isinstance(a, bool) and not isinstance(b, bool):
        return (a > b) - (a < b)
    a = a if isinstance(a, str) else json.dumps(a)
    b = b if isinstance(b, str) else json.dumps(b)
    return (a > b) - (a < b)


def _sama(x, v):
    if isinstance(x, bool) or isinstance(v, bool):
        return x is v or (x == v and type(x) is type(v))
    return x == v


def _cocok(d, where):
    for w in where:
        if not isinstance(w, list) or len(w) < 3:
            raise ErpError("Filter tidak sah.")
        f, op, v = w[0], w[1], w[2]
        x = d.get(f)
        if op == "==":
            ok = _sama(x, v)
        elif op == "!=":
            ok = not _sama(x, v)
        elif op in ("<", "<=", ">", ">="):
            if x is None:
                ok = False
            else:
                c = _banding(x, v)
                ok = {"<": c < 0, "<=": c <= 0, ">": c > 0, ">=": c >= 0}[op]
        elif op == "in":
            ok = isinstance(v, list) and any(_sama(x, y) for y in v)
        elif op == "not-in":
            ok = isinstance(v, list) and not any(_sama(x, y) for y in v)
        elif op == "array-contains":
            ok = isinstance(x, list) and any(_sama(y, v) for y in x)
        else:
            raise ErpError("Operator filter tidak dikenal: %s" % op)
        if not ok:
            return False
    return True


def op_query(col, where=None, order=None, limit=None):
    cek_path(col, False)
    where = where or []
    docs = []
    for doc_id, data in _db.execute("SELECT doc_id, data FROM docs WHERE parent=? ORDER BY rowid", (col,)):
        d = json.loads(data)
        if _cocok(d, where):
            docs.append({"id": doc_id, "data": d})
    if isinstance(order, list) and order and isinstance(order[0], str):
        f, desc = order[0], (len(order) > 1 and str(order[1]).lower() == "desc")
        docs = [x for x in docs if x["data"].get(f) is not None]
        import functools
        docs.sort(key=functools.cmp_to_key(lambda a, b: _banding(a["data"][f], b["data"][f])), reverse=desc)
    n = max(1, min(int(limit or 1000), 5000))
    return {"docs": docs[:n]}


def jalankan(op, manajer):
    p = op.get("path", "")
    kind = op.get("op")
    if kind == "get":
        return op_get(p)
    if kind == "set":
        return op_set(p, op.get("data"), manajer)
    if kind == "update":
        return op_update(p, op.get("data"), manajer)
    if kind == "delete":
        return op_delete(p, manajer)
    if kind == "query":
        return op_query(p, op.get("where"), op.get("order"), op.get("limit"))
    if kind == "acquire":
        return op_acquire(p, op.get("holder", ""), op.get("ttl", 5000))
    if kind == "rev":
        return {"rev": rev()}
    raise ErpError("Operasi tidak dikenal.")


def impor(path_json, foto_dir=None, timpa=False):
    """Import exported ERP data once; never overwrites an ERP that already has data."""
    with _dblock:
        ada = _db.execute("SELECT COUNT(*) FROM docs").fetchone()[0]
        if ada and not timpa:
            return "Database ERP sudah berisi %d dokumen; impor dilewati supaya data yang ada tidak tertimpa." % ada
        with open(path_json, encoding="utf-8") as f:
            docs = json.load(f)
        for p, d in docs.items():
            op_set(p, d, True)
    n_foto = 0
    if foto_dir and os.path.isdir(foto_dir):
        for name in os.listdir(foto_dir):
            fid = os.path.splitext(name)[0]
            if re.fullmatch(r"[a-f0-9]{16,64}", fid):
                with open(os.path.join(foto_dir, name), "rb") as src, open(os.path.join(FOTO, fid), "wb") as dst:
                    dst.write(src.read())
                n_foto += 1
    return "%d dokumen ERP dan %d foto diimpor." % (len(docs), n_foto)


# ---------------------------------------------------------------- AI (optional)
def tanya_ai(prompt, images, effort="medium"):
    if not ai_aktif():
        raise ErpError("Fitur AI belum diaktifkan di server.", 503)
    import anthropic
    content = []
    for im in (images or [])[:5]:
        mime = im.get("type") if im.get("type") in ("image/jpeg", "image/png", "image/webp", "image/gif") else "image/jpeg"
        content.append({"type": "image", "source": {"type": "base64", "media_type": mime, "data": str(im.get("data", ""))}})
    content.append({"type": "text", "text": str(prompt)})
    client = anthropic.Anthropic()
    try:
        msg = _panggil(client, content, effort)
    except anthropic.AuthenticationError:
        raise ErpError("Kunci ANTHROPIC_API_KEY ditolak. Periksa lagi kuncinya di server.", 502)
    if msg.stop_reason == "refusal":
        raise ErpError("AI menolak permintaan ini. Coba ubah pertanyaan atau fotonya.", 422)
    return "".join(b.text for b in msg.content if b.type == "text")


def _panggil(client, content, effort="medium"):
    return client.beta.messages.create(
        model=os.environ.get("ERP_AI_MODEL", "claude-opus-5-6"),
        max_tokens=16000,
        messages=[{"role": "user", "content": content}],
        output_config={"effort": effort},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )


def ambil_json(text):
    a, b = text.find("{"), text.rfind("}")
    try:
        d = json.loads(text[a:b + 1]) if a >= 0 and b > a else None
    except ValueError:
        d = None
    if not isinstance(d, dict):
        raise ErpError("Jawaban AI tidak terbaca. Coba lagi.", 502)
    return d


# ---------------------------------------------------------------- sessions
def sesi(h):
    """The website's admin session (same login as the website editor), or None."""
    if not h.user():
        return None
    with _slock:
        return _sessions.get(h.sid())


def web(h):
    """True while the website editor may open (set by the ERP's Kelola Website button)."""
    s = sesi(h)
    return bool(s and s.get("web"))


def set_web(h, on):
    with _slock:
        s = _sessions.get(h.sid())
        if s is not None:
            s["web"] = bool(on)


def ke(h, url):
    h.send_response(302)
    h.send_header("Location", url)
    h.send_header("Cache-Control", "no-store")
    h.send_header("Content-Length", "0")
    h.end_headers()


def kirim(h, code, body, ctype, extra=None):
    h.send_response(code)
    h.send_header("Content-Type", ctype)
    h.send_header("Content-Length", str(len(body)))
    for k, v in (extra or {}).items():
        h.send_header(k, v)
    h.end_headers()
    h.wfile.write(body)


def asal_sama(h):
    """Requests from the ERP page itself: same host in Origin/Referer (cookie is SameSite=Strict too)."""
    origin = h.headers.get("Origin") or h.headers.get("Referer") or ""
    host = h.headers.get("Host", "")
    return not origin or re.match(r"^https?://" + re.escape(host) + r"(/|$)", origin) is not None


# ---------------------------------------------------------------- HTTP: GET
def handle_get(h, path):
    """Return True when the request was answered here."""
    if path == "/kelola-website":
        s = sesi(h)
        if not s:
            ke(h, "/#admin")
        else:
            set_web(h, True)          # the editor opens only after this button
            ke(h, "/#admin")
        return True
    if path in ("/antri", "/antri/"):
        return antri_halaman(h)
    if path == "/antri/logo.png":
        return antri_logo(h)
    if path == "/antri/status":
        return antri_status(h)
    if path == "/antri/fitur":
        a = ai_aktif()
        h.json_out(200, {"ktp": a, "stnk": a, "estimasi": a})
        return True
    m = PANTAU_RE.match(path)
    if m:
        return pantau_halaman(h)
    if path == "/pantau/data":
        return pantau_data(h)
    m = PFOTO_RE.match(path)
    if m:
        return pantau_foto(h, m.group(1), m.group(2))
    if path.startswith("/erp-app"):
        h.send_error(404)             # served only through /erp/..., behind the login
        return True
    if path in ("/erp", "/erp/"):
        if not sesi(h):
            ke(h, "/#admin")
            return True
        set_web(h, False)             # entering the ERP closes the editor pass
        halaman(h)
        return True
    m = FOTO_RE.match(path)
    if m:
        if not sesi(h):
            kirim(h, 401, b"", "text/plain")
            return True
        f = os.path.join(FOTO, m.group(1))
        if not os.path.isfile(f):
            h.send_error(404)
            return True
        with open(f, "rb") as fh:
            b = fh.read()
        ct = "image/png" if b[:8] == b"\x89PNG\r\n\x1a\n" else "image/webp" if b[:4] == b"RIFF" and b[8:12] == b"WEBP" else "image/jpeg"
        kirim(h, 200, b, ct, {"Cache-Control": "private, max-age=31536000, immutable"})
        return True
    m = FILE_RE.match(path)
    if m:
        if not sesi(h):
            kirim(h, 401, b"", "text/plain")
            return True
        f = os.path.realpath(os.path.join(APP, m.group(1)))
        ext = f.rsplit(".", 1)[-1].lower()
        if not f.startswith(os.path.realpath(APP) + os.sep) or not os.path.isfile(f) or ext not in MIME:
            h.send_error(404)
            return True
        with open(f, "rb") as fh:
            kirim(h, 200, fh.read(), MIME[ext], {"Cache-Control": "no-cache"})
        return True
    if path.startswith("/erp/"):
        h.send_error(404)
        return True
    return False


def halaman(h):
    try:
        with open(os.path.join(APP, "index.html"), encoding="utf-8") as f:
            html = f.read()
    except OSError:
        return kirim(h, 500, "Folder erp-app belum terpasang.".encode(), "text/plain; charset=utf-8")
    u = h.user()
    host = {"api": "/erp/api", "blob": "/erp/foto/", "kelolaWeb": "/kelola-website", "keluar": "/erp/keluar",
            "csrf": "", "raw": True, "me": {"id": "u_" + u, "name": u}, "manajer": True, "ai": ai_aktif()}
    js = json.dumps(host).replace("<", "\\u003c")
    head = ('<!DOCTYPE html>\n<html lang="id">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<base href="/erp/">\n')
    html = html.replace('<script src="js/core.js"></script>',
                        '<script>window.KB_HOST = %s;</script>\n<script src="kb-host.js"></script>\n<script src="js/core.js"></script>' % js, 1)
    kirim(h, 200, (head + html).encode("utf-8"), "text/html; charset=utf-8",
          {"Cache-Control": "no-store", "X-Frame-Options": "SAMEORIGIN"})


# ---------------------------------------------------------------- HTTP: POST
def handle_post(h, path):
    if path == "/erp/keluar":
        if not asal_sama(h):
            h.json_out(403, {"error": "Permintaan ditolak."})
            return True
        with _slock:
            _sessions.pop(h.sid(), None)
        h.send_response(302)
        h.send_header("Location", "/#admin")
        h.send_header("Set-Cookie", h.cookie("", clear=True))
        h.send_header("Content-Length", "0")
        h.end_headers()
        return True
    if path == "/antri/ambil":
        return antri_ambil(h)
    if path == "/antri/ktp":
        return antri_foto(h, "ktp")
    if path == "/antri/stnk":
        return antri_foto(h, "stnk")
    if path == "/antri/estimasi":
        return antri_estimasi(h)
    if not path.startswith("/erp/api"):
        return False
    if not h.same_origin():
        h.json_out(403, {"error": "Permintaan ditolak."})
        return True
    if not sesi(h):
        h.json_out(401, {"error": "Sesi login berakhir. Silakan login lagi."})
        return True
    try:
        if path == "/erp/api":
            body = json.loads(h.read_body(MAX_API) or b"{}")
            ops = body.get("ops")
            if not isinstance(ops, list) or len(ops) > 200:
                raise ErpError("Permintaan tidak sah.")
            out = []
            with _dblock:
                for op in ops:
                    try:
                        out.append(jalankan(op if isinstance(op, dict) else {}, True))
                    except ErpError as e:
                        out.append({"error": str(e), "status": e.status})
                    except Exception as e:
                        sys.stderr.write("ERP ERROR %r\n" % (e,))
                        out.append({"error": "Gagal memproses data di server.", "status": 500})
                r = rev()
            h.json_out(200, {"rev": r, "r": out})
        elif path == "/erp/api/profil":
            body = json.loads(h.read_body(64 * 1024) or b"{}")
            u = h.user()
            h.json_out(200, {i: {"name": i[2:]} for i in body.get("ids", []) if isinstance(i, str) and i == "u_" + u})
        elif path == "/erp/api/foto":
            raw = h.read_body(MAX_FOTO)
            if not (raw[:3] == b"\xff\xd8\xff" or raw[:8] == b"\x89PNG\r\n\x1a\n" or (raw[:4] == b"RIFF" and raw[8:12] == b"WEBP")):
                raise ErpError("Format foto harus JPG, PNG, atau WebP.")
            fid = secrets.token_hex(16)
            with open(os.path.join(FOTO, fid), "wb") as f:
                f.write(raw)
            h.json_out(200, {"id": fid, "url": "/erp/foto/" + fid})
        elif path == "/erp/api/ai":
            body = json.loads(h.read_body(MAX_AI) or b"{}")
            text = tanya_ai(body.get("prompt", ""), body.get("images") or [])
            h.json_out(200, {"json": ambil_json(text)} if body.get("json") else {"text": text})
        else:
            h.json_out(404, {"error": "Tidak ditemukan."})
    except ErpError as e:
        h.json_out(e.status, {"error": str(e)})
    except ValueError:
        h.json_out(400, {"error": "Data tidak valid."})
    except Exception as e:
        if type(e).__name__ == "Bad":  # server.py's own validation error (e.g. body too large)
            h.json_out(400, {"error": str(e)})
            return True
        sys.stderr.write("ERP ERROR %s: %r\n" % (path, e))
        msg = "Layanan AI sedang tidak bisa dihubungi. Coba lagi nanti." if path.endswith("/ai") else "Terjadi kesalahan di server."
        h.json_out(502 if path.endswith("/ai") else 500, {"error": msg})
    return True



# ---------------------------------------------------------------- antrian pelanggan (publik, tanpa login)
def _hari():
    return datetime.now().strftime("%Y-%m-%d")


def _teks(v, n):
    v = re.sub(r"[\x00-\x1f\x7f<>]", " ", str(v or "")).strip()
    return re.sub(r"\s+", " ", v)[:n]


def _nopol(v):
    v = re.sub(r"[^A-Z0-9 ]", "", str(v or "").upper())
    return re.sub(r"\s+", " ", v).strip()[:12]


def _tiket_publik(d, ahead):
    """Only what the customer's own phone needs: never other customers' data."""
    return {"no": d.get("no"), "kode": d.get("kode"), "tgl": d.get("tgl"), "status": d.get("status"),
            "nopol": d.get("nopol"), "nama": d.get("nama"), "layanan": d.get("layanan"), "t": d.get("t"),
            "didepan": ahead, "dipanggil": d.get("tPanggil")}


def _didepan(d):
    """Customers still waiting today with a smaller number."""
    n = 0
    for (data,) in _db.execute("SELECT data FROM docs WHERE parent='antrian'"):
        x = json.loads(data)
        if x.get("tgl") == d.get("tgl") and x.get("status") == "menunggu" and (x.get("no") or 0) < (d.get("no") or 0):
            n += 1
    return n


def antri_halaman(h):
    try:
        with open(os.path.join(APP, "antri.html"), "rb") as f:
            body = f.read()
    except OSError:
        kirim(h, 503, "Halaman antrian belum terpasang.".encode(), "text/plain; charset=utf-8")
        return True
    kirim(h, 200, body, "text/html; charset=utf-8", {"Cache-Control": "no-cache", "X-Frame-Options": "DENY"})
    return True


def antri_logo(h):
    try:
        with open(os.path.join(APP, "img", "logo-v2.png"), "rb") as f:
            kirim(h, 200, f.read(), "image/png", {"Cache-Control": "public, max-age=86400"})
    except OSError:
        h.send_error(404)
    return True


def antri_status(h):
    from urllib.parse import parse_qs
    q = parse_qs(h.path.split("?", 1)[1] if "?" in h.path else "")
    tid = (q.get("id") or [""])[0]
    if not TIKET_RE.match(tid):
        h.json_out(404, {"error": "Tiket tidak ditemukan."})
        return True
    with _dblock:
        r = _db.execute("SELECT data FROM docs WHERE path=?", ("antrian/" + tid,)).fetchone()
        if not r:
            h.json_out(404, {"error": "Tiket tidak ditemukan."})
            return True
        d = json.loads(r[0])
        out = _tiket_publik(d, _didepan(d) if d.get("status") == "menunggu" else 0)
        if d.get("status") == "dilayani" and d.get("woId"):
            w = _db.execute("SELECT data FROM docs WHERE path=?", ("wo/" + str(d.get("woId")),)).fetchone()
            tok = w and json.loads(w[0]).get("pantauId")
            if tok and re.match(r"^[a-f0-9]{32}$", str(tok)):
                out["pantau"] = "/pantau/" + tok
    h.json_out(200, out)
    return True


def antri_ambil(h):
    if not h.same_origin():
        h.json_out(403, {"error": "Permintaan ditolak. Buka halaman antrian dari QR di bengkel."})
        return True
    try:
        body = json.loads(h.read_body(12 * 1024) or b"{}")
    except Exception:
        h.json_out(400, {"error": "Data tidak valid."})
        return True
    if not isinstance(body, dict):
        h.json_out(400, {"error": "Data tidak valid."})
        return True
    if body.get("situs"):          # hidden field: filled only by spam bots
        h.json_out(400, {"error": "Data tidak valid."})
        return True
    nama, telp, nopol = _teks(body.get("nama"), 60), re.sub(r"[^\d+]", "", str(body.get("telp") or ""))[:16], _nopol(body.get("nopol"))
    mobil, keluhan, alamat = _teks(body.get("mobil"), 60), _teks(body.get("keluhan"), 500), _teks(body.get("alamat"), 160)
    layanan = body.get("layanan") if body.get("layanan") in LAYANAN else "Lainnya"
    unit = _unit(body.get("unit"))      # from the customer's STNK photo, if they took one
    tanpa_stnk = bool(body.get("tanpaStnk"))
    kenal = None
    with _antri_lock:
        v = _kenal.get(str(body.get("kenal") or ""))
        if v and v[1] > time.time():
            kenal = v[0]
    if kenal and len(re.sub(r"\D", "", telp)) < 9:
        # Returning customer recognised from their KTP left the phone blank: use the registered number.
        with _dblock:
            r = _db.execute("SELECT data FROM docs WHERE path=?", ("pelanggan/" + kenal,)).fetchone()
        if r:
            telp = re.sub(r"[^\d+]", "", str(json.loads(r[0]).get("telp") or ""))[:16]
    if len(nama) < 2:
        return _tolak(h, "Isi nama Anda.")
    if len(re.sub(r"\D", "", telp)) < 9:
        return _tolak(h, "Isi nomor HP / WhatsApp yang aktif.")
    if len(nopol.replace(" ", "")) < 3:
        return _tolak(h, "Isi nomor polisi kendaraan.")
    if len(alamat) < 5:
        return _tolak(h, "Isi alamat Anda.")

    # Behind Cloudflare every visitor arrives from a few Cloudflare addresses; count the real visitor instead.
    ip = h.client_ip()
    if ip in ("127.0.0.1", "::1") or h.client_address[0] in ("127.0.0.1", "::1"):
        ip = (h.headers.get("CF-Connecting-IP") or ip).strip()[:64]
    now = time.time()
    with _antri_lock:
        for k in [k for k, v in _antri_ip.items() if not v or now - v[-1] > 3600]:
            _antri_ip.pop(k, None)
        jejak = [t for t in _antri_ip.get(ip, []) if now - t < 600]
        if len(jejak) >= 10:
            return _tolak(h, "Terlalu banyak permintaan dari jaringan ini. Coba lagi beberapa menit lagi, atau minta bantuan petugas.", 429)
        jejak.append(now)
        _antri_ip[ip] = jejak

    hari = _hari()
    est = None
    with _antri_lock:
        v = _est.get(str(body.get("estimasi") or ""))
        if v and v[1] > now:
            est = v[0]
    with _dblock:
        r = _db.execute("SELECT data FROM docs WHERE path='cfg/toko'").fetchone()
        if r and json.loads(r[0]).get("antrianTutup"):
            return _tolak(h, "Antrian online sedang ditutup. Silakan langsung ke meja service advisor.", 403)
        # The same vehicle already waiting today: show its ticket again instead of a second number.
        for doc_id, data in _db.execute("SELECT doc_id, data FROM docs WHERE parent='antrian'"):
            x = json.loads(data)
            if x.get("tgl") == hari and str(x.get("nopol") or "").replace(" ", "") == nopol.replace(" ", "") and x.get("status") in ("menunggu", "dipanggil"):
                out = _tiket_publik(x, _didepan(x) if x.get("status") == "menunggu" else 0)
                out.update({"id": doc_id, "lama": True})
                h.json_out(200, out)
                return True
        # The plate is the key: a vehicle not yet in our data needs its STNK photographed (when photo reading is on).
        if ai_aktif() and not any(unit.values()) and not tanpa_stnk:
            k = nopol.replace(" ", "")
            if not any(str(json.loads(d).get("nopol") or "").upper().replace(" ", "") == k
                       for (d,) in _db.execute("SELECT data FROM docs WHERE parent='kendaraan'")):
                h.json_out(400, {"error": "Mobil ini belum terdaftar di bengkel kami. Foto STNK dulu supaya data mobil tercatat.", "perluStnk": True})
                return True
        if _db.execute("SELECT COUNT(*) FROM docs WHERE parent='antrian' AND data LIKE ?", ('%"tgl":"' + hari + '"%',)).fetchone()[0] >= 500:
            return _tolak(h, "Antrian hari ini sudah penuh. Silakan ke meja service advisor.", 429)
        tid = secrets.token_hex(10)
        seq = "seq/ANTRI-" + hari.replace("-", "")
        _db.execute("BEGIN IMMEDIATE")
        try:
            r = _db.execute("SELECT data FROM docs WHERE path=?", (seq,)).fetchone()
            n = (json.loads(r[0]).get("n", 0) if r else 0) + 1
            d = {"no": n, "kode": "A-%03d" % n, "tgl": hari, "t": int(now * 1000), "nama": nama, "telp": telp, "nopol": nopol,
                 "mobil": mobil, "alamat": alamat, "layanan": layanan, "keluhan": keluhan, "status": "menunggu", "sumber": "qr"}
            if any(unit.values()):
                d["unit"] = unit
            elif tanpa_stnk:
                d["tanpaStnk"] = True
            if est:
                d["estimasi"] = est
            if kenal:
                d["kenalKtp"] = True
            tulis = [(seq, {"n": n})] + _cocokkan_pelanggan(d, now, kenal) + [("antrian/" + tid, d)]
            rv = _naik_rev()
            for path, data in tulis:
                seg = path.split("/")
                _db.execute("INSERT INTO docs (path, parent, doc_id, data, rev, updated) VALUES (?,?,?,?,?,?) "
                            "ON CONFLICT(path) DO UPDATE SET data=excluded.data, rev=excluded.rev, updated=excluded.updated",
                            (path, seg[0], seg[1], _enc(data), rv, now))
            _db.execute("COMMIT")
        except Exception:
            _db.execute("ROLLBACK")
            raise
        out = _tiket_publik(d, _didepan(d))
    out["id"] = tid
    h.json_out(200, out)
    return True


def _hp(v):
    v = re.sub(r"\D", "", str(v or ""))
    return "0" + v[2:] if v.startswith("62") else v


def _cocokkan_pelanggan(d, now, kenal=None):
    """The vehicle (plate number) is the key: a known plate means a known customer, whoever brings it.
    Fills d with pelangganId/kendaraanId and returns the documents to write (none for a known vehicle).
    kenal: id of the customer recognised from the KTP photo, if any."""
    kunci = d["nopol"].replace(" ", "")
    kend = pel = None
    for doc_id, data in _db.execute("SELECT doc_id, data FROM docs WHERE parent='kendaraan'"):
        x = json.loads(data)
        if str(x.get("nopol") or "").upper().replace(" ", "") == kunci:
            kend = (doc_id, x)
            break
    if kend and kend[1].get("pelangganId"):
        r = _db.execute("SELECT data FROM docs WHERE path=?", ("pelanggan/" + kend[1]["pelangganId"],)).fetchone()
        if r:
            pel = (kend[1]["pelangganId"], json.loads(r[0]))
    out, t = [], int(now * 1000)
    if kend and kend[1].get("nopol"):
        d["nopol"] = kend[1]["nopol"]        # use the registered spelling (e.g. "B 3956 EWV", not "B3956EWV")
    # STNK data fills only the empty fields of a registered vehicle; nothing already recorded is overwritten.
    unit = d.get("unit") or {}
    if kend:
        isi = {k: v for k, v in unit.items() if v and not str(kend[1].get(k) or "").strip()}
        if isi:
            kend = (kend[0], dict(kend[1], **isi))
            out.append(("kendaraan/" + kend[0], kend[1]))
    if kend and pel:
        d.update({"kendaraanId": kend[0], "pelangganId": pel[0], "pelLama": True, "pemilik": pel[1].get("nama", "")})
        # Same person: same phone, or the owner recognised from their own KTP (they may have changed number).
        sama = _hp(pel[1].get("telp")) == _hp(d["telp"]) or kenal == pel[0]
        if not sama:
            d["dibawaOrangLain"] = True      # someone else brought a registered car: owner data stays as it is
        elif not pel[1].get("alamat") and d.get("alamat"):
            out.append(("pelanggan/" + pel[0], dict(pel[1], alamat=d["alamat"])))  # same owner: fill a missing address only
        return out
    if not pel and kenal:
        # New vehicle of a customer recognised from the KTP: add it to that customer, no duplicate.
        r = _db.execute("SELECT data FROM docs WHERE path=?", ("pelanggan/" + kenal,)).fetchone()
        if r:
            pel = (kenal, json.loads(r[0]))
    if not pel:
        # New vehicle: reuse the customer with the same phone number (a second car), else a new customer.
        for doc_id, data in _db.execute("SELECT doc_id, data FROM docs WHERE parent='pelanggan'"):
            x = json.loads(data)
            if _hp(x.get("telp")) and _hp(x.get("telp")) == _hp(d["telp"]):
                pel = (doc_id, x)
                break
    if pel:
        d["pelLama"] = True
        d["pemilik"] = pel[1].get("nama", "")
    else:
        pel = (secrets.token_hex(7), {"nama": d["nama"], "telp": d["telp"], "alamat": d.get("alamat", ""), "npwp": "", "dibuat": t, "sumber": "antrian"})
        out.append(("pelanggan/" + pel[0], pel[1]))
        d["pelLama"] = False
    if kend:   # plate known but its owner record is missing: link it to this customer
        out = [x for x in out if x[0] != "kendaraan/" + kend[0]]
        out.append(("kendaraan/" + kend[0], dict(kend[1], pelangganId=pel[0])))
        d["kendaraanId"], d["pelangganId"] = kend[0], pel[0]
        return out
    else:
        kend = (secrets.token_hex(7), {"nopol": d["nopol"], "merk": unit.get("merk") or d.get("mobil", ""), "tipe": unit.get("tipe", ""),
                                       "tahun": unit.get("tahun", ""), "warna": unit.get("warna", ""), "vin": unit.get("vin", ""),
                                       "noMesin": unit.get("noMesin", ""), "pelangganId": pel[0], "dibuat": t, "sumber": "antrian"})
        out.append(("kendaraan/" + kend[0], kend[1]))
    d["kendaraanId"], d["pelangganId"], d["kendBaru"] = kend[0], pel[0], True
    return out


def _tolak(h, msg, code=400):
    h.json_out(code, {"error": msg})
    return True



# ---------------------------------------------------------------- baca KTP di halaman antrian (nama & alamat saja, tanpa NIK)
KTP_PROMPT = """Foto terlampir seharusnya KTP Indonesia. Salin HANYA dua hal ini persis seperti tertulis:
- nama: kolom "Nama".
- alamat: gabungkan kolom "Alamat", "RT/RW", "Kel/Desa", "Kecamatan", lalu kabupaten/kota di bagian atas kartu,
  dipisah koma. Contoh: "JL. MERDEKA NO. 5, RT 001/002, SUNGAI PINANG, SAMARINDA ILIR, KOTA SAMARINDA".
JANGAN menuliskan NIK, tanggal lahir, agama, status, pekerjaan, atau data lain apa pun.
Jawab HANYA JSON: {"nama":"","alamat":"","ktp":true}
Jika foto bukan KTP atau tidak terbaca, jawab {"nama":"","alamat":"","ktp":false}."""


def _tanpa_nik(v):
    v = re.sub(r"\s{2,}", " ", NIK_RE.sub("", v))
    return re.sub(r"\s*,(\s*,)+", ",", v).strip(" ,")


STNK_PROMPT = """Foto terlampir seharusnya STNK kendaraan Indonesia. Salin data KENDARAAN persis seperti tertulis:
- nopol: "Nomor Registrasi", contoh "B 1234 ABC" (pakai spasi).
- merk: "Merk"; tipe: "Type"/"Tipe".
- tahun: "Tahun Pembuatan" (4 angka). BUKAN "Tahun Registrasi".
- warna: "Warna" kendaraan. BUKAN "Warna TNKB" (warna pelat).
- noRangka: "No. Rangka/NIK/VIN" (biasanya 17 karakter). noMesin: "No. Mesin".
Jangan menuliskan nama atau alamat pemilik.
Jawab HANYA JSON: {"nopol":"","merk":"","tipe":"","tahun":"","warna":"","noRangka":"","noMesin":"","stnk":true}
Kosongkan yang tidak terbaca, jangan menebak. Jika foto bukan STNK, jawab dengan "stnk":false."""


def _kode(v, n=25):
    return re.sub(r"[^A-Z0-9]", "", str(v or "").upper())[:n]


def _unit(u):
    """Vehicle data from an STNK photo (or sent back by the queue form): cleaned, vehicle fields only."""
    u = u if isinstance(u, dict) else {}
    return {"merk": _teks(u.get("merk"), 40), "tipe": _teks(u.get("tipe"), 40),
            "tahun": (re.search(r"(19|20)\d{2}", str(u.get("tahun") or "")) or [""])[0],
            "warna": _teks(u.get("warna"), 30).upper(), "vin": _kode(u.get("vin") or u.get("noRangka")),
            "noMesin": _kode(u.get("noMesin"))}


def _norm_nama(v):
    return re.sub(r"\s+", " ", re.sub(r"[^A-Z0-9 ]", " ", str(v or "").upper())).strip()


def _cari_pelanggan(nama, alamat):
    """Returning customer from the KTP name: exact name match (case/punctuation ignored); when several
    customers share the name, the address decides. Returns (id, pelanggan, [kendaraan]) or None."""
    kunci = _norm_nama(nama)
    if len(kunci) < 3:
        return None
    with _dblock:
        cocok = [(i, json.loads(d)) for i, d in _db.execute("SELECT doc_id, data FROM docs WHERE parent='pelanggan'")]
        cocok = [(i, p) for i, p in cocok if _norm_nama(p.get("nama")) == kunci]
        if len(cocok) > 1:
            kata = set(_norm_nama(alamat).split())
            skor = sorted(((len(kata & set(_norm_nama(p.get("alamat")).split())), i, p) for i, p in cocok), key=lambda x: -x[0])
            if skor[0][0] < 2 or skor[0][0] == skor[1][0]:
                return None          # cannot tell them apart: treat as a new visitor (the plate still matches on submit)
            cocok = [(skor[0][1], skor[0][2])]
        if not cocok:
            return None
        pid, p = cocok[0]
        mobil = [json.loads(d) for (d,) in _db.execute("SELECT data FROM docs WHERE parent='kendaraan'")]
    return pid, p, [k for k in mobil if k.get("pelangganId") == pid and k.get("nopol")][:10]


def antri_foto(h, jenis):
    """Reads a KTP (name + address only, never the NIK) or an STNK (vehicle data only) for the queue form."""
    nama_dok = jenis.upper()
    if not h.same_origin():
        return _tolak(h, "Permintaan ditolak.", 403)
    if not ai_aktif():
        return _tolak(h, "Baca %s otomatis belum tersedia. Silakan isi manual." % nama_dok, 503)
    ip = h.client_ip()
    if ip in ("127.0.0.1", "::1") or h.client_address[0] in ("127.0.0.1", "::1"):
        ip = (h.headers.get("CF-Connecting-IP") or ip).strip()[:64]
    now, hari = time.time(), _hari()
    with _antri_lock:
        for k in [k for k, v in _ktp_ip.items() if not v or now - v[-1] > 3600]:
            _ktp_ip.pop(k, None)
        jejak = [t for t in _ktp_ip.get(ip, []) if now - t < 600]
        if _ktp_hari["tgl"] != hari:
            _ktp_hari.update(tgl=hari, n=0)
        if len(jejak) >= 8 or _ktp_hari["n"] >= 500:
            return _tolak(h, "Terlalu sering membaca foto. Silakan isi manual.", 429)
        jejak.append(now)
        _ktp_ip[ip] = jejak
        _ktp_hari["n"] += 1
    import base64
    try:
        body = json.loads(h.read_body(4 * 1024 * 1024) or b"{}")
        raw = base64.b64decode(str(body.get("data", "")), validate=True)
    except Exception:
        return _tolak(h, "Foto tidak bisa dibaca. Coba foto ulang.")
    if raw[:3] == b"\xff\xd8\xff":
        mime = "image/jpeg"
    elif raw[:8] == b"\x89PNG\r\n\x1a\n":
        mime = "image/png"
    elif raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        mime = "image/webp"
    else:
        return _tolak(h, "File harus berupa foto (JPG, PNG, atau WebP).")
    # The photo is only held in memory for this request: never written to disk, never logged.
    gagal = "%s belum bisa dibaca sekarang. Silakan isi manual." % nama_dok
    try:
        d = ambil_json(tanya_ai(KTP_PROMPT if jenis == "ktp" else STNK_PROMPT,
                                [{"type": mime, "data": base64.b64encode(raw).decode()}], effort="low"))
        if not isinstance(d, dict):
            raise ErpError("bukan objek JSON")
    except ErpError as e:
        sys.stderr.write("%s: %s\n" % (nama_dok, e))
        return _tolak(h, gagal, 502)
    except Exception as e:
        sys.stderr.write("%s ERROR %r\n" % (nama_dok, e))
        return _tolak(h, gagal, 502)
    if jenis == "ktp":
        nama, alamat = _tanpa_nik(_teks(d.get("nama"), 60)), _tanpa_nik(_teks(d.get("alamat"), 160))
        if d.get("ktp") is False or not (nama or alamat):
            return _tolak(h, "Foto tidak terbaca sebagai KTP. Foto ulang lebih dekat dan terang, atau isi manual.", 422)
        out = {"nama": nama, "alamat": alamat}   # from the card: only these two fields
        lama = _cari_pelanggan(nama, alamat)
        if lama:
            pid, p, mobil = lama
            tok = secrets.token_hex(12)
            with _antri_lock:
                for k in [k for k, v in _kenal.items() if v[1] < now]:
                    _kenal.pop(k, None)
                _kenal[tok] = (pid, now + 3600)
            # Registered phone stays on the server: only a masked hint is shown.
            hp = _hp(p.get("telp"))
            out.update({"lama": True, "kenal": tok, "telpSamaran": (hp[:4] + "•" * max(0, len(hp) - 6) + hp[-2:]) if len(hp) >= 8 else "",
                        "mobil": [{"nopol": k.get("nopol", ""), "ket": " ".join(str(k.get(f) or "") for f in ("merk", "tipe", "tahun", "warna")).strip()} for k in mobil]})
        h.json_out(200, out)
        return True
    u = _unit(d)
    nopol = _nopol(d.get("nopol"))
    if d.get("stnk") is False or not (nopol or u["tahun"] or u["vin"]):
        return _tolak(h, "Foto tidak terbaca sebagai STNK. Foto ulang lebih dekat dan terang, atau isi manual.", 422)
    u["nopol"] = nopol
    h.json_out(200, u)   # vehicle data only; the owner's name and address on the STNK are not returned
    return True



# ---------------------------------------------------------------- estimasi body mandiri oleh pelanggan
EST_MAX_FOTO = 6


def _bulat(v, ke=50000):
    return int(round(v / ke)) * ke


def antri_estimasi(h):
    """Customer self-estimate for body & paint work from photos. Prices come from the workshop's own Body & Cat
    catalog; only items outside it are priced by the AI. The result is a range, attached to the ticket if taken."""
    if not h.same_origin():
        return _tolak(h, "Permintaan ditolak.", 403)
    if not ai_aktif():
        return _tolak(h, "Estimasi otomatis belum tersedia. Silakan minta estimasi di bengkel.", 503)
    ip = h.client_ip()
    if ip in ("127.0.0.1", "::1") or h.client_address[0] in ("127.0.0.1", "::1"):
        ip = (h.headers.get("CF-Connecting-IP") or ip).strip()[:64]
    now, hari = time.time(), _hari()
    with _antri_lock:
        for k in [k for k, v in _est_ip.items() if not v or now - v[-1] > 3600]:
            _est_ip.pop(k, None)
        jejak = [t for t in _est_ip.get(ip, []) if now - t < 600]
        if _est_hari["tgl"] != hari:
            _est_hari.update(tgl=hari, n=0)
        if len(jejak) >= 3 or _est_hari["n"] >= 150:
            return _tolak(h, "Terlalu sering membuat estimasi. Coba lagi beberapa menit lagi, atau minta estimasi di bengkel.", 429)
        jejak.append(now)
        _est_ip[ip] = jejak
        _est_hari["n"] += 1
    import base64
    try:
        body = json.loads(h.read_body(EST_MAX_FOTO * 3 * 1024 * 1024) or b"{}")
        foto = [base64.b64decode(str(x), validate=True) for x in (body.get("foto") or [])][:EST_MAX_FOTO]
    except Exception:
        return _tolak(h, "Foto tidak bisa dibaca. Coba foto ulang.")
    if not foto:
        return _tolak(h, "Tambahkan minimal 1 foto bagian mobil yang rusak.")
    imgs = []
    for raw in foto:
        mime = "image/jpeg" if raw[:3] == b"\xff\xd8\xff" else "image/png" if raw[:8] == b"\x89PNG\r\n\x1a\n" else "image/webp" if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP" else ""
        if not mime:
            return _tolak(h, "File harus berupa foto (JPG, PNG, atau WebP).")
        imgs.append({"type": mime, "data": base64.b64encode(raw).decode()})
    keluhan, mobil = _teks(body.get("keluhan"), 500), _teks(body.get("mobil"), 60)
    with _dblock:
        jasa = [dict(json.loads(d), id=i) for i, d in _db.execute("SELECT doc_id, data FROM docs WHERE parent='jasa'")]
    jasa = {j["id"]: j for j in jasa if "body" in str(j.get("kategori") or "").lower() or "cat" in str(j.get("kategori") or "").lower().split()}
    katalog = [{"id": i, "nama": j.get("nama"), "harga": j.get("harga") or 0} for i, j in jasa.items() if (j.get("harga") or 0) > 0]
    prompt = """Kamu estimator body repair & cat di bengkel mobil Indonesia. Pelanggan memotret sendiri kerusakan mobilnya.
Mobil: %s. Keterangan pelanggan: %s.
Kenali setiap panel yang rusak dan jenis kerusakannya (baret, penyok, retak, pecah, karat, cat kusam) beserta tingkatnya.
Susun pekerjaan yang dibutuhkan memakai KATALOG JASA BENGKEL ini (pakai id-nya; satu baris per panel, qty = jumlah panel):
%s
Untuk part yang harus diganti (misalnya bumper pecah parah, lampu pecah, spion patah), tambahkan baris dengan "refId": null,
nama part, dan perkiraan harga part aftermarket/OEM di Indonesia (rupiah, bilangan bulat).
Jangan melebih-lebihkan. Bila foto tidak memperlihatkan kerusakan dengan jelas, katakan di catatan.
Jawab HANYA JSON: {"mobil":true,"temuan":[{"panel":"","kerusakan":"","tingkat":"ringan|sedang|berat"}],
"item":[{"refId":"id katalog atau null","nama":"","qty":1,"harga":0}],"catatan":""}
Jika foto bukan mobil atau tidak ada kerusakan yang terlihat, jawab {"mobil":false,"temuan":[],"item":[],"catatan":"alasan singkat"}.""" % (
        mobil or "tidak disebutkan", keluhan or "(tidak ada)", json.dumps(katalog, ensure_ascii=False))
    try:
        d = ambil_json(tanya_ai(prompt, imgs, effort="medium"))
        if not isinstance(d, dict):
            raise ErpError("bukan objek JSON")
    except Exception as e:
        sys.stderr.write("ESTIMASI: %r\n" % (e,))
        return _tolak(h, "Estimasi belum bisa dibuat sekarang. Coba lagi, atau minta estimasi di bengkel.", 502)
    catatan = _teks(d.get("catatan"), 400)
    if d.get("mobil") is False:
        return _tolak(h, "Kerusakan belum terlihat di foto. " + (catatan + " " if catatan else "") + "Foto lebih dekat ke bagian yang rusak.", 422)
    temuan = [{"panel": _teks(t.get("panel"), 60), "kerusakan": _teks(t.get("kerusakan"), 80), "tingkat": t.get("tingkat") if t.get("tingkat") in ("ringan", "sedang", "berat") else ""}
              for t in (d.get("temuan") or [])[:20] if isinstance(t, dict)]
    item, total = [], 0
    for x in (d.get("item") or [])[:30]:
        if not isinstance(x, dict):
            continue
        j = jasa.get(x.get("refId"))
        try:
            qty = max(1, min(20, int(round(float(x.get("qty") or 1)))))
            harga = int(j.get("harga") or 0) if j else max(0, min(25_000_000, int(float(x.get("harga") or 0))))
        except (TypeError, ValueError):
            continue
        if harga <= 0 or (not j and harga < 10000):   # nonsense prices outside the catalog are dropped
            continue
        item.append({"nama": _teks(j.get("nama") if j else x.get("nama"), 100), "qty": qty, "harga": harga, "katalog": bool(j)})
        total += qty * harga
    if not item:
        return _tolak(h, "Kerusakan belum terlihat jelas di foto. Foto lebih dekat ke bagian yang rusak, atau minta estimasi di bengkel.", 422)
    # Customer photos are kept (they are the start of the job's "before" photos); KTP/STNK photos never are.
    ids = []
    for raw in foto:
        fid = secrets.token_hex(16)
        with open(os.path.join(FOTO, fid), "wb") as f:
            f.write(raw)
        ids.append(fid)
    hasil = {"temuan": temuan, "item": item, "total": total, "min": max(50000, _bulat(total * 0.9)), "max": _bulat(total * 1.25),
             "catatan": catatan, "foto": ids, "t": int(now * 1000)}
    tok = secrets.token_hex(12)
    with _antri_lock:
        for k in [k for k, v in _est.items() if v[1] < now]:
            _est.pop(k, None)
        _est[tok] = (hasil, now + 4 * 3600)
    h.json_out(200, {"token": tok, "temuan": temuan, "item": item, "min": hasil["min"], "max": hasil["max"], "catatan": catatan})
    return True


_batas_ip, _batas_lock = {}, threading.Lock()


def _batas(h, jenis, n, detik):
    """True while this visitor (the real one behind Cloudflare) stays under n requests per `detik` seconds."""
    ip = h.client_ip()
    if ip in ("127.0.0.1", "::1") or h.client_address[0] in ("127.0.0.1", "::1"):
        ip = (h.headers.get("CF-Connecting-IP") or ip).strip()[:64]
    now, k = time.time(), jenis + ":" + ip
    with _batas_lock:
        if len(_batas_ip) > 5000:
            for x in [x for x, v in _batas_ip.items() if not v or now - v[-1] > detik]:
                _batas_ip.pop(x, None)
        j = [t for t in _batas_ip.get(k, []) if now - t < detik]
        if len(j) >= n:
            _batas_ip[k] = j
            return False
        j.append(now)
        _batas_ip[k] = j
    return True


# ---------------------------------------------------------------- customer progress page
# /pantau/<token> lets the owner follow their own car. The token is a 32-hex secret made when the
# work order is created and sent only to the customer. Only the fields below ever leave the server:
# no prices of single items, no cost prices, no staff notes, no other customers.
TAHAP = {"booking": 0, "diterima": 1, "estimasi": 2, "menunggu": 2, "antre": 3, "mesin": 3, "body": 3,
         "ketok": 3, "dempul": 3, "cat": 3, "poles": 3, "qc": 4, "selesai": 5, "diserahkan": 6}
STATUS_TEKS = {
    "booking": "Terjadwal datang", "diterima": "Mobil sudah kami terima", "estimasi": "Sedang diperiksa dan dihitung biayanya",
    "menunggu": "Menunggu persetujuan estimasi", "antre": "Menunggu giliran dikerjakan", "mesin": "Sedang dikerjakan: mesin & kaki-kaki",
    "body": "Sedang dikerjakan: body repair & cat", "ketok": "Sedang dikerjakan: body repair & cat", "dempul": "Sedang dikerjakan: body repair & cat",
    "cat": "Sedang dikerjakan: body repair & cat", "poles": "Sedang dikerjakan: body repair & cat", "qc": "Pemeriksaan akhir (cek kualitas)",
    "selesai": "Selesai, siap diambil", "diserahkan": "Sudah diambil", "batal": "Dibatalkan"}
HARI = 86400000


def _doc(path):
    r = _db.execute("SELECT data FROM docs WHERE path=?", (path,)).fetchone()
    return json.loads(r[0]) if r else None


def _cari_wo(tok):
    try:
        r = _db.execute("SELECT path, data FROM docs WHERE parent='wo' AND json_extract(data, '$.pantauId')=?", (tok,)).fetchone()
    except sqlite3.OperationalError:            # SQLite without JSON functions
        r = next(((p, d) for p, d in _db.execute("SELECT path, data FROM docs WHERE parent='wo'") if json.loads(d).get("pantauId") == tok), None)
    if not r:
        return None, None
    return r[0].split("/", 1)[1], json.loads(r[1])


def _jam_kerja(cfg):
    try:
        buka, tutup = int(cfg.get("jamBuka") or 8), int(cfg.get("jamTutup") or 17)
    except (TypeError, ValueError):
        buka, tutup = 8, 17
    return (buka, tutup) if 0 <= buka < tutup <= 24 else (8, 17)


def _tambah_jam_kerja(mulai_ms, jam, cfg):
    """Walk forward through working hours (Monday–Saturday) and return when `jam` hours are used up."""
    buka, tutup = _jam_kerja(cfg)
    t = datetime.fromtimestamp(mulai_ms / 1000)
    sisa = max(0.0, float(jam)) * 60
    for _ in range(60):
        if t.weekday() == 6 or t.hour >= tutup:
            t = (t + timedelta(days=1)).replace(hour=buka, minute=0, second=0, microsecond=0)
            continue
        if t.hour < buka:
            t = t.replace(hour=buka, minute=0, second=0, microsecond=0)
        akhir = t.replace(hour=tutup, minute=0, second=0, microsecond=0)
        bisa = (akhir - t).total_seconds() / 60
        if sisa <= bisa:
            return int((t + timedelta(minutes=sisa)).timestamp() * 1000)
        sisa -= bisa
        t = akhir
    return int(t.timestamp() * 1000)


def _pantau(wo_id, w):
    now = int(time.time() * 1000)
    cfg = _doc("cfg/toko") or {}
    st = str(w.get("status") or "")
    items = [i for i in (w.get("items") or []) if isinstance(i, dict) and (i.get("qty") or 0) > 0]
    kendala, parts = [], []
    # sparepart: in hand, on order (with the supplier's lead time) or still to be ordered
    for i in items:
        if i.get("tipe") != "part":
            continue
        need = (i.get("qty") or 0) - (i.get("keluar") or 0)
        nama = _teks(i.get("nama"), 80)
        if need <= 0:
            parts.append({"nama": nama, "status": "terpasang" if TAHAP.get(st, 0) >= 3 else "tersedia"})
            continue
        b = _doc("barang/" + str(i.get("refId"))) if i.get("refId") else None
        if b and (b.get("stok") or 0) >= need:
            parts.append({"nama": nama, "status": "tersedia"})
            continue
        tiba = None
        for (d,) in _db.execute("SELECT data FROM docs WHERE parent='po'"):
            po = json.loads(d)
            if po.get("status") == "dipesan" and any(x.get("barangId") == i.get("refId") for x in po.get("items") or []):
                sup = _doc("supplier/" + str(po.get("supplierId"))) or {}
                t = (po.get("t") or now) + int(sup.get("leadTime") or 7) * HARI
                tiba = t if tiba is None else min(tiba, t)
        parts.append({"nama": nama, "status": "dipesan" if tiba else "perlu dipesan", "tiba": max(tiba, now) if tiba else None})
        if TAHAP.get(st, 0) in (2, 3, 4) and st != "estimasi":
            kendala.append({"jenis": "part", "teks": nama + (" sedang dipesan dari supplier" if tiba else " belum tersedia, sedang kami pesankan"), "tiba": max(tiba, now) if tiba else None})
    pb = w.get("pembayar") or {}
    ap = w.get("approval") or {}
    if st == "menunggu":
        kendala.append({"jenis": "setuju", "teks": "Menunggu persetujuan estimasi dari pihak asuransi" if pb.get("jenis") == "asuransi" else "Menunggu persetujuan Anda atas estimasi biaya. Balas pesan WhatsApp kami atau hubungi bengkel."})
    if ap.get("revisi") and st not in ("selesai", "diserahkan", "batal"):
        kendala.append({"jenis": "setuju", "teks": "Ada tambahan pekerjaan yang perlu persetujuan Anda. Kami akan menghubungi Anda."})
    pt = w.get("pantau") or {}
    if pt.get("kendala"):
        kendala.append({"jenis": "info", "teks": _teks(pt.get("kendala"), 240)})
    # estimated finish: the workshop's own promise first, otherwise worked out from labour hours
    jam = sum((i.get("jam") or 0) * (i.get("qty") or 0) for i in items if i.get("tipe") != "part")
    perkiraan, sumber = None, None
    if pt.get("selesai"):
        perkiraan, sumber = int(pt["selesai"]), "bengkel"
    elif st in ("antre", "mesin", "body", "ketok", "dempul", "cat", "poles", "qc") and not any(k["jenis"] in ("part", "setuju") for k in kendala):
        sisa = max(1.0, jam) if st == "antre" else max(1.0, jam * 0.5) if st != "qc" else 1.0
        perkiraan, sumber = _tambah_jam_kerja(now, sisa, cfg), "otomatis"
    elif st in ("antre", "mesin", "body", "ketok", "dempul", "cat", "poles") and any(k.get("tiba") for k in kendala):
        tiba = max(k["tiba"] for k in kendala if k.get("tiba"))
        perkiraan, sumber = _tambah_jam_kerja(max(tiba, now), max(1.0, jam), cfg), "otomatis"
    if st == "selesai":
        perkiraan, sumber = w.get("tSelesai") or w.get("tStatus") or now, "selesai"
    hari_ini = datetime.fromtimestamp(now / 1000).date()
    menginap = bool(perkiraan) and st not in ("selesai", "diserahkan") and datetime.fromtimestamp(perkiraan / 1000).date() > hari_ini
    # money: only totals, so the owner knows what to prepare
    def total():
        sub = sum((i.get("qty") or 0) * (i.get("harga") or 0) for i in items)
        dpp = max(0, sub - min(w.get("diskon") or 0, sub))
        tax = cfg.get("pkp") and w.get("ppn") is not False
        rate = cfg.get("ppnRate") if cfg.get("ppnRate") is not None else 12
        fac = cfg.get("dppFactor") if cfg.get("dppFactor") is not None else 11 / 12
        return round(dpp + (round(dpp * fac * rate / 100) if tax else 0))
    inv = w.get("invoice") or {}
    uang = None
    if inv:
        dibayar = sum((b.get("jumlah") or 0) + (b.get("pph23") or 0) for b in w.get("bayar") or [] if b.get("pihak") == "pelanggan")
        bagian = sum(t.get("jumlah") or 0 for t in inv.get("tagihan") or [] if t.get("pihak") == "pelanggan")
        uang = {"jenis": "invoice", "total": inv.get("total"), "bagianAnda": bagian, "sisa": max(0, bagian - dibayar)}
    elif items and TAHAP.get(st, 0) >= 2 and st != "estimasi":
        uang = {"jenis": "estimasi", "total": total(), "asuransi": pb.get("jenis") == "asuransi", "ownRisk": pb.get("ownRisk") or 0}
    riwayat = [{"t": x.get("t"), "s": x.get("s"), "teks": STATUS_TEKS.get(x.get("s"), "")} for x in (w.get("timeline") or []) if isinstance(x, dict) and x.get("s") in STATUS_TEKS]
    foto = []
    for g in ("masuk", "proses", "selesai"):
        for f in ((w.get("foto") or {}).get(g) or [])[:6]:
            fid = f.get("id") if isinstance(f, dict) else f
            if isinstance(fid, str) and re.match(r"^[a-f0-9]{16,64}$", fid):
                foto.append({"id": fid, "grup": g, "t": f.get("t") if isinstance(f, dict) else None})
    pekerjaan = [_teks(i.get("nama"), 80) for i in items if i.get("tipe") != "part"]
    kend = _doc("kendaraan/" + str(w.get("kendaraanId"))) or {}
    return {
        "bengkel": {"nama": _teks(cfg.get("nama") or "Bengkel Kilau Berlian", 60), "telp": _teks(cfg.get("telp"), 30), "alamat": _teks(cfg.get("alamat"), 160),
                    "jam": "%02d.00–%02d.00" % _jam_kerja(cfg)},
        "no": w.get("no"), "nopol": w.get("nopol"), "kendaraan": _teks(w.get("kendLabel"), 80), "warna": _teks(kend.get("warna"), 30),
        "pemilik": _teks((w.get("pelNama") or "").split(" ")[0], 30),
        "status": st, "statusTeks": STATUS_TEKS.get(st, st), "tahap": TAHAP.get(st, -1), "sejak": w.get("tStatus"), "masuk": w.get("tMasuk"),
        "jadwal": w.get("jadwal") if st == "booking" else None,
        "perkiraan": perkiraan, "sumber": sumber, "menginap": menginap, "pesan": _teks(pt.get("pesan"), 400),
        "kendala": kendala, "parts": parts, "pekerjaan": pekerjaan, "keluhan": _teks(w.get("keluhan"), 300),
        "uang": uang, "riwayat": riwayat, "foto": foto, "garansi": w.get("garansiSampai") if st == "diserahkan" else None,
        "sekarang": now}


def pantau_halaman(h):
    try:
        with open(os.path.join(APP, "pantau.html"), "rb") as f:
            body = f.read()
    except OSError:
        kirim(h, 503, "Halaman pantau belum terpasang.".encode(), "text/plain; charset=utf-8")
        return True
    kirim(h, 200, body, "text/html; charset=utf-8", {"Cache-Control": "no-cache", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer"})
    return True


def _wo_pantau(tok):
    """The work order for a token, or None when unknown, cancelled long ago, or handed over over 30 days ago."""
    wid, w = _cari_wo(tok)
    if not w:
        return None, None
    now = int(time.time() * 1000)
    if w.get("status") == "diserahkan" and now - (w.get("tSerah") or w.get("tStatus") or now) > 30 * HARI:
        return None, None
    if w.get("status") == "batal" and now - (w.get("tStatus") or now) > 7 * HARI:
        return None, None
    return wid, w


def pantau_data(h):
    from urllib.parse import parse_qs
    q = parse_qs(h.path.split("?", 1)[1] if "?" in h.path else "")
    tok = (q.get("t") or [""])[0]
    if not re.match(r"^[a-f0-9]{32}$", tok) or not _batas(h, "pantau", 120, 600):
        h.json_out(404, {"error": "Halaman tidak ditemukan atau sudah kedaluwarsa."})
        return True
    with _dblock:
        wid, w = _wo_pantau(tok)
        out = _pantau(wid, w) if w else None
    if not out:
        h.json_out(404, {"error": "Halaman tidak ditemukan atau sudah kedaluwarsa. Hubungi bengkel untuk link yang baru."})
        return True
    h.json_out(200, out)
    return True


def pantau_foto(h, tok, fid):
    with _dblock:
        wid, w = _wo_pantau(tok)
    ids = set()
    for g in ("masuk", "proses", "selesai"):
        for f in (((w or {}).get("foto") or {}).get(g) or [])[:6]:
            ids.add(f.get("id") if isinstance(f, dict) else f)
    fp = os.path.join(FOTO, fid)
    if not w or fid not in ids or not os.path.isfile(fp):
        h.send_error(404)
        return True
    with open(fp, "rb") as fh:
        b = fh.read()
    ct = "image/png" if b[:8] == b"\x89PNG\r\n\x1a\n" else "image/webp" if b[:4] == b"RIFF" and b[8:12] == b"WEBP" else "image/jpeg"
    kirim(h, 200, b, ct, {"Cache-Control": "private, max-age=86400"})
    return True
