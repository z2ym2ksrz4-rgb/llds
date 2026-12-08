// Photo consent: asked at first login for the parent and each child, then the notification question; changeable under Min profil.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:4173/";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); });
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); const out = {};
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => { localStorage.removeItem("llds_mock"); localStorage.removeItem("llds_consent_later"); }); await p.reload({ waitUntil: "networkidle" });
await p.fill("#email", "parent@demo"); await p.click("form button.cta"); await p.fill("#code", "123456"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar");
// the seeded people have already answered; reset the parent and the children to "not answered"
await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const me = st.persons.find((x) => x.email === "parent@demo"); const kids = (st.guardians ?? []).filter((g) => g.parent_id === me.id).map((g) => g.child_id);
  for (const x of st.persons) if (x.id === me.id || kids.includes(x.id)) { x.photo_consent = null; x.photo_consent_at = null; } localStorage.setItem("llds_mock", JSON.stringify(st)); });
await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar");
await p.waitForSelector("[data-testid=consent-prompt]", { timeout: 5000 });
out.rows = await p.locator("[data-testid=consent-prompt] [data-testid=consent-row]").count();
out.notifHidden = await p.locator("[data-testid=notif-prompt]").count() === 0;
out.saveBlocked = await p.locator("[data-testid=consent-save]").isDisabled();
const yes = p.locator("[data-testid=consent-prompt] [data-testid=consent-yes]"); const no = p.locator("[data-testid=consent-prompt] [data-testid=consent-no]");
await yes.nth(0).click(); for (let i = 1; i < out.rows; i++) await no.nth(i).click();
await p.click("[data-testid=consent-save]"); await p.waitForTimeout(700);
out.closed = await p.locator("[data-testid=consent-prompt]").count() === 0;
out.thenNotif = await p.locator("[data-testid=notif-prompt]").count() === 1;
out.saved = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const me = st.persons.find((x) => x.email === "parent@demo"); return { me: me.photo_consent, at: !!me.photo_consent_at, kids: st.persons.filter((x) => st.guardians?.some((g) => g.parent_id === me.id && g.child_id === x.id)).map((x) => x.photo_consent) }; });
// not asked again after reload
await p.evaluate(() => localStorage.setItem("llds_notif_asked", JSON.stringify({ at: Date.now() }))); await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar"); await p.waitForTimeout(1600);
out.notAskedAgain = await p.locator("[data-testid=consent-prompt]").count() === 0;
// change it under Min profil
await p.click("[data-testid=avatar]"); await p.click("[data-testid=menu-profile]"); await p.waitForSelector("[data-testid=consent-section]");
out.profileRows = await p.locator("[data-testid=consent-section] [data-testid=consent-row]").count();
out.profileDate = await p.locator("[data-testid=consent-date]").count() === 1;
await p.locator("[data-testid=consent-section] [data-testid=consent-no]").nth(0).click(); await p.waitForTimeout(500);
out.changed = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); return st.persons.find((x) => x.email === "parent@demo").photo_consent; });
out.errors = errors; console.log(JSON.stringify(out, null, 1));
const ok = out.rows >= 2 && out.notifHidden && out.saveBlocked && out.closed && out.thenNotif && out.saved.me === true && out.saved.at && out.notAskedAgain && out.profileRows === out.rows && out.profileDate && out.changed === false && errors.length === 0;
await b.close(); if (!ok) { console.log("Error: smoke29 failed"); process.exit(1); }
