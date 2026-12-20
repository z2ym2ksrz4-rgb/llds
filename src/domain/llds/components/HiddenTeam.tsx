import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type AuditionCandidate, type Team } from "@/core/api";
import { useNav } from "@/core/nav";
import { humanize } from "@/core/errors";
import { Sheet } from "./Sheet";
import { AuditionSteps } from "./AuditionSteps";
import { stageOf } from "../lib/audition";

export const LockIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.2" /><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" /><circle cx="12" cy="15.4" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

/** What a dancer or parent meets instead of the team page while the team is in audition mode: nothing from inside the team. */
export function LockedTeam({ team, onJoin }: { team: Team; onJoin: () => void }) {
  const { t } = useTranslation();
  const setTab = useNav((s) => s.setTab);
  return (
    <div className="lockcard" data-testid="team-locked">
      <span className="lockmark"><LockIcon size={26} /></span>
      <span className="eyebrow gold">{t("hidden.eyebrow")}</span>
      <h2 className="display">{t("hidden.lockedTitle")}</h2>
      <p>{t("hidden.lockedBody", { team: team.name })}</p>
      {stageOf(team) !== "none" && <AuditionSteps stage={stageOf(team)} kind="dancer" />}
      {stageOf(team) !== "none" && <p className="small" data-testid="locked-stage">{t(`stage.dancerLine.${stageOf(team)}`)}</p>}
      <p className="tiny muted">{t(team.admission === "audition" && team.audition_open ? "hidden.lockedStillAudition" : "hidden.lockedStill")}</p>
      <div className="lockacts">
        {team.admission === "audition" && team.audition_open && <button type="button" className="cta" data-testid="locked-join" onClick={onJoin}>{t("audition.joinTitle")}</button>}
        <button type="button" className="ghost" onClick={() => setTab("rooms")}>{t("hidden.calendar")}</button>
        <button type="button" className="ghost" onClick={() => setTab("events")}>{t("hidden.events")}</button>
      </div>
    </div>
  );
}

/** Shown to the few who can see inside a hidden team – the team's trainers and administrators – so they know they work unseen. */
export function HiddenBanner({ team, compact = false }: { team: Team; toast?: (m: string) => void; compact?: boolean }) {
  const { t } = useTranslation();
  const st = stageOf(team);
  return (
    <div className={"hiddenbar" + (compact ? " compact" : "")} data-testid="team-hidden-banner" role="status">
      <span className="lockmark small"><LockIcon /></span>
      <div className="grow">
        <b>{t("hidden.barTitle")}{st !== "none" ? " · " + t(`stage.chip.${st}`) : ""}</b>
        <p className="tiny">{t("hidden.barBody")}</p>
        <button type="button" className="ghost small" data-testid="banner-open-audition" onClick={() => dispatchEvent(new CustomEvent("llds:open-audition", { detail: team.id }))}>{t("stage.openProcess")}</button>
      </div>
    </div>
  );
}

type PublishResult = { removed: number; pay_requests: number };
export function publishMsg(t: (k: string, o?: Record<string, unknown>) => string, team: string, r: PublishResult): string {
  return [t("hidden.published", { team }), r.removed ? t("hidden.publishedLeft", { n: r.removed }) : "", r.pay_requests ? t("hidden.publishedPay", { n: r.pay_requests }) : ""].filter(Boolean).join(" · ");
}

/** Administrator: publish a hidden team. One overview before the button: who has accepted (they come on the team and get the
 *  payment request), who has not answered yet, and which current dancers leave the team (untick to keep one). */
export function PublishSheet({ team, onClose, onDone }: { team: Team; onClose: () => void; onDone: (r: PublishResult) => void | Promise<void> }) {
  const { t } = useTranslation();
  type Leaver = { person_id: string; name: string; reason: "not_selected" | "no_answer" };
  const [list, setList] = useState<Leaver[] | null>(null); const [cands, setCands] = useState<AuditionCandidate[]>([]);
  const [keep, setKeep] = useState<Set<string>>(new Set()); const [reqPay, setReqPay] = useState(true); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { let on = true;
    void api.listAuditionCandidates(team.id).then((cs) => { if (on) setCands(cs.filter((c) => (c as { current_round?: boolean }).current_round !== false)); }).catch(() => {});
    api.auditionLeavers(team.id).then((l) => { if (on) setList(l); }).catch((e) => { if (on) { setList([]); setErr(humanize((e as Error).message)); } }); return () => { on = false; }; }, [team.id]);
  const accepted = cands.filter((c) => c.status === "accepted"); const waiting = cands.filter((c) => c.status === "selected" && !!c.results_sent_at);
  const leaving = (list ?? []).filter((x) => !keep.has(x.person_id)).length;
  const go = async () => { setBusy(true); setErr(null);
    try { await onDone(await api.publishTeam(team.id, (list ?? []).filter((x) => !keep.has(x.person_id)).map((x) => x.person_id), reqPay)); }
    catch (e) { setErr(humanize((e as Error).message)); } finally { setBusy(false); } };
  return (
    <Sheet onClose={onClose} eyebrow={t("hidden.publish")} title={team.name}>
      <p className="small" style={{ margin: 0 }}>{t("hidden.publishAsk", { team: team.name })}</p>
      {list === null && <p className="small muted">{t("common.loading")}</p>}
      {!!accepted.length && <div className="field" data-testid="publish-accepted"><span>{t("hidden.acceptedTitle", { n: accepted.length })}</span><p className="small" style={{ margin: 0 }}>{accepted.map((c) => c.person_name).join(", ")}</p></div>}
      {!!waiting.length && <div className="field" data-testid="publish-waiting"><span>{t("hidden.waitingTitle", { n: waiting.length })}</span><p className="small" style={{ margin: 0 }}>{waiting.map((c) => c.person_name).join(", ")}</p><p className="tiny muted" style={{ margin: "4px 0 0" }}>{t("hidden.waitingHint")}</p></div>}
      {!!list?.length && <div className="field" data-testid="publish-leavers"><span>{t("hidden.leaversTitle", { count: leaving })}</span>
        <p className="tiny muted" style={{ margin: "0 0 6px" }}>{t("hidden.leaversHint")}</p>
        <div className="card list">{list.map((x) => <label key={x.person_id} className="checkrow" data-testid="publish-leaver"><input type="checkbox" checked={!keep.has(x.person_id)} onChange={(e) => { const k = new Set(keep); if (e.target.checked) k.delete(x.person_id); else k.add(x.person_id); setKeep(k); }} /><span>{x.name}{x.reason === "no_answer" && <small className="tiny muted"> · {t("hidden.noAnswer")}</small>}</span></label>)}</div></div>}
      {list && !list.length && !accepted.length && !waiting.length && <p className="tiny muted" data-testid="publish-nobody">{t("hidden.leaversNone")}</p>}
      {!!accepted.length && <label className="check" data-testid="publish-request-pay"><input type="checkbox" checked={reqPay} onChange={(e) => setReqPay(e.target.checked)} /> <span>{t("hidden.requestPay", { n: accepted.length })}<small className="tiny muted" style={{ display: "block" }}>{t("hidden.requestPayHint")}</small></span></label>}
      {err && <p className="tiny err">{err}</p>}
      <button type="button" className="cta" disabled={busy || list === null} data-testid="team-publish-confirm" onClick={() => void go()}>{t(leaving ? "hidden.publishConfirmLeft" : "hidden.publishConfirm", { count: leaving })}</button>
    </Sheet>
  );
}
