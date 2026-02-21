// ===== PomoBlocker — Background Service Worker =====

// Default settings
const DEFAULT_SETTINGS = {
  focusTime: 25,       // minutes
  shortBreak: 5,       // minutes
  longBreak: 15,       // minutes
  cyclesBeforeLong: 4, // number of focus cycles before long break
  blockedSites: []     // array of domain strings
};

// Timer state
const DEFAULT_STATE = {
  phase: 'idle',       // 'idle' | 'focus' | 'shortBreak' | 'longBreak'
  timeRemaining: 0,    // seconds
  cyclesCompleted: 0,
  isPaused: false,
  startedAt: 0,        // timestamp when current interval started
  pausedAt: 0          // timestamp when paused
};

// ── Initialization ──────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get(['settings', 'timerState']);
  if (!data.settings) {
    await chrome.storage.local.set({ settings: DEFAULT_SETTINGS });
  }
  if (!data.timerState) {
    await chrome.storage.local.set({ timerState: DEFAULT_STATE });
  }
});

// ── Alarm handler (fires every second) ──────────────────────────

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'pomodoroTick') return;

  const { timerState, settings } = await chrome.storage.local.get(['timerState', 'settings']);
  if (!timerState || timerState.phase === 'idle' || timerState.isPaused) return;

  const newState = { ...timerState };
  newState.timeRemaining = Math.max(0, newState.timeRemaining - 1);

  if (newState.timeRemaining <= 0) {
    // Phase completed — transition to next phase
    await handlePhaseComplete(newState, settings);
  } else {
    await chrome.storage.local.set({ timerState: newState });
  }

  // Update badge
  updateBadge(newState);
});

async function handlePhaseComplete(state, settings) {
  const previousPhase = state.phase;

  if (previousPhase === 'focus') {
    state.cyclesCompleted += 1;

    // Remove blocking rules when focus ends
    await removeBlockingRules();

    if (state.cyclesCompleted % settings.cyclesBeforeLong === 0) {
      state.phase = 'longBreak';
      state.timeRemaining = settings.longBreak * 60;
      showNotification(
        '☕ Descanso Longo!',
        `Você completou ${settings.cyclesBeforeLong} ciclos! Descanse ${settings.longBreak} minutos.`
      );
    } else {
      state.phase = 'shortBreak';
      state.timeRemaining = settings.shortBreak * 60;
      showNotification(
        '🎉 Foco concluído!',
        `Ótimo trabalho! Descanse ${settings.shortBreak} minutos. (Ciclo ${state.cyclesCompleted}/${settings.cyclesBeforeLong})`
      );
    }
  } else {
    // Break ended → start new focus
    state.phase = 'focus';
    state.timeRemaining = settings.focusTime * 60;

    // Apply blocking rules when focus starts
    await applyBlockingRules(settings.blockedSites);

    showNotification(
      '🍅 Hora de focar!',
      `Descanso encerrado. Foco por ${settings.focusTime} minutos — sites bloqueados ativados.`
    );
  }

  state.isPaused = false;
  await chrome.storage.local.set({ timerState: state });
  updateBadge(state);
}

// ── Notifications ───────────────────────────────────────────────

function showNotification(title, message) {
  chrome.notifications.create(`pomo-${Date.now()}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message,
    priority: 2,
    requireInteraction: true
  });
}

// ── Message handler (communication with popup) ──────────────────

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleMessage(msg).then(sendResponse);
  return true; // keep channel open for async
});

async function handleMessage(msg) {
  const { timerState, settings } = await chrome.storage.local.get(['timerState', 'settings']);

  switch (msg.action) {
    case 'getState':
      return { timerState, settings };

    case 'start': {
      const state = { ...timerState };
      if (state.phase === 'idle') {
        state.phase = 'focus';
        state.timeRemaining = settings.focusTime * 60;
        state.cyclesCompleted = 0;
        await applyBlockingRules(settings.blockedSites);
      }
      state.isPaused = false;
      state.startedAt = Date.now();
      await chrome.storage.local.set({ timerState: state });
      await chrome.alarms.create('pomodoroTick', { periodInMinutes: 1 / 60 }); // every 1s
      updateBadge(state);
      return { timerState: state };
    }

    case 'pause': {
      const state = { ...timerState };
      state.isPaused = true;
      state.pausedAt = Date.now();
      await chrome.storage.local.set({ timerState: state });
      await chrome.alarms.clear('pomodoroTick');
      updateBadge(state);
      return { timerState: state };
    }

    case 'resume': {
      const state = { ...timerState };
      state.isPaused = false;
      await chrome.storage.local.set({ timerState: state });
      await chrome.alarms.create('pomodoroTick', { periodInMinutes: 1 / 60 });
      updateBadge(state);
      return { timerState: state };
    }

    case 'reset': {
      await chrome.alarms.clear('pomodoroTick');
      await removeBlockingRules();
      const state = { ...DEFAULT_STATE };
      await chrome.storage.local.set({ timerState: state });
      updateBadge(state);
      return { timerState: state };
    }

    case 'skip': {
      const state = { ...timerState };
      state.timeRemaining = 0;
      await handlePhaseComplete(state, settings);
      return { timerState: state };
    }

    case 'updateSettings': {
      const newSettings = { ...settings, ...msg.settings };
      await chrome.storage.local.set({ settings: newSettings });

      // If currently in focus, update blocking rules
      if (timerState.phase === 'focus' && !timerState.isPaused) {
        await removeBlockingRules();
        await applyBlockingRules(newSettings.blockedSites);
      }

      return { settings: newSettings };
    }

    default:
      return { error: 'Unknown action' };
  }
}

// ── Site blocking (declarativeNetRequest) ───────────────────────

async function applyBlockingRules(blockedSites) {
  if (!blockedSites || blockedSites.length === 0) return;

  const rules = blockedSites.map((site, index) => {
    // Clean the domain
    const domain = site.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/.*$/, '');
    return {
      id: index + 1,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: {
          extensionPath: `/blocked.html?site=${encodeURIComponent(domain)}`
        }
      },
      condition: {
        urlFilter: `||${domain}`,
        resourceTypes: ['main_frame']
      }
    };
  });

  try {
    // First remove any existing rules
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const existingIds = existingRules.map(r => r.id);
    if (existingIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: existingIds });
    }
    // Add new rules
    await chrome.declarativeNetRequest.updateDynamicRules({ addRules: rules });
  } catch (e) {
    console.error('PomoBlocker: Failed to apply blocking rules', e);
  }
}

async function removeBlockingRules() {
  try {
    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const existingIds = existingRules.map(r => r.id);
    if (existingIds.length > 0) {
      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: existingIds });
    }
  } catch (e) {
    console.error('PomoBlocker: Failed to remove blocking rules', e);
  }
}

// ── Badge ───────────────────────────────────────────────────────

function updateBadge(state) {
  if (state.phase === 'idle') {
    chrome.action.setBadgeText({ text: '' });
    return;
  }

  const minutes = Math.ceil(state.timeRemaining / 60);
  const text = minutes > 0 ? `${minutes}` : '';

  let color;
  switch (state.phase) {
    case 'focus': color = '#E53E3E'; break;
    case 'shortBreak': color = '#38A169'; break;
    case 'longBreak': color = '#3182CE'; break;
    default: color = '#718096';
  }

  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });

  if (state.isPaused) {
    chrome.action.setBadgeBackgroundColor({ color: '#A0AEC0' });
  }
}

// ── Recover state on startup ────────────────────────────────────

chrome.runtime.onStartup.addListener(async () => {
  const { timerState } = await chrome.storage.local.get('timerState');
  if (timerState && timerState.phase !== 'idle' && !timerState.isPaused) {
    await chrome.alarms.create('pomodoroTick', { periodInMinutes: 1 / 60 });
    updateBadge(timerState);
  }
});
