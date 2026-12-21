/* TextLoop (React Bits JS-CSS variant), ported to plain JavaScript.
   A seamless text marquee that flows along a curved SVG wave, full screen width.
   Configuration: white ribbon, black text, moving left to right, pauses on hover.
   The text is fitted exactly to the path, so the loop joins with no overlap. */
(function () {
  var BASE_W = 1200, VIEW_H = 240, VIEW_Y = 140, PAD = 320, AMPLITUDE = 110;
  var SVG_NS = "http://www.w3.org/2000/svg";

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function wrap(v, length) { return ((v % length) + length) % length; }

  // A wave that starts off the left edge and runs past the right edge
  function buildPath(curviness, ribbonUnits) {
    var room = Math.max(20, 260 - Math.max(0, ribbonUnits) / 2 - 6);
    var a = Math.min(Math.max(0, curviness) * 2.2, room * 2);
    if (AMPLITUDE) a = Math.min(AMPLITUDE, room * 2);
    return "M " + (-PAD) + " 260 Q -160 " + (260 - a) + " 0 260 T 320 260 T 640 260 T 960 260 T 1280 260 T " + (BASE_W + PAD) + " 260";
  }

  function mountTextLoop(root, o) {
    var unitText = (o.uppercase ? String(o.text).toUpperCase() : String(o.text)) + "\u00A0" + o.separator + "\u00A0";
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var id = "text-loop-" + Math.random().toString(36).slice(2, 8);
    var ink = o.color || "#000000";

    root.classList.add("text-loop");
    root.setAttribute("aria-label", o.text);
    root.textContent = "";

    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "text-loop-svg");
    svg.setAttribute("viewBox", "0 " + VIEW_Y + " " + BASE_W + " " + VIEW_H);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", o.text);

    var path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("id", id);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", o.ribbon ? o.ribbonColor : "none");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);

    var measure = document.createElementNS(SVG_NS, "text");
    measure.setAttribute("class", "text-loop-measure");
    measure.setAttribute("aria-hidden", "true");
    measure.textContent = unitText;
    svg.appendChild(measure);

    var texts = [];
    function makeText() {
      var t = document.createElementNS(SVG_NS, "text");
      t.setAttribute("class", "text-loop-text");
      t.setAttribute("dominant-baseline", "central");
      t.setAttribute("aria-hidden", "true");
      t.setAttribute("fill", ink);
      t.setAttribute("lengthAdjust", "spacing");
      var tp = document.createElementNS(SVG_NS, "textPath");
      tp.setAttribute("href", "#" + id);
      tp.setAttribute("startOffset", "0");
      t.appendChild(tp);
      svg.appendChild(t);
      texts.push({ text: t, path: tp });
      return tp;
    }
    var head = makeText();
    var tail = makeText();
    root.appendChild(svg);

    var metrics = { length: 0, reps: 1 };
    var geom = { s: 1, fontUnits: 30, ribbonUnits: 120 };

    // Size is set in screen pixels, so the wave and text stay readable on phones
    function sizes() {
      var W = Math.max(240, root.clientWidth || BASE_W);
      var mobile = W < 640;
      var fontPx = mobile ? o.mobileFontSize : o.fontSize;
      var ribbonPx = mobile ? o.mobileRibbonWidth : o.ribbonWidth;
      geom.s = BASE_W / W;
      geom.fontUnits = fontPx * geom.s;
      geom.ribbonUnits = ribbonPx * geom.s;
    }

    // Stretch the ribbon to the full viewport width, edge to edge.
    // It sits outside the page grid, so the About text keeps its position.
    function fullBleed() {
      var host = root.offsetParent || root.parentElement;
      var hr = host.getBoundingClientRect();
      root.style.width = (document.documentElement.clientWidth || window.innerWidth) + "px";
      root.style.left = (-(hr.left + host.clientLeft)) + "px";
    }

    function layout() {
      fullBleed();
      sizes();
      path.setAttribute("d", buildPath(o.curviness, geom.ribbonUnits));
      path.setAttribute("stroke-width", o.ribbon ? geom.ribbonUnits : 0);
      measure.style.fontSize = geom.fontUnits + "px";
      measure.style.letterSpacing = (o.letterSpacing * geom.s) + "px";
      measure.style.fontWeight = String(o.fontWeight);
      texts.forEach(function (entry) {
        entry.text.style.fontSize = geom.fontUnits + "px";
        entry.text.style.fontWeight = String(o.fontWeight);
        entry.text.style.letterSpacing = (o.letterSpacing * geom.s) + "px";
      });
      var length = path.getTotalLength();
      var unitWidth = measure.getComputedTextLength();
      if (!length || !unitWidth) return;
      metrics.length = length;
      metrics.reps = Math.max(1, Math.round(length / unitWidth));
      var loopText = unitText.repeat(metrics.reps);
      head.textContent = loopText;
      tail.textContent = loopText;
      texts.forEach(function (entry) { entry.text.setAttribute("textLength", String(length)); });
    }

    var travel = 0, paused = false, visible = true, raf = 0, last = 0;
    var sign = o.direction === "reverse" ? -1 : 1;

    function apply() {
      if (!metrics.length) return;
      var offset = wrap(travel, metrics.length);
      head.setAttribute("startOffset", String(offset));
      tail.setAttribute("startOffset", String(offset - metrics.length));
    }

    function frame(now) {
      raf = 0;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (!paused && visible && metrics.length && !reduce) {
        // o.speed is in screen pixels per second; convert to path units for this width
        travel += o.speed * geom.s * sign * dt;
        apply();
      }
      if (visible && !reduce) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    function wake() { if (!raf && visible && !reduce) raf = requestAnimationFrame(frame); }

    layout();
    apply();
    if (o.pauseOnHover) {
      root.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") paused = true; });
      root.addEventListener("pointerleave", function () { paused = false; });
    }
    var resizeObserver = new ResizeObserver(function () {
      var before = metrics.length ? metrics.length : 1;
      var progress = wrap(travel, before) / before;
      layout();
      travel = progress * metrics.length;
      apply();
    });
    resizeObserver.observe(root);
    var observer = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) wake();
    });
    observer.observe(root);
    window.addEventListener("resize", function () { layout(); apply(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); apply(); });
    wake();
  }

  // Start of the About page: THINK ✦ BUILD ✦ IMPROVE, black on a white ribbon
  var CONFIG = {
    text: "THINK ✦ BUILD ✦ IMPROVE",
    separator: "✦",
    curviness: 90,
    speed: 90,
    direction: "forward",
    fontSize: 30,
    mobileFontSize: 15,
    fontWeight: 800,
    letterSpacing: 2,
    uppercase: true,
    ribbon: true,
    ribbonColor: "#ffffff",
    ribbonWidth: 64,
    mobileRibbonWidth: 34,
    color: "#000000",
    pauseOnHover: true
  };
  document.querySelectorAll("[data-text-loop]").forEach(function (el) {
    mountTextLoop(el, CONFIG);
  });
})();
