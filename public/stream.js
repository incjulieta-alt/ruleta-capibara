(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const POINTER_ANGLE = -Math.PI / 2;
  const { THEMES, traceShapePath, drawShapeFrameAndDetails } = window.RuletaShapes;

  const FRICTION_PRESETS = {
    1: { exp: 0.42, linear: 0.14 },
    2: { exp: 0.58, linear: 0.19 },
    3: { exp: 0.78, linear: 0.25 },
    4: { exp: 1.05, linear: 0.34 },
    5: { exp: 1.4, linear: 0.46 }
  };

  // DOM
  const wheelStage = document.getElementById('wheelStage');
  const wheelCanvas = document.getElementById('wheelCanvas');
  const ctx = wheelCanvas.getContext('2d');
  const confettiCanvas = document.getElementById('confettiCanvas');
  const confettiCtx = confettiCanvas.getContext('2d');
  const pointerEl = document.getElementById('pointer');
  const hubLabelEl = document.getElementById('hubLabel');
  const gestureHintEl = document.getElementById('gestureHint');
  const resultStage = document.getElementById('resultStage');
  const resultTextEl = document.getElementById('resultText');
  const handVideo = document.getElementById('handVideo');

  // Estado sincronizado desde el servidor
  let state = {
    shape: 'capibara',
    themeId: 'capibara',
    bgColor: '#f3e9d7',
    hubText: '✿',
    frictionLevel: 3,
    soundEnabled: true,
    proportionalSlices: true,
    handCameraEnabled: false,
    resultStyle: 'ribbon',
    options: [
      { id: 'opt-1', text: 'Baile Macarena', active: true, weight: 2 },
      { id: 'opt-2', text: 'Cerrar sin guardar', active: true, weight: 1 },
      { id: 'opt-3', text: 'Estar parada sin hablar 1 min', active: true, weight: 2 },
      { id: 'opt-4', text: 'Colocar algo que pida el chat', active: true, weight: 3 }
    ]
  };

  // Física de giro
  let wheelAngle = Math.PI / 5;
  let angularVelocity = 0;
  let isDragging = false;
  let isSpinning = false;
  let spinEligibleForResult = false;
  let activePointerId = null;
  let lastPointerAngle = 0;
  let totalDragAngle = 0;
  let velocitySamples = [];
  let lastSliceIndex = -1;
  let hintDismissed = false;

  // Resorte del puntero
  let pointerTilt = 0;
  let pointerVel = 0;

  // Confeti
  let confettiParticles = [];

  // Audio Web API
  let audioCtx = null;
  function ensureAudio() {
    if (!state.soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTick(speed = 5) {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const freq = 420 + Math.min(Math.abs(speed), 24) * 16;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.036);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch (_) {}
  }

  function playWinChime() {
    const ac = ensureAudio();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        const t = now + i * 0.08;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.12, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    } catch (_) {}
  }

  // Opciones activas y geometría ponderada (probabilidades)
  function getActiveSlices() {
    const active = (state.options || []).filter((o) => o.active && o.text.trim().length > 0);
    if (active.length === 0) {
      return [{ text: 'Agrega opciones en el panel', weight: 1, start: 0, end: TAU, span: TAU }];
    }

    const totalWeight = state.proportionalSlices
      ? active.reduce((acc, o) => acc + Math.max(1, Number(o.weight) || 1), 0)
      : active.length;

    let cursor = 0;
    return active.map((o) => {
      const w = state.proportionalSlices ? Math.max(1, Number(o.weight) || 1) : 1;
      const span = (w / totalWeight) * TAU;
      const slice = { ...o, start: cursor, end: cursor + span, span };
      cursor += span;
      return slice;
    });
  }

  function getSliceIndexAtAngle(angle, slices) {
    if (!slices.length) return 0;
    const rel = (((POINTER_ANGLE - angle) % TAU) + TAU) % TAU;
    for (let i = 0; i < slices.length; i++) {
      if (rel >= slices[i].start && rel < slices[i].end) return i;
    }
    return slices.length - 1;
  }

  function getTheme() {
    return THEMES[state.themeId] || THEMES.capibara;
  }

  function applyStateVisuals() {
    const theme = getTheme();
    const root = document.documentElement;
    root.style.setProperty('--bg-color', state.bgColor || theme.defaultBg);
    root.style.setProperty('--frame-outer', theme.frameOuter);
    root.style.setProperty('--frame-inner', theme.frameInner);
    root.style.setProperty('--pointer-body', theme.pointerBody);
    root.style.setProperty('--pointer-leaf', theme.pointerLeaf);
    root.style.setProperty('--pointer-dot', theme.pointerDot);
    root.style.setProperty('--hub-bg', theme.hubBg);
    root.style.setProperty('--hub-border', theme.hubBorder);
    root.style.setProperty('--hub-text', theme.hubText);
    root.style.setProperty('--accent', theme.accent);
    root.style.setProperty('--result-glow', theme.resultGlow);

    wheelStage.dataset.shape = state.shape || 'capibara';
    hubLabelEl.textContent = state.hubText || '';

    resultStage.classList.toggle('style-floating', state.resultStyle === 'floating');

    if (state.handCameraEnabled) {
      startHandCamera();
    } else {
      stopHandCamera();
    }

    drawWheel();
  }

  // Canvas HDPI
  let canvasSize = 560;
  function resizeCanvases() {
    const rect = wheelCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvasSize = Math.max(220, Math.round(rect.width));
    wheelCanvas.width = Math.round(canvasSize * dpr);
    wheelCanvas.height = Math.round(canvasSize * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    confettiCanvas.width = Math.round(window.innerWidth * dpr);
    confettiCanvas.height = Math.round(window.innerHeight * dpr);
    confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    drawWheel();
  }

  function drawSliceLabel(text, radius, sliceSpan, color) {
    const clean = text.trim();
    if (!clean) return;

    const innerMargin = radius * 0.25;
    const outerMargin = radius * 0.74;
    const maxWidth = outerMargin - innerMargin;

    let fontSize = Math.min(radius * 0.072, Math.max(11, radius * sliceSpan * 0.22));
    if (sliceSpan > 1.2) fontSize = Math.min(radius * 0.068, 21);

    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${fontSize}px 'Fredoka', sans-serif`;

    if (ctx.measureText(clean).width <= maxWidth) {
      ctx.fillText(clean, outerMargin, 0);
      return;
    }

    // Dividir en 2 líneas si hay espacio angular
    if (sliceSpan >= 0.42 && clean.includes(' ')) {
      const words = clean.split(/\s+/);
      let line1 = '';
      let line2 = '';
      let bestDiff = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' ');
        const b = words.slice(i).join(' ');
        const diff = Math.abs(a.length - b.length);
        if (diff < bestDiff) {
          bestDiff = diff;
          line1 = a;
          line2 = b;
        }
      }

      const smaller = Math.max(10, fontSize * 0.85);
      ctx.font = `600 ${smaller}px 'Fredoka', sans-serif`;
      const fit = (str) => {
        let s = str;
        while (s.length > 3 && ctx.measureText(s + '…').width > maxWidth) s = s.slice(0, -1);
        return s === str ? s : s.trimEnd() + '…';
      };

      const lh = smaller * 1.15;
      ctx.fillText(fit(line1), outerMargin, -lh * 0.52);
      ctx.fillText(fit(line2), outerMargin, lh * 0.52);
      return;
    }

    while (fontSize > 10 && ctx.measureText(clean).width > maxWidth) {
      fontSize -= 1;
      ctx.font = `600 ${fontSize}px 'Fredoka', sans-serif`;
    }

    let finalText = clean;
    if (ctx.measureText(finalText).width > maxWidth) {
      while (finalText.length > 3 && ctx.measureText(finalText + '…').width > maxWidth) {
        finalText = finalText.slice(0, -1);
      }
      finalText = finalText.trimEnd() + '…';
    }
    ctx.fillText(finalText, outerMargin, 0);
  }

  function drawWheel() {
    const size = canvasSize;
    const cx = size / 2;
    const cy = size / 2;
    const shapeRadius = size * 0.445;
    const sliceRadius = shapeRadius * 1.18; // Sobrepasa el clip para llenar toda la silueta sin huecos
    const theme = getTheme();
    const slices = getActiveSlices();
    const shape = state.shape || 'capibara';

    ctx.clearRect(0, 0, size, size);

    // 1. Recortar el contenido giratorio dentro de la silueta (Capibara, Círculo, Cuadrado, Diamante, Corazón)
    ctx.save();
    traceShapePath(ctx, shape, cx, cy, shapeRadius);
    ctx.clip();

    const palette = theme.slices;
    for (let i = 0; i < slices.length; i++) {
      const s = slices[i];
      const start = wheelAngle + s.start;
      const end = wheelAngle + s.end;
      const colorPair = palette[i % palette.length];

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, sliceRadius, start, end);
      ctx.closePath();
      ctx.fillStyle = colorPair.bg;
      ctx.fill();

      // Línea divisoria cálida
      ctx.strokeStyle = 'rgba(255, 248, 236, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Texto de la porción
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + s.span / 2);
      drawSliceLabel(s.text, shapeRadius, s.span, colorPair.text);
      ctx.restore();
    }

    // Pines decorativos sobre un anillo interior para dar sensación mecánica al girar
    const pegRing = shapeRadius * 0.78;
    const pegSize = Math.max(3, size * 0.0082);
    for (let i = 0; i < slices.length; i++) {
      const a = wheelAngle + slices[i].start;
      const px = cx + Math.cos(a) * pegRing;
      const py = cy + Math.sin(a) * pegRing;
      ctx.beginPath();
      ctx.arc(px, py, pegSize, 0, TAU);
      ctx.fillStyle = theme.frameInner;
      ctx.shadowColor = 'rgba(42, 20, 8, 0.35)';
      ctx.shadowBlur = 4;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();

    // 2. Marco ilustrado y detalles propios de la silueta (orejitas, patitas, contorno doble)
    drawShapeFrameAndDetails(ctx, shape, cx, cy, shapeRadius, theme);
  }

  // Utilidades de arrastre manual con la mano/mouse
  function normalizeDelta(delta) {
    while (delta > Math.PI) delta -= TAU;
    while (delta < -Math.PI) delta += TAU;
    return delta;
  }

  function getPointerAngleFromEvent(e) {
    const rect = wheelCanvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(e.clientY - cy, e.clientX - cx);
  }

  function isInsideWheel(e) {
    const rect = wheelCanvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const r = rect.width * 0.48;
    return dx * dx + dy * dy <= r * r;
  }

  function checkPegCrossing(velForEffect) {
    const slices = getActiveSlices();
    const idx = getSliceIndexAtAngle(wheelAngle, slices);
    if (lastSliceIndex !== -1 && idx !== lastSliceIndex) {
      const dir = velForEffect >= 0 ? -1 : 1;
      const impulse = Math.min(28, 7 + Math.abs(velForEffect) * 1.45);
      pointerVel += dir * impulse * 18;
      playTick(velForEffect);
    }
    lastSliceIndex = idx;
  }

  wheelCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (!isInsideWheel(e)) return;

    hideResult();
    ensureAudio();

    isDragging = true;
    isSpinning = false;
    spinEligibleForResult = false;
    angularVelocity = 0;
    activePointerId = e.pointerId;
    lastPointerAngle = getPointerAngleFromEvent(e);
    totalDragAngle = 0;
    velocitySamples = [];
    lastSliceIndex = getSliceIndexAtAngle(wheelAngle, getActiveSlices());

    wheelCanvas.classList.add('grabbing');
    wheelCanvas.setPointerCapture(e.pointerId);
  });

  wheelCanvas.addEventListener('pointermove', (e) => {
    if (!isDragging || e.pointerId !== activePointerId) return;

    const now = performance.now();
    const currAngle = getPointerAngleFromEvent(e);
    const dAngle = normalizeDelta(currAngle - lastPointerAngle);
    lastPointerAngle = currAngle;

    if (Math.abs(dAngle) > 0.0001) {
      wheelAngle = (wheelAngle + dAngle) % TAU;
      totalDragAngle += Math.abs(dAngle);

      velocitySamples.push({ time: now, dAngle });
      const cutoff = now - 95;
      while (velocitySamples.length > 0 && velocitySamples[0].time < cutoff) {
        velocitySamples.shift();
      }

      checkPegCrossing(dAngle * 60);

      if (!hintDismissed && totalDragAngle > 0.14) {
        hintDismissed = true;
        gestureHintEl.classList.add('hidden');
      }
    }
  });

  function handlePointerRelease(e) {
    if (!isDragging || e.pointerId !== activePointerId) return;

    isDragging = false;
    wheelCanvas.classList.remove('grabbing');
    if (wheelCanvas.hasPointerCapture(e.pointerId)) {
      wheelCanvas.releasePointerCapture(e.pointerId);
    }
    activePointerId = null;

    const now = performance.now();
    const cutoff = now - 95;
    velocitySamples = velocitySamples.filter((s) => s.time >= cutoff);

    const lastSample = velocitySamples[velocitySamples.length - 1];
    if (!lastSample || now - lastSample.time > 85) {
      if (totalDragAngle < 0.06) pulseHint();
      return;
    }

    let sumAngle = 0;
    for (const s of velocitySamples) sumAngle += s.dAngle;
    const spanSec = Math.max((now - velocitySamples[0].time) / 1000, 0.016);
    let releaseVelocity = Math.max(-28, Math.min(28, sumAngle / spanSec));

    // Solo gira si hubo un impulso real (un clic simple no gira)
    if (Math.abs(releaseVelocity) >= 1.15) {
      launchSpin(releaseVelocity, Math.abs(releaseVelocity) >= 1.7 || totalDragAngle >= 0.45);
    } else if (totalDragAngle < 0.06) {
      pulseHint();
    }
  }

  wheelCanvas.addEventListener('pointerup', handlePointerRelease);
  wheelCanvas.addEventListener('pointercancel', handlePointerRelease);

  function launchSpin(velocity, eligible = true) {
    hideResult();
    angularVelocity = velocity;
    isSpinning = true;
    spinEligibleForResult = eligible;
    hintDismissed = true;
    gestureHintEl.classList.add('hidden');
  }

  let hintTimeout = null;
  function pulseHint() {
    gestureHintEl.classList.remove('hidden');
    clearTimeout(hintTimeout);
    hintTimeout = setTimeout(() => {
      if (hintDismissed) gestureHintEl.classList.add('hidden');
    }, 2200);
  }

  // =========================================================
  // MODO OPCIONAL: DARLE CON LA MANO FRENTE A LA CÁMARA
  // =========================================================
  let camStream = null;
  let camInterval = null;
  let prevFrame = null;
  let lastHandTrigger = 0;
  const motionCanvas = document.createElement('canvas');
  motionCanvas.width = 64;
  motionCanvas.height = 48;
  const motionCtx = motionCanvas.getContext('2d', { willReadFrequently: true });

  async function startHandCamera() {
    if (camStream || !navigator.mediaDevices?.getUserMedia) return;
    try {
      camStream = await navigator.mediaDevices.getUserMedia({
        video: { width: 160, height: 120, facingMode: 'user' },
        audio: false
      });
      handVideo.srcObject = camStream;
      await handVideo.play();

      prevFrame = null;
      camInterval = setInterval(() => {
        if (handVideo.readyState < 2 || isDragging) return;
        motionCtx.drawImage(handVideo, 0, 0, 64, 48);
        const curr = motionCtx.getImageData(0, 0, 64, 48).data;

        if (prevFrame) {
          let leftEnergy = 0;
          let rightEnergy = 0;
          let totalDiff = 0;
          for (let y = 0; y < 48; y += 2) {
            for (let x = 0; x < 64; x += 2) {
              const i = (y * 64 + x) * 4;
              const diff = Math.abs(curr[i] - prevFrame[i]) +
                           Math.abs(curr[i + 1] - prevFrame[i + 1]) +
                           Math.abs(curr[i + 2] - prevFrame[i + 2]);
              if (diff > 75) {
                totalDiff += diff;
                if (x < 32) leftEnergy += diff;
                else rightEnergy += diff;
              }
            }
          }

          const now = performance.now();
          if (totalDiff > 24000 && now - lastHandTrigger > 1100) {
            lastHandTrigger = now;
            const dir = rightEnergy >= leftEnergy ? 1 : -1;
            const strength = Math.min(30, 12 + (totalDiff - 24000) / 4200);
            ensureAudio();
            launchSpin(dir * strength, true);
          }
        }
        prevFrame = new Uint8ClampedArray(curr);
      }, 90);
    } catch (_) {
      // Si el usuario no concede permiso de cámara, seguimos solo con arrastre táctil/mouse
    }
  }

  function stopHandCamera() {
    if (camInterval) {
      clearInterval(camInterval);
      camInterval = null;
    }
    if (camStream) {
      camStream.getTracks().forEach((t) => t.stop());
      camStream = null;
    }
    prevFrame = null;
  }

  // Confeti cálido y orgánico
  function launchConfetti() {
    const theme = getTheme();
    const colors = [
      theme.pointerBody,
      theme.pointerLeaf,
      theme.frameOuter,
      '#fff8ec',
      ...theme.slices.map((s) => s.bg)
    ];

    confettiParticles = [];
    for (let i = 0; i < 85; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const spd = 320 + Math.random() * 520;
      confettiParticles.push({
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 100,
        y: window.innerHeight * 0.48,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 110,
        size: 6 + Math.random() * 7,
        round: i % 3 === 0,
        color: colors[i % colors.length],
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 10,
        life: 1
      });
    }
  }

  function updateConfetti(dt) {
    if (confettiParticles.length === 0) return;
    confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (let i = confettiParticles.length - 1; i >= 0; i--) {
      const p = confettiParticles[i];
      p.vy += 940 * dt;
      p.vx *= 0.992;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.life -= dt * 0.4;

      if (p.life <= 0 || p.y > window.innerHeight + 30) {
        confettiParticles.splice(i, 1);
        continue;
      }

      confettiCtx.save();
      confettiCtx.globalAlpha = Math.max(0, Math.min(1, p.life));
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.fillStyle = p.color;
      if (p.round) {
        confettiCtx.beginPath();
        confettiCtx.ellipse(0, 0, p.size * 0.6, p.size * 0.35, 0, 0, TAU);
        confettiCtx.fill();
      } else {
        confettiCtx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
      }
      confettiCtx.restore();
    }

    if (confettiParticles.length === 0) {
      confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  const IS_FILE_MODE = window.location.protocol === 'file:';
  const LS_STATE_KEY = 'ruleta_capibara_state_v1';
  const LS_SPIN_KEY = 'ruleta_capibara_spin_v1';

  // Resultado orgánico (sin cuadro)
  function showResult(slice) {
    resultTextEl.textContent = slice.text;
    resultStage.hidden = false;
    playWinChime();
    launchConfetti();

    if (IS_FILE_MODE) {
      try {
        const raw = localStorage.getItem(LS_STATE_KEY);
        const saved = raw ? JSON.parse(raw) : { ...state };
        const history = [{ text: slice.text, at: Date.now() }, ...(saved.history || [])].slice(0, 25);
        const next = { ...saved, history, updatedAt: Date.now() };
        localStorage.setItem(LS_STATE_KEY, JSON.stringify(next));
      } catch (_) {}
      return;
    }

    // Guardar en historial del servidor para que el panel lo vea en tiempo real
    fetch('/api/result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: slice.text })
    }).catch(() => {});
  }

  function hideResult() {
    resultStage.hidden = true;
  }

  resultStage.addEventListener('click', hideResult);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideResult();
  });

  // =========================================================
  // SINCRONIZACIÓN EN TIEMPO REAL CON EL PANEL (SSE + POLLING)
  // =========================================================
  let lastHandledSpinSeq = -1;
  let lastSyncedUpdatedAt = 0;

  function handleRemoteSpin(data) {
    if (!data || typeof data.angle !== 'number') return;
    if (typeof data.seq === 'number') {
      if (data.seq <= lastHandledSpinSeq) return;
      lastHandledSpinSeq = data.seq;
    }

    if (data.dragOnly) {
      hideResult();
      isSpinning = false;
      angularVelocity = 0;
      wheelAngle = data.angle;
      checkPegCrossing(data.velocity || 6);
    } else if (typeof data.velocity === 'number' && Math.abs(data.velocity) >= 1.15) {
      wheelAngle = data.angle;
      ensureAudio();
      launchSpin(data.velocity, true);
    }
  }

  function applyRemoteState(data, isInitial = false) {
    if (!data) return;
    if (data.lastSpin && typeof data.lastSpin.seq === 'number') {
      if (isInitial) {
        // Al cargar por primera vez, no repetir un giro viejo
        lastHandledSpinSeq = data.lastSpin.seq;
      } else if (data.lastSpin.seq > lastHandledSpinSeq) {
        handleRemoteSpin(data.lastSpin);
      }
    }

    if (isInitial || !data.updatedAt || data.updatedAt !== lastSyncedUpdatedAt) {
      lastSyncedUpdatedAt = data.updatedAt || Date.now();
      state = { ...state, ...data };
      applyStateVisuals();
    }
  }

  function connectSync() {
    if (IS_FILE_MODE) {
      const readLocal = (isInitial) => {
        try {
          const rawState = localStorage.getItem(LS_STATE_KEY);
          if (rawState) applyRemoteState(JSON.parse(rawState), isInitial);
          const rawSpin = localStorage.getItem(LS_SPIN_KEY);
          if (rawSpin) {
            const spinData = JSON.parse(rawSpin);
            if (isInitial) {
              lastHandledSpinSeq = spinData.seq || 0;
            } else {
              handleRemoteSpin(spinData);
            }
          }
        } catch (_) {}
      };

      readLocal(true);
      window.addEventListener('storage', (e) => {
        if (e.key === LS_STATE_KEY || e.key === LS_SPIN_KEY) readLocal(false);
      });
      setInterval(() => readLocal(false), 180);
      return;
    }

    fetch('/api/state?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => applyRemoteState(data, true))
      .catch(() => {});

    // Respaldo rápido cada 300ms por si TikTok LIVE Studio o el túnel bloquean SSE
    setInterval(() => {
      fetch('/api/state?t=' + Date.now(), { cache: 'no-store' })
        .then((r) => r.json())
        .then((data) => applyRemoteState(data, false))
        .catch(() => {});
    }, 300);

    try {
      const es = new EventSource('/api/events');
      es.addEventListener('state', (e) => {
        try {
          applyRemoteState(JSON.parse(e.data), false);
        } catch (_) {}
      });

      es.addEventListener('spin-sync', (e) => {
        try {
          handleRemoteSpin(JSON.parse(e.data));
        } catch (_) {}
      });

      es.addEventListener('nudge', (e) => {
        try {
          const { velocity } = JSON.parse(e.data);
          if (typeof velocity === 'number' && Math.abs(velocity) > 1) {
            ensureAudio();
            launchSpin(velocity, true);
          }
        } catch (_) {}
      });
    } catch (_) {}
  }

  // Bucle de animación
  let lastFrameTime = performance.now();
  function tick(now) {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    if (isSpinning) {
      const preset = FRICTION_PRESETS[state.frictionLevel] || FRICTION_PRESETS[3];
      angularVelocity *= Math.exp(-preset.exp * dt);
      const sign = Math.sign(angularVelocity);
      const nextMag = Math.max(0, Math.abs(angularVelocity) - preset.linear * dt);
      angularVelocity = sign * nextMag;

      wheelAngle = (wheelAngle + angularVelocity * dt) % TAU;
      checkPegCrossing(angularVelocity);

      if (Math.abs(angularVelocity) < 0.04) {
        angularVelocity = 0;
        isSpinning = false;
        if (spinEligibleForResult) {
          spinEligibleForResult = false;
          const slices = getActiveSlices();
          const idx = getSliceIndexAtAngle(wheelAngle, slices);
          showResult(slices[idx]);
        }
      }
    }

    // Resorte amortiguado del puntero
    const accel = -260 * pointerTilt - 16 * pointerVel;
    pointerVel += accel * dt;
    pointerTilt += pointerVel * dt;
    pointerTilt = Math.max(-36, Math.min(36, pointerTilt));

    if (Math.abs(pointerTilt) > 0.05 || Math.abs(pointerVel) > 0.05) {
      pointerEl.style.transform = `translateX(-50%) rotate(${pointerTilt.toFixed(2)}deg)`;
    } else if (pointerTilt !== 0) {
      pointerTilt = 0;
      pointerVel = 0;
      pointerEl.style.transform = 'translateX(-50%) rotate(0deg)';
    }

    drawWheel();
    updateConfetti(dt);
    requestAnimationFrame(tick);
  }

  // Arranque
  applyStateVisuals();
  resizeCanvases();
  connectSync();

  const ro = new ResizeObserver(resizeCanvases);
  ro.observe(wheelStage);
  window.addEventListener('resize', resizeCanvases);

  requestAnimationFrame(tick);
})();
