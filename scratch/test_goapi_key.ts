async function testGoApi() {
  const apiKey = '1f4867f8-ee8f-56da-a126-839d050e';
  const url = 'https://api.goapi.io/stock/idx/companies';
  
  console.log(`Testing GoAPI key directly: ${apiKey}`);
  try {
    const res = await fetch(url, {
      headers: {
        'Authorization': apiKey,
        'Accept': 'application/json'
      }
    });
    console.log(`HTTP Status: ${res.status} ${res.statusText}`);
    const data = await res.json();
    console.log('Response JSON:', JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Error:', err);
  }
}

testGoApi();
