import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api, type WebSignup, type PendingPerson, type Role, type Team, type InviteInput, type Member } from "@/core/api";
import { useAuth } from "@/core/auth";
import type { Person } from "@/core/api";
import { keeper, lookalikes } from "../lib/dupes";
import { humanize } from "@/core/errors";

type Draft = Record<string, { team_id: string; role: Role }[]>; // personId -> memberships

/** Admin → Brugere: approve self-registered people and put each (adult + children) on teams with a role. */
export function AdminUsers() {
  const { t } = useTranslation();
  const [allOpen, setAllOpen] = useState<Record<string, boolean>>({});
  const refresh = useAuth((s) => s.refresh);
  const [pending, setPending] = useState<PendingPerson[]>([]);
  const [web, setWeb] = useState<WebSignup[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [mergeAsk, setMergeAsk] = useState<string | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [draft, setDraft] = useState<Draft>({});
  const [admin, setAdmin] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => { const [p, tm, w] = await Promise.all([api.listPending(), api.listTeams(), api.listWebSignups().catch(() => [] as WebSignup[])]); setPending(p); setTeams(tm); setWeb(w); void api.listMembers().then(setMembers).catch(() => {});
    // pre-tick the teams people asked for (wished_teams holds team names from the website/app form) – Line only confirms
    setDraft((d) => { const next = { ...d }; const norm = (x: string) => x.toLowerCase().replace(/\s*\(.*?\)\s*/g, "").trim(); const pick = (pid: string, wished: string | null, isChild: boolean, wishedRoles: string[]) => { if (next[pid] || !wished) return; const parts = wished.split(/[·;,]| og /).map(norm).filter(Boolean); const hits = tm.filter((x) => parts.some((w) => w && (norm(x.name) === w || norm(x.name).startsWith(w)))); if (hits.length) next[pid] = hits.map((x) => ({ team_id: x.id, role: (!isChild && wishedRoles.includes("trainer") ? "trainer" : "dancer") as Role })); };
      for (const x of p) { if (!(x.wished_roles.includes("parent") && !x.wished_roles.includes("dancer"))) pick(x.id, x.wished_teams, false, x.wished_roles); for (const c of x.children) pick(c.id, c.wished_teams ?? null, true, []); } return next; }); };
  useEffect(() => { void load(); }, []);

  const toggle = (pid: string, team_id: string, role: Role) => setDraft((d) => {
    const cur = d[pid] ?? [];
    const has = cur.some((m) => m.team_id === team_id && m.role === role);
    return { ...d, [pid]: has ? cur.filter((m) => !(m.team_id === team_id && m.role === role)) : [...cur.filter((m) => m.team_id !== team_id), { team_id, role }] };
  });
  const roleOf = (pid: string, team_id: string) => (draft[pid] ?? []).find((m) => m.team_id === team_id)?.role ?? null;

  const approve = async (p: PendingPerson) => {
    setBusy(p.id);
    try {
      await api.approve(p.id, draft[p.id] ?? [], !!admin[p.id]);
      for (const c of p.children) await api.approve(c.id, draft[c.id] ?? []);
      setMsg(t("admin.approved", { name: p.first_name })); await load(); void refresh();
    } catch (x) { const m = String((x as Error).message ?? x); setMsg(m.includes("needs parent") ? t("admin.approveNeedsParent", { name: p.first_name }) : m.includes("too young") ? t("admin.approveTooYoung", { name: p.first_name }) : m.includes("parent needs child") ? t("admin.approveParentNeedsChild", { name: p.first_name }) : t("common.error") + ": " + m); }
    finally { setBusy(null); }
  };
  const reject = async (p: PendingPerson) => { setBusy(p.id); try { await api.reject(p.id); await load(); } finally { setBusy(null); } };

  const rolesFor = (isChild: boolean, wished: string[]): Role[] => isChild ? ["dancer"] : (["dancer", "trainer", "assistant"] as Role[]).filter((r) => wished.includes(r) || r === "dancer" || wished.includes("parent") === false);

  return (
    <section className="screen">
      <header className="topbar"><h1 className="display">{t("admin.users")}</h1></header>
      <p className="muted">{t("admin.usersIntro")}</p>
      {msg && <p className="ok" role="status">{msg}</p>}
      <InviteCard teams={teams} onDone={(name, mail) => { setMsg(mail === "sent" || mail === "queued" ? t("admin.invited", { name }) : t("admin.invitedNoMail", { name })); void refresh(); }} />
      {!pending.length && <div className="card"><p className="muted">{t("admin.noPending")}</p></div>}
      {pending.map((p) => { const ws = web.filter((w) => w.contact_id === p.id || w.dancer_id === p.id || p.children.some((c) => c.id === w.dancer_id)); return (
        <article className="card stack" key={p.id} data-testid="pending">
          {ws.map((w) => <div key={w.id} className="row between small" data-testid="web-signup" style={{ background: "var(--gold-soft)", borderRadius: 10, padding: "6px 10px" }}><span>🌐 {t("admin.webSignup")}: <b>{w.dancer_name}</b> → {w.team_name} · {w.plan === "rates" ? t("admin.plan.rates") : `${t(`admin.plan.${w.plan}`)} ${w.amount_dkk ?? "?"} kr.`}{w.note ? <div className="tiny">“{w.note}”</div> : null}</span>
            {w.status === "paid" ? <span className="chip ok small">{t("shop.status.paid")}</span> : <button className={"chip small" + (w.claimed_paid_at ? " warn" : "")} onClick={async () => { await api.setWebSignupStatus(w.id, "paid"); await load(); }}>{w.claimed_paid_at ? t("shop.status.claimed") + " · " + t("events.markPaid") : t("events.markPaid")}</button>}</div>)}
          <div className="row between">
            <div><strong>{p.first_name} {p.last_name}</strong><div className="tiny">{p.email} · {p.phone}{p.birth_year ? ` · ${p.birth_year}` : ""}</div></div>
            <span className="chip warn">{t("admin.pending")}</span>
          </div>
          {lookalikes(p, members).filter((o) => o.status === "approved").map((o) => { const key = p.id + o.id; const [keep, drop] = keeper(p as Person, o as Person); const nm = (x: Person) => `${x.first_name} ${x.last_name}`.trim(); return (
            <div key={o.id} className="card stack warnbox" data-testid="pending-dupe">
              <span className="small"><b>{t("admin.dupeTitle", { name: nm(o) })}</b> {t("admin.dupeBody", { teams: o.memberships.length, login: o.user_id ? t("admin.mergeHasLogin") : t("admin.mergeNoLogin"), email: o.email ?? "–" })}</span>
              {mergeAsk === key ? <div className="row"><button className="cta grow" disabled={busy === p.id} data-testid="pending-merge-go" onClick={async () => { setBusy(p.id); try { await api.mergePerson(keep.id, drop.id); setMsg(t("admin.mergeDone", { name: nm(keep) })); setMergeAsk(null); await load(); void refresh(); } catch (x) { setMsg(humanize(String((x as Error).message ?? x))); } finally { setBusy(null); } }}>{t("admin.mergeGo", { drop: nm(drop), keep: nm(keep) })}</button><button className="ghost" onClick={() => setMergeAsk(null)}>{t("common.cancel")}</button></div>
                : <button className="chip" style={{ justifySelf: "start" }} data-testid="pending-merge" onClick={() => setMergeAsk(key)}>{t("admin.dupeSame")}</button>}
            </div>); })}
          <div className="tiny">{t("admin.wished")}: {p.wished_roles.map((r) => t(`roles.${r}`)).join(", ")}{p.wished_teams ? ` · ${p.wished_teams}` : ""}</div>

          {[{ person: p, isChild: false }, ...p.children.map((c) => ({ person: c, isChild: true }))].map(({ person, isChild }) => (
            <div key={person.id} className="assign">
              <div className="eyebrow">{isChild ? t("admin.child", { name: person.first_name, year: person.birth_year }) : t("admin.adult", { name: person.first_name })}</div>
              {!isChild && p.wished_roles.includes("parent") && !p.wished_roles.some((r) => r !== "parent") && <p className="tiny">{t("admin.parentOnly")}</p>}
              {(() => { const chosen = teams.filter((tm) => roleOf(person.id, tm.id)); const rest = teams.filter((tm) => !roleOf(person.id, tm.id)); const key = person.id; const openAll = allOpen[key] ?? chosen.length === 0;
                const row = (tm: Team) => { const r = roleOf(person.id, tm.id); return (
                    <div key={tm.id} className={"teamrow" + (r ? " on" : "")}>
                      <span className="grow">{tm.name}<span className="tiny"> · {tm.level}</span></span>
                      <div className="chips tight">
                        {rolesFor(isChild, p.wished_roles).map((role) => (
                          <button key={role} className={"chip small" + (r === role ? " on" : "")} onClick={() => toggle(person.id, tm.id, role)}>{t(`roles.${role}`)}</button>
                        ))}
                      </div>
                    </div>
                  ); };
                // the teams already chosen (the ones the person asked for) first; every other team behind one fold – not 30 rows of chips per person
                return (<div className="teamgrid" data-testid="assign-teams">
                  {chosen.map(row)}
                  {rest.length > 0 && <button type="button" className="linklike small" style={{ justifySelf: "start", minHeight: 40 }} data-testid="assign-more" onClick={() => setAllOpen({ ...allOpen, [key]: !openAll })}>{openAll ? t("admin.hideOtherTeams") : t("admin.addOtherTeam", { n: rest.length })}</button>}
                  {openAll && rest.map(row)}
                </div>); })()}
            </div>
          ))}
          {!p.children.length && <label className="check"><input type="checkbox" checked={!!admin[p.id]} onChange={(e) => setAdmin({ ...admin, [p.id]: e.target.checked })} /> {t("admin.makeAdmin")}</label>}
          <div className="row">
            <button className="cta grow" disabled={busy === p.id} onClick={() => void approve(p)}>{t("admin.approve")}</button>
            <button className="ghost danger" disabled={busy === p.id} onClick={() => void reject(p)}>{t("admin.reject")}</button>
          </div>
        </article>
      ); })}
    </section>
  );
}


type ChildDraft = { first_name: string; birth_date: string; team_id: string };

/** Admin → Brugere → "Inviter til appen": create an adult (parent or dancer/trainer) with optional children, all approved, welcome mail with the app link. */
function InviteCard({ teams, onDone }: { teams: Team[]; onDone: (name: string, mail: string | null) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ first_name: "", last_name: "", email: "", phone: "", is_parent: true, message: "" });
  const [adult, setAdult] = useState<{ team_id: string; role: Role }[]>([]);
  const [kids, setKids] = useState<ChildDraft[]>([]);          // new children to create
  const [linked, setLinked] = useState<string[]>([]);           // existing dancers to link
  const [pick, setPick] = useState(false); const [q, setQ] = useState("");
  const [people, setPeople] = useState<Member[]>([]);
  useEffect(() => { if (pick && !people.length) void api.listMembers().then(setPeople).catch(() => setPeople([])); }, [pick, people.length]);
  const candidates = useMemo(() => {
    if (!pick) return [];
    const qq = q.trim().toLowerCase();
    const list = people.filter((x) => !x.is_admin && !linked.includes(x.id) && (!qq || `${x.first_name} ${x.last_name}`.toLowerCase().includes(qq)));
    const rank = (x: Member) => (x.memberships.some((m) => m.role === "dancer") ? 0 : 1) * 10000 - (x.birth_year ?? 1500);
    return list.sort((a, b) => rank(a) - rank(b) || a.first_name.localeCompare(b.first_name, "da")).slice(0, qq ? 12 : 8);
  }, [pick, q, people, linked]);
  const teamName = (id: string) => teams.find((x) => x.id === id)?.name ?? "";
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggleAdult = (team_id: string, role: Role) => setAdult((cur) => { const has = cur.some((m) => m.team_id === team_id && m.role === role); return has ? cur.filter((m) => !(m.team_id === team_id && m.role === role)) : [...cur.filter((m) => m.team_id !== team_id), { team_id, role }]; });
  const setKid = (i: number, patch: Partial<ChildDraft>) => setKids((ks) => ks.map((k, j) => (j === i ? { ...k, ...patch } : k)));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    const children = f.is_parent ? [
      ...linked.map((id) => { const c = people.find((x) => x.id === id)!; return { id, first_name: c.first_name, birth_date: c.birth_date ?? "", memberships: c.memberships.filter((m) => m.role === "dancer").map((m) => ({ team_id: m.team_id, role: "dancer" as Role })) }; }),
      ...kids.filter((k) => k.first_name.trim()).map((k) => ({ first_name: k.first_name.trim(), birth_date: k.birth_date, memberships: k.team_id ? [{ team_id: k.team_id, role: "dancer" as Role }] : [] })),
    ] : [];
    if (!adult.length && !children.some((c) => c.memberships.length)) { setErr(t("admin.inviteNeedTeam")); return; }
    const input: InviteInput = { first_name: f.first_name.trim(), last_name: f.last_name.trim(), email: f.email.trim(), phone: f.phone.trim(), is_parent: f.is_parent, memberships: adult, children, message: f.message.trim() || null };
    setBusy(true);
    try { const pid = await api.invitePerson(input); const mail = await api.lastMailStatus(pid).catch(() => null); onDone(input.first_name, mail); setOpen(false); setF({ first_name: "", last_name: "", email: "", phone: "", is_parent: true, message: "" }); setAdult([]); setKids([]); setLinked([]); }
    catch (x) { const m = String((x as Error).message || ""); setErr(m.includes("exists") ? t("admin.inviteExists") : m); }
    finally { setBusy(false); }
  };
  return (
    <article className="card stack" data-testid="invite">
      <div className="row between"><div><strong>{t("admin.invite")}</strong><div className="tiny">{t("admin.inviteSub")}</div></div><button className="chip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "–" : "+"}</button></div>
      {open && <form className="stack" onSubmit={submit}>
        <div className="seg2"><button type="button" className={f.is_parent ? "on" : ""} onClick={() => setF({ ...f, is_parent: true })}>{t("admin.inviteParent")}</button><button type="button" className={!f.is_parent ? "on" : ""} onClick={() => setF({ ...f, is_parent: false })}>{t("admin.inviteDancer")}</button></div>
        <div className="grid2"><label>{t("register.firstName")}<input required value={f.first_name} onChange={(e) => setF({ ...f, first_name: e.target.value })} /></label><label>{t("register.lastName")}<input value={f.last_name} onChange={(e) => setF({ ...f, last_name: e.target.value })} /></label></div>
        <div className="grid2"><label>E-mail<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label><label>{t("register.phone")}<input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label></div>
        {!f.is_parent && <div className="assign"><div className="eyebrow">{t("admin.inviteTeam")}</div><div className="teamgrid">{teams.map((tm) => { const r = adult.find((m) => m.team_id === tm.id)?.role ?? null; return (
          <div key={tm.id} className={"teamrow" + (r ? " on" : "")}><span className="grow">{tm.name}<span className="tiny"> · {tm.level}</span></span><div className="chips tight">{(["dancer", "trainer", "assistant"] as Role[]).map((role) => <button key={role} type="button" className={"chip small" + (r === role ? " on" : "")} onClick={() => toggleAdult(tm.id, role)}>{t(`roles.${role}`)}</button>)}</div></div>); })}</div></div>}
        {f.is_parent && <div className="assign"><div className="eyebrow">{t("admin.inviteChildren")}</div>
          <p className="tiny muted" style={{ margin: "2px 0 6px" }}>{t("admin.inviteChildrenHint")}</p>
          <div className="checklist" data-testid="invite-kids">
            {linked.map((id) => { const c = people.find((x) => x.id === id); if (!c) return null; return <div key={id} className="checkrow kidrow on static"><span className="box" aria-hidden>✓</span><span className="grow"><span className="lbl">{c.first_name} {c.last_name}</span><span className="tiny">{[c.birth_year ? String(c.birth_year) : null, c.memberships.filter((m) => m.role === "dancer").map((m) => teamName(m.team_id)).join(" · ") || t("admin.noTeams")].filter(Boolean).join(" · ")}</span></span><span className="acts"><button type="button" className="chip small danger" aria-label={t("admin.removeDraft")} onClick={() => setLinked((l) => l.filter((x) => x !== id))}>×</button></span></div>; })}
            {kids.map((k, i) => <div key={i} className="card stack newkid" data-testid="invite-newkid">
              <div className="head"><span className="eyebrow">{t("admin.newChild")}</span><button type="button" className="ghost small" onClick={() => setKids((ks) => ks.filter((_, j) => j !== i))}>{t("admin.removeDraft")}</button></div>
              <div className="grid2"><label>{t("admin.inviteChildName")}<input value={k.first_name} onChange={(e) => setKid(i, { first_name: e.target.value })} autoFocus={!k.first_name} /></label><label>{t("admin.inviteBirth")}<input type="date" value={k.birth_date} onChange={(e) => setKid(i, { birth_date: e.target.value })} /></label></div>
              <div className="tiny muted">{t("admin.dancerOn")} <span className="muted">· {t("admin.optional")}</span></div>
              <div className="chips tight wrap">{[...teams].sort((a, b) => a.name.localeCompare(b.name, "da")).map((tm) => <button key={tm.id} type="button" className={"chip small" + (k.team_id === tm.id ? " on" : "")} onClick={() => setKid(i, { team_id: k.team_id === tm.id ? "" : tm.id })}>{tm.name}</button>)}</div>
            </div>)}
            {!linked.length && !kids.length && !pick && <p className="tiny muted" style={{ margin: "4px 0" }}>{t("admin.noChildrenYet")}</p>}
          </div>
          {!pick && <div className="kidactions">
            <button type="button" className="chip" data-testid="invite-pick-open" onClick={() => setPick(true)}>{t("admin.pickExisting")}</button>
            <button type="button" className="chip" data-testid="invite-new-open" onClick={() => setKids((ks) => [...ks, { first_name: "", birth_date: "", team_id: "" }])}>+ {t("admin.newChild")}</button>
          </div>}
          {pick && <div className="card stack kidpick" style={{ marginTop: 8 }} data-testid="invite-pick">
            <div className="head row between"><span className="eyebrow">{t("admin.pickExisting")}</span><button type="button" className="ghost small" onClick={() => { setPick(false); setQ(""); }}>{t("common.cancel")}</button></div>
            <input placeholder={t("admin.findChild")} value={q} onChange={(e) => setQ(e.target.value)} autoFocus data-testid="invite-kid-search" />
            <div className="list">{candidates.map((c) => <button key={c.id} type="button" className="item" onClick={() => { setLinked((l) => [...l, c.id]); setQ(""); setPick(false); }}><span className="grow">{c.first_name} {c.last_name}<div className="tiny">{[c.birth_year ? String(c.birth_year) : null, c.memberships.filter((m) => m.role === "dancer").map((m) => teamName(m.team_id)).join(" · ") || t("admin.noTeams"), c.parents.length ? `${t("admin.parents")}: ${c.parents.map((g) => g.first_name).join(", ")}` : null].filter(Boolean).join(" · ")}</div></span><span className="gold">+</span></button>)}
              {!candidates.length && <p className="tiny muted" style={{ margin: "6px 0" }}>{people.length ? t("admin.noMatch") : "…"}</p>}</div>
          </div>}
        </div>}
        <label>{t("admin.inviteMessage")}<textarea rows={2} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="primary" type="submit" disabled={busy}>{t("admin.inviteSend")}</button>
      </form>}
    </article>
  );
}
