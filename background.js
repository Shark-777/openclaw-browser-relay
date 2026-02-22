// OpenClaw Browser Relay - Background Service Worker
// Manifest V3 service worker

const RELAY_PORT = 8765;

let ws = null;
let reconnectTimer = null;

function connect() {
  ws = new WebSocket(`ws://127.0.0.1:${RELAY_PORT}`);

  ws.onopen = () => {
    console.log('[OpenClaw] Connected to local relay server');
    clearTimeout(reconnectTimer);
  };

  ws.onmessage = async (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch (e) {
      console.error('[OpenClaw] Invalid JSON:', e);
      return;
    }
    const { id, action, params } = msg;
    try {
      const result = await handleAction(action, params);
      ws.send(JSON.stringify({ id, result }));
    } catch (err) {
      ws.send(JSON.stringify({ id, error: err.message }));
    }
  };

  ws.onerror = (err) => {
    console.warn('[OpenClaw] WebSocket error:', err);
  };

  ws.onclose = () => {
    console.log('[OpenClaw] Disconnected. Reconnecting in 3s...');
    reconnectTimer = setTimeout(connect, 3000);
  };
}

async function handleAction(action, params = {}) {
  switch (action) {
    case 'getTabs': {
      const tabs = await chrome.tabs.query({});
      return tabs.map(t => ({ id: t.id, url: t.url, title: t.title, active: t.active }));
    }
    case 'getActiveTab': {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return tab ? { id: tab.id, url: tab.url, title: tab.title } : null;
    }
    case 'navigate': {
      const { tabId, url } = params;
      await chrome.tabs.update(tabId, { url });
      return { success: true };
    }
    case 'executeScript': {
      const { tabId, code } = params;
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: new Function(code),
      });
      return results[0]?.result ?? null;
    }
    case 'getStorage': {
      const { keys } = params;
      return chrome.storage.local.get(keys);
    }
    case 'setStorage': {
      const { data } = params;
      await chrome.storage.local.set(data);
      return { success: true };
    }
    default:
      throw new Error(`Unknown action: ${action}`);
  }
}

connect();
