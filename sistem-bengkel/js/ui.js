/* Shared UI components */
(function(){
"use strict";
const { html } = KB;
const { useState, useEffect, useRef, useMemo } = React;

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  wo: "M9 3h6l1 2h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3zM8 11h8M8 15h5",
  board: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z",
  car: "M5 16h14M3 16v-3l2-5a2 2 0 0 1 2-1h10a2 2 0 0 1 2 1l2 5v3M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  box: "M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10",
  tool: "M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-2-2z",
  money: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01",
  tax: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.3-1.3.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6 8.7 4 8.4 3 11l2 1v2l-2 1 1 3 2-.3 1.3 1.3-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.3-1.3 2 .3 1-3-2-1z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  plus: "M12 5v14M5 12h14",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  cam: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  wa: "M4 20l1.3-4A8 8 0 1 1 8 18.7zM9 9c0 3 3 6 6 6l1-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z",
  back: "M15 5l-7 7 7 7",
  cal: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3",
  print: "M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z",
  queue: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14.5a6 6 0 0 1 4 5.5",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2h-2",
  logout: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h11"
};
KB.Icon = ({ n, size }) => html`<svg viewBox="0 0 24 24" width=${size || 20} height=${size || 20} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICONS[n] || ""}/></svg>`;

KB.Modal = ({ title, sub, onClose, wide, children, foot }) => {
  const box = useRef(null);
  useEffect(() => {
    const f = e => { if (e.key !== "Escape" || !onClose || !box.current) return; if (box.current.querySelector("input:not([type=search]),textarea,select,canvas")) return; onClose(); };
    document.addEventListener("keydown", f); return () => document.removeEventListener("keydown", f);
  }, [onClose]);
  /* Clicking outside never closes a window, so nothing typed is lost. Close with × or the window's own buttons. */
  return html`<div class="ov">
    <div ref=${box} class=${"modal" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label=${title}>
      <div class="mh"><div><h2>${title}</h2>${sub && html`<div class="muted small" style="margin-top:4px">${sub}</div>`}</div>
        ${onClose && html`<button class="x" onClick=${onClose} aria-label="Tutup">×</button>`}</div>
      ${children}
      ${foot && html`<div class="foot">${foot}</div>`}
    </div></div>`;
};

KB.F = ({ l, children, cls, hint }) => html`<label class=${"f " + (cls || "")}>${l}${children}${hint && html`<span style="font-weight:400;font-size:12px">${hint}</span>`}</label>`;

/* Text input that keeps local text while typing, and reports a parsed number */
const NumInput = (parse, show) => ({ value, onChange, placeholder, disabled, id, style, autoFocus }) => {
  const [txt, setTxt] = useState(value || value === 0 ? show(value) : "");
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setTxt(value || value === 0 ? show(value) : ""); }, [value]);
  return html`<input id=${id} inputmode="decimal" class="num" style=${style} placeholder=${placeholder} disabled=${disabled} autoFocus=${autoFocus}
    value=${txt} onFocus=${() => focused.current = true}
    onBlur=${() => { focused.current = false; setTxt(value || value === 0 ? show(value) : ""); }}
    onChange=${e => { setTxt(e.target.value); onChange(parse(e.target.value)); }} />`;
};
KB.Money = NumInput(KB.int, KB.rpS);
KB.Qty = NumInput(KB.dec, KB.qty);

KB.Chip = ({ c, children }) => html`<span class=${"chip " + (c || "")}>${children}</span>`;
KB.StatusChip = ({ s }) => { const x = KB.st(s); return html`<span class=${"chip " + x.c}>${x.n}</span>`; };
KB.Empty = ({ children }) => html`<div class="empty">${children}</div>`;
KB.Kpi = ({ l, v, s, color }) => html`<div class="kpi"><div class="l">${l}</div><div class="v num" style=${color ? { color } : null}>${v}</div>${s && html`<div class="s">${s}</div>`}</div>`;
KB.Tabs = ({ tabs, val, set }) => html`<div class="tabs" role="tablist">${tabs.map(([k, l, badge]) => html`<button key=${k} role="tab" aria-selected=${val === k} onClick=${() => set(k)}>${l}${badge ? html` <span class="badge">${badge}</span>` : ""}</button>`)}</div>`;
KB.Seg = ({ opts, val, set }) => html`<div class="seg">${opts.map(([k, l]) => html`<button key=${k} type="button" aria-pressed=${val === k} onClick=${() => set(k)}>${l}</button>`)}</div>`;
KB.Rank = ({ items, fmt, empty }) => {
  if (!items.length) return html`<${KB.Empty}>${empty || "Belum ada data."}</${KB.Empty}>`;
  const max = Math.max(...items.map(i => i[1]), 0);
  return html`<div class="rank">${items.map(([k, v, sub]) => html`<div class="it" key=${k}><span>${k}${sub ? html` <span class="muted small">${sub}</span>` : ""}</span><span class="num">${fmt ? fmt(v) : v}</span><div class="track"><div class="fill" style=${{ width: (max ? Math.max(2, v / max * 100) : 0) + "%" }}></div></div></div>`)}</div>`;
};
KB.Nopol = ({ v }) => v ? html`<span class="nopol">${v}</span>` : null;

KB.ConfirmHost = () => {
  const s = KB.useStore(); const c = s.confirm; if (!c) return null;
  const done = v => { KB.set({ confirm: null }); c.resolve(v); };
  return html`<${KB.Modal} title=${c.title} onClose=${() => done(false)} foot=${html`<button class="btn" onClick=${() => done(false)}>Batal</button><button class=${"btn " + (c.danger ? "danger" : "pri")} autoFocus onClick=${() => done(true)}>${c.yes}</button>`}><p>${c.msg}</p></${KB.Modal}>`;
};
KB.ToastHost = () => { const s = KB.useStore(); return s.toast ? html`<div class="toast" role="status">${s.toast}</div>` : null; };

/* Busy button: disables itself while the async handler runs */
KB.Btn = ({ onClick, cls, children, disabled, title }) => {
  const [busy, setBusy] = useState(false);
  return html`<button class=${"btn " + (cls || "")} title=${title} disabled=${disabled || busy} onClick=${async e => { if (busy) return; setBusy(true); try { await onClick(e); } catch (err) { KB.err(err); } finally { setBusy(false); } }}>${busy ? "Memproses…" : children}</button>`;
};

/* Document preview (estimate / invoice / receipt text) */
KB.DocModal = ({ title, text, filename, telp, onClose, make, autoPrint }) => {
  const [cetak, setCetak] = useState(false); const [wa, setWa] = useState(false);
  return html`<${KB.Modal} title=${title} onClose=${onClose} foot=${html`
  ${make && html`<button class=${"btn " + (autoPrint ? "red" : "")} style="margin-right:auto" onClick=${() => setCetak(true)}><${KB.Icon} n="print"/> Cetak struk</button>`}
  <button class="btn" onClick=${() => KB.saveFile(filename, text)}>Unduh .txt</button>
  <button class="btn" onClick=${() => KB.copy(text)}>Salin teks</button>
  ${make && html`<button class="btn wa" onClick=${() => setWa(true)}><${KB.Icon} n="wa"/> Kirim WhatsApp</button>`}
  <button class="btn pri" onClick=${onClose}>Selesai</button>`}>
  <div class="docwrap"><img class="mark" src="img/logo-v2.png" alt="Logo Kilau Berlian"/><pre class="doc">${text}</pre></div>
  <p class="muted small">Kirim WhatsApp mengirim struk ini sebagai gambar, persis seperti hasil cetaknya.</p>
  ${cetak && html`<${KB.ThermalModal} title=${title} make=${make} filename=${filename.replace(/\.txt$/, "")} onClose=${() => setCetak(false)}/>`}
  ${wa && html`<${KB.StrukWA} title=${title} make=${make} filename=${filename.replace(/\.txt$/, "")} telp=${telp} caption=${KB.get().cfg.nama ? title + " – " + KB.get().cfg.nama : title} onClose=${() => setWa(false)}/>`}
</${KB.Modal}>`;
};

/* ---------- Thermal (Bluetooth) receipt printing ----------
   The page cannot reach Bluetooth itself, so it renders the receipt as a black-and-white image
   at the printer's exact dot width (58mm = 384 dots, 80mm = 576 dots). A thermal-printer app on the
   phone (for example RawBT) prints that image over Bluetooth. */
KB.KERTAS = { "58": { cols: 32, px: 384, n: "58 mm" }, "80": { cols: 48, px: 576, n: "80 mm" } };
KB.kertas = () => { try { const v = localStorage.getItem("kb-kertas"); if (KB.KERTAS[v]) return v; } catch (e) {} return "58"; };
let logoImg = null;
const loadLogo = () => logoImg || (logoImg = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = "img/logo-v2.png"; }));
KB.renderStruk = async (text, kertas) => {
  const k = KB.KERTAS[kertas], W = k.px, pad = 8;
  const fs = Math.floor((W - pad * 2) / (k.cols * 0.6) * 10) / 10, lh = Math.round(fs * 1.32);
  try { await document.fonts.load("600 " + fs + "px 'JetBrains Mono'"); await document.fonts.load("800 " + fs + "px 'JetBrains Mono'"); } catch (e) {}
  const logo = await loadLogo();
  const lines = text.split("\n");
  const logoH = logo ? Math.round(W * 0.34) : 0;
  const H = pad + (logo ? logoH + 10 : 0) + lines.length * lh + 48;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
  let y = pad;
  if (logo) {
    const lx = (W - logoH) / 2;
    g.drawImage(logo, lx, y, logoH, logoH);
    /* thin outline so the badge's white border stays visible on white paper */
    g.beginPath(); g.arc(lx + logoH / 2, y + logoH / 2, logoH / 2 - 1, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = "#000"; g.stroke();
    y += logoH + 10;
  }
  g.fillStyle = "#000"; g.textBaseline = "top";
  const font = w => w + " " + fs + "px 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";
  lines.forEach((ln, i) => {
    const bold = i === 0 || /TOTAL|KWITANSI|INVOICE|ESTIMASI|Diterima|Sisa tagihan|LUNAS/.test(ln);
    g.font = font(bold ? "800" : "600");
    g.fillText(ln, pad, y); y += lh;
  });
  /* pure black & white so the print head gives crisp dots */
  const d = g.getImageData(0, 0, W, H), a = d.data;
  for (let i = 0; i < a.length; i += 4) { const red = a[i] > 150 && a[i + 1] < 120 && a[i + 2] < 120; /* the logo's red N prints white on the black badge */ const v = red ? 255 : (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) < 150 ? 0 : 255; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  return c;
};
KB.ThermalModal = ({ title, make, filename, onClose }) => {
  const [kertas, setKertas] = useState(KB.kertas());
  const [url, setUrl] = useState(null); const canvas = useRef(null);
  const text = make(KB.KERTAS[kertas].cols);
  useEffect(() => { let off = false; KB.renderStruk(text, kertas).then(c => { if (off) return; canvas.current = c; setUrl(c.toDataURL("image/png")); }); return () => { off = true; }; }, [text, kertas]);
  const pilih = v => { setKertas(v); setUrl(null); try { localStorage.setItem("kb-kertas", v); } catch (e) {} };
  const simpanGambar = () => new Promise(res => canvas.current.toBlob(async b => { await KB.saveFile(filename + "-" + kertas + "mm.png", b); res(); }, "image/png"));
  return html`<${KB.Modal} title=${"Cetak " + title} sub="Printer thermal Bluetooth" onClose=${onClose}
    foot=${html`<button class="btn" onClick=${() => KB.saveFile(filename + "-" + kertas + "mm.txt", text)}>Simpan teks (.txt)</button><button class="btn" onClick=${onClose}>Tutup</button><${KB.Btn} cls="red" disabled=${!url} onClick=${simpanGambar}><${KB.Icon} n="print"/> Simpan struk untuk dicetak</${KB.Btn}>`}>
    <div class="row" style="align-items:center;justify-content:space-between"><span class="small" style="font-weight:600">Lebar kertas printer</span>
      <${KB.Seg} val=${kertas} set=${pilih} opts=${Object.entries(KB.KERTAS).map(([k2, v]) => [k2, v.n])}/></div>
    <div style="background:var(--surface-alt);border-radius:var(--radius-md);padding:16px;display:grid;place-items:center;max-height:46vh;overflow:auto">
      ${url ? html`<img src=${url} alt=${"Pratinjau struk " + title} style=${{ width: (kertas === "58" ? 240 : 300) + "px", maxWidth: "100%", background: "#fff", boxShadow: "var(--shadow-md)" }}/>` : html`<span class="muted small">Menyiapkan struk…</span>`}
    </div>
    <div class="note"><b>Cara mencetak:</b>
      <ol style="margin:6px 0 0;padding-left:20px">
        <li>Sekali saja: pasangkan printer di menu Bluetooth HP, lalu pasang aplikasi printer thermal (misalnya <b>RawBT</b> di Android) dan pilih printernya di aplikasi itu.</li>
        <li>Tekan <b>Simpan struk untuk dicetak</b>. File gambar struk tersimpan di folder Unduhan.</li>
        <li>Buka file itu dari notifikasi unduhan atau folder Unduhan, pilih <b>Bagikan / Buka dengan</b> → aplikasi printer, lalu tekan Cetak.</li>
      </ol></div>
  </${KB.Modal}>`;
};

/* ---------- Send a receipt to WhatsApp as an IMAGE ----------
   wa.me links can only carry text, so the receipt image goes through the phone's share sheet
   (Bagikan → WhatsApp). Where sharing files is not available (most computers) the image is copied
   or saved, the chat is opened, and the user pastes / attaches it. */
KB.bisaShareFile = () => { try { return !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "a.png", { type: "image/png" })] })); } catch (e) { return false; } };
KB.StrukWA = ({ title, make, filename, telp: telp0, caption, top, onTelp, onSent, sentLabel, onClose, sub }) => {
  const [kertas, setKertas] = useState(KB.kertas());
  const [url, setUrl] = useState(null); const blob = useRef(null);
  const [telp, setTelp] = useState(telp0 || "");
  const [dibuka, setDibuka] = useState(false);
  const share = KB.bisaShareFile();
  const text = make(KB.KERTAS[kertas].cols);
  useEffect(() => { let off = false; setUrl(null); blob.current = null;
    KB.renderStruk(text, kertas).then(c => { if (off) return; setUrl(c.toDataURL("image/png")); c.toBlob(b => { if (!off) blob.current = b; }, "image/png"); });
    return () => { off = true; }; }, [text, kertas]);
  useEffect(() => setTelp(telp0 || ""), [telp0]);
  const pilih = v => { setKertas(v); try { localStorage.setItem("kb-kertas", v); } catch (e) {} };
  const nama = filename + ".png";
  const digit = telp.replace(/\D/g, ""), valid = digit.length >= 9;
  const tandai = () => { setDibuka(true); if (onTelp && valid) onTelp(telp.trim()); };
  const bagikan = async () => {
    if (!blob.current) return KB.toast("Gambar struk masih disiapkan");
    const f = new File([blob.current], nama, { type: "image/png" });
    try { await navigator.share({ files: [f], text: caption || title }); tandai(); }
    catch (e) { if (e && e.name === "AbortError") return; KB.toast("Berbagi gambar tidak bisa di sini. Pakai Salin gambar atau Simpan gambar."); }
  };
  const salin = async () => {
    if (!blob.current) return KB.toast("Gambar struk masih disiapkan");
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob.current })]); KB.toast("Gambar struk disalin. Tempel (Ctrl+V) di chat WhatsApp."); return true; }
    catch (e) { KB.toast("Tidak bisa menyalin gambar di sini. Pakai Simpan gambar."); return false; }
  };
  const simpan = async () => { if (!blob.current) return KB.toast("Gambar struk masih disiapkan"); await KB.saveFile(nama, blob.current); };
  const bukaChat = e => { if (!valid) { e.preventDefault(); KB.toast("Isi nomor WhatsApp dulu"); return; } tandai(); };
  const foot = dibuka && onSent
    ? html`<span class="muted small" style="margin-right:auto;align-self:center">Gambar sudah terkirim di WhatsApp?</span><button class="btn" onClick=${() => setDibuka(false)}>Belum, kembali</button><${KB.Btn} cls="pri" onClick=${onSent}>${sentLabel || "Sudah terkirim"}</${KB.Btn}>`
    : html`<button class="btn" onClick=${onClose}>${dibuka ? "Selesai" : "Batal"}</button>`;
  return html`<${KB.Modal} wide title=${"Kirim " + title + " via WhatsApp"} sub=${sub || "Dikirim sebagai gambar struk"} onClose=${onClose} foot=${foot}>
    ${top}
    <div class="g2">
      <div class="stack" style="display:grid;gap:12px;align-content:start">
        <div class="row" style="align-items:center;justify-content:space-between"><span class="small" style="font-weight:600">Ukuran struk</span>
          <${KB.Seg} val=${kertas} set=${pilih} opts=${Object.entries(KB.KERTAS).map(([k2, v]) => [k2, v.n])}/></div>
        <${KB.F} l="Nomor WhatsApp tujuan" hint=${valid ? "" : "Isi nomor untuk membuka chat langsung"}><input inputmode="tel" value=${telp} onChange=${e => setTelp(e.target.value)} placeholder="0812…"/></${KB.F}>
        ${share && html`<div style="display:grid;gap:6px"><${KB.Btn} cls="wa lg" disabled=${!url} onClick=${bagikan}><${KB.Icon} n="wa"/> Kirim gambar ke WhatsApp</${KB.Btn}>
          <span class="muted small">Pilih <b>WhatsApp</b>, lalu chat ${telp ? "nomor " + telp : "pelanggan"}, dan tekan Kirim.</span></div>`}
        <div class="note"><b>${share ? "Cara lain" : "Cara kirim"}:</b>
          <ol style="margin:6px 0 0;padding-left:20px">
            <li><b>Salin gambar</b> (atau <b>Simpan gambar</b> bila tidak bisa disalin).</li>
            <li><b>Buka chat WhatsApp</b> nomor tujuan.</li>
            <li>Tempel gambar dengan Ctrl+V (atau lampirkan file yang disimpan lewat ikon 📎), lalu tekan Kirim.</li>
          </ol>
          <div class="row" style="margin-top:10px;gap:8px;flex-wrap:wrap">
            <${KB.Btn} cls="sm" disabled=${!url} onClick=${salin}>Salin gambar</${KB.Btn}>
            <${KB.Btn} cls="sm" disabled=${!url} onClick=${simpan}>Simpan gambar</${KB.Btn}>
            <a class=${"btn sm wa" + (valid ? "" : " disabled")} aria-disabled=${!valid} href=${valid ? KB.waLink(telp, caption || title) : null} target="_blank" rel="noopener" onClick=${bukaChat}><${KB.Icon} n="wa"/> Buka chat WhatsApp</a>
          </div></div>
        ${dibuka && onSent && html`<div class="note ok">Setelah gambar terkirim di WhatsApp, kembali ke sini dan tekan <b>${sentLabel || "Sudah terkirim"}</b>.</div>`}
      </div>
      <div style="background:var(--surface-alt);border-radius:var(--radius-md);padding:16px;display:grid;place-items:center;max-height:60vh;overflow:auto">
        ${url ? html`<img src=${url} alt=${"Gambar " + title} style=${{ width: (kertas === "58" ? 240 : 300) + "px", maxWidth: "100%", background: "#fff", boxShadow: "var(--shadow-md)" }}/>` : html`<span class="muted small">Menyiapkan gambar…</span>`}
      </div>
    </div>
  </${KB.Modal}>`;
};

/* ---------- Barcode / part-number scanning ----------
   Three ways in: the phone camera live (where the page may use it), a photo of the label, or a
   handheld USB/Bluetooth scanner, which types the code into the focused field and presses Enter.
   Decoding uses the browser's BarcodeDetector when it has one, otherwise ZXing loaded on demand. */
let zx = null;
const loadZX = () => zx || (zx = new Promise((res, rej) => { if (window.ZXing) return res(window.ZXing); const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js"; sc.onload = () => res(window.ZXing); sc.onerror = () => { zx = null; rej(new Error("Pembaca barcode gagal dimuat")); }; document.head.appendChild(sc); }));
let bd = undefined;
const detector = async () => {
  if (bd !== undefined) return bd;
  bd = null;
  try { if ("BarcodeDetector" in window) { const f = await window.BarcodeDetector.getSupportedFormats(); if (f && f.length) bd = new window.BarcodeDetector({ formats: f }); } } catch (e) {}
  return bd;
};
/* src: canvas, image or video element. Returns the code text or null. */
KB.bacaBarcode = async (src, canvas) => {
  const d = await detector();
  if (d) { try { const r = await d.detect(src); if (r && r.length) return r[0].rawValue; } catch (e) {} }
  const Z = await loadZX();
  let c = canvas;
  if (!(src instanceof HTMLCanvasElement)) {
    const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height; if (!w) return null;
    const k = Math.min(1, 1280 / Math.max(w, h)); c = c || document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d", { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
  } else c = src;
  const hints = new Map([[Z.DecodeHintType.TRY_HARDER, true]]);
  const r = new Z.MultiFormatReader(); r.setHints(hints);
  try { return r.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText(); }
  catch (e) { return null; }
};
KB.Scanner = ({ title, onCode, onClose }) => {
  const [mode, setMode] = useState(null); /* null | live | busy */
  const [msg, setMsg] = useState("");
  const [ketik, setKetik] = useState("");
  const video = useRef(null), stream = useRef(null), on = useRef(true), file = useRef(null);
  const stop = () => { on.current = false; if (stream.current) stream.current.getTracks().forEach(t => t.stop()); stream.current = null; };
  useEffect(() => () => stop(), []);
  const dapat = code => { const v = String(code || "").trim(); if (!v) return; stop(); onCode(v); };
  const kamera = async () => {
    setMsg("");
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      stream.current = st; on.current = true; setMode("live");
      await KB.sleep(50); const v = video.current; if (!v) return stop(); v.srcObject = st; await v.play();
      const c = document.createElement("canvas");
      const loop = async () => { if (!on.current) return; const code = await KB.bacaBarcode(v, c).catch(() => null); if (code) return dapat(code); setTimeout(loop, 250); };
      loop();
    } catch (e) {
      stop(); setMode(null);
      setMsg(e && e.name === "NotFoundError" ? "Kamera tidak ditemukan di perangkat ini." : "Kamera langsung tidak bisa dipakai di sini. Pakai Foto barcode, atau alat scanner.");
    }
  };
  const foto = async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
    setMode("busy"); setMsg("");
    try {
      const url = URL.createObjectURL(f); const img = new Image(); await new Promise((r, j) => { img.onload = r; img.onerror = j; img.src = url; });
      const code = await KB.bacaBarcode(img); URL.revokeObjectURL(url);
      if (code) return dapat(code);
      setMsg("Barcode tidak terbaca. Foto lebih dekat, lurus, dan terang, lalu coba lagi."); setMode(null);
    } catch (err) { setMsg(err.message || "Gagal membaca foto"); setMode(null); }
  };
  return html`<${KB.Modal} title=${title || "Scan part number"} sub="Arahkan kamera ke barcode atau QR pada label/kemasan" onClose=${() => { stop(); onClose(); }}
    foot=${html`<button class="btn" onClick=${() => { stop(); onClose(); }}>Batal</button>`}>
    ${mode === "live" ? html`<div style="position:relative;border-radius:var(--radius-md);overflow:hidden;background:#000">
        <video ref=${video} playsInline muted style="width:100%;max-height:50vh;display:block;object-fit:cover"></video>
        <div style="position:absolute;left:10%;right:10%;top:42%;height:16%;border:2px solid #E0312F;border-radius:8px;box-shadow:0 0 0 9999px rgba(0,0,0,.25)"></div>
        <span class="chip" style="position:absolute;left:10px;top:10px;background:#E0312F;color:#fff">● Kamera aktif</span></div>
        <button class="btn" onClick=${() => { stop(); setMode(null); }}>Matikan kamera</button>`
      : html`<div class="row" style="gap:8px;flex-wrap:wrap">
        ${navigator.mediaDevices && navigator.mediaDevices.getUserMedia && html`<button class="btn pri lg" onClick=${kamera}><${KB.Icon} n="cam"/> Scan dengan kamera</button>`}
        <button class="btn lg" disabled=${mode === "busy"} onClick=${() => file.current.click()}>${mode === "busy" ? "Membaca foto…" : "Foto barcode"}</button>
        <input ref=${file} type="file" accept="image/*" capture="environment" style="display:none" onChange=${foto}/></div>`}
    ${msg && html`<div class="note warn">${msg}</div>`}
    <form onSubmit=${e => { e.preventDefault(); dapat(ketik); }}>
      <${KB.F} l="Pakai alat scanner (USB/Bluetooth) atau ketik" hint="Klik kotak ini lalu tembak barcode dengan alat scanner; kode masuk otomatis."><div class="row" style="gap:8px"><input class="mono" style="flex:1" autoFocus value=${ketik} onChange=${e => setKetik(e.target.value)} placeholder="Part number"/><button class="btn" type="submit" disabled=${!ketik.trim()}>Pakai</button></div></${KB.F}>
    </form>
  </${KB.Modal}>`;
};

/* Photo grid with upload & lightbox */
KB.Photos = ({ items, onAdd, onRemove, canAdd, label }) => {
  const [view, setView] = useState(null);
  const [busy, setBusy] = useState(false);
  const inp = useRef();
  const pick = async e => {
    const files = Array.from(e.target.files || []); e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    try { const ids = []; for (const f of files) { const b = await KB.resizeImage(f); ids.push(await KB.upload(b)); } await onAdd(ids); KB.toast(ids.length + " foto tersimpan"); }
    catch (err) { KB.err(err); } finally { setBusy(false); }
  };
  return html`<div class="photos">
    ${(items || []).map((p, i) => html`<figure key=${p.id}><img src=${KB.blobUrl(p.id)} alt=${label + " " + (i + 1)} loading="lazy" onClick=${() => setView(p)}/>
      <figcaption>${p.ket || KB.tglJam(p.t)}</figcaption></figure>`)}
    ${canAdd && html`<div class="upl" role="button" tabIndex="0" onClick=${() => !busy && inp.current.click()} onKeyDown=${e => e.key === "Enter" && inp.current.click()}>
      ${busy ? "Mengunggah…" : html`<span><${KB.Icon} n="cam" size="26"/><br/>Tambah foto</span>`}
      <input ref=${inp} type="file" accept="image/*" multiple hidden onChange=${pick}/></div>`}
    ${view && html`<${KB.Modal} title=${label} wide onClose=${() => setView(null)} foot=${html`
      ${onRemove && html`<button class="btn danger" onClick=${async () => { if (await KB.confirm("Hapus foto?", "Foto dilepas dari work order ini.", "Hapus", true)) { await onRemove(view); setView(null); } }}>Hapus foto</button>`}
      <button class="btn pri" onClick=${() => setView(null)}>Tutup</button>`}>
      <img src=${KB.blobUrl(view.id)} alt=${label} style=${{ width: "100%", borderRadius: "8px" }}/>
      <div class="muted small">${KB.tglJam(view.t)}${view.ket ? " · " + view.ket : ""}</div></${KB.Modal}>`}
  </div>`;
};

/* Signature pad */
KB.SignPad = ({ onReady }) => {
  const ref = useRef(); const drawn = useRef(false);
  useEffect(() => {
    const c = ref.current, ctx = c.getContext("2d");
    const fit = () => { const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2; ctx.scale(2, 2); ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.strokeStyle = "#111"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, r.width, r.height); };
    fit();
    let down = false;
    const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const dn = e => { down = true; c.setPointerCapture(e.pointerId); const [x, y] = pos(e); ctx.beginPath(); ctx.moveTo(x, y); };
    const mv = e => { if (!down) return; const [x, y] = pos(e); ctx.lineTo(x, y); ctx.stroke(); drawn.current = true; };
    const up = () => { down = false; };
    c.addEventListener("pointerdown", dn); c.addEventListener("pointermove", mv); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
    onReady({ clear: () => { drawn.current = false; fit(); }, blob: () => new Promise(r => drawn.current ? c.toBlob(r, "image/png") : r(null)) });
    return () => { c.removeEventListener("pointerdown", dn); c.removeEventListener("pointermove", mv); c.removeEventListener("pointerup", up); };
  }, []);
  return html`<canvas ref=${ref} class="sig" aria-label="Area tanda tangan"></canvas>`;
};

/* Searchable picker for parts / services */
KB.ItemPicker = ({ mode, onPick, onClose, onNew }) => {
  const s = KB.useStore(); const [q, setQ] = useState("");
  const list = mode === "part"
    ? s.barang.filter(b => KB.match(b, q, ["nama", "kode", "partNo", "kategori", "merkCocok"])).sort((a, b) => a.nama.localeCompare(b.nama, "id")).slice(0, 60)
    : s.jasa.filter(j => KB.match(j, q, ["kode", "nama", "kategori", "panel", "lingkup"])).sort((a, b) => (a.kategori || "").localeCompare(b.kategori || "") || (a.kode || "~").localeCompare(b.kode || "~", "id", { numeric: true }) || a.nama.localeCompare(b.nama, "id")).slice(0, 150);
  return html`<${KB.Modal} title=${mode === "part" ? "Pilih sparepart / bahan" : "Pilih jasa"} onClose=${onClose}>
    <input autoFocus type="search" placeholder="Ketik untuk mencari…" value=${q} onChange=${e => setQ(e.target.value)}/>
    <div style="max-height:55vh;overflow-y:auto;border-top:1px solid var(--line)">
      ${list.length ? list.map(x => html`<button key=${x.id} class="wocard" style="border:0;border-bottom:1px solid var(--line);border-radius:0" onClick=${() => onPick(x)}>
        <span><b>${x.nama}</b><br/><span class="muted small">${mode === "part" ? html`${x.kode} · ${x.gudang || "Gudang utama"} ${x.rak ? "rak " + x.rak : ""} · ` : html`${x.kode ? x.kode + " · " : ""}${x.kategori || ""}${x.jam ? " · " + KB.qty(x.jam) + " jam" : ""}${x.lingkup ? html`<br/>${x.lingkup}` : ""}`}
          ${mode === "part" && html`<${KB.Chip} c=${(x.stok || 0) <= 0 ? "bad" : (x.stok || 0) <= (x.stokMin || 0) ? "warn" : "ok"}>stok ${KB.qty(x.stok)} ${x.satuan || ""}</${KB.Chip}>`}</span></span>
        <span class="num"><b>${KB.rp(mode === "part" ? x.hargaJual : x.harga)}</b></span></button>`)
        : html`<${KB.Empty}>${q ? "“" + q + "” belum ada di " + (mode === "part" ? "inventori." : "katalog jasa.") : "Belum ada data."}</${KB.Empty}>`}
    </div>
    ${onNew && html`<div class="row" style="justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding-top:12px">
      <span class="muted small">${mode === "part" ? "Barang tidak ada di stok (part titipan, beli langsung)?" : "Pekerjaan belum ada di katalog?"}</span>
      <button class="btn pri" onClick=${() => onNew(q)}>${mode === "part" ? "+ Barang di luar stok" : "+ Pekerjaan baru"}${q ? html` “${q}”` : ""}</button></div>`}
  </${KB.Modal}>`;
};

/* Add work or goods that are not in the catalog yet */
KB.ManualItem = ({ jenis: j0, nama: n0, onAdd, onClose }) => {
  const s = KB.useStore(); const mgr = KB.isManajer() && s.canWrite;
  const [jenis, setJenis] = useState(j0 || "jasa");
  const [f, setF] = useState({ nama: n0 || "", kategori: "Mesin", jam: 1, harga: 0, qty: 1, simpan: mgr });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const go = async () => {
    const nama = f.nama.trim(); if (!nama) return KB.toast("Isi nama " + (jenis === "jasa" ? "pekerjaan" : "barang"));
    if (!f.harga) return KB.toast("Isi harganya");
    let refId = "";
    if (jenis === "jasa" && f.simpan && mgr) {
      if (s.jasa.some(x => x.nama.toLowerCase() === nama.toLowerCase())) return KB.toast("“" + nama + "” sudah ada di katalog. Pilih dari daftar jasa.");
      refId = KB.uid();
      await KB.db().doc("jasa/" + refId).set({ nama, kategori: f.kategori, panel: "", jam: f.jam, harga: f.harga, contoh: false });
      KB.audit("Tambah jasa dari estimasi", nama, KB.rp(f.harga));
      KB.toast("“" + nama + "” ditambahkan ke Katalog Jasa");
    }
    onAdd(jenis === "jasa"
      ? { tipe: "jasa", refId, nama, qty: f.qty || 1, harga: f.harga, jam: f.jam, kategori: f.kategori, baru: !refId }
      : { tipe: "manual", refId: "", nama, qty: f.qty || 1, harga: f.harga, jam: 0 });
  };
  return html`<${KB.Modal} title="Tambah item di luar katalog" onClose=${onClose}
    foot=${html`<button class="btn" onClick=${onClose}>Batal</button><${KB.Btn} cls="pri" onClick=${go}>Tambahkan ke estimasi</${KB.Btn}>`}>
    <${KB.Seg} val=${jenis} set=${setJenis} opts=${[["jasa", "Pekerjaan / jasa"], ["manual", "Barang di luar stok"]]}/>
    <p class="muted small">${jenis === "jasa" ? "Contoh: Overhaul CVT matic, Las knalpot, Bubut tromol." : "Contoh: part titipan pelanggan, part yang dibeli langsung di toko. Tidak memotong stok gudang."}</p>
    <div class="g2">
      <${KB.F} l=${jenis === "jasa" ? "Nama pekerjaan" : "Nama barang"} cls="span2"><input autoFocus value=${f.nama} onChange=${e => set("nama", e.target.value)}/></${KB.F}>
      ${jenis === "jasa" && html`<${KB.F} l="Kategori"><select value=${f.kategori} onChange=${e => set("kategori", e.target.value)}>${KB.jasaKats().map(x => html`<option key=${x}>${x}</option>`)}</select></${KB.F}>
        <${KB.F} l="Perkiraan jam kerja"><${KB.Qty} value=${f.jam} onChange=${v => set("jam", v)}/></${KB.F}>`}
      <${KB.F} l=${jenis === "jasa" ? "Tarif (Rp)" : "Harga jual (Rp)"}><${KB.Money} value=${f.harga} onChange=${v => set("harga", v)}/></${KB.F}>
      <${KB.F} l="Jumlah"><${KB.Qty} value=${f.qty} onChange=${v => set("qty", v)}/></${KB.F}>
    </div>
    ${jenis === "jasa" && (mgr
      ? html`<label class="ck"><input type="checkbox" checked=${f.simpan} onChange=${e => set("simpan", e.target.checked)}/>Simpan juga ke Katalog Jasa supaya bisa dipilih di estimasi berikutnya</label>`
      : html`<div class="note">Pekerjaan ini dipakai di estimasi ini saja. Minta manajer menambahkannya ke Katalog Jasa bila akan sering dipakai.</div>`)}
  </${KB.Modal}>`;
};

/* Period selector used by reports */
KB.usePeriod = (init = "bulan") => {
  const [p, setP] = useState(init); const [f, setF] = useState(KB.ymd(Date.now())); const [t, setT] = useState(KB.ymd(Date.now()));
  const range = useMemo(() => {
    const now = Date.now(), today = KB.sod(now);
    if (p === "hari") return [today, today + KB.DAY];
    if (p === "7") return [today - 6 * KB.DAY, today + KB.DAY];
    if (p === "bulan") return [KB.monthStart(now), today + KB.DAY];
    if (p === "bulanlalu") return [KB.monthStart(now, -1), KB.monthStart(now)];
    if (p === "tahun") return [new Date(new Date().getFullYear(), 0, 1).getTime(), today + KB.DAY];
    const a = KB.parseDate(f), b = KB.parseDate(t); return a && b && b >= a ? [a, b + KB.DAY] : [today, today + KB.DAY];
  }, [p, f, t]);
  const ui = html`<div class="row">
    <${KB.F} l="Periode"><select value=${p} onChange=${e => setP(e.target.value)}>
      <option value="hari">Hari ini</option><option value="7">7 hari terakhir</option><option value="bulan">Bulan ini</option>
      <option value="bulanlalu">Bulan lalu</option><option value="tahun">Tahun ini</option><option value="custom">Pilih tanggal…</option></select></${KB.F}>
    ${p === "custom" && html`<${KB.F} l="Dari"><input type="date" value=${f} onChange=${e => setF(e.target.value)}/></${KB.F}><${KB.F} l="Sampai"><input type="date" value=${t} onChange=${e => setT(e.target.value)}/></${KB.F}>`}
  </div>`;
  return [range, ui, p];
};
})();
