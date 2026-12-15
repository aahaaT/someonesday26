// 개발용 서버: node scripts/serve.mjs [root] [port]
//  - 정적 파일 + /api/* (Firebase Cloud Functions와 같은 server/handle.mjs를 그대로 실행)
//  - 저장소는 메모리(서버를 끄면 사라짐). AI 키가 없으면 시험용 가짜 AI(mock)로 대답한다.
//  - 프로젝트 폴더에 .env 파일이 있으면 읽는다(예: AI_API_KEY=..., TEACHER_PASSWORD=...). .env는 GitHub에 올리지 않는다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] || '.');
const port = +(process.argv[3] || 5173);

if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
if (!process.env.AI_API_KEY && !process.env.AI_PROVIDER) process.env.AI_PROVIDER = 'mock';
process.env.TEACHER_PASSWORD ||= 'teacher-dev';
const { handle } = await import('../server/handle.mjs');
const { sharedMemoryStore } = await import('../server/store-memory.mjs');

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (url.pathname.startsWith('/api/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await handle(new Request(url, { method: req.method, headers: /** @type {any} */ (req.headers), body: req.method === 'GET' ? undefined : body }), process.env, sharedMemoryStore());
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  const path = decodeURIComponent(url.pathname);
  const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
  if (!file.startsWith(normalize(root))) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body); }
  catch { res.writeHead(404).end('not found'); }
}).listen(port, () => console.log(`http://localhost:${port}  (API: 메모리 저장소, AI: ${process.env.AI_PROVIDER || '키 모양으로 판단'}, 교사 비밀번호: .env 또는 teacher-dev)`));
