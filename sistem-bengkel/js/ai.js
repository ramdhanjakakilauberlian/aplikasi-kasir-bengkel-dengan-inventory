/* AI assistants: they only propose; a person reviews and applies. Every run is logged. */
(function(){
"use strict";
const AI = KB.ai = {};
AI.ok = () => !!KB.cap.sample;
AI.photos = () => !!(KB.cap.sample && KB.get().aiImages);

AI.errMsg = e => {
  const c = e && e.code;
  if (c === "not_granted") return "Izin memakai AI belum diberikan di halaman ini.";
  if (c === "rate_limited") return "Batas pemakaian AI tercapai. Coba lagi beberapa saat lagi.";
  if (c === "images_unavailable" || c === "image_rejected") return "Foto tidak bisa dikirim ke AI dari tampilan ini.";
  if (c === "prompt_too_large") return "Data terlalu banyak untuk dianalisis sekaligus. Kurangi jumlah foto.";
  if (c === "invalid_json") return "Jawaban AI tidak terbaca. Coba sekali lagi.";
  return "AI tidak bisa dihubungi sekarang. Coba lagi nanti.";
};

AI.log = (fitur, ref, ringkas, hasil, keputusan) => {
  const t = Date.now();
  KB.db().collection("bulan/" + KB.mkey(t) + "/ai").doc().set({ t, uid: (KB.get().me || {}).id || "", fitur, ref: ref || "", ringkas: String(ringkas || "").slice(0, 2000), hasil: JSON.stringify(hasil || "").slice(0, 20000), keputusan: keputusan || "diusulkan" }).catch(e => console.warn("ai log", e));
};

/* 1. Damage estimate from photos + complaint */
AI.estimasi = async (wo, photoIds) => {
  const s = KB.get(), k = KB.kendaraanOf(wo);
  const blobs = [];
  if (photoIds && photoIds.length && AI.photos()) for (const id of photoIds.slice(0, 6)) { try { blobs.push(await KB.fetchBlob(id)); } catch (e) { console.warn(e); } }
  const jasa = s.jasa.slice(0, 600).map(j => ({ id: j.id, nama: j.nama, kategori: j.kategori || "", jam: j.jam || 0, harga: j.harga || 0 }));
  const part = s.barang.slice(0, 220).map(b => ({ id: b.id, nama: b.nama, kode: b.kode, satuan: b.satuan, harga: b.hargaJual || 0, stok: b.stok || 0 }));
  const prompt = `Kamu membantu estimator bengkel mobil & body repair di Indonesia membuat estimasi awal.
Kendaraan: ${[k.merk, k.tipe, k.tahun, k.warna].filter(Boolean).join(" ") || "tidak diketahui"}.
Keluhan pelanggan: ${wo.keluhan || "(tidak ada)"}.
${blobs.length ? `Terlampir ${blobs.length} foto kondisi kendaraan saat masuk. Kenali panel yang rusak dan jenis kerusakannya (penyok, baret, retak, pecah, karat) serta tingkatnya (ringan/sedang/berat).` : "Tidak ada foto; susun usulan dari keluhan saja."}

Katalog jasa bengkel (pakai id-nya bila cocok):
${JSON.stringify(jasa)}

Katalog sparepart/bahan (pakai id-nya bila cocok, jangan mengarang id):
${JSON.stringify(part)}

Jawab HANYA JSON dengan bentuk:
{"temuan":[{"panel":"","kerusakan":"","tingkat":"ringan|sedang|berat"}],
 "usulan":[{"tipe":"jasa|part|manual","refId":"id dari katalog atau null","nama":"","qty":1,"harga":0,"jam":0,"alasan":"singkat"}],
 "catatan":"hal yang perlu dicek estimator secara langsung"}
Aturan: pakai harga dari katalog bila ada refId; untuk item di luar katalog pakai tipe "manual" dengan perkiraan harga pasar Indonesia (rupiah, bilangan bulat). Jangan melebih-lebihkan; bila ragu, masukkan ke catatan.`;
  const out = await KB.cap.sample.json(prompt, { images: blobs.length ? blobs : undefined, modelTier: "complex", cache: false });
  AI.log("Estimasi dari foto", wo.no, (wo.keluhan || "") + " | foto: " + blobs.length, out);
  // sanitize
  const ids = { jasa: new Set(s.jasa.map(j => j.id)), part: new Set(s.barang.map(b => b.id)) };
  out.usulan = (Array.isArray(out.usulan) ? out.usulan : []).map(u => {
    let tipe = ["jasa", "part", "manual"].includes(u.tipe) ? u.tipe : "manual";
    let refId = u.refId && ids[tipe] && ids[tipe].has(u.refId) ? u.refId : null;
    if (tipe !== "manual" && !refId) tipe = "manual";
    const src = tipe === "jasa" ? s.jasa.find(j => j.id === refId) : tipe === "part" ? s.barang.find(b => b.id === refId) : null;
    return { tipe, refId, nama: String(src ? src.nama : (u.nama || "Item")).slice(0, 120), qty: Math.max(0.01, +u.qty || 1),
      harga: src ? (tipe === "part" ? src.hargaJual || 0 : src.harga || 0) : Math.max(0, Math.round(+u.harga || 0)),
      jam: tipe === "part" ? 0 : (src ? src.jam || 0 : Math.max(0, +u.jam || 0)), alasan: String(u.alasan || "").slice(0, 200), pilih: true };
  });
  out.temuan = Array.isArray(out.temuan) ? out.temuan.slice(0, 30) : [];
  out.catatan = String(out.catatan || "");
  return out;
};

/* 2. Read STNK / insurance card photo */
AI.stnk = async blob => {
  const out = await KB.cap.sample.json(`Foto terlampir adalah STNK kendaraan Indonesia (atau kartu asuransi kendaraan). Salin datanya persis seperti tertulis.
Petunjuk kolom STNK:
- nopol: "Nomor Registrasi", contoh "B 1234 ABC" (pakai spasi).
- merk: "Merk"; tipe: "Type"/"Tipe".
- tahun: "Tahun Pembuatan" (4 angka). BUKAN "Tahun Registrasi".
- warna: "Warna" kendaraan. BUKAN "Warna TNKB" (warna pelat, misalnya HITAM/PUTIH/KUNING).
- noRangka: "No. Rangka/NIK/VIN" (biasanya 17 karakter). noMesin: "No. Mesin".
- namaPemilik dan alamat: "Nama Pemilik" dan "Alamat".
Jawab HANYA JSON: {"nopol":"","namaPemilik":"","alamat":"","merk":"","tipe":"","tahun":"","warna":"","noRangka":"","noMesin":"","berlakuSampai":"","asuransi":"","noPolis":""}
Kosongkan field yang tidak terbaca. Jangan menebak.`, { images: [blob], modelTier: "default", cache: false });
  AI.log("Baca STNK/kartu asuransi", "", "foto dokumen (tidak disimpan)", out);
  const s = v => String(v || "").trim();
  const tahun = (/(19|20)\d{2}/.exec(s(out.tahun)) || [""])[0];
  const kode = v => s(v).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return { nopol: s(out.nopol).toUpperCase().replace(/\s+/g, " "), namaPemilik: s(out.namaPemilik), alamat: s(out.alamat), merk: s(out.merk), tipe: s(out.tipe), tahun, warna: s(out.warna).toUpperCase(), noRangka: kode(out.noRangka), noMesin: kode(out.noMesin), noPolis: s(out.noPolis), asuransi: s(out.asuransi) };
};

/* 3. Management Q&A over aggregated data */
AI.tanya = async (pertanyaan, konteks, onText) => {
  const r = await KB.cap.sample([{ role: "user", content: `Kamu asisten data untuk pemilik bengkel mobil & body repair. Jawab dalam bahasa Indonesia yang singkat dan jelas, sebutkan angka dengan format rupiah. Hanya pakai data di bawah; bila data tidak cukup, katakan apa yang kurang. Jangan memberi nasihat pajak yang pasti; sarankan cek ke konsultan bila menyangkut pajak.

DATA (JSON, ringkasan per bulan dan per kategori):
${JSON.stringify(konteks)}

PERTANYAAN: ${pertanyaan}` }], { onText: onText ? u => onText(u.text) : undefined, modelTier: "default", cache: false });
  AI.log("Tanya data", "", pertanyaan, r.text);
  return r.text;
};
})();
