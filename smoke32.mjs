// Dancers under 18 with a parent in the app: a team sign-up is sent to the parent, and the parent answers a binding audition place.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:4173/";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", "1"); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); });
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); const out = {};
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => localStorage.removeItem("llds_mock")); await p.reload({ waitUntil: "networkidle" });
await p.fill("#email", "admin@demo"); await p.click("form button.cta"); await p.fill("#code", "123456"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar");
const as = async (id) => { await p.evaluate((v) => sessionStorage.setItem("llds_viewas", v), id); await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar"); await p.waitForTimeout(500); };
// a hidden audition team where Milo (13, parents Pia and Camilla) has been picked and the answer is sent; plus an open team
const ids = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const now = new Date().toISOString(); const ax = st.teams.find((x) => x.name === "The AXIS"); ax.hidden = true; ax.audition_open = false;
  (st.auditions ??= []).push({ id: "au-milo", team_id: ax.id, person_id: "t-milo", person_name: "Milo Testperson", birth_year: 2013, status: "selected", scores: {}, note: null, applied_by: "t-milo", decided_at: now, results_sent_at: now, responded_at: null, created_at: now, round: 1 });
  const open = st.teams.find((x) => x.admission === "open" && x.visibility !== "private" && x.signup_open !== false && !st.memberships.some((m) => m.person_id === "t-milo" && m.team_id === x.id));
  localStorage.setItem("llds_mock", JSON.stringify(st)); return { open: open.name, openId: open.id }; });

// Milo: the parent answers – no accept button
await as("t-milo");
out.childSeesParentAnswers = await p.locator("[data-testid=audition-parent-answers]").count() === 1 && await p.locator("[data-testid=audition-accept]").count() === 0;
// Milo wants an ordinary team: it is sent to the parents
await p.click("[data-testid=home-join]"); await p.waitForSelector("[data-testid=join-teams]");
await p.click(`[data-testid=join-team] >> text=${ids.open}`); await p.waitForSelector("[data-testid=join-via-parent]");
out.noOwnSignup = await p.locator("[data-testid=join-send]").count() === 0;
await p.click("[data-testid=join-ask-parent]"); await p.waitForSelector("[data-testid=join-asked]");
out.askedShown = await p.locator("[data-testid=join-asked]").count() === 1;   // the mock only stores notifications for people with a login; the server side is covered by supabase/tests/0091
await p.click("[data-testid=sheet-close]");

// Pia (parent): she has the accept button for Milo, binding and without payment
await as("t-pia");
out.parentCanAccept = await p.locator("[data-testid=audition-accept]").count() === 1;
await p.click("[data-testid=audition-accept]"); await p.click("[data-testid=audition-accept-confirm]"); await p.waitForTimeout(700);
out.parentAccepted = await p.evaluate(() => JSON.parse(localStorage.getItem("llds_mock")).auditions.find((c) => c.id === "au-milo").status === "accepted");
// Help holds the dancers' guide as points, with a link to the full guide
await p.click("[data-testid=avatar]"); await p.click("[data-testid=menu-help]"); await p.waitForSelector("[data-testid=help-guide]");
out.helpGuide = await p.locator("[data-testid=help-guide-item]").count() === 11;
await p.click("[data-testid=help-guide-item] >> text=Audition"); await p.waitForTimeout(300);
out.helpGuideOpens = (await p.locator("[data-testid=help-guide]").innerText()).includes("bindende") && (await p.getAttribute("[data-testid=help-guide-full]", "href")).endsWith("vejledning/dansere/");
out.noCodeText = !/\/\*|\*\//.test(await p.locator("body").innerText());
await b.close();
const bad = Object.entries(out).filter(([, v]) => v !== true);
console.log(JSON.stringify(out));
if (errors.length) { console.log("JS errors:", errors.slice(0, 3)); throw new Error("js errors"); }
if (bad.length) throw new Error("smoke32 failed: " + bad.map(([k]) => k).join(", "));
console.log("smoke32 ok");
