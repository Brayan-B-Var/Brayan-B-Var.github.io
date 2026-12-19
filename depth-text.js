/* DepthText (React Bits, JS-CSS variant), ported to plain JavaScript.
   Layered extruded type with parallax that shifts against the pointer.
   Used on the section headings: white face, black depth. */
(function () {
  var MAX_LAYERS = 64, INTRO_MS = 1200, PUSH_STIFFNESS = 260, PUSH_DAMPING = 17, PRESS_EXTRA = 0.25, FLOAT_EASE = 0.7;

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

  function getLayerColor(face, depth, index, total) {
    var progress = total <= 1 ? 1 : index / total;
    var eased = progress * progress;
    var faceMix = Math.round((1 - eased) * 72 + 4);
    return "color-mix(in srgb, color-mix(in srgb, " + face + " " + faceMix + "%, " + depth + ") 92%, black)";
  }

  function getTransform(rotateX, rotateY, lift, roll, sink) {
    var parts = [];
    if (lift) parts.push("translateY(" + lift.toFixed(2) + "px)");
    if (roll) parts.push("rotateZ(" + roll.toFixed(3) + "deg)");
    parts.push("rotateX(" + rotateX.toFixed(3) + "deg) rotateY(" + rotateY.toFixed(3) + "deg)");
    if (sink) parts.push("translateZ(" + (-sink).toFixed(2) + "px)");
    return parts.join(" ");
  }

  function mountDepthText(host, opts) {
    var text = host.textContent.trim();
    var layers = clamp(Math.round(opts.layers), 2, MAX_LAYERS);
    var depth = clamp(opts.depth, 0, 12);
    var tilt = clamp(opts.tilt, 0, 12);
    var smoothing = clamp(opts.smoothing, 0.02, 0.35);
    var perspective = clamp(opts.perspective, 300, 2000);
    var orbitSpeed = clamp(opts.orbitSpeed, 0, 2);
    var push = clamp(opts.hoverPush, 0, 1);
    var extent = layers * depth;
    var base = { x: -tilt * 0.32, y: tilt * 0.42 };
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    var canTrack = opts.pointerTracking && finePointer && !reduce;
    var listensHover = (push > 0 || opts.float) && !reduce;

    host.setAttribute("aria-label", text);
    host.textContent = "";
    var root = document.createElement("span");
    root.className = "depth-text" + (opts.outline ? " depth-text--outline" : "");
    root.setAttribute("aria-hidden", "false");
    root.style.setProperty("--depth-text-perspective", perspective + "px");
    root.style.setProperty("--depth-text-font-size", opts.fontSize);
    root.style.setProperty("--depth-text-font-weight", String(opts.fontWeight));
    root.style.setProperty("--depth-text-face-color", opts.faceColor);
    root.style.setProperty("--depth-text-shadow", opts.shadow && !opts.gradientDepth ? "0 0.18em 0.32em color-mix(in srgb, " + opts.depthColor + " 24%, rgba(0, 0, 0, 0.42))" : "none");
    root.style.setProperty("--depth-text-face-shadow", opts.shadow ? "0 0.035em 0.07em rgba(0, 0, 0, 0.28)" : "none");

    var stage = document.createElement("span");
    stage.className = "depth-text__stage";
    stage.style.transform = getTransform(base.x, base.y, 0, 0, 0);
    stage.style.setProperty("--depth-text-grow", opts.intro && !reduce ? "0" : "1");
    root.appendChild(stage);

    for (var k = 0; k < layers; k++) {
      var index = layers - k;
      var layer = document.createElement("span");
      layer.setAttribute("aria-hidden", "true");
      layer.className = "depth-text__layer" + (index === layers ? " depth-text__layer--back" : "");
      layer.style.color = getLayerColor(opts.faceColor, opts.depthColor, index, layers);
      layer.style.transform = "translateZ(calc(var(--depth-text-grow, 1) * " + (-index * depth).toFixed(2) + "px))";
      layer.textContent = text;
      stage.appendChild(layer);
    }
    var face = document.createElement("span");
    face.className = "depth-text__face";
    face.textContent = text;
    stage.appendChild(face);
    host.appendChild(root);

    var motion = { push: 0, velocity: 0, float: 0 };
    var current = { x: base.x, y: base.y };
    var target = { x: base.x, y: base.y };
    var intro = opts.intro && !reduce ? 0 : 1;
    var frameId = 0, visible = true, activePointer = false, hovered = false, pressed = false;
    var lastTime = 0, size = root.offsetHeight, startTime = performance.now(), alive = true;

    function sinkAmount() { return clamp(motion.push, -0.25, 1); }

    function applyGrow() {
      var grow = intro >= 1 ? 1 : 1 - Math.pow(1 - intro, 3);
      var value = grow * (1 - sinkAmount());
      stage.style.setProperty("--depth-text-grow", value === 1 ? "1" : value.toFixed(4));
    }

    function applyTransform(now) {
      var time = ((now || performance.now()) - startTime) / 1000;
      var drift = motion.float;
      stage.style.transform = getTransform(
        current.x + (drift ? Math.cos(time * 1.19) * 2 * drift : 0),
        current.y + (drift ? Math.sin(time * 0.86 + 2.1) * 4 * drift : 0),
        drift ? Math.sin(time * 1.43) * size * 0.045 * drift : 0,
        drift ? Math.sin(time * 1.03 + 0.8) * 1.6 * drift : 0,
        sinkAmount() * extent
      );
    }

    function tick(now) {
      frameId = 0;
      if (!alive) return;
      var delta = lastTime ? Math.min(now - lastTime, 50) : 16;
      lastTime = now;
      if (intro < 1) intro = Math.min(1, intro + delta / INTRO_MS);

      if ((!canTrack || !activePointer) && opts.autoOrbit) {
        var orbit = ((now - startTime) / 1000) * orbitSpeed * Math.PI * 2;
        var fallback = canTrack ? 0.18 : 0.55;
        target.x = base.x + Math.sin(orbit) * tilt * fallback;
        target.y = base.y + Math.cos(orbit * 0.85) * tilt * fallback;
      }
      current.x += (target.x - current.x) * smoothing;
      current.y += (target.y - current.y) * smoothing;

      var pushGoal = push > 0 && (hovered || pressed) ? Math.min(1, push + (pressed ? PRESS_EXTRA : 0)) : 0;
      var remaining = delta / 1000;
      while (remaining > 0) {
        var step = Math.min(remaining, 1 / 120);
        motion.velocity += (PUSH_STIFFNESS * (pushGoal - motion.push) - PUSH_DAMPING * motion.velocity) * step;
        motion.push += motion.velocity * step;
        remaining -= step;
      }
      var springIdle = Math.abs(pushGoal - motion.push) < 0.0005 && Math.abs(motion.velocity) < 0.002;
      if (springIdle) { motion.push = pushGoal; motion.velocity = 0; }

      var floatGoal = opts.float && !hovered && !pressed ? 1 : 0;
      motion.float += (floatGoal - motion.float) * (1 - Math.exp(-delta / 1000 / FLOAT_EASE));
      if (Math.abs(floatGoal - motion.float) < 0.001) motion.float = floatGoal;

      applyGrow();
      applyTransform(now);

      var settled = Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001;
      if (!opts.autoOrbit && !motion.float && settled && springIdle && intro >= 1) return;
      frameId = requestAnimationFrame(tick);
    }

    function start() {
      if (frameId || !visible || !alive) return;
      lastTime = 0;
      frameId = requestAnimationFrame(tick);
    }

    function onPointerMove(event) {
      var rect = root.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      activePointer = true;
      var x = clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.8), -1, 1);
      var y = clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.8), -1, 1);
      target.x = base.x - y * tilt;
      target.y = base.y + x * tilt;
      start();
    }
    function onPointerLeave() {
      activePointer = false;
      target.x = base.x; target.y = base.y;
      start();
    }
    function onPointerOut(event) { if (!event.relatedTarget) onPointerLeave(); }
    function isHoverPointer(event) { return event.pointerType === "mouse" || event.pointerType === "pen"; }
    function onEnter(event) { if (isHoverPointer(event)) { hovered = true; start(); } }
    function onLeave() { hovered = false; pressed = false; start(); }
    function onDown() { pressed = true; start(); }
    function onUp(event) { pressed = false; if (!isHoverPointer(event)) hovered = false; start(); }

    if (canTrack) {
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerout", onPointerOut);
      window.addEventListener("blur", onPointerLeave);
    }
    if (listensHover) {
      root.addEventListener("pointerenter", onEnter);
      root.addEventListener("pointerleave", onLeave);
      root.addEventListener("pointerdown", onDown);
      root.addEventListener("pointerup", onUp);
      root.addEventListener("pointercancel", onLeave);
    }
    var observer = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) start(); else if (frameId) { cancelAnimationFrame(frameId); frameId = 0; }
    });
    observer.observe(root);
    var resizeObserver = new ResizeObserver(function () { size = root.offsetHeight; });
    resizeObserver.observe(root);

    applyGrow();
    applyTransform();
    start();
  }

  // Section headings: white face, black depth
  var CONFIG = {
    layers: 34, depth: 2.4, depthColor: "#000000", faceColor: "#ffffff", gradientDepth: false,
    hoverPush: 0.5, float: false, tilt: 7.5, pointerTracking: true, smoothing: 0.14, perspective: 900,
    autoOrbit: true, orbitSpeed: 0.35, fontWeight: 900, shadow: true, outline: false, intro: true
  };
  document.querySelectorAll("[data-depth-text]").forEach(function (el) {
    var size = window.getComputedStyle(el).fontSize;
    var options = Object.assign({}, CONFIG, { fontSize: size });
    mountDepthText(el, options);
  });
})();
