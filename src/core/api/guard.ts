import type { Api, Busy, Me, Session } from "./types";

/**
 * Hidden teams (audition mode). The server (migration 0086) is what really keeps a hidden team closed. This layer applies
 * the same rule in the app, for the person the app is showing – so "Vis appen som" (which reads with the administrator's
 * own rights) and the mock behave exactly like a real dancer's phone.
 */
let viewer: () => Me | null = () => null;
export function setViewer(f: () => Me | null) { viewer = f; }

/** the team is hidden and the person the app shows is neither its trainer/assistant nor an administrator */
export function teamShut(me: Me | null | undefined, teamId: string | null | undefined): boolean {
  if (!me || !teamId) return false;
  const t = me.teams.find((x) => x.id === teamId);
  if (!t?.hidden || me.person.is_admin) return false;
  return !me.memberships.some((m) => m.team_id === teamId && m.person_id === me.person.id && m.role !== "dancer");
}
/** hidden, and I am one of the few who can see inside it – used for the "Skjult" marking */
export function teamHiddenForOthers(me: Me | null | undefined, teamId: string | null | undefined): boolean {
  if (!me || !teamId) return false;
  return !!me.teams.find((x) => x.id === teamId)?.hidden && !teamShut(me, teamId);
}

const shut = (teamId: string | null | undefined) => teamShut(viewer(), teamId);
const busyOf = (s: Session): Busy => ({ room_id: s.room_id!, starts_at: s.starts_at, ends_at: s.ends_at });

export function guard(raw: Api): Api {
  return {
    ...raw,
    async listSessions(from, to) { return (await raw.listSessions(from, to)).filter((s) => !shut(s.team_id)); },
    async getSession(id) { const s = await raw.getSession(id); return s && shut(s.team_id) ? null : s; },
    async listBusy(from, to) {
      const [server, all] = await Promise.all([raw.listBusy(from, to).catch(() => [] as Busy[]), raw.listSessions(from, to).catch(() => [] as Session[])]);
      const mine = all.filter((s) => s.room_id && !s.cancelled && shut(s.team_id)).map(busyOf);
      const seen = new Set<string>(); const out: Busy[] = [];
      for (const b of [...server, ...mine]) { const k = `${b.room_id}|${new Date(b.starts_at).getTime()}|${new Date(b.ends_at).getTime()}`; if (!seen.has(k)) { seen.add(k); out.push(b); } }
      return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    },
    async listPosts(channel, teamId) { if (shut(teamId)) return []; return (await raw.listPosts(channel, teamId)).filter((p) => !shut(p.team_id)); },
    async listFeed() { return (await raw.listFeed()).filter((p) => !shut(p.team_id)); },
    async listMessages() {
      return (await raw.listMessages()).filter((m) => { const teams = m.audience?.teams ?? []; return !!m.audience?.all || !teams.length || teams.some((t) => !shut(t)); });
    },
    async listThreads() { return (await raw.listThreads()).filter((t) => !shut(t.team_id)); },
    async listFolders(teamId) { return shut(teamId) ? [] : raw.listFolders(teamId); },
    async listVideos(teamId) { return shut(teamId) ? [] : raw.listVideos(teamId); },
    async listFormationSets(teamId) { return shut(teamId) ? [] : raw.listFormationSets(teamId); },
    async teamDancers(teamId) { return shut(teamId) ? [] : raw.teamDancers(teamId); },
    async teamStats(teamId) { return shut(teamId) ? { videos: 0, media: 0, formations: 0, dancers: 0, folders: 0 } : raw.teamStats(teamId); },
    async listPersonBadges(filter) { return filter?.teamId && shut(filter.teamId) ? [] : raw.listPersonBadges(filter); },
  };
}
