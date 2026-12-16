/* ==========================================================================
   Nonlinearity Trajectory Viewer — Serene Code-Evolution Explorer
   - 4 curated story cards + compact "All 16 runs" selector + 1-line summary
   - ONE crisp full-width score chart (adaptive Rounds|W, Linear|Log-log with
     clean r0 outlier clipping on both Rounds and W)
   - 2-column independent-scroll explorer (git-log round list + full round
     note + adaptive Code diff / Reasoning & log / Metrics inspector)
   - Zero outer-page scroll hijack, clean Markdown rendering, exact LCS diff
   ========================================================================== */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var IDX = window.OTEL_INDEX;
  if (!IDX || !IDX.runs) return;

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s === undefined || s === null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function svgEl(tag, attrs, parent, text) {
    var node = document.createElementNS(NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null && !(typeof attrs[k] === "number" && !Number.isFinite(attrs[k]))) {
          node.setAttribute(k, String(attrs[k]));
        }
      });
    }
    if (text !== undefined) node.textContent = String(text);
    if (parent) parent.appendChild(node);
    return node;
  }

  function prettyModel(slug) {
    if (!slug) return "";
    var map = {
      "claude-haiku-5-5": "Claude Haiku 5.5",
      "claude-sonnet-5-5": "Claude Sonnet 5.5",
      "claude-opus-5-5": "Claude Opus 5.5",
      "claude-opus-5-5 review + haiku-5-5": "Opus 5.5 review + Haiku 5.5",
      "gpt-6.1-terra": "GPT-6.1 Terra",
      "gpt-6.2-sol": "GPT-6.2 Sol",
      "gpt-6.1-sol": "GPT-6.1 Sol",
    };
    return map[slug] || slug;
  }

  function prettyBasin(b) {
    if (!b) return "";
    var map = {
      devfree: "Device-free",
      rank: "Row-by-row",
      bitmix: "Bit-mixer",
    };
    return map[b] || b;
  }

  function prettyScoreKey(key, axisMode) {
    if (!key || key === "mean_score") return axisMode ? "Score" : "score";
    if (key === "cycles") return axisMode ? "Cycles" : "cycles";
    if (key === "bytes/log") return "bytes/log";
    return key;
  }

  function prettyRunUnit(run, axisMode) {
    if (run && run.score_unit_note) {
      var u = String(run.score_unit_note);
      return axisMode ? (u.charAt(0).toUpperCase() + u.slice(1)) : u;
    }
    return prettyScoreKey(run && run.score_key, axisMode);
  }

  function getFloorLabel(run) {
    return (run && run.floor_label) ? String(run.floor_label) : "Agent floor";
  }

  function fmtAxisTick(v, step, isLog) {
    if (v === null || v === undefined || !Number.isFinite(v)) return "";
    var a = Math.abs(v);
    if (isLog) {
      if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
      if (a >= 1e4) return (v / 1e3).toFixed(0) + "k";
      if (a >= 1e3) return (v / 1e3).toFixed(1) + "k";
      if (a >= 10) return String(Math.round(v));
      if (a >= 1) return v.toFixed(1);
      return v.toFixed(2);
    }
    var st = (step && Number.isFinite(step) && step > 0) ? step : a;
    if (a >= 1e6 || (a >= 5e5 && st >= 1e5)) {
      var decM = st < 1e4 ? 3 : (st < 1e5 || (st < 1e6 && Math.abs(st % 1e5) > 1e-6)) ? 2 : st < 1e6 ? 1 : 0;
      return (v / 1e6).toFixed(decM) + "M";
    }
    if (a >= 1e5) {
      var decK = st < 100 ? 2 : st < 1000 ? 1 : 0;
      return (v / 1e3).toFixed(decK) + "k";
    }
    if (a >= 1000) {
      if (st < 1) return v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      return Math.round(v).toLocaleString("en-US");
    }
    if (st < 0.05) return v.toFixed(3);
    if (st < 0.5) return v.toFixed(2);
    if (st < 5) return v.toFixed(1);
    return String(Math.round(v));
  }

  function sanitizePath(p) {
    if (!p) return "";
    var s = String(p);
    var mem = s.match(/\/memory\/([^/]+)$/);
    if (mem) return "memory/" + mem[1];
    s = s.replace(/^\/tmp\/[^/]+\/projects\/[^/]+\//, "");
    s = s.replace(/^candidates\/\d+\//, "");
    return s;
  }

  function fmtNum(v, dec) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return "n/a";
    var n = Number(v);
    if (dec !== undefined) return n.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (Math.abs(n) >= 10000) return Math.round(n).toLocaleString("en-US");
    if (Math.abs(n) >= 100) return n.toLocaleString("en-US", { maximumFractionDigits: 1 });
    return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function fmtCompact(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return "";
    var a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + "M";
    if (a >= 1e4) return (v / 1e3).toFixed(0) + "k";
    if (a >= 1e3) return (v / 1e3).toFixed(1) + "k";
    if (a >= 10) return String(Math.round(v));
    if (a >= 1) return v.toFixed(1);
    return v.toFixed(2);
  }

  function fmtTok(n) {
    if (n === null || n === undefined) return "n/a";
    if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "k";
    return String(Math.round(n));
  }

  function fmtDur(s) {
    if (s === null || s === undefined) return "n/a";
    if (s >= 3600) return Math.floor(s / 3600) + "h " + Math.round((s % 3600) / 60) + "m";
    if (s >= 60) return Math.floor(s / 60) + "m " + Math.round(s % 60) + "s";
    return Number(s).toFixed(1) + "s";
  }

  function linearTicks(lo, hi, count) {
    count = count || 5;
    if (hi <= lo) return [lo];
    var span = hi - lo;
    var raw = span / Math.max(2, count - 1);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    var step = norm >= 5 ? 5 * mag : norm >= 2.5 ? 2.5 * mag : norm >= 2 ? 2 * mag : norm >= 1.5 ? 1.5 * mag : mag;
    var start = Math.ceil(lo / step) * step;
    var out = [];
    for (var v = start; v <= hi + step * 1e-6; v += step) out.push(Number(v.toPrecision(7)));
    return out;
  }

  function logTicks(lo, hi) {
    if (lo <= 0 || hi <= lo) return [Math.max(0.1, lo)];
    var e0 = Math.floor(Math.log10(lo));
    var e1 = Math.ceil(Math.log10(hi));
    var mults = (e1 - e0) <= 1 ? [1, 2, 3, 5] : (e1 - e0) <= 2 ? [1, 2, 5] : [1, 3];
    var out = [];
    for (var e = e0; e <= e1; e++) {
      for (var i = 0; i < mults.length; i++) {
        var v = Number((mults[i] * Math.pow(10, e)).toPrecision(6));
        if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
      }
    }
    return out.length >= 2 ? out : [lo, hi];
  }

  /* ------------------------------------------------------------------------
     Shared Light / Dark Theme Toggle (Light Default, Synced nl-theme)
     ------------------------------------------------------------------------ */
  function initTheme() {
    var root = document.documentElement;
    var btn = $("themeBtn");
    var tc = $("themeColor");
    if (!btn) return;
    function isDark() { return root.getAttribute("data-theme") === "dark"; }
    function sync() {
      var dark = isDark();
      var lbl = dark ? "Switch to light theme" : "Switch to dark theme";
      btn.setAttribute("aria-label", lbl);
      btn.title = lbl;
      if (tc) tc.content = dark ? "#0e1013" : "#f7f7f4";
    }
    sync();
    btn.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("nl-theme", next); } catch (e) {}
      sync();
    });
  }

  /* ------------------------------------------------------------------------
     Lightweight Markdown Renderer for Agent Logs (Clean, Safe, No Raw **)
     ------------------------------------------------------------------------ */
  function formatInlineMd(raw) {
    var s = esc(raw);
    s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    return s;
  }

  function renderCleanMarkdown(text) {
    if (!text) return "";
    var lines = String(text).replace(/\r\n/g, "\n").split("\n");
    var out = [];
    var inList = false;
    var para = [];

    function flushPara() {
      if (para.length) {
        out.push("<p>" + formatInlineMd(para.join(" ")) + "</p>");
        para = [];
      }
    }
    function closeList() {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
    }

    lines.forEach(function (ln) {
      var trimmed = ln.trim();
      if (!trimmed) {
        flushPara();
        closeList();
        return;
      }
      if (/^---+$/.test(trimmed)) {
        flushPara();
        closeList();
        out.push('<hr class="md-hr">');
        return;
      }
      var h1 = trimmed.match(/^#\s+(.*)$/);
      if (h1) {
        flushPara();
        closeList();
        out.push('<h4 class="md-h1">' + formatInlineMd(h1[1]) + "</h4>");
        return;
      }
      var h2 = trimmed.match(/^#{2,3}\s+(.*)$/);
      if (h2) {
        flushPara();
        closeList();
        out.push('<h5 class="md-h2">' + formatInlineMd(h2[1]) + "</h5>");
        return;
      }
      var bullet = trimmed.match(/^[-*]\s+(.*)$/);
      if (bullet) {
        flushPara();
        if (!inList) { out.push("<ul>"); inList = true; }
        out.push("<li>" + formatInlineMd(bullet[1]) + "</li>");
        return;
      }
      closeList();
      para.push(trimmed);
    });
    flushPara();
    closeList();
    return '<div class="md-body">' + out.join("") + "</div>";
  }

  function getInterventionMeta(sp) {
    if (!sp) return null;
    var kind = sp.intervention_kind || (sp.review_injected ? "review" : null);
    if (!kind) return null;
    if (kind === "human_hint") {
      return {
        kind: "human_hint",
        badge: "Hint injected",
        pillCls: "is-hint",
        tag: "HINT",
        tagCls: "t-hint",
        tabLabel: "Hint & log",
        openBtn: "Read full hint",
        refBtn: "Read Round-1 hint",
        refLabel: "Built on Round 1\u2019s structural hint",
        chartLabel: "hint",
        chartColor: "var(--c-teal)",
      };
    }
    if (kind === "placebo") {
      return {
        kind: "placebo",
        badge: "Placebo prompt",
        pillCls: "is-placebo",
        tag: "PLACEBO",
        tagCls: "t-placebo",
        tabLabel: "Placebo prompt & log",
        openBtn: "Read placebo prompt",
        refBtn: "Read Round-1 placebo prompt",
        refLabel: "Control arm: received a content-free placebo prompt in Round 1",
        chartLabel: "placebo",
        chartColor: "var(--muted)",
      };
    }
    var isOpus = kind === "opus_review";
    var isHaiku = kind === "haiku_review";
    return {
      kind: kind,
      badge: "Review injected",
      pillCls: "is-rev",
      tag: "REVIEW",
      tagCls: "t-rev",
      tabLabel: "Review memo & log",
      openBtn: "Read full review memo",
      refBtn: "Read Round-1 review memo",
      refLabel: isOpus
        ? "Built on Round 1\u2019s standalone Opus review memo"
        : isHaiku
          ? "Built on Round 1\u2019s standalone Haiku review memo"
          : "Built on Round 1\u2019s standalone review memo",
      chartLabel: "review",
      chartColor: "var(--c-purple)",
    };
  }

  function extractMemoExcerpt(sp) {
    if (!sp || !sp.intervention_text) return "";
    var lines = String(sp.intervention_text).replace(/\r\n/g, "\n").split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/^##\s+(.*)$/);
      if (m) return "Top proposal: " + m[1].replace(/\*\*|`/g, "");
    }
    for (var j = 0; j < lines.length; j++) {
      if (!lines[j].startsWith("#") && !lines[j].startsWith("A reviewer read your current code")) {
        return lines[j].replace(/\*\*|`/g, "");
      }
    }
    return lines[0] || "";
  }

  function findRunInterventionSpan(run) {
    if (!run || !run.spans) return null;
    for (var i = 0; i < run.spans.length; i++) {
      if (run.spans[i].intervention_text) return run.spans[i];
    }
    return null;
  }

  /* ------------------------------------------------------------------------
     Crisp Pointer Tooltip (Score Chart Only)
     ------------------------------------------------------------------------ */
  var tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);

  function showTip(evt, html) {
    tip.innerHTML = html;
    tip.classList.add("is-open");
    var pad = 12;
    var w = tip.offsetWidth || 180;
    var h = tip.offsetHeight || 52;
    var x = evt.clientX + 14;
    var y = evt.clientY - 12;
    if (x + w + pad > window.innerWidth) x = evt.clientX - w - 14;
    if (y + h + pad > window.innerHeight) y = window.innerHeight - h - pad;
    tip.style.left = Math.max(pad, x) + "px";
    tip.style.top = Math.max(pad, y) + "px";
  }
  function hideTip() { tip.classList.remove("is-open"); }

  /* ------------------------------------------------------------------------
     Exact LCS Line Diff & Lightweight Python Syntax Highlighting
     ------------------------------------------------------------------------ */
  var PY_KW = new Set([
    "def", "class", "return", "if", "elif", "else", "for", "while", "break", "continue",
    "in", "not", "and", "or", "is", "import", "from", "as", "with", "try", "except",
    "finally", "raise", "pass", "yield", "lambda", "assert", "None", "True", "False",
    "global", "nonlocal", "del", "async", "await"
  ]);
  var PY_BI = new Set([
    "range", "len", "int", "float", "str", "list", "dict", "set", "tuple", "min", "max",
    "sum", "sorted", "enumerate", "zip", "map", "filter", "abs", "round", "print", "open",
    "isinstance", "bytes", "bytearray", "any", "all", "math", "self"
  ]);
  var PY_RE = /(#.*$)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[A-Za-z_]\w*)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b0x[0-9a-fA-F]+\b)|(\b[A-Za-z_]\w*\b)/gm;

  function highlightPy(line) {
    if (!line) return "";
    var out = "", last = 0, m;
    PY_RE.lastIndex = 0;
    while ((m = PY_RE.exec(line)) !== null) {
      if (m.index > last) out += esc(line.slice(last, m.index));
      var tok = m[0];
      if (m[1]) out += '<span class="sy-cmt">' + esc(tok) + "</span>";
      else if (m[2]) out += '<span class="sy-str">' + esc(tok) + "</span>";
      else if (m[3]) out += '<span class="sy-dec">' + esc(tok) + "</span>";
      else if (m[4]) out += '<span class="sy-num">' + esc(tok) + "</span>";
      else if (PY_KW.has(tok)) out += '<span class="sy-kw">' + esc(tok) + "</span>";
      else if (PY_BI.has(tok)) out += '<span class="sy-bi">' + esc(tok) + "</span>";
      else out += esc(tok);
      last = m.index + tok.length;
    }
    if (last < line.length) out += esc(line.slice(last));
    return out;
  }

  function computeDiff(oldText, newText, ctx) {
    ctx = ctx === undefined ? 3 : ctx;
    var a = (oldText || "").split("\n");
    var b = (newText || "").split("\n");
    var n = a.length, m = b.length;

    var pre = 0;
    while (pre < n && pre < m && a[pre] === b[pre]) pre++;
    var suf = 0;
    while (suf < (n - pre) && suf < (m - pre) && a[n - 1 - suf] === b[m - 1 - suf]) suf++;

    var aMid = a.slice(pre, n - suf);
    var bMid = b.slice(pre, m - suf);
    var nm = aMid.length, mm = bMid.length;
    var ops = [];
    for (var i = 0; i < pre; i++) ops.push({ type: "eq", oldLn: i + 1, newLn: i + 1, text: a[i] });

    if (nm * mm <= 360000) {
      var dp = new Int32Array((nm + 1) * (mm + 1));
      var stride = mm + 1;
      for (var r = nm - 1; r >= 0; r--) {
        var row = r * stride, nrow = (r + 1) * stride;
        for (var c = mm - 1; c >= 0; c--) {
          if (aMid[r] === bMid[c]) dp[row + c] = dp[nrow + c + 1] + 1;
          else dp[row + c] = dp[nrow + c] >= dp[row + c + 1] ? dp[nrow + c] : dp[row + c + 1];
        }
      }
      var ii = 0, jj = 0;
      while (ii < nm && jj < mm) {
        if (aMid[ii] === bMid[jj]) {
          ops.push({ type: "eq", oldLn: pre + ii + 1, newLn: pre + jj + 1, text: aMid[ii] });
          ii++; jj++;
        } else if (dp[(ii + 1) * stride + jj] >= dp[ii * stride + (jj + 1)]) {
          ops.push({ type: "del", oldLn: pre + ii + 1, newLn: null, text: aMid[ii] });
          ii++;
        } else {
          ops.push({ type: "add", oldLn: null, newLn: pre + jj + 1, text: bMid[jj] });
          jj++;
        }
      }
      while (ii < nm) { ops.push({ type: "del", oldLn: pre + ii + 1, newLn: null, text: aMid[ii] }); ii++; }
      while (jj < mm) { ops.push({ type: "add", oldLn: null, newLn: pre + jj + 1, text: bMid[jj] }); jj++; }
    } else {
      for (var d = 0; d < nm; d++) ops.push({ type: "del", oldLn: pre + d + 1, newLn: null, text: aMid[d] });
      for (var u = 0; u < mm; u++) ops.push({ type: "add", oldLn: null, newLn: pre + u + 1, text: bMid[u] });
    }

    for (var s = 0; s < suf; s++) {
      ops.push({ type: "eq", oldLn: n - suf + s + 1, newLn: m - suf + s + 1, text: a[n - suf + s] });
    }

    var changed = [], added = 0, removed = 0;
    for (var k = 0; k < ops.length; k++) {
      if (ops[k].type === "add") added++;
      if (ops[k].type === "del") removed++;
      if (ops[k].type !== "eq") changed.push(k);
    }
    if (!changed.length) return { added: 0, removed: 0, hunks: [] };

    var keep = new Uint8Array(ops.length);
    changed.forEach(function (idx) {
      var lo = Math.max(0, idx - ctx), hi = Math.min(ops.length - 1, idx + ctx);
      for (var p = lo; p <= hi; p++) keep[p] = 1;
    });

    var hunks = [], cur = null;
    for (var q = 0; q < ops.length; q++) {
      if (keep[q]) {
        if (!cur) { cur = { ops: [] }; hunks.push(cur); }
        cur.ops.push(ops[q]);
      } else {
        cur = null;
      }
    }
    return { added: added, removed: removed, hunks: hunks };
  }

  function isLeadingDocstringHunk(hunk) {
    if (!hunk || !hunk.ops || !hunk.ops.length) return false;
    var first = hunk.ops[0];
    if ((first.oldLn || 99) > 3 && (first.newLn || 99) > 3) return false;
    if (!/^\s*("""|'''|#)/.test(first.text || "")) return false;
    return !hunk.ops.some(function (op) {
      return op.type !== "eq" && /^\s*(def\s+\w+\(|class\s+\w+|import\s+\w+|from\s+[\w.]+\s+import\s+)/.test(op.text);
    });
  }

  function pairSplit(ops) {
    var rows = [], i = 0;
    while (i < ops.length) {
      if (ops[i].type === "eq") {
        rows.push({ left: ops[i], right: ops[i] });
        i++;
      } else {
        var dels = [], adds = [];
        while (i < ops.length && ops[i].type !== "eq") {
          if (ops[i].type === "del") dels.push(ops[i]);
          else adds.push(ops[i]);
          i++;
        }
        var mx = Math.max(dels.length, adds.length);
        for (var k = 0; k < mx; k++) rows.push({ left: dels[k] || null, right: adds[k] || null });
      }
    }
    return rows;
  }

  /* ------------------------------------------------------------------------
     4 Curated Spotlight Stories + State Management
     ------------------------------------------------------------------------ */
  var STORIES = [
    {
      id: "tel-tr-14",
      title: "Telemetry: Review Leap",
      kind: "Python diffs",
      sub: "Same-model Haiku review jumps to device-free coding in Round 2 (6,929.5 \u2192 6,633.9 B, ending at 6,587.8 B).",
    },
    {
      id: "vliw-haiku-session",
      title: "VLIW Session Stall",
      kind: "Token log",
      sub: "Single Haiku session wears down and flattens at 1,180 cycles over 120 rounds.",
    },
    {
      id: "vliw-haiku-plateau",
      title: "VLIW Stall Refreshes",
      kind: "Token log",
      sub: "Clean refreshes on stall keep climbing across 220 rounds down to 1,014 cycles.",
    },
    {
      id: "vliw-team-sharing",
      title: "VLIW 4-Agent Sharing Team",
      kind: "4 peers",
      sub: "Four Haiku peers share verified code: Agent 3 breaks the 1,095 edge at r18 (1,086), then Agents 4 and 1 relay it to 1,064 cycles.",
    },
  ];

  var cache = new Map();
  if (window.EMBEDDED_RUNS) {
    Object.keys(window.EMBEDDED_RUNS).forEach(function (k) { cache.set(k, window.EMBEDDED_RUNS[k]); });
  }

  var EXCLUDED_RUNS = { "vliw-code-plateau": true, "vliw-code-single": true };
  var state = {
    manifest: IDX.runs.filter(function (r) { return !EXCLUDED_RUNS[r.id]; }),
    runId: "tel-tr-14",
    run: null,
    peerId: null,        // active peer id when run.peers exists
    round: 2,
    axisX: "rounds",     // "rounds" | "w"
    scale: "linear",     // "linear" | "loglog"
    filter: "all",       // "all" | "best" | "relay" | "refresh" | "stall"
    tab: "diff",         // "diff" | "reasoning" | "telemetry"
    diffMode: "unified", // "unified" | "split"
    diffBase: "prev",    // "prev" | "prev_best" | "baseline"
  };

  function isTeamRun(run) {
    return !!(run && Array.isArray(run.peers) && run.peers.length > 1);
  }

  function getActivePeer(run) {
    var r = run || state.run;
    if (!isTeamRun(r)) return null;
    for (var i = 0; i < r.peers.length; i++) {
      if (r.peers[i].id === state.peerId) return r.peers[i];
    }
    return r.peers[0];
  }

  function getActiveSpans(run) {
    var r = run || state.run;
    if (!r) return [];
    var p = getActivePeer(r);
    return p ? (p.spans || []) : (r.spans || []);
  }

  function hasW(run) {
    return !!(run && getActiveSpans(run).some(function (s) { return s.cum_w != null && s.cum_w > 0; }));
  }

  function hasMetrics(run) {
    return !!(run && getActiveSpans(run).some(function (s) {
      return (s.out != null && s.out > 0) || (s.thk != null && s.thk > 0) || s.usd != null || s.api != null;
    }));
  }

  function getSpan(rNum) {
    var spans = getActiveSpans(state.run);
    if (!spans.length) return null;
    for (var i = 0; i < spans.length; i++) {
      if (spans[i].r === rNum) return spans[i];
    }
    return spans[0] || null;
  }

  function syncUrl() {
    try {
      var u = new URL(window.location.href);
      u.searchParams.set("run", state.runId);
      if (isTeamRun(state.run) && state.peerId) u.searchParams.set("peer", state.peerId);
      else u.searchParams.delete("peer");
      u.searchParams.set("round", String(state.round));
      window.history.replaceState(null, "", u.pathname + "?" + u.searchParams.toString());
    } catch (e) {}
  }

  function renderRunSelectors() {
    var sel = $("runSelect");
    if (sel) {
      sel.innerHTML = "";
      var groups = new Map();
      var customRuns = state.manifest.filter(function (r) { return String(r.id).indexOf("custom-") === 0; });
      if (customRuns.length) groups.set("Uploaded custom runs", customRuns);
      state.manifest.forEach(function (r) {
        if (String(r.id).indexOf("custom-") === 0) return;
        var gName = r.group || (r.has_code ? "Full Python Code Diffs" : "Round Summaries & Token Logs");
        if (!groups.has(gName)) groups.set(gName, []);
        groups.get(gName).push(r);
      });
      groups.forEach(function (list, gName) {
        var og = document.createElement("optgroup");
        og.label = gName;
        list.forEach(function (r) {
          var opt = document.createElement("option");
          opt.value = r.id;
          opt.textContent = r.title;
          if (r.id === state.runId) opt.selected = true;
          og.appendChild(opt);
        });
        sel.appendChild(og);
      });
    }

    var cards = $("storyCards");
    if (cards) {
      cards.innerHTML = STORIES.map(function (st) {
        var active = st.id === state.runId;
        return (
          '<button type="button" class="story-card' + (active ? " is-active" : "") + '" data-run="' + esc(st.id) + '" aria-pressed="' + active + '">' +
            '<div class="story-card-top">' +
              '<span class="story-title">' + esc(st.title) + "</span>" +
              '<span class="story-kind">' + esc(st.kind) + "</span>" +
            "</div>" +
            '<span class="story-sub">' + esc(st.sub) + "</span>" +
          "</button>"
        );
      }).join("");
      cards.querySelectorAll("button[data-run]").forEach(function (b) {
        b.addEventListener("click", function () { selectRun(b.dataset.run, null); });
      });
    }
  }

  function fetchRun(id) {
    if (cache.has(id)) return Promise.resolve(cache.get(id));
    return fetch("../data/runs/" + encodeURIComponent(id) + ".json")
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.json();
      })
      .then(function (data) {
        cache.set(id, data);
        return data;
      });
  }

  function selectRun(id, requestedRound, requestedPeer) {
    state.runId = id;
    state.filter = "all";
    state.diffBase = "prev";
    renderRunSelectors();

    var body = $("inspBody");
    if (body && !cache.has(id)) body.innerHTML = '<div class="empty-state">Loading trajectory archive...</div>';

    fetchRun(id).then(function (run) {
      if (state.runId !== id) return;
      state.run = run;
      if (isTeamRun(run)) {
        var validPeer = requestedPeer && run.peers.some(function (p) { return p.id === requestedPeer; });
        state.peerId = validPeer ? requestedPeer : (run.default_peer || run.peers[0].id);
      } else {
        state.peerId = null;
      }
      if (!hasW(run)) state.axisX = "rounds";

      var spans = getActiveSpans(run);
      if (requestedRound !== null && requestedRound !== undefined && spans.some(function (s) { return s.r === requestedRound; })) {
        state.round = requestedRound;
      } else if (run.default_round != null && spans.some(function (s) { return s.r === run.default_round; })) {
        state.round = run.default_round;
      } else if (id === "tel-tr-14" && spans.some(function (s) { return s.r === 2; })) {
        state.round = 2;
      } else {
        var firstBest = spans.find(function (s) { return s.nb && s.r > 0; }) || spans[Math.min(1, spans.length - 1)];
        state.round = firstBest ? firstBest.r : 0;
      }

      state.tab = run.has_code ? "diff" : "reasoning";
      syncUrl();
      renderAll();
    }).catch(function (err) {
      if (body) body.innerHTML = '<div class="empty-state">Could not load run <code>' + esc(id) + "</code>: " + esc(err.message) + "</div>";
    });
  }

  function selectPeer(peerId, targetRound) {
    if (!isTeamRun(state.run)) return;
    if (!state.run.peers.some(function (p) { return p.id === peerId; })) return;
    state.peerId = peerId;
    var spans = getActiveSpans(state.run);
    if (targetRound != null && spans.some(function (s) { return s.r === targetRound; })) {
      state.round = targetRound;
    } else if (!spans.some(function (s) { return s.r === state.round; })) {
      var firstBest = spans.find(function (s) { return s.nb && s.r > 0; }) || spans[0];
      state.round = firstBest ? firstBest.r : 0;
    }
    syncUrl();
    renderAll();
  }

  function renderPeerBar() {
    var bar = $("peerBar");
    var r = state.run;
    if (!bar) return;
    if (!isTeamRun(r)) {
      bar.hidden = true;
      bar.innerHTML = "";
      return;
    }
    bar.hidden = false;
    var chips = r.peers.map(function (p) {
      var active = p.id === state.peerId;
      var tag = p.first_cross_r === 18
        ? '<span class="peer-tag">first &lt;1,095 (r18)</span>'
        : (p.first_cross_r != null ? '<span class="peer-score">r' + p.first_cross_r + " &lt;edge</span>" : "");
      return (
        '<button type="button" role="tab" class="peer-chip' + (active ? " is-active" : "") + '" ' +
          'data-peer="' + esc(p.id) + '" aria-selected="' + active + '" style="--peer-color:' + esc(p.color) + '">' +
          '<span class="peer-dot" aria-hidden="true"></span>' +
          "<span>" + esc(p.label) + " (" + esc(p.id) + ")</span>" +
          '<span class="peer-score">' + esc(fmtNum(p.best)) + "</span>" +
          tag +
        "</button>"
      );
    }).join("");
    bar.innerHTML =
      '<span class="peer-bar-lbl">4 sharing peers</span>' +
      chips +
      '<span class="peer-bar-hint">Click a peer or curve</span>';
    bar.querySelectorAll(".peer-chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pid = btn.dataset.peer;
        var peerObj = r.peers.find(function (p) { return p.id === pid; });
        var defaultR = (pid === "pq-a3" && peerObj && peerObj.first_cross_r) ? peerObj.first_cross_r : state.round;
        selectPeer(pid, defaultR);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Single Sleek 1-Line Summary Bar
     ------------------------------------------------------------------------ */
  function renderSummaryBar() {
    var el = $("summaryBar");
    var noteEl = $("summaryNote");
    var r = state.run;
    if (!el || !r) return;
    var s = r.summary || {};
    var spans = getActiveSpans(r);
    var unit = (r.score_unit_note || r.score_key) ? " " + prettyRunUnit(r, false) : "";
    var totalRounds = s.rounds != null ? s.rounds : Math.max(0, spans.length - 1);
    var wins = s.new_bests != null ? s.new_bests : spans.filter(function (sp) { return sp.nb; }).length;

    var items;
    if (isTeamRun(r)) {
      items = [
        "<strong>" + esc(r.task || "Run") + "</strong>",
        esc(prettyModel(r.model || "")),
        "<span><strong>" + esc(r.peers.length) + " sharing peers</strong> (30 rds each)</span>",
        "<span>" + esc(fmtNum(s.baseline)) + " &rarr; <strong>" + esc(fmtNum(s.best)) + "</strong>" + esc(unit) + " (crosses 1,095 edge)</span>",
        "<span>" + esc(s.team_relays || 0) + " peer-relay rounds &middot; " + esc(fmtTok(s.team_gen_tokens || s.gen_tokens)) + " team gen tokens</span>",
      ];
    } else {
      items = [
        "<strong>" + esc(r.task || "Run") + "</strong>",
        esc(prettyModel(r.model || "")),
        "<span>" + esc(fmtNum(s.baseline)) + " &rarr; <strong>" + esc(fmtNum(s.best)) + "</strong>" + esc(unit) + "</span>",
        "<span>" + esc(wins) + " / " + esc(totalRounds) + " winning rounds</span>",
      ];
      if (hasW(r) && s.gen_tokens != null) {
        items.push("<span>" + esc(fmtTok(s.gen_tokens)) + " gen tokens" + (s.sessions > 1 ? " &middot; " + esc(s.sessions) + " sessions" : "") + "</span>");
      } else if (r.has_code) {
        items.push("<span>" + esc(spans.length) + " Python snapshots (" + esc(r.code_file || "solution.py") + ")</span>");
      }
    }

    el.innerHTML = items.join('<span class="summary-sep" aria-hidden="true">&middot;</span>');

    if (noteEl) {
      if (s.note) {
        noteEl.textContent = "Note: " + String(s.note);
        noteEl.hidden = false;
      } else {
        noteEl.textContent = "";
        noteEl.hidden = true;
      }
    }
  }

  /* ------------------------------------------------------------------------
     ONE Generous Full-Width Score Trajectory Chart
     ------------------------------------------------------------------------ */
  function renderScoreChart() {
    var host = $("scoreChartHost");
    var titleEl = $("scoreChartTitle");
    var subEl = $("scoreChartSub");
    var r = state.run;
    if (!host || !r) return;

    var wOk = hasW(r);
    if (!wOk && state.axisX === "w") state.axisX = "rounds";

    var hasFloor = r.floor != null && r.lower_is_better;
    if (!hasFloor && state.scale === "loglog") state.scale = "linear";

    var axisXSeg = $("axisXSeg");
    if (axisXSeg) {
      axisXSeg.hidden = !wOk;
      axisXSeg.style.display = wOk ? "" : "none";
    }
    var scaleSeg = $("scaleSeg");
    if (scaleSeg) {
      scaleSeg.hidden = !hasFloor;
      scaleSeg.style.display = hasFloor ? "" : "none";
    }
    document.querySelectorAll("#axisXSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.x === state.axisX));
    });
    document.querySelectorAll("#scaleSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.scale === state.scale));
    });

    var teamMode = isTeamRun(r);
    var activePeer = getActivePeer(r);
    var activeColor = activePeer ? activePeer.color : "var(--c-blue)";
    var spans = getActiveSpans(r);
    var isLog = hasFloor && state.scale === "loglog";
    var useW = state.axisX === "w" && wOk;

    function buildSeriesPts(spanList) {
      var arr = [];
      (spanList || []).forEach(function (sp) {
        var yRaw = sp.best_after != null ? sp.best_after : sp.score;
        if (yRaw == null || !Number.isFinite(yRaw)) return;
        var xRaw = useW ? (sp.cum_w != null ? sp.cum_w / 1e6 : null) : sp.r;
        if (xRaw == null || !Number.isFinite(xRaw)) return;
        if (isLog && xRaw <= 0) return;
        var yPlot = (isLog && hasFloor) ? Math.max(0.5, yRaw - r.floor) : yRaw;
        if (isLog && yPlot <= 0) return;
        arr.push({
          r: sp.r, x: xRaw, y: yPlot, yRaw: yRaw,
          nb: Boolean(sp.nb), ref: Boolean(sp.refreshed), rev: Boolean(sp.review_injected),
          relay: Boolean(sp.relays && sp.relays.length), sp: sp,
        });
      });
      var clip = null;
      if (!isLog && arr.length >= 3 && arr[0].r === 0) {
        var y0 = arr[0].y, y1 = arr[1].y;
        if (r.lower_is_better && y1 > 0 && y0 > y1 * 4) {
          clip = arr[0];
          arr = arr.slice(1);
        }
      }
      return { pts: arr, clippedR0: clip };
    }

    var activeSeries = buildSeriesPts(spans);
    var pts = activeSeries.pts;
    var clippedR0 = activeSeries.clippedR0;
    var peerSeries = teamMode ? r.peers.map(function (p) {
      return { peer: p, pts: buildSeriesPts(p.spans).pts };
    }) : [];

    var flLabel = getFloorLabel(r);
    if (titleEl) {
      titleEl.textContent = teamMode
        ? (isLog ? "4-agent sharing team · gap to floor (log-log)" : "4-agent sharing team trajectories")
        : (isLog ? (hasFloor ? "Gap to " + flLabel.toLowerCase() + " (log-log)" : "Score trajectory (log-log)") : "Score trajectory");
    }
    if (subEl) {
      var xTxt = useW ? "Generated tokens W (M)" : "Round";
      var yTxt = isLog && hasFloor ? "L \u2212 " + flLabel + " (" + fmtNum(r.floor) + ")" : prettyRunUnit(r, true);
      subEl.textContent = xTxt + " vs. " + yTxt +
        (teamMode && activePeer ? " \u00B7 inspecting " + activePeer.label + " (" + activePeer.id + ")" : "") +
        (clippedR0 ? " \u00B7 r0 baseline " + fmtNum(clippedR0.yRaw) + " clipped" : "");
    }

    var W = 1060, H = 250, M = { t: 22, r: 28, b: 40, l: 68 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;

    host.innerHTML = "";
    if (!pts.length) {
      host.innerHTML = '<div class="empty-state">No numeric points available for this axis mode.</div>';
      return;
    }

    var allPts = teamMode ? peerSeries.reduce(function (acc, s) { return acc.concat(s.pts); }, []) : pts;
    var xs = allPts.map(function (p) { return p.x; });
    var ys = allPts.map(function (p) { return p.y; });
    var xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs);
    var yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys);

    if (isLog) {
      xMin = Math.max(1e-4, xMin * 0.9);
      xMax = Math.max(xMin * 1.2, xMax * 1.1);
      yMin = Math.max(0.4, yMin * 0.8);
      yMax = Math.max(yMin * 1.4, yMax * 1.2);
    } else {
      if (xMax === xMin) xMax = xMin + 1;
      var padY = (yMax - yMin) * 0.1 || Math.max(1, Math.abs(yMax) * 0.05);
      yMin -= padY;
      yMax += padY;
      if (hasFloor && r.floor >= yMin - padY * 2 && r.floor <= yMin) yMin = r.floor - padY * 0.35;
    }

    var lx0 = isLog ? Math.log10(xMin) : xMin, lx1 = isLog ? Math.log10(xMax) : xMax;
    var ly0 = isLog ? Math.log10(yMin) : yMin, ly1 = isLog ? Math.log10(yMax) : yMax;

    function xPx(v) {
      var u = isLog ? Math.log10(Math.max(1e-6, v)) : v;
      return M.l + ((u - lx0) / ((lx1 - lx0) || 1)) * IW;
    }
    function yPx(v) {
      var u = isLog ? Math.log10(Math.max(1e-6, v)) : v;
      return M.t + IH - ((u - ly0) / ((ly1 - ly0) || 1)) * IH;
    }

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Score trajectory chart" }, host);

    // Y gridlines & ticks (step-adaptive precision so labels never repeat)
    var yTicks = isLog ? logTicks(yMin, yMax) : linearTicks(yMin, yMax, 5);
    var yStep = yTicks.length >= 2 ? Math.abs(yTicks[1] - yTicks[0]) : Math.abs(yMax - yMin);
    yTicks.forEach(function (v) {
      var yy = yPx(v);
      if (yy < M.t - 2 || yy > M.t + IH + 2) return;
      svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, svg);
      svgEl("text", { class: "svg-tick", x: M.l - 9, y: yy + 3.5, "text-anchor": "end" }, svg, fmtAxisTick(v, yStep, isLog));
    });

    // X gridlines & ticks
    var xTicks = isLog ? logTicks(xMin, xMax) : linearTicks(xMin, xMax, 8);
    if (!useW && !isLog) {
      var seenX = {};
      xTicks = xTicks.map(function (v) { return Math.round(v); }).filter(function (v) {
        if (seenX[v]) return false;
        seenX[v] = true;
        return true;
      });
    }
    var xStep = xTicks.length >= 2 ? Math.abs(xTicks[1] - xTicks[0]) : Math.abs(xMax - xMin);
    xTicks.forEach(function (v) {
      var xx = xPx(v);
      if (xx < M.l - 2 || xx > M.l + IW + 2) return;
      svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M.t, y2: M.t + IH }, svg);
      svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 17, "text-anchor": "middle" }, svg, useW ? fmtAxisTick(v, xStep, isLog) + "M" : String(Math.round(v)));
    });

    // Axes & titles
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);
    svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 6, "text-anchor": "middle" }, svg,
      (useW ? "Cumulative generated tokens W (millions)" : "Round") + (isLog ? " (log)" : ""));
    svgEl("text", {
      class: "svg-axlbl", x: 16, y: M.t + IH / 2, "text-anchor": "middle",
      transform: "rotate(-90 16 " + (M.t + IH / 2) + ")",
    }, svg, isLog && hasFloor ? "Gap L \u2212 " + flLabel + " (log)" : prettyRunUnit(r, true) + (isLog ? " (log)" : ""));

    // Reference floor line (Coding ref on Telemetry, Agent floor on VLIW)
    if (!isLog && hasFloor && r.floor >= yMin && r.floor <= yMax) {
      var fy = yPx(r.floor);
      svgEl("line", { class: "svg-floor", x1: M.l, x2: M.l + IW, y1: fy, y2: fy }, svg);
      svgEl("text", {
        class: "svg-sublbl",
        x: teamMode ? (M.l + 6) : (M.l + IW - 4),
        y: teamMode ? (fy - 4) : (fy - 5),
        "text-anchor": teamMode ? "start" : "end",
        fill: "var(--c-blue)",
      }, svg, flLabel + " (" + fmtNum(r.floor) + ")");
    }

    // Solo hard-edge reference line for multi-agent sharing teams
    if (!isLog && teamMode && r.solo_edge != null && r.solo_edge >= yMin && r.solo_edge <= yMax) {
      var ey = yPx(r.solo_edge);
      svgEl("line", { x1: M.l, x2: M.l + IW, y1: ey, y2: ey, stroke: "var(--c-amber)", "stroke-width": "1.25", "stroke-dasharray": "5 4", "stroke-opacity": "0.8" }, svg);
      svgEl("text", { class: "svg-sublbl", x: M.l + 6, y: ey - 5, "text-anchor": "start", fill: "var(--c-amber)" }, svg, "Solo hard edge (" + fmtNum(r.solo_edge) + ")");
    }

    // Subtle vertical markers for refreshes and review/hint/placebo interventions
    var refCount = pts.filter(function (p) { return p.ref; }).length;
    var intCount = pts.filter(function (p) { return Boolean(getInterventionMeta(p.sp)); }).length;
    pts.forEach(function (p) {
      if (p.ref) {
        var rx = xPx(p.x);
        svgEl("line", { x1: rx, x2: rx, y1: M.t, y2: M.t + IH, stroke: "var(--c-teal)", "stroke-width": "1", "stroke-dasharray": "3 3", "stroke-opacity": "0.5" }, svg);
        if (refCount <= 6) {
          var rRight = rx > M.l + IW - 46;
          svgEl("text", {
            class: "svg-sublbl",
            x: (rRight ? rx - 3 : rx + 3).toFixed(1),
            y: M.t + 11,
            "text-anchor": rRight ? "end" : "start",
            fill: "var(--c-teal)",
          }, svg, "refresh");
        }
      }
      var im = getInterventionMeta(p.sp);
      if (im && im.chartLabel) {
        var vx = xPx(p.x);
        svgEl("line", { x1: vx, x2: vx, y1: M.t, y2: M.t + IH, stroke: im.chartColor, "stroke-width": "1.2", "stroke-dasharray": "3 3", "stroke-opacity": "0.7" }, svg);
        if (intCount <= 3) {
          var vRight = vx > M.l + IW - 64;
          svgEl("text", {
            class: "svg-sublbl",
            x: (vRight ? vx - 4 : vx + 4).toFixed(1),
            y: M.t + 11,
            "text-anchor": vRight ? "end" : "start",
            fill: im.chartColor,
          }, svg, im.chartLabel);
        }
      }
    });

    // Inactive peer lines (clickable to switch peers) in multi-agent team mode
    if (teamMode) {
      peerSeries.forEach(function (ps) {
        if (ps.peer.id === state.peerId || !ps.pts.length) return;
        var pd = ps.pts.map(function (p, i) { return (i ? "L" : "M") + xPx(p.x).toFixed(1) + "," + yPx(p.y).toFixed(1); }).join("");
        svgEl("path", { d: pd, fill: "none", stroke: ps.peer.color, "stroke-width": "1.6", "stroke-opacity": "0.48", "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);
      });
    }

    // Soft subtle area wash under active line
    var lineD = pts.map(function (p, i) { return (i ? "L" : "M") + xPx(p.x).toFixed(1) + "," + yPx(p.y).toFixed(1); }).join("");
    var areaD = lineD + "L" + xPx(pts[pts.length - 1].x).toFixed(1) + "," + (M.t + IH).toFixed(1) + "L" + xPx(pts[0].x).toFixed(1) + "," + (M.t + IH).toFixed(1) + "Z";
    svgEl("path", { d: areaD, fill: activeColor, "fill-opacity": teamMode ? "0.045" : "0.05" }, svg);
    svgEl("path", { d: lineD, fill: "none", stroke: activeColor, "stroke-width": teamMode ? "2.6" : "2.3", "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);

    // Selected round vertical crosshair + click-anywhere capture layer
    var selPt = pts.find(function (p) { return p.r === state.round; });
    if (selPt) {
      var sx = xPx(selPt.x);
      svgEl("line", { x1: sx, x2: sx, y1: M.t, y2: M.t + IH, stroke: "var(--accent)", "stroke-width": "1.1", "stroke-dasharray": "3 3", "stroke-opacity": "0.75" }, svg);
    }

    var hitRect = svgEl("rect", { x: M.l, y: M.t, width: IW, height: IH, fill: "transparent", style: "cursor:pointer" }, svg);
    hitRect.addEventListener("click", function (e) {
      var rect = svg.getBoundingClientRect();
      var mx = ((e.clientX - rect.left) / rect.width) * W;
      var nearest = pts[0], bestDist = Infinity;
      pts.forEach(function (p) {
        var dist = Math.abs(xPx(p.x) - mx);
        if (dist < bestDist) { bestDist = dist; nearest = p; }
      });
      if (nearest) selectRound(nearest.r, true);
    });

    // Clickable invisible hit paths for inactive peers (placed ABOVE hitRect so clicking any peer line switches to it!)
    if (teamMode) {
      peerSeries.forEach(function (ps) {
        if (ps.peer.id === state.peerId || !ps.pts.length) return;
        var pd = ps.pts.map(function (p, i) { return (i ? "L" : "M") + xPx(p.x).toFixed(1) + "," + yPx(p.y).toFixed(1); }).join("");
        var pHit = svgEl("path", { d: pd, fill: "none", stroke: "transparent", "stroke-width": "11", style: "cursor:pointer" }, svg);
        pHit.addEventListener("click", function (e) {
          e.stopPropagation();
          var rect = svg.getBoundingClientRect();
          var mx = ((e.clientX - rect.left) / rect.width) * W;
          var nearest = ps.pts[0], bestDist = Infinity;
          ps.pts.forEach(function (p) {
            var d = Math.abs(xPx(p.x) - mx);
            if (d < bestDist) { bestDist = d; nearest = p; }
          });
          selectPeer(ps.peer.id, nearest ? nearest.r : null);
        });
        pHit.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">' + esc(ps.peer.label) + " (" + esc(ps.peer.id) + ") \u00B7 Best " + esc(fmtNum(ps.peer.best)) + " " + esc(prettyRunUnit(r, false)) + "</div>" +
            '<div class="tip-m">Click curve to switch to ' + esc(ps.peer.label) + "</div>"
          );
        });
        pHit.addEventListener("mouseleave", hideTip);
      });

      // Milestone callout for Agent 3's first edge crossing (r18 -> 1,086)
      if (!isLog && r.team_callout) {
        var cs = peerSeries.find(function (ps) { return ps.peer.id === r.team_callout.peer; });
        var cp = cs && cs.pts.find(function (p) { return p.r === r.team_callout.round; });
        if (cp) {
          var ccx = xPx(cp.x), ccy = yPx(cp.y);
          var calloutG = svgEl("g", { style: "cursor:pointer" }, svg);
          svgEl("circle", { cx: ccx.toFixed(1), cy: ccy.toFixed(1), r: "5.2", fill: "var(--bg-2)", stroke: "var(--c-teal)", "stroke-width": "2.2" }, calloutG);
          svgEl("line", { x1: ccx.toFixed(1), y1: (ccy - 6).toFixed(1), x2: (ccx + 12).toFixed(1), y2: (M.t + 26).toFixed(1), stroke: "var(--c-teal)", "stroke-width": "1", "stroke-dasharray": "2 2" }, calloutG);
          svgEl("text", { class: "svg-sublbl", x: (ccx + 15).toFixed(1), y: (M.t + 29).toFixed(1), "text-anchor": "start", fill: "var(--c-teal)" }, calloutG, r.team_callout.label);
          calloutG.addEventListener("click", function (e) {
            e.stopPropagation();
            selectPeer(r.team_callout.peer, r.team_callout.round);
          });
        }
      }
    }

    // Clickable round dots for active peer/run
    pts.forEach(function (p) {
      var isSel = p.r === state.round;
      if (!isSel && !p.nb && !p.relay && pts.length > 55) return;
      var cx = xPx(p.x), cy = yPx(p.y);
      if (isSel) {
        svgEl("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: "10", fill: "var(--c-amber)", "fill-opacity": "0.2" }, svg);
      }
      var dot = svgEl("circle", {
        cx: cx.toFixed(1), cy: cy.toFixed(1),
        r: isSel ? "5.2" : (p.nb ? "3.6" : (p.relay ? "3.0" : "2.4")),
        fill: isSel ? "var(--c-amber)" : (p.nb ? activeColor : (p.relay ? "var(--c-teal)" : "var(--muted)")),
        stroke: "var(--bg-2)",
        "stroke-width": isSel ? "2" : "1.2",
        style: "cursor:pointer",
      }, svg);
      dot.addEventListener("click", function (e) {
        e.stopPropagation();
        selectRound(p.r, true);
      });
      dot.addEventListener("mousemove", function (e) {
        var candNote = (p.sp.score != null && p.sp.best_after != null && p.sp.score !== p.sp.best_after)
          ? " \u00B7 cand " + esc(fmtNum(p.sp.score))
          : "";
        var relayNote = (p.sp.relays && p.sp.relays.length)
          ? " \u00B7 relay \u2190 " + p.sp.relays.map(function (x) { return x.short; }).join(", ")
          : "";
        showTip(e,
          '<div class="tip-h">' + (activePeer ? esc(activePeer.label) + " \u00B7 " : "") + "Round " + esc(p.r) + (p.nb ? " \u00B7 New best" : p.r === 0 ? " \u00B7 Baseline" : "") + "</div>" +
          '<div class="tip-m">Best: ' + esc(fmtNum(p.yRaw)) + " " + esc(prettyRunUnit(r, false)) + candNote + relayNote +
          (p.sp.cum_w != null ? " \u00B7 W = " + esc(fmtTok(p.sp.cum_w)) : "") + "</div>"
        );
      });
      dot.addEventListener("mouseleave", hideTip);
    });
  }

  /* ------------------------------------------------------------------------
     Left Column: Compact Git-Log Round List (Independent Scroll Only!)
     ------------------------------------------------------------------------ */
  function getFilteredSpans(filterName) {
    var spans = getActiveSpans(state.run);
    var f = filterName || state.filter;
    if (f === "best") return spans.filter(function (s) { return Boolean(s.nb) || s.r === 0; });
    if (f === "relay") return spans.filter(function (s) { return Boolean(s.relays && s.relays.length); });
    if (f === "refresh") return spans.filter(function (s) { return Boolean(s.refreshed); });
    if (f === "stall") return spans.filter(function (s) { return !s.nb && s.r > 0 && (s.outcome === "unchanged" || (s.streak != null && s.streak >= 3)); });
    return spans;
  }

  function singleLineTitle(sp) {
    if (sp.desc) return String(sp.desc).replace(/\s+/g, " ").trim();
    if (sp.r === 0) return "Initial baseline commit";
    if (sp.refreshed) return "Context refreshed to new session";
    if (sp.outcome === "unchanged") return "No edit submitted";
    return "Round " + sp.r + " attempt";
  }

  function renderTimeline(scrollToSelected) {
    var list = $("timelineList");
    var cnt = $("tlCount");
    var r = state.run;
    if (!list || !r) return;

    var counts = {
      all: getActiveSpans(r).length,
      best: getFilteredSpans("best").length,
      relay: getFilteredSpans("relay").length,
      refresh: getFilteredSpans("refresh").length,
      stall: getFilteredSpans("stall").length,
    };
    if (state.filter !== "all" && counts[state.filter] === 0) state.filter = "all";

    document.querySelectorAll("#filterSeg button").forEach(function (b) {
      var f = b.dataset.filter;
      var hide = (f === "refresh" || f === "stall" || f === "relay") && counts[f] === 0;
      b.hidden = hide;
      b.style.display = hide ? "none" : "";
      b.setAttribute("aria-pressed", String(f === state.filter));
    });

    var rows = getFilteredSpans(state.filter);
    if (cnt) {
      if (state.filter === "all" && rows.length > 0 && rows[0].r === 0) {
        cnt.textContent = (rows.length - 1) + " rds (+ base)";
      } else {
        cnt.textContent = rows.length + " shown";
      }
    }

    if (!rows.length) {
      list.innerHTML = '<div class="empty-state">No rounds match this filter.</div>';
      return;
    }

    list.innerHTML = rows.map(function (sp) {
      var isSel = sp.r === state.round;
      var sc = sp.score != null ? fmtNum(sp.score) : "n/a";
      var deltaHtml = "";
      if (sp.delta != null && sp.delta !== 0) {
        var good = r.lower_is_better ? sp.delta < 0 : sp.delta > 0;
        var sign = sp.delta > 0 ? "+" : "\u2212";
        deltaHtml = '<span class="tl-delta ' + (good ? "is-good" : "is-bad") + '">' + sign + fmtNum(Math.abs(sp.delta)) + "</span>";
      }

      // At most 1-2 ultra-clean micro tags
      var im = getInterventionMeta(sp);
      var tag = "";
      if (sp.r === 0) tag = '<span class="tl-tag">BASE</span>';
      else if (im) tag = '<span class="tl-tag ' + im.tagCls + '">' + im.tag + "</span>";
      else if (sp.refreshed) tag = '<span class="tl-tag t-ref">REFRESH</span>';
      else if (sp.nb) tag = '<span class="tl-tag t-best">BEST</span>';
      else if (sp.outcome === "unchanged") tag = '<span class="tl-tag t-stop">STOP</span>';
      if (sp.relays && sp.relays.length) {
        var rShorts = sp.relays.map(function (x) { return x.short; }).join(",");
        tag += '<span class="tl-tag t-relay">&larr; ' + esc(rShorts) + "</span>";
      }

      var rLabel = "R" + (sp.r < 10 ? "0" + sp.r : String(sp.r));
      return (
        '<button type="button" class="tl-row' + (isSel ? " is-selected" : "") + '" role="option" aria-selected="' + isSel + '" data-r="' + esc(sp.r) + '">' +
          '<div class="tl-top">' +
            '<span class="tl-left"><span class="tl-rnd">' + esc(rLabel) + "</span>" + tag + "</span>" +
            '<span class="tl-right"><span class="tl-score">' + esc(sc) + "</span>" + deltaHtml + "</span>" +
          "</div>" +
          '<div class="tl-title">' + esc(singleLineTitle(sp)) + "</div>" +
        "</button>"
      );
    }).join("");

    list.querySelectorAll(".tl-row").forEach(function (btn) {
      btn.addEventListener("click", function () { selectRound(Number(btn.dataset.r), false); });
    });

    // Scroll ONLY inside timelineList; NEVER hijack outer page scroll!
    if (scrollToSelected) {
      var activeEl = list.querySelector(".tl-row.is-selected");
      if (activeEl) {
        var listRect = list.getBoundingClientRect();
        var itemRect = activeEl.getBoundingClientRect();
        var targetTop = list.scrollTop + (itemRect.top - listRect.top) - (list.clientHeight * 0.25);
        list.scrollTop = Math.max(0, targetTop);
      }
    }
  }

  /* ------------------------------------------------------------------------
     Right Column: Main Inspector (Code Diff / Reasoning & Log / Metrics)
     ------------------------------------------------------------------------ */
  function findBaseSpan(curSpan) {
    var spans = (state.run && state.run.spans) || [];
    var idx = spans.findIndex(function (s) { return s.r === curSpan.r; });
    if (idx <= 0) return null;
    if (state.diffBase === "baseline") return spans[0];
    if (state.diffBase === "prev_best") {
      for (var i = idx - 1; i >= 0; i--) {
        if (spans[i].nb || i === 0) return spans[i];
      }
    }
    return spans[idx - 1];
  }

  function buildMemoBanner(sp) {
    var r = state.run;
    if (sp && sp.intervention_text) {
      var im = getInterventionMeta(sp) || { kind: "review", openBtn: "Read full memo", badge: "Intervention" };
      var title = sp.intervention_title || im.badge;
      var excerpt = extractMemoExcerpt(sp);
      return (
        '<div class="memo-banner is-' + esc(im.kind) + '">' +
          '<div class="memo-banner-main">' +
            '<div class="memo-banner-kicker">' + esc(title) + "</div>" +
            '<div class="memo-excerpt">' + esc(excerpt) + "</div>" +
          "</div>" +
          '<button type="button" class="memo-open-btn" id="openMemoTabBtn">' + esc(im.openBtn) + " &rarr;</button>" +
        "</div>"
      );
    }
    if (sp && sp.r > 1) {
      var refSp = findRunInterventionSpan(r);
      if (refSp && refSp.r < sp.r) {
        var refIm = getInterventionMeta(refSp);
        if (refIm) {
          return (
            '<div class="memo-banner is-ref is-' + esc(refIm.kind) + '">' +
              '<div class="memo-banner-main"><div class="memo-ref-line">' + esc(refIm.refLabel) + "</div></div>" +
              '<button type="button" class="memo-open-btn" id="jumpMemoRoundBtn" data-jump-r="' + refSp.r + '">' + esc(refIm.refBtn) + " &rarr;</button>" +
            "</div>"
          );
        }
      }
    }
    return "";
  }

  function renderDiffView(sp) {
    var r = state.run;
    var file = r.code_file || "solution.py";
    var memoBannerHtml = buildMemoBanner(sp);

    if (!r.has_code || !sp.code) {
      return {
        html: memoBannerHtml + '<div class="empty-state">No source code snapshot attached for this round.</div>',
        jumpTargetId: null,
      };
    }

    var base = findBaseSpan(sp);
    if (!base || !base.code) {
      var lines = sp.code.split("\n");
      var rowsHtml = lines.map(function (ln, i) {
        return '<tr><td class="ln">' + (i + 1) + '</td><td class="mk"></td><td class="cd">' + highlightPy(ln) + "</td></tr>";
      }).join("");
      return {
        html:
          memoBannerHtml +
          '<div class="diff-file-bar">' +
            "<span>" + esc(file) + " &middot; Round " + esc(sp.r) + " (" + esc(lines.length) + " lines)</span>" +
            "<span>Baseline snapshot</span>" +
          "</div>" +
          '<div class="diff-scroll" id="diffScroll"><table class="diff-tbl"><tbody>' + rowsHtml + "</tbody></table></div>",
        jumpTargetId: null,
      };
    }

    var diff = computeDiff(base.code, sp.code, 3);
    if (!diff.hunks.length) {
      return {
        html: memoBannerHtml + '<div class="empty-state">No code changes between Round ' + esc(base.r) + " and Round " + esc(sp.r) + ".</div>",
        jumpTargetId: null,
      };
    }

    // Pick first real code change hunk (skip leading docstring-only hunk if another hunk exists)
    var jumpHunkIdx = (diff.hunks.length > 1 && isLeadingDocstringHunk(diff.hunks[0])) ? 1 : 0;
    var jumpTargetId = "diff-first-change";

    var headerHtml =
      memoBannerHtml +
      '<div class="diff-file-bar">' +
        "<span>" + esc(file) + " &middot; Round " + esc(base.r) + " &rarr; Round " + esc(sp.r) + "</span>" +
        '<span class="diff-file-right">' +
          '<button type="button" class="diff-jump-btn" id="jumpChangeBtn">Jump to first change &darr;</button>' +
          '<span><span class="diff-stat-add">+' + esc(diff.added) + '</span><span class="diff-stat-del">&minus;' + esc(diff.removed) + "</span></span>" +
        "</span>" +
      "</div>";

    var bodyHtml = "";
    if (state.diffMode === "split") {
      diff.hunks.forEach(function (h, hi) {
        var firstOp = h.ops[0];
        var idAttr = hi === jumpHunkIdx ? ' id="' + jumpTargetId + '"' : "";
        bodyHtml += '<tr class="r-hunk"' + idAttr + '><td colspan="6">@@ &minus;' + (firstOp.oldLn || 1) + " +" + (firstOp.newLn || 1) + " @@</td></tr>";
        pairSplit(h.ops).forEach(function (pair) {
          var L = pair.left, R = pair.right;
          var lCls = !L ? "c-empty" : L.type === "del" ? "c-del" : "";
          var rCls = !R ? "c-empty" : R.type === "add" ? "c-add" : "";
          bodyHtml +=
            "<tr>" +
              '<td class="ln ' + lCls + '">' + (L && L.oldLn ? L.oldLn : "") + "</td>" +
              '<td class="mk ' + lCls + '">' + (L && L.type === "del" ? "\u2212" : "") + "</td>" +
              '<td class="cd ' + lCls + '">' + (L ? highlightPy(L.text) : "") + "</td>" +
              '<td class="ln split-mid ' + rCls + '">' + (R && R.newLn ? R.newLn : "") + "</td>" +
              '<td class="mk ' + rCls + '">' + (R && R.type === "add" ? "+" : "") + "</td>" +
              '<td class="cd ' + rCls + '">' + (R ? highlightPy(R.text) : "") + "</td>" +
            "</tr>";
        });
      });
      return {
        html: headerHtml + '<div class="diff-scroll" id="diffScroll"><table class="diff-tbl is-split"><tbody>' + bodyHtml + "</tbody></table></div>",
        jumpTargetId: jumpTargetId,
      };
    }

    diff.hunks.forEach(function (h, hi) {
      var firstOp = h.ops[0];
      var idAttr = hi === jumpHunkIdx ? ' id="' + jumpTargetId + '"' : "";
      bodyHtml += '<tr class="r-hunk"' + idAttr + '><td colspan="4">@@ &minus;' + (firstOp.oldLn || 1) + " +" + (firstOp.newLn || 1) + " @@</td></tr>";
      h.ops.forEach(function (op) {
        var rCls = op.type === "add" ? "r-add" : op.type === "del" ? "r-del" : "";
        var sym = op.type === "add" ? "+" : op.type === "del" ? "\u2212" : " ";
        bodyHtml +=
          '<tr class="' + rCls + '">' +
            '<td class="ln">' + (op.oldLn || "") + "</td>" +
            '<td class="ln">' + (op.newLn || "") + "</td>" +
            '<td class="mk">' + sym + "</td>" +
            '<td class="cd">' + highlightPy(op.text) + "</td>" +
          "</tr>";
      });
    });

    return {
      html: headerHtml + '<div class="diff-scroll" id="diffScroll"><table class="diff-tbl"><tbody>' + bodyHtml + "</tbody></table></div>",
      jumpTargetId: jumpTargetId,
    };
  }

  function renderReasoningView(sp) {
    var r = state.run;
    var parts = [];
    var im = getInterventionMeta(sp);

    if (isTeamRun(r) && sp.relays && sp.relays.length) {
      var peerNames = sp.relays.map(function (x) {
        return x.label + " (" + x.peer + (x.round != null ? " r" + x.round : "") + ")";
      }).join(", ");
      var jumpBtns = sp.relays.map(function (x) {
        var lbl = "Inspect " + x.label + (x.round != null ? " r" + x.round : "");
        return '<button type="button" class="relay-jump-btn" data-jump-peer="' + esc(x.peer) + '" data-jump-round="' + (x.round != null ? esc(x.round) : "") + '">' + esc(lbl) + " &rarr;</button>";
      }).join("");
      parts.push(
        '<div class="relay-banner">' +
          '<div class="relay-banner-copy">' +
            '<div class="relay-banner-kicker">Peer code relay</div>' +
            '<div class="relay-banner-text">Built on shared findings from <strong>' + esc(peerNames) + "</strong></div>" +
          "</div>" +
          '<div class="relay-jump-group">' + jumpBtns + "</div>" +
        "</div>"
      );
    }

    if (sp.intervention_text) {
      var memoKind = im ? im.kind : "review";
      var memoTitle = sp.intervention_title || (im ? im.badge : "Injected prompt");
      parts.push(
        '<div class="log-card memo-card is-' + esc(memoKind) + '">' +
          '<div class="log-card-title">' + esc(memoTitle) + "</div>" +
          renderCleanMarkdown(sp.intervention_text) +
        "</div>"
      );
    }

    if (sp.last_text && String(sp.last_text).trim()) {
      parts.push(
        '<div class="log-card">' +
          '<div class="log-card-title">Agent round summary &amp; notes</div>' +
          renderCleanMarkdown(sp.last_text) +
        "</div>"
      );
    } else if (sp.desc && String(sp.desc).trim()) {
      var spans = (r && r.spans) || [];
      var curIdx = spans.findIndex(function (s) { return s.r === sp.r; });
      var prevSp = curIdx > 0 ? spans[curIdx - 1] : null;
      var transitionHtml = "";
      if (prevSp && prevSp.basin && sp.basin && prevSp.basin !== sp.basin) {
        transitionHtml =
          '<div class="pill-list" style="margin-top:0.65rem">' +
            '<span class="meta-pill is-transition">Basin transition: ' + esc(prettyBasin(prevSp.basin)) + " \u2192 " + esc(prettyBasin(sp.basin)) + "</span>" +
          "</div>";
      }
      var refLinkHtml = "";
      if (!sp.intervention_text && sp.r > 1) {
        var refSp = findRunInterventionSpan(r);
        if (refSp && refSp.r < sp.r) {
          var refIm = getInterventionMeta(refSp);
          if (refIm) {
            refLinkHtml =
              '<div class="memo-inline-link is-' + esc(refIm.kind) + '">' +
                '<button type="button" class="memo-open-btn" id="jumpMemoRoundBtn" data-jump-r="' + refSp.r + '">' + esc(refIm.refBtn) + " &rarr;</button>" +
              "</div>";
          }
        }
      }
      parts.push(
        '<div class="log-card">' +
          '<div class="log-card-title">Round summary</div>' +
          '<div class="md-body"><p>' + esc(String(sp.desc).trim()) + "</p></div>" +
          transitionHtml +
          refLinkHtml +
        "</div>"
      );
    }

    var unitTxt = (r.score_unit_note || r.score_key) ? " " + prettyRunUnit(r, false) : "";
    var outcomeMeta = [];
    var hasSeparateBest = sp.score != null && sp.best_after != null && sp.score !== sp.best_after;
    if (hasSeparateBest) {
      outcomeMeta.push('<span class="meta-pill">Candidate: ' + esc(fmtNum(sp.score) + unitTxt) + "</span>");
      outcomeMeta.push('<span class="meta-pill">Best so far: ' + esc(fmtNum(sp.best_after) + unitTxt) + "</span>");
    } else if (sp.score != null) {
      var lbl = sp.best_before != null
        ? fmtNum(sp.best_before) + " \u2192 " + fmtNum(sp.score) + unitTxt
        : fmtNum(sp.score) + unitTxt;
      outcomeMeta.push('<span class="meta-pill">Score (best): ' + esc(lbl) + "</span>");
    }
    if (sp.outcome) outcomeMeta.push('<span class="meta-pill">Outcome: ' + esc(String(sp.outcome).replace(/_/g, " ")) + "</span>");
    if (sp.diff_added != null && sp.diff_removed != null) {
      var totDiff = sp.diff_lines != null ? sp.diff_lines : (Number(sp.diff_added) + Number(sp.diff_removed));
      outcomeMeta.push('<span class="meta-pill">Diff lines: +' + esc(sp.diff_added) + " / \u2212" + esc(sp.diff_removed) + " (" + esc(totDiff) + " total)</span>");
    } else if (sp.diff_lines != null) {
      outcomeMeta.push('<span class="meta-pill">Changed lines: ' + esc(sp.diff_lines) + "</span>");
    }
    if (sp.basin) outcomeMeta.push('<span class="meta-pill">Basin: ' + esc(prettyBasin(sp.basin)) + "</span>");
    if (sp.age != null) outcomeMeta.push('<span class="meta-pill">Session turn: ' + esc(sp.age) + "</span>");

    parts.push(
      '<div class="log-card">' +
        '<div class="log-card-title">Verifier check</div>' +
        '<div class="pill-list">' + outcomeMeta.join("") + "</div>" +
      "</div>"
    );

    var edited = (sp.edited || []).map(sanitizePath).filter(Boolean);
    var toolKeys = sp.tools ? Object.keys(sp.tools) : [];
    if (edited.length || toolKeys.length) {
      var activityHtml = "";
      if (edited.length) {
        activityHtml += '<div class="pill-list" style="margin-bottom:' + (toolKeys.length ? "0.6rem" : "0") + '">' +
          edited.map(function (f) { return '<span class="meta-pill">' + esc(f) + "</span>"; }).join("") +
          "</div>";
      }
      if (toolKeys.length) {
        activityHtml += '<div class="pill-list">' +
          toolKeys.map(function (k) { return '<span class="meta-pill">' + esc(k) + " \u00D7 " + esc(sp.tools[k]) + "</span>"; }).join("") +
          "</div>";
      }
      parts.push(
        '<div class="log-card">' +
          '<div class="log-card-title">Files &amp; tool calls</div>' +
          activityHtml +
        "</div>"
      );
    }

    return '<div class="insp-scroll">' + parts.join("") + "</div>";
  }

  function renderMetricsView(sp) {
    var r = state.run;
    var cards = [];

    // Token breakdown bar when out/thk exist
    if (sp.out != null && sp.out > 0) {
      var thk = Math.min(sp.out, sp.thk || 0);
      var vis = Math.max(0, sp.out - thk);
      var pctThk = Math.round((thk / sp.out) * 100);
      var pctVis = 100 - pctThk;
      cards.push(
        '<div class="log-card">' +
          '<div class="log-card-title">Generated token split (this round)</div>' +
          '<div class="tok-bar-wrap">' +
            '<div class="tok-bar">' +
              '<div class="tok-seg-thk" style="width:' + pctThk + '%"></div>' +
              '<div class="tok-seg-vis" style="width:' + pctVis + '%"></div>' +
            "</div>" +
            '<div class="tok-bar-leg">' +
              '<span><span class="tok-dot" style="background:var(--c-blue)"></span>Thinking: ' + esc(fmtTok(thk)) + " (" + pctThk + "%)</span>" +
              '<span><span class="tok-dot" style="background:var(--c-teal)"></span>Visible output: ' + esc(fmtTok(vis)) + " (" + pctVis + "%)</span>" +
            "</div>" +
          "</div>" +
        "</div>"
      );
    }

    var pairs = [];
    function add(k, v) { if (v !== null && v !== undefined && v !== "") pairs.push([k, v]); }
    add("Generated tokens", sp.out != null ? fmtTok(sp.out) : null);
    add("Thinking tokens", sp.thk != null ? fmtTok(sp.thk) : null);
    add("Cumulative W", sp.cum_w != null ? fmtTok(sp.cum_w) : null);
    add("Session turn age", sp.age != null ? "turn " + sp.age : null);
    add("Stall streak", sp.streak != null ? String(sp.streak) : null);
    add("Round cost", sp.usd != null ? "$" + Number(sp.usd).toFixed(4) : null);
    add("Cumulative cost", sp.cum_usd != null ? "$" + Number(sp.cum_usd).toFixed(2) : null);
    add("API calls", sp.api != null ? String(sp.api) : null);
    add("Wall duration", sp.dur_s != null ? fmtDur(sp.dur_s) : null);
    add("Diff lines", (sp.diff_added != null && sp.diff_removed != null)
      ? ("+" + sp.diff_added + " / \u2212" + sp.diff_removed + " (" + (sp.diff_lines != null ? sp.diff_lines : (Number(sp.diff_added) + Number(sp.diff_removed))) + ")")
      : (sp.diff_lines != null ? String(sp.diff_lines) : null));
    add("Candidate score", sp.score != null ? fmtNum(sp.score) + ((r.score_unit_note || r.score_key) ? " " + prettyRunUnit(r, false) : "") : null);
    if (sp.best_after != null && sp.best_after !== sp.score) {
      add("Best so far", fmtNum(sp.best_after) + ((r.score_unit_note || r.score_key) ? " " + prettyRunUnit(r, false) : ""));
    }
    add("Model", prettyModel(r.model || ""));

    cards.push(
      '<div class="log-card">' +
        '<div class="log-card-title">Round telemetry</div>' +
        '<div class="kv-grid">' +
          pairs.map(function (p) {
            return '<div class="kv-cell"><div class="kv-k">' + esc(p[0]) + '</div><div class="kv-v">' + esc(p[1]) + "</div></div>";
          }).join("") +
        "</div>" +
      "</div>"
    );

    return '<div class="insp-scroll">' + cards.join("") + "</div>";
  }

  function renderInspector() {
    var r = state.run;
    var sp = getSpan(state.round);
    if (!r || !sp) return;

    var visible = getFilteredSpans(state.filter);
    var visIdx = visible.findIndex(function (s) { return s.r === sp.r; });

    // Clean header bar distinguishing candidate score vs best-so-far when they differ (e.g. to-14 r15)
    var unitLbl = (r.score_unit_note || r.score_key) ? " " + prettyRunUnit(r, false) : "";
    var headScorePart = "";
    if (sp.score != null && sp.best_after != null && sp.score !== sp.best_after) {
      headScorePart = " \u00B7 Candidate " + fmtNum(sp.score) + unitLbl + " \u00B7 Best so far " + fmtNum(sp.best_after);
    } else if (sp.score != null) {
      headScorePart = " \u00B7 " + fmtNum(sp.score) + unitLbl;
    }
    var activePeer = getActivePeer(r);
    var peerPrefix = activePeer ? (activePeer.label + " (" + activePeer.id + ") \u00B7 ") : "";
    $("inspTitle").textContent = peerPrefix + "Round " + sp.r + headScorePart;

    var deltaPill = $("inspDeltaPill");
    if (deltaPill) {
      if (sp.delta != null && sp.delta !== 0) {
        var good = r.lower_is_better ? sp.delta < 0 : sp.delta > 0;
        var sign = sp.delta > 0 ? "+" : "\u2212";
        deltaPill.textContent = sign + fmtNum(Math.abs(sp.delta));
        deltaPill.className = "insp-delta-pill " + (good ? "is-good" : "is-bad");
        deltaPill.hidden = false;
      } else {
        deltaPill.hidden = true;
      }
    }

    var im = getInterventionMeta(sp);
    var statusPill = $("inspStatusPill");
    if (statusPill) {
      var stLabel = "", stCls = "insp-status-pill";
      if (sp.r === 0) stLabel = "Baseline";
      else if (im) { stLabel = im.badge; stCls += " " + im.pillCls; }
      else if (sp.refreshed) { stLabel = "Context refreshed"; stCls += " is-ref"; }
      else if (sp.nb) { stLabel = "New best"; stCls += " is-best"; }
      else if (sp.outcome === "unchanged") stLabel = "No edit";
      statusPill.textContent = stLabel;
      statusPill.className = stCls;
      statusPill.hidden = !stLabel;
    }

    var logOnlyBadge = $("inspLogOnlyBadge");
    if (logOnlyBadge) {
      logOnlyBadge.hidden = Boolean(r.has_code) || String(r.id || "").indexOf("custom-") === 0;
    }

    var prevBtn = $("prevRoundBtn"), nextBtn = $("nextRoundBtn");
    if (prevBtn) prevBtn.disabled = visIdx <= 0;
    if (nextBtn) nextBtn.disabled = visIdx < 0 || visIdx >= visible.length - 1;

    // Full untruncated round note box
    var noteBox = $("inspNote");
    var noteTxt = $("inspNoteText");
    var basinEl = $("inspBasin");
    var fullDesc = sp.desc ? String(sp.desc).trim() : "";
    if (noteBox && noteTxt) {
      if (fullDesc) {
        noteTxt.textContent = fullDesc;
        noteBox.hidden = false;
      } else {
        noteBox.hidden = true;
      }
    }
    if (basinEl) {
      if (sp.basin) {
        basinEl.textContent = "Basin: " + prettyBasin(sp.basin);
        basinEl.className = "basin-pill" + (sp.basin === "devfree" ? " is-devfree" : "");
        basinEl.hidden = false;
      } else {
        basinEl.hidden = true;
      }
    }

    // Smart adaptive tabs: hide Code diff if no code; hide Metrics if no telemetry
    var metricsOk = hasMetrics(r);
    if (!r.has_code && state.tab === "diff") state.tab = "reasoning";
    if (!metricsOk && state.tab === "telemetry") state.tab = r.has_code ? "diff" : "reasoning";

    // Honest dynamic label for the second inspector tab
    var hasReasoning = Boolean(sp.last_text && String(sp.last_text).trim());
    var secondTabLabel = hasReasoning
      ? "Round notes & log"
      : sp.intervention_text
        ? (im ? im.tabLabel : "Review memo & log")
        : "Round summary & log";

    document.querySelectorAll("#inspTabSeg button").forEach(function (b) {
      var hide = (b.dataset.tab === "diff" && !r.has_code) || (b.dataset.tab === "telemetry" && !metricsOk);
      b.hidden = hide;
      b.style.display = hide ? "none" : "";
      if (b.dataset.tab === "reasoning") b.textContent = secondTabLabel;
      b.setAttribute("aria-selected", String(b.dataset.tab === state.tab));
    });

    var diffCtrls = $("diffCtrls");
    var showDiffCtrls = state.tab === "diff" && r.has_code && sp.r > 0;
    if (diffCtrls) diffCtrls.hidden = !showDiffCtrls;

    if (showDiffCtrls) {
      document.querySelectorAll("#diffModeSeg button").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.dmode === state.diffMode));
      });
      var sel = $("diffBaseSelect");
      if (sel) {
        sel.innerHTML =
          '<option value="prev">vs. Previous round</option>' +
          '<option value="prev_best">vs. Previous best</option>' +
          '<option value="baseline">vs. Round 0 baseline</option>';
        sel.value = state.diffBase;
      }
    }

    var body = $("inspBody");
    if (state.tab === "diff") {
      var res = renderDiffView(sp);
      body.innerHTML = res.html;
      if (res.jumpTargetId) {
        var jumpBtn = $("jumpChangeBtn");
        var scrollBox = $("diffScroll");
        var targetRow = $(res.jumpTargetId);
        if (jumpBtn && scrollBox && targetRow) {
          jumpBtn.addEventListener("click", function () {
            var boxRect = scrollBox.getBoundingClientRect();
            var rowRect = targetRow.getBoundingClientRect();
            scrollBox.scrollTop = Math.max(0, scrollBox.scrollTop + (rowRect.top - boxRect.top) - 8);
          });
        }
      }
    } else if (state.tab === "reasoning") {
      body.innerHTML = renderReasoningView(sp);
    } else {
      body.innerHTML = renderMetricsView(sp);
    }

    // Wire peer-relay jump buttons cleanly
    body.querySelectorAll(".relay-jump-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetPeer = btn.dataset.jumpPeer;
        var rawR = btn.dataset.jumpRound;
        var targetR = rawR !== "" && !Number.isNaN(Number(rawR)) ? Number(rawR) : null;
        selectPeer(targetPeer, targetR);
      });
    });

    // Wire memo banner & inline memo links cleanly
    var openMemoBtn = $("openMemoTabBtn");
    if (openMemoBtn) {
      openMemoBtn.addEventListener("click", function () {
        state.tab = "reasoning";
        renderInspector();
      });
    }
    var jumpMemoBtn = $("jumpMemoRoundBtn");
    if (jumpMemoBtn) {
      jumpMemoBtn.addEventListener("click", function () {
        var targetR = Number(jumpMemoBtn.dataset.jumpR);
        state.tab = "reasoning";
        selectRound(targetR, true);
      });
    }
  }

  function selectRound(rNum, scrollList) {
    state.round = rNum;
    if (state.filter !== "all") {
      var vis = getFilteredSpans(state.filter);
      if (!vis.some(function (s) { return s.r === rNum; })) {
        state.filter = "all";
        document.querySelectorAll("#filterSeg button").forEach(function (b) {
          b.setAttribute("aria-pressed", String(b.dataset.filter === "all"));
        });
      }
    }
    syncUrl();
    renderScoreChart();
    renderTimeline(scrollList);
    renderInspector();
  }

  function stepRound(dir) {
    var visible = getFilteredSpans(state.filter);
    if (!visible.length) return;
    var idx = visible.findIndex(function (s) { return s.r === state.round; });
    var next = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + dir));
    selectRound(visible[next].r, true);
  }

  function renderAll() {
    renderSummaryBar();
    renderPeerBar();
    renderScoreChart();
    renderTimeline(true);
    renderInspector();
  }

  /* ------------------------------------------------------------------------
     Local JSON / JSONL Upload Support (Safe Validation + Higher-Is-Better)
     ------------------------------------------------------------------------ */
  function normalizeUploadedSpan(d, idx) {
    function numOrNull(v) {
      if (v === null || v === undefined || v === "") return null;
      var n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    var rVal = numOrNull(d.r != null ? d.r : d.round);
    var sc = numOrNull(d.score != null ? d.score : (d.search_score != null ? d.search_score : d.sealed_score));
    var ba = numOrNull(d.best_after);
    var outTok = numOrNull(d.out != null ? d.out : d.output_tokens);
    var thkTok = numOrNull(d.thk != null ? d.thk : d.thinking_tokens);
    var genTok = numOrNull(d.generated_tokens);
    if (outTok == null && thkTok == null && genTok != null) outTok = genTok;
    var outcomeStr = d.outcome
      ? String(d.outcome)
      : (d.status && String(d.status) !== "ok"
          ? String(d.status)
          : (d.changed === false ? "unchanged" : ((d.nb || d.new_best) ? "new_best" : "edited_nogain")));
    return {
      r: rVal != null ? rVal : idx,
      age: numOrNull(d.age != null ? d.age : d.session_age) != null ? numOrNull(d.age != null ? d.age : d.session_age) : idx,
      streak: numOrNull(d.streak != null ? d.streak : d.losing_streak) != null ? numOrNull(d.streak != null ? d.streak : d.losing_streak) : 0,
      out: outTok,
      thk: thkTok,
      _gen: genTok != null ? genTok : ((outTok != null || thkTok != null) ? ((outTok || 0) + (thkTok || 0)) : null),
      cum_w: numOrNull(d.cum_w),
      usd: numOrNull(d.usd != null ? d.usd : d.cost_usd),
      cum_usd: numOrNull(d.cum_usd),
      api: numOrNull(d.api),
      dur_s: numOrNull(d.dur_s != null ? d.dur_s : d.duration_s),
      score: sc,
      best_before: numOrNull(d.best_before),
      best_after: ba,
      delta: numOrNull(d.delta),
      nb: Boolean(d.nb || d.new_best),
      refreshed: Boolean(d.refreshed),
      comp: Boolean(d.comp),
      review_injected: Boolean(d.review_injected),
      intervention_kind: d.intervention_kind ? String(d.intervention_kind) : null,
      intervention_title: d.intervention_title ? String(d.intervention_title) : null,
      intervention_text: d.intervention_text ? String(d.intervention_text) : null,
      outcome: outcomeStr,
      basin: d.basin ? String(d.basin) : null,
      desc: d.desc != null ? String(d.desc) : (d.description != null ? String(d.description) : (d.summary != null ? String(d.summary) : "")),
      last_text: d.last_text != null ? String(d.last_text) : "",
      code: typeof d.code === "string" ? d.code : null,
      diff_lines: numOrNull(d.diff_lines),
      diff_added: numOrNull(d.diff_added),
      diff_removed: numOrNull(d.diff_removed),
      edited: Array.isArray(d.edited) ? d.edited.map(String) : [],
      tools: (d.tools && typeof d.tools === "object" && !Array.isArray(d.tools)) ? d.tools : {},
      _sid: d.session_id ? String(d.session_id) : null,
    };
  }

  function inferLowerIsBetter(rawRows, spans) {
    for (var i = 0; i < rawRows.length; i++) {
      if (rawRows[i].lower_is_better !== undefined) return Boolean(rawRows[i].lower_is_better);
    }
    var taskHint = String((rawRows[0] && rawRows[0].task) || "").toLowerCase();
    if (taskHint.indexOf("ahc") >= 0) return false;
    if (taskHint === "vliw" || taskHint === "telemetry" || taskHint === "nanochat") return true;
    var nbDeltas = spans.filter(function (s) { return s.nb && s.delta != null && s.delta !== 0; }).map(function (s) { return s.delta; });
    if (nbDeltas.length) {
      if (nbDeltas.every(function (d) { return d > 0; })) return false;
      if (nbDeltas.every(function (d) { return d < 0; })) return true;
    }
    var bas = spans.map(function (s) { return s.best_after; }).filter(function (v) { return v != null; });
    if (bas.length >= 2) {
      if (bas[bas.length - 1] > bas[0]) return false;
      if (bas[bas.length - 1] < bas[0]) return true;
    }
    var nbScores = [];
    spans.forEach(function (s) { if (s.nb && s.score != null) nbScores.push(s.score); });
    if (nbScores.length >= 2) {
      if (nbScores[nbScores.length - 1] > nbScores[0]) return false;
      if (nbScores[nbScores.length - 1] < nbScores[0]) return true;
    }
    return true;
  }

  function finalizeUploadedSpans(spans, lowerIsBetter) {
    var runningBest = null;
    var cumW = 0, hasAnyW = false;
    var cumUsd = 0, hasAnyUsd = false;
    var prevSid = null;
    var sessions = 1;
    spans.forEach(function (s, i) {
      if (s._sid) {
        if (prevSid && s._sid !== prevSid) {
          s.refreshed = true;
          sessions += 1;
        }
        prevSid = s._sid;
      }
      if (s._gen != null) {
        cumW += s._gen;
        hasAnyW = true;
      }
      if (s.cum_w == null && hasAnyW) s.cum_w = cumW;
      if (s.usd != null) {
        cumUsd += s.usd;
        hasAnyUsd = true;
      }
      if (s.cum_usd == null && hasAnyUsd) s.cum_usd = Math.round(cumUsd * 10000) / 10000;
      if (s.best_before == null && runningBest != null) s.best_before = runningBest;
      if (s.score != null) {
        if (runningBest === null) runningBest = s.score;
        else if (lowerIsBetter ? s.score < runningBest : s.score > runningBest) runningBest = s.score;
      }
      if (s.best_after == null) s.best_after = runningBest;
      else runningBest = s.best_after;
      if (s.delta == null && s.score != null && s.best_before != null) {
        s.delta = Math.round((s.score - s.best_before) * 1000) / 1000;
      }
      delete s._gen;
      delete s._sid;
    });
    return sessions;
  }

  function parseCustomUpload(text, filename) {
    var trimmed = String(text || "").trim();
    if (!trimmed) throw new Error("Uploaded file is empty.");

    // 1. Try single JSON run object first (never crash JSONL files that also begin with "{")
    var parsedObj = null;
    try {
      var candidate = JSON.parse(trimmed);
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate) && Array.isArray(candidate.spans)) {
        parsedObj = candidate;
      }
    } catch (e) {
      parsedObj = null;
    }

    if (parsedObj) {
      if (!parsedObj.spans.length) throw new Error("Uploaded JSON contains an empty spans array.");
      var cleanSpans = parsedObj.spans.map(normalizeUploadedSpan);
      var lib = parsedObj.lower_is_better !== undefined ? Boolean(parsedObj.lower_is_better) : inferLowerIsBetter([parsedObj], cleanSpans);
      var sessObj = finalizeUploadedSpans(cleanSpans, lib);
      var scoresObj = cleanSpans.map(function (s) { return s.best_after; }).filter(function (v) { return v != null; });
      var bestObj = scoresObj.length ? (lib ? Math.min.apply(null, scoresObj) : Math.max.apply(null, scoresObj)) : null;
      var roundCountObj = cleanSpans[0].r === 0 ? Math.max(0, cleanSpans.length - 1) : cleanSpans.length;
      return {
        id: "custom-" + Date.now(),
        group: "Uploaded custom runs",
        title: parsedObj.title ? String(parsedObj.title) : ("Custom \u00B7 " + filename),
        task: parsedObj.task ? String(parsedObj.task) : "Custom upload",
        model: parsedObj.model ? String(parsedObj.model) : "local",
        score_key: parsedObj.score_key ? String(parsedObj.score_key) : "score",
        score_unit_note: parsedObj.score_unit_note ? String(parsedObj.score_unit_note) : null,
        lower_is_better: lib,
        floor: parsedObj.floor != null && Number.isFinite(Number(parsedObj.floor)) ? Number(parsedObj.floor) : null,
        floor_label: parsedObj.floor_label ? String(parsedObj.floor_label) : null,
        has_code: parsedObj.has_code !== undefined ? Boolean(parsedObj.has_code) : cleanSpans.some(function (s) { return Boolean(s.code); }),
        code_file: parsedObj.code_file ? String(parsedObj.code_file) : filename,
        summary: Object.assign({
          rounds: roundCountObj,
          baseline: scoresObj[0] != null ? scoresObj[0] : null,
          best: bestObj,
          new_bests: cleanSpans.filter(function (s) { return s.nb; }).length,
          sessions: sessObj,
        }, parsedObj.summary || {}),
        spans: cleanSpans,
      };
    }

    // 2. Parse line-delimited JSONL (supports published HF rounds.jsonl natively)
    var lines = trimmed.split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean);
    if (!lines.length) throw new Error("Uploaded file has no JSONL records.");
    var rawRows = lines.map(function (ln, idx) {
      try {
        var row = JSON.parse(ln);
        if (!row || typeof row !== "object") throw new Error("Row is not a JSON object");
        return row;
      } catch (err) {
        throw new Error("Line " + (idx + 1) + ": " + err.message);
      }
    });

    var spans = rawRows.map(normalizeUploadedSpan);
    if (!spans.length) throw new Error("Uploaded JSONL contains no valid round spans.");

    var lowerIsBetter = inferLowerIsBetter(rawRows, spans);
    var sessCount = finalizeUploadedSpans(spans, lowerIsBetter);

    var scores = spans.map(function (s) { return s.best_after; }).filter(function (v) { return v != null; });
    var bestScore = scores.length ? (lowerIsBetter ? Math.min.apply(null, scores) : Math.max.apply(null, scores)) : null;
    var firstKey = rawRows[0].score_key ? String(rawRows[0].score_key) : (String(rawRows[0].task || "").toLowerCase() === "ahc014" ? "mean_score" : "score");
    var roundCount = spans[0].r === 0 ? Math.max(0, spans.length - 1) : spans.length;
    var runLabel = rawRows[0].run_uid ? String(rawRows[0].run_uid) : (rawRows[0].run_id ? String(rawRows[0].run_id) : filename);

    return {
      id: "custom-" + Date.now(),
      group: "Uploaded custom runs",
      title: "Custom \u00B7 " + runLabel,
      task: rawRows[0].task ? String(rawRows[0].task) : "Custom upload",
      model: rawRows[0].model ? String(rawRows[0].model) : "local",
      score_key: firstKey,
      lower_is_better: lowerIsBetter,
      floor: null,
      has_code: spans.some(function (s) { return Boolean(s.code); }),
      code_file: filename,
      summary: {
        rounds: roundCount,
        baseline: scores[0] != null ? scores[0] : null,
        best: bestScore,
        new_bests: spans.filter(function (s) { return s.nb; }).length,
        sessions: sessCount,
      },
      spans: spans,
    };
  }

  /* ------------------------------------------------------------------------
     Events & Boot
     ------------------------------------------------------------------------ */
  function bindEvents() {
    var sel = $("runSelect");
    if (sel) sel.addEventListener("change", function () { selectRun(sel.value, null); });

    document.querySelectorAll("#axisXSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.axisX = b.dataset.x;
        renderScoreChart();
      });
    });

    document.querySelectorAll("#scaleSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.scale = b.dataset.scale;
        renderScoreChart();
      });
    });

    document.querySelectorAll("#filterSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.filter = b.dataset.filter;
        var visible = getFilteredSpans(state.filter);
        if (visible.length && !visible.some(function (s) { return s.r === state.round; })) {
          selectRound(visible[0].r, false);
        } else {
          renderTimeline(false);
          renderInspector();
        }
      });
    });

    document.querySelectorAll("#inspTabSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.tab = b.dataset.tab;
        renderInspector();
      });
    });

    document.querySelectorAll("#diffModeSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        state.diffMode = b.dataset.dmode;
        renderInspector();
      });
    });

    var baseSel = $("diffBaseSelect");
    if (baseSel) {
      baseSel.addEventListener("change", function () {
        state.diffBase = baseSel.value;
        renderInspector();
      });
    }

    var prevBtn = $("prevRoundBtn"), nextBtn = $("nextRoundBtn");
    if (prevBtn) prevBtn.addEventListener("click", function () { stepRound(-1); });
    if (nextBtn) nextBtn.addEventListener("click", function () { stepRound(1); });

    document.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" || e.key === "k") { e.preventDefault(); stepRound(-1); }
      else if (e.key === "ArrowRight" || e.key === "j") { e.preventDefault(); stepRound(1); }
    });

    var up = $("customUpload");
    var errBox = $("uploadError");
    if (up) {
      up.addEventListener("change", function () {
        var f = up.files && up.files[0];
        if (!f) return;
        if (errBox) { errBox.hidden = true; errBox.textContent = ""; }
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var parsed = parseCustomUpload(String(reader.result || ""), f.name);
            cache.set(parsed.id, parsed);
            state.manifest.unshift(parsed);
            selectRun(parsed.id, null);
          } catch (err) {
            if (errBox) {
              errBox.textContent = "Could not load " + f.name + ": " + err.message;
              errBox.hidden = false;
            }
          }
        };
        reader.readAsText(f);
        up.value = "";
      });
    }
  }

  function boot() {
    initTheme();
    bindEvents();

    var params = new URLSearchParams(window.location.search);
    var reqRun = params.get("run");
    var reqPeer = params.get("peer");
    var reqRoundRaw = params.get("round");
    var reqRound = reqRoundRaw !== null && reqRoundRaw !== "" && !Number.isNaN(Number(reqRoundRaw)) ? Number(reqRoundRaw) : null;

    var startId = state.manifest.some(function (r) { return r.id === reqRun; }) ? reqRun : "tel-tr-14";
    selectRun(startId, reqRound, reqPeer);

    if (reqRound !== null && window.innerWidth <= 980) {
      var scrollTarget = function () {
        var pane = document.querySelector(".insp-pane");
        if (pane) pane.scrollIntoView({ behavior: "auto", block: "start" });
      };
      setTimeout(scrollTarget, 180);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
