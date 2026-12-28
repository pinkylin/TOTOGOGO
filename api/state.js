const db = require("../lib/db");
const auth = require("../lib/auth");
const seed = require("../lib/seed");
module.exports = async (req, res) => {
  try {
    const me = await auth(req);
    const pool = db();
    if (me.role === "pending") return res.json({ me, pending: true });
    const n = (await pool.query("SELECT count(*)::int AS n FROM items")).rows[0].n;
    if (n === 0) {
      for (let i = 0; i < seed.days.length; i++) {
        const d = seed.days[i];
        await pool.query("INSERT INTO day_meta(day,title,comment) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [i, d.title, d.cm || ""]);
        for (let j = 0; j < d.items.length; j++) {
          const it = d.items[j];
          await pool.query("INSERT INTO items(day,sort,time_label,note,cost) VALUES($1,$2,$3,$4,$5)", [i, j, it.t, it.n, it.c]);
        }
      }
      await pool.query("INSERT INTO settings(key,value) VALUES('budget',$1) ON CONFLICT DO NOTHING", [String(seed.budget)]);
    }
    const [items, meta, st, members] = await Promise.all([
      pool.query("SELECT id,day,sort,time_label,note,cost,updated_by,updated_at FROM items ORDER BY day,sort,id"),
      pool.query("SELECT day,title,comment,updated_by FROM day_meta ORDER BY day"),
      pool.query("SELECT value FROM settings WHERE key='budget'"),
      pool.query("SELECT line_user_id,name,role FROM members ORDER BY created_at")]);
    res.json({ me, items: items.rows, meta: meta.rows, budget: +(st.rows[0]?.value || 17000),
      members: me.role === "admin" ? members.rows : [], days: seed.days.map(d => ({ d: d.d, w: d.w })) });
  } catch (e) { res.status(e.code || 500).json({ error: e.message }); }
};
