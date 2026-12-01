// node scripts/render-slides.cjs [--png outDir]
// Renders notes/slides.html to notes/slides.pdf, and optionally one 1920x1080 PNG per slide
// (video stills). Also screenshots site/index.html as site-*.png when --png is given.
// Needs Playwright with Chromium: installed here, or point PLAYWRIGHT_FROM at a package.json that has it.
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '0';
const { createRequire } = require('node:module');
const { join, resolve } = require('node:path');
const { mkdirSync } = require('node:fs');
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || resolve(__dirname, '../package.json'))('playwright');

const root = resolve(__dirname, '..');
const pngDir = process.argv.includes('--png') ? resolve(process.argv[process.argv.indexOf('--png') + 1]) : null;

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto('file://' + join(root, 'notes/slides.html'));
    await page.pdf({ path: join(root, 'notes/slides.pdf'), width: '1920px', height: '1080px', printBackground: true });
    const out = { pdf: 'notes/slides.pdf', slides: await page.locator('section.s').count(), png: [] };
    if (pngDir) {
      mkdirSync(pngDir, { recursive: true });
      const n = out.slides;
      for (let i = 0; i < n; i++) {
        const p = join(pngDir, `slide-${String(i + 1).padStart(2, '0')}.png`);
        await page.locator('section.s').nth(i).screenshot({ path: p });
        out.png.push(p);
      }
      await page.goto('file://' + join(root, 'video/evidence.html'));
      await page.locator('section.s').first().screenshot({ path: join(pngDir, 'evidence-t2.png') });
      out.png.push(join(pngDir, 'evidence-t2.png'));
      const site = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
      await site.goto('file://' + join(root, 'site/index.html'));
      await site.waitForTimeout(500);
      const h = await site.evaluate(() => document.body.scrollHeight);
      for (let y = 0, k = 1; y < h && k <= 6; y += 700, k++) {
        await site.evaluate((yy) => window.scrollTo(0, yy), y);
        await site.waitForTimeout(150);
        const p = join(pngDir, `site-${k}.png`);
        await site.screenshot({ path: p });
        out.png.push(p);
      }
    }
    console.log(JSON.stringify(out));
  } finally {
    await browser.close();
  }
})();
