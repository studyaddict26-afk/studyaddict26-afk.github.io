// 홀로 체험판 — 예시 데이터. 모든 이름 · 학교 · 연락처 · 기록은 지어낸 것이며 실제 학생과 관계없다.
// 날짜는 "오늘"을 기준으로 만들어서 언제 열어도 최근 기록처럼 보인다.
(function () {
  "use strict";
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const dow = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
  const at = (date, h, m) => { const [y, mo, d] = date.split("-").map(Number); return new Date(y, mo - 1, d, h, m || 0).toISOString(); };
  const ms = (date, h) => Date.parse(at(date, h || 10));
  // 지금보다 조금 전 시각(채팅 · 요청이 "방금 전"처럼 보이게)
  const ago = min => new Date(Date.now() - min * 60000).toISOString();

  // 예시 학생. level = 평소 성실함, weak = 어려워하는 과목
  const PEOPLE = [
    { id: "demo", name: "김서윤", school: "새솔고", grade: "고2", branch: "하이엔드관", gender: "여", birth: "2009-03-14", seat: "A-07", level: 0.86, weak: "수학", univ: "고려대학교", major: "교육학과" },
  ];
  const PLANS = {
    수학: ["수학Ⅰ 수열 단원 문제 25개", "미적분 기출 4점 12문항", "오답노트 다시 풀기 8문항", "확률과 통계 개념 정리 + 예제", "쎈 지수로그 p.42~51"],
    국어: ["비문학 지문 3개 (시간 재기)", "문학 연계 작품 2편 분석", "화법과 작문 1세트", "고전시가 어휘 정리", "독서 기출 오답 분석"],
    영어: ["영단어 DAY 암기 60개", "빈칸 추론 8문항", "듣기 모의 1회분", "구문 분석 5문장", "순서 · 삽입 10문항"],
    과학탐구: ["생명과학 유전 단원 개념", "화학 몰 계산 문제 15개", "기출 1회 풀고 오답"],
    사회탐구: ["생활과 윤리 사상가 비교표", "사회문화 도표 문제 10개", "개념 복습 2단원"],
    한국사: ["근대 개혁 흐름 정리"],
  };
  const Q1 = ["컨디션이 좋아서 오전부터 집중이 잘 됐다.", "점심 이후에 조금 졸렸지만 저녁에 다시 올라왔다.", "잠을 덜 자서 초반이 힘들었다.", "계획한 만큼은 해낸 하루였다.", "비가 와서 그런지 처지는 느낌이 있었다."];
  const Q2 = ["{w} 4점 문제에서 막히니까 자꾸 딴생각이 났다.", "저녁 7시쯤 휴대폰 알림 때문에 흐름이 끊겼다.", "옆자리 소리에 잠깐 신경이 쓰였다.", "{w} 개념이 헷갈려서 같은 줄을 여러 번 읽었다.", "점심 직후 30분은 거의 멍했다."];
  const Q3 = ["아침에 가장 어려운 과목부터 시작한 게 좋았다.", "타이머를 50분으로 맞추니 속도가 붙었다.", "오답을 말로 설명해 보니 이해가 됐다.", "영단어를 쉬는 시간에 나눠 외운 게 효과 있었다.", "계획을 분량까지 적으니 덜 미뤘다."];
  const Q4 = { 수학: "수열의 귀납적 정의 — 점화식에서 일반항 찾기", 국어: "과학 지문에서 개념 사이 관계를 못 잡음", 영어: "빈칸 추론에서 선지 2개가 계속 헷갈림", 과학탐구: "유전 가계도에서 조건 해석", 사회탐구: "사상가 입장 비교에서 헷갈림" };
  const REASON = ["계획한 것을 거의 다 끝냈다.", "{w}을 미뤄서 아쉽다.", "집중한 시간이 길었다.", "후반에 느슨해졌다.", "오답까지 정리했다."];
  const NOTES = ["병원 진료 때문에 1시간 늦게 시작했어요.", "학교 보충수업이 있어서 분량을 줄였어요.", "모의고사 다음 날이라 오답 위주로 했어요."];

  window.HOLO_DEMO_NOTICES = [
    { title: "겨울방학 시간표 안내", text: "12월 28일부터 방학 시간표로 바뀝니다." },
    { title: "이번 주 토요일", text: "6일 분석지 상담 신청을 받아요." },
  ];

  window.HOLO_DEMO_SEED = function (today) {
    let seed = 20260101;
    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const t = {};
    const T = n => (t[n] || (t[n] = []));
    const ins = (n, row) => { const id = T(n).length + 1; T(n).push(Object.assign({ id }, row)); return id; };
    const days = [];
    for (let i = 34; i >= 0; i--) days.push(addDays(today, -i));
    // 가장 최근에 끝난 토요일(6일 분석지의 마지막 날)
    let sat = addDays(today, -1);
    while (dow(sat) !== 6) sat = addDays(sat, -1);

    PEOPLE.slice(0, 1).forEach((p, pi) => {
      const created = ms(addDays(today, -70 + pi * 3), 14);
      T("students").push({ id: p.id, status: "approved", created_at: created, updated_at: created, data: { name: p.name, school: p.school, grade: p.grade, branch: p.branch, gender: p.gender, birth: p.birth, academy: "로드맵 독서실", startDate: addDays(today, -70 + pi * 3), goalUniv: p.univ, goalMajor: p.major, ddayList: [{ title: "수능", date: "2027-11-18" }, { title: "2학기 기말고사", date: addDays(today, 6) }] } });
      T("holo_auth").push({ role: "student", id: p.id, status: "approved", salt: "c2FsdC0" + (pi + 1) + "wZXJEZW1v", hash: "UEJLREYyLVNIQTI1Ni1kZW1vLWhhc2gt" + (pi + 1), updated_at: new Date(created).toISOString() });
      T("holo_student_meta").push({ student_id: p.id, seat: p.seat, updated_at: at(addDays(today, -20), 9) });

      // 고정 스케줄 (월~토)
      for (let wd = 1; wd <= 6; wd++) {
        const sat6 = wd === 6;
        const blocks = sat6 ? [{ start: "10:00", end: "18:00" }] : p.branch === "N수관" ? [{ start: "08:00", end: "12:00" }, { start: "13:00", end: "22:00" }] : [{ start: "17:30", end: "22:30" }];
        const offDay = p.id === "demo06" && sat6;
        const b = offDay ? [] : blocks;
        T("holo_schedule_fixed_days").push({ student_id: p.id, weekday: wd, entry_time: b[0] ? b[0].start : null, outing_time: b.length === 2 ? b[0].end : null, reentry_time: b.length === 2 ? b[1].start : null, exit_time: b.length ? b[b.length - 1].end : null, reason: offDay ? "등원 안 함" : null, blocks_json: JSON.stringify(b), updated_at: at(addDays(today, -28), 18) });
      }

      const subjects = ["수학", "국어", "영어", p.branch === "N수관" ? "과학탐구" : (p.weak === "사회탐구" ? "사회탐구" : "과학탐구")];
      days.forEach((date, di) => {
        const isToday = date === today;
        if (dow(date) === 0) return;
        if (!isToday && rnd() > 0.6 + p.level * 0.4) return; // 가끔 기록이 없는 날
        const trend = (di / days.length) * 0.08; // 최근으로 올수록 조금씩 나아진다
        const blocks = p.branch === "N수관" || dow(date) === 6 ? ["오전", "오후", "저녁"] : ["오후", "저녁"];
        let total = 0, done = 0;
        blocks.forEach(block => {
          const n = rnd() < 0.55 ? 2 : 1;
          for (let k = 0; k < n; k++) {
            const subject = pick(subjects);
            const text = pick(PLANS[subject]);
            const isDone = isToday ? (block !== "저녁" && rnd() < p.level) : rnd() < p.level + trend - (subject === p.weak ? 0.18 : 0);
            const edited = !isToday && rnd() < 0.07;
            total++; if (isDone) done++;
            ins("holo_plans", { student_id: p.id, plan_date: date, block, subject, text: edited ? text + " (절반만)" : text, original_text: text, done: isDone ? 1 : 0, active: 1, edited_at: edited ? at(date, 21) : null, created_at: at(date, 9, 10), is_initial: 1, minutes: isDone ? 30 + Math.floor(rnd() * 7) * 10 : 0 });
          }
        });
        T("holo_plan_submissions").push({ student_id: p.id, submit_date: date, submitted_at: at(date, 9, 12 + pi) });
        const w = s => s.replace("{w}", p.weak);
        if (isToday) {
          T("holo_diary_entries").push({ student_id: p.id, entry_date: date, q1: "점심 이후에 조금 졸렸지만 쉬고 나서 다시 집중이 됐다.", q2: "수학 4점 문제에서 막히니까 자꾸 딴생각이 났다.", q3: "과학탐구 기출을 시간 재고 푼 게 좋았다.", q4: Q4[p.weak], free_text: "저녁에는 국어 오답부터 정리하기.", updated_at: ago(40) });
          T("holo_diary_submissions").push({ student_id: p.id, entry_date: date, submitted_at: ago(40) });
          T("holo_self_scores").push({ student_id: p.id, score_date: date, score: 82, reason: "계획의 절반을 먼저 끝냈고 오답도 바로 정리했다.", updated_at: ago(35) });
          T("holo_special_notes").push({ student_id: p.id, note_date: date, text: "학교 기말고사 대비 보충이 있어서 저녁 분량을 조금 줄였어요.", updated_at: ago(90) });
        } else if (rnd() < p.level + 0.05) {
          T("holo_diary_entries").push({ student_id: p.id, entry_date: date, q1: pick(Q1), q2: w(pick(Q2)), q3: pick(Q3), q4: Q4[p.weak], free_text: rnd() < 0.3 ? "내일은 " + p.weak + "부터 시작하기." : "", updated_at: at(date, 22, 5) });
          T("holo_diary_submissions").push({ student_id: p.id, entry_date: date, submitted_at: at(date, 22, 5) });
          const self = Math.max(40, Math.min(97, Math.round(p.level * 100 - 8 + rnd() * 16)));
          T("holo_self_scores").push({ student_id: p.id, score_date: date, score: self, reason: w(pick(REASON)), updated_at: at(date, 22, 8) });
        }
        T("holo_daily_stats").push({ student_id: p.id, stat_date: date, vocab_word: rnd() < p.level || isToday ? 1 : 0, vocab_grammar: rnd() < 0.3 ? 1 : 0, rest_sec: Math.floor(rnd() * 1500), rest_count: Math.floor(rnd() * 4), extra: "", updated_at: at(date, 22) });
        // 선생님 점수: 지난 날은 모두, 어제는 절반만(관리자 화면에서 검사할 거리를 남긴다)
        if (!isToday) {
          const ratio = total ? done / total : 0;
          const items = { specific: rnd() < p.level ? 0 : 1, done: ratio > 0.8 ? 0 : ratio > 0.6 ? 1 : 2, balance: rnd() < 0.7 ? 0 : 1, review: rnd() < p.level ? 0 : 1 };
          const score = 100 - items.specific - items.done - items.balance - items.review;
          const comment = items.done >= 2 ? p.weak + " 계획이 밀리고 있어요. 분량을 나눠서 적어 봅시다." : rnd() < 0.2 ? "계획이 구체적이라 좋았어요." : "";
          T("holo_planner_checks").push({ student_id: p.id, check_date: date, score, items: JSON.stringify(items), manual: 0, comment, created_at: at(addDays(date, 1), 10), updated_at: at(addDays(date, 1), 10) });
        }
        if (rnd() < 0.06) T("holo_special_notes").push({ student_id: p.id, note_date: date, text: pick(NOTES), updated_at: at(date, 16) });
        if (rnd() < 0.15) ins("holo_notes", { student_id: p.id, note_date: date, text: pick([p.weak + " 오답 다시 보기", "내일 단어 DAY 복습", "질문: " + Q4[p.weak], "인강 2강 남음"]), created_at: at(date, 19) });
      });

      T("holo_plan_guide").push({ student_id: p.id, data: JSON.stringify({ pros: "한번 시작하면 오래 앉아 있는다", cons: p.weak + " 문제에서 막히면 다음 계획까지 밀린다", goal: p.weak + " 2등급 안에 들기", amount: "하루 순공 " + (p.branch === "N수관" ? "9시간" : "4시간"), routine: "영단어 60개 · 비문학 1지문", main: p.weak + " 개념 → 기출 → 오답", sub: "주 2회 한국사", pledge: "계획은 분량까지 적기", univ: p.univ + " " + p.major, grade: "국수영탐 평균 2등급" }), updated_at: at(addDays(today, -12), 21) });

      // 모의고사 · 내신 기록
      [[-31, "mock", "1교시", "국어", 45, "9월 모의평가"], [-24, "mock", "2교시", "수학", 30, "10월 학력평가"], [-10, "mock", "3교시", "영어", 45, "더프리미엄 11월"], [-4, "naeshin", "", p.weak === "국어" ? "국어" : "수학", 20, "2학기 기말 대비"]].forEach((m, k) => {
        const date = addDays(today, m[0]), id = "mex_demo" + p.id + "_" + k;
        const score = Math.max(45, Math.min(100, Math.round(p.level * 100 - (m[3] === p.weak ? 22 : 6) + k * 2)));
        const data = { id, title: m[5], periodLabel: m[2], subject: m[3], count: m[4], date, category: m[1], scoreMax: "100", scoreMine: String(score), answers: new Array(m[4]).fill("unrated"), passageTimes: [{ label: "1~10번", sec: 780 + pi * 30 }, { label: "11~20번", sec: 1140 + k * 40 }, { label: "21번 이후", sec: 1520 }], passageTimeGroups: null, manualEntry: true, retro: { learned: m[3] + "은 아는 문제에서 시간을 줄여야 뒤를 볼 수 있다는 걸 알았다.", improve: "막히면 3분 안에 넘기고, 끝나고 돌아와서 풀기." }, updatedAt: ms(date, 20) };
        T("holo_mex_exams").push({ student_id: p.id, exam_id: id, category: m[1], title: m[5], subject: m[3], period: m[2], exam_date: date, score_max: "100", score_mine: String(score), data: JSON.stringify(data), updated_ms: ms(date, 20), updated_at: at(date, 20) });
      });

      ["수학", "국어"].forEach((name, k) => {
        T("holo_memo_subjects").push({ student_id: p.id, name, created_at: at(addDays(today, -30), 10 + k) });
        (name === "수학" ? ["등차수열 합 공식은 평균×개수로 이해하기", "치환하면 범위부터 다시 확인", "극값 문제는 증감표를 꼭 그리기"] : ["비문학은 문단마다 한 단어로 요약", "선지의 '모든' '항상'은 지문에서 근거 찾기"]).forEach(text => ins("holo_study_memos", { student_id: p.id, subject: name, text, created_at: at(addDays(today, -8), 21) }));
      });
    });

    // ── 스케줄 요청 ──
    const req = o => ins("holo_sched_req", Object.assign({ evidence: null, admin_note: null, decided_at: null, ev_checked: 0, parent_done: 0, board_done: 0, is_first: 0, evidence_mode: "none" }, o));
    const adhoc = (sid, offset, type, blocks, reason, status, request) => req({ student_id: sid, kind: "adhoc", status, reason, payload_json: JSON.stringify({ date: addDays(today, offset), type, blocks, request, reason, replaces: null, cancel: false }), created_at: at(addDays(today, Math.min(offset, 0) - 2), 20), decided_at: status === "pending" ? null : at(addDays(today, Math.min(offset, 0) - 1), 9) });
    adhoc("demo", 3, "외출", [{ start: "17:30", end: "19:00" }, { start: "20:00", end: "22:30" }], "치과 정기검진", "pending", "19시부터 20시까지 외출이요");
    const a5 = adhoc("demo", -6, "지각", [{ start: "18:30", end: "22:30" }], "동아리 발표", "approved", "18시 30분에 입실할게요");
    ins("holo_schedule_adhoc", { student_id: "demo", event_date: addDays(today, -6), start_time: "18:30", end_time: "22:30", note: "동아리 발표", created_at: at(addDays(today, -7), 9), blocks_json: JSON.stringify([{ start: "18:30", end: "22:30" }]), kind: "지각", req_id: a5 });
    adhoc("demo", -13, "결석", [], "친구와 약속", "rejected", "");
    T("holo_sched_req")[T("holo_sched_req").length - 1].admin_note = "약속은 결석 사유로 인정하기 어려워요.";
    ins("holo_closed_days", { start_date: addDays(today, 12), end_date: addDays(today, 12), label: "시설 점검", created_at: at(addDays(today, -5), 10) });
    ins("holo_vacation", { start_date: "2026-12-28", end_date: "2027-02-28", label: "겨울방학", created_at: at(addDays(today, -14), 10) });

    // ── 데스크 채팅 ──
    const desk = (sid, kind, text, min, status, msgs, read) => {
      const p = PEOPLE.find(x => x.id === sid);
      const id = ins("holo_desk_req", { student_id: sid, seat: p.seat, kind, text, status, pdf_sent: 0, created_at: ago(min), updated_at: ago(msgs && msgs.length ? msgs[msgs.length - 1][2] : min), admin_read_at: read === undefined ? null : ago(read) });
      (msgs || []).forEach(m => ins("holo_desk_msg", { req_id: id, student_id: sid, sender: m[0], text: m[1], created_at: ago(m[2]) }));
    };
    desk("demo", "pdf", "수학 오답 PDF 출력 부탁드려요 (4장)", 190, "done", [["admin", "출력해서 자리에 뒀어요.", 170], ["student", "감사합니다!", 165]], 160);
    desk("demo", "etc", "내일 18시에 상담 가능할까요?", 55, "doing", [["admin", "네, 18시에 상담실로 오세요.", 40]], 40);

    // ── 6일 분석지 + 선생님 점수 · 코멘트 ──
    const COMMENTS = ["계획을 구체적으로 적는 습관이 자리 잡았어요. {w}은 하루 분량을 나눠서 꾸준히 가 봅시다.", "일기에 막힌 개념을 남긴 점이 좋아요. 다음 주 상담 때 그 문제를 같이 봐요.", "{w} 계획이 저녁에 몰려 있어요. 집중이 잘 되는 시간으로 옮겨 보세요."];
    PEOPLE.slice(0, 1).forEach((p, pi) => {
      [addDays(sat, -7), sat].forEach((pe, k) => {
        T("holo_teacher_scores").push({ student_id: p.id, period_end: pe, score: Math.round(p.level * 100) + k * 2, updated_at: at(addDays(pe, 1), 11) });
        T("holo_teacher_comments").push({ student_id: p.id, period_end: pe, comment: COMMENTS[(pi + k) % 3].replace("{w}", p.weak), updated_at: at(addDays(pe, 1), 11) });
      });
    });
    // ── AI와 나눈 대화(예시) ──
    const talk = (sid, conv, offset, q, a) => {
      const date = addDays(today, offset);
      ins("holo_chat_history", { student_id: sid, subject: "chat", role: "user", content: q, chat_date: date, conv_id: conv, created_at: at(date, 21) });
      ins("holo_chat_history", { student_id: sid, subject: "chat", role: "assistant", content: a, chat_date: date, conv_id: conv, created_at: at(date, 21, 1) });
      ins("holo_worries", { student_id: sid, subject: "chat", raw_text: q, ai_summary: a, created_at: at(date, 21), chat_date: date });
    };
    talk("demo", "c_demo_1", -5, "수학 오답을 다시 풀어도 또 틀려요.", "풀이를 보고 넘어간 문제는 다음 날 한 번 더, 안 보고 풀 수 있는지 확인해 보세요.");
    talk("demo", "c_demo_2", -2, "계획을 세우면 저녁 것이 항상 밀려요.", "저녁 계획을 하나 줄이고, 밀린 것은 토요일 오전에 모아 두는 건 어때요?");

    T("admin_notices").push({ id: "counselor", created_at: Date.now() - 86400000, updated_at: Date.now() - 3600000, data: { items: ["이번 주 토요일 6일 분석지 상담 신청 받아요.", "플래너는 등원 후 30분 안에 작성하기"] } });
    T("admin_notices").push({ id: "admin", created_at: Date.now() - 86400000, updated_at: Date.now() - 3600000, data: { items: ["휴대폰은 보관함에 넣어 주세요.", "외출 · 조퇴는 전날까지 신청해 주세요."] } });

    const db = { t };
    return db;
  };

  // 분석지는 위에서 만든 기록을 실제 계산 방식으로 정리해야 해서, 서버가 준비된 뒤에 만든다.
  // 기기에만 저장되는 기록(휴식 · 시험 시뮬레이션 · 모의고사 사본)
  window.HOLO_DEMO_SEED_DEVICE = function (db, ls) {
    ls.setItem("mexNaeshinDday_demo", JSON.stringify({ start: addDays(db.seedDay, 6), end: addDays(db.seedDay, 9) }));
    const today = db.seedDay;
    ls.setItem("holoRest:demo", JSON.stringify({ day: today, total: 640, count: 2, runningSince: null }));
    ls.setItem("exsimHistory_demo", JSON.stringify([
      { periodLabel: "1교시", subject: "국어", subjectCategory: "", date: addDays(today, -3), durationSec: 4620, laps: [420, 510, 480, 600, 540, 660, 590, 820], passageTimes: [{ label: "화법과 작문 1", sec: 420 }, { label: "독서 1", sec: 600 }, { label: "문학 1", sec: 540 }] },
      { periodLabel: "2교시", subject: "수학", subjectCategory: "", date: addDays(today, -8), durationSec: 5730, laps: [60, 75, 90, 110, 130, 95, 150, 240, 360, 420], passageTimes: [] },
    ]));
    ls.setItem("holoEarphoneAt", String(Date.now()));
  };
})();
