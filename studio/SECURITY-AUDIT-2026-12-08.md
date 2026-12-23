# Security audit: where logins and tokens go (8 Dec 2026)

Role: Security & Licence. Read-only review of branch `noble-28-batch` at `0d9c9c2`. No code changed, nothing built.
Prompted by a Reddit warning about a Nuvio fork stealing account logins.

## Verdict: clean, with two small concerns

No code in this app sends the Nuvio login, session tokens, Trakt tokens, TMDB key or the IPTV addon link anywhere other than where the official Nuvio app sends them.

## How it was checked

1. **Echo vs official NuvioTV, file by file.** Of 947 Kotlin/Java files in `app/src/main`, 602 are byte-identical to an official NuvioTV commit (Sept–Oct 2026), including every account, sign-in and sync file (`SupabaseModule`, `AccountViewModel`, all of `core/sync/`, `data/remote/supabase/`, `ServerDiscovery`, `ServerConfigurationStore`). The 345 changed or new files were searched for network calls, auth headers, base64, reflection and dynamic code.
2. **Every network address in the code** was listed and compared with NuvioTV. Echo adds only: Gemini (`generativelanguage.googleapis.com`), Kitsu, AniList, MyAnimeList, OMDb, IMDb GraphQL (trailers), TheIntroDB/IntroDB (skip intro), and DNS-over-HTTPS providers used only by CloudStream extensions. None of these receive account tokens; they get titles or IDs.
3. **Noble's own changes vs Echo** (264 files): the only new network calls are the update check (`github.com/GhostOfNoble/nuvio-echo-noble`) and the TV guide (`<your addon>/guide/...`).
4. **Bundled binaries**: all 14 `.aar` files, the 4 `libdovi.a` files and `gradle-wrapper.jar` are byte-identical to files in the official NuvioTV repo history.
5. **Build**: Sentry crash reporting is inert (no `SENTRY_DSN` in the workflow). All optional report/ratings URLs are blank. The account server is `https://api.nuvio.tv` (official). Workflow actions are the standard `actions/*` and `gradle/actions`.
6. **Credentials**: Nuvio tokens only go through the Supabase client to `api.nuvio.tv`. Trakt tokens only through the `trakt` client to `api.trakt.tv`. The addon link (with its token) goes to the addon itself and to Nuvio account sync (same as the official app).
7. **Hidden instructions aimed at AI reviewers**: none found in code, comments, README or resources. Base64 blobs are an SVG image and a URL in a licence notice. No obfuscated strings.
8. **Git history** has no IPTV logins, addon tokens or private keys. The one Google key (`InAppYouTubeExtractor`) is YouTube's public web key, also in official NuvioTV.

## Concerns (both inherited from official NuvioTV, not added by Echo)

1. **CloudStream extensions run any code with the app's full access** (`app/src/full/.../ExternalExtensionLoader.kt`, `DexClassLoader`). Nothing is built in; it only happens if an extension repository is added (it can also arrive via account sync). This is the one route by which a login-stealer could get in later.
2. **"Set up on your phone" pages** (`core/server/*`) serve your addon list, including the addon link, to anyone on the same Wi-Fi while the page is open. Close it when done.

Already fixed earlier in Noble: trust-all HTTPS removed, addon install links ask first.

Optional (Gemini): if a Gemini key is entered in Settings, watched titles go to Google. No key is set by default.

## Limits

This was a code review, not a live traffic capture. A live check (running the app in an emulator behind a traffic recorder) would confirm it, at the cost of one CI run.
