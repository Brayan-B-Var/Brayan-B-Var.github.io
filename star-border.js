/* StarBorder (React Bits, JS-CSS variant), ported to plain JavaScript.
   A twinkling star travels the outline of a button, trailing light and stardust.
   Used on the Download resume button. */
(function () {
  var THEMES = {
    dark: { surface: "#0c0c0f", text: "#fafafa", track: "rgba(255, 255, 255, 0.1)", light: "#ffffff" },
    light: { surface: "#ffffff", text: "#18181b", track: "rgba(24, 24, 27, 0.12)", light: "#18181b" }
  };
  var HOVERS = ["lap", "brighten", "reveal", "none"];
  var BLEED = 48, LAP = 0.9, TAU = Math.PI * 2, WHITE = [255, 255, 255];

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function wrap(v, total) { return ((v % total) + total) % total; }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return "rgba(" + Math.round(c[0]) + ", " + Math.round(c[1]) + ", " + Math.round(c[2]) + ", " + clamp(a, 0, 1).toFixed(3) + ")"; }

  var colorContext = null;
  function toRgb(color) {
    colorContext = colorContext || document.createElement("canvas").getContext("2d");
    if (!colorContext) return WHITE;
    colorContext.fillStyle = "#000000";
    colorContext.fillStyle = color;
    var value = String(colorContext.fillStyle);
    if (value.charAt(0) === "#") {
      var hex = parseInt(value.slice(1, 7), 16);
      return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    }
    var parts = (value.match(/[\d.]+/g) || []).map(Number);
    return parts.length >= 3 ? [parts[0], parts[1], parts[2]] : WHITE;
  }

  function outline(width, height, radius) {
    var r = Math.max(0, Math.min(radius, width / 2, height / 2));
    var arc = (Math.PI * r) / 2;
    var across = Math.max(0, width - 2 * r), down = Math.max(0, height - 2 * r);
    var segments = [
      { length: across, x: r, y: 0, dx: 1, dy: 0, angle: null },
      { length: arc, x: width - r, y: r, dx: 0, dy: 0, angle: -Math.PI / 2 },
      { length: down, x: width, y: r, dx: 0, dy: 1, angle: null },
      { length: arc, x: width - r, y: height - r, dx: 0, dy: 0, angle: 0 },
      { length: across, x: width - r, y: height, dx: -1, dy: 0, angle: null },
      { length: arc, x: r, y: height - r, dx: 0, dy: 0, angle: Math.PI / 2 },
      { length: down, x: 0, y: height - r, dx: 0, dy: -1, angle: null },
      { length: arc, x: r, y: r, dx: 0, dy: 0, angle: Math.PI }
    ];
    var total = 0;
    segments.forEach(function (sg) { total += sg.length; });
    return { r: r, segments: segments, total: Math.max(1, total) };
  }

  function pointAt(shape, distance, point) {
    var s = wrap(distance, shape.total);
    for (var i = 0; i < shape.segments.length; i++) {
      var sg = shape.segments[i];
      if (sg.length > 0 && s <= sg.length) {
        if (sg.angle === null) {
          point.x = sg.x + sg.dx * s;
          point.y = sg.y + sg.dy * s;
          point.nx = sg.dy;
          point.ny = -sg.dx;
        } else {
          var angle = sg.angle + s / shape.r;
          point.nx = Math.cos(angle);
          point.ny = Math.sin(angle);
          point.x = sg.x + point.nx * shape.r;
          point.y = sg.y + point.ny * shape.r;
        }
        return point;
      }
      s -= sg.length;
    }
    return point;
  }

  function project(shape, px, py) {
    var best = Infinity, found = 0, offset = 0;
    shape.segments.forEach(function (sg) {
      if (sg.length > 0) {
        var s = 0, x = 0, y = 0;
        if (sg.angle === null) {
          s = clamp((px - sg.x) * sg.dx + (py - sg.y) * sg.dy, 0, sg.length);
          x = sg.x + sg.dx * s;
          y = sg.y + sg.dy * s;
        } else {
          var angle = wrap(Math.atan2(py - sg.y, px - sg.x) - sg.angle, TAU);
          if (angle > Math.PI / 2) angle = angle > Math.PI * 1.25 ? 0 : Math.PI / 2;
          s = angle * shape.r;
          x = sg.x + Math.cos(sg.angle + angle) * shape.r;
          y = sg.y + Math.sin(sg.angle + angle) * shape.r;
        }
        var d = (px - x) * (px - x) + (py - y) * (py - y);
        if (d < best) { best = d; found = offset + s; }
      }
      offset += sg.length;
    });
    return found;
  }

  function mountStarBorder(root, options) {
    var s = {
      light: options.theme === "light",
      color: options.color || THEMES[options.theme === "light" ? "light" : "dark"].light,
      trailColor: options.trailColor || options.color || THEMES[options.theme === "light" ? "light" : "dark"].light,
      duration: Math.max(0.3, options.duration ?? 4),
      thickness: Math.max(0.5, options.thickness ?? 1),
      radius: Math.max(0, options.radius ?? 12),
      trailLength: clamp(options.trailLength ?? 0.3, 0, 1),
      stars: clamp(Math.round(options.stars ?? 1), 1, 6),
      glow: clamp(options.glow ?? 0.6, 0, 1),
      sparkle: !!options.sparkle,
      direction: options.direction === "counterclockwise" ? -1 : 1,
      hover: HOVERS.indexOf(options.hover) >= 0 ? options.hover : "lap",
      clickPulse: options.clickPulse !== false
    };
    var palette = THEMES[options.theme === "light" ? "light" : "dark"];

    // Component structure: CSS variables, the light canvas, then the label
    root.classList.add("star-border");
    root.style.setProperty("--star-border-radius", s.radius + "px");
    root.style.setProperty("--star-border-thickness", s.thickness + "px");
    root.style.setProperty("--star-border-surface", options.backgroundColor || palette.surface);
    root.style.setProperty("--star-border-text", options.textColor || palette.text);
    root.style.setProperty("--star-border-track", options.borderColor || palette.track);
    if (root.tagName === "BUTTON" && !root.getAttribute("type")) root.setAttribute("type", "button");

    var canvas = document.createElement("canvas");
    canvas.className = "star-border__light";
    canvas.setAttribute("aria-hidden", "true");
    root.insertBefore(canvas, root.firstChild);
    var ctx = canvas.getContext("2d");
    if (!ctx) { canvas.remove(); return { destroy: function () {} }; }

    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var point = { x: 0, y: 0, nx: 0, ny: -1 };
    var state = {
      width: 0, height: 0, dpr: 1, phase: 0, velocity: 0, motion: 0, lap: -1, time: 0,
      reveal: 0, boost: 0, flash: 0, emit: 0, hovered: false, focused: false, visible: true
    };
    var pulses = [], dust = [];
    var colors = { head: WHITE, tail: WHITE };
    var raf = 0, last = performance.now(), alive = true, resizePending = false;

    function applyMeasure() {
      state.width = root.offsetWidth;
      state.height = root.offsetHeight;
      state.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round((state.width + BLEED * 2) * state.dpr));
      canvas.height = Math.max(1, Math.round((state.height + BLEED * 2) * state.dpr));
    }

    function shapeNow() {
      return outline(Math.max(1, state.width - s.thickness), Math.max(1, state.height - s.thickness), s.radius - s.thickness / 2);
    }

    function stroke(x1, y1, x2, y2, width, style) {
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    function drawTrail(shape, head, length, sign, intensity, tip) {
      if (length < 0.5 || intensity <= 0) return;
      var steps = clamp(Math.ceil(length / 2), 2, 90);
      pointAt(shape, head, point);
      var px = point.x, py = point.y;
      for (var i = 1; i <= steps; i++) {
        pointAt(shape, head - sign * length * (i / steps), point);
        var u = 1 - (i - 0.5) / steps;
        var fade = u * u * intensity;
        var tone = mix(colors.tail, colors.head, u);
        if (!s.light) tone = mix(tone, WHITE, Math.pow(u, 6) * 0.65);
        ctx.lineCap = tip !== false && i === 1 ? "round" : "butt";
        stroke(px, py, point.x, point.y, 2 + 6 * s.glow, rgba(tone, fade * (s.light ? 0.1 : 0.2) * s.glow));
        stroke(px, py, point.x, point.y, s.thickness, rgba(tone, fade));
        px = point.x; py = point.y;
      }
    }

    function drawHead(x, y, intensity, twinkle) {
      if (intensity <= 0) return;
      var tone = colors.head;
      var reach = (12 + 40 * s.glow) * (s.light ? 0.6 : 1);
      var bloom = ctx.createRadialGradient(x, y, 0, x, y, reach);
      var strength = (s.light ? 0.08 : 0.4) * s.glow * intensity;
      bloom.addColorStop(0, rgba(tone, strength));
      bloom.addColorStop(0.2, rgba(tone, strength * 0.4));
      bloom.addColorStop(0.5, rgba(tone, strength * 0.1));
      bloom.addColorStop(1, rgba(tone, 0));
      ctx.fillStyle = bloom;
      ctx.fillRect(x - reach, y - reach, reach * 2, reach * 2);
      if (!s.sparkle) return;
      var size = (1 + s.thickness * 0.6) * (s.light ? 0.85 : 1);
      var core = ctx.createRadialGradient(x, y, 0, x, y, size * 2.2);
      core.addColorStop(0, rgba(s.light ? tone : WHITE, intensity));
      core.addColorStop(s.light ? 0.3 : 0.4, rgba(s.light ? tone : mix(tone, WHITE, 0.5), intensity * 0.9));
      core.addColorStop(s.light ? 0.55 : 1, rgba(tone, s.light ? intensity * 0.12 : 0));
      core.addColorStop(1, rgba(tone, 0));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(x, y, size * 2.2, 0, TAU);
      ctx.fill();
      var spike = (3 + 4 * s.glow + s.thickness * 1.5) * twinkle;
      var center = s.light ? tone : WHITE;
      var horizontal = ctx.createLinearGradient(x - spike, y, x + spike, y);
      horizontal.addColorStop(0, rgba(tone, 0));
      horizontal.addColorStop(0.5, rgba(center, intensity * 0.95));
      horizontal.addColorStop(1, rgba(tone, 0));
      stroke(x - spike, y, x + spike, y, s.light ? 0.75 : 1, horizontal);
      var vertical = ctx.createLinearGradient(x, y - spike, x, y + spike);
      vertical.addColorStop(0, rgba(tone, 0));
      vertical.addColorStop(0.5, rgba(center, intensity * 0.95));
      vertical.addColorStop(1, rgba(tone, 0));
      stroke(x, y - spike, x, y + spike, s.light ? 0.75 : 1, vertical);
    }

    function spawnDust(x, y, nx, ny, speed) {
      if (dust.length > 48) return;
      var push = 3 + Math.random() * 10;
      var drift = (Math.random() - 0.5) * 8;
      dust.push({
        x: x + nx * (Math.random() * 3 - 1), y: y + ny * (Math.random() * 3 - 1),
        vx: nx * push - ny * drift - speed * -ny * 0.04, vy: ny * push + nx * drift - speed * nx * 0.04,
        age: 0, life: 0.35 + Math.random() * 0.5, size: 0.45 + Math.random() * 0.7, seed: Math.random() * TAU
      });
    }

    function draw(shape) {
      var boost = state.boost;
      var glow = boost > 0.001 ? Math.min(1.5, s.glow + 0.4 * boost) : s.glow;
      var g = { light: s.light, thickness: s.thickness, glow: glow, sparkle: s.sparkle, stars: s.stars, duration: s.duration, trailLength: s.trailLength };
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (state.width < 2 || state.height < 2) return;
      var offset = (BLEED + g.thickness / 2) * state.dpr;
      ctx.setTransform(state.dpr, 0, 0, state.dpr, offset, offset);
      ctx.globalCompositeOperation = g.light ? "source-over" : "lighter";
      ctx.lineCap = "butt";

      var total = shape.total;
      var spacing = total / g.stars;
      var speed = Math.abs(state.motion);
      var sign = state.motion >= 0 ? 1 : -1;
      var span = g.trailLength * g.duration;
      var length = Math.min(speed * span, spacing * 0.92, total * 0.6);
      var intensity = state.reveal * (1 + 0.4 * boost + 0.6 * state.flash);

      var ring = state.flash * (g.light ? 0.18 : 0.32) + boost * state.reveal * (g.light ? 0.07 : 0.12);
      if (ring > 0.005) {
        ctx.lineWidth = g.thickness + 2 * g.glow;
        ctx.strokeStyle = rgba(colors.head, ring);
        ctx.beginPath();
        ctx.rect(0, 0, Math.max(1, state.width - g.thickness), Math.max(1, state.height - g.thickness));
        ctx.stroke();
      }

      var still = clamp(1 - speed / Math.max(1, (total / g.duration) * 0.6), 0, 1) * Math.min(1, intensity);
      var rest = (10 + 14 * g.glow + g.thickness * 2) * still;
      for (var i = 0; i < g.stars; i++) {
        var head = state.phase + i * spacing;
        drawTrail(shape, head, length, sign, Math.min(1, intensity), true);
        if (still > 0.01) {
          drawTrail(shape, head, rest, 1, still, false);
          drawTrail(shape, head, rest, -1, still, false);
        }
      }

      pulses.forEach(function (pulse) {
        var progress = pulse.age / 0.65;
        var fade = Math.pow(1 - progress, 2);
        var travel = (total / 2) * (1 - Math.pow(1 - Math.min(1, pulse.age / 0.5), 2));
        var tail = Math.min(travel, total * 0.16);
        [1, -1].forEach(function (way) {
          var front = pulse.origin + way * travel;
          drawTrail(shape, front, tail, way, fade, true);
          pointAt(shape, front, point);
          drawHead(point.x, point.y, fade * 0.8, 0.8);
        });
      });

      for (var k = 0; k < g.stars; k++) {
        pointAt(shape, state.phase + k * spacing, point);
        var twinkle = 0.82 + 0.18 * Math.sin(state.time * 6.1 + k * 2.3) * Math.sin(state.time * 2.7 + k);
        drawHead(point.x, point.y, Math.min(1.3, intensity), twinkle);
      }

      dust.forEach(function (mote) {
        var left = 1 - mote.age / mote.life;
        var shimmer = 0.45 + 0.55 * Math.sin(state.time * 20 + mote.seed);
        var alpha = left * shimmer * state.reveal * (g.light ? 0.35 : 0.9);
        if (alpha <= 0.01) return;
        ctx.fillStyle = rgba(g.light ? colors.head : mix(colors.tail, WHITE, 0.6), alpha);
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.size * (0.6 + 0.4 * left), 0, TAU);
        ctx.fill();
      });
    }

    function frame(now) {
      raf = 0;
      if (resizePending) { resizePending = false; applyMeasure(); }
      if (!alive) return;
      var dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      state.time += dt;
      colors.head = toRgb(s.color);
      colors.tail = toRgb(s.trailColor);

      var shape = shapeNow();
      var total = shape.total;
      var spacing = total / s.stars;
      var engaged = state.hovered || state.focused;
      var cruise = reduce ? 0 : (s.direction * total) / s.duration;

      var revealTarget = s.hover === "reveal" && !engaged ? 0 : 1;
      state.reveal += (revealTarget - state.reveal) * (1 - Math.exp(-dt / (revealTarget > state.reveal ? 0.16 : 0.45)));
      var boostTarget = s.hover === "brighten" && engaged ? 1 : 0;
      state.boost += (boostTarget - state.boost) * (1 - Math.exp(-dt / (boostTarget > state.boost ? 0.18 : 0.5)));
      state.flash *= Math.exp(-dt / 0.22);

      state.velocity += (cruise - state.velocity) * (1 - Math.exp(-dt / 0.45));
      var extra = 0;
      if (state.lap >= 0) {
        var before = ease(Math.min(1, state.lap / LAP));
        state.lap += dt;
        extra = (ease(Math.min(1, state.lap / LAP)) - before) * total * s.direction;
        if (state.lap >= LAP) state.lap = -1;
      }
      state.motion = state.velocity + extra / dt;
      state.phase = wrap(state.phase + state.velocity * dt + extra, total);

      var pace = Math.abs(state.motion) / Math.max(1, Math.abs(total / s.duration));
      if (s.sparkle && !reduce && state.reveal > 0.05) {
        state.emit += dt * (2 + 6 * Math.min(2, pace)) * s.stars;
        while (state.emit > 1) {
          state.emit -= 1;
          pointAt(shape, state.phase + Math.floor(Math.random() * s.stars) * spacing, point);
          spawnDust(point.x, point.y, point.nx, point.ny, state.motion);
        }
      }
      for (var i = dust.length - 1; i >= 0; i--) {
        var mote = dust[i];
        mote.age += dt;
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt;
        mote.vx *= Math.exp(-dt * 2.2);
        mote.vy *= Math.exp(-dt * 2.2);
        if (mote.age >= mote.life) dust.splice(i, 1);
      }
      for (var p = pulses.length - 1; p >= 0; p--) {
        pulses[p].age += dt;
        if (pulses[p].age >= 0.65) pulses.splice(p, 1);
      }

      draw(shape);

      var settling = Math.abs(revealTarget - state.reveal) > 0.002 || Math.abs(boostTarget - state.boost) > 0.002 ||
        state.flash > 0.01 || pulses.length > 0 || dust.length > 0;
      var moving = Math.abs(state.motion) > 0.05 || cruise !== 0 || state.lap >= 0;
      var showing = state.reveal > 0.002 || revealTarget > 0;
      if (state.visible && (settling || (moving && showing) || state.hovered)) raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (raf || !alive || !state.visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function local(event) {
      var rect = root.getBoundingClientRect();
      var scaleX = rect.width ? state.width / rect.width : 1;
      var scaleY = rect.height ? state.height / rect.height : 1;
      return [(event.clientX - rect.left) * scaleX, (event.clientY - rect.top) * scaleY];
    }

    function onEnter(event) {
      var xy = local(event);
      state.hovered = true;
      if (s.hover === "reveal" && state.reveal < 0.15) {
        state.phase = project(shapeNow(), xy[0] - s.thickness / 2, xy[1] - s.thickness / 2);
        state.velocity = 0;
      }
      if (s.hover === "lap" && state.lap < 0 && !reduce) state.lap = 0;
      wake();
    }
    function onLeave() { state.hovered = false; wake(); }
    function pulse(origin) {
      if (!s.clickPulse) return;
      pulses.push({ origin: origin, age: 0 });
      if (pulses.length > 4) pulses.shift();
      state.flash = 1;
      wake();
    }
    function onDown(event) {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      var xy = local(event);
      pulse(project(shapeNow(), xy[0] - s.thickness / 2, xy[1] - s.thickness / 2));
    }
    function onClick(event) { if (event.detail === 0) pulse(state.phase); }
    function onFocus() {
      state.focused = root.matches(":focus-visible");
      if (state.focused && s.hover === "lap" && state.lap < 0 && !reduce) state.lap = 0;
      wake();
    }
    function onBlur() { state.focused = false; wake(); }

    var resizeObserver = new ResizeObserver(function () { resizePending = true; wake(); });
    resizeObserver.observe(root);
    var visibility = new IntersectionObserver(function (entries) {
      state.visible = entries.some(function (en) { return en.isIntersecting; });
      if (state.visible) wake();
    });
    visibility.observe(root);
    root.addEventListener("pointerenter", onEnter);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("click", onClick);
    root.addEventListener("focus", onFocus);
    root.addEventListener("blur", onBlur);
    resizePending = true;
    wake();

    return {
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        visibility.disconnect();
        root.removeEventListener("pointerenter", onEnter);
        root.removeEventListener("pointerleave", onLeave);
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("click", onClick);
        root.removeEventListener("focus", onFocus);
        root.removeEventListener("blur", onBlur);
        canvas.remove();
      }
    };
  }

  // Configuration from the request, on the Download resume button (sparkle / stardust settings)
  var CONFIG = {
    color: "#ffffff", trailColor: "#ffffff", duration: 6, direction: "clockwise",
    stars: 1, trailLength: 0.3, thickness: 1, radius: 12, glow: 0.7,
    hover: "lap", sparkle: true, clickPulse: true, theme: "dark"
  };
  document.querySelectorAll("[data-star-border]").forEach(function (el) {
    mountStarBorder(el, CONFIG);
  });
})();
