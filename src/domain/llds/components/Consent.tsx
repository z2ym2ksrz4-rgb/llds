import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type Me, type Person } from "@/core/api";
import { useAuth } from "@/core/auth";
import { humanize } from "@/core/errors";
import { loc } from "../lib/time";

/** Who this login answers photo consent for: oneself (unless a parent supervises the login) and one's children. */
export const consentPeople = (me: Me): Person[] => [...(me.person.supervised_by ? [] : [me.person]), ...me.children];
export const consentPending = (me: Me) => consentPeople(me).some((p) => p.photo_consent == null);
const LATER = "llds_consent_later";   // "Senere": ask again tomorrow on this device
export const consentSnoozed = () => { try { const at = Number(JSON.parse(localStorage.getItem(LATER) ?? "null")?.at ?? 0); return Date.now() - at < 20 * 3600e3; } catch { return false; } };

function Choices({ people, value, onChange, disabled }: { people: Person[]; value: Record<string, boolean | null>; onChange: (id: string, ok: boolean) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="consent-list">
      {people.map((p) => (
        <div key={p.id} className="consent-row" data-testid="consent-row">
          <span className="grow">{p.first_name} {p.last_name}</span>
          <div className="seg2" role="group" aria-label={`${p.first_name} ${p.last_name}`}>
            <button type="button" disabled={disabled} aria-pressed={value[p.id] === true} className={value[p.id] === true ? "on" : ""} data-testid="consent-yes" onClick={() => onChange(p.id, true)}>{t("consent.yes")}</button>
            <button type="button" disabled={disabled} aria-pressed={value[p.id] === false} className={value[p.id] === false ? "on" : ""} data-testid="consent-no" onClick={() => onChange(p.id, false)}>{t("consent.no")}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** First login: may you (and your children) appear in pictures and videos shared inside the app? Shown after the tour, before the notification question. */
export function ConsentPrompt() {
  const { t } = useTranslation();
  const me = useAuth((s) => s.me); const phase = useAuth((s) => s.phase); const refresh = useAuth((s) => s.refresh); const viewAs = useAuth((s) => s.viewAs);
  const [show, setShow] = useState(false); const [val, setVal] = useState<Record<string, boolean | null>>({}); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const pending = !!me && consentPending(me);
  useEffect(() => {
    if (phase !== "ready" || !me || viewAs || !pending || consentSnoozed()) return;
    let tour: { state?: string } | null = null; try { tour = JSON.parse(localStorage.getItem("llds_tour") ?? "null"); } catch { /* ignore */ }
    const start = () => setShow(true);
    if (tour?.state) { const tm = setTimeout(start, 900); return () => clearTimeout(tm); }
    addEventListener("llds:tour-done", start); return () => removeEventListener("llds:tour-done", start);
  }, [phase, me?.person.id, viewAs, pending]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show || !me) return null;
  const people = consentPeople(me).filter((p) => p.photo_consent == null);
  const done = () => { setShow(false); dispatchEvent(new Event("llds:consent-done")); };
  const later = () => { try { localStorage.setItem(LATER, JSON.stringify({ at: Date.now() })); } catch { /* ignore */ } done(); };
  const save = async () => {
    setBusy(true); setErr(null);
    try { for (const p of people) await api.setPhotoConsent(p.id, val[p.id] === true); await refresh(); done(); }
    catch (e) { setErr(humanize(String((e as Error).message ?? e))); } finally { setBusy(false); }
  };
  const all = people.every((p) => val[p.id] != null);
  return (
    <div className="tour-bg" role="dialog" aria-modal="true" aria-labelledby="consent-title" data-testid="consent-prompt">
      <div className="tour-card center">
        <div className="eyebrow">{t("consent.eyebrow")}</div>
        <h2 className="display" id="consent-title">{t("consent.title")}</h2>
        <p className="muted">{t("consent.body")}</p>
        <Choices people={people} value={val} onChange={(id, ok) => setVal({ ...val, [id]: ok })} disabled={busy} />
        <p className="tiny muted">{t("consent.change")}</p>
        {err && <p className="error small" role="alert">{err}</p>}
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <button className="cta grow" disabled={!all || busy} data-testid="consent-save" onClick={() => void save()}>{t("common.save")}</button>
          <button className="ghost" disabled={busy} data-testid="consent-later" onClick={later}>{t("consent.later")}</button>
        </div>
      </div>
    </div>
  );
}

/** Min profil → "Billeder og video": see and change the answers at any time. */
export function ConsentSection() {
  const { t } = useTranslation();
  const me = useAuth((s) => s.me); const refresh = useAuth((s) => s.refresh);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  if (!me) return null;
  if (me.person.supervised_by && !me.children.length) return <div className="sec" data-testid="consent-section"><h2>{t("consent.title")}</h2><p className="small muted">{t("consent.parentDecides")}</p></div>;
  const people = consentPeople(me);
  const val = Object.fromEntries(people.map((p) => [p.id, p.photo_consent ?? null]));
  const last = people.map((p) => (p as Person & { photo_consent_at?: string | null }).photo_consent_at).filter(Boolean).sort().pop();
  const set = async (id: string, ok: boolean) => { setBusy(true); setErr(null); try { await api.setPhotoConsent(id, ok); await refresh(); } catch (e) { setErr(humanize(String((e as Error).message ?? e))); } finally { setBusy(false); } };
  return (
    <div className="sec" data-testid="consent-section"><h2>{t("consent.title")}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>{t("consent.body")}</p>
      <Choices people={people} value={val} onChange={(id, ok) => void set(id, ok)} disabled={busy} />
      {last && <p className="tiny muted" data-testid="consent-date">{t("consent.answered", { date: new Date(last).toLocaleDateString(loc(), { day: "numeric", month: "long", year: "numeric" }) })}</p>}
      {err && <p className="error small" role="alert">{err}</p>}
    </div>
  );
}
