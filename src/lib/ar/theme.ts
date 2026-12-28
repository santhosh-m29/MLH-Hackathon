export const AR_THEME = {
  ui: {
    background: "#0B1420",
    panel: "#132033",
    panelBorder: "rgba(234, 242, 251, 0.14)",
    text: "#EAF2FB",
    mutedText: "rgba(234, 242, 251, 0.68)",
    exteriorHex: "#378ADD",
    interiorHex: "#5DCAA5",
    accentHex: "#EF9F27",
    windowHex: "#FFFFFF",
    builtHex: "#878787",
  },
  exterior: {
    color: 0x378add,
    fillOpacity: 0.48,
    walkInFillOpacity: 0.28,
    edgeOpacity: 1.0,
  },
  interior: {
    color: 0x5dcaa5,
    fillOpacity: 0.42,
    edgeOpacity: 1.0,
  },
  built: {
    color: 0x878787,
    fillOpacity: 0.38,
    edgeOpacity: 1.0,
  },
  door: {
    frameColor: 0xef9f27,
    swingSegments: 24,
  },
  window: {
    frameColor: 0xffffff,
    paneColor: 0xffffff,
    paneOpacity: 0.22,
  },
  slab: {
    color: 0x378add,
    builtColor: 0x878787,
    fillOpacity: 0.18,
    edgeOpacity: 0.65,
  },
  marker: {
    color: 0xef9f27,
    reticleInnerRadius: 0.08,
    reticleOuterRadius: 0.12,
    pointRadius: 0.06,
  },
  label: {
    textColor: "#EAF2FB",
    backgroundColor: "rgba(19, 32, 51, 0.90)",
    borderColor: "rgba(234, 242, 251, 0.22)",
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    targetPillHeightPx: 28,
  },
  viewport: {
    previewBackground: 0x0b1420,
    gridColorCenter: 0x1d314d,
    gridColorLines: 0x132236,
  },
} as const;
