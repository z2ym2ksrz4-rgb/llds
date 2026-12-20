import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { api, type AuditionCandidate, type AuditionStatus, type Event, type Team } from "@/core/api";
import { useAuth } from "@/core/auth";
import { useNav } from "@/core/nav";
import { Sheet, Toast } from "../components/Sheet";
import { PaySheet } from "../components/Pay";
import { ScrollList } from "../components/ScrollList";
import { dateLabel, hm } from "../lib/time";
import { JoinTeam, PlanChips, type Plan } from "./Payments";
import { PublishSheet, publishMsg } from "../components/HiddenTeam";
import { humanize } from "@/core/errors";
import { AuditionSteps } from "../components/AuditionSteps";
import { stageOf } from "../lib/audition";

const SCORE_KEYS = ["technique", "expression", "potential"] as const;
const total = (c: AuditionCandidate) => SCORE_KEYS.reduce((n, k) => n + (c.scores?.[k] ?? 0), 0);

/** Trainer/admin module for one audition team: brief (video + requirements + event) → send to applicants; score candidates 1–5 in the hall;
 *  decide (udtaget / venteliste / ikke denne gang) and send results. Built for a phone in the hall: big chips, sort by score. */
export function AuditionAdmin({ team: team0, onBack, toast }: { team: Team; onBack: () => void; toast: (m: string) => void }) {
  const { t } = useTranslation();
  const [team, setTeam] = useState<Team>(team0);   // the stage changes while the screen is open
  const [cands, setCands] = useState<AuditionCandidate[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [video, setVideo] = useState(team.audition_video_url ?? "");
  const [text, setText] = useState(team.audition_text ?? "");
  const [eventId, setEventId] = useState(team.audition_event_id ?? "");
  const [sentAt, setSentAt] = useState(team.audition_sent_at ?? null);
  const [briefOpen, setBriefOpen] = useState(!team.audition_sent_at);
  const [open, setOpen] = useState<AuditionCandidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<"name" | "score">("name");
  const [confirmRound, setConfirmRound] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => { const [c, e, ts] = await Promise.all([api.listAuditionCandidates(team0.id), api.listEvents().catch(() => [] as Event[]), api.listTeams().catch(() => [] as Team[])]); setCands(c); setEvents(e); const cur = ts.find((x) => x.id === team0.id); if (cur) setTeam({ ...cur }); }, [team0.id]);
  useEffect(() => { void load(); }, [load]);
  /* the requirements are not in the team row any more (every member can read that) – fetch them for the team's trainers */
  useEffect(() => { let on = true; void api.auditionGetBrief(team.id).then((b) => { if (!on) return; if (b.video) setVideo((v) => v || b.video!); if (b.text) setText((x) => x || b.text!); }).catch(() => { /* older server: the fields stay as they are */ }); return () => { on = false; }; }, [team.id]);
  const saveBrief = async () => { await api.auditionSetBrief(team.id, video.trim() || null, text.trim() || null, eventId || null); toast(t("audition.briefSaved")); };
  const sendBrief = async () => { setBusy(true); try { await api.auditionSetBrief(team.id, video.trim() || null, text.trim() || null, eventId || null); const n = await api.auditionSendBrief(team.id); setSentAt(new Date().toISOString()); toast(t("audition.briefSent", { n })); setBriefOpen(false); await load(); } finally { setBusy(false); } };
  const isAdmin = useAuth((x) => !!x.me?.person.is_admin); const refreshMe = useAuth((x) => x.refresh);
  const sendResults = async () => { setBusy(true); try { const n = await api.auditionSendResults(team.id); let msg = t("audition.resultsSent", { n });
    toast(msg); await load(); } finally { setBusy(false); } };
  const [publishing, setPublishing] = useState(false);
  const [ask, setAsk] = useState<"open" | "cancel" | null>(null); const [err, setErr] = useState<string | null>(null);
  const stage = stageOf(team);
  const act = async (f: () => Promise<unknown>, done?: string) => { setBusy(true); setErr(null); try { await f(); setAsk(null); if (done) toast(done); await refreshMe(); await load(); } catch (e) { setErr(humanize((e as Error).message)); } finally { setBusy(false); } };
  const sent = cands.filter((c) => !!c.results_sent_at); const nAcc = sent.filter((c) => c.status === "accepted").length; const nWait = sent.filter((c) => c.status === "selected").length;
  const nPay = cands.filter((c) => c.status === "accepted" && !c.pay_requested_at).length;
  const upload = async (f: File | null) => { if (!f) return; setBusy(true); try { setVideo(await api.uploadAuditionVideo(team.id, f)); toast(t("audition.videoUploaded")); } finally { setBusy(false); } };
  const counts = (st: AuditionStatus) => cands.filter((c) => c.status === st).length;
  const pendingResults = cands.filter((c) => ["selected", "waitlist", "declined"].includes(c.status) && !c.results_sent_at).length;
  const list = [...cands].sort((a, b) => sort === "score" ? total(b) - total(a) : a.person_name.localeCompare(b.person_name));
  const ev = events.find((e) => e.id === eventId);
  return (
    <section className="screen" data-testid="audition-admin">
      <button className="linklike" onClick={onBack}>‹ {team.name}</button>
      <header className="topbar"><h1 className="display">{t("audition.title")}</h1></header>
      <AuditionSteps stage={stage} />
      <div className="card stagecard" data-testid="audition-stage" data-stage={stage}>
        <span className="eyebrow gold">{stage === "none" ? t("stage.noneEyebrow") : t("stage.stepOf", { n: ["signup", "review", "answers", "published"].indexOf(stage) + 1 })}{team.hidden ? " · " + t("stage.hiddenNote") : ""}</span>
        <strong className="display">{t(`stage.title.${stage}`)}</strong>
        <p className="small">{t(`stage.${isAdmin ? "admin" : "trainer"}.${stage}`, { n: cands.length, acc: nAcc, wait: nWait })}</p>
        {isAdmin && stage === "none" && (ask !== "open" ? <button className="cta" data-testid="audition-open-signup" onClick={() => setAsk("open")}>{t("stage.openSignup")}</button>
          : <div className="askbox"><p className="small">{t("stage.openAsk", { team: team.name })}</p><div className="row" style={{ gap: 8 }}><button className="cta small" disabled={busy} data-testid="audition-open-signup-yes" onClick={() => void act(() => api.updateTeam(team.id, { audition_open: true }), t("stage.opened"))}>{t("stage.openSignup")}</button><button className="ghost small" onClick={() => setAsk(null)}>{t("common.cancel")}</button></div></div>)}
        {isAdmin && stage === "signup" && <button className="cta" disabled={busy} data-testid="audition-close-signup" onClick={() => void act(() => api.updateTeam(team.id, { audition_open: false }), t("stage.closed"))}>{t("stage.closeSignup")}</button>}
        {isAdmin && (stage === "review" || ((stage === "signup" || stage === "answers") && pendingResults > 0)) && <button className={stage === "review" ? "cta" : "ghost"} disabled={busy || !pendingResults} data-testid="audition-send-results" onClick={() => void sendResults()}>{t("audition.sendResults", { n: pendingResults })}</button>}
        {isAdmin && stage === "review" && <button className="ghost" disabled={busy} data-testid="audition-reopen-signup" onClick={() => void act(() => api.updateTeam(team.id, { audition_open: true }), t("stage.opened"))}>{t("stage.reopenSignup")}</button>}
        {isAdmin && stage === "answers" && <button className="cta" disabled={busy} data-testid="audition-publish" onClick={() => setPublishing(true)}>{t("hidden.publish")}</button>}
        {isAdmin && stage === "published" && nPay > 0 && <button className="cta" disabled={busy} data-testid="audition-request-pay" onClick={() => void act(async () => { const k = await api.auditionRequestPayment(team.id); toast(t("hidden.payRequested", { n: k })); })}>{t("hidden.payRequestBtn", { n: nPay })}</button>}
        {isAdmin && stage === "published" && (!confirmRound ? <button className="ghost" data-testid="audition-new-round" onClick={() => setConfirmRound(true)}>{t("audition.newRoundBtn")}</button>
          : <div className="askbox"><p className="small">{t("audition.newRoundSure", { n: cands.length })}</p><div className="row" style={{ gap: 8 }}><button className="ghost danger small" disabled={busy} data-testid="audition-new-round-yes" onClick={() => void act(async () => { await api.auditionNewRound(team.id); setVideo(""); setText(""); setEventId(""); setSentAt(null); setBriefOpen(true); setConfirmRound(false); }, t("audition.newRoundDone"))}>{t("audition.newRoundBtn")}</button><button className="ghost small" onClick={() => setConfirmRound(false)}>{t("common.cancel")}</button></div></div>)}
        {isAdmin && (stage === "signup" || stage === "review") && (ask !== "cancel" ? <button className="linklike small" data-testid="audition-cancel-round" onClick={() => setAsk("cancel")}>{t("stage.cancelRound")}</button>
          : <div className="askbox"><p className="small">{t("stage.cancelAsk", { n: cands.length })}</p><div className="row" style={{ gap: 8 }}><button className="ghost danger small" disabled={busy} data-testid="audition-cancel-round-yes" onClick={() => void act(() => api.auditionCancelRound(team.id), t("stage.cancelled"))}>{t("stage.cancelRound")}</button><button className="ghost small" onClick={() => setAsk(null)}>{t("common.cancel")}</button></div></div>)}
        {!isAdmin && (stage === "review" || stage === "answers" || stage === "signup") && <p className="tiny muted" style={{ margin: 0 }} data-testid="audition-admin-sends">{t("stage.adminDoes")}</p>}
        {err && <p className="tiny err">{err}</p>}
      </div>

      <div className="sec"><div className="row between"><h2>{t("audition.brief")}</h2><button className="linklike small" onClick={() => setBriefOpen((o) => !o)}>{briefOpen ? t("common.close") : t("common.edit")}</button></div>
        {!briefOpen && <div className="card"><div className="small">{text ? text.slice(0, 160) + (text.length > 160 ? "…" : "") : <span className="muted">{t("audition.noBrief")}</span>}</div><div className="tiny" style={{ marginTop: 6 }}>{video ? "🎬 " + t("audition.videoSet") : t("audition.noVideo")}{ev ? ` · ${dateLabel(ev.starts_at)} ${hm(ev.starts_at)}` : ""}{sentAt ? ` · ${t("audition.sentAt", { when: dateLabel(sentAt) })}` : ""}</div></div>}
        {briefOpen && (
          <div className="card">
            <label className="field"><span>{t("audition.text")}</span><textarea rows={6} value={text} placeholder={t("audition.textPh")} data-testid="audition-text" onChange={(e) => setText(e.target.value)} /></label>
            <div className="field"><span>{t("audition.video")}</span>
              <div className="row" style={{ gap: 8 }}><button type="button" className="ghost small" disabled={busy} onClick={() => fileRef.current?.click()} data-testid="audition-upload">{busy ? "…" : t("audition.uploadVideo")}</button><span className="tiny muted">{t("audition.or")}</span></div>
              <input type="url" placeholder="https://…" value={video} data-testid="audition-video" onChange={(e) => setVideo(e.target.value)} />
              <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => { void upload(e.target.files?.[0] ?? null); e.target.value = ""; }} />
              {video && <video src={video} controls playsInline style={{ width: "100%", borderRadius: 12, marginTop: 8, background: "#000" }} />}
            </div>
            <label className="field"><span>{t("audition.event")}</span>
              <select value={eventId} data-testid="audition-event" onChange={(e) => setEventId(e.target.value)}><option value="">{t("audition.noEvent")}</option>{events.map((e) => <option key={e.id} value={e.id}>{dateLabel(e.starts_at)} · {e.title}</option>)}</select>
              <div className="tiny muted">{t("audition.eventHint")}</div></label>
            <div className="row" style={{ gap: 8 }}>
              <button className="ghost grow" onClick={() => void saveBrief()}>{t("common.save")}</button>
              <button className="cta grow" disabled={busy || !(text.trim() || video.trim())} data-testid="audition-send-brief" onClick={() => void sendBrief()}>{t(sentAt ? "audition.sendBriefAgain" : "audition.sendBrief", { n: counts("applied") + counts("invited") })}</button>
            </div>
          </div>
        )}
      </div>

      <div className="sec"><div className="row between"><h2>{t("audition.candidates")} · {cands.length}</h2>
          <div className="seg2"><button className={sort === "name" ? "on" : ""} onClick={() => setSort("name")}>{t("audition.sortName")}</button><button className={sort === "score" ? "on" : ""} onClick={() => setSort("score")}>{t("audition.sortScore")}</button></div></div>
        <p className="tiny muted" style={{ marginTop: 0 }}>{t("audition.counts", { applied: counts("applied") + counts("invited"), selected: counts("selected"), waitlist: counts("waitlist"), declined: counts("declined"), accepted: counts("accepted") })}</p>
        <div className="card list" data-testid="audition-list">
          {list.map((c) => <button key={c.id} className="item" onClick={() => setOpen(c)} data-testid="audition-cand"><span className="avatar">{c.person_name[0]}</span>
            <span className="grow">{c.person_name}{c.birth_year ? <span className="tiny"> · {c.birth_year}</span> : null}<div className="tiny">{total(c) ? `${total(c)}/15 · ` : ""}{c.note ? c.note.slice(0, 40) : ""}</div></span>
            <span className={"chip small " + (c.status === "selected" || c.status === "accepted" ? "ok" : c.status === "declined" || c.status === "withdrawn" ? "" : c.status === "waitlist" ? "pend" : "warn")}>{t(`audition.status.${c.status}`)}</span></button>)}
          {!cands.length && <p className="muted">{t("audition.noCandidates")}</p>}
        </div>
      </div>

      {open && <CandidateSheet cand={open} onClose={() => setOpen(null)} onSaved={async () => { await load(); }} />}
      {publishing && <PublishSheet team={team} onClose={() => setPublishing(false)} onDone={async (r) => { setPublishing(false); await refreshMe(); toast(publishMsg(t, team.name, r)); await load(); }} />}
    </section>
  );
}

function CandidateSheet({ cand, onClose, onSaved }: { cand: AuditionCandidate; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const [scores, setScores] = useState<Record<string, number>>({ ...(cand.scores ?? {}) });
  const [note, setNote] = useState(cand.note ?? "");
  const [status, setStatus] = useState<AuditionStatus>(cand.status);
  const [busy, setBusy] = useState(false);
  const isAdmin = useAuth((x) => !!x.me?.person.is_admin);
  const [offer, setOffer] = useState<string>(cand.offer_team_id ?? ""); const [teams, setTeams] = useState<Team[]>([]); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (isAdmin) void api.listTeams().then((ts) => setTeams(ts.filter((x) => x.id !== cand.team_id).sort((a, b) => a.name.localeCompare(b.name)))); }, [isAdmin, cand.team_id]);
  const canOffer = isAdmin && (status === "declined" || status === "waitlist") && cand.offer_status !== "accepted";
  const save = async () => { setBusy(true); setErr(null); try { await api.auditionDecide(cand.id, status !== cand.status ? status : null, scores, note);
    const want = canOffer ? offer || null : cand.offer_status === "accepted" ? cand.offer_team_id ?? null : null;
    if (isAdmin && want !== (cand.offer_team_id ?? null)) await api.auditionOffer(cand.id, want);
    await onSaved(); onClose(); } catch (e) { setErr(humanize((e as Error).message)); } finally { setBusy(false); } };
  const sum = SCORE_KEYS.reduce((n, k) => n + (scores[k] ?? 0), 0);
  return (
    <Sheet onClose={onClose} eyebrow={cand.team_name} title={cand.person_name}>
      {SCORE_KEYS.map((k) => <div key={k} className="field"><span>{t(`audition.score.${k}`)}</span>
        <div className="chips" data-testid={`score-${k}`}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" className={"chip" + (scores[k] === n ? " on" : "")} style={{ minWidth: 44, justifyContent: "center" }} onClick={() => setScores({ ...scores, [k]: scores[k] === n ? 0 : n })}>{n}</button>)}</div></div>)}
      <div className="tiny">{t("audition.total", { n: sum })}</div>
      <label className="field"><span>{t("audition.note")}</span><textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("audition.notePh")} /></label>
      <div className="field"><span>{t("audition.decision")}</span>
        <div className="chips" data-testid="audition-decision">{(["selected", "waitlist", "declined"] as AuditionStatus[]).map((s) => <button key={s} type="button" className={"chip" + (status === s ? " on" : "")} onClick={() => setStatus(s)}>{t(`audition.status.${s}`)}</button>)}
          {["applied", "invited"].includes(status) ? null : <button type="button" className="chip" onClick={() => setStatus(cand.audition_sent_at ? "invited" : "applied")}>{t("audition.undecided")}</button>}</div>
        <div className="tiny muted">{t("audition.decisionHint")}</div></div>
      {canOffer && <label className="field" data-testid="audition-offer"><span>{t("audition.offerLabel")}</span>
        <select value={offer} onChange={(e) => setOffer(e.target.value)} data-testid="audition-offer-team"><option value="">{t("audition.offerNone")}</option>{teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <div className="tiny muted">{t(cand.results_sent_at ? "audition.offerHintNow" : "audition.offerHint")}</div></label>}
      {cand.offer_status === "accepted" && <p className="small ok">{t("audition.offerAccepted", { team: cand.offer_team_name })}</p>}
      {cand.offer_status === "declined" && <p className="small muted">{t("audition.offerDeclined", { team: cand.offer_team_name })}</p>}
      {err && <p className="tiny err">{err}</p>}
      <button className="cta" disabled={busy} data-testid="audition-save" onClick={() => void save()}>{t("common.save")}</button>
    </Sheet>
  );
}

/** Home, for everybody whatever team they are on: "audition is open" with the one button that opens the list of audition teams. */
export function AuditionOpen() {
  const { t } = useTranslation();
  const [teams, setTeams] = useState<Team[]>([]); const [join, setJoin] = useState(false);
  const [toast, setToast] = useState<string | null>(null); const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };
  useEffect(() => { let on = true; void Promise.all([api.listTeams(), api.signupsOpen().catch(() => true)]).then(([ts, all]) => { if (on) setTeams(all ? ts.filter((x) => x.admission === "audition" && x.audition_open && x.signup_open !== false && x.visibility !== "private") : []); }); return () => { on = false; }; }, []);
  if (!teams.length) return null;
  return (
    <div className="auditionopen" data-testid="audition-open">
      <span className="eyebrow gold">{t("audition.title")}</span>
      <strong className="display">{t("audition.openTitle")}</strong>
      <p className="small">{t("audition.openBody", { count: teams.length, teams: teams.map((x) => x.name).join(", ") })}</p>
      <button type="button" className="cta" data-testid="audition-open-join" onClick={() => setJoin(true)}>{t("audition.joinTitle")}</button>
      {join && <JoinTeam mode="audition" onClose={() => setJoin(false)} toast={say} />}
      <Toast msg={toast} />
    </div>
  );
}

/** Home → "Audition": the person's (and children's) candidacies – status, the brief (video + requirements), the date, and Accept/Decline when selected. */
export function AuditionCards() {
  const { t } = useTranslation();
  const me = useAuth((s) => s.me)!;
  const [cands, setCands] = useState<AuditionCandidate[]>([]);
  const [accepting, setAccepting] = useState<AuditionCandidate | null>(null);
  const [showQuiet, setShowQuiet] = useState(false);
  const [plan, setPlan] = useState<Plan>("full");
  const [pay, setPay] = useState<{ id: string; reference: string; amount: number; title: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null); const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };
  const [offerFor, setOfferFor] = useState<AuditionCandidate | null>(null);   // answering an offer of a place on another team
  const [teams, setTeams] = useState<Team[]>([]);
  const [paying, setPaying] = useState<AuditionCandidate | null>(null);   // picking a plan after the team is published
  const mine = useMemo(() => new Set([me.person.id, ...me.children.map((c) => c.id)]), [me]);
  const staffTeams = useMemo(() => me.teams.filter((x) => x.admission === "audition" && x.audition_open && me.memberships.some((m) => m.person_id === me.person.id && m.team_id === x.id && m.role !== "dancer")), [me]);
  const [all, setAll] = useState<AuditionCandidate[]>([]);
  const load = useCallback(async () => { const rows = (await api.listAuditionCandidates().catch(() => [])) as AuditionCandidate[]; setAll(rows); setCands(rows.filter((c) => mine.has(c.person_id) && c.status !== "withdrawn")); }, [mine]);
  useEffect(() => { void load(); const f = () => void load(); addEventListener("llds:audition", f); return () => removeEventListener("llds:audition", f); }, [load]);
  const setTeam = useAuth((s) => s.setTeam); const setTab = useNav((s) => s.setTab);
  const openAudition = (teamId: string) => { setTeam(teamId); setTab("team"); setTimeout(() => dispatchEvent(new CustomEvent("llds:open-audition", { detail: teamId })), 50); };
  const staffBlock = staffTeams.length ? (
    <div className="sec" data-testid="audition-staff"><h2>{t("audition.staffTitle")}</h2>
      <div className="card list">
        {staffTeams.map((x) => { const cs = all.filter((c) => c.team_id === x.id && c.status !== "withdrawn"); const n = (st: string) => cs.filter((c) => c.status === st).length;
          return <button key={x.id} className="item" data-testid="audition-staff-team" onClick={() => openAudition(x.id)}><span className="grow"><strong>{x.name}</strong><div className="tiny">{cs.length ? t("audition.staffLine", { applied: cs.length, invited: n("invited") + n("selected") + n("waitlist") + n("declined") + n("accepted"), selected: n("selected") + n("accepted") }) : t("audition.staffNone")}</div></span><span className="gold">{t("audition.staffOpen")} ›</span></button>; })}
      </div>
    </div>) : null;
  useEffect(() => { void api.listTeams().then(setTeams).catch(() => {}); }, [cands.length]);
  if (!cands.length) return staffBlock;
  const respondOffer = async (c: AuditionCandidate, accept: boolean) => {
    const r = await api.auditionOfferRespond(c.id, accept, plan);
    if (!accept) { say(t("audition.offerDeclinedToast")); setOfferFor(null); await load(); return; }
    if (r.id && r.amount_dkk != null) setPay({ id: r.id, reference: (r.installments ?? 1) > 1 ? `${r.reference} rate 1/${r.installments}` : r.reference!, amount: (r.installments ?? 1) > 1 ? r.per_rate_dkk ?? r.amount_dkk : r.amount_dkk, title: r.team ?? c.offer_team_name ?? "" });
    else say(t("audition.offerAcceptedToast", { team: c.offer_team_name }));
    setOfferFor(null); await useAuth.getState().refresh(); await load();
  };
  const payNow = async (c: AuditionCandidate) => {
    const r = await api.auditionPay(c.id, plan);
    if (r.id && r.amount_dkk != null) setPay({ id: r.id, reference: (r.installments ?? 1) > 1 ? `${r.reference} rate 1/${r.installments}` : r.reference!, amount: (r.installments ?? 1) > 1 ? r.per_rate_dkk ?? r.amount_dkk : r.amount_dkk, title: r.team ?? c.team_name });
    else say(t("audition.acceptedToast"));
    setPaying(null); await load();
  };
  const respond = async (c: AuditionCandidate, accept: boolean) => {
    const r = await api.auditionRespond(c.id, accept, plan);
    if (!accept) { say(t("audition.declinedToast")); setAccepting(null); await load(); return; }
    if ((r as { pending?: boolean }).pending) { say(t("audition.bindingToast")); setAccepting(null); await load(); return; }
    if (r.id && r.amount_dkk != null) setPay({ id: r.id, reference: (r.installments ?? 1) > 1 ? `${r.reference} rate 1/${r.installments}` : r.reference!, amount: (r.installments ?? 1) > 1 ? r.per_rate_dkk ?? r.amount_dkk : r.amount_dkk, title: r.team ?? c.team_name });
    else say(t("audition.acceptedToast"));
    setAccepting(null); await load();
  };
  const who = (pid: string) => (pid === me.person.id ? null : me.children.find((c) => c.id === pid)?.first_name ?? null);
  const team = accepting ? teams.find((x) => x.id === accepting.team_id) : null; const payTeam = paying ? teams.find((x) => x.id === paying.team_id) : null;
  const parentAnswers = (c: AuditionCandidate) => !!c.needs_parent && c.person_id === me.person.id;   // under 18: the parent answers and pays
  const hiddenTeam = (c: AuditionCandidate) => !!teams.find((x) => x.id === c.team_id)?.hidden;
  // nothing to do yet (just applied / waitlisted / declined) → one quiet line; the full cards only when the trainer has sent something or a decision is due
  const active = cands.filter((c) => c.status === "invited" || c.status === "selected" || (c.status === "waitlist" && !!c.audition_sent_at) || c.offer_status === "offered" || c.pay_due || (c.status === "accepted" && hiddenTeam(c)));
  const offerTeam = offerFor ? teams.find((x) => x.id === offerFor.offer_team_id) : null;
  const quiet = cands.filter((c) => !active.includes(c));
  const line = quiet.length > 0 && (
    <button type="button" className="card auditionline" data-testid="audition-line" onClick={() => setShowQuiet((v) => !v)} aria-expanded={showQuiet}>
      <span className="eyebrow gold">{t("audition.title")}</span>
      <span className="grow small">{t("audition.quietLine", { teams: quiet.map((c) => c.team_name + (who(c.person_id) ? ` (${who(c.person_id)})` : "")).join(", ") })}</span>
      <span className="gold">{showQuiet ? "⌃" : "⌄"}</span>
    </button>);
  const shown = showQuiet ? cands : active;
  return (<>{staffBlock}
    {line}
    <div className="sec" data-testid="audition-cards" style={shown.length ? undefined : { display: "none" }}><h2>{t("audition.title")}</h2>
      <ScrollList>
        {shown.map((c) => (
          <div key={c.id} className="item" style={{ alignItems: "flex-start", flexDirection: "column", gap: 6 }} data-testid="audition-card">
            <div className="row between" style={{ width: "100%" }}><strong>{c.team_name}{who(c.person_id) ? <span className="chip small" style={{ marginLeft: 6 }}>{who(c.person_id)}</span> : null}</strong>
              <span className={"chip small " + (c.status === "selected" || c.status === "accepted" ? "ok" : c.status === "declined" ? "" : c.status === "waitlist" ? "pend" : "warn")}>{t(`audition.mine.${c.status}`)}</span></div>
            <div className="small muted">{t(`audition.mineBody.${c.status}`)}</div>
            {c.audition_sent_at && (c.status === "invited" || c.status === "selected" || c.status === "waitlist") && (<>
              {c.audition_at && <div className="small">📅 {dateLabel(c.audition_at)} {hm(c.audition_at)}{c.audition_place ? ` · ${c.audition_place}` : ""}</div>}
              {c.audition_text && <div className="small" style={{ whiteSpace: "pre-wrap" }}>{c.audition_text}</div>}
              {c.audition_video_url && <video src={c.audition_video_url} controls playsInline preload="metadata" style={{ width: "100%", borderRadius: 12, background: "#000" }} data-testid="audition-brief-video" />}
            </>)}
            {c.offer_status === "offered" && c.offer_sent_at && <div className="offerbox" data-testid="audition-offer-card"><strong>{t("audition.offerTitle", { team: c.offer_team_name })}</strong><p className="small" style={{ margin: "4px 0 8px" }}>{t("audition.offerBody", { team: c.offer_team_name })}</p>
              {parentAnswers(c) ? <p className="small" style={{ margin: 0 }} data-testid="audition-parent-answers">{t("audition.parentAnswers")}</p> : <div className="row" style={{ gap: 8 }}><button className="cta small" data-testid="audition-offer-accept" onClick={() => setOfferFor(c)}>{t("audition.offerYes")}</button><button className="ghost small" onClick={() => void respondOffer(c, false)}>{t("audition.decline")}</button></div>}</div>}
            {c.offer_status === "accepted" && <div className="small ok">{t("audition.offerAccepted", { team: c.offer_team_name })}</div>}
            {(() => { const tm = teams.find((x) => x.id === c.team_id); if (!tm || c.status === "declined" || c.status === "withdrawn") return null;
              const st = c.pay_due || (c.status === "accepted" && !tm.hidden) ? "published" : c.results_sent_at ? "answers" : stageOf(tm) === "signup" ? "signup" : "review";
              return <AuditionSteps stage={st} kind="dancer" />; })()}
            {c.status === "accepted" && hiddenTeam(c) && <p className="small ok" style={{ margin: 0 }} data-testid="audition-bound">{t("audition.boundLine")}</p>}
            {c.pay_due && <div className="offerbox" data-testid="audition-pay-card"><strong>{t("audition.payTitle", { team: c.team_name })}</strong><p className="small" style={{ margin: "4px 0 8px" }}>{t(parentAnswers(c) ? "audition.parentPays" : "audition.payBody")}</p>{!parentAnswers(c) && <button className="cta small" data-testid="audition-pay" onClick={() => setPaying(c)}>{t("audition.payBtn")}</button>}</div>}
            {c.status === "selected" && parentAnswers(c) && <p className="small" style={{ margin: 0 }} data-testid="audition-parent-answers">{t("audition.parentAnswers")}</p>}
            {c.status === "selected" && !parentAnswers(c) && <div className="row" style={{ gap: 8 }}><button className="cta small" data-testid="audition-accept" onClick={() => setAccepting(c)}>{t("audition.accept")}</button><button className="ghost small" onClick={() => void respond(c, false)}>{t("audition.decline")}</button></div>}
          </div>))}
      </ScrollList>
      {accepting && team && (
        <Sheet onClose={() => setAccepting(null)} eyebrow={t("audition.acceptEyebrow")} title={team.name}>
          {team.hidden ? <>
            <p className="small" style={{ margin: 0 }} data-testid="audition-binding">{t("audition.bindingIntro", { name: accepting.person_name, team: team.name })}</p>
            {team.price_full ? <p className="small muted" style={{ margin: 0 }}>{t("audition.bindingPrice", { price: team.price_full })}</p> : team.price_note ? <p className="small muted" style={{ margin: 0 }}>{team.price_note}</p> : null}
            <button className="cta" data-testid="audition-accept-confirm" onClick={() => void respond(accepting, true)}>{t("audition.bindingConfirm")}</button>
          </> : <>
            <p className="small" style={{ margin: 0 }}>{t("audition.acceptIntro", { name: accepting.person_name })}</p>
            {team.price_full ? <div className="field"><span>{t("pay.planLabel")}</span><PlanChips team={team} plan={plan} setPlan={setPlan} /></div> : <p className="small muted">{team.price_note}</p>}
            <button className="cta" data-testid="audition-accept-confirm" onClick={() => void respond(accepting, true)}>{t("audition.acceptConfirm")}</button>
          </>}
        </Sheet>
      )}
      {paying && payTeam && (
        <Sheet onClose={() => setPaying(null)} eyebrow={t("audition.payEyebrow")} title={payTeam.name}>
          <p className="small" style={{ margin: 0 }}>{t("audition.payIntro", { name: paying.person_name })}</p>
          {payTeam.price_full ? <div className="field"><span>{t("pay.planLabel")}</span><PlanChips team={payTeam} plan={plan} setPlan={setPlan} /></div> : <p className="small muted">{payTeam.price_note}</p>}
          <button className="cta" data-testid="audition-pay-confirm" onClick={() => void payNow(paying)}>{t("audition.payConfirm")}</button>
        </Sheet>
      )}
      {offerFor && (
        <Sheet onClose={() => setOfferFor(null)} eyebrow={t("audition.offerEyebrow")} title={offerFor.offer_team_name ?? ""}>
          <p className="small" style={{ margin: 0 }}>{t("audition.offerIntro", { name: offerFor.person_name, team: offerFor.offer_team_name })}</p>
          {offerTeam?.price_full ? <div className="field"><span>{t("pay.planLabel")}</span><PlanChips team={offerTeam} plan={plan} setPlan={setPlan} /></div> : offerTeam?.price_note ? <p className="small muted">{offerTeam.price_note}</p> : null}
          <button className="cta" data-testid="audition-offer-confirm" onClick={() => void respondOffer(offerFor, true)}>{t("audition.offerConfirm")}</button>
        </Sheet>
      )}
      {pay && <PaySheet kind="season" amount={pay.amount} reference={pay.reference} title={pay.title} onClose={() => setPay(null)} onPaid={async () => { await api.claimPaymentPaid(pay.id); say(t("pay.claimed")); setPay(null); }} />}
      <Toast msg={toast} />
    </div></>
  );
}
