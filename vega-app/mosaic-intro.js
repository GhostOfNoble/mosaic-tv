/* The Mosaic intros, drawn as in the Android app (ui/screens/player/MosaicPortal.kt).
   One gold line draws the five-point star, then the picture flies through it to black.
   - launch: on the page's deep blue, with MOSAIC. Once per start; any key skips it.
   - night: on black, without the word, before a film or show is played for the first time; Back skips it.
   A plain script, because the launch intro starts before the app itself has loaded. */
(function installMosaicIntro(window, document) {
  "use strict";

  var SOUND = "assets/sounds/mosaic_sting.m4a";
  var GOLD = "#e8b54e";
  // The design's stage is 1600 x 900; drawing at 1280 x 720 keeps it smooth on a stick.
  var WIDTH = 1280;
  var HEIGHT = 720;
  var STAGE = WIDTH / 1600;
  var CENTRE_X = 800;
  var CENTRE_Y = 375;
  var RADIUS = 187.5;
  var LINE = 15;
  var CROSSING = 0.382;
  var BACK_KEYS = [8, 27, 461, 10009];
  var LAUNCH = {
    total: 5190,
    drawStart: 350,
    drawEnd: 1950,
    wordIn: 1890,
    flyStart: 3790,
    fly: 1400,
    sound: 1850,
    ground: "#000"
  };
  var NIGHT = {
    total: 2400,
    drawStart: 150,
    drawEnd: 1050,
    flyStart: 1600,
    fly: 800,
    sound: 950,
    ground: "#050608"
  };

  var points = [];
  var lines = [];
  for (var k = 0; k < 5; k += 1) {
    var angle = ((-90 + 72 * k) * Math.PI) / 180;
    points.push([CENTRE_X + RADIUS * Math.cos(angle), CENTRE_Y + RADIUS * Math.sin(angle)]);
  }
  for (var i = 0; i < 5; i += 1) {
    lines.push([points[(2 * i) % 5], points[(2 * i + 2) % 5]]);
  }
  var LENGTH = Math.sqrt(
    Math.pow(lines[0][1][0] - lines[0][0][0], 2) + Math.pow(lines[0][1][1] - lines[0][0][1], 2)
  );

  function clamp(value) {
    return Math.min(1, Math.max(0, value));
  }
  function smooth(value) {
    var x = clamp(value);
    return x * x * (3 - 2 * x);
  }
  function smoother(value) {
    var x = clamp(value);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }
  function along(line, part) {
    return [
      line[0][0] + (line[1][0] - line[0][0]) * part,
      line[0][1] + (line[1][1] - line[0][1]) * part
    ];
  }
  function stroke(ctx, from, to, width) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from[0], from[1]);
    ctx.lineTo(to[0], to[1]);
    ctx.stroke();
  }
  function makeCanvas() {
    var canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    return canvas;
  }

  // The star's line up to `progress` (0 to 5 sides), weaving over and under itself.
  function drawStar(ctx, progress) {
    ctx.strokeStyle = GOLD;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = LINE;
    ctx.beginPath();
    ctx.moveTo(lines[0][0][0], lines[0][0][1]);
    for (var side = 0; side < 5 && progress > side; side += 1) {
      var end = along(lines[side], clamp(progress - side));
      ctx.lineTo(end[0], end[1]);
    }
    ctx.stroke();
    ctx.lineCap = "butt";
    var half = (LINE * 1.9) / LENGTH;
    for (side = 0; side < 5; side += 1) {
      if (progress < side + CROSSING + half) continue;
      // Clear the line below, then draw this one over the gap.
      ctx.globalCompositeOperation = "destination-out";
      stroke(
        ctx,
        along(lines[side], CROSSING - half),
        along(lines[side], CROSSING + half),
        LINE * 2.3
      );
      ctx.globalCompositeOperation = "source-over";
      stroke(
        ctx,
        along(lines[side], Math.max(0, CROSSING - half * 1.6)),
        along(lines[side], Math.min(progress - side, CROSSING + half * 1.6)),
        LINE
      );
    }
    if (progress >= 5) return;
    var tip = along(lines[Math.floor(progress)], progress - Math.floor(progress));
    var glint = ctx.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], 42.5);
    glint.addColorStop(0, "rgba(255, 240, 200, 0.95)");
    glint.addColorStop(1, "rgba(255, 220, 150, 0)");
    ctx.fillStyle = glint;
    ctx.fillRect(tip[0] - 50, tip[1] - 50, 100, 100);
  }

  function drawFrame(ctx, star, design, time) {
    var starCtx = star.getContext("2d");
    var fly = clamp((time - design.flyStart) / design.fly);
    var zoom = Math.exp(Math.log(26) * fly * fly);
    var centreY = CENTRE_Y + (450 - CENTRE_Y) * smoother(fly);
    function camera(target) {
      target.setTransform(
        STAGE * zoom,
        0,
        0,
        STAGE * zoom,
        STAGE * (CENTRE_X - CENTRE_X * zoom),
        STAGE * (centreY - CENTRE_Y * zoom)
      );
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = design.ground;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (design === LAUNCH) {
      camera(ctx);
      var page = ctx.createRadialGradient(CENTRE_X, CENTRE_Y, 0, CENTRE_X, CENTRE_Y, 950);
      page.addColorStop(0, launchColours()[0]);
      page.addColorStop(0.55, launchColours()[1]);
      page.addColorStop(1, "#000");
      ctx.fillStyle = page;
      ctx.fillRect(-1600, -900, 4800, 2700);
    }
    var progress = smooth((time - design.drawStart) / (design.drawEnd - design.drawStart)) * 5;
    if (progress > 0) {
      starCtx.setTransform(1, 0, 0, 1, 0, 0);
      starCtx.clearRect(0, 0, WIDTH, HEIGHT);
      camera(starCtx);
      drawStar(starCtx, progress);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(star, 0, 0);
    }
    var word = design.wordIn
      ? smoother((time - design.wordIn) / 70) * (1 - smoother(fly / 0.35))
      : 0;
    if (word > 0) {
      camera(ctx);
      ctx.globalAlpha = word;
      ctx.fillStyle = "#f4efe4";
      ctx.font = "80px Marcellus, serif";
      ctx.textBaseline = "alphabetic";
      // Letter by letter: older engines have no letter spacing on a canvas.
      var letters = "MOSAIC".split("");
      var widths = letters.map(function measure(letter) {
        return ctx.measureText(letter).width + 27.5;
      });
      var x =
        813.75 -
        widths.reduce(function add(sum, width) {
          return sum + width;
        }, 0) /
          2;
      letters.forEach(function write(letter, index) {
        ctx.fillText(letter, x, 622.5);
        x += widths[index];
      });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // Pure black at the very end.
    ctx.globalAlpha = time >= design.total - 100 ? 1 : smoother(fly);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
  }

  // The intro runs before the profile is known, so it wears the theme last used on this TV (ThemeManager keeps it).
  var THEMES = {
    MOSAIC: ["#21409a", "#0a1640"],
    MOSAIC_NIGHT: ["#171b26", "#06070b"],
    MOSAIC_CASABLANCA: ["#17624f", "#072620"],
    MOSAIC_CHEFCHAOUEN: ["#3475b2", "#0b2a4a"],
    MOSAIC_FEZ: ["#701c2e", "#2a0810"]
  };
  var themeColours = null;
  function launchColours() {
    if (!themeColours) {
      try {
        themeColours = THEMES[window.localStorage.getItem("mosaicIntroTheme")];
      } catch (error) {
        themeColours = null;
      }
      themeColours = themeColours || THEMES.MOSAIC;
    }
    return themeColours;
  }

  var current = null;

  function onKey(event) {
    if (!current) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type !== "keydown" || event.repeat) return;
    if (current.design === LAUNCH || BACK_KEYS.indexOf(event.keyCode) >= 0) finish();
  }

  function finish() {
    var intro = current;
    if (!intro) return;
    current = null;
    window.clearTimeout(intro.watchdog);
    window.clearTimeout(intro.soundTimer);
    window.removeEventListener("keydown", onKey, true);
    if (intro.sound) {
      try {
        intro.sound.pause();
        intro.sound.removeAttribute("src");
        intro.sound.load();
      } catch (error) {
        // The sound is an extra.
      }
    }
    if (intro.node.parentNode) intro.node.parentNode.removeChild(intro.node);
    if (intro.onDone) intro.onDone();
  }

  function loadSound() {
    try {
      var sound = new window.Audio(SOUND);
      sound.preload = "auto";
      return sound;
    } catch (error) {
      return null;
    }
  }

  function play(design, onDone) {
    if (current || !document.body) return false;
    var node = makeCanvas();
    var ctx = node.getContext && node.getContext("2d");
    if (!ctx || !window.requestAnimationFrame) return false;
    node.id = "mosaic-intro";
    node.setAttribute("aria-hidden", "true");
    node.style.cssText =
      "position:fixed;left:0;top:0;width:100%;height:100%;z-index:10000;background:#000";
    document.body.appendChild(node);
    var intro = {
      design: design,
      node: node,
      onDone: onDone,
      sound: loadSound(),
      soundTimer: null,
      // Never left up, whatever happens to the drawing.
      watchdog: window.setTimeout(finish, design.total + 2500)
    };
    current = intro;
    window.addEventListener("keydown", onKey, true);
    // A canvas does not wait for a font.
    if (document.fonts && document.fonts.load) document.fonts.load("80px Marcellus");
    var star = makeCanvas();
    var started = 0;
    function frame(now) {
      if (current !== intro) return;
      if (!started) {
        started = now;
        intro.soundTimer = window.setTimeout(function startSound() {
          var playing = intro.sound && intro.sound.play();
          if (playing && playing.catch) playing.catch(function silent() {});
        }, design.sound);
      }
      var time = now - started;
      if (time >= design.total) {
        finish();
        return;
      }
      try {
        drawFrame(ctx, star, design, time);
        if (intro.sound) intro.sound.volume = 1 - clamp((time - design.flyStart) / design.fly);
      } catch (error) {
        finish();
        return;
      }
      window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
    return true;
  }

  window.MosaicIntro = {
    playLaunch: function playLaunch(onDone) {
      return play(LAUNCH, onDone);
    },
    playNight: function playNight(onDone) {
      return play(NIGHT, onDone);
    },
    stop: finish,
    isActive: function isActive() {
      return Boolean(current);
    },
    // Lets a test look at one moment.
    drawAt: function drawAt(canvas, night, time) {
      drawFrame(canvas.getContext("2d"), makeCanvas(), night ? NIGHT : LAUNCH, time);
    }
  };

  // Only Mosaic's own package plays it: the other platforms' builds are Nuvio's.
  if (window.__NUVIO_PLATFORM__ === "vega") window.MosaicIntro.playLaunch();
})(window, document);
