/* Dashboard (Beranda) and management reports, incl. AI Q&A */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect, useMemo } = React;

/* KPI calculators over WOs */
KB.kpis = (wos, from, to) => {
  const inv = wos.filter(w => w.invoice && w.invoice.t >= from && w.invoice.t < to);
  const dpp = KB.sum(inv, w => w.invoice.dpp), hpp = KB.sum(inv, w => w.invoice.hpp || KB.woCalc(w).hpp);
  const done = wos.filter(w => w.tSelesai && w.tSelesai >= from && w.tSelesai < to);
  const avgDur = done.length ? KB.sum(done, w => w.tSelesai - w.tMasuk) / done.length : 0;
  let ok = 0, no = 0;
  wos.forEach(w => (((w.approval || {}).riwayat) || []).forEach(a => { if (a.t >= from && a.t < to) { if (a.hasil === "setuju") ok++; else if (a.hasil === "tolak") no++; } }));
  return { inv, dpp, hpp, margin: dpp - hpp, marginPct: dpp ? (dpp - hpp) / dpp * 100 : 0, avgDur, nDone: done.length, approval: ok + no ? ok / (ok + no) * 100 : null, nApp: ok + no };
};

KB.alerts = s => {
  const now = Date.now(), out = [], maxD = s.cfg.maxDiskonStaf ?? 10;
  s.wo.forEach(w => {
    if (w.status === "menunggu" && now - (w.tStatus || 0) > 2 * KB.DAY) out.push(["warn", w, "Menunggu persetujuan " + KB.durasi(now - w.tStatus), "Hubungi " + (w.pembayar && w.pembayar.jenis === "asuransi" ? "asuransi" : "pelanggan")]);
    if (KB.isProd(w.status) && now - (w.tStatus || 0) > (s.cfg.batasTahapHari || 3) * KB.DAY) out.push(["warn", w, "Tertahan di " + KB.st(w.status).n + " " + KB.durasi(now - w.tStatus), "Cek kendala di lantai bengkel"]);
    if (w.approval && w.approval.revisi && KB.isActive(w)) out.push(["warn", w, "Ada item baru yang belum disetujui", "Minta persetujuan tambahan"]);
    const c = w.invoice ? w.invoice : null;
    if (c && c.t > now - 31 * KB.DAY && c.diskon && (c.jasa + c.part) && c.diskon / (c.jasa + c.part) * 100 > maxD) out.push(["bad", w, "Diskon " + KB.pct(c.diskon / (c.jasa + c.part) * 100) + " di invoice " + c.no, "Di atas batas " + maxD + "%"]);
    (w.items || []).forEach(i => { if (KB.isActive(w) && i.tipe === "part" && i.hargaBeli && i.harga < i.hargaBeli) out.push(["bad", w, i.nama + " dijual di bawah modal", KB.rp(i.harga) + " < " + KB.rp(i.hargaBeli)]); });
  });
  // duplicate invoices: same vehicle & total within 3 days
  const inv = s.wo.filter(w => w.invoice && w.invoice.t > now - 60 * KB.DAY);
  inv.forEach((a, i) => inv.slice(i + 1).forEach(b => { if (a.kendaraanId === b.kendaraanId && a.invoice.total === b.invoice.total && Math.abs(a.invoice.t - b.invoice.t) < 3 * KB.DAY) out.push(["bad", b, "Kemungkinan invoice ganda: " + a.invoice.no + " & " + b.invoice.no, "Nilai dan kendaraan sama"]); }));
  KB.openAR(s).filter(x => x.umur > 0).slice(0, 8).forEach(x => out.push([x.umur > 30 ? "bad" : "warn", x.wo, "Piutang " + x.t.nama + " lewat " + x.umur + " hari", KB.rp(x.t.sisa)]));
  // stock shortage for approved jobs
  KB.saranOrder(s).filter(x => x.alasan === "dibutuhkan WO aktif").forEach(x => out.push(["bad", null, "Stok " + x.b.nama + " kurang untuk WO aktif", "Pesan " + KB.qty(x.qty) + " " + (x.b.satuan || ""), "inventori"]));
  // price anomaly on recent POs
  s.po.filter(p => p.status === "dipesan").forEach(p => p.items.forEach(i => { const b = s.barang.find(x => x.id === i.barangId); if (b && b.hargaBeli && i.harga > b.hargaBeli * 1.2) out.push(["warn", null, "Harga beli " + b.nama + " di " + p.no + " naik " + KB.pct((i.harga / b.hargaBeli - 1) * 100), "Cek ke supplier", "inventori"]); }));
  return out;
};

/* What the front desk should do next, one line per car or ticket. Lower `u` = more urgent:
   people standing in the workshop first (queue, cashier), then paperwork, then waiting on others. */
KB.langkah = (w, s) => {
  const now = Date.now(), st = w.status, revisi = w.approval && w.approval.revisi;
  if (revisi && KB.isActive(w)) return { u: 3, t: "Minta persetujuan tambahan", d: "Ada item baru setelah pelanggan setuju", aksi: "Minta setuju" };
  if (st === "booking") return KB.sod(w.jadwal || 0) === KB.sod(now) ? { u: 6, t: "Booking hari ini, tunggu datang", d: "Jadwal " + KB.jam(w.jadwal), aksi: "Buka" } : null;
  if (st === "diterima") return { u: 2, t: "Foto kondisi mobil, lalu buat estimasi", d: "Diterima " + KB.durasi(now - (w.tStatus || w.tMasuk)) + " lalu", aksi: "Foto & estimasi", tab: "foto" };
  if (st === "estimasi") return (w.items || []).length ? { u: 2, t: "Kirim estimasi ke pelanggan", d: "Estimasi " + KB.rp(KB.woCalc(w).total) + " belum dikirim", aksi: "Kirim" } : { u: 2, t: "Isi estimasi biaya", d: "Belum ada item jasa / sparepart", aksi: "Isi estimasi", tab: "estimasi" };
  if (st === "menunggu") return { u: 5, t: "Tunggu jawaban pelanggan", d: "Estimasi dikirim " + KB.durasi(now - (w.tKirimEstimasi || w.tStatus)) + " lalu", aksi: "Catat jawaban" };
  if (st === "antre") return { u: 3, t: "Keluarkan part & mulai kerjakan", d: "Sudah disetujui", aksi: "Mulai" };
  if (st === "qc") return { u: 3, t: "Periksa hasil kerja (QC)", d: "Mekanik sudah selesai", aksi: "Cek QC", tab: "kerja" };
  if (st === "selesai") {
    if (!w.invoice) return { u: 1, t: "Buat invoice", d: "Mobil selesai dikerjakan", aksi: "Buat invoice", tab: "invoice" };
    const pel = KB.tagihan(w).find(x => x.pihak === "pelanggan");
    if (pel && pel.sisa > 0) return { u: 1, t: "Terima pembayaran", d: "Sisa " + KB.rp(pel.sisa), aksi: "Terima bayar", tab: "invoice" };
    return { u: 1, t: "Serahkan kendaraan ke pelanggan", d: "Tagihan pelanggan lunas", aksi: "Serah terima" };
  }
  return null; /* in production: the board shows it, nothing for the desk to do */
};
KB.tugas = s => {
  const out = [];
  KB.antrianHariIni(s).forEach(a => {
    if (a.status === "menunggu") out.push({ u: 0, nopol: a.nopol, kode: a.kode, t: "Panggil pelanggan " + a.kode, d: (a.nama || "") + (a.layanan ? " · " + a.layanan : ""), aksi: "Panggil", go: () => KB.go("antrian") });
    if (a.status === "dipanggil") out.push({ u: 0, nopol: a.nopol, kode: a.kode, t: "Terima mobil & buat WO (" + a.kode + ")", d: a.nama || "", aksi: "Buat WO", go: () => KB.go("antrian") });
  });
  s.wo.forEach(w => { const l = KB.langkah(w, s); if (l) out.push({ ...l, nopol: w.nopol, sub: w.kendLabel, go: () => KB.go("wo", l.tab ? { id: w.id, tab: l.tab } : { id: w.id }) }); });
  return out.sort((a, b) => a.u - b.u);
};
const GRUP = [[0, "Pelanggan di ruang tunggu"], [1, "Di kasir"], [2, "Penerimaan & estimasi"], [3, "Lantai bengkel"], [5, "Menunggu pihak lain"], [6, "Booking hari ini"]];

KB.BerandaPage = () => {
  const s = KB.useStore(); const now = Date.now(); const m0 = KB.monthStart(now);
  const k = useMemo(() => KB.kpis(s.wo, m0, now + 1), [s.wo]);
  const active = s.wo.filter(w => KB.isActive(w) && w.status !== "booking");
  const al = useMemo(() => KB.alerts(s), [s.wo, s.po, s.barang, s.cfg]);
  const tg = KB.tugas(s);
  const due = KB.remindersDue(s);
  const ar = KB.openAR(s); const arMitra = KB.sum(ar.filter(x => x.t.pihak.startsWith("mitra:")), x => x.t.sisa);
  const lanes = [["diterima", "Diterima", "wolist"], ["estimasi", "Estimasi", "wolist"], ["menunggu", "Tunggu setuju", "wolist"], ["antre", "Antre kerja", "produksi"], ["prod", "Dikerjakan", "produksi"], ["qc", "Cek QC", "produksi"], ["selesai", "Siap diambil", "wolist"]];
  const cnt = l => l === "prod" ? active.filter(w => KB.PROD.some(p => p.k === w.status)).length : active.filter(w => w.status === l).length;
  const h = new Date().getHours();
  let no = 0;
  return html`<div class="page">
    <div class="ph"><div><h1>${h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam"}${s.me && s.me.name ? html`, <em>${s.me.name.split(" ")[0]}</em>` : ""}</h1>
      <p class="sub">${new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · ${s.cfg.nama || "Bengkel Kilau Berlian"}</p></div>
      ${s.canWrite && html`<${KB.WOButtons} onPick=${m => KB.go("wolist", { baru: m })}/>`}</div>
    <${KB.SetupCard}/>
    ${s.slow && html`<div class="note warn">Sebagian data belum termuat. Periksa koneksi internet.</div>`}
    <section class="panel tugas" aria-labelledby="tugas-h">
      <div class="hd"><div><h2 id="tugas-h">${tg.length ? "Yang perlu dikerjakan sekarang" : "Semua beres"}</h2>
        <p class="muted small">${tg.length ? "Urut dari yang paling mendesak. Mulai dari nomor 1, tekan kartunya untuk membuka." : "Tidak ada pelanggan menunggu dan tidak ada mobil yang perlu ditindaklanjuti."}</p></div>
        ${tg.length > 0 && html`<span class="chip acc" style="font-size:14px;padding:4px 14px">${tg.length} tugas</span>`}</div>
      ${GRUP.map(([u, judul]) => { const xs = tg.filter(x => x.u === u || (u === 3 && x.u === 4)); return xs.length > 0 && html`<div key=${u} class="tgrup">
        <div class="tjudul">${judul}</div>
        ${xs.map((x, i) => { no++; return html`<div key=${u + "-" + i} class=${"trow" + (no === 1 ? " first" : "")} role="button" tabindex="0" onClick=${x.go} onKeyDown=${e => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), x.go())}>
          <span class="tno" aria-hidden="true">${no}</span>
          <span class="tisi"><span class="tatas">${x.nopol && html`<${KB.Nopol} v=${x.nopol}/>`}<b>${x.t}</b></span><span class="muted small">${[x.sub, x.d].filter(Boolean).join(" · ")}</span></span>
          <button class=${"btn sm " + (no === 1 ? "pri" : "")} onClick=${e => { e.stopPropagation(); x.go(); }}>${x.aksi} →</button>
        </div>`; })}</div>`; })}
    </section>
    <div class="panel"><div class="hd"><h2>Mobil di bengkel: ${active.length}</h2><button class="btn sm" onClick=${() => KB.go("produksi")}>Papan produksi</button></div>
      <div class="g4 alur" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${lanes.map(([l, n, pg]) => { const c = cnt(l); return html`<button key=${l} class=${"kpi" + (c ? "" : " nol")} style="cursor:pointer;text-align:left" onClick=${() => KB.go(pg)}><div class="l">${n}</div><div class="v num">${c}</div></button>`; })}</div></div>
    <div class="g4">
      <${KB.Kpi} l="Pendapatan bulan ini" v=${KB.rp(k.dpp)} s=${k.inv.length + " invoice"}/>
      ${KB.isManajer() ? html`<${KB.Kpi} l="Margin kotor" v=${KB.pct(k.marginPct)} s=${KB.rp(k.margin)}/>` : html`<${KB.Kpi} l="WO selesai bulan ini" v=${k.nDone}/>`}
      <${KB.Kpi} l="Rata-rata waktu selesai" v=${k.nDone ? KB.durasi(k.avgDur) : "–"} s=${k.nDone + " WO selesai bulan ini"}/>
      <${KB.Kpi} l="Estimasi disetujui" v=${k.approval === null ? "–" : KB.pct(k.approval)} s=${k.nApp + " keputusan bulan ini"}/>
    </div>
    <div class="g2" style="align-items:start">
      <div class="panel"><div class="hd"><div><h2>Peringatan</h2><p class="muted small">Hal yang tidak wajar: tertahan lama, diskon besar, piutang lewat, stok kurang.</p></div><span class="chip ${al.length ? "warn" : "ok"}">${al.length}</span></div>
        ${al.length ? html`<div class="stack" style="gap:8px">${al.slice(0, 14).map((a, i) => html`<button key=${i} class="wocard" onClick=${() => a[1] ? KB.go("wo", { id: a[1].id }) : KB.go(a[4] || "inventori", a[4] === "inventori" ? { tab: "saran" } : null)}>
          <span><span class=${"chip " + a[0]}>${a[0] === "bad" ? "Penting" : "Cek"}</span> <b>${a[2]}</b><br/><span class="muted small">${a[1] ? a[1].nopol + " · " + a[1].no + " · " : ""}${a[3]}</span></span><span></span></button>`)}</div>` : html`<${KB.Empty}>Tidak ada yang janggal.</${KB.Empty}>`}</div>
      <div class="stack">
        <div class="panel"><div class="hd"><h2>Pengingat & follow-up</h2><button class="btn sm" onClick=${() => KB.go("pelanggan", { tab: "pengingat" })}>Lihat semua</button></div>
          ${due.length ? html`<p>${due.length} pelanggan perlu dihubungi (follow-up, booking, servis berkala).</p>` : html`<p class="muted">Tidak ada untuk hari ini.</p>`}</div>
        <div class="panel"><div class="hd"><h2>Piutang berjalan</h2><button class="btn sm" onClick=${() => KB.go("keuangan", { tab: "piutang" })}>Lihat piutang</button></div>
          <div class="g2"><${KB.Kpi} l="Asuransi & korporat" v=${KB.rp(arMitra)}/><${KB.Kpi} l="Pelanggan" v=${KB.rp(KB.sum(ar, x => x.t.sisa) - arMitra)}/></div></div>
        <div class="panel"><div class="hd"><h2>Stok</h2><button class="btn sm" onClick=${() => KB.go("inventori", { tab: "saran" })}>Saran order</button></div>
          <p>${s.barang.filter(b => (b.stok || 0) <= (b.stokMin || 0)).length} barang di bawah stok minimum · ${s.po.filter(p => p.status === "dipesan").length} PO menunggu barang</p></div>
      </div>
    </div>
  </div>`;
};

/* ---------- Reports ---------- */
KB.LaporanPage = () => {
  const s = KB.useStore(); const [range, ui] = KB.usePeriod("bulan"); const [tab, setTab] = useState("wo"); const [opn, setOpn] = useState(null);
  const mgr = KB.isManajer();
  const k = useMemo(() => KB.kpis(s.wo, range[0], range[1]), [s.wo, range]);
  useEffect(() => { KB.loadMonths("opname", range[0], range[1]).then(setOpn).catch(() => setOpn([])); }, [range[0], range[1]]);
  const akurasi = opn && opn.length ? KB.sum(opn, o => o.akurat) / KB.sum(opn, o => o.total) * 100 : null;
  const rows = k.inv.map(w => ({ w, dpp: w.invoice.dpp, hpp: w.invoice.hpp || 0, m: w.invoice.dpp - (w.invoice.hpp || 0) })).sort((a, b) => b.w.invoice.t - a.w.invoice.t);
  const mek = {}, kat = {}, pay = {}, day = {};
  k.inv.forEach(w => {
    const team = w.mekanik || [];
    (w.items || []).forEach(i => {
      if (i.tipe === "part") return; const v = i.qty * i.harga, jam = (i.jam || 0) * i.qty;
      const who = i.mekanik ? [i.mekanik] : team.length ? team : [""];
      who.forEach(id => { const x = mek[id] || (mek[id] = { v: 0, jam: 0, wo: new Set() }); x.v += v / who.length; x.jam += jam / who.length; x.wo.add(w.id); });
      const kk = i.kategori || (s.jasa.find(j => j.id === i.refId) || {}).kategori || "Lain-lain"; kat[kk] = (kat[kk] || 0) + v;
    });
    const pl = KB.pembayarLabel(w); pay[pl] = (pay[pl] || 0) + w.invoice.dpp;
    const d = KB.ymd(w.invoice.t); day[d] = (day[d] || 0) + w.invoice.dpp;
  });
  const days = []; for (let d = range[0]; d < range[1]; d += KB.DAY) days.push(KB.ymd(d));
  const dmax = Math.max(0, ...days.map(d => day[d] || 0));
  const exp = () => KB.saveFile("Laba-per-WO-" + KB.ymd(range[0]) + ".csv", KB.csv([["Invoice", "Tanggal", "WO", "No polisi", "Pelanggan", "Pembayar", "Jasa", "Sparepart", "Diskon", "DPP", "HPP", "Margin", "Margin %"], ...rows.map(r => [r.w.invoice.no, KB.ymd(r.w.invoice.t), r.w.no, r.w.nopol, r.w.pelNama, KB.pembayarLabel(r.w), r.w.invoice.jasa, r.w.invoice.part, r.w.invoice.diskon, r.dpp, r.hpp, r.m, r.dpp ? Math.round(r.m / r.dpp * 1000) / 10 : 0])]));
  return html`<div class="page">
    <div class="ph"><div><h1>Laporan</h1><p class="sub">Laba per work order, per mekanik, per pembayar, dan KPI bengkel.</p></div>${ui}</div>
    <div class="g4">
      <${KB.Kpi} l="Pendapatan (DPP)" v=${KB.rp(k.dpp)} s=${k.inv.length + " invoice"}/>
      ${mgr && html`<${KB.Kpi} l="Margin kotor" v=${KB.rp(k.margin)} s=${KB.pct(k.marginPct) + " dari pendapatan"}/>`}
      <${KB.Kpi} l="Rata-rata waktu selesai" v=${k.nDone ? KB.durasi(k.avgDur) : "–"} s=${k.nDone + " WO"}/>
      <${KB.Kpi} l="Estimasi disetujui" v=${k.approval === null ? "–" : KB.pct(k.approval)} s=${k.nApp + " keputusan"}/>
      <${KB.Kpi} l="Akurasi stok" v=${akurasi === null ? "–" : KB.pct(akurasi)} s=${opn && opn.length ? KB.sum(opn, o => o.total) + " item dihitung" : "belum ada stok opname"}/>
      <${KB.Kpi} l="Rata-rata per WO" v=${KB.rp(k.inv.length ? k.dpp / k.inv.length : 0)}/>
      <${KB.Kpi} l="Piutang asuransi & korporat" v=${KB.rp(KB.sum(KB.openAR(s).filter(x => x.t.pihak.startsWith("mitra:")), x => x.t.sisa))} s="semua periode"/>
    </div>
    <div class="panel"><h2>Pendapatan per hari</h2>${k.inv.length ? html`<div style="margin-top:10px"><div class="muted small num">tertinggi ${KB.rp(dmax)}</div><div class="bars">${days.map(d => html`<div key=${d} class="b" title=${d + ": " + KB.rp(day[d] || 0)} style=${{ height: (dmax ? (day[d] || 0) / dmax * 100 : 0) + "%" }}></div>`)}</div>
      <div class="row muted small" style="justify-content:space-between;margin-top:4px"><span>${KB.tgl(range[0])}</span><span>${KB.tgl(range[1] - KB.DAY)}</span></div></div>` : html`<${KB.Empty}>Belum ada invoice di periode ini.</${KB.Empty}>`}</div>
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["wo", mgr ? "Laba per WO" : "Per WO"], ["mekanik", "Per mekanik"], ["pembayar", "Per pembayar"], ["kategori", "Per kategori jasa"], ...(KB.ai.ok() && mgr ? [["ai", "✦ Tanya data"]] : [])]}/>
    ${tab === "wo" && html`<div class="panel"><div class="hd"><span class="muted">${rows.length} invoice</span><button class="btn sm" onClick=${exp}>Unduh CSV</button></div><div class="tw"><table><thead><tr><th>Invoice</th><th>Kendaraan</th><th>Pembayar</th><th class="n">Pendapatan</th>${mgr && html`<th class="n">HPP part</th><th class="n">Margin</th>`}</tr></thead><tbody>
      ${rows.map(r => html`<tr key=${r.w.id} class="click" onClick=${() => KB.go("wo", { id: r.w.id })}><td class="mono small">${r.w.invoice.no}<div class="muted">${KB.tgl(r.w.invoice.t)}</div></td><td><${KB.Nopol} v=${r.w.nopol}/> <span class="small">${r.w.kendLabel}</span></td><td class="small">${KB.pembayarLabel(r.w)}</td><td class="n">${KB.rp(r.dpp)}</td>
        ${mgr && html`<td class="n">${KB.rp(r.hpp)}</td><td class="n" style=${{ color: r.m < 0 ? "var(--bad)" : null }}>${KB.rp(r.m)}<div class="muted small">${KB.pct(r.dpp ? r.m / r.dpp * 100 : 0)}</div></td>`}</tr>`)}
    </tbody></table></div></div>`}
    ${tab === "mekanik" && html`<div class="panel tw"><table><thead><tr><th>Mekanik</th><th class="n">WO</th><th class="n">Jam kerja (flat rate)</th><th class="n">Pendapatan jasa</th></tr></thead><tbody>
      ${Object.entries(mek).sort((a, b) => b[1].v - a[1].v).map(([id, x]) => html`<tr key=${id}><td>${KB.mekNama(id) || "Belum ditugaskan"}</td><td class="n">${x.wo.size}</td><td class="n">${KB.qty(x.jam)}</td><td class="n">${KB.rp(x.v)}</td></tr>`)}
    </tbody></table>${!Object.keys(mek).length && html`<${KB.Empty}>Belum ada data.</${KB.Empty}>`}<p class="muted small" style="margin-top:8px">Pendapatan jasa dibagi rata bila satu pekerjaan dikerjakan beberapa orang.</p></div>`}
    ${tab === "pembayar" && html`<div class="panel"><${KB.Rank} items=${Object.entries(pay).sort((a, b) => b[1] - a[1])} fmt=${KB.rp}/></div>`}
    ${tab === "kategori" && html`<div class="panel"><${KB.Rank} items=${Object.entries(kat).sort((a, b) => b[1] - a[1])} fmt=${KB.rp}/></div>`}
    ${tab === "ai" && html`<${Tanya}/>`}
  </div>`;
};

/* Aggregated context for AI Q&A (no personal data) */
const konteks = s => {
  const now = Date.now(), months = [];
  for (let i = 5; i >= 0; i--) {
    const a = KB.monthStart(now, -i), b = KB.monthStart(now, -i + 1), k = KB.kpis(s.wo, a, b);
    const kat = {}, mek = {}, pay = {};
    k.inv.forEach(w => { (w.items || []).forEach(it => { if (it.tipe === "part") { kat["Sparepart"] = (kat["Sparepart"] || 0) + it.qty * it.harga; return; } const kk = it.kategori || (s.jasa.find(j => j.id === it.refId) || {}).kategori || "Lain-lain"; kat[kk] = (kat[kk] || 0) + it.qty * it.harga; const who = it.mekanik ? [it.mekanik] : (w.mekanik || []); who.forEach(id => mek[KB.mekNama(id) || "?"] = (mek[KB.mekNama(id) || "?"] || 0) + it.qty * it.harga / Math.max(1, who.length)); }); const pl = (w.pembayar || {}).jenis || "pribadi"; pay[pl] = (pay[pl] || 0) + w.invoice.dpp; });
    months.push({ bulan: KB.mkey(a), invoice: k.inv.length, pendapatanDPP: k.dpp, hppPart: k.hpp, marginKotor: k.margin, marginPersen: Math.round(k.marginPct * 10) / 10, rataHariSelesai: k.nDone ? Math.round(k.avgDur / KB.DAY * 10) / 10 : null, estimasiDisetujuiPersen: k.approval, pendapatanPerKategori: kat, pendapatanJasaPerMekanik: mek, pendapatanPerJenisPembayar: pay });
  }
  return { bengkel: s.cfg.nama || "Bengkel", bulanIni: KB.mkey(now), perBulan: months,
    woAktifPerStatus: s.wo.filter(KB.isActive).reduce((m, w) => (m[KB.st(w.status).n] = (m[KB.st(w.status).n] || 0) + 1, m), {}),
    piutangTerbuka: KB.openAR(s).reduce((m, x) => (m[x.t.nama.startsWith("mitra") ? x.t.nama : (x.t.pihak.startsWith("mitra:") ? x.t.nama : "pelanggan perorangan")] = (m[x.t.pihak.startsWith("mitra:") ? x.t.nama : "pelanggan perorangan"] || 0) + x.t.sisa, m), {}),
    stok: { jenisBarang: s.barang.length, nilaiPersediaan: KB.sum(s.barang, b => Math.max(0, b.stok || 0) * (b.hargaBeli || 0)), dibawahMinimum: s.barang.filter(b => (b.stok || 0) <= (b.stokMin || 0)).map(b => b.nama).slice(0, 30) } };
};
const Tanya = () => {
  const s = KB.useStore(); const [q, setQ] = useState(""); const [a, setA] = useState(""); const [busy, setBusy] = useState(false);
  const ask = async x => { const qq = (x || q).trim(); if (!qq) return; setQ(qq); setBusy(true); setA("Berpikir…"); try { await KB.ai.tanya(qq, konteks(s), setA); } catch (e) { setA(KB.ai.errMsg(e)); } finally { setBusy(false); } };
  const contoh = ["Berapa margin pekerjaan cat bulan ini dibanding bulan lalu?", "Mekanik mana yang pendapatan jasanya paling tinggi 3 bulan terakhir?", "Berapa piutang asuransi yang masih terbuka?", "Bagaimana tren pendapatan 6 bulan terakhir?"];
  return html`<div class="ai"><div class="t">✦ Tanya data bengkel</div>
    <p class="small">AI hanya membaca ringkasan angka 6 bulan terakhir (tanpa nama atau nomor HP pelanggan). Jawaban perlu dicek ulang sebelum dipakai untuk keputusan.</p>
    <div class="row">${contoh.map(c => html`<button key=${c} class="btn sm" onClick=${() => ask(c)}>${c}</button>`)}</div>
    <div class="row"><input style="flex:1 1 260px" value=${q} onChange=${e => setQ(e.target.value)} onKeyDown=${e => e.key === "Enter" && !busy && ask()} placeholder="Tulis pertanyaan…"/><button class="btn steel" disabled=${busy || !q.trim()} onClick=${() => ask()}>Tanya</button></div>
    ${a && html`<div class="panel" style="white-space:pre-wrap">${a}</div>`}
  </div>`;
};
})();
