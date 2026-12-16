/* SpecularButton (React Bits, JS-CSS variant), ported to plain JavaScript.
   A WebGL2 highlight traces the button's edge and glides toward the cursor. */
(function () {
  "use strict";

  var PAD = 24, TAU = Math.PI * 2;

  var VERTEX = "#version 300 es\n" +
    "in vec2 aPosition;\n" +
    "void main() {\n" +
    "  gl_Position = vec4(aPosition, 0.0, 1.0);\n" +
    "}";

  var FRAGMENT = "#version 300 es\n" +
    "precision highp float;\n" +
    "uniform vec2 uCenter;\nuniform vec2 uHalf;\nuniform float uRadius;\nuniform float uPx;\nuniform float uSpot;\n" +
    "uniform vec2 uEntry;\nuniform vec3 uLineColor;\nuniform vec3 uBaseColor;\nuniform float uIntensity;\n" +
    "uniform vec2 uWindow;\nuniform float uThickness;\nuniform float uGlow;\nout vec4 outColor;\n" +
    "float roundedBox(vec2 p, vec2 b, float r) {\n" +
    "  vec2 q = abs(p) - b + r;\n" +
    "  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;\n" +
    "}\n" +
    "float loopPosition(vec2 p, vec2 b, float r) {\n" +
    "  vec2 inner = b - r;\n" +
    "  float arc = 1.5707963 * r;\n" +
    "  float quarter = inner.x + inner.y + arc;\n" +
    "  vec2 a = abs(p);\n" +
    "  vec2 q = a - inner;\n" +
    "  float s = q.x > 0.0 && q.y > 0.0\n" +
    "    ? inner.y + atan(q.y, q.x) * r\n" +
    "    : (q.x > q.y ? min(a.y, inner.y) : inner.y + arc + inner.x - min(a.x, inner.x));\n" +
    "  if (p.x < 0.0) s = p.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s;\n" +
    "  else if (p.y < 0.0) s = 4.0 * quarter - s;\n" +
    "  return s / max(4.0 * quarter, 0.0001);\n" +
    "}\n" +
    "float lobe(float position, float center) {\n" +
    "  float gap = abs(fract(position - center + 0.5) - 0.5);\n" +
    "  return 1.0 - smoothstep(uWindow.x, uWindow.x + uWindow.y, gap);\n" +
    "}\n" +
    "void main() {\n" +
    "  vec2 p = gl_FragCoord.xy - uCenter;\n" +
    "  float d = roundedBox(p, uHalf, uRadius);\n" +
    "  float position = loopPosition(p, uHalf, uRadius);\n" +
    "  float key = lobe(position, uSpot);\n" +
    "  float back = lobe(position, uSpot + 0.5);\n" +
    "  float streak = key + back * 0.45;\n" +
    "  float width = max(uThickness * uPx * mix(1.0, max(key, back), 0.6), 0.35);\n" +
    "  float band = smoothstep(-width - 0.6, -width + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));\n" +
    "  float hair = smoothstep(-uPx - 0.6, -uPx + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));\n" +
    "  float inside = 1.0 - smoothstep(-0.6, 0.6, d);\n" +
    "  vec2 pool = (p - uEntry) / (uHalf.y * vec2(1.6, 1.1));\n" +
    "  float glow = streak * 0.2 * exp(-abs(d + width * 0.5) / (5.0 * uPx)) + inside * 0.08 * exp(-dot(pool, pool));\n" +
    "  float light = clamp((band * streak + glow * uGlow) * uIntensity, 0.0, 1.0);\n" +
    "  vec4 base = vec4(uBaseColor, 1.0) * hair * 0.6;\n" +
    "  outColor = vec4(uLineColor, 1.0) * light + base * (1.0 - light);\n" +
    "}";

  var UNIFORMS = ["uCenter", "uHalf", "uRadius", "uPx", "uSpot", "uEntry", "uLineColor",
    "uBaseColor", "uIntensity", "uWindow", "uThickness", "uGlow"];

  var clamp = function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); };
  var wrap = function (v) { return v - Math.floor(v); };

  function loopPosition(x, y, halfX, halfY, r) {
    var innerX = halfX - r, innerY = halfY - r;
    var arc = (Math.PI / 2) * r;
    var quarter = innerX + innerY + arc;
    var ax = Math.abs(x), ay = Math.abs(y);
    var qx = ax - innerX, qy = ay - innerY;
    var s;
    if (qx > 0 && qy > 0) s = innerY + Math.atan2(qy, qx) * r;
    else if (qx > qy) s = Math.min(ay, innerY);
    else s = innerY + arc + innerX - Math.min(ax, innerX);
    if (x < 0) s = y >= 0 ? 2 * quarter - s : 2 * quarter + s;
    else if (y < 0) s = 4 * quarter - s;
    return wrap(s / Math.max(4 * quarter, 0.0001));
  }

  function rimPoint(position, halfX, halfY, r) {
    var innerX = halfX - r, innerY = halfY - r;
    var arc = (Math.PI / 2) * r;
    var quarter = innerX + innerY + arc;
    var s = wrap(position) * 4 * quarter;
    var signX = 1, signY = 1;
    if (s > 3 * quarter) { s = 4 * quarter - s; signY = -1; }
    else if (s > 2 * quarter) { s -= 2 * quarter; signX = -1; signY = -1; }
    else if (s > quarter) { s = 2 * quarter - s; signX = -1; }
    var x = innerX - (s - innerY - arc), y = halfY;
    if (s <= innerY) { x = halfX; y = s; }
    else if (s <= innerY + arc) {
      var angle = (s - innerY) / Math.max(r, 0.0001);
      x = innerX + Math.cos(angle) * r;
      y = innerY + Math.sin(angle) * r;
    }
    return [x * signX, y * signY];
  }

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  }

  function link(gl) {
    var vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    var fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    var program = gl.createProgram();
    if (!vertex || !fragment || !program) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, "aPosition");
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
    gl.deleteProgram(program);
    return null;
  }

  function mountSpecularButton(button, options) {
    var o = Object.assign({
      size: "lg", radius: 18, tint: "#ffffff", tintOpacity: 0.04, blur: 0,
      textColor: "#f5f5f5", lineColor: "#ffffff", baseColor: "#525252",
      intensity: 1, idleIntensity: 0.35, shineSize: 10, shineFade: 34,
      thickness: 1.2, glow: 1, speed: 0.35, followMouse: true, proximity: 250,
      autoAnimate: false, disabled: false
    }, options || {});

    // Build the same structure the React component renders: a highlight canvas and a label
    button.classList.add("specular-button", "specular-button--" + o.size);
    button.style.setProperty("--sb-radius", Math.max(0, o.radius) + "px");
    button.style.setProperty("--sb-tint", o.tint);
    button.style.setProperty("--sb-tint-opacity", String(o.tintOpacity));
    button.style.setProperty("--sb-blur", o.blur + "px");
    button.style.setProperty("--sb-text-color", o.textColor);
    if (o.disabled) button.disabled = true;

    var canvas = document.createElement("canvas");
    canvas.className = "specular-button__light";
    canvas.setAttribute("aria-hidden", "true");
    var label = document.createElement("span");
    label.className = "specular-button__label";
    while (button.firstChild) label.appendChild(button.firstChild);
    button.appendChild(canvas);
    button.appendChild(label);

    var gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return null;                       // no WebGL2: the button still works, just without the light
    var program = link(gl);
    if (!program) return null;

    var uniforms = {};
    UNIFORMS.forEach(function (name) { uniforms[name] = gl.getUniformLocation(program, name); });
    var buffer = gl.createBuffer();
    var vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    var probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var colors = new Map();
    var view = { width: 1, height: 1, ratio: 1 };
    var pointer = { x: 0, y: 0, known: false };
    var state = { spot: 0, level: 0, press: 0, ready: false };
    var raf = 0, last = 0, visible = true;

    function toRgb(value) {
      if (colors.has(value)) return colors.get(value);
      var rgb = [1, 1, 1];
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = "#000000";
        probe.fillStyle = value;
        probe.fillRect(0, 0, 1, 1);
        var d = probe.getImageData(0, 0, 1, 1).data;
        rgb = [d[0] / 255, d[1] / 255, d[2] / 255];
      }
      colors.set(value, rgb);
      return rgb;
    }

    function cornerRadius() { return Math.min(o.radius, view.width / 2, view.height / 2); }

    function restSpot() {
      var r = cornerRadius();
      var inset = r * (1 - Math.SQRT1_2);
      return loopPosition(inset - view.width / 2, view.height / 2 - inset, view.width / 2, view.height / 2, r);
    }

    function aim() {
      if (!o.followMouse || o.disabled || !pointer.known) return null;
      var rect = button.getBoundingClientRect();
      var scale = rect.width / view.width || 1;
      var halfX = view.width / 2, halfY = view.height / 2;
      var x = (pointer.x - rect.left - rect.width / 2) / scale;
      var y = (rect.top + rect.height / 2 - pointer.y) / scale;
      var distance = Math.hypot(Math.max(Math.abs(x) - halfX, 0), Math.max(Math.abs(y) - halfY, 0));
      var t = clamp(1 - distance / o.proximity, 0, 1);
      var near = t * t * (3 - 2 * t);
      var nearest = loopPosition(x, y, halfX, halfY, cornerRadius());
      if (distance > 0) return { spot: nearest, near: near };
      var depth = clamp(Math.min(halfX - Math.abs(x), halfY - Math.abs(y)) / (halfY * 0.8), 0, 1);
      var sway = restSpot() - (x / halfX) * 0.06 - (y / halfY) * 0.02;
      var offset = sway - nearest - Math.round(sway - nearest);
      return { spot: wrap(nearest + offset * depth * depth * (3 - 2 * depth)), near: near };
    }

    function draw() {
      var width = view.width, height = view.height;
      var scaleX = canvas.width / (width + PAD * 2), scaleY = canvas.height / (height + PAD * 2);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform2f(uniforms.uCenter, (PAD + width / 2) * scaleX, (PAD + height / 2) * scaleY);
      gl.uniform2f(uniforms.uHalf, (width / 2) * scaleX, (height / 2) * scaleY);
      gl.uniform1f(uniforms.uRadius, Math.min(o.radius, width / 2, height / 2) * scaleX);
      gl.uniform1f(uniforms.uPx, view.ratio);
      var r = Math.min(o.radius, width / 2, height / 2);
      var rim = rimPoint(state.spot, width / 2, height / 2, r);
      var len = Math.max(Math.hypot(rim[0], rim[1]), 0.0001);
      var pull = 1 - Math.min(0.35 * (height / 2), len) / len;
      gl.uniform1f(uniforms.uSpot, state.spot);
      gl.uniform2f(uniforms.uEntry, rim[0] * pull * scaleX, rim[1] * pull * scaleY);
      gl.uniform3fv(uniforms.uLineColor, toRgb(o.lineColor));
      gl.uniform3fv(uniforms.uBaseColor, toRgb(o.baseColor));
      gl.uniform1f(uniforms.uIntensity, o.intensity * (state.level + state.press * 0.8));
      gl.uniform2f(uniforms.uWindow, o.shineSize / 360 + state.press * 0.06, o.shineFade / 360 + 0.0001);
      gl.uniform1f(uniforms.uThickness, o.thickness);
      gl.uniform1f(uniforms.uGlow, o.glow);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    }

    function frame(now) {
      raf = 0;
      if (!visible) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      var target = aim();
      var spinning = o.autoAnimate && !reduce;
      var steering = !!target && target.near > 0;
      if (!state.ready) {
        state.spot = restSpot();
        state.level = o.autoAnimate ? 1 : o.idleIntensity;
        state.ready = true;
      }
      var diff = 0;
      if (spinning && !steering) {
        state.spot = wrap(state.spot + (o.speed / TAU) * dt);
      } else {
        diff = (steering ? target.spot : restSpot()) - state.spot;
        diff -= Math.round(diff);
        state.spot = wrap(state.spot + diff * (1 - Math.exp(-dt * 8)));
      }
      var level = o.autoAnimate ? 1 : o.idleIntensity + (1 - o.idleIntensity) * (target ? target.near : 0);
      state.level += (level - state.level) * (1 - Math.exp(-dt * 7));
      state.press *= Math.exp(-dt * 5);
      draw();
      var settling = Math.abs(diff) > 0.0002 || Math.abs(level - state.level) > 0.001 || state.press > 0.002;
      if (settling || (spinning && !steering)) raf = requestAnimationFrame(frame);
      else last = 0;
    }

    function wake() { if (!raf && visible) raf = requestAnimationFrame(frame); }

    function measure() {
      view.width = Math.max(1, button.offsetWidth);
      view.height = Math.max(1, button.offsetHeight);
      view.ratio = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.max(1, Math.round((view.width + PAD * 2) * view.ratio));
      canvas.height = Math.max(1, Math.round((view.height + PAD * 2) * view.ratio));
      if (state.ready) draw();
      wake();
    }

    var onMove = function (e) { pointer.x = e.clientX; pointer.y = e.clientY; pointer.known = true; wake(); };
    var onDown = function (e) { pointer.x = e.clientX; pointer.y = e.clientY; pointer.known = true; if (!o.disabled) state.press = 1; wake(); };
    var onEnd = function (e) { if (e.pointerType === "mouse") return; pointer.known = false; wake(); };
    var onLeave = function () { pointer.known = false; wake(); };

    var resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(button);
    var intersection = new IntersectionObserver(function (entries) {
      visible = entries.some(function (en) { return en.isIntersecting; });
      if (visible) { last = 0; wake(); }
    });
    intersection.observe(button);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onEnd, { passive: true });
    window.addEventListener("pointercancel", onEnd, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    button.addEventListener("pointerdown", onDown);
    measure();

    return {
      destroy: function () {
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        intersection.disconnect();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onEnd);
        window.removeEventListener("pointercancel", onEnd);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        button.removeEventListener("pointerdown", onDown);
      }
    };
  }

  window.mountSpecularButton = mountSpecularButton;
})();

/* Configuration from the request, applied to the hero's Download resume button */
(function () {
  var CONFIG = {
    size: "lg", radius: 18, tint: "#ffffff", tintOpacity: 0.04,
    textColor: "#f5f5f5", lineColor: "#ffffff", baseColor: "#525252",
    intensity: 1, idleIntensity: 0.35, shineSize: 10, shineFade: 34,
    thickness: 1.2, glow: 1, followMouse: true, proximity: 250
  };
  document.querySelectorAll("[data-specular]").forEach(function (el) {
    window.mountSpecularButton(el, CONFIG);
  });
})();
