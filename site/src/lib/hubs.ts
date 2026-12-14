// Category hubs for the Oriz home categories that are not tool sites.
// One real guide per hub. Health and civic stay "Coming soon" until a qualified reviewer
// or rule check exists. No numbers are invented: every
// claim points to an official page in `sources`.

export interface Source { label: string; url: string }
export interface Section { heading: string; body?: string[]; list?: string[] }
export interface Guide {
  slug: string;
  title: string;
  description: string;
  intro: string;
  sections: Section[];
  checklist: string[];
  sources: Source[];
  /** Last review date (YYYY-MM-DD) or null when none is recorded. Nothing is shown for null. */
  updated: string | null;
}
export interface Hub {
  id: string;
  name: string;
  blurb: string;
  intro: string;
  planned: string[];
  guide?: Guide;
  holdReason?: string;
}

const watch: Guide = {
  slug: 'judge-a-video-explainer',
  title: 'How to judge a video explainer before you trust it',
  description: 'A five minute check for who made a video, where the facts came from and whether it is still current.',
  intro: 'Anyone can make a calm, well edited video. Good editing is not proof. Use these checks before you act on what a video says, especially when it is about money, health or the law.',
  sections: [
    { heading: 'Check who made it', body: ['Open the channel page. Look for a real name or organisation, a way to contact them and a history of videos on the same subject.', 'A channel that posts on ten unrelated topics each week is less likely to have checked any of them.'] },
    { heading: 'Check the date', body: ['Rules, prices and deadlines change. A video that was right two years ago can be wrong today.', 'Look at the upload date and any pinned correction. If the video talks about a rule or a fee, find the current figure on the official page.'] },
    { heading: 'Look for sources', body: ['A good explainer shows where a fact came from: a law, a government page, a study or a named expert.', 'If the description has no links and the video never names a source, treat every number in it as unchecked.'] },
    { heading: 'Watch for pressure', list: ['"Act today" or "last chance" language.', 'A promise of a guaranteed result.', 'A link to buy, join or invest straight after the claim.', 'Comments that are turned off.'] },
    { heading: 'Check one claim yourself', body: ['Pick the claim that matters most to you. Search for it on an official or primary page, not on another video.', 'If you cannot find it, do not act on it. Ask someone who knows the subject.'] },
    { heading: 'Videos forwarded in chat apps', body: ['A forwarded clip has lost its context. Search for the original upload first. For news that claims to involve the Government of India, the PIB Fact Check unit publishes corrections.'] },
  ],
  checklist: ['I know who made the video.', 'The date is recent enough for this subject.', 'The video names its sources.', 'Nobody is rushing me.', 'I checked the main claim on an official page.'],
  sources: [{ label: 'PIB Fact Check', url: 'https://pib.gov.in/factcheck.aspx' }],
  updated: null,
};

const find: Guide = {
  slug: 'find-the-official-source',
  title: 'Find the official source for anything about the Indian government',
  description: 'How to reach the real government page for a form, a rule or a service and avoid lookalike sites.',
  intro: 'Search results for government services are full of agents, lookalike sites and old blog posts. This guide shows a short way to the real page.',
  sections: [
    { heading: 'Start from the National Portal', body: ['The National Portal of India lists central and state government services and links out to the official site for each one.', 'If you start there, you do not need to trust a search result.'] },
    { heading: 'Look at the web address', list: ['Government sites in India normally end in gov.in or nic.in.', 'Read the whole address. A word before the real name, such as a hyphen and an extra word, is a warning sign.', 'Do not type your details into a page you reached from an advert or a message.'] },
    { heading: 'Search only government pages', body: ['Most search engines let you add site:gov.in to your query. For example, a search for passport fees with site:gov.in shows only pages on gov.in domains.', 'Then check the date on the page.'] },
    { heading: 'Get your documents from the source', body: ['DigiLocker is the government service for keeping issued documents such as a driving licence or school certificate. If a document was issued to you, try to fetch it there instead of asking an agent.'] },
    { heading: 'Be careful with paid helpers', body: ['Some services on private sites charge a fee for something the official portal does on its own. Open the official portal and read the fee list before you pay anyone.'] },
    { heading: 'If something goes wrong', body: ['Report online fraud on the National Cyber Crime Reporting Portal.'] },
  ],
  checklist: ['I started from the National Portal or an address ending in gov.in or nic.in.', 'I read the full web address.', 'I checked the fee on the official page.', 'I did not enter details on a page from an advert.'],
  sources: [
    { label: 'National Portal of India', url: 'https://www.india.gov.in/' },
    { label: 'DigiLocker', url: 'https://www.digilocker.gov.in/' },
    { label: 'National Cyber Crime Reporting Portal', url: 'https://cybercrime.gov.in/' },
  ],
  updated: null,
};

const shop: Guide = {
  slug: 'compare-before-you-buy',
  title: 'Compare before you buy: a six step check',
  description: 'A simple routine to compare the real cost of a product and know where to complain if it goes wrong.',
  intro: 'The lowest sticker price is often not the lowest cost. This routine takes about ten minutes and works for phones, appliances and most other goods.',
  sections: [
    { heading: '1. Compare the same model', body: ['Write down the exact model number. Compare that number across shops. Similar names often hide different parts.'] },
    { heading: '2. Compare the full price', list: ['Add delivery, installation and any extra fee shown at checkout.', 'Check if the price includes tax.', 'For grocery and household goods, compare the price per kilogram, litre or piece, not the pack price.'] },
    { heading: '3. Read the seller details and return policy', body: ['Find out who is the seller, not only which website you are on. Read the return and refund rules before you pay, not after.'] },
    { heading: '4. Read reviews for patterns', body: ['One angry review proves little. Ten reviews that name the same fault prove a lot. Read the middle ratings first.'] },
    { heading: '5. Keep your records', body: ['Save the invoice, the order page and the warranty card. Take a photo of the product and the box when it arrives.'] },
    { heading: '6. Know where to complain', body: ['First write to the seller and keep a copy. If that fails, you can use the National Consumer Helpline run by the Department of Consumer Affairs. Check the portal for the current helpline number and how to file a complaint.'] },
  ],
  checklist: ['Same model number everywhere.', 'Total price with delivery and tax.', 'Return policy read.', 'Invoice saved.', 'Complaint route known.'],
  sources: [
    { label: 'National Consumer Helpline', url: 'https://consumerhelpline.gov.in/' },
    { label: 'Department of Consumer Affairs', url: 'https://consumeraffairs.nic.in/' },
  ],
  updated: null,
};

const travel: Guide = {
  slug: 'domestic-trip-checklist',
  title: 'A checklist for planning a domestic trip in India',
  description: 'What to decide, book and carry before a trip inside India, with official booking sites.',
  intro: 'Most trouble on a trip comes from small things: a missing ID, a ticket you cannot open without signal, a booking on the wrong site. This checklist covers them.',
  sections: [
    { heading: 'Decide first', list: ['Dates, and which dates can move.', 'A total budget that includes travel, stay, food and a buffer.', 'Who is travelling, including children and older family members.'] },
    { heading: 'Book on official sites', body: ['Book train tickets on the IRCTC site or app. For buses, use the state transport corporation site where one exists. Rules for booking windows, cancellations and refunds change, so read them on the official page on the day you book.'] },
    { heading: 'Carry the right documents', list: ['A government photo ID for every adult.', 'The ticket, saved on the phone and also as a screenshot or print.', 'Hotel booking confirmation with the address and phone number.'] },
    { heading: 'Money', body: ['UPI works in most places, but signal and servers fail. Carry some cash. Keep it in two places.'] },
    { heading: 'Work without signal', list: ['Download offline maps for the area.', 'Save key phone numbers on paper.', 'Charge a power bank the night before.'] },
    { heading: 'Stay safe', body: ['Tell one person your plan and share your live location on long legs. In an emergency in India, 112 is the single emergency number.'] },
  ],
  checklist: ['Tickets booked on an official site.', 'ID and tickets in two forms.', 'Offline map downloaded.', 'Some cash in two places.', 'Someone knows my plan.'],
  sources: [
    { label: 'IRCTC', url: 'https://www.irctc.co.in/' },
    { label: 'Indian Railways', url: 'https://indianrailways.gov.in/' },
    { label: 'Emergency Response Support System (112)', url: 'https://112.gov.in/' },
  ],
  updated: null,
};

const home: Guide = {
  slug: 'monthly-home-safety-check',
  title: 'A monthly home safety check: electrics, gas and fire',
  description: 'A short monthly routine that lowers the common causes of fire and shock in an Indian home.',
  intro: 'Take ten minutes once a month. Nothing here needs tools. For any repair, call a trained electrician or your gas distributor.',
  sections: [
    { heading: 'Electrics', list: ['Press the test button on your safety switch (RCCB or ELCB) if you have one. It should switch off the power. Switch it back on.', 'Look at plugs and sockets for black marks, a burnt smell or a loose fit.', 'Do not run many heavy appliances from one extension board.', 'Buy wires, plugs and appliances with a recognised standard mark such as ISI. The Bureau of Indian Standards explains the marks.'] },
    { heading: 'LPG cylinder and stove', list: ['Check the rubber hose for cracks. Replace it as the distributor advises.', 'Switch the regulator off when the stove is not in use, and always at night.', 'Check the cylinder for rust, dents or a leak when it is delivered.', 'If you smell gas: do not switch any light or appliance on or off, open doors and windows, close the regulator and call your distributor or emergency services from outside.'] },
    { heading: 'Fire', list: ['Keep the kitchen free of cloth and paper near the stove.', 'Know where the main switch is and how to turn it off.', 'Keep a small fire extinguisher if your building does not provide one, and learn how it works.', 'Keep exit routes clear.'] },
    { heading: 'Emergency numbers', body: ['112 is the single emergency number across India. Write it, with your local gas distributor and electricity helpline numbers, near the door.'] },
  ],
  checklist: ['Safety switch tested.', 'Gas hose checked.', 'Regulator off at night.', 'Exit routes clear.', 'Numbers written near the door.'],
  sources: [
    { label: 'Bureau of Indian Standards', url: 'https://www.bis.gov.in/' },
    { label: 'Emergency Response Support System (112)', url: 'https://112.gov.in/' },
  ],
  updated: null,
};

const tech: Guide = {
  slug: 'secure-your-accounts',
  title: 'Secure your accounts: a password manager and two step sign in',
  description: 'The two changes that stop most account takeovers, and what to do if you are scammed.',
  intro: 'Two habits protect most of your accounts: a different password for each site, and a second step when you sign in. Both are free.',
  sections: [
    { heading: 'Use a password manager', body: ['A password manager makes and remembers a long random password for every site. You remember one strong main password.', 'Open source options include Bitwarden and KeePassXC. Pick one, install it and move your most important accounts first: email, bank, phone account.'] },
    { heading: 'Turn on two step sign in', list: ['Prefer an authenticator app over text message codes.', 'Save the backup codes in your password manager or on paper in a safe place.', 'Do this for email first. Email can reset all your other accounts.'] },
    { heading: 'Spot phishing', list: ['Do not click links in messages that claim your account is blocked.', 'Open the app or type the web address yourself.', 'No real bank or government office asks for your PIN, password or OTP.'] },
    { heading: 'Keep software current', body: ['Install updates on your phone and computer. Updates fix known holes that attackers use.'] },
    { heading: 'If you are scammed', body: ['Act fast. Call your bank to block the account or card. In India, report cyber financial fraud on the national helpline 1930 or on the National Cyber Crime Reporting Portal. CERT-In publishes security advisories.'] },
  ],
  checklist: ['Password manager installed.', 'Email has two step sign in.', 'Backup codes saved.', 'I know how to report fraud.'],
  sources: [
    { label: 'National Cyber Crime Reporting Portal', url: 'https://cybercrime.gov.in/' },
    { label: 'CERT-In', url: 'https://www.cert-in.org.in/' },
    { label: 'Bitwarden', url: 'https://bitwarden.com/' },
    { label: 'KeePassXC', url: 'https://keepassxc.org/' },
  ],
  updated: null,
};

const work: Guide = {
  slug: 'one-page-cv-checklist',
  title: 'A one page CV checklist for freshers in India',
  description: 'How to build a short, honest CV that a recruiter can read in under a minute.',
  intro: 'A recruiter often looks at a CV for less than a minute. Make that minute count. Keep it short, true and easy to scan.',
  sections: [
    { heading: 'Length and layout', list: ['One page for a fresher.', 'A plain, readable font and clear headings.', 'Save and send as PDF with a clear file name, for example Name_Role.pdf.'] },
    { heading: 'What to include', list: ['Name, phone, email and a link to your profile or portfolio.', 'Education with the year and result.', 'Projects, internships or volunteer work, newest first.', 'Skills you can show in an interview.'] },
    { heading: 'Write results, not duties', body: ['Say what you did and what changed. Use a number only if it is true and you can explain it. For example, "Built a small web app used by 40 classmates" is better than "Responsible for web development".'] },
    { heading: 'Match the role', body: ['Read the job post. Move the most relevant project to the top and use the same words the post uses, where they are true for you.'] },
    { heading: 'Do not', list: ['Do not claim a skill you cannot show.', 'Do not add a photo or personal details the employer did not ask for.', 'Do not pay anyone to guarantee a job.'] },
    { heading: 'Find real openings', body: ['The National Career Service portal of the Government of India lists jobs and career guidance.'] },
  ],
  checklist: ['One page, PDF.', 'Every line is true.', 'Projects first.', 'Spelling checked by a friend.', 'Tailored to this role.'],
  sources: [{ label: 'National Career Service', url: 'https://www.ncs.gov.in/' }],
  updated: null,
};

const causes: Guide = {
  slug: 'check-a-charity-before-you-donate',
  title: 'How to check a charity before you donate',
  description: 'Five checks that tell you whether an Indian charity is real, open about its money and able to give a tax receipt.',
  intro: 'Most charities do honest work. A few do not. These checks take about fifteen minutes and help your money reach the people it is meant for.',
  sections: [
    { heading: '1. Find out what it is', body: ['A genuine charity is registered as a trust, a society or a section 8 company. Ask for the registration details. They should be on the website or in the receipt.'] },
    { heading: '2. Look it up on NGO Darpan', body: ['NGO Darpan is a government portal where voluntary organisations register. Search for the name. A listing is not a guarantee, but a missing listing is a reason to ask more.'] },
    { heading: '3. Ask about tax receipts', body: ['If you want a tax benefit, ask whether the organisation holds the registration needed for donors to claim a deduction, and ask for a proper receipt. Tax rules change and depend on your choices, so read the current rules on the Income Tax Department site.'] },
    { heading: '4. Read the accounts', list: ['Look for an annual report or audited accounts.', 'Look for what share of money goes to the work itself.', 'Be careful when there is only a photo and a story.'] },
    { heading: '5. Check foreign funding rules', body: ['Organisations that take foreign contributions need FCRA registration. The Ministry of Home Affairs FCRA site lists registered organisations. Check it if the group says it receives money from abroad.'] },
    { heading: 'Red flags', list: ['Pressure to give today.', 'Cash only, with no receipt.', 'A personal bank account or personal UPI handle for donations.', 'Pictures of suffering with no named project.'] },
  ],
  checklist: ['Registration asked and checked.', 'NGO Darpan searched.', 'Receipt promised.', 'Accounts read.', 'No pressure used.'],
  sources: [
    { label: 'NGO Darpan', url: 'https://ngodarpan.gov.in/' },
    { label: 'FCRA, Ministry of Home Affairs', url: 'https://fcraonline.nic.in/' },
    { label: 'Income Tax Department', url: 'https://www.incometax.gov.in/' },
  ],
  updated: null,
};

const personal: Guide = {
  slug: 'back-up-your-phone-and-documents',
  title: 'Back up your phone and your documents',
  description: 'A simple 3-2-1 backup plan for photos, files and important papers, with a restore test.',
  intro: 'A lost or broken phone should cost you a phone, not ten years of photos and papers. A backup you have never tested is only a hope, so this plan includes a test.',
  sections: [
    { heading: 'What to protect', list: ['Photos and videos.', 'Contacts and chats you want to keep.', 'Scans of your important papers.', 'Files for school, work or your business.'] },
    { heading: 'The 3-2-1 rule', body: ['Keep three copies of what matters. Keep them on two different kinds of storage. Keep one copy in a different place, such as a cloud account or a relative\'s house.', 'For example: the phone, an external drive at home and a cloud copy.'] },
    { heading: 'Make it automatic', body: ['Turn on the backup feature of your phone and your photo app. A backup you must remember to run will be missed.'] },
    { heading: 'Papers', body: ['Government documents that were issued to you can often be fetched again from DigiLocker. Still keep a scan of key papers in your own backup, protected with a password or encryption.'] },
    { heading: 'Test a restore', body: ['Once a quarter, pick three files and restore them from the backup to check they open. Do this before you need it.'] },
    { heading: 'Protect the backup', body: ['Use a strong, unique password and two step sign in on the cloud account. Do not keep the only copy of your passwords in the same place as everything else.'] },
  ],
  checklist: ['Automatic backup on.', 'One copy away from home.', 'A restore test done.', 'Cloud account has two step sign in.'],
  sources: [{ label: 'DigiLocker', url: 'https://www.digilocker.gov.in/' }],
  updated: null,
};

const heldHealth = 'Health guides need a qualified reviewer before we publish them. Until then this section stays Coming soon.';
const heldCivic = 'Guides about rules, forms and government services need an official rule check before we publish them. Until then this section stays Coming soon.';

export const CATEGORY_HUBS: Hub[] = [
  { id: 'watch', name: 'Watch', blurb: 'Videos and explainers', intro: 'Videos and explainers, with a habit of checking them.', planned: ['Short explainers with sources on screen', 'Playlists for learning paths'], guide: watch },
  { id: 'find', name: 'Find', blurb: 'Search and directories', intro: 'Ways to find the right page, form or place quickly.', planned: ['Directories of official portals', 'Search tips for forms and rules'], guide: find },
  { id: 'shop', name: 'Shop', blurb: 'Compare before you buy', intro: 'Plain checks that help you buy well and know your rights.', planned: ['Price comparison worksheets', 'Warranty and return guides'], guide: shop },
  { id: 'civic', name: 'Civic', blurb: 'Government services', intro: 'Guides to government services and forms.', planned: ['Documents and ID services', 'Common forms and fees'], holdReason: heldCivic },
  { id: 'travel', name: 'Travel', blurb: 'Trips and planning', intro: 'Planning help for trips inside India.', planned: ['Packing lists', 'Booking guides for rail and bus'], guide: travel },
  { id: 'home', name: 'Home', blurb: 'House and family', intro: 'Safe and tidy homes, and family routines.', planned: ['Safety checks', 'Household budget sheets'], guide: home },
  { id: 'tech', name: 'Tech', blurb: 'Developer tools and safety', intro: 'Safer everyday technology and tools for developers.', planned: ['Security basics', 'Developer tool guides'], guide: tech },
  { id: 'health', name: 'Health', blurb: 'Health guides with sources', intro: 'Health information with sources and clinical review.', planned: ['Reviewed guides on common conditions', 'How to read a lab report'], holdReason: heldHealth },
  { id: 'work', name: 'Work', blurb: 'Jobs and careers', intro: 'Help with jobs, CVs and careers.', planned: ['Interview practice', 'Salary and offer letter basics'], guide: work },
  { id: 'causes', name: 'Causes', blurb: 'Ways to help', intro: 'Ways to give time and money wisely.', planned: ['Volunteering guides', 'How to run a small fundraiser'], guide: causes },
  { id: 'personal', name: 'Personal', blurb: 'Notes and your data', intro: 'Looking after your own data and notes.', planned: ['Backup and privacy guides', 'Personal notes tools'], guide: personal },
];

export const HUBS_BY_ID: Record<string, Hub> = Object.fromEntries(CATEGORY_HUBS.map((h) => [h.id, h]));

export const guideWords = (g: Guide): number => {
  const text = [g.intro, ...g.sections.flatMap((s) => [s.heading, ...(s.body ?? []), ...(s.list ?? [])]), ...g.checklist].join(' ');
  return text.split(/\s+/).filter(Boolean).length;
};
export const readMinutes = (g: Guide): number => Math.max(1, Math.round(guideWords(g) / 200));
