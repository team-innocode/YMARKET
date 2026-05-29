async function test() {
  try {
    const res = await fetch("http://localhost:3000/api/users");
    const json = await res.json();
    console.log("SUCCESS:", json.length);
  } catch(e) {
    console.error("FAIL:", e.message);
  }
}
test();
