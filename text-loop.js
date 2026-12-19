/* TextLoop (React Bits JS-CSS variant), ported to plain JavaScript.
   A seamless text marquee that flows along a curved SVG path.
   Configuration: wave ribbon, white ribbon with black text, pause on hover. */
(function () {
  var VIEW_W = 1200, VIEW_H = 520, CX = VIEW_W / 2, CY = VIEW_H / 2, EDGE_PAD = 6;
  var SVG_NS = "http://www.w3.org/2000/svg";

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function wrap(v, length) { return ((v % length) + length) % length; }

  // The wave shape of the component's default path
  function buildPath(shape, curviness, ribbonWidth) {
    var c = Math.max(0, curviness);
    var room = Math.max(20, CY - Math.max(0, ribbonWidth) / 2 - EDGE_PAD);
    if (shape === "line") return "M -320 " + CY + " L " + (VIEW_W + 320) + " " + CY;
    if (shape === "arch") {
      var rise = Math.min(120 + c * 1.1, room * 2);
      return "M 120 " + (CY + rise / 2) + " Q " + CX + " " + (CY - rise * 1.5) + " " + (VIEW_W - 120) + " " + (CY + rise / 2);
    }
    var a = Math.min(c * 2.2, room * 2);
    return "M -320 " + CY + " Q -160 " + (CY - a) + " 0 " + CY + " T 320 " + CY + " T 640 " + CY + " T 960 " + CY +
      " T 1280 " + CY + " T " + (VIEW_W + 320) + " " + CY;
  }

  function mountTextLoop(root, o) {
    var d = buildPath(o.shape, o.curviness, o.ribbonWidth);
    var unitText = (o.uppercase ? String(o.text).toUpperCase() : String(o.text)) + "\u00A0" + o.separator + "\u00A0";
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var id = "text-loop-" + Math.random().toString(36).slice(2, 8);

    root.classList.add("text-loop");
    root.setAttribute("aria-label", o.text);
    root.textContent = "";

    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "text-loop-svg");
    svg.setAttribute("viewBox", "0 110 " + VIEW_W + " 300");   // cropped to the wave band
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", o.text);

    var path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("id", id);
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", o.ribbon ? o.ribbonColor : "none");
    path.setAttribute("stroke-width", o.ribbon ? o.ribbonWidth : 0);
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);

    var measure = document.createElementNS(SVG_NS, "text");
    measure.setAttribute("class", "text-loop-measure");
    measure.textContent = unitText;
    svg.appendChild(measure);

    var ink = o.color || (o.ribbon ? "#ffffff" : "currentColor");
    function makeText(offsetValue) {
      var t = document.createElementNS(SVG_NS, "text");
      t.setAttribute("class", "text-loop-text");
      t.setAttribute("dominant-baseline", "central");
      t.setAttribute("aria-hidden", "true");
      t.style.fontSize = o.fontSize + "px";
      t.style.fontWeight = String(o.fontWeight);
      t.style.letterSpacing = o.letterSpacing + "px";
      t.setAttribute("fill", ink);
      var tp = document.createElementNS(SVG_NS, "textPath");
      tp.setAttribute("href", "#" + id);
      tp.setAttribute("startOffset", String(offsetValue));
      t.appendChild(tp);
      svg.appendChild(t);
      return tp;
    }
    var head = makeText(0);
    var tail = makeText(0);
    root.appendChild(svg);

    var metrics = { length: 0, reps: 1 };
    function measureAll() {
      var length = path.getTotalLength();
      var unitWidth = measure.getComputedTextLength();
      if (!length) return;
      metrics.length = length;
      metrics.reps = unitWidth > 0 ? Math.max(1, Math.round(length / unitWidth)) : 1;
      head.textContent = unitText.repeat(metrics.reps);
      tail.textContent = unitText.repeat(metrics.reps);
    }
    try { measureAll(); } catch (e) {}
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { try { measureAll(); } catch (e) {} });

    var travel = 0, paused = false, visible = true, raf = 0, last = 0;
    var sign = o.direction === "reverse" ? -1 : 1;
    var speed = reduce ? 0 : Math.max(0, o.speed) * sign;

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
      if (!paused && visible && metrics.length) {
        travel += speed * dt;
        apply();
      }
      if (visible && !reduce) raf = requestAnimationFrame(frame);
      else last = 0;
    }
    function wake() { if (!raf && visible && !reduce) raf = requestAnimationFrame(frame); }

    apply();
    if (o.pauseOnHover) {
      root.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") paused = true; });
      root.addEventListener("pointerleave", function () { paused = false; });
    }
    var observer = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) wake();
    });
    observer.observe(root);
    wake();
  }

  // Beginning of the About page: THINK ✦ BUILD ✦ IMPROVE, black on a white ribbon
  var CONFIG = {
    text: "THINK ✦ BUILD ✦ IMPROVE",
    shape: "wave",
    speed: 90,
    direction: "forward",
    separator: "✦",
    curviness: 90,
    fontSize: 46,
    fontWeight: 800,
    letterSpacing: 2,
    uppercase: true,
    ribbon: true,
    ribbonColor: "#ffffff",
    ribbonWidth: 86,
    color: "#000000",
    pauseOnHover: true
  };
  document.querySelectorAll("[data-text-loop]").forEach(function (el) {
    mountTextLoop(el, CONFIG);
  });
})();
