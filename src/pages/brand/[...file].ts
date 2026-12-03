import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import { brandFiles, brandPath } from '../../brand';

// The brand assets, served at /brand/<dir>/<file> straight out of branding/.
// The masters stay where the README documents them rather than being copied
// into public/, so a re-exported logo reaches the site on the next build and
// there is no second copy to forget.
export function getStaticPaths() {
  return brandFiles().map((rel) => ({ params: { file: rel } }));
}

const types: Record<string, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
  // KiCad footprints are S-expression text; served as a download.
  kicad_mod: 'application/octet-stream',
};

export const GET: APIRoute = ({ params }) => {
  const rel = params.file as string;
  const ext = rel.slice(rel.lastIndexOf('.') + 1);
  return new Response(readFileSync(brandPath(rel)), {
    headers: { 'Content-Type': types[ext] ?? 'application/octet-stream' },
  });
};
