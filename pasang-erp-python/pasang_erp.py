#!/usr/bin/env python3
"""
Pemasang ERP Kilau Berlian ke website (server.py + index.html), satu alamat dan satu login.

    http://localhost:8000/admin   form login website  -> login benar -> /erp
    http://localhost:8000/erp     ERP bengkel
    tombol "Kelola Website" di ERP -> editor website
    tombol "Kembali ke ERP" di editor -> ERP

Cara pakai: buka PowerShell di FOLDER WEBSITE (yang berisi server.py), lalu:
    python C:\\lokasi\\pasang-erp-python\\pasang_erp.py           memasang / memperbarui
    python C:\\lokasi\\pasang-erp-python\\pasang_erp.py --hapus   melepas (data ERP tidak dihapus)

Aman dijalankan berulang. Data ERP yang sudah ada tidak pernah ditimpa.
"""
import os, shutil, sys

PAKET = os.path.dirname(os.path.abspath(__file__))
WEB = os.getcwd()
HAPUS = "--hapus" in sys.argv

# ---------------------------------------------------------------- changes to the website files
# Each change is (old text, new text). Installing replaces old -> new; --hapus does the reverse.
SERVER = [
    ("from datetime import datetime\n",
     "from datetime import datetime\nimport erp_kb  # ERP Kilau Berlian: /erp, /kelola-website\n"),
    ('    def do_GET(self):\n        path = self.path.split("?", 1)[0]\n',
     '    def do_GET(self):\n        path = self.path.split("?", 1)[0]\n        if erp_kb.handle_get(self, path):\n            return\n'),
    ('return self.json_out(200, {"api": "kb1", "admin": bool(u), "user": u or "", "setup": load_admin() is not None})',
     'return self.json_out(200, {"api": "kb1", "admin": bool(u), "user": u or "", "setup": load_admin() is not None, "erp": True, "web": erp_kb.web(self)})'),
    ('    def do_POST(self):\n        path = self.path.split("?", 1)[0]\n',
     '    def do_POST(self):\n        path = self.path.split("?", 1)[0]\n        if erp_kb.handle_post(self, path):\n            return\n'),
    ("    srv = http.server.ThreadingHTTPServer((a.host, a.port), Handler)\n",
     "    erp_kb.init(ROOT, DATA, _sessions, _lock)\n    srv = http.server.ThreadingHTTPServer((a.host, a.port), Handler)\n"),
    ('    print(f"Admin    : http://localhost:{a.port}/#admin")\n',
     '    print(f"Admin    : http://localhost:{a.port}/admin")\n    print(f"ERP      : http://localhost:{a.port}/erp")\n'),
]

INDEX = [
    # Correct login -> the ERP first, not the website editor.
    ("if(SRV){try{var r=await api('/api/login',{u:u,p:p});SRV.user=r.user;kelolaBtn(true);LAST=Date.now();closeGate();buildAdm()}catch(x)",
     "if(SRV){try{var r=await api('/api/login',{u:u,p:p});SRV.user=r.user;location.href='/erp';return}catch(x)"),
    # The editor opens only after the ERP's Kelola Website button; otherwise go to the ERP.
    ("if(SRV){api('/api/me').then(function(m){if(m.admin){SRV.user=m.user;kelolaBtn(true);LAST=Date.now();buildAdm()}else{kelolaBtn(false);openGate()}})",
     "if(SRV){api('/api/me').then(function(m){if(m.admin&&(m.web||!m.erp)){SRV.user=m.user;kelolaBtn(true);LAST=Date.now();buildAdm()}else if(m.admin){location.href='/erp'}else{kelolaBtn(false);openGate()}})"),
    ("SRV={user:me.user||''};", "SRV={user:me.user||'',web:!!me.web,erp:!!me.erp};"),
    # Floating button for a logged-in admin: "Buka ERP" unless the editor pass is active.
    ("b.className='btn alt sm kelola';b.textContent='Kelola website';b.onclick=openAdm;",
     "b.className='btn alt sm kelola';var keErp=SRV&&SRV.erp&&!SRV.web;b.textContent=keErp?'Buka ERP':'Kelola website';b.onclick=keErp?function(){location.href='/erp'}:openAdm;"),
    # "Kembali ke ERP" in the editor's top bar.
    ('<span style="display:flex;gap:8px"><button type="button" class="btn alt sm" id="a-lock">Kunci</button>',
     '<span style="display:flex;gap:8px">\'+(SRV&&SRV.erp?\'<a class="btn alt sm" href="/erp">Kembali ke ERP</a>\':\'\')+\'<button type="button" class="btn alt sm" id="a-lock">Kunci</button>'),
]

NGINX = [
    ("    # Alamat pendek ke halaman login admin\n",
     "    # ERP Kilau Berlian dan tombol Kelola Website: dilayani server.py\n"
     "    location ^~ /erp {\n"
     "        proxy_pass http://127.0.0.1:8000;\n"
     "        proxy_set_header Host $host;\n"
     "        proxy_set_header X-Real-IP $remote_addr;\n"
     "        proxy_set_header X-Forwarded-Proto $scheme;\n"
     "        client_max_body_size 30m;\n"
     "    }\n"
     "    location = /kelola-website {\n"
     "        proxy_pass http://127.0.0.1:8000;\n"
     "        proxy_set_header Host $host;\n"
     "        proxy_set_header X-Real-IP $remote_addr;\n"
     "        proxy_set_header X-Forwarded-Proto $scheme;\n"
     "    }\n\n"
     "    # Alamat pendek ke halaman login admin\n"),
    # Customer queue page opened from the QR poster (added later; inserted before the ERP block so both stay intact).
    ("    # ERP Kilau Berlian dan tombol Kelola Website: dilayani server.py\n",
     "    # Antrian pelanggan (QR di bengkel): dilayani server.py\n"
     "    location ^~ /antri {\n"
     "        proxy_pass http://127.0.0.1:8000;\n"
     "        proxy_set_header Host $host;\n"
     "        proxy_set_header X-Real-IP $remote_addr;\n"
     "        proxy_set_header X-Forwarded-Proto $scheme;\n"
     "    }\n\n"
     "    # ERP Kilau Berlian dan tombol Kelola Website: dilayani server.py\n"),
    # Customer progress page (/pantau/<link>), sent to the owner by WhatsApp.
    ("    # Antrian pelanggan (QR di bengkel): dilayani server.py\n",
     "    # Pantau pengerjaan mobil oleh pelanggan: dilayani server.py\n"
     "    location ^~ /pantau/ {\n"
     "        proxy_pass http://127.0.0.1:8000;\n"
     "        proxy_set_header Host $host;\n"
     "        proxy_set_header X-Real-IP $remote_addr;\n"
     "        proxy_set_header X-Forwarded-Proto $scheme;\n"
     "    }\n\n"
     "    # Antrian pelanggan (QR di bengkel): dilayani server.py\n"),
]


def ok(m):
    print("  [OK] " + m)


def gagal(m):
    print("\n  [GAGAL] " + m)
    sys.exit(1)


def baca(f):
    with open(f, encoding="utf-8", newline="") as h:
        return h.read()


def tulis(f, s):
    with open(f, "w", encoding="utf-8", newline="") as h:
        h.write(s)


def ubah(nama, daftar, pasang, wajib=True):
    """Apply (or undo) every change, or none: a file we don't recognise is left untouched."""
    f = os.path.join(WEB, nama)
    if not os.path.isfile(f):
        if wajib:
            gagal(nama + " tidak ditemukan di folder ini.")
        return
    s = baca(f)
    crlf = "\r\n" in s
    t = s.replace("\r\n", "\n")
    awal = t
    for old, new in (daftar if pasang else list(reversed(daftar))):  # undo in reverse order
        # "new" always contains the installed text, so its presence alone tells the state
        if (new in t) == pasang:
            continue                      # already in the wanted state
        a, b = (old, new) if pasang else (new, old)
        if t.count(a) != 1:
            if not wajib:
                print("  [--] %s: bagian yang dicari tidak ditemukan, dilewati (ubah manual bila perlu)" % nama)
                return
            gagal("%s berbeda dari yang dikenali pemasang (bagian: %s...). Tidak ada yang diubah. Kirim file ini ke Claude." % (nama, a.strip()[:60]))
        t = t.replace(a, b, 1)
    if t == awal:
        ok(nama + (" sudah berisi ERP" if pasang else " sudah seperti semula"))
        return
    if pasang:  # copy of the original, kept outside the public website folder
        cad = os.path.join(data_dir(), "sebelum-erp")
        os.makedirs(cad, exist_ok=True)
        if not os.path.exists(os.path.join(cad, nama)):
            shutil.copy2(f, os.path.join(cad, nama))
    tulis(f, t.replace("\n", "\r\n") if crlf else t)
    ok(("ubah " if pasang else "kembalikan ") + nama)


def data_dir():
    return os.path.abspath(os.environ.get("KB_DATA_DIR") or os.path.join(os.path.dirname(WEB), "kilau-berlian-data"))


print("\nWebsite + ERP Kilau Berlian (satu alamat, satu login)")
print("Folder website: " + WEB + "\n")

if not (os.path.isfile(os.path.join(WEB, "server.py")) and os.path.isfile(os.path.join(WEB, "index.html"))):
    gagal("Jalankan perintah ini di folder website (yang berisi server.py dan index.html).")
if "_sessions" not in baca(os.path.join(WEB, "server.py")):
    gagal("server.py di folder ini bukan server website Kilau Berlian yang dikenali.")

if HAPUS:
    ubah("server.py", SERVER, False)
    ubah("index.html", INDEX, False)
    ubah("nginx.conf", NGINX, False, wajib=False)
    for f in ("erp_kb.py",):
        if os.path.isfile(os.path.join(WEB, f)):
            os.remove(os.path.join(WEB, f)); ok("hapus " + f)
    shutil.rmtree(os.path.join(WEB, "erp-app"), ignore_errors=True); ok("hapus erp-app")
    print("\nSelesai. Website kembali seperti semula.")
    print("Data ERP (%s) TIDAK dihapus." % os.path.join(data_dir(), "erp.sqlite3"))
    sys.exit(0)

# Check every change can be applied before touching anything.
for nama, daftar in (("server.py", SERVER), ("index.html", INDEX)):
    t = baca(os.path.join(WEB, nama)).replace("\r\n", "\n")
    for old, new in daftar:
        if new not in t and t.count(old) != 1:
            gagal("%s berbeda dari yang dikenali pemasang (bagian: %s...). Tidak ada yang diubah. Kirim file ini ke Claude." % (nama, old.strip()[:60]))

shutil.copy2(os.path.join(PAKET, "erp_kb.py"), os.path.join(WEB, "erp_kb.py")); ok("erp_kb.py (server ERP)")
shutil.rmtree(os.path.join(WEB, "erp-app"), ignore_errors=True)
shutil.copytree(os.path.join(PAKET, "erp-app"), os.path.join(WEB, "erp-app")); ok("erp-app (aplikasi ERP)")
ubah("server.py", SERVER, True)
ubah("index.html", INDEX, True)
ubah("nginx.conf", NGINX, True, wajib=False)

# Data from the ERP that ran on Claude: imported once into kilau-berlian-data/erp.sqlite3
sys.path.insert(0, WEB)
import threading
import erp_kb
os.makedirs(data_dir(), exist_ok=True)
erp_kb.init(WEB, data_dir(), {}, threading.Lock())
if os.path.isfile(os.path.join(PAKET, "data", "erp-data.json")):
    print("  [OK] " + erp_kb.impor(os.path.join(PAKET, "data", "erp-data.json"), os.path.join(PAKET, "data", "foto")))
else:
    n = erp_kb._db.execute("SELECT COUNT(*) FROM docs").fetchone()[0]
    print("  [OK] Data ERP yang sudah ada tetap dipakai (%d dokumen)." % n if n else "  [--] ERP mulai kosong.")
print("  [--] Data ERP disimpan di " + os.path.join(data_dir(), "erp.sqlite3"))

print("""
Selesai. Uji alurnya:
  1. Jalankan website:  python server.py
  2. Buka http://localhost:8000/admin        -> form login
  3. Login                                   -> masuk ERP (http://localhost:8000/erp)
  4. Di ERP klik "Kelola Website"            -> editor website terbuka
  5. Di editor klik "Kembali ke ERP"         -> kembali ke ERP
  6. Di ERP klik "Keluar"                    -> kembali ke form login
""")
