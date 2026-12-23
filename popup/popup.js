const F = globalThis.FeedIgnore;
// The same page runs as the docked side panel, or as the small menu in browsers without side panels.
const docked = !(chrome.extension && chrome.extension.getViews && chrome.extension.getViews({ type: "popup" }).includes(window));
document.body.classList.toggle("docked", docked);
const $ = (id) => document.getElementById(id);
let s = F.normalize(structuredClone(F.DEFAULTS));

const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-2.6 3.8M6.6 6.6C4.3 8 2.7 10.2 2 12c1 2.5 5 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

const fmt = (until) => (until === 0 ? "Always" : "Until " + new Date(until).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

function prune() {
  const now = Date.now();
  for (const [id, until] of Object.entries(s.filters)) if (!F.isLive(until, now)) delete s.filters[id];
  s.keywords = s.keywords.filter((k) => F.isLive(k.until, now));
  s.mutedAuthors = s.mutedAuthors.filter((k) => F.isLive(k.until, now));
}

function save() {
  const keys = ["filters", "keywords", "mutedAuthors", "duration", "highlights", "signals", "market", "marketOnly", "profiles", "activeProfile", "paused", "theme"];
  return chrome.storage.sync.set(Object.fromEntries(keys.map((k) => [k, s[k]])));
}

const INFO_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 7.2v4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><circle cx="8" cy="4.9" r=".9" fill="currentColor"/></svg>';

// One switch row, with an "i" button that opens a plain explanation underneath.
let rowId = 0;
function switchRow({ name, info, on, onChange, until, off }) {
  const cb = el("input", { type: "checkbox", checked: on, id: `sw${++rowId}` });
  cb.onchange = () => onChange(cb.checked);
  const label = el("span", { className: "name" }, name);
  if (until) label.append(el("span", { className: "until" }, until));
  const row = el("label", { className: "row" + (off ? " off" : ""), htmlFor: cb.id }, label, el("span", { className: "switch" }, cb, el("span")));
  if (!info) return row;
  const text = el("p", { className: "info-text", textContent: info, hidden: true });
  const btn = el("button", { type: "button", className: "info", title: "What does this do?" });
  btn.innerHTML = INFO_ICON;
  btn.setAttribute("aria-label", `About ${name}`);
  btn.setAttribute("aria-expanded", "false");
  btn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    text.hidden = !text.hidden;
    btn.setAttribute("aria-expanded", String(!text.hidden));
  };
  label.insertBefore(btn, label.childNodes[1] || null);
  return el("div", { className: "item" }, row, text);
}

function chips(box, list, onRemove, title) {
  box.replaceChildren(...list.map((k, i) => {
    const c = el("button", { className: "chip", textContent: k.text, title: (title ? title(k) + ". " : "") + "Click to remove." });
    c.onclick = () => onRemove(i);
    return c;
  }));
}

/* ---------- Theme: Auto follows Chrome, or pick Dark or Light ---------- */
const THEMES = {
  auto: { next: "dark", label: "Theme: Auto (follows Chrome). Click for Dark.",
    icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg>' },
  dark: { next: "light", label: "Theme: Dark. Click for Light.",
    icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1z" fill="currentColor"/></svg>' },
  light: { next: "auto", label: "Theme: Light. Click for Auto.",
    icon: '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></svg>' },
};
function applyTheme(t) {
  const theme = THEMES[t] ? t : "auto";
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  localStorage.setItem("curatorTheme", theme);
  $("theme").innerHTML = THEMES[theme].icon;
  $("theme").title = THEMES[theme].label;
  $("theme").setAttribute("aria-label", THEMES[theme].label);
}
$("theme").onclick = () => { s.theme = THEMES[s.theme || "auto"].next; applyTheme(s.theme); save(); };

/* ---------- Header and tabs ---------- */
function renderStatus() {
  $("status").textContent = s.paused ? "Paused" : "Active";
  $("status").classList.toggle("paused", s.paused);
  $("pauseLink").textContent = s.paused ? "Resume filtering" : "Pause filtering";
}
function togglePause() { s.paused = !s.paused; save(); renderStatus(); }
$("status").onclick = togglePause;
$("pauseLink").onclick = (e) => { e.preventDefault(); togglePause(); };

function showTab(name) {
  for (const b of document.querySelectorAll(".tabs button")) b.setAttribute("aria-selected", String(b.dataset.tab === name));
  for (const p of document.querySelectorAll(".panel")) p.hidden = p.id !== name;
}
for (const b of document.querySelectorAll(".tabs button")) b.onclick = () => showTab(b.dataset.tab);
for (const a of document.querySelectorAll("[data-goto]")) a.onclick = (e) => { e.preventDefault(); showTab(a.dataset.goto); };

/* ---------- Overview ---------- */
function renderOverview() {
  const items = [];
  for (const f of F.ALL) if (f.id in s.filters) items.push(f.label);
  if (s.keywords.length) items.push(`${s.keywords.length} muted word${s.keywords.length === 1 ? "" : "s"}`);
  if (s.mutedAuthors.length) items.push(`${s.mutedAuthors.length} muted ${s.mutedAuthors.length === 1 ? "person" : "people"}`);
  $("activeList").replaceChildren(...(items.length
    ? items.map((t) => { const li = el("li"); li.innerHTML = EYE_OFF; li.append(el("span", {}, t), el("b", { className: "check", textContent: "\u2713" })); return li; })
    : [el("li", { className: "empty", textContent: "No filters on yet. Turn some on in Filters." })]));
}

async function renderSignalCards() {
  const box = $("oppCards");
  const profile = s.activeProfile ? `Matched your ${s.activeProfile} profile` : "";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const res = await chrome.tabs.sendMessage(tab.id, { type: "fi-highlights" });
    const list = (res && res.list) || [];
    $("oppCount").textContent = list.length ? `${list.length} found` : "";
    if (!list.length) { box.replaceChildren(el("p", { className: "muted", textContent: "None on this page yet. Scroll your feed, or turn on signal types in Signals." })); return; }
    box.replaceChildren(...list.slice(0, 6).map((h) => {
      const [type, detail] = h.why.split(" \u00b7 ");
      const card = el("a", { className: "card", href: "#", title: "Scroll to this post" },
        el("span", { className: "kind" }, el("b", { textContent: type }), detail ? ` \u00b7 ${detail}` : ""),
        el("span", { className: "snip", textContent: h.snippet || "" }),
        el("span", { className: "why", textContent: [h.author, type === "Always show" ? "" : profile].filter(Boolean).join(" \u00b7 ") }));
      card.onclick = (e) => { e.preventDefault(); chrome.tabs.sendMessage(tab.id, { type: "fi-jump", key: h.key }); if (!docked) window.close(); };
      return card;
    }));
  } catch {
    box.replaceChildren(el("p", { className: "muted", textContent: "Open your LinkedIn feed to see signals here." }));
  }
}

/* ---------- Filters ---------- */
function renderFilters() {
  $("duration").value = s.duration === "14" ? "7" : s.duration;
  $("groups").replaceChildren(...F.GROUPS.flatMap((g) => [
    el("h2", { textContent: g.title }),
    ...g.items.map((f) => switchRow({
      name: f.label, info: f.info, on: f.id in s.filters, until: f.id in s.filters ? fmt(s.filters[f.id]) : "",
      onChange: (on) => { if (on) s.filters[f.id] = F.expiryFor(s.duration); else delete s.filters[f.id]; save(); renderFilters(); renderOverview(); },
    })),
  ]));
  chips($("chips"), s.keywords, (i) => { s.keywords.splice(i, 1); save(); renderFilters(); renderOverview(); }, (k) => fmt(k.until));
  chips($("muted"), s.mutedAuthors, (i) => { s.mutedAuthors.splice(i, 1); save(); renderFilters(); renderOverview(); }, (k) => fmt(k.until));
}
function addTo(list, text) {
  const t = text.trim();
  if (!t || list.some((k) => k.text.toLowerCase() === t.toLowerCase())) return false;
  list.push({ text: t, until: F.expiryFor(s.duration) });
  return true;
}
$("kwForm").onsubmit = (e) => { e.preventDefault(); if (addTo(s.keywords, $("kwInput").value)) { save(); renderFilters(); renderOverview(); } $("kwInput").value = ""; };
$("muteForm").onsubmit = (e) => { e.preventDefault(); if (addTo(s.mutedAuthors, $("muteInput").value)) { save(); renderFilters(); renderOverview(); } $("muteInput").value = ""; };
$("duration").onchange = () => { s.duration = $("duration").value; save(); };
$("clearAll").onclick = (e) => { e.preventDefault(); s.filters = {}; s.keywords = []; s.mutedAuthors = []; save(); renderFilters(); renderOverview(); };

/* ---------- Signals ---------- */
const splitList = (v) => v.split(",").map((x) => x.trim()).filter(Boolean);
function msg(text, err) { $("profileMsg").textContent = text || ""; $("profileMsg").className = "msg" + (err ? " err" : ""); }

function renderProfiles() {
  const all = F.allPresets(s.profiles);
  const sel = $("profile");
  const opt = (name) => el("option", { value: name, textContent: name, selected: name === s.activeProfile });
  const custom = el("option", { value: "", textContent: "Custom (not saved)", selected: !s.activeProfile });
  const own = all.filter((p) => !p.builtIn);
  sel.replaceChildren(custom,
    ...(own.length ? [el("optgroup", { label: "Your profiles" }, ...own.map((p) => opt(p.name)))] : []),
    el("optgroup", { label: "Start from a template" }, ...all.filter((p) => p.builtIn).map((p) => opt(p.name))));
  const isOwn = s.activeProfile in s.profiles;
  $("saveProfile").style.display = isOwn ? "" : "none";
  $("deleteProfile").style.display = isOwn ? "" : "none";
}

function renderOpps() {
  const hasMarket = s.market.titles.length || s.market.products.length || s.market.problems.length;
  $("signals").replaceChildren(...F.SIGNAL_GROUPS.map((g) => switchRow({
    name: g.label, info: g.info, on: !!s.signals[g.id], off: g.id === "pain" && !s.market.problems.length && !s.market.products.length,
    onChange: (on) => { if (on) s.signals[g.id] = true; else delete s.signals[g.id]; save(); },
  })));
  $("scopeRow").replaceChildren(switchRow({
    name: "Only inside my market",
    info: F.INFO.marketOnly,
    on: s.marketOnly, off: !hasMarket,
    onChange: (on) => { s.marketOnly = on; save(); },
  }));
  $("mTitles").value = s.market.titles.join(", ");
  $("mProducts").value = s.market.products.join(", ");
  $("mProblems").value = s.market.problems.join(", ");
  chips($("hlChips"), s.highlights, (i) => { s.highlights.splice(i, 1); save(); renderOpps(); });
  renderProfiles();
}

for (const [id, key] of [["mTitles", "titles"], ["mProducts", "products"], ["mProblems", "problems"]]) {
  $(id).onchange = () => { s.market = { ...s.market, [key]: splitList($(id).value) }; save(); renderOpps(); };
}
$("hlForm").onsubmit = (e) => {
  e.preventDefault();
  const t = $("hlInput").value.trim();
  if (t && !s.highlights.some((h) => h.text.toLowerCase() === t.toLowerCase())) { s.highlights.push({ text: t }); save(); renderOpps(); }
  $("hlInput").value = "";
};

$("profile").onchange = () => {
  const name = $("profile").value;
  s.activeProfile = name;
  const p = F.allPresets(s.profiles).find((x) => x.name === name);
  if (p && p.builtIn) {
    s.market = structuredClone(p.market);
    for (const id of ["buying", "leaders", "pain", "growth"]) s.signals[id] = true;
    msg(`Loaded the ${name} template. Edit it, then save it as your own profile.`);
  } else if (p) {
    const prof = p.profile;
    s.market = { titles: [], products: [], problems: [], ...structuredClone(prof.market) };
    if (prof.signals) s.signals = { ...prof.signals };
    if (prof.highlights) s.highlights = structuredClone(prof.highlights);
    if (prof.marketOnly !== undefined) s.marketOnly = prof.marketOnly;
    msg(`Switched to ${name}.`);
  }
  save(); renderOpps();
};
const snapshot = () => ({ market: structuredClone(s.market), signals: { ...s.signals }, marketOnly: s.marketOnly, highlights: structuredClone(s.highlights) });
$("saveProfile").onclick = (e) => { e.preventDefault(); s.profiles[s.activeProfile] = snapshot(); save(); msg(`Saved ${s.activeProfile}.`); };
$("saveAs").onclick = (e) => { e.preventDefault(); $("saveForm").hidden = false; $("profileName").focus(); msg(""); };
$("deleteProfile").onclick = (e) => {
  e.preventDefault();
  const name = s.activeProfile;
  delete s.profiles[name]; s.activeProfile = ""; save(); renderOpps(); msg(`Deleted ${name}.`);
};
$("saveForm").onsubmit = (e) => {
  e.preventDefault();
  const name = $("profileName").value.trim();
  const problem = F.presetNameOk(name);
  if (problem) return msg(problem, true);
  const existed = name in s.profiles;
  s.profiles[name] = snapshot();
  s.activeProfile = name;
  $("profileName").value = ""; $("saveForm").hidden = true;
  save(); renderOpps();
  msg(existed ? `Updated ${name}.` : `Saved ${name}. Switch between profiles above.`);
};

/* ---------- Saved signals ---------- */
const typeOf = (why) => why.split(" \u00b7 ")[0];
const HIRING_VIEW = "__hiring";
const isHiring = (why) => /^Growth \u00b7 hiring /.test(why);
const inView = (x, pick) => !pick || (pick === HIRING_VIEW ? isHiring(x.why) : typeOf(x.why) === pick);
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 60) return m <= 1 ? "just now" : `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
async function getSaved() { return (await chrome.storage.local.get("fiSaved")).fiSaved || []; }
async function renderSaved() {
  const all = await getSaved();
  const sel = $("savedType");
  const types = [...new Set(all.map((x) => typeOf(x.why)))].sort();
  const pick = types.includes(sel.value) || sel.value === HIRING_VIEW ? sel.value : "";
  sel.replaceChildren(el("option", { value: "", textContent: "All signals" }),
    el("option", { value: HIRING_VIEW, textContent: "Hiring posts (jobs)", selected: pick === HIRING_VIEW }),
    ...types.map((t) => el("option", { value: t, textContent: t, selected: t === pick })));
  const list = all.filter((x) => inView(x, pick));
  $("savedCount").textContent = list.length ? `${list.length} saved` : "Saved signals";
  $("exportCsv").style.display = list.length ? "" : "none";
  $("clearSaved").style.display = all.length ? "" : "none";
  if (!list.length) {
    $("savedCards").replaceChildren(el("p", { className: "muted", textContent: "Nothing saved yet. Turn on signal types in Signals, then scroll your feed." }));
    return;
  }
  $("savedCards").replaceChildren(...list.slice(0, 200).map((h) => {
    const [type, detail] = h.why.split(" \u00b7 ");
    const open = el("a", { className: "open", href: h.url || "#", target: "_blank", rel: "noopener", title: h.url ? "Open this post" : "No link found for this post" },
      el("span", { className: "kind" }, el("b", { textContent: type }), detail ? ` \u00b7 ${detail}` : ""),
      el("span", { className: "snip", textContent: h.snippet ? h.snippet.slice(0, 140) + (h.snippet.length > 140 ? "\u2026" : "") : "" }),
      el("span", { className: "why", textContent: [h.author, ago(h.at)].filter(Boolean).join(" \u00b7 ") }));
    if (!h.url) open.onclick = (e) => e.preventDefault();
    const del = el("button", { type: "button", className: "del", title: "Remove from saved", textContent: "\u00d7" });
    del.setAttribute("aria-label", "Remove this post from saved");
    del.onclick = async () => {
      const left = (await getSaved()).filter((x) => x.key !== h.key);
      await chrome.storage.local.set({ fiSaved: left });
      renderSaved();
    };
    return el("div", { className: "card saved" }, open, del);
  }));
}
$("savedType").onchange = renderSaved;

// CSV for a spreadsheet. Cells that start with = + - @ get a leading quote so they open as text.
const cell = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
$("exportCsv").onclick = async (e) => {
  e.preventDefault();
  const pick = $("savedType").value;
  const list = (await getSaved()).filter((x) => inView(x, pick));
  const rows = [["Saved", "Author", "Signal", "Detail", "Post text", "Link"],
    ...list.map((h) => { const [type, detail] = h.why.split(" \u00b7 "); return [new Date(h.at).toLocaleString(), h.author, type, detail || "", h.snippet, h.url]; })];
  const csv = "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const a = el("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: `curator-${pick === HIRING_VIEW ? "hiring" : "signals"}-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove();
};
let clearArmed = null;
$("clearSaved").onclick = async (e) => {
  e.preventDefault();
  const a = $("clearSaved");
  if (!clearArmed) {
    a.textContent = "Click again to clear all"; a.classList.add("confirm");
    clearArmed = setTimeout(() => { clearArmed = null; a.textContent = "Clear"; a.classList.remove("confirm"); }, 4000);
    return;
  }
  clearTimeout(clearArmed); clearArmed = null; a.textContent = "Clear"; a.classList.remove("confirm");
  await chrome.storage.local.set({ fiSaved: [] });
  renderSaved();
};

/* ---------- Start and live updates ---------- */
async function renderCounts() {
  const { fiStats } = await chrome.storage.local.get("fiStats");
  const today = fiStats && fiStats.day === new Date().toDateString();
  $("hiddenToday").textContent = today ? fiStats.keys.length : 0;
  $("hlToday").textContent = today ? (fiStats.hl || []).length : 0;
}
async function loadAll() {
  s = F.normalize(await chrome.storage.sync.get(F.DEFAULTS));
  prune();
  applyTheme(s.theme);
  renderStatus(); renderOverview(); renderFilters(); renderOpps();
}

let refreshTimer = null;
function refreshPage() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => { renderCounts(); renderSignalCards(); renderSaved(); }, 400);
}

(async () => {
  await loadAll();
  renderCounts();
  renderSignalCards();
  renderSaved();

  if (!docked) return;
  // The side panel stays open, so keep it current as you scroll, switch tabs or add rules.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes.fiStats || changes.fiSaved)) refreshPage();
    if (area === "sync") {
      const typing = document.activeElement && document.activeElement.tagName === "INPUT";
      if (!typing) loadAll();
      refreshPage();
    }
  });
  chrome.tabs.onActivated.addListener(refreshPage);
  chrome.tabs.onUpdated.addListener((_id, info) => { if (info.status === "complete") refreshPage(); });
  setInterval(refreshPage, 5000); // new posts can be highlighted without changing today's counts
})();
