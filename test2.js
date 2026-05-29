async function test() {
  const urls = [
    "http://localhost:3000/api/invoices/1",
    "http://localhost:3000/api/suppliers",
    "http://localhost:3000/api/inventory/audits",
    "http://localhost:3000/api/items"
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      const data = await res.json();
      console.log(url, "->", res.ok, typeof data);
    } catch(err) {
      console.log(url, "-> FAIL:", err.message);
    }
  }
}
test();
