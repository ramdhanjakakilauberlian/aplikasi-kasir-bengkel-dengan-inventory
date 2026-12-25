# Website + ERP Kilau Berlian: satu alamat, satu login

Setelah paket ini dipasang, ERP tidak lagi berjalan di Claude. ERP menjadi bagian dari website Abang sendiri:

| Alamat | Isi |
|---|---|
| `kilauberlian.com/` | Website company profile (tidak berubah) |
| `kilauberlian.com/admin` | Form login. Login benar langsung masuk ke ERP |
| `kilauberlian.com/erp` | Aplikasi ERP bengkel |
| Tombol **Kelola Website** di ERP | Membuka backend website (`/admin`) |
| Menu **Kembali ke ERP** di backend | Kembali ke ERP |
| Tombol **Keluar** di ERP | Keluar dari ERP dan backend sekaligus |

Aturan yang dijaga:

- Belum login: `/erp`, `/admin` dan `/kelola-website` semuanya menampilkan form login.
- Sudah login lalu mengetik `/admin` langsung: Abang dibawa ke ERP dulu. Backend hanya terbuka lewat tombol Kelola Website.
- Hanya satu login, yaitu akun admin website yang sudah ada. Password tidak diubah sama sekali.

## Isi paket

- `pasang-erp.php`: pemasang otomatis
- `erp-app/`: aplikasi ERP (React sudah disertakan, tidak bergantung pada Claude)
- `stub/`: kode Laravel (controller, middleware, tabel database, perintah impor)
- `data/`: data ERP Abang per 24 Desember 2026 (389 data dan 4 foto WO-2612-0012) untuk dipindahkan

## Cara pasang (di komputer, localhost:8000)

1. Ekstrak `pasang-erp.zip`, misalnya ke `C:\pasang-erp`.
2. Buka terminal di **folder proyek Laravel website** (folder yang berisi file `artisan`).
3. Jalankan (ganti alamatnya dengan lokasi ekstrak Abang):

   ```
   php C:\pasang-erp\pasang-erp.php
   ```

4. Jalankan website seperti biasa: `php artisan serve`
5. Uji alurnya:
   1. Buka `http://localhost:8000/admin`. Form login muncul.
   2. Login. Abang langsung masuk ERP di `http://localhost:8000/erp`, dan data lama sudah ada.
   3. Klik **Kelola Website**. Backend website terbuka.
   4. Klik **Kembali ke ERP**, lalu **Keluar**. Abang kembali ke form login.

Pemasang ini:
- membuat 3 tabel baru (`erp_docs`, `erp_leases`, `erp_meta`) di database website;
- mengimpor data ERP;
- menyimpan foto di `storage/app/erp-foto`.

Tabel dan data website yang sudah ada tidak disentuh.

Pemasang aman dijalankan berulang, misalnya untuk pembaruan. Data ERP yang sudah ada di database **tidak pernah ditimpa**.

## Pasang di hosting (kilauberlian.com)

Langkahnya sama:

1. Unggah folder `pasang-erp` ke server.
2. Lewat SSH atau Terminal di cPanel, masuk ke folder proyek Laravel.
3. Jalankan `php /lokasi/pasang-erp/pasang-erp.php`.

Setelah itu ERP ada di `https://kilauberlian.com/erp`.

## Pengaturan (file `.env`)

| Baris | Arti |
|---|---|
| `ERP_PATH=erp` | Alamat ERP (`/erp`) |
| `ERP_PANEL=admin` | Panel Filament yang memakai form login |
| `ERP_MANAJER=` | Kosong berarti semua admin adalah **manajer**. Isi email (dipisah koma) bila ingin hanya orang tertentu yang manajer, misalnya `ERP_MANAJER=pemilik@kilauberlian.com`. Akun lain menjadi **staf**: tidak bisa mengubah pengaturan, katalog jasa, kunci periode, atau membuka backend website |

Setelah mengubah `.env`, jalankan `php artisan config:clear`.

## Fitur AI (pilihan)

Fitur AI mencakup estimasi dari foto, baca STNK, dan tanya data. Fitur ini butuh akun Claude API dan tidak aktif sebelum langkah di bawah dijalankan. Selama belum aktif, tombol AI tersembunyi. Fitur lain tetap jalan normal.

1. Di folder proyek: `composer require anthropic-ai/sdk guzzlehttp/guzzle`
2. Buat API key di https://platform.claude.com, lalu tambahkan di `.env`: `ANTHROPIC_API_KEY=...` (ketik sendiri, jangan dibagikan ke siapa pun)
3. `php artisan config:clear`

Model yang dipakai adalah Claude Opus 5.6 (`ERP_AI_MODEL`). Biaya dihitung per pemakaian di akun Claude API Abang.

## Melepas

```
php C:\pasang-erp\pasang-erp.php --hapus
```

Login website kembali seperti semula. Data ERP di database **tidak dihapus**.

## Catatan

- Data yang diimpor adalah data per hari paket ini dibuat. Setelah memasang, gunakan ERP di `/erp` saja. ERP lama di Claude tetap ada sebagai cadangan, tetapi datanya tidak tersambung lagi.
- Bila ada pesan `[GAGAL]`, salin seluruh tulisan di terminal dan kirim ke Claude.
