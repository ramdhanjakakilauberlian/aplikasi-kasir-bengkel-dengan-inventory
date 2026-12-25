/* Master data: customers, vehicles, partners (insurance/fleet), service catalog, reminders */
(function(){
"use strict";
const { html } = KB;
const { useState, useMemo, useEffect } = React;

KB.PelangganPage = () => {
  const s = KB.useStore(); const [tab, setTab] = useState(s.route.tab || "kendaraan"); const [q, setQ] = useState(s.route.q || "");
  useEffect(() => { setTab(s.route.tab || "kendaraan"); setQ(s.route.q || ""); }, [s.route]);
  const [edit, setEdit] = useState(null);
  const visits = useMemo(() => { const m = {}; s.wo.forEach(w => { if (w.status === "batal") return; const v = m[w.kendaraanId] || (m[w.kendaraanId] = { n: 0, last: 0, total: 0 }); v.n++; v.last = Math.max(v.last, w.tMasuk || 0); v.total += w.invoice ? w.invoice.total : 0; }); return m; }, [s.wo]);
  const due = KB.remindersDue(s);
  return html`<div class="page">
    <div class="ph"><div><h1>Pelanggan & Kendaraan</h1><p class="sub">Riwayat servis per nomor polisi, mitra asuransi & korporat, dan pengingat servis.</p></div>
      ${s.canWrite && tab === "mitra" && html`<button class="btn pri" onClick=${() => setEdit({ t: "mitra", x: {} })}>+ Mitra baru</button>`}</div>
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["kendaraan", "Kendaraan"], ["pelanggan", "Pelanggan"], ["mitra", "Asuransi & Korporat"], ["pengingat", "Pengingat & Follow-up", due.length || ""]]}/>
    ${tab !== "pengingat" && html`<input type="search" placeholder="Cari…" value=${q} onChange=${e => setQ(e.target.value)}/>`}
    ${tab === "kendaraan" && html`<div class="panel tw"><table><thead><tr><th>No. polisi</th><th>Kendaraan</th><th>Pemilik</th><th class="n">Kunjungan</th><th>Terakhir</th><th class="n">Total belanja</th></tr></thead><tbody>
      ${s.kendaraan.filter(k => { const p = s.pelanggan.find(x => x.id === k.pelangganId) || {}; return KB.match({ ...k, pn: p.nama, pt: p.telp }, q, ["nopol", "merk", "tipe", "vin", "pn", "pt"]); }).sort((a, b) => ((visits[b.id] || {}).last || 0) - ((visits[a.id] || {}).last || 0)).slice(0, 300).map(k => { const p = s.pelanggan.find(x => x.id === k.pelangganId) || {}; const v = visits[k.id] || {}; return html`<tr key=${k.id} class="click" onClick=${() => setEdit({ t: "kendaraan", x: k })}>
        <td><${KB.Nopol} v=${k.nopol}/></td><td>${KB.kendLabel(k)}<div class="muted small">${k.warna || ""}</div></td><td>${p.nama || "–"}<div class="muted small">${p.telp || ""}</div></td><td class="n">${v.n || 0}</td><td>${v.last ? KB.tgl(v.last) : "–"}</td><td class="n">${KB.rp(v.total)}</td></tr>`; })}
      </tbody></table>${!s.kendaraan.length && html`<${KB.Empty}>Kendaraan tercatat otomatis saat membuat work order.</${KB.Empty}>`}</div>`}
    ${tab === "pelanggan" && html`<div class="panel tw"><table><thead><tr><th>Nama</th><th>HP / WA</th><th>Alamat</th><th>Kendaraan</th></tr></thead><tbody>
      ${s.pelanggan.filter(p => KB.match(p, q, ["nama", "telp", "alamat", "npwp"])).sort((a, b) => a.nama.localeCompare(b.nama, "id")).slice(0, 300).map(p => html`<tr key=${p.id} class="click" onClick=${() => setEdit({ t: "pelanggan", x: p })}>
        <td>${p.nama}</td><td class="mono">${p.telp || "–"}</td><td class="small">${p.alamat || ""}</td><td>${s.kendaraan.filter(k => k.pelangganId === p.id).map(k => html`<span key=${k.id} style="margin-right:4px"><${KB.Nopol} v=${k.nopol}/></span>`)}</td></tr>`)}
      </tbody></table>${!s.pelanggan.length && html`<${KB.Empty}>Pelanggan tercatat otomatis saat membuat work order.</${KB.Empty}>`}</div>`}
    ${tab === "mitra" && html`<div class="panel tw"><table><thead><tr><th>Nama</th><th>Jenis</th><th>Kontak</th><th class="n">Termin</th><th>PPh 23</th><th class="n">Piutang berjalan</th></tr></thead><tbody>
      ${s.mitra.filter(m => KB.match(m, q, ["nama", "kontak", "npwp"])).map(m => { const pi = KB.sum(s.wo, w => KB.sum(KB.tagihan(w).filter(t => t.pihak === "mitra:" + m.id), t => Math.max(0, t.sisa))); return html`<tr key=${m.id} class="click" onClick=${() => setEdit({ t: "mitra", x: m })}>
        <td>${m.nama}${m.contoh ? html` <${KB.Chip} c="acc">contoh</${KB.Chip}>` : ""}</td><td><${KB.Chip} c=${m.jenis === "asuransi" ? "steel" : ""}>${m.jenis}</${KB.Chip}></td><td class="small">${m.kontak || ""}<div class="muted">${m.telp || ""}</div></td><td class="n">${m.top || 30} hari</td><td>${m.pph23 ? "Memotong" : "–"}</td><td class="n">${KB.rp(pi)}</td></tr>`; })}
      </tbody></table>${!s.mitra.length && html`<${KB.Empty}>Tambahkan perusahaan asuransi dan pelanggan korporat/fleet yang menagih dengan termin.</${KB.Empty}>`}</div>`}
    ${tab === "pengingat" && html`<${Pengingat} due=${due}/>`}
    ${edit && edit.t === "mitra" && html`<${MitraModal} m=${edit.x} onClose=${() => setEdit(null)}/>`}
    ${edit && edit.t === "kendaraan" && html`<${KendModal} k=${edit.x} onClose=${() => setEdit(null)}/>`}
    ${edit && edit.t === "pelanggan" && html`<${PelModal} p=${edit.x} onClose=${() => setEdit(null)}/>`}
  </div>`;
};

KB.remindersDue = s => {
  const now = Date.now(), out = [], bulan = s.cfg.intervalServisBulan || 6;
  s.wo.forEach(w => {
    if (w.status === "diserahkan" && w.followUp && !w.followUp.done && w.followUp.t <= now) out.push({ jenis: "Follow-up", wo: w, t: w.followUp.t, ket: "Tanyakan kepuasan & kondisi setelah perbaikan" });
    if (w.status === "booking" && w.jadwal && w.jadwal - now < KB.DAY && w.jadwal > now - KB.DAY) out.push({ jenis: "Booking", wo: w, t: w.jadwal, ket: "Jadwal kedatangan " + KB.tglJam(w.jadwal) });
  });
  s.kendaraan.forEach(k => {
    const last = k.servisTerakhir; if (!last) return;
    if (now - last > bulan * 30 * KB.DAY && !(k.diingatkan && k.diingatkan > last)) {
      const w = s.wo.find(x => x.kendaraanId === k.id); if (w && KB.isActive(w)) return;
      out.push({ jenis: "Servis berkala", k, t: last, ket: "Terakhir servis " + KB.tgl(last) });
    }
  });
  return out.sort((a, b) => a.t - b.t);
};

const Pengingat = ({ due }) => {
  const s = KB.useStore();
  if (!due.length) return html`<div class="panel"><${KB.Empty}>Tidak ada pengingat hari ini. Follow-up muncul beberapa hari setelah serah terima, dan pengingat servis muncul ${s.cfg.intervalServisBulan || 6} bulan setelah kunjungan terakhir.</${KB.Empty}></div>`;
  return html`<div class="panel tw"><table><thead><tr><th>Jenis</th><th>Kendaraan</th><th>Pelanggan</th><th>Keterangan</th><th></th></tr></thead><tbody>
    ${due.map((d, i) => { const k = d.k || KB.kendaraanOf(d.wo), p = s.pelanggan.find(x => x.id === k.pelangganId) || {};
      const msg = d.jenis === "Servis berkala" ? "Halo " + (p.nama || "") + ", sudah " + (s.cfg.intervalServisBulan || 6) + " bulan sejak servis terakhir " + k.nopol + " di " + (s.cfg.nama || "bengkel kami") + ". Yuk jadwalkan servis berkala. Balas pesan ini untuk booking."
        : d.jenis === "Booking" ? "Halo " + (p.nama || "") + ", mengingatkan jadwal servis " + k.nopol + " pada " + KB.tglJam(d.t) + "."
        : "Halo " + (p.nama || "") + ", terima kasih sudah mempercayakan " + k.nopol + " ke " + (s.cfg.nama || "kami") + ". Bagaimana kondisinya sekarang?";
      const done = async () => { if (d.wo && d.jenis === "Follow-up") await KB.woUpdate(d.wo, { followUp: { ...d.wo.followUp, done: true, tDone: Date.now() } }, "Follow-up selesai"); else if (d.k) await KB.db().doc("kendaraan/" + d.k.id).update({ diingatkan: Date.now() }); };
      return html`<tr key=${i}><td><${KB.Chip} c=${d.jenis === "Follow-up" ? "acc" : "steel"}>${d.jenis}</${KB.Chip}></td><td><${KB.Nopol} v=${k.nopol}/> ${KB.kendLabel(k)}</td><td>${p.nama || ""}<div class="muted small">${p.telp || "tanpa nomor"}</div></td><td class="small">${d.ket}</td>
        <td><div class="row" style="gap:6px;justify-content:flex-end">${p.telp && html`<a class="btn sm steel" href=${KB.waLink(p.telp, msg)} target="_blank" rel="noopener">WhatsApp</a>`}${d.wo && html`<button class="btn sm" onClick=${() => KB.go("wo", { id: d.wo.id })}>Buka WO</button>`}${s.canWrite && d.jenis !== "Booking" && html`<${KB.Btn} cls="sm" onClick=${done}>Selesai</${KB.Btn}>`}</div></td></tr>`; })}
  </tbody></table></div>`;
};

const MitraModal = ({ m, onClose }) => {
  const s = KB.useStore(); const [f, setF] = useState({ nama: "", jenis: "asuransi", kontak: "", telp: "", email: "", alamat: "", npwp: "", top: 30, pph23: false, ...m });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const save = async () => {
    if (!f.nama.trim()) return KB.toast("Nama wajib diisi");
    const { id, ...data } = f; data.contoh = false;
    if (id) await KB.db().doc("mitra/" + id).update(data); else await KB.db().doc("mitra/" + KB.uid()).set(data);
    KB.audit(id ? "Ubah mitra" : "Tambah mitra", f.nama); KB.toast("Tersimpan"); onClose();
  };
  return html`<${KB.Modal} title=${m.id ? "Ubah mitra" : "Mitra baru"} onClose=${onClose} foot=${s.canWrite && html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}>`}>
    <${KB.Seg} val=${f.jenis} set=${v => set("jenis", v)} opts=${[["asuransi", "Asuransi"], ["korporat", "Korporat / fleet"]]}/>
    <div class="g2">
      <${KB.F} l="Nama perusahaan" cls="span2"><input value=${f.nama} onChange=${e => set("nama", e.target.value)}/></${KB.F}>
      <${KB.F} l="Kontak (nama PIC)"><input value=${f.kontak} onChange=${e => set("kontak", e.target.value)}/></${KB.F}>
      <${KB.F} l="Telepon / WA"><input value=${f.telp} onChange=${e => set("telp", e.target.value)}/></${KB.F}>
      <${KB.F} l="Email penagihan"><input value=${f.email} onChange=${e => set("email", e.target.value)}/></${KB.F}>
      <${KB.F} l="NPWP"><input value=${f.npwp} onChange=${e => set("npwp", e.target.value)}/></${KB.F}>
      <${KB.F} l="Alamat" cls="span2"><input value=${f.alamat} onChange=${e => set("alamat", e.target.value)}/></${KB.F}>
      <${KB.F} l="Termin pembayaran (hari)"><${KB.Money} value=${f.top} onChange=${v => set("top", v)}/></${KB.F}>
      <label class="ck" style="align-self:end;padding-bottom:10px"><input type="checkbox" checked=${f.pph23} onChange=${e => set("pph23", e.target.checked)}/>Memotong PPh 23 atas jasa</label>
    </div></${KB.Modal}>`;
};

const KendModal = ({ k, onClose }) => {
  const s = KB.useStore(); const [f, setF] = useState({ ...k }); const set = (a, v) => setF(x => ({ ...x, [a]: v }));
  const hist = s.wo.filter(w => w.kendaraanId === k.id);
  const save = async () => { const { id, ...d } = f; d.nopol = (d.nopol || "").toUpperCase(); await KB.db().doc("kendaraan/" + id).update(d); KB.toast("Tersimpan"); onClose(); };
  return html`<${KB.Modal} wide title=${k.nopol} sub=${KB.kendLabel(k)} onClose=${onClose} foot=${s.canWrite && html`<button class="btn" onClick=${onClose}>Tutup</button><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}>`}>
    <div class="g3">${[["nopol", "No. polisi"], ["merk", "Merk"], ["tipe", "Tipe"], ["tahun", "Tahun"], ["warna", "Warna"], ["kodeWarna", "Kode warna cat"], ["vin", "No. rangka"], ["noMesin", "No. mesin"]].map(([a, l]) => html`<${KB.F} key=${a} l=${l}><input value=${f[a] || ""} onChange=${e => set(a, e.target.value)}/></${KB.F}>`)}
      <${KB.F} l="Pemilik"><select value=${f.pelangganId || ""} onChange=${e => set("pelangganId", e.target.value)}>${s.pelanggan.map(p => html`<option key=${p.id} value=${p.id}>${p.nama}</option>`)}</select></${KB.F}></div>
    <h3>Riwayat servis</h3>
    ${hist.length ? html`<div class="tw"><table><thead><tr><th>Tanggal</th><th>No. WO</th><th>Pekerjaan</th><th>Status</th><th class="n">Total</th></tr></thead><tbody>${hist.map(w => html`<tr key=${w.id} class="click" onClick=${() => KB.go("wo", { id: w.id })}><td>${KB.tgl(w.tMasuk)}</td><td class="mono small">${w.no}</td><td class="small">${(w.items || []).map(i => i.nama).slice(0, 4).join(", ") || w.keluhan}</td><td><${KB.StatusChip} s=${w.status}/></td><td class="n">${KB.rp(KB.woCalc(w).total)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">Belum ada.</p>`}
  </${KB.Modal}>`;
};

const PelModal = ({ p, onClose }) => {
  const s = KB.useStore(); const [f, setF] = useState({ ...p }); const set = (a, v) => setF(x => ({ ...x, [a]: v }));
  const punyaWO = s.wo.some(w => w.pelangganId === p.id);
  const save = async () => { const { id, ...d } = f; await KB.db().doc("pelanggan/" + id).update(d); KB.toast("Tersimpan"); onClose(); };
  const hapus = async () => { if (!await KB.confirm("Hapus data " + p.nama + "?", "Data pribadi pelanggan ini dihapus (permintaan sesuai UU PDP). Hanya bisa bila belum ada work order.", "Hapus", true)) return; await KB.db().doc("pelanggan/" + p.id).delete(); KB.audit("Hapus pelanggan", p.nama); onClose(); };
  return html`<${KB.Modal} title=${p.nama} onClose=${onClose} foot=${s.canWrite && html`${KB.isManajer() && !punyaWO && html`<button class="btn danger" style="margin-right:auto" onClick=${hapus}>Hapus</button>`}<button class="btn" onClick=${onClose}>Tutup</button><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}>`}>
    <div class="g2">${[["nama", "Nama"], ["telp", "HP / WA"], ["email", "Email"], ["npwp", "NPWP"]].map(([a, l]) => html`<${KB.F} key=${a} l=${l}><input value=${f[a] || ""} onChange=${e => set(a, e.target.value)}/></${KB.F}>`)}
      <${KB.F} l="Alamat" cls="span2"><input value=${f.alamat || ""} onChange=${e => set("alamat", e.target.value)}/></${KB.F}></div>
    <label class="ck"><input type="checkbox" checked=${f.tolakPromo || false} onChange=${e => set("tolakPromo", e.target.checked)}/>Pelanggan tidak mau dihubungi untuk pengingat/promosi</label>
  </${KB.Modal}>`;
};

/* ---------- Service catalog ---------- */
KB.JASA_KAT = ["Servis Berkala", "Mesin", "Transmisi & Kopling", "Rem", "Kaki-kaki & Kemudi", "AC", "Kelistrikan", "Body & Cat", "Detailing", "Lain-lain"];
/* Categories: the standard list plus any category already used in the catalog */
KB.jasaKats = () => { const seen = new Set(KB.JASA_KAT); KB.get().jasa.forEach(j => j.kategori && seen.add(j.kategori)); return [...seen]; };
const kodeSort = (a, b) => (a.kode || "~").localeCompare(b.kode || "~", "id", { numeric: true }) || a.nama.localeCompare(b.nama, "id");
KB.JasaPage = () => {
  const s = KB.useStore(); const [q, setQ] = useState(""); const [k, setK] = useState(""); const [edit, setEdit] = useState(null);
  const mgr = KB.isManajer() && s.canWrite;
  const kats = KB.jasaKats();
  const list = s.jasa.filter(j => (!k || j.kategori === k) && KB.match(j, q, ["kode", "nama", "panel", "kategori", "lingkup"])).sort((a, b) => kats.indexOf(a.kategori) - kats.indexOf(b.kategori) || kodeSort(a, b));
  const per = {}; s.jasa.forEach(j => per[j.kategori || "Lain-lain"] = (per[j.kategori || "Lain-lain"] || 0) + 1);
  const exp = () => KB.saveFile("Katalog-Jasa-" + KB.ymd(Date.now()) + ".csv", KB.csv([["Kode", "Nama jasa", "Kategori", "Divisi", "Jam", "Tarif", "Lingkup pekerjaan", "Interval / kapan perlu", "Kisaran pasar", "Dasar harga"], ...list.map(j => [j.kode, j.nama, j.kategori, j.divisi, j.jam, j.harga, j.lingkup, j.interval, j.kisaran, j.dasar])]));
  return html`<div class="page">
    <div class="ph"><div><h1>Katalog Jasa</h1><p class="sub">${s.jasa.length} jasa dengan tarif dan jam kerja standar (flat rate). Hanya manajer yang bisa mengubah tarif.</p></div>
      <div class="row"><button class="btn" onClick=${exp}>Unduh CSV</button>${mgr && html`<button class="btn pri" onClick=${() => setEdit({})}>+ Jasa baru</button>`}</div></div>
    <div class="row"><${KB.F} l="Cari kode, nama, atau lingkup pekerjaan"><input type="search" value=${q} onChange=${e => setQ(e.target.value)} placeholder="mis. kampas, BD-04, freon"/></${KB.F}>
      <${KB.F} l="Kategori"><select value=${k} onChange=${e => setK(e.target.value)}><option value="">Semua kategori</option>${kats.filter(x => per[x]).map(x => html`<option key=${x} value=${x}>${x} (${per[x]})</option>`)}</select></${KB.F}></div>
    <div class="panel tw"><table><thead><tr><th>Kode</th><th>Jasa</th><th>Kategori</th><th class="n">Jam</th><th class="n">Tarif</th></tr></thead><tbody>
      ${list.map(j => html`<tr key=${j.id} class=${mgr ? "click" : ""} onClick=${() => mgr && setEdit(j)}><td class="mono small" style="white-space:nowrap">${j.kode || ""}</td>
        <td><b>${j.nama}</b>${j.contoh ? html` <${KB.Chip} c="acc">contoh</${KB.Chip}>` : ""}${j.lingkup ? html`<div class="muted small">${j.lingkup}</div>` : ""}${j.interval ? html`<div class="muted small">Kapan: ${j.interval}</div>` : ""}</td>
        <td class="small">${j.kategori || ""}</td><td class="n">${KB.qty(j.jam)}</td>
        <td class="n">${j.harga ? KB.rp(j.harga) : html`<${KB.Chip} c="warn">gratis / isi manual</${KB.Chip}>`}${j.kisaran ? html`<div class="muted small">pasar ${j.kisaran}</div>` : ""}${j.dasar ? html`<div><${KB.Chip} c=${j.dasar === "Riset" ? "ok" : ""}>${j.dasar}</${KB.Chip}></div>` : ""}</td></tr>`)}
    </tbody></table>${!list.length && html`<${KB.Empty}>${s.jasa.length ? "Tidak ada jasa yang cocok." : "Belum ada jasa."}</${KB.Empty}>`}</div>
    ${edit && html`<${JasaModal} j=${edit} onClose=${() => setEdit(null)}/>`}
  </div>`;
};
const JasaModal = ({ j, onClose }) => {
  const [f, setF] = useState({ kode: "", nama: "", kategori: "Mesin", panel: "", jam: 1, harga: 0, lingkup: "", interval: "", kisaran: "", ...j }); const set = (a, v) => setF(x => ({ ...x, [a]: v }));
  const save = async () => {
    if (!f.nama.trim()) return KB.toast("Nama wajib diisi");
    const kode = (f.kode || "").trim().toUpperCase();
    if (kode && KB.get().jasa.some(x => x.kode === kode && x.id !== j.id)) return KB.toast("Kode " + kode + " sudah dipakai");
    const { id, ...d } = f; d.kode = kode; d.contoh = false;
    if (id) await KB.db().doc("jasa/" + id).update(d); else await KB.db().doc("jasa/" + (kode && /^[A-Za-z0-9_-]+$/.test(kode) && !KB.get().jasa.some(x => x.id === kode) ? kode : KB.uid())).set(d);
    KB.audit(id ? "Ubah tarif jasa" : "Tambah jasa", f.nama, KB.rp(f.harga)); onClose();
  };
  const del = async () => { if (await KB.confirm("Hapus " + j.nama + "?", "WO lama yang memakai jasa ini tidak berubah.", "Hapus", true)) { await KB.db().doc("jasa/" + j.id).delete(); KB.audit("Hapus jasa", j.nama); onClose(); } };
  return html`<${KB.Modal} title=${j.id ? "Ubah jasa" : "Jasa baru"} onClose=${onClose} foot=${html`${j.id && html`<button class="btn danger" style="margin-right:auto" onClick=${del}>Hapus</button>`}<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${save}>Simpan</${KB.Btn}>`}>
    <div class="g2"><${KB.F} l="Kode"><input class="mono" value=${f.kode} onChange=${e => set("kode", e.target.value)} placeholder="mis. MS-45"/></${KB.F}>
      <${KB.F} l="Kategori"><select value=${f.kategori} onChange=${e => set("kategori", e.target.value)}>${KB.jasaKats().map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
      <${KB.F} l="Nama jasa" cls="span2"><input value=${f.nama} onChange=${e => set("nama", e.target.value)}/></${KB.F}>
      <${KB.F} l="Lingkup pekerjaan" cls="span2"><input value=${f.lingkup} onChange=${e => set("lingkup", e.target.value)}/></${KB.F}>
      <${KB.F} l="Jam kerja standar"><${KB.Qty} value=${f.jam} onChange=${v => set("jam", v)}/></${KB.F}>
      <${KB.F} l="Tarif (Rp)"><${KB.Money} value=${f.harga} onChange=${v => set("harga", v)}/></${KB.F}>
      <${KB.F} l="Interval / kapan perlu"><input value=${f.interval} onChange=${e => set("interval", e.target.value)}/></${KB.F}>
      <${KB.F} l="Panel (untuk body & cat)"><input value=${f.panel} onChange=${e => set("panel", e.target.value)} placeholder="Bumper depan, pintu…"/></${KB.F}></div>
  </${KB.Modal}>`;
};
})();
