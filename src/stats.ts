/**
 * Build-time fetch of live adoption stats (GitHub stars, npm installs). Runs in
 * the Astro build (Node), so the numbers are baked into the HTML: no client JS,
 * no layout shift, no visitor-facing rate limits. The refresh cadence is the
 * deploy cadence: Cloudflare's Git integration owns the build, and since it has
 * no cron of its own, .github/workflows/cloudflare-refresh.yml POSTs a deploy
 * hook every six hours to keep the numbers current.
 *
 * A failed fetch does not blank the number. It used to: the value went null and
 * the navbar chip lost its count until a later build happened to get through.
 * Now a miss falls back to the last count on record. Every build writes the
 * numbers it rendered to /adoption.json (src/pages/adoption.json.ts), and a
 * build whose fetch fails reads that file back from the live site and shows the
 * same number again, until a fetch succeeds and replaces it. Stars have a second
 * record in the repo-stats data branch, for a build that cannot read the live
 * site, and `seed` below is the floor under both, so a build never ships
 * without a number.
 *
 * ES modules are singletons, so the fetches run once for the whole build even
 * though RunDemo, the navbar and TrendChart all import from it.
 */
import { pkg, repo, site } from './config';

// Strip the origin so the same value feeds both the API path and any link.
const ghSlug = repo.replace(/^https?:\/\/github\.com\//, '');

// GITHUB_TOKEN is present in Actions and in Cloudflare's build environment; it
// lifts the unauthenticated 60/hr rate limit that a scheduled build would
// otherwise brush against. Optional locally.
const ghToken = process.env.GITHUB_TOKEN;

/**
 * A miss is invisible on the page: it shows the last recorded count, which looks
 * the same whether the repo is private, the API is down or the token has
 * expired. So every miss says why on stderr, which is the Cloudflare build log,
 * and that log is the only place a stale number shows.
 */
function warn(message: string): null {
  console.warn(`[stats] ${message}`);
  return null;
}

/**
 * The status alone does not say why it failed. GitHub puts the explanation in a
 * JSON `message` and the quota in the rate limit headers, and those are what
 * separate an expired token from an unauthorised one from an exhausted budget.
 * Reading the body consumes the response, which is safe because every caller
 * here is already on a failure path.
 */
async function reason(res: Response): Promise<string> {
  const limit = res.headers.get('x-ratelimit-limit');
  const quota = limit ? `, quota ${res.headers.get('x-ratelimit-remaining') ?? '?'}/${limit}` : '';
  let message = '';
  try {
    const body = (await res.json()) as { message?: unknown; error?: unknown };
    const text = typeof body.message === 'string' ? body.message : body.error;
    if (typeof text === 'string') message = `, ${text}`;
  } catch {
    // a non-JSON error page carries nothing worth quoting
  }
  return `HTTP ${res.status} ${res.statusText}${message}${quota}`;
}

/**
 * Every request here gives up after ten seconds. A stalled connection would
 * otherwise hold the whole build behind a number in the navbar, and a timeout
 * lands in the same catch as any other failure, which now means the last
 * recorded count rather than none.
 */
const timeout = () => AbortSignal.timeout(10_000);

async function fetchRepo(withToken: boolean): Promise<Response> {
  return fetch(`https://api.github.com/repos/${ghSlug}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(withToken && ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
    },
    signal: timeout(),
  });
}

async function ghStars(): Promise<number | null> {
  try {
    // A token is worse than no token at all here: the repo is public, so an
    // anonymous request is the ground truth and the header can only ever take
    // the stat down. Expired credentials earn a 401. A fine-grained token whose
    // repository access does not list this repo earns a 404, because GitHub will
    // not confirm a repo it thinks the caller cannot see. Org SSO enforcement or
    // a spent quota earns a 403. Keying this retry to 401 alone therefore
    // rescued one of those three and left the other two looking exactly like a
    // repo that was never published. So retry once without the header on any
    // failure and spend the anonymous budget rather than the star count. A
    // request that throws, the ten-second timeout included, counts as a failure
    // too: left to the outer catch it would skip the retry.
    let res: Response | null = null;
    if (ghToken) {
      try {
        res = await fetchRepo(true);
        if (!res.ok) {
          warn(`GitHub refused the token (${await reason(res)}), retrying unauthenticated`);
          res = null;
        }
      } catch (err) {
        warn(`the request with the token failed (${err}), retrying unauthenticated`);
      }
    }
    res ??= await fetchRepo(false);

    if (!res.ok) return warn(`no GitHub stars: ${await reason(res)}`);
    const data = await res.json();
    if (typeof data.stargazers_count !== 'number') {
      return warn('no GitHub stars: no stargazers_count in the response');
    }
    return data.stargazers_count;
  } catch (err) {
    return warn(`no GitHub stars: ${err}`);
  }
}

async function npmDownloads(): Promise<number | null> {
  try {
    const res = await fetch(
      `https://api.npmjs.org/downloads/point/last-month/${pkg}`,
      { signal: timeout() },
    );
    if (!res.ok) return warn(`no npm installs: ${await reason(res)}`);
    const data = await res.json();
    if (typeof data.downloads !== 'number') {
      return warn('no npm installs: no downloads in the response');
    }
    return data.downloads;
  } catch (err) {
    return warn(`no npm installs: ${err}`);
  }
}

type Key = 'stars' | 'downloads';

/** A count and the day it was last read from GitHub or npm (YYYY-MM-DD, UTC). */
export interface Count {
  value: number;
  asOf: string;
}

type Records = Partial<Record<Key, Count>>;

/** Where the counts are published, and where a failed build reads them back from. */
const adoptionPath = '/adoption.json';

/**
 * The floor under the fallback: the counts on the day it was added. Only used
 * when the fetch misses and no record is newer, which in practice means the
 * first deploy of a fresh copy, or no record readable at build time. It goes
 * stale and that is fine; a number a few weeks old is still the right number to
 * show rather than none. Bump it by hand whenever it is convenient.
 */
const seed: Record<Key, Count> = {
  stars: { value: 760, asOf: '2026-12-10' },
  downloads: { value: 954, asOf: '2026-12-10' },
};

function isCount(c: unknown): c is Count {
  if (typeof c !== 'object' || c === null) return false;
  const { value, asOf } = c as Record<string, unknown>;
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    typeof asOf === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(asOf)
  );
}

/**
 * What the live site last shipped. The deployed copy of /adoption.json is the
 * record: each build writes the counts it rendered, fresh or carried, so the
 * last good number survives any run of failed fetches. Each entry is checked on
 * its own, so one malformed field costs that count its record and not both.
 */
async function lastShipped(): Promise<Records> {
  const url = `${site}${adoptionPath}`;
  try {
    const res = await fetch(url, { signal: timeout() });
    if (!res.ok) {
      warn(`no last recorded counts: ${url} answered ${await reason(res)}`);
      return {};
    }
    const data = (await res.json()) as Record<string, unknown>;
    const last: Records = {};
    for (const key of ['stars', 'downloads'] as const) {
      const c = data[key];
      if (isCount(c)) last[key] = { value: c.value, asOf: c.asOf };
    }
    return last;
  } catch (err) {
    warn(`no last recorded counts: ${url}: ${err}`);
    return {};
  }
}

/**
 * The daily star record the repo-stats workflow keeps on the data branch, as
 * src/repo-stats.ts reads it for /stats/. It comes from raw.githubusercontent.com,
 * which sits behind neither the API's rate limit nor this site's own Cloudflare
 * settings, so it still answers when the API refuses the build and the build
 * cannot read copperhead.sh either. Imported only on a miss: the module fetches
 * as it loads, and a build with fresh numbers has no use for it here.
 */
async function trackedStars(): Promise<Count | undefined> {
  try {
    const { repoStats } = await import('./repo-stats');
    const latest = repoStats?.stars.at(-1);
    if (!latest) {
      warn('no star record on the repo-stats data branch');
      return undefined;
    }
    return { value: latest.value, asOf: latest.date };
  } catch (err) {
    warn(`no star record on the repo-stats data branch: ${err}`);
    return undefined;
  }
}

const [freshStars, freshDownloads] = await Promise.all([ghStars(), npmDownloads()]);

// Only asked for when something missed, so a normal build makes no extra request.
const none: Records = {};
const [last, tracked] = await Promise.all([
  freshStars === null || freshDownloads === null ? lastShipped() : none,
  freshStars === null ? trackedStars() : undefined,
]);

const today = new Date().toISOString().slice(0, 10);

/**
 * The fresh count when there is one. Otherwise the newest of the records,
 * and on a tie the one listed first. The seed comes last, so it is used only
 * when it is newer than every record, which also means a seed bumped by hand
 * takes effect while every fetch is failing.
 */
function settle(
  fresh: number | null,
  what: string,
  records: [where: string, count: Count | undefined][],
): Count {
  if (fresh !== null) return { value: fresh, asOf: today };
  let pick: [string, Count] | undefined;
  for (const [where, count] of records) {
    if (count && (!pick || count.asOf > pick[1].asOf)) pick = [where, count];
  }
  const [where, count] = pick!;
  console.warn(`[stats] showing the ${what} from ${where}: ${count.value}, as of ${count.asOf}`);
  return count;
}

/** The counts with the day each was read, for /adoption.json. */
export const counts: Record<Key, Count> = {
  stars: settle(freshStars, 'GitHub stars', [
    [`the live ${adoptionPath}`, last.stars],
    ['the repo-stats data branch', tracked],
    ['the seed in src/stats.ts', seed.stars],
  ]),
  downloads: settle(freshDownloads, 'npm installs', [
    [`the live ${adoptionPath}`, last.downloads],
    ['the seed in src/stats.ts', seed.downloads],
  ]),
};

/** Never null: a missed fetch shows the last recorded count instead. */
export const stats = {
  stars: counts.stars.value,
  downloads: counts.downloads.value,
};

/** 1240 -> "1.2k", 12400 -> "12k", 980 -> "980". */
export function compact(n: number): string {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${k >= 10 ? Math.round(k) : k.toFixed(1)}k`;
}
