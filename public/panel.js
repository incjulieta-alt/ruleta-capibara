(() => {
  'use strict';

  const { THEMES, traceShapePath, drawShapeFrameAndDetails } = window.RuletaShapes;
  const TAU = Math.PI * 2;

  const FRICTION_LABELS = {
    1: 'Muy baja (giro largo)',
    2: 'Baja',
    3: 'Media',
    4: 'Alta',
    5: 'Muy alta (frena rápido)'
  };

  // DOM
  const syncPill = document.getElementById('syncPill');
  const syncText = document.getElementById('syncText');
  const forceSyncBtn = document.getElementById('forceSyncBtn');
  const copyLinkBtn = document.getElementById('copyLinkBtn');
  const activeCountPill = document.getElementById('activeCountPill');
  const addOptionForm = document.getElementById('addOptionForm');
  const newOptionText = document.getElementById('newOptionText');
  const newOptionWeight = document.getElementById('newOptionWeight');
  const optionsList = document.getElementById('optionsList');
  const proportionalToggle = document.getElementById('proportionalToggle');
  const equalWeightsBtn = document.getElementById('equalWeightsBtn');
  const shapeGrid = document.getElementById('shapeGrid');
  const themeGrid = document.getElementById('themeGrid');
  const bgColorPicker = document.getElementById('bgColorPicker');
  const hubTextInput = document.getElementById('hubTextInput');
  const resultStyleSegmented = document.getElementById('resultStyleSegmented');
  const frictionRange = document.getElementById('frictionRange');
  const frictionLabel = document.getElementById('frictionLabel');
  const soundToggle = document.getElementById('soundToggle');
  const handCameraToggle = document.getElementById('handCameraToggle');
  const historyList = document.getElementById('historyList');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const toastEl = document.getElementById('toast');
  const miniWheelCanvas = document.getElementById('miniWheelCanvas');
  const miniCtx = miniWheelCanvas.getContext('2d');
  const miniHub = document.getElementById('miniHub');
  const miniSpinNote = document.getElementById('miniSpinNote');

  const IS_FILE_MODE = window.location.protocol === 'file:';
  const LS_STATE_KEY = 'ruleta_capibara_state_v1';
  const LS_SPIN_KEY = 'ruleta_capibara_spin_v1';
  const LS_BACKUP_KEY = 'ruleta_capibara_panel_backup_v1';

  const DEFAULT_LOCAL_STATE = {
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
      { id: 'opt-4', text: 'Colocar algo que pida el chat', active: true, weight: 3 },
      { id: 'opt-5', text: 'Saludar con voz de caricatura', active: false, weight: 1 }
    ],
    history: [],
    updatedAt: Date.now()
  };

  let state = null;
  let saveTimer = null;
  let localSpinSeq = 0;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      toastEl.hidden = true;
    }, 2200);
  }

  function saveLocalBackup(s) {
    try {
      localStorage.setItem(LS_BACKUP_KEY, JSON.stringify(s));
    } catch (_) {}
  }

  function loadLocalBackup() {
    try {
      const raw = localStorage.getItem(LS_BACKUP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function pushState(patch, immediate = false, skipRender = false) {
    if (!state) return;
    state = { ...state, ...patch, updatedAt: Date.now() };
    saveLocalBackup(state);
    if (!skipRender) render();

    if (IS_FILE_MODE) {
      try {
        localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
      } catch (_) {}
      return;
    }

    clearTimeout(saveTimer);
    const send = () => {
      syncText.textContent = 'Guardando...';
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      })
        .then((r) => {
          if (r.ok) {
            syncPill.classList.add('online');
            syncText.textContent = 'Guardado y sincronizado';
          }
        })
        .catch(() => {
          syncPill.classList.remove('online');
          syncText.textContent = 'Sin conexión (guardado local)';
        });
    };

    if (immediate) send();
    else saveTimer = setTimeout(send, 180);
  }

  function renderThemeSwatches() {
    themeGrid.innerHTML = '';
    Object.values(THEMES).forEach((theme) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-swatch' + (state.themeId === theme.id ? ' active' : '');
      btn.style.background = theme.swatch;
      btn.title = theme.name;
      btn.addEventListener('click', () => {
        pushState({ themeId: theme.id, bgColor: theme.defaultBg }, true);
      });
      themeGrid.appendChild(btn);
    });
  }

  function renderOptions() {
    const options = state.options || [];
    const activeOptions = options.filter((o) => o.active);
    const totalWeight = state.proportionalSlices
      ? activeOptions.reduce((sum, o) => sum + Math.max(1, Number(o.weight) || 1), 0)
      : activeOptions.length;

    activeCountPill.textContent = `${activeOptions.length} de ${options.length} activas`;

    optionsList.innerHTML = '';

    options.forEach((opt, idx) => {
      const row = document.createElement('div');
      row.className = 'option-row' + (opt.active ? '' : ' inactive');

      const check = document.createElement('input');
      check.type = 'checkbox';
      check.className = 'opt-check';
      check.checked = opt.active;
      check.title = opt.active ? 'Desactivar opción' : 'Activar opción';
      check.addEventListener('change', () => {
        const next = state.options.map((item, i) =>
          i === idx ? { ...item, active: check.checked } : item
        );
        pushState({ options: next }, true);
      });

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'opt-text-input';
      input.value = opt.text;
      input.maxLength = 120;
      input.addEventListener('input', () => {
        const val = input.value.trim();
        if (!val) return;
        const next = state.options.map((item, i) =>
          i === idx ? { ...item, text: val } : item
        );
        pushState({ options: next }, false, true);
      });
      input.addEventListener('change', () => {
        const val = input.value.trim();
        if (!val) {
          input.value = opt.text;
          return;
        }
        const next = state.options.map((item, i) =>
          i === idx ? { ...item, text: val } : item
        );
        pushState({ options: next }, true, true);
      });

      // Stepper de peso / probabilidad
      const stepper = document.createElement('div');
      stepper.className = 'weight-stepper';

      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.textContent = '−';
      minusBtn.title = 'Reducir probabilidad';
      minusBtn.addEventListener('click', () => {
        const nextW = Math.max(1, (Number(opt.weight) || 1) - 1);
        const next = state.options.map((item, i) =>
          i === idx ? { ...item, weight: nextW } : item
        );
        pushState({ options: next }, true);
      });

      const wSpan = document.createElement('span');
      wSpan.textContent = `${opt.weight}x`;

      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.textContent = '+';
      plusBtn.title = 'Aumentar probabilidad';
      plusBtn.addEventListener('click', () => {
        const nextW = Math.min(100, (Number(opt.weight) || 1) + 1);
        const next = state.options.map((item, i) =>
          i === idx ? { ...item, weight: nextW } : item
        );
        pushState({ options: next }, true);
      });

      stepper.append(minusBtn, wSpan, plusBtn);

      // Porcentaje real calculado
      const pct = document.createElement('span');
      pct.className = 'prob-badge';
      if (!opt.active || totalWeight === 0) {
        pct.textContent = 'OFF';
      } else {
        const val = state.proportionalSlices
          ? ((Math.max(1, Number(opt.weight) || 1) / totalWeight) * 100)
          : (100 / totalWeight);
        pct.textContent = `${val.toFixed(1)}%`;
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'del-btn';
      delBtn.textContent = '×';
      delBtn.title = 'Eliminar opción';
      delBtn.addEventListener('click', () => {
        if (state.options.length <= 1) {
          showToast('Debe quedar al menos una opción');
          return;
        }
        const next = state.options.filter((_, i) => i !== idx);
        pushState({ options: next }, true);
      });

      row.append(check, input, stepper, pct, delBtn);
      optionsList.appendChild(row);
    });
  }

  function renderHistory() {
    const items = state.history || [];
    historyList.innerHTML = '';
    if (items.length === 0) {
      const li = document.createElement('li');
      li.className = 'history-empty';
      li.textContent = 'Aún no hay resultados registrados.';
      historyList.appendChild(li);
      return;
    }

    items.slice(0, 12).forEach((entry) => {
      const li = document.createElement('li');
      const txt = document.createElement('span');
      txt.textContent = entry.text;
      const time = document.createElement('span');
      time.className = 'history-time';
      time.textContent = new Date(entry.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      li.append(txt, time);
      historyList.appendChild(li);
    });
  }

  function render() {
    if (!state) return;

    renderOptions();
    renderThemeSwatches();
    renderHistory();

    proportionalToggle.checked = Boolean(state.proportionalSlices);
    bgColorPicker.value = state.bgColor || '#f3e9d7';

    if (document.activeElement !== hubTextInput) {
      hubTextInput.value = state.hubText || '';
    }

    frictionRange.value = String(state.frictionLevel || 3);
    frictionLabel.textContent = FRICTION_LABELS[state.frictionLevel || 3];
    soundToggle.checked = Boolean(state.soundEnabled);
    handCameraToggle.checked = Boolean(state.handCameraEnabled);

    shapeGrid.querySelectorAll('.shape-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.shape === state.shape);
    });

    resultStyleSegmented.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.style === (state.resultStyle || 'ribbon'));
    });
  }

  // Eventos de formulario y controles
  addOptionForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = newOptionText.value.trim();
    if (!text) return;
    const weight = Math.max(1, Math.min(100, Math.round(Number(newOptionWeight.value) || 1)));
    const next = [
      ...(state.options || []),
      { id: `opt-${Date.now()}`, text, active: true, weight }
    ];
    newOptionText.value = '';
    newOptionWeight.value = '1';
    pushState({ options: next }, true);
  });

  proportionalToggle.addEventListener('change', () => {
    pushState({ proportionalSlices: proportionalToggle.checked }, true);
  });

  equalWeightsBtn.addEventListener('click', () => {
    const next = (state.options || []).map((o) => ({ ...o, weight: 1 }));
    pushState({ options: next }, true);
    showToast('Todos los pesos igualados a 1x');
  });

  shapeGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.shape-btn');
    if (!btn) return;
    pushState({ shape: btn.dataset.shape }, true);
  });

  bgColorPicker.addEventListener('input', () => {
    pushState({ bgColor: bgColorPicker.value }, false);
  });

  document.querySelectorAll('.mini-chip[data-bg]').forEach((chip) => {
    chip.addEventListener('click', () => {
      pushState({ bgColor: chip.dataset.bg }, true);
    });
  });

  hubTextInput.addEventListener('input', () => {
    pushState({ hubText: hubTextInput.value }, false);
  });

  resultStyleSegmented.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    pushState({ resultStyle: btn.dataset.style }, true);
  });

  frictionRange.addEventListener('input', () => {
    pushState({ frictionLevel: Number(frictionRange.value) }, false);
  });

  soundToggle.addEventListener('change', () => {
    pushState({ soundEnabled: soundToggle.checked }, true);
  });

  handCameraToggle.addEventListener('change', () => {
    pushState({ handCameraEnabled: handCameraToggle.checked }, true);
    if (handCameraToggle.checked) {
      showToast('Acepta el permiso de cámara en la pestaña de stream');
    }
  });

  clearHistoryBtn.addEventListener('click', () => {
    pushState({ history: [] }, true);
  });

  if (forceSyncBtn) {
    forceSyncBtn.addEventListener('click', () => {
      if (!state) return;
      pushState({}, true);
      showToast('¡Guardado y sincronizado en tu directo!');
    });
  }

  copyLinkBtn.addEventListener('click', async () => {
    const url = `${window.location.origin}/`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Link copiado: ${url}`);
    } catch (_) {
      showToast(url);
    }
  });

  // Conexión en tiempo real (Local directo sin servidor o SSE en servidor)
  function connect() {
    if (IS_FILE_MODE) {
      try {
        const raw = localStorage.getItem(LS_STATE_KEY);
        state = raw ? { ...DEFAULT_LOCAL_STATE, ...JSON.parse(raw) } : structuredClone(DEFAULT_LOCAL_STATE);
        localStorage.setItem(LS_STATE_KEY, JSON.stringify(state));
        const rawSpin = localStorage.getItem(LS_SPIN_KEY);
        if (rawSpin) localSpinSeq = Number(JSON.parse(rawSpin).seq) || 0;
      } catch (_) {
        state = structuredClone(DEFAULT_LOCAL_STATE);
      }

      syncPill.classList.add('online');
      syncText.textContent = 'Sincronizado en tu PC';
      if (copyLinkBtn) copyLinkBtn.hidden = true;
      render();

      window.addEventListener('storage', (e) => {
        if (e.key === LS_STATE_KEY && e.newValue) {
          try {
            state = JSON.parse(e.newValue);
            render();
          } catch (_) {}
        }
      });
      return;
    }

    fetch('/api/state?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const backup = loadLocalBackup();
        // Si Render despertó en limpio (sin cambios aún) y tu navegador tiene tu respaldo guardado, restaurarlo automáticamente
        if (!data.hasCustomState && backup && Array.isArray(backup.options) && backup.options.length > 0) {
          state = { ...data, ...backup, updatedAt: Date.now() };
          render();
          pushState({}, true);
          showToast('Opciones guardadas restauradas automáticamente');
        } else {
          state = data;
          saveLocalBackup(state);
          render();
        }
      })
      .catch(() => {
        const backup = loadLocalBackup();
        if (backup) {
          state = backup;
          render();
        }
      });

    const es = new EventSource('/api/events');
    es.onopen = () => {
      syncPill.classList.add('online');
      syncText.textContent = 'Sincronizado en vivo';
    };
    es.addEventListener('state', (e) => {
      try {
        const incoming = JSON.parse(e.data);
        // No interrumpir si el usuario está escribiendo dentro de una opción
        const activeEl = document.activeElement;
        const isTypingOption = activeEl && activeEl.classList && activeEl.classList.contains('opt-text-input');
        state = incoming;
        saveLocalBackup(state);
        if (!isTypingOption) {
          render();
        } else {
          renderHistory();
        }
      } catch (_) {}
    });
    es.onerror = () => {
      syncPill.classList.remove('online');
      syncText.textContent = 'Reconectando...';
    };
  }

  // =========================================================
  // MINI-RULETA INTERACTIVA EN EL PANEL (GIRA TIKTOK EN VIVO)
  // =========================================================
  const MINI_FRICTION = {
    1: { exp: 0.42, linear: 0.14 },
    2: { exp: 0.58, linear: 0.19 },
    3: { exp: 0.78, linear: 0.25 },
    4: { exp: 1.05, linear: 0.34 },
    5: { exp: 1.4, linear: 0.46 }
  };

  let miniAngle = Math.PI / 5;
  let miniVel = 0;
  let miniDragging = false;
  let miniSpinning = false;
  let miniPointerId = null;
  let miniLastAngle = 0;
  let miniSamples = [];
  let lastDragBroadcast = 0;

  function setupMiniCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    miniWheelCanvas.width = Math.round(240 * dpr);
    miniWheelCanvas.height = Math.round(240 * dpr);
    miniCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getMiniSlices() {
    const active = (state?.options || []).filter((o) => o.active && o.text.trim());
    if (!active.length) return [{ start: 0, end: TAU, span: TAU }];
    const total = state.proportionalSlices
      ? active.reduce((a, o) => a + Math.max(1, Number(o.weight) || 1), 0)
      : active.length;
    let cursor = 0;
    return active.map((o) => {
      const w = state.proportionalSlices ? Math.max(1, Number(o.weight) || 1) : 1;
      const span = (w / total) * TAU;
      const s = { start: cursor, end: cursor + span, span };
      cursor += span;
      return s;
    });
  }

  function drawMiniWheel() {
    if (!state) return;
    const size = 240;
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.43;
    const theme = THEMES[state.themeId] || THEMES.capibara;
    const shape = state.shape || 'capibara';
    const slices = getMiniSlices();

    miniCtx.clearRect(0, 0, size, size);
    miniCtx.save();
    traceShapePath(miniCtx, shape, cx, cy, r);
    miniCtx.clip();

    slices.forEach((s, i) => {
      const start = miniAngle + s.start;
      const end = miniAngle + s.end;
      miniCtx.beginPath();
      miniCtx.moveTo(cx, cy);
      miniCtx.arc(cx, cy, r * 1.2, start, end);
      miniCtx.closePath();
      miniCtx.fillStyle = theme.slices[i % theme.slices.length].bg;
      miniCtx.fill();
      miniCtx.strokeStyle = 'rgba(255,248,236,0.28)';
      miniCtx.lineWidth = 1.2;
      miniCtx.stroke();
    });

    miniCtx.restore();
    drawShapeFrameAndDetails(miniCtx, shape, cx, cy, r, theme);
    miniHub.textContent = state.hubText || '';
  }

  function sendSpinSync(angle, velocity, dragOnly) {
    if (IS_FILE_MODE) {
      localSpinSeq += 1;
      try {
        localStorage.setItem(LS_SPIN_KEY, JSON.stringify({
          seq: localSpinSeq,
          angle,
          velocity,
          dragOnly,
          at: Date.now()
        }));
      } catch (_) {}
      return;
    }

    fetch('/api/spin-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ angle, velocity, dragOnly })
    }).catch(() => {});
  }

  function miniPointerAngle(e) {
    const rect = miniWheelCanvas.getBoundingClientRect();
    return Math.atan2(e.clientY - (rect.top + rect.height / 2), e.clientX - (rect.left + rect.width / 2));
  }

  function normDelta(d) {
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return d;
  }

  miniWheelCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    miniDragging = true;
    miniSpinning = false;
    miniVel = 0;
    miniPointerId = e.pointerId;
    miniLastAngle = miniPointerAngle(e);
    miniSamples = [];
    miniWheelCanvas.classList.add('grabbing');
    miniWheelCanvas.setPointerCapture(e.pointerId);
  });

  miniWheelCanvas.addEventListener('pointermove', (e) => {
    if (!miniDragging || e.pointerId !== miniPointerId) return;
    const now = performance.now();
    const curr = miniPointerAngle(e);
    const d = normDelta(curr - miniLastAngle);
    miniLastAngle = curr;
    if (Math.abs(d) > 0.0001) {
      miniAngle = (miniAngle + d) % TAU;
      miniSamples.push({ time: now, d });
      const cutoff = now - 95;
      while (miniSamples.length && miniSamples[0].time < cutoff) miniSamples.shift();

      if (now - lastDragBroadcast > 45) {
        lastDragBroadcast = now;
        sendSpinSync(miniAngle, d * 60, true);
      }
    }
  });

  function releaseMini(e) {
    if (!miniDragging || e.pointerId !== miniPointerId) return;
    miniDragging = false;
    miniWheelCanvas.classList.remove('grabbing');
    if (miniWheelCanvas.hasPointerCapture(e.pointerId)) {
      miniWheelCanvas.releasePointerCapture(e.pointerId);
    }
    miniPointerId = null;

    const now = performance.now();
    miniSamples = miniSamples.filter((s) => s.time >= now - 95);
    const last = miniSamples[miniSamples.length - 1];
    if (!last || now - last.time > 85) return;

    let sum = 0;
    for (const s of miniSamples) sum += s.d;
    const span = Math.max((now - miniSamples[0].time) / 1000, 0.016);
    const vel = Math.max(-28, Math.min(28, sum / span));

    if (Math.abs(vel) >= 1.15) {
      miniVel = vel;
      miniSpinning = true;
      miniSpinNote.textContent = '¡Girando en tu directo!';
      sendSpinSync(miniAngle, vel, false);
    }
  }

  miniWheelCanvas.addEventListener('pointerup', releaseMini);
  miniWheelCanvas.addEventListener('pointercancel', releaseMini);

  let lastMiniFrame = performance.now();
  function miniLoop(now) {
    const dt = Math.min((now - lastMiniFrame) / 1000, 0.05);
    lastMiniFrame = now;

    if (miniSpinning && state) {
      const f = MINI_FRICTION[state.frictionLevel || 3] || MINI_FRICTION[3];
      miniVel *= Math.exp(-f.exp * dt);
      miniVel = Math.sign(miniVel) * Math.max(0, Math.abs(miniVel) - f.linear * dt);
      miniAngle = (miniAngle + miniVel * dt) % TAU;
      if (Math.abs(miniVel) < 0.04) {
        miniVel = 0;
        miniSpinning = false;
        miniSpinNote.textContent = 'Agarra el borde y desliza fuerte o suave — la velocidad depende de tu mano';
      }
    }

    drawMiniWheel();
    requestAnimationFrame(miniLoop);
  }

  setupMiniCanvas();
  requestAnimationFrame(miniLoop);
  connect();
})();
