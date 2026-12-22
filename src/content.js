// Curator: runs on linkedin.com, collapses feed posts that match your filters.
// Nothing leaves your browser. The page is never changed except for hide flags on posts and side boxes.
(() => {
  const F = globalThis.FeedIgnore;

  // LinkedIn's current feed (2026), then older layouts as a fallback.
  const POST_SEL = [
    '[role="listitem"][componentkey^="update-card-focus"]',
    '[data-urn^="urn:li:activity"]',
    '[data-id^="urn:li:activity"]',
  ].join(",");
  const TEXT_SEL = '[data-testid="expandable-text-box"], .update-components-text, .feed-shared-update-v2__description';
  const COMMENT_SEL = '[componentkey*="replaceableComment"], [data-testid*="commentList"], .comments-comments-list';
  const POLL_SEL = '.update-components-poll, [data-testid*="poll" i], [componentkey*="poll" i]';

  let settings = F.DEFAULTS;
  let version = 0;
  // One decision per post: { data, author, version, label }. Keyed by LinkedIn's own post id.
  // Deciding once is what stops posts flickering when LinkedIn redraws them.
  const decided = new Map();
  const revealed = new Set(); // post ids the user chose to show anyway
  const newlyHidden = new Set();

  const keyOf = (el) => el.getAttribute("componentkey") || el.getAttribute("data-urn") || el.getAttribute("data-id");

  // LinkedIn's "… more" button text is not part of the post.
  const stripMore = (t) => t.replace(/\s*(\u2026|\.\.\.)?\s*(see )?more\s*$/i, "");

  function readPost(el) {
    const boxes = [...el.querySelectorAll(TEXT_SEL)].filter((b) => !b.closest(COMMENT_SEL));
    const text = boxes.map((b) => stripMore(b.innerText)).join("\n");
    const lines = el.innerText.split("\n").map((s) => s.trim()).filter(Boolean);
    const header = lines.slice(0, 8).join("\n");
    const isPoll = !!el.querySelector(POLL_SEL) || /\b\d[\d,]*\s+votes?\b/i.test(el.innerText);
    return { text, header, isPoll };
  }

  function authorOf(el, header) {
    for (const a of el.querySelectorAll('a[href*="/in/"], a[href*="/company/"], a[href*="/showcase/"]')) {
      if (a.closest(COMMENT_SEL)) continue;
      const t = a.innerText.split("\n")[0].trim();
      if (t && t.length < 60 && !/^(follow|view|see)/i.test(t)) return t;
    }
    const skip = /^(feed post|suggested|promoted|follow|\u00b7|\d+[smhdw]$)|\b(likes|loves|celebrates|supports|commented on|reposted|finds this|followed by)\b/i;
    return header.split("\n").find((l) => !skip.test(l)) || "";
  }

  // A post is ready to judge once its words (or most of its content) have loaded.
  function ready(el) {
    const box = el.querySelector(TEXT_SEL);
    return (box && box.textContent.trim().length > 0) || el.textContent.length > 300;
  }

  function apply(el, key, d) {
    const who = d.author ? `${d.author} \u00b7 ` : "";
    if (d.hl) {
      delete el.dataset.fiHidden; delete el.dataset.fiShown;
      if (el.dataset.fiHl !== d.hl) el.dataset.fiHl = d.hl;
      setLabel(el, `Curator \u00b7 ${d.hl}`);
      return;
    }
    delete el.dataset.fiHl;
    if (!d.label) {
      delete el.dataset.fiHidden; delete el.dataset.fiShown; delete el.dataset.fiLabel;
    } else if (revealed.has(key)) {
      delete el.dataset.fiHidden;
      el.dataset.fiShown = "1";
      setLabel(el, `Shown by Curator \u00b7 ${who}${d.label} \u00b7 Click here to hide again`);
    } else {
      delete el.dataset.fiShown;
      if (el.dataset.fiHidden !== "1") { el.dataset.fiHidden = "1"; newlyHidden.add(key); }
      setLabel(el, `Hidden by Curator \u00b7 ${who}${d.label} \u00b7 Click to show`);
    }
  }
  function setLabel(el, t) { if (el.dataset.fiLabel !== t) el.dataset.fiLabel = t; }

  // Side boxes (News, Games): find the heading, then the whole box around it.
  function boxFor(heading) {
    let el = heading.closest("[componentkey], section") || heading;
    while (el.parentElement && el.parentElement.children.length === 1 && el.parentElement.tagName !== "ASIDE") el = el.parentElement;
    return el;
  }
  function scanBoxes(onFeed) {
    const live = F.ALL.filter((f) => (f.box || f.sel) && onFeed && f.id in (settings.filters || {}) && F.isLive(settings.filters[f.id]));
    const keep = new Set();
    for (const f of live) if (f.sel) for (const b of document.querySelectorAll(f.sel)) { b.dataset.fiBox = "1"; keep.add(b); }
    if (live.some((f) => f.box)) {
      for (const h of document.querySelectorAll("aside p, aside h2, aside h3, aside span")) {
        if (h.children.length) continue;
        const t = h.textContent.trim();
        if (live.some((f) => f.box && f.box.test(t))) { const b = boxFor(h); b.dataset.fiBox = "1"; keep.add(b); }
      }
    }
    for (const b of document.querySelectorAll("[data-fi-box]")) if (!keep.has(b)) delete b.dataset.fiBox;
  }

  function scan() {
    const onFeed = location.pathname.startsWith("/feed");
    const active = onFeed && !settings.paused;
    scanBoxes(active);
    for (const el of document.querySelectorAll(POST_SEL)) {
      const key = keyOf(el);
      if (!active || !key) { apply(el, key, { label: null, hl: null }); continue; }
      let d = decided.get(key);
      if (!d) {
        if (!ready(el)) continue;
        const data = readPost(el);
        d = { data, author: authorOf(el, data.header), version: -1, label: null };
        decided.set(key, d);
      }
      if (d.version !== version) {
        d.version = version;
        const post = { ...d.data, author: d.author };
        d.hl = F.highlight(post, settings);
        d.label = d.hl ? null : F.why(post, settings); // highlighted posts are never hidden
        if (d.hl) { newlyHighlighted.add(key); toSave.set(key, savedItem(el, d)); }
      }
      apply(el, key, d);
    }
    flushStats();
  }

  // Count posts hidden and highlighted today, for the menu.
  const newlyHighlighted = new Set();

  // Saved signals: every highlighted post, kept 30 days on this computer, so you can find it later.
  const toSave = new Map();
  const URN = /urn:li:(activity|ugcPost|share):\d+/;
  function postUrl(el) {
    const own = (keyOf(el) || "").match(URN);
    if (own) return `https://www.linkedin.com/feed/update/${own[0]}/`;
    for (const a of el.querySelectorAll('a[href*="urn:li:"], a[href*="/posts/"], a[href*="/feed/update/"]')) {
      if (a.closest(COMMENT_SEL)) continue;
      const m = decodeURIComponent(a.getAttribute("href")).match(URN);
      if (m) return `https://www.linkedin.com/feed/update/${m[0]}/`;
      if (/\/posts\//.test(a.href)) return a.href.split("?")[0];
    }
    const any = el.outerHTML.match(URN);
    if (any) return `https://www.linkedin.com/feed/update/${any[0]}/`;
    const who = el.querySelector('a[href*="/in/"], a[href*="/company/"]');
    return who ? who.href.split("?")[0] : "";
  }
  function savedItem(el, d) {
    return { key: keyOf(el), url: postUrl(el), author: d.author || "", why: d.hl,
      snippet: d.data.text.replace(/\s+/g, " ").trim().slice(0, 280), at: Date.now() };
  }
  const SAVE_DAYS = 30, SAVE_MAX = 500;
  async function flushSaved() {
    if (!toSave.size) return;
    const items = [...toSave.values()];
    toSave.clear();
    const { fiSaved = [] } = await chrome.storage.local.get("fiSaved");
    const cutoff = Date.now() - SAVE_DAYS * 864e5;
    const byKey = new Map(fiSaved.filter((x) => x.at > cutoff).map((x) => [x.key, x]));
    for (const it of items) {
      const old = byKey.get(it.key);
      byKey.set(it.key, old ? { ...it, at: old.at, url: it.url || old.url } : it);
    }
    const list = [...byKey.values()].sort((a, b) => b.at - a.at).slice(0, SAVE_MAX);
    await chrome.storage.local.set({ fiSaved: list });
  }
  let statsTimer = null;
  function flushStats() {
    if ((!newlyHidden.size && !newlyHighlighted.size) || statsTimer) return;
    statsTimer = setTimeout(async () => {
      statsTimer = null;
      const day = new Date().toDateString();
      const { fiStats } = await chrome.storage.local.get("fiStats");
      const same = fiStats && fiStats.day === day;
      const keys = new Set(same ? fiStats.keys : []);
      const hl = new Set(same ? fiStats.hl || [] : []);
      newlyHidden.forEach((k) => keys.add(k));
      newlyHighlighted.forEach((k) => hl.add(k));
      newlyHidden.clear();
      newlyHighlighted.clear();
      await flushSaved();
      await chrome.storage.local.set({ fiStats: { day, keys: [...keys].slice(-1000), hl: [...hl].slice(-1000) } });
    }, 1500);
  }

  // Click the bar on a hidden post to show it; click the bar on a shown post to hide it again.
  document.addEventListener("click", (e) => {
    const el = e.target.closest && e.target.closest("[data-fi-hidden], [data-fi-shown]");
    if (!el || e.target !== el) return; // only the bar itself, never the post's own links
    e.preventDefault();
    e.stopPropagation();
    const key = keyOf(el);
    if (el.dataset.fiHidden) revealed.add(key); else revealed.delete(key);
    const d = decided.get(key);
    if (d) apply(el, key, d);
  }, true);

  // Right-click rules: remember which post was right-clicked, for "this author".
  let lastPost = null;
  document.addEventListener("contextmenu", (e) => { lastPost = e.target.closest && e.target.closest(POST_SEL); }, true);

  // A small notice with Undo, outside LinkedIn's own page code.
  function toast(text, undo) {
    document.querySelector(".fi-toast")?.remove();
    const t = document.createElement("div");
    t.className = "fi-toast";
    t.setAttribute("role", "status");
    const span = document.createElement("span");
    span.textContent = text;
    t.append(span);
    if (undo) {
      const b = document.createElement("button");
      b.textContent = "Undo";
      b.onclick = async () => { await undo(); t.remove(); };
      t.append(b);
    }
    document.body.append(t);
    setTimeout(() => t.remove(), 8000);
  }

  const untilText = (d) => (d === "always" ? "" : d === "1" ? " for 24 hours" : ` for ${d} days`);

  async function ruleFromMenu(id, selection) {
    const st = await chrome.storage.sync.get(F.DEFAULTS);
    const text = (selection || "").trim().slice(0, 60);
    let author = "";
    if (id.endsWith("author")) {
      const d = lastPost && decided.get(keyOf(lastPost));
      author = (d && d.author) || (lastPost && authorOf(lastPost, readPost(lastPost).header)) || "";
      if (!author) return toast("Curator could not tell who wrote that post. Right-click on the post itself.");
    }
    const until = F.expiryFor(st.duration);
    const before = { keywords: st.keywords, mutedAuthors: st.mutedAuthors, highlights: st.highlights };
    const add = (list, item) => [...list.filter((x) => x.text.toLowerCase() !== item.text.toLowerCase()), item];
    let change, message;
    if (id === "ignore-text") { change = { keywords: add(st.keywords, { text, until }) }; message = `Ignoring posts with \u201c${text}\u201d${untilText(st.duration)}.`; }
    if (id === "show-text") { change = { highlights: add(st.highlights, { text }) }; message = `Always showing posts with \u201c${text}\u201d.`; }
    if (id === "ignore-author") { change = { mutedAuthors: add(st.mutedAuthors, { text: author, until }) }; message = `Muted ${author}${untilText(st.duration)}.`; }
    if (id === "show-author") { change = { highlights: add(st.highlights, { text: author }) }; message = `Always showing ${author}.`; }
    if (!change || (id.endsWith("text") && !text)) return;
    await chrome.storage.sync.set(change);
    toast(message, () => chrome.storage.sync.set(Object.fromEntries(Object.keys(change).map((k) => [k, before[k]]))));
  }

  // The menu asks for signals on this page and can jump to one; the right-click menu adds rules.
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg) return;
    if (msg.type === "fi-highlights") {
      const list = [];
      for (const el of document.querySelectorAll("[data-fi-hl]")) {
        const d = decided.get(keyOf(el));
        const snippet = d ? d.data.text.replace(/\s+/g, " ").trim().slice(0, 90) : "";
        list.push({ key: keyOf(el), why: el.dataset.fiHl, author: (d && d.author) || "", snippet });
      }
      reply({ list });
    } else if (msg.type === "fi-jump") {
      const el = [...document.querySelectorAll("[data-fi-hl]")].find((e) => keyOf(e) === msg.key);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      reply({ ok: !!el });
    } else if (msg.type === "fi-menu") {
      ruleFromMenu(msg.id, msg.text);
    }
  });

  let pending = null;
  new MutationObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; scan(); }, 250);
  }).observe(document.body, { childList: true, subtree: true });

  async function load() {
    settings = F.normalize(await chrome.storage.sync.get(F.DEFAULTS));
    version++;
    scan();
  }
  chrome.storage.onChanged.addListener((changes, area) => { if (area === "sync") load(); });
  load();
})();
