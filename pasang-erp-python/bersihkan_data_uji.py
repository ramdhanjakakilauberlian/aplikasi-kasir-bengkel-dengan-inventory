#!/usr/bin/env python3
"""
Hapus data uji coba dari ERP Kilau Berlian (database kilau-berlian-data/erp.sqlite3).

Yang dihapus:
  - semua dokumen bertanda uji: 10 WO uji (WO-2612-0001 s/d 0010), 10 pelanggan uji,
    10 kendaraan uji, jurnal uji (invoice, pembayaran, pemakaian sparepart), mutasi stok uji
  - 2 jurnal "data contoh" (saldo awal persediaan contoh dan penghapusannya), yang saling
    menutup bersama jurnal uji. Tanpa keduanya, neraca persediaan kembali nol.

Data asli (WO-2612-0011, WO-2612-0012, pelanggan, kendaraan, supplier, jasa, pengaturan)
tidak disentuh. Nomor WO dan invoice berikutnya tetap melanjutkan (tidak dipakai ulang).
Sebelum menghapus, database dicadangkan ke kilau-berlian-data/cadangan/.

Cara pakai, dari FOLDER WEBSITE:
    python ..\\pasang-erp-python\\bersihkan_data_uji.py --cek   lihat dulu, tanpa menghapus
    python ..\\pasang-erp-python\\bersihkan_data_uji.py         hapus
"""
import json, os, secrets, sqlite3, sys, time
from datetime import datetime

WEB = os.getcwd()
CEK = "--cek" in sys.argv
DATA = os.path.abspath(os.environ.get("KB_DATA_DIR") or os.path.join(os.path.dirname(WEB), "kilau-berlian-data"))
DB = os.path.join(DATA, "erp.sqlite3")
CONTOH_JURNAL = ("Saldo awal persediaan (data contoh)", "Hapus persediaan data contoh")


def gagal(m):
    print("\n  [GAGAL] " + m)
    sys.exit(1)


print("\nBersihkan data uji ERP Kilau Berlian")
print("Database: " + DB + "\n")
if not os.path.isfile(DB):
    gagal("Database ERP tidak ditemukan. Jalankan perintah ini dari folder website (yang berisi server.py).")

db = sqlite3.connect(DB, isolation_level=None)
target = []
for path, data in db.execute("SELECT path, data FROM docs"):
    d = json.loads(data)
    akar = path.split("/")
    if d.get("uji") is True:
        target.append((path, d))
    elif len(akar) == 4 and akar[2] == "jurnal" and d.get("ref") == "CONTOH" and d.get("ket") in CONTOH_JURNAL:
        target.append((path, d))

# Safety: never touch a real work order, even if mis-tagged.
for path, d in target:
    if path.startswith("wo/") and not path.startswith("wo/uji-"):
        gagal("WO %s bertanda uji tetapi bukan WO uji bawaan. Tidak ada yang dihapus; kirim pesan ini ke Claude." % d.get("no"))

if not target:
    print("  [OK] Tidak ada data uji lagi. Database sudah bersih.")
    sys.exit(0)

ringkas = {}
for path, d in target:
    akar = path.split("/")
    jenis = akar[2] if akar[0] == "bulan" else akar[0]
    ringkas[jenis] = ringkas.get(jenis, 0) + 1
nama = {"wo": "work order", "pelanggan": "pelanggan", "kendaraan": "kendaraan", "jurnal": "jurnal", "stok": "mutasi stok"}
for k, n in sorted(ringkas.items()):
    print("  - %-12s %3d" % (nama.get(k, k), n))
print("  - %-12s %3d" % ("TOTAL", len(target)))
print("\n  Work order yang dihapus: " + ", ".join(sorted(d.get("no", "") for p, d in target if p.startswith("wo/"))))

if CEK:
    print("\n  Mode --cek: belum ada yang dihapus. Jalankan tanpa --cek untuk menghapus.")
    sys.exit(0)

# Backup first (consistent copy even while the website is running).
cad = os.path.join(DATA, "cadangan")
os.makedirs(cad, exist_ok=True)
file_cad = os.path.join(cad, "erp-sebelum-hapus-uji-%s.sqlite3" % datetime.now().strftime("%Y%m%d-%H%M%S"))
with sqlite3.connect(file_cad) as dst:
    db.backup(dst)
print("\n  [OK] Cadangan: " + file_cad)

now = time.time()
bulan = datetime.now().strftime("%Y-%m")
db.execute("BEGIN IMMEDIATE")
try:
    for path, _ in target:
        db.execute("DELETE FROM docs WHERE path=?", (path,))
    db.execute("UPDATE meta SET v = v + 1 WHERE k='rev'")
    rev = db.execute("SELECT v FROM meta WHERE k='rev'").fetchone()[0]
    aid = secrets.token_hex(10)
    audit = {"aksi": "Hapus data uji", "detail": "%d dokumen" % len(target), "ref": "", "t": int(now * 1000), "uid": ""}
    db.execute("INSERT INTO docs (path, parent, doc_id, data, rev, updated) VALUES (?,?,?,?,?,?)",
               ("bulan/%s/audit/%s" % (bulan, aid), "bulan/%s/audit" % bulan, aid, json.dumps(audit), rev, now))
    db.execute("COMMIT")
except Exception:
    db.execute("ROLLBACK")
    raise
print("  [OK] %d dokumen uji dihapus. ERP yang sedang terbuka ikut diperbarui dalam beberapa detik." % len(target))
print("\n  Kalau perlu dikembalikan: hentikan server, lalu salin file cadangan di atas menjadi erp.sqlite3.")
