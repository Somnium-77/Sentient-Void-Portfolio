/**
 * All project content. Edit here, then run `node scripts/build.mjs`.
 * Image values are file names inside assets/img without the .webp extension.
 */

/** @typedef {[file: string, caption: string]} Shot */

/**
 * @typedef {Object} Project
 * @property {string} id
 * @property {string} file      Output file name inside work/ (without .html).
 * @property {string} title
 * @property {string} card      One line under the title on the home page.
 * @property {string} tagline   Large sentence in the project header.
 * @property {string[]} body    Paragraphs.
 * @property {string} role
 * @property {string} scope
 * @property {'Live'|'Concept'|'Case study'} status
 * @property {string} [url]
 * @property {{problem: string, decision: string, result: string}} [pdr]
 * @property {Shot} lead        Large image at the top of the project page.
 * @property {Shot[]} screens   Gallery, in order, without the lead.
 * @property {Shot[]} [phones]  Shown as a horizontal strip.
 * @property {string[]} scrub   Extra frames the home card scrubs through.
 * @property {{screen: string, phone: string}} [stage]  Agent stage images.
 */

/** @type {Project[]} */
export const PROJECTS = [
  {
    id: 'the-bpr',
    file: 'the-bpr',
    title: 'The BPR',
    card: 'Step-by-step visual guides for operations teams who need work done the same way every time.',
    tagline: 'Gets know-how out of people\u2019s heads and into guides anyone can follow.',
    body: [
      'Operations teams use The BPR to turn how-to knowledge into visual guides. I designed the screens they touch most: the video editor where guides get built, the step viewer where they get followed, the settings drawer that keeps it all manageable, and the progress and training scenario screens that keep people learning.',
      'People can scan a QR code on the job to open a guide, and teams can see who has acknowledged it.',
    ],
    role: 'Product Design Lead',
    scope: 'Editor, viewer, settings, training, progress',
    status: 'Live',
    pdr: {
      problem: 'Know-how lives in people\u2019s heads, so work isn\u2019t done the same way twice.',
      decision: 'Turn it into visual step-by-step guides, and design the screens people touch most: editor, viewer, settings, training and progress.',
      result: 'Live, and used by operations teams.',
    },
    lead: ['work-bpr-viewer', 'Step viewer'],
    screens: [
      ['work-bpr-editor', 'Video editor'],
      ['work-bpr-settings-1', 'Settings drawer'],
      ['work-bpr-settings-2', 'Inbox sub-navigation'],
      ['work-bpr-progress', 'Progress and quests'],
      ['work-bpr-scenario', 'Training scenario'],
    ],
    scrub: ['work-bpr-editor', 'work-bpr-progress', 'work-bpr-scenario'],
  },
  {
    id: 'signals-agent',
    file: 'signals-agent',
    title: 'Signals Agent',
    card: 'Sends each new user the right email for their onboarding week.',
    tagline: 'The right email, on the right day.',
    body: [
      'Admins write each onboarding email once and place it on a weekly calendar, and every user gets the right one for their week. I designed the message library, the weekly schedule grid, one-off file announcements and the shared links behind the email buttons.',
      'A message can go to yourself, your clients, everyone or a custom list.',
    ],
    role: 'Product Design Lead',
    scope: 'Messages, schedule, announcements, links',
    status: 'Live',
    pdr: {
      problem: 'Onboarding emails go out inconsistently, or not at all.',
      decision: 'Admins write each email once and place it on a weekly calendar, so every user gets the right one for their week.',
      result: 'Live. Emails go out at 08:00 New York time, Monday to Friday, from a schedule admins control.',
    },
    lead: ['work-sig-schedule', 'Weekly schedule'],
    screens: [
      ['work-sig-overview', 'Overview'],
      ['work-sig-messages', 'Messages'],
      ['work-sig-files', 'BPR files'],
      ['work-sig-links', 'Shared links'],
      ['work-sig-profile', 'Profile'],
    ],
    phones: [
      ['work-sigm-overview', 'Overview'],
      ['work-sigm-files', 'BPR files'],
      ['work-sigm-hub', 'Communication center'],
      ['work-sigm-schedule', 'Schedule'],
      ['work-sigm-day', 'Choose messages'],
      ['work-sigm-profile', 'Profile'],
    ],
    scrub: [],
    stage: { screen: 'work-sig-schedule', phone: 'work-sigm-schedule' },
  },
  {
    id: 'skills-agent',
    file: 'skills-agent',
    title: 'Skills Agent',
    card: 'Shows who has signed off on a procedure, and who hasn\u2019t.',
    tagline: 'Every sign-off, in one matrix.',
    body: [
      'Skills Agent attaches forms such as acknowledgements and sign-offs to BPR files, assigns them to people or roles, and tracks who has submitted. I designed the form library, people and roles, and the acknowledgement matrix.',
      'The matrix shows Submitted, Awaiting, Overdue and Not assigned, and exports to Excel. Each form can be a PDF, DOC or DOCX of up to 25 MB.',
    ],
    role: 'Product Design Lead',
    scope: 'Forms, people and roles, matrix',
    status: 'Live',
    pdr: {
      problem: 'Nobody can easily see who has signed off on a procedure.',
      decision: 'One acknowledgement matrix showing Submitted, Awaiting, Overdue and Not assigned across every file and person.',
      result: 'Live. Four clear states across every file and person, with an Excel export.',
    },
    lead: ['work-skl-matrix', 'Acknowledgement matrix'],
    screens: [
      ['work-skl-overview', 'Overview'],
      ['work-skl-files', 'BPR files'],
      ['work-skl-forms', 'Forms'],
      ['work-skl-people', 'People'],
      ['work-skl-roles', 'Roles'],
      ['work-skl-matrix-full', 'Matrix, full screen'],
      ['work-skl-actions', 'Quick actions'],
    ],
    phones: [
      ['work-sklm-overview', 'Overview'],
      ['work-sklm-assets', 'Assets'],
      ['work-sklm-files', 'BPR files'],
      ['work-sklm-forms', 'Forms'],
      ['work-sklm-people', 'People'],
      ['work-sklm-matrix-file', 'Matrix by file'],
      ['work-sklm-matrix-person', 'Matrix by person'],
    ],
    scrub: [],
    stage: { screen: 'work-skl-matrix', phone: 'work-sklm-matrix-file' },
  },
  {
    id: 'smart-agent',
    file: 'smart-agent',
    title: 'Smart Agent',
    card: 'Finds the SOPs that are missing or out of date.',
    tagline: 'Spots the gap before it becomes a support problem.',
    body: [
      'Smart Agent reads what people search for, what changes and what they flag, then says which SOPs are missing or stale. I designed how those findings show up, so a person can review each one and decide.',
    ],
    role: 'Product Design Lead',
    scope: 'Recommendations, maintenance, insights',
    status: 'Live',
    pdr: {
      problem: 'SOP libraries go out of date quietly.',
      decision: 'Show each finding with its reason, so a person reviews it and decides.',
      result: 'Live. Every suggestion shows its reason and waits for a person to approve it.',
    },
    lead: ['work-smartx-gap', 'A search gap, in detail'],
    screens: [
      ['work-smartx-recs', 'AI search recommendations'],
      ['work-smartx-done', 'Decision confirmed'],
      ['work-smartx-content', 'Content change alert'],
      ['work-smartx-maintenance', 'AI maintenance'],
      ['work-smartx-cross', 'Cross-agent insight'],
      ['work-smartx-feedback', 'BPR feedback'],
      ['work-smartx-feedback-detail', 'Feedback suggestion'],
    ],
    phones: [
      ['work-smartm-overview', 'Overview'],
      ['work-smartm-recs', 'AI recommendations'],
      ['work-smartm-gap', 'Search gap'],
      ['work-smartm-insights', 'AI insights'],
      ['work-smartm-feedback', 'BPR feedback'],
      ['work-smartm-profile', 'Profile'],
    ],
    scrub: [],
    stage: { screen: 'work-smartx-gap', phone: 'work-smartm-recs' },
  },
  {
    id: 'site-thebpr',
    file: 'thebpr-website',
    title: 'thebpr.com',
    card: 'The product website for The BPR.',
    tagline: 'One home for customer stories, webinars and security.',
    body: ['The website around The BPR, for teams and for their customers. I designed it and built it in Webflow.'],
    role: 'Designer and developer',
    scope: 'Website design and Webflow build',
    status: 'Live',
    url: 'https://www.thebpr.com/',
    pdr: {
      problem: 'The product had no single home for customer stories, webinars and security.',
      decision: 'Design the site and build it myself in Webflow.',
      result: 'Live, with customer stories, webinars and security in one place.',
    },
    lead: ['site-thebpr-7', 'Home'],
    screens: [
      ['site-thebpr-1', 'Customer stories'],
      ['site-thebpr-2', 'Gordon Electric Supply'],
      ['site-thebpr-3', 'AI Search'],
      ['site-thebpr-4', 'Webinars'],
      ['site-thebpr-5', 'Security'],
      ['site-thebpr-6', 'Security at every layer'],
    ],
    phones: [
      ['site-thebpr-m1', 'Home'],
      ['site-thebpr-m2', 'Create once'],
      ['site-thebpr-m3', 'Visual by default'],
      ['site-thebpr-m4', 'How it works'],
      ['site-thebpr-m5', 'Industries'],
    ],
    scrub: ['site-thebpr-1', 'site-thebpr-3', 'site-thebpr-4', 'site-thebpr-5'],
  },
  {
    id: 'site-optimumoutput',
    file: 'optimum-output-website',
    title: 'optimumoutput.com',
    card: 'The company website for Optimum Output.',
    tagline: 'What the team does, on one page.',
    body: ['What the team does, its services and its two products. I designed it and built it in Webflow.'],
    role: 'Designer and developer',
    scope: 'Website design and Webflow build',
    status: 'Live',
    url: 'https://optimumoutput.com/',
    pdr: {
      problem: 'The company had no single place explaining what the team does and its two products.',
      decision: 'Design the site and build it myself in Webflow.',
      result: 'Live, with services and both products in one place.',
    },
    lead: ['site-oo-1', 'Home'],
    screens: [
      ['site-oo-2', 'What we do'],
      ['site-oo-3', 'Services'],
      ['site-oo-4', 'Company and products'],
      ['site-oo-5', 'The BPR'],
      ['site-oo-6', 'The BPR AI'],
      ['site-oo-7', 'Get in touch'],
    ],
    phones: [
      ['site-oo-m1', 'Home'],
      ['site-oo-m2', 'Services'],
      ['site-oo-m3', 'Company'],
      ['site-oo-m4', 'The BPR'],
      ['site-oo-m5', 'The BPR AI'],
      ['site-oo-m6', 'Get in touch'],
    ],
    scrub: ['site-oo-2', 'site-oo-3', 'site-oo-4', 'site-oo-5'],
  },
  {
    id: 'nightcap',
    file: 'nightcap',
    title: 'Nightcap',
    card: 'Six questions, then twelve films worth watching tonight.',
    tagline: 'For evenings lost to choosing.',
    body: [
      'A movie and series picker for indecisive evenings. Six questions about your mood, your favourites, your company and what to avoid turn into twelve live picks from TMDB, each with a match score and where to stream it.',
    ],
    role: 'Concept, UX and UI',
    scope: 'Quiz flow, discovery UI',
    status: 'Live',
    url: 'https://nightcap-by-garryy.netlify.app/',
    lead: ['nightcap-1', 'Tonight\u2019s picks'],
    screens: [
      ['nightcap-2', 'What\u2019s the vibe?'],
      ['nightcap-3', 'Pick favourites'],
      ['nightcap-4', 'Who\u2019s watching?'],
      ['nightcap-5', 'Anything to avoid?'],
      ['nightcap-6', 'Finding your Nightcap'],
    ],
    scrub: ['nightcap-2', 'nightcap-3', 'nightcap-4', 'nightcap-5'],
  },
  {
    id: 'recall',
    file: 'recall',
    title: 'Recall',
    card: 'Turns a meeting transcript into decisions, owners and next steps.',
    tagline: 'Paste the meeting, keep the decisions.',
    body: [
      'Paste a transcript and get a structured debrief: a summary, action items with owners and due dates, key decisions and open questions.',
      'The interface is a calm, editorial dark UI. The analysis runs through visible steps, so the wait feels like progress, and it takes transcripts of up to 50,000 characters.',
    ],
    role: 'Product, brand and UI',
    scope: 'Brand, UX, UI',
    status: 'Case study',
    lead: ['recall-home', 'Paste a transcript'],
    screens: [
      ['recall-analysing', 'Analysing your meeting'],
      ['recall-result', 'The debrief'],
      ['recall-brand', 'Brand'],
    ],
    scrub: ['recall-analysing', 'recall-result', 'recall-brand'],
  },
  {
    id: 'sports-match',
    file: 'sports-match',
    title: 'Sports Match',
    card: 'Find a court, and someone to play with.',
    tagline: 'Find your game. Find your people.',
    body: [
      'This started as a personal problem: picking up badminton again and finding no easy way to get a court or a partner.',
      'One app to browse sports, book venues and message people to play with, in a bold orange identity built for speed.',
    ],
    role: 'Product, brand and UI',
    scope: 'Concept, identity, UI, style guide',
    status: 'Concept',
    lead: ['sm-mockup', 'Core screens'],
    screens: [
      ['sm-style', 'Style guide'],
      ['sm-banner', 'Find your game'],
    ],
    phones: [
      ['sm-splash', 'Splash'],
      ['sm-home', 'Popular sports'],
      ['sm-places', 'Places and people'],
    ],
    scrub: ['sm-home', 'sm-places', 'sm-splash'],
  },
  {
    id: 'forgekit',
    file: 'forgekit',
    title: 'ForgeKit',
    card: 'Five everyday creator tools that never upload your files.',
    tagline: 'Small tools, all in the browser.',
    body: [
      'Five everyday utilities in one quiet workspace: a QR code generator, a favicon maker, mass cropping, markdown conversion and a GIF creator.',
      'Everything runs locally in your browser and nothing is uploaded. It comes in light and dark themes.',
    ],
    role: 'Product and UI',
    scope: 'Information architecture, UX, UI, light and dark themes',
    status: 'Live',
    url: 'https://markdown-forgekit.netlify.app/',
    lead: ['forgekit-gif', 'GIF Creator'],
    screens: [
      ['forgekit-crop-edit', 'Mass Crop: set the crop'],
      ['forgekit-crop-results', 'Mass Crop: results'],
      ['forgekit-qr', 'QR Generator'],
      ['forgekit-md', 'Markdown Converter'],
    ],
    scrub: ['forgekit-crop-edit', 'forgekit-crop-results', 'forgekit-qr', 'forgekit-md'],
  },
];

export const PERSON = {
  name: 'Shivam Gairola',
  email: 'sgairola7@gmail.com',
  phone: '+91 95407 51091',
  linkedin: 'https://www.linkedin.com/in/shivam-gairola-9159921aa/',
  cv: 'Shivam-Gairola-CV.pdf',
  city: 'Delhi, India',
};

export const EXPERIMENTS = [
  { file: 'void-smoke', title: 'Void Smoke', line: 'Push coloured smoke around the screen.' },
  { file: 'underwater-swim', title: 'Underwater Swim', line: 'Dive, drift and follow the school.' },
];
