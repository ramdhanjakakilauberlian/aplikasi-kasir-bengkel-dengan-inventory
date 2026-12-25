/* Core: helpers, store, data layer, accounting & tax rules */
(function(){
"use strict";
const KB = window.KB = {};
const cssObj = str => { const o = {}; str.split(";").forEach(d => { const i = d.indexOf(":"); if (i < 0) return; const k = d.slice(0, i).trim(), v = d.slice(i + 1).trim(); if (!k) return; o[k.startsWith("--") ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v; }); return o; };
const h = (type, props, ...kids) => {
  if (props) {
    if (typeof props.style === "string") props.style = cssObj(props.style);
    if ("class" in props) { props.className = props.class; delete props.class; }
  }
  return React.createElement(type, props, ...kids);
};
KB.html = htm.bind(h);

/* ---------- format & parse ---------- */
const pad = n => String(n).padStart(2, "0");
KB.pad = pad;
KB.DAY = 86400000;
KB.int = v => { const n = parseInt(String(v ?? "").replace(/[^\d-]/g, ""), 10); return isFinite(n) ? n : 0; };
KB.dec = v => { const n = parseFloat(String(v ?? "").replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); return isFinite(n) ? n : 0; };
KB.rp = n => (n < 0 ? "-" : "") + "Rp " + Math.abs(Math.round(n || 0)).toLocaleString("id-ID");
KB.rpS = n => Math.round(n || 0).toLocaleString("id-ID");
KB.qty = n => (Math.round((n || 0) * 100) / 100).toLocaleString("id-ID");
KB.pct = n => (isFinite(n) ? (Math.round(n * 10) / 10).toLocaleString("id-ID") : "0") + "%";
KB.ymd = d => { d = new Date(d); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
KB.mkey = ms => { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1); };
KB.tgl = ms => ms ? new Date(ms).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "–";
KB.jam = ms => { const d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
KB.tglJam = ms => ms ? KB.tgl(ms) + " " + KB.jam(ms) : "–";
/* unguessable link for the customer's progress page (32 hex characters) */
KB.token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
KB.pantauUrl = wo => wo && wo.pantauId ? location.origin + "/pantau/" + wo.pantauId : "";
KB.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
KB.sod = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
KB.parseDate = v => v ? new Date(v + "T00:00:00").getTime() : null;
KB.monthStart = (ms, add = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth() + add, 1).getTime(); };
KB.bulanNama = mk => { const [y, m] = mk.split("-"); return new Date(+y, +m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" }); };
KB.months = (from, to) => { const out = []; let d = KB.monthStart(from); while (d < to) { out.push(KB.mkey(d)); d = KB.monthStart(d, 1); } return out; };
KB.durasi = ms => { if (!ms || ms < 0) return "–"; const h = ms / 3600000; if (h < 24) return Math.round(h) + " jam"; return (Math.round(h / 24 * 10) / 10).toLocaleString("id-ID") + " hari"; };
KB.match = (obj, q, fields) => { if (!q) return true; const h = fields.map(f => obj[f] || "").join(" ").toLowerCase(); return q.toLowerCase().split(/\s+/).every(w => h.includes(w)); };
KB.waLink = (telp, text) => { let t = String(telp || "").replace(/\D/g, ""); if (t.startsWith("0")) t = "62" + t.slice(1); return "https://wa.me/" + t + "?text=" + encodeURIComponent(text); };
KB.sleep = ms => new Promise(r => setTimeout(r, ms));
KB.sum = (arr, f) => arr.reduce((a, x) => a + (f ? f(x) : x), 0);
KB.csv = rows => "﻿" + rows.map(r => r.map(v => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\n");

/* ---------- store ---------- */
const store = { state: {
  ready: false, error: null, route: { p: "beranda" },
  cfg: {}, master: {}, pelanggan: [], kendaraan: [], mitra: [], barang: [], jasa: [], supplier: [], wo: [], po: [], antrian: [],
  locks: {}, loaded: {}, role: "staf", canWrite: true, me: null, toast: null, confirm: null, aiImages: false
}, subs: new Set() };
KB.get = () => store.state;
KB.set = patch => { store.state = { ...store.state, ...(typeof patch === "function" ? patch(store.state) : patch) }; store.subs.forEach(f => f()); };
KB.useStore = () => { const [, f] = React.useReducer(x => x + 1, 0); React.useEffect(() => { store.subs.add(f); return () => store.subs.delete(f); }, []); return store.state; };
KB.isManajer = () => store.state.role === "manajer";

let toastTimer;
KB.toast = msg => { clearTimeout(toastTimer); KB.set({ toast: msg }); toastTimer = setTimeout(() => KB.set({ toast: null }), 3200); };
KB.confirm = (title, msg, yes = "Ya, lanjutkan", danger = false) => new Promise(resolve => KB.set({ confirm: { title, msg, yes, danger, resolve } }));
KB.err = e => {
  console.error(e);
  const m = e && e.code === "quota_exceeded" ? "Penyimpanan penuh. Hapus data lama dulu."
    : e && e.message && !e.code ? e.message : "Gagal menyimpan. Periksa koneksi, lalu coba lagi.";
  KB.toast(m);
};
KB.go = (p, extra) => {
  const route = { p, ...(extra || {}) };
  KB.set({ route });
  const h = p === "wo" && route.id ? "wo-" + route.id : p;
  try { if (location.hash.slice(1) !== h) history.replaceState(null, "", "#" + h); } catch (e) { try { location.hash = h; } catch (_) {} }
  window.scrollTo(0, 0);
};
KB.routeFromHash = () => {
  const h = (location.hash || "").slice(1);
  if (!h) return { p: "beranda" };
  if (h.startsWith("wo-")) return { p: "wo", id: h.slice(3) };
  return { p: h };
};

/* ---------- capabilities ---------- */
KB.cap = {};
const use = n => (window.claude && window.claude.use) ? window.claude.use(n) : Promise.resolve(null);
KB.db = () => KB.cap.db;
KB.copy = async text => {
  try { await navigator.clipboard.writeText(text); KB.toast("Teks disalin"); return true; }
  catch (e) { KB.toast("Tidak bisa menyalin otomatis. Pilih teksnya lalu salin manual."); return false; }
};
KB.saveFile = async (filename, data) => {
  if (!KB.cap.downloads) return KB.toast("Unduhan tidak tersedia di tampilan ini");
  try { await KB.cap.downloads.save({ filename, data }); } catch (e) { KB.toast("Unduhan dibatalkan"); }
};
KB.blobUrl = id => ((window.KB_HOST && window.KB_HOST.blob) || "/_blob/") + id;
KB.resizeImage = (file, max = 1600, q = 0.82) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => {
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    c.toBlob(b => b ? resolve(b) : reject(new Error("Gagal memproses foto")), "image/jpeg", q);
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("File bukan gambar yang bisa dibaca")); };
  img.src = url;
});
KB.upload = async blob => {
  if (!KB.cap.assets) throw new Error("Penyimpanan foto tidak tersedia untuk akun ini");
  const r = await KB.cap.assets.upload(blob);
  return r.id;
};
KB.fetchBlob = async id => { const r = await fetch(KB.blobUrl(id)); if (!r.ok) throw new Error("Foto tidak bisa dibaca"); return r.blob(); };

/* ---------- audit & numbering ---------- */
KB.audit = (aksi, ref, detail) => {
  const db = KB.db(); if (!db) return;
  const t = Date.now();
  db.collection("bulan/" + KB.mkey(t) + "/audit").doc().set({ t, uid: (store.state.me || {}).id || "", aksi, ref: ref || "", detail: detail || "" }).catch(e => console.warn("audit", e));
};
/* Counter document guarded by a short lease so two devices never get the same number */
const nextSeq = async (docId, floor) => {
  const ref = KB.db().doc("seq/" + docId), holder = KB.uid();
  for (let i = 0; i < 8; i++) {
    try {
      const r = await ref.acquire({ holder, ttlMs: 5000 });
      if (r.acquired) {
        const s = await ref.get(); const n = Math.max((s.exists && s.data().n) || 0, floor || 0) + 1;
        await ref.set({ n });
        return n;
      }
    } catch (e) { console.warn("seq", e); }
    await KB.sleep(350 + Math.random() * 500);
  }
  return null;
};
KB.nextNo = async prefix => {
  const now = new Date(), ym = String(now.getFullYear()).slice(2) + pad(now.getMonth() + 1);
  const n = await nextSeq(prefix + "-" + ym);
  return prefix + "-" + ym + "-" + (n ? String(n).padStart(4, "0") : Math.random().toString(36).slice(2, 6).toUpperCase());
};
/* Item code made by the system: BRG-00001, BRG-00002, … */
KB.nextKodeBarang = async () => {
  const maks = Math.max(0, ...KB.get().barang.map(b => /^BRG-(\d+)$/.exec(b.kode || "")).filter(Boolean).map(m => +m[1]));
  const n = await nextSeq("BRG", maks);
  return n ? "BRG-" + String(n).padStart(5, "0") : "BRG-" + Date.now().toString(36).toUpperCase();
};

/* ---------- Chart of accounts & journals ---------- */
KB.COA = [
  ["1101", "Kas", "aset"], ["1102", "Bank (transfer/QRIS/VA)", "aset"], ["1201", "Piutang Usaha", "aset"],
  ["1301", "Persediaan Sparepart & Bahan", "aset"], ["1401", "PPN Masukan", "aset"], ["1402", "PPh 23 Dibayar Dimuka", "aset"],
  ["2101", "Utang Usaha", "kewajiban"], ["2201", "PPN Keluaran", "kewajiban"], ["3101", "Modal Pemilik", "modal"],
  ["4101", "Pendapatan Jasa", "pendapatan"], ["4102", "Pendapatan Sparepart", "pendapatan"], ["4201", "Diskon Penjualan", "kontra"],
  ["5101", "HPP Sparepart & Bahan", "beban"], ["5102", "Selisih Persediaan", "beban"],
  ["6101", "Beban Gaji & Upah", "beban"], ["6102", "Beban Sewa", "beban"], ["6103", "Beban Listrik, Air & Internet", "beban"],
  ["6104", "Beban Peralatan & Perawatan", "beban"], ["6105", "Beban Pajak", "beban"], ["6199", "Beban Operasional Lain", "beban"]
].map(([k, n, t]) => ({ k, n, t, debitNormal: ["aset", "beban", "kontra"].includes(t) }));
KB.akun = k => KB.COA.find(a => a.k === k) || { k, n: k, t: "?" , debitNormal: true };
KB.akunKas = metode => metode === "Tunai" ? "1101" : "1102";
KB.locked = ms => !!store.state.locks[KB.mkey(ms)];
KB.journal = async (t, ref, ket, lines, src) => {
  lines = lines.filter(l => Math.round(l.d || 0) || Math.round(l.k || 0)).map(l => ({ a: l.a, d: Math.round(l.d || 0), k: Math.round(l.k || 0) }));
  if (!lines.length) return;
  const D = KB.sum(lines, l => l.d), K = KB.sum(lines, l => l.k);
  if (D !== K) throw new Error("Jurnal tidak seimbang (" + KB.rp(D) + " vs " + KB.rp(K) + ")");
  if (KB.locked(t)) throw new Error("Periode " + KB.bulanNama(KB.mkey(t)) + " sudah ditutup. Minta manajer membuka kunci periode.");
  const j = { t, ref: ref || "", ket, src: src || "", lines, uid: (store.state.me || {}).id || "" };
  const ref_ = KB.db().collection("bulan/" + KB.mkey(t) + "/jurnal").doc();
  await ref_.set(j);
  if (KB.onJournal) KB.onJournal({ id: ref_.id, _m: KB.mkey(t), ...j });
};
KB.loadMonths = async (sub, from, to, extra) => {
  const out = [];
  for (const m of KB.months(from, to)) {
    let q = KB.db().collection("bulan/" + m + "/" + sub).where("t", ">=", from).where("t", "<", to);
    const s = await q.limit(5000).get();
    if (s.docs.length >= 5000) console.warn("Lebih dari 5000 " + sub + " di " + m + "; sebagian tidak termuat");
    s.docs.forEach(d => out.push({ id: d.id, _m: m, ...d.data() }));
  }
  return out.sort((a, b) => a.t - b.t);
};

/* ---------- Inventory movement ---------- */
KB.stokMove = async (barangId, delta, jenis, ket, ref, extra) => {
  const b = store.state.barang.find(x => x.id === barangId);
  if (!b) throw new Error("Barang tidak ditemukan");
  const akhir = Math.round(((b.stok || 0) + delta) * 1000) / 1000;
  const t = Date.now();
  await KB.db().doc("barang/" + b.id).update({ stok: akhir, ...(extra || {}) });
  await KB.db().collection("bulan/" + KB.mkey(t) + "/stok").doc().set({ t, barangId: b.id, kode: b.kode || "", nama: b.nama, jenis, qty: delta, stokAkhir: akhir, ket: ket || "", ref: ref || "", uid: (store.state.me || {}).id || "" });
  // keep local store fresh for chained moves before the snapshot lands
  KB.set(s => ({ barang: s.barang.map(x => x.id === b.id ? { ...x, stok: akhir, ...(extra || {}) } : x) }));
  return akhir;
};

/* ---------- Tax ---------- */
KB.taxCfg = cfg => ({ pkp: !!cfg.pkp, rate: cfg.ppnRate ?? 12, factor: cfg.dppFactor ?? (11 / 12) });

/* ---------- Work order rules ---------- */
KB.PROD = [
  { k: "mesin", n: "Mesin & Kaki-kaki" }, { k: "body", n: "Body Repair" }
];
/* Older work orders used separate body stages; they now count as Body Repair */
KB.LEGACY_BODY = ["ketok", "dempul", "cat", "poles"];
/* Three roles only; older detailed skills map onto them */
KB.KEAHLIAN = ["Mekanik mesin", "Ahli body repair", "Helper"];
KB.keahlian = v => !v ? "" : KB.KEAHLIAN.includes(v) ? v : String(v).toLowerCase().includes("helper") ? "Helper" : ["ketok", "dempul", "cat", "poles", "body"].some(x => String(v).toLowerCase().includes(x)) ? "Ahli body repair" : "Mekanik mesin";
const normWO = KB.normWO = w => KB.LEGACY_BODY.includes(w.status) ? { ...w, status: "body" } : w;
KB.STATUS = [
  { k: "booking", n: "Booking", c: "steel" }, { k: "diterima", n: "Diterima", c: "steel" }, { k: "estimasi", n: "Estimasi", c: "warn" },
  { k: "menunggu", n: "Menunggu Persetujuan", c: "warn" }, { k: "antre", n: "Antre Pengerjaan", c: "acc" },
  ...KB.PROD.map(p => ({ ...p, c: "acc", prod: true })),
  { k: "qc", n: "QC", c: "acc" }, { k: "selesai", n: "Siap Diambil", c: "ok" }, { k: "diserahkan", n: "Diserahkan", c: "" },
  { k: "batal", n: "Batal / Ditolak", c: "bad" },
  /* kept only so old history lines still show a readable name */
  { k: "ketok", n: "Bongkar & Ketok", c: "acc" }, { k: "dempul", n: "Dempul", c: "acc" }, { k: "cat", n: "Cat", c: "acc" }, { k: "poles", n: "Poles & Rakit", c: "acc" }
];
KB.st = k => KB.STATUS.find(s => s.k === k) || { k, n: k, c: "" };
KB.FLOW = ["Penerimaan", "Estimasi", "Persetujuan", "Pengerjaan", "QC", "Invoice & Bayar", "Serah Terima"];
KB.flowStep = wo => {
  const s = wo.status;
  if (s === "booking" || s === "diterima") return 0;
  if (s === "estimasi") return 1;
  if (s === "menunggu") return 2;
  if (s === "antre" || KB.PROD.some(p => p.k === s)) return 3;
  if (s === "qc") return 4;
  if (s === "selesai") return 5;
  if (s === "diserahkan") return 7;
  return 0;
};
KB.isProd = s => s === "antre" || KB.PROD.some(p => p.k === s);
KB.isActive = wo => !["diserahkan", "batal"].includes(wo.status);
KB.QC = ["Hasil ketok & dempul rata", "Warna cat sesuai & tidak belang", "Celah panel rapi", "Lampu & kelistrikan berfungsi", "Tes jalan / rem normal", "Kabin & bodi dibersihkan"];

KB.woCalc = (wo, cfg) => {
  let jasa = 0, part = 0, hpp = 0, jam = 0;
  (wo.items || []).forEach(i => {
    const v = (i.qty || 0) * (i.harga || 0);
    if (i.tipe === "part") { part += v; hpp += (i.qty || 0) * (i.hargaBeli || 0); }
    else jasa += v;
    if (i.tipe !== "part") jam += (i.jam || 0) * (i.qty || 0);
  });
  const sub = jasa + part, diskon = Math.min(wo.diskon || 0, sub), dpp = sub - diskon;
  const tax = wo.invoice ? wo.invoice.pajak : KB.taxCfg(cfg || store.state.cfg);
  const ppn = tax.pkp && wo.ppn !== false ? Math.round(dpp * tax.factor * tax.rate / 100) : 0;
  return { jasa, part, hpp, jam, sub, diskon, dpp, ppn, total: dpp + ppn, margin: dpp - hpp, marginPct: dpp ? (dpp - hpp) / dpp * 100 : 0 };
};
KB.tagihan = wo => {
  const inv = wo.invoice; if (!inv) return [];
  return inv.tagihan.map(t => {
    const paid = KB.sum((wo.bayar || []).filter(b => b.pihak === t.pihak), b => b.jumlah + (b.pph23 || 0));
    return { ...t, dibayar: paid, sisa: t.jumlah - paid };
  });
};
KB.woSisa = wo => KB.sum(KB.tagihan(wo), t => Math.max(0, t.sisa));
KB.pelangganOf = wo => store.state.pelanggan.find(p => p.id === wo.pelangganId) || {};
KB.kendaraanOf = wo => store.state.kendaraan.find(k => k.id === wo.kendaraanId) || {};
KB.mitraOf = id => store.state.mitra.find(m => m.id === id) || null;
KB.mekNama = id => ((store.state.master.mekanik || []).find(m => m.id === id) || {}).nama || "";

KB.woUpdate = async (wo, patch, aksi) => {
  await KB.db().doc("wo/" + wo.id).update(patch);
  if (aksi) KB.audit(aksi, wo.no);
};
KB.woStatus = async (wo, to, extra) => {
  const t = Date.now();
  const patch = { status: to, tStatus: t, timeline: [...(wo.timeline || []), { t, s: to, uid: (store.state.me || {}).id || "" }], ...(extra || {}) };
  if (to === "selesai" && !wo.tSelesai) patch.tSelesai = t;
  await KB.woUpdate(wo, patch, "Status WO → " + KB.st(to).n);
};

/* Issue parts on WO lines to the job: stock out + HPP journal */
KB.issueParts = async (wo, lineIds) => {
  const items = (wo.items || []).map(i => ({ ...i }));
  const t = Date.now(); let hpp = 0; const issued = [];
  /* check every line first, so a shortage on one part never leaves another part half issued */
  const perlu = {};
  for (const i of items) {
    if (i.tipe !== "part" || !i.refId || (lineIds && !lineIds.includes(i.id))) continue;
    const need = Math.round(((i.qty || 0) - (i.keluar || 0)) * 1000) / 1000;
    if (need <= 0) continue;
    const b = store.state.barang.find(x => x.id === i.refId);
    if (!b) throw new Error("Barang “" + i.nama + "” sudah tidak ada di daftar stok. Ganti item ini di estimasi.");
    perlu[b.id] = (perlu[b.id] || 0) + need;
    if ((b.stok || 0) < perlu[b.id]) throw new Error("Stok " + b.nama + " kurang (ada " + KB.qty(b.stok) + ", perlu " + KB.qty(perlu[b.id]) + "). Buat PO dulu.");
  }
  for (const i of items) {
    if (i.tipe !== "part" || !i.refId || (lineIds && !lineIds.includes(i.id))) continue;
    const need = Math.round(((i.qty || 0) - (i.keluar || 0)) * 1000) / 1000;
    if (need <= 0) continue;
    const b = store.state.barang.find(x => x.id === i.refId);
    if (!b) continue;
    if ((b.stok || 0) < need) throw new Error("Stok " + b.nama + " kurang (ada " + KB.qty(b.stok) + ", perlu " + KB.qty(need) + "). Buat PO dulu.");
    await KB.stokMove(b.id, -need, "keluar", "Dipakai " + wo.no, wo.no);
    i.keluar = (i.keluar || 0) + need; i.hargaBeli = b.hargaBeli || 0;
    hpp += need * (b.hargaBeli || 0); issued.push(b.nama);
  }
  if (!issued.length) return 0;
  await KB.db().doc("wo/" + wo.id).update({ items });
  await KB.journal(t, wo.no, "Pemakaian sparepart " + wo.no, [{ a: "5101", d: hpp }, { a: "1301", k: hpp }], "wo-part");
  KB.audit("Keluarkan part ke WO", wo.no, issued.join(", "));
  return issued.length;
};

/* ---------- Boot ---------- */
KB.boot = async () => {
  const [db, user, assets, sample, downloads] = await Promise.all(["db", "user", "assets", "sample", "downloads"].map(use));
  Object.assign(KB.cap, { db, user, assets, sample, downloads });
  if (!db) { KB.set({ error: "Penyimpanan data tidak tersedia. Buka aplikasi ini saat sudah masuk ke akun Claude." }); return; }
  let role = "staf", canWrite = true, me = null;
  if (user) {
    try { me = await user.me(); } catch (e) {}
    try { if (await user.canEdit()) role = "manajer"; } catch (e) {}
    try { const c = await user.can("data.write"); if (c === false) canWrite = false; } catch (e) {}
  }
  let aiImages = false;
  if (sample) { try { const l = await sample.limits(); aiImages = !!(l && l.images); } catch (e) {} }
  KB.set({ role, canWrite, me, aiImages, route: KB.routeFromHash() });
  window.addEventListener("hashchange", () => { const r = KB.routeFromHash(); const cur = store.state.route; if (r.p !== cur.p || r.id !== cur.id) KB.set({ route: r }); });

  const mark = k => KB.set(s => ({ loaded: { ...s.loaded, [k]: true } }));
  const onErr = e => { console.error(e); KB.set({ error: "Koneksi data terputus. Muat ulang halaman untuk menyambung lagi." }); };
  const list = (k, q) => (q || db.collection(k)).onSnapshot(s => { const rows = s.docs.map(d => ({ id: d.id, ...d.data() })); KB.set({ [k]: k === "wo" ? rows.map(normWO) : rows }); mark(k); }, onErr);
  ["pelanggan", "kendaraan", "mitra", "barang", "jasa", "supplier"].forEach(k => list(k));
  list("wo", db.collection("wo").orderBy("tMasuk", "desc").limit(1000));
  list("po", db.collection("po").orderBy("t", "desc").limit(500));
  list("antrian", db.collection("antrian").orderBy("t", "desc").limit(400));
  db.collection("periode").onSnapshot(s => { const locks = {}; s.docs.forEach(d => { if (d.data().tutup) locks[d.id] = d.data(); }); KB.set({ locks }); }, onErr);
  db.doc("cfg/toko").onSnapshot(s => { KB.set({ cfg: s.exists ? s.data() : {} }); mark("cfg"); }, onErr);
  db.doc("cfg/master").onSnapshot(s => { KB.set({ master: s.exists ? s.data() : {} }); mark("master"); }, onErr);
  const t = setTimeout(() => { if (!store.state.ready) KB.set({ ready: true, slow: true }); }, 10000);
  const iv = setInterval(() => {
    const L = store.state.loaded;
    if (["wo", "barang", "cfg", "pelanggan", "kendaraan"].every(k => L[k])) { clearInterval(iv); clearTimeout(t); KB.set({ ready: true, slow: false }); }
  }, 120);
};
})();
