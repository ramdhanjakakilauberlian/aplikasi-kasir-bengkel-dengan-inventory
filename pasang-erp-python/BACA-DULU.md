# Website + ERP Kilau Berlian: satu alamat, satu login

Setelah dipasang:

| Alamat | Isi |
|---|---|
| `kilauberlian.com` | Website untuk pengunjung (tidak berubah) |
| `kilauberlian.com/admin` | Form login (akun admin website yang sudah ada) |
| `kilauberlian.com/erp` | ERP bengkel, terbuka setelah login |

Alurnya:
1. Buka `/admin` lalu login.
2. Kalau login benar, Abang langsung masuk ke ERP.
3. Di ERP, tombol **Kelola Website** membuka editor website.
4. Di editor, tombol **Kembali ke ERP** membawa Abang kembali ke ERP.
5. Tombol **Keluar** di ERP (atau **Kunci** di editor) mengeluarkan Abang dari keduanya.

Editor website tidak bisa dibuka langsung. Jalannya harus lewat ERP dulu.

Data ERP yang lama (12 WO, 12 pelanggan, 246 jasa, jurnal, stok, dan 4 foto) ikut dipindahkan otomatis.

---

## Pasang di komputer (Windows)

Buka **PowerShell**, lalu jalankan perintah di bawah satu per satu.

**1. Hentikan dulu server website** yang sedang jalan: klik jendela PowerShell-nya, lalu tekan `Ctrl + C`.

**2. Ekstrak paket ke folder Project AI.** Perintah ini menganggap file zip ada di folder Downloads:

```
Expand-Archive -Path "$HOME\Downloads\pasang-erp-python.zip" -DestinationPath "$HOME\Documents\Project AI" -Force
```

Hasilnya: `Documents\Project AI\pasang-erp-python\`, bersebelahan dengan folder `kilau-berlian-website`.

**3. Masuk ke folder website:**

```
cd "$HOME\Documents\Project AI\kilau-berlian-website"
```

**4. Jalankan pemasang:**

```
python "..\pasang-erp-python\pasang_erp.py"
```

Semua baris harus diawali `[OK]`.

**5. Jalankan lagi websitenya:**

```
python server.py
```

**6. Buka di browser:** http://localhost:8000/admin, lalu login dengan username dan password admin website yang biasa.

> Pemasang aman dijalankan berulang kali. Data ERP yang sudah ada tidak akan pernah ditimpa.

## Apa saja yang diubah

- **Ditambahkan ke folder website:**
  - `erp_kb.py` (server ERP)
  - folder `erp-app` (aplikasi ERP)
- **Diubah sedikit:**
  - `server.py` (4 baris)
  - `index.html` (alur login dan tombol "Kembali ke ERP")
  - `nginx.conf` (aturan untuk `/erp`, `/kelola-website`, `/antri`, dan `/pantau`)
- **Salinan asli ketiga file itu** disimpan di `kilau-berlian-data\sebelum-erp\`.
- **Data ERP** disimpan di `kilau-berlian-data\erp.sqlite3`, dan fotonya di `kilau-berlian-data\erp-foto\`.
  - Folder `kilau-berlian-data` ini berada di luar folder website, jadi tidak bisa dibuka pengunjung.
  - **Cadangkan folder ini secara rutin.**

## Melepas lagi (kalau perlu)

Dari folder website, jalankan:

```
python "..\pasang-erp-python\pasang_erp.py" --hapus
```

Website kembali persis seperti semula. Data ERP tidak ikut dihapus.

## Fitur AI di ERP (opsional)

Fitur AI dipakai untuk mengisi nama & alamat dari foto KTP di halaman antrian (tanpa NIK), membaca foto STNK di form **Kendaraan masuk** (merk, tipe, tahun, warna, no. rangka,
no. mesin terisi otomatis) dan menyusun estimasi dari foto. Selama AI belum aktif, form menampilkan tulisan
"Fitur AI belum aktif di server". Cara mengaktifkannya:

1. Pasang pustakanya:

   ```
   pip install anthropic
   ```

2. Buat kunci API di Claude Console (platform.claude.com, menu API keys), lalu simpan permanen di komputer ini.
   Ketik sendiri, jangan dibagikan ke siapa pun:

   ```
   setx ANTHROPIC_API_KEY "kunci-anda"
   ```

   Tutup PowerShell, lalu buka PowerShell baru (kunci baru terbaca di jendela baru).

3. Jalankan lagi:

   ```
   python server.py
   ```

Tanpa langkah ini ERP tetap berjalan normal. Hanya tombol AI-nya yang tidak aktif.

## Di VPS (kilauberlian.com)

Ikuti README website seperti biasa, lalu sesuaikan langkah-langkah ini:

1. **Unggah folder website** yang sudah dipasang ERP. Ikutkan `erp_kb.py` dan `erp-app`.
2. **Pindahkan data ERP:** salin `kilau-berlian-data\erp.sqlite3` dan folder `erp-foto` ke `/var/www/kilau-berlian-data/`. Setelah itu:

   ```
   sudo chown -R www-data:www-data /var/www/kilau-berlian-data
   ```

3. **Pasang nginx.** File `nginx.conf` sudah berisi aturan untuk `/erp`, `/kelola-website`, `/antri`, dan `/pantau`. Salin ulang file itu ke nginx seperti di README, lalu jalankan:

   ```
   sudo nginx -t && sudo systemctl reload nginx
   ```

4. **Jalankan ulang server:**

   ```
   sudo systemctl restart kilau-berlian
   ```

5. **Untuk AI (opsional):** pasang dengan `sudo pip3 install anthropic`. Lalu jalankan `sudo systemctl edit kilau-berlian` dan tambahkan:

   ```
   [Service]
   Environment=ANTHROPIC_API_KEY=kunci-anda
   ```

6. **Wajib HTTPS (certbot)**, supaya password dan data bengkel terkirim terenkripsi.

## Menghapus data uji coba

Data uji (WO-2612-0001 s/d 0010 beserta pelanggan, kendaraan, jurnal, dan stok ujinya) bisa dihapus dari folder website:

```
python "..\pasang-erp-python\bersihkan_data_uji.py" --cek
python "..\pasang-erp-python\bersihkan_data_uji.py"
```

Perintah pertama hanya menampilkan apa yang akan dihapus. Database dicadangkan otomatis ke `kilau-berlian-data\cadangan\` sebelum menghapus.

## Antrian pelanggan lewat QR

Pelanggan yang datang scan poster QR, lalu terbuka halaman `kilauberlian.com/antri` (tanpa login).
Di situ mereka isi nama, No. HP, alamat, nomor polisi, mobil, keperluan, dan keluhan, lalu langsung dapat nomor antrian
(A-001, A-002, ... mulai lagi dari A-001 setiap hari). Halaman itu memberi tahu otomatis saat nomornya dipanggil.

**Foto KTP & Foto STNK (isi cepat, dilakukan pelanggan sendiri):** kalau Fitur AI aktif, form antrian menampilkan
tombol **Foto KTP** dan **Foto STNK**. Admin tidak perlu memegang atau memfoto dokumen pelanggan.
- KTP mengisi nama dan alamat.
- STNK mengisi nomor polisi, merk, tipe, tahun, warna, no. rangka, dan no. mesin. Data ini ikut tersimpan
  ke data kendaraan saat nomor antrian diambil, dan otomatis terisi di "Terima & buat WO".
- Untuk mobil yang sudah terdaftar, data STNK hanya mengisi kolom yang masih kosong; data lama tidak ditimpa.
- Kalau nomor polisi yang diketik berbeda dengan STNK, pelanggan diberi peringatan.
- Nama dan alamat pemilik yang tertulis di STNK tidak dipakai (identitas diambil dari KTP / isian pelanggan).
- Pelanggan tinggal mengisi No. HP dan keluhan.
- **NIK tidak pernah disimpan.** AI diminta hanya menyalin nama dan alamat, dan server tetap membuang NIK
  (label maupun deretan angkanya) sebelum apa pun dikirim balik atau disimpan.
- Foto KTP dan STNK hanya diproses sesaat di memori, tidak disimpan ke disk dan tidak dicatat di log.
- Dibatasi 8 foto per 10 menit per pengunjung dan 500 foto per hari, supaya tagihan AI aman.
- Tanpa Fitur AI, tombolnya tidak muncul dan pelanggan mengisi manual seperti biasa.

**Pelanggan lama cukup foto KTP.** Nama di KTP dicocokkan dengan data pelanggan (huruf besar/kecil dan tanda baca
diabaikan; kalau ada nama kembar, alamat yang menentukan). Bila cocok, muncul "Selamat datang kembali" beserta
daftar mobilnya; pelanggan tinggal memilih mobil (otomatis terpilih kalau hanya satu) dan mengisi keluhan.
No. HP boleh dikosongkan: nomor yang terdaftar dipakai. Nomor lengkap tidak pernah ditampilkan, hanya disamarkan.
Pilih "Mobil lain" untuk mobil yang belum terdaftar: mobil itu ditambahkan ke pelanggan yang sama.

**Mobil baru wajib foto STNK.** Selama Fitur AI aktif, server menolak mobil yang belum terdaftar tanpa data STNK.
Pelanggan yang tidak membawa STNK bisa menekan "Tidak membawa STNK?"; antriannya diberi tanda
"Mobil baru, STNK belum difoto" supaya petugas memintanya saat dipanggil.

**Estimasi body & cat mandiri.** Kalau Keperluan = "Body repair & cat" (atau halaman dibuka dengan
`/antri?estimasi=1`), pelanggan bisa memotret sampai 6 foto kerusakan lalu menekan **Hitung estimasi**.
- Harga jasa diambil dari **katalog jasa Body & Cat** Anda (menu Katalog Jasa); AI hanya memilih pekerjaan dan
  jumlah panelnya. Hanya part yang perlu diganti yang harganya diperkirakan AI.
- Hasil ditampilkan sebagai rentang (−10% s.d. +25%, dibulatkan Rp 50.000) dengan catatan bahwa harga akhir
  ditentukan setelah dicek estimator.
- Estimasi dan fotonya ikut tersimpan di antrian. Saat "Terima & buat WO", ringkasannya masuk ke keluhan WO dan
  fotonya menjadi foto kondisi masuk, sehingga bisa langsung dipakai Asisten estimasi AI di WO.
- Dibatasi 3 estimasi per 10 menit per pengunjung dan 150 per hari.

Data pelanggan tercatat otomatis, dengan **nomor polisi (unit) sebagai patokan**:
- **Unit sudah terdaftar** → pelanggan lama. Tidak ada data baru. Kalau yang membawa orang lain (No. HP beda),
  data pemilik tidak diubah; antrian ditandai "dibawa orang lain" dan nama pembawanya dicatat di keluhan WO.
- **Unit baru, No. HP sudah ada** → unit ditambahkan ke pelanggan yang sama (mobil kedua).
- **Unit baru, No. HP baru** → pelanggan baru dan unit baru dibuat (bertanda `sumber: antrian`).
- Penulisan nomor polisi tidak berpengaruh: `B3956EWV` dan `B 3956 EWV` dianggap unit yang sama.

Di ERP, menu **Antrian**:
- **Panggil berikutnya**: nomor terkecil yang menunggu dipanggil, HP pelanggan langsung menampilkan "Giliran Anda".
- **Terima & buat WO**: form "Kendaraan masuk" terbuka dengan data pelanggan sudah terisi. Setelah disimpan, antrian tercatat jadi WO.
- **Data pelanggan**: membuka menu Pelanggan, langsung tersaring ke unit itu.
- **Kembalikan** / **Batal**, tombol **WA** untuk memanggil lewat WhatsApp.
- **Tutup antrian online** (manajer): pelanggan yang scan diminta langsung ke meja service advisor.
- **Unduh poster QR**: poster A4 siap cetak. Versi PDF ada di folder `poster-antrian` di repo.

Pengaman: satu mobil hanya dapat satu nomor aktif per hari, maksimal 10 permintaan per 10 menit dari satu jaringan,
dan halaman status hanya menampilkan data tiket milik pelanggan itu sendiri.

**Penting:** QR mengarah ke `https://kilauberlian.com/antri`, jadi baru berfungsi setelah website versi ini
berjalan di kilauberlian.com (lihat bagian "Di VPS"). Saat uji coba di komputer, buka `http://localhost:8000/antri`.

## Halaman pantau pengerjaan untuk pelanggan

Setiap WO punya halaman sendiri yang bisa dibuka pelanggan dari HP tanpa login, misalnya
`kilauberlian.com/pantau/6d92...`. Link-nya acak dan panjang (32 karakter), jadi tidak bisa ditebak orang lain.

**Yang dilihat pelanggan:**
- status sekarang dalam satu kalimat ("Menunggu giliran dikerjakan", "Sedang dikerjakan: body repair & cat", "Selesai, siap diambil")
- **perkiraan selesai**: hari & jam, dan tanda 🌙 **mobil menginap** bila pekerjaan melewati jam tutup
- **yang sedang ditunggu**: sparepart yang sedang dipesan (dengan perkiraan tiba), persetujuan estimasi/asuransi, atau kendala yang diisi admin
- 6 tahap pengerjaan dengan jamnya, daftar pekerjaan, status tiap sparepart, foto sebelum/proses/sesudah
- total estimasi, atau tagihan dan sisa bayar setelah invoice dibuat
- tombol chat WhatsApp dan telepon bengkel

Yang **tidak pernah** ditampilkan: harga modal, harga per item, No. HP, alamat, nama lengkap pemilik, catatan internal.
Halaman otomatis kedaluwarsa 30 hari setelah mobil diambil (7 hari bila WO dibatalkan).

**Cara pakai di ERP** (buka WO → tab Ringkasan → panel "Halaman pantau pelanggan"):
- **Kirim link ke pelanggan**: membuka WhatsApp ke nomor pelanggan dengan link sudah terisi. Pelanggan yang datang lewat
  antrian QR juga otomatis melihat tombol "Pantau pengerjaan mobil Anda" di HP-nya begitu antriannya dijadikan WO.
- **Janji selesai** (boleh kosong): bila diisi, waktu ini yang tampil ke pelanggan. Bila kosong, dihitung otomatis dari
  jam kerja jasa di WO dan jam buka bengkel (Pengaturan → Bengkel → Jam buka / Jam tutup, bawaan 08.00–17.00, Minggu libur).
- **Kendala** dan **Pesan untuk pelanggan** (boleh kosong): ada tombol pilihan cepat, mis. "Menunggu sparepart dari supplier".
- Sparepart yang stoknya kurang tampil otomatis sebagai kendala; bila ada PO yang memuat barang itu, perkiraan tibanya
  dihitung dari tanggal PO + lead time supplier. Setelah barang diterima, kendala hilang sendiri.
- WO lama yang belum punya link: tekan **Buat link pantau**.
- Pesan WA "kendaraan siap diambil" kini ikut menyertakan link ini.

Sama seperti antrian, link ini baru bisa dibuka pelanggan setelah website versi ini berjalan di kilauberlian.com.

