# Quietube

A small Manifest V3 extension for desktop YouTube in Chrome and Edge. No build step, account, API key, dependencies, or backend.

## Install

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Clone this repository or download and extract its ZIP. Click **Load unpacked** and select the folder containing `manifest.json`.
4. Refresh any YouTube tabs that were already open, then pin Quietube from your browser’s extensions menu.
5. Open its popup to change settings. Changes apply to open YouTube tabs automatically.

## Features

- **Thumbnail replacement:** Uses YouTube’s first, middle, or last generated still instead of the creator’s uploaded artwork. These are three predefined images, not arbitrary timestamps. Tries a smaller still if the larger one is unavailable, then shows a neutral placeholder. You can also hide thumbnails or keep originals.
- **Home modes:** Keep YouTube’s home feed, hide it, or replace it with **My feed**.
- **My feed:** Keeps up to 300 video records from cards loaded on YouTube pages while Quietube is enabled. Matches your topics against titles and channel names, applies your filters, then shows up to 24 results. Titles count twice as much as channel names; newer collected items break ties. Blank topics show the collected pool without topic filtering. Topic chips open ordinary YouTube searches so you can discover and collect matching videos. This does not fetch an independent catalog or use AI recommendations.
- **Filters:** Hide Shorts cards/shelves, watch-page recommendations, titles containing specified phrases, and channels whose names contain specified text. Filters work on home, search, and supported video cards. Entries are case-insensitive substrings separated by commas or new lines.
- **Surprise me** draws a video from My feed. **Blind pick** lets you choose between two channels before revealing the title when at least two channels match.
- **Pause:** Turning Quietube off restores the page and stops collecting video cards. Data already collected remains until you clear it or uninstall.

## Privacy and permissions

The only requested API permission is `storage`. The content script runs only on `https://www.youtube.com/*`. Settings and collected records (video ID, title, channel label, whether it is a Short, and time collected) use `chrome.storage.local`, not sync storage. Quietube does not record playback, upload data, add analytics, or contact a recommendation service. Replacement images load directly from YouTube’s `i.ytimg.com` image host. Ordinary YouTube page and search requests still go to YouTube.

Use **Fine-tune your feed → Clear locally collected videos** to erase the pool across open tabs. Cards already processed in those tabs are not immediately collected again; newly encountered cards can be collected. Turn Quietube off first if you want collection to remain stopped.

## Limits

This extension changes what your browser displays. It does not change your account’s server-side recommendations. My feed relies on the video cards YouTube has loaded, so its initial pool may be small and influenced by YouTube’s existing feed. Browse a topic search or subscriptions to diversify it. Hiding the home grid can stop YouTube from loading additional home cards, which is intentional; My feed is not an infinite feed.

YouTube’s generated-frame URLs are undocumented and can be low resolution or unavailable, especially for live/upcoming videos. A still can also contain clickbait text that is part of the video itself. DOM selectors can need updates when YouTube changes its layouts. Supported surfaces are the desktop homepage, search results, subscriptions cards, and watch-page sidebar; mobile YouTube, player end screens, and the Shorts player are outside this first version. Shorts filtering hides cards rather than blocking direct navigation to a Short. Channel filters use rendered channel labels, so handles match only when YouTube displays them.

## Verify

JavaScript syntax: `node --check shared.js`, `node --check content.js`, `node --check popup.js`.

The integration test uses Python Playwright and an installed Chrome executable. It runs against representative YouTube markup with a mocked extension-storage API; it does not log into YouTube:

```sh
python tests/integration.py
```

For a manual live check, open home, search, and a watch page; scroll to load new cards, change thumbnail modes, try a title/channel filter, enable My feed, navigate to a topic search and back, clear the local pool, then pause the extension. Settings should update without a page refresh after initial installation.

Platform references: [Chrome content scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts), [Chrome storage](https://developer.chrome.com/docs/extensions/reference/api/storage). Generated stills use the commonly observed [YouTube frame image patterns](https://stackoverflow.com/questions/2068344/how-do-i-get-a-youtube-video-thumbnail-from-the-youtube-api/20542029).
