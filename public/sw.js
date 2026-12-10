// ─── 마플영어 학생앱 서비스 워커 — 푸시 알림 수신 전용 (2026-07-23) ───
// 역할: 워커(마플싱커)가 보낸 "빈 푸시"를 받아 알림을 띄우고 앱 아이콘에 배지(1)를 붙인다.
// 알림 문구는 도착 순간 /push/pending으로 조회한다 (페이로드 암호화가 필요 없어 구조가 단순하다).
// 주의: 캐시 기능은 일부러 넣지 않았다 — 앱 로딩·배포 방식에 영향을 주지 않기 위해서다.

const SYNC_ORIGIN = "https://maple-sync.leel0727.workers.dev";
const APP_ICON = SYNC_ORIGIN + "/pwa/icon-192.png";

self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", (event) => { event.waitUntil(self.clients.claim()); });

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let title = "마플영어";
    let body = "새 소식이 도착했어요. 앱에서 확인해 주세요!";
    let chatStudent = "";
    let silent = false; // true면 소리·진동 없이 알림센터·배지만 (투두 배지용)
    let tab = "";       // [152차수] 알림을 누르면 열 화면 이름(예: "phonics"). 워커가 tab을 주면 그것, 아니면 제목으로 짐작(🎤 파닉스 숙제 … → phonics)
    // 1) 이 기기 구독의 endpoint로 알림 문구 조회 (실패해도 기본 문구로 알림은 뜬다)
    try {
      const sub = await self.registration.pushManager.getSubscription();
      if (sub) {
        const r = await fetch(SYNC_ORIGIN + "/push/pending", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        const d = await r.json().catch(() => null);
        if (d && d.title) { title = String(d.title); body = String(d.body || ""); silent = d.silent === true; }
        if (typeof d?.chatStudent === "string" && /^[\w-]{1,100}$/.test(d.chatStudent)) chatStudent=d.chatStudent;
        if (d && typeof d.tab === "string" && /^[a-zA-Z]+$/.test(d.tab)) tab = d.tab;
        else if (title === "마플영어 대화") tab = "chat";
        else if (/파닉스/.test(title)) tab = "phonics";
      }
    } catch (e) { /* 조회 실패 시 기본 문구 사용 */ }
    // 낮에 보낸 푸시가 밤에 뒤늦게 도착해도 대화 알림은 울리지 않는다.
    if (chatStudent || tab==="chat" || self.registration.scope?.includes("/staff-chat-push/")) {
      const hour=(new Date().getUTCHours()+9)%24;
      if(hour>=23 || hour<7)silent=true;
    }
    // 2) 앱 아이콘 배지 (지원 기기: 설치된 PWA — 안드로이드/아이폰 16.4+)
    try {
      if (self.registration.setAppBadge) await self.registration.setAppBadge(1);
      else if (self.navigator && self.navigator.setAppBadge) await self.navigator.setAppBadge(1);
    } catch (e) { /* 배지 미지원 기기는 무시 */ }
    // 3) 알림 표시 — 푸시를 받았으면 알림을 반드시 띄워야 브라우저가 구독을 유지해 준다
    await self.registration.showNotification(title, {
      body,
      icon: APP_ICON,
      badge: APP_ICON,
      silent, // 무음 알림: 화면에 번쩍 뜨지 않고 알림센터에만 조용히 들어간다 (기종에 따라 정도 차이)
      tag: silent ? "mapl-quiet" : "mapl-latest", // 태그 분리: 무음 알림이 설문 알림을 덮어쓰지 않게
      data: { url: "/", tab, chatStudent },
    });
  })());
});

// 알림을 누르면 학생앱을 연다 (이미 열려 있으면 그 창으로 포커스)
// [152차수] 알림에 화면 이름(tab)이 있으면: 열려 있는 창에는 "이 화면으로" 메시지를 보내고(앱이 받아서 이동), 새로 열 때는 주소 #화면이름 으로 연다.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const tab = (event.notification && event.notification.data && typeof event.notification.data.tab === "string") ? event.notification.data.tab : "";
  event.waitUntil((async () => {
    try {
      if (self.registration.clearAppBadge) await self.registration.clearAppBadge();
      else if (self.navigator && self.navigator.clearAppBadge) await self.navigator.clearAppBadge();
    } catch (e) { /* 무시 */ }
    const sid=event.notification.data?.chatStudent;
    if (typeof sid==="string" && /^[\w-]{1,100}$/.test(sid)) {
      const url=new URL("https://academy-mgmt.pages.dev/");
      url.searchParams.set("chatStudent",sid);
      url.hash="chat";
      return self.clients.openWindow(url.href);
    }
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if ("focus" in c) {
        const w = await c.focus();
        if (tab) { try { c.postMessage({ type: "maple:open-tab", tab }); } catch (e) { /* 무시 */ } }
        return w;
      }
    }
    return self.clients.openWindow(tab ? "/#" + tab : "/");
  })());
});
