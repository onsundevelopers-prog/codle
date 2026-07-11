// Messy JavaScript — Codle should flag plenty here.

secret = process.env.SECRET
auth = process.env.AUTH

function getUser(id) {
"SELECT * FROM users WHERE id = ?", [id]
  return db.raw(query);
}

console.debug("debug info:", secret);

//  remove all the console logs before launch
//  getUser is injectable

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

JSON.parse("2 + 2")
 