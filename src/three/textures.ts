import * as THREE from 'three';
import type { SigilKind } from '../config/factions';

export type { SigilKind };

function finishTexture(
  texture: THREE.CanvasTexture,
  anisotropy = 4,
): THREE.CanvasTexture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createParticleTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.55, 'rgba(180,210,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return finishTexture(new THREE.CanvasTexture(canvas));
}

export function createArenaTexture(size = 1024): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.55,
  );
  gradient.addColorStop(0, '#14233f');
  gradient.addColorStop(0.42, '#0d162b');
  gradient.addColorStop(0.75, '#070d1a');
  gradient.addColorStop(1, '#03060e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  let seed = 9182;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  for (let i = 0; i < 900; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * size * 0.48;
    const x = size / 2 + Math.cos(angle) * radius;
    const y = size / 2 + Math.sin(angle) * radius;
    ctx.fillStyle = `rgba(120, 160, 255, ${0.04 + rand() * 0.14})`;
    const r = 0.5 + rand() * 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(size / 2, size / 2);
  [0.2, 0.3, 0.38, 0.45].forEach((factor, index) => {
    ctx.beginPath();
    ctx.arc(0, 0, size * factor, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(96, 140, 255, ${0.17 - index * 0.028})`;
    ctx.lineWidth = index === 0 ? 4 : 2;
    ctx.stroke();
  });

  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * size * 0.21, Math.sin(angle) * size * 0.21);
    ctx.lineTo(Math.cos(angle) * size * 0.46, Math.sin(angle) * size * 0.46);
    ctx.strokeStyle = 'rgba(92, 132, 235, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return finishTexture(new THREE.CanvasTexture(canvas), 8);
}

export function createSkyTexture(width = 1024, height = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#040712');
  gradient.addColorStop(0.45, '#070c1b');
  gradient.addColorStop(0.78, '#0a1224');
  gradient.addColorStop(1, '#03050c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  const nebulas: { x: number; y: number; r: number; color: string }[] = [
    { x: 0.24, y: 0.46, r: 0.3, color: 'rgba(44, 94, 255, 0.17)' },
    { x: 0.62, y: 0.38, r: 0.26, color: 'rgba(200, 30, 90, 0.11)' },
    { x: 0.82, y: 0.56, r: 0.24, color: 'rgba(245, 184, 61, 0.09)' },
    { x: 0.45, y: 0.63, r: 0.22, color: 'rgba(31, 157, 99, 0.1)' },
    { x: 0.34, y: 0.28, r: 0.2, color: 'rgba(111, 76, 255, 0.12)' },
    { x: 0.74, y: 0.72, r: 0.2, color: 'rgba(214, 60, 255, 0.1)' },
    { x: 0.16, y: 0.72, r: 0.19, color: 'rgba(255, 106, 26, 0.11)' },
    { x: 0.58, y: 0.18, r: 0.18, color: 'rgba(190, 224, 255, 0.1)' },
  ];
  for (const nebula of nebulas) {
    const cx = nebula.x * width;
    const cy = nebula.y * height;
    const r = nebula.r * width;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, nebula.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  let seed = 4021;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 760; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const radius = 0.3 + rand() * 1.25;
    const alpha = 0.2 + rand() * 0.7;
    ctx.fillStyle =
      rand() > 0.82
        ? `rgba(180, 210, 255, ${alpha})`
        : `rgba(255, 255, 255, ${alpha * 0.75})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTexture(new THREE.CanvasTexture(canvas), 1);
}

export function createSigilTexture(
  sigil: SigilKind,
  primary: string,
  accent: string,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(size / 2, size / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;

  ctx.beginPath();
  ctx.arc(0, 0, 104, 0, Math.PI * 2);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = primary;
  ctx.strokeStyle = accent;

  switch (sigil) {
    case 'mask': {
      ctx.beginPath();
      ctx.moveTo(-54, -62);
      ctx.lineTo(54, -62);
      ctx.lineTo(68, -10);
      ctx.quadraticCurveTo(46, 48, 0, 78);
      ctx.quadraticCurveTo(-46, 48, -68, -10);
      ctx.closePath();
      ctx.fillStyle = 'rgba(6, 18, 14, 0.8)';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-44, -24);
      ctx.lineTo(-12, -14);
      ctx.lineTo(-14, -2);
      ctx.lineTo(-46, -10);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(44, -24);
      ctx.lineTo(12, -14);
      ctx.lineTo(14, -2);
      ctx.lineTo(46, -10);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(8, 20);
      ctx.lineTo(0, 34);
      ctx.lineTo(-8, 20);
      ctx.closePath();
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-30, 36);
      ctx.quadraticCurveTo(0, 48, 30, 36);
      ctx.lineWidth = 5;
      ctx.stroke();
      break;
    }
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(-72, 48);
      ctx.lineTo(-86, -32);
      ctx.lineTo(-40, 4);
      ctx.lineTo(0, -64);
      ctx.lineTo(40, 4);
      ctx.lineTo(86, -32);
      ctx.lineTo(72, 48);
      ctx.closePath();
      ctx.fillStyle = 'rgba(40, 6, 14, 0.82)';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.fillStyle = accent;
      const gems: [number, number][] = [
        [-82, -36],
        [0, -68],
        [82, -36],
      ];
      gems.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.beginPath();
      ctx.arc(0, 18, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-52, 48);
      ctx.lineTo(-52, 70);
      ctx.moveTo(0, 48);
      ctx.lineTo(0, 78);
      ctx.moveTo(52, 48);
      ctx.lineTo(52, 70);
      ctx.lineWidth = 6;
      ctx.stroke();
      break;
    }
    case 'bolt': {
      ctx.beginPath();
      ctx.moveTo(24, -92);
      ctx.lineTo(-46, 6);
      ctx.lineTo(-4, 6);
      ctx.lineTo(-24, 92);
      ctx.lineTo(48, -14);
      ctx.lineTo(6, -14);
      ctx.closePath();
      ctx.fillStyle = primary;
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 114, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.35;
      ctx.stroke();
      break;
    }
    case 'sun': {
      ctx.beginPath();
      ctx.arc(0, 0, 44, 0, Math.PI * 2);
      ctx.fillStyle = primary;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.stroke();
      for (let i = 0; i < 12; i += 1) {
        const angle = (i / 12) * Math.PI * 2;
        const inner = 58;
        const outer = i % 2 === 0 ? 94 : 78;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.lineWidth = i % 2 === 0 ? 8 : 5;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#fff8dd';
      ctx.globalAlpha = 0.95;
      ctx.fill();
      break;
    }
    case 'eye': {
      ctx.beginPath();
      ctx.moveTo(-88, 0);
      ctx.quadraticCurveTo(0, -78, 88, 0);
      ctx.quadraticCurveTo(0, 78, -88, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(14, 6, 34, 0.82)';
      ctx.fill();
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    }
    case 'claw': {
      [-34, 0, 34].forEach((offset) => {
        ctx.beginPath();
        ctx.moveTo(offset, -88);
        ctx.quadraticCurveTo(offset - 24, -10, offset - 8, 86);
        ctx.quadraticCurveTo(offset + 12, 0, offset + 12, -88);
        ctx.closePath();
        ctx.fillStyle = primary;
        ctx.globalAlpha = 0.55;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 7;
        ctx.stroke();
      });
      break;
    }
    case 'flame': {
      ctx.beginPath();
      ctx.moveTo(0, -94);
      ctx.quadraticCurveTo(42, -34, 46, 6);
      ctx.quadraticCurveTo(48, 64, 0, 88);
      ctx.quadraticCurveTo(-48, 64, -46, 6);
      ctx.quadraticCurveTo(-40, -30, -18, -46);
      ctx.quadraticCurveTo(-12, -22, 0, -30);
      ctx.quadraticCurveTo(8, -62, 0, -94);
      ctx.closePath();
      ctx.fillStyle = 'rgba(31, 8, 0, 0.82)';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.quadraticCurveTo(24, 34, 16, 60);
      ctx.quadraticCurveTo(0, 76, -16, 60);
      ctx.quadraticCurveTo(-24, 34, 0, 6);
      ctx.closePath();
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'cloud': {
      ctx.beginPath();
      ctx.moveTo(-64, 26);
      ctx.quadraticCurveTo(-86, 0, -58, -14);
      ctx.quadraticCurveTo(-48, -56, -6, -48);
      ctx.quadraticCurveTo(26, -74, 52, -40);
      ctx.quadraticCurveTo(88, -36, 80, 6);
      ctx.quadraticCurveTo(78, 30, 48, 30);
      ctx.lineTo(-64, 30);
      ctx.closePath();
      ctx.fillStyle = 'rgba(18, 23, 36, 0.78)';
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.stroke();
      const bolts: [number, number, number][] = [
        [-38, 46, -56],
        [-6, 46, -20],
        [30, 46, 48],
      ];
      for (const [x1, y1, x2] of bolts) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, 86);
        ctx.lineWidth = 8;
        ctx.stroke();
      }
      break;
    }
  }

  return finishTexture(new THREE.CanvasTexture(canvas), 4);
}
