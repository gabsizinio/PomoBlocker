// ===== PomoBlocker — Popup Logic =====

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// DOM refs
const timerSection = $('#timerSection');
const timerMinutes = $('#timerMinutes');
const timerSeconds = $('#timerSeconds');
const phaseText = $('#phaseText');
const phaseDot = $('#phaseDot');
const cyclesDots = $('#cyclesDots');
const btnStartPause = $('#btnStartPause');
const iconPlay = $('#iconPlay');
const iconPause = $('#iconPause');
const btnReset = $('#btnReset');
const btnSkip = $('#btnSkip');
const inputFocus = $('#inputFocus');
const inputShortBreak = $('#inputShortBreak');
const inputLongBreak = $('#inputLongBreak');
const inputCycles = $('#inputCycles');
const btnSaveSettings = $('#btnSaveSettings');
const inputSite = $('#inputSite');
const btnAddSite = $('#btnAddSite');
const siteList = $('#siteList');
const emptyMsg = $('#emptyMsg');

let currentState = null;
let currentSettings = null;
let tickInterval = null;

// ── Phase labels & colors ───────────────────────────────────────

const PHASE_INFO = {
    idle: { label: 'Pronto para focar', color: 'idle' },
    focus: { label: 'Modo Foco', color: 'focus' },
    shortBreak: { label: 'Descanso Curto', color: 'short' },
    longBreak: { label: 'Descanso Longo', color: 'long' }
};

// ── Init ────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
    await loadState();
    setupListeners();
    startLocalTick();
});

async function loadState() {
    const response = await chrome.runtime.sendMessage({ action: 'getState' });
    currentState = response.timerState;
    currentSettings = response.settings;
    renderAll();
}

function renderAll() {
    renderTimer();
    renderSettings();
    renderBlocklist();
}

// ── Timer rendering ─────────────────────────────────────────────

function renderTimer() {
    const state = currentState;
    const settings = currentSettings;
    if (!state) return;

    // Time display
    const totalSeconds = state.phase === 'idle' ? settings.focusTime * 60 : state.timeRemaining;
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    timerMinutes.textContent = String(mins).padStart(2, '0');
    timerSeconds.textContent = String(secs).padStart(2, '0');

    // Phase info
    const info = PHASE_INFO[state.phase] || PHASE_INFO.idle;
    phaseText.textContent = info.label;

    // Colors
    document.documentElement.style.setProperty('--phase-color', `var(--${info.color}-primary)`);
    document.documentElement.style.setProperty('--phase-glow', `var(--${info.color}-glow)`);

    // Phase dot animation
    if (state.phase !== 'idle' && !state.isPaused) {
        phaseDot.classList.add('pulse');
    } else {
        phaseDot.classList.remove('pulse');
    }

    // Paused state
    timerSection.setAttribute('data-paused', state.isPaused ? 'true' : 'false');

    // Play/Pause button
    if (state.phase === 'idle' || state.isPaused) {
        iconPlay.style.display = '';
        iconPause.style.display = 'none';
    } else {
        iconPlay.style.display = 'none';
        iconPause.style.display = '';
    }

    // Cycles dots
    renderCycles();
}

function renderCycles() {
    const settings = currentSettings;
    const state = currentState;
    if (!settings || !state) return;

    const total = settings.cyclesBeforeLong;
    const completed = state.cyclesCompleted % total;

    cyclesDots.innerHTML = '';
    for (let i = 0; i < total; i++) {
        const dot = document.createElement('span');
        dot.className = 'cycle-dot' + (i < completed ? ' completed' : '');
        cyclesDots.appendChild(dot);
    }
}

// ── Settings rendering ──────────────────────────────────────────

function renderSettings() {
    if (!currentSettings) return;
    inputFocus.value = currentSettings.focusTime;
    inputShortBreak.value = currentSettings.shortBreak;
    inputLongBreak.value = currentSettings.longBreak;
    inputCycles.value = currentSettings.cyclesBeforeLong;
}

// ── Blocklist rendering ─────────────────────────────────────────

function renderBlocklist() {
    if (!currentSettings) return;
    const sites = currentSettings.blockedSites || [];

    siteList.innerHTML = '';
    sites.forEach((site, idx) => {
        const li = document.createElement('li');
        li.className = 'site-item';
        li.innerHTML = `
      <span class="site-name">🔒 ${site}</span>
      <button class="btn btn-remove" data-index="${idx}" title="Remover">✕</button>
    `;
        siteList.appendChild(li);
    });

    emptyMsg.classList.toggle('hidden', sites.length > 0);
}

// ── Listeners ───────────────────────────────────────────────────

function setupListeners() {
    // Start / Pause / Resume
    btnStartPause.addEventListener('click', async () => {
        if (!currentState) return;

        let action;
        if (currentState.phase === 'idle') {
            action = 'start';
        } else if (currentState.isPaused) {
            action = 'resume';
        } else {
            action = 'pause';
        }

        const resp = await chrome.runtime.sendMessage({ action });
        currentState = resp.timerState;
        renderTimer();
        startLocalTick();
    });

    // Reset
    btnReset.addEventListener('click', async () => {
        const resp = await chrome.runtime.sendMessage({ action: 'reset' });
        currentState = resp.timerState;
        renderTimer();
    });

    // Skip
    btnSkip.addEventListener('click', async () => {
        const resp = await chrome.runtime.sendMessage({ action: 'skip' });
        currentState = resp.timerState;
        renderTimer();
        startLocalTick();
    });

    // Save settings
    btnSaveSettings.addEventListener('click', async () => {
        const newSettings = {
            focusTime: parseInt(inputFocus.value) || 25,
            shortBreak: parseInt(inputShortBreak.value) || 5,
            longBreak: parseInt(inputLongBreak.value) || 15,
            cyclesBeforeLong: parseInt(inputCycles.value) || 4
        };

        const resp = await chrome.runtime.sendMessage({ action: 'updateSettings', settings: newSettings });
        currentSettings = resp.settings;

        // Visual feedback
        btnSaveSettings.textContent = '✓ Salvo!';
        btnSaveSettings.classList.add('saved');
        setTimeout(() => {
            btnSaveSettings.textContent = 'Salvar Configurações';
            btnSaveSettings.classList.remove('saved');
        }, 1500);

        // If idle, update the displayed time
        if (currentState.phase === 'idle') {
            renderTimer();
        }
    });

    // Add site
    btnAddSite.addEventListener('click', () => addSite());
    inputSite.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addSite();
    });

    // Remove site (delegate)
    siteList.addEventListener('click', async (e) => {
        const btn = e.target.closest('.btn-remove');
        if (!btn) return;
        const idx = parseInt(btn.dataset.index);
        const sites = [...currentSettings.blockedSites];
        sites.splice(idx, 1);

        const resp = await chrome.runtime.sendMessage({ action: 'updateSettings', settings: { blockedSites: sites } });
        currentSettings = resp.settings;
        renderBlocklist();
    });

    // Tabs
    $$('.tab').forEach(tab => {
        tab.addEventListener('click', () => {
            $$('.tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            const target = tab.dataset.tab;
            $('#panelSettings').classList.toggle('hidden', target !== 'settings');
            $('#panelBlocklist').classList.toggle('hidden', target !== 'blocklist');
        });
    });
}

async function addSite() {
    let site = inputSite.value.trim();
    if (!site) return;

    // Clean the domain
    site = site.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/.*$/, '').toLowerCase();
    if (!site) return;

    // Avoid duplicates
    if (currentSettings.blockedSites.includes(site)) {
        inputSite.value = '';
        return;
    }

    const sites = [...currentSettings.blockedSites, site];
    const resp = await chrome.runtime.sendMessage({ action: 'updateSettings', settings: { blockedSites: sites } });
    currentSettings = resp.settings;
    inputSite.value = '';
    renderBlocklist();
}

// ── Local tick (for smooth countdown in popup) ──────────────────

function startLocalTick() {
    clearInterval(tickInterval);

    tickInterval = setInterval(async () => {
        if (!currentState || currentState.phase === 'idle' || currentState.isPaused) {
            return;
        }

        // Sync with background periodically
        const resp = await chrome.runtime.sendMessage({ action: 'getState' });
        currentState = resp.timerState;
        currentSettings = resp.settings;
        renderTimer();
    }, 500);
}

// Cleanup
window.addEventListener('unload', () => {
    clearInterval(tickInterval);
});
