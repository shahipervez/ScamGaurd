/**
 * AETHER, alive. One portrait, one map of its strands (see tools/aether-maps.py) and two small WebGL 2 programs:
 * the body, where every strand drifts along its own line, and the dust that travels on the same lines.
 * Decoration only. Everything AETHER says is ordinary text on the page.
 */
export type Mood = "rest" | "listen" | "think" | "speak";
export interface Look { mood: Mood; tint: string; strength: number }
/** Where the core sits on the canvas (0 to 1), and how wide the portrait is compared with the canvas. */
export interface Frame { x: number; y: number; zoom: number; eyes: boolean }

const CORE = [0.517, 0.4996] as const;
const HEAD = [0.5165, 0.2357] as const;
const DUST = 9000, WORDS = 2600;

const SHARED = `#version 300 es
precision highp float;
uniform sampler2D uMap; uniform vec2 uRes, uAim, uAnchor, uPointer; uniform float uWide, uAspect, uTime, uInhale, uSpeak, uStrength; uniform vec3 uTint;
const vec2 CORE = vec2(${CORE.join(",")});
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 away(vec2 p) { return vec2(p.x - CORE.x, (p.y - CORE.y) * uAspect); }
`;

const BODY_V = `#version 300 es
in vec2 aAt; void main() { gl_Position = vec4(aAt, 0.0, 1.0); }`;

const BODY_F = `${SHARED}
uniform sampler2D uPortrait; uniform vec2 uGaze; uniform float uOpen, uThink; out vec4 colour;
const vec2 EYES = vec2(0.4976, 0.5354); const float EYE_Y = 0.2357;
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }
float spot(vec2 p, vec2 c, float r) { vec2 d = vec2(p.x - c.x, (p.y - c.y) * uAspect); return exp(-dot(d, d) / (r * r)); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 at = uAim + (px - uAnchor * uRes) / uWide * vec2(1.0, 1.0 / uAspect);
  // The near parts move more than the far ones when the pointer moves.
  vec2 q = at;
  for (int i = 0; i < 4; i++) q = at + uPointer * 0.016 * (textureLod(uMap, q, 0.0).b - 0.3) * vec2(1.0, 1.0 / uAspect);
  float near = texture(uMap, q).b;
  vec2 d = away(q); float r = length(d);
  float breath = sin(uTime * 0.85) * 0.5 + 0.5;
  q -= (q - CORE) * breath * 0.014 * near * exp(-r * r * 5.0);
  // Strands drift along themselves. Two copies, half a cycle apart, hide the moment one starts again.
  float still = max(max(spot(q, vec2(0.5165, EYE_Y), 0.075), spot(q, vec2(0.914, 0.448), 0.068)), spot(q, vec2(0.816, 0.552), 0.03));
  vec2 run = (texture(uMap, q).rg * 255.0 / 127.5 - 1.0) * vec2(1.0, 1.0 / uAspect) * (1.0 - min(1.0, still * 1.6));
  float dir = mix(1.0, -1.0, uInhale), far = mix(0.030, 0.052, near) * (1.0 + 0.5 * uSpeak + 0.5 * uThink);
  float t = uTime * 0.085 * dir + noise(q * 7.0) * 1.4;
  float a = fract(t), b = fract(t + 0.5);
  vec2 sway = vec2(noise(q * 5.0 + uTime * 0.12), noise(q * 5.0 + 9.0 - uTime * 0.1)) - 0.5;
  vec2 base = q + sway * 0.010 * near * smoothstep(0.05, 0.4, r) * (1.0 - still);
  // Eyes look around inside the hood.
  float hood = spot(q, vec2(0.5165, EYE_Y), 0.052);
  base -= uGaze * vec2(0.0075, 0.005) * hood;
  vec3 c = mix(texture(uPortrait, base - run * far * (a - 0.5)).rgb, texture(uPortrait, base - run * far * (b - 0.5)).rgb, abs(1.0 - 2.0 * a));
  float light = dot(c, vec3(0.299, 0.587, 0.114));
  // Lids.
  vec2 e = base; float ex = min(abs(e.x - EYES.x), abs(e.x - EYES.y));
  float inEye = smoothstep(0.036, 0.020, ex) * smoothstep(0.05, 0.03, abs(e.y - EYE_Y) * uAspect);
  float lid = smoothstep(0.024 * uOpen, 0.024 * uOpen - 0.007, abs(e.y - EYE_Y + ex * 0.12 * (1.0 - uOpen)) * uAspect);
  float shine = smoothstep(0.02, 0.16, c.b - c.r); // only the light of the eyes is covered, not the hood behind it
  c *= mix(1.0, lid, inEye * shine * step(uOpen, 0.985));
  // Its own light takes the colour of what it has found.
  float body = clamp(exp(-r * r * 26.0) * 1.35 + inEye * 1.2 + near * 0.55 * smoothstep(0.1, 0.5, light), 0.0, 1.0);
  vec3 lit = mix(uTint * light * 1.55, vec3(1.0), smoothstep(0.78, 1.0, light) * 0.8);
  c = mix(c, lit, body * uStrength);
  vec3 glow = mix(vec3(0.30, 0.62, 1.0), uTint, uStrength);
  // Speech leaves the core as rings of light on the strands; listening draws them in.
  float beat = fract(r * 2.1 - uTime * 0.42 * dir), ring = exp(-pow((beat - 0.5) * 5.0, 2.0));
  c += glow * light * near * ring * (0.80 * uSpeak + 0.55 * uInhale + 0.12) * smoothstep(0.95, 0.1, r);
  float heart = exp(-r * r * mix(90.0, 48.0, uSpeak * 0.6 + uThink * 0.4 + breath * 0.25));
  c += glow * heart * (0.10 + 0.16 * breath + 0.26 * uSpeak * (0.6 + 0.4 * sin(uTime * 9.0)) + 0.26 * uThink * (0.5 + 0.5 * sin(uTime * 5.0)));
  vec2 flare = vec2(ex, (e.y - EYE_Y) * uAspect);
  c += glow * (exp(-abs(flare.y) * 260.0 - ex * 26.0) * 0.42 + exp(-dot(flare, flare) * 1500.0) * 0.30) * uOpen * hood * (0.65 + 0.35 * breath + 0.5 * uSpeak);
  // Stars twinkle, each in its own time. A star is a point much brighter than what surrounds it.
  float around = dot(textureLod(uPortrait, base, 4.5).rgb, vec3(0.299, 0.587, 0.114));
  float star = smoothstep(0.10, 0.34, light - around) * (1.0 - near) * (1.0 - min(1.0, still * 2.5));
  c *= 1.0 + star * (0.12 + 0.34 * sin(uTime * 1.7 + noise(q * 9.0) * 22.0));
  // Where the painting ends, open sky goes on.
  vec2 edge = smoothstep(vec2(-0.01), vec2(0.13), at) * smoothstep(vec2(1.01), vec2(0.87), at);
  float inside = edge.x * edge.y;
  if (inside < 0.999) {
    vec2 g = at * vec2(1.0, uAspect) * 34.0, cell = floor(g), jitter = vec2(hash(cell), hash(cell + 7.0)) * 0.8 + 0.1;
    float dotted = smoothstep(0.075, 0.0, length(fract(g) - jitter)) * step(0.62, hash(cell + 3.0)) * (0.55 + 0.45 * sin(uTime * 1.3 + hash(cell + 5.0) * 6.28));
    vec3 sky = vec3(0.020, 0.032, 0.058) + vec3(0.05, 0.09, 0.15) * noise(at * 3.2 + 4.0) * noise(at * 7.0) + vec3(0.75, 0.86, 1.0) * dotted * 0.7;
    c = mix(sky, c, inside);
  }
  c += (hash(px + fract(uTime)) - 0.5) / 255.0;
  colour = vec4(c, 1.0);
}`;

const DUST_V = `${SHARED}
in vec2 aSeed; in vec4 aLuck; out vec4 vColour;
void main() {
  float life = fract(uTime * (0.035 + 0.05 * aLuck.x) * (1.0 + uSpeak) + aLuck.y);
  vec2 p = aSeed; float dir = mix(1.0, -1.0, uInhale);
  for (int i = 0; i < 9; i++) p += (textureLod(uMap, p, 0.0).rg * 255.0 / 127.5 - 1.0) * vec2(1.0, 1.0 / uAspect) * dir * 0.024 * life;
  // Listening pulls the nearest dust into the core.
  float pull = uInhale * smoothstep(0.65, 0.05, length(away(p))) * life * life;
  vec2 turn = away(p); p = mix(p, CORE + vec2(-turn.y, turn.x / uAspect) * 0.25 * (1.0 - life), pull);
  float near = textureLod(uMap, p, 0.0).b;
  p -= uPointer * 0.016 * (near - 0.3 + aLuck.z * 0.35) * vec2(1.0, 1.0 / uAspect);
  vec2 px = uAnchor * uRes + (p - uAim) * vec2(1.0, uAspect) * uWide;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  float size = mix(0.9, 2.6, aLuck.z * aLuck.z) + 5.0 * step(0.988, aLuck.w);
  gl_PointSize = max(1.0, size * uWide / 1150.0);
  float close = exp(-dot(away(p), away(p)) * 9.0);
  vec3 own = mix(vec3(0.72, 0.86, 1.0), vec3(0.42, 0.70, 1.0), close);
  float fade = sin(3.14159 * life) * (0.20 + 0.5 * close + 0.35 * uSpeak * near) * mix(1.0, 0.35, step(0.988, aLuck.w));
  vColour = vec4(mix(own, uTint, uStrength * (0.35 + 0.65 * close)), fade);
}`;
const WORD_V = `${SHARED}
in vec2 aFrom; in vec4 aLuck; uniform float uGone; out vec4 vColour;
void main() {
  float k = clamp((uGone - aLuck.x * 0.45) / 0.55, 0.0, 1.0), ease = k * k * (3.0 - 2.0 * k);
  vec2 to = uAnchor * uRes + (CORE - uAim) * vec2(1.0, uAspect) * uWide, from = aFrom * uRes, way = to - from;
  vec2 px = mix(from, to, ease * ease) + vec2(-way.y, way.x) * sin(3.14159 * ease) * (aLuck.y - 0.35) * 0.42;
  px += (vec2(aLuck.z, aLuck.w) - 0.5) * 26.0 * sin(3.14159 * min(1.0, k * 1.6)) * uWide / 1150.0;
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  gl_PointSize = max(1.5, mix(1.8, 3.4, aLuck.z) * uWide / 1000.0);
  vColour = vec4(mix(vec3(0.93, 0.96, 1.0), uTint, ease), (1.0 - smoothstep(0.92, 1.0, k)) * smoothstep(0.0, 0.05, uGone));
}`;
const POINT_F = `#version 300 es
precision mediump float; in vec4 vColour; out vec4 colour;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; colour = vec4(vColour.rgb, 1.0) * vColour.a * smoothstep(1.0, 0.0, d); }`;

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const p = gl.createProgram()!;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(kind)!;
    gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p)?.map((s) => gl.getShaderInfoLog(s)).join("\n") || "shader");
  const places = new Map<string, WebGLUniformLocation | null>();
  return { p, u: (name: string) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name)); return places.get(name)!; } };
}
const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
/** "#8DF5B5" from a colour token, as three numbers from 0 to 1. */
function rgb(value: string) {
  const n = parseInt(value.trim().replace("#", ""), 16);
  return Number.isNaN(n) ? [0.4, 0.7, 1] : [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const toward = (now: number, goal: number, speed: number, dt: number) => now + (goal - now) * (1 - Math.exp(-speed * dt));

export interface Scene { look(l: Look): void; frame(f: Frame): void; swallow(points: Float32Array): void; stop(): void }

/** Starts drawing. Throws when this device cannot, and the caller keeps the still picture. */
export async function wake(canvas: HTMLCanvasElement, portraitUrl: string, mapUrl: string, start: { look: Look; frame: Frame }): Promise<Scene> {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) throw new Error("no WebGL 2");
  const [portrait, map] = await Promise.all([picture(portraitUrl), picture(mapUrl)]);
  const aspect = portrait.naturalHeight / portrait.naturalWidth;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const body = program(gl, BODY_V, BODY_F), dust = program(gl, DUST_V, POINT_F), words = program(gl, WORD_V, POINT_F);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  [portrait, map].forEach((image, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    if (!i) gl.generateMipmap(gl.TEXTURE_2D);
  });
  const buffer = (data: Float32Array | null, size: number) => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); else gl.bufferData(gl.ARRAY_BUFFER, size * 4, gl.DYNAMIC_DRAW);
    return b;
  };
  const shape = (p: WebGLProgram, parts: [string, WebGLBuffer | null, number][]) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    for (const [name, b, n] of parts) {
      const at = gl.getAttribLocation(p, name);
      if (at < 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, 0, 0);
    }
    return v;
  };
  // Dust starts where the painting is bright, so it thickens the strands that are there.
  const small = document.createElement("canvas"); small.width = 128; small.height = Math.round(128 * aspect);
  const pen = small.getContext("2d", { willReadFrequently: true })!;
  pen.drawImage(portrait, 0, 0, small.width, small.height);
  const seen = pen.getImageData(0, 0, small.width, small.height).data;
  const seeds = new Float32Array(DUST * 2), luck = new Float32Array(DUST * 4).map(() => Math.random());
  for (let i = 0; i < DUST; i++) for (let tries = 0; tries < 30; tries++) {
    const x = Math.random(), y = Math.random(), k = (Math.floor(y * small.height) * small.width + Math.floor(x * small.width)) * 4;
    const middle = Math.exp(-((x - CORE[0]) ** 2 + (y - CORE[1]) ** 2) * 7);
    seeds[i * 2] = x; seeds[i * 2 + 1] = y;
    if (Math.random() < (seen[k]! + seen[k + 1]! + seen[k + 2]!) / 765 * 0.6 + middle * 0.35) break;
  }
  const luckBuffer = buffer(luck, 0), wordBuffer = buffer(null, WORDS * 2);
  const shapes = {
    body: shape(body.p, [["aAt", buffer(new Float32Array([-1, -1, 3, -1, -1, 3]), 0), 2]]),
    dust: shape(dust.p, [["aSeed", buffer(seeds, 0), 2], ["aLuck", luckBuffer, 4]]),
    words: shape(words.p, [["aFrom", wordBuffer, 2], ["aLuck", luckBuffer, 4]]),
  };
  gl.disable(gl.DEPTH_TEST);

  let look = start.look, frame = start.frame, count = 0, gone = 2, detail = 1, slow = 0, last = 0, clock = 20, running = 0, visible = true, blinkAt = 3;
  const now = { inhale: 0, speak: 0, think: 0, strength: look.strength, tint: rgb(look.tint), px: 0, py: 0, gx: 0, gy: 0, open: calm.matches ? 1 : 0, x: frame.x, y: frame.y, zoom: frame.zoom, ay: 0 };
  now.ay = frame.eyes ? 1 : 0;
  const goal = { px: 0, py: 0 };

  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.6) * detail;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  };
  const draw = (dt: number) => {
    const still = calm.matches;
    if (still) dt = 1; // arrive at once
    clock += still ? 0 : dt;
    const m = look.mood;
    now.inhale = toward(now.inhale, m === "listen" ? 1 : m === "think" ? 0.75 : 0, 2.2, dt);
    now.speak = toward(now.speak, m === "speak" ? 1 : 0, 3, dt);
    now.think = toward(now.think, m === "think" ? 1 : 0, 3, dt);
    now.strength = toward(now.strength, look.strength, 1.8, dt);
    rgb(look.tint).forEach((v, i) => { now.tint[i] = toward(now.tint[i]!, v, 2.4, dt); });
    now.px = toward(now.px, goal.px, 2.6, dt); now.py = toward(now.py, goal.py, 2.6, dt);
    now.gx = toward(now.gx, goal.px + (goal.px || goal.py ? 0 : Math.sin(clock * 0.31) * 0.5), 5, dt); now.gy = toward(now.gy, goal.py, 5, dt);
    now.x = toward(now.x, frame.x, 3, dt); now.y = toward(now.y, frame.y, 3, dt); now.zoom = toward(now.zoom, frame.zoom, 3, dt); now.ay = toward(now.ay, frame.eyes ? 1 : 0, 3, dt);
    if (clock > blinkAt + 20.32) blinkAt = clock - 20 + 2.5 + Math.random() * 4.5;
    const shut = Math.abs(clock - 20 - blinkAt - 0.16) < 0.16 && !still;
    now.open = toward(now.open, shut ? 0.02 : m === "think" ? 0.5 : look.strength > 0.8 ? 0.72 : 1, shut ? 26 : 9, dt);
    if (gone < 1) gone += dt / 1.5;

    size();
    gl.viewport(0, 0, canvas.width, canvas.height);
    const wide = now.zoom * canvas.width;
    const common = (p: typeof body) => {
      gl.useProgram(p.p);
      gl.uniform1i(p.u("uMap"), 1); gl.uniform2f(p.u("uRes"), canvas.width, canvas.height);
      gl.uniform2f(p.u("uAim"), CORE[0] + (HEAD[0] - CORE[0]) * now.ay, CORE[1] + (HEAD[1] - CORE[1]) * now.ay);
      gl.uniform2f(p.u("uAnchor"), now.x, now.y); gl.uniform2f(p.u("uPointer"), now.px, now.py);
      gl.uniform1f(p.u("uWide"), wide); gl.uniform1f(p.u("uAspect"), aspect); gl.uniform1f(p.u("uTime"), clock);
      gl.uniform1f(p.u("uInhale"), now.inhale); gl.uniform1f(p.u("uSpeak"), now.speak); gl.uniform1f(p.u("uStrength"), now.strength);
      gl.uniform3f(p.u("uTint"), now.tint[0]!, now.tint[1]!, now.tint[2]!);
    };
    gl.disable(gl.BLEND);
    common(body); gl.uniform1i(body.u("uPortrait"), 0); gl.uniform2f(body.u("uGaze"), now.gx, now.gy); gl.uniform1f(body.u("uOpen"), now.open); gl.uniform1f(body.u("uThink"), now.think);
    gl.bindVertexArray(shapes.body); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    common(dust); gl.bindVertexArray(shapes.dust); gl.drawArrays(gl.POINTS, 0, Math.round(DUST * Math.min(1, detail)));
    if (gone < 1 && count) { common(words); gl.uniform1f(words.u("uGone"), gone); gl.bindVertexArray(shapes.words); gl.drawArrays(gl.POINTS, 0, count); }
  };
  const tick = (time: number) => {
    const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
    // A slow phone gets a coarser picture instead of a jerky one.
    slow = slow * 0.95 + (time - last) * 0.05;
    if (last && slow > 30 && detail > 0.5) { detail = Math.max(0.5, detail - 0.17); slow = 16; }
    last = time;
    draw(dt);
    running = requestAnimationFrame(tick);
  };
  const go = () => {
    cancelAnimationFrame(running); running = 0; last = 0;
    if (calm.matches) return void requestAnimationFrame(() => draw(1));
    if (visible && !document.hidden) running = requestAnimationFrame(tick);
  };
  const point = (e: PointerEvent) => {
    if (calm.matches) return;
    const box = canvas.getBoundingClientRect();
    goal.px = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width - now.x) * 1.6));
    goal.py = Math.max(-1, Math.min(1, ((e.clientY - box.top) / box.height - 0.4) * 1.6));
  };
  const lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(running); canvas.dataset.lost = "true"; };
  const seer = new IntersectionObserver(([x]) => { visible = !!x?.isIntersecting; go(); });
  const ruler = new ResizeObserver(() => { if (calm.matches) go(); });
  seer.observe(canvas); ruler.observe(canvas);
  addEventListener("pointermove", point, { passive: true });
  document.addEventListener("visibilitychange", go);
  calm.addEventListener("change", go);
  canvas.addEventListener("webglcontextlost", lost);
  go();

  return {
    look(l) { look = l; if (calm.matches) go(); },
    frame(f) { frame = f; if (calm.matches) go(); },
    swallow(points) {
      if (calm.matches || !points.length) return;
      count = Math.min(WORDS, points.length / 2);
      gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, points.subarray(0, count * 2));
      gone = 0;
    },
    stop() {
      cancelAnimationFrame(running); seer.disconnect(); ruler.disconnect();
      removeEventListener("pointermove", point); document.removeEventListener("visibilitychange", go); calm.removeEventListener("change", go);
      canvas.removeEventListener("webglcontextlost", lost);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
