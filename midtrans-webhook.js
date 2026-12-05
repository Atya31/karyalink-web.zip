const crypto = require("crypto");
exports.handler = async (e) => {
  const b = JSON.parse(e.body || "{}");
  const sig = crypto.createHash("sha512")
    .update(b.order_id + b.status_code + b.gross_amount + process.env.MIDTRANS_SERVER_KEY).digest("hex");
  if (sig !== b.signature_key) return { statusCode: 403, body: "invalid" };
  const t = b.transaction_status;
  const st = ["settlement", "capture"].includes(t) ? "paid" : ["expire", "cancel", "deny"].includes(t) ? "expired" : null;
  if (st) {
    await fetch(`${process.env.SUPABASE_URL}/rest/v1/orders?id=eq.${encodeURIComponent(b.order_id)}`, {
      method: "PATCH",
      headers: { apikey: process.env.SUPABASE_SERVICE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ status: st }),
    });
  }
  return { statusCode: 200, body: "ok" };
};
