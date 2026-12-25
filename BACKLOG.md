# Backlog

The only list of what's planned, done and parked for Mosaic. It lives on the `main` branch and the Backlog thread looks after it.
Sizes: S / M / L. When an item ships, move it to "Shipped" as one line. The detail behind older items is in [studio/BACKLOG-HISTORY.md](studio/BACKLOG-HISTORY.md).

Latest release: **noble.36** (25 Dec 2026). TV test 25 Dec 08:02: all passed except skipping in a programme started from the beginning (see Next fix).

## Waiting on Nabil
1. **Say yes (or not) to the fix for skipping in From the start** (under "Next fix").

Done 25 Dec: Mosaic installed and working on Mum's Fire Stick and his brother's Fire Stick.

## In noble.35 (TV test 23-25 Dec)
- **Update bar reachable from Home:** Up from Home's first row, and from the profile icon, goes to Download when the bar is showing (regression from noble.27). S. Not seen yet: no update to show (25 Dec). Check when the next release appears.
- **CloudStream extensions turned off** (Nabil confirmed 23 Dec he doesn't use them): extension settings hidden, no extension loaded. See [the security audit](studio/SECURITY-AUDIT-2026-12-08.md). S.
- **Dead source on resume:** when the chosen source fails to start, the next one is tried or the source list opens. S-M. Not tested (hard to reproduce); Nabil 23 Dec 03:59: assume fine for now, watch for it.
- **Full-screen live TV:** no black strip down the right edge, and the profile picture no longer shows over the video (Nabil's photo, 23 Dec). S each. **PASSED on the TV 23 Dec 03:47.**
- **No screensaver while live TV plays** on the Live screen (it already stayed off in the normal player). S. **PASSED 25 Dec.**
- **Live stream reconnects** when it freezes part-way. S-M. Not seen yet: no freeze so far (25 Dec).
- **Back from the player** lands on the Episodes list. **PASSED on the TV 23 Dec 04:01** (from Resume, Continue Watching and the Episodes list).
- **From official Nuvio** (Nabil's yes, 23 Dec): TrueHD crash fixed on the Fire Stick (ceb66b369), steadier seeking (23cca335e), outro times past the end ignored (7154bd05f), bad auto-play filter no longer crashes (b7c9c8b84), profile switch race (c985ced69).
- **Design pieces approved 23 Dec:** readable Settings (bigger descriptions, labels at least 12 sp, shorter Mum mode texts, one-line add-on info); Mosaic letter profile pictures; gold Watchlist bookmark on Home posters; gold stars on big calendar days. **PASSED 25 Dec.**

## In noble.36 (released 25 Dec 04:29; TV test 25 Dec 08:02)
Approved 25 Dec ("make the change" 03:20, "Include them all" 03:21).
- **Live TV redesign:** category pills above the guide, big preview with now-playing panel, real logos in the guide, channel strip in full screen; Up/Down no longer change channel. **PASSED** (logos, channel strip).
- **From the start plays in Live's own player:** Back doesn't reload the stream **PASSED**. Left/Right skip **FAILED** (does nothing; see Next fix).
- **Live channel stops mid-watch:** backup feeds are tried; the message now reads "This channel stopped. OK tries again."
- **Settings > Profiles > Avatars:** Back returns to Profiles. **PASSED.**
- **From official Nuvio:** blocked-stream retry with a fallback user-agent, pause honoured while buffering, skip button stays when animations are off, play without sound when audio copy protection fails.

## Next fix (nothing starts until Nabil says yes)
- **From the start: Left/Right skip doesn't work in Live's own player** (Nabil 25 Dec 08:02). A step back: forward skip worked in the old full player. Diagnosis only, no fix approved.
  - Confirmed in code: the presses reach the full-screen handler (the strip uses the same one and works); with a recording playing, Left/Right call the Live player's seekTo. The old full player reads .ts with a wider timestamp search (1,500 packets vs the default 600), which is how it finds a recording's length, and uses its own network setup; Live's player uses plain defaults. Seeking a .ts needs the length; without it the player treats it as not seekable, and the code doesn't check for that.
  - Guess, not proven: Live's player can't find the recording's length, so the skip is ignored or jumps to the start. TV check: start from the beginning, watch 3+ minutes, press Left. A jump to the start means "not seekable". Does the what's-on banner flash on Left/Right? If so, the presses arrive.
  - Fix options (each needs Nabil's yes; Live TV thread suggests both in one build): (1) give Live's player the old player's .ts settings, S; (2) fallback when the player can't seek: reopen the recording from a later/earlier start via the addon's /restart route; the provider's catch-up only takes whole minutes, so each skip there is 1 minute, S-M.

## Later
**Mum**
- A simple way into Live TV in Mum mode. Design first. M.

**Look and feel**
- Readability: clearer button hints in Customise (the rest is in noble.35). S, nice-to-have.
- Better profile avatars. M, nice-to-have.

**Live TV**
- Speed profile covering the Live screen, for the Fire Stick. S, must-have.
- Channel number zapping; remember the audio track per channel; clean channel names; favourite channels row on Nabil's Home. S each, nice-to-have.
- Live channels in Search. S-M, nice-to-have.
- Wrong guide on some channels (e.g. Sky Sports Arena showing "First Dates", 25 Dec): not the app. The guide shows whatever the addon returns for that stream id (<addon>/guide/<id>), so the provider's guide data is matched to the wrong channel. Checking further means looking at the addon, which needs Nabil's OK.
- Check with Nabil: do the 4K channels (TNT, Sky Sports) still buffer full screen? Last reported 30 Nov.

**Safety**
- One live traffic check of a test build, to confirm the security audit. Costs one run. S, nice-to-have.

**From official Nuvio (beta.5 to beta.9, seen 4 to 20 Dec).** Commit references are in the history file, under "From upstream". Already in Mosaic: Home returns focus to the last card in a row. Picks for noble.35 are listed above.
- Details: fewer redraws (beta.9). S-M.
- Left out of the 25 Dec build: next episode keeps the same source (our streams code differs a lot from Nuvio's); Continue Watching ignores old resumes (our code differs by about 700 lines); Details MDBList stutter (only matters when signed in to MDBList). S-M each.
- Add-ons: tidy up leftover scrapers (beta.9). S.
- Design choices: library statuses (beta.7), "in your library" badge (beta.6), Calendar month view and badges (beta.5). M each.
- Newer torrent engine (beta.7); stream cards use the theme's focus ring (beta.9); MDBList keeps progress when paused (beta.8). S each.

**Waiting on a possible project to move Mosaic onto newer Nuvio code (L, not agreed).** These are written against Nuvio 1.2 code that Mosaic (Echo base) doesn't have (Nabil, 23 Dec):
- Faster start (6c1b2c35a) and the launch animation on its own surface (beta.7, with the beta.8 fallback).
- Profile switching and deleting fixes (8e4072d09, 4b8e1af2f).
- Player redraw savings (9827eb37a, 870cac18d).
- Hide rows whose required options can't be met (432f9ff00).
- Retry 426 errors over HTTP/2 (6a6346ab5).
- Blu-ray probe and non-ASCII headers (9a027ee3f).
- Don't wait on the library premieres check at start (3657efaf5).
- Trakt sync rebuilt on snapshots (beta.6).

**Ideas, not promised**
- Sleep timer (S), PIN on channel groups (M), full sports hub (L), recordings (L), watching up to 4 channels at once (L), phone as a remote (L), smart rows (M), YouTube / Music / Plex (L each). Moving to Nuvio 1.2: see the list above (L).
- Not for us: VPN, Stalker logins, translations.

## Parked
- **Profiles review**: the Fire Stick test it waited on is done (25 Dec), so it can be picked up when Nabil asks. Picks: hold Back in Mum mode opens Settings with the profile icon at the top; Mum sees only Mum-mode profiles, bigger; the launcher icon follows the start-up profile; each profile keeps its own theme. Also: Who's watching in the Mosaic look, Mum mode saved with her profile, and the wrong "no profile switching" text. M. [Proposal](https://claude.ai/artifact/7qRbiPehihht9gpBshSbH5), preview branch `claude/project-thread-lfb05u`.
- ClearKey streams (beta.5): no use for them.
- Add-on delete crash fix (beta.5): not needed; our add-on screen doesn't have the part that crashes.
- Outside this app: Favourites tile and a photo for Mum's profile.
- Mosaic opening when Mum's Fire Stick turns on: Nabil doesn't want it (25 Dec). Dropped.
- "Letter" tile in the profile picture grid: Nabil likes the letter picture as it is (25 Dec). Dropped.

## Shipped
Details of each build are in the [GitHub Releases](https://github.com/GhostOfNoble/nuvio-echo-noble/releases) and the history file.
- noble.1 to 5: own app next to Nuvio, sign-in and sync, Trakt, own updates, one-click live TV, failover.
- noble.6 to 9: channel zapping, one-click play for films, Mum mode, Top 20 rows, per-profile Live settings.
- noble.10 to 17: TV guide, reminders, Live screen, new Search.
- noble.18 to 22: one page template, Watchlist, Mosaic name and look, Live categories, start from the beginning, Today's Games and My Club.
- noble.23 to 27: frozen-film fix, five colour themes, new Settings, still hero with Continue Watching first.
- noble.28 to 30: Home speed fixed (measured on the TV), two-hit intro sound, sharp channel logos.
- noble.31 to 32: mark watched, update check fix, Customise (hide and move) everywhere.
- noble.33 to 34: five-point star and new intros, gold focus border, remember last profile, Sources button.
