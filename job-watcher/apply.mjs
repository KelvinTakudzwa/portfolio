// Draft applications: for a job that fits the profile, build a short cover
// letter and (where the ad gives one) find the application address. Nothing
// here sends an email — the draft goes to Telegram and a human presses send.

const CV_URL =
  "https://takudzwa-kelvin-mukaro.vercel.app/Takudzwa-Kelvin-Mukaro-CV.pdf";

const SIGNATURE = `Kind regards,
Takudzwa Kelvin Mukaro
+263 786 682 192
takukelvin01@gmail.com
https://takudzwa-kelvin-mukaro.vercel.app`;

// One paragraph per kind of role, first match on the title wins. Every claim
// here must be true of the CV — edit these when the CV changes.
const TRACKS = [
  {
    pattern: /\b(embedded|firmware|iot|internet of things|esp32|electrical|electronics?)\b/i,
    paragraph:
      "For my capstone I built a real-time diagnostic system for solar mini-grids: ESP32 hardware, a two-stage machine learning pipeline served with FastAPI, Docker, and a React dashboard. I am comfortable working from the circuit board through to the cloud.",
  },
  {
    pattern: /\b(data|machine learning|ml|mlops|bi|analyst|database)\b/i,
    paragraph:
      "I have built interactive Power BI dashboards, written SQL in SSMS for validation and financial reporting at Petrotrade, and built a Kafka pipeline streaming live weather data into MySQL. My capstone served a two-stage anomaly detection model through a FastAPI endpoint.",
  },
  {
    pattern: /\b(it|ict|i\.t|network|networks|helpdesk|help desk|technician|support|systems administrator|system administrator)\b/i,
    paragraph:
      "As an ICT Intern at Petrotrade (November 2024 to October 2025) I set up and administered the company network, implemented the PetroCard loyalty and coupon system, ran SQL queries for operational reporting, and handled hardware sourcing.",
  },
  {
    pattern: /./,
    paragraph:
      "I built React frontend pages for a banking client's cross-border payments platform at Kaributech-AI, and a cloud-hosted point-of-sale and inventory system using TypeScript and Supabase (Postgres). My capstone combined Python, FastAPI, Docker and a React web app.",
  },
];

export function coverLetter(job) {
  const { paragraph } = TRACKS.find((t) => t.pattern.test(job.title));
  const at = job.company ? ` at ${job.company}` : "";
  return `Dear Hiring Manager,

I am applying for the ${job.title} position${at}. I hold a First Class B.Eng (Hons) in Computer Engineering from Chinhoyi University of Technology.

${paragraph}

My CV is attached, and is also available at ${CV_URL}. I would welcome the chance to discuss the role.

${SIGNATURE}`;
}

// Whole-word matching, unlike the alert filter: short terms such as "it" or
// "ict" would otherwise hit inside unrelated words ("district", "audit").
export function fitsProfile(job, keywords, excludeKeywords = []) {
  const title = String(job.title || "").toLowerCase();
  if (excludeKeywords.some((k) => title.includes(k.toLowerCase()))) return false;
  return keywords.some((k) => {
    const escaped = k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(title);
  });
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const JOB_BOARD_RE = /@(.*\.)?vacancy(box|mail)\./i;

export function extractEmails(html) {
  const found = String(html || "")
    .replace(/&#64;|&#x40;/gi, "@")
    .match(EMAIL_RE);
  const unique = new Map();
  for (const email of found || []) {
    if (JOB_BOARD_RE.test(email)) continue;
    unique.set(email.toLowerCase(), email);
  }
  return [...unique.values()].slice(0, 3);
}

// VacancyBox ships the ad body in its API response. VacancyMail's feed only
// has a teaser, so read the listing page, preferring "How to Apply" and
// never reading into "Similar Jobs" (other employers' ads). Adzuna links go
// through a redirect and aren't fetched.
export async function findEmails(job) {
  if (job.source === "VacancyBox") return extractEmails(job.description);
  if (job.source !== "VacancyMail") return [];

  const res = await fetch(job.url, {
    headers: { "User-Agent": "job-watcher (personal use)" },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Listing page HTTP ${res.status}`);
  const ad = (await res.text()).split("Similar Jobs")[0];
  const howTo = ad.split("How to Apply")[1];
  const preferred = extractEmails(howTo);
  return preferred.length ? preferred : extractEmails(ad);
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Telegram refuses mailto: links, so link to Gmail's compose page instead and
// give each field as tap-to-copy text for phones where that link misbehaves.
export function formatDraft(job, emails) {
  const subject = `Application: ${job.title}`;
  const body = coverLetter(job);
  const lines = [`✍️ <b>Draft application</b>: ${escapeHtml(job.title)}`];

  if (emails.length) {
    const compose = new URL("https://mail.google.com/mail/?view=cm&fs=1");
    compose.searchParams.set("to", emails[0]);
    compose.searchParams.set("su", subject);
    compose.searchParams.set("body", body);
    lines.push(`To: <code>${escapeHtml(emails[0])}</code>`);
    if (emails.length > 1) {
      lines.push(`Also in the ad: ${escapeHtml(emails.slice(1).join(", "))}`);
    }
    lines.push(`Subject: <code>${escapeHtml(subject)}</code>`);
    lines.push(`<a href="${escapeHtml(compose.href)}">Open in Gmail</a>`);
  } else {
    lines.push("No application address found. Apply through the listing.");
  }

  lines.push(`<pre>${escapeHtml(body)}</pre>`);
  lines.push(
    "Before sending: attach your CV, and check the ad for a required subject, reference or extra documents."
  );
  return lines.join("\n");
}
