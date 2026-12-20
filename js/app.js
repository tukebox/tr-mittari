(function () {
  "use strict";

  const STORE_KEY = "tr-mittari:lomake:v1";
  const SITES_KEY = "tr-mittari:kohteet:v1";
  const HINT_KEY = "tr-mittari:vihje-nahty";
  const LONG_PRESS_MS = 550;
  const MOVE_TOLERANCE = 10;
  const MAX_CUSTOM = window.TR_CUSTOM_ROWS.length;

  const $ = (id) => document.getElementById(id);
  const ITEMS = window.TR_ITEMS;

  // ---------- Tila ----------
  function todayISO() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function emptyState() {
    const items = {};
    ITEMS.forEach((it) => { if (it.id) items[it.id] = { ok: 0, ei: 0, note: "" }; });
    return { pvm: todayISO(), kohde: "", osallistujat: "", items, custom: [] };
  }

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (!s || !s.items) return emptyState();
      const base = emptyState();
      for (const id in base.items) Object.assign(base.items[id], s.items[id] || {});
      base.pvm = s.pvm || base.pvm;
      base.kohde = s.kohde || "";
      base.osallistujat = s.osallistujat || "";
      base.custom = Array.isArray(s.custom) ? s.custom.slice(0, MAX_CUSTOM) : [];
      return base;
    } catch (e) {
      return emptyState();
    }
  }

  let state = loadState();
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* täysi / estetty */ }
    }, 150);
  }

  function entry(key) {
    // key: numero (vakiokohde) tai "c0"/"c1" (muu kohde)
    if (typeof key === "string" && key[0] === "c") return state.custom[Number(key.slice(1))];
    return state.items[key];
  }

  // ---------- Laskenta ----------
  function totals() {
    let ok = 0, ei = 0;
    for (const id in state.items) { ok += state.items[id].ok; ei += state.items[id].ei; }
    state.custom.forEach((c) => { ok += c.ok; ei += c.ei; });
    const idx = ok + ei > 0 ? ok / (ok + ei) : null;
    return { ok, ei, idx };
  }

  function fmtPct(idx) {
    if (idx === null) return "–";
    return (idx * 100).toLocaleString("fi-FI", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " %";
  }

  function renderTotals() {
    const t = totals();
    $("sum-ok").textContent = t.ok;
    $("sum-ei").textContent = t.ei;
    $("f-ok").textContent = t.ok;
    $("f-ei").textContent = t.ei;
    $("tr-indeksi-solu").textContent = fmtPct(t.idx);
    $("f-idx").textContent = fmtPct(t.idx);
  }

  // ---------- Rivien piirto ----------
  const rowsEl = $("rivit");
  let noteSeq = 0;

  function el(tag, attrs, children) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === "class") e.className = attrs[k];
      else if (k === "text") e.textContent = attrs[k];
      else if (k in e && typeof attrs[k] !== "string") e[k] = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    (children || []).forEach((c) => c && e.appendChild(c));
    return e;
  }

  function counterButton(key, kind, label) {
    const b = el("button", {
      type: "button",
      class: "cnt " + kind,
      "data-key": String(key),
      "data-kind": kind,
    });
    b.setAttribute("aria-label", label);
    attachPress(b);
    return b;
  }

  function buildRow(key, labelNode, searchText) {
    const noteId = "note-" + (++noteSeq);
    const noteBtn = el("button", {
      type: "button", class: "note-btn", "aria-expanded": "false", "aria-controls": noteId,
      title: "Muut huomiot", "aria-label": "Muut huomiot", text: "📝",
    });
    const ta = el("textarea", { id: noteId + "-ta", rows: "2", placeholder: "Kirjoita huomio…" });
    const note = el("div", { class: "r-note", id: noteId }, [
      el("label", { for: noteId + "-ta", text: "Muut huomiot" }), ta,
    ]);
    note.hidden = true;

    const text = el("div", { class: "r-text" }, [labelNode, noteBtn]);
    const ok = counterButton(key, "ok", "Kunnossa");
    const ei = counterButton(key, "ei", "Ei kunnossa");
    const row = el("div", { class: "r", role: "row", "data-key": String(key) }, [
      el("div", { class: "r-main" }, [text, ok, ei]), note,
    ]);
    row._search = normalize(searchText);
    row._refs = { ok, ei, noteBtn, ta, note, text };

    noteBtn.addEventListener("click", () => {
      const open = note.hidden;
      note.hidden = !open;
      noteBtn.setAttribute("aria-expanded", String(open));
      if (open) ta.focus();
    });
    ta.addEventListener("input", () => {
      entry(key).note = ta.value;
      noteBtn.classList.toggle("has-note", ta.value.trim() !== "");
      save();
    });
    return row;
  }

  function updateRow(row) {
    const e = entry(row.dataset.key);
    if (!e) return;
    const r = row._refs;
    r.ok.textContent = e.ok;
    r.ei.textContent = e.ei;
    r.ok.classList.toggle("has", e.ok > 0);
    r.ei.classList.toggle("has", e.ei > 0);
    r.ok.setAttribute("aria-label", `Kunnossa: ${e.ok}. Napauta lisätäksesi, pidä pohjassa vähentääksesi.`);
    r.ei.setAttribute("aria-label", `Ei kunnossa: ${e.ei}. Napauta lisätäksesi, pidä pohjassa vähentääksesi.`);
    if (r.ta.value !== e.note) r.ta.value = e.note;
    r.noteBtn.classList.toggle("has-note", (e.note || "").trim() !== "");
  }

  // Rivit, joilla on jo huomio, näytetään avattuina
  function openNotedRows() {
    rowsEl.querySelectorAll(".r").forEach((row) => {
      const e = entry(row.dataset.key);
      if (e && (e.note || "").trim()) {
        row._refs.note.hidden = false;
        row._refs.noteBtn.setAttribute("aria-expanded", "true");
      }
    });
  }

  let sectionEl = null;
  const sectionMembers = [];

  function renderAll() {
    rowsEl.textContent = "";
    sectionMembers.length = 0;
    let inSection = false;
    ITEMS.forEach((it) => {
      if (it.section) {
        sectionEl = el("div", { class: "section", role: "row", text: it.section });
        rowsEl.appendChild(sectionEl);
        inSection = true;
        return;
      }
      const lbl = el("span", { class: "lbl" }, [
        el("span", { class: "num", text: it.id + "." }), document.createTextNode(" " + it.text),
      ]);
      const row = buildRow(it.id, lbl, it.text);
      if (inSection) sectionMembers.push(row);
      rowsEl.appendChild(row);
      updateRow(row);
    });
    state.custom.forEach((c, i) => rowsEl.appendChild(buildCustomRow(i)));
    refreshCustomButton();
    openNotedRows();
    applySearch();
    renderTotals();
  }

  function buildCustomRow(i) {
    const key = "c" + i;
    // Monirivinen nimikenttä: teksti rivittyy kuten muiden kohteiden nimet
    const input = el("textarea", {
      class: "custom-name", rows: "1", placeholder: "Muu kohde – nimi", "aria-label": "Muun kohteen nimi",
    });
    input.value = state.custom[i].name || "";
    const fit = () => { input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; };
    const del = el("button", { type: "button", class: "del-btn", title: "Poista kohde", "aria-label": "Poista kohde", text: "🗑" });
    const row = buildRow(key, input, state.custom[i].name || "muu");
    // Kuvakkeet allekkain, jotta nimelle jää tilaa eivätkä laskurisarakkeet siirry
    const icons = el("div", { class: "r-icons" }, [row._refs.noteBtn, del]);
    row._refs.text.appendChild(icons);
    row.classList.add("custom");
    input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); input.blur(); } });
    input.addEventListener("input", () => {
      if (/\n/.test(input.value)) input.value = input.value.replace(/\s*\n\s*/g, " ");
      state.custom[i].name = input.value;
      row._search = normalize(input.value + " muu muut");
      fit();
      save();
    });
    del.addEventListener("click", () => {
      const c = state.custom[i];
      if ((c.ok || c.ei || c.note || c.name) && !confirm("Poistetaanko tämä muu kohde?")) return;
      state.custom.splice(i, 1);
      save();
      renderAll();
    });
    updateRow(row);
    requestAnimationFrame(fit);
    return row;
  }

  function refreshCustomButton() {
    const full = state.custom.length >= MAX_CUSTOM;
    $("muut-lisaa").disabled = full;
    $("muut-lisaa").textContent = full ? `Enintään ${MAX_CUSTOM} muuta kohdetta` : "+ Lisää muu kohde";
  }

  $("muut-lisaa").addEventListener("click", () => {
    if (state.custom.length >= MAX_CUSTOM) return;
    state.custom.push({ name: "", ok: 0, ei: 0, note: "" });
    save();
    renderAll();
    const rows = rowsEl.querySelectorAll(".r.custom");
    const last = rows[rows.length - 1];
    if (last) last.querySelector(".custom-name").focus();
  });

  // ---------- Napautus (+1) ja pitkä painallus (−1) ----------
  function change(btn, delta) {
    const key = btn.dataset.key;
    const kind = btn.dataset.kind;
    const e = entry(key);
    if (!e) return;
    const next = Math.max(0, e[kind] + delta);
    if (next === e[kind]) { flash(btn, "0"); return; }
    e[kind] = next;
    save();
    updateRow(btn.closest(".r"));
    renderTotals();
    flash(btn, delta > 0 ? "+1" : "−1");
    if (navigator.vibrate) navigator.vibrate(delta > 0 ? 15 : [30, 40, 30]);
  }

  function flash(btn, text) {
    const f = el("span", { class: "flash", text });
    btn.appendChild(f);
    setTimeout(() => f.remove(), 700);
  }

  function attachPress(btn) {
    let timer = null, startX = 0, startY = 0, fired = false, active = false;

    const cancel = () => {
      clearTimeout(timer);
      timer = null;
      active = false;
      btn.classList.remove("pressing", "holding");
    };

    btn.addEventListener("pointerdown", (ev) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      active = true; fired = false;
      startX = ev.clientX; startY = ev.clientY;
      btn.classList.add("pressing");
      // Näytä pitopalkki vasta pienen viiveen jälkeen, ettei normaali napautus välky
      timer = setTimeout(() => {
        btn.classList.add("holding");
        timer = setTimeout(() => {
          fired = true;
          btn.classList.remove("holding");
          change(btn, -1);
        }, LONG_PRESS_MS - 150);
      }, 150);
    });
    btn.addEventListener("pointermove", (ev) => {
      if (!active) return;
      if (Math.abs(ev.clientX - startX) > MOVE_TOLERANCE || Math.abs(ev.clientY - startY) > MOVE_TOLERANCE) cancel();
    });
    btn.addEventListener("pointerup", () => {
      if (!active) return;
      const wasFired = fired;
      cancel();
      if (!wasFired) change(btn, +1);
    });
    btn.addEventListener("pointercancel", cancel);
    btn.addEventListener("pointerleave", cancel);
    btn.addEventListener("contextmenu", (ev) => ev.preventDefault());
    // Näppäimistö: Enter/välilyönti = +1, Delete/Backspace/miinus = −1
    btn.addEventListener("click", (ev) => { if (ev.detail === 0) change(btn, +1); });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "Delete" || ev.key === "Backspace" || ev.key === "-") { ev.preventDefault(); change(btn, -1); }
    });
  }

  // ---------- Haku ----------
  function normalize(s) {
    return String(s || "").toLocaleLowerCase("fi-FI").replace(/\s+/g, " ").trim();
  }

  function applySearch() {
    const q = normalize($("haku").value);
    $("haku-tyhjenna").hidden = q === "";
    let visible = 0;
    rowsEl.querySelectorAll(".r").forEach((row) => {
      const isNum = /^\d+$/.test(q);
      const match = !q || (isNum ? row.dataset.key === q : row._search.includes(q));
      row.classList.toggle("hidden", !match);
      if (match) visible++;
    });
    if (sectionEl) sectionEl.classList.toggle("hidden", !!q && !sectionMembers.some((r) => !r.classList.contains("hidden")));
    $("ei-tuloksia").hidden = visible > 0;
    $("muut-lisaa-wrap").hidden = !!q;
  }

  $("haku").addEventListener("input", applySearch);
  $("haku-tyhjenna").addEventListener("click", () => {
    $("haku").value = "";
    applySearch();
    $("haku").focus();
  });

  // ---------- Otsikkotiedot ----------
  function loadSites() {
    try { return JSON.parse(localStorage.getItem(SITES_KEY)) || []; } catch (e) { return []; }
  }
  function renderSites() {
    const dl = $("kohteet");
    dl.textContent = "";
    loadSites().forEach((s) => dl.appendChild(el("option", { value: s })));
  }
  function rememberSite(s) {
    s = (s || "").trim();
    if (!s) return;
    const list = loadSites().filter((x) => x.toLowerCase() !== s.toLowerCase());
    list.unshift(s);
    try { localStorage.setItem(SITES_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) { /* ohita */ }
    renderSites();
  }

  function bindHeader() {
    $("pvm").value = state.pvm;
    $("kohde").value = state.kohde;
    $("osallistujat").value = state.osallistujat;
  }
  $("pvm").addEventListener("input", () => { state.pvm = $("pvm").value; save(); });
  $("kohde").addEventListener("input", () => { state.kohde = $("kohde").value; save(); });
  $("kohde").addEventListener("change", () => rememberSite($("kohde").value));
  $("osallistujat").addEventListener("input", () => { state.osallistujat = $("osallistujat").value; save(); });

  // ---------- Vihje ----------
  if (localStorage.getItem(HINT_KEY)) $("vihje").hidden = true;
  $("vihje-ok").addEventListener("click", () => {
    $("vihje").hidden = true;
    try { localStorage.setItem(HINT_KEY, "1"); } catch (e) { /* ohita */ }
  });

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms || 2600);
  }

  // ---------- Vienti ----------
  function snapshot() {
    const rows = [];
    ITEMS.forEach((it) => {
      if (it.section) { rows.push({ section: it.section, row: it.row }); return; }
      const e = state.items[it.id];
      rows.push({ row: it.row, label: `${it.id}. ${it.text}`, ok: e.ok, ei: e.ei, note: e.note.trim() });
    });
    state.custom.forEach((c, i) => {
      rows.push({
        row: window.TR_CUSTOM_ROWS[i], custom: true,
        label: (c.name || "").trim() || "Muu kohde",
        ok: c.ok, ei: c.ei, note: (c.note || "").trim(),
      });
    });
    const names = state.osallistujat.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
    return { pvm: state.pvm, kohde: state.kohde.trim(), osallistujat: names, rows, totals: totals() };
  }

  function fileBase(s) {
    const d = s.pvm ? s.pvm.split("-").reverse().join(".") : "";
    const site = s.kohde.split(/[.,]/)[0].trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40);
    return ["TR-mittari", site, d].filter(Boolean).join("_");
  }

  function checkReady(s) {
    if (s.totals.ok + s.totals.ei === 0) {
      return confirm("Lomakkeelle ei ole merkitty yhtään havaintoa. Viedäänkö silti?");
    }
    if (!s.kohde && !confirm("Rakennus/kohde puuttuu. Viedäänkö silti?")) return false;
    return true;
  }

  async function runExport(btn, fn, label) {
    const s = snapshot();
    if (!checkReady(s)) return;
    rememberSite(s.kohde);
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = "Luodaan…";
    try {
      await fn(s, fileBase(s));
      toast(label + " ladattu");
    } catch (err) {
      console.error(err);
      toast("Vienti epäonnistui: " + (err && err.message ? err.message : err), 5000);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  }

  $("vie-excel").addEventListener("click", (ev) => runExport(ev.currentTarget, window.TRExport.xlsx, "Excel-tiedosto"));
  $("vie-pdf").addEventListener("click", (ev) => runExport(ev.currentTarget, window.TRExport.pdf, "PDF-tiedosto"));

  $("uusi").addEventListener("click", () => {
    if (!confirm("Aloitetaanko uusi lomake? Nykyisen lomakkeen tiedot poistetaan tästä laitteesta.")) return;
    const keepPeople = state.osallistujat;
    state = emptyState();
    state.osallistujat = keepPeople; // samat valvojat tekevät usein useita kierroksia
    save();
    bindHeader();
    $("haku").value = "";
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast("Uusi lomake aloitettu");
  });

  // Hakupalkin korkeus → taulukon otsikkorivin sticky-kohta
  function syncStickyOffset() {
    const h = document.querySelector(".searchbar").offsetHeight;
    document.querySelector(".sheet-head").style.top = (h - 1) + "px";
  }
  window.addEventListener("resize", syncStickyOffset);

  // Käynnistys
  bindHeader();
  renderSites();
  renderAll();
  syncStickyOffset();

  window.TRApp = { get state() { return state; }, snapshot, totals };
})();
