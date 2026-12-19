// Hidden teams (audition mode): a dancer on the team and a trainer of another team see nothing from inside it – only that the
// room is taken; the team's own trainer sees everything with a clear "hidden" banner; only an administrator can publish.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:4173/";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", "1"); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); localStorage.setItem("llds_cal_view", "week"); });
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); const out = {};
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => localStorage.removeItem("llds_mock")); await p.reload({ waitUntil: "networkidle" });
await p.fill("#email", "admin@demo"); await p.click("form button.cta"); await p.fill("#code", "123456"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar");
const TEAM = "The AXIS";
const as = async (id) => { await p.evaluate((v) => { if (v) sessionStorage.setItem("llds_viewas", v); else sessionStorage.removeItem("llds_viewas"); }, id); await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar"); };
const tab = async (re) => { await p.click(`nav.tabbar >> text=${re}`); await p.waitForTimeout(700); };
const calendar = async () => { await tab("/kalender/i"); await p.waitForSelector("[data-testid=cal-weekview]"); await p.waitForTimeout(500);
  return { busy: await p.locator("[data-testid=cal-busy]").count(), named: await p.locator("[data-testid=week-ev]", { hasText: TEAM }).count() }; };

// before: the dancer sees her team and its trainings
await as("t-tilde"); await tab("/^hold$/i");
out.beforeHero = await p.locator("[data-testid=team-hero]").count() === 1;
const c0 = await calendar(); out.beforeNamed = c0.named > 0; out.beforeBusy = c0.busy === 0;

// the administrator puts the team in audition mode (Admin → Hold → the team)
await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); st.teams.find((x) => x.name === "The AXIS").hidden = true; localStorage.setItem("llds_mock", JSON.stringify(st)); });

// dancer on the hidden team: locked panel, nothing from inside, the room shows as taken
await as("t-tilde"); await tab("/^hold$/i");
out.dancerLocked = await p.locator("[data-testid=team-locked]").count() === 1;
out.dancerNoInside = await p.locator("[data-testid=team-hero], [data-testid=team-stream], [data-testid=team-more-fold], .tilechips").count() === 0;
out.dancerPickerMark = await p.locator("[data-testid=teampick-hidden]").count() === 1;
const c1 = await calendar(); out.dancerCalNoName = c1.named === 0; out.dancerCalBusy = c1.busy >= c0.named;
out.dancerNoNameAnywhere = !(await p.locator("[data-testid=cal-weekview]").innerText()).includes(TEAM);
await tab("/^hjem$/i"); out.dancerHomeNoTraining = !(await p.locator("main").innerText()).includes("Din næste træning");
// she can still sign up for auditions and teams
await tab("/^hold$/i"); await p.click("[data-testid=locked-join]"); await p.waitForTimeout(500);
out.dancerCanJoin = await p.locator(".sheet").count() >= 1; await p.click("[data-testid=sheet-close]").catch(() => {});

// a trainer of another team: same – only "taken"
await as("t-rasmus"); const c2 = await calendar(); out.otherTrainerNoName = c2.named === 0; out.otherTrainerBusy = c2.busy >= 1;

// the team's own trainer who is also an administrator: everything is there, clearly marked, and can be published
await as("t-camilla"); await tab("/^hold$/i");
if (!(await p.locator("h1.display").first().innerText()).includes(TEAM)) { await p.click("[data-testid=teampick] .teampick-head"); await p.click(`.teamgroups >> text=${TEAM}`); await p.waitForTimeout(600); }
out.staffHero = await p.locator("[data-testid=team-hero]").count() === 1;
out.staffBanner = await p.locator("[data-testid=team-hidden-banner]").count() === 1;
const c3 = await calendar(); out.staffCalNamed = c3.named > 0; out.staffCalNoBusy = c3.busy === 0;
await tab("/^hold$/i"); await p.click("[data-testid=team-publish]"); await p.click("[data-testid=team-publish-confirm]"); await p.waitForTimeout(800);
out.published = await p.evaluate(() => JSON.parse(localStorage.getItem("llds_mock")).teams.find((x) => x.name === "The AXIS").hidden === false);
out.bannerGone = await p.locator("[data-testid=team-hidden-banner]").count() === 0;

// after publishing the dancer is back on her team
await as("t-tilde"); await tab("/^hold$/i");
out.afterHero = await p.locator("[data-testid=team-hero]").count() === 1 && await p.locator("[data-testid=team-locked]").count() === 0;
out.noCodeText = !/\/\*|\*\//.test(await p.locator("body").innerText());

await b.close();
const bad = Object.entries(out).filter(([, v]) => v !== true);
console.log(JSON.stringify(out));
if (errors.length) { console.log("JS errors:", errors.slice(0, 3)); throw new Error("js errors"); }
if (bad.length) throw new Error("smoke31 failed: " + bad.map(([k]) => k).join(", "));
console.log("smoke31 ok");
