// Builds /llms.txt (short guide) and /llms-full.txt (full content) from the site's own data, so they never go out of date.
// Both follow the llms.txt convention: plain Markdown that AI tools and agents can read easily.
const SITE = 'https://needcentricconsultancy.org';
const one = s => String(s).replace(/\s+/g, ' ').trim();
const noQuery = u => String(u).split('?')[0];
const list = a => a.map(x => `- ${one(x)}`).join('\n');

export function buildLlms(d, pages = {}) {
  const meta = (url, fallback) => one((pages[url] && pages[url].d) || fallback);
  const sector = d.industries.map(i => i[0]);
  const intro = `> Need-Centric Consultancy is a digital growth and brand visibility consultancy. It helps organizations find digital opportunities, strengthen their online presence and build evidence-based strategies for sustainable growth. Tagline: "Visibility Creates Opportunity."`;
  const facts = [
    `Need-Centric Consultancy serves organizations in Nigeria, across Africa, in Europe, North America, Asia and beyond.`,
    `Founder and Lead Consultant: ${d.team[0].name}.`,
    `It does not guarantee search rankings, traffic or specific commercial results. The success stories on the website are illustrative scenarios, not verified client testimonials.`,
    `It advises across ${sector.length} sectors: ${sector.join(', ')}.`
  ];
  const contact = [
    `Email: ${d.brand.publicEmail}`,
    `Website: ${SITE}/`,
    `LinkedIn: ${noQuery(d.social.linkedin)}`,
    `X: ${noQuery(d.social.x)}`,
    `Telegram: ${noQuery(d.social.telegram)}`,
    `WhatsApp: ${noQuery(d.social.whatsapp)}`
  ];
  const pageLinks = [
    ['Home', '/', meta('/', '')],
    ['About', '/about', meta('/about', '')],
    ['Services', '/services', meta('/services', '')],
    ['Our approach', '/approach', meta('/approach', '')],
    ['Industries', '/industries', meta('/industries', '')],
    ['Insights', '/insights', meta('/insights', '')],
    ['Contact', '/contact', meta('/contact', '')]
  ].map(([t, p, x]) => `- [${t}](${SITE}${p})${x ? ': ' + x : ''}`).join('\n');
  const articleLinks = d.articles.map(a => `- [${one(a.title)}](${SITE}/insights/${a.slug}): ${one(a.desc || a.summary)}`).join('\n');
  const tool = `- [Website Quick Assessment](${SITE}/website-check): a free, automated first check of a website's findability, credibility, speed and trust signals, with plain-English priorities. It is an initial health check, not a full strategic assessment.`;
  const whatWeDo = d.services.map(s => `- **${one(s.t)}** (${one(s.n)}): ${one(s.d)}`).join('\n');
  const approach = d.stages.map(([n, t], i) => `${i + 1}. **${one(n)}**: ${one(t)}`).join('\n');
  const legal = `- [Privacy Policy](${SITE}/privacy)\n- [Terms & Condition](${SITE}/terms)`;

  const short = [
    '# Need-Centric Consultancy', '', intro, '', facts.join('\n\n'), '',
    '## Main pages', pageLinks, '',
    '## What we do', whatWeDo, '',
    '## How we work', approach, '',
    '## Free tool', tool, '',
    '## Insights', articleLinks, '',
    '## Contact', list(contact), '',
    '## Optional', legal, `- [Full content for AI tools](${SITE}/llms-full.txt)`, ''
  ].join('\n');

  const full = [
    '# Need-Centric Consultancy: full content', '', intro, '', facts.join('\n\n'), '',
    `This file contains the substance of ${SITE}/ in plain Markdown. A shorter guide is at ${SITE}/llms.txt.`, '',
    '## About the founder and the team',
    ...d.team.map(p => `### ${one(p.name)}: ${one(p.role)}\n\n${String(p.text).split('\n\n').map(one).join('\n\n')}`), '',
    '## Principles', d.principles.map(([t, x]) => `- **${one(t)}**: ${one(x)}`).join('\n'), '',
    '## Why organizations work with us',
    d.why.map(([t, x, bullets]) => `### ${one(t)}\n\n${one(x)}${bullets && bullets.length ? '\n\n' + list(bullets) : ''}`).join('\n\n'), '',
    '## Services',
    d.services.map(s => `### ${one(s.t)} (${one(s.n)})\n\n*${one(s.k)}*\n\n${one(s.d)}\n\n${one(s.p)}\n\nWhat we examine:\n${list(s.x || [])}\n\nWhat you receive: ${one(s.b || '')}`).join('\n\n'), '',
    '## Visibility services (how we help)', d.visServices.map(([t, x]) => `- **${one(t)}**: ${one(x)}`).join('\n'), '',
    '## Engagement models', d.models.map(m => `### ${one(m[0])}\n\n${m.slice(1).filter(x => typeof x === 'string').map(one).join('\n\n')}`).join('\n\n'), '',
    '## Our approach: six stages', approach, '',
    '## Sectors we serve', d.industries.map(([n, h, t]) => `### ${one(n)}\n\n**${one(h)}**\n\n${one(t)}`).join('\n\n'), '',
    '## Questions worth asking about your own digital presence', list(d.questions), '',
    '## Insights (articles)',
    d.articles.map(a => `### ${one(a.title)}\n\nURL: ${SITE}/insights/${a.slug}\n\n${a.body.map(one).join('\n\n')}`).join('\n\n'), '',
    '## Illustrative scenarios',
    'These scenarios illustrate the kinds of challenge and change Need-Centric Consultancy works on. They are illustrative, not verified client results.', '',
    d.stories.map(s => `### ${one(s.industry)}: ${one(s.h)}\n\n**Challenge.** ${one(s.c)}\n\n**Transformation.** ${one(s.t)}`).join('\n\n'), '',
    '## Free tool', tool, '',
    '## Contact', list(contact), '',
    '## Legal', legal, ''
  ].join('\n');

  return { short, full };
}
