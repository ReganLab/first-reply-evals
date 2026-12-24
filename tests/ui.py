"""Run with python tests/ui.py after installing Playwright and Chromium."""
from pathlib import Path
import shutil
import tempfile
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
url = "http://localhost:3123/"

with sync_playwright() as w, tempfile.TemporaryDirectory() as tmp:
    browser = w.chromium.launch(executable_path=shutil.which("chromium"))
    p = browser.new_page(viewport={"width": 1366, "height": 920})
    p.set_default_timeout(3000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    # Serve the real standalone app in memory. No credentials or model calls.
    p.route(url + "**", lambda r: r.fulfill(path=root / "index.html", content_type="text/html")
            if r.request.url == url else r.fulfill(json=[]))
    p.goto(url)

    def switch():
        p.click("#switchLang")

    def click(text):
        p.get_by_text(text, exact=True).first.click()

    def export():
        with p.expect_download() as event:
            p.locator("main button").first.click()
        path = Path(tmp) / "report.html"
        event.value.save_as(path)
        return path.read_text(encoding="utf-8")

    assert p.locator("html").get_attribute("lang") == "en"
    assert "Interview rejection" in p.inner_text("body")
    click("Rating guide")
    click("Close")
    before = p.inner_text(".reply")
    p.locator(".rate button").first.click()
    switch()
    assert "盲评工作台" in p.inner_text("body") and p.inner_text(".reply") == before
    p.reload()
    assert p.locator(".rate .chosen").count() == 1
    switch()
    click("Compare")
    assert p.locator(".stats b").all_text_contents() == ["3", "24", "4"]
    assert p.locator("#results tr").count() == 9
    p.select_option("#comparisonLang", "English")
    assert p.locator(".stats b").all_text_contents() == ["2", "16", "4"]
    switch()
    assert p.input_value("#comparisonLang") == "English"
    assert "跨场景对比" in export()
    switch()
    click("Reports")
    assert "Synthetic data" in p.inner_text("body")
    assert "<details open>" in export()
    p.click("#newCase")
    p.select_option("#template", label="Outdated preference")
    p.fill("[name=msg]", "A custom message")
    p.fill("[name=r0]", "Reply <script>throw 1</script>")
    p.select_option("[name=mode]", "API")
    assert p.is_disabled("#go")
    switch()
    p.select_option("[name=mode]", index=0)
    assert p.input_value("[name=msg]") == "A custom message"
    assert p.input_value("[name=r0]").startswith("Reply")
    assert p.input_value("[name=name]") == "旧偏好冲突"
    switch()
    p.click("#go")
    assert "at least two" in p.inner_text("#error")
    p.fill("[name=r1]", "Another reply")
    p.click("#go")
    assert "GPT" not in p.inner_text("main")
    for i in range(2):
        for j in range(7):
            p.locator(".rate").nth(j).locator("button").nth(0 if i == 0 and j == 6 else 4).click()
        p.click(".wide")
    assert "Flagged replies · 1" in p.inner_text("body")
    assert "&lt;script&gt;" in export()
    click("Compare")
    assert p.locator(".stats b").all_text_contents() == ["1", "2", "1"]
    assert p.locator("#results tr").nth(1).locator("td").nth(1).inner_text() == "0 / 1"
    assert p.locator("#results tr").nth(2).locator("td").nth(4).inner_text() == "—"
    # Existing V1 records have no locale or demo ID.
    p.evaluate("""() => {
       const old=JSON.parse(localStorage.getItem("fre-v1"))[0]
       const copy=structuredClone(old)
       copy.a+=" changed"
       const renamed=structuredClone(old)
       renamed.rows[0].model="Other"
       localStorage.setItem("fre-v1",JSON.stringify([old,copy,renamed]))
    }""")
    p.reload()
    click("Compare")
    assert p.locator("#comparisonGroup option").count() == 3
    for width in [375, 1024]:
        p.set_viewport_size({"width": width, "height": 812})
        for tab in ["Compare", "History", "Reports"]:
            p.get_by_text(tab, exact=True).first.click()
            assert p.evaluate("document.body.scrollWidth") <= width
    assert not errors, errors
    browser.close()
    print("Bilingual review, comparison, isolation and export checks passed.")
