# Backlog

The only list of what's planned, done and parked for Mosaic. It lives on the `main` branch and the Backlog thread looks after it.
Sizes: S / M / L. When an item ships, move it to "Shipped" as one line. The detail behind older items is in [studio/BACKLOG-HISTORY.md](studio/BACKLOG-HISTORY.md).

Latest build: **noble.34** (5 Dec 2026).

## Waiting on Nabil
1. **Test noble.34 on the TV:** the app reopens straight into the last profile; in Mum mode, Up from the top of Home opens Who's watching; "Sources" shows under Resume; the faint 8-point pattern is back behind pages and on the banner.
2. **Say yes to the next build** (the items under "Next fix").
3. **Do you use any CloudStream extensions?** (Settings, extension repositories.) If not, the second next fix can go in.
4. **Install Mosaic on Mum's Fire Stick.** The profiles work and opening at power-on wait for this.

## Next fix (nothing starts until Nabil says yes)
- **Update bar can't be reached from Home with the remote.** It came back when noble.27 removed the hero's buttons. Up from Home's first row, and from the profile icon, should go to Download when the bar is showing. S, must-have.
- **Turn off CloudStream extensions**, so no outside code can run inside the app. Hide the extension repository settings and never load an extension. See [the security audit](studio/SECURITY-AUDIT-2026-12-08.md). S, must-have, if Nabil doesn't use them.
- **A dead source on resume hangs.** noble.34 added the Sources item; still to do: when the chosen source fails to start, try the next one or open the source list. Cause of the hang not confirmed. S-M.

## Later
**Mum**
- A simple way into Live TV in Mum mode. Design first. M.
- Opening Mosaic when the Fire Stick turns on: the switch exists; needs testing on her stick. S.

**Look and feel**
- Readability: bigger Settings descriptions and badges, shorter descriptions, tidier Add-ons lines, clearer button hints in Customise (5 small items). S each, nice-to-have.
- Better profile avatars. M, nice-to-have.

**Live TV**
- Skipping back and forward inside a programme restarted from the beginning. M.
- Reconnect when a live stream freezes part-way (check what failover covers now). S-M, must-have.
- Speed profile covering the Live screen, for the Fire Stick. S, must-have.
- Channel number zapping; remember the audio track per channel; clean channel names; favourite channels row on Nabil's Home. S each, nice-to-have.
- Live channels in Search. S-M, nice-to-have.
- Check with Nabil: do the 4K channels (TNT, Sky Sports) still buffer full screen? Last reported 30 Nov.

**Safety**
- One live traffic check of a test build, to confirm the security audit. Costs one run. S, nice-to-have.

**From official Nuvio (beta.5 to beta.9, seen 4 to 20 Dec).** Commit references are in the history file, under "From upstream".
- Player: no TrueHD crash on 32-bit boxes like the Fire Stick; no crash from odd link headers or a bad auto-play filter (beta.6). S.
- Player: retry blocked streams (403/428 in beta.5, 426 in beta.7); fewer stalls when seeking (beta.7); pause honoured while buffering (beta.5). S-M.
- Player: skip button stays when animations are off; next episode keeps the same source (beta.7); ignore outro times past the end; offer picture without sound when audio copy protection fails (beta.6). S to S-M.
- Player redraws less while subtitles show (beta.9). S.
- Continue Watching: ignore old resumes (beta.5). S.
- Home: focus returns to the last card; hide rows that can't load; faster start (beta.9); don't wait on the library check (beta.6). S each.
- Details: back from the player lands on the episode; fewer redraws (beta.9); MDBList stutter (beta.5). S to S-M.
- Add-ons: crash when deleting one (beta.5); tidy up leftover scrapers (beta.9). S.
- Profiles: fixes for switching and deleting (beta.6, beta.7). S to M.
- Trakt sync rebuilt, faster start (beta.6). M.
- Launch animation on its own thread (beta.7), with the older-device fallback (beta.8). M. Compare with our intro first.
- Design choices: library statuses (beta.7), "in your library" badge (beta.6), Calendar month view and badges (beta.5). M each.
- Newer torrent engine (beta.7); stream cards use the theme's focus ring (beta.9); MDBList keeps progress when paused (beta.8). S each.

**Ideas, not promised**
- Sleep timer (S), PIN on channel groups (M), full sports hub (L), recordings (L), watching up to 4 channels at once (L), phone as a remote (L), smart rows (M), YouTube / Music / Plex (L each), moving to Nuvio 1.2 (L).
- Not for us: VPN, Stalker logins, translations.

## Parked
- **Profiles review**, until the Fire Stick test. Picks: hold Back in Mum mode opens Settings with the profile icon at the top; Mum sees only Mum-mode profiles, bigger; the launcher icon follows the start-up profile; each profile keeps its own theme. Also: Who's watching in the Mosaic look, Mum mode saved with her profile, and the wrong "no profile switching" text. M. [Proposal](https://claude.ai/artifact/7qRbiPehihht9gpBshSbH5), preview branch `claude/project-thread-lfb05u`.
- ClearKey streams (beta.5): no use for them.
- Outside this app: Favourites tile and a photo for Mum's profile.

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
