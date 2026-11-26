from pathlib import Path
import time,urllib.request
from playwright.sync_api import sync_playwright
from PIL import Image
out=Path("render-output");out.mkdir(exist_ok=True)
preview=Path("docs/generated");preview.mkdir(parents=True,exist_ok=True)
url="http://127.0.0.1:8787"
for _ in range(90):
    try:
        urllib.request.urlopen(url,timeout=2);break
    except Exception:time.sleep(1)
else:raise RuntimeError(Path("/tmp/polylogue.log").read_text())
with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page(viewport={"width":1440,"height":900},device_scale_factor=1)
    for name,path in [("consultations","/"),("config","/config")]:
        page.goto(url+path,wait_until="networkidle")
        page.get_by_text("Polylogue",exact=True).first.wait_for()
        page.screenshot(path=str(out/(name+".png")),full_page=True)
    browser.close()
im=Image.open(out/"consultations.png");im.thumbnail((1200,900));im.save(preview/"preview.webp",quality=88)
