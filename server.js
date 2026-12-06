'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const DEFAULT_STATE = {
  shape: 'capibara',       // 'capibara' | 'circulo' | 'cuadrado' | 'diamante' | 'corazon'
  themeId: 'capibara',     // 'capibara' | 'matcha' | 'caramelo' | 'lavanda' | 'noche'
  bgColor: '#f3e9d7',      // Beige cálido por defecto
  hubText: '✿',
  frictionLevel: 3,        // 1..5
  soundEnabled: true,
  proportionalSlices: true, // Tamaño visual proporcional a la probabilidad
  handCameraEnabled: false, // Opcional: agitar la mano frente a la cámara
  resultStyle: 'ribbon',    // 'ribbon' | 'floating'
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

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function sanitizeOption(opt, idx) {
  const id = typeof opt?.id === 'string' && opt.id.trim()
    ? opt.id.trim().slice(0, 40)
    : `opt-${Date.now()}-${idx}`;
  const text = typeof opt?.text === 'string' ? opt.text.trim().slice(0, 120) : '';
  const active = Boolean(opt?.active);
  const rawWeight = Number(opt?.weight);
  const weight = Number.isFinite(rawWeight) ? Math.max(1, Math.min(100, Math.round(rawWeight))) : 1;
  return { id, text, active, weight };
}

function sanitizeState(input) {
  const validShapes = new Set(['capibara', 'circulo', 'cuadrado', 'diamante', 'corazon']);
  const validThemes = new Set(['capibara', 'caramelo', 'matcha', 'lavanda', 'noche']);
  const validResultStyles = new Set(['ribbon', 'floating']);

  const options = Array.isArray(input?.options)
    ? input.options.map(sanitizeOption).filter((o) => o.text.length > 0)
    : DEFAULT_STATE.options;

  const history = Array.isArray(input?.history)
    ? input.history
        .filter((h) => h && typeof h.text === 'string')
        .slice(0, 25)
        .map((h) => ({ text: h.text.slice(0, 120), at: Number(h.at) || Date.now() }))
    : [];

  return {
    shape: validShapes.has(input?.shape) ? input.shape : DEFAULT_STATE.shape,
    themeId: validThemes.has(input?.themeId) ? input.themeId : DEFAULT_STATE.themeId,
    bgColor: typeof input?.bgColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.bgColor)
      ? input.bgColor
      : DEFAULT_STATE.bgColor,
    hubText: typeof input?.hubText === 'string' ? input.hubText.slice(0, 6) : DEFAULT_STATE.hubText,
    frictionLevel: Math.max(1, Math.min(5, Math.round(Number(input?.frictionLevel) || DEFAULT_STATE.frictionLevel))),
    soundEnabled: typeof input?.soundEnabled === 'boolean' ? input.soundEnabled : DEFAULT_STATE.soundEnabled,
    proportionalSlices: typeof input?.proportionalSlices === 'boolean'
      ? input.proportionalSlices
      : DEFAULT_STATE.proportionalSlices,
    handCameraEnabled: typeof input?.handCameraEnabled === 'boolean'
      ? input.handCameraEnabled
      : DEFAULT_STATE.handCameraEnabled,
    resultStyle: validResultStyles.has(input?.resultStyle) ? input.resultStyle : DEFAULT_STATE.resultStyle,
    options: options.length > 0 ? options : DEFAULT_STATE.options,
    history,
    updatedAt: Date.now()
  };
}

let hasCustomState = false;

function loadState() {
  ensureDataDir();
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      hasCustomState = true;
      return sanitizeState(JSON.parse(raw));
    }
  } catch (err) {
    console.error('Error leyendo state.json, usando estado inicial:', err.message);
  }
  hasCustomState = false;
  const initial = sanitizeState(DEFAULT_STATE);
  saveState(initial);
  return initial;
}

function saveState(nextState) {
  ensureDataDir();
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(nextState, null, 2), 'utf8');
  } catch (err) {
    console.error('Error guardando state.json:', err.message);
  }
}

let currentState = loadState();
let lastSpin = { seq: 0, angle: 0, velocity: 0, dragOnly: false, at: 0 };
const sseClients = new Set();

function broadcast(eventName, payload) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(frame);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 256 * 1024) {
        reject(new Error('Body demasiado grande'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function serveStaticFile(res, filePath) {
  const safePath = path.normalize(filePath);
  if (!safePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(safePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Archivo no encontrado');
      return;
    }
    const ext = path.extname(safePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store, no-cache, must-revalidate'
    });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  // CORS para permitir pruebas o uso embebido
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Healthcheck para hosting público (Render, Railway, Fly.io, etc.)
  if (pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, clients: sseClients.size });
  }

  // Obtener estado actual + último giro (respaldo infalible si SSE se bloquea)
  if (pathname === '/api/state' && req.method === 'GET') {
    return sendJson(res, 200, { ...currentState, hasCustomState, lastSpin });
  }

  // Actualizar estado desde el panel
  if (pathname === '/api/state' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      currentState = sanitizeState({ ...currentState, ...body });
      hasCustomState = true;
      saveState(currentState);
      broadcast('state', { ...currentState, hasCustomState });
      return sendJson(res, 200, { ...currentState, hasCustomState });
    } catch (err) {
      return sendJson(res, 400, { error: 'JSON inválido' });
    }
  }

  // Registrar resultado en historial (enviado desde la vista de stream)
  if (pathname === '/api/result' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 120) : '';
      if (text) {
        const entry = { text, at: Date.now() };
        currentState.history = [entry, ...currentState.history].slice(0, 25);
        currentState.updatedAt = Date.now();
        saveState(currentState);
        broadcast('state', currentState);
      }
      return sendJson(res, 200, { ok: true });
    } catch (_) {
      return sendJson(res, 400, { error: 'JSON inválido' });
    }
  }

  // Evento de giro manual sincronizado en vivo desde el panel hacia el stream (TikTok/OBS)
  if (pathname === '/api/spin-sync' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const angle = Number(body.angle);
      const velocity = Number(body.velocity);
      const dragOnly = Boolean(body.dragOnly);
      if (Number.isFinite(angle)) {
        lastSpin = {
          seq: lastSpin.seq + 1,
          angle,
          velocity: Number.isFinite(velocity) ? Math.max(-28, Math.min(28, velocity)) : 0,
          dragOnly,
          at: Date.now()
        };
        broadcast('spin-sync', lastSpin);
      }
      return sendJson(res, 200, { ok: true, seq: lastSpin.seq });
    } catch (_) {
      return sendJson(res, 400, { error: 'JSON inválido' });
    }
  }

  // Evento opcional de impulso remoto desde el panel
  if (pathname === '/api/nudge' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const power = Number(body.power);
      const velocity = Number.isFinite(power) ? Math.max(-35, Math.min(35, power)) : 18;
      broadcast('nudge', { velocity, at: Date.now() });
      return sendJson(res, 200, { ok: true });
    } catch (_) {
      return sendJson(res, 400, { error: 'JSON inválido' });
    }
  }

  // Stream de eventos SSE en tiempo real
  if (pathname === '/api/events' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(`event: state\ndata: ${JSON.stringify(currentState)}\n\n`);
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch (_) {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
    return;
  }

  // Rutas de páginas
  if (pathname === '/' || pathname === '/stream') {
    return serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'));
  }

  if (pathname === '/panel' || pathname === '/control') {
    return serveStaticFile(res, path.join(PUBLIC_DIR, 'panel.html'));
  }

  // Archivos estáticos en /public
  return serveStaticFile(res, path.join(PUBLIC_DIR, pathname));
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('====================================================');
  console.log('  RULETA CAPIBARA STREAM - SERVIDOR LISTO');
  console.log('====================================================');
  console.log(`  Vista Stream (pública):  http://localhost:${PORT}/`);
  console.log(`  Panel de Control:        http://localhost:${PORT}/panel`);
  console.log('====================================================');
  console.log('');
});
