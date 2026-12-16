import * as THREE from 'three';
import { FaceProfile, GrassPattern, JerseyPattern } from './types';

function setTextureQuality(tex: THREE.CanvasTexture, anisotropy: number, isColor = true) {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createPitchTexture(
  anisotropy: number,
  grassPattern: GrassPattern = 'stripes',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1360;
  const ctx = canvas.getContext('2d')!;

  const w = canvas.width;
  const h = canvas.height;
  const padX = 110;
  const padY = 85;
  const fieldW = w - padX * 2;
  const fieldH = h - padY * 2;

  // Deep surrounding apron grass
  ctx.fillStyle = '#113b1a';
  ctx.fillRect(0, 0, w, h);

  // Base pitch fill
  ctx.fillStyle = '#1a5928';
  ctx.fillRect(padX, padY, fieldW, fieldH);

  if (grassPattern === 'stripes') {
    const stripeCount = 18;
    const stripeW = fieldW / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#1a5928' : '#226d32';
      ctx.fillRect(padX + i * stripeW, padY, stripeW + 1, fieldH);
    }
  } else if (grassPattern === 'checker') {
    const cols = 18;
    const rows = 12;
    const cw = fieldW / cols;
    const ch = fieldH / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#195727' : '#236e33';
        ctx.fillRect(padX + c * cw, padY + r * ch, cw + 1, ch + 1);
      }
    }
  } else if (grassPattern === 'diagonal') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX, padY, fieldW, fieldH);
    ctx.clip();
    ctx.fillStyle = '#226d32';
    const bandW = 92;
    for (let x = -fieldH; x < fieldW + fieldH; x += bandW * 2) {
      ctx.beginPath();
      ctx.moveTo(padX + x, padY);
      ctx.lineTo(padX + x + bandW, padY);
      ctx.lineTo(padX + x + bandW + fieldH * 0.65, padY + fieldH);
      ctx.lineTo(padX + x + fieldH * 0.65, padY + fieldH);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (grassPattern === 'rings') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(padX, padY, fieldW, fieldH);
    ctx.clip();
    const cx = padX + fieldW / 2;
    const cy = padY + fieldH / 2;
    for (let r = 1100; r > 0; r -= 85) {
      ctx.fillStyle = Math.floor(r / 85) % 2 === 0 ? '#1a5928' : '#226d32';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle turf grain overlay
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Subtle cross-mow shading along pitch
  ctx.fillStyle = 'rgba(0,0,0,0.035)';
  for (let i = 0; i < 12; i += 2) {
    const sy = padY + (i * fieldH) / 12;
    ctx.fillRect(padX, sy, fieldW, fieldH / 12);
  }

  // Natural worn six-yard box goalkeeper turf patch (FIFA broadcast realism)
  const gLeft = ctx.createRadialGradient(padX + 26, h / 2, 4, padX + 26, h / 2, 72);
  gLeft.addColorStop(0, 'rgba(130, 95, 52, 0.22)');
  gLeft.addColorStop(1, 'rgba(130, 95, 52, 0)');
  ctx.fillStyle = gLeft;
  ctx.fillRect(padX, h / 2 - 80, 90, 160);
  const gRight = ctx.createRadialGradient(padX + fieldW - 26, h / 2, 4, padX + fieldW - 26, h / 2, 72);
  gRight.addColorStop(0, 'rgba(130, 95, 52, 0.22)');
  gRight.addColorStop(1, 'rgba(130, 95, 52, 0)');
  ctx.fillStyle = gRight;
  ctx.fillRect(padX + fieldW - 90, h / 2 - 80, 90, 160);

  // Regulation FIFA pitch markings (105m x 68m scaled to fieldW x fieldH)
  const scaleX = fieldW / 105;
  const scaleY = fieldH / 68;
  const midX = padX + fieldW / 2;
  const midY = padY + fieldH / 2;

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
  ctx.lineWidth = 4.2;

  // Outer touchlines & goal lines
  ctx.strokeRect(padX, padY, fieldW, fieldH);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(midX, padY);
  ctx.lineTo(midX, padY + fieldH);
  ctx.stroke();

  // Center circle (radius 9.15m)
  ctx.beginPath();
  ctx.arc(midX, midY, 9.15 * scaleX, 0, Math.PI * 2);
  ctx.stroke();

  // Center spot
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(midX, midY, 5, 0, Math.PI * 2);
  ctx.fill();

  // Left Penalty Box (16.5m x 40.32m) & 6-yard box (5.5m x 18.32m)
  const penW = 16.5 * scaleX;
  const penH = 40.32 * scaleY;
  const sixW = 5.5 * scaleX;
  const sixH = 18.32 * scaleY;

  ctx.strokeRect(padX, midY - penH / 2, penW, penH);
  ctx.strokeRect(padX, midY - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + 11 * scaleX, midY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + 11 * scaleX, midY, 9.15 * scaleX, -0.64, 0.64);
  ctx.stroke();

  // Right Penalty Box & 6-yard box
  ctx.strokeRect(padX + fieldW - penW, midY - penH / 2, penW, penH);
  ctx.strokeRect(padX + fieldW - sixW, midY - sixH / 2, sixW, sixH);
  ctx.beginPath();
  ctx.arc(padX + fieldW - 11 * scaleX, midY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(padX + fieldW - 11 * scaleX, midY, 9.15 * scaleX, Math.PI - 0.64, Math.PI + 0.64);
  ctx.stroke();

  // Corner arcs
  const cornerR = 1.6 * scaleX;
  const corners = [
    [padX, padY, 0, Math.PI / 2],
    [padX + fieldW, padY, Math.PI / 2, Math.PI],
    [padX + fieldW, padY + fieldH, Math.PI, Math.PI * 1.5],
    [padX, padY + fieldH, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, cornerR, a0, a1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  return setTextureQuality(tex, anisotropy, true);
}

export function createFaceTexture(face: FaceProfile, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base skin tone
  ctx.fillStyle = face.skinTone;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle multi-zone subsurface facial illumination (forehead light + temple/jaw depth)
  const faceGrad = ctx.createRadialGradient(256, 208, 36, 256, 260, 265);
  faceGrad.addColorStop(0, 'rgba(255,244,232,0.2)');
  faceGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
  faceGrad.addColorStop(1, 'rgba(20,10,5,0.28)');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Cheekbone warm contour & under-cheek athletic shadow
  ctx.fillStyle = 'rgba(205, 88, 76, 0.16)';
  ctx.beginPath();
  ctx.ellipse(180, 274, 38, 22, -0.18, 0, Math.PI * 2);
  ctx.ellipse(332, 274, 38, 22, 0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(35, 18, 10, 0.12)';
  ctx.beginPath();
  ctx.ellipse(172, 308, 32, 16, -0.35, 0, Math.PI * 2);
  ctx.ellipse(340, 308, 32, 16, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Natural hairline & tapered sideburns
  ctx.fillStyle = face.hairColor;
  ctx.fillRect(0, 0, 512, 96);
  ctx.beginPath();
  ctx.ellipse(256, 96, 152, 42, 0, 0, Math.PI, true);
  ctx.fill();
  // Sideburn tapers
  ctx.beginPath();
  ctx.moveTo(110, 92);
  ctx.lineTo(132, 92);
  ctx.lineTo(126, 265);
  ctx.lineTo(106, 240);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(402, 92);
  ctx.lineTo(380, 92);
  ctx.lineTo(386, 265);
  ctx.lineTo(406, 240);
  ctx.closePath();
  ctx.fill();

  // Eye socket soft ambient occlusion
  for (const ex of [204, 308]) {
    const sock = ctx.createRadialGradient(ex, 228, 8, ex, 228, 38);
    sock.addColorStop(0, 'rgba(35,16,8,0.22)');
    sock.addColorStop(1, 'rgba(35,16,8,0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.ellipse(ex, 228, 38, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Realistic Facial Hair (graduated stubble dots, sculpted beard, or goatee)
  if (face.facialHair === 'stubble') {
    const stubbleGrad = ctx.createRadialGradient(256, 375, 25, 256, 375, 118);
    stubbleGrad.addColorStop(0, 'rgba(18, 14, 12, 0.32)');
    stubbleGrad.addColorStop(0.7, 'rgba(18, 14, 12, 0.2)');
    stubbleGrad.addColorStop(1, 'rgba(18, 14, 12, 0)');
    ctx.fillStyle = stubbleGrad;
    ctx.beginPath();
    ctx.ellipse(256, 372, 102, 74, 0, 0, Math.PI);
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 12, 10, 0.25)';
    for (let i = 0; i < 240; i++) {
      const a = Math.PI * 0.08 + ((i * 37) % 100) * 0.0265;
      const r = 46 + ((i * 53) % 54);
      const sx = 256 + Math.cos(a) * r;
      const sy = 356 + Math.sin(a) * r * 0.72;
      ctx.fillRect(sx, sy, 2, 2);
    }
  } else if (face.facialHair === 'beard') {
    ctx.fillStyle = face.hairColor;
    ctx.beginPath();
    ctx.moveTo(148, 294);
    ctx.quadraticCurveTo(256, 466, 364, 294);
    ctx.quadraticCurveTo(352, 452, 256, 470);
    ctx.quadraticCurveTo(160, 452, 148, 294);
    ctx.fill();
    // Cheek hair fade
    ctx.fillStyle = 'rgba(20, 14, 10, 0.22)';
    ctx.beginPath();
    ctx.ellipse(165, 326, 20, 32, -0.3, 0, Math.PI * 2);
    ctx.ellipse(347, 326, 20, 32, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Sculpted Mustache
    ctx.fillStyle = face.hairColor;
    ctx.beginPath();
    ctx.ellipse(256, 336, 48, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (face.facialHair === 'goatee') {
    ctx.fillStyle = face.hairColor;
    ctx.beginPath();
    ctx.ellipse(256, 392, 44, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(256, 336, 40, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // High-detail Layered Eyes
  for (const ex of [204, 308]) {
    // Sclera with soft inner shading
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.ellipse(ex, 232, 23, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(ex, 232, 20, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Limbal dark ring
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(ex, 232, 10.6, 0, Math.PI * 2);
    ctx.fill();

    // Colored Iris
    ctx.fillStyle = face.eyeColor;
    ctx.beginPath();
    ctx.arc(ex, 232, 9.2, 0, Math.PI * 2);
    ctx.fill();

    // Radial iris highlights
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(ex + 2.2, 234, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(ex, 232, 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Dual Catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 3.2, 229, 2.3, 0, Math.PI * 2);
    ctx.arc(ex + 2.5, 235, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Upper Eyelash & Lower Crease
    ctx.strokeStyle = 'rgba(18, 12, 8, 0.88)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.ellipse(ex, 232, 23.5, 13.5, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(65, 35, 20, 0.32)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ex, 234, 21, 12, 0, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
  }

  // Expressive Layered Eyebrows
  ctx.strokeStyle = face.hairColor;
  ctx.lineWidth = 7.8 * face.eyebrowThickness;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(174, 204);
  ctx.quadraticCurveTo(204, 192, 234, 204);
  ctx.moveTo(278, 204);
  ctx.quadraticCurveTo(308, 192, 338, 204);
  ctx.stroke();

  // Sculpted Nose Bridge Highlight, Tip Shadow & Nostrils
  ctx.strokeStyle = 'rgba(255, 244, 232, 0.24)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(256, 228);
  ctx.lineTo(256, 286);
  ctx.stroke();

  ctx.fillStyle = 'rgba(55, 28, 16, 0.34)';
  ctx.beginPath();
  ctx.ellipse(244, 294, 5, 3.2, -0.25, 0, Math.PI * 2);
  ctx.ellipse(268, 294, 5, 3.2, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Defined Upper & Lower Lips + Mouth Line
  ctx.fillStyle = 'rgba(146, 70, 62, 0.58)';
  ctx.beginPath();
  ctx.moveTo(226, 350);
  ctx.quadraticCurveTo(244, 342, 256, 346);
  ctx.quadraticCurveTo(268, 342, 286, 350);
  ctx.quadraticCurveTo(256, 354, 226, 350);
  ctx.fill();

  ctx.fillStyle = 'rgba(168, 86, 78, 0.45)';
  ctx.beginPath();
  ctx.ellipse(256, 356, 24, 6.5, 0, 0, Math.PI);
  ctx.fill();

  ctx.strokeStyle = 'rgba(72, 28, 24, 0.78)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(226, 350);
  ctx.quadraticCurveTo(256, 356, 286, 350);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return setTextureQuality(tex, anisotropy, true);
}

export function createJerseyTexture(
  primaryColor: string,
  secondaryColor: string,
  number: number,
  anisotropy: number,
  pattern: JerseyPattern = 'sash',
  sponsorText = 'STAR 27',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, 512, 512);

  if (pattern === 'stripes') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.84;
    for (let x = 28; x < 512; x += 88) {
      ctx.fillRect(x, 32, 40, 448);
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'hoops') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.84;
    for (let y = 64; y < 470; y += 98) {
      ctx.fillRect(0, y, 512, 42);
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'sash') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.moveTo(40, 32);
    ctx.lineTo(148, 32);
    ctx.lineTo(472, 480);
    ctx.lineTo(364, 480);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (pattern === 'halves') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(256, 32, 256, 448);
    ctx.globalAlpha = 1;
  } else if (pattern === 'chevron') {
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = 0.88;
    // Draw bold chevron wrapping across both front (x=0/512) and back (x=256)
    const drawV = (cx: number) => {
      ctx.beginPath();
      ctx.moveTo(cx - 130, 120);
      ctx.lineTo(cx, 225);
      ctx.lineTo(cx + 130, 120);
      ctx.lineTo(cx + 130, 185);
      ctx.lineTo(cx, 290);
      ctx.lineTo(cx - 130, 185);
      ctx.closePath();
      ctx.fill();
    };
    drawV(256);
    drawV(0);
    drawV(512);
    ctx.globalAlpha = 1;
  } else if (pattern === 'gradient') {
    const grad = ctx.createLinearGradient(0, 32, 0, 480);
    grad.addColorStop(0, primaryColor);
    grad.addColorStop(0.65, primaryColor);
    grad.addColorStop(1, secondaryColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 32, 512, 448);
  }

  // Breathable stadium fabric micro-weave overlay
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let y = 38; y < 474; y += 12) {
    for (let x = (y % 24 === 0 ? 0 : 6); x < 512; x += 12) {
      ctx.fillRect(x, y, 4, 4);
    }
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
  for (let y = 42; y < 474; y += 12) {
    for (let x = (y % 24 === 0 ? 6 : 0); x < 512; x += 12) {
      ctx.fillRect(x, y, 4, 4);
    }
  }

  // Athletic shoulder trim & hem border
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(0, 0, 512, 34);
  ctx.fillRect(0, 478, 512, 34);

  // Subtle side mesh seam lines
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.fillRect(122, 34, 8, 444);
  ctx.fillRect(382, 34, 8, 444);

  // Front Sponsor Text (spans x=0 and x=512 wrap seam on front chest)
  const cleanSponsor = sponsorText.trim().slice(0, 12);
  if (cleanSponsor) {
    ctx.font = '800 32px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(10, 15, 28, 0.78)';
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeText(cleanSponsor, 0, 260);
    ctx.fillText(cleanSponsor, 0, 260);
    ctx.strokeText(cleanSponsor, 512, 260);
    ctx.fillText(cleanSponsor, 512, 260);
  }

  // Back number (x=256) with crisp outline & subtle inner shine
  ctx.font = '900 172px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(10, 15, 28, 0.88)';
  ctx.strokeText(String(number), 256, 268);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(String(number), 256, 268);

  const tex = new THREE.CanvasTexture(canvas);
  return setTextureQuality(tex, anisotropy, true);
}

export function createFootballTextures(anisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 512, 256);

  // Classic FIFA black pentagons + dynamic accent stars
  ctx.fillStyle = '#0F172A';
  const centers = [
    [64, 64],
    [192, 64],
    [320, 64],
    [448, 64],
    [128, 160],
    [256, 160],
    [384, 160],
    [0, 160],
    [512, 160],
  ];

  for (const [cx, cy] of centers) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * 26;
      const py = cy + Math.sin(a) * 26;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Seam lines
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 256);
    ctx.stroke();
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#C8C8C8';
  bctx.fillRect(0, 0, 512, 256);
  bctx.strokeStyle = '#404040';
  bctx.lineWidth = 4;
  for (let x = 0; x <= 512; x += 64) {
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x + 32, 256);
    bctx.stroke();
  }

  const map = setTextureQuality(new THREE.CanvasTexture(canvas), anisotropy, true);
  const bumpMap = setTextureQuality(new THREE.CanvasTexture(bumpCanvas), anisotropy, false);
  return { map, bumpMap };
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createAdBoardTexture(
  anisotropy: number,
  accentA = '#1D4ED8',
  accentB = '#047857',
  customText = 'STAR FOOTBALL 2027  •  CHAMPIONS CUP',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#091124');
  grad.addColorStop(0.32, accentA);
  grad.addColorStop(0.68, accentB);
  grad.addColorStop(1, '#091124');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle LED top/bottom border strips & panel dividers
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, 1024, 5);
  ctx.fillRect(0, 123, 1024, 5);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
  ctx.fillRect(10, 14, 6, 100);
  ctx.fillRect(1008, 14, 6, 100);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 32px "Barlow Condensed", "Cairo", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(customText, 512, 66, 910);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  return setTextureQuality(tex, anisotropy, true);
}

export function createGoalNetTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 4.2;
  const step = 32;
  for (let i = -256; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + 256, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 4);
  return setTextureQuality(tex, anisotropy, true);
}

export function createFloodlightHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 251, 235, 0.92)');
  grad.addColorStop(0.35, 'rgba(253, 230, 138, 0.36)');
  grad.addColorStop(1, 'rgba(253, 230, 138, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
