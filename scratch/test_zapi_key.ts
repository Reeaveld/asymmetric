async function testZapi() {
  const apiKey = 'zpi_q0dg60tfcn3jhqv2vt2cd5xpfc';
  const url = 'https://api.zpi.web.id/v1/finance:idx/companies';
  
  console.log(`Testing zAPI key directly: ${apiKey}`);
  try {
    const res = await fetch(url, {
      headers: {
        'x-api-key': apiKey,
        'Accept': 'application/json'
      }
    });
    console.log(`HTTP Status: ${res.status} ${res.statusText}`);
    const data = await res.json();
    console.log('Response JSON:', JSON.stringify(data, null, 2));
  } catch (err) {
    console.log('Error parsing JSON, trying text...');
    try {
      // maybe it's not JSON
    } catch (_) {}
  }
}

testZapi();
