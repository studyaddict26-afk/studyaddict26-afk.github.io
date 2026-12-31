// 홀로 서비스 워커 — "앱으로 설치(홈 화면에 추가)"와 "톡 알림"을 맡는 작은 파일.
// 일부러 아무것도 저장(캐시)하지 않는다: 사이트를 고치면 항상 최신 화면이 바로 나오게 하기 위해서다.
// (오프라인 지원은 하지 않는다. 요청은 전부 그대로 인터넷으로 보낸다.)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* 가로채지 않음 → 브라우저가 평소처럼 처리한다 */ });

// 선생님이 톡을 보내면: 앱이 꺼져 있어도 알림을 띄우고, 앱 아이콘에 안 읽은 톡 수를 붙인다
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch (err) { /* 내용 없는 알림 */ }
  const n = Number(d.n) || 1, jobs = [self.registration.showNotification(d.title || "로드맵 독서실 선생님", {
    body: d.body || "새 톡이 도착했어요", icon: "holo-icon-192.png", lang: "ko", tag: "holo-chat-" + Date.now(), data: { chat: 1 }, // 톡마다 따로 띄운다(갤럭시는 알림 개수가 아이콘 숫자가 된다)
  })];
  if (self.navigator.setAppBadge) jobs.push(self.navigator.setAppBadge(n).catch(() => {}));
  // 앱을 보고 있어도 알림은 항상 띄우고, 열려 있는 화면에는 새 톡을 바로 받아 가라고 알린다
  jobs.push(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => ws.forEach((w) => w.postMessage({ holo: "new" }))));
  e.waitUntil(Promise.all(jobs));
});
// 알림을 누르면 앱을 열고 선생님 톡으로 간다
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    const w = ws.find((x) => !x.url.includes("#admin"));
    if (w) { w.postMessage({ holo: "chat" }); return w.focus(); }
    return self.clients.openWindow("./?go=chat");
  }));
});
