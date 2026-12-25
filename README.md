<div align="center">

  <img src="assets/readme/banner.jpg" alt="Mosaic: a gold five-point star on Majorelle blue" width="760" />

  <p>
    <b>Films, shows and live TV in one calm Android TV app.</b>
    <br />
    Bring your own addons. Mosaic turns them into one library, made for a TV remote.
  </p>

  <a href="https://github.com/GhostOfNoble/nuvio-echo-noble/releases/latest/download/Noble-armeabi-v7a.apk"><b>Download Mosaic</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/GhostOfNoble/nuvio-echo-noble/releases/latest">Latest release</a>

</div>

![Mosaic Home, with Continue Watching at the top](assets/readme/home.jpg)

## Download

| Your device | File |
| --- | --- |
| Fire TV Stick (Fire OS), Google TV and most Android TV boxes | [Noble-armeabi-v7a.apk](https://github.com/GhostOfNoble/nuvio-echo-noble/releases/latest/download/Noble-armeabi-v7a.apk) |
| If that one doesn't install | [Noble-universal.apk](https://github.com/GhostOfNoble/nuvio-echo-noble/releases/latest/download/Noble-universal.apk) (bigger, works on more devices) |

Open the file on your TV with the Downloader app or a file manager, and allow the install when asked. New versions install over the old one and keep your settings. Mosaic can also update itself: **Settings → About → Check for updates**.

Mosaic installs next to the Nuvio app and doesn't replace it.

## What it does

### Live TV
- A programme guide with your channels' logos, a preview picture and category buttons along the top.
- Press Up while watching for a strip of channels, without leaving the picture.
- Start a programme from the beginning, on channels whose addon keeps recordings.
- Favourites, recent channels, and reminders that switch over when a programme starts.
- If a channel drops, Mosaic tries its backup feed.

Live TV needs an addon that provides channels. Mosaic doesn't come with any.

### Films and shows
- Home opens on Continue Watching.
- Press Play and it starts. **Sources** is there when you want to choose.
- A Watchlist, a calendar of new episodes with reminders, and browsing by genre inside Search.
- Tiles, rows and channels can be hidden or moved: hold OK and pick Hide or Move.

| Watchlist | Search |
| --- | --- |
| ![The Watchlist](assets/readme/watchlist.jpg) | ![Search, with genres to browse](assets/readme/search.jpg) |

<sub>Pictures are drawn from the app itself; the posters are placeholders.</sub>

### Five themes
Majorelle, Night, Casablanca, Chefchaouen and Fez. One choice changes the colours, the app icon, the TV banner and the opening animation, which plays to a short oud sound.

<img src="assets/readme/themes.jpg" alt="The five Mosaic themes" width="640" />

### Profiles and a simple mode
Each person can have a profile. Simple mode gives a profile bigger tiles and no menu, for someone who just wants to press a picture and watch. It's in **Settings → Accessibility**.

## Good to know
- Mosaic has no films, shows or channels of its own. What you can watch depends on the addons you add.
- You can sign in with a Nuvio account to bring your library, addons and profiles.
- Some rows and artwork need a free TMDB key. Add yours in **Settings → Integrations → API keys**.
- While a "set up on your phone" page is open on the TV, anyone on the same network can reach it. Close it when you're done.

## Build from source

You need JDK 17 and the Android SDK, with NDK 29.0.14206865 and CMake 3.22.1.

```bash
git clone https://github.com/GhostOfNoble/nuvio-echo-noble.git
cd nuvio-echo-noble
CI_USE_DEBUG_SIGNING=true ./gradlew :app:assembleFullRelease
```

The APKs land in `app/build/outputs/apk/full/release/`. Optional settings go in `local.properties`; `local.example.properties` is the template.

## Credits and licence

Mosaic is a modified version of [Nuvio Echo](https://github.com/Laking22/Nuvio-Echo) by Laking22, which is itself a modified version of [NuvioTV](https://github.com/NuvioMedia/NuvioTV) by NuvioMedia. It has been changed since 29 November 2026. Mosaic is a separate project, and isn't made or endorsed by either of them.

Mosaic is free software under the [GNU General Public License v3.0](LICENSE). Font credits are in [FONTS.md](FONTS.md), and the audio decoder's notices are in [ffmpeg-decoder-downmix/NOTICE.md](ffmpeg-decoder-downmix/NOTICE.md).
