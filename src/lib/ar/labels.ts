import * as THREE from "three";
import { AR_THEME } from "@/lib/ar/theme";

const _camWorldPos = new THREE.Vector3();

function nextPowerOfTwo(n: number): number {
  let p = 64;
  while (p < n && p < 1024) p *= 2;
  return p;
}

export function createTextSprite(text: string): THREE.Object3D {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const fontSize = 28;
  const padX = 24;
  const height = 64;
  const radius = 16;
  const font = `600 ${fontSize}px ${AR_THEME.label.fontFamily}`;

  let contentWidth = 192;
  if (ctx) {
    ctx.font = font;
    contentWidth = Math.max(96, Math.ceil(ctx.measureText(text).width + padX * 2));
  }

  // Power-of-two dimensions prevent WebGL texture stride/shear bugs on mobile GPUs
  const width = nextPowerOfTwo(contentWidth);
  canvas.width = width;
  canvas.height = height;

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const pillW = Math.min(width - 4, contentWidth);
    const left = (width - pillW) / 2;
    const top = 4;
    const pillH = height - 8;

    ctx.beginPath();
    ctx.moveTo(left + radius, top);
    ctx.lineTo(left + pillW - radius, top);
    ctx.quadraticCurveTo(left + pillW, top, left + pillW, top + radius);
    ctx.lineTo(left + pillW, top + pillH - radius);
    ctx.quadraticCurveTo(left + pillW, top + pillH, left + pillW - radius, top + pillH);
    ctx.lineTo(left + radius, top + pillH);
    ctx.quadraticCurveTo(left, top + pillH, left, top + pillH - radius);
    ctx.lineTo(left, top + radius);
    ctx.quadraticCurveTo(left, top, left + radius, top);
    ctx.closePath();

    ctx.fillStyle = AR_THEME.label.backgroundColor;
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = AR_THEME.label.borderColor;
    ctx.stroke();

    ctx.fillStyle = AR_THEME.label.textColor;
    ctx.fillText(text, width / 2, height / 2 + 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const worldHeight = 0.34;
  const worldWidth = worldHeight * (width / height);
  const geometry = new THREE.PlaneGeometry(worldWidth, worldHeight);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    depthTest: true,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 10;
  // Face the active camera cleanly in world space without Sprite shader distortion
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    camera.getWorldPosition(_camWorldPos);
    mesh.lookAt(_camWorldPos);
  };
  return mesh;
}

/**
 * No-op kept for API compatibility.
 */
export function updateConstantScreenLabels(
  _root: THREE.Object3D,
  _camera: THREE.PerspectiveCamera,
  _viewportHeightPx: number
): void {
  // World-space plane labels scale naturally without stretching or dragging.
}
