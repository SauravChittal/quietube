# Quietube

Quietube replaces clickbait thumbnails on desktop YouTube with stills from the videos. Keep the familiar home page, clear it for a search-first experience, or build a feed around a few topics you want to explore.

**Chrome and Edge** · Manifest V3 · No build step · No API key

[Install](#install) · [Try My feed](#try-my-feed) · [Privacy](#privacy) · [Contributing](#contributing)

<img align="right" src="docs/settings.png" width="255" alt="Quietube settings showing the default middle still and YouTube home feed">

## Install

1. Select **Code → Download ZIP** on GitHub. Extract the archive and keep the folder somewhere permanent.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode**, click **Load unpacked**, and choose the extracted folder containing `manifest.json`.
4. Refresh any open YouTube tabs. Pin Quietube from the browser’s Extensions menu to keep the controls handy.

Quietube starts with the middle still selected. Open the popup to try the first or last still, hide thumbnails, or restore the original artwork. Changes save automatically.

## Try My feed

Choose **YouTube home → Replace with My feed** and enter `astronomy, photography` under **My topics**. Click a topic to search YouTube, browse a few results, then return home. Quietube uses the video cards that loaded as you browsed, so you can populate the feed without playing anything.

- **Surprise me** draws one matching video. Choose **Draw again** to cycle through the rest before any repeats.
- **Blind pick** hides the grid and offers two channel names. Choose one to reveal the title, then open the video or deal again. This appears when at least two named channels match.
- **Fine-tune your feed** hides titles or channels containing phrases you specify. Separate phrases with commas or new lines. Matching ignores case.

<br clear="right">

You can also hide Shorts shelves and cards, hide watch-page recommendations, or choose **Hide the home feed** to start with a blank page. The switch at the top of the popup pauses Quietube.

### How videos are ranked

Quietube stores up to 300 recently collected videos and shows up to 24 matches. Each topic adds two points for a title match and one for a channel match. With the topics above, the results might look like this.

| Video title | Channel | Score |
| --- | --- | ---: |
| Night sky photography | Astronomy Club | 3 |
| Astronomy for beginners | Field Notes | 2 |
| Choosing a tripod | Photography Lab | 1 |

More recently collected videos win ties. Leave **My topics** blank to browse the collection in recency order. Your keyword, channel, and Shorts filters apply to both the grid and the two pickers.

## Privacy

Quietube runs on `https://www.youtube.com/*` and requests the `storage` permission. While enabled, it saves settings and video card metadata locally in your browser profile, including when you keep YouTube’s own home feed. Each record includes the video ID, title, displayed channel name, Shorts flag, and collection time.

Replacement images load from YouTube’s `i.ytimg.com` host. Topic links open regular YouTube searches. Quietube has no analytics, playback tracking, or external recommendation service.

To erase the collection and keep it empty, pause Quietube and choose **Fine-tune your feed → Clear locally collected videos**.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| My feed is empty | Browse a topic search or your subscriptions, then return home. Check your filters if the grid stays empty. |
| A still is blurry or missing | Try another frame. YouTube provides three preset stills through undocumented image URLs. Some videos, especially upcoming streams, have limited imagery. |
| A filter misses a channel | Use the displayed channel name. Handles match only when YouTube displays them. |
| Changes after an update are missing | Reload Quietube on your browser’s extensions page, then refresh YouTube. |

Quietube targets desktop home, search, subscriptions, and watch-page recommendation cards. YouTube layout changes can affect coverage. The Shorts player, player end screens, and mobile site are outside the current scope.

## Contributing

Clone the project and load the repository folder using the [installation steps](#install).

```sh
git clone https://github.com/SauravChittal/quietube.git
cd quietube
```

The content script in [content.js](content.js) handles YouTube cards and the custom feed. [shared.js](shared.js) contains settings defaults, filters, and ranking. The [popup](popup.html) saves preferences through [popup.js](popup.js).

### Run the browser tests

With Python 3 and Google Chrome installed, run the following in a virtual environment.

```sh
python -m pip install playwright
python tests/integration.py
```

The suite uses headless Chrome, simulated YouTube pages, and mock extension storage. It covers still loading and fallback, filtering, feed picks, navigation, recycled cards, and popup settings. For Edge, set `QUIETUBE_BROWSER` to `msedge` before running the test.

For layout changes, also check a live YouTube page. Scroll until new cards load, switch stills, navigate to a video and back, and pause the extension to check that the original layout returns.

[Report a bug](https://github.com/SauravChittal/quietube/issues/new) with the browser version, affected page, Quietube settings, and steps to reproduce. For pull requests, describe the behavior change and how you verified it.
