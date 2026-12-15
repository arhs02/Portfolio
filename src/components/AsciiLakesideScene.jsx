import { useEffect, useRef, useState } from "react";

/*
  Seasonal ASCII Lakeside — GPU-accelerated 24-bit color ASCII art renderer.

  Pre-bakes a 16-glyph luminance-ordered monospace ramp onto an offscreen canvas
  atlas once, then evaluates a procedural lakeside willow, rope swing, mirrored
  rippling water, volumetric sunbeams, and seasonal particles (Summer → Autumn →
  Winter) inside a single-pass WebGL fragment shader quantized to crisp cells.
*/

const GLYPH_RAMP = " .,:;-~=+*#%@MW&";
const ATLAS_COUNT = GLYPH_RAMP.length;
const TILE_SIZE = 32;

const SEASON_TARGETS = {
  summer: 0.12,
  autumn: 1.15,
  winter: 2.15,
};

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform float uSeason;   // 0..3 cyclical (0=Summer, 1=Autumn, 2=Winter)
uniform float uDpr;
uniform float uReduced;
uniform sampler2D uAtlas;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.04;
    a *= 0.5;
  }
  return v;
}

float distToSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

// Seasonal weights (sum to 1.0 across 0..3 cycle)
void seasonWeights(float s, out float wSum, out float wAut, out float wWin) {
  float m = mod(s, 3.0);
  if (m < 1.0) {
    float k = smoothstep(0.55, 1.0, m);
    wSum = 1.0 - k;
    wAut = k;
    wWin = 0.0;
  } else if (m < 2.0) {
    float k = smoothstep(0.55, 1.0, m - 1.0);
    wSum = 0.0;
    wAut = 1.0 - k;
    wWin = k;
  } else {
    float k = smoothstep(0.55, 1.0, m - 2.0);
    wSum = k;
    wAut = 0.0;
    wWin = 1.0 - k;
  }
}

vec3 sampleSky(vec2 uv, float wSum, float wAut, float wWin, float time) {
  vec3 sumTop = vec3(0.32, 0.62, 0.68);
  vec3 sumHor = vec3(0.76, 0.92, 0.86);

  vec3 autTop = vec3(0.36, 0.48, 0.62);
  vec3 autHor = vec3(0.92, 0.78, 0.60);

  vec3 winTop = vec3(0.50, 0.58, 0.68);
  vec3 winHor = vec3(0.84, 0.89, 0.94);

  vec3 topCol = sumTop * wSum + autTop * wAut + winTop * wWin;
  vec3 horCol = sumHor * wSum + autHor * wAut + winHor * wWin;

  float h = clamp((uv.y - 0.43) / 0.57, 0.0, 1.0);
  vec3 col = mix(horCol, topCol, pow(h, 0.75));

  // Soft drifting mist bands
  float mist = fbm(vec2(uv.x * 3.2 + time * 0.014, h * 4.5));
  col = mix(col, horCol * 1.04, smoothstep(0.45, 0.85, mist) * 0.35 * (1.0 - h * 0.6));

  // Diagonal volumetric sunbeams from upper-left
  float rayCoord = uv.x * 0.78 + (1.0 - uv.y) * 0.52;
  float rays = sin(rayCoord * 24.0 + time * 0.18) * 0.5 + 0.5;
  rays *= sin(rayCoord * 11.0 - 0.7) * 0.5 + 0.5;
  float beamStrength = (wSum * 0.22 + wAut * 0.26 + wWin * 0.08) *
    smoothstep(0.95, 0.15, uv.x) * smoothstep(0.38, 0.95, uv.y);
  vec3 rayCol = mix(vec3(1.0, 0.96, 0.78), vec3(0.95, 0.97, 1.0), wWin);
  col += rayCol * rays * beamStrength;

  return col;
}

void main() {
  vec2 cellPx = vec2(8.5, 11.5) * max(uDpr, 1.0);
  vec2 cellIdx = floor(gl_FragCoord.xy / cellPx);
  vec2 cellUv = fract(gl_FragCoord.xy / cellPx);
  vec2 uv = (cellIdx + 0.5) * cellPx / uRes;

  float aspect = uRes.x / max(uRes.y, 1.0);
  float time = uReduced > 0.5 ? 6.0 : uTime;
  float wSum, wAut, wWin;
  seasonWeights(uSeason, wSum, wAut, wWin);

  const float HORIZON = 0.45;
  float shoreCurve = 0.22 + 0.024 * sin(uv.x * 5.2 + 0.6) + 0.012 * cos(uv.x * 11.0);

  vec3 col = sampleSky(uv, wSum, wAut, wWin, time);

  // Distant wooded ridge above horizon
  float ridgeNoise = fbm(vec2(uv.x * 14.0, 2.3));
  float ridgeHeight = HORIZON + 0.025 + ridgeNoise * 0.07;
  if (uv.y >= HORIZON && uv.y < ridgeHeight) {
    vec3 sumRidge = vec3(0.16, 0.34, 0.26);
    vec3 autRidge = vec3(0.42, 0.28, 0.18);
    vec3 winRidge = vec3(0.28, 0.34, 0.42);
    vec3 ridgeCol = sumRidge * wSum + autRidge * wAut + winRidge * wWin;
    col = mix(col, ridgeCol, 0.78);
  }

  // Rippling mirrored lake between shoreCurve and HORIZON
  if (uv.y >= shoreCurve && uv.y < HORIZON) {
    float d = (HORIZON - uv.y) / max(HORIZON - shoreCurve, 0.01);
    float ripple = sin(uv.y * 145.0 - time * 2.1 + uv.x * 14.0) * 0.012 * (0.3 + d);
    ripple += (fbm(vec2(uv.x * 16.0, d * 24.0 - time * 0.35)) - 0.5) * 0.025;

    vec2 mirrorUv = vec2(uv.x + ripple, HORIZON + (HORIZON - uv.y) * 0.92);
    vec3 waterSky = sampleSky(mirrorUv, wSum, wAut, wWin, time);

    // Mirror distant shore silhouette softly in top of lake
    float mRidge = HORIZON + 0.025 + fbm(vec2(mirrorUv.x * 14.0, 2.3)) * 0.07;
    if (mirrorUv.y < mRidge) {
      vec3 rCol = vec3(0.14, 0.30, 0.26) * wSum +
                  vec3(0.34, 0.24, 0.18) * wAut +
                  vec3(0.24, 0.30, 0.38) * wWin;
      waterSky = mix(waterSky, rCol, 0.55);
    }

    vec3 waterTint = vec3(0.16, 0.48, 0.48) * wSum +
                     vec3(0.22, 0.36, 0.44) * wAut +
                     vec3(0.28, 0.36, 0.44) * wWin;
    col = mix(waterSky * 0.84, waterTint, 0.34 + d * 0.18);

    // Sunlit glints & shimmering water sparkles
    float glintBand = exp(-pow((uv.x - 0.42) / 0.26, 2.0));
    float spNoise = hash(cellIdx + floor(time * 3.5));
    float spThreshold = mix(0.955, 0.985, wWin);
    if (spNoise > spThreshold && glintBand > 0.25) {
      col += vec3(0.85, 0.92, 0.95) * glintBand * (1.0 - wWin * 0.45);
    }
  }

  // Foreground grassy / autumn / snow bank
  if (uv.y < shoreCurve) {
    float bankD = (shoreCurve - uv.y) / max(shoreCurve, 0.01);
    float turf = fbm(vec2(uv.x * 18.0, uv.y * 28.0));

    vec3 sumGrass = mix(vec3(0.18, 0.38, 0.12), vec3(0.62, 0.84, 0.24), turf);
    vec3 autGrass = mix(vec3(0.46, 0.30, 0.12), vec3(0.86, 0.64, 0.24), turf);
    vec3 winSnow = mix(vec3(0.76, 0.83, 0.93), vec3(0.96, 0.98, 1.0), turf * 0.7 + 0.3);

    col = sumGrass * wSum + autGrass * wAut + winSnow * wWin;

    // Fallen autumn leaves scattered on the grass
    if (wAut > 0.05) {
      float leafDot = hash(cellIdx * 1.37);
      if (leafDot > 0.91) {
        vec3 leafCol = leafDot > 0.96 ? vec3(0.96, 0.45, 0.14) : vec3(0.98, 0.76, 0.22);
        col = mix(col, leafCol, wAut * 0.85);
      }
    }

    // Cast shadow from willow trunk on right
    float treeShadow = smoothstep(0.68, 0.95, uv.x) * (1.0 - bankD * 0.35);
    col *= 1.0 - treeShadow * mix(0.42, 0.28, wWin);
  }

  // Pendulum wooden rope swing (centered around x ~ 0.48, shifted gently away from left intro card)
  float swingAngle = sin(time * 0.9) * 0.032;
  vec2 pivot = vec2(0.50, 0.88);
  vec2 rotOffset = vec2(sin(swingAngle), -cos(swingAngle));
  vec2 seatCenter = pivot + rotOffset * 0.63;
  vec2 perp = vec2(cos(swingAngle), sin(swingAngle));

  float halfSpan = 0.042;
  vec2 topL = pivot - perp * halfSpan;
  vec2 topR = pivot + perp * halfSpan;
  vec2 botL = seatCenter - perp * halfSpan;
  vec2 botR = seatCenter + perp * halfSpan;

  vec2 pAspect = vec2(uv.x * aspect, uv.y);
  float ropeDist = min(
    distToSegment(pAspect, vec2(topL.x * aspect, topL.y), vec2(botL.x * aspect, botL.y)),
    distToSegment(pAspect, vec2(topR.x * aspect, topR.y), vec2(botR.x * aspect, botR.y))
  );
  float seatDist = distToSegment(
    pAspect,
    vec2((botL.x - 0.008) * aspect, botL.y),
    vec2((botR.x + 0.008) * aspect, botR.y)
  );

  // Subtle swing shadow on bank
  if (uv.y < shoreCurve) {
    float shDist = length(vec2((uv.x - seatCenter.x) * aspect * 0.7, (uv.y - 0.11) * 3.8));
    if (shDist < 0.065) {
      col *= 0.68;
    }
  }

  if (ropeDist < 0.0045) {
    vec3 ropeCol = mix(vec3(0.58, 0.48, 0.34), vec3(0.76, 0.70, 0.62), wWin);
    col = mix(col, ropeCol, 0.92);
  }
  if (seatDist < 0.011) {
    vec3 seatCol = mix(vec3(0.66, 0.44, 0.24), vec3(0.84, 0.74, 0.60), wWin);
    col = seatCol;
  }

  // Willow tree trunk & arching primary branch on right
  float trunkWave = 0.90 + 0.018 * sin(uv.y * 7.0);
  float trunkHalf = mix(0.085, 0.048, clamp((uv.y - 0.16) / 0.7, 0.0, 1.0));
  float barkNoise = fbm(vec2(uv.x * 45.0, uv.y * 16.0));
  bool isTrunk = uv.y > 0.16 && uv.y < 0.92 && abs(uv.x - trunkWave) < trunkHalf;

  // Sweeping upper branches arching left from trunk
  float limb1 = distToSegment(pAspect, vec2(0.88 * aspect, 0.72), vec2(0.45 * aspect, 0.87));
  float limb2 = distToSegment(pAspect, vec2(0.89 * aspect, 0.66), vec2(0.24 * aspect, 0.78));
  float limb3 = distToSegment(pAspect, vec2(0.62 * aspect, 0.80), vec2(0.34 * aspect, 0.94));
  float branchDist = min(limb1, min(limb2, limb3));

  if (isTrunk || branchDist < 0.016) {
    vec3 barkBase = mix(vec3(0.16, 0.11, 0.08), vec3(0.28, 0.20, 0.16), barkNoise);
    if (wWin > 0.2 && uv.x < trunkWave) {
      barkBase = mix(barkBase, vec3(0.65, 0.72, 0.82), wWin * 0.28);
    }
    col = barkBase;
  }

  // Hanging willow tendrils & seasonal canopy foliage across top/right
  float canopyZone = smoothstep(0.56, 0.88, uv.y) * smoothstep(0.12, 0.92, uv.x);
  float sway = sin(time * 1.15 + uv.x * 9.0) * 0.012;
  float tendrilStrips = sin((uv.x + sway) * 105.0);
  float tendrilLength = 0.48 + 0.28 * hash(vec2(floor((uv.x + sway) * 34.0), 1.0));
  bool inTendril = uv.y > tendrilLength && uv.y < 0.88 && uv.x > 0.16 && uv.x < 0.96 && tendrilStrips > 0.35;

  float leafCluster = fbm(vec2((uv.x + sway) * 16.0, uv.y * 14.0));
  float leafPresence = mix(0.42, 0.72, wWin); // Thinner leaves in winter
  bool hasLeaves = (canopyZone > 0.28 && leafCluster > leafPresence) ||
                   (inTendril && leafCluster > mix(0.32, 0.64, wWin));

  if (hasLeaves) {
    float lit = clamp((leafCluster - 0.35) * 2.2 + (1.0 - uv.x) * 0.25, 0.0, 1.0);
    vec3 sumLeaf = mix(vec3(0.14, 0.32, 0.10), vec3(0.72, 0.92, 0.28), lit);
    vec3 autLeaf = mix(vec3(0.55, 0.20, 0.06), vec3(0.98, 0.74, 0.22), lit);
    vec3 winTwig = mix(vec3(0.24, 0.22, 0.24), vec3(0.78, 0.84, 0.92), lit * 0.7);
    col = sumLeaf * wSum + autLeaf * wAut + winTwig * wWin;
  }

  // Seasonal drifting particles (fireflies in Summer, falling leaves in Autumn, snow in Winter)
  vec2 pCell = floor(cellIdx + vec2(-time * (0.4 + wWin * 0.9), time * (1.2 + wAut * 1.4)));
  float pRand = hash(pCell);
  if (pRand > 0.992) {
    vec3 pSum = vec3(0.86, 0.98, 0.45);
    vec3 pAut = pRand > 0.996 ? vec3(0.98, 0.48, 0.14) : vec3(0.98, 0.78, 0.24);
    vec3 pWin = vec3(0.96, 0.98, 1.0);
    col = mix(col, pSum * wSum + pAut * wAut + pWin * wWin, 0.92);
  }

  // Map luminance + subtle cell micro-dither to 16-glyph ASCII atlas + soft phosphor bloom
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float dither = (hash(cellIdx * 1.73) - 0.5) * 0.16;
  float glyphIdx = floor(clamp(lum + dither, 0.0, 0.999) * 15.99);
  vec2 atlasUv = vec2((glyphIdx + cellUv.x) / 16.0, cellUv.y);
  float glyphAlpha = texture2D(uAtlas, atlasUv).r;

  vec3 bgDark = vec3(0.032, 0.045, 0.072);
  vec3 bloom = col * 0.22;
  vec3 finalCol = bgDark + bloom + col * glyphAlpha * 0.94;

  // Subtle edge vignette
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
      "700 24px ui-monospace, 'SF Mono', Menlo, Monaco, Consolas, monospace";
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
      currentDpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
    let seasonValue = 0.15;

    const draw = () => {
      if (!running) return;
      const t = (performance.now() - start) / 1000;
      const mode = seasonPropRef.current;

      if (mode === "auto") {
        // Gentle 27-second cycle across Summer -> Autumn -> Winter
        const autoTarget = (t * 0.11) % 3.0;
        seasonValue = autoTarget;
      } else {
        const target = SEASON_TARGETS[mode] ?? 0.15;
        seasonValue += (target - seasonValue) * 0.06;
      }

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uSeason, seasonValue);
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
