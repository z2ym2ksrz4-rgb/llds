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
await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tm = st.teams.find((x) => x.name === "The AXIS"); tm.hidden = true; tm.audition_open = true; localStorage.setItem("llds_mock", JSON.stringify(st)); });

// dancer on the hidden team: locked panel, nothing from inside, the room shows as taken
await as("t-tilde"); await tab("/^hold$/i");
out.dancerLocked = await p.locator("[data-testid=team-locked]").count() === 1;
out.dancerNoInside = await p.locator("[data-testid=team-hero], [data-testid=team-stream], [data-testid=team-more-fold], .tilechips").count() === 0;
out.dancerPickerMark = await p.locator("[data-testid=teampick-hidden]").count() === 1;
const c1 = await calendar(); out.dancerCalNoName = c1.named === 0; out.dancerCalBusy = c1.busy >= c0.named;
out.dancerNoNameAnywhere = !(await p.locator("[data-testid=cal-weekview]").innerText()).includes(TEAM);
await tab("/^hjem$/i"); out.dancerHomeNoTraining = !(await p.locator("main").innerText()).includes("Din næste træning");
out.homeAuditionButton = await p.locator("[data-testid=audition-open-join]").count() === 1;
await p.click("[data-testid=audition-open-join]"); await p.waitForSelector("[data-testid=join-teams]");
const listed = await p.locator("[data-testid=join-team]").allInnerTexts();
out.listOnlyAudition = listed.length > 0 && listed.every((x) => /audition/i.test(x)); out.listHasOwnTeam = listed.some((x) => x.includes(TEAM));
await p.click("[data-testid=sheet-close]");
// she can still sign up for the audition from the locked team page
await tab("/^hold$/i"); await p.click("[data-testid=locked-join]"); await p.waitForTimeout(500);
out.dancerCanJoin = await p.locator(".sheet").count() >= 1; await p.click("[data-testid=sheet-close]").catch(() => {});
out.lockedSteps = await p.locator("[data-testid=team-locked] [data-testid=audition-steps]").getAttribute("data-stage") === "signup";

// the answers are sent: sign-up is closed, the locked page says so, and the dancer who was not picked has an offer
await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); st.teams.find((x) => x.name === "The AXIS").hidden = true; (st.auditions ??= []).push({ id: "au-smoke", team_id: st.teams.find((x) => x.name === "The AXIS").id, person_id: "t-jonas", person_name: "Jonas Testperson", birth_year: 2005, status: "selected", scores: {}, note: null, applied_by: "t-jonas", decided_at: new Date().toISOString(), results_sent_at: new Date().toISOString(), responded_at: null, created_at: new Date().toISOString(), round: 1 }); const axis = st.teams.find((x) => x.name === "The AXIS"); const other = st.teams.find((x) => x.name === "Empire");
  st.auditions.push({ id: "au-tilde", team_id: axis.id, person_id: "t-tilde", person_name: "Tilde Testperson", birth_year: 2011, status: "declined", scores: {}, note: null, applied_by: "t-tilde", decided_at: new Date().toISOString(), results_sent_at: new Date().toISOString(), responded_at: null, created_at: new Date().toISOString(), round: 1, offer_team_id: other.id, offer_team_name: other.name, offer_status: "offered", offer_sent_at: new Date().toISOString() });
  localStorage.setItem("llds_mock", JSON.stringify(st)); });

await as("t-tilde"); await tab("/^hold$/i");
out.lockedAnswers = await p.locator("[data-testid=team-locked] [data-testid=audition-steps]").getAttribute("data-stage") === "answers" && await p.locator("[data-testid=locked-join]").count() === 0;
await tab("/^hjem$/i"); out.offerShown = await p.locator("[data-testid=audition-offer-card]").count() === 1;

// a trainer of another team: same – only "taken"
await as("t-rasmus"); const c2 = await calendar(); out.otherTrainerNoName = c2.named === 0; out.otherTrainerBusy = c2.busy >= 1;

out.selectedNotYet = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tid = st.teams.find((x) => x.name === "The AXIS").id; return !st.memberships.some((m) => m.person_id === "t-jonas" && m.team_id === tid); });
// the selected dancer accepts: binding, no payment yet, and still not on the hidden team
await as("t-jonas"); await tab("/^hjem$/i"); await p.click("[data-testid=audition-accept]");
out.bindingSheet = await p.locator("[data-testid=audition-binding]").count() === 1 && await p.locator(".planchips, [data-testid=plan-chips]").count() === 0;
await p.click("[data-testid=audition-accept-confirm]"); await p.waitForTimeout(800);
out.boundNoPay = await p.locator("[data-testid=audition-bound]").count() === 1 && await p.locator("[data-testid=pay-sheet], [data-testid=audition-pay-card]").count() === 0;
out.acceptedNotMember = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tid = st.teams.find((x) => x.name === "The AXIS").id; return st.auditions.find((c) => c.id === "au-smoke").status === "accepted" && !st.memberships.some((m) => m.person_id === "t-jonas" && m.team_id === tid); });
// the team's own trainer who is also an administrator: everything is there, clearly marked, and can be published
await as("t-camilla"); await tab("/^hold$/i");
if (!(await p.locator("h1.display").first().innerText()).includes(TEAM)) { await p.click("[data-testid=teampick] .teampick-head"); await p.click(`.teamgroups >> text=${TEAM}`); await p.waitForTimeout(600); }
out.staffHero = await p.locator("[data-testid=team-hero]").count() === 1;
out.staffBanner = await p.locator("[data-testid=team-hidden-banner]").count() === 1;
const c3 = await calendar(); out.staffCalNamed = c3.named > 0; out.staffCalNoBusy = c3.busy === 0;
await tab("/^hold$/i"); out.bannerNoPublish = await p.locator("[data-testid=team-publish]").count() === 0;
await p.click("[data-testid=banner-open-audition]"); await p.waitForSelector("[data-testid=audition-stage]");
out.stageAnswers = await p.getAttribute("[data-testid=audition-stage]", "data-stage") === "answers" && await p.locator("[data-testid=audition-steps] li.now").count() === 1;
await p.click("[data-testid=audition-publish]"); await p.waitForSelector("[data-testid=publish-leavers]");
const leaversTxt = await p.locator("[data-testid=publish-leaver]").allInnerTexts();
out.publishShowsAccepted = (await p.locator("[data-testid=publish-accepted]").innerText()).includes("Jonas") && await p.locator("[data-testid=publish-request-pay] input").isChecked();
out.leaversListTilde = leaversTxt.some((x) => x.includes("Tilde")) && !leaversTxt.some((x) => x.includes("Jonas"));
await p.click("[data-testid=team-publish-confirm]"); await p.waitForTimeout(900);
out.tildeLeft = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tid = st.teams.find((x) => x.name === "The AXIS").id; return !st.memberships.some((m) => m.person_id === "t-tilde" && m.team_id === tid); });
out.published = await p.evaluate(() => JSON.parse(localStorage.getItem("llds_mock")).teams.find((x) => x.name === "The AXIS").hidden === false);
// publishing puts the accepted dancer on the team and sends the payment request
out.selectedJoined = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tid = st.teams.find((x) => x.name === "The AXIS").id; return st.memberships.some((m) => m.person_id === "t-jonas" && m.team_id === tid && m.role === "dancer"); });
out.stagePublished = await p.getAttribute("[data-testid=audition-stage]", "data-stage") === "published";
await p.click("section[data-testid=audition-admin] > button.linklike"); await p.waitForTimeout(500);
out.bannerGone = await p.locator("[data-testid=team-hidden-banner]").count() === 0;

// the accepted dancer now has the payment request on Home and picks a plan
await as("t-jonas"); await tab("/^hjem$/i");
out.payCard = await p.locator("[data-testid=audition-pay-card]").count() === 1;
await p.click("[data-testid=audition-pay]"); await p.click("[data-testid=audition-pay-confirm]"); await p.waitForTimeout(900);
out.payCardGone = await p.locator("[data-testid=audition-pay-card]").count() === 0;
await p.click("[data-testid=sheet-close]").catch(() => {});
// the dancer who was not picked says yes to the offer of another team
await as("t-tilde"); await tab("/^hjem$/i"); await p.click("[data-testid=audition-offer-accept]"); await p.click("[data-testid=audition-offer-confirm]"); await p.waitForTimeout(900);
out.offerAccepted = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tid = st.teams.find((x) => x.name === "Empire").id; return st.memberships.some((m) => m.person_id === "t-tilde" && m.team_id === tid && m.role === "dancer"); });
await p.click("[data-testid=sheet-close]").catch(() => {});
await as("t-jonas"); await tab("/^hold$/i");
if (!(await p.locator("h1.display").first().innerText()).includes(TEAM)) { await p.click("[data-testid=teampick] .teampick-head"); await p.click(`.teamgroups >> text=${TEAM}`); await p.waitForTimeout(600); }
out.afterHero = await p.locator("[data-testid=team-hero]").count() === 1 && await p.locator("[data-testid=team-locked]").count() === 0;
// a trainer (not administrator) scores and decides, but cannot send the answers – the administrator does
await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const tm = st.teams.find((x) => x.name === "Empire"); tm.admission = "audition"; tm.audition_open = true; tm.hidden = true; localStorage.setItem("llds_mock", JSON.stringify(st)); });
await as("t-rasmus"); await tab("/^hold$/i");
if (!(await p.locator("h1.display").first().innerText()).includes("Empire")) { await p.click("[data-testid=teampick] .teampick-head"); await p.click(".teamgroups >> text=Empire"); await p.waitForTimeout(600); }
out.trainerBanner = await p.locator("[data-testid=team-hidden-banner]").count() === 1;
await p.click("[data-testid=banner-open-audition]"); await p.waitForSelector("[data-testid=audition-admin]");
out.trainerCannotSend = await p.locator("[data-testid=audition-send-results], [data-testid=audition-close-signup], [data-testid=audition-publish], [data-testid=audition-cancel-round]").count() === 0 && await p.locator("[data-testid=audition-admin-sends]").count() === 1;
// the administrator runs the steps in one place: Admin → Auditions. Close sign-up → review; cancel the round → the team is visible again
await as("t-camilla"); await p.evaluate(() => sessionStorage.setItem("llds_open_audition", JSON.parse(localStorage.getItem("llds_mock")).teams.find((x) => x.name === "Empire").id));
await tab("/^admin$/i"); await p.click("text=/^Auditions/"); await p.waitForSelector("[data-testid=audition-stage]");
out.adminSignup = await p.getAttribute("[data-testid=audition-stage]", "data-stage") === "signup";
await p.click("[data-testid=audition-close-signup]"); await p.waitForTimeout(700);
out.adminReview = await p.getAttribute("[data-testid=audition-stage]", "data-stage") === "review" && await p.evaluate(() => JSON.parse(localStorage.getItem("llds_mock")).teams.find((x) => x.name === "Empire").hidden === true);
await p.click("[data-testid=audition-cancel-round]"); await p.click("[data-testid=audition-cancel-round-yes]"); await p.waitForTimeout(700);
out.adminCancelled = await p.getAttribute("[data-testid=audition-stage]", "data-stage") === "none" && await p.evaluate(() => { const tm = JSON.parse(localStorage.getItem("llds_mock")).teams.find((x) => x.name === "Empire"); return tm.hidden === false && tm.audition_open === false; });
await p.click("[data-testid=audition-open-signup]"); await p.click("[data-testid=audition-open-signup-yes]"); await p.waitForTimeout(700);
out.adminReopened = await p.getAttribute("[data-testid=audition-stage]", "data-stage") === "signup" && await p.evaluate(() => JSON.parse(localStorage.getItem("llds_mock")).teams.find((x) => x.name === "Empire").hidden === true);
await p.click("section[data-testid=audition-admin] > button.linklike"); await p.waitForSelector("[data-testid=auditions-overview]");
out.overviewChips = await p.locator("[data-testid=audition-stage-chip]").count() >= 1 && await p.locator("[data-testid=audition-open-toggle]").count() === 0;
out.noCodeText = !/\/\*|\*\//.test(await p.locator("body").innerText());

await b.close();
const bad = Object.entries(out).filter(([, v]) => v !== true);
console.log(JSON.stringify(out));
if (errors.length) { console.log("JS errors:", errors.slice(0, 3)); throw new Error("js errors"); }
if (bad.length) throw new Error("smoke31 failed: " + bad.map(([k]) => k).join(", "));
console.log("smoke31 ok");
