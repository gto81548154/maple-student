# [194차수] 펜 잠금 중 두 손가락 이동·확대 + 쪽 넘김 버튼 손바닥 막기 — 화면 시험
# 쓰는 법: npx vite --config tests/browser/notebook194-harness/vite.config.js 를 켜 두고  python3 tests/browser/notebook194.browser.py
import asyncio, sys
from playwright.async_api import async_playwright
ok = bad = 0
def check(name, cond, got=""):
    global ok, bad
    print(("통과 " if cond else "실패 ") + name, got if not cond else "")
    if cond: ok += 1
    else: bad += 1
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1024, "height": 768}, has_touch=True)
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        async def touch(kind, pts):
            await cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i, "radiusX": r, "radiusY": r} for (i, x, y, r) in pts]})
        async def pen(kind, x, y, buttons=1):
            await cdp.send("Input.dispatchMouseEvent", {"type": kind, "x": x, "y": y, "button": "left", "buttons": buttons, "clickCount": 1, "pointerType": "pen"})
        async def state(): return await page.evaluate("window.__state()")
        async def fresh(tool="pen"):
            await page.goto("http://localhost:5194/?tool=" + tool); await page.wait_for_selector(".nb-paper[aria-busy=false]"); await page.wait_for_timeout(700)

        await fresh()
        # 1. 한 손가락(손바닥)은 아무 일도 안 한다
        await touch("touchStart", [(0, 500, 400, 10)]); await touch("touchMove", [(0, 500, 250, 10)]); await touch("touchEnd", [])
        s = await state(); check("펜 잠금: 한 손가락으로는 안 움직이고 안 그려짐", s["zoom"] == 100 and s["ink"] == 0 and s["top"] == 0, s)
        # 2. 두 손가락 벌리기 → 확대
        await touch("touchStart", [(0, 450, 400, 10), (1, 550, 400, 10)])
        for d in range(10, 110, 10): await touch("touchMove", [(0, 450 - d, 400, 10), (1, 550 + d, 400, 10)])
        await touch("touchEnd", [])
        s = await state(); check("펜 잠금: 두 손가락 벌리면 확대", s["zoom"] > 150 and s["ink"] == 0, s)
        # 3. 두 손가락 같이 밀기 → 화면 이동
        t0 = s["top"]
        await touch("touchStart", [(0, 450, 500, 10), (1, 550, 500, 10)])
        for d in range(10, 160, 10): await touch("touchMove", [(0, 450, 500 - d, 10), (1, 550, 500 - d, 10)])
        await touch("touchEnd", [])
        s2 = await state(); check("펜 잠금: 두 손가락으로 밀면 화면 이동", s2["top"] > t0 + 100 and abs(s2["zoom"] - s["zoom"]) <= 3 and s2["ink"] == 0, (t0, s2))
        # 4. 펜으로는 계속 써진다
        await pen("mousePressed", 500, 300); await pen("mouseMoved", 540, 320); await pen("mouseReleased", 540, 320, 0)
        s = await state(); check("두 손가락 이동 뒤에도 펜 필기 됨", s["ink"] == 1, s)
        # 5. 펜 쓴 직후(0.5초 안) 두 손가락은 안 받는다
        z = s["zoom"]
        await touch("touchStart", [(0, 450, 400, 10), (1, 550, 400, 10)]); await touch("touchMove", [(0, 400, 400, 10), (1, 600, 400, 10)]); await touch("touchEnd", [])
        s = await state(); check("펜 쓴 직후의 손 터치는 버림", s["zoom"] == z, s)
        # 6. 넓게 닿은 것(손바닥 크기) 두 개는 안 받는다
        await page.wait_for_timeout(700)
        await touch("touchStart", [(0, 450, 400, 45), (1, 550, 400, 45)]); await touch("touchMove", [(0, 400, 400, 45), (1, 600, 400, 45)]); await touch("touchEnd", [])
        s = await state(); check("넓게 닿은 손바닥 두 군데는 버림", s["zoom"] == z, s)
        # 7. 따로따로 늦게 닿은 두 터치는 안 받는다(손바닥 얹고 한참 뒤 손가락)
        await touch("touchStart", [(0, 450, 400, 10)]); await page.wait_for_timeout(600)
        await touch("touchStart", [(0, 450, 400, 10), (1, 550, 400, 10)]); await touch("touchMove", [(0, 450, 400, 10), (1, 650, 400, 10)]); await touch("touchEnd", [])
        s = await state(); check("늦게 따로 닿은 두 터치는 버림", s["zoom"] == z, s)
        # 8. 펜 필기 중 손이 닿아도 획이 안 끊긴다
        await pen("mousePressed", 400, 300); await pen("mouseMoved", 420, 310)
        await touch("touchStart", [(0, 600, 500, 10), (1, 700, 500, 10)]); await touch("touchMove", [(0, 600, 450, 10), (1, 700, 450, 10)])
        await pen("mouseMoved", 460, 330); await pen("mouseReleased", 460, 330, 0); await touch("touchEnd", [])
        s3 = await state(); check("펜 필기 중 손이 닿아도 획 유지·화면 그대로", s3["ink"] == 2 and s3["zoom"] == z, s3)

        # 쪽 넘김 버튼
        await fresh(); nb = await page.locator(".nb-next").bounding_box(); x, y = nb["x"] + nb["width"] / 2, nb["y"] + nb["height"] / 2
        await touch("touchStart", [(0, x, y, 10)]); await page.wait_for_timeout(900); await touch("touchEnd", [])
        await page.wait_for_timeout(100); s = await state(); check("쪽 버튼: 오래 얹은 손은 안 넘김", s["page"] == 1, s)
        await touch("touchStart", [(0, x, y, 45)]); await page.wait_for_timeout(60); await touch("touchEnd", [])
        await page.wait_for_timeout(100); s = await state(); check("쪽 버튼: 넓게 닿은 손바닥은 안 넘김", s["page"] == 1, s)
        await pen("mousePressed", 500, 300); await pen("mouseReleased", 500, 300, 0)
        await touch("touchStart", [(0, x, y, 10)]); await page.wait_for_timeout(60); await touch("touchEnd", [])
        await page.wait_for_timeout(100); s = await state(); check("쪽 버튼: 펜 쓴 직후 손 터치는 안 넘김", s["page"] == 1, s)
        await page.wait_for_timeout(800)
        await touch("touchStart", [(0, x, y, 10)]); await page.wait_for_timeout(60); await touch("touchEnd", [])
        await page.wait_for_timeout(150); s = await state(); check("쪽 버튼: 손가락으로 짧게 톡 누르면 넘김", s["page"] == 2, s)
        await pen("mousePressed", x, y); await pen("mouseReleased", x, y, 0)
        await page.wait_for_timeout(150); s = await state(); check("쪽 버튼: 펜으로 누르면 넘김", s["page"] == 3, s)
        await page.locator(".nb-prev").focus(); await page.keyboard.press("Enter")
        await page.wait_for_timeout(150); s = await state(); check("쪽 버튼: 키보드로 누르면 넘김", s["page"] == 2, s)

        # 화면 이동 도구는 193 그대로
        await fresh("move")
        await touch("touchStart", [(0, 450, 400, 10), (1, 550, 400, 10)])
        for d in range(10, 110, 10): await touch("touchMove", [(0, 450 - d, 400, 10), (1, 550 + d, 400, 10)])
        await touch("touchEnd", [])
        s = await state(); check("화면 이동 도구: 두 손가락 확대는 예전 그대로", s["zoom"] > 150, s)
        await page.screenshot(path="/tmp/nb194.png")
        await b.close()
    print(f"통과 {ok} · 실패 {bad}"); sys.exit(1 if bad else 0)
asyncio.run(main())
