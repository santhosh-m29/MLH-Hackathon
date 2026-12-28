export const AR_THEME = {
  exterior: {
    color: 0x378add,
    fillOpacity: 0.22,
    walkInFillOpacity: 0.08,
    edgeOpacity: 1.0,
  },
  interior: {
    color: 0x5dcaa5,
    fillOpacity: 0.18,
    edgeOpacity: 1.0,
  },
  built: {
    color: 0x878787,
    fillOpacity: 0.12,
    edgeOpacity: 1.0,
  },
  door: {
    frameColor: 0xef9f27,
    swingSegments: 24,
  },
  window: {
    frameColor: 0xffffff,
    paneColor: 0xffffff,
    paneOpacity: 0.1,
  },
  slab: {
    color: 0x378add,
    builtColor: 0x878787,
    fillOpacity: 0.06,
    edgeOpacity: 0.75,
  },
  marker: {
    color: 0xef9f27,
    reticleInnerRadius: 0.08,
    reticleOuterRadius: 0.12,
    pointRadius: 0.06,
  },
  label: {
    textColor: "#ffffff",
    backgroundColor: "rgba(15, 23, 42, 0.82)",
    borderColor: "rgba(255, 255, 255, 0.28)",
    font: "600 32px system-ui, -apple-system, sans-serif",
    scalePerPixel: 0.0022,
  },
  viewport: {
    previewBackground: 0x0b1220,
    gridColorCenter: 0x334155,
    gridColorLines: 0x1e293b,
  },
} as const;
