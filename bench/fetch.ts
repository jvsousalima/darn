/**
 * Downloads two versions of each site, four years apart, from Common Crawl, a public archive of the web.
 * They stay on this computer: only the addresses are in the repository.
 * One request at a time. When it stops half way, run it again: it continues from where it stopped.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const CRAWLS = { old: ['CC-MAIN-2021-10', 'CC-MAIN-2021-17', 'CC-MAIN-2021-04'], new: ['CC-MAIN-2025-08', 'CC-MAIN-2025-13', 'CC-MAIN-2025-05'] };
const sites: string[] = JSON.parse(readFileSync('bench/sites.json', 'utf8'));
mkdirSync('bench/cache', { recursive: true });
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const HOST = 'https://data.commoncrawl.org';
interface Saved { status: string; filename: string; offset: string; length: string }

async function bytes(path: string, from: number, size: number): Promise<Buffer> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await wait(150 * attempt);
    try {
      const response = await fetch(`${HOST}/${path}`, { headers: { range: `bytes=${from}-${from + size - 1}` }, signal: AbortSignal.timeout(20_000) });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      if (response.status === 416) return Buffer.alloc(0);
      // 403 and 503 are how it says "slow down".
      console.log(`answer ${response.status}, waiting`);
      await wait(15_000 * attempt);
    } catch { /* Tries again. */ }
  }
  throw new Error('no answer');
}

const sizes = new Map<string, number>();
const known = new Map<string, string>();
const BLOCK = 4096;

/** The index of each crawl is a sorted text file of about 200 MB. Halving it takes some small reads instead of the whole file. */
async function lookUp(crawl: string, key: string): Promise<Saved[]> {
  const path = `cc-index/collections/${crawl}/indexes/cluster.idx`;
  if (!sizes.has(path)) sizes.set(path, Number((await fetch(`${HOST}/${path}`, { method: 'HEAD' })).headers.get('content-length')));
  const lineAt = async (block: number) => {
    const id = `${path}:${block}`;
    if (!known.has(id)) known.set(id, (await bytes(path, block * BLOCK, BLOCK * 2)).toString('utf8'));
    const text = known.get(id)!;
    return block === 0 ? text : text.slice(text.indexOf('\n') + 1);
  };
  let low = 0;
  let high = Math.floor(sizes.get(path)! / BLOCK);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((await lineAt(middle)).split(' ')[0]! < key) low = middle;
    else high = middle - 1;
  }
  const lines = (await lineAt(low)).split('\n').filter((line) => line.split('\t').length >= 4);
  const last = lines.findLastIndex((line) => line.split(' ')[0]! < key);
  const found: Saved[] = [];
  for (const line of lines.slice(Math.max(0, last), last + 2)) {
    const [, file, offset, length] = line.split('\t');
    const list = gunzipSync(await bytes(`cc-index/collections/${crawl}/indexes/${file}`, Number(offset), Number(length))).toString('utf8');
    found.push(...list.split('\n').filter((entry) => entry.startsWith(`${key} `)).map((entry) => JSON.parse(entry.slice(entry.indexOf('{'))) as Saved));
  }
  return found;
}

async function get(site: string, crawl: string): Promise<string | null> {
  const [host, ...path] = site.split('/');
  const key = `${host!.split('.').reverse().join(',')})/${path.join('/')}`;
  const saved = (await lookUp(crawl, key)).find(({ status, length }) => status === '200' && Number(length) > 2000);
  if (!saved) return null;
  const record = gunzipSync(await bytes(saved.filename, Number(saved.offset), Number(saved.length))).toString('utf8');
  // A record is its own header, the header of the answer and the page, with an empty line between them.
  const html = record.split('\r\n\r\n').slice(2).join('\r\n\r\n');
  return html.length > 1500 ? html : null;
}

for (const site of sites) {
  for (const side of ['old', 'new'] as const) {
    const file = `bench/cache/${site.replace(/\W+/g, '-')}.${side}.html`;
    if (existsSync(file)) continue;
    let result = 'not saved';
    for (const crawl of CRAWLS[side]) {
      const page = await get(site, crawl).catch((error: Error) => { result = error.message; return null; });
      if (!page) continue;
      writeFileSync(file, page);
      result = `${crawl} ${Math.round(page.length / 1000)} kB`;
      break;
    }
    console.log(site, side, result);
  }
}
