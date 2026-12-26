/* Settings, app shell, navigation, boot */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect } = React;

const NAV = [
  ["beranda", "Beranda", "home"], ["antrian", "Antrian", "queue"], ["wolist", "Work Order", "wo"], ["produksi", "Produksi", "board"],
  ["sep", "Data"], ["pelanggan", "Pelanggan", "car"], ["inventori", "Inventori", "box"], ["jasa", "Katalog Jasa", "tool"],
  ["sep", "Uang"], ["keuangan", "Keuangan", "money"], ["pajak", "Pajak", "tax"], ["laporan", "Laporan", "chart"],
  ["sep", ""], ["pengaturan", "Pengaturan", "gear"]
];

KB.SetupCard = () => {
  const s = KB.useStore();
  if (!KB.isManajer() || s.cfg.setupSelesai) return null;
  const steps = [
    ["Isi identitas bengkel & pengaturan pajak", !!(s.cfg.alamat || s.cfg.telp), () => KB.go("pengaturan")],
    ["Daftarkan mekanik, service advisor, stall & gudang", (s.master.mekanik || []).length > 0, () => KB.go("pengaturan", { tab: "tim" })],
    ["Tambahkan mitra asuransi / korporat", s.mitra.some(m => !m.contoh), () => KB.go("pelanggan")],
    ["Sesuaikan katalog jasa & tarif", s.jasa.some(j => !j.contoh), () => KB.go("jasa")],
    ["Masukkan stok awal sparepart & bahan", s.barang.some(b => !b.contoh), () => KB.go("inventori")],
    ["Undang staf lewat menu Share (Contributor = staf, Editor = manajer)", false, null]
  ];
  const n = steps.filter(x => x[1]).length;
  return html`<div class="panel" style="border-color:var(--accent)"><div class="hd"><div><h2>Langkah awal (${n}/${steps.length - 1})</h2><p class="muted small">Sesuai peta jalan: rapikan data master dulu sebelum memakai otomasi.</p></div>
    <button class="btn sm" onClick=${() => KB.db().doc("cfg/toko").set({ ...s.cfg, setupSelesai: true })}>Sembunyikan</button></div>
    <div class="stack" style="gap:6px">${steps.map(([t, ok, go], i) => html`<div key=${i} class="row" style="justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)">
      <span>${ok ? "✓ " : (i + 1) + ". "}<span style=${{ textDecoration: ok ? "line-through" : "none", color: ok ? "var(--muted)" : null }}>${t}</span></span>${go && !ok && html`<button class="btn sm" onClick=${go}>Buka</button>`}</div>`)}</div></div>`;
};

/* ---------- Settings ---------- */
KB.PengaturanPage = () => {
  const s = KB.useStore(); const [tab, setTab] = useState(s.route.tab || "bengkel");
  const mgr = KB.isManajer() && s.canWrite;
  return html`<div class="page">
    <div class="ph"><div><h1>Pengaturan</h1><p class="sub">${mgr ? "Hanya manajer (Editor/Owner) yang dapat mengubah pengaturan." : "Anda melihat sebagai staf; pengaturan hanya bisa diubah manajer."}</p></div></div>
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["bengkel", "Bengkel"], ["pajak", "Pajak & akuntansi"], ["tim", "Tim, stall & gudang"], ["akses", "Akses & peran"], ["log", "Log audit & AI"], ["data", "Data & backup"]]}/>
    ${tab === "bengkel" && html`<${CfgForm} mgr=${mgr} fields=${[["nama", "Nama bengkel"], ["telp", "Telepon / WA"], ["alamat", "Alamat lengkap (tampil di bawah nama pada struk)", "span2"], ["web", "Website", "", "web"], ...(window.KB_HOST ? [] : [["adminWeb", "Halaman pengelolaan website (tombol Kelola Website)", "", "adminweb"]]), ["rekening", "Rekening untuk transfer (bank, no., a.n.)", "span2"], ["footer", "Pesan di bawah invoice", "span2"], ["ketentuan", "Ketentuan di bawah kwitansi & invoice (satu poin per baris)", "span2", "area"], ["jamBuka", "Jam buka bengkel (0–23, mis. 8). Dipakai menghitung perkiraan selesai di halaman pantau pelanggan", "", "int"], ["jamTutup", "Jam tutup bengkel (1–24, mis. 17)", "", "int"], ["garansiHari", "Garansi pekerjaan default (hari)", "", "int"], ["intervalServisBulan", "Pengingat servis berkala (bulan)", "", "int"], ["maxDiskonStaf", "Batas diskon tanpa manajer (%)", "", "int"], ["batasTahapHari", "Peringatan bila tertahan di satu tahap (hari)", "", "int"]]}/>`}
    ${tab === "pajak" && html`<${PajakCfg} mgr=${mgr}/>`}
    ${tab === "tim" && html`<${Tim} mgr=${mgr}/>`}
    ${tab === "akses" && html`<div class="panel stack"><h2>Siapa bisa apa</h2>
      <div class="tw"><table><thead><tr><th>Peran</th><th>Akses di menu Share</th><th>Bisa</th></tr></thead><tbody>
        <tr><td><b>Manajer / pemilik</b></td><td>Owner atau Editor</td><td>Semua, termasuk harga beli & harga jual, tarif jasa, diskon besar, batalkan invoice, hapus pembayaran, jurnal umum, tutup buku, pengaturan pajak.</td></tr>
        <tr><td><b>Staf</b> (SA, kasir, gudang, mekanik)</td><td>Contributor</td><td>Membuat WO & estimasi, foto, mencatat persetujuan, memindah tahap, QC, membuat invoice setelah QC, menerima pembayaran, PO & penerimaan barang, stok opname. Tidak melihat harga pokok.</td></tr>
        <tr><td><b>Hanya lihat</b></td><td>Viewer / Commenter</td><td>Tidak dapat membuka data pelanggan maupun mengubah apa pun.</td></tr>
      </tbody></table></div>
      <p class="muted small">Anda masuk sebagai <b>${s.role === "manajer" ? "manajer" : "staf"}</b>. Setiap perubahan penting tercatat di log audit. Pembatasan harga pokok untuk staf berlaku di tampilan aplikasi; pengaturan, katalog jasa, dan kunci periode juga dikunci di sisi server.</p></div>`}
    ${tab === "log" && html`<${Logs}/>`}
    ${tab === "data" && html`<${DataTab} mgr=${mgr}/>`}
  </div>`;
};

const CfgForm = ({ mgr, fields }) => {
  const s = KB.useStore(); const [f, setF] = useState(s.cfg); useEffect(() => setF(s.cfg), [s.cfg]);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => { await KB.db().doc("cfg/toko").set(f); KB.audit("Ubah pengaturan", "", fields.map(x => x[0]).join(",")); KB.toast("Pengaturan tersimpan"); };
  return html`<div class="panel stack"><div class="g2">${fields.map(([k, l, c, t]) => html`<${KB.F} key=${k} l=${l} cls=${c || ""}>${t === "int" ? html`<${KB.Money} disabled=${!mgr} value=${f[k]} onChange=${v => set(k, v)}/>` : t === "area" ? html`<textarea rows="4" disabled=${!mgr} value=${f[k] ?? (k === "ketentuan" ? KB.KETENTUAN : "")} onChange=${e => set(k, e.target.value)}></textarea>` : html`<input disabled=${!mgr} value=${(t === "web" && f[k] === undefined ? KB.WEB : t === "adminweb" && f[k] === undefined ? KB.ADMIN_WEB : f[k]) || ""} onChange=${e => set(k, e.target.value)}/>`}</${KB.F}>`)}</div>
    ${mgr && html`<div><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}></div>`}</div>`;
};

const PajakCfg = ({ mgr }) => {
  const s = KB.useStore(); const [f, setF] = useState({ pkp: false, ppnRate: 12, dppFactor: 11 / 12, rezimPph: "final", pphFinalRate: 0.5, pph23Rate: 2, ...s.cfg });
  useEffect(() => setF(x => ({ ...x, ...s.cfg })), [s.cfg]);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => { await KB.db().doc("cfg/toko").set({ ...s.cfg, ...f }); KB.audit("Ubah pengaturan pajak", "", "PPN " + f.ppnRate + "% × " + f.dppFactor + "; PPh " + f.rezimPph); KB.toast("Pengaturan pajak tersimpan"); };
  const eff = f.pkp ? f.ppnRate * f.dppFactor : 0;
  return html`<div class="stack">
    <div class="note warn">Tarif tidak ditanam permanen di aplikasi; ubah di sini bila aturan berubah. Invoice lama menyimpan tarif saat dibuat. Tentukan bersama konsultan pajak: status PKP, skema DPP nilai lain, dan rezim PPh sesuai bentuk usaha (perorangan/CV/PT).</div>
    <div class="panel stack"><h2>PPN</h2>
      <label class="ck"><input type="checkbox" disabled=${!mgr} checked=${f.pkp} onChange=${e => set("pkp", e.target.checked)}/>Bengkel sudah Pengusaha Kena Pajak (PKP), pungut PPN di invoice</label>
      <div class="g3">
        <${KB.F} l="NPWP bengkel"><input disabled=${!mgr} value=${f.npwp || ""} onChange=${e => set("npwp", e.target.value)}/></${KB.F}>
        <${KB.F} l="Tarif PPN (%)"><${KB.Qty} disabled=${!mgr} value=${f.ppnRate} onChange=${v => set("ppnRate", v)}/></${KB.F}>
        <${KB.F} l="Pengali DPP" hint="1 = DPP penuh; 0,9167 = 11/12 (DPP nilai lain)"><select disabled=${!mgr} value=${String(Math.round(f.dppFactor * 10000) / 10000)} onChange=${e => set("dppFactor", +e.target.value)}><option value="1">100% (DPP penuh)</option><option value="0.9167">11/12 (DPP nilai lain)</option></select></${KB.F}>
      </div>
      <p class="small">Tarif efektif di invoice: <b>${KB.qty(eff)}%</b> dari harga setelah diskon.</p></div>
    <div class="panel stack"><h2>PPh</h2>
      <${KB.Seg} val=${f.rezimPph} set=${v => mgr && set("rezimPph", v)} opts=${[["final", "PPh Final UMKM"], ["umum", "Tarif umum (pembukuan)"]]}/>
      <div class="g3">
        ${f.rezimPph === "final" && html`<${KB.F} l="Tarif PPh final (%)"><${KB.Qty} disabled=${!mgr} value=${f.pphFinalRate} onChange=${v => set("pphFinalRate", v)}/></${KB.F}>`}
        <${KB.F} l="Tarif PPh 23 atas jasa (%)" hint="Dipakai untuk usulan potongan oleh mitra"><${KB.Qty} disabled=${!mgr} value=${f.pph23Rate} onChange=${v => set("pph23Rate", v)}/></${KB.F}>
        <${KB.F} l="Mulai pembukuan (bulan)"><input type="month" disabled=${!mgr} value=${f.mulaiBuku || ""} onChange=${e => set("mulaiBuku", e.target.value)}/></${KB.F}>
      </div></div>
    <div class="panel"><h2>Bagan akun (COA)</h2><div class="tw" style="margin-top:8px"><table><thead><tr><th>Kode</th><th>Nama akun</th><th>Kelompok</th></tr></thead><tbody>${KB.COA.map(a => html`<tr key=${a.k}><td class="mono">${a.k}</td><td>${a.n}</td><td>${a.t}</td></tr>`)}</tbody></table></div>
      <p class="muted small" style="margin-top:8px">Jurnal otomatis: invoice (Piutang / Pendapatan jasa, Pendapatan sparepart, PPN keluaran), pemakaian part (HPP / Persediaan), pembayaran (Kas/Bank, PPh 23 dibayar dimuka / Piutang), pembelian (Persediaan, PPN masukan / Utang), stok opname (Selisih persediaan).</p></div>
    ${mgr && html`<div><${KB.Btn} cls="pri" onClick=${save}>Simpan pengaturan pajak</${KB.Btn}></div>`}
  </div>`;
};

const Tim = ({ mgr }) => {
  const s = KB.useStore();
  const [mek, setMek] = useState(s.master.mekanik || []); const [txt, setTxt] = useState({ sa: (s.master.sa || []).join("\n"), stall: (s.master.stall || []).join("\n"), gudang: (s.master.gudang || ["Gudang Utama"]).join("\n") });
  useEffect(() => { setMek(s.master.mekanik || []); setTxt({ sa: (s.master.sa || []).join("\n"), stall: (s.master.stall || []).join("\n"), gudang: (s.master.gudang || ["Gudang Utama"]).join("\n") }); }, [s.master]);
  const lines = v => v.split("\n").map(x => x.trim()).filter(Boolean);
  const save = async () => { await KB.db().doc("cfg/master").set({ mekanik: mek.filter(m => m.nama.trim()).map(m => ({ ...m, keahlian: KB.keahlian(m.keahlian) || KB.KEAHLIAN[0] })), sa: lines(txt.sa), stall: lines(txt.stall), gudang: lines(txt.gudang).length ? lines(txt.gudang) : ["Gudang Utama"] }); KB.audit("Ubah tim/stall/gudang"); KB.toast("Tersimpan"); };
  return html`<div class="stack">
    <div class="panel stack"><h2>Mekanik & tukang</h2>
      ${mek.map((m, i) => html`<div key=${m.id} class="row"><${KB.F} l="Nama"><input disabled=${!mgr} value=${m.nama} onChange=${e => setMek(xs => xs.map((x, j) => j === i ? { ...x, nama: e.target.value } : x))}/></${KB.F}>
        <${KB.F} l="Keahlian"><select disabled=${!mgr} value=${KB.keahlian(m.keahlian) || KB.KEAHLIAN[0]} onChange=${e => setMek(xs => xs.map((x, j) => j === i ? { ...x, keahlian: e.target.value } : x))}>${KB.KEAHLIAN.map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
        ${mgr && html`<button class="btn danger" onClick=${() => setMek(xs => xs.filter((x, j) => j !== i))}>Hapus</button>`}</div>`)}
      ${mgr && html`<div><button class="btn" onClick=${() => setMek(xs => [...xs, { id: KB.uid(), nama: "", keahlian: KB.KEAHLIAN[0] }])}>+ Tambah mekanik</button></div>`}</div>
    <div class="g3">
      <div class="panel stack"><h2>Service advisor</h2><${KB.F} l="Satu nama per baris"><textarea disabled=${!mgr} rows="5" value=${txt.sa} onChange=${e => setTxt(x => ({ ...x, sa: e.target.value }))}></textarea></${KB.F}></div>
      <div class="panel stack"><h2>Stall / bay</h2><${KB.F} l="Satu per baris"><textarea disabled=${!mgr} rows="5" value=${txt.stall} onChange=${e => setTxt(x => ({ ...x, stall: e.target.value }))} placeholder=${"Stall 1 (ketok)\nStall 2\nBooth cat"}></textarea></${KB.F}></div>
      <div class="panel stack"><h2>Gudang</h2><${KB.F} l="Satu per baris"><textarea disabled=${!mgr} rows="5" value=${txt.gudang} onChange=${e => setTxt(x => ({ ...x, gudang: e.target.value }))}></textarea></${KB.F}></div>
    </div>
    ${mgr && html`<div><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}></div>`}
  </div>`;
};

const Logs = () => {
  const [m, setM] = useState(KB.mkey(Date.now())); const [kind, setKind] = useState("audit"); const [rows, setRows] = useState(null); const [names, setNames] = useState({});
  useEffect(() => { setRows(null); KB.db().collection("bulan/" + m + "/" + kind).orderBy("t", "desc").limit(500).get().then(sn => { const r = sn.docs.map(d => ({ id: d.id, ...d.data() })); setRows(r); const ids = [...new Set(r.map(x => x.uid).filter(Boolean))]; if (ids.length && KB.cap.user) KB.cap.user.profiles(ids.slice(0, 64)).then(setNames).catch(() => {}); }).catch(e => { console.error(e); setRows([]); }); }, [m, kind]);
  const nm = u => (names[u] && names[u].name) || "–";
  return html`<div class="panel stack">
    <div class="row"><${KB.Seg} val=${kind} set=${setKind} opts=${[["audit", "Log audit"], ["ai", "Log keputusan AI"]]}/><${KB.F} l="Bulan"><input type="month" value=${m} onChange=${e => setM(e.target.value)}/></${KB.F}></div>
    ${rows === null ? html`<p class="muted">Memuat…</p>` : html`<div class="tw"><table><thead><tr><th>Waktu</th><th>Oleh</th>${kind === "audit" ? html`<th>Aksi</th><th>Ref</th><th>Detail</th>` : html`<th>Fitur</th><th>Ref</th><th>Masukan</th><th>Keputusan</th>`}</tr></thead><tbody>
      ${rows.map(r => html`<tr key=${r.id}><td class="mono small" style="white-space:nowrap">${KB.tglJam(r.t)}</td><td class="small">${nm(r.uid)}</td>${kind === "audit" ? html`<td>${r.aksi}</td><td class="mono small">${r.ref}</td><td class="small">${r.detail}</td>` : html`<td>${r.fitur}</td><td class="mono small">${r.ref}</td><td class="small" style="max-width:320px;overflow-wrap:anywhere">${r.ringkas}</td><td class="small">${r.keputusan}</td>`}</tr>`)}
    </tbody></table>${!rows.length && html`<${KB.Empty}>Belum ada catatan di bulan ini.</${KB.Empty}>`}</div>`}</div>`;
};

const DataTab = ({ mgr }) => {
  const s = KB.useStore();
  const backup = async () => {
    const j = await KB.loadJournals(true);
    const data = { dibuat: new Date().toISOString(), cfg: s.cfg, master: s.master, pelanggan: s.pelanggan, kendaraan: s.kendaraan, mitra: s.mitra, barang: s.barang, jasa: s.jasa, supplier: s.supplier, wo: s.wo, po: s.po, jurnal: j };
    KB.saveFile("Backup-bengkel-" + KB.ymd(Date.now()) + ".json", JSON.stringify(data, null, 1));
    KB.audit("Unduh backup");
  };
  const hapusContoh = async () => {
    const cols = ["barang", "jasa", "mitra", "supplier"]; const items = cols.flatMap(c => s[c].filter(x => x.contoh).map(x => [c, x.id]));
    if (!items.length) return KB.toast("Tidak ada data contoh lagi");
    if (!await KB.confirm("Hapus " + items.length + " data contoh?", "Barang, jasa, mitra, dan supplier bertanda contoh dihapus. Data yang sudah Anda ubah tidak ikut terhapus.", "Hapus", true)) return;
    const nilai = KB.sum(s.barang.filter(b => b.contoh), b => Math.max(0, b.stok || 0) * (b.hargaBeli || 0));
    if (nilai) await KB.journal(Date.now(), "CONTOH", "Hapus persediaan data contoh", [{ a: "3101", d: nilai }, { a: "1301", k: nilai }], "awal");
    for (const [c, id] of items) await KB.db().doc(c + "/" + id).delete();
    KB.audit("Hapus data contoh", "", items.length + " dokumen"); KB.toast("Data contoh dihapus");
  };
  return html`<div class="stack">
    <div class="panel stack"><h2>Backup</h2><p class="muted">Data tersimpan di cloud. Untuk cadangan sendiri, unduh salinan lengkap (JSON) secara berkala, misalnya setiap akhir hari atau setelah tutup buku. Simpan di tempat aman karena berisi data pribadi pelanggan.</p>
      <div><button class="btn pri" onClick=${backup}>Unduh backup sekarang</button></div></div>
    ${mgr && html`<div class="panel stack"><h2>Data contoh</h2><p class="muted">Data bertanda <span class="chip acc">contoh</span> diisi supaya aplikasi bisa langsung dicoba. Hapus setelah data asli masuk.</p><div><button class="btn danger" onClick=${hapusContoh}>Hapus semua data contoh</button></div></div>`}
    <div class="panel stack"><h2>Pelindungan data pribadi</h2><p class="muted small">Data pelanggan hanya terbuka untuk anggota yang diberi akses Contributor ke atas. Pelanggan yang minta datanya dihapus: buka Pelanggan → pilih nama → Hapus (bila belum punya work order). Foto STNK yang dibaca AI tidak disimpan.</p></div>
  </div>`;
};

/* ---------- Shell ---------- */
/* Numbered eyebrow above each page, as in the design system's section header */
const EYEBROW = (() => { const o = {}; let n = 0; NAV.forEach(([k, l]) => { if (k !== "sep") { n++; o[k] = String(n).padStart(2, "0") + " · " + l; } }); return o; })();
/* Link to the company-profile website's backend. Login happens at kilauberlian.com/admin, which sends
   the admin on to this ERP; from here this button opens the backend page (not the login page). */
KB.ADMIN_WEB = "https://kilauberlian.com/kelola-website"; /* Laravel route that marks the session as coming from the ERP, then opens the Filament panel */
KB.HOST = window.KB_HOST || null; /* set by the Laravel bridge when the ERP runs on the workshop's own website */
KB.adminWeb = () => {
  if (KB.HOST) return KB.HOST.kelolaWeb || ""; /* same domain: /kelola-website */
  const c = KB.get().cfg, v = String(c.adminWeb === undefined ? KB.ADMIN_WEB : c.adminWeb || "").trim();
  return /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$))/i.test(v) ? v : ""; /* http only for testing on this computer */
};
const KelolaWeb = ({ cls, menu }) => {
  const u = KB.adminWeb(); if (!KB.isManajer() || !u) return null;
  const isi = menu ? html`<span style="display:flex;gap:10px;align-items:center"><${KB.Icon} n="globe"/><b>Kelola Website</b></span><span></span>` : html`<${KB.Icon} n="globe"/>Kelola Website`;
  return KB.HOST ? html`<a class=${cls} href=${u} title="Kelola website company profile">${isi}</a>`
    : html`<a class=${cls} href=${u} target="_blank" rel="noopener" title="Kelola website company profile (tab baru)">${isi}</a>`;
};
/* Sign-out, only when the ERP runs inside the website (one login for both) */
const Keluar = ({ cls, menu }) => {
  if (!KB.HOST || !KB.HOST.keluar) return null;
  const isi = menu ? html`<span style="display:flex;gap:10px;align-items:center"><${KB.Icon} n="logout"/><b>Keluar</b></span><span></span>` : html`<${KB.Icon} n="logout"/>Keluar`;
  return html`<form method="post" action=${KB.HOST.keluar} style="margin:0"><input type="hidden" name="_token" value=${KB.HOST.csrf}/><button type="submit" class=${cls} style="width:100%">${isi}</button></form>`;
};
const Menu = () => html`<div class="page"><h1>Menu</h1><div class="stack"><${KelolaWeb} cls="wocard" menu/><${Keluar} cls="wocard" menu/>${NAV.filter(n => n[0] !== "sep").map(([k, l, i]) => html`<button key=${k} class="wocard" onClick=${() => KB.go(k)}><span style="display:flex;gap:10px;align-items:center"><${KB.Icon} n=${i}/><b>${l}</b></span><span></span></button>`)}</div></div>`;

const App = () => {
  const s = KB.useStore(); const r = s.route;
  if (s.error && !s.ready) return html`<div class="loading"><img class="mark" src="img/logo-v2.png" alt="Logo Kilau Berlian"/><div>${s.error}</div></div>`;
  if (!s.ready) return html`<div class="loading"><img class="mark" src="img/logo-v2.png" alt="Logo Kilau Berlian"/><div>Memuat data bengkel…</div></div>`;
  const cur = r.p === "wo" ? "wolist" : r.p;
  const page = r.p === "beranda" ? html`<${KB.BerandaPage}/>` : r.p === "wolist" ? html`<${KB.WOListPage}/>` : r.p === "wo" ? html`<${KB.WODetailPage} key=${r.id} id=${r.id}/>`
    : r.p === "produksi" ? html`<${KB.BoardPage}/>` : r.p === "pelanggan" ? html`<${KB.PelangganPage}/>` : r.p === "inventori" ? html`<${KB.InventoriPage}/>`
    : r.p === "jasa" ? html`<${KB.JasaPage}/>` : r.p === "keuangan" ? html`<${KB.KeuanganPage}/>` : r.p === "pajak" ? html`<${KB.PajakPage}/>`
    : r.p === "laporan" ? html`<${KB.LaporanPage}/>` : r.p === "pengaturan" ? html`<${KB.PengaturanPage}/>` : r.p === "antrian" ? html`<${KB.AntrianPage}/>` : r.p === "menu" ? html`<${Menu}/>` : html`<${KB.BerandaPage}/>`;
  const waiting = s.wo.filter(w => w.status === "menunggu").length;
  const antre = KB.antrianHariIni(s).filter(a => a.status === "menunggu").length;
  return html`<div class="shell">
    <nav class="rail" aria-label="Menu utama">
      <div class="logo"><img class="mark" src="img/logo-v2.png" alt="Logo Kilau Berlian"/><div class="brandtxt"><span class="wmk" role="img" aria-label="Kilau Berlian"><i></i></span><small>Sistem Bengkel</small></div></div>
      ${NAV.map(([k, l, i], idx) => k === "sep" ? html`<div key=${"s" + idx} class="navsep">${l}</div>` : html`<button key=${k} class="navbtn" aria-current=${cur === k ? "page" : null} onClick=${() => KB.go(k)}><${KB.Icon} n=${i}/>${l}${k === "wolist" && waiting ? html`<span class="badge" title="menunggu persetujuan">${waiting}</span>` : ""}${k === "antrian" && antre ? html`<span class="badge" title="pelanggan menunggu">${antre}</span>` : ""}</button>`)}
      ${KB.isManajer() && KB.adminWeb() && html`<div class="navsep">Website</div>`}<${KelolaWeb} cls="navbtn"/><${Keluar} cls="navbtn"/>
      <div class="who"><span class="av" aria-hidden="true">${((s.me && s.me.name) || "P").trim().charAt(0).toUpperCase()}</span><span><b>${s.me && s.me.name ? s.me.name : "Pengguna"}</b>${s.role === "manajer" ? "Manajer" : "Staf"}${!s.canWrite ? " · hanya lihat" : ""}</span></div>
    </nav>
    <main class="main">
      ${!s.canWrite && html`<div class="note warn" style="max-width:1240px;margin:0 auto 12px">Anda hanya bisa melihat. Minta pemilik memberi akses Contributor agar bisa mencatat.</div>`}
      ${s.error && html`<div class="note bad" style="max-width:1240px;margin:0 auto 12px">${s.error}</div>`}
      <div class="mtop"><img class="mark" src="img/logo-v2.png" alt="Logo Kilau Berlian"/><div class="brandtxt"><span class="wmk" role="img" aria-label="Kilau Berlian"><i></i></span><small>Sistem Bengkel</small></div></div>
      ${page}
    </main>
    <nav class="bottombar" aria-label="Menu cepat">${[["beranda", "Beranda", "home"], ["antrian", "Antrian", "queue"], ["wolist", "WO", "wo"], ["produksi", "Produksi", "board"], ["menu", "Lainnya", "more"]].map(([k, l, i]) => html`<button key=${k} aria-current=${cur === k || (k === "menu" && !["beranda", "antrian", "wolist", "produksi"].includes(cur)) ? "page" : null} onClick=${() => KB.go(k)}><${KB.Icon} n=${i}/>${l}${k === "antrian" && antre ? html`<span class="badge">${antre}</span>` : ""}</button>`)}</nav>
    <${KB.ConfirmHost}/><${KB.ToastHost}/>
  </div>`;
};

ReactDOM.createRoot(document.getElementById("root")).render(html`<${App}/>`);
KB.boot().catch(e => { console.error(e); KB.set({ error: "Aplikasi gagal dimuat. Muat ulang halaman." }); });
})();
