import { useEffect, useRef, useState } from "react";

/*
  Peaceful Minute-ASCII Salar de Uyuni — GPU-accelerated color ASCII horizon.

  Evaluates a meditative mirror-horizon salt flat (drifting cloud banks, soft
  horizon bloom, whisper-faint Andean ridge, glass-like shallow-rippled water
  reflection, crystalline salt-polygon seams, and Dawn -> Day -> Dusk light)
  quantized to crisp minute monospace glyphs in a single WebGL pass.
*/

const GLYPH_RAMP = " .'`^,:;~-=+*#%@";
const ATLAS_COUNT = GLYPH_RAMP.length; // 16 glyphs
const TILE_SIZE = 32;

const LIGHT_TARGETS = {
  dawn: 0.15,
  day: 1.15,
  dusk: 2.15,
  summer: 1.15,
  autumn: 2.15,
  winter: 0.15,
};

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform float uSeason;   // 0..3 cyclical (0=Dawn, 1=Day, 2=Dusk)
uniform float uDpr;
uniform float uReduced;
uniform sampler2D uAtlas;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float bayer2(vec2 p) {
  vec2 m = mod(floor(p), 2.0);
  float v = m.x + m.y * 2.0;
  if (v < 0.5) return -0.375;
  if (v < 1.5) return 0.375;
  if (v < 2.5) return 0.125;
  return -0.125;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

// Smooth cyclical weights across 0..3 (0=Dawn, 1=Soft Day, 2=Golden Dusk)
void lightWeights(float s, out float wDawn, out float wDay, out float wDusk) {
  float m = mod(s, 3.0);
  if (m < 1.0) {
    float k = smoothstep(0.55, 1.0, m);
    wDawn = 1.0 - k;
    wDay = k;
    wDusk = 0.0;
  } else if (m < 2.0) {
    float k = smoothstep(0.55, 1.0, m - 1.0);
    wDawn = 0.0;
    wDay = 1.0 - k;
    wDusk = k;
  } else {
    float k = smoothstep(0.55, 1.0, m - 2.0);
    wDawn = k;
    wDay = 0.0;
    wDusk = 1.0 - k;
  }
}

void uyuniPalette(float s, out vec3 zen, out vec3 mid, out vec3 hor) {
  float wDawn, wDay, wDusk;
  lightWeights(s, wDawn, wDay, wDusk);

  // Dawn
  vec3 z0 = vec3(0.24, 0.34, 0.54);
  vec3 m0 = vec3(0.76, 0.58, 0.66);
  vec3 h0 = vec3(0.96, 0.81, 0.67);

  // Soft Day
  vec3 z1 = vec3(0.32, 0.50, 0.72);
  vec3 m1 = vec3(0.68, 0.80, 0.90);
  vec3 h1 = vec3(0.91, 0.94, 0.96);

  // Golden Dusk
  vec3 z2 = vec3(0.20, 0.25, 0.44);
  vec3 m2 = vec3(0.64, 0.48, 0.61);
  vec3 h2 = vec3(0.94, 0.65, 0.48);

  zen = z0 * wDawn + z1 * wDay + z2 * wDusk;
  mid = m0 * wDawn + m1 * wDay + m2 * wDusk;
  hor = h0 * wDawn + h1 * wDay + h2 * wDusk;
}

void evalSky(
  float h,
  vec2 p,
  float uvx,
  vec3 zen,
  vec3 mid,
  vec3 hor,
  float time,
  out vec3 col,
  out float density
) {
  float hh = clamp(h, 0.0, 1.0);
  col = mix(hor, mid, smoothstep(0.0, 0.42, hh));
  col = mix(col, zen, smoothstep(0.35, 1.0, hh));

  // Wide, flat, slowly drifting cloud banks
  vec2 cp = vec2(p.x * 1.10 + time * 0.008, (hh + 0.05) * 3.2 - time * 0.003);
  float c = fbm(cp * 2.1);
  c = smoothstep(0.42, 0.88, c);
  c *= smoothstep(0.03, 0.30, hh) * (1.0 - smoothstep(0.74, 1.0, hh) * 0.52);

  vec3 cloudLit = mix(vec3(1.0, 0.99, 0.97), hor, 0.35);
  col = mix(col, cloudLit, c * 0.62);

  // Warm solar horizon bloom & soft center-corridor sun glow
  col += hor * 0.28 * exp(-hh * 11.5);
  float sunCorridor = exp(-pow((uvx - 0.52) / 0.24, 2.0)) * exp(-hh * 6.5);
  col += mix(hor, vec3(1.0, 0.98, 0.92), 0.45) * sunCorridor * 0.16;

  // Airy sky density rising smoothly inside sunlit cloud billows
  float skyBase = mix(0.28, 0.14, hh);
  density = mix(skyBase, mix(0.42, 0.72, c), smoothstep(0.05, 0.55, c));
}

void main() {
  vec2 cellPx = vec2(4.6, 6.4) * max(uDpr, 1.0);
  vec2 cellIdx = floor(gl_FragCoord.xy / cellPx);
  vec2 cellUv = fract(gl_FragCoord.xy / cellPx);
  vec2 uv = (cellIdx + 0.5) * cellPx / uRes;

  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float time = uReduced > 0.5 ? 120.0 : uTime;

  const float HORIZON = 0.51;

  vec3 zen, mid, hor;
  uyuniPalette(uSeason, zen, mid, hor);

  vec3 col;
  float glyphDensity;

  if (uv.y >= HORIZON) {
    float h = (uv.y - HORIZON) / (1.0 - HORIZON);
    evalSky(h, p, uv.x, zen, mid, hor, time, col, glyphDensity);

    // Whisper-faint distant Andean ridge along the horizon
    float ridgeH = HORIZON + 0.012 + 0.014 * fbm(vec2(uv.x * 5.5, 1.4));
    if (uv.y < ridgeH) {
      vec3 ridgeCol = mix(mid * 0.62, hor * 0.85, 0.45);
      col = mix(col, ridgeCol, 0.28);
      glyphDensity = mix(glyphDensity, 0.44, 0.35);
    }
  } else {
    float d = (HORIZON - uv.y) / HORIZON;

    // Millimeter-shallow Uyuni salt-flat ripples widening slowly toward viewer
    float rip = fbm(vec2(p.x * 4.6, d * 13.0 - time * 0.08)) - 0.5;
    float rip2 = fbm(vec2(p.x * 10.5 + 4.0, d * 24.0 - time * 0.13)) - 0.5;
    float warp = (rip * 0.018 + rip2 * 0.007) * smoothstep(0.0, 0.55, d);

    float h = d * (1.0 - HORIZON) / HORIZON + warp;
    vec2 pr = vec2(p.x + warp * 0.6, p.y);
    float skyDensity;
    evalSky(max(h, 0.0), pr, uv.x + warp * 0.4, zen, mid, hor, time, col, skyDensity);

    // Whisper-faint mirrored ridge close to the waterline
    float mRidgeH = 0.025 + 0.028 * fbm(vec2((uv.x + warp * 0.4) * 5.5, 1.4));
    if (max(h, 0.0) < mRidgeH) {
      vec3 mRidgeCol = mix(mid * 0.62, hor * 0.85, 0.45);
      col = mix(col, mRidgeCol, 0.22);
    }

    // Subtle reflection attenuation & gentle near-field desaturation
    col *= 0.93 - d * 0.11;
    col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), d * 0.14);

    // Faint crystalline salt-polygon seams in near field
    vec2 sp = vec2(p.x * 6.8, d * 8.5);
    float seam = abs(fbm(sp) - 0.5);
    seam = 1.0 - smoothstep(0.0, 0.05, seam);
    float seamMask = seam * smoothstep(0.24, 0.95, d);
    col = mix(col, col * 1.06 + 0.025, seamMask * 0.38);

    // Horizontal water texture modulated by shallow ripples & mirrored clouds
    float rippleDensity = clamp(0.32 + rip * 0.24 + (skyDensity - 0.24) * 0.55, 0.24, 0.54);
    glyphDensity = mix(rippleDensity, 0.58, seamMask * 0.45);

    // Subtle slow water sparkles within central sunlit reflection path
    float glintBand = exp(-pow((uv.x - 0.52) / 0.22, 2.0));
    float spNoise = hash(cellIdx + floor(time * 1.4));
    if (spNoise > 0.985 && glintBand > 0.22) {
      col = mix(col, mix(hor, vec3(1.0), 0.72), 0.78);
      glyphDensity = 0.72;
    }
  }

  // Radiant horizon waterline glow
  float line = 1.0 - smoothstep(0.0, 0.010, abs(uv.y - HORIZON));
  col = mix(col, mix(hor, vec3(1.0), 0.50), line * 0.62);
  glyphDensity = mix(glyphDensity, 0.56, line * 0.75);

  // Ordered 2x2 Bayer dither & sharpened atlas lookup
  float dither = bayer2(cellIdx) * 0.035;
  float glyphIdx = floor(clamp(glyphDensity + dither, 0.0, 0.999) * 15.99);
  vec2 atlasUv = vec2((glyphIdx + cellUv.x) / 16.0, cellUv.y);
  float glyphAlpha = smoothstep(0.16, 0.84, texture2D(uAtlas, atlasUv).r);

  // Calm illuminated cell composite preserving crisp minute ASCII texture
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 cellBg = col * mix(0.66, 0.82, clamp(lum, 0.0, 1.0));
  vec3 darkInk = col * 0.54;
  vec3 lightInk = clamp(col * 1.16 + vec3(0.05), 0.0, 1.0);
  vec3 glyphInk = mix(darkInk, lightInk, smoothstep(0.22, 0.72, glyphDensity));
  vec3 finalCol = mix(cellBg, glyphInk, glyphAlpha);

  // Gentle cinematic falloff at frame edges
  vec2 vg = uv - 0.5;
  finalCol *= 1.0 - dot(vg, vg) * 0.28;

  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;

function createGlyphAtlasTexture(gl) {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_COUNT * TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.font =
      "700 26px ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < ATLAS_COUNT; i++) {
      ctx.fillText(GLYPH_RAMP[i], i * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE / 2 + 1);
    }
  }

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  return tex;
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(log || "shader compile failed");
  }
  return sh;
}

export default function AsciiLakesideScene({
  reduced = false,
  season = "auto",
}) {
  const canvasRef = useRef(null);
  const seasonPropRef = useRef(season);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    seasonPropRef.current = season;
  }, [season]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let gl;
    try {
      gl =
        canvas.getContext("webgl", {
          antialias: false,
          alpha: false,
          powerPreference: "low-power",
        }) || canvas.getContext("experimental-webgl");
    } catch {
      gl = null;
    }

    if (!gl) {
      setFailed(true);
      return;
    }

    let program;
    let atlasTex;
    try {
      const vs = compile(gl, gl.VERTEX_SHADER, VERT);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || "link failed");
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      atlasTex = createGlyphAtlasTexture(gl);
    } catch (err) {
      console.warn("AsciiLakesideScene: falling back to CSS gradient —", err.message);
      setFailed(true);
      return;
    }

    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(program, "uRes");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uSeason = gl.getUniformLocation(program, "uSeason");
    const uDpr = gl.getUniformLocation(program, "uDpr");
    const uReduced = gl.getUniformLocation(program, "uReduced");
    const uAtlas = gl.getUniformLocation(program, "uAtlas");

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(uAtlas, 0);

    let currentDpr = 1;
    const resize = () => {
      currentDpr = Math.min(window.devicePixelRatio || 1, 2.0);
      const w = Math.floor(window.innerWidth * currentDpr);
      const h = Math.floor(window.innerHeight * currentDpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        canvas.style.width = `${window.innerWidth}px`;
        canvas.style.height = `${window.innerHeight}px`;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();

    let resizeTimer;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    };
    window.addEventListener("resize", onResize);

    let raf = 0;
    let running = true;
    const start = performance.now();
    let lightValue = 0.25;

    const draw = () => {
      if (!running) return;
      const t = (performance.now() - start) / 1000;
      const mode = seasonPropRef.current;

      if (mode === "auto") {
        // Gentle ~35-second meditative cycle across Dawn -> Day -> Dusk
        lightValue = (t * 0.085) % 3.0;
      } else {
        const target = LIGHT_TARGETS[mode] ?? 1.15;
        lightValue += (target - lightValue) * 0.06;
      }

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uSeason, lightValue);
      gl.uniform1f(uDpr, currentDpr);
      gl.uniform1f(uReduced, reduced ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw();

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!reduced) {
        running = true;
        draw();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onLost = (e) => {
      e.preventDefault();
      running = false;
      cancelAnimationFrame(raf);
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.deleteTexture(atlasTex);
      gl.deleteProgram(program);
      gl.deleteBuffer(buf);
    };
  }, [reduced]);

  if (failed) {
    return <div className="fixed inset-0 z-0 ae-ascii-fallback" aria-hidden="true" />;
  }

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-0 block"
      aria-hidden="true"
    />
  );
}
