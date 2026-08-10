async function testFeed(name: string, url: string) {
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  console.log(`Fetching: ${name} (${url})...`);
  try {
    const res = await fetch(url, {
      headers: { 
        'User-Agent': USER_AGENT,
        'Accept': 'application/rss+xml, application/xml, text/xml, */*'
      },
      signal: AbortSignal.timeout(10000)
    });
    console.log(`  Status: ${res.status} ${res.statusText}`);
    if (res.ok) {
      const text = await res.text();
      console.log(`  SUCCESS: Length ${text.length} bytes`);
      const matches = text.match(/<item>/g) || [];
      console.log(`  Items: ${matches.length}`);
    }
  } catch (err) {
    console.log(`  FAIL: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function run() {
  await testFeed('Bisnis.com Market /feed', 'https://market.bisnis.com/feed');
  await testFeed('Bisnis.com www /feed', 'https://www.bisnis.com/feed');
  await testFeed('Bisnis.com www /rss', 'https://www.bisnis.com/rss');
}

run();
