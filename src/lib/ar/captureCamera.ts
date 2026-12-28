export interface CapturedImage {
  dataUrl: string;
  base64: string;
  mimeType: "image/jpeg";
  width: number;
  height: number;
}

const DEFAULT_MAX_SIDE = 1600;
const JPEG_QUALITY = 0.82;

const VS_SOURCE = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FS_SOURCE = `
precision mediump float;
uniform sampler2D u_tex;
varying vec2 v_uv;
void main() {
  gl_FragColor = texture2D(u_tex, v_uv);
}
`;

interface BlitResources {
  program: WebGLProgram;
  vbo: WebGLBuffer;
  posLoc: number;
  texLoc: WebGLUniformLocation | null;
}

const blitCache = new WeakMap<
  WebGLRenderingContext | WebGL2RenderingContext,
  BlitResources
>();

function getBlitResources(
  gl: WebGLRenderingContext | WebGL2RenderingContext
): BlitResources | null {
  const cached = blitCache.get(gl);
  if (cached) return cached;

  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  gl.shaderSource(vs, VS_SOURCE);
  gl.compileShader(vs);
  if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  gl.shaderSource(fs, FS_SOURCE);
  gl.compileShader(fs);
  if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vbo = gl.createBuffer();
  if (!vbo) {
    gl.deleteProgram(program);
    return null;
  }

  const prevArrayBuf = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );
  gl.bindBuffer(gl.ARRAY_BUFFER, prevArrayBuf);

  const res: BlitResources = {
    program,
    vbo,
    posLoc: gl.getAttribLocation(program, "a_pos"),
    texLoc: gl.getUniformLocation(program, "u_tex"),
  };
  blitCache.set(gl, res);
  return res;
}

/**
 * Captures the raw physical camera frame from WebXR camera-access (without the
 * virtual 3D model) by sampling the opaque WebXR camera texture through a
 * fragment shader into a standard RGBA framebuffer, resized to <= 1600 px.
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
      const candidate = (
        view as XRView & { camera?: { width: number; height: number } }
      ).camera;
      if (candidate && candidate.width > 0 && candidate.height > 0) {
        cameraObj = candidate;
        break;
      }
    }
    if (!cameraObj) return null;

    const cameraTexture = binding.getCameraImage(cameraObj);
    if (!cameraTexture) return null;

    const blit = getBlitResources(gl);
    if (!blit || blit.posLoc < 0) return null;

    // Resize directly on GPU so longest side <= maxSide
    const srcW = cameraObj.width;
    const srcH = cameraObj.height;
    const longest = Math.max(srcW, srcH);
    const scale = longest > maxSide ? maxSide / longest : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    // Save GL state to leave Three.js WebXR rendering untouched
    const prevFb = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevProg = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    const prevViewport = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const prevActiveTex = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    const prevArrayBuf = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    const prevBlend = gl.isEnabled(gl.BLEND);
    const prevDepth = gl.isEnabled(gl.DEPTH_TEST);
    const prevCull = gl.isEnabled(gl.CULL_FACE);
    const prevScissor = gl.isEnabled(gl.SCISSOR_TEST);

    gl.activeTexture(gl.TEXTURE0);
    const prevTex0 = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;

    const targetTex = gl.createTexture();
    const fb = gl.createFramebuffer();
    if (!targetTex || !fb) {
      if (targetTex) gl.deleteTexture(targetTex);
      if (fb) gl.deleteFramebuffer(fb);
      return null;
    }

    const pixels = new Uint8Array(targetW * targetH * 4);
    try {
      gl.bindTexture(gl.TEXTURE_2D, targetTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        targetW,
        targetH,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );

      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        targetTex,
        0
      );

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        return null;
      }

      gl.viewport(0, 0, targetW, targetH);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);

      gl.useProgram(blit.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, blit.vbo);
      gl.enableVertexAttribArray(blit.posLoc);
      gl.vertexAttribPointer(blit.posLoc, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cameraTexture);
      if (blit.texLoc) gl.uniform1i(blit.texLoc, 0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.readPixels(0, 0, targetW, targetH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFb);
      gl.useProgram(prevProg);
      gl.viewport(
        prevViewport[0],
        prevViewport[1],
        prevViewport[2],
        prevViewport[3]
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, prevTex0);
      gl.activeTexture(prevActiveTex);
      gl.bindBuffer(gl.ARRAY_BUFFER, prevArrayBuf);
      if (prevBlend) gl.enable(gl.BLEND);
      if (prevDepth) gl.enable(gl.DEPTH_TEST);
      if (prevCull) gl.enable(gl.CULL_FACE);
      if (prevScissor) gl.enable(gl.SCISSOR_TEST);
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(targetTex);
    }

    // Flip vertically from WebGL bottom-left origin to 2D canvas top-left origin
    const outCanvas = document.createElement("canvas");
    outCanvas.width = targetW;
    outCanvas.height = targetH;
    const ctx = outCanvas.getContext("2d");
    if (!ctx) return null;

    const imageData = ctx.createImageData(targetW, targetH);
    const rowBytes = targetW * 4;
    for (let y = 0; y < targetH; y++) {
      const srcOffset = (targetH - 1 - y) * rowBytes;
      const dstOffset = y * rowBytes;
      imageData.data.set(
        pixels.subarray(srcOffset, srcOffset + rowBytes),
        dstOffset
      );
    }
    ctx.putImageData(imageData, 0, 0);

    const dataUrl = outCanvas.toDataURL("image/jpeg", JPEG_QUALITY);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
    return {
      dataUrl,
      base64,
      mimeType: "image/jpeg",
      width: targetW,
      height: targetH,
    };
  } catch {
    return null;
  }
}
