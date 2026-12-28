const db = require("../lib/db");
const auth = require("../lib/auth");
const KV = {
  bookings: { type: 12, title: 80, when: 40, code: 40, note: 300 },
  checklist: { group: 20, text: 100, done: "b" },
  expenses: { title: 80, amount: "n", payer: 30 }
};
const coerce = (t, v) => t === "n" ? (Number(v) || 0) : t === "b" ? !!v : String(v ?? "").slice(0, t);
const dflt = t => t === "n" ? 0 : t === "b" ? false : "";
async function kvTx(pool, key, fn) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("INSERT INTO settings(key,value) VALUES($1,'[]') ON CONFLICT (key) DO NOTHING", [key]);
    const r = await c.query("SELECT value FROM settings WHERE key=$1 FOR UPDATE", [key]);
    let a = [];
    try { a = JSON.parse(r.rows[0].value) || []; } catch (e) { a = []; }
    a = fn(a);
    if (a.length > 300) throw Object.assign(new Error("too many"), { code: 400 });
    await c.query("UPDATE settings SET value=$2 WHERE key=$1", [key, JSON.stringify(a)]);
    await c.query("COMMIT");
    return a;
  } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; } finally { c.release(); }
}
module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") return res.status(405).end();
    const me = await auth(req);
    if (!["admin", "editor"].includes(me.role)) return res.status(403).json({ error: "forbidden" });
    const b = req.body || {}, pool = db(), s = (v, m) => String(v ?? "").slice(0, m);
    switch (b.action) {
      case "add_item": {
        const day = parseInt(b.day);
        if (!(day >= 0 && day < 30)) return res.status(400).json({ error: "bad day" });
        const r = await pool.query("INSERT INTO items(day,sort,time_label,note,cost,updated_by) VALUES($1,(SELECT COALESCE(MAX(sort),0)+1 FROM items WHERE day=$1),'時間','新行程',0,$2) RETURNING id,day,sort,time_label,note,cost,updated_by,updated_at", [day, me.name]);
        return res.json({ item: r.rows[0] });
      }
      case "update_item":
        await pool.query("UPDATE items SET time_label=$2,note=$3,cost=$4,updated_by=$5,updated_at=now() WHERE id=$1",
          [parseInt(b.id), s(b.time_label, 40), s(b.note, 500), parseInt(b.cost) || 0, me.name]);
        return res.json({ ok: 1 });
      case "delete_item":
        await pool.query("DELETE FROM items WHERE id=$1", [parseInt(b.id)]);
        return res.json({ ok: 1 });
      case "update_day":
        await pool.query("INSERT INTO day_meta(day,title,comment,updated_by) VALUES($1,$2,$3,$4) ON CONFLICT (day) DO UPDATE SET title=EXCLUDED.title,comment=EXCLUDED.comment,updated_by=EXCLUDED.updated_by,updated_at=now()",
          [parseInt(b.day), s(b.title, 80), s(b.comment, 1000), me.name]);
        return res.json({ ok: 1 });
      case "set_budget":
        await pool.query("INSERT INTO settings(key,value) VALUES('budget',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [String(parseInt(b.value) || 0)]);
        return res.json({ ok: 1 });
      case "set_rate": {
        const v = Number(b.value);
        if (!(v > 0.001 && v < 1)) return res.status(400).json({ error: "bad rate" });
        await pool.query("INSERT INTO settings(key,value) VALUES('rate',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [String(v)]);
        return res.json({ ok: 1 });
      }
      case "kv": {
        const spec = KV[b.key];
        if (!spec) return res.status(400).json({ error: "bad key" });
        const o = b.item || b.fields || {};
        const list = await kvTx(pool, b.key, a => {
          if (b.op === "add") {
            const it = { id: Math.random().toString(36).slice(2, 10) };
            for (const [f, t] of Object.entries(spec)) it[f] = o[f] !== undefined ? coerce(t, o[f]) : dflt(t);
            return a.concat(it);
          }
          if (b.op === "patch") return a.map(x => { if (x.id !== b.id) return x; const y = { ...x }; for (const [f, t] of Object.entries(spec)) if (o[f] !== undefined) y[f] = coerce(t, o[f]); return y; });
          if (b.op === "del") return a.filter(x => x.id !== b.id);
          throw Object.assign(new Error("bad op"), { code: 400 });
        });
        return res.json({ list });
      }
      case "set_role":
        if (me.role !== "admin") return res.status(403).json({ error: "admin only" });
        if (!["editor", "pending"].includes(b.role) || b.line_user_id === me.line_user_id) return res.status(400).json({ error: "bad request" });
        await pool.query("UPDATE members SET role=$2 WHERE line_user_id=$1", [b.line_user_id, b.role]);
        return res.json({ ok: 1 });
      default: return res.status(400).json({ error: "unknown action" });
    }
  } catch (e) { res.status(e.code || 500).json({ error: e.message }); }
};
