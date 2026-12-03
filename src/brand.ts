import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Everything the /brand/ page knows about the brand is read from branding/ at
// build time: the files from its folders, the words from COPY.md. The page is
// a view of that folder, not a second copy of it.

const root = join(process.cwd(), 'branding');
const pub = join(process.cwd(), 'public');
const DIRS = ['svg', 'png', 'kicad'];

/**
 * Absolute path of a file the brand page offers. Given as "svg/copperhead-mark.svg"
 * it is under branding/; given with a leading slash, as "/og-image.jpg", it is
 * under public/. The share cards are the second kind: they are the site's own
 * link previews, which other code points at, so they stay where they are served.
 */
export function brandPath(rel: string): string {
  return rel.startsWith('/') ? join(pub, rel) : join(root, rel);
}

/** Every servable file under branding/, relative to it. */
export function brandFiles(): string[] {
  return DIRS.flatMap((dir) =>
    readdirSync(join(root, dir), { withFileTypes: true })
      // Files only: a subfolder would get a route and fail the build on read.
      .filter((d) => d.isFile() && !d.name.startsWith('.'))
      .map((d) => `${dir}/${d.name}`),
  );
}

/**
 * The URL a brand file is served at, after checking it exists. A page that
 * names a file the folder no longer holds fails the build here rather than
 * shipping a download link that 404s.
 */
export function brandHref(rel: string): string {
  if (!existsSync(brandPath(rel))) {
    throw new Error(`brand page names ${rel.startsWith('/') ? `public${rel}` : `branding/${rel}`}, which does not exist`);
  }
  return rel.startsWith('/') ? rel : `/brand/${rel}`;
}

/** A file's size for a download label: "6 KB", "1.2 MB". */
export function brandSize(rel: string): string {
  const bytes = statSync(brandPath(rel)).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export interface CopyBlock {
  /** The section heading in COPY.md, e.g. "One-liner". */
  title: string;
  /** The quoted copy itself, one string per paragraph. */
  text: string[];
}

/**
 * The blocks of branding/COPY.md, by heading. Only sections whose copy is a
 * plain blockquote are returned; ones that carry their own sub-headings (the
 * website hero) are not copy to paste and are left out.
 */
export function copyBlocks(): Map<string, CopyBlock> {
  const md = readFileSync(join(root, 'COPY.md'), 'utf8');
  const blocks = new Map<string, CopyBlock>();

  for (const section of md.split(/^## /m).slice(1)) {
    const lines = section.split('\n');
    const title = lines[0].trim();
    const quoteStart = lines.findIndex((l) => l.startsWith('>'));
    if (quoteStart < 0) continue;

    let i = quoteStart;
    const quoted: string[] = [];
    while (i < lines.length && lines[i].startsWith('>')) {
      quoted.push(lines[i].replace(/^>\s?/, ''));
      i++;
    }
    if (quoted.some((l) => l.startsWith('#'))) continue;

    // The page prints these as plain text and puts them on a copy button, so
    // markup would reach readers as literal asterisks. Fail instead.
    if (quoted.some((l) => /[*`\[_]/.test(l))) {
      throw new Error(`branding/COPY.md: the "${title}" block has Markdown in its quote; copy blocks must be plain text`);
    }

    const text = quoted
      .join('\n')
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean);

    blocks.set(title, { title, text });
  }
  return blocks;
}
