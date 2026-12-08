// One person = one profile: look-alike warning + merge from the member card and from Nye brugere.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:4173/";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage(); await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); });
const errors = []; p.on("pageerror", e => errors.push(e.message));
const out = {};
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => localStorage.removeItem("llds_mock")); await p.reload({ waitUntil: "networkidle" });
await p.fill("#email", "admin@demo"); await p.click("form button.cta"); await p.fill("#code", "000000"); await p.click("form button.cta");
await p.waitForSelector("nav.tabbar");
// seed two duplicates: an approved self-made profile of trainer Rasmus, and a pending self-registration of parent Pia
out.seed = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const src = (id) => st.persons.find(x => x.id === id);
  const mk = (id, from, last, status) => ({ ...src(from), id, last_name: last, user_id: "u-" + id, email: id + "@demo", phone: null, status, is_admin: false, wished_roles: ["trainer"], wished_teams: null });
  if (!src("t-rasmus") || !src("t-pia")) return "missing personas";
  st.persons.push(mk("dup-rasmus", "t-rasmus", "Testperson Hansen", "approved"), mk("dup-pia", "t-pia", "Testperson", "pending"));
  localStorage.setItem("llds_mock", JSON.stringify(st)); return "ok"; });
await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar");
await p.click("nav.tabbar >> text=Admin"); await p.click(".item:has-text(\"Medlemmer\")");
await p.fill("#mq", "Rasmus"); out.twoBefore = await p.$$eval(".list .item", e => e.filter(x => x.textContent.includes("Rasmus")).length);
await p.click(".list .item:has-text(\"Testperson Hansen\")"); await p.waitForSelector("[data-testid=merge-box]");
out.suggested = (await p.locator("[data-testid=merge-box]").innerText()).includes("Rasmus Testperson");
await p.click("[data-testid=merge-pick]"); await p.waitForSelector("[data-testid=merge-confirm]");
out.keepsLogin = (await p.locator("[data-testid=merge-confirm]").innerText()).includes("Rasmus Testperson Hansen bliver stående");
await p.click("[data-testid=merge-go]"); await p.waitForTimeout(500);
out.merged = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const k = st.persons.find(x => x.id === "dup-rasmus"); return { gone: !st.persons.some(x => x.id === "t-rasmus"), teams: st.memberships.filter(m => m.person_id === "dup-rasmus").length, login: !!k.user_id }; });
// pending self-registration that already exists as a member
await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar"); await p.click("nav.tabbar >> text=Admin"); await p.click(".item:has-text(\"Nye brugere\")");
await p.waitForSelector("[data-testid=pending-dupe]"); out.pendingWarn = (await p.locator("[data-testid=pending-dupe]").first().innerText()).includes("Pia Testperson");
await p.click("[data-testid=pending-merge]"); await p.click("[data-testid=pending-merge-go]"); await p.waitForTimeout(500);
out.pendingMerged = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const k = st.persons.find(x => x.id === "dup-pia"); return { gone: !st.persons.some(x => x.id === "t-pia"), status: k.status, kids: st.guardians.filter(g => g.parent_id === "dup-pia").length }; });
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
const ok = out.seed === "ok" && out.twoBefore === 2 && out.suggested && out.keepsLogin && out.merged.gone && out.merged.teams >= 1 && out.merged.login && out.pendingWarn && out.pendingMerged.gone && out.pendingMerged.status === "approved" && out.pendingMerged.kids >= 1 && !errors.length;
await b.close(); process.exit(ok ? 0 : 1);
