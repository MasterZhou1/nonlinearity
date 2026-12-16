/* ==========================================================================
   Nonlinearity Research Essay — Bespoke Web-Native Interactive Visuals
   1. Shared light/dark theme toggle (light default, persists nl-theme)
   2. Web-native Tufte/Distill sidenotes (margin >= 1340px, inline toggle < 1340px)
   3. Visual 1: Interactive Program-Space Map SVG + 4 clickable path cards
   4. Visual 2: Depth Clock (Rounds <-> Effective Work W, Linear <-> Log-log, crosshair)
   5. Visual 3a: Paired-Branch Reach Explorer (Session / Idea / Execution tabs)
   6. Visual 3b: Live Animated Basin-Jump Map (988 Telemetry codecs, Rounds 0..15)
   7. Visual 4: Width Hard Edge (Qwen3.8 Hard Wall <-> DeepSeek-V4.1 Unblocked)
   8. Visual 5: Three Terrains Interactive Diagnostic Bar
   9. Quiet BibTeX 1-click copy
   All numbers strictly sourced from window.STORY_DATA & window.IDEA_MAP_DATA.
   ========================================================================== */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var REDUCED =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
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
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      });
    }
    if (text !== undefined) node.textContent = String(text);
    if (parent) parent.appendChild(node);
    return node;
  }

  function starPath(cx, cy, rOut, rIn) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + (i * Math.PI) / 5;
      var r = i % 2 === 0 ? rOut : rIn;
      pts.push((i ? "L" : "M") + (cx + r * Math.cos(ang)).toFixed(1) + "," + (cy + r * Math.sin(ang)).toFixed(1));
    }
    return pts.join("") + "Z";
  }

  function triPath(cx, cy, r) {
    var h = r * 0.866;
    return "M" + cx.toFixed(1) + "," + (cy - r).toFixed(1) +
      "L" + (cx + h).toFixed(1) + "," + (cy + r * 0.65).toFixed(1) +
      "L" + (cx - h).toFixed(1) + "," + (cy + r * 0.65).toFixed(1) + "Z";
  }

  /* ------------------------------------------------------------------------
     1. Theme Toggle (Warm Paper Light default; dark when nl-theme === "dark")
     ------------------------------------------------------------------------ */
  function initTheme() {
    var root = document.documentElement;
    var btn = document.getElementById("themeBtn");
    var tc = document.getElementById("themeColor");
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
     2. Web-Native Sidenotes (Right margin >= 1340px, inline toggle < 1340px)
     ------------------------------------------------------------------------ */
  function initSidenotes() {
    var refs = Array.prototype.slice.call(document.querySelectorAll(".sn-ref[data-sn]"));
    if (!refs.length) return;

    refs.forEach(function (btn) {
      var target = document.getElementById(btn.dataset.sn);
      if (!target) return;

      btn.addEventListener("click", function () {
        var isWide = window.matchMedia && window.matchMedia("(min-width: 1340px)").matches;
        if (isWide) {
          var lit = target.classList.toggle("is-highlight");
          btn.setAttribute("aria-expanded", String(lit));
        } else {
          var open = target.classList.toggle("is-open");
          btn.setAttribute("aria-expanded", String(open));
        }
      });

      btn.addEventListener("pointerenter", function () {
        target.classList.add("is-highlight");
      });
      btn.addEventListener("pointerleave", function () {
        if (btn.getAttribute("aria-expanded") !== "true") {
          target.classList.remove("is-highlight");
        }
      });
    });

    function layoutSidenotes() {
      var notes = Array.prototype.slice.call(document.querySelectorAll(".sidenote"));
      var isWide = window.matchMedia && window.matchMedia("(min-width: 1340px)").matches;
      notes.forEach(function (n) { n.style.marginTop = ""; });
      if (!isWide) return;
      var prevBottom = -Infinity;
      notes.forEach(function (n) {
        var r = n.getBoundingClientRect();
        if (r.height === 0) return;
        var topAbs = r.top + window.scrollY;
        var need = prevBottom + 16;
        if (topAbs < need) {
          var shift = Math.ceil(need - topAbs);
          n.style.marginTop = shift + "px";
          prevBottom = topAbs + shift + r.height;
        } else {
          prevBottom = topAbs + r.height;
        }
      });
    }

    layoutSidenotes();
    window.addEventListener("resize", layoutSidenotes);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layoutSidenotes);
    }
    document.querySelectorAll("details").forEach(function (det) {
      det.addEventListener("toggle", function () { setTimeout(layoutSidenotes, 30); });
    });
  }

  /* ------------------------------------------------------------------------
     3. Visual 1: Interactive Program-Space Map (#frameInteractiveSvg)
     ------------------------------------------------------------------------ */
  function initFrameMap() {
    var svg = document.getElementById("frameInteractiveSvg");
    var legend = document.querySelector("#frameInteractive .frame-legend");
    var btns = Array.prototype.slice.call(document.querySelectorAll(".frame-leg-btn[data-path]"));
    var paths = Array.prototype.slice.call(document.querySelectorAll("#frameInteractiveSvg .fp-path[data-path]"));
    var resetRow = document.getElementById("frameResetRow");
    var resetBtn = document.getElementById("frameResetBtn");
    if (!svg || !btns.length) return;

    var locked = null;
    var hovered = null;

    function render() {
      var active = hovered || locked;
      svg.classList.toggle("has-focus", Boolean(active));
      if (legend) legend.classList.toggle("has-focus", Boolean(active));

      paths.forEach(function (g) {
        g.classList.toggle("is-focus", active === g.dataset.path);
      });
      btns.forEach(function (b) {
        var p = b.dataset.path;
        b.classList.toggle("is-active", active === p);
        b.setAttribute("aria-pressed", String(locked === p));
      });

      if (resetRow) resetRow.hidden = !locked;
    }

    function toggleLock(path) {
      locked = locked === path ? null : path;
      render();
    }

    btns.forEach(function (b, idx) {
      var p = b.dataset.path;
      b.addEventListener("click", function () { toggleLock(p); });
      b.addEventListener("pointerenter", function () { hovered = p; render(); });
      b.addEventListener("pointerleave", function () { hovered = null; render(); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown" || e.key === "ArrowRight") {
          e.preventDefault();
          var nxt = btns[(idx + 1) % btns.length];
          locked = nxt.dataset.path;
          hovered = null;
          render();
          nxt.focus();
        } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          var prv = btns[(idx - 1 + btns.length) % btns.length];
          locked = prv.dataset.path;
          hovered = null;
          render();
          prv.focus();
        } else if (e.key === "Escape") {
          locked = null;
          hovered = null;
          render();
        }
      });
    });

    paths.forEach(function (g) {
      var p = g.dataset.path;
      g.addEventListener("click", function () { toggleLock(p); });
      g.addEventListener("pointerenter", function () { hovered = p; render(); });
      g.addEventListener("pointerleave", function () { hovered = null; render(); });
    });

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        locked = null;
        hovered = null;
        render();
      });
    }

    render();
  }

  /* ------------------------------------------------------------------------
     4. Visual 2: Interactive Depth Clock
        - Morphs between By rounds <-> By effective work W
        - Morphs between Linear <-> Log-log (gap above agent floor L∗)
        - Live mouseover/pointer hover crosshair + clamped readout pill
     ------------------------------------------------------------------------ */
  function initDepthChart() {
    var host = document.getElementById("depthChartHost");
    var modeBtns = document.querySelectorAll(".depth-mode-btn[data-mode]");
    var scaleBtns = document.querySelectorAll(".depth-scale-btn[data-scale]");
    var D = window.STORY_DATA && window.STORY_DATA.depth;
    if (!host || !D || !D.compute_metrics || !modeBtns.length) return;

    var CM = D.compute_metrics;
    var FLOOR = CM.floor; // 1013.28
    var FIT_OBJ = CM.forecast_8x_gen && CM.forecast_8x_gen.power_law;
    var FIT_CURVE = (FIT_OBJ && FIT_OBJ.curve) || [];
    var FIT_ALPHA = (FIT_OBJ && FIT_OBJ.alpha) || 1.15;
    var FIT_CUTOFF = (CM.forecast_8x_gen && CM.forecast_8x_gen.fit_cutoff) || 0.75;

    var roundsSesRaw = CM.metrics.rounds.session.filter(function (p) { return p[0] >= 4; });
    var roundsRefRaw = CM.metrics.rounds.refresh.filter(function (p) { return p[0] >= 4; });

    var genSesRaw = (D.all_tiers && D.all_tiers.raw_arms && D.all_tiers.raw_arms.haiku_session && D.all_tiers.raw_arms.haiku_session.pts) || CM.metrics.generated.session;
    var genRefRaw = (D.all_tiers && D.all_tiers.raw_arms && D.all_tiers.raw_arms.haiku_plateau && D.all_tiers.raw_arms.haiku_plateau.pts) || CM.metrics.generated.refresh;

    function interpCol(pts, x, col, useLog) {
      if (x <= pts[0][0]) return pts[0][col];
      var last = pts[pts.length - 1];
      if (x >= last[0]) return last[col];
      for (var i = 1; i < pts.length; i++) {
        if (x <= pts[i][0]) {
          var a = useLog ? Math.log(pts[i - 1][0]) : pts[i - 1][0];
          var b = useLog ? Math.log(pts[i][0]) : pts[i][0];
          var u = useLog ? Math.log(x) : x;
          var f = b === a ? 0 : (u - a) / (b - a);
          return pts[i - 1][col] + f * (pts[i][col] - pts[i - 1][col]);
        }
      }
      return last[col];
    }

    var K = 52;
    function resample(pts, useLog) {
      var x0 = pts[0][0], x1 = pts[pts.length - 1][0];
      var a = useLog ? Math.log(x0) : x0;
      var b = useLog ? Math.log(x1) : x1;
      var out = [];
      for (var i = 0; i < K; i++) {
        var u = a + ((b - a) * i) / (K - 1);
        var x = i === 0 ? x0 : i === K - 1 ? x1 : (useLog ? Math.exp(u) : u);
        out.push([x, interpCol(pts, x, 1, useLog), interpCol(pts, x, 2, useLog), interpCol(pts, x, 3, useLog)]);
      }
      return out;
    }

    var W = 780, H = 392, M = { t: 40, r: 174, b: 48, l: 70 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;

    var Y_LIN_MIN = 995, Y_LIN_MAX = 1580;
    var GAP_LOG_MIN = 6, GAP_LOG_MAX = 780;
    var lGapMin = Math.log(GAP_LOG_MIN), lGapMax = Math.log(GAP_LOG_MAX);

    function yLin(v) { return M.t + ((Y_LIN_MAX - v) / (Y_LIN_MAX - Y_LIN_MIN)) * IH; }
    function yLogGap(v) {
      var g = Math.max(4.5, v - FLOOR);
      return M.t + ((lGapMax - Math.log(g)) / (lGapMax - lGapMin)) * IH;
    }

    function makeLinearX(minX, maxX) {
      return {
        fn: function (x) { return M.l + ((x - minX) / (maxX - minX)) * IW; },
        inv: function (px) { return minX + ((px - M.l) / IW) * (maxX - minX); },
      };
    }
    function makeLogX(minX, maxX) {
      var l0 = Math.log(minX), l1 = Math.log(maxX);
      return {
        fn: function (x) { return M.l + ((Math.log(x) - l0) / (l1 - l0)) * IW; },
        inv: function (px) { return Math.exp(l0 + ((px - M.l) / IW) * (l1 - l0)); },
      };
    }

    var xRoundsLin = makeLinearX(0, 224);
    var xRoundsLog = makeLogX(3.5, 240);
    var xGenLog = makeLogX(0.18, 6.4);

    var fitFiltered = FIT_CURVE.filter(function (p) { return p[0] >= 0.21 && p[0] <= 6.1; });

    function toScreen(pts, xFn, yFn, isLogY) {
      return pts.map(function (p) {
        if (isLogY) {
          return {
            x: xFn(p[0]),
            y: clamp(yFn(p[1]), M.t - 8, M.t + IH + 14),
            lo: clamp(yFn(p[2]), M.t - 8, M.t + IH + 14),
            hi: clamp(yFn(p[3]), M.t - 8, M.t + IH + 14),
          };
        }
        return {
          x: xFn(p[0]),
          y: yFn(clamp(p[1], Y_LIN_MIN - 20, Y_LIN_MAX + 40)),
          lo: yFn(clamp(p[2], Y_LIN_MIN - 20, Y_LIN_MAX + 40)),
          hi: yFn(clamp(p[3], Y_LIN_MIN - 20, Y_LIN_MAX + 40)),
        };
      });
    }

    function fitToScreen(yFn) {
      return fitFiltered.map(function (p) {
        return { x: xGenLog.fn(p[0]), y: clamp(yFn(p[1]), M.t - 8, M.t + IH + 14) };
      });
    }

    var fitLinPts = fitToScreen(yLin);
    var fitLogPts = fitToScreen(yLogGap);

    var yTicksLin = [[1000, "1,000"], [1100, "1,100"], [1200, "1,200"], [1300, "1,300"], [1400, "1,400"], [1500, "1,500"]];
    var yTicksLog = [[10, "10"], [30, "30"], [100, "100"], [300, "300"], [600, "600"]];

    var states = {
      rounds_linear: {
        ses: toScreen(resample(roundsSesRaw, false), xRoundsLin.fn, yLin, false),
        ref: toScreen(resample(roundsRefRaw, false), xRoundsLin.fn, yLin, false),
        fit: fitLinPts,
        refAtStopY: yLin(interpCol(roundsRefRaw, 120, 1, false)),
        xTicks: [[0, "0"], [40, "40"], [80, "80"], [120, "120"], [160, "160"], [200, "200"]],
        yTicks: yTicksLin,
        xFn: xRoundsLin.fn,
        xInv: xRoundsLin.inv,
        yFn: yLin,
        yTickFn: yLin,
        useLogX: false,
        xAxisLabel: "Rounds",
        yAxisLabel: "Kernel runtime (cycles), lower is faster",
        note: "By rounds, single sessions look stuck far above refreshed runs. Hover to compare exact cycles.",
      },
      generated_linear: {
        ses: toScreen(resample(genSesRaw, true), xGenLog.fn, yLin, false),
        ref: toScreen(resample(genRefRaw, true), xGenLog.fn, yLin, false),
        fit: fitLinPts,
        refAtStopY: yLin(interpCol(genRefRaw, genSesRaw[genSesRaw.length - 1][0], 1, true)),
        xTicks: [[0.2, "0.2M"], [0.5, "0.5M"], [1, "1M"], [2, "2M"], [5, "5M"]],
        yTicks: yTicksLin,
        xFn: xGenLog.fn,
        xInv: xGenLog.inv,
        yFn: yLin,
        yTickFn: yLin,
        useLogX: true,
        xAxisLabel: "Effective work W (millions of generated tokens, log scale)",
        yAxisLabel: "Kernel runtime (cycles), lower is faster",
        note: "By effective work W, both collapse onto one curve tracked 8\u00D7 ahead (fitted \u03B1 = " + FIT_ALPHA.toFixed(2) + ").",
      },
      rounds_loglog: {
        ses: toScreen(resample(roundsSesRaw, true), xRoundsLog.fn, yLogGap, true),
        ref: toScreen(resample(roundsRefRaw, true), xRoundsLog.fn, yLogGap, true),
        fit: fitLogPts,
        refAtStopY: yLogGap(interpCol(roundsRefRaw, 120, 1, true)),
        xTicks: [[4, "4"], [10, "10"], [20, "20"], [40, "40"], [80, "80"], [120, "120"], [200, "200"]],
        yTicks: yTicksLog,
        xFn: xRoundsLog.fn,
        xInv: xRoundsLog.inv,
        yFn: yLogGap,
        yTickFn: function (g) { return yLogGap(FLOOR + g); },
        useLogX: true,
        xAxisLabel: "Rounds (log scale)",
        yAxisLabel: "Gap above agent floor L\u2217 (cycles, log scale)",
        note: "In log-log over rounds, single sessions bend flat horizontally while refreshes keep falling.",
      },
      generated_loglog: {
        ses: toScreen(resample(genSesRaw, true), xGenLog.fn, yLogGap, true),
        ref: toScreen(resample(genRefRaw, true), xGenLog.fn, yLogGap, true),
        fit: fitLogPts,
        refAtStopY: yLogGap(interpCol(genRefRaw, genSesRaw[genSesRaw.length - 1][0], 1, true)),
        xTicks: [[0.2, "0.2M"], [0.5, "0.5M"], [1, "1M"], [2, "2M"], [5, "5M"]],
        yTicks: yTicksLog,
        xFn: xGenLog.fn,
        xInv: xGenLog.inv,
        yFn: yLogGap,
        yTickFn: function (g) { return yLogGap(FLOOR + g); },
        useLogX: true,
        xAxisLabel: "Effective work W (millions of generated tokens, log scale)",
        yAxisLabel: "Gap above agent floor L\u2217 (cycles, log scale)",
        note: "In log-log over W, both arms straighten along slope \u2248 \u22121 (fitted \u03B1 = " + FIT_ALPHA.toFixed(2) + ").",
      },
    };

    function linePath(arr) {
      return arr.map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + "," + p.y.toFixed(1); }).join("");
    }
    function bandPath(arr) {
      var s = arr.map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + "," + p.hi.toFixed(1); }).join("");
      for (var j = arr.length - 1; j >= 0; j--) s += "L" + arr[j].x.toFixed(1) + "," + arr[j].lo.toFixed(1);
      return s + "Z";
    }
    function mixPts(a, b, e) {
      return a.map(function (p, i) {
        return {
          x: p.x + (b[i].x - p.x) * e,
          y: p.y + (b[i].y - p.y) * e,
          lo: p.lo !== undefined ? p.lo + (b[i].lo - p.lo) * e : undefined,
          hi: p.hi !== undefined ? p.hi + (b[i].hi - p.hi) * e : undefined,
        };
      });
    }

    host.innerHTML = "";
    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": "VLIW kernel runtime for Claude Haiku single sessions versus stall-refreshed runs, toggled between rounds and effective work W, and between linear and log-log scales.",
    }, host);

    var pill = document.createElement("div");
    pill.className = "chart-pill";
    pill.setAttribute("role", "status");
    pill.setAttribute("aria-live", "off");
    host.appendChild(pill);

    var defs = svgEl("defs", null, svg);
    var clip = svgEl("clipPath", { id: "depthClipV10" }, defs);
    svgEl("rect", { x: M.l, y: M.t, width: IW, height: IH }, clip);

    var noteTxt = svgEl("text", { class: "svg-note", x: M.l, y: 22 }, svg, "");
    var yGridG = svgEl("g", null, svg);
    var yAxisText = svgEl("text", {
      class: "svg-axlbl",
      x: 17,
      y: M.t + IH / 2,
      "text-anchor": "middle",
      transform: "rotate(-90 17 " + (M.t + IH / 2) + ")",
    }, svg, "");

    var xGridG = svgEl("g", null, svg);
    var plotG = svgEl("g", { "clip-path": "url(#depthClipV10)" }, svg);

    // Fitted agent floor hairline (Linear mode only)
    var floorY = yLin(FLOOR);
    var floorG = svgEl("g", null, svg);
    svgEl("line", { class: "svg-floor", x1: M.l, x2: M.l + IW, y1: floorY, y2: floorY }, floorG);
    svgEl("text", { class: "svg-sublbl", x: M.l + 8, y: floorY - 6, fill: "var(--c-blue)" }, floorG, "Agent floor L\u2217 (1,013 cyc)");

    // Reference slope = -1 guide (Log-log + W mode only, lower-left empty space)
    var slopeRefG = svgEl("g", { opacity: "0" }, svg);
    var slX1 = xGenLog.fn(0.24), slY1 = yLogGap(FLOOR + 115);
    var slX2 = xGenLog.fn(0.72), slY2 = yLogGap(FLOOR + 38.3);
    svgEl("line", {
      x1: slX1.toFixed(1), y1: slY1.toFixed(1),
      x2: slX2.toFixed(1), y2: slY2.toFixed(1),
      stroke: "var(--muted)", "stroke-width": "1.2", "stroke-dasharray": "4 3", "stroke-opacity": "0.75",
    }, slopeRefG);
    svgEl("text", {
      class: "svg-sublbl",
      x: (slX1 + 2).toFixed(1),
      y: (slY2 + 16).toFixed(1),
      "text-anchor": "start",
    }, slopeRefG, "slope = \u22121 (gap \u221D 1/W)");

    // Fit cutoff vertical hairline (W mode)
    var fitCutX = xGenLog.fn(FIT_CUTOFF);
    var fitCutG = svgEl("g", { opacity: "0" }, svg);
    svgEl("line", { class: "svg-hairline", x1: fitCutX, x2: fitCutX, y1: M.t, y2: M.t + IH }, fitCutG);
    svgEl("text", { class: "svg-sublbl", x: fitCutX + 5, y: M.t + 14 }, fitCutG, "fit ends (0.75M)");

    // Bands and curves
    var refBand = svgEl("path", { fill: "var(--c-blue)", "fill-opacity": "0.11" }, plotG);
    var sesBand = svgEl("path", { fill: "var(--c-amber)", "fill-opacity": "0.14" }, plotG);
    var fitLine = svgEl("path", { class: "svg-fit", opacity: "0" }, plotG);
    var refLine = svgEl("path", { fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, plotG);
    var sesLine = svgEl("path", { fill: "none", stroke: "var(--c-amber)", "stroke-width": "2.4", "stroke-linecap": "round", "stroke-linejoin": "round" }, plotG);

    // Axes
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);

    // Annotations group
    var annG = svgEl("g", null, svg);

    var splitG = svgEl("g", null, annG);
    var splitLine = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.5" }, splitG);
    var splitTopCap = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.5" }, splitG);
    var splitBotCap = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.5" }, splitG);
    var splitRefDot = svgEl("circle", { r: "4", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.6" }, splitG);
    var splitGapLbl = svgEl("text", { class: "svg-sublbl", fill: "var(--c-amber)" }, splitG, "Apparent gap");
    var sesRoundsLbl = svgEl("text", { class: "svg-lbl", fill: "var(--c-amber)" }, splitG, "Single session");
    var sesRoundsSub = svgEl("text", { class: "svg-sublbl" }, splitG, "stalls flat");

    var genG = svgEl("g", { opacity: "0" }, annG);
    var genPin = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.2" }, genG);
    var genSesLbl = svgEl("text", { class: "svg-lbl", fill: "var(--c-amber)" }, genG, "Single session");
    var genSesSub = svgEl("text", { class: "svg-sublbl" }, genG, "stops on the same curve");

    var refEndDot = svgEl("circle", { r: "4", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.6" }, annG);
    var refEndLbl = svgEl("text", { class: "svg-lbl", fill: "var(--c-blue)" }, annG, "Refreshed on stall");

    var fitEndG = svgEl("g", { opacity: "0" }, annG);
    var fitEndTick = svgEl("line", { stroke: "var(--ink)", "stroke-width": "1.1", "stroke-opacity": "0.55" }, fitEndG);
    var fitEndLbl = svgEl("text", { class: "svg-sublbl", fill: "var(--ink)" }, fitEndG, "Power-law forecast");
    var fitEndSub = svgEl("text", { class: "svg-sublbl" }, fitEndG, "(fit \u2264 0.75M, \u03B1 = " + FIT_ALPHA.toFixed(2) + ")");

    var sesDot = svgEl("circle", { r: "4.6", fill: "var(--c-amber)", stroke: "var(--bg-2)", "stroke-width": "1.8" }, annG);
    var xAxisText = svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 9, "text-anchor": "middle" }, svg, "");

    // Live hover crosshair layer
    var hoverG = svgEl("g", { opacity: "0", "pointer-events": "none" }, svg);
    var hoverLine = svgEl("line", { stroke: "var(--ink)", "stroke-width": "1", "stroke-opacity": "0.35", "stroke-dasharray": "3 3" }, hoverG);
    var hoverFitDot = svgEl("circle", { r: "3.5", fill: "var(--bg-2)", stroke: "var(--ink)", "stroke-width": "1.5" }, hoverG);
    var hoverRefDot = svgEl("circle", { r: "4.8", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.8" }, hoverG);
    var hoverSesDot = svgEl("circle", { r: "4.8", fill: "var(--c-amber)", stroke: "var(--bg-2)", "stroke-width": "1.8" }, hoverG);

    var hitRect = svgEl("rect", {
      x: M.l, y: M.t, width: IW, height: IH,
      fill: "transparent", style: "cursor: crosshair;",
    }, svg);

    function renderAxes(st) {
      xGridG.innerHTML = "";
      st.xTicks.forEach(function (tk) {
        var xx = st.xFn(tk[0]);
        svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M.t, y2: M.t + IH }, xGridG);
        svgEl("line", { class: "svg-axis", x1: xx, x2: xx, y1: M.t + IH, y2: M.t + IH + 5 }, xGridG);
        svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 18, "text-anchor": "middle" }, xGridG, tk[1]);
      });

      yGridG.innerHTML = "";
      st.yTicks.forEach(function (tk) {
        var yy = st.yTickFn(tk[0]);
        svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, yGridG);
        svgEl("text", { class: "svg-tick", x: M.l - 9, y: yy + 3.5, "text-anchor": "end" }, yGridG, tk[1]);
      });

      xAxisText.textContent = st.xAxisLabel;
      yAxisText.textContent = st.yAxisLabel;
      noteTxt.textContent = st.note;
    }

    function paint(ses, ref, fit, refStopY, genMix, logMix) {
      sesBand.setAttribute("d", bandPath(ses));
      refBand.setAttribute("d", bandPath(ref));
      sesLine.setAttribute("d", linePath(ses));
      refLine.setAttribute("d", linePath(ref));
      fitLine.setAttribute("d", linePath(fit));

      var sEnd = ses[ses.length - 1];
      var rEnd = ref[ref.length - 1];
      sesDot.setAttribute("cx", sEnd.x.toFixed(1));
      sesDot.setAttribute("cy", sEnd.y.toFixed(1));
      refEndDot.setAttribute("cx", rEnd.x.toFixed(1));
      refEndDot.setAttribute("cy", rEnd.y.toFixed(1));

      refEndLbl.setAttribute("x", (rEnd.x + 10).toFixed(1));
      refEndLbl.setAttribute("y", (rEnd.y + 4).toFixed(1));

      if (fit.length) {
        var fLast = fit[fit.length - 1];
        var lblY = Math.min(fLast.y - 6, rEnd.y - 30);
        fitEndTick.setAttribute("x1", (fLast.x + 3).toFixed(1));
        fitEndTick.setAttribute("y1", fLast.y.toFixed(1));
        fitEndTick.setAttribute("x2", (fLast.x + 10).toFixed(1));
        fitEndTick.setAttribute("y2", (lblY + 4).toFixed(1));
        fitEndLbl.setAttribute("x", (fLast.x + 12).toFixed(1));
        fitEndLbl.setAttribute("y", lblY.toFixed(1));
        fitEndSub.setAttribute("x", (fLast.x + 12).toFixed(1));
        fitEndSub.setAttribute("y", (lblY + 13).toFixed(1));
      }

      splitLine.setAttribute("x1", sEnd.x.toFixed(1));
      splitLine.setAttribute("x2", sEnd.x.toFixed(1));
      splitLine.setAttribute("y1", (sEnd.y + 6).toFixed(1));
      splitLine.setAttribute("y2", (refStopY - 6).toFixed(1));
      splitTopCap.setAttribute("x1", (sEnd.x - 4).toFixed(1));
      splitTopCap.setAttribute("x2", (sEnd.x + 4).toFixed(1));
      splitTopCap.setAttribute("y1", (sEnd.y + 6).toFixed(1));
      splitTopCap.setAttribute("y2", (sEnd.y + 6).toFixed(1));
      splitBotCap.setAttribute("x1", (sEnd.x - 4).toFixed(1));
      splitBotCap.setAttribute("x2", (sEnd.x + 4).toFixed(1));
      splitBotCap.setAttribute("y1", (refStopY - 6).toFixed(1));
      splitBotCap.setAttribute("y2", (refStopY - 6).toFixed(1));
      splitRefDot.setAttribute("cx", sEnd.x.toFixed(1));
      splitRefDot.setAttribute("cy", refStopY.toFixed(1));

      splitGapLbl.setAttribute("x", (sEnd.x - 10).toFixed(1));
      splitGapLbl.setAttribute("y", (((sEnd.y + refStopY) / 2) + 4).toFixed(1));
      splitGapLbl.setAttribute("text-anchor", "end");

      sesRoundsLbl.setAttribute("x", (sEnd.x + 11).toFixed(1));
      sesRoundsLbl.setAttribute("y", (sEnd.y + 1).toFixed(1));
      sesRoundsSub.setAttribute("x", (sEnd.x + 11).toFixed(1));
      sesRoundsSub.setAttribute("y", (sEnd.y + 15).toFixed(1));

      var pinX = sEnd.x + 24;
      var pinY = sEnd.y - 44;
      genPin.setAttribute("x1", (sEnd.x + 4).toFixed(1));
      genPin.setAttribute("y1", (sEnd.y - 4).toFixed(1));
      genPin.setAttribute("x2", (pinX - 3).toFixed(1));
      genPin.setAttribute("y2", (pinY + 6).toFixed(1));
      genSesLbl.setAttribute("x", (pinX + 2).toFixed(1));
      genSesLbl.setAttribute("y", pinY.toFixed(1));
      genSesSub.setAttribute("x", (pinX + 2).toFixed(1));
      genSesSub.setAttribute("y", (pinY + 14).toFixed(1));

      splitG.setAttribute("opacity", String(clamp(1 - genMix * 2.0, 0, 1).toFixed(3)));
      genG.setAttribute("opacity", String(clamp((genMix - 0.45) * 1.9, 0, 1).toFixed(3)));
      var fitOp = clamp((genMix - 0.3) * 1.5, 0, 1).toFixed(3);
      fitLine.setAttribute("opacity", String(fitOp));
      fitCutG.setAttribute("opacity", String(fitOp));
      fitEndG.setAttribute("opacity", String(fitOp));

      floorG.setAttribute("opacity", String(clamp(1 - logMix * 1.8, 0, 1).toFixed(3)));
      slopeRefG.setAttribute("opacity", String(clamp((genMix * logMix - 0.35) * 1.6, 0, 1).toFixed(3)));
    }

    var currentMode = "rounds";
    var currentScale = "linear";
    var animId = null;

    function getStateKey(mode, scale) { return mode + "_" + scale; }

    function hideHover() {
      hoverG.setAttribute("opacity", "0");
      pill.classList.remove("is-visible");
    }

    function updateHover(evt) {
      var st = states[getStateKey(currentMode, currentScale)];
      var rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      var svgX = ((evt.clientX - rect.left) / rect.width) * W;
      var hx = clamp(svgX, M.l, M.l + IW);
      var rawX = st.xInv(hx);

      var sesRaw = currentMode === "generated" ? genSesRaw : roundsSesRaw;
      var refRaw = currentMode === "generated" ? genRefRaw : roundsRefRaw;

      var minDataX = Math.min(sesRaw[0][0], refRaw[0][0]);
      var maxDataX = Math.max(sesRaw[sesRaw.length - 1][0], refRaw[refRaw.length - 1][0]);
      var xVal = clamp(rawX, minDataX, maxDataX);
      var sx = clamp(st.xFn(xVal), M.l, M.l + IW);

      var hasRef = xVal >= refRaw[0][0] && xVal <= refRaw[refRaw.length - 1][0];
      var hasSes = xVal >= sesRaw[0][0] && xVal <= sesRaw[sesRaw.length - 1][0];
      var refVal = hasRef ? interpCol(refRaw, xVal, 1, st.useLogX) : null;
      var sesVal = hasSes ? interpCol(sesRaw, xVal, 1, st.useLogX) : null;
      var sesStopVal = sesRaw[sesRaw.length - 1][1];
      var sesStopX = sesRaw[sesRaw.length - 1][0];

      var hasFit = currentMode === "generated" && FIT_CURVE.length && xVal >= FIT_CURVE[0][0] && xVal <= FIT_CURVE[FIT_CURVE.length - 1][0];
      var fitVal = hasFit ? interpCol(FIT_CURVE, xVal, 1, true) : null;

      hoverLine.setAttribute("x1", sx.toFixed(1));
      hoverLine.setAttribute("x2", sx.toFixed(1));
      hoverLine.setAttribute("y1", M.t);
      hoverLine.setAttribute("y2", M.t + IH);

      var anchorY = M.t + IH * 0.45;
      if (refVal !== null) {
        var ry = clamp(st.yFn(refVal), M.t, M.t + IH);
        hoverRefDot.setAttribute("cx", sx.toFixed(1));
        hoverRefDot.setAttribute("cy", ry.toFixed(1));
        hoverRefDot.setAttribute("opacity", "1");
        anchorY = ry;
      } else {
        hoverRefDot.setAttribute("opacity", "0");
      }

      if (sesVal !== null) {
        var sy = clamp(st.yFn(sesVal), M.t, M.t + IH);
        hoverSesDot.setAttribute("cx", sx.toFixed(1));
        hoverSesDot.setAttribute("cy", sy.toFixed(1));
        hoverSesDot.setAttribute("opacity", "1");
        if (refVal === null) anchorY = sy;
      } else {
        hoverSesDot.setAttribute("opacity", "0");
      }

      if (fitVal !== null) {
        var fy = clamp(st.yFn(fitVal), M.t, M.t + IH);
        hoverFitDot.setAttribute("cx", sx.toFixed(1));
        hoverFitDot.setAttribute("cy", fy.toFixed(1));
        hoverFitDot.setAttribute("opacity", "0.85");
      } else {
        hoverFitDot.setAttribute("opacity", "0");
      }

      hoverG.setAttribute("opacity", "1");

      var isLog = currentScale === "loglog";
      var hdr = currentMode === "generated"
        ? "W = " + xVal.toFixed(2) + "M tokens"
        : "Round " + Math.round(xVal);

      function fmtCyc(v) {
        var c = Math.round(v).toLocaleString("en-US") + " cyc";
        if (!isLog) return c;
        var g = Math.max(0, Math.round(v - FLOOR));
        return "+" + g.toLocaleString("en-US") + " (" + Math.round(v).toLocaleString("en-US") + ")";
      }

      var sesStr = sesVal !== null
        ? fmtCyc(sesVal)
        : (currentMode === "generated"
            ? "stopped @ " + sesStopX.toFixed(2) + "M"
            : "stopped @ r" + Math.round(sesStopX));

      var refStr = refVal !== null ? fmtCyc(refVal) : "n/a";

      var footStr = "";
      if (currentMode === "rounds") {
        if (sesVal !== null && refVal !== null) {
          var gap = Math.round(sesVal - refVal);
          footStr = "Apparent gap: " + (gap >= 0 ? "+" : "\u2212") + Math.abs(gap) + " cyc";
        } else if (refVal !== null) {
          footStr = "Session halted at " + Math.round(sesStopVal).toLocaleString("en-US") + " cyc";
        }
      } else {
        if (sesVal !== null && refVal !== null) {
          var diff = Math.round(sesVal - refVal);
          footStr = "In-window fit \u00B7 same-W delta: " + (diff >= 0 ? "+" : "\u2212") + Math.abs(diff) + " cyc";
        } else if (fitVal !== null && refVal !== null) {
          var errCyc = fitVal - refVal;
          var errPct = (errCyc / refVal) * 100;
          var sign = errPct >= 0 ? "+" : "\u2212";
          var mult = xVal / FIT_CUTOFF;
          var horizonLbl = mult > 1 ? (mult.toFixed(1) + "\u00D7 forecast") : "In-window fit";
          footStr = horizonLbl + ": " + Math.round(fitVal).toLocaleString("en-US") + " cyc (" + sign + Math.abs(errPct).toFixed(1) + "% err)";
        }
      }

      pill.innerHTML =
        '<div class="chart-pill-hd">' + esc(hdr) + "</div>" +
        '<div class="chart-pill-row"><span class="chart-pill-key"><span class="chart-pill-dot" style="background:var(--c-amber)"></span>Session</span><span class="chart-pill-val">' + esc(sesStr) + "</span></div>" +
        '<div class="chart-pill-row"><span class="chart-pill-key"><span class="chart-pill-dot" style="background:var(--c-blue)"></span>Refresh</span><span class="chart-pill-val">' + esc(refStr) + "</span></div>" +
        (footStr ? '<div class="chart-pill-foot">' + esc(footStr) + "</div>" : "");

      pill.classList.add("is-visible");

      // Keep pill strictly inside the plot region (never overlapping right-margin forecast labels!)
      var hostW = host.clientWidth || rect.width;
      var hostH = host.clientHeight || rect.height;
      var pxX = (sx / W) * hostW;
      var pxY = (anchorY / H) * hostH;
      var pillW = pill.offsetWidth || 195;
      var pillH = pill.offsetHeight || 88;
      var plotL = (M.l / W) * hostW;
      var plotR = ((M.l + IW) / W) * hostW;
      var plotT = (M.t / H) * hostH;
      var plotB = ((M.t + IH) / H) * hostH;

      var leftPx = pxX + 12;
      if (leftPx + pillW > plotR - 4) leftPx = pxX - pillW - 12;
      leftPx = clamp(leftPx, Math.max(6, plotL + 4), Math.max(6, plotR - pillW - 4));

      // Prefer placing cleanly ABOVE the curve; flip BELOW if near top edge
      var topPx = pxY - pillH - 14;
      if (topPx < plotT + 4) topPx = pxY + 14;
      topPx = clamp(topPx, plotT + 4, Math.max(plotT + 4, plotB - pillH - 4));

      pill.style.transform = "translate(" + Math.round(leftPx) + "px, " + Math.round(topPx) + "px)";
    }

    hitRect.addEventListener("pointermove", updateHover);
    hitRect.addEventListener("pointerdown", updateHover);
    svg.addEventListener("pointerleave", function (e) {
      if (e && e.pointerType && e.pointerType !== "mouse") return;
      hideHover();
    });

    function setState(nextMode, nextScale, animate) {
      if (nextMode === currentMode && nextScale === currentScale && animate) return;
      hideHover();

      var prev = states[getStateKey(currentMode, currentScale)];
      var next = states[getStateKey(nextMode, nextScale)];
      var fromGen = currentMode === "generated" ? 1 : 0;
      var toGen = nextMode === "generated" ? 1 : 0;
      var fromLog = currentScale === "loglog" ? 1 : 0;
      var toLog = nextScale === "loglog" ? 1 : 0;

      currentMode = nextMode;
      currentScale = nextScale;

      modeBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.mode === nextMode));
      });
      scaleBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.scale === nextScale));
      });
      renderAxes(next);

      if (animId) cancelAnimationFrame(animId);
      if (!animate || REDUCED) {
        paint(next.ses, next.ref, next.fit, next.refAtStopY, toGen, toLog);
        return;
      }

      var dur = 480;
      var t0 = performance.now();
      function frame(now) {
        var u = clamp((now - t0) / dur, 0, 1);
        var e = ease(u);
        paint(
          mixPts(prev.ses, next.ses, e),
          mixPts(prev.ref, next.ref, e),
          mixPts(prev.fit, next.fit, e),
          prev.refAtStopY + (next.refAtStopY - prev.refAtStopY) * e,
          fromGen + (toGen - fromGen) * e,
          fromLog + (toLog - fromLog) * e
        );
        if (u < 1) animId = requestAnimationFrame(frame);
        else animId = null;
      }
      animId = requestAnimationFrame(frame);
    }

    modeBtns.forEach(function (b) {
      b.addEventListener("click", function () { setState(b.dataset.mode, currentScale, true); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          var target = currentMode === "rounds" ? "generated" : "rounds";
          setState(target, currentScale, true);
          var nb = document.querySelector('.depth-mode-btn[data-mode="' + target + '"]');
          if (nb) nb.focus();
        }
      });
    });

    scaleBtns.forEach(function (b) {
      b.addEventListener("click", function () { setState(currentMode, b.dataset.scale, true); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          var target = currentScale === "linear" ? "loglog" : "linear";
          setState(currentMode, target, true);
          var nb = document.querySelector('.depth-scale-btn[data-scale="' + target + '"]');
          if (nb) nb.focus();
        }
      });
    });

    setState("rounds", "linear", false);
  }

  /* ------------------------------------------------------------------------
     5. Visual 3a: Paired-Branch Reach Control Explorer (#reachExplorer)
        Consistent semantic colors across all 3 tabs:
          - teal (is-strong) = matched clearing lever
          - amber (is-warn)  = partial / degraded
          - grey (is-muted)  = null / stalled
     ------------------------------------------------------------------------ */
  function initReachExplorer() {
    var body = document.getElementById("reachBody");
    var sub = document.getElementById("reachSub");
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".reach-tab-btn[data-tab]"));
    var R = window.STORY_DATA && window.STORY_DATA.reach;
    if (!body || !R || !tabs.length) return;

    var SUBS = {
      session: "VLIW round-60 stalls (16 paired starts) \u00B7 10-round gain as % of clean-refresh recovery (\u00B1SE)",
      idea: "Telemetry stalled codecs (8 paired starts) \u00B7 bytes/log saved vs. placebo (100 sealed logs)",
      execution: "VLIW hard commits (8 paired commits) \u00B7 20-round gain vs. continuation (95% CI; paper Table 3 contrasts hints/review vs. placebo)",
    };

    var LINKS = {
      session: { href: "trajectories/index.html?run=vliw-haiku-session&round=60", label: "Inspect stalled VLIW run (r60) \u2192" },
      idea: { href: "trajectories/index.html?run=tel-tr-14&round=2", label: "Inspect Round-2 Python diff \u2192" },
      execution: { href: "trajectories/index.html?run=vliw-opus-session&round=4", label: "Inspect from-scratch Opus session (r4) \u2192" },
    };

    function bindRowDetails(rowsData, defaultDetail) {
      var detailEl = body.querySelector(".reach-detail");
      var rowBtns = Array.prototype.slice.call(body.querySelectorAll(".reach-row[data-idx]"));
      if (!detailEl || !rowBtns.length) return;

      function highlight(idx) {
        rowBtns.forEach(function (btn, i) {
          btn.classList.toggle("is-active", i === idx);
        });
        detailEl.textContent = (rowsData[idx] && rowsData[idx].detail) || defaultDetail;
      }

      rowBtns.forEach(function (btn) {
        var i = Number(btn.dataset.idx);
        btn.addEventListener("pointerenter", function () { highlight(i); });
        btn.addEventListener("click", function () { highlight(i); });
        btn.addEventListener("focus", function () { highlight(i); });
      });
    }

    function animateBars() {
      var bars = body.querySelectorAll("[data-target-w]");
      var whiskers = body.querySelectorAll("[data-target-wl]");
      if (REDUCED) {
        bars.forEach(function (el) { el.style.width = el.dataset.targetW; });
        whiskers.forEach(function (el) {
          el.style.left = el.dataset.targetWl;
          el.style.width = el.dataset.targetWw;
        });
        return;
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          bars.forEach(function (el) { el.style.width = el.dataset.targetW; });
          whiskers.forEach(function (el) {
            el.style.left = el.dataset.targetWl;
            el.style.width = el.dataset.targetWw;
          });
        });
      });
    }

    function renderSession() {
      var items = (R.session_floor || []).map(function (it) {
        // Keep exact label "Fresh + worn summary" (never relabel as /compact summary)
        var semKind = it.val >= 80 ? "strong" : (it.val >= 25 ? "warn" : "muted");
        return { label: it.label, val: it.val, se: it.se, kind: semKind, detail: it.detail };
      });
      var MAX = 118;
      var refPct = (100 / MAX) * 100;

      var html =
        '<div class="reach-axis-head">' +
          "<span>Intervention</span>" +
          '<div class="reach-axis-ticks">' +
            '<span style="left:0%">0%</span>' +
            '<span style="left:' + ((50 / MAX) * 100).toFixed(1) + '%">50%</span>' +
            '<span style="left:' + refPct.toFixed(1) + '%">100%</span>' +
          "</div>" +
          '<span class="reach-axis-right">Recovery</span>' +
        "</div>" +
        '<div class="reach-rows">';

      items.forEach(function (it, idx) {
        var wPct = clamp((it.val / MAX) * 100, 0.8, 100).toFixed(2) + "%";
        var lo = Math.max(0, it.val - it.se);
        var hi = Math.min(MAX, it.val + it.se);
        var wl = ((lo / MAX) * 100).toFixed(2) + "%";
        var ww = (((hi - lo) / MAX) * 100).toFixed(2) + "%";
        var subVal = it.se > 0 ? "\u00B1" + it.se + "% SE" : "ref (+40.6 cyc)";

        html +=
          '<button type="button" class="reach-row' + (idx === 0 ? " is-active" : "") + '" data-idx="' + idx + '">' +
            '<span class="reach-lbl">' + esc(it.label) + "</span>" +
            '<div class="reach-track">' +
              '<div class="reach-track-bg"></div>' +
              '<div class="reach-ref-line" style="left:' + refPct.toFixed(2) + '%"></div>' +
              '<div class="reach-bar is-' + esc(it.kind) + '" style="left:0;width:0%" data-target-w="' + wPct + '"></div>' +
              (it.se > 0 ? '<div class="reach-whisker" style="left:' + wl + ';width:0%" data-target-wl="' + wl + '" data-target-ww="' + ww + '"></div>' : "") +
            "</div>" +
            '<span class="reach-val">' + it.val + '%<span class="reach-val-sub">' + esc(subVal) + "</span></span>" +
          "</button>";
      });

      html +=
        "</div>" +
        '<div class="reach-footer">' +
          '<span class="reach-detail">' + esc(items[0].detail) + "</span>" +
          '<a class="reach-link" href="' + LINKS.session.href + '">' + esc(LINKS.session.label) + "</a>" +
        "</div>";

      body.innerHTML = html;
      bindRowDetails(items, items[0].detail);
      animateBars();
    }

    function renderIdea() {
      var arms = (R.idea_floor && R.idea_floor.arms) || [];
      var MAX = 500;

      function dotsHtml(crossed, total) {
        var s = '<span class="reach-dots" aria-label="' + crossed + " of " + total + ' crossed to device-free">';
        for (var i = 0; i < total; i++) {
          s += '<span class="reach-dot' + (i < crossed ? " is-filled" : "") + '"></span>';
        }
        return s + "</span>";
      }

      var html =
        '<div class="reach-axis-head">' +
          "<span>Branch arm (extra cost)</span>" +
          '<div class="reach-axis-ticks">' +
            '<span style="left:0%">0 B</span>' +
            '<span style="left:50%">+250 B</span>' +
            '<span style="left:100%">+500 B</span>' +
          "</div>" +
          '<span class="reach-axis-right">Gain &middot; Crossed</span>' +
        "</div>" +
        '<div class="reach-rows">';

      arms.forEach(function (arm, idx) {
        var wPct = arm.gain_vs_placebo > 0 ? clamp((arm.gain_vs_placebo / MAX) * 100, 1.5, 100).toFixed(2) + "%" : "1.2%";
        var valTxt = arm.gain_vs_placebo > 0 ? "+" + arm.gain_vs_placebo + " B" : "0 B (ref)";
        var lbl = arm.id === "haiku_rev" ? "Same-model Haiku review" : arm.id === "opus_rev" ? "Opus review" : arm.label;
        var semKind = arm.gain_vs_placebo > 0 ? "strong" : "muted";

        html +=
          '<button type="button" class="reach-row' + (idx === 1 ? " is-active" : "") + '" data-idx="' + idx + '">' +
            '<span class="reach-lbl"><span>' + esc(lbl) + '</span><span class="reach-cost">' + esc(arm.cost) + "</span></span>" +
            '<div class="reach-track">' +
              '<div class="reach-track-bg"></div>' +
              '<div class="reach-bar is-' + semKind + '" style="left:0;width:0%" data-target-w="' + wPct + '"></div>' +
            "</div>" +
            '<div class="reach-idea-right">' +
              '<span class="reach-val">' + esc(valTxt) + "</span>" +
              '<div style="display:flex;align-items:center;gap:0.35rem">' +
                dotsHtml(arm.crossed, arm.total) +
                '<span class="reach-val-sub">' + arm.crossed + "/" + arm.total + "</span>" +
              "</div>" +
            "</div>" +
          "</button>";
      });

      html +=
        "</div>" +
        '<div class="reach-pos-ctrl">' +
          '<span><strong>Structural hint</strong> (positive control): once told the idea, Haiku codes device-free cleanly every time.</span>' +
          '<span class="reach-pos-meta">' +
            dotsHtml(8, 8) +
            '<a class="reach-link" href="trajectories/index.html?run=tel-ti-14h&round=1">Inspect hinted run (r1) &rarr;</a>' +
          "</span>" +
        "</div>" +
        '<div class="reach-footer">' +
          '<span class="reach-detail">' + esc((arms[1] && arms[1].detail) || "") + "</span>" +
          '<a class="reach-link" href="' + LINKS.idea.href + '">' + esc(LINKS.idea.label) + "</a>" +
        "</div>";

      body.innerHTML = html;
      bindRowDetails(arms, (arms[1] && arms[1].detail) || "");
      animateBars();
    }

    function renderExecution() {
      var items = R.execution_floor || [];
      var clears = items.filter(function (it) { return it.clears; });
      var stalls = items.filter(function (it) { return !it.clears; });
      var ordered = clears.concat(stalls);

      var MIN = -4, MAX = 46, SPAN = MAX - MIN;
      var zeroPct = ((0 - MIN) / SPAN) * 100; // 8%
      function toPct(v) { return clamp(((v - MIN) / SPAN) * 100, 0, 100); }

      function rowHtml(it, idx) {
        var barW = Math.max(0.8, (Math.max(0, it.val) / SPAN) * 100).toFixed(2) + "%";
        var wl = toPct(it.lo).toFixed(2) + "%";
        var ww = Math.max(0.5, toPct(it.hi) - toPct(it.lo)).toFixed(2) + "%";
        var semKind = it.clears ? "strong" : "muted";
        var loStr = it.lo < 0 ? "\u2212" + Math.abs(it.lo).toFixed(1) : it.lo.toFixed(1);

        return (
          '<button type="button" class="reach-row' + (idx === 0 ? " is-active" : "") + '" data-idx="' + idx + '">' +
            '<span class="reach-lbl">' + esc(it.label) + "</span>" +
            '<div class="reach-track">' +
              '<div class="reach-track-bg"></div>' +
              '<div class="reach-zero-line" style="left:' + zeroPct.toFixed(2) + '%"></div>' +
              '<div class="reach-bar is-' + semKind + '" style="left:' + zeroPct.toFixed(2) + '%;width:0%" data-target-w="' + barW + '"></div>' +
              '<div class="reach-whisker" style="left:' + wl + ';width:0%" data-target-wl="' + wl + '" data-target-ww="' + ww + '"></div>' +
            "</div>" +
            '<span class="reach-val">+' + it.val.toFixed(1) + ' cyc<span class="reach-val-sub">[' + loStr + ", " + it.hi.toFixed(1) + "]</span></span>" +
          "</button>"
        );
      }

      var html =
        '<div class="reach-axis-head">' +
          "<span>Intervention at floor commit</span>" +
          '<div class="reach-axis-ticks">' +
            '<span style="left:' + zeroPct.toFixed(1) + '%">0</span>' +
            '<span style="left:' + toPct(15).toFixed(1) + '%">+15</span>' +
            '<span style="left:' + toPct(30).toFixed(1) + '%">+30</span>' +
            '<span style="left:' + toPct(45).toFixed(1) + '%">+45 cyc</span>' +
          "</div>" +
          '<span class="reach-axis-right">Mean (95% CI)</span>' +
        "</div>" +
        '<div class="reach-group-lbl is-clear">Clears execution floor (95% CI strictly positive)</div>' +
        '<div class="reach-rows">' +
          clears.map(function (it, i) { return rowHtml(it, i); }).join("") +
        "</div>" +
        '<div class="reach-group-lbl is-stall">Stalls at floor (95% CI crosses zero)</div>' +
        '<div class="reach-rows">' +
          stalls.map(function (it, i) { return rowHtml(it, clears.length + i); }).join("") +
        "</div>" +
        '<div class="reach-footer">' +
          '<span class="reach-detail">' + esc((ordered[0] && ordered[0].detail) || "") + "</span>" +
          '<a class="reach-link" href="' + LINKS.execution.href + '">' + esc(LINKS.execution.label) + "</a>" +
        "</div>";

      body.innerHTML = html;
      bindRowDetails(ordered, (ordered[0] && ordered[0].detail) || "");
      animateBars();
    }

    function setTab(nextTab) {
      tabs.forEach(function (b) {
        var on = b.dataset.tab === nextTab;
        b.setAttribute("aria-selected", String(on));
        b.setAttribute("aria-pressed", String(on));
      });
      if (sub) sub.textContent = SUBS[nextTab] || "";

      if (nextTab === "session") renderSession();
      else if (nextTab === "idea") renderIdea();
      else renderExecution();
    }

    tabs.forEach(function (b, idx) {
      b.addEventListener("click", function () { setTab(b.dataset.tab); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          var nxt = tabs[(idx + 1) % tabs.length];
          setTab(nxt.dataset.tab);
          nxt.focus();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          var prv = tabs[(idx - 1 + tabs.length) % tabs.length];
          setTab(prv.dataset.tab);
          prv.focus();
        }
      });
    });

    setTab("session");
  }

  /* ------------------------------------------------------------------------
     6. Visual 3b: Live Interactive Animated Basin-Jump Map (#ideaMapInteractive)
        Powered strictly by window.IDEA_MAP_DATA (988 codecs, 3 KDE hulls,
        24 real paired trajectories over Rounds 0..15).
     ------------------------------------------------------------------------ */
  function initIdeaMap() {
    var host = document.getElementById("ideaMapHost");
    var subEl = document.getElementById("ideaMapSub");
    var slider = document.getElementById("ideaRoundSlider");
    var roundLbl = document.getElementById("ideaRoundLabel");
    var playBtn = document.getElementById("ideaPlayBtn");
    var metricsEl = document.getElementById("ideaMapMetrics");
    var viewerLink = document.getElementById("ideaViewerLink");
    var armBtns = Array.prototype.slice.call(document.querySelectorAll(".idea-arm-btn[data-arm]"));
    var IM = window.IDEA_MAP_DATA;
    if (!host || !IM || !IM.arms) return;

    var W = 780, H = 390, M = { t: 28, r: 30, b: 44, l: 56 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;

    function xPx(x) { return M.l + ((x - IM.xlim[0]) / (IM.xlim[1] - IM.xlim[0])) * IW; }
    function yPx(y) { return M.t + ((IM.ylim[1] - y) / (IM.ylim[1] - IM.ylim[0])) * IH; }

    // Continuous editorial bytes/log color scale (6,540 B teal-blue -> 7,200 B ochre -> 8,150 B coral)
    function bytesColor(b) {
      var bMin = IM.bytes_range[0], bMax = IM.bytes_range[1];
      var t = clamp((b - bMin) / (bMax - bMin), 0, 1);
      // 3-stop smooth RGB interpolation: #0f766e -> #2f7db8 -> #d4893b -> #c2553a
      var stops = [
        [0.00, [15, 118, 110]],
        [0.32, [49, 130, 189]],
        [0.64, [214, 148, 66]],
        [1.00, [196, 82, 58]],
      ];
      for (var i = 1; i < stops.length; i++) {
        if (t <= stops[i][0]) {
          var f = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
          var c0 = stops[i - 1][1], c1 = stops[i][1];
          var r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
          var g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
          var bl = Math.round(c0[2] + (c1[2] - c0[2]) * f);
          return "rgb(" + r + "," + g + "," + bl + ")";
        }
      }
      return "rgb(196,82,58)";
    }

    function hullPath(pts) {
      return pts.map(function (p, i) {
        return (i ? "L" : "M") + xPx(p[0]).toFixed(1) + "," + yPx(p[1]).toFixed(1);
      }).join("") + "Z";
    }

    function prettyBasinName(b) {
      if (b === "devfree") return "Device-free";
      if (b === "mixer") return "Bit-mixer";
      return "Row-by-row";
    }

    host.innerHTML = "";
    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": "Interactive Telemetry code-space PCA map showing 8 paired runs moving across Row-by-row, Bit-mixer, and Device-free basins from Round 0 to 15.",
    }, host);

    var pill = document.createElement("div");
    pill.className = "chart-pill";
    pill.setAttribute("role", "status");
    pill.setAttribute("aria-live", "off");
    host.appendChild(pill);

    // Gradient definition for bytes/log legend bar
    var defs = svgEl("defs", null, svg);
    var grad = svgEl("linearGradient", { id: "ideaBytesGrad", x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, defs);
    svgEl("stop", { offset: "0%", "stop-color": bytesColor(IM.bytes_range[0]) }, grad);
    svgEl("stop", { offset: "32%", "stop-color": bytesColor(IM.bytes_range[0] + 0.32 * (IM.bytes_range[1] - IM.bytes_range[0])) }, grad);
    svgEl("stop", { offset: "64%", "stop-color": bytesColor(IM.bytes_range[0] + 0.64 * (IM.bytes_range[1] - IM.bytes_range[0])) }, grad);
    svgEl("stop", { offset: "100%", "stop-color": bytesColor(IM.bytes_range[1]) }, grad);

    var arrowMkr = svgEl("marker", {
      id: "ideaLeapArrow", viewBox: "0 0 10 10", refX: "6.5", refY: "5",
      markerWidth: "5.5", markerHeight: "5.5", orient: "auto",
    }, defs);
    svgEl("path", { d: "M 1 2 L 8.5 5 L 1 8 z", fill: "var(--c-teal)" }, arrowMkr);

    // Subtle grid & axes
    [-1.0, -0.5, 0.0, 0.5, 1.0, 1.5].forEach(function (xv) {
      var xx = xPx(xv);
      if (xx < M.l || xx > M.l + IW) return;
      svgEl("line", { class: "svg-grid", x1: xx.toFixed(1), x2: xx.toFixed(1), y1: M.t, y2: M.t + IH }, svg);
      svgEl("text", { class: "svg-tick", x: xx.toFixed(1), y: M.t + IH + 17, "text-anchor": "middle" }, svg, xv === 0 ? "0" : (xv < 0 ? "\u2212" + Math.abs(xv).toFixed(1) : xv.toFixed(1)));
    });
    [-1.0, -0.5, 0.0, 0.5, 1.0].forEach(function (yv) {
      var yy = yPx(yv);
      if (yy < M.t || yy > M.t + IH) return;
      svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy.toFixed(1), y2: yy.toFixed(1) }, svg);
      svgEl("text", { class: "svg-tick", x: M.l - 8, y: (yy + 3.5).toFixed(1), "text-anchor": "end" }, svg, yv === 0 ? "0" : (yv < 0 ? "\u2212" + Math.abs(yv).toFixed(1) : yv.toFixed(1)));
    });

    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);
    svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 8, "text-anchor": "middle" }, svg, "Code-map axis 1 (PC1, " + IM.var1 + "% variance)");
    svgEl("text", {
      class: "svg-axlbl", x: 16, y: M.t + IH / 2, "text-anchor": "middle",
      transform: "rotate(-90 16 " + (M.t + IH / 2) + ")",
    }, svg, "Code-map axis 2 (PC2, " + IM.var2 + "%)");

    // 3 KDE Basin Hulls
    var hullsG = svgEl("g", null, svg);
    svgEl("path", {
      d: hullPath(IM.hulls.rank),
      fill: "var(--c-slate)", "fill-opacity": "0.09",
      stroke: "var(--c-slate)", "stroke-opacity": "0.34", "stroke-width": "1.2",
    }, hullsG);
    svgEl("path", {
      d: hullPath(IM.hulls.mixer),
      fill: "var(--c-amber)", "fill-opacity": "0.09",
      stroke: "var(--c-amber)", "stroke-opacity": "0.38", "stroke-width": "1.2",
    }, hullsG);
    svgEl("path", {
      d: hullPath(IM.hulls.devfree),
      fill: "var(--c-teal)", "fill-opacity": "0.10",
      stroke: "var(--c-teal)", "stroke-opacity": "0.52", "stroke-width": "1.6", "stroke-dasharray": "5 4",
    }, hullsG);

    // Basin labels with live snapshot %
    var rankLbl = svgEl("text", { class: "svg-sublbl", x: 190, y: 105, fill: "var(--soft)", "font-weight": "600" }, svg, "");
    var mixerLbl = svgEl("text", { class: "svg-sublbl", x: 248, y: 292, "text-anchor": "end", fill: "var(--c-amber)", "font-weight": "600" }, svg, "");
    var devLbl = svgEl("text", { class: "svg-lbl", x: 532, y: 80, "text-anchor": "middle", fill: "var(--c-teal)" }, svg, "");

    // Top-left compact colorbar + glyph key (clean wide-open area)
    var legG = svgEl("g", null, svg);
    svgEl("text", { class: "svg-sublbl", x: M.l + 12, y: M.t + 12 }, legG, "Bytes/log (lower = better)");
    svgEl("rect", { x: M.l + 12, y: M.t + 18, width: 108, height: 7, rx: 3.5, fill: "url(#ideaBytesGrad)" }, legG);
    svgEl("text", { class: "svg-tick", x: M.l + 12, y: M.t + 36 }, legG, "6,540");
    svgEl("text", { class: "svg-tick", x: M.l + 120, y: M.t + 36, "text-anchor": "end" }, legG, "8,150 B");

    // Tiny glyph legend
    svgEl("path", { d: triPath(M.l + 16, M.t + 52, 4.2), fill: "var(--bg-2)", stroke: "var(--muted)", "stroke-width": "1.3" }, legG);
    var startLegLbl = svgEl("text", { class: "svg-sublbl", x: M.l + 24, y: M.t + 55 }, legG, "r0 stalled start");
    svgEl("path", { d: starPath(M.l + 16, M.t + 69, 5.2, 2.4), fill: "var(--c-teal)", stroke: "var(--bg-2)", "stroke-width": "1" }, legG);
    svgEl("text", { class: "svg-sublbl", x: M.l + 24, y: M.t + 72 }, legG, "device-free basin");

    // Dynamic trajectory layer + focal callout
    var trajG = svgEl("g", null, svg);
    var calloutG = svgEl("g", { "pointer-events": "none" }, svg);
    var callLine = svgEl("line", { stroke: "var(--c-teal)", "stroke-width": "1.15", "stroke-dasharray": "3 2", "stroke-opacity": "0.8" }, calloutG);
    var callTitle = svgEl("text", { class: "svg-lbl", x: 476, y: 318, fill: "var(--ink)" }, calloutG, "");
    var callSub = svgEl("text", { class: "svg-sublbl", x: 476, y: 332 }, calloutG, "");

    var currentArm = "haiku";
    var currentRound = 15;
    var playTimer = null;

    function hidePill() { pill.classList.remove("is-visible"); }

    function showRunPill(run, step, cx, cy) {
      var hostW = host.clientWidth || W;
      var hostH = host.clientHeight || H;
      var pxX = (cx / W) * hostW;
      var pxY = (cy / H) * hostH;

      pill.innerHTML =
        '<div class="chart-pill-hd">' + esc(run.id) + (run.focus ? " (featured)" : "") + " &middot; Round " + step[0] + "</div>" +
        '<div class="chart-pill-row"><span class="chart-pill-key">Incumbent</span><span class="chart-pill-val">' + Math.round(step[3]).toLocaleString("en-US") + " B/log</span></div>" +
        '<div class="chart-pill-row"><span class="chart-pill-key">Basin</span><span class="chart-pill-val">' + esc(prettyBasinName(step[4])) + "</span></div>";
      pill.classList.add("is-visible");

      var pillW = pill.offsetWidth || 185;
      var pillH = pill.offsetHeight || 72;
      var leftPx = pxX + 12;
      if (leftPx + pillW > hostW - 8) leftPx = pxX - pillW - 12;
      leftPx = clamp(leftPx, 8, Math.max(8, hostW - pillW - 8));
      var topPx = pxY - pillH - 12;
      if (topPx < 8) topPx = pxY + 14;
      topPx = clamp(topPx, 8, Math.max(8, hostH - pillH - 8));
      pill.style.transform = "translate(" + Math.round(leftPx) + "px, " + Math.round(topPx) + "px)";
    }

    function armMinRound(arm) { return arm && arm.min_round != null ? arm.min_round : 0; }
    function armMaxRound(arm) { return arm && arm.max_round != null ? arm.max_round : 15; }

    function syncPlayBtnLabel() {
      if (!playBtn) return;
      var arm = IM.arms[currentArm];
      var lo = armMinRound(arm), hi = armMaxRound(arm);
      if (playTimer) {
        playBtn.classList.add("is-playing");
        playBtn.textContent = "\u275A\u275A Pause";
        playBtn.setAttribute("aria-label", "Pause trajectory animation");
      } else {
        playBtn.classList.remove("is-playing");
        var midRun = currentRound > lo && currentRound < hi;
        playBtn.textContent = midRun ? ("\u25B6 Resume (" + currentRound + "\u2192" + hi + ")") : ("\u25B6 Replay " + lo + "\u2192" + hi);
        playBtn.setAttribute("aria-label", midRun ? "Resume trajectory animation" : "Replay trajectory animation");
      }
    }

    function stopPlay() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
      }
      syncPlayBtnLabel();
    }

    function render() {
      hidePill();
      var arm = IM.arms[currentArm];
      if (!arm) return;

      var isUnaided = currentArm === "unaided";
      var loR = armMinRound(arm);
      var hiR = armMaxRound(arm);
      currentRound = clamp(currentRound, loR, hiR);

      if (subEl) {
        subEl.textContent = isUnaided
          ? "988 Telemetry compressors \u00B7 single unaided Haiku session (tw-14) over 30 rounds"
          : "988 Telemetry compressors \u00B7 8 paired stalled starts over 15 fresh rounds";
      }

      rankLbl.textContent = "Row-by-row \u00B7 " + arm.snapshot_pcts.rank + "%";
      mixerLbl.textContent = "Bit-mixer \u00B7 " + arm.snapshot_pcts.mixer + "%";
      devLbl.textContent = "Device-free basin \u00B7 " + arm.snapshot_pcts.devfree + "% of snapshots";
      if (startLegLbl) startLegLbl.textContent = isUnaided ? "r1 starting codec" : "r0 stalled start";

      trajG.innerHTML = "";
      var crossedNow = 0;
      var focalRun = null;
      var focalStep = null;

      // Draw sibling runs first, focal run on top
      var ordered = arm.runs.slice().sort(function (a, b) {
        return (a.focus ? 1 : 0) - (b.focus ? 1 : 0);
      });

      ordered.forEach(function (run) {
        var rIdx = clamp(currentRound - loR, 0, run.steps.length - 1);
        var cur = run.steps[rIdx];
        var st0 = run.steps[0];
        if (cur[4] === "devfree") crossedNow++;
        if (run.focus) {
          focalRun = run;
          focalStep = cur;
        }

        var isFocus = Boolean(run.focus);
        var pathPts = [];
        for (var i = 0; i <= rIdx; i++) {
          pathPts.push((i ? "L" : "M") + xPx(run.steps[i][1]).toFixed(1) + "," + yPx(run.steps[i][2]).toFixed(1));
        }

        if (rIdx > 0) {
          var strokeCol = isFocus
            ? (cur[4] === "devfree" ? "var(--c-teal)" : "var(--c-amber)")
            : (cur[4] === "devfree" ? "var(--c-teal)" : "var(--c-slate)");
          svgEl("path", {
            d: pathPts.join(""),
            fill: "none",
            stroke: strokeCol,
            "stroke-width": isFocus ? "2.4" : "1.2",
            "stroke-opacity": isFocus ? "0.9" : "0.42",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "marker-end": (isFocus && cur[4] === "devfree") ? "url(#ideaLeapArrow)" : null,
          }, trajG);

          // On unaided 30-round trace, render faint stepping stones along the path so readers see the wandering
          if (isUnaided) {
            for (var k = 1; k < rIdx; k++) {
              var sk = run.steps[k];
              var dk = svgEl("circle", {
                cx: xPx(sk[1]).toFixed(1), cy: yPx(sk[2]).toFixed(1),
                r: "2.6",
                fill: bytesColor(sk[3]),
                "fill-opacity": "0.68",
                stroke: "var(--bg-2)",
                "stroke-width": "0.9",
                style: "cursor:pointer",
              }, trajG);
              (function (stepObj, sx, sy) {
                dk.addEventListener("pointerenter", function () { showRunPill(run, stepObj, sx, sy); });
                dk.addEventListener("pointerleave", function (e) { if (!e || !e.pointerType || e.pointerType === "mouse") hidePill(); });
              })(sk, xPx(sk[1]), yPx(sk[2]));
            }
          }
        }

        // Start triangle (r0 for paired arms, r1 field-split start for unaided tw-14)
        var x0 = xPx(st0[1]), y0 = yPx(st0[2]);
        var tNode = svgEl("path", {
          d: triPath(x0, y0, isFocus ? 5.2 : 4.1),
          fill: "var(--bg-2)",
          stroke: isFocus ? "var(--ink)" : "var(--muted)",
          "stroke-width": isFocus ? "1.6" : "1.2",
          style: "cursor:pointer",
        }, trajG);
        tNode.addEventListener("pointerenter", function () { showRunPill(run, st0, x0, y0); });
        tNode.addEventListener("pointerleave", function (e) { if (!e || !e.pointerType || e.pointerType === "mouse") hidePill(); });

        // Current round endpoint (star if device-free, circle otherwise)
        var cx = xPx(cur[1]), cy = yPx(cur[2]);
        var col = bytesColor(cur[3]);
        var endNode;
        if (cur[4] === "devfree") {
          if (isFocus) {
            svgEl("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: "12.5", fill: "var(--c-teal)", "fill-opacity": "0.18" }, trajG);
          }
          endNode = svgEl("path", {
            d: starPath(cx, cy, isFocus ? 9.5 : 7.0, isFocus ? 4.3 : 3.2),
            fill: col,
            stroke: "var(--bg-2)",
            "stroke-width": isFocus ? "1.8" : "1.3",
            style: "cursor:pointer",
          }, trajG);
        } else {
          if (isFocus) {
            svgEl("circle", { cx: cx.toFixed(1), cy: cy.toFixed(1), r: "9.5", fill: "var(--c-amber)", "fill-opacity": "0.18" }, trajG);
          }
          endNode = svgEl("circle", {
            cx: cx.toFixed(1), cy: cy.toFixed(1),
            r: isFocus ? "6.0" : "4.4",
            fill: col,
            stroke: "var(--bg-2)",
            "stroke-width": isFocus ? "1.8" : "1.2",
            style: "cursor:pointer",
          }, trajG);
        }
        endNode.addEventListener("pointerenter", function () { showRunPill(run, cur, cx, cy); });
        endNode.addEventListener("pointerleave", function (e) { if (!e || !e.pointerType || e.pointerType === "mouse") hidePill(); });
      });

      // Clean focal run annotation in empty lower-right zone
      if (focalRun && focalStep) {
        var fx = xPx(focalStep[1]), fy = yPx(focalStep[2]);
        var crossed = focalStep[4] === "devfree";
        callLine.setAttribute("x1", (fx + (crossed ? 4 : 6)).toFixed(1));
        callLine.setAttribute("y1", (fy + (crossed ? 10 : 7)).toFixed(1));
        callLine.setAttribute("x2", "472");
        callLine.setAttribute("y2", "314");
        callLine.setAttribute("stroke", crossed ? "var(--c-teal)" : (isUnaided ? "var(--c-amber)" : "var(--c-slate)"));

        var bStr = Math.round(focalStep[3]).toLocaleString("en-US") + " B";
        if (isUnaided) {
          callTitle.textContent = "Unaided " + focalRun.id + " (Round " + currentRound + " \u00B7 " + bStr + ")";
          callSub.textContent = "Explores Row-by-row for 30 rounds; stalls without crossing";
        } else if (currentArm === "haiku") {
          callTitle.textContent = crossed ? ("Featured " + focalRun.id + " \u2192 Device-free (" + bStr + ")") : ("Featured " + focalRun.id + " (Round " + currentRound + ", " + bStr + ")");
          callSub.textContent = crossed ? "Crossed in Round 2 after standalone Haiku review" : "Starts trapped in Row-by-row; watch Round 2";
        } else if (currentArm === "opus") {
          callTitle.textContent = crossed ? ("Featured " + focalRun.id + " \u2192 Device-free (" + bStr + ")") : ("Featured " + focalRun.id + " (Round " + currentRound + ", " + bStr + ")");
          callSub.textContent = crossed ? "Crossed in Round 1 after standalone Opus review" : "Starts trapped in Row-by-row; watch Round 1";
        } else {
          callTitle.textContent = "Featured " + focalRun.id + " (" + bStr + ")";
          callSub.textContent = "Stays anchored in Row-by-row (0/8 cross)";
        }
      }

      if (roundLbl) roundLbl.textContent = "Round " + currentRound + " / " + hiR;
      if (slider) {
        slider.min = String(loR);
        slider.max = String(hiR);
        slider.value = String(currentRound);
        slider.setAttribute("aria-valuetext", "Round " + currentRound + " of " + hiR);
      }
      syncPlayBtnLabel();

      if (metricsEl && focalRun && focalStep) {
        if (isUnaided) {
          metricsEl.innerHTML =
            '<span>Basin: <span class="sm-warn">Row-by-row (trapped)</span></span>' +
            '<span class="sm-sep">&middot;</span>' +
            '<span>Best through r' + currentRound + ': <span class="sm-val">' + Math.round(focalStep[3]).toLocaleString("en-US") + " B/log</span></span>";
        } else {
          var crossCls = crossedNow > 0 ? "sm-good" : "sm-val";
          metricsEl.innerHTML =
            '<span>In device-free: <span class="' + crossCls + '">' + crossedNow + "/8</span></span>" +
            '<span class="sm-sep">&middot;</span>' +
            '<span>Focal ' + esc(focalRun.id) + ': <span class="sm-val">' + Math.round(focalStep[3]).toLocaleString("en-US") + " B/log</span></span>";
        }
      }

      if (viewerLink) {
        if (isUnaided) {
          viewerLink.href = "trajectories/index.html?run=tel-tw-14&round=" + currentRound;
          viewerLink.textContent = "Inspect tw-14 trajectory \u2192";
        } else if (currentArm === "haiku") {
          viewerLink.href = "trajectories/index.html?run=tel-tr-14&round=2";
          viewerLink.textContent = "Inspect Round-2 Python diff (+143/\u2212165 lines) \u2192";
        } else if (currentArm === "opus") {
          viewerLink.href = "trajectories/index.html?run=tel-to-14&round=1";
          viewerLink.textContent = "Inspect Round-1 Opus leap \u2192";
        } else {
          viewerLink.href = "trajectories/index.html?run=tel-ti-14p&round=13";
          viewerLink.textContent = "Inspect placebo run (ti-14p) \u2192";
        }
      }
    }

    function setArm(nextArm) {
      currentArm = nextArm;
      var arm = IM.arms[nextArm];
      currentRound = armMaxRound(arm);
      stopPlay();
      armBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.arm === nextArm));
      });
      render();
    }

    armBtns.forEach(function (b, idx) {
      b.addEventListener("click", function () { setArm(b.dataset.arm); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          var nxt = armBtns[(idx + 1) % armBtns.length];
          setArm(nxt.dataset.arm);
          nxt.focus();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          var prv = armBtns[(idx - 1 + armBtns.length) % armBtns.length];
          setArm(prv.dataset.arm);
          prv.focus();
        }
      });
    });

    if (slider) {
      slider.addEventListener("input", function () {
        stopPlay();
        currentRound = Number(slider.value);
        render();
      });
    }

    function startPlay() {
      var arm = IM.arms[currentArm];
      var loR = armMinRound(arm), hiR = armMaxRound(arm);
      if (currentRound >= hiR) {
        currentRound = loR;
        render();
      }
      var stepMs = (hiR - loR) > 20 ? (REDUCED ? 320 : 175) : (REDUCED ? 500 : 310);
      playTimer = setInterval(function () {
        if (currentRound >= hiR) {
          stopPlay();
          return;
        }
        currentRound += 1;
        render();
      }, stepMs);
      syncPlayBtnLabel();
    }

    if (playBtn) {
      playBtn.addEventListener("click", function () {
        if (playTimer) {
          stopPlay();
          return;
        }
        startPlay();
      });
    }

    setArm("haiku");
    if (!REDUCED && "IntersectionObserver" in window) {
      currentRound = 0;
      render();
      var autoPlayed = false;
      var obsIdea = new IntersectionObserver(function (entries) {
        if (!autoPlayed && entries.some(function (en) { return en.isIntersecting; })) {
          autoPlayed = true;
          obsIdea.disconnect();
          if (currentArm === "haiku" && currentRound === 0) startPlay();
        }
      }, { threshold: 0.35 });
      obsIdea.observe(host);
    }
  }

  /* ------------------------------------------------------------------------
     7. Visual 4: Interactive Width Hard Edge vs Unsaturated Climb
        - Qwen3.8: Hard edge (alpha_N = 0.75), N<=16 subset fit (11.95; full-pool
          11.87; obs. 11.83), finite-N Gaussian (15.46, +31%), 10x10 teams (16.54, +40%)
        - DeepSeek-V4.1: No saturation observed through N=96 (23.67 solo),
          finite-N Gaussian undershoots (21.37, -10%), 10x10 teams (31.81, +34%)
     ------------------------------------------------------------------------ */
  function initWidthChart() {
    var host = document.getElementById("widthChartHost");
    var slider = document.getElementById("widthSlider");
    var readout = document.getElementById("widthReadout");
    var metricsEl = document.getElementById("widthMetrics");
    var titleEl = document.getElementById("widthTitle");
    var subEl = document.getElementById("widthSub");
    var regimeBtns = Array.prototype.slice.call(document.querySelectorAll(".width-regime-btn[data-regime]"));

    var FEAT = window.STORY_DATA && window.STORY_DATA.width && window.STORY_DATA.width.external_featured;
    var QWEN = FEAT && FEAT["qwen3.8-27b/kda"];
    var DEEP = FEAT && FEAT["deepseek-v4.1-flash/kda"];
    if (!host || !QWEN) return;

    var TOPO = (window.STORY_DATA.width.topology || []).find(function (t) { return t.task === "kda"; });
    var ORCH100 = TOPO ? TOPO.orch100 : 11.17;

    var W = 780, H = 400, M = { t: 28, r: 90, b: 48, l: 64 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;
    var lMin = Math.log(0.92), lMax = Math.log(108);
    function xPx(n) { return M.l + ((Math.log(n) - lMin) / (lMax - lMin)) * IW; }
    var xDiv = M.l + IW + 12;
    var xTeam = M.l + IW + 46;

    function diamondPath(cx, cy, r) {
      return "M" + cx.toFixed(1) + "," + (cy - r).toFixed(1) +
        "L" + (cx + r).toFixed(1) + "," + cy.toFixed(1) +
        "L" + cx.toFixed(1) + "," + (cy + r).toFixed(1) +
        "L" + (cx - r).toFixed(1) + "," + cy.toFixed(1) + "Z";
    }

    var currentIdx = 7; // N = 16
    var activeUpdater = null;

    function buildChart(regime) {
      var isDeep = regime === "deepseek" && Boolean(DEEP);
      var DATA = isDeep ? DEEP : QWEN;
      var EMP = DATA.empirical;
      // P0-2 FIX: DeepSeek uses true log-linear fit (straight line on log-x), NOT degenerate bounded fit
      var MODEL_CURVE = isDeep ? DATA.fits_oos16.loglin : DATA.fits_oos16.bounded;
      var GAUSS = DATA.fits_oos16.gaussian;
      var EDGE = isDeep ? null : (DATA.L_edge_paper || DATA.fits.fit_edge);
      var TEAM10 = DATA.team10;

      var Y_MIN = isDeep ? 10.0 : 6.5;
      var Y_MAX = isDeep ? 34.8 : 17.8;
      var Y_TICKS = isDeep ? [12, 16, 20, 24, 28, 32] : [8, 10, 12, 14, 16];
      function yPx(v) { return M.t + ((Y_MAX - v) / (Y_MAX - Y_MIN)) * IH; }

      if (titleEl) {
        titleEl.textContent = isDeep
          ? "No saturation observed through N = 96; sharing still adds +34%"
          : "Independent agents hit a wall; sharing teams cross it";
      }
      if (subEl) {
        subEl.innerHTML = isDeep
          ? "H100 GPU attention kernel <code>kda</code> (DeepSeek-V4.1, Wang et al. 2026) &middot; higher is better"
          : "H100 GPU attention kernel <code>kda</code> (Qwen3.8-27B, Wang et al. 2026) &middot; higher is better";
      }

      host.innerHTML = "";
      var svg = svgEl("svg", {
        viewBox: "0 0 " + W + " " + H,
        role: "img",
        "aria-label": isDeep
          ? "Best-of-N kernel throughput for DeepSeek-V4.1 showing no saturation through N = 96 (23.67 ops/ms) while finite-N Gaussian undershoots (21.37) and 10x10 sharing teams reach 31.81 ops/ms (+34%)."
          : "Best-of-N kernel throughput for Qwen3.8 solo flattening at 11.83 ops/ms under a hard edge versus finite-N Gaussian (15.46), N<=16 subset fit (11.95; full-pool fit 11.87), 10x10 code-sharing teams (16.54), and centralized managers (11.17).",
      }, host);

      var defs = svgEl("defs", null, svg);
      var mkr = svgEl("marker", {
        id: "tealArrowV10", viewBox: "0 0 10 10", refX: "5", refY: "5",
        markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse",
      }, defs);
      svgEl("path", { d: "M 1 2 L 8 5 L 1 8 z", fill: "var(--c-teal)" }, mkr);

      // Subtle shaded pilot fit window N <= 16 (Qwen hard-edge fit only)
      var x16 = xPx(16);
      if (!isDeep) {
        svgEl("rect", {
          x: M.l, y: M.t, width: (x16 - M.l).toFixed(1), height: IH,
          fill: "var(--accent)", "fill-opacity": "0.04",
        }, svg);
      }

      // Y gridlines
      Y_TICKS.forEach(function (v) {
        var yy = yPx(v);
        svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, svg);
        svgEl("text", { class: "svg-tick", x: M.l - 9, y: yy + 3.5, "text-anchor": "end" }, svg, String(v));
      });

      // X ticks
      [1, 2, 4, 8, 16, 32, 64, 100].forEach(function (n) {
        var xx = xPx(n);
        svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M.t, y2: M.t + IH }, svg);
        svgEl("line", { class: "svg-axis", x1: xx, x2: xx, y1: M.t + IH, y2: M.t + IH + 5 }, svg);
        svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 18, "text-anchor": "middle" }, svg, String(n));
      });

      // Axes & titles
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);
      svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 9, "text-anchor": "middle" }, svg, "Parallel agents, N (log scale)");
      svgEl("text", {
        class: "svg-axlbl", x: 17, y: M.t + IH / 2, "text-anchor": "middle",
        transform: "rotate(-90 17 " + (M.t + IH / 2) + ")",
      }, svg, "Kernel throughput (ops/ms), higher is better");

      // Dedicated right-hand comparison column for 10x10 teams (separate from solo N x-axis)
      svgEl("line", {
        x1: xDiv.toFixed(1), x2: xDiv.toFixed(1), y1: M.t, y2: M.t + IH,
        stroke: "var(--line-2)", "stroke-width": "1", "stroke-dasharray": "3 3",
      }, svg);
      svgEl("text", { class: "svg-tick", x: xTeam.toFixed(1), y: M.t + IH + 18, "text-anchor": "middle" }, svg, "10\u00D710");
      svgEl("text", { class: "svg-sublbl", x: xTeam.toFixed(1), y: M.t + IH + 32, "text-anchor": "middle" }, svg, "teams");

      // Fit window divider (Qwen hard-edge subset fit only)
      if (!isDeep) {
        svgEl("line", { class: "svg-hairline", x1: x16, x2: x16, y1: M.t, y2: M.t + IH }, svg);
        svgEl("text", { class: "svg-sublbl", x: x16 - 6, y: M.t + IH - 8, "text-anchor": "end" }, svg, "subset fit (N \u2264 16)");
      }

      // Hard edge wall (Qwen) or No-saturation banner (DeepSeek)
      var edgeY = EDGE !== null ? yPx(EDGE) : null;
      if (edgeY !== null) {
        svgEl("line", { class: "svg-edge", x1: M.l, x2: M.l + IW, y1: edgeY, y2: edgeY }, svg);
        svgEl("text", { class: "svg-lbl", x: M.l + 10, y: edgeY - 7, fill: "var(--ink)" }, svg, "Hard edge (" + EDGE.toFixed(2) + " \u00B7 missing segmented scan)");
      } else {
        svgEl("text", { class: "svg-lbl", x: M.l + 10, y: M.t + 16, fill: "var(--c-teal)" }, svg, "No saturation through N = 96 (segmented scan in 10/10 top solo snapshots)");
      }

      // Gaussian baseline curve
      var gPathD = GAUSS.map(function (p, i) { return (i ? "L" : "M") + xPx(p[0]).toFixed(1) + "," + yPx(p[1]).toFixed(1); }).join("");
      svgEl("path", {
        d: gPathD, fill: "none", stroke: "var(--c-blue-muted)",
        "stroke-width": "2", "stroke-dasharray": "3 4", "stroke-linecap": "round",
      }, svg);

      // Qwen: 16-pilot hard-edge fit (solid N<=16, dashed N>16).
      // DeepSeek: single clean solid blue empirical climb (no redundant overlapping dashed fit).
      if (!isDeep) {
        var fitIn = MODEL_CURVE.filter(function (p) { return p[0] <= 16; });
        var fitOut = MODEL_CURVE.filter(function (p) { return p[0] >= 16; });
        svgEl("path", {
          d: fitIn.map(function (p, i) { return (i ? "L" : "M") + xPx(p[0]).toFixed(1) + "," + yPx(p[1]).toFixed(1); }).join(""),
          fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.4", "stroke-linecap": "round",
        }, svg);
        svgEl("path", {
          d: fitOut.map(function (p, i) { return (i ? "L" : "M") + xPx(p[0]).toFixed(1) + "," + yPx(p[1]).toFixed(1); }).join(""),
          fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.2", "stroke-dasharray": "6 4", "stroke-linecap": "round",
        }, svg);
      } else {
        // DeepSeek: plot our Gumbel log-linear (a + b ln N) theoretical fit as dashed line along empirical dots
        var deepFit = (DATA.fits && DATA.fits.loglin) ? DATA.fits.loglin : MODEL_CURVE;
        svgEl("path", {
          d: deepFit.map(function (p, i) { return (i ? "L" : "M") + xPx(p[0]).toFixed(1) + "," + yPx(p[1]).toFixed(1); }).join(""),
          fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.2", "stroke-dasharray": "6 4", "stroke-linecap": "round",
        }, svg);
      }

      // Empirical solo dots
      EMP.forEach(function (p) {
        svgEl("circle", {
          cx: xPx(p[0]).toFixed(1), cy: yPx(p[1]).toFixed(1),
          r: "3.4", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.2",
        }, svg);
      });

      var emp16 = EMP.find(function (p) { return p[0] === 16; });
      var g16 = GAUSS.find(function (p) { return p[0] === 16; });
      if (!isDeep && emp16 && g16) {
        var ySolo16 = yPx(emp16[1]);
        var yGauss16 = yPx(g16[1]);
        svgEl("line", {
          x1: x16.toFixed(1), y1: (ySolo16 - 5).toFixed(1),
          x2: x16.toFixed(1), y2: (yGauss16 + 5).toFixed(1),
          stroke: "var(--c-blue-muted)", "stroke-width": "1.2", "stroke-dasharray": "2 2",
        }, svg);
        svgEl("circle", {
          cx: x16.toFixed(1), cy: ySolo16.toFixed(1), r: "5.2",
          fill: "var(--bg-2)", stroke: "var(--c-blue)", "stroke-width": "1.8",
        }, svg);

        // Gaussian label (upper-left whitespace)
        var gLblX = x16 - 24;
        var gLblY = yPx(14.85);
        svgEl("line", {
          x1: (gLblX + 4).toFixed(1), y1: (gLblY + 5).toFixed(1),
          x2: (x16 - 3).toFixed(1), y2: (yGauss16 - 4).toFixed(1),
          stroke: "var(--c-blue-muted)", "stroke-width": "1.15",
        }, svg);
        svgEl("text", {
          class: "svg-sublbl", x: gLblX.toFixed(1), y: gLblY.toFixed(1),
          "text-anchor": "end", fill: "var(--c-blue-muted)", "font-weight": "600",
        }, svg, "Finite-N Gaussian (15.46)");
        svgEl("text", {
          class: "svg-sublbl", x: gLblX.toFixed(1), y: (gLblY + 13).toFixed(1),
          "text-anchor": "end",
        }, svg, "(single-run \u03BC, \u03C3; +31% at N = 100)");

        // Qwen3.8 solo label
        svgEl("text", { class: "svg-lbl", x: (x16 - 14).toFixed(1), y: yPx(9.45).toFixed(1), "text-anchor": "end", fill: "var(--c-blue)" }, svg, "Qwen3.8 solo (11.83)");
        svgEl("text", { class: "svg-sublbl", x: (x16 - 14).toFixed(1), y: (yPx(9.45) + 14).toFixed(1), "text-anchor": "end" }, svg, "flattens as N\u207B\u2070\u00B7\u2077\u2075 against wall");

        // Label dashed N<=16 subset fit honestly (distinct from full-pool fit & observed)
        var f32 = MODEL_CURVE.find(function (p) { return p[0] === 32; });
        if (f32) {
          var fx32 = xPx(32), fy32 = yPx(f32[1]);
          svgEl("line", {
            x1: fx32.toFixed(1), y1: (fy32 + 6).toFixed(1),
            x2: (fx32 - 8).toFixed(1), y2: (fy32 + 24).toFixed(1),
            stroke: "var(--c-blue)", "stroke-width": "1", "stroke-opacity": "0.6",
          }, svg);
          svgEl("text", {
            class: "svg-sublbl", x: (fx32 - 6).toFixed(1), y: (fy32 + 36).toFixed(1),
            "text-anchor": "middle", fill: "var(--c-blue)",
          }, svg, "N \u2264 16 subset fit (11.95)");
        }
      } else if (isDeep && emp16 && g16) {
        // DeepSeek direct annotations: crystal-clear observed climb vs finite-N Gaussian undershoot
        var gPt64 = GAUSS.find(function (p) { return p[0] === 64; }) || g16;
        var gx64 = xPx(gPt64[0]), gy64 = yPx(gPt64[1]);
        svgEl("line", {
          x1: gx64.toFixed(1), y1: (gy64 + 6).toFixed(1),
          x2: (gx64 - 10).toFixed(1), y2: (gy64 + 34).toFixed(1),
          stroke: "var(--c-blue-muted)", "stroke-width": "1.1",
        }, svg);
        svgEl("text", {
          class: "svg-sublbl", x: (gx64 - 10).toFixed(1), y: (gy64 + 46).toFixed(1),
          "text-anchor": "middle", fill: "var(--c-blue-muted)", "font-weight": "600",
        }, svg, "Finite-N Gaussian undershoots");
        svgEl("text", {
          class: "svg-sublbl", x: (gx64 - 10).toFixed(1), y: (gy64 + 59).toFixed(1),
          "text-anchor": "middle",
        }, svg, "(21.37, \u221210% at N = 96)");

        // DeepSeek solo + Gumbel log-linear theory label (clean upper-middle whitespace)
        svgEl("line", {
          x1: xPx(14).toFixed(1), y1: (yPx(25.4) + 18).toFixed(1),
          x2: xPx(24).toFixed(1), y2: (yPx(19.44) - 6).toFixed(1),
          stroke: "var(--c-blue)", "stroke-width": "1.1", "stroke-opacity": "0.65",
        }, svg);
        svgEl("text", { class: "svg-lbl", x: xPx(7).toFixed(1), y: yPx(25.4).toFixed(1), "text-anchor": "start", fill: "var(--c-blue)" }, svg, "Gumbel theory (a + b ln N)");
        svgEl("text", { class: "svg-sublbl", x: xPx(7).toFixed(1), y: (yPx(25.4) + 14).toFixed(1), "text-anchor": "start" }, svg, "tracks solo climb to 23.67 ops/ms (N = 96)");
      }

      // 10x10 code-sharing teams star in dedicated right-hand comparison column (xTeam)
      var maxN = EMP[EMP.length - 1][0];
      var xMax = xPx(maxN);
      var ySoloMax = yPx(EMP[EMP.length - 1][1]);
      var yTeam = yPx(TEAM10);
      var midTeamX = (xMax + xTeam) / 2 + 12;
      var midTeamY = (ySoloMax + yTeam) / 2;

      svgEl("path", {
        d: "M" + (xMax + 5).toFixed(1) + "," + (ySoloMax - 3).toFixed(1) +
          " Q" + midTeamX.toFixed(1) + "," + midTeamY.toFixed(1) +
          " " + (xTeam - 4).toFixed(1) + "," + (yTeam + 11).toFixed(1),
        fill: "none",
        stroke: "var(--c-teal)", "stroke-width": "1.8", "stroke-dasharray": "4 3",
        "marker-end": "url(#tealArrowV10)",
      }, svg);

      svgEl("path", {
        d: starPath(xTeam, yTeam, 9.5, 4.4),
        fill: "var(--c-teal)", stroke: "var(--bg-2)", "stroke-width": "1.6",
      }, svg);

      var teamSub = isDeep
        ? "31.81 ops/ms (+34% vs. solo)"
        : "16.54 ops/ms (+40% vs. solo)";
      svgEl("text", {
        class: "svg-lbl", x: (xTeam - 18).toFixed(1), y: (yTeam - 2).toFixed(1),
        "text-anchor": "end", fill: "var(--c-teal)",
      }, svg, "10\u00D710 code-sharing teams");
      svgEl("text", {
        class: "svg-sublbl", x: (xTeam - 18).toFixed(1), y: (yTeam + 12).toFixed(1),
        "text-anchor": "end", fill: "var(--c-teal)",
      }, svg, teamSub);

      // Centralized managers diamond in the same comparison column (Qwen kda benchmark only)
      if (!isDeep) {
        var yOrch = yPx(ORCH100);
        svgEl("path", {
          d: diamondPath(xTeam, yOrch, 5.2),
          fill: "var(--c-slate)", stroke: "var(--bg-2)", "stroke-width": "1.3", "fill-opacity": "0.85",
        }, svg);
        svgEl("line", {
          x1: xTeam.toFixed(1), y1: (yOrch + 7).toFixed(1),
          x2: (xTeam - 16).toFixed(1), y2: (yOrch + 58).toFixed(1),
          stroke: "var(--c-slate)", "stroke-width": "1", "stroke-opacity": "0.65",
        }, svg);
        svgEl("text", {
          class: "svg-sublbl", x: (xTeam - 18).toFixed(1), y: (yOrch + 64).toFixed(1),
          "text-anchor": "end",
        }, svg, "Centralized managers (11.17, loses to solo)");
      }

      // Dynamic slider markers
      var dynG = svgEl("g", null, svg);
      var divLine = svgEl("line", {
        stroke: "var(--c-blue-muted)", "stroke-width": "1.2", "stroke-dasharray": "2 3", "stroke-opacity": "0.8",
      }, dynG);
      var gapLine = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "2" }, dynG);
      var gapTopCap = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.8" }, dynG);
      var gapBotCap = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.8" }, dynG);
      var ghostDot = svgEl("circle", {
        r: "5", fill: "var(--bg-2)", stroke: "var(--c-blue-muted)", "stroke-width": "2",
      }, dynG);
      var soloHalo = svgEl("circle", { r: "10", fill: "var(--c-blue)", "fill-opacity": "0.18" }, dynG);
      var soloDot = svgEl("circle", {
        r: "5.2", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "2",
      }, dynG);

      if (slider) {
        slider.min = "0";
        slider.max = String(EMP.length - 1);
        slider.step = "1";
        currentIdx = clamp(currentIdx, 0, EMP.length - 1);
        slider.value = String(currentIdx);
      }

      activeUpdater = function (idx) {
        currentIdx = clamp(idx, 0, EMP.length - 1);
        var pt = EMP[currentIdx];
        var gPt = GAUSS[currentIdx] || pt;
        var n = pt[0];
        var soloVal = pt[1];
        var gVal = gPt[1];
        var cx = xPx(n);
        var cySolo = yPx(soloVal);
        var cyGauss = yPx(gVal);

        soloHalo.setAttribute("cx", cx.toFixed(1));
        soloHalo.setAttribute("cy", cySolo.toFixed(1));
        soloDot.setAttribute("cx", cx.toFixed(1));
        soloDot.setAttribute("cy", cySolo.toFixed(1));

        if (!isDeep && edgeY !== null) {
          var showBracket = (cySolo - edgeY) > 6;
          gapLine.setAttribute("opacity", showBracket ? "1" : "0.4");
          gapTopCap.setAttribute("opacity", showBracket ? "1" : "0");
          gapBotCap.setAttribute("opacity", showBracket ? "1" : "0");
          gapLine.setAttribute("x1", cx.toFixed(1));
          gapLine.setAttribute("x2", cx.toFixed(1));
          gapLine.setAttribute("y1", (edgeY + 1).toFixed(1));
          gapLine.setAttribute("y2", Math.max(edgeY + 2, cySolo - 6).toFixed(1));
          gapTopCap.setAttribute("x1", (cx - 4).toFixed(1));
          gapTopCap.setAttribute("x2", (cx + 4).toFixed(1));
          gapTopCap.setAttribute("y1", (edgeY + 1).toFixed(1));
          gapTopCap.setAttribute("y2", (edgeY + 1).toFixed(1));
          gapBotCap.setAttribute("x1", (cx - 4).toFixed(1));
          gapBotCap.setAttribute("x2", (cx + 4).toFixed(1));
          gapBotCap.setAttribute("y1", Math.max(edgeY + 2, cySolo - 6).toFixed(1));
          gapBotCap.setAttribute("y2", Math.max(edgeY + 2, cySolo - 6).toFixed(1));

          var diverged = (cySolo - cyGauss) > 8;
          ghostDot.setAttribute("cx", cx.toFixed(1));
          ghostDot.setAttribute("cy", cyGauss.toFixed(1));
          ghostDot.setAttribute("opacity", diverged ? "1" : "0");
          divLine.setAttribute("x1", cx.toFixed(1));
          divLine.setAttribute("x2", cx.toFixed(1));
          divLine.setAttribute("y1", (cyGauss + 5).toFixed(1));
          divLine.setAttribute("y2", (edgeY - 1).toFixed(1));
          divLine.setAttribute("opacity", (edgeY - cyGauss) > 6 ? "1" : "0");
        } else {
          gapLine.setAttribute("opacity", "0");
          gapTopCap.setAttribute("opacity", "0");
          gapBotCap.setAttribute("opacity", "0");
          var sep = Math.abs(cySolo - cyGauss) > 6;
          ghostDot.setAttribute("cx", cx.toFixed(1));
          ghostDot.setAttribute("cy", cyGauss.toFixed(1));
          ghostDot.setAttribute("opacity", sep ? "1" : "0");
          divLine.setAttribute("x1", cx.toFixed(1));
          divLine.setAttribute("x2", cx.toFixed(1));
          divLine.setAttribute("y1", Math.min(cySolo, cyGauss) + 5);
          divLine.setAttribute("y2", Math.max(cySolo, cyGauss) - 5);
          divLine.setAttribute("opacity", Math.abs(cySolo - cyGauss) > 12 ? "0.9" : "0");
        }

        var errPct = ((gVal - soloVal) / soloVal) * 100;
        var errRound = Math.round(errPct);
        var errStr = (errRound === 0 ? "0" : (errRound > 0 ? "+" + errRound : "\u2212" + Math.abs(errRound))) + "% err";
        var errCls = Math.abs(errRound) >= 10 ? "sm-warn" : "sm-val";

        if (readout) readout.textContent = "N = " + n;
        if (slider) slider.setAttribute("aria-valuetext", "N = " + n + " parallel agents");
        if (metricsEl) {
          if (!isDeep) {
            var mPt = MODEL_CURVE[currentIdx];
            var fitNote = mPt ? ('<span class="sm-sep">&middot;</span><span>N&le;16 fit: <span class="sm-val">' + mPt[1].toFixed(2) + "</span></span>") : "";
            var gapVal = Math.max(0, EDGE - soloVal).toFixed(2);
            metricsEl.innerHTML =
              '<span>Solo: <span class="sm-val">' + soloVal.toFixed(2) + "</span> ops/ms</span>" +
              fitNote +
              '<span class="sm-sep">&middot;</span>' +
              '<span>Gaussian: <span class="' + errCls + '">' + gVal.toFixed(2) + " (" + errStr + ")</span></span>" +
              '<span class="sm-sep">&middot;</span>' +
              '<span>Gap to wall: <span class="sm-val">' + gapVal + " ops/ms</span></span>";
          } else {
            metricsEl.innerHTML =
              '<span>Solo: <span class="sm-val">' + soloVal.toFixed(2) + "</span> ops/ms</span>" +
              '<span class="sm-sep">&middot;</span>' +
              '<span>Gaussian: <span class="' + errCls + '">' + gVal.toFixed(2) + " (" + errStr + ")</span></span>" +
              '<span class="sm-sep">&middot;</span>' +
              '<span class="sm-good">No saturation through N = 96 (10&times;10 teams: 31.81, +34%)</span>';
          }
        }
      };

      activeUpdater(currentIdx);
    }

    if (slider) {
      slider.addEventListener("input", function () {
        if (activeUpdater) activeUpdater(Number(slider.value));
      });
    }

    function setRegime(nextRegime) {
      regimeBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.regime === nextRegime));
      });
      buildChart(nextRegime);
    }

    regimeBtns.forEach(function (b, idx) {
      b.addEventListener("click", function () { setRegime(b.dataset.regime); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          var nxt = regimeBtns[(idx + 1) % regimeBtns.length];
          setRegime(nxt.dataset.regime);
          nxt.focus();
        }
      });
    });

    setRegime("qwen");
  }

  /* ------------------------------------------------------------------------
     8. Visual 5: Three Terrains Animated Editorial SVGs + Diagnostic Bar
        Calm, purposeful ~5.6s loops (respects prefers-reduced-motion + Pause)
     ------------------------------------------------------------------------ */
  function initTerrainDiag() {
    var anchorEl = document.getElementById("terrainAnchor");
    var btns = Array.prototype.slice.call(document.querySelectorAll(".terrain-btn[data-terrain]"));
    var panels = Array.prototype.slice.call(document.querySelectorAll(".terrain-panel[data-terrain]"));
    var animBtn = document.getElementById("terrainAnimBtn");
    var svgA = document.getElementById("terrainSvgSmooth");
    var svgB = document.getElementById("terrainSvgDiscrete");
    var svgC = document.getElementById("terrainSvgRugged");
    if (!anchorEl || !btns.length) return;

    var ANCHORS = {
      smooth: {
        symptomHtml: "Scores improve steadily in effective work <span class=\"math\"><i>W</i></span>, flattening only when a session tires out or verifier noise hides small wins.",
        leverHtml: "Extend serial depth and refresh only on stalls (up to 2&times; fewer generated tokens than every-round resets); under verifier noise, average across seeds or re-evaluate the incumbent alongside each candidate before accepting a new best (predicted, not yet tested).",
        trapHtml: "Wide parallel copies or <code>/compact</code> summaries instead of clean stall refreshes.",
      },
      discrete: {
        symptomHtml: "Clean refreshes and independent Best-of-<i>N</i> flatten sharply against one hard edge (<span class=\"math\"><i>N</i><sup>&minus;&alpha;<sub><i>N</i></sub></sup></span> decay) while local edits tweak the incumbent layout.",
        leverHtml: "Pull a reach lever: run a standalone whole-program review outside the edit loop (even same model), restore live shell tools, or upgrade the model.",
        trapHtml: "Buying more independent solo runs or 5&times; in-session thinking inside the same basin.",
      },
      rugged: {
        symptomHtml: "Independent runs settle into distinct local basins with wide spread, and no single serial trajectory explores competing designs at once.",
        leverHtml: "Deploy small peer code-sharing teams (e.g., 10&times;10) so breakthroughs relay within each team while separate teams preserve basin diversity.",
        trapHtml: "Giant 100-agent shared forums (herd peers into one shallow basin) or centralized orchestrators (lose 4/4 to solo).",
      },
    };

    // Shared curve helpers (viewBox 0 0 280 184)
    var X0 = 26, X1 = 264, Y_BASE = 160;
    function xOf(u) { return X0 + u * (X1 - X0); }

    function ySmooth(u) {
      if (u <= 0.78) return 142 - 104 * Math.pow(1 - u / 0.78, 2.05);
      return 142 - 14 * Math.pow((u - 0.78) / 0.22, 1.8);
    }

    function yDiscrete(u) {
      // Smooth upper slope -> shallow local pocket (u=0.31, y~93) -> clear barrier ridge (u=0.50, y~50) -> deep basin (u=0.80, y~140)
      var base = 46 + 44 * (1 / (1 + Math.exp(-(u - 0.56) * 8.0)));
      var pocket = 42 * Math.exp(-Math.pow((u - 0.31) / 0.13, 2));
      var ridge = -18 * Math.exp(-Math.pow((u - 0.50) / 0.085, 2));
      var deep = 56 * Math.exp(-Math.pow((u - 0.80) / 0.13, 2));
      return clamp(base + pocket + ridge + deep, 32, 150);
    }

    function yRugged(u) {
      // Three distinct smooth basins with clear rounded crests well below top legend
      var r1 = -12 * Math.exp(-Math.pow((u - 0.36) / 0.075, 2));
      var r2 = -12 * Math.exp(-Math.pow((u - 0.68) / 0.075, 2));
      var wL = 44 * Math.exp(-Math.pow((u - 0.19) / 0.105, 2));
      var wM = 64 * Math.exp(-Math.pow((u - 0.52) / 0.095, 2));
      var wR = 86 * Math.exp(-Math.pow((u - 0.83) / 0.095, 2));
      return clamp(58 + r1 + r2 + wL + wM + wR, 38, 152);
    }

    function buildCurve(svg, fn, bandHalf) {
      svg.innerHTML = "";
      // Axes
      svgEl("line", { class: "svg-axis", x1: X0 - 4, x2: X1 + 6, y1: Y_BASE, y2: Y_BASE }, svg);
      svgEl("line", { class: "svg-axis", x1: X0 - 4, x2: X0 - 4, y1: 18, y2: Y_BASE }, svg);
      svgEl("text", { class: "tp-sub", x: (X0 + X1) / 2, y: 176, "text-anchor": "middle" }, svg, "program space");
      svgEl("text", { class: "tp-sub", x: 11, y: 92, "text-anchor": "middle", transform: "rotate(-90 11 92)" }, svg, "metric L");

      var N = 84;
      var linePts = [], topPts = [], botPts = [];
      for (var i = 0; i <= N; i++) {
        var u = i / N;
        var x = xOf(u).toFixed(1);
        var y = fn(u);
        linePts.push((i ? "L" : "M") + x + "," + y.toFixed(1));
        topPts.push((i ? "L" : "M") + x + "," + (y - bandHalf).toFixed(1));
        botPts.unshift("L" + x + "," + (y + bandHalf).toFixed(1));
      }
      var areaD = linePts.join("") + "L" + X1 + "," + Y_BASE + "L" + X0 + "," + Y_BASE + "Z";
      svgEl("path", { d: areaD, fill: "var(--c-slate)", "fill-opacity": "0.07" }, svg);
      svgEl("path", { d: topPts.join("") + botPts.join("") + "Z", fill: "var(--c-amber)", "fill-opacity": "0.14" }, svg);
      svgEl("path", { d: linePts.join(""), fill: "none", stroke: "var(--soft)", "stroke-width": "1.9", "stroke-linecap": "round" }, svg);
    }

    // Build all 3 static landscapes + animated handles
    var anims = {};

    if (svgA) {
      buildCurve(svgA, ySmooth, 5.5);
      svgEl("text", { class: "tp-lbl", x: X1, y: 30, "text-anchor": "end", fill: "var(--c-blue)" }, svgA, "serial depth compounds");
      var noiseLbl = svgEl("text", { class: "tp-sub", x: 148, y: 88, "text-anchor": "start" }, svgA, "step \u226B \u03C3");
      svgEl("tspan", { "baseline-shift": "sub", "font-size": "7.2" }, noiseLbl, "noise");
      // Optimum star
      svgEl("path", { d: starPath(xOf(0.78), ySmooth(0.78), 6.2, 2.8), fill: "var(--ink)", stroke: "var(--bg-2)", "stroke-width": "1.2" }, svgA);
      // Step markers (6 discrete descending checkpoints)
      var stepUs = [0.09, 0.22, 0.36, 0.50, 0.64, 0.76];
      var stepTrail = svgEl("path", { fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.2", "stroke-linecap": "round" }, svgA);
      var stepDots = stepUs.map(function (su) {
        return svgEl("circle", { cx: xOf(su).toFixed(1), cy: ySmooth(su).toFixed(1), r: "2.8", fill: "var(--bg-2)", stroke: "var(--c-blue)", "stroke-width": "1.5", opacity: "0" }, svgA);
      });
      var aHalo = svgEl("circle", { r: "8.5", fill: "var(--c-blue)", "fill-opacity": "0.22" }, svgA);
      var aDot = svgEl("circle", { r: "4.2", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.6" }, svgA);
      anims.smooth = function (p) {
        var uMax = 0.09 + ease(clamp(p / 0.80, 0, 1)) * (0.76 - 0.09);
        var pts = [];
        for (var i = 0; i <= 24; i++) {
          var uu = 0.09 + (uMax - 0.09) * (i / 24);
          pts.push((i ? "L" : "M") + xOf(uu).toFixed(1) + "," + ySmooth(uu).toFixed(1));
        }
        stepTrail.setAttribute("d", pts.join(""));
        stepDots.forEach(function (d, idx) {
          d.setAttribute("opacity", uMax >= stepUs[idx] ? "0.95" : "0");
        });
        var cx = xOf(uMax), cy = ySmooth(uMax);
        aHalo.setAttribute("cx", cx.toFixed(1));
        aHalo.setAttribute("cy", cy.toFixed(1));
        aHalo.setAttribute("r", p > 0.80 ? (8.5 + 3.5 * Math.sin((p - 0.80) * 18)).toFixed(1) : "8.5");
        aDot.setAttribute("cx", cx.toFixed(1));
        aDot.setAttribute("cy", cy.toFixed(1));
      };
    }

    if (svgB) {
      buildCurve(svgB, yDiscrete, 4.8);
      var edgeYB = yDiscrete(0.31);
      svgEl("line", { x1: X0 - 2, x2: xOf(0.56), y1: edgeYB.toFixed(1), y2: edgeYB.toFixed(1), stroke: "var(--muted)", "stroke-width": "1.2", "stroke-dasharray": "5 3" }, svgB);
      var edgeLbl = svgEl("text", { class: "tp-sub", x: X0 + 2, y: (edgeYB + 12).toFixed(1) }, svgB, "L");
      svgEl("tspan", { "baseline-shift": "sub", "font-size": "7.2" }, edgeLbl, "edge");
      svgEl("text", { class: "tp-lbl", x: X0 + 4, y: 26, fill: "var(--c-blue)" }, svgB, "local tweaks trapped");
      svgEl("text", { class: "tp-lbl", x: X1, y: 26, "text-anchor": "end", fill: "var(--c-teal)" }, svgB, "review / model leaps");
      svgEl("path", { d: starPath(xOf(0.80), yDiscrete(0.80), 6.2, 2.8), fill: "var(--ink)", stroke: "var(--bg-2)", "stroke-width": "1.2" }, svgB);

      // Dashed leap arc from shallow pocket (u=0.31) cleanly over barrier ridge (u=0.50, y~50) to deep basin (u=0.79)
      var lp0 = [xOf(0.31), yDiscrete(0.31) - 4];
      var lp1 = [xOf(0.50), -26];
      var lp2 = [xOf(0.79), yDiscrete(0.79) - 6];
      var leapPath = svgEl("path", {
        d: "M" + lp0[0].toFixed(1) + "," + lp0[1].toFixed(1) + " Q" + lp1[0].toFixed(1) + "," + lp1[1].toFixed(1) + " " + lp2[0].toFixed(1) + "," + lp2[1].toFixed(1),
        fill: "none", stroke: "var(--c-teal)", "stroke-width": "2", "stroke-dasharray": "5 3", "stroke-linecap": "round", opacity: "0.25",
      }, svgB);
      var bHalo = svgEl("circle", { r: "8.5", fill: "var(--c-blue)", "fill-opacity": "0.2" }, svgB);
      var bDot = svgEl("circle", { r: "4.2", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.6" }, svgB);

      anims.discrete = function (p) {
        var cx, cy, isLeap = false;
        if (p < 0.16) {
          var u = 0.10 + ease(p / 0.16) * (0.31 - 0.10);
          cx = xOf(u); cy = yDiscrete(u);
          leapPath.setAttribute("opacity", "0.2");
        } else if (p < 0.50) {
          // Bounce 3 times trapped inside shallow local pocket
          var bp = (p - 0.16) / 0.34;
          var uOsc = 0.31 + 0.05 * Math.sin(bp * Math.PI * 5);
          cx = xOf(uOsc); cy = yDiscrete(uOsc);
          leapPath.setAttribute("opacity", "0.22");
        } else if (p < 0.78) {
          // Leap along quadratic Bézier over the barrier!
          isLeap = true;
          var t = ease((p - 0.50) / 0.28);
          var om = 1 - t;
          cx = om * om * lp0[0] + 2 * om * t * lp1[0] + t * t * lp2[0];
          cy = om * om * lp0[1] + 2 * om * t * lp1[1] + t * t * lp2[1];
          leapPath.setAttribute("opacity", "0.95");
        } else {
          // Settle cleanly into deep basin optimum
          isLeap = true;
          var st = clamp((p - 0.78) / 0.12, 0, 1);
          var uEnd = 0.79 + st * (0.80 - 0.79);
          cx = xOf(uEnd); cy = yDiscrete(uEnd);
          leapPath.setAttribute("opacity", "0.85");
        }
        var col = isLeap ? "var(--c-teal)" : "var(--c-blue)";
        bHalo.setAttribute("fill", col);
        bDot.setAttribute("fill", col);
        bHalo.setAttribute("cx", cx.toFixed(1));
        bHalo.setAttribute("cy", cy.toFixed(1));
        bDot.setAttribute("cx", cx.toFixed(1));
        bDot.setAttribute("cy", cy.toFixed(1));
      };
    }

    if (svgC) {
      buildCurve(svgC, yRugged, 4.5);
      // Clean legend at top
      svgEl("circle", { cx: 34, cy: 24, r: "3.3", fill: "var(--c-amber)" }, svgC);
      svgEl("text", { class: "tp-sub", x: 41, y: 27 }, svgC, "giant team collapses");
      svgEl("rect", { x: 146, y: 20.8, width: "6.4", height: "6.4", fill: "var(--bg-2)", stroke: "var(--c-purple)", "stroke-width": "1.6" }, svgC);
      svgEl("text", { class: "tp-sub", x: 156, y: 27 }, svgC, "small teams span");
      svgEl("path", { d: starPath(xOf(0.83), yRugged(0.83), 6.2, 2.8), fill: "var(--ink)", stroke: "var(--bg-2)", "stroke-width": "1.2" }, svgC);

      // 5 giant-team dots herded into the same shallow left basin (u=0.19)
      var giantStarts = [0.09, 0.15, 0.27, 0.44, 0.50];
      var giantTargets = [0.16, 0.18, 0.19, 0.21, 0.23];
      var giantDots = giantStarts.map(function () {
        return svgEl("circle", { r: "3.1", fill: "var(--c-amber)", stroke: "var(--bg-2)", "stroke-width": "1" }, svgC);
      });

      // 3 small sharing teams spanning all 3 distinct basins (left, middle, deep right)
      var teamStarts = [0.12, 0.46, 0.76];
      var teamTargets = [0.19, 0.52, 0.83];
      var teamSquares = teamStarts.map(function (u0, idx) {
        return svgEl("rect", {
          width: "7.2", height: "7.2", rx: "1.2",
          fill: "var(--bg-2)",
          stroke: "var(--c-purple)",
          "stroke-width": idx === 2 ? "2.1" : "1.6",
        }, svgC);
      });
      var winHalo = svgEl("circle", { cx: xOf(0.83).toFixed(1), cy: yRugged(0.83).toFixed(1), r: "9", fill: "var(--c-purple)", "fill-opacity": "0" }, svgC);

      anims.rugged = function (p) {
        var t = ease(clamp(p / 0.76, 0, 1));
        giantDots.forEach(function (d, i) {
          // Herding pull: all 5 collapse into shallow left basin around u=0.21
          var u = giantStarts[i] + (giantTargets[i] - giantStarts[i]) * t;
          var yOff = (i % 2 === 0 ? -3.5 : -6.5) * t;
          d.setAttribute("cx", xOf(u).toFixed(1));
          d.setAttribute("cy", (yRugged(u) + yOff).toFixed(1));
        });
        teamSquares.forEach(function (sq, i) {
          var u = teamStarts[i] + (teamTargets[i] - teamStarts[i]) * t;
          var cx = xOf(u), cy = yRugged(u) - 3;
          sq.setAttribute("x", (cx - 3.6).toFixed(1));
          sq.setAttribute("y", (cy - 3.6).toFixed(1));
        });
        winHalo.setAttribute("fill-opacity", p > 0.72 ? (0.14 + 0.08 * Math.sin((p - 0.72) * 16)).toFixed(2) : "0");
      };
    }

    var playing = !REDUCED;
    var inView = true;
    var phaseStart = performance.now();
    var pausedElapsed = 0;
    var PERIOD = 5600;
    var rafId = null;

    function renderFrame(p) {
      if (anims.smooth) anims.smooth(p);
      if (anims.discrete) anims.discrete(p);
      if (anims.rugged) anims.rugged(p);
    }

    function tick(now) {
      if (!playing || !inView) { rafId = null; return; }
      var elapsed = now - phaseStart;
      var p = (elapsed % PERIOD) / PERIOD;
      renderFrame(p);
      rafId = requestAnimationFrame(tick);
    }

    var terrainFig = document.getElementById("terrainInteractive");
    if (terrainFig && "IntersectionObserver" in window) {
      var obsTerrain = new IntersectionObserver(function (entries) {
        var visible = entries.some(function (en) { return en.isIntersecting; });
        if (visible && !inView) {
          inView = true;
          if (playing && !rafId) {
            phaseStart = performance.now() - pausedElapsed;
            rafId = requestAnimationFrame(tick);
          }
        } else if (!visible && inView) {
          inView = false;
          if (playing) pausedElapsed = (performance.now() - phaseStart) % PERIOD;
          if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        }
      }, { threshold: 0.05 });
      obsTerrain.observe(terrainFig);
    }

    function syncAnimBtn() {
      if (!animBtn) return;
      animBtn.textContent = playing ? "\u275A\u275A Pause" : "\u25B6 Play";
      animBtn.setAttribute("aria-label", playing ? "Pause terrain animations" : "Play terrain animations");
    }

    if (animBtn) {
      animBtn.addEventListener("click", function () {
        if (playing) {
          playing = false;
          pausedElapsed = (performance.now() - phaseStart) % PERIOD;
          if (rafId) cancelAnimationFrame(rafId);
        } else {
          playing = true;
          phaseStart = performance.now() - pausedElapsed;
          rafId = requestAnimationFrame(tick);
        }
        syncAnimBtn();
      });
    }

    function selectTerrain(key, replay) {
      var data = ANCHORS[key] || ANCHORS.smooth;
      btns.forEach(function (b) {
        var on = b.dataset.terrain === key;
        b.setAttribute("aria-selected", String(on));
        b.setAttribute("aria-pressed", String(on));
      });
      panels.forEach(function (p) {
        p.classList.toggle("is-active", p.dataset.terrain === key);
      });
      anchorEl.setAttribute("data-terrain", key);
      anchorEl.innerHTML =
        "<div><strong>Symptom:</strong> " + data.symptomHtml + "</div>" +
        '<div><span class="ta-lever">First lever:</span> ' + data.leverHtml + ' &middot; <span class="ta-trap">Trap to avoid:</span> ' + data.trapHtml + "</div>";

      if (replay && !REDUCED && playing) {
        phaseStart = performance.now();
      }
    }

    btns.forEach(function (b, idx) {
      b.addEventListener("click", function () { selectTerrain(b.dataset.terrain, true); });
      b.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          var nxt = btns[(idx + 1) % btns.length];
          selectTerrain(nxt.dataset.terrain, true);
          nxt.focus();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          var prv = btns[(idx - 1 + btns.length) % btns.length];
          selectTerrain(prv.dataset.terrain, true);
          prv.focus();
        }
      });
    });

    panels.forEach(function (p) {
      p.addEventListener("click", function () { selectTerrain(p.dataset.terrain, true); });
    });

    selectTerrain("smooth", false);
    syncAnimBtn();
    if (playing) {
      rafId = requestAnimationFrame(tick);
    } else {
      renderFrame(0.86); // Clean settled end-frame for reduced-motion users
    }
  }

  /* ------------------------------------------------------------------------
     9. BibTeX 1-Click Copy
     ------------------------------------------------------------------------ */
  function initBibCopy() {
    var btn = document.getElementById("copyBib");
    var pre = document.getElementById("bibText");
    if (!btn || !pre) return;
    btn.addEventListener("click", function () {
      var text = pre.textContent.trim();
      var flash = function (msg) {
        btn.textContent = msg;
        setTimeout(function () { btn.textContent = "Copy BibTeX"; }, 1600);
      };
      var fallbackCopy = function () {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = Boolean(document.execCommand("copy")); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        flash(ok ? "Copied" : "Copy failed");
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { flash("Copied"); }, fallbackCopy);
      } else {
        fallbackCopy();
      }
    });
  }

  function boot() {
    initTheme();
    initSidenotes();
    initFrameMap();
    initDepthChart();
    initReachExplorer();
    initIdeaMap();
    initWidthChart();
    initTerrainDiag();
    initBibCopy();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
