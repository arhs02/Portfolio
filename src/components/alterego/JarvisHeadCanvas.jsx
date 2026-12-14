import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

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
}) {
  const containerRef = useRef(null);
  const aiStateRef = useRef(aiState);
  const dockedRef = useRef(docked);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    aiStateRef.current = aiState;
  }, [aiState]);

  useEffect(() => {
    dockedRef.current = docked;
  }, [docked]);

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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Museum studio IBL environment for realistic satin porcelain highlights
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, -0.25, 6.45);

    // Three-point gallery lighting tuned for crisp sculptural shadow relief
    const hemi = new THREE.HemisphereLight(0xfffaf2, 0x8f8578, 0.52);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.25);
    keyLight.position.set(3.2, 3.8, 3.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc7d7ea, 0.45);
    fillLight.position.set(-3.6, 0.8, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xeecba0, 1.45);
    rimLight.position.set(-2.2, 2.6, -3.2);
    scene.add(rimLight);

    // Root bust group
    const bustRoot = new THREE.Group();
    bustRoot.position.y = 0.34;
    scene.add(bustRoot);

    const headPivot = new THREE.Group();
    bustRoot.add(headPivot);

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
    headPivot.add(headMesh);

    // Subtle sculptural ears on left/right sides
    const earGeo = new THREE.SphereGeometry(0.18, 24, 20);
    earGeo.scale(0.36, 1.12, 0.62);
    const leftEar = new THREE.Mesh(earGeo, alabasterMat);
    leftEar.position.set(-0.87, -0.02, -0.06);
    leftEar.rotation.z = 0.08;
    const rightEar = new THREE.Mesh(earGeo, alabasterMat);
    rightEar.position.set(0.87, -0.02, -0.06);
    rightEar.rotation.z = -0.08;
    headPivot.add(leftEar, rightEar);

    // Sculpted gallery shoulders & pedestal
    const bustBaseGeo = createGalleryBustBaseGeometry();
    const bustBaseMesh = new THREE.Mesh(bustBaseGeo, alabasterMat);
    bustRoot.add(bustBaseMesh);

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
    bustRoot.add(plinthMesh);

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
    bustRoot.add(accentRing);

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
    headPivot.add(eyeGroup);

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
    headPivot.add(mouthGroup);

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

      // Spring-damped gaze & natural breathing posture
      const gazeMult = dockedRef.current ? 0.26 : 0.32;
      const targetYaw =
        pointerRef.current.x * gazeMult +
        Math.sin(t * 0.45) * 0.055 +
        (isSpeaking ? Math.sin(t * 3.8) * 0.028 : 0);
      const targetPitch =
        pointerRef.current.y * 0.16 +
        Math.sin(t * 0.65) * 0.025 +
        (isThinking ? -0.06 : 0) +
        (isSpeaking ? Math.sin(t * 5.6) * 0.022 * viseme.energy : 0);

      headPivot.rotation.y += (targetYaw - headPivot.rotation.y) * 0.065;
      headPivot.rotation.x += (targetPitch - headPivot.rotation.x) * 0.065;
      bustRoot.position.y = 0.34 + Math.sin(t * 1.1) * 0.025;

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
      cancelAnimationFrame(rafId);
      ro.disconnect();
      headGeo.dispose();
      earGeo.dispose();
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
  }, [visemeController]);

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
      className={`ae-head-stage ${docked ? "ae-head-stage--docked" : "ae-head-stage--hero"}`}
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
      {docked && (
        <div className="ae-dock-badge">
          <span className={`ae-status-dot ae-status-dot--${aiState}`} />
          <span>
            {aiState === "speaking"
              ? "Speaking"
              : aiState === "listening"
                ? "Listening"
                : "Overview"}
          </span>
        </div>
      )}
    </div>
  );
}
