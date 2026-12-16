/* ==========================================================================
   Nonlinearity Research Essay — Minimal Interactive Layer
   1. Shared light/dark theme toggle (defaults to warm light, persists nl-theme)
   2. One clean interactive Depth chart (By rounds <-> By generated tokens W)
   3. BibTeX 1-click copy + subtle active section nav indicator
   ========================================================================== */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var REDUCED =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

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

  /* ------------------------------------------------------------------------
     1. Theme Toggle (Light default, dark when nl-theme === "dark")
     ------------------------------------------------------------------------ */
  function initTheme() {
    var root = document.documentElement;
    var btn = document.getElementById("themeBtn");
    var tc = document.getElementById("themeColor");
    if (!btn) return;

    function isDark() {
      return root.getAttribute("data-theme") === "dark";
    }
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
     2. Interactive Depth Chart: By rounds <-> By generated tokens W
     Uses real VLIW Claude Haiku 5.5 data from window.STORY_DATA.
     Zero hover clutter; crisp direct annotations in the paper palette.
     ------------------------------------------------------------------------ */
  function initDepthChart() {
    var host = document.getElementById("depthChartHost");
    var btns = document.querySelectorAll(".depth-mode-btn[data-mode]");
    var D = window.STORY_DATA && window.STORY_DATA.depth && window.STORY_DATA.depth.compute_metrics;
    if (!host || !D || !btns.length) return;

    var FLOOR = D.floor;
    var GAP_ROUNDS = D.stop_gaps.rounds.gap;
    var GAP_GEN = D.stop_gaps.generated.gap;
    var FIT_CURVE = (D.forecast_8x_gen && D.forecast_8x_gen.power_law && D.forecast_8x_gen.power_law.curve) || [];

    var roundsSesRaw = D.metrics.rounds.session.filter(function (p) { return p[0] >= 4; });
    var roundsRefRaw = D.metrics.rounds.refresh.filter(function (p) { return p[0] >= 4; });
    var genSesRaw = D.metrics.generated.session;
    var genRefRaw = D.metrics.generated.refresh;

    function interpCol(pts, x, col) {
      if (x <= pts[0][0]) return pts[0][col];
      var last = pts[pts.length - 1];
      if (x >= last[0]) return last[col];
      var lx = Math.log(x);
      for (var i = 1; i < pts.length; i++) {
        if (x <= pts[i][0]) {
          var lx0 = Math.log(pts[i - 1][0]);
          var lx1 = Math.log(pts[i][0]);
          var f = lx1 === lx0 ? 0 : (lx - lx0) / (lx1 - lx0);
          return pts[i - 1][col] + f * (pts[i][col] - pts[i - 1][col]);
        }
      }
      return last[col];
    }

    var K = 48;
    function resample(pts) {
      var x0 = pts[0][0], x1 = pts[pts.length - 1][0];
      var l0 = Math.log(x0), l1 = Math.log(x1);
      var out = [];
      for (var i = 0; i < K; i++) {
        var x = i === 0 ? x0 : i === K - 1 ? x1 : Math.exp(l0 + ((l1 - l0) * i) / (K - 1));
        out.push([x, interpCol(pts, x, 1), interpCol(pts, x, 2), interpCol(pts, x, 3)]);
      }
      return out;
    }

    var W = 860, H = 350, M = { t: 22, r: 36, b: 48, l: 72 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;
    var Y_MIN = 985, Y_MAX = 1545;

    function yPx(v) { return M.t + ((Y_MAX - v) / (Y_MAX - Y_MIN)) * IH; }

    function makeLogX(minX, maxX) {
      var lMin = Math.log(minX), lMax = Math.log(maxX);
      return function (x) { return M.l + ((Math.log(x) - lMin) / (lMax - lMin)) * IW; };
    }

    var xRounds = makeLogX(3.7, 260);
    var xGen = makeLogX(0.21, 6.6);

    function toScreen(pts, xFn) {
      return pts.map(function (p) {
        return {
          x: xFn(p[0]),
          y: yPx(p[1]),
          lo: yPx(clamp(p[2], Y_MIN - 15, Y_MAX + 40)),
          hi: yPx(clamp(p[3], Y_MIN - 15, Y_MAX + 40)),
        };
      });
    }

    var states = {
      rounds: {
        ses: toScreen(resample(roundsSesRaw), xRounds),
        ref: toScreen(resample(roundsRefRaw), xRounds),
        refAtStopY: yPx(interpCol(roundsRefRaw, 120, 1)),
        ticks: [[5, "5"], [10, "10"], [20, "20"], [50, "50"], [120, "120"], [220, "220"]],
        xFn: xRounds,
        axisLabel: "Rounds (log scale)",
      },
      generated: {
        ses: toScreen(resample(genSesRaw), xGen),
        ref: toScreen(resample(genRefRaw), xGen),
        refAtStopY: yPx(interpCol(genRefRaw, genSesRaw[genSesRaw.length - 1][0], 1)),
        ticks: [[0.25, "0.25M"], [0.5, "0.5M"], [1, "1M"], [2, "2M"], [5, "5M"]],
        xFn: xGen,
        axisLabel: "Cumulative generated tokens W (thinking + visible output, log scale)",
      },
    };

    var fitScreen = FIT_CURVE
      .filter(function (p) { return p[0] >= 0.22 && p[0] <= 6.1; })
      .map(function (p) { return [xGen(p[0]), yPx(p[1])]; });

    function linePath(arr) {
      return arr.map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + "," + p.y.toFixed(1); }).join("");
    }
    function bandPath(arr) {
      var s = arr.map(function (p, i) { return (i ? "L" : "M") + p.x.toFixed(1) + "," + p.hi.toFixed(1); }).join("");
      for (var j = arr.length - 1; j >= 0; j--) s += "L" + arr[j].x.toFixed(1) + "," + arr[j].lo.toFixed(1);
      return s + "Z";
    }
    function mix(a, b, e) {
      return a.map(function (p, i) {
        return {
          x: p.x + (b[i].x - p.x) * e,
          y: p.y + (b[i].y - p.y) * e,
          lo: p.lo + (b[i].lo - p.lo) * e,
          hi: p.hi + (b[i].hi - p.hi) * e,
        };
      });
    }

    host.innerHTML = "";
    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": "VLIW kernel runtime for Claude Haiku 5.5 single sessions versus stall-triggered refreshes, plotted by rounds or by cumulative generated tokens W.",
    }, host);

    var defs = svgEl("defs", null, svg);
    var clip = svgEl("clipPath", { id: "depthClip" }, defs);
    svgEl("rect", { x: M.l, y: M.t, width: IW, height: IH }, clip);

    var yGridG = svgEl("g", null, svg);
    [1000, 1100, 1200, 1300, 1400, 1500].forEach(function (val) {
      var yy = yPx(val);
      svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, yGridG);
      svgEl("text", { class: "svg-tick", x: M.l - 10, y: yy + 4, "text-anchor": "end" }, yGridG, val.toLocaleString("en-US"));
    });

    svgEl("text", {
      class: "svg-axlbl",
      x: 18,
      y: M.t + IH / 2,
      "text-anchor": "middle",
      transform: "rotate(-90 18 " + (M.t + IH / 2) + ")",
    }, svg, "Runtime (cycles) \u2014 lower is faster");

    var xGridG = svgEl("g", null, svg);
    var plotG = svgEl("g", { "clip-path": "url(#depthClip)" }, svg);

    var floorY = yPx(FLOOR);
    svgEl("line", { class: "svg-floor", x1: M.l, x2: M.l + IW, y1: floorY, y2: floorY }, plotG);

    var refBand = svgEl("path", { fill: "var(--c-blue)", "fill-opacity": "0.11" }, plotG);
    var sesBand = svgEl("path", { fill: "var(--c-orange)", "fill-opacity": "0.14" }, plotG);
    var fitD = fitScreen.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("");
    var fitLine = svgEl("path", { class: "svg-fit", d: fitD, opacity: "0" }, plotG);
    var refLine = svgEl("path", { fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.6", "stroke-linecap": "round", "stroke-linejoin": "round" }, plotG);
    var sesLine = svgEl("path", { fill: "none", stroke: "var(--c-orange)", "stroke-width": "2.6", "stroke-linecap": "round", "stroke-linejoin": "round" }, plotG);

    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);

    var annG = svgEl("g", null, svg);

    // Clean top-right legend
    var legX = M.l + IW - 226, legY = M.t + 10;
    svgEl("line", { x1: legX, x2: legX + 20, y1: legY + 6, y2: legY + 6, stroke: "var(--c-orange)", "stroke-width": "2.6", "stroke-linecap": "round" }, annG);
    svgEl("text", { class: "svg-lbl", x: legX + 28, y: legY + 10 }, annG, "Single session (n = 16)");
    svgEl("line", { x1: legX, x2: legX + 20, y1: legY + 26, y2: legY + 26, stroke: "var(--c-blue)", "stroke-width": "2.6", "stroke-linecap": "round" }, annG);
    svgEl("text", { class: "svg-lbl", x: legX + 28, y: legY + 30 }, annG, "Stall refresh (n = 4)");
    var fitLegLine = svgEl("line", { x1: legX, x2: legX + 20, y1: legY + 46, y2: legY + 46, stroke: "var(--ink)", "stroke-width": "1.4", "stroke-dasharray": "4 3", opacity: "0" }, annG);
    var fitLegTxt = svgEl("text", { class: "svg-axlbl", x: legX + 28, y: legY + 50, opacity: "0" }, annG);
    fitLegTxt.appendChild(document.createTextNode("Shared power law (\u03B1"));
    svgEl("tspan", { "baseline-shift": "sub", "font-size": "74%" }, fitLegTxt, "W");
    fitLegTxt.appendChild(document.createTextNode(" \u2248 1.0)"));

    // Floor label
    svgEl("text", { class: "svg-axlbl", x: M.l + 10, y: floorY - 7, fill: "var(--c-blue)" }, annG, "Haiku floor L* = 1,013 cycles");

    // Rounds-mode split bracket
    var splitG = svgEl("g", null, annG);
    var splitLine = svgEl("line", { stroke: "var(--c-orange)", "stroke-width": "1.6" }, splitG);
    var splitTopCap = svgEl("line", { stroke: "var(--c-orange)", "stroke-width": "1.6" }, splitG);
    var splitBotCap = svgEl("line", { stroke: "var(--c-orange)", "stroke-width": "1.6" }, splitG);
    var splitRefDot = svgEl("circle", { r: "4.5", fill: "var(--c-blue)", stroke: "var(--bg-2)", "stroke-width": "1.8" }, splitG);
    var splitText = svgEl("text", { class: "svg-lbl", fill: "var(--c-orange)" }, splitG, "11% split at round 120");
    var splitSub = svgEl("text", { class: "svg-sublbl" }, splitG, GAP_ROUNDS + " cycles apart");

    // Generated-mode collapse annotation
    var alignG = svgEl("g", { opacity: "0" }, annG);
    var alignPin = svgEl("line", { stroke: "var(--c-blue)", "stroke-width": "1.3" }, alignG);
    var alignText = svgEl("text", { class: "svg-lbl", fill: "var(--c-blue)" }, alignG, "Aligned within <1%");
    var alignSub = svgEl("text", { class: "svg-sublbl" }, alignG, "within " + GAP_GEN + " cycles along one curve");

    var sesDot = svgEl("circle", { r: "5", fill: "var(--c-orange)", stroke: "var(--bg-2)", "stroke-width": "2" }, annG);
    var xAxisText = svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 9, "text-anchor": "middle" }, svg, "");

    function renderXTicks(mode) {
      xGridG.innerHTML = "";
      var st = states[mode];
      st.ticks.forEach(function (tk) {
        var xx = st.xFn(tk[0]);
        svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M.t, y2: M.t + IH }, xGridG);
        svgEl("line", { class: "svg-axis", x1: xx, x2: xx, y1: M.t + IH, y2: M.t + IH + 5 }, xGridG);
        svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 19, "text-anchor": "middle" }, xGridG, tk[1]);
      });
      xAxisText.textContent = st.axisLabel;
    }

    function paint(ses, ref, genMix) {
      sesBand.setAttribute("d", bandPath(ses));
      refBand.setAttribute("d", bandPath(ref));
      sesLine.setAttribute("d", linePath(ses));
      refLine.setAttribute("d", linePath(ref));

      var end = ses[ses.length - 1];
      sesDot.setAttribute("cx", end.x.toFixed(1));
      sesDot.setAttribute("cy", end.y.toFixed(1));

      var refStopY = states.rounds.refAtStopY * (1 - genMix) + states.generated.refAtStopY * genMix;
      splitLine.setAttribute("x1", end.x.toFixed(1));
      splitLine.setAttribute("x2", end.x.toFixed(1));
      splitLine.setAttribute("y1", (end.y + 6).toFixed(1));
      splitLine.setAttribute("y2", (refStopY - 6).toFixed(1));
      splitTopCap.setAttribute("x1", (end.x - 5).toFixed(1));
      splitTopCap.setAttribute("x2", (end.x + 5).toFixed(1));
      splitTopCap.setAttribute("y1", (end.y + 6).toFixed(1));
      splitTopCap.setAttribute("y2", (end.y + 6).toFixed(1));
      splitBotCap.setAttribute("x1", (end.x - 5).toFixed(1));
      splitBotCap.setAttribute("x2", (end.x + 5).toFixed(1));
      splitBotCap.setAttribute("y1", (refStopY - 6).toFixed(1));
      splitBotCap.setAttribute("y2", (refStopY - 6).toFixed(1));
      splitRefDot.setAttribute("cx", end.x.toFixed(1));
      splitRefDot.setAttribute("cy", refStopY.toFixed(1));

      var midY = (end.y + refStopY) / 2;
      var textX = end.x - 14;
      splitText.setAttribute("x", textX.toFixed(1));
      splitText.setAttribute("y", (midY - 3).toFixed(1));
      splitText.setAttribute("text-anchor", "end");
      splitSub.setAttribute("x", textX.toFixed(1));
      splitSub.setAttribute("y", (midY + 13).toFixed(1));
      splitSub.setAttribute("text-anchor", "end");

      var pinX = end.x + 18;
      var pinY = end.y - 30;
      alignPin.setAttribute("x1", (end.x + 4).toFixed(1));
      alignPin.setAttribute("y1", (end.y - 4).toFixed(1));
      alignPin.setAttribute("x2", (pinX + 6).toFixed(1));
      alignPin.setAttribute("y2", (pinY + 10).toFixed(1));
      alignText.setAttribute("x", (pinX + 12).toFixed(1));
      alignText.setAttribute("y", pinY.toFixed(1));
      alignSub.setAttribute("x", (pinX + 12).toFixed(1));
      alignSub.setAttribute("y", (pinY + 15).toFixed(1));

      splitG.setAttribute("opacity", String(clamp(1 - genMix * 1.8, 0, 1).toFixed(3)));
      alignG.setAttribute("opacity", String(clamp((genMix - 0.45) * 1.9, 0, 1).toFixed(3)));
      var fitOp = clamp((genMix - 0.3) * 1.5, 0, 1).toFixed(3);
      fitLine.setAttribute("opacity", String(fitOp));
      fitLegLine.setAttribute("opacity", String(fitOp));
      fitLegTxt.setAttribute("opacity", String(fitOp));
    }

    var currentMode = "rounds";
    var animId = null;

    function setMode(nextMode, animate) {
      if (nextMode === currentMode && animate) return;
      var prev = states[currentMode];
      var next = states[nextMode];
      var fromMix = currentMode === "generated" ? 1 : 0;
      var toMix = nextMode === "generated" ? 1 : 0;
      currentMode = nextMode;

      btns.forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.dataset.mode === nextMode));
      });
      renderXTicks(nextMode);

      if (animId) cancelAnimationFrame(animId);
      if (!animate || REDUCED) {
        paint(next.ses, next.ref, toMix);
        return;
      }

      var dur = 620;
      var t0 = performance.now();
      function frame(now) {
        var u = clamp((now - t0) / dur, 0, 1);
        var e = ease(u);
        paint(mix(prev.ses, next.ses, e), mix(prev.ref, next.ref, e), fromMix + (toMix - fromMix) * e);
        if (u < 1) animId = requestAnimationFrame(frame);
        else animId = null;
      }
      animId = requestAnimationFrame(frame);
    }

    btns.forEach(function (b) {
      b.addEventListener("click", function () { setMode(b.dataset.mode, true); });
    });

    setMode("rounds", false);
  }

  /* ------------------------------------------------------------------------
     3. BibTeX Copy & Quiet Active Nav Observer
     ------------------------------------------------------------------------ */
  function initBibCopy() {
    var btn = document.getElementById("copyBib");
    var pre = document.getElementById("bibText");
    if (!btn || !pre) return;
    btn.addEventListener("click", function () {
      var text = pre.textContent.trim();
      var done = function () {
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = "Copy BibTeX"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(done);
      } else {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        document.body.removeChild(ta);
        done();
      }
    });
  }

  function initActiveNav() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
    if (!links.length || !("IntersectionObserver" in window)) return;
    var map = {};
    links.forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      var el = document.getElementById(id);
      if (el) map[id] = { a: a, el: el };
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && map[en.target.id]) {
          links.forEach(function (x) { x.classList.remove("is-active"); });
          map[en.target.id].a.classList.add("is-active");
        }
      });
    }, { rootMargin: "-18% 0px -68% 0px" });
    Object.keys(map).forEach(function (k) { io.observe(map[k].el); });
  }

  function boot() {
    initTheme();
    initDepthChart();
    initBibCopy();
    initActiveNav();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
