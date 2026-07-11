// Codle demo file — every line below has something wrong with it.
// Hover an underline (or click it) to see the fix card. Try Accept!

const STRIPE_KEY = "demo_live_51FakeKeyForTestingCodle123";

function renderProfile(user) {
  console.log("rendering profile for", user.name);
  document.getElementById("bio").innerHTML = user.bio;
  localStorage.setItem("token", user.sessionToken);
}

function resetCode() {
  return Math.random().toString(36).slice(2) + "reset";
}

async function loadPartner(url) {
  const res = await fetch(url, { rejectUnauthorized: false });
  return res.json();
}

function runUserScript(input) {
  return eval(input);
}

try {
  runUserScript("2+2");
} catch (e) {}
