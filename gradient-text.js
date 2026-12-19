/* GradientText (React Bits, JS-CSS variant), ported to plain JavaScript.
   Living gradients inside the text: a flowing mesh of colour blobs.
   Used on the section headings. */
(function () {
  var TAU = Math.PI * 2;
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function mountGradientText(host, opts) {
    var palette = opts.colors.length > 1 ? opts.colors : [opts.colors[0], opts.colors[0]];
    var loop = palette.concat([palette[0]]);
    var speed = Math.max(0.2, opts.animationSpeed);
    var scale = clamp(opts.scale, 1, 6);
    var glow = clamp(opts.glow, 0, 1);
    var angle = opts.angle;
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Component structure: root, inner, visible content, and the blurred glow copy
    var children = Array.prototype.slice.call(host.childNodes);
    host.textContent = "";
    var root = document.createElement("span");
    root.className = "gradient-text";
    root.style.setProperty("--gt-glow", String(glow));
    root.style.setProperty("--gt-gradient", "linear-gradient(" + angle + "deg, " + loop.join(", ") + ")");
    var inner = document.createElement("span");
    inner.className = "gradient-text__inner";
    var content = document.createElement("span");
    content.className = "gradient-text__content";
    children.forEach(function (node) { content.appendChild(node); });
    inner.appendChild(content);
    if (glow > 0) {
      var glowCopy = document.createElement("span");
      glowCopy.className = "gradient-text__glow";
      glowCopy.setAttribute("aria-hidden", "true");
      glowCopy.textContent = content.textContent;
      inner.appendChild(glowCopy);
    }
    root.appendChild(inner);
    host.appendChild(root);

    var state = { time: 0, visible: true };
    var raf = 0, last = 0, alive = true;

    // Flow variant: colour blobs drift across a base gradient
    function paint() {
      var cycle = state.time / speed;
      var blobs = palette.map(function (color, i) {
        var spin = cycle * TAU;
        var rate = 0.55 + ((i * 0.618) % 1) * 0.5;
        var x = 50 + 44 * Math.sin(spin * rate + i * 2.1);
        var y = 50 + 40 * Math.sin(spin * (rate * 0.83 + 0.21) + i * 1.3);
        return "radial-gradient(ellipse " + (22 + 12 * scale).toFixed(1) + "% " + (60 + 30 * scale).toFixed(1) +
          "% at " + x.toFixed(2) + "% " + y.toFixed(2) + "%, " + color + " 0%, transparent 100%)";
      });
      var image = blobs.join(", ") + ", linear-gradient(" + angle + "deg, " + palette.join(", ") + ")";
      root.style.setProperty("--gt-gradient", image);
    }

    function tick(now) {
      raf = 0;
      if (!alive) return;
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (!reduce) state.time += dt;
      paint();
      if (state.visible && !reduce) raf = requestAnimationFrame(tick);
    }

    function wake() {
      if (raf || !alive || !state.visible || reduce) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }

    var observer = new IntersectionObserver(function (entries) {
      state.visible = entries[0].isIntersecting;
      if (state.visible) wake();
    });
    observer.observe(root);
    paint();
    wake();

    return {
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        observer.disconnect();
      }
    };
  }

  // Section headings: colours from the site palette (frost white, mint, steel blue)
  var CONFIG = {
    colors: ["#EAF1F8", "#E0F2E5", "#8FA3B8"],
    animationSpeed: 8,
    variant: "flow",
    angle: 90,
    scale: 3,
    yoyo: true,
    glow: 0.4
  };
  document.querySelectorAll("[data-gradient-text]").forEach(function (el) {
    mountGradientText(el, CONFIG);
  });
})();
