"""VITE_STUDENT_SYNC_API_URL=http://127.0.0.1:5188/student-bundle 로 빌드한 앱의 화면 검사.
vite preview --host 127.0.0.1 --port 5188 실행 뒤 python tests/browser/listen.browser.py
"""
import io
import os
import re
import wave
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:5188"
EXAM = "2024-03-g1"
MISSING = "2024-04-g1"


def sentence(no, word):
    return {"id": no, "speaker": "M (남자)", "text": "Please bring ____.",
            "answers": [word], "say": f"[{word}] 소리".strip("[]"), "why": f"{word}가 그렇게 들리는 까닭", "start": 1, "end": 2.3, "start2": 4, "end2": 5}


DATA = {"title": "연습 회차", "page": "딕테이션 2쪽", "examId": EXAM, "items": [
    {"no": "03", "sentences": [sentence("3a", "chalk"), sentence("3b", "paper")]},
    {"no": "07", "sentences": [sentence("7a", "tape")]},
    {"no": "16~17", "sentences": [sentence("16a", "glue")]},
]}


def silent_audio():
    data = io.BytesIO()
    with wave.open(data, "wb") as out:
        out.setparams((1, 2, 8000, 0, "NONE", ""))
        out.writeframes(bytes(8000 * 2 * 6))
    return data.getvalue()


def run(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, service_workers="block")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    audio = silent_audio()
    failed_audio = False
    failed_probe = True
    solved = True
    failed_rounds = False
    probed = []

    def serve(route):
        url = urlparse(route.request.url)
        path = url.path
        if url.netloc != "127.0.0.1:5188":
            return route.abort()
        if path == "/student-bundle":
            return route.fulfill(json={"student": {"id": "practice", "name": "연습 학생"},
                                       "todos": {}, "records": {}, "checklistData": {}, "videos": [], "vocabWrongWords": {}})
        if path == "/mock/rounds" and failed_rounds:
            return route.fulfill(status=503, json={})
        if path == "/mock/rounds":
            return route.fulfill(json={"success": True, "rounds": [
                {"id": key, "year": 2024, "month": month, "grade": 1, "hasAudio": True,
                 "myAttempts": [{"at": "2026-12-20T00:00:00Z", "score": 80, "band": 2}] if month == 3 or solved else []}
                for key, month in [(EXAM, 3), (MISSING, 4)]]})
        if path.endswith("-clips.json"):
            probed.append(path)
            if MISSING in path:
                return route.fulfill(status=404)
            return route.fulfill(status=503) if failed_probe else route.fulfill(json=DATA)
        if path.endswith(".mp3"):
            if failed_audio:
                return route.fulfill(status=503)
            start = int(route.request.headers.get("range", "bytes=0-").split("=")[1].split("-")[0])
            return route.fulfill(status=206, content_type="audio/wav", body=audio[start:],
                                 headers={"Accept-Ranges": "bytes", "Content-Range": f"bytes {start}-{len(audio)-1}/{len(audio)}"})
        return route.continue_()

    context.route("**/*", serve)
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    def open_hash(fragment):
        page.goto(BASE + "/?id=practice#" + fragment)

    entry = page.get_by_role("button", name=re.compile("^듣기 스크립트 공부"))
    open_hash("home")
    expect(page.get_by_role("button", name=re.compile("학원과 대화"))).to_have_count(0)
    open_hash("mock")
    with page.expect_response(lambda r: MISSING + "-clips.json" in r.url and r.status == 404):
        page.get_by_role("button", name=re.compile("2024년 4월")).click()
    expect(entry).to_have_count(0)
    assert any(MISSING in path for path in probed)
    button("← 회차 목록").click()
    page.get_by_role("button", name=re.compile("2024년 3월")).click()
    retry = button("스크립트 자료를 확인하지 못했어요 · 다시 확인")
    expect(retry).to_be_visible()
    failed_probe = False
    retry.click()
    entry.click()
    expect(page).to_have_url(re.compile("#listen\\?e=" + EXAM + "$"))
    expect(button("16~17번 0 / 1문장 끝")).to_be_visible()
    button("‹ 모의고사로").click()
    expect(entry).to_be_visible()
    expect(page.get_by_text("2024년 3월 · 고1", exact=True)).to_be_visible()
    page.go_forward()
    button("처음부터 하기").click()
    expect(page.get_by_text("chalk", exact=True)).to_have_count(0)
    page.evaluate("window.practiceAudio = document.querySelector('audio')")
    page.locator("audio").evaluate("""a => {
        a.play = () => new Promise(resolve => { window.finishPendingPlay = resolve; });
    }""")
    button("▶ 듣기 (남은 2번)").click()
    expect(button("재생 준비 중 · 취소")).to_be_visible()
    expect(page.get_by_role("button", name=re.compile("처음부터 다시 듣기"))).to_have_count(0)
    button("재생 준비 중 · 취소").click()
    page.evaluate("delete window.practiceAudio.play; window.finishPendingPlay()")
    expect(button("▶ 듣기 (남은 2번)")).to_be_visible()
    button("▶ 듣기 (남은 2번)").click()
    expect(button("■ 멈춤")).to_be_visible()
    expect(button("▶ 듣기 (남은 1번)")).to_be_visible()
    stopped_at = page.locator("audio").evaluate("a => a.currentTime")
    assert 2.3 <= stopped_at < 2.55, stopped_at
    button("▶ 듣기 (남은 1번)").click()
    expect(button("▶ 듣기 (다 들었어요)")).to_be_disabled()
    button("정답 보기").click()
    expect(page.get_by_text("chalk", exact=True)).to_be_visible()
    expect(page.get_by_text("chalk가 그렇게 들리는 까닭")).to_be_visible()
    # 정답을 본 뒤에는 횟수를 세지 않고 다시 듣는다
    button("느리게").click()
    button("▶ 다시 듣기").click()
    expect(button("■ 멈춤")).to_be_visible()
    assert page.locator("audio").evaluate("a => a.playbackRate") == .8
    expect(button("▶ 다시 듣기")).to_be_visible()
    button("보통").click()
    button("정답 숨기기").click()
    expect(page.get_by_text("chalk", exact=True)).to_have_count(0)
    button("다음 ›").click()
    button("▶ 듣기 (남은 2번)").click()
    expect(button("처음부터 다시 듣기 (남은 1번)")).to_be_visible()
    page.wait_for_timeout(360)
    button("처음부터 다시 듣기 (남은 1번)").click()
    page.wait_for_function("JSON.parse(localStorage.getItem('maple_listen:practice:2024-03-g1'))['3b'].plays === 2")
    expect(button("▶ 듣기 (다 들었어요)")).to_be_disabled()
    button("‹ 이전").click()
    assert page.locator("audio").evaluate("a => a === window.practiceAudio && a.paused")
    # [258차수] 정답을 한 번 본 문장은 가려도, 다녀와도, 새로 열어도 계속 들린다
    expect(page.get_by_text("chalk", exact=True)).to_have_count(0)
    expect(button("▶ 다시 듣기")).to_be_enabled()
    page.reload()
    expect(button("3번 1 / 2문장 끝")).to_be_visible()
    button("처음부터 하기").click()
    expect(button("▶ 다시 듣기")).to_be_enabled()
    button("닫기").click()
    page.once("dialog", lambda dialog: dialog.dismiss())
    button("공부한 기록 지우기").click()
    expect(button("3번 1 / 2문장 끝")).to_be_visible()
    page.once("dialog", lambda dialog: dialog.accept())
    button("공부한 기록 지우기").click()
    expect(button("3번 0 / 2문장 끝")).to_be_visible()

    open_hash("listen?e=" + EXAM + "&q=3,7")
    page.reload()
    expect(button("7번 0 / 1문장 끝")).to_be_visible()
    expect(button("16~17번 0 / 1문장 끝")).to_have_count(0)
    button("전체 문제 보기").click()
    expect(button("16~17번 0 / 1문장 끝")).to_be_visible()
    button("틀린 번호만 보기").click()
    button("처음부터 하기").click()
    expect(page.get_by_role("heading", name="3-1")).to_be_visible()
    button("다음 ›").click()
    expect(page.get_by_role("heading", name="3-2")).to_be_visible()
    button("다음 ›").click()
    expect(page.get_by_role("heading", name="7-1")).to_be_visible()
    button("목록으로").click()
    open_hash("listen?e=" + EXAM + "&q=17")
    expect(button("16~17번 0 / 1문장 끝")).to_be_visible()
    expect(button("3번 0 / 2문장 끝")).to_have_count(0)
    button("처음부터 하기").click()
    button("▶ 듣기 (남은 2번)").click()
    expect(button("처음부터 다시 듣기 (남은 1번)")).to_be_visible()
    page.evaluate("""Object.defineProperty(document, 'hidden', {configurable:true, value:true});
                     document.dispatchEvent(new Event('visibilitychange'));""")
    assert page.locator("audio").evaluate("a => a.paused")
    open_hash("listen?e=" + MISSING)
    expect(page.get_by_text("이 회차는 스크립트 자료가 아직 없어요")).to_be_visible()
    # [258차수] 답을 안 낸 회차는 주소로 들어와도 잠기고, 열어 둔 화면도 다른 창에서 시험을 시작하면 잠긴다
    open_hash("home")
    solved = False
    open_hash("listen?e=" + MISSING)
    page.reload()
    expect(page.get_by_text("이 회차 답을 내면 스크립트를 볼 수 있어요.")).to_be_visible()
    solved = True
    failed_rounds = True
    page.reload()
    expect(page.get_by_text("답을 낸 기록을 확인하지 못했어요.", exact=False)).to_be_visible()
    failed_rounds = False
    button("다시 시도").click()
    expect(page.get_by_text("이 회차는 스크립트 자료가 아직 없어요")).to_be_visible()
    open_hash("listen?e=" + EXAM + "&q=3")
    button("처음부터 하기").click()
    button("정답 보기").click()
    expect(page.get_by_text("chalk", exact=True)).to_be_visible()
    other = context.new_page()
    other.goto(BASE + "/?id=practice#home")
    other.evaluate("""() => localStorage.setItem('maple_mock_active_practice', JSON.stringify(
        {v:1, roundId:'2024-03-g1', mode:'timed50', startedAt:Date.now(), phase:'running'}))""")
    expect(page.get_by_text("시험을 보는 중이에요.", exact=False)).to_be_visible()
    expect(page.get_by_text("chalk", exact=True)).to_have_count(0)
    page.reload()
    expect(page.get_by_text("시험을 보는 중이에요.", exact=False)).to_be_visible()
    other.evaluate("localStorage.removeItem('maple_mock_active_practice')")
    other.close()
    expect(button("처음부터 하기")).to_be_visible()
    failed_audio = True
    open_hash("listen?e=" + EXAM + "&q=7")
    button("처음부터 하기").click()
    expect(page.get_by_text("듣기 파일을 열 수 없어요.", exact=False)).to_be_visible()
    failed_audio = False
    button("듣기 다시 시도").click()
    button("▶ 듣기 (남은 2번)").click()
    expect(button("▶ 듣기 (남은 1번)")).to_be_visible()
    DATA["checked"] = False
    open_hash("listen?e=" + EXAM)
    page.reload()
    expect(page.get_by_text("이 회차는 스크립트 자료가 아직 없어요")).to_be_visible()
    del DATA["checked"]
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("LISTEN_BROWSER") or None)
        run(browser)
        browser.close()
    print("듣기 빈칸 받아쓰기 화면 검사 통과")
