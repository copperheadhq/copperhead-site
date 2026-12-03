/**
 * The FAQ, as data. It lives here rather than in the page because three
 * surfaces render it — /blog/faq in full, a short section on the homepage and
 * the pricing questions on /pricing — and a copy-paste between them would be
 * exactly the drift this product exists to catch.
 *
 * Answers are small HTML fragments so a few can carry links and inline code.
 * `stripTags` gives the JSON-LD the same string without markup, which keeps the
 * structured data and the visible answer from parting company.
 *
 * Questions are phrased the way people search ("Can AI design a PCB?", "Is
 * Copperhead free?") and each answer opens with a sentence that stands on its
 * own and names Copperhead, because that first sentence is what a search
 * snippet or an AI answer engine lifts. Each question is marked up as FAQPage
 * on one page only: `groups` on /blog/faq, `pricing` on /pricing.
 */
import { links, pkg } from './config';

export interface FaqItem {
  q: string;
  a: string;
}

export interface FaqGroup {
  title: string;
  items: FaqItem[];
}

// The homepage shows the first two questions of each group, so the order
// inside a group is a ranking: the top two are the ones a first-time visitor
// most needs answered.
export const groups: FaqGroup[] = [
  {
    title: 'The basics',
    items: [
      {
        q: 'What is Copperhead?',
        a: `Copperhead is an open source AI agent for PCB design that works on your real KiCad files. You describe a change or hand it a product brief, and it edits the schematic and board, updates every document that references them and runs KiCad's own ERC and DRC until they pass. A run ends in a commit you review, not a chat reply. <a href="/blog/meet-copperhead/">Longer introduction here</a>.`,
      },
      {
        q: 'Can AI design a PCB?',
        a: `Yes, within limits. Copperhead can take a written brief to a placed, routed and DRC-clean KiCad board or make a targeted change to a design you already have. It checks its own work with KiCad's ERC and DRC rather than asking you to trust it. What AI does not replace yet is engineering judgement: the draft layout is correct rather than optimal, and a person still signs off. <a href="/blog/from-brief-to-gerbers/">See a brief go all the way to gerbers</a>.`,
      },
      {
        q: 'Is Copperhead a KiCad alternative or a KiCad plugin?',
        a: `Neither. Copperhead is not a new PCB editor and does not run inside KiCad. It is an agent that reads and edits the <code>.kicad_sch</code> and <code>.kicad_pcb</code> files in your repository. You keep opening the project in KiCad exactly as before, and every change it makes shows up there and in git as an ordinary diff.`,
      },
      {
        q: 'How is Copperhead different from Flux, Quilter or DeepPCB?',
        a: `Flux is a browser-based PCB editor with an AI agent built in, so the design lives in Flux. Quilter and DeepPCB automate the placement and routing of a board you have already designed. Copperhead is open source and works on the KiCad files in your own repository, and it covers the whole design: the schematic, the board, the documents that describe them and the ERC and DRC checks that hold them together.`,
      },
      {
        q: 'Does Copperhead replace a hardware engineer?',
        a: `No. Copperhead automates the propagation and verification work that eats the day, and it flags every assumption it made. You remain the engineer of record, and it will not claim fab-readiness beyond "ERC and DRC clean".`,
      },
      {
        q: 'What is design drift, and how does Copperhead catch it?',
        a: `Drift is what happens when one design decision is spread across a schematic, a bill of materials, a power budget and several documents that then fall out of sync without anything breaking. It is usually found at bring-up, and a respin costs 5,000 to 50,000 dollars and six to eight weeks. Copperhead propagates every change to everything that references it, and <code>copperhead check</code> runs ERC, DRC and a drift check with no model calls, so it can gate every pull request in CI. <a href="/blog/drift-is-a-build-failure/">The full argument is here</a>.`,
      },
    ],
  },
  {
    title: 'Using it',
    items: [
      {
        q: 'Is Copperhead free?',
        a: `Yes. The Copperhead CLI is open source under Apache-2.0 and free forever with every core operation included. You pay only for the model you run it with. Copperhead Cloud and the team plans are paid. <a href="${links.pricing}">See pricing</a>.`,
      },
      {
        q: 'Can I try Copperhead without installing anything?',
        a: `Yes. Describe a board in the box at the top of the <a href="/">homepage</a> and it opens in Copperhead Cloud in your browser, with no account needed to start.`,
      },
      {
        q: 'How do I install the Copperhead CLI?',
        a: `Run <code>npm i -g ${pkg}</code>. You need Node 20 or newer and <a href="${links.kicad}">KiCad</a> 8 or newer with <code>kicad-cli</code> on your path. If you work in Claude Code, Cursor or Codex, you can instead paste one line from the <a href="${links.repo}">README</a> and let the assistant install and configure it for your repository.`,
      },
      {
        q: 'Does Copperhead work on an existing KiCad project?',
        a: `That is the main case. Point it at a KiCad repository, run <code>copperhead init</code> and start asking for changes. It can also run the full pipeline from a written brief with <code>copperhead create</code>, but iterating on real designs is what it is best at.`,
      },
      {
        q: 'What kinds of boards can Copperhead design?',
        a: `Copperhead works on boards of up to eight layers, which covers most microcontroller, sensor, power and IoT designs. Our own open source reference boards range from a 555 bench oscillator to a TPS5430 buck converter.`,
      },
      {
        q: 'Does Copperhead support Altium, Eagle or other EDA tools?',
        a: `Copperhead is built on KiCad, the most widely used open PCB tool. Its checks run through <code>kicad-cli</code>, so they are the same ones you would run yourself. Altium support is available on the <a href="${links.pricing}">Enterprise plan</a>. Eagle and other formats are not supported today.`,
      },
      {
        q: 'Which AI models does Copperhead use?',
        a: `Copperhead is model-agnostic. Claude and GPT-5 are both tested against the same integration suite, and you choose which one runs. Set <code>ANTHROPIC_API_KEY</code> or <code>OPENAI_API_KEY</code>, or use an existing Claude Code, Codex or Cursor login instead of a key.`,
      },
      {
        q: 'Can I use Copperhead from Claude Code or another MCP client?',
        a: `Yes. <code>copperhead mcp</code> serves Copperhead to Claude Code or any other MCP host over stdio, and a companion skill for Claude Code ships with it. The host gets a handful of outcome-level tools and no raw file editing, so it cannot skip the spec gate or the ERC and DRC checks. The MCP server is experimental and its tool names may still change.`,
      },
      {
        q: 'How much does an AI PCB design run cost?',
        a: `A single change request is roughly 0.10 to 1.00 dollars in model tokens, and a full <code>create</code> pipeline run is five to ten times that. With your own key or login you pay your model provider directly. On Copperhead Cloud, managed inference is billed at model cost plus 20 percent, with a hard monthly spend cap you can set.`,
      },
    ],
  },
  {
    title: 'Boards and trust',
    items: [
      {
        q: 'Will the AI hallucinate parts or footprints?',
        a: `Copperhead is built so a guess cannot reach your board unnoticed. It never invents a part number it cannot justify from a datasheet. Every edit has to pass KiCad's own ERC and DRC before it is kept, and any assumption it had to make is written down for you to review.`,
      },
      {
        q: 'Can Copperhead generate Gerbers for manufacturing?',
        a: `Yes. A full Copperhead run exports gerbers and drill files ready for fabs such as JLCPCB and PCBWay, from a layout that is DRC-clean. The draft layout is correct rather than optimal, and <code>LAYOUT.md</code> lists what is solid and what a layout specialist should redo first.`,
      },
      {
        q: 'Does Copperhead route the PCB?',
        a: `Copperhead places the parts itself and hands routing to Freerouting, an open source autorouter, rather than having the model draw tracks. It runs the router on a scratch copy of the board and keeps the new tracks and vias only after DRC passes.`,
      },
      {
        q: 'What will Copperhead refuse to do?',
        a: `It refuses to run on a dirty git tree, refuses to edit any design file before a validated change proposal exists and refuses changes that break a budget or constraint you have documented, citing the line it would violate.`,
      },
      {
        q: 'Will it rewrite my whole schematic?',
        a: `No. Edits are surgical changes to the KiCad s-expression source, so your diffs stay small and reviewable and untouched parts of the file stay byte-identical.`,
      },
      {
        q: 'Is my design data private?',
        a: `With the CLI, your design stays in your own git repository. The agent runs locally, stores nothing on a server and only sends design context as part of the model API call itself. Run transcripts live in <code>.copperhead/runs/</code> with secret patterns redacted, and the agent never reads paths outside your repository. On the Enterprise plan Copperhead runs self-hosted or in your VPC, so design data never leaves your network.`,
      },
      {
        q: 'Is Copperhead open source?',
        a: `Yes. The agent is <a href="${links.license}">Apache-2.0</a> and its <a href="${links.repo}">source is on GitHub</a>. Everything it writes is plain markdown, JSON and KiCad source in your repository. Our own reference hardware is CERN-OHL-S v2.0.`,
      },
      {
        q: 'Is there a cloud version of Copperhead?',
        a: `Yes. <a href="${links.app}">Copperhead Cloud</a> runs the same agent in your browser, with hosted runs on private repositories, from 49 dollars per user per month. Teams with export-controlled designs can run the Enterprise plan self-hosted instead. <a href="${links.pricing}">See the plans</a>.`,
      },
    ],
  },
];

// The pricing questions, shown and marked up on /pricing only. "Is Copperhead
// free?" is in `groups` above, so it is marked up on /blog/faq and not here.
export const pricing: FaqItem[] = [
  {
    q: 'What do the paid plans add?',
    a: `Hosting, collaboration, governance and compliance: the parts that are painful to run yourself. Cloud is $49 per user per month for hosted runs on private repos. Team adds org governance and a CI bot for a flat $199 per month. Enterprise is a custom flat annual license, self-hosted.`,
  },
  {
    q: 'How is model inference billed?',
    a: `Either you bring your own model key and pay your own token cost, or you use managed inference metered at model cost plus 20%. Copperhead never subsidises tokens, and every seat and org can set a hard monthly spend cap.`,
  },
  {
    q: 'Is Copperhead free for open hardware?',
    a: `Yes. Copperhead Cloud, with managed inference, is free for public repositories released under CERN-OHL-S or an OSHWA-certified license, within fair-use credit limits.`,
  },
];

export const stripTags = (s: string): string => s.replace(/<[^>]+>/g, '');

/** FAQPage JSON-LD for a list of questions, from the same strings the page shows. */
export const faqPage = (items: FaqItem[], extra: Record<string, unknown> = {}) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  ...extra,
  mainEntity: items.map((i) => ({
    '@type': 'Question',
    name: i.q,
    acceptedAnswer: { '@type': 'Answer', text: stripTags(i.a) },
  })),
});
