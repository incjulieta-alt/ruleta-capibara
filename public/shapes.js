(() => {
  'use strict';

  const THEMES = {
    capibara: {
      id: 'capibara',
      name: 'Capibara Clásico',
      defaultBg: '#f3e9d7',
      frameOuter: '#5b3722',
      frameInner: '#f7ecda',
      earInner: '#8c5a3c',
      pointerBody: '#e88b2e', // Mandarina / yuzu clásico de capibara
      pointerLeaf: '#4c8b45',
      pointerDot: '#fff6e8',
      hubBg: '#fff8ec',
      hubBorder: '#7c4d32',
      hubText: '#5b3722',
      accent: '#b66b3a',
      resultGlow: '#7c4d32',
      swatch: 'linear-gradient(135deg, #5b3722 0%, #9b6441 50%, #e4c39f 100%)',
      slices: [
        { bg: '#7b4b2f', text: '#fff8ee' },
        { bg: '#a9714b', text: '#fffaf2' },
        { bg: '#d8b088', text: '#3d2213' },
        { bg: '#5e3822', text: '#fff8ee' },
        { bg: '#c48d62', text: '#331c0f' },
        { bg: '#8d5b3c', text: '#fff8ee' }
      ]
    },
    caramelo: {
      id: 'caramelo',
      name: 'Caramelo Tibio',
      defaultBg: '#f6eadb',
      frameOuter: '#7c3f26',
      frameInner: '#fff4e6',
      earInner: '#b56542',
      pointerBody: '#d95d39',
      pointerLeaf: '#528246',
      pointerDot: '#fff5eb',
      hubBg: '#fff7ed',
      hubBorder: '#9c4f31',
      hubText: '#7c3f26',
      accent: '#d97742',
      resultGlow: '#9c4f31',
      swatch: 'linear-gradient(135deg, #7c3f26 0%, #d97742 52%, #f4c095 100%)',
      slices: [
        { bg: '#9b4a2b', text: '#fff7ef' },
        { bg: '#d47c4a', text: '#fffaf4' },
        { bg: '#f1c295', text: '#4a2111' },
        { bg: '#6e321d', text: '#fff7ef' },
        { bg: '#e39e6d', text: '#3f1c0e' },
        { bg: '#b86238', text: '#fff7ef' }
      ]
    },
    matcha: {
      id: 'matcha',
      name: 'Matcha y Avena',
      defaultBg: '#efe9dc',
      frameOuter: '#495b3c',
      frameInner: '#f7f4ea',
      earInner: '#788e64',
      pointerBody: '#d98a3c',
      pointerLeaf: '#3f6e3a',
      pointerDot: '#faf7f0',
      hubBg: '#fbf8f1',
      hubBorder: '#60774f',
      hubText: '#3b4c30',
      accent: '#6d8b58',
      resultGlow: '#495b3c',
      swatch: 'linear-gradient(135deg, #495b3c 0%, #84a56c 55%, #d6e2c3 100%)',
      slices: [
        { bg: '#5a734a', text: '#f9f8f2' },
        { bg: '#88a472', text: '#1f2b18' },
        { bg: '#cfdcb8', text: '#2a3721' },
        { bg: '#3e5233', text: '#f9f8f2' },
        { bg: '#a6be8f', text: '#1f2b18' },
        { bg: '#708b5c', text: '#f9f8f2' }
      ]
    },
    lavanda: {
      id: 'lavanda',
      name: 'Ciruela Suave',
      defaultBg: '#f3e8ee',
      frameOuter: '#5d2b53',
      frameInner: '#fbf2f7',
      earInner: '#8f4d82',
      pointerBody: '#c96bb8',
      pointerLeaf: '#5f8d58',
      pointerDot: '#fff6fb',
      hubBg: '#fff7fc',
      hubBorder: '#7c3c6f',
      hubText: '#5d2b53',
      accent: '#9b4d8c',
      resultGlow: '#6e2e61',
      swatch: 'linear-gradient(135deg, #5d2b53 0%, #9b4d8c 55%, #e5b8dc 100%)',
      slices: [
        { bg: '#6e3262', text: '#fff7fc' },
        { bg: '#9b558e', text: '#fff7fc' },
        { bg: '#dfb0d7', text: '#3a1433' },
        { bg: '#4b1f43', text: '#fff7fc' },
        { bg: '#ba7db0', text: '#2f0f29' },
        { bg: '#824076', text: '#fff7fc' }
      ]
    },
    noche: {
      id: 'noche',
      name: 'Noche Dorada',
      defaultBg: '#1c1926',
      frameOuter: '#d4a359',
      frameInner: '#2e293d',
      earInner: '#8a6938',
      pointerBody: '#f0b85b',
      pointerLeaf: '#67a86b',
      pointerDot: '#1c1926',
      hubBg: '#272235',
      hubBorder: '#d4a359',
      hubText: '#f5d28c',
      accent: '#e2ae59',
      resultGlow: '#e2ae59',
      swatch: 'linear-gradient(135deg, #1c1926 0%, #3d3556 55%, #e2ae59 100%)',
      slices: [
        { bg: '#2f2942', text: '#f7eedc' },
        { bg: '#493f66', text: '#f7eedc' },
        { bg: '#d6a55b', text: '#211926' },
        { bg: '#231e33', text: '#f7eedc' },
        { bg: '#635687', text: '#f7eedc' },
        { bg: '#e8c487', text: '#211926' }
      ]
    }
  };

  /**
   * Traza la silueta seleccionada centrada en (cx, cy) con radio base r.
   * Todas las formas mantienen buen volumen interno para leer las opciones con claridad.
   */
  function traceShapePath(ctx, shape, cx, cy, r) {
    ctx.beginPath();

    if (shape === 'capibara') {
      // Silueta simétrica y tierna de cabeza de capibara con orejitas redondeadas y mejillas gorditas
      const p = (x, y) => [cx + x * r, cy + y * r];

      ctx.moveTo(...p(0, -0.78));
      // Frente hacia oreja derecha
      ctx.bezierCurveTo(...p(0.18, -0.78), ...p(0.30, -0.76), ...p(0.38, -0.71));
      // Oreja derecha (redondita y característica)
      ctx.bezierCurveTo(...p(0.46, -0.95), ...p(0.75, -0.94), ...p(0.76, -0.66));
      ctx.bezierCurveTo(...p(0.76, -0.56), ...p(0.72, -0.49), ...p(0.72, -0.44));
      // Mejilla derecha amplia y tierna
      ctx.bezierCurveTo(...p(0.95, -0.22), ...p(1.01, 0.14), ...p(0.90, 0.48));
      // Mandíbula / hocico suave inferior derecho
      ctx.bezierCurveTo(...p(0.80, 0.78), ...p(0.45, 0.90), ...p(0, 0.90));
      // Mandíbula / hocico suave inferior izquierdo (espejo)
      ctx.bezierCurveTo(...p(-0.45, 0.90), ...p(-0.80, 0.78), ...p(-0.90, 0.48));
      // Mejilla izquierda
      ctx.bezierCurveTo(...p(-1.01, 0.14), ...p(-0.95, -0.22), ...p(-0.72, -0.44));
      // Oreja izquierda
      ctx.bezierCurveTo(...p(-0.72, -0.49), ...p(-0.76, -0.56), ...p(-0.76, -0.66));
      ctx.bezierCurveTo(...p(-0.75, -0.94), ...p(-0.46, -0.95), ...p(-0.38, -0.71));
      // Vuelta a la frente
      ctx.bezierCurveTo(...p(-0.30, -0.76), ...p(-0.18, -0.78), ...p(0, -0.78));
      ctx.closePath();
      return;
    }

    if (shape === 'cuadrado') {
      // Cuadrado suave (squircle elegante)
      const s = r * 0.88;
      const rad = r * 0.22;
      const x = cx - s;
      const y = cy - s;
      const w = s * 2;
      const h = s * 2;
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
      return;
    }

    if (shape === 'diamante') {
      // Diamante / rombo con vértices suavemente biselados
      const d = r * 0.98;
      const k = r * 0.14;
      ctx.moveTo(cx, cy - d);
      ctx.quadraticCurveTo(cx + k * 0.5, cy - d, cx + k, cy - d + k);
      ctx.lineTo(cx + d - k, cy - k);
      ctx.quadraticCurveTo(cx + d, cy, cx + d - k, cy + k);
      ctx.lineTo(cx + k, cy + d - k);
      ctx.quadraticCurveTo(cx, cy + d, cx - k, cy + d - k);
      ctx.lineTo(cx - d + k, cy + k);
      ctx.quadraticCurveTo(cx - d, cy, cx - d + k, cy - k);
      ctx.lineTo(cx - k, cy - d + k);
      ctx.quadraticCurveTo(cx - k * 0.5, cy - d, cx, cy - d);
      ctx.closePath();
      return;
    }

    if (shape === 'corazon') {
      // Corazón amplio y balanceado
      const p = (x, y) => [cx + x * r, cy + y * r];
      ctx.moveTo(...p(0, -0.58));
      ctx.bezierCurveTo(...p(0.26, -0.96), ...p(0.98, -0.84), ...p(0.96, -0.20));
      ctx.bezierCurveTo(...p(0.94, 0.34), ...p(0.42, 0.72), ...p(0, 0.96));
      ctx.bezierCurveTo(...p(-0.42, 0.72), ...p(-0.94, 0.34), ...p(-0.96, -0.20));
      ctx.bezierCurveTo(...p(-0.98, -0.84), ...p(-0.26, -0.96), ...p(0, -0.58));
      ctx.closePath();
      return;
    }

    // Por defecto: Círculo clásico
    ctx.arc(cx, cy, r * 0.94, 0, Math.PI * 2);
    ctx.closePath();
  }

  /**
   * Dibuja detalles decorativos propios de cada silueta (orejitas internas del capibara,
   * marco doble, brillos sutiles y puntadas cálidas).
   */
  function drawShapeFrameAndDetails(ctx, shape, cx, cy, r, theme) {
    // 1. Sombra interior sutil dentro del contorno
    ctx.save();
    traceShapePath(ctx, shape, cx, cy, r);
    ctx.clip();
    traceShapePath(ctx, shape, cx, cy, r);
    ctx.strokeStyle = 'rgba(32, 16, 8, 0.22)';
    ctx.lineWidth = Math.max(8, r * 0.055);
    ctx.stroke();
    ctx.restore();

    // 2. Marco interior claro (crema/beige)
    ctx.save();
    traceShapePath(ctx, shape, cx, cy, r * 1.008);
    ctx.strokeStyle = theme.frameInner;
    ctx.lineWidth = Math.max(10, r * 0.068);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // 3. Contorno exterior marrón/principal bien definido
    traceShapePath(ctx, shape, cx, cy, r * 1.032);
    ctx.strokeStyle = theme.frameOuter;
    ctx.lineWidth = Math.max(5, r * 0.032);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // 4. Detalles ilustrados exclusivos del Capibara
    if (shape === 'capibara') {
      const p = (x, y) => [cx + x * r, cy + y * r];

      // Interiores de las orejitas
      ctx.save();
      ctx.fillStyle = theme.frameOuter;
      ctx.globalAlpha = 0.85;

      // Oreja izquierda interior
      ctx.beginPath();
      ctx.ellipse(...p(-0.57, -0.68), r * 0.105, r * 0.078, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // Oreja derecha interior
      ctx.beginPath();
      ctx.ellipse(...p(0.57, -0.68), r * 0.105, r * 0.078, 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Toque interior más suave en orejas
      ctx.fillStyle = theme.earInner;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(...p(-0.57, -0.67), r * 0.062, r * 0.044, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(...p(0.57, -0.67), r * 0.062, r * 0.044, 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Dos patitas/huellitas decorativas sutiles en la base del marco
      ctx.fillStyle = theme.frameOuter;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.ellipse(...p(-0.42, 0.90), r * 0.10, r * 0.052, 0.12, 0, Math.PI * 2);
      ctx.ellipse(...p(0.42, 0.90), r * 0.10, r * 0.052, -0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.frameInner;
      ctx.beginPath();
      ctx.ellipse(...p(-0.42, 0.895), r * 0.06, r * 0.026, 0.12, 0, Math.PI * 2);
      ctx.ellipse(...p(0.42, 0.895), r * 0.06, r * 0.026, -0.12, 0, Math.PI * 2);
      ctx.fill();

      // Dos puntitos cálidos de rubor en el borde de las mejillas
      ctx.fillStyle = '#e8997a';
      ctx.globalAlpha = 0.52;
      ctx.beginPath();
      ctx.ellipse(...p(-0.88, 0.25), r * 0.042, r * 0.026, 0.2, 0, Math.PI * 2);
      ctx.ellipse(...p(0.88, 0.25), r * 0.042, r * 0.026, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Detalles sutiles de esquinas para Cuadrado y Diamante
    if (shape === 'cuadrado' || shape === 'diamante') {
      ctx.save();
      ctx.strokeStyle = theme.frameOuter;
      ctx.globalAlpha = 0.28;
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 2;
      traceShapePath(ctx, shape, cx, cy, r * 0.975);
      ctx.stroke();
      ctx.restore();
    }
  }

  window.RuletaShapes = {
    THEMES,
    traceShapePath,
    drawShapeFrameAndDetails
  };
})();
