import { useEffect, useRef, useState } from "react";

/*
  Seasonal ASCII Lakeside — High-density GPU 24-bit color ASCII art renderer.

  Evaluates a procedural lakeside weeping willow, wooden rope swing, distant
  pine ridge, mirrored rippling water, sunlit bank, and seasonal particles
  (Summer -> Autumn -> Winter) in a single-pass WebGL fragment shader quantized
  to minute monospace glyph cells with clean figure-ground silhouette contrast.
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

bool onBranch(vec2 p, vec2 a, vec2 b, float r0, float r1) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h) < mix(r0, r1, h);
}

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
  vec3 sumTop = vec3(0.305, 0.639, 0.678); // #4ea3ad
  vec3 sumHor = vec3(0.847, 0.949, 0.910); // #d8f2e8

  vec3 autTop = vec3(0.349, 0.459, 0.600); // #597599
  vec3 autHor = vec3(0.957, 0.784, 0.573); // #f4c892

  vec3 winTop = vec3(0.482, 0.561, 0.659); // #7b8fa8
  vec3 winHor = vec3(0.875, 0.914, 0.961); // #dfe9f5

  vec3 topCol = sumTop * wSum + autTop * wAut + winTop * wWin;
  vec3 horCol = sumHor * wSum + autHor * wAut + winHor * wWin;

  float h = clamp((uv.y - 0.46) / 0.54, 0.0, 1.0);
  vec3 col = mix(horCol, topCol, pow(h, 0.78));

  // Soft drifting mist ribbons near the horizon
  float mist = fbm(vec2(uv.x * 3.4 + time * 0.012, h * 4.8));
  col = mix(col, horCol * 1.03, smoothstep(0.44, 0.84, mist) * 0.34 * (1.0 - h * 0.65));

  // Soft diagonal sunbeams from upper-left
  float rayCoord = uv.x * 0.76 + (1.0 - uv.y) * 0.54;
  float rays = sin(rayCoord * 22.0 + time * 0.16) * 0.5 + 0.5;
  rays *= sin(rayCoord * 10.5 - 0.6) * 0.5 + 0.5;
  float beamStrength = (wSum * 0.16 + wAut * 0.20 + wWin * 0.07) *
    smoothstep(0.92, 0.18, uv.x) * smoothstep(0.44, 0.95, uv.y);
  vec3 rayCol = mix(vec3(1.0, 0.96, 0.80), vec3(0.95, 0.97, 1.0), wWin);
  col += rayCol * rays * beamStrength;

  return col;
}

// Evaluate canopy & tendril envelope height along upper sky
float canopyEnvelope(float x, float time) {
  float sway = sin(time * 1.05 + x * 8.0) * 0.008;
  float u = clamp((x + sway - 0.16) / 0.82, 0.0, 1.0);
  float arch = 0.88 - 0.12 * sin(u * 3.14159);
  return arch;
}

void main() {
  vec2 cellPx = vec2(4.8, 6.6) * max(uDpr, 1.0);
  vec2 cellIdx = floor(gl_FragCoord.xy / cellPx);
  vec2 cellUv = fract(gl_FragCoord.xy / cellPx);
  vec2 uv = (cellIdx + 0.5) * cellPx / uRes;

  float aspect = uRes.x / max(uRes.y, 1.0);
  float time = uReduced > 0.5 ? 6.0 : uTime;
  float wSum, wAut, wWin;
  seasonWeights(uSeason, wSum, wAut, wWin);

  const float HORIZON = 0.47;
  float shoreCurve =
    0.17 +
    0.055 * smoothstep(0.55, 0.98, uv.x) +
    0.035 * smoothstep(0.32, 0.0, uv.x) +
    0.014 * sin(uv.x * 8.5);

  // Base sky
  vec3 col = sampleSky(uv, wSum, wAut, wWin, time);
  float hSky = clamp((uv.y - HORIZON) / 0.53, 0.0, 1.0);
  float glyphDensity = mix(0.36, 0.16, hSky) + (fbm(uv * vec2(8.0, 12.0)) - 0.5) * 0.10;
  float isSilhouette = 0.0;

  // Layer 1: Far hazy mountain silhouette (HORIZON .. HORIZON + 0.085)
  float mountainH =
    HORIZON + 0.042 +
    0.026 * sin(uv.x * 4.4 + 0.5) +
    0.015 * fbm(vec2(uv.x * 9.0, 1.7));
  if (uv.y >= HORIZON && uv.y < mountainH) {
    vec3 mSum = vec3(0.32, 0.54, 0.56);
    vec3 mAut = vec3(0.46, 0.48, 0.58);
    vec3 mWin = vec3(0.54, 0.62, 0.72);
    col = mSum * wSum + mAut * wAut + mWin * wWin;
    glyphDensity = 0.46;
  }

  // Layer 2: Nearer serrated pine treeline along horizon
  float pineNoise = fbm(vec2(uv.x * 16.0, 3.1));
  float pineSpikes = abs(sin(uv.x * 165.0)) * 0.012 + abs(sin(uv.x * 78.0 + 1.1)) * 0.008;
  float ridgeHeight = HORIZON + 0.014 + pineNoise * 0.034 + pineSpikes;
  if (uv.y >= HORIZON && uv.y < ridgeHeight) {
    vec3 sumRidge = vec3(0.11, 0.25, 0.20);
    vec3 autRidge = vec3(0.28, 0.18, 0.12);
    vec3 winRidge = vec3(0.18, 0.23, 0.30);
    col = sumRidge * wSum + autRidge * wAut + winRidge * wWin;
    glyphDensity = 0.66;
    isSilhouette = 0.85;
  }

  // Rippled mirrored lake between shoreCurve and HORIZON
  if (uv.y >= shoreCurve && uv.y < HORIZON) {
    float d = (HORIZON - uv.y) / max(HORIZON - shoreCurve, 0.01);
    float wave = sin(uv.y * 175.0 - time * 2.0 + uv.x * 16.0);
    float ripple = wave * 0.008 * (0.25 + d);
    ripple += (fbm(vec2(uv.x * 18.0, d * 26.0 - time * 0.32)) - 0.5) * 0.018;

    vec2 mirrorUv = vec2(uv.x + ripple, HORIZON + (HORIZON - uv.y) * 0.94);
    vec3 waterSky = sampleSky(mirrorUv, wSum, wAut, wWin, time);

    // Reflect far mountains and pine treeline in upper lake
    float mMtn = HORIZON + 0.042 + 0.026 * sin(mirrorUv.x * 4.4 + 0.5) + 0.015 * fbm(vec2(mirrorUv.x * 9.0, 1.7));
    if (mirrorUv.y < mMtn) {
      vec3 mCol = vec3(0.26, 0.46, 0.48) * wSum +
                  vec3(0.38, 0.40, 0.48) * wAut +
                  vec3(0.46, 0.54, 0.64) * wWin;
      waterSky = mix(waterSky, mCol, 0.52);
    }
    float mPine = HORIZON + 0.014 + fbm(vec2(mirrorUv.x * 16.0, 3.1)) * 0.034 + abs(sin(mirrorUv.x * 165.0)) * 0.011;
    if (mirrorUv.y < mPine) {
      vec3 pCol = vec3(0.12, 0.24, 0.21) * wSum +
                  vec3(0.24, 0.17, 0.13) * wAut +
                  vec3(0.18, 0.24, 0.31) * wWin;
      waterSky = mix(waterSky, pCol, 0.64);
    }

    // Soft reflected willow canopy silhouette along right half of water
    float refCanopy = smoothstep(0.42, 0.88, mirrorUv.x) * smoothstep(0.95, 0.52, mirrorUv.y);
    if (refCanopy > 0.25 && mirrorUv.y > 0.55) {
      vec3 canopyRef = vec3(0.14, 0.28, 0.16) * wSum +
                       vec3(0.34, 0.21, 0.10) * wAut +
                       vec3(0.20, 0.24, 0.30) * wWin;
      waterSky = mix(waterSky, canopyRef, refCanopy * 0.42);
    }

    vec3 waterTint = vec3(0.16, 0.46, 0.48) * wSum +
                     vec3(0.22, 0.34, 0.42) * wAut +
                     vec3(0.26, 0.35, 0.44) * wWin;
    col = mix(waterSky * 0.90, waterTint, 0.28 + d * 0.18);
    glyphDensity = clamp(0.38 + wave * 0.12, 0.26, 0.52);

    // Crisp bright shoreline foam edge
    if (uv.y - shoreCurve < 0.012) {
      vec3 shoreFoam = mix(vec3(0.84, 0.94, 0.92), vec3(0.92, 0.96, 1.0), wWin);
      col = mix(col, shoreFoam, 0.65);
      glyphDensity = 0.52;
    }

    // Twinkling sunlit water sparkles along swing corridor (x ~ 0.45..0.68)
    float glintBand = exp(-pow((uv.x - 0.56) / 0.16, 2.0));
    float spNoise = hash(cellIdx + floor(time * 3.2));
    float spThreshold = mix(0.952, 0.982, wWin);
    if (spNoise > spThreshold && glintBand > 0.22) {
      vec3 spCol = mix(vec3(0.96, 0.97, 0.88), vec3(0.98, 0.86, 0.65), wAut);
      col = mix(col, spCol, 0.88);
      glyphDensity = 0.60;
    }
  }

  // Foreground meadow / autumn bank / winter snowbank
  if (uv.y < shoreCurve) {
    float bankD = (shoreCurve - uv.y) / max(shoreCurve, 0.01);
    float turf = fbm(vec2(uv.x * 20.0, uv.y * 30.0));

    vec3 sumGrass = mix(vec3(0.15, 0.36, 0.11), vec3(0.56, 0.80, 0.22), turf);
    vec3 autGrass = mix(vec3(0.42, 0.25, 0.10), vec3(0.88, 0.62, 0.22), turf);
    vec3 winSnow = mix(vec3(0.72, 0.81, 0.92), vec3(0.96, 0.98, 1.0), turf * 0.65 + 0.35);

    col = sumGrass * wSum + autGrass * wAut + winSnow * wWin;
    glyphDensity = mix(0.32, 0.72, turf);

    if (wAut > 0.05) {
      float leafDot = hash(cellIdx * 1.37);
      if (leafDot > 0.915) {
        vec3 leafCol = leafDot > 0.96 ? vec3(0.96, 0.42, 0.12) : vec3(0.98, 0.75, 0.22);
        col = mix(col, leafCol, wAut * 0.88);
        glyphDensity = 0.58;
      }
    }

    // Cast shadow from willow trunk on right bank
    float treeShadow = smoothstep(0.70, 0.95, uv.x) * (1.0 - bankD * 0.32);
    col *= 1.0 - treeShadow * mix(0.44, 0.28, wWin);
  }

  // Wooden rope swing anchored at primary bough pivot (0.665, 0.82)
  float swingAngle = sin(time * 0.85) * 0.036;
  vec2 pivot = vec2(0.665, 0.82);
  vec2 rotOffset = vec2(sin(swingAngle), -cos(swingAngle));
  vec2 seatCenter = pivot + rotOffset * 0.50;
  vec2 perp = vec2(cos(swingAngle), sin(swingAngle));

  float halfSpan = 0.024;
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

  // Crisp oval swing ground shadow on foreground bank
  if (uv.y < shoreCurve) {
    float shDist = length(vec2((uv.x - seatCenter.x) * aspect * 0.85, (uv.y - 0.085) * 4.5));
    if (shDist < 0.055) {
      float shMask = 1.0 - smoothstep(0.02, 0.055, shDist);
      col *= 1.0 - shMask * 0.36;
      glyphDensity = max(glyphDensity, shMask * 0.62);
    }
  }

  if (ropeDist < 0.0038) {
    col = mix(vec3(0.15, 0.11, 0.08), vec3(0.28, 0.24, 0.22), wWin * 0.55);
    glyphDensity = 0.72;
    isSilhouette = 0.85;
  }
  if (seatDist < 0.010) {
    float topHighlight = smoothstep(botL.y - 0.004, botL.y + 0.006, uv.y);
    vec3 seatDark = vec3(0.24, 0.14, 0.07);
    vec3 seatLit = mix(vec3(0.58, 0.36, 0.18), vec3(0.76, 0.72, 0.68), wWin * 0.65);
    col = mix(seatDark, seatLit, topHighlight);
    glyphDensity = 0.90;
    isSilhouette = 0.85;
  }

  // Gnarled weeping willow trunk & arching primary boughs (dark silhouette against sky)
  float trunkWave = 0.91 + 0.016 * sin(uv.y * 6.5) - smoothstep(0.45, 0.18, uv.y) * 0.012;
  float rootFlare = smoothstep(0.32, 0.18, uv.y) * 0.028;
  float trunkHalf = mix(0.068, 0.042, clamp((uv.y - 0.18) / 0.76, 0.0, 1.0)) + rootFlare;
  float barkNoise = fbm(vec2(uv.x * 52.0, uv.y * 18.0));
  bool isTrunk = uv.y > 0.185 && uv.y < 0.94 && abs(uv.x - trunkWave) < trunkHalf;

  bool isBranch =
    onBranch(pAspect, vec2(0.89 * aspect, 0.76), vec2(0.665 * aspect, 0.82), 0.022, 0.015) ||
    onBranch(pAspect, vec2(0.665 * aspect, 0.82), vec2(0.34 * aspect, 0.87), 0.015, 0.007) ||
    onBranch(pAspect, vec2(0.88 * aspect, 0.67), vec2(0.52 * aspect, 0.77), 0.018, 0.011) ||
    onBranch(pAspect, vec2(0.52 * aspect, 0.77), vec2(0.22 * aspect, 0.82), 0.011, 0.006) ||
    onBranch(pAspect, vec2(0.74 * aspect, 0.80), vec2(0.48 * aspect, 0.95), 0.013, 0.006) ||
    onBranch(pAspect, vec2(0.92 * aspect, 0.73), vec2(0.99 * aspect, 0.84), 0.015, 0.008);

  if (isTrunk || isBranch) {
    vec3 barkDark = vec3(0.110, 0.078, 0.063); // #1c1410
    vec3 barkRim = vec3(0.239, 0.176, 0.133);  // #3d2d22
    float leftRim = isTrunk ? smoothstep(trunkWave + 0.01, trunkWave - trunkHalf, uv.x) : barkNoise;
    vec3 barkCol = mix(barkDark, barkRim, barkNoise * 0.65 + leftRim * 0.35);
    if (wWin > 0.15 && (leftRim > 0.55 || barkNoise > 0.62)) {
      barkCol = mix(barkCol, vec3(0.68, 0.75, 0.84), wWin * 0.30);
    }
    col = barkCol;
    glyphDensity = mix(0.82, 0.96, barkNoise);
    isSilhouette = 1.0;
  }

  // Hanging weeping willow foliage & wispy organic tendrils anchored along arching boughs
  // Keep central corridor around swing ropes (x: 0.62..0.71 below y=0.79) clear so swing pops!
  bool swingClearZone = uv.x > 0.62 && uv.x < 0.71 && uv.y < 0.79;
  float sway = sin(time * 1.1 + uv.x * 8.5 + uv.y * 2.2) * 0.009;
  float xSway = uv.x + sway;

  // Smooth continuous drape bottom (no discrete floor() bar-chart steps)
  float drapeNoise = fbm(vec2(xSway * 10.5, 2.3));
  float minLen = mix(0.56, 0.66, wWin) + 0.14 * drapeNoise + 0.06 * smoothstep(0.45, 0.18, uv.x);
  float maxTop = canopyEnvelope(uv.x, time) + 0.14;

  // Vertical wispy frond strands using smooth anisotropic fbm (high X freq, low Y freq)
  float wispField = fbm(vec2(xSway * 64.0, uv.y * 4.5));
  float fineStrand = fbm(vec2((xSway + 0.02) * 105.0, uv.y * 6.0));
  float taperBottom = smoothstep(minLen, minLen + 0.10, uv.y);
  float taperLeft = smoothstep(0.18, 0.34, uv.x);
  float taperTop = smoothstep(maxTop + 0.04, maxTop - 0.04, uv.y);
  float willowMask = taperBottom * taperLeft * taperTop * (swingClearZone ? 0.0 : 1.0);

  // Let dark inner trunk & primary boughs show cleanly through subtle breaks in foliage
  float crownDensity = mix(0.38, 0.66, wWin);
  float wispDensity = mix(0.50, 0.78, wWin);
  float leafCluster = fbm(vec2(xSway * 24.0, uv.y * 16.0));

  bool isCanopyCrown = uv.y > 0.78 && willowMask > 0.25 && leafCluster > crownDensity && !isBranch;
  bool isWispyFrond = willowMask > 0.22 && (wispField * 0.65 + fineStrand * 0.35) > wispDensity && !isTrunk && !isBranch;
  bool hasFoliage = isCanopyCrown || isWispyFrond;

  if (hasFoliage) {
    float lit = clamp((leafCluster - 0.28) * 1.9 + (wispField - 0.42) * 0.9 + (1.0 - uv.x) * 0.18, 0.0, 1.0);
    vec3 sumLeaf = mix(vec3(0.141, 0.302, 0.110), vec3(0.553, 0.831, 0.282), lit); // #244d1c -> #8dd448
    vec3 autLeaf = mix(vec3(0.420, 0.157, 0.047), vec3(0.961, 0.714, 0.220), lit); // #6b280c -> #f5b638
    vec3 winTwig = mix(vec3(0.137, 0.145, 0.173), vec3(0.714, 0.780, 0.863), lit * 0.72); // #23252c -> #b6c7dc

    col = sumLeaf * wSum + autLeaf * wAut + winTwig * wWin;
    glyphDensity = mix(0.62, 0.88, lit);
    isSilhouette = max(isSilhouette, mix(0.68, 0.88, 1.0 - lit));
  }

  // Seasonal drifting particles (fireflies in Summer, leaves in Autumn, snow in Winter)
  vec2 pVel = vec2(-time * (0.45 + wWin * 1.15), time * (1.2 + wAut * 1.3 + wWin * 0.8));
  vec2 pCell = floor(cellIdx + pVel);
  float pRand = hash(pCell);
  if (pRand > 0.9935) {
    vec3 pSum = vec3(0.88, 0.98, 0.46);
    vec3 pAut = pRand > 0.9968 ? vec3(0.98, 0.48, 0.14) : vec3(0.98, 0.78, 0.24);
    vec3 pWin = vec3(0.96, 0.98, 1.0);
    col = mix(col, pSum * wSum + pAut * wAut + pWin * wWin, 0.92);
    glyphDensity = 0.58;
    isSilhouette = 0.0;
  }

  // Map semantic density + ordered 2x2 Bayer dither to sharpened 16-glyph ASCII atlas
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float dither = bayer2(cellIdx) * 0.045;
  float glyphIdx = floor(clamp(glyphDensity + dither, 0.0, 0.999) * 15.99);
  vec2 atlasUv = vec2((glyphIdx + cellUv.x) / 16.0, cellUv.y);
  float glyphAlpha = smoothstep(0.16, 0.84, texture2D(uAtlas, atlasUv).r);

  // Illuminated vs dark-silhouette cell compositing for crisp figure-ground legibility
  vec3 lumCellBg = col * mix(0.64, 0.80, clamp(lum, 0.0, 1.0));
  vec3 lumGlyphCol = clamp(col * 1.18 + vec3(0.06), 0.0, 1.0);
  vec3 silCellBg = col * 0.42;
  vec3 silGlyphCol = col * 0.82;

  vec3 cellBg = mix(lumCellBg, silCellBg, isSilhouette);
  vec3 glyphInk = mix(lumGlyphCol, silGlyphCol, isSilhouette);
  vec3 skyTextInk = mix(col * 0.72, lumGlyphCol, 0.55);
  glyphInk = mix(
    skyTextInk,
    glyphInk,
    clamp(isSilhouette + (1.0 - smoothstep(0.65, 0.95, lum)), 0.0, 1.0)
  );

  vec3 finalCol = mix(cellBg, glyphInk, glyphAlpha);

  // Subtle edge vignette keeping central swing corridor crisp
  vec2 vg = uv - 0.5;
  finalCol *= 1.0 - dot(vg, vg) * 0.22;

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
