from playwright.sync_api import sync_playwright
from qcw_shot import OUT, open_page, serve

URL = serve()


def open_at(b, path='index.html', **ctx):
    pg = open_page(b, URL + path, 'Warp' if path.startswith('en/') else '反り', '0.0720', **ctx)
    pg.evaluate("localStorage.removeItem('tape-warp-calc-inputs')"); pg.reload(); pg.wait_for_load_state('networkidle')
    pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(300)
    return pg


def shots(b, path, pre):
    pg = open_at(b, path, viewport={'width': 1100, 'height': 1000}, color_scheme='light')
    pg.screenshot(path=str(OUT / f'{pre}main.png'), full_page=False)
    pg.evaluate("document.getElementById('graphs').open = true")
    pg.evaluate("window.scrollTo(0, document.getElementById('region').getBoundingClientRect().top + scrollY - 120)")
    pg.wait_for_timeout(200)
    pg.screenshot(path=str(OUT / f'{pre}charts.png'), full_page=False)
    pg.evaluate("window.scrollTo(0, 0)")
    pg.click('#phase button[data-v="0"]'); pg.wait_for_timeout(200)
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(100)
    pg.locator('#side').locator('xpath=..').screenshot(path=str(OUT / f'{pre}before.png'))
    pg.click('#shape button[data-v="end"]'); pg.click('#phase button[data-v="2"]'); pg.wait_for_timeout(200)
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(100)
    pg.locator('#side').locator('xpath=..').screenshot(path=str(OUT / f'{pre}end.png'))
    pg.click('#shape button[data-v="bow"]'); pg.wait_for_timeout(200)
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(100)
    pg.locator('#side').locator('xpath=..').screenshot(path=str(OUT / f'{pre}3d.png'))
    pg.click('#mount button[data-v="bolt"]'); pg.click('#phase button[data-v="0"]'); pg.wait_for_timeout(200)
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(100)
    pg.locator('#side').locator('xpath=..').screenshot(path=str(OUT / f'{pre}bolt.png'))
    pg.click('#phase button[data-v="2"]'); pg.click('#mount button[data-v="strip"]'); pg.wait_for_timeout(200)
    pg.click('#tab-explain'); pg.wait_for_timeout(200)
    pg.set_viewport_size({'width': 900, 'height': 1000})
    pg.evaluate("window.scrollTo(0, 0)"); pg.wait_for_timeout(200)
    pg.screenshot(path=str(OUT / f'{pre}explain.png'), clip={'x': 0, 'y': 0, 'width': 900, 'height': 1000})
    m = open_at(b, path, viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, color_scheme='dark')
    m.screenshot(path=str(OUT / f'{pre}mobile.png'))


with sync_playwright() as p:
    b = p.chromium.launch()
    shots(b, 'index.html', '')
    shots(b, 'en/index.html', 'en-')
    b.close()
print('docs/screenshots/ に保存しました')
