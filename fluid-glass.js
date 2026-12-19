/* FluidGlass (React Bits JS-CSS variant), ported to plain JavaScript.
   A 3D glass object that refracts the headline behind it, follows the cursor,
   drifts when idle and melts between shapes on click. The shaders and motion
   are the component's own. */
(function () {
  var PIXEL_BUDGET = 5e6;
  var SHADOW_SIZE = 160;
  var SHAPES = ["lens", "blob", "cube", "pill", "torus", "prism", "diamond"];
  var EXTENT = { lens: 1.02, blob: 1.08, cube: 1.32, pill: 1.02, torus: 1.0, prism: 1.18, diamond: 1.05 };
  var BASE = {
    lens: [0, 0, 0], blob: [0.2, 0, 0], cube: [-0.48, 0.62, 0.0], pill: [0.0, 0.0, 0.0],
    torus: [-0.5, 0.18, 0.0], prism: [-0.3, 0.45, 0.0], diamond: [-0.35, 0.5, 0.0]
  };
  var SPIN = {
    lens: [0, 0], blob: [1, 0], cube: [1, 0], pill: [0, 0], torus: [0, 1], prism: [1, 0], diamond: [1, 0]
  };
  var VIDEO = /\.(mp4|webm|ogv|ogg|mov|m4v)(\?|#|$)/i;

  var VERTEX = "#version 300 es\n" +
"const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));\n" +
"void main() {\n  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);\n}";

  var CONTENT = "#version 300 es\n" +
"precision highp float;\n" +
"uniform vec2 uView;\nuniform float uRatio;\nuniform sampler2D uMedia;\nuniform vec4 uMediaRect;\nuniform float uMediaOn;\nuniform sampler2D uText;\nuniform float uTextOn;\nuniform vec4 uBackground;\nout vec4 fragColor;\n" +
"void main() {\n" +
"  vec2 w = gl_FragCoord.xy / uRatio;\n" +
"  vec2 uv = vec2(w.x, uView.y - w.y) / uView;\n" +
"  vec4 color = uBackground;\n" +
"  if (uMediaOn > 0.5) {\n" +
"    vec2 m = (uv - uMediaRect.xy) / uMediaRect.zw;\n" +
"    if (m.x >= 0.0 && m.y >= 0.0 && m.x <= 1.0 && m.y <= 1.0) {\n" +
"      vec4 media = texture(uMedia, m);\n" +
"      color = media + color * (1.0 - media.a);\n" +
"    }\n" +
"  }\n" +
"  if (uTextOn > 0.5) {\n" +
"    vec4 text = texture(uText, uv);\n" +
"    color = text + color * (1.0 - text.a);\n" +
"  }\n" +
"  fragColor = color;\n" +
"}";

  var SDF = {
    lens: "{\n    float a = length(p - vec3(0.0, 0.0, -1.85)) - 2.13;\n    float b = length(p - vec3(0.0, 0.0, 1.85)) - 2.13;\n    float h = clamp(0.5 - 0.5 * (b - a) / 0.2, 0.0, 1.0);\n    return mix(b, a, h) + 0.2 * h * (1.0 - h);\n  }",
    blob: "{\n    vec3 q = p * 1.6;\n    float t = uTime;\n    float n = sin(q.x + t * 1.1) * sin(q.y * 1.15 - t * 0.9) * sin(q.z * 0.95 + t * 0.8);\n    n += 0.45 * sin(q.x * 1.6 - t * 0.6 + q.z) * sin(q.y * 1.9 + t * 1.2 + q.x * 0.5);\n    return (length(p) - 0.92 - 0.085 * n) * 0.78;\n  }",
    cube: "{\n    vec3 q = abs(p) - vec3(0.6);\n    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - 0.16;\n  }",
    pill: "{\n    float outline = length(vec2(max(abs(p.x) - 0.58, 0.0), p.y)) - 0.42;\n    vec2 q = vec2(outline + 0.16, abs(p.z) - 0.16);\n    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.16;\n  }",
    torus: "{\n    vec2 q = vec2(length(p.xy) - 0.68, p.z);\n    return length(q) - 0.3;\n  }",
    prism: "{\n    vec3 q = abs(p);\n    float side = max(q.x * 0.866025 + p.y * 0.5, -p.y) - 0.5;\n    float d = max(q.z - 0.34, side);\n    return d - 0.08;\n  }",
    diamond: "{\n    vec3 q = abs(p);\n    return (q.x + q.y * 0.92 + q.z * 1.25 - 0.98) * 0.5;\n  }"
  };

  var SUPERSAMPLE = "\n  float rim = tr.mode > 1.5 ? 1.0 - smoothstep(0.3, 0.55, clamp(-dot(rd, tr.n), 0.0, 1.0)) : tr.mode;\n" +
"  if (rim > 0.0) {\n" +
"    vec2 offsets[3] = vec2[3](vec2(0.33, 0.33), vec2(-0.33, 0.25), vec2(0.25, -0.33));\n" +
"    float scatter = (length(tx) + length(ty)) / max(uBound, 1.0);\n" +
"    for (int k = 0; k < 3; k++) {\n" +
"      vec2 sub = w + offsets[k] * pixel;\n" +
"      vec3 subDir = normalize(vec3(sub, 0.0) - camera);\n" +
"      Trace st = traceSurface(ro, subDir, eps, pixel);\n" +
"      if (st.mode > 1.5 && (uTint.a > 0.0 || bandOf(clamp(-dot(subDir, st.n), 0.0, 1.0), scatter) < 1.0)) {\n" +
"        traceInterior(st, subDir, eps);\n" +
"      }\n" +
"      color += shadeTrace(st, subDir, background, tone, sub, tx, ty, rx, ry);\n" +
"    }\n" +
"    color *= 0.25;\n" +
"  }";

  function fragmentFor(a, b, supersample) {
    return "#version 300 es\n" +
"precision highp float;\n" +
"uniform vec2 uView;\nuniform float uRatio;\nuniform float uFocal;\nuniform vec3 uCenter;\nuniform mat3 uInverse;\nuniform float uScale;\nuniform float uBound;\nuniform float uMorph;\nuniform float uRipple;\nuniform float uTime;\nuniform float uIor;\nuniform float uDispersion;\nuniform float uReflection;\nuniform float uFrost;\nuniform vec4 uTint;\nuniform float uShadow;\nuniform vec3 uLight;\nuniform float uPresence;\nuniform sampler2D uMedia;\nuniform vec4 uMediaRect;\nuniform float uMediaOn;\nuniform sampler2D uText;\nuniform float uTextOn;\nuniform vec4 uBackground;\nuniform float uPass;\nuniform sampler2D uShadowMap;\nuniform vec4 uShadowBox;\nuniform vec2 uShadowSize;\nout vec4 fragColor;\n\n" +
"float shapeA(vec3 p) " + SDF[a] + "\n" +
"float shapeB(vec3 p) " + SDF[b] + "\n\n" +
"float field(vec3 p) {\n  float d = shapeA(p);\n  " + (a !== b ? "d = mix(d, shapeB(p), uMorph);" : "") + "\n" +
"  if (uRipple > 0.0) {\n    d += uRipple * sin(p.x * 3.1 + uTime * 2.3) * sin(p.y * 3.4 - uTime * 1.9) * sin(p.z * 2.9 + uTime * 1.6);\n  }\n  return d;\n}\n\n" +
"float map(vec3 w) {\n  return field(uInverse * (w - uCenter)) * uScale;\n}\n\n" +
"vec3 normalAt(vec3 w) {\n  float e = 0.35;\n  vec2 k = vec2(1.0, -1.0);\n  return normalize(\n    k.xyy * map(w + k.xyy * e) +\n    k.yyx * map(w + k.yyx * e) +\n    k.yxy * map(w + k.yxy * e) +\n    k.xxx * map(w + k.xxx * e)\n  );\n}\n\n" +
"vec4 content(vec2 w, vec2 gx, vec2 gy) {\n  vec2 uv = vec2(w.x, uView.y - w.y) / uView;\n  vec2 dx = vec2(gx.x, -gx.y) / uView;\n  vec2 dy = vec2(gy.x, -gy.y) / uView;\n  vec4 color = uBackground;\n  if (uMediaOn > 0.5) {\n    vec2 m = (uv - uMediaRect.xy) / uMediaRect.zw;\n    vec2 inside = step(vec2(0.0), m) * step(m, vec2(1.0));\n    vec4 media = textureGrad(uMedia, m, dx / uMediaRect.zw, dy / uMediaRect.zw) * inside.x * inside.y;\n    color = media + color * (1.0 - media.a);\n  }\n  if (uTextOn > 0.5) {\n    vec4 text = textureGrad(uText, uv, dx, dy);\n    color = text + color * (1.0 - text.a);\n  }\n  return color;\n}\n\n" +
"vec4 frosted(vec2 w, vec2 gx, vec2 gy) {\n  if (uFrost <= 0.0) return content(w, gx, gy);\n  float r = uFrost * 16.0;\n  vec2 bx = gx + vec2(r * 0.35, 0.0);\n  vec2 by = gy + vec2(0.0, r * 0.35);\n  vec4 sum = content(w, bx, by) * 0.2;\n  for (int i = 0; i < 8; i++) {\n    float a = float(i) * 0.785398 + 0.3;\n    sum += content(w + vec2(cos(a), sin(a)) * r * (0.55 + 0.45 * float(i & 1)), bx, by) * 0.1;\n  }\n  return sum;\n}\n\n" +
"vec3 studio(vec3 d) {\n  vec2 a = vec2(atan(d.x, d.z), d.y);\n  float key = smoothstep(0.42, 0.22, abs(a.x + 0.62)) * smoothstep(0.3, 0.12, abs(a.y - 0.5));\n  float strip = smoothstep(0.12, 0.05, abs(a.x - 0.95)) * smoothstep(0.8, 0.35, abs(a.y - 0.05));\n  float dome = smoothstep(0.0, 1.0, d.z) * 0.04;\n  return vec3(18.0) * key + vec3(8.0) * strip + vec3(dome);\n}\n\n" +
"vec4 light(vec3 d, float weight) {\n  vec3 c = studio(d) * weight;\n  float a = clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0);\n  return vec4(min(c, vec3(a)), a);\n}\n\n" +
"vec2 landing(vec3 o, vec3 d, vec2 fallback) {\n  if (d.z > -0.0005) return fallback;\n  return o.xy + d.xy * (-o.z / d.z);\n}\n\n" +
"float shadowAt(vec2 w, out float caustic) {\n  caustic = 0.0;\n  if (uShadow <= 0.0) return 0.0;\n  vec3 p = vec3(w, 0.0);\n  vec2 footprint = uCenter.xy + uLight.xy / uLight.z * uCenter.z;\n  if (length(w - footprint) > uBound * 1.6) return 0.0;\n  float t = 2.0;\n  float occlusion = 1.0;\n  float deepest = 1e5;\n  for (int i = 0; i < 28; i++) {\n    float h = map(p + uLight * t);\n    deepest = min(deepest, h);\n    if (h > 0.0) occlusion = min(occlusion, 6.0 * h / t);\n    if (t > uCenter.z * 2.6 + uBound * 2.0) break;\n    t += clamp(abs(h) * 0.8, 2.0, uBound * 0.25);\n  }\n  if (deepest > 0.0) return (1.0 - clamp(occlusion, 0.0, 1.0)) * 0.36;\n  float depth = -deepest / max(uBound, 1.0);\n  caustic = smoothstep(0.12, 0.5, depth) * (uIor - 1.0) * 2.0;\n  return exp(-depth * 14.0) * 0.42;\n}\n\n" +
"vec2 shadowSample(vec2 w) {\n  if (uShadow <= 0.0) return vec2(0.0);\n  vec2 uv = (w - uShadowBox.xy) / uShadowBox.zw;\n  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec2(0.0);\n  vec2 s = textureLod(uShadowMap, uv, 0.0).rg;\n  return vec2(s.x * 0.42, s.y * 2.0);\n}\n\n" +
"vec2 lighting(vec2 w, float under) {\n  vec2 s = shadowSample(w);\n  float dark = s.x * uShadow * uPresence;\n  float glow = clamp(s.y * uShadow * uPresence, 0.0, 1.0) * mix(0.12, 0.3, under);\n  return vec2(dark * mix(0.45, 1.0, under), glow);\n}\n\n" +
"vec4 shade(vec4 color, vec2 factors) {\n  vec3 rgb = color.rgb * (1.0 - factors.x);\n  float alpha = color.a + factors.x - color.a * factors.x;\n  rgb = vec3(factors.y) + rgb * (1.0 - factors.y);\n  alpha = factors.y + alpha * (1.0 - factors.y);\n  return vec4(rgb, alpha);\n}\n\n" +
"struct Trace {\n  float mode;\n  float cover;\n  vec3 p;\n  vec3 n;\n  vec3 q;\n  vec3 inside;\n  vec3 exitNormal;\n  vec3 exitDir;\n  float escaped;\n  float travel;\n  float bounces;\n};\n\n" +
"Trace traceSurface(vec3 ro, vec3 rd, float eps, float pixel) {\n  Trace tr;\n  tr.mode = 0.0;\n  tr.cover = 0.0;\n  tr.p = vec3(0.0);\n  tr.n = vec3(0.0, 0.0, 1.0);\n  tr.q = vec3(0.0);\n  tr.inside = vec3(0.0, 0.0, -1.0);\n  tr.exitNormal = vec3(0.0, 0.0, 1.0);\n  tr.exitDir = vec3(0.0, 0.0, -1.0);\n  tr.escaped = 0.0;\n  tr.travel = 0.0;\n  tr.bounces = 0.0;\n  vec3 oc = ro - uCenter;\n  float b = dot(oc, rd);\n  float c = dot(oc, oc) - uBound * uBound;\n  float disc = b * b - c;\n  if (disc <= 0.0 || uPresence <= 0.0) return tr;\n  float sq = sqrt(disc);\n  float t = max(-b - sq, 0.0);\n  float tEnd = -b + sq;\n  float closest = 1e5;\n  float closestT = t;\n  bool hit = false;\n  for (int i = 0; i < 96; i++) {\n    float d = map(ro + rd * t);\n    if (d < closest) {\n      closest = d;\n      closestT = t;\n    }\n    if (d < eps) {\n      hit = true;\n      break;\n    }\n    t += d * 0.9;\n    if (t > tEnd) break;\n  }\n  if (!hit && closest < pixel * 0.35) {\n    hit = true;\n    t = closestT;\n  }\n  if (!hit) {\n    tr.cover = clamp(1.0 - closest / (pixel * 1.2), 0.0, 1.0) * uPresence;\n    if (tr.cover > 0.0) {\n      tr.mode = 1.0;\n      tr.p = ro + rd * closestT;\n      tr.n = normalAt(tr.p);\n    }\n    return tr;\n  }\n  tr.mode = 2.0;\n  tr.p = ro + rd * t;\n  tr.n = normalAt(tr.p);\n  return tr;\n}\n\n" +
"void traceInterior(inout Trace tr, vec3 rd, float eps) {\n  vec3 inside = refract(rd, tr.n, 1.0 / uIor);\n  vec3 q = tr.p + inside * eps * 4.0;\n  vec3 exitDir = inside;\n  bool escaped = false;\n  for (int bounce = 0; bounce < 3; bounce++) {\n    for (int i = 0; i < 64; i++) {\n      float d = map(q);\n      if (d > -eps) break;\n      float stepLength = max(-d * 0.9, eps);\n      q += inside * stepLength;\n      tr.travel += stepLength;\n    }\n    vec3 n2 = normalAt(q);\n    tr.exitNormal = n2;\n    vec3 out1 = refract(inside, -n2, uIor);\n    if (dot(out1, out1) > 0.0) {\n      exitDir = out1;\n      escaped = true;\n      break;\n    }\n    inside = reflect(inside, -n2);\n    q += inside * eps * 4.0;\n    tr.bounces += 1.0;\n  }\n  if (!escaped) exitDir = inside;\n  if (exitDir.z > -0.2) exitDir = normalize(vec3(exitDir.xy, -0.2 - abs(exitDir.z)));\n  tr.q = q;\n  tr.inside = inside;\n  tr.exitDir = exitDir;\n  tr.escaped = escaped ? 1.0 : 0.0;\n}\n\n" +
"float bandOf(float cosi, float scatter) {\n  return max(smoothstep(0.42, 0.12, cosi), smoothstep(0.06, 0.24, scatter));\n}\n\n" +
"vec4 shadeTrace(Trace tr, vec3 rd, vec4 background, vec4 tone, vec2 w, vec2 tx, vec2 ty, vec2 rx, vec2 ry) {\n  if (tr.mode < 0.5) return background;\n  vec3 mirrorDir = reflect(rd, tr.n);\n  if (tr.mode < 1.5) {\n    vec4 edgeTone = tone * uReflection * 0.8 + light(mirrorDir, uReflection) * 0.5;\n    return mix(background, edgeTone + background * (1.0 - edgeTone.a), tr.cover * 0.7);\n  }\n  float cosi = clamp(-dot(rd, tr.n), 0.0, 1.0);\n  float f0 = pow((uIor - 1.0) / (uIor + 1.0), 2.0);\n  float fresnel = f0 + (1.0 - f0) * pow(1.0 - cosi, 5.0);\n  float band = bandOf(cosi, (length(tx) + length(ty)) / max(uBound, 1.0));\n\n  vec4 mirror = tone * uReflection;\n  vec4 transmitted = tone;\n  if (band < 1.0) {\n    mirror = mirrorDir.z < -0.0005 ? frosted(landing(tr.p, mirrorDir, w), rx, ry) * uReflection : light(mirrorDir, uReflection);\n    vec2 hitT = landing(tr.q, tr.exitDir, w);\n    vec4 green = frosted(hitT, tx, ty);\n    vec4 red = green;\n    vec4 blue = green;\n    if (tr.escaped > 0.5 && uDispersion > 0.0) {\n      vec3 spread = vec3(-1.0, 0.0, 1.0) * uDispersion * 0.06;\n      vec3 dirR = refract(tr.inside, -tr.exitNormal, uIor + spread.x);\n      vec3 dirB = refract(tr.inside, -tr.exitNormal, uIor + spread.z);\n      if (dot(dirR, dirR) > 0.0 && dirR.z < -0.2) red = frosted(landing(tr.q, dirR, hitT), tx, ty);\n      if (dot(dirB, dirB) > 0.0 && dirB.z < -0.2) blue = frosted(landing(tr.q, dirB, hitT), tx, ty);\n    }\n    vec2 factors = lighting(hitT, 0.0);\n    red = shade(red, factors);\n    green = shade(green, factors);\n    blue = shade(blue, factors);\n    transmitted = mix(vec4(red.r, green.g, blue.b, green.a), tone, band);\n    mirror = mix(mirror, tone * uReflection, band);\n  }\n\n" +
"  vec3 tint = pow(max(uTint.rgb, vec3(0.001)), vec3(uTint.a * tr.travel / max(uBound, 1.0)));\n  transmitted.rgb *= tint;\n  float body = (1.0 - dot(tint, vec3(0.3333))) * 0.7;\n  transmitted += vec4(uTint.rgb * body, body) * (1.0 - transmitted.a);\n\n" +
"  vec4 reflected = mirrorDir.z < -0.0005 ? mirror * fresnel : light(mirrorDir, uReflection * fresnel);\n  vec4 glass = reflected + transmitted * (1.0 - reflected.a);\n  float edge = 1.0 - smoothstep(0.04, 0.3, cosi);\n  glass = mix(glass, mirror + background * (1.0 - mirror.a), edge);\n  vec2 facing = normalize(vec2(-0.42, 0.55));\n  float rimLight = pow(1.0 - cosi, 3.0) * (0.25 + 0.75 * abs(dot(normalize(tr.n.xy + 1e-5), facing))) * 0.55 * uReflection;\n  rimLight *= smoothstep(0.0, 0.08, cosi);\n  glass = vec4(rimLight) + glass * (1.0 - rimLight);\n  return mix(background, glass, uPresence);\n}\n\n" +
"void main() {\n  if (uPass > 0.5) {\n    float caustic;\n    float dark = shadowAt(uShadowBox.xy + gl_FragCoord.xy / uShadowSize * uShadowBox.zw, caustic);\n    fragColor = vec4(dark / 0.42, caustic * 0.5, 0.0, 1.0);\n    return;\n  }\n  vec2 w = gl_FragCoord.xy / uRatio;\n  vec3 camera = vec3(uView * 0.5, uFocal);\n  vec3 ro = camera;\n  vec3 rd = normalize(vec3(w, 0.0) - camera);\n  float pixel = 1.0 / uRatio;\n  float eps = 0.25 * pixel;\n\n" +
"  Trace tr = traceSurface(ro, rd, eps, pixel);\n  if (tr.mode > 1.5) traceInterior(tr, rd, eps);\n  vec2 hitT = tr.mode > 1.5 ? landing(tr.q, tr.exitDir, w) : w;\n  vec2 hitR = tr.mode > 0.5 ? landing(tr.p, reflect(rd, tr.n), w) : w;\n  vec2 tx = dFdx(hitT);\n  vec2 ty = dFdy(hitT);\n  vec2 rx = dFdx(hitR);\n  vec2 ry = dFdy(hitR);\n  vec2 wx = dFdx(w);\n  vec2 wy = dFdy(w);\n\n" +
"  vec4 background = shade(content(w, wx, wy), lighting(w, 1.0));\n  vec4 tone = tr.mode > 0.5 ? content(uCenter.xy, vec2(uBound * 1.4, 0.0), vec2(0.0, uBound * 1.4)) : vec4(0.0);\n  vec4 color = shadeTrace(tr, rd, background, tone, w, tx, ty, rx, ry);\n  " + (supersample ? SUPERSAMPLE : "") + "\n  fragColor = color;\n}";
  }

  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

  function parseColor(value) {
    var text = String(value || "").trim();
    var hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
    if (hex) {
      var full = hex[1].length === 3 ? hex[1].replace(/./g, function (d) { return d + d; }) : hex[1];
      return [0, 2, 4].map(function (i) { return parseInt(full.slice(i, i + 2), 16) / 255; }).concat(1);
    }
    var rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i.exec(text);
    if (rgb) {
      var alpha = rgb[4] === undefined ? 1 : rgb[4].charAt(rgb[4].length - 1) === "%" ? parseFloat(rgb[4]) / 100 : parseFloat(rgb[4]);
      return [rgb[1], rgb[2], rgb[3]].map(function (c) { return clamp(parseFloat(c) / 255, 0, 1); }).concat(clamp(alpha, 0, 1));
    }
    return null;
  }

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  function smoother(t) { var x = clamp(t, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); }

  function quaternion(x, y, z) {
    var cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2);
    var cz = Math.cos(z / 2), sz = Math.sin(z / 2);
    return [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz];
  }

  function multiply(a, b) {
    return [
      a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
      a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
      a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
      a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
    ];
  }

  function slerp(a, b, t) {
    var dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    var target = dot < 0 ? b.map(function (v) { return -v; }) : b;
    dot = Math.abs(dot);
    if (dot > 0.9995) {
      var mixed = a.map(function (v, i) { return v + (target[i] - v) * t; });
      var len = Math.hypot(mixed[0], mixed[1], mixed[2], mixed[3]);
      return mixed.map(function (v) { return v / len; });
    }
    var theta = Math.acos(dot), sin = Math.sin(theta);
    var wa = Math.sin((1 - t) * theta) / sin, wb = Math.sin(t * theta) / sin;
    return a.map(function (v, i) { return v * wa + target[i] * wb; });
  }

  function driftAt(clock, size) {
    return [
      Math.sin(clock * 0.37) * size * 0.35 + Math.sin(clock * 0.71 + 1.3) * size * 0.12,
      Math.sin(clock * 0.29 + 0.8) * size * 0.2 + Math.cos(clock * 0.53) * size * 0.08
    ];
  }

  function toMatrix(q) {
    var x = q[0], y = q[1], z = q[2], w = q[3];
    return [
      1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w),
      2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w),
      2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)
    ];
  }

  function mountFluidGlass(container, props) {
    var s = {
      text: String(props.text == null ? "Look closer." : props.text),
      textColor: props.textColor, fontFamily: props.fontFamily, fontWeight: props.fontWeight || 600,
      fontSize: props.fontSize, src: props.src, fit: props.fit || "cover",
      background: parseColor(props.background || "transparent") || [0, 0, 0, 0],
      shape: SHAPES.indexOf(props.shape) >= 0 ? props.shape : "torus",
      cycle: (Array.isArray(props.shapes) && props.shapes.length ? props.shapes.filter(function (n) { return SHAPES.indexOf(n) >= 0; }) : SHAPES),
      size: Math.max(16, props.size == null ? 260 : props.size),
      ior: 1 + 0.5 * clamp(props.refraction == null ? 1 : props.refraction, 0, 2),
      dispersion: clamp(props.dispersion == null ? 0.35 : props.dispersion, 0, 1),
      reflection: clamp(props.reflection == null ? 1 : props.reflection, 0, 2),
      frost: clamp(props.frost || 0, 0, 1),
      color: parseColor(props.color || "#ffffff") || [1, 1, 1, 1],
      tint: clamp(props.tint || 0, 0, 1),
      shadow: clamp(props.shadow == null ? 0.5 : props.shadow, 0, 1),
      elevation: clamp(props.elevation == null ? 0.4 : props.elevation, 0, 3),
      interaction: props.interaction || "follow",
      smoothness: clamp(props.smoothness == null ? 0.5 : props.smoothness, 0, 1),
      wobble: clamp(props.wobble == null ? 0.5 : props.wobble, 0, 1),
      spin: props.spin == null ? 0.3 : props.spin,
      idle: props.idle !== false,
      morphOnClick: props.morphOnClick !== false,
      position: [clamp(props.position ? props.position[0] : 0.5, 0, 1), clamp(props.position ? props.position[1] : 0.5, 0, 1)],
      intro: props.intro !== false,
      maxRatio: clamp(props.maxDevicePixelRatio == null ? 2 : props.maxDevicePixelRatio, 0.5, 3)
    };

    var canvas = document.createElement("canvas");
    canvas.className = "fluid-glass__canvas";
    canvas.setAttribute("aria-hidden", "true");
    var handle = document.createElement("div");
    handle.className = "fluid-glass__handle";
    handle.setAttribute("aria-hidden", "true");
    container.classList.add("fluid-glass");
    container.setAttribute("data-interaction", s.interaction);
    if (s.morphOnClick) container.setAttribute("data-clickable", "");
    container.appendChild(canvas);
    container.appendChild(handle);

    var gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) { canvas.remove(); handle.remove(); return { destroy: function () {} }; }
    var parallel = gl.getExtension("KHR_parallel_shader_compile");
    var vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    var programs = new Map();
    var view = { width: 1, height: 1, ratio: 1 };

    function request(name) {
      var key = name === "content" ? name : name + ">" + (view.ratio < 1.75 ? 1 : 0);
      if (programs.has(key)) return programs.get(key);
      var parts = key.split(">");
      var fragment = compile(gl, gl.FRAGMENT_SHADER, key === "content" ? CONTENT : fragmentFor(parts[0], parts[1], parts[2] === "1"));
      var program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      var entry = { program: program, fragment: fragment, uniforms: null, failed: false };
      programs.set(key, entry);
      return entry;
    }

    function ready(entry) {
      if (entry.failed) return false;
      if (entry.uniforms) return true;
      if (parallel && !gl.getProgramParameter(entry.program, parallel.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(entry.program, gl.LINK_STATUS)) {
        console.error(gl.getShaderInfoLog(entry.fragment) || gl.getProgramInfoLog(entry.program));
        entry.failed = true;
        return false;
      }
      var uniforms = {};
      var count = gl.getProgramParameter(entry.program, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < count; i++) {
        var info = gl.getActiveUniform(entry.program, i);
        if (info) uniforms[info.name] = gl.getUniformLocation(entry.program, info.name);
      }
      entry.uniforms = uniforms;
      return true;
    }

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var vao = gl.createVertexArray();
    function makeTexture() {
      var texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      gl.generateMipmap(gl.TEXTURE_2D);
      return texture;
    }
    var mediaTexture = makeTexture();
    var textTexture = makeTexture();
    var shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_SIZE, SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    var shadowTarget = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowMap, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    var textCanvas = document.createElement("canvas");
    var media = { src: null, clip: null, image: null, ready: false, width: 1, height: 1 };
    var textState = { key: "", ready: false };

    var pointer = { x: 0, y: 0, inside: false, down: false, grabbed: false, offsetX: 0, offsetY: 0, startX: 0, startY: 0 };
    var body = { x: 0, y: 0, vx: 0, vy: 0, spin: 0, ripple: 0, dirX: 1, dirY: 0, anchorX: 0, anchorY: 0 };
    var spring = { stretch: 1, vstretch: 0, tiltX: 0, vtiltX: 0, tiltY: 0, vtiltY: 0, scale: 1, vscale: 0 };
    var placed = false, flying = false;
    var morph = { from: s.shape, to: s.shape, t: 1, pending: null };
    var requested = s.shape;
    var presence = s.intro && !reduced ? 0 : 1;
    var time = 0, idleClock = Math.random() * 20, raf = 0, disposed = false, last = 0, tick = 0;
    var pace = 1000 / 60, skipped = 0, calm = false, visible = true;
    var pageVisible = document.visibilityState !== "hidden";
    var lost = false, current = null, resizePending = false;

    function drawText() {
      var computed = getComputedStyle(container);
      var family = s.fontFamily || computed.fontFamily || "sans-serif";
      var fill = s.textColor || computed.color || "#ffffff";
      var width = canvas.width, height = canvas.height;
      var key = [s.text, family, fill, s.fontWeight, s.fontSize, width, height].join("|");
      if (key === textState.key) return;
      textState.key = key;
      textCanvas.width = width;
      textCanvas.height = height;
      var ctx = textCanvas.getContext("2d");
      ctx.clearRect(0, 0, width, height);
      var lines = s.text.split("\n");
      if (s.text.trim()) {
        var ratio = view.ratio;
        var font = function (px) { return s.fontWeight + " " + px + "px " + family; };
        var px = s.fontSize ? s.fontSize * ratio : height * 0.36;
        if (!s.fontSize) {
          ctx.font = font(100);
          var widest = 1;
          lines.forEach(function (line) { widest = Math.max(widest, ctx.measureText(line).width); });
          px = Math.min((width * 0.84 * 100) / widest, (height * 0.64) / (lines.length * 1.02));
        }
        ctx.font = font(px);
        ctx.fillStyle = fill;
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        if ("letterSpacing" in ctx) ctx.letterSpacing = (-0.03 * px) + "px";
        var metrics = ctx.measureText("Hg");
        var ascent = metrics.actualBoundingBoxAscent || px * 0.72;
        var descent = metrics.actualBoundingBoxDescent || px * 0.2;
        var lineHeight = px * 1.02;
        var total = lineHeight * (lines.length - 1) + ascent + descent;
        var y = (height - total) / 2 + ascent;
        lines.forEach(function (line) { ctx.fillText(line, width / 2, y); y += lineHeight; });
      }
      gl.bindTexture(gl.TEXTURE_2D, textTexture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      textState.ready = Boolean(s.text.trim());
    }

    function releaseClip() {
      if (!media.clip) return;
      media.clip.pause();
      media.clip.removeAttribute("src");
      media.clip.load();
      media.clip = null;
    }

    function loadMedia() {
      if (s.src === media.src) return;
      releaseClip();
      media.src = s.src;
      media.ready = false;
      media.image = null;
      if (!s.src) return;
      if (VIDEO.test(s.src)) {
        var clip = document.createElement("video");
        clip.crossOrigin = "anonymous";
        clip.muted = true; clip.loop = true; clip.playsInline = true; clip.autoplay = true; clip.preload = "auto";
        clip.src = s.src;
        clip.addEventListener("loadeddata", function () {
          if (media.clip !== clip) return;
          media.width = clip.videoWidth || 1;
          media.height = clip.videoHeight || 1;
          media.ready = true;
          wake();
        });
        clip.play().catch(function () {});
        media.clip = clip;
      } else {
        var image = new Image();
        image.crossOrigin = "anonymous";
        image.decoding = "async";
        image.onload = function () {
          if (disposed || media.image !== image) return;
          media.width = image.naturalWidth || 1;
          media.height = image.naturalHeight || 1;
          gl.bindTexture(gl.TEXTURE_2D, mediaTexture);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.generateMipmap(gl.TEXTURE_2D);
          media.ready = true;
          wake();
        };
        image.src = s.src;
        media.image = image;
      }
    }

    function radius() { return Math.min(s.size / 2, Math.min(view.width, view.height) * 0.36); }

    function applyResize() {
      var rect = container.getBoundingClientRect();
      var cssWidth = Math.max(1, rect.width), cssHeight = Math.max(1, rect.height);
      var ratio = Math.min(window.devicePixelRatio || 1, s.maxRatio, Math.sqrt(PIXEL_BUDGET / (cssWidth * cssHeight)));
      var width = Math.max(1, Math.round(cssWidth * ratio)), height = Math.max(1, Math.round(cssHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      view.width = cssWidth; view.height = cssHeight; view.ratio = width / cssWidth;
      if (!placed) {
        body.x = s.position[0] * cssWidth;
        body.y = s.position[1] * cssHeight;
        body.anchorX = body.x;
        body.anchorY = body.y;
        placed = true;
      } else if (s.interaction === "drag") {
        var edge = radius() * 1.08;
        body.anchorX = clamp(body.anchorX, edge, Math.max(edge, cssWidth - edge));
        body.anchorY = clamp(body.anchorY, edge, Math.max(edge, cssHeight - edge));
      }
      drawText();
    }

    function resize() { resizePending = true; wake(); }

    function bindContent(u) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mediaTexture);
      gl.uniform1i(u.uMedia, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textTexture);
      gl.uniform1i(u.uText, 1);
      gl.uniform2f(u.uView, view.width, view.height);
      gl.uniform1f(u.uRatio, view.ratio);
      var rect = [0, 0, 1, 1];
      if (media.ready) {
        var boxRatio = view.width / view.height, mediaRatio = media.width / media.height;
        if ((mediaRatio > boxRatio) === (s.fit !== "contain")) {
          var w = mediaRatio / boxRatio;
          rect = [(1 - w) / 2, 0, w, 1];
        } else {
          var h = boxRatio / mediaRatio;
          rect = [0, (1 - h) / 2, 1, h];
        }
      }
      gl.uniform4f(u.uMediaRect, rect[0], rect[1], rect[2], rect[3]);
      gl.uniform1f(u.uMediaOn, media.ready ? 1 : 0);
      gl.uniform1f(u.uTextOn, textState.ready ? 1 : 0);
      var bg = s.background;
      gl.uniform4f(u.uBackground, bg[0] * bg[3], bg[1] * bg[3], bg[2] * bg[3], bg[3]);
    }

    function settle() {
      var size = radius();
      var drift = s.idle && !reduced ? driftAt(idleClock, size) : [0, 0];
      var edge = size * 1.08;
      body.anchorX = clamp(body.x, edge, Math.max(edge, view.width - edge)) - drift[0];
      body.anchorY = clamp(body.y, edge, Math.max(edge, view.height - edge)) - drift[1];
    }

    function step(key, target, omega, zeta, dt) {
      var velocity = "v" + key;
      var steps = Math.max(1, Math.ceil(dt / (1 / 240)));
      var h = dt / steps;
      for (var i = 0; i < steps; i++) {
        spring[velocity] += (omega * omega * (target - spring[key]) - 2 * zeta * omega * spring[velocity]) * h;
        spring[key] += spring[velocity] * h;
      }
      var settled = Math.abs(target - spring[key]) < 0.0005 && Math.abs(spring[velocity]) < 0.002;
      if (settled) { spring[key] = target; spring[velocity] = 0; }
      return !settled;
    }

    function frame(now) {
      raf = 0;
      if (resizePending) { resizePending = false; applyResize(); }
      if (lost) return;
      var gap = now - tick;
      tick = now;
      if (gap > 2 && gap < 100) pace += (gap - pace) * 0.1;
      if (calm && skipped < Math.round(12 / pace) - 1) {
        skipped += 1;
        if (visible && pageVisible) raf = requestAnimationFrame(frame);
        return;
      }
      skipped = 0;
      var dt = clamp((now - last) / 1000 || 0, 0, 0.05);
      last = Math.max(last, now);
      time += dt;
      var busy = false;

      if (s.shape !== requested) { requested = s.shape; morph.pending = s.shape; }
      if (morph.pending && morph.t >= 1) {
        var entry0 = request(morph.to + ">" + morph.pending);
        if (ready(entry0)) {
          request(morph.pending + ">" + morph.pending);
          morph.from = morph.to;
          morph.to = morph.pending;
          morph.pending = null;
          morph.t = 0;
          spring.vstretch -= 2.5 * s.wobble;
        }
        busy = true;
      }
      if (morph.t < 1) { morph.t = Math.min(1, morph.t + dt / (reduced ? 0.35 : 0.85)); busy = true; }
      if (s.morphOnClick && s.cycle.length > 1 && !morph.pending) {
        var index = s.cycle.indexOf(morph.to);
        request(morph.to + ">" + s.cycle[(index + 1) % s.cycle.length]);
      }

      var size = radius();
      if (!pointer.grabbed && s.interaction !== "drag") {
        body.anchorX = s.position[0] * view.width;
        body.anchorY = s.position[1] * view.height;
      }
      var drifting = s.idle && !reduced;
      if (drifting && !pointer.grabbed) { idleClock += dt; busy = true; }
      var drift = drifting ? driftAt(idleClock, size) : [0, 0];
      var goalX = body.anchorX + drift[0];
      var goalY = body.anchorY + drift[1];
      if (s.interaction === "follow" && pointer.inside) { goalX = pointer.x; goalY = pointer.y; }
      var omega = (pointer.grabbed ? 34 : 24) * Math.pow(0.18, s.smoothness) * (reduced ? 1.6 : 1);
      var substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
      var h = dt / substeps;
      if (pointer.grabbed) {
        goalX = pointer.x - pointer.offsetX;
        goalY = pointer.y - pointer.offsetY;
        flying = false;
      }
      if (flying) {
        var edge = size * 1.08;
        for (var k = 0; k < substeps; k++) {
          body.x += body.vx * h;
          body.y += body.vy * h;
          var friction = Math.exp(-h * 1.4);
          body.vx *= friction;
          body.vy *= friction;
          if (body.x < edge || body.x > view.width - edge) {
            body.x = clamp(body.x, edge, Math.max(edge, view.width - edge));
            spring.vstretch -= Math.min(4, Math.abs(body.vx) * 0.0016) * s.wobble;
            body.vx *= -0.62;
          }
          if (body.y < edge || body.y > view.height - edge) {
            body.y = clamp(body.y, edge, Math.max(edge, view.height - edge));
            spring.vstretch -= Math.min(4, Math.abs(body.vy) * 0.0016) * s.wobble;
            body.vy *= -0.62;
          }
        }
        if (Math.hypot(body.vx, body.vy) < 30) { flying = false; settle(); }
        busy = true;
      } else {
        for (var m = 0; m < substeps; m++) {
          body.vx += (omega * omega * (goalX - body.x) - 2 * 0.86 * omega * body.vx) * h;
          body.vy += (omega * omega * (goalY - body.y) - 2 * 0.86 * omega * body.vy) * h;
          body.x += body.vx * h;
          body.y += body.vy * h;
        }
        if (Math.abs(goalX - body.x) + Math.abs(goalY - body.y) > 0.05 || Math.hypot(body.vx, body.vy) > 0.5) busy = true;
      }

      var speed = Math.hypot(body.vx, body.vy);
      if (speed > 1) { body.dirX = body.vx / speed; body.dirY = body.vy / speed; }
      var stretchTarget = 1 + clamp(speed / 1800, 0, 0.55) * s.wobble * (reduced ? 0 : 1);
      busy = step("stretch", stretchTarget, 13, 0.32, dt) || busy;
      var tiltGain = reduced ? 0 : 0.00045;
      busy = step("tiltX", clamp(body.vy * tiltGain, -0.7, 0.7), 9, 0.5, dt) || busy;
      busy = step("tiltY", clamp(body.vx * tiltGain, -0.7, 0.7), 9, 0.5, dt) || busy;
      if (!reduced && (morph.to === "blob" || (morph.from === "blob" && morph.t < 1))) busy = true;
      if (!reduced && s.spin) { body.spin += dt * s.spin; busy = true; }
      var key = morph.t < 1 ? morph.from + ">" + morph.to : morph.to + ">" + morph.to;
      var entry = request(key);
      if (ready(entry)) current = entry; else busy = true;
      if (current) {
        if (presence < 1) { presence = Math.min(1, presence + dt / 0.5); busy = true; }
        busy = step("scale", 1, 11, 0.52, dt) || busy;
      }
      body.ripple += ((morph.t < 1 ? 0.05 * s.wobble * Math.sin(Math.PI * morph.t) : 0) - body.ripple) * (1 - Math.exp(-dt / 0.08));

      if (media.clip && media.ready && !media.clip.paused) {
        gl.bindTexture(gl.TEXTURE_2D, mediaTexture);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, media.clip);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.generateMipmap(gl.TEXTURE_2D);
        busy = true;
      }

      if (!current) {
        var fallback = request("content");
        if (ready(fallback)) {
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.useProgram(fallback.program);
          gl.bindVertexArray(vao);
          bindContent(fallback.uniforms);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        if (visible && pageVisible) raf = requestAnimationFrame(frame);
        return;
      }

      var eased = smoother(morph.t);
      var extent = EXTENT[morph.from] + (EXTENT[morph.to] - EXTENT[morph.from]) * eased;
      var unit = size / extent;
      var scale = Math.max(0.001, spring.scale);
      var qa = quaternion(BASE[morph.from][0], BASE[morph.from][1], BASE[morph.from][2]);
      var qb = quaternion(BASE[morph.to][0], BASE[morph.to][1], BASE[morph.to][2]);
      var orientation = slerp(qa, qb, eased);
      var tumble = SPIN[morph.from][0] + (SPIN[morph.to][0] - SPIN[morph.from][0]) * eased;
      var sway = SPIN[morph.from][1] + (SPIN[morph.to][1] - SPIN[morph.from][1]) * eased;
      var angle = body.spin % (Math.PI * 2);
      var turnY = slerp([0, 0, 0, 1], quaternion(0, angle, 0), tumble);
      var turnZ = slerp([0, 0, 0, 1], quaternion(0, 0, angle), sway);
      orientation = multiply(multiply(quaternion(Math.sin(body.spin * 0.6) * 0.18 * tumble, 0, 0), turnY), orientation);
      orientation = multiply(turnZ, orientation);
      orientation = multiply(quaternion(spring.tiltX, spring.tiltY, 0), orientation);
      var r = toMatrix(orientation);
      var sx = Math.max(0.2, spring.stretch);
      var q = 1 / Math.sqrt(sx);
      var ux = body.dirX, uy = -body.dirY;
      var inv = [
        1 / q + (1 / sx - 1 / q) * ux * ux, (1 / sx - 1 / q) * ux * uy, 0,
        (1 / sx - 1 / q) * ux * uy, 1 / q + (1 / sx - 1 / q) * uy * uy, 0,
        0, 0, 1 / q
      ];
      var transposeR = [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]];
      var combined = new Float32Array(9);
      for (var col = 0; col < 3; col++) {
        for (var row = 0; row < 3; row++) {
          var sum = 0;
          for (var kk = 0; kk < 3; kk++) sum += transposeR[kk * 3 + row] * inv[col * 3 + kk];
          combined[col * 3 + row] = sum / (unit * scale);
        }
      }
      var minScale = Math.min(sx, q), maxScale = Math.max(sx, q);
      var focal = Math.max(view.width, view.height) * 1.6;
      var height = unit * (0.35 + s.elevation);
      var worldY = view.height - body.y;
      var cx = view.width / 2 + (body.x - view.width / 2) * ((focal - height) / focal);
      var cy = view.height / 2 + (worldY - view.height / 2) * ((focal - height) / focal);

      var reach = size * scale * 2;
      handle.style.width = reach.toFixed(1) + "px";
      handle.style.height = reach.toFixed(1) + "px";
      handle.style.transform = "translate3d(" + (body.x - reach / 2).toFixed(1) + "px, " + (body.y - reach / 2).toFixed(1) + "px, 0)";

      var u = current.uniforms;
      gl.useProgram(current.program);
      gl.bindVertexArray(vao);
      bindContent(u);
      gl.uniform1f(u.uFocal, focal);
      gl.uniform3f(u.uCenter, cx, cy, height);
      gl.uniformMatrix3fv(u.uInverse, false, combined);
      gl.uniform1f(u.uScale, unit * scale * minScale);
      var bound = size * scale * maxScale * 1.08 + 2;
      gl.uniform1f(u.uBound, bound);
      gl.uniform1f(u.uMorph, eased);
      gl.uniform1f(u.uRipple, body.ripple);
      gl.uniform1f(u.uTime, reduced ? 0 : time);
      gl.uniform1f(u.uIor, s.ior);
      gl.uniform1f(u.uDispersion, s.dispersion);
      gl.uniform1f(u.uReflection, s.reflection);
      gl.uniform1f(u.uFrost, s.frost);
      gl.uniform4f(u.uTint, s.color[0], s.color[1], s.color[2], s.tint * 1.6);
      gl.uniform1f(u.uShadow, s.shadow);
      var light = [-0.42, 0.55, 1];
      var lightLen = Math.hypot(light[0], light[1], light[2]);
      gl.uniform3f(u.uLight, light[0] / lightLen, light[1] / lightLen, light[2] / lightLen);
      gl.uniform1f(u.uPresence, presence);
      var footprint = bound * 1.6 * (SHADOW_SIZE / (SHADOW_SIZE - 6)) + 1;
      var footX = cx + (light[0] / light[2]) * height;
      var footY = cy + (light[1] / light[2]) * height;
      gl.uniform4f(u.uShadowBox, footX - footprint, footY - footprint, footprint * 2, footprint * 2);
      gl.uniform2f(u.uShadowSize, SHADOW_SIZE, SHADOW_SIZE);
      gl.uniform1i(u.uShadowMap, 2);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, null);
      if (s.shadow > 0) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget);
        gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
        gl.uniform1f(u.uPass, 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, shadowMap);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(u.uPass, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      calm = !pointer.grabbed && !flying && morph.t >= 1 && !morph.pending && presence >= 1 &&
        Math.abs(s.spin) <= 1 && Math.hypot(body.vx, body.vy) < 120 &&
        Math.abs(spring.vstretch) + Math.abs(spring.vtiltX) + Math.abs(spring.vtiltY) + Math.abs(spring.vscale) < 0.05;
      if (busy && visible && pageVisible) raf = requestAnimationFrame(frame);
    }

    function wake() {
      if (raf || lost || !visible || !pageVisible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function locate(event) {
      var rect = container.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        inside: event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom
      };
    }

    function onPointerMove(event) {
      var spot = locate(event);
      pointer.x = spot.x; pointer.y = spot.y; pointer.inside = spot.inside;
      if (spot.inside || pointer.grabbed) calm = false;
      wake();
    }
    function onPointerDown(event) {
      var spot = locate(event);
      if (!spot.inside) return;
      pointer.x = spot.x; pointer.y = spot.y; pointer.inside = true; pointer.down = true;
      var near = Math.hypot(spot.x - body.x, spot.y - body.y) < radius() * 1.1;
      if (s.interaction === "drag" && near) {
        pointer.grabbed = true;
        container.setAttribute("data-grabbing", "");
        flying = false;
        pointer.offsetX = spot.x - body.x;
        pointer.offsetY = spot.y - body.y;
      }
      pointer.startX = spot.x; pointer.startY = spot.y;
      calm = false;
      wake();
    }
    function onPointerUp(event) {
      if (!pointer.down) return;
      pointer.down = false;
      var spot = locate(event);
      var moved = Math.hypot(spot.x - pointer.startX, spot.y - pointer.startY) > 6;
      var near = Math.hypot(spot.x - body.x, spot.y - body.y) < radius() * 1.1;
      if (pointer.grabbed) {
        pointer.grabbed = false;
        container.removeAttribute("data-grabbing");
        flying = Math.hypot(body.vx, body.vy) > 60;
        if (!flying) settle();
      }
      if (!moved && near && spot.inside) {
        spring.vstretch -= 3 * s.wobble;
        if (s.morphOnClick && s.cycle.length > 1) {
          var index = s.cycle.indexOf(morph.pending || morph.to);
          morph.pending = s.cycle[(index + 1) % s.cycle.length];
        }
      }
      if (event.pointerType !== "mouse") pointer.inside = false;
      calm = false;
      wake();
    }
    function onLeave() {
      calm = false;
      pointer.inside = false;
      pointer.down = false;
      if (pointer.grabbed) {
        pointer.grabbed = false;
        container.removeAttribute("data-grabbing");
        settle();
      }
      wake();
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onLeave, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);

    function onLost(event) { event.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; }
    canvas.addEventListener("webglcontextlost", onLost);

    var resizeObserver = new ResizeObserver(function () { resize(); wake(); });
    resizeObserver.observe(container);
    function playback() {
      if (!media.clip) return;
      if (visible && pageVisible) media.clip.play().catch(function () {});
      else media.clip.pause();
    }
    var intersection = new IntersectionObserver(function (entries) {
      visible = entries.some(function (e) { return e.isIntersecting; });
      playback();
      wake();
    });
    intersection.observe(container);
    function onVisibility() { pageVisible = document.visibilityState !== "hidden"; playback(); wake(); }
    document.addEventListener("visibilitychange", onVisibility);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (disposed) return;
        textState.key = "";
        drawText();
        wake();
      });
    }

    resize();
    request("content");
    request(s.shape + ">" + s.shape);
    loadMedia();
    wake();

    return {
      destroy: function () {
        disposed = true;
        cancelAnimationFrame(raf);
        resizeObserver.disconnect();
        intersection.disconnect();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onLeave);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        document.removeEventListener("visibilitychange", onVisibility);
        canvas.removeEventListener("webglcontextlost", onLost);
        releaseClip();
        if (!gl.isContextLost()) {
          programs.forEach(function (entry) { gl.deleteProgram(entry.program); gl.deleteShader(entry.fragment); });
          gl.deleteShader(vertex);
          gl.deleteTexture(mediaTexture);
          gl.deleteTexture(textTexture);
          gl.deleteTexture(shadowMap);
          gl.deleteFramebuffer(shadowTarget);
          gl.deleteVertexArray(vao);
        }
        canvas.remove();
        handle.remove();
      }
    };
  }

  // Contact: the glass lens with the headline, using the requested settings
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
