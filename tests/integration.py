"""Browser-level checks against representative YouTube markup, without an account."""
import json
from pathlib import Path
import sys

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sys.path.insert(0, '/tmp/assisted-app-playwright')
    from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
MOCK = """() => {
  window.saved = {}; window.listeners = [];
  window.chrome = { storage: {
    local: {
      get: async defaults => ({...defaults, ...window.saved}),
      set: async values => {
        const changes = {};
        for (const [key,value] of Object.entries(values)) {
          changes[key] = {oldValue: window.saved[key], newValue:value};
          window.saved[key] = value;
        }
        for (const listener of window.listeners) listener(changes, 'local');
      }
    }, onChanged: {addListener: fn => window.listeners.push(fn)}
  }};
}"""

def card(id, title, channel, short=False):
    href = f'/shorts/{id}' if short else f'/watch?v={id}'
    return f'''<ytd-rich-item-renderer><ytd-thumbnail><a id="thumbnail" href="{href}"><yt-image style="display:block;width:320px;height:180px"><img src="https://i.ytimg.com/vi/{id}/hqdefault.jpg"></yt-image></a></ytd-thumbnail><a id="video-title" href="{href}">{title}</a><ytd-channel-name>{channel}</ytd-channel-name></ytd-rich-item-renderer>'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1280, 'height': 900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://www.youtube.com/**', lambda route: route.fulfill(content_type='text/html', body='<html><body></body></html>'))
    page.route('https://i.ytimg.com/**', lambda route: route.abort())
    page.goto('https://www.youtube.com/')
    page.evaluate(MOCK)
    page.set_content('<ytd-browse page-subtype="home"><ytd-rich-grid-renderer>' + card('abcdefghijk', 'Space telescope explained', 'Science Lab') + card('12345678901', 'SHOCKING reveal', 'Noisy Channel') + card('zyxwvutsrqp', 'Space short', 'Science Lab', True) + '</ytd-rich-grid-renderer></ytd-browse><ytd-watch-flexy><div id="related">Recommendations</div></ytd-watch-flexy>')
    page.add_style_tag(path=str(ROOT / 'content.css'))
    page.add_script_tag(path=str(ROOT / 'shared.js'))
    page.add_script_tag(path=str(ROOT / 'content.js'))
    page.wait_for_function('document.querySelectorAll(".qt-overlay").length === 3')
    page.wait_for_function('window.saved.videos?.length === 3')
    assert page.locator('.qt-overlay').first.inner_text() == 'Video still unavailable'
    page.unroute('https://i.ytimg.com/**')
    page.route('https://i.ytimg.com/**', lambda route: route.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#88aa77"/></svg>'))
    page.evaluate("chrome.storage.local.set({frame:'1'})")
    page.wait_for_function('document.querySelectorAll(".qt-frame.qt-loaded").length === 3')
    assert '/hq1.jpg' in page.locator('.qt-frame').first.get_attribute('src')
    page.evaluate("chrome.storage.local.set({thumbnails:'original'})")
    page.wait_for_function('!document.querySelector(".qt-overlay")')
    page.evaluate("chrome.storage.local.set({thumbnails:'frames'})")
    page.wait_for_function('document.querySelectorAll(".qt-frame.qt-loaded").length === 3')
    page.evaluate("chrome.storage.local.set({home:'personal',topics:'space',hideShorts:true,hideRelated:true,blockedKeywords:'shocking'})")
    page.wait_for_selector('#quietube-feed .qt-video')
    assert page.locator('#quietube-feed .qt-video').count() == 1
    assert page.locator('#quietube-feed .qt-video h3').inner_text() == 'Space telescope explained'
    page.get_by_role('button', name='Surprise me').click()
    assert page.locator('.qt-pick a').get_attribute('href') == '/watch?v=abcdefghijk'
    assert page.get_by_role('button', name='Your only match').is_disabled()
    assert not page.locator('ytd-rich-grid-renderer').is_visible()
    assert not page.locator('#related').is_visible()
    assert 'search_query=space' in page.locator('.qt-topics a').get_attribute('href')
    assert page.locator('.qt-blind').count() == 0
    page.evaluate("chrome.storage.local.set({topics:'',blockedKeywords:''})")
    page.locator('.qt-blind summary').click()
    choices = page.locator('.qt-blind-choices button')
    choices.first.wait_for()
    assert sorted(choices.all_text_contents()) == ['Noisy Channel', 'Science Lab']
    assert not page.locator('.qt-grid').is_visible()
    choices.get_by_text('Science Lab').click()
    assert page.locator('.qt-blind-reveal a').get_attribute('href') == '/watch?v=abcdefghijk'
    page.get_by_role('button', name='Deal again').click()
    assert choices.count() == 2
    assert page.locator('.qt-blind-reveal a').count() == 0
    page.locator('.qt-blind summary').click()
    assert page.locator('.qt-grid').is_visible()
    page.evaluate("chrome.storage.local.set({topics:'space',blockedKeywords:'shocking'})")
    page.evaluate("chrome.storage.local.set({blockedChannels:'science lab'})")
    page.wait_for_selector('.qt-empty')
    assert page.locator('.qt-video').count() == 0
    page.evaluate("chrome.storage.local.set({home:'youtube',blockedChannels:'',thumbnails:'hidden'})")
    page.wait_for_function('!document.querySelector("#quietube-feed") && !document.querySelector(".qt-overlay")')
    assert page.locator('ytd-rich-grid-renderer').is_visible()
    assert page.locator('ytd-rich-item-renderer.qt-filtered').count() == 2
    page.evaluate("chrome.storage.local.set({enabled:false})")
    page.wait_for_function('document.documentElement.dataset.qtEnabled === "false"')
    assert page.locator('ytd-rich-item-renderer.qt-filtered').count() == 0
    assert page.locator('#related').is_visible()
    page.evaluate("chrome.storage.local.set({enabled:true,thumbnails:'frames',frame:'3',home:'personal',blockedKeywords:''})")
    page.wait_for_selector('#quietube-feed .qt-video')
    # Recycled cards must update their destination, frame, and collected metadata.
    page.evaluate("""() => {
      const card = document.querySelector('ytd-rich-item-renderer');
      card.querySelectorAll('a').forEach(a=>a.href='/watch?v=NewVid1234');
      card.querySelector('#video-title').textContent='Space recycled card';
    }""")
    # Invalid ten-character IDs are ignored rather than used for image requests.
    page.wait_for_function('!document.querySelector("ytd-rich-item-renderer").querySelector(".qt-overlay")')
    page.evaluate("""() => {
      const card = document.querySelector('ytd-rich-item-renderer');
      card.querySelectorAll('a').forEach(a=>a.href='/watch?v=NewVid12345');
    }""")
    page.wait_for_function('window.saved.videos?.some(v=>v.id === "NewVid12345")')
    assert page.locator('ytd-rich-item-renderer .qt-overlay').count() == 3
    page.get_by_role('button', name='Surprise me').click()
    first_pick = page.locator('.qt-pick a').get_attribute('href')
    page.get_by_role('button', name='Draw again').click()
    assert page.locator('.qt-pick a').get_attribute('href') != first_pick
    page.evaluate("chrome.storage.local.set({videos:[],clearedAt:Date.now()})")
    page.wait_for_selector('.qt-empty')
    page.wait_for_timeout(800)
    assert page.evaluate('window.saved.videos.length') == 0
    # Simulate a YouTube SPA navigation to search and back.
    page.evaluate("history.pushState({},'', '/results?search_query=space');document.dispatchEvent(new Event('yt-navigate-finish'))")
    page.wait_for_function('!document.querySelector("#quietube-feed")')
    page.evaluate("history.pushState({},'', '/');document.dispatchEvent(new Event('yt-navigate-finish'))")
    page.wait_for_selector('#quietube-feed')
    assert not errors, errors

    page.evaluate("chrome.storage.local.set({home:'youtube'})")
    page.wait_for_function('!document.querySelector("#quietube-feed")')
    page.evaluate("""() => {
      const card = document.createElement('yt-lockup-view-model');
      card.innerHTML = '<div style="position:absolute"><img width="320" height="180" src="https://i.ytimg.com/vi/Artwork1234/hqdefault.jpg"></div><a href="/watch?v=Artwork1234" id="video-title">New card</a>';
      document.body.append(card);
    }""")
    page.wait_for_function("getComputedStyle(document.querySelector('yt-lockup-view-model img')).content.includes('/Artwork1234/hq3.jpg')")
    assert page.locator('yt-lockup-view-model img').first.evaluate("img => getComputedStyle(img.parentElement).position") == 'absolute'
    page.evaluate("""() => {
      window.scans = 0;
      const query = document.querySelectorAll.bind(document);
      document.querySelectorAll = (...args) => { window.scans++; return query(...args); };
      for (let i = 0; i < 100; i++) document.body.append(document.createElement('span'));
    }""")
    page.wait_for_timeout(250)
    assert page.evaluate('window.scans') == 0

    # Popup saves through the actual event handlers, including every text keystroke.
    popup = browser.new_page(viewport={'width': 380, 'height': 1000}, device_scale_factor=2)
    popup.on('pageerror', lambda error: errors.append(str(error)))
    popup.add_init_script('(' + MOCK + ')()')
    popup.goto((ROOT / 'popup.html').as_uri())
    popup.wait_for_function('!document.querySelector("#enabled").disabled')
    popup.select_option('#home', 'personal')
    popup.locator('#topics').fill('space, cooking')
    popup.wait_for_function('window.saved.topics === "space, cooking"')
    popup.select_option('#thumbnails', 'hidden')
    assert popup.locator('#frame').is_disabled()
    popup.locator('#enabled').uncheck()
    assert popup.locator('body').get_attribute('class') == 'paused'
    popup.locator('#enabled').check()
    popup.screenshot(path=str(ROOT / 'preview.png'), full_page=True)
    assert not errors, errors
    browser.close()
    print('PASS: thumbnail fallback, local collection, topic ranking, filters, pause, recycled cards, clearing, SPA navigation, and popup settings')
