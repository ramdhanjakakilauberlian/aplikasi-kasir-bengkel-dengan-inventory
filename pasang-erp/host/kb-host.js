/*
 * Bridge between the ERP and the Laravel website it runs in.
 * The ERP talks to `window.claude.use(name)`; here that API is answered by the website's
 * own server (/erp/api), so data lives in the website database and the login is shared.
 */
(function () {
  "use strict";
  var H = window.KB_HOST;
  if (!H) return;

  var POLL_MS = 3000;
  var rev = -1;

  function ErpErr(msg, status) { var e = new Error(msg); e.status = status; return e; }

  async function post(url, body, isForm) {
    var opt = { method: "POST", credentials: "same-origin", headers: { "X-CSRF-TOKEN": H.csrf || "", "X-KB": "1", "Accept": "application/json", "X-Requested-With": "XMLHttpRequest" } };
    if (isForm === "raw") { opt.body = body; opt.headers["Content-Type"] = body.type || "application/octet-stream"; }
    else if (isForm) opt.body = body; else { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    var r;
    try { r = await fetch(url, opt); } catch (e) { throw ErpErr("Tidak tersambung ke server. Periksa internet lalu coba lagi.", 0); }
    if (r.status === 401 || r.status === 419) { location.reload(); throw ErpErr("Sesi login berakhir.", r.status); }
    var j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw ErpErr((j && (j.error || j.message)) || ("Server menolak permintaan (" + r.status + ")"), r.status);
    return j;
  }

  /* ---------- batched calls: everything asked in the same tick goes in one request ---------- */
  var queue = [], timer = null;
  function call(op) {
    return new Promise(function (resolve, reject) {
      queue.push({ op: op, resolve: resolve, reject: reject });
      if (!timer) timer = setTimeout(flush, 0);
    });
  }
  async function flush() {
    var batch = queue.splice(0, 200); timer = null;
    if (queue.length) timer = setTimeout(flush, 0);
    try {
      var j = await post(H.api, { ops: batch.map(function (b) { return b.op; }) });
      batch.forEach(function (b, i) { var x = j.r[i] || {}; x.error ? b.reject(ErpErr(x.error, x.status)) : b.resolve(x); });
      if (typeof j.rev === "number" && j.rev !== rev) { var first = rev === -1; rev = j.rev; if (!first) refreshSoon(); }
    } catch (e) { batch.forEach(function (b) { b.reject(e); }); }
  }
  function write(op) { return call(op).then(function (x) { refreshSoon(); return x; }); }

  /* ---------- snapshots shaped like the ones the ERP already expects ---------- */
  var META = { fromCache: false, hasPendingWrites: false };
  function clone(d) { return d === undefined ? undefined : JSON.parse(JSON.stringify(d)); }
  function docSnap(id, res) { return { id: id, exists: !!res.exists, data: function () { return res.exists ? clone(res.data) : undefined; }, metadata: META }; }
  function querySnap(res) {
    var docs = res.docs.map(function (d) { return docSnap(d.id, { exists: true, data: d.data }); });
    return { docs: docs, size: docs.length, empty: !docs.length, docChanges: function () { return []; }, forEach: function (f) { docs.forEach(f); }, metadata: META };
  }

  /* ---------- live listeners: re-read when the server's revision changes ---------- */
  var listeners = new Map(), nextL = 1;
  function listen(op, make, next, error) {
    var id = nextL++, l = { op: op, make: make, next: next, error: error, last: null, alive: true };
    listeners.set(id, l); run([l]);
    return function () { l.alive = false; listeners.delete(id); };
  }
  function run(list) {
    list.forEach(function (l) {
      call(l.op).then(function (res) {
        var s = JSON.stringify(res);
        if (!l.alive || s === l.last) return;
        l.last = s; l.next(l.make(res));
      }).catch(function (e) {
        if (!l.alive) return;
        if (l.last !== null) { console.warn("ERP: gagal menyegarkan data, dicoba lagi", e); return; } /* keep showing the last data */
        if (l.error) l.error(e); else console.error(e);
      });
    });
  }
  var soon = null;
  function refreshSoon() { if (soon) return; soon = setTimeout(function () { soon = null; run([...listeners.values()]); }, 60); }
  async function poll() {
    if (document.visibilityState === "visible" && listeners.size) {
      try { var x = await call({ op: "rev" }); if (x.rev !== rev) { rev = x.rev; refreshSoon(); } } catch (e) {}
    }
    setTimeout(poll, POLL_MS);
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") refreshSoon(); });
  setTimeout(poll, POLL_MS);

  /* ---------- db ---------- */
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function docRef(path) {
    var id = path.split("/").pop();
    return {
      id: id, path: path,
      get: function () { return call({ op: "get", path: path }).then(function (r) { return docSnap(id, r); }); },
      set: function (d) { return write({ op: "set", path: path, data: clone(d) }).then(function () {}); },
      update: function (d) { return write({ op: "update", path: path, data: clone(d) }).then(function () {}); },
      delete: function () { return write({ op: "delete", path: path }).then(function () {}); },
      acquire: function (o) { o = o || {}; return call({ op: "acquire", path: path, holder: String(o.holder || ""), ttl: o.ttlMs || 5000 }); },
      onSnapshot: function (next, error) { return listen({ op: "get", path: path }, function (r) { return docSnap(id, r); }, next, error); },
      collection: function (c) { return colRef(path + "/" + c); }
    };
  }
  function colRef(path, q) {
    q = q || { where: [], order: null, limit: null };
    var op = function () { return { op: "query", path: path, where: q.where, order: q.order, limit: q.limit }; };
    return {
      path: path,
      where: function (f, o, v) { return colRef(path, Object.assign({}, q, { where: q.where.concat([[f, o, v]]) })); },
      orderBy: function (f, d) { return colRef(path, Object.assign({}, q, { order: [f, d || "asc"] })); },
      limit: function (n) { return colRef(path, Object.assign({}, q, { limit: n })); },
      get: function () { return call(op()).then(querySnap); },
      onSnapshot: function (next, error) { return listen(op(), querySnap, next, error); },
      doc: function (id) { return docRef(path + "/" + (id || newId())); },
      add: function (d) { var r = docRef(path + "/" + newId()); return r.set(d).then(function () { return r; }); }
    };
  }
  var db = { doc: docRef, collection: function (p) { return colRef(p); } };

  /* ---------- user ---------- */
  var user = {
    me: async function () { return H.me; },
    canEdit: async function () { return !!H.manajer; },
    can: async function () { return true; },
    profiles: function (ids) { return post(H.api + "/profil", { ids: ids }); }
  };

  /* ---------- photos ---------- */
  var assets = {
    upload: async function (blob) {
      if (H.raw) return post(H.api + "/foto", blob, "raw"); /* Python server: the image bytes as the body */
      var f = new FormData(); f.append("file", blob, "foto." + ((blob.type || "image/jpeg").split("/")[1] || "jpg"));
      return post(H.api + "/foto", f, true);
    }
  };

  /* ---------- downloads ---------- */
  var downloads = {
    save: async function (o) {
      var blob = o.data instanceof Blob ? o.data : new Blob([o.data], { type: /\.csv$/i.test(o.filename) ? "text/csv;charset=utf-8" : /\.json$/i.test(o.filename) ? "application/json" : "text/plain;charset=utf-8" });
      var a = document.createElement("a"), u = URL.createObjectURL(blob);
      a.href = u; a.download = o.filename || "unduhan"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
    }
  };

  /* ---------- AI (only when the server has it switched on) ---------- */
  function b64(blob) {
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(",")[1]); }; r.onerror = rej; r.readAsDataURL(blob); });
  }
  async function ai(prompt, opt, json) {
    var imgs = [];
    for (var b of ((opt && opt.images) || []).slice(0, 5)) imgs.push({ type: b.type || "image/jpeg", data: await b64(b) });
    return post(H.api + "/ai", { prompt: prompt, images: imgs, json: !!json });
  }
  var sample = null;
  if (H.ai) {
    sample = async function (messages, opt) {
      var prompt = (messages || []).map(function (m) { return typeof m.content === "string" ? m.content : ""; }).join("\n\n");
      var r = await ai(prompt, opt, false);
      if (opt && opt.onText) opt.onText({ text: r.text });
      return { text: r.text };
    };
    sample.json = async function (prompt, opt) { return (await ai(prompt, opt, true)).json; };
    sample.limits = async function () { return { images: { maxCount: 5 } }; };
  }

  var caps = { db: db, user: user, assets: assets, sample: sample, downloads: downloads };
  window.claude = { use: async function (n) { return caps[n] || null; } };
})();
