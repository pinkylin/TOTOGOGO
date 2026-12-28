const db = require("../lib/db");
const auth = require("../lib/auth");
const seed = require("../lib/seed");
const CHECK = [["證件","護照"],["證件","Visit Japan Web QR Code（截圖保存）"],["證件","電子機票／登機證"],["證件","住宿預約確認信"],["證件","旅行平安險"],["錢","日幣現金"],["錢","信用卡（確認海外手續費）"],["錢","手機加値 Suica／PASMO"],["預約","SHIBUYA SKY 票"],["預約","teamLab 票"],["預約","河口湖巴士"],["行李","eSIM／網卡"],["行李","行動電源（隨身攜帶）"],["行李","充電器與延長線"],["行李","常備藥"],["行李","保暖衣物與雨具"]];
module.exports = async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const me = await auth(req);
    const pool = db();
    if (me.role === "pending") return res.json({ me, pending: true });
    const has = (await pool.query("SELECT EXISTS(SELECT 1 FROM items) AS e")).rows[0].e;
    if (!has) {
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
      pool.query("SELECT key,value FROM settings WHERE key = ANY($1)", [["budget", "bookings", "checklist", "expenses", "rate"]]),
      pool.query("SELECT line_user_id,name,role FROM members ORDER BY created_at")]);
    const raw = {};
    st.rows.forEach(r => raw[r.key] = r.value);
    if (raw.checklist === undefined) {
      const list = CHECK.map((c, i) => ({ id: "d" + i, group: c[0], text: c[1], done: false }));
      raw.checklist = JSON.stringify(list);
      await pool.query("INSERT INTO settings(key,value) VALUES('checklist',$1) ON CONFLICT DO NOTHING", [raw.checklist]);
    }
    const J = k => { try { return JSON.parse(raw[k]) || []; } catch (e) { return []; } };
    res.json({ me, items: items.rows, meta: meta.rows, budget: +(raw.budget || 17000),
      kv: { bookings: J("bookings"), checklist: J("checklist"), expenses: J("expenses"), rate: +(raw.rate || 0.21) },
      people: members.rows.filter(m => m.role !== "pending").map(m => m.name),
      members: me.role === "admin" ? members.rows : [], days: seed.days.map(d => ({ d: d.d, w: d.w })) });
  } catch (e) { res.status(e.code || 500).json({ error: e.message }); }
};
