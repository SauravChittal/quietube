/* global Quietube, chrome */
(() => {
  const status = document.querySelector('#status');
  const fields = Object.keys(Quietube.defaults);
  let ready = false;
  let queue = Promise.resolve();
  const reportError = () => { status.textContent = 'Could not save. Reopen to retry.'; };
  function save(key, value) {
    status.textContent = 'Saving…';
    queue = queue.then(() => chrome.storage.local.set({ [key]: value }))
      .then(() => { status.textContent = 'Saved · applies automatically'; }).catch(reportError);
  }
  function updateState() {
    document.body.classList.toggle('paused', !document.querySelector('#enabled').checked);
    document.querySelector('#frame').disabled = document.querySelector('#thumbnails').value !== 'frames';
  }
  for (const key of fields) {
    const input = document.getElementById(key);
    input.disabled = true;
    input.addEventListener(input.type === 'textarea' ? 'input' : 'change', () => {
      if (!ready) return;
      updateState();
      save(key, input.type === 'checkbox' ? input.checked : input.value);
    });
  }
  chrome.storage.local.get(Quietube.defaults).then(settings => {
    for (const key of fields) {
      const input = document.getElementById(key);
      if (input.type === 'checkbox') input.checked = settings[key];
      else input.value = settings[key];
      input.disabled = false;
    }
    ready = true;
    updateState();
    status.textContent = 'Ready · changes save automatically';
  }).catch(() => { status.textContent = 'Could not load settings. Reopen to retry.'; });
  document.querySelector('#clear').addEventListener('click', async () => {
    try {
      await chrome.storage.local.set({ videos: [], clearedAt: Date.now() });
      status.textContent = 'Local video collection cleared';
    } catch { reportError(); }
  });
})();
