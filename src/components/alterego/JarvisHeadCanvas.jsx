import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const STATE_PALETTES = {
  idle: { primary: 0x38bdf8, accent: 0x818cf8, glow: 0.72 },
  listening: { primary: 0x34d399, accent: 0x22d3ee, glow: 1.05 },
  thinking: { primary: 0xa78bfa, accent: 0xfbbf24, glow: 0.95 },
  speaking: { primary: 0x22d3ee, accent: 0xf59e0b, glow: 1.25 },
};

function createSculptedHeadGeometry() {
  const geo = new THREE.SphereGeometry(1, 56, 48);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Elongate vertically into anatomical head proportions
    v.y *= 1.32;
    v.x *= 0.9;
    v.z *= 0.98;

    // Taper lower jaw and chin (y < 0)
    if (v.y < 0) {
      const t = Math.min(1, Math.abs(v.y) / 1.32);
      const jawTaper = 1 - t * 0.42;
      v.x *= jawTaper;
      v.z *= 1 - t * 0.16;
      // Forward chin prominence
      if (v.z > 0.18 && v.y < -0.65) {
        v.z += 0.12 * (1 - Math.abs(v.x) * 1.4);
      }
    }

    // Subtle temple & cheek hollows + brow ridge on front face
    if (v.z > 0.2) {
      // Brow ridge
      const browFactor = Math.exp(-Math.pow((v.y - 0.34) / 0.14, 2));
      v.z += browFactor * 0.085 * (1 - Math.min(1, Math.abs(v.x) * 1.1));

      // Eye socket recesses
      const leftEyeDist = Math.hypot(v.x + 0.31, v.y - 0.16);
      const rightEyeDist = Math.hypot(v.x - 0.31, v.y - 0.16);
      const eyeSocket =
        Math.exp(-Math.pow(leftEyeDist / 0.18, 2)) +
        Math.exp(-Math.pow(rightEyeDist / 0.18, 2));
      v.z -= eyeSocket * 0.11;

      // Cheekbone contour
      const leftCheek = Math.hypot(v.x + 0.42, v.y + 0.12);
      const rightCheek = Math.hypot(v.x - 0.42, v.y + 0.12);
      const cheek =
        Math.exp(-Math.pow(leftCheek / 0.24, 2)) +
        Math.exp(-Math.pow(rightCheek / 0.24, 2));
      v.z += cheek * 0.065;

      // Nose bridge
      const noseX = Math.exp(-Math.pow(v.x / 0.1, 2));
      const noseY = v.y > -0.26 && v.y < 0.28 ? 1 - Math.abs(v.y - 0.02) / 0.3 : 0;
      if (noseY > 0) {
        v.z += noseX * noseY * 0.19;
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();
  return geo;
}

function SvgHologramFallback({ state, docked, onUndock }) {
  return (
    <div
      className={`ae-head-fallback ${docked ? "ae-head-fallback--docked" : ""}`}
      onClick={docked ? onUndock : undefined}
      role={docked ? "button" : undefined}
      tabIndex={docked ? 0 : undefined}
      aria-label={docked ? "Expand 3D Alter Ego to center stage" : undefined}
    >
      <svg viewBox="0 0 240 240" className="w-full h-full">
        <defs>
          <radialGradient id="aeCoreGrad" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#0ea5e9" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="120" cy="120" r="106" fill="url(#aeCoreGrad)" />
        <circle
          cx="120"
          cy="120"
          r="92"
          fill="none"
          stroke="rgba(56,189,248,0.45)"
          strokeWidth="1.5"
          strokeDasharray="8 6"
        />
        <ellipse
          cx="120"
          cy="115"
          rx="48"
          ry="64"
          fill="rgba(15,23,42,0.75)"
          stroke="#38bdf8"
          strokeWidth="1.75"
        />
        <ellipse cx="101" cy="103" rx="9" ry="4" fill="#67e8f9" />
        <ellipse cx="139" cy="103" rx="9" ry="4" fill="#67e8f9" />
        <ellipse
          cx="120"
          cy="146"
          rx="16"
          ry={state === "speaking" ? 8 : 2.5}
          fill="#22d3ee"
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
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.set(0, 0.08, 5.2);

    // Lighting rig
    const ambient = new THREE.AmbientLight(0x8be9fd, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.2);
    keyLight.position.set(2.4, 3.0, 3.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x818cf8, 1.8);
    rimLight.position.set(-3.2, 1.4, -2.5);
    scene.add(rimLight);

    const speechLight = new THREE.PointLight(0x22d3ee, 1.2, 6);
    speechLight.position.set(0, -0.35, 1.8);
    scene.add(speechLight);

    // Root bust group
    const bustRoot = new THREE.Group();
    scene.add(bustRoot);

    const headPivot = new THREE.Group();
    bustRoot.add(headPivot);

    // Sculpted holographic head core + wireframe lattice + particle shell
    const headGeo = createSculptedHeadGeometry();

    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x071426,
      emissive: 0x0a2e4d,
      emissiveIntensity: 0.7,
      roughness: 0.24,
      metalness: 0.35,
      transparent: true,
      opacity: 0.9,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    });
    const headCore = new THREE.Mesh(headGeo, coreMat);
    headPivot.add(headCore);

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.22,
    });
    const headWire = new THREE.Mesh(headGeo, wireMat);
    headWire.scale.setScalar(1.012);
    headPivot.add(headWire);

    const cloudMat = new THREE.PointsMaterial({
      color: 0x67e8f9,
      size: 0.022,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const headPoints = new THREE.Points(headGeo, cloudMat);
    headPoints.scale.setScalar(1.028);
    headPivot.add(headPoints);

    // Stylized neck / collar pedestal
    const neckGeo = new THREE.CylinderGeometry(0.32, 0.44, 0.72, 24, 1, true);
    const neckMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.32,
    });
    const neckMesh = new THREE.Mesh(neckGeo, neckMat);
    neckMesh.position.set(0, -1.36, -0.06);
    bustRoot.add(neckMesh);

    const collarGeo = new THREE.TorusGeometry(0.62, 0.016, 12, 64);
    const collarMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.55,
    });
    const collarRing = new THREE.Mesh(collarGeo, collarMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.set(0, -1.65, -0.04);
    bustRoot.add(collarRing);

    // Expressive eyes + blink lids
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0, 0.17, 0.82);
    headPivot.add(eyeGroup);

    const eyeGeo = new THREE.SphereGeometry(0.088, 20, 16);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.scale.set(1.3, 0.72, 0.55);
    leftEye.position.set(-0.29, 0, 0);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.scale.set(1.3, 0.72, 0.55);
    rightEye.position.set(0.29, 0, 0);

    const irisGeo = new THREE.RingGeometry(0.08, 0.11, 24);
    const irisMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    });
    const leftIris = new THREE.Mesh(irisGeo, irisMat);
    leftIris.position.set(-0.29, 0, 0.05);
    const rightIris = new THREE.Mesh(irisGeo, irisMat);
    rightIris.position.set(0.29, 0, 0.05);

    eyeGroup.add(leftEye, rightEye, leftIris, rightIris);

    // Articulated Jaw + Lip-Sync Mouth Rig
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.36, 0.24);
    headPivot.add(jawPivot);

    const jawMeshGeo = new THREE.TorusGeometry(0.32, 0.014, 10, 32, Math.PI);
    const jawWireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.6,
    });
    const jawContour = new THREE.Mesh(jawMeshGeo, jawWireMat);
    jawContour.rotation.x = Math.PI * 0.86;
    jawContour.rotation.z = Math.PI;
    jawContour.position.set(0, -0.25, 0.34);
    jawPivot.add(jawContour);

    // Luminous mouth aperture + lip-sync bars
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.45, 0.86);
    headPivot.add(mouthGroup);

    const mouthRingGeo = new THREE.TorusGeometry(0.16, 0.014, 12, 36);
    const mouthRingMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
    });
    const mouthRing = new THREE.Mesh(mouthRingGeo, mouthRingMat);
    mouthGroup.add(mouthRing);

    const mouthInnerGeo = new THREE.CircleGeometry(0.145, 32);
    const mouthInnerMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
    });
    const mouthInner = new THREE.Mesh(mouthInnerGeo, mouthInnerMat);
    mouthInner.position.z = -0.005;
    mouthGroup.add(mouthInner);

    // Jarvis HUD orbital rings
    const hudGroup = new THREE.Group();
    bustRoot.add(hudGroup);

    const ring1Geo = new THREE.TorusGeometry(1.75, 0.011, 8, 96);
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = 1.15;
    ring1.rotation.y = 0.25;
    hudGroup.add(ring1);

    const ring2Geo = new THREE.TorusGeometry(2.05, 0.009, 8, 96, Math.PI * 1.45);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.36,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -0.82;
    ring2.rotation.y = -0.45;
    hudGroup.add(ring2);

    // 36-bar radial audio equalizer halo
    const eqGroup = new THREE.Group();
    eqGroup.position.set(0, -0.05, -0.45);
    hudGroup.add(eqGroup);

    const eqCount = 36;
    const eqBars = [];
    const eqGeo = new THREE.BoxGeometry(0.024, 0.14, 0.024);
    for (let i = 0; i < eqCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
      });
      const bar = new THREE.Mesh(eqGeo, mat);
      const angle = (i / eqCount) * Math.PI * 2;
      const radius = 1.62;
      bar.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      bar.rotation.z = angle - Math.PI / 2;
      eqGroup.add(bar);
      eqBars.push({ bar, angle, mat });
    }

    // Ambient neural starfield
    const starCount = 260;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 9.5;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 7.5;
      starPositions[i * 3 + 2] = -1.2 - Math.random() * 5.0;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.032,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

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
    let nextBlinkAt = performance.now() + 2600;
    let blinkProgress = 0;
    const targetPrimary = new THREE.Color(STATE_PALETTES.idle.primary);
    const targetAccent = new THREE.Color(STATE_PALETTES.idle.accent);
    const curPrimary = new THREE.Color(STATE_PALETTES.idle.primary);
    const curAccent = new THREE.Color(STATE_PALETTES.idle.accent);

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const t = now * 0.001;
      const stateKey = aiStateRef.current;
      const palette = STATE_PALETTES[stateKey] || STATE_PALETTES.idle;

      targetPrimary.setHex(palette.primary);
      targetAccent.setHex(palette.accent);
      curPrimary.lerp(targetPrimary, 0.08);
      curAccent.lerp(targetAccent, 0.08);

      wireMat.color.copy(curPrimary);
      ring1Mat.color.copy(curPrimary);
      ring2Mat.color.copy(curAccent);
      collarMat.color.copy(curPrimary);
      speechLight.color.copy(curPrimary);

      const viseme = visemeController?.sample(now) || {
        jawOpen: 0.03,
        mouthWidth: 0.5,
        mouthRound: 0.05,
        energy: 0.04,
      };

      // Organic idle hover + speaking nod
      const isSpeaking = stateKey === "speaking";
      const isThinking = stateKey === "thinking";
      const isListening = stateKey === "listening";

      const targetYaw =
        pointerRef.current.x * (dockedRef.current ? 0.28 : 0.36) +
        Math.sin(t * 0.65) * 0.08 +
        (isSpeaking ? Math.sin(t * 5.2) * 0.04 : 0);
      const targetPitch =
        pointerRef.current.y * 0.2 +
        Math.sin(t * 0.9) * 0.04 +
        (isThinking ? -0.09 : 0) +
        (isSpeaking ? Math.sin(t * 7.8) * 0.035 * viseme.energy : 0);

      headPivot.rotation.y += (targetYaw - headPivot.rotation.y) * 0.08;
      headPivot.rotation.x += (targetPitch - headPivot.rotation.x) * 0.08;
      bustRoot.position.y = Math.sin(t * 1.35) * 0.07;

      // Eye blinking
      if (now >= nextBlinkAt) {
        blinkProgress = 1;
        nextBlinkAt = now + 2600 + Math.random() * 2800;
      }
      if (blinkProgress > 0) {
        blinkProgress = Math.max(0, blinkProgress - 0.14);
      }
      const eyeOpenScale = 1 - Math.sin(blinkProgress * Math.PI) * 0.88;
      leftEye.scale.y = 0.72 * eyeOpenScale;
      rightEye.scale.y = 0.72 * eyeOpenScale;
      leftIris.scale.y = eyeOpenScale;
      rightIris.scale.y = eyeOpenScale;

      // Lip-sync jaw + glowing mouth aperture
      const jawFactor = isSpeaking ? viseme.jawOpen : isListening ? 0.09 : 0.03;
      const widthFactor = isSpeaking ? viseme.mouthWidth : 0.52;

      jawPivot.rotation.x = jawFactor * 0.24;
      mouthGroup.position.y = -0.45 - jawFactor * 0.05;

      mouthRing.scale.set(
        0.72 + widthFactor * 0.62,
        0.16 + jawFactor * 1.18,
        1,
      );
      mouthInner.scale.set(
        0.68 + widthFactor * 0.58,
        0.14 + jawFactor * 1.15,
        1,
      );
      mouthInnerMat.opacity = 0.18 + jawFactor * 0.72;
      speechLight.intensity = 0.8 + viseme.energy * 2.2;

      // Orbital rings & equalizer halo
      const ringSpeed = isThinking ? 1.6 : isSpeaking ? 1.15 : 0.45;
      ring1.rotation.z += 0.004 * ringSpeed;
      ring2.rotation.z -= 0.0055 * ringSpeed;
      eqGroup.rotation.z += 0.0018;

      const eqBaseEnergy = isSpeaking
        ? viseme.energy
        : isListening
          ? 0.42 + Math.sin(t * 4) * 0.18
          : isThinking
            ? 0.35 + Math.cos(t * 5) * 0.15
            : 0.08;

      for (let i = 0; i < eqCount; i++) {
        const { bar, angle, mat } = eqBars[i];
        const wave = 0.5 + 0.5 * Math.sin(t * 9.5 + angle * 4.0);
        const h = 0.45 + eqBaseEnergy * (1.1 + wave * 1.6);
        bar.scale.y = h;
        mat.color.copy(i % 2 === 0 ? curPrimary : curAccent);
        mat.opacity = 0.28 + eqBaseEnergy * 0.65;
      }

      stars.rotation.y = t * 0.025;
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      headGeo.dispose();
      coreMat.dispose();
      wireMat.dispose();
      cloudMat.dispose();
      neckGeo.dispose();
      neckMat.dispose();
      collarGeo.dispose();
      collarMat.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
      irisGeo.dispose();
      irisMat.dispose();
      jawMeshGeo.dispose();
      jawWireMat.dispose();
      mouthRingGeo.dispose();
      mouthRingMat.dispose();
      mouthInnerGeo.dispose();
      mouthInnerMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      eqGeo.dispose();
      eqBars.forEach((b) => b.mat.dispose());
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [visemeController]);

  if (webglUnavailable) {
    return (
      <SvgHologramFallback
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
      aria-label={docked ? "Return 3D Alter Ego to center stage" : undefined}
      title={docked ? "Click to return Jarvis to center stage" : undefined}
    >
      <div ref={containerRef} className="ae-head-canvas-mount" />
      {docked && (
        <div className="ae-dock-badge">
          <span className={`ae-status-dot ae-status-dot--${aiState}`} />
          <span>{aiState === "speaking" ? "Speaking" : "Jarvis Bot"}</span>
        </div>
      )}
    </div>
  );
}
