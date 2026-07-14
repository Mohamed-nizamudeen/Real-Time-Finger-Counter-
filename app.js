// MN AI Vision — Advanced Detection Engine

// ── State ──────────────────────────────────────────────────────────────────
let cocoModel = null, handsTracker = null;
let cocoLoaded = false, handsLoaded = false;
let videoStream = null, streamActive = false;
let currentDetections = [], isDetecting = false, lastDetectTime = 0;
let frameCount = 0, fps = 0, fpsStart = 0;
let voices = [], lastSpokenObj = '', lastSpokenTime = 0;
let stableFingerCount = -1, lastFingerCount = -1, fingerFrames = 0;
let objectDisappearTimer = null;
let currentMode = 'fingers'; // 'fingers' | 'objects'
let minConfidence = 0.40;

const STAB_FRAMES = 8;
const SPEAK_COOLDOWN_MS = 2500;

// Object class → emoji mapping
const OBJECT_EMOJIS = {
  person:'🧍',car:'🚗',bicycle:'🚲',motorcycle:'🏍️',bus:'🚌',truck:'🚛',
  cat:'🐱',dog:'🐶',bird:'🐦',horse:'🐴',sheep:'🐑',cow:'🐄',
  bottle:'🍾',cup:'☕',bowl:'🍜',fork:'🍴',knife:'🔪',spoon:'🥄',
  banana:'🍌',apple:'🍎',orange:'🍊',pizza:'🍕',cake:'🎂',sandwich:'🥪',
  chair:'🪑',sofa:'🛋️',bed:'🛏️',toilet:'🚽',tvmonitor:'📺',
  laptop:'💻',mouse:'🖱️',keyboard:'⌨️',cell_phone:'📱',book:'📖',
  clock:'⏰',scissors:'✂️',handbag:'👜',backpack:'🎒',suitcase:'🧳',
  umbrella:'☂️',tie:'👔',vase:'🏺',potted_plant:'🌿',
  remote:'📡',microwave:'📦',oven:'📦',toaster:'📦',sink:'🚿',
  refrigerator:'🧊',baseball_bat:'⚾',sports_ball:'⚽',kite:'🪁',
  skateboard:'🛹',surfboard:'🏄',tennis_racket:'🎾',
  traffic_light:'🚦',fire_hydrant:'🔥',stop_sign:'🛑',parking_meter:'🅿️',
  bench:'🪑',airplane:'✈️',train:'🚂',boat:'⛵',
  wine_glass:'🍷',hot_dog:'🌭',carrot:'🥕',broccoli:'🥦',
  default:'📦'
};

function getEmoji(cls) {
  const key = cls.toLowerCase().replace(/ /g,'_');
  return OBJECT_EMOJIS[key] || OBJECT_EMOJIS.default;
}

// ── DOM refs ───────────────────────────────────────────────────────────────
const video = document.getElementById('webcam');
const canvas = document.getElementById('outputCanvas');
const ctx = canvas.getContext('2d');
const placeholder = document.getElementById('cameraPlaceholder');
const btnStart = document.getElementById('btnStart');
const btnStop = document.getElementById('btnStop');
const camSelect = document.getElementById('cameraSelect');
const voiceSelect = document.getElementById('voiceSelect');
const speechRate = document.getElementById('speechRate');
const speechPitch = document.getElementById('speechPitch');
const rateVal = document.getElementById('rateVal');
const pitchVal = document.getElementById('pitchVal');
const toggleSpeakObj = document.getElementById('toggleSpeakObject');
const toggleSpeakFin = document.getElementById('toggleSpeakFingers');
const btnSpeakNow = document.getElementById('btnSpeakNow');
const btnClearLog = document.getElementById('btnClearLog');
const confSlider = document.getElementById('confidenceThreshold');
const confValEl = document.getElementById('confVal');

// ── Init ───────────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  initSpeech();
  initUI();
  loadModels();
  populateCameras();
});

// ── Speech ─────────────────────────────────────────────────────────────────
function initSpeech() {
  if (!window.speechSynthesis) return;
  const load = () => { voices = speechSynthesis.getVoices(); populateVoices(); };
  speechSynthesis.onvoiceschanged = load;
  load();
}

function populateVoices() {
  voiceSelect.innerHTML = '';
  const eng = voices.filter(v => v.lang.startsWith('en'));
  const list = eng.length ? eng : voices;
  if (!list.length) { voiceSelect.innerHTML = '<option>No voices</option>'; return; }
  list.forEach((v, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = `${v.name} (${v.lang})`;
    if (v.name.includes('Google') || v.name.includes('Natural')) o.selected = true;
    voiceSelect.appendChild(o);
  });
}

function speakText(text) {
  if (!window.speechSynthesis || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const idx = voiceSelect.value;
  if (idx !== '' && voices[idx]) u.voice = voices[idx];
  u.rate = parseFloat(speechRate.value);
  u.pitch = parseFloat(speechPitch.value);
  speechSynthesis.speak(u);
}

// ── UI Events ─────────────────────────────────────────────────────────────
function initUI() {
  btnStart.addEventListener('click', startCamera);
  btnStop.addEventListener('click', stopCamera);
  camSelect.addEventListener('change', () => { if (streamActive) startCamera(); });

  // Mode toggle
  document.getElementById('modeFingers').addEventListener('click', () => setMode('fingers'));
  document.getElementById('modeObjects').addEventListener('click', () => setMode('objects'));

  // Voice toggles
  toggleSpeakObj.addEventListener('click', () => toggleSpeakObj.classList.toggle('active'));
  toggleSpeakFin.addEventListener('click', () => toggleSpeakFin.classList.toggle('active'));

  // Sliders
  speechRate.addEventListener('input', () => rateVal.textContent = speechRate.value + '×');
  speechPitch.addEventListener('input', () => pitchVal.textContent = speechPitch.value);

  // Confidence
  confSlider.addEventListener('input', () => {
    minConfidence = parseFloat(confSlider.value);
    confValEl.textContent = Math.round(minConfidence * 100) + '%';
  });

  // Speak all button
  btnSpeakNow.addEventListener('click', () => {
    if (!streamActive) return;
    if (currentMode === 'objects') {
      const names = currentDetections
        .filter(d => d.score >= minConfidence)
        .map(d => d.class).join(', ');
      speakText(names || 'No objects detected');
    } else {
      const n = document.getElementById('fingerCountText').textContent;
      speakText(`${n} finger${n !== '1' ? 's' : ''}`);
    }
  });

  // Clear log
  btnClearLog.addEventListener('click', () => {
    const list = document.getElementById('detectionHistoryList');
    list.innerHTML = '<li class="log-empty">Log cleared</li>';
  });
}

function setMode(mode) {
  currentMode = mode;
  document.getElementById('modeFingers').classList.toggle('active', mode === 'fingers');
  document.getElementById('modeObjects').classList.toggle('active', mode === 'objects');
  document.getElementById('fingerPanel').style.display = mode === 'fingers' ? '' : 'none';
  document.getElementById('objectPanel').style.display = mode === 'objects' ? '' : 'none';
  document.getElementById('hudBottom').style.display = mode === 'objects' ? '' : 'none';

  // Update HUD label
  const dot = document.querySelector('.mode-dot');
  const label = document.getElementById('modeLabel');
  if (mode === 'fingers') {
    dot.style.background = 'var(--indigo)'; dot.style.boxShadow = '0 0 6px var(--indigo)';
    label.textContent = 'FINGER MODE';
  } else {
    dot.style.background = 'var(--emerald)'; dot.style.boxShadow = '0 0 6px var(--emerald)';
    label.textContent = 'OBJECT MODE';
  }

  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// ── Model Loading ─────────────────────────────────────────────────────────
function loadModels() {
  // COCO-SSD — use mobilenet_v2 for better detection of everyday objects
  if (typeof cocoSsd !== 'undefined') {
    cocoSsd.load({ base: 'mobilenet_v2' }).then(m => {
      cocoModel = m;
      cocoLoaded = true;
      setModelStatus('Coco', true);
      checkReady();
    }).catch(() => {
      // Fallback to lite if mobilenet_v2 fails
      cocoSsd.load({ base: 'lite_mobilenet_v2' }).then(m => {
        cocoModel = m;
        cocoLoaded = true;
        setModelStatus('Coco', true);
        checkReady();
      }).catch(e => setModelStatus('Coco', false, 'Error'));
    });
  } else {
    setModelStatus('Coco', false, 'No CDN');
  }

  // MediaPipe Hands
  if (typeof Hands !== 'undefined') {
    try {
      handsTracker = new Hands({
        locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${f}`
      });
      handsTracker.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: 0.65,
        minTrackingConfidence: 0.55
      });
      handsTracker.onResults(onHandResults);
      handsLoaded = true;
      setModelStatus('Hands', true);
      checkReady();
    } catch (e) {
      setModelStatus('Hands', false, 'Error');
    }
  } else {
    setModelStatus('Hands', false, 'No CDN');
  }
}

function setModelStatus(which, ok, txt) {
  const dot = document.getElementById(`dot${which}`);
  const badge = document.getElementById(`badge${which}`);
  if (ok) {
    dot.className = 'model-dot ok';
    badge.className = 'model-badge ready';
    badge.textContent = 'Ready';
  } else {
    dot.className = 'model-dot';
    badge.className = 'model-badge loading';
    badge.textContent = txt || 'Error';
    badge.style.background = 'rgba(244,63,94,.12)';
    badge.style.color = 'var(--rose)';
  }
}

function checkReady() {
  if (cocoLoaded && handsLoaded) {
    btnStart.disabled = false;
    const badge = document.getElementById('systemStatusBadge');
    badge.className = 'system-badge ready';
    document.getElementById('systemStatusText').textContent = 'System Ready';
  }
}

// ── Camera ────────────────────────────────────────────────────────────────
async function populateCameras() {
  camSelect.innerHTML = '';
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    const cams = devs.filter(d => d.kind === 'videoinput');
    if (!cams.length) { camSelect.innerHTML = '<option>No camera found</option>'; return; }
    cams.forEach((d, i) => {
      const o = document.createElement('option');
      o.value = d.deviceId;
      o.textContent = d.label || `Camera ${i + 1}`;
      camSelect.appendChild(o);
    });
  } catch {
    camSelect.innerHTML = '<option>Error</option>';
  }
}

async function startCamera() {
  if (videoStream) stopStreamOnly();
  const devId = camSelect.value;
  try {
    videoStream = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: devId ? { exact: devId } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    video.srcObject = videoStream;
    await new Promise(r => (video.onloadedmetadata = r));
    video.play();

    placeholder.style.opacity = '0';
    setTimeout(() => placeholder.style.display = 'none', 300);

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    document.getElementById('resolutionDisplay').textContent = `${video.videoWidth}×${video.videoHeight}`;

    streamActive = true;
    btnStart.disabled = true;
    btnStop.disabled = false;

    await populateCameras();
    const t = videoStream.getVideoTracks()[0];
    if (t) camSelect.value = t.getSettings().deviceId || '';

    fpsStart = performance.now();
    frameCount = 0;
    requestAnimationFrame(processFrame);
    speakText('Vision system online');
  } catch (e) {
    alert('Camera error: ' + e.message);
  }
}

function stopStreamOnly() {
  videoStream?.getTracks().forEach(t => t.stop());
  videoStream = null;
  video.srcObject = null;
}

function stopCamera() {
  streamActive = false;
  stopStreamOnly();
  placeholder.style.display = 'flex';
  setTimeout(() => placeholder.style.opacity = '1', 50);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  btnStart.disabled = false;
  btnStop.disabled = true;
  document.getElementById('fpsDisplay').textContent = '0';
  resetFingerUI();
  clearObjectUI();
  speakText('System offline');
}

// ── Frame Loop ────────────────────────────────────────────────────────────
async function processFrame() {
  if (!streamActive) return;
  const now = performance.now();
  frameCount++;
  if (now - fpsStart >= 1000) {
    fps = Math.round(frameCount * 1000 / (now - fpsStart));
    document.getElementById('fpsDisplay').textContent = fps;
    frameCount = 0;
    fpsStart = now;
  }

  // Hands tracking (only in finger mode)
  if (currentMode === 'fingers' && handsTracker) {
    try { await handsTracker.send({ image: video }); } catch {}
  }

  // Object detection (always run but only show in object mode, or always in hybrid)
  const detectInterval = currentMode === 'objects' ? 150 : 400;
  if (cocoModel && !isDetecting && now - lastDetectTime >= detectInterval) {
    lastDetectTime = now;
    runObjectDetection();
  }

  // In object mode, draw directly without waiting for hands
  if (currentMode === 'objects') {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawObjectBoxes(currentDetections);
  }

  if (streamActive) requestAnimationFrame(processFrame);
}

async function runObjectDetection() {
  if (!cocoModel || !streamActive) return;
  isDetecting = true;
  try {
    // Detect with lower threshold so we catch more objects, filter by minConfidence in UI
    const preds = await cocoModel.detect(video, 20, 0.15);
    currentDetections = preds;
    if (currentMode === 'objects') updateObjectPanel(preds);
  } catch {}
  finally { isDetecting = false; }
}

// ── Hands Callback ────────────────────────────────────────────────────────
function onHandResults(results) {
  if (currentMode !== 'fingers') return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  processHands(results);
}

function processHands(results) {
  const lms = results.multiHandLandmarks;
  const sides = results.multiHandedness;
  if (!lms || !lms.length) { resetFingerUI(); return; }

  let total = 0;
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);

  for (let i = 0; i < lms.length; i++) {
    const marks = lms[i];
    const side = sides[i].label;

    drawConnectors(ctx, marks, HAND_CONNECTIONS, { color: '#6366f1', lineWidth: 3 });
    drawLandmarks(ctx, marks, { color: '#a855f7', lineWidth: 1, radius: 4 });

    const { count, states } = countFingers(marks, side);
    total += count;
    if (i === 0) {
      updateFingerCards(states);
      document.getElementById('handDetectedText').textContent = `${side} Hand`;
      document.getElementById('handSideText').textContent = `${count} finger${count !== 1 ? 's' : ''} detected`;
    }
  }

  ctx.restore();
  updateFingerDisplay(total);

  if (lms.length > 1) {
    document.getElementById('handDetectedText').textContent = 'Both Hands';
    document.getElementById('handSideText').textContent = `Tracking ${lms.length} hands • ${total} total fingers`;
  }
}

// Improved finger counting with wrist-relative threshold
function countFingers(lm, side) {
  const states = { thumb: false, index: false, middle: false, ring: false, pinky: false };

  // For fingers: tip above PIP (y-axis in normalized coords: smaller = higher on screen)
  states.index  = lm[8].y  < lm[6].y;
  states.middle = lm[12].y < lm[10].y;
  states.ring   = lm[16].y < lm[14].y;
  states.pinky  = lm[20].y < lm[18].y;

  // Thumb: use x-axis with mirrored coords and a margin
  const margin = 0.02;
  if (side === 'Right') {
    states.thumb = lm[4].x < lm[3].x - margin;
  } else {
    states.thumb = lm[4].x > lm[3].x + margin;
  }

  const count = Object.values(states).filter(Boolean).length;
  return { count, states };
}

function updateFingerCards(states) {
  const map = { thumb:'Thumb', index:'Index', middle:'Middle', ring:'Ring', pinky:'Pinky' };
  Object.entries(map).forEach(([key, cap]) => {
    document.getElementById(`finger${cap}`).classList.toggle('active', states[key]);
  });
}

function updateFingerDisplay(count) {
  document.getElementById('fingerCountText').textContent = count;

  if (count === lastFingerCount) {
    fingerFrames++;
  } else {
    lastFingerCount = count;
    fingerFrames = 0;
  }

  if (fingerFrames >= STAB_FRAMES && count !== stableFingerCount) {
    stableFingerCount = count;
    if (toggleSpeakFin.classList.contains('active') && count > 0 && streamActive) {
      const now = performance.now();
      if (now - lastSpokenTime > SPEAK_COOLDOWN_MS) {
        lastSpokenTime = now;
        speakText(`${count} finger${count !== 1 ? 's' : ''}`);
      }
    }
    addLog(`${count} finger${count !== 1 ? 's' : ''}`, 'finger');
  }
}

function resetFingerUI() {
  document.getElementById('handDetectedText').textContent = 'No Hand';
  document.getElementById('handSideText').textContent = 'Show a hand to begin';
  document.getElementById('fingerCountText').textContent = '0';
  ['Thumb','Index','Middle','Ring','Pinky'].forEach(f =>
    document.getElementById(`finger${f}`).classList.remove('active')
  );
  stableFingerCount = -1; lastFingerCount = -1; fingerFrames = 0;
}

// ── Object Detection UI ───────────────────────────────────────────────────
const CATEGORY_MAP = {
  person:'Person', car:'Vehicle', truck:'Vehicle', bus:'Vehicle',
  bicycle:'Vehicle', motorcycle:'Vehicle', cat:'Animal', dog:'Animal',
  bird:'Animal', horse:'Animal', sheep:'Animal', cow:'Animal',
  bottle:'Container', cup:'Container', bowl:'Container',
  laptop:'Electronics', tvmonitor:'Electronics', cell_phone:'Electronics',
  mouse:'Electronics', keyboard:'Electronics', remote:'Electronics',
  chair:'Furniture', sofa:'Furniture', bed:'Furniture',
  book:'Stationery', scissors:'Tool', clock:'Accessory',
  default:'Object'
};

function getCategory(cls) {
  const k = cls.toLowerCase().replace(/ /g,'_');
  return CATEGORY_MAP[k] || CATEGORY_MAP.default;
}

function updateObjectPanel(dets) {
  const filtered = dets.filter(d => d.score >= minConfidence)
    .sort((a, b) => b.score - a.score);

  // Count label
  const label = document.getElementById('objectCountLabel');
  label.textContent = `${filtered.length} Object${filtered.length !== 1 ? 's' : ''}`;
  document.getElementById('objCountBadge').textContent = filtered.length;

  // All objects list
  const listEl = document.getElementById('allObjectsList');
  if (!filtered.length) {
    listEl.innerHTML = '<div class="empty-state">No objects detected — try adjusting Min. Confidence</div>';
    clearObjectUI();
    return;
  }

  listEl.innerHTML = '';
  filtered.forEach((det, i) => {
    const pct = Math.round(det.score * 100);
    const row = document.createElement('div');
    row.className = 'obj-row' + (i === 0 ? ' primary-row' : '');
    const confClass = det.score >= 0.75 ? '' : det.score >= 0.5 ? 'mid' : 'low';
    row.innerHTML = `
      <span class="obj-row-emoji">${getEmoji(det.class)}</span>
      <span class="obj-row-name">${det.class}</span>
      <span class="obj-row-conf ${confClass}">${pct}%</span>
    `;
    listEl.appendChild(row);
  });

  // Primary object display
  const top = filtered[0];
  const pct = Math.round(top.score * 100);
  document.getElementById('objEmoji').textContent = getEmoji(top.class);
  document.getElementById('objCategory').textContent = getCategory(top.class);
  document.getElementById('detectedObjectName').textContent = top.class;
  document.getElementById('confidenceBar').style.width = pct + '%';
  document.getElementById('confidenceVal').textContent = pct + '%';

  // Auto-speak new object
  if (top.class !== lastSpokenObj && top.score >= minConfidence) {
    const now = performance.now();
    if (now - lastSpokenTime > SPEAK_COOLDOWN_MS) {
      lastSpokenObj = top.class;
      lastSpokenTime = now;
      addLog(top.class, 'object');
      if (toggleSpeakObj.classList.contains('active') && streamActive) {
        const all = filtered.map(d => d.class);
        const unique = [...new Set(all)];
        speakText(unique.length > 1 ? `Detected: ${unique.join(', ')}` : top.class);
      }
    }
  }
}

function drawObjectBoxes(dets) {
  if (!dets || !dets.length) return;
  const filtered = dets.filter(d => d.score >= minConfidence);

  filtered.forEach((det, i) => {
    const [x, y, w, h] = det.bbox;
    const pct = Math.round(det.score * 100);
    const mx = canvas.width - (x + w); // mirrored x

    // Color based on rank
    const color = i === 0 ? '#10b981' : i === 1 ? '#06b6d4' : '#6366f1';
    const glow = i === 0 ? 'rgba(16,185,129,0.5)' : i === 1 ? 'rgba(6,182,212,0.4)' : 'rgba(99,102,241,0.4)';

    // Box
    ctx.strokeStyle = color;
    ctx.lineWidth = i === 0 ? 2.5 : 1.8;
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10;
    ctx.strokeRect(mx, y, w, h);
    ctx.fillStyle = i === 0 ? 'rgba(16,185,129,0.06)' : 'rgba(99,102,241,0.04)';
    ctx.fillRect(mx, y, w, h);
    ctx.shadowBlur = 0;

    // Corner accents
    const cLen = Math.min(w, h) * 0.15;
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    [[mx, y],[mx+w, y],[mx, y+h],[mx+w, y+h]].forEach(([cx, cy], j) => {
      ctx.beginPath();
      ctx.moveTo(cx + (j%2===0 ? cLen : -cLen), cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + (j<2 ? cLen : -cLen));
      ctx.stroke();
    });

    // Label
    const emoji = getEmoji(det.class);
    const label = `${emoji} ${det.class} ${pct}%`;
    ctx.font = 'bold 12px Outfit, sans-serif';
    const tw = ctx.measureText(label).width;
    const tagH = 22, tagY = y > tagH + 2 ? y - tagH - 2 : y + 2;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(mx, tagY, tw + 14, tagH, 5);
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.fillText(label, mx + 7, tagY + 15);
  });
}

function clearObjectUI() {
  document.getElementById('objEmoji').textContent = '📦';
  document.getElementById('objCategory').textContent = 'Waiting...';
  document.getElementById('detectedObjectName').textContent = 'No Object Detected';
  document.getElementById('confidenceBar').style.width = '0%';
  document.getElementById('confidenceVal').textContent = '—';
  lastSpokenObj = '';
}

// ── Detection Log ─────────────────────────────────────────────────────────
function addLog(name, type) {
  const list = document.getElementById('detectionHistoryList');
  const empty = list.querySelector('.log-empty');
  if (empty) list.innerHTML = '';

  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const li = document.createElement('li');
  li.className = 'log-item';
  li.innerHTML = `
    <span class="log-name">${name}</span>
    <span class="log-mode ${type}">${type}</span>
    <span class="log-time">${time}</span>
  `;
  list.insertBefore(li, list.firstChild);
  while (list.children.length > 8) list.removeChild(list.lastChild);
}
