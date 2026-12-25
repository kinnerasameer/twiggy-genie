import fs from "node:fs";
import pg from "pg";

const read = (name) => fs.readFileSync(`data/twiggy_genie_v1/${name}.json`, "utf8");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

for (const table of ["restaurants", "dishes"]) {
  await db.query(
    `INSERT INTO ${table} SELECT * FROM jsonb_populate_recordset(NULL::${table}, $1) ON CONFLICT (id) DO NOTHING`,
    [read(table)]
  );
  const { rows } = await db.query(`SELECT count(*) FROM ${table}`);
  console.log(table, rows[0].count);
}
await db.end();
