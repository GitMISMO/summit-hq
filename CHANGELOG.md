# Summit HQ Change Log

One line per change people would notice, newest first. Before October 27, 2026 changes were uploaded without descriptions; the page has been in use since September 26, 2026.

## 2026-12-29

- People: when a speaker's email went to an address that is not the email on their card now, their card says so, with Open the Speaker Email to send it to the right address and It Reached Them to clear the note; a speaker still waiting on a bio or headshot also shows it as their next step. Nothing sends by itself (Jonna: Sandro Barchitta's went to an address a browser had filled in, Angel Hernandez's to his old company).
- MyMISMO's attendee list now says whether each registered person is coming in person, virtually or both, for the attendee card (Amy's request, approved by Jonna).

## 2026-12-27

- Help brought up to date (weekly Map Check): the event app is no longer named as where the schedule, sessions or bullets go, or as Vanessa's job; registrations also arrive every hour during Summit week; and Jonna, not Perry, runs the save relay.

## 2026-12-15

- People: a file emailed in by a speaker goes on as their bio by itself only when it names them; anything else waits on their row as "A new bio" to look at (Jonna: a draft credit-denial notice and a blank Form W-9 had been read in as bios and reached the website agenda; both were taken off, and Rob Chrane's company corrected to Down Payment Resource).
- Updates go live in about 10 minutes instead of about 30: GitHub now runs Summit HQ's checks in 8 parts side by side, and every part must still pass before anything publishes (Jonna).
- People: the Add as a New Speaker, New Prospect and MISMO Team add boxes no longer let the browser or a password manager fill them, the Email box takes only an email address, and nothing is added while it holds something else (Amy: the browser had filled the boxes with team names and added Bernardo Jordan as a speaker).

## 2026-12-12

- The page opens faster: the Help text (120 KB) is now its own file, help.html, loaded the first time Help is opened. Nothing in Help changed (CN-494, summit-speed).

## 2026-12-11

- General Sessions and Workshop: a person on a segment can now be marked Sponsor Intro, as well as Speaker, Moderator, Panelist or Host (Amy).
- People › Downloads no longer has the TrackPod Scanner Sheet, and its template is gone: MISMO no longer uses TrackPod. MyMISMO's Session Check-In keeps the same sessions and codes (Jonna).

## 2026-12-10

- Registrant Lists: reading Member 360 for the MISMO Member column now gives up after 20 seconds a try and says so in plain words instead of waiting forever; the parts are read together (CN-462).
- Dec 11, 2026 — Registrant Lists: the MISMO Member column now matches companies Aptify spells differently from Member 360 (Fannie Mae (Residential), Freddie Mac (Residential), ICE, VantageScore, Atlantic Bay, GBC Funding, TReX, Innovis show Member), using a short list of name matches, and the Aptify company ID when the report gives one (CN-463, Vanessa).
- Dec 11, 2026 — Registrant Lists: the MISMO Member column fills in again. The page kept redrawing itself while it read Member 360, so the read never finished and the column stayed blank (Vanessa). When the page redraws the list during the read, the column now still fills in once the read ends.
- Registration › Registrant Lists: a MISMO Member column (Member, Non-Member, or Staff for MBA/MISMO) after Category, a filter beside the Categories filter, and the column in Download Excel. It comes from Member 360's organizations list (paid through today or later); companies it can't match are listed under the table (CN-454, Vanessa).
- A tab opened before the newest Summit HQ went live now saves nothing and shows a red bar, "Summit HQ was updated. Refresh the page to keep saving." Each publish stamps its build into the page and into build.json; the page checks it on opening, every 5 minutes, when the tab comes back into view and before saving (Jonna; on Dec 10 a tab opened before the Dec 9 update rewrote the website agenda without the Workshop header).
- The website agenda: writing a General Sessions or Workshop block now keeps any field already in it that the page doesn't set itself, so a field added later can't be wiped by a page that doesn't know about it (Jonna).

## 2026-12-09

- General Sessions and Workshop: a Header on the Website (title and sponsors, with the part's Starts and Should End By as its hours) so the website shows the workshop's name, hours and sponsors once above its sessions (CN-441).
- General Sessions and Workshop: a segment can have more than one sponsor (Sponsored by, then + Add another sponsor; × takes one off). The running order, printout and hover text name them all; the website agenda, MISMO Media's graphics feed and the event app list get every sponsor in a new sponsors list, and sponsor stays the first so nothing that reads one name breaks (Amy).
- Registration: the money tiles show Budget again instead of Forecast, and the figure is now the Board-approved budget from MISMO Money's FY Statement of Activities for the Summit's month (Winter 2027: registration $94,153, sponsorships $147,417, together $241,569), not the forecast (Jonna).
- Registration: every Weekly Report tile now shows last year's final number (the compared Summit's Post report) with how much of it this year has reached, e.g. Registration Revenue: Last year's final: $87,751 · 71% (Brian).

## 2026-12-06

- System Health › Storage now measures each shared file in bytes as stored and warns from 70% of the save relay's 1 MB limit for one file (716,800 bytes), and the Summit HQ Health Report checks every saved file the same way every 3 hours, naming any over the line for the Failure Watcher. Big files are now split into 700 KB parts so no part sits over the line (CN-277).
- System Health and Help now say to tell Jonna, not Perry, when saving or storage needs the save relay looked at (Jonna runs the relay since Dec 2, 2026).
- Summit HQ and its four public forms now carry a page safety list (Content-Security-Policy): code can load only from Summit HQ itself, and records can be sent only to the save relay (the forms: only to their Power Automate flows), so a script slipped in from outside can't run or send anything away. A check fails if a page loses it (CN-228, summit-csp).
- DATA-INVENTORY.md lists the personal data Summit HQ holds, where, what counts as activity, how long it is kept, and how many people MISMO's retention rule would clear now (none). No data was changed (CN-228, summit-inventory).
- MyMISMO attendee list: a MISMO staff member registered under their @mba.org address now has the same registration numbers on their @mismo.org address too (and the other way round), so their name tag scans and their test badge shows the number whichever address they sign in with.

## 2026-12-05

- Help now says the event app files (Speakers, Sessions and Sponsors File, Speaker Headshots) and the On the Event App ticks are no longer used: MISMO is going with MyMISMO, not the shared MBA event app (CN-186). The buttons and ticks stay until Jonna says to take them out.
- Health alerts now go to the Failure Watcher, which emails Jonna only when she needs to approve something (CN-180). The Summit HQ Health Report job in GitHub runs the Daily Health Check's checks every 3 hours and writes them to summit-hq-data `data/health-report.json`; System Health in the page is unchanged, and no email to anyone else changes.

## 2026-12-04

- Registration: the Registration Revenue, Sponsorships and Revenue + Sponsorship tiles show MISMO Money's forecast for the Summit, small, with how far along each is (Jonathan). Sponsorships counts this Summit's own forecast plus its third of the series, the same way the tile counts a series deal.

## 2026-12-03

- Registration: each registrant is marked First Summit when the daily Aptify email shows no earlier Summit registration for them (in person or virtual, back to Spring 2025, matched by email). A First Summit button beside the category shows only them, each carries a First Summit tag, and Download Excel has a First Summit column (Kelly).
- People › Board of Directors: + Add a Board Member, for someone joining who is not in Leadership HQ yet (CN-164: the eight incoming members waiting on the Board's Dec 16 vote). They stay on through every refresh from Leadership HQ, show "Joining" with the date, and Leadership HQ's record takes over once it lists them.

## 2026-12-02

- Schedule: each day's set-up now has its own seats box, so a room can hold a different number from day to day (La Salle A: 180 in rounds on Monday, 50 in a Double U on Wednesday and Thursday). The number counts for that day and set-up only, and the capacity checks, Hotel Specs, the resume and At a Glance all use it. Clear it to go back to the hotel chart.

## 2026-12-01

- The Trunk's Inventory now works both ways with MISMO Media (CN-141). Bernie starts it here with + Add an Item and how many he has of each; either side can record Added, Taken Out or Count Is, Bernie still records Packed, Given Out and Returned for a summit, and Amy's changes in MISMO Media show here (marked in MISMO Media) as his show there. Both sides add up both records the same way, so the numbers match
- The Trunk: Inventory (CN-138). One overall count of MISMO merch, the same one Amy sees in MISMO Media: each item with In Storage, In the Trunk, On Hand and Reorder when low. Bernie records Packed, Given Out and Returned for an item and a summit, and MISMO Media takes each into its counts. Items are added and counted in MISMO Media. Both feeds are on System Health
- General Sessions and Workshop: a Final mark on each segment (Amy). Ticked, the segment's title, time and speakers (headshot, name, title, company) go to MISMO Media for its LinkedIn graphic, and any later change follows; a missing headshot shows on the mark

## 2026-11-30

- Background problems now show on System Health instead of pop-ups (CN-120, approved by Jonna Nov 30, 2026). The red bar across the top of the page (for example "Speaker Reminders Flow: 1 follow-up was due and not sent ... may be off or failing") is gone, and so are the Member 360 and Sponsorship Portal read problems in the Champion Codes and Registration Desk notes and the "new changes, not copied yet" warning on the left-menu portal stamp. Each is now a Problem or Warning line on System Health with what is wrong, since when and what fixes it; the portal copy is a Warning once changes have waited an hour. Only Jonna sees the System Health dot; everyone can still open it. Save messages stay, worded calmly, and no longer name the save relay or GitHub.

## 2026-11-29

- Saves wait out GitHub's hourly limit instead of failing (CN-117, approved by Jonna Nov 29, 2026). Every MISMO app saves through one save relay with one GitHub allowance an hour, and on Nov 23 it ran out. Summit HQ now reads far less: the busy files on the page in front of you (Run of Show, Schedule, Resume, People) every 2 minutes (3 when idle), everything else every 15 minutes (System Health, speaker form answers and follow-ups, the Desk's sponsor list), nothing while the tab is hidden, and one catch-up read when you come back. If GitHub's limit is hit anyway, Summit HQ stops asking for 5 minutes (or until GitHub says it resets), keeps your change on the page with a quiet line saying it will save shortly, and saves it then; nothing is taken back. Others now see your changes within about 2 minutes (reloading shows them at once). Help and System Health say so.

## 2026-11-28

- No more MyMISMO page (CN-097, approved by Jonna Nov 28, 2026): the MyMISMO menu item, its red report count and the Open Reports tile are gone (attendee reports are on MISMO Media's MyMISMO page, CN-061). The Summit Wi-Fi (network, password, sponsor, note, per summit) is now its own Summit Wi-Fi section on the Resume (not printed), saved and published exactly as before. Each Summit's Registration Link is now on Registration (Next Summit Registration Link card), and the next summit still goes out as `upcoming`. Announce Next Summit, Announce At and Take Back are gone (they move to MISMO Media, CN-098); any announcement already stored is carried as it is until MyMISMO reads it from MISMO Media (CN-099). Nothing stored was deleted.

## 2026-11-27

- Champions Lounge on the website agenda (CN-069): with Show on the Website Agenda on, the week now also carries the Champions Lounge as `lounges` (title, the room it's in on the Schedule, the days it's held, a short description, no times), so MyMISMO can show it at the top of each day it's open instead of keeping its own copy. Moving it on the Schedule changes the room on its own; taking the week off takes it off. Help section 13 and the Schedule's Help say so.
- Lunches and coffee breaks on the website agenda (CN-067): with Show on the Website Agenda on, the week now also carries Lunch (on your own, 12:00 to 1:30, with the General Sessions lunch's description) and the Morning Break (10:20 to 10:40) and Afternoon Break (2:50 to 3:10) on Monday, Wednesday and Thursday, each break with its Hotel Specs menu, so the website, MyMISMO and the Resume work from one list. Tuesday's come from the General Sessions running order at its times (with General Sessions when ticked On Website, otherwise with the week, never both). Help says so
- MyMISMO meal menus (CN-066): the menu pasted into a meal or break in Hotel Specs (the one that prints on the Resume's CATERING) now goes out with the public website agenda, so MyMISMO shows it on the session: the breakfasts, receptions and Newcomer Orientation lunch on the week's grid, and each General Sessions Break ticked On Website (morning or afternoon break menu by time). One item a line; placeholders such as "menu to be confirmed", prices, headcounts and contacts are left out, and nothing goes until a real menu is entered. Help sections on Hotel Specs and MyMISMO say so
- MyMISMO alerts and slides moved to MISMO Media (CN-065): the MyMISMO page no longer has Send an Alert, Send to Phones, Alerts Sent or Presentation Slides (Add Slides), and Summit HQ no longer writes data/feed-mymismo-slides.json (the relay reads MISMO Media's now, CN-064). The page keeps Attendee Reports, the Summit Wi-Fi and the Next Summit. Anything sent or stored before is kept in Summit HQ's data and the Backup file. Help section 13 says so
- MyMISMO Session Check-In: each session in the check-in feed now carries `facilitator`, the facilitator's name as the Schedule shows it ('' for TBD, Staff or none), so MyMISMO's facilitators can scan name tags at their own workgroups with their sessions listed first (CN-058). Help section 13 says so
- MyMISMO Session Check-In: Summit HQ now publishes the sessions on the TrackPod Scanner Sheet (same names, rooms, times, codes like AICOP2027 and descriptions) to a private feed for MyMISMO's staff check-in at session doors, rewritten whenever the Schedule changes; upcoming Summits only (CN-056). Help section 13 says so
- MyMISMO attendee list: each registered person now carries their Aptify registration number(s) for the Summit (reg: in person first, then virtual; cancelled left out), the barcode on their name tag, so MyMISMO can scan name tags for sponsors' leads and staff conversations (CN-055). Speakers and MISMO Team with no registration have none. Onsite registrations come in with each morning's registration report; Help section 13 says so

## 2026-11-26

- Masthead matches the other MISMO tools (CN-053): the navy bar is 68px tall with the logo box, divider and name set exactly as Certification Management's, so the MISMO logo sits in the same spot in every tool; the left menu, sticky bars and jumps to a section line up under it on a wide screen and a phone; the old December hat is gone (the shared one from resources.mismo.org now does it)
- MyMISMO page: Next Summit box (CN-047). A Registration Link for each Summit and, on the current Summit, Announce Next Summit with an optional Announce At backup time; the next Summit (the first after the current one with a link) is published with the website agenda as upcoming {id, name, city, venue, dates, first, last, register, announced, announceAt} for MyMISMO's Next Summit card. Nothing goes out until a link is entered; Take Back and Undo; Help section 13 explains it

## 2026-11-25

- MyMISMO page: Summit Wi-Fi box (CN-044). Network name, password, sponsor (as named in the Sponsorship Portal, e.g. Factual Data) and an optional note for each Summit; once a network is entered it is published with the website agenda (summits.<id>.wifi) for MyMISMO's Summit Wi-Fi card. Nothing goes out until the network is entered; Undo takes a change back; Help section 13 explains it
- Help is a Back stop: open Help, and the browser's Back returns to the page you were on (Forward goes to Help again) (CN-033)
- MyMISMO page: Attendee Reports (CN-040). Reports attendees send from MyMISMO about someone are listed for the summit (who it is about, who sent it, reason, note, when), with Close and a note of what was done, Reopen, an Open Reports figure and a count on the MyMISMO menu button. Shows only once the relay answers for reports; Jonna only for now; Help sections 13 and 18 explain it
- MyMISMO (new page in the left menu): send an alert to attendees' phones for the Summit (title, message, optionally the session it's about, with a phone preview; only Jonna can send, and Send shows once MyMISMO alerts are switched on), see how many phones it reached and the list of alerts sent; and add each session's presentation slides (PDF or PowerPoint), which only attendees signed in to MyMISMO can download (CN-037); Help sections 4, 13 and 18 explain it
- Website agenda: each General Sessions and Workshop speaker on a segment marked On Website now carries their bio (plain text, no email addresses), so MyMISMO can show View Bio (CN-036); a bio added or changed on People reaches the website on its own; Help section on General Sessions says so
- MyMISMO sign-in: Summit HQ now keeps the attendee list MyMISMO checks sign-ins against (everyone registered for each upcoming Summit, the speakers and the MISMO Team), refreshed in GitHub whenever registrations change and every day (CN-035); Help section 13 explains it
- System Health: New Speakers to Register no longer flags speakers added mid-morning; it now goes by the flow's real run time (5:43 AM Mountain each weekday), not 11:00
- The browser's Back button now goes to the last page you were on, and closes an open panel or drawer first (Forward works too); the pilot for every MISMO system (shared /assets/back.js)
- Browser tab icon now matches mismo.org (the shared icon at resources.mismo.org/assets/favicon-48x48.png, on Summit HQ and its speaker, travel, Board and Champion forms) (CN-030)

## 2026-11-24

- People: a plain frame around a headshot is cut off as it comes in (dropped on, form or email), and round headshots keep the face in view; the four already framed (Rhoshunda Kelly, Cindy Patterson, Michael Jackman, Rishi Godse) were fixed
- General Sessions and Workshop: drag a speaker from one segment onto another to move them (hold Ctrl or Option to keep them on both)

## 2026-11-23

- Schedule: a standing item's own Starts and Ends (Time of Day on its card) now reach the hotel's resume and the website agenda, not just the card. Winter 2027's Workshop is set to 1:30 to 5:00 PM (CN-012), so the website agenda shows 5:00
- Schedule: clearing a Starts or Ends box to retype it no longer counts as a change until you leave the box, and the resume doesn't ask while a time is being typed (retyping the Workshop's 5:00 had asked to put 4:30 on the resume)
- General Sessions and Workshop: bullets in a description — pasting from an email keeps them, a Bullets button adds or removes them, and a line started with a dash becomes one; a description change now reaches the website agenda as soon as it saves

## 2026-11-22

- Board of Directors: Elections HQ is now called Leadership HQ in the Board card, its panels and Help (it reads the same Board list; lists saved earlier show as Leadership HQ)

## 2026-11-21

- Board of Directors: Send a Friendly Nudge to board members asked who have not answered (preview, test, send twice)
- Champion Codes: a failed read no longer counts as an empty list (on Nov 19 Winter's 81 sent codes were replaced by a fresh list; restored from the Nov 18 copy); a list is only started after reading it again from the server
- Speaker follow-ups: one whose day has already gone is no longer added when a speaker is put back on a summit (System Health kept flagging it), and one for someone no longer speaking is dropped

## 2026-11-20

- Website agenda: every session goes as confirmed (no tentative tags)
- Schedule: the Board of Directors meeting is always confirmed and goes on every new summit by itself, Wednesday 9:00 to 12:00, invite only (room still the team's to change)
- Registration: Download Excel on Registrant Lists saves the list as it shows (search, format, category and order)
- Registration: the Aptify registration report comes every day at 6 AM Eastern instead of Fridays; each day's report fills this week's row on Week-by-Week History (Saturday to Friday, Friday's stands), and System Health flags it after two days without one

## 2026-11-19

- Registration Desk: Paid Another Way on a Pending Payment sponsor, for an MBA ACH payment or a credit memo that never reaches MISMO Money; the portal marks it Paid and sends the Payment Made email
- Registration Desk: Bernie's one page for every registration task (sponsor invoices, codes and payment chases from the Sponsorship Portal, Champion codes, speakers, the Board, the MISMO Team and guests), with The Trunk one click away; Bernie opening Summit HQ lands on it; only Bernie, Jonna, Amy and Kelly can open it
- Champion Codes: codes are entered and sent only on the Registration Desk; Registration shows the list read-only; Bernie's emails link to the Desk
- Sponsor code email from the Desk (as Kelly, copied to Bernie), in Test until Jonna switches it Live

## 2026-11-18

- MISMO Team: MBA and Speakers sections; Ros's rooming list is split into MISMO Team, MBA and Speakers; Bernie's email drops the hotel-rooms line, and speakers don't start checked for him
- Website agenda: a change now reaches mismo.org's Summit agenda in about five minutes; summit-hq-data starts the website's Summit Agenda Feed job each time the agenda changes (Website Agenda Kick) instead of waiting for its timer
- People: Contact Person and Contact Email on a speaker (an assistant, manager or marketing contact), copied on every speaker email
- People: adding someone who is already on the list (same email, or same first and last name) uses their record instead of making a second one, from People, prospects, General Sessions and the Workshop
- Trunk: MISMO Merch list (Amy's items with color and cost each); Bernie fills in how many, and each line and the list show the total cost
- MISMO Team: Bernie's email is registration only (names and emails, no dates); a separate MISMO Team Rooming List goes to Ros once everyone's dates are in, and again if dates change
- Schedule: Show on the Website Agenda publishes the whole week (every public session, all four days) for the website's agenda page, one summit at a time
- People: Downloads › TrackPod Scanner Sheet fills TrackPod's name tag scanner Excel (their template, kept as it is) from the Schedule: the event, and every scanned session with its times, room, code and description

## 2026-11-17

- Board of Directors: Elections HQ notes that end a term early (Exiting Board, an approved replacement) take the member off; Take Off This Summit's Board List on a member's panel
- Board of Directors: the list now comes from Elections HQ (whoever's term covers the summit), keeping emails, answers and registrations; a missing email is typed on the person's panel
- People: Comp Codes (Full Lists) shows every sponsor and Champion code by company, with who has registered with each; search a company, person or code; a person's panel shows their company's codes and the code they used

## 2026-11-16

- Undo: General Sessions, the Workshop and Champion Codes changes can now be undone (Undo was greyed out there)
- Champion Codes: a code email will not send with no code, or to an address with a code in it or that is not an email address; the row flags the address to check

## 2026-11-13

- General Sessions and the Workshop: each segment has its own On Website tick, so Amy can put segments on the website's agenda as they are ready (Mark All for the Website Agenda does them all)

## 2026-11-09

- Registration report: SummitHQ_Registration now carries each registration's campaign code, so Champion Codes counts codes used (in person and virtual) from the Friday email
- Help: Champion Codes written into each person's part (Jonna, Kelly, Bernie), Where Everything Lives, How the Systems Connect, When Something Goes Wrong, Limits and Who Does What; Vanessa's part brought up to date (registration loads itself, no logo requests)
- Champion Codes: a Champion's Marketing contact in Member 360 gets the code email too, with the Primary and Alternate
- Champion Codes: a Champion stays on For Bernie until Confirm & Send (or Already Sent), not just until a code is typed in
- Registration: Weekly List to Sponsors and Champion Codes buttons at the top go straight to those cards
- People: Download under the headshot on anyone's panel (a JPG named for them), and Downloads › Speaker Headshots (every speaker's in one zip), for the event app
- Registration: Champion Codes. Champions come from Member 360; Bernie gets the list the Monday after each summit and a note for every new Champion or level change; each code he confirms sends the Champion a branded code email as Kelly; Champions ask for virtual registrations on a form (champion.html) that emails Bernie; his virtual code goes back to them; the weekly Aptify email marks codes used. Test mode (to Jonna) until Live is switched on. Winter 2027's codes came in from the Smartsheet

## 2026-11-08

- Registration: Weekly List to Sponsors card. Kelly edits the sponsor email's wording with a preview and a test to herself, and every Friday sent is recorded (who got it, the email itself, the list) instead of copying Jonna and Kelly. System Health watches that each Friday went
- Registration list to sponsors: Jonna and Kelly are copied on each sponsor's email
- Registration list to sponsors: Fridays at noon Eastern from week 7 through the Friday before the Summit (was Mondays), and live for sponsors (was test mode)
- Registration loads itself every Friday: the SummitHQ_Registration report is emailed from Aptify at 6 AM Eastern, the Summit HQ - Registration Weekly Pull flow saves it, and Summit HQ takes it in; System Health shows when it last came. A week already loaded or typed by hand is left as it was
- Schedule: facilitator choices come from the MMS's facilitator list instead of the Initiative Hub's

## 2026-11-07

- Speaker steps: Registered now comes before On the Event App
- The first speaker step is now called Placed on a Session (it was Added to the Agenda)
- Sponsors: an On the Event App step for Vanessa, and a Sponsors File under Downloads
- Next Step: a speaker whose bio and headshot are in, or whose speaker email went, is no longer shown as needing to be asked for them
- General Sessions and the Workshop: Show on the Website Agenda writes the running order and speakers for the website to read
- Sponsors go on the agenda automatically; no Mark on the Agenda step
- Change log and how-it-works guide (DEVELOPING.md) added to the repository
- Added to the agenda ticks itself once a speaker is on a session; the agenda stays Jonna's
- Putting a speaker on a session is Amy's step
- The new People page is the People page; the old one is gone
- Merging: the latest invitation wins, and a real email replaces a non-email
- New People page: speaker faces open on the right, pages instead of one long scroll, merge the same person
- New People page keeps the dark band on top; Chase email and Only What's Outstanding taken off
- New People page: a Master List of Speakers box
- The new People page, behind Try the New People Page: one list of everyone, each person in the right-hand panel, Hotel Nights

## 2026-11-06

- Summit HQ goes live only after its checks pass
- Help: the Summit HQ Daily Health Check flow
- Security: a bio file sent in from outside can no longer run inside Summit HQ; email previews locked down
- Run the Summit HQ checks after every upload
- System Health: watches saving, storage and the email flows, catches every error into a team log; package.json for the checks
- Help: Vanessa no longer gets the sponsor logo request
- Every summit kept on its own: session details per summit, Past Summits record of the Run of Show, Board roster per summit, sponsors matched by date, full backup, trunk save fix
- Each summit's speaker email starts from the last summit's saved wording, dates moved
- Rooms by night: say rooms, show who is in them
- MISMO Team: no room question, everyone with dates gets a room
- MISMO Team: travel dates only, preview before sending, check boxes for Bernie, auto guest rooms on the Resume
- Board card: check boxes on each row for Notify Bernie
- Notify Bernie: pick the board members to send him
- Board ask: meeting day and time from the Schedule; add Alexandra Brinton and Michael Briggs
- Board: ask In Person or Virtual by email, answers mark the Board card

## 2026-11-05

- Saves merge into the newest copy instead of overwriting teammates' changes
- Emailed speaker files: note photos that could not be read
- Speakers who email their bio and headshot: map for the inbox flow, apply emailed files
- Speaker email: Save button that sticks, per-speaker saved email, unsaved-changes prompt

## 2026-11-04

- Speaker email button: use the Member 360 email button
- Smaller email button with room around it; drop Welcome back
- Returning speakers asked only for an update; turn off the speaker email per speaker
- Speakers can drop in a bio file; review, copy and use it on People
- Bio file reader for the speaker form and People
- Speaker email sends itself once a speaker is in a session; Send a Test to Me
- Speaker emails and follow-ups go out from Amy
- Lender list: try again if Member 360 was not ready
- Lender marks: an exact non-lender match in Member 360 wins over a similar bank name

## 2026-11-03

- Warmer weekly follow-up wording
- Speaker emails: choose who, weekly follow-ups with on/off, Amy and Jonna copied, bio button, speaker breakfast
- Speaker email reads the link and rate the way the Resume holds them
- Speaker email links and bio/headshot form, bulk send and reminders, Master List search, edit prospects, Workshop page

## 2026-11-02

- Sponsor list feed: add In-Person or Virtual per person

## 2026-11-01

- Hold in Place: the week as columns of session tiles
- Record rails: edit right in the Overview boxes
- Record rails: calmer, laid out like the CMS company panel
- Fix blank pages: close the Run of Show holder div
- Record rails: MMS-style wide panels for tasks, agenda items and sessions
- Schedule: Fixed set pieces read their rooms from the grid, no hotel typed in
- Planning Meeting: drag any task to any week via a pop-up week strip
- Run of Show: Planning Meeting board, full-width calendar, notes row, Add A Summit button
- Resume: side-panel boxes use the page's type, no typewriter font

## 2026-10-31

- Help: the lib folder and load safety
- Check for changes only on the page in front of you (14 to 3 checks a minute)
- Lighter page: Word export and PDF reader load only when used (4.2 MB to 1.6 MB)
- Load safety: nothing saves before its own data has loaded (Resume, People, Registration, General Sessions, floor plans, email queues)
- Fix: Schedule and Trunk never save before their data has loaded
- Schedule: Enlarge button opens the week full screen
- Hotel Specs: Ready lines take you to their spot on the page
- Hotel Specs: one Ready ring and a bar for each measure
- Meeting Notes: sticky notes grow to show all their text
- Save or discard: closing a panel or task with unsaved changes asks first
- Trunk: tasks on the road open their detail over the page
- Hotel Specs: per-meal window (sponsor, headcount, paste the menu); set-up notes can be marked done; Resume functions collapse again
- Hotel Specs: Contract, Floor Plan & Capacities at the top opposite the title
- Help: Bernie's speakers come from the morning list; old per-speaker flow and SharePoint list retired
- Hotel Specs: rail tiles keep their own height on smaller screens
- Hotel Specs live rail (headcounts, questions, set-up notes); lunch only for Newcomer; Help person-by-person guides
- Trunk review flow, packing list PDF; Hotel Specs rail; Resume section cards and editor width
- Hotel Specs: The Hotel at a Glance - readiness rings, day picker, meals timeline, room map
- Trunk: Pack the Trunk - drag or tap each line into an illustrated trunk
- Run of Show: Hotel Specs, People and Trunk cards off (they are in the menu)
- Schedule: scaled week leaves room for its scrollbar
- Schedule: the week scales to fit small screens instead of scrolling
- Resume function editor: live page as it prints, section cards with icons, one-tap usual lines, no typewriter font
- Pages: titles back on People, Hotel Specs, Trunk; Trunk band; fix People toolbar
- Menu in three groups; People, Hotel Specs, Trunk as pages; speaker wall; Lineup; grid find and fit
- Panel headers: readable line under the title, close button on navy
- Plus-up: cards lead with their number, navy panel headers with where a task stands
- Plus-up: cards lift and light up, grid sessions as soft tiles, Resume page fixes
- Resume plus-up: the page on the desk, readiness and Fill Next
- Save on the right-hand panels where there is something to type
- Travel email: the Member 360 button
- Help: the countdown, the Road to the Summit and The Day
- Plus-up: full-width bands in one row, People band, readable pickers
- Plus-up: navy figure bands on Schedule, General Sessions, Resume, Hotel Specs; The Day ribbon
- Run of Show plus-up: live countdown, plan ring, the Road to the Summit
- People: Confirmed Speakers; travel form reads its address from travel-endpoint.txt
- People: MISMO Team at the Summit card, travel form, dates to the Resume; staff off Bernie's speaker list
- People: speakers added go on a morning list for Bernie to register
- People: Speaker Email — one button, editable template, branded, graphic attached

## 2026-10-30

- Registration: Title column in the registrant lists, typed titles kept and sent to sponsors

## 2026-10-29

- Plain wording in place of Claude in on-page messages
- People: Speaker Prospects beside On This Summit
- Speaker Prospects; People sessions reach General Sessions; Sponsored by on segments
- Floor plan: several pages and PDFs, with Add pages
- Help: New Summit Sponsor email to Rosalyn
- Registration: carry job title through to the sponsors' weekly list
- Board card: in person or virtual, a tally, and the in-person count drives the Board meeting headcount
- Board email: send the list as a whole table so the card keeps its shape

## 2026-10-28

- Help: Board Members to Register email
- People: speakers only, Master List of Speakers, simple sponsor card, Board card with Notify Bernie
- Confirmed counts only workgroups a chair survey went out for
- Chair Survey: All Good confirms the placement; lock icon replaces can't move
- General Sessions: sponsors and board out of Presenters; GS and Registration headers match at every window size
- Registration and General Sessions headers match the other tabs; week stands out; Help updated
- Feeds for the Monday task email and the sponsor registration list
- Help tab: how Summit HQ works, at the foot of the left menu
- On This Summit: Speakers grouped above Sponsors
- Jenny Moss removed from the default staff rooming and VIP lists
- No pill shapes: square-cornered buttons, tags and chips across Summit HQ
- General Sessions: wider start and end time boxes
- New General Sessions tab: Tuesday running order, drag-in presenters, lender highlighting
- Event app step now belongs to Vanessa Rios (Dillon removed)

## 2026-10-27

- Portal sponsors: an Added to the Agenda button, no registration step
- Sponsors register with portal comp codes, not through Bernie
- Portal stamp shows the last check and how many changes it found
- Portal copy always wins over the old Sept 30 sponsors document
- Hotel Specs read the portal's day; General Sessions room at top; Link hours fill their box; portal stamp

## 2026-09-29

- Dark mode in Deep Circuit, and the teal specs colour now Pixel Stream

## 2026-09-28

- Facilitator pickers use the shared list, with walk-ons
- Top bar: the shared account bubble, as in the Sponsorship Portal
- Use the shared sign-in and refusal screens; restore the no-flash check
- Sign-in card: fixed navy button, no subtext, two stray closing tags removed
- Decide whether anyone is signed in before the page paints

## 2026-09-26

- Summit HQ moved from Claude to resources.mismo.org/summit-hq/, with the shared sign-in and the save relay
