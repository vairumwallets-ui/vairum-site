/* Vairum dev feedback tool.
   Loaded only when the page is opened with ?feedback (turned off with ?nofeedback).
   Notes are kept in this browser's localStorage under "vairum-feedback". */
(function () {
  "use strict";
  var KEY = "vairum-feedback";
  var Z = 2147483000;
  var items = load();
  var picking = false, hoverEl = null, chosen = null, panelOpen = false;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} render(); }

  /* ---------- styles ---------- */
  var css = document.createElement("style");
  css.textContent = [
    ".vfb,.vfb *{box-sizing:border-box;font:13px/1.4 system-ui,-apple-system,'Segoe UI',sans-serif;color:#111;letter-spacing:0;text-transform:none}",
    ".vfb-tab{position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:" + Z + ";background:#e0452b;color:#fff;border:0;border-radius:8px 0 0 8px;padding:12px 8px;cursor:pointer;writing-mode:vertical-rl;font-weight:600;box-shadow:0 4px 18px rgba(0,0,0,.25)}",
    ".vfb-tab b{color:#fff;font-weight:700}",
    ".vfb-hl{position:absolute;z-index:" + (Z - 2) + ";pointer-events:none;outline:2px solid #e0452b;background:rgba(224,69,43,.10);border-radius:2px;transition:all .06s}",
    ".vfb-hl span{position:absolute;left:0;top:-20px;background:#e0452b;color:#fff;font-size:11px;padding:1px 6px;border-radius:3px;white-space:nowrap;max-width:80vw;overflow:hidden;text-overflow:ellipsis}",
    ".vfb-banner{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:" + Z + ";background:#111;color:#fff;padding:8px 12px;border-radius:8px;display:flex;gap:10px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.3)}",
    ".vfb-banner *{color:#fff}",
    ".vfb-btn{border:1px solid #bbb;background:#fff;border-radius:6px;padding:6px 10px;cursor:pointer;font-weight:600}",
    ".vfb-btn.p{background:#e0452b;border-color:#e0452b;color:#fff}",
    ".vfb-banner .vfb-btn{background:transparent;border-color:#666}",
    ".vfb-box{position:fixed;z-index:" + Z + ";width:min(360px,calc(100vw - 24px));background:#fff;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.3);padding:12px}",
    ".vfb-box textarea{width:100%;min-height:90px;border:1px solid #bbb;border-radius:6px;padding:8px;resize:vertical;margin:8px 0}",
    ".vfb-meta{font-size:11px;color:#555;word-break:break-word}",
    ".vfb-row{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}",
    ".vfb-pin{position:absolute;z-index:" + (Z - 1) + ";width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#e0452b;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35);border:2px solid #fff}",
    ".vfb-panel{position:fixed;right:12px;top:12px;bottom:12px;z-index:" + Z + ";width:min(380px,calc(100vw - 24px));background:#fff;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.3);display:flex;flex-direction:column}",
    ".vfb-panel h3{margin:0;font-weight:700;font-size:15px}",
    ".vfb-ph{padding:12px;border-bottom:1px solid #eee;display:flex;justify-content:space-between;align-items:center}",
    ".vfb-list{flex:1;overflow:auto;padding:8px 12px}",
    ".vfb-item{border-bottom:1px solid #eee;padding:8px 0}",
    ".vfb-item p{margin:4px 0;white-space:pre-wrap}",
    ".vfb-pf{padding:12px;border-top:1px solid #eee;display:flex;gap:6px;flex-wrap:wrap}",
    ".vfb-x{background:none;border:0;cursor:pointer;color:#a00;font-weight:600;padding:0 4px}"
  ].join("\n");
  document.head.appendChild(css);

  /* ---------- helpers ---------- */
  function el(tag, cls, html) { var e = document.createElement(tag); e.className = "vfb " + (cls || ""); if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function isOurs(n) { return n && n.closest && n.closest(".vfb"); }
  function clean(s, n) { s = (s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; }

  function selectorOf(node) {
    var parts = [];
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.id) { parts.unshift("#" + CSS.escape(node.id)); break; }
      var p = node.tagName.toLowerCase();
      var cls = [].filter.call(node.classList, function (c) { return c.indexOf("vfb") !== 0; });
      if (cls.length) p += "." + cls.slice(0, 2).map(CSS.escape).join(".");
      var parent = node.parentElement;
      if (parent) {
        var same = [].filter.call(parent.children, function (c) { return c.tagName === node.tagName; });
        if (same.length > 1) p += ":nth-of-type(" + (same.indexOf(node) + 1) + ")";
      }
      parts.unshift(p);
      node = parent;
    }
    return parts.join(" > ") || "body";
  }
  function label(node) {
    var t = node.tagName.toLowerCase();
    if (node.id) t += "#" + node.id;
    var c = [].filter.call(node.classList, function (x) { return x.indexOf("vfb") !== 0; })[0];
    if (c) t += "." + c;
    return t;
  }
  function sectionOf(node) {
    var s = node.closest("section,header,footer,nav,[id]");
    var name = s ? (s.id ? "#" + s.id : (s.getAttribute("aria-label") || s.tagName.toLowerCase())) : "page";
    var h = s && s.querySelector("h1,h2,h3");
    return clean(name + (h ? " — " + h.textContent : ""), 90);
  }
  function describe(node) {
    var r = node.getBoundingClientRect();
    var img = node.tagName === "IMG" ? node : node.querySelector("img");
    var svg = node.tagName.toLowerCase() === "svg" || node.closest("svg");
    return {
      selector: selectorOf(node),
      element: label(node),
      section: sectionOf(node),
      text: clean(node.innerText || node.textContent, 160),
      image: img ? (img.getAttribute("src") || "") + (img.alt ? " (alt: " + img.alt + ")" : "") : "",
      isSvg: !!svg,
      html: clean(node.outerHTML, 400),
      box: { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) },
      viewport: innerWidth + "x" + innerHeight
    };
  }

  /* ---------- floating tab ---------- */
  var tab = el("button", "vfb-tab");
  tab.type = "button";
  tab.addEventListener("click", function (e) { e.stopPropagation(); if (picking) stopPick(); else togglePanel(true); });
  document.body.appendChild(tab);

  /* ---------- picking ---------- */
  var hl = el("div", "vfb-hl", "<span></span>");
  var banner = el("div", "vfb-banner", "<span>Tap or click the part you want to comment on</span>");
  var cancelBtn = el("button", "vfb-btn", "Cancel"); cancelBtn.type = "button";
  cancelBtn.addEventListener("click", function (e) { e.stopPropagation(); stopPick(); });
  banner.appendChild(cancelBtn);

  function startPick() {
    closeBox(); togglePanel(false);
    picking = true;
    document.body.appendChild(banner);
    document.body.appendChild(hl); hl.style.display = "none";
    document.documentElement.style.cursor = "crosshair";
    render();
  }
  function stopPick() {
    picking = false; hoverEl = null;
    banner.remove(); hl.remove();
    document.documentElement.style.cursor = "";
    render();
  }
  function showHl(node) {
    var r = node.getBoundingClientRect();
    hl.style.display = "block";
    hl.style.left = r.left + scrollX + "px"; hl.style.top = r.top + scrollY + "px";
    hl.style.width = r.width + "px"; hl.style.height = r.height + "px";
    hl.firstChild.textContent = label(node);
    if (!hl.parentNode) document.body.appendChild(hl);
  }
  document.addEventListener("mousemove", function (e) {
    if (!picking || isOurs(e.target)) return;
    hoverEl = e.target; showHl(hoverEl);
  }, true);
  /* Block the page's own handlers while picking. Touch scrolling still works:
     a scroll ends in pointercancel, a tap ends in pointerup, which picks. */
  var swallowClickUntil = 0;
  ["pointerdown", "mousedown", "touchstart", "touchend", "pointerup", "mouseup", "click"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (type === "click" && Date.now() < swallowClickUntil && !isOurs(e.target)) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); return; }
      if (!picking || isOurs(e.target)) return;
      e.stopPropagation(); e.stopImmediatePropagation();
      if (type !== "touchstart" && type !== "pointerdown") e.preventDefault();
      if (type === "pointerup" || (type === "click" && picking)) {
        picking = false; swallowClickUntil = Date.now() + 700;
        banner.remove(); document.documentElement.style.cursor = "";
        var target = document.elementFromPoint(e.clientX, e.clientY) || e.target;
        if (isOurs(target)) target = e.target;
        openBox(target); render();
      }
    }, { capture: true, passive: false });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (picking) stopPick(); closeBox(); } });

  /* ---------- comment box ---------- */
  var box = null;
  function openBox(node) {
    chosen = node; showHl(node);
    closeBox(true);
    box = el("div", "vfb-box");
    box.innerHTML =
      '<div style="font-weight:700">Feedback #' + (items.length + 1) + '</div>' +
      '<div class="vfb-meta" data-meta></div>' +
      '<textarea placeholder="What is wrong here, or what should change?"></textarea>' +
      '<div class="vfb-row">' +
      '<button type="button" class="vfb-btn" data-a="wider">Select wider area</button>' +
      '<button type="button" class="vfb-btn" data-a="cancel">Cancel</button>' +
      '<button type="button" class="vfb-btn p" data-a="save">Save</button></div>';
    document.body.appendChild(box);
    updateMeta();
    var r = node.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight;
    var top = r.bottom + 10; if (top + bh > innerHeight - 10) top = Math.max(10, r.top - bh - 10);
    if (top < 10 || top + bh > innerHeight - 10) top = Math.max(10, (innerHeight - bh) / 2);
    box.style.top = top + "px";
    box.style.left = Math.min(Math.max(12, r.left), innerWidth - bw - 12) + "px";
    box.querySelector("textarea").focus({ preventScroll: true });
    box.addEventListener("click", function (e) {
      var a = e.target.getAttribute && e.target.getAttribute("data-a");
      if (a === "wider" && chosen.parentElement && chosen.parentElement !== document.body) { chosen = chosen.parentElement; showHl(chosen); updateMeta(); }
      if (a === "cancel") closeBox();
      if (a === "save") {
        var text = box.querySelector("textarea").value.trim();
        if (!text) { box.querySelector("textarea").focus(); return; }
        var d = describe(chosen);
        d.n = items.length ? items[items.length - 1].n + 1 : 1;
        d.comment = text; d.at = new Date().toISOString(); d.url = location.origin + location.pathname;
        items.push(d); save(); closeBox(); flash("Saved #" + d.n);
      }
    });
  }
  function updateMeta() {
    var d = describe(chosen);
    box.querySelector("[data-meta]").innerHTML = esc(d.element) + " in " + esc(d.section) + (d.text ? "<br>“" + esc(clean(d.text, 70)) + "”" : "");
  }
  function closeBox(keepHl) { if (box) { box.remove(); box = null; } if (!keepHl) { hl.remove(); chosen = null; } }

  function flash(msg) {
    var f = el("div", "vfb-banner", "<span>" + esc(msg) + "</span>");
    document.body.appendChild(f); setTimeout(function () { f.remove(); }, 1400);
  }

  /* ---------- pins ---------- */
  var pins = [];
  function drawPins() {
    pins.forEach(function (p) { p.remove(); }); pins = [];
    items.forEach(function (it) {
      var node = null; try { node = document.querySelector(it.selector); } catch (e) {}
      var x, y;
      if (node) { var r = node.getBoundingClientRect(); x = r.left + scrollX + 10; y = r.top + scrollY + 10; }
      else { x = it.box.x + 10; y = it.box.y + 10; }
      var p = el("div", "vfb-pin", String(it.n));
      p.title = it.comment;
      p.style.left = x + "px"; p.style.top = y + "px";
      p.addEventListener("click", function (e) { e.stopPropagation(); togglePanel(true, it.n); });
      document.body.appendChild(p); pins.push(p);
    });
  }
  addEventListener("resize", function () { drawPins(); });
  addEventListener("load", function () { drawPins(); });

  /* ---------- panel ---------- */
  var panel = null;
  function togglePanel(open, focusN) {
    panelOpen = open;
    if (panel) { panel.remove(); panel = null; }
    if (!open) return;
    panel = el("div", "vfb-panel");
    var list = items.map(function (it) {
      return '<div class="vfb-item" data-n="' + it.n + '"><div style="display:flex;justify-content:space-between"><b>#' + it.n + " " + esc(it.element) +
        '</b><button type="button" class="vfb-x" data-del="' + it.n + '">Delete</button></div>' +
        '<div class="vfb-meta">' + esc(it.section) + "</div><p>" + esc(it.comment) + "</p></div>";
    }).join("") || '<p class="vfb-meta">No feedback yet. Tap “Add feedback”, then tap any part of the page.</p>';
    panel.innerHTML =
      '<div class="vfb-ph"><h3>Site feedback (' + items.length + ')</h3><button type="button" class="vfb-btn" data-a="close">Close</button></div>' +
      '<div class="vfb-list">' + list + "</div>" +
      '<div class="vfb-pf"><button type="button" class="vfb-btn p" data-a="add">Add feedback</button>' +
      '<button type="button" class="vfb-btn" data-a="copy">Copy all</button>' +
      '<button type="button" class="vfb-btn" data-a="clear">Clear all</button></div>';
    document.body.appendChild(panel);
    if (focusN) { var f = panel.querySelector('[data-n="' + focusN + '"]'); if (f) { f.scrollIntoView({ block: "center" }); f.style.background = "#fff3ef"; } }
    panel.addEventListener("click", function (e) {
      var t = e.target, a = t.getAttribute("data-a"), del = t.getAttribute("data-del");
      if (a === "close") togglePanel(false);
      if (a === "add") startPick();
      if (a === "copy") copyAll(t);
      if (a === "clear" && confirm("Delete all " + items.length + " feedback notes on this device?")) { items = []; save(); togglePanel(true); }
      if (del) { items = items.filter(function (it) { return String(it.n) !== del; }); save(); togglePanel(true); }
    });
  }
  function copyAll(btn) {
    var txt = "VAIRUM SITE FEEDBACK (" + items.length + ")\n" + JSON.stringify(items, null, 1);
    var done = function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy all"; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
    function fallback() { var ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); }
  }

  function render() {
    tab.innerHTML = picking ? "Cancel" : "Feedback <b>" + items.length + "</b>";
    drawPins();
  }
  render();
  window.vairumFeedback = { all: function () { return items; } };
})();
