/** Single source of truth for outbound links and the install command. */
export const pkg = 'copperhead';

/**
 * git remote of the Copperhead repo (brand doc says animesh-chouhan; remote wins).
 * The repo moved from the chouhanindustries org to copperheadhq; GitHub 301s the
 * old path, but everything published from here uses the current one. Note that
 * src/repo-stats.ts deliberately does NOT follow this rename — see the comment
 * on `trackedDataSlug` there.
 */
export const repo = 'https://github.com/copperheadhq/copperhead';

export const site = 'https://copperhead.sh';

/**
 * The share card a page falls back to when it has none of its own: the site
 * card in public/. Named here rather than inlined in Base.astro because the
 * blog post route needs the same value for its JSON-LD `image`, and two
 * literals a directory apart is how a page ends up unfurling one picture and
 * telling search engines about another.
 */
export const siteCard = '/og-image.jpg';

/**
 * The hosted platform's address. PUBLIC_APP_URL overrides it for a build that
 * should point at a local copy of the cloud app:
 *
 *   PUBLIC_APP_URL=http://localhost:3000/ npm run build
 *
 * Unset, as in CI and production, it is app.copperhead.sh. Ends in a slash, so
 * paths join on to it.
 */
const app = (import.meta.env?.PUBLIC_APP_URL || 'https://app.copperhead.sh/').replace(/\/?$/, '/');

export const links = {
  repo,
  // Primary navbar CTA ("Book a demo") — books a Copperhead demo call.
  getStarted: 'https://cal.com/animeshchouhan/demo-copperhead',
  // The blog now lives on this site (spec §non-goals said chouhan.ai; superseded).
  // The docs are a separate Astro Starlight site on GitHub Pages (source: repo
  // docs/). They cannot live at /docs here: this Worker owns the whole apex.
  pricing: '/pricing/',
  blog: '/blog/',
  faq: '/blog/faq/',
  docs: 'https://docs.copperhead.sh/',
  // The hosted platform, Copperhead Cloud (the copperhead-cloud repo). This
  // site links to it and does nothing else with it: cloud SPEC §3.1 scopes
  // copperhead-site to "links only" and forbids auth code, a Supabase client
  // or any secret landing here.
  app,
  // A new conversation in the app, open to a visitor with no account: the
  // guest chat (copperhead-cloud, openspec guest-conversations). A prompt goes
  // along as #prompt=<percent-encoded text>, which the app reads once. For a
  // visitor with no account it is their first message, sent because they
  // pressed build on this site. A signed-in visitor is sent on to the
  // console's start board with the prompt in its box.
  newChat: `${app}new`,
  demoVideo: '/copperhead-demo.mp4',
  telegraphRepo: 'https://github.com/animesh-chouhan/open-telegraph',
  buildStory: 'https://chouhan.ai/building-with-claude',
  // Placeholder page on this site; chouhan.ai/research is a different thing.
  research: '/research/',
  // The code and data behind the research articles, one folder per study. A
  // research article without its own `code` repo falls back to this one.
  researchRepo: 'https://github.com/copperheadhq/copperhead-research',
  // copperbench's live leaderboard: language-model agents graded on real KiCad
  // edits. Its own domain (source: copperheadhq/copperbench, wrangler.jsonc),
  // kept apart from this site so the benchmark reads as neutral. The research
  // article on this site describes the method; this is where the results are.
  copperbench: 'https://copperbench.org/',
  // Fang, the hardware kernel behind simulation and verification, on its own
  // site (source: copperheadhq/fang). The About page links it.
  fang: 'https://fang.copperhead.sh/',
  // The long traffic record for the repo, drawn from the data branch that
  // .github/workflows/repo-stats.yml appends to daily.
  stats: '/stats/',
  // Service status, drawn on this domain from UptimeRobot's public record
  // (src/status.ts). Their hosted copy is the fallback linked from the page.
  status: '/status/',
  // Open roles. In the navbar and in the footer's Company column: it replaced
  // Discord in the bar.
  careers: '/careers/',
  // Who builds Copperhead, and the page carrying the Organization node. In the
  // footer's Company column and in the navbar, where it follows Careers so the
  // two company links sit together.
  about: '/about/',
  // Logos, colours and copy for press and partners, read from branding/ at
  // build time (src/brand.ts). In the footer's Company column.
  brand: '/brand/',
  // The Show HN launch thread, which made the front page.
  hn: 'https://news.ycombinator.com/item?id=49610059',
  // The thread for OpenAI's Navier-Stokes post, which made the same front page
  // the same day (news.ycombinator.com/front?day=2026-09-08).
  hnNavierStokes: 'https://news.ycombinator.com/item?id=49613262',
  // The Antler write-up, on chouhan.ai rather than this site's own /blog copy.
  antler: 'https://chouhan.ai/antler-crackathon',
  // General enquiries. copperhead.sh now has MX records on Cloudflare Email
  // Routing, so the domain receives mail; whether this particular address does
  // still depends on a routing rule (or a catch-all) existing for it there.
  contact: 'mailto:contact@copperhead.sh',
  // Applications. Separate from `contact` so a careers reply-to never lands in
  // the same thread as a sales enquiry, and so this address can be routed to a
  // different person without moving everything else with it. It is the fallback
  // behind every "Apply" button until `careersApply` and the per-role
  // `applyUrl`s are filled in: see `applyHref` in src/careers.ts.
  // TODO(careers): confirm a routing rule (or a catch-all) exists for this
  // address before the roles are announced anywhere. It is the destination of
  // every apply button while `careersApply` is null, so if nothing routes it,
  // applications bounce and nothing here reports it.
  careersEmail: 'mailto:careers@copperhead.sh',
  // This website's own repo, distinct from the product repo above; the 404
  // page points a reader who followed a broken internal link at its issues.
  siteIssues: 'https://github.com/copperheadhq/copperhead-site/issues',
  discord: 'https://discord.gg/24zYXuR3Pq',
  x: 'https://x.com/copperheadhq',
  linkedin: 'https://www.linkedin.com/company/copperheadhq',
  instagram: 'https://www.instagram.com/copperhead.hq/',
  youtube: 'https://www.youtube.com/@CopperheadHQ',
  reddit: 'https://www.reddit.com/r/copperheadhq/',
  chouhan: 'https://chouhan.ai',
  // The founder's own site. chouhan.ai above is the organisation, so a link on
  // the founder's name goes here instead.
  animesh: 'https://animeshchouhan.com',
  kicad: 'https://www.kicad.org/',
  openspec: 'https://github.com/Fission-AI/OpenSpec',
  license: `${repo}/blob/main/LICENSE`,
};

/**
 * The external application form every "Apply" button on /careers points at.
 *
 * Applications are collected on binary.so, one form per role. Each role's form
 * URL belongs in its own `applyUrl` in src/careers.ts; this is the general
 * form behind the index page's "Introduce yourself" button, and the fallback
 * for any role that has no form yet. Its spec is
 * .claude/skills/job-post/references/form-general-application.md, and the
 * per-role specs sit beside it.
 *
 * Null until that form exists. It is deliberately not a placeholder URL: a
 * button wired to a guessed address is a broken application nobody finds out
 * about, whereas null makes `applyHref` in src/careers.ts fall back to
 * `careersEmail` with the subject line already filled in. Set this to the real
 * form and every button on the section, index and role pages both, follows it
 * in one edit, labels included.
 *
 * TODO(careers): fill in with the binary.so form URL once it is built.
 */
export const careersApply: string | null = null;

/**
 * Quickstart block (acceptance W-3: the copy button copies exactly these lines).
 * Supersedes the website-content.md §8 `init`/`do` flow: this shows the
 * start-from-a-prompt pipeline (`copperhead create`, usecase-copperhead.md),
 * which scaffolds a new design from a brief rather than editing an existing repo.
 */
export const quickstart = [
  `npm i -g ${pkg}`,
  'export ANTHROPIC_API_KEY=<api-key>',
  'copperhead create --brief brief.md',
];

/**
 * The brief.md the quickstart points at, shown beside it (RunDemo) and in the
 * Antler write-up. A board a hardware team would actually ship: a battery
 * vibration monitor for motors and pumps, an nRF52840 reading a MEMS
 * accelerometer and reporting over BLE, on a primary cell. The current budget
 * is the load-bearing line, since it is what the agent refuses to break.
 * One string, so the renderings and their copy buttons cannot drift.
 */
export const exampleBrief = `# Wireless vibration sensor

A battery vibration monitor for motors and pumps that runs five years on one cell.

- nRF52840, BLE 5 to a plant gateway
- 3-axis MEMS accelerometer sampled at 3.2 kHz
- 3.6 V Li-SOCl2 primary cell, IP67 enclosure
- Average current budget: 15 µA`;
