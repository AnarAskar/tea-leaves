// In-memory stand-in for Supabase (auth, tables, storage), Telegram and the
// translator. Used only by `npm run dev:test`; it makes no network requests.
import { readFileSync } from "node:fs";

const SEED = new URL(
  "../../supabase/migrations/005_seed_mynu_menu.sql",
  import.meta.url,
);

// Reads the rows of `insert into public.<table> (cols) values (...);`
function readInserts(sql, table) {
  const rows = [];
  const insert = new RegExp(
    `insert into public\\.${table} \\(([^)]*)\\) values \\(((?:'(?:[^']|'')*'|[^')])*)\\)`,
    "gi",
  );
  for (const [, columns, values] of sql.matchAll(insert)) {
    const parsed = [...values.matchAll(/'((?:[^']|'')*)'|[^\s,']+/g)].map((m) => {
      if (m[1] !== undefined) return m[1].replace(/''/g, "'");
      if (m[0] === "null") return null;
      if (m[0] === "true" || m[0] === "false") return m[0] === "true";
      return Number(m[0]);
    });
    rows.push(
      Object.fromEntries(columns.split(",").map((c, i) => [c.trim(), parsed[i]])),
    );
  }
  return rows;
}

function seed() {
  const sql = readFileSync(SEED, "utf8");
  const categories = readInserts(sql, "categories")
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c, i) => ({
      ...c,
      sort_order: i,
      available_from: null,
      available_until: null,
    }));
  const counts = {};
  const menu_items = readInserts(sql, "menu_items").map((item, i) => {
    const position = counts[item.category_id] ?? 0;
    counts[item.category_id] = position + 1;
    return {
      ...item,
      id: i + 1,
      tags: item.tags.replace(/[{}"]/g, "").split(",").filter(Boolean),
      addons: [],
      sort_order: position,
      created_at: new Date(1.7e12 + i * 1000).toISOString(),
    };
  });
  const tables = Array.from({ length: 5 }, (_, i) => ({
    number: i + 1,
    token: `test-table-${i + 1}`,
  }));
  return { categories, menu_items, tables };
}

const DEFAULTS = {
  categories: () => ({ sort_order: 0, available_from: null, available_until: null }),
  menu_items: (rows) => ({
    id: Math.max(0, ...rows.map((r) => r.id)) + 1,
    sort_order: 0,
    tags: [],
    addons: [],
    is_available: true,
    created_at: new Date().toISOString(),
  }),
  tables: () => ({}),
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function send(res, status, body) {
  res.statusCode = status;
  if (body === undefined) return res.end();
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

function makeSession(email) {
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    email,
    aud: "authenticated",
    role: "authenticated",
  };
  const expires_in = 7 * 24 * 3600;
  const expires_at = Math.floor(Date.now() / 1000) + expires_in;
  const claims = { sub: user.id, email, role: user.role, exp: expires_at };
  return {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.test`,
    refresh_token: "test",
    token_type: "bearer",
    expires_in,
    expires_at,
    user,
  };
}

export function createTestBackend() {
  const db = seed();
  const files = new Map();

  function handleTable(req, res, url, body) {
    const name = url.pathname.split("/").pop();
    const rows = db[name];
    if (!rows) return send(res, 404, { message: `Unknown test table "${name}"` });

    const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq."));
    const matches = (row) =>
      filters.every(([key, value]) => String(row[key]) === value.slice(3));

    if (req.method === "GET") {
      const order = (url.searchParams.get("order") || "")
        .split(",")
        .filter(Boolean)
        .map((o) => o.split("."));
      const result = rows.filter(matches).sort((a, b) => {
        for (const [key, direction] of order) {
          if (a[key] === b[key]) continue;
          return (a[key] > b[key] ? 1 : -1) * (direction === "desc" ? -1 : 1);
        }
        return 0;
      });
      if (!(req.headers.accept || "").includes("vnd.pgrst.object")) {
        return send(res, 200, result);
      }
      return result.length === 1
        ? send(res, 200, result[0])
        : send(res, 406, {
            code: "PGRST116",
            message: "Not a single row",
            details: `The result contains ${result.length} rows`,
          });
    }

    if (req.method === "POST") {
      const key = name === "tables" ? "number" : "id";
      for (const input of [].concat(JSON.parse(body))) {
        const row = { ...DEFAULTS[name](rows), ...input };
        if (rows.some((r) => r[key] === row[key])) {
          return send(res, 409, { code: "23505", message: "duplicate key" });
        }
        rows.push(row);
      }
      return send(res, 201);
    }

    // Never change every row by accident.
    if (!filters.length) return send(res, 400, { message: "Missing filter" });

    if (req.method === "PATCH") {
      const changes = JSON.parse(body);
      const updated = rows.filter(matches);
      updated.forEach((row) => Object.assign(row, changes));
      return (req.headers.prefer || "").includes("return=representation")
        ? send(res, 200, updated)
        : send(res, 204);
    }
    if (req.method === "DELETE") {
      const removed = rows.filter(matches);
      db[name] = rows.filter((row) => !matches(row));
      if (name === "categories") {
        const ids = new Set(removed.map((c) => c.id));
        db.menu_items = db.menu_items.filter((i) => !ids.has(i.category_id));
      }
      return send(res, 204);
    }
    return send(res, 405, { message: "Method not allowed" });
  }

  function handleStorage(req, res, url, body) {
    const path = decodeURIComponent(url.pathname);
    const publicPrefix = "/storage/v1/object/public/";
    if (req.method === "GET" && path.startsWith(publicPrefix)) {
      const file = files.get(path.slice(publicPrefix.length));
      if (!file) return send(res, 404, { message: "Not found" });
      res.setHeader("Content-Type", file.type);
      return res.end(file.data);
    }
    if (req.method === "POST" || req.method === "PUT") {
      const key = path.replace("/storage/v1/object/", "");
      files.set(key, parseUpload(req.headers["content-type"] || "", body));
      return send(res, 200, { Id: key, Key: key });
    }
    return send(res, 404, { message: "Not found" });
  }

  return async function handle(req, res, next) {
    const url = new URL(req.url, "http://test");
    const { pathname } = url;
    if (!/^\/(auth|rest|storage)\/v1\/|^\/api\//.test(pathname)) return next();

    try {
      const body = await readBody(req);
      if (pathname.startsWith("/rest/v1/")) return handleTable(req, res, url, body);
      if (pathname.startsWith("/storage/v1/")) return handleStorage(req, res, url, body);
      if (pathname === "/auth/v1/token") {
        return send(res, 200, makeSession(JSON.parse(body).email || "test@example.com"));
      }
      if (pathname === "/auth/v1/user") {
        return send(res, 200, makeSession("test@example.com").user);
      }
      if (pathname === "/auth/v1/logout") return send(res, 204);
      if (pathname === "/api/telegram") {
        console.log("\n[test mode] Telegram message (not sent):", body.toString());
        return send(res, 200, { ok: true });
      }
      if (pathname === "/api/translate") {
        const { text, target } = JSON.parse(body);
        return send(res, 200, { ok: true, translation: `[${target}] ${text}` });
      }
      return send(res, 404, { message: "Not available in test mode" });
    } catch (err) {
      console.error("[test mode]", err);
      return send(res, 500, { message: err.message });
    }
  };
}

// supabase-js uploads a Blob as multipart form data; keep only the file part.
function parseUpload(contentType, body) {
  const boundary = contentType.match(/boundary=(.+)$/)?.[1];
  if (!boundary) return { type: contentType, data: body };
  const delimiter = Buffer.from(`--${boundary}`);
  let start = body.indexOf(delimiter);
  while (start !== -1) {
    const end = body.indexOf(delimiter, start + delimiter.length);
    if (end === -1) break;
    const headerEnd = body.indexOf("\r\n\r\n", start);
    const headers = body.subarray(start, headerEnd).toString();
    if (/filename=/i.test(headers)) {
      return {
        type: headers.match(/content-type:\s*(\S+)/i)?.[1] || "image/webp",
        data: body.subarray(headerEnd + 4, end - 2),
      };
    }
    start = end;
  }
  throw new Error("Upload had no file");
}
