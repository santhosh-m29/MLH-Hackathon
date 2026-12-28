export interface CapturedImage {
  dataUrl: string;
  base64: string;
  mimeType: "image/jpeg";
  width: number;
  height: number;
}

const DEFAULT_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.85;

function resizeCanvasToJpeg(
  sourceCanvas: HTMLCanvasElement,
  maxSide = DEFAULT_MAX_SIDE
): CapturedImage {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const longest = Math.max(srcW, srcH);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create 2D canvas context.");
  }
  ctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);

  const dataUrl = outCanvas.toDataURL("image/jpeg", JPEG_QUALITY);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
  return {
    dataUrl,
    base64,
    mimeType: "image/jpeg",
    width: targetW,
    height: targetH,
  };
}

/**
 * Captures the raw physical camera frame from WebXR camera-access (without the
 * virtual 3D model), resizes the longest side to <= 1600 px, and restores GL state.
 */
export function captureWebXRCameraFrame(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  glBinding: unknown,
  frame: XRFrame,
  refSpace: XRReferenceSpace,
  maxSide = DEFAULT_MAX_SIDE
): CapturedImage | null {
  try {
    const binding = glBinding as {
      getCameraImage?: (camera: unknown) => WebGLTexture | null;
    } | null;
    if (!binding || typeof binding.getCameraImage !== "function") {
      return null;
    }

    const viewerPose = frame.getViewerPose(refSpace);
    if (!viewerPose) return null;

    let cameraObj: { width: number; height: number } | null = null;
    for (const view of viewerPose.views) {
      const candidate = (view as XRView & { camera?: { width: number; height: number } }).camera;
      if (candidate && candidate.width > 0 && candidate.height > 0) {
        cameraObj = candidate;
        break;
      }
    }
    if (!cameraObj) return null;

    const texture = binding.getCameraImage(cameraObj);
    if (!texture) return null;

    const width = cameraObj.width;
    const height = cameraObj.height;

    const prevFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const fb = gl.createFramebuffer();
    if (!fb) return null;

    const pixels = new Uint8Array(width * height * 4);
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        texture,
        0
      );

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        return null;
      }

      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFramebuffer);
      gl.deleteFramebuffer(fb);
    }

    // Flip vertically from WebGL bottom-left origin to 2D canvas top-left origin
    const rawCanvas = document.createElement("canvas");
    rawCanvas.width = width;
    rawCanvas.height = height;
    const ctx = rawCanvas.getContext("2d");
    if (!ctx) return null;

    const imageData = ctx.createImageData(width, height);
    const rowBytes = width * 4;
    for (let y = 0; y < height; y++) {
      const srcOffset = (height - 1 - y) * rowBytes;
      const dstOffset = y * rowBytes;
      imageData.data.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
    }
    ctx.putImageData(imageData, 0, 0);

    return resizeCanvasToJpeg(rawCanvas, maxSide);
  } catch {
    return null;
  }
}

/**
 * Resizes an uploaded site photo File so its longest side is <= 1600 px.
 * Does not persist or upload the file anywhere.
 */
export function resizeImageFileToJpeg(
  file: File,
  maxSide = DEFAULT_MAX_SIDE
): Promise<CapturedImage> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const longest = Math.max(srcW, srcH);
        const scale = longest > maxSide ? maxSide / longest : 1;
        const targetW = Math.max(1, Math.round(srcW * scale));
        const targetH = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not create 2D canvas context."));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
        resolve({
          dataUrl,
          base64,
          mimeType: "image/jpeg",
          width: targetW,
          height: targetH,
        });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read the selected image."));
    };
    img.src = objectUrl;
  });
}
