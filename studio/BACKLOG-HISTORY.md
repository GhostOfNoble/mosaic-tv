# Backlog history (29 Nov to 20 Dec 2026)

The full old backlog, kept word for word when BACKLOG.md was tidied on 23 Dec 2026. Nothing here is current: BACKLOG.md is the only live list. "NEXT FIX" and "waits on" below were true when written.

---

# Backlog

The single list of what's planned, done and parked for this fork (Nabil's Nuvio TV app, based on Nuvio Echo).
Sizes: S / M / L. Priority: must-have / nice-to-have.

## Done
- **Test build** (v1.1.0-beta.6-noble.1, 29 Nov 2026): own app ID `com.noble.nuviotv`, signed release workflow, GitHub Release. Build time 19 min.

## Findings and fixes so far (29 Nov 2026)
- **Nuvio account sign-in does not work** (TV shows "QR unavailable" / "An unexpected error occurred"), as expected with no Supabase values in the build. Nabil prefers (b): build with Nuvio's own account server (`https://api.nuvio.tv`) and its publishable key, kept in Actions secrets. Nuvio's self-host repo publishes both and calls the key "public client configuration, not a secret". Maintainers have given no yes/no on forks using it (issues #4717, #4728 were closed by a bot). Free test done (29 Nov): "Connect to custom server" with `https://api.nuvio.tv` works but only offers email/password, because the server's discovery document doesn't advertise QR (TV) login and custom mode sends QR to api.nuvio.tv/tv-login. Building with the values (official mode) turns QR on and uses nuvio.tv/tv-login, like the normal app. **Done in build 2 (QR sign-in and sync confirmed on TV):** workflow writes the official server address and the NUVIO_SUPABASE_ANON_KEY secret into local.properties. Fallback: (a) JSON import per profile.
- **arm64-v8a APK "not compatible" on the Google TV Streamer.** Use universal or armeabi-v7a (32-bit) on the Streamer and Fire Stick. Consider making the release notes say so.

- **Trakt-list collections show "Trakt list not found or not public"** (29 Nov). Cause: build has no Trakt client ID (`TRAKT_CLIENT_ID` blank), so every Trakt call fails. TMDB key is also blank. **Fixed in build 3:** workflow reads secret `TRAKT_CLIENT_ID` (+ optional `TMDB_API_KEY`).
- **Fixed in build 3.** **Update banner offers "1.2.0-beta.4"** = official NuvioTV (release build checks NuvioMedia/NuvioTV). Must not be installed from our app. **Building (29 Nov):** update check now reads GhostOfNoble/nuvio-echo-noble releases, and each build's version is `1.1.0-beta.6-noble.<run>` so it can tell what's newer. (Batch 1 item 4 mostly done by this.)

- **Hero shows a zoomed-in portrait poster instead of a landscape picture** (29 Nov, e.g. "Mehmed: Fetihler Sultanı"). Cause: when an item has no landscape backdrop, the hero falls back to the poster (`NewLookHome.kt` ~line 1586: `preview.backdrop ?: details?.backdrop ?: item.imageUrl`). Fix: (a) Nabil adds a free TMDB key as secret `TMDB_API_KEY` (slot already in the workflow) so the app can look up backdrops; (b) code: hero never uses a portrait poster, asks TMDB for a full-resolution landscape backdrop, and skips the item if there is none. M, must-have.
- **Turkish metadata (AIOMetadata)** moved to its own thread (outside this app).

## Batch 1.1 / Phase 1 (go given 29 Nov 17:40, building as noble.5)
1. **Live TV still needs too many clicks.** Path tested: IPTV collection > Live Football > Today > Barcelona game > details > source list (IPTV Live / IPTV Live HLS Backup) > pick > intro logo > playback. Wanted: press the game/channel and it plays the first source (IPTV Live). Likely cause: event items don't use the `xtl:` id / `tv` type the build checks, and playback still shows the source list when the profile's auto-play is Manual. Fix: treat anything from the IPTV addons (`com.nabil.iptv`, `com.nabil.iptv.mum`) as live, skip details, and always auto-play the first source for live. M, must-have.
2. **Intro logo ("nuvio echo") before playback.** Show it only when starting a movie or show for the first time. Never on Continue Watching / resume, never on live TV. Rebrand: replace the "Nuvio Echo" wordmark with just the Chrome N from our logo (no "noble" text). Keep the same animation and the same sound. S–M, must-have.
3. **Hero: IPTV items still show a zoomed-in portrait tile** (everything else now looks right). IPTV items have no TMDB match, so the hero uses the addon's portrait artwork. **Decided (29 Nov): IPTV items never appear in the hero.** Filter out anything from the IPTV addons. S, must-have.
4. **Continue Watching: no live TV.** Live channels and games from the IPTV addons are never saved to Continue Watching (in the app or on the Google TV row). S, must-have.
5. **Left menu: no clicking.** Moving focus onto a menu section opens it straight away, the way genres already switch as you scroll. Clicking is only for playing something. S–M, must-have.
6. **Auto failover** (from the NuvioPlusIPTV review): if the live stream fails, switch to the HLS backup by itself. S–M, must-have.

How it was built: live = anything from the IPTV addons (found at runtime from their declared id prefixes; no URLs in code), plus `xtl:` ids. Intro: no word, the Chrome N lands and the zoom runs through Ns; plays only when the title has no saved progress, never live, never for in-player switches or next episode. Menu: resting 0.35 s on a left-menu section opens it and focus stays in the menu.

## Batch 1 (agreed 29 Nov, building as noble.4)
1. Fix trust-all TLS everywhere; addon-link installs ask first. S, must-have.
2. Live channels play straight away, skipping the details page. M, must-have.
3. Hero uses full-resolution landscape backdrops, never a zoomed poster (needs `TMDB_API_KEY` secret). M, must-have.
4. App name **Noble** and own icon (an "N" mark; preview shown in dark mode before building). Wordmark in a font close to Nuvio's style, not Nuvio's logo itself. S, nice-to-have.
5. Press Back twice at the home screen to exit the app ("Press back again to exit"). S, must-have.
6. Publish only armeabi-v7a + universal APKs, also under fixed names for Downloader. S, nice-to-have.
- Done already: self-update from GhostOfNoble releases (build 3).

## IPTV ideas from NuvioPlusIPTV (homelessbrian, GPL-3.0, reviewed 29 Nov — not started)
Their app reads M3U/Xtream directly; ours gets IPTV through the Cloudflare addon, so some features need adapting. GPL lets us reuse their code with credit.
- Auto failover: moved into Batch 1.1.
- Live overlay while watching: Up/Down or CH+/CH- zap, Left opens the channel list, last-channel button, start app straight into the last channel. M, must-have (replaces the parked channel up/down idea).
- Adaptive live buffer (20 s cushion, fewer stalls). S, nice-to-have.
- Backup channels button: list other copies of the same channel to switch to. M, nice-to-have.
- TV guide (EPG grid, TiviMate style). Needs guide data from the addon or XMLTV. L, nice-to-have.
- Sports hub: today's games matched to your channels, reminders, auto-switch at kick-off. L, nice-to-have.
- Multiview (up to 4 channels). L, nice-to-have (heavy for the Fire Stick).
- Not for us: built-in VPN, Stalker logins, recordings/catch-up (depends on provider).

## noble.9 (go given 29 Nov 19:59)
- **Live TV settings leak between profiles.** Turning on "Start in last channel" on Mum's profile turned it on for Nabil too, and he was dropped into her channel. Fix: keep start-in-last-channel, the last/previous channel and the live cushion per profile (like simple mode already is). Open on boot stays per TV, since it's about the device. S, must-have.
- **Favourites row** on Mum's Home, on/off in Settings > Noble (off by default); hold OK on a channel on her Home to add/remove. **Most watched row** from channels she stays on for a minute or more (on by default). Photo on the tile: later, needs her photo. M.
- **Play timer** (Settings > Noble > Speed check): after Play, a note with total time split into sources / link / picture, for the speed pass. S.
- Google TV row dropped (Nabil uses the Projectivy launcher).

## Plan from 30 Nov 02:10 (team review; plan doc: https://claude.ai/artifact/MPKwq4ntiGDkZSJ3nYkct1)
Four builds, each only after Nabil's go (4 > the usual 3, needs his OK):
1. **Fixes**: the seven items in "Next build" below. All S / S-M.
2. **Live, part 1**: menu (Home, Search, Live, Calendar, Library, Settings; Genres removed), Search "Browse by genre" tiles opening the full Genres screen, Live screen (groups on the left, channel list, playing preview after ~0.7 s rest, now/next), remote paths ("Left or Back steps out one level"), loading / no-guide / empty states, Live screenshots in the layout check, GPL credit to NuvioPlusIPTV (homelessbrian). Gate: mock-up signed off (add the missing state screens first).
3. **Live, part 2**: guide grid (2 h, now line, move through time), reminders in the grid, Fire Stick speed tuning (guide fetched only for visible channels, max 4 requests at once, 10 min cache; targets: open < 1 s, preview picture < 2 s). Gate: part 1 passes on the TV.
4. **Polish**: fixes from testing parts 1-2; optional Mum's Live screen (big tiles, no grid, 24/20 sp). Gate: part 2 passes on the TV.
Later, nice-to-have: addon route returning many channels' guide at once (needs Nabil's OK, touches the worker), multiview, phone remote, Mum's photo on Favourites, Fire Stick menu lag.
Open questions for Nabil: preview with sound (suggest yes); Live opens on last channel playing (suggest yes); Mum's Live screen (decide after using his).

## From noble.25 speed test (3 Dec 13:43) - next batch (noble.26)
Built-in speed test on the Streamer: Scroll Home 100% janky (p50 88.5 ms/frame, about 11 fps; key response avg 150 ms); Open Home 2.23 s, 62% janky; Genres 64% janky. Addon catalogs: My IPTV 2.67 s (others under 0.7 s). Source search: Penguplay failed after 30 s (dead addon, his account, don't touch); CNCVerse 5.2 s. Search fast.
- Home jank: cause not confirmed. First fix on branch noble-26-batch: the Mosaic zellige lattice (hundreds of stroked stars) is drawn once into a bitmap, and the page wash sits in its own layer. Needs a re-run of the speed test to confirm. If still janky, check glass/blur and poster effects next. (M)
- Dropped (3 Dec): the 30 s wait is only the speed test's own limit. In the app, auto-play takes the first source (0.34 s in the test), so a slow addon doesn't hold up playback.
- noble.26 re-test (3 Dec 22:57): no change (Scroll Home p50 97 ms, 98.8% janky; Open Home "Kept animating"). The lattice wasn't the cause. Asked Nabil to compare with stock Nuvio Echo's speed test, or to profile from his computer.
- Mum mode: Who's watching icon still unreachable on the TV in noble.25/26 (Up and Left do nothing). Cause not found; the preview test only covers Home's side. Fallback on branch: if the icon hasn't taken focus 6 frames after Up/Left, Who's watching opens straight away. (S)
- Menu and avatar (Nabil 3 Dec 23:14, design thread; waiting on make the change; all S): 1 profile stays top-left above the menu; 2 real avatar inside a Mosaic gold ring; 3 gold focus ring on the avatar when focused; 4 menu lens gets a thin gold border (~1.5 dp); 5 while moving in the menu only the focused icon is gold, and the current page shows a small gold dot instead of staying gold.
- (a)-(c) DONE 3 Dec 23:30 on her addon/collection (Live thread). Mum mode content (Nabil 3 Dec 23:17). Not app code: addon/collection art, needs Nabil's OK before changing Mum's addon or collection setup (Live thread): (a) country cards English name only, no Arabic, flag centred; (b) Shahid its own section, out of MBC; (c) beIN uses the plain beIN logo, not "beIN Series 1". Design thread: (d) channel list page inside a group (e.g. MBC) wastes space with a big grey left panel showing only the channel name; concepts to come. Backlog: (e) a simple way into Live TV for Mum mode, concept later once she's used to it.
- Intro sound cuts off abruptly instead of fading (Nabil 3 Dec 23:20). PlaybackIntro.kt fades only over SOUND_FADE_MS = 300 ms at the end of the picture, then stops on detach. Fade length to agree with him; he says it matters less as the sound is being replaced. (S)
- Backlog: two-hit intro sting, Nabil picked G1 (corrected 4 Dec 01:20; he'd said V1 at 23:53): short high D4, then 0.15 s later a longer ringing D3 (octave below), bright oud, no boom. File /mnt/project-files/mosaic-sound/two-hit/twohit-g1.wav (generator twohit4.py, function g1, plus its helpers in mosaic-sound/ and for-build/); hits at 0.10 and 0.25 s in the file. Re-timing as mocked on the sound page: launch Portal hit 1 on the play-button pop at 1600 ms, hit 2 as MOSAIC appears at 1750 ms (sound delay 1500 ms), no fly-out, whole picture fades to black 2700-3700 ms, total 3.8 s. Night Portal (2.4 s): hits on the play pop ~1106 ms and the glint ~1264 ms (delay 1006 ms), then fade to black from ~1.45 s, no iris or gold spark. Goes with the abrupt-fade fix. No build until make the change. (M)
- noble.27 speed test (4 Dec 00:33): Open Home settles in 1.52 s (the moving hero caused "Kept animating", now fixed); Scroll Home still slow, p50 134.6 ms, 97.2% janky. Cause unknown; waiting on stock-Echo comparison or profiling via his computer.
- DONE in noble.27: Home redesign for speed (Nabil, 3 Dec 22:58): drop the moving hero carousel and the trailer layer; Continue Watching is the first row; the hero shows the focused CW item's episode still (landscape poster fallback); never live TV. Design thread mocks it up; build after make the change. (M)

## From noble.24 re-test (3 Dec 01:36) - next batch (noble.25)
Passed: Night Portal plays; Who's watching Back goes straight back; only the exit message has an unthemed icon.
Build thread:
- Intro sounds outlast the animations: launch sound audible to ~6.9 s vs 4.2 s Portal; Night sound to ~5.8 s vs 2.4 s Night Portal (reverb tails). Decision asked: fade the sound out with the picture, or lengthen the intros. (S)
- Gold spinner shows on every launch (not only after a theme change). Cause not confirmed. (S)
- About: remove "Support Nuvio" and the "built on Nuvio Echo / Nuvio" credit line; keep the version only. Credits stay in the repo (GPL notices in repo files). (S)
- Who's watching avatar only shows on Home (upstream Echo rule in NewLookScaffold: showMenu && onHome). Show it on every menu section. (S)
- Mum mode: the avatar is visible on her Home but can't be reached with the remote. (S)
Design thread:
- Menu focus circle slides between icons and feels laggy; make section changes instant and snappy. (S-M)
Live thread (IPTV) - causes found 3 Dec 01:40, waiting on make the change (item 1 also needs addon OK):
  Causes: Mum's logos = regression, FolderDetailScreen draws every live addon item as a match text tile (LiveMatch.of only checks isLive). Emojis = folders' coverEmoji in the Nuvio collection. Square by title = folder cover cropped (FolderTitle). Crests = ESPN 500px but drawn small (34 dp panel, addon tiles).
  Launch spinner (build thread): it's Home loading after the profile pick (timer in noble.22: catalogs 1.7 s + rows 4.5 s), not new.
- My Club / Today: club crests and competition badges are low resolution (tiles and inside the collection). Use the largest image available. (S)
- Inside Today's Games / My Club, the square image by the page title is a crop of the portrait tile; use the Man United crest and a football for Today instead. (S)
- No emojis in titles: IPTV Series and Movies rows show a TV/film emoji. (S)
- Mum's profile: channel logos missing inside MBC, Rotana, Morocco etc. (tiles at the top fine; Turkish series fine). (S-M)

## From noble.24 test (2 Dec 08:17) - next batch (noble.25)
Passed: Settings fine; Live TV as before.
- Changing theme closes/restarts the app. Cause: turning off the launcher entry the app was opened through. Fix on branch: the theme changes at once, and the icon swaps when the app leaves the screen (shows on next launch). Intros can wait for a restart (Nabil OK). (S) DONE on branch.
- Gold spinner back on first launch. Cause unknown; asked Nabil whether it happens on a normal launch or only after a theme change. (S)
- Some icons in the app don't follow the theme (design thread). (S) First one found: the "Press back again to exit" message is an Android system Toast (MainActivity handleExitApp), which shows the app-level icon (Majorelle). Fix: replace it with an in-app themed pill drawn in Compose (theme mark, gold, Jost). Small, nice-to-have. Nabil will list any other unthemed icons when he's home.
- Settings scroll bar thumb size jumps (grows/shrinks) while scrolling (design thread). (S)
- Competition badges on the IPTV match tiles look pixelated (LiveMatch.kt CompetitionBadge, 48-52 dp draws the addon's logo link as-is). Probably a small image from the addon; unconfirmed. Check one logo link the addon returns (read-only, never save or commit it). If it's a small ESPN link, ask ESPN for the large version, either in the addon (needs Nabil's OK) or by rewriting the link in the app. (S)
- Backlog: Profiles (doc https://claude.ai/artifact/7qRbiPehihht9gpBshSbH5, shots /mnt/project-files/noble-profiles/, preview branch claude/project-thread-lfb05u). Nabil's picks: hold Back in Mum mode opens Settings with the profile icon at the top; Mum's Who's watching shows only Mum-mode profiles, bigger; launcher icon follows the start-up profile; themes managed only by each profile. Also: Who's watching in Mosaic (still shows Nuvio Echo logo and a purple wash), fix Mum mode toggle text ('no profile switching'). After his Fire Stick review: Mum mode saved with the profile so it reaches her stick. Nice: quicker switch, Mosaic avatars. (M)
- Later: Mum mode and other profiles keep their own theme (themes are per profile; the launcher icon is one for the whole TV). Plan how Mum's profile gets updated and moving in/out of Mum mode. (M)

## From noble.23 test (2 Dec 00:54) - next batch (noble.24)
Passed: films/shows play with the Night Portal and Play/Pause works; no gold spinner going Home; Calendar fine; Live hold-OK restart, favourites and Events & PPV order work (don't break these).
Build thread (branch noble-24-batch):
- Who's watching from the avatar now opens as an overlay over the current screen; Back or the same profile just closes it (no reload, no spinner). A different profile still rebuilds. (M) DONE on branch, needs TV test.
- Settings: Right from the rail goes to the top row of the section. (S) DONE on branch.
- Settings scroll bar: the thumb only reaches the bottom when the list really can't scroll further. (S) DONE on branch.
- Home on return: the spinner is hidden and the already-loaded rows show. Not yet checked whether rows refetch in the background (Nabil asked). (S) to verify.
Design thread (spec, then built here):
- Appearance = one Theme card with 5 Mosaic tiles that drive colours, launcher icon, banner, wordmark and the Portal/Night Portal colours. Remove the rest (Launcher Artwork, Dynamic, Look and feel, fonts). Cause: there was no AppTheme picker, so "Fez" only changed the icon. (M)
- Settings layout zones: no rail dividers, fixed value column, fixed scroll-bar gutter, group titles only when a page has 2+ groups; fix "Live TV" written 3 times. (M)
- Add-ons themed and inside the pane. (S)
- Content & Discovery highlights tidied. (S)

## From noble.22 test (1 Dec 20:27) - next batch (noble.23)
OK: banner fixed (he cleared the Google TV cache); Watchlist fine; Calendar looks crisp; Search clean; IPTV tile list preloads.
URGENT
- FIXED on noble-22-batch (7th commit after 4e2ff98): films/shows (IPTV and TorBox) froze on a still, no Night Portal, Play did nothing. Cause: the Night Portal was started from the screen after the hold had already paused the first play, so it never came and the hold paused every later Play.
Look
- Settings, Live and Search are still lighter than Watchlist and Calendar: use the Watchlist/Calendar dark Majorelle everywhere.
- Menu: the focus circle shows the icon white, and gold only for a moment as you leave. The focused icon should be gold.
- Themes: colour options that fit the Mosaic brand (keep the font). Proposal needed.
Home
- OK on the Home icon (back to top) should keep focus on the Home icon, not jump to Watch Now.
- Back to Home from any section shows the gold spinner and redraws every time. Keep Home in memory.
- Avatar > Who's watching: Back exits the app with no prompt. Back should return to Home; the picker should show who's signed in (Nabil).
- The "new episode today" pop-up at start can't be acted on: replace with a badge on the Calendar icon, and the card in Calendar.
Settings
- Scroll arrows overlap text: use a scroll bar.
- Left list dividers inconsistent (black lines under Content & Discovery and Layout, none between Layout and Appearance).
- Freeze each section's title and description; only the rows scroll (Accessibility, Advanced scroll away today; Integrations is right).
- At least 3 fonts on the page: one font, the brand's, consistent.
- Content & Discovery > Exclusions: grey, unclear; add a one-line explanation under it like "AI named highlights" (the tooltip is at the far right).
Calendar
- Month view: Left from the top jumps to random days (4 Dec, 30 Nov); Left should go to the menu.
- List view: today's date lights up white, which looks like focus on the date. Drop that highlight (the Today section is enough); Left goes to the menu.
Startup
- Timer on his TV: Start 13.7 s = Portal 5.9 s (4.2 s animation + ~1.7 s app opening), Who's watching 1.6 s (his pick), catalogs 1.7 s, rows 4.5 s (rows settling, not the cap), draw 0.0 s. Biggest avoidable: the 4.5 s waiting for Home rows to settle.
Design (Mosaic design thread; code on claude/project-thread-35slfl: 034d938 themes, 25b108f fonts, 5140383 Marrakech removed)
- Colour themes in Settings > Appearance, in this order: Majorelle (default, blue), Night (black), Casablanca (green), Chefchaouen (sky blue), Fez (burgundy, as in the Fez hat). Marrakech rejected. Code: claude/project-thread-35slfl up to 5d6b56c (merged with noble-22-batch 00aa85f).
- The launcher icon, TV banner and in-app wordmark follow the chosen Mosaic theme: 5 Mosaic activity-alias slots switched automatically on theme change (Echo's launcher/AppIconManager.kt + ThemeBranding.kt); assets via /mnt/project-files/noble-mosaic-reskin/recolor_icons.py. Test on TV: an alias swap may move or drop the app in Projectivy favourites.
- Type (confirmed by Nabil 1 Dec 23:35): under any Mosaic theme, page and section titles in Marcellus, everything else in Jost (new AppFont.JOST, res/font/jost_variable.ttf, OFL, credited in FONTS.md). Replaces Inter.
Live TV and IPTV (Live TV thread)
- MERGED into noble-22-batch (Live branch f439273), Nabil said build all 8: hold-OK menu waits for a fresh OK; Back from full screen lands on the preview; small live dot instead of the LIVE badge; competition/league picker (All + each) on match lists; Football category hidden, Events & PPV last; Recent = last 10 per profile; live tiles refresh every 5 min. Tile art and competition logos ship in addon 1.13.0 (Live thread deploys).
- Hold OK menu: letting go of OK picks "From the start" straight away. Letting go must leave the menu open to choose.
- IPTV tiles: drop the overlay title (the card already says it); position and font like Movies/Series/Sports channels tiles (at the bottom). Rename Man United tile "My Club"; the card shows the next match; opening it lists all fixtures.
- Champions League badge missing (Man United v Leipzig). Check Europa League too.
- Today's Games card: show "Live now" when any match is live (Coventry v Ipswich was live, not shown).
- Today's Games: include all top 5 leagues (PL, La Liga, Ligue 1, Serie A, Bundesliga), with a league picker on top like Discover's (All + each league).
- Preview: the big LIVE badge is too much.
- Back from full screen should land on the preview (it landed on the top of the list, so OK opened another channel).
- Categories: remove Football; Recent keeps the last 10 channels (persisted); Events & PPV to the bottom; later: hide UK TV channels he never watches.

## From noble.21 test (1 Dec 11:42) - next batch (noble.22)
OK: sharper hero pictures; Night Portal plays at its own length.
Look
- DONE (noble-22-batch): Settings' deep Majorelle background with the faint zellige pattern on every page.
- DONE: Live TV and Genres use a lighter Majorelle: use the same dark one as Settings.
IPTV collection (Live TV thread owns the code and addon) - DONE in noble.22: fixed app-drawn match tiles with short club names and competition badges, crests in the panel, panel filled on first open, CompetitionTheme colours. Tile art and competition logos come from addon 1.12.0 (Live thread deploys).
- Today and Man United tiles have no image: give them a picture/icon. Rename "Man United" to "Manchester United" (two lines OK) and "Today" to "Today's Games".
- First open of a tile: the big panel on the left is empty until you leave and come back.
- Panel: competition logo (Premier League, FA Cup, Champions League, Carabao Cup, internationals...), for Today too.
- Match tiles: pitch background themed in the competition's colours; the panel branded to match.
Live TV
- DONE in noble.22: OK always plays live; hold OK opens From the start and Favourites; rewind mark and "Hold OK" hint on restartable programmes. (Was: the "Watch live / From the start" card on every channel breaks one-click watching.) Find another way into catch-up (e.g. hold OK, like favourites). Research first.
Playback
- DONE (armed on open, plays on the player's first play): Night Portal should play once the stream is starting, not before the loading screen ("loading, buffering, starting stream"), so it feels part of the show.
Startup
- Long wait from app start, through picking the profile, to Home. Find out what's happening and whether it's needed.
  - By design Home stays behind the splash until every catalog and Continue Watching are in (5 s limit), then until its rows stop moving (4.5 s limit). Up to ~9.5 s after the pick, plus the 4.2 s Portal. Which part is slow on his TV is not known yet: StartupTimer (play timer on) will show it.
Later
- The Mosaic jingle (sound thread) should also play at app launch. (noble.22: the R4 oud sting, res/raw/mosaic_sting.m4a, is the Night Portal sound; the launch Portal is still silent.)

## From noble.20 test (1 Dec 10:45) - goes in noble.21 with the Mosaic reskin
- OK: icon, banner, Portal intro; Night Portal plays on first play; CW hero top no longer cut, hero fades on other rows; search icon and pills; Mum mode one group; Watchlist without genres.
- Red loading spinner after the Portal logo at launch: make it on-brand.
- Night Portal: should be as long as it needs to be; remove the intro length setting.
- Home hero pictures now look low resolution: improve.
- Live: new categories not showing (still the old rows: Premier League, La Liga... "UK live football: no channels in this group"; no UK TV, Sports channels). Find out why.
- Regression: Back from anywhere inside a section jumps straight to the Home menu icon. Expected: one level at a time (breadcrumbs), then the section icon, then Home.

## Next: Mosaic reskin (Nabil's "go", 1 Dec 10:06) - branch noble-21-batch
From the "Reskin the app in the Mosaic style" thread. Shots: /mnt/project-files/noble-mosaic-reskin/round3/
- New Mosaic theme: gold focus ring, ink-blue surfaces and glass, Majorelle spotlight backgrounds (no artwork washes, no purple), Marcellus page titles with a gold star marker, gold star on selected rows and the Live category, star loader, faint zellige pattern in Settings, Mum's focus border in gold.
- Mosaic is every profile's theme (Mum's too) until someone picks another in Settings.
- Nabil (09:31): keep the Majorelle blue all the way through; the only gradient is the icon's spotlight; never purple.

## Mosaic rebrand (in the combined batch, 1 Dec)
From the brand thread. Spec: brand sheet https://claude.ai/artifact/DV7DngtrE9BRF27LfT5d1c (source /mnt/project-files/noble-brand/mosaic-brand-final.html).
- Display name Noble becomes "Mosaic". App ID stays com.noble.nuviotv. (small)
- Main colour: Majorelle deep (finalised 1 Dec 02:54; replaces Chefchaouen blue).
- Icon tile: Majorelle deep with a soft glow from the top left (radial centred ~30%/20%: #2C50B4, #16307F at 50%, #0A1640), a very faint zellige line pattern, the gold line star (two squares locked into an 8-point star) and the white play button. No monochrome or gold-star-only variants (rejected). (small)
- TV banner: same Majorelle deep background, "MOSAIC" in Marcellus carved capitals. (small)
- App launch intro "Portal": Majorelle deep radial background (#20409A to #0A1640); the gold line draws two squares that lock into the star, the play button pops, MOSAIC fades in below the star (Marcellus), then the star opens to black. (medium)
- First-play intro "Night Portal": on black, the star draws, fills Majorelle deep (#2C50B4, #16307F, #0A1640) and shows the play button, then closes like an iris to a gold spark and goes to black. (medium)
- Rule: every intro ends on pure black.

## Live TV categories + restart + IPTV match tiles (merged into the combined batch, 1 Dec)
From the "Redesign Live TV categories and guide" thread. Doc: https://claude.ai/artifact/RrnQkmpvYTHENot4fjKpbR
- Live categories redesign: 10 categories, provider groups as headings.
- "Watch live / From the start" restart card (2-day archive on Sky Sports, TNT, BBC/ITV/C4/C5, Sky Cinema).
- IPTV match tiles (Today, Man United) with kick-off, stadium and live score; OK sets a reminder.
- Addon worker 1.11.0 deployed with his OK; his Nuvio IPTV collection has Today and Man United folders.
Still open (backlog): hide/reorder categories in Settings; seeking inside a restarted programme.

## From noble.19 test (1 Dec 02:03) - in the combined batch
- Back from any section (Library, Search, Live, Settings...) must land on that section's menu icon. Still goes Home on the TV: fix.
- Continue Watching hero: tops of every title cut. Cause: Home scrolls the page (hero included) up so the row shows whole. Fix: the hero picture moves back down by the scroll, so its top stays at the screen top. Also shows use the episode still (Nabil OK). Text now English: OK.
- Live full-screen zoom works, no "Starting stream": smooth out the slight stutter.
- Search box: drop the word "Search" (title already says it); make the box a near-circle just wide enough for the icon, so the pills sit closer to the genres.
- Movies/Shows/Anime/All pills look greyed and inconsistent: make them clear like the search box.
- Accessibility: "Mum mode" and "Home rows in Mum mode" should be one Mum mode group.
- Refine the overlap between Home Back steps and section Back.
- Home: on any row other than Continue Watching the hero fades out, leaving only the ambient colour (Nabil, 1 Dec 02:23).
- Watchlist: remove the genre drop-down (genres looked dumped, not capitalised); keep everything else (Nabil, 1 Dec 02:54).
- OK: Settings order, Library/Watchlist, keyboard, row Back steps, Home OK goes to top.

## From noble.18 test (30 Nov 23:50)
Live
- Preview label "OK: full screen" looks unclean: use a proper icon/button style (e.g. a full-screen icon in a pill, title case), consistent with the app.
- Full screen still shows "Starting stream" (faster, but not instant). Wants the small preview to zoom out to fill the screen, and zoom back into the preview on Back. Truly instant needs the playing player handed to full screen (no second start); investigate.
- Moving through the guide makes the preview lag (probably guide loading/redraws). Fix.
- (Maybe) time bars glitch: he'll report again if seen. Possibly a divider between categories: parked.
Home
- OK on Home in the menu while on Home: go back to the top (the hero). Home is the only menu item that does anything on OK.
- Continue Watching hero picture is cropped (faces cut off at the top; Silo showed a portrait poster): show the image lower/whole, use the landscape backdrop. Photo also shows The Pitt's description in Turkish (same Turkish-metadata issue as bins).
- Back steps: on a row far right, Back goes to the start of the row; Back again goes to the menu.
Search
- Search box too grey: more prominent, just "Search", smaller, so the Films/Shows/Anime/All filter fits beside it.
- Moving Right from a genre into sorts: genres slide away left and the grid slides in so 4 columns show; into the titles the filters go completely.
- Back: grid, then sorts, then genres, then the menu on Search.
- App-wide: Back from a section lands on that section's menu icon (not Home). Bug: Back from Live left focus on the Live icon, then Down went into Home's rows instead of Calendar.
- Keyboard: "123 é" should be one key with a symbol; smaller space bar (label "Space"); add a Clear key.
- Voice search works.
Library
- Library becomes just a Watchlist: no Cloud (no Real-Debrid), no bins. Everything in the saved-items bin becomes the watchlist, filterable by Films/Shows and other categories. (Ask before changing anything that syncs to his Nuvio account.)
Settings
- Move Mum mode into an Accessibility section. Review all settings: drop bloat and unused upstream options, keep what he uses. Remove the avatar pack import; he'd like better avatars.
- Confirm the daily upstream check is still running (it is).

## From noble.17 test (30 Nov 21:43)
Live TV
- Browsing the guide must not change what's playing. Scenario: watching Premier Sports 1 full screen, Back to the guide, browse other channels/categories to set reminders, while the preview keeps playing Premier Sports 1. Proposal (TiviMate-style): preview stays on what you're watching; OK on another channel plays it in the preview; OK again (or OK on the preview) goes full screen. Asked Nabil to choose.
- Up from the guide should reach the preview; OK on it goes full screen to what's playing (no hunting back to the channel).
- Full screen should be instant since the preview is already playing. Today full screen looks the stream up again and starts a new player. Fix: hand the link (and ideally the playing player) to full screen.
- Sky Sports PL still lags sometimes full screen (inconsistent). Investigate with the TNT 4K issue.
- Otherwise part 2 "seems fine".
Home
- Back anywhere in the rows goes Left to the menu, not to the top. App-wide rule: Back steps left a level at a time to the menu; Back on the menu exits.
- Hero follows focus only on Continue Watching (and Next Up if that's the second "those two"): the card in focus takes over the hero, shown whole (not cropped). Other rows leave the hero as it is.
Search / Genres
- Focus on a genre (e.g. Action) shows it without pressing OK.
- Bug: in a genre, the Search menu icon does nothing; Home then Search returns to the genre page instead of Search's start. The menu's Search must always land on Search's start.
- One template: the genre list panel and the sub-genre panel change width/height and don't line up between Trending and a genre. Same sizes and alignment everywhere.
- No separate Trending Today layout: Search opens straight on the Genres layout, with "Trending" as the first entry (Films/Shows/Anime filters as genres have). I propose where the search bar goes.
App-wide consistency (he asked when this happens)
- Page titles differ: Home none; Search titled "Genres"; Live "Live TV" with a bar; "CATEGORIES" grey and hard to read; Calendar title middle-right; Library own font and spacing; Settings says "Noble" twice (no "Settings"). One page template: title style/position/size, section labels, fonts, colours, applied to every screen.

## From noble.16 test (30 Nov 19:57)
- Nabil: everything works well enough to move on, except bins: titles still show in Turkish after opening the bin (the refresh didn't take). For the later cosmetic/bug-fix round. Suspects: the meta lookup goes to the addon the title was saved from (possibly a Turkish source) or to a cached copy; check which addon answers.
- Decision: move on to the next phase now; a cosmetic/bug-fix round comes later (Turkish bins, Library "My List", themes in Settings, TNT 4K if still buffering).
- (20:01) Nabil OK'd the Library "My List" direction from the review doc (https://claude.ai/artifact/2BY4M1ADmJ3TpENQawabQQ): Genres-style layout; All saved, Films, Shows, Your lists (bins renamed), Trakt lists, + New list, Cloud files last; hold-OK menu. Build in the cosmetic round, with app-drawn screenshots first. Not a "make the change".

## From noble.15 test (30 Nov 11:21)
- Tested and fine: Live opens on the last channel in its group; more spacing and smaller text ("a lot cleaner"); the preview no longer makes the TV flicker or change picture mode.
- 4K buffering: TNT Sports Ultimate still buffers and resets full screen (fine in the preview). Sky Sports PL 4K buffered a little, then settled. Next fix: find what full screen does differently from the preview for live (player setup, buffer sizes, cushion speed, quality fallback) and make full-screen live play like the preview.
- Next fix: changing group on the Live screen makes the preview freeze or lag while the channel list and guide load. Keep that loading off the main thread so the preview keeps playing smoothly.
- Next fix (rule): the Home hero and Continue Watching never show live content. That means no live TV, no live matches and nothing from earlier live watching, only films and episodes. (noble.15 labelled a live match "Live" in the hero; that match shouldn't be there at all.)
- Genres screen (from a Search genre tile): he likes it ("crisp, clean, spacious, colourful").
- (11:23) Library > Bins: a saved bin still shows Turkish titles, "new episode"/season labels and some Turkish posters. Cause: a bin keeps a copy of each title's name, poster and description from when it was added (while AIOMetadata was still in Turkish, before 29 Nov), and never refreshes it. Next fix: when a bin opens, refresh its titles' name, poster and description from the current (English) metadata in the background and save them. Check whether the main Library list has the same issue; it syncs with his Nuvio account, so ask before changing anything stored there.
- (11:27) Next fix: OK on a menu icon (Home, Search, Live, Calendar, Library, Settings) must do nothing: it shouldn't move into the page. Only Right enters the page. (Today OK on Calendar jumps into today's listings; accidental presses mean going back and up again.)
- (11:27) Library review (design first): Bins, Cloud and Recently viewed don't make sense to him ("I don't even know what a bin is"). To him this is a watch list: things he wants to watch. Review the purpose and come back with a design option (app-rendered screenshots) before building.
- (11:27) Colourful background everywhere: the Genres page's colour wash (taken from the poster/backdrop on show) should also be on Live TV, which is plain black now, and then across the whole app. Keep the components; change the background.
- (11:27) Theme settings: a "look and feel" section in Settings: dark/light and colour themes, more than upstream Nuvio's button colour choice. New feature; plan with the background work.
- Search landing page (focus now): it doesn't match the Genres design, and the on-screen keyboard (letters and numbers) takes up a large part of the page. Ideas from Nabil: make the keyboard a pop-up or floating panel that opens when you select the search box; use the freed space; maybe land straight on a Genres-style view that defaults to Trending. Design to be researched (how other TV apps do search) and shown as app-rendered screenshots before any build.

## From noble.14 test (30 Nov 08:54)
- Live TV looks fine; Nabil has some look tweaks to send.
- 4K channels (Sky Sports Premier League 4K, Main Event 4K, TNT Sports Ultimate) keep buffering and restarting full screen, but play fine in the Live preview. Sky Sports F1 is fine. Difference: the preview reads the feed with a plain player; full screen goes through the buffer engine (parallel range requests and disk cache if turned on) and the live cushion (plays at 0.97 speed). Code done, not built: live TV skips parallel connections and the disk cache. Asked Nabil to try with Settings > Noble > Live TV cushion off to rule the cushion in or out.
- Home banner showed a Premier League match (Brighton) labelled "Movie". To check.
- (09:02) Live screen doesn't match the signed-off mock-up: it shows a list, not the guide grid with times across and the yellow "now" line, and it feels cramped and tight on the TV. Fix: bring the grid forward and size the screen like the mock-up; sign-off from app-rendered screenshots.
- (09:02) Opening Live: the preview plays the last channel (Everton v Liverpool, ch 2 in "Today"), but the selected group was a different one and Right went to Favourites. Fix: open on the group the last channel came from, with that channel already highlighted, so OK watches it and Left/Back steps out.
- (09:02) Live football now shows in the Home banner, so the separate live sports/football rows on Home aren't needed.
- (09:10) Next fix: the category list sits under the left menu, and the guide has no breathing room or clear separation. Change: more space after the menu, between the columns and between the rows. Code on branch live-noble14-fixes.
- (09:41) Next fix: Genres gets the same spacing and text rules as Live (more room after the menu and between columns/rows/panels; list text 15 -> 13 sp, also Search lists). Code on branch live-noble14-fixes.
- (09:10) Next fix: moving between channels makes the TV switch picture mode (panel flicker, the grid's lines coming and going), because the preview video asked the TV for its frame rate/HDR. Change: the preview never changes the TV's mode (TextureView, frame-rate switching off). Only full screen may. Code on branch live-noble14-fixes.
- (09:02) Too many groups: one per league (Serie A, Bundesliga, Ligue 1, La Liga, ...). Group them (e.g. "Top 5 leagues" with the Premier League). He wants categories that open into groups, like his mum's UK setup (UK Entertainment, UK Sports, ...), with room for more channel categories later.
  - (09:29) On hold. He didn't like the app-made categories (Football > Top 5 leagues, etc.); taken out on the branch, so groups are the addon's own rows again. He will research how other IPTV apps organise channels and come back. Focus now: UI and functional fixes only.

## Live part 1 (go given 30 Nov 03:20, with the noble.13 fixes)
- Menu: Home, Search, Live, Calendar, Library, Settings. Genres left the menu; Search shows "Browse by genre" tiles under Recent, and a tile opens the full Genres screen at that genre (film/show/anime and sub-genres kept). Back from Genres returns to Search.
- Live screen (ui/screens/live): groups on the left (Favourites, Recent, then the IPTV addon's live rows), the group's channels with what's on now (and next), and at the top the channel in focus: a preview that plays with sound and now/next with progress. Opens on the last channel, already playing. OK plays full screen; Back from there returns to the same channel, still playing. Left/Back: channels, then groups, then the menu. Hold OK on a channel adds/removes a Favourite.
- States from the signed-off mock-ups: tuning in (spinner), channel with no guide ("No guide"), preview that fails ("OK tries it full screen").
- Reminder card: when a reminder's programme starts, a card shows (Switch now with OK, Stay here with Back) and switches by itself after 10 s.
- Not in this build (Live part 2): the guide grid with times across, reminders from the grid, Fire Stick speed work.

## From noble.13 test (30 Nov 03:05) - code done, ships with Live part 1 (Nabil, 03:15)
- Hero: works, but the slide never changed while sitting on it (with a trailer it waits for the trailer to end, up to 3 min). Change: Right on More Info shows the next title and stays on More Info; Left goes back to Watch Now, then the menu. S.
- A watched IPTV football match showed in Continue Watching as a movie. Cause: match ids start "xtc:", which the app didn't know was live. Fix: "xtc:" counts as live (kept out of Continue Watching, opens as live). S, must-have.
- Menu still feels less responsive. Likely cause: a screen opens 350 ms after resting on an item, and that work slows the next press. Change: wait 600 ms, so moving through the menu doesn't load screens. S. Re-test; if still slow, look at the blur and screen start cost.
- Mum's profile icon: Up did nothing. Change: the icon is always focusable on her Home and is asked for focus straight away; Left from a row's first card also reaches it. S, must-have.
- Update bar: Nabil will test when one shows.
- Collections (e.g. Disney): moving Down landed on the second card of each row instead of the first. Cause: the focused card opens wide, so the TV's own focus search picked the second card. Fix: Up/Down now go straight to the first card in view of the next row (30 Nov 03:09 report). Code done, not built.

## Build 1 of the Live plan: fixes from noble.12 test (go given 30 Nov 02:20)
- Mum's Home: Continue Watching (first row) cut off at the top, can't scroll up to it. Cause: Home's scroll maths assumes the hero sits above the rows; with the hero gone in simple mode the rows were scrolled one hero too far. Fix done (not built): a small 72 dp gap stands in for the hero and the maths uses it. S, must-have.
- Nabil: rest of Mum's profile works smoothly (Turkish, channels, categories, MBC, Left + Down zapping).
- Mum mode: bring back the profile icon so profiles can be switched. S, must-have.
- Hero trap (clarified 30 Nov 01:49): Left/Right on the hero buttons flip the carousel and bounce focus between Watch Now and More Info, so you loop and can't reach the menu. Fix: Left/Right only move between Watch Now and More Info; Left from Watch Now goes to the menu; the buttons never change the slide (it moves on by itself, as now). Hero stays. S, must-have.
- Update banner unreachable: the "update available" bar sits above Home, but Up on the hero is swallowed (it only goes up when the menu is on top). Fix: Up from the hero goes to the update bar when it's showing. Menu stays on the left. S, must-have.
- Tidy the menu (30 Nov 01:52): merge Genres into Search. Search opens with the search box ready to type, and genre tiles underneath ("Browse by genre"), so the menu loses one item. A tile opens the existing Genres screen at that genre, so the drill-down (film/show/anime, then sub-genres like stand-up) is kept exactly as it is (Nabil, 30 Nov 02:05). Menu then: Home, Search, Live, Calendar, Library, Settings. Calendar stays. M, nice-to-have; could go with the Live build.
- Settings: moving down the left list should show each section straight away (no click); Right goes into it; clicking shouldn't push focus into the section. S-M, must-have.
- Left menu feels sticky: Down sometimes needs two presses (the open-on-focus hold pulls focus back to the section that's loading). Fix: drop the focus hold, so a press is always one step. S, must-have.
- Home order: built-in rows (Trending, For you, Because you watched) and Smart Highlights (e.g. "Coming of age") should sit below the IPTV rows by default. S-M.
- **New: "Live" in the left menu** (live TV icon): a proper live TV screen (categories, channel list, preview, guide), modelled on NuvioPlusIPTV (GPL, credit kept). Separates on-demand from live. L, likely its own build.

## noble.11: fixes from noble.10 test (29 Nov 22:31)
- Mum's Home showed only Continue Watching: her IPTV rows live inside collections (the addon sets showInHome false for her rows), and simple mode dropped collections. Fix: keep collections and IPTV rows. S, must-have.
- Dragon Ball episode took 68 s with no move to the next source. Fix: "started" only counts once the loading screen is gone (an engine can report playing while loading), and a retry/engine switch of the same link no longer restarts the 10 s clock. S, must-have.
- Timings (Nabil, 22:14-22:30): live 1.3 s; film 4.0 s (picture 3.4 s); reused link 2.8 s (picture 2.5 s). Almost all time is the stream server starting the video; app side is fast.
- Live overlay polish (Nabil OK'd 22:42): channel names without the addon's "⚽ On now ·" lead-in, channel numbers in the list and banner, a clock and a bigger logo on the banner. S.

## noble.10: Phase 5 TV guide (29 Nov 21:10)
- Found: the IPTV addon already reads the provider's guide (get_short_epg), shows Now/Next in channel descriptions, and already has football rows matched to ESPN fixtures plus a My Team tab. So most of the "sports hub" exists in the addon.
- App: live banner shows Now (with progress) and Next; channel list shows what's on under each channel; Right opens the selected channel's schedule; OK on a later programme sets a reminder, and at start time the app switches to that channel from anywhere (kick-off auto-switch). Per profile. L, must-have.
- Data: app asks the addon for `/guide/<streamId>.json`, falling back to the addon's existing `/debug/epg/<streamId>/12`, so it works with no addon change. Optional addon change (cached, tidier) drafted in project files, for Nabil to paste into Cloudflare himself.
- **Mum mode Home: IPTV only.** In simple mode, Home should show only her IPTV rows (channels, categories, Turkish content from her IPTV addon), with no Top 20, hero or other built-in/add-on rows. S-M, must-have (Phase 4 polish).

## Fixes from noble.7 test (29 Nov 19:10; go given 19:17, building as noble.8)
- **Can't get into Settings from the left menu.** Cause (found in code): since noble.5 the menu opens a section on focus and keeps focus in the menu while it loads. Right/OK then hands focus to the screen through a focus hook that Search, Genres, Calendar and Library use but Settings doesn't, so nothing happens. Fix: fall back to moving focus right when the screen has no hook (and give Settings the hook). S, must-have.
- **Mum mode setting can't be found.** It sat under Playback > Buffer & Network, which only shows for the ExoPlayer engine. Fix: new "Noble" section at the top of Settings holding Mum mode (simple mode, open on boot) and Live TV (start in last channel, live cushion). S, must-have.
- **Play on films/episodes still shows sources.** Most likely the saved Auto-play setting is Manual (the new default only applies when nothing was ever saved). Needs Settings working to switch it to First stream; if it still shows sources after that, investigate. S.

## Phase 3 + 4 combined (go given 29 Nov 18:45, building as noble.7)
- One-click play: Auto-play now defaults to "First stream"; any source with no picture after 10 s moves on with "Trying next source…" (torrents excluded).
- IPTV films and shows: always first source, no picker.
- Noble name in app-facing text (About credits Echo/Laking22 and Nuvio/NuvioMedia; licence credits unchanged).
- Top 20 Today: already in the app (Echo built-in rows "Top 20 Movies/Shows Today", ranked, from TMDB). Nothing built; check they show on Home.
- Mum mode (Settings > Playback > Buffer & Network > Mum mode, per profile, on this TV): simple mode = tiles 40% bigger, 5 dp yellow focus border, no side menu, no profile switching, Back goes Home then exit; hold Back 3 s opens Settings. Open Noble on power-on (boot receiver; Android 10+ needs "display over other apps").
- Later: cleaner live overlay like NuvioPlusIPTV (nice-to-have); performance pass (needs timings on the devices); Mum's home = only her favourites; her photo + Favourites tile.

## Phase 2 "Live TV that feels like TV" (go given 29 Nov 18:10, building as noble.6)
- Fix from noble.5 test: IPTV on-demand films and shows showed no content. Cause: noble.5 treated everything from the IPTV addons as live, so films/shows were sent straight to "play" as if they were channels. Now only `xtl:` ids, and other IPTV items whose type isn't movie/series, count as live.
- Zapping while watching live: Up/Down = channel above/below in the list it was opened from, CH+/CH- too; Left opens the channel list (Last channel at the top, then the list, then other copies of the same channel); the remote's Last button jumps back. Channel banner for 5 s on each change. (Channel lists come from the catalog rows the app has loaded.)
- Start in the last channel: Settings > Playback > Live TV (off by default).
- Live TV cushion: same place, on by default. Plays 3% slower until ~20 s is buffered.
- Not in this build: OK showing a banner (OK still pauses), a dark-mode mock-up before build (skipped to keep moving; review on the TV instead).

## Fix for Phase 3 build (from noble.6 test, 29 Nov 18:41)
- **IPTV films and shows: Play goes straight into playback.** They load again in noble.6, but Play still opens the source picker, and IPTV only ever has one source. Anything from the IPTV addons should be one press, like live TV. Fits with one-click play below. S, must-have.

## Requested 29 Nov 18:19 (decided: goes in Phase 3)
- **One-click play for films and episodes.** Play goes straight into the film or episode with no source or quality list. If a source hasn't started showing picture within about 10 seconds, move to the next source and say "Trying next source". What exists already: Settings > Playback > Auto-play "First stream" skips the list; the Beta "Source fallback" (on) only moves on when a link is plainly dead (404/403), not when it's slow or stuck. Needed: the 10 s no-picture timeout + "Trying next source" message, and First stream on by default. S–M, must-have. Nabil chose Phase 3 (Fast and polished).

## Decisions 29 Nov 18:00
- TV guide: Nabil is fine with adding programme data (XMLTV) to his IPTV addon later. Ask before touching the live addon.
- Mum mode, Fire Stick opens Noble on power-on: wanted. Likely approach (not tested): start Noble when the stick boots. Fire OS blocks replacing Amazon's home screen, and newer Android blocks apps opening themselves in the background, so it probably needs a one-time "display over other apps" permission on her stick. Test on the Fire Stick first. S–M, nice-to-have.

## Backlog
- **UI readability review** (2 Dec, design thread; Nabil OK'd the review, no make-the-change yet). All S, nice-to-have:
  1. Settings row descriptions: bodySmall 12 sp -> bodyMedium 14 sp under Mosaic.
  2. Shorten long Settings descriptions to one line (e.g. Reorder home catalogs, Simple mode, Open Mosaic when the TV turns on).
  3. labelSmall 10 sp (badges, chips) -> at least 12 sp.
  4. Add-ons card version + catalogue line: merge into one 13 sp line.
  5. Customise Home mock: keep button hints clear of the cards; scroll the row so the Show button is never cut off.
  Contrast passed (secondary text about 7:1 on navy cards).
- **Customise Home** (2 Dec, Nabil: backlog for now). Hold OK on a card to start. Level 1: collection cards on Home can be moved (Left/Right, OK to drop) or hidden; hidden cards show frosted with a hidden mark only while customising. Level 2: inside a collection, rows can be hidden or moved; hidden rows fold into a frosted strip. Saved per TV profile, with no change to the Nuvio account collections. New feature, L. Mock-ups: /mnt/project-files/noble-mosaic-reskin/customise/ (92*, 93*); mock code is preview-only in NewLookPreviewTest on claude/project-thread-35slfl. Level 3 (Nabil, 5 Dec): inside an IPTV category (e.g. Sports channels), hide and reorder channels.
- Mosaic brand sound (discussion only, thread "Create a Mosaic sound", 1 Dec): the app still plays the old Nuvio Echo intro sound under Portal and Night Portal. Nabil wants a sound that fits the brand, e.g. a short Moroccan-style jingle on an Arabian oud. Nothing to build yet.
- **Channel up/down in the player.** Parked: Up/Down currently opens the scrubber. Idea to decide: on live channels only (no scrubbing there), Left/Right = previous/next channel in the same row, with a small channel logo banner. M.
- **Menus feel laggy.** Performance pass later. M–L.
- **Production team of agents + master manual in Google Drive.** Separate thread, after Batch 1.

- **Google TV integration** (29 Nov). Noble already has Echo's code to add Continue Watching items to Google TV's "Continue watching" row and a "Noble" channel, opening straight into Noble. First: Nabil checks whether Noble items appear on the Google TV home after watching something. If not, fix that. Google TV's personalised "For you" suggestions only take content from Google's partner apps, so a sideloaded app probably can't appear there (unconfirmed). S–M.

### From the Nuvio One gap analysis (30 Nov 2026, backlog only, nothing built)
Source: github.com/zoga2o3-ops/Nuvio-One (GPL-3.0, live TV from NuvioPlusIPTV by homelessbrian). Reuse needs credit; never copy their committed keystore file. Report: https://claude.ai/artifact/XnQcHakF3SbSYWEA6vjAus
- Fits Live part 2: guide grid (already planned; their code is a model). L, must-have.
- Fits Live part 2: baseline profile covering the new Live screen (Fire Stick speed). S, must-have.
- Fits Live part 2: reconnect when a live stream freezes mid-play (check what failover covers now). S-M, must-have.
- Fits Live part 2: zap by typing a channel number. S, nice-to-have.
- Live polish: remember the audio track per channel. S, nice-to-have.
- Live polish: clean channel names ("UK:", "HD", "24/7"), in app or addon. S, nice-to-have.
- Live polish: favourite channels row on Nabil's Home. S, nice-to-have.
- Live polish: live channels in Search. S-M, nice-to-have.
- After roadmap: catch-up / restart programme (needs provider + addon). M-L.
- After roadmap: sleep timer. S. Parental PIN on groups. M.
- After roadmap: full sports hub (tables, highlights, channel matching). L.
- After roadmap: recordings to USB/NAS. L.
- After roadmap: merge upstream Nuvio 1.2.0-beta.3 (Noble is on 1.1.0-beta.6). L.
- After roadmap: YouTube (OneTube), Music, Plex/Jellyfin/Emby. L each.
- Not for us: VPN, Stalker portals, translations, TalkBack, Restore from Phone.
- Free tip (no build): `adb shell cmd package compile -m speed -f com.noble.nuviotv` precompiles Noble on a device; re-run after each update.

## Batch 2
- "Top 20 Today" movie and show rows with big rank numbers, built in. M.
- Simple mode for Mum: bigger tiles, thick coloured focus border, no text, no side menu. M–L.

## Parked (outside this app)
- AIOMetadata addon set to Turkish: make a fresh English (UK) config.
- Favourites tile on Mum's profile.
- Profile photo for Mum's profile (custom avatar URL).

### Home speed: cause found (4 Dec, profiled on the TV from Nabil's laptop)
- noble.27 vs stock Echo on the Google TV Streamer: GPU 65 ms a frame vs 22 ms; CPU work is light in both.
- Overdraw view: Mosaic's Home was 4x+ (red) edge to edge before any poster; Echo's background is 1-2x.
- Cause: the Mosaic spotlight (radial gradient + two full-screen dims + lattice bitmap) was painted twice on Home (container background and page wash).
- Fix on noble-28-batch: spotlight + lattice pre-drawn into one cached opaque bitmap (BlendMode.Src); Home leaves the background to the page wash. Re-measure on the TV after noble.28.
- 4 Dec 02:50, measured on the TV: noble.29 Home p50 32 ms (noble.27 101 ms, Echo 36 ms), janky 5.4%, GPU median 22 ms. Background overdraw now 0-1x. DONE.
- noble.30 batch: Live thread commit 6b39aab (wide channel tiles use /channel-logo.svg; addon iptv 1.16.0 already live). Nabil said make the change 4 Dec 06:39. Test: Sports channels > Sky Sports and TNT logos sharp and filling the tile; My Club and Today's Games open in about a second.
- Update check error (4 Dec 07:20): Mosaic's About > Check for updates showed "GitHub API error: 404", then 403. Unconfirmed guess: GitHub's unauthenticated API limit (60/hour per home IP) after many launches overnight. Proposed fix (publish a small version file with each release and read that instead of the API); Nabil chose "Leave it for now" 07:24. Revisit if it keeps happening.

### From upstream: NuvioTV 1.2.0-beta.5 (seen 4 Dec 18:48; 169 commits since beta.4)
- (S) Player: pause is honoured while buffering, and the direction of seeks is kept (#4982; 69e2d5739, 36c0914d8).
- (S-M) Playback: retry with a fallback User-Agent when a stream answers 403/428, also for MPV and subtitles (64bd09ada, bfb71eb69). Could help IPTV links.
- (S) Continue Watching: ignore stale episode resumes, compare completed episode order, drop a resume finished later (c894e43c5, 70f3522c8, 199c12b92).
- (S) Add-ons: fix the crash when deleting an addon (7f7e3c6f4).
- (S) Details: stop MDBList stutter and late watched icons (09266a242, aa5680749).
- PARKED (Nabil, 4 Dec 22:15: no use for it) (M) Player: ClearKey DRM streams from addon keys (895209966, c32f495ea).
- (M) Calendar: month view, premiere badges, many follow fixes (6f35be29a and others). Our Calendar is Echo's; compare before porting.

### From upstream: NuvioTV 1.2.0-beta.9 (seen 20 Dec 18:48; 62 commits since beta.8)
- (S-M) Details speed: fewer redraws on episode focus and row scroll, cached episode scrim, loading skeleton only for uncached titles (dbba9bea3, dff56b893, 91d7a61b7, 831449cc2, 3273553ef). Our details page is our own; compare before porting.
- (S) Back from the player lands straight on the episode row (b4995a0fc, 8eef3afd6, 4d028bf4d).
- (S) Home: row focus comes back to the last focused card; Continue Watching card keeps focus when it moves to the front (6e29d7827, 55b7044ce).
- (S) Home: hide catalogs whose required options can't be met (432f9ff00).
- (S) Startup: defer storage setup and skip identical backups (6c1b2c35a).
- (S) Player: subtitle/timeline updates isolated so the player redraws less (9827eb37a).
- (S) Plugins: prune orphaned scrapers; disabled repos stay off on refresh (3b52ba683).
- (S) Stream cards use the theme focus ring (0584399e8). We already do gold focus; check the source list.
- Not for Noble: MDBList v2 scrobble endpoints (only if we use MDBList scrobbling), RTL fixes, subtitle auto-sync, translations.

### From upstream: NuvioTV 1.2.0-beta.8 (seen 17 Dec 18:48; 12 commits since beta.7)
- (S) Launch animation: falls back to drawing in the window on older/weaker GPUs (Android 9 and older), follow-up to beta.7's separate-surface launch animation (32defcb0c, c96b3cbe8). Only relevant if we port the beta.7 launch change; matters for Mum's Fire Stick.
- (S) MDBList: paused/resumed progress kept at any percentage, completion threshold sent with scrobbles (da8dc1bc6, 28513839e, f343c42b3).
- Not for Noble: calendar library-status filter, translations.

### From upstream: NuvioTV 1.2.0-beta.7 (seen 16 Dec 18:48; 167 commits since beta.6)
- (S) Player: retry HTTPS 426 errors over HTTP/2, fail fast when permanent (6a6346ab5). Could help some stream links.
- (S) Player: keep the resolved redirect URL across range requests, fewer stalls on seeks (23cca335e).
- (S) Play next: prefer the addon used for the previous episode (30679a2f2, b8dee2d9c, 10f645cc6).
- (S) Player: skip button stays on screen when system animations are off (d2d2f115f).
- (M) Launch: launch animation drawn on its own thread and surface, so it doesn't stutter while the app loads (f72856cac, 961c35bdb, c919d2de4). Relevant to our Portal intro; compare first.
- (M) Profiles: many profile-switch and profile-delete race fixes (8e4072d09, 4b8e1af2f and others). Worth it if profile switching misbehaves.
- (M) Library: statuses (watching/plan to watch etc.) synced and filterable (b8e04f28c, 4e62bf5ac). Design call; our Library is a Watchlist.
- (S) Torrent engine 0.1.8 -> 0.1.9 (bf0a516a9, f9314f664).
- Not for Noble: audio/subtitle auto-sync work, Simkl, translations.

### From upstream: NuvioTV 1.2.0-beta.6 (seen 9 Dec 18:47; 186 commits since beta.5)
- (S) Player: TrueHD audio no longer crashes on armeabi-v7a (Mum's Fire Stick build) (ceb66b369).
- (S) Player: non-ASCII headers no longer crash the Blu-ray probe; bad auto-play exclusion regex no longer crashes (9a027ee3f, b7c9c8b84).
- (S) Player: ignore outro timestamps past the end of the file; preload next-episode sources before the post-credits skip (7154bd05f).
- (S) Home: startup no longer waits on the library premieres fetch (3657efaf5). Check whether it applies to our Home.
- (S) Profiles: fix a DataStore race when switching/clearing a profile (c985ced69).
- (M) Trakt: sync rebuilt on a snapshot engine, library cached to disk per profile, parallel page reads (b6d0e068f, a05fe5177, cd68a8922). Faster Trakt on start; bigger port.
- (M) Home: "in your library" bookmark badge on catalog cards, with a setting (717a6d1e1). Design call.
- (S-M) Player: offer video-only playback when audio DRM fails (a1716b84c).
- Not for Noble: Usenet indexer settings, translations.

### noble.31 batch (Nabil, 5 Dec 00:08, "fix now")
- Episodes panel (every show, IPTV or not): hold OK on an episode > "Mark watched up to here" (that episode, earlier ones in its season and all earlier seasons; specials left alone). Hold OK on a season > "Mark season as watched" (or "unwatched" when it already is). Before this, only the hero's watched toggle (whole show) existed; the ViewModel already had per-season marking, unused in this panel.
- In-app update check: each release now also publishes version.json; the app reads .../releases/latest/download/version.json (plain download, no API limit) and falls back to the API. Cause of "GitHub API error: 403" not confirmed; likely the API's 60 requests/hour for one home connection. Our builds are prereleases by version name, so the app was on the Beta channel, which lists all releases through the API. The first update onto noble.31 still goes through the old check (or Downloader).

### From noble.30 test (Nabil, 5 Dec 00:23)
1. IPTV collection has a "Live football" card again: regression. Should be Today's Games, My Club, Sports channels; the rest of live football lives in Live TV.
2. Channel pages: back to PORTRAIT tiles for everything (series and live), just fill the screen. Wide logo-only tiles (noble.27 concept d1bb9c4, noble.30 6b39aab) lose the names: every tile needs its channel name under/over the logo; several 4K channels share the same logo or have none.
3. Channel order: TNT Sports 1, 2, 3, 4, 5 first, then the rest (Events channels don't belong mixed in). Sky Sports: Main Event, Premier League, Football, Arena, News, then the rest.
4. Let him hide channels (Action, Arena, Golf, Tennis, Racing, Cricket...) and move them around himself.
5. Hold on a channel shows "Add to library" and "Mark as watched", and "Go to details" just plays it: channel hold menu needs channel-relevant options only.
6. Sports channels heading became a long breadcrumb ("Sports channels > Sky Sports · TV" ...) with no consistent capitals; he wants the old single heading with a sliding pill to pick the group.
7. Holding on Home collections does nothing: Customise Home was never built (parked 2 Dec, see Customise Home item). Asked Nabil 5 Dec whether to promote it.
Noble.31 (mark watched, update file) waits for these: Nabil chose "Wait for more changes" 00:23.
- noble.30 feedback done for noble.31: 8d98ab3 + bbe9ac8 (portrait channel tiles ~7 a row with logo and name, short pills, channel hold menu Play/Favourites). Addon 1.17.0 live (channel order). Live Football folder removed from Nabil's IPTV collection. Hide/reorder channels stays with Customise Home.

### From noble.31 test (Nabil, 5 Dec 03:09)
- Passed: mark watched up to here / season; portrait channel tiles with names; TNT 1-5 and Sky order; channel hold menu Play/Favourites; Live football card gone; hide/move channel in Sky Sports; hide 4K tab; in-app update check works.
- FAILS: moving and hiding a collection (Home collection cards). Sent to the design thread.
- noble.32 test (Nabil, 5 Dec 11:42): hide/move collections works. Testing closed for this batch. He may suggest flow improvements to Customise later.
- DONE on branch claude/project-thread-35slfl for noble.33 (Nabil 15:40 "once 1 and 2 are done i want to build"): gold focus border on every tile he's on, as on the menu, only on the focused item. Now tiles show a thin white line because Quiet focus defaults on (BetaPerformanceSettingsDataStore quietFocus = true) and GlassDrawing.focusRingColor returns the white hairline even in Mosaic. Fix: in Mosaic the focused tile always gets a ~2 dp gold ring. (S)
- DONE on branch claude/project-thread-35slfl for noble.33 (Nabil signed off star-A-fly-v2 5 Dec 15:34, "change that now, before anything" 15:38): the five-point interlaced Mosaic star replaces the 8-point zellige star everywhere. Launch Portal 5.19 s: one gold line draws the star (weaving as it goes), MOSAIC snaps in as it closes with G1's first hit (sound delay 1850 ms), holds 1.9 s, flies into the star while the picture fades to black. Night Portal 2.4 s: same star on black, no word, closes on the first hit at 1.05 s (sound delay 950 ms), flies through to black from 1.6 s. Launcher icons, TV banners, wordmarks, app logo mark (all themes; generator scripts/brand/mosaic_star_assets.js), the loader, exit pill mark, theme picker tiles, star markers and the page lattice. (M)

### From noble.33 test (Nabil, 5 Dec 16:25) - NEXT FIX, waits on make the change
- Mum mode: Up still doesn't reach the profile icon; he has to turn Mum mode off in Settings to switch profile. The code paths exist (NewLookHome Up/Left in simple mode call chrome.focusTopBar, plus the noble.27 fallback that opens Who's watching), so the cause on the TV is unknown. Proposed fix: in Mum mode, Up from her top row (or hero) opens Who's watching directly, with no focus hand-off to the icon. Needs a TV check. (S)
- Remember last profile: Nuvio's "Remember Last Profile" toggle exists (ProfileDataStore, per TV, default off), but NobleTrimSettings hides the whole Startup section in NetworkSettingsScreen. Fix: show it in the Mosaic settings and default it on, so each TV opens straight into the last profile (his TV = him, Mum's Fire Stick = Mum). (S)
- Dead source on resume (noble.33, 18:42): resuming a film whose saved source is dead (Spider-Man Brand New Day) leaves no visible way to pick another source. It exists but is hidden: hold OK on Resume/Play on the details page opens PlayOptionsMenu with "Play manually" (source list) and Start from beginning (NewDetailsPanels.PlayOptionsMenu, NewDetailsContent onPlayHold); Home Continue Watching has the same on hold. Proposed: (1) design: a visible "Sources" button under Resume on the details page, plus a hint; (2) bug check: when the chosen source fails to start, fall back to the next source or open the source list instead of hanging. Cause of the hang not confirmed (reused last link or first source failing). (S-M)

### NEXT FIX (Nabil 6 Dec 02:26, regression, waits on make the change)
- Update bar's Download can't be reached from Home with the remote (not from Continue Watching, not from the profile icon); only via Settings. Cause: noble.13 (2334f54) made Up from the hero go to the bar via UpdateBarFocus.focus(). noble.27's still hero (82b2f0f) removed the hero's buttons, so that path (NewLookHome heroHasFocus branch) is never reached; Up from the first row now only goes to the top bar when the menu is on top, otherwise does nothing. Nothing else calls UpdateBarFocus.focus(). Fix: Up from Home's first row (and from the profile icon) goes to the update bar when it's showing. (S)

### NEXT FIX (security audit 8 Dec, waits on make the change)
Report: studio/SECURITY-AUDIT-2026-12-08.md. Verdict: clean; no login or token goes anywhere the official app doesn't send it.
- Turn off CloudStream extensions in Mosaic: hide the extension repository settings and skip loading any extension (ExternalExtensionLoader), so no outside code can run with the app's access, even if one arrives through account sync. Only worth doing if Nabil doesn't use CloudStream extensions (to check: any extension repositories in Settings). (S, must-have)
- Backlog (optional): one live traffic check of a test build in an emulator to confirm the code review. Costs one CI run. (S, nice-to-have)



## Live TV redesign + full-screen controls (decided and approved 25 Dec 2026)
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

