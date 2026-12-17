// 홀로 체험판 — 저장 알림과 "저장 데이터" 창.
(function () {
  "use strict";
  // 폰에서 핀치로 확대 · 축소할 때 흔들리거나 깨지지 않게(체험판 전용)
  // ① 화면 폭이 그대로인 resize(핀치 · 주소창 접힘으로 높이만 바뀌는 경우)는 앱에 전달하지 않는다 → 자리 다시 계산 · 글자 줄이기가 도는 일이 없다
  let lastW = window.innerWidth;
  window.addEventListener("resize", e => { if (window.innerWidth === lastW) e.stopImmediatePropagation(); else lastW = window.innerWidth; }, true);
  // ② 오른쪽 위 "상담 문의 · 수업 신청" 카드는 화면에 고정(fixed)하지 않고 페이지에 붙여 둔다(고정 요소는 핀치 중 흔들린다)
  const fixCss = document.createElement("style");
  fixCss.textContent = ".ph-floats { position: absolute !important; top: 216px !important; } html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; } .hd-viewport, .pcar-stage { touch-action: auto !important; }";
  (document.head || document.documentElement).appendChild(fixCss);
  const TABLE = {
    students: "학생 정보", holo_auth: "로그인 계정(비밀번호는 해시만)", holo_auth_reset_req: "비밀번호 재설정 요청", holo_student_meta: "좌석 번호",
    holo_plans: "공부 계획(플래너)", holo_plan_submissions: "플래너 제출", holo_diary_entries: "공부일기", holo_diary_submissions: "일기 제출", holo_submit_first: "최초 제출 시각",
    holo_self_scores: "자기평가", holo_planner_checks: "선생님 하루 점수", holo_daily_stats: "하루 요약(단어 · 휴식)", holo_notes: "틈틈이 메모", holo_special_notes: "특이사항",
    holo_plan_guide: "공부 계획 5단계", holo_mex_exams: "모의고사 · 내신 기록", holo_memo_subjects: "메모 과목", holo_study_memos: "과목별 메모",
    holo_schedule_fixed_days: "고정 스케줄", holo_schedule_adhoc: "돌발 스케줄(승인됨)", holo_sched_req: "스케줄 신청 · 승인", holo_sched_notes: "돌발 조퇴 메모",
    holo_absences: "결석 표시", holo_closed_days: "휴무일", holo_vacation: "방학 기간", holo_desk_req: "데스크 요청", holo_desk_msg: "데스크 대화",
    holo_reports: "6일 분석지", holo_report_status: "분석지 상태", holo_teacher_scores: "6일 선생님 점수", holo_teacher_comments: "선생님 코멘트", holo_flagged_notes: "선생님 전달 신호",
    holo_chat_history: "AI 대화 기록", holo_worries: "고민 기록", reservations: "상담 문의 · 수업 신청", availability: "상담 가능 일정", admin_notices: "전달 사항",
  };
  const ACTION = {
    teacher_auto: "선생님 답장 · 승인(체험판 자동)",
    plan_add: "계획 추가", plan_toggle: "계획 완료 체크", plan_edit: "계획 수정", plan_delete: "계획 삭제", plan_time: "공부한 시간 기록", diary_save: "공부일기 자동 저장",
    self_score_save: "자기평가 저장", special_note_save: "특이사항 저장", note_add: "메모 추가", note_delete: "메모 삭제", daily_stats_save: "하루 요약 저장",
    sched_fixed_submit: "고정 스케줄 신청", sched_adhoc_submit: "돌발 스케줄 신청", sched_req_cancel: "신청 취소", desk_send: "데스크 요청", desk_reply: "데스크 답장",
    mex_exam_save: "모의고사 기록 저장", mex_exam_delete: "모의고사 기록 삭제",
    plan_guide_save: "공부 계획 5단계 저장", memo_add: "과목 메모 추가", memo_edit: "과목 메모 수정", memo_delete: "과목 메모 삭제", memo_subject_add: "메모 과목 추가",
    fs_add: "신청서 접수", fs_set: "정보 저장", fs_update: "정보 수정", fs_delete: "삭제",
  };
  const QUIET = { daily_stats_save: 1, plan_submit_mark: 1, today_status: 1 };
  const COL = {
    id: "번호", student_id: "학생", plan_date: "날짜", block: "시간대", subject: "과목", text: "내용", original_text: "처음 쓴 내용", done: "완료", active: "삭제 안 됨", minutes: "공부(분)",
    entry_date: "날짜", q1: "하루 · 컨디션", q2: "집중 안 된 순간", q3: "잘 풀린 것", q4: "막힌 것", free_text: "자유 기록", score: "점수", reason: "이유", check_date: "날짜", comment: "코멘트",
    weekday: "요일", status: "상태", kind: "종류", created_at: "만든 시각", updated_at: "고친 시각", data: "내용", payload_json: "신청 내용", seat: "좌석", sender: "보낸 사람", content: "본문",
  };
  const DEVICE = [["holoVocab", "영어 단어 Test 기록"], ["holoGrammar", "영어 문법 기록"], ["holoRest", "휴식 시간"], ["exsimHistory", "시험 시뮬레이션 기록"], ["mexExams", "모의고사 작업 사본"], ["mexNaeshinDday", "내신 디데이"], ["holoLearnMbti", "학습 유형 검사"]];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const names = () => { const m = {}; (window.HOLO_DEMO.db().t.students || []).forEach(s => { m[s.id] = s.data.name; }); return m; };
  const show = (k, v, who) => {
    if (v === null || v === undefined || v === "") return '<span class="dm-nil">-</span>';
    if (k === "student_id" && who[v]) return esc(who[v]) + ' <span class="dm-nil">' + esc(v) + "</span>";
    if (typeof v === "object") v = JSON.stringify(v);
    v = String(v);
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) v = new Date(v).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    else if (/^\d{13}$/.test(v)) v = new Date(Number(v)).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    return v.length > 90 ? '<span title="' + esc(v) + '">' + esc(v.slice(0, 90)) + "…</span>" : esc(v);
  };
  const grid = (rows, who) => {
    if (!rows.length) return '<p class="dm-nil">아직 없어요.</p>';
    const cols = [];
    rows.forEach(r => Object.keys(r).forEach(k => { if (cols.indexOf(k) < 0) cols.push(k); }));
    return '<div class="dm-scroll"><table><thead><tr>' + cols.map(c => "<th>" + esc(COL[c] || c) + "<small>" + esc(c) + "</small></th>").join("") + "</tr></thead><tbody>" +
      rows.map(r => "<tr>" + cols.map(c => "<td>" + show(c, r[c], who) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
  };

  const CSS = `
#dmToast{position:fixed;right:14px;bottom:14px;z-index:2147483000;background:#17181A;color:#fff;padding:9px 14px;font:500 12.5px/1.5 "Pretendard Variable",Pretendard,sans-serif;max-width:min(520px,calc(100% - 28px));cursor:pointer;display:none}
#dmBack{position:fixed;inset:0;z-index:2147483100;background:rgba(10,16,32,.45);display:flex;align-items:center;justify-content:center;font:500 13px/1.55 "Pretendard Variable",Pretendard,sans-serif;color:#17181A}
#dmWin{background:#fff;width:min(1160px,94%);height:86%;display:flex;flex-direction:column}
#dmWin header{display:flex;align-items:center;gap:20px;padding:14px 22px;border-bottom:1px solid #E6E3DB}
#dmWin header h2{font-size:16px;margin:0;color:#0D2155}
#dmWin header button{font:inherit;font-weight:700;background:none;border:0;border-bottom:2px solid transparent;padding:4px 0;color:#5C5E58;cursor:pointer}
#dmWin header button.on{color:#0D2155;border-bottom-color:#0D2155}
#dmWin header .dm-x{margin-left:auto;font-size:22px;line-height:1}
#dmBody{flex:1;min-height:0;display:flex}
#dmSide{width:230px;flex:none;overflow:auto;border-right:1px solid #E6E3DB;padding:10px 0}
#dmSide button{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;font:inherit;background:none;border:0;padding:6px 18px;cursor:pointer;color:#17181A}
#dmSide button.on{background:#EEF1F7;font-weight:800}
#dmSide span{color:#8A8F99}
#dmMain{flex:1;min-width:0;overflow:auto;padding:16px 22px}
#dmMain h3{margin:0 0 4px;font-size:15px}
#dmMain p{margin:0 0 12px;color:#5C5E58}
.dm-scroll{overflow:auto;border:1px solid #E6E3DB;margin-bottom:14px}
.dm-scroll table{border-collapse:collapse;width:100%}
.dm-scroll th,.dm-scroll td{padding:7px 10px;border-bottom:1px solid #EEECE5;text-align:left;vertical-align:top;white-space:nowrap}
.dm-scroll td{white-space:normal;min-width:70px;max-width:300px;word-break:break-word}
.dm-scroll th{background:#F7F5F0;font-size:12px}
.dm-scroll th small{display:block;color:#A0A39B;font-weight:500}
.dm-nil{color:#A0A39B}
.dm-log{border-bottom:1px solid #E6E3DB;padding:12px 0}
.dm-log summary{cursor:pointer;color:#5C5E58;margin-top:4px}
.dm-log pre{white-space:pre-wrap;word-break:break-all;background:#F7F5F0;padding:10px;margin:8px 0 0;font-size:12px}
@media print{#dmToast,#dmBack{display:none!important}}
`;

  let toast, toastTimer, tab = "log", table = "holo_plans";

  function renderWin() {
    const main = document.getElementById("dmMain"), side = document.getElementById("dmSide");
    if (!main) return;
    const who = names(), t = window.HOLO_DEMO.db().t;
    document.querySelectorAll("#dmWin header button[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
    side.style.display = tab === "all" ? "" : "none";
    if (tab === "log") {
      const log = window.HOLO_DEMO.log();
      main.innerHTML = "<p>화면에서 무언가를 저장하면 어떤 요청이 가고, 어느 표에 무엇이 남는지 여기에 쌓여요.</p>" + (log.length ? log.map(l => {
        const byTable = {};
        l.changes.forEach(c => { (byTable[c.table + " " + c.type] = byTable[c.table + " " + c.type] || []).push(c.row); });
        return '<div class="dm-log"><h3>' + esc(ACTION[l.action] || l.action) + ' <span class="dm-nil">' + new Date(l.at).toLocaleTimeString("ko-KR") + "</span></h3>" +
          Object.keys(byTable).map(k => { const i = k.lastIndexOf(" "), name = k.slice(0, i); return "<p><b>" + esc(TABLE[name] || name) + "</b> (" + esc(name) + ") — " + k.slice(i + 1) + "</p>" + grid(byTable[k], who); }).join("") +
          (l.more ? '<p class="dm-nil">외 ' + l.more + "건</p>" : "") +
          "<details><summary>화면이 서버에 보낸 요청 보기</summary><pre>" + esc(JSON.stringify(l.request, null, 2)) + "</pre></details></div>";
      }).join("") : '<p class="dm-nil">아직 저장한 것이 없어요. 계획을 추가하거나 일기를 써 보세요.</p>');
    } else if (tab === "all") {
      const keys = Object.keys(TABLE).filter(k => t[k]);
      if (keys.indexOf(table) < 0) table = keys[0];
      side.innerHTML = keys.map(k => '<button type="button" data-t="' + k + '"' + (k === table ? ' class="on"' : "") + ">" + esc(TABLE[k]) + "<span>" + t[k].length + "</span></button>").join("");
      const rows = (t[table] || []).slice().reverse();
      main.innerHTML = "<h3>" + esc(TABLE[table] || table) + "</h3><p>표 이름 " + esc(table) + " · 모두 " + rows.length + "건 (최근 것부터" + (rows.length > 200 ? " 200건" : "") + ")</p>" + grid(rows.slice(0, 200), who);
    } else {
      const keys = Object.keys(localStorage).filter(k => DEVICE.some(d => k.indexOf(d[0]) === 0)).sort();
      main.innerHTML = "<p>서버에 올리지 않고 이 기기에만 두는 값이에요(단어 시험 기록, 휴식 시간, 시험 시뮬레이션 기록 등).</p>" + grid(keys.map(k => ({ "항목": DEVICE.find(d => k.indexOf(d[0]) === 0)[1], "저장 이름": k, "값": localStorage.getItem(k) })), who);
    }
  }
  function openWin() {
    closeWin();
    const back = document.createElement("div");
    back.id = "dmBack";
    back.innerHTML = '<div id="dmWin" role="dialog" aria-label="저장 데이터"><header><h2>저장 데이터</h2><button type="button" data-tab="log">방금 저장된 것</button><button type="button" data-tab="all">전체 표</button><button type="button" data-tab="device">이 기기에만</button><button type="button" class="dm-x" aria-label="닫기">&times;</button></header><div id="dmBody"><div id="dmSide"></div><div id="dmMain"></div></div></div>';
    back.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (e.target === back || (b && b.classList.contains("dm-x"))) return closeWin();
      if (!b) return;
      if (b.dataset.tab) { tab = b.dataset.tab; renderWin(); }
      if (b.dataset.t) { table = b.dataset.t; renderWin(); document.getElementById("dmMain").scrollTop = 0; }
    });
    document.body.appendChild(back);
    renderWin();
  }
  function closeWin() { const b = document.getElementById("dmBack"); if (b) b.remove(); }

  window.HOLO_DEMO_UI = {
    onSave(entry) {
      if (document.getElementById("dmBack")) { renderWin(); return; }
      if (!toast || QUIET[entry.action]) return;
      const c = entry.changes[0];
      toast.textContent = "저장됨 · " + (TABLE[c.table] || c.table) + " " + c.type + (entry.changes.length + entry.more > 1 ? " 외 " + (entry.changes.length + entry.more - 1) + "건" : "") + "  ·  눌러서 보기";
      toast.style.display = "block";
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.style.display = "none"; }, 3500);
    },
    open: openWin,
  };

  // 영어 단어 Test 기록(이 기기에만 저장)은 단어장 목록이 준비된 뒤에 채운다
  function seedVocab() {
    if (localStorage.getItem("holoVocab:demo") || typeof vocabSets !== "function") return;
    try {
      const sets = vocabSets(), day = n => { const d = new Date(Date.now() - n * 86400000); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      const state = { studied: {}, tests: [], best: {}, count: {}, start: day(6), koV: 2 };
      sets.slice(0, 7).forEach((s, i) => {
        const ago = 6 - i, score = [17, 14, 18, 11, 16, 19, 18][i], total = 20, pass = score >= 12;
        state.studied[s.id] = day(ago); state.count[s.id] = 1 + (i % 2);
        state.tests.push({ date: day(ago), scope: s.id, score, total, pass, counted: pass });
        state.best[s.id] = { score, total, pass };
      });
      localStorage.setItem("holoVocab:demo", JSON.stringify(state));
    } catch (e) { console.warn("[demo] vocab seed", e); }
  }

  document.addEventListener("DOMContentLoaded", () => {
    seedVocab();
    const st = document.createElement("style");
    st.textContent = CSS;
    document.head.appendChild(st);
    // 6일 분석지 내용은 반투명 막으로 가리고 설명 문구만 보여 준다(막은 오른쪽 내용 칸 위치를 따라간다)
    const rep = document.querySelector(".rh2-reports"), det = document.getElementById("rh2Detail");
    if (rep && det) {
      rep.style.position = "relative";
      const ov = document.createElement("div");
      ov.style.cssText = "position:absolute;z-index:5;display:flex;align-items:center;justify-content:center;text-align:center;background:rgba(247,245,240,0.72);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);padding:24px;box-sizing:border-box;border-radius:0 0 18px 0;";
      ov.innerHTML = '<div style="font-size:1.5rem;font-weight:800;line-height:1.5;color:#0D2155;letter-spacing:-0.01em;">6일 동안 공부한 내용을 분석하여<br>매주 Report를 제공합니다</div>';
      rep.appendChild(ov);
      const fit = () => { ov.style.left = det.offsetLeft + "px"; ov.style.top = det.offsetTop + "px"; ov.style.width = det.offsetWidth + "px"; ov.style.height = det.offsetHeight + "px"; };
      new ResizeObserver(fit).observe(rep); new ResizeObserver(fit).observe(det); fit();
    }
    toast = document.createElement("div");
    toast.id = "dmToast";
    toast.onclick = () => { toast.style.display = "none"; tab = "log"; openWin(); };
    document.body.appendChild(toast);
  });
})();
