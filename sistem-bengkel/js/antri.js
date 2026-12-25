/* Antrian: customers take a number by scanning the QR at the workshop (/antri); staff call them here and turn them into WOs. */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect } = React;

KB.antrianHariIni = s => { const hari = KB.ymd(Date.now()); return (s.antrian || []).filter(a => a.tgl === hari).sort((a, b) => (a.no || 0) - (b.no || 0)); };
const ST = { menunggu: ["Menunggu", "warn"], dipanggil: ["Dipanggil", "acc"], dilayani: ["Sudah jadi WO", "ok"], batal: ["Batal", "bad"] };
const lama = ms => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 60 ? m + " menit" : Math.floor(m / 60) + " jam " + (m % 60) + " menit"; };
const ubah = async (a, patch, aksi) => {
  try { await KB.db().doc("antrian/" + a.id).update({ ...patch, tStatus: Date.now() }); if (aksi) KB.audit(aksi, a.kode, a.nopol); }
  catch (e) { KB.err(e); }
};

KB.AntrianPage = () => {
  const s = KB.useStore();
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick(x => x + 1), 30000); return () => clearInterval(t); }, []); // refresh "waiting for" times
  const [tab, setTab] = useState("aktif"); const [wo, setWo] = useState(null);
  const list = KB.antrianHariIni(s);
  const tunggu = list.filter(a => a.status === "menunggu"), panggil = list.filter(a => a.status === "dipanggil");
  const shown = tab === "aktif" ? [...panggil, ...tunggu] : tab === "selesai" ? list.filter(a => a.status === "dilayani" || a.status === "batal") : list;
  const tutup = !!s.cfg.antrianTutup, url = location.origin + "/antri";
  const berikut = () => tunggu[0] && ubah(tunggu[0], { status: "dipanggil", tPanggil: Date.now() }, "Panggil antrian");
  const setTutup = async v => { try { await KB.db().doc("cfg/toko").set({ ...s.cfg, antrianTutup: v }); KB.toast(v ? "Antrian online ditutup" : "Antrian online dibuka"); } catch (e) { KB.err(e); } };
  /* Owner data comes from the customer record (the plate is the key); the person who brought the car is noted in the complaint. */
  const bukaWO = a => {
    const p = s.pelanggan.find(x => x.id === a.pelangganId);
    const keluhan = [[a.layanan && a.layanan !== "Lainnya" ? a.layanan : "", a.keluhan || ""].filter(Boolean).join(": "),
      a.dibawaOrangLain ? "Dibawa oleh " + a.nama + (a.telp ? " (" + a.telp + ")" : "") : "",
      a.estimasi ? "Estimasi mandiri pelanggan " + KB.rp(a.estimasi.min) + " – " + KB.rp(a.estimasi.max) + (a.estimasi.temuan && a.estimasi.temuan.length ? " (" + a.estimasi.temuan.map(t => [t.panel, t.kerusakan].filter(Boolean).join(" ")).join(", ") + ")" : "") : ""].filter(Boolean).join(". ");
    setWo({ a, awal: { nopol: a.nopol || "", keluhan,
      pel: p ? { nama: p.nama || "", telp: p.telp || "", alamat: p.alamat || "", npwp: p.npwp || "" } : { nama: a.nama || "", telp: a.telp || "", alamat: a.alamat || "", npwp: "" },
      kend: (u => ({ merk: u.merk || a.mobil || "", tipe: u.tipe || "", tahun: u.tahun || "", warna: u.warna || "", vin: u.vin || "", noMesin: u.noMesin || "" }))(a.unit || {}) } });
  };
  const fotoKeWO = async (a, id) => {
    const ids = ((a.estimasi || {}).foto || []);
    if (!ids.length) return;
    try {
      const snap = await KB.db().doc("wo/" + id).get(); const cur = (snap.data && snap.data()) || {};
      const foto = { masuk: [], proses: [], selesai: [], ...(cur.foto || {}) };
      foto.masuk = [...ids.map(f => ({ id: f, t: a.estimasi.t || Date.now(), uid: "pelanggan" })), ...(foto.masuk || [])];
      await KB.db().doc("wo/" + id).update({ foto });
    } catch (e) { console.warn("foto estimasi", e); }
  };
  const keData = a => KB.go("pelanggan", { tab: a.pelangganId && !a.kendaraanId ? "pelanggan" : "kendaraan", q: a.nopol });
  const waMsg = a => "Halo " + (a.nama || "") + ", nomor antrian " + a.kode + " (" + a.nopol + ") sudah dipanggil. Silakan menuju meja service advisor Bengkel Kilau Berlian.";
  const now = panggil[panggil.length - 1];

  return html`<div class="page">
    <div class="ph"><div><h1>Antrian hari ini</h1><p class="sub">Pelanggan mengambil nomor dengan scan QR di bengkel. Nomor mulai lagi dari A-001 setiap hari.</p></div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <a class="btn" href="img/poster-antrian.png" download="Poster-QR-Antrian-Kilau-Berlian.png"><${KB.Icon} n="qr"/> Unduh poster QR</a>
        <a class="btn" href=${url} target="_blank" rel="noopener" title="Halaman yang dibuka pelanggan saat scan QR">Lihat form antrian (QR)</a>
      </div></div>
    ${tutup && html`<div class="note bad">Antrian online sedang <b>ditutup</b>. Pelanggan yang scan QR diminta langsung ke meja service advisor.</div>`}
    <div class="g3 antri-kpi">
      <${KB.Kpi} l="Dipanggil" v=${now ? now.kode : "–"} s=${now ? now.nopol : "Belum ada"}/>
      <${KB.Kpi} l="Menunggu" v=${tunggu.length} s=${tunggu[0] ? "Berikut " + tunggu[0].kode : "Tidak ada"}/>
      <${KB.Kpi} l="Hari ini" v=${list.length} s=${list.filter(a => a.status === "dilayani").length + " jadi WO"}/>
    </div>
    ${s.canWrite && html`<div class="row" style="gap:8px;flex-wrap:wrap">
      <button class="btn pri" disabled=${!tunggu.length} onClick=${berikut}>Panggil berikutnya${tunggu[0] ? " (" + tunggu[0].kode + ")" : ""}</button>
      ${KB.isManajer() && html`<button class="btn" onClick=${() => setTutup(!tutup)}>${tutup ? "Buka antrian online" : "Tutup antrian online"}</button>`}
    </div>`}
    <${KB.Tabs} val=${tab} set=${setTab} tabs=${[["aktif", "Menunggu & dipanggil", tunggu.length + panggil.length], ["selesai", "Selesai / batal"], ["semua", "Semua hari ini"]]}/>
    <div class="stack">
      ${shown.length ? shown.map(a => html`<div key=${a.id} class="panel" style="padding:14px 16px">
        <div class="row" style="justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
          <div style="display:flex;gap:14px;align-items:center;min-width:0">
            <div class="mono" style="font-size:28px;font-weight:800;line-height:1">${a.kode}</div>
            <div style="min-width:0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><${KB.Nopol} v=${a.nopol}/><b>${a.nama}</b><${KB.Chip} c=${(ST[a.status] || ST.menunggu)[1]}>${(ST[a.status] || ST.menunggu)[0]}</${KB.Chip}>${a.pelangganId ? html`<${KB.Chip} c=${a.pelLama ? "steel" : "ok"}>${a.pelLama ? "Pelanggan lama" : "Pelanggan baru"}</${KB.Chip}>` : ""}</div>
              ${a.dibawaOrangLain && html`<div class="small" style="color:var(--warning-700)">Unit terdaftar atas nama <b>${a.pemilik || "pemilik lain"}</b>. Dibawa oleh ${a.nama}.</div>`}
              <div class="muted small">${[a.mobil, a.layanan, "ambil " + KB.jam(a.t) + (a.status === "menunggu" ? " · menunggu " + lama(a.t) : "")].filter(Boolean).join(" · ")}</div></div>
          </div>
          ${s.canWrite && html`<div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">
            ${a.status === "menunggu" && html`<button class="btn sm pri" onClick=${() => ubah(a, { status: "dipanggil", tPanggil: Date.now() }, "Panggil antrian")}>Panggil</button>`}
            ${a.status === "dipanggil" && html`<button class="btn sm pri" onClick=${() => bukaWO(a)}>Terima & buat WO</button>
              ${a.telp && html`<a class="btn sm steel" href=${KB.waLink(a.telp, waMsg(a))} target="_blank" rel="noopener"><${KB.Icon} n="wa"/> WA</a>`}
              <button class="btn sm" onClick=${() => ubah(a, { status: "menunggu", tPanggil: null }, "Kembalikan antrian")}>Kembalikan</button>`}
            ${a.pelangganId && html`<button class="btn sm" onClick=${() => keData(a)}>Data pelanggan</button>`}
            ${a.status === "dilayani" && a.woId && html`<button class="btn sm" onClick=${() => KB.go("wo", { id: a.woId })}>Buka ${a.woNo || "WO"}</button>`}
            ${(a.status === "menunggu" || a.status === "dipanggil") && html`<button class="btn sm ghost" style="color:var(--danger-600);margin-left:8px" title="Batalkan nomor antrian ini" onClick=${async () => { if (await KB.confirm("Batalkan " + a.kode + "?", a.nopol + " · " + a.nama + ". Pelanggan akan melihat antriannya dibatalkan.", "Batalkan", true)) ubah(a, { status: "batal" }, "Batal antrian"); }}>Batal</button>`}
          </div>`}
        </div>
        ${(a.keluhan || a.telp || a.alamat || a.unit || a.estimasi || a.tanpaStnk) && html`<div class="small" style="margin-top:8px">${a.telp && html`<span class="muted">HP </span><span class="mono">${a.telp}</span>`}${a.alamat && html`${a.telp ? " · " : ""}<span class="muted">Alamat: </span>${a.alamat}`}${a.unit && html`<div style="margin-top:4px"><${KB.Chip} c="ok">STNK difoto pelanggan</${KB.Chip}> ${[a.unit.tahun, a.unit.warna, a.unit.vin && "Rangka " + a.unit.vin, a.unit.noMesin && "Mesin " + a.unit.noMesin].filter(Boolean).join(" · ")}</div>`}${a.tanpaStnk && html`<div style="margin-top:4px"><${KB.Chip} c="warn">Mobil baru, STNK belum difoto</${KB.Chip}> minta STNK saat dipanggil</div>`}${a.kenalKtp && html`<div style="margin-top:4px"><${KB.Chip} c="steel">Dikenali dari KTP</${KB.Chip}></div>`}${a.estimasi && html`<div class="est-mandiri" style="margin-top:8px;padding:10px;border:1px solid var(--line);border-radius:10px">
              <div><${KB.Chip} c="warn">Estimasi mandiri</${KB.Chip}> <b>${KB.rp(a.estimasi.min)} – ${KB.rp(a.estimasi.max)}</b> <span class="muted">(${(a.estimasi.item || []).length} item, perkiraan AI dari foto pelanggan)</span></div>
              ${(a.estimasi.temuan || []).length > 0 && html`<div style="margin-top:4px">${a.estimasi.temuan.map(t => [t.panel, t.kerusakan, t.tingkat].filter(Boolean).join(" · ")).join("; ")}</div>`}
              <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">${(a.estimasi.foto || []).map(f => html`<a key=${f} href=${"/erp/foto/" + f} target="_blank" rel="noopener"><img src=${"/erp/foto/" + f} alt="Foto kerusakan dari pelanggan" style="width:64px;height:64px;object-fit:cover;border-radius:8px;display:block"/></a>`)}</div></div>`}${a.keluhan && html`${a.telp || a.alamat ? " · " : ""}<span class="muted">Keluhan: </span>${a.keluhan}`}</div>`}
      </div>`) : html`<${KB.Empty}>${list.length ? "Tidak ada antrian di daftar ini." : "Belum ada pelanggan yang mengambil nomor hari ini. Tempel poster QR di ruang tunggu atau dekat pintu masuk."}</${KB.Empty}>`}
    </div>
    ${wo && html`<${KB.NewWO} mode="masuk" awal=${wo.awal} onClose=${() => setWo(null)}
      onSaved=${(id, no) => { ubah(wo.a, { status: "dilayani", woId: id, woNo: no, tLayani: Date.now() }, "Antrian jadi WO"); fotoKeWO(wo.a, id); }}/>`}
  </div>`;
};
})();
