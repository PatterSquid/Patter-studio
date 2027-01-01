# Patter Studio

Patter Studio is a single file HTML app (opened in Microsoft Edge) that makes animated clips for a Glaswegian adult
comedy and news YouTube channel: charts, timelines, world maps, flights, flyovers, pictograms, newspapers, a chalkboard
Story animator and a B roll tab (chalk drawn over or around real video). Clips are exported as MP4 or PNG sequences and
finished in After Effects.

This repo is both the source and the live update channel. **Anything pushed to `main` reaches the user's computer the
next time he opens the app**, so test before pushing.

## How updates reach him

* The installed file is a launcher (`dev/src/launcher.html`, built into `dev/dist/Patter-Studio-Launcher.html`). On
  opening it reads `version.json` from this repo; if the version is newer than what it has, it downloads `app/patter-studio.html`,
  keeps it in IndexedDB and opens it. A version that throws before it finishes starting is marked bad and it falls back
  to the previous one. Offline it opens the saved copy.
* Packs: the app reads `packs/index.json` on opening and downloads any pack whose `version` is higher than the one it has.
* Projects: the app reads `projects/index.json` and downloads any project whose `rev` (a fingerprint publish.py makes)
  has changed. They wait under From Claude in the Project window (a dot shows on the Project button) until he opens them.
  To send him a finished video, put its `.patter.json` (the same format as Save file, with `name` and an optional `note`)
  in `projects/`, publish and push.
* So: **new feature or fix** = bump `dev/VERSION`, build, test, publish, push. **New animation content** = add or update a
  pack JSON in `packs/` (bump its version), publish, push. A reinstall is never needed.

## Working on it

```
cd dev
python3 build.py                 # joins story/ chunks into src/story.js, builds dist/
python3 -m http.server 8765      # in dev/, then open http://127.0.0.1:8765/dist/test.html (local d3 and a small test map)
python3 publish.py "notes"       # copies the build to app/, writes version.json and packs/index.json, makes the installer zip
git add -A && git commit && git push origin main
```

* `dev/VERSION` is `YYYY.MM.DD.N`: **the date it is published (his date, UK time) and the revision that day, starting at 1**.
  So the first publish on 30 October 2026 is `2026.10.30.1`, then `.2`, `.3`; the first on the next day is `2026.10.31.1`.
  Check today's date before bumping (do not carry on an earlier day's date). Bump it for every app change you publish, or
  the launcher will not pick it up.
* Story (the chalk animator, also used by B roll) lives in `dev/story/*.js` chunks, joined in the order in `story/ORDER`.
  Edit the chunks, never `src/story.js` (it is generated).
* Tests use Playwright with the preinstalled Chromium. `dev/tests/` has the main ones (random clicking on every tab,
  render sweeps, undo round trips, launcher update and rollback, packs UI). They were written with absolute paths from
  the original session; adjust paths before running.
* Headless Chromium cannot encode H.264, so check exports with PNG sequences or by drawing frames directly.
* `dev/src/repair.js` (`Repair.clip`) mends every clip as it loads (saved state, opened files, templates, From Claude
  projects, the clips inside a Video and the tab clips in Studio frames) against its tab's `defaults()`. It only mends
  structure (a list where a value belongs, a value where a list belongs, numbers that are not numbers, empty top level
  values, broken corners, Story actions without a start or length); plain values may legitimately swap type (a Story spot
  is "left" or 660, a beard is true or "stubble"), so it leaves those alone. `tests/repair_check.py` proves it changes
  nothing in good settings (examples, his projects, pack set pieces, random clicking); `tests/damaged.js` (run with
  `tests/runjs.py tests/damaged.js '{"n":40,"repair":true,"mods":["story"]}'`) feeds every tab damaged settings.
* `defaults()` must hand out fresh objects (`tests/shared_defaults.js`), and opening a tab's panel must not change its
  clip (`tests/panel_tidy.js`); either breaks redo. Undo also ignores changes nobody made (between an undo or redo and his
  next click, key or typing), so a panel tidying up or a picture finishing loading never wipes the redo list.
* Other checks: `tests/leak.py` (memory over a long session), `tests/prof.py <tab>` (frame times and hot spots at
  1080p). The map tabs draw the globe with WebGL, which headless Chromium emulates in software (about 250 ms a frame
  here, a few ms on his PC), so do not chase map frame times in tests. Run browsers one or two at a time: there are two
  cores and five browsers at once get killed for memory. Never `pkill -f` a pattern that also appears in your own
  command line (it kills your shell).
* `tests/launch.py` makes its pretend releases from the current build, dated 2099, in `dev/fakehome/` (served by the
  test server, gitignored). `tests/video2.py` needs `dev/tmp_dogclip.webm` (any short WebM: `ffmpeg -f lavfi -i
  testsrc=size=640x360:rate=30 -t 4 -c:v libvpx dev/tmp_dogclip.webm`).
* Keeping his computer free (he found it slow, November 2026): the preview player (`E.Player`) rests while paused with
  nothing changing and nobody touching anything (checks five times a second instead of every refresh; any pointer, key,
  typing or player call wakes it), and only writes the time and Play label when they change. Whether anything changed
  needs the clip's settings written out and compared, so that is done only when something may have changed them (a press,
  a key, typing, a drag with the button held, `save()` in app.js calling `player.wake()`) and otherwise four times a
  second: moving the mouse across the window costs nothing however long the video is.
* **An even beat for the preview** (polish pass, November 2026): when a tab cannot be drawn inside one screen refresh the
  player shows a new picture every second (or third, fourth) refresh, each held the same length, instead of as many as it
  can at uneven gaps (`div`, `vs` in `E.Player`). Up: pictures late one time in four for two checks running (a stumble as
  playing starts does not count); past two refreshes only when half are late and the drawing is why. Down: when the
  drawing would fit the quicker beat with room to spare, never straight after a failed try (the wait doubles each time, up
  to half a minute). Remembered per tab in `beatOf`. A tab that keeps up is never slowed: do not add a rule that slows on
  drawing cost alone (it dropped tabs that held 60 to 30). `tests/pacing.py out.json 2 <slowdown> vsync <tabs>` measures
  it with frames started only on a 60 a second screen's refreshes (headless Chromium otherwise starts the next frame at
  any gap, which hides the judder). On the stand in for a slow laptop (screen at scale 2, processor slowed 2 and 3
  times) pictures held the same length went from between 52 and 94 in a hundred to between 86 and 100; at full speed
  nothing changes (60 a second before and after). The numbers move a few points from run to run here. The editor's
  overlay on the preview (`drawOverlay`) does nothing while playing with nothing selected and the pointer elsewhere (it
  was cleared and handed to the screen every frame), and clocks rewritten every frame are `contain`ed so the page is not
  measured again for them. The Speed check reports pictures really shown and the beat (`player.pictures`, `player.beat`).
* Checks added in the polish pass: `tests/popdet.js` (runjs: every tab's example frame by frame at 60 a second, lists single
  frames that change far more than their neighbours; `{"mods":["story"]}` picks tabs. The Story example lists six and B roll two on
  every build: they are the cuts between scenes, not faults), `tests/ui_metrics.py` (where the browser's
  time goes: start up, each tab idle and playing, a heavy Video timeline scrubbed, dragged, zoomed), `tests/pacing.py`.
* **Paint cost** (second pass, November 2026): script time is tiny everywhere; a frame's time is painting, and a canvas only
  paints when it is read, so profiles put it all on `getImageData`. `tests/opcost.py <tab> [moment 0..1]` paints every call
  of one frame on its own and lists the lines of code that cost most; `tests/slowframes.py <tab> [n]` lists a tab's slowest
  moments; `tests/samepix.py <tabs> <n> [portA portB]` compares frames from two builds (serve the old one on 8766 from a
  worktree). What costs: anything drawn resampled over much of the frame (under the camera's zoom or at a fraction of a
  pixel: about 6 ms at 1080p here for a full frame, 0.6 ms for a plain copy). Fixed: the chart panel grain is sampled
  unsmoothed (it was 12 ms of a 21 ms frame; faint noise looks the same, at most 6 levels in 255 different); Story's baked
  scenery is cropped to where it has drawing (`trimBake`, pixel identical; worst frames 27 to 14 ms); Newspaper cards
  draw from halved copies near their size on screen (`cardMip`; exports too since the motion pass). Left as they are on
  purpose: the zooming background (unsmoothed it shimmers), Story's chalk speckle (bold, would shimmer), the Studio's
  plant strips and rain beads (the life of the room).
* **How it answers the hand** (third pass, November 2026: "runs like a proper software"). `tests/tour.py out.json [tabs]`
  goes round every tab with real clicks, typing, a slider drag, a scrub and a short play and records long tasks (over
  50 ms), the slowest input event, frame gaps and where the browser's time went; `tests/prof_step.py
  <boot|open:TAB|play:TAB|slider:TAB|type:TAB|idle:TAB>` is a processor profile of one such step, with the browser's own
  calls charged to the function that made them; `tests/idle.py` shows what each tab does untouched (all under 2 in a
  hundred busy, five checks a second). What was found and fixed:
  * Story and B roll: every step of a zoom or Whole board slider baked the scenery at that size (and `prebake` did the same
    in idle time): a fifth of a second a step. Now, paused in the editor, a size is baked only once it has stayed asked for (`bakedSoon`, 140 ms;
    `prebake` 300 ms; the scenery is drawn live meanwhile; playing and exports always bake). Baked sizes were never let go:
    `keepBake` keeps the most recently used up to `BAKE_BUDGET` pixels. The chalk speckle tile is made once a colour
    (`patTile`; every new drawing surface made its own). Panel pictures are reused (`picPool`).
  * The Smooth preview started its helpers at 12 ms a frame, for clips the player now shows live at an even 30 or 60: two
    helpers each loading the whole app after every change, for a smaller, softer picture. It starts at 24 ms, or when the
    player has had to drop below 30 (`player.beat >= 3`). That was also the 340 ms stall on pressing Play in a video of
    Patter clips.
  * Chart labels: `numFmt` keeps its number formats (toLocaleString built one a label a frame). Studio `cloudTex` sums its
    noise a row at a time (70 ms to 17 the first time his studio is drawn; same numbers). Thumbnail text is measured once a
    wording, font and size (`laid`).
  * Before and after here: start up long tasks 614 to about 300 ms, opening Story 330 to about 90, Story slider drag 622 ms
    of stalls to none, B roll 302 to none, Play in the Video tab 340 to none. Frames without the preview flag are pixel
    for pixel what was published (`PREVIEW=0 tests/samepix.py`). Memory steady over `tests/leak.py`.
  * Left alone: the map tabs' first draw (the graphics card reading the globe back, slow only in this software browser),
    the first frame of each tab (one time drawing of its background and textures).
* The cloud workspace can be wiped between sessions (it was, mid polish pass): everything in `dev/tmp_*` and the scratch
  folder goes, the repo comes back as a fresh clone of `main`. So push work in progress to a branch as you go, and expect
  to remake fixtures: `tmp_cut/`, `tmp_dogclip.webm`, `tmp_noisy.wav`, voices (ffmpeg, flite), `tmp_room.png` and
  `tmp_marks.json` (from `dev/assets/studio-room.jpg` and `studio-marks.json`), `tmp_dnhome/` (links to `denoise/` and
  `cutout/`). His puppet, hand sheet and recordings cannot be remade: the Character tests need him to attach
  `Massive_v2.puppet` and his hand sheet again (or the art password to unlock `private/art.locked`). The Smooth preview
  (`SP` in app.js) only draws ahead when the tab's live drawing is slow (`player.drawMs` over 12 ms), with at most two
  helpers, and for clips with his puppet (`mainThread`, a big copy per helper) only once he presses Play. The background
  remover lets go of its model two minutes after he leaves the Thumbnail tab (`Cutout.rest`). **His laptop** (speed check,
  November 2026): Intel Iris Plus, 8 cores, 16 GB, screen at scale 2. Painting through its graphics card was 2 to 6 times
  slower than on the processor, so the player draws previews on a processor canvas (`willReadFrequently`) and copies the
  finished frame to `#prev` (gear: Draw on, `patter-draw`, `E.previewOnCpu`), and normal previews are at most 1.5 pixels
  per screen pixel. With that on, the top of engine.js makes every 2D canvas the page creates a processor canvas (scratch
  buffers made on the graphics card had to be copied back every frame: a fixed 40 ms in his Studio); helpers untouched.
  Studio clouds, the intro's squid (with its 12 outline copies) and its ink are drawn at the size they appear on screen
  (exports unchanged). Scratch buffers sized from the frame (1920) rather than the screen are the usual fixed cost to look for. The Speed check (? then Speed check, `speedCheck` in app.js) reports script, graphics card and
  processor time per tab and plays the current tab for real; ask him for it when he says something is slow. Measure idle use with the
  whole browser's CPU (renderer, GPU process), not just the page's scripts.
* Smooth motion matters to him. Story eases every change of pose (actions starting and ending, turning round) in
  `poseOf` (`dev/story/d.js`). `dev/tests/joints.js` tracks every joint of every action frame by frame and lists jumps; run it
  after touching poses (it uses the `Story._pose`, `_figure` and `_plan` test hooks).

## The animation review and editing with Claude (1 January 2027, published as 2027.01.01.1; branch `opus56`)

He asked (1 January 2027): "I want you to carry out a full review of all the animations on the programme. This includes the avatar
animator. Now you are opus 5.6, I want you to upgrade to opus 5.6 quality. Do this accross the entire programme. Also, you are
now really good at video editing. I want you to set up the main editor to be extremely claude friendly, and make it easy for you
to edit and animate an entire video on the timeline to a professional standard." Read as: look at every animation, fix what falls
short, keep every clip's length and what he has approved; and give Claude a way to cut a whole video on his timeline.

**What he published**: "Publish everything apart from the edit witj claude" (the same evening, after the fourth sample). So **Edit with Claude is not in his app**:
build.py leaves out `claude.js` and everything between `/*CLAUDE*/` and `/*END CLAUDE*/` (app.js, cut_insp.js), and stops if any of it is left. It is
in `dist/test.html` only, where `dev/claude/edit.py` uses it, so Claude can still cut his videos here. `dist/his-test.html` is his app exactly: test
that one (copy it over `dist/test.html`, run the checks, build again) before publishing. Do not put the feature in his app unless he asks. He has not
said what he thinks of the fourth sample or of any one animation in use: if he comes back on one, change that one.

### Editing a whole video
**Read `dev/claude/EDITING.md` first: it is the guide to doing it.** In short: a video is one written edit sheet (shots that start
on his words, what each shows, movement, lettering, captions, sounds), `PatterClaude` (`src/claude.js`) turns it into ordinary clips,
layers and tracks, reads a timeline back and looks it over. From the repo: `dev/claude/edit.py` (words, make, sheet, frame,
render). In the test build only (not his app): the Video tab's project panel, **Edit with Claude** (copies his video as text with the guide in it for any
Claude chat; he pastes the edit back; one undo takes it off).
* **His editing style is a simple YouTube video in the whole studio** (fourth go; the story of all four is in EDITING.md). Turned down: a fast choppy cut;
  chapter cards and dissolves ("2/10"); a close shot of him with pictures gliding in beside him ("Just weird. Why dont you show the whole of the studio?
  ... its a waste for you to just zoom into his face ... you are making it too complicated unnecessarily"). Now: one fixed wide shot of the whole room with
  him sat back in it, straight cuts to full screen pictures and back, and outside events timed to his words. **No zooms, no panels, no cards, no dissolves.**
  `build` puts the wide framing on by itself (`wide: false` stops it). `deskOut` in studio.js carries his desk to the edges of the picture when he is
  smaller than full size. `beside`, `section`, `tally` still work if he ever asks.
* The chalk story's `film` camera stepped sideways when it came back to the whole board; mended, and its framing is averaged over a second (`viewOf`).
* New in the editor and useful by hand too: **Titles** (`src/titles.js`: headline, name strap, big figure, quote, chapter card, points;
  comic or clean) and **Captions** (every word of the voice timed by the listener, three styles, a fixed word keeps its time,
  swearing as said or with stars) under Text. They are layer kinds (`title`, `captions`) that plug into `Layers.TYPES` through `Layers.ext`.
* **Sound effects are real recordings** now (`src/sfx.js`, made by `dev/sfx/make.py` from CC0 recordings in `dev/sfx/src`, credits in
  `dev/sfx/NOTICE.md`, 31 of them, 275 KB in the app). He called the intro's made up sounds artificial, and these were the same kind. Videos that
  used an old one keep it (it is a file in their project). An effect's id is `builtin-sfx-key`, so projects open with their sounds anywhere.
* `findMine` (app.js): a project from Claude names his files; the ones on his computer are found by name as it opens, his puppet and
  voice too. The export mix catches its last peaks (`mix` in cut_audio.js; nothing leaves over -0.5 dB).
* A voice put on by a sheet is brought to -14.5 LUFS by measuring the mix, and his pauses are found in the sound itself.

### The animations: what was wrong and what it is now
Lengths and the moments things land are as they were (checked tab by tab), so videos cut to them stay in step.
* **Charts**: lettering a third bigger (phones); scales count in whole steps (they read 3, 5, 8, 10, 13); names too wide lean, so every bar
  keeps its name (every other one was dropped); short bars lit from the top; the other bars step back while a callout lands and
  the callout always sits above its bar; a donut wedge that came out wrong. Classic charts untouched.
* **Timeline**: the line is as long as its cards need, the last shot holds every card whole, upright cards are bigger and fade as they pass
  under the title. **Pictogram**: bigger key, full rows. **Title banner** bigger everywhere.
* **Map, Flights, Flyover**: soft light and a glow on the globe (it was a hard edged crescent), better framing, names and flags that do
  not pile up, a redrawn plane that rides round the globe to far places. Czechia was blank in the EU example (`ALSO` names in geodata.js).
* **Story**: new camera `film` for new stories (sees the place, goes in on whoever acts, comes wide before the end); old ones keep theirs.
* **His character**: he moves his whole body now (`planStance`: leans in on what matters, sits back, shifts as thoughts change, his
  hands staying planted on the desk), on top of the face and hands as he approved them. `cfg.body: 'still'` turns it off. In his own tab the desk
  runs to the edges of the picture and there is a pool of light behind him. **The hands were not changed.**
* **Transitions**: the old simple zooms no longer show the picture's edges. Effects: invert reaches full.
* Looked at and left alone: the professional transitions, Newspaper, B roll, Studio, the intro.
* Frame times at full HD here are the same as before or a little less on every tab, except Flights on its example (85 to 100 ms: it shows more
  of the globe for longer). The globe's light is painted once (`LIT`) and laid on.
* Comparing his character between builds: link `tmp_heard_me.json` into the old build too, or it plays from the sound alone and the hands differ.
* Tools: `dev/claude/look.py`, `charts.py` (see EDITING.md); tests `claude_ui.py` (29 steps), `titles_damaged.py`. `tests/cut_ui.py` and
  friends need `dev/tmp_cut/` (ffmpeg, VP9).

## Layout: one frame for every tab

He asked for fewer, bigger tabs and then for the whole app to be tidy, professional and easy (November 2026). Every tab uses
the same frame; keep it that way:
* **Header** (54 px, never wraps): logo, the four tabs (`#tabs`: **Video** `data-mod=video`, **Graphics** `data-group=gfx`,
  **Audio** `data-mod=audio`, **Animator** `data-group=anim`), then on the right Saved, Undo and Redo (`#hdrUndo`,
  `#hdrRedo`), the project button (`#libBtn`, the project's name; it opens the Projects window, which also has New,
  Version history, Open a project file, Save to a file, Packs; `#histBtn`, `#openProj`, `#saveProj` stay in the DOM
  hidden), shortcuts, and the one **Export** (`#hdrExport`, class `cut-x`): `exportNow` in app.js (Video and the intro
  open the export window, a talking character too, Audio saves a WAV, Graphics and Animator open their export panel,
  `body.exp-open` showing `.card.export` as a floating panel; Ctrl+E exports straight away).
* **Red is only for Export and recording.** `button.primary` is solid cream; red stays on export buttons in dialogs.
* **Graphics and Animator** (`body.gfx`, `body.anim`): grid areas "rail prev insp / rail trans insp / rail tl tl". The
  tool strip (`#gfxRail` with the nine makers, `#animRail` with Studio and Character; buttons keep their `data-mod`) on
  the left; the preview in `.pvbox` (a size container: `#prevWrap` fits with `cq` units); the play bar (`.transport`:
  Play, scrubber, time, and the gear `.pvset` holding Preview quality, Autoplay, Smooth); the settings (`aside`) on the
  right with **Settings** and **Look** tabs (`.aside-tabs`, `aside[data-at]`), cards drawn as flat sections, help text
  clamped to two lines (all of it on hover); the timeline (`#timeline`) docked along the bottom. The timeline toolbar has
  one **+ Add** menu (`.tl-add`, `.tl-addmenu`: this tab's own things, then the layers; one with options opens its grid
  `.tl-pop`), Duplicate and Delete only while something is selected, the Snap pill (`.tl-snap`; the Video timeline's is `.ct-snap`), and on the right
  Fit (`.tl-fit`: all of the clip; opening a clip never goes below 30 px a second) and the zoom slider (`.tl-zoom`). Menus
  open upwards.
* **One look for both timelines and one play bar** (polish pass, November 2026: he asked for CapCut's standard, improving
  what is there, no new features). Both timelines have the orange clock in the corner (`.ct-corner`, `.tl-tc`, `E.tc`:
  minutes, seconds, frames), the same ruler (`E.rulerLabel`, a label every 70 px or so), the orange playhead moved by
  transform (never `left`: that made the page lay out every frame), a yellow snap line, zoom that keeps the moment under
  the pointer (Ctrl + wheel; steps in one refresh are applied once: `setZoom` in cut_ui.js, `setPps` in editor.js), and
  scrolling along when a bar, a trim or the playhead is dragged to the edge (`edgeScroll`). The play bar (`.transport`) is
  a round play button (`#playBtn`, an icon; `data-s` is Play or Pause), the clock (`#time`: `<b>` now, `<i>` the length),
  the scrubber and the gear. The Audio tab has the same play button and an orange playhead that is a moved line, not a
  canvas. Quiet motion only (short colour transitions, menus ease in, `prefers-reduced-motion` respected), slim dark
  scroll bars, drawn icons on the Video library's tabs. Keep to this vocabulary when adding anything.
* **Video** keeps its CapCut frame (library left, inspector right, timeline below); undo is in the header now.
* Nothing scrolls the page at 1366 by 768; only the panels scroll. Tests click tabs and rail buttons with JS
  (`button[data-mod=...]`) and add things through `.tl-add` then `.tl-addmenu button`.

## The motion pass on the Graphics tabs (November 2026, published as 2026.11.19.2)

After the Charts he asked for the quality of the animation in the other Graphics tabs to be raised ("the newspaper etc",
"not the actual animator", "remembering to make it efficient for export"). Scope: Newspaper, Timeline, Pictogram, World
map, Flights, Flyover. Story, B roll, Studio and Character are left alone unless he says otherwise. He saw the Newspaper
first as a before and after and said "Go" for the other five; each was sent as its own before and after, and he
said "Publish" the same evening. He has not yet said what he thinks of them in use: if he comes back on one, change that
tab only and keep the rules below.
* **The rules of the pass.** Every clip keeps its exact length and the moment each thing lands (`duration()` and the
  plan's times do not change: his videos are cut to them). No frame gets slower to export (measure with `tests/prof.py`
  and, for one stretch at 1080p, a frame timer; software drawing here, so compare builds, not absolute numbers). Change
  how things move, not what the clip says. He turned the two handed hands down as "a bit too much": weight, order and
  polish, no gimmicks.
* **The motion kit** (engine.js): `E.smear(ctx, fn, box, vx, vy, key)` draws a thing with a true smear along its travel
  for the frames it moves fast (how it works and why is in the comment there; about 5 ms a frame for a clipping, only
  while it flies; along the surface's sides only, so keep the camera level while things fly in). `E.wob(d, amp, decay,
  freq)` is a wobble that dies away after a landing.
* **Newspaper** (done): a clipping is over its place in half its landing time (about when it used to get there, so what he
  cut to still fits), held off the board (bigger, shadow thrown further), turns level and is let down and pressed
  flat exactly at its landing time, where the shake and a small squash now happen (it used to spring to its place, bounce,
  and shake after it had stopped). The fast part is smeared. Tape goes on after it lands, one strip then the other.
  Clippings already down are knocked by each one that lands (`where`). The highlighter is a chisel stroke a line (its
  share of the time by its length, quick then slowing, streaks, heavier where the pen went down and behind the nib); the
  underline is a pen line that swells and thins. Close shots roll a little towards the clipping's tilt (the fifth number
  of a camera key; wide shots are level, the board itself never turns so it always covers). Export frames: the card is
  drawn from its halved copies in exports too and the board is not painted under a clipping that is down: over a whole
  clip at 1080p here the frames average 18 ms before and 14 after (three clippings: 37 and 30), the smear included.
* **Timeline** (done): the head gathers and sheds speed smoothly between stops (`glide`; it used to hit four times its
  average speed mid hop) and trails a short streak; the camera follows a moment behind and comes to rest after it (`camS`)
  instead of being bolted to it. At a stop: stem, the card opens out from the stem's end (a little past full and back), the
  year is stamped on, the words come up a line at a time (all inside about 0.6 s, so a fast timeline still reads). Stops are
  reached at the same moments.
* **Pictogram** (done): figures rise into place and settle once (they popped on a spring and wobbled); a figure's colour
  runs in over a few frames as it hops and lands with a small squash (it switched in one frame under a bulge); a narrow
  gleam crosses each finished group once; the key's chips rise in.
* **The title banner** (`E.title`: map, flights, flyover, timeline, pictogram; the charts do not use it) drops in from
  just above and settles with one small rock.
* **World map, Flights, Flyover** (done, a lighter touch: they were already the most worked): name labels and flags arrive
  once (`Globe.pop`, a touch over size and back; they rocked on a spring), a pin falls faster as it comes, digs in and
  rocks upright (it slowed into the map as if on a string), a country comes up a little past its height and settles
  (map, flights, flyover), a plane leaves small and grows and comes in shrinking onto the place (it appeared and vanished
  at full size). The flying camera was left as it is (`Globe.flight` and `Globe.smooth` were already tuned).
* Tools: `tests/tab_sheet.py OUT [port] [tabs]` (any tab's example as a contact sheet: `N`, `COLS`, `W`, `AT`, `FROM`/`TO`
  for a close look at one move, `CFG` for other settings), `tests/before_after.py OUT.mp4 TAB [settings.json ...]` (old
  build on 8766 beside the new on 8765, then the new at full size; says if the lengths differ; link `dev/tmp_fonts`, now
  with Lora 400 and 500 italic, into the old build's `dev/` or its side is drawn in the wrong lettering), `tests/popdet.js` takes
  `over` (more settings per tab), `PORT=8766 tests/runjs.py ...` runs a check on the old build.
* **Comparing the map tabs between two builds: two traps.** (1) The test page asks port 8765 for its ten country test map;
  a page served from another port (the old build on 8766) is refused it and quietly gets the real world map from the CDN
  instead, so the two sides draw different maps and their lengths differ by a few hundredths of a second (a map clip's
  length depends on the countries' shapes). `REALMAP=1` on `tests/runjs.py` and `tests/tab_sheet.py` gives a page the real
  map; `tests/before_after.py` does it for both sides by default. With the same map, every tab's length is identical to
  the published build in both shapes (checked). (2) Land drawn on the graphics card is a tenth of a second a frame in this
  software browser and far worse with two pages at once (three seconds a frame): `before_after.py` draws the map tabs'
  land the plain way (`look.gpu = false`, same picture, about twenty frames a second) unless `GPU=1`.
* **A map fault found on the way and mended** (`fixWinding` in geodata.js). In the detailed world map Antarctica's first
  ring is a speck round the pole and its coast comes second, so it read as everything but Antarctica. Two things followed
  in the published app: with the graphics chip switched off (Look), a map at full detail had its whole sea painted the
  colour of the land; and Antarctica picked as a stop turned the whole globe its colour and sent the camera astray. The
  outline is now the ring that encloses the most, whichever comes first. A clip that stops on Antarctica changes length
  (it was unusable before); nothing else does. This is also why `before_after.py` draws the map tabs as the app's
  preview does (`look.preview`, `look.gpu = false`): the old build's side still has the fault at full detail.
* Run one background job at a time, and let each clear its own files (`before_after.py` removes its own frames): two
  preview jobs sharing a folder that one of them emptied cost a run here.
* Never kill processes by a pattern picked out of `ps` when the same text is in the command doing the killing (a heredoc
  that names the file, say): it kills its own shell. Stop a background job with its task id, then look for strays.

## Charts (dev/src/charts2.js `ChartKit`, dev/src/charts.js `Charts`, module `charts`)

He called the Charts tab amateur (November 2026) and asked for more kinds of chart, professional and smooth animation, and
a panel that is easy and says plainly what can be typed in. The chart kit is the answer; the old two charts are kept only
so charts he already made stay exactly as they were.
* **One table for every kind.** `rows` is `[[label, v1, v2, ...]]`, `series` is `[{ name, colour }]` (a column each),
  `rowHl` (1 for a highlighted row) and `rowCol` (a row's own colour, '' for none) run alongside the rows; keep those two
  dense lists of plain values (Repair drops empty slots). `type`: bar, hbar, grouped, stacked, line, area, pie, donut, race
  (columns are moments in time), number (big counting numbers, a second column is the change), percent (`outOf`).
  `ChartKit.TYPES` says what each kind takes (`many` columns, `time`, `what`: the words shown over the table) and
  `EXAMPLES` has a ready table for each ("Fill with an example"; an untouched example follows the kind he picks).
* **Three looks** (`style`): `sleek` (dark card, the default), `light`, `comic` (thick outlines, slams in, banner title).
  `theme(cfg, C)` holds every colour and radius; draw through `block`, `label`, `strong`, `drawCard`, `drawHeader`,
  `drawGrid`, `drawRefs`, `drawCallout` so a new kind gets all three looks.
* Everything is a pure function of time from `plan(cfg, look, W, H)` (kept by the settings, size and `E.fontVersion`).
  `timing.intro` and `timing.draw` are the Title and build bars on the timeline (`tracks`); `speed`, `order` (rows, big,
  small, together), `hold`, `ending` ('out'), `camera` (a slow push, a lean onto each callout, pulls back; the card is never
  cut by the frame; the background is not scaled, only the card), `milestones` (up to three callouts `{ on, idx, caption }`),
  `avg`, `ref` with `refValue` and `refLabel`, `counter`, `labels`, `legend`, `sort`, `top` (race), `centre` (donut).
* **Old charts are untouched**: a chart with no `style` and no `series` is classic and is drawn by the old code in
  charts.js. `Charts.legacy(cfg, depth)` (called by `Repair.clip` before it fills defaults) returns the new keys to leave
  out, so charts inside his videos and projects keep their settings, pixels and lengths (`tests/chart_old_same.py`
  against the published build on 8766: must say "all the same"). The Charts tab's own chart, when it is still the old
  untouched example, becomes the new example. The classic panel has "Bring it up to date" (`upgrade`, look comic).
* The panel (`form`): kind tiles (`.ck-types`), look (`.ck-seg`), title lines, the table (`.ck-table`: cells with `data-r`
  and `data-c`, a colour dot and remove under each column name, a colour dot, star and remove on each row; paste from Excel
  or Sheets straight into a cell or into the paste box: `readGrid`, `cleanNum`, `putGrid`), Numbers, Extras, Callouts,
  Animation. The form is in the page twice (the aside and a hidden scene panel): tests use `:visible`.
* A paused chart rests on its finished picture (`park`, `E.Player.toEnd()`, `begin()` in app.js), so he sees the chart he
  is typing, not an empty card; Play starts from the beginning.
* **Words tick, shapes glide.** The browser sets canvas text on whole pixels up and down (whatever the transform), so under a
  slow camera a big title drawn as words steps a pixel at a time. The title is made once as a picture (`titlePic`, a
  little bigger than it is shown) and laid on. Do the same for any other big words that ride a slow move.
* No `shadowBlur` (soft shadows are stacked see-through rounded boxes). Tests load Anton and Archivo Narrow from
  `dev/tmp_fonts/` (the fontsource copies; the command is in `tests/chart_sheet.py`) because headless cannot reach Google
  Fonts. Checks: `tests/chart_sheet.py OUT [port] [names]` (contact sheets: `STYLE`, `AT`, `N`, `COLS`, `W`, `FMT`,
  `CASES`), `tests/chart_ui.py` (27 real steps in the panel), `tests/chart_damaged.js` (runjs: every kind and the classic
  ones with damaged settings, mended or not), `tests/chart_old_same.py`, `tests/popdet.js '{"mods":["charts"],"all":true}'`
  (every kind frame by frame: none may list a pop).

## The Audio tab (dev/src/audio_fx.js `AudioFX`, dev/src/audio_ui.js `AudioTab`, module `audio`)

Voice clean up and editing, its own top tab. `body.aud` gives `#audioWs` the whole of main; the module's `form()` draws the
workspace (so the app's undo redraws it); keys go to `AudioTab.key` first (Space, Delete, arrows). The recording is never
changed: `cfg.src` (a CutMedia file), `cfg.clean` (settings) and `cfg.edits` (`del`, `sil`, `fin`, `fout`, `gain`, in the
recording's own seconds) are applied on top; the cleaned sound is cached by settings.
* `AudioFX`: our own Audacity style noise reduction (profile learned from a quiet selection, STFT 2048/512 root Hann,
  per bin gate with time and frequency smoothing), RNNoise (built in: `assets/rnnoise`, @jitsi/rnnoise-wasm, embedded by
  build.py as `src/rnnoise_lib.js`; warmed on the first two seconds), rumble high pass, 50 Hz hum notches, de-esser,
  click repair, leveller, LUFS loudness and a peak limiter, spectrogram and peaks. 48 kHz mono throughout.
* **AI voice cleaner** (November 2026: he found RNNoise horrendous): DeepFilterNet 3 (`dev/src/deepfilter.js` `DeepFilter`, MIT or
  Apache), the three official ONNX models in `denoise/` (8.6 MB, NOTICE.md) run with the ONNX Runtime from `cutout/` in a
  helper; the STFT, ERB and complex features, look ahead, deep filter and overlap add are our own port of libDF and
  df/enhance.py, checked against a Python port with onnxruntime to 1e-5 (scratch work, not kept). Downloaded once into
  IndexedDB `patter-denoise` ("Get the AI voice cleaner"). `clean.ai` is `{ on, atten }` (dB it may take away: 12 gentle,
  20 natural (default), 30 strong, 40 thorough (what Studio voice uses), 100 everything). On a test (flite speech plus pink noise and hum, SI-SDR against the
  clean voice): noisy 9.0, old Clean my voice 10.1, Audacity style 12 dB 12.3, RNNoise 12.7, DeepFilterNet natural 14.3.
  RNNoise code stays in AudioFX but is no longer offered. Tests serve `dev/tmp_dnhome/{denoise,cutout}` (symlinks to the repo
  folders) through `window.PATTER_DENOISE`: `tests/audio_ui.py`, `tests/audio_edit2.py`.
* The chain uses ONE noise remover (the AI when on, else the Audacity style one), then voice EQ (`clean.eq`: boom, boxiness,
  presence, air), de-esser, a real compressor (`clean.comp`, threshold under the voice's loudness, make up gain), the slow
  leveller, loudness and limiter. Listening: Before, After, and Removed (only what the noise removal took away, the
  difference of its input and output; words in it mean it is too strong); B swaps before and after. Editing adds Cut, Copy,
  Paste (`edits` kind `ins`: a stretch of the recording put in again at a point, in `segmentsOf`), Amplify by dB and
  Normalise (peak to -1 dB), with Ctrl+C, X, V (routed to `AudioTab.key` by app.js).
* **No "Clean my voice" button.** He had it taken out (November 2026): even kept simple it sounded "a bit weird". He uses
  the AI voice cleaner and the other settings by hand. Do not bring a one press clean up back unless he asks (the Studio voice switch below is one, built for his studio sound request: he was told so and published it). He also tried a "Grit" voice changer (PSOLA pitch and formant lowering with rasp, November 2026): subtle settings were inaudible and stronger ones risked sounding edited, so he chose his natural voice. Do not offer voice changing again unless he asks. "Send it on" renders a WAV into
  CutMedia and `AudioTab.hooks.send` (app.js) sets the Character's voice or adds it to a Video audio track.
* Tests: `tests/audio_ui.py` (needs `dev/tmp_noisy.wav`: flite speech plus hiss, hum and rumble).

### The studio voice pass (dev/src/voice_fx.js `VoiceFX`; November 2026, published as 2026.11.19.3)

He asked: "Audio tab needs a serious upgrade. I want to be able to record with a shitty mic and still get studio quality
audio (not literally obviously, but a serious improvement). We don't want any background noise, and we want it to sound
like the avatar is talking, coming directly from his mouth. Upgrade this comprehensively". He was sent one before and
after clip (his own recording of 12 November three ways, then the same voice through a simulated room and cheap mic) and
said "Publish" the same evening. He has not yet said what he thinks of it in use: if he comes back on the sound, change
the stage he names and keep the rest.
* **What was wrong, measured on `dev/tmp_me.wav`** (his recording; private, never commit): hiss only 32 dB under his
  voice; a mains buzz at 250 Hz and 1.5 kHz the whole way through; recorded quiet (voice at -34 dB); harsh round 3 and
  6 kHz. The tab as it was (AI on Natural, EQ, compressor, loudness) left the gaps 38 dB under the voice: **the compressor
  lifted back most of what the cleaner took out**, and the buzz stayed. With the new chain the gaps are 70 dB under.
* **The chain** (`AudioFX.chain` = `front` then `back`; every new stage is off by default, so old settings sound the same):
  `declip` (flat peaks redrawn, modest: 2 dB better on hard clipping), declick, rumble, old hum, **`buzz`** (`VoiceFX.tones`:
  steady tones found in a 3 Hz a bin spectrum of the quieter frames, then `detone` notches just those), **`room`**
  (`VoiceFX.dry`, see below), the AI cleaner (or the Audacity one), `pops` (the band under 120 Hz ducked while it towers
  over the band above), the gate worked out here, **`tone`** (`VoiceFX.match`), EQ by hand, S softener, **`ride`** (phrase
  loudness evened by a slow gain held through pauses), compressor, old leveller, **the gate laid on** (`VoiceFX.gate`,
  `gateApply`: after the compressor, so nothing can lift the gaps again), loudness.
* **The room is taken out by prediction before the cleaner** (WPE, Nakatani 2010: per frequency up to 8 kHz, a 16 tap
  filter predicts now from 32 to 190 ms ago and the predicted part is subtracted; 5 rounds; learned from 3000 frames
  spread over the recording so the cost does not grow with length, about 4 s). Things found on the way, do not redo them:
  it must come BEFORE DeepFilterNet (after it, half the gain); a delay of 3 frames, not 2 (2 predicts the voice itself
  from overlapping frames: it harmed a dry recording and could not tell dry from roomy); more rounds help more than more
  taps; a spectral tail suppressor after the cleaner (Lebart style, with a decay measured from word endings) gave nothing
  measurable and was thrown out. `info.room.echo` (dB of the voiced sound that could be predicted) is the measure of the
  room: about -25 dry, -13 across a desk; the mix follows it (`(echo + 23) / 6`), so a dry recording is left alone. On a
  simulated desk mic in a room (his voice, RT60 0.45 s, 30 cm, fan): cleaner alone PESQ 1.61 ESTOI 0.746, with the room
  stage first 1.95 and 0.814. A very echoey recording (a metre away) is only helped a little: nothing here cures that.
* **AI cleaner at 40 dB ("Thorough"), not Everything**: the same on ordinary recordings, and on a hard one Everything chewed
  words (ESTOI 0.50 against 0.59). The gate does the rest in the gaps.
* **Tone**: his long term spectrum (third octaves, voiced frames) against Byrne et al. 1994 Table II (male, 20 cm from the
  mouth: the figures are in the code) plus a modest lift from 3 kHz (`LT_UP`: produced voices are brighter than Byrne;
  a clean modern recording measures 5 to 9 dB over it at 5 to 10 kHz, the lift is about half that). The difference is
  smoothed to an octave, limited, and half of it applied (`tone.amt` 0.5). It is a taste setting that cannot be judged
  without ears: if he says dull or harsh, move `LT_UP` or the amount, not the method.
* **Gaps and breaths** (`gate`): talking is where the voice above 250 Hz is within `under` (30) dB of his speaking level,
  kept from 60 ms before to 120 ms after (word edges are kept by time, not level); a blip of a few ms does not count;
  elsewhere down by `range` (24). A breath is sound with nothing at 80 to 450 Hz that lasts longer than a consonant
  (alone for 120 ms, or a quarter second before or after the voice): down by `breath` dB (9 = soften).
* **Studio voice** (`STUDIO()` in audio_ui.js, `clean.studio`): one switch that writes every stage's setting (declip, buzz,
  room 0.8, AI 40 when downloaded, pops 0.6, tone 0.5, S 0.3, ride 0.6, comp 0.3, gate 24/30/9, loudness -16); Off puts
  everything back to nothing. **This is a one press set up again** (he had "Clean my voice" taken out for how it
  sounded): he was told so plainly and published it. If he later does not want it, take the switch out and leave the stages.
* The panel is in chain order: Studio voice (with "What came in": level, noise, buzz, room, breaths, from
  `VoiceFX.inspect` and the chain's `info`), Noise, Room, Repairs, Tone, Level and gaps, Noise by hand, Send it on,
  Recording. `processed()` keeps the slow half by `AudioFX.frontKey` so tone, level and gap changes are ready in a second.
* **Recording** takes the samples themselves (an audio worklet from a data: address, the script node as fall back) into a
  32 bit float WAV (`AudioFX.wavF`); it used to go through MediaRecorder's Opus. A meter by the Record button (`.au-meter`)
  and a line of advice (too quiet, clipping); the microphone can be chosen when there is more than one (`patter-mic`).
* **Loudness now lands on the figure picked** (`AudioFX.loudness` measures again after the limiter and tops up): old
  settings with a loudness come out about 1 dB louder than before. Everything else in old settings is sample for sample
  the same (checked against the published build).
* Tests and tools: `tests/audio_studio.py` (19 real steps: report, Studio on without and with the cleaner, the quick half
  only on a level change, gaps, breaths, undo, Removed, off, recording from Chromium's pretend microphone). The measuring
  kit is in `dev/tests/voice/` (see its README): the chain on a WAV in the browser or in Node, bad microphone versions
  of a clean voice, scores, spectrograms, the before and after clip. The scores use DNSMOS, PESQ, ESTOI, pyroomacoustics
  and nara_wpe from pip and Microsoft's DNSMOS model: **measuring sticks only, never in the app**.
* Not done, needs his say so: a generative voice restorer (the Adobe Enhance kind; the open ones, Resemble Enhance for
  one, are large downloads and can change a voice, which he has turned down before: check sizes and licences before
  proposing one); making up a top end a microphone never recorded. Do not add either without asking.

## The Thumbnail tab (dev/src/thumb.js `Thumb`, dev/src/cutout.js `Cutout`, module `thumb`)

His YouTube thumbnails, in place of Canva and remove.bg (November 2026). Its own top tab like Audio: `body.thb` gives
`#thumbWs` the whole of main and the module's `form()` draws it (so undo redraws it). **The editor was rebuilt in December
2026 (the thumbnail uplift, below): read that section for how it is laid out, drawn and tested.** What follows here is
what a thumbnail is and the parts the rebuild kept (fonts, background removal, shapes). The header Export opens its save
window (JPG kept under YouTube's 2 MB, or PNG, at 1x to 2x, with or without the background; copy to the clipboard).
* cfg: `fmt` ('16:9' 1280x720, '9:16' 1080x1920, '1:1'), `bg` (colour, grad, radial, image), `layers` drawn in order, each
  `{ id, k: image|text|shape, x, y (middle), w, h, rot, op, flipH, flipV, hide, lock, shadow, glow }`. Pictures are CutMedia
  files (imported with `builtin`, so they stay out of the Video library); `slot: true` is an empty picture place in a
  layout (double click or drop to fill), `autoCut` cuts it out on arrival. Text: `cols` a colour per line, `fit` stretches
  every line to the box width (the Basic Logic look he likes: black, cut out head left, white line then red punchline),
  `stroke`, `stroke2`, `box`. Each layer is drawn flat then laid on (glow and shadow are blurred silhouettes), so soft edges
  and see through never double up.
* Layouts in `TEMPLATES` (split, shock, word, versus, news); his own saved layouts and font files live in IndexedDB
  `patter-thumb`. A cut out is cropped to the person (`trimToSubject`) and sits on the bottom of its layout place
  (`L.box`, `L.sit`); moving it by hand drops the box.
* **Fonts** (`dev/src/fontlib.js` `FontLib`, list `src/gfonts.js` made by `dev/fontlist.py` from google-font-metadata):
  every Google Font (about 1,900, free for any use) in a Canva style chooser (`FontLib.picker`: search, Great for
  thumbnails, favourites, recent, kinds, each name drawn in its font as it scrolls into view). A font's latin woff2 comes
  from cdn.jsdelivr.net/fontsource the first time it is used and is kept in IndexedDB `patter-fonts`. Video text can use
  them too (`font: 'g:Family|700'` in layers.js, "More fonts…"). The export helpers get every loaded font (and his own
  font files, `FontLib.addFace`) from `forWorkers()` through `fontList` in render.js: a web font the helpers cannot get
  turns parallel export off, so route any new font loading through FontLib. Test: `tests/fonts_ui.py`.
* **Background removal** (`Cutout`): BiRefNet lite (MIT, github.com/emoro24/birefnet-lite-onnx v2, float16 1024) run with
  ONNX Runtime Web 1.20.1 in a worker, WebGPU first, else the processor. Files in `cutout/` (model split in two for
  GitHub), downloaded once into IndexedDB `patter-cutout`. After the model: a guided filter on the picture's brightness
  so the mask follows real edges at full size (only where the model was unsure), a trim of faint haze, and blur fusion
  foreground colours (Forte and Pitie) so no halo of the old background is left. A layer's `cut` is `{ mask, fg, on }`
  (two CutMedia PNGs); `edge` softens or pulls the edge in, `outline` is a sticker edge from an exact distance transform.
  Fix by hand paints Keep or Remove on the mask (red shows removed), then `Cutout.refine` redoes the colours. Tidy stray
  bits keeps the main body. On the processor the model is very slow (minutes) and memory hungry: his PC uses the
  graphics card. **His app runs from a file** (the launcher writes it into a file:// page), so helpers cannot open blob:
  links the page makes: the runtime goes to the helper as text, its glue as a data: module (with `import.meta.url` swapped
  for a fixed address) and the wasm as `wasmBinary`. `tests/thumb_cut_file.py` checks that. Tests: `tests/thumb_cut.py` (serves `dev/tmp_cutout/`, a copy with a full precision model because
  SwiftShader WebGPU here has no 16 bit floats), `tests/thumb_ui.py`.
* **Shapes** (`dev/src/thumb_shapes.js` `ThumbShapes`): he found plain straight shapes "spectacularly basic". Curved, swoosh,
  loop and hand drawn arrows, scribbled circle, ring, underline, cross, tick, brush stroke, speech, shout and thought
  bubbles, boom, burst, star, heart and the basics, each a ready look in `PRESETS` (the Shapes drawer). A shape is a list
  of outlines (ribbons along smooth curves for strokes), each filled in turn so parts never cut holes in each other; the
  outline is drawn fat behind the fill; `fill2` gradient, `depth`/`depthC` 3D extrusion, `shine`, `bend`, `thick`,
  `rough` (low frequency wobble, `seed`), `tail`. Words have 3D depth too (`depth: { d, c }`), `slant` (degrees, each line leans
  from its baseline) and any layer `grit` (brush edges: `gritty` moves the edge by a noise field stretched along the stroke).
  He wanted the heavy slanted, rough edged red words with a brush swipe under them: Text has Brush slam (with a swipe),
  Shapes has Brush swipe (`swipe`). The remover warms up
  (`Cutout.warm`) 1.5 s after the tab opens, so the first cut out is quick.
* He asked for the Basic Logic channel's thumbnail style. Do not make layouts or test pictures that mock people for race
  or religion.

### The thumbnail uplift (2 December 2026, published as 2026.12.02.1; branch `thumb-uplift`)

He asked (2 December): "I need a comprehensive uplift of the thumbnail maker. I want this to have the majority of editing
functionality and quality of Canva. I need this to be flawless and not laggy whatsoever. You have full creative permission,
but make sure you fully and comprehensively test anything. Make it top quality. Start now. Run for 5hrs or until you are
finished". Read as: the editing Canva has (several things chosen at once, groups, guides, typing on the picture, cropping
on the picture, a proper colour picker, looks, frames, effects, zoom, a layers list, a right click menu, the usual keys),
every gesture quick, his thumbnails and saved layouts still opening as they were, and everything tested. He was sent a
walk through clip, sample sheets and the speed figures and said "Publish" the same afternoon. He has not yet said what he
thinks of it in use, and it was timed only here, not on his laptop: if he comes back on one thing, change that part and
keep the rest.

* **What was wrong** (`tests/thumb_perf.py`, a busy thumbnail on a screen at scale 2, here): the editor drew every layer
  from nothing every frame (a new canvas a layer, the browser's blur for every shadow and glow, brush edges a pixel at a
  time, an exact distance transform for every sticker edge): 200 to 330 ms a frame for any drag, slider or keystroke.
  One thing chosen at a time, words typed only in a box at the side, cropping by four sliders, the browser's colour box,
  no zoom, the layers as a strip of chips.
* **Files** (in build order after `cutout.js`): `thumb_shapes.js` (`ThumbShapes`, as before plus slab, diamond, hex, pill,
  blob, `pen` for freehand, `FRAMES`), `thumb_fx.js` (`ThumbFX`: blurs, halos, looks and colour, brush edges),
  `thumb_text.js` (`ThumbText`: layout, drawing, the caret and selection sums), `thumb_core.js` (`ThumbCore`: the model,
  layouts, a photograph's picture in stages, kept layer pictures, rendering, hit tests, `mend`), `thumb_color.js`
  (`ThumbColor`: the colour picker), `thumb_panels.js` (`ThumbPanels`: top bar, rail, drawers, settings, layers, save
  window), `thumb.js` (`Thumb`: the stage, every gesture, keys, the module the app sees). The CSS is the block headed
  "the Thumbnail tab's workspace (December 2026)" in style.css (the older `.th-` rules above it are overridden).
* **The frame**: a bar that changes with what is chosen (`.th-bar`: font, size, colour, bold, italic, capitals, line up,
  Edit words; or Remove background, Crop, flips; or line up, space out, group; always centre, front, back, duplicate,
  lock, delete, How it looks on YouTube), the rail and its drawer on the left (Layouts, Pictures, Text, Shapes, Stickers,
  Draw, Fonts; pressing the open one tucks the drawer away, `W.shut`), the stage, and on the right Edit and Layers tabs
  (`.th-insp`, `.th-layers`). A small bar floats by what is chosen (`.th-float`), the zoom box sits bottom right.
* **Small things worth knowing**: the floating bar steps aside while Shift is held (it sat on things he wanted to add
  to what was chosen); a touchpad pinch arrives as Ctrl and a wheel of a few units and gets a bigger step than a mouse
  wheel's hundred; the box showing where YouTube puts the video's length (`W.safe`, 16:9 only, never exported) is
  switched from the right click menu on the empty stage and remembered (`patter-thumb-safe`); changing the thumbnail's
  shape keeps everything's place in proportion and sizes it by the new width (and back again restores it); a comment
  with `//` in the middle of one of these long lines swallows the rest of the line (it cost a broken build here: use
  `/* */` or its own line).
* **State** (`Thumb._W`): `sel` is a LIST of ids now; `view { z, cx, cy }`, `k` (CSS pixels a picture pixel), `ox`, `oy`;
  `edit` (typing), `crop`, `brush`, `pen`; `cache` (kept pictures); `flat`, `pf`, `pz` (flats, below). `tidyModes()` lets
  go of a mode whose layer has gone. Tests use `Thumb._T` (the actions), `_toScr([x, y])`, `_held()`, `_blob`,
  `_addPicture`, `_removeBg`.
* **New optional settings** (old thumbnails have none of them and draw as they did): any layer `group`; words `marks`
  (`[[from, to, '#hex']]`: colours on runs of letters, moved along by `shiftMarks` as he types), `wrap`, `fill2` and
  `gang` (a fade), `hollow`, `echo { on, n, x, y, o, c }`, `split { on, d, c1, c2 }`, `curve` (-100 to 100, round an
  arc); photographs `look`, `lookAmt`, `adj.ti/fa/vi/sh/bl`, `frame { k, r }`; shapes `pen` with `pts` (fractions of
  the box from its middle), `pw`, `head`, `taper`.
* **How it is drawn, and the rules to keep.**
  * Every layer is a kept picture (`artOf`, an entry a layer in `cache.m`), made again only when what it looks like
    changes (`sigOf` leaves out place, turn, see through, hide, lock, group, flips, shadow and glow). It is made at
    **the very size it shows** and laid on with a plain copy at a whole pixel when not turned or flipped (a resampled
    draw was most of a frame). A photograph is made in kept stages (`imageArt`: cut out and edge, colour, frame, sticker
    edge; the distance field for the sticker edge is kept, so a new width is one pass).
  * Shadows and glows are our own box blur at a small size (`ThumbFX.halo`), enlarged once. **`blur1` copies the
    browser's own scheme** (a box of 1.88 sigma three times, the even ones leaning opposite ways): the published editor
    used the browser's blur, and this is what makes a thumbnail made before keep its shadows where they were. Do not
    "improve" it to a truer Gaussian. Brush edge noise is counted from where the published editor counted it
    (`makeArt`, `gritty` `ox`, `oy`) for the same reason.
  * While the hand is on something (`live()`, `W.fast`): everything under and over the chosen layers is two flat
    pictures (`W.flat`), heavy pictures lag at half size or stretched, words and shapes are made at one pixel a point
    on a dense screen; 400 ms after, or on release, they are made properly (`settle`).
  * **Zooming and panning** (`viewFor`, `W.viewFast`): the whole thumbnail is one flat picture drawn bigger, smaller
    or shifted. `W.pf` is the size of the fitted view, made as a move starts; `W.pz` (up to 8 million pixels) is made a
    layer at a time while the hand rests zoomed in (`zoomFlatStep`); both are kept while `viewSig` (the settings
    written out) is unchanged. A layer has a second kept picture for zoomed views (`ZKEY`): photographs and brush edged
    layers at a fixed size (`ZOOM_PIC`, `ZOOM_GRIT` pixels, made once the hand has rested a third of a second,
    `opts.idle`), words and shapes at one pixel a point up to `ZOOM_VEC`. Coming to rest makes one a frame
    (`opts.budget`, `cache.made`), the rest drawn stretched meanwhile. Zoom stops at five times (`ZMAX`). Before this a
    zoom step was 340 ms and up to a second.
  * **The kept pictures outlive the editor being rebuilt** (undo, redo and coming back to the tab call `form()`): they
    are found again by what each layer looks like, and thrown away only when a picture had still to be read
    (`waitImages` says so). Throwing them away every time made undo a quarter of a second on a busy thumbnail (now about
    60 ms, most of it the app's own). In the editor no kept picture is more than twice the pixels of the thumbnail as
    it shows, three times for a photograph (`opts.pagePx`): only a layer far bigger than the thumbnail is over that.
  * **A photograph's stages** (`imageArt`): a new colour or look redoes only the colour and lays the picture on its
    kept sticker edge again; the distances for the edge (`M.f`), the edge alone (`M.o`) and the halos change only with
    the cut out, the frame and a blur (`M.gK`). They used to be made again for every colour change (a look tile was a
    fifth of a second). The stages are kept twice, full size (`e.img`) and the half size used while the hand is on it
    (`e.imgLo`). A click on a look or frame tile shows the quick half size picture at once and the full one when he
    pauses (`T.changed(true); T.live()`). The YouTube preview is drawn once at its biggest size and made smaller for
    the rest (five drawings were a quarter of a second).
  * **A canvas only paints when it is read**: time frames with the one pixel read (`W.rec`, the probe in
    `thumb_perf.py`), or the cost lands unseen on a later frame.
* **Old thumbnails**: `tests/thumb_same.py` draws 22 cases in the published build and this one (every old layout, words,
  outlines, shadows, brush edges, shapes, photographs, picture backgrounds, and three thumbnails made by random clicking
  in the published editor, kept in `tests/fixtures/thumb_old_*.json`). Mean difference 0 to 2.3 levels in 255: edges
  a fraction of a pixel different (a layer sits on a whole pixel now; a photograph is made at its size, not half as
  big again and shrunk). Two traps found on the way: wait for every font on both pages, and give layers the same ids
  (a shape with no `seed` takes its wobble from its id).
* **Mending** (`ThumbCore.mend`, called by `Repair.clip` through the module's `mend` and when the editor opens a
  thumbnail): only plainly wrong values (a layer that is not one, numbers that are not numbers or are absurd, lists
  where values belong). `tests/thumb_mend.js` proves it changes nothing in good thumbnails, the three old ones too.
  Every loop and canvas a setting can drive is bounded (depth, blurs, sticker edge, sizes), so nothing hangs.
* **Two faults that were in the published build**: with a button in focus, the timeline's keys reached the Thumbnail tab
  (T put a timeline text layer among the thumbnail's own layers; app.js now lets only undo, redo and ? through), and
  picking a layout while cropping left the crop on a layer that was gone.
* **Numbers** (ms a frame, median, published to now; here, screen at scale 2): drag the photograph 209 to 6, drag
  words 208 to 6, resize the photograph 256 to 9, sticker edge slider 239 to 11, brightness 327 to 9, shadow softness
  230 to 10, see through 219 to 8, words outline 204 to between 10 and 17, words size 238 to 13, typing 228 to 15; new:
  zoom 8 to 10, pan close up 8, typing on the picture 13 to 18, turning 8 to 10 (the figures move a couple of ms from run
  to run here). The first frame of a gesture is 20 to 45 (the flats being made);
  after a first zoom in, a photograph's close up picture is one frame of about 200 once the hand has rested. Nothing is
  drawn while nothing is touched. Showing a photograph's settings 16 to 9 (the look tiles are kept), undo 250 to about
  60, a look tile 200 to about 40, the YouTube preview 250 to 80. It holds 4 to 80 MB of pictures after 500 random
  actions (`Thumb._held()`). All of it measured here, not on his laptop: if he says
  something lags, ask what he was doing and time it with `thumb_perf.py`.
* **Tests** (`dev/tests/`; each needs the build served, and the browser run one or two at a time):
  `thumb_fixtures.py` makes `dev/tmp_thumb/` (his character as a photograph with a cut out, from `tmp_puppet.puppet`:
  private, gitignored); `thumb_kit.py` (shared: opens the tab, a stand in for the background remover that gives that
  cut out); `thumb_ui.py OUT` (81 real mouse and keyboard steps through the editor) and `thumb_ui2.py OUT` (22 more: effects, arc, wrap,
  a picture pasted and dropped, background and back, the layers list, his own layout saved and used, a see through PNG,
  a touchpad pinch, the YouTube length box hidden, a damaged thumbnail opened); `thumb_monkey.py [n] [seed]
  [port] [scale]` (seeded random clicking, typing, dragging, zooming, right clicking; checks the settings stay sane and
  that nothing the editor made would need mending; `EACH=1` checks after every action to find the one that did it);
  `thumb_damaged.py [n] [repair] [seed]` (junk in a thumbnail that has every setting; each case on its own so one that
  hangs is named); `thumb_mend.js`, `thumb_same.py OUT [old port] [new port]` (`ONLY=` one case), `thumb_perf.py
  OUT.json [port] [scale] [slowdown]` (works on the published build too), `thumb_sheet.py OUT` (contact sheets of every
  look for words, effect, frame, colour look, shape and arc), `thumb_preview.py OUT` (a JPG from every layout),
  `thumb_demo.py OUT.mp4` (the walk through clip he was sent), `thumb_cut.py` (the real remover end to end in the
  editor: download, cut out, fix by hand, tidy, save. `dev/tmp_cutout/` is links to every file in `../cutout/` plus a
  picture. On this sandbox's software graphics card it was still starting after ten minutes; with `NOGPU=1 WAIT=900`
  it runs on the processor and passed, the cut out taking 49 s). `panel_tidy.js`,
  `shared_defaults.js`, `damaged.js`, `smoke.py`, `launch.py` pass; the editor was also opened from a file as his
  launcher does.
* **Background servers stop after two hours here**: serve the build inside the command that needs it (a small script
  that starts `python3 -m http.server 8765` in `dev/`, runs the test, and stops it by its process id). The published
  build for comparisons is a worktree of `main`, built, with `dev/tmp_thumb` linked in, served on 8766 the same way.
* **Not done** (say so if he asks; none of it without his go ahead): blend modes, rulers and guides he places himself,
  text on a path other than an arc, a second page, a library of stock pictures, the remover in a faster form for close
  ups (a photograph's close up picture is the one slow frame left).

## The Video tab: the editor (dev/src/video.js and dev/src/cut_*.js)

The Video tab is a full video editor laid out like CapCut: library on the left (`.cut-lib`: Media, Audio with made-on-the-spot
sound effects, Text, Stickers, Effects, Transitions, Filters, Patter clips), the player in the middle with Export, the
selected clip's settings on the right in tabs, and a multi-track timeline below (`.cut-tl`). `body.cut` switches the
layout; the other tabs are untouched. He asked for it to give him everything CapCut does for editing, at a professional
standard and as easy to use.

* **Model** (`cfg.video`, version `v: 2`, backward compatible). `items` is the magnetic **main track**: clips butt up in
  order, and a transition on a clip (`tr: { k, d }`) overlaps it with the next. Kinds: `clip` (a tab clip: `mod`, `cfg`,
  `inPt`, `outPt`, `hold`), `media` (his footage or a picture: `asset`, `src0`, `src1` seconds in the file, or `dur` for
  pictures, `file` its name for relinking), `avatar` (gap), `colour` (card: `fill`). `tracks` holds overlay video tracks
  (`kind: 'video'`, items with `start`; also `adjust` clips that grade everything under them) and audio tracks
  (`kind: 'audio'`, `audio` clips; `duck` lowers the track under talking, `talk` marks voiceover). Every visual clip can have
  `x y s rot op flipH flipV fit crop blend bg`, `col` (grade: CutGL.ADJUST plus `look`, `lookAmt`), `fx` (effects), `key`
  (chroma key), `mask`, `anIn anOut anLoop`, `kf` (keyframes `{ prop: [[t, v, ease]] }` for x y s rot op vol), `speed`,
  `pitch`, `rev`, `still` (freeze frame). Sound: `vol` (dB), `mute`, `fadeIn`, `fadeOut`, `enhance`, `denoise`. Also
  `markers`, `bin` (assets in this project), `bg` (black, blur, white), `gap`, `studio`, `duckDb`, `main*` track flags.
* He tried a sound library linked to a folder on his computer and had it taken out: Edge asks permission every session
  and he did not want that. He keeps his sounds on his computer and imports them (Audio, + Import sound). Do not bring
  back folder access.
* `cut_mp4.js`: our own MP4/MOV/M4A reader (`MP4In`: sample tables, edit lists, rotation, H.264, HEVC, VP9, AV1, AAC, Opus,
  PCM) and streaming writer (`MP4Out`: video plus sound, 64 bit, writes to a file sink or Blob pieces). No outside
  libraries (npm and GitHub downloads are blocked in this environment).
* `cut_media.js` (`CutMedia`): his files kept whole in IndexedDB `patter-cut`; import makes thumbnails and a waveform in the
  background; the preview plays through hidden video elements kept locked to the playhead (`live`); exports read exact
  frames with WebCodecs (`videoReader`, element seeking for non-MP4) and samples with `audioReader`.
* `cut_gl.js` (`CutGL`): one WebGL2 shader pass for colour, looks, effects and chroma key, at the size shown.
* Sound files: MP4/MOV/M4A through `MP4In`, WAV read straight from the file in pieces (`wavReader`), anything else
  (MP3, OGG, FLAC) decoded whole, refused past about 1.6 GB decoded.
* `cut_audio.js` (`CutAudio`): one set of gain rules for the live preview (audio elements through Web Audio) and the
  export mix (OfflineAudioContext in blocks, crossfaded joins), voice enhance, noise reduction, ducking, WSOLA time stretch
  for speed with the pitch kept, AAC (else Opus) encoding, WAV.
* `cut_export.js` (`CutExport.run`): renders with exact frames, mixes sound alongside, streams to disk. Helpers on the other
  cores (`Render.cutPool`, worker messages `cutinit`/`cutframe`) draw every moment without his footage ahead of time (the
  intro too since November 2026: `cutinit` readies `Intro` and his bottle label) and hand back ImageBitmaps; the page draws
  the footage moments and the old cone intro (`Video.pageOnlyAt`) and keeps the order. The export canvas is a graphics card
  canvas (`willReadFrequently: false`) because it feeds the encoder. After an export, "Copy the export report"
  (`CutExport.report`) gives where the time went: ask him for it when exports feel slow. The encoder is fed on its
  `dequeue` signal (Windows timers fire late), and `pickVideo` tries the codec with the graphics chip and on the processor,
  best quality and fast modes, once per computer and size (`patter-enc:` in localStorage), keeping the quickest. AAC is
  asked for at 256 then 192, 160, 128 kbps (Windows offers at most 192).
  The helpers get the video, the studio, his puppet (`Character.workerData`, `Studio.workerData`), pictures, the file list
  (`CutMedia.forWorkers`/`seed`), packs and B roll. `workers: false` turns them off; `tests/cut_workers.js` (runjs) checks
  the frames match and times both.
  MP4 (H.264 plus AAC on his PC; VP9 and Opus here in headless), PNG sequence, WAV. The Video tab always exports through it.
* **Snap** (switch in the timeline toolbar): on, the main track is magnetic and drags snap to edges, markers and the
  playhead (Alt while dragging skips the edge snap); off (`cfg.free`), main track clips go where they are dropped and the
  blank between them plays as black. Each main clip may carry `gap` (blank seconds before it), honoured only when
  `cfg.free`; `Video.setMainStarts` puts clips at wanted times (sorted, gaps worked out, overlaps pushed along),
  `mainStarts` reads them, turning Snap on calls `closeGaps`. No transition across a gap. Delete leaves the gap with Snap
  off; Shift+Delete still closes it.
* Patter clips in a video are copies of their tab from when they were added; the Clip panel has "Use what's in the ...
  tab now" (keeps place, trims and effects) besides Edit. Studio clips (`runsOn`) stretch instead of holding the last frame.
* **Speed** works on every clip (Patter clips too: the animation itself plays faster or slower). **Speed curves**
  (`it.curve = { k, pts: [[u, m]], a, b }`, presets in `Video.CURVES`: montage, hero, bullet, jump, flashIn, flashOut,
  slowmo; m is a 0.1 to 10 multiplier along the source from a to b, pinned when set so trims and splits keep the shape)
  map timeline time to source time through `curveMap` (adds up the time each bit of source takes). The Speed panel has
  Normal and Curve, with presets and a graph to drag. Footage with a curve plays its picture only (no sound).
* The old cone and seagull intro (`dev/src/cut_intro.js`, main track kind `intro`) is kept only so videos that used it
  still play. He found it too basic and cheesy; the Intro tab replaced it.
* **Editing on the timeline** (November 2026, he wanted CapCut's ease): every clip with sound has a volume line (`envelope`
  in cut_ui.js, an SVG per sound clip; `dbY`/`yDb` map dB to height, 0 dB a third down): drag it (moves every volume point
  together when there are some), double click it to add a point (`kf.vol`), drag points, double click to remove. Round
  handles in the top corners: sound clips set `fadeIn`/`fadeOut`, picture clips set the picture fade `vfIn`/`vfOut`
  (`vfCol` 'white' or black; on the main track it dips to that colour, on overlays to see through; `vfSound !== false`
  fades the sound too: `Video.picFade`, `cut_audio.js` `clipGain`). The Transitions drawer has Fade from/to black and
  white tiles (drop on a clip's start or end half). Keyframes show as one diamond per moment (`keyDiamonds`): click goes
  there, drag moves every setting keyed there, right click sets the ease (io, lin, in, out, hold), Delete removes. The
  playhead snaps to keyframes. Trimming picks the end by pointer position (up to 10 px), ignores the edges of clips that
  move with it as snap points, and the zoom fits once then stays put (re-fitting mid-drag was what cut clips short); moves
  run once per frame. The playhead line can be dragged over a clip's middle (a plain click there still selects the clip).
  Everything in the library drags (sound effects, text and stickers, other projects' files), onto the timeline or the
  picture (`dropThing`). Test: `tests/cut_timeline_edit.py` (24 real mouse steps).
* **Professional transitions** (November 2026, he found the first ones novice and approved these from a preview): `Video.PRO`
  is what the library and the transition panel offer first (whoosh left, right, up, down `swL..swD`, `whip2`, `punch`,
  `spinB`, `smash`, `glitch2`, `stretch`, `cover`, `leak`, `burn`, `ink`, then fade and dips); the older ones sit under
  "Simple ones" and stay so old videos play (`punchOut` is hidden). `TRLEN` is each one's starting length. `mblur` draws
  motion blur from sub frame samples spaced a few pixels apart (14 at most live, 48 in exports, `trHQ`) with a light blur
  to melt the steps; `transition(g, A, B, kind, p, W, H, { dur, hq })`. Tiles play on hover (`animIcon`). No sounds on
  transitions: he did not want them.
* **Transitions and effects, quality pass** (November 2026: "the quality of CapCut"). `tests/fx_sheet.py OUT [port] [kinds]`
  makes contact sheets of every transition (six moments) and effect between two real pictures (`FX_A=studio` for the dark
  room; judge on light pictures, gaps hide on dark ones); `tests/fx_clip.py PORT OUT [fx]` makes frames at speed for a
  before and after clip (serve the old build on 8766). What was wrong and what it is now:
  * Motion blur was up to 14 copies of the picture laid along the move: echoes of the lettering. `strip` (two pictures side
    by side seen through a sliding window, halved along the slide until the blur is a pixel and a half, stretched back) is
    a true smear for anything that slides (whooshes, whip, stretch, pushes); `mblur` (zooms, turns) spaces its copies evenly
    across the shutter in a picture that shrinks as the move grows. Keep both: do not go back to stacked copies.
  * Whooshes shrank each picture about its own middle, leaving dark seams: the pair is one strip pushed in a touch. Spin
    blur showed bare corners: it is scaled to cover at every angle (`cov`). Smash lands big with zoom blur and rattles
    down. Glitch: colour split, slices knocked sideways (from the other clip only round the cut), tearing lines, scan
    lines, a slip that wraps. Film burn is a noise map eaten from the edges (`burnNoise`) with scorch, a hot ragged rim and
    the new picture through the holes (it was a white out). Ink runs off in smooth drips (it was a zigzag). The simple
    ones: eased (`e2`), wipes and circle soft edged (`masked`), pushes and slides blurred, spin covers its corners.
  * Shader effects (`cut_gl.js`): glitch in bands of changing height with their colours pulled apart; VHS with a tracking
    band, head switching tear, colour bleed; old film with scratches that last and drift, dust and gate weave (not a new
    full height line each frame); glow from two rings sized to the picture; light leak with two drifting lights and a
    streak. Camera shake has quick jolts on a slow sway and is pushed in so the edge never shows.
* Transitions on the timeline: drag the diamond to another cut to move it (Ctrl or Alt copies), drag the ends of its
  striped bar along the top of the overlap to change its length, click an empty diamond to add a fade.
* Timeline drawing: one canvas per track (`.ct-strips`, first in each lane) paints every clip's body, filmstrip and
  waveform for the part near the screen; the clip boxes are see-through (`.st`) on top. Do not go back to a canvas per clip:
  hundreds of canvases made the browser composite every frame (110 ms a frame with 500 clips, 17 ms now).
* **Filmstrips on Patter clips** (`TH` in cut_ui.js, `Video.thumb`, `thumbTime`): Story, charts, news, [ME] parts and the
  rest show small pictures of themselves along the bar, like footage does. Each is the clip's own content at its own time
  (keyed by the clip's settings stamp, worked out once per `build`, and a time bucket that follows the zoom), drawn a few
  at a time in idle moments (`requestIdleCallback`, 8 ms slices, never while playing or dragging), kept (about 25 MB at
  most, least recently used go first) and redrawn when pictures they needed arrive (`tickSig`). A kind that is slow to draw
  (`TH.cost` over 45 ms: the maps in headless) gets one picture per clip; [ME] parts share one per 8 seconds of the take.
  The paint signature uses `lightSig` (a clip without its `cfg`) plus the stamp: never stringify a whole clip per paint.
* `cut_ui.js` (`CutUI`) is the workspace and timeline; `cut_insp.js` (`CutInspect`) the clip, transition, track and project
  panels and the export window. Selections: `C:id` clip, `T:id` transition after a main clip, `K:id` track, `L:id` layer.
  `window.PatterCut` is the hook the tests use.
* Tests: `tests/cut_ui.py` (22 real mouse and keyboard steps through import, drag, split, trim, move between tracks,
  transitions, grading, keyframes, undo, sound effects, export), `tests/cut_monkey.py` (random clicking, dragging and keys
  with footage loaded; checks the timeline stays sane), `tests/cut_damaged.js` (damaged editor videos), plus `video1.py`
  and `video2.py`. They read fixtures from `dev/tmp_cut/` (gitignored): make them with ffmpeg as VP9 plus Opus MP4 (headless
  Chromium has no H.264 or AAC), e.g. `long.mp4` 6 s 640x360 30 fps with a 500 Hz tone, `vp9opus.mp4`, `red.png`,
  `tone.mp3`. Software WebGL makes grading look slow in headless timings; on his PC it is a millisecond or two.
* **To cut a whole video, use `dev/claude/edit.py` and read `dev/claude/EDITING.md`** (January 2027). When he sends a script, build it as a Video tab project: one clip per beat (Story scenes for sketches, charts, maps,
  newspapers where they fit), a "You in the studio" part (kind `avatar`) for every line marked [ME], new drawings as a pack. Hand it over as a
  .patter.json project file plus an MP4 preview. His own footage isn't in project files: clips keep `file` so he can relink.

## The Studio (the Animator tab, dev/src/studio.js)

His room picture brought to life for the bits where he talks to camera: rain on the window (beads that bend the view,
runners with wet trails, rain beyond the glass), lamps that glow and flicker, lights going on and off in the flats outside,
street lamps, cars on the road, swaying plants, lightning that lights the room, weather presets, and a gentle camera drift.
Everything is a pure function of time and repeats exactly every `loop` seconds, so it loops seamlessly.

* **His studio is built in and is the default.** `dev/assets/studio-room.jpg` and `dev/assets/studio-marks.json` are
  embedded at build time (`src/studio_room.js`, generated) as the asset `studio-builtin`, so the tab opens already
  animated with nothing to set up. Clouds drift across the sky above the skyline (found per column, below the blind). In snow, snow lies on the rooftops (skyline caps), ledges and the marked `ground` polygons, and piles on the ledge along the bottom of the glass. His PatterSquid logo (`dev/assets/pattersquid.jpg`, the white squid on a saltire disc, cut from his channel picture) is a round lit sign set into the top picture frame at the wall's angle (`cfg.neon`, style 'logo', `q` = its four corners as picture fractions, default `STUDIO_MARKS.sign`; he drags the body to move it and the corner dots to tilt it; drawn flat then laid on with one affine slant, no triangle seams; the frame it hangs in is lit evenly by it); very subtle life: the squid blinks every 10 to 15 seconds. He did not like a traced neon outline: use his real logo. He
  can still swap in another room picture, and "Back to my studio" returns to his. His studio always draws with the marks
  in `dev/assets/studio-marks.json` (so fixes reach him) unless he has marked it himself (`cfg.marksOwn`).
* `cfg.room.asset` is the picture; `cfg.marks` holds what is in it, as fractions of the picture: `glass` (four corners),
  `front` (polygons kept in front of the glass), `lamps` `[x, y, r]`, `frames` `{ id, name, p: [4 corners] }`, `plants`
  `[x0, y0, x1, y1, 'top'|'bottom']`, `street`, `road`, `lit` (windows found outside). `Studio.detect` finds the window,
  lamps and lights when a picture is added; he marks the rest with "Mark things on the preview".
* `cfg.avatar` is his avatar video (`Media.importAvatar`: green or blue screen keyed as it is read, a see-through WebM, or a
  PNG sequence; trimmed to the part that has anything in, kept as WebP with transparency). He sits at his own desk in
  Character Animator, so no furniture is added. It is lit to match the room (grade, warm and cool edges, floor shadow).
* `cfg.stings` (thunder, lightning, flicker, lights off, blackout) and `cfg.shows` (a picture, headline or clip from another tab
  in one of the frames) are timeline bars.
* `Studio.soundData` makes a separate WAV: thunder after each flash, cars outside, wind in snow, clunks and buzzes for the
  light stings. **No rain sound**: he tried it and did not want it.
* In the Video tab, every [ME] part ("You in the studio", kind `avatar`) always shows his studio with his avatar video
  carrying on from one part to the next (one take, lines in order). The studio's own clock (weather, outside events like the
  plane) carries on the same way (`studioT`: avatar time less its in point), so the Studio tab's timeline plays through the [ME] parts. There are no black or green gaps any more (`cfg.gap` is
  ignored). A video follows the Studio tab (`Video.hooks.studio()`) unless it keeps its own copy in `cfg.studio`. `projects/my-studio.patter.json` is his room, already marked.
* **Decorations** (`dev/src/studio_decor.js`, `StudioDecor`, `cfg.decor`: none, auto (by the date), halloween,
  bonfire, standrew, christmas, hogmanay, burns, valentine, easter, match). Placed on the marked window (string of bulbs or
  bunting across the top, things standing on the sill), the picture frames (tinsel, scarf) and, in his own studio, the
  shelves. Still parts are drawn once into a sprite and darkened to sit in the room before the lamp light; bulbs, candles,
  pumpkin faces and glints go on after; fireworks (Bonfire Night, Hogmanay) and bats burst outside, cut to the sky so
  they stay behind the flats, light the room through the window and have bangs on the studio sound. Glasgow touches: a
  traffic cone on top of the Christmas tree, an "Auld Patter" bottle and coal for first footing, a bitten Easter bunny.
  Loops exactly like the rest.
* **Outside events** (`dev/src/studio_events.js`, `StudioEvents`): a running gag in the flats across the road. `cfg.events`
  is a list of `{ id, k, start, dur, text }` bars on an Outside track (+ Outside on the timeline, or the Outside the window
  card): plane, demolish, squid, telly, bonfire, polis, carfire, ufo, gull, summer, spell (`text`, 3x5 font on the block's
  window grid, scrolls when longer than 3 letters), strike (power cut outside and in the room). A longer bar plays slower.
  `cfg.tower` is the state of the big block at the start (standing, rubble, leaning, scaffold, patched) so damage carries on
  between videos; the plane leaves it rubble (a broken stump and a pile, never still standing), the demolition leaves it
  leaning. The block is cut out of the room (`towerKit`: `marks.tower` outline plus aerials found against the plate) and
  `dev/assets/studio-plate.jpg` (the view with the block removed, embedded as `STUDIO_PLATE`) fills in behind it.
  `marks.tower2` is the block to its right (used once the big one is gone), `marks.spots.green` the grass for the bonfire
  and UFO. Events light the room through the window (`Ev.light`), and have their own sounds (no rain).
* Tests: `dev/tests/studio_*.py` (frames, video, worker parity, seamless loop, Video gaps, random clicking,
  `studio_events_ui.py`, `studio_events_par.py`, `studio_events_loop.py`, and `studio_sweep.py`: every weather, state of the
  flats, shape, avatar and own room with all twelve events, for errors, blank frames and frame times). Several tests read
  fixtures from `dev/tmp_room.png`, `dev/tmp_marks.json`, `dev/tmp_avpng/` and `dev/tmp_avgreen.webm` (gitignored; make them
  again from his room picture and a short avatar clip if missing).
* Event layers are drawn a little smaller than full size and enlarged on the way in (that is their softness; no blur
  filter), all the light thrown into the room is one pass, and `cfg.vfocus` (auto, you, window, middle) sets where a 9:16
  frame looks (auto: you, else the window when events are on, else the middle).

### The Studio speed programme (29 November 2026, published as 2026.11.29.1; branch `studio-speed`)

He asked (29 November): "The background animations. They are excellent, but i want them to be smooth and not to lag the
preview and the use of the programme un general... Sometimes, it slows my computer down when I see the preview; for exa if
the plane flies into the buildings. I want this to be complet smooth and not laggy at all. Run a full and comprehensive
programme to improve all of this with full creative and technical permissions from top to bottom". Read as: the Studio
(room, weather, decorations, outside events, his character sitting in it) must play evenly in the preview and leave the
rest of the app quick, and the picture stays what it is. He was sent a before and after clip with the numbers
(the plane into the flats in a storm with his character, each build's preview replayed as it really played) and said
"Publish" the same morning. He has not yet said what he thinks of it in use, and it was measured only here, not on his
laptop: if he comes back on one thing (a soft picture, a step in something that moves, a hitch at one event, still not
sixty a second), ask for the Speed check from the Studio tab, change that part and keep the rest.
* **What was wrong** (playing preview at 1100 by 619, the size on his laptop; software drawing here, so compare builds).
  With his character a plain rainy frame was 23 ms and the plane burning in a storm 30 to 47, against the 16.7 a refresh
  allows. His lighting alone was 11 to 24 ms (up to 28 canvas passes over his picture, two of them the slow kind); the
  room was resized every frame (2.5 ms); each glow from outside was 2.9 ms; event sprites were shrunk with the best
  resize every frame; decorations laid a whole room sized picture on and blurred pumpkin faces each frame (Halloween
  32 ms without him). The first time an event's parts were needed they were made mid play: hitches of 25 to 90 ms at the
  plane's hit and the collapse. The player then dropped the preview's sharpness to keep up (down to half size), and the
  Smooth preview judged the Studio by its heavier paused frames and could start helpers, each with a copy of his puppet.
* **The rules of the programme.** Exports are what they were (see below for the three small things that are not, all on
  purpose). The playing preview is still a pure function of time (`tests/studio_play_pure.js`: played through against
  jumped to, identical), bar one switch that goes by measured cost (`HIM.half`). Nothing that visibly moves is held:
  only what cannot be seen to change in a twelfth of a second. A paused picture is the full, exact one.
* **Flags** (`drawAt`): `v.fast` is the preview (his lighting in one pass, paused too); `v.moving` is the preview while
  it plays or the scrubber is dragged (`look.scrub`, new, from `E.Player`): only then are things kept, held or drawn the
  quick way; `look.thumb` (the Video timeline's filmstrip) and `look.dry` (getting ready ahead) keep nothing.
* **His lighting in one pass** (`litPass`, `bandClip`, `bufR`). One read of his picture, one loop over his pixels (a
  32 bit view), one write. Pixels he fully covers away from his edge go through lookup tables (the grade and the colours
  laid over him as one scale and shift a colour; a light washing across him as a table of 1024 steps along the way it
  fades, two washes at most); pixels on his edge do the canvas's own steps in its own order, multiplied by coverage.
  `far()` copies what the canvas does at the border of a moved picture. The wall shadow's silhouette is still made by
  the canvas (cheaper than per pixel). `tests/studio_lit_same.js` holds it to the canvas tools' picture (within 5 levels
  on nearly see through fringe pixels, otherwise the same). Exports keep the canvas tools, with the rims now cut by
  `destination-out` then `source-atop` (the same picture within a level, a third quicker).
* **Do not use `destination-in` with a picture or `source-in` with a fill on a big processor canvas**: 12.5 and 9.7 ms
  each at 1888 by 1100, 1.4 and 1.1 at the size he is lit at. They were most of his lighting. Likewise `ctx.filter`
  blurs every frame (the pumpkin glow was 18 ms) and `imageSmoothingQuality 'high'` on things drawn every frame
  (2 to 3 times `'low'`).
* **The still part** (`QH` 12, `stillAt`, `stillPart`, `stillFor`, `BOT`, `sigOf`). While it plays, the camera's drift is
  held for a twelfth of a second at a time (a fortieth of a pixel a step: nobody can see it) and everything that does not
  change inside that step is painted once into a kept picture the size of the preview and laid down with a plain copy
  (0.3 ms against 2.5 for the resized room): the room, snow lying, plants, the sign, the lamps, the decorations' steady
  light; and over the window the wet glass (mist and every bead that sits still through the step) and the decorations'
  kept lights. The next step's picture is painted ahead in four parts, as many with each picture as it takes to be done
  when the step comes (`left` in `stillFor`, `STEPT`: one a picture at sixty a second, two at thirty; a part a picture
  at thirty left half to be painted in the step's own first picture, which came late every time: pictures held 2, 3, 2,
  3 refreshes). Each part is made to paint at once (`getImageData` of one pixel: **a canvas only paints when it is read,
  so a kept picture built ahead and not read lands its whole cost on the frame that first uses it**). Used only with a
  level frame up to 2.6 million pixels.
* **Never held**: the clouds (they cross the window in about 20 s: a twelfth of a second is nearly two pixels, seen as
  steps; they are drawn live into a buffer half the size, cut to the sky's height while playing only), rain and snow
  falling, runners on the glass, every outside event, lightning, him.
* **Lights from outside as pictures** (`LMAP`, `lightMap`, `LM_E`): a glow thrown into the room through the window is
  made once a colour and step and laid on with `'screen'` at its strength, one a colour; past three at once the faintest
  join the strongest.
* **Him thirty times a second when his part is heavy** (`HIM`, `himPlan`): when drawing and lighting him measures over
  5 ms (on at 5, off under 3.3) the playing preview makes his picture afresh thirty times a second and lays the kept one
  on for the frame between, while everything round him still runs at sixty. A video avatar (thirty a second anyway) is
  always kept for the frame between. The still part's next step is painted in the frames he is not drawn.
* **Sprites near their size** (`sized` in studio_events.js; `ctx.__px` set by `layer()` while it plays): smoke, flame and
  dust puffs are drawn from halved copies made once, with the quick resize. `drawPlants` takes wider strips when the
  preview is small. The snow on the sill is a kept sprite while it plays (`sillSnowKept`).
* **Decorations** (studio_decor.js): the still parts are laid on by the boxes that have anything in them (`boxesOf`: the
  same picture, 3 ms less), the pumpkin faces' glow is made once (`faceBlur`), and `lightPass` is in two parts (1 the
  bulbs, glints, candles and faces, kept for a step; 2 the sparks and the spider, live).
* **Getting ready ahead** (`WARM`, `warmNote`, `warmRun`): while the preview rests (nothing drawn for a quarter second)
  each outside event on the timeline is drawn at 16 moments and its end, without him, into a scratch canvas in idle
  moments (`look.dry`), so the block's cut out, smoke, flames and rubble are made before he presses Play. First run
  through after a rest: the plane's worst frame 76 to 88 ms before, 18 after; demolition 88 to 17; bonfire 81 to 20.
* **The player** (engine.js): a paused picture is always at full sharpness; only playing frames count towards the rule
  that gives sharpness up, which now drops a notch when the drawing takes over 24 ms (0.72 of two refreshes) and comes
  back when it would fit in 18 at the next size up (it dropped over 20 and came back only under 8, counting the heavier
  paused frames, so the Studio sat at half size for good). Tuned against the other tabs with `tests/pacing.py` (a first
  try at 0.85 made Story less even). **The Smooth preview** (`SP.start` in app.js) judges a tab marked `liveFirst` (the
  Studio) by how it plays (`player.beat >= 3`), not by its paused frames: no helpers were started in any run.
* **Sharpness before the beat, for the Studio only** (`evenFirst` on the module; `LADDER`, `qFloor`, `atSize`, `qLim`,
  `qRun`, `qHold` in `E.Player`). Sixty soft pictures a second look smoother than thirty sharp ones, and nearly all of
  a Studio frame is painting, which goes with the picture's size. Its states, best first: sixty a second at full size,
  at 0.85, at the smallest sixty may go (one preview pixel a screen pixel: 0.67 on his screen, no trade at all on a
  screen at scale 1); then thirty at full, 0.85, 0.7, 0.55, half. When pictures come late one time in four for two
  checks running (three in four: one check) and the drawing is a fair share of the beat, it moves in one go to the
  first state further down that the drawing time says will fit (a step at a time took a slow machine five seconds);
  from sixty to thirty at no bigger a size (it is put back up from there if there is room); below thirty only by the
  rule every tab has. Back up a tenth at a time when the next size would fit in a little over half the beat, was not
  what failed (`qLim`, forgotten after 20 s without a late picture) and nothing is late; back to the quicker beat at
  the sharpest size that fits it. Every other tab goes through exactly the code it did (checked: Story 92, Newspaper
  97 in a hundred even on `tests/pacing.py`, as before). The Video tab is not marked: its [ME] parts cost what the
  Studio tab's do (half a millisecond more) and play at thirty at full size when sixty will not hold. If he finds
  those less smooth than the Studio tab, mark the Video tab too and check it with `tests/pacing.py`.
* **Exports**: `tests/studio_same.py` against the published build: every weather, state of the flats, the squid, telly
  and spell are the same to the pixel. What differs, on purpose: the window's light on the floor (`floorLight` shrinks
  with the best resize now: its edge was stepped and lumpy, worst 27 levels where lightning or a glow falls on the
  floor), 1 to 2 levels on his rims, a few levels on the pumpkin glow. Export frames got quicker, not slower (his
  character at 1080p here 149 to 115 ms a frame).
* **Numbers** (ms a frame, playing preview, here; before to after). No character: dry 5.5 to 1.8, rain 7.6 to 3.6,
  the plane 13.0 to 5.7, many things at once 17.4 to 7.2, Halloween 31.7 to 6.2, Christmas 16.5 to 7.2. His character:
  rain 22.8 to 10.0, the plane in a storm 29.6 to 12.0 (one frame in ten over 43 to 17, worst 80 to 29), many at once
  40.7 to 15.0. A [ME] part in the Video tab with the plane in a storm: 50.8 to 17.4. In the real app with his
  character at his laptop's preview size (`tests/studio_play.py` at screen scale 1.5, each case in a fresh page):
  rain 29.5 pictures a second (preview dropped to 742 wide) to 55 (742 wide at first, back up to 954 while holding
  sixty); the plane in a storm 29.5 (530 wide, three to five stutters of 67 to 100 ms at the hit and the collapse) to
  43.5 (sixty a second on the way in and after at 707 to 742 wide, an even thirty while the block burns at 742 up to
  954, one stutter as playing starts); many things at once 36 uneven at 530 wide to 34 (sixty at the start, an even
  thirty through the body at 583 up to 901). Without his character everything here holds sixty at full size. On the
  slowed stand in (scale 2, processor slowed twice): rain 21.5 (46 in a hundred even) to 27.6 (89), the plane in a
  storm 21.7 at twenty a second to 28.4 (92). This sandbox is two cores of a 2.1 GHz server with everything drawn in
  software; his laptop should do better, but that is a guess until he tries it: ask him for the Speed check in the
  Studio if he still finds it slow.
* **Tools** (`dev/tests/`): `studio_bench.py OUT.json [width] [preview|export] [cases]` (frame times case by case, first
  run and second; `CHAR=1`, `REST=7`, `PORT`), `studio_parts.py CASE [t]` (the Studio's own marks, `Studio._dbg.on`:
  where a frame goes, part by part; `SERIES=1`), `studio_opcost.py CASE [t]` (every painting call timed and charged to
  its callers), `studio_play.py OUT.json [scale] [slowdown] [cases]` (the real app at 60 refreshes a second: pictures a
  second, the beat, stutters and when, helpers started, the preview's size at the end), `studio_prof.py CASE` (a
  processor profile of the real app playing), `studio_look.py OUT.png CASE [t]` (playing beside exact with the
  difference times 8), `studio_same.py [portA portB]` (exports of two builds), `studio_lit_same.js` and
  `studio_play_pure.js` (runjs), `studio_pace_clip.py OUT.mp4 [case] [old build's dev folder]` (the before and after
  clip he was sent: each build's pictures held as long, and drawn as small, as they really were; it serves the old
  build's folder itself). `studio_play.py` with `PATTERN=1` prints how many refreshes each picture was held, a line a
  second, and the preview's widths as they change: read that before trusting an average. The old build is a worktree
  of `main`, built, with links to `tmp_puppet.puppet`, `tmp_avpng`, `tmp_fonts` in its `dev/` (served on 8766 for the
  tools that take a port; a background server stops at its two hour limit).
* **Not done** (next if he wants more): a kept sprite a bead on the glass (the wet glass part is 2.3 ms a step), his
  layers graded once instead of each frame, the room's own textures made before the Studio tab is first opened, the
  puppet's layers that do not move kept between frames.

## The Character (the Animator tab: dev/src/puppet.js, lipsync.js, character.js)

His Character Animator puppet animated without Adobe. **His artwork never goes in the repo unlocked** (see His artwork, sent privately): he loads his .puppet (a zip
with the PSD inside) or the .psd in the panel and it is kept in IndexedDB `patter-puppet`. Test fixture: `dev/tmp_puppet.puppet`
(gitignored; his Massive_v2.puppet), voices `dev/tmp_voice.wav`, `dev/tmp_voice2.wav` made with ffmpeg's flite.
* `Puppet`: our own zip and PSD reader (RLE, zip, PSB, masks), layers kept as WebP at up to 2200 wide, the rig worked out
  from Character Animator names: Head with views (frontal, left/right profile, upward, downward), Mouth with the twelve
  visemes, eyes with blink, lid, pupil, eyebrows, Body, arms (`+Rarm` with a hand swap set and a sleeve), and swap sets
  (one visible child) as triggers: hands (point, wave, fist, thumbs up), poses (P1 shout, P2 point at you), costumes (lab
  coat). Arms: the sleeve swings from the shoulder and stretches to the wrist, the hand turns at the cuff (`pose.arms`).
* `LipSync`: script to visemes by spelling rules plus a word list (Glaswegian too), audio features with the background
  noise taken off, forced alignment (Viterbi, each sound between a least and most length, banded); word times, tags and
  a level curve. `fromText` times a script with no recording. See "Every word pinned" below for how it is kept in step.
* **Every word pinned to where it is heard** (November 2026; he asked for the mouth and the movements "lined up perfectly"
  to imported audio). Measured on his own minute of talking (`dev/tmp_me.wav`, gitignored, his recording of 12 November)
  against a PocketSphinx forced alignment (pip `pocketsphinx`, a measuring stick only, never in the app): the old search put
  two words in five more than 100 ms out and whole words in the wrong phrase (median 165 ms, worst 4 s), because loud,
  hissy and voiced cannot tell one word from another in fast natural speech. Now:
  * `Listen` reads when each word was said from the decoder's own cross attention (`withAttention` adds three inner
    results of the same `dec.onnx` to its outputs as it loads, by appending to the protobuf: no new download; `HEADS` are
    Whisper's timing heads for base.en; `wordTimes` is OpenAI's timing.py: normalise, median 7, mean, DTW). The table
    `{ words: [[text, t0, t1]], text }` is kept per recording (`Listen.heard(id)`, IndexedDB key `heard:` + id,
    `keepHeard`, which calls `LipSync.forget`). Spans are loose: a pause is heard as part of the word after it (or the word
    before, when that ends a clause), and it moves on early from long words.
  * `LipSync.pinWords` matches the script's words to the heard words in order (so words he corrects, adds or cuts still
    find their place), gives each word its span with room either side (`PIN_*`; a word may run into the next word's span),
    moves a span past a pause inside it or back from a pause it ends in (`quiet`: 0.2 s or more under `PIN_QUIET`), and
    `align(ft, words, win)` searches only inside. Under 30 in a hundred words matched means the script is not this
    recording: no pinning, and the panel says so.
  * `learn`: two more passes with the voice's own sounds (a Gaussian per kind of sound on twelve cepstra, from the frames
    the pass before gave it). Helps without the listener too (flite test 133 to 30 ms).
  * Times are the middle of each frame's window (`MID`), the mouth leads by `LEAD` (40 ms), `tidy` thins shapes by what
    the eye needs (`RANK`: lips shut and teeth on lip always kept and given two frames, vowels next, tongue sounds first to
    go), `toSound` shuts the mouth where a placed word cannot be heard and reads shapes from the sound where there is
    speech with no word.
  * `Character.ensureHeard` listens to a recording by itself, in the background, the first time it is used once the helper
    is downloaded (the script is never changed by it), `prepare` waits for it so exports use it, and the Voice card says
    which it is ("Every word is lined up…", "Roughly lined up", "does not match") with a "Get exact lip sync" button when
    the helper is not there. The helper lets go of its models 90 s after the last listen.
  * Results: his recording, word starts against the reference: median 165 to about 20 ms, mean 547 to about 60, worst
    4 s to 0.5 s. Speech with known word times (`dev/tmp_gt1.wav`, `tmp_gt2.wav`: flite word by word, joined with known
    gaps): mean 133 and 40 ms to 20 and 18. Without the listener real speech still slips by seconds in places.
  * Nods and hand beats reach their low point about 10 ms before the loudest moment of the stressed word (they were 30 ms
    after); the bake already takes the springs' lag off. The preview's voice follows the picture's clock by playing a
    shade faster or slower (`tickSound`, the freshest of the last 15 clock readings; it used to allow 120 ms either way).
  * Tests: `tests/char_sync.py` (the whole flow in the panel with his recording, then the voice against the picture),
    `tests/char_timing.js` (runjs: nods and beats against the stresses), `tests/lipsync_heard.py` (listen then line up,
    saves both), `tests/lipsync_pin.py` (line up inside saved heard words, `PIN=before,after,quiet,next,own` to try
    settings), `tests/lipsync_dump.py` (no listener), `tests/listen_run.py`, `tests/char_clip.py` (frames for a preview
    clip from any build). Fixtures: `tmp_me.wav`, `tmp_heard_me.json`, `tmp_gt*.wav`, `tmp_lshome/` (links to `listen/`
    and `cutout/`), `tmp_hands/sheet.png`.
  * Not done, needs his go ahead: a phone level aligner (SoundSwallower, MIT, about 10 MB, PocketSphinx for the browser)
    would tighten the timing inside quick phrases further. Do not run or add it without asking.
* `Character` (module `char`): blinks, breathing, nods on stressed syllables, phrase tilts, glances, eyebrows; emotion,
  look, gesture, pose and costume tags in the script and as timeline moves. **Hands are drawn lying on the desk**, so
  gestures turn them (values in `GEST`, found by drawing each: `tests/char_hands.py`). He checked them: turned, never mirrored
  (mirrored hands read back to front). His fist drawing shows only its front, so `Puppet` makes a 'back fist' from the thumbs
  up (thumb cut off along `FIST_CUT`, edge redrawn) for the desk bang and fist shake. His right hand is behind the mic, so
  one handed gestures use his left. `planHands` plans like gesture research says (McNeill, Kendon): phrases (speech
  between pauses) get hands in order of strength until the activity share of talking time is reached (`cfg.hands`:
  calm 0.3, natural 0.5, animated 0.85; more when angry, less when sad; 'tags' turns it off), neighbouring phrases share
  a gesture unit (the hand held up, beats on nods, down at long pauses), at most one bigger gesture per unit with its
  stroke on the stressed syllable (`pri` makes it take over the talking hand), never the same one (a shrug and an offer
  count as one) within 8 s; fists only when worked up; throwaway lines and laughs stay still. Smooth: `tests/char_hands.py`.
* **His talking hands** (`dev/src/hand_sheet.js` `HandSheet`): he draws hands on green (relaxed half curl, open
  explaining hand, palms up, pointing at you) and loads the sheet in the "Your talking hands" card; it is kept with the
  puppet in IndexedDB (`Puppet.setHands`), never in the repo (test copy `dev/tmp_hands/sheet.png`). Each drawing is cut
  off the green, any sleeve drawn with it taken off (hands only), and the whole sheet gets one scale (his open hands
  against his puppet's resting and waving hands) and one colour match (his middle skin tone). They become swap kids
  'relaxed', 'open', 'palm up', 'point you' (mirrored for the other side when he drew only one) with the wrist in the
  middle of the sleeve's opening, drawn on top of the sleeve. GEST talk, explain, offer, shrug, point, beat use them,
  with `old` falling back to his puppet's hands when no sheet is loaded. When a palm turns over the forearm shows the
  plain inside of the sleeve (`HandSheet.plain`, stripes kept on the upper arm; `pose.arms[side].plain`). He rejected
  hands we drew ourselves ("horrifying") and the steeple (pointless): do not bring either back.
* **His artwork, sent privately** (`dev/src/private_art.js` `PrivateArt`, `dev/lock_art.py`): the update repo is public, so
  his puppet and hand sheet go in it only locked: `private/art.locked` (AES-256-GCM, key from his password with PBKDF2
  SHA-256 600000 rounds) and `private/art.json` (`rev`). The app asks for the password once (`openUnlock` in app.js, or
  "Unlock the one Claude sent" in the Character panel), keeps it in IndexedDB `patter-private`, loads the puppet and hands
  and sets the Character's puppet; a new `rev` is loaded by itself. To send him a new version:
  `PATTER_ART_PASSWORD=... python3 lock_art.py his.puppet hand-sheet.png`, publish, push. **Never commit the password**
  or his unlocked files; only he and the user's own records hold the password. Test: `tests/private_art.py` (serves
  `private/` through `dev/tmp_home/private`, password from `PATTER_ART_PASSWORD`).
* **Rhubarb** (`dev/src/rhubarb.js`, `cfg.sync` 'rhubarb'): Rhubarb Lip Sync as WebAssembly (`lip-sync-engine` 1.0.3, MIT,
  PocketSphinx inside), files in `lipsync/rhubarb/` (about 40 MB, credits in NOTICE.md). Downloaded once from the update
  repo when he presses the panel's download button, kept in IndexedDB `patter-lipsync`, run in a worker. Only the mouth
  shapes come from it (A..H, X mapped to the twelve); words, tags and level still from LipSync. Tests serve a copy from
  `dev/tmp_rh/` (`window.PATTER_LIPSYNC`): `tests/char_rhubarb.py`. Downloads in this workspace work from cdn.jsdelivr.net.
* **In the Studio**: the avatar can be his character (`cfg.avatar.kind` 'char', "Use my character"): `Studio.hooks.char()`
  gives the Character tab's cfg and `Character.drawRig` draws the puppet into the avatar buffer. He is lit by direction
  (window and lamp positions from the marks): thin rims on the facing sides, lightning and outside events wash him from the
  window side (screen blend), his shadow falls on the wall away from the window, and the room's flash and darkness are
  drawn behind him (he darkens himself). Studio and Character have `mainThread` (no render workers: the puppet's pictures
  live on the page) and `prepare`. In the Video tab his voice plays under every [ME] part from that part's place in the
  one take (`cut_audio.js` `voiceItem`, src0 = `Video.avStart`). Test: `tests/char_studio.py`.
* **Exports use every core** (he found 30 s with the plane and his character took 139 s): Studio with his character and the
  Character tab draw in the render helpers too: `mainThread` still says the puppet lives on the page, and `workerData`
  hands each helper a copy (the rig without mips, about 50 MB, the voice timing, `durHint`), taken in by `adoptWorker`.
  Fonts built into the bundle (`PATTER_FONTS`) no longer stop the helpers (`fontList`). `tests/char_workers.js` (runjs).
* **Speed** (he found the preview slow with his character and the plane): `Puppet.draw` picks one size per drawing
  (`mipLevel`, sixteenths of full size, two sizes kept) and draws every layer from a copy resized once with high quality,
  so nothing big is shrunk every frame (preview and exports). In the Studio, while the preview plays (`look.preview` and
  not `paused`, `v.moving`), his lighting buffer is 0.6 of its size; paused and exports are full. Canvases made for
  reading pixels (`willReadFrequently`) are CPU canvases: never draw one every frame, copy it to a plain canvas first.
  PNG sequence exports pack frames in the background (createImageBitmap then convertToBlob, up to 3 at once, in order).
  `tests/studio_prev_prof.py` (MODE=export for full size) and `tests/png_pipe.js` measure them.
* **Voice driven performance** (November 2026, Phase 1 of his review: "the most important thing"): `dev/src/prosody.js`
  (`Prosody`: pitch track, autocorrelation plus Viterbi, his median about 97 Hz; word prominence from pitch, loudness and
  length; accents; intonation phrases and arousal), `dev/src/semantics.js` (`Semantics.read`: word classes, Glasgow forms
  too, per sentence question, negation, valence, swearing). `LipSync.analyse` annotates `A.pros`. `perfOf` in character.js
  plans hands, nods (on pitch accents), head shakes (negation), brows, gaze, blinks, posture shifts (`pose.sit`, painted in
  puppet.js) and mood per sentence when there are no mood tags (`cfg.autoEmo`), then `bake` springs every channel at 60 fps
  (`SPR`). Science is cited in the code comments.
* **Hands** (he judged three versions): raised all the time with the open hand and made up gestures was "so unnatural";
  only desk beats was "barely moves". What he approved: a thought (phrase unit) brings the left hand up loosely curled
  (`talk`, his relaxed drawing, the 'collection' rest) beating on the stresses, a palm up (`offer`) on laying a point out,
  shrug, point on a stressed you, counting, desk bang when raging, at least `BIG_GAP` seconds apart; down on the desk at the
  end of the thought; leftover phrases get small desk beats (`desk`). One talking hand per unit (`unit.art`), a hand's turn
  follows its drawing and drawings shorter than 0.2 s are skipped (`p.bk.art`): his relaxed and open hands swapping in
  mid air read as a glitch. The open (back of hand) drawing is not used automatically. Thumbs down was dropped (a mirrored
  hand). Missing shapes he could draw: side on (chop) and pinch.
* **A fourth version he turned down** (19 November 2026). He said the right hand lying still was "very robotic", so both
  hands were made to share the work (left, right, both, the second hand joining in or leaving early, more beats, a resting
  hand that shifts). He watched the before and after and said "I actually prefer the hands before". The hands above stay
  as they are. That work is kept on the branch `hands-pass` (with its checks `tests/char_hands_use.js` and
  `tests/char_hands_trace.py`): do not publish or merge it, and do not rebuild it unless he asks. If the hands come up
  again, ask what he wants changed before building, and change little. What put him off, in his words: "the unnatural
  movement and yeah a bit too much".
* **Listen** (`dev/src/listen.js`, `listen/`, about 180 MB, IndexedDB `patter-listen`): Whisper base English int8 ONNX in a
  helper writes the words from his recording, so a voiceover alone drives the character ("Write the words from the
  recording"). Tests serve `dev/tmp_lshome/{listen,cutout}` through `window.PATTER_LISTEN`. A PatterScript file can be
  loaded as the script (`fromPatterScript`).
* Its voice is `soundId` (a CutMedia id), so the clip plays and exports with sound in the Video tab (`cut_audio.js`
  `clipSound`, `CutExport` waits on `Character.prepare`). Tests: `tests/puppet_read.py`, `char_ui.py`, `char_hands.py`,
  `tests/char_motion.js` (runjs: every continuous part of the pose frame by frame).

### The animator programme (26 November 2026, published with the hands programme as 2026.11.26.1)

He asked (26 November): "I want to be able to drop in an audio clip into it, and have it fully animate the avatar to the
Standard of a professional animation, so that no adjustments are needed whatsoever when I export the clip... The number
one thing is for it to be natural, so you have creative permission to do whatever you need to... If you need to make new
drawings for any part, you have control". He was sent a before and after of his own recording at the end and said it
looked great; it went out the same evening together with the hands programme below. He has not yet said what he thinks
of it in use: if he comes back on one part, change that part and keep the rest. Measuring tools: `dev/tests/charkit/`
(see its README). The branch `animator-pass` is this programme alone, before the hands.
* **What was wrong on the published build** (looked at frame by frame and traced 60 times a second): the face was rigid
  between swapped drawings (a flat head, lids that only blink, a mouth that only swaps); a blink was one frame of shut
  eye; the body stood still under a moving head; a mood sat on a whole long sentence; inside a word the mouth lost its
  vowels and W glides ("way" was 300 ms of pucker, "one" had no vowel) and chattered wide teeth on every N and K; a new
  recording needed three steps when a script was already there; and the same recording was performed differently each
  time it was brought in.
* **A face rig in `Puppet.draw`** (no new drawings were needed: his own are moved). `pose.turn` [x, y] px: the features
  slide over the head as it turns and nods, the nose furthest, then mouth, eyes, brows (`FZ`), so the flat head reads as
  round (front, up and down views; not the profiles). `pose.lid` -1..1: the upper lids taller or shorter from their top
  edge (`LID_DOWN`, `LID_UP`): wide eyed, narrowed, and the in betweens of a blink (down over 45 ms before, easing open
  until a quarter second after; the blink drawing is still the shut eye, 95 ms). `pose.jaw` 0..1: everything under the
  top of the mouth is let down a little (`JAW`, 8.5 in a hundred at most) so the chin drops with an open vowel.
  **The jaw is two clipped passes straight from his pictures** (above the seam untouched, below it stretched from the
  seam; `band` leaves out pictures wholly across the seam). Do not draw the head on its own surface first: that changed
  4 in a hundred of its pixels the moment the jaw moved, a pop in sharpness at every phrase (the surface is kept only
  for the red face). His nose is its own layer (`role` nose).
* **In `character.js`**: `lidT`, `jawT` and `gz` are sprung like the rest (`SPR` ld, jw, gz). Lids follow the brows, the
  mood and where he looks; the jaw follows the mouth shape's opening (`OPEN`) and the loudness; on a big glance the eyes
  lead and the head follows a little (`gz`). The trunk carries some of the head (`pose.sit` from head x and tilt). He
  breathes in where the recording does (`A.breaths` from LipSync: chest and a small lift of the head). Brows do not
  rise as a matched pair (`q.as`). A mood found by `planMoods` starts at the phrase holding its cause (the swear, the
  good news, the doubt) when the sentence is longer than 2.6 s, not at the sentence's first word. The chance in a
  performance is seeded from the recording's loudness (`A._sig`), so the same recording is always performed the same way
  ("Different wee movements" still changes it).
* **Lip sync, driven by what the eye can see.** (1) `dev/src/lexicon.js` (`LEXICON`, about 6,400 words, 104 KB, made by
  `dev/lexgen.js` from the CMU Pronouncing Dictionary, licence in `dev/assets/cmudict-LICENSE`): how common words are
  really said, kept only for the words whose visible sounds the spelling rules get wrong; looked up after his hand list
  `EX` and before `spell()`. (2) `retime` and `share`: inside a word the sounds between sure edges (a hiss, a lip
  closure, the word's ends) share the time by what each needs (`WANT`) and the loudness, vowels on the loud frames.
  (3) Sounds nobody sees (K, G, hard C, N, NG, H: `inv`) get no drawing: the vowel after starts early or the shape before
  is held. (4) `tidy`: every shape is held two frames (`MIN2`, `MIN1`), lips shut and W puckers are always kept, a vowel
  takes time from a tongue sound and never from closed lips. (5) A short quiet gap inside a phrase and a quiet vowel show
  his small opening R, not D: **his D and S drawings are the same wide clenched grin** (R is the smallest opening,
  Neutral and M the same closed line). (6) An L (tongue up) or an R (lips drawn in) just short of its two frames takes
  them from a vowel beside it that can spare them; quicker than that it goes (asking `share` for five frames for them
  cost a closed M and some vowels on his recording, so it does not). (7) Lips are never shut on clear speech: a long
  hold of a p or a b with loud sound inside it is the search gone astray in a loosely heard word (his "bye" was a second
  of closure with its vowel put where nothing is said); `toSound` shows the word's own vowels over the loud stretch.
  (8) After the thinning, closed lips still short of two frames take the rest from the longer shape beside them: no
  shape under two frames is left on his recording. (9) With no recording (`fromText`) each word keeps the length the
  spelling rules alone give it, so a clip with no voice is exactly as long as it was.
  `charkit/vscore.py` counts "shut while clearly heard" (0.1 s or more): 9 times in his minute on the published build,
  none now. On his recording against the PocketSphinx reference: vowels shown as a vowel 87
  to 98 in a hundred, the right vowel shape 55 to 83, lips shut on M B P 87 to 93; word timing unchanged (median about
  25 ms).
* **One step** (`takeVoice`, `writeWords`, `settle`, `wireDrop`): a recording added, picked or dropped anywhere on the
  tab is listened to, its words become the script, every word is lined up and the performance planned, with a status
  pill on the preview meanwhile; an export waits (`prepare`, `exportWithSound`). A script that is already this
  recording's (`sameWords`: six in ten of the heard words in order) is kept with his tags and fixes; anything else is
  replaced (Undo brings it back). **The listening helper must be on the computer** (one download, his click: "Get exact
  lip sync"). Without it the sample script is cleared and he moves to the sound alone: mouth from the sound, nods,
  blinks, and (new) his talking hand, planned from stand in words made of the beats of the voice (`SW` in `perfOf`).
* **Exports draw him the same in every frame** (`Puppet.exporting`, `Puppet.steady`, `steadyWait` in render.js and the
  same in cut_export.js): he is drawn from copies of his pictures made to size in the background, and a frame made
  before they arrived was drawn from the full pictures, so his outlines changed by a hair a few frames into every
  export (2 in a hundred pixels at 1080p, on each helper at its own moment). An export frame that had to start without
  them now waits and is drawn again. `tests/char_steady.js` holds it to not one pixel.
* **Hands were left exactly as he approved them** (one talking hand a thought; see above). No resting hand shifts, no new
  gestures, no new drawings. SoundSwallower was not used (it still needs his say so).
* Checks: `tests/char_auto.py` (the drop, 10 steps; needs the listening helper served from `dev/tmp_lshome`),
  `tests/char_nowords.js`, `tests/char_steady.js`, `tests/char_motion.js` (now follows lids, jaw, the slide and the trunk
  too), `tests/char_sync.py` (the sample script is now replaced by itself), and the older ones (`char_timing.js`: nods
  reach their low point about 30 ms before the accent now, which reads as on the beat; `char_workers.js '{"n":24}'`,
  `char_damaged.js '{"n":40}'`, `char_ui.py`, `char_studio.py`, `char_hands.py`). Frame time is unchanged within the
  noise here (about 16 ms at 1080p in software).

### The hands programme (26 November 2026, published as 2026.11.26.1; branch `hands-natural`, on top of `animator-pass`)

He watched the animator programme's before and after, said "Looks great publish", stopped the publish seconds later and
wrote: "The hands are still a bit of an issue tbh. I think we need to address them in the same way, most importantly to
make them naturally. Can you run a full improvement programme with the same creative freedom". Asked what bothered him
(the snap, stiff, gestures not fitting, or just make them natural) he picked "Just make them natural". He then
watched three more before and afters (the hands, the resting right hand, the right hand joining in), and to the last
said "Looks class, publish": **both programmes went out together as 2026.11.26.1**. He has not yet said what he thinks
of the hands in use: if he comes back on them, ask what he wants changed and change little (the sizes to move are named
below). What he has turned down before still
stands (hands up all the time, made up gestures, both hands sharing the work, hands we drew): this programme changes
how the hands MOVE, not which gestures he makes or how often (`planHands` was untouched until he asked for the right
hand to join in now and then, below).
* **What was wrong** (60 a second close ups and traces, `dev/tests/charkit/hplot.py` and `hstat.py`): (1) a hand changed
  from its drawing on the desk to a raised drawing in ONE frame while the wrist had barely left the desk, so it jumped a
  hand's length (nine lone jumps a minute in the hands' part of the picture); (2) a raised hand was a statue: it hung dead
  still through whole sentences ("everybody punched each other's head in" without a flicker; held still 18 in a hundred
  of the time it was up, up to 0.55 s at a time), beating only where a nod was planned; (3) two hands in one gesture
  moved as one.
* **One hand, not two pictures** (`bake` in character.js, `flip`; `Puppet.handAxis`). Each hand drawing's weight from the
  cuff (the middle of its paint, measured once from the pictures and kept on the rig as `haxis`, handed to the helpers) is
  the way it points. Over `FLIP` (0.24 s) round a change the drawing going out is turned towards the way the one coming
  in points and the one coming in starts turned back by the rest (quickest at the change, where both point the same way),
  both a seventh shorter at that moment (`FLIP_SHORT`), then a touch past its angle and back (`FLIP_OVER`). A change
  between drawings that point the same way (his fist and his hand on the desk) has no turn. `armAt(p, sd, t, hh)` reads
  an arm at any moment from the bake alone.
* **Smear** (`trail` on `pose.arms[side]`, drawn in `Puppet.draw`): a hand moving fast is drawn at up to twelve moments
  across the last sixtieth of a second, each at an equal share, added up ('lighter') on a surface of its own. At a change
  of drawing the frame (one at 30 a second, two at 60) shows both drawings half and half from just either side of the
  change, so the change is never a clean cut. A held or drifting hand stays sharp. Lone jumps in the hands' part of the
  picture on his recording: 9 to none (`charkit/pops.py`).
* **A raised hand talks** (`p.beats`, `BEAT`, `LAND`, `flickWay`): it beats on the words he leans on, sized by how hard he
  leans on each (`pros.units` prominence: a clear flick on the words that stand out, the faintest pulse on lesser ones,
  nothing on throwaway words; the beat after a bigger one within 0.6 s is a ripple of it). A beat is cocked back, flicked
  down in a tenth of a second to land just ahead of the stressed syllable and eased back; most of it is the hand turning
  at the wrist (the short way round to "down" for that drawing), the forearm barely moves. It is added after the springs
  (`bf`, shared between the gestures holding the hand up), so the flick keeps its shape. A bigger gesture lands on its
  word with a small drop (`LAND`). Between beats every raised hand is a moving hold (a few pixels of drift from
  `p.seeds`). Held still 18 to 5 in a hundred of the time it is up, longest 0.55 to 0.17 s. The hands on the desk and
  their wee beats are as they were.
* **Two hands never move as one**: in a two handed gesture the right comes 0.06 s behind the left (0.03 s for a bang) and
  93 in a hundred as far.
* **The right hand is alive** (`planRest`, `p.rest`, applied at the end of the hands in `targetAt`). He watched the hands
  before and after and said: "I think it's the right hand. It basically never moves. Obviously it can move significantly
  less than the other hand, but it basically sits there. Makes it look unnatural to me". It stays on the desk as he drew
  it (given gestures of its own he preferred it without: the fourth version above), but it is no longer dead: it taps
  along on some of the words he leans on hardest (`taps`: beats of 0.55 and over, at least 0.7 s apart, three in ten left
  out; the wrist lifts up to 0.028 head heights and comes down on the stressed syllable, the fingers staying near the
  desk); it settles in a slightly new place as the left hand comes up for a thought, at a shift of his weight, or at a
  new thought after a pause (`sets`: up to 0.032 head heights across and 0.065 rad, picked up a touch as it moves, never
  closer than 2.4 s); and while he talks it is a moving hold. Nothing while a gesture or a pose has that hand, nothing
  with hands set to tags, less on calm, more on animated (`K`). Its own chance (from the beats), so the rest of the
  performance is unchanged. On his recording the right hand's path on the screen went from about 430 px in the minute
  (nearly all of it the two bangs) to about 1330, against 2900 for the left (`charkit/rstat.py`, `rplot.py`). If he
  says more or less: the tap's 0.028 and 0.075, the place's 0.064 and 0.13 in `planRest`.
* **Now and then the right hand talks, or both** (`P_RIGHT`, `P_BOTH`, `OTHER_GAP`, the side choice in `planHands`'
  `units.forEach`). Shown the resting right hand's small life he said: "But there's no animation. He never actually
  lifts his hand off the desk is what I am saying. It looks correct most of the time, but sometimes (infrequently and
  not by a pattern) he would use his right hand and/or both hands". So a thought that brings a hand up is now and then
  carried by the right hand (his relaxed drawing, mirrored, beside the microphone) or by both, by chance alone: never
  the first thought, never two such within 7 s, about one in seven each, likelier the longer it has been (a minute
  seldom passes without one). Over a dozen takes of his minute: 65 thoughts the left's, 6 the right's, 13 both
  (`tests/char_sides.js`). **This is far less than the fourth version he turned down** (the hands sharing the work all
  the time): if he says too often, lower the two chances; do not make it regular. A lift is made by the hand that is
  talking; every other bigger gesture (offer, point, counting) is the left's, which comes up for it: the right's pointing
  finger or offered palm is half hidden behind the microphone (looked at). While the right has a thought to itself the
  left has the resting hand's small life (`p.rest.L`), and goes back to its own place after. The wee beats on the desk
  stay the left's. `cfg._side` ('R' or 'both') forces every such thought to that side for a look. Its own chance
  (`R3`), so nothing else in the performance moves.
* **Smaller things.** A hand held up through a thought settles a little way off at each new phrase (`unit.st`, a couple of
  fingers' width, from its own chance so nothing else in the performance moves). A drawing that would show for under 0.4 s
  on the way from one drawing to another (desk, relaxed for a quarter second, finger up) is skipped, and the drawing that
  stays keeps its own turn (the skipped one's turn used to spin it). A pace that is not a number is the normal pace, and
  each pace has its own timing (`textMemo` was kept by the script alone).
* Sizes to keep in mind if he says "too much" or "not enough": a strong beat is 0.2 rad at the wrist and 0.034 head
  heights of travel (`by`, `br2` in `targetAt`), the drift 0.006 head heights and 0.028 rad. Change those two lines, not
  the method. If he wants the old cut back, `FLIP = 0` is not enough: take `flip` and `trail` out together.
* Checks: `tests/char_hands.py` and `tests/char_motion.js` allow the turn through its speed near a change of drawing and
  nothing else; `tests/char_steady.js '{"hands":true,"t0":1.1,"n":30,"all":true}'` draws a hand coming up on the page and
  in the helpers (sharp frames identical to the pixel, smeared ones within one level in 255); `char_timing.js` (hand beats
  land about 7 ms before the accent). A smeared frame costs a few ms more; the median frame is unchanged.

## The intro (dev/src/intro.js `Intro`, dev/src/intro_scenes.js `IntroScenes`, dev/src/squid.js `Squid`)

The PatterSquid opener lives in the **Video tab** now: "+ Add intro" (Patter in the library) puts it at the start of the
video with its sound, and selecting the intro clip shows its settings on the right (an Intro panel, `title` in
`cut_insp.js`, which is `Intro.form` on the clip's own `cfg`; double click opens it too). The Intro tab button is hidden
(`index.html`) and a saved `state.module` of 'intro' opens the Video tab. Changing the words makes its sound again a
moment later (`Intro.ensureSound`, keyed on the settings).
* **The one style, `swally` ("Chucked oot")**, a cut scene on his own Coatbridge street picture (`assets/coatbridge-street.jpg`,
  embedded in `src/fonts.js` as `COAT_STREET`): the pub door opens, he is shoved out backwards resisting, one straight leg
  in a black shoe swings out of the doorway and boots him, he flies (real gravity, his body turning to dive), his face hits
  the road and he scrapes along it (squash and stretch from `where(t).ss`, the body toppling onto the road, legs swinging
  over), his gold check cap flies off and he picks it up and puts it back on, pulls his tonic wine out from behind him,
  gives the pub the finger, a ned on a BMX comes down the road at the camera and soaks him through a puddle, he necks the
  bottle, goes green, heaves and spews ink at the lens. The ink covers the screen and the logo, PatterSquid and the
  episode splat in together (overshoot and spring back); the episode drops in as one line and one word (about two thirds
  along) lands squint; a cone drops onto the squid's heid in the logo.
* Settings he edits: `name`, `pub` (the pub sign, default "The Hole in the Wa'"), `episode`, `kicker`, `lines.swally`,
  `label` (his own picture for the bottle label, a downscaled JPEG data URL; empty is our made up Auld Patter label),
  `hold`, `sound`. Everything in the scene is a pure function of time; beats are `IntroScenes.B` (all derived from a few
  numbers, so moving one moves the rest). `BASE.swally` is `B.end`; the episode needs no extra time in this style.
* Brands: no real labels or patterns are drawn. He asked for the Buckfast label and a Burberry cap: the bottle is our own
  dark tonic wine bottle (or his own picture via `label`), the cap is our own gold check.
* Look: flat adult cartoon (thick outlines, cel shading via `vol` and `tube`), his icon kept as the real picture
  (`Squid`: WebGL mesh warp with lids that can slant angrily, `lidTilt`, and two vector arms, the left one for the finger;
  `postArm`/`postArmL` hooks draw in the picture's coordinates). `squidComic` adds the outline; its layer keeps his feet in
  the middle so nothing is cropped when he is upside down.
* `swally(g, t, W, H, o)` takes the transform it is given as the screen (`M0`, `ST`), so exports at 720p or 4K frame it
  exactly like 1080p. Fonts in `src/fonts.js` (`PATTER_FONTS`, `PatterFonts.ready()`; licences in `assets/fonts`).
* The old styles (ink, battered, neon, epic, 3D in `g3.js`) are still in `intro.js` so old projects open, but are not
  offered. He rejected them, the vector squid, the 3D street and several gags along the way.
* Sound (`Intro.sound`, branch `swally`; **since the intro pass below this made up sound is only the fall back**): music through the pub wall, the door, the boot, the face plant and scrape, the
  door slam, the bike, the splash, drips, glugs, heaves, the spew, the splat, the episode thump and the loose word's bonk,
  the cone. No rain. In the Video tab the clip plays it through a built in media file `Intro.soundId(cfg)`.
* Tests: `tests/intro_video.py` (no Intro tab, Add intro, the panel edits pub and episode, sound remade, undo, double
  click, export with picture and sound).

### The intro pass (7 December 2026, published as 2026.12.07.1; branch `intro-pass`)

He asked (7 December): "Can you do a full, comprehensive and top class improvement of my intro animation? The particular
issues are around the sounds, which are very artificial and poor. Use real sounds where you need to, you have creative
control. Also, the animation generally needs smoothed and improved, so a clear and comprehensive update to the quality of
this needs done. Do this now". Read as: the same cut scene and the same gags (he approved those), every sound made from
real recordings, and the motion made smooth and given weight. He was sent `Intro before and after.mp4` (the published
intro with its sound, then the new one). If he names a sound or a move, change that one.

**His answer the same day**: "Its good but the music is terrible. Also the squids arms are disconnected from the body. I
would like them to appear connected. Music needs sorted first of all". The music was a tune written here and played on
sampled piano and drums: **do not write music for him again; use real recorded tracks**. It is now a real track (below)
and the piano chord under the title is gone. He was sent `Intro before and after 2.mp4` and `Pub music options.mp4`
(the first five seconds with each of four tracks and with none, numbered): he picks by ear.

**His third message** (an hour later): "Looks really good, but the connections where the arms meet thr body is really bad a
weird. Needs to be made more natural". He said nothing about the music, so "Bar Brawl" stays unless he names another.
The arms had been joined with an oval shoulder behind his body and an arm that faded in over it: it read as a ball
stuck on his side with a line down it. The joins were made again (below, "His arms grow out of him"). He was sent
`Arms before and now.jpg` (six moments close on him, the version he had seen above, the new one below),
`Arms before and now.mp4` (the two side by side, close, while he stands in the road, then at half speed) and
`Intro 3.mp4` (the whole intro with its sound). If he comes back on the arms again, look first with
`tests/squid_arms.py` at the pose he means, and change the join, not the arms' look or where the hands go.

**His fourth message** (two hours on, nothing more about the arms): "The music is still a real issue - could you use
copyright free modern EDM dance music style instead". So the pub tunes are out (the written one, then "Bar Brawl").
The music is now a real CC0 dance track, "Bouncer" by Of Far Different Nature, and it is used as a dance track is
(below, "The music"): from the pub while the door is open, a build after the slam, its drop on the title, and on
under the title to the end. He was sent `Intro 4.mp4` (the whole intro) and `Dance music options.mp4` (the whole
intro with each of four tracks, numbered: 1 Bouncer, 2 Vengeance Electro, 3 Ascend, 4 Fireworks). He was told the
choice was made by measurement, not by ear. If he names a number, see "The music"; if he wants it kept inside the
pub and none under the title, a track without `'drop'` in `MUSIC` does that.

**His fifth message** (two and a half hours later, no word on the dance tracks): "Try it with no music". So the
intro now has **no music at all** (`INTRO_MUSIC` defaults to `none` in make.py): the pub is its crowd and laughs,
nothing plays under the title, and every other sound is as it was. The dance track's file is out of the repo (it
is in commit 65d1595 and in the OpenGameArt copy if he wants it back: `INTRO_MUSIC=bouncer` with `INTRO_SFX`, then
`--collect`, `notice.py`, build). He was sent `Intro 5 no music.mp4`. Three kinds of music have now been turned
down (a written tune, a pub tune, dance): do not put music back unless he asks for it, and then ask what he has
in mind before picking.

**His sixth message** (five minutes later): "Its good like that. The sounds shoving the squid out should be angry guy
though. And the guy laughing on the bike sounds like a banshee, he should be a scottish ned laughing". So **no music
is settled**, and two voices were changed (below, "The two voices"). He was sent `Intro 6.mp4` and told plainly that
neither voice is a Scot (none could be had from here) and that his own voice would be the surest: if he records a
few angry shouts and a ned's laugh (the Audio tab records a WAV) and attaches them, put them in `introsound/src/`
under a folder of their own, use them in place of these two and say so in `notice.py` (his own recordings need no
licence line, only "his own voice").

**His seventh message** (half an hour later; nothing about the angry man, so the shouts stay): "The laugh is even worse
now, make it more similar to the one before just not as screeching". So the tidy "ha ha ha ha" is out and the first
laugh (the wild wheezing fit) is back, lowered (below, "The two voices"). He was sent `Intro 7.mp4` and
`Laugh options.mp4` (the bike going past four times: as it was before, then 1 a bit lower, 2 the one in Intro 7,
3 lowest). If he names a number: 1 is `INTRO_NED=-5`, 2 is -8 (the default), 3 is -11; set the default in make.py,
run it with `--collect`, build. If he says higher or deeper without a number, move `NED` two or three semitones.

**He said "Publish"** ten minutes later, without naming a number, so it went out with laugh 2 (the one in
`Intro 7.mp4`) as **2026.12.07.1**: no music, the angry man's shouts, the lowered laugh, the smoothed motion and the
joined arms. He has not yet said what he thinks of it in use, and every sound was set by measurement, not by ear: if
he comes back on one sound or one move, change that one and keep the rest.

* **The rules kept.** The intro is exactly as long as it was (`B.end` 14.449 s plus the hold) and every beat in
  `IntroScenes.B` is where it was, so videos that carry it stay in step. Same settings, same panel. New beats only add:
  `B.sh` (the three heaves of the shove), `B.rat` (two thumps on the door before it bursts), `B.gl` (the three gulps),
  `B.slam`.
* **What was wrong with the motion** (`node tests/intro_trace.js`, which follows where he is, the camera and his face 240
  times a second and lists any step far bigger than its neighbours): 19 jumps and two key lists whose times ran backwards
  (a 7 degree snap of his body at 1.63 s among them); every value eased to a stop at every key, so he and the camera
  stopped and started between poses; he appeared in front of the door from nowhere; nothing that moved fast had any blur.
  Now: no jumps, none out of order.
* **What changed in the picture** (all in `dev/src/intro_scenes.js`):
  * `key()` joins keys with one smooth curve (the auto clamped handles animators use: it flows through a key that is on
    the way and rests only where the value turns round or holds). Give it an ease as third argument for the old way.
  * The camera is hand held (`where`): a small drift all the time, and each hit in `KNOCK` knocks it and lets it ring
    down (it was a buzz of `sin(t * 90)`).
  * The door shudders twice and bursts with a bounce; the shapes in the pub windows bob to the music; he comes through
    the door as a dark thin shape (clipped to the doorway), squeezed (`SQZ`: thin, fat, himself). The shove is three
    heaves with the bouncer's arms at his back (`shover`). A hit star at the boot and at the road (`star`).
  * **True motion blur** (`smearOf`, `fast`, `matOf`): a thing that moves fast is drawn once on its own surface and that
    picture is laid down at up to 8 moments across the last sixtieth of a second (where it was, turned and stretched as
    it was), added at an equal share. Used for him (boot, flight, road, getting up, the spew letting go), the bouncer's
    leg, his cap spinning off, the ned going past, the cone and the episode line falling. One drawing and copies, and a
    smeared thing is never drawn at more than about a million pixels: export frames cost what they did (below). Do not
    go back to drawing the thing again for every moment: that made blurred frames eight times the cost.
  * His face: nothing switches in one frame (`pose`: the lids, the swallow, the heaves and the spew are blends), he
    blinks coming round, breathes while he stands, swallows three times (`B.gl`), and the spew winds down, lets go over
    two frames and rings.
  * **His arms grow out of him** (squid.js: `ready`, `joinOf`, `backPoly`, `drawArm`). The two outer tentacles are
    taken off his picture and drawn as bendy arms (`armPts`: unchanged, so the hands, the bottle, the cap and the finger
    are where they were). What makes the join look grown and not stuck on, all of it needed:
    * The cut is a smooth line from his neck to the next tentacle (`cutX`, mirrored for his right), so what is left is
      a clean side; the dark crease that lay under each tentacle's root is painted out with the skin beside it.
    * **Curves between arm and body** (`joinOf`): where a side of the arm comes out through his flank (`EDGE`, his
      outline as a line of points down each side, bent with him by `deform`), the corner is rounded with a curve from
      a point back along his flank to a point on along the arm. An open corner gets a wide curve (`JR0` 22 px), a tight
      one (an arm lifted against his neck) hardly any, a side that leaves him far from the shoulder (past `JMAX`
      points) none. The directions are taken across a stretch of each line (`dirAt`), not from one segment: from one
      segment the curve jumped 2 to 5 px as the arm swung (`tests/squid_join.js` found 30 such pops, now none).
    * Behind his body the arm with its curves is one outline (`backPoly`) filled with **the colours of his own side**
      (`ROOTC`: read just inside the cut from top to bottom, laid as a gradient down the cut, so the colour carries
      straight out from his body into the arm's root and there is no line at the cut). In front the arm is drawn
      again, coming in from nothing over its first 37 px, and its ink lines start as a hair and reach their weight by
      the forearm. No shoulder patch, no ball: both were tried and read as stuck on.
    * **The lit edge** his body has (the shader's rim: the picture less itself moved 6 px along the light) is put on
      the arms the same way (`rim`: each side of the outline that faces the light, swept 6 px into the shape), found
      on the whole outline so it runs from his neck along the joining curve and down the arm, and in front only
      outside him. The shader takes its own from his whole outline (`uTexA`, the picture before the cut): a side that
      had a tentacle against it is not an edge, and it was lighting the cut itself as a white stripe.
    * Which half of an arm is in shade goes by the light (it was always the same half, so his right arm held out was
      lit from below, against the rim); as an arm swings round one fades to the other, and the suckers are on the
      shaded side. Arms hanging down look as they did.
    * Looked at with `tests/squid_arms.py` (him alone, big, at any moments: `AT`, `K`, `BOX`, `POSE`).
  * The title: the ink stays alive (`inkSplat`: a pool of cold light, highlights that creep, seven slow runs with a bead:
    they are ink, not rain), the card pushes in slowly for as long as it is held, the logo lands with a ring in the ink,
    a light crosses the logo once after the cone.
* **The sound is real recordings** (`dev/introsound/`). `make.py` reads the beats from `src/intro_scenes.js` through node
  and lays about 120 recordings on them (numpy, scipy, soundfile, ffmpeg with libopus), giving three stems in
  `dev/assets/intro-sound/` (`base.ogg` everything, `ep.ogg` the episode line thumping down, `bonk.ogg` the loose word;
  `info.json` the beats it was made for). `build.py` embeds them as `INTRO_SOUND` (`src/intro_sound.js`, generated,
  about 0.4 MB in the app); `Intro.soundReady()` reads them once and `stemSound` adds them up for his volume and hold
  (it dies away over the last half second). If they cannot be read the old made up sound still plays. `soundKey` ends in
  2 now, so every video makes its intro sound again by itself.
  * **When a beat moves, run `python3 introsound/make.py` again and build**, or the sound is out of step.
    `--collect` (with `INTRO_SFX` pointing at fuller libraries) copies whatever it used into `introsound/src/`.
  * Every recording is CC0 or public domain, so nothing needs a credit in a video: `introsound/NOTICE.md` names who made
    each one (`notice.py` writes it from `used.txt`: Kenney, rubberduck's OpenGameArt packs, Ben Burnes, VCSL percussion,
    a Red Eclipse city ambience and twelve CC0 Freesound clips from ESC-50 checked one by one against its licence list).
    Only GitHub and jsdelivr can be reached from this workspace, so that is where they came from; keep to CC0 if more
    are added (no CC BY: he would have to credit it under every video).
  * **The music, when there is any** (there is none now, see his fifth message; this is how the dance track he
    tried was used, and `INTRO_MUSIC=bouncer` brings it back): "Bouncer" by Of Far Different Nature (128 beats a minute; he posted it to OpenGameArt as CC0:
    opengameart.org/content/bouncer-0, the file's own name says so; `introsound/src/oga/`). `MUSIC` in make.py is
    (recording, a moment in it, how it is used). With `'drop'` the moment is the track's drop, found to the sample
    (`onset`) and laid on the splat (`B.splat`), and the track plays as it was made before it: for "Bouncer" that
    puts its first full stretch on the open door, its own break half a second after the slam and its drop on the
    title, with no edit. Until the slam it is in the pub with the crowd (through the wall, then the open door,
    as before). After the slam the same track leaves the pub (`score` in `build`): it starts as the thump through
    the wall and opens up (a low pass whose corner climbs from 450 Hz to the top of hearing, narrow and to the
    pub's side at first, lifted 3 dB on the way, giving way up to 4 dB under the scene's own sounds), and from the
    splat it is clean, wide and at `TITLE_DB` (its average level in the finished mix, 19.5 dB under full scale)
    under the title, to the end. With music the base stem is 25 s long so it lasts through the longest hold (10 s)
    and intro.js fades the last 0.8 s (`INTRO_SOUND.music` says which track the stems hold; with none the stem is
    17.4 s and the fade half a second, as before). `soundKey` ends in 5.
  * **Where dance music that needs no credit can be had from here**: github.com/zuujis-cc0 (81 repositories,
    `opengameart-music` to `opengameart-music-81`: OpenGameArt's CC0 music, a folder an entry named as its page is,
    so opengameart.org/content/NAME is where to check the licence; file lists with a blobless clone, a file with
    `git show HEAD:path`), and the FreePD copy (github.com/0lhi/FreePD, its Electronic folder). Before using a
    track check its own OpenGameArt page says CC0: the same artist posts CC BY versions too (Of Far Different
    Nature's "Loop Box" sets are CC BY: not those). `introsound/scan.py files...` measures tracks for a dance beat
    (tempo, how regular the kick is, loudest stretches) and `introsound/bars.py file` maps one bar by bar (bass,
    middle, top, and where it drops): that is how these were picked, there being no ears here. The others tried,
    all with a drop, are in `MUSIC` (`INTRO_MUSIC=vengeance`, electro house by the same artist, his page says an
    old track with mastering faults; `ascend`, trance by Tricks and Traps, nearly silent until its drop;
    `fireworks`, Alexander Nakarada, FreePD); their files are not in the repo. The pub tunes (`barbrawl` and the
    rest, FreePD) are still listed and are only ever heard from the pub, with nothing under the title. To change
    track: set the default in `build`, run with `INTRO_SFX` and `--collect`, take the old file out of
    `introsound/src/`, add its credit to `notice.py` and run it, build.
  * **The two voices** (make.py, the shove and the ned). The man throwing him out was three low creature grunts,
    barely heard: he is now a real man shouting (`angry`: four attack cries from "Voice Clip Pack - Male Adventurer
    RPG" by wolfwoot, Brandon Song, CC0, a deep voiced actor; one a heave with its loudest moment on the heave, a
    bigger one rising into the boot; in the doorway, with a little of the bar's room). **The ned's laugh is the first recording
    again** ("Laughing Man", Freesound by way of ESC-50, CC0: a wild wheezing laughing fit). It is a squeal as
    recorded (its notes are 850 to 1000 Hz with next to nothing under 600) and it had been played two semitones
    higher still with a big fall in pitch going past: over 1100 Hz, the "banshee". A tidy young man's "ha ha ha ha"
    put in its place (OwlishMedia, CC0, since taken out) he called "even worse": **he wants the wild fit, lower,
    not a neat laugh.** It is now `NED` (-8) semitones under the recording, ten under what he first heard, at the
    same quick rhythm it had (`deeper`: Rubber Band through ffmpeg, the tone lowered as on a slowed tape with the
    timing kept; it falls back to the tape way and says so if this ffmpeg has no `rubberband` filter), the top
    softened 2.5 dB from 1.5 kHz, and with no more fall in pitch than a bike gives. At its loudest, just after the
    splash, its notes are about 610 to 650 Hz (they were 1030 to 1170) and it is as loud as it was. `INTRO_NED`
    tries another depth. Do not judge a laugh's pitch with a plain autocorrelation: it read this squeal an octave
    low (`voice_scan.py` did); read it off the spacing of the harmonics. Picked by measurement:
    `introsound/voice_scan.py` (length, pitch, bursts a second), `laugh_shape.py` (a laugh burst by burst),
    `formants.py` (a rough guide to the speaker's size). **CC0 voices that can be had from here**: the copy of
    OpenGameArt's CC0 sound effects (github.com/zuujis-cc0, `opengameart-sound-effect` to `-12`, a folder an entry;
    check each on its own OpenGameArt page: some there are OGA BY or CC BY). Nothing found is Scottish, and no
    words are used (every voice pack's words are in an American accent).
  * What else is in it: the city far off; the pub's crowd and laughs; thumps on the door, the burst, a wet squeeze and pop; the angry
    man's shouts, scuffs and cloth for the shove; a swish, punch and thud for the boot; a slide whistle up and over for the flight; the
    road (thuds, a scrape, grit); the slam; a slurp, a pop and a spring as he gets up; the cap, the bottle; the BMX
    (freewheel, a bell, his laugh, the puddle, drips after); three real gulps; his
    belly, two heaves, the spew; the splat; the cone whistling down onto a log drum and a conga.
  * Loudness: matched to the old sound (20.3 LUFS under full scale, peaks 1.6 under), so it sits in his videos as
    before (with music under the title that figure is taken without it, and the whole then measures 18.0 under). **It was mixed by measurement, not by ear** (no ears here: levels, spectrograms, the beats): when
    he says a sound is wrong, change that event in `make.py` (each is a line with its recording, time, level and place).
* **Numbers** (here, software drawing): a frame at full HD averages 193 ms against 188 for the published intro (the
  squid's own drawing is nearly all of it; the same after the arms were joined again), the helpers draw it the same as
  the page (`intro_workers.py`: nothing, or a hundredth of a level at a blurred frame, a few thin lines at the edge
  of a smear that were there before), the app is 5.84 MB against 5.40 (the sound is 0.4 MB of it).
* **Tests** (`dev/tests/`): `intro_trace.js` (node, no browser: jumps and key order; works on the published build too),
  `intro_render.py OUT` (frames or a contact sheet: `SHEET`, `AT`, `FROM`, `TO`, `EP`, `WAV=1` saves the sound),
  `intro_time.py [port] [fps]` (frame times at full HD, second by second), `intro_workers.py` (helpers against the
  page), `intro_before_after.py OUT.mp4` (the clip he was sent: old build on 8766, new on 8765), `intro_video.py`.
  For the squid himself: `squid_arms.py OUT.jpg` (him alone and big at chosen moments), `squid_join.js` (runjs: the
  joins followed 240 times a second for pops), `intro_side.py OUT.mp4 [old port] [new port]` (two builds side by side,
  close on him; the version to compare with is a worktree of that commit, built, with `tmp_fonts` linked in).
* **Not done** (say so if he asks): a voice for the squid (yelps, groans: the few recordings to hand could not be judged
  without ears), more acting between the beats, the old styles (untouched).

## PatterScript (his phone script writer: patterscript/, built into docs/)

An installable offline web app (PWA) for writing scripts on his Android phone, separate from Patter Studio (November 2026).
Source `patterscript/` (index.html, style.css, app.js, sw.js, manifest), `python3 patterscript/build.py` writes `docs/`
(fonts embedded, icons from his squid logo), served by GitHub Pages from main /docs at https://pattersquid.github.io/Patter-studio/.
Scripts live only on his phone (IndexedDB `patterscript`: scripts, versions, meta), with versions (auto on open, every 5
minutes, before deletes and restores), a 30 day bin and backup files. Long and Short section templates (`SEC`, `TEMPLATE`)
and a structure and pacing checker (`check`) from YouTube retention research; it never comments on the jokes (he asked).
Cues are `[TAG]` or `[TAG: detail]`: upper case shots and edits, lower case character moves using Patter Studio's
Character words. **Send** shares "PatterScript - title.txt": the script as written plus a JSON copy; when he sends one,
build it as a Video tab project as above. **He installs it as an APK** (`docs/PatterScript.apk`): `python3 build.py --apk`
wraps the same files in a small WebView app (`android/`: manifest, icons and hand written smali; the page is served from
https://appassets.androidplatform.net/ by `Client`, Send and Back up go through `PatterAndroid.share` and the `Files`
provider to the share menu, the file picker through `Chrome`). Tools: apktool 2.10.0 and uber-apk-signer 1.3.0 from their
GitHub releases (he approved running them), in `$APK_TOOLS` (default /tmp/apktools). The signing key `key/patterscript.jks`
is NOT in the repo (gitignored): he keeps the copy Claude sent him. Ask him to attach it before making an update, sign
with it and bump `APK_VERSION`, or the update will not install over his copy (a reinstall would lose his scripts).
Google's Android SDK downloads are blocked here, so there is no emulator: test in Chromium.

## Packs (data only, no code)

A pack is a JSON file in `packs/`: `{ format: 1, id, name, version, description, places, props, hats, actions, setpieces }`.
The engine (`dev/story/p.js`) validates every field; a pack can only add drawings and moves, never replace built-ins.

* `places`: chalk scenery. `back`/`front` lists of `{ p: [[x,y],...], col, w, fill }` in a 1920x1080 world, floor at y 905;
  `texts`, `marks` (named standing spots, `behind: true` to stand behind a counter), `blink` lights that can switch on
  when an action with a matching `trigger` happens.
* `props`: drawings around the holding hand, plus `grip`. `flip: false` stops writing being mirrored.
* `hats`: drawings in head sizes around the middle of the head; `slit: true` for a balaclava eye slit.
* `actions`: pose keyframes `{ p, hf, hb, hop, lean, tilt, lower, kneel, kick, mood, eyes, emote }` (hand positions in
  body sizes, `hf` the front hand), `fx` words or shouts, `hold`, `takes`, `gives`, `target: 'person'`, `react` (one of the
  built-in reactions: punched, slapped, butted, decked, lifted, baws, smashed, chucked, spat, shot, winged, missed,
  slashed, cut, dodged), `trigger`.
* `setpieces`: ready-made scenes with a `cast` (roles), `scenes` and `layers` (`scene` index, times from that scene's start).

Pack sources are kept as small Python generators in `dev/packsrc/`. Draw new content the same way: generate the
JSON, install it in the test page with `Story.packs.install(json)`, drop the set piece in with
`Story.packs.addSetPiece(cfg, id)`, and look at rendered frames before publishing.

## Working with the user

* Never use hyphens or dashes (em or en dash) in written prose for him; rephrase with commas or colons.
* Wait for his go ahead before building big features; suggest first.
* Always send him a preview (MP4 or image) of new visual work so he can look before using it.
* He is in Glasgow; the humour is Glaswegian and adult. Keep real broadcaster or brand look alikes out of drawings.
