"""Run against a local Meridian server with Python Playwright and Chromium."""
import os
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

BASE = os.getenv("MERIDIAN_URL", "http://localhost:3136")
frames = [{"time": t, "path": f"/v2/radar/{t}"} for t in (1796990000, 1796990300)]
station = {"name": "Regression FM", "details": {"Country": "Japan"}}


def exercise(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850}, has_touch=width < 500)
    page.set_default_timeout(6500)
    errors, radar = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def respond(route):
        q = parse_qs(urlsplit(route.request.url).query)
        if q.get("layer") == ["radar"]:
            radar.append(route)
            if len(radar) == 1:
                route.fulfill(json=frames)
        elif q.get("layer") == ["radio"]:
            data = [station] if q.get("scope") == ["all"] else []
            route.fulfill(json={"stations": data, "more": False} if q.get("page") == ["0"] else data)
        elif q.get("layer") == ["search"]:
            route.fulfill(json=[])
        else:
            route.fulfill(status=503)

    page.route("https://**/*", lambda r: r.abort())
    page.route("**/api/feed?*", respond)
    page.goto(BASE + "/")
    page.fill("#query", "regression")
    page.press("#query", "Enter")
    page.locator("#results").get_by_text("Regression FM").first.wait_for()
    page.evaluate("document.querySelector('#query').blur()")
    page.evaluate("document.querySelector('#check-radar').click()")
    page.get_by_text("UTC · radar frame").first.wait_for(state="attached")
    with page.expect_request("**/api/feed?layer=radar*"):
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.evaluate("document.querySelector('#history').click()")
    page.get_by_text("Weather & radar · 2 frames").click()
    radar[1].fulfill(status=503)
    page.get_by_text("Refresh failed · previous radar frames").first.wait_for(state="attached")
    first = page.inner_text("#moment-time")
    page.press("#moment", "ArrowRight")
    assert page.inner_text("#moment-time") != first
    page.click("#live")
    if page.is_visible("#mobileLayers"):
        page.tap("#mobileLayers")
    page.get_by_text("Japan coast").first.click()
    page.get_by_text("photo locations").first.wait_for(state="attached")
    assert page.is_checked("#check-cameras") and page.is_checked("#check-stills")
    page.goto(BASE + "/cameras.html")
    page.select_option("#country", label="Japan")
    print(width, page.inner_text("#status"))
    assert page.inner_text("#status").startswith("72 ")
    page.click("#photos")
    page.select_option("#country", label="Japan")
    assert page.inner_text("#status").startswith("29 ")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.click("#browse")
    page.route("https://**/*", lambda r: r.fulfill(path="public/favicon.png"))
    page.select_option("#country", label="Taiwan")
    page.get_by_text("Image received").first.wait_for()
    page.check("#played")
    page.get_by_text("1 camera location", exact=True).wait_for()
    assert not page.inner_text("#status").startswith("0 ")
    assert not errors, errors
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for w in (1280, 390):
        exercise(browser, w)
