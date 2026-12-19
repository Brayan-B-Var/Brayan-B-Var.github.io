/* FluidGlass (React Bits JS-CSS variant), ported to plain JavaScript.
   A glass lens that refracts the headline under it, follows the cursor and
   drifts on its own when the pointer is away. This port uses a 2D lens
   (refraction, dispersion, rim light) rather than the full 3D ray-marched glass. */
(function () {
  var VERTEX = "#version 300 es\n" +
    "const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));\n" +
    "void main() { gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0); }";

  var FRAGMENT = "#version 300 es\n" +
    "precision highp float;\n" +
    "uniform sampler2D uText;\n" +
    "uniform vec2 uRes;\n" +
    "uniform vec2 uCenter;\n" +
    "uniform float uRadius;\n" +
    "uniform float uRefraction;\n" +
    "uniform float uDispersion;\n" +
    "uniform float uReflection;\n" +
    "out vec4 outColor;\n" +
    "void main() {\n" +
    "  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);\n" +
    "  vec2 d = p - uCenter;\n" +
    "  float r = length(d);\n" +
    "  vec2 dir = r > 0.0001 ? d / r : vec2(0.0);\n" +
    "  float inside = 1.0 - smoothstep(uRadius - 1.5, uRadius + 1.5, r);\n" +
    "  float t = clamp(r / uRadius, 0.0, 1.0);\n" +
    "  float bulge = (1.0 - t * t) * uRefraction;\n" +
    "  vec2 lensed = p - d * bulge * 0.42;\n" +
    "  float spread = uDispersion * 7.0 * (1.0 - t);\n" +
    "  float aR = texture(uText, (lensed + dir * spread) / uRes).a;\n" +
    "  float aG = texture(uText, lensed / uRes).a;\n" +
    "  float aB = texture(uText, (lensed - dir * spread) / uRes).a;\n" +
    "  float aBase = texture(uText, p / uRes).a;\n" +
    "  vec3 text = mix(vec3(aBase), vec3(aR, aG, aB), inside);\n" +
    "  float alpha = max(text.r, max(text.g, text.b));\n" +
    "  float rim = smoothstep(uRadius - 5.0, uRadius - 0.5, r) * (1.0 - smoothstep(uRadius - 0.5, uRadius + 1.5, r));\n" +
    "  float glint = pow(max(dot(normalize(vec2(-0.6, -0.8)), dir), 0.0), 6.0) * smoothstep(0.55, 0.95, t) * 0.5;\n" +
    "  float sheen = (rim * 0.55 + glint) * uReflection;\n" +
    "  vec3 rgb = text + vec3(sheen);\n" +
    "  float a = clamp(alpha + sheen * (1.0 - alpha), 0.0, 1.0);\n" +
    "  outColor = vec4(min(rgb, vec3(a)), a);\n" +
    "}";

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
  }

  function mountFluidGlass(container, opts) {
    var canvas = document.createElement("canvas");
    canvas.className = "fluid-glass__canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.classList.add("fluid-glass");
    container.setAttribute("data-interaction", opts.interaction);
    container.appendChild(canvas);

    var gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) { canvas.remove(); return { destroy: function () {} }; }
    var vs = compile(gl, gl.VERTEX_SHADER, VERTEX), fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    var program = gl.createProgram();
    if (!vs || !fs) { canvas.remove(); return { destroy: function () {} }; }
    gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.remove(); return { destroy: function () {} }; }
    var u = {};
    ["uText", "uRes", "uCenter", "uRadius", "uRefraction", "uDispersion", "uReflection"].forEach(function (n) {
      u[n] = gl.getUniformLocation(program, n);
    });
    var vao = gl.createVertexArray();
    var texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var textCanvas = document.createElement("canvas");
    var view = { w: 1, h: 1, ratio: 1 };
    var lens = { x: 0, y: 0, vx: 0, vy: 0, radius: opts.size / 2, ready: false };
    var pointer = { x: 0, y: 0, inside: false };
    var clock = 0, raf = 0, last = 0, visible = true, alive = true;

    // The headline, drawn once per size, in the site's font
    function drawText() {
      var family = getComputedStyle(container).fontFamily || "sans-serif";
      var lines = opts.text.split("\n");
      var W = canvas.width, H = canvas.height;
      textCanvas.width = W; textCanvas.height = H;
      var ctx = textCanvas.getContext("2d");
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 100px " + family;
      var widest = 1;
      lines.forEach(function (line) { widest = Math.max(widest, ctx.measureText(line).width); });
      var px = Math.min((W * 0.86 * 100) / widest, (H * 0.72) / (lines.length * 1.02));
      ctx.font = "800 " + px + "px " + family;
      var lineHeight = px * 1.02;
      var y = H / 2 - ((lines.length - 1) * lineHeight) / 2;
      lines.forEach(function (line) { ctx.fillText(line, W / 2, y); y += lineHeight; });
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
    }

    function resize() {
      var rect = container.getBoundingClientRect();
      var w = Math.max(1, rect.width), h = Math.max(1, rect.height);
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
      view.w = w; view.h = h; view.ratio = ratio;
      if (!lens.ready) { lens.x = w / 2; lens.y = h / 2; lens.ready = true; }
      drawText();
      wake();
    }

    function frame(now) {
      raf = 0;
      if (!alive || !visible) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      clock += dt;
      var inside = pointer.inside;
      var goalX, goalY;
      if (opts.interaction === "follow" && inside) { goalX = pointer.x; goalY = pointer.y; }
      else if (reduce) { goalX = view.w / 2; goalY = view.h / 2; }
      else {
        goalX = view.w / 2 + Math.sin(clock * 0.37) * view.w * 0.22;
        goalY = view.h / 2 + Math.sin(clock * 0.51 + 1.2) * view.h * 0.12;
      }
      var omega = 14, zeta = 0.9;
      lens.vx += (omega * omega * (goalX - lens.x) - 2 * zeta * omega * lens.vx) * dt;
      lens.vy += (omega * omega * (goalY - lens.y) - 2 * zeta * omega * lens.vy) * dt;
      lens.x += lens.vx * dt;
      lens.y += lens.vy * dt;

      var W = canvas.width, H = canvas.height, s = view.ratio;
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(u.uText, 0);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform2f(u.uCenter, lens.x * s, lens.y * s);
      gl.uniform1f(u.uRadius, lens.radius * s);
      gl.uniform1f(u.uRefraction, opts.refraction);
      gl.uniform1f(u.uDispersion, opts.dispersion);
      gl.uniform1f(u.uReflection, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (!raf && alive && visible) { last = 0; raf = requestAnimationFrame(frame); }
    }

    var onMove = function (e) {
      var rect = container.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      wake();
    };
    var onLeave = function () { pointer.inside = false; };
    var resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    var intersection = new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) wake();
    });
    intersection.observe(container);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    resize();

    return {
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        intersection.disconnect();
        window.removeEventListener("pointermove", onMove);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        canvas.remove();
      }
    };
  }

  // Contact: "LET'S CONNECT." through the lens, following the pointer
  document.querySelectorAll("[data-fluid-glass]").forEach(function (el) {
    mountFluidGlass(el, {
      text: el.getAttribute("data-text") || "Look closer.",
      size: 260,
      refraction: 1,
      dispersion: 0.35,
      interaction: "follow"
    });
  });
})();
