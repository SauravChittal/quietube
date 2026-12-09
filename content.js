/* global Quietube, chrome */
(() => {
  const Q = Quietube;
  const cardSelector = 'ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,ytd-grid-video-renderer,yt-lockup-view-model';
  let settings = { ...Q.defaults };
  let videos = new Map();
  const encountered = new WeakMap();
  const hosts = new WeakMap();
  const pendingCards = new Set();
  let refreshAll = false;
  const artSelector = 'a#thumbnail img, ytd-thumbnail img, yt-thumbnail-view-model img, .yt-lockup-view-model__content-image img, .ytLockupViewModelContentImage img, img[src*="ytimg.com/vi"]';
  function artworkId(image) {
    const link = image.closest('a[href]');
    if (link) return Q.videoId(link.href);
    const url = image.currentSrc || image.src;
    return url.match(/^https:\/\/(?:i\d*|img)\.ytimg\.com\/(?:vi|vi_webp)\/([\w-]{11})\//)?.[1]
      || Q.videoId(image.closest(cardSelector)?.querySelector('a[href*="/watch?"], a[href^="/shorts/"]')?.href);
  }
  let scanTimer, saveTimer, panel, panelSignature = '', clearing = 0;

  const text = (root, selector) => root.querySelector(selector)?.textContent.trim() || '';
  function readCard(card) {
    const link = card.querySelector('a#video-title,a#video-title-link,a.yt-lockup-metadata-view-model__title,a[href*="/watch?"],a[href^="/shorts/"]');
    const id = Q.videoId(link?.href);
    const title = text(card, '#video-title,#video-title-link,.yt-lockup-metadata-view-model__title') || link?.getAttribute('title') || '';
    if (!id || !title) return null;
    const channel = text(card, 'ytd-channel-name,#channel-name,.yt-content-metadata-view-model__metadata-row a[href^="/@"],a[href^="/@"],a[href^="/channel/"]');
    return { id, title, channel, short: !!card.querySelector('a[href^="/shorts/"]'), seen: Date.now() };
  }

  function queueSave() {
    clearTimeout(saveTimer);
    const epoch = clearing;
    saveTimer = setTimeout(async () => {
      try {
        const stored = await chrome.storage.local.get({ videos: [], clearedAt: 0 });
        if (epoch !== clearing || stored.clearedAt > clearing) return;
        const merged = new Map(stored.videos.map(v => [v.id, v]));
        for (const [id, video] of videos) merged.set(id, video);
        const bounded = [...merged.values()].sort((a, b) => b.seen - a.seen).slice(0, 300);
        await chrome.storage.local.set({ videos: bounded });
      } catch { /* A reload invalidates extension contexts. Leave the page usable. */ }
    }, 600);
  }

  function removeHost(host) {
    const existing = hosts.get(host);
    existing?.overlay.remove();
    existing?.image.style.removeProperty('--qt-still');
    existing?.image.classList.remove('qt-replaced');
    host.classList.remove('qt-thumbnail', 'qt-static');
    hosts.delete(host);
  }

  function replaceThumbnail(image, id) {
    const host = image.parentElement?.tagName === 'PICTURE' ? image.parentElement.parentElement : image.parentElement;
    if (!host) return;
    const key = `${id}:${settings.frame}`;
    const existing = hosts.get(host);
    if (existing?.key === key && existing.overlay.parentNode === host && existing.image === image) return;
    if (existing) removeHost(host);
    host.classList.toggle('qt-static', getComputedStyle(host).position === 'static');
    host.classList.add('qt-thumbnail');
    const overlay = document.createElement('span');
    overlay.className = 'qt-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.textContent = 'Video still unavailable';
    const frame = document.createElement('img');
    frame.className = 'qt-frame';
    frame.alt = '';
    frame.loading = 'lazy';
    frame.referrerPolicy = 'no-referrer';
    let lowResolution = false;
    function fallback() {
      if (lowResolution) { frame.remove(); return; }
      lowResolution = true;
      frame.src = `https://i.ytimg.com/vi/${id}/${settings.frame}.jpg`;
    }
    frame.addEventListener('error', fallback);
    frame.addEventListener('load', () => {
      // YouTube can return a decodable 120px placeholder instead of a failed request.
      if (!lowResolution && frame.naturalWidth <= 120) fallback();
      else if (hosts.get(host)?.overlay === overlay) {
        image.style.setProperty('--qt-still', 'url("' + frame.src + '")');
        image.classList.add('qt-replaced');
        frame.classList.add('qt-loaded');
        overlay.hidden = true;
      }
    });
    frame.src = `https://i.ytimg.com/vi/${id}/hq${settings.frame}.jpg`;
    overlay.append(frame);
    host.append(overlay);
    hosts.set(host, { key, overlay, image });
  }

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function addSurprisePicker(bar, ranked) {
    const button = element('button', 'qt-draw', 'Surprise me');
    button.type = 'button';
    const result = element('div', 'qt-pick');
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('aria-atomic', 'true');
    let remaining = [...ranked];
    let previous;
    button.addEventListener('click', () => {
      if (!remaining.length) remaining = [...ranked];
      const candidates = remaining.filter(video => video !== previous);
      const pool = candidates.length ? candidates : remaining;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      remaining = remaining.filter(video => video !== pick);
      previous = pick;

      const watch = element('a', '', pick.title);
      watch.href = `/watch?v=${pick.id}`;
      result.replaceChildren(watch);
      if (pick.channel) result.append(element('span', '', pick.channel));
      button.textContent = ranked.length > 1 ? 'Draw again' : 'Your only match';
      button.disabled = ranked.length === 1;
    });
    bar.append(button);
    bar.after(result);
  }

  function addBlindPick(panel, ranked) {
    const channels = new Map();
    for (const video of ranked) {
      const name = video.channel.trim().toLowerCase();
      if (!name) continue;
      if (!channels.has(name)) channels.set(name, []);
      channels.get(name).push(video);
    }
    if (channels.size < 2) return;

    const game = element('details', 'qt-blind');
    const summary = element('summary', '', 'Blind pick');
    const choices = element('div', 'qt-blind-choices');
    const reveal = element('p', 'qt-blind-reveal');
    reveal.setAttribute('aria-live', 'polite');
    const deal = element('button', 'qt-draw', 'Deal again');
    deal.type = 'button';

    function startRound() {
      choices.replaceChildren();
      reveal.replaceChildren();
      deal.hidden = true;
      const groups = [...channels.values()];
      for (let i = 0; i < 2; i++) {
        const index = Math.floor(Math.random() * groups.length);
        const [group] = groups.splice(index, 1);
        const video = group[Math.floor(Math.random() * group.length)];
        const choice = element('button', 'qt-draw', video.channel);
        choice.type = 'button';
        choice.addEventListener('click', () => {
          const watch = element('a', '', video.title);
          watch.href = `/watch?v=${video.id}`;
          reveal.replaceChildren(watch);
          deal.hidden = false;
          watch.focus();
          choices.replaceChildren();
        });
        choices.append(choice);
      }
    }
    game.addEventListener('toggle', () => {
      if (game.open) startRound();
    });
    deal.addEventListener('click', () => {
      startRound();
      choices.firstElementChild.focus();
    });
    game.append(summary, element('p', '', 'Choose a channel to reveal a video.'), choices, reveal, deal);
    panel.append(game);
  }

  function renderFeed() {
    const home = document.querySelector('ytd-browse[page-subtype="home"]');
    const active = settings.enabled && settings.home !== 'youtube' && location.pathname === '/' && home;
    if (!active) { panel?.remove(); panel = null; panelSignature = ''; return; }
    const ranked = Q.rank([...videos.values()], settings);
    const topics = [...new Set(Q.terms(settings.topics))].slice(0, 20);
    const signature = JSON.stringify([settings, ranked.map(v => [v.id, v.title, v.channel]), topics]);
    if (panel?.isConnected && panelSignature === signature) return;
    panel?.remove();
    panel = element('section', 'qt-feed');
    panel.id = 'quietube-feed';
    panel.setAttribute('aria-label', 'Quietube home');
    const heading = element('div', 'qt-feed-heading');
    heading.append(element('span', 'qt-kicker', 'QUIETUBE / A LITTLE LESS NOISE'));
    heading.append(element('h1', '', settings.home === 'hidden' ? 'A little room to breathe.' : 'Follow your curiosity.'));
    heading.append(element('p', '', settings.home === 'hidden' ? 'Your home feed is hidden. Search for something with intention, or visit your subscriptions.' : 'Your topics. A quieter place to start.'));
    panel.append(heading);
    if (settings.home === 'personal') {
      if (topics.length) {
        const chips = element('nav', 'qt-topics');
        chips.setAttribute('aria-label', 'Search your topics');
        for (const topic of topics) {
          const link = element('a', '', `${topic} ↗`);
          link.href = `/results?search_query=${encodeURIComponent(topic)}`;
          chips.append(link);
        }
        panel.append(chips);
      }
      const bar = element('div', 'qt-section-bar');
      bar.append(element('h2', '', 'My feed'), element('span', '', 'From videos collected on pages you browse · stored locally'));
      panel.append(bar);
      if (!ranked.length) {
        const empty = element('div', 'qt-empty');
        empty.append(element('h3', '', 'Start with something you love.'), element('p', '', 'Add topics in the extension popup, then browse a topic search or your subscriptions. Matching videos will appear here when you come back.'));
        panel.append(empty);
      } else {
        addSurprisePicker(bar, ranked);
        addBlindPick(panel, ranked);
        const grid = element('div', 'qt-grid');
        for (const video of ranked) {
          const link = element('a', 'qt-video');
          link.href = `/watch?v=${video.id}`;
          const visual = element('div', 'qt-video-visual');
          visual.append(element('span', '', 'Video still'));
          if (settings.thumbnails !== 'hidden') {
            const img = element('img');
            img.alt = '';
            img.loading = 'lazy';
            img.referrerPolicy = 'no-referrer';
            img.src = `https://i.ytimg.com/vi/${video.id}/${settings.thumbnails === 'original' ? 'hqdefault' : `hq${settings.frame}`}.jpg`;
            img.addEventListener('error', () => img.remove());
            img.addEventListener('load', () => { if (img.naturalWidth <= 120) img.remove(); });
            visual.append(img);
          }
          link.append(visual, element('h3', '', video.title), element('p', '', video.channel || 'YouTube video'));
          grid.append(link);
        }
        panel.append(grid);
      }
      panel.append(element('p', 'qt-footnote', 'Ranked by topic matches in titles and channel names. This feed uses a local collection, so it gets more useful as you explore. Manage topics and filters in the Quietube popup.'));
    }
    home.prepend(panel);
    panelSignature = signature;
  }

  function scan(cards = document.querySelectorAll(cardSelector), full = true) {
    const root = document.documentElement;
    root.dataset.qtEnabled = String(settings.enabled);
    root.dataset.qtThumbnails = settings.thumbnails;
    root.dataset.qtHome = settings.home;
    root.dataset.qtRelated = String(settings.hideRelated);
    root.dataset.qtShorts = String(settings.hideShorts);
    let changed = false;
    cards.forEach(card => {
      if (!card.isConnected) return;
      for (const image of card.querySelectorAll(artSelector)) {
        if (image.closest(".qt-overlay")) continue;
        const id = artworkId(image);
        if (settings.enabled && settings.thumbnails === "frames" && id) replaceThumbnail(image, id);
      }
      for (const host of card.querySelectorAll(".qt-thumbnail")) {
        const original = host.querySelector("img:not(.qt-frame)");
        if (!original || !artworkId(original) || !settings.enabled || settings.thumbnails !== "frames") removeHost(host);
      }
      const video = readCard(card);
      const fingerprint = video ? `${video.id}:${video.title}:${video.channel}` : '';
      card.classList.toggle('qt-filtered', !!(settings.enabled && video && (Q.blocked(video, settings) || (settings.hideShorts && video.short))));
      if (settings.enabled && video && encountered.get(card) !== fingerprint) {
        encountered.set(card, fingerprint);
        if (!videos.has(video.id) || videos.get(video.id).title !== video.title || videos.get(video.id).channel !== video.channel) {
          videos.set(video.id, video);
          changed = true;
        }
      }
    });
    if (changed) {
      videos = new Map([...videos].sort((a, b) => b[1].seen - a[1].seen).slice(0, 300));
      queueSave();
    }
    if (full || changed || !panel?.isConnected && settings.home !== 'youtube') renderFeed();
  }

  function schedule(full = false) {
    refreshAll ||= full === true;
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      if (refreshAll) scan();
      else scan(pendingCards, false);
      refreshAll = false;
      pendingCards.clear();
    }, 50);
  }
  chrome.storage.local.get({ ...Q.defaults, videos: [], clearedAt: 0 }).then(stored => {
    settings = { ...Q.defaults, ...stored };
    delete settings.videos;
    videos = new Map(stored.videos.map(v => [v.id, v]));
    clearing = stored.clearedAt;
    const observer = new MutationObserver(records => {
      if (!settings.enabled) return;
      for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (!target || target.closest('#quietube-feed,.qt-overlay,#movie_player')) continue;
        const card = target.closest(cardSelector);
        if (card) {
          pendingCards.add(card.closest('ytd-rich-item-renderer') || card);
          continue;
        }
        if (record.attributeName === 'page-subtype') schedule(true);
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1 || node.id === 'quietube-feed') continue;
          if (node.matches(cardSelector)) pendingCards.add(node);
          else node.querySelectorAll(cardSelector).forEach(item => pendingCards.add(item));
          if (settings.home !== 'youtube' && node.matches('ytd-browse')) schedule(true);
        }
      }
      if (pendingCards.size) schedule();
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src', 'href', 'page-subtype'] });
    document.addEventListener('yt-navigate-finish', () => schedule(true));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      for (const key of Object.keys(Q.defaults)) if (changes[key]) settings[key] = changes[key].newValue ?? Q.defaults[key];
      if (changes.clearedAt) {
        clearing = changes.clearedAt.newValue;
        videos.clear();
        clearTimeout(saveTimer);
      } else if (changes.videos) {
        videos = new Map((changes.videos.newValue || []).map(v => [v.id, v]));
      }
      if (Object.keys(Q.defaults).some(key => changes[key])) schedule(true);
      else renderFeed();
    });
    scan();
  }).catch(() => { /* No page changes if settings cannot be loaded. */ });
})();
