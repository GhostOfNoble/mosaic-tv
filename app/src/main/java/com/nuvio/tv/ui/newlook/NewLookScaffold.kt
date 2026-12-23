package com.nuvio.tv.ui.newlook

import kotlin.math.roundToInt
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import androidx.tv.material3.Text
import com.nuvio.tv.DrawerItem
import com.nuvio.tv.LocalContentFocusRequester
import com.nuvio.tv.LocalSidebarExpanded
import com.nuvio.tv.ui.components.ProfileAvatarCircle
import com.nuvio.tv.ui.navigation.NuvioNavHost
import com.nuvio.tv.ui.navigation.Screen
import com.nuvio.tv.ui.theme.NuvioLayout
import com.nuvio.tv.ui.util.rememberDrawerItemFocusRequesters
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.hazeSource
import kotlinx.coroutines.launch

/**
 * What the new look's menu tells the screens under it. Home uses it to draw across the sidebar's column, to embed
 * the top tab bar in its page (menu on top), and to know when the hidden menu is showing.
 */
@Stable
class NewLookChrome internal constructor(
    val menuOnTop: Boolean,
    val hideMenu: Boolean,
    /** Start padding root screens get (see [RootScreenInset]); Home draws across it. */
    val contentInset: Dp,
    /** The screens the menu shows on, which get [contentInset]. */
    val rootRoutes: Set<String>,
    private val menuFocusedState: State,
    private val focusTopBarAction: () -> Unit,
    private val backOpensMenuState: androidx.compose.runtime.State<Boolean>,
    private val immersiveState: androidx.compose.runtime.MutableState<Boolean>,
    private val topBarContent: @Composable (onDown: () -> Unit, modifier: Modifier) -> Unit,
    private val pageScroll: androidx.compose.runtime.MutableFloatState
) {
    internal class State {
        var pill by mutableStateOf(false)
        var bar by mutableStateOf(false)
        var avatar by mutableStateOf(false)
        /** Noble fork: Mum mode, the profile icon takes focus only when Up from her first row asks for it. */
        var avatarArmed by mutableStateOf(false)
        val any: Boolean get() = pill || bar || avatar
    }

    val topBarFocused: Boolean get() = menuFocusedState.bar

    /**
     * How far Home's page has scrolled from the top, in px. With the menu on top and showing, the avatar moves up with
     * it, as the tab bar it sits beside is part of the page (it stayed put over the first row's title before).
     */
    fun reportPageScroll(px: Float) {
        pageScroll.floatValue = px
    }

    /** Menu on top: moves focus to the current screen's tab (Up from Home's window). */
    fun focusTopBar() = focusTopBarAction()

    /**
     * Noble fork: Back on a section (Search, Live, Calendar...) lands on that section's menu icon, never on Home. The
     * nav host's own Back outranks the scaffold's, so each section asks for this itself (see rootScreen).
     */
    val backOpensMenu: Boolean get() = backOpensMenuState.value && !menuFocusedState.any

    fun openMenu() = focusTopBarAction()

    /** Noble fork: focus is on the menu (a section icon, the tab bar or the profile icon). */
    val menuFocused: Boolean get() = menuFocusedState.any

    internal var goHomeAction: () -> Unit = {}

    /** Noble fork: Back on a section's icon opens Home, with focus on Home's icon (Back again leaves the app). */
    fun goHome() = goHomeAction()

    /** Noble fork: a screen showing something full screen (Live's zoomed-out picture); the menu stays out of it. */
    var immersive: Boolean
        get() = immersiveState.value
        set(value) {
            immersiveState.value = value
        }

    /** Menu on top: the glass tab bar, for Home to place in its page. [onDown] is where Down goes from it. */
    @Composable
    fun TopBar(onDown: () -> Unit, modifier: Modifier = Modifier) = topBarContent(onDown, modifier)
}

val LocalNewLookChrome = staticCompositionLocalOf<NewLookChrome?> { null }

/**
 * A menu screen's room for the sidebar, inside the screen rather than around the navigation area: around it, the
 * screens that draw under the sidebar (Home, Settings, Calendar...) were cut off at its edge while they faded in, so
 * the strip left of the sidebar showed black until the fade ended.
 */
@Composable
internal fun RootScreenInset(route: String, content: @Composable () -> Unit) {
    val chrome = LocalNewLookChrome.current
    val inset = if (chrome != null && route in chrome.rootRoutes) chrome.contentInset else 0.dp
    Box(modifier = Modifier.fillMaxSize().padding(start = inset)) { content() }
}

/**
 * Stretches a root screen's background left across the column the scaffold leaves for the sidebar, as Home does, so
 * the sidebar sits on the page's own colours rather than a strip of the app background.
 */
@Composable
internal fun Modifier.underSidebar(): Modifier {
    val inset = LocalNewLookChrome.current?.contentInset ?: 0.dp
    if (inset <= 0.dp) return this
    return layout { measurable, constraints ->
        val extra = inset.roundToPx()
        val width = constraints.maxWidth + extra
        val placeable = measurable.measure(constraints.copy(minWidth = width, maxWidth = width))
        layout(constraints.maxWidth, constraints.maxHeight) { placeable.place(-extra, 0) }
    }
}

private val PillWidth = 56.dp
private val PillPadding = 8.dp
private val IconSlot = 40.dp
private val IconGap = 22.dp
private val IconSize = 22.dp
internal val SidebarColumn = 96.dp
private val AvatarSize = 36.dp
internal val AvatarX = 30.dp
internal val AvatarY = 12.dp
private val BarHeight = 36.dp
private val BarTop = 12.dp

/**
 * The new look's navigation: a liquid-glass pill of icons on the left (or a glass tab bar on top), the profile
 * avatar at Home's top-left, and the content. Behaves like the classic sidebar: Left from a screen's left edge or
 * Back moves into the menu, Right (or Down from the top bar) goes back, Back again from the menu leaves the app.
 */
@Composable
internal fun NewLookScaffold(
    longPressBackHeld: MutableState<Boolean>,
    navController: NavHostController,
    startDestination: String,
    currentRoute: String?,
    rootRoutes: Set<String>,
    drawerItems: List<DrawerItem>,
    selectedDrawerRoute: String?,
    hideMenu: Boolean,
    menuOnTop: Boolean,
    notificationStyle: com.nuvio.tv.data.local.NotificationStyle,
    activeProfileName: String,
    activeProfileColorHex: String,
    activeProfileAvatarImageUrl: String?,
    showProfileSelector: Boolean,
    onSwitchProfile: () -> Unit,
    onNavigate: (String) -> Unit,
    onExitApp: () -> Unit,
    navigateToRoute: (String) -> Unit,
    drawerIcon: @Composable (item: DrawerItem, tint: Color, modifier: Modifier) -> Unit,
    /** Noble fork: Mum mode. No menu or profile switching; Back from a menu screen goes Home, and from Home exits. */
    simpleMode: Boolean = false
) {
    val showMenu = currentRoute in rootRoutes && !simpleMode
    val onHome = currentRoute == Screen.Home.route
    val onRoot = currentRoute in rootRoutes
    val focusManager = LocalFocusManager.current
    val scope = rememberCoroutineScope()
    val contentFocusRequester = remember { FocusRequester() }
    val itemFocus = rememberDrawerItemFocusRequesters(drawerItems)
    val avatarFocus = remember { FocusRequester() }
    val focusState = remember { NewLookChrome.State() }
    var focusedIndex by remember { mutableIntStateOf(-1) }
    // Non-Home screens with the menu on top: the bar is an overlay that shows only while it has focus.
    var overlayBarShown by remember { mutableStateOf(false) }
    val avatarNotify = remember { AvatarNotifyState() }

    val barItems = remember(drawerItems) { topBarOrder(drawerItems) }
    val leftGate = remember { SidebarLeftGate() }
    val pageScroll = remember { androidx.compose.runtime.mutableFloatStateOf(0f) }
    val latestRoute = rememberUpdatedState(currentRoute)
    var focusNavJob by remember { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    var menuHoldRoute by remember { mutableStateOf<String?>(null) }
    var menuHoldUntilMs by remember { androidx.compose.runtime.mutableLongStateOf(0L) }

    fun focusAfterLayout(requester: FocusRequester) {
        scope.launch {
            repeat(2) { withFrameNanos { } }
            runCatching { requester.requestFocus() }
        }
    }

    fun selectedOrFirst(): String? =
        selectedDrawerRoute?.takeIf { route -> drawerItems.any { it.route == route } } ?: drawerItems.firstOrNull()?.route

    fun openMenu() {
        // Noble fork: Mum mode has no menu; Up from Home's first row goes to the profile icon instead.
        if (simpleMode) {
            // Noble fork (noble.33 test): on the TV the profile icon still couldn't be reached in Mum mode (cause not
            // found), so Up from the top of her Home opens Who's watching straight away.
            if (onHome && showProfileSelector) onSwitchProfile()
            return
        }
        val route = selectedOrFirst() ?: return
        if (menuOnTop && !onHome) overlayBarShown = true
        focusAfterLayout(itemFocus.getValue(route))
    }

    fun closeMenu() {
        overlayBarShown = false
        menuHoldUntilMs = 0L
        menuHoldRoute = null
        focusNavJob?.cancel()
        // Noble fork: not every screen attaches the content requester (Settings doesn't), and then focus stayed stuck
        // in the menu. Fall back to moving focus out of the menu towards the screen.
        val outOfMenu = if (menuOnTop) FocusDirection.Down else FocusDirection.Right
        val attached = runCatching { contentFocusRequester.requestFocus() }.isSuccess
        if (!attached) focusManager.moveFocus(outOfMenu)
        scope.launch {
            withFrameNanos { }
            if (focusState.any) focusManager.moveFocus(outOfMenu)
        }
    }

    // Noble fork: the left menu follows focus. Resting on a section for a moment opens it, with no click, and focus
    // stays in the menu while the new screen loads (a screen opening can take focus for its content).
    fun openOnFocus(route: String) {
        focusNavJob?.cancel()
        focusNavJob = scope.launch {
            kotlinx.coroutines.delay(MENU_FOLLOW_FOCUS_DELAY_MS)
            if (!focusState.pill || route == latestRoute.value) return@launch
            menuHoldRoute = route
            menuHoldUntilMs = android.os.SystemClock.elapsedRealtime() + MENU_HOLD_FOCUS_MS
            onNavigate(route)
            navigateToRoute(route)
            repeat(2) { withFrameNanos { } }
            // Noble fork: keep focus on whichever item the user is on now (they may have moved on meanwhile).
            val current = drawerItems.getOrNull(focusedIndex)?.route ?: route
            runCatching { itemFocus.getValue(current).requestFocus() }
        }
    }

    fun onPillFocusChanged(hasFocus: Boolean) {
        focusState.pill = hasFocus
        if (!hasFocus) {
            focusNavJob?.cancel()
            // Noble fork: a screen that just opened can take focus; bring it back to the item the user is on NOW (not
            // the one that opened, which pulled focus back a step and made Down need two presses), and only if focus
            // hasn't already come back to the menu by then.
            if (menuHoldRoute != null && android.os.SystemClock.elapsedRealtime() < menuHoldUntilMs) {
                scope.launch {
                    withFrameNanos { }
                    if (focusState.pill) return@launch
                    val route = drawerItems.getOrNull(focusedIndex)?.route ?: menuHoldRoute ?: return@launch
                    runCatching { itemFocus.getValue(route).requestFocus() }
                }
            }
        }
    }

    // Noble fork: OK on a menu item never moves into the page (only Right does). If the page isn't open yet it opens,
    // and focus stays on the item, as when resting on it.
    fun click(route: String) {
        focusNavJob?.cancel()
        if (route == latestRoute.value) {
            // Noble fork: OK on Home while on Home takes the page back to the top (the only menu item that does
            // anything on OK); focus stays on the menu.
            if (route == Screen.Home.route) navigateToRoute(route)
            return
        }
        menuHoldRoute = route
        menuHoldUntilMs = android.os.SystemClock.elapsedRealtime() + MENU_HOLD_FOCUS_MS
        onNavigate(route)
        navigateToRoute(route)
        scope.launch {
            repeat(2) { withFrameNanos { } }
            runCatching { itemFocus.getValue(route).requestFocus() }
        }
    }

    LaunchedEffect(showMenu) {
        if (!showMenu) overlayBarShown = false
    }
    LaunchedEffect(overlayBarShown, focusState.bar) {
        // The overlay bar goes away once focus has left it.
        if (overlayBarShown && !focusState.bar) {
            repeat(3) { withFrameNanos { } }
            if (!focusState.bar) overlayBarShown = false
        }
    }

    BackHandler(enabled = simpleMode && currentRoute in rootRoutes) {
        if (longPressBackHeld.value) return@BackHandler
        if (currentRoute == Screen.Home.route) onExitApp() else navigateToRoute(Screen.Home.route)
    }
    BackHandler(enabled = showMenu && !focusState.any) { openMenu() }
    // Noble fork: Mum mode, Back on the profile icon goes back down to her rows (not out of the app).
    BackHandler(enabled = simpleMode && onHome && focusState.avatar) {
        focusState.avatarArmed = false
        closeMenu()
    }
    BackHandler(enabled = showMenu && focusState.any) {
        if (longPressBackHeld.value) return@BackHandler
        // Noble fork: on a section's icon Back goes to Home's icon; on Home's, out of the app.
        if (onHome) onExitApp() else click(Screen.Home.route)
    }

    val topBar: @Composable (() -> Unit, Modifier) -> Unit = { onDown, modifier ->
        GlassTabBar(
            items = barItems,
            selectedRoute = selectedDrawerRoute,
            itemFocus = itemFocus,
            onFocusChanged = { focusState.bar = it },
            onClick = ::click,
            onLeftFromFirst = {
                if (onRoot) focusAfterLayout(avatarFocus)
            },
            onDown = onDown,
            drawerIcon = drawerIcon,
            modifier = modifier
        )
    }
    // The chrome is remembered, so it reaches the bar and the menu through the latest lambdas (which see the
    // current route), never the ones from when it was made.
    val latestTopBar by rememberUpdatedState(topBar)
    val latestOpenMenu by rememberUpdatedState(::openMenu)
    val immersiveState = remember { mutableStateOf(false) }
    val backOpensMenuState = rememberUpdatedState(showMenu && !immersiveState.value)
    // Root screens make room for the sidebar only while it stays on screen; hidden or on top, they use the full
    // width (Genres and Search had a wasted column on the left).
    val sidebarInset = if (!menuOnTop && !hideMenu) NuvioLayout.tokens.sidebarContentOffset else 0.dp
    val chrome = remember(menuOnTop, hideMenu, barItems, selectedDrawerRoute, onHome, rootRoutes) {
        NewLookChrome(
            menuOnTop = menuOnTop,
            hideMenu = hideMenu,
            contentInset = sidebarInset,
            rootRoutes = rootRoutes,
            menuFocusedState = focusState,
            focusTopBarAction = { latestOpenMenu() },
            backOpensMenuState = backOpensMenuState,
            immersiveState = immersiveState,
            topBarContent = { onDown, modifier -> latestTopBar(onDown, modifier) },
            pageScroll = pageScroll
        )
    }
    chrome.goHomeAction = { click(Screen.Home.route) }

    // Menu glass at Blur: the screens are recorded for the sidebar to blur, only while it can show (never over the
    // player, whose video isn't the app's to read) and on Android 12 and up, where the blur is drawn live.
    val menuHaze = remember {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) HazeState() else null
    }
    val blursMenu = menuHaze != null && LocalMenuGlass.current == MENU_GLASS_BLUR && showMenu && !menuOnTop &&
        currentRoute?.startsWith("player") != true

    Box(
        modifier = Modifier
            .fillMaxSize()
            .onPreviewKeyEvent { event ->
                if (longPressBackHeld.value && event.key == Key.Back) {
                    if (event.type == KeyEventType.KeyUp) longPressBackHeld.value = false
                    return@onPreviewKeyEvent true
                }
                false
            }
    ) {
        // The sidebar's column, in the page colour, for screens that don't draw under the sidebar: the app's background
        // is see-through while Home is up (Home paints the whole screen itself). Home draws over this.
        if (showMenu && sidebarInset > 0.dp) {
            Box(
                modifier = Modifier
                    .fillMaxHeight()
                    .width(sidebarInset)
                    .background(com.nuvio.tv.ui.theme.NuvioTheme.colors.Background)
            )
        }
        // The screens take the whole width; menu screens leave the sidebar's room themselves (RootScreenInset).
        Box(
            modifier = Modifier
                .fillMaxSize()
                .then(if (blursMenu && menuHaze != null) Modifier.hazeSource(state = menuHaze) else Modifier)
                .onPreviewKeyEvent { event ->
                    if (event.key == Key.DirectionLeft && event.type == KeyEventType.KeyDown) {
                        leftGate.onLeftDown(event.nativeKeyEvent.eventTime, event.nativeKeyEvent.repeatCount)
                    }
                    // Long-press Back on a root screen goes straight to the menu.
                    if (event.key == Key.Back && event.type == KeyEventType.KeyDown && showMenu &&
                        !focusState.any && event.nativeKeyEvent.isLongPress
                    ) {
                        if (!longPressBackHeld.value) {
                            longPressBackHeld.value = true
                            openMenu()
                        }
                        return@onPreviewKeyEvent true
                    }
                    false
                }
                .onKeyEvent { event ->
                    // Left from a screen's left edge moves into the sidebar.
                    if (!menuOnTop && showMenu && !focusState.any && event.type == KeyEventType.KeyDown &&
                        event.key == Key.DirectionLeft
                    ) {
                        // Only a held Left, or a fresh one after a pause, opens the sidebar (SidebarLeftGate): the
                        // sidebar's onEnter asks the gate when focus search heads into it, and so does this when there
                        // was nothing at all to move to. A quick press that found nothing (a lazy list still
                        // scrolling) tries once more a frame later.
                        if (focusManager.moveFocus(FocusDirection.Left)) {
                            if (!focusState.any) leftGate.onMoved()
                        } else if (leftGate.mayOpen()) {
                            openMenu()
                        } else if (event.nativeKeyEvent.repeatCount == 0) {
                            scope.launch {
                                withFrameNanos { }
                                if (!focusState.any && focusManager.moveFocus(FocusDirection.Left) && !focusState.any) leftGate.onMoved()
                            }
                        }
                        true
                    } else {
                        false
                    }
                }
        ) {
            CompositionLocalProvider(
                LocalSidebarExpanded provides focusState.any,
                LocalContentFocusRequester provides contentFocusRequester,
                LocalNewLookChrome provides chrome
            ) {
                NuvioNavHost(
                    navController = navController,
                    startDestination = startDestination
                )
            }
        }

        if (showMenu && !menuOnTop && !immersiveState.value) {
            val shown = !hideMenu || focusState.any
            val reveal by animateFloatAsState(
                targetValue = if (shown) 1f else 0f,
                animationSpec = tween(240, easing = FastOutSlowInEasing),
                label = "menuReveal"
            )
            if (hideMenu && reveal > 0f) {
                // Hidden menu: a dark scrim behind it while it's in.
                Box(
                    modifier = Modifier
                        .fillMaxHeight()
                        .width(240.dp)
                        .graphicsLayer { alpha = reveal }
                        .background(
                            Brush.horizontalGradient(
                                0f to Color(0xE0060606),
                                0.45f to Color(0x8C060606),
                                1f to Color.Transparent
                            )
                        )
                )
            }
            Box(
                modifier = Modifier
                    .align(Alignment.CenterStart)
                    .width(SidebarColumn)
                    .graphicsLayer {
                        alpha = reveal
                        translationX = (1f - reveal) * -28.dp.toPx()
                    },
                contentAlignment = Alignment.Center
            ) {
                CompositionLocalProvider(LocalMenuHaze provides menuHaze.takeIf { blursMenu }) {
                GlassPill(
                    items = drawerItems,
                    selectedRoute = selectedDrawerRoute,
                    focused = focusState.pill,
                    focusedIndex = focusedIndex,
                    itemFocus = itemFocus,
                    onFocusChanged = ::onPillFocusChanged,
                    onItemFocused = { index ->
                        focusedIndex = index
                        drawerItems.getOrNull(index)?.let { openOnFocus(it.route) }
                    },
                    onClick = ::click,
                    onUpFromFirst = { if (onRoot) focusAfterLayout(avatarFocus) },
                    onRight = ::closeMenu,
                    mayEnterWithLeft = leftGate::mayOpen,
                    drawerIcon = drawerIcon
                )
                }
            }
        }

        if (showMenu && menuOnTop && !onHome && overlayBarShown && !immersiveState.value) {
            // The bar over a non-Home screen, with a scrim from the top.
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(120.dp)
                    .background(Brush.verticalGradient(listOf(Color(0xE0060606), Color.Transparent)))
            )
            Box(modifier = Modifier.fillMaxWidth().padding(top = BarTop), contentAlignment = Alignment.TopCenter) {
                topBar({ closeMenu() }, Modifier)
            }
            LaunchedEffect(Unit) { openMenu() }
        }

        // Voice search's light, across the whole screen and over the sidebar, as the launcher's is: inside the screens'
        // area it stopped at the sidebar's column.
        com.nuvio.tv.ui.screens.search.VoiceListeningGlowHost()

        // Notifications: drawn under the avatar so style 2 grows out from behind it. Over the player only the
        // player's own ones show, always as the island (the avatar isn't drawn there); the rest wait for it to close.
        val onPlayer = currentRoute?.startsWith("player") == true
        // The player's own notices go with it, so none replays over the page it returns to.
        LaunchedEffect(onPlayer) { if (!onPlayer) NewLookNotifications.dropPlayerNotices() }
        if (!onPlayer) {
            // Auto quality's notices belong to the player alone.
            NotificationHost(
                style = notificationStyle,
                avatar = avatarNotify,
                shows = {
                    it.kind != NewLookNotifications.Kind.QUALITY_UP && it.kind != NewLookNotifications.Kind.QUALITY_DOWN
                }
            )
        } else {
            NotificationHost(
                style = com.nuvio.tv.data.local.NotificationStyle.ISLAND,
                avatar = avatarNotify,
                shows = { it.kind.forPlayer }
            )
        }

        // Noble fork: Mum mode keeps the profile icon on Home so profiles can still be switched.
        val simpleAvatar = simpleMode && onHome
        // Noble fork (noble.24 test): the profile icon shows on every menu section, not only Home (Nuvio Echo's rule),
        // so Who's watching can always be found.
        // Noble fork (23 Dec, Nabil's photo): nothing of the chrome over full-screen video (Live TV full screen sets
        // immersive); the profile picture was drawn over the channel's logo.
        if (!immersiveState.value && ((showMenu && onRoot) || simpleAvatar || avatarNotify.visible)) {
            val avatarShown = (showMenu && onRoot && (!hideMenu || focusState.any)) || simpleAvatar || avatarNotify.visible
            val avatarReveal by animateFloatAsState(
                targetValue = if (avatarShown) 1f else 0f,
                animationSpec = tween(280, easing = FastOutSlowInEasing),
                label = "avatarReveal"
            )
            // Menu on top and showing: the avatar scrolls away with the page and its tab bar.
            val scrollsWithPage = menuOnTop && !hideMenu && showMenu && onHome
            val lift by animateFloatAsState(
                targetValue = if (avatarNotify.lifted) 1f else 0f,
                animationSpec = spring(dampingRatio = 0.6f, stiffness = 300f),
                label = "avatarLift"
            )
            ProfileBubble(
                name = activeProfileName,
                colorHex = activeProfileColorHex,
                avatarImageUrl = activeProfileAvatarImageUrl,
                focusRequester = avatarFocus,
                // Mum mode: always focusable on her Home (Up or Left from her first card reaches it).
                canFocus = (focusState.any && showMenu && onRoot) || simpleAvatar,
                onFocusChanged = {
                    focusState.avatar = it
                    if (!it) focusState.avatarArmed = false
                },
                onClick = { if (showProfileSelector) onSwitchProfile() },
                onBackToMenu = {
                    if (simpleMode) {
                        focusState.avatarArmed = false
                        closeMenu()
                    } else {
                        val route = if (menuOnTop) barItems.firstOrNull()?.route else drawerItems.firstOrNull()?.route
                        route?.let { focusAfterLayout(itemFocus.getValue(it)) }
                    }
                },
                modifier = Modifier
                    .offset { IntOffset(AvatarX.roundToPx(), AvatarY.roundToPx()) }
                    .graphicsLayer {
                        alpha = avatarReveal
                        val s = (0.82f + 0.18f * avatarReveal) * (1f + 0.08f * lift)
                        scaleX = s
                        scaleY = s
                        translationX = 6.dp.toPx() * lift
                        // A notification brings it back into view wherever the page is.
                        if (scrollsWithPage && !avatarNotify.visible) translationY = -pageScroll.floatValue
                    }
            )
        }
    }
}

/** Menu on top follows Netflix: Search first, the screens as words, Settings last. */
private fun topBarOrder(items: List<DrawerItem>): List<DrawerItem> {
    val search = items.filter { it.route == Screen.Search.route }
    val settings = items.filter { it.route == Screen.Settings.route }
    return search + items.filter { it !in search && it !in settings } + settings
}

// ---------------------------------------------------------------------------------------------
// The pill
// ---------------------------------------------------------------------------------------------

@Composable
internal fun GlassPill(
    items: List<DrawerItem>,
    selectedRoute: String?,
    focused: Boolean,
    focusedIndex: Int,
    itemFocus: Map<String, FocusRequester>,
    onFocusChanged: (Boolean) -> Unit,
    onItemFocused: (Int) -> Unit,
    onClick: (String) -> Unit,
    onUpFromFirst: () -> Unit,
    onRight: () -> Unit,
    /** Asked when Left from a screen heads into the pill; false keeps focus where it is (see SidebarLeftGate). */
    mayEnterWithLeft: () -> Boolean = { true },
    drawerIcon: @Composable (item: DrawerItem, tint: Color, modifier: Modifier) -> Unit
) {
    val selectedIndex = items.indexOfFirst { it.route == selectedRoute }.coerceAtLeast(0)
    val at = if (focused && focusedIndex in items.indices) focusedIndex else selectedIndex
    val shape = androidx.compose.foundation.shape.RoundedCornerShape(28.dp)
    // Noble fork: under Mosaic the current screen's icon is gold, the star line's colour.
    val selectedTint = if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color(0xFFE6E6E6)
    Box(
        modifier = Modifier
            .width(PillWidth)
            .menuFrost(shape)
            .glassSurface(shape, glints = false)
            .onFocusChanged { onFocusChanged(it.hasFocus) }
            .focusProperties {
                onEnter = {
                    if (requestedFocusDirection == FocusDirection.Left) {
                        if (!mayEnterWithLeft()) {
                            cancelFocusChange()
                        } else {
                            items.getOrNull(selectedIndex)?.let { runCatching { itemFocus.getValue(it.route).requestFocus() } }
                        }
                    }
                }
            }
            .focusGroup()
            .onPreviewKeyEvent { event ->
                if (event.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                when (event.key) {
                    Key.DirectionRight -> {
                        onRight()
                        true
                    }
                    Key.DirectionLeft -> true
                    Key.DirectionUp -> {
                        if (focusedIndex <= 0) onUpFromFirst()
                        else items.getOrNull(focusedIndex - 1)?.let { runCatching { itemFocus.getValue(it.route).requestFocus() } }
                        true
                    }
                    Key.DirectionDown -> {
                        items.getOrNull(focusedIndex + 1)?.let { runCatching { itemFocus.getValue(it.route).requestFocus() } }
                        true
                    }
                    else -> false
                }
            }
            .padding(PillPadding)
    ) {
        // Blur's glass, the whole pill (past the padding the contents sit in).
        MenuBlur(
            shape = shape,
            modifier = Modifier
                .matchParentSize()
                .layout { measurable, constraints ->
                    val pad = PillPadding.roundToPx()
                    val placeable = measurable.measure(
                        androidx.compose.ui.unit.Constraints.fixed(constraints.maxWidth + pad * 2, constraints.maxHeight + pad * 2)
                    )
                    layout(constraints.maxWidth, constraints.maxHeight) { placeable.place(-pad, -pad) }
                }
        )
        PillLens(at = at, focused = focused)
        Column(verticalArrangement = Arrangement.spacedBy(IconGap)) {
            items.forEachIndexed { index, item ->
                key(item.route) {
                    var itemFocused by remember { mutableStateOf(false) }
                    val selected = item.route == selectedRoute
                    val tint by androidx.compose.animation.animateColorAsState(
                        targetValue = when {
                            // Noble fork (noble.22 test): under Mosaic the icon in the focus circle is gold too.
                            itemFocused -> if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color.White
                            // Noble fork (noble.26 test): while moving through the menu only the item under focus is
                            // gold; the page you're on keeps a small dot instead (below).
                            selected && !focused -> selectedTint
                            else -> Color(0xFF9E9E9E)
                        },
                        // Noble fork (noble.24 test): the gold lands with the press, not after it.
                        animationSpec = tween(60),
                        label = "pillIconTint"
                    )
                    Box(
                        modifier = Modifier
                            .size(IconSlot)
                            .focusRequester(itemFocus.getValue(item.route))
                            .onFocusChanged {
                                itemFocused = it.isFocused
                                if (it.isFocused) onItemFocused(index)
                            }
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null
                            ) { onClick(item.route) },
                        contentAlignment = Alignment.Center
                    ) {
                        drawerIcon(item, tint, Modifier.size(IconSize))
                        if (selected && focused && !itemFocused) {
                            Box(
                                Modifier
                                    .align(Alignment.BottomCenter)
                                    .padding(bottom = 1.dp)
                                    .size(5.dp)
                                    .background(selectedTint, androidx.compose.foundation.shape.CircleShape)
                            )
                        }
                        if (item.route == Screen.Calendar.route && com.nuvio.tv.ui.screens.calendar.CalendarBadge.visible) {
                            // Noble fork: a new episode is out today.
                            Box(
                                Modifier
                                    .align(Alignment.TopEnd)
                                    .size(8.dp)
                                    .background(com.nuvio.tv.ui.theme.Mosaic.Gold, androidx.compose.foundation.shape.CircleShape)
                            )
                        }
                    }
                }
            }
        }
    }
}

/**
 * The glass lens behind the icons. At rest it sits faintly on the current screen's icon; with the menu focused it
 * brightens, swells past the pill's sides and flows to the focused icon, stretching toward where it's going first.
 */
@Composable
private fun PillLens(at: Int, focused: Boolean) {
    val lensEdge = if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color.White
    val density = LocalDensity.current
    val step = with(density) { (IconSlot + IconGap).toPx() }
    val y by animateFloatAsState(
        targetValue = at * step,
        // Noble fork (noble.24 test): the lens slid and wobbled (a soft spring plus a stretch) for about half a
        // second, which felt like lag. It now lands in 110 ms with no bounce, so every press reads at once.
        animationSpec = tween(MENU_LENS_MS, easing = androidx.compose.animation.core.FastOutSlowInEasing),
        label = "lensY"
    )
    val grow by animateFloatAsState(if (focused) 1.14f else 1f, tween(MENU_LENS_MS), label = "lensGrow")
    val alpha by animateFloatAsState(if (focused) 1f else 0.55f, tween(MENU_LENS_MS), label = "lensAlpha")
    Box(
        modifier = Modifier
            // 48 wide in the pill's 40-wide content: requiredSize keeps it a full circle, centred on the icon (size
            // was squeezed to 40, an oval sitting 4 dp left of the icon); only the vertical nudge is needed.
            .offset(y = (-4).dp)
            // Moved by layout, not the layer's translation: a translated layer here was drawn clipped to where it
            // started (the top bar's lens, in the JVM preview), so it showed as a stub off the first item.
            .offset { IntOffset(0, y.roundToInt()) }
            .graphicsLayer {
                this.alpha = alpha
                scaleX = grow
                scaleY = grow
            }
            .requiredSize(48.dp)
            .glassLens(androidx.compose.foundation.shape.CircleShape)
            // Noble fork (noble.26 test): a thin gold edge on the lens while the menu has focus, like the cards' ring.
            .drawWithContent {
                drawContent()
                if (focused) {
                    val w = 1.5.dp.toPx()
                    drawCircle(
                        color = lensEdge,
                        radius = size.minDimension / 2f - w / 2f,
                        style = androidx.compose.ui.graphics.drawscope.Stroke(w)
                    )
                }
            }
    )
}

// ---------------------------------------------------------------------------------------------
// The top bar
// ---------------------------------------------------------------------------------------------

@Composable
internal fun GlassTabBar(
    items: List<DrawerItem>,
    selectedRoute: String?,
    itemFocus: Map<String, FocusRequester>,
    onFocusChanged: (Boolean) -> Unit,
    onClick: (String) -> Unit,
    onLeftFromFirst: () -> Unit,
    onDown: () -> Unit,
    drawerIcon: @Composable (item: DrawerItem, tint: Color, modifier: Modifier) -> Unit,
    modifier: Modifier = Modifier
) {
    var hasFocus by remember { mutableStateOf(false) }
    var focusedIndex by remember { mutableIntStateOf(-1) }
    val bounds = remember { mutableStateMapOf<Int, Pair<Float, Float>>() }
    val selectedIndex = items.indexOfFirst { it.route == selectedRoute }.coerceAtLeast(0)
    val at = if (hasFocus && focusedIndex in items.indices) focusedIndex else selectedIndex
    val shape = androidx.compose.foundation.shape.RoundedCornerShape(19.dp)
    val selectedTint = if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color(0xFFE6E6E6)
    Box(
        modifier = modifier
            .height(BarHeight)
            // Clear glass, as the sidebar's: a frosted fill stood out gray against the page.
            .glassSurface(shape)
            .onFocusChanged {
                hasFocus = it.hasFocus
                onFocusChanged(it.hasFocus)
            }
            .focusGroup()
            .onPreviewKeyEvent { event ->
                if (event.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                when (event.key) {
                    Key.DirectionDown -> {
                        onDown()
                        true
                    }
                    Key.DirectionUp -> true
                    Key.DirectionLeft -> {
                        if (focusedIndex <= 0) onLeftFromFirst()
                        else items.getOrNull(focusedIndex - 1)?.let { runCatching { itemFocus.getValue(it.route).requestFocus() } }
                        true
                    }
                    Key.DirectionRight -> {
                        items.getOrNull(focusedIndex + 1)?.let { runCatching { itemFocus.getValue(it.route).requestFocus() } }
                        true
                    }
                    else -> false
                }
            }
            .padding(3.dp)
    ) {
        val target = bounds[at]
        if (target != null) {
            val x by animateFloatAsState(target.first, tween(MENU_LENS_MS, easing = androidx.compose.animation.core.FastOutSlowInEasing), label = "barLensX")
            val w by animateFloatAsState(target.second, tween(MENU_LENS_MS, easing = androidx.compose.animation.core.FastOutSlowInEasing), label = "barLensW")
            val alpha by animateFloatAsState(if (hasFocus) 1f else 0.55f, tween(200), label = "barLensAlpha")
            val density = LocalDensity.current
            Box(
                modifier = Modifier
                    // Moved by layout, not the layer's translation (see PillLens).
                    .offset { IntOffset(x.roundToInt(), 0) }
                    .graphicsLayer {
                        this.alpha = alpha
                        val s = if (hasFocus) 1.06f else 1f
                        scaleX = s
                        scaleY = if (hasFocus) 1.14f else 1f
                    }
                    .width(with(density) { w.toDp() })
                    .height(30.dp)
                    .glassLens(androidx.compose.foundation.shape.RoundedCornerShape(15.dp))
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
            items.forEachIndexed { index, item ->
                key(item.route) {
                    var itemFocused by remember { mutableStateOf(false) }
                    val selected = item.route == selectedRoute
                    val color = when {
                        // Noble fork (noble.22 test): under Mosaic the icon in the focus circle is gold too.
                        itemFocused -> if (com.nuvio.tv.ui.theme.isMosaic) com.nuvio.tv.ui.theme.Mosaic.Gold else Color.White
                        selected -> selectedTint
                        else -> Color(0xFF9E9E9E)
                    }
                    val iconOnly = item.route == Screen.Search.route || item.route == Screen.Settings.route
                    Box(
                        modifier = Modifier
                            .height(30.dp)
                            .widthIn(min = 32.dp)
                            .onGloballyPositioned { bounds[index] = it.positionInParent().x to it.size.width.toFloat() }
                            .focusRequester(itemFocus.getValue(item.route))
                            .onFocusChanged {
                                itemFocused = it.isFocused
                                if (it.isFocused) focusedIndex = index
                            }
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null
                            ) { onClick(item.route) }
                            .padding(horizontal = if (iconOnly) 9.dp else 14.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        if (iconOnly) {
                            drawerIcon(item, color, Modifier.size(16.dp))
                        } else {
                            Text(text = item.label, color = color, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------------------------

/** The active profile's avatar at Home's top-left, outside the menu. OK opens the profile picker. */
@Composable
internal fun ProfileBubble(
    name: String,
    colorHex: String,
    avatarImageUrl: String?,
    focusRequester: FocusRequester,
    canFocus: Boolean,
    onFocusChanged: (Boolean) -> Unit,
    onClick: () -> Unit,
    onBackToMenu: () -> Unit,
    modifier: Modifier = Modifier
) {
    var focused by remember { mutableStateOf(false) }
    val mosaic = com.nuvio.tv.ui.theme.isMosaic
    val scale by animateFloatAsState(if (focused) 1.06f else 1f, tween(200), label = "avatarScale")
    val ring = focusRingColor
    Box(
        modifier = modifier
            .size(AvatarSize)
            .graphicsLayer {
                scaleX *= scale
                scaleY *= scale
            }
            .focusRequester(focusRequester)
            .focusProperties { this.canFocus = canFocus }
            .onFocusChanged {
                focused = it.isFocused
                onFocusChanged(it.isFocused)
            }
            .onPreviewKeyEvent { event ->
                if (event.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                when (event.key) {
                    Key.DirectionDown, Key.DirectionRight -> {
                        onBackToMenu()
                        true
                    }
                    // Noble fork (6 Dec regression): Up from the profile icon reaches the update bar when it shows.
                    Key.DirectionUp -> {
                        com.nuvio.tv.core.noble.UpdateBarFocus.focus()
                        true
                    }
                    Key.DirectionLeft -> true
                    else -> false
                }
            }
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick
            )
    ) {
        ProfileAvatarCircle(
            name = name,
            colorHex = colorHex,
            size = AvatarSize,
            avatarImageUrl = avatarImageUrl,
            imageCrossfade = false,
            // Noble fork (noble.26 test): under Mosaic a thin gold ring always frames the avatar (so it belongs to the
            // theme), and focus makes it a bright 3 dp gold ring, as on the cards. Otherwise a 1 px ring while focused.
            modifier = Modifier.drawWithContent {
                drawContent()
                if (focused || mosaic) {
                    val w = (if (focused && mosaic) 3.dp else if (mosaic) 1.5.dp else 1.dp).toPx()
                    drawCircle(
                        color = if (mosaic) com.nuvio.tv.ui.theme.Mosaic.Gold.copy(alpha = if (focused) 1f else 0.55f) else ring,
                        radius = size.minDimension / 2f + (if (focused) 3.dp.toPx() else 1.dp.toPx()) + w / 2f,
                        style = androidx.compose.ui.graphics.drawscope.Stroke(w)
                    )
                }
            }
        )
    }
}

/** Noble fork: how long focus rests on a menu section before it opens. */
// Noble fork: 600 ms (was 350). Opening a screen while moving down the menu made each press feel slow; now a screen
// opens only once you rest on its item.
private const val MENU_FOLLOW_FOCUS_DELAY_MS = 600L
/** Noble fork (noble.24 test): how long the menu's focus lens takes to reach the next icon. */
private const val MENU_LENS_MS = 110
/** Noble fork: how long after a section opens the menu keeps focus while the screen loads. */
private const val MENU_HOLD_FOCUS_MS = 1_500L
