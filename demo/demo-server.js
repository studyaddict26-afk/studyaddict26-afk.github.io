// 홀로 체험판 — 브라우저 안에서만 도는 가짜 서버.
//  · 실제 서버(api.studyholo.com)로는 아무것도 보내지 않는다. 모든 요청을 여기서 처리한다.
//  · 저장 구조(표 이름 · 칸 이름)는 실제 서비스와 같게 두어, "저장 데이터 보기"에서 그대로 확인할 수 있게 했다.
//  · 저장 위치는 이 브라우저의 별도 칸(holoDemo:)이라 실제 로그인 · 기록과 섞이지 않는다.
(function () {
  "use strict";

  // ── 1. 저장소 분리: 앱이 쓰는 localStorage를 체험판 전용 칸으로 바꿔 끼운다 ──
  const real = window.localStorage;
  const P = "holoDemo:";
  const shim = {
    getItem: k => real.getItem(P + k),
    setItem: (k, v) => real.setItem(P + k, String(v)),
    removeItem: k => real.removeItem(P + k),
    clear: () => { Object.keys(real).filter(k => k.indexOf(P) === 0).forEach(k => real.removeItem(k)); },
    key: i => { const a = Object.keys(real).filter(k => k.indexOf(P) === 0); return i < a.length ? a[i].slice(P.length) : null; },
    get length() { return Object.keys(real).filter(k => k.indexOf(P) === 0).length; },
  };
  const proxy = new Proxy(shim, {
    ownKeys: () => Object.keys(real).filter(k => k.indexOf(P) === 0).map(k => k.slice(P.length)),
    getOwnPropertyDescriptor: (t, k) => (typeof k === "string" && real.getItem(P + k) !== null ? { configurable: true, enumerable: true, value: real.getItem(P + k) } : undefined),
    get: (t, k) => (k in t ? t[k] : typeof k === "string" ? (real.getItem(P + k) === null ? undefined : real.getItem(P + k)) : undefined),
  });
  Object.defineProperty(window, "localStorage", { configurable: true, get: () => proxy });
  if (window.localStorage !== proxy) {
    // 분리에 실패하면 실제 기록을 건드릴 수 있으니 앱을 열지 않는다
    document.write("<p style='padding:40px;font-family:sans-serif'>이 브라우저에서는 체험판을 열 수 없어요. 크롬이나 사파리 최신 버전에서 열어 주세요.</p><plaintext style='display:none'>");
    throw new Error("demo storage isolation failed");
  }
  // 설치용 서비스 워커는 체험판에서 쓰지 않는다
  try { if (navigator.serviceWorker) navigator.serviceWorker.register = () => Promise.resolve(); } catch (e) {}

  // ── 2. 날짜 도구 (하루 경계는 앱과 같이 새벽 6시) ──
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => ymd(new Date(Date.now() - 6 * 3600000));
  const addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return ymd(new Date(y, m - 1, d + n)); };
  const weekdayOf = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).getDay(); };
  const nowIso = () => new Date().toISOString();
  const rand = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, "0")).join("");
  const clone = v => JSON.parse(JSON.stringify(v));

  // ── 3. 데이터베이스 ──
  const DB_KEY = "__db", REV_KEY = "__rev", LOG_KEY = "__log", VERSION = 6;
  let DB = null, rev = "";
  function load() {
    const r = localStorage.getItem(REV_KEY) || "";
    if (DB && r === rev) return DB;
    let d = null;
    try { d = JSON.parse(localStorage.getItem(DB_KEY) || "null"); } catch (e) {}
    if (!d || d.v !== VERSION || d.seedDay !== today()) {
      // 처음 열었거나 날짜가 바뀌면 예시 데이터를 오늘 기준으로 새로 만든다
      d = window.HOLO_DEMO_SEED(today());
      d.v = VERSION; d.seedDay = today();
      clearAppState();
      localStorage.removeItem(LOG_KEY);
      DB = d;
      // 6일 분석지 2회분은 방금 만든 기록을 정리해서 만든다
      let sat = addDays(d.seedDay, -1);
      while (weekdayOf(sat) !== 6) sat = addDays(sat, -1);
      T("students").filter(s => s.status === "approved").forEach(s => { buildReport(s.id, addDays(sat, -7)); buildReport(s.id, sat); });
      save();
      window.HOLO_DEMO_SEED_DEVICE(d, localStorage);
    } else { DB = d; rev = r; }
    return DB;
  }
  function save() {
    localStorage.setItem(DB_KEY, JSON.stringify(DB));
    rev = String(Date.now()) + rand(3);
    localStorage.setItem(REV_KEY, rev);
  }
  function clearAppState() {
    Object.keys(localStorage).filter(k => k !== "__barClosed").forEach(k => localStorage.removeItem(k));
  }
  const T = name => (DB.t[name] || (DB.t[name] = []));
  const where = (name, fn) => T(name).filter(fn);
  const one = (name, fn) => T(name).find(fn) || null;
  const removeWhere = (name, fn) => { const before = T(name).length; DB.t[name] = T(name).filter(r => !fn(r)); return before - DB.t[name].length; };
  const nextId = name => T(name).reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
  const insert = (name, row) => { const id = nextId(name); T(name).push(Object.assign({ id }, row)); return id; };
  const upsert = (name, keys, row) => {
    const cur = one(name, r => keys.every(k => r[k] === row[k]));
    if (cur) Object.assign(cur, row); else T(name).push(Object.assign({}, row));
    return cur || row;
  };

  // ── 4. 공통 도구 ──
  const ok = o => ({ status: 200, body: o });
  const fail = (error, status) => ({ status: status || 200, body: { ok: false, error } });
  const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const sid = b => String(b.studentId || "").trim();
  const byDesc = f => (a, b) => String(f(b)).localeCompare(String(f(a)));
  const byAsc = f => (a, b) => String(f(a)).localeCompare(String(f(b)));

  // 계획이 하나라도 있거나 특이사항 메모가 있으면 플래너 제출, 일기 4문항을 다 쓰면 일기 제출 (실제 서버 규칙)
  function applySubmit(kind, s, date, met) {
    const table = kind === "plan" ? "holo_plan_submissions" : "holo_diary_submissions";
    const col = kind === "plan" ? "submit_date" : "entry_date";
    if (met) {
      let first = one("holo_submit_first", r => r.student_id === s && r.kind === kind && r.day === date);
      if (!first) { first = { student_id: s, kind, day: date, first_at: nowIso() }; T("holo_submit_first").push(first); }
      if (!one(table, r => r.student_id === s && r[col] === date)) T(table).push({ student_id: s, [col]: date, submitted_at: first.first_at });
    } else removeWhere(table, r => r.student_id === s && r[col] === date);
  }
  function syncPlan(s, date) {
    if (date !== today()) return;
    const met = where("holo_plans", r => r.student_id === s && r.plan_date === date && r.active).length > 0 ||
      !!str((one("holo_special_notes", r => r.student_id === s && r.note_date === date) || {}).text, 1000);
    applySubmit("plan", s, date, met);
  }

  const diaryState = r => (r.q1 && r.q2 && r.q3 && r.q4) ? "done" : (r.q1 || r.q2 || r.q3 || r.q4 || r.free_text) ? "part" : "";
  const diaryOut = r => ({ q1: r.q1 || "", q2: r.q2 || "", q3: r.q3 || "", q4: r.q4 || "", free: r.free_text || "" });
  const diaryAt = (entry, sub) => sub ? String(sub.submitted_at || "") : (entry && diaryState(entry) === "done" ? "" : null);
  const planOut = p => ({ block: p.block, subject: p.subject || "", text: p.text, original: p.original_text, done: !!p.done, active: !!p.active, initial: p.is_initial !== 0, minutes: p.minutes || 0 });
  const checkOut = c => ({ score: c.score, items: c.items ? JSON.parse(c.items) : {}, manual: !!c.manual, comment: c.comment || "", updatedAt: c.updated_at });
  const teacherScore = (s, date) => { const c = one("holo_planner_checks", r => r.student_id === s && r.check_date === date); return c ? Number(c.score) : null; };
  const scoreAvg = (s, from, to) => {
    const a = where("holo_planner_checks", r => r.student_id === s && r.check_date >= from && r.check_date <= to);
    return { n: a.length, avg: a.length ? Math.round(a.reduce((x, r) => x + r.score, 0) / a.length * 10) / 10 : null };
  };

  // ── 스케줄 ──
  const rowBlocks = f => {
    if (f.blocks_json) { try { return JSON.parse(f.blocks_json); } catch (e) { return []; } }
    if (f.entry_time && f.exit_time) return f.outing_time && f.reentry_time ? [{ start: f.entry_time, end: f.outing_time }, { start: f.reentry_time, end: f.exit_time }] : [{ start: f.entry_time, end: f.exit_time }];
    return [];
  };
  const events = blocks => {
    if (!blocks.length) return [];
    const s = blocks.slice().sort(byAsc(b => b.start));
    const out = [{ label: "최초 입실", time: s[0].start }];
    for (let i = 0; i < s.length - 1; i++) out.push({ label: "외출", time: s[i].end }, { label: "재입실", time: s[i + 1].start });
    out.push({ label: "퇴실", time: s[s.length - 1].end });
    return out;
  };
  function dayBase(s, date) {
    const ad = where("holo_schedule_adhoc", r => r.student_id === s && r.event_date === date && r.blocks_json).pop();
    if (ad) { const b = JSON.parse(ad.blocks_json); return { blocks: b, kind: b.length ? "adhoc" : "off" }; }
    const f = one("holo_schedule_fixed_days", r => r.student_id === s && r.weekday === weekdayOf(date));
    if (!f) return { blocks: [], kind: "duty" };
    const b = rowBlocks(f);
    return { blocks: b, kind: b.length ? "fixed" : "off" };
  }
  function applyAdj(blocks, adj) {
    const sorted = blocks.slice().sort(byAsc(b => b.start)), out = [];
    if (adj.exit) sorted.forEach(b => { if (b.start < adj.exit) out.push({ start: b.start, end: b.end > adj.exit ? adj.exit : b.end }); });
    else if (adj.out && adj.back) sorted.forEach(b => {
      if (b.end <= adj.out || b.start >= adj.back) { out.push(b); return; }
      if (b.start < adj.out) out.push({ start: b.start, end: adj.out });
      if (b.end > adj.back) out.push({ start: adj.back, end: b.end });
    });
    else return sorted;
    return out;
  }
  function applyRequest(req) {
    const p = JSON.parse(req.payload_json), s = req.student_id;
    if (req.kind === "fixed" && (p.days || []).some(d => d.from)) {
      // 적용일이 있는 요일만 바꾼다. 아직 안 된 날짜는 예약으로 둔다
      p.days.filter(d => d.from).forEach(d => {
        const wd = Number(d.weekday), today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
        removeWhere("holo_fixed_next", r => r.student_id === s && r.weekday === wd && r.from >= d.from);
        if (d.from > today) { T("holo_fixed_next").push({ student_id: s, weekday: wd, from: d.from, mode: d.mode, blocks: d.blocks || [], reason: d.reason || "" }); return; }
        removeWhere("holo_schedule_fixed_days", r => r.student_id === s && r.weekday === wd);
        if (d.mode !== "duty") T("holo_schedule_fixed_days").push({ student_id: s, weekday: wd, reason: d.mode === "off" ? "등원 안 함" : (str(d.reason, 300) || null), blocks_json: JSON.stringify(d.mode === "off" ? [] : (d.blocks || [])), updated_at: nowIso() });
      });
      return "auto";
    }
    if (req.kind === "fixed") {
      removeWhere("holo_schedule_fixed_days", r => r.student_id === s && r.weekday >= 1 && r.weekday <= 6);
      (p.days || []).forEach(d => {
        const wd = Number(d.weekday);
        if (wd < 1 || wd > 6 || d.mode === "duty") return;
        const blocks = d.mode === "off" ? [] : (d.blocks || []);
        const so = blocks.slice().sort(byAsc(b => b.start));
        T("holo_schedule_fixed_days").push({
          student_id: s, weekday: wd, entry_time: so[0] ? so[0].start : null, outing_time: so.length === 2 ? so[0].end : null,
          reentry_time: so.length === 2 ? so[1].start : null, exit_time: so.length ? so[so.length - 1].end : null,
          reason: d.mode === "off" ? "등원 안 함" : (str(d.reason, 300) || null), blocks_json: JSON.stringify(blocks), updated_at: nowIso(),
        });
      });
      return "auto";
    }
    if (p.adj && !p.cancel && !(p.blocks || []).length) {
      const base = dayBase(s, p.date);
      const nb = base.blocks.length ? applyAdj(base.blocks, p.adj) : [];
      if (nb.length) p.blocks = nb;
    }
    if (p.request && !p.cancel && p.type !== "결석" && !(p.blocks || []).length) return "manual";
    if (p.replaces) removeWhere("holo_schedule_adhoc", r => r.id === Number(p.replaces) && r.student_id === s);
    if (p.cancel) return "auto";
    const so = (p.blocks || []).slice().sort(byAsc(b => b.start));
    insert("holo_schedule_adhoc", { student_id: s, event_date: p.date, start_time: so[0] ? so[0].start : "00:00", end_time: so.length ? so[so.length - 1].end : "00:00", note: str(p.reason, 100), created_at: nowIso(), blocks_json: JSON.stringify(p.blocks || []), kind: p.type || null, req_id: req.id });
    return "auto";
  }
  const reqOut = r => ({
    id: r.id, student_id: r.student_id, kind: r.kind, reason: r.reason, is_first: r.is_first, evidence_mode: r.evidence_mode, status: r.status, admin_note: r.admin_note,
    created_at: r.created_at, decided_at: r.decided_at, ev_checked: r.ev_checked || 0, parent_done: r.parent_done || 0, board_done: !!r.board_done, has_evidence: !!r.evidence, payload: JSON.parse(r.payload_json),
  });
  const adhocLine = q => { const p = q.payload || {}; return { status: q.status, date: String(p.date || ""), type: p.type || "", text: String(p.request || ""), reason: String(p.reason || ""), cancel: !!p.cancel }; };
  const hasFixed = s => !!(one("holo_schedule_fixed_days", r => r.student_id === s) || one("holo_sched_req", r => r.student_id === s && r.kind === "fixed" && (r.status === "pending" || r.status === "approved")));
  const fixedMap = s => {
    const m = {};
    where("holo_schedule_fixed_days", r => r.student_id === s).forEach(r => { const b = rowBlocks(r); m[String(r.weekday)] = { blocks: b, reason: r.reason || "", off: !b.length }; });
    return m;
  };
  const seatOf = s => (one("holo_student_meta", r => r.student_id === s) || {}).seat || "";
  const withMsgs = items => items.map(x => Object.assign({}, x, { msgs: where("holo_desk_msg", m => m.req_id === x.id).map(m => ({ id: m.id, sender: m.sender, text: m.text, created_at: m.created_at })) }));

  // ── 6일 분석지 (실제 서버의 계산 방식 · AI 글 대신 예시 글) ──
  function buildReport(s, periodEnd) {
    const days = Array.from({ length: 6 }, (_, i) => addDays(periodEnd, i - 5));
    const stu = one("students", r => r.id === s);
    const startDate = stu && stu.data.startDate || "";
    const names = "일월화수목금토";
    const subjectCount = {};
    const rows = days.map(date => {
      const plans = where("holo_plans", r => r.student_id === s && r.plan_date === date && r.active);
      plans.forEach(p => { const k = p.subject || "과목 미정"; const c = subjectCount[k] || (subjectCount[k] = { total: 0, done: 0 }); c.total++; if (p.done) c.done++; });
      const self = one("holo_self_scores", r => r.student_id === s && r.score_date === date);
      const st = one("holo_daily_stats", r => r.student_id === s && r.stat_date === date) || {};
      const enrolled = !startDate || date >= startDate;
      return {
        date, weekday: names[weekdayOf(date)], enrolled,
        plan: plans.length ? { total: plans.length, done: plans.filter(p => p.done).length } : null,
        plannerSubmitted: !!one("holo_plan_submissions", r => r.student_id === s && r.submit_date === date),
        diarySubmitted: !!one("holo_diary_submissions", r => r.student_id === s && r.entry_date === date),
        vocabWord: !!st.vocab_word, vocabGrammar: !!st.vocab_grammar, extra: [],
        selfScore: self ? self.score : null, selfReason: self ? self.reason : "",
        dayScore: enrolled ? teacherScore(s, date) : null,
      };
    });
    const en = rows.filter(r => r.enrolled);
    if (!en.length) return null;
    const r1 = n => Math.round(n * 10) / 10;
    const scored = en.filter(r => r.dayScore !== null), selfs = en.filter(r => r.selfScore !== null);
    const total = en.reduce((a, r) => a + (r.plan ? r.plan.total : 0), 0), done = en.reduce((a, r) => a + (r.plan ? r.plan.done : 0), 0);
    const ts = one("holo_teacher_scores", r => r.student_id === s && r.period_end === periodEnd);
    const tc = one("holo_teacher_comments", r => r.student_id === s && r.period_end === periodEnd);
    const summary = {
      format: "full", periodDays: en.length, enrolledDays: en.length, startDate: "",
      recordedDays: en.filter(r => r.plannerSubmitted || r.diarySubmitted).length,
      dayScoreAvg: scored.length ? r1(scored.reduce((a, r) => a + r.dayScore, 0) / scored.length) : null,
      selfScoreAvg: selfs.length ? r1(selfs.reduce((a, r) => a + r.selfScore, 0) / selfs.length) : null,
      selfScoreDays: selfs.length,
      plannerSubmitDays: en.filter(r => r.plannerSubmitted).length,
      diarySubmitDays: en.filter(r => r.diarySubmitted).length,
      vocabWordDays: en.filter(r => r.vocabWord).length,
      vocabGrammarDays: en.filter(r => r.vocabGrammar).length,
      pattern: { planTotal: total, planDone: done, planDoneRate: total ? Math.round(done / total * 100) : null, subjects: Object.keys(subjectCount).map(k => Object.assign({ subject: k }, subjectCount[k])) },
      teacherScore: ts ? ts.score : null, teacherComment: tc ? tc.comment : "",
    };
    const top = summary.pattern.subjects.slice().sort((a, b) => b.total - a.total);
    const weak = top.slice().sort((a, b) => a.done / a.total - b.done / b.total)[0];
    const diaries = days.map(d => one("holo_diary_entries", r => r.student_id === s && r.entry_date === d)).filter(Boolean);
    const md = d => Number(d.slice(5, 7)) + "/" + Number(d.slice(8));
    const content = [
      "## 한 줄 요약",
      "계획 " + total + "개 중 " + done + "개를 해냈고, " + (top[0] ? top[0].subject + "에 가장 많은 시간을 계획했어요." : "기록이 쌓이는 중이에요."),
      "",
      "## 이번 6일에 한 일",
      top.slice(0, 4).map(x => "- " + x.subject + ": 계획 " + x.total + "개 · 완료 " + x.done + "개").join("\n"),
      "",
      "## 반복해서 나온 고민",
      diaries.slice(0, 3).map(d => "- " + md(d.entry_date) + " · " + (d.q2 || d.q4 || "특별한 어려움 없음")).join("\n"),
      "",
      "## 이렇게 해 보면 좋아요",
      weak ? "- " + weak.subject + " 계획의 분량을 조금 줄이고, 끝낸 뒤 틀린 이유를 한 줄로 적어 보세요." : "- 계획을 과목 · 교재 · 분량까지 적어 보세요.",
      "- 집중이 잘 되는 시간대에 가장 어려운 과목을 먼저 두어 보세요.",
      "",
      "## 선생님께 물어보면 좋은 것",
      "- " + (weak ? weak.subject : "공부 계획") + " 복습 주기를 어떻게 잡으면 좋을지",
    ].join("\n");
    removeWhere("holo_reports", r => r.student_id === s && r.period_end === periodEnd);
    insert("holo_reports", { student_id: s, period_start: days[0], period_end: periodEnd, worry_count: summary.recordedDays, content, report_type: "weekly", data_json: JSON.stringify({ version: 3, summary, days: rows }), created_at: nowIso() });
    upsert("holo_report_status", ["student_id", "period_end"], { student_id: s, period_end: periodEnd, status: "ok", detail: "", flagged: 0, recorded_days: summary.recordedDays, updated_at: nowIso() });
    return { status: "ok", flagged: 0, detail: "" };
  }

  // ── 5. 문서 저장(학생 · 신청서 · 상담 일정 · 전달 사항) ──
  const TABLES = { students: "students", reservations: "reservations", availability: "availability", adminNotices: "admin_notices", stats: "public_stats" };
  function outDoc(row, stripPhoto) {
    const d = clone(row.data);
    if (stripPhoto) delete d.photoData;
    if (row.status && row.status !== "approved") d.status = row.status;
    d.createdAt = { __ts: row.created_at };
    return { id: row.id, data: d };
  }
  function patchData(base, patch) {
    const out = Object.assign({}, base);
    Object.keys(patch || {}).forEach(k => {
      const v = patch[k];
      if (k === "createdAt") return;
      if (v && v.__op === "delete") delete out[k];
      else if (v && v.__op === "serverTimestamp") out[k] = { __ts: Date.now() };
      else out[k] = v;
    });
    return out;
  }
  function store(b, who) {
    const col = String(b.collection || ""), table = TABLES[col], id = String(b.id || "").trim(), a = b.action;
    if (!table) return fail("알 수 없는 항목이에요.", 400);
    const row = id ? one(table, r => r.id === id) : null;
    const saveDoc = (data, status) => {
      if (row) { row.data = data; row.updated_at = Date.now(); if (status) row.status = status; }
      else T(table).push(Object.assign({ id: id || rand(12), created_at: Date.now(), updated_at: Date.now(), data }, col === "students" ? { status: status || "approved" } : {}));
    };
    if (a === "fs_get") {
      if (col === "stats") return ok({ ok: true, exists: true, id: "public", data: { studentCount: where("students", r => r.status !== "pending").length } });
      if (!row) return ok({ ok: true, exists: false });
      return ok(Object.assign({ ok: true, exists: true }, outDoc(row)));
    }
    if (a === "fs_list") {
      return ok({ ok: true, docs: T(table).slice().sort((x, y) => y.created_at - x.created_at).map(r => outDoc(r, col === "students")) });
    }
    if (a === "fs_add" || a === "fs_create") {
      if (a === "fs_create" && row) return ok({ ok: false, error: "DUPLICATE_ID" });
      const data = patchData({}, b.data);
      let status = who.admin ? "approved" : "pending";
      delete data.status;
      if (col === "reservations") data.status = "대기";
      const nid = id || rand(12);
      T(table).push(Object.assign({ id: nid, created_at: Date.now(), updated_at: Date.now(), data }, col === "students" ? { status } : {}));
      return ok({ ok: true, id: nid });
    }
    if (a === "fs_set" || a === "fs_update") {
      if (col === "stats") return ok({ ok: true });
      const merge = a === "fs_update" || b.merge === true;
      if (!row && a === "fs_update") return fail("NOT_FOUND", 404);
      const data = patchData(merge && row ? row.data : {}, b.data);
      let status;
      if (col === "students" && b.data && "status" in b.data) status = b.data.status === "pending" || b.data.status === "disabled" ? b.data.status : "approved";
      if (col === "students") delete data.status;
      saveDoc(data, status);
      return ok({ ok: true });
    }
    if (a === "fs_delete") { removeWhere(table, r => r.id === id); return ok({ ok: true }); }
    return fail("알 수 없는 요청입니다.", 400);
  }

  // ── 6. 요청 처리 ──
  async function hashPw(pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 100000 }, key, 256);
    const b64 = u => btoa(String.fromCharCode.apply(null, u));
    return { salt: b64(salt), hash: b64(new Uint8Array(bits)) };
  }
  const H = {};

  // 로그인 (체험판: 비밀번호는 확인하지 않는다)
  H.auth_login = b => {
    const id = String(b.id || "").trim(), acc = one("holo_auth", r => r.role === "student" && r.id === id);
    if (!acc) return fail("체험판에는 'demo' 처럼 예시 학생 아이디로만 들어갈 수 있어요. (비밀번호는 아무 글자)");
    if (acc.status !== "approved") return fail(acc.status === "pending" ? "아직 독서실에서 승인 대기 중이에요. 승인되면 로그인할 수 있어요." : "이용이 중지된 계정이에요.");
    return ok({ ok: true, token: "demo-student." + id, role: "student", id });
  };
  H.auth_check = b => {
    const id = String(b.token || "").split(".")[1];
    const acc = one("holo_auth", r => r.id === id);
    return acc && acc.status === "approved" ? ok({ ok: true, token: b.token, role: "student", id }) : ok({ ok: false });
  };
  H.auth_register = async b => {
    const id = String(b.id || "").trim();
    if (!id || String(b.pw || "").length < 4) return fail("비밀번호는 4자 이상이어야 해요.", 400);
    if (one("holo_auth", r => r.id === id)) return fail("이미 존재하는 아이디입니다.");
    T("holo_auth").push(Object.assign({ role: "student", id, status: "pending", updated_at: nowIso() }, await hashPw(b.pw)));
    return ok({ ok: true, status: "pending" });
  };
  H.auth_reset_request = b => { insert("holo_auth_reset_req", { role: "student", id: String(b.id || "").trim(), who: "demo", created_at: nowIso(), done: 0 }); return ok({ ok: true, message: "요청을 보냈어요. 독서실 선생님이 확인 후 임시 비밀번호를 알려드려요." }); };
  H.auth_change_password = async (b) => {
    const id = String(b.token || "").split(".")[1], acc = one("holo_auth", r => r.id === id);
    if (!acc) return fail("다시 로그인해주세요.", 401);
    if (String(b.newPw || "").length < 4) return fail("새 비밀번호는 4자 이상이어야 해요.");
    Object.assign(acc, await hashPw(b.newPw), { updated_at: nowIso() });
    return ok({ ok: true, token: b.token });
  };
  H.auth_usage = () => ok({ ok: true, usage: { total: { used: 2, limit: 15 }, chat: { used: 0, limit: 30 }, consult: { used: 0, limit: 5 }, plan: { used: 2, limit: 10 }, schedule: { used: 0, limit: 10 } } });
  // ── 플래너 ──
  H.plan_list = b => {
    const rows = where("holo_plans", r => r.student_id === sid(b) && r.plan_date === b.date);
    return ok({ items: rows.map(r => clone({ id: r.id, block: r.block, subject: r.subject, text: r.text, original_text: r.original_text, done: r.done, active: r.active, edited_at: r.edited_at, created_at: r.created_at, is_initial: r.is_initial, minutes: r.minutes })) });
  };
  H.plan_range = b => {
    const mine = (r, d) => r.student_id === sid(b) && d >= b.start && d <= b.end, notes = {};
    where("holo_special_notes", r => mine(r, r.note_date)).forEach(r => { notes[r.note_date] = r.text; });
    return ok({ items: where("holo_plans", r => mine(r, r.plan_date) && r.active).map(clone), notes });
  };
  H.plan_add = b => {
    const s = sid(b), text = str(b.text, 300);
    if (!s || !b.date || !b.block || !text) return fail("잘못된 요청입니다.", 400);
    const id = insert("holo_plans", { student_id: s, plan_date: b.date, block: b.block, subject: str(b.subject, 40) || null, text, original_text: text, done: 0, active: 1, edited_at: null, created_at: nowIso(), is_initial: b.isInitial === false ? 0 : 1, minutes: 0 });
    syncPlan(s, b.date);
    return ok({ ok: true, id });
  };
  const planItem = b => one("holo_plans", r => r.id === Number(b.itemId) && r.student_id === sid(b));
  H.plan_toggle = b => { const p = planItem(b); if (p) { p.done = 1 - p.done; syncPlan(p.student_id, p.plan_date); } return ok({ ok: true }); };
  H.plan_time = b => { const p = planItem(b); if (!p) return fail("오늘 계획에만 공부한 시간을 적을 수 있어요.", 400); p.minutes = Number(b.minutes) || 0; return ok({ ok: true }); };
  H.plan_edit = b => { const p = planItem(b); if (p) { p.text = str(b.text, 300) || p.text; if (b.subject !== undefined) p.subject = str(b.subject, 40); p.edited_at = nowIso(); } return ok({ ok: true }); };
  H.plan_delete = b => { const p = planItem(b); if (p) { p.active = 0; syncPlan(p.student_id, p.plan_date); } return ok({ ok: true }); };
  H.plan_submit_mark = b => { syncPlan(sid(b), b.date); return ok({ ok: true }); };

  H.reports = b => {
    const s = sid(b);
    return ok({ reports: where("holo_reports", r => r.student_id === s).slice().sort(byDesc(r => r.period_end)).map(r => {
      const row = clone(r);
      const sc = scoreAvg(s, r.period_start, r.period_end);
      if (sc.n) row.planner_check = { avg: sc.avg, days: sc.n };
      return row;
    }) });
  };

  // ── 자기평가 · 하루 요약 · 메모 · 일기 ──
  H.self_score_get = b => { const r = one("holo_self_scores", x => x.student_id === sid(b) && x.score_date === b.date); return ok(r ? { score: r.score, reason: r.reason || "" } : { score: null, reason: "" }); };
  H.self_score_save = b => {
    const score = Math.round(Number(b.score));
    if (!(score >= 0 && score <= 97)) return fail("잘못된 요청입니다.", 400);
    upsert("holo_self_scores", ["student_id", "score_date"], { student_id: sid(b), score_date: b.date, score, reason: str(b.reason, 500), updated_at: nowIso() });
    return ok({ ok: true });
  };
  H.daily_stats_save = b => {
    const cur = one("holo_daily_stats", r => r.student_id === sid(b) && r.stat_date === b.date) || {};
    const extra = Array.from(new Set([].concat(cur.extra ? JSON.parse(cur.extra) : [], b.extra || []))).sort();
    upsert("holo_daily_stats", ["student_id", "stat_date"], { student_id: sid(b), stat_date: b.date, vocab_word: Math.max(cur.vocab_word || 0, b.vocabWord ? 1 : 0), vocab_grammar: Math.max(cur.vocab_grammar || 0, b.vocabGrammar ? 1 : 0), rest_sec: Number(b.restSec) || 0, rest_count: Number(b.restCount) || 0, extra: extra.length ? JSON.stringify(extra) : "", updated_at: nowIso() });
    return ok({ ok: true });
  };
  H.note_list = b => ok({ notes: where("holo_notes", r => r.student_id === sid(b) && r.note_date === b.date).map(r => ({ id: r.id, text: r.text, created_at: r.created_at })) });
  H.note_add = b => ok({ ok: true, id: insert("holo_notes", { student_id: sid(b), note_date: b.date, text: str(b.text, 300), created_at: nowIso() }) });
  H.note_delete = b => { removeWhere("holo_notes", r => r.id === Number(b.itemId) && r.student_id === sid(b)); return ok({ ok: true }); };
  H.special_note_get = b => ok({ text: (one("holo_special_notes", r => r.student_id === sid(b) && r.note_date === b.date) || {}).text || "" });
  H.special_note_save = b => { upsert("holo_special_notes", ["student_id", "note_date"], { student_id: sid(b), note_date: b.date, text: String(b.text || "").slice(0, 1000), updated_at: nowIso() }); syncPlan(sid(b), b.date); return ok({ ok: true }); };
  H.diary_get = b => { const r = one("holo_diary_entries", x => x.student_id === sid(b) && x.entry_date === b.date); return ok(r ? diaryOut(r) : { q1: "", q2: "", q3: "", q4: "", free: "" }); };
  H.diary_save = b => {
    const s = sid(b), v = k => (typeof b[k] === "string" ? b[k].slice(0, 800) : "");
    upsert("holo_diary_entries", ["student_id", "entry_date"], { student_id: s, entry_date: b.date, q1: v("q1"), q2: v("q2"), q3: v("q3"), q4: v("q4"), free_text: v("free"), updated_at: nowIso() });
    if (b.date === today()) applySubmit("diary", s, b.date, ["q1", "q2", "q3", "q4"].every(k => v(k).trim()));
    return ok({ ok: true });
  };

  // ── 모의고사 · 과목별 메모 ──
  H.mex_exam_list = b => ok({ ok: true, exams: where("holo_mex_exams", r => r.student_id === sid(b)).slice().sort(byDesc(r => r.exam_date)).map(r => ({ id: r.exam_id, data: JSON.parse(r.data), updatedAt: r.updated_ms })) });
  H.mex_exam_save = b => {
    const e = Object.assign({}, b.data);
    upsert("holo_mex_exams", ["student_id", "exam_id"], { student_id: sid(b), exam_id: String(b.examId), category: e.category === "naeshin" ? "naeshin" : "mock", title: String(e.title || ""), subject: String(e.subject || ""), period: String(e.periodLabel || ""), exam_date: String(e.date || ""), score_max: String(e.scoreMax || ""), score_mine: String(e.scoreMine || ""), data: JSON.stringify(e), updated_ms: Math.round(b.updatedAt || Date.now()), updated_at: nowIso() });
    return ok({ ok: true });
  };
  H.mex_exam_delete = b => { removeWhere("holo_mex_exams", r => r.student_id === sid(b) && r.exam_id === String(b.examId)); return ok({ ok: true }); };
  H.mex_submit = b => { if (b.kind === "feedback") upsert("holo_mex_submissions", ["student_id", "exam_id", "kind"], { student_id: sid(b), exam_id: String(b.examId), kind: b.kind, payload: JSON.stringify(b.payload), submitted_at: nowIso() }); return ok({ ok: true }); };
  H.memo_list = b => ok({ ok: true, subjects: where("holo_memo_subjects", r => r.student_id === sid(b)).map(s => ({ name: s.name, memos: where("holo_study_memos", m => m.student_id === sid(b) && m.subject === s.name).slice().sort((x, y) => y.id - x.id).map(m => ({ id: m.id, text: m.text })) })) });
  H.memo_subject_add = b => { const name = str(b.name, 20); if (!name) return fail("과목 이름을 적어 주세요.", 400); upsert("holo_memo_subjects", ["student_id", "name"], { student_id: sid(b), name, created_at: nowIso() }); return ok({ ok: true, name }); };
  H.memo_subject_delete = b => { removeWhere("holo_study_memos", r => r.student_id === sid(b) && r.subject === b.name); removeWhere("holo_memo_subjects", r => r.student_id === sid(b) && r.name === b.name); return ok({ ok: true }); };
  H.memo_add = b => { const text = str(b.text, 300); if (!text) return fail("메모를 적어 주세요.", 400); return ok({ ok: true, id: insert("holo_study_memos", { student_id: sid(b), subject: str(b.subject, 20), text, created_at: nowIso() }) }); };
  H.memo_edit = b => { const m = one("holo_study_memos", r => r.id === Number(b.id) && r.student_id === sid(b)); if (!m) return fail("없는 메모예요.", 400); m.text = str(b.text, 300); return ok({ ok: true }); };
  H.memo_delete = b => { removeWhere("holo_study_memos", r => r.id === Number(b.id) && r.student_id === sid(b)); return ok({ ok: true }); };

  // ── 대화 기록 (AI는 예시 답변) ──
  const chatOf = (s, subject) => where("holo_chat_history", r => r.student_id === s && r.subject === subject);
  H.history = b => ok({ messages: chatOf(sid(b), b.subject).filter(r => r.chat_date === (b.date || today())).map(r => ({ role: r.role, content: r.content })) });
  H.conv_list = b => {
    const m = new Map();
    chatOf(sid(b), b.subject || "chat").forEach(r => {
      const id = r.conv_id || "d_" + r.chat_date;
      const c = m.get(id) || { id, lastAt: r.created_at, title: "" };
      c.lastAt = r.created_at;
      if (!c.title && r.role === "user") c.title = r.content.slice(0, 60);
      m.set(id, c);
    });
    return ok({ convs: Array.from(m.values()).sort(byDesc(c => c.lastAt)) });
  };
  H.conv_get = b => ok({ messages: chatOf(sid(b), b.subject || "chat").filter(r => (r.conv_id || "d_" + r.chat_date) === b.convId).map(r => ({ role: r.role, content: r.content })) });
  H.conv_delete = b => { removeWhere("holo_chat_history", r => r.student_id === sid(b) && (r.conv_id || "d_" + r.chat_date) === b.convId); return ok({ ok: true }); };
  H.conv_append = b => { (b.messages || []).forEach(m => { if (m && m.content) insert("holo_chat_history", { student_id: sid(b), subject: "chat", role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 2000), chat_date: b.date || today(), conv_id: b.convId, created_at: nowIso() }); }); return ok({ ok: true }); };
  // ── 공부 계획 5단계 ──
  const guide = s => one("holo_plan_guide", r => r.student_id === s);
  H.plan_guide_get = b => { const g = guide(sid(b)); return ok(g ? { data: JSON.parse(g.data), updatedAt: g.updated_at } : { data: null }); };
  H.plan_guide_save = b => {
    const g = guide(sid(b)), merged = Object.assign(g ? JSON.parse(g.data) : {}, b.data || {});
    upsert("holo_plan_guide", ["student_id"], { student_id: sid(b), data: JSON.stringify(merged), updated_at: nowIso() });
    return ok({ ok: true });
  };
  H.recommend_consult = () => ok({ recommendation: "(예시 답변) 최근 분석지를 보면 수학 계획의 완료율이 낮아요. 수학 학습 상담에서 분량 조절과 오답 정리 방법을 함께 점검해 보시길 추천해요." });

  // ── 점수 ──
  H.today_status = b => {
    const s = sid(b), date = b.date;
    syncPlan(s, date);
    const p = one("holo_plan_submissions", r => r.student_id === s && r.submit_date === date);
    const d = one("holo_diary_submissions", r => r.student_id === s && r.entry_date === date);
    const e = one("holo_diary_entries", r => r.student_id === s && r.entry_date === date);
    const self = one("holo_self_scores", r => r.student_id === s && r.score_date === date);
    const st = one("holo_daily_stats", r => r.student_id === s && r.stat_date === date);
    return ok({ hasPlan: !!p, hasDiary: !!(e && diaryState(e) === "done"), hasVocab: !!(st && st.vocab_word), hasChat: false, selfScore: self ? self.score : null, score: teacherScore(s, date), planAt: p ? p.submitted_at : "", diaryAt: d ? d.submitted_at : "" });
  };
  function weekStartDay(y, m, d) {
    const first = new Date(y, m - 1, 1).getDay(), sunday = 1 + ((7 - first) % 7);
    return d <= sunday ? 1 : sunday + 1 + (Math.ceil((d - sunday) / 7) - 1) * 7;
  }
  H.week_score = b => {
    const [y, m, d] = b.date.split("-").map(Number);
    let start = y + "-" + pad(m) + "-" + pad(weekStartDay(y, m, d));
    if (b.joinDate && b.joinDate > start && b.joinDate <= b.date) start = b.joinDate;
    const sc = scoreAvg(sid(b), start, b.date);
    return ok({ avgScore: sc.avg, days: d - Number(start.slice(8)) + 1, scoredDays: sc.n });
  };
  H.month_week_scores = b => {
    const [y, m] = b.ym.split("-").map(Number), dim = new Date(y, m, 0).getDate();
    const mStart = b.ym + "-01", t = today();
    if (mStart > t) return ok({ weeks: [] });
    const end = b.ym + "-" + pad(dim) < t ? b.ym + "-" + pad(dim) : t;
    const start = b.joinDate && b.joinDate > mStart ? b.joinDate : mStart;
    if (start > end) return ok({ weeks: [] });
    const first = new Date(y, m - 1, 1).getDay(), sunday = 1 + ((7 - first) % 7);
    const last = sunday >= dim ? 1 : 1 + Math.ceil((dim - sunday) / 7), weeks = [];
    for (let w = 1; w <= last; w++) {
      const sd = w === 1 ? 1 : sunday + 1 + (w - 2) * 7, ed = w === 1 ? Math.min(sunday, dim) : Math.min(sd + 6, dim);
      let ws = b.ym + "-" + pad(sd), we = b.ym + "-" + pad(ed);
      if (ws > end || we < start) continue;
      if (ws < start) ws = start;
      if (we > end) we = end;
      weeks.push({ week: w, avgScore: scoreAvg(sid(b), ws, we).avg, days: Number(we.slice(8)) - Number(ws.slice(8)) + 1 });
    }
    return ok({ weeks });
  };
  H.day_list = b => {
    const s = sid(b);
    const dates = Array.from(new Set([].concat(where("holo_plans", r => r.student_id === s).map(r => r.plan_date), where("holo_diary_entries", r => r.student_id === s).map(r => r.entry_date)))).sort().reverse();
    const scores = {};
    where("holo_planner_checks", r => r.student_id === s).forEach(r => { scores[r.check_date] = r.score; });
    return ok({ scores, days: dates.map(date => {
      const e = one("holo_diary_entries", r => r.student_id === s && r.entry_date === date);
      const self = one("holo_self_scores", r => r.student_id === s && r.score_date === date);
      const st = one("holo_daily_stats", r => r.student_id === s && r.stat_date === date);
      return { date, hasPlan: !!one("holo_plan_submissions", r => r.student_id === s && r.submit_date === date), hasDiary: !!(e && diaryState(e) === "done"), hasVocab: !!(st && st.vocab_word), hasChat: false, selfScore: self ? self.score : null, score: scores[date] !== undefined ? scores[date] : null };
    }) });
  };
  H.day_detail = b => {
    const s = sid(b), date = b.date;
    const plans = where("holo_plans", r => r.student_id === s && r.plan_date === date && r.active);
    const d = one("holo_diary_entries", r => r.student_id === s && r.entry_date === date) || {};
    const plan = ["오전", "오후", "저녁"].map(bl => { const a = plans.filter(p => p.block === bl); return a.length ? bl + "\n" + a.map(p => "- " + (p.subject ? "[" + p.subject + "] " : "") + p.text + (p.done ? " (완료)" : "")).join("\n") : ""; }).filter(Boolean).join("\n\n");
    const diary = [["오늘 하루 공부 & 컨디션", d.q1], ["집중이 안 됐던 순간", d.q2], ["잘 풀렸던 부분", d.q3], ["막혔던 개념/문제", d.q4], ["자유 기록", d.free_text]].filter(x => x[1]).map(x => x[0] + "\n" + x[1]).join("\n\n");
    return ok({ plan, diary, chat: "" });
  };
  H.worries = b => ok({ worries: where("holo_worries", r => r.student_id === sid(b)).slice().reverse().map(clone) });

  // ── 스케줄 ──
  H.schedule_fixed_get = b => {
    const days = {};
    where("holo_schedule_fixed_days", r => r.student_id === sid(b)).forEach(r => { days[String(r.weekday)] = Object.assign(clone(r), { events: events(rowBlocks(r)) }); });
    return ok({ days });
  };
  H.schedule_adhoc_list = b => ok({ items: where("holo_schedule_adhoc", r => r.student_id === sid(b)).slice().sort(byAsc(r => r.event_date)).map(r => ({ id: r.id, event_date: r.event_date, start_time: r.start_time, end_time: r.end_time, note: r.note })) });
  H.schedule_today = b => {
    const s = sid(b), ad = where("holo_schedule_adhoc", r => r.student_id === s && r.event_date === b.date && r.blocks_json).pop();
    if (ad) { const blocks = JSON.parse(ad.blocks_json); return ok({ date: b.date, events: events(blocks), adhoc: ad.kind || true, absent: !blocks.length }); }
    const f = one("holo_schedule_fixed_days", r => r.student_id === s && r.weekday === b.weekday);
    const blocks = f ? rowBlocks(f) : [];
    return ok({ date: b.date, events: events(blocks), absent: !!(f && !blocks.length) });
  };
  H.sched_overview = b => {
    const s = sid(b);
    return ok({
      ok: true, fixed: fixedMap(s),
      next: where("holo_fixed_next", r => r.student_id === s).slice().sort(byAsc(r => r.from)).reduce((m, r) => { (m[r.weekday] = m[r.weekday] || []).push({ from: r.from, mode: r.mode, blocks: r.blocks, reason: r.reason }); return m; }, {}),
      adhoc: where("holo_schedule_adhoc", r => r.student_id === s).slice().sort(byDesc(r => r.event_date)).map(r => ({ id: r.id, date: r.event_date, start: r.start_time, end: r.end_time, reason: r.note || "", blocks: r.blocks_json ? JSON.parse(r.blocks_json) : null, type: r.kind || "" })),
      requests: where("holo_sched_req", r => r.student_id === s).slice().sort(byDesc(r => r.created_at)).map(reqOut),
      vacations: T("holo_vacation").slice().sort(byDesc(r => r.start_date)).map(clone), firstDone: hasFixed(s),
    });
  };
  const addReq = o => { const id = insert("holo_sched_req", Object.assign({ evidence: null, status: "pending", admin_note: null, decided_at: null, created_at: nowIso() }, o)); later("sched", id, 12); return id; };
  H.sched_fixed_submit = b => {
    const s = sid(b), days = (b.days || []).map(d => ({ weekday: Number(d.weekday), mode: d.mode === "off" || d.mode === "duty" ? d.mode : "custom", blocks: d.mode === "off" || d.mode === "duty" ? [] : (d.blocks || []), reason: str(d.reason, 300), from: str(d.from, 10) || undefined }));
    if (!days.length) return fail("요일별 스케줄을 입력해 주세요.");
    if (days.some(d => d.mode === "custom" && !d.blocks.length)) return fail("시간을 확인해 주세요.");
    const replaceId = Number(b.replaceId) || 0;
    if (one("holo_sched_req", r => r.student_id === s && r.kind === "fixed" && r.status === "pending" && r.id !== replaceId)) return fail("이미 승인을 기다리는 고정 스케줄이 있어요. 승인된 뒤에 다시 수정해 주세요.");
    const first = !hasFixed(s), reason = str(b.reason, 1500);
    if (!first && !reason) return fail("변경 사유를 적어 주세요.");
    if (!first && b.evidenceAck !== true) return fail("증빙자료가 필요하면 관리 선생님이 직접 확인한다는 안내에 체크해 주세요.");
    addReq({ student_id: s, kind: "fixed", payload_json: JSON.stringify({ days }), reason: reason || "최초 제출", is_first: first ? 1 : 0, evidence_mode: first ? "none" : "admin" });
    where("holo_sched_req", r => r.id === replaceId && r.status === "pending").forEach(r => { r.status = "canceled"; r.decided_at = nowIso(); });
    return ok({ ok: true, isFirst: first });
  };
  H.sched_adhoc_submit = b => {
    const s = sid(b), cancel = !!b.cancel, type = b.type === "" || ["지각", "조퇴", "결석", "외출", "기타"].indexOf(b.type) >= 0 ? b.type : "기타";
    const request = cancel ? "" : str(b.request, 300), reason = str(b.reason, 300);
    let adj = null;
    if (!cancel && b.adj) { if (type === "조퇴" && b.adj.exit) adj = { exit: b.adj.exit }; else if (type === "외출" && b.adj.out && b.adj.back) adj = { out: b.adj.out, back: b.adj.back }; }
    const blocks = cancel || type === "결석" ? [] : (b.blocks || []);
    if (!cancel && type !== "결석" && !blocks.length && !request && !adj) return fail("어떻게 수정하길 원하는지 적어 주세요.");
    if (!cancel && !reason) return fail("사유를 적어 주세요.");
    addReq({ student_id: s, kind: "adhoc", payload_json: JSON.stringify({ date: b.date, type, blocks, request: request || undefined, adj: adj || undefined, reason, replaces: b.replaces ? Number(b.replaces) : null, cancel }), reason: cancel ? "돌발 스케줄 취소" : reason, is_first: 0, evidence_mode: cancel ? "none" : (b.evidenceMode || "none") });
    return ok({ ok: true });
  };
  H.sched_req_cancel = b => { const r = one("holo_sched_req", x => x.id === Number(b.id) && x.student_id === sid(b) && x.status === "pending"); if (r) { r.status = "canceled"; r.decided_at = nowIso(); } return ok({ ok: true }); };

  // ── 데스크 채팅 (학생) ──
  H.desk_send = b => {
    const s = sid(b), kind = ["pdf", "water", "cold", "hot", "noise", "etc"].indexOf(b.kind) >= 0 ? b.kind : "etc", text = str(b.text, 300);
    if (kind === "etc" && !text) return fail("요청 내용을 적어 주세요.");
    const t = nowIso();
    later("desk", insert("holo_desk_req", { student_id: s, seat: seatOf(s) || null, kind, text: text || null, status: "new", pdf_sent: 0, created_at: t, updated_at: t, admin_read_at: null }), 6);
    return ok({ ok: true });
  };
  H.desk_list = b => {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    return ok({ ok: true, items: withMsgs(where("holo_desk_req", r => r.student_id === sid(b) && r.created_at >= since).slice().sort(byAsc(r => r.created_at)).map(clone)), seat: seatOf(sid(b)) });
  };
  H.desk_reply = b => {
    const r = one("holo_desk_req", x => x.id === Number(b.id) && x.student_id === sid(b)), text = str(b.text, 300);
    if (!r || !text) return fail("답장 내용을 적어 주세요.");
    const t = nowIso();
    insert("holo_desk_msg", { req_id: r.id, student_id: r.student_id, sender: "student", text, created_at: t });
    if (!r.admin_read_at && r.status !== "new") r.admin_read_at = r.updated_at;
    r.status = "new"; r.updated_at = t;
    later("desk", r.id, 8);
    return ok({ ok: true });
  };
  H.desk_pdf_sent = b => { const r = one("holo_desk_req", x => x.id === Number(b.id)); if (r) { r.pdf_sent = 1; r.updated_at = nowIso(); } return ok({ ok: true }); };

  // AI 대화 요청: 실제 AI를 부르지 않고 예시 답변을 돌려준다(대화는 저장한다)
  function aiReply(b) {
    const msgs = Array.isArray(b.messages) ? b.messages : [];
    const last = msgs.length ? String(msgs[msgs.length - 1].content || "") : "";
    const answer = "(체험판 예시 답변) 실제 서비스에서는 이 자리에서 AI가 학생의 계획 · 기록을 읽고 답해요. 보낸 내용은 아래 '저장 데이터 보기'의 대화 기록에서 확인할 수 있어요.";
    const s = sid(b);
    if (s && last) {
      const base = { student_id: s, subject: b.subject, chat_date: b.date || today(), conv_id: b.convId || null };
      insert("holo_chat_history", Object.assign({ role: "user", content: last.slice(0, 2000), created_at: nowIso() }, base));
      insert("holo_chat_history", Object.assign({ role: "assistant", content: answer, created_at: nowIso() }, base));
      insert("holo_worries", { student_id: s, subject: b.subject, raw_text: last.slice(0, 2000), ai_summary: answer, created_at: nowIso(), chat_date: base.chat_date });
    }
    return ok({ answer, planDate: null, evidenceChoice: null });
  }

  // ── 선생님 몫 대신하기: 체험판에는 선생님 화면이 없어서, 답장과 승인이 잠시 뒤 자동으로 온다 ──
  function later(type, id, sec) { (DB.auto || (DB.auto = [])).push({ type, id, due: Date.now() + sec * 1000 }); }
  const REPLY = { pdf: "출력해서 자리에 둘게요.", water: "얼음물 가져다줄게요.", cold: "냉방 온도를 올려 둘게요.", hot: "에어컨을 켜 둘게요.", noise: "확인해 볼게요.", etc: "확인했어요. 잠시 후 자리로 갈게요." };
  function runAuto() {
    const due = (DB.auto || []).filter(a => a.due <= Date.now());
    if (!due.length) return;
    DB.auto = DB.auto.filter(a => due.indexOf(a) < 0);
    due.forEach(a => {
      const t = nowIso();
      if (a.type === "desk") {
        const r = one("holo_desk_req", x => x.id === a.id);
        if (!r) return;
        insert("holo_desk_msg", { req_id: r.id, student_id: r.student_id, sender: "admin", text: REPLY[r.kind] || REPLY.etc, created_at: t });
        Object.assign(r, { status: "doing", admin_read_at: t, updated_at: t });
      } else {
        const r = one("holo_sched_req", x => x.id === a.id && x.status === "pending");
        if (!r) return;
        applyRequest(r);
        Object.assign(r, { status: "approved", decided_at: t });
      }
    });
  }

  // ── 7. 저장 기록 (무엇이 어디에 저장됐는지) ──
  const snapshot = () => { const m = {}; Object.keys(DB.t).forEach(t => { m[t] = DB.t[t].map(r => JSON.stringify(r)); }); return m; };
  function diff(before) {
    const out = [];
    const keyOf = r => r.id !== undefined ? "id:" + r.id : ["student_id", "weekday", "plan_date", "submit_date", "entry_date", "score_date", "stat_date", "note_date", "check_date", "period_end", "off_date", "kind", "day", "name", "role", "exam_id"].map(k => r[k] === undefined ? "" : r[k]).join("|");
    Object.keys(DB.t).forEach(t => {
      const old = new Map((before[t] || []).map(s => [keyOf(JSON.parse(s)), s]));
      DB.t[t].forEach(r => {
        const k = keyOf(r), prev = old.get(k), now = JSON.stringify(r);
        if (prev === undefined) out.push({ table: t, type: "추가", key: k, row: clone(r) });
        else { if (prev !== now) out.push({ table: t, type: "수정", key: k, row: clone(r), prev: JSON.parse(prev) }); old.delete(k); }
      });
      old.forEach((s, k) => out.push({ table: t, type: "삭제", key: k, row: JSON.parse(s) }));
    });
    return out;
  }
  const getLog = () => { try { return JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); } catch (e) { return []; } };
  function addLog(body, changes) {
    const req = Object.assign({}, body);
    ["token", "idToken", "pw", "oldPw", "newPw", "device", "code"].forEach(k => { if (k in req) req[k] = "(숨김)"; });
    if (req.image) req.image = "(사진)";
    const log = getLog();
    log.unshift({ at: nowIso(), action: body.action || "AI 대화", request: req, changes: changes.slice(0, 12), more: Math.max(0, changes.length - 12) });
    try { localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(0, 40))); } catch (e) {}
    if (window.HOLO_DEMO_UI) window.HOLO_DEMO_UI.onSave(log[0]);
  }

  async function handle(body) {
    load();
    const who = { admin: false, student: String(body.token || "").split(".")[1] || null };
    const a = typeof body.action === "string" ? body.action : "";
    let before = snapshot();
    let res;
    runAuto();
    const auto = diff(before);
    if (auto.length) { save(); addLog({ action: "teacher_auto" }, auto); before = snapshot(); }
    try {
      if (a.indexOf("fs_") === 0) res = store(body, who);
      else if (a && H[a]) res = await H[a](body);
      else if (!a && body.subject) res = aiReply(body);
      else { console.warn("[demo] 처리하지 않는 요청", a, body); res = fail("체험판에서는 지원하지 않는 기능이에요.", 400); }
    } catch (e) { console.error("[demo]", a, e); res = fail("체험판 처리 중 오류가 발생했어요.", 500); }
    const changes = diff(before);
    if (changes.length) { try { save(); } catch (e) { console.error("[demo] save", e); } addLog(body, changes); }
    return res;
  }

  // ── 8. 네트워크 가로채기: 서버 요청은 가짜 서버로, 그 밖의 바깥 요청은 막는다 ──
  const API = "https://api.studyholo.com";
  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input);
    if (url.indexOf(API) === 0) {
      let body = {};
      try { body = JSON.parse((init && init.body) || "{}"); } catch (e) {}
      if (body.action === "fs_add" && body.collection === "reservations" && body.data && typeof body.data === "object") {
        // 학생 OT에서 받는 상담 문의 · 수업 신청은 실제로 접수한다. 로그인 정보는 보내지 않고, 이 항목만 보낸다.
        const data = Object.assign({}, body.data, { source: "학생 OT" });
        return realFetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "fs_add", collection: "reservations", data }) });
      }
      const r = await handle(body);
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
    }
    if (new URL(url, location.href).origin !== location.origin) throw new TypeError("체험판에서는 바깥으로 요청을 보내지 않아요.");
    return realFetch(input, init);
  };
  const xopen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, url) {
    if (new URL(url, location.href).origin !== location.origin) throw new Error("체험판에서는 바깥으로 요청을 보내지 않아요.");
    return xopen.apply(this, arguments);
  };
  navigator.sendBeacon = () => false;

  // ── 9. 들어올 때 학생 로그인 상태 만들기 (체험판에는 관리자 화면이 없다) ──
  const noAdmin = e => { if (location.hash === "#admin") { history.replaceState(null, "", location.pathname + location.search); if (e) e.stopImmediatePropagation(); } };
  noAdmin();
  window.addEventListener("hashchange", noAdmin, true);
  load();
  // 새로 들어올 때(탭을 새로 연 경우)는 진짜 앱처럼 "어디로 들어갈까요?"(Road MAP / 학습 프로그램) 선택 화면부터 보여 준다
  try { if (!sessionStorage.getItem("holoDemoEntered")) { localStorage.removeItem("holoActiveProduct"); sessionStorage.setItem("holoDemoEntered", "1"); } } catch (e) {}
  localStorage.setItem("holoStudentId", "demo");
  localStorage.setItem("holoStudentToken", "demo-student.demo");
  localStorage.setItem("holoStudentLoginDate", ymd(new Date()));

  window.HOLO_DEMO = {
    db: () => load(),
    log: getLog,
    reset() { clearAppState(); location.reload(); },
    handle,
  };
})();
