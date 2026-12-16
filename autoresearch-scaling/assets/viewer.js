/* ==========================================================================
   Nonlinearity Autoresearch Trajectory & Code Diff Viewer
   Supports URL deep-linking (?run=<id>&round=<n>), Linear & Log-Log score
   scaling, Rounds & Generated Tokens W axes, thinking/session-age telemetry,
   exact LCS Unified/Split Python diffs, smart jump to first code hunk,
   and local JSON inspection.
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

  function prettyModel(slug) {
    if (!slug) return "";
    var map = {
      "claude-haiku-5-5": "Claude Haiku 5.5",
      "claude-sonnet-5-5": "Claude Sonnet 5.5",
      "claude-opus-5-5": "Claude Opus 5.5",
      "gpt-6.1-terra": "GPT-6.1 Terra",
      "gpt-6.2-sol": "GPT-6.2 Sol",
      "gpt-6.1-sol": "GPT-6.1 Sol",
    };
    return map[slug] || slug;
  }

  function displayCodeFile(run) {
    var f = (run && run.code_file) || "solution.py";
    if (f === "codec.py") return "solver.py (codec)";
    return f;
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
    if (out.length < 2) return [lo, hi];
    return out;
  }

  /* ------------------------------------------------------------------------
     Shared Theme Toggle (Identical nl-theme Key)
     ------------------------------------------------------------------------ */
  function initTheme() {
    var root = document.documentElement;
    var btn = $("themeBtn");
    var tc = $("themeColor");
    var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    if (!btn) return;
    function sysDark() { return !!(mq && mq.matches); }
    function cur() {
      var t = root.getAttribute("data-theme");
      return t === "dark" || t === "light" ? t : (sysDark() ? "dark" : "light");
    }
    function sync() {
      var c = cur();
      var lbl = c === "dark" ? "Switch to light theme" : "Switch to dark theme";
      btn.setAttribute("aria-label", lbl);
      btn.title = lbl;
      if (tc) tc.content = c === "dark" ? "#0e1013" : "#f7f7f4";
    }
    sync();
    btn.addEventListener("click", function () {
      var next = cur() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("nl-theme", next); } catch (e) {}
      sync();
    });
    if (mq && mq.addEventListener) mq.addEventListener("change", sync);
  }

  /* ------------------------------------------------------------------------
     Floating Tooltip
     ------------------------------------------------------------------------ */
  var tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);

  function showTip(evt, html) {
    tip.innerHTML = html;
    tip.classList.add("is-open");
    var pad = 12;
    var w = tip.offsetWidth || 220;
    var h = tip.offsetHeight || 80;
    var x = evt.clientX + 14;
    var y = evt.clientY - 12;
    if (x + w + pad > window.innerWidth) x = evt.clientX - w - 14;
    if (y + h + pad > window.innerHeight) y = window.innerHeight - h - pad;
    if (x < pad) x = pad;
    if (y < pad) y = pad;
    tip.style.left = x + "px";
    tip.style.top = y + "px";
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

    var changed = [];
    var added = 0, removed = 0;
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
    var startsDoc = /^\s*("""|'''|#)/.test(first.text || "");
    if (!startsDoc) return false;
    var hasCodeStmt = hunk.ops.some(function (op) {
      return op.type !== "eq" && /^\s*(def\s+\w+\(|class\s+\w+|import\s+\w+|from\s+[\w.]+\s+import\s+)/.test(op.text);
    });
    return !hasCodeStmt;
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
        var max = Math.max(dels.length, adds.length);
        for (var k = 0; k < max; k++) rows.push({ left: dels[k] || null, right: adds[k] || null });
      }
    }
    return rows;
  }

  /* ------------------------------------------------------------------------
     Viewer State & Data Loading
     ------------------------------------------------------------------------ */
  var SHOWCASE = [
    { id: "tel-tr-14", label: "Telemetry: review breakthrough" },
    { id: "vliw-haiku-session", label: "VLIW: session stall" },
    { id: "vliw-haiku-plateau", label: "VLIW: stall refreshes" },
    { id: "ahc014-haiku-plateau", label: "AHC014: unblocked climb" },
  ];

  var cache = new Map();
  if (window.EMBEDDED_RUNS) {
    Object.keys(window.EMBEDDED_RUNS).forEach(function (k) {
      cache.set(k, window.EMBEDDED_RUNS[k]);
    });
  }

  var state = {
    manifest: IDX.runs.slice(),
    runId: "tel-tr-14",
    run: null,
    round: 2,
    axisX: "rounds",      // "rounds" | "w"
    scale: "linear",      // "linear" | "loglog"
    filter: "all",        // "all" | "best" | "refresh" | "stall"
    tab: "diff",          // "diff" | "reasoning" | "telemetry"
    diffMode: "unified",  // "unified" | "split"
    diffBase: "prev",     // "prev" | "prev_best" | "baseline"
    autoScrollCodeHunk: false,
  };

  function hasW(run) {
    return !!(run && run.spans && run.spans.some(function (s) { return s.cum_w != null && s.cum_w > 0; }));
  }

  function getSpan(r) {
    if (!state.run || !state.run.spans) return null;
    for (var i = 0; i < state.run.spans.length; i++) {
      if (state.run.spans[i].r === r) return state.run.spans[i];
    }
    return state.run.spans[0] || null;
  }

  function syncUrl() {
    try {
      var u = new URL(window.location.href);
      u.searchParams.set("run", state.runId);
      u.searchParams.set("round", String(state.round));
      window.history.replaceState(null, "", u.pathname + "?" + u.searchParams.toString());
    } catch (e) {}
  }

  function renderRunControls() {
    var sel = $("runSelect");
    var pills = $("quickPills");
    if (sel) {
      sel.innerHTML = "";
      var groups = new Map();
      state.manifest.forEach(function (r) {
        var g = r.group || r.task || "Runs";
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(r);
      });
      groups.forEach(function (list, gName) {
        var og = document.createElement("optgroup");
        og.label = gName;
        list.forEach(function (r) {
          var opt = document.createElement("option");
          opt.value = r.id;
          opt.textContent = (r.has_code ? "[Diff] " : "") + r.title;
          if (r.id === state.runId) opt.selected = true;
          og.appendChild(opt);
        });
        sel.appendChild(og);
      });
    }
    if (pills) {
      pills.innerHTML = SHOWCASE.map(function (s) {
        var cls = s.id === state.runId ? "chip-btn active" : "chip-btn";
        return '<button type="button" class="' + cls + '" data-run="' + esc(s.id) + '">' + esc(s.label) + "</button>";
      }).join("");
      pills.querySelectorAll("button[data-run]").forEach(function (b) {
        b.addEventListener("click", function () { selectRun(b.dataset.run, null, true); });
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

  function selectRun(id, requestedRound, autoScrollCode) {
    state.runId = id;
    state.filter = "all";
    state.diffBase = "prev";
    state.autoScrollCodeHunk = Boolean(autoScrollCode);
    renderRunControls();

    var body = $("inspBody");
    if (body && !cache.has(id)) body.innerHTML = '<div class="prose-card">Loading trajectory archive...</div>';

    fetchRun(id).then(function (run) {
      if (state.runId !== id) return;
      state.run = run;

      if (!hasW(run) && state.axisX === "w") state.axisX = "rounds";

      var spans = run.spans || [];
      if (requestedRound !== null && requestedRound !== undefined && spans.some(function (s) { return s.r === requestedRound; })) {
        state.round = requestedRound;
      } else if (id === "tel-tr-14" && spans.some(function (s) { return s.r === 2; })) {
        state.round = 2;
      } else {
        var firstBest = spans.find(function (s) { return s.nb && s.r > 0; }) || spans[Math.min(1, spans.length - 1)];
        state.round = firstBest ? firstBest.r : 0;
      }

      state.tab = "diff";
      syncUrl();
      renderAll();
    }).catch(function (err) {
      if (body) body.innerHTML = '<div class="prose-card">Could not load run <code>' + esc(id) + "</code>: " + esc(err.message) + "</div>";
    });
  }

  /* ------------------------------------------------------------------------
     KPI Strip
     ------------------------------------------------------------------------ */
  function renderKpis() {
    var el = $("kpiStrip");
    var r = state.run;
    if (!el || !r) return;
    var s = r.summary || {};
    var spans = r.spans || [];
    var refreshes = spans.filter(function (sp) { return sp.refreshed; }).length;
    var unit = r.score_key || "";

    var fifthK = hasW(r) ? "Generated tokens W" : "Code snapshots";
    var fifthV = hasW(r)
      ? fmtTok(s.gen_tokens) + (s.usd != null ? " ($" + Number(s.usd).toFixed(2) + ")" : "")
      : spans.length + " commits \u00B7 " + displayCodeFile(r);

    var modelLabel = prettyModel(r.model || "");
    var cells = [
      { k: "Task & model", v: (r.task || "") + " \u00B7 " + modelLabel, tip: (r.task || "") + " \u00B7 " + (r.model || "") },
      { k: "Baseline \u2192 best", v: fmtNum(s.baseline) + " \u2192 " + fmtNum(s.best) + (unit ? " " + unit : "") },
      { k: "New bests", v: (s.new_bests != null ? s.new_bests : 0) + " / " + (s.rounds != null ? s.rounds : spans.length) + (s.hit_rate != null ? " (" + s.hit_rate + "%)" : "") },
      { k: "Sessions / refreshes", v: (s.sessions || 1) + " sess" + (refreshes ? " \u00B7 " + refreshes + " fresh" : "") + (s.compactions ? " \u00B7 " + s.compactions + " compact" : "") },
      { k: fifthK, v: fifthV },
    ];
    el.innerHTML = cells.map(function (c) {
      return '<div class="kpi-cell"><div class="kpi-k">' + esc(c.k) + '</div><div class="kpi-v" title="' + esc(c.tip || c.v) + '">' + esc(c.v) + "</div></div>";
    }).join("");
  }

  /* ------------------------------------------------------------------------
     Chart 1: Best Score Trajectory (Linear / Log-Log + Rounds / W)
     ------------------------------------------------------------------------ */
  function renderScoreChart() {
    var host = $("scoreChartHost");
    var titleEl = $("scoreChartTitle");
    var subEl = $("scoreChartSub");
    var r = state.run;
    if (!host || !r) return;

    var wOk = hasW(r);
    document.querySelectorAll("#axisXSeg button").forEach(function (b) {
      var isW = b.dataset.x === "w";
      b.disabled = isW && !wOk;
      b.title = isW && !wOk ? "Token telemetry not recorded for this checkpoint run" : "";
      b.setAttribute("aria-pressed", String(b.dataset.x === state.axisX));
    });
    document.querySelectorAll("#scaleSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.scale === state.scale));
    });

    var spans = r.spans || [];
    var isLog = state.scale === "loglog";
    var useW = state.axisX === "w" && wOk;
    var hasFloor = r.floor != null && r.lower_is_better;

    var rawPts = [];
    spans.forEach(function (sp) {
      var yRaw = sp.best_after != null ? sp.best_after : sp.score;
      if (yRaw == null || !Number.isFinite(yRaw)) return;
      var xRaw = useW ? (sp.cum_w != null ? sp.cum_w / 1e6 : null) : sp.r;
      if (xRaw == null || !Number.isFinite(xRaw)) return;
      if (isLog && xRaw <= 0) return;
      var yPlot = (isLog && hasFloor) ? Math.max(0.5, yRaw - r.floor) : yRaw;
      if (isLog && yPlot <= 0) return;
      rawPts.push({ r: sp.r, x: xRaw, y: yPlot, yRaw: yRaw, nb: sp.nb, ref: sp.refreshed, sp: sp });
    });

    var droppedR0 = null;
    var pts = rawPts;
    if (!isLog && !useW && rawPts.length >= 3 && rawPts[0].r === 0) {
      var y0 = rawPts[0].y, y1 = rawPts[1].y;
      if (r.lower_is_better && y1 > 0 && y0 > y1 * 4) {
        droppedR0 = rawPts[0];
        pts = rawPts.slice(1);
      }
    }

    if (titleEl) {
      titleEl.textContent = isLog
        ? (hasFloor ? "Gap to agent floor (log-log)" : "Best score trajectory (log-log)")
        : "Best score trajectory";
    }
    if (subEl) {
      var xTxt = useW ? "Generated tokens W (M)" : "Round";
      var yTxt = isLog && hasFloor ? "L \u2212 L\u22C6 (" + fmtNum(r.floor) + ")" : (r.score_key || "score");
      subEl.textContent = xTxt + " vs. " + yTxt + (droppedR0 ? " \u00B7 r0 baseline " + fmtNum(droppedR0.yRaw) : "");
    }

    var W = 540, H = 228, M = { t: 18, r: 22, b: 40, l: 64 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;

    host.innerHTML = "";
    if (!pts.length) {
      host.innerHTML = '<div class="prose-card">No numeric score points available for this axis mode.</div>';
      return;
    }

    var xs = pts.map(function (p) { return p.x; });
    var ys = pts.map(function (p) { return p.y; });
    var xMin = Math.min.apply(null, xs), xMax = Math.max.apply(null, xs);
    var yMin = Math.min.apply(null, ys), yMax = Math.max.apply(null, ys);

    if (isLog) {
      xMin = Math.max(1e-4, xMin * 0.9);
      xMax = Math.max(xMin * 1.2, xMax * 1.12);
      yMin = Math.max(0.4, yMin * 0.8);
      yMax = Math.max(yMin * 1.4, yMax * 1.22);
    } else {
      if (xMax === xMin) xMax = xMin + 1;
      var padY = (yMax - yMin) * 0.09 || Math.max(1, Math.abs(yMax) * 0.05);
      yMin = yMin - padY;
      yMax = yMax + padY;
      if (hasFloor && r.floor >= yMin - padY * 2 && r.floor <= yMin) yMin = r.floor - padY * 0.35;
    }

    var lx0 = isLog ? Math.log10(xMin) : xMin, lx1 = isLog ? Math.log10(xMax) : xMax;
    var ly0 = isLog ? Math.log10(yMin) : yMin, ly1 = isLog ? Math.log10(yMax) : yMax;
    var xPx = function (v) {
      var u = isLog ? Math.log10(Math.max(1e-6, v)) : v;
      return M.l + ((u - lx0) / ((lx1 - lx0) || 1)) * IW;
    };
    var yPx = function (v) {
      var u = isLog ? Math.log10(Math.max(1e-6, v)) : v;
      return M.t + IH - ((u - ly0) / ((ly1 - ly0) || 1)) * IH;
    };

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Best score trajectory chart" }, host);

    var yTicks = isLog ? logTicks(yMin, yMax) : linearTicks(yMin, yMax, 5);
    yTicks.forEach(function (v) {
      var yy = yPx(v);
      if (yy < M.t - 2 || yy > M.t + IH + 2) return;
      svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, svg);
      svgEl("text", { class: "svg-tick", x: M.l - 8, y: yy + 3.5, "text-anchor": "end" }, svg, fmtCompact(v));
    });

    var xTicks = isLog ? logTicks(xMin, xMax) : linearTicks(xMin, xMax, 6);
    xTicks.forEach(function (v) {
      var xx = xPx(v);
      if (xx < M.l - 2 || xx > M.l + IW + 2) return;
      svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M.t, y2: M.t + IH }, svg);
      svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 16, "text-anchor": "middle" }, svg, useW ? fmtCompact(v) + "M" : fmtCompact(v));
    });

    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);

    svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 5, "text-anchor": "middle" }, svg,
      (useW ? "Generated tokens W (M)" : "Round") + (isLog ? " (log)" : ""));
    svgEl("text", {
      class: "svg-axlbl", x: 14, y: M.t + IH / 2, "text-anchor": "middle",
      transform: "rotate(-90 14 " + (M.t + IH / 2) + ")",
    }, svg, isLog && hasFloor ? "Gap L \u2212 L\u22C6 (log)" : (r.score_key || "Score") + (isLog ? " (log)" : ""));

    if (!isLog && hasFloor && r.floor >= yMin && r.floor <= yMax) {
      var fy = yPx(r.floor);
      svgEl("line", { class: "svg-floor", x1: M.l, x2: M.l + IW, y1: fy, y2: fy }, svg);
      svgEl("text", { class: "svg-sublbl", x: M.l + IW - 4, y: fy - 5, "text-anchor": "end", fill: "var(--c-blue)" }, svg, "Floor " + fmtNum(r.floor));
    }

    pts.forEach(function (p) {
      if (p.ref) {
        var rx = xPx(p.x);
        svgEl("line", { x1: rx, x2: rx, y1: M.t, y2: M.t + IH, stroke: "var(--c-teal)", "stroke-width": "1", "stroke-dasharray": "2 3", "stroke-opacity": "0.45" }, svg);
      }
    });

    var d = pts.map(function (p, i) { return (i ? "L" : "M") + xPx(p.x).toFixed(1) + "," + yPx(p.y).toFixed(1); }).join("");
    svgEl("path", { d: d, fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.2", "stroke-linecap": "round", "stroke-linejoin": "round" }, svg);

    var selPt = pts.find(function (p) { return p.r === state.round; });
    if (selPt) {
      var sx = xPx(selPt.x);
      svgEl("line", { x1: sx, x2: sx, y1: M.t, y2: M.t + IH, stroke: "var(--accent)", "stroke-width": "1.2", "stroke-dasharray": "3 3" }, svg);
    }

    pts.forEach(function (p) {
      var isSel = p.r === state.round;
      if (!isSel && !p.nb && pts.length > 45) return;
      var cx = xPx(p.x), cy = yPx(p.y);
      var dot = svgEl("circle", {
        cx: cx.toFixed(1), cy: cy.toFixed(1),
        r: isSel ? "5.2" : (p.nb ? "3.2" : "2.4"),
        fill: isSel ? "var(--c-amber)" : (p.nb ? "var(--c-blue)" : "var(--muted)"),
        stroke: "var(--bg-2)",
        "stroke-width": isSel ? "2" : "1.2",
        style: "cursor:pointer",
      }, svg);
      dot.addEventListener("click", function () { selectRound(p.r, true); });
      dot.addEventListener("mousemove", function (e) {
        showTip(e,
          '<div class="tip-h">Round ' + p.r + (p.nb ? " \u00B7 New best" : "") + "</div>" +
          '<div class="tip-row"><span class="tip-k">Best score</span><span class="tip-v">' + fmtNum(p.yRaw) + " " + esc(r.score_key || "") + "</span></div>" +
          (hasFloor ? '<div class="tip-row"><span class="tip-k">Gap to floor</span><span class="tip-v">' + fmtNum(p.yRaw - r.floor, 1) + "</span></div>" : "") +
          (p.sp.cum_w != null ? '<div class="tip-row"><span class="tip-k">Cum. W</span><span class="tip-v">' + fmtTok(p.sp.cum_w) + "</span></div>" : "")
        );
      });
      dot.addEventListener("mouseleave", hideTip);
    });

    var overlay = svgEl("rect", { x: M.l, y: M.t, width: IW, height: IH, fill: "transparent", style: "cursor:pointer" }, svg);
    svg.insertBefore(overlay, svg.querySelector("circle"));
    overlay.addEventListener("click", function (e) {
      var rect = svg.getBoundingClientRect();
      var mx = ((e.clientX - rect.left) / rect.width) * W;
      var best = pts[0], bestDist = Infinity;
      pts.forEach(function (p) {
        var dist = Math.abs(xPx(p.x) - mx);
        if (dist < bestDist) { bestDist = dist; best = p; }
      });
      if (best) selectRound(best.r, true);
    });
  }

  /* ------------------------------------------------------------------------
     Chart 2: Per-Round Thinking & Output / Session Age (or Code Edit Size)
     ------------------------------------------------------------------------ */
  function renderEffortChart() {
    var host = $("effortChartHost");
    var titleEl = $("effortChartTitle");
    var subEl = $("effortChartSub");
    var badgeEl = $("effortChartBadge");
    var r = state.run;
    if (!host || !r) return;

    var spans = (r.spans || []).filter(function (s) { return s.r > 0; });
    var hasTok = spans.some(function (s) { return s.out != null && s.out > 0; });

    var W = 540, H = 228, M = { t: 18, r: 44, b: 40, l: 58 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;

    host.innerHTML = "";
    if (!spans.length) {
      host.innerHTML = '<div class="prose-card">No per-round effort data.</div>';
      return;
    }

    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Per-round thinking, output, and session-age chart" }, host);

    if (hasTok) {
      if (titleEl) titleEl.textContent = "Per-round thinking & session age";
      if (subEl) subEl.textContent = "Blue: thinking \u00B7 Teal: visible output \u00B7 Amber line: session turn age";
      if (badgeEl) badgeEl.textContent = "tokens / round";

      var maxOut = Math.max.apply(null, spans.map(function (s) { return s.out || 0; }).concat([1000]));
      var maxAge = Math.max.apply(null, spans.map(function (s) { return s.age || 1; }).concat([5]));

      var yTok = function (v) { return M.t + IH - (v / (maxOut * 1.12)) * IH; };
      var yAge = function (v) { return M.t + IH - (v / (maxAge * 1.12)) * IH; };
      var slot = IW / spans.length;
      var bw = Math.max(1.6, Math.min(14, slot * 0.78));

      linearTicks(0, maxOut * 1.12, 5).forEach(function (v) {
        var yy = yTok(v);
        svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, svg);
        svgEl("text", { class: "svg-tick", x: M.l - 7, y: yy + 3.5, "text-anchor": "end" }, svg, fmtCompact(v));
      });
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);

      [0, Math.round(maxAge / 2), maxAge].forEach(function (a) {
        var yy = yAge(a);
        svgEl("text", { class: "svg-tick", x: M.l + IW + 6, y: yy + 3.5, fill: "var(--c-amber)" }, svg, "a" + a);
      });

      var agePts = [];
      spans.forEach(function (sp, idx) {
        var cx = M.l + slot * (idx + 0.5);
        var out = sp.out || 0;
        var thk = Math.min(out, sp.thk || 0);
        var vis = Math.max(0, out - thk);
        var isSel = sp.r === state.round;

        if (sp.refreshed) {
          svgEl("line", { x1: cx - slot / 2, x2: cx - slot / 2, y1: M.t, y2: M.t + IH, stroke: "var(--c-teal)", "stroke-width": "1", "stroke-dasharray": "2 3", "stroke-opacity": "0.55" }, svg);
        }
        if (isSel) {
          svgEl("rect", { x: (cx - Math.max(bw, 5) / 2 - 1).toFixed(1), y: M.t, width: (Math.max(bw, 5) + 2).toFixed(1), height: IH, fill: "var(--accent-wash)" }, svg);
        }

        var y0 = yTok(0), yT = yTok(thk), yO = yTok(out);
        var g = svgEl("g", { style: "cursor:pointer" }, svg);
        if (thk > 0) svgEl("rect", { x: (cx - bw / 2).toFixed(1), y: yT.toFixed(1), width: bw.toFixed(1), height: Math.max(1, y0 - yT).toFixed(1), fill: "var(--c-blue)", "fill-opacity": isSel ? "1" : "0.82" }, g);
        if (vis > 0) svgEl("rect", { x: (cx - bw / 2).toFixed(1), y: yO.toFixed(1), width: bw.toFixed(1), height: Math.max(1, yT - yO).toFixed(1), fill: "var(--c-teal)", "fill-opacity": isSel ? "1" : "0.78" }, g);
        svgEl("rect", { x: (cx - slot / 2).toFixed(1), y: M.t, width: slot.toFixed(1), height: IH, fill: "transparent" }, g);

        g.addEventListener("click", function () { selectRound(sp.r, true); });
        g.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">Round ' + sp.r + (sp.refreshed ? " \u00B7 Clean refresh" : "") + "</div>" +
            '<div class="tip-row"><span class="tip-k">Thinking tokens</span><span class="tip-v">' + fmtTok(thk) + "</span></div>" +
            '<div class="tip-row"><span class="tip-k">Visible output</span><span class="tip-v">' + fmtTok(vis) + "</span></div>" +
            '<div class="tip-row"><span class="tip-k">Session age</span><span class="tip-v">turn ' + (sp.age || 0) + "</span></div>" +
            (sp.usd != null ? '<div class="tip-row"><span class="tip-k">Round cost</span><span class="tip-v">$' + Number(sp.usd).toFixed(3) + "</span></div>" : "")
          );
        });
        g.addEventListener("mouseleave", hideTip);

        agePts.push([cx, yAge(sp.age || 0), sp.refreshed]);
      });

      var ageD = "";
      agePts.forEach(function (pt, i) {
        var cmd = (i === 0 || pt[2]) ? "M" : "L";
        ageD += cmd + pt[0].toFixed(1) + "," + pt[1].toFixed(1);
      });
      svgEl("path", { d: ageD, fill: "none", stroke: "var(--c-amber)", "stroke-width": "1.45", "stroke-opacity": "0.85", "pointer-events": "none" }, svg);

      svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 5, "text-anchor": "middle" }, svg, "Round");
      svgEl("text", { class: "svg-axlbl", x: 14, y: M.t + IH / 2, "text-anchor": "middle", transform: "rotate(-90 14 " + (M.t + IH / 2) + ")" }, svg, "Generated tokens");
    } else {
      if (titleEl) titleEl.textContent = "Per-round code edit size";
      if (subEl) subEl.textContent = "Changed lines per round \u00B7 Teal = new best";
      if (badgeEl) badgeEl.textContent = "diff lines / round";

      var maxD = Math.max.apply(null, spans.map(function (s) { return s.diff_lines || 0; }).concat([10]));
      var yD = function (v) { return M.t + IH - (v / (maxD * 1.18)) * IH; };
      var slot2 = IW / spans.length;
      var bw2 = Math.max(4, Math.min(26, slot2 * 0.68));

      linearTicks(0, maxD * 1.18, 5).forEach(function (v) {
        var yy = yD(v);
        svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, svg);
        svgEl("text", { class: "svg-tick", x: M.l - 7, y: yy + 3.5, "text-anchor": "end" }, svg, fmtCompact(v));
      });
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);

      spans.forEach(function (sp, idx) {
        var cx = M.l + slot2 * (idx + 0.5);
        var dl = sp.diff_lines || 0;
        var isSel = sp.r === state.round;
        if (isSel) svgEl("rect", { x: (cx - bw2 / 2 - 3).toFixed(1), y: M.t, width: (bw2 + 6).toFixed(1), height: IH, rx: 3, fill: "var(--accent-wash)" }, svg);
        var g = svgEl("g", { style: "cursor:pointer" }, svg);
        svgEl("rect", {
          x: (cx - bw2 / 2).toFixed(1),
          y: yD(dl).toFixed(1),
          width: bw2.toFixed(1),
          height: Math.max(2, yD(0) - yD(dl)).toFixed(1),
          rx: 2.5,
          fill: isSel ? "var(--c-amber)" : (sp.nb ? "var(--c-teal)" : "var(--c-slate)"),
          "fill-opacity": isSel ? "1" : "0.82",
        }, g);
        svgEl("text", { class: "svg-tick", x: cx.toFixed(1), y: M.t + IH + 16, "text-anchor": "middle" }, g, spans.length <= 20 || idx % 3 === 0 ? "r" + sp.r : "");
        svgEl("rect", { x: (cx - slot2 / 2).toFixed(1), y: M.t, width: slot2.toFixed(1), height: IH, fill: "transparent" }, g);

        g.addEventListener("click", function () { selectRound(sp.r, true); });
        g.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">Round ' + sp.r + (sp.nb ? " \u00B7 New best" : "") + "</div>" +
            '<div class="tip-row"><span class="tip-k">Diff lines</span><span class="tip-v">' + dl + " lines</span></div>" +
            (sp.nlines != null ? '<div class="tip-row"><span class="tip-k">Total lines</span><span class="tip-v">' + sp.nlines + "</span></div>" : "") +
            (sp.basin ? '<div class="tip-row"><span class="tip-k">Basin</span><span class="tip-v">' + esc(sp.basin) + "</span></div>" : "")
          );
        });
        g.addEventListener("mouseleave", hideTip);
      });

      svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 5, "text-anchor": "middle" }, svg, "Checkpoint round");
      svgEl("text", { class: "svg-axlbl", x: 14, y: M.t + IH / 2, "text-anchor": "middle", transform: "rotate(-90 14 " + (M.t + IH / 2) + ")" }, svg, "Lines changed");
    }
  }

  /* ------------------------------------------------------------------------
     Left Pane: Round Timeline
     ------------------------------------------------------------------------ */
  function getFilteredSpans() {
    var spans = (state.run && state.run.spans) || [];
    if (state.filter === "best") return spans.filter(function (s) { return s.nb || s.r === 0; });
    if (state.filter === "refresh") return spans.filter(function (s) { return s.refreshed || s.comp || s.review_injected; });
    if (state.filter === "stall") return spans.filter(function (s) { return s.outcome === "unchanged" || (s.streak && s.streak >= 3); });
    return spans;
  }

  function renderTimeline(scrollToSelected) {
    var list = $("timelineList");
    var cnt = $("tlCount");
    var r = state.run;
    if (!list || !r) return;

    document.querySelectorAll("#filterSeg button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter));
    });

    var rows = getFilteredSpans();
    if (cnt) cnt.textContent = rows.length + " / " + (r.spans || []).length + " rds";

    if (!rows.length) {
      list.innerHTML = '<div style="padding:1.2rem;font-size:0.84rem;color:var(--muted)">No rounds match this filter.</div>';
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

      var badges = "";
      if (sp.r === 0) badges += '<span class="mini-tag">BASE</span>';
      if (sp.nb) badges += '<span class="mini-tag t-best">NEW BEST</span>';
      if (sp.refreshed) badges += '<span class="mini-tag t-ref">REFRESH</span>';
      if (sp.review_injected) badges += '<span class="mini-tag t-rev">REVIEW</span>';
      if (sp.outcome === "unchanged") badges += '<span class="mini-tag t-stop">STOPPED</span>';
      if (sp.comp) badges += '<span class="mini-tag t-stop">COMPACT</span>';

      var rightMeta = sp.out != null
        ? fmtTok(sp.out) + " tok"
        : (sp.diff_lines != null ? sp.diff_lines + " \u0394 lines" : "");

      return (
        '<button type="button" class="tl-item' + (isSel ? " is-selected" : "") + '" role="option" aria-selected="' + isSel + '" data-r="' + sp.r + '">' +
          '<div class="tl-row-top">' +
            '<span class="tl-rnd">Round ' + sp.r + "</span>" +
            '<span class="tl-score">' + esc(sc) + " " + deltaHtml + "</span>" +
          "</div>" +
          '<div class="tl-row-bot">' +
            '<span class="tl-badges">' + badges + "</span>" +
            '<span class="mono">' + esc(rightMeta) + "</span>" +
          "</div>" +
          (sp.desc ? '<div class="tl-desc">' + esc(sp.desc) + "</div>" : "") +
        "</button>"
      );
    }).join("");

    list.querySelectorAll(".tl-item").forEach(function (btn) {
      btn.addEventListener("click", function () { selectRound(Number(btn.dataset.r), false); });
    });

    if (scrollToSelected) {
      var activeEl = list.querySelector(".tl-item.is-selected");
      if (activeEl) activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* ------------------------------------------------------------------------
     Right Pane: Tabbed Inspector (Code Diff / Reasoning / Telemetry)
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

  function renderDiffView(sp) {
    var r = state.run;
    if (!r.has_code || !sp.code) {
      var edited = (sp.edited && sp.edited.length)
        ? sp.edited.map(function (f) { return "<code>" + esc(f) + "</code>"; }).join(", ")
        : "<code>" + esc(displayCodeFile(r)) + "</code>";
      return {
        html:
          '<div class="prose-card">' +
            "<h4>Token-telemetry run (source snapshots archived on HF)</h4>" +
            "<p>This run records full per-round token, cost, tool-call, and refresh telemetry across " + (r.spans || []).length + " rounds. " +
            "Round " + sp.r + " touched " + edited + (sp.diff_lines != null ? " (<strong>" + sp.diff_lines + " lines changed</strong>)" : "") + ".</p>" +
            (sp.desc ? '<p style="margin-top:0.6rem;color:var(--ink)">' + esc(sp.desc) + "</p>" : "") +
            '<div class="tool-pills" style="margin-top:0.9rem">' +
              '<button type="button" class="chip-btn" data-jump="tel-tr-14">Open Telemetry Python diffs (tel-tr-14)</button>' +
              '<button type="button" class="chip-btn" data-jump="vliw-code-plateau">Open VLIW Python diffs (147k \u2192 1,108 cyc)</button>' +
            "</div>" +
          "</div>",
        firstCodeHunkId: null,
      };
    }

    var base = findBaseSpan(sp);
    var file = displayCodeFile(r);

    if (!base || !base.code) {
      var lines = sp.code.split("\n");
      var rowsHtml = lines.map(function (ln, i) {
        return '<tr><td class="ln">' + (i + 1) + '</td><td class="mk"></td><td class="cd">' + highlightPy(ln) + "</td></tr>";
      }).join("");
      return {
        html:
          '<div class="diff-file-bar">' +
            "<span>" + esc(file) + " \u00B7 Round " + sp.r + " baseline (" + lines.length + " lines)</span>" +
            "<span>Initial commit</span>" +
          "</div>" +
          '<div class="diff-scroll"><table class="diff-tbl"><tbody>' + rowsHtml + "</tbody></table></div>",
        firstCodeHunkId: null,
      };
    }

    var diff = computeDiff(base.code, sp.code, 3);
    if (!diff.hunks.length) {
      return {
        html: '<div class="prose-card">No code differences between Round ' + base.r + " and Round " + sp.r + ".</div>",
        firstCodeHunkId: null,
      };
    }

    // Detect if hunk 0 is purely a module docstring edit so we can offer & auto-scroll to first real code hunk
    var firstCodeIdx = -1;
    if (diff.hunks.length > 1 && isLeadingDocstringHunk(diff.hunks[0])) {
      firstCodeIdx = 1;
    }
    var firstCodeHunkId = firstCodeIdx > 0 ? "diff-first-code-hunk" : null;

    var headerHtml =
      '<div class="diff-file-bar">' +
        "<span>" + esc(file) + " (Round " + base.r + " \u2192 Round " + sp.r + ")</span>" +
        '<span class="diff-file-right">' +
          (firstCodeHunkId ? '<button type="button" class="diff-jump-btn" id="jumpCodeHunkBtn">Jump to first code change \u2193</button>' : "") +
          '<span><span class="diff-stat-add">+' + diff.added + '</span><span class="diff-stat-del">\u2212' + diff.removed + "</span></span>" +
        "</span>" +
      "</div>";

    var bodyHtml = "";
    if (state.diffMode === "split") {
      diff.hunks.forEach(function (h, hi) {
        var firstOp = h.ops[0];
        var idAttr = hi === firstCodeIdx ? ' id="' + firstCodeHunkId + '"' : "";
        bodyHtml += '<tr class="r-hunk"' + idAttr + '><td colspan="6">@@ \u2212' + (firstOp.oldLn || 1) + " +" + (firstOp.newLn || 1) + " @@</td></tr>";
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
        firstCodeHunkId: firstCodeHunkId,
      };
    }

    diff.hunks.forEach(function (h, hi) {
      var firstOp = h.ops[0];
      var idAttr = hi === firstCodeIdx ? ' id="' + firstCodeHunkId + '"' : "";
      var hdr = "@@ \u2212" + (firstOp.oldLn || 1) + " +" + (firstOp.newLn || 1) + " @@";
      bodyHtml += '<tr class="r-hunk"' + idAttr + '><td colspan="4">' + hdr + "</td></tr>";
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
      firstCodeHunkId: firstCodeHunkId,
    };
  }

  function renderReasoningView(sp) {
    var r = state.run;
    var tools = sp.tools && Object.keys(sp.tools).length
      ? '<div class="tool-pills">' + Object.keys(sp.tools).map(function (k) {
          return '<span class="badge">' + esc(k) + " \u00D7 " + sp.tools[k] + "</span>";
        }).join("") + "</div>"
      : '<p style="font-size:0.84rem;color:var(--muted)">No per-tool call breakdown logged on this step.</p>';

    var scoreLine = sp.best_before != null
      ? fmtNum(sp.best_before) + " \u2192 " + fmtNum(sp.score) + " " + esc(r.score_key || "") + " (best after: " + fmtNum(sp.best_after) + ")"
      : fmtNum(sp.score) + " " + esc(r.score_key || "");

    return (
      '<div class="prose-card">' +
        "<h4>Verifier outcome &amp; change summary</h4>" +
        '<p class="mono" style="font-size:0.82rem;color:var(--ink);margin-bottom:0.5rem">' + scoreLine +
          (sp.basin ? ' &middot; basin: <strong>' + esc(sp.basin) + "</strong>" : "") + "</p>" +
        "<p>" + (sp.desc ? esc(sp.desc) : "No commit description recorded for this round.") + "</p>" +
      "</div>" +
      (sp.last_text
        ? '<div class="prose-card"><h4>Final agent message</h4><pre>' + esc(sp.last_text) + "</pre></div>"
        : "") +
      '<div class="prose-card"><h4>Tool calls</h4>' + tools + "</div>"
    );
  }

  function renderTelemetryView(sp) {
    var r = state.run;
    var pairs = [
      ["round", sp.r],
      ["candidate", sp.cand || "n/a"],
      ["model", r.model || "n/a"],
      ["session", sp.sess || "n/a"],
      ["session_age", sp.age != null ? "turn " + sp.age : "n/a"],
      ["stall_streak", sp.streak != null ? sp.streak : "n/a"],
      ["outcome", sp.outcome || sp.status || "n/a"],
      ["score", sp.score != null ? fmtNum(sp.score) + " " + (r.score_key || "") : "n/a"],
      ["best_after", sp.best_after != null ? fmtNum(sp.best_after) + " " + (r.score_key || "") : "n/a"],
      ["delta", sp.delta != null ? (sp.delta > 0 ? "+" : "\u2212") + fmtNum(Math.abs(sp.delta)) : "n/a"],
      ["generated_tokens", sp.out != null ? fmtTok(sp.out) : "n/a"],
      ["thinking_tokens", sp.thk != null ? fmtTok(sp.thk) : "n/a"],
      ["cumulative_W", sp.cum_w != null ? fmtTok(sp.cum_w) : "n/a"],
      ["round_cost_usd", sp.usd != null ? "$" + Number(sp.usd).toFixed(4) : "n/a"],
      ["cumulative_usd", sp.cum_usd != null ? "$" + Number(sp.cum_usd).toFixed(2) : "n/a"],
      ["api_calls", sp.api != null ? sp.api : "n/a"],
      ["duration", sp.dur_s != null ? fmtDur(sp.dur_s) : "n/a"],
      ["diff_lines", sp.diff_lines != null ? sp.diff_lines : "n/a"],
      ["refreshed", sp.refreshed ? "yes" : "no"],
      ["compacted", sp.comp ? "yes" : "no"],
      ["edited_files", (sp.edited && sp.edited.length) ? sp.edited.join(", ") : "none"],
    ];
    return (
      '<div class="prose-card">' +
        "<h4>Round telemetry ledger</h4>" +
        '<div class="kv-grid">' +
          pairs.map(function (p) {
            return '<div class="kv-row"><span class="kv-k">' + esc(p[0]) + '</span><span class="kv-v">' + esc(p[1]) + "</span></div>";
          }).join("") +
        "</div>" +
      "</div>"
    );
  }

  function renderInspector() {
    var r = state.run;
    var sp = getSpan(state.round);
    if (!r || !sp) return;

    var statusTxt = sp.r === 0 ? " \u00B7 Baseline" : sp.nb ? " \u00B7 New best" : sp.refreshed ? " \u00B7 Refreshed" : sp.outcome === "unchanged" ? " \u00B7 Stopped" : " \u00B7 Attempt";
    $("inspTitle").textContent = "Round " + sp.r + statusTxt;

    var metaEl = $("inspMeta");
    var modelHuman = prettyModel(r.model || "");
    var metaParts = [esc(r.task || ""), '<span title="' + esc(r.model || "") + '">' + esc(modelHuman) + "</span>"];
    if (sp.score != null) metaParts.push(esc(fmtNum(sp.score) + " " + (r.score_key || "")));
    if (sp.cum_w != null) metaParts.push("W = " + esc(fmtTok(sp.cum_w)));
    metaEl.innerHTML = metaParts.join(" &middot; ");

    document.querySelectorAll("#inspTabSeg button").forEach(function (b) {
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
          '<option value="prev">Previous round</option>' +
          '<option value="prev_best">Previous best</option>' +
          '<option value="baseline">Round 0 baseline</option>';
        sel.value = state.diffBase;
      }
    }

    var body = $("inspBody");
    if (state.tab === "diff") {
      var res = renderDiffView(sp);
      body.innerHTML = res.html;
      if (res.firstCodeHunkId) {
        var jumpBtn = $("jumpCodeHunkBtn");
        var scrollBox = $("diffScroll");
        var targetRow = $(res.firstCodeHunkId);
        var scrollToCode = function () {
          if (scrollBox && targetRow) {
            scrollBox.scrollTop = Math.max(0, targetRow.offsetTop - 8);
          }
        };
        if (jumpBtn) jumpBtn.addEventListener("click", scrollToCode);
        if (state.autoScrollCodeHunk) {
          state.autoScrollCodeHunk = false;
          requestAnimationFrame(scrollToCode);
        }
      }
    } else if (state.tab === "reasoning") {
      body.innerHTML = renderReasoningView(sp);
    } else {
      body.innerHTML = renderTelemetryView(sp);
    }

    body.querySelectorAll("button[data-jump]").forEach(function (b) {
      b.addEventListener("click", function () { selectRun(b.dataset.jump, null, true); });
    });
  }

  function selectRound(rNum, scrollList) {
    state.round = rNum;
    state.autoScrollCodeHunk = false;
    syncUrl();
    renderScoreChart();
    renderEffortChart();
    renderTimeline(scrollList);
    renderInspector();
  }

  function stepRound(dir) {
    var spans = (state.run && state.run.spans) || [];
    if (!spans.length) return;
    var idx = spans.findIndex(function (s) { return s.r === state.round; });
    var next = Math.max(0, Math.min(spans.length - 1, (idx < 0 ? 0 : idx) + dir));
    selectRound(spans[next].r, true);
  }

  function renderAll() {
    renderKpis();
    renderScoreChart();
    renderEffortChart();
    renderTimeline(true);
    renderInspector();
  }

  /* ------------------------------------------------------------------------
     Custom Local JSON / JSONL Uploader
     ------------------------------------------------------------------------ */
  function parseCustomUpload(text, filename) {
    var trimmed = text.trim();
    var obj;
    if (trimmed.startsWith("{")) {
      obj = JSON.parse(trimmed);
      if (obj.spans && Array.isArray(obj.spans)) {
        obj.id = "custom-" + Date.now();
        obj.group = "Uploaded custom runs";
        if (!obj.title) obj.title = filename;
        return obj;
      }
    }
    var lines = trimmed.split("\n").filter(Boolean);
    var spans = lines.map(function (ln, idx) {
      var d = JSON.parse(ln);
      var sc = d.score != null ? Number(d.score) : (d.best_after != null ? Number(d.best_after) : null);
      return {
        r: d.r != null ? Number(d.r) : idx,
        cand: d.cand || "r" + idx,
        sess: d.sess || "s1",
        age: d.age != null ? Number(d.age) : idx,
        streak: d.streak || 0,
        out: d.out != null ? Number(d.out) : null,
        thk: d.thk != null ? Number(d.thk) : null,
        cum_w: d.cum_w != null ? Number(d.cum_w) : null,
        usd: d.usd != null ? Number(d.usd) : null,
        score: sc,
        best_after: d.best_after != null ? Number(d.best_after) : sc,
        delta: d.delta != null ? Number(d.delta) : null,
        nb: Boolean(d.nb || d.new_best),
        refreshed: Boolean(d.refreshed),
        outcome: d.outcome || (d.nb ? "new_best" : "edited_nogain"),
        desc: d.desc || d.summary || "",
        last_text: d.last_text || "",
        code: d.code || null,
        diff_lines: d.diff_lines != null ? Number(d.diff_lines) : null,
        edited: d.edited || [],
        tools: d.tools || {},
      };
    });
    var scores = spans.map(function (s) { return s.best_after; }).filter(function (v) { return v != null; });
    return {
      id: "custom-" + Date.now(),
      group: "Uploaded custom runs",
      title: "Custom \u00B7 " + filename,
      task: "Custom upload",
      model: "local",
      score_key: "score",
      lower_is_better: true,
      floor: null,
      has_code: spans.some(function (s) { return Boolean(s.code); }),
      code_file: filename,
      summary: {
        rounds: Math.max(0, spans.length - 1),
        baseline: scores[0] != null ? scores[0] : null,
        best: scores.length ? Math.min.apply(null, scores) : null,
        new_bests: spans.filter(function (s) { return s.nb; }).length,
        sessions: 1,
      },
      spans: spans,
    };
  }

  /* ------------------------------------------------------------------------
     Event Wiring & Boot
     ------------------------------------------------------------------------ */
  function bindEvents() {
    var sel = $("runSelect");
    if (sel) sel.addEventListener("change", function () { selectRun(sel.value, null, true); });

    document.querySelectorAll("#axisXSeg button").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.disabled) return;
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
        renderTimeline(false);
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
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" || e.key === "k") { e.preventDefault(); stepRound(-1); }
      else if (e.key === "ArrowRight" || e.key === "j") { e.preventDefault(); stepRound(1); }
    });

    var up = $("customUpload");
    if (up) {
      up.addEventListener("change", function () {
        var f = up.files && up.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var parsed = parseCustomUpload(String(reader.result || ""), f.name);
            cache.set(parsed.id, parsed);
            state.manifest.unshift(parsed);
            selectRun(parsed.id, null, false);
          } catch (err) {
            alert("Could not parse uploaded JSON: " + err.message);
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
    var reqRoundRaw = params.get("round");
    var reqRound = reqRoundRaw !== null && reqRoundRaw !== "" && !Number.isNaN(Number(reqRoundRaw)) ? Number(reqRoundRaw) : null;

    var startId = state.manifest.some(function (r) { return r.id === reqRun; }) ? reqRun : "tel-tr-14";
    selectRun(startId, reqRound, true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
