# Backlog

The only list of what's planned, done and parked for Mosaic. It lives on the `main` branch and the Backlog thread looks after it.
Sizes: S / M / L. When an item ships, move it to "Shipped" as one line. The detail behind older items is in [studio/BACKLOG-HISTORY.md](studio/BACKLOG-HISTORY.md).

Latest release: **noble.39** (25 Dec 2026 20:07, main 91a38c5). Waiting on Nabil's TV test.

## Waiting on Nabil
1. **Test noble.39 on the TV** (the items under "In noble.39").
2. Fire Stick speed: feedback from his brother.

Done 25 Dec: Mosaic installed and working on Mum's Fire Stick and his brother's Fire Stick.

## In noble.35 (TV test 23-25 Dec)
- **Update bar reachable from Home:** Up from Home's first row, and from the profile icon, goes to Download when the bar is showing (regression from noble.27). S. **PASSED 25 Dec** (Up from Home lands on Download).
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

## In noble.38 (approved 25 Dec 08:32, commit 169faf7; TV test 25 Dec 15:34)
- **From the start: keys dead, and a frozen recording never recovers** (Nabil 25 Dec 08:02). M. All four parts below. **PASSED 25 Dec 15:34**: the remote works after From the start, skipping works, a freeze recovers.
  - Keys, reproduced in the preview test (commit e1215e6, shot 87c): after Hold OK > From the start, Up doesn't open the strip. (The earlier note that the presses reach the full-screen view was wrong.)
  - Cause (strong guess): the menu closes while its button has focus; the Live page's "focus enters here" rule then sends focus to the channel's row in the hidden guide a frame or two after full screen took it. Left/Right/Up move around the invisible guide; Back works because it's handled apart from focus. Live channels aren't affected (OK there doesn't go through the menu).
  - Freeze (confirmed in code): Live's freeze watchdog is off for recordings, so a provider stall stays frozen for good; with the keys dead, the only way out was leaving Live TV. Why the recording stalled at about 3 minutes is unknown.
  - Skipping: can't be tested until the keys work. Live's player also lacks the old player's .ts settings, likely needed to work out a recording's length before it can skip (guess).
  - One fix: (1) full screen keeps focus when entered from the menu; (2) the old player's .ts settings; (3) a watchdog for recordings that reopens at the same point via the addon's /restart route; (4) skips fall back to reopening 1 minute earlier/later when the player can't skip. Prove it with the same preview step before any build.
- **Speed profile covering the Live screen, for the Fire Stick.** Done with hand-written profile rules (no long GitHub run needed). S. Waits on his brother's Fire Stick feedback.
- **Remember the audio track per channel.** S. Not testable yet: no way to pick a track from Live full screen (see Next fix).

## In noble.39 (released 25 Dec 20:07; waiting on TV test)
Whole list approved by Nabil 25 Dec 19:17.
- **Rewind, pause and go back to live on channels that keep recordings** (Nabil 25 Dec 15:34). L, must-have for him. **Design signed off 25 Dec 15:43 (v3 previews).**
  - A scrubber: taps on Left/Right only move the marker; it loads once, about 1 second after the last tap, or at once on OK. Hold Right jumps to LIVE (OK there goes back to live); hold Left jumps to the programme's start. OK pauses. Up still opens the strip, Down still does nothing, Back closes one step at a time.
  - Nabil's changes 25 Dec 15:39: no separate "Back to live" or "Watch from the start" options; Options move into the Up strip as a top row (Up from the categories) with "Audio" (not "Sound track") and Favourite; no subtitles; Hold OK on the full-screen picture does nothing.
  - Nabil 15:41: the strip button is "Favourite" (singular: favourites this channel); with the Audio list open, only the focused row is gold and the Audio pill is frosted.
  - Previews: /mnt/project-files/noble-mosaic-reskin/live-rewind-dec25/v3.png (project files, not in the repo).
  - Confirmed from the addon: its /restart route plays any start time within the channel's archive (provider's tv_archive days), to the whole minute. 2 days for Sky Sports, TNT and UK channels (checked 1 Dec).
  - Likely: his recordings can't be skipped inside the player (each skip reloads), so the scrubber jumps to the whole minute.
  - Guesses: how close to live a recording gets (likely a few minutes behind). Pause on channels with no recordings: short pauses carry on, long ones rejoin live.
- **Audio track picker reachable from Live full screen** (25 Dec). Now the "Audio" item in the strip's top row (above). Today the only way in is the Menu key to the full player, and it's not known whether his Google TV Streamer remote has one. Size comes with the item above.
- **Channel strip: channels further right show no programme or progress bar, and the strip shrinks** (Nabil 25 Dec 15:45). Cause confirmed in code: the guide only loads for rows visible in the Live screen's guide (loadGuideFor runs from that list's scroll); the strip never asks for its own channels, so tiles beyond those rows have no guide (not the EPG). Each tile draws its progress bar only when there's a programme, so the strip loses height. Fix: the strip loads the guide for the tiles it shows, and each tile always keeps the bar's space. S.
- **Opening a profile can overwrite its synced settings and skip its collections** (Nabil, 25 Dec; seen on the Fire TV Stick 4K Plus). M overall, must-have. Reproduced off the TV with the app's real sync code and a fake account; existing profiles are affected too. Cause: a profile picked while the start-up sync is still running never gets its own sync (StartupSyncService drops the follow-up), and 1.5 s after the switch the TV uploads whatever settings it holds (ProfileSettingsSyncService).
  - a. Always run the follow-up sync for the picked profile. S, must-have.
  - b. Don't upload a profile's settings until its own download has succeeded this session; a switch alone doesn't count as a change. S, must-have.
  - c. Retry when the settings or collections download fails (today it counts as done). S, must-have.
  - d. The experience mode screen waits for the download, with a timeout for offline. S, must-have (Mum can't read that screen).
  - e. A collections download that finishes after a switch must not save into the new profile. S, nice-to-have. Seen in code, not reproduced.
  - A draft of a-c fixed all the replayed cases; it is not in the repo. Replay files: /mnt/project-files/profile-sync-fault/ (project files).
- **Copying a profile leaves out home row order, hidden rows and renamed rows** (copyProfileSetup; stored separately in HomeCatalogSettingsSyncService). Confirmed in code. The app can only fix its own copy; the Copy settings button on Nuvio's website isn't ours. Separate from the item above. S-M, nice-to-have.
- **Remove leftover Echo/Nuvio wording** (Nabil added it 25 Dec 19:15). S, nice-to-have.
  - Update message (notif_update_text) says Mosaic. Licenses & Attribution: service lines say Mosaic; add a Mosaic entry with the source link (github.com/GhostOfNoble/mosaic-tv), credit to Nuvio Echo and NuvioTV (must stay) and GPL-3.0. No credit line on About (Nabil, 3 Dec).
  - Help text for seek previews, source switching and Auto quality, plus the avatar pack name and help, no longer say Echo. Built-in rows and player say Mosaic. Privacy Policy row makes clear it's Nuvio's policy. Check translated text files too. Keep "Nuvio" where it means the real Nuvio account or sync.
  - Update check points at mosaic-tv (GITHUB_REPO in app/build.gradle.kts; vega-app appUpdateService.js, its Licenses link and tests).

## Next fix (nothing starts until Nabil says yes)
- Nothing waiting.

**Make Mosaic independent of Nuvio Echo** (Nabil 25 Dec 17:24: Mosaic should stand apart from Echo on GitHub; thread "Make Mosaic independent of Nuvio Echo"). Items 1-4 DONE 25 Dec; in-app wording (item 5) in noble.39. Nothing about leaving Echo waits on Nabil.
1-3. **DONE 25 Dec:** new README (PR 13), repo description and topics, practice detach, and the real detach (Nabil pressed it; checked 18:27: no longer a fork; all 36 releases, branches, build history and pull requests intact; last release run still 38).
4. **DONE 25 Dec:** repo renamed to GhostOfNoble/mosaic-tv (updates and downloads work through both addresses, checked 19:10); Actions secrets all confirmed present. Never create a repo with the old name nuvio-echo-noble.
5. Leftover wording: released in noble.39, waiting on TV test.
6. **DONE:** build number carried on (the release was run 39), so no offset is needed.

## Later
**Mum**
- A simple way into Live TV in Mum mode. Design first. M.

**Look and feel**
- Readability: clearer button hints in Customise (the rest is in noble.35). S, nice-to-have.
- Better profile avatars. M, nice-to-have.

**Live TV**
- Channel number zapping; clean channel names; favourite channels row on Nabil's Home. S each, nice-to-have.
- Live channels in Search. S-M, nice-to-have.
- Wrong guide on some channels (e.g. Sky Sports Arena showing "First Dates", 25 Dec): not the app. The guide shows whatever the addon returns for that stream id (<addon>/guide/<id>), so the provider's guide data is matched to the wrong channel. Checking further means looking at the addon, which needs Nabil's OK.
- Check with Nabil: do the 4K channels (TNT, Sky Sports) still buffer full screen? Last reported 30 Nov.

**Safety**
- One live traffic check of a test build, to confirm the security audit. Costs one run. Needs his laptop. S, nice-to-have.

**From official Nuvio (beta.5 to beta.9, seen 4 to 20 Dec).** Commit references are in the history file, under "From upstream". Already in Mosaic: Home returns focus to the last card in a row. Picks for noble.35 are listed above.
- Details: fewer redraws (beta.9). S-M.
- Left out of the 25 Dec build: next episode keeps the same source (our streams code differs a lot from Nuvio's); Continue Watching ignores old resumes (our code differs by about 700 lines); Details MDBList stutter (only matters when signed in to MDBList). S-M each.
- Add-ons: tidy up leftover scrapers (beta.9). S.
- Design choices: library statuses (beta.7), "in your library" badge (beta.6), Calendar month view and badges (beta.5). M each.
- Newer torrent engine (beta.7); stream cards use the theme's focus ring (beta.9); MDBList keeps progress when paused (beta.8). S each.

**From official Nuvio (beta.10, out 24 Dec, seen 27 Dec).** None copied yet; they wait on Nabil's yes. Only the MKV frame rate one applies to our code unchanged; the rest need fitting by hand.
- Playback that hangs with a full buffer restarts itself at the same spot (de22ff8). We only handle a stuck download today. S.
- The next episode card shows after the credits when a little video follows them (71d9ab8). S.
- The chosen subtitle stays on when the player restarts itself (e0d811f). S.
- No flicker when opening and leaving Details and collection folders (0512fdd, 2b72db2). Check first whether Mosaic flickers. S-M.
- Interlaced video plays at 50/60 Hz when frame rate matching is on, and the MKV frame rate is passed to the decoder (bfed4b4, a70dfb6, 311e6e1). Our Live TV player doesn't use frame rate matching. M.
- Continue Watching: a newer next episode wins over an older half-watched one (eb3a090). Our code there differs a lot. M.
- Removed or replaced add-on scrapers are tidied up and stay off (4c0363e, c3ebc17). Goes with the beta.9 one above. S.
- Needs newer Nuvio code: exact Next Up air times (9093a06), only missing episodes sent when a whole show is marked watched (a8ee766), Trakt list and activity savings (401ed01, c7d91b3), opening and ending chapters matched by name (a71cf5c), launch screen release (89ce086).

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
Details of each build are in the [GitHub Releases](https://github.com/GhostOfNoble/mosaic-tv/releases) and the history file.
- noble.1 to 5: own app next to Nuvio, sign-in and sync, Trakt, own updates, one-click live TV, failover.
- noble.6 to 9: channel zapping, one-click play for films, Mum mode, Top 20 rows, per-profile Live settings.
- noble.10 to 17: TV guide, reminders, Live screen, new Search.
- noble.18 to 22: one page template, Watchlist, Mosaic name and look, Live categories, start from the beginning, Today's Games and My Club.
- noble.23 to 27: frozen-film fix, five colour themes, new Settings, still hero with Continue Watching first.
- noble.28 to 30: Home speed fixed (measured on the TV), two-hit intro sound, sharp channel logos.
- noble.31 to 32: mark watched, update check fix, Customise (hide and move) everywhere.
- noble.33 to 34: five-point star and new intros, gold focus border, remember last profile, Sources button.
