# Job Radar

A private, free job-search site for design roles. It runs entirely on GitHub: Actions searches for jobs twice a day, Pages hosts the site.

## How it works

1. `pipeline/run.mjs` reads public job APIs, feeds and company career pages (`pipeline/sources.mjs`).
2. It keeps screen-design roles, removes duplicates, and works out who may apply (`pipeline/lib/geo.mjs`): remote countries, visa and relocation wording, and the public UK and Dutch lists of licensed sponsors. When an ad is silent, the job is marked as not mentioned, never guessed.
3. Results go to `site/data`, and the site is published.
4. Scoring, letters, CVs and the application tracker run in the browser (`site/js`).

## Privacy

This repository is public. The profile is stored only as `site/data/profile.lock`, encrypted with AES-256-GCM and a passcode. Applications, notes and uploaded CVs stay in the browser. Never commit the `private/` folder.

## Common changes

| To do this | Change |
| --- | --- |
| Search now | Actions tab, "Search and publish", Run workflow |
| Add or remove a company | `boards` in `pipeline/config.json` |
| Change the search times | `cron` in `.github/workflows/radar.yml` (UTC) |
| Update the locked profile | Run `tools/unlock-profile.mjs` with the passcode, edit `private/profile.json`, then `PASSCODE="..." node tools/lock-profile.mjs` |
| Turn on Adzuna (optional, untested) | Get a free key at developer.adzuna.com, then add `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` as repository secrets |

Run locally with Node 20 or newer: `npm test`, `npm run search`, then serve the `site` folder. There is nothing to install.

## Limits

- Work permit labels come from the wording of ads and from company-name matches. Confirm with the employer.
- The site does not send applications by itself. Employers' forms need a person, or an assistant acting on that person's approval.
- Data is kept per browser. Use Export and Import on the Profile page to move it.
- Sites whose terms forbid automated access are linked, not searched.
