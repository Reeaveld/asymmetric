async function testFeed(name: string, url: string) {
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  console.log(`Fetching feed with browser UA: ${name} (${url})...`);
  try {
    const res = await fetch(url, {
      headers: { 
        'User-Agent': USER_AGENT,
        'Accept': 'application/rss+xml, application/xml, text/xml, */*'
      },
      signal: AbortSignal.timeout(10000)
    });
    if (!res.ok) {
      console.log(`  FAIL: HTTP ${res.status}`);
      return;
    }
    const text = await res.text();
    console.log(`  SUCCESS: Fetch OK (${text.length} bytes)`);
    const matches = text.match(/<item>/g) || [];
    console.log(`  Items found: ${matches.length}`);
  } catch (err) {
    console.log(`  FAIL: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function run() {
  const feeds = [
    { name: 'Bisnis.com Market', url: 'https://market.bisnis.com/rss' },
    { name: 'Investor Daily Market', url: 'https://investor.id/rss/market-update' },
  ];

  for (const f of feeds) {
    await testFeed(f.name, f.url);
  }
}

run();
