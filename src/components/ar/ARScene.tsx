"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

export default function ARScene({
  plan,
  blueprintId,
  blueprintName,
}: ARSceneProps) {
  const router = useRouter();
  const mountRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  const floorCount = plan?.floors ?? 1;

  // View state
  const [mode, setMode] = useState<ViewMode>("full");
  const [selectedFloor, setSelectedFloor] = useState<number>(0);
  const [visibleFloors, setVisibleFloors] = useState<boolean[]>(() =>
    Array.from({ length: floorCount }, () => true)
  );
  const [builtFloors, setBuiltFloors] = useState<number>(0);
  const [showInterior, setShowInterior] = useState<boolean>(true);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [rotationDeg, setRotationDeg] = useState<number>(0);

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
  const rotationDegRef = useRef<number>(0);
  const placementStageRef = useRef<PlacementStage>("idle");

  // Keep refs synced with state
  useEffect(() => {
    rotationDegRef.current = rotationDeg;
    if (modelAnchorRef.current) {
      modelAnchorRef.current.rotation.y =
        baseRotationYRef.current + THREE.MathUtils.degToRad(rotationDeg);
    }
  }, [rotationDeg]);

  // Prevent header taps from firing WebXR select
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const prevent = (e: Event) => e.preventDefault();
    el.addEventListener("beforexrselect", prevent);
    return () => el.removeEventListener("beforexrselect", prevent);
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

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.05, 500);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.xr.enabled = true;
    renderer.shadowMap.enabled = false;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Ground grid for 3D preview only (hidden during AR)
    const built = buildModel(plan);
    builtModelRef.current = built;

    const gridSize = Math.max(12, Math.ceil(Math.max(built.bounds.width, built.bounds.depth) * 2));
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

    // Frame camera nicely on the plan in 3D preview
    const cx = built.bounds.minX + built.bounds.width / 2;
    const cz = -(built.bounds.minY + built.bounds.depth / 2);
    const span = Math.max(built.bounds.width, built.bounds.depth, built.bounds.totalHeight, 4);
    camera.position.set(cx + span * 0.9, span * 0.85, cz + span * 1.15);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.target.set(cx, built.bounds.totalHeight * 0.35, cz);
    orbit.update();
    controlsRef.current = orbit;

    applyViewState(built, {
      mode,
      selectedFloor,
      visibleFloors,
      builtFloors,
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
    };
    window.addEventListener("resize", onResize);

    // Animation loop (handles both 3D preview and WebXR AR)
    renderer.setAnimationLoop((_time, frame?: XRFrame) => {
      if (renderer.xr.isPresenting && frame) {
        const refSpace = renderer.xr.getReferenceSpace();
        if (refSpace) {
          // Update anchor pose if an XRAnchor was created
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

          // Hit test reticle when placing tap 1 or tap 2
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
      builtFloors,
      showInterior,
      showLabels,
    });
  }, [mode, selectedFloor, visibleFloors, builtFloors, showInterior, showLabels]);

  const resetPlacement = useCallback(() => {
    point1Ref.current = null;
    baseRotationYRef.current = 0;
    setRotationDeg(0);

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
      setStatusMessage("Tap 1 on the ground to set origin (0, 0).");
    } else if (modelAnchorRef.current) {
      modelAnchorRef.current.position.set(0, 0, 0);
      modelAnchorRef.current.rotation.set(0, 0, 0);
      modelAnchorRef.current.visible = true;
    }
  }, []);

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

      // Switch to transparent passthrough for AR
      scene.background = null;
      renderer.setClearAlpha(0);
      if (gridRef.current) gridRef.current.visible = false;
      if (controlsRef.current) controlsRef.current.enabled = false;

      // Hide model until two points are tapped
      modelAnchor.visible = false;
      point1Ref.current = null;
      baseRotationYRef.current = 0;
      setRotationDeg(0);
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
      setStatusMessage("Move phone to find ground, then tap 1 for origin (0, 0).");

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
            `Tap 2 along the +X wall direction (at least ${MIN_ALIGNMENT_DISTANCE_M} m away).`
          );

          // Optional XRAnchor at origin point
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
              `Points must be at least ${MIN_ALIGNMENT_DISTANCE_M} m apart. Tap 2 further away.`
            );
            return;
          }

          if (marker2Ref.current) {
            marker2Ref.current.position.set(hitPos.x, hitPos.y + 0.005, hitPos.z);
            marker2Ref.current.visible = true;
          }

          baseRotationYRef.current = alignment.rotationY;
          modelAnchor.position.copy(alignment.position);
          modelAnchor.rotation.set(
            0,
            alignment.rotationY + THREE.MathUtils.degToRad(rotationDegRef.current),
            0
          );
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

        // Restore 3D preview state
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
          modelAnchorRef.current.rotation.set(
            0,
            THREE.MathUtils.degToRad(rotationDegRef.current),
            0
          );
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
      const msg = err instanceof Error ? err.message : "Failed to start AR session.";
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
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-6 text-white">
        <div className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6 text-center">
          <h1 className="text-lg font-semibold">Plan Not Available</h1>
          <p className="mt-2 text-sm text-slate-300">
            Could not load blueprint &ldquo;{blueprintId}&rdquo;.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Three.js Canvas Mount */}
      <div ref={mountRef} className="h-full w-full" />

      {/* DOM Overlay Root (used in both 3D preview and WebXR dom-overlay) */}
      <div
        ref={overlayRef}
        className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3"
      >
        {/* Top bar */}
        <div
          ref={headerRef}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex flex-wrap items-start justify-between gap-2"
        >
          <div className="rounded-lg border border-white/15 bg-slate-950/80 px-3 py-2 text-xs text-white backdrop-blur-md">
            <div className="font-semibold">
              {blueprintName ?? `Blueprint: ${blueprintId}`}
            </div>
            <div className="text-slate-300">
              {plan.walls.length} walls · {plan.openings.length} openings ·{" "}
              {plan.floors} floor{plan.floors > 1 ? "s" : ""} ({plan.floorHeight} m)
            </div>
            {!isInAR && !arSupported && (
              <div className="mt-1 text-amber-300">
                3D Preview (WebXR AR requires Chrome on ARCore Android)
              </div>
            )}
            {statusMessage && (
              <div className="mt-1 font-medium text-amber-300">
                {statusMessage}
              </div>
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            {arSupported && !isInAR && (
              <button
                type="button"
                onClick={() => void startAR()}
                className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow hover:bg-amber-300"
              >
                Start AR
              </button>
            )}

            {mode === "walkin" && (
              <div className="rounded-lg border border-sky-400/40 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-sky-200 backdrop-blur-md">
                Floor {selectedFloor + 1} shown at ground level
              </div>
            )}

            {isInAR && placementStage !== "placed" && (
              <div className="rounded-lg border border-amber-400/40 bg-slate-950/85 px-3 py-1.5 text-xs font-medium text-amber-200 backdrop-blur-md">
                {placementStage === "tap1"
                  ? "Step 1/2: Tap ground for (0, 0)"
                  : "Step 2/2: Tap ground for +X axis"}
              </div>
            )}
          </div>
        </div>

        {/* Bottom controls */}
        <div className="flex justify-center">
          <ARControls
            floors={floorCount}
            mode={mode}
            selectedFloor={selectedFloor}
            visibleFloors={visibleFloors}
            builtFloors={builtFloors}
            showInterior={showInterior}
            showLabels={showLabels}
            rotationDeg={rotationDeg}
            isInAR={isInAR}
            onModeChange={setMode}
            onSelectFloor={setSelectedFloor}
            onToggleFloor={handleToggleFloor}
            onBuiltFloorsChange={setBuiltFloors}
            onToggleInterior={() => setShowInterior((v) => !v)}
            onToggleLabels={() => setShowLabels((v) => !v)}
            onRotationChange={setRotationDeg}
            onReset={resetPlacement}
            onExit={handleExit}
          />
        </div>
      </div>
    </div>
  );
}
