/* Particles (React Bits, JS-CSS variant), ported to plain JavaScript.
   A drifting 3D field of glowing particles with cursor parallax and click bursts.
   Configuration: white, 200 particles, spread 10, speed 0.1, base size 100,
   glow 0.5, twinkle 0.3, hover parallax. */
(function () {
  var SHAPES = { circle: 0, square: 1, ring: 2, sparkle: 3 };
  var EFFECTS = { parallax: 0, repel: 1, attract: 2 };
  var DRIFTS = { none: 0, up: 1, down: 2, forward: 3 };
  var MAX_COUNT = 20000, MAX_LINKED = 900, MAX_LINES = 9000, MAX_BURSTS = 4;
  var NEAR = 0.1, FAR = 100, DEPTH = 10, FOCAL = 7.595754;
  var INTRO_SECONDS = 1.8, BURST_SECONDS = 1.5, BURST_SPEED = 520, BURST_WIDTH = 46;

  var PARTICLE_VERTEX = "#version 300 es\n" +
"precision highp float;\n" +
"layout(location = 0) in vec2 aCorner;\n" +
"layout(location = 1) in vec3 aPosition;\n" +
"layout(location = 2) in vec4 aRandom;\n" +
"layout(location = 3) in vec3 aColor;\n" +
"uniform mat3 uRotation;\nuniform vec3 uOffset;\nuniform float uSpread;\nuniform float uTime;\nuniform float uCamera;\nuniform float uAspect;\nuniform vec2 uView;\nuniform float uRatio;\nuniform float uSize;\nuniform float uRandomness;\nuniform float uBlur;\nuniform float uFocus;\nuniform float uGlow;\nuniform float uTwinkle;\nuniform int uShape;\nuniform int uDrift;\nuniform float uTravel;\nuniform vec4 uPointer;\nuniform int uEffect;\nuniform float uStrength;\nuniform vec4 uBursts[4];\nuniform int uBurstCount;\nuniform float uReveal;\n" +
"out vec2 vLocal;\nout float vRadius;\nout float vBlur;\nout float vAlpha;\nout float vHalo;\nout float vSeed;\nout vec3 vColor;\n" +
"vec3 bob(vec4 r, float t) {\n  return vec3(\n    sin(t * r.z + 6.28 * r.w) * mix(0.1, 1.5, r.x),\n    sin(t * r.y + 6.28 * r.x) * mix(0.1, 1.5, r.w),\n    sin(t * r.w + 6.28 * r.y) * mix(0.1, 1.5, r.z)\n  );\n}\n" +
"void main() {\n  vec3 pos = aPosition * uSpread;\n  pos.z *= 10.0;\n  vec3 wobble = bob(aRandom, uTime);\n  vec3 world = uRotation * pos + uOffset + wobble;\n  float edge = 1.0;\n  if (uDrift == 1 || uDrift == 2) {\n    float span = uSpread * 2.0 + 3.0;\n    float k = mod(aRandom.w * span + uOffset.y + wobble.y + (uDrift == 1 ? uTravel : -uTravel), span);\n    world.y = k - span * 0.5;\n    edge = smoothstep(0.0, span * 0.12, k) * smoothstep(span, span * 0.88, k);\n  } else if (uDrift == 3) {\n    float span = uSpread * 10.0 * 2.0 + 3.0;\n    float k = mod(aRandom.y * span + uOffset.z + wobble.z + uTravel, span);\n    world.z = k - span * 0.5;\n    edge = smoothstep(0.0, span * 0.1, k);\n  }\n  vec3 view = world - vec3(0.0, 0.0, uCamera);\n  float dist = length(view);\n  float ahead = -view.z;\n  if (ahead < 0.10 || ahead > 100.0) {\n    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);\n    return;\n  }\n  edge *= smoothstep(1.0, 4.0, ahead);\n  vec2 ndc = vec2(view.x * 7.595754 / uAspect, view.y * 7.595754) / ahead;\n  vec2 screen = (ndc * 0.5 + 0.5) * uView;\n  vec2 shift = vec2(0.0);\n  float flash = 0.0;\n  if (uEffect != 0 && uPointer.z > 0.001) {\n    vec2 delta = screen - uPointer.xy;\n    float reach = length(delta);\n    float falloff = exp(-dot(delta, delta) / (uPointer.w * uPointer.w));\n    vec2 away = reach > 0.001 ? delta / reach : vec2(0.0);\n    shift += (uEffect == 1 ? away * uPointer.w * 0.5 : -delta * 0.6) * falloff * uStrength * uPointer.z;\n  }\n  for (int i = 0; i < 4; i++) {\n    if (i >= uBurstCount) break;\n    vec4 burst = uBursts[i];\n    vec2 delta = screen - burst.xy;\n    float reach = length(delta);\n    float wave = exp(-pow((reach - burst.z * 520.0) / 46.0, 2.0));\n    vec2 away = reach > 0.001 ? delta / reach : vec2(0.0);\n    float fade = (1.0 - burst.z) * (1.0 - burst.z) * burst.w;\n    shift += away * wave * fade * 56.0 * smoothstep(0.0, 30.0, reach);\n    flash += wave * fade;\n  }\n  screen += shift;\n  float diameter = (uRandomness <= 0.0 ? uSize : uSize * (1.0 + uRandomness * (aRandom.x - 0.5)) / dist) * (1.0 + min(flash, 1.0) * 0.6);\n  float device = diameter * uRatio;\n  float radius = max(diameter, 1.0 / uRatio) * 0.5;\n  float coverage = min(1.0, device * device);\n  float blur = uBlur * max(uFocus - dist, 0.0) / max(dist, 1.0);\n  float halo = uGlow > 0.0 ? radius * 2.5 + 2.0 : 0.0;\n  float extent = radius * (uShape == 3 ? 1.6 : 1.0) + blur + halo + 1.5;\n  float twinkle = 1.0 - uTwinkle * 0.6 * (0.5 + 0.5 * sin(uTime * (6.0 + aRandom.y * 14.0) + aRandom.w * 40.0));\n  float far = smoothstep(100.0, 90.0, ahead);\n  float focus = radius / (radius + blur);\n  float reveal = clamp(uReveal * 1.6 - aRandom.z * 0.6, 0.0, 1.0);\n  vLocal = aCorner * extent;\n  vRadius = radius;\n  vBlur = blur;\n  vHalo = halo;\n  vSeed = aRandom.y;\n  vAlpha = min(1.0, coverage * twinkle * (1.0 + flash * 1.4)) * far * edge * max(focus, 0.35) * reveal * reveal;\n  vColor = aColor;\n  gl_Position = vec4((screen + aCorner * extent) / uView * 2.0 - 1.0, 0.0, 1.0);\n}";

  var PARTICLE_FRAGMENT = "#version 300 es\n" +
"precision highp float;\nprecision highp int;\nuniform int uShape;\nuniform float uGlow;\nuniform float uRatio;\nuniform float uTime;\nuniform float uSoft;\nuniform float uShimmer;\nuniform float uOpacity;\n" +
"in vec2 vLocal;\nin float vRadius;\nin float vBlur;\nin float vAlpha;\nin float vHalo;\nin float vSeed;\nin vec3 vColor;\nout vec4 outColor;\n" +
"float ray(vec2 q, float aa) {\n  float width = 0.14 * max(0.0, 1.0 - q.x);\n  return (1.0 - smoothstep(width - aa, width + aa, q.y)) * step(q.x, 1.0);\n}\n" +
"void main() {\n  float soft = vBlur + 0.7 / uRatio + vRadius * uSoft;\n  float d = length(vLocal);\n  float shape;\n  if (uShape == 1) {\n    float box = max(abs(vLocal.x), abs(vLocal.y));\n    shape = 1.0 - smoothstep(vRadius * 0.86 - soft, vRadius * 0.86 + soft, box);\n  } else if (uShape == 2) {\n    float edge = max(vRadius * 0.22, 0.6 / uRatio);\n    shape = 1.0 - smoothstep(edge - soft, edge + soft, abs(d - vRadius * 0.8));\n  } else if (uShape == 3) {\n    float reach = vRadius * 1.6;\n    vec2 q = abs(vLocal) / max(reach, 0.0001);\n    float aa = soft / max(reach, 0.0001);\n    shape = max(max(ray(q, aa), ray(q.yx, aa)), 1.0 - smoothstep(vRadius * 0.32 - soft, vRadius * 0.32 + soft, d));\n  } else {\n    shape = 1.0 - smoothstep(vRadius - soft, vRadius + soft, d);\n  }\n  float halo = vHalo > 0.0 ? exp(-d / (vHalo * 0.35)) * uGlow * 0.4 : 0.0;\n  float alpha = clamp(shape + halo * (1.0 - shape), 0.0, 1.0) * vAlpha * uOpacity * (1.0 - uSoft);\n  if (alpha < 0.002) discard;\n  vec2 uv = vLocal / max(vRadius * 2.0, 0.0001) + 0.5;\n  vec3 color = clamp(vColor + uShimmer * 0.2 * sin(uv.yxx + uTime + vSeed * 6.28), 0.0, 1.0);\n  outColor = vec4(color * alpha, alpha);\n}";

  var LINE_VERTEX = "#version 300 es\n" +
"precision highp float;\nlayout(location = 0) in vec2 aCorner;\nlayout(location = 1) in vec4 aEnds;\nlayout(location = 2) in vec4 aTint;\nuniform vec2 uView;\nuniform float uRatio;\nuniform float uWidth;\nout float vAcross;\nout float vHalf;\nout vec4 vTint;\n" +
"void main() {\n  vec2 a = aEnds.xy;\n  vec2 b = aEnds.zw;\n  vec2 along = b - a;\n  float span = max(length(along), 0.0001);\n  vec2 normal = vec2(-along.y, along.x) / span;\n  float reach = uWidth * 0.5 + 1.0 / uRatio;\n  vec2 point = mix(a, b, aCorner.x * 0.5 + 0.5) + normal * aCorner.y * reach;\n  vAcross = aCorner.y * reach;\n  vHalf = uWidth * 0.5;\n  vTint = aTint;\n  gl_Position = vec4(point / uView * 2.0 - 1.0, 0.0, 1.0);\n}";

  var LINE_FRAGMENT = "#version 300 es\n" +
"precision highp float;\nuniform float uRatio;\nuniform float uOpacity;\nin float vAcross;\nin float vHalf;\nin vec4 vTint;\nout vec4 outColor;\n" +
"void main() {\n  float edge = 0.6 / uRatio;\n  float cover = 1.0 - smoothstep(vHalf - edge, vHalf + edge, abs(vAcross));\n  float alpha = cover * vTint.a * uOpacity;\n  outColor = vec4(vTint.rgb * alpha, alpha);\n}";

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function easeOut(t) { return 1 - Math.pow(1 - clamp(t, 0, 1), 3); }
  function wrap(v, span) { return ((v % span) + span) % span; }

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  }

  function link(gl, vsSource, fsSource) {
    var vs = compile(gl, gl.VERTEX_SHADER, vsSource);
    var fs = compile(gl, gl.FRAGMENT_SHADER, fsSource);
    var program = gl.createProgram();
    if (!vs || !fs || !program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
    var uniforms = {};
    var count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < count; i++) {
      var info = gl.getActiveUniform(program, i);
      if (info) uniforms[info.name.replace("[0]", "")] = gl.getUniformLocation(program, info.name);
    }
    return { program: program, uniforms: uniforms };
  }

  function seeded(seed) {
    var state = seed >>> 0;
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mountParticles(container, options) {
    var s = {
      count: clamp(Math.round(options.particleCount), 1, MAX_COUNT),
      spread: Math.max(0.1, options.particleSpread),
      speed: options.speed,
      colors: (options.particleColors && options.particleColors.length) ? options.particleColors : ["#ffffff"],
      mouse: options.moveParticlesOnHover !== false,
      hoverFactor: options.particleHoverFactor ?? 1,
      soft: !!options.alphaParticles,
      size: options.particleBaseSize,
      randomness: options.sizeRandomness ?? 1,
      camera: options.cameraDistance ?? 20,
      rotate: !options.disableRotation,
      dpr: options.pixelRatio,
      shape: SHAPES[options.shape || "circle"] || 0,
      glow: options.glow ?? 0.5,
      twinkle: clamp(options.twinkle ?? 0.3, 0, 1),
      depthOfField: options.depthOfField ?? 0,
      connections: !!options.connections,
      connectionDistance: Math.max(10, options.connectionDistance ?? 110),
      hoverEffect: EFFECTS[options.hoverEffect || "parallax"] || 0,
      hoverRadius: Math.max(20, options.hoverRadius ?? 140),
      clickBurst: options.clickBurst !== false,
      drift: DRIFTS[options.drift || "none"] || 0,
      driftSpeed: options.driftSpeed ?? 1,
      variation: Math.max(0, Math.round(options.variation ?? 0)),
      intro: options.intro !== false,
      opacity: clamp(options.opacity ?? 1, 0, 1),
      lightMode: !!options.lightMode
    };

    var canvas = document.createElement("canvas");
    canvas.className = "particles-canvas";
    canvas.setAttribute("aria-hidden", "true");
    container.classList.add("particles-container");
    container.appendChild(canvas);
    var gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) { canvas.remove(); return { destroy: function () {} }; }

    var dots = link(gl, PARTICLE_VERTEX, PARTICLE_FRAGMENT);
    var lines = link(gl, LINE_VERTEX, LINE_FRAGMENT);
    if (!dots || !lines) { canvas.remove(); return { destroy: function () {} }; }

    var corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var positionBuffer = gl.createBuffer(), randomBuffer = gl.createBuffer(), colorBuffer = gl.createBuffer();
    var dotVao = gl.createVertexArray();
    gl.bindVertexArray(dotVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    function attach(buffer, location, width) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, width, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(location, 1);
    }
    attach(positionBuffer, 1, 3);
    attach(randomBuffer, 2, 4);
    attach(colorBuffer, 3, 3);

    var lineBuffer = gl.createBuffer();
    var lineData = new Float32Array(MAX_LINES * 8);
    var lineVao = gl.createVertexArray();
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lineData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);

    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    var cache = new Map();
    function parse(value) {
      if (cache.has(value)) return cache.get(value);
      var rgb = [1, 1, 1];
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = "#ffffff";
        probe.fillStyle = value;
        probe.fillRect(0, 0, 1, 1);
        var d = probe.getImageData(0, 0, 1, 1).data;
        rgb = [d[0] / 255, d[1] / 255, d[2] / 255];
      }
      cache.set(value, rgb);
      return rgb;
    }
    function ink(rgb) {
      var linear = rgb.map(function (v) { return Math.pow(v, 2.2); });
      var tone = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
      var depth = Math.min(1, 0.06 / Math.max(tone, 0.0001));
      return linear.map(function (v) { return Math.pow(v * depth, 1 / 2.2); });
    }

    var view = { width: 1, height: 1, ratio: 1 };
    var pointer = { x: 0, y: 0, sx: 0, sy: 0, nx: 0, ny: 0, inside: false, active: 0 };
    var state = { clock: 0, spin: 0, travel: 0, offsetX: 0, offsetY: 0, reveal: (s.intro && !reduce) ? 0 : 1 };
    var bursts = [];
    var packedBursts = new Float32Array(MAX_BURSTS * 4);
    var cloud = { key: "", count: 0, positions: new Float32Array(0), randoms: new Float32Array(0), colors: new Float32Array(0) };
    var screenX = new Float32Array(0), screenY = new Float32Array(0), screenAhead = new Float32Array(0), screenAlpha = new Float32Array(0);
    var raf = 0, last = 0, visible = true, alive = true;

    function rebuild() {
      var key = s.count + "|" + s.variation + "|" + s.colors.join(",") + "|" + (s.lightMode ? 1 : 0);
      if (key === cloud.key) return;
      cloud.key = key;
      var next = seeded(s.variation * 7919 + 1);
      var total = s.count;
      var positions = new Float32Array(total * 3), randoms = new Float32Array(total * 4), tints = new Float32Array(total * 3);
      var swatches = s.colors.map(function (value) { return s.lightMode ? ink(parse(value)) : parse(value); });
      for (var i = 0; i < total; i++) {
        var x, y, z, len;
        do {
          x = next() * 2 - 1; y = next() * 2 - 1; z = next() * 2 - 1;
          len = x * x + y * y + z * z;
        } while (len > 1 || len === 0);
        var r = Math.cbrt(next());
        positions.set([x * r, y * r, z * r], i * 3);
        randoms.set([next(), next(), next(), next()], i * 4);
        tints.set(swatches[Math.floor(next() * swatches.length)], i * 3);
      }
      cloud.count = total; cloud.positions = positions; cloud.randoms = randoms; cloud.colors = tints;
      var linked = Math.min(total, MAX_LINKED);
      screenX = new Float32Array(linked); screenY = new Float32Array(linked);
      screenAhead = new Float32Array(linked); screenAlpha = new Float32Array(linked);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer); gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, randomBuffer); gl.bufferData(gl.ARRAY_BUFFER, randoms, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer); gl.bufferData(gl.ARRAY_BUFFER, tints, gl.STATIC_DRAW);
    }

    function rotationMatrix() {
      var elapsed = state.clock * 1000;
      var x = s.rotate ? Math.sin(elapsed * 0.0002) * 0.1 : 0;
      var y = s.rotate ? Math.cos(elapsed * 0.0005) * 0.15 : 0;
      var z = s.rotate ? state.spin : 0;
      var sx = Math.sin(x), cx = Math.cos(x), sy = Math.sin(y), cy = Math.cos(y), sz = Math.sin(z), cz = Math.cos(z);
      return [
        cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz,
        -cy * sz + sy * sx * cz, cx * cz, -sy * sz + cy * sx * cz,
        sy * cx, -sx, cy * cx
      ];
    }

    function offset() { return [state.offsetX, state.offsetY, -(1 - easeOut(state.reveal)) * 70]; }

    function project(matrix) {
      var total = Math.min(cloud.count, MAX_LINKED);
      var off = offset(), ox = off[0], oy = off[1], oz = off[2];
      var aspect = view.width / view.height;
      var time = state.clock;
      var radius = s.hoverRadius;
      var active = s.hoverEffect !== 0 ? pointer.active : 0;
      var spanY = s.spread * 2 + 3, spanZ = s.spread * DEPTH * 2 + 3;
      for (var i = 0; i < total; i++) {
        var px = cloud.positions[i * 3] * s.spread;
        var py = cloud.positions[i * 3 + 1] * s.spread;
        var pz = cloud.positions[i * 3 + 2] * s.spread * DEPTH;
        var r0 = cloud.randoms[i * 4], r1 = cloud.randoms[i * 4 + 1], r2 = cloud.randoms[i * 4 + 2], r3 = cloud.randoms[i * 4 + 3];
        var bobX = Math.sin(time * r2 + 6.28 * r3) * (0.1 + 1.4 * r0);
        var bobY = Math.sin(time * r1 + 6.28 * r0) * (0.1 + 1.4 * r3);
        var bobZ = Math.sin(time * r3 + 6.28 * r1) * (0.1 + 1.4 * r2);
        var wx = matrix[0] * px + matrix[3] * py + matrix[6] * pz + ox + bobX;
        var wy = matrix[1] * px + matrix[4] * py + matrix[7] * pz + oy + bobY;
        var wz = matrix[2] * px + matrix[5] * py + matrix[8] * pz + oz + bobZ;
        var edge = 1;
        if (s.drift === 1 || s.drift === 2) {
          var k = wrap(r3 * spanY + oy + bobY + (s.drift === 1 ? state.travel : -state.travel), spanY);
          wy = k - spanY / 2;
          var low = clamp(k / (spanY * 0.12), 0, 1), high = clamp((spanY - k) / (spanY * 0.12), 0, 1);
          edge = low * low * (3 - 2 * low) * high * high * (3 - 2 * high);
        } else if (s.drift === 3) {
          var kz = wrap(r1 * spanZ + oz + bobZ + state.travel, spanZ);
          wz = kz - spanZ / 2;
          var fresh = clamp(kz / (spanZ * 0.1), 0, 1);
          edge = fresh * fresh * (3 - 2 * fresh);
        }
        var ahead = s.camera - wz;
        if (ahead < NEAR || ahead > FAR) { screenAlpha[i] = 0; continue; }
        var close = clamp((ahead - 1) / 3, 0, 1);
        edge *= close * close * (3 - 2 * close);
        var sx = ((wx * FOCAL) / aspect / ahead) * 0.5 * view.width + view.width / 2;
        var sy = ((wy * FOCAL) / ahead) * 0.5 * view.height + view.height / 2;
        var dx = 0, dy = 0;
        if (active > 0.001) {
          var ex = sx - pointer.sx, ey = sy - pointer.sy;
          var reach = Math.hypot(ex, ey);
          var falloff = Math.exp(-(ex * ex + ey * ey) / (radius * radius)) * s.hoverFactor * active;
          if (s.hoverEffect === 1 && reach > 0.001) { dx += (ex / reach) * radius * 0.5 * falloff; dy += (ey / reach) * radius * 0.5 * falloff; }
          else if (s.hoverEffect === 2) { dx -= ex * 0.6 * falloff; dy -= ey * 0.6 * falloff; }
        }
        for (var b = 0; b < bursts.length; b++) {
          var burst = bursts[b];
          var progress = burst.age / BURST_SECONDS;
          var bx = sx - burst.x, by = sy - burst.y;
          var br = Math.hypot(bx, by);
          if (br < 0.001) continue;
          var wave = Math.exp(-Math.pow((br - progress * BURST_SPEED) / BURST_WIDTH, 2));
          var ramp = clamp(br / 30, 0, 1);
          var push = wave * (1 - progress) * (1 - progress) * 56 * ramp * ramp * (3 - 2 * ramp);
          dx += (bx / br) * push; dy += (by / br) * push;
        }
        sx += dx; sy += dy;
        var far = clamp((FAR - ahead) / (FAR - FAR * 0.9), 0, 1);
        var reveal = clamp(state.reveal * 1.6 - r2 * 0.6, 0, 1);
        screenX[i] = sx; screenY[i] = sy; screenAhead[i] = ahead;
        screenAlpha[i] = far * far * (3 - 2 * far) * edge * reveal * reveal;
      }
      return total;
    }

    function buildLines(matrix) {
      var total = project(matrix);
      var reach = s.connectionDistance;
      var columns = Math.max(1, Math.ceil(view.width / reach) + 2);
      var buckets = new Map();
      for (var i = 0; i < total; i++) {
        if (screenAlpha[i] < 0.02) continue;
        var key = (Math.floor(screenY[i] / reach) + 1) * columns + Math.floor(screenX[i] / reach) + 1;
        var bucket = buckets.get(key);
        if (bucket) bucket.push(i); else buckets.set(key, [i]);
      }
      var lineCount = 0;
      var limit = reach * reach;
      var keys = Array.from(buckets.keys());
      for (var k = 0; k < keys.length; k++) {
        var key0 = keys[k], members = buckets.get(key0);
        var offsets = [0, 1, columns - 1, columns, columns + 1];
        for (var o = 0; o < offsets.length; o++) {
          var offset = offsets[o];
          var others = offset === 0 ? members : buckets.get(key0 + offset);
          if (!others) continue;
          for (var a = 0; a < members.length; a++) {
            var ia = members[a];
            for (var b2 = offset === 0 ? a + 1 : 0; b2 < others.length; b2++) {
              var jb = others[b2];
              var gx = screenX[ia] - screenX[jb], gy = screenY[ia] - screenY[jb];
              var gap = gx * gx + gy * gy;
              if (gap > limit) continue;
              var layer = clamp(1 - Math.abs(screenAhead[ia] - screenAhead[jb]) / 18, 0, 1);
              if (layer <= 0) continue;
              if (lineCount >= MAX_LINES) return lineCount;
              var fade = 1 - Math.sqrt(gap) / reach;
              var base = lineCount * 8;
              lineData[base] = screenX[ia]; lineData[base + 1] = screenY[ia];
              lineData[base + 2] = screenX[jb]; lineData[base + 3] = screenY[jb];
              lineData[base + 4] = (cloud.colors[ia * 3] + cloud.colors[jb * 3]) / 2;
              lineData[base + 5] = (cloud.colors[ia * 3 + 1] + cloud.colors[jb * 3 + 1]) / 2;
              lineData[base + 6] = (cloud.colors[ia * 3 + 2] + cloud.colors[jb * 3 + 2]) / 2;
              lineData[base + 7] = fade * fade * layer * 0.7 * Math.min(screenAlpha[ia], screenAlpha[jb]);
              lineCount++;
            }
          }
        }
      }
      return lineCount;
    }

    function render() {
      rebuild();
      var matrix = rotationMatrix();
      var off = offset();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      if (s.connections) {
        var lineCount = buildLines(matrix);
        if (lineCount) {
          gl.useProgram(lines.program);
          gl.bindVertexArray(lineVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData.subarray(0, lineCount * 8));
          gl.uniform2f(lines.uniforms.uView, view.width, view.height);
          gl.uniform1f(lines.uniforms.uRatio, view.ratio);
          gl.uniform1f(lines.uniforms.uWidth, 1);
          gl.uniform1f(lines.uniforms.uOpacity, s.opacity);
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lineCount);
        }
      }

      var u = dots.uniforms;
      var burstCount = 0;
      for (var i = bursts.length - 1; i >= 0 && burstCount < MAX_BURSTS; i--) {
        packedBursts.set([bursts[i].x, bursts[i].y, bursts[i].age / BURST_SECONDS, 1], burstCount * 4);
        burstCount++;
      }
      gl.useProgram(dots.program);
      gl.bindVertexArray(dotVao);
      gl.uniformMatrix3fv(u.uRotation, false, matrix);
      gl.uniform3f(u.uOffset, off[0], off[1], off[2]);
      gl.uniform1f(u.uSpread, s.spread);
      gl.uniform1f(u.uTime, state.clock);
      gl.uniform1f(u.uCamera, s.camera);
      gl.uniform1f(u.uAspect, view.width / view.height);
      gl.uniform2f(u.uView, view.width, view.height);
      gl.uniform1f(u.uRatio, view.ratio);
      gl.uniform1f(u.uSize, s.size);
      gl.uniform1f(u.uRandomness, s.randomness);
      gl.uniform1f(u.uBlur, s.depthOfField * 14);
      gl.uniform1f(u.uFocus, s.camera + 14);
      gl.uniform1f(u.uGlow, s.lightMode ? s.glow * 0.3 : s.glow);
      gl.uniform1f(u.uTwinkle, s.twinkle);
      gl.uniform1i(u.uShape, s.shape);
      gl.uniform1i(u.uDrift, s.drift);
      gl.uniform1f(u.uTravel, state.travel);
      gl.uniform4f(u.uPointer, pointer.sx, pointer.sy, pointer.active, s.hoverRadius);
      gl.uniform1i(u.uEffect, s.hoverEffect);
      gl.uniform1f(u.uStrength, s.hoverFactor);
      gl.uniform4fv(u.uBursts, packedBursts);
      gl.uniform1i(u.uBurstCount, burstCount);
      gl.uniform1f(u.uReveal, state.reveal);
      gl.uniform1f(u.uSoft, s.soft ? 0.2 : 0);
      gl.uniform1f(u.uShimmer, s.lightMode ? 0 : 1);
      gl.uniform1f(u.uOpacity, s.opacity);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cloud.count);
      gl.bindVertexArray(null);
    }

    function frame(now) {
      raf = 0;
      if (!visible || document.hidden || !alive) return;
      var dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      var motion = reduce ? 0 : 1;
      var pace = dt * s.speed * motion;
      state.clock += pace;
      if (s.rotate) state.spin += pace * 0.6;
      state.travel += dt * s.driftSpeed * motion * (s.drift === 3 ? 6 : 0.9);
      var engaged = s.mouse && pointer.inside && !reduce;
      var follow = 1 - Math.exp(-dt / 0.35);
      var parallax = engaged && s.hoverEffect === 0 ? s.hoverFactor : 0;
      state.offsetX += (-pointer.nx * parallax - state.offsetX) * follow;
      state.offsetY += (-pointer.ny * parallax - state.offsetY) * follow;
      pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt / 0.06));
      pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt / 0.06));
      pointer.active += ((engaged ? 1 : 0) - pointer.active) * (1 - Math.exp(-dt / 0.2));
      for (var i = bursts.length - 1; i >= 0; i--) {
        bursts[i].age += dt;
        if (bursts[i].age >= BURST_SECONDS) bursts.splice(i, 1);
      }
      if (!s.intro || reduce) state.reveal = 1;
      else if (state.reveal < 1) state.reveal = Math.min(1, state.reveal + dt / INTRO_SECONDS);
      render();
      raf = requestAnimationFrame(frame);
    }

    function wake() { if (!raf && visible && !document.hidden && alive) raf = requestAnimationFrame(frame); }

    function resize() {
      var width = Math.max(1, container.clientWidth);
      var height = Math.max(1, container.clientHeight);
      var ratio = Math.min(s.dpr || window.devicePixelRatio || 1, 2);
      view.width = width; view.height = height;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      view.ratio = canvas.width / width;
      render();
      wake();
    }

    function locate(event) {
      var rect = container.getBoundingClientRect();
      var x = event.clientX - rect.left, y = event.clientY - rect.top;
      var wasInside = pointer.inside;
      pointer.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      pointer.x = x; pointer.y = rect.height - y;
      pointer.nx = (x / Math.max(1, rect.width)) * 2 - 1;
      pointer.ny = -((y / Math.max(1, rect.height)) * 2 - 1);
      if (pointer.inside && !wasInside) { pointer.sx = pointer.x; pointer.sy = pointer.y; }
    }

    var onPointerMove = function (e) { locate(e); wake(); };
    var onPointerDown = function (e) {
      locate(e);
      if (!pointer.inside || !s.clickBurst || reduce) return;
      bursts.push({ x: pointer.x, y: pointer.y, age: 0 });
      if (bursts.length > MAX_BURSTS) bursts.shift();
      wake();
    };
    var onPointerUp = function (e) { if (e.pointerType !== "mouse") pointer.inside = false; };
    var onPointerLeave = function () { pointer.inside = false; };
    var onVisibility = function () { last = 0; wake(); };

    var resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    var intersection = new IntersectionObserver(function (entries) {
      visible = entries.some(function (en) { return en.isIntersecting; });
      if (visible) { last = 0; wake(); }
    });
    intersection.observe(container);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    resize();

    return {
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        intersection.disconnect();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerUp);
        document.documentElement.removeEventListener("pointerleave", onPointerLeave);
        document.removeEventListener("visibilitychange", onVisibility);
        gl.deleteProgram(dots.program);
        gl.deleteProgram(lines.program);
        [corners, positionBuffer, randomBuffer, colorBuffer, lineBuffer].forEach(function (b) { gl.deleteBuffer(b); });
        gl.deleteVertexArray(dotVao);
        gl.deleteVertexArray(lineVao);
        canvas.remove();
      }
    };
  }

  // Site background: <div data-particles></div>
  document.querySelectorAll("[data-particles]").forEach(function (el) {
    mountParticles(el, {
      particleColors: ["#ffffff"],
      particleCount: 200,
      particleSpread: 10,
      speed: 0.1,
      particleBaseSize: 100,
      glow: 0.5,
      twinkle: 0.3,
      moveParticlesOnHover: true,
      hoverEffect: "parallax"
    });
  });
})();
