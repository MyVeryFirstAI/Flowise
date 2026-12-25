// Runs the save-system harness (dev/core.html) headless and prints its checks.
//   node tools/dev-core.mjs [--only <part of a case name>]
// Uses real timers for the write debounce, so a full run takes about a minute. Exit code 1 on a failed check.
import { parseArgs, startServer, openBrowser, outPath } from './dev-core-lib.mjs';

const args = parseArgs();
const server = await startServer();
const session = await openBrowser();
const { page, errors } = session;
let exitCode = 0;
try {
  const query = typeof args.only === 'string' ? `?only=${encodeURIComponent(args.only)}` : '';
  await page.goto(`${server.base}dev/core.html${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__coreTest, null, { timeout: 15000 });
  const res = await page.evaluate(() => window.__coreTest.done);
  let last = '';
  for (const r of res.results) {
    if (r.name !== last) { last = r.name; console.log(r.name); }
    console.log(`  ${r.ok ? 'ok  ' : 'FAIL'} ${r.text}`);
  }
  await page.screenshot({ path: outPath('dev/out/core-save-tests.png'), fullPage: true });
  console.log(`\n${res.passed} passed, ${res.failed} failed`);
  if (errors.length) console.log(`console errors:\n  ${[...new Set(errors)].join('\n  ')}`);
  if (res.failed || errors.length) exitCode = 1;
} catch (err) {
  console.error('harness failed:', err.message);
  if (errors.length) console.error(errors.join('\n'));
  exitCode = 1;
} finally {
  await session.close();
  server.stop();
}
process.exit(exitCode);
