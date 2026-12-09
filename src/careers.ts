import { links, careersApply, site } from './config';

/**
 * Open roles, and the helpers the two /careers routes share.
 *
 * Roles are a data file rather than a fourth content collection because a
 * listing is a record, not an essay. Every field below lands in a fixed slot on
 * both the careers board and the role page, so two roles cannot quietly disagree
 * about what a role page contains — which is exactly what a markdown body would
 * allow. The blog and research collections exist for prose; this does not need
 * one.
 */

/** A postal address, in the shape schema.org's PostalAddress wants it. */
export interface RoleAddress {
  locality: string;
  /** State or province. Optional: plenty of places do not have one worth naming. */
  region?: string;
  /** ISO 3166-1 alpha-2, e.g. 'IN'. Not the country's name. */
  country: string;
}

/**
 * schema.org spelling of `commitment`, and the set `commitment` may take.
 *
 * Declared above `Role` so the field can be typed against it instead of being
 * a bare string. A free string compiles a typo like 'Full time' straight
 * through: the meta row prints it, the lookup below misses it and the posting
 * loses `employmentType` with nothing failing anywhere to say so.
 */
const EMPLOYMENT_TYPE = {
  'Full-time': 'FULL_TIME',
  'Part-time': 'PART_TIME',
  Contract: 'CONTRACTOR',
  Internship: 'INTERN',
} as const;

/**
 * Pay: the sentence a candidate reads, and optionally the numbers Google wants.
 *
 * `text` is the only part that renders. The rest exists because a band written
 * for a person, '40L to 60L plus equity', cannot be parsed back into currency,
 * value and unit without guessing at precisely the fields a stranger may act
 * on. Fill the numbers in and the page and the posting agree. Fill in only
 * `text` and the page states a band the markup stays silent about, which is
 * incomplete rather than wrong, and is the right way round of the two.
 */
export interface RolePay {
  /** The sentence under the Compensation heading. Required whenever pay is stated. */
  text: string;
  /** ISO 4217, e.g. 'INR'. Emits `baseSalary` together with `unit` and a bound. */
  currency?: string;
  min?: number;
  max?: number;
  unit?: 'HOUR' | 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';
}

/** Everything about a role except where it is worked. See `Role`. */
interface RoleBase {
  /** URL segment. Stable once posted: it is what a candidate bookmarks. */
  slug: string;
  title: string;
  /** The team the board groups the role under, e.g. 'Engineering'. One word where possible. */
  discipline: string;
  /** Display string for the board's Location column and the role page's pin line, e.g. 'Bengaluru, India'. */
  location: string;
  /** Matched against EMPLOYMENT_TYPE for the schema, so it is typed against it. */
  commitment: keyof typeof EMPLOYMENT_TYPE;
  /** One sentence. The lead under About the role, and the role page's meta description. */
  summary: string;
  /**
   * Why the role exists, in the team's own words rather than a requirements
   * preamble. One string per paragraph: the first says what the job is, the
   * second what it asks of the person.
   */
  context: string[];
  /** What the person would own. */
  work: string[];
  /** What we look for. Written as things a person has done, not years served. */
  fit: string[];
  /**
   * Heading over `fit`, when the default in ROLE_HEADINGS would misdescribe it.
   * A role that states its requirements are hard gets 'Hard requirements': a
   * soft heading over a firm list wastes the time of everyone it misleads, in
   * both directions.
   */
  fitHeading?: string;
  /** Qualifications the list above should not be read as demanding. */
  fitNote?: string;
  /** Genuinely optional. Anything load-bearing belongs in `fit`. */
  extra: string[];
  /**
   * Pay and equity, stated on the page rather than discovered in a third call.
   * The section is omitted when this is unset, because an empty Pay heading is
   * worse than no heading. Leaving it unset is a choice, not a default.
   */
  pay?: RolePay;
  /**
   * False keeps a role out of the index, out of getStaticPaths and out of the
   * sitemap. Same idea as the underscore prefix on a draft post: a half-written
   * listing must not become a live page by being committed.
   */
  published: boolean;
  /**
   * ISO date the role went up. Its absence is load-bearing: JobPosting
   * structured data is emitted only for a role that has one, because
   * schema.org requires datePosted and Google's guidelines are for roles that
   * are actually open. A draft listing must not reach a job index, and gating
   * on the one field that cannot be guessed is how that stays true without a
   * second flag to forget.
   */
  posted?: string;
  /**
   * ISO date the posting stops being true, if one is known.
   *
   * Google keeps serving a posting it has ingested until it expires or the URL
   * stops answering, so a role closed by flipping `published` to false leaves
   * a listing in the index pointing at a 404. Setting this is how a closing
   * date announces itself in advance. It is a date, so it is never guessed.
   */
  validThrough?: string;
  /** Per-role override of the application destination. `applyHref` explains the order. */
  applyUrl?: string;
  /**
   * What to send with an application, when a role asks for something specific.
   * Replaces the generic line under the apply button rather than joining it.
   */
  applyNote?: string;
  /**
   * The specific items an application must carry, when a role asks for a list
   * rather than a sentence. Renders under `applyNote`, which becomes its
   * lead-in. Every item here is something a candidate will be judged on
   * sending, so it is a list rather than a paragraph on purpose.
   */
  applySend?: string[];
}

/**
 * A role, with `workplace` and the field describing where it is worked bound
 * together rather than left as three fields that happen to agree.
 *
 * They were optional and independent, which let an on-site role with no
 * `address` compile, build and render a normal-looking page while emitting a
 * JobPosting carrying neither `jobLocation` nor `jobLocationType`. Google
 * requires one of the two, so that posting is invalid, and nothing on the page
 * looks wrong. The union makes the two bad pairings unwriteable instead.
 *
 * On-site and hybrid are described by the place you would go. Remote is
 * described by where it may be worked from: sending TELECOMMUTE for a role
 * with an address is how a Bengaluru job turns up in a search for remote work.
 */
export type Role =
  | (RoleBase & {
      workplace: 'On-site' | 'Hybrid';
      address: RoleAddress;
      hiringRegion?: never;
    })
  | (RoleBase & {
      workplace: 'Remote';
      /** Country name. Google wants it on a TELECOMMUTE posting. */
      hiringRegion: string;
      address?: never;
    });

export const roles: Role[] = [
  {
    slug: 'founding-ai-engineer',
    title: 'Founding AI Engineer',
    discipline: 'Engineering',
    location: 'Bengaluru, India',
    workplace: 'On-site',
    address: { locality: 'Bengaluru', region: 'Karnataka', country: 'IN' },
    commitment: 'Full-time',
    summary:
      'Design, train and ship the models and agents that turn a written brief into a validated PCB design.',
    context: [
      'You would be the founding engineer on the core of the product: the models and agent systems that translate written requirements into PCB designs the tools agree are correct. Off-the-shelf models do not do this well enough on their own, so the work runs from the current literature through training runs, reinforcement learning on constrained design problems, fine-tuning and custom architectures.',
      'It then runs into the half that decides whether any of it ships: evaluation harnesses, inference cost, tool-use reliability and the backend that serves it. You would make those calls with the founder and own them from first experiment to production, most of it in the open alongside the developer and hardware community already using the tool. The bar is research-level and the setting is a production team, so a result that does not survive an eval does not ship.',
    ],
    work: [
      'Build AI agents that plan, generate, modify and verify PCB designs.',
      'Train, fine-tune and evaluate models where a general model falls short.',
      'Apply RL to constrained design, placement and routing.',
      'Design custom transformer encoders over schematics, netlists and layout.',
      'Build the tool-use, context, orchestration and evaluation systems.',
      'Improve schematic generation, layout, part selection and datasheet reading.',
      'Integrate LLMs with KiCad, deterministic checkers and open-source EDA tools.',
      'Design production backend systems and developer-facing interfaces.',
      'Improve system reliability, performance, observability and test coverage.',
      'Own projects from first experiment through to production deployment.',
      'Contribute to documentation and open-source engineering practice.',
      'Help establish Copperhead’s engineering culture and development processes.',
    ],
    fitHeading: 'Hard requirements',
    fit: [
      'You derive, implement and debug the ML you use, not just call it.',
      'You have trained and fine-tuned transformer models.',
      'You understand their internals well enough to change them.',
      'You have implemented RL yourself for constrained or combinatorial problems.',
      'You have designed custom architectures for structured or graph-shaped data.',
      'You read AI research, spot benchmark artefacts and implement papers.',
      'You have built evals, benchmarks and metrics for output that must be correct.',
      'Strong Python, plus production TypeScript, Go, Rust or similar.',
      'Experience building AI products, agents, model integrations or orchestration.',
      'You write clean, tested and maintainable production code.',
      'You understand system design, APIs, infra, performance and monitoring.',
      'Comfort with ambiguous problems and owning the outcome end to end.',
      'Strong written and verbal communication.',
      'An interest in electronics or PCB design, and you learn new domains fast.',
    ],
    fitNote:
      'Previous PCB design experience is useful and not required. Nor is a PhD or a publication record: a degree in computer science, engineering or a related field is welcome, and evidence that you have built and trained these systems counts for just as much.',
    extra: [
      'Publications or preprints at a major ML venue',
      'Reinforcement learning for combinatorial optimisation',
      'Graph neural networks, geometric deep learning or physics-informed models',
      'Structured generation, constrained decoding or grammar-based sampling',
      'Distributed training, quantisation or inference optimisation',
      'Experience building developer tools or open-source software',
      'Familiarity with KiCad or another EDA tool',
      'Contributions to technically ambitious open-source projects',
      'Prior experience at an early-stage startup',
    ],
    applyUrl: 'https://binary.so/ejd7Mkv',
    // TODO(careers): no band was given for this role, so the Pay section does
    // not render. Set it to the range and equity you are willing to state.
    published: true,
    posted: '2026-09-01',
  },
  {
    slug: 'ai-research-intern',
    title: 'AI Research Intern',
    discipline: 'Research',
    location: 'Bengaluru, India',
    workplace: 'On-site',
    address: { locality: 'Bengaluru', region: 'Karnataka', country: 'IN' },
    commitment: 'Internship',
    summary:
      'Take open research problems in AI for electronics from a hypothesis to something hardware engineers run.',
    context: [
      'This internship points at the open problems rather than at a backlog: agentic systems, reinforcement learning for constrained design, ML-based physics models and the reliable generation of engineering artifacts. They are real research problems and they sit directly underneath a shipping open-source product, so a result that holds up ends up in the product itself.',
      'You would work with the founder on what gets tried, own a direction instead of a set of isolated intern tasks and publish or open-source what comes out of it. Full-time and on-site in Bengaluru.',
    ],
    work: [
      'Research schematic generation, part selection, placement and routing.',
      'Build and evaluate AI agents that plan, modify and verify PCB designs.',
      'Explore reinforcement learning for constrained design and optimisation.',
      'Build ML physics and surrogate models for electrical and physical validation.',
      'Implement ideas from recent AI, EDA and computational engineering research.',
      'Design experiments, evaluation datasets, benchmarks and reliability metrics.',
      'Connect research prototypes to KiCad and deterministic tools.',
      'Analyse failures and turn promising experiments into production systems.',
      'Write up findings as technical reports or research publications.',
      'Contribute directly to Copperhead’s open-source codebase.',
    ],
    fit: [
      'Strong foundations in machine learning and deep learning.',
      'Proficiency in Python and PyTorch, JAX or a similar framework.',
      'Experience with LLMs, transformers, tool use or agentic systems.',
      'You can read a research paper, understand it and implement the idea.',
      'Familiarity with experimental design and quantitative evaluation.',
      'Strong software engineering and problem-solving skills.',
      'Curiosity about electronics, PCB design, EDA or computational engineering.',
      'You can take a research project from hypothesis to prototype on your own.',
    ],
    fitNote:
      'Previous PCB design experience is helpful and not required. Evidence of curiosity, strong experiments and things you have built matters more than credentials.',
    extra: [
      'Reinforcement learning or combinatorial optimisation',
      'Physics-informed machine learning or graph neural networks',
      'Simulation, surrogate modelling or scientific computing',
      'KiCad, circuit design or another EDA tool',
      'Publications, research projects or technically ambitious open-source work',
      'AI systems you have built that real users used',
    ],
    applyUrl: 'https://binary.so/lazoJrH',
    applyNote:
      'The form asks for your GitHub, your portfolio and your publications, so have them to hand. That is the part we read first.',
    // TODO(careers): no stipend was given for this role, so the Pay section does
    // not render. Set it to the figure you are willing to state.
    published: true,
    posted: '2026-09-01',
  },
  {
    slug: 'forward-deployed-hardware-engineer',
    title: 'Forward Deployed Hardware Engineer',
    discipline: 'Hardware',
    location: 'Bengaluru, India',
    workplace: 'On-site',
    address: { locality: 'Bengaluru', region: 'Karnataka', country: 'IN' },
    commitment: 'Contract',
    summary:
      'Own a live Raspberry Pi CM5 carrier-board project from requirements through bring-up, on a six to eight week contract in Bengaluru.',
    context: [
      'We need an advanced PCB engineer who can own complex customer hardware projects from requirements through manufacturing and board bring-up. You would work directly with customers, design production-grade boards natively in KiCad and use Copperhead across the whole engineering workflow, which means your experience on real hardware shapes the product about as directly as it shapes the boards.',
      'This is a senior, execution-heavy role. It is not suitable for beginners, or for engineers whose experience stops at basic microcontroller boards. The engagement starts as a paid contract of six to eight weeks around an active CM5 carrier-board project, and work that goes well can lead to a longer-term or founding hardware role. It is in person in Bengaluru for the whole engagement and remote applications will not be considered.',
    ],
    work: [
      'Work with customers on requirements, constraints and existing designs.',
      'Own architecture, part selection, schematic design and PCB layout.',
      'Design and modify complex multilayer boards natively in KiCad.',
      'Use Copperhead to design, document and verify customer projects.',
      'Define stack-ups, impedance, routing constraints and length matching.',
      'Conduct schematic, layout, ERC, DRC, DFM and design reviews.',
      'Prepare BOMs, fabrication files, assembly files and documentation.',
      'Coordinate prototype fabrication and assembly.',
      'Lead board bring-up, validation, debugging and design revisions.',
      'Feed what you learn in the field back into Copperhead’s tools and checks.',
    ],
    fitHeading: 'Hard requirements',
    fit: [
      'Five or more years of professional electronics or PCB engineering.',
      'Advanced, production-level KiCad experience.',
      'You have personally designed a Raspberry Pi CM4 or CM5 carrier board.',
      'You can share evidence of that work, with confidential details removed.',
      'You have taken multilayer boards from requirements through to bring-up.',
      'Strong high-speed digital design, signal and power integrity.',
      'Experience with controlled impedance, differential pairs and length matching.',
      'Hands-on with MIPI CSI/DSI, USB, PCIe, Ethernet and microSD interfaces.',
      'Strong power-tree design: protection, sequencing and component selection.',
      'You debug boards with oscilloscopes, logic analysers and bench supplies.',
      'Understanding of DFM, DFT, EMI/EMC and production test requirements.',
      'You work independently and own the engineering outcome.',
      'You can work in person from Bengaluru for the whole engagement.',
    ],
    extra: [
      'Raspberry Pi CM5 carrier-board design specifically',
      'Compact, high-density four to eight layer boards',
      'Camera and vision hardware',
      'Embedded Linux and device-tree configuration',
      'Hardware designed for industrial temperature ranges',
      'Prototype sourcing, assembly and manufacturing coordination in India',
      'Customer-facing engineering or technical consulting',
    ],
    // The form at binary.so asks for each of these as its own field, including
    // the KiCad samples as a required upload. The list stays on the page so a
    // candidate can gather the material before opening a form that will not let
    // them submit without it.
    applyUrl: 'https://binary.so/3sX6dXu',
    applyNote:
      'The form asks for all of this, so have it to hand before you start. An application missing the carrier-board evidence cannot be assessed.',
    applySend: [
      'A short introduction',
      'Details of the CM4 or CM5 carrier board you personally designed',
      'Native KiCad screenshots or project samples',
      'Board specs: layer count, interfaces and your exact contribution',
      'The bring-up and validation work you performed',
      'Your availability and expected contract rate',
    ],
    // TODO(careers): the listing asks the candidate for their rate and states
    // none of its own, so the Pay section does not render. Set it if you decide
    // to publish a range for the engagement.
    published: true,
    posted: '2026-09-01',
  },
  {
    slug: 'senior-ai-pcb-design-engineer',
    title: 'Senior AI PCB Design Engineer',
    discipline: 'Hardware',
    location: 'Bengaluru, India',
    workplace: 'On-site',
    address: { locality: 'Bengaluru', region: 'Karnataka', country: 'IN' },
    commitment: 'Full-time',
    summary:
      'Own production-grade multilayer boards from written brief to bring-up in KiCad, and turn the way you make those decisions into rules Copperhead can check.',
    context: [
      'We need a senior PCB engineer who can own complex hardware projects from requirements and system architecture through schematic design, layout, simulation, fabrication, bring-up and validation. The boards span high-speed digital, RF, mixed-signal, power and embedded systems, they are designed natively in KiCad and Copperhead is used across the whole workflow, so you would be designing real customer hardware and using the product on it every day.',
      'The other half of the role is encoding how an experienced hardware engineer reasons about architecture, component selection, constraints, simulation, verification and manufacturability, so that Copperhead makes better engineering decisions and can tell whether a board is ready to build. That means finding the failure modes in AI-generated hardware and working with the software and AI engineers to fix them systematically, which is slower and less glamorous than the layout work and is the part that changes the product. It is a hands-on role for someone who has shipped complex hardware and wants to help build the next generation of electronic design automation, full-time and on-site in Bengaluru.',
    ],
    work: [
      'Own complex multilayer PCBs from requirements through manufacturing.',
      'Turn requirements and briefs into architectures and electrical specs.',
      'Design analog, digital, RF, mixed-signal and power circuits.',
      'Design and modify production-grade boards natively in KiCad.',
      'Define stack-ups, impedance, routing constraints and length matching.',
      'Work with PCIe, USB, DDR, MIPI CSI/DSI, Ethernet and other high-speed buses.',
      'Design RF sections: matching networks, filters, antennas and front ends.',
      'Design mixed-signal systems: ADCs, DACs, sensors and precision front ends.',
      'Design power architectures: regulators, sequencing and protection.',
      'Design battery systems and high-current power distribution.',
      'Run circuit simulation and SI, PI and RF/EM analysis as needed.',
      'Conduct schematic, layout, ERC, DRC, DFM, DFT and design reviews.',
      'Prepare BOMs, fabrication files, assembly files and documentation.',
      'Coordinate prototype fabrication and assembly.',
      'Lead board bring-up, validation, debugging and design revisions.',
      'Work with customers on requirements, constraints and their hardware.',
      'Use Copperhead to design, document, simulate and verify customer work.',
      'Shape how Copperhead’s AI reasons about trade-offs and verification.',
      'Turn expertise into rules, reference designs, benchmarks and checks.',
      'Build test cases and reference designs to evaluate AI-generated hardware.',
      'Find failure modes in AI-generated hardware and get them fixed at the root.',
      'Pair with software and AI engineers on generation, layout and checks.',
      'Mentor engineers and contribute to Copperhead’s open-source work.',
    ],
    fit: [
      'Five or more years of professional electronics, PCB or hardware work.',
      'Advanced, production-level KiCad experience.',
      'You have taken complex multilayer boards from requirements to validation.',
      'A strong foundation in analog, digital and mixed-signal circuit design.',
      'Strong high-speed digital design, signal and power integrity.',
      'Experience with controlled impedance, differential pairs and length matching.',
      'You have designed boards with PCIe, USB, DDR, MIPI, Ethernet or similar buses.',
      'Practical RF design: matching, transmission lines, filtering and noise.',
      'Strong power-tree design: regulators, sequencing, protection and parts.',
      'Experience with EMI/EMC, DFM, DFT and reliability considerations.',
      'You debug with oscilloscopes, logic analysers and bench supplies.',
      'You have also used spectrum and network analysers.',
      'You can troubleshoot complex hardware alone and own the outcome.',
      'Strong technical communication and documentation skills.',
      'You work well with software and AI engineering teams.',
    ],
    fitNote:
      'A bachelor’s or master’s degree in electrical engineering, electronics engineering or a related field is welcome. Equivalent practical experience counts for just as much.',
    extra: [
      'System-on-Module carriers, embedded computers or custom processor boards',
      'PCIe, USB 3.x, DDR3/DDR4/LPDDR, MIPI CSI/DSI and Gigabit Ethernet',
      'RF and wireless hardware: antenna matching, front ends and filters',
      'Precision analog, ADCs/DACs and high-speed digital on one board',
      'Dense boards of 6 to 12+ layers with HDI, microvias and fine-pitch BGAs',
      'Power electronics, batteries, motor drives, DC-DC or high current',
      'Signal integrity, power integrity, EMI/EMC and thermal analysis',
      'SPICE, RF/EM simulation, VNA work or automated hardware checks',
      'Robotics, drone, industrial, automotive, medical, telecom or edge hardware',
      'Altium Designer or Cadence Allegro, in addition to KiCad',
      'Embedded Linux, FPGA-based systems or complex SoCs',
      'Taking hardware from prototype through to production',
      'Working directly with customers on commercial hardware projects',
      'Contributions to open-source hardware, EDA tooling or engineering automation',
      'Working with AI/ML teams or on AI-assisted engineering workflows',
    ],
    // The form at binary.so asks for each of these as its own field, including
    // the KiCad samples as a required upload. The list stays on the page so a
    // candidate can gather the material before opening a form that will not
    // let them submit without it.
    applyUrl: 'https://binary.so/jaa9B4X',
    applyNote:
      'The form asks for all of this, so have it to hand before you start. An application without KiCad samples cannot be assessed.',
    applySend: [
      'A short introduction',
      'Your most complex multilayer board, personally designed and brought up',
      'Native KiCad screenshots or samples, confidential details removed',
      'Layer count, stack-up, interfaces and your exact contribution',
      'Your bring-up and validation work, and what went wrong first',
      'One design rule you follow routinely, and when it does not apply',
    ],
    // TODO(careers): no band was given for this role, so the Pay section does
    // not render. Set it to the range and equity you are willing to state.
    published: true,
    posted: '2026-10-07',
  },
  {
    slug: 'founding-software-engineer',
    title: 'Founding Software Engineer - AI Infrastructure',
    discipline: 'Engineering',
    location: 'Bengaluru, India',
    workplace: 'On-site',
    address: { locality: 'Bengaluru', region: 'Karnataka', country: 'IN' },
    commitment: 'Full-time',
    summary:
      'Build the agent infrastructure, sandboxes, job pipelines and evaluation harnesses that let AI create, modify and verify real PCB designs reliably.',
    context: [
      'Copperhead’s agents help engineers create, modify and verify real PCB designs using frontier models, deterministic engineering tools and open-source EDA infrastructure. This role builds the infrastructure that makes that reliable: the execution loops, sandboxes, queues, evaluation harnesses and tracing that sit underneath every agent, rather than another thin wrapper around a model API.',
      'It is a hands-on engineering role for someone who enjoys building AI systems, backend infrastructure and developer tools from the ground up. You would join at the founding stage, take real ownership from the first day and shape the product, the architecture and the company, most of it in the open alongside the developer and hardware community already using the tool, for a competitive salary and meaningful equity. Whatever you have built before, you should be able to explain what you personally owned, the tradeoffs you made and how the system behaved when something failed.',
    ],
    work: [
      'Build the agent infrastructure used to create, modify and verify PCB designs.',
      'Build tool-use, context, memory, evaluation and orchestration systems.',
      'Build stateful loops that plan work, call tools, check results and recover.',
      'Build sandboxes for working safely on real KiCad projects and user files.',
      'Improve schematic generation, layout, part selection and datasheet reading.',
      'Integrate LLMs with KiCad, deterministic checkers and open-source EDA tools.',
      'Build queues, workers, APIs and artifact pipelines for long-running jobs.',
      'Build eval harnesses that measure correctness, reliability and regressions.',
      'Design production backend systems and developer-facing interfaces.',
      'Improve reliability, latency, observability and test coverage.',
      'Build tracing that makes agent runs inspectable and reproducible.',
      'Own projects from first prototype through production deployment.',
      'Contribute to documentation and open-source engineering practice.',
      'Help set Copperhead’s engineering culture, architecture and processes.',
    ],
    fit: [
      'Strong in Python, TypeScript, Go, Rust or a similar language.',
      'You have built and run production backend or infrastructure systems.',
      'You have built AI products, agents, model integrations or orchestration.',
      'You know LLM tool calling, structured output, context and multi-step runs.',
      'Experience with APIs, databases, workers, queues or job systems.',
      'Familiarity with retries, idempotency, timeouts, checkpoints and resumption.',
      'You have run isolated or heavy workloads on containers and cloud infrastructure.',
      'You write clean, tested and maintainable production code.',
      'A strong grasp of system design, performance, security and observability.',
      'You have debugged failures across code, infrastructure and external services.',
      'Comfort with ambiguous problems and owning the outcome end to end.',
      'You can move between fast prototypes and reliable production systems.',
      'Strong written and verbal communication.',
      'An interest in electronics or PCB design, and you learn new domains fast.',
    ],
    fitNote:
      'The systems you have built and the problems you have solved matter more to us than your exact number of years of experience. Previous PCB design experience is useful and not required. A degree in computer science, engineering or a related field is welcome, and equivalent practical experience counts for just as much.',
    // The listing had two optional lists, "the kind of experience that stands
    // out" and "nice to have". Both describe things a candidate may have done
    // and neither is a requirement, so they are one list here and the items
    // the two had in common appear once.
    extra: [
      'AI agents that call tools and act on files, codebases or outside systems',
      'Coding agents, developer tools, CI systems or remote execution platforms',
      'Distributed workers that execute long-running, asynchronous jobs',
      'Sandboxed or multi-tenant execution environments for code or workflows',
      'Evals for probabilistic AI behaviour, structured generation or agent reliability',
      'Model routing, fallback, caching or provider abstraction layers',
      'Production PostgreSQL, Redis, queues, object storage and container workers',
      'CLIs, language tools, compilers, static analysis, IRs or program rewriting',
      'Infrastructure that had to be auditable, reproducible and recoverable',
      'Docker, Kubernetes, Terraform or cloud infrastructure',
      'Experience building developer tools or open-source software',
      'Familiarity with KiCad or another EDA or CAD tool',
      'Contributions to technically ambitious open-source projects',
      'Prior experience at an early-stage startup',
    ],
    applyUrl: 'https://binary.so/evoDv0z',
    applyNote:
      'Send your LinkedIn, GitHub or personal website, links to projects, technical writing, open-source contributions or products you have shipped and a short note covering three things.',
    applySend: [
      'The hardest infra, agent or tooling system you have built',
      'What you personally owned',
      'A difficult technical failure you encountered and how you solved it',
    ],
    // TODO(careers): the listing promises a competitive salary and meaningful
    // equity and gives no numbers, so the Pay section does not render. Set it
    // to the range and equity you are willing to state.
    published: true,
    posted: '2026-09-07',
  },
];

/**
 * Section headings for a role, in the order the page sets them.
 *
 * The structure is the one an ATS posting uses (company, role,
 * responsibilities, who fits, who stands out, pay, logistics, apply), because
 * it is the order a candidate arriving from a job board already reads in. The
 * role page and the JSON-LD description both take their headings from here,
 * so the posting a job index ingests and the page a candidate reads cannot
 * drift into describing the job in different words.
 *
 * `fit` is the default only. A role whose list is firm sets `fitHeading`, and
 * that wins: see the note on the field.
 */
export const ROLE_HEADINGS = {
  company: 'About Copperhead',
  role: 'About the role',
  work: 'Responsibilities',
  // Neutral on purpose. The fit items mix full sentences ('You have built...')
  // with noun phrases ('Strong foundations in...'), and only a heading that
  // makes no grammatical promise reads right over both.
  fit: 'What we look for',
  extra: 'Strong candidates may also have:',
  pay: 'Compensation',
  logistics: 'Logistics',
  apply: 'Apply for this role',
} as const;

/**
 * The company paragraph every role page opens with, one string per paragraph.
 *
 * Taken sentence for sentence from the live About page (src/pages/about.astro)
 * rather than written fresh for hiring, so careers makes no claim about the
 * company that the rest of the site does not already make. Change it there
 * first and copy it here. A listing pasted in from elsewhere keeps its own
 * "About us" preamble out of the role: this is where that job is done.
 */
export const aboutCopperhead: string[] = [
  'Copperhead is open-source AI for designing electronic hardware. It works directly with native KiCad files, from choosing components and drawing schematics to PCB layout, routing and generating manufacturing files. Along the way, it checks its work using ERC, DRC and simulation to catch problems before a board gets manufactured.',
  'We want building hardware to be as fast as building software. Today, Copperhead is built by Animesh Chouhan and a small team of engineers and open-source contributors in Bengaluru, India.',
];

/**
 * The Logistics section: the facts a candidate checks before deciding to
 * apply, as label and value pairs. Every value comes from a field on the role,
 * so the section can say nothing the data does not. A posted date and a
 * closing date appear only when the role has them.
 */
export function roleLogistics(role: Role): [string, string][] {
  // A bare date is read as UTC midnight so it cannot slip a day in any
  // timezone. A full datetime is taken as written. Anything unparseable fails
  // the build here rather than printing "Invalid Date" in front of a candidate.
  const day = (iso: string) => {
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00Z` : iso);
    if (Number.isNaN(d.getTime())) {
      throw new Error(`[careers] ${role.slug}: cannot read the date '${iso}'`);
    }
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
  };
  const rows: [string, string][] = [
    ['Location', role.location],
    [
      'Workplace',
      role.workplace === 'Remote'
        ? `Remote, hiring in ${role.hiringRegion}`
        : role.workplace,
    ],
    ['Employment type', role.commitment],
    ['Team', role.discipline],
  ];
  if (role.posted) rows.push(['Posted', day(role.posted)]);
  if (role.validThrough) rows.push(['Applications close', day(role.validThrough)]);
  return rows;
}

/** Canonical path for a role page. */
export const rolePath = (slug: string) => `/careers/${slug}/`;

/**
 * Role copy, escaped for embedding in the description's HTML.
 *
 * The description is the one JSON-LD value that carries markup, and Base.astro
 * writes the serialised block with set:html, so an unescaped angle bracket in
 * a listing is the only thing standing between role copy and the page's own
 * script tag. Nothing in `roles` contains one today. This is so that staying
 * true is not a thing anyone has to remember while writing a job ad.
 */
const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const htmlList = (items: string[]) =>
  `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>`;

/**
 * The posting's description, as the full HTML Google asks for.
 *
 * Not `summary` alone. Google's JobPosting guidance wants the complete
 * description and rules out a summary or a restatement of the title, so
 * sending one sentence is how a listing that renders four sections of real copy
 * enters a job index describing itself in one sentence. The summary leads About
 * the role here exactly as it does on the page. The headings come from
 * ROLE_HEADINGS, the same object the role page reads, so the posting and the
 * page cannot drift into describing different jobs. Logistics stays out: every
 * fact in it already has a structured field of its own in the posting.
 */
function jobDescriptionHtml(role: Role): string {
  return [
    `<h2>${ROLE_HEADINGS.company}</h2>`,
    aboutCopperhead.map((para) => `<p>${esc(para)}</p>`).join(''),
    `<h2>${ROLE_HEADINGS.role}</h2>`,
    `<p>${esc(role.summary)}</p>`,
    role.context.map((para) => `<p>${esc(para)}</p>`).join(''),
    `<h2>${ROLE_HEADINGS.work}</h2>`,
    htmlList(role.work),
    `<h2>${esc(role.fitHeading ?? ROLE_HEADINGS.fit)}</h2>`,
    htmlList(role.fit),
    role.fitNote ? `<p>${esc(role.fitNote)}</p>` : '',
    role.extra.length ? `<h2>${ROLE_HEADINGS.extra}</h2>${htmlList(role.extra)}` : '',
    role.pay ? `<h2>${ROLE_HEADINGS.pay}</h2><p>${esc(role.pay.text)}</p>` : '',
  ].join('');
}

/**
 * `baseSalary`, and only for a band whose numbers were actually given.
 *
 * A role may state pay as prose alone. That renders a Pay section and emits no
 * salary, which is a posting that says less than the page rather than one that
 * says something different, and only the second of those misleads anybody.
 */
function baseSalary(pay: RolePay | undefined) {
  if (!pay?.currency || !pay.unit) return null;
  if (pay.min === undefined && pay.max === undefined) return null;
  return {
    '@type': 'MonetaryAmount',
    currency: pay.currency,
    value: {
      '@type': 'QuantitativeValue',
      ...(pay.min !== undefined ? { minValue: pay.min } : {}),
      ...(pay.max !== undefined ? { maxValue: pay.max } : {}),
      unitText: pay.unit,
    },
  };
}

/**
 * JobPosting node for a role, or null for one that has no `posted` date.
 *
 * Null is the normal answer for a role that is not open yet, and both routes
 * are written to take it: the index drops the role from its list and the role
 * page emits no job markup at all. That is the whole reason the gate is a date
 * rather than a boolean. A boolean can be set on a listing nobody has actually
 * published; `datePosted` is required by schema.org and by Google's job
 * guidelines, so a role cannot enter a job index without someone having
 * answered the one question that makes the posting true.
 */
export function jobPostingJsonLd(role: Role): Record<string, unknown> | null {
  if (!role.posted) return null;

  // The union on Role guarantees the field each branch reads, so neither can
  // fall through to a posting with no location.
  const where =
    role.workplace === 'Remote'
      ? {
          jobLocationType: 'TELECOMMUTE',
          applicantLocationRequirements: {
            '@type': 'Country',
            name: role.hiringRegion,
          },
        }
      : {
          jobLocation: {
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              addressLocality: role.address.locality,
              ...(role.address.region ? { addressRegion: role.address.region } : {}),
              addressCountry: role.address.country,
            },
          },
        };

  const salary = baseSalary(role.pay);

  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: role.title,
    description: jobDescriptionHtml(role),
    datePosted: role.posted,
    ...(role.validThrough ? { validThrough: role.validThrough } : {}),
    // Stable across every edit to the listing. Without it a retitled role reads
    // as a second job rather than the same one, which is how one opening ends
    // up in a job index twice.
    identifier: {
      '@type': 'PropertyValue',
      name: 'Copperhead',
      value: role.slug,
    },
    url: new URL(rolePath(role.slug), site).href,
    employmentType: EMPLOYMENT_TYPE[role.commitment],
    ...(salary ? { baseSalary: salary } : {}),
    hiringOrganization: {
      '@type': 'Organization',
      name: 'Copperhead',
      // The URL Google reconciles the posting against is the site serving it.
      // chouhan.ai is the same organisation and belongs in sameAs, which is the
      // property for exactly that: naming it as the canonical url is what
      // produces a hiringOrganization that does not match the host.
      url: site,
      sameAs: links.chouhan,
    },
    ...where,
    // The application is off-site wherever `careersApply` points, and it stays
    // off-site while that is null and the button opens an email.
    directApply: false,
  };
}

/** The roles that actually render. Everything downstream reads this, not `roles`. */
export const openRoles = roles.filter((r) => r.published);

/**
 * A published role with no `posted` date is announced by every means the site
 * has, the navbar, the index, the sitemap and llms.txt, and emits no
 * JobPosting, so it cannot be found in a job index at all. That is the right
 * state for a listing being staged and the wrong one for a listing that is
 * live, and the two are indistinguishable from the page. Say which roles are
 * in it at build time rather than leaving it to be noticed.
 */
const unposted = openRoles.filter((r) => !r.posted).map((r) => r.slug);
if (unposted.length) {
  console.warn(
    `[careers] published with no \`posted\` date, so no JobPosting markup and ` +
      `no entry in a job index: ${unposted.join(', ')}`,
  );
}

/**
 * Where an application goes, most specific first: a role's own link, then the
 * site-wide form, then the careers address with the subject already written.
 *
 * The fallback is the reason this is a function rather than a constant. The
 * external form does not exist yet (`careersApply` in src/config.ts is null),
 * and a careers page whose only button is dead is worse than one that opens an
 * email to careers@. When the form URL lands, every button on the section
 * follows it.
 */
export function applyHref(role?: Role): string {
  if (role?.applyUrl) return role.applyUrl;
  if (careersApply) return careersApply;
  const subject = role ? `Application: ${role.title}` : 'Introducing myself';
  return `${links.careersEmail}?subject=${encodeURIComponent(subject)}`;
}

/** True when `applyHref` resolved to a form rather than to the mailto fallback. */
export const isExternalApply = (role?: Role) =>
  Boolean(role?.applyUrl ?? careersApply);

/** Button label, so a mailto is never dressed up as an application form. */
export const applyLabel = (role?: Role) =>
  isExternalApply(role) ? 'Apply for this role' : 'Apply by email';
