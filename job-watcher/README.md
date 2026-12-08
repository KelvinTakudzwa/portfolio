# Job Watcher

A small, self-contained tool that checks a few open job-board feeds every
3 hours and pings a Telegram bot with new postings matching your keyword
profile. Runs entirely on GitHub Actions — nothing to host, nothing to pay
for.

It does **not** scrape LinkedIn, Indeed, or any site that forbids
scraping. It only reads sources with a public API or an RSS feed meant for
this kind of use:

- [VacancyBox](https://vacancybox.co.zw) — Zimbabwe (WordPress REST API,
  `/wp-json/wp/v2/job-listings`; not an advertised developer API, but it's
  WordPress's own public REST endpoint, unauthenticated, and `robots.txt`
  doesn't disallow it)
- [VacancyMail](https://vacancymail.co.zw) — Zimbabwe (RSS feed, `/feed/`)
- [Adzuna](https://developer.adzuna.com) — Australia only (real developer API, free signup required; queried
  per-country against its `it-jobs` category, sorted newest-first, then
  filtered by the same title matching as every other source)

VacancyBox and VacancyMail routinely cross-post the exact same listing
(same title, same company). `watch.mjs` drops later duplicates between
those two sources by normalized title before matching/notifying, so a
cross-listed posting only fires once. **HotZimbabweJobs was checked and
deliberately excluded**: its `robots.txt` is `Disallow: /` (blocks
everything), which is an explicit "don't crawl this" signal.

For LinkedIn/Indeed specifically, set up their own native job alerts for
your search terms — they already do the watching reliably; this tool
covers what they don't.

## How it works

1. Every 3 hours, a GitHub Actions workflow (`.github/workflows/job-watcher.yml`)
   runs `watch.mjs`.
2. It fetches all sources, filters titles against `keywords.json`,
   and compares against `seen.json` (committed back to the repo each run)
   to find what's actually new.
3. New matches get sent to your Telegram chat, one message per job, capped
   at 20 per run so a keyword that's too broad doesn't flood you. Matches
   are round-robined fairly across sources first, so no single
   source crowds out the rest of the cap on a busy run.
4. The **first run ever** seeds `seen.json` with everything currently live
   and sends nothing — otherwise you'd get hit with hundreds of messages
   for jobs that have been posted for weeks.

Matching is **title-only** on purpose. Feed tag data is unreliable, so tags would just add noise.

**Draft applications.** When a new job fits your profile (`keywords` plus
`draftOnlyKeywords`, minus `draftExcludeKeywords`, whole words against the
title), the alert is followed by a draft: a short cover letter, the
application address if the ad gives one, and an "Open in Gmail" link with
everything filled in. Nothing is emailed automatically. Attach your CV and
read the ad's instructions before sending. The letter text lives in
`apply.mjs`, so update it when your CV changes.

**Zimbabwe is a special case.** VacancyBox/VacancyMail postings skew toward
sales, admin, apprenticeships, and other roles that rarely match a
tech-specific `keywords.json` profile, but they're still the home market
and always wanted. So those two sources **bypass keyword matching
entirely** — every new Zim posting notifies, uncapped, ahead of the
per-run cap — while every other source still goes through the normal
keyword filter and shares the remaining cap slots fairly (see
`interleaveBySource` in `watch.mjs`).

## One-time setup

**1. Create a Telegram bot**
Message [@BotFather](https://t.me/BotFather) on Telegram, send `/newbot`,
follow the prompts. You'll get a bot token like `123456:ABC-DEF...`.

**2. Get your chat ID**
Message your new bot anything (it won't reply yet), then visit:
`https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates`
Look for `"chat":{"id": ...}` in the response — that number is your chat ID.

**3. Add GitHub repo secrets**
In `github.com/KelvinTakudzwa/portfolio` → Settings → Secrets and variables
→ Actions → New repository secret:
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`
- `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` — free signup at
  [developer.adzuna.com](https://developer.adzuna.com). Optional: if unset,
  the Adzuna source just fails quietly per-run (logged, doesn't crash the
  others) and you only get the Zim/remote sources.

**4. Trigger it once manually**
Actions tab → Job Watcher → Run workflow. First run just bootstraps
(no messages). Run it again (or wait 3 hours) to see real notifications
start.

## Customizing

Edit `keywords.json` any time — no code changes needed, just commit.
`excludeKeywords` filters out titles containing those terms even if a
regular keyword also matches (useful for filtering out senior/staff-level
roles).

## Local testing

```bash
cd job-watcher
npm install
DRY_RUN=1 node watch.mjs   # logs what it would send, sends nothing
node watch.mjs             # real run, needs TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID in env
```

**Country scope:** only Zimbabwe (VacancyBox, VacancyMail) and Australia (Adzuna AU) are watched. Global remote boards (RemoteOK, Arbeitnow, WeWorkRemotely) and other Adzuna countries were removed because they can't be filtered by country reliably.
