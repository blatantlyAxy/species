await clearUp(); await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/grow/lone-' + globalThis.TAG + '.png' });
return await page.evaluate(() => JSON.parse(localStorage.getItem('species_run_v1')).species + ' herd ' + JSON.parse(localStorage.getItem('species_run_v1')).herd);
