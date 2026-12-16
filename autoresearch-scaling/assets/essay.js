/* ==========================================================================
   Nonlinearity Research Essay Interactive Plate Engine
   4 data-driven SVG plates using real data from data/story-data.js,
   scroll-triggered Plate 1 rounds -> tokens collapse, 3-level Plate 2,
   unified theme toggle (nl-theme), and 1-click BibTeX copy.
   ========================================================================== */
(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var REDUCED =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function ease(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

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

  /* ------------------------------------------------------------------------
     Shared Theme Toggle (Matches nonlinearity.net/index.html)
     ------------------------------------------------------------------------ */
  function initTheme() {
    var root = document.documentElement;
    var btn = document.getElementById("themeBtn");
    var tc = document.getElementById("themeColor");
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
     Shared Floating Tooltip (Viewport-Safe)
     ------------------------------------------------------------------------ */
  var tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);

  function showTip(evt, html) {
    tip.innerHTML = html;
    tip.classList.add("is-open");
    var pad = 14;
    var w = tip.offsetWidth || 235;
    var h = tip.offsetHeight || 88;
    var x = evt.clientX + 16;
    var y = evt.clientY - 12;
    if (x + w + pad > window.innerWidth) x = evt.clientX - w - 16;
    if (y + h + pad > window.innerHeight) y = window.innerHeight - h - pad;
    if (x < pad) x = pad;
    if (y < pad) y = pad;
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  }

  function hideTip() {
    tip.classList.remove("is-open");
  }

  /* ========================================================================
     PLATE 1: HERO DEPTH COLLAPSE (Defaults to Rounds, morphs once to W)
     ======================================================================== */
  function initHeroPlate() {
    var host = document.getElementById("heroPlateHost");
    var plateEl = document.getElementById("heroPlate");
    var btns = document.querySelectorAll(".hero-mode-btn[data-mode]");
    var D = window.STORY_DATA && window.STORY_DATA.depth && window.STORY_DATA.depth.compute_metrics;
    if (!host || !D || !btns.length) return;

    var FLOOR = D.floor; // 1013.28
    var GAP_ROUNDS = D.stop_gaps.rounds.gap; // 118
    var GAP_GEN = D.stop_gaps.generated.gap; // 9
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

    var W = 900, H = 370, M = { t: 24, r: 44, b: 50, l: 72 };
    var IW = W - M.l - M.r, IH = H - M.t - M.b;
    var Y_MIN = 980, Y_MAX = 1540;
    function yPx(v) { return M.t + ((Y_MAX - v) / (Y_MAX - Y_MIN)) * IH; }

    function makeLogX(minX, maxX) {
      var lMin = Math.log(minX), lMax = Math.log(maxX);
      var fn = function (x) { return M.l + ((Math.log(x) - lMin) / (lMax - lMin)) * IW; };
      fn.inv = function (px) { return Math.exp(lMin + ((px - M.l) / IW) * (lMax - lMin)); };
      return fn;
    }

    var xRounds = makeLogX(3.6, 290);
    var xGen = makeLogX(0.20, 6.8);

    function toScreen(pts, xFn) {
      return pts.map(function (p) {
        return {
          x: xFn(p[0]),
          y: yPx(p[1]),
          lo: yPx(clamp(p[2], Y_MIN - 20, Y_MAX + 60)),
          hi: yPx(clamp(p[3], Y_MIN - 20, Y_MAX + 60)),
        };
      });
    }

    var states = {
      rounds: {
        ses: toScreen(resample(roundsSesRaw), xRounds),
        ref: toScreen(resample(roundsRefRaw), xRounds),
        sesRaw: roundsSesRaw,
        refRaw: roundsRefRaw,
        refAtStopY: yPx(interpCol(roundsRefRaw, 120, 1)),
        ticks: [[5, "5"], [10, "10"], [20, "20"], [50, "50"], [120, "120"], [220, "220"]],
        xFn: xRounds,
        axisLabel: "Rounds (log scale)",
      },
      generated: {
        ses: toScreen(resample(genSesRaw), xGen),
        ref: toScreen(resample(genRefRaw), xGen),
        sesRaw: genSesRaw,
        refRaw: genRefRaw,
        refAtStopY: yPx(interpCol(genRefRaw, genSesRaw[genSesRaw.length - 1][0], 1)),
        ticks: [[0.25, "0.25M"], [0.5, "0.5M"], [1, "1M"], [2, "2M"], [5, "5M"]],
        xFn: xGen,
        axisLabel: "Cumulative generated tokens W (output + thinking, log scale)",
      },
    };

    var fitScreen = FIT_CURVE
      .filter(function (p) { return p[0] >= 0.21 && p[0] <= 6.2; })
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
      "aria-label": "CPU kernel optimization runtime (Anthropic VLIW simulator) for Claude Haiku single sessions versus stall-triggered fresh sessions, plotted by rounds versus generated tokens W.",
    }, host);

    var defs = svgEl("defs", null, svg);
    var clip = svgEl("clipPath", { id: "heroClip" }, defs);
    svgEl("rect", { x: M.l, y: M.t, width: IW, height: IH }, clip);

    var gridG = svgEl("g", null, svg);
    [1000, 1100, 1200, 1300, 1400, 1500].forEach(function (val) {
      var yy = yPx(val);
      svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, gridG);
      svgEl("text", { class: "svg-tick", x: M.l - 10, y: yy + 4, "text-anchor": "end" }, gridG, val.toLocaleString("en-US"));
    });

    svgEl("text", {
      class: "svg-axlbl",
      x: 18,
      y: M.t + IH / 2,
      "text-anchor": "middle",
      transform: "rotate(-90 18 " + (M.t + IH / 2) + ")",
    }, svg, "Runtime (cycles) \u2014 lower is faster \u2193");

    var xGridG = svgEl("g", null, svg);
    var plotG = svgEl("g", { "clip-path": "url(#heroClip)" }, svg);

    var floorY = yPx(FLOOR);
    svgEl("line", { class: "svg-floor", x1: M.l, x2: M.l + IW, y1: floorY, y2: floorY }, plotG);

    var refBand = svgEl("path", { fill: "var(--c-blue)", "fill-opacity": "0.12" }, plotG);
    var sesBand = svgEl("path", { fill: "var(--c-amber)", "fill-opacity": "0.14" }, plotG);
    var fitD = fitScreen.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("");
    var fitLine = svgEl("path", { class: "svg-fit", d: fitD, opacity: "0" }, plotG);
    var refLine = svgEl("path", { fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" }, plotG);
    var sesLine = svgEl("path", { fill: "none", stroke: "var(--c-amber)", "stroke-width": "2.5", "stroke-linecap": "round", "stroke-linejoin": "round" }, plotG);

    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
    svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);

    var annG = svgEl("g", null, svg);

    // Legend cleanly pinned at top-right (proper SVG subscript α_W in sans face, no box chrome)
    var legG = svgEl("g", null, annG);
    var legX = M.l + IW - 234, legY = M.t + 10;
    svgEl("line", { x1: legX, x2: legX + 20, y1: legY + 6, y2: legY + 6, stroke: "var(--c-amber)", "stroke-width": "2.5", "stroke-linecap": "round" }, legG);
    svgEl("text", { class: "svg-lbl", x: legX + 28, y: legY + 10 }, legG, "Long single session (n = 16)");
    svgEl("line", { x1: legX, x2: legX + 20, y1: legY + 26, y2: legY + 26, stroke: "var(--c-blue)", "stroke-width": "2.5", "stroke-linecap": "round" }, legG);
    svgEl("text", { class: "svg-lbl", x: legX + 28, y: legY + 30 }, legG, "Fresh session on stall (n = 4)");
    var fitLegLine = svgEl("line", { x1: legX, x2: legX + 20, y1: legY + 46, y2: legY + 46, stroke: "var(--ink)", "stroke-width": "1.5", "stroke-dasharray": "4 3" }, legG);
    var fitLegTxt = svgEl("text", { class: "svg-axlbl", x: legX + 28, y: legY + 50 }, legG);
    fitLegTxt.appendChild(document.createTextNode("Shared power-law fit (\u03B1"));
    svgEl("tspan", { "baseline-shift": "sub", "font-size": "75%" }, fitLegTxt, "W");
    fitLegTxt.appendChild(document.createTextNode(" \u2248 1.0)"));

    // Agent floor label anchored to ~145x baseline speedup
    svgEl("text", { class: "svg-axlbl", x: M.l + 10, y: floorY - 7, fill: "var(--c-blue)" }, annG, "Haiku floor: 1,013 cycles");

    // Rounds-mode split callout (human-first % framing)
    var splitG = svgEl("g", null, annG);
    var splitLine = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.6" }, splitG);
    var splitTopCap = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.6" }, splitG);
    var splitBotCap = svgEl("line", { stroke: "var(--c-amber)", "stroke-width": "1.6" }, splitG);
    var splitRefDot = svgEl("circle", { r: "4.5", fill: "var(--c-blue)", stroke: "var(--bg)", "stroke-width": "1.8" }, splitG);
    var splitText = svgEl("text", { class: "svg-lbl", fill: "var(--c-amber)" }, splitG, "11% slower in rounds");
    var splitSub = svgEl("text", { class: "svg-sublbl" }, splitG, GAP_ROUNDS + " cyc apart (rd 120)");

    // Generated-tokens alignment callout (human-first % framing)
    var alignG = svgEl("g", { opacity: "0" }, annG);
    var alignPin = svgEl("line", { stroke: "var(--c-blue)", "stroke-width": "1.3" }, alignG);
    var alignText = svgEl("text", { class: "svg-lbl", fill: "var(--c-blue)" }, alignG, "Overlap within <1%");
    var alignSub = svgEl("text", { class: "svg-sublbl" }, alignG, "within " + GAP_GEN + " cycles \u2014 same scaling curve");

    var sesDot = svgEl("circle", { r: "5", fill: "var(--c-amber)", stroke: "var(--bg)", "stroke-width": "2" }, annG);
    var xAxisText = svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 10, "text-anchor": "middle" }, svg, "");

    var hoverG = svgEl("g", { opacity: "0", "pointer-events": "none" }, svg);
    var crossV = svgEl("line", { stroke: "var(--muted)", "stroke-width": "1", "stroke-dasharray": "3 3", y1: M.t, y2: M.t + IH }, hoverG);
    var crossSes = svgEl("circle", { r: "4.5", fill: "var(--c-amber)", stroke: "var(--bg)", "stroke-width": "1.8" }, hoverG);
    var crossRef = svgEl("circle", { r: "4.5", fill: "var(--c-blue)", stroke: "var(--bg)", "stroke-width": "1.8" }, hoverG);

    var hitRect = svgEl("rect", { x: M.l, y: M.t, width: IW, height: IH, fill: "transparent", style: "cursor:crosshair" }, svg);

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

    var currentMode = "rounds";
    var currentT = 0, targetT = 0, rafId = null, lastTickMode = null;
    var userInteracted = false;

    function draw(t) {
      var e = ease(clamp(t, 0, 1));
      var ses = mix(states.rounds.ses, states.generated.ses, e);
      var ref = mix(states.rounds.ref, states.generated.ref, e);

      sesBand.setAttribute("d", bandPath(ses));
      refBand.setAttribute("d", bandPath(ref));
      sesLine.setAttribute("d", linePath(ses));
      refLine.setAttribute("d", linePath(ref));

      var stop = ses[ses.length - 1];
      sesDot.setAttribute("cx", stop.x.toFixed(1));
      sesDot.setAttribute("cy", stop.y.toFixed(1));

      var genOp = clamp((e - 0.52) / 0.48, 0, 1);
      var rndOp = clamp((0.48 - e) / 0.48, 0, 1);
      fitLine.setAttribute("opacity", genOp.toFixed(3));
      fitLegLine.setAttribute("opacity", (0.28 + 0.72 * genOp).toFixed(3));
      fitLegTxt.setAttribute("opacity", (0.28 + 0.72 * genOp).toFixed(3));

      splitG.setAttribute("opacity", rndOp.toFixed(3));
      var bx = stop.x, by1 = stop.y + 6, by2 = states.rounds.refAtStopY - 6;
      splitLine.setAttribute("x1", bx.toFixed(1)); splitLine.setAttribute("x2", bx.toFixed(1));
      splitLine.setAttribute("y1", by1.toFixed(1)); splitLine.setAttribute("y2", by2.toFixed(1));
      splitTopCap.setAttribute("x1", (bx - 4).toFixed(1)); splitTopCap.setAttribute("x2", (bx + 4).toFixed(1));
      splitTopCap.setAttribute("y1", by1.toFixed(1)); splitTopCap.setAttribute("y2", by1.toFixed(1));
      splitBotCap.setAttribute("x1", (bx - 4).toFixed(1)); splitBotCap.setAttribute("x2", (bx + 4).toFixed(1));
      splitBotCap.setAttribute("y1", by2.toFixed(1)); splitBotCap.setAttribute("y2", by2.toFixed(1));
      splitRefDot.setAttribute("cx", bx.toFixed(1)); splitRefDot.setAttribute("cy", states.rounds.refAtStopY.toFixed(1));
      var midY = (stop.y + states.rounds.refAtStopY) / 2;
      splitText.setAttribute("x", (bx + 12).toFixed(1)); splitText.setAttribute("y", (midY - 3).toFixed(1));
      splitSub.setAttribute("x", (bx + 12).toFixed(1)); splitSub.setAttribute("y", (midY + 13).toFixed(1));

      alignG.setAttribute("opacity", genOp.toFixed(3));
      alignPin.setAttribute("x1", (stop.x + 6).toFixed(1)); alignPin.setAttribute("y1", (stop.y - 6).toFixed(1));
      alignPin.setAttribute("x2", (stop.x + 34).toFixed(1)); alignPin.setAttribute("y2", (stop.y - 34).toFixed(1));
      alignText.setAttribute("x", (stop.x + 40).toFixed(1)); alignText.setAttribute("y", (stop.y - 38).toFixed(1));
      alignSub.setAttribute("x", (stop.x + 40).toFixed(1)); alignSub.setAttribute("y", (stop.y - 22).toFixed(1));

      var tickMode = e < 0.5 ? "rounds" : "generated";
      if (tickMode !== lastTickMode) {
        lastTickMode = tickMode;
        renderXTicks(tickMode);
      }
    }

    hitRect.addEventListener("mousemove", function (evt) {
      var rect = svg.getBoundingClientRect();
      var sx = clamp(((evt.clientX - rect.left) / rect.width) * W, M.l, M.l + IW);
      var st = states[currentMode];
      var xVal = st.xFn.inv(sx);
      var hasRef = xVal >= st.refRaw[0][0] && xVal <= st.refRaw[st.refRaw.length - 1][0];
      var hasSes = xVal >= st.sesRaw[0][0] && xVal <= st.sesRaw[st.sesRaw.length - 1][0];
      if (!hasRef && !hasSes) {
        hoverG.setAttribute("opacity", "0");
        hideTip();
        return;
      }

      hoverG.setAttribute("opacity", "1");
      crossV.setAttribute("x1", sx.toFixed(1));
      crossV.setAttribute("x2", sx.toFixed(1));

      var refY = hasRef ? interpCol(st.refRaw, xVal, 1) : null;
      var sesY = hasSes ? interpCol(st.sesRaw, xVal, 1) : null;

      if (hasRef && refY <= Y_MAX) {
        crossRef.setAttribute("cx", sx.toFixed(1));
        crossRef.setAttribute("cy", yPx(refY).toFixed(1));
        crossRef.setAttribute("opacity", "1");
      } else { crossRef.setAttribute("opacity", "0"); }

      if (hasSes && sesY <= Y_MAX) {
        crossSes.setAttribute("cx", sx.toFixed(1));
        crossSes.setAttribute("cy", yPx(sesY).toFixed(1));
        crossSes.setAttribute("opacity", "1");
      } else { crossSes.setAttribute("opacity", "0"); }

      var hdr = currentMode === "rounds"
        ? "Round " + Math.round(xVal)
        : (xVal < 1 ? (xVal * 1000).toFixed(0) + "k" : xVal.toFixed(2) + "M") + " generated tokens";
      var rows = "";
      if (hasSes) {
        rows += '<div class="tip-row"><span class="tip-k">Long single session</span><span class="tip-v">' + Math.round(sesY).toLocaleString("en-US") + " cyc (" + Math.round(147734 / sesY) + "\u00D7)</span></div>";
      }
      if (hasRef) {
        rows += '<div class="tip-row"><span class="tip-k">Fresh session on stall</span><span class="tip-v">' + Math.round(refY).toLocaleString("en-US") + " cyc (" + Math.round(147734 / refY) + "\u00D7)</span></div>";
      }
      if (hasSes && hasRef) {
        var diff = sesY - refY;
        var pctDiff = (diff / refY) * 100;
        rows += '<div class="tip-row"><span class="tip-k">Difference</span><span class="tip-v">' + (pctDiff >= 0 ? "+" : "\u2212") + Math.abs(pctDiff).toFixed(1) + "% (" + (diff >= 0 ? "+" : "\u2212") + Math.abs(Math.round(diff)) + " cyc)</span></div>";
      } else if (!hasSes && hasRef) {
        rows += '<div class="tip-note">Single sessions already stopped generating here; fresh sessions keep descending toward 1,013 cycles (~145\u00D7 speedup).</div>';
      }
      showTip(evt, '<div class="tip-h">' + hdr + "</div>" + rows);
    });

    hitRect.addEventListener("mouseleave", function () {
      hoverG.setAttribute("opacity", "0");
      hideTip();
    });

    function setMode(mode, instant) {
      currentMode = mode;
      targetT = mode === "generated" ? 1 : 0;
      btns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === mode)); });
      hoverG.setAttribute("opacity", "0");
      hideTip();
      if (instant || REDUCED) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        currentT = targetT;
        draw(currentT);
        return;
      }
      if (rafId) cancelAnimationFrame(rafId);
      var startT = currentT, t0 = null, dur = 680;
      function step(ts) {
        if (t0 === null) t0 = ts;
        var p = clamp((ts - t0) / dur, 0, 1);
        currentT = startT + (targetT - startT) * p;
        draw(currentT);
        if (p < 1) rafId = requestAnimationFrame(step);
        else rafId = null;
      }
      rafId = requestAnimationFrame(step);
    }

    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        userInteracted = true;
        setMode(b.dataset.mode, false);
      });
    });

    // Default to Rounds so readers see the split first, then morph once to Generated Tokens W on scroll
    setMode("rounds", true);

    if (!REDUCED && plateEl && "IntersectionObserver" in window) {
      var autoTriggered = false;
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && !autoTriggered && !userInteracted) {
            autoTriggered = true;
            obs.disconnect();
            setTimeout(function () {
              if (!userInteracted) setMode("generated", false);
            }, 850);
          }
        });
      }, { threshold: 0.35 });
      obs.observe(plateEl);
    } else if (REDUCED) {
      setMode("generated", true);
    }
  }

  /* ========================================================================
     PLATE 2: NOISY VERIFIER WINNER'S CURSE (Lead with 75% thrown away!)
     ======================================================================== */
  function initNoisePlate() {
    var host = document.getElementById("noisePlateHost");
    var NV = window.STORY_DATA && window.STORY_DATA.depth && window.STORY_DATA.depth.noise_verifier;
    if (!host || !NV || !NV.levels) return;

    var levels = NV.levels; // sigma = 0, 15, 60
    var W = 900, H = 286;
    host.innerHTML = "";
    var svg = svgEl("svg", {
      viewBox: "0 0 " + W + " " + H,
      role: "img",
      "aria-label": "Share of genuine breakthroughs thrown away (0%, 23%, 75%) and what the agent thinks happened versus true held-out runtime across verifier noise levels.",
    }, host);

    svgEl("line", { x1: 422, x2: 422, y1: 14, y2: 270, stroke: "var(--line)", "stroke-width": "1" }, svg);

    // Panel a (LEFT — Hero): % of genuine breakthroughs thrown away (0% -> 23% -> 75%)
    svgEl("text", { class: "svg-lbl", x: 14, y: 24 }, svg, "a  Real breakthroughs thrown away");
    svgEl("text", { class: "svg-sublbl", x: 14, y: 42 }, svg, "Discarded because a noisy prior commit scored higher by luck");

    var AX0 = 128, AX1 = 338;
    function ax(pct) { return AX0 + (pct / 100) * (AX1 - AX0); }

    [0, 25, 50, 75, 100].forEach(function (v) {
      var xx = ax(v);
      svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: 60, y2: 226 }, svg);
      svgEl("text", { class: "svg-tick", x: xx, y: 242, "text-anchor": "middle" }, svg, v + "%");
    });
    svgEl("line", { class: "svg-axis", x1: AX0, x2: AX0, y1: 60, y2: 226 }, svg);
    svgEl("text", { class: "svg-axlbl", x: (AX0 + AX1) / 2, y: 266, "text-anchor": "middle" }, svg, "Genuine late wins rejected (%)");

    var rowStep = 55, bh = 16;
    var barFills = ["var(--c-blue)", "var(--c-amber)", "var(--c-rust)"];
    var cleanLabels = ["Exact judge", "Mild noise", "Training-scale"];
    var cleanTags = ["\u03C3 = 0", "\u03C3 = 15 cyc", "\u03C3 = 60 cyc"];

    levels.forEach(function (d, i) {
      var cy = 88 + i * rowStep;
      var g = svgEl("g", { class: "svg-bar-row" }, svg);
      svgEl("rect", { class: "bar-hl", x: 4, y: cy - 23, width: 408, height: 46, rx: 6, fill: "var(--bg-3)", opacity: "0" }, g);
      svgEl("text", { class: "svg-lbl", x: AX0 - 12, y: cy - 2, "text-anchor": "end" }, g, cleanLabels[i]);
      svgEl("text", { class: "svg-sublbl", x: AX0 - 12, y: cy + 13, "text-anchor": "end" }, g, cleanTags[i]);

      var bw = d.rejected_pct > 0 ? Math.max(4, ax(d.rejected_pct) - AX0) : 3;
      svgEl("rect", {
        x: AX0.toFixed(1), y: (cy - 12).toFixed(1),
        width: bw.toFixed(1), height: 24, rx: 3.5,
        fill: barFills[i],
        "fill-opacity": d.rejected_pct === 0 ? "0.45" : "0.92",
      }, g);
      var lblTxt = d.rejected_pct >= 50 ? d.rejected_pct + "% lost" : d.rejected_pct + "%";
      svgEl("text", {
        class: "svg-lbl",
        x: (AX0 + bw + 9).toFixed(1),
        y: (cy + 4).toFixed(1),
        fill: d.rejected_pct >= 50 ? "var(--c-rust)" : "var(--ink)",
      }, g, lblTxt);

      g.addEventListener("mousemove", function (e) {
        showTip(e,
          '<div class="tip-h">' + esc(cleanLabels[i]) + " (" + esc(cleanTags[i]) + ")</div>" +
          '<div class="tip-row"><span class="tip-k">Real wins thrown away</span><span class="tip-v">' + d.rejected_pct + "%</span></div>" +
          '<div class="tip-row"><span class="tip-k">Real wins kept</span><span class="tip-v">' + d.kept_pct + "%</span></div>" +
          '<div class="tip-row"><span class="tip-k">False lucky commits / run</span><span class="tip-v">' + d.false_commits_per_run + "</span></div>" +
          '<div class="tip-note">' + esc(d.summary) + "</div>"
        );
      });
      g.addEventListener("mouseleave", hideTip);
    });

    // Panel b (RIGHT): What the agent thinks happened vs. what actually happened
    svgEl("text", { class: "svg-lbl", x: 442, y: 24 }, svg, "b  What the agent thinks vs. what actually happened");
    svgEl("rect", { x: 442, y: 36, width: 10, height: 10, rx: 2, fill: "var(--c-slate)" }, svg);
    svgEl("text", { class: "svg-sublbl", x: 457, y: 45 }, svg, "Agent thinks (noisy score)");
    svgEl("rect", { x: 642, y: 36, width: 10, height: 10, rx: 2, fill: "var(--c-rust)" }, svg);
    svgEl("text", { class: "svg-sublbl", x: 657, y: 45 }, svg, "Actual held-out runtime");

    var BX0 = 542, BX1 = 838;
    function bx(v) { return BX0 + ((v - -24) / 150) * (BX1 - BX0); }
    var zeroX = bx(0);

    [-20, 0, 25, 50, 75, 100].forEach(function (v) {
      var xx = bx(v);
      svgEl("line", {
        x1: xx, x2: xx, y1: 60, y2: 226,
        stroke: v === 0 ? "var(--muted)" : "var(--line)",
        "stroke-width": v === 0 ? "1.2" : "1",
        "stroke-dasharray": v === 0 ? "3 3" : "none",
      }, svg);
      svgEl("text", { class: "svg-tick", x: xx, y: 242, "text-anchor": "middle" }, svg, (v > 0 ? "+" : "") + v);
    });
    svgEl("text", { class: "svg-axlbl", x: (BX0 + BX1) / 2, y: 266, "text-anchor": "middle" }, svg, "\u2190 Looks faster   |   Runtime shift (cycles)   |   Actually slower \u2192");

    levels.forEach(function (d, i) {
      var cy = 88 + i * rowStep;
      var g = svgEl("g", { class: "svg-bar-row" }, svg);
      svgEl("rect", { class: "bar-hl", x: 432, y: cy - 24, width: 462, height: 48, rx: 6, fill: "var(--bg-3)", opacity: "0" }, g);

      svgEl("text", { class: "svg-lbl", x: BX0 - 12, y: cy - 2, "text-anchor": "end" }, g, cleanLabels[i]);
      svgEl("text", { class: "svg-sublbl", x: BX0 - 12, y: cy + 13, "text-anchor": "end" }, g, cleanTags[i]);

      // Agent thinks (noisy score) bar (top)
      var px0 = Math.min(zeroX, bx(d.search_delta));
      var pw = Math.max(3, Math.abs(bx(d.search_delta) - zeroX));
      svgEl("rect", { x: px0.toFixed(1), y: (cy - 18).toFixed(1), width: pw.toFixed(1), height: bh, rx: 3, fill: "var(--c-slate)", "fill-opacity": "0.8" }, g);
      if (d.search_delta < 0) {
        svgEl("text", { class: "svg-sublbl", x: (zeroX + 7).toFixed(1), y: (cy - 6).toFixed(1), fill: "var(--soft)" }, g, "\u2212" + Math.abs(d.search_delta).toFixed(0) + " (fake gain)");
      } else if (d.search_delta > 0) {
        svgEl("text", { class: "svg-sublbl", x: (bx(d.search_delta) + 7).toFixed(1), y: (cy - 6).toFixed(1), fill: "var(--soft)" }, g, "+" + d.search_delta.toFixed(1));
      } else {
        svgEl("text", { class: "svg-sublbl", x: (zeroX + 7).toFixed(1), y: (cy - 6).toFixed(1), fill: "var(--muted)" }, g, "0");
      }

      // Actual held-out bar (bottom)
      var sx0 = Math.min(zeroX, bx(d.sealed_delta));
      var sw = Math.max(3, Math.abs(bx(d.sealed_delta) - zeroX));
      svgEl("rect", { x: sx0.toFixed(1), y: (cy + 2).toFixed(1), width: sw.toFixed(1), height: bh, rx: 3, fill: "var(--c-rust)" }, g);
      var sTxt = d.sealed_delta === 0 ? "0" : "+" + d.sealed_delta.toFixed(1) + (d.sealed_delta >= 50 ? " slower" : "");
      svgEl("text", { class: "svg-sublbl", x: (bx(d.sealed_delta) + 7).toFixed(1), y: (cy + 14).toFixed(1), fill: d.sealed_delta > 0 ? "var(--c-rust)" : "var(--muted)" }, g, sTxt);

      g.addEventListener("mousemove", function (e) {
        showTip(e,
          '<div class="tip-h">' + esc(cleanLabels[i]) + " (" + esc(cleanTags[i]) + ")</div>" +
          '<div class="tip-row"><span class="tip-k">What agent thinks</span><span class="tip-v">' + (d.search_delta > 0 ? "+" : d.search_delta < 0 ? "\u2212" : "") + Math.abs(d.search_delta).toFixed(1) + " cyc</span></div>" +
          '<div class="tip-row"><span class="tip-k">Actual held-out runtime</span><span class="tip-v">' + (d.sealed_delta > 0 ? "+" : "") + d.sealed_delta.toFixed(1) + " cyc</span></div>" +
          '<div class="tip-row"><span class="tip-k">Real wins thrown away</span><span class="tip-v">' + d.rejected_pct + "%</span></div>" +
          '<div class="tip-note">' + esc(d.summary) + "</div>"
        );
      });
      g.addEventListener("mouseleave", hideTip);
    });
  }

  /* ========================================================================
     PLATE 3: REACH 3-TAB FLOOR DIAGNOSTIC
     ======================================================================== */
  function initReachPlate() {
    var R = window.STORY_DATA && window.STORY_DATA.reach;
    if (!R) return;

    // Figure 2: Session Floor (100% = clean fresh session)
    var sHost = document.getElementById("sessionSvgHost");
    if (sHost && R.session_floor) {
      var rows = R.session_floor;
      var sLabels = [
        "Clean fresh session",
        "Fresh + 300k junk context",
        "Fresh + /compact summary",
        "Keep chatting (worn session)",
      ];
      var W = 860, H = 236, M = { t: 28, r: 96, b: 44, l: 222 };
      var IW = W - M.l - M.r, IH = H - M.t - M.b;
      var x = function (v) { return M.l + (v / 118) * IW; };
      var fills = { strong: "var(--c-blue)", accent: "var(--c-blue-2)", warn: "var(--c-amber)", muted: "var(--c-slate)" };

      sHost.innerHTML = "";
      var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Recovery percentage when restarting a stalled agent across context interventions, where 100% equals a clean fresh session." }, sHost);

      [0, 25, 50, 75, 100].forEach(function (tk) {
        var xx = x(tk);
        svgEl("line", {
          x1: xx, x2: xx, y1: M.t, y2: M.t + IH,
          stroke: tk === 100 ? "var(--c-blue)" : "var(--line)",
          "stroke-dasharray": tk === 100 ? "4 3" : "none",
        }, svg);
        svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 17, "text-anchor": "middle" }, svg, tk + "%");
      });
      svgEl("text", { class: "svg-sublbl", x: x(100), y: M.t - 9, "text-anchor": "middle", fill: "var(--c-blue)" }, svg, "100% = clean fresh session");
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);
      svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 5, "text-anchor": "middle" }, svg, "10-round recovery (% of clean fresh session, \u00B11 SE)");

      var step = IH / rows.length, bh = 22;
      rows.forEach(function (r, i) {
        var cy = M.t + step * i + step / 2;
        var label = sLabels[i] || r.label;
        var g = svgEl("g", { class: "svg-bar-row" }, svg);
        svgEl("rect", { class: "bar-hl", x: 4, y: cy - step / 2 + 2, width: W - 8, height: step - 4, rx: 6, fill: "var(--bg-3)", opacity: "0" }, g);
        svgEl("text", { class: "svg-lbl", x: M.l - 12, y: cy + 4, "text-anchor": "end" }, g, label);
        svgEl("rect", { x: x(0), y: cy - bh / 2, width: Math.max(4, x(r.val) - x(0)), height: bh, rx: 4, fill: fills[r.kind] || "var(--c-blue)" }, g);
        if (r.se > 0) {
          var e0 = x(Math.max(0, r.val - r.se)), e1 = x(Math.min(115, r.val + r.se));
          svgEl("line", { x1: e0, x2: e1, y1: cy, y2: cy, stroke: "var(--ink)", "stroke-width": "1.5" }, g);
          svgEl("line", { x1: e0, x2: e0, y1: cy - 4.5, y2: cy + 4.5, stroke: "var(--ink)", "stroke-width": "1.5" }, g);
          svgEl("line", { x1: e1, x2: e1, y1: cy - 4.5, y2: cy + 4.5, stroke: "var(--ink)", "stroke-width": "1.5" }, g);
        }
        var lxEnd = r.se > 0 ? x(Math.min(115, r.val + r.se)) + 9 : x(r.val) + 9;
        var valStr = r.val <= 5 ? r.val + "% (~0%)" : r.val + "%";
        svgEl("text", { class: "svg-lbl", x: lxEnd, y: cy + 4 }, g, valStr);

        g.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">' + esc(label) + '</div>' +
            '<div class="tip-row"><span class="tip-k">Recovery vs. clean restart</span><span class="tip-v">' + r.val + '%' + (r.se > 0 ? ' (\u00B1' + r.se + '%)' : '') + '</span></div>' +
            '<div class="tip-note">' + esc(r.detail) + "</div>"
          );
        });
        g.addEventListener("mouseleave", hideTip);
      });
    }

    // Figure 3: Idea Floor Breakthrough Rate (0/8 vs 6/8 vs 7/8 inventing per-device streams)
    var iHost = document.getElementById("ideaSvgHost");
    if (iHost && R.idea_floor && R.idea_floor.arms) {
      var arms = R.idea_floor.arms;
      var iLabels = {
        placebo: "Keep editing (clean refresh)",
        haiku_rev: "Same-model review (Haiku 5.5)",
        opus_rev: "Stronger-model review (Opus 5.5)",
      };
      var W2 = 860, H2 = 180, M2 = { t: 16, r: 238, b: 44, l: 228 };
      var IW2 = W2 - M2.l - M2.r, IH2 = H2 - M2.t - M2.b;
      var x2 = function (k) { return M2.l + (k / 8) * IW2; };
      var fills2 = { muted: "var(--c-slate)", accent: "var(--c-teal)", strong: "var(--c-blue)" };

      iHost.innerHTML = "";
      var svg2 = svgEl("svg", { viewBox: "0 0 " + W2 + " " + H2, role: "img", "aria-label": "Breakthrough rate across 8 stalled lossless compression commits: 0/8 for clean refresh, 6/8 for same-model Haiku review, and 7/8 for stronger Opus review." }, iHost);

      [0, 2, 4, 6, 8].forEach(function (tk) {
        var xx = x2(tk);
        svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M2.t, y2: M2.t + IH2 }, svg2);
        svgEl("text", { class: "svg-tick", x: xx, y: M2.t + IH2 + 17, "text-anchor": "middle" }, svg2, tk + "/8");
      });
      svgEl("line", { class: "svg-axis", x1: M2.l, x2: M2.l, y1: M2.t, y2: M2.t + IH2 }, svg2);
      svgEl("text", { class: "svg-axlbl", x: M2.l + IW2 / 2, y: H2 - 5, "text-anchor": "middle" }, svg2, "Runs inventing per-device streams (out of 8 paired stalls \u00B7 higher is better \u2192)");

      var st2 = IH2 / arms.length, bh2 = 24;
      arms.forEach(function (a) {
        var idx = arms.indexOf(a);
        var cy = M2.t + st2 * idx + st2 / 2;
        var lbl = iLabels[a.id] || a.label;
        var g = svgEl("g", { class: "svg-bar-row" }, svg2);
        svgEl("rect", { class: "bar-hl", x: 4, y: cy - st2 / 2 + 2, width: W2 - 8, height: st2 - 4, rx: 6, fill: "var(--bg-3)", opacity: "0" }, g);
        svgEl("text", { class: "svg-lbl", x: M2.l - 12, y: cy + 4, "text-anchor": "end" }, g, lbl);
        var bw = a.crossed > 0 ? Math.max(6, x2(a.crossed) - x2(0)) : 5;
        svgEl("rect", { x: x2(0), y: cy - bh2 / 2, width: bw, height: bh2, rx: 4, fill: fills2[a.kind] }, g);
        var pct = Math.round((a.crossed / a.total) * 100);
        var valTxt = a.gain_vs_placebo > 0
          ? a.crossed + " / " + a.total + " (" + pct + "%) \u00B7 " + a.gain_vs_placebo + " B smaller (" + a.cost + ")"
          : "0 / 8 (0%) \u00B7 baseline refresh";
        svgEl("text", { class: "svg-lbl", x: x2(0) + bw + 10, y: cy + 4 }, g, valTxt);

        var tipNote = a.gain_vs_placebo > 0
          ? "Beats clean refresh on 8/8 paired stalls (p = 0.0078), producing " + a.gain_vs_placebo + " B/log smaller compressed files across 100 held-out logs."
          : "Baseline clean refresh reduces file size by 64.5 B/log from the stalled commit, but 0/8 runs escape row-by-row coding.";

        g.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">' + esc(lbl) + "</div>" +
            '<div class="tip-row"><span class="tip-k">Invented per-device streams</span><span class="tip-v">' + a.crossed + " / " + a.total + " runs (" + pct + "%)</span></div>" +
            '<div class="tip-row"><span class="tip-k">File size vs. refresh</span><span class="tip-v">' + (a.gain_vs_placebo > 0 ? "\u2212" + a.gain_vs_placebo + " B/log smaller" : "0 B (baseline)") + "</span></div>" +
            '<div class="tip-row"><span class="tip-k">Arm cost</span><span class="tip-v">' + esc(a.cost) + "</span></div>" +
            '<div class="tip-note">' + esc(tipNote) + "</div>"
          );
        });
        g.addEventListener("mouseleave", hideTip);
      });
    }

    // Figure 4: Execution Floor (% speedup relative to Haiku's 1,013-cycle floor)
    var eHost = document.getElementById("execSvgHost");
    if (eHost && R.execution_floor) {
      var erows = R.execution_floor;
      var FLOOR_BASE = (window.STORY_DATA && window.STORY_DATA.depth && window.STORY_DATA.depth.compute_metrics && window.STORY_DATA.depth.compute_metrics.floor) || 1013.28;
      var W3 = 860, H3 = 306, M3 = { t: 16, r: 132, b: 44, l: 218 };
      var IW3 = W3 - M3.l - M3.r, IH3 = H3 - M3.t - M3.b;
      var x3 = function (pct) { return M3.l + ((pct - -0.4) / 5.0) * IW3; };

      eHost.innerHTML = "";
      var svg3 = svgEl("svg", { viewBox: "0 0 " + W3 + " " + H3, role: "img", "aria-label": "20-round runtime speedup percentage at Haiku CPU-kernel floor commits showing refreshes, hints, and reviews stall near 0% while live shell and stronger models clear the ceiling." }, eHost);

      [0, 1, 2, 3, 4].forEach(function (tk) {
        var xx = x3(tk);
        svgEl("line", {
          x1: xx, x2: xx, y1: M3.t, y2: M3.t + IH3,
          stroke: tk === 0 ? "var(--muted)" : "var(--line)",
          "stroke-width": tk === 0 ? "1.2" : "1",
        }, svg3);
        svgEl("text", { class: "svg-tick", x: xx, y: M3.t + IH3 + 17, "text-anchor": "middle" }, svg3, (tk > 0 ? "+" : "") + tk + "%");
      });

      var st3 = IH3 / erows.length, bh3 = 19;
      var splitY = M3.t + st3 * 4;
      svgEl("line", { x1: M3.l, x2: W3 - 12, y1: splitY, y2: splitY, stroke: "var(--line-2)", "stroke-dasharray": "3 3" }, svg3);
      svgEl("text", { class: "svg-sublbl", x: W3 - 12, y: splitY - 8, "text-anchor": "end", fill: "var(--c-violet)" }, svg3, "live tools & stronger models clear \u2191");
      svgEl("text", { class: "svg-sublbl", x: W3 - 12, y: splitY + 15, "text-anchor": "end" }, svg3, "refreshes, hints & review stall \u2193");
      svgEl("text", { class: "svg-axlbl", x: M3.l + IW3 / 2, y: H3 - 6, "text-anchor": "middle" }, svg3, "20-round runtime speedup relative to Haiku's 1,013-cycle floor (% faster, 95% CI)");

      erows.forEach(function (r, i) {
        var cy = M3.t + st3 * i + st3 / 2;
        var pct = (r.val / FLOOR_BASE) * 100;
        var loPct = (r.lo / FLOOR_BASE) * 100;
        var hiPct = (r.hi / FLOOR_BASE) * 100;

        var g = svgEl("g", { class: "svg-bar-row" }, svg3);
        svgEl("rect", { class: "bar-hl", x: 4, y: cy - st3 / 2 + 1, width: W3 - 8, height: st3 - 2, rx: 5, fill: "var(--bg-3)", opacity: "0" }, g);
        svgEl("text", { class: "svg-lbl", x: M3.l - 12, y: cy + 4, "text-anchor": "end" }, g, r.label);
        svgEl("rect", {
          x: x3(0), y: cy - bh3 / 2,
          width: Math.max(3, x3(pct) - x3(0)), height: bh3, rx: 3.5,
          fill: r.clears ? "var(--c-violet)" : "var(--c-slate)",
          "fill-opacity": r.clears ? (i === 0 ? "0.95" : "0.68") : "0.55",
        }, g);
        var e0 = x3(loPct), e1 = x3(hiPct);
        svgEl("line", { x1: e0, x2: e1, y1: cy, y2: cy, stroke: "var(--ink)", "stroke-width": "1.35" }, g);
        svgEl("line", { x1: e0, x2: e0, y1: cy - 4, y2: cy + 4, stroke: "var(--ink)", "stroke-width": "1.35" }, g);
        svgEl("line", { x1: e1, x2: e1, y1: cy - 4, y2: cy + 4, stroke: "var(--ink)", "stroke-width": "1.35" }, g);
        var barLbl = r.clears
          ? "+" + pct.toFixed(1) + "%  (\u2212" + r.val.toFixed(1) + " cyc)"
          : "+" + pct.toFixed(1) + "%  (n.s.)";
        svgEl("text", { class: "svg-lbl", x: e1 + 8, y: cy + 4 }, g, barLbl);

        g.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">' + esc(r.label) + "</div>" +
            '<div class="tip-row"><span class="tip-k">20-round speedup</span><span class="tip-v">+' + pct.toFixed(1) + "% [" + loPct.toFixed(1) + "%, " + hiPct.toFixed(1) + "%]</span></div>" +
            '<div class="tip-row"><span class="tip-k">Runtime reduction</span><span class="tip-v">\u2212' + r.val.toFixed(1) + " cycles (from ~1,013)</span></div>" +
            '<div class="tip-note">' + esc(r.detail) + "</div>"
          );
        });
        g.addEventListener("mouseleave", hideTip);
      });
    }

    // Tab switching
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".reach-tab"));
    var panels = Array.prototype.slice.call(document.querySelectorAll(".reach-panel"));

    function activate(floor, focus) {
      tabs.forEach(function (t) {
        var on = t.dataset.floor === floor;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      panels.forEach(function (p) { p.hidden = p.dataset.floor !== floor; });
      hideTip();
    }

    tabs.forEach(function (t, idx) {
      t.addEventListener("click", function () { activate(t.dataset.floor, false); });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
          activate(tabs[next].dataset.floor, true);
        }
      });
    });
  }

  /* ========================================================================
     PLATE 4: WIDTH (H100 kda Hard Edge & 100-Agent Team Topology)
     ======================================================================== */
  function initWidthPlate() {
    var WDATA = window.STORY_DATA && window.STORY_DATA.width;
    if (!WDATA) return;

    // Figure 6: H100 GPU Kernel Optimization (Solo wall vs. Small sharing teams)
    var kHost = document.getElementById("kdaSvgHost");
    var Q = WDATA.external_featured && WDATA.external_featured["qwen3.8-27b/kda"];
    var DS = WDATA.external_featured && WDATA.external_featured["deepseek-v4.1-flash/kda"];
    var KTOPO = WDATA.topology && WDATA.topology[0];

    if (kHost && Q && DS && KTOPO) {
      var W = 880, H = 362, M = { t: 22, r: 118, b: 48, l: 68 };
      var IW = W - M.l - M.r, IH = H - M.t - M.b;
      var Y_MIN = 6.5, Y_MAX = 25.5;
      var yPx = function (v) { return M.t + ((Y_MAX - v) / (Y_MAX - Y_MIN)) * IH; };
      var lMin = Math.log(0.92), lMax = Math.log(118);
      var xPx = function (n) { return M.l + ((Math.log(n) - lMin) / (lMax - lMin)) * IW; };
      var xInv = function (px) { return Math.exp(lMin + ((px - M.l) / IW) * (lMax - lMin)); };
      var pathOf = function (pts) {
        return pts.map(function (p, i) { return (i ? "L" : "M") + xPx(p[0]).toFixed(1) + "," + yPx(p[1]).toFixed(1); }).join("");
      };
      var interpLog = function (pts, n) {
        if (n <= pts[0][0]) return pts[0][1];
        var last = pts[pts.length - 1];
        if (n >= last[0]) return last[1];
        var ln = Math.log(n);
        for (var i = 1; i < pts.length; i++) {
          if (n <= pts[i][0]) {
            var a = Math.log(pts[i - 1][0]), b = Math.log(pts[i][0]);
            return pts[i - 1][1] + ((ln - a) / (b - a)) * (pts[i][1] - pts[i - 1][1]);
          }
        }
        return last[1];
      };

      kHost.innerHTML = "";
      var svg = svgEl("svg", {
        viewBox: "0 0 " + W + " " + H,
        role: "img",
        "aria-label": "H100 GPU kernel speed against parallel agents N comparing Qwen3.8 solo hard wall, naive Gaussian forecast overshoot, 10x10 small sharing teams (+40% faster), 100-agent forum, centralized manager, and DeepSeek unblocked climb.",
      }, kHost);

      // Pilot N<=16 shaded fit window
      svgEl("rect", { x: xPx(1), y: M.t, width: xPx(16) - xPx(1), height: IH, fill: "var(--bg-3)", "fill-opacity": "0.65" }, svg);
      svgEl("line", { x1: xPx(16), x2: xPx(16), y1: M.t, y2: M.t + IH, stroke: "var(--line-2)", "stroke-dasharray": "3 3" }, svg);
      svgEl("text", { class: "svg-tick", x: xPx(4), y: M.t + IH - 10, "text-anchor": "middle" }, svg, "N \u2264 16 pilot fit");

      [8, 12, 16, 20, 24].forEach(function (v) {
        var yy = yPx(v);
        svgEl("line", { class: "svg-grid", x1: M.l, x2: M.l + IW, y1: yy, y2: yy }, svg);
        svgEl("text", { class: "svg-tick", x: M.l - 10, y: yy + 4, "text-anchor": "end" }, svg, v);
      });
      [1, 2, 4, 8, 16, 32, 64, 100].forEach(function (n) {
        var xx = xPx(n);
        svgEl("line", { class: "svg-grid", x1: xx, x2: xx, y1: M.t, y2: M.t + IH }, svg);
        svgEl("line", { class: "svg-axis", x1: xx, x2: xx, y1: M.t + IH, y2: M.t + IH + 5 }, svg);
        svgEl("text", { class: "svg-tick", x: xx, y: M.t + IH + 19, "text-anchor": "middle" }, svg, n);
      });

      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l + IW, y1: M.t + IH, y2: M.t + IH }, svg);
      svgEl("line", { class: "svg-axis", x1: M.l, x2: M.l, y1: M.t, y2: M.t + IH }, svg);
      svgEl("text", { class: "svg-axlbl", x: M.l + IW / 2, y: H - 10, "text-anchor": "middle" }, svg, "Parallel agents N (log scale)");
      svgEl("text", { class: "svg-axlbl", x: 18, y: M.t + IH / 2, "text-anchor": "middle", transform: "rotate(-90 18 " + (M.t + IH / 2) + ")" }, svg, "GPU kernel speed (ops/ms \u2014 higher is faster \u2191)");

      // Solo wall line
      var edgeY = yPx(Q.L_edge_paper);
      svgEl("line", { class: "svg-floor", x1: M.l, x2: M.l + IW, y1: edgeY, y2: edgeY }, svg);
      svgEl("text", { class: "svg-sublbl", x: xPx(1.06), y: edgeY + 15, fill: "var(--c-blue)" }, svg, "Solo wall (0/10 invent segmented scan)");

      // Gaussian dotted baseline (overshoots)
      var gPost = Q.fits_oos16.gaussian.filter(function (p) { return p[0] >= 16; });
      svgEl("path", { d: pathOf(gPost), fill: "none", stroke: "var(--c-slate)", "stroke-width": "1.6", "stroke-dasharray": "2 4" }, svg);
      svgEl("text", { class: "svg-sublbl", x: xPx(21), y: yPx(12.85), fill: "var(--c-slate)" }, svg, "Naive Gaussian forecast");

      // Bounded 1/N fit
      var bPost = Q.fits_oos16.bounded.filter(function (p) { return p[0] >= 16; });
      svgEl("path", { class: "svg-fit", d: pathOf(bPost) }, svg);

      // Qwen solo empirical
      svgEl("path", { d: pathOf(Q.empirical), fill: "none", stroke: "var(--c-blue)", "stroke-width": "2.6", "stroke-linecap": "round" }, svg);
      svgEl("circle", { cx: xPx(100), cy: yPx(Q.best_solo), r: "4.6", fill: "var(--c-blue)", stroke: "var(--bg)", "stroke-width": "1.8" }, svg);
      svgEl("text", { class: "svg-lbl", x: xPx(19), y: yPx(9.9), fill: "var(--c-blue)" }, svg, "Qwen3.8 solo (hits hard wall)");

      // DeepSeek unblocked climb
      svgEl("path", { d: pathOf(DS.fits.loglin), fill: "none", stroke: "var(--c-violet)", "stroke-width": "1.4", "stroke-dasharray": "5 4", "stroke-opacity": "0.65" }, svg);
      svgEl("path", { d: pathOf(DS.empirical), fill: "none", stroke: "var(--c-violet)", "stroke-width": "2.6", "stroke-linecap": "round" }, svg);
      svgEl("circle", { cx: xPx(96), cy: yPx(DS.best_solo), r: "4.6", fill: "var(--c-violet)", stroke: "var(--bg)", "stroke-width": "1.8" }, svg);
      svgEl("text", { class: "svg-lbl", x: xPx(1.5), y: yPx(23.6), fill: "var(--c-violet)" }, svg, "DeepSeek-V4.1 solo (10/10 invent scan, climbs unblocked)");

      // Crosshair layer
      var hovG = svgEl("g", { opacity: "0", "pointer-events": "none" }, svg);
      var cLine = svgEl("line", { stroke: "var(--muted)", "stroke-width": "1", "stroke-dasharray": "3 3", y1: M.t, y2: M.t + IH }, hovG);
      var cQ = svgEl("circle", { r: "4.4", fill: "var(--c-blue)", stroke: "var(--bg)", "stroke-width": "1.8" }, hovG);
      var cDS = svgEl("circle", { r: "4.4", fill: "var(--c-violet)", stroke: "var(--bg)", "stroke-width": "1.8" }, hovG);

      var hit = svgEl("rect", { x: M.l, y: M.t, width: IW - 12, height: IH, fill: "transparent", style: "cursor:crosshair" }, svg);
      hit.addEventListener("mousemove", function (e) {
        var r = svg.getBoundingClientRect();
        var sx = clamp(((e.clientX - r.left) / r.width) * W, xPx(1), xPx(100));
        var n = clamp(xInv(sx), 1, 100);
        var qv = interpLog(Q.empirical, n);
        var dv = interpLog(DS.empirical, Math.min(n, 96));
        var gv = interpLog(Q.fits_oos16.gaussian, n);

        hovG.setAttribute("opacity", "1");
        cLine.setAttribute("x1", sx.toFixed(1)); cLine.setAttribute("x2", sx.toFixed(1));
        cQ.setAttribute("cx", sx.toFixed(1)); cQ.setAttribute("cy", yPx(qv).toFixed(1));
        cDS.setAttribute("cx", sx.toFixed(1)); cDS.setAttribute("cy", yPx(dv).toFixed(1));

        showTip(e,
          '<div class="tip-h">N = ' + Math.round(n) + " parallel agents \u00B7 H100 GPU kernel</div>" +
          '<div class="tip-row"><span class="tip-k">DeepSeek-V4.1 solo</span><span class="tip-v">' + dv.toFixed(2) + " ops/ms</span></div>" +
          '<div class="tip-row"><span class="tip-k">Qwen3.8 solo</span><span class="tip-v">' + qv.toFixed(2) + " ops/ms</span></div>" +
          (n >= 16 ? '<div class="tip-row"><span class="tip-k">Naive Gaussian forecast</span><span class="tip-v">' + gv.toFixed(2) + " ops/ms</span></div>" : "") +
          '<div class="tip-note">At N = 100, Qwen 10\u00D710 small sharing teams reach 16.54 ops/ms (+40% faster than 100 solo agents).</div>'
        );
      });
      hit.addEventListener("mouseleave", function () { hovG.setAttribute("opacity", "0"); hideTip(); });

      // N = 100 team markers above hit layer
      var nx = xPx(100);
      svgEl("line", { x1: nx, x2: nx, y1: yPx(Q.best_solo) - 6, y2: yPx(KTOPO.flat100) + 7, stroke: "var(--c-teal)", "stroke-width": "1.8", "stroke-dasharray": "3 2" }, svg);

      var teamPt = svgEl("circle", { cx: nx, cy: yPx(KTOPO.flat100), r: "6", fill: "var(--c-teal)", stroke: "var(--bg)", "stroke-width": "2", style: "cursor:pointer" }, svg);
      svgEl("text", { class: "svg-lbl", x: nx - 12, y: yPx(KTOPO.flat100) - 6, "text-anchor": "end", fill: "var(--c-teal)" }, svg, "10\u00D710 small teams: 40% faster");

      var gy = yPx(KTOPO.giant100);
      var giantPt = svgEl("polygon", {
        points: nx + "," + (gy - 6) + " " + (nx + 6) + "," + gy + " " + nx + "," + (gy + 6) + " " + (nx - 6) + "," + gy,
        fill: "var(--c-amber)", stroke: "var(--bg)", "stroke-width": "1.6", style: "cursor:pointer",
      }, svg);
      svgEl("text", { class: "svg-sublbl", x: nx + 10, y: gy + 4, fill: "var(--c-amber)" }, svg, "Forum (+29%)");

      var oy = yPx(KTOPO.orch100);
      var orchPt = svgEl("rect", { x: nx - 4.5, y: oy - 4.5, width: 9, height: 9, fill: "var(--c-slate)", stroke: "var(--bg)", "stroke-width": "1.5", style: "cursor:pointer" }, svg);
      svgEl("text", { class: "svg-sublbl", x: nx + 10, y: oy + 5, fill: "var(--c-slate)" }, svg, "Manager (\u22126%)");

      [
        [teamPt, "Qwen 10\u00D710 small sharing teams", "+39.8% faster vs. solo (16.54 ops/ms)", "Sharing verified code inside 10-agent teams invents a two-pass segmented scan and jumps +40% past Qwen's solo wall."],
        [giantPt, "Qwen 100-agent shared forum", "+28.9% faster vs. solo (15.25 ops/ms)", "Beats solo on this single-bottleneck kernel, yet trails 10\u00D710 small teams and loses to solo on multi-basin tasks."],
        [orchPt, "Qwen centralized manager", "\u22125.6% slower vs. solo (11.17 ops/ms)", "Funneling workers through one aging planner underperforms isolated solo pools on 4/4 large sweeps."],
      ].forEach(function (item) {
        item[0].addEventListener("mousemove", function (e) {
          hovG.setAttribute("opacity", "0");
          showTip(e, '<div class="tip-h">' + item[1] + '</div><div class="tip-row"><span class="tip-k">N = 100 result</span><span class="tip-v">' + item[2] + '</span></div><div class="tip-note">' + item[3] + "</div>");
        });
        item[0].addEventListener("mouseleave", hideTip);
      });
    }

    // Figure 7: 100-Agent Team Topology across four public benchmarks
    var tHost = document.getElementById("topoSvgHost");
    if (tHost && WDATA.topology) {
      var TOPO = WDATA.topology;
      var TASK_LABELS = {
        kda: "GPU kernel (kda)",
        graph: "Graph ML (graph)",
        borden: "Hydrogeology (borden)",
        dabic: "Geophysics (dabic)",
      };
      var WT = 880, HT = 310, MT = { t: 46, r: 54, b: 44, l: 210 };
      var IWT = WT - MT.l - MT.r, IHT = HT - MT.t - MT.b;
      var xt = function (v) { return MT.l + ((v - -34) / 82) * IWT; };
      var x0 = xt(0);

      tHost.innerHTML = "";
      var svgt = svgEl("svg", {
        viewBox: "0 0 " + WT + " " + HT,
        role: "img",
        "aria-label": "100-agent organization comparison across GPU kernel, Graph ML, Hydrogeology, and Geophysics relative to 100 independent solo agents.",
      }, tHost);

      [
        { x: 18, fill: "var(--c-blue)", text: "10\u00D710 small sharing teams (+20.8% avg, 4/4)" },
        { x: 374, fill: "var(--c-amber)", text: "100-agent forum (+3.6%)" },
        { x: 596, fill: "var(--c-slate)", text: "Centralized manager (\u221210.5%)" },
      ].forEach(function (it) {
        svgEl("rect", { x: it.x, y: 12, width: 11, height: 11, rx: 2, fill: it.fill }, svgt);
        svgEl("text", { class: "svg-sublbl", x: it.x + 16, y: 21 }, svgt, it.text);
      });

      [-20, -10, 0, 10, 20, 30, 40].forEach(function (tk) {
        var xx = xt(tk);
        svgEl("line", {
          x1: xx, x2: xx, y1: MT.t, y2: MT.t + IHT,
          stroke: tk === 0 ? "var(--muted)" : "var(--line)",
          "stroke-width": tk === 0 ? "1.35" : "1",
        }, svgt);
        svgEl("text", { class: "svg-tick", x: xx, y: MT.t + IHT + 17, "text-anchor": "middle" }, svgt, (tk > 0 ? "+" : "") + tk + "%");
      });
      svgEl("text", { class: "svg-axlbl", x: MT.l + IWT / 2, y: HT - 6, "text-anchor": "middle" }, svgt, "Percent gain over 100 independent solo agents");

      var rowH = IHT / TOPO.length, bh = 11.5;
      TOPO.forEach(function (t, i) {
        var ry = MT.t + rowH * i, cy = ry + rowH / 2;
        var label = TASK_LABELS[t.task] || (t.domain + " (" + t.task + ")");
        var g = svgEl("g", { class: "svg-bar-row" }, svgt);
        svgEl("rect", { class: "bar-hl", x: 6, y: ry + 2, width: WT - 12, height: rowH - 4, rx: 6, fill: "var(--bg-3)", opacity: "0" }, g);
        if (i > 0) svgEl("line", { x1: MT.l, x2: MT.l + IWT, y1: ry, y2: ry, stroke: "var(--line)" }, svgt);

        svgEl("text", { class: "svg-lbl", x: MT.l - 12, y: cy - 3, "text-anchor": "end" }, g, label);
        svgEl("text", { class: "svg-sublbl", x: MT.l - 12, y: cy + 12, "text-anchor": "end", fill: t.geom === "Multi-basin" ? "var(--c-amber)" : "var(--muted)" }, g, t.geom);

        [
          { v: t.delta_flat_pct, y: cy - 17, fill: "var(--c-blue)", bold: true },
          { v: t.delta_giant_pct, y: cy - 3.5, fill: "var(--c-amber)", bold: false },
          { v: t.delta_orch_pct, y: cy + 10, fill: "var(--c-slate)", bold: false },
        ].forEach(function (s) {
          var bx = Math.min(x0, xt(s.v));
          var bw = Math.max(2, Math.abs(xt(s.v) - x0));
          svgEl("rect", { x: bx.toFixed(1), y: s.y.toFixed(1), width: bw.toFixed(1), height: bh, rx: 2.5, fill: s.fill }, g);
          var lx = s.v >= 0 ? xt(s.v) + 6 : xt(s.v) - 6;
          svgEl("text", {
            class: s.bold ? "svg-lbl" : "svg-sublbl",
            x: lx.toFixed(1),
            y: (s.y + 9.5).toFixed(1),
            "text-anchor": s.v >= 0 ? "start" : "end",
            fill: s.bold ? "var(--c-blue)" : "var(--soft)",
            "font-size": s.bold ? "11.5" : "10.5",
          }, g, (s.v > 0 ? "+" : "\u2212") + Math.abs(s.v).toFixed(1) + "%");
        });

        g.addEventListener("mousemove", function (e) {
          showTip(e,
            '<div class="tip-h">' + esc(label) + " \u00B7 " + esc(t.geom) + "</div>" +
            '<div class="tip-row"><span class="tip-k">10\u00D710 small teams</span><span class="tip-v">+' + t.delta_flat_pct + "% (" + t.flat100 + ")</span></div>" +
            '<div class="tip-row"><span class="tip-k">100-agent forum</span><span class="tip-v">' + (t.delta_giant_pct >= 0 ? "+" : "\u2212") + Math.abs(t.delta_giant_pct) + "% (" + t.giant100 + ")</span></div>" +
            '<div class="tip-row"><span class="tip-k">100 solo agents</span><span class="tip-v">0% (' + t.solo100 + ")</span></div>" +
            '<div class="tip-row"><span class="tip-k">Centralized manager</span><span class="tip-v">\u2212' + Math.abs(t.delta_orch_pct) + "% (" + t.orch100 + ")</span></div>"
          );
        });
        g.addEventListener("mouseleave", hideTip);
      });
    }

    // Width tab switching
    var wTabs = Array.prototype.slice.call(document.querySelectorAll(".width-tab"));
    var wPanels = Array.prototype.slice.call(document.querySelectorAll(".width-panel"));

    function activateW(key, focus) {
      wTabs.forEach(function (t) {
        var on = t.dataset.wtab === key;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      wPanels.forEach(function (p) { p.hidden = p.dataset.wtab !== key; });
      hideTip();
    }

    wTabs.forEach(function (t, idx) {
      t.addEventListener("click", function () { activateW(t.dataset.wtab, false); });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          var next = (idx + (e.key === "ArrowRight" ? 1 : -1) + wTabs.length) % wTabs.length;
          activateW(wTabs[next].dataset.wtab, true);
        }
      });
    });

    activateW("kda", false);
  }

  /* ------------------------------------------------------------------------
     Copy BibTeX
     ------------------------------------------------------------------------ */
  function initCopyBib() {
    var btn = document.getElementById("copyBib");
    var pre = document.getElementById("bibText");
    if (!btn || !pre) return;
    btn.addEventListener("click", function () {
      var text = pre.textContent.trim();
      var done = function () {
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = "Copy BibTeX"; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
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

  function boot() {
    initTheme();
    initHeroPlate();
    initNoisePlate();
    initReachPlate();
    initWidthPlate();
    initCopyBib();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
