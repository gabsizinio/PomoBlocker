// ===== PomoBlocker — Blocked Page Logic =====

document.addEventListener('DOMContentLoaded', () => {
    // Get the blocked site from URL params
    const params = new URLSearchParams(window.location.search);
    const site = params.get('site') || 'Site desconhecido';

    const blockedSiteEl = document.getElementById('blockedSite');
    blockedSiteEl.textContent = site;

    // Start countdown sync
    updateTimer();
    setInterval(updateTimer, 1000);
});

async function updateTimer() {
    try {
        const response = await chrome.runtime.sendMessage({ action: 'getState' });
        const state = response.timerState;

        const timerEl = document.getElementById('timer');

        if (!state || state.phase !== 'focus') {
            timerEl.textContent = '00:00';
            return;
        }

        const mins = Math.floor(state.timeRemaining / 60);
        const secs = state.timeRemaining % 60;
        timerEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    } catch (e) {
        // Extension context may be invalidated
        console.error('PomoBlocker: could not fetch timer state', e);
    }
}
