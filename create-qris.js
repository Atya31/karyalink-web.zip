const U = process.env.SUPABASE_URL, K = process.env.SUPABASE_SERVICE_KEY, M = process.env.MIDTRANS_SERVER_KEY;
const H = { apikey: K, "Content-Type": "application/json" };
const out = (c, b) => ({ statusCode: c, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });

exports.handler = async (e) => {
  if (e.httpMethod !== "POST") return out(405, { error: "POST only" });
  try {
    const token = (e.headers.authorization || "").replace("Bearer ", "");
    const u = await fetch(U + "/auth/v1/user", { headers: { apikey: K, Authorization: "Bearer " + token } });
    if (!u.ok) return out(401, { error: "Belum login" });
    const user = await u.json();
    const { orderId } = JSON.parse(e.body || "{}");
    const q = `${U}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&user_id=eq.${user.id}&select=*`;
    const o = (await (await fetch(q, { headers: H })).json())[0];
    if (!o) return out(404, { error: "Pesanan tidak ditemukan" });
    if (o.qr_url || o.status === "paid") return out(200, { qrUrl: o.qr_url, status: o.status });
    let d, qr;
    for (const type of ["qris", "gopay"]) { // fallback jika akun sandbox belum aktif QRIS
      const r = await fetch("https://api.sandbox.midtrans.com/v2/charge", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json",
                   Authorization: "Basic " + Buffer.from(M + ":").toString("base64") },
        body: JSON.stringify({ payment_type: type, transaction_details: { order_id: o.id, gross_amount: o.total } }),
      });
      d = await r.json();
      qr = (d.actions || []).find((a) => a.name === "generate-qr-code");
      if (qr) break;
    }
    if (!qr) return out(502, { error: d.status_message || "Midtrans menolak", detail: d });
    await fetch(`${U}/rest/v1/orders?id=eq.${encodeURIComponent(o.id)}`,
      { method: "PATCH", headers: H, body: JSON.stringify({ qr_url: qr.url }) });
    return out(200, { qrUrl: qr.url });
  } catch (err) { return out(500, { error: err.message }); }
};
