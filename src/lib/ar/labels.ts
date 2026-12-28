import * as THREE from "three";
import { AR_THEME } from "@/lib/ar/theme";

const SPRITE_PIXEL_SCALE = 3;

export function createTextSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const fontSize = 14 * SPRITE_PIXEL_SCALE;
  const padX = 12 * SPRITE_PIXEL_SCALE;
  const pillHeight = AR_THEME.label.targetPillHeightPx * SPRITE_PIXEL_SCALE;
  const radius = 8 * SPRITE_PIXEL_SCALE;
  const font = `500 ${fontSize}px ${AR_THEME.label.fontFamily}`;

  let width = 180 * SPRITE_PIXEL_SCALE;
  const height = pillHeight;

  if (ctx) {
    ctx.font = font;
    const metrics = ctx.measureText(text);
    width = Math.max(64 * SPRITE_PIXEL_SCALE, Math.ceil(metrics.width + padX * 2));
    canvas.width = width;
    canvas.height = height;

    // Redraw after resizing canvas
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const inset = SPRITE_PIXEL_SCALE;
    ctx.beginPath();
    ctx.moveTo(radius + inset, inset);
    ctx.lineTo(width - radius - inset, inset);
    ctx.quadraticCurveTo(width - inset, inset, width - inset, radius + inset);
    ctx.lineTo(width - inset, height - radius - inset);
    ctx.quadraticCurveTo(width - inset, height - inset, width - radius - inset, height - inset);
    ctx.lineTo(radius + inset, height - inset);
    ctx.quadraticCurveTo(inset, height - inset, inset, height - radius - inset);
    ctx.lineTo(inset, radius + inset);
    ctx.quadraticCurveTo(inset, inset, radius + inset, inset);
    ctx.closePath();

    ctx.fillStyle = AR_THEME.label.backgroundColor;
    ctx.fill();

    ctx.lineWidth = SPRITE_PIXEL_SCALE;
    ctx.strokeStyle = AR_THEME.label.borderColor;
    ctx.stroke();

    ctx.fillStyle = AR_THEME.label.textColor;
    ctx.fillText(text, width / 2, height / 2 + SPRITE_PIXEL_SCALE * 0.5);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    sizeAttenuation: false,
    depthTest: false,
    depthWrite: false,
  });

  const aspect = width / height;
  const sprite = new THREE.Sprite(material);
  sprite.userData.labelAspect = aspect;
  sprite.scale.set(0.032 * aspect, 0.032, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Keeps constant-screen-size room label sprites at ~14 px text across viewport heights.
 */
export function updateConstantScreenLabels(
  root: THREE.Object3D,
  camera: THREE.PerspectiveCamera,
  viewportHeightPx: number
): void {
  const safeHeight = Math.max(viewportHeightPx, 360);
  const frustumHeightAtUnit = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const scaleY = (AR_THEME.label.targetPillHeightPx / safeHeight) * frustumHeightAtUnit;

  root.traverse((obj) => {
    if (obj instanceof THREE.Sprite && typeof obj.userData.labelAspect === "number") {
      obj.scale.set(scaleY * obj.userData.labelAspect, scaleY, 1);
    }
  });
}
