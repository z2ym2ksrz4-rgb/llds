import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type Team } from "@/core/api";
import { useAuth } from "@/core/auth";
import { useNav } from "@/core/nav";
import { humanize } from "@/core/errors";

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
      <p className="tiny muted">{t("hidden.lockedStill")}</p>
      <div className="lockacts">
        <button type="button" className="cta" data-testid="locked-join" onClick={onJoin}>{t("hidden.join")}</button>
        <button type="button" className="ghost" onClick={() => setTab("rooms")}>{t("hidden.calendar")}</button>
        <button type="button" className="ghost" onClick={() => setTab("events")}>{t("hidden.events")}</button>
      </div>
    </div>
  );
}

/** Shown to the few who can see inside a hidden team – the team's trainers and administrators – so they know they work unseen. */
export function HiddenBanner({ team, toast, compact = false }: { team: Team; toast?: (m: string) => void; compact?: boolean }) {
  const { t } = useTranslation();
  const isAdmin = useAuth((s) => !!s.me?.person.is_admin);
  const refresh = useAuth((s) => s.refresh);
  const [ask, setAsk] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const publish = async () => {
    setBusy(true); setErr(null);
    try { await api.setTeamHidden(team.id, false); await refresh(); toast?.(t("hidden.published", { team: team.name })); setAsk(false); }
    catch (e) { setErr(humanize((e as Error).message)); } finally { setBusy(false); }
  };
  return (
    <div className={"hiddenbar" + (compact ? " compact" : "")} data-testid="team-hidden-banner" role="status">
      <span className="lockmark small"><LockIcon /></span>
      <div className="grow">
        <b>{t("hidden.barTitle")}</b>
        <p className="tiny">{t(isAdmin ? "hidden.barAdmin" : "hidden.barStaff")}</p>
        {isAdmin && !ask && <button type="button" className="ghost small" data-testid="team-publish" onClick={() => setAsk(true)}>{t("hidden.publish")}</button>}
        {isAdmin && ask && <div className="hiddenask">
          <p className="tiny">{t("hidden.publishAsk", { team: team.name })}</p>
          <div className="row"><button type="button" className="cta small" disabled={busy} data-testid="team-publish-confirm" onClick={() => void publish()}>{t("hidden.publishConfirm")}</button>
            <button type="button" className="ghost small" disabled={busy} onClick={() => setAsk(false)}>{t("common.cancel")}</button></div>
          {err && <p className="tiny err">{err}</p>}
        </div>}
      </div>
    </div>
  );
}
