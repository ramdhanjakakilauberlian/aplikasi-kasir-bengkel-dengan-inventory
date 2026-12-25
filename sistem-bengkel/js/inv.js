/* Inventory: items, purchase orders & receiving, stock count, movements, suppliers, reorder suggestions */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect, useMemo } = React;

KB.stokChip = b => { const s = b.stok || 0; return html`<${KB.Chip} c=${s <= 0 ? "bad" : s <= (b.stokMin || 0) ? "warn" : "ok"}>${KB.qty(s)} ${b.satuan || ""}</${KB.Chip}>`; };
KB.poTotal = po => { const sub = KB.sum(po.items || [], i => (i.qty || 0) * (i.harga || 0)); const ppn = po.ppn ? Math.round(sub * (po.pajak ? po.pajak.factor * po.pajak.rate : KB.taxCfg(KB.get().cfg).factor * KB.taxCfg(KB.get().cfg).rate) / 100) : 0; return { sub, ppn, total: sub + ppn, dibayar: KB.sum(po.bayar || [], b => b.jumlah) }; };

KB.InventoriPage = () => {
  const s = KB.useStore(); const [tab, setTab] = useState(s.route.tab || "barang");
  useEffect(() => { if (s.route.tab) setTab(s.route.tab); }, [s.route.tab]);
  const saran = KB.saranOrder(s);
  const poOpen = s.po.filter(p => p.status === "dipesan").length;
  return html`<div class="page">
    <div class="ph"><div><h1>Inventori</h1><p class="sub">Stok per gudang & rak, pembelian ke supplier, stok opname, dan mutasi.</p></div></div>
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["barang", "Barang"], ["po", "Pembelian", poOpen || ""], ["saran", "Saran order", saran.length || ""], ["opname", "Stok opname"], ["mutasi", "Mutasi stok"], ["supplier", "Supplier"]]}/>
    ${tab === "barang" && html`<${Barang}/>`}
    ${tab === "po" && html`<${POList}/>`}
    ${tab === "saran" && html`<${Saran} saran=${saran} go=${() => setTab("po")}/>`}
    ${tab === "opname" && html`<${Opname}/>`}
    ${tab === "mutasi" && html`<${Mutasi}/>`}
    ${tab === "supplier" && html`<${Supplier}/>`}
  </div>`;
};

const Barang = () => {
  const s = KB.useStore(); const [q, setQ] = useState(""); const [g, setG] = useState(""); const [f, setF] = useState(""); const [kat, setKat] = useState(""); const [edit, setEdit] = useState(null); const [scan, setScan] = useState(false);
  const mgr = KB.isManajer();
  const hasilScan = code => {
    setScan(false); const c = code.trim().toUpperCase();
    const b = s.barang.find(x => (x.partNo || "").toUpperCase() === c || (x.kode || "").toUpperCase() === c);
    if (b) { setEdit(b); return; }
    if (mgr && s.canWrite) { KB.toast("Part number " + c + " belum terdaftar. Isi nama barangnya."); setEdit({ partNo: c }); }
    else { setQ(c); KB.toast("Part number " + c + " belum terdaftar"); }
  };
  const gudang = s.master.gudang || ["Gudang Utama"];
  const list = s.barang.filter(b => KB.match(b, q, ["nama", "kode", "partNo", "kategori", "rak", "merkCocok"]) && (!g || (b.gudang || gudang[0]) === g) && (!kat || (kat === "-" ? !KB.KAT_BARANG.includes(b.kategori) : b.kategori === kat)) && (!f || (b.stok || 0) <= (b.stokMin || 0))).sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const nilai = KB.sum(s.barang, b => Math.max(0, b.stok || 0) * (b.hargaBeli || 0));
  const exp = () => KB.saveFile("Stok-" + KB.ymd(Date.now()) + ".csv", KB.csv([["Kode", "Part number", "Nama", "Kategori", "Gudang", "Rak", "Satuan", "Stok", "Stok min", ...(mgr ? ["Harga beli rata-rata", "Nilai"] : []), "Harga jual"], ...list.map(b => [b.kode, b.partNo || "", b.nama, b.kategori, b.gudang || gudang[0], b.rak, b.satuan, b.stok || 0, b.stokMin || 0, ...(mgr ? [b.hargaBeli || 0, (b.stok || 0) * (b.hargaBeli || 0)] : []), b.hargaJual || 0])]));
  return html`<div class="stack">
    <div class="g4">
      <${KB.Kpi} l="Jenis barang" v=${s.barang.length}/>
      ${mgr ? html`<${KB.Kpi} l="Nilai persediaan" v=${KB.rp(nilai)} s="stok × harga beli rata-rata"/>` : html`<${KB.Kpi} l="Gudang" v=${gudang.length}/>`}
      <${KB.Kpi} l="Di bawah minimum" v=${s.barang.filter(b => (b.stok || 0) > 0 && (b.stok || 0) <= (b.stokMin || 0)).length} color="var(--warn)"/>
      <${KB.Kpi} l="Habis" v=${s.barang.filter(b => (b.stok || 0) <= 0).length} color="var(--bad)"/>
    </div>
    <div class="panel">
      <div class="row" style="margin-bottom:12px">
        <${KB.F} l="Cari"><input type="search" value=${q} onChange=${e => setQ(e.target.value)} placeholder="nama, kode, part number, rak"/></${KB.F}>
        <button class="btn" onClick=${() => setScan(true)} title="Scan barcode untuk mencari barang"><${KB.Icon} n="cam"/> Scan</button>
        <${KB.F} l="Gudang"><select value=${g} onChange=${e => setG(e.target.value)}><option value="">Semua gudang</option>${gudang.map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
        <${KB.F} l="Kategori"><select value=${kat} onChange=${e => setKat(e.target.value)}><option value="">Semua kategori</option>${KB.KAT_BARANG.map(k => html`<option key=${k}>${k}</option>`)}<option value="-">Belum dikategorikan</option></select></${KB.F}>
        <${KB.F} l="Tampilkan"><select value=${f} onChange=${e => setF(e.target.value)}><option value="">Semua</option><option value="low">Menipis / habis</option></select></${KB.F}>
        <button class="btn" onClick=${exp}>Unduh CSV</button>
        ${mgr && s.canWrite && html`<button class="btn pri" onClick=${() => setEdit({})}>+ Barang baru</button>`}
      </div>
      <div class="tw"><table><thead><tr><th>Kode</th><th>Nama</th><th>Gudang · rak</th><th class="n">Stok</th><th class="n">Min</th>${mgr && html`<th class="n">Harga beli</th>`}<th class="n">Harga jual</th></tr></thead><tbody>
        ${list.map(b => html`<tr key=${b.id} class="click" onClick=${() => setEdit(b)}><td class="mono small">${b.kode}${b.partNo ? html`<div class="muted">${b.partNo}</div>` : ""}</td><td>${b.nama}${b.contoh ? html` <${KB.Chip} c="acc">contoh</${KB.Chip}>` : ""}<div class="muted small">${b.kategori || ""}${b.merkCocok ? " · " + b.merkCocok : ""}</div></td>
          <td class="small">${b.gudang || gudang[0]}${b.rak ? " · " + b.rak : ""}</td><td class="n">${KB.stokChip(b)}</td><td class="n">${KB.qty(b.stokMin)}</td>${mgr && html`<td class="n">${KB.rp(b.hargaBeli)}</td>`}<td class="n">${KB.rp(b.hargaJual)}</td></tr>`)}
      </tbody></table>${!list.length && html`<${KB.Empty}>${s.barang.length ? "Tidak ada yang cocok." : "Belum ada barang."}</${KB.Empty}>`}</div>
    </div>
    ${edit && html`<${BarangModal} b=${edit} onClose=${() => setEdit(null)}/>`}
    ${scan && html`<${KB.Scanner} title="Scan barang" onCode=${hasilScan} onClose=${() => setScan(false)}/>`}
  </div>`;
};

/* Item groups and the units a workshop usually stocks in */
KB.KAT_BARANG = ["Body repair", "Permesinan"];
KB.SATUAN = [
  ["Jumlah", [["pcs", "pcs (piece)"], ["set", "set"], ["pasang", "pasang"], ["unit", "unit"], ["buah", "buah"], ["lembar", "lembar"], ["batang", "batang"]]],
  ["Kemasan", [["botol", "botol"], ["kaleng", "kaleng"], ["tube", "tube"], ["galon", "galon"], ["pail", "pail (ember)"], ["drum", "drum"], ["jerigen", "jerigen"], ["dus", "dus / box"], ["pak", "pak"], ["roll", "roll"], ["sak", "sak"]]],
  ["Volume", [["liter", "liter"], ["ml", "ml"], ["quart", "quart"]]],
  ["Berat", [["kg", "kg"], ["gram", "gram"], ["ons", "ons"]]],
  ["Panjang", [["meter", "meter"], ["cm", "cm"]]]
];
/* A select that keeps an older free-text value visible instead of silently dropping it */
const Pilih = ({ value, onChange, groups, kosong }) => {
  const ada = groups.some(([, xs]) => xs.some(([v]) => v === value));
  return html`<select value=${value || ""} onChange=${e => onChange(e.target.value)}>
    ${kosong && html`<option value="" disabled>${kosong}</option>`}
    ${value && !ada && html`<option value=${value}>${value} (lama)</option>`}
    ${groups.map(([g, xs]) => g ? html`<optgroup key=${g} label=${g}>${xs.map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}</optgroup>` : xs.map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`))}
  </select>`;
};

const BarangModal = ({ b, onClose }) => {
  const s = KB.useStore(); const mgr = KB.isManajer(); const isNew = !b.id;
  const gudang = s.master.gudang || ["Gudang Utama"];
  const [f, setF] = useState({ kode: "", partNo: "", nama: "", kategori: "", merkCocok: "", satuan: "pcs", gudang: gudang[0], rak: "", stokMin: 1, hargaBeli: 0, hargaJual: 0, supplierId: "", stokAwal: 0, ...b });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const [scan, setScan] = useState(false);
  const save = async () => {
    if (!f.nama.trim()) return KB.toast("Nama wajib diisi");
    if (!f.kategori) return KB.toast("Pilih kategori: Body repair atau Permesinan");
    const partNo = (f.partNo || "").trim().toUpperCase();
    const kembar = partNo && s.barang.find(x => x.id !== b.id && ((x.partNo || "").toUpperCase() === partNo || (x.kode || "").toUpperCase() === partNo));
    if (kembar) return KB.toast("Part number " + partNo + " sudah dipakai " + kembar.nama);
    /* the item code is the system's own key: made once, never typed */
    const kode = isNew ? await KB.nextKodeBarang() : (b.kode || await KB.nextKodeBarang());
    const d = { kode, partNo, nama: f.nama.trim(), kategori: (f.kategori || "").trim(), merkCocok: f.merkCocok.trim(), satuan: (f.satuan || "").trim() || "pcs", gudang: f.gudang, rak: f.rak.trim().toUpperCase(), stokMin: f.stokMin, supplierId: f.supplierId, contoh: false };
    if (mgr) { d.hargaBeli = f.hargaBeli; d.hargaJual = f.hargaJual; }
    if (isNew) {
      const id = KB.uid(); await KB.db().doc("barang/" + id).set({ ...d, stok: 0, dibuat: Date.now() });
      KB.set(st => ({ barang: [...st.barang, { id, ...d, stok: 0 }] }));
      if (f.stokAwal > 0) { await KB.stokMove(id, f.stokAwal, "awal", "Stok awal", ""); await KB.journal(Date.now(), "", "Saldo awal persediaan " + d.nama, [{ a: "1301", d: f.stokAwal * (f.hargaBeli || 0) }, { a: "3101", k: f.stokAwal * (f.hargaBeli || 0) }], "awal"); }
    } else {
      /* stock is valued at hargaBeli: a new cost price revalues what is on the shelf, so the ledger keeps matching the stock list */
      const cur = KB.get().barang.find(x => x.id === b.id) || b, reval = Math.round((cur.stok || 0) * ((f.hargaBeli || 0) - (cur.hargaBeli || 0)));
      if (mgr && reval) await KB.journal(Date.now(), cur.kode || "", "Penyesuaian nilai persediaan " + d.nama + " (harga beli " + KB.rp(cur.hargaBeli || 0) + " → " + KB.rp(f.hargaBeli || 0) + ")", reval > 0 ? [{ a: "1301", d: reval }, { a: "5102", k: reval }] : [{ a: "5102", d: -reval }, { a: "1301", k: -reval }], "opname");
      await KB.db().doc("barang/" + b.id).update(d);
      if (mgr && (b.hargaBeli !== f.hargaBeli || b.hargaJual !== f.hargaJual)) KB.audit("Ubah harga barang", d.nama, "beli " + KB.rp(b.hargaBeli) + "→" + KB.rp(f.hargaBeli) + ", jual " + KB.rp(b.hargaJual) + "→" + KB.rp(f.hargaJual));
    }
    KB.toast("Barang tersimpan"); onClose();
  };
  const del = async () => {
    if (b.stok || 0) return KB.toast("Stok " + b.nama + " masih " + KB.qty(b.stok) + ". Lakukan stok opname ke 0 dulu supaya nilai persediaan di jurnal tetap benar.");
    const dipakai = s.wo.find(w => KB.isActive(w) && (w.items || []).some(i => i.tipe === "part" && i.refId === b.id && (i.qty || 0) > (i.keluar || 0)));
    if (dipakai) return KB.toast(b.nama + " masih menunggu dikeluarkan di " + dipakai.no + ". Selesaikan atau ganti di WO itu dulu.");
    if (!await KB.confirm("Hapus " + b.nama + "?", "Barang dihapus dari daftar.", "Hapus", true)) return; await KB.db().doc("barang/" + b.id).delete(); KB.audit("Hapus barang", b.nama); onClose(); };
  const can = s.canWrite && (mgr || !isNew);
  return html`<${KB.Modal} title=${isNew ? "Barang baru" : b.nama} sub=${isNew ? "" : "Stok sekarang " + KB.qty(b.stok) + " " + (b.satuan || "")} onClose=${onClose}
    foot=${can && html`${mgr && !isNew && html`<button class="btn danger" style="margin-right:auto" onClick=${del}>Hapus</button>`}<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}>`}>
    <div class="g2">
      <${KB.F} l="Nama barang" cls="span2"><input autoFocus=${isNew} value=${f.nama} onChange=${e => set("nama", e.target.value)}/></${KB.F}>
      <${KB.F} l="Kode barang" hint=${isNew ? "Dibuat otomatis oleh sistem saat disimpan" : "Dibuat otomatis, tidak bisa diubah"}><input class="mono" disabled value=${isNew ? "Otomatis (BRG-…)" : (b.kode || "Otomatis saat disimpan")}/></${KB.F}>
      <${KB.F} l="Part number (boleh kosong)" hint="Tekan Scan untuk membaca barcode di kemasan"><div class="row" style="gap:8px;flex-wrap:nowrap"><input class="mono" style="flex:1;min-width:0" value=${f.partNo} onChange=${e => set("partNo", e.target.value)} placeholder="Scan atau kosongkan"/><button type="button" class="btn" onClick=${() => setScan(true)}><${KB.Icon} n="cam"/> Scan</button></div></${KB.F}>
      <${KB.F} l="Kategori"><${Pilih} value=${f.kategori} onChange=${v => set("kategori", v)} kosong="Pilih kategori…" groups=${[["", KB.KAT_BARANG.map(k => [k, k])]]}/></${KB.F}>
      <${KB.F} l="Cocok untuk (merk/tipe)"><input value=${f.merkCocok} onChange=${e => set("merkCocok", e.target.value)} placeholder="Avanza 2019-2022"/></${KB.F}>
      <${KB.F} l="Satuan"><${Pilih} value=${f.satuan} onChange=${v => set("satuan", v)} groups=${KB.SATUAN}/></${KB.F}>
      <${KB.F} l="Gudang"><select value=${f.gudang} onChange=${e => set("gudang", e.target.value)}>${gudang.map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
      <${KB.F} l="Rak"><input value=${f.rak} onChange=${e => set("rak", e.target.value)} placeholder="A-01"/></${KB.F}>
      <${KB.F} l="Stok minimum"><${KB.Qty} value=${f.stokMin} onChange=${v => set("stokMin", v)}/></${KB.F}>
      <${KB.F} l="Supplier utama"><select value=${f.supplierId} onChange=${e => set("supplierId", e.target.value)}><option value="">—</option>${s.supplier.map(x => html`<option key=${x.id} value=${x.id}>${x.nama}</option>`)}</select></${KB.F}>
      ${mgr ? html`<${KB.F} l="Harga beli rata-rata (HPP)"><${KB.Money} value=${f.hargaBeli} onChange=${v => set("hargaBeli", v)}/></${KB.F}><${KB.F} l="Harga jual"><${KB.Money} value=${f.hargaJual} onChange=${v => set("hargaJual", v)}/></${KB.F}>`
        : html`<div class="note spanall">Harga beli dan harga jual hanya bisa diubah oleh manajer.</div>`}
      ${isNew && html`<${KB.F} l="Stok awal" hint="Dicatat sebagai saldo awal persediaan"><${KB.Qty} value=${f.stokAwal} onChange=${v => set("stokAwal", v)}/></${KB.F}>`}
    </div>
    ${scan && html`<${KB.Scanner} onCode=${c => { set("partNo", c.toUpperCase()); setScan(false); KB.toast("Part number terbaca: " + c); }} onClose=${() => setScan(false)}/>`}
    ${!isNew && html`<p class="muted small">Stok berubah hanya lewat penerimaan PO, pemakaian di WO, atau stok opname, supaya setiap selisih tercatat.</p>`}
  </${KB.Modal}>`;
};

/* ---------- Purchase orders ---------- */
const POList = () => {
  const s = KB.useStore(); const [edit, setEdit] = useState(null); const [f, setF] = useState("buka");
  const list = s.po.filter(p => f === "semua" || (f === "buka" ? p.status === "dipesan" : f === "utang" ? p.status === "diterima" && KB.poTotal(p).dibayar < KB.poTotal(p).total : p.status === f));
  const sup = id => (s.supplier.find(x => x.id === id) || {}).nama || "–";
  return html`<div class="stack">
    <div class="row" style="justify-content:space-between"><${KB.Seg} val=${f} set=${setF} opts=${[["buka", "Menunggu barang"], ["utang", "Belum dibayar"], ["lunas", "Lunas"], ["semua", "Semua"]]}/>
      ${s.canWrite && html`<button class="btn pri" onClick=${() => setEdit({})}>+ Buat PO</button>`}</div>
    <div class="panel tw"><table><thead><tr><th>No. PO</th><th>Tanggal</th><th>Supplier</th><th>Untuk WO</th><th>Status</th><th class="n">Total</th><th class="n">Sisa utang</th></tr></thead><tbody>
      ${list.map(p => { const t = KB.poTotal(p); return html`<tr key=${p.id} class="click" onClick=${() => setEdit(p)}><td class="mono small">${p.no}</td><td>${KB.tgl(p.t)}</td><td>${sup(p.supplierId)}</td><td class="mono small">${p.woNo || ""}</td>
        <td><${KB.Chip} c=${p.status === "dipesan" ? "warn" : p.status === "lunas" ? "ok" : p.status === "batal" ? "bad" : "steel"}>${p.status}</${KB.Chip}></td><td class="n">${KB.rp(t.total)}</td><td class="n">${p.status === "diterima" ? KB.rp(t.total - t.dibayar) : "–"}</td></tr>`; })}
    </tbody></table>${!list.length && html`<${KB.Empty}>Tidak ada PO di daftar ini.</${KB.Empty}>`}</div>
    ${edit && html`<${POModal} po=${edit} onClose=${() => setEdit(null)}/>`}
  </div>`;
};

KB.POModal = ({ po, onClose }) => html`<${POModal} po=${po} onClose=${onClose}/>`;
const POModal = ({ po, onClose }) => {
  const s = KB.useStore(); const isNew = !po.id; const mgr = KB.isManajer();
  const [f, setF] = useState({ supplierId: "", woNo: "", catatan: "", ppn: false, items: [], ...po });
  const [pick, setPick] = useState(false); const [mode, setMode] = useState(null);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const supp = s.supplier.find(x => x.id === f.supplierId);
  useEffect(() => { if (isNew && supp) set("ppn", !!supp.pkp); }, [f.supplierId]);
  const t = KB.poTotal(f);
  const editable = isNew || f.status === "dipesan";
  const save = async () => {
    if (!f.supplierId) return KB.toast("Pilih supplier"); if (!f.items.length) return KB.toast("Tambahkan barang");
    if (f.items.some(i => !(i.qty > 0))) return KB.toast("Jumlah setiap barang harus lebih dari 0");
    if (f.items.some(i => !(i.harga > 0))) return KB.toast("Isi harga beli setiap barang");
    const d = { supplierId: f.supplierId, woNo: f.woNo.trim(), catatan: f.catatan, ppn: f.ppn, items: f.items, pajak: KB.taxCfg(s.cfg) };
    if (isNew) { const no = await KB.nextNo("PO"); await KB.db().doc("po/" + KB.uid()).set({ ...d, no, t: Date.now(), status: "dipesan", bayar: [], uid: (s.me || {}).id || "" }); KB.audit("Buat PO", no, KB.rp(t.total)); KB.toast(no + " dibuat"); }
    else { await KB.db().doc("po/" + po.id).update(d); KB.audit("Ubah PO", po.no); KB.toast("PO tersimpan"); }
    onClose();
  };
  const text = () => { const L = [(s.cfg.nama || "Bengkel Kilau Berlian").toUpperCase(), "PURCHASE ORDER " + (f.no || ""), "Kepada: " + (supp ? supp.nama : ""), "Tanggal: " + KB.tgl(f.t || Date.now()), "-".repeat(40)];
    f.items.forEach(i => L.push(i.nama + (i.kode ? " (" + i.kode + ")" : "") + "\n   " + KB.qty(i.qty) + " " + (i.satuan || "") + " x " + KB.rpS(i.harga) + " = " + KB.rpS(i.qty * i.harga)));
    L.push("-".repeat(40)); L.push("Total: Rp " + KB.rpS(t.total) + (t.ppn ? " (termasuk PPN " + KB.rpS(t.ppn) + ")" : "")); if (f.catatan) L.push("Catatan: " + f.catatan); return L.join("\n"); };
  const hargaAneh = i => { const b = s.barang.find(x => x.id === i.barangId); return b && b.hargaBeli && i.harga > b.hargaBeli * 1.2; };
  return html`<${KB.Modal} wide title=${isNew ? "Purchase order baru" : "PO " + po.no} sub=${isNew ? "" : "Status: " + po.status} onClose=${onClose}
    foot=${html`${!isNew && html`<button class="btn" style="margin-right:auto" onClick=${() => setMode("doc")}>Kirim ke supplier</button>`}
      ${!isNew && f.status === "dipesan" && s.canWrite && html`<button class="btn danger" onClick=${async () => { if (await KB.confirm("Batalkan PO?", "PO ditandai batal.", "Batalkan", true)) { await KB.db().doc("po/" + po.id).update({ status: "batal" }); onClose(); } }}>Batalkan PO</button>`}
      ${!isNew && f.status === "dipesan" && s.canWrite && html`<button class="btn steel" onClick=${() => JSON.stringify(f.items) !== JSON.stringify(po.items) ? KB.toast("Simpan perubahan PO dulu sebelum menerima barang") : setMode("terima")}>Terima barang</button>`}
      ${!isNew && f.status === "diterima" && mgr && s.canWrite && html`<button class="btn steel" onClick=${() => setMode("bayar")}>Bayar supplier</button>`}
      <button class="btn" onClick=${onClose}>Tutup</button>${editable && s.canWrite && html`<${KB.Btn} cls="pri" onClick=${save}>${isNew ? "Simpan PO" : "Simpan perubahan"}</${KB.Btn}>`}`}>
    <div class="g3">
      <${KB.F} l="Supplier"><select disabled=${!editable} value=${f.supplierId} onChange=${e => set("supplierId", e.target.value)}><option value="">— pilih —</option>${s.supplier.map(x => html`<option key=${x.id} value=${x.id}>${x.nama}</option>`)}</select></${KB.F}>
      <${KB.F} l="Untuk WO (opsional)"><input disabled=${!editable} value=${f.woNo} onChange=${e => set("woNo", e.target.value.toUpperCase())} placeholder="WO-2611-0001"/></${KB.F}>
      <label class="ck" style="align-self:end;padding-bottom:10px"><input type="checkbox" disabled=${!editable} checked=${f.ppn} onChange=${e => set("ppn", e.target.checked)}/>Ada PPN masukan (supplier PKP)</label>
    </div>
    ${!s.supplier.length && html`<div class="note warn">Belum ada supplier. Tambahkan di tab Supplier.</div>`}
    <div class="tw"><table><thead><tr><th>Barang</th><th class="n">Qty</th><th class="n">Harga beli</th><th class="n">Jumlah</th>${editable && html`<th></th>`}</tr></thead><tbody>
      ${f.items.map((i, k) => html`<tr key=${k}><td>${i.nama}<div class="muted small">${i.kode || ""}${hargaAneh(i) ? html` <${KB.Chip} c="warn">di atas rata-rata 20%+</${KB.Chip}>` : ""}</div></td>
        <td style="width:90px">${editable ? html`<${KB.Qty} value=${i.qty} onChange=${v => set("items", f.items.map((x, j) => j === k ? { ...x, qty: v } : x))}/>` : html`<span class="num">${KB.qty(i.qty)}</span>`}</td>
        <td style="width:140px">${editable ? html`<${KB.Money} value=${i.harga} onChange=${v => set("items", f.items.map((x, j) => j === k ? { ...x, harga: v } : x))}/>` : html`<span class="num">${KB.rp(i.harga)}</span>`}</td>
        <td class="n">${KB.rp(i.qty * i.harga)}</td>${editable && html`<td><button class="x" onClick=${() => set("items", f.items.filter((x, j) => j !== k))}>×</button></td>`}</tr>`)}
    </tbody><tfoot>
      ${t.ppn > 0 && html`<tr><td colspan="3">PPN masukan</td><td class="n">${KB.rp(t.ppn)}</td></tr>`}
      <tr><td colspan="3">Total</td><td class="n">${KB.rp(t.total)}</td></tr></tfoot></table></div>
    ${editable && html`<div><button class="btn" onClick=${() => setPick(true)}>+ Tambah barang</button></div>`}
    <${KB.F} l="Catatan"><input disabled=${!editable} value=${f.catatan} onChange=${e => set("catatan", e.target.value)}/></${KB.F}>
    ${po.terima && html`<div class="note ok">Diterima ${KB.tglJam(po.terima.t)}${po.terima.faktur ? " · faktur " + po.terima.faktur : ""}</div>`}
    ${(po.bayar || []).length > 0 && html`<div class="note">Dibayar: ${po.bayar.map(b => KB.rp(b.jumlah) + " (" + b.metode + ", " + KB.tgl(b.t) + ")").join("; ")}</div>`}
    ${pick && html`<${KB.ItemPicker} mode="part" onClose=${() => setPick(false)} onPick=${b => { set("items", [...f.items, { barangId: b.id, kode: b.kode, nama: b.nama, satuan: b.satuan, qty: Math.max(1, (b.stokMin || 1) * 2 - (b.stok || 0)), harga: b.hargaBeli || 0 }]); setPick(false); }}/>`}
    ${mode === "doc" && html`<${KB.DocModal} title=${"PO " + po.no} text=${text()} filename=${po.no + ".txt"} telp=${supp && supp.telp} onClose=${() => setMode(null)}/>`}
    ${mode === "terima" && html`<${TerimaModal} po=${po} onClose=${() => setMode(null)} onDone=${onClose}/>`}
    ${mode === "bayar" && html`<${BayarSupModal} po=${po} onClose=${() => setMode(null)} onDone=${onClose}/>`}
  </${KB.Modal}>`;
};

const TerimaModal = ({ po, onClose, onDone }) => {
  const [qty, setQty] = useState(po.items.map(i => i.qty)); const [faktur, setFaktur] = useState(""); const [noFp, setNoFp] = useState("");
  const go = async () => {
    const t = Date.now(); let sub = 0; const items = po.items.map((i, k) => ({ ...i, qtyTerima: qty[k] || 0 }));
    if (!items.some(i => i.qtyTerima > 0)) return KB.toast("Isi jumlah yang diterima minimal satu barang");
    if (po.status !== "dipesan") return KB.toast(po.no + " sudah diterima sebelumnya");
    for (const i of items) {
      if (!(i.qtyTerima > 0)) continue;
      const b = KB.get().barang.find(x => x.id === i.barangId); if (!b) continue;
      const old = Math.max(0, b.stok || 0), avg = old + i.qtyTerima > 0 ? Math.round((old * (b.hargaBeli || 0) + i.qtyTerima * i.harga) / (old + i.qtyTerima)) : i.harga;
      await KB.stokMove(b.id, i.qtyTerima, "masuk", "Terima " + po.no + (faktur ? " · " + faktur : ""), po.no, { hargaBeli: avg });
      sub += i.qtyTerima * i.harga;
    }
    const ppn = po.ppn ? Math.round(sub * po.pajak.factor * po.pajak.rate / 100) : 0;
    await KB.journal(t, po.no, "Pembelian " + po.no, [{ a: "1301", d: sub }, { a: "1401", d: ppn }, { a: "2101", k: sub + ppn }], "po");
    await KB.db().doc("po/" + po.id).update({ status: "diterima", items: items.map(i => ({ ...i, qty: i.qtyTerima })), terima: { t, faktur, noFakturPajak: noFp, sub, ppn } });
    /* what did not arrive stays on order as a follow-up PO, so it is not forgotten */
    const sisa = po.items.map((i, k) => ({ ...i, qty: Math.round(((i.qty || 0) - (qty[k] || 0)) * 1000) / 1000 })).filter(i => i.qty > 0);
    let susulan = "";
    if (sisa.length) { susulan = await KB.nextNo("PO"); await KB.db().doc("po/" + KB.uid()).set({ supplierId: po.supplierId, woNo: po.woNo || "", ppn: po.ppn, pajak: po.pajak, items: sisa, catatan: "Sisa pesanan " + po.no + (po.catatan ? " · " + po.catatan : ""), no: susulan, t, status: "dipesan", bayar: [], uid: (KB.get().me || {}).id || "" }); }
    KB.audit("Terima barang", po.no, KB.rp(sub + ppn) + (susulan ? ", sisa dipesan di " + susulan : "")); KB.toast("Stok bertambah, utang ke supplier tercatat" + (susulan ? ". Barang yang belum datang dicatat di " + susulan : "")); onClose(); onDone();
  };
  return html`<${KB.Modal} title=${"Terima barang " + po.no} onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Simpan penerimaan</${KB.Btn}>`}>
    <table><thead><tr><th>Barang</th><th class="n">Dipesan</th><th class="n">Diterima</th></tr></thead><tbody>${po.items.map((i, k) => html`<tr key=${k}><td>${i.nama}</td><td class="n">${KB.qty(i.qty)}</td><td style="width:100px"><${KB.Qty} value=${qty[k]} onChange=${v => setQty(q => q.map((x, j) => j === k ? v : x))}/></td></tr>`)}</tbody></table>
    <div class="g2"><${KB.F} l="No. faktur / surat jalan supplier"><input value=${faktur} onChange=${e => setFaktur(e.target.value)}/></${KB.F}>
      ${po.ppn && html`<${KB.F} l="No. faktur pajak masukan"><input value=${noFp} onChange=${e => setNoFp(e.target.value)}/></${KB.F}>`}</div>
    <p class="muted small">Harga beli rata-rata barang diperbarui otomatis (metode rata-rata tertimbang). Barang yang belum datang otomatis dicatat sebagai PO susulan.</p>
  </${KB.Modal}>`;
};

const BayarSupModal = ({ po, onClose, onDone }) => {
  const t = KB.poTotal(po); const [jumlah, setJ] = useState(t.total - t.dibayar); const [metode, setM] = useState("Transfer");
  const go = async () => {
    if (jumlah <= 0 || jumlah > t.total - t.dibayar) return KB.toast("Jumlah tidak valid");
    const tt = Date.now();
    await KB.journal(tt, po.no, "Bayar supplier " + po.no, [{ a: "2101", d: jumlah }, { a: KB.akunKas(metode), k: jumlah }], "po-bayar");
    const bayar = [...(po.bayar || []), { t: tt, jumlah, metode }];
    await KB.db().doc("po/" + po.id).update({ bayar, status: KB.sum(bayar, b => b.jumlah) >= t.total ? "lunas" : "diterima" });
    KB.audit("Bayar supplier", po.no, KB.rp(jumlah)); onClose(); onDone();
  };
  return html`<${KB.Modal} title=${"Bayar " + po.no} sub=${"Sisa utang " + KB.rp(t.total - t.dibayar)} onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Simpan</${KB.Btn}>`}>
    <${KB.Seg} val=${metode} set=${setM} opts=${[["Tunai", "Tunai"], ["Transfer", "Transfer"]]}/>
    <${KB.F} l="Jumlah"><${KB.Money} value=${jumlah} onChange=${setJ}/></${KB.F}></${KB.Modal}>`;
};

/* ---------- Reorder suggestions (rule-based) ---------- */
KB.saranOrder = s => {
  const now = Date.now(), use = {};
  s.wo.forEach(w => { if ((w.tMasuk || 0) < now - 90 * KB.DAY) return; (w.items || []).forEach(i => { if (i.tipe === "part" && i.refId) use[i.refId] = (use[i.refId] || 0) + (i.keluar || 0); }); });
  const need = {};
  s.wo.filter(w => KB.isActive(w) && w.approval && w.approval.hasil === "setuju").forEach(w => (w.items || []).forEach(i => { if (i.tipe === "part" && i.refId) need[i.refId] = (need[i.refId] || 0) + Math.max(0, (i.qty || 0) - (i.keluar || 0)); }));
  const onOrder = {};
  s.po.filter(p => p.status === "dipesan").forEach(p => p.items.forEach(i => onOrder[i.barangId] = (onOrder[i.barangId] || 0) + i.qty));
  const out = [];
  s.barang.forEach(b => {
    const sup = s.supplier.find(x => x.id === b.supplierId); const lead = (sup && sup.leadTime) || 7;
    const daily = (use[b.id] || 0) / 90, avail = (b.stok || 0) + (onOrder[b.id] || 0) - (need[b.id] || 0);
    const rop = Math.max(b.stokMin || 0, daily * lead * 1.5);
    if (avail <= rop || (need[b.id] || 0) > (b.stok || 0)) {
      const target = Math.max((b.stokMin || 0) * 2, daily * (lead + 30), rop + 1);
      const qty = Math.ceil(Math.max(target - avail, (need[b.id] || 0) - (b.stok || 0) - (onOrder[b.id] || 0)));
      if (qty > 0) out.push({ b, qty, daily, need: need[b.id] || 0, onOrder: onOrder[b.id] || 0, alasan: (need[b.id] || 0) > (b.stok || 0) ? "dibutuhkan WO aktif" : "di bawah titik pesan ulang" });
    }
  });
  return out;
};
const Saran = ({ saran, go }) => {
  const s = KB.useStore(); const [po, setPo] = useState(null);
  const groups = {}; saran.forEach(x => { const k = x.b.supplierId || ""; (groups[k] = groups[k] || []).push(x); });
  return html`<div class="stack">
    <div class="note">Saran dihitung dari pemakaian 90 hari terakhir, kebutuhan WO yang sudah disetujui, PO yang masih dipesan, stok minimum, dan lead time supplier. Periksa sebelum memesan.</div>
    ${!saran.length && html`<div class="panel"><${KB.Empty}>Semua stok aman. Tidak ada yang perlu dipesan sekarang.</${KB.Empty}></div>`}
    ${Object.entries(groups).map(([sid, xs]) => { const sup = s.supplier.find(x => x.id === sid); return html`<div class="panel" key=${sid}>
      <div class="hd"><h2>${sup ? sup.nama : "Tanpa supplier utama"}</h2>${s.canWrite && html`<button class="btn pri" onClick=${() => setPo({ supplierId: sid, ppn: !!(sup && sup.pkp), items: xs.map(x => ({ barangId: x.b.id, kode: x.b.kode, nama: x.b.nama, satuan: x.b.satuan, qty: x.qty, harga: x.b.hargaBeli || 0 })) })}>Buat PO dari saran</button>`}</div>
      <div class="tw"><table><thead><tr><th>Barang</th><th class="n">Stok</th><th class="n">Dipakai/bulan</th><th class="n">Perlu WO</th><th class="n">Sudah dipesan</th><th class="n">Saran pesan</th><th>Alasan</th></tr></thead><tbody>
        ${xs.map(x => html`<tr key=${x.b.id}><td>${x.b.nama}</td><td class="n">${KB.stokChip(x.b)}</td><td class="n">${KB.qty(x.daily * 30)}</td><td class="n">${KB.qty(x.need)}</td><td class="n">${KB.qty(x.onOrder)}</td><td class="n"><b>${KB.qty(x.qty)}</b></td><td class="small">${x.alasan}</td></tr>`)}
      </tbody></table></div></div>`; })}
    ${po && html`<${POModal} po=${po} onClose=${() => { setPo(null); go(); }}/>`}
  </div>`;
};

/* ---------- Stock count ---------- */
const Opname = () => {
  const s = KB.useStore(); const gudang = s.master.gudang || ["Gudang Utama"];
  const [g, setG] = useState(gudang[0]); const [q, setQ] = useState(""); const [fisik, setFisik] = useState({}); const [hist, setHist] = useState(null);
  const list = s.barang.filter(b => (b.gudang || gudang[0]) === g && KB.match(b, q, ["nama", "kode", "partNo", "rak"])).sort((a, b) => (a.rak || "").localeCompare(b.rak || "") || a.nama.localeCompare(b.nama, "id"));
  const entered = Object.keys(fisik).filter(id => fisik[id] !== "" && fisik[id] != null);
  useEffect(() => { if (KB.db()) KB.loadMonths("opname", KB.monthStart(Date.now(), -2), Date.now() + KB.DAY).then(r => setHist(r.reverse())).catch(() => setHist([])); }, []);
  const save = async () => {
    if (!entered.length) return KB.toast("Isi jumlah fisik minimal satu barang");
    const t = Date.now(), rows = []; let plus = 0, minus = 0;
    for (const id of entered) {
      const b = KB.get().barang.find(x => x.id === id); if (!b) continue;
      const fs = KB.dec(fisik[id]), diff = Math.round((fs - (b.stok || 0)) * 1000) / 1000;
      rows.push({ id, nama: b.nama, sistem: b.stok || 0, fisik: fs, selisih: diff, nilai: Math.round(diff * (b.hargaBeli || 0)) });
      if (diff) { await KB.stokMove(id, diff, "opname", "Stok opname " + g, ""); if (diff > 0) plus += diff * (b.hargaBeli || 0); else minus += -diff * (b.hargaBeli || 0); }
    }
    if (plus) await KB.journal(t, "OPNAME", "Selisih lebih stok opname " + g, [{ a: "1301", d: plus }, { a: "5102", k: plus }], "opname");
    if (minus) await KB.journal(t, "OPNAME", "Selisih kurang stok opname " + g, [{ a: "5102", d: minus }, { a: "1301", k: minus }], "opname");
    await KB.db().collection("bulan/" + KB.mkey(t) + "/opname").doc().set({ t, gudang: g, items: rows, akurat: rows.filter(r => !r.selisih).length, total: rows.length, uid: (s.me || {}).id || "" });
    KB.audit("Stok opname", g, rows.length + " item, " + rows.filter(r => r.selisih).length + " selisih");
    KB.toast("Stok opname tersimpan: " + rows.filter(r => !r.selisih).length + " dari " + rows.length + " cocok"); setFisik({});
    KB.loadMonths("opname", KB.monthStart(Date.now(), -2), Date.now() + KB.DAY).then(r => setHist(r.reverse()));
  };
  return html`<div class="stack">
    <div class="panel"><div class="hd"><div><h2>Hitung stok fisik</h2><p class="muted small">Isi jumlah yang benar-benar ada di rak. Barang yang dikosongkan tidak diubah. Bisa dicicil per rak (cycle count).</p></div>
      ${s.canWrite && html`<${KB.Btn} cls="pri" disabled=${!entered.length} onClick=${save}>Simpan ${entered.length || ""} hasil hitung</${KB.Btn}>`}</div>
      <div class="row" style="margin-bottom:12px"><${KB.F} l="Gudang"><select value=${g} onChange=${e => setG(e.target.value)}>${gudang.map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}><${KB.F} l="Cari"><input type="search" value=${q} onChange=${e => setQ(e.target.value)}/></${KB.F}></div>
      <div class="tw"><table><thead><tr><th>Rak</th><th>Barang</th><th class="n">Menurut sistem</th><th class="n">Fisik</th><th class="n">Selisih</th></tr></thead><tbody>
        ${list.map(b => { const v = fisik[b.id]; const d = v !== undefined && v !== "" ? KB.dec(v) - (b.stok || 0) : null; return html`<tr key=${b.id}><td class="mono small">${b.rak || "–"}</td><td>${b.nama}<div class="muted small">${b.kode}</div></td><td class="n">${KB.qty(b.stok)} ${b.satuan || ""}</td>
          <td style="width:110px"><input class="num" inputmode="decimal" value=${v ?? ""} onChange=${e => setFisik(x => ({ ...x, [b.id]: e.target.value }))}/></td>
          <td class="n">${d === null ? "" : d === 0 ? html`<${KB.Chip} c="ok">cocok</${KB.Chip}>` : html`<${KB.Chip} c="bad">${d > 0 ? "+" : ""}${KB.qty(d)}</${KB.Chip}>`}</td></tr>`; })}
      </tbody></table></div></div>
    <div class="panel"><h2>Riwayat opname</h2>${hist === null ? html`<p class="muted">Memuat…</p>` : hist.length ? html`<div class="tw" style="margin-top:8px"><table><thead><tr><th>Tanggal</th><th>Gudang</th><th class="n">Dihitung</th><th class="n">Cocok</th><th class="n">Akurasi</th><th class="n">Nilai selisih</th></tr></thead><tbody>
      ${hist.map(h => html`<tr key=${h.id}><td>${KB.tglJam(h.t)}</td><td>${h.gudang}</td><td class="n">${h.total}</td><td class="n">${h.akurat}</td><td class="n">${KB.pct(h.total ? h.akurat / h.total * 100 : 0)}</td><td class="n">${KB.rp(KB.sum(h.items, r => r.nilai))}</td></tr>`)}</tbody></table></div>` : html`<p class="muted small" style="margin-top:6px">Belum ada stok opname dalam 3 bulan terakhir.</p>`}</div>
  </div>`;
};

const Mutasi = () => {
  const [m, setM] = useState(KB.mkey(Date.now())); const [rows, setRows] = useState(null); const [q, setQ] = useState("");
  useEffect(() => { setRows(null); KB.db().collection("bulan/" + m + "/stok").orderBy("t", "desc").limit(1000).get().then(s => setRows(s.docs.map(d => ({ id: d.id, ...d.data() })))).catch(e => { console.error(e); setRows([]); }); }, [m]);
  const J = { masuk: ["Masuk (PO)", "ok"], keluar: ["Dipakai WO", "warn"], retur: ["Kembali ke gudang", "ok"], opname: ["Opname", "steel"], awal: ["Stok awal", ""] };
  const list = (rows || []).filter(r => KB.match(r, q, ["nama", "kode", "ref", "ket"]));
  return html`<div class="panel stack">
    <div class="row"><${KB.F} l="Bulan"><input type="month" value=${m} onChange=${e => setM(e.target.value)}/></${KB.F}><${KB.F} l="Cari"><input type="search" value=${q} onChange=${e => setQ(e.target.value)}/></${KB.F}>
      <button class="btn" onClick=${() => KB.saveFile("Mutasi-stok-" + m + ".csv", KB.csv([["Waktu", "Kode", "Barang", "Jenis", "Qty", "Stok akhir", "Ref", "Keterangan"], ...list.map(r => [KB.tglJam(r.t), r.kode, r.nama, r.jenis, r.qty, r.stokAkhir, r.ref, r.ket])]))}>Unduh CSV</button></div>
    ${rows === null ? html`<p class="muted">Memuat…</p>` : html`<div class="tw"><table><thead><tr><th>Waktu</th><th>Barang</th><th>Jenis</th><th class="n">Qty</th><th class="n">Stok akhir</th><th>Keterangan</th></tr></thead><tbody>
      ${list.map(r => { const j = J[r.jenis] || [r.jenis, ""]; return html`<tr key=${r.id}><td class="mono small">${KB.tglJam(r.t)}</td><td>${r.nama}<div class="muted small">${r.kode}</div></td><td><${KB.Chip} c=${j[1]}>${j[0]}</${KB.Chip}></td><td class="n">${r.qty > 0 ? "+" : ""}${KB.qty(r.qty)}</td><td class="n">${KB.qty(r.stokAkhir)}</td><td class="small">${r.ket}</td></tr>`; })}
    </tbody></table>${!list.length && html`<${KB.Empty}>Tidak ada mutasi di bulan ini.</${KB.Empty}>`}</div>`}
  </div>`;
};

const Supplier = () => {
  const s = KB.useStore(); const [e, setE] = useState(null);
  return html`<div class="stack"><div class="row" style="justify-content:flex-end">${s.canWrite && html`<button class="btn pri" onClick=${() => setE({})}>+ Supplier</button>`}</div>
    <div class="panel tw"><table><thead><tr><th>Nama</th><th>Kontak</th><th>PKP</th><th class="n">Lead time</th><th class="n">Utang berjalan</th></tr></thead><tbody>
      ${s.supplier.map(x => { const u = KB.sum(s.po.filter(p => p.supplierId === x.id && p.status === "diterima"), p => { const t = KB.poTotal(p); return t.total - t.dibayar; }); return html`<tr key=${x.id} class="click" onClick=${() => setE(x)}><td>${x.nama}${x.contoh ? html` <${KB.Chip} c="acc">contoh</${KB.Chip}>` : ""}</td><td class="small">${x.kontak || ""}<div class="muted">${x.telp || ""}</div></td><td>${x.pkp ? "Ya" : "–"}</td><td class="n">${x.leadTime || 7} hari</td><td class="n">${KB.rp(u)}</td></tr>`; })}
    </tbody></table>${!s.supplier.length && html`<${KB.Empty}>Belum ada supplier.</${KB.Empty}>`}</div>
    ${e && html`<${SupModal} x=${e} onClose=${() => setE(null)}/>`}</div>`;
};
const SupModal = ({ x, onClose }) => {
  const [f, setF] = useState({ nama: "", kontak: "", telp: "", alamat: "", npwp: "", pkp: false, leadTime: 7, ...x }); const set = (k, v) => setF(y => ({ ...y, [k]: v }));
  const save = async () => { if (!f.nama.trim()) return KB.toast("Nama wajib diisi"); const { id, ...d } = f; d.contoh = false; if (id) await KB.db().doc("supplier/" + id).update(d); else await KB.db().doc("supplier/" + KB.uid()).set(d); onClose(); };
  return html`<${KB.Modal} title=${x.id ? x.nama : "Supplier baru"} onClose=${onClose} foot=${KB.get().canWrite && html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}>`}>
    <div class="g2">${[["nama", "Nama"], ["kontak", "Kontak"], ["telp", "Telepon / WA"], ["npwp", "NPWP"]].map(([k, l]) => html`<${KB.F} key=${k} l=${l}><input value=${f[k] || ""} onChange=${e => set(k, e.target.value)}/></${KB.F}>`)}
      <${KB.F} l="Alamat" cls="span2"><input value=${f.alamat || ""} onChange=${e => set("alamat", e.target.value)}/></${KB.F}>
      <${KB.F} l="Lead time (hari)"><${KB.Money} value=${f.leadTime} onChange=${v => set("leadTime", v)}/></${KB.F}>
      <label class="ck" style="align-self:end;padding-bottom:10px"><input type="checkbox" checked=${f.pkp} onChange=${e => set("pkp", e.target.checked)}/>Supplier PKP (menerbitkan faktur pajak)</label></div></${KB.Modal}>`;
};
})();
