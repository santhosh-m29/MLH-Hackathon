"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { ARPlacement, Plan } from "@/types/plan";
import { AR_THEME } from "@/lib/ar/theme";
import {
  applyViewState,
  buildModel,
  disposeBuiltModel,
  type BuiltModel,
  type ViewMode,
} from "@/lib/ar/buildModel";
import { updateConstantScreenLabels } from "@/lib/ar/labels";
import {
  captureWebXRCameraFrame,
  type CapturedImage,
} from "@/lib/ar/captureCamera";
import ARControls from "@/components/ar/ARControls";
import SiteProgressModal from "@/components/ar/SiteProgressModal";
import type {
  PlanSummaryForProgress,
  ProgressReport,
} from "@/types/progress";

interface ARSceneProps {
  plan: Plan | null;
  blueprintId: string;
  blueprintName?: string;
  hasGeminiBrandIcon?: boolean;
}

type PlacementStage = "idle" | "auto-loading" | "positioning" | "placed";

interface GeoFix {
  lat: number;
  lng: number;
  accuracy?: number;
}

const METERS_PER_DEG_LAT = 111_320;
const MAX_AUTO_GPS_DISTANCE_M = 120;

function getCurrentGeoFix(): Promise<GeoFix | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Number.isFinite(pos.coords.accuracy)
            ? pos.coords.accuracy
            : undefined,
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 5000 }
    );
  });
}

async function requestCompassPermission(): Promise<void> {
  if (typeof window === "undefined") return;
  const DeviceOrientation = window.DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<"granted" | "denied">;
  };
  if (typeof DeviceOrientation?.requestPermission === "function") {
    try {
      await DeviceOrientation.requestPermission();
    } catch {
      // Compass permission is optional
    }
  }
}

function geoOffsetMeters(from: GeoFix, to: { lat: number; lng: number }) {
  const dLat = to.lat - from.lat;
  const dLng = to.lng - from.lng;
  const north = dLat * METERS_PER_DEG_LAT;
  const east =
    dLng * METERS_PER_DEG_LAT * Math.cos(THREE.MathUtils.degToRad(from.lat));
  return { east, north, distance: Math.hypot(east, north) };
}

function fitCameraToBounds(
  camera: THREE.PerspectiveCamera,
  orbit: OrbitControls,
  built: BuiltModel
) {
  const { minX, minY, width, depth, totalHeight } = built.bounds;
  const cx = minX + width / 2;
  const cy = totalHeight * 0.42;
  const cz = -(minY + depth / 2);

  const radius = Math.max(
    Math.hypot(width / 2, depth / 2, totalHeight / 2),
    2.5
  );
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const limitingFov = Math.min(vFov, hFov);
  const distance = radius / Math.sin(limitingFov / 2) / 0.72;

  const dir = new THREE.Vector3(0.68, 0.56, 0.78).normalize();
  camera.position.set(
    cx + dir.x * distance,
    cy + dir.y * distance,
    cz + dir.z * distance
  );
  orbit.target.set(cx, cy, cz);
  orbit.update();
}

export default function ARScene({
  plan,
  blueprintId,
  blueprintName,
  hasGeminiBrandIcon = false,
}: ARSceneProps) {
  const router = useRouter();
  const mountRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  const floorCount = plan?.floors ?? 1;
  const roomCount = plan?.rooms.length ?? 0;
  const isPersistedBlueprint =
    blueprintId !== "sample" &&
    blueprintId !== "test" &&
    !blueprintId.startsWith("demo-");

  // View state
  const [mode, setMode] = useState<ViewMode>("full");
  const [selectedFloor, setSelectedFloor] = useState<number>(0);
  const [visibleFloors, setVisibleFloors] = useState<boolean[]>(() =>
    Array.from({ length: floorCount }, () => true)
  );
  const [showInterior, setShowInterior] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [arRotationDeg, setArRotationDeg] = useState<number>(0);

  // AR & GPS state
  const [arSupported, setArSupported] = useState<boolean>(false);
  const [isInAR, setIsInAR] = useState<boolean>(false);
  const [placementStage, setPlacementStage] = useState<PlacementStage>("idle");
  const [trackingLost, setTrackingLost] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [savedPlacement, setSavedPlacement] = useState<ARPlacement | null>(
    plan?.arPlacement ?? null
  );

  // Site Progress Analysis state (auto-captures 3 AR frames in background, zero user input)
  const [progressModalOpen, setProgressModalOpen] = useState<boolean>(false);
  const [progressLoading, setProgressLoading] = useState<boolean>(false);
  const [progressLoadingMsg, setProgressLoadingMsg] = useState<string>("");
  const [progressError, setProgressError] = useState<string | null>(null);
  const [progressReport, setProgressReport] = useState<ProgressReport | null>(
    null
  );
  const [capturedFrameCount, setCapturedFrameCount] = useState<number>(0);

  // Mutable Three.js / WebXR refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const modelAnchorRef = useRef<THREE.Group | null>(null);
  const builtModelRef = useRef<BuiltModel | null>(null);

  const xrSessionRef = useRef<XRSession | null>(null);
  const xrGlBindingRef = useRef<unknown>(null);
  const arStartTimeRef = useRef<number>(0);
  const autoFramesRef = useRef<CapturedImage[]>([]);
  const lastAutoCaptureTimeRef = useRef<number>(0);
  const pendingBurstTargetRef = useRef<number>(0);
  const burstCallbackRef = useRef<((frames: CapturedImage[]) => void) | null>(
    null
  );
  const hitTestSourceRef = useRef<XRHitTestSource | null>(null);
  const xrAnchorRef = useRef<XRAnchor | null>(null);
  const anchorOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const pendingPlaceLockRef = useRef<boolean>(false);
  const lockedWorldPosRef = useRef<THREE.Vector3 | null>(null);

  const baseCameraDistanceRef = useRef<number>(10);
  const placementStageRef = useRef<PlacementStage>("idle");
  const modelRotationYRef = useRef<number>(0);
  const arScaleRef = useRef<number>(1);
  const baseHitPosRef = useRef<THREE.Vector3 | null>(null);
  const lastHitPosRef = useRef<THREE.Vector3 | null>(null);
  const nudgeOffsetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const compassHeadingRef = useRef<number>(0);
  const currentGeoRef = useRef<GeoFix | null>(null);
  const savedPlacementRef = useRef<ARPlacement | null>(
    plan?.arPlacement ?? null
  );

  useEffect(() => {
    savedPlacementRef.current = savedPlacement;
  }, [savedPlacement]);

  // Listen to device compass heading while mounted
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOrientation = (event: DeviceOrientationEvent) => {
      const webkitHeading = (
        event as DeviceOrientationEvent & { webkitCompassHeading?: number }
      ).webkitCompassHeading;
      if (typeof webkitHeading === "number" && Number.isFinite(webkitHeading)) {
        compassHeadingRef.current = webkitHeading;
      } else if (typeof event.alpha === "number" && Number.isFinite(event.alpha)) {
        compassHeadingRef.current = (360 - event.alpha) % 360;
      }
    };
    window.addEventListener("deviceorientationabsolute", handleOrientation as EventListener);
    window.addEventListener("deviceorientation", handleOrientation);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handleOrientation as EventListener);
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, []);

  // Prevent header taps from firing WebXR select
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const prevent = (e: Event) => e.preventDefault();
    el.addEventListener("beforexrselect", prevent);
    return () => {
      el.removeEventListener("beforexrselect", prevent);
    };
  }, []);

  // Check WebXR AR support
  useEffect(() => {
    let cancelled = false;
    async function checkXR() {
      if (typeof navigator === "undefined" || !navigator.xr) {
        setArSupported(false);
        return;
      }
      try {
        const supported = await navigator.xr.isSessionSupported("immersive-ar");
        if (!cancelled) setArSupported(supported);
      } catch {
        if (!cancelled) setArSupported(false);
      }
    }
    void checkXR();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist GPS placement to Supabase (inside plan_json)
  const persistGPSPlacement = useCallback(
    async (rotationYRad: number) => {
      const geo = (await getCurrentGeoFix()) ?? currentGeoRef.current;
      if (!geo) {
        setStatusMessage("Model placed. Allow Location permission to auto-load next time.");
        return;
      }
      currentGeoRef.current = geo;

      const headingDeg =
        (((compassHeadingRef.current - THREE.MathUtils.radToDeg(rotationYRad)) %
          360) +
          360) %
        360;

      const nextPlacement: ARPlacement = {
        lat: Number(geo.lat.toFixed(7)),
        lng: Number(geo.lng.toFixed(7)),
        headingDeg: Math.round(headingDeg * 10) / 10,
        scale: Math.round(arScaleRef.current * 100) / 100,
        accuracy: geo.accuracy ? Math.round(geo.accuracy) : undefined,
        savedAt: new Date().toISOString(),
      };

      setSavedPlacement(nextPlacement);
      savedPlacementRef.current = nextPlacement;

      if (!isPersistedBlueprint) {
        setStatusMessage("Model placed (sample plan — GPS not saved to database).");
        return;
      }

      try {
        const res = await fetch("/api/blueprints", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: blueprintId, arPlacement: nextPlacement }),
        });
        if (res.ok) {
          setStatusMessage("Model placed and GPS location saved.");
        } else {
          setStatusMessage("Model placed (could not save GPS to Supabase).");
        }
      } catch {
        setStatusMessage("Model placed (network error saving GPS).");
      }
    },
    [blueprintId, isPersistedBlueprint]
  );

  // Initialize Three.js scene, model, and 3D OrbitControls preview
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !plan) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(AR_THEME.viewport.previewBackground);
    sceneRef.current = scene;

    const width = mount.clientWidth || window.innerWidth;
    const height = mount.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.05, 500);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.xr.enabled = true;
    renderer.shadowMap.enabled = false;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const built = buildModel(plan);
    builtModelRef.current = built;

    // Subtle ground grid for 3D preview only (hidden during AR)
    const gridSize = Math.max(
      14,
      Math.ceil(Math.max(built.bounds.width, built.bounds.depth) * 2.4)
    );
    const grid = new THREE.GridHelper(
      gridSize,
      gridSize,
      AR_THEME.viewport.gridColorCenter,
      AR_THEME.viewport.gridColorLines
    );
    grid.position.set(
      built.bounds.minX + built.bounds.width / 2,
      -0.002,
      -(built.bounds.minY + built.bounds.depth / 2)
    );
    scene.add(grid);
    gridRef.current = grid;

    // Model anchor (level on ground; Y-axis rotation only)
    const modelAnchor = new THREE.Group();
    modelAnchor.name = "model-anchor";
    modelAnchor.add(built.root);
    scene.add(modelAnchor);
    modelAnchorRef.current = modelAnchor;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.maxPolarAngle = Math.PI * 0.49;
    controlsRef.current = orbit;

    fitCameraToBounds(camera, orbit, built);
    baseCameraDistanceRef.current = camera.position.distanceTo(orbit.target);
    updateConstantScreenLabels(built.root, camera, height);

    applyViewState(built, {
      mode,
      selectedFloor,
      visibleFloors,
      builtFloors: 0,
      showInterior,
      showLabels,
    });

    const onResize = () => {
      if (!mount || renderer.xr.isPresenting) return;
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      updateConstantScreenLabels(built.root, camera, h);
    };
    window.addEventListener("resize", onResize);

    renderer.setAnimationLoop((time, frame?: XRFrame) => {
      if (renderer.xr.isPresenting && frame) {
        const refSpace = renderer.xr.getReferenceSpace();
        if (refSpace) {
          // Wait 2.5s after AR start so ARCore 6-DOF tracking locks cleanly before reading camera frames
          if (xrGlBindingRef.current && time - arStartTimeRef.current > 2500) {
            const wantBurst = pendingBurstTargetRef.current > 0;
            const intervalMs = wantBurst ? 450 : 1800;
            const needMore =
              wantBurst || autoFramesRef.current.length < 3;

            if (
              needMore &&
              time - lastAutoCaptureTimeRef.current >= intervalMs
            ) {
              lastAutoCaptureTimeRef.current = time;
              const gl = renderer.getContext();
              const captured = captureWebXRCameraFrame(
                gl,
                xrGlBindingRef.current,
                frame,
                refSpace,
                1600
              );
              renderer.resetState();
              if (captured) {
                autoFramesRef.current = [
                  ...autoFramesRef.current.slice(-2),
                  captured,
                ];
                setCapturedFrameCount(autoFramesRef.current.length);
              }

              if (wantBurst) {
                pendingBurstTargetRef.current -= 1;
                if (pendingBurstTargetRef.current <= 0 && burstCallbackRef.current) {
                  const cb = burstCallbackRef.current;
                  burstCallbackRef.current = null;
                  cb([...autoFramesRef.current]);
                }
              }
            }
          }

          // Detect whether ARCore has 6-DOF positional tracking (vs 3-DOF emulatedPosition)
          const viewerPose = frame.getViewerPose(refSpace);
          if (viewerPose) {
            const isLimited = Boolean(viewerPose.emulatedPosition);
            setTrackingLost((prev) => (prev === isLimited ? prev : isLimited));
          }

          if (placementStageRef.current === "placed") {
            // Update from ARCore plane-attached XRAnchor so the model stays locked to the physical surface
            if (xrAnchorRef.current) {
              const anchorPose = frame.getPose(
                xrAnchorRef.current.anchorSpace,
                refSpace
              );
              if (anchorPose) {
                const p = anchorPose.transform.position;
                modelAnchor.position.set(
                  p.x + anchorOffsetRef.current.x,
                  p.y + anchorOffsetRef.current.y,
                  p.z + anchorOffsetRef.current.z
                );
                modelAnchor.rotation.set(0, modelRotationYRef.current, 0);
                modelAnchor.scale.setScalar(arScaleRef.current);
                modelAnchor.updateMatrix();
                modelAnchor.updateMatrixWorld(true);
              }
            }
          } else if (hitTestSourceRef.current) {
            const results = frame.getHitTestResults(hitTestSourceRef.current);
            if (results.length > 0) {
              const hit = results[0];
              const pose = hit.getPose(refSpace);
              if (pose) {
                const hitPos = new THREE.Vector3().setFromMatrixPosition(
                  new THREE.Matrix4().fromArray(pose.transform.matrix)
                );
                lastHitPosRef.current = hitPos.clone();

                // Lock with a real ARCore plane-attached XRAnchor on the exact frame Place was tapped
                if (pendingPlaceLockRef.current) {
                  pendingPlaceLockRef.current = false;
                  const finalPos = modelAnchor.visible
                    ? modelAnchor.position.clone()
                    : hitPos.clone();

                  modelAnchor.matrixAutoUpdate = true;
                  modelAnchor.position.copy(finalPos);
                  modelAnchor.rotation.set(0, modelRotationYRef.current, 0);
                  modelAnchor.scale.setScalar(arScaleRef.current);
                  modelAnchor.visible = true;
                  modelAnchor.updateMatrix();
                  modelAnchor.updateMatrixWorld(true);
                  modelAnchor.matrixAutoUpdate = false;

                  lockedWorldPosRef.current = finalPos.clone();
                  anchorOffsetRef.current.copy(finalPos).sub(hitPos);

                  if (typeof hit.createAnchor === "function") {
                    hit
                      .createAnchor()
                      .then((anchor) => {
                        if (placementStageRef.current === "placed" && anchor) {
                          xrAnchorRef.current = anchor;
                        } else {
                          anchor?.delete();
                        }
                      })
                      .catch(() => {
                        // Fall back to frozen local-space matrix
                      });
                  }

                  hitTestSourceRef.current.cancel();
                  hitTestSourceRef.current = null;
                  placementStageRef.current = "placed";
                  setPlacementStage("placed");
                  void persistGPSPlacement(modelRotationYRef.current);
                } else if (
                  placementStageRef.current === "auto-loading" &&
                  savedPlacementRef.current
                ) {
                  const saved = savedPlacementRef.current;
                  const geo = currentGeoRef.current;
                  const rotRad = THREE.MathUtils.degToRad(
                    compassHeadingRef.current - saved.headingDeg
                  );
                  modelRotationYRef.current = rotRad;
                  setArRotationDeg(Math.round(THREE.MathUtils.radToDeg(rotRad)));
                  const savedScale = saved.scale ?? 1;
                  arScaleRef.current = savedScale;
                  setZoomPercent(Math.round(savedScale * 100));

                  let targetPos = hitPos.clone();
                  if (geo && (geo.accuracy ?? 999) <= 10) {
                    const offset = geoOffsetMeters(geo, saved);
                    if (offset.distance <= 15) {
                      const headingRad = THREE.MathUtils.degToRad(
                        compassHeadingRef.current
                      );
                      const localX =
                        offset.east * Math.cos(headingRad) -
                        offset.north * Math.sin(headingRad);
                      const localZ =
                        -offset.east * Math.sin(headingRad) -
                        offset.north * Math.cos(headingRad);
                      targetPos = new THREE.Vector3(localX, hitPos.y, localZ);
                    }
                  }

                  modelAnchor.matrixAutoUpdate = true;
                  modelAnchor.position.copy(targetPos);
                  modelAnchor.scale.setScalar(savedScale);
                  modelAnchor.rotation.set(0, rotRad, 0);
                  modelAnchor.visible = true;
                  modelAnchor.updateMatrix();
                  modelAnchor.updateMatrixWorld(true);
                  modelAnchor.matrixAutoUpdate = false;

                  baseHitPosRef.current = targetPos.clone();
                  lockedWorldPosRef.current = targetPos.clone();
                  anchorOffsetRef.current.copy(targetPos).sub(hitPos);
                  nudgeOffsetRef.current.set(0, 0, 0);

                  if (typeof hit.createAnchor === "function") {
                    hit
                      .createAnchor()
                      .then((anchor) => {
                        if (placementStageRef.current === "placed" && anchor) {
                          xrAnchorRef.current = anchor;
                        } else {
                          anchor?.delete();
                        }
                      })
                      .catch(() => {
                        // Fall back to frozen local-space matrix
                      });
                  }

                  hitTestSourceRef.current.cancel();
                  hitTestSourceRef.current = null;
                  placementStageRef.current = "placed";
                  setPlacementStage("placed");
                } else if (placementStageRef.current === "positioning") {
                  if (!baseHitPosRef.current) {
                    baseHitPosRef.current = hitPos.clone();
                  }
                  modelAnchor.matrixAutoUpdate = true;
                  modelAnchor.position
                    .copy(baseHitPosRef.current)
                    .add(nudgeOffsetRef.current);
                  modelAnchor.rotation.set(0, modelRotationYRef.current, 0);
                  modelAnchor.scale.setScalar(arScaleRef.current);
                  modelAnchor.visible = true;
                }
              }
            }
          }
        }
      } else {
        orbit.update();
      }

      renderer.render(scene, camera);
    });

    return () => {
      window.removeEventListener("resize", onResize);
      renderer.setAnimationLoop(null);

      if (xrSessionRef.current) {
        void xrSessionRef.current.end().catch(() => {});
        xrSessionRef.current = null;
      }

      orbit.dispose();
      disposeBuiltModel(built);

      grid.geometry.dispose();
      if (Array.isArray(grid.material)) {
        grid.material.forEach((m) => m.dispose());
      } else {
        grid.material.dispose();
      }

      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }

      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      gridRef.current = null;
      modelAnchorRef.current = null;
      builtModelRef.current = null;
    };
    // Rebuild scene only when plan changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  // Apply view mode / toggles whenever they change
  useEffect(() => {
    const built = builtModelRef.current;
    if (!built) return;
    applyViewState(built, {
      mode,
      selectedFloor,
      visibleFloors,
      builtFloors: 0,
      showInterior,
      showLabels,
    });
  }, [mode, selectedFloor, visibleFloors, showInterior, showLabels]);

  const applyCameraZoom = useCallback((factor: number) => {
    const camera = cameraRef.current;
    const orbit = controlsRef.current;
    if (!camera || !orbit || xrSessionRef.current) return;

    const offset = camera.position.clone().sub(orbit.target);
    const currentDist = offset.length();
    const minDist = Math.max(1.2, baseCameraDistanceRef.current * 0.3);
    const maxDist = baseCameraDistanceRef.current * 2.5;
    const nextDist = Math.min(maxDist, Math.max(minDist, currentDist * factor));

    offset.setLength(nextDist);
    camera.position.copy(orbit.target).add(offset);
    orbit.update();

    const pct = Math.round((baseCameraDistanceRef.current / nextDist) * 100);
    setZoomPercent(pct);
  }, []);

  const handleZoomIn = useCallback(() => {
    if (xrSessionRef.current) {
      const next = Math.min(2.5, Math.round((arScaleRef.current + 0.15) * 100) / 100);
      arScaleRef.current = next;
      setZoomPercent(Math.round(next * 100));
      if (modelAnchorRef.current) {
        modelAnchorRef.current.scale.setScalar(next);
      }
      return;
    }
    applyCameraZoom(0.8);
  }, [applyCameraZoom]);

  const handleZoomOut = useCallback(() => {
    if (xrSessionRef.current) {
      const next = Math.max(0.15, Math.round((arScaleRef.current - 0.15) * 100) / 100);
      arScaleRef.current = next;
      setZoomPercent(Math.round(next * 100));
      if (modelAnchorRef.current) {
        modelAnchorRef.current.scale.setScalar(next);
      }
      return;
    }
    applyCameraZoom(1.25);
  }, [applyCameraZoom]);

  const handleARRotationChange = useCallback((deg: number) => {
    setArRotationDeg(deg);
    modelRotationYRef.current = THREE.MathUtils.degToRad(deg);
    if (modelAnchorRef.current) {
      modelAnchorRef.current.rotation.y = modelRotationYRef.current;
    }
  }, []);

  const handleNudge = useCallback((dx: number, dz: number) => {
    // Move relative to the model's current facing angle
    const cos = Math.cos(modelRotationYRef.current);
    const sin = Math.sin(modelRotationYRef.current);
    const worldDx = dx * cos + dz * sin;
    const worldDz = -dx * sin + dz * cos;
    nudgeOffsetRef.current.x += worldDx;
    nudgeOffsetRef.current.z += worldDz;
    if (modelAnchorRef.current && baseHitPosRef.current) {
      modelAnchorRef.current.position
        .copy(baseHitPosRef.current)
        .add(nudgeOffsetRef.current);
    }
  }, []);

  const handlePlaceConfirm = useCallback(() => {
    const modelAnchor = modelAnchorRef.current;
    if (!xrSessionRef.current || !modelAnchor) return;

    // If hit-test is active, lock inside the very next XRFrame with a real ARCore plane anchor
    if (hitTestSourceRef.current && lastHitPosRef.current) {
      pendingPlaceLockRef.current = true;
      return;
    }

    if (!modelAnchor.visible) return;

    modelAnchor.matrixAutoUpdate = true;
    modelAnchor.rotation.set(0, modelRotationYRef.current, 0);
    modelAnchor.scale.setScalar(arScaleRef.current);
    modelAnchor.updateMatrix();
    modelAnchor.updateMatrixWorld(true);
    modelAnchor.matrixAutoUpdate = false;

    lockedWorldPosRef.current = modelAnchor.position.clone();

    if (hitTestSourceRef.current) {
      hitTestSourceRef.current.cancel();
      hitTestSourceRef.current = null;
    }

    placementStageRef.current = "placed";
    setPlacementStage("placed");

    void persistGPSPlacement(modelRotationYRef.current);
  }, [persistGPSPlacement]);

  const handleResetView = useCallback(() => {
    const camera = cameraRef.current;
    const orbit = controlsRef.current;
    const built = builtModelRef.current;
    if (camera && orbit && built && !xrSessionRef.current) {
      modelRotationYRef.current = 0;
      if (modelAnchorRef.current) {
        modelAnchorRef.current.rotation.set(0, 0, 0);
      }
      fitCameraToBounds(camera, orbit, built);
      baseCameraDistanceRef.current = camera.position.distanceTo(orbit.target);
      setZoomPercent(100);
    }
  }, []);

  const handleReposition = useCallback(() => {
    if (xrAnchorRef.current) {
      try {
        xrAnchorRef.current.delete();
      } catch {
        // Ignore
      }
      xrAnchorRef.current = null;
    }
    pendingPlaceLockRef.current = false;
    anchorOffsetRef.current.set(0, 0, 0);
    lockedWorldPosRef.current = null;

    if (xrSessionRef.current) {
      const session = xrSessionRef.current;
      if (modelAnchorRef.current) {
        modelAnchorRef.current.matrixAutoUpdate = true;
        if (modelAnchorRef.current.visible) {
          baseHitPosRef.current = modelAnchorRef.current.position.clone();
        }
      }
      nudgeOffsetRef.current.set(0, 0, 0);

      // Re-enable hit-testing for repositioning
      if (!hitTestSourceRef.current && session.requestHitTestSource) {
        session
          .requestReferenceSpace("viewer")
          .then((viewerSpace) =>
            session.requestHitTestSource?.({ space: viewerSpace })
          )
          .then((source) => {
            if (placementStageRef.current === "positioning") {
              hitTestSourceRef.current = source ?? null;
            } else {
              source?.cancel();
            }
          })
          .catch(() => {
            // Reposition arrows still work even without hit-test
          });
      }

      placementStageRef.current = "positioning";
      setPlacementStage("positioning");
    } else {
      handleResetView();
    }
  }, [handleResetView]);

  const startAR = useCallback(async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const modelAnchor = modelAnchorRef.current;
    if (!plan || !renderer || !scene || !modelAnchor || !navigator.xr) return;

    // Ask Location (GPS) & Compass permissions in the background (never block AR start)
    void requestCompassPermission();
    void getCurrentGeoFix().then((geo) => {
      currentGeoRef.current = geo;
    });

    try {
      const sessionInit: XRSessionInit = {
        requiredFeatures: ["local", "hit-test"],
        optionalFeatures: ["anchors", "dom-overlay", "camera-access"],
      };
      if (overlayRef.current) {
        sessionInit.domOverlay = { root: overlayRef.current };
      }

      const session = await navigator.xr.requestSession(
        "immersive-ar",
        sessionInit
      );
      xrSessionRef.current = session;
      arStartTimeRef.current = performance.now();

      // Reset background AR capture buffer for fresh session
      autoFramesRef.current = [];
      lastAutoCaptureTimeRef.current = 0;
      pendingBurstTargetRef.current = 0;
      burstCallbackRef.current = null;
      setCapturedFrameCount(0);

      scene.background = null;
      renderer.setClearAlpha(0);
      if (gridRef.current) gridRef.current.visible = false;
      if (controlsRef.current) controlsRef.current.enabled = false;

      // Center built model horizontally around modelAnchor origin for clean AR placement & rotation
      if (builtModelRef.current) {
        const b = builtModelRef.current.bounds;
        builtModelRef.current.root.position.set(
          -(b.minX + b.width / 2),
          0,
          b.minY + b.depth / 2
        );
      }

      // Reset preview camera transform before handing control to WebXR
      if (cameraRef.current) {
        cameraRef.current.position.set(0, 0, 0);
        cameraRef.current.quaternion.identity();
        cameraRef.current.scale.set(1, 1, 1);
      }

      modelAnchor.matrixAutoUpdate = true;
      modelAnchor.visible = false;
      baseHitPosRef.current = null;
      lockedWorldPosRef.current = null;
      nudgeOffsetRef.current.set(0, 0, 0);
      arScaleRef.current = 1;
      setZoomPercent(100);
      modelRotationYRef.current = 0;
      setArRotationDeg(0);
      modelAnchor.scale.setScalar(1);

      // Always call setSession ONCE with "local" (guaranteed by requiredFeatures)
      renderer.xr.setReferenceSpaceType("local");
      await renderer.xr.setSession(session);

      // Reuse Three.js's own XRWebGLBinding for camera-access capture
      xrGlBindingRef.current =
        (
          renderer.xr as THREE.WebXRManager & { getBinding?: () => unknown }
        ).getBinding?.() ?? null;

      const viewerSpace = await session.requestReferenceSpace("viewer");
      if (session.requestHitTestSource) {
        hitTestSourceRef.current =
          (await session.requestHitTestSource({ space: viewerSpace })) ?? null;
      }

      if (savedPlacementRef.current) {
        placementStageRef.current = "auto-loading";
        setPlacementStage("auto-loading");
      } else {
        placementStageRef.current = "positioning";
        setPlacementStage("positioning");
      }

      setIsInAR(true);

      const handleSelect = () => {
        if (placementStageRef.current !== "positioning") return;
        // Tap on ground moves the model to the tapped ground spot without locking it yet
        if (lastHitPosRef.current) {
          baseHitPosRef.current = lastHitPosRef.current.clone();
          nudgeOffsetRef.current.set(0, 0, 0);
          modelAnchor.position.copy(baseHitPosRef.current);
          modelAnchor.visible = true;
        }
      };

      const handleEnd = () => {
        session.removeEventListener("select", handleSelect);
        session.removeEventListener("end", handleEnd);

        if (hitTestSourceRef.current) {
          hitTestSourceRef.current.cancel();
          hitTestSourceRef.current = null;
        }
        if (xrAnchorRef.current) {
          try {
            xrAnchorRef.current.delete();
          } catch {
            // Ignore
          }
          xrAnchorRef.current = null;
        }
        pendingPlaceLockRef.current = false;
        anchorOffsetRef.current.set(0, 0, 0);
        lockedWorldPosRef.current = null;
        setTrackingLost(false);
        autoFramesRef.current = [];
        pendingBurstTargetRef.current = 0;
        burstCallbackRef.current = null;
        xrGlBindingRef.current = null;
        xrSessionRef.current = null;

        if (sceneRef.current) {
          sceneRef.current.background = new THREE.Color(
            AR_THEME.viewport.previewBackground
          );
        }
        renderer.setClearAlpha(1);
        if (gridRef.current) gridRef.current.visible = true;
        if (controlsRef.current) controlsRef.current.enabled = true;
        if (builtModelRef.current) {
          builtModelRef.current.root.position.set(0, 0, 0);
        }
        if (modelAnchorRef.current) {
          modelAnchorRef.current.matrixAutoUpdate = true;
          modelAnchorRef.current.position.set(0, 0, 0);
          modelAnchorRef.current.rotation.set(0, 0, 0);
          modelAnchorRef.current.scale.setScalar(1);
          modelAnchorRef.current.visible = true;
        }
        if (cameraRef.current && controlsRef.current && builtModelRef.current) {
          fitCameraToBounds(
            cameraRef.current,
            controlsRef.current,
            builtModelRef.current
          );
        }
        arScaleRef.current = 1;
        setZoomPercent(100);
        setArRotationDeg(0);

        placementStageRef.current = "idle";
        setPlacementStage("idle");
        setIsInAR(false);
        setStatusMessage("");
      };

      session.addEventListener("select", handleSelect);
      session.addEventListener("end", handleEnd);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to start AR session.";
      setStatusMessage(msg);
    }
  }, [persistGPSPlacement, plan]);

  const handleExit = useCallback(() => {
    if (xrSessionRef.current) {
      void xrSessionRef.current.end().catch(() => {});
    } else {
      router.push("/dashboard");
    }
  }, [router]);

  const planSummary: PlanSummaryForProgress | undefined = plan
    ? {
        name: blueprintName ?? blueprintId,
        floors: plan.floors,
        floorHeight: plan.floorHeight,
        wallCount: plan.walls.length,
        roomNames: plan.rooms.map((r) => r.name),
      }
    : undefined;

  const runProgressAnalysisWithFrames = useCallback(
    async (frames: CapturedImage[]) => {
      if (frames.length === 0) {
        setProgressLoading(false);
        setProgressError(
          "Live AR camera capture is unavailable on this browser/device. Ensure Chrome WebXR camera-access is supported."
        );
        return;
      }

      setCapturedFrameCount(frames.length);
      setProgressLoadingMsg(
        `Analysing ${frames.length} AR screenshot${frames.length === 1 ? "" : "s"}…`
      );
      setProgressLoading(true);
      setProgressError(null);

      try {
        const res = await fetch("/api/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            images: frames.map((f) => ({
              base64: f.base64,
              mimeType: f.mimeType,
            })),
            planSummary,
          }),
        });

        const data = (await res.json().catch(() => null)) as {
          report?: ProgressReport;
          error?: string;
        } | null;

        if (!res.ok || !data?.report) {
          throw new Error(data?.error || "Site progress analysis failed.");
        }

        setProgressReport(data.report);
      } catch (err) {
        setProgressError(
          err instanceof Error ? err.message : "Site progress analysis failed."
        );
      } finally {
        setProgressLoading(false);
      }
    },
    [planSummary]
  );

  const handleStartProgressAnalysis = useCallback(
    (forceFreshBurst = false) => {
      setProgressModalOpen(true);
      setProgressReport(null);
      setProgressError(null);

      if (!xrSessionRef.current || !xrGlBindingRef.current) {
        setProgressLoading(false);
        setProgressError(
          "Start AR on an Android phone with WebXR camera-access to analyse live site progress."
        );
        return;
      }

      if (!forceFreshBurst && autoFramesRef.current.length >= 3) {
        void runProgressAnalysisWithFrames([...autoFramesRef.current]);
        return;
      }

      // Capture 3 fresh frames automatically (~1.3 s) then analyse immediately
      if (forceFreshBurst) {
        autoFramesRef.current = [];
        setCapturedFrameCount(0);
      }
      const needed = Math.max(1, 3 - autoFramesRef.current.length);
      setProgressLoading(true);
      setProgressLoadingMsg("Capturing 3 AR site screenshots…");
      lastAutoCaptureTimeRef.current = 0;
      pendingBurstTargetRef.current = needed;
      burstCallbackRef.current = (frames) => {
        void runProgressAnalysisWithFrames(frames);
      };
    },
    [runProgressAnalysisWithFrames]
  );

  const handleToggleFloor = (floorIndex: number) => {
    setVisibleFloors((prev) =>
      prev.map((visible, idx) => (idx === floorIndex ? !visible : visible))
    );
  };

  if (!plan) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1420] p-6 font-sans text-sm text-[#EAF2FB]">
        <div className="max-w-md rounded-2xl border border-[#EAF2FB]/15 bg-[#132033] p-6 text-center">
          <h1 className="text-lg font-semibold">Plan not available</h1>
          <p className="mt-2 text-sm text-[#EAF2FB]/70">
            Could not load blueprint &ldquo;{blueprintId}&rdquo;.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0B1420] font-sans text-sm text-[#EAF2FB]">
      {/* Three.js Canvas Mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* DOM Overlay Root (used in both 3D preview and WebXR dom-overlay) */}
      <div
        ref={overlayRef}
        className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 md:p-5"
        style={{
          paddingTop: isInAR
            ? "max(2.5rem, env(safe-area-inset-top, 0px))"
            : "max(0.75rem, env(safe-area-inset-top, 0px))",
        }}
      >
        {/* Top bar */}
        <div className="flex flex-col gap-3">
          <header
            ref={headerRef}
            onPointerDown={(e) => e.stopPropagation()}
            className={`pointer-events-auto flex items-center justify-between gap-2.5 ${
              isInAR ? "flex-nowrap" : "flex-wrap"
            }`}
          >
            {/* Left: Logo + Blueprint Name + Counts */}
            <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#EAF2FB]/15 bg-[#132033]/90 px-3 py-1.5 backdrop-blur-md">
              <Link
                href="/dashboard"
                aria-label="Back to dashboard"
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl bg-white p-1 shadow-sm transition hover:opacity-90"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/favicon.png"
                  alt="PURP"
                  className="h-12 w-12 rounded-lg object-contain"
                />
              </Link>

              <span className="h-5 w-px bg-[#EAF2FB]/15" aria-hidden="true" />

              <div className="min-w-0 pr-1">
                <h1 className="truncate text-base font-semibold leading-snug text-[#EAF2FB]">
                  {blueprintName ?? blueprintId}
                </h1>
                <p className="text-sm text-[#EAF2FB]/70">
                  {floorCount} {floorCount === 1 ? "floor" : "floors"} ·{" "}
                  {roomCount} {roomCount === 1 ? "room" : "rooms"}
                  {savedPlacement ? " · GPS saved" : ""}
                </p>
              </div>
            </div>

            {/* Right: Analyse with Gemini (48px, in AR), Reset view + Start AR / Android notice */}
            <div className="flex flex-wrap items-center gap-2.5">
              {isInAR ? (
                <button
                  type="button"
                  onClick={() => handleStartProgressAnalysis(false)}
                  disabled={progressLoading}
                  aria-label="Analyse site progress"
                  title="Analyse site progress"
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#EAF2FB]/25 bg-[#132033]/92 shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-[#1b2d47] disabled:opacity-60"
                >
                  {progressLoading ? (
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#EAF2FB]/30 border-t-[#EF9F27]" />
                  ) : hasGeminiBrandIcon ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src="/brand/gemini.svg"
                      alt="Analyse site progress"
                      className="h-7 w-7 object-contain"
                    />
                  ) : (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 32 32"
                      className="h-7 w-7"
                      fill="none"
                    >
                      <defs>
                        <radialGradient id="sparkleTop" cx="50%" cy="10%" r="70%">
                          <stop offset="0%" stopColor="#FF4B4B" />
                          <stop offset="100%" stopColor="#FF4B4B" stopOpacity="0" />
                        </radialGradient>
                        <radialGradient id="sparkleLeft" cx="10%" cy="50%" r="70%">
                          <stop offset="0%" stopColor="#FFB800" />
                          <stop offset="100%" stopColor="#FFB800" stopOpacity="0" />
                        </radialGradient>
                        <radialGradient id="sparkleBottom" cx="50%" cy="90%" r="70%">
                          <stop offset="0%" stopColor="#1ED760" />
                          <stop offset="100%" stopColor="#1ED760" stopOpacity="0" />
                        </radialGradient>
                        <radialGradient id="sparkleRight" cx="90%" cy="50%" r="75%">
                          <stop offset="0%" stopColor="#2F80FF" />
                          <stop offset="100%" stopColor="#2F80FF" stopOpacity="0" />
                        </radialGradient>
                      </defs>
                      <path
                        d="M16 2C16.9 10.2 21.8 15.1 30 16C21.8 16.9 16.9 21.8 16 30C15.1 21.8 10.2 16.9 2 16C10.2 15.1 15.1 10.2 16 2Z"
                        fill="#3B82F6"
                      />
                      <path
                        d="M16 2C16.9 10.2 21.8 15.1 30 16C21.8 16.9 16.9 21.8 16 30C15.1 21.8 10.2 16.9 2 16C10.2 15.1 15.1 10.2 16 2Z"
                        fill="url(#sparkleTop)"
                      />
                      <path
                        d="M16 2C16.9 10.2 21.8 15.1 30 16C21.8 16.9 16.9 21.8 16 30C15.1 21.8 10.2 16.9 2 16C10.2 15.1 15.1 10.2 16 2Z"
                        fill="url(#sparkleLeft)"
                      />
                      <path
                        d="M16 2C16.9 10.2 21.8 15.1 30 16C21.8 16.9 16.9 21.8 16 30C15.1 21.8 10.2 16.9 2 16C10.2 15.1 15.1 10.2 16 2Z"
                        fill="url(#sparkleBottom)"
                      />
                      <path
                        d="M16 2C16.9 10.2 21.8 15.1 30 16C21.8 16.9 16.9 21.8 16 30C15.1 21.8 10.2 16.9 2 16C10.2 15.1 15.1 10.2 16 2Z"
                        fill="url(#sparkleRight)"
                      />
                    </svg>
                  )}
                </button>
              ) : null}

              {!isInAR ? (
                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#EAF2FB]/20 bg-[#132033]/90 px-4 text-sm font-medium text-[#EAF2FB] backdrop-blur-md transition hover:bg-[#1b2d47]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    className="h-4 w-4"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 12a8 8 0 0113.66-5.66L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.66 5.66L4 15.5M4 20v-4.5h4.5"
                    />
                  </svg>
                  <span>Reset view</span>
                </button>
              ) : null}

              {arSupported && !isInAR ? (
                <button
                  type="button"
                  onClick={() => void startAR()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#EF9F27] px-5 text-sm font-semibold text-[#0B1420] shadow-lg transition hover:brightness-105"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-4 w-4"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2"
                    />
                    <circle cx="12" cy="12" r="2.5" />
                  </svg>
                  <span>Start AR</span>
                </button>
              ) : !isInAR ? (
                <div className="inline-flex min-h-[44px] items-center rounded-full border border-[#EAF2FB]/15 bg-[#132033]/90 px-4 text-sm text-[#EAF2FB]/80 backdrop-blur-md">
                  Open on an Android phone to view in AR
                </div>
              ) : null}
            </div>
          </header>

          {/* Walk-in & tracking banners */}
          <div className="flex flex-col items-start gap-2">
            {mode === "walkin" ? (
              <div className="pointer-events-auto inline-flex items-center rounded-xl border border-[#378ADD]/40 bg-[#132033]/90 px-3.5 py-2 text-sm font-medium text-[#EAF2FB] backdrop-blur-md">
                Floor {selectedFloor + 1} shown at ground level
              </div>
            ) : null}
            {isInAR && trackingLost ? (
              <div className="pointer-events-auto inline-flex items-center rounded-xl border border-[#EF9F27]/45 bg-[#132033]/90 px-3.5 py-2 text-sm font-medium text-[#EF9F27] backdrop-blur-md">
                Move phone slowly over the floor to lock tracking
              </div>
            ) : null}
          </div>
        </div>

        {/* Bottom controls */}
        <div className="flex justify-center">
          <ARControls
            floors={floorCount}
            mode={mode}
            selectedFloor={selectedFloor}
            visibleFloors={visibleFloors}
            showInterior={showInterior}
            showLabels={showLabels}
            zoomPercent={zoomPercent}
            arRotationDeg={arRotationDeg}
            isInAR={isInAR}
            isPositioning={placementStage !== "placed"}
            onModeChange={setMode}
            onSelectFloor={setSelectedFloor}
            onToggleFloor={handleToggleFloor}
            onToggleInterior={() => setShowInterior((v) => !v)}
            onToggleLabels={() => setShowLabels((v) => !v)}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onARRotationChange={handleARRotationChange}
            onNudge={handleNudge}
            onPlace={handlePlaceConfirm}
            onReset={handleReposition}
            onExit={handleExit}
          />
        </div>
        {/* Site Progress Analysis report sheet inside dom-overlay */}
        <SiteProgressModal
          open={progressModalOpen}
          loading={progressLoading}
          loadingMessage={progressLoadingMsg}
          error={progressError}
          report={progressReport}
          frameCount={capturedFrameCount}
          onClose={() => setProgressModalOpen(false)}
          onReanalyze={() => handleStartProgressAnalysis(true)}
        />
      </div>
    </div>
  );
}
