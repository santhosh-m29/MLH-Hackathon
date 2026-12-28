import * as THREE from "three";
import { AR_THEME } from "@/lib/ar/theme";

export function createTextSprite(text: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  const padX = 24;
  const padY = 14;
  const radius = 16;

  let width = 256;
  let height = 64;

  if (ctx) {
    ctx.font = AR_THEME.label.font;
    const metrics = ctx.measureText(text);
    width = Math.max(96, Math.ceil(metrics.width + padX * 2));
    height = 60;
    canvas.width = width;
    canvas.height = height;

    // Redraw after resizing canvas
    ctx.font = AR_THEME.label.font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Rounded background
    ctx.beginPath();
    ctx.moveTo(radius, 2);
    ctx.lineTo(width - radius, 2);
    ctx.quadraticCurveTo(width - 2, 2, width - 2, radius);
    ctx.lineTo(width - 2, height - radius);
    ctx.quadraticCurveTo(width - 2, height - 2, width - radius, height - 2);
    ctx.lineTo(radius, height - 2);
    ctx.quadraticCurveTo(2, height - 2, 2, height - radius);
    ctx.lineTo(2, radius);
    ctx.quadraticCurveTo(2, 2, radius, 2);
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
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.scale.set(
    width * AR_THEME.label.scalePerPixel,
    height * AR_THEME.label.scalePerPixel,
    1
  );
  sprite.renderOrder = 10;
  return sprite;
}
