# Backlog

The only list of what's planned, done and parked for Mosaic. It lives on the `main` branch and the Backlog thread looks after it.
Sizes: S / M / L. When an item ships, move it to "Shipped" as one line. The detail behind older items is in [studio/BACKLOG-HISTORY.md](studio/BACKLOG-HISTORY.md).

Latest release: **noble.35** (23 Dec 2026). TV test 23-25 Dec: everything tested passed; two items not seen yet (see below).

## Waiting on Nabil
1. Nothing right now. The next build is approved and in progress (see "In progress"); he'll see real-code screenshots of the Live TV redesign before it builds.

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

## In progress (approved 25 Dec: "make the change" 03:20, "Include them all" 03:21; one build)
Live TV thread, branch `claude/project-thread-gtdqfg` (based on main). It will say if any item proves too big and is left out.
- **Live TV full-screen controls** (Nabil decided 25 Dec, option A "channel strip"; make the change 25 Dec 03:20). Replaces the earlier "Down opens the list in a restarted programme" idea. M-L overall.
  - Strip closed: Up opens the strip; Down does nothing; Up/Down no longer change channel; Left/Right skip back/forward in a programme restarted from the beginning (nothing in normal live); Back returns to the Live TV screen with the same stream still playing (no reload).
  - Strip open: opens on the channels. Left/Right move between channels, OK switches, Up goes to the category row (Left/Right pick a category), Down returns to the channels, Down from the channels does nothing, Back closes the strip. No button-hint row.
  - Code facts: today Live's zoomed full screen (LiveScreen.kt LiveFullScreen) zaps on Up/Down; PlayerScreen's live branch zaps on Up/Down and opens the old list (LiveChannelOverlay) on Left. The reload fix (Next fix, "Back from Live's full player reloads") is to keep live and restarted programmes in Live's own zoomed player with the strip.
  - Unknown: whether Live's player can seek inside a restarted (timeshift) stream. Check before restart moves out of PlayerScreen.
  - Design concepts SIGNED OFF by Nabil 25 Dec 03:20 ("perfect"): live-tv-screen-r2.png and A-channel-strip-r3.png in /mnt/project-files/noble-mosaic-reskin/live-overlay-dec25/ (project files, not in the repo).
  - Live screen redesign (same sign-off): categories become a pill row above the guide (left column gone); preview ~880 dp wide with the now-playing panel beside it; real logos in the guide; hint "Hold OK Options". Both screens: frosted white for the selected pill and logo tiles; gold only on the focused row or tile; progress bars and now line white.
  - Nabil must see screenshots rendered from the real code before the build.
- **Live channel stops mid-watch and won't restart** (Nabil 23 Dec 04:08, full screen on the Live screen): "This channel didn't start. OK tries it full screen"; OK shows a spinner, then the same message. Code facts: the message shows straight away on a player error, or after the freeze watchdog's 3 same-link reconnects (8 s each). OK calls LiveViewModel.previewChannel > resolve(), which asks the addon again and always takes the FIRST stream, so backup feeds are never tried on the Live screen. The text is the preview-failed string, even mid-watch. Fix: on failure or after the reconnects, try the channel's other streams before giving up; when it was already playing, say "the channel stopped, OK tries again". Provider or app cause not known yet; adb logcat "NobleLive" lines would show whether the watchdog fired. Also cover the hard-error case (provider cuts the stream): reconnect to the same link first, then try the backup feeds, and only then show the corrected message. S-M, must-have.
- **Settings > Profiles > Avatars, then Back goes to Home instead of Profiles** (Nabil 23 Dec 04:02; reproduced again 25 Dec). Older bug, not new in noble.35 (ProfileSettingsContent and AvatarSettingsContent unchanged since 1 Dec). Cause NOT confirmed; guess: focus falls to the sidebar when the Profiles row disappears, and the sidebar's Back goes Home. Confirm with adb logcat. Fix: request focus inside Avatars when it opens, and make its Back go to Profiles. S.
- **Back from Live's full player reloads the stream** (Nabil 25 Dec). Cause found in code: Live has two full screens. Zoom (OK on the channel already in the preview) enlarges the same player, and Back shrinks it with no reload. Full player (Menu key, or OK on a channel not in the preview) opens PlayerScreen: LiveViewModel.onWatch sets the preview to Idle, and on Back LiveScreen.onReturn calls startPreview, so the stream tunes in again. The channel-list overlay (LiveChannelOverlay.kt) only exists in the full player. Fix direction: keep live channels in Live's own zoomed full screen with the new channel list, so the player is never handed over (covered by the Branding thread's redesign). M.
- **From official Nuvio:** retry blocked streams (403/428), pause honoured while buffering (beta.5); next episode keeps the same source, skip button stays when animations are off (beta.7); picture without sound when audio copy protection fails (beta.6); Continue Watching ignores old resumes, add-on delete crash, Details MDBList stutter (beta.5).

## Next fix (nothing starts until Nabil says yes)
- Nothing waiting.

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
