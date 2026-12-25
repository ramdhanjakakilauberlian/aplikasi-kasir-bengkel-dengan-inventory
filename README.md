# Aplikasi Kasir Bengkel dengan Inventory: Kilau Berlian

ERP untuk bengkel mobil dan body repair **Kilau Berlian**. Isinya mencakup:

- work order, estimasi, dan papan produksi
- pelanggan dan kendaraan
- inventori dengan kode barang otomatis dan scan part number
- katalog jasa, keuangan, pajak, dan laporan
- nota dan kwitansi lewat WhatsApp

Repo ini juga berisi paket untuk menyatukan ERP dengan website kilauberlian.com. Hasilnya satu alamat dan satu login: `/admin` lalu `/erp`, lalu **Kelola Website**.

## Isi repo

| Folder | Isi |
|---|---|
| `sistem-bengkel/` | Kode aplikasi ERP (React 18 + htm, tanpa build step). `index.html` + `js/` + `img/`, plus `antri.html` (halaman antrian pelanggan) |
| `poster-antrian/` | Poster QR antrian (PNG dan PDF, A4) dan skrip pembuatnya |
| `pasang-erp-python/` | Pemasang ERP ke website Python (`server.py`). **Ini yang dipakai sekarang.** Baca `pasang-erp-python/BACA-DULU.md` |
| `pasang-sosmed/` | Ikon Facebook, Instagram, Threads, TikTok, dan YouTube untuk website. Baca `pasang-sosmed/BACA-DULU.md` |
| `pasang-erp/` | Versi pemasang untuk website Laravel + Filament (tidak dipakai, disimpan sebagai cadangan) |
| `kasir-kilo-belian/` | Versi awal aplikasi kasir (satu file) |
| `panduan/` | Panduan pengguna (PDF), screenshot panduan, dan contoh tampilan ikon media sosial |
| `tombol-masuk-sistem.html` | Contoh tombol "Masuk sistem" untuk website |

## Membuat folder `erp-app`

Pemasang ERP membutuhkan folder `erp-app/`. Folder ini adalah hasil build dari `sistem-bengkel/`, jadi tidak disimpan di repo. Untuk membuatnya, perlu Node.js dan npm:

```
./bangun.sh
```

Hasilnya ada di `pasang-erp/erp-app/` dan `pasang-erp-python/erp-app/`.

## Yang sengaja tidak disimpan di repo

Repo ini publik, jadi beberapa file sengaja tidak disimpan:

- **Data pelanggan:** `data/erp-data.json` dan foto kendaraan, yaitu data hasil pindahan dari ERP lama. Tanpa file ini, pemasang tetap jalan dan ERP mulai kosong.
- **Database dan rahasia:** `erp.sqlite3`, akun admin, `.env`, dan kunci API.
- **File zip dan hasil build.**

Semuanya dicegah masuk lewat `.gitignore`.
