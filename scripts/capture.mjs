import { chromium } from 'playwright';
const base = 'http://127.0.0.1:4319';
const out = new URL('../.impeccable/review/', import.meta.url).pathname.replace(/%20/g, ' ');
const b = await chromium.launch();
const shots = [
  ['desktop.png', '/', 1440, 900, true], ['mobile.png', '/', 390, 844, true],
  ['technique-desktop.png', '/t/ground-truth-ambient-occlusion/', 1440, 900, true], ['technique-mobile.png', '/t/ground-truth-ambient-occlusion/', 390, 844, true],
  ['crosses-desktop.png', '/ideas/', 1440, 900, false], ['family-desktop.png', '/f/npr/', 1440, 900, false], ['choose-desktop.png', '/choose/?engine=godot&stage=visibility', 1440, 900, false],
  ['idea-desktop.png', '/ideas/sun-glitter-ocean/', 1440, 900, false], ['sources-desktop.png', '/sources/', 1440, 900, false],
];
for (const [name, path, w, h, full] of shots) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await p.goto(base + path, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + name, fullPage: full });
  await p.close();
}
await b.close();
console.log('captured', shots.length);
