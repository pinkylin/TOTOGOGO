const db = require("./db");
module.exports = async function auth(req) {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!t) throw Object.assign(new Error("no token"), { code: 401 });
  const expected = String(process.env.LINE_CHANNEL_ID || "").trim();
  const v = await fetch("https://api.line.me/oauth2/v2.1/verify?access_token=" + encodeURIComponent(t));
  const vj = await v.json();
  if (!v.ok || String(vj.client_id) !== expected || !(vj.expires_in > 0))
    throw Object.assign(new Error("bad token | line_status=" + v.status + " | line_client_id=" + vj.client_id + " | expected=" + (expected || "(empty)") + " | expires_in=" + vj.expires_in + " | line_error=" + (vj.error_description || vj.error || "none")), { code: 401 });
  const p = await (await fetch("https://api.line.me/v2/profile", { headers: { Authorization: "Bearer " + t } })).json();
  if (!p.userId) throw Object.assign(new Error("no profile"), { code: 401 });
  const pool = db();
  const cnt = (await pool.query("SELECT count(*)::int AS n FROM members")).rows[0].n;
  const role = cnt === 0 ? "admin" : "pending";
  await pool.query(
    "INSERT INTO members(line_user_id,name,role) VALUES($1,$2,$3) ON CONFLICT (line_user_id) DO UPDATE SET name=EXCLUDED.name",
    [p.userId, p.displayName, role]);
  return (await pool.query("SELECT line_user_id,name,role FROM members WHERE line_user_id=$1", [p.userId])).rows[0];
};
