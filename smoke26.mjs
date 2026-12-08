// Team page: trainer/admin changes the top picture and the "Om holdet" picture from a small button on the picture itself.
import { chromium } from "playwright";
const base = process.env.BASE ?? "http://localhost:4173/";
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/opt/pw-browsers/chromium" });
const init = () => { localStorage.setItem("llds_tour", JSON.stringify({ state: "done", at: Date.now() })); localStorage.setItem("llds_notif_asked", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_consent_later", JSON.stringify({ at: Date.now() })); localStorage.setItem("llds_welcome", new Date().toDateString()); };
const out = {}; const errors = [];
const login = async (viewAs) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.addInitScript(init); if (viewAs) await p.addInitScript((id) => sessionStorage.setItem("llds_viewas", id), viewAs);
  p.on("pageerror", (e) => errors.push(e.message)); await p.goto(base, { waitUntil: "networkidle" });
  await p.fill("#email", "admin@demo"); await p.click("form button.cta"); await p.fill("#code", "000000"); await p.click("form button.cta"); await p.waitForSelector("nav.tabbar"); await p.waitForTimeout(500); return p; };
const bg = (p, sel) => p.$eval(sel, (e) => (e.querySelector(".bg, img") ? (e.querySelector("img")?.src || getComputedStyle(e.querySelector(".bg")).backgroundImage) : getComputedStyle(e).backgroundImage));

// trainer persona (Rasmus trains Hip Hop J&V Elite)
let p = await login("t-rasmus");
await p.click("nav.tabbar >> text=Hold"); await p.waitForSelector("[data-testid=team-hero]");
out.trainerHasButton = await p.locator("[data-testid=team-hero-edit]").count() === 1;
const before = await p.$eval("[data-testid=team-hero]", (e) => e.innerHTML.match(/url\(([^)]+)\)|src="([^"]+)"/)?.[0] ?? "");
await p.click("[data-testid=team-hero-edit]"); await p.waitForSelector("[data-testid=media-library]");
out.opensLibrary = true;
out.startsOnTeamPhotos = await p.$eval("[data-testid=media-folders]", (e) => { const on = e.querySelector(".chip.on"); return on ? on.textContent : ""; });
const opts = p.locator("[data-testid=image-option]"); out.options = await opts.count();
await opts.nth(Math.min(1, out.options - 1)).click(); await p.waitForTimeout(700);
out.sheetClosed = await p.locator("[data-testid=media-library]").count() === 0;
const after = await p.$eval("[data-testid=team-hero]", (e) => e.innerHTML.match(/url\(([^)]+)\)|src="([^"]+)"/)?.[0] ?? "");
out.heroChanged = before !== after && after !== "";
// about picture
await p.click("[data-testid=team-more-fold] summary"); await p.waitForTimeout(300);
if (await p.locator("[data-testid=team-about-edit]").count()) {
  const ab = await p.$eval("[data-testid=team-about-img]", (e) => e.style.backgroundImage);
  await p.click("[data-testid=team-about-edit]"); await p.waitForSelector("[data-testid=media-library]");
  await p.locator("[data-testid=media-folders] .chip").first().click();   // "Alle" – the built-in catalogue is always there
  const o2 = p.locator("[data-testid=image-option]"); await o2.nth((await o2.count()) - 1).click(); await p.waitForTimeout(700);
  const ab2 = await p.$eval("[data-testid=team-about-img]", (e) => e.style.backgroundImage);
  out.aboutChanged = ab !== ab2;
} else out.aboutChanged = "no about picture on this team";
await p.context().close();

// dancer persona: no button
p = await login("t-tilde");
await p.click("nav.tabbar >> text=Hold"); await p.waitForSelector("[data-testid=team-hero]");
out.dancerHasNoButton = await p.locator("[data-testid=team-hero-edit]").count() === 0;
await p.context().close();
// assistant trainer: no button (light staff view)
p = await login("t-helle");
await p.click("nav.tabbar >> text=Hold"); await p.waitForSelector("[data-testid=team-hero]");
out.assistantHasNoButton = await p.locator("[data-testid=team-hero-edit]").count() === 0;
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
const ok = out.trainerHasButton && out.sheetClosed && out.heroChanged && out.aboutChanged === true && out.dancerHasNoButton && out.assistantHasNoButton && errors.length === 0;
await b.close(); if (!ok) { console.log("Error: smoke26 failed"); process.exit(1); }
