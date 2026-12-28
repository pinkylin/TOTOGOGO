const db = require("./db");
const cache = new Map();
const fail = (m, code = 401) => Object.assign(new Error(m), { code });

async function identify(t) {
  const hit = cache.get(t);
  if (hit && hit.exp > Date.now()) return hit;
  const expected = String(process.env.LINE_CHANNEL_ID || "").trim();
  const [v, pr] = await Promise.all([
    fetch("https://api.line.me/oauth2/v2.1/verify?access_token=" + encodeURIComponent(t)),
    fetch("https://api.line.me/v2/profile", { headers: { Authorization: "Bearer " + t } })
  ]);
  const vj = await v.json().catch(() => ({}));
  if (!v.ok || String(vj.client_id) !== expected || !(vj.expires_in > 0))
    throw fail("bad token | line_status=" + v.status + " | line_client_id=" + vj.client_id + " | expected=" + (expected || "(empty)") + " | line_error=" + (vj.error_description || vj.error || "none"));
  const p = await pr.json().catch(() => ({}));
  if (!p.userId) throw fail("no profile");
  const rec = { userId: p.userId, name: p.displayName || "LINE user", exp: Date.now() + Math.min(vj.expires_in * 1000, 300000) };
  if (cache.size > 200) cache.clear();
  cache.set(t, rec);
  return rec;
}

module.exports = async function auth(req) {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "");
  if (!t) throw fail("no token");
  const u = await identify(t);
  const r = await db().query(
    "INSERT INTO members(line_user_id,name,role) VALUES($1,$2,CASE WHEN NOT EXISTS(SELECT 1 FROM members) THEN 'admin' ELSE 'pending' END) ON CONFLICT (line_user_id) DO UPDATE SET name=EXCLUDED.name RETURNING line_user_id,name,role",
    [u.userId, u.name]);
  return r.rows[0];
};
