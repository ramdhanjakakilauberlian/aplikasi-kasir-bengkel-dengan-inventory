/* Estimate editor (with AI proposals) and invoice / payment tab */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect } = React;

KB.Estimasi = ({ wo }) => {
  const s = KB.useStore();
  const [items, setItems] = useState(wo.items || []);
  const [diskon, setDiskon] = useState(wo.diskon || 0);
  const [ppn, setPpn] = useState(wo.ppn !== false);
  const [pick, setPick] = useState(null); const [ai, setAi] = useState(false); const [manual, setManual] = useState(null); const [wa, setWa] = useState(false);
  const [base, setBase] = useState(JSON.stringify([wo.items || [], wo.diskon || 0, wo.ppn !== false]));
  const cur = JSON.stringify([items, diskon, ppn]); const dirty = cur !== base;
  useEffect(() => { const b = JSON.stringify([wo.items || [], wo.diskon || 0, wo.ppn !== false]); if (!dirty || b === cur) { setItems(wo.items || []); setDiskon(wo.diskon || 0); setPpn(wo.ppn !== false); setBase(b); } }, [JSON.stringify([wo.items, wo.diskon, wo.ppn])]);
  const locked = !!wo.invoice || !KB.isActive(wo) || !s.canWrite;
  const mgr = KB.isManajer();
  const c = KB.woCalc({ ...wo, items, diskon, ppn });
  const upd = (id, k, v) => setItems(xs => xs.map(i => i.id === id ? { ...i, [k]: v } : i));
  const add = it => setItems(xs => {
    const ex = it.refId && xs.find(i => i.tipe === it.tipe && i.refId === it.refId);
    if (ex) return xs.map(i => i === ex ? { ...i, qty: (i.qty || 0) + (it.qty || 1) } : i);
    return [...xs, { id: KB.uid(), qty: 1, jam: 0, keluar: 0, hargaBeli: 0, mekanik: "", ...it }];
  });
  const onPick = x => {
    if (pick === "part") add({ tipe: "part", refId: x.id, nama: x.nama, harga: x.hargaJual || 0, hargaBeli: x.hargaBeli || 0, satuan: x.satuan || "" });
    else add({ tipe: "jasa", refId: x.id, nama: x.nama, harga: x.harga || 0, jam: x.jam || 0, kategori: x.kategori || "", kode: x.kode || "" });
    setPick(null);
  };
  const save = async () => {
    const maxD = s.cfg.maxDiskonStaf ?? 10;
    if (!mgr && c.sub && diskon / c.sub * 100 > maxD) return KB.toast("Diskon di atas " + maxD + "% perlu persetujuan manajer");
    for (const i of items) if (i.tipe === "part" && (i.keluar || 0) > (i.qty || 0) + 1e-9) {
      // return surplus parts to stock
      const back = i.keluar - i.qty;
      await KB.stokMove(i.refId, back, "retur", "Dikurangi dari " + wo.no, wo.no);
      await KB.journal(Date.now(), wo.no, "Retur part ke gudang " + wo.no, [{ a: "1301", d: back * (i.hargaBeli || 0) }, { a: "5101", k: back * (i.hargaBeli || 0) }], "wo-part");
      i.keluar = i.qty;
    }
    const removed = (wo.items || []).filter(o => o.tipe === "part" && o.keluar > 0 && !items.find(i => i.id === o.id));
    for (const o of removed) {
      await KB.stokMove(o.refId, o.keluar, "retur", "Dihapus dari " + wo.no, wo.no);
      await KB.journal(Date.now(), wo.no, "Retur part ke gudang " + wo.no, [{ a: "1301", d: o.keluar * (o.hargaBeli || 0) }, { a: "5101", k: o.keluar * (o.hargaBeli || 0) }], "wo-part");
    }
    const clean = items.filter(i => (i.qty || 0) > 0).map(i => ({ ...i, nama: String(i.nama || "").trim() || "Item" }));
    const patch = { items: clean, diskon: Math.min(diskon, c.sub), ppn };
    const ap = wo.approval;
    if (ap && ap.hasil === "setuju") {
      const appr = ap.itemsDisetujui || [];
      const newTotal = KB.woCalc({ ...wo, ...patch }).total;
      if (clean.some(i => !appr.includes(i.id)) || newTotal > (ap.nilai || 0)) patch.approval = { ...ap, revisi: true };
    }
    await KB.woUpdate(wo, patch, "Ubah estimasi");
    setItems(clean); setDiskon(patch.diskon); setBase(JSON.stringify([clean, patch.diskon, ppn]));
    KB.toast(patch.approval && patch.approval.revisi ? "Tersimpan. Ada tambahan, minta persetujuan lagi." : "Estimasi tersimpan");
  };
  const anyJasa = items.some(i => i.tipe !== "part");
  return html`<div class="stack">
    ${locked && wo.invoice && html`<div class="note">Estimasi terkunci karena invoice ${wo.invoice.no} sudah dibuat.</div>`}
    ${wo.approval && wo.approval.revisi && html`<div class="note warn">Ada item atau nilai baru setelah persetujuan terakhir. Minta persetujuan tambahan sebelum dikerjakan.</div>`}
    ${!locked && KB.ai.ok() && html`<div class="ai"><div class="t">✦ Asisten estimasi AI</div>
      <div class="row" style="align-items:center;justify-content:space-between"><span class="small">AI membaca ${((wo.foto || {}).masuk || []).length && KB.ai.photos() ? ((wo.foto.masuk || []).length + " foto kondisi masuk dan ") : ""}keluhan, lalu mengusulkan pekerjaan dan part. Anda yang memilih mana yang dipakai.</span>
      <button class="btn steel" onClick=${() => setAi(true)}>Minta usulan AI</button></div></div>`}
    <div class="panel">
      <div class="hd"><h2>Item estimasi</h2>${!locked && html`<div class="row"><button class="btn" onClick=${() => setPick("jasa")}>+ Jasa</button><button class="btn" onClick=${() => setPick("part")}>+ Sparepart</button><button class="btn" onClick=${() => setManual({ jenis: "jasa", nama: "" })}>+ Di luar katalog</button></div>`}</div>
      <div class="lines">
        <div class="line h"><span>Item</span><span class="right">Qty</span><span class="right hide-m">Jam</span><span class="right">Harga</span><span class="right hide-m">Jumlah</span><span></span></div>
        ${items.length ? items.map(i => html`<div class="line" key=${i.id}>
          <div style="min-width:0">${(i.tipe === "manual" || (i.tipe === "jasa" && !i.refId)) && !locked ? html`<input value=${i.nama} placeholder="Nama pekerjaan / barang" onChange=${e => upd(i.id, "nama", e.target.value)}/>` : html`<b style="overflow-wrap:anywhere">${i.nama}</b>`}
            <div class="small muted" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:2px">
              <${KB.Chip} c=${i.tipe === "part" ? "steel" : i.tipe === "jasa" ? "acc" : ""}>${i.tipe === "part" ? "part" : i.tipe}</${KB.Chip}>
              ${i.ai && html`<${KB.Chip} c="steel">✦ usulan AI</${KB.Chip}>`}
              ${i.tipe === "jasa" && !i.refId && html`<${KB.Chip} c="warn">di luar katalog</${KB.Chip}>`}
              ${i.tipe === "part" && i.keluar > 0 && html`<span>keluar ${KB.qty(i.keluar)}</span>`}
              ${i.tipe !== "part" && !locked && html`<select style="min-height:28px;padding:2px 6px;width:auto;font-size:12px" value=${i.mekanik || ""} onChange=${e => upd(i.id, "mekanik", e.target.value)}><option value="">mekanik…</option>${(s.master.mekanik || []).map(m => html`<option key=${m.id} value=${m.id}>${m.nama}</option>`)}</select>`}
              ${i.tipe !== "part" && locked && i.mekanik && html`<span>${KB.mekNama(i.mekanik)}</span>`}
              ${mgr && i.tipe === "part" && html`<span>modal ${KB.rp(i.hargaBeli)}</span>`}
            </div></div>
          <${KB.Qty} value=${i.qty} disabled=${locked} style=${{ textAlign: "right" }} onChange=${v => upd(i.id, "qty", v)}/>
          <div class="hide-m">${i.tipe !== "part" ? html`<${KB.Qty} value=${i.jam} disabled=${locked} style=${{ textAlign: "right" }} onChange=${v => upd(i.id, "jam", v)}/>` : ""}</div>
          <${KB.Money} value=${i.harga} disabled=${locked} style=${{ textAlign: "right" }} onChange=${v => upd(i.id, "harga", v)}/>
          <span class="num right hide-m">${KB.rp(i.qty * i.harga)}</span>
          ${!locked ? html`<button class="x" aria-label=${"Hapus " + i.nama} onClick=${() => setItems(xs => xs.filter(x => x.id !== i.id))}>×</button>` : html`<span></span>`}
        </div>`) : html`<${KB.Empty}>Belum ada item. Tambahkan jasa dan sparepart${KB.ai.ok() ? ", atau minta usulan AI" : ""}.</${KB.Empty}>`}
      </div>
      <div class="g2" style="margin-top:14px;align-items:start">
        <div class="stack">
          <${KB.F} l="Diskon (Rp)" hint=${!mgr ? "Maksimal " + (s.cfg.maxDiskonStaf ?? 10) + "% tanpa manajer" : ""}><${KB.Money} value=${diskon} disabled=${locked} onChange=${setDiskon}/></${KB.F}>
          ${s.cfg.pkp && html`<label class="ck"><input type="checkbox" checked=${ppn} disabled=${locked} onChange=${e => setPpn(e.target.checked)}/>Kenakan PPN</label>`}
        </div>
        <table><tbody>
          <tr><td>Jasa${anyJasa ? html` <span class="muted small">(${KB.qty(c.jam)} jam)</span>` : ""}</td><td class="n">${KB.rp(c.jasa)}</td></tr>
          <tr><td>Sparepart & bahan</td><td class="n">${KB.rp(c.part)}</td></tr>
          ${c.diskon > 0 && html`<tr><td>Diskon</td><td class="n">-${KB.rp(c.diskon)}</td></tr>`}
          ${c.ppn > 0 && html`<tr><td>DPP</td><td class="n">${KB.rp(c.dpp)}</td></tr><tr><td>PPN</td><td class="n">${KB.rp(c.ppn)}</td></tr>`}
          <tr><td><b>Total</b></td><td class="n" style="font-size:20px"><b>${KB.rp(c.total)}</b></td></tr>
          ${mgr && html`<tr><td class="muted">Modal part · margin</td><td class="n muted">${KB.rp(c.hpp)} · ${KB.rp(c.margin)} (${KB.pct(c.marginPct)})</td></tr>`}
        </tbody></table>
      </div>
      ${!locked && html`<div class="row" style="justify-content:flex-end;margin-top:12px">${dirty && html`<button class="btn" onClick=${() => { setItems(wo.items || []); setDiskon(wo.diskon || 0); setPpn(wo.ppn !== false); }}>Batalkan perubahan</button>`}<${KB.Btn} cls="pri lg" disabled=${!dirty} onClick=${save}>${dirty ? "Simpan estimasi" : "Tersimpan"}</${KB.Btn}>
        ${!dirty && items.length > 0 && ["estimasi", "menunggu"].concat(wo.approval && wo.approval.revisi ? [wo.status] : []).includes(wo.status) && html`<button class="btn wa lg" onClick=${() => setWa(true)}><${KB.Icon} n="wa"/> Kirim ke WhatsApp pelanggan</button>`}</div>`}
    ${wa && html`<${KB.KirimWA} wo=${wo} onClose=${() => setWa(false)}/>`}
    </div>
    ${pick && html`<${KB.ItemPicker} mode=${pick} onPick=${onPick} onClose=${() => setPick(null)} onNew=${q => { setManual({ jenis: pick === "part" ? "manual" : "jasa", nama: q }); setPick(null); }}/>`}
    ${manual && html`<${KB.ManualItem} jenis=${manual.jenis} nama=${manual.nama} onClose=${() => setManual(null)} onAdd=${it => { add(it); setManual(null); KB.toast("“" + it.nama + "” masuk ke estimasi. Jangan lupa Simpan estimasi."); }}/>`}
    ${ai && html`<${AiModal} wo=${wo} onClose=${() => setAi(false)} onApply=${us => { us.forEach(u => add({ tipe: u.tipe, refId: u.refId || "", nama: u.nama, qty: u.qty, harga: u.harga, jam: u.jam, ai: true, hargaBeli: u.tipe === "part" ? ((s.barang.find(b => b.id === u.refId) || {}).hargaBeli || 0) : 0 })); setAi(false); KB.toast(us.length + " usulan ditambahkan. Periksa lalu simpan."); }}/>`}
  </div>`;
};

const AiModal = ({ wo, onClose, onApply }) => {
  const [st, setSt] = useState("idle"); const [r, setR] = useState(null); const [err, setErr] = useState("");
  const fotos = ((wo.foto || {}).masuk || []).map(p => p.id);
  const run = async () => { setSt("busy"); setErr(""); try { setR(await KB.ai.estimasi(wo, fotos)); setSt("done"); } catch (e) { console.error(e); setErr(KB.ai.errMsg(e)); setSt("idle"); } };
  const set = (i, k, v) => setR(x => ({ ...x, usulan: x.usulan.map((u, j) => j === i ? { ...u, [k]: v } : u) }));
  const chosen = r ? r.usulan.filter(u => u.pilih) : [];
  return html`<${KB.Modal} wide title="Usulan estimasi dari AI" sub="AI mengusulkan, Anda yang memutuskan. Harga dari katalog bengkel dipakai bila cocok." onClose=${onClose}
    foot=${r ? html`<button class="btn" onClick=${onClose}>Tutup</button><button class="btn" onClick=${run}>Ulangi</button><button class="btn pri" disabled=${!chosen.length} onClick=${() => { KB.ai.log("Estimasi dari foto", wo.no, "keputusan estimator", { dipakai: chosen.map(u => u.nama) }, "dipakai " + chosen.length + " dari " + r.usulan.length); onApply(chosen); }}>Pakai ${chosen.length} usulan</button>`
      : html`<button class="btn" onClick=${onClose}>Batal</button><button class="btn steel" disabled=${st === "busy"} onClick=${run}>${st === "busy" ? "AI sedang menganalisis…" : "Mulai analisis"}</button>`}>
    ${!r && html`<div class="note">${fotos.length && KB.ai.photos() ? "AI akan melihat " + Math.min(6, fotos.length) + " foto kondisi masuk dan membaca keluhan pelanggan." : fotos.length ? "Foto tidak bisa dikirim dari tampilan ini; AI hanya membaca keluhan." : "Belum ada foto kondisi masuk; AI hanya membaca keluhan. Untuk hasil lebih baik, tambahkan foto kerusakan dulu."}</div>`}
    ${err && html`<div class="note bad">${err}</div>`}
    ${r && html`
      ${r.temuan.length > 0 && html`<div><h3>Temuan kerusakan</h3><div class="row" style="margin-top:6px;gap:6px">${r.temuan.map((t, i) => html`<span key=${i} class=${"chip " + (t.tingkat === "berat" ? "bad" : t.tingkat === "sedang" ? "warn" : "")}>${t.panel}: ${t.kerusakan} (${t.tingkat})</span>`)}</div></div>`}
      <div class="tw"><table><thead><tr><th></th><th>Usulan</th><th class="n">Qty</th><th class="n">Harga</th><th>Alasan</th></tr></thead><tbody>
        ${r.usulan.map((u, i) => html`<tr key=${i}><td><input type="checkbox" checked=${u.pilih} onChange=${e => set(i, "pilih", e.target.checked)} aria-label=${"Pakai " + u.nama}/></td>
          <td><b>${u.nama}</b><br/><span class="chip">${u.tipe}${u.refId ? " · dari katalog" : " · perkiraan"}</span></td>
          <td style="width:80px"><${KB.Qty} value=${u.qty} onChange=${v => set(i, "qty", v)}/></td>
          <td style="width:130px"><${KB.Money} value=${u.harga} onChange=${v => set(i, "harga", v)}/></td>
          <td class="small muted">${u.alasan}</td></tr>`)}
      </tbody></table></div>
      ${r.catatan && html`<div class="note warn"><b>Perlu dicek langsung:</b> ${r.catatan}</div>`}`}
  </${KB.Modal}>`;
};

/* ---------- Invoice & payment ---------- */
KB.InvoiceTab = ({ wo }) => {
  const s = KB.useStore(); const [pay, setPay] = useState(null); const [doc, setDoc] = useState(null);
  const c = KB.woCalc(wo), pb = wo.pembayar || {}, p = KB.pelangganOf(wo), mitra = KB.mitraOf(pb.mitraId);
  const mgr = KB.isManajer();
  const split = () => {
    const t = Date.now();
    if (pb.jenis === "asuransi" && mitra) {
      const or = Math.min(pb.ownRisk || 0, c.total);
      return [...(or > 0 ? [{ pihak: "pelanggan", nama: p.nama || wo.pelNama || "Pelanggan", jumlah: or, jatuhTempo: t }] : []),
        { pihak: "mitra:" + mitra.id, nama: mitra.nama, jumlah: c.total - or, jatuhTempo: t + (mitra.top || 30) * KB.DAY }];
    }
    if (pb.jenis === "korporat" && mitra) return [{ pihak: "mitra:" + mitra.id, nama: mitra.nama, jumlah: c.total, jatuhTempo: t + (mitra.top || 30) * KB.DAY }];
    return [{ pihak: "pelanggan", nama: p.nama || wo.pelNama || "Pelanggan", jumlah: c.total, jatuhTempo: t }];
  };
  const canInvoice = ["qc", "selesai"].includes(wo.status) || (mgr && KB.isProd(wo.status));
  const buat = async () => {
    if (!(wo.items || []).length) return KB.toast("Estimasi masih kosong");
    if (wo.approval && wo.approval.revisi) return KB.toast("Ada item yang belum disetujui. Catat persetujuan tambahan dulu.");
    if (!await KB.confirm("Buat invoice " + KB.rp(c.total) + "?", "Estimasi akan dikunci. Sparepart yang belum dikeluarkan akan dikeluarkan dari stok, lalu jurnal pendapatan & piutang dibuat otomatis.", "Buat invoice")) return;
    await KB.issueParts(wo);
    const fresh = KB.get().wo.find(w => w.id === wo.id) || wo;
    const cc = KB.woCalc(fresh), t = Date.now(), no = await KB.nextNo("INV");
    const invoice = { no, t, pajak: KB.taxCfg(s.cfg), jasa: cc.jasa, part: cc.part, diskon: cc.diskon, dpp: cc.dpp, ppn: cc.ppn, total: cc.total, hpp: cc.hpp, tagihan: split(), uid: (s.me || {}).id || "", npwpPembeli: (pb.jenis !== "pribadi" && mitra ? mitra.npwp : p.npwp) || "", namaPembeli: pb.jenis !== "pribadi" && mitra ? mitra.nama : (p.nama || "") };
    await KB.journal(t, wo.no, "Invoice " + no + " · " + wo.nopol, [{ a: "1201", d: cc.total }, { a: "4201", d: cc.diskon }, { a: "4101", k: cc.jasa }, { a: "4102", k: cc.part }, { a: "2201", k: cc.ppn }], "invoice");
    await KB.woUpdate(fresh, { invoice, ...(fresh.status === "qc" ? {} : {}) }, "Invoice " + no);
    if (fresh.status !== "selesai") await KB.woStatus({ ...fresh, invoice }, "selesai");
    KB.toast("Invoice " + no + " dibuat");
  };
  const batalInv = async () => {
    if ((wo.bayar || []).length) return KB.toast("Hapus pembayaran yang tercatat dulu");
    if (!await KB.confirm("Batalkan invoice " + wo.invoice.no + "?", "Jurnal pembalik dibuat dan estimasi bisa diubah lagi. Sparepart tetap tercatat keluar.", "Batalkan invoice", true)) return;
    const i = wo.invoice;
    await KB.journal(Date.now(), wo.no, "Batal invoice " + i.no, [{ a: "1201", k: i.total }, { a: "4201", k: i.diskon }, { a: "4101", d: i.jasa }, { a: "4102", d: i.part }, { a: "2201", d: i.ppn }], "invoice");
    await KB.woUpdate(wo, { invoice: null, invoiceBatal: [...(wo.invoiceBatal || []), { ...i, tBatal: Date.now() }] }, "Batal invoice " + i.no);
  };
  const hapusBayar = async b => {
    if (!await KB.confirm("Hapus pembayaran " + KB.rp(b.jumlah) + "?", "Jurnal pembalik dibuat otomatis.", "Hapus", true)) return;
    await KB.journal(Date.now(), wo.no, "Batal pembayaran " + wo.invoice.no, [{ a: KB.akunKas(b.metode), k: b.jumlah }, { a: "1402", k: b.pph23 || 0 }, { a: "1201", d: b.jumlah + (b.pph23 || 0) }], "bayar");
    await KB.woUpdate(wo, { bayar: (wo.bayar || []).filter(x => x.id !== b.id) }, "Hapus pembayaran " + KB.rp(b.jumlah));
  };
  if (!wo.invoice) return html`<div class="panel stack">
    <h2>Belum ada invoice</h2>
    <table><tbody>
      <tr><td>Jasa</td><td class="n">${KB.rp(c.jasa)}</td></tr><tr><td>Sparepart & bahan</td><td class="n">${KB.rp(c.part)}</td></tr>
      ${c.diskon > 0 && html`<tr><td>Diskon</td><td class="n">-${KB.rp(c.diskon)}</td></tr>`}${c.ppn > 0 && html`<tr><td>PPN</td><td class="n">${KB.rp(c.ppn)}</td></tr>`}
      <tr><td><b>Total</b></td><td class="n"><b>${KB.rp(c.total)}</b></td></tr></tbody></table>
    <div><h3>Tagihan akan dibagi ke</h3><table style="margin-top:6px"><tbody>${split().map(t => html`<tr key=${t.pihak}><td>${t.nama}</td><td class="n">${KB.rp(t.jumlah)}</td><td class="muted small">jatuh tempo ${KB.tgl(t.jatuhTempo)}</td></tr>`)}</tbody></table></div>
    ${s.canWrite && (canInvoice ? html`<div><${KB.Btn} cls="pri lg" onClick=${buat}>Buat invoice</${KB.Btn}></div>` : html`<div class="note">Invoice dibuat setelah QC lulus${mgr ? "" : " (manajer bisa membuatnya lebih awal)"}.</div>`)}
  </div>`;
  const inv = wo.invoice, tg = KB.tagihan(wo);
  return html`<div class="stack">
    <div class="panel"><div class="hd"><div><h2>Invoice ${inv.no}</h2><p class="muted small">${KB.tglJam(inv.t)} · ${KB.rp(inv.total)}${inv.ppn ? " (termasuk PPN " + KB.rp(inv.ppn) + ")" : ""}</p></div>
      <div class="row"><button class="btn" onClick=${() => setDoc({ t: "Invoice " + inv.no, x: KB.docInvoice(wo), f: inv.no + ".txt", mk: c => KB.docAt(c, KB.docInvoice, KB.get().wo.find(w => w.id === wo.id) || wo) })}>Lihat / kirim invoice</button>
        ${mgr && s.canWrite && wo.status !== "diserahkan" && html`<button class="btn danger" onClick=${batalInv}>Batalkan invoice</button>`}</div></div>
      ${inv.pajak.pkp && inv.ppn > 0 && html`<${FakturField} wo=${wo}/>`}
      <div class="tw"><table><thead><tr><th>Ditagihkan ke</th><th>Jatuh tempo</th><th class="n">Tagihan</th><th class="n">Dibayar</th><th class="n">Sisa</th><th></th></tr></thead><tbody>
        ${tg.map(t => html`<tr key=${t.pihak}><td>${t.nama}</td><td>${KB.tgl(t.jatuhTempo)}${t.sisa > 0 && t.jatuhTempo < Date.now() - KB.DAY ? html` <${KB.Chip} c="bad">lewat</${KB.Chip}>` : ""}</td>
          <td class="n">${KB.rp(t.jumlah)}</td><td class="n">${KB.rp(t.dibayar)}</td><td class="n">${t.sisa > 0 ? html`<b style="color:var(--bad)">${KB.rp(t.sisa)}</b>` : html`<${KB.Chip} c="ok">Lunas</${KB.Chip}>`}</td>
          <td class="right">${t.sisa > 0 && s.canWrite && html`<button class="btn pri sm" onClick=${() => setPay(t)}>Terima bayar</button>`}</td></tr>`)}
      </tbody></table></div></div>
    <div class="panel"><h2>Pembayaran diterima</h2>
      ${(wo.bayar || []).length ? html`<div class="tw" style="margin-top:8px"><table><thead><tr><th>Tanggal</th><th>Dari</th><th>Metode</th><th class="n">Jumlah</th><th class="n">PPh 23</th><th></th></tr></thead><tbody>
        ${wo.bayar.map(b => html`<tr key=${b.id}><td class="mono small">${KB.tglJam(b.t)}</td><td>${b.nama}</td><td>${b.metode}${b.ref ? html`<div class="muted small">${b.ref}</div>` : ""}</td><td class="n">${KB.rp(b.jumlah)}</td><td class="n">${b.pph23 ? KB.rp(b.pph23) : "–"}</td>
          <td class="right"><div class="row" style="justify-content:flex-end;gap:6px"><button class="btn sm" onClick=${() => setDoc({ t: "Kwitansi", x: KB.docKwitansi(wo, b), f: "Kwitansi-" + inv.no + "-" + b.id.slice(-4) + ".txt", mk: c => KB.docAt(c, KB.docKwitansi, wo, b) })}>Kwitansi</button>
          ${mgr && s.canWrite && html`<button class="btn sm danger" onClick=${() => hapusBayar(b)}>Hapus</button>`}</div></td></tr>`)}</tbody></table></div>` : html`<p class="muted small" style="margin-top:6px">Belum ada pembayaran.</p>`}
    </div>
    ${pay && html`<${PayModal} wo=${wo} t=${pay} onClose=${() => setPay(null)} onDone=${b => { setPay(null); const w2 = KB.get().wo.find(w => w.id === wo.id) || wo; setDoc({ t: "Kwitansi", x: KB.docKwitansi(w2, b), f: "Kwitansi-" + inv.no + ".txt", mk: c => KB.docAt(c, KB.docKwitansi, w2, b), cetak: true }); }}/>`}
    ${doc && html`<${KB.DocModal} title=${doc.t} text=${doc.x} filename=${doc.f} make=${doc.mk} autoPrint=${doc.cetak} telp=${p.telp} onClose=${() => setDoc(null)}/>`}
  </div>`;
};

const FakturField = ({ wo }) => {
  const [v, setV] = useState(wo.invoice.noFaktur || "");
  const can = KB.isManajer() && KB.get().canWrite;
  return html`<div class="row" style="margin-bottom:12px"><${KB.F} l="No. faktur pajak (dari Coretax)"><input value=${v} disabled=${!can} onChange=${e => setV(e.target.value)} placeholder="isi setelah faktur diterbitkan di Coretax"/></${KB.F}>
    ${can && html`<${KB.Btn} disabled=${v === (wo.invoice.noFaktur || "")} onClick=${() => KB.woUpdate(wo, { invoice: { ...wo.invoice, noFaktur: v.trim() } }, "No. faktur " + v)}>Simpan</${KB.Btn}>`}</div>`;
};

const PayModal = ({ wo, t, onClose, onDone }) => {
  const s = KB.useStore();
  const isMitra = t.pihak.startsWith("mitra:"); const m = isMitra ? KB.mitraOf(t.pihak.slice(6)) : null;
  const jasaDpp = wo.invoice.jasa - Math.min(wo.invoice.diskon, wo.invoice.jasa);
  const pph = m && m.pph23 && !(wo.bayar || []).some(b => b.pihak === t.pihak && b.pph23) ? Math.round(jasaDpp * (s.cfg.pph23Rate ?? 2) / 100) : 0;
  const [pph23, setPph] = useState(Math.min(pph, t.sisa));
  const [jumlah, setJumlah] = useState(t.sisa - Math.min(pph, t.sisa));
  const [metode, setMetode] = useState(isMitra ? "Transfer" : "Tunai"); const [ref, setRef] = useState(""); const [tgl, setTgl] = useState(KB.ymd(Date.now()));
  const [terima, setTerima] = useState(0);
  const go = async () => {
    if (jumlah <= 0) return KB.toast("Isi jumlah pembayaran");
    if (jumlah + pph23 > t.sisa) return KB.toast("Melebihi sisa tagihan " + KB.rp(t.sisa));
    const day = KB.parseDate(tgl); const tt = day === KB.sod(Date.now()) ? Date.now() : day + 12 * 3600000;
    const b = { id: KB.uid(), t: tt, pihak: t.pihak, nama: t.nama, jumlah, pph23, metode, ref: ref.trim(), uid: (s.me || {}).id || "" };
    await KB.journal(tt, wo.no, "Pembayaran " + wo.invoice.no + " dari " + t.nama, [{ a: KB.akunKas(metode), d: jumlah }, { a: "1402", d: pph23 }, { a: "1201", k: jumlah + pph23 }], "bayar");
    await KB.woUpdate(wo, { bayar: [...(wo.bayar || []), b] }, "Pembayaran " + KB.rp(jumlah));
    KB.toast("Pembayaran tercatat"); onDone(b);
  };
  return html`<${KB.Modal} title=${"Terima pembayaran dari " + t.nama} sub=${"Sisa tagihan " + KB.rp(t.sisa)} onClose=${onClose}
    foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Simpan pembayaran</${KB.Btn}>`}>
    <${KB.Seg} val=${metode} set=${setMetode} opts=${["Tunai", "Transfer", "QRIS", "Virtual Account", "Debit/Kredit"].map(x => [x, x])}/>
    <div class="g2">
      <${KB.F} l="Jumlah diterima"><${KB.Money} autoFocus value=${jumlah} onChange=${setJumlah}/></${KB.F}>
      <${KB.F} l="Tanggal"><input type="date" value=${tgl} onChange=${e => setTgl(e.target.value)}/></${KB.F}>
      ${isMitra && html`<${KB.F} l="PPh 23 dipotong pembayar" hint=${m && m.pph23 ? (s.cfg.pph23Rate ?? 2) + "% × DPP jasa, minta bukti potongnya" : "Isi bila mitra memotong PPh 23"}><${KB.Money} value=${pph23} onChange=${setPph}/></${KB.F}>`}
      ${metode !== "Tunai" && html`<${KB.F} l="No. referensi / bukti transfer"><input value=${ref} onChange=${e => setRef(e.target.value)}/></${KB.F}>`}
    </div>
    ${metode === "Tunai" && html`<div class="g2"><${KB.F} l="Uang yang diserahkan (untuk hitung kembalian)"><${KB.Money} value=${terima} onChange=${setTerima}/></${KB.F}><div class="kpi"><div class="l">Kembalian</div><div class="v num">${KB.rp(Math.max(0, terima - jumlah))}</div></div></div>`}
  </${KB.Modal}>`;
};
})();
