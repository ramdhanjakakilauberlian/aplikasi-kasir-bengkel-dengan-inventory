#!/usr/bin/env python3
"""
Ikon media sosial (Facebook, Instagram, Threads, TikTok, YouTube) untuk website Kilau Berlian.

- Ikon tampil tepat di bawah menu atas, lurus di bawah logo dan nama bengkel ("Ikuti kami"), dan di bagian bawah website.
- Link diisi di editor website: ERP -> Kelola Website -> bagian "Media sosial".
  Ikon hanya muncul untuk akun yang link-nya sudah diisi.

Cara pakai: buka PowerShell di FOLDER WEBSITE (yang berisi server.py), lalu:
    python ..\\pasang-sosmed\\pasang_sosmed.py                       pasang
    python ..\\pasang-sosmed\\pasang_sosmed.py --hapus               lepas lagi
    python ..\\pasang-sosmed\\pasang_sosmed.py --link fb=https://...  ig=@akun ...   isi link langsung
"""
import json, os, re, shutil, sys

WEB = os.getcwd()
HAPUS = "--hapus" in sys.argv
IKON = {"fb":{"p":"M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z","c":"#0866FF"},"ig":{"p":"M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077","c":"#FF0069"},"th":{"p":"M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z","c":"#000000"},"tt":{"p":"M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z","c":"#000000"},"yt":{"p":"M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z","c":"#FF0000"}}

# ---------------------------------------------------------------- server.py: accept and check the links
SERVER = [
    ("def clean_site(d):\n",
     "SOS_HOST = {\"fb\": (\"facebook.com\", \"fb.com\", \"fb.me\"), \"ig\": (\"instagram.com\",), \"th\": (\"threads.net\", \"threads.com\"),\n"
     "            \"tt\": (\"tiktok.com\",), \"yt\": (\"youtube.com\", \"youtu.be\")}\n"
     "SOS_NAMA = {\"fb\": \"Facebook\", \"ig\": \"Instagram\", \"th\": \"Threads\", \"tt\": \"TikTok\", \"yt\": \"YouTube\"}\n\n"
     "def clean_sosmed(v):\n"
     "    \"\"\"Social media links: https only, each on its own network's domain.\"\"\"\n"
     "    v = v if isinstance(v, dict) else {}\n"
     "    out = {}\n"
     "    for k, hosts in SOS_HOST.items():\n"
     "        u = s_(v.get(k), 200, \"Link \" + SOS_NAMA[k])\n"
     "        if not u:\n"
     "            continue\n"
     "        p = urllib.parse.urlsplit(u)\n"
     "        host = (p.hostname or \"\").lower()\n"
     "        if p.scheme != \"https\" or re.search(r\"[\\s\\\"'<>\\\\]\", u) or not any(host == h or host.endswith(\".\" + h) for h in hosts):\n"
     "            raise Bad(\"Link %s tidak valid. Contoh: https://www.%s/namaakun\" % (SOS_NAMA[k], hosts[0]))\n"
     "        out[k] = u\n"
     "    return out\n\n"
     "def clean_site(d):\n"),
    ('        "galeri": galeri,\n',
     '        "galeri": galeri,\n        "sosmed": clean_sosmed(d.get("sosmed")),\n'),
]

# ---------------------------------------------------------------- index.html: icons, editor fields, save
SOS_JS = (
    "\nif(!D.sosmed||typeof D.sosmed!=='object')D.sosmed={};\n"
    "/* Media sosial: ikon tampil hanya untuk link yang diisi */\n"
    "var SOS=[['fb','Facebook','https://www.facebook.com/'],['ig','Instagram','https://www.instagram.com/'],['th','Threads','https://www.threads.com/@'],['tt','TikTok','https://www.tiktok.com/@'],['yt','YouTube','https://www.youtube.com/@']];\n"
    "var SOS_HOST={fb:['facebook.com','fb.com','fb.me'],ig:['instagram.com'],th:['threads.net','threads.com'],tt:['tiktok.com'],yt:['youtube.com','youtu.be']};\n"
    "var SOS_IKON=" + json.dumps({k: v["p"] for k, v in IKON.items()}) + ";\n"
    "var SOS_WARNA=" + json.dumps({k: v["c"] for k, v in IKON.items()}) + ";\n"
    "function okSos(k,u){try{var p=new URL(u),h=p.hostname.toLowerCase();return p.protocol==='https:'&&!/[\\s\"'<>\\\\]/.test(u)&&u.length<=200&&SOS_HOST[k].some(function(d){return h===d||h.slice(-d.length-1)==='.'+d})}catch(e){return false}}\n"
    "function sosHtml(){var s=D.sosmed||{},a=SOS.filter(function(x){return s[x[0]]&&okSos(x[0],s[x[0]])});if(!a.length)return '';\n"
    " return '<div class=\"sosmed\"><span class=\"sosmed-lbl\">'+(LANG==='en'?'Follow us':'Ikuti kami')+'</span>'+a.map(function(x){return '<a class=\"sos\" style=\"--b:'+SOS_WARNA[x[0]]+'\" href=\"'+E(s[x[0]])+'\" target=\"_blank\" rel=\"noopener noreferrer\" title=\"'+x[1]+'\" aria-label=\"'+x[1]+' '+E(D.nama)+'\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"'+SOS_IKON[x[0]]+'\"/></svg></a>'}).join('')+'</div>'}\n"
    "function sosBaca(){var o={};SOS.forEach(function(x){var t=$('a-s'+x[0]).value.trim();if(!t)return;\n"
    " if(t.charAt(0)==='@')t=x[2]+encodeURIComponent(t.slice(1).trim());else{if(!/^https?:\\/\\//i.test(t))t='https://'+t;t=t.replace(/^http:/i,'https:')}\n"
    " if(!okSos(x[0],t))throw new Error('Link '+x[1]+' tidak valid. Tempel alamat halaman '+x[1]+' Anda (contoh: https://www.'+SOS_HOST[x[0]][0]+'/namaakun) atau tulis @namaakun.');o[x[0]]=t});return o}"
)
SOS_CSS = (
    ".sosmed{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-top:22px}"
    ".sosmed-lbl{font:500 .82rem var(--m);color:var(--muted);margin-right:4px}"
    ".sos{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--ink);transition:transform .2s,background .2s,color .2s,border-color .2s}"
    ".sos svg{width:20px;height:20px;fill:currentColor}"
    ".sos:hover,.sos:focus-visible{transform:translateY(-2px);background:var(--b);border-color:var(--b);color:#fff}"
    "footer .sosmed{margin-top:26px}"
    "@media (max-width:520px){.sosmed-lbl{flex-basis:100%;margin:0 0 2px}}"
)
KOP_CSS = (
    ".kop{display:flex;flex-direction:column;align-items:flex-start;gap:6px;margin-right:auto;padding:8px 0}"
    ".kop .brand{margin-right:0}"
    ".kop .sosmed{margin:0;gap:6px}"
    ".kop .sosmed-lbl{display:none}"
    ".kop .sos{width:30px;height:30px}"
    ".kop .sos svg{width:15px;height:15px}"
)
IG = "radial-gradient(circle at 30% 107%,#fdf497 0%,#fdf497 5%,#fd5949 45%,#d6249f 60%,#285aeb 90%)"
WARNA_CSS = (  # each icon in its own brand colours (placed late in the stylesheet so it wins)
    ".sos{background:var(--b);border-color:var(--b);color:#fff;box-shadow:0 2px 8px -3px var(--b)}"
    ".sos[title=Instagram],.sos[title=Instagram]:hover,.sos[title=Instagram]:focus-visible{background:" + IG + ";border-color:transparent;box-shadow:0 2px 8px -3px #d6249f}"
    ".sos[title=Threads],.sos[title=TikTok]{border-color:rgba(255,255,255,.25);box-shadow:0 2px 8px -3px rgba(0,0,0,.5)}"
    ".sos[title=TikTok] svg{filter:drop-shadow(.8px .8px 0 #fe2c55) drop-shadow(-.8px -.8px 0 #25f4ee)}"
    ".sos:hover,.sos:focus-visible{transform:translateY(-2px) scale(1.06);filter:brightness(1.12);color:#fff}"
)
BARIS_CSS = (
    ".hero.ada-sos{padding-top:20px}"
    ".sos-baris{z-index:2;margin-bottom:60px}"
    ".sos-baris .sosmed{margin:0}"
    "@media (max-width:760px){.hero.ada-sos{padding-top:14px}.sos-baris{margin-bottom:36px}"
    ".sos-baris .sosmed-lbl{flex-basis:auto;margin:0 4px 0 0}.sos-baris .sos{width:40px;height:40px}.sos-baris .sos svg{width:18px;height:18px}}"
)
# Earlier placements (under the hero buttons, then inside the top menu bar) are undone first.
LAMA = [("T('ctaSvc')+'</a></div><ul class=\"perks\">'",
         "T('ctaSvc')+'</a></div>'+sosHtml()+'<ul class=\"perks\">'"),
        ("<header><div class=\"wrap bar\"><a class=\"brand\"",
         "<header><div class=\"wrap bar\"><div class=\"kop\"><a class=\"brand\""),
        ("brandName(d.nama)+'</span></a><nav",
         "brandName(d.nama)+'</span></a>'+sosHtml()+'</div><nav"),
        (".hero .wrap{position:relative;z-index:1}",
         ".hero .wrap{position:relative;z-index:1}" + KOP_CSS)]
INDEX = [
    (".cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:32px}",
     ".cta{display:flex;gap:12px;flex-wrap:wrap;margin-top:32px}" + SOS_CSS),
    ("if(D.koordinat===undefined)D.koordinat='-6.472415, 106.8230992';",
     "if(D.koordinat===undefined)D.koordinat='-6.472415, 106.8230992';" + SOS_JS),
    # its own row just below the top menu, lined up under the logo, with "Ikuti kami"
    ("'<section class=\"hero\"><div class=\"sorot\"",
     "'<section class=\"hero'+(sosHtml()?' ada-sos':'')+'\">'+(sosHtml()?'<div class=\"wrap sos-baris\">'+sosHtml()+'</div>':'')+'<div class=\"sorot\""),
    (".brand>span{display:flex;align-items:center}",
     ".brand>span{display:flex;align-items:center}" + WARNA_CSS),
    (".hero .wrap{position:relative;z-index:1}",
     ".hero .wrap{position:relative;z-index:1}" + BARIS_CSS),
    # bottom of the page
    ("T('chat')+'</a></div>'+wmBig(d.nama)",
     "T('chat')+'</a></div>'+sosHtml()+wmBig(d.nama)"),
    # editor fields
    ("fld('a-jam','Jam buka',d.jam,'(contoh: Senin–Sabtu 08.00–17.00)')+'</div>'",
     "fld('a-jam','Jam buka',d.jam,'(contoh: Senin–Sabtu 08.00–17.00)')+'</div>'"
     "+'<h3>Media sosial</h3><p class=\"note\">Tempel link halaman akun Anda, atau cukup tulis @namaakun. Ikon tampil di halaman depan hanya untuk akun yang diisi. Kosongkan untuk menyembunyikan.</p><div class=\"fm\">'"
     "+SOS.map(function(x){return fld('a-s'+x[0],x[1],(D.sosmed||{})[x[0]]||'','(contoh: '+x[2]+'namaakun)')}).join('')+'</div>'"),
    # save
    ("jam:v('a-jam',60),intro:v('a-intro',400),",
     "jam:v('a-jam',60),sosmed:sosBaca(),intro:v('a-intro',400),"),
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


def data_dir():
    return os.path.abspath(os.environ.get("KB_DATA_DIR") or os.path.join(os.path.dirname(WEB), "kilau-berlian-data"))


def rencana(nama, daftar, pasang):
    """New text of the file, or None if already in the wanted state. Checks everything before writing."""
    s = baca(os.path.join(WEB, nama))
    crlf = "\r\n" in s
    t = s.replace("\r\n", "\n")
    awal = t
    if nama == "index.html":
        for old, new in LAMA:  # undo the earlier placement
            t = t.replace(new, old)
    for old, new in daftar:
        if (new in t) == pasang:
            continue
        a, b = (old, new) if pasang else (new, old)
        if t.count(a) != 1:
            gagal("%s berbeda dari yang dikenali (bagian: %s...). Tidak ada yang diubah. Kirim file ini ke Claude." % (nama, a.strip()[:60]))
        t = t.replace(a, b, 1)
    if t == awal:
        return None
    return t.replace("\n", "\r\n") if crlf else t


def isi_link(pasangan):
    """--link fb=... ig=@akun: write the links straight into the website data (index.html)."""
    f = os.path.join(WEB, "index.html")
    html = baca(f)
    m = re.search(r'(<script type="application/json" id="site-data">)([^<]*)(</script>)', html)
    if not m:
        gagal("Data website di index.html tidak ditemukan.")
    d = json.loads(m.group(2))
    sos = d.get("sosmed") if isinstance(d.get("sosmed"), dict) else {}
    awalan = {"fb": "https://www.facebook.com/", "ig": "https://www.instagram.com/", "th": "https://www.threads.com/@",
              "tt": "https://www.tiktok.com/@", "yt": "https://www.youtube.com/@"}
    for p in pasangan:
        k, _, u = p.partition("=")
        k, u = k.strip().lower(), u.strip()
        if k not in awalan:
            gagal("Kode tidak dikenal: %s (pakai fb, ig, th, tt, yt)" % k)
        if not u:
            sos.pop(k, None)
            continue
        if u.startswith("@"):
            u = awalan[k] + u[1:]
        elif not re.match(r"^https?://", u, re.I):
            u = "https://" + u
        sos[k] = re.sub(r"^http:", "https:", u, flags=re.I)
    d["sosmed"] = sos
    sys.path.insert(0, WEB)
    import server  # the website's own checks, so the editor accepts the same data later
    try:
        d = server.clean_site(d)
    except server.Bad as e:
        gagal(str(e))
    server.write_site(d)  # also keeps a backup of index.html in kilau-berlian-data/backups
    ok("link media sosial tersimpan: " + ", ".join("%s=%s" % kv for kv in d["sosmed"].items()))


print("\nMedia sosial di website Kilau Berlian")
print("Folder website: " + WEB + "\n")
if not (os.path.isfile(os.path.join(WEB, "server.py")) and os.path.isfile(os.path.join(WEB, "index.html"))):
    gagal("Jalankan perintah ini di folder website (yang berisi server.py dan index.html).")

if "--link" in sys.argv:
    if "clean_sosmed" not in baca(os.path.join(WEB, "server.py")):
        gagal("Pasang dulu ikon media sosialnya (jalankan perintah ini tanpa --link).")
    isi_link(sys.argv[sys.argv.index("--link") + 1:])
    print("\nSelesai. Muat ulang halaman website untuk melihat ikonnya.")
    sys.exit(0)

baru = {n: rencana(n, l, not HAPUS) for n, l in (("server.py", SERVER), ("index.html", INDEX))}
for nama, t in baru.items():
    if t is None:
        ok(nama + (" sudah seperti semula" if HAPUS else " sudah berisi media sosial"))
        continue
    if not HAPUS:
        cad = os.path.join(data_dir(), "sebelum-sosmed")
        os.makedirs(cad, exist_ok=True)
        if not os.path.exists(os.path.join(cad, nama)):
            shutil.copy2(os.path.join(WEB, nama), os.path.join(cad, nama))
    tulis(os.path.join(WEB, nama), t)
    ok(("kembalikan " if HAPUS else "ubah ") + nama)

if HAPUS:
    print("\nSelesai. Ikon media sosial dilepas. (Link yang pernah diisi tetap tersimpan di data website.)")
else:
    print("""
Selesai. Jalankan ulang website (Ctrl+C lalu: python server.py), lalu isi link-nya:
  ERP -> Kelola Website -> bagian "Media sosial" -> isi link -> Simpan.
""")
