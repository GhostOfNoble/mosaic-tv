@file:OptIn(androidx.compose.ui.test.ExperimentalTestApi::class)

package com.nuvio.tv.ui.newlook.preview

import androidx.compose.ui.unit.sp
import androidx.compose.foundation.border
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.height
import androidx.compose.ui.focus.focusRequester
import androidx.compose.runtime.LaunchedEffect
import com.nuvio.tv.ui.newlook.home.CollectionTile
import com.nuvio.tv.ui.theme.mosaicSpotlight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.unit.dp
import android.app.Application
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.GridView
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.vectorResource
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.unit.IntOffset
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.asImage
import coil3.decode.DataSource
import coil3.intercept.Interceptor
import coil3.request.ImageResult
import coil3.request.SuccessResult
import coil3.svg.SvgDecoder
import com.nuvio.tv.DrawerItem
import com.nuvio.tv.DrawerItemIcon
import com.nuvio.tv.LocalContentFocusRequester
import com.nuvio.tv.R
import com.nuvio.tv.core.home.BuiltInRowsRepository
import com.nuvio.tv.core.home.FeaturedTag
import com.nuvio.tv.core.home.NewLookDetails
import com.nuvio.tv.data.local.BetaPerformanceSettings
import com.nuvio.tv.domain.model.ContentType
import com.nuvio.tv.domain.model.MetaPreview
import com.nuvio.tv.domain.model.PosterShape
import com.nuvio.tv.domain.model.WatchProgress
import com.nuvio.tv.ui.navigation.Screen
import com.nuvio.tv.ui.newlook.AvatarX
import com.nuvio.tv.ui.newlook.AvatarY
import com.nuvio.tv.ui.newlook.GlassPill
import com.nuvio.tv.ui.newlook.GlassTabBar
import com.nuvio.tv.ui.newlook.LocalNewLookChrome
import com.nuvio.tv.ui.newlook.NewLookChrome
import com.nuvio.tv.ui.newlook.ProfileBubble
import com.nuvio.tv.ui.newlook.SidebarColumn
import com.nuvio.tv.ui.newlook.home.NewLookHomeContent
import com.nuvio.tv.ui.newlook.home.NewLookHomeMemory
import com.nuvio.tv.ui.newlook.home.NewLookHomeSource
import com.nuvio.tv.ui.screens.home.ContinueWatchingItem
import com.nuvio.tv.ui.screens.home.HeroCarouselRow
import com.nuvio.tv.ui.screens.home.HeroPreview
import com.nuvio.tv.ui.screens.home.HomeEvent
import com.nuvio.tv.ui.screens.home.HomeUiState
import com.nuvio.tv.ui.screens.home.MODERN_CONTINUE_WATCHING_ROW_KEY
import com.nuvio.tv.ui.screens.home.ModernCarouselItem
import com.nuvio.tv.ui.screens.home.ModernHomePresentationState
import com.nuvio.tv.ui.screens.home.ModernPayload
import com.nuvio.tv.ui.theme.NuvioLayout
import com.nuvio.tv.ui.theme.NuvioTheme
import com.nuvio.tv.ui.theme.mosaicVariant
import com.nuvio.tv.ui.util.asStable
import com.nuvio.tv.ui.util.rememberDrawerItemFocusRequesters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.ConscryptMode
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.math.abs

/**
 * The new look's layout preview: the app's own Home ([NewLookHomeContent]), glass menu ([GlassPill], [GlassTabBar])
 * and avatar ([ProfileBubble]) rendered at 960 × 540 dp, 2 px per dp (a 1080p TV's scale), driven by real
 * D-pad key events, with a picture saved after each step to app/build/newlook-preview/. It's the same code as the
 * APK, so a layout or focus bug shows up here too (and a crash fails the test).
 *
 * Not the real thing: the artwork is generated (no TMDB or addons in a test), trailers don't play, and the menu is
 * placed the way NewLookScaffold places it rather than by the scaffold itself (which needs the app's navigation).
 *
 * Run: ./gradlew :app:testFullDebugUnitTest --tests '*NewLookPreviewTest*'
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@ConscryptMode(ConscryptMode.Mode.OFF)
@Config(sdk = [36], qualifiers = "w960dp-h540dp-land-xhdpi", application = Application::class)
class NewLookPreviewTest {

    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val out = File("build/newlook-preview").apply { mkdirs() }

    /** Noble fork (1 Dec 2026): Mosaic's intros, drawn by the app's own renderer at key moments. */
    @Test
    fun mosaicIntros() {
        val resources = org.robolectric.RuntimeEnvironment.getApplication().resources
        fun frames(night: Boolean, prefix: String, times: List<Int>) {
            val renderer = com.nuvio.tv.ui.screens.player.PortalRenderer(resources, night = night, variant = previewTheme.mosaicVariant ?: com.nuvio.tv.ui.theme.MosaicVariant.MAJORELLE)
            times.forEach { t ->
                val bitmap = Bitmap.createBitmap(1920, 1080, Bitmap.Config.ARGB_8888)
                renderer.draw(Canvas(bitmap), t.toFloat())
                File(out, "$prefix-${t}ms.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
            }
        }
        frames(false, "90-portal", listOf(700, 1100, 1500, 1850, 1950, 3000, 4100, 4400, 4700, 5000, 5190))
        frames(true, "91-night-portal", listOf(400, 800, 1050, 1400, 1800, 2100, 2350))
    }

    /**
     * Noble fork: the theme the screens are drawn in. The default theme unless the PREVIEW_THEME environment variable
     * names another (the Layout screenshots workflow's "theme" input), e.g. MOSAIC.
     */
    private val previewTheme: com.nuvio.tv.domain.model.AppTheme =
        System.getenv("PREVIEW_THEME")?.takeIf { it.isNotBlank() }
            ?.let { name -> com.nuvio.tv.domain.model.AppTheme.entries.firstOrNull { it.name == name.trim().uppercase() } }
            ?: com.nuvio.tv.domain.model.AppTheme.MOSAIC

    @Test
    fun `sidebar layout - walk through Home`() {
        show(menuOnTop = false, hideMenu = false)
        settle(2500)
        shot("01-landing-continue-watching")
        // Noble fork (noble.26, still hero): Home opens on the first Continue Watching card, under the hero.
        assertTrue("landing focus ${focusedBounds()}", focusedBounds().let { it.top > 600 && it.left < 400 })
        key(KeyEvent.KEYCODE_DPAD_RIGHT); shot("02-continue-watching-next-card-hero-follows")
        key(KeyEvent.KEYCODE_DPAD_RIGHT); shot("03-continue-watching-third-card")
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 1200); shot("04-up-stays-on-continue-watching")
        key(KeyEvent.KEYCODE_DPAD_LEFT); shot("05-continue-watching-back-one")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("06-trending-this-week")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("07-because-you-watched")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 400); shot("08-poster-row-just-focused")
        settle(1200); shot("09-poster-opened")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500); key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("10-poster-row-two-along")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("11-top-20-movies")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500); key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("12-top-20-third")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("13-collection")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("14-series-row")
        settle(1200); shot("15-series-poster-opened")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("16-top-20-shows")
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 1000); shot("17-menu")
        key(KeyEvent.KEYCODE_DPAD_DOWN); key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1000); shot("18-menu-moved-down")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1000); shot("19-back-to-the-row")
        key(KeyEvent.KEYCODE_BACK, settleMs = 1500); shot("20-back-goes-to-the-window")
    }

    @Test
    fun `smart highlight row`() {
        val butler = com.nuvio.tv.core.home.smart.SmartHighlightRow(
            themeId = "butler_did_it", title = "The Butler Did It", catalogueTitle = "The Butler Did It", aiNamed = false,
            items = names("smart", "Knives Out", "Glass Onion", "Wake Up Dead Man", "Murder on the Orient Express",
                "Death on the Nile", "See How They Run", "Only Murders in the Building", "Poker Face")
        )
        show(menuOnTop = false, hideMenu = false, smart = listOf(butler))
        settle(2500)
        // Smart Highlights are spread through Home (SmartHighlightPlanner.placements): go down until it shows.
        fun shown() = rule.onAllNodes(androidx.compose.ui.test.hasText("The Butler Did It"), useUnmergedTree = true)
            .fetchSemanticsNodes().isNotEmpty()
        var downs = 0
        while (!shown() && downs < 14) {
            key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
            downs++
        }
        shot("25-smart-highlight")
        assertTrue("smart highlight title shown", shown())
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500); shot("26-smart-highlight-second")
    }

    @Test
    fun `grand row`() {
        show(menuOnTop = false, hideMenu = false, grandRows = setOf("trending_week"))
        settle(2500)
        // Noble fork (noble.26): Home opens on Continue Watching, so one Down reaches the row after it.
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("31-grand-row")
        val card = focusedBounds()
        // As big as the hero window (830 × 430 dp at 2 px per dp).
        assertEquals(1660f, card.width, 4f)
        assertEquals(860f, card.height, 4f)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 600); shot("32-grand-more-info")
        assertEquals("Right lights More Info first, focus stays on the card", card, focusedBounds())
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500); shot("33-grand-next-card")
        assertEquals("then moves to the next card, in the same place", card.top, focusedBounds().top, 4f)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("34-after-grand-row")
    }

    // ---- Noble fork: Mum mode and live TV (layout spec checks, docs/LAYOUT_SPEC.md) ----

    /** The TV's safe area at 2 px per dp: 48 dp at the sides, 27 dp at the top and bottom. */
    private fun assertInSafeArea(what: String) {
        val b = focusedBounds()
        assertTrue("$what: focused card $b is outside the screen's safe area", b.top >= 54f && b.bottom <= 1080f - 54f)
    }

    @Test
    fun `mum mode - every row fits on screen`() {
        show(menuOnTop = false, hideMenu = false, simpleMode = true, rows = mumRows())
        settle(2500)
        shot("m01-mum-home-landing")
        assertInSafeArea("landing (Continue Watching)")
        var row = 1
        repeat(3) {
            key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
            row++
            shot("m0$row-mum-home-row-$row")
            assertInSafeArea("row $row")
        }
        repeat(3) {
            key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 1500)
            row--
            assertInSafeArea("back up to row $row")
        }
        shot("m08-mum-home-back-at-top")
        // Noble fork: Up from her first row asks the scaffold for the profile icon (this test's stand-in focuses the
        // menu's Home item instead).
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 800)
        assertTrue("Up from Mum's first row leaves the rows ${focusedBounds()}", focusedBounds().right < 200)
    }

    @Test
    fun `live tv - banner, channel list and guide`() {
        val channels = listOf("MBC 1", "MBC Drama", "Rotana Cinema", "OSN Yahala", "Al Jazeera", "Sky Sports Premier League", "BBC One")
            .mapIndexed { i, name ->
                com.nuvio.tv.core.live.LiveChannel(
                    id = "xtl:mu:${100 + i}", type = "tv", name = if (i == 5) "⚽ On now · $name · 4K" else name,
                    poster = art("folder", "ch$i", name), logo = art("logo", "ch$i", name), addonBaseUrl = null
                )
            }
        val now = System.currentTimeMillis() / 1000
        channels.forEach { ch ->
            com.nuvio.tv.core.live.LiveGuide.seedForPreview(ch.id, (0 until 8).map { k ->
                com.nuvio.tv.core.live.Programme(
                    title = "${ch.name.substringAfterLast("· ").take(12)} programme ${k + 1}", description = SYNOPSIS,
                    start = now - 1200 + k * 1800L, end = now + 600 + k * 1800L
                )
            })
        }
        val entries = channels.mapIndexed { i, ch -> com.nuvio.tv.ui.screens.player.LiveMenuEntry(ch, if (i == 0) "Channels" else null) }
        var listOpen by mutableStateOf(false)
        var guide by mutableStateOf(false)
        show(menuOnTop = false, hideMenu = false, screen = {
            Box(Modifier.fillMaxSize().background(Color(0xFF203040))) {
                com.nuvio.tv.ui.screens.player.LiveChannelOverlays(
                    listOpen = listOpen, entries = entries, selectedIndex = 5, currentId = channels[5].id,
                    bannerVisible = true, bannerName = channels[5].name, bannerLogo = channels[5].logo,
                    guideFocused = guide, guideIndex = 1
                )
            }
        })
        settle(1500); shot("l01-live-banner")
        listOpen = true; settle(1200); shot("l02-live-channel-list")
        guide = true; settle(800); shot("l03-live-guide")
    }

    private fun mumRows(): List<HeroCarouselRow> {
        fun folders(key: String, title: String, shape: PosterShape, vararg names: String) = HeroCarouselRow(
            key = key, title = title, globalRowIndex = 0,
            items = names.mapIndexed { i, name ->
                ModernCarouselItem(
                    key = "$key$i", title = name, subtitle = null, imageUrl = art("folder", "$key$i", name),
                    heroPreview = HeroPreview(
                        title = name, logo = null, description = null, contentTypeText = null, yearText = null, imdbText = null,
                        genres = emptyList<String>().asStable(), poster = null, backdrop = null, imageUrl = null
                    ),
                    payload = ModernPayload.CollectionFolder(
                        focusKey = "$key$i", collectionId = key, collectionTitle = title, folderId = "$key$i",
                        posterShape = shape, focusGlowEnabled = false, focusGifEnabled = false,
                        focusGifUrl = null, heroBackdropUrl = null, heroVideoUrl = null, titleLogoUrl = null
                    )
                )
            }.asStable()
        )
        return listOf(
            HeroCarouselRow(
                key = MODERN_CONTINUE_WATCHING_ROW_KEY, title = "Continue Watching", globalRowIndex = 0,
                items = listOf(cwItem("xtl:cw:1", "Roses and Sins", "S1 E1", 0.1f)).asStable()
            ),
            folders("countries", "Countries", PosterShape.POSTER, "Tunisia", "Egypt", "Libya", "Mauritania", "Sudan"),
            folders("channels", "Channels", PosterShape.SQUARE, "MBC", "Rotana", "OSN", "Al Nahar", "SBC"),
            folders("turkish", "Turkish Series", PosterShape.POSTER, "Turkish Series"),
            // Not hers: must not show in Mum mode.
            catalogRow("cinemeta", "movie", "top", "Popular - Movie", "Weapons", "Sinners", "F1")
        )
    }

    @Test
    fun `hero - Left from Watch Now goes to the menu`() {
        // Noble fork: Left on the hero used to flip the carousel and bounce between its two buttons, so the menu
        // couldn't be reached from there.
        show(menuOnTop = false, hideMenu = false)
        settle(2500)
        // Noble fork (noble.26): the hero has no buttons; Left from the first Continue Watching card goes to the menu.
        shot("44-still-hero-landing")
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 1000); shot("45-first-card-left-to-menu")
        assertTrue("menu focus ${focusedBounds()}", focusedBounds().right < 200)
    }

    @Test
    fun `menu round trip keeps the row`() {
        show(menuOnTop = false, hideMenu = false)
        settle(2500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
        shot("41-trending-before-menu")
        val before = focusedBounds()
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 1000); shot("42-menu")
        assertTrue("menu focus ${focusedBounds()}", focusedBounds().right < 200)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500); shot("43-back-from-menu")
        // Right from the menu goes back to the same card (it used to land on the row above).
        assertEquals(before, focusedBounds())
    }

    @Test
    fun `search screen`() {
        // The keyboard search's own view model, fed by a stand-in browse source; the addon search behind it is a
        // stand-in view model whose query and results follow what the screen sends.
        val trending = names("trend", "Weapons", "The Pitt", "Alien: Earth", "Superman", "Wednesday", "F1", "Peacemaker",
            "The Long Walk", "Task", "The Paper", "Sinners", "Materialists", "Nobody 2", "Eddington", "Slow Horses")
        val duneTitles = listOf(
            meta("tt-d1", "Dune: Part Two", year = "2024", rating = 8.5f, genres = listOf("Sci-Fi", "Adventure")),
            meta("tt-d2", "Dune", year = "2021", rating = 8.0f, genres = listOf("Sci-Fi", "Adventure")),
            meta("tt-d3", "Dune: Prophecy", series = true, year = "2024", rating = 7.1f, genres = listOf("Sci-Fi", "Drama")),
            meta("tt-d4", "Dune", year = "1984", rating = 6.3f, genres = listOf("Sci-Fi", "Adventure")),
            meta("tt-d5", "Jodorowsky's Dune", year = "2013", rating = 8.0f, genres = listOf("Documentary"))
        )
        val desert = names("kw", "Mad Max: Fury Road", "Lawrence of Arabia", "The Martian", "Furiosa", "Star Wars",
            "Arrakis Rising", "Blade Runner 2049", "Nausicaa", "Tenet", "Interstellar")
        val repository = io.mockk.mockk<com.nuvio.tv.core.browse.BrowseRepository>(relaxed = true)
        io.mockk.every { repository.hasTmdb } returns true
        io.mockk.every { repository.supportsKeywords() } returns true
        io.mockk.every { repository.cachedPage(any(), any()) } answers {
            val request = firstArg<com.nuvio.tv.core.browse.BrowseRequest>()
            com.nuvio.tv.core.browse.BrowsePage(
                if (request.keyword != null) desert else trending,
                com.nuvio.tv.core.browse.BrowseCursor(null, null)
            )
        }
        io.mockk.coEvery { repository.searchKeywords(any(), any()) } returns listOf(
            com.nuvio.tv.core.browse.BrowseKeyword("desert planet", tmdbId = 1),
            com.nuvio.tv.core.browse.BrowseKeyword("sandworm", tmdbId = 2),
            com.nuvio.tv.core.browse.BrowseKeyword("based on novel", tmdbId = 3),
            com.nuvio.tv.core.browse.BrowseKeyword("chosen one", tmdbId = 4)
        )
        io.mockk.coEvery { repository.searchTitles(any()) } returns duneTitles
        val details = io.mockk.mockk<com.nuvio.tv.core.browse.BrowseDetailsLoader>(relaxed = true)
        io.mockk.every { details.cached(any()) } returns null
        io.mockk.every { details.preview(any()) } answers { firstArg<MetaPreview>().let { detailsOf(it, complete = false) } }
        io.mockk.coEvery { details.load(any()) } answers { detailsOf(firstArg(), complete = true) }
        val keyboardViewModel = com.nuvio.tv.ui.screens.search.KeyboardSearchViewModel(repository, details)
        io.mockk.every { repository.availableGenres(any()) } returns com.nuvio.tv.core.browse.BrowseCatalog.genres
        io.mockk.every { repository.supportedSorts() } returns com.nuvio.tv.core.browse.BrowseSort.entries
        io.mockk.coEvery { repository.load(any(), any()) } answers {
            com.nuvio.tv.core.browse.BrowsePage(trending, com.nuvio.tv.core.browse.BrowseCursor(null, null))
        }
        val genresViewModel = com.nuvio.tv.ui.screens.genres.GenresViewModel(repository, details)

        val searchState = MutableStateFlow(com.nuvio.tv.ui.screens.search.SearchUiState(recentSearches = listOf("severance", "the bear")))
        val searchViewModel = io.mockk.mockk<com.nuvio.tv.ui.screens.search.SearchViewModel>(relaxed = true)
        io.mockk.every { searchViewModel.uiState } returns searchState
        io.mockk.every { searchViewModel.watchedMovieIds } returns MutableStateFlow(setOf("tt-d2"))
        io.mockk.every { searchViewModel.watchedSeriesIds } returns MutableStateFlow(emptySet())
        io.mockk.every { searchViewModel.onEvent(any()) } answers {
            when (val event = firstArg<com.nuvio.tv.ui.screens.search.SearchEvent>()) {
                is com.nuvio.tv.ui.screens.search.SearchEvent.QueryChanged -> {
                    val q = event.query.trim().lowercase()
                    val rows = if (q.length >= 2) listOf(
                        com.nuvio.tv.domain.model.CatalogRow(
                            addonId = "cinemeta", addonName = "Cinemeta", addonBaseUrl = "", catalogId = "search",
                            catalogName = "Search", type = ContentType.MOVIE,
                            items = duneTitles.filter { it.name.lowercase().contains(q) }
                        )
                    ) else emptyList()
                    searchState.value = searchState.value.copy(query = event.query, submittedQuery = event.query, catalogRows = rows)
                }
                else -> Unit
            }
        }

        show(menuOnTop = false, hideMenu = false, route = Screen.Search.route) {
            com.nuvio.tv.ui.screens.search.KeyboardSearchScreen(
                searchViewModel = searchViewModel,
                viewModel = keyboardViewModel,
                genresViewModel = genresViewModel,
                onNavigateToDetail = { _, _, _ -> }
            )
        }
        settle(2500)
        // Noble fork: Search opens on the browse page, Trending first; resting on a genre shows it.
        shot("51-search-opens")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
        shot("51a-search-genre-shows-on-focus")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1200)
        shot("51a2-search-genre-sorts")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("51a2b-search-genre-titles")
        // Back steps out: the titles, then the sorts, then the genres.
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 900)
        // Up to the search box in the title row; OK opens the pop-up keyboard.
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 400) }
        settle(400)
        shot("51a3-search-box-focused")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 800)
        shot("51b-search-keyboard-open")
        // The "?123" key: numbers, punctuation and accents on the same keys; again to come back.
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 300) }
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 600)
        shot("51c-search-numbers-page")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 600)
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 300) }
        // "dune" on the QWERTY keyboard: d (row 2), u (row 1), n (row 3), e (row 1).
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 300)
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 300) }
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 300)
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 300)
        repeat(4) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 300) }
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 300)
        // Noble fork: the ?123 key takes one column now, so n sits right under u.
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 300) }
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 300)
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 300) }
        repeat(4) { key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 300) }
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1500)
        shot("52-search-typed-dune")
        assertEquals("dune", searchState.value.query)
        repeat(7) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 300) }
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("53-search-results-grid")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500); shot("54-search-next-result")
        key(KeyEvent.KEYCODE_BACK, settleMs = 1200); shot("55-search-back-to-keyboard")
        repeat(7) { key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 300) }
        settle(600); shot("56-search-keyword-focused")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1500); shot("57-search-keyword-picked")
        // Back steps out: the keyword, then the query, then the browse page again, on the search box.
        repeat(3) { key(KeyEvent.KEYCODE_BACK, settleMs = 900) }
        settle(600); shot("57b-search-back-to-start")
    }

    @Test
    fun `genres screen`() {
        // Noble fork: the Genres screen (opened from a Search genre tile) over its real view model and a stand-in source.
        val titles = names("gen", "Weapons", "The Pitt", "Alien: Earth", "Superman", "Wednesday", "F1", "Peacemaker",
            "The Long Walk", "Task", "The Paper", "Sinners", "Materialists", "Nobody 2", "Eddington", "Slow Horses")
        val repository = io.mockk.mockk<com.nuvio.tv.core.browse.BrowseRepository>(relaxed = true)
        io.mockk.every { repository.hasTmdb } returns true
        io.mockk.every { repository.availableGenres(any()) } returns com.nuvio.tv.core.browse.BrowseCatalog.genres
        io.mockk.every { repository.supportedSorts() } returns com.nuvio.tv.core.browse.BrowseSort.entries
        io.mockk.every { repository.supportsKeywords() } returns true
        io.mockk.coEvery { repository.load(any(), any()) } returns
            com.nuvio.tv.core.browse.BrowsePage(titles, com.nuvio.tv.core.browse.BrowseCursor(null, null))
        io.mockk.every { repository.cachedPage(any(), any()) } returns
            com.nuvio.tv.core.browse.BrowsePage(titles, com.nuvio.tv.core.browse.BrowseCursor(null, null))
        val details = io.mockk.mockk<com.nuvio.tv.core.browse.BrowseDetailsLoader>(relaxed = true)
        io.mockk.every { details.cached(any()) } returns null
        io.mockk.every { details.preview(any()) } answers { firstArg<MetaPreview>().let { detailsOf(it, complete = false) } }
        io.mockk.coEvery { details.load(any()) } answers { detailsOf(firstArg(), complete = true) }
        val viewModel = com.nuvio.tv.ui.screens.genres.GenresViewModel(repository, details)

        val pill = show(menuOnTop = false, hideMenu = false, route = Screen.Search.route) {
            com.nuvio.tv.ui.screens.genres.GenresScreen(viewModel = viewModel, onNavigateToDetail = { _, _, _ -> }, onBack = {})
        }
        settle(2500)
        rule.runOnUiThread { pill.requestFocus() }
        settle(300)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("58-genres-list")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
        shot("58b-genres-next-genre")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("58c-genres-sorts")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("58d-genres-grid")
    }

    @Test
    fun `live tv - groups on the left, channels, now and next`() {
        // Noble fork: the Live screen over its real view model, with an IPTV addon, its rows and a guide faked.
        val context = rule.activity.applicationContext
        com.nuvio.tv.core.live.LiveChannels.init(context)
        com.nuvio.tv.core.live.LiveGuide.init(context)
        val base = "https://iptv.example/addon"
        fun catalog(id: String, name: String) = com.nuvio.tv.domain.model.CatalogDescriptor(
            type = ContentType.TV, rawType = "tv", id = id, name = name,
            extra = listOf(com.nuvio.tv.domain.model.CatalogExtra("skip"))
        )
        val addon = com.nuvio.tv.domain.model.Addon(
            id = "com.nabil.iptv", name = "My IPTV", version = "1.10.2", description = null, logo = null,
            baseUrl = base,
            catalogs = listOf(
                catalog("fb_my", "Manchester United"), catalog("fb_today", "Today"),
                catalog("fb_pl", "Premier League"), catalog("fb_ll", "La Liga"), catalog("fb_ucl", "Champions League"),
                catalog("fb_sa", "Serie A"), catalog("fb_bl", "Bundesliga"), catalog("fb_l1", "Ligue 1"),
                catalog("ch_4k", "4K Sports"), catalog("ch_sky", "Sky & Premier Sports"), catalog("ch_tnt", "TNT Sports"),
                catalog("mu_uk_gen", "UK General"), catalog("mu_uk_ent", "UK Entertainment"), catalog("mu_uk_spt", "UK Sports"),
                catalog("mu_ar_mbc", "MBC"), catalog("mu_ma", "Morocco")
            ),
            types = listOf(ContentType.TV), resources = emptyList(), idPrefixes = listOf("xtl:")
        )
        com.nuvio.tv.core.live.LiveContent.updateInstalledAddons(listOf(addon))
        val names = mapOf(
            "fb_my" to listOf("Man Utd v Arsenal · 16:30"),
            "fb_today" to listOf("LIVE · Everton v Liverpool", "Brighton v Fulham · 14:05", "Real Madrid v Sevilla · 20:00"),
            "fb_pl" to listOf("Everton v Liverpool", "Brighton v Fulham", "Chelsea v Spurs"),
            "fb_ll" to listOf("Real Madrid v Sevilla", "Barcelona v Girona"),
            "fb_sa" to listOf("Inter v Napoli"),
            "fb_bl" to listOf("Bayern v Dortmund"),
            "fb_l1" to listOf("PSG v Lyon"),
            "fb_ucl" to listOf("Man City v Inter"),
            "ch_4k" to listOf("Sky Sports Premier League 4K", "Sky Sports Main Event 4K", "TNT Sports Ultimate"),
            "ch_sky" to listOf("Sky Sports Main Event", "Sky Sports Premier League", "Sky Sports F1", "Premier Sports 1"),
            "ch_tnt" to listOf("TNT Sports 1", "TNT Sports 2"),
            "mu_uk_gen" to listOf("BBC One", "ITV1", "Channel 4", "Channel 5"),
            "mu_uk_ent" to listOf("Dave", "E4", "Sky Max"),
            "mu_uk_spt" to listOf("Sky Sports News"),
            "mu_ar_mbc" to listOf("MBC 1", "MBC Drama", "MBC 4"),
            "mu_ma" to listOf("Al Aoula", "2M Maroc")
        )
        // Matches in Today and the league rows are the same events (same ids), as the addon serves them.
        fun channelId(group: String, i: Int): String {
            val name = names[group]?.getOrNull(i).orEmpty().substringAfter("LIVE · ").substringBefore(" · ")
            return if (group.startsWith("fb_")) "xtl:fb:${name.hashCode()}" else "xtl:$group:${1000 + i}"
        }
        val now = System.currentTimeMillis() / 1000
        val shows = listOf("Monday Night Football", "Gladiators", "BBC News at Ten", "I'm a Celebrity", "Arabs Got Talent", "Kurulus Osman")
        names.forEach { (group, list) ->
            list.forEachIndexed { i, _ ->
                if (group.startsWith("fb_") || (group == "mu_ma" && i == 1)) return@forEachIndexed // matches and 2M: no guide
                // A day's listings: programmes of an hour or so, on for the next 13 hours.
                val lengths = listOf(5400L, 3600L, 2700L, 3600L, 1800L, 5400L)
                var start = now - 1800 - i * 300L
                var k = 0
                val day = ArrayList<com.nuvio.tv.core.live.Programme>()
                while (start < now + 13 * 3600) {
                    val len = lengths[(k + i) % lengths.size]
                    day += com.nuvio.tv.core.live.Programme(
                        shows[(i + group.length + k) % shows.size],
                        if (k % 2 == 0) "Live coverage and the latest." else "The best bits, with the stars and the stories behind them.",
                        start, start + len
                    )
                    start += len
                    k++
                }
                com.nuvio.tv.core.live.LiveGuide.seedForPreview(channelId(group, i), day)
            }
        }
        val addons = io.mockk.mockk<com.nuvio.tv.domain.repository.AddonRepository>(relaxed = true)
        io.mockk.every { addons.getInstalledAddons() } returns kotlinx.coroutines.flow.flowOf(listOf(addon))
        val catalogs = io.mockk.mockk<com.nuvio.tv.domain.repository.CatalogRepository>()
        io.mockk.every {
            catalogs.getCatalog(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any())
        } answers {
            val group = arg<String>(3)
            val items = names[group].orEmpty().mapIndexed { i, n ->
                MetaPreview(
                    id = channelId(group, i), type = ContentType.TV, name = n, poster = null, posterShape = PosterShape.LANDSCAPE,
                    background = null, logo = null, description = null, releaseInfo = null, imdbRating = null, genres = emptyList()
                )
            }
            kotlinx.coroutines.flow.flowOf(
                com.nuvio.tv.core.network.NetworkResult.Success(
                    com.nuvio.tv.domain.model.CatalogRow(
                        addonId = addon.id, addonName = addon.name, addonBaseUrl = base, catalogId = group,
                        catalogName = group, type = ContentType.TV, items = items, hasMore = false
                    )
                )
            )
        }
        val streams = io.mockk.mockk<com.nuvio.tv.domain.repository.StreamRepository>(relaxed = true)
        io.mockk.coEvery { streams.getStreamsFromAddon(any(), any(), any()) } returns
            com.nuvio.tv.core.network.NetworkResult.Error("not in the preview")
        com.nuvio.tv.core.live.LiveChannels.onChannelStarted(
            com.nuvio.tv.core.live.LiveChannel(channelId("fb_today", 0), "tv", "LIVE · Everton v Liverpool", null, null, base)
        )
        context.getSharedPreferences("noble_live_screen", android.content.Context.MODE_PRIVATE).edit().clear().commit()
        com.nuvio.tv.core.live.LiveChannels.setLastGroup("$base|fb_today")
        val viewModel = com.nuvio.tv.ui.screens.live.LiveViewModel(context, addons, catalogs, streams)
        // The colour the app last wore (on the TV: Home's artwork); Live's background takes it on.
        com.nuvio.tv.ui.newlook.AmbientWashState.lastUrl = names("trend", "Weapons").first().backdropUrl

        val pill = show(menuOnTop = false, hideMenu = false, route = Screen.Live.route) {
            com.nuvio.tv.ui.screens.live.LiveScreen(viewModel = viewModel, onWatch = {})
        }
        settle(2500)
        shot("59-live-opens-focus-in-menu")
        // As on the TV: the menu opened Live, and Right goes into it, to the channel that's playing.
        rule.runOnUiThread { pill.requestFocus() }
        settle(300)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("60-live-opens-on-last-channel")
        // The categories are a row of pills over the guide (25 Dec redesign): Back from the guide goes up to them.
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        shot("61-live-back-to-categories")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 600)
        settle(1500)
        shot("62-live-premier-league")
        repeat(6) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 400) }
        settle(1500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1200)
        shot("63-live-4k-sports")
        // Moving through time: Right goes on a programme at a time; the two hours move along with it.
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 700)
        shot("65a-live-guide-next-programme")
        repeat(3) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 500) }
        settle(800)
        shot("65b-live-guide-later-tonight")
        // OK on a later programme sets a reminder: a bell in the guide, and the panel says so.
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1200)
        shot("66a-live-reminder-set")
        // Down keeps the time, as on Sky.
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        shot("66b-live-down-keeps-time")
        // Back comes back to now first; Back again goes out to the categories.
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        shot("67-live-back-to-now")
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        shot("64-live-back-to-groups")
        // Up from the categories reaches the preview; OK there goes full screen.
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 600)
        settle(600)
        shot("68-live-preview-focused")
        // OK: the preview grows to fill the screen (here there's no stream, so no picture).
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1500)
        shot("69-live-full-screen")
        // Down does nothing; Up opens the channel strip on the channel playing; Right moves along it.
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 500)
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 700)
        shot("69c-live-channel-strip")
        // Up again: the categories (Right picks the next one; Down comes back to its channels).
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 600)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("69d-live-strip-categories")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 600)
        shot("69e-live-strip-next-category-channels")
        // Back closes the strip; Back again shrinks the picture back into the Live screen.
        key(KeyEvent.KEYCODE_BACK, settleMs = 700)
        key(KeyEvent.KEYCODE_BACK, settleMs = 1200)
        shot("69b-live-back-from-full-screen")
        // Noble fork (Customise everywhere): hold OK on a channel: Hide; on the next: Move it down; on a group: Move.
        com.nuvio.tv.core.noble.Customise.init(context)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        holdOkKey()
        shot("99a-live-channel-hold-menu")
        runCatching { rule.onNodeWithText("Hide").performClick() }.onFailure { println("CUSTOMISE live hide: $it") }
        settle(900)
        shot("99b-live-channel-hidden-frosted")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 600)
        holdOkKey()
        runCatching { rule.onNodeWithText("Move").performClick() }.onFailure { println("CUSTOMISE live move: $it") }
        settle(600)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        shot("99c-live-channel-moving")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 600)
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        holdOkKey()
        runCatching { rule.onNodeWithText("Move").performClick() }.onFailure { println("CUSTOMISE group move: $it") }
        settle(600)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        shot("99d-live-group-moving")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 600)
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        shot("99e-live-done")
    }

    /** A UK channel's real logo, from the open tv-logos set (the channel's name shows where there isn't one). */
    private fun tvLogo(name: String): String =
        "https://raw.githubusercontent.com/tv-logo/tv-logos/main/countries/united-kingdom/" +
            name.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-') + "-uk.png"

    /** Holds OK on whatever has focus, as the remote does: OK down, OK repeating (a long press), then OK up. */
    private fun holdOkKey() {
        rule.runOnUiThread {
            val a = rule.activity
            val t = android.os.SystemClock.uptimeMillis()
            a.dispatchKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_CENTER, 0))
            a.dispatchKeyEvent(KeyEvent(t, t + 600, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DPAD_CENTER, 1, 0, 0, 0, KeyEvent.FLAG_LONG_PRESS))
        }
        settle(300)
        rule.runOnUiThread {
            val t = android.os.SystemClock.uptimeMillis()
            rule.activity.dispatchKeyEvent(KeyEvent(t, t + 700, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DPAD_CENTER, 0))
        }
        settle(800)
    }

    @Test
    fun `live tv - categories with groups inside, and start from the beginning`() {
        // Noble fork: the agreed categories (1 Dec). The addon names each row "Category › Group"; rows sharing a
        // category become one entry on the left, with the provider's groups as headings inside.
        val context = rule.activity.applicationContext
        com.nuvio.tv.core.live.LiveChannels.init(context)
        com.nuvio.tv.core.live.LiveGuide.init(context)
        val base = "https://iptv.example/addon"
        fun catalog(id: String, name: String) = com.nuvio.tv.domain.model.CatalogDescriptor(
            type = ContentType.TV, rawType = "tv", id = id, name = name,
            extra = listOf(com.nuvio.tv.domain.model.CatalogExtra("skip"))
        )
        val rows = listOf(
            "fb_pl" to "Football › Premier League", "fb_ucl" to "Football › Champions League",
            "fb_uel" to "Football › Europa League", "fb_ll" to "Football › La Liga", "fb_sa" to "Football › Serie A",
            "fb_uk" to "Football › UK Live Football",
            "lc_sky" to "Sports channels › Sky Sports", "lc_tnt" to "Sports channels › TNT Sports",
            "lc_skyp" to "Sports channels › Sky Sports+", "lc_prem" to "Sports channels › Premier Sports",
            "lc_dazn" to "Sports channels › DAZN", "lc_bein" to "Sports channels › beIN Sports",
            "lc_4k" to "4K › VIP 4K Ultra HD", "ch_4k" to "4K › 4K Sports",
            "lc_ev" to "Events & PPV › UK Live Events", "lc_ppv" to "Events & PPV › UK PPV",
            "lc_gen" to "UK TV › UK General", "lc_ent" to "UK TV › UK Entertainment",
            "lc_mov" to "Films › UK Movies", "lc_247" to "Films › UK 24/7",
            "lc_doc" to "Documentaries › UK Documentary", "lc_kid" to "Kids › UK Kids"
        )
        val addon = com.nuvio.tv.domain.model.Addon(
            id = "com.nabil.iptv", name = "My IPTV", version = "1.11.0", description = null, logo = null,
            baseUrl = base,
            catalogs = rows.map { (id, name) -> catalog(id, name) },
            types = listOf(ContentType.TV), resources = emptyList(), idPrefixes = listOf("xtl:")
        )
        com.nuvio.tv.core.live.LiveContent.updateInstalledAddons(listOf(addon))
        val names = mapOf(
            "fb_pl" to listOf("Everton v Liverpool", "Brighton v Fulham", "Chelsea v Spurs"),
            "fb_ucl" to listOf("Man City v Inter", "Real Madrid v Bayern"),
            "fb_uel" to listOf("Man Utd v Roma"),
            "fb_ll" to listOf("Barcelona v Girona"),
            "fb_sa" to listOf("Inter v Napoli"),
            "fb_uk" to listOf("Live Football 01", "Live Football 02"),
            "lc_sky" to listOf("Sky Sports Premier League", "Sky Sports Main Event", "Sky Sports Football", "Sky Sports F1"),
            "lc_tnt" to listOf("TNT Sports 1", "TNT Sports 2", "TNT Sports 3"),
            "lc_skyp" to listOf("Sky Sports+"),
            "lc_prem" to listOf("Premier Sports 1", "Premier Sports 2"),
            "lc_dazn" to listOf("DAZN 1"),
            "lc_bein" to listOf("beIN Sports 1", "beIN Sports 2"),
            "lc_4k" to listOf("Sky Sports F1 4K", "Canal+ 4K"),
            "ch_4k" to listOf("Sky Sports Premier League 4K", "TNT Sports Ultimate"),
            "lc_ev" to listOf("UK Event 1", "UK Event 2"),
            "lc_ppv" to listOf("Boxing PPV"),
            "lc_gen" to listOf("BBC One", "BBC Two", "ITV1", "Channel 4", "Channel 5", "BBC News"),
            "lc_ent" to listOf("Dave", "E4", "Sky Max", "TLC"),
            "lc_mov" to listOf("Sky Cinema Premiere", "Sky Cinema Action"),
            "lc_247" to listOf("24/7 Friends"),
            "lc_doc" to listOf("Nat Geo", "Discovery"),
            "lc_kid" to listOf("Boomerang", "Cartoon Network")
        )
        fun channelId(group: String, i: Int) = "xtl:$group:${1000 + i}"
        val now = System.currentTimeMillis() / 1000
        val shows = listOf(
            "Super Sunday: Everton v Liverpool", "Gladiators", "BBC News at Ten", "Monday Night Football",
            "Grand Designs", "The Chase"
        )
        names.forEach { (group, list) ->
            list.forEachIndexed { i, _ ->
                if (group.startsWith("fb_")) return@forEachIndexed // match channels: no guide
                val lengths = listOf(7200L, 3600L, 2700L, 3600L, 1800L, 5400L)
                var start = now - 2460 - i * 300L
                var k = 0
                val day = ArrayList<com.nuvio.tv.core.live.Programme>()
                while (start < now + 13 * 3600) {
                    val len = lengths[(k + i) % lengths.size]
                    day += com.nuvio.tv.core.live.Programme(
                        shows[(i + group.length + k) % shows.size],
                        if (k % 2 == 0) "Live coverage and the latest." else "The best bits, with the stars and the stories behind them.",
                        start, start + len
                    )
                    start += len
                    k++
                }
                com.nuvio.tv.core.live.LiveGuide.seedForPreview(channelId(group, i), day)
            }
        }
        // The provider keeps 2 days of Sky Sports, TNT Sports and the UK channels (checked on 1 Dec).
        listOf("lc_sky", "lc_tnt", "lc_gen").forEach { g ->
            names[g]!!.indices.forEach { i -> com.nuvio.tv.core.live.LiveGuide.seedRestartForPreview(channelId(g, i), 2) }
        }
        val addons = io.mockk.mockk<com.nuvio.tv.domain.repository.AddonRepository>(relaxed = true)
        io.mockk.every { addons.getInstalledAddons() } returns kotlinx.coroutines.flow.flowOf(listOf(addon))
        val catalogs = io.mockk.mockk<com.nuvio.tv.domain.repository.CatalogRepository>()
        io.mockk.every {
            catalogs.getCatalog(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any())
        } answers {
            val group = arg<String>(3)
            val items = names[group].orEmpty().mapIndexed { i, n ->
                MetaPreview(
                    id = channelId(group, i), type = ContentType.TV, name = n, poster = null, posterShape = PosterShape.LANDSCAPE,
                    background = null, logo = tvLogo(n), description = null, releaseInfo = null, imdbRating = null, genres = emptyList()
                )
            }
            kotlinx.coroutines.flow.flowOf(
                com.nuvio.tv.core.network.NetworkResult.Success(
                    com.nuvio.tv.domain.model.CatalogRow(
                        addonId = addon.id, addonName = addon.name, addonBaseUrl = base, catalogId = group,
                        catalogName = group, type = ContentType.TV, items = items, hasMore = false
                    )
                )
            )
        }
        val streams = io.mockk.mockk<com.nuvio.tv.domain.repository.StreamRepository>(relaxed = true)
        io.mockk.coEvery { streams.getStreamsFromAddon(any(), any(), any()) } returns
            com.nuvio.tv.core.network.NetworkResult.Error("not in the preview")
        val skyPl = com.nuvio.tv.core.live.LiveChannel(channelId("lc_sky", 0), "tv", "Sky Sports Premier League", null, null, base)
        com.nuvio.tv.core.live.LiveChannels.onChannelStarted(skyPl)
        context.getSharedPreferences("noble_live_screen", android.content.Context.MODE_PRIVATE).edit().clear().commit()
        com.nuvio.tv.core.live.LiveChannels.setLastGroup("$base|lc_sky")
        val viewModel = com.nuvio.tv.ui.screens.live.LiveViewModel(context, addons, catalogs, streams)
        com.nuvio.tv.ui.newlook.AmbientWashState.lastUrl = names("trend", "Weapons").first().backdropUrl

        val pill = show(menuOnTop = false, hideMenu = false, route = Screen.Live.route) {
            com.nuvio.tv.ui.screens.live.LiveScreen(
                viewModel = viewModel,
                onWatch = {},
                onWatchRecording = { _, _, _ -> },
                previewAudio = listOf("English", "Arabic"),
                previewHoldStreams = true
            )
        }
        settle(2500)
        rule.runOnUiThread { pill.requestFocus() }
        settle(300)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 1500)
        shot("80-live-categories-opens-on-sky-sports")
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        shot("81-live-categories-list")
        // Left to Football: the leagues are headings inside it.
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 600)
        settle(1500)
        shot("82-live-football-leagues-as-headings")
        // Right past Sports channels and 4K to UK TV.
        repeat(4) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 400) }
        settle(1500)
        shot("83-live-uk-tv")
        // Back to Sports channels, into the guide on Sky Sports Premier League (playing in the preview).
        repeat(3) { key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 400) }
        settle(1500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1200)
        // The programme on Sky Sports Premier League started 41 minutes ago and the provider keeps it: a rewind mark in
        // the guide and "Hold OK · Watch from the start" in the panel. OK alone plays live.
        shot("84-live-rewind-mark-and-hold-ok-hint")
        // Hold OK: the small menu, From the start (in focus) and Add to Favourites.
        rule.onRoot().performKeyInput {
            keyDown(Key(KeyEvent.KEYCODE_DPAD_CENTER))
            advanceEventTime(900)
            keyUp(Key(KeyEvent.KEYCODE_DPAD_CENTER))
        }
        settle(1200)
        shot("85-live-hold-ok-menu")
        // Back closes the menu; OK on the channel in the preview goes full screen; Up opens the channel strip there,
        // on Sky Sports Premier League (with its guide: the programme's times and how far through).
        key(KeyEvent.KEYCODE_BACK, settleMs = 700)
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1500)
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 1500)
        shot("86-live-channel-strip-with-guide")
        // Noble fork (25 Dec TV test): hold OK > From the start, then Up should open the strip over the recording.
        key(KeyEvent.KEYCODE_BACK, settleMs = 700)
        key(KeyEvent.KEYCODE_BACK, settleMs = 1500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 600)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        holdOkKey()
        shot("87a-live-hold-menu-from-start")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 2500)
        shot("87b-live-from-start-full-screen")
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 1500)
        shot("87c-live-from-start-up-opens-strip")
        // Noble fork (25 Dec rewind, signed off 15:43). The strip's top row: Up to the categories, Up again to Audio.
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 500)
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 900)
        shot("88a-live-strip-top-row-audio")
        // OK on Audio: the channel's sound tracks, just above the button.
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 900)
        shot("88b-live-strip-audio-list")
        // Back closes only the list; Down twice back to the channels, then along to the right: every tile keeps its
        // height, and the guide loads for the tiles on screen.
        composeKey(KeyEvent.KEYCODE_BACK, settleMs = 600)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 400)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 600)
        repeat(9) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 250) }
        settle(1500)
        shot("88c-live-strip-scrolled-right")
        // Back closes the strip. Sky Sports Main Event, 10 minutes behind live (as if picked on the timeline; the
        // channels don't play in the preview). OK pauses (the timeline stays up while it's paused); OK plays on.
        composeKey(KeyEvent.KEYCODE_BACK, settleMs = 1000)
        rule.runOnUiThread {
            val mainEvent = viewModel.uiState.value.channels.first { it.id == channelId("lc_sky", 1) }
            val on = com.nuvio.tv.core.live.LiveGuide.nowAndNext(mainEvent.id).first!!
            viewModel.watchFrom(mainEvent, on, System.currentTimeMillis() / 1000 - on.start - 600)
        }
        settle(1500)
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1200)
        shot("88d-live-paused")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1200)
        // Left, tapped: the marker moves back (faster the more you tap) and nothing loads yet.
        repeat(6) { key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 80) }
        settle(200)
        shot("88e-live-timeline-marker")
        // A second after the last tap it plays from there; then Right held: straight to LIVE.
        settle(2500)
        holdKey(KeyEvent.KEYCODE_DPAD_RIGHT)
        shot("88f-live-timeline-live-selected")
    }
    @Test
    fun `iptv collection - match tiles, kick-off, stadium and live score`() {
        // Noble fork: the IPTV collection as Discover: matches are the tiles; the big panel on the left shows the
        // kick-off, the stadium, and the live score. OK on a match not on yet sets a reminder.
        val context = rule.activity.applicationContext
        com.nuvio.tv.core.live.LiveGuide.init(context)
        context.getSharedPreferences("noble_live_guide", android.content.Context.MODE_PRIVATE).edit().clear().commit()
        val base = "https://iptv.example/addon"
        val addon = com.nuvio.tv.domain.model.Addon(
            id = "com.nabil.iptv", name = "My IPTV", version = "1.11.0", description = null, logo = null,
            baseUrl = base, catalogs = emptyList(),
            types = listOf(ContentType.TV), resources = emptyList(), idPrefixes = listOf("xtl:")
        )
        com.nuvio.tv.core.live.LiveContent.updateInstalledAddons(listOf(addon))
        val now = java.time.Instant.now()
        val today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/London"))
        fun at(daysAhead: Long, h: Int, m: Int) = today.plusDays(daysAhead).atTime(h, m)
            .atZone(java.time.ZoneId.of("Europe/London")).toInstant().toString()
        val art = names("trend", "Weapons", "Sinners", "F1", "Dune", "Oppenheimer", "Barbie")
        // Real competition logos, as the addon sends them (ESPN's scoreboard, fetched on the build machine).
        val compLogos = mapOf(
            "Premier League" to "eng.1", "UEFA Champions League" to "uefa.champions", "Carabao Cup" to "eng.league_cup",
            "FA Cup" to "eng.fa", "La Liga" to "esp.1", "Bundesliga" to "ger.1", "UEFA Europa League" to "uefa.europa",
            "Europa League" to "uefa.europa"
        ).mapValues { EspnArt.leagueLogo(it.value) }
        EspnArt.saveCrest("manchester-united", "https://a.espncdn.com/i/teamlogos/soccer/500/360.png")
        fun match(i: Int, name: String, comp: String, venue: String, released: String, status: String? = null) = MetaPreview(
            id = "xtl:fb_my:${2000 + i}", type = ContentType.TV, rawType = "tv", name = name,
            // As the addon sends it: a poster link carrying both clubs' crests (h, a).
            poster = name.split(" vs ").let { t ->
                "$base/poster.svg?h=" + java.net.URLEncoder.encode(EspnArt.crest(t[0]).orEmpty(), "UTF-8") +
                    "&a=" + java.net.URLEncoder.encode(EspnArt.crest(t.getOrElse(1) { "" }).orEmpty(), "UTF-8")
            },
            posterShape = PosterShape.POSTER,
            background = art[i % art.size].backdropUrl, logo = compLogos[comp],
            description = "$comp · $venue", releaseInfo = null, imdbRating = null, genres = emptyList(),
            released = released, status = status
        )
        val todayItems = listOf(
            match(0, "Newcastle United vs Manchester United", "Premier League", "St James' Park",
                now.minusSeconds(63 * 60).toString(), "LIVE 63' · 1–1"),
            match(1, "Coventry City vs Ipswich Town", "Premier League", "Coventry Building Society Arena", at(0, 20, 0)),
            match(2, "Real Madrid vs Manchester City", "UEFA Champions League", "Santiago Bernabéu", at(0, 20, 0)),
            match(3, "Arsenal vs Crystal Palace", "Carabao Cup", "Emirates Stadium", at(0, 19, 45)),
            match(4, "Espanyol vs Getafe", "La Liga", "RCDE Stadium", at(0, 20, 0)),
            match(5, "Brentford vs Arsenal", "Premier League", "Gtech Community Stadium", at(1, 19, 30)),
            match(6, "Liverpool vs Sunderland", "Premier League", "Anfield", at(1, 20, 0)),
            match(10, "Chelsea vs Aston Villa", "FA Cup", "Stamford Bridge", at(1, 20, 0)),
            match(11, "Bayern Munich vs Dortmund", "Bundesliga", "Allianz Arena", at(1, 17, 30)),
            match(12, "Aston Villa vs Lyon", "UEFA Europa League", "Villa Park", at(1, 20, 0))
        )
        val manUtd = listOf(
            todayItems[0],
            match(7, "Manchester United vs West Ham United", "Premier League", "Old Trafford", at(4, 20, 0)),
            match(8, "Manchester United vs Roma", "Europa League", "Old Trafford", at(9, 20, 0)),
            match(9, "Aston Villa vs Manchester United", "Premier League", "Villa Park", at(12, 16, 30))
        )
        fun row(id: String, name: String, items: List<MetaPreview>) = com.nuvio.tv.domain.model.CatalogRow(
            addonId = addon.id, addonName = addon.name, addonBaseUrl = base, catalogId = id, catalogName = name,
            type = ContentType.TV, items = items, hasMore = false
        )
        // Today's Games is a folder with one source, as on the TV: the list arrives a moment after the screen opens.
        val tabs = listOf(
            com.nuvio.tv.ui.screens.collection.FolderTab(label = "Today's Games", rawType = "tv", catalogRow = null, isLoading = true)
        )
        val state = MutableStateFlow(
            com.nuvio.tv.ui.screens.collection.FolderDetailUiState(
                folder = com.nuvio.tv.domain.model.CollectionFolder(id = "today", title = "Today's Games", coverEmoji = "📅"),
                collectionTitle = "IPTV",
                viewMode = com.nuvio.tv.domain.model.FolderViewMode.TABBED_GRID,
                catalogTypeSuffixEnabled = false,
                tabs = tabs,
                selectedTabIndex = 0,
                isLoading = false
            )
        )
        val vm = io.mockk.mockk<com.nuvio.tv.ui.screens.collection.FolderDetailViewModel>(relaxed = true)
        io.mockk.every { vm.uiState } returns state
        io.mockk.every { vm.tabFocusIndex } returns mutableMapOf()
        val tracker = io.mockk.mockk<com.nuvio.tv.ui.screens.browse.FocusedDetailsTracker>(relaxed = true)
        io.mockk.every { tracker.details } returns MutableStateFlow(null)
        io.mockk.every { vm.focusedDetails } returns tracker
        val options = io.mockk.mockk<com.nuvio.tv.ui.components.posteroptions.PosterOptionsController>(relaxed = true)
        io.mockk.every { options.state } returns MutableStateFlow(com.nuvio.tv.ui.components.posteroptions.PosterOptionsState())
        io.mockk.every { vm.posterOptions } returns options
        io.mockk.every { vm.selectTab(any()) } answers { state.value = state.value.copy(selectedTabIndex = firstArg()) }

        show(menuOnTop = false, hideMenu = false, route = Screen.Home.route) {
            com.nuvio.tv.ui.screens.collection.FolderDetailScreen(
                viewModel = vm,
                onNavigateToDetail = { _, _, _ -> },
                onBack = {}
            )
        }
        settle(800)
        // The matches arrive after the screen has opened (the first-open case that left the panel empty).
        state.value = state.value.copy(
            tabs = listOf(state.value.tabs[0].copy(catalogRow = row("fb_today", "Today's Games", todayItems), isLoading = false))
        )
        settle(2500)
        // Opens on the first match, panel filled: Newcastle v Man United, live, in Premier League colours.
        shot("86-iptv-first-open-panel-filled")
        // Right twice: Real Madrid v Man City, Champions League colours.
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        shot("87-iptv-champions-league")
        // Right: Arsenal v Crystal Palace, Carabao Cup colours.
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        shot("88-iptv-carabao-cup")
        // Down a row: the rest of the competitions (FA Cup, Bundesliga, Europa League).
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        shot("89-iptv-more-competitions")
    }
    @Test
    fun `calendar page title`() {
        // Noble fork: the page template on Calendar (title top left, List / Month on the right).
        val vm = io.mockk.mockk<com.nuvio.tv.ui.screens.calendar.CalendarViewModel>(relaxed = true)
        io.mockk.every { vm.uiState } returns MutableStateFlow(
            com.nuvio.tv.ui.screens.calendar.CalendarUiState(loaded = true, refreshing = false)
        )
        show(menuOnTop = false, hideMenu = false, route = Screen.Calendar.route) {
            com.nuvio.tv.ui.screens.calendar.CalendarScreen(viewModel = vm, onOpenShow = { _, _, _, _ -> })
        }
        settle(2000)
        shot("70-calendar-page")
    }

    // ---------------------------------------------------------------------------------------------------------
    // Approved by Nabil 23 Dec: Mosaic letter profile pictures, Watchlist badge, calendar stars.
    // ---------------------------------------------------------------------------------------------------------

    @Test
    fun `design preview - calendar month with big-day stars`() {
        val today = java.time.LocalDate.now()
        val first = today.withDayOfMonth(1)
        fun ep(season: Int, episode: Int, day: java.time.LocalDate, type: String? = null) =
            com.nuvio.tv.core.calendar.CalendarEpisode(season, episode, "Episode $episode", day, SYNOPSIS, 52, null, type)
        fun showOn(id: String, title: String, e: com.nuvio.tv.core.calendar.CalendarEpisode) =
            com.nuvio.tv.core.calendar.CalendarShow(
                id = id, title = title, poster = art("poster", id, title), backdrop = art("backdrop", id, title),
                status = com.nuvio.tv.core.calendar.CalendarStatus.RETURNING, next = e, last = null, network = "Apple TV+",
                seasons = e.season, genre = "Drama", addonBaseUrl = null, tmdbId = null, fetchedAt = 1L
            )
        val len = today.lengthOfMonth()
        fun d(n: Int) = first.plusDays(((n - 1).coerceAtMost(len - 1)).toLong())
        val shows = listOf(
            showOn("cal:1", "Severance", ep(3, 1, d(4))),
            showOn("cal:2", "Slow Horses", ep(6, 3, d(9))),
            showOn("cal:3", "The Pitt", ep(2, 15, d(13), type = "finale")),
            showOn("cal:4", "Alien: Earth", ep(1, 1, d(18))),
            showOn("cal:5", "Wednesday", ep(3, 4, d(22))),
            showOn("cal:6", "Andor", ep(3, 1, d(27)))
        )
        val state = com.nuvio.tv.ui.screens.calendar.CalendarViewModel.build(
            com.nuvio.tv.core.calendar.CalendarRepository.Snapshot(shows = shows, followed = shows.size, loaded = true),
            first
        ).copy(today = today)
        val vm = io.mockk.mockk<com.nuvio.tv.ui.screens.calendar.CalendarViewModel>(relaxed = true)
        io.mockk.every { vm.uiState } returns MutableStateFlow(state)
        show(menuOnTop = false, hideMenu = false, route = Screen.Calendar.route) {
            com.nuvio.tv.ui.screens.calendar.CalendarScreen(viewModel = vm, onOpenShow = { _, _, _, _ -> }, startInMonth = true)
        }
        settle(2000)
        shot("100c-calendar-month-stars")
    }

    @Test
    fun `design preview - in your watchlist badge on Home`() {
        libraryLookup = { id -> id.endsWith(":2") || id.endsWith(":4") || id.endsWith(":5") }
        try {
            show(menuOnTop = false, hideMenu = false)
            settle(2500)
            key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
            key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
            key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 400)
            shot("100b-watchlist-badge-home")
        } finally {
            libraryLookup = null
        }
    }

    @Test
    fun `design preview - profile pictures`() {
        data class P(val name: String, val hex: String)
        val people = listOf(
            P("Nabil", "#1E88E5"),
            P("Mum", "#E53935"),
            P("Guest", "#43A047"),
            P("Kids", "#FB8C00")
        )
        rule.setContent {
            NuvioTheme(appTheme = previewTheme) {
                Box(
                    Modifier.fillMaxSize().background(
                        androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color(0xFF0E1E5C), Color(0xFF070F33)))
                    )
                ) {
                    androidx.compose.foundation.layout.Column(
                        Modifier.fillMaxSize().padding(start = 80.dp, top = 40.dp),
                        verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(22.dp)
                    ) {
                        @Composable
                        fun RowOf(label: String, avatar: @Composable (P, Boolean) -> Unit) {
                            androidx.compose.foundation.layout.Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                                androidx.tv.material3.Text(
                                    label, color = Color(0xFFF4EFE4), fontSize = 20.sp,
                                    fontFamily = com.nuvio.tv.ui.theme.Mosaic.TitleFamily,
                                    modifier = Modifier.width(230.dp)
                                )
                                people.forEachIndexed { i, p ->
                                    androidx.compose.foundation.layout.Column(
                                        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally,
                                        modifier = Modifier.width(170.dp)
                                    ) {
                                        avatar(p, i == 1)
                                        androidx.tv.material3.Text(
                                            p.name, color = if (i == 1) Color.White else Color(0xFFB8BED6), fontSize = 16.sp,
                                            modifier = Modifier.padding(top = 8.dp)
                                        )
                                    }
                                }
                            }
                        }
                        RowOf("Profiles") { p, f ->
                            com.nuvio.tv.ui.components.ProfileAvatarCircle(p.name, p.hex, size = 110.dp, isSelected = f)
                        }
                    }
                }
            }
        }
        settle(1000)
        shot("100a-profile-pictures")
    }

    @Test
    fun `settings page title`() {
        // Noble fork: the page template on Settings (a "Settings" title over the sections).
        val profiles = io.mockk.mockk<com.nuvio.tv.ui.screens.settings.ProfileSettingsViewModel>(relaxed = true)
        io.mockk.every { profiles.isPrimaryProfileActive } returns MutableStateFlow(true)
        val experience = io.mockk.mockk<com.nuvio.tv.ui.screens.settings.ExperienceModeSettingsViewModel>(relaxed = true)
        io.mockk.every { experience.mode } returns kotlinx.coroutines.flow.flowOf(null)
        show(menuOnTop = false, hideMenu = false, route = Screen.Settings.route) {
            com.nuvio.tv.ui.screens.settings.SettingsScreen(
                showBuiltInHeader = false,
                profileViewModel = profiles,
                experienceModeViewModel = experience,
                previewStartCategory = "ACCESSIBILITY"
            )
        }
        settle(2500)
        shot("71-settings-page")
        // Noble fork (1 Dec): the rail in the usual TV order; Accessibility (Mum mode) near the end.
    }

    @Test
    fun `appearance theme picker`() {
        // Noble fork (noble.23 test): Appearance is one choice, the Mosaic theme (5 tiles).
        show(menuOnTop = false, hideMenu = false, route = Screen.Settings.route) {
            Box(Modifier.fillMaxSize().padding(start = 120.dp, top = 60.dp, end = 60.dp)) {
                androidx.compose.foundation.layout.Column(
                    verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(14.dp)
                ) {
                    com.nuvio.tv.ui.screens.settings.SettingsDetailHeader(
                        title = "Appearance",
                        subtitle = "One choice changes the colours, app icon, TV banner and intros"
                    )
                    com.nuvio.tv.ui.screens.settings.SettingsGroupCard(modifier = Modifier.fillMaxWidth()) {
                        com.nuvio.tv.ui.screens.settings.MosaicThemePicker(
                            selected = previewTheme,
                            names = { it.displayName },
                            onSelect = {},
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }
            }
        }
        settle(1500)
        shot("75-appearance-themes")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 700)
        shot("75b-appearance-themes-focus-moved")
    }

    @Test
    fun `content and discovery page`() {
        // Noble fork (noble.23 test): Sources, Highlights and Default highlights; one row per setting.
        val beta = io.mockk.mockk<com.nuvio.tv.ui.screens.settings.BetaPerformanceSettingsViewModel>(relaxed = true)
        io.mockk.every { beta.settings } returns MutableStateFlow(com.nuvio.tv.data.local.BetaPerformanceSettings())
        show(menuOnTop = false, hideMenu = false, route = Screen.Settings.route) {
            Box(Modifier.fillMaxSize().padding(start = 120.dp, top = 60.dp, end = 60.dp, bottom = 40.dp)) {
                com.nuvio.tv.ui.screens.settings.ContentDiscoverySettingsContent(
                    onNavigateToAddons = {},
                    onNavigateToPlugins = {},
                    onNavigateToCatalogOrder = {},
                    onNavigateToCollections = {},
                    showPlugins = false,
                    showHomeLayout = true,
                    initialFocusRequester = null,
                    highlightsViewModel = beta
                )
            }
        }
        settle(1500)
        shot("76-content-discovery")
    }

    @Test
    fun `addons page`() {
        // Noble fork (noble.23 test): one line per add-on, no web address, one More button.
        fun addon(name: String, version: String, description: String, enabled: Boolean = true) =
            com.nuvio.tv.domain.model.Addon(
                id = name, name = name, version = version, description = description, logo = null,
                baseUrl = "https://example.invalid/$name", catalogs = emptyList(),
                types = listOf(com.nuvio.tv.domain.model.ContentType.MOVIE, com.nuvio.tv.domain.model.ContentType.SERIES),
                resources = emptyList(), enabled = enabled
            )
        val vm = io.mockk.mockk<com.nuvio.tv.ui.screens.addon.AddonManagerViewModel>(relaxed = true)
        io.mockk.every { vm.uiState } returns MutableStateFlow(
            com.nuvio.tv.ui.screens.addon.AddonManagerUiState(
                installedAddons = listOf(
                    addon("AIOStreams", "2.6.1", "Custom AIOStreams with advanced filtering and smart sorting for every source."),
                    addon("AIOMetadata", "4.1.0", "A metadata addon for power users, using TMDB, TVDB, TVMaze and more."),
                    addon("Cinemeta", "3.0.0", "The official metadata addon.", enabled = false)
                )
            )
        )
        io.mockk.every { vm.experienceMode } returns kotlinx.coroutines.flow.flowOf(com.nuvio.tv.domain.model.ExperienceMode.ADVANCED)
        io.mockk.every { vm.isReadOnly } returns false
        io.mockk.every { vm.webConfigMode(any()) } returns com.nuvio.tv.core.server.AddonWebConfigMode.entries.first()
        show(menuOnTop = false, hideMenu = true, route = Screen.Settings.route) {
            com.nuvio.tv.ui.screens.addon.AddonManagerScreen(viewModel = vm)
        }
        settle(1500)
        shot("77-addons")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 700)
        shot("77b-addons-installed")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 700)
        shot("77c-addons-list")
    }

    /**
     * Noble fork (design mock, 2 Dec 2026): customising Home. Hold OK on a collection tile to start; a tile can be moved
     * or hidden; hidden tiles show frosted with a hidden mark while customising and are gone otherwise. Drawn with the
     * real collection tiles; the customise layer itself is a mock until Nabil signs it off.
     */
    @Test
    fun `home customise - move and hide collection tiles`() {
        val names = listOf("Netflix", "Prime Video", "Disney+", "Max", "Apple TV+", "Hulu")
        val tiles = names.mapIndexed { i, name -> mockFolder("studios", "Streaming Services", i, name) }
        val sports = listOf("Football", "F1", "Tennis", "Boxing").mapIndexed { i, name -> mockFolder("sports", "Sports", i, name) }
        var step by mutableStateOf(CustomiseStep(order = names.indices.toList()))
        show(menuOnTop = false, hideMenu = false) {
            CustomiseMock(step, tiles, sports)
        }
        settle(1500); shot("92a-home-collection-row")
        step = CustomiseStep(order = names.indices.toList(), customising = true, focus = 1, hidden = setOf(2), actions = listOf("Move", "Hide"))
        settle(800); shot("92b-hold-ok-customise")
        step = CustomiseStep(order = listOf(1, 0, 2, 3, 4, 5), customising = true, focus = 1, hidden = setOf(2), lifted = true)
        settle(800); shot("92c-moving-a-tile")
        step = CustomiseStep(order = listOf(1, 0, 2, 3, 4, 5), customising = true, focus = 2, hidden = setOf(2), actions = listOf("Move", "Show"))
        settle(800); shot("92d-hidden-tile-focused")
        step = CustomiseStep(order = listOf(1, 0, 3, 4, 5), focus = 1)
        settle(800); shot("92e-done-hidden-tile-gone")
    }

    private data class CustomiseStep(
        val order: List<Int>,
        val customising: Boolean = false,
        val focus: Int = 1,
        val hidden: Set<Int> = emptySet(),
        val lifted: Boolean = false,
        val actions: List<String>? = null
    )

    private fun mockFolder(collection: String, title: String, i: Int, name: String) = ModernCarouselItem(
        key = "$collection$i", title = name, subtitle = null, imageUrl = art("folder", "$collection$i", name),
        heroPreview = HeroPreview(
            title = name, logo = null, description = null, contentTypeText = null, yearText = null, imdbText = null,
            genres = emptyList<String>().asStable(), poster = null, backdrop = art("backdrop", "$collection$i", name), imageUrl = null
        ),
        payload = ModernPayload.CollectionFolder(
            focusKey = "$collection$i", collectionId = collection, collectionTitle = title, folderId = "$collection$i",
            posterShape = PosterShape.LANDSCAPE, focusGlowEnabled = false, focusGifEnabled = false,
            focusGifUrl = null, heroBackdropUrl = null, heroVideoUrl = null, titleLogoUrl = null
        )
    )

    @Composable
    private fun CustomiseMock(step: CustomiseStep, tiles: List<ModernCarouselItem>, sports: List<ModernCarouselItem>) {
        val gold = com.nuvio.tv.ui.theme.Mosaic.Gold
        val cream = com.nuvio.tv.ui.theme.Mosaic.Cream
        val tileW = 317.dp
        val tileH = 178.dp
        val start = 106.dp
        val focus = remember { FocusRequester() }
        Box(Modifier.fillMaxSize().mosaicSpotlight()) {
        androidx.compose.foundation.layout.Column(Modifier.fillMaxSize().graphicsLayer { translationY = -120.dp.toPx() }) {
            // The row above, stepped back.
            androidx.compose.material3.Text(
                "Sports", color = Color.White.copy(alpha = 0.55f), fontSize = 17.sp,
                fontWeight = androidx.compose.ui.text.font.FontWeight.Medium, modifier = Modifier.padding(start = start)
            )
            androidx.compose.foundation.layout.Row(
                Modifier.padding(start = start, top = 12.dp).graphicsLayer { alpha = if (step.customising) 0.35f else 0.6f },
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)
            ) {
                sports.forEach { CollectionTile(it, tileW, tileH, false, {}, {}) }
            }
            androidx.compose.foundation.layout.Spacer(Modifier.height(30.dp))
            androidx.compose.foundation.layout.Row(
                Modifier.padding(start = start, end = 24.dp).height(30.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                androidx.compose.material3.Text(
                    "Streaming Services", color = Color.White, fontSize = 17.sp,
                    fontWeight = androidx.compose.ui.text.font.FontWeight.Medium
                )
                if (step.customising) {
                    androidx.compose.foundation.layout.Spacer(Modifier.width(14.dp))
                    Box(
                        Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(50))
                            .background(gold.copy(alpha = 0.16f))
                            .border(1.dp, gold.copy(alpha = 0.6f), androidx.compose.foundation.shape.RoundedCornerShape(50))
                            .padding(horizontal = 12.dp, vertical = 4.dp)
                    ) {
                        androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                            androidx.compose.material3.Icon(
                                androidx.compose.material.icons.Icons.Default.Edit, null, tint = gold, modifier = Modifier.size(14.dp)
                            )
                            androidx.compose.foundation.layout.Spacer(Modifier.width(6.dp))
                            androidx.compose.material3.Text("Customising", color = gold, fontSize = 12.sp, letterSpacing = 1.sp)
                        }
                    }
                }
            }
            androidx.compose.foundation.layout.Spacer(Modifier.height(10.dp))
            androidx.compose.foundation.layout.Row(
                Modifier.padding(start = start).height(tileH + 70.dp),
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(if (step.lifted) 22.dp else 10.dp)
            ) {
                step.order.forEach { index ->
                    val item = tiles[index]
                    val isFocus = index == step.focus
                    val hidden = index in step.hidden
                    androidx.compose.foundation.layout.Column {
                        Box(
                            Modifier.size(tileW, tileH).graphicsLayer {
                                if (isFocus && (step.lifted || step.actions != null)) {
                                    val s = if (step.lifted) 1.07f else 1.03f
                                    scaleX = s; scaleY = s
                                    translationY = if (step.lifted) -8.dp.toPx() else 0f
                                }
                            }
                        ) {
                            val realFocus = isFocus && step.actions == null
                            CollectionTile(
                                item, tileW, tileH, realFocus, {}, {},
                                modifier = if (realFocus) Modifier.focusRequester(focus) else Modifier
                            )
                            val shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp)
                            if (hidden && step.customising) {
                                // Frosted: the picture stays faintly visible under a milky veil, with the hidden mark.
                                Box(
                                    Modifier.matchParentSize().clip(shape)
                                        .background(Color(0xFF0A1022).copy(alpha = 0.55f))
                                        .background(Color.White.copy(alpha = 0.14f))
                                        .border(1.dp, Color.White.copy(alpha = 0.25f), shape),
                                    contentAlignment = Alignment.Center
                                ) {
                                    androidx.compose.foundation.layout.Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        Box(
                                            Modifier.size(52.dp).clip(androidx.compose.foundation.shape.CircleShape)
                                                .background(Color.Black.copy(alpha = 0.45f)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            androidx.compose.material3.Icon(
                                                androidx.compose.material.icons.Icons.Default.VisibilityOff, null,
                                                tint = cream, modifier = Modifier.size(28.dp)
                                            )
                                        }
                                        androidx.compose.material3.Text(
                                            "Hidden", color = cream, fontSize = 13.sp,
                                            modifier = Modifier.padding(top = 6.dp)
                                        )
                                    }
                                }
                            }
                            if (isFocus && step.actions != null) {
                                Box(Modifier.matchParentSize().border(2.dp, gold, shape))
                            }
                            if (isFocus && step.lifted) {
                                Box(Modifier.matchParentSize().border(3.dp, gold, shape))
                                listOf(Alignment.CenterStart to androidx.compose.material.icons.Icons.Filled.ChevronLeft,
                                    Alignment.CenterEnd to androidx.compose.material.icons.Icons.Filled.ChevronRight).forEach { (align, icon) ->
                                    Box(
                                        Modifier.align(align)
                                            .graphicsLayer { translationX = (if (align == Alignment.CenterStart) -18 else 18).dp.toPx() }
                                            .size(34.dp).clip(androidx.compose.foundation.shape.CircleShape).background(gold),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        androidx.compose.material3.Icon(icon, null, tint = Color(0xFF0A1640), modifier = Modifier.size(26.dp))
                                    }
                                }
                            }
                        }
                        if (isFocus && step.actions != null) {
                            androidx.compose.foundation.layout.Row(
                                Modifier.padding(top = 14.dp),
                                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)
                            ) {
                                step.actions.forEachIndexed { i, label ->
                                    val first = i == 0
                                    val icon = when (label) {
                                        "Move" -> androidx.compose.material.icons.Icons.Default.SwapHoriz
                                        "Hide" -> androidx.compose.material.icons.Icons.Default.VisibilityOff
                                        else -> androidx.compose.material.icons.Icons.Default.Visibility
                                    }
                                    val pill = androidx.compose.foundation.shape.RoundedCornerShape(50)
                                    androidx.compose.foundation.layout.Row(
                                        Modifier.clip(pill)
                                            .background(if (first) gold else Color.White.copy(alpha = 0.10f))
                                            .border(1.dp, if (first) gold else Color.White.copy(alpha = 0.18f), pill)
                                            .padding(horizontal = 16.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        val c = if (first) Color(0xFF0A1640) else Color.White
                                        androidx.compose.material3.Icon(icon, null, tint = c, modifier = Modifier.size(18.dp))
                                        androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                                        androidx.compose.material3.Text(label, color = c, fontSize = 14.sp,
                                            fontWeight = androidx.compose.ui.text.font.FontWeight.Medium)
                                    }
                                }
                            }
                        } else if (isFocus && !step.customising) {
                            androidx.compose.material3.Text(
                                "Collection  ·  Streaming Services", color = Color.White.copy(alpha = 0.7f), fontSize = 13.sp,
                                modifier = Modifier.padding(top = 14.dp)
                            )
                        }
                    }
                }
            }
        }
        if (step.customising) {
            Box(Modifier.fillMaxSize().padding(top = 26.dp, end = 32.dp), contentAlignment = Alignment.TopEnd) {
                val hints = if (step.lifted) listOf("◀ ▶" to "Move", "OK" to "Drop") else listOf("OK" to "Options", "Back" to "Done")
                androidx.compose.foundation.layout.Row(
                    Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(50))
                        .background(Color(0xFF0A1022).copy(alpha = 0.8f))
                        .border(1.dp, Color.White.copy(alpha = 0.12f), androidx.compose.foundation.shape.RoundedCornerShape(50))
                        .padding(horizontal = 20.dp, vertical = 9.dp),
                    horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(22.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    hints.forEach { (k, label) ->
                        androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(6.dp))
                                    .background(Color.White.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 2.dp)
                            ) { androidx.compose.material3.Text(k, color = cream, fontSize = 12.sp) }
                            androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                            androidx.compose.material3.Text(label, color = Color.White.copy(alpha = 0.85f), fontSize = 13.sp)
                        }
                    }
                }
            }
        }
        }
        LaunchedEffect(step) { runCatching { focus.requestFocus() } }
    }

    /**
     * Noble fork (design mock, 2 Dec 2026): customising inside a collection. Hold OK on any card to customise the
     * folder; each row can be moved or hidden; hidden rows show frosted while customising and are gone otherwise.
     */
    @Test
    fun `collection customise - hide rows inside a folder`() {
        val rows = listOf("Popular", "Action", "Action & Adventure", "Shonen", "Romance", "Fantasy")
        val posters = listOf("Solo Leveling", "Frieren", "Jujutsu Kaisen", "Dandadan", "Kaiju No. 8", "Blue Lock", "Spy x Family")
        var step by mutableStateOf(FolderStep())
        show(menuOnTop = false, hideMenu = false) { FolderCustomiseMock(step, rows, posters) }
        settle(1500); shot("93a-folder-rows")
        step = FolderStep(customising = true, focus = 2, hidden = setOf(1), actions = listOf("Hide row", "Move"))
        settle(800); shot("93b-folder-hold-ok-customise")
        step = FolderStep(customising = true, focus = 2, hidden = setOf(1, 2))
        settle(800); shot("93c-folder-row-hidden")
        step = FolderStep(customising = false, focus = 3, hidden = setOf(1, 2))
        settle(800); shot("93d-folder-done")
    }

    private data class FolderStep(
        val customising: Boolean = false,
        val focus: Int = 1,
        val hidden: Set<Int> = emptySet(),
        val actions: List<String>? = null
    )

    @Composable
    private fun FolderCustomiseMock(step: FolderStep, rows: List<String>, posters: List<String>) {
        val gold = com.nuvio.tv.ui.theme.Mosaic.Gold
        val cream = com.nuvio.tv.ui.theme.Mosaic.Cream
        val start = 106.dp
        val pw = 100.dp
        val ph = 146.dp
        val focus = remember { FocusRequester() }
        Box(Modifier.fillMaxSize().mosaicSpotlight()) {
            androidx.compose.foundation.layout.Column(Modifier.fillMaxSize().padding(top = 28.dp)) {
                androidx.compose.material3.Text(
                    "Crunchyroll", color = Color.White, fontSize = 30.sp,
                    fontFamily = com.nuvio.tv.ui.theme.Mosaic.TitleFamily, modifier = Modifier.padding(start = start)
                )
                androidx.compose.material3.Text(
                    if (step.customising) "Customising this collection" else "Anime  ·  ${rows.size - if (step.customising) 0 else step.hidden.size} rows",
                    color = if (step.customising) gold else Color.White.copy(alpha = 0.6f), fontSize = 13.sp,
                    modifier = Modifier.padding(start = start, top = 2.dp, bottom = 14.dp)
                )
                val visible = rows.indices.filter { step.customising || it !in step.hidden }
                visible.dropWhile { step.customising && it < 1 }.forEach { r ->
                    val hidden = r in step.hidden
                    val isFocus = r == step.focus
                    if (hidden) {
                        // A hidden row folds to a frosted strip: its name, the hidden mark and a faint look at the cards.
                        val shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp)
                        Box(
                            Modifier.padding(start = start, end = 40.dp, bottom = 14.dp).fillMaxWidth().height(64.dp)
                                .clip(shape)
                        ) {
                            androidx.compose.foundation.layout.Row(
                                Modifier.graphicsLayer { alpha = 0.35f }.padding(start = 300.dp),
                                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp)
                            ) {
                                posters.take(5).forEachIndexed { i, p ->
                                    CollectionTile(mockFolder("h$r", rows[r], i, p), pw, ph, false, {}, {})
                                }
                            }
                            Box(
                                Modifier.matchParentSize()
                                    .background(Color(0xFF0A1022).copy(alpha = 0.55f))
                                    .background(Color.White.copy(alpha = 0.12f))
                                    .border(if (isFocus) 2.dp else 1.dp, if (isFocus) gold else Color.White.copy(alpha = 0.22f), shape)
                            )
                            androidx.compose.foundation.layout.Row(
                                Modifier.align(Alignment.CenterStart).padding(start = 18.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    Modifier.size(36.dp).clip(androidx.compose.foundation.shape.CircleShape)
                                        .background(Color.Black.copy(alpha = 0.45f)),
                                    contentAlignment = Alignment.Center
                                ) {
                                    androidx.compose.material3.Icon(
                                        androidx.compose.material.icons.Icons.Default.VisibilityOff, null,
                                        tint = cream, modifier = Modifier.size(20.dp)
                                    )
                                }
                                androidx.compose.foundation.layout.Spacer(Modifier.width(12.dp))
                                androidx.compose.material3.Text(rows[r], color = cream, fontSize = 16.sp)
                                androidx.compose.foundation.layout.Spacer(Modifier.width(10.dp))
                                androidx.compose.material3.Text("Hidden", color = cream.copy(alpha = 0.7f), fontSize = 13.sp)
                            }
                        }
                    } else {
                        androidx.compose.foundation.layout.Row(
                            Modifier.padding(start = start, bottom = 8.dp).height(28.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            androidx.compose.material3.Text(
                                rows[r], color = Color.White.copy(alpha = if (isFocus) 1f else 0.72f), fontSize = 17.sp,
                                fontWeight = androidx.compose.ui.text.font.FontWeight.Medium
                            )
                            if (isFocus && step.actions != null) {
                                androidx.compose.foundation.layout.Spacer(Modifier.width(16.dp))
                                step.actions.forEachIndexed { i, label ->
                                    val first = i == 0
                                    val pill = androidx.compose.foundation.shape.RoundedCornerShape(50)
                                    val icon = if (label == "Move") androidx.compose.material.icons.Icons.Default.SwapHoriz
                                        else androidx.compose.material.icons.Icons.Default.VisibilityOff
                                    androidx.compose.foundation.layout.Row(
                                        Modifier.padding(end = 10.dp).clip(pill)
                                            .background(if (first) gold else Color.White.copy(alpha = 0.10f))
                                            .border(1.dp, if (first) gold else Color.White.copy(alpha = 0.18f), pill)
                                            .padding(horizontal = 14.dp, vertical = 5.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        val c = if (first) Color(0xFF0A1640) else Color.White
                                        androidx.compose.material3.Icon(icon, null, tint = c, modifier = Modifier.size(16.dp))
                                        androidx.compose.foundation.layout.Spacer(Modifier.width(6.dp))
                                        androidx.compose.material3.Text(label, color = c, fontSize = 13.sp,
                                            fontWeight = androidx.compose.ui.text.font.FontWeight.Medium)
                                    }
                                }
                            }
                        }
                        androidx.compose.foundation.layout.Row(
                            Modifier.padding(start = start, bottom = 18.dp)
                                .then(if (isFocus && step.actions != null)
                                    Modifier.border(2.dp, gold, androidx.compose.foundation.shape.RoundedCornerShape(14.dp)).padding(6.dp)
                                else Modifier),
                            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp)
                        ) {
                            posters.forEachIndexed { i, p ->
                                val real = isFocus && i == 0 && step.actions == null
                                CollectionTile(
                                    mockFolder("r$r", rows[r], (i + r) % posters.size, posters[(i + r) % posters.size]),
                                    pw, ph, real, {}, {},
                                    modifier = if (real) Modifier.focusRequester(focus) else Modifier
                                )
                            }
                        }
                    }
                }
            }
            if (step.customising) {
                Box(Modifier.fillMaxSize().padding(top = 26.dp, end = 32.dp), contentAlignment = Alignment.TopEnd) {
                    androidx.compose.foundation.layout.Row(
                        Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(50))
                            .background(Color(0xFF0A1022).copy(alpha = 0.85f))
                            .border(1.dp, Color.White.copy(alpha = 0.12f), androidx.compose.foundation.shape.RoundedCornerShape(50))
                            .padding(horizontal = 20.dp, vertical = 9.dp),
                        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(22.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        listOf("▲ ▼" to "Pick a row", "OK" to "Options", "Back" to "Done").forEach { (k, label) ->
                            androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(6.dp))
                                        .background(Color.White.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 2.dp)
                                ) { androidx.compose.material3.Text(k, color = cream, fontSize = 12.sp) }
                                androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                                androidx.compose.material3.Text(label, color = Color.White.copy(alpha = 0.85f), fontSize = 13.sp)
                            }
                        }
                    }
                }
            }
        }
        LaunchedEffect(step) { runCatching { focus.requestFocus() } }
    }

    @Test
    fun `channel customise - hide and move channels in a category`() {
        // Noble fork (concept for Customise everywhere, 5 Dec): the same hold-OK Hide / Move works on any grid,
        // shown here on Sports channels > Sky Sports with portrait tiles that keep the channel name.
        val sky = listOf(
            "Sky Sports Main Event", "Sky Sports Premier League", "Sky Sports Football", "Sky Sports Arena",
            "Sky Sports News", "Sky Sports F1", "Sky Sports Golf", "Sky Sports Cricket", "Sky Sports Racing",
            "Sky Sports Action", "Sky Sports Tennis", "Sky Sports Mix", "Sky Sports+", "Sky Showcase"
        )
        var step by mutableStateOf(GridStep())
        show(menuOnTop = false, hideMenu = false) { ChannelCustomiseMock(step, sky) }
        settle(1500); shot("96a-channels-in-order")
        step = GridStep(customising = true, focus = 6, actions = listOf("Hide", "Move"))
        settle(800); shot("96b-hold-ok-options")
        step = GridStep(customising = true, focus = 11, hidden = setOf(6, 7, 8, 9, 10))
        settle(800); shot("96c-hidden-channels-frosted")
        step = GridStep(customising = true, focus = 4, hidden = setOf(6, 7, 8, 9, 10), moving = true,
            order = listOf(0, 1, 2, 3, 5, 4) + (6 until sky.size))
        settle(800); shot("96d-moving-a-channel")
        step = GridStep(customising = false, focus = 0, hidden = setOf(6, 7, 8, 9, 10),
            order = listOf(0, 1, 2, 3, 5, 4) + (6 until sky.size))
        settle(800); shot("96e-done")
    }

    private data class GridStep(
        val customising: Boolean = false,
        val focus: Int = 0,
        val hidden: Set<Int> = emptySet(),
        val actions: List<String>? = null,
        val moving: Boolean = false,
        val order: List<Int>? = null
    )

    @Composable
    private fun ChannelCustomiseMock(step: GridStep, names: List<String>) {
        val gold = com.nuvio.tv.ui.theme.Mosaic.Gold
        val cream = com.nuvio.tv.ui.theme.Mosaic.Cream
        val start = 106.dp
        val tw = 96.dp
        val th = 132.dp
        val focus = remember { FocusRequester() }
        val pill = androidx.compose.foundation.shape.RoundedCornerShape(50)
        val card = androidx.compose.foundation.shape.RoundedCornerShape(12.dp)
        Box(Modifier.fillMaxSize().mosaicSpotlight()) {
            androidx.compose.foundation.layout.Column(Modifier.fillMaxSize().padding(top = 26.dp, start = start, end = 40.dp)) {
                androidx.compose.material3.Text(
                    "Sports channels", color = Color.White, fontSize = 30.sp,
                    fontFamily = com.nuvio.tv.ui.theme.Mosaic.TitleFamily
                )
                androidx.compose.material3.Text(
                    if (step.customising) "Customising Sky Sports" else "Hold OK on any channel to hide or move it",
                    color = if (step.customising) gold else Color.White.copy(alpha = 0.55f), fontSize = 13.sp,
                    modifier = Modifier.padding(top = 2.dp, bottom = 12.dp)
                )
                // One heading, and a pill that slides across the groups (as before), instead of a breadcrumb.
                androidx.compose.foundation.layout.Row(
                    horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(10.dp),
                    modifier = Modifier.padding(bottom = 16.dp)
                ) {
                    listOf("Sky Sports", "TNT Sports", "4K Sports", "DAZN", "Other").forEachIndexed { i, g ->
                        val on = i == 0
                        Box(
                            Modifier.clip(pill).background(if (on) gold else Color.White.copy(alpha = 0.08f))
                                .border(1.dp, if (on) gold else Color.White.copy(alpha = 0.16f), pill)
                                .padding(horizontal = 16.dp, vertical = 6.dp)
                        ) {
                            androidx.compose.material3.Text(g, color = if (on) Color(0xFF0A1640) else Color.White.copy(alpha = 0.85f),
                                fontSize = 14.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Medium)
                        }
                    }
                }
                val order = (step.order ?: names.indices.toList()).filter { step.customising || it !in step.hidden }
                order.chunked(7).forEach { line ->
                    androidx.compose.foundation.layout.Row(
                        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(14.dp),
                        modifier = Modifier.padding(bottom = 10.dp)
                    ) {
                        line.forEach { c ->
                            val isFocus = c == step.focus
                            val hidden = c in step.hidden
                            val lift = isFocus && step.moving
                            androidx.compose.foundation.layout.Column(
                                Modifier.width(tw).graphicsLayer { if (lift) { scaleX = 1.08f; scaleY = 1.08f; translationY = -6f } }
                            ) {
                                Box(
                                    Modifier.size(tw, th).clip(card)
                                        .background(androidx.compose.ui.graphics.Brush.verticalGradient(listOf(Color(0xFF1C2A5E), Color(0xFF0E1531))))
                                        .border(if (isFocus) 2.5.dp else 1.dp, if (isFocus) gold else Color.White.copy(alpha = 0.10f), card)
                                        .then(if (isFocus && step.actions == null && !step.moving) Modifier.focusRequester(focus).focusable() else Modifier),
                                    contentAlignment = Alignment.Center
                                ) {
                                    // Stand-in for the channel logo.
                                    val short = names[c].removePrefix("Sky Sports").removePrefix("Sky").trim().ifEmpty { "+" }
                                    androidx.compose.foundation.layout.Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                        androidx.compose.material3.Text("sky sports", color = Color.White.copy(alpha = 0.9f), fontSize = 11.sp,
                                            fontWeight = androidx.compose.ui.text.font.FontWeight.Bold)
                                        androidx.compose.material3.Text(short.uppercase(), color = Color.White, fontSize = 13.sp,
                                            fontWeight = androidx.compose.ui.text.font.FontWeight.Bold, maxLines = 2,
                                            textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                                    }
                                    if (hidden) {
                                        Box(Modifier.matchParentSize().background(Color(0xFF0A1022).copy(alpha = 0.80f)).background(Color.White.copy(alpha = 0.08f)))
                                        Box(
                                            Modifier.size(34.dp).clip(androidx.compose.foundation.shape.CircleShape).background(Color.Black.copy(alpha = 0.5f)),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            androidx.compose.material3.Icon(Icons.Default.VisibilityOff, null, tint = cream, modifier = Modifier.size(19.dp))
                                        }
                                    }
                                    if (lift) {
                                        androidx.compose.foundation.layout.Row(Modifier.fillMaxWidth().align(Alignment.Center),
                                            horizontalArrangement = androidx.compose.foundation.layout.Arrangement.SpaceBetween) {
                                            androidx.compose.material3.Icon(Icons.Default.ChevronLeft, null, tint = gold, modifier = Modifier.size(26.dp))
                                            androidx.compose.material3.Icon(Icons.Default.ChevronRight, null, tint = gold, modifier = Modifier.size(26.dp))
                                        }
                                    }
                                }
                                androidx.compose.material3.Text(
                                    if (hidden) "Hidden" else names[c], fontSize = 12.sp, maxLines = 2, lineHeight = 14.sp,
                                    color = if (hidden) cream.copy(alpha = 0.6f) else Color.White.copy(alpha = if (isFocus) 1f else 0.75f),
                                    modifier = Modifier.padding(top = 6.dp)
                                )
                            }
                        }
                    }
                }
            }
            // The options for the held channel, beside it.
            if (step.actions != null) {
                val col = step.focus % 7
                val row = step.focus / 7
                val tileX = start + (96 + 14).dp * col
                Box(Modifier.offset(x = if (col >= 4) tileX - 152.dp else tileX + 106.dp, y = 150.dp + (132 + 44).dp * row)) {
                    androidx.compose.foundation.layout.Column(
                        Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(14.dp))
                            .background(Color(0xFF0A1022).copy(alpha = 0.95f))
                            .border(1.dp, Color.White.copy(alpha = 0.14f), androidx.compose.foundation.shape.RoundedCornerShape(14.dp))
                            .padding(8.dp),
                        verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(6.dp)
                    ) {
                        step.actions.forEachIndexed { i, label ->
                            val first = i == 0
                            val icon = if (label == "Move") Icons.Default.SwapHoriz else Icons.Default.VisibilityOff
                            androidx.compose.foundation.layout.Row(
                                Modifier.width(120.dp).clip(pill).background(if (first) gold else Color.Transparent)
                                    .padding(horizontal = 14.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                val c = if (first) Color(0xFF0A1640) else Color.White
                                androidx.compose.material3.Icon(icon, null, tint = c, modifier = Modifier.size(17.dp))
                                androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                                androidx.compose.material3.Text(label, color = c, fontSize = 14.sp,
                                    fontWeight = androidx.compose.ui.text.font.FontWeight.Medium)
                            }
                        }
                    }
                }
            }
            if (step.customising) {
                Box(Modifier.fillMaxSize().padding(top = 26.dp, end = 32.dp), contentAlignment = Alignment.TopEnd) {
                    androidx.compose.foundation.layout.Row(
                        Modifier.clip(pill).background(Color(0xFF0A1022).copy(alpha = 0.85f))
                            .border(1.dp, Color.White.copy(alpha = 0.12f), pill)
                            .padding(horizontal = 20.dp, vertical = 9.dp),
                        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(22.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        val keys = if (step.moving) listOf("◀ ▶" to "Move", "OK" to "Drop here", "Back" to "Cancel")
                            else listOf("◀ ▲ ▼ ▶" to "Pick", "OK" to "Options", "Back" to "Done")
                        keys.forEach { (k, label) ->
                            androidx.compose.foundation.layout.Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(
                                    Modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(6.dp))
                                        .background(Color.White.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 2.dp)
                                ) { androidx.compose.material3.Text(k, color = cream, fontSize = 12.sp) }
                                androidx.compose.foundation.layout.Spacer(Modifier.width(8.dp))
                                androidx.compose.material3.Text(label, color = Color.White.copy(alpha = 0.85f), fontSize = 13.sp)
                            }
                        }
                    }
                }
            }
        }
        LaunchedEffect(step) { runCatching { focus.requestFocus() } }
    }

    @Test
    fun `exit hint in the theme`() {
        // Noble fork (noble.26): the "press back again to exit" message is the app's own, in the theme.
        show(menuOnTop = false, hideMenu = false) {
            com.nuvio.tv.ui.components.ExitHintPill(visible = true)
        }
        settle(800)
        shot("94-exit-hint")
    }

    @Test
    fun `channel page - channels take the whole width`() {
        com.nuvio.tv.core.noble.Customise.init(org.robolectric.RuntimeEnvironment.getApplication())
        // Noble fork (noble.26 test): a group of live channels (Mum's MBC) had a grey side panel showing only the
        // channel name. Now the channels fill the page as small portrait tiles, each with its name.
        val base = "https://iptv.example/addon"
        val addon = com.nuvio.tv.domain.model.Addon(
            id = "com.nabil.iptv", name = "My IPTV", version = "1.11.0", description = null, logo = null,
            baseUrl = base, catalogs = emptyList(),
            types = listOf(ContentType.TV), resources = emptyList(), idPrefixes = listOf("xtl:")
        )
        com.nuvio.tv.core.live.LiveContent.updateInstalledAddons(listOf(addon))
        val names = listOf("MBC 1", "MBC 2", "MBC 3", "MBC 4", "MBC Action", "MBC Drama", "MBC Max", "MBC Masr",
            "MBC Masr 2", "MBC Bollywood", "MBC Iraq", "MBC 5")
        val channels = names.mapIndexed { i, n ->
            MetaPreview(
                id = "xtl:ch:${3000 + i}", type = ContentType.TV, rawType = "tv", name = n,
                poster = art("logo", "ch$i", n), posterShape = PosterShape.POSTER,
                background = null, logo = art("logo", "ch$i", n),
                description = null, releaseInfo = null, imdbRating = null, genres = emptyList()
            )
        }
        val row = com.nuvio.tv.domain.model.CatalogRow(
            addonId = addon.id, addonName = addon.name, addonBaseUrl = base, catalogId = "mu_mbc", catalogName = "MBC",
            type = ContentType.TV, items = channels, hasMore = false
        )
        val state = MutableStateFlow(
            com.nuvio.tv.ui.screens.collection.FolderDetailUiState(
                folder = com.nuvio.tv.domain.model.CollectionFolder(id = "mbc", title = "MBC"),
                collectionTitle = "Channels",
                viewMode = com.nuvio.tv.domain.model.FolderViewMode.TABBED_GRID,
                catalogTypeSuffixEnabled = false,
                tabs = listOf(com.nuvio.tv.ui.screens.collection.FolderTab(label = "MBC", rawType = "tv", catalogRow = row, isLoading = false)),
                selectedTabIndex = 0,
                isLoading = false
            )
        )
        val vm = io.mockk.mockk<com.nuvio.tv.ui.screens.collection.FolderDetailViewModel>(relaxed = true)
        io.mockk.every { vm.uiState } returns state
        io.mockk.every { vm.tabFocusIndex } returns mutableMapOf()
        val tracker = io.mockk.mockk<com.nuvio.tv.ui.screens.browse.FocusedDetailsTracker>(relaxed = true)
        io.mockk.every { tracker.details } returns MutableStateFlow(null)
        io.mockk.every { vm.focusedDetails } returns tracker
        val options = io.mockk.mockk<com.nuvio.tv.ui.components.posteroptions.PosterOptionsController>(relaxed = true)
        io.mockk.every { options.state } returns MutableStateFlow(com.nuvio.tv.ui.components.posteroptions.PosterOptionsState())
        io.mockk.every { vm.posterOptions } returns options
        show(menuOnTop = false, hideMenu = false, route = Screen.Home.route) {
            com.nuvio.tv.ui.screens.collection.FolderDetailScreen(viewModel = vm, onNavigateToDetail = { _, _, _ -> }, onBack = {})
        }
        settle(2500)
        shot("95-channel-page-full-width")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 900)
        shot("95b-channel-page-moved")
        // Noble fork (Customise everywhere): hold OK on a channel, Hide it, then move another; the real screens.
        holdFocused()
        runCatching { rule.onNodeWithText("Hide").performClick() }.onFailure { println("CUSTOMISE step failed: $it") }
        settle(900)
        shot("97a-real-channel-hidden-frosted")
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 600)
        holdFocused()
        runCatching { rule.onNodeWithText("Move").performClick() }.onFailure { println("CUSTOMISE step failed: $it") }
        settle(600)
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 900)
        shot("97b-real-channel-moving")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 600)
        key(KeyEvent.KEYCODE_BACK, settleMs = 900)
        shot("97c-real-channels-done")
    }

    @Test
    fun `home customise - hide a card and move a row`() {
        com.nuvio.tv.core.noble.Customise.init(org.robolectric.RuntimeEnvironment.getApplication())
        show(menuOnTop = false, hideMenu = false)
        settle(2500)
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
        holdFocused()
        runCatching { rule.onNodeWithText("Hide").performClick() }.onFailure { println("CUSTOMISE step failed: $it") }
        settle(1200)
        shot("98a-real-home-card-hidden-frosted")
        holdFocused()
        runCatching { rule.onNodeWithText("Move the row", substring = true).performClick() }.onFailure { println("CUSTOMISE step failed: $it") }
        settle(600)
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 1500)
        shot("98b-real-home-row-moving-up")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 600)
        key(KeyEvent.KEYCODE_BACK, settleMs = 1500)
        shot("98c-real-home-done")
    }

    @Test
    fun `home customise - hide and move a collection card`() {
        // Noble fork (noble.31 test): holding OK on a Home collection card did nothing; it now opens Customise.
        // Home slots its own rows in between, so hide the first card of each row going down; one is the
        // Streaming Services collection.
        com.nuvio.tv.core.noble.Customise.init(org.robolectric.RuntimeEnvironment.getApplication())
        show(menuOnTop = false, hideMenu = false)
        settle(2500)
        for (n in 1..6) {
            key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500)
            holdFocused()
            runCatching { rule.onNodeWithText("Hide").performClick() }.onFailure { println("CUSTOMISE row $n: $it") }
            settle(1200)
            shot("98h-real-home-hide-row-$n")
        }
    }

    @Test
    fun `tabs customise - hide and move a tab`() {
        com.nuvio.tv.core.noble.Customise.init(org.robolectric.RuntimeEnvironment.getApplication())
        val base = "https://iptv.example/addon"
        val addon = com.nuvio.tv.domain.model.Addon(
            id = "com.nabil.iptv", name = "My IPTV", version = "1.11.0", description = null, logo = null,
            baseUrl = base, catalogs = emptyList(),
            types = listOf(ContentType.TV), resources = emptyList(), idPrefixes = listOf("xtl:")
        )
        com.nuvio.tv.core.live.LiveContent.updateInstalledAddons(listOf(addon))
        val groups = listOf(
            "Sky Sports" to listOf("Sky Sports Main Event", "Sky Sports Premier League", "Sky Sports Football", "Sky Sports Arena", "Sky Sports News"),
            "TNT Sports" to listOf("TNT Sports 1", "TNT Sports 2", "TNT Sports 3", "TNT Sports 4"),
            "4K Sports" to listOf("Sky Sports 4K", "TNT Sports Ultimate"),
            "DAZN" to listOf("DAZN 1", "DAZN 2")
        )
        val tabs = groups.mapIndexed { g, (label, names) ->
            val channels = names.mapIndexed { i, n ->
                MetaPreview(
                    id = "xtl:ch:${4000 + g * 100 + i}", type = ContentType.TV, rawType = "tv", name = n,
                    poster = art("logo", "t$g$i", n), posterShape = PosterShape.POSTER,
                    background = null, logo = art("logo", "t$g$i", n),
                    description = null, releaseInfo = null, imdbRating = null, genres = emptyList()
                )
            }
            com.nuvio.tv.ui.screens.collection.FolderTab(
                label = label, rawType = "tv", isLoading = false,
                catalogRow = com.nuvio.tv.domain.model.CatalogRow(
                    addonId = addon.id, addonName = addon.name, addonBaseUrl = base, catalogId = "ch_$g", catalogName = label,
                    type = ContentType.TV, items = channels, hasMore = false
                )
            )
        }
        val state = MutableStateFlow(
            com.nuvio.tv.ui.screens.collection.FolderDetailUiState(
                folder = com.nuvio.tv.domain.model.CollectionFolder(id = "sports", title = "Sports channels"),
                collectionTitle = "IPTV",
                viewMode = com.nuvio.tv.domain.model.FolderViewMode.TABBED_GRID,
                catalogTypeSuffixEnabled = false,
                tabs = tabs,
                selectedTabIndex = 0,
                isLoading = false
            )
        )
        val vm = io.mockk.mockk<com.nuvio.tv.ui.screens.collection.FolderDetailViewModel>(relaxed = true)
        io.mockk.every { vm.uiState } returns state
        io.mockk.every { vm.tabFocusIndex } returns mutableMapOf()
        io.mockk.every { vm.selectTab(any()) } answers { state.value = state.value.copy(selectedTabIndex = firstArg()) }
        val tracker = io.mockk.mockk<com.nuvio.tv.ui.screens.browse.FocusedDetailsTracker>(relaxed = true)
        io.mockk.every { tracker.details } returns MutableStateFlow(null)
        io.mockk.every { vm.focusedDetails } returns tracker
        val options = io.mockk.mockk<com.nuvio.tv.ui.components.posteroptions.PosterOptionsController>(relaxed = true)
        io.mockk.every { options.state } returns MutableStateFlow(com.nuvio.tv.ui.components.posteroptions.PosterOptionsState())
        io.mockk.every { vm.posterOptions } returns options
        show(menuOnTop = false, hideMenu = false, route = Screen.Home.route) {
            com.nuvio.tv.ui.screens.collection.FolderDetailScreen(viewModel = vm, onNavigateToDetail = { _, _, _ -> }, onBack = {})
        }
        settle(2500)
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 900)
        shot("99f-tabs-on-4k")
        holdOkKey()
        shot("99g-tab-hold-menu")
        runCatching { rule.onNodeWithText("Hide").performClick() }.onFailure { println("CUSTOMISE tab hide: $it") }
        settle(1200)
        shot("99h-tab-hidden")
        holdOkKey()
        runCatching { rule.onNodeWithText("Move").performClick() }.onFailure { println("CUSTOMISE tab move: $it") }
        settle(600)
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 900)
        shot("99i-tab-moving")
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 900)
        shot("99j-tabs-done")
    }

    /** Holds OK on the focused card (its long click). */
    private fun holdFocused() {
        runCatching {
            rule.onAllNodes(androidx.compose.ui.test.isFocused(), useUnmergedTree = true)[0]
                .performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnLongClick)
        }.onFailure { println("CUSTOMISE hold failed: $it") }
        settle(800)
    }

    @Test
    fun `loading indicator`() {
        // Noble fork: the app's loading indicator mid-loop (Mosaic: the star line drawing itself).
        show(menuOnTop = false, hideMenu = false, route = Screen.Library.route) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                com.nuvio.tv.ui.components.LoadingIndicator(Modifier.graphicsLayer { scaleX = 2.5f; scaleY = 2.5f })
            }
        }
        settle(500); shot("73a-loading-early")
        settle(500); shot("73b-loading-mid")
        settle(500); shot("73c-loading-late")
    }

    @Test
    fun `mosaic star loader frames`() {
        // Noble fork: Mosaic's loader held at four points of its 2 s loop (the test clock doesn't run its animation).
        show(menuOnTop = false, hideMenu = false, route = Screen.Library.route) {
            androidx.compose.foundation.layout.Row(
                Modifier.fillMaxSize(),
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                listOf(8f, 22f, 38f, 52f).forEach { f ->
                    com.nuvio.tv.ui.components.MosaicStarLoader(
                        frame = { f },
                        modifier = Modifier.graphicsLayer { scaleX = 2.5f; scaleY = 2.5f }
                    )
                }
            }
        }
        settle(500); shot("74-mosaic-loader-frames")
    }

    @Test
    fun `library bins`() {
        // The app's own Library over a real bins view model, with the bins kept in memory.
        fun titles(prefix: String, vararg names: String) = names(prefix, *names).mapIndexed { i, m ->
            com.nuvio.tv.core.bins.BinEntry(
                id = m.id, type = if (prefix == "pt" || prefix == "rw") "series" else m.rawType, name = m.name, poster = m.poster,
                background = m.background, releaseInfo = m.releaseInfo, addedAt = 1_000L + i, order = i,
                genres = listOf(listOf("Drama", "Thriller", "Sci-Fi", "Comedy")[i % 4])
            )
        }
        val now = System.currentTimeMillis()
        val bins = FakeBins(
            com.nuvio.tv.core.bins.BinsState(
                bins = listOf(
                    com.nuvio.tv.core.bins.Bin("horror", "Horror Binge", starred = true, order = 0, createdAt = 1, viewedAt = now - 3_600_000,
                        entries = titles("hb", "Sinners", "Weapons", "Talk to Me", "Hereditary", "The Substance", "Nosferatu", "Longlegs", "Barbarian")),
                    com.nuvio.tv.core.bins.Bin("scifi", "Sci-Fi Comfort", order = 1, createdAt = 2, viewedAt = now - 2 * 86_400_000L,
                        entries = titles("sf", "Dune: Part Two", "Arrival", "Interstellar", "Severance", "Silo", "Andor")),
                    com.nuvio.tv.core.bins.Bin("prestige", "Prestige TV", order = 2, createdAt = 3, viewedAt = now - 5 * 86_400_000L,
                        entries = titles("pt", "Succession", "The Bear", "Shogun", "Slow Horses", "The Pitt")),
                    com.nuvio.tv.core.bins.Bin("date", "Date Night", order = 3, createdAt = 4, viewedAt = now - 9 * 86_400_000L,
                        entries = titles("dn", "Past Lives", "Anora", "La La Land", "Challengers")),
                    com.nuvio.tv.core.bins.Bin("oscar", "Oscar Watchlist", order = 4, createdAt = 5, viewedAt = now - 13 * 86_400_000L,
                        entries = titles("os", "Oppenheimer", "The Brutalist", "Conclave")),
                    com.nuvio.tv.core.bins.Bin("rewatch", "Rewatch Someday", order = 5, createdAt = 6, viewedAt = now - 30 * 86_400_000L,
                        entries = titles("rw", "Arcane", "Dark", "Fallout", "The Last of Us", "Wednesday"))
                ),
                migrated = true
            )
        )
        val layout = io.mockk.mockk<com.nuvio.tv.data.local.LayoutPreferenceDataStore>(relaxed = true)
        io.mockk.every { layout.posterCardWidthDp } returns kotlinx.coroutines.flow.flowOf(126)
        io.mockk.every { layout.posterCardCornerRadiusDp } returns kotlinx.coroutines.flow.flowOf(12)
        io.mockk.every { layout.customPosterUrlPattern } returns kotlinx.coroutines.flow.flowOf("")
        io.mockk.every { layout.customPosterEnabledScreens } returns kotlinx.coroutines.flow.flowOf(com.nuvio.tv.core.poster.CustomPosterScreen.ALL)
        val progress = io.mockk.mockk<com.nuvio.tv.domain.repository.WatchProgressRepository>(relaxed = true)
        io.mockk.every { progress.observeWatchedMovieIds() } returns kotlinx.coroutines.flow.flowOf(setOf("hb:3"))
        val seriesWatched = io.mockk.mockk<com.nuvio.tv.data.local.WatchedSeriesStateHolder>(relaxed = true)
        io.mockk.every { seriesWatched.fullyWatchedSeriesIds } returns MutableStateFlow(emptySet())
        val viewModel = com.nuvio.tv.ui.screens.library.BinsViewModel(
            context = rule.activity.applicationContext,
            repository = bins,
            layoutPreferences = layout,
            watchProgressRepository = progress,
            watchedSeriesStateHolder = seriesWatched,
            metaRepository = io.mockk.mockk(relaxed = true),
            trackingLibrary = com.nuvio.tv.core.tracking.TrackingLibraryProviderRegistry(emptySet())
        )
        val cloud = io.mockk.mockk<com.nuvio.tv.ui.screens.library.CloudLibraryViewModel>(relaxed = true)
        io.mockk.every { cloud.uiState } returns MutableStateFlow(com.nuvio.tv.ui.screens.library.CloudUiState())
        var opened: String? = null

        show(menuOnTop = false, hideMenu = false, route = Screen.Library.route) {
            com.nuvio.tv.ui.screens.library.LibraryScreen(
                onNavigateToDetail = { id, _, _ -> opened = id },
                binsViewModel = viewModel,
                cloudViewModel = cloud
            )
        }
        // The bins' backdrops cycle forever; the clock moves only when the test says so.
        rule.mainClock.autoAdvance = false
        settle(2500)
        // Noble fork: the Library is one Watchlist, every saved title once, with All / Films / Shows, a category
        // and the order across the top.
        shot("72-library-watchlist")
        repeat(3) { key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 400) }
        settle(400)
        shot("72a-library-watchlist-filters")
        // Shows only.
        repeat(2) { key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 400) }
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1200)
        shot("72b-library-watchlist-shows")
        assertTrue(viewModel.uiState.value.openTitles.all { it.entry.type == "series" })
        // A category.
        key(KeyEvent.KEYCODE_DPAD_RIGHT, settleMs = 400)
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1000)
        shot("72c-library-watchlist-categories")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 400)
        key(KeyEvent.KEYCODE_DPAD_CENTER, settleMs = 1200)
        shot("72d-library-watchlist-category-picked")
        // (Create bin's dialog is checked on a device: a focused text field's cursor never lets this test idle.)
        assertTrue(opened == null)
    }

    private fun assertFocused(description: String) {
        val nodes = rule.onAllNodes(androidx.compose.ui.test.isFocused(), useUnmergedTree = true).fetchSemanticsNodes()
        val labels = nodes.mapNotNull { it.config.getOrNull(androidx.compose.ui.semantics.SemanticsProperties.ContentDescription)?.firstOrNull() }
        assertTrue("expected focus on $description, focused: $labels", description in labels)
    }

    private fun focusedBinName(): String {
        val nodes = rule.onAllNodes(androidx.compose.ui.test.isFocused(), useUnmergedTree = true).fetchSemanticsNodes()
        return nodes.firstNotNullOf { it.config.getOrNull(androidx.compose.ui.semantics.SemanticsProperties.ContentDescription)?.firstOrNull() }
    }

    private class FakeBins(initial: com.nuvio.tv.core.bins.BinsState) : com.nuvio.tv.core.bins.BinsRepository {
        val flow = MutableStateFlow(initial)
        override val state = flow
        private fun edit(change: (com.nuvio.tv.core.bins.BinsState) -> com.nuvio.tv.core.bins.BinsState) { flow.value = change(flow.value) }
        private val r = com.nuvio.tv.core.bins.BinsReducer
        override suspend fun createBin(name: String): com.nuvio.tv.core.bins.BinNameResult {
            val clean = com.nuvio.tv.core.bins.cleanBinName(name)
            if (clean.isEmpty()) return com.nuvio.tv.core.bins.BinNameResult.Blank
            if (flow.value.bins.any { it.name.equals(clean, true) }) return com.nuvio.tv.core.bins.BinNameResult.Duplicate
            val id = "new-${flow.value.bins.size}"
            edit { r.create(it, id, clean, System.currentTimeMillis()) }
            return com.nuvio.tv.core.bins.BinNameResult.Ok(id)
        }
        override suspend fun renameBin(binId: String, name: String) = com.nuvio.tv.core.bins.BinNameResult.Ok(binId).also { edit { s -> r.rename(s, binId, name) } }
        override suspend fun deleteBin(binId: String) = edit { r.delete(it, binId) }
        override suspend fun toggleStar(binId: String) = edit { r.toggleStar(it, binId) }
        override suspend fun setSort(sort: com.nuvio.tv.core.bins.BinSort) = edit { r.setSort(it, sort) }
        override suspend fun useDisplayedBinOrder(orderedBinIds: List<String>) = edit { r.useDisplayedBinOrder(it, orderedBinIds) }
        override suspend fun swapBins(a: String, b: String) = edit { r.swapBins(it, a, b) }
        override suspend fun useDisplayedEntryOrder(binId: String, orderedKeys: List<String>) = edit { r.useDisplayedEntryOrder(it, binId, orderedKeys) }
        override suspend fun swapEntries(binId: String, a: String, b: String) = edit { r.swapEntries(it, binId, a, b) }
        override suspend fun markBinViewed(binId: String) = edit { r.markBinViewed(it, binId, System.currentTimeMillis()) }
        override suspend fun markEntryViewed(binId: String, key: String) = edit { r.markEntryViewed(it, binId, key, System.currentTimeMillis()) }
        override suspend fun add(binId: String, item: com.nuvio.tv.domain.model.LibraryEntryInput) =
            edit { r.addEntry(it, binId, with(com.nuvio.tv.core.bins.BinEntry(item.itemId, item.itemType, item.title)) { this }, System.currentTimeMillis()) }
        override suspend fun remove(binId: String, itemId: String, itemType: String) =
            edit { r.removeEntry(it, binId, com.nuvio.tv.core.bins.binKey(itemId, itemType)) }
    }

    private fun detailsOf(item: MetaPreview, complete: Boolean) = com.nuvio.tv.core.browse.BrowseItemDetails(
        id = item.id, title = item.name, poster = item.poster, logo = item.logo, year = item.releaseInfo,
        runtime = if (complete) "2h 46m" else null, ageRating = if (complete) "PG-13" else null, rating = item.imdbRating,
        genres = item.genres, overview = item.description, cast = if (complete) listOf("Timothée Chalamet", "Zendaya", "Rebecca Ferguson") else emptyList(),
        isComplete = complete
    )

    @Test
    fun `menu on top layout`() {
        show(menuOnTop = true, hideMenu = false)
        settle(2500)
        shot("21-top-menu-landing")
        key(KeyEvent.KEYCODE_DPAD_UP); shot("22-top-menu-focused")
        key(KeyEvent.KEYCODE_DPAD_RIGHT); key(KeyEvent.KEYCODE_DPAD_RIGHT); shot("23-top-menu-moved")
        key(KeyEvent.KEYCODE_DPAD_DOWN); key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("24-top-menu-first-row")
        // Once on a TV: the avatar stayed at the top-left as the bar scrolled away, over "Continue Watching".
        val avatar = rule.onNodeWithTag("avatar", useUnmergedTree = true).fetchSemanticsNode().boundsInRoot
        val title = rule.onAllNodesWithText("Continue Watching", useUnmergedTree = true).fetchSemanticsNodes().first().boundsInRoot
        assertTrue("avatar $avatar overlaps the row title $title", !avatar.overlaps(title))
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("24b-top-menu-second-row")
    }

    @Test
    fun `hidden menu layout`() {
        show(menuOnTop = false, hideMenu = true)
        settle(2500)
        shot("31-hidden-menu-landing")
        key(KeyEvent.KEYCODE_DPAD_DOWN); key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1500); shot("32-hidden-menu-rows")
        key(KeyEvent.KEYCODE_DPAD_LEFT, settleMs = 1000); shot("33-hidden-menu-opened")
    }

    @Test
    fun `menu on top and hidden until selected`() {
        show(menuOnTop = true, hideMenu = true)
        settle(2500)
        shot("25-top-hidden-landing")
        key(KeyEvent.KEYCODE_DPAD_UP, settleMs = 1200)
        val bar = focusedBounds()
        val picture = shot("26-top-hidden-bar-focused")
        // Once on a TV: the bar took focus but a dark strip covered it (the page's clip had moved down).
        // The focused tab's lens is light glass, so the middle of the focused tab must be well above the page's
        // near-black.
        val lum = luminance(picture, bar.center.x.toInt(), bar.center.y.toInt())
        assertTrue("focused tab is hidden (luminance $lum at ${bar.center})", lum > 60)
        assertTrue("the bar sits on screen", bar.top >= 0f)
        key(KeyEvent.KEYCODE_DPAD_RIGHT); shot("27-top-hidden-bar-moved")
        key(KeyEvent.KEYCODE_DPAD_DOWN, settleMs = 1200); shot("28-top-hidden-back-to-hero")
    }

    private fun luminance(bitmap: Bitmap, x: Int, y: Int): Int {
        var total = 0
        var n = 0
        for (dy in -4..4) for (dx in -4..4) {
            val p = bitmap.getPixel((x + dx).coerceIn(0, bitmap.width - 1), (y + dy).coerceIn(0, bitmap.height - 1))
            total += (android.graphics.Color.red(p) * 3 + android.graphics.Color.green(p) * 6 + android.graphics.Color.blue(p)) / 10
            n++
        }
        return total / n
    }

    // ---- Driving ----

    /** One remote button press, delivered to whatever has focus, as the TV delivers it. */
    private fun key(code: Int, settleMs: Long = 900) {
        if (code == KeyEvent.KEYCODE_BACK) {
            // Home's Back handling is a BackHandler, which listens on the activity's back dispatcher.
            rule.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }
        } else {
            rule.onRoot().performKeyInput { pressKey(Key(code)) }
        }
        settle(settleMs)
    }

    /** A key through Compose's own key input (Back here reaches the screen's key handling, not the back dispatcher). */
    private fun composeKey(code: Int, settleMs: Long = 900) {
        rule.onRoot().performKeyInput { pressKey(Key(code)) }
        settle(settleMs)
    }

    /** A remote button held down (the TV repeats it), then let go. */
    private fun holdKey(code: Int) {
        rule.runOnUiThread {
            val a = rule.activity
            val t = android.os.SystemClock.uptimeMillis()
            a.dispatchKeyEvent(KeyEvent(t, t, KeyEvent.ACTION_DOWN, code, 0))
            a.dispatchKeyEvent(KeyEvent(t, t + 600, KeyEvent.ACTION_DOWN, code, 1, 0, 0, 0, KeyEvent.FLAG_LONG_PRESS))
        }
        settle(300)
        rule.runOnUiThread {
            val t = android.os.SystemClock.uptimeMillis()
            rule.activity.dispatchKeyEvent(KeyEvent(t, t + 700, KeyEvent.ACTION_UP, code, 0))
        }
        settle(300)
    }

    /** Where the focused element is on screen, in px. */
    private fun focusedBounds(): androidx.compose.ui.geometry.Rect =
        rule.onAllNodes(androidx.compose.ui.test.isFocused(), useUnmergedTree = true).fetchSemanticsNodes().single().boundsInRoot

    /** Lets time pass in small steps so effects, animations and image loads all run. */
    private fun settle(ms: Long) {
        var left = ms
        while (left > 0) {
            rule.mainClock.advanceTimeBy(50)
            // Android's own clock too, so ViewModel delays (search debounce) run.
            org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idleFor(java.time.Duration.ofMillis(50))
            rule.waitForIdle()
            left -= 50
        }
    }

    private fun shot(name: String): Bitmap {
        settle(100)
        // Coil's image fade runs on real time and only moves on when drawn: draw once to start any fades, let them
        // finish in real time, then draw the picture that's kept.
        fun draw(): Bitmap {
            var bitmap: Bitmap? = null
            rule.runOnUiThread {
                val view = rule.activity.window.decorView
                bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888).also { view.draw(Canvas(it)) }
            }
            return bitmap!!
        }
        draw()
        Thread.sleep(350)
        settle(50)
        val bitmap: Bitmap? = draw()
        File(out, "$name.png").outputStream().use { bitmap!!.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return bitmap!!
    }

    // ---- The screen ----

    /** Home in the scaffold's arrangement; returns the menu's Home icon's focus, to move into the menu. */
    /** Home (or [screen], with [route] selected in the menu) in the scaffold's arrangement. */
    /** Design preview (23 Dec): which titles count as in the Watchlist on Home. */
    private var libraryLookup: ((String) -> Boolean)? = null

    private fun show(
        menuOnTop: Boolean,
        hideMenu: Boolean,
        route: String = Screen.Home.route,
        smart: List<com.nuvio.tv.core.home.smart.SmartHighlightRow> = emptyList(),
        grandRows: Set<String> = emptySet(),
        /** Noble fork: Mum mode (simple mode) and her rows. */
        simpleMode: Boolean = false,
        rows: List<HeroCarouselRow> = presentationRows(),
        screen: (@Composable () -> Unit)? = null
    ): FocusRequester {
        val context = rule.activity.applicationContext
        SingletonImageLoader.setUnsafe(
            ImageLoader.Builder(context)
                .coroutineContext(Dispatchers.Unconfined)
                .components {
                    add(PreviewArt)
                    add(SvgDecoder.Factory())
                }
                .build()
        )
        val source = PreviewSource(smart)
        var pillFocus: FocusRequester? = null
        // On the TV, Home composes in a window that already has focus; here the window gets it first, then Home.
        var windowReady by mutableStateOf(false)
        var inputMode: androidx.compose.ui.input.InputModeManager? = null
        rule.setContent {
            inputMode = androidx.compose.ui.platform.LocalInputModeManager.current
            CompositionLocalProvider(com.nuvio.tv.ui.newlook.home.LocalInLibrary provides libraryLookup) {
            NuvioTheme(appTheme = previewTheme) {
                val calendarIcon = ImageVector.vectorResource(R.drawable.ic_nav_calendar)
                val items = remember {
                    listOf(
                        DrawerItem(Screen.Home.route, "Home", icon = Icons.Default.Home),
                        DrawerItem(Screen.Search.route, "Search", iconRes = R.raw.sidebar_search),
                        DrawerItem(Screen.Live.route, "Live", icon = androidx.compose.material.icons.Icons.Default.LiveTv),
                        DrawerItem(Screen.Calendar.route, "Calendar", icon = calendarIcon),
                        DrawerItem(Screen.Library.route, "Library", iconRes = R.raw.sidebar_library),
                        DrawerItem(Screen.Settings.route, "Settings", iconRes = R.raw.sidebar_settings)
                    )
                }
                val itemFocus = rememberDrawerItemFocusRequesters(items)
                pillFocus = itemFocus.getValue(Screen.Home.route)
                val drawerIcon: @Composable (DrawerItem, Color, Modifier) -> Unit = { item, tint, modifier ->
                    DrawerItemIcon(iconRes = item.iconRes, icon = item.icon, tint = tint, modifier = modifier)
                }
                var pillFocused by remember { mutableStateOf(false) }
                var focusedIndex by remember { mutableIntStateOf(-1) }
                val state = remember { NewLookChrome.State() }
                val inset = NuvioLayout.tokens.sidebarContentOffset
                val barItems = remember(items) {
                    items.filter { it.route == Screen.Search.route } +
                        items.filter { it.route != Screen.Search.route && it.route != Screen.Settings.route } +
                        items.filter { it.route == Screen.Settings.route }
                }
                val contentFocus = remember { FocusRequester() }
                val pageScroll = remember { androidx.compose.runtime.mutableFloatStateOf(0f) }
                // As the app: a screen going full screen (Live) hides the menu.
                val immersive = remember { androidx.compose.runtime.mutableStateOf(false) }
                val chrome = remember {
                    NewLookChrome(
                        menuOnTop = menuOnTop,
                        hideMenu = hideMenu,
                        contentInset = inset,
                        rootRoutes = setOf(Screen.Home.route),
                        menuFocusedState = state,
                        focusTopBarAction = { runCatching { itemFocus.getValue(Screen.Home.route).requestFocus() } },
                        topBarContent = { onDown, modifier ->
                            GlassTabBar(
                                items = barItems,
                                selectedRoute = route,
                                itemFocus = itemFocus,
                                onFocusChanged = { state.bar = it },
                                onClick = {},
                                onLeftFromFirst = {},
                                onDown = onDown,
                                drawerIcon = drawerIcon,
                                modifier = modifier
                            )
                        },
                        pageScroll = pageScroll,
                        backOpensMenuState = androidx.compose.runtime.mutableStateOf(false),
                        immersiveState = immersive
                    )
                }
                val focusManager = androidx.compose.ui.platform.LocalFocusManager.current
                Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(start = inset)
                            // As NewLookScaffold: Left from a screen's left edge moves into the sidebar.
                            .onKeyEvent { event ->
                                if (!menuOnTop && !pillFocused && event.type == KeyEventType.KeyDown && event.key == Key.DirectionLeft) {
                                    if (!focusManager.moveFocus(FocusDirection.Left)) runCatching { itemFocus.getValue(Screen.Home.route).requestFocus() }
                                    true
                                } else false
                            }
                    ) {
                        // Something focusable so the Compose host view can take the window's focus before Home is there;
                        // Home's own first-focus code then moves focus off it.
                        Box(modifier = Modifier.focusable(enabled = !windowReady))
                        if (windowReady) CompositionLocalProvider(
                            LocalNewLookChrome provides chrome,
                            LocalContentFocusRequester provides contentFocus,
                            com.nuvio.tv.core.mum.LocalSimpleMode provides simpleMode
                        ) {
                            if (screen != null) screen() else NewLookHomeContent(
                                source = source,
                                settings = BetaPerformanceSettings(
                                    menuOnTop = menuOnTop, hideMenuUntilSelected = hideMenu, grandRows = grandRows
                                ),
                                uiState = HomeUiState(heroItems = featured, heroSectionEnabled = true),
                                presentation = ModernHomePresentationState(rows = rows.asStable()),
                                onNavigateToDetail = { _, _, _ -> },
                                onWatchNow = { _, _, _ -> },
                                onContinueWatchingClick = {},
                                onContinueWatchingStartFromBeginning = {},
                                onContinueWatchingPlayManually = {},
                                showContinueWatchingManualPlayOption = false,
                                onNavigateToFolderDetail = { _, _ -> },
                                isCatalogItemWatched = { it.id == "poster:movie:2" },
                                onCatalogItemLongPress = { _, _ -> }
                            )
                        }
                    }
                    // As NewLookScaffold places them.
                    if (!menuOnTop) {
                        // Always there (so it can take focus), shown as the scaffold shows it.
                        Box(
                            modifier = Modifier
                                .align(Alignment.CenterStart)
                                .width(SidebarColumn)
                                .graphicsLayer { alpha = if (immersive.value) 0f else if (!hideMenu || pillFocused) 1f else 0f },
                            contentAlignment = Alignment.Center
                        ) {
                            GlassPill(
                                items = items,
                                selectedRoute = route,
                                focused = pillFocused,
                                focusedIndex = focusedIndex,
                                itemFocus = itemFocus,
                                onFocusChanged = { pillFocused = it; state.pill = it },
                                onItemFocused = { focusedIndex = it },
                                onClick = {},
                                onUpFromFirst = {},
                                onRight = { runCatching { contentFocus.requestFocus() } },
                                drawerIcon = drawerIcon
                            )
                        }
                    }
                    // The avatar is Home's alone.
                    if (route == Screen.Home.route && (!hideMenu || pillFocused)) {
                        ProfileBubble(
                            name = "Alex",
                            colorHex = "#1E88E5",
                            avatarImageUrl = null,
                            focusRequester = remember { FocusRequester() },
                            canFocus = false,
                            onFocusChanged = {},
                            onClick = {},
                            onBackToMenu = {},
                            modifier = Modifier
                                .offset { IntOffset(AvatarX.roundToPx(), AvatarY.roundToPx()) }
                                // As the scaffold: with the menu on top and showing, it scrolls with the page.
                                .graphicsLayer { if (menuOnTop && !hideMenu) translationY = -pageScroll.floatValue }
                                .testTag("avatar")
                        )
                    }
                }
            }
            }
        }
        // A test window never gets window focus by itself; a TV's does, and Compose needs it to hold focus and
        // take key events.
        rule.runOnUiThread {
            val decor = rule.activity.window.decorView
            decor.dispatchWindowFocusChanged(true)
            val content = rule.activity.findViewById<android.view.ViewGroup>(android.R.id.content).getChildAt(0)
            // The Compose host view inside the ComposeView takes focus, as on the TV.
            val host = (content as android.view.ViewGroup).getChildAt(0)
            host.requestFocus()
            // A TV driven by a remote is never in touch mode, and buttons only take focus outside it; a test window
            // starts in touch mode.
            inputMode!!.requestInputMode(androidx.compose.ui.input.InputMode.Keyboard)
        }
        rule.waitForIdle()
        windowReady = true
        return pillFocus!!
    }

    // ---- Sample data ----

    private fun meta(
        id: String,
        name: String,
        series: Boolean = false,
        year: String = "2025",
        rating: Float? = 7.8f,
        genres: List<String> = listOf("Drama", "Thriller"),
        logo: Boolean = false,
        description: String? = SYNOPSIS
    ) = MetaPreview(
        id = id,
        type = if (series) ContentType.SERIES else ContentType.MOVIE,
        rawType = if (series) "series" else "movie",
        name = name,
        poster = art("poster", id, name),
        posterShape = PosterShape.POSTER,
        background = art("backdrop", id, name),
        logo = if (logo) art("logo", id, name) else null,
        description = description,
        releaseInfo = year,
        imdbRating = rating,
        genres = genres
    )

    private val featured = listOf(
        meta("tt1", "Severance", series = true, year = "2022", rating = 8.7f, genres = listOf("Mystery", "Sci-Fi"), logo = true),
        meta("tt2", "Dune: Part Two", year = "2024", rating = 8.5f, genres = listOf("Sci-Fi", "Adventure"), logo = true),
        meta("tt3", "The Bear", series = true, year = "2022", rating = 8.5f, genres = listOf("Comedy", "Drama"), logo = true),
        meta("tt4", "Sinners", year = "2025", rating = 7.7f, genres = listOf("Horror", "Thriller"), logo = true),
        meta("tt5", "Andor", series = true, year = "2022", rating = 8.5f, genres = listOf("Sci-Fi", "Action"), logo = true),
        meta("tt6", "One Battle After Another", year = "2025", rating = 8.1f, genres = listOf("Action", "Comedy"), logo = true)
    )

    private fun names(prefix: String, vararg titles: String) =
        titles.mapIndexed { i, t -> meta("$prefix:${i + 1}", t, series = prefix.contains("show"), logo = i % 2 == 0) }

    private val builtIns = BuiltInRowsRepository.Rows(
        trendingWeek = names("trend", "Weapons", "The Pitt", "Alien: Earth", "Superman", "Wednesday", "F1", "Peacemaker", "The Long Walk"),
        topMoviesToday = names("topmovie", "The Conjuring: Last Rites", "Weapons", "F1", "Superman", "Nobody 2", "Freakier Friday", "The Naked Gun", "Materialists", "Jurassic World Rebirth", "Ballerina", "Thunderbolts*"),
        topShowsToday = names("topshow", "Wednesday", "Alien: Earth", "The Paper", "Task", "Peacemaker", "Platonic", "The Gilded Age", "Slow Horses", "Dexter: Resurrection"),
        becauseYouWatched = BuiltInRowsRepository.BecauseYouWatched(
            "Severance", names("byw", "Dark", "Mr. Robot", "Black Mirror", "Silo", "Devs", "Westworld", "Fringe")
        ),
        forYou = emptyList()
    )

    private fun posterItem(m: MetaPreview) = ModernCarouselItem(
        key = m.id, title = m.name, subtitle = m.releaseInfo, imageUrl = m.poster,
        heroPreview = HeroPreview(
            title = m.name, logo = m.logo, description = m.description, contentTypeText = null,
            isSeries = m.type == ContentType.SERIES, yearText = m.releaseInfo, imdbText = m.imdbRating?.toString(),
            genres = m.genres.asStable(), poster = m.poster, backdrop = m.background, imageUrl = m.poster
        ),
        payload = ModernPayload.Catalog(m.id, m.id, m.rawType, "", m.name, m.releaseInfo, m.rawType),
        metaPreview = m
    )

    private fun catalogRow(addon: String, type: String, id: String, title: String, vararg titles: String) = HeroCarouselRow(
        key = "row_${addon}_${type}_$id", title = title, globalRowIndex = 0,
        items = titles.mapIndexed { i, t -> posterItem(meta("poster:$type:${i + 1}", t, series = type == "series")) }.asStable(),
        catalogId = id, addonId = addon, apiType = type
    )

    private fun cwItem(id: String, name: String, episode: String?, percent: Float): ModernCarouselItem {
        val progress = WatchProgress(
            contentId = id, contentType = if (episode != null) "series" else "movie", name = name,
            poster = null, backdrop = art("backdrop", id, name), logo = null, videoId = id,
            season = if (episode != null) 2 else null, episode = if (episode != null) 4 else null, episodeTitle = null,
            position = (percent * 3_000_000).toLong(), duration = 3_000_000L, lastWatched = 0L
        )
        val item = ContinueWatchingItem.InProgress(progress = progress, episodeThumbnail = art("thumb", id, name))
        return ModernCarouselItem(
            key = "cw_$id", title = name, subtitle = episode, imageUrl = progress.backdrop,
            heroPreview = HeroPreview(
                title = name, logo = null, description = null, contentTypeText = null, yearText = null, imdbText = null,
                secondaryHighlightText = "${((1 - percent) * 50).toInt()}m left",
                genres = emptyList<String>().asStable(), poster = null, backdrop = progress.backdrop, imageUrl = progress.backdrop
            ),
            payload = ModernPayload.ContinueWatching(item)
        )
    }

    private fun presentationRows(): List<HeroCarouselRow> = listOf(
        HeroCarouselRow(
            key = MODERN_CONTINUE_WATCHING_ROW_KEY, title = "Continue Watching", globalRowIndex = 0,
            items = listOf(
                cwItem("cw1", "Severance", "S2 E4", 0.42f),
                cwItem("cw2", "The Bear", "S3 E2", 0.7f),
                cwItem("cw3", "Dune: Part Two", null, 0.25f),
                cwItem("cw4", "Slow Horses", "S4 E1", 0.1f)
            ).asStable()
        ),
        catalogRow("cinemeta", "movie", "top", "Popular - Movie",
            "Weapons", "Sinners", "F1", "Superman", "Materialists", "The Long Walk", "Nobody 2", "Eddington", "Bugonia", "Frankenstein"),
        HeroCarouselRow(
            key = "collection_studios", title = "Streaming Services", globalRowIndex = 0,
            items = listOf("Netflix", "Prime Video", "Disney+", "Max", "Apple TV+", "Hulu").mapIndexed { i, name ->
                ModernCarouselItem(
                    key = "folder$i", title = name, subtitle = null, imageUrl = art("folder", "f$i", name),
                    heroPreview = HeroPreview(
                        title = name, logo = null, description = null, contentTypeText = null, yearText = null, imdbText = null,
                        genres = emptyList<String>().asStable(), poster = null, backdrop = art("backdrop", "f$i", name), imageUrl = null
                    ),
                    payload = ModernPayload.CollectionFolder(
                        focusKey = "f$i", collectionId = "studios", collectionTitle = "Streaming Services", folderId = "f$i",
                        posterShape = PosterShape.LANDSCAPE, focusGlowEnabled = false, focusGifEnabled = false,
                        focusGifUrl = null, heroBackdropUrl = null, heroVideoUrl = null, titleLogoUrl = null
                    )
                )
            }.asStable()
        ),
        catalogRow("cinemeta", "series", "top", "Popular - Series",
            "Wednesday", "The Pitt", "Alien: Earth", "Task", "The Paper", "Peacemaker", "Dept. Q", "Andor", "Slow Horses")
    )

    /** Stands in for the ViewModel and the TMDB lookups; every title gets a tag, runtime and genres. */
    private inner class PreviewSource(
        smart: List<com.nuvio.tv.core.home.smart.SmartHighlightRow> = emptyList()
    ) : NewLookHomeSource {
        override val smartHighlights = MutableStateFlow(smart)
        override val memory = NewLookHomeMemory().apply { featuredOrder = featured.map { it.id } }
        override val scrollToTop = MutableStateFlow(0)
        override val trailerUrls: Map<String, String> = emptyMap()
        override val trailerAudioUrls: Map<String, String> = emptyMap()
        override val builtInRows = MutableStateFlow(builtIns)
        override suspend fun refreshBuiltIns() = Unit
        override fun cachedDetails(id: String): NewLookDetails = detailsFor(id)
        override suspend fun details(item: MetaPreview, withTag: Boolean, topTen: Set<String>) = detailsFor(item.id)
        override fun requestTrailer(itemId: String, title: String, releaseInfo: String?, apiType: String, surfaceHeightPx: Int?) = Unit
        override fun requestLazyCatalogLoad(catalogKey: String) = Unit
        override fun onEvent(event: HomeEvent) = Unit

        private fun detailsFor(id: String) = NewLookDetails(
            genres = listOf("Drama", "Thriller"),
            runtimeMinutes = 100 + abs(id.hashCode()) % 60,
            tag = FeaturedTag.entries[abs(id.hashCode()) % FeaturedTag.entries.size],
            tagSeason = 3
        )
    }

    private companion object {
        const val SYNOPSIS = "A team's careful plan comes apart in one long night, and the people they trusted most " +
            "turn out to have been planning something of their own all along."

        fun art(kind: String, id: String, title: String) =
            "https://preview.nuvio/$kind/${java.net.URLEncoder.encode(id, "UTF-8")}/${java.net.URLEncoder.encode(title, "UTF-8")}"
    }
}

/** Draws stand-in artwork for preview URLs: a coloured gradient with the title, or a logo of just the title. */
private object PreviewArt : Interceptor {
    override suspend fun intercept(chain: Interceptor.Chain): ImageResult {
        val url = chain.request.data as? String ?: return chain.proceed()
        EspnArt.bitmap(url)?.let { return SuccessResult(image = it.asImage(), request = chain.request, dataSource = DataSource.NETWORK) }
        if (!url.startsWith("https://preview.nuvio/")) return chain.proceed()
        val parts = url.removePrefix("https://preview.nuvio/").split('/')
        val kind = parts[0]
        val id = java.net.URLDecoder.decode(parts[1], "UTF-8")
        val title = java.net.URLDecoder.decode(parts[2], "UTF-8")
        return SuccessResult(image = draw(kind, id, title).asImage(), request = chain.request, dataSource = DataSource.MEMORY)
    }

    private fun draw(kind: String, id: String, title: String): Bitmap {
        val (w, h) = when (kind) {
            "poster" -> 342 to 513
            "logo" -> 600 to 200
            "folder" -> 640 to 360
            else -> 1280 to 720
        }
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        if (kind == "logo") {
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.WHITE
                typeface = bold
                textSize = fitText(title.uppercase(), w * 0.95f, 120f, bold)
                setShadowLayer(8f, 0f, 3f, 0x99000000.toInt())
            }
            canvas.drawText(title.uppercase(), 8f, h * 0.7f, paint)
            return bitmap
        }
        val hue = (abs(title.hashCode()) % 360).toFloat()
        val a = android.graphics.Color.HSVToColor(floatArrayOf(hue, 0.65f, 0.55f))
        val b = android.graphics.Color.HSVToColor(floatArrayOf((hue + 50) % 360, 0.75f, 0.18f))
        canvas.drawRect(0f, 0f, w.toFloat(), h.toFloat(), Paint().apply {
            shader = LinearGradient(0f, 0f, w.toFloat(), h.toFloat(), a, b, Shader.TileMode.CLAMP)
        })
        // A few soft shapes so it reads as artwork rather than a flat swatch.
        val shape = Paint(Paint.ANTI_ALIAS_FLAG)
        repeat(4) { i ->
            shape.color = android.graphics.Color.HSVToColor(40 + i * 15, floatArrayOf((hue + i * 70) % 360, 0.5f, 0.9f))
            val r = h * (0.18f + 0.09f * ((abs(id.hashCode()) shr i) % 4))
            canvas.drawCircle(w * (0.2f + 0.22f * i), h * (0.3f + 0.15f * (i % 3)), r, shape)
        }
        if (kind == "poster") {
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.WHITE
                typeface = bold
                textSize = fitText(title, w * 0.88f, 44f, bold)
                setShadowLayer(6f, 0f, 2f, 0xAA000000.toInt())
            }
            canvas.drawText(title, w * 0.06f, h * 0.9f, paint)
        }
        return bitmap
    }

    private fun fitText(text: String, width: Float, max: Float, typeface: Typeface): Float {
        val paint = Paint().apply { this.typeface = typeface; textSize = max }
        val measured = paint.measureText(text)
        return if (measured <= width) max else max * width / measured
    }
}

/**
 * Noble fork: real ESPN artwork for the match screens, fetched on the build machine, so sign-off pictures show
 * the same competition logos as the TV. Each image is also saved next to the screenshots (espn-*.png).
 */
private object EspnArt {
    private val logos = mutableMapOf<String, String?>()
    private val bitmaps = mutableMapOf<String, Bitmap?>()

    private fun get(url: String): ByteArray? = runCatching {
        val c = java.net.URL(url).openConnection() as java.net.HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 8000
        c.setRequestProperty("User-Agent", "Mozilla/5.0")
        c.inputStream.use { it.readBytes() }
    }.getOrNull()

    private fun save(name: String, bytes: ByteArray) = runCatching {
        val dir = java.io.File("build/newlook-preview").apply { mkdirs() }
        java.io.File(dir, "espn-" + name.lowercase().replace(Regex("[^a-z0-9]+"), "-") + ".png").writeBytes(bytes)
    }

    /** The competition's logo URL from ESPN's scoreboard; also saves the crests of that day's teams. */
    fun leagueLogo(code: String): String? = logos.getOrPut(code) {
        val json = get("https://site.api.espn.com/apis/site/v2/sports/soccer/$code/scoreboard")?.toString(Charsets.UTF_8)
            ?: return@getOrPut null
        Regex("\"team\":\\{[^{}]*?\"displayName\":\"([^\"]+)\"[^{}]*?\"logo\":\"(https://[^\"]+)\"")
            .findAll(json).take(8).forEach { m -> get(m.groupValues[2])?.let { save("team-" + m.groupValues[1], it) } }
        Regex("\"logos\":\\[\\{[^}]*?\"href\":\"(https://[^\"]+)\"").find(json)?.groupValues?.get(1)
            ?.also { url -> get(url)?.let { save("league-$code", it) }; debug += "$code ${url.substringAfter("espncdn.com")}"; saveDebug() }
    }

    private val crests: Map<String, String> by lazy {
        listOf("eng.1", "eng.2", "esp.1", "ger.1", "fra.1", "ita.1").flatMap { code ->
            val json = get("https://site.api.espn.com/apis/site/v2/sports/soccer/$code/teams")?.toString(Charsets.UTF_8).orEmpty()
            Regex("\"displayName\":\"([^\"]+)\"((?!\"displayName\").)*?\"logos\":\\[\\{[^}]*?\"href\":\"(https://[^\"]+)\"")
                .findAll(json).map { it.groupValues[1].lowercase() to it.groupValues[3] }.toList()
                .also { debug += "$code: ${json.length} bytes, ${it.size} crests" }
        }.toMap().also { saveDebug() }
    }
    private val debug = mutableListOf<String>()

    /** What the crest lookup found, as a picture next to the screenshots (the workflow only keeps pictures). */
    private fun saveDebug() = runCatching {
        val bmp = Bitmap.createBitmap(900, 40 + 36 * debug.size, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp); c.drawColor(android.graphics.Color.BLACK)
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = android.graphics.Color.WHITE; textSize = 26f }
        debug.forEachIndexed { i, line -> c.drawText(line, 16f, 40f + 36 * i, p) }
        val out = java.io.ByteArrayOutputStream(); bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        save("debug-crests", out.toByteArray())
    }

    /** A club's crest URL from ESPN's team lists, by the name the provider uses. */
    fun crest(team: String): String? = team.lowercase().let { n ->
        crests[n] ?: crests.entries.firstOrNull { it.key.startsWith(n) || n.startsWith(it.key) }?.value
    }

    /** Saves one club crest next to the screenshots (for the addon's tile pictures). */
    fun saveCrest(name: String, url: String) { get(url)?.let { save("team-$name", it) } }

    fun bitmap(url: String): Bitmap? {
        if (!Regex("^https://([a-z0-9.]*espncdn\\.com/|raw\\.githubusercontent\\.com/tv-logo/)").containsMatchIn(url)) return null
        return bitmaps.getOrPut(url) {
            get(url)?.let { android.graphics.BitmapFactory.decodeByteArray(it, 0, it.size) }
        }
    }
}
