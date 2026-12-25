/* Finance (journals, AR/AP, expenses, bank reconciliation, period close) and tax recap */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect, useMemo } = React;

/* Load journals from book start to now, cached per session */
let jCache = null, jListeners = new Set();
KB.loadJournals = async (force) => {
  if (jCache && !force) return jCache;
  const s = KB.get();
  /* balances must start from the very first journal: without a set start month, look back 10 years and remember the first month found */
  const start = s.cfg.mulaiBuku ? KB.parseDate(s.cfg.mulaiBuku + "-01") : KB.monthStart(Date.now(), -119);
  jCache = await KB.loadMonths("jurnal", start, Date.now() + KB.DAY);
  if (!s.cfg.mulaiBuku && jCache.length && s.canWrite && KB.isManajer()) {
    const m = jCache.reduce((a, j) => j._m < a ? j._m : a, jCache[0]._m);
    KB.db().doc("cfg/toko").set({ ...KB.get().cfg, mulaiBuku: m }).catch(e => console.error(e));
  }
  jListeners.forEach(f => f()); return jCache;
};
/* new journals from anywhere in the app show up without a manual reload */
KB.onJournal = j => { if (!jCache) return; jCache = [...jCache, j].sort((a, b) => a.t - b.t); jListeners.forEach(f => f()); };
const useJournals = () => {
  const [j, setJ] = useState(jCache); const [busy, setBusy] = useState(!jCache);
  useEffect(() => { const f = () => setJ(jCache); jListeners.add(f); if (!jCache) KB.loadJournals().then(() => setBusy(false)).catch(e => { console.error(e); setBusy(false); setJ([]); }); return () => jListeners.delete(f); }, []);
  const reload = async () => { setBusy(true); try { await KB.loadJournals(true); } finally { setBusy(false); } };
  return [j || [], busy, reload];
};
const saldo = (js, filter) => { const m = {}; js.forEach(j => { if (filter && !filter(j)) return; j.lines.forEach(l => { const x = m[l.a] || (m[l.a] = { d: 0, k: 0 }); x.d += l.d; x.k += l.k; }); }); return m; };
const bal = (m, a) => { const x = m[a] || { d: 0, k: 0 }; return KB.akun(a).debitNormal ? x.d - x.k : x.k - x.d; };

KB.recordPayment = async (wo, tg, jumlah, pph23, metode, ref, t) => {
  const b = { id: KB.uid(), t, pihak: tg.pihak, nama: tg.nama, jumlah, pph23: pph23 || 0, metode, ref: ref || "", uid: (KB.get().me || {}).id || "" };
  await KB.journal(t, wo.no, "Pembayaran " + wo.invoice.no + " dari " + tg.nama, [{ a: KB.akunKas(metode), d: jumlah }, { a: "1402", d: pph23 || 0 }, { a: "1201", k: jumlah + (pph23 || 0) }], "bayar");
  await KB.woUpdate(wo, { bayar: [...(wo.bayar || []), b] }, "Pembayaran " + KB.rp(jumlah));
  return b;
};

KB.openAR = s => {
  const out = [];
  s.wo.forEach(w => KB.tagihan(w).forEach(t => { if (t.sisa > 0) out.push({ wo: w, t, umur: Math.floor((Date.now() - t.jatuhTempo) / KB.DAY) }); }));
  return out.sort((a, b) => a.t.jatuhTempo - b.t.jatuhTempo);
};

KB.KeuanganPage = () => {
  const s = KB.useStore(); const [tab, setTab] = useState(s.route.tab || "ringkasan");
  useEffect(() => { if (s.route.tab) setTab(s.route.tab); }, [s.route.tab]);
  const [js, busy, reload] = useJournals();
  const mgr = KB.isManajer();
  return html`<div class="page">
    <div class="ph"><div><h1>Keuangan</h1><p class="sub">Semua transaksi otomatis menjadi jurnal: invoice, pemakaian part (HPP), pembayaran, pembelian, dan biaya.</p></div>
      <button class="btn" disabled=${busy} onClick=${reload}>${busy ? "Memuat…" : "Muat ulang data"}</button></div>
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["ringkasan", "Ringkasan"], ["piutang", "Piutang"], ["utang", "Utang supplier"], ["biaya", "Catat biaya"], ["rekon", "Rekonsiliasi bank"], ["jurnal", "Jurnal"], ["bukubesar", "Buku besar"], ...(mgr ? [["tutup", "Tutup buku"]] : [])]}/>
    ${tab === "ringkasan" && html`<${Ringkasan} js=${js} busy=${busy}/>`}
    ${tab === "piutang" && html`<${Piutang}/>`}
    ${tab === "utang" && html`<${Utang}/>`}
    ${tab === "biaya" && html`<${Biaya} js=${js} reload=${reload}/>`}
    ${tab === "rekon" && html`<${Rekon}/>`}
    ${tab === "jurnal" && html`<${Jurnal} js=${js} reload=${reload}/>`}
    ${tab === "bukubesar" && html`<${BukuBesar} js=${js}/>`}
    ${tab === "tutup" && html`<${Tutup} js=${js}/>`}
  </div>`;
};

const Ringkasan = ({ js, busy }) => {
  const now = Date.now(), m0 = KB.monthStart(now);
  const all = saldo(js), bln = saldo(js, j => j.t >= m0);
  const pend = bal(bln, "4101") + bal(bln, "4102") - bal(bln, "4201");
  const hpp = bal(bln, "5101") + bal(bln, "5102");
  const beban = KB.sum(KB.COA.filter(a => a.k.startsWith("6")), a => bal(bln, a.k));
  const D = KB.sum(Object.values(all), x => x.d), K = KB.sum(Object.values(all), x => x.k);
  return html`<div class="stack">
    ${busy && html`<div class="note">Menghitung saldo dari jurnal…</div>`}
    <div class="g4">
      <${KB.Kpi} l="Kas" v=${KB.rp(bal(all, "1101"))}/><${KB.Kpi} l="Bank" v=${KB.rp(bal(all, "1102"))}/>
      <${KB.Kpi} l="Piutang usaha" v=${KB.rp(bal(all, "1201"))}/><${KB.Kpi} l="Utang usaha" v=${KB.rp(bal(all, "2101"))}/>
    </div>
    <div class="g2">
      <div class="panel"><h2>Laba rugi ${KB.bulanNama(KB.mkey(now))}</h2><table style="margin-top:8px"><tbody>
        <tr><td>Pendapatan jasa</td><td class="n">${KB.rp(bal(bln, "4101"))}</td></tr>
        <tr><td>Pendapatan sparepart</td><td class="n">${KB.rp(bal(bln, "4102"))}</td></tr>
        <tr><td>Diskon penjualan</td><td class="n">-${KB.rp(bal(bln, "4201"))}</td></tr>
        <tr><td><b>Pendapatan bersih</b></td><td class="n"><b>${KB.rp(pend)}</b></td></tr>
        <tr><td>HPP sparepart & selisih stok</td><td class="n">-${KB.rp(hpp)}</td></tr>
        <tr><td><b>Laba kotor</b></td><td class="n"><b>${KB.rp(pend - hpp)}</b></td></tr>
        <tr><td>Beban operasional</td><td class="n">-${KB.rp(beban)}</td></tr>
        <tr><td><b>Laba bersih sebelum pajak penghasilan</b></td><td class="n" style=${{ color: pend - hpp - beban >= 0 ? "var(--ok)" : "var(--bad)" }}><b>${KB.rp(pend - hpp - beban)}</b></td></tr>
      </tbody></table></div>
      <div class="panel"><h2>Neraca saldo</h2><p class="muted small">${D === K ? "Seimbang" : "TIDAK seimbang, cek jurnal"} · debit ${KB.rp(D)} · kredit ${KB.rp(K)}</p>
        <div class="tw" style="margin-top:8px"><table><thead><tr><th>Akun</th><th class="n">Saldo</th></tr></thead><tbody>
          ${KB.COA.filter(a => all[a.k]).map(a => html`<tr key=${a.k}><td><span class="mono small muted">${a.k}</span> ${a.n}</td><td class="n">${KB.rp(bal(all, a.k))}</td></tr>`)}
        </tbody></table></div></div>
    </div></div>`;
};

const AGING = [["Belum jatuh tempo", -1e9, 0], ["1–30 hari", 1, 30], ["31–60 hari", 31, 60], ["61–90 hari", 61, 90], ["> 90 hari", 91, 1e9]];
const Piutang = () => {
  const s = KB.useStore(); const ar = KB.openAR(s);
  const by = {}; ar.forEach(x => { const k = x.t.pihak.startsWith("mitra:") ? x.t.pihak : "pelanggan"; (by[k] = by[k] || []).push(x); });
  const bucket = x => AGING.findIndex(([, a, b]) => x.umur >= a && x.umur <= b);
  const exp = () => KB.saveFile("Piutang-" + KB.ymd(Date.now()) + ".csv", KB.csv([["Pihak", "Invoice", "WO", "No polisi", "Tgl invoice", "Jatuh tempo", "Umur (hari)", "Sisa"], ...ar.map(x => [x.t.nama, x.wo.invoice.no, x.wo.no, x.wo.nopol, KB.tgl(x.wo.invoice.t), KB.tgl(x.t.jatuhTempo), Math.max(0, x.umur), x.t.sisa])]));
  return html`<div class="stack">
    <div class="g4">${AGING.slice(0, 4).map(([n], i) => html`<${KB.Kpi} key=${n} l=${n} v=${KB.rp(KB.sum(ar.filter(x => bucket(x) === i), x => x.t.sisa))} color=${i >= 2 ? "var(--bad)" : null}/>`)}</div>
    <div class="row" style="justify-content:space-between"><p class="muted">Total piutang ${KB.rp(KB.sum(ar, x => x.t.sisa))} dari ${ar.length} tagihan.</p><button class="btn" onClick=${exp}>Unduh CSV</button></div>
    ${!ar.length && html`<div class="panel"><${KB.Empty}>Tidak ada piutang. Semua tagihan lunas.</${KB.Empty}></div>`}
    ${Object.entries(by).map(([k, xs]) => { const m = k.startsWith("mitra:") ? KB.mitraOf(k.slice(6)) : null; const tot = KB.sum(xs, x => x.t.sisa);
      const msg = "Yth. " + (m ? m.nama : "") + ",\nBerikut tagihan " + (KB.get().cfg.nama || "kami") + " yang belum dibayar:\n" + xs.map(x => "- " + x.wo.invoice.no + " (" + x.wo.nopol + (x.wo.pembayar.noKlaim ? ", klaim " + x.wo.pembayar.noKlaim : "") + ") " + KB.rp(x.t.sisa) + ", jatuh tempo " + KB.tgl(x.t.jatuhTempo)).join("\n") + "\nTotal " + KB.rp(tot) + ". Terima kasih.";
      return html`<div class="panel" key=${k}><div class="hd"><div><h2>${m ? m.nama : "Pelanggan perorangan"}</h2><p class="muted small">${xs.length} tagihan · ${KB.rp(tot)}</p></div>
        ${m && html`<div class="row"><button class="btn" onClick=${() => KB.copy(msg)}>Salin surat tagihan</button>${m.telp && html`<a class="btn steel" href=${KB.waLink(m.telp, msg)} target="_blank" rel="noopener">Tagih via WA</a>`}</div>`}</div>
        <div class="tw"><table><thead><tr><th>Invoice</th><th>Kendaraan</th><th>Jatuh tempo</th><th>Umur</th><th class="n">Sisa</th></tr></thead><tbody>
          ${xs.map(x => html`<tr key=${x.wo.id + x.t.pihak} class="click" onClick=${() => KB.go("wo", { id: x.wo.id, tab: "invoice" })}><td class="mono small">${x.wo.invoice.no}</td><td><${KB.Nopol} v=${x.wo.nopol}/> <span class="small">${x.wo.pelNama}</span></td><td>${KB.tgl(x.t.jatuhTempo)}</td>
            <td>${x.umur <= 0 ? html`<${KB.Chip} c="ok">belum</${KB.Chip}>` : html`<${KB.Chip} c=${x.umur > 30 ? "bad" : "warn"}>lewat ${x.umur} hari</${KB.Chip}>`}</td><td class="n">${KB.rp(x.t.sisa)}</td></tr>`)}
        </tbody></table></div></div>`; })}
  </div>`;
};

const Utang = () => {
  const s = KB.useStore(); const [po, setPo] = useState(null);
  const list = s.po.filter(p => p.status === "diterima").map(p => ({ p, t: KB.poTotal(p) })).filter(x => x.t.total > x.t.dibayar);
  return html`<div class="panel stack"><p class="muted">Total utang ke supplier ${KB.rp(KB.sum(list, x => x.t.total - x.t.dibayar))}.</p>
    <div class="tw"><table><thead><tr><th>PO</th><th>Supplier</th><th>Diterima</th><th class="n">Total</th><th class="n">Sisa</th></tr></thead><tbody>
      ${list.map(({ p, t }) => html`<tr key=${p.id} class="click" onClick=${() => setPo(p)}><td class="mono small">${p.no}</td><td>${(s.supplier.find(x => x.id === p.supplierId) || {}).nama || "–"}</td><td>${KB.tgl(p.terima && p.terima.t)}</td><td class="n">${KB.rp(t.total)}</td><td class="n">${KB.rp(t.total - t.dibayar)}</td></tr>`)}
    </tbody></table>${!list.length && html`<${KB.Empty}>Tidak ada utang ke supplier.</${KB.Empty}>`}</div>
    ${po && html`<${KB.POModal} po=${po} onClose=${() => setPo(null)}/>`}</div>`;
};

const Biaya = ({ js, reload }) => {
  const s = KB.useStore(); const beban = KB.COA.filter(a => a.k.startsWith("6"));
  const [f, setF] = useState({ akun: "6199", jumlah: 0, metode: "Tunai", ket: "", tgl: KB.ymd(Date.now()) }); const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const m0 = KB.monthStart(Date.now()); const list = js.filter(j => j.src === "biaya" && j.t >= m0).reverse();
  const save = async () => {
    if (f.jumlah <= 0 || !f.ket.trim()) return KB.toast("Isi jumlah dan keterangan");
    const t = KB.parseDate(f.tgl) + 12 * 3600000;
    await KB.journal(t, "BIAYA", f.ket.trim(), [{ a: f.akun, d: f.jumlah }, { a: KB.akunKas(f.metode), k: f.jumlah }], "biaya");
    KB.audit("Catat biaya", KB.akun(f.akun).n, KB.rp(f.jumlah)); KB.toast("Biaya tercatat"); setF(x => ({ ...x, jumlah: 0, ket: "" })); reload();
  };
  return html`<div class="g2" style="align-items:start">
    ${s.canWrite && html`<div class="panel stack"><h2>Catat pengeluaran</h2>
      <${KB.F} l="Jenis biaya"><select value=${f.akun} onChange=${e => set("akun", e.target.value)}>${beban.map(a => html`<option key=${a.k} value=${a.k}>${a.n}</option>`)}</select></${KB.F}>
      <div class="g2"><${KB.F} l="Jumlah"><${KB.Money} value=${f.jumlah} onChange=${v => set("jumlah", v)}/></${KB.F}><${KB.F} l="Tanggal"><input type="date" value=${f.tgl} onChange=${e => set("tgl", e.target.value)}/></${KB.F}></div>
      <${KB.Seg} val=${f.metode} set=${v => set("metode", v)} opts=${[["Tunai", "Dari kas"], ["Transfer", "Dari bank"]]}/>
      <${KB.F} l="Keterangan"><input value=${f.ket} onChange=${e => set("ket", e.target.value)} placeholder="mis. token listrik November, gaji mingguan tukang cat"/></${KB.F}>
      <div><${KB.Btn} cls="pri" onClick=${save}>Simpan biaya</${KB.Btn}></div></div>`}
    <div class="panel"><h2>Biaya bulan ini</h2><div class="tw" style="margin-top:8px"><table><tbody>${list.map(j => html`<tr key=${j.id}><td class="small mono">${KB.tgl(j.t)}</td><td>${j.ket}<div class="muted small">${KB.akun(j.lines[0].a).n}</div></td><td class="n">${KB.rp(j.lines[0].d)}</td></tr>`)}</tbody></table>
      ${!list.length && html`<${KB.Empty}>Belum ada biaya tercatat bulan ini.</${KB.Empty}>`}</div>
      <p class="muted small" style="margin-top:8px">PPh 21 karyawan dihitung di sistem penggajian; catat gaji yang dibayar di sini.</p></div>
  </div>`;
};

/* Bank reconciliation: paste statement lines, match credits to open invoices */
const parseAmount = str => {
  const toks = String(str).match(/-?\d[\d.,]*\d/g) || []; let best = null;
  toks.forEach(tk => { let t = tk; if (/,\d{2}$/.test(t)) t = t.replace(/\./g, "").replace(",", "."); else if (/\.\d{2}$/.test(t) && (t.match(/\./g) || []).length === 1 && t.includes(",")) t = t.replace(/,/g, ""); else t = t.replace(/[.,]/g, ""); const n = Math.round(parseFloat(t)); if (n >= 1000 && (!best || n > best)) best = n; });
  return best;
};
const Rekon = () => {
  const s = KB.useStore(); const [txt, setTxt] = useState(""); const [rows, setRows] = useState([]); const [done, setDone] = useState({});
  const parse = () => {
    const ar = KB.openAR(s);
    const r = txt.split(/\n/).map(l => l.trim()).filter(Boolean).map((l, i) => {
      if (/\bDB\b|debet|debit/i.test(l) && !/\bCR\b|kredit/i.test(l)) return null;
      const amt = parseAmount(l); if (!amt) return null;
      const up = l.toUpperCase();
      let m = ar.filter(x => up.includes(x.wo.invoice.no) || up.includes(x.wo.no) || up.includes((x.wo.nopol || "").replace(/\s/g, "")) || up.includes((x.wo.nopol || "zz")));
      if (!m.length) m = ar.filter(x => x.t.sisa === amt);
      return { i, l, amt, cand: m.slice(0, 4) };
    }).filter(Boolean);
    setRows(r); setDone({});
  };
  const catat = async (r, x) => {
    const pay = Math.min(r.amt, x.t.sisa);
    await KB.recordPayment(x.wo, x.t, pay, 0, "Transfer", "Mutasi bank: " + r.l.slice(0, 60), Date.now());
    setDone(d => ({ ...d, [r.i]: x.wo.invoice.no })); KB.toast("Pembayaran " + KB.rp(pay) + " dicatat ke " + x.wo.invoice.no);
  };
  return html`<div class="stack">
    <div class="panel stack"><h2>Cocokkan mutasi bank dengan invoice</h2>
      <p class="muted small">Salin baris mutasi rekening (dari internet banking atau file CSV) lalu tempel di sini. Sistem mencari invoice yang belum lunas dengan nomor invoice/WO/nomor polisi di keterangan, atau nominal yang sama persis. Anda yang memutuskan setiap pencocokan.</p>
      <textarea style="min-height:140px;font-family:var(--f-mono);font-size:13px" value=${txt} onChange=${e => setTxt(e.target.value)} placeholder=${"28/11 TRSF E-BANKING CR PT ASURANSI MAJU INV-2611-0004 12.450.000,00\n29/11 TRANSFER DR BUDI KT1234AB 2.150.000"}></textarea>
      <div><button class="btn pri" disabled=${!txt.trim()} onClick=${parse}>Cocokkan</button></div></div>
    ${rows.length > 0 && html`<div class="panel tw"><table><thead><tr><th>Mutasi masuk</th><th class="n">Nominal</th><th>Kemungkinan invoice</th></tr></thead><tbody>
      ${rows.map(r => html`<tr key=${r.i}><td class="small mono" style="max-width:320px;overflow-wrap:anywhere">${r.l}</td><td class="n">${KB.rp(r.amt)}</td>
        <td>${done[r.i] ? html`<${KB.Chip} c="ok">Dicatat ke ${done[r.i]}</${KB.Chip}>` : r.cand.length ? html`<div class="stack" style="gap:6px">${r.cand.map(x => html`<div key=${x.wo.id + x.t.pihak} class="row" style="gap:8px;align-items:center"><span class="small">${x.wo.invoice.no} · ${x.wo.nopol} · ${x.t.nama} · sisa ${KB.rp(x.t.sisa)}</span>${s.canWrite && html`<${KB.Btn} cls="sm pri" onClick=${() => catat(r, x)}>Catat</${KB.Btn}>`}</div>`)}</div>` : html`<span class="muted small">Tidak ada yang cocok. Catat manual bila perlu.</span>`}</td></tr>`)}
    </tbody></table></div>`}
  </div>`;
};

const Jurnal = ({ js, reload }) => {
  const s = KB.useStore(); const [m, setM] = useState(KB.mkey(Date.now())); const [q, setQ] = useState(""); const [manual, setManual] = useState(false);
  const list = js.filter(j => j._m === m && KB.match(j, q, ["ref", "ket"])).slice().reverse();
  const exp = () => KB.saveFile("Jurnal-" + m + ".csv", KB.csv([["Tanggal", "Ref", "Keterangan", "Kode akun", "Nama akun", "Debit", "Kredit"], ...list.slice().reverse().flatMap(j => j.lines.map(l => [KB.tglJam(j.t), j.ref, j.ket, l.a, KB.akun(l.a).n, l.d, l.k]))]));
  return html`<div class="panel stack">
    <div class="row"><${KB.F} l="Bulan"><input type="month" value=${m} onChange=${e => setM(e.target.value)}/></${KB.F}><${KB.F} l="Cari ref / keterangan"><input type="search" value=${q} onChange=${e => setQ(e.target.value)}/></${KB.F}>
      <button class="btn" onClick=${exp}>Unduh CSV</button>${KB.isManajer() && s.canWrite && html`<button class="btn pri" onClick=${() => setManual(true)}>+ Jurnal umum</button>`}</div>
    ${KB.locked(KB.parseDate(m + "-01")) && html`<div class="note">Periode ini sudah ditutup.</div>`}
    <div class="tw"><table><thead><tr><th>Tanggal</th><th>Ref</th><th>Akun</th><th class="n">Debit</th><th class="n">Kredit</th></tr></thead>
      ${list.map(j => html`<tbody key=${j.id}><tr><td class="mono small" rowSpan=${j.lines.length + 1}>${KB.tglJam(j.t)}</td><td colSpan="4"><b>${j.ket}</b> <span class="muted small mono">${j.ref}</span></td></tr>
        ${j.lines.map((l, i) => html`<tr key=${i}><td></td><td style=${{ paddingLeft: l.k ? "28px" : "10px" }}><span class="mono small muted">${l.a}</span> ${KB.akun(l.a).n}</td><td class="n">${l.d ? KB.rpS(l.d) : ""}</td><td class="n">${l.k ? KB.rpS(l.k) : ""}</td></tr>`)}</tbody>`)}
    </table>${!list.length && html`<${KB.Empty}>Tidak ada jurnal di bulan ini.</${KB.Empty}>`}</div>
    ${manual && html`<${ManualJ} onClose=${() => setManual(false)} reload=${reload}/>`}
  </div>`;
};
const ManualJ = ({ onClose, reload }) => {
  const [lines, setLines] = useState([{ a: "3101", d: 0, k: 0 }, { a: "1101", d: 0, k: 0 }]); const [ket, setKet] = useState(""); const [tgl, setTgl] = useState(KB.ymd(Date.now()));
  const D = KB.sum(lines, l => l.d), K = KB.sum(lines, l => l.k);
  const set = (i, k, v) => setLines(ls => ls.map((l, j) => j === i ? { ...l, [k]: v } : l));
  const save = async () => { if (!ket.trim()) return KB.toast("Isi keterangan"); if (D !== K || !D) return KB.toast("Debit dan kredit harus sama"); await KB.journal(KB.parseDate(tgl) + 12 * 3600000, "UMUM", ket.trim(), lines, "manual"); KB.audit("Jurnal umum", ket, KB.rp(D)); reload(); onClose(); };
  return html`<${KB.Modal} wide title="Jurnal umum" sub="Untuk setoran modal, penyesuaian, atau koreksi. Transaksi rutin sudah dijurnal otomatis." onClose=${onClose} foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" disabled=${D !== K || !D} onClick=${save}>Simpan</${KB.Btn}>`}>
    <div class="g2"><${KB.F} l="Tanggal"><input type="date" value=${tgl} onChange=${e => setTgl(e.target.value)}/></${KB.F}><${KB.F} l="Keterangan"><input value=${ket} onChange=${e => setKet(e.target.value)}/></${KB.F}></div>
    <table><thead><tr><th>Akun</th><th class="n">Debit</th><th class="n">Kredit</th><th></th></tr></thead><tbody>
      ${lines.map((l, i) => html`<tr key=${i}><td><select value=${l.a} onChange=${e => set(i, "a", e.target.value)}>${KB.COA.map(a => html`<option key=${a.k} value=${a.k}>${a.k} ${a.n}</option>`)}</select></td><td style="width:150px"><${KB.Money} value=${l.d} onChange=${v => set(i, "d", v)}/></td><td style="width:150px"><${KB.Money} value=${l.k} onChange=${v => set(i, "k", v)}/></td><td><button class="x" onClick=${() => setLines(ls => ls.filter((x, j) => j !== i))}>×</button></td></tr>`)}
    </tbody><tfoot><tr><td><button class="btn sm" onClick=${() => setLines(ls => [...ls, { a: "6199", d: 0, k: 0 }])}>+ Baris</button></td><td class="n">${KB.rp(D)}</td><td class="n">${KB.rp(K)}</td><td></td></tr></tfoot></table>
    ${D !== K && html`<div class="note warn">Selisih ${KB.rp(Math.abs(D - K))}</div>`}
  </${KB.Modal}>`;
};

const BukuBesar = ({ js }) => {
  const [a, setA] = useState("1101"); const [m, setM] = useState(KB.mkey(Date.now()));
  const start = KB.parseDate(m + "-01"), end = KB.monthStart(start, 1), ak = KB.akun(a);
  const sign = l => ak.debitNormal ? l.d - l.k : l.k - l.d;
  let run = KB.sum(js.filter(j => j.t < start), j => KB.sum(j.lines.filter(l => l.a === a), sign));
  const open = run;
  const rows = js.filter(j => j.t >= start && j.t < end && j.lines.some(l => l.a === a)).map(j => { const v = KB.sum(j.lines.filter(l => l.a === a), sign); run += v; return { j, v, run, d: KB.sum(j.lines.filter(l => l.a === a), l => l.d), k: KB.sum(j.lines.filter(l => l.a === a), l => l.k) }; });
  return html`<div class="panel stack">
    <div class="row"><${KB.F} l="Akun"><select value=${a} onChange=${e => setA(e.target.value)}>${KB.COA.map(x => html`<option key=${x.k} value=${x.k}>${x.k} ${x.n}</option>`)}</select></${KB.F}><${KB.F} l="Bulan"><input type="month" value=${m} onChange=${e => setM(e.target.value)}/></${KB.F}></div>
    <div class="tw"><table><thead><tr><th>Tanggal</th><th>Keterangan</th><th class="n">Debit</th><th class="n">Kredit</th><th class="n">Saldo</th></tr></thead><tbody>
      <tr><td></td><td class="muted">Saldo awal</td><td></td><td></td><td class="n">${KB.rp(open)}</td></tr>
      ${rows.map(r => html`<tr key=${r.j.id}><td class="mono small">${KB.tgl(r.j.t)}</td><td>${r.j.ket} <span class="muted small mono">${r.j.ref}</span></td><td class="n">${r.d ? KB.rpS(r.d) : ""}</td><td class="n">${r.k ? KB.rpS(r.k) : ""}</td><td class="n">${KB.rp(r.run)}</td></tr>`)}
    </tbody><tfoot><tr><td></td><td>Saldo akhir</td><td></td><td></td><td class="n">${KB.rp(run)}</td></tr></tfoot></table></div></div>`;
};

const Tutup = ({ js }) => {
  const s = KB.useStore();
  const months = Array.from({ length: 12 }, (_, i) => KB.mkey(KB.monthStart(Date.now(), -i)));
  const toggle = async (m, close) => {
    const js_m = js.filter(j => j._m === m); const D = KB.sum(js_m, j => KB.sum(j.lines, l => l.d)), K = KB.sum(js_m, j => KB.sum(j.lines, l => l.k));
    if (close && D !== K) return KB.toast("Jurnal bulan ini tidak seimbang. Periksa dulu sebelum tutup buku.");
    if (!await KB.confirm(close ? "Tutup buku " + KB.bulanNama(m) + "?" : "Buka kembali " + KB.bulanNama(m) + "?", close ? "Setelah ditutup, tidak ada jurnal baru yang bisa masuk ke bulan ini (invoice, pembayaran, biaya, dll. bertanggal bulan ini akan ditolak)." : "Jurnal bisa masuk lagi ke bulan ini. Lakukan hanya untuk koreksi yang disetujui akuntan.", close ? "Tutup buku" : "Buka kembali", !close)) return;
    await KB.db().doc("periode/" + m).set({ tutup: close, t: Date.now(), uid: (s.me || {}).id || "" });
    KB.audit(close ? "Tutup buku" : "Buka periode", m);
  };
  return html`<div class="panel stack"><p class="muted">Tutup buku setiap bulan setelah akuntan memeriksa jurnal, stok, dan pajak. Bulan yang ditutup terkunci dari perubahan.</p>
    <div class="tw"><table><thead><tr><th>Bulan</th><th class="n">Jurnal</th><th class="n">Debit = Kredit</th><th>Status</th><th></th></tr></thead><tbody>
      ${months.map(m => { const xs = js.filter(j => j._m === m); const D = KB.sum(xs, j => KB.sum(j.lines, l => l.d)), K = KB.sum(xs, j => KB.sum(j.lines, l => l.k)); const lk = !!s.locks[m];
        return html`<tr key=${m}><td>${KB.bulanNama(m)}</td><td class="n">${xs.length}</td><td class="n">${D === K ? html`<${KB.Chip} c="ok">${KB.rp(D)}</${KB.Chip}>` : html`<${KB.Chip} c="bad">selisih ${KB.rp(D - K)}</${KB.Chip}>`}</td>
          <td>${lk ? html`<${KB.Chip} c="steel">Ditutup ${KB.tgl(s.locks[m].t)}</${KB.Chip}>` : html`<${KB.Chip}>Terbuka</${KB.Chip}>`}</td>
          <td class="right">${s.canWrite && (lk ? html`<${KB.Btn} cls="sm" onClick=${() => toggle(m, false)}>Buka kembali</${KB.Btn}>` : m !== KB.mkey(Date.now()) && html`<${KB.Btn} cls="sm pri" onClick=${() => toggle(m, true)}>Tutup buku</${KB.Btn}>`)}</td></tr>`; })}
    </tbody></table></div></div>`;
};

/* ---------- Tax ---------- */
KB.PajakPage = () => {
  const s = KB.useStore(); const [m, setM] = useState(KB.mkey(KB.monthStart(Date.now()))); const cfg = s.cfg; const tx = KB.taxCfg(cfg);
  const a = KB.parseDate(m + "-01"), b = KB.monthStart(a, 1);
  const inv = s.wo.filter(w => w.invoice && w.invoice.t >= a && w.invoice.t < b);
  const keluar = inv.filter(w => w.invoice.ppn > 0);
  const masuk = s.po.filter(p => p.terima && p.terima.t >= a && p.terima.t < b && p.terima.ppn > 0);
  const pk = KB.sum(keluar, w => w.invoice.ppn), pm = KB.sum(masuk, p => p.terima.ppn);
  const pph23 = []; s.wo.forEach(w => (w.bayar || []).forEach(x => { if (x.pph23 && x.t >= a && x.t < b) pph23.push({ w, x }); }));
  const bruto = KB.sum(inv, w => w.invoice.dpp);
  const fin = cfg.rezimPph === "final" ? Math.round(bruto * (cfg.pphFinalRate ?? 0.5) / 100) : null;
  const expK = () => KB.saveFile("Faktur-keluaran-" + m + ".csv", KB.csv([["Tanggal faktur", "No invoice", "No faktur pajak", "Nama pembeli", "NPWP/NIK pembeli", "DPP", "DPP nilai lain", "Tarif PPN %", "PPN"], ...keluar.map(w => { const i = w.invoice; return [KB.ymd(i.t), i.no, i.noFaktur || "", i.namaPembeli || w.pelNama, i.npwpPembeli || "", i.dpp, Math.round(i.dpp * i.pajak.factor), i.pajak.rate, i.ppn]; })]));
  const expM = () => KB.saveFile("PPN-masukan-" + m + ".csv", KB.csv([["Tanggal", "No PO", "Supplier", "NPWP", "No faktur pajak", "DPP", "PPN"], ...masuk.map(p => { const sp = s.supplier.find(x => x.id === p.supplierId) || {}; return [KB.ymd(p.terima.t), p.no, sp.nama, sp.npwp || "", p.terima.noFakturPajak || "", p.terima.sub, p.terima.ppn]; })]));
  const exp23 = () => KB.saveFile("PPh23-dipotong-" + m + ".csv", KB.csv([["Tanggal bayar", "Pemotong", "NPWP pemotong", "Invoice", "Jumlah dibayar", "PPh 23 dipotong"], ...pph23.map(({ w, x }) => { const mi = x.pihak.startsWith("mitra:") ? KB.mitraOf(x.pihak.slice(6)) : null; return [KB.ymd(x.t), x.nama, mi ? mi.npwp || "" : "", w.invoice.no, x.jumlah, x.pph23]; })]));
  return html`<div class="page">
    <div class="ph"><div><h1>Pajak</h1><p class="sub">Rekap bulanan untuk diperiksa akuntan. Bukan pengganti konsultan pajak.</p></div>
      <${KB.F} l="Masa pajak"><input type="month" value=${m} onChange=${e => setM(e.target.value)}/></${KB.F}></div>
    <div class="note warn">Tarif dan skema di sini diambil dari Pengaturan (PPN ${tx.pkp ? KB.qty(tx.rate) + "% × DPP " + KB.qty(tx.factor * 100) + "%" : "tidak dipungut, belum PKP"}; PPh ${cfg.rezimPph === "final" ? "final " + KB.qty(cfg.pphFinalRate ?? 0.5) + "%" : "tarif umum"}). Pastikan dengan konsultan pajak sesuai bentuk usaha, termasuk perubahan PPh Final UMKM lewat PP 20/2026, sebelum melapor.</div>
    <div class="g4">
      <${KB.Kpi} l="PPN keluaran" v=${KB.rp(pk)} s=${keluar.length + " faktur"}/>
      <${KB.Kpi} l="PPN masukan" v=${KB.rp(pm)} s=${masuk.length + " faktur"}/>
      <${KB.Kpi} l=${pk - pm >= 0 ? "PPN kurang bayar" : "PPN lebih bayar"} v=${KB.rp(Math.abs(pk - pm))} color=${pk - pm >= 0 ? "var(--bad)" : "var(--ok)"}/>
      ${fin !== null ? html`<${KB.Kpi} l="PPh final (estimasi)" v=${KB.rp(fin)} s=${"peredaran bruto " + KB.rp(bruto)}/>` : html`<${KB.Kpi} l="PPh 23 dipotong mitra" v=${KB.rp(KB.sum(pph23, p => p.x.pph23))} s="kredit pajak, minta bukti potong"/>`}
    </div>
    <div class="panel"><div class="hd"><div><h2>Faktur pajak keluaran</h2><p class="muted small">Data untuk membuat faktur di Coretax. Isi nomor faktur di invoice setelah terbit.</p></div><button class="btn" onClick=${expK}>Unduh CSV</button></div>
      <div class="tw"><table><thead><tr><th>Invoice</th><th>Pembeli</th><th>NPWP</th><th class="n">DPP</th><th class="n">PPN</th><th>No. faktur</th></tr></thead><tbody>
        ${keluar.map(w => html`<tr key=${w.id} class="click" onClick=${() => KB.go("wo", { id: w.id, tab: "invoice" })}><td class="mono small">${w.invoice.no}<div class="muted">${KB.tgl(w.invoice.t)}</div></td><td>${w.invoice.namaPembeli || w.pelNama}</td><td class="mono small">${w.invoice.npwpPembeli || html`<${KB.Chip} c="warn">kosong</${KB.Chip}>`}</td><td class="n">${KB.rp(w.invoice.dpp)}</td><td class="n">${KB.rp(w.invoice.ppn)}</td><td class="mono small">${w.invoice.noFaktur || html`<${KB.Chip} c="warn">belum</${KB.Chip}>`}</td></tr>`)}
      </tbody></table>${!keluar.length && html`<${KB.Empty}>${tx.pkp ? "Tidak ada invoice ber-PPN di masa ini." : "Bengkel belum diatur sebagai PKP di Pengaturan."}</${KB.Empty}>`}</div></div>
    <div class="g2" style="align-items:start">
      <div class="panel"><div class="hd"><h2>PPN masukan</h2><button class="btn sm" onClick=${expM}>CSV</button></div>
        <div class="tw"><table><tbody>${masuk.map(p => html`<tr key=${p.id}><td class="mono small">${p.no}</td><td>${(s.supplier.find(x => x.id === p.supplierId) || {}).nama}<div class="muted small">${p.terima.noFakturPajak || "no. faktur belum diisi"}</div></td><td class="n">${KB.rp(p.terima.ppn)}</td></tr>`)}</tbody></table>${!masuk.length && html`<${KB.Empty}>Tidak ada.</${KB.Empty}>`}</div></div>
      <div class="panel"><div class="hd"><h2>PPh 23 dipotong pelanggan</h2><button class="btn sm" onClick=${exp23}>CSV</button></div>
        <div class="tw"><table><tbody>${pph23.map(({ w, x }, i) => html`<tr key=${i}><td>${x.nama}<div class="muted small">${w.invoice.no} · ${KB.tgl(x.t)}</div></td><td class="n">${KB.rp(x.pph23)}</td></tr>`)}</tbody></table>${!pph23.length && html`<${KB.Empty}>Tidak ada.</${KB.Empty}>`}</div>
        <p class="muted small" style="margin-top:8px">Pastikan bukti potong dari pemotong muncul di Coretax agar bisa dikreditkan.</p></div>
    </div>
    <div class="panel"><h2>Rekap ${KB.bulanNama(m)}</h2><table style="margin-top:8px"><tbody>
      <tr><td>Peredaran bruto (DPP semua invoice)</td><td class="n">${KB.rp(bruto)}</td></tr>
      <tr><td>PPN keluaran − PPN masukan</td><td class="n">${KB.rp(pk - pm)}</td></tr>
      ${fin !== null && html`<tr><td>PPh final ${KB.qty(cfg.pphFinalRate ?? 0.5)}% × peredaran bruto</td><td class="n">${KB.rp(fin)}</td></tr>`}
      <tr><td>PPh 23 yang dipotong pihak lain (kredit)</td><td class="n">${KB.rp(KB.sum(pph23, p => p.x.pph23))}</td></tr>
    </tbody></table></div>
  </div>`;
};
})();
