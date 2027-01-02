import firstBatch from "../lib/goods/firstBatch.json" with { type: "json" };

// Asks each address once and ends with an error if one does not answer with a page. Run by hand, never in CI: another
// site's outage is not a fault in this code. Names the addresses to check, or the first batch when it is given none.
// A site can refuse a program and still open in a browser, so open a failed address before dropping its good.
const given = process.argv.slice(2);
const addresses = given.length ? given : firstBatch.map(good => good.url);

async function check(address: string) {
  try {
    const answer = await fetch(address, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; link check)" }, signal: AbortSignal.timeout(20_000),
    });
    await answer.body?.cancel();
    return { address, ok: answer.ok, found: String(answer.status) + (answer.url === address ? "" : " at " + answer.url) };
  } catch (error) {
    const { cause, message } = error as Error;
    return { address, ok: false, found: cause instanceof Error ? cause.message : message };
  }
}

const waiting = [...addresses];
let failed = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let address = waiting.shift(); address; address = waiting.shift()) {
    const { ok, found } = await check(address);
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", address, found);
  }
}));
console.log(`${addresses.length - failed} of ${addresses.length} answer with a page.`);
if (failed) process.exitCode = 1;
