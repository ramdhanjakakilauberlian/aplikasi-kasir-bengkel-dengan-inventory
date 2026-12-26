/* Work Order: the backbone. List, intake wizard, detail with guided next step, production board. */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect, useMemo, useRef } = React;

KB.kendLabel = k => [k.merk, k.tipe, k.tahun].filter(Boolean).join(" ") || "Kendaraan";
KB.pembayarLabel = wo => { const p = wo.pembayar || {}; if (p.jenis === "pribadi" || !p.jenis) return "Pribadi"; const m = KB.mitraOf(p.mitraId); const n = m ? m.nama : ""; if (p.jenis === "asuransi") return /asuransi/i.test(n) ? n : "Asuransi " + n; return n || "Korporat"; };
const normNopol = v => String(v || "").toUpperCase().replace(/\s+/g, "");

/* ---------- printable texts ---------- */
let W = 42;
const lr = (l, r) => { l = String(l); r = String(r); const sp = W - l.length - r.length; return sp >= 1 ? l + " ".repeat(sp) + r : l + "\n" + " ".repeat(Math.max(0, W - r.length)) + r; };
const ctr = s => { s = String(s); return s.length >= W ? s : " ".repeat(Math.floor((W - s.length) / 2)) + s; };
const wrap = s => { const out = []; let cur = ""; String(s || "").split(/\s+/).forEach(w => { if ((cur + " " + w).trim().length > W) { if (cur) out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }); if (cur) out.push(cur); return out; };
const hr = () => "-".repeat(W);
/* Render any document at a given column width (58mm printer = 32, 80mm = 48) */
KB.docAt = (cols, fn, ...args) => { const old = W; W = cols; try { return fn(...args); } finally { W = old; } };
function head(L, judul) {
  const c = KB.get().cfg;
  L.push(ctr((c.nama || "Bengkel Kilau Berlian").toUpperCase()));
  wrap(c.alamat).forEach(x => L.push(ctr(x)));
  const web = c.web === undefined ? KB.WEB : c.web; if (web) L.push(ctr(web));
  if (c.telp) L.push(ctr("Telp/WA " + c.telp));
  if (c.pkp && c.npwp) L.push(ctr("NPWP " + c.npwp));
  L.push(hr()); L.push(ctr(judul)); L.push(hr());
}
function woHead(L, wo) {
  const k = KB.kendaraanOf(wo), p = KB.pelangganOf(wo);
  L.push(lr("No. WO", wo.no)); L.push(lr("Tanggal masuk", KB.tglJam(wo.tMasuk)));
  L.push(lr("Pelanggan", p.nama || wo.pelNama || "-")); L.push(lr("No. Polisi", wo.nopol || "-"));
  L.push(lr("Kendaraan", KB.kendLabel(k))); if (wo.odometer) L.push(lr("Odometer", KB.rpS(wo.odometer) + " km"));
  const pb = wo.pembayar || {};
  if (pb.jenis && pb.jenis !== "pribadi") { L.push(lr("Pembayar", KB.pembayarLabel(wo))); if (pb.noPolis) L.push(lr("No. Polis", pb.noPolis)); if (pb.noKlaim) L.push(lr("No. Klaim", pb.noKlaim)); }
}
function itemLines(L, wo) {
  const grp = [["jasa", "JASA"], ["part", "SPAREPART & BAHAN"], ["manual", "LAIN-LAIN"]];
  grp.forEach(([t, n]) => {
    const it = (wo.items || []).filter(i => i.tipe === t); if (!it.length) return;
    L.push(n);
    it.forEach(i => { wrap(i.nama).forEach(x => L.push(" " + x)); L.push(lr("   " + KB.qty(i.qty) + " x " + KB.rpS(i.harga), KB.rpS(i.qty * i.harga))); });
  });
}
function totLines(L, wo) {
  const c = KB.woCalc(wo); L.push(hr());
  L.push(lr("Jasa", KB.rpS(c.jasa))); L.push(lr("Sparepart & bahan", KB.rpS(c.part)));
  if (c.diskon) L.push(lr("Diskon", "-" + KB.rpS(c.diskon)));
  if (c.ppn) { L.push(lr("DPP", KB.rpS(c.dpp))); const tx = wo.invoice ? wo.invoice.pajak : KB.taxCfg(KB.get().cfg); L.push(lr("PPN " + KB.qty(tx.rate * tx.factor) + "%", KB.rpS(c.ppn))); }
  L.push(lr("TOTAL", "Rp " + KB.rpS(c.total)));
  return c;
}
KB.docEstimasi = wo => {
  const L = []; head(L, "ESTIMASI BIAYA PERBAIKAN"); woHead(L, wo); L.push(hr());
  if (wo.keluhan) { wrap("Keluhan: " + wo.keluhan).forEach(x => L.push(x)); L.push(hr()); }
  itemLines(L, wo); const c = totLines(L, wo);
  if (c.jam) L.push(lr("Perkiraan waktu kerja", KB.qty(c.jam) + " jam"));
  const pb = wo.pembayar || {};
  if (pb.jenis === "asuransi" && pb.ownRisk) L.push(lr("Own risk (dibayar pelanggan)", KB.rpS(pb.ownRisk)));
  L.push(hr());
  wrap("Estimasi dapat berubah bila ditemukan kerusakan tambahan saat pembongkaran. Pekerjaan dimulai setelah estimasi disetujui. Balas SETUJU untuk menyetujui.").forEach(x => L.push(x));
  return L.join("\n");
};
/* Estimate formatted for WhatsApp (bold with *, one line per item) */
KB.waEstimasi = (wo, untuk) => {
  const c = KB.get().cfg, k = KB.kendaraanOf(wo), p = KB.pelangganOf(wo), x = KB.woCalc(wo), pb = wo.pembayar || {};
  const tambahan = wo.approval && wo.approval.revisi;
  const L = [];
  L.push("Halo " + (untuk || p.nama || "Bapak/Ibu") + ",");
  L.push(tambahan ? "Berikut *estimasi terbaru* (ada pekerjaan tambahan) untuk kendaraan Anda di *" + (c.nama || "bengkel kami") + "*:" : "Berikut *estimasi biaya perbaikan* kendaraan Anda di *" + (c.nama || "bengkel kami") + "*:");
  L.push("");
  L.push("No. WO: " + wo.no); L.push("Kendaraan: " + KB.kendLabel(k) + " (" + (wo.nopol || "-") + ")");
  if (pb.jenis === "asuransi" && pb.noKlaim) L.push("No. klaim: " + pb.noKlaim);
  if (wo.keluhan) L.push("Keluhan: " + wo.keluhan);
  [["jasa", "JASA"], ["part", "SPAREPART & BAHAN"], ["manual", "LAIN-LAIN"]].forEach(([t, n]) => {
    const it = (wo.items || []).filter(i => i.tipe === t); if (!it.length) return;
    L.push(""); L.push("*" + n + "*");
    it.forEach((i, j) => L.push((j + 1) + ". " + i.nama + (i.qty !== 1 ? " (" + KB.qty(i.qty) + " × " + KB.rpS(i.harga) + ")" : "") + " = Rp " + KB.rpS(i.qty * i.harga)));
  });
  L.push("");
  if (x.diskon) L.push("Diskon: -Rp " + KB.rpS(x.diskon));
  if (x.ppn) L.push("PPN: Rp " + KB.rpS(x.ppn));
  L.push("*TOTAL ESTIMASI: Rp " + KB.rpS(x.total) + "*");
  if (pb.jenis === "asuransi" && pb.ownRisk) L.push("Own risk yang dibayar Bapak/Ibu: Rp " + KB.rpS(pb.ownRisk));
  if (x.jam) L.push("Perkiraan waktu kerja: " + KB.qty(x.jam) + " jam");
  L.push("");
  L.push("Mohon balas *SETUJU* bila estimasi ini disetujui, agar kendaraan segera kami kerjakan. Bila ada pertanyaan atau ingin mengurangi pekerjaan, silakan balas pesan ini.");
  L.push("");
  L.push("_Estimasi dapat berubah bila ditemukan kerusakan tambahan saat pembongkaran; kami akan konfirmasi lebih dulu._");
  if (c.telp) L.push(""), L.push((c.nama || "") + " · " + c.telp);
  return L.join("\n");
};

/* Estimate goes to WhatsApp as the receipt-style image, with a short caption only */
KB.capEstimasi = (wo, untuk) => {
  const c = KB.get().cfg, tambahan = wo.approval && wo.approval.revisi;
  return "Halo " + (untuk || "Bapak/Ibu") + ", berikut " + (tambahan ? "estimasi terbaru (ada pekerjaan tambahan)" : "estimasi biaya perbaikan") + " kendaraan " + (wo.nopol || "") + " di " + (c.nama || "bengkel kami") + " (WO " + wo.no + "). Mohon balas SETUJU bila disetujui.";
};
KB.KirimWA = ({ wo, onClose }) => {
  const s = KB.useStore(); const p = KB.pelangganOf(wo), pb = wo.pembayar || {}, m = KB.mitraOf(pb.mitraId);
  const opsi = [["pelanggan", "Pelanggan: " + (p.nama || wo.pelNama || "")], ...(m ? [["mitra", (pb.jenis === "asuransi" ? "Asuransi: " : "Perusahaan: ") + m.nama]] : [])];
  const [ke, setKe] = useState("pelanggan");
  const nomorAwal = k => (k === "mitra" ? (m && m.telp) : p.telp) || "";
  const namaKe = k => k === "mitra" ? (m && (m.kontak || m.nama)) : (p.nama || wo.pelNama);
  const [telpKe, setTelpKe] = useState(null);
  const simpanTelp = t => {
    setTelpKe(t);
    if (ke === "pelanggan" && t !== (p.telp || "") && wo.pelangganId) KB.db().doc("pelanggan/" + wo.pelangganId).update({ telp: t }).catch(() => {});
    if (ke === "mitra" && m && t !== (m.telp || "")) KB.db().doc("mitra/" + m.id).update({ telp: t }).catch(() => {});
  };
  const sudah = async () => {
    const t = Date.now();
    const log = [...(wo.kirimWA || []), { t, ke: namaKe(ke), telp: telpKe || nomorAwal(ke), uid: (s.me || {}).id || "", gambar: true }];
    if (wo.status === "estimasi") await KB.woStatus(wo, "menunggu", { tKirimEstimasi: t, kirimWA: log });
    else await KB.woUpdate(wo, { tKirimEstimasi: t, kirimWA: log }, "Estimasi dikirim ulang via WA");
    KB.toast("Tercatat: estimasi terkirim via WhatsApp"); onClose();
  };
  return html`<${KB.StrukWA} title=${"Estimasi " + wo.no} sub=${"Total " + KB.rp(KB.woCalc(wo).total) + " · dikirim sebagai gambar struk"}
    make=${c => KB.docAt(c, KB.docEstimasi, wo)} filename=${"Estimasi-" + wo.no} telp=${nomorAwal(ke)} caption=${KB.capEstimasi(wo, namaKe(ke))}
    top=${opsi.length > 1 ? html`<${KB.Seg} val=${ke} set=${setKe} opts=${opsi}/>` : null}
    onTelp=${simpanTelp} onSent=${sudah} onClose=${onClose}/>`;
};

KB.docInvoice = wo => {
  const inv = wo.invoice, L = []; head(L, "INVOICE"); L.push(lr("No. Invoice", inv.no)); L.push(lr("Tanggal", KB.tgl(inv.t)));
  if (inv.noFaktur) L.push(lr("No. Faktur Pajak", inv.noFaktur));
  woHead(L, wo); L.push(hr()); itemLines(L, wo); totLines(L, wo); L.push(hr());
  L.push("RINCIAN TAGIHAN");
  KB.tagihan(wo).forEach(t => { L.push(lr(" " + t.nama, KB.rpS(t.jumlah))); L.push(lr("   sudah dibayar", KB.rpS(t.dibayar))); L.push(lr("   sisa · jatuh tempo " + KB.tgl(t.jatuhTempo), KB.rpS(Math.max(0, t.sisa)))); });
  const c = KB.get().cfg;
  if (c.rekening) { L.push(hr()); wrap("Pembayaran transfer ke: " + c.rekening).forEach(x => L.push(x)); }
  ketentuan(L);
  L.push(hr()); wrap(c.footer || "Terima kasih atas kepercayaan Anda.").forEach(x => L.push(ctr(x)));
  return L.join("\n");
};
/* Terms printed at the bottom of every receipt and invoice; editable in Pengaturan → Bengkel */
KB.WEB = "kilauberlian.com";
KB.KETENTUAN = "Barang yang sudah dibeli tidak dapat dikembalikan.\nGaransi jasa berlaku 1 minggu sejak kendaraan keluar dari bengkel.\nGaransi sparepart mengikuti ketentuan merek / distributor masing-masing.";
function ketentuan(L) {
  const t = (KB.get().cfg.ketentuan || KB.KETENTUAN).split("\n").map(x => x.trim()).filter(Boolean);
  if (!t.length) return;
  L.push(hr()); L.push("KETENTUAN:");
  t.forEach(x => { const old = W; W = W - 2; const ws = wrap(x); W = old; ws.forEach((y, i) => L.push((i ? "  " : "- ") + y)); });
}

KB.docKwitansi = (wo, b) => {
  const L = []; head(L, "KWITANSI PEMBAYARAN");
  L.push(lr("No. Invoice", wo.invoice.no)); L.push(lr("No. WO", wo.no)); L.push(lr("No. Polisi", wo.nopol || "-"));
  L.push(lr("Tanggal bayar", KB.tglJam(b.t))); L.push(lr("Dari", b.nama)); L.push(lr("Metode", b.metode + (b.ref ? " · " + b.ref : "")));
  L.push(hr()); L.push(lr("Diterima", "Rp " + KB.rpS(b.jumlah))); if (b.pph23) L.push(lr("PPh 23 dipotong", KB.rpS(b.pph23)));
  const t = KB.tagihan(wo).find(x => x.pihak === b.pihak); if (t) L.push(lr("Sisa tagihan", KB.rpS(Math.max(0, t.sisa))));
  ketentuan(L);
  L.push(hr()); L.push(ctr("Terima kasih")); return L.join("\n");
};

/* Two ways to open a work order, shown side by side with the same weight */
KB.WOButtons = ({ onPick }) => html`<div class="wobtns">
  <button class="wobtn" onClick=${() => onPick("booking")}><${KB.Icon} n="cal" size="24"/><span><b>Booking</b><small>Pelanggan janji datang nanti</small></span></button>
  <button class="wobtn pri" onClick=${() => onPick("masuk")}><${KB.Icon} n="car" size="24"/><span><b>Kendaraan masuk</b><small>Mobil sudah ada di bengkel</small></span></button>
</div>`;

/* ---------- WO list ---------- */
KB.WOListPage = () => {
  const s = KB.useStore();
  const [f, setF] = useState("aktif"); const [q, setQ] = useState(""); const [baru, setBaru] = useState(s.route.baru || null);
  useEffect(() => { if (s.route.baru) setBaru(s.route.baru); }, [s.route.baru]);
  const counts = useMemo(() => ({
    aktif: s.wo.filter(w => KB.isActive(w) && w.status !== "booking").length,
    booking: s.wo.filter(w => w.status === "booking").length,
    menunggu: s.wo.filter(w => w.status === "menunggu").length,
    selesai: s.wo.filter(w => w.status === "selesai").length,
  }), [s.wo]);
  const list = s.wo.filter(w => {
    if (f === "aktif" && !(KB.isActive(w) && w.status !== "booking")) return false;
    if (f === "booking" && w.status !== "booking") return false;
    if (f === "menunggu" && w.status !== "menunggu") return false;
    if (f === "selesai" && w.status !== "selesai") return false;
    if (f === "diserahkan" && w.status !== "diserahkan") return false;
    if (f === "batal" && w.status !== "batal") return false;
    return KB.match({ ...w, kl: w.kendLabel }, q, ["no", "nopol", "pelNama", "kl", "keluhan"]);
  });
  return html`<div class="page">
    <div class="ph"><div><h1>Work Order</h1><p class="sub">Satu nomor WO mengikat estimasi, sparepart, biaya, invoice, dan jurnal.</p></div>
      ${s.canWrite && html`<${KB.WOButtons} onPick=${setBaru}/>`}</div>
    <${KB.Tabs} val=${f} set=${setF} tabs=${[["aktif", "Masih di bengkel", counts.aktif], ["booking", "Booking", counts.booking], ["menunggu", "Menunggu persetujuan", counts.menunggu], ["selesai", "Siap diambil", counts.selesai], ["diserahkan", "Sudah diserahkan"], ["batal", "Batal"], ["semua", "Semua"]]}/>
    <input type="search" placeholder="Cari no. WO, nomor polisi, nama pelanggan, kendaraan…" value=${q} onChange=${e => setQ(e.target.value)}/>
    <div class="stack">
      ${list.length ? list.slice(0, 200).map(w => html`<${KB.WOCard} key=${w.id} wo=${w}/>`) : html`<${KB.Empty}>${s.wo.length ? "Tidak ada work order di daftar ini." : "Belum ada work order. Tekan “Kendaraan masuk” saat mobil pertama datang."}</${KB.Empty}>`}
    </div>
    ${baru && html`<${KB.NewWO} mode=${baru} onClose=${() => { setBaru(null); if (KB.get().route.baru) KB.set(st => ({ route: { ...st.route, baru: null } })); }}/>`}
  </div>`;
};
KB.WOCard = ({ wo }) => {
  const c = KB.woCalc(wo), sisa = KB.woSisa(wo);
  return html`<button class="wocard" onClick=${() => KB.go("wo", { id: wo.id })}>
    <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><${KB.Nopol} v=${wo.nopol}/><b>${wo.kendLabel || ""}</b><span class="muted">${wo.pelNama || ""}</span></span>
    <span><${KB.StatusChip} s=${wo.status}/></span>
    <span class="muted small" style="overflow-wrap:anywhere">${wo.no} · ${wo.status === "booking" ? "Jadwal " + KB.tglJam(wo.jadwal) : "Masuk " + KB.tglJam(wo.tMasuk)} · ${KB.pembayarLabel(wo)}${wo.approval && wo.approval.revisi ? " · perlu persetujuan tambahan" : ""}</span>
    <span class="num small right">${c.total ? KB.rp(c.total) : ""}${sisa > 0 ? html`<br/><span style="color:var(--bad)">sisa ${KB.rp(sisa)}</span>` : ""}</span>
  </button>`;
};

/* ---------- Intake wizard ---------- */
KB.NewWO = ({ mode, onClose, awal, onSaved }) => {
  const s = KB.useStore();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ nopol: "", kendaraanId: "", pelangganId: "", pel: { nama: "", telp: "", alamat: "", npwp: "" }, kend: { merk: "", tipe: "", tahun: "", warna: "", vin: "", noMesin: "" },
    odometer: 0, bbm: "1/2", keluhan: "", bawaan: "", jenis: "pribadi", mitraId: "", noPolis: "", noKlaim: "", ownRisk: 0, sa: "", jadwal: KB.ymd(Date.now() + KB.DAY) + "T09:00", ...(awal || {}) });
  const [aiBusy, setAiBusy] = useState(false); const [saving, setSaving] = useState(false); const [stnk, setStnk] = useState(null);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const setP = (k, v) => setF(x => ({ ...x, pel: { ...x.pel, [k]: v } }));
  const setK = (k, v) => setF(x => ({ ...x, kend: { ...x.kend, [k]: v } }));
  const found = useMemo(() => f.nopol.length >= 3 ? s.kendaraan.find(k => normNopol(k.nopol) === normNopol(f.nopol)) : null, [f.nopol, s.kendaraan]);
  useEffect(() => {
    if (found && f.kendaraanId !== found.id) {
      const p = s.pelanggan.find(x => x.id === found.pelangganId) || {};
      setF(x => ({ ...x, kendaraanId: found.id, pelangganId: p.id || "", kend: { merk: found.merk || x.kend.merk, tipe: found.tipe || x.kend.tipe, tahun: found.tahun || x.kend.tahun, warna: found.warna || x.kend.warna, vin: found.vin || x.kend.vin, noMesin: found.noMesin || x.kend.noMesin },
        pel: { nama: p.nama || x.pel.nama, telp: p.telp || x.pel.telp, alamat: p.alamat || x.pel.alamat, npwp: p.npwp || x.pel.npwp } }));
    }
    if (!found && f.kendaraanId) setF(x => ({ ...x, kendaraanId: "", pelangganId: "" }));
  }, [found]);
  const riwayat = found ? s.wo.filter(w => w.kendaraanId === found.id) : [];
  const stnkInp = useRef();
  const readStnk = async e => {
    const file = e.target.files && e.target.files[0]; e.target.value = ""; if (!file) return;
    setAiBusy(true);
    try {
      const r = await KB.ai.stnk(await KB.resizeImage(file, 2000, 0.9));
      /* The plate already typed (or from the queue) stays unless empty: a misread plate must not switch to another customer's vehicle. */
      setF(x => ({ ...x, nopol: x.nopol.trim() ? x.nopol : r.nopol || x.nopol, kend: { ...x.kend, merk: r.merk || x.kend.merk, tipe: r.tipe || x.kend.tipe, tahun: r.tahun || x.kend.tahun, warna: r.warna || x.kend.warna, vin: r.noRangka || x.kend.vin, noMesin: r.noMesin || x.kend.noMesin },
        pel: { ...x.pel, nama: x.pel.nama || r.namaPemilik, alamat: x.pel.alamat || r.alamat }, noPolis: r.noPolis || x.noPolis }));
      const beda = r.nopol && f.nopol.trim() && r.nopol.replace(/\s/g, "") !== f.nopol.toUpperCase().replace(/\s/g, "");
      setStnk({ ...r, beda });
      KB.toast([r.tahun, r.warna, r.noRangka].some(Boolean) ? "Data STNK sudah diisi. Periksa lagi sebelum lanjut." : "STNK kurang jelas terbaca. Foto ulang lebih dekat dan terang.");
    } catch (err) { KB.toast(KB.ai.errMsg(err)); } finally { setAiBusy(false); }
  };
  const ok1 = f.nopol.trim() && f.pel.nama.trim();
  const save = async () => {
    if (f.jenis !== "pribadi" && !f.mitraId) return KB.toast("Pilih perusahaan asuransi / korporat");
    setSaving(true);
    try {
      const db = KB.db(), t = Date.now();
      let pelangganId = f.pelangganId;
      const pelData = { nama: f.pel.nama.trim(), telp: f.pel.telp.trim(), alamat: f.pel.alamat.trim(), npwp: f.pel.npwp.trim() };
      if (pelangganId) await db.doc("pelanggan/" + pelangganId).update(pelData);
      else { pelangganId = KB.uid(); await db.doc("pelanggan/" + pelangganId).set({ ...pelData, dibuat: t }); }
      let kendaraanId = f.kendaraanId;
      const kData = { nopol: f.nopol.trim().toUpperCase().replace(/\s+/g, " "), ...f.kend, pelangganId, ...(f.odometer ? { odometer: f.odometer } : {}) };
      if (kendaraanId) await db.doc("kendaraan/" + kendaraanId).update(kData);
      else { kendaraanId = KB.uid(); await db.doc("kendaraan/" + kendaraanId).set({ ...kData, dibuat: t }); }
      const no = await KB.nextNo("WO"), id = KB.uid(), status = mode === "booking" ? "booking" : "diterima";
      await db.doc("wo/" + id).set({
        no, tMasuk: mode === "booking" ? new Date(f.jadwal).getTime() : t, jadwal: mode === "booking" ? new Date(f.jadwal).getTime() : null, status, tStatus: t,
        pelangganId, kendaraanId, nopol: kData.nopol, pelNama: pelData.nama, kendLabel: KB.kendLabel(f.kend),
        odometer: f.odometer || 0, bbm: f.bbm, keluhan: f.keluhan.trim(), bawaan: f.bawaan.trim(), sa: f.sa,
        pembayar: { jenis: f.jenis, mitraId: f.jenis === "pribadi" ? "" : f.mitraId, noPolis: f.noPolis, noKlaim: f.noKlaim, ownRisk: f.jenis === "asuransi" ? f.ownRisk : 0 },
        items: [], diskon: 0, ppn: true, foto: { masuk: [], proses: [], selesai: [] }, mekanik: [], stall: "", bayar: [],
        timeline: [{ t, s: status, uid: (s.me || {}).id || "" }], pantauId: KB.token()
      });
      KB.audit(mode === "booking" ? "Booking dibuat" : "WO dibuat", no, kData.nopol);
      if (onSaved) await onSaved(id, no);
      KB.toast(no + " dibuat");
      onClose(); KB.go("wo", { id, tab: status === "diterima" ? "foto" : "ringkasan" });
    } catch (e) { KB.err(e); } finally { setSaving(false); }
  };
  const mk = s.master.sa || [];
  return html`<${KB.Modal} wide title=${mode === "booking" ? "Booking servis" : "Kendaraan masuk"} sub=${"Langkah " + step + " dari 2 · " + (step === 1 ? "Kendaraan & pemilik" : "Penerimaan & pembayar")} onClose=${onClose}
    foot=${step === 1 ? html`<button class="btn" onClick=${onClose}>Batal</button><button class="btn pri" disabled=${!ok1} onClick=${() => setStep(2)}>Lanjut</button>`
      : html`<button class="btn" onClick=${() => setStep(1)}>Kembali</button><button class="btn pri" disabled=${saving} onClick=${save}>${saving ? "Menyimpan…" : mode === "booking" ? "Simpan booking" : "Buat work order"}</button>`}>
    ${step === 1 && html`<div class=${"note " + (mode === "booking" ? "" : "ok")}>${mode === "booking"
      ? "Booking dipakai saat pelanggan menelepon atau chat untuk janji datang. Cukup isi data mobil, pemilik, keluhan, dan jadwal. Odometer, bensin, dan foto diisi nanti saat mobil tiba (tombol “Kendaraan sudah datang”)."
      : "Kendaraan masuk dipakai saat mobil sudah ada di bengkel. Isi lengkap termasuk odometer dan barang bawaan, lalu langsung foto kondisi mobil."}</div>`}
    ${step === 1 ? html`
      <div class="ai"><div class="t">✦ Bantuan AI: foto STNK</div><div class="row" style="align-items:center;justify-content:space-between">
        <span class="small">${KB.ai.photos() ? "Foto STNK untuk mengisi merk, tipe, tahun, warna, no. rangka, dan no. mesin otomatis. Fotonya tidak disimpan." : "Fitur AI belum aktif di server, jadi STNK belum bisa dibaca otomatis. Isi manual dulu, atau minta pemilik mengaktifkan AI (lihat BACA-DULU.md bagian Fitur AI)."}</span>
        ${KB.ai.photos() && html`<button class="btn steel" disabled=${aiBusy} onClick=${() => stnkInp.current.click()}><${KB.Icon} n="cam"/> ${aiBusy ? "Membaca STNK…" : "Foto STNK"}</button>`}
        <input ref=${stnkInp} type="file" accept="image/*" hidden onChange=${readStnk}/></div>
        ${stnk && html`<div class="small" style="margin-top:8px">Terbaca: ${[["Tahun", stnk.tahun], ["Warna", stnk.warna], ["No. rangka", stnk.noRangka], ["No. mesin", stnk.noMesin]].map(([l, v]) => html`<span key=${l} style="margin-right:12px"><span class="muted">${l} </span><b class="mono">${v || "–"}</b></span>`)}</div>`}
        ${stnk && stnk.beda && html`<div class="note warn" style="margin-top:8px">Nomor polisi di STNK terbaca <b>${stnk.nopol}</b>, berbeda dengan <b>${f.nopol}</b>. Pastikan STNK yang difoto milik mobil ini.</div>`}</div>
      <div class="g3">
        <${KB.F} l="Nomor polisi *"><input autoFocus value=${f.nopol} onChange=${e => set("nopol", e.target.value.toUpperCase())} placeholder="KT 1234 AB" class="mono"/></${KB.F}>
        <${KB.F} l="Merk"><input value=${f.kend.merk} onChange=${e => setK("merk", e.target.value)} placeholder="Toyota"/></${KB.F}>
        <${KB.F} l="Tipe / model"><input value=${f.kend.tipe} onChange=${e => setK("tipe", e.target.value)} placeholder="Avanza 1.3 G"/></${KB.F}>
        <${KB.F} l="Tahun"><input value=${f.kend.tahun} inputmode="numeric" onChange=${e => setK("tahun", e.target.value)}/></${KB.F}>
        <${KB.F} l="Warna"><input value=${f.kend.warna} onChange=${e => setK("warna", e.target.value)}/></${KB.F}>
        <${KB.F} l="No. rangka (VIN)"><input class="mono" value=${f.kend.vin} onChange=${e => setK("vin", e.target.value.toUpperCase())}/></${KB.F}>
        <${KB.F} l="No. mesin"><input class="mono" value=${f.kend.noMesin} onChange=${e => setK("noMesin", e.target.value.toUpperCase())}/></${KB.F}>
      </div>
      ${found && html`<div class="note ok">Kendaraan ini sudah pernah datang (${riwayat.length} kali). Data pemilik diisi dari catatan sebelumnya.</div>`}
      <h3>Pemilik / pelanggan</h3>
      <div class="g2">
        <${KB.F} l="Nama *"><input value=${f.pel.nama} onChange=${e => setP("nama", e.target.value)}/></${KB.F}>
        <${KB.F} l="No. HP / WhatsApp"><input value=${f.pel.telp} inputmode="tel" onChange=${e => setP("telp", e.target.value)} placeholder="0812…"/></${KB.F}>
        <${KB.F} l="Alamat" cls="span2"><input value=${f.pel.alamat} onChange=${e => setP("alamat", e.target.value)}/></${KB.F}>
        <${KB.F} l="NPWP (bila minta faktur pajak)"><input value=${f.pel.npwp} onChange=${e => setP("npwp", e.target.value)}/></${KB.F}>
      </div>`
    : html`
      ${mode === "booking" && html`<${KB.F} l="Jadwal kedatangan"><input type="datetime-local" value=${f.jadwal} onChange=${e => set("jadwal", e.target.value)}/></${KB.F}>`}
      <div class="g3">
        ${mode !== "booking" && html`<${KB.F} l="Odometer (km)"><${KB.Money} value=${f.odometer} onChange=${v => set("odometer", v)}/></${KB.F}>
        <${KB.F} l="Bahan bakar"><select value=${f.bbm} onChange=${e => set("bbm", e.target.value)}>${["E", "1/4", "1/2", "3/4", "F"].map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>`}
        <${KB.F} l="Service advisor"><select value=${f.sa} onChange=${e => set("sa", e.target.value)}><option value="">—</option>${mk.map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
      </div>
      <${KB.F} l="Keluhan / permintaan pelanggan"><textarea value=${f.keluhan} onChange=${e => set("keluhan", e.target.value)} placeholder="mis. bumper depan penyok kiri, pintu kanan baret, AC kurang dingin"></textarea></${KB.F}>
      ${mode !== "booking" && html`<${KB.F} l="Barang bawaan di mobil"><input value=${f.bawaan} onChange=${e => set("bawaan", e.target.value)} placeholder="dongkrak, ban serep, payung"/></${KB.F}>`}
      <h3>Siapa yang membayar?</h3>
      <${KB.Seg} val=${f.jenis} set=${v => set("jenis", v)} opts=${[["pribadi", "Pribadi"], ["asuransi", "Klaim asuransi"], ["korporat", "Korporat / fleet"]]}/>
      ${f.jenis !== "pribadi" && html`<div class="g2">
        <${KB.F} l=${f.jenis === "asuransi" ? "Perusahaan asuransi *" : "Perusahaan *"}><select value=${f.mitraId} onChange=${e => set("mitraId", e.target.value)}><option value="">— pilih —</option>
          ${s.mitra.filter(m => m.jenis === f.jenis).map(m => html`<option key=${m.id} value=${m.id}>${m.nama}</option>`)}</select></${KB.F}>
        ${f.jenis === "asuransi" ? html`<${KB.F} l="No. polis"><input value=${f.noPolis} onChange=${e => set("noPolis", e.target.value)}/></${KB.F}>
          <${KB.F} l="No. klaim / SPK asuransi"><input value=${f.noKlaim} onChange=${e => set("noKlaim", e.target.value)}/></${KB.F}>
          <${KB.F} l="Own risk (dibayar pelanggan)"><${KB.Money} value=${f.ownRisk} onChange=${v => set("ownRisk", v)}/></${KB.F}>`
        : html`<${KB.F} l="No. PO / SPK perusahaan"><input value=${f.noKlaim} onChange=${e => set("noKlaim", e.target.value)}/></${KB.F}>`}
      </div>
      ${!s.mitra.some(m => m.jenis === f.jenis) && html`<div class="note warn">Belum ada mitra ${f.jenis}. Tambahkan dulu di menu Pelanggan → Mitra.</div>`}`}`}
  </${KB.Modal}>`;
};

/* ---------- WO detail ---------- */
KB.WODetailPage = ({ id }) => {
  const s = KB.useStore();
  const [extra, setExtra] = useState(null);
  const wo = s.wo.find(w => w.id === id) || extra;
  const [tab, setTab] = useState(s.route.tab || "ringkasan");
  useEffect(() => { if (s.route.tab) setTab(s.route.tab); }, [s.route.tab, id]);
  useEffect(() => {
    if (!s.wo.find(w => w.id === id) && KB.db()) { const u = KB.db().doc("wo/" + id).onSnapshot(d => setExtra(d.exists ? KB.normWO({ id: d.id, ...d.data() }) : false), () => setExtra(false)); return u; }
  }, [id]);
  if (wo === null || wo === undefined) return html`<div class="page"><${KB.Empty}>Memuat work order…</${KB.Empty}></div>`;
  if (wo === false) return html`<div class="page"><${KB.Empty}>Work order tidak ditemukan. <button class="btn" onClick=${() => KB.go("wolist")}>Kembali ke daftar</button></${KB.Empty}></div>`;
  const k = KB.kendaraanOf(wo), p = KB.pelangganOf(wo), step = KB.flowStep(wo);
  const nFoto = KB.sum(["masuk", "proses", "selesai"], g => ((wo.foto || {})[g] || []).length);
  return html`<div class="page">
    <div><button class="btn ghost sm" onClick=${() => KB.go("wolist")}><${KB.Icon} n="back" size="16"/> Semua work order</button></div>
    <div class="ph"><div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><${KB.Nopol} v=${wo.nopol}/><${KB.StatusChip} s=${wo.status}/><${KB.Chip} c="steel">${KB.pembayarLabel(wo)}</${KB.Chip}></div>
      <h1 style="margin-top:6px">${KB.kendLabel(k)} <span class="muted" style="font-size:.7em">${wo.no}</span></h1>
      <p class="sub">${p.nama || wo.pelNama}${p.telp ? " · " + p.telp : ""} · masuk ${KB.tglJam(wo.tMasuk)}</p></div>
      <${WOMenu} wo=${wo}/>
    </div>
    ${wo.status !== "batal" && html`<div class="panel"><div class="flow">${KB.FLOW.map((n, i) => html`<div key=${n} class=${"st " + (i < step ? "done" : i === step ? "cur" : "")}><div class="dot">${i < step ? "✓" : i + 1}</div>${n}</div>`)}</div></div>`}
    ${s.canWrite && html`<${NextStep} wo=${wo} setTab=${setTab}/>`}
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["ringkasan", "Ringkasan"], ["estimasi", "Estimasi"], ["foto", "Foto", nFoto || ""], ["kerja", "Pengerjaan & QC"], ["invoice", "Invoice & Bayar"], ["riwayat", "Riwayat"]]}/>
    ${tab === "ringkasan" && html`<${Ringkasan} wo=${wo}/>`}
    ${tab === "estimasi" && html`<${KB.Estimasi} wo=${wo}/>`}
    ${tab === "foto" && html`<${FotoTab} wo=${wo}/>`}
    ${tab === "kerja" && html`<${Kerja} wo=${wo}/>`}
    ${tab === "invoice" && html`<${KB.InvoiceTab} wo=${wo}/>`}
    ${tab === "riwayat" && html`<${Riwayat} wo=${wo}/>`}
  </div>`;
};

const WOMenu = ({ wo }) => {
  const s = KB.useStore(); const [doc, setDoc] = useState(null);
  const p = KB.pelangganOf(wo);
  const batal = async () => {
    if (wo.invoice) return KB.toast("WO sudah punya invoice. Batalkan invoice dulu di tab Invoice.");
    if (!await KB.confirm("Batalkan " + wo.no + "?", "WO ditandai batal. Sparepart yang sudah dikeluarkan dikembalikan ke stok.", "Batalkan WO", true)) return;
    try {
      const items = (wo.items || []).map(i => ({ ...i })); let hpp = 0;
      for (const i of items) if (i.tipe === "part" && i.keluar > 0) { await KB.stokMove(i.refId, i.keluar, "retur", "Batal " + wo.no, wo.no); hpp += i.keluar * (i.hargaBeli || 0); i.keluar = 0; }
      if (hpp) await KB.journal(Date.now(), wo.no, "Retur part batal " + wo.no, [{ a: "1301", d: hpp }, { a: "5101", k: hpp }], "wo-part");
      await KB.woStatus({ ...wo, items }, "batal", { items });
      KB.toast("WO dibatalkan");
    } catch (e) { KB.err(e); }
  };
  const keLink = () => { KB.go("wo", { id: wo.id, tab: "ringkasan" }); setTimeout(() => { const el = document.getElementById("panel-pantau"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 150); };
  return html`<div class="row">
    ${(KB.isActive(wo) || wo.status === "diserahkan") && html`<button class="btn" onClick=${keLink} title="Kirim link agar pelanggan bisa memantau pengerjaan dari HP"><${KB.Icon} n="wa"/>Link pantau</button>`}
    ${(wo.items || []).length > 0 && html`<button class="btn" onClick=${() => setDoc({ t: "Estimasi " + wo.no, x: KB.docEstimasi(wo), f: "Estimasi-" + wo.no + ".txt", mk: c => KB.docAt(c, KB.docEstimasi, wo) })} title="Lihat, cetak, atau kirim dokumen estimasi"><${KB.Icon} n="print"/>Cetak estimasi</button>`}
    ${wo.invoice && html`<button class="btn" onClick=${() => setDoc({ t: "Invoice " + wo.invoice.no, x: KB.docInvoice(wo), f: wo.invoice.no + ".txt", mk: c => KB.docAt(c, KB.docInvoice, wo) })} title="Lihat, cetak, atau kirim invoice"><${KB.Icon} n="print"/>Cetak invoice</button>`}
    ${s.canWrite && KB.isActive(wo) && !wo.invoice && html`<button class="btn ghost" style="color:var(--danger-600)" onClick=${batal}>Batalkan WO</button>`}
    ${doc && html`<${KB.DocModal} title=${doc.t} text=${doc.x} filename=${doc.f} make=${doc.mk} telp=${p.telp} onClose=${() => setDoc(null)}/>`}
  </div>`;
};

/* Guided next step */
const NextStep = ({ wo, setTab }) => {
  const s = KB.useStore(); const [m, setM] = useState(null);
  const n = (wo.items || []).length, p = KB.pelangganOf(wo);
  let t = "", d = "", acts = null;
  const st = wo.status;
  if (st === "booking") { t = "Tunggu kendaraan datang"; d = "Jadwal " + KB.tglJam(wo.jadwal) + ". Saat mobil tiba, catat penerimaannya.";
    acts = html`<a class="btn" target="_blank" rel="noopener" href=${KB.waLink(p.telp, "Halo " + (p.nama || "") + ", mengingatkan jadwal servis " + wo.nopol + " di " + (s.cfg.nama || "bengkel kami") + " pada " + KB.tglJam(wo.jadwal) + ". Terima kasih.")}>Ingatkan via WA</a>
      <button class="btn pri" onClick=${() => setM("arrive")}>Kendaraan sudah datang</button>`; }
  else if (st === "diterima") { t = "Foto kondisi masuk, lalu susun estimasi"; d = "Foto setiap sisi mobil dan kerusakannya sebagai bukti kondisi awal.";
    acts = html`<button class="btn" onClick=${() => setTab("foto")}>Ambil foto</button><${KB.Btn} cls="pri" onClick=${async () => { await KB.woStatus(wo, "estimasi"); setTab("estimasi"); }}>Mulai estimasi</${KB.Btn}>`; }
  else if (st === "estimasi") { t = n ? "Kirim estimasi untuk disetujui" : "Isi item estimasi"; d = n ? "Kirim ke pelanggan" + ((wo.pembayar || {}).jenis === "asuransi" ? " dan asuransi" : "") + ", lalu tandai menunggu persetujuan." : "Tambahkan jasa dan sparepart di tab Estimasi. AI bisa membantu dari foto.";
    acts = n ? html`<button class="btn" onClick=${() => setM("doc")}>Lihat / unduh</button><${KB.Btn} onClick=${() => KB.woStatus(wo, "menunggu", { tKirimEstimasi: Date.now() })}>Sudah dikirim manual</${KB.Btn}><button class="btn wa" onClick=${() => setM("wa")}><${KB.Icon} n="wa"/> Kirim via WhatsApp</button>` : html`<button class="btn pri" onClick=${() => setTab("estimasi")}>Buka estimasi</button>`; }
  else if (st === "menunggu") { t = "Catat jawaban pelanggan / asuransi"; d = "Estimasi " + KB.rp(KB.woCalc(wo).total) + " dikirim " + KB.tglJam(wo.tKirimEstimasi || wo.tStatus) + ".";
    acts = html`<button class="btn wa" onClick=${() => setM("wa")}><${KB.Icon} n="wa"/> Kirim ulang via WA</button><button class="btn" onClick=${() => setM("approve")}>Catat jawaban lain</button><button class="btn pri" onClick=${() => setM("approveWA")}>Pelanggan balas SETUJU</button>`; }
  else if (st === "antre") { t = wo.approval && wo.approval.revisi ? "Minta persetujuan tambahan" : "Keluarkan part & mulai kerja"; d = "Sparepart di estimasi akan dikurangi dari stok dan dicatat sebagai HPP WO ini.";
    acts = wo.approval && wo.approval.revisi ? html`<button class="btn wa" onClick=${() => setM("wa")}><${KB.Icon} n="wa"/> Kirim estimasi baru via WA</button><button class="btn pri" onClick=${() => setM("approve")}>Catat persetujuan tambahan</button>` : html`<button class="btn pri" onClick=${() => setM("start")}>Mulai pengerjaan</button>`; }
  else if (KB.isProd(st)) { t = "Sedang di tahap " + KB.st(st).n; d = "Pindahkan ke tahap berikutnya saat pekerjaan selesai. Jangan lupa foto proses.";
    acts = wo.approval && wo.approval.revisi ? html`<button class="btn wa" onClick=${() => setM("wa")}><${KB.Icon} n="wa"/> Kirim estimasi baru via WA</button><button class="btn pri" onClick=${() => setM("approve")}>Catat persetujuan tambahan</button>` : html`<button class="btn" onClick=${() => setTab("foto")}>Foto proses</button><button class="btn pri" onClick=${() => setM("stage")}>Pindah tahap</button>`; }
  else if (st === "qc") { t = "Periksa hasil (QC)"; d = "Centang semua poin QC di tab Pengerjaan & QC, lalu buat invoice."; acts = html`<button class="btn pri" onClick=${() => setTab("kerja")}>Buka checklist QC</button>`; }
  else if (st === "selesai") {
    const sisa = KB.woSisa(wo), tg = KB.tagihan(wo), pel = tg.find(x => x.pihak === "pelanggan");
    if (!wo.invoice) { t = "Buat invoice"; d = "Invoice otomatis membuat jurnal pendapatan dan piutang."; acts = html`<button class="btn pri" onClick=${() => setTab("invoice")}>Buat invoice</button>`; }
    else if (pel && pel.sisa > 0) { t = "Terima pembayaran pelanggan"; d = "Sisa tagihan pelanggan " + KB.rp(pel.sisa) + "."; acts = html`<button class="btn pri" onClick=${() => setTab("invoice")}>Terima pembayaran</button>`; }
    else { t = "Serahkan kendaraan"; d = sisa > 0 ? "Bagian pelanggan sudah lunas. Tagihan ke mitra " + KB.rp(sisa) + " tetap tercatat sebagai piutang." : "Semua tagihan lunas.";
      acts = html`<a class="btn" target="_blank" rel="noopener" href=${KB.waLink(p.telp, "Halo " + (p.nama || "") + ", kendaraan " + wo.nopol + " sudah selesai dan siap diambil di " + (s.cfg.nama || "bengkel kami") + "." + (KB.pantauUrl(wo) ? " Rincian tagihan dan foto hasil: " + KB.pantauUrl(wo) : "") + " Terima kasih.")}>Kabari siap diambil</a><button class="btn pri" onClick=${() => setM("serah")}>Serah terima</button>`; }
  }
  else if (st === "diserahkan") {
    const fu = wo.followUp || {};
    t = fu.done ? "Selesai" : "Follow-up pelanggan"; d = "Diserahkan " + KB.tglJam(wo.tSerah) + " · garansi sampai " + KB.tgl(wo.garansiSampai) + (fu.done ? " · follow-up sudah dilakukan" : " · jadwal follow-up " + KB.tgl(fu.t));
    acts = !fu.done && html`<a class="btn" target="_blank" rel="noopener" href=${KB.waLink(p.telp, "Halo " + (p.nama || "") + ", terima kasih sudah memperbaiki " + wo.nopol + " di " + (s.cfg.nama || "bengkel kami") + ". Bagaimana kondisi kendaraannya sekarang? Garansi pekerjaan berlaku sampai " + KB.tgl(wo.garansiSampai) + ".")}>Kirim follow-up WA</a>
      <${KB.Btn} cls="pri" onClick=${() => KB.woUpdate(wo, { followUp: { ...fu, done: true, tDone: Date.now() } }, "Follow-up selesai")}>Tandai sudah follow-up</${KB.Btn}>`;
  }
  else return null;
  return html`<div class="next"><div><div class="t">Langkah berikutnya</div><h3>${t}</h3><p class="small muted" style="margin-top:2px">${d}</p></div><div class="row">${acts}</div>
    ${m === "doc" && html`<${KB.DocModal} title=${"Estimasi " + wo.no} text=${KB.docEstimasi(wo)} filename=${"Estimasi-" + wo.no + ".txt"} make=${c => KB.docAt(c, KB.docEstimasi, wo)} telp=${p.telp} onClose=${() => setM(null)}/>`}
    ${m === "approve" && html`<${ApproveModal} wo=${wo} onClose=${() => setM(null)}/>`}
    ${m === "approveWA" && html`<${ApproveModal} wo=${wo} via0="WhatsApp" catatan0="Pelanggan membalas SETUJU via WhatsApp" onClose=${() => setM(null)}/>`}
    ${m === "wa" && html`<${KB.KirimWA} wo=${wo} onClose=${() => setM(null)}/>`}
    ${m === "arrive" && html`<${ArriveModal} wo=${wo} onClose=${() => setM(null)} setTab=${setTab}/>`}
    ${m === "start" && html`<${StartModal} wo=${wo} onClose=${() => setM(null)}/>`}
    ${m === "stage" && html`<${StageModal} wo=${wo} onClose=${() => setM(null)}/>`}
    ${m === "serah" && html`<${SerahModal} wo=${wo} onClose=${() => setM(null)}/>`}
  </div>`;
};

const ArriveModal = ({ wo, onClose, setTab }) => {
  const [odo, setOdo] = useState(wo.odometer || 0); const [bbm, setBbm] = useState(wo.bbm || "1/2"); const [baw, setBaw] = useState(wo.bawaan || "");
  const go = async () => { await KB.woStatus(wo, "diterima", { tMasuk: Date.now(), odometer: odo, bbm, bawaan: baw.trim() }); onClose(); setTab("foto"); KB.toast("Kendaraan diterima. Lanjut foto kondisi masuk."); };
  return html`<${KB.Modal} title="Kendaraan sudah datang" sub=${wo.nopol + " · booking " + KB.tglJam(wo.jadwal)} onClose=${onClose}
    foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Terima kendaraan</${KB.Btn}>`}>
    <div class="g2"><${KB.F} l="Odometer (km)"><${KB.Money} autoFocus value=${odo} onChange=${setOdo}/></${KB.F}>
      <${KB.F} l="Bahan bakar"><select value=${bbm} onChange=${e => setBbm(e.target.value)}>${["E", "1/4", "1/2", "3/4", "F"].map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
      <${KB.F} l="Barang bawaan di mobil" cls="span2"><input value=${baw} onChange=${e => setBaw(e.target.value)} placeholder="dongkrak, ban serep, payung"/></${KB.F}></div>
    ${wo.keluhan && html`<div class="note">Keluhan saat booking: ${wo.keluhan}</div>`}
  </${KB.Modal}>`;
};

const ApproveModal = ({ wo, onClose, via0, catatan0 }) => {
  const pb = wo.pembayar || {}, p = KB.pelangganOf(wo);
  const [r, setR] = useState("setuju"); const [oleh, setOleh] = useState(pb.jenis === "asuransi" ? (KB.mitraOf(pb.mitraId) || {}).nama || "" : p.nama || "");
  const [via, setVia] = useState(via0 || "Tanda tangan langsung"); const [cat, setCat] = useState(catatan0 || ""); const [noSpk, setNoSpk] = useState(pb.noKlaim || "");
  const pad = useRef(null);
  const save = async () => {
    const t = Date.now(); let ttd = null;
    if (via === "Tanda tangan langsung" && r === "setuju" && pad.current) { const b = await pad.current.blob(); if (b) ttd = await KB.upload(b); }
    const c = KB.woCalc(wo);
    const rec = { hasil: r, oleh, via, catatan: cat, t, nilai: c.total, uid: (KB.get().me || {}).id || "", ...(ttd ? { ttd } : {}) };
    const hist = [...((wo.approval && wo.approval.riwayat) || []), rec];
    if (r === "setuju") {
      const patch = { approval: { ...rec, revisi: false, riwayat: hist, itemsDisetujui: (wo.items || []).map(i => i.id) }, pembayar: { ...pb, noKlaim: noSpk } };
      if (wo.status === "menunggu") await KB.woStatus(wo, "antre", patch); else await KB.woUpdate(wo, patch, "Persetujuan tambahan dicatat");
      KB.toast("Persetujuan dicatat");
    } else if (r === "revisi") { await KB.woStatus(wo, "estimasi", { approval: { ...(wo.approval || {}), riwayat: hist } }); KB.toast("Kembali ke estimasi untuk direvisi"); }
    else { await KB.woStatus(wo, "batal", { approval: { ...rec, riwayat: hist } }); KB.toast("Estimasi ditolak, WO ditutup"); }
    onClose();
  };
  return html`<${KB.Modal} title="Catat persetujuan estimasi" sub=${"Nilai estimasi " + KB.rp(KB.woCalc(wo).total)} onClose=${onClose}
    foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${save} disabled=${!oleh.trim()}>Simpan</${KB.Btn}>`}>
    <${KB.Seg} val=${r} set=${setR} opts=${[["setuju", "Disetujui"], ["revisi", "Minta revisi"], ["tolak", "Ditolak"]]}/>
    <div class="g2">
      <${KB.F} l="Disetujui / dijawab oleh"><input value=${oleh} onChange=${e => setOleh(e.target.value)}/></${KB.F}>
      <${KB.F} l="Melalui"><select value=${via} onChange=${e => setVia(e.target.value)}>${["Tanda tangan langsung", "WhatsApp", "Telepon", "Email", "SPK asuransi", "Portal asuransi"].map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
      ${pb.jenis && pb.jenis !== "pribadi" && html`<${KB.F} l="No. SPK / surat persetujuan"><input value=${noSpk} onChange=${e => setNoSpk(e.target.value)}/></${KB.F}>`}
      <${KB.F} l="Catatan" cls="spanall"><input value=${cat} onChange=${e => setCat(e.target.value)} placeholder=${r === "tolak" ? "alasan ditolak" : "mis. setuju kecuali ganti lampu"}/></${KB.F}>
    </div>
    ${r === "setuju" && via === "Tanda tangan langsung" && html`<div class="stack" style="gap:6px"><div class="row" style="justify-content:space-between;align-items:center"><span class="small muted">Tanda tangan pelanggan</span><button class="btn sm" onClick=${() => pad.current && pad.current.clear()}>Ulangi</button></div><${KB.SignPad} onReady=${x => pad.current = x}/></div>`}
  </${KB.Modal}>`;
};

const pickStaff = (list, val, set) => html`<div class="row" style="gap:6px 14px">${list.length ? list.map(m => html`<label key=${m.id} class="ck"><input type="checkbox" checked=${val.includes(m.id)} onChange=${e => set(e.target.checked ? [...val, m.id] : val.filter(x => x !== m.id))}/>${m.nama}${m.keahlian ? html` <span class="muted small">(${KB.keahlian(m.keahlian)})</span>` : ""}</label>`) : html`<span class="muted small">Belum ada daftar mekanik. Tambahkan di Pengaturan.</span>`}</div>`;

const StartModal = ({ wo, onClose }) => {
  const s = KB.useStore();
  const [tahap, setTahap] = useState(KB.PROD.find(p => (wo.items || []).some(i => (i.kategori || "").toLowerCase().includes(p.k)))?.k || "body");
  const [mek, setMek] = useState(wo.mekanik || []); const [stall, setStall] = useState(wo.stall || "");
  const parts = (wo.items || []).filter(i => i.tipe === "part" && (i.qty || 0) > (i.keluar || 0));
  const kurang = parts.filter(i => { const b = s.barang.find(x => x.id === i.refId); return !b || (b.stok || 0) < (i.qty - (i.keluar || 0)); });
  const busy = (s.master.stall || []).filter(x => s.wo.some(w => w.id !== wo.id && w.stall === x && KB.isProd(w.status)));
  const go = async () => {
    if (kurang.length) return KB.toast("Stok belum cukup untuk: " + kurang.map(i => i.nama).join(", "));
    await KB.issueParts(wo);
    const fresh = KB.get().wo.find(w => w.id === wo.id) || wo;
    await KB.woStatus(fresh, tahap, { mekanik: mek, stall, tMulai: wo.tMulai || Date.now() });
    KB.toast("Pengerjaan dimulai"); onClose();
  };
  return html`<${KB.Modal} title="Mulai pengerjaan" onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Keluarkan part & mulai</${KB.Btn}>`}>
    <${KB.F} l="Tahap pertama"><select value=${tahap} onChange=${e => setTahap(e.target.value)}>${KB.PROD.map(p => html`<option key=${p.k} value=${p.k}>${p.n}</option>`)}</select></${KB.F}>
    <${KB.F} l="Stall / bay"><select value=${stall} onChange=${e => setStall(e.target.value)}><option value="">—</option>${(s.master.stall || []).map(x => html`<option key=${x} value=${x}>${x}${busy.includes(x) ? " (terpakai)" : ""}</option>`)}</select></${KB.F}>
    <div class="stack" style="gap:6px"><span class="small muted" style="font-weight:600">Mekanik / tukang yang mengerjakan (SPK)</span>${pickStaff(s.master.mekanik || [], mek, setMek)}</div>
    <div><h3>Sparepart yang dikeluarkan</h3>
      ${parts.length ? html`<table style="margin-top:6px"><tbody>${parts.map(i => { const b = s.barang.find(x => x.id === i.refId) || {}; const need = i.qty - (i.keluar || 0); return html`<tr key=${i.id}><td>${i.nama}</td><td class="n">${KB.qty(need)} ${b.satuan || ""}</td><td class="n">${(b.stok || 0) >= need ? html`<${KB.Chip} c="ok">stok ${KB.qty(b.stok)}</${KB.Chip}>` : html`<${KB.Chip} c="bad">stok ${KB.qty(b.stok || 0)}</${KB.Chip}>`}</td></tr>`; })}</tbody></table>`
        : html`<p class="muted small" style="margin-top:4px">Tidak ada sparepart yang perlu dikeluarkan.</p>`}
      ${kurang.length > 0 && html`<div class="note bad" style="margin-top:8px">Stok kurang. Buat PO di menu Inventori → Pembelian, terima barangnya, lalu mulai pengerjaan.</div>`}
    </div>
  </${KB.Modal}>`;
};

const StageModal = ({ wo, onClose }) => {
  const idx = KB.PROD.findIndex(p => p.k === wo.status);
  const opts = [...KB.PROD.filter((p, i) => i !== idx), { k: "qc", n: "Selesai dikerjakan → QC" }];
  const next = KB.PROD[idx + 1] ? KB.PROD[idx + 1].k : "qc";
  const [to, setTo] = useState(next);
  return html`<${KB.Modal} title="Pindah tahap" sub=${"Sekarang: " + KB.st(wo.status).n + " sejak " + KB.durasi(Date.now() - (wo.tStatus || wo.tMasuk)) + " lalu"} onClose=${onClose}
    foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${async () => { await KB.woStatus(wo, to); onClose(); }}>Pindahkan</${KB.Btn}>`}>
    <div class="stack" style="gap:8px">${opts.map(o => html`<label key=${o.k} class="ck" style="padding:10px;border:1px solid var(--line);border-radius:8px"><input type="radio" name="tahap" checked=${to === o.k} onChange=${() => setTo(o.k)}/>${o.n}${o.k === next ? html` <${KB.Chip} c="acc">berikutnya</${KB.Chip}>` : ""}</label>`)}</div>
  </${KB.Modal}>`;
};

const SerahModal = ({ wo, onClose }) => {
  const s = KB.useStore(); const p = KB.pelangganOf(wo);
  const [oleh, setOleh] = useState(p.nama || ""); const [gar, setGar] = useState(s.cfg.garansiHari || 7); const [fu, setFu] = useState(3);
  const go = async () => {
    const t = Date.now();
    await KB.woStatus(wo, "diserahkan", { tSerah: t, diserahkanKepada: oleh, garansiSampai: t + gar * KB.DAY, followUp: { t: KB.sod(t) + fu * KB.DAY, done: false } });
    if (wo.odometer) KB.db().doc("kendaraan/" + wo.kendaraanId).update({ odometer: wo.odometer, servisTerakhir: t }).catch(() => {});
    else KB.db().doc("kendaraan/" + wo.kendaraanId).update({ servisTerakhir: t }).catch(() => {});
    KB.toast("Kendaraan diserahkan"); onClose();
  };
  return html`<${KB.Modal} title="Serah terima kendaraan" onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Serahkan</${KB.Btn}>`}>
    <div class="g3"><${KB.F} l="Diserahkan kepada"><input value=${oleh} onChange=${e => setOleh(e.target.value)}/></${KB.F}>
      <${KB.F} l="Garansi pekerjaan (hari)"><${KB.Money} value=${gar} onChange=${setGar}/></${KB.F}>
      <${KB.F} l="Follow-up setelah (hari)"><${KB.Money} value=${fu} onChange=${setFu}/></${KB.F}></div>
    ${wo.bawaan && html`<div class="note">Cocokkan barang bawaan: ${wo.bawaan}</div>`}
  </${KB.Modal}>`;
};

/* Tabs */
/* What the customer sees on /pantau: link to send, promised finish time, what we are waiting for, a short message */
const KENDALA_CEPAT = ["Menunggu sparepart dari supplier", "Menunggu persetujuan asuransi", "Pekerjaan cukup panjang, mobil menginap", "Menunggu cat kering sempurna", "Ada temuan kerusakan tambahan, sedang kami cek"];
const keLokal = ms => { if (!ms) return ""; const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const PantauPanel = ({ wo }) => {
  const s = KB.useStore(); const pt = wo.pantau || {}; const p = KB.pelangganOf(wo);
  const [f, setF] = useState({ selesai: keLokal(pt.selesai), kendala: pt.kendala || "", pesan: pt.pesan || "" });
  useEffect(() => setF({ selesai: keLokal(pt.selesai), kendala: pt.kendala || "", pesan: pt.pesan || "" }), [wo.id, pt.selesai, pt.kendala, pt.pesan]);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const url = KB.pantauUrl(wo), aktif = KB.isActive(wo) || wo.status === "diserahkan";
  const ubah = JSON.stringify(f) !== JSON.stringify({ selesai: keLokal(pt.selesai), kendala: pt.kendala || "", pesan: pt.pesan || "" });
  const simpan = async () => {
    const t = f.selesai ? new Date(f.selesai).getTime() : null;
    if (t && t < Date.now() - 3600000) return KB.toast("Janji selesai sudah lewat. Isi waktu yang akan datang, atau kosongkan.");
    await KB.woUpdate(wo, { pantau: { selesai: t, kendala: f.kendala.trim(), pesan: f.pesan.trim(), t: Date.now() } }, "Info untuk pelanggan diperbarui");
    KB.toast("Tersimpan. Halaman pantau pelanggan langsung berubah.");
  };
  const pesanWA = () => "Halo " + (p.nama || "") + ", mobil " + wo.nopol + " sedang kami tangani di " + (s.cfg.nama || "bengkel kami") + ". Anda bisa memantau tahap pengerjaan dan perkiraan selesainya di sini:\n" + url + "\nTerima kasih.";
  if (!aktif) return null;
  return html`<div class="panel stack" id="panel-pantau" style="gap:12px;scroll-margin-top:12px">
    <div class="hd"><div><h2>Halaman pantau pelanggan</h2><p class="muted small">Pelanggan melihat tahap pengerjaan, perkiraan selesai, dan kendala dari HP-nya, tanpa perlu menelepon.</p></div></div>
    ${!url ? (s.canWrite && html`<div><${KB.Btn} cls="pri" onClick=${() => KB.woUpdate(wo, { pantauId: KB.token() }, "Buat link pantau")}>Buat link pantau</${KB.Btn}></div>`) : html`
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${p.telp && html`<a class="btn sm wa" style="background:var(--whatsapp);border-color:var(--whatsapp);color:#fff" target="_blank" rel="noopener" href=${KB.waLink(p.telp, pesanWA())}><${KB.Icon} n="wa"/> Kirim link ke pelanggan</a>`}
        <button class="btn sm" onClick=${() => { KB.copy(url); }}>Salin link</button>
        <a class="btn sm ghost" href=${url} target="_blank" rel="noopener">Lihat seperti pelanggan ↗</a>
      </div>
      ${/^https?:\/\/(localhost|127\.|192\.168\.)/.test(url) && html`<p class="small" style="color:var(--warning-700)">Link ini baru bisa dibuka pelanggan setelah ERP dipasang di kilauberlian.com.</p>`}
      ${KB.isActive(wo) && s.canWrite && html`
        <div class="g2">
          <${KB.F} l="Janji selesai (boleh kosong)" hint="Kosong = dihitung otomatis dari jam kerja jasa"><input type="datetime-local" value=${f.selesai} onChange=${e => set("selesai", e.target.value)}/></${KB.F}>
          <${KB.F} l="Kendala yang sedang ditunggu (boleh kosong)" hint="Sparepart yang stoknya kurang sudah tampil otomatis"><input value=${f.kendala} maxLength="240" onChange=${e => set("kendala", e.target.value)} placeholder="mis. menunggu persetujuan asuransi"/></${KB.F}>
        </div>
        <div class="row" style="gap:6px;flex-wrap:wrap">${KENDALA_CEPAT.map(k => html`<button key=${k} type="button" class="chip" style="cursor:pointer" onClick=${() => set("kendala", k)}>+ ${k}</button>`)}</div>
        <${KB.F} l="Pesan untuk pelanggan (boleh kosong)"><textarea rows="2" maxLength="400" value=${f.pesan} onChange=${e => set("pesan", e.target.value)} placeholder="mis. Bumper sudah dicat, besok pagi dipoles dan dipasang kembali."></textarea></${KB.F}>
        <div class="row" style="gap:8px;align-items:center"><${KB.Btn} cls="pri" disabled=${!ubah} onClick=${simpan}>Simpan info pelanggan</${KB.Btn}>${pt.t && html`<span class="small muted">Terakhir diubah ${KB.tglJam(pt.t)}</span>`}</div>`}`}
  </div>`;
};

const Ringkasan = ({ wo }) => {
  const s = KB.useStore(); const k = KB.kendaraanOf(wo), p = KB.pelangganOf(wo), pb = wo.pembayar || {}, c = KB.woCalc(wo);
  const hist = s.wo.filter(w => w.kendaraanId === wo.kendaraanId && w.id !== wo.id);
  const Row = (l, v) => v ? html`<tr><th style="width:40%;background:none">${l}</th><td>${v}</td></tr>` : null;
  return html`<div class="g2">
    <div class="panel"><h2>Kendaraan & pelanggan</h2><table style="margin-top:8px"><tbody>
      ${Row("No. polisi", wo.nopol)}${Row("Kendaraan", KB.kendLabel(k))}${Row("Warna", k.warna)}${Row("No. rangka", k.vin)}${Row("No. mesin", k.noMesin)}
      ${Row("Odometer", wo.odometer ? KB.rpS(wo.odometer) + " km" : "")}${Row("BBM", wo.bbm)}${Row("Pemilik", p.nama)}${Row("HP/WA", p.telp)}${Row("Alamat", p.alamat)}${Row("NPWP", p.npwp)}
    </tbody></table></div>
    <div class="stack">
      <${PantauPanel} wo=${wo}/>
      <div class="panel"><h2>Keluhan & penerimaan</h2><p style="margin-top:8px;white-space:pre-wrap">${wo.keluhan || "–"}</p>
        ${wo.bawaan && html`<p class="small muted" style="margin-top:8px">Barang bawaan: ${wo.bawaan}</p>`}
        <p class="small muted" style="margin-top:4px">SA: ${wo.sa || "–"} · Stall: ${wo.stall || "–"} · Mekanik: ${(wo.mekanik || []).map(KB.mekNama).join(", ") || "–"}</p></div>
      <div class="panel"><h2>Pembayar</h2><table style="margin-top:8px"><tbody>
        ${Row("Jenis", KB.pembayarLabel(wo))}${Row("No. polis", pb.noPolis)}${Row("No. klaim / SPK", pb.noKlaim)}${Row("Own risk", pb.ownRisk ? KB.rp(pb.ownRisk) : "")}
        ${Row("Nilai estimasi", c.total ? KB.rp(c.total) : "")}${Row("Persetujuan", wo.approval && wo.approval.hasil === "setuju" ? wo.approval.oleh + " via " + wo.approval.via + ", " + KB.tglJam(wo.approval.t) : "")}
        ${wo.approval && wo.approval.ttd ? Row("Tanda tangan", html`<img src=${KB.blobUrl(wo.approval.ttd)} alt="Tanda tangan" style="max-height:70px;background:#fff;border-radius:4px"/>`) : null}
      </tbody></table></div>
      <div class="panel"><h2>Riwayat servis kendaraan ini</h2>
        ${hist.length ? html`<div class="stack" style="margin-top:8px;gap:6px">${hist.slice(0, 8).map(w => html`<button key=${w.id} class="wocard" onClick=${() => KB.go("wo", { id: w.id })}><span>${KB.tgl(w.tMasuk)} · ${w.no}<br/><span class="muted small">${(w.items || []).slice(0, 3).map(i => i.nama).join(", ") || w.keluhan}</span></span><span class="num small">${KB.rp(KB.woCalc(w).total)}</span></button>`)}</div>` : html`<p class="muted small" style="margin-top:6px">Kunjungan pertama.</p>`}</div>
    </div></div>`;
};

const FotoTab = ({ wo }) => {
  const s = KB.useStore();
  const add = g => async ids => { const fresh = KB.get().wo.find(w => w.id === wo.id) || wo; const foto = { masuk: [], proses: [], selesai: [], ...(fresh.foto || {}) }; foto[g] = [...(foto[g] || []), ...ids.map(id => ({ id, t: Date.now(), uid: (s.me || {}).id || "" }))]; await KB.woUpdate(fresh, { foto }, "Tambah foto " + g); };
  const rm = g => async p => { const foto = { ...(wo.foto || {}) }; foto[g] = (foto[g] || []).filter(x => x.id !== p.id); await KB.woUpdate(wo, { foto }, "Hapus foto " + g); };
  const can = s.canWrite && !!KB.cap.assets;
  return html`<div class="stack">
    ${!KB.cap.assets && html`<div class="note warn">Penyimpanan foto belum tersedia untuk akun Anda. Minta pemilik memberi akses Contributor atau Editor.</div>`}
    ${[["masuk", "Kondisi saat masuk (sebelum)", "Foto keempat sisi, dasbor (odometer & BBM), dan setiap kerusakan."], ["proses", "Proses pengerjaan", "Foto setelah bongkar, ketok, dempul, dan sebelum cat."], ["selesai", "Hasil akhir (sesudah)", "Foto dari sudut yang sama dengan foto sebelum, untuk pelanggan dan asuransi."]].map(([g, t, h]) => html`
      <div class="panel" key=${g}><div class="hd"><div><h2>${t}</h2><p class="muted small">${h}</p></div></div>
        <${KB.Photos} items=${(wo.foto || {})[g] || []} canAdd=${can} onAdd=${add(g)} onRemove=${s.canWrite ? rm(g) : null} label=${t}/></div>`)}
  </div>`;
};

const Kerja = ({ wo }) => {
  const s = KB.useStore();
  const [mek, setMek] = useState(wo.mekanik || []); const [stall, setStall] = useState(wo.stall || ""); const [cat, setCat] = useState(wo.catatanKerja || "");
  const dirty = JSON.stringify(mek) !== JSON.stringify(wo.mekanik || []) || stall !== (wo.stall || "") || cat !== (wo.catatanKerja || "");
  const qc = wo.qc || {};
  const [checks, setChecks] = useState(qc.items || {});
  useEffect(() => { setChecks(qc.items || {}); }, [JSON.stringify(qc.items || {})]);
  const allOk = KB.QC.every(x => checks[x]);
  const parts = (wo.items || []).filter(i => i.tipe === "part");
  const pending = parts.filter(i => (i.qty || 0) > (i.keluar || 0));
  const toggle = x => { const n = { ...checks, [x]: !checks[x] }; setChecks(n); KB.woUpdate(wo, { qc: { ...qc, items: n } }).catch(KB.err); };
  const lulus = async () => {
    await KB.woStatus(wo, "selesai", { qc: { ...qc, lulus: true, t: Date.now(), uid: (s.me || {}).id || "" } });
    KB.toast("QC lulus. Lanjut buat invoice."); KB.go("wo", { id: wo.id, tab: "invoice" });
  };
  const canEdit = s.canWrite && KB.isActive(wo);
  return html`<div class="g2">
    <div class="stack">
      <div class="panel"><h2>Tim & stall</h2>
        <div class="stack" style="margin-top:10px">
          <div class="stack" style="gap:6px"><span class="small muted" style="font-weight:600">Mekanik / tukang (SPK)</span>${pickStaff(s.master.mekanik || [], mek, canEdit ? setMek : () => {})}</div>
          <${KB.F} l="Stall / bay"><select disabled=${!canEdit} value=${stall} onChange=${e => setStall(e.target.value)}><option value="">—</option>${(s.master.stall || []).map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
          <${KB.F} l="Catatan pengerjaan"><textarea disabled=${!canEdit} value=${cat} onChange=${e => setCat(e.target.value)} placeholder="temuan saat bongkar, kode warna cat, dll."></textarea></${KB.F}>
          ${canEdit && html`<div><${KB.Btn} cls="pri" disabled=${!dirty} onClick=${() => KB.woUpdate(wo, { mekanik: mek, stall, catatanKerja: cat }, "Ubah tim/stall")}>Simpan</${KB.Btn}></div>`}
        </div></div>
      <div class="panel"><div class="hd"><h2>Sparepart di WO</h2>
        ${canEdit && pending.length > 0 && (wo.approval || {}).hasil === "setuju" && html`<${KB.Btn} cls="sm" onClick=${async () => { const n = await KB.issueParts(wo); KB.toast(n ? n + " item dikeluarkan dari stok" : "Tidak ada yang perlu dikeluarkan"); }}>Keluarkan semua</${KB.Btn}>`}</div>
        ${parts.length ? html`<table><thead><tr><th>Item</th><th class="n">Perlu</th><th class="n">Keluar</th></tr></thead><tbody>${parts.map(i => html`<tr key=${i.id}><td>${i.nama}</td><td class="n">${KB.qty(i.qty)}</td><td class="n">${(i.keluar || 0) >= i.qty ? html`<${KB.Chip} c="ok">${KB.qty(i.keluar)}</${KB.Chip}>` : html`<${KB.Chip} c="warn">${KB.qty(i.keluar || 0)}</${KB.Chip}>`}</td></tr>`)}</tbody></table>` : html`<p class="muted small">Belum ada sparepart di estimasi.</p>`}
        ${!(wo.approval && wo.approval.hasil === "setuju") && parts.length > 0 && html`<p class="muted small" style="margin-top:8px">Part dikeluarkan setelah estimasi disetujui.</p>`}
      </div>
    </div>
    <div class="panel"><div class="hd"><h2>Checklist QC</h2>${qc.lulus ? html`<${KB.Chip} c="ok">Lulus ${KB.tglJam(qc.t)}</${KB.Chip}>` : ""}</div>
      <div class="stack" style="gap:8px">${KB.QC.map(x => html`<label key=${x} class="ck" style="padding:10px;border:1px solid var(--line);border-radius:8px"><input type="checkbox" disabled=${!s.canWrite || wo.status !== "qc"} checked=${!!checks[x]} onChange=${() => toggle(x)}/>${x}</label>`)}</div>
      ${wo.status === "qc" && s.canWrite ? html`<div class="row" style="margin-top:12px">
          <${KB.Btn} cls="pri" disabled=${!allOk} onClick=${lulus}>Lulus QC</${KB.Btn}>
          <button class="btn" onClick=${() => KB.woStatus(wo, "body")}>Kembalikan ke pengerjaan</button></div>
          ${!allOk && html`<p class="muted small" style="margin-top:6px">Centang semua poin untuk meluluskan QC.</p>`}`
        : !qc.lulus && html`<p class="muted small" style="margin-top:10px">Checklist aktif saat WO masuk tahap QC.</p>`}
    </div>
  </div>`;
};

const Riwayat = ({ wo }) => {
  const [names, setNames] = useState({});
  const ids = [...new Set((wo.timeline || []).map(t => t.uid).filter(Boolean))];
  useEffect(() => { if (KB.cap.user && ids.length) KB.cap.user.profiles(ids).then(setNames).catch(() => {}); }, [ids.join()]);
  const ev = [
    ...(wo.timeline || []).map(t => ({ t: t.t, x: "Status: " + KB.st(t.s).n, u: t.uid })),
    ...(((wo.approval || {}).riwayat) || []).map(a => ({ t: a.t, x: "Persetujuan: " + a.hasil + " oleh " + a.oleh + " via " + a.via + " (" + KB.rp(a.nilai) + ")" + (a.catatan ? " · " + a.catatan : ""), u: a.uid })),
    ...(wo.bayar || []).map(b => ({ t: b.t, x: "Pembayaran " + KB.rp(b.jumlah) + " dari " + b.nama + " (" + b.metode + ")", u: b.uid })),
    ...(wo.invoice ? [{ t: wo.invoice.t, x: "Invoice " + wo.invoice.no + " " + KB.rp(wo.invoice.total), u: wo.invoice.uid }] : [])
  ].sort((a, b) => b.t - a.t);
  const tl = (wo.timeline || []);
  const dur = tl.map((t, i) => [t.s, (tl[i + 1] ? tl[i + 1].t : (KB.isActive(wo) ? Date.now() : t.t)) - t.t]).filter(x => x[1] > 0);
  return html`<div class="g2">
    <div class="panel"><h2>Aktivitas</h2><div class="tw" style="margin-top:8px"><table><tbody>${ev.map((e, i) => html`<tr key=${i}><td class="mono small" style="white-space:nowrap">${KB.tglJam(e.t)}</td><td>${e.x}${e.u && names[e.u] && names[e.u].name ? html`<div class="muted small">${names[e.u].name}</div>` : ""}</td></tr>`)}</tbody></table></div></div>
    <div class="panel"><h2>Waktu per tahap</h2><div style="margin-top:12px"><${KB.Rank} items=${dur.map(([k, v]) => [KB.st(k).n, v / 3600000])} fmt=${v => KB.durasi(v * 3600000)}/></div>
      ${wo.tSelesai && html`<p class="small" style="margin-top:12px">Total waktu masuk → selesai: <b>${KB.durasi(wo.tSelesai - wo.tMasuk)}</b></p>`}</div>
  </div>`;
};

/* ---------- Production board ---------- */
KB.BoardPage = () => {
  const s = KB.useStore(); const [mf, setMf] = useState("");
  const lanes = [{ k: "antre", n: "Antre" }, ...KB.PROD, { k: "qc", n: "QC" }, { k: "selesai", n: "Siap diambil" }];
  const order = lanes.map(l => l.k);
  const list = s.wo.filter(w => order.includes(w.status) && (!mf || (w.mekanik || []).includes(mf)));
  const move = async (w, dir) => {
    const i = order.indexOf(w.status), to = order[i + dir];
    if (!to) return;
    if (w.status === "antre" && dir > 0) { if (w.approval && w.approval.revisi) return KB.toast("Perlu persetujuan tambahan dulu"); await KB.issueParts(w); }
    if (to === "selesai") return KB.go("wo", { id: w.id, tab: "kerja" });
    if (w.status === "selesai") return KB.toast("WO sudah lulus QC");
    const fresh = KB.get().wo.find(x => x.id === w.id) || w;
    await KB.woStatus(fresh, to);
  };
  const stalls = s.master.stall || [];
  return html`<div class="page">
    <div class="ph"><div><h1>Papan Produksi</h1><p class="sub">Posisi setiap mobil di lantai bengkel. Tekan ▸ bila tahap selesai, ◂ bila perlu kembali.</p></div>
      <${KB.F} l="Tampilkan mekanik"><select value=${mf} onChange=${e => setMf(e.target.value)}><option value="">Semua</option>${(s.master.mekanik || []).map(m => html`<option key=${m.id} value=${m.id}>${m.nama}</option>`)}</select></${KB.F}></div>
    ${stalls.length > 0 && html`<div class="panel"><h3>Stall</h3><div class="row" style="margin-top:8px;gap:8px">${stalls.map(x => { const w = s.wo.find(w => w.stall === x && KB.isProd(w.status)); return html`<span key=${x} class=${"chip " + (w ? "acc" : "ok")} style="padding:6px 10px;font-size:13px">${x}: ${w ? w.nopol + " · " + KB.st(w.status).n : "kosong"}</span>`; })}</div></div>`}
    <div class="board">${lanes.map(l => { const items = list.filter(w => w.status === l.k); return html`<div class="lane" key=${l.k}>
      <h3>${l.n} <span class="chip">${items.length}</span></h3>
      ${!items.length && html`<p class="muted small" style="padding:0 4px">Kosong</p>`}
      ${items.map(w => html`<div class="bcard" key=${w.id}>
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center"><${KB.Nopol} v=${w.nopol}/><span class="muted small">${KB.durasi(Date.now() - (w.tStatus || w.tMasuk))}</span></div>
        <b style="cursor:pointer" onClick=${() => KB.go("wo", { id: w.id })}>${w.kendLabel}</b>
        <span class="muted">${(w.mekanik || []).map(KB.mekNama).filter(Boolean).join(", ") || "belum ada mekanik"}${w.stall ? " · " + w.stall : ""}</span>
        <span class="muted">${KB.qty(KB.woCalc(w).jam)} jam kerja · ${KB.pembayarLabel(w)}</span>
        ${w.approval && w.approval.revisi && html`<${KB.Chip} c="warn">perlu persetujuan tambahan</${KB.Chip}>`}
        ${s.canWrite && html`<div class="mv"><${KB.Btn} cls="sm" title="Kembalikan ke tahap sebelumnya" disabled=${l.k === "antre" || l.k === "selesai"} onClick=${() => move(w, -1)}>◂</${KB.Btn}>${l.k === "selesai" ? html`<button class="btn sm pri" title="Buka WO untuk invoice, pembayaran, dan serah terima" onClick=${() => KB.go("wo", { id: w.id })}>Buka WO</button>` : html`<${KB.Btn} cls="sm pri" title="Tahap ini selesai, pindah ke tahap berikutnya" onClick=${() => move(w, 1)}>${l.k === "qc" ? "Cek QC ▸" : "Selesai ▸"}</${KB.Btn}>`}</div>`}
      </div>`)}</div>`; })}</div>
  </div>`;
};
})();
