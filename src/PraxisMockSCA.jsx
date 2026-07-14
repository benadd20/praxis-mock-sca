import React, { useState, useMemo, useRef, useEffect } from "react";

/**
 * Praxis — Mock SCA / OSCE platform prototype
 * ------------------------------------------------------
 * Standalone clickable prototype, admin surface first.
 * Mock data lives in `db` below — the single seam to real data.
 * Video room is intentionally deferred (see RoomPlaceholder).
 *
 * Everything is in-memory React state. No browser storage.
 * Drop-in target: extract `db` to an API layer, lift the
 * screen components into the real Praxis router.
 */

/* ---------------------------------------------------------
   Design tokens — matched to the existing Praxis look
--------------------------------------------------------- */
const T = {
  accent: "#3b6fb0",
  accentSoft: "#e8f0fb",
  accentBorder: "#bcd3ef",
  ink: "#1a2230",
  ink2: "#54606f",
  muted: "#8a94a2",
  line: "#e6e9ef",
  surface: "#ffffff",
  surface2: "#f7f9fc",
  success: "#2f8a5b",
  successBg: "#e7f4ec",
  warning: "#b7791f",
  warningBg: "#fbf2e0",
  danger: "#c0392b",
  dangerBg: "#fbeae8",
  pro: "#6b46c1",
  proBg: "#efe9fb",
  radius: 12,
  radiusSm: 8,
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  mono: "'SF Mono', ui-monospace, Menlo, monospace",
};

/* ---------------------------------------------------------
   Mock data layer  (the only thing that becomes an API)
--------------------------------------------------------- */
const initialDb = {
  exam: {
    name: "Pennine Mock SCA",
    date: "15 Oct 2026",
    start: "13:30",
    blocks: "2 blocks × 9 trainees",
    consultLength: "12 minutes",
    releaseFormat: "video", // 'video' | 'transcript'
    aiReviewer: true,
    scoring: "average", // 'average' | 'single'
    deadline: "5 Nov 2026",
    locked: false,
    // release model is the ticket-1 dependency — see ReleaseModelNote
    releaseModel: "org-whole-exam",
    releaseSignedOff: false,
    released: false,
  },
  people: [
    { id: "p1", name: "A. Khan", email: "a.khan@nhs.net", role: "Trainee", alloc: "Block 1 · Rooms 1→2→3", code: "TR-4K7M", status: "Accepted" },
    { id: "p2", name: "R. Whitfield", email: "r.whitfield@nhs.net", role: "Trainee", alloc: "Block 2 · Rooms 4→5→6", code: "TR-9P2X", status: "Invited" },
    { id: "p3", name: "S. O'Brien", email: "s.obrien@nhs.net", role: "Trainee", alloc: "Block 1 · Rooms 2→3→1", code: "TR-3M8L", status: "Accepted" },
    { id: "p4", name: "J. Mensah", email: "j.mensah@nhs.net", role: "Trainee", alloc: "Block 1 · Rooms 3→1→2", code: "TR-6C2R", status: "Accepted" },
    { id: "p5", name: "M. Osei", email: "m.osei@gmail.com", role: "Actor", alloc: "Room 3 · Safeguarding", code: "LB-8H3T", status: "Confirmed", codeNote: "exam day only" },
    { id: "p6", name: "C. Byrne", email: "c.byrne@gmail.com", role: "Actor", alloc: "Room 2 · Low mood postnatal", code: "LB-5F1K", status: "Confirmed", codeNote: "exam day only" },
    { id: "p7", name: "T. Nowak", email: "t.nowak@gmail.com", role: "Actor", alloc: "Room 1 · Chest pain", code: "LB-2J9P", status: "Invited", codeNote: "exam day only" },
    { id: "p8", name: "Dr E. Patel", email: "e.patel@nhs.net", role: "Marker", alloc: "Cases 1 and 2 · due 5 Nov", code: "MK-2W9F", status: "Accepted" },
    { id: "p9", name: "Dr A. Ellis", email: "a.ellis@nhs.net", role: "Marker", alloc: "Case 2 · due 5 Nov", code: "MK-7T4B", status: "Invited" },
  ],
  stations: [
    { room: 1, case: "Chest pain", actor: "T. Nowak" },
    { room: 2, case: "Low mood postnatal", actor: "C. Byrne" },
    { room: 3, case: "Safeguarding disclosure", actor: "M. Osei" },
    { room: 4, case: "Diabetic review", actor: "J. Ferreira" },
    { room: 5, case: "Breaking bad news", actor: "L. Danon" },
    { room: 6, case: "Angry patient — complaint", actor: null },
  ],
  recordings: [
    { id: "r1", trainee: "A. Khan", case: "Case 1", caseTitle: "Chest pain", length: "12:04", marker: "Dr Patel", ai: true, status: "Marked" },
    { id: "r2", trainee: "S. O'Brien", case: "Case 2", caseTitle: "Low mood postnatal", length: "11:47", marker: "Dr Ellis", ai: true, status: "Discrepancy" },
    { id: "r3", trainee: "J. Mensah", case: "Case 3", caseTitle: "Safeguarding disclosure", length: "12:00", marker: null, ai: false, status: "Unassigned" },
    { id: "r4", trainee: "A. Khan", case: "Case 2", caseTitle: "Low mood postnatal", length: "11:58", marker: "Dr Patel", ai: true, status: "In progress" },
  ],
};

/* ---------------------------------------------------------
   Reminder emails  (feature 3 copy, fixed in build)
   Structured so a real backend send drops in behind
   `sendReminder` — swap the mailto for an API call and the
   call sites (single + bulk) are unchanged.
--------------------------------------------------------- */
const EXAM_META = {
  name: "Pennine Mock SCA",
  dateLong: "15 October 2026",
  org: "North West GP Training Deanery",
};

// Recommended chase cadence differs by role: trainees are the largest,
// least-reliable responders and need chasing most; markers least.
//
// REMINDER GATING RULE (for the tracked-send backend — not enforceable
// in this mailto prototype, which cannot record that a send happened):
//
//   A reminder is DUE when   now - person.lastRemindedAt >= cadence[role].
//   Before then it is a SOFT GATE, not a hard lock:
//     - the row + bulk buttons render disabled with a tooltip explaining
//       when the next reminder is due ("Reminded 2 days ago — suggested
//       every 3 days"), but
//     - the admin can override and send early (legitimate cases exist,
//       e.g. a trainee who says they never received the invite).
//
// This single rule replaces any separate fixed timeout: a global 24h
// floor would just be cadence = 1 day for everyone, and two thresholds
// that can disagree are worse than one role-aware threshold. Sending
// sets lastRemindedAt = now, which also debounces accidental double-sends
// for free. When the backend lands, add `lastRemindedAt` per person and
// gate the buttons on this rule; overdue non-responders can then surface
// as a "due for a chase" flag on the row.
const REMINDER_CADENCE = {
  Trainee: { days: 3, label: "every 3 days" },
  Actor: { days: 5, label: "every 5 days" },
  Marker: { days: 7, label: "weekly" },
};

// Shortened reminders derived from the full invitations.
// Each returns { subject, body } given a person + exam meta.
const REMINDER_TEMPLATES = {
  Trainee: (p, x) => ({
    subject: "Reminder: accept your " + x.name + " place",
    body:
      "Hi " + p.name.split(" ")[0] + ",\n\n" +
      "We haven't yet had your acceptance for the " + x.name + " on " + x.dateLong + ", and we'd like to save you a place. It only takes a moment — sign in to Praxis and enter your code:\n\n" +
      "Access code: " + p.code + "\n\n" +
      "If you're no longer able to take part, just let us know by replying.\n\n" +
      x.org,
  }),
  Marker: (p, x) => ({
    subject: "Reminder: confirm your " + x.name + " marking",
    body:
      "Hi " + p.name.split(" ")[0] + ",\n\n" +
      "We haven't yet had your acceptance to mark for the " + x.name + " (" + x.dateLong + "). You'll review recorded consultations for your assigned cases against the RCGP SCA domains. To accept, sign in to Praxis and enter your code:\n\n" +
      "Access code: " + p.code + "\n\n" +
      "If you're no longer able to take part, please let us know by replying.\n\n" +
      x.org,
  }),
  // Actor reminder chases CONFIRMATION and re-attaches material.
  // It deliberately does NOT include the lobby code — that follows
  // separately at session time (per the architecture decision).
  Actor: (p, x) => ({
    subject: "Reminder: confirm your " + x.name + " role",
    body:
      "Hi " + p.name.split(" ")[0] + ",\n\n" +
      "We haven't yet had your confirmation for the " + x.name + " on " + x.dateLong + ", where you'd be playing one of our cases. We'd love to have you — could you confirm you're able to take part by replying to this email?\n\n" +
      "Your case material is attached again in case it's helpful. Your lobby code for the day will follow separately.\n\n" +
      x.org,
  }),
};

// The single seam. Today: open a mailto. Later: POST to a send/queue
// endpoint and mark the reminder tracked. Signature stays the same.
function sendReminder(person, meta) {
  const tpl = REMINDER_TEMPLATES[person.role];
  if (!tpl) return false;
  const { subject, body } = tpl(person, meta);
  const href =
    "mailto:" + encodeURIComponent(person.email) +
    "?subject=" + encodeURIComponent(subject) +
    "&body=" + encodeURIComponent(body);
  // window may be undefined in SSR/tests — guard it.
  if (typeof window !== "undefined") window.location.href = href;
  return true;
}

// Bulk: one mailto with all non-responders on the same role bcc'd.
// Real backend would fan out individually-personalised sends.
function sendBulkReminder(people, meta, role) {
  const targets = people.filter(
    (p) => p.role === role && p.status !== "Accepted" && p.status !== "Confirmed"
  );
  if (targets.length === 0) return 0;
  // Personalisation can't survive a single mailto, so bulk uses a
  // generic body and bcc's the recipients. Individual sends (the row
  // button) carry the person's own code. A real send personalises all.
  const tpl = REMINDER_TEMPLATES[role];
  const generic = tpl({ name: "there", code: "(in your original invitation)" }, meta);
  const href =
    "mailto:?bcc=" + encodeURIComponent(targets.map((p) => p.email).join(",")) +
    "?subject=" + encodeURIComponent(generic.subject) +
    "&body=" + encodeURIComponent(generic.body);
  if (typeof window !== "undefined") window.location.href = href.replace("?subject", "&subject");
  return targets.length;
}

/* ---------------------------------------------------------
   Small UI atoms
--------------------------------------------------------- */
const Pill = ({ children, tone = "accent" }) => {
  const map = {
    accent: [T.accentSoft, T.accent],
    success: [T.successBg, T.success],
    warning: [T.warningBg, T.warning],
    danger: [T.dangerBg, T.danger],
    pro: [T.proBg, T.pro],
    muted: ["transparent", T.muted],
  };
  const [bg, fg] = map[tone] || map.accent;
  return (
    <span style={{
      fontSize: 12, padding: "3px 10px", borderRadius: 99,
      background: bg, color: fg, whiteSpace: "nowrap",
      border: tone === "muted" ? `0.5px solid ${T.line}` : "none",
    }}>{children}</span>
  );
};

const Btn = ({ children, primary, onClick, small, tone }) => (
  <button onClick={onClick} style={{
    fontSize: small ? 12 : 13,
    padding: small ? "5px 11px" : "8px 14px",
    borderRadius: T.radiusSm,
    cursor: "pointer",
    fontFamily: T.font,
    border: primary ? "none" : `0.5px solid ${tone === "danger" ? "#e3b4ae" : T.line}`,
    background: primary ? T.accent : T.surface,
    color: primary ? "#fff" : tone === "danger" ? T.danger : T.ink,
    transition: "background .12s, border-color .12s",
  }}
  onMouseEnter={(e) => { if (!primary) e.currentTarget.style.background = T.surface2; }}
  onMouseLeave={(e) => { if (!primary) e.currentTarget.style.background = T.surface; }}
  >{children}</button>
);

const Card = ({ children, style }) => (
  <div style={{
    background: T.surface, border: `0.5px solid ${T.line}`,
    borderRadius: T.radius, padding: 16, ...style,
  }}>{children}</div>
);

const Stat = ({ label, value, sub, tone, action }) => (
  <div style={{ position: "relative", background: T.surface, borderRadius: T.radius, padding: "12px 14px", border: `0.5px solid ${T.line}` }}>
    <p style={{ margin: 0, fontSize: 12, color: T.ink2 }}>{label}</p>
    <p style={{ margin: "2px 0 0", fontSize: 22, fontWeight: 600, color: tone === "warning" ? T.warning : T.ink }}>
      {value}{sub && <span style={{ fontSize: 13, color: T.ink2, fontWeight: 400 }}> {sub}</span>}
    </p>
    {action && (
      <button
        onClick={action.onClick}
        title={action.title}
        aria-label={action.title}
        style={{ position: "absolute", right: 10, bottom: 10, width: 26, height: 26, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", borderRadius: 9, border: `0.5px solid ${T.line}`, background: T.surface2, color: T.accent, fontSize: 13 }}
        onMouseEnter={(e) => (e.currentTarget.style.background = T.accentSoft)}
        onMouseLeave={(e) => (e.currentTarget.style.background = T.surface2)}>
        <span aria-hidden="true">{action.icon}</span>
      </button>
    )}
  </div>
);

/* ---------------------------------------------------------
   Shell — top nav + role indicator
--------------------------------------------------------- */
const NAV = [
  { id: "dashboard", label: "Dashboard" },
  { id: "settings", label: "Exam settings" },
  { id: "people", label: "People" },
  { id: "stations", label: "Stations" },
  { id: "live", label: "Live session" },
];

function Shell({ screen, setScreen, children }) {
  return (
    <div style={{ fontFamily: T.font, color: T.ink, background: T.surface2, minHeight: "100%", borderRadius: T.radius, overflow: "hidden", border: `0.5px solid ${T.line}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", background: T.surface, borderBottom: `0.5px solid ${T.line}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <span style={{ fontWeight: 700, fontSize: 17, color: T.accent, letterSpacing: -0.3 }}>Praxis</span>
          {NAV.map((n) => (
            <button key={n.id} onClick={() => setScreen(n.id)} style={{
              background: "none", border: "none", cursor: "pointer", fontFamily: T.font,
              fontSize: 13, padding: "4px 2px",
              fontWeight: screen === n.id ? 600 : 400,
              color: screen === n.id ? T.ink : T.ink2,
              borderBottom: screen === n.id ? `2px solid ${T.accent}` : "2px solid transparent",
            }}>{n.label}</button>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Pill tone="accent">Admin</Pill>
          <div style={{ width: 28, height: 28, borderRadius: "50%", background: T.accentSoft, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600, color: T.accent }}>NW</div>
        </div>
      </div>
      {children}
    </div>
  );
}

/* ---------------------------------------------------------
   Reusable ticket-dependency note (release model — ticket 1)
--------------------------------------------------------- */
const ReleaseModelNote = ({ signedOff }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: T.radiusSm, background: signedOff ? T.successBg : T.warningBg, marginTop: 4 }}>
    <span style={{ fontSize: 14 }}>{signedOff ? "✓" : "⚠"}</span>
    <p style={{ margin: 0, fontSize: 12, color: signedOff ? T.success : T.warning }}>
      {signedOff
        ? "Release model signed off: whole exam released to all trainees at once."
        : "Release model pending sign-off (org-controlled whole-exam vs auto-release per video). Blocks final release build."}
    </p>
  </div>
);

/* =========================================================
   SCREEN 1 — Dashboard
========================================================= */
function Dashboard({ db, setScreen, releaseExam, openMarking, showInPeople }) {
  const { exam } = db;
  const accepted = db.people.filter((p) => p.role === "Trainee" && p.status === "Accepted").length;
  const trainees = db.people.filter((p) => p.role === "Trainee").length;
  const actorsConf = db.people.filter((p) => p.role === "Actor" && p.status === "Confirmed").length;
  const actors = db.people.filter((p) => p.role === "Actor").length;
  const marked = db.recordings.filter((r) => r.status === "Marked").length;
  const flagged = db.recordings.filter((r) => r.status === "Discrepancy").length;

  const pipeline = [
    { label: "Setup", done: true },
    { label: "Invitations", done: true },
    { label: "Live session", done: true },
    { label: "Marking", active: true },
    { label: "Release", done: false },
  ];

  return (
    <div>
      <div style={{ padding: 20, background: T.accentSoft }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <p style={{ margin: 0, fontSize: 19, fontWeight: 600, color: T.accent }}>{exam.name} — {exam.date}</p>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: T.accent }}>{exam.start}–17:00 · {exam.blocks} · 3 cases per trainee</p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Btn small onClick={() => setScreen("settings")}>Exam settings ↗</Btn>
            <Btn small onClick={() => setScreen("people")}>Manage people ↗</Btn>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, padding: "16px 20px" }}>
        <Stat label="Trainees" value={accepted} sub={`/ ${trainees} accepted`}
          action={{ icon: "\u2197", title: "Show in People", onClick: () => showInPeople("Trainee") }} />
        <Stat label="Actors confirmed" value={actorsConf} sub={`/ ${actors}`}
          action={{ icon: "\u2197", title: "Show in People", onClick: () => showInPeople("Actor") }} />
        <Stat label="Marking progress" value={marked} sub={`/ ${db.recordings.length} marked`}
          action={{ icon: "\u2197", title: "Show in People", onClick: () => showInPeople("Marker") }} />
        <Stat label="Flagged for review" value={flagged} tone="warning" />
      </div>

      <div style={{ padding: "0 20px 8px" }}>
        <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Exam pipeline</p>
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {pipeline.map((s, i) => (
            <React.Fragment key={s.label}>
              <Pill tone={s.done ? "success" : s.active ? "accent" : "muted"}>
                {s.done ? "✓ " : s.active ? "◷ " : ""}{s.label}
              </Pill>
              {i < pipeline.length - 1 && <span style={{ color: T.muted, fontSize: 14 }}>›</span>}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div style={{ padding: "12px 20px 20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "8px 0" }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: T.ink2 }}>Recordings and marking</p>
          <div style={{ display: "flex", gap: 8 }}>
            <Btn small onClick={() => setScreen("stations")}>Stations ↗</Btn>
          </div>
        </div>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr style={{ color: T.ink2, fontSize: 12 }}>
              <th style={thStyle}>Trainee</th>
              <th style={thStyle}>Case</th>
              <th style={thStyle}>Recording</th>
              <th style={thStyle}>Marker</th>
              <th style={thStyle}>Status</th>
            </tr>
          </thead>
          <tbody>
            {db.recordings.map((r) => (
              <tr key={r.id} style={{ borderTop: `0.5px solid ${T.line}` }}>
                <td style={tdStyle}>{r.trainee}</td>
                <td style={{ ...tdStyle, color: T.ink2 }}>{r.case}</td>
                <td style={tdStyle}>
                  <button onClick={() => openMarking(r)} title="Open in marking workspace"
                    style={{ background: "none", border: "none", cursor: "pointer", color: T.accent, fontSize: 13, padding: 0 }}>
                    ▶ ▤
                  </button>{" "}
                  <span style={{ color: T.ink2, fontSize: 12 }}>{r.length}</span>
                </td>
                <td style={{ ...tdStyle, color: r.marker ? T.ink2 : T.muted }}>
                  {r.marker || "Unassigned"}{r.ai && r.marker ? " · AI" : ""}
                </td>
                <td style={tdStyle}>
                  {r.status === "Unassigned"
                    ? <Btn small onClick={() => setScreen("people")}>Send to marker ↗</Btn>
                    : <span onClick={() => openMarking(r)} style={{ cursor: "pointer" }} title="Open in marking workspace">
                        <Pill tone={r.status === "Marked" ? "success" : r.status === "Discrepancy" ? "warning" : "accent"}>{r.status} ↗</Pill>
                      </span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <ReleaseModelNote signedOff={exam.releaseSignedOff} />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 14, paddingTop: 12, borderTop: `0.5px solid ${T.line}`, flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 8 }}>
            <Btn small onClick={() => setScreen("trainee-results")}>Preview trainee view ↗</Btn>
            <Btn small onClick={() => setScreen("supervisor-view")}>Preview supervisor view ↗</Btn>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Btn onClick={() => setScreen("people")}>+ Invite people</Btn>
            <Btn primary onClick={releaseExam}>
              {exam.released ? "✓ Released to trainees" : "Release to trainees ↗"}
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   SCREEN 2 — Exam settings
========================================================= */
function Settings({ db, update }) {
  const { exam } = db;
  const field = (label, node, hint) => (
    <div>
      <label style={{ fontSize: 12, color: T.ink2, display: "block", marginBottom: 4 }}>{label}</label>
      {node}
      {hint && <p style={{ margin: "4px 0 0", fontSize: 12, color: T.muted }}>{hint}</p>}
    </div>
  );
  const input = (val, key) => (
    <input value={val} onChange={(e) => update({ [key]: e.target.value })}
      style={{ width: "100%", padding: "7px 10px", fontSize: 13, borderRadius: T.radiusSm, border: `0.5px solid ${T.line}`, fontFamily: T.font, boxSizing: "border-box" }} />
  );

  return (
    <div style={{ padding: 20, display: "grid", gap: 20 }}>
      <SectionHead>Exam details</SectionHead>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
        {field("Exam name", input(exam.name, "name"))}
        {field("Date", input(exam.date, "date"))}
        {field("Start time", input(exam.start, "start"))}
        {field("Consultation length", input(exam.consultLength, "consultLength"))}
      </div>

      <div style={{ borderTop: `0.5px solid ${T.line}`, paddingTop: 16 }}>
        <SectionHead>Release format</SectionHead>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12, marginTop: 10 }}>
          {[
            { k: "video", t: "Video and transcript", d: "Trainees see the full recording with the transcript alongside." },
            { k: "transcript", t: "Transcript only", d: "Trainees see the transcript. Video stays with the organisation." },
          ].map((o) => (
            <div key={o.k} onClick={() => update({ releaseFormat: o.k })} style={{
              cursor: "pointer",
              border: exam.releaseFormat === o.k ? `2px solid ${T.accent}` : `0.5px solid ${T.line}`,
              borderRadius: T.radiusSm, padding: "12px 14px",
            }}>
              <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{o.t}</p>
              <p style={{ margin: "4px 0 0", fontSize: 12, color: T.ink2 }}>{o.d}</p>
            </div>
          ))}
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 12, color: T.muted }}>Applies to what trainees see after release. Markers always see the video.</p>
      </div>

      <div style={{ borderTop: `0.5px solid ${T.line}`, paddingTop: 16 }}>
        <SectionHead>Marking</SectionHead>
        <div style={{ display: "grid", gap: 12, marginTop: 6 }}>
          <ToggleRow
            label="AI reviewer"
            desc="AI marks each transcript against the same form as human markers. Advisory only — discrepancies are flagged for you."
            on={exam.aiReviewer}
            onToggle={() => update({ aiReviewer: !exam.aiReviewer })}
          />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div>
              <p style={{ margin: 0, fontSize: 14 }}>Scoring method</p>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: T.ink2 }}>Used when a case has multiple markers.</p>
            </div>
            <select value={exam.scoring} onChange={(e) => update({ scoring: e.target.value })}
              style={{ width: 200, padding: "7px 10px", fontSize: 13, borderRadius: T.radiusSm, border: `0.5px solid ${T.line}`, fontFamily: T.font }}>
              <option value="average">Average of markers</option>
              <option value="single">Single marker score</option>
            </select>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div>
              <p style={{ margin: 0, fontSize: 14 }}>Marking deadline</p>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: T.ink2 }}>Reminders at 2 weeks, 1 week, and 3 days remaining.</p>
            </div>
            <div style={{ width: 200 }}>{input(exam.deadline, "deadline")}</div>
          </div>
          <ToggleRow
            label="Review lock"
            desc="Locking prevents markers submitting or changing marks until unlocked."
            on={exam.locked}
            onToggle={() => update({ locked: !exam.locked })}
            onLabel="Locked" offLabel="Unlocked"
          />
        </div>
      </div>

      <div style={{ borderTop: `0.5px solid ${T.line}`, paddingTop: 16 }}>
        <SectionHead>Release model</SectionHead>
        <ReleaseModelNote signedOff={exam.releaseSignedOff} />
        <div style={{ marginTop: 10 }}>
          <Btn small onClick={() => update({ releaseSignedOff: !exam.releaseSignedOff })}>
            {exam.releaseSignedOff ? "Revert to pending" : "Mark as signed off (demo)"}
          </Btn>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, borderTop: `0.5px solid ${T.line}`, paddingTop: 16 }}>
        <Btn>Cancel</Btn>
        <Btn primary>Save settings</Btn>
      </div>
    </div>
  );
}

const SectionHead = ({ children }) => (
  <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: T.ink2 }}>{children}</p>
);

const ToggleRow = ({ label, desc, on, onToggle, onLabel = "On", offLabel = "Off" }) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
    <div style={{ flex: 1, minWidth: 200 }}>
      <p style={{ margin: 0, fontSize: 14 }}>{label}</p>
      <p style={{ margin: "2px 0 0", fontSize: 12, color: T.ink2 }}>{desc}</p>
    </div>
    <button onClick={onToggle} style={{
      cursor: "pointer", fontFamily: T.font, fontSize: 12, padding: "4px 12px", borderRadius: 99, border: "none",
      background: on ? T.successBg : T.surface2, color: on ? T.success : T.ink2,
    }}>{on ? onLabel : offLabel}</button>
  </div>
);

/* =========================================================
   SCREEN 3 — People / invite + roles
========================================================= */
const ROLES = ["Trainee", "Actor", "Marker", "Supervisor"];

function People({ db, addPerson, initialFilter }) {
  const [filter, setFilter] = useState((initialFilter && initialFilter.role) || "All");
  useEffect(() => {
    if (initialFilter && initialFilter.role) setFilter(initialFilter.role);
  }, [initialFilter && initialFilter.nonce]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Trainee");

  const counts = useMemo(() => {
    const c = { All: db.people.length };
    ROLES.forEach((r) => { c[r] = db.people.filter((p) => p.role === r).length; });
    return c;
  }, [db.people]);

  const rows = db.people.filter((p) => filter === "All" || p.role === filter);
  const pending = (role) => db.people.filter((p) => p.role === role && p.status !== "Accepted" && p.status !== "Confirmed");
  const bulkRole = (filter === "Trainee" || filter === "Actor" || filter === "Marker") ? filter : null;
  const bulkTargets = bulkRole ? pending(bulkRole) : [];

  const submit = () => {
    if (!email.trim()) return;
    addPerson(email.trim(), role);
    setEmail("");
  };

  const roleTone = { Trainee: "accent", Actor: "success", Marker: "pro", Supervisor: "muted" };

  return (
    <div>
      <div style={{ padding: "16px 20px", borderBottom: `0.5px solid ${T.line}`, background: T.surface }}>
        <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Add people</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@nhs.net"
            onKeyDown={(e) => e.key === "Enter" && submit()}
            style={{ flex: 1, minWidth: 220, padding: "7px 10px", fontSize: 13, borderRadius: T.radiusSm, border: `0.5px solid ${T.line}`, fontFamily: T.font }} />
          <select value={role} onChange={(e) => setRole(e.target.value)}
            style={{ width: 130, padding: "7px 10px", fontSize: 13, borderRadius: T.radiusSm, border: `0.5px solid ${T.line}`, fontFamily: T.font }}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          <Btn primary onClick={submit}>Send invite</Btn>
          <Btn>Upload CSV</Btn>
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 12, color: T.muted }}>
          Trainees and markers get an account invite with a unique sign-up code. Actors get case PDFs plus a lobby code — no account needed.
        </p>
      </div>

      <div style={{ display: "flex", gap: 6, padding: "12px 20px 0", flexWrap: "wrap" }}>
        {["All", ...ROLES].map((r) => (
          <button key={r} onClick={() => setFilter(r)} style={{
            cursor: "pointer", fontFamily: T.font, fontSize: 12, padding: "4px 12px", borderRadius: 99,
            border: filter === r ? "none" : `0.5px solid ${T.line}`,
            background: filter === r ? T.accentSoft : "transparent",
            color: filter === r ? T.accent : T.ink2,
          }}>{r} ({counts[r] || 0})</button>
        ))}
      </div>

      <div style={{ padding: "8px 20px 20px" }}>
        <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr style={{ color: T.ink2, fontSize: 12 }}>
              <th style={{ ...thStyle, width: "26%" }}>Person</th>
              <th style={{ ...thStyle, width: "13%" }}>Role</th>
              <th style={{ ...thStyle, width: "22%" }}>Allocation</th>
              <th style={{ ...thStyle, width: "20%" }}>Access</th>
              <th style={thStyle}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span>Status</span>
                  {bulkRole && bulkTargets.length > 0 && (
                    <button
                      onClick={() => { const n = sendBulkReminder(db.people, EXAM_META, bulkRole); if (n) alert("Opening a reminder to " + n + " " + bulkRole.toLowerCase() + (n === 1 ? "" : "s") + " who haven't responded. (In the live build this sends individually-personalised emails with each person's code.)"); }}
                      title={"Send reminder to all " + bulkTargets.length + " non-responders" + (REMINDER_CADENCE[bulkRole] ? " · suggested " + REMINDER_CADENCE[bulkRole].label : "")}
                      style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", fontFamily: T.font, fontSize: 11, fontWeight: 500, padding: "3px 9px", borderRadius: 99, border: "0.5px solid " + T.line, background: T.surface, color: T.accent }}>
                      <span aria-hidden="true">✉</span> Remind all ({bulkTargets.length})
                    </button>
                  )}
                  {bulkRole && bulkTargets.length === 0 && (
                    <span style={{ fontWeight: 400, fontSize: 11, color: T.success }}>All responded ✓</span>
                  )}
                  {filter === "All" && (
                    <span style={{ fontWeight: 400, fontSize: 11, color: T.muted, fontStyle: "italic", textAlign: "right", lineHeight: 1.4 }}>
                      To send bulk reminders, filter by role using the buttons above.
                    </span>
                  )}
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} style={{ borderTop: `0.5px solid ${T.line}` }}>
                <td style={tdStyle}>
                  {p.name}<br />
                  <span style={{ fontSize: 12, color: T.muted }}>{p.email}</span>
                </td>
                <td style={tdStyle}><Pill tone={roleTone[p.role]}>{p.role}</Pill></td>
                <td style={{ ...tdStyle, color: p.alloc ? T.ink2 : T.muted }}>{p.alloc || "—"}</td>
                <td style={tdStyle}>
                  <span style={{ fontFamily: T.mono, fontSize: 12 }}>{p.code}</span>
                  {p.codeNote && <span style={{ fontSize: 11, color: T.muted }}> {p.codeNote}</span>}
                </td>
                <td style={tdStyle}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Pill tone={p.status === "Accepted" || p.status === "Confirmed" ? "success" : "warning"}>{p.status}</Pill>
                    {p.status !== "Accepted" && p.status !== "Confirmed" && REMINDER_TEMPLATES[p.role] && (
                      <button
                        onClick={() => sendReminder(p, EXAM_META)}
                        title="Send reminder"
                        aria-label={"Send reminder to " + p.name}
                        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 26, height: 26, cursor: "pointer", borderRadius: T.radiusSm, border: "0.5px solid " + T.line, background: T.surface, color: T.accent, fontSize: 13 }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = T.accentSoft)}
                        onMouseLeave={(e) => (e.currentTarget.style.background = T.surface)}>
                        <span aria-hidden="true">✉</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {filter === "All" && (
              <tr style={{ borderTop: `0.5px solid ${T.line}`, background: T.surface2 }}>
                <td style={{ ...tdStyle, color: T.muted }}>Supervisors (ES/CS)</td>
                <td style={tdStyle}><Pill tone="muted">Supervisor</Pill></td>
                <td style={{ ...tdStyle, color: T.muted }} colSpan={2}>Not invited here — each trainee shares after release</td>
                <td style={tdStyle}><Pill tone="warning">Pending sign-off</Pill></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* =========================================================
   SCREEN 4 — Stations and rotation
========================================================= */
function Stations({ db }) {
  const rotation = [
    { t: "A. Khan", slots: [1, 2, 3] },
    { t: "S. O'Brien", slots: [2, 3, 1] },
    { t: "J. Mensah", slots: [3, 1, 2] },
    { t: "D. Lam", slots: [4, 5, 5] }, // deliberate conflict
  ];
  const slotTimes = ["13:45", "14:05", "14:25"];

  return (
    <div style={{ padding: 20 }}>
      <SectionHead>Stations — room, case, actor</SectionHead>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10, marginTop: 10 }}>
        {db.stations.map((s) => {
          const missing = !s.actor;
          return (
            <div key={s.room} style={{
              border: missing ? `0.5px solid #e3b4ae` : `0.5px solid ${T.line}`,
              background: missing ? T.dangerBg : T.surface,
              borderRadius: T.radiusSm, padding: "10px 12px",
            }}>
              <p style={{ margin: 0, fontSize: 12, color: missing ? T.danger : T.muted }}>Room {s.room}</p>
              <p style={{ margin: "2px 0 0", fontSize: 13, fontWeight: 600, color: missing ? T.danger : T.ink }}>{s.case}</p>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: missing ? T.danger : T.ink2 }}>
                {missing ? "⚠ No actor assigned" : `◦ ${s.actor}`}
              </p>
            </div>
          );
        })}
      </div>
      <p style={{ margin: "8px 0 0", fontSize: 12, color: T.muted }}>Each actor stays in their room for the full block; their case runs 3 times.</p>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "20px 0 8px" }}>
        <SectionHead>Rotation — Block 1</SectionHead>
        <Btn small>⁘ Auto-generate</Btn>
      </div>
      <table style={{ width: "100%", fontSize: 13, borderCollapse: "collapse", tableLayout: "fixed" }}>
        <thead>
          <tr style={{ color: T.ink2, fontSize: 12 }}>
            <th style={{ ...thStyle, width: "28%" }}>Trainee</th>
            {slotTimes.map((st, i) => <th key={i} style={thStyle}>Slot {i + 1} · {st}</th>)}
          </tr>
        </thead>
        <tbody>
          {rotation.map((r) => {
            const dup = new Set();
            const seen = new Set();
            r.slots.forEach((rm) => { if (seen.has(rm)) dup.add(rm); seen.add(rm); });
            return (
              <tr key={r.t} style={{ borderTop: `0.5px solid ${T.line}` }}>
                <td style={tdStyle}>{r.t}</td>
                {r.slots.map((rm, i) => {
                  const isDup = dup.has(rm) && r.slots.indexOf(rm) !== i;
                  return (
                    <td key={i} style={{ ...tdStyle, color: isDup ? T.danger : T.ink2, fontWeight: isDup ? 600 : 400 }}>
                      Room {rm}{isDup ? " ⚠" : ""}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>

      <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: T.radiusSm, background: T.dangerBg }}>
        <p style={{ margin: 0, fontSize: 12, color: T.danger }}>
          ⚠ 1 conflict: D. Lam is scheduled for Room 5 twice. Room 6 has no actor and cannot be used until assigned.
        </p>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 12, borderTop: `0.5px solid ${T.line}`, flexWrap: "wrap", gap: 8 }}>
        <p style={{ margin: 0, fontSize: 12, color: T.muted }}>Slots: 3 min reading + 12 min consultation + 5 min changeover = 20 min each</p>
        <div style={{ display: "flex", gap: 8 }}>
          <Btn>Print running order</Btn>
          <Btn primary>Save rotation</Btn>
        </div>
      </div>

      <RoomPlaceholder />
    </div>
  );
}

/* Deferred: the live video room (Twilio/Daily) is out of scope for this build */
const RoomPlaceholder = () => (
  <div style={{ marginTop: 20, padding: 16, border: `1px dashed ${T.line}`, borderRadius: T.radiusSm, background: T.surface2 }}>
    <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: T.ink2 }}>Live consultation room — deferred</p>
    <p style={{ margin: "6px 0 0", fontSize: 12, color: T.muted, lineHeight: 1.6 }}>
      The in-room video experience (trainee ↔ actor call, recording, transcription) is built on Twilio/Daily and
      is not part of this admin-first prototype. The room chrome — countdown, brief panel, recording badge, auto-routing —
      wraps a stubbed video panel when built, so it can be developed against a mock before the video SDK is wired in.
    </p>
  </div>
);

/* ---------------------------------------------------------
   shared cell styles
--------------------------------------------------------- */
const thStyle = { textAlign: "left", padding: "6px 8px", fontWeight: 500 };
const tdStyle = { padding: "8px", verticalAlign: "top" };

/* =========================================================
   Root
========================================================= */

/* =========================================================
   MARKING WORKSPACE  (folded in from the marking-form build)
   RCGP SCA schema · synced transcript · mock playback
========================================================= */

const DOMAIN_GRADES = [
  { code: "CP", label: "Clear pass", desc: "Demonstrated above the standard of a newly qualified, independent GP.", tone: "success" },
  { code: "P", label: "Pass", desc: "Sufficiently demonstrated at the standard of a newly qualified, independent GP.", tone: "success" },
  { code: "F", label: "Fail", desc: "Insufficiently demonstrated at the standard of a newly qualified, independent GP.", tone: "warning" },
  { code: "CF", label: "Clear fail", desc: "Clearly demonstrated below the standard of a newly qualified, independent GP.", tone: "danger" },
];
const GLOBAL_GRADES = [
  { code: "Pass", desc: "Meets the standard for an independent newly qualified GP who is fit to consult. Any omissions/errors are minor.", tone: "success" },
  { code: "Bare Pass", desc: "A just-passing candidate. Omissions or errors made, but enough to demonstrate fitness to consult.", tone: "success" },
  { code: "Bare Fail", desc: "A just-failing candidate. Some evidence, but insufficient for fitness to consult.", tone: "warning" },
  { code: "Fail", desc: "Does not meet the standard. Minimal evidence and/or patient put at risk of harm.", tone: "danger" },
];
const DOMAINS = [
  { id: "dgd", code: "DG&D", name: "Data gathering and diagnosis",
    standard: "Systematically gathers and organises relevant, targeted information; adopts a structured approach to problem-solving, generating an appropriate differential or reasoning from first principles.",
    aide: ["Targeted questioning ensuring patient safety", "Uses existing information and wider context", "Establishes presence or absence of red flags", "Elicits psychological and social information", "Structured, evidence-based reasoning", "Revises hypotheses with new information"] },
  { id: "cmc", code: "CM&C", name: "Clinical management and medical complexity",
    standard: "Formulates safe, appropriate management with effective prioritisation and continuity; commits to optimum care while managing complexity and uncertainty.",
    aide: ["Considers 'wait and see' where appropriate", "Encourages self-care and lifestyle change", "Applies guidelines; safe prescribing", "Refers appropriately, mindful of resources", "Safe follow-up and continuity", "Manages multi-morbidity and risk", "Responds to safeguarding concerns"] },
  { id: "rto", code: "RTO", name: "Relating to others",
    standard: "Demonstrates ethical awareness and person-centred communication; uses flexible approaches to reach a shared understanding with the patient.",
    aide: ["Explores agenda, health beliefs, preferences", "Active listening; responds to cues", "Understandable, tailored language", "Negotiates a clear, mutual plan", "Checks patient understanding", "Empathic; recognises impact on patient/family", "Respects autonomy and consent"] },
];

const TRANSCRIPT = [
  { t: 4, who: "GP", text: "Hello, come in — you're Mr Doyle? I'm Dr Khan. What's brought you in today?" },
  { t: 12, who: "PT", text: "Morning. Yeah, it's this chest pain. Came on yesterday, on and off." },
  { t: 22, who: "GP", text: "I'm sorry to hear that. Can you tell me a bit more — where exactly, and what does it feel like?" },
  { t: 34, who: "PT", text: "Middle of my chest, sort of tight. Comes when I'm doing stuff round the house." },
  { t: 48, who: "GP", text: "Does it go anywhere — your arm, your jaw? Any breathlessness or sweating with it?" },
  { t: 61, who: "PT", text: "Not really. Maybe a bit short of breath. It settles if I sit down." },
  { t: 78, who: "GP", text: "Okay. Before we go on — what's worrying you most about it? What did you think it might be?" },
  { t: 92, who: "PT", text: "Honestly? My dad had a heart attack at 58. I'm 55. That's why I'm here." },
  { t: 104, who: "GP", text: "That makes complete sense, and I'm glad you came in. Let's take that seriously." },
  { t: 121, who: "GP", text: "Do you smoke, and do you know your blood pressure or cholesterol?" },
  { t: 133, who: "PT", text: "Gave up smoking two years ago. BP was borderline last time, they said." },
  { t: 152, who: "GP", text: "Right. I think the safest thing is we get an ECG today and some bloods." },
  { t: 168, who: "PT", text: "Is it my heart then? Should I be worried?" },
  { t: 179, who: "GP", text: "It might be related to your heart, and that's exactly why we check properly rather than guess." },
  { t: 200, who: "GP", text: "If the pain comes back and doesn't settle, or you feel very unwell, that's a 999 situation." },
  { t: 214, who: "PT", text: "Okay. And in the meantime?" },
  { t: 223, who: "GP", text: "I'll arrange the ECG now and we'll speak once the bloods are back. Does that sound alright?" },
];
const DURATION = 244;

const fmt = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function useMockClock(duration) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(null);
  const last = useRef(null);
  useEffect(() => {
    if (!playing) { last.current = null; return; }
    const tick = (ts) => {
      if (last.current != null) {
        setTime((t) => {
          const nt = t + (ts - last.current) / 1000;
          if (nt >= duration) { setPlaying(false); return duration; }
          return nt;
        });
      }
      last.current = ts;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, duration]);
  return { time, playing, setPlaying, seek: (t) => setTime(Math.max(0, Math.min(duration, t))) };
}

function VideoPanel({ clock, flags, onFlag, transcriptActive }) {
  const { time, playing, setPlaying, seek } = clock;
  const pct = (time / DURATION) * 100;
  const barRef = useRef(null);
  const scrub = (e) => {
    const rect = barRef.current.getBoundingClientRect();
    seek(((e.clientX - rect.left) / rect.width) * DURATION);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ position: "relative", background: "#26313f", borderRadius: T.radius, minHeight: 210, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <button onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play"} style={{ width: 54, height: 54, borderRadius: "50%", border: "none", cursor: "pointer", background: "rgba(255,255,255,.15)", color: "#fff", fontSize: 20 }}>
          {playing ? "❚❚" : "▶"}
        </button>
        <span style={{ position: "absolute", top: 10, left: 12, fontSize: 12, color: "#fff", opacity: 0.85 }}>Consultation · {fmt(DURATION)}</span>
        {transcriptActive && (
          <div style={{ position: "absolute", bottom: 10, left: 12, right: 12, textAlign: "center" }}>
            <span style={{ fontSize: 12, color: "#fff", background: "rgba(0,0,0,.45)", padding: "3px 8px", borderRadius: 6, lineHeight: 1.5 }}>
              {transcriptActive.who === "GP" ? "Dr Khan" : "Patient"}: {transcriptActive.text}
            </span>
          </div>
        )}
      </div>
      <div>
        <div ref={barRef} onClick={scrub} style={{ position: "relative", height: 8, background: "#e3e7ee", borderRadius: 99, cursor: "pointer" }}>
          <div style={{ width: pct + "%", height: 8, background: T.accent, borderRadius: 99 }} />
          <div style={{ position: "absolute", left: pct + "%", top: "50%", transform: "translate(-50%,-50%)", width: 14, height: 14, borderRadius: "50%", background: "#fff", border: "2px solid " + T.accent, pointerEvents: "none" }} />
          {flags.map((f, i) => (
            <span key={i} title={f.note} style={{ position: "absolute", left: (f.t / DURATION) * 100 + "%", top: -3, width: 3, height: 14, background: T.warning, borderRadius: 2 }} />
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: T.muted, marginTop: 6 }}>
          <span style={{ fontFamily: T.mono }}>{fmt(time)}</span>
          <Btn small onClick={onFlag}>⚑ Flag this moment</Btn>
          <span style={{ fontFamily: T.mono }}>{fmt(DURATION)}</span>
        </div>
      </div>
    </div>
  );
}

function TranscriptPanel({ clock, activeIdx, onCite }) {
  const { seek, setPlaying } = clock;
  const [query, setQuery] = useState("");
  const scrollRef = useRef(null);
  const activeRef = useRef(null);
  useEffect(() => {
    if (activeRef.current && scrollRef.current) {
      const c = scrollRef.current, el = activeRef.current;
      const top = el.offsetTop - c.offsetTop;
      if (top < c.scrollTop || top > c.scrollTop + c.clientHeight - 60) {
        c.scrollTo({ top: top - c.clientHeight / 2 + 20, behavior: "smooth" });
      }
    }
  }, [activeIdx]);
  const q = query.trim().toLowerCase();
  return (
    <div style={{ border: "0.5px solid " + T.line, borderRadius: T.radius, display: "flex", flexDirection: "column", minHeight: 300, maxHeight: 460, overflow: "hidden" }}>
      <div style={{ padding: "10px 12px", borderBottom: "0.5px solid " + T.line, display: "flex", alignItems: "center", gap: 8, background: T.surface }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: T.ink2 }}>Transcript</span>
        <span style={{ fontSize: 11, color: T.muted }}>click a line to jump</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search…" style={{ marginLeft: "auto", width: 120, padding: "4px 8px", fontSize: 12, borderRadius: T.radiusSm, border: "0.5px solid " + T.line, fontFamily: T.font }} />
      </div>
      <div ref={scrollRef} style={{ overflowY: "auto", padding: "6px 4px" }}>
        {TRANSCRIPT.map((line, i) => {
          const active = i === activeIdx;
          const dim = q && !line.text.toLowerCase().includes(q);
          return (
            <div key={i} ref={active ? activeRef : null} onClick={() => seek(line.t)}
              style={{ display: "flex", gap: 10, padding: "7px 10px", margin: "2px 6px", borderRadius: T.radiusSm, cursor: "pointer", background: active ? T.accentSoft : "transparent", opacity: dim ? 0.4 : 1, borderLeft: active ? "3px solid " + T.accent : "3px solid transparent" }}
              onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = T.surface2; }}
              onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = "transparent"; }}>
              <button onClick={(e) => { e.stopPropagation(); seek(line.t); setPlaying(true); }}
                style={{ fontFamily: T.mono, fontSize: 11, color: active ? T.accent : T.muted, background: "none", border: "none", cursor: "pointer", flexShrink: 0, paddingTop: 2, fontWeight: active ? 700 : 400 }}>
                {fmt(line.t)}
              </button>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: line.who === "GP" ? T.accent : T.ink2 }}>{line.who === "GP" ? "Dr Khan" : "Patient"}</span>
                <p style={{ margin: "1px 0 0", fontSize: 13, color: T.ink, lineHeight: 1.5 }}>{line.text}</p>
              </div>
              <button onClick={(e) => { e.stopPropagation(); onCite(line.t); }} title="Cite this moment in your justification"
                style={{ opacity: active ? 1 : 0.5, background: "none", border: "none", cursor: "pointer", color: T.accent, fontSize: 13, flexShrink: 0 }}>❝</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DomainBlock({ domain, mark, setMark, registerFocus }) {
  const [showAide, setShowAide] = useState(false);
  const [checked, setChecked] = useState({});
  const gradeObj = DOMAIN_GRADES.find((x) => x.code === mark.grade);
  const taRef = useRef(null);
  return (
    <div style={{ border: "0.5px solid " + T.line, borderRadius: T.radius, padding: "14px 16px", marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Pill tone="muted">{domain.code}</Pill>
        <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{domain.name}</p>
      </div>
      <p style={{ margin: "6px 0 0", fontSize: 12, color: T.ink2, lineHeight: 1.5 }}>{domain.standard}</p>
      <div style={{ marginTop: 12 }}>
        <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 600, color: T.ink2 }}>Grade against the standard</p>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {DOMAIN_GRADES.map((g) => {
            const active = mark.grade === g.code;
            const tc = { success: T.success, warning: T.warning, danger: T.danger }[g.tone];
            const bg = { success: T.successBg, warning: T.warningBg, danger: T.dangerBg }[g.tone];
            return (
              <button key={g.code} onClick={() => setMark({ ...mark, grade: g.code })} title={g.desc}
                style={{ cursor: "pointer", fontFamily: T.font, fontSize: 12, padding: "5px 14px", borderRadius: T.radiusSm, minWidth: 44, fontWeight: active ? 700 : 400, border: active ? "1.5px solid " + tc : "0.5px solid " + T.line, background: active ? bg : T.surface, color: active ? tc : T.ink2 }}>
                {g.code}
              </button>
            );
          })}
        </div>
        {gradeObj && <p style={{ margin: "6px 0 0", fontSize: 12, color: T.ink2, fontStyle: "italic" }}>{gradeObj.desc}</p>}
      </div>
      <div style={{ marginTop: 12 }}>
        <button onClick={() => setShowAide((s) => !s)} style={{ background: "none", border: "none", cursor: "pointer", fontFamily: T.font, fontSize: 12, color: T.accent, padding: 0 }}>
          {showAide ? "▾" : "▸"} Capability aide-memoire ({domain.aide.length})
        </button>
        {showAide && (
          <div style={{ marginTop: 8, padding: "10px 12px", background: T.surface2, borderRadius: T.radiusSm }}>
            <p style={{ margin: "0 0 6px", fontSize: 11, color: T.muted }}>Guides judgement — not a checklist. No need to demonstrate every capability in a given case.</p>
            {domain.aide.map((a, i) => (
              <label key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12, color: T.ink2, padding: "3px 0", cursor: "pointer" }}>
                <input type="checkbox" checked={!!checked[i]} onChange={() => setChecked((c) => ({ ...c, [i]: !c[i] }))} style={{ marginTop: 2 }} />
                <span>{a}</span>
              </label>
            ))}
          </div>
        )}
      </div>
      <div style={{ marginTop: 12 }}>
        <label style={{ fontSize: 12, fontWeight: 600, color: T.ink2, display: "block", marginBottom: 4 }}>Justification</label>
        <textarea ref={taRef} value={mark.note}
          onFocus={() => registerFocus({ id: domain.id })}
          onChange={(e) => setMark({ ...mark, note: e.target.value })}
          placeholder={"Why this grade for " + domain.code + "? Use ❝ on a transcript line to cite a moment."}
          style={{ width: "100%", minHeight: 52, fontSize: 13, padding: "8px 10px", borderRadius: T.radiusSm, border: "0.5px solid " + T.line, fontFamily: T.font, boxSizing: "border-box", resize: "vertical" }} />
      </div>
    </div>
  );
}

function MarkingWorkspace({ recording, onBack }) {
  const clock = useMockClock(DURATION);
  const [marks, setMarks] = useState({
    dgd: { grade: "P", note: "Systematic history, ICE explored well (father's MI surfaced naturally). Red-flag screen for radiation/associated symptoms a little thin." },
    cmc: { grade: "F", note: "ECG + bloods appropriate, but safety-netting was brief." },
    rto: { grade: "CP", note: "" },
  });
  const [global, setGlobal] = useState("Bare Pass");
  const [flags, setFlags] = useState([
    { t: 78, note: "Good ICE — asked what's worrying you most" },
    { t: 179, note: "Safety-netting starts but stays vague" },
  ]);
  const [emitted, setEmitted] = useState(null);
  const focusRef = useRef({ id: "dgd" });

  const setMark = (id, m) => setMarks((prev) => ({ ...prev, [id]: m }));

  let activeIdx = -1;
  for (let i = 0; i < TRANSCRIPT.length; i++) if (TRANSCRIPT[i].t <= clock.time) activeIdx = i;

  const addFlag = () => setFlags((f) => [...f, { t: Math.round(clock.time), note: "Flag at " + fmt(clock.time) }].sort((a, b) => a.t - b.t));

  const cite = (t) => {
    const id = focusRef.current && focusRef.current.id ? focusRef.current.id : "dgd";
    setMarks((prev) => {
      const cur = prev[id].note || "";
      const stamp = "[" + fmt(t) + "]";
      return { ...prev, [id]: { ...prev[id], note: cur ? cur + " " + stamp : stamp } };
    });
  };

  const complete = DOMAINS.every((d) => marks[d.id].grade) && global;
  const emitMark = () => setEmitted({
    recordingId: "r1", case: "Case 1 · Chest pain", trainee: "A. Khan", markerId: "p8", source: "human",
    domains: DOMAINS.map((d) => ({ domain: d.code, grade: marks[d.id].grade, note: marks[d.id].note })),
    globalGrade: global,
    flags: flags.map((f) => ({ t: f.t, note: f.note })),
    submittedAt: new Date().toISOString(),
  });

  const GRADE_BG = { success: T.successBg, warning: T.warningBg, danger: T.dangerBg };
  const GRADE_TC = { success: T.success, warning: T.warning, danger: T.danger };

  const rec = recording || { trainee: "A. Khan", case: "Case 1", caseTitle: "Chest pain", marker: "Dr E. Patel" };
  const caseLabel = (rec.case || "Case 1") + (rec.caseTitle ? " · " + rec.caseTitle : " · Chest pain");
  return (
    <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", background: T.surface, borderBottom: "0.5px solid " + T.line }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Btn small onClick={onBack}>← Back to recordings</Btn>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Marking</span>
            <span style={{ fontSize: 12, color: T.ink2 }}>{caseLabel} — {rec.trainee}</span>
          </div>
          <Pill tone="muted">Marker · {rec.marker || "Dr E. Patel"}</Pill>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.05fr) minmax(0,1.15fr)", gap: 12, padding: "16px 20px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <VideoPanel clock={clock} flags={flags} onFlag={addFlag} transcriptActive={TRANSCRIPT[activeIdx]} />
            <TranscriptPanel clock={clock} activeIdx={activeIdx} onCite={cite} />
            <div style={{ border: "0.5px solid " + T.line, borderRadius: T.radiusSm, padding: "8px 12px", background: T.surface2 }}>
              <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 600, color: T.ink2 }}>Actor feedback (M. Osei)</p>
              <p style={{ margin: 0, fontSize: 12, color: T.ink2 }}>"Felt listened to at the start. The pace picked up once we got to the plan — I wasn't sure what to do if the pain came back."</p>
            </div>
          </div>

          <div>
            {DOMAINS.map((d) => (
              <DomainBlock key={d.id} domain={d} mark={marks[d.id]} setMark={(m) => setMark(d.id, m)} registerFocus={(f) => (focusRef.current = f)} />
            ))}

            <div style={{ border: "1px solid " + T.accentSoft, background: T.accentSoft, borderRadius: T.radius, padding: "14px 16px" }}>
              <p style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600, color: T.accent }}>Global judgement — general performance</p>
              <p style={{ margin: "0 0 10px", fontSize: 12, color: T.accent, lineHeight: 1.5 }}>
                Overall fitness-to-consult judgement for this case. Carried forward to set the case pass mark by borderline regression — separate from the domain grades.
              </p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {GLOBAL_GRADES.map((g) => {
                  const active = global === g.code;
                  return (
                    <button key={g.code} onClick={() => setGlobal(g.code)} title={g.desc}
                      style={{ cursor: "pointer", fontFamily: T.font, fontSize: 13, padding: "8px 12px", borderRadius: T.radiusSm, flex: "1 1 130px", fontWeight: active ? 700 : 400, border: active ? "1.5px solid " + GRADE_TC[g.tone] : "0.5px solid " + T.line, background: active ? GRADE_BG[g.tone] : T.surface, color: active ? GRADE_TC[g.tone] : T.ink2 }}>
                      {g.code}
                    </button>
                  );
                })}
              </div>
              {global && <p style={{ margin: "8px 0 0", fontSize: 12, color: T.accent, fontStyle: "italic" }}>{GLOBAL_GRADES.find((x) => x.code === global).desc}</p>}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 14, paddingTop: 12, borderTop: "0.5px solid " + T.line, flexWrap: "wrap" }}>
              <p style={{ margin: 0, fontSize: 12, color: T.muted }}>Marks go to the organisation — not released to the trainee.</p>
              <div style={{ display: "flex", gap: 6 }}>
                <Btn small>Save draft</Btn>
                <Btn primary onClick={emitMark}>{complete ? "Submit marks" : "Grade all domains to submit"}</Btn>
              </div>
            </div>

            {emitted && (
              <div style={{ marginTop: 12, border: "0.5px solid " + T.line, borderRadius: T.radiusSm, overflow: "hidden" }}>
                <div style={{ padding: "6px 12px", background: T.surface2, fontSize: 11, color: T.ink2, borderBottom: "0.5px solid " + T.line }}>
                  Emitted mark object — same shape the AI reviewer produces (source: "ai") and the release view consumes
                </div>
                <pre style={{ margin: 0, padding: 12, fontSize: 11, fontFamily: T.mono, color: T.ink, background: T.surface, overflowX: "auto", lineHeight: 1.5 }}>{JSON.stringify(emitted, null, 2)}</pre>
              </div>
            )}
          </div>
        </div>

        <div style={{ padding: "8px 20px 16px", fontSize: 12, color: T.muted }}>
          {"Reviews " + (rec.locked ? "locked by the organisation" : "unlocked") + " · CM&C is weighted in aggregate scoring (not shown per-case) · transcript synced to playhead · mock playback (swap for Twilio/Daily player)"}
        </div>
    </div>
  );
}

/* =========================================================
   RESULTS VIEW  (shared by trainee + supervisor)
   Consumes the same mark contract the marking workspace emits.
   role: "trainee"  -> sees scores + AI feedback + share action
   role: "supervisor" -> same, read-only, plus timestamped comments
========================================================= */

/* Mock released exam — three cases, each carrying domain grades,
   a global grade, marker feedback flags, and AI feedback.
   Shape matches the marking workspace's emitted object. */
const RELEASED_EXAM = {
  exam: "Pennine Mock SCA — 15 October 2026",
  trainee: "A. Khan",
  releaseFormat: "video", // org setting: "video" | "transcript"
  cases: [
    {
      id: "c1", case: "Case 1", caseTitle: "Chest pain", length: "12:04",
      marker: "Dr E. Patel",
      domains: [
        { domain: "DG&D", grade: "P", note: "Systematic history, ICE explored well. Red-flag screen a little thin [07:20]." },
        { domain: "CM&C", grade: "F", note: "ECG + bloods appropriate, but safety-netting was brief [03:00]." },
        { domain: "RTO", grade: "CP", note: "Warm, patient-centred; picked up the father's-MI cue sensitively [92s]." },
      ],
      globalGrade: "Bare Pass",
      markerFlags: [
        { t: 78, note: "Good ICE — asked what's worrying you most" },
        { t: 179, note: "Safety-netting starts but stays vague" },
      ],
      ai: [
        "Strong rapport-building in the opening third — open questions and the patient's ideas and concerns were explicitly explored.",
        "The transition to management preceded a complete cardiac red-flag screen; exertional pattern and family history weren't fully established before the plan.",
        "Safety-netting lacked specificity — consider a named symptom, a timeframe, and a clear action.",
      ],
    },
    {
      id: "c2", case: "Case 2", caseTitle: "Low mood postnatal", length: "11:58",
      marker: "Dr E. Patel",
      domains: [
        { domain: "DG&D", grade: "P", note: "Good screening for risk and social context." },
        { domain: "CM&C", grade: "P", note: "Sensible stepped-care plan with follow-up." },
        { domain: "RTO", grade: "P", note: "Empathic, unhurried." },
      ],
      globalGrade: "Pass",
      markerFlags: [{ t: 140, note: "Explicit safety enquiry — handled sensitively" }],
      ai: [
        "Sensitive exploration of mood with appropriate risk assessment.",
        "Consider signposting to health visitor and specific self-care resources next time.",
      ],
    },
    {
      id: "c3", case: "Case 3", caseTitle: "Safeguarding disclosure", length: "12:00",
      marker: "Dr E. Patel",
      domains: [
        { domain: "DG&D", grade: "CP", note: "Thorough, careful information-gathering." },
        { domain: "CM&C", grade: "P", note: "Correct escalation; documented intent to share." },
        { domain: "RTO", grade: "P", note: "Maintained trust while being honest about limits of confidentiality." },
      ],
      globalGrade: "Pass",
      markerFlags: [],
      ai: ["Confidentiality limits explained clearly and early — good practice in a safeguarding context."],
    },
  ],
};

const GRADE_TONE = { CP: "success", P: "success", F: "warning", CF: "danger" };
const GLOBAL_TONE = { "Pass": "success", "Bare Pass": "success", "Bare Fail": "warning", "Fail": "danger" };

function DomainGradeRow({ d }) {
  return (
    <span style={{ marginRight: 10, whiteSpace: "nowrap" }}>
      <span style={{ fontSize: 12, color: T.ink2 }}>{d.domain} </span>
      <Pill tone={GRADE_TONE[d.grade]}>{d.grade}</Pill>
    </span>
  );
}

function ResultsView({ role, onBack }) {
  const data = RELEASED_EXAM;
  const [openId, setOpenId] = useState("c1");
  const clock = useMockClock(DURATION);
  const [comments, setComments] = useState([
    { id: 1, who: "Dr R. James", t: 179, text: "Watch this moment before our tutorial — what red flags would you have wanted to exclude before moving to a plan?" },
    { id: 2, who: "Dr R. James", t: 200, text: "Compare your safety-netting here with the structure we practised in September." },
    { id: 3, who: "A. Khan", t: null, text: "I think I anchored on musculoskeletal early — will note the ones I missed.", reply: true },
  ]);
  const [draft, setDraft] = useState("");

  const isSupervisor = role === "supervisor";
  const showVideo = data.releaseFormat === "video";
  const openCase = data.cases.find((c) => c.id === openId);

  let activeIdx = -1;
  for (let i = 0; i < TRANSCRIPT.length; i++) if (TRANSCRIPT[i].t <= clock.time) activeIdx = i;

  const addComment = () => {
    if (!draft.trim()) return;
    setComments((cs) => [...cs, { id: Date.now(), who: "Dr R. James", t: Math.round(clock.time), text: draft.trim() }]);
    setDraft("");
  };

  return (
    <div>
      {/* header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", background: T.surface, borderBottom: "0.5px solid " + T.line }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Btn small onClick={onBack}>← Back</Btn>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{isSupervisor ? "Shared with you" : "My exam results"}</span>
          <span style={{ fontSize: 12, color: T.ink2 }}>{isSupervisor ? data.trainee + " · " : ""}{data.exam}</span>
          <Pill tone="success">Released</Pill>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {isSupervisor
            ? <Pill tone="success">Supervisor · comments only</Pill>
            : <Btn small onClick={() => alert("Share flow: pick your ES/CS, grant commenter access. They receive a notification and see this exact view with a comment box.")}>⇪ Share with my supervisor</Btn>}
        </div>
      </div>

      {/* case selector strip */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 10, padding: "16px 20px 8px" }}>
        {data.cases.map((c) => {
          const open = c.id === openId;
          return (
            <div key={c.id} onClick={() => setOpenId(c.id)} style={{
              cursor: "pointer",
              border: open ? "2px solid " + T.accent : "0.5px solid " + T.line,
              borderRadius: T.radiusSm, padding: "10px 12px", background: T.surface,
            }}>
              <p style={{ margin: 0, fontSize: 12, color: T.muted }}>{c.case} · {c.caseTitle}</p>
              <div style={{ marginTop: 6 }}>
                {c.domains.map((d) => <DomainGradeRow key={d.domain} d={d} />)}
              </div>
              <div style={{ marginTop: 6 }}>
                <span style={{ fontSize: 11, color: T.ink2 }}>Overall: </span>
                <Pill tone={GLOBAL_TONE[c.globalGrade]}>{c.globalGrade}</Pill>
              </div>
            </div>
          );
        })}
      </div>

      {/* formative note — no synthetic pass/fail on a 3-case mock */}
      <div style={{ margin: "4px 20px 8px", padding: "8px 12px", borderRadius: T.radiusSm, background: T.surface2, border: "0.5px solid " + T.line }}>
        <p style={{ margin: 0, fontSize: 12, color: T.ink2 }}>
          These grades are <b>formative</b>. The real SCA aggregates 12 cases with borderline regression, so a mock of 3 cases gives you a signal for reflection — not a pass/fail verdict.
        </p>
      </div>

      {/* body: playback + transcript on left, feedback (+comments) on right */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.05fr) minmax(0,1.1fr)", gap: 12, padding: "8px 20px 20px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {showVideo ? (
            <VideoPanel clock={clock} flags={openCase.markerFlags} onFlag={() => {}} transcriptActive={TRANSCRIPT[activeIdx]} />
          ) : (
            <div style={{ background: T.surface2, border: "0.5px solid " + T.line, borderRadius: T.radius, padding: "14px 16px", fontSize: 12, color: T.ink2 }}>
              Your organisation released this exam as <b>transcript only</b>. The written transcript is below; the video stays with the organisation.
            </div>
          )}
          <TranscriptPanel clock={clock} activeIdx={activeIdx} onCite={() => {}} />
        </div>

        <div>
          {/* domain feedback */}
          <div style={{ border: "0.5px solid " + T.line, borderRadius: T.radius, padding: "14px 16px", marginBottom: 10 }}>
            <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Marker feedback — {openCase.marker}</p>
            {openCase.domains.map((d) => (
              <div key={d.domain} style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Pill tone={GRADE_TONE[d.grade]}>{d.grade}</Pill>
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{d.domain}</span>
                </div>
                <p style={{ margin: "3px 0 0", fontSize: 12, color: T.ink2, lineHeight: 1.5 }}>{d.note}</p>
              </div>
            ))}
            <div style={{ marginTop: 6, paddingTop: 8, borderTop: "0.5px solid " + T.line }}>
              <span style={{ fontSize: 12, color: T.ink2 }}>Overall judgement: </span>
              <Pill tone={GLOBAL_TONE[openCase.globalGrade]}>{openCase.globalGrade}</Pill>
            </div>
          </div>

          {/* AI feedback */}
          <div style={{ border: "0.5px solid " + T.line, borderRadius: T.radius, padding: "14px 16px", marginBottom: 10, background: T.surface2 }}>
            <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>✦ AI feedback</p>
            {openCase.ai.map((a, i) => (
              <p key={i} style={{ margin: "0 0 8px", fontSize: 12, color: T.ink2, lineHeight: 1.6 }}>{a}</p>
            ))}
            <p style={{ margin: "4px 0 0", fontSize: 11, color: T.muted }}>
              Generated from the transcript against SCA-aligned criteria. Advisory — your grades come from the human marker.
            </p>
          </div>

          {/* comments — supervisor can add, trainee sees thread */}
          <div style={{ border: "0.5px solid " + T.line, borderRadius: T.radius, padding: "14px 16px" }}>
            <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>
              {isSupervisor ? "Comments" : "Supervisor comments"}
            </p>
            {comments.length === 0 && (
              <p style={{ margin: 0, fontSize: 12, color: T.muted }}>No comments yet.</p>
            )}
            {comments.map((c) => (
              <div key={c.id} style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                <div style={{ width: 26, height: 26, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 600,
                  background: c.reply ? T.accentSoft : T.successBg, color: c.reply ? T.accent : T.success }}>
                  {c.who.split(" ").map((w) => w[0]).join("").slice(0, 2)}
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 12 }}>
                    <span style={{ fontWeight: 600 }}>{c.who}</span>{" "}
                    {c.t != null && (
                      <button onClick={() => clock.seek(c.t)} title="Jump to this moment"
                        style={{ fontFamily: T.mono, fontSize: 11, color: T.accent, background: T.accentSoft, border: "none", borderRadius: 4, padding: "1px 6px", cursor: "pointer" }}>
                        {fmt(c.t)}
                      </button>
                    )}
                    {c.reply && <span style={{ fontSize: 11, color: T.muted }}> reply</span>}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: 12, color: T.ink, lineHeight: 1.5 }}>{c.text}</p>
                </div>
              </div>
            ))}

            {isSupervisor ? (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: "0.5px solid " + T.line }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <input value={draft} onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addComment()}
                    placeholder={"Comment at " + fmt(clock.time) + "…"}
                    style={{ flex: 1, padding: "7px 10px", fontSize: 12, borderRadius: T.radiusSm, border: "0.5px solid " + T.line, fontFamily: T.font }} />
                  <Btn small primary onClick={addComment}>Post</Btn>
                </div>
                <p style={{ margin: "6px 0 0", fontSize: 11, color: T.muted }}>
                  Comments are pinned to the current playback time and visible to you and {data.trainee}. You can comment but not change marks.
                </p>
              </div>
            ) : (
              <p style={{ margin: "8px 0 0", fontSize: 11, color: T.muted }}>
                Share this exam with your ES/CS to start a tutorial conversation here.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   LIVE SESSION  (Phase 2 — everything up to Twilio)
   ---------------------------------------------------------
   ONE shared session clock is the single timing truth. Every
   role view reads from it: lobby countdowns, room timers,
   auto-routing, the actor's changeover — all derive from the
   same object. This mirrors the real backend, where session
   state is held server-side and broadcast to all clients.

   The video tracks themselves are the ONLY thing stubbed
   (labelled placeholder). Swap VideoStub for the Twilio/Daily
   room and nothing else changes.
========================================================= */

/* Slot timeline (seconds). Real durations; demo speed multiplies. */
const SLOT_PLAN = [
  { phase: "reading", label: "Reading time", secs: 180 },
  { phase: "consult", label: "Consultation", secs: 720 },
  { phase: "changeover", label: "Changeover", secs: 300 },
];
const SLOT_TOTAL = SLOT_PLAN.reduce((a, s) => a + s.secs, 0); // 1200 = 20 min
const N_SLOTS = 3;

// Trainee A. Khan's rotation for the demo (rooms per slot).
const DEMO_ROTATION = [1, 2, 3];
const ROOM_CASES = {
  1: { title: "Chest pain", actor: "T. Nowak", patient: "Mr Doyle, 55" },
  2: { title: "Low mood postnatal", actor: "C. Byrne", patient: "Sarah Byrne, 34" },
  3: { title: "Safeguarding disclosure", actor: "M. Osei", patient: "Chloe, 15" },
};

function fmtClock(s) {
  s = Math.max(0, Math.ceil(s));
  return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
}

/* The single source of timing truth. */
function useSessionClock() {
  const [elapsed, setElapsed] = useState(0); // seconds into the whole session
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const raf = useRef(null);
  const last = useRef(null);

  useEffect(() => {
    if (!running) { last.current = null; return; }
    const tick = (ts) => {
      if (last.current != null) {
        setElapsed((e) => e + ((ts - last.current) / 1000) * speed);
      }
      last.current = ts;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [running, speed]);

  const sessionLen = SLOT_TOTAL * N_SLOTS;
  const clamped = Math.min(elapsed, sessionLen);

  // derive slot + phase + remaining from elapsed
  const slotIndex = Math.min(N_SLOTS - 1, Math.floor(clamped / SLOT_TOTAL));
  const intoSlot = clamped - slotIndex * SLOT_TOTAL;
  let acc = 0, phase = SLOT_PLAN[0], phaseRemaining = 0, phaseIndex = 0;
  for (let i = 0; i < SLOT_PLAN.length; i++) {
    if (intoSlot < acc + SLOT_PLAN[i].secs) {
      phase = SLOT_PLAN[i]; phaseIndex = i;
      phaseRemaining = acc + SLOT_PLAN[i].secs - intoSlot;
      break;
    }
    acc += SLOT_PLAN[i].secs;
  }
  const finished = elapsed >= sessionLen;

  return {
    elapsed: clamped, running, speed, setSpeed, setRunning,
    reset: () => { setElapsed(0); setRunning(false); },
    slotIndex, phase: phase.phase, phaseLabel: phase.label, phaseIndex,
    phaseRemaining, intoSlot, finished,
    // jump helpers for demo
    skipPhase: () => setElapsed((e) => {
      const si = Math.min(N_SLOTS - 1, Math.floor(e / SLOT_TOTAL));
      const into = e - si * SLOT_TOTAL;
      let a = 0;
      for (let i = 0; i < SLOT_PLAN.length; i++) {
        if (into < a + SLOT_PLAN[i].secs) return si * SLOT_TOTAL + a + SLOT_PLAN[i].secs + 0.01;
        a += SLOT_PLAN[i].secs;
      }
      return e;
    }),
  };
}

/* Demo control bar — drives the ONE clock. */
function DemoBar({ clock, role, setRole }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 20px", background: "#1f2733", color: "#fff", flexWrap: "wrap" }}>
      <span style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5, opacity: 0.7 }}>Demo</span>
      <button onClick={() => clock.setRunning(!clock.running)} style={demoBtn}>{clock.running ? "❚❚ Pause" : "▶ Play"}</button>
      <button onClick={clock.skipPhase} style={demoBtn}>⏭ Skip phase</button>
      <button onClick={clock.reset} style={demoBtn}>↺ Reset</button>
      <span style={{ fontSize: 12, opacity: 0.7 }}>Speed</span>
      {[1, 10, 60].map((s) => (
        <button key={s} onClick={() => clock.setSpeed(s)} style={{ ...demoBtn, background: clock.speed === s ? T.accent : "rgba(255,255,255,.12)" }}>{s}×</button>
      ))}
      <span style={{ marginLeft: "auto", fontSize: 12, opacity: 0.85 }}>
        Slot {clock.slotIndex + 1}/{N_SLOTS} · {clock.phaseLabel} · {fmtClock(clock.phaseRemaining)}
      </span>
      <span style={{ fontSize: 12, opacity: 0.7 }}>View as</span>
      {["trainee", "actor"].map((r) => (
        <button key={r} onClick={() => setRole(r)} style={{ ...demoBtn, background: role === r ? T.accent : "rgba(255,255,255,.12)", textTransform: "capitalize" }}>{r}</button>
      ))}
    </div>
  );
}
const demoBtn = { fontFamily: T.font, fontSize: 12, padding: "4px 10px", borderRadius: 6, border: "none", cursor: "pointer", background: "rgba(255,255,255,.12)", color: "#fff" };

/* Minimal stubbed video panel — labelled, honest. */
function VideoStub({ label, sub, active }) {
  return (
    <div style={{ position: "relative", background: "#26313f", borderRadius: T.radius, minHeight: 240, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", border: active ? "2px solid " + T.accent : "2px solid transparent" }}>
      <div style={{ textAlign: "center", padding: 20 }}>
        <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 46, height: 46, borderRadius: "50%", background: "rgba(255,255,255,.1)", color: "#fff", fontSize: 20, marginBottom: 10 }}>▢</div>
        <p style={{ margin: 0, fontSize: 13, color: "#fff", opacity: 0.9 }}>{label}</p>
        {sub && <p style={{ margin: "4px 0 0", fontSize: 12, color: "#fff", opacity: 0.55 }}>{sub}</p>}
        <p style={{ margin: "10px 0 0", fontSize: 11, color: "#fff", opacity: 0.4 }}>Video pending — Twilio/Daily integration (Phase 2)</p>
      </div>
    </div>
  );
}

/* Trainee lobby — waiting between slots / before start. */
function TraineeLobby({ clock }) {
  const room = DEMO_ROTATION[clock.slotIndex];
  const c = ROOM_CASES[room];
  const nextIn = clock.running || clock.elapsed > 0 ? clock.phaseRemaining : SLOT_PLAN[0].secs;
  return (
    <div style={{ padding: 0 }}>
      <div style={{ padding: "24px 20px", textAlign: "center", background: T.accentSoft }}>
        <p style={{ margin: 0, fontSize: 13, color: T.accent }}>Pennine Mock SCA · Block 1</p>
        <p style={{ margin: "6px 0 0", fontSize: 14, color: T.accent }}>
          {clock.phase === "changeover" ? "Next case starts in" : "Your case is in progress"}
        </p>
        <p style={{ margin: "4px 0 0", fontSize: 40, fontWeight: 600, color: T.accent, fontFamily: T.mono }}>{fmtClock(clock.phaseRemaining)}</p>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: T.accent }}>Case {clock.slotIndex + 1} of 3 · Room {room} · you'll be taken in automatically</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 12, padding: "16px 20px" }}>
        <div style={{ border: "0.5px solid " + T.line, borderRadius: 12, padding: "14px 16px" }}>
          <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Your schedule today</p>
          {DEMO_ROTATION.map((rm, i) => {
            const done = i < clock.slotIndex;
            const now = i === clock.slotIndex;
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: i < 2 ? "0.5px solid " + T.line : "none" }}>
                <span style={{ color: done ? T.success : now ? T.accent : T.muted, fontSize: 15 }}>{done ? "✓" : now ? "◷" : "○"}</span>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: 13, fontWeight: now ? 600 : 400 }}>Case {i + 1} · Room {rm}</p>
                  <p style={{ margin: 0, fontSize: 12, color: T.muted }}>{done ? "completed" : now ? "current" : "upcoming"}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ border: "0.5px solid " + T.line, borderRadius: 12, padding: "14px 16px" }}>
          <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Camera and mic check</p>
          <VideoStub label="Your camera preview" sub="Only you can see this" />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "8px 0 0" }}>
            <span>Camera</span><span style={{ color: T.success, fontSize: 12 }}>✓ Working</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
            <span>Microphone</span><span style={{ color: T.success, fontSize: 12 }}>✓ Working</span>
          </div>
        </div>
      </div>
      <p style={{ textAlign: "center", fontSize: 12, color: T.muted, padding: "0 20px 16px" }}>
        Other participants aren't visible in the lobby. The exam team can see you're here and can message you.
      </p>
    </div>
  );
}

/* Trainee in-room — reading window then consultation. */
function TraineeRoom({ clock }) {
  const room = DEMO_ROTATION[clock.slotIndex];
  const c = ROOM_CASES[room];
  const reading = clock.phase === "reading";
  return (
    <div style={{ padding: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", background: T.surface, borderBottom: "0.5px solid " + T.line, flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 12, color: T.ink2 }}>Room {room} · Case {clock.slotIndex + 1} of 3</span>
          <Pill tone={reading ? "warning" : "danger"}>{reading ? "Reading time" : "● Recording"}</Pill>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: T.ink2 }}>{reading ? "Consultation begins in" : "Time remaining"}</span>
          <span style={{ fontSize: 20, fontWeight: 600, fontFamily: T.mono }}>{fmtClock(clock.phaseRemaining)}</span>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: 12, padding: "16px 20px" }}>
        <VideoStub label={reading ? "Waiting to begin" : c.patient + " · patient"} sub={reading ? "The actor will present the brief" : "Live consultation"} active={!reading} />
        <div style={{ border: "0.5px solid " + T.line, borderRadius: 12, padding: "14px 16px" }}>
          <p style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Your brief</p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6 }}>{c.patient} — {c.title}. Presented by the patient at the start of your slot.</p>
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: "0.5px solid " + T.line }}>
            <p style={{ margin: 0, fontSize: 12, color: T.muted }}>{reading ? "Read now — you have a 3-minute window before the consultation timer starts." : "The consultation ends and you return to the lobby automatically when the timer expires."}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Actor room — stays put; presents, times, then feedback in changeover. */
function ActorRoom({ clock }) {
  const room = 2; // actor stays in one room; use Room 2 for the demo
  const c = ROOM_CASES[room];
  const changeover = clock.phase === "changeover";
  const reading = clock.phase === "reading";
  const traineeNames = ["A. Khan", "S. O'Brien", "J. Mensah"];
  const trainee = traineeNames[clock.slotIndex];
  const [fb, setFb] = useState({ well: "", improve: "" });
  return (
    <div style={{ padding: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 20px", background: T.surface, borderBottom: "0.5px solid " + T.line, flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 12, color: T.ink2 }}>Room {room} · {c.title}</span>
          <Pill tone={changeover ? "warning" : reading ? "accent" : "danger"}>{changeover ? "Changeover" : reading ? "Reading time" : "● Recording"}</Pill>
          <span style={{ fontSize: 12, color: T.muted }}>Trainee {clock.slotIndex + 1} of 3</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: T.ink2 }}>{changeover ? "Next trainee joins in" : reading ? "Consultation begins in" : "Time remaining"}</span>
          <span style={{ fontSize: 20, fontWeight: 600, fontFamily: T.mono }}>{fmtClock(clock.phaseRemaining)}</span>
        </div>
      </div>

      {changeover ? (
        <div style={{ padding: "16px 20px" }}>
          <div style={{ border: "0.5px solid " + T.line, borderRadius: 12, padding: 16 }}>
            <p style={{ margin: "0 0 12px", fontSize: 14, fontWeight: 600 }}>Quick feedback — {trainee}</p>
            <label style={{ fontSize: 13, display: "block", marginBottom: 4 }}>What went well</label>
            <textarea value={fb.well} onChange={(e) => setFb({ ...fb, well: e.target.value })} style={taStyle} placeholder="Rapport, listening, structure…" />
            <label style={{ fontSize: 13, display: "block", margin: "10px 0 4px" }}>What could improve</label>
            <textarea value={fb.improve} onChange={(e) => setFb({ ...fb, improve: e.target.value })} style={taStyle} placeholder="Anything you had ready that didn't come up…" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12, paddingTop: 10, borderTop: "0.5px solid " + T.line, flexWrap: "wrap", gap: 8 }}>
              <p style={{ margin: 0, fontSize: 12, color: T.muted }}>Submit before the next trainee joins. You stay in this room.</p>
              <Btn small primary onClick={() => setFb({ well: "", improve: "" })}>Submit feedback</Btn>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, padding: "10px 14px", borderRadius: T.radiusSm, background: T.surface2 }}>
            <span style={{ color: T.ink2 }}>↻</span>
            <p style={{ margin: 0, fontSize: 12, color: T.ink2 }}>{trainee} has left. When the countdown ends, {traineeNames[Math.min(clock.slotIndex + 1, 2)]} joins and you present the same brief again. Your camera and mic are off until they arrive.</p>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: 12, padding: "16px 20px" }}>
          <VideoStub label={trainee + " · trainee"} sub={reading ? "Reading their brief" : "Live consultation"} active={!reading} />
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ border: "0.5px solid " + T.line, borderRadius: 12, padding: "12px 14px" }}>
              <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 600, color: T.ink2 }}>Session controls</p>
              <div style={{ display: "grid", gap: 6 }}>
                <Btn small>{reading ? "Present brief" : "✓ Brief presented"}</Btn>
                <Btn small>{clock.phase === "consult" ? "✓ Timer running" : "Start 12-min timer"}</Btn>
              </div>
            </div>
            <div style={{ border: "0.5px solid " + T.line, borderRadius: 12, padding: "12px 14px", flex: 1 }}>
              <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 600, color: T.ink2 }}>Acting notes</p>
              <p style={{ margin: 0, fontSize: 12, color: T.ink2, lineHeight: 1.6 }}>You are {c.patient}. Tearful when asked directly about mood; minimise at first. Disclose intrusive thoughts only if the doctor builds rapport.</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
const taStyle = { width: "100%", minHeight: 46, fontSize: 13, padding: "8px 10px", borderRadius: T.radiusSm, border: "0.5px solid " + T.line, fontFamily: T.font, boxSizing: "border-box", resize: "vertical" };

/* Wrapper: one clock, role switcher, honest pre-start state. */
function LiveSession() {
  const clock = useSessionClock();
  const [role, setRole] = useState("trainee");
  const started = clock.elapsed > 0 || clock.running;

  // trainee sees room during reading/consult, lobby during changeover (or pre-start)
  const traineeInRoom = started && (clock.phase === "reading" || clock.phase === "consult");

  return (
    <div>
      <DemoBar clock={clock} role={role} setRole={setRole} />
      {!started ? (
        <div style={{ padding: "40px 20px", textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Session not started</p>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: T.ink2 }}>Press ▶ Play on the demo bar to run the live session. Use speed 10× or 60× to move through the 20-minute slots quickly, or ⏭ to skip a phase.</p>
          <p style={{ margin: "8px 0 0", fontSize: 12, color: T.muted }}>Everything here runs on one shared session clock — the same timing truth every role would receive from the server.</p>
        </div>
      ) : clock.finished ? (
        <div style={{ padding: "40px 20px", textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Session complete</p>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: T.ink2 }}>All three slots have run. Recordings would now be available in the admin dashboard for marking.</p>
          <div style={{ marginTop: 12 }}><Btn small onClick={clock.reset}>↺ Run again</Btn></div>
        </div>
      ) : role === "trainee" ? (
        traineeInRoom ? <TraineeRoom clock={clock} /> : <TraineeLobby clock={clock} />
      ) : (
        <ActorRoom clock={clock} />
      )}
    </div>
  );
}

/* =========================================================
   Root router
========================================================= */
export default function App() {
  const [db, setDb] = useState(initialDb);
  const [screen, setScreen] = useState("dashboard");
  const [activeRecording, setActiveRecording] = useState(null);
  const [peopleFilter, setPeopleFilter] = useState(null); // { role, nonce } | null

  // feature 1: jump to People with a role pre-selected.
  // nonce ensures repeat navigations to the same role re-apply the filter.
  const showInPeople = (role) => { setPeopleFilter({ role, nonce: Date.now() }); setScreen("people"); };

  const updateExam = (patch) => setDb((d) => ({ ...d, exam: { ...d.exam, ...patch } }));

  const openMarking = (rec) => { setActiveRecording(rec); setScreen("marking"); };

  const addPerson = (email, role) => {
    const name = email.split("@")[0].split(".").map((s) => (s[0] ? s[0].toUpperCase() : "") + s.slice(1)).join(" ");
    const prefix = { Trainee: "TR", Actor: "LB", Marker: "MK", Supervisor: "SV" }[role];
    const code = prefix + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    setDb((d) => ({
      ...d,
      people: [...d.people, {
        id: "p" + (d.people.length + 1), name, email, role,
        alloc: "", code, status: "Invited",
        codeNote: role === "Actor" ? "exam day only" : undefined,
      }],
    }));
  };

  const releaseExam = () => {
    if (!db.exam.releaseSignedOff) {
      alert("Release model not signed off yet.\n\nThe whole-exam vs auto-release decision (ticket 1) must be resolved with Ian before trainees can be released to. Mark it signed off in Exam settings -> Release model to try the flow.");
      return;
    }
    updateExam({ released: true });
  };

  const wide = screen === "marking" || screen === "trainee-results" || screen === "supervisor-view" || screen === "live";

  return (
    <div style={{ maxWidth: wide ? 1180 : 1100, margin: "0 auto", padding: 16 }}>
      <Shell screen={screen} setScreen={setScreen}>
        {screen === "dashboard" && <Dashboard db={db} setScreen={setScreen} releaseExam={releaseExam} openMarking={openMarking} showInPeople={showInPeople} />}
        {screen === "settings" && <Settings db={db} update={updateExam} />}
        {screen === "people" && <People db={db} addPerson={addPerson} initialFilter={peopleFilter} />}
        {screen === "stations" && <Stations db={db} />}
        {screen === "live" && <LiveSession />}
        {screen === "marking" && <MarkingWorkspace recording={activeRecording} onBack={() => setScreen("dashboard")} />}
        {screen === "trainee-results" && <ResultsView role="trainee" onBack={() => setScreen("dashboard")} />}
        {screen === "supervisor-view" && <ResultsView role="supervisor" onBack={() => setScreen("dashboard")} />}
      </Shell>
      <p style={{ textAlign: "center", fontSize: 11, color: T.muted, marginTop: 12, fontFamily: T.font }}>
        Prototype · mock data · admin surface + marking workspace · video room deferred
      </p>
    </div>
  );
}
