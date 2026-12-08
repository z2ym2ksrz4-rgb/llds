// Folders: a dancer puts a picture in a team folder (hint shows the 2 GB limit); the team's trainer can delete it.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
const base = process.env.BASE ?? "http://localhost:4173/";
const png = join(tmpdir(), "llds-smoke27.png");
writeFileSync(png, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
await p.addInitScript(() => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); });
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); const out = {};
await p.goto(base, { waitUntil: "networkidle" }); await p.evaluate(() => localStorage.removeItem("llds_mock")); await p.reload({ waitUntil: "networkidle" });
await p.fill("#email", "admin@demo"); await p.click("form button.cta"); await p.fill("#code", "000000"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar");
const as = async (id) => { await p.evaluate((x) => sessionStorage.setItem("llds_viewas", x), id); await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("nav.tabbar"); await p.click("nav.tabbar >> text=Hold"); await p.waitForSelector("[data-testid=team-hero]"); await p.waitForTimeout(400); };
// make sure the dancer's team has a folder (seeded as data, the way a trainer would have created it)
out.team = await p.evaluate(() => { const st = JSON.parse(localStorage.getItem("llds_mock")); const m = st.memberships.find((x) => x.person_id === "t-tilde" && x.role === "dancer"); const X = st.X ?? st;
  const list = X.folders ?? (X.folders = []); if (!list.some((f) => f.team_id === m.team_id)) list.push({ id: "f-smoke27", team_id: m.team_id, name: "Smoke 27", staff_only: false, created_at: new Date().toISOString() });
  localStorage.setItem("llds_mock", JSON.stringify(st)); return st.teams.find((t) => t.id === m.team_id)?.name; });
await as("t-tilde");
await p.click("[data-testid=go-folders]"); await p.waitForSelector("[data-testid=folder]"); await p.locator("[data-testid=folder]").first().click();
out.hint = (await p.locator("[data-testid=upload-hint]").innerText()).includes("2 GB");
const n0 = await p.locator("[data-testid=media]").count();
await p.setInputFiles("#media-files", png); await p.waitForTimeout(900);
out.dancerUploaded = (await p.locator("[data-testid=media]").count()) === n0 + 1;
// the trainer of the same team deletes it
await as("t-camilla");
out.trainerTeam = await p.locator("h1.display").first().innerText();
if (await p.locator("[data-testid=go-folders]").count() === 0) out.trainerDeleted = "folders tile missing for trainer on " + out.trainerTeam;
else { await p.click("[data-testid=go-folders]"); await p.waitForSelector("[data-testid=folder]"); await p.locator("[data-testid=folder]").first().click(); await p.waitForTimeout(400);
  const n1 = await p.locator("[data-testid=media]").count(); await p.locator("[data-testid=media]").last().click();
  out.trainerSeesDelete = await p.locator("[data-testid=media-delete]").count() === 1;
  await p.click("[data-testid=media-delete]"); await p.waitForTimeout(500);
  out.trainerDeleted = (await p.locator("[data-testid=media]").count()) === n1 - 1; }
out.errors = errors; console.log(JSON.stringify(out, null, 1));
const ok = out.hint && out.dancerUploaded && out.trainerDeleted === true && errors.length === 0;
await b.close(); if (!ok) { console.log("Error: smoke27 failed"); process.exit(1); }
