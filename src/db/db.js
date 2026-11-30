import { Pool } from "pg";
import "dotenv/config"

// Configure PostgreSQL connection pool matching Docker environment
const pool = new Pool({
  user: process.env.user || "postgres",
  host: process.env.host || "localhost",
  database: process.env.database,
  password: process.env.password,
  port: process.env.port || 5432,
});

export default pool;
