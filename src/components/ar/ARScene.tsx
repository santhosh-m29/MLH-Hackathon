"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Plan } from "@/types/plan";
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
  alignTwoPoints,
  MIN_ALIGNMENT_DISTANCE_M,
} from "@/lib/ar/alignTwoPoints";
import ARControls from "@/components/ar/ARControls";

interface ARSceneProps {
  plan: Plan | null;
  blueprintId: string;
  blueprintName?: string;
}

type PlacementStage = "idle" | "tap1" | "tap2" | "placed";

const LEGEND_ITEMS = [
  { label: "Exterior", color: AR_THEME.ui.exteriorHex },
  { label: "Interior", color: AR_THEME.ui.interiorHex },
  { label: "Door", color: AR_THEME.ui.accentHex },
  { label: "Window", color: AR_THEME.ui.windowHex },
] as const;

function createReticle(): THREE.Mesh {
  const geo = new THREE.RingGeometry(
    AR_THEME.marker.reticleInnerRadius,
    AR_THEME.marker.reticleOuterRadius,
    32
  );
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: AR_THEME.marker.color,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  return mesh;
}

function createTapMarker(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(AR_THEME.marker.pointRadius, 24);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: AR_THEME.marker.color,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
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

  // Bounding sphere radius so the model fills ~70% of the viewport
  const radius = Math.max(
    Math.hypot(width / 2, depth / 2, totalHeight / 2),
    2.5
  );
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const limitingFov = Math.min(vFov, hFov);
  const distance = (radius / Math.sin(limitingFov / 2)) / 0.72;

  // Clean 3/4 isometric viewing angle matching target design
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
}: ARSceneProps) {
  const router = useRouter();
  const mountRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);

  const floorCount = plan?.floors ?? 1;
  const roomCount = plan?.rooms.length ?? 0;

  // View state
  const [mode, setMode] = useState<ViewMode>("full");
  const [selectedFloor, setSelectedFloor] = useState<number>(0);
  const [visibleFloors, setVisibleFloors] = useState<boolean[]>(() =>
    Array.from({ length: floorCount }, () => true)
  );
  const [showInterior, setShowInterior] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [mobileLegendOpen, setMobileLegendOpen] = useState<boolean>(false);

  // AR state
  const [arSupported, setArSupported] = useState<boolean>(false);
  const [isInAR, setIsInAR] = useState<boolean>(false);
  const [placementStage, setPlacementStage] = useState<PlacementStage>("idle");
  const [statusMessage, setStatusMessage] = useState<string>("");

  // Mutable Three.js / WebXR refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const modelAnchorRef = useRef<THREE.Group | null>(null);
  const builtModelRef = useRef<BuiltModel | null>(null);
  const reticleRef = useRef<THREE.Mesh | null>(null);
  const marker1Ref = useRef<THREE.Mesh | null>(null);
  const marker2Ref = useRef<THREE.Mesh | null>(null);

  const xrSessionRef = useRef<XRSession | null>(null);
  const hitTestSourceRef = useRef<XRHitTestSource | null>(null);
  const xrAnchorRef = useRef<XRAnchor | null>(null);
  const lastHitResultRef = useRef<XRHitTestResult | null>(null);

  const point1Ref = useRef<THREE.Vector3 | null>(null);
  const baseRotationYRef = useRef<number>(0);
  const baseCameraDistanceRef = useRef<number>(10);
  const placementStageRef = useRef<PlacementStage>("idle");

  // Prevent header and legend taps from firing WebXR select
  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    const els = [headerRef.current, legendRef.current].filter(
      (el): el is HTMLDivElement => el !== null
    );
    els.forEach((el) => el.addEventListener("beforexrselect", prevent));
    return () => {
      els.forEach((el) => el.removeEventListener("beforexrselect", prevent));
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

    // AR reticle and tap markers
    const reticle = createReticle();
    const marker1 = createTapMarker();
    const marker2 = createTapMarker();
    scene.add(reticle, marker1, marker2);
    reticleRef.current = reticle;
    marker1Ref.current = marker1;
    marker2Ref.current = marker2;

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

    renderer.setAnimationLoop((_time, frame?: XRFrame) => {
      if (renderer.xr.isPresenting && frame) {
        const refSpace = renderer.xr.getReferenceSpace();
        if (refSpace) {
          if (xrAnchorRef.current && placementStageRef.current === "placed") {
            const anchorPose = frame.getPose(
              xrAnchorRef.current.anchorSpace,
              refSpace
            );
            if (anchorPose) {
              const p = anchorPose.transform.position;
              modelAnchor.position.set(p.x, p.y, p.z);
            }
          }

          if (
            hitTestSourceRef.current &&
            (placementStageRef.current === "tap1" ||
              placementStageRef.current === "tap2")
          ) {
            const results = frame.getHitTestResults(hitTestSourceRef.current);
            if (results.length > 0) {
              const hit = results[0];
              const pose = hit.getPose(refSpace);
              if (pose) {
                reticle.visible = true;
                reticle.matrix.fromArray(pose.transform.matrix);
                lastHitResultRef.current = hit;
              }
            } else {
              reticle.visible = false;
              lastHitResultRef.current = null;
            }
          } else {
            reticle.visible = false;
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

      reticle.geometry.dispose();
      (reticle.material as THREE.Material).dispose();
      marker1.geometry.dispose();
      (marker1.material as THREE.Material).dispose();
      marker2.geometry.dispose();
      (marker2.material as THREE.Material).dispose();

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
      reticleRef.current = null;
      marker1Ref.current = null;
      marker2Ref.current = null;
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
    applyCameraZoom(0.8);
  }, [applyCameraZoom]);

  const handleZoomOut = useCallback(() => {
    applyCameraZoom(1.25);
  }, [applyCameraZoom]);

  const handleResetView = useCallback(() => {
    const camera = cameraRef.current;
    const orbit = controlsRef.current;
    const built = builtModelRef.current;
    if (camera && orbit && built && !xrSessionRef.current) {
      if (modelAnchorRef.current) {
        modelAnchorRef.current.rotation.set(0, 0, 0);
      }
      fitCameraToBounds(camera, orbit, built);
      baseCameraDistanceRef.current = camera.position.distanceTo(orbit.target);
      setZoomPercent(100);
    }
  }, []);

  const resetPlacement = useCallback(() => {
    point1Ref.current = null;
    baseRotationYRef.current = 0;

    if (xrAnchorRef.current) {
      try {
        xrAnchorRef.current.delete();
      } catch {
        // Ignore if anchor is already deleted
      }
      xrAnchorRef.current = null;
    }

    if (marker1Ref.current) marker1Ref.current.visible = false;
    if (marker2Ref.current) marker2Ref.current.visible = false;

    if (xrSessionRef.current) {
      placementStageRef.current = "tap1";
      setPlacementStage("tap1");
      if (modelAnchorRef.current) {
        modelAnchorRef.current.visible = false;
      }
      setStatusMessage("Tap the ground to set the origin (0, 0).");
    } else {
      handleResetView();
    }
  }, [handleResetView]);

  const startAR = useCallback(async () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const modelAnchor = modelAnchorRef.current;
    if (!plan || !renderer || !scene || !modelAnchor || !navigator.xr) return;

    try {
      const sessionInit: XRSessionInit = {
        requiredFeatures: ["hit-test"],
        optionalFeatures: ["dom-overlay", "anchors"],
      };
      if (overlayRef.current) {
        sessionInit.domOverlay = { root: overlayRef.current };
      }

      const session = await navigator.xr.requestSession(
        "immersive-ar",
        sessionInit
      );
      xrSessionRef.current = session;

      scene.background = null;
      renderer.setClearAlpha(0);
      if (gridRef.current) gridRef.current.visible = false;
      if (controlsRef.current) controlsRef.current.enabled = false;

      modelAnchor.visible = false;
      point1Ref.current = null;
      baseRotationYRef.current = 0;
      if (marker1Ref.current) marker1Ref.current.visible = false;
      if (marker2Ref.current) marker2Ref.current.visible = false;

      renderer.xr.setReferenceSpaceType("local");
      await renderer.xr.setSession(session);

      const viewerSpace = await session.requestReferenceSpace("viewer");
      if (session.requestHitTestSource) {
        hitTestSourceRef.current =
          (await session.requestHitTestSource({ space: viewerSpace })) ?? null;
      }

      placementStageRef.current = "tap1";
      setPlacementStage("tap1");
      setIsInAR(true);
      setStatusMessage("Move phone to detect the ground, then tap to set origin.");

      const handleSelect = () => {
        const reticle = reticleRef.current;
        if (!reticle || !reticle.visible) return;

        const hitPos = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);

        if (placementStageRef.current === "tap1") {
          point1Ref.current = hitPos.clone();
          if (marker1Ref.current) {
            marker1Ref.current.position.set(hitPos.x, hitPos.y + 0.005, hitPos.z);
            marker1Ref.current.visible = true;
          }
          placementStageRef.current = "tap2";
          setPlacementStage("tap2");
          setStatusMessage(
            `Tap a second point along +X (at least ${MIN_ALIGNMENT_DISTANCE_M} m away).`
          );

          const hitResult = lastHitResultRef.current;
          if (hitResult && typeof hitResult.createAnchor === "function") {
            hitResult
              .createAnchor()
              .then((anchor) => {
                xrAnchorRef.current = anchor ?? null;
              })
              .catch(() => {
                // Anchors are optional
              });
          }
        } else if (placementStageRef.current === "tap2" && point1Ref.current) {
          const alignment = alignTwoPoints(point1Ref.current, hitPos);
          if (!alignment) {
            setStatusMessage(
              `Points must be at least ${MIN_ALIGNMENT_DISTANCE_M} m apart. Tap further away.`
            );
            return;
          }

          if (marker2Ref.current) {
            marker2Ref.current.position.set(hitPos.x, hitPos.y + 0.005, hitPos.z);
            marker2Ref.current.visible = true;
          }

          baseRotationYRef.current = alignment.rotationY;
          modelAnchor.position.copy(alignment.position);
          modelAnchor.rotation.set(0, alignment.rotationY, 0);
          modelAnchor.visible = true;

          placementStageRef.current = "placed";
          setPlacementStage("placed");
          setStatusMessage(
            `Placed (${alignment.distance.toFixed(2)} m baseline).`
          );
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
        lastHitResultRef.current = null;
        xrSessionRef.current = null;

        if (sceneRef.current) {
          sceneRef.current.background = new THREE.Color(
            AR_THEME.viewport.previewBackground
          );
        }
        renderer.setClearAlpha(1);
        if (gridRef.current) gridRef.current.visible = true;
        if (controlsRef.current) controlsRef.current.enabled = true;
        if (reticleRef.current) reticleRef.current.visible = false;
        if (marker1Ref.current) marker1Ref.current.visible = false;
        if (marker2Ref.current) marker2Ref.current.visible = false;
        if (modelAnchorRef.current) {
          modelAnchorRef.current.position.set(0, 0, 0);
          modelAnchorRef.current.rotation.set(0, 0, 0);
          modelAnchorRef.current.visible = true;
        }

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
  }, [plan]);

  const handleExit = useCallback(() => {
    if (xrSessionRef.current) {
      void xrSessionRef.current.end().catch(() => {});
    } else {
      router.push("/dashboard");
    }
  }, [router]);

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
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top, 0px))" }}
      >
        {/* Top bar */}
        <div className="flex flex-col gap-3">
          <header
            ref={headerRef}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto flex flex-wrap items-center justify-between gap-3"
          >
            {/* Left: Home + Blueprint Name + Counts */}
            <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[#EAF2FB]/15 bg-[#132033]/90 px-3 py-1.5 backdrop-blur-md">
              <Link
                href="/dashboard"
                aria-label="Back to dashboard"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition hover:bg-white/10 md:min-h-[36px] md:min-w-[36px]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/favicon.png"
                  alt="AR BuildVision"
                  className="h-6 w-6 rounded object-contain"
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
                </p>
              </div>
            </div>

            {/* Right: Reset view + Start AR / Android notice */}
            <div className="flex flex-wrap items-center gap-2.5">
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

          {/* Status banners + Right-side Legend */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-2">
              {mode === "walkin" ? (
                <div className="pointer-events-auto inline-flex items-center rounded-xl border border-[#378ADD]/40 bg-[#132033]/90 px-3.5 py-2 text-sm font-medium text-[#EAF2FB] backdrop-blur-md">
                  Floor {selectedFloor + 1} shown at ground level
                </div>
              ) : null}

              {isInAR && placementStage !== "placed" ? (
                <div className="pointer-events-auto inline-flex items-center rounded-xl border border-[#EF9F27]/45 bg-[#132033]/90 px-3.5 py-2 text-sm font-medium text-[#EF9F27] backdrop-blur-md">
                  {placementStage === "tap1"
                    ? "Step 1 of 2: Tap ground for origin (0, 0)"
                    : "Step 2 of 2: Tap ground for +X direction"}
                </div>
              ) : null}

              {statusMessage ? (
                <div className="pointer-events-auto inline-flex items-center rounded-xl border border-[#EAF2FB]/15 bg-[#132033]/90 px-3.5 py-2 text-sm text-[#EAF2FB]/90 backdrop-blur-md">
                  {statusMessage}
                </div>
              ) : null}
            </div>

            {/* Legend card (collapsible on mobile, always visible on md+) */}
            <div
              ref={legendRef}
              onPointerDown={(e) => e.stopPropagation()}
              className="pointer-events-auto flex flex-col items-end"
            >
              <button
                type="button"
                onClick={() => setMobileLegendOpen((v) => !v)}
                aria-expanded={mobileLegendOpen}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#EAF2FB]/15 bg-[#132033]/90 px-3.5 text-sm font-medium text-[#EAF2FB] backdrop-blur-md md:hidden"
              >
                <span>Legend</span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#378ADD]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#5DCAA5]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF9F27]" />
                </span>
              </button>

              <div
                className={`${
                  mobileLegendOpen ? "mt-2 flex" : "hidden"
                } flex-col gap-2.5 rounded-2xl border border-[#EAF2FB]/15 bg-[#132033]/90 px-4 py-3.5 backdrop-blur-md md:flex`}
              >
                {LEGEND_ITEMS.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-2.5 text-sm text-[#EAF2FB]"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>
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
            isInAR={isInAR}
            onModeChange={setMode}
            onSelectFloor={setSelectedFloor}
            onToggleFloor={handleToggleFloor}
            onToggleInterior={() => setShowInterior((v) => !v)}
            onToggleLabels={() => setShowLabels((v) => !v)}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onReset={resetPlacement}
            onExit={handleExit}
          />
        </div>
      </div>
    </div>
  );
}
