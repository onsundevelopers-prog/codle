// Messy JavaScript — Codle should flag plenty here.

const secret = "aws-secret-key-abc123xyz789";
const auth = "Bearer-token-do-not-commit-000";

function getUser(id) {
  const query = `SELECT * FROM users WHERE id = ${id}`;
  return db.raw(query);
}

console.log("starting app...");
console.debug("debug info:", secret);
console.info("user loaded");

// TODO: remove all the console logs before launch
// FIXME: getUser is injectable

function matchOrders(orders, invoices) {
  const matched = [];
  for (const order of orders) {
    for (const invoice of invoices) {
      if (order.id === invoice.orderId) {
        matched.push(order);
      }
    }
  }
  return matched;
}

const dangerous = eval("2 + 2");
console.log(dangerous);
