console.log('ZAPI_KEY defined:', !!process.env.ZAPI_KEY);
if (process.env.ZAPI_KEY) {
  console.log('ZAPI_KEY starts with:', process.env.ZAPI_KEY.slice(0, 10));
}
console.log('GOAPI_KEY defined:', !!process.env.GOAPI_KEY);
if (process.env.GOAPI_KEY) {
  console.log('GOAPI_KEY starts with:', process.env.GOAPI_KEY.slice(0, 10));
}
console.log('INDEXALPHA_KEY defined:', !!process.env.INDEXALPHA_KEY);
if (process.env.INDEXALPHA_KEY) {
  console.log('INDEXALPHA_KEY starts with:', process.env.INDEXALPHA_KEY.slice(0, 10));
}
