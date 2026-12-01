import type { Member, Person } from "@/core/api";

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-8);

/** Profiles that are probably the same human as `p` (invited under one e-mail, signed up with another; imported and
 *  later self-registered). Same e-mail, or same first name plus a matching phone or an overlapping surname.
 *  Family members are never suggested, and two profiles that both have a login cannot be the same login. */
export function lookalikes(p: Person, all: Member[]): Member[] {
  const first = norm(p.first_name), last = norm(p.last_name).split(/\s+/).filter(Boolean), mail = norm(p.email), tel = digits(p.phone);
  if (!first) return [];
  return all.filter((o) => {
    if (o.id === p.id || o.status === "rejected" || (o.user_id && p.user_id)) return false;
    if (o.children.some((c) => c.id === p.id) || o.parents.some((c) => c.id === p.id)) return false;
    if (mail && norm(o.email) === mail) return true;
    if (norm(o.first_name) !== first) return false;
    if (tel.length === 8 && digits(o.phone) === tel) return true;
    const ol = norm(o.last_name).split(/\s+/).filter(Boolean);
    return last.length > 0 && ol.some((w) => last.includes(w));
  });
}

/** The profile that stays after a merge: the one the person logs in with; otherwise the one being looked at. */
export const keeper = <T extends Person>(a: T, b: T): [T, T] => (!a.user_id && b.user_id ? [b, a] : [a, b]);
