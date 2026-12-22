import * as THREE from 'three';

export interface ProceduralTextureSet {
  wallAlbedo: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  wallEmissive: THREE.CanvasTexture;
  floorAlbedo: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  floorEmissive: THREE.CanvasTexture;
  metalAlbedo: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  metalRoughness: THREE.CanvasTexture;
  brassAlbedo: THREE.CanvasTexture;
  brassBump: THREE.CanvasTexture;
  brassRoughness: THREE.CanvasTexture;
  hazardAlbedo: THREE.CanvasTexture;
  muralAlbedo: THREE.CanvasTexture;
  toyPropAlbedo: THREE.CanvasTexture;
  monitorScreenAlbedo: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  eyeGlowSprite: THREE.CanvasTexture;
  flashlightCookie: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  earthAlbedo: THREE.CanvasTexture;
  starfieldAlbedo: THREE.CanvasTexture;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. 1024x1024 High-Detail Starship Titanium Bulkhead Wall Panels (Albedo + Bump + Roughness + Emissive)
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 1024;
  wallCanvas.height = 1024;
  const wctx = wallCanvas.getContext('2d')!;
  wctx.fillStyle = '#0d1422';
  wctx.fillRect(0, 0, 1024, 1024);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 1024;
  bumpCanvas.height = 1024;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, 1024, 1024);

  const wallRoughCanvas = document.createElement('canvas');
  wallRoughCanvas.width = 1024;
  wallRoughCanvas.height = 1024;
  const wrctx = wallRoughCanvas.getContext('2d')!;
  wrctx.fillStyle = '#a4a4a4';
  wrctx.fillRect(0, 0, 1024, 1024);

  const wallEmissiveCanvas = document.createElement('canvas');
  wallEmissiveCanvas.width = 1024;
  wallEmissiveCanvas.height = 1024;
  const wectx = wallEmissiveCanvas.getContext('2d')!;
  wectx.fillStyle = '#000000';
  wectx.fillRect(0, 0, 1024, 1024);

  const panelAccents = ['#152946', '#103344', '#47151b', '#1a2f4d'];
  for (let idx = 0; idx < 4; idx++) {
    const x = idx * 256;
    const grad = wctx.createLinearGradient(x, 0, x + 256, 0);
    grad.addColorStop(0, '#050912');
    grad.addColorStop(0.06, '#26354d');
    grad.addColorStop(0.5, '#172336');
    grad.addColorStop(0.94, '#213047');
    grad.addColorStop(1, '#04070e');
    wctx.fillStyle = grad;
    wctx.fillRect(x, 0, 256, 1024);

    // Beveled armor plate relief in bump/roughness
    bctx.fillStyle = '#9c9c9c';
    bctx.fillRect(x + 10, 56, 236, 686);
    bctx.strokeStyle = '#dfdfdf';
    bctx.lineWidth = 4;
    bctx.strokeRect(x + 12, 58, 232, 682);

    wrctx.fillStyle = '#969696';
    wrctx.fillRect(x + 10, 56, 236, 686);

    // Gritty oil streaks & vertical metallic sheen bands
    const vertGrad = wctx.createLinearGradient(0, 52, 0, 960);
    vertGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
    vertGrad.addColorStop(0.5, 'rgba(0,0,0,0.08)');
    vertGrad.addColorStop(1, 'rgba(3,6,12,0.62)');
    wctx.fillStyle = vertGrad;
    wctx.fillRect(x + 6, 52, 244, 910);

    // Subtle weathered grime stains beneath rivets
    wctx.fillStyle = 'rgba(4, 8, 16, 0.35)';
    wctx.fillRect(x + 28, 120, 12, 54);
    wctx.fillRect(x + 204, 420, 14, 72);

    // Top armor plate chamfer + subdued naval sector nameplate
    wctx.fillStyle = panelAccents[idx];
    wctx.fillRect(x + 16, 62, 224, 52);
    wctx.fillStyle = 'rgba(255,255,255,0.16)';
    wctx.fillRect(x + 16, 62, 224, 5);
    wctx.fillStyle = 'rgba(0,0,0,0.48)';
    wctx.fillRect(x + 16, 108, 224, 6);
    wctx.fillStyle = '#cbd5e1';
    wctx.font = 'bold 19px monospace';
    wctx.fillText(`AEGIS // DECK-0${idx + 1}`, x + 24, 95);

    bctx.fillStyle = '#b4b4b4';
    bctx.fillRect(x + 16, 62, 224, 52);
    wrctx.fillStyle = '#383838';
    wrctx.fillRect(x + 16, 62, 224, 52);

    // Recessed Upper Maintenance Access Hatch & Exposed Wire Channel
    wctx.fillStyle = '#080e1b';
    wctx.fillRect(x + 24, 144, 208, 280);
    wctx.strokeStyle = '#64748b';
    wctx.lineWidth = 4;
    wctx.strokeRect(x + 24, 144, 208, 280);
    wctx.strokeStyle = '#38bdf8';
    wctx.lineWidth = 2;
    wctx.strokeRect(x + 34, 154, 188, 260);

    bctx.fillStyle = '#2d2d2d';
    bctx.fillRect(x + 24, 144, 208, 280);
    bctx.strokeStyle = '#e5e5e5';
    bctx.lineWidth = 5;
    bctx.strokeRect(x + 24, 144, 208, 280);
    wrctx.fillStyle = '#a8a8a8';
    wrctx.fillRect(x + 24, 144, 208, 280);

    // Subtle emissive frame corners inside hatch
    wectx.strokeStyle = 'rgba(14, 165, 233, 0.32)';
    wectx.lineWidth = 2;
    wectx.strokeRect(x + 34, 154, 188, 260);

    // Internal hydraulic pipe & high-voltage traces inside recessed hatch
    wctx.fillStyle = '#334155';
    wctx.fillRect(x + 48, 166, 20, 236);
    wctx.fillStyle = '#cbd5e1';
    wctx.fillRect(x + 54, 166, 6, 236);
    bctx.fillStyle = '#bcbcbc';
    bctx.fillRect(x + 48, 166, 20, 236);
    wrctx.fillStyle = '#343434';
    wrctx.fillRect(x + 48, 166, 20, 236);

    wctx.strokeStyle = idx % 2 === 0 ? '#ef4444' : '#f59e0b';
    wctx.lineWidth = 6;
    wctx.beginPath();
    wctx.moveTo(x + 88, 168);
    wctx.lineTo(x + 88, 396);
    wctx.moveTo(x + 110, 168);
    wctx.lineTo(x + 110, 344);
    wctx.lineTo(x + 178, 344);
    wctx.stroke();

    wctx.strokeStyle = '#22d3ee';
    wctx.lineWidth = 5;
    wctx.beginPath();
    wctx.moveTo(x + 194, 168);
    wctx.lineTo(x + 194, 396);
    wctx.stroke();

    // Glowing diagnostic bars & circuit modules inside hatch
    wctx.fillStyle = '#1e293b';
    wctx.fillRect(x + 118, 178, 60, 118);
    bctx.fillStyle = '#a0a0a0';
    bctx.fillRect(x + 118, 178, 60, 118);

    const statusCol = idx % 2 === 0 ? '#10b981' : '#f59e0b';
    wctx.fillStyle = statusCol;
    wctx.fillRect(x + 128, 190, 18, 10);
    wctx.fillStyle = '#ef4444';
    wctx.fillRect(x + 154, 190, 14, 10);
    wctx.fillStyle = '#38bdf8';
    wctx.fillRect(x + 128, 214, 40, 6);

    wectx.fillStyle = statusCol;
    wectx.fillRect(x + 128, 190, 18, 10);
    wectx.fillStyle = '#ef4444';
    wectx.fillRect(x + 154, 190, 14, 10);
    wectx.fillStyle = '#38bdf8';
    wectx.fillRect(x + 128, 214, 40, 6);
    wectx.fillRect(x + 128, 232, 28, 4);

    // Lower Mechanical Vent Grille & Recessed Louvres
    wctx.fillStyle = '#0b1222';
    wctx.fillRect(x + 24, 456, 208, 268);
    wctx.strokeStyle = '#536c99';
    wctx.lineWidth = 4;
    wctx.strokeRect(x + 24, 456, 208, 268);

    bctx.fillStyle = '#3a3a3a';
    bctx.fillRect(x + 24, 456, 208, 268);
    bctx.strokeStyle = '#d4d4d4';
    bctx.lineWidth = 4;
    bctx.strokeRect(x + 24, 456, 208, 268);
    wrctx.fillStyle = '#bcbcbc';
    wrctx.fillRect(x + 24, 456, 208, 268);

    for (let vy = 482; vy <= 694; vy += 24) {
      wctx.fillStyle = '#03060c';
      wctx.fillRect(x + 42, vy, 172, 13);
      wctx.fillStyle = 'rgba(148,163,184,0.28)';
      wctx.fillRect(x + 42, vy + 13, 172, 2);

      bctx.fillStyle = '#181818';
      bctx.fillRect(x + 42, vy, 172, 13);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(x + 42, vy + 13, 172, 3);
    }

    // Vertical armor seam shadow & specular highlight edge
    wctx.fillStyle = '#04070f';
    wctx.fillRect(x, 0, 7, 1024);
    wctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    wctx.fillRect(x + 7, 0, 2, 1024);

    bctx.fillStyle = '#121212';
    bctx.fillRect(x, 0, 7, 1024);
    bctx.fillStyle = '#e8e8e8';
    bctx.fillRect(x + 7, 0, 3, 1024);
  }

  // Horizontal Starship Conduit Trench & Glowing Trim Band
  wctx.fillStyle = '#060a15';
  wctx.fillRect(0, 748, 1024, 128);
  wctx.fillStyle = '#facc15';
  wctx.fillRect(0, 758, 1024, 16);
  wctx.fillStyle = '#ef4444';
  wctx.fillRect(0, 788, 1024, 14);
  wctx.fillStyle = '#38bdf8';
  wctx.fillRect(0, 816, 1024, 14);
  wctx.fillStyle = '#e0f2fe';
  wctx.fillRect(0, 820, 1024, 4);

  bctx.fillStyle = '#242424';
  bctx.fillRect(0, 748, 1024, 128);
  bctx.fillStyle = '#bebebe';
  bctx.fillRect(0, 788, 1024, 14);
  bctx.fillRect(0, 816, 1024, 14);
  wrctx.fillStyle = '#363636';
  wrctx.fillRect(0, 748, 1024, 128);

  // Subtle glowing wall conduit strips in emissive map
  wectx.fillStyle = 'rgba(56, 189, 248, 0.65)';
  wectx.fillRect(0, 819, 1024, 6);
  wectx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  for (let hx = 18; hx < 1024; hx += 128) {
    wectx.fillRect(hx, 761, 22, 8);
  }

  wctx.fillStyle = '#0b1120';
  for (let hx = 0; hx < 1024; hx += 44) {
    wctx.fillRect(hx, 758, 18, 16);
  }

  // Upper hull beam cornice & recessed foot scuff grime
  wctx.fillStyle = '#0b1220';
  wctx.fillRect(0, 0, 1024, 52);
  wctx.fillStyle = '#f59e0b';
  wctx.fillRect(0, 44, 1024, 8);
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, 1024, 44);

  const scuffGrad = wctx.createLinearGradient(0, 880, 0, 1024);
  scuffGrad.addColorStop(0, 'rgba(3,6,14,0)');
  scuffGrad.addColorStop(1, 'rgba(3,6,14,0.78)');
  wctx.fillStyle = scuffGrad;
  wctx.fillRect(0, 880, 1024, 144);
  wrctx.fillStyle = '#929292';
  wrctx.fillRect(0, 910, 1024, 114);

  // Brushed horizontal metal micro-grain & weathered grime streaks
  for (let y = 0; y < 1024; y += 3) {
    wctx.fillStyle = y % 6 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.065)';
    wctx.fillRect(0, y, 1024, 1);
  }
  for (let i = 0; i < 650; i++) {
    const sx = (i * 157) % 1024;
    const sy = (i * 223) % 1024;
    wrctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    wrctx.fillRect(sx, sy, 28, 2);
  }

  // Machined hex bolt heads & corner rivets (matched across Albedo + Bump + Roughness)
  for (let x = 32; x < 1024; x += 256) {
    for (const y of [156, 408, 468, 708, 896, 984]) {
      wctx.fillStyle = '#cbd5e1';
      wctx.fillRect(x, y, 8, 8);
      wctx.fillRect(x + 184, y, 8, 8);
      wctx.fillStyle = '#0f172a';
      wctx.fillRect(x + 2, y + 2, 4, 4);
      wctx.fillRect(x + 186, y + 2, 4, 4);

      bctx.fillStyle = '#f2f2f2';
      bctx.fillRect(x, y, 8, 8);
      bctx.fillRect(x + 184, y, 8, 8);
      wrctx.fillStyle = '#282828';
      wrctx.fillRect(x, y, 8, 8);
      wrctx.fillRect(x + 184, y, 8, 8);
    }
  }

  const wallAlbedo = new THREE.CanvasTexture(wallCanvas);
  wallAlbedo.colorSpace = THREE.SRGBColorSpace;
  wallAlbedo.wrapS = wallAlbedo.wrapT = THREE.RepeatWrapping;
  wallAlbedo.anisotropy = maxAnisotropy;

  const wallBump = new THREE.CanvasTexture(bumpCanvas);
  wallBump.wrapS = wallBump.wrapT = THREE.RepeatWrapping;
  wallBump.anisotropy = maxAnisotropy;

  const wallRoughness = new THREE.CanvasTexture(wallRoughCanvas);
  wallRoughness.wrapS = wallRoughness.wrapT = THREE.RepeatWrapping;
  wallRoughness.anisotropy = maxAnisotropy;

  const wallEmissive = new THREE.CanvasTexture(wallEmissiveCanvas);
  wallEmissive.colorSpace = THREE.SRGBColorSpace;
  wallEmissive.wrapS = wallEmissive.wrapT = THREE.RepeatWrapping;
  wallEmissive.anisotropy = maxAnisotropy;

  // 2. 1024x1024 Starship Specular Titanium Deck Plating & Perforated Grate Floor (+ Emissive Pipe Trenches)
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 1024;
  floorCanvas.height = 1024;
  const fctx = floorCanvas.getContext('2d')!;
  fctx.fillStyle = '#080e1c';
  fctx.fillRect(0, 0, 1024, 1024);

  const floorBumpCanvas = document.createElement('canvas');
  floorBumpCanvas.width = 1024;
  floorBumpCanvas.height = 1024;
  const fbctx = floorBumpCanvas.getContext('2d')!;
  fbctx.fillStyle = '#707070';
  fbctx.fillRect(0, 0, 1024, 1024);

  const floorRoughCanvas = document.createElement('canvas');
  floorRoughCanvas.width = 1024;
  floorRoughCanvas.height = 1024;
  const frctx = floorRoughCanvas.getContext('2d')!;
  frctx.fillStyle = '#c4c4c4';
  frctx.fillRect(0, 0, 1024, 1024);

  const floorEmissiveCanvas = document.createElement('canvas');
  floorEmissiveCanvas.width = 1024;
  floorEmissiveCanvas.height = 1024;
  const fectx = floorEmissiveCanvas.getContext('2d')!;
  fectx.fillStyle = '#000000';
  fectx.fillRect(0, 0, 1024, 1024);

  for (let gx = 0; gx < 1024; gx += 256) {
    for (let gy = 0; gy < 1024; gy += 256) {
      const even = (gx + gy) % 512 === 0;
      const tileGrad = fctx.createLinearGradient(gx, gy, gx + 256, gy + 256);
      if (even) {
        tileGrad.addColorStop(0, '#20304a');
        tileGrad.addColorStop(0.5, '#17243b');
        tileGrad.addColorStop(1, '#1d2d47');
      } else {
        tileGrad.addColorStop(0, '#121d30');
        tileGrad.addColorStop(1, '#0c1423');
      }
      fctx.fillStyle = tileGrad;
      fctx.fillRect(gx + 6, gy + 6, 244, 244);

      if (!even) {
        // Sunken under-deck perforated industrial steel grate with restrained coolant/plasma trace
        fctx.fillStyle = '#040810';
        fctx.fillRect(gx + 32, gy + 32, 192, 192);

        const isCyanPipe = gx % 512 === 0;
        const pipeTint = isCyanPipe ? 'rgba(56, 189, 248, 0.22)' : 'rgba(245, 158, 11, 0.18)';
        const pipeEmissive = isCyanPipe ? 'rgba(14, 165, 233, 0.16)' : 'rgba(245, 158, 11, 0.12)';
        fctx.fillStyle = pipeTint;
        fctx.fillRect(gx + 54, gy + 44, 24, 168);
        fctx.fillRect(gx + 168, gy + 44, 24, 168);

        fectx.fillStyle = pipeEmissive;
        fectx.fillRect(gx + 58, gy + 46, 16, 164);
        fectx.fillRect(gx + 172, gy + 46, 16, 164);

        fctx.fillStyle = '#253550';
        fbctx.fillStyle = '#262626';
        fbctx.fillRect(gx + 32, gy + 32, 192, 192);
        frctx.fillStyle = '#d6d6d6'; // Matte recessed grate
        frctx.fillRect(gx + 32, gy + 32, 192, 192);

        for (let sx = gx + 42; sx < gx + 210; sx += 22) {
          for (let sy = gy + 42; sy < gy + 210; sy += 22) {
            fctx.fillStyle = '#2c3e5e';
            fctx.fillRect(sx, sy, 14, 7);
            fbctx.fillStyle = '#9a9a9a';
            fbctx.fillRect(sx, sy, 14, 7);
            // Mask emissive underneath solid grate bars for crisp perforated look
            fectx.fillStyle = '#000000';
            fectx.fillRect(sx, sy, 14, 7);
          }
        }
      } else {
        // Matte-satin brushed steel deck plating with machined tread & even glare response
        fctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        fctx.lineWidth = 3;
        fctx.strokeRect(gx + 18, gy + 18, 220, 220);

        fectx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
        fectx.lineWidth = 2;
        fectx.strokeRect(gx + 18, gy + 18, 220, 220);

        fbctx.fillStyle = '#9e9e9e';
        fbctx.fillRect(gx + 16, gy + 16, 224, 224);
        frctx.fillStyle = '#bcbcbc'; // Calibrated satin steel — zero glossy patch tiles
        frctx.fillRect(gx + 16, gy + 16, 224, 224);

        // Subtle fine brushed wear streaks without repeating mirror-gloss ovals
        for (let by = gy + 24; by < gy + 232; by += 8) {
          frctx.fillStyle = (by / 8) % 2 === 0 ? '#c4c4c4' : '#b2b2b2';
          frctx.fillRect(gx + 22, by, 212, 3);
        }

        fctx.fillStyle = 'rgba(203, 213, 225, 0.14)';
        for (let tx = gx + 36; tx < gx + 220; tx += 30) {
          for (let ty = gy + 36; ty < gy + 220; ty += 30) {
            fctx.fillRect(tx, ty, 13, 5);
            fbctx.fillStyle = '#c8c8c8';
            fbctx.fillRect(tx, ty, 13, 5);
          }
        }
      }

      // Corner bolts
      fctx.fillStyle = '#cbd5e1';
      fctx.fillRect(gx + 14, gy + 14, 8, 8);
      fctx.fillRect(gx + 234, gy + 14, 8, 8);
      fctx.fillRect(gx + 14, gy + 234, 8, 8);
      fctx.fillRect(gx + 234, gy + 234, 8, 8);
      fbctx.fillStyle = '#eeeeee';
      fbctx.fillRect(gx + 14, gy + 14, 8, 8);
      fbctx.fillRect(gx + 234, gy + 14, 8, 8);
      fbctx.fillRect(gx + 14, gy + 234, 8, 8);
      fbctx.fillRect(gx + 234, gy + 234, 8, 8);
    }
  }

  // Deep plate seam trenches & walkway guide stripes
  fctx.strokeStyle = '#03060c';
  fbctx.strokeStyle = '#1c1c1c';
  fctx.lineWidth = 7;
  fbctx.lineWidth = 7;
  for (let p = 0; p <= 1024; p += 256) {
    fctx.beginPath();
    fctx.moveTo(p, 0);
    fctx.lineTo(p, 1024);
    fctx.stroke();
    fctx.beginPath();
    fctx.moveTo(0, p);
    fctx.lineTo(1024, p);
    fctx.stroke();

    fbctx.beginPath();
    fbctx.moveTo(p, 0);
    fbctx.lineTo(p, 1024);
    fbctx.stroke();
    fbctx.beginPath();
    fbctx.moveTo(0, p);
    fbctx.lineTo(1024, p);
    fbctx.stroke();
  }
  fctx.fillStyle = 'rgba(250, 204, 21, 0.48)';
  fctx.fillRect(506, 0, 12, 1024);
  fctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
  fctx.fillRect(0, 508, 1024, 8);
  fectx.fillStyle = 'rgba(56, 189, 248, 0.25)';
  fectx.fillRect(0, 510, 1024, 4);

  const floorAlbedo = new THREE.CanvasTexture(floorCanvas);
  floorAlbedo.colorSpace = THREE.SRGBColorSpace;
  floorAlbedo.wrapS = floorAlbedo.wrapT = THREE.RepeatWrapping;
  floorAlbedo.repeat.set(90, 75);
  floorAlbedo.anisotropy = maxAnisotropy;

  const floorBump = new THREE.CanvasTexture(floorBumpCanvas);
  floorBump.wrapS = floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(90, 75);
  floorBump.anisotropy = maxAnisotropy;

  const floorRoughness = new THREE.CanvasTexture(floorRoughCanvas);
  floorRoughness.wrapS = floorRoughness.wrapT = THREE.RepeatWrapping;
  floorRoughness.repeat.set(90, 75);
  floorRoughness.anisotropy = maxAnisotropy;

  const floorEmissive = new THREE.CanvasTexture(floorEmissiveCanvas);
  floorEmissive.colorSpace = THREE.SRGBColorSpace;
  floorEmissive.wrapS = floorEmissive.wrapT = THREE.RepeatWrapping;
  floorEmissive.repeat.set(90, 75);
  floorEmissive.anisotropy = maxAnisotropy;

  // 3. Brushed Cabinet & Console Alloy (Albedo + Bump + Roughness)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 512;
  metalCanvas.height = 512;
  const mctx = metalCanvas.getContext('2d')!;
  const mGrad = mctx.createLinearGradient(0, 0, 512, 512);
  mGrad.addColorStop(0, '#3a4964');
  mGrad.addColorStop(0.5, '#2b384f');
  mGrad.addColorStop(1, '#1e293d');
  mctx.fillStyle = mGrad;
  mctx.fillRect(0, 0, 512, 512);

  const metalBumpCanvas = document.createElement('canvas');
  metalBumpCanvas.width = 512;
  metalBumpCanvas.height = 512;
  const mbctx = metalBumpCanvas.getContext('2d')!;
  mbctx.fillStyle = '#828282';
  mbctx.fillRect(0, 0, 512, 512);

  const metalRoughCanvas = document.createElement('canvas');
  metalRoughCanvas.width = 512;
  metalRoughCanvas.height = 512;
  const mrctx = metalRoughCanvas.getContext('2d')!;
  mrctx.fillStyle = '#a4a4a4';
  mrctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 2) {
    mctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.075)';
    mctx.fillRect(0, y, 512, 1);
    mbctx.fillStyle = y % 4 === 0 ? '#929292' : '#747474';
    mbctx.fillRect(0, y, 512, 1);
  }
  mctx.strokeStyle = 'rgba(10,16,30,0.58)';
  mctx.lineWidth = 6;
  mctx.strokeRect(8, 8, 496, 496);
  mbctx.strokeStyle = '#383838';
  mbctx.lineWidth = 6;
  mbctx.strokeRect(8, 8, 496, 496);
  mrctx.strokeStyle = '#909090';
  mrctx.lineWidth = 10;
  mrctx.strokeRect(10, 10, 492, 492);

  for (const [rx, ry] of [
    [22, 22],
    [482, 22],
    [22, 482],
    [482, 482],
  ]) {
    mctx.fillStyle = '#94a3b8';
    mctx.fillRect(rx, ry, 8, 8);
    mbctx.fillStyle = '#ececec';
    mbctx.fillRect(rx, ry, 8, 8);
  }

  const metalAlbedo = new THREE.CanvasTexture(metalCanvas);
  metalAlbedo.colorSpace = THREE.SRGBColorSpace;
  metalAlbedo.wrapS = metalAlbedo.wrapT = THREE.RepeatWrapping;
  metalAlbedo.anisotropy = maxAnisotropy;

  const metalBump = new THREE.CanvasTexture(metalBumpCanvas);
  metalBump.wrapS = metalBump.wrapT = THREE.RepeatWrapping;
  metalBump.anisotropy = maxAnisotropy;

  const metalRoughness = new THREE.CanvasTexture(metalRoughCanvas);
  metalRoughness.wrapS = metalRoughness.wrapT = THREE.RepeatWrapping;
  metalRoughness.anisotropy = maxAnisotropy;

  // 4. Engraved Antique Brass Patina (for Super-Big Key-Face entities: Albedo + Bump + Roughness)
  const brassCanvas = document.createElement('canvas');
  brassCanvas.width = 512;
  brassCanvas.height = 512;
  const brctx = brassCanvas.getContext('2d')!;
  const brGrad = brctx.createRadialGradient(256, 236, 36, 256, 256, 260);
  brGrad.addColorStop(0, '#fde7a8');
  brGrad.addColorStop(0.55, '#c7983b');
  brGrad.addColorStop(1, '#4f330b');
  brctx.fillStyle = brGrad;
  brctx.fillRect(0, 0, 512, 512);

  const brassBumpCanvas = document.createElement('canvas');
  brassBumpCanvas.width = 512;
  brassBumpCanvas.height = 512;
  const brbctx = brassBumpCanvas.getContext('2d')!;
  brbctx.fillStyle = '#848484';
  brbctx.fillRect(0, 0, 512, 512);

  const brassRoughCanvas = document.createElement('canvas');
  brassRoughCanvas.width = 512;
  brassRoughCanvas.height = 512;
  const brrctx = brassRoughCanvas.getContext('2d')!;
  brrctx.fillStyle = '#484848';
  brrctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 3600; i++) {
    const px = (i * 131) % 512;
    const py = (i * 211 + Math.floor(i / 5) * 11) % 512;
    brctx.fillStyle = i % 3 === 0 ? 'rgba(255,244,206,0.11)' : 'rgba(32,18,6,0.16)';
    brctx.fillRect(px, py, 5, 2);
    brbctx.fillStyle = i % 3 === 0 ? '#9c9c9c' : '#646464';
    brbctx.fillRect(px, py, 5, 2);
    brrctx.fillStyle = i % 4 === 0 ? '#7c7c7c' : '#3a3a3a';
    brrctx.fillRect(px, py, 5, 2);
  }
  // Filigree engraving & horror fracture lines
  brctx.strokeStyle = 'rgba(42, 24, 6, 0.45)';
  brctx.lineWidth = 6;
  brctx.strokeRect(24, 24, 464, 464);
  brctx.beginPath();
  brctx.arc(256, 256, 178, 0, Math.PI * 2);
  brctx.stroke();

  brbctx.strokeStyle = '#242424';
  brbctx.lineWidth = 6;
  brbctx.strokeRect(24, 24, 464, 464);
  brbctx.beginPath();
  brbctx.arc(256, 256, 178, 0, Math.PI * 2);
  brbctx.stroke();

  brrctx.strokeStyle = '#b4b4b4';
  brrctx.lineWidth = 6;
  brrctx.beginPath();
  brrctx.arc(256, 256, 178, 0, Math.PI * 2);
  brrctx.stroke();

  const brassAlbedo = new THREE.CanvasTexture(brassCanvas);
  brassAlbedo.colorSpace = THREE.SRGBColorSpace;
  brassAlbedo.wrapS = brassAlbedo.wrapT = THREE.RepeatWrapping;
  brassAlbedo.anisotropy = maxAnisotropy;

  const brassBump = new THREE.CanvasTexture(brassBumpCanvas);
  brassBump.wrapS = brassBump.wrapT = THREE.RepeatWrapping;
  brassBump.anisotropy = maxAnisotropy;

  const brassRoughness = new THREE.CanvasTexture(brassRoughCanvas);
  brassRoughness.wrapS = brassRoughness.wrapT = THREE.RepeatWrapping;
  brassRoughness.anisotropy = maxAnisotropy;

  // 4b. Industrial Hazard Stripes
  const hazardCanvas = document.createElement('canvas');
  hazardCanvas.width = 256;
  hazardCanvas.height = 256;
  const hctx = hazardCanvas.getContext('2d')!;
  hctx.fillStyle = '#eab308';
  hctx.fillRect(0, 0, 256, 256);
  hctx.fillStyle = '#0f172a';
  for (let i = -256; i < 512; i += 48) {
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + 24, 0);
    hctx.lineTo(i - 232, 256);
    hctx.lineTo(i - 256, 256);
    hctx.closePath();
    hctx.fill();
  }
  const hazardAlbedo = new THREE.CanvasTexture(hazardCanvas);
  hazardAlbedo.colorSpace = THREE.SRGBColorSpace;
  hazardAlbedo.wrapS = hazardAlbedo.wrapT = THREE.RepeatWrapping;
  hazardAlbedo.anisotropy = maxAnisotropy;

  // 4c. Project Keymaker Starship Deck Safety Wall Mural
  const muralCanvas = document.createElement('canvas');
  muralCanvas.width = 512;
  muralCanvas.height = 256;
  const muCtx = muralCanvas.getContext('2d')!;
  muCtx.fillStyle = '#0f172a';
  muCtx.fillRect(0, 0, 512, 256);
  muCtx.fillStyle = '#1e3a8a';
  muCtx.fillRect(10, 10, 492, 46);
  muCtx.strokeStyle = '#facc15';
  muCtx.lineWidth = 8;
  muCtx.strokeRect(10, 10, 492, 236);

  muCtx.fillStyle = '#1e293b';
  muCtx.beginPath();
  muCtx.arc(106, 140, 46, 0, Math.PI * 2);
  muCtx.fill();
  muCtx.strokeStyle = '#38bdf8';
  muCtx.lineWidth = 5;
  muCtx.stroke();
  muCtx.fillStyle = '#fef08a';
  muCtx.font = 'bold 24px monospace';
  muCtx.fillText('A-09', 77, 148);

  muCtx.fillStyle = '#fef08a';
  muCtx.font = 'bold 22px sans-serif';
  muCtx.fillText('PROJECT KEYMAKER · DECK PROTOCOL', 22, 41);
  muCtx.fillStyle = '#ef4444';
  muCtx.font = 'bold 30px sans-serif';
  muCtx.fillText('KEYS GLOW RED WHEN NEAR!', 182, 108);
  muCtx.fillStyle = '#e2e8f0';
  muCtx.font = 'bold 17px monospace';
  muCtx.fillText('CARRY CRATES ONTO WEIGHT PADS', 182, 152);
  muCtx.fillStyle = '#38bdf8';
  muCtx.fillText('THROW CUBES TO STUN SENTINELS', 182, 190);
  muCtx.fillStyle = '#facc15';
  muCtx.fillText('6 CHAPTERS · CLIMB FOR FUSES', 182, 224);

  const muralAlbedo = new THREE.CanvasTexture(muralCanvas);
  muralAlbedo.colorSpace = THREE.SRGBColorSpace;
  muralAlbedo.anisotropy = maxAnisotropy;

  // 4d. Painted Toy Block / Crate Albedo Texture
  const toyCanvas = document.createElement('canvas');
  toyCanvas.width = 256;
  toyCanvas.height = 256;
  const tctx = toyCanvas.getContext('2d')!;
  tctx.fillStyle = '#f8fafc';
  tctx.fillRect(0, 0, 256, 256);
  tctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  tctx.lineWidth = 18;
  tctx.strokeRect(9, 9, 238, 238);
  tctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  tctx.lineWidth = 6;
  tctx.strokeRect(24, 24, 208, 208);
  tctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  for (let i = 0; i < 600; i++) {
    tctx.fillRect((i * 47) % 256, (i * 83) % 256, 3, 2);
  }
  const toyPropAlbedo = new THREE.CanvasTexture(toyCanvas);
  toyPropAlbedo.colorSpace = THREE.SRGBColorSpace;
  toyPropAlbedo.anisotropy = maxAnisotropy;

  // 4e. Crisp Sci-Fi Console & Telemetry Monitor Display Texture
  const monCanvas = document.createElement('canvas');
  monCanvas.width = 512;
  monCanvas.height = 256;
  const moCtx = monCanvas.getContext('2d')!;
  moCtx.fillStyle = '#040a16';
  moCtx.fillRect(0, 0, 512, 256);
  moCtx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
  moCtx.lineWidth = 1;
  for (let gx = 0; gx < 512; gx += 32) {
    moCtx.beginPath();
    moCtx.moveTo(gx, 0);
    moCtx.lineTo(gx, 256);
    moCtx.stroke();
  }
  for (let gy = 0; gy < 256; gy += 32) {
    moCtx.beginPath();
    moCtx.moveTo(0, gy);
    moCtx.lineTo(512, gy);
    moCtx.stroke();
  }
  // Radar & Core rings
  moCtx.strokeStyle = '#38bdf8';
  moCtx.lineWidth = 3;
  moCtx.beginPath();
  moCtx.arc(104, 134, 62, 0, Math.PI * 2);
  moCtx.stroke();
  moCtx.strokeStyle = '#10b981';
  moCtx.beginPath();
  moCtx.arc(104, 134, 34, 0, Math.PI * 1.5);
  moCtx.stroke();
  // Waveform trace
  moCtx.strokeStyle = '#facc15';
  moCtx.lineWidth = 3;
  moCtx.beginPath();
  for (let x = 200; x <= 480; x += 14) {
    const y = 96 + Math.sin(x * 0.11) * 28;
    if (x === 200) moCtx.moveTo(x, y);
    else moCtx.lineTo(x, y);
  }
  moCtx.stroke();
  // Telemetry bars
  const barColors = ['#10b981', '#38bdf8', '#f59e0b', '#ef4444'];
  for (let b = 0; b < 4; b++) {
    moCtx.fillStyle = '#1e293b';
    moCtx.fillRect(202, 154 + b * 20, 274, 11);
    moCtx.fillStyle = barColors[b];
    moCtx.fillRect(202, 154 + b * 20, 140 + ((b * 47) % 120), 11);
  }
  moCtx.fillStyle = '#e0f2fe';
  moCtx.font = 'bold 16px monospace';
  moCtx.fillText('USCSS AEGIS-09 // SYS MONITOR', 18, 28);

  const monitorScreenAlbedo = new THREE.CanvasTexture(monCanvas);
  monitorScreenAlbedo.colorSpace = THREE.SRGBColorSpace;
  monitorScreenAlbedo.anisotropy = maxAnisotropy;

  // 4f. Soft Radial Atmospheric Dust Particle Sprite
  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = 64;
  dustCanvas.height = 64;
  const dctx = dustCanvas.getContext('2d')!;
  const dRad = dctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  dRad.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
  dRad.addColorStop(0.4, 'rgba(186, 230, 253, 0.42)');
  dRad.addColorStop(1, 'rgba(186, 230, 253, 0)');
  dctx.fillStyle = dRad;
  dctx.fillRect(0, 0, 64, 64);
  const dustSprite = new THREE.CanvasTexture(dustCanvas);
  dustSprite.colorSpace = THREE.SRGBColorSpace;

  // 4g. Piercing Horror Eye-Flare Halo Sprite
  const eyeCanvas = document.createElement('canvas');
  eyeCanvas.width = 128;
  eyeCanvas.height = 128;
  const eyctx = eyeCanvas.getContext('2d')!;
  const eyRad = eyctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  eyRad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  eyRad.addColorStop(0.2, 'rgba(255, 230, 180, 0.85)');
  eyRad.addColorStop(0.5, 'rgba(255, 80, 40, 0.35)');
  eyRad.addColorStop(1, 'rgba(255, 20, 10, 0)');
  eyctx.fillStyle = eyRad;
  eyctx.fillRect(0, 0, 128, 128);
  // Subtle anamorphic horizontal flare bar
  const flareGrad = eyctx.createLinearGradient(6, 64, 122, 64);
  flareGrad.addColorStop(0, 'rgba(255,255,255,0)');
  flareGrad.addColorStop(0.5, 'rgba(255,255,255,0.65)');
  flareGrad.addColorStop(1, 'rgba(255,255,255,0)');
  eyctx.fillStyle = flareGrad;
  eyctx.fillRect(6, 61, 116, 6);
  const eyeGlowSprite = new THREE.CanvasTexture(eyeCanvas);
  eyeGlowSprite.colorSpace = THREE.SRGBColorSpace;

  // 4h. Pure Neutral White Smooth Wide Flashlight Cookie (preserves true object colors, zero rings/dots)
  const goboCanvas = document.createElement('canvas');
  goboCanvas.width = 512;
  goboCanvas.height = 512;
  const gctx = goboCanvas.getContext('2d')!;
  gctx.fillStyle = '#000000';
  gctx.fillRect(0, 0, 512, 512);

  const outerBeam = gctx.createRadialGradient(256, 256, 0, 256, 256, 252);
  outerBeam.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  outerBeam.addColorStop(0.45, 'rgba(255, 255, 255, 0.96)');
  outerBeam.addColorStop(0.70, 'rgba(255, 255, 255, 0.76)');
  outerBeam.addColorStop(0.86, 'rgba(255, 255, 255, 0.42)');
  outerBeam.addColorStop(0.95, 'rgba(255, 255, 255, 0.16)');
  outerBeam.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  gctx.fillStyle = outerBeam;
  gctx.fillRect(0, 0, 512, 512);

  const flashlightCookie = new THREE.CanvasTexture(goboCanvas);
  flashlightCookie.colorSpace = THREE.SRGBColorSpace;
  flashlightCookie.anisotropy = maxAnisotropy;

  // 5. Radial Contact Shadow Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const rad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  rad.addColorStop(0, 'rgba(0,0,0,0.82)');
  rad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = rad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 6. Procedural Planet Earth Texture
  const earthCanvas = document.createElement('canvas');
  earthCanvas.width = 512;
  earthCanvas.height = 256;
  const ectx = earthCanvas.getContext('2d')!;
  const oceanGrad = ectx.createLinearGradient(0, 0, 0, 256);
  oceanGrad.addColorStop(0, '#0f3868');
  oceanGrad.addColorStop(0.5, '#0b5ca8');
  oceanGrad.addColorStop(1, '#0f3868');
  ectx.fillStyle = oceanGrad;
  ectx.fillRect(0, 0, 512, 256);

  const drawContinent = (cx: number, cy: number, rx: number, ry: number, color: string) => {
    ectx.fillStyle = color;
    ectx.beginPath();
    ectx.ellipse(cx, cy, rx, ry, 0.25, 0, Math.PI * 2);
    ectx.fill();
  };
  drawContinent(115, 92, 44, 28, '#2d7a47');
  drawContinent(145, 165, 28, 40, '#3a8c54');
  drawContinent(275, 86, 54, 30, '#337d4a');
  drawContinent(268, 148, 34, 42, '#8b7b44');
  drawContinent(372, 102, 62, 34, '#36804f');
  drawContinent(418, 178, 28, 20, '#9c7d48');

  ectx.fillStyle = '#e2eef8';
  ectx.fillRect(0, 0, 512, 20);
  ectx.fillRect(0, 236, 512, 20);

  ectx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  for (let i = 0; i < 42; i++) {
    const x = (i * 83) % 512;
    const y = 30 + ((i * 47) % 190);
    const w = 36 + (i % 5) * 18;
    ectx.beginPath();
    ectx.ellipse(x, y, w, 6 + (i % 3) * 3, 0.08, 0, Math.PI * 2);
    ectx.fill();
  }

  const earthAlbedo = new THREE.CanvasTexture(earthCanvas);
  earthAlbedo.colorSpace = THREE.SRGBColorSpace;
  earthAlbedo.wrapS = THREE.RepeatWrapping;
  earthAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  earthAlbedo.anisotropy = maxAnisotropy;

  // 7. 1024x512 Deep Space Nebula & Gas Giant Horizon Viewport Texture
  const starCanvas = document.createElement('canvas');
  starCanvas.width = 1024;
  starCanvas.height = 512;
  const stctx = starCanvas.getContext('2d')!;
  const spaceGrad = stctx.createLinearGradient(0, 0, 1024, 512);
  spaceGrad.addColorStop(0, '#02040d');
  spaceGrad.addColorStop(0.5, '#071430');
  spaceGrad.addColorStop(1, '#030612');
  stctx.fillStyle = spaceGrad;
  stctx.fillRect(0, 0, 1024, 512);

  const neb1 = stctx.createRadialGradient(690, 210, 24, 690, 210, 290);
  neb1.addColorStop(0, 'rgba(56, 189, 248, 0.38)');
  neb1.addColorStop(0.45, 'rgba(99, 102, 241, 0.20)');
  neb1.addColorStop(1, 'rgba(2, 4, 13, 0)');
  stctx.fillStyle = neb1;
  stctx.fillRect(0, 0, 1024, 512);

  const neb2 = stctx.createRadialGradient(260, 310, 16, 260, 310, 210);
  neb2.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
  neb2.addColorStop(0.6, 'rgba(180, 83, 9, 0.1)');
  neb2.addColorStop(1, 'rgba(2, 4, 13, 0)');
  stctx.fillStyle = neb2;
  stctx.fillRect(0, 0, 1024, 512);

  // Distant Jupiter limb arc + storm bands outside bridge viewports
  const jupGrad = stctx.createRadialGradient(780, 380, 20, 820, 420, 175);
  jupGrad.addColorStop(0, '#fcd34d');
  jupGrad.addColorStop(0.55, '#b45309');
  jupGrad.addColorStop(0.88, '#451a03');
  jupGrad.addColorStop(1, 'rgba(2, 4, 13, 0)');
  stctx.fillStyle = jupGrad;
  stctx.beginPath();
  stctx.arc(820, 420, 170, 0, Math.PI * 2);
  stctx.fill();

  for (let i = 0; i < 420; i++) {
    const sx = (i * 239 + 19) % 1024;
    const sy = (i * 151 + 41) % 512;
    const sz = i % 13 === 0 ? 3.2 : i % 4 === 0 ? 1.9 : 1.1;
    stctx.fillStyle = i % 11 === 0 ? '#bae6fd' : i % 7 === 0 ? '#fef08a' : '#f8fafc';
    stctx.fillRect(sx, sy, sz, sz);
  }

  const starfieldAlbedo = new THREE.CanvasTexture(starCanvas);
  starfieldAlbedo.colorSpace = THREE.SRGBColorSpace;
  starfieldAlbedo.anisotropy = maxAnisotropy;

  return {
    wallAlbedo,
    wallBump,
    wallRoughness,
    wallEmissive,
    floorAlbedo,
    floorBump,
    floorRoughness,
    floorEmissive,
    metalAlbedo,
    metalBump,
    metalRoughness,
    brassAlbedo,
    brassBump,
    brassRoughness,
    hazardAlbedo,
    muralAlbedo,
    toyPropAlbedo,
    monitorScreenAlbedo,
    dustSprite,
    eyeGlowSprite,
    flashlightCookie,
    contactShadow,
    earthAlbedo,
    starfieldAlbedo,
  };
}
