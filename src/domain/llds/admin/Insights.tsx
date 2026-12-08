import type { ClientError } from "@/core/api";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type Feedback, type Insights, type StorageUsage } from "@/core/api";
import { ScrollList } from "../components/ScrollList";
import { ago, loc } from "../lib/time";

const MOOD: Record<Feedback["mood"], string> = { love: "😍", ok: "🙂", meh: "😕" };

/** Admin → App insights: who uses the app (live / active / never / inactive), members without a team, social activity, and the feedback list. */
export function InsightsPage() {
  const { t } = useTranslation();
  const [errs, setErrs] = useState<ClientError[]>([]);
  useEffect(() => { void api.listClientErrors().then(setErrs).catch(() => setErrs([])); }, []);
  const [d, setD] = useState<Insights | null>(null);
  const [st, setSt] = useState<StorageUsage | null>(null);
  useEffect(() => { void api.storageUsage().then(setSt).catch(() => setSt(null)); }, []);
  const [fb, setFb] = useState<Feedback[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const [i, f] = await Promise.all([api.appInsights(), api.listFeedback().catch(() => [] as Feedback[])]); setD(i); setFb(f); setErr(null); }
    catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const tile = (n: number, label: string, hot = false) => <div className={"tile6" + (hot && n ? " hot" : "")}><b>{n}</b><span>{label}</span></div>;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(loc(), { day: "numeric", month: "short" });
  return (
    <section className="screen" data-testid="insights">
      <header className="topbar"><h1 className="display">{t("insights.title")}</h1></header>
      <p className="muted small">{t("insights.intro")}</p>
      {err && <p className="small" style={{ color: "var(--danger)" }}>{/function|does not exist/i.test(err) ? t("insights.needsMigration") : err}</p>}
      {d && (<>
        {st && (() => { const GB = 1024 ** 3; const pct = st.limit_bytes ? Math.min(100, (st.bytes / st.limit_bytes) * 100) : 0; const gb = (n: number) => (n / GB).toLocaleString(loc(), { maximumFractionDigits: n / GB < 10 ? 2 : 1 });
          return <div className="sec"><h2>{t("insights.storage")}</h2>
            <div className={"card usage" + (pct >= 95 ? " crit" : pct >= 80 ? " warn" : "")} data-testid="insights-storage">
              <div className="row between"><strong style={{ fontWeight: 500 }}>{t("insights.storageUsed", { used: gb(st.bytes), limit: gb(st.limit_bytes) })}</strong><span className="small">{pct < 1 && st.bytes > 0 ? "<1" : Math.round(pct)} %</span></div>
              <div className="usagebar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label={t("insights.storage")}><i style={{ width: `${Math.max(pct, st.bytes ? 1 : 0)}%` }} /></div>
              <div className="tiny muted">{t("insights.storageSplit", { files: st.files, video: gb(st.video_bytes), image: gb(st.image_bytes) })}</div>
              {pct >= 80 && <p className="small" data-testid="storage-warning" style={{ margin: "6px 0 0" }}>{t(pct >= 95 ? "insights.storageCrit" : "insights.storageWarn")}</p>}
              <p className="tiny muted" style={{ margin: "6px 0 0" }}>{t("insights.storageNote")}</p>
            </div>
            {st.mails_24h != null && <div className="card usage" data-testid="insights-mail" style={{ marginTop: 8 }}>
              <div className="row between"><strong style={{ fontWeight: 500 }}>{t("insights.mailUsed", { n: st.mails_24h, limit: st.mail_limit_day ?? 100 })}</strong></div>
              <div className="usagebar" role="progressbar" aria-valuemin={0} aria-valuemax={st.mail_limit_day ?? 100} aria-valuenow={st.mails_24h} aria-label={t("insights.mailUsed", { n: st.mails_24h, limit: st.mail_limit_day ?? 100 })}><i style={{ width: `${Math.min(100, (st.mails_24h / (st.mail_limit_day ?? 100)) * 100)}%` }} /></div>
              <p className="tiny muted" style={{ margin: 0 }}>{t("insights.mailNote")}</p>
            </div>}</div>; })()}
        <div className="sec"><h2>{t("insights.users")}</h2>
          <div className="card tiles6" data-testid="insights-users">
            {tile(d.members, t("insights.members"))}{tile(d.with_login, t("insights.withLogin"))}{tile(d.live_24h, t("insights.live24"), true)}
            {tile(d.active_7d, t("insights.active7"))}{tile(d.never_logged_in, t("insights.never"), true)}{tile(d.inactive_30d, t("insights.inactive"), true)}
          </div>
        </div>
        {d.no_team_list.length > 0 && <div className="sec"><h2>{t("insights.noTeam")} · {d.no_team}</h2><p className="tiny muted" style={{ marginTop: 0 }}>{t("insights.noTeamSub")}</p>
          <ScrollList testId="insights-noteam">{d.no_team_list.map((p) => <div key={p.id} className="item"><span className="grow">{p.name}</span></div>)}</ScrollList></div>}
        {d.never_list.length > 0 && <div className="sec"><h2>{t("insights.never")} · {d.never_logged_in}</h2><p className="tiny muted" style={{ marginTop: 0 }}>{t("insights.neverSub")}</p>
          <ScrollList testId="insights-never">{d.never_list.map((p) => <div key={p.id} className="item"><span className="grow">{p.name}</span><span className="tiny">{t("insights.since")} {fmt(p.since)}</span></div>)}</ScrollList></div>}
        {d.inactive_list.length > 0 && <div className="sec"><h2>{t("insights.inactive")} · {d.inactive_30d}</h2>
          <ScrollList testId="insights-inactive">{d.inactive_list.map((p) => <div key={p.id} className="item"><span className="grow">{p.name}</span><span className="tiny">{t("insights.lastSeen")} {fmt(p.last)}</span></div>)}</ScrollList></div>}
        <div className="sec"><h2>{t("insights.social")}</h2><p className="tiny muted" style={{ marginTop: 0 }}>{t("insights.last30")}</p>
          <div className="card tiles6" data-testid="insights-social">
            {tile(d.posts_30d, t("insights.posts"))}{tile(d.comments_30d, t("insights.comments"))}{tile(d.messages_30d, t("insights.messages"))}
            {tile(d.threads_30d, t("insights.threads"))}{tile(d.bookings_30d, t("insights.bookings"))}{tile(d.absences_30d, t("insights.absences"))}
          </div>
        </div>
      </>)}
      <div className="sec" data-testid="insights-errors"><h2>{t("insights.errors")} · {errs.length}</h2><p className="tiny muted" style={{ marginTop: 0 }}>{t("insights.errorsSub")}</p>
        {errs.length ? <div className="card list">{errs.slice(0, 20).map((e) => <details key={e.id} className="item" style={{ display: "block" }}><summary className="small">{new Date(e.created_at).toLocaleString(loc())} · {e.message}</summary><pre className="tiny" style={{ whiteSpace: "pre-wrap", margin: "6px 0 0" }}>{[e.url, e.app_version, e.ua, e.stack].filter(Boolean).join("\n")}</pre></details>)}</div> : <p className="muted small" style={{ margin: 0 }}>{t("insights.errorsNone")}</p>}
      </div>
      <div className="sec"><h2>{t("insights.feedback")} · {fb.length}</h2><p className="tiny muted" style={{ marginTop: 0 }}>{t("insights.feedbackSub")}</p>
        {fb.length === 0 ? <p className="muted small">{t("insights.noFeedback")}</p> : (
          <ScrollList testId="insights-feedback" rows={5}>
            {fb.map((f) => <div key={f.id} className={"item" + (f.read_at ? "" : " unread")} data-testid="feedback-row">
              <span className="avatar small">{MOOD[f.mood]}</span>
              <span className="grow"><div><b>{f.person_name ?? t("insights.anonymous")}</b> <span className="tiny">· {ago(f.created_at)}{f.context ? ` · ${f.context}` : ""}</span></div><div className="small" style={{ whiteSpace: "pre-wrap" }}>{f.body}</div></span>
              {!f.read_at && <button type="button" className="chip small" onClick={async () => { await api.markFeedbackRead(f.id); await load(); }}>{t("insights.markRead")}</button>}
            </div>)}
          </ScrollList>)}
      </div>
    </section>
  );
}
