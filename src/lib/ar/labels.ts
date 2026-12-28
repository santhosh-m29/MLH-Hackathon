import * as THREE from "three";
import { AR_THEME } from "@/lib/ar/theme";

function nextPowerOfTwo(n: number): number {
  let p = 64;
  while (p < n && p < 1024) p *= 2;
  return p;
}

export function createTextSprite(text: string): THREE.Sprite {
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

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    sizeAttenuation: true,
    depthTest: false,
    depthWrite: false,
  });

  const aspect = width / height;
  const worldHeight = 0.34;
  const sprite = new THREE.Sprite(material);
  sprite.userData.labelAspect = aspect;
  sprite.scale.set(worldHeight * aspect, worldHeight, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * No-op kept for API compatibility; world-space sprites scale naturally without
 * portrait-aspect stretching or mobile GPU distortion.
 */
export function updateConstantScreenLabels(
  _root: THREE.Object3D,
  _camera: THREE.PerspectiveCamera,
  _viewportHeightPx: number
): void {
  // World-space sizing (0.34 m tall) keeps labels crisp and properly proportioned.
}
