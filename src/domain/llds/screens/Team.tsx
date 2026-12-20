import { SEASON_END } from "../lib/time";
import { CalendarAdd } from "../components/CalendarAdd";
import { teamCalItems } from "../lib/calendar";
import { useCallback, useEffect, useState } from "react";
import { HeroMedia, isSitePhoto } from "../components/PhotoHero";
import { useTranslation } from "react-i18next";
import { api, type TeamDancer, type TeamStaff, type Message, type Absence, type Event, type Member, type PersonBadge, type Result, type Session } from "@/core/api";
import { resolveImage } from "../lib/catalog";
import { aboutImage, teamAccent, focusStyle } from "../lib/art";
import { useScene } from "../components/Scene";
import { HiddenBanner, LockedTeam } from "../components/HiddenTeam";
import { JoinTeam } from "./Payments";
import { teamShut } from "@/core/api";
import { Empty } from "../components/Empty";
import { AuditionAdmin } from "./Audition";
import { confetti } from "../lib/confetti";
import { EmblemRow, EmblemSheet, GiveEmblemSheet } from "../components/Emblems";
import { useAuth } from "@/core/auth";
import { useNav } from "@/core/nav";
import { TeamPicker } from "../components/TeamPicker";
import { SessionSheet } from "../components/SessionSheet";
import { TabNews } from "../components/TabNews";
import { Avatar } from "../components/Profile";
import { Sheet, Toast } from "../components/Sheet";
import { MessageComposer } from "../components/Messages";
import { TeamStream } from "../components/TeamStream";
import { ScrollList } from "../components/ScrollList";
import { GalleryPicker } from "../components/TeamCarousel";
import { MediaLibrary } from "../components/ImagePicker";
import { CATALOG } from "../lib/catalog";
import { humanize } from "@/core/errors";

const ImgIcon = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="10.5" r="1.6" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></svg>;
import { TopRight } from "../components/ProfileMenu";
import { Folders } from "./Folders";
import { Choreo } from "./Choreo";
import { Formations } from "./Formations";
import { Notes } from "./Notes";
import { MILESTONE_IDEAS } from "../lib/milestones";
import { artForCategory } from "../lib/art";
import { addDays, ageOf, ago, dateLabel, DAY_LONG, hm, loc, startOfDay } from "../lib/time";

type Page = "team" | "folders" | "choreo" | "formations" | "notes" | "dancers" | "audition";

/** "Mit hold" like the demo: photo hero, four tiles, next events, trophy shelf, then feed, trainings and (staff) roster. */
export function TeamScreen() {
  const { t } = useTranslation();
  const me = useAuth((s) => s.me)!;
  const viewing = useAuth((s) => s.viewing)!;
  const teamId = useAuth((s) => s.teamId);
  const roleOn = useAuth((s) => s.roleOn);
  const team = me.teams.find((x) => x.id === teamId);
  const staff = me.person.is_admin || (teamId != null && me.memberships.some((m) => m.person_id === me.person.id && m.team_id === teamId && m.role !== "dancer"));
  const [page, setPage] = useState<Page>("team");
  const heroUrl = team ? resolveImage(team.cover_url) ?? resolveImage(team.photos?.[0] ?? null) ?? artForCategory(team.category) : null;
  const shut = teamShut(me, teamId);          // audition mode and I am not one of the team's trainers: nothing from inside the team is shown
  const [joinOpen, setJoinOpen] = useState(false);
  useScene(page === "team" && !shut ? heroUrl : null);
  useEffect(() => { const f = (e: globalThis.Event) => { if ((e as CustomEvent<string>).detail === teamId) setPage("audition"); }; addEventListener("llds:open-audition", f); return () => removeEventListener("llds:open-audition", f); }, [teamId]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [roster, setRoster] = useState<{ staff: TeamStaff[]; dancers: TeamDancer[] }>({ staff: [], dancers: [] });   // names only – what dancers/parents may see
  const [events, setEvents] = useState<Event[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [stats, setStats] = useState<{ videos: number; media: number; formations: number; dancers: number; folders?: number }>({ videos: 0, media: 0, formations: 0, dancers: 0 });
  const [open, setOpen] = useState<Session | null>(null);
  const [compose, setCompose] = useState(false);
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [award, setAward] = useState<Member | null>(null);
  const setTab = useNav((s) => s.setTab);
  const [badges, setBadges] = useState<PersonBadge[]>([]);
  const [giveTo, setGiveTo] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);   // trainer/admin: take a dancer off this team (no deletion)
  const canRemove = me.person.is_admin || (teamId != null && me.memberships.some((m) => m.person_id === me.person.id && m.team_id === teamId && m.role === "trainer"));
  const lead = canRemove;   // trainer/admin runs the team; an assistant (often 16) gets the light staff view: attendance, lesson plan, messages – no editing of the team's profile, media or messages
  const assistantOnly = staff && !lead;
  const [openBadge, setOpenBadge] = useState<PersonBadge | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false); const [imgEdit, setImgEdit] = useState<"cover" | "about" | null>(null); const [readyHidden, setReadyHidden] = useState(() => { try { return !!localStorage.getItem("llds_ready_" + (teamId ?? "")); } catch { return false; } }); const refreshMe = useAuth((x) => x.refresh);
  const [awardTitle, setAwardTitle] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };

  const load = useCallback(async () => {
    if (!teamId) return;
    const from = startOfDay(new Date());
    const [s, ev, rs, st, bd] = await Promise.all([api.listSessions(from.toISOString(), addDays(from, 28).toISOString()), api.listEvents(), api.listResults(teamId), api.teamStats(teamId), api.listPersonBadges({ teamId })]);
    const mine = s.filter((x) => x.team_id === teamId);
    setSessions(mine); setEvents(ev.filter((e) => !e.team_ids.length || e.team_ids.includes(teamId))); setResults(rs); setStats(st); setBadges(bd);
    setAbsences(await api.listAbsences(mine.map((x) => x.id)));
    void api.listMessages().then(setMsgs).catch(() => setMsgs([]));
    if (staff) setMembers((await api.listMembers()).filter((p) => p.memberships.some((m) => m.team_id === teamId)));
    else { const [st, dn] = await Promise.all([api.teamStaff(teamId).catch(() => []), api.teamDancers(teamId).catch(() => [])]); setRoster({ staff: st, dancers: dn }); }
  }, [teamId, staff]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage("team"); }, [teamId]);

  if (!team) return <section className="screen"><header className="topbar"><h1 className="display">{t("team.myTeam")}</h1><TopRight /></header><TeamPicker /><p className="muted">{t("team.noneYet")}</p></section>;
  if (shut) return (
    <section className="screen team">
      <header className="topbar"><h1 className="display">{team.name}</h1><TopRight /></header>
      <TeamPicker />
      <LockedTeam team={team} onJoin={() => setJoinOpen(true)} />
      {joinOpen && <JoinTeam mode="audition" initialTeam={team.id} onClose={() => setJoinOpen(false)} toast={say} />}
      <Toast msg={toast} />
    </section>
  );
  if (page === "folders") return <><Folders teamId={team.id} staff={lead} onBack={() => { setPage("team"); void load(); }} toast={say} /><Toast msg={toast} /></>;
  if (page === "choreo") return <><Choreo teamId={team.id} staff={lead} onBack={() => { setPage("team"); void load(); }} toast={say} /><Toast msg={toast} /></>;
  if (page === "formations") return <><Formations teamId={team.id} teamName={team.name} staff={lead} onBack={() => { setPage("team"); void load(); }} toast={say} /><Toast msg={toast} /></>;
  if (page === "notes") return <Notes teamId={team.id} staff={staff} onBack={() => setPage("team")} />;

  const role = roleOn(team.id);
  const dancers = members.filter((p) => p.memberships.some((m) => m.team_id === team.id && m.role === "dancer"));
  const trainers = members.filter((p) => p.memberships.some((m) => m.team_id === team.id && m.role !== "dancer"));
  const child = viewing.isChild ? me.children.find((c) => c.id === viewing.personId) : null;
  // choreography + formations belong to the dancers; a parent only sees them when the child has no own login (too young) or the team allows it
  const seesChoreo = staff || role !== "parent" || team.parents_see_video || !child?.user_id || ((ageOf(child) ?? 99) < 13);
  const next = sessions[0];

  if (page === "audition") return <AuditionAdmin team={team} onBack={() => setPage("team")} toast={say} />;
  if (page === "dancers") return (
    <section className="screen">
      <button className="linklike" onClick={() => setPage("team")}>‹ {team.name}</button>
      <header className="topbar"><h1 className="display">{t("team.dancers")} · {stats.dancers}</h1></header>
      <div className="card list">
        {trainers.map((p) => <div key={p.id} className="item"><Avatar person={p} /><span className="grow">{p.first_name} {p.last_name}<div className="tiny">{t(`roles.${p.memberships.find((m) => m.team_id === team.id)?.role ?? "trainer"}`)}</div>{p.bio && <div className="tiny bio">{p.bio}</div>}<Contacts person={p} /></span></div>)}
        {dancers.map((p) => <div key={p.id} className="item"><Avatar person={p} /><span className="grow">{p.first_name} {p.last_name}{p.birth_year ? <span className="tiny"> · {p.birth_year}</span> : ""}
          {p.bio && <div className="tiny bio">{p.bio}</div>}<Contacts person={p} />{p.photo_consent === false && <div className="tiny">{t("team.noPhotoConsent")}</div>}<EmblemRow badges={badges.filter((b) => b.person_id === p.id)} size="sm" /></span>{p.supervised_by && <span className="chip small">{t("team.childAccount")}</span>}<button className="ghost small" aria-label={t("badges.give")} data-testid="give-badge" onClick={() => setGiveTo(p)}>🎖</button><button className="ghost small" aria-label={t("milestones.give")} data-testid="give-milestone" onClick={() => { setAward(p); setAwardTitle(""); }}>🏅</button>{canRemove && <button className="ghost small" aria-label={t("team.removeFromTeam")} data-testid="remove-dancer" onClick={() => setRemoving(p)}>×</button>}</div>)}
        {removing && <div className="card" style={{ borderColor: "#7a3b3b", margin: "8px 0" }} data-testid="remove-confirm"><strong>{t("team.removeConfirm", { name: removing.first_name, team: team.name })}</strong>
          <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="ghost danger small" data-testid="remove-yes" onClick={async () => { try { await api.removeMembership(removing.id, team.id, "dancer"); say(t("team.removed", { name: removing.first_name })); setRemoving(null); await load(); } catch (e) { say((e as Error).message); } }}>{t("team.removeFromTeam")}</button><button className="ghost small" onClick={() => setRemoving(null)}>{t("common.cancel")}</button></div></div>}
        {!staff && roster.staff.map((x) => <div key={x.person_id} className="item"><span className="avatar">{x.name[0]}</span><span className="grow">{x.name}<div className="tiny">{t(`roles.${x.role === "admin" ? "trainer" : x.role}`)}</div></span></div>)}
        {!staff && roster.dancers.map((x) => <div key={x.person_id} className="item"><span className="avatar">{x.initials}</span><span className="grow">{x.name}</span></div>)}
        {!staff && <p className="tiny muted" style={{ padding: "6px 0" }}>{t("team.rosterNamesOnly")}</p>}
      </div>
      {giveTo && <GiveEmblemSheet personId={giveTo.id} personName={giveTo.first_name} teamId={team.id} onClose={() => setGiveTo(null)} onGiven={(b) => { setGiveTo(null); confetti(); say(t("badges.given", { name: giveTo.first_name, badge: `${b.emoji} ${b.name}` })); void load(); }} />}
      {award && (
        <Sheet onClose={() => setAward(null)} eyebrow={t("milestones.give")} title={award.first_name}>
          <div className="chips">{MILESTONE_IDEAS.map((m) => <button key={m} className={"chip" + (awardTitle === m ? " on" : "")} onClick={() => setAwardTitle(m)}>{m}</button>)}</div>
          <input id="milestone-title" placeholder={t("milestones.custom")} value={awardTitle} onChange={(e) => setAwardTitle(e.target.value)} />
          <button className="cta" id="milestone-save" disabled={!awardTitle.trim()} onClick={async () => { await api.giveMilestone(award.id, awardTitle.trim(), team.id); setAward(null); say(t("milestones.given", { name: award.first_name })); }}>{t("milestones.giveBtn")}</button>
        </Sheet>
      )}
      <Toast msg={toast} />
    </section>
  );

  const aboutImg = aboutImage(team, heroUrl);
  // the pictures a trainer can choose between: everything the team already owns (Line's photos, earlier covers)
  const teamPhotos = [...new Set([team.cover_url, team.alt_url, team.about_url, ...(team.photos ?? [])].filter((u): u is string => !!u && u.startsWith("http")))];
  const imgRef = (v: string | null | undefined) => v?.startsWith("art/catalog/") ? v.replace("art/catalog/", "").replace(/\.\w+$/, "") : v?.startsWith("http") ? v : null;
  const kidsTeam = ["mini", "kids", "junior"].includes(team.category);   // trophy/emblem ghosts motivate children – adults (Hit Fit) get none
  return (
    <section className="screen team" style={teamAccent(team)}>
      <header className="topbar"><h1 className="display">{team.name}</h1><TopRight /></header>
      <TabNews tab="team" />
      <TeamPicker />
      {team.hidden && <HiddenBanner team={team} toast={say} />}
      <div className={"hero photo kb" + (isSitePhoto(heroUrl) && !team.focus ? " own" : "")} data-testid="team-hero" data-tour="team-hero"><HeroMedia src={heroUrl!} focus={team.focus} className="warm" blurClass="warm" />
        {lead && <button type="button" className="imgedit" data-testid="team-hero-edit" aria-label={t("team.changeImage")} title={t("team.changeImage")} onClick={(e) => { e.stopPropagation(); setImgEdit("cover"); }}><ImgIcon /></button>}
        <div className="teamhero-text"><div className="eyebrow">{team.style} · {t(`category.${team.category}`)} · {team.level}</div><h2 className="display">{team.name}</h2>
          <div className="teamhero-meta">
            {(trainers[0] || roster.staff[0]) && <span className="who">{trainers[0] ? <Avatar person={trainers[0]} size="small" /> : <span className="avatar small">{roster.staff[0]!.name[0]}</span>}<span className="small">{trainers[0]?.first_name ?? roster.staff[0]?.name.split(" ")[0]}</span></span>}
            <span className="small muted">{t("team.dancersN", { n: stats.dancers })} · {t(`roles.${role ?? "dancer"}`)}</span>
            {team.admission === "audition" && team.audition_open ? <span className="chip gold small">{t("admin.admissionKind.audition")}</span> : team.admission === "tryout" ? <span className="chip small">{t("admin.admissionKind.tryout")}</span> : team.punch_card_open ? <span className="chip small">{t("team.punchOpen")}</span> : null}
          </div>
          {next && <button type="button" className="teamhero-next" onClick={(e) => { e.stopPropagation(); setOpen(next); }} data-testid="team-hero-next"><span className="eyebrow gold">{t("team.nextTraining")}</span><b>{DAY_LONG[(new Date(next.starts_at).getDay() + 6) % 7]} {hm(next.starts_at)}</b><span className="tiny">{next.room_name ?? ""}{next.substitute_name ? ` · ${next.substitute_name}` : ""}</span></button>}
        </div>
      </div>

      {assistantOnly && <p className="tiny muted" data-testid="assistant-hint" style={{ margin: "0 0 8px" }}>{t("team.assistantHint")}</p>}
      {lead && (() => { // "klar til medlemmer": what a team should have before its members are invited
        const steps: { key: string; done: boolean; go: () => void }[] = [
          { key: "msg", done: msgs.some((m) => m.audience.teams?.includes(team.id)), go: () => setCompose(true) },
          { key: "cover", done: !!(team.cover_url || (team.photos ?? []).length), go: () => setGalleryOpen(true) },
          { key: "gallery", done: (team.gallery ?? []).length >= 3, go: () => setGalleryOpen(true) },
          { key: "content", done: stats.videos > 0 || (stats.folders ?? 0) > 0 || stats.media > 0, go: () => setPage("choreo") },
        ];
        const left = steps.filter((x) => !x.done).length; if (!left && readyHidden) return null;
        return (
          <div className="card start" data-testid="team-start"><div className="row between"><div className="eyebrow gold">{t("team.readyTitle")} · {steps.length - left}/{steps.length}</div>{!left && <button type="button" className="linklike small" onClick={() => { setReadyHidden(true); try { localStorage.setItem("llds_ready_" + team.id, "1"); } catch { /* ignore */ } }}>{t("common.ok")}</button>}</div>
            <p className="small" style={{ margin: "4px 0 8px" }}>{left ? t("team.readySub") : t("team.readyDone")}</p>
            <div className="readylist">{steps.map((x) => <button type="button" key={x.key} className={"checkrow" + (x.done ? " on" : "")} data-testid={`ready-${x.key}`} onClick={x.go}><span className="box" aria-hidden>{x.done ? "✓" : ""}</span><span className="lbl">{t(`team.ready.${x.key}`)}</span></button>)}</div>
          </div>); })()}
      <div className="tilechips" data-testid="team-tiles">
        {(staff ? !(stats.videos === 0 && stats.media === 0 && stats.formations === 0) : (stats.videos > 0 && seesChoreo)) && <button className={"card tap" + (seesChoreo ? "" : " dim") + (stats.videos ? "" : " empty")} disabled={!seesChoreo} onClick={() => setPage("choreo")} data-testid="go-choreo"><div className="eyebrow">{t("team.choreo")}</div><div className="big">{seesChoreo ? t("team.videosN", { n: stats.videos }) : t("team.choreoLocked")}</div></button>}
        {(staff ? !(stats.videos === 0 && stats.media === 0 && stats.formations === 0) : stats.media > 0 || (stats.folders ?? 0) > 0) && <button className={"card tap" + (stats.media ? "" : " empty")} onClick={() => setPage("folders")} data-testid="go-folders"><div className="eyebrow">{t("team.folders")}</div><div className="big">{t("team.mediaN", { n: stats.media })}</div></button>}
        {(staff ? stats.formations > 0 || (stats.videos > 0 || stats.media > 0) : stats.formations > 0 && seesChoreo) && <button className={"card tap" + (seesChoreo ? "" : " dim") + (stats.formations ? "" : " empty")} disabled={!seesChoreo} onClick={() => setPage("formations")} data-testid="go-formations"><div className="eyebrow">{t("choreo.formations")}</div><div className="big">{seesChoreo ? t("team.formationsN", { n: stats.formations }) : t("team.choreoLocked")}</div></button>}
        {staff && team.admission === "audition" && team.audition_open && <button className="card tap" onClick={() => setPage("audition")} data-testid="go-audition"><div className="eyebrow">{t("audition.title")}</div><div className="big">🎯</div></button>}
        <button className="card tap dancers" onClick={() => setPage("dancers")} data-testid="go-dancers"><div className="eyebrow">{t("team.dancers")}</div>
          <div className="big tilefaces" data-testid="team-faces">{stats.dancers}
            {(dancers.length > 0 || roster.dancers.length > 0) && <span className="faces inline">
              {(staff ? dancers.slice(0, 10).map((p) => <Avatar key={p.id} person={p} size="small" className="face" />) : roster.dancers.slice(0, 10).map((x) => <span key={x.person_id} className="avatar small face">{x.initials}</span>))}
              {(staff ? dancers.length : roster.dancers.length) > 10 && <span className="avatar small face more">+{(staff ? dancers.length : roster.dancers.length) - 10}</span>}
            </span>}
          </div></button>
      </div>
      

      <TeamStream team={team} lead={lead} staff={staff} toast={say} onChanged={() => void load()} />

      {staff && <div className="sec"><h2>{t("team.upcoming")}</h2>
        <ScrollList>
          {sessions.map((s) => <button key={s.id} className={"item" + (s.cancelled ? " off" : "")} onClick={() => setOpen(s)}><span className="time">{dateLabel(s.starts_at)}<br />{hm(s.starts_at)}</span><span className="grow">{s.title ?? s.team_name}<div className="tiny">{s.room_name} · {s.substitute_name ?? s.trainer_name}{s.cancelled ? " · " + t("session.cancelled") : ""}</div></span><span className="tiny">{absences.filter((a) => a.session_id === s.id).length} {t("team.absent")}</span></button>)}
          {!sessions.length && <Empty symbol="◷" text={t("home.noTrainings")} />}
        </ScrollList>
      </div>}

      <details className="sec fold team-more" data-testid="team-more-fold"><summary><h2>{t("team.moreAbout")}</h2><span className="tiny muted">{t("team.moreAboutSub")}</span><span className="caret">⌄</span></summary>
      {(team.description || team.price || team.day_time) && (
        <div className="sec" data-testid="team-about-fold"><h2>{t("team.about")}</h2><div className="card" data-testid="team-about">
          {aboutImg && <div className="mood" data-testid="team-about-img" style={focusStyle(aboutImg === resolveImage(team.cover_url) ? team.focus : null, { backgroundImage: `url(${aboutImg})` })}>{lead && <button type="button" className="imgedit" data-testid="team-about-edit" aria-label={t("team.changeImage")} title={t("team.changeImage")} onClick={() => setImgEdit("about")}><ImgIcon /></button>}</div>}
          {(team.day_time || team.years) && <div className="small muted" style={{ marginBottom: 8 }}>{[team.day_time, team.years].filter(Boolean).join(" · ")}</div>}
          {team.description && <About text={team.description} />}
          {team.price && (staff || role === "parent") && <div className="row between" style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--line)" }}><span className="tiny">{t("team.price")}</span><span className="gold small">{team.price}</span></div>}
        </div></div>
      )}
      {events.length > 0 && (
        <div className="sec"><h2>{t("team.nextForTeam")}</h2><ScrollList>
          {events.map((e) => <div key={e.id} className="item"><span className="time">{dateLabel(e.starts_at)}</span><span className="grow">{e.title}<div className="tiny">{e.place ?? t(`events.kind.${e.kind}`)}</div></span><span className="gold">›</span></div>)}
        </ScrollList></div>
      )}

      {(results.length > 0 || (staff && kidsTeam)) && <div className="sec"><div className="row between"><h2>{t("team.trophies")}</h2>{lead && <button className="linklike small" onClick={() => setTab("events")}>+ {t("events.addResult")}</button>}</div><ScrollList testId="trophies">
        {results.map((r) => <div key={r.id} className="item" data-testid="result"><span className="time">{new Date(r.held_on).toLocaleDateString(loc(), { month: "short", year: "numeric" })}</span><span className="grow">{r.event_title}</span><span className="chip gold small">{r.placed}</span></div>)}
        {!results.length && <Empty symbol="🏆" text={events.find((e) => e.kind === "competition") ? t("team.noTrophiesYet", { event: events.find((e) => e.kind === "competition")!.title, date: dateLabel(events.find((e) => e.kind === "competition")!.starts_at) }) : t("team.noTrophies")} />}
      </ScrollList></div>}

      {lead && <div className="row" style={{ justifyContent: "flex-end", marginTop: -6 }}><button className="linklike small" data-testid="open-gallery" onClick={() => setGalleryOpen(true)}>{t("gallery.edit")}</button></div>}
      {imgEdit && <MediaLibrary tag="team" start="team" own={teamPhotos} value={imgRef(imgEdit === "cover" ? team.cover_url : team.about_url)} onClose={() => setImgEdit(null)} onPick={async (k) => {
        const kind = imgEdit; setImgEdit(null);
        try { await api.setTeamImage(team.id, kind, k.startsWith("http") ? k : `art/catalog/${CATALOG.find((c) => c.key === k)?.file}`); say(t("team.imageSaved")); await refreshMe(); void load(); } catch (e) { say(humanize(String((e as Error).message ?? e))); }
      }} />}
      {galleryOpen && <GalleryPicker team={team} onClose={() => setGalleryOpen(false)} onSaved={() => { setGalleryOpen(false); say(t("gallery.saved")); void refreshMe(); }} />}
      {(badges.length > 0 || (staff && kidsTeam)) && <div className="sec"><div className="row between"><h2>{t("badges.title")}</h2>{lead && <button className="linklike small" onClick={() => setPage("dancers")}>{t("badges.give")}</button>}</div><ScrollList testId="team-badges">
        {[...badges].sort((x, y) => y.created_at.localeCompare(x.created_at)).map((b) => <button key={b.id} className="item" onClick={() => setOpenBadge(b)}><span className="emblem sm"><span className="e">{b.emoji}</span></span><span className="grow">{b.person_name}<div className="tiny">{b.name}{b.note ? ` · “${b.note}”` : ""} · {ago(b.created_at)}</div></span></button>)}
        {!badges.length && <Empty symbol="🎖" text={t("badges.emptyTeam")} />}
      </ScrollList></div>}
      {openBadge && <EmblemSheet b={openBadge} onClose={() => setOpenBadge(null)} onRemove={lead ? async () => { await api.removeBadge(openBadge.id); setOpenBadge(null); void load(); } : undefined} />}


      {!staff && <div className="sec"><h2>{t("team.upcoming")}</h2>
        <ScrollList>
          {sessions.map((s) => <button key={s.id} className={"item" + (s.cancelled ? " off" : "")} onClick={() => setOpen(s)}><span className="time">{dateLabel(s.starts_at)}<br />{hm(s.starts_at)}</span><span className="grow">{s.title ?? s.team_name}<div className="tiny">{s.room_name} · {s.substitute_name ?? s.trainer_name}{s.cancelled ? " · " + t("session.cancelled") : ""}</div></span></button>)}
          {!sessions.length && <Empty symbol="◷" text={t("home.noTrainings")} />}
        </ScrollList>
      </div>}
      <div className="teamcal"><CalendarAdd series testid="team-cal" label={t("cal.teamLink")} className="linklike tiny muted" load={async () => teamCalItems(team.name, (await api.listSessions(new Date().toISOString(), new Date(SEASON_END + "T23:59:59").toISOString())).filter((x) => x.team_id === team.id), "LL Dance Studio")} /></div>
      </details>

      {open && <SessionSheet session={open} absences={absences} onClose={() => setOpen(null)} onChanged={() => void load()} toast={say} />}
      {compose && <MessageComposer teams={me.person.is_admin ? me.teams : me.teams.filter((x) => me.memberships.some((m) => m.person_id === me.person.id && m.team_id === x.id && m.role !== "dancer"))} defaultTeam={team.id} onClose={() => setCompose(false)} toast={say} />}
      <Toast msg={toast} />
    </section>
  );
}

function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false); const { t } = useTranslation();
  const short = text.length > 260 && !open ? text.slice(0, 260).replace(/\s+\S*$/, "") + "…" : text;
  return <div><p className="small muted" style={{ whiteSpace: "pre-line", margin: 0 }}>{short}</p>{text.length > 260 && <button className="linklike small" onClick={() => setOpen(!open)}>{open ? t("common.less") : t("common.more")}</button>}</div>;
}

/** Staff view of a person: who to call – the dancer's own number (adults) and the parents' – as tap-to-call / tap-to-text icons. */
function Contacts({ person: p }: { person: Member }) {
  const { t } = useTranslation();
  const rows: { name: string; phone: string }[] = [];
  if (p.phone && !p.parents.length) rows.push({ name: p.first_name, phone: p.phone });
  for (const g of p.parents) if (g.phone) rows.push({ name: g.first_name, phone: g.phone });
  if (!rows.length) return <div className="tiny muted">{p.parents.length ? p.parents.map((g) => g.first_name).join(" · ") + " · " + t("team.noPhone") : t("team.noPhone")}</div>;
  const tel = (n: string) => n.replace(/[^\d+]/g, "");
  return (
    <div className="contacts">{rows.map((r) => <span key={r.name + r.phone} className="contact"><span className="tiny">{r.name}</span><a className="cbtn" href={`tel:${tel(r.phone)}`} aria-label={`${t("team.call")} ${r.name}`} onClick={(e) => e.stopPropagation()}>☎</a><a className="cbtn" href={`sms:${tel(r.phone)}`} aria-label={`${t("team.sms")} ${r.name}`} onClick={(e) => e.stopPropagation()}>💬</a></span>)}</div>
  );
}
