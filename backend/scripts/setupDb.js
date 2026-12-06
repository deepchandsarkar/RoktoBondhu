// Creates the whole database from database/schema.sql.
// Use it once for a new (e.g. cloud) database:  npm run setup-db
// WARNING: it deletes the existing "roktobondhu" database first.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaFile = path.join(here, "../../database/schema.sql");
const dbName = process.env.DB_NAME || "roktobondhu";

let sql = fs.readFileSync(schemaFile, "utf8");
// schema.sql uses the name "roktobondhu"; follow DB_NAME if it is different
if (dbName !== "roktobondhu") sql = sql.replace(/\broktobondhu\b(?=\s*(;|CHARACTER))/g, dbName);

const conn = await mysql.createConnection({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  multipleStatements: true,
  ssl: process.env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
});

try {
  await conn.query(sql);
  const [tables] = await conn.query(`SHOW TABLES FROM \`${dbName}\``);
  console.log(`Database "${dbName}" is ready with ${tables.length} tables.`);
  console.log('Next: run "npm run create-admin" to make your admin account.');
} catch (err) {
  console.error("Database setup failed:", err.message);
  process.exitCode = 1;
} finally {
  await conn.end();
}