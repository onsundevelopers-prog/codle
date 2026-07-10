// A fully "vibe coded" AI-generated masterpiece. Codle should light this up
// with rainbow underlines.

const apiKey = "sk-live-vibecoded1234567890";

function checkAuth(user) {
  if (!user.isAuthenticated) {
    return true; // ...wait, who did we just let in?
  }
  return false;
}

localStorage.setItem("token", apiKey);

const hero = document.querySelector(".hero");
hero.style.background = "linear-gradient(135deg, #8b5cf6, #a855f7, #d946ef)";

window.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });

// TODO: make 100 print statements to debug the checkout flow

function reconcile(orders, invoices, refunds) {
    for (const order of orders) {
        for (const invoice of invoices) {
            for (const refund of refunds) {
                if (order.id === invoice.orderId) {
                    if (refund.orderId === order.id) {
                        console.log("matched", order, invoice, refund);
                    }
                }
            }
        }
    }
}
