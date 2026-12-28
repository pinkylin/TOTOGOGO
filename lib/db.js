const { Pool } = require("pg");
let pool;
module.exports = () => pool || (pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, ssl: { rejectUnauthorized: false } }));
