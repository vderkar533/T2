const sql = require("mssql");
const env = require("./config/env");

const SAFE_IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_.]*$/;

function assertSafeIdentifier(identifier) {
  if (!SAFE_IDENTIFIER_RE.test(String(identifier || ""))) {
    throw new Error(`Unsafe SQL identifier rejected: ${identifier}`);
  }
}

function convertLimitOne(query) {
  const trimmed = query.trim();
  if (!/\sLIMIT\s+1\s*;?$/i.test(trimmed)) return query;

  const withoutLimit = query.replace(/\s+LIMIT\s+1\s*;?\s*$/i, "");
  return withoutLimit.replace(/^\s*SELECT\s+/i, "SELECT TOP (1) ");
}

/**
 * Converts `?` positional placeholders to `@pN` while leaving `?` inside
 * single-quoted SQL string literals untouched.
 */
function convertPlaceholders(query, params) {
  const source = convertLimitOne(query);
  let output = "";
  let index = 0;
  let inSingleQuote = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "'") {
      output += ch;
      if (inSingleQuote && source[i + 1] === "'") {
        output += source[i + 1];
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (ch === "?" && !inSingleQuote) {
      index += 1;
      output += `@p${index}`;
      continue;
    }

    output += ch;
  }

  return {
    query: output,
    paramNames: params.map((_value, paramIndex) => `p${paramIndex + 1}`),
  };
}

function addInsertOutput(query) {
  if (!/^\s*INSERT\s+INTO\s+/i.test(query) || /\bOUTPUT\s+INSERTED\./i.test(query)) {
    return query;
  }

  const valuesIndex = query.search(/\bVALUES\b/i);
  if (valuesIndex === -1) return query;

  return `${query.slice(0, valuesIndex)}OUTPUT INSERTED.id AS insertId\n${query.slice(valuesIndex)}`;
}

const poolConfig = {
  server: env.db.server,
  port: env.db.port,
  database: env.db.database,
  user: env.db.user,
  password: env.db.password,
  options: {
    encrypt: env.db.encrypt,
    trustServerCertificate: env.db.trustServerCertificate,
    trustedConnection: env.db.trustedConnection,
  },
  pool: {
    max: env.db.connectionLimit,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(poolConfig)
      .connect()
      .then((connectedPool) => {
        connectedPool.on("error", (err) => {
          console.error("[db:pool-error]", err.message);
        });
        return connectedPool;
      })
      .catch((err) => {
        poolPromise = null;
        throw err;
      });
  }
  return poolPromise;
}

async function query(sqlText, params = []) {
  const normalizedParams = Array.isArray(params) ? params : [];
  const { query: preparedSql, paramNames } = convertPlaceholders(sqlText, normalizedParams);
  const executableSql = addInsertOutput(preparedSql);
  const pool = await getPool();
  const request = pool.request();

  normalizedParams.forEach((value, index) => {
    request.input(paramNames[index], value);
  });

  const result = await request.query(executableSql);
  const rows = result.recordset || [];
  const isInsert = /^\s*INSERT\s+INTO\s+/i.test(sqlText);
  const isSelect = /^\s*(WITH\b[\s\S]+?\bSELECT\b|SELECT\b|EXEC\b)/i.test(sqlText);

  if (isInsert) {
    return [
      {
        insertId: rows[0]?.insertId || rows[0]?.id || null,
        affectedRows: result.rowsAffected?.[0] || 0,
      },
    ];
  }

  if (isSelect) {
    return [rows];
  }

  return [{ affectedRows: result.rowsAffected?.[0] || 0 }];
}

async function insertIfMissing(tableName, columns, values, whereClause) {
  assertSafeIdentifier(tableName);
  columns.forEach(assertSafeIdentifier);
  const columnList = columns.join(", ");
  const placeholders = columns.map(() => "?").join(", ");
  await query(
    `INSERT INTO ${tableName} (${columnList})
     SELECT ${placeholders}
     WHERE NOT EXISTS (SELECT 1 FROM ${tableName} WHERE ${whereClause})`,
    values
  );
}

async function close() {
  if (!poolPromise) return;
  const pool = await poolPromise;
  poolPromise = null;
  await pool.close();
}

module.exports = {
  close,
  convertPlaceholders,
  insertIfMissing,
  query,
  sql,
};
