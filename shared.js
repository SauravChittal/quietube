(() => {
  const defaults = Object.freeze({
    enabled: true, thumbnails: 'frames', frame: '2', home: 'youtube',
    hideRelated: false, hideShorts: false, topics: '', blockedKeywords: '', blockedChannels: ''
  });
  const terms = value => String(value || '').split(/[,\n]/).map(x => x.trim().toLowerCase()).filter(Boolean);
  const videoId = value => {
    try {
      const url = new URL(value, 'https://www.youtube.com');
      if (url.hostname !== 'www.youtube.com' && url.hostname !== 'youtube.com') return null;
      const id = url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname.match(/^\/(?:shorts|live)\/([^/]+)/)?.[1];
      return /^[\w-]{11}$/.test(id || '') ? id : null;
    } catch { return null; }
  };
  const blocked = (video, settings) => terms(settings.blockedKeywords).some(x => video.title.toLowerCase().includes(x))
    || terms(settings.blockedChannels).some(x => video.channel.toLowerCase().includes(x));
  const rank = (videos, settings) => {
    const topics = terms(settings.topics);
    return videos.filter(v => !blocked(v, settings) && !(settings.hideShorts && v.short))
      .map(v => ({ ...v, score: topics.reduce((n, topic) => n + (v.title.toLowerCase().includes(topic) ? 2 : 0) + (v.channel.toLowerCase().includes(topic) ? 1 : 0), 0) }))
      .filter(v => !topics.length || v.score > 0)
      .sort((a, b) => b.score - a.score || b.seen - a.seen || a.id.localeCompare(b.id)).slice(0, 24);
  };
  globalThis.Quietube = { defaults, terms, videoId, blocked, rank };
})();
