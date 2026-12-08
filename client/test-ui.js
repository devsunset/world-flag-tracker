const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    console.log('Navigating to http://localhost:3000 ...');
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });

    // 페이지 제목 또는 주요 요소 확인
    const title = await page.title();
    console.log('Page Title:', title);

    // 스크린샷 촬영
    await page.screenshot({ path: '../screenshot.png', fullPage: true });
    console.log('Screenshot saved as screenshot.png');
  } catch (err) {
    console.error('Error during Playwright test:', err);
  } finally {
    await browser.close();
  }
})();
