# Ikon media sosial di website Kilau Berlian

Fitur ini menambahkan ikon **Facebook, Instagram, Threads, TikTok, dan YouTube**:

- **Di bawah menu atas:** lurus di bawah logo dan nama Kilau Berlian, dengan tulisan "Ikuti kami".
- **Bagian bawah website:** di dekat tombol "Chat WhatsApp".

Pengunjung tinggal klik ikonnya, dan halaman media sosial terbuka di tab baru.

## Pasang (Windows, PowerShell)

1. Hentikan server website dengan `Ctrl + C`.

2. Ekstrak paket ini:

   ```
   Expand-Archive -Path "$HOME\Downloads\pasang-sosmed.zip" -DestinationPath "$HOME\Documents\Project AI" -Force
   ```

3. Masuk ke folder website:

   ```
   cd "$HOME\Documents\Project AI\kilau-berlian-website"
   ```

4. Jalankan pemasang:

   ```
   python "..\pasang-sosmed\pasang_sosmed.py"
   ```

5. Jalankan lagi website:

   ```
   python server.py
   ```

## Mengisi link

1. Login di `/admin`, lalu masuk ke ERP.
2. Klik **Kelola Website**.
3. Isi bagian **Media sosial**. Boleh tempel link lengkap, atau cukup tulis `@namaakun`.
4. Klik **Simpan**.

Ikon hanya muncul untuk akun yang link-nya diisi. Kosongkan kolomnya kalau ingin ikonnya disembunyikan.

Link juga bisa diisi langsung lewat PowerShell, dari folder website:

```
python "..\pasang-sosmed\pasang_sosmed.py" --link fb=https://www.facebook.com/namahalaman ig=@namaakun th=@namaakun tt=@namaakun yt=@namakanal
```

## Melepas lagi

```
python "..\pasang-sosmed\pasang_sosmed.py" --hapus
```
