import type { APIRoute } from 'astro';
import { counts } from '../stats';

// The record the next build falls back on. src/stats.ts reads this file back
// from the live site when a GitHub or npm fetch fails, so whatever this build
// rendered, fresh or carried forward, is what a failed build shows next. The
// date on each count is the day it was last fetched, not the day of this build,
// so a carried number says how old it is.
export const GET: APIRoute = () =>
  new Response(JSON.stringify(counts, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/json' },
  });
