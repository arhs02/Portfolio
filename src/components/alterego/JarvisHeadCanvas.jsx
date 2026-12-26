import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const UYUNI_LIGHT_PALETTES = {
  dawn: {
    rimHex: "#f4b6a4",
    keyHex: "#fff0e2",
    rimIntensity: 1.62,
  },
  day: {
    rimHex: "#cfe0f2",
    keyHex: "#f7faff",
    rimIntensity: 1.38,
  },
  dusk: {
    rimHex: "#eba25c",
    keyHex: "#ffe6c7",
    rimIntensity: 1.72,
  },
  auto: {
    rimHex: "#eecba0",
    keyHex: "#fff4e0",
    rimIntensity: 1.45,
  },
};

const AUTO_CYCLE_ORDER = ["dawn", "day", "dusk"];

function clamp01(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function sanitizeBustUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || /^[\\/]{2}/.test(trimmed)) {
    return null;
  }
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return null;
  }
  try {
    const parsed = new URL(trimmed, "https://local.invalid");
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * Resolves an explicit drop-in GLB bust URL from props, `?bust=` query, or env.
 * Returns `null` when unconfigured so zero speculative 404 probes are sent.
 */
function resolveBustUrl(search, envUrl, propUrl) {
  if (propUrl === null) return null;
  if (typeof propUrl === "string" && propUrl.trim()) {
    return sanitizeBustUrl(propUrl);
  }
  if (typeof search === "string" && search.trim()) {
    const params = new URLSearchParams(search);
    if (params.has("bust")) {
      const queryBust = params.get("bust");
      if (queryBust && queryBust.trim()) {
        return sanitizeBustUrl(queryBust);
      }
      return null;
    }
  }
  return sanitizeBustUrl(envUrl);
}

/**
 * Maps Uyuni time-of-day lighting mode to gallery rim & key light coloration.
 */
function rimColorsForLightMode(lightMode) {
  const key = typeof lightMode === "string" ? lightMode.toLowerCase() : "auto";
  const palette = UYUNI_LIGHT_PALETTES[key] || UYUNI_LIGHT_PALETTES.auto;
  return { ...palette };
}

/**
 * Drives ARKit morph target influences cleanly in `[0..1]` without creating undefined keys.
 */
function applyArkitMorphs(morphTargets, dict, state = {}) {
  if (!morphTargets || !dict || typeof morphTargets.length !== "number") {
    return morphTargets;
  }

  const jawOpen = clamp01(state?.jawOpen ?? 0);
  const blinkWave = clamp01(state?.blinkWave ?? 0);
  const mouthRound = clamp01(state?.mouthRound ?? 0);
  const mouthWidth =
    typeof state?.mouthWidth === "number" ? state.mouthWidth : 0.5;
  const energy = clamp01(state?.energy ?? 0);
  const isSpeaking = Boolean(state?.isSpeaking);
  const isThinking = Boolean(state?.isThinking);
  const isListening = Boolean(state?.isListening);
  const reaction = clamp01(state?.reaction ?? 0);
  const gazeX = typeof state?.gazeX === "number" ? state.gazeX : 0;
  const gazeY = typeof state?.gazeY === "number" ? state.gazeY : 0;

  const browInnerUp = isListening
    ? 0.56
    : isThinking
      ? 0.22
      : isSpeaking
        ? clamp01(0.14 + energy * 0.34)
        : clamp01(0.04 + reaction * 0.22);
  const browDown = isThinking ? 0.44 : 0;
  const browOuterUp = isListening
    ? 0.44
    : isSpeaking
      ? clamp01(0.1 + energy * 0.3)
      : 0;
  const browOuterUpRight = clamp01(browOuterUp + reaction * 0.62);
  const smile = isListening ? 0.18 : isSpeaking ? 0.14 : isThinking ? 0.04 : 0.1;
  const smileLeft = clamp01(smile + reaction * 0.46);
  const smileRight = clamp01(smile + reaction * 0.64);
  const mouthStretch = clamp01((mouthWidth - 0.5) * 0.85);
  const lookX = THREE.MathUtils.clamp(gazeX * 18, -1, 1);
  const lookY = THREE.MathUtils.clamp(gazeY * 22, -1, 1);

  const targets = {
    jawOpen,
    eyeBlinkLeft: blinkWave,
    eyeBlinkRight: blinkWave,
    browInnerUp,
    browDownLeft: browDown,
    browDownRight: browDown,
    browOuterUpLeft: browOuterUp,
    browOuterUpRight,
    mouthFunnel: clamp01(mouthRound * 0.65),
    mouthPucker: clamp01(mouthRound * 0.42),
    mouthStretchLeft: mouthStretch,
    mouthStretchRight: mouthStretch,
    mouthSmileLeft: smileLeft,
    mouthSmileRight: smileRight,
    eyeLookOutLeft: clamp01(lookX),
    eyeLookInRight: clamp01(lookX),
    eyeLookInLeft: clamp01(-lookX),
    eyeLookOutRight: clamp01(-lookX),
    eyeLookUpLeft: clamp01(lookY),
    eyeLookUpRight: clamp01(lookY),
    eyeLookDownLeft: clamp01(-lookY),
    eyeLookDownRight: clamp01(-lookY),
  };

  for (const [name, value] of Object.entries(targets)) {
    if (!Object.prototype.hasOwnProperty.call(dict, name)) continue;
    const idx = dict[name];
    if (typeof idx === "number" && idx >= 0 && idx < morphTargets.length) {
      morphTargets[idx] = clamp01(value);
    }
  }

  return morphTargets;
}

function disposeObjectTree(root) {
  if (!root || typeof root.traverse !== "function") return;
  const disposed = new Set();

  root.traverse((obj) => {
    if (obj.geometry && !disposed.has(obj.geometry)) {
      disposed.add(obj.geometry);
      obj.geometry.dispose?.();
    }
    const materials = Array.isArray(obj.material)
      ? obj.material
      : obj.material
        ? [obj.material]
        : [];
    for (const mat of materials) {
      if (!mat || disposed.has(mat)) continue;
      disposed.add(mat);
      for (const value of Object.values(mat)) {
        if (value && value.isTexture && !disposed.has(value)) {
          disposed.add(value);
          value.dispose?.();
        }
      }
      mat.dispose?.();
    }
  });
}

function createSculptedHeadGeometry() {
  const geo = new THREE.SphereGeometry(1, 72, 60);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Classic sculptural cranium proportions
    v.y *= 1.3;
    v.x *= 0.88;
    v.z *= 0.98;

    // Slight temple narrowing above brow
    if (v.y > 0.2) {
      const templeT = Math.min(1, (v.y - 0.2) / 1.1);
      v.x *= 1 - templeT * 0.06;
    }

    // Refined jawline & chin taper below cheekbone line
    if (v.y < 0.02) {
      const t = Math.min(1, Math.abs(v.y - 0.02) / 1.32);
      const jawTaper = 1 - Math.pow(t, 1.15) * 0.44;
      v.x *= jawTaper;
      v.z *= 1 - Math.pow(t, 1.25) * 0.16;

      // Sculpted chin prominence
      if (v.z > 0.16 && v.y < -0.62) {
        const chinX = Math.exp(-Math.pow(v.x / 0.24, 2));
        const chinY = Math.exp(-Math.pow((v.y + 0.98) / 0.24, 2));
        v.z += chinX * chinY * 0.14;
      }
    }

    // Facial planes on front hemisphere
    if (v.z > 0.12) {
      // Soft brow plane
      const browY = Math.exp(-Math.pow((v.y - 0.34) / 0.13, 2));
      const browX = 1 - Math.min(1, Math.pow(v.x / 0.72, 2));
      v.z += browY * browX * 0.075;

      // Orbital eye recesses
      const leftEyeDist = Math.hypot(v.x + 0.29, v.y - 0.14);
      const rightEyeDist = Math.hypot(v.x - 0.29, v.y - 0.14);
      const eyeRecess =
        Math.exp(-Math.pow(leftEyeDist / 0.17, 2)) +
        Math.exp(-Math.pow(rightEyeDist / 0.17, 2));
      v.z -= eyeRecess * 0.125;

      // Sculpted cheekbones
      const leftCheek = Math.hypot(v.x + 0.42, v.y + 0.1);
      const rightCheek = Math.hypot(v.x - 0.42, v.y + 0.1);
      const cheek =
        Math.exp(-Math.pow(leftCheek / 0.24, 2)) +
        Math.exp(-Math.pow(rightCheek / 0.24, 2));
      v.z += cheek * 0.068;

      // Nasal bridge + subtle tip
      const noseX = Math.exp(-Math.pow(v.x / 0.095, 2));
      const noseBody =
        v.y > -0.25 && v.y < 0.28
          ? Math.max(0, 1 - Math.abs(v.y - 0.02) / 0.3)
          : 0;
      const noseTip = Math.exp(-Math.pow((v.y + 0.16) / 0.09, 2));
      v.z += noseX * (noseBody * 0.185 + noseTip * 0.06);

      // Subtle mouth recess so sculpted lips sit cleanly
      const mouthX = Math.exp(-Math.pow(v.x / 0.24, 2));
      const mouthY = Math.exp(-Math.pow((v.y + 0.46) / 0.11, 2));
      v.z -= mouthX * mouthY * 0.045;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

function createGalleryBustBaseGeometry() {
  // Architectural museum bust shoulders & collar profile
  const pts = [
    new THREE.Vector2(0.0, -2.02),
    new THREE.Vector2(0.76, -2.02),
    new THREE.Vector2(0.76, -1.9),
    new THREE.Vector2(0.88, -1.82),
    new THREE.Vector2(1.06, -1.66),
    new THREE.Vector2(0.86, -1.48),
    new THREE.Vector2(0.42, -1.32),
    new THREE.Vector2(0.29, -1.04),
    new THREE.Vector2(0.0, -1.04),
  ];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.scale(1.16, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

function createSoftShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, "rgba(20, 20, 19, 0.22)");
    grad.addColorStop(0.55, "rgba(20, 20, 19, 0.08)");
    grad.addColorStop(1, "rgba(20, 20, 19, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function SvgBustFallback({ state, docked, onUndock }) {
  return (
    <div
      className={`ae-head-fallback ${docked ? "ae-head-fallback--docked" : ""}`}
      onClick={docked ? onUndock : undefined}
      role={docked ? "button" : undefined}
      tabIndex={docked ? 0 : undefined}
      aria-label={docked ? "Return to overview" : undefined}
    >
      <svg viewBox="0 0 240 240" className="h-full w-full">
        <defs>
          <radialGradient id="aeStoneGrad" cx="42%" cy="34%" r="60%">
            <stop offset="0%" stopColor="#faf7f2" />
            <stop offset="70%" stopColor="#dfd8cc" />
            <stop offset="100%" stopColor="#c7beb0" />
          </radialGradient>
        </defs>
        <ellipse cx="120" cy="206" rx="54" ry="10" fill="rgba(20,20,19,0.1)" />
        <path
          d="M 76 196 Q 82 158 102 150 L 102 130 L 138 130 L 138 150 Q 158 158 164 196 Z"
          fill="url(#aeStoneGrad)"
          stroke="rgba(20,20,19,0.14)"
          strokeWidth="1"
        />
        <ellipse
          cx="120"
          cy="94"
          rx="42"
          ry="54"
          fill="url(#aeStoneGrad)"
          stroke="rgba(20,20,19,0.14)"
          strokeWidth="1"
        />
        <ellipse cx="104" cy="86" rx="5.5" ry="3.8" fill="#1c1917" />
        <ellipse cx="136" cy="86" rx="5.5" ry="3.8" fill="#1c1917" />
        <ellipse
          cx="120"
          cy="121"
          rx="12"
          ry={state === "speaking" ? 5.5 : 1.6}
          fill="#292524"
        />
      </svg>
    </div>
  );
}

export default function JarvisHeadCanvas({
  visemeController,
  aiState = "idle",
  docked = false,
  onUndock,
  lightMode = "auto",
  bustUrl,
  zonePose = null,
  travelVector = null,
  attentionPulse = 0,
  portalMode = false,
}) {
  const containerRef = useRef(null);
  const aiStateRef = useRef(aiState);
  const dockedRef = useRef(docked);
  const lightModeRef = useRef(lightMode);
  const zonePoseRef = useRef(zonePose);
  const travelStateRef = useRef({ lastSeq: 0, startMs: 0, dx: 0, dy: 0 });
  const attentionStateRef = useRef({ lastSeq: 0, startMs: 0 });
  const pointerRef = useRef({ x: 0, y: 0 });
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [glbLoaded, setGlbLoaded] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [isDraggingState, setIsDraggingState] = useState(false);

  useEffect(() => {
    aiStateRef.current = aiState;
  }, [aiState]);

  useEffect(() => {
    dockedRef.current = docked;
  }, [docked]);

  useEffect(() => {
    lightModeRef.current = lightMode;
  }, [lightMode]);

  useEffect(() => {
    zonePoseRef.current = zonePose;
  }, [zonePose]);

  useEffect(() => {
    if (!travelVector || !travelVector.seq) return;
    if (travelVector.seq !== travelStateRef.current.lastSeq) {
      travelStateRef.current = {
        lastSeq: travelVector.seq,
        startMs: performance.now(),
        dx: typeof travelVector.dx === "number" ? travelVector.dx : 0,
        dy: typeof travelVector.dy === "number" ? travelVector.dy : 0,
      };
    }
  }, [travelVector]);

  useEffect(() => {
    if (!attentionPulse) return;
    if (attentionPulse !== attentionStateRef.current.lastSeq) {
      attentionStateRef.current = {
        lastSeq: attentionPulse,
        startMs: performance.now(),
      };
    }
  }, [attentionPulse]);

  useEffect(() => {
    const onPointerMove = (e) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, []);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    if (!renderer.getContext()) {
      renderer.dispose();
      setWebglUnavailable(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Subtle studio IBL environment so cel-shaded lenses sheen without flat blowout
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    if ("environmentIntensity" in scene) {
      scene.environmentIntensity = 0.34;
    }
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 0.06, 5.55);
    camera.lookAt(0, 0, 0);

    // Balanced cel-friendly three-point lighting synced to Uyuni time-of-day
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0x8f8578, 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.42);
    keyLight.position.set(1.4, 3.6, 4.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc7d7ea, 0.72);
    fillLight.position.set(-2.9, 1.1, 2.6);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xeecba0, 1.45);
    rimLight.position.set(-2.2, 2.6, -3.2);
    scene.add(rimLight);

    // Root bust group
    const bustRoot = new THREE.Group();
    bustRoot.position.y = 0.12;
    scene.add(bustRoot);

    const headPivot = new THREE.Group();
    bustRoot.add(headPivot);

    const proceduralHeadGroup = new THREE.Group();
    headPivot.add(proceduralHeadGroup);

    const proceduralBaseGroup = new THREE.Group();
    bustRoot.add(proceduralBaseGroup);

    // Warm satin limestone / porcelain material with rich studio shading
    const alabasterMat = new THREE.MeshPhysicalMaterial({
      color: 0xddd4c6,
      roughness: 0.46,
      metalness: 0.03,
      clearcoat: 0.16,
      clearcoatRoughness: 0.34,
      sheen: 0.3,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xfffaf2),
      envMapIntensity: 0.65,
    });

    const headGeo = createSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeo, alabasterMat);
    proceduralHeadGroup.add(headMesh);

    // Subtle sculptural ears on left/right sides
    const earGeo = new THREE.SphereGeometry(0.18, 24, 20);
    earGeo.scale(0.36, 1.12, 0.62);
    const leftEar = new THREE.Mesh(earGeo, alabasterMat);
    leftEar.position.set(-0.87, -0.02, -0.06);
    leftEar.rotation.z = 0.08;
    const rightEar = new THREE.Mesh(earGeo, alabasterMat);
    rightEar.position.set(0.87, -0.02, -0.06);
    rightEar.rotation.z = -0.08;
    proceduralHeadGroup.add(leftEar, rightEar);

    // Sculpted gallery shoulders & pedestal (procedural fallback only)
    const bustBaseGeo = createGalleryBustBaseGeometry();
    const bustBaseMesh = new THREE.Mesh(bustBaseGeo, alabasterMat);
    proceduralBaseGroup.add(bustBaseMesh);

    // Matte warm-bronze architectural plinth trim
    const plinthGeo = new THREE.CylinderGeometry(0.89, 0.92, 0.1, 64);
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0xb69568,
      metalness: 0.78,
      roughness: 0.3,
      envMapIntensity: 1.1,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, bronzeMat);
    plinthMesh.position.set(0, -2.05, 0);
    plinthMesh.scale.set(1.0, 1.0, 0.72);
    proceduralBaseGroup.add(plinthMesh);

    // Razor-thin floating bronze presence ring around base
    const accentRingGeo = new THREE.TorusGeometry(1.18, 0.0085, 12, 96);
    const accentRingMat = new THREE.MeshStandardMaterial({
      color: 0xb89668,
      metalness: 0.84,
      roughness: 0.24,
      transparent: true,
      opacity: 0.52,
    });
    const accentRing = new THREE.Mesh(accentRingGeo, accentRingMat);
    accentRing.rotation.x = Math.PI / 2;
    accentRing.position.set(0, -1.92, 0);
    proceduralBaseGroup.add(accentRing);

    // Grounded contact shadow disc
    const shadowTex = createSoftShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(3.2, 2.4);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, -2.14, 0);
    bustRoot.add(shadowDisc);

    // Expressive obsidian-glass eyes + sculpted eyelids
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0, 0.14, 0.82);
    proceduralHeadGroup.add(eyeGroup);

    const eyeGeo = new THREE.SphereGeometry(0.082, 28, 24);
    const obsidianEyeMat = new THREE.MeshPhysicalMaterial({
      color: 0x161515,
      roughness: 0.05,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.4,
    });
    const leftEye = new THREE.Mesh(eyeGeo, obsidianEyeMat);
    leftEye.scale.set(1.22, 0.72, 0.56);
    leftEye.position.set(-0.29, 0, 0);

    const rightEye = new THREE.Mesh(eyeGeo, obsidianEyeMat);
    rightEye.scale.set(1.22, 0.72, 0.56);
    rightEye.position.set(0.29, 0, 0);

    const lidGeo = new THREE.SphereGeometry(0.088, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const leftLid = new THREE.Mesh(lidGeo, alabasterMat);
    leftLid.scale.set(1.25, 0.78, 0.62);
    leftLid.position.set(-0.29, 0.01, 0.005);

    const rightLid = new THREE.Mesh(lidGeo, alabasterMat);
    rightLid.scale.set(1.25, 0.78, 0.62);
    rightLid.position.set(0.29, 0.01, 0.005);

    eyeGroup.add(leftEye, rightEye, leftLid, rightLid);

    // Sculpted Mouth & Articulated Jaw Lip-Sync Rig
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.46, 0.84);
    proceduralHeadGroup.add(mouthGroup);

    const mouthCavityGeo = new THREE.SphereGeometry(0.115, 24, 16);
    mouthCavityGeo.scale(1.25, 0.48, 0.35);
    const mouthCavityMat = new THREE.MeshStandardMaterial({
      color: 0x26211e,
      roughness: 0.85,
      metalness: 0.0,
    });
    const mouthCavity = new THREE.Mesh(mouthCavityGeo, mouthCavityMat);
    mouthCavity.position.z = -0.01;
    mouthGroup.add(mouthCavity);

    const upperLipGeo = new THREE.TorusGeometry(0.125, 0.022, 14, 32, Math.PI);
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: 0xc8bdb0,
      roughness: 0.42,
      metalness: 0.02,
      clearcoat: 0.2,
    });
    const upperLip = new THREE.Mesh(upperLipGeo, lipMat);
    upperLip.rotation.z = 0;
    upperLip.rotation.x = 0.2;
    upperLip.position.set(0, 0.006, 0.018);
    upperLip.scale.set(1.15, 0.38, 0.75);
    mouthGroup.add(upperLip);

    const lowerLip = new THREE.Mesh(upperLipGeo, lipMat);
    lowerLip.rotation.z = Math.PI;
    lowerLip.rotation.x = -0.2;
    lowerLip.position.set(0, -0.012, 0.016);
    lowerLip.scale.set(1.06, 0.42, 0.75);
    mouthGroup.add(lowerLip);

    // Articulated sculpted brows above the orbital ridge
    const browGeo = new THREE.TorusGeometry(
      0.148,
      0.021,
      12,
      28,
      Math.PI * 0.72,
    );
    browGeo.rotateZ(Math.PI * 0.14);
    browGeo.translate(0, -0.125, 0);

    const browGroup = new THREE.Group();
    browGroup.position.set(0, 0.305, 0.936);
    proceduralHeadGroup.add(browGroup);

    const leftBrow = new THREE.Mesh(browGeo, lipMat);
    leftBrow.position.set(-0.285, 0, 0);
    leftBrow.scale.set(1.02, 0.42, 0.92);
    leftBrow.rotation.set(0.08, -0.44, 0.02);

    const rightBrow = new THREE.Mesh(browGeo, lipMat);
    rightBrow.position.set(0.285, 0, 0);
    rightBrow.scale.set(1.02, 0.42, 0.92);
    rightBrow.rotation.set(0.08, 0.44, -0.02);

    browGroup.add(leftBrow, rightBrow);

    // Guarded drop-in GLB ARKit bust loader (zero probes unless configured)
    let cancelled = false;
    const abortController =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    let loadedGltfRoot = null;
    let gltfMorphMeshes = [];
    let gltfTargetScale = 1;
    let gltfEntrance = 1;
    let isUsingGltf = false;

    const search = typeof window !== "undefined" ? window.location.search : "";
    const envBustUrl =
      typeof import.meta !== "undefined" && import.meta.env
        ? import.meta.env.VITE_BUST_URL
        : undefined;
    const resolvedBustUrl = resolveBustUrl(search, envBustUrl, bustUrl);

    if (resolvedBustUrl) {
      // Suppress procedural stone head & pedestal immediately to avoid white flash
      proceduralHeadGroup.visible = false;
      proceduralBaseGroup.visible = false;
      shadowMat.opacity = 0;

      (async () => {
        try {
          const headRes = await fetch(resolvedBustUrl, {
            method: "HEAD",
            signal: abortController?.signal,
          });
          if (cancelled) return;
          if (!headRes || !headRes.ok) {
            proceduralHeadGroup.visible = true;
            proceduralBaseGroup.visible = true;
            shadowMat.opacity = 0.85;
            return;
          }

          const loader = new GLTFLoader();
          const gltf = await loader.loadAsync(resolvedBustUrl);
          if (!gltf || !gltf.scene) {
            if (!cancelled) {
              proceduralHeadGroup.visible = true;
              proceduralBaseGroup.visible = true;
              shadowMat.opacity = 0.85;
            }
            return;
          }
          if (cancelled) {
            disposeObjectTree(gltf.scene);
            return;
          }

          const gltfWrapper = new THREE.Group();
          gltfWrapper.add(gltf.scene);
          gltfWrapper.updateMatrixWorld(true);

          const box = new THREE.Box3().setFromObject(gltfWrapper);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxDim = Math.max(size.x, size.y, size.z);
          if (maxDim > 0 && Number.isFinite(maxDim)) {
            const scale = 2.62 / maxDim;
            gltfTargetScale = scale;
            gltfEntrance = 0;
            gltfWrapper.scale.setScalar(scale * 0.94);
            gltfWrapper.position.set(
              -center.x * scale,
              -center.y * scale - 0.1,
              -center.z * scale,
            );
            gltfWrapper.updateMatrixWorld(true);
            const placedBox = new THREE.Box3().setFromObject(gltfWrapper);
            if (Number.isFinite(placedBox.min.y)) {
              shadowDisc.position.set(0, placedBox.min.y - 0.09, 0);
              shadowDisc.scale.setScalar(0.86);
              shadowMat.opacity = 0.56;
            }
          }

          const morphs = [];
          gltf.scene.traverse((child) => {
            if (!child.isMesh) return;
            const mats = Array.isArray(child.material)
              ? child.material
              : child.material
                ? [child.material]
                : [];
            for (const mat of mats) {
              if (!mat) continue;
              if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
                const isLens =
                  /lens/i.test(child.name || "") ||
                  mat.name === "Material_8" ||
                  (mat.clearcoat > 0 && mat.roughness < 0.22);
                if (isLens) {
                  mat.roughness = 0.28;
                  mat.metalness = 0.08;
                  if ("clearcoat" in mat) {
                    mat.clearcoat = 0.22;
                    mat.clearcoatRoughness = 0.38;
                  }
                  mat.envMapIntensity = 0.14;
                  mat.needsUpdate = true;
                } else {
                  const cap = mat.clearcoat > 0 ? 0.3 : 0.2;
                  mat.envMapIntensity =
                    typeof mat.envMapIntensity === "number"
                      ? Math.min(mat.envMapIntensity, cap)
                      : cap;
                }
              }
            }
            if (child.morphTargetInfluences && child.morphTargetDictionary) {
              morphs.push({
                influences: child.morphTargetInfluences,
                dictionary: child.morphTargetDictionary,
              });
            }
          });

          loadedGltfRoot = gltfWrapper;
          gltfMorphMeshes = morphs;
          isUsingGltf = true;
          proceduralHeadGroup.visible = false;
          proceduralBaseGroup.visible = false;
          headPivot.add(gltfWrapper);
          setGlbLoaded(true);
        } catch {
          if (!cancelled) {
            proceduralHeadGroup.visible = true;
            proceduralBaseGroup.visible = true;
            shadowMat.opacity = 0.85;
          }
        }
      })();
    }

    // 360° pointer/touch drag-to-orbit with spring-back + click micro-reaction
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastDragX = 0;
    let lastDragY = 0;
    let dragDist = 0;
    let dragYaw = 0;
    let dragPitch = 0;
    let reactionUntil = 0;

    const canvasEl = renderer.domElement;
    const onPointerDown = (e) => {
      if (dockedRef.current) return;
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      dragDist = 0;
      setIsDraggingState(true);
      try {
        canvasEl.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore unsupported pointer capture
      }
    };
    const onPointerMoveCanvas = (e) => {
      if (!isDragging || dockedRef.current) return;
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      dragDist += Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6 ? 1 : 0;
      dragYaw += dx * 0.011;
      dragPitch = THREE.MathUtils.clamp(dragPitch + dy * 0.0055, -0.38, 0.38);
      if (dragDist > 0) setHasDragged(true);
    };
    const onPointerUp = (e) => {
      if (!isDragging) return;
      const totalMove = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      isDragging = false;
      setIsDraggingState(false);
      try {
        canvasEl.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore unsupported pointer release
      }
      if (totalMove < 6 && !dockedRef.current) {
        reactionUntil = performance.now() + 750;
        setHasDragged(true);
      }
    };
    canvasEl.style.touchAction = "pan-y";
    canvasEl.addEventListener("pointerdown", onPointerDown);
    canvasEl.addEventListener("pointermove", onPointerMoveCanvas);
    canvasEl.addEventListener("pointerup", onPointerUp);
    canvasEl.addEventListener("pointercancel", onPointerUp);

    const resize = () => {
      if (!mount) return;
      const w = Math.max(mount.clientWidth, 1);
      const h = Math.max(mount.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    let rafId = 0;
    let nextBlinkAt = performance.now() + 2800;
    let blinkProgress = 0;
    let nextSaccadeAt = performance.now() + 900;
    let saccadeTargetX = 0;
    let saccadeTargetY = 0;
    let saccadeX = 0;
    let saccadeY = 0;

    const targetRimColor = new THREE.Color();
    const targetKeyColor = new THREE.Color();
    const blendColorA = new THREE.Color();
    const blendColorB = new THREE.Color();
    let currentPoseYaw = zonePoseRef.current?.poseYaw ?? 0;
    let currentPosePitch = zonePoseRef.current?.posePitch ?? 0;

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const t = now * 0.001;
      const stateKey = aiStateRef.current;

      const viseme = visemeController?.sample(now) || {
        jawOpen: 0.03,
        mouthWidth: 0.5,
        mouthRound: 0.05,
        energy: 0.04,
      };

      const isSpeaking = stateKey === "speaking";
      const isThinking = stateKey === "thinking";
      const isListening = stateKey === "listening";

      // Subtle ocular micro-saccades layered onto pointer gaze tracking
      if (now >= nextSaccadeAt) {
        const rangeX = isThinking ? 0.042 : isSpeaking ? 0.028 : 0.022;
        const rangeY = isThinking ? 0.026 : 0.014;
        saccadeTargetX = (Math.random() - 0.5) * 2 * rangeX;
        saccadeTargetY =
          (isThinking ? 0.01 : 0) + (Math.random() - 0.5) * 2 * rangeY;
        const cadenceMs = isThinking
          ? 650 + Math.random() * 900
          : isSpeaking
            ? 750 + Math.random() * 1100
            : 1100 + Math.random() * 1800;
        nextSaccadeAt = now + cadenceMs;
      }
      saccadeX += (saccadeTargetX - saccadeX) * 0.24;
      saccadeY += (saccadeTargetY - saccadeY) * 0.24;

      // Smooth spring-in entrance when GLB bust mounts
      if (loadedGltfRoot && gltfEntrance < 1) {
        gltfEntrance = Math.min(1, gltfEntrance + 0.08);
        const eased = 1 - Math.pow(1 - gltfEntrance, 3);
        const s = gltfTargetScale * (0.94 + 0.06 * eased);
        loadedGltfRoot.scale.setScalar(s);
      }

      // Smooth per-zone pose + flight banking impulse + attention micro-nod
      const targetZoneYaw = zonePoseRef.current?.poseYaw ?? 0;
      const targetZonePitch = zonePoseRef.current?.posePitch ?? 0;
      currentPoseYaw += (targetZoneYaw - currentPoseYaw) * 0.065;
      currentPosePitch += (targetZonePitch - currentPosePitch) * 0.065;

      let flightYaw = 0;
      let flightRoll = 0;
      let flightLift = 0;
      const flightAge = now - travelStateRef.current.startMs;
      if (travelStateRef.current.lastSeq > 0 && flightAge >= 0 && flightAge < 680) {
        const u = flightAge / 680;
        const arc = Math.sin(u * Math.PI);
        const damp = Math.pow(1 - u, 1.35) * arc * 1.85;
        flightYaw = THREE.MathUtils.clamp(travelStateRef.current.dx * 1.45, -0.78, 0.78) * damp;
        flightRoll = THREE.MathUtils.clamp(-travelStateRef.current.dx * 0.24, -0.2, 0.2) * damp;
        flightLift = arc * 0.22;
      }

      let attentionAmt = 0;
      const attentionAge = now - attentionStateRef.current.startMs;
      if (attentionStateRef.current.lastSeq > 0 && attentionAge >= 0 && attentionAge < 420) {
        attentionAmt = Math.sin((attentionAge / 420) * Math.PI);
      }

      // Click micro-reaction arc (confident smirk + brow raise + gentle nod)
      const reactionAmt = Math.max(
        reactionUntil > now
          ? Math.sin(clamp01((reactionUntil - now) / 750) * Math.PI)
          : 0,
        attentionAmt * 0.65,
      );

      // Damped spring-back for drag-to-orbit when released
      if (!isDragging) {
        let wrapped = (dragYaw + Math.PI) % (Math.PI * 2);
        if (wrapped < 0) wrapped += Math.PI * 2;
        wrapped -= Math.PI;
        dragYaw = wrapped * (1 - 0.075);
        if (Math.abs(dragYaw) < 0.0008) dragYaw = 0;
        dragPitch *= 1 - 0.085;
        if (Math.abs(dragPitch) < 0.0008) dragPitch = 0;
      }

      // Spring-damped gaze & natural breathing posture
      const gazeMult = dockedRef.current ? 0.24 : isDragging ? 0.08 : 0.28;
      const targetYaw =
        currentPoseYaw +
        flightYaw +
        dragYaw +
        pointerRef.current.x * gazeMult +
        Math.sin(t * 0.45) * 0.05 +
        saccadeX * 0.32 +
        (isSpeaking ? Math.sin(t * 3.8) * 0.025 : 0);
      const targetPitch =
        currentPosePitch +
        dragPitch +
        pointerRef.current.y * (isDragging ? 0.04 : 0.13) +
        Math.sin(t * 0.65) * 0.022 -
        saccadeY * 0.22 +
        reactionAmt * 0.09 +
        attentionAmt * 0.055 +
        (isThinking ? -0.055 : 0) +
        (isSpeaking ? Math.sin(t * 5.6) * 0.02 * viseme.energy : 0);

      const yawLerp = isDragging ? 0.24 : 0.075;
      headPivot.rotation.y += (targetYaw - headPivot.rotation.y) * yawLerp;
      headPivot.rotation.x += (targetPitch - headPivot.rotation.x) * yawLerp;
      headPivot.rotation.z += (flightRoll - headPivot.rotation.z) * 0.11;
      bustRoot.position.y =
        (isUsingGltf ? 0.08 : 0.34) + flightLift + Math.sin(t * 1.1) * 0.022;

      const eyeOffsetX = THREE.MathUtils.clamp(
        pointerRef.current.x * 0.016 + saccadeX * 0.48,
        -0.026,
        0.026,
      );
      const eyeOffsetY = THREE.MathUtils.clamp(
        -pointerRef.current.y * 0.01 + saccadeY * 0.42,
        -0.016,
        0.016,
      );
      leftEye.position.set(-0.29 + eyeOffsetX, eyeOffsetY, 0);
      rightEye.position.set(0.29 + eyeOffsetX, eyeOffsetY, 0);
      leftEye.rotation.y = eyeOffsetX * 5.5;
      rightEye.rotation.y = eyeOffsetX * 5.5;
      leftEye.rotation.x = -eyeOffsetY * 5.5;
      rightEye.rotation.x = -eyeOffsetY * 5.5;

      // Natural eyelid blink
      if (now >= nextBlinkAt) {
        blinkProgress = 1;
        nextBlinkAt = now + 3000 + Math.random() * 2800;
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - 0.15);
      }
      const blinkWave = Math.sin(blinkProgress * Math.PI);
      leftLid.rotation.x = -0.35 + blinkWave * 1.3;
      rightLid.rotation.x = -0.35 + blinkWave * 1.3;

      // Expressive brow articulation across listening, thinking, and speaking
      const targetBrowY = isListening
        ? 0.034
        : isThinking
          ? -0.026
          : isSpeaking
            ? 0.01 + viseme.energy * 0.028
            : 0;
      const targetBrowXOffset = isThinking ? 0.266 : 0.285;
      const targetLeftBrowTilt = isListening
        ? 0.07
        : isThinking
          ? -0.15
          : isSpeaking
            ? 0.02 + viseme.energy * 0.06
            : 0.02;

      leftBrow.position.y += (targetBrowY - leftBrow.position.y) * 0.14;
      rightBrow.position.y += (targetBrowY - rightBrow.position.y) * 0.14;
      leftBrow.position.x += (-targetBrowXOffset - leftBrow.position.x) * 0.14;
      rightBrow.position.x += (targetBrowXOffset - rightBrow.position.x) * 0.14;
      leftBrow.rotation.z += (targetLeftBrowTilt - leftBrow.rotation.z) * 0.14;
      rightBrow.rotation.z +=
        (-targetLeftBrowTilt - rightBrow.rotation.z) * 0.14;

      // Subtle, believable lip-sync articulation
      const jawFactor = isSpeaking ? viseme.jawOpen : isListening ? 0.06 : 0.02;
      const widthFactor = isSpeaking ? viseme.mouthWidth : 0.5;

      mouthCavity.scale.set(
        0.92 + widthFactor * 0.45,
        0.18 + jawFactor * 1.05,
        0.35,
      );
      upperLip.position.y = 0.008 + jawFactor * 0.016;
      upperLip.scale.set(0.95 + widthFactor * 0.35, 0.38, 0.75);
      lowerLip.position.y = -0.012 - jawFactor * 0.072;
      lowerLip.scale.set(0.9 + widthFactor * 0.32, 0.42, 0.75);

      // Drive ARKit blendshapes on loaded GLB bust when active
      if (gltfMorphMeshes.length > 0) {
        const morphState = {
          jawOpen: jawFactor,
          mouthWidth: widthFactor,
          mouthRound: isSpeaking ? viseme.mouthRound : 0.05,
          energy: isSpeaking ? viseme.energy : 0.04,
          blinkWave,
          isSpeaking,
          isThinking,
          isListening,
          reaction: reactionAmt,
          gazeX: eyeOffsetX,
          gazeY: eyeOffsetY,
        };
        for (let i = 0; i < gltfMorphMeshes.length; i++) {
          const { influences, dictionary } = gltfMorphMeshes[i];
          applyArkitMorphs(influences, dictionary, morphState);
        }
      }

      // Uyuni-synced rim & key light coloration
      const currentMode = lightModeRef.current || "auto";
      let targetRimIntensity = 1.45;
      if (currentMode === "auto") {
        // Mirror AsciiLakesideScene's ~35s Dawn -> Day -> Dusk cycle
        const cycle = (t * 0.085) % 3.0;
        const seg = Math.floor(cycle);
        const frac = cycle - seg;
        const k = THREE.MathUtils.smoothstep(frac, 0.55, 1.0);
        const palA = rimColorsForLightMode(AUTO_CYCLE_ORDER[seg % 3]);
        const palB = rimColorsForLightMode(AUTO_CYCLE_ORDER[(seg + 1) % 3]);
        blendColorA.set(palA.rimHex);
        blendColorB.set(palB.rimHex);
        targetRimColor.copy(blendColorA).lerp(blendColorB, k);
        blendColorA.set(palA.keyHex);
        blendColorB.set(palB.keyHex);
        targetKeyColor.copy(blendColorA).lerp(blendColorB, k);
        targetRimIntensity = THREE.MathUtils.lerp(
          palA.rimIntensity,
          palB.rimIntensity,
          k,
        );
      } else {
        const pal = rimColorsForLightMode(currentMode);
        targetRimColor.set(pal.rimHex);
        targetKeyColor.set(pal.keyHex);
        targetRimIntensity = pal.rimIntensity;
      }
      rimLight.color.lerp(targetRimColor, 0.06);
      keyLight.color.lerp(targetKeyColor, 0.06);
      rimLight.intensity += (targetRimIntensity - rimLight.intensity) * 0.06;

      // Subtle bronze plinth ring response
      const ringScale = isSpeaking
        ? 1 + viseme.energy * 0.055
        : isListening
          ? 1.03 + Math.sin(t * 3.2) * 0.02
          : 1.0;
      accentRing.scale.set(ringScale, ringScale * 0.72, 1);
      accentRingMat.opacity = isSpeaking || isListening ? 0.82 : 0.45;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelled = true;
      abortController?.abort();
      cancelAnimationFrame(rafId);
      canvasEl.removeEventListener("pointerdown", onPointerDown);
      canvasEl.removeEventListener("pointermove", onPointerMoveCanvas);
      canvasEl.removeEventListener("pointerup", onPointerUp);
      canvasEl.removeEventListener("pointercancel", onPointerUp);
      ro.disconnect();
      if (loadedGltfRoot) {
        headPivot.remove(loadedGltfRoot);
        disposeObjectTree(loadedGltfRoot);
        loadedGltfRoot = null;
        gltfMorphMeshes = [];
      }
      headGeo.dispose();
      earGeo.dispose();
      browGeo.dispose();
      bustBaseGeo.dispose();
      plinthGeo.dispose();
      accentRingGeo.dispose();
      shadowGeo.dispose();
      eyeGeo.dispose();
      lidGeo.dispose();
      mouthCavityGeo.dispose();
      upperLipGeo.dispose();
      alabasterMat.dispose();
      bronzeMat.dispose();
      accentRingMat.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      obsidianEyeMat.dispose();
      mouthCavityMat.dispose();
      lipMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [visemeController, bustUrl]);

  if (webglUnavailable) {
    return (
      <SvgBustFallback
        state={aiState}
        docked={docked}
        onUndock={onUndock}
      />
    );
  }

  return (
    <div
      className={`ae-head-stage ${
        portalMode
          ? "ae-head-stage--portal"
          : docked
            ? "ae-head-stage--docked"
            : "ae-head-stage--hero"
      } ${!docked && isDraggingState ? "ae-head-stage--dragging" : ""}`}
      data-state={aiState}
      onClick={docked ? onUndock : undefined}
      onKeyDown={
        docked
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onUndock?.();
              }
            }
          : undefined
      }
      role={docked ? "button" : undefined}
      tabIndex={docked ? 0 : undefined}
      aria-label={docked ? "Return to overview" : undefined}
      title={docked ? "Return to overview" : undefined}
    >
      <div ref={containerRef} className="ae-head-canvas-mount" />
      {!docked && glbLoaded && (
        <div
          className={`ae-drag-hint ${hasDragged ? "ae-drag-hint--hidden" : ""}`}
          aria-hidden="true"
        >
          Drag to spin · Tap for smirk
        </div>
      )}
      {docked && !portalMode && (
        <div className="ae-dock-badge">
          <span className={`ae-status-dot ae-status-dot--${aiState}`} />
          <span>
            {aiState === "speaking"
              ? "Speaking"
              : aiState === "listening"
                ? "Listening"
                : "← Home"}
          </span>
        </div>
      )}
    </div>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- Pure deterministic helpers exported for unit tests and GLB morph consumers
export { resolveBustUrl, rimColorsForLightMode, applyArkitMorphs };
