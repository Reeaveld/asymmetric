async function testGoogleNews(q: string) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=id&gl=ID&ceid=ID:id`;
  console.log(`Fetching Google News RSS for "${q}": ${url}...`);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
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
      // Print first item title and pubDate
      const titleMatch = text.match(/<title>([\s\S]*?)<\/title>/);
      const pubMatch = text.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
      console.log(`  First title tag: ${titleMatch ? titleMatch[1] : 'none'}`);
      console.log(`  First pubDate tag: ${pubMatch ? pubMatch[1] : 'none'}`);
    }
  } catch (err) {
    console.log(`  FAIL: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function run() {
  await testGoogleNews('TLKM saham');
}

run();
