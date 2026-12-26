import { GLYPHS, GLYPH_WIDTH, POINTS_PER_GLYPH } from "./glyphs";

/**
 * Draws the countdown digits as bent metal wire on a WebGL2 canvas.
 *
 * Each digit is one wire of POINTS_PER_GLYPH points. When its value changes, the points spring from
 * the old numeral to the new one (the bend runs along the wire), a pulse of heat follows the bend,
 * and the pointer can pluck the wire. The fragment shader measures the distance to the wire and
 * shades it as a round, reflective tube that starts to glow as `temperature` rises.
 *
 * No library on purpose: this is a few kilobytes, while a 3D engine would not fit the client bundle
 * budget (scripts/check-bundle-size.mjs).
 */

/** Where the centre line of one digit goes, in CSS pixels relative to the canvas. */
export interface DigitBox {
  x: number;
  y: number;
  height: number;
}

export interface Look {
  /** Accent for the glow and the pulses, 0..1 per channel. */
  accent: readonly [number, number, number];
  /** 0 = cold metal, 1 = glowing. See temperature() in lib/heat.ts. */
  temperature: number;
  /** Dark polished metal with a soft shadow, for the light theme. */
  onLight: boolean;
}

const N = POINTS_PER_GLYPH;
const STEP = 1 / 120;
const STIFFNESS = 190;
const DAMPING = 15;
const TENSION = 900;
/** Inner friction: evens out short lumps, so the wire swings as a whole instead of crumpling. */
const FRICTION = 24;
/** Seconds the bend needs to run from one end of the wire to the other. */
const BEND_TIME = 0.2;
const MAX_PIXELS = 3_200_000;

interface Wire {
  digit: number;
  /** What the part of the wire the bend has not reached yet still shows; -1 = the straight wire of the opening. */
  previous: number;
  /** -delay..1: how far the bend has run. */
  front: number;
  pulse: number;
  box: DigitBox;
  position: Float32Array;
  velocity: Float32Array;
}

const VERTEX = `#version 300 es
in vec2 aCorner;
uniform vec4 uBounds;
uniform vec2 uSize;
out vec2 vPos;
void main() {
  vPos = mix(uBounds.xy, uBounds.zw, aCorner);
  vec2 clip = vPos / uSize * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
const int N = ${N};
uniform vec4 uPoints[N];
uniform float uRadius;
uniform float uPixel;
uniform float uTemp;
uniform float uTime;
uniform float uPulse;
uniform float uFront;
uniform float uOnLight;
// The two ends of the wire meet (0 and 8).
uniform bool uClosed;
uniform vec3 uAccent;
uniform vec3 uPointer;
in vec2 vPos;
out vec4 outColor;

// Squared distance to one straight piece of the wire.
float pieceDistance(vec2 p, int i) {
  vec2 ab = uPoints[i + 1].xy - uPoints[i].xy;
  vec2 ap = p - uPoints[i].xy;
  vec2 q = ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
  return dot(q, q);
}

// Nearest piece; pieces closer than "gap" to piece "skip" along the wire are left out.
int nearestPiece(vec2 p, int skip, int gap) {
  float best = 1e12;
  int found = -1;
  for (int i = 0; i < N - 1; i++) {
    if (skip >= 0) {
      int apart = abs(i - skip);
      if (uClosed) apart = min(apart, N - 1 - apart);
      if (apart < gap) continue;
    }
    float dd = pieceDistance(p, i);
    if (dd < best) { best = dd; found = i; }
  }
  return found;
}

struct Hit { float d; vec2 dir; vec2 tangent; float along; };

// Exact look at one piece. The points sit on a smooth curve, so the straight piece is bulged to an
// arc and the direction is interpolated: no flat facets, however large the digit.
Hit look(vec2 p, int i) {
  vec4 a = uPoints[i];
  vec4 b = uPoints[i + 1];
  vec2 ab = b.xy - a.xy;
  float len = max(length(ab), 1e-3);
  vec2 along = ab / len;
  vec2 ap = p - a.xy;
  float raw = dot(ap, along) / len;
  float t = clamp(raw, 0.0, 1.0);
  vec2 toPoint = ap - ab * t;
  vec2 tangent = normalize(mix(a.zw, b.zw, t) + vec2(1e-5, 0.0));
  float turn = a.z * b.w - a.w * b.z;
  float isCurve = smoothstep(0.9, 0.98, min(dot(a.zw, along), dot(b.zw, along)));
  float d = length(toPoint);
  float side = dot(toPoint, vec2(-along.y, along.x)) < 0.0 ? -d : d;
  float bulged = side + 0.5 * turn * len * t * (1.0 - t) * isCurve;
  vec2 smoothDir = vec2(-tangent.y, tangent.x) * (bulged < 0.0 ? -1.0 : 1.0);

  Hit hit;
  vec2 straightDir = d > 1e-3 ? toPoint / d : smoothDir;
  bool isEnd = !uClosed && ((i == 0 && raw <= 0.0) || (i == N - 2 && raw >= 1.0));
  float smoothness = isEnd ? 0.0 : isCurve;
  hit.d = mix(d, abs(bulged), smoothness);
  hit.dir = normalize(mix(straightDir, smoothDir, smoothness) + vec2(1e-5, 0.0));
  hit.tangent = tangent;
  hit.along = (float(i) + t) / float(N - 1);
  return hit;
}

// The wire at a point. Where it crosses or touches itself the two strands flow into each other like
// molten metal instead of cutting a hard edge.
Hit wire(vec2 p) {
  int first = nearestPiece(p, -1, 0);
  Hit hit = look(p, first);
  if (hit.d > uRadius * 1.8) return hit;
  int second = nearestPiece(p, first, 5);
  Hit other = look(p, second);
  float reach = uRadius * 0.7;
  float h = max(reach - abs(hit.d - other.d), 0.0) / reach;
  if (h <= 0.0) return hit;
  float m = other.d < hit.d ? 1.0 - 0.5 * h * h : 0.5 * h * h;
  // The seam swells a little, but not where one end simply lies on another strand (the loop of 6 and 9).
  float apart = length(hit.dir * hit.d - other.dir * other.d);
  hit.d = min(hit.d, other.d) - h * h * reach * 0.25 * smoothstep(0.2, 1.2, apart / uRadius);
  hit.dir = normalize(mix(hit.dir, other.dir, m) + vec2(1e-5, 0.0));
  return hit;
}

float band(float x, float center, float halfWidth, float soft) {
  return 1.0 - smoothstep(halfWidth, halfWidth + soft, abs(x - center));
}

// The room the metal stands in: a long ceiling light, a window on the left, a low light behind.
vec3 room(vec3 r) {
  vec3 col = mix(vec3(0.05, 0.075, 0.09), vec3(0.34, 0.43, 0.47), smoothstep(-0.7, 1.0, -r.y));
  col += vec3(1.0, 1.02, 1.04) * 1.25 * band(-r.y, 0.74, 0.12, 0.16);
  col += vec3(0.66, 0.84, 0.92) * 0.55 * band(-r.x, 0.78, 0.1, 0.12) * smoothstep(-0.8, 0.2, -r.y);
  col += mix(vec3(0.42, 0.6, 0.66), uAccent, 0.75) * 0.6 * band(r.y, 0.66, 0.04, 0.2);
  col += vec3(0.3, 0.35, 0.37) * smoothstep(0.35, 1.0, r.z);
  return col;
}

void main() {
  Hit hit = wire(vPos);
  float d = hit.d;
  float along = hit.along;
  float body = 1.0 - smoothstep(uRadius - uPixel, uRadius + uPixel, d);

  // Waves over the page rather than along the wire: they pass a crossing without a seam.
  vec2 place = vPos / uRadius;
  float ripple = 0.5 * sin(dot(place, vec2(0.31, 0.47)) + uTime * 0.8)
    + 0.5 * sin(dot(place, vec2(-0.83, 0.59)) - uTime * 1.15);
  float h = clamp(d / uRadius, 0.0, 1.0);
  vec3 n = vec3(hit.dir * h, sqrt(1.0 - h * h));
  n = normalize(n + vec3(hit.tangent * ripple * 0.12 * (1.0 - h), 0.0));
  vec3 r = vec3(2.0 * n.z * n.xy, 2.0 * n.z * n.z - 1.0);

  vec3 metal = room(r);
  // Pointer light: a small lamp held in front of the wire.
  vec3 toLamp = normalize(vec3(uPointer.xy - vPos, 130.0));
  float lamp = max(dot(r, toLamp), 0.0);
  metal += uPointer.z * (pow(lamp, 34.0) * 1.5 + pow(lamp, 5.0) * 0.28);

  float heat = uTemp * (0.88 + 0.12 * sin(dot(place, vec2(0.21, 0.29)) + uTime * 0.6));
  float pulse = uPulse * exp(-pow((along - uFront) * 5.0, 2.0));

  vec3 rim = pow(uAccent, vec3(1.0 + 0.8 * uTemp));
  vec3 col;
  if (uOnLight > 0.5) {
    col = metal * vec3(0.4, 0.45, 0.48) + smoothstep(0.85, 1.6, metal) * 0.42 - 0.02;
    col = mix(col, uAccent * (0.7 + 0.55 * n.z) + metal * 0.18, clamp(heat * 0.9 + pulse * 0.8, 0.0, 1.0));
  } else {
    col = metal * vec3(0.94, 1.0, 1.02) * (1.0 - 0.7 * heat);
    // Incandescence: deep colour at the rim, yellow-white where the metal faces the viewer.
    vec3 glowing = mix(rim, vec3(1.0, 0.88, 0.62), pow(n.z, 2.2) * heat * 0.85);
    col += glowing * heat * (0.35 + 0.95 * n.z);
    col += uAccent * pulse * (0.35 + 0.75 * n.z);
  }
  col = col / (1.0 + 0.12 * dot(col, vec3(0.333)));

  // Light leaving the wire, faded to exactly zero at the edge of the drawn rectangle.
  float reach = max(d - uRadius, 0.0) / uRadius;
  float falloff = max(exp(-reach * 1.15) - 0.0157, 0.0);
  float glow = falloff * (heat * 0.5 + pulse * 0.4);

  float alpha = body;
  vec3 premultiplied = col * body;
  if (uOnLight > 0.5) {
    vec2 lit = vPos - vec2(uRadius * 0.35, uRadius * 0.95);
    float shadowDistance = sqrt(pieceDistance(lit, nearestPiece(lit, -1, 0)));
    float shadow = 0.26 * (1.0 - smoothstep(uRadius * 0.2, uRadius * 1.9, shadowDistance));
    float under = (1.0 - body);
    premultiplied += (vec3(0.05, 0.09, 0.11) * shadow + uAccent * glow * 0.45) * under;
    alpha += (shadow + glow * 0.45) * under;
  } else {
    premultiplied += rim * glow * (1.0 - body);
  }
  // One step of noise so the glow does not show bands on 8-bit screens.
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  outColor = vec4(max(premultiplied + dither * step(0.004, glow + alpha), 0.0), min(alpha, 1.0));
}`;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    throw new Error(`Filament shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

export class FilamentRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {};
  private readonly packed = new Float32Array(N * 4);
  private wires: Wire[] = [];
  private look: Look = { accent: [0.6, 0.85, 0.92], temperature: 0, onLight: false };
  private shownTemperature = 0;
  private width = 1;
  private height = 1;
  private scale = 1;
  private pixelRatio = 1;
  private pointer = { x: 0, y: 0, strength: 0, target: 0 };
  private frame = 0;
  private last = 0;
  private carry = 0;
  private time = 0;
  private running = false;
  /** Seconds of full frame rate left; afterwards only the slow shimmer needs drawing. */
  private awake = 0;
  /** Share of the full resolution. Lowered on machines that cannot keep up. */
  private quality = 1;
  private slowFrames = 0;

  /** Throws when WebGL2 is not available: the caller then keeps the plain text digits. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still: boolean,
  ) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      // Without a graphics card the processor would have to draw this: plain digits are better there.
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) throw new Error("WebGL2 is not available.");
    this.gl = gl;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("Filament program did not link.");
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, "aCorner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

    for (const name of [
      "uBounds", "uSize", "uPoints", "uRadius", "uPixel", "uTemp", "uTime", "uPulse", "uFront", "uOnLight", "uClosed", "uAccent", "uPointer",
    ]) {
      this.uniforms[name] = gl.getUniformLocation(program, name);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  resize(width: number, height: number, devicePixelRatio: number) {
    if (width < 1 || height < 1) return;
    this.pixelRatio = devicePixelRatio;
    const wanted = Math.min(devicePixelRatio, 2) * this.quality;
    const scale = Math.min(wanted, Math.sqrt(MAX_PIXELS / (width * height)));
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    this.width = width;
    this.height = height;
    this.scale = scale;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
      this.wake(0.2);
    }
  }

  /**
   * Digits and their places, counted from the right (0 = last digit of the seconds), so a wire keeps
   * its identity when the days or hours run out and the others move to new places.
   */
  show(digits: readonly number[], boxes: readonly DigitBox[]) {
    const opening = this.wires.length === 0;
    if (digits.length < this.wires.length) this.wires.length = digits.length;

    digits.forEach((digit, i) => {
      const box = boxes[i];
      const wire = this.wires[i];
      if (!wire) {
        const fresh: Wire = {
          digit,
          previous: -1,
          // The opening runs from left to right; -2 leaves a moment to see the straight wire.
          front: opening ? -2 - (digits.length - 1 - i) * 0.45 : -0.2,
          pulse: 0,
          box,
          position: new Float32Array(N * 2),
          velocity: new Float32Array(N * 2),
        };
        for (let p = 0; p < N; p++) this.target(fresh, this.still ? digit : -1, p, fresh.position, p * 2);
        this.wires.push(fresh);
        this.wake(opening ? 3 : 1.5);
        return;
      }
      if (Math.abs(wire.box.x - box.x) + Math.abs(wire.box.y - box.y) + Math.abs(wire.box.height - box.height) > 0.5) {
        this.wake(1.5);
      }
      wire.box = box;
      if (wire.digit !== digit) {
        // Still opening: only change what the wire is going to become.
        if (wire.front >= 0) {
          wire.previous = wire.digit;
          wire.front = 0;
        }
        wire.digit = digit;
        this.wake(1.1);
      }
      if (this.still) {
        for (let p = 0; p < N; p++) this.target(wire, digit, p, wire.position, p * 2);
      }
    });
    if (this.still) this.draw();
  }

  setLook(look: Look) {
    const changed = look.onLight !== this.look.onLight || look.accent.some((c, i) => c !== this.look.accent[i]);
    this.look = look;
    if (this.still) this.shownTemperature = look.temperature;
    if (changed) this.wake(0.6);
  }

  /** Pointer position in canvas pixels. A moving pointer also pushes the wire it passes. */
  movePointer(x: number, y: number) {
    if (this.still) return;
    const pointer = this.pointer;
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    if (pointer.target > 0 && Math.hypot(dx, dy) < 200) this.pluck(x, y, dx, dy);
    pointer.x = x;
    pointer.y = y;
    pointer.target = 1;
    this.wake(1.2);
  }

  leavePointer() {
    this.pointer.target = 0;
    this.wake(0.8);
  }

  start() {
    if (this.running || this.still) return;
    this.running = true;
    this.last = performance.now();
    this.wake(0.5);
    this.frame = requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  destroy() {
    this.stop();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private wake(seconds: number) {
    this.awake = Math.max(this.awake, seconds);
  }

  private target(wire: Wire, digit: number, point: number, out: Float32Array, at: number) {
    const { x, y, height } = wire.box;
    if (digit < 0) {
      // Straight wire along the foot of the digits, a little wider than its box so neighbours join up.
      const reach = GLYPH_WIDTH * height + height * 0.3;
      out[at] = x - height * 0.15 + (reach * point) / (N - 1);
      out[at + 1] = y + height;
      return;
    }
    const glyph = GLYPHS[digit];
    out[at] = x + glyph[point * 2] * height;
    out[at + 1] = y + glyph[point * 2 + 1] * height;
  }

  private pluck(x: number, y: number, dx: number, dy: number) {
    for (const wire of this.wires) {
      const reach = wire.box.height * 0.22 + 12;
      for (let p = 0; p < N; p++) {
        const distance = Math.hypot(wire.position[p * 2] - x, wire.position[p * 2 + 1] - y);
        if (distance > reach) continue;
        const force = (1 - distance / reach) * 11;
        wire.velocity[p * 2] += Math.max(-40, Math.min(40, dx)) * force;
        wire.velocity[p * 2 + 1] += Math.max(-40, Math.min(40, dy)) * force;
      }
    }
  }

  private readonly tick = (now: number) => {
    if (!this.running) return;
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = Math.min(0.05, (now - this.last) / 1000);
    // At rest the only movement is a slow shimmer on the metal: 20 frames a second are plenty.
    if (this.awake <= 0 && now - this.last < 48) return;
    if (this.awake > 0) this.keepUp(now - this.last);
    this.last = now;
    this.awake -= elapsed;
    this.time += elapsed;
    this.carry = Math.min(this.carry + elapsed, STEP * 6);
    while (this.carry >= STEP) {
      this.step();
      this.carry -= STEP;
    }
    this.draw();
  };

  /** A dozen slow frames in a row: draw fewer pixels. The browser scales the canvas up again. */
  private keepUp(frameTime: number) {
    this.slowFrames = frameTime > 30 ? this.slowFrames + 1 : 0;
    if (this.slowFrames < 12 || this.quality <= 0.45) return;
    this.slowFrames = 0;
    this.quality *= 0.75;
    this.resize(this.width, this.height, this.pixelRatio);
  }

  private readonly goal = new Float32Array(2);
  private readonly offset = new Float32Array(N * 2);
  private readonly speed = new Float32Array(N * 2);

  private step() {
    const { pointer, goal, offset, speed } = this;
    pointer.strength += (pointer.target - pointer.strength) * 0.05;
    this.shownTemperature += (this.look.temperature - this.shownTemperature) * 0.02;

    for (const wire of this.wires) {
      const before = wire.front;
      if (wire.front < 1.4) wire.front += STEP / BEND_TIME;
      if (before < 0 && wire.front >= 0) wire.pulse = 1;
      if (wire.previous >= 0 && before === 0) wire.pulse = 1;
      wire.pulse *= 0.985;

      for (let p = 0; p < N; p++) {
        this.target(wire, p / (N - 1) <= wire.front ? wire.digit : wire.previous, p, goal, 0);
        offset[p * 2] = wire.position[p * 2] - goal[0];
        offset[p * 2 + 1] = wire.position[p * 2 + 1] - goal[1];
      }
      speed.set(wire.velocity);
      for (let p = 0; p < N; p++) {
        for (let axis = 0; axis < 2; axis++) {
          const i = p * 2 + axis;
          const before = p > 0 ? i - 2 : i;
          const after = p < N - 1 ? i + 2 : i;
          const pull = offset[before] + offset[after] - 2 * offset[i];
          const drag = speed[before] + speed[after] - 2 * speed[i];
          wire.velocity[i] += (-STIFFNESS * offset[i] - DAMPING * speed[i] + TENSION * pull + FRICTION * drag) * STEP;
        }
      }
      for (let i = 0; i < N * 2; i++) wire.position[i] += wire.velocity[i] * STEP;
    }
  }

  private draw() {
    const { gl, uniforms, packed, look } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.uSize, this.width, this.height);
    gl.uniform1f(uniforms.uPixel, 0.75 / this.scale);
    gl.uniform1f(uniforms.uTemp, this.shownTemperature);
    gl.uniform1f(uniforms.uTime, this.time);
    gl.uniform1f(uniforms.uOnLight, look.onLight ? 1 : 0);
    gl.uniform3f(uniforms.uAccent, look.accent[0], look.accent[1], look.accent[2]);
    gl.uniform3f(uniforms.uPointer, this.pointer.x, this.pointer.y, this.pointer.strength);

    for (const wire of this.wires) {
      const { position } = wire;
      // Metal swells a little with heat.
      const radius = wire.box.height * (0.078 + 0.016 * this.shownTemperature);
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const last = N - 1;
      const isClosed =
        Math.hypot(position[0] - position[last * 2], position[1] - position[last * 2 + 1]) < radius * 0.4;
      for (let p = 0; p < N; p++) {
        const x = position[p * 2];
        const y = position[p * 2 + 1];
        const a = (p > 0 ? p - 1 : isClosed ? last - 1 : 0) * 2;
        const b = (p < last ? p + 1 : isClosed ? 1 : last) * 2;
        const tx = position[b] - position[a];
        const ty = position[b + 1] - position[a + 1];
        const length = Math.hypot(tx, ty) || 1;
        packed[p * 4] = x;
        packed[p * 4 + 1] = y;
        packed[p * 4 + 2] = tx / length;
        packed[p * 4 + 3] = ty / length;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      const margin = radius * 4.7;
      gl.uniform4f(uniforms.uBounds, minX - margin, minY - margin, maxX + margin, maxY + margin);
      gl.uniform4fv(uniforms.uPoints, packed);
      gl.uniform1i(uniforms.uClosed, isClosed ? 1 : 0);
      gl.uniform1f(uniforms.uRadius, radius);
      gl.uniform1f(uniforms.uPulse, wire.pulse);
      gl.uniform1f(uniforms.uFront, wire.front);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
}
