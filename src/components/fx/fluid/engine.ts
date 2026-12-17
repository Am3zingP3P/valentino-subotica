/*
 * WebGL fluid simulation — adapted for Valentino (ember ink on near-black).
 *
 * Based on "WebGL-Fluid-Simulation" by Pavel Dobryakov
 * https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
 *
 * MIT License
 *
 * Copyright (c) 2017 Pavel Dobryakov
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Changes for Valentino: TypeScript port, WebGL2 only, bloom removed, config per the design
 * system (motion item 5), ember/amber palette with one splat in five cream, 12-splat load burst,
 * auto-cursor orbit, window pointer input mapped into the canvas, pause/resume, frame budget,
 * full GPU cleanup on destroy.
 */

export interface FluidOptions {
  /** Shading (pseudo-3D lighting of the ink). Off on mobile. */
  shading: boolean;
  /** Called once when frame time stays above budget (the component swaps to its fallback). */
  onSlow?: () => void;
  /** Frame budget check; returns true when tripped. */
  budget?: { tick(ms: number): boolean; reset(): void };
}

export interface FluidHandle {
  /** Start / stop the animation loop (e.g. from an IntersectionObserver). */
  setRunning(running: boolean): void;
  destroy(): void;
}

/** Tuned values — design system, motion library item 5. */
export const FLUID_CONFIG = {
  SIM_RESOLUTION: 128,
  DYE_RESOLUTION: 512,
  DENSITY_DISSIPATION: 0.97,
  VELOCITY_DISSIPATION: 0.97,
  PRESSURE_DISSIPATION: 0.8,
  PRESSURE_ITERATIONS: 20,
  CURL: 30,
  SPLAT_RADIUS: 0.2,
  BACK_COLOR: { r: 12, g: 11, b: 10 },
  /** Ink colour band. */
  HUE_MIN: 0.04,
  HUE_MAX: 0.085,
  SATURATION: 0.75,
  VALUE: 0.9,
  CREAM_EVERY: 5,
  CREAM_SATURATION: 0.15,
  INTENSITY: 1.6,
  LOAD_BURST: 12,
  ORBIT_RADIUS: 300,
  ORBIT_SPEED: 0.018,
  ORBIT_START_DELAY: 700,
} as const;

type RGB = { r: number; g: number; b: number };

interface FBO {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
  attach(id: number): number;
}
interface DoubleFBO {
  read: FBO;
  write: FBO;
  swap(): void;
}

interface Pointer {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  down: boolean;
  moved: boolean;
  everMoved: boolean;
  color: RGB;
}

function newPointer(): Pointer {
  return { id: -1, x: 0, y: 0, dx: 0, dy: 0, down: false, moved: false, everMoved: false, color: { r: 0, g: 0, b: 0 } };
}

function HSVtoRGB(h: number, s: number, v: number): RGB {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (((i % 6) + 6) % 6) {
    case 0:
      return { r: v, g: t, b: p };
    case 1:
      return { r: q, g: v, b: p };
    case 2:
      return { r: p, g: v, b: t };
    case 3:
      return { r: p, g: q, b: v };
    case 4:
      return { r: t, g: p, b: v };
    default:
      return { r: v, g: p, b: q };
  }
}

let colorCounter = 0;
/** Ember/amber band, one splat in five cream. Base scale 0.15 (as upstream) × INTENSITY. */
export function generateInkColor(): RGB {
  colorCounter = (colorCounter + 1) % FLUID_CONFIG.CREAM_EVERY;
  const cream = colorCounter === 0;
  const h = FLUID_CONFIG.HUE_MIN + Math.random() * (FLUID_CONFIG.HUE_MAX - FLUID_CONFIG.HUE_MIN);
  const c = HSVtoRGB(h, cream ? FLUID_CONFIG.CREAM_SATURATION : FLUID_CONFIG.SATURATION, FLUID_CONFIG.VALUE);
  const k = 0.15 * FLUID_CONFIG.INTENSITY;
  return { r: c.r * k, g: c.g * k, b: c.b * k };
}

const VERT = `#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vUv; out vec2 vL; out vec2 vR; out vec2 vT; out vec2 vB;
uniform vec2 texelSize;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAG_HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv; in vec2 vL; in vec2 vR; in vec2 vT; in vec2 vB;
out vec4 fragColor;
`;

const CLEAR = `${FRAG_HEAD}
uniform sampler2D uTexture; uniform float value;
void main () { fragColor = value * texture(uTexture, vUv); }`;

const COLOR = `${FRAG_HEAD}
uniform vec4 color;
void main () { fragColor = color; }`;

const DISPLAY = `${FRAG_HEAD}
uniform sampler2D uTexture;
uniform vec2 texelSize;
uniform float shading;
void main () {
  vec3 C = texture(uTexture, vUv).rgb;
  if (shading > 0.5) {
    vec3 L = texture(uTexture, vL).rgb;
    vec3 R = texture(uTexture, vR).rgb;
    vec3 T = texture(uTexture, vT).rgb;
    vec3 B = texture(uTexture, vB).rgb;
    float dx = length(R) - length(L);
    float dy = length(T) - length(B);
    vec3 n = normalize(vec3(dx, dy, length(texelSize)));
    float diffuse = clamp(dot(n, vec3(0.0, 0.0, 1.0)) + 0.7, 0.7, 1.0);
    C *= diffuse;
  }
  // soft shoulder so dense ink glows amber instead of clipping to white
  C = 1.0 - exp(-C * 1.35);
  float a = max(C.r, max(C.g, C.b));
  fragColor = vec4(C, a);
}`;

const SPLAT = `${FRAG_HEAD}
uniform sampler2D uTarget; uniform float aspectRatio; uniform vec3 color; uniform vec2 point; uniform float radius;
void main () {
  vec2 p = vUv - point.xy;
  p.x *= aspectRatio;
  vec3 splat = exp(-dot(p, p) / radius) * color;
  vec3 base = texture(uTarget, vUv).xyz;
  fragColor = vec4(base + splat, 1.0);
}`;

const ADVECTION = `${FRAG_HEAD}
uniform sampler2D uVelocity; uniform sampler2D uSource; uniform vec2 texelSize; uniform float dt; uniform float dissipation;
void main () {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;
  fragColor = dissipation * texture(uSource, coord);
  fragColor.a = 1.0;
}`;

const DIVERGENCE = `${FRAG_HEAD}
uniform sampler2D uVelocity;
void main () {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) { L = -C.x; }
  if (vR.x > 1.0) { R = -C.x; }
  if (vT.y > 1.0) { T = -C.y; }
  if (vB.y < 0.0) { B = -C.y; }
  fragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;

const CURL = `${FRAG_HEAD}
uniform sampler2D uVelocity;
void main () {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  fragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;

const VORTICITY = `${FRAG_HEAD}
uniform sampler2D uVelocity; uniform sampler2D uCurl; uniform float curl; uniform float dt;
void main () {
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 vel = texture(uVelocity, vUv).xy;
  fragColor = vec4(vel + force * dt, 0.0, 1.0);
}`;

const PRESSURE = `${FRAG_HEAD}
uniform sampler2D uPressure; uniform sampler2D uDivergence;
void main () {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float divergence = texture(uDivergence, vUv).x;
  fragColor = vec4((L + R + B + T - divergence) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT_SUBTRACT = `${FRAG_HEAD}
uniform sampler2D uPressure; uniform sampler2D uVelocity;
void main () {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 velocity = texture(uVelocity, vUv).xy;
  velocity.xy -= vec2(R - L, T - B);
  fragColor = vec4(velocity, 0.0, 1.0);
}`;

export function createFluid(canvas: HTMLCanvasElement, options: FluidOptions): FluidHandle {
  const cfg = FLUID_CONFIG;
  const glMaybe = canvas.getContext("webgl2", {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: false,
    premultipliedAlpha: true,
    powerPreference: "default",
  });
  if (!glMaybe) throw new Error("WebGL2 unavailable");
  const gl: WebGL2RenderingContext = glMaybe;

  gl.getExtension("EXT_color_buffer_float");
  // Half-float textures are filterable in core WebGL2, so linear filtering is always available.
  let shading = options.shading;

  const resources: { textures: WebGLTexture[]; fbos: WebGLFramebuffer[]; programs: WebGLProgram[]; shaders: WebGLShader[]; buffers: WebGLBuffer[] } = {
    textures: [],
    fbos: [],
    programs: [],
    shaders: [],
    buffers: [],
  };

  function supportRenderTextureFormat(internalFormat: number, format: number, type: number) {
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(texture);
    return ok;
  }

  function getSupportedFormat(internalFormat: number, format: number, type: number): { internalFormat: number; format: number } {
    if (!supportRenderTextureFormat(internalFormat, format, type)) {
      if (internalFormat === gl.R16F) return getSupportedFormat(gl.RG16F, gl.RG, type);
      if (internalFormat === gl.RG16F) return getSupportedFormat(gl.RGBA16F, gl.RGBA, type);
      throw new Error("No renderable half-float format");
    }
    return { internalFormat, format };
  }

  const texType = gl.HALF_FLOAT;
  const formatRGBA = getSupportedFormat(gl.RGBA16F, gl.RGBA, texType);
  const formatRG = getSupportedFormat(gl.RG16F, gl.RG, texType);
  const formatR = getSupportedFormat(gl.R16F, gl.RED, texType);

  function compile(type: number, source: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
    resources.shaders.push(shader);
    return shader;
  }

  class Program {
    program: WebGLProgram;
    uniforms: Record<string, WebGLUniformLocation | null> = {};
    constructor(vs: WebGLShader, fs: WebGLShader) {
      this.program = gl.createProgram()!;
      gl.attachShader(this.program, vs);
      gl.attachShader(this.program, fs);
      gl.bindAttribLocation(this.program, 0, "aPosition");
      gl.linkProgram(this.program);
      if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) ?? "link");
      const count = gl.getProgramParameter(this.program, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < count; i++) {
        const name = gl.getActiveUniform(this.program, i)!.name;
        this.uniforms[name] = gl.getUniformLocation(this.program, name);
      }
      resources.programs.push(this.program);
    }
    bind() {
      gl.useProgram(this.program);
    }
  }

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const clearProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, CLEAR));
  const colorProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, COLOR));
  const displayProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, DISPLAY));
  const splatProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, SPLAT));
  const advectionProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, ADVECTION));
  const divergenceProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, DIVERGENCE));
  const curlProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, CURL));
  const vorticityProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, VORTICITY));
  const pressureProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, PRESSURE));
  const gradientSubtractProgram = new Program(vs, compile(gl.FRAGMENT_SHADER, GRADIENT_SUBTRACT));

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  const ibo = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);
  resources.buffers.push(vbo, ibo);

  function blit(destination: WebGLFramebuffer | null) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, destination);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  function createFBO(w: number, h: number, internalFormat: number, format: number, param: number): FBO {
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, texType, null);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.COLOR_BUFFER_BIT);
    resources.textures.push(texture);
    resources.fbos.push(fbo);
    return {
      texture,
      fbo,
      width: w,
      height: h,
      attach(id: number) {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        return id;
      },
    };
  }

  function freeFBO(f: FBO) {
    gl.deleteTexture(f.texture);
    gl.deleteFramebuffer(f.fbo);
    resources.textures = resources.textures.filter((t) => t !== f.texture);
    resources.fbos = resources.fbos.filter((t) => t !== f.fbo);
  }

  function createDoubleFBO(w: number, h: number, internalFormat: number, format: number, param: number): DoubleFBO {
    let a = createFBO(w, h, internalFormat, format, param);
    let b = createFBO(w, h, internalFormat, format, param);
    return {
      get read() {
        return a;
      },
      set read(v) {
        a = v;
      },
      get write() {
        return b;
      },
      set write(v) {
        b = v;
      },
      swap() {
        const t = a;
        a = b;
        b = t;
      },
    };
  }

  function resizeFBO(target: FBO, w: number, h: number, internalFormat: number, format: number, param: number) {
    const next = createFBO(w, h, internalFormat, format, param);
    clearProgram.bind();
    gl.uniform1i(clearProgram.uniforms.uTexture, target.attach(0));
    gl.uniform1f(clearProgram.uniforms.value, 1);
    gl.viewport(0, 0, w, h);
    blit(next.fbo);
    freeFBO(target);
    return next;
  }

  function resizeDoubleFBO(target: DoubleFBO, w: number, h: number, internalFormat: number, format: number, param: number) {
    target.read = resizeFBO(target.read, w, h, internalFormat, format, param);
    freeFBO(target.write);
    target.write = createFBO(w, h, internalFormat, format, param);
    return target;
  }

  function getResolution(resolution: number) {
    let aspect = gl.drawingBufferWidth / Math.max(gl.drawingBufferHeight, 1);
    if (aspect < 1) aspect = 1 / aspect;
    const max = Math.round(resolution * aspect);
    const min = Math.round(resolution);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { width: max, height: min } : { width: min, height: max };
  }

  let simWidth = 0;
  let simHeight = 0;
  let dyeWidth = 0;
  let dyeHeight = 0;
  let density: DoubleFBO | null = null;
  let velocity: DoubleFBO | null = null;
  let divergence: FBO | null = null;
  let curl: FBO | null = null;
  let pressure: DoubleFBO | null = null;

  function initFramebuffers() {
    const simRes = getResolution(cfg.SIM_RESOLUTION);
    const dyeRes = getResolution(cfg.DYE_RESOLUTION);
    simWidth = simRes.width;
    simHeight = simRes.height;
    dyeWidth = dyeRes.width;
    dyeHeight = dyeRes.height;
    const L = gl.LINEAR;
    density = density
      ? resizeDoubleFBO(density, dyeWidth, dyeHeight, formatRGBA.internalFormat, formatRGBA.format, L)
      : createDoubleFBO(dyeWidth, dyeHeight, formatRGBA.internalFormat, formatRGBA.format, L);
    velocity = velocity
      ? resizeDoubleFBO(velocity, simWidth, simHeight, formatRG.internalFormat, formatRG.format, L)
      : createDoubleFBO(simWidth, simHeight, formatRG.internalFormat, formatRG.format, L);
    if (divergence) freeFBO(divergence);
    if (curl) freeFBO(curl);
    if (pressure) {
      freeFBO(pressure.read);
      freeFBO(pressure.write);
    }
    divergence = createFBO(simWidth, simHeight, formatR.internalFormat, formatR.format, gl.NEAREST);
    curl = createFBO(simWidth, simHeight, formatR.internalFormat, formatR.format, gl.NEAREST);
    pressure = createDoubleFBO(simWidth, simHeight, formatR.internalFormat, formatR.format, gl.NEAREST);
  }

  function sizeCanvas() {
    // DPR 1 (design system: fluid DPR max 1)
    const w = Math.max(1, Math.round(canvas.clientWidth));
    const h = Math.max(1, Math.round(canvas.clientHeight));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      return true;
    }
    return false;
  }

  sizeCanvas();
  initFramebuffers();

  const pointers: Pointer[] = [newPointer()];
  const splatStack: number[] = [];

  function splat(x: number, y: number, dx: number, dy: number, color: RGB) {
    if (!velocity || !density) return;
    gl.viewport(0, 0, simWidth, simHeight);
    splatProgram.bind();
    gl.uniform1i(splatProgram.uniforms.uTarget, velocity.read.attach(0));
    gl.uniform1f(splatProgram.uniforms.aspectRatio, canvas.width / canvas.height);
    gl.uniform2f(splatProgram.uniforms.point, x / canvas.width, 1 - y / canvas.height);
    gl.uniform3f(splatProgram.uniforms.color, dx, -dy, 1);
    gl.uniform1f(splatProgram.uniforms.radius, cfg.SPLAT_RADIUS / 100);
    blit(velocity.write.fbo);
    velocity.swap();
    gl.viewport(0, 0, dyeWidth, dyeHeight);
    gl.uniform1i(splatProgram.uniforms.uTarget, density.read.attach(0));
    gl.uniform3f(splatProgram.uniforms.color, color.r, color.g, color.b);
    blit(density.write.fbo);
    density.swap();
  }

  function multipleSplats(amount: number) {
    for (let i = 0; i < amount; i++) {
      const c = generateInkColor();
      const color = { r: c.r * 10, g: c.g * 10, b: c.b * 10 };
      // keep the burst away from the extreme edges so it reads as one bloom of ink
      const x = canvas.width * (0.1 + 0.8 * Math.random());
      const y = canvas.height * (0.15 + 0.7 * Math.random());
      splat(x, y, 1000 * (Math.random() - 0.5), 1000 * (Math.random() - 0.5), color);
    }
  }

  function step(dt: number) {
    if (!velocity || !density || !curl || !divergence || !pressure) return;
    gl.disable(gl.BLEND);
    gl.viewport(0, 0, simWidth, simHeight);
    const tx = 1 / simWidth;
    const ty = 1 / simHeight;

    curlProgram.bind();
    gl.uniform2f(curlProgram.uniforms.texelSize, tx, ty);
    gl.uniform1i(curlProgram.uniforms.uVelocity, velocity.read.attach(0));
    blit(curl.fbo);

    vorticityProgram.bind();
    gl.uniform2f(vorticityProgram.uniforms.texelSize, tx, ty);
    gl.uniform1i(vorticityProgram.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(vorticityProgram.uniforms.uCurl, curl.attach(1));
    gl.uniform1f(vorticityProgram.uniforms.curl, cfg.CURL);
    gl.uniform1f(vorticityProgram.uniforms.dt, dt);
    blit(velocity.write.fbo);
    velocity.swap();

    divergenceProgram.bind();
    gl.uniform2f(divergenceProgram.uniforms.texelSize, tx, ty);
    gl.uniform1i(divergenceProgram.uniforms.uVelocity, velocity.read.attach(0));
    blit(divergence.fbo);

    clearProgram.bind();
    gl.uniform1i(clearProgram.uniforms.uTexture, pressure.read.attach(0));
    gl.uniform1f(clearProgram.uniforms.value, cfg.PRESSURE_DISSIPATION);
    blit(pressure.write.fbo);
    pressure.swap();

    pressureProgram.bind();
    gl.uniform2f(pressureProgram.uniforms.texelSize, tx, ty);
    gl.uniform1i(pressureProgram.uniforms.uDivergence, divergence.attach(0));
    for (let i = 0; i < cfg.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(pressureProgram.uniforms.uPressure, pressure.read.attach(1));
      blit(pressure.write.fbo);
      pressure.swap();
    }

    gradientSubtractProgram.bind();
    gl.uniform2f(gradientSubtractProgram.uniforms.texelSize, tx, ty);
    gl.uniform1i(gradientSubtractProgram.uniforms.uPressure, pressure.read.attach(0));
    gl.uniform1i(gradientSubtractProgram.uniforms.uVelocity, velocity.read.attach(1));
    blit(velocity.write.fbo);
    velocity.swap();

    advectionProgram.bind();
    gl.uniform2f(advectionProgram.uniforms.texelSize, tx, ty);
    const velocityId = velocity.read.attach(0);
    gl.uniform1i(advectionProgram.uniforms.uVelocity, velocityId);
    gl.uniform1i(advectionProgram.uniforms.uSource, velocityId);
    gl.uniform1f(advectionProgram.uniforms.dt, dt);
    gl.uniform1f(advectionProgram.uniforms.dissipation, cfg.VELOCITY_DISSIPATION);
    blit(velocity.write.fbo);
    velocity.swap();

    gl.viewport(0, 0, dyeWidth, dyeHeight);
    gl.uniform1i(advectionProgram.uniforms.uVelocity, velocity.read.attach(0));
    gl.uniform1i(advectionProgram.uniforms.uSource, density.read.attach(1));
    gl.uniform1f(advectionProgram.uniforms.dissipation, cfg.DENSITY_DISSIPATION);
    blit(density.write.fbo);
    density.swap();
  }

  function render() {
    if (!density) return;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    gl.viewport(0, 0, width, height);
    colorProgram.bind();
    const bc = cfg.BACK_COLOR;
    gl.uniform4f(colorProgram.uniforms.color, bc.r / 255, bc.g / 255, bc.b / 255, 1);
    blit(null);
    displayProgram.bind();
    gl.uniform2f(displayProgram.uniforms.texelSize, 1 / width, 1 / height);
    gl.uniform1f(displayProgram.uniforms.shading, shading ? 1 : 0);
    gl.uniform1i(displayProgram.uniforms.uTexture, density.read.attach(0));
    blit(null);
  }

  /* ---------------------------------------------------------------- auto-cursor + input */

  const engineStart = performance.now();
  let orbitAngle = Math.random() * Math.PI * 2;
  let vSeeded = false;
  let vPrevX = 0;
  let vPrevY = 0;
  let vColor: RGB | null = null;
  let vColorTime = 0;
  let lastColorChange = 0;

  function driveVirtualPointer(now: number) {
    if (now - engineStart < cfg.ORBIT_START_DELAY) return;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const base = Math.min(cfg.ORBIT_RADIUS, canvas.width * 0.35, canvas.height * 0.35);
    const r = base * (0.72 + 0.28 * Math.sin(orbitAngle * 0.37));
    orbitAngle += cfg.ORBIT_SPEED;
    const x = cx + Math.cos(orbitAngle) * r * 1.25;
    const y = cy + Math.sin(orbitAngle) * r * 0.8;
    if (!vSeeded) {
      vSeeded = true;
      vPrevX = x;
      vPrevY = y;
      return;
    }
    if (!vColor || now - vColorTime > 160) {
      const c = generateInkColor();
      vColor = { r: c.r * 1.6, g: c.g * 1.6, b: c.b * 1.6 };
      vColorTime = now;
    }
    const dx = (x - vPrevX) * 7;
    const dy = (y - vPrevY) * 7;
    vPrevX = x;
    vPrevY = y;
    splat(x, y, dx, dy, vColor);
  }

  function input(now: number) {
    if (splatStack.length > 0) multipleSplats(splatStack.pop()!);
    for (const p of pointers) {
      if (p.moved) {
        splat(p.x, p.y, p.dx, p.dy, p.color);
        p.moved = false;
      }
    }
    if (lastColorChange + 100 < now) {
      lastColorChange = now;
      for (const p of pointers) p.color = generateInkColor();
    }
  }

  let running = false;
  let destroyed = false;
  let raf = 0;
  let last = 0;
  let rect = canvas.getBoundingClientRect();

  function frame(now: number) {
    if (destroyed || !running) return;
    const frameMs = last ? now - last : 16;
    last = now;
    if (sizeCanvas()) initFramebuffers();
    driveVirtualPointer(now);
    input(now);
    step(0.016);
    render();
    if (options.budget?.tick(frameMs)) {
      options.onSlow?.();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  function inside(x: number, y: number) {
    return x >= -40 && y >= -40 && x <= rect.width + 40 && y <= rect.height + 40;
  }

  const off: Array<() => void> = [];
  function on<K extends keyof WindowEventMap>(type: K, handler: (e: WindowEventMap[K]) => void) {
    window.addEventListener(type, handler as EventListener, { passive: true });
    off.push(() => window.removeEventListener(type, handler as EventListener));
  }

  const refreshRect = () => {
    rect = canvas.getBoundingClientRect();
  };
  on("scroll", refreshRect);
  on("resize", refreshRect);

  on("mousemove", (e) => {
    if (!running) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const p = pointers[0];
    if (!inside(x, y)) {
      p.everMoved = false;
      return;
    }
    if (!p.everMoved) {
      p.everMoved = true;
      p.x = x;
      p.y = y;
      return;
    }
    p.moved = true;
    p.dx = (x - p.x) * 5;
    p.dy = (y - p.y) * 5;
    p.x = x;
    p.y = y;
  });

  on("touchstart", (e) => {
    if (!running) return;
    for (let i = 0; i < e.targetTouches.length; i++) {
      if (i >= pointers.length) pointers.push(newPointer());
      const t = e.targetTouches[i];
      const p = pointers[i];
      p.id = t.identifier;
      p.down = true;
      p.x = t.clientX - rect.left;
      p.y = t.clientY - rect.top;
      p.everMoved = false;
      p.color = generateInkColor();
    }
  });

  on("touchmove", (e) => {
    if (!running) return;
    for (let i = 0; i < e.targetTouches.length; i++) {
      if (i >= pointers.length) pointers.push(newPointer());
      const t = e.targetTouches[i];
      const p = pointers[i];
      const x = t.clientX - rect.left;
      const y = t.clientY - rect.top;
      if (!inside(x, y)) continue;
      p.moved = p.everMoved;
      p.everMoved = true;
      p.dx = (x - p.x) * 8;
      p.dy = (y - p.y) * 8;
      p.x = x;
      p.y = y;
    }
  });

  on("touchend", (e) => {
    for (let i = 0; i < e.changedTouches.length; i++)
      for (const p of pointers) if (e.changedTouches[i].identifier === p.id) p.down = false;
  });

  // Load burst (design system: 12 splats)
  multipleSplats(cfg.LOAD_BURST);
  render();

  return {
    setRunning(next: boolean) {
      if (destroyed || next === running) return;
      running = next;
      if (running) {
        refreshRect();
        last = 0;
        options.budget?.reset();
        raf = requestAnimationFrame(frame);
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      off.forEach((f) => f());
      resources.fbos.forEach((f) => gl.deleteFramebuffer(f));
      resources.textures.forEach((t) => gl.deleteTexture(t));
      resources.programs.forEach((p) => gl.deleteProgram(p));
      resources.shaders.forEach((s) => gl.deleteShader(s));
      resources.buffers.forEach((b) => gl.deleteBuffer(b));
      gl.deleteVertexArray(vao);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      shading = false;
    },
  };
}
