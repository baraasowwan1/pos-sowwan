import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
const backend = resolve(process.argv[2] || '../serversowpos1');
const server = readFileSync(join(backend, 'src/server.ts'), 'utf8');
const imports = new Map([...server.matchAll(/import\s+(\w+)\s+from\s+["']\.\/routes\/([^"']+)["']/g)].map(m => [m[1], m[2]]));
const mounts = [...server.matchAll(/app\.use\(["'](\/api\/[^"']+)["'],\s*(\w+)\)/g)].map(m => ({ prefix: m[1].slice(4), file: imports.get(m[2]) })).filter(m => m.file);
const supported = new Set(['POST /auth/login','GET /auth/me','POST /auth/logout','GET /settings','PUT /settings','POST /sales','GET /sales','GET /sales/:id','GET /sales/stats','GET /reports/summary','GET /inventory','POST /inventory/count','PATCH /products/:id/stock','DELETE /products/:id','GET /products/barcode/:code']);
for (const kind of ['products','customers','suppliers','branches','expenses','users']) {
  for (const [method, path] of [['GET',''],['GET','/:id'],['POST',''],['PUT','/:id']]) supported.add(`${method} /${kind}${path}`);
}
const rows = [];
for (const mount of mounts) {
  const text = readFileSync(join(backend, 'src/routes', `${mount.file}.ts`), 'utf8');
  for (const route of text.matchAll(/router\.(get|post|put|patch|delete)\(["']([^"']+)["']/g)) {
    const method = route[1].toUpperCase(); const path = (mount.prefix + route[2]).replace(/\/$/, '');
    const cloud = /^\/(stores|super-admin|plans|tickets|announcements|audit|master-catalog)/.test(path) || path === '/auth/admin';
    rows.push({ method, path, file: mount.file, state: supported.has(`${method} ${path}`) ? 'Implemented; see tests and limitations' : cloud ? 'Cloud administration; not a local endpoint' : 'NOT IMPLEMENTED locally — returns 501' });
  }
}
mkdirSync('docs', { recursive: true });
writeFileSync('docs/endpoint-audit.md', `# Offline endpoint inventory\n\nGenerated from both repository sources. This is a coverage inventory, not a claim of functional parity. UI-only features and dynamically composed paths require additional end-to-end tests.\n\n${rows.length} backend route declarations inspected; ${rows.filter(r => r.state.startsWith('Implemented')).length} matched the local service allowlist.\n\n| Method | Endpoint | Source | Local status |\n|---|---|---|---|\n${rows.map(r => `| ${r.method} | \`${r.path}\` | ${r.file}.ts | ${r.state} |`).join('\n')}\n`);
const calls = [];
for (const name of readdirSync('src/app').filter(n => /\.(ts|tsx)$/.test(n))) {
  const source = readFileSync(join('src/app', name), 'utf8');
  for (const match of source.matchAll(/(?:storeApi\.(?:get|post|put|patch|delete)|apiFetch|useApi(?:Cached)?(?:<[^;\n]*?>)?)\(\s*(["'`])([^"'`]+)\1/g)) calls.push(`${name}: ${match[2]}`);
}
writeFileSync('docs/frontend-api-calls.txt', [...new Set(calls)].sort().join('\n') + '\n');
console.log(`${rows.length} backend declarations inventoried; ${calls.length} frontend call sites found.`);
