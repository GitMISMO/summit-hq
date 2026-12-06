# Summit HQ Data Inventory

The personal data Summit HQ holds, written to follow MISMO's rule in GitMISMO/mismo-connections
`DATA-RETENTION.md` (5 years without activity; 2 years for email-only contacts). To Rock Solid item
`summit-inventory`, CN-228, Dec 6, 2026. Writing this changed no data and cleared no one. Counts only, no names.

## Where It Is

None of it is in this public repository: the checks here use made-up people only. Everything is in the **private**
repository GitMISMO/summit-hq-data (`data/`), reached only through the save relay (project `summit-hq`).

| What | Personal data | Files in summit-hq-data `data/` |
| --- | --- | --- |
| People (speakers, sponsors, prospects, the Board, the MISMO Team) | Name, email, title, company, LinkedIn link, bio, headshot thumbnail, notes, per-summit role and progress | `people-0.json` to `people-3.json` (219 records, 4 retired) |
| Headshots | Full-size photo | `photo-<name>.json` (188 files) |
| Speaker form and emailed bios | Bio, title, company, bio file, headshot | `feed-si-<code>.json`, `feed-sm-<code>.json`, `feed-speaker-mail-in.json`, `feed-speaker-mail-map.json` |
| Speaker emails and follow-ups | Name, email, the email sent | `feed-speaker-email*.json`, `feed-speaker-reminders*.json`, `feed-speaker-adds*.json`, `speaker-email.json` |
| Registrations (Aptify's daily report) | Name, email, company, title, registration type, order date, member class, discount code | `feed-registration-pull.json` (1,778 rows, about 910 people, Spring 2025 to Winter 2027), `reg-nola.json`, `rv-nola-v001.json` |
| MyMISMO attendee list | Name, email, company, title, registration numbers | `feed-mymismo-attendees.json` |
| Sponsors' weekly registrant list | Name, title, company | `feed-sponsor-list.json`, `feed-sponsor-list-sent.json` |
| Board | Name, company, email, In Person or Virtual answer, notes | `board.json`, `feed-board-notify.json` |
| MISMO Team travel | Name, email, arrival and departure, room and parking, notes | `team-travel.json`, `feed-team-travel-answers.json` |
| Champion Codes | Contact names and emails, company, codes, virtual requests | `champion-codes.json`, `feed-champion-form.json`, `feed-champion-answers.json` |
| Sponsors (copy of the Sponsorship Portal, and the Desk) | Contact name and email, company, invoice and payment details | `portal-applications.json`, `sponsors.json`, `feed-desk-sponsor.json` |
| Starting list and staff | Names, emails, titles, companies; staff phone numbers | `private.json` (`people-seed`, `defaults`) |
| Hotel and TrackPod contacts | Name, email, phone | `resume.json`, `schedule.json`, `trackpod.json` |
| Who did what | Staff names and emails | `activity.json`, `feed-health-log.json`, `savedBy` on every file |
| Archive | Test entries from setup | `arch-*.json` |

Public on purpose (the website agenda and MyMISMO): speakers' names, titles, companies, bios and headshots in
`feed-website-agenda.json` (and `feed-session-graphics.json` for MISMO Media once a segment is ticked Final). These come from People and follow it.

The money and signed records (sponsor invoices and payments, the sponsors' accepted contracts) are outside the rule
(DATA-RETENTION.md, What the Rule Doesn't Cover).

## What Counts as Activity Here

Registering for a summit (the registration's order date), speaking or being placed on a session, sending the speaker,
travel, Board or Champion form, applying to sponsor, being on the Board or the MISMO Team card for a summit, and being
added or updated by staff on People (the summit the person is on, `st[<summit>]`). A person's latest summit is their
latest activity.

## How Long It Keeps It Today

For good. Summit HQ archives instead of deleting: a removed person is retired (`gone: true`) and kept, and past summits
are kept for Past Summits. The registration report is replaced each day and reaches back to Spring 2025 only. GitHub
also keeps every earlier version of each file.

## What the Rule Would Clear Now

- **5 years without activity: 0 people.** Summit HQ began in September 2026; its oldest personal record is a
  registration from April 2025, so no one has gone 5 years without activity.
- **2 years for email-only contacts: 0 people.** Summit HQ holds no one known only from an email list; everyone in it
  is a registrant, speaker, sponsor, prospect, Board or Team member, or a hotel or Champion contact.

The first people the 5-year rule could reach are 2025 registrants, from spring 2030. A clean-up job, when Jonna
approves one, would retire a person by clearing their details from People, the headshot file and the feeds, keeping
the counts.
