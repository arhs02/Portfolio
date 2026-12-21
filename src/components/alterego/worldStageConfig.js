/**
 * Pure deterministic spatial choreography for the persistent game-world
 * 3D bust stage, callout anchoring, and Uyuni ASCII world-camera parallax.
 */

export const BASE_STAGE_SIZE = 500;

export const ZONE_CAMERA_PAN = {
  hero: { x: 0.0, y: 0.0 },
  projects: { x: 0.36, y: 0.035 },
  spotlight: { x: 0.28, y: 0.03 },
  experience: { x: -0.34, y: 0.05 },
  skills: { x: 0.52, y: -0.035 },
  resume: { x: -0.18, y: -0.04 },
  contact: { x: 0.14, y: 0.06 },
};

export const ZONE_BUST_POSES = {
  hero: { poseYaw: 0, posePitch: 0, circular: false },
  projects: { poseYaw: 0.28, posePitch: -0.04, circular: true },
  spotlight: { poseYaw: 0.26, posePitch: -0.03, circular: true },
  experience: { poseYaw: 0.32, posePitch: 0.02, circular: true },
  skills: { poseYaw: 0.3, posePitch: 0.06, circular: true },
  resume: { poseYaw: 0.22, posePitch: -0.03, circular: true },
  contact: { poseYaw: 0.2, posePitch: 0.0, circular: true },
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function getZoneCameraPan(zone) {
  return ZONE_CAMERA_PAN[zone] || ZONE_CAMERA_PAN.hero;
}

export function getZoneBustPose(zone) {
  return ZONE_BUST_POSES[zone] || ZONE_BUST_POSES.hero;
}

export function getZoneStageLayout(zone, vw = 1440, vh = 900) {
  const width = Math.max(Number(vw) || 1440, 1024);
  const height = Math.max(Number(vh) || 900, 640);
  const half = BASE_STAGE_SIZE / 2;
  const key = ZONE_BUST_POSES[zone] ? zone : "hero";

  let cx;
  let cy;
  let scale;
  let calloutAnchor;

  if (key === "hero") {
    const leftEdge = width >= 1280 ? 385 : 340;
    const rightEdge = width - 372;
    const corridor = Math.max(rightEdge - leftEdge, 320);
    cx = Math.round((leftEdge + rightEdge) / 2);
    cy = Math.round(Math.max(height * 0.54, 310));
    scale = clamp(
      Math.min((height - 190) / BASE_STAGE_SIZE, (corridor - 24) / BASE_STAGE_SIZE),
      0.72,
      1.02,
    );
    const bustTopY = cy - half * scale;
    calloutAnchor = {
      left: cx,
      bottom: Math.max(Math.round(height - bustTopY - 26), 120),
      centered: true,
      tail: "bottom",
    };
  } else if (key === "experience") {
    cx = 142;
    cy = Math.round(height * 0.48);
    scale = 0.36;
    calloutAnchor = {
      left: 24,
      top: Math.round(cy + half * scale + 28),
      centered: false,
      tail: "top",
    };
  } else if (key === "skills") {
    cx = 142;
    cy = Math.round(Math.max(185, height * 0.3));
    scale = 0.34;
    calloutAnchor = {
      left: 24,
      top: Math.round(cy + half * scale + 28),
      centered: false,
      tail: "top",
    };
  } else if (key === "resume") {
    cx = 128;
    cy = height - 110;
    scale = 0.28;
    calloutAnchor = {
      left: 24,
      bottom: 204,
      centered: false,
      tail: "bottom",
    };
  } else if (key === "contact") {
    cx = 158;
    cy = Math.round(height * 0.5);
    scale = 0.46;
    calloutAnchor = {
      left: 24,
      top: Math.round(cy + half * scale + 32),
      centered: false,
      tail: "top",
    };
  } else {
    // projects & spotlight
    cx = 138;
    cy = height - 114;
    scale = 0.3;
    calloutAnchor = {
      left: 24,
      bottom: 212,
      centered: false,
      tail: "bottom",
    };
  }

  return {
    zone: key,
    cx,
    cy,
    scale,
    x: cx - half,
    y: cy - half,
    cxNorm: cx / width,
    cyNorm: cy / height,
    calloutAnchor,
  };
}
