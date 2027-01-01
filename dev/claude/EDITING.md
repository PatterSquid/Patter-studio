# Editing a whole video (for Claude)

His request (1 January 2027): "you are now really good at video editing. I want you to set up the main editor to be extremely
claude friendly, and make it easy for you to edit and animate an entire video on the timeline to a professional standard."
This folder is the answer. A video is one written edit sheet (`edit.json`); the app turns it into ordinary clips, layers and
tracks, so he can change anything by hand afterwards.

## The job, start to finish

1. Make a folder OUTSIDE the repo (his recordings are private): `JOB/media/` with his voice, footage, pictures.
2. `python3 claude/edit.py words JOB` after a first `edit.json` holding `{"voice": {"file": "voice.wav"}, "shots": [...]}`: what he
   says, with times. It is written beside the voice as `voice.words.json`: **fix misheard words there** (times stay). If you cannot
   tell what a word is, say so to him; do not guess at his jokes, and do not comment on them.
3. Read it all, decide the beats, write `edit.json`. For a long edit write a small Python file that prints it (`SHEET` in `tests/claude_ui.py` is a short complete sheet).
4. `python3 claude/edit.py make JOB`: puts it on the timeline, prints notes, and looks it over (`must`, `should`, `look`).
5. `python3 claude/edit.py sheet JOB [from to]` then LOOK at `out/sheet.jpg` (start, middle and end of every shot, with the time and
   the caption as it will be). `frame JOB 12.5` for one moment big. Fix and go round again. Nothing replaces looking.
6. `python3 claude/edit.py render JOB`: the finished MP4, H.264 and AAC (51 s of full HD takes about 3 minutes here). Check a tile
   of a fast stretch: `ffmpeg -ss 20 -t 8 -i x.mp4 -vf "fps=3,scale=480:-1,tile=6x4" -frames:v 1 a.jpg`, and the loudness:
   `ffmpeg -i x.mp4 -af ebur128=peak=true -f null -` (about -14 LUFS, peaks under 0).
7. Send him the MP4 to watch. To let him work on it, send `out/NAME.patter.json` (Open a project file), or put it in `projects/`,
   publish and push. His files are only named in it: the ones on his computer are found by name when it opens, and his own
   puppet and recording are used.

(The app's own **Edit with Claude** window is left out of his app, at his word: only the test build has it.)

`python3 claude/edit.py help` prints the whole language: shots, times, movement, titles, sounds, changes. It is the same text the
app's **Edit with Claude** copies, so a Claude in any chat can cut his video: he pastes what comes back. It is written by
`PatterClaude.help()` in `src/claude.js`, with the real lists (transitions, looks, moves) read from the app: change it there.

From Python: `async with edit.session('JOB') as s: r = await s.make(sheet); await s.sheet('x.jpg'); await s.draw([3.2], 1920)`.

## His style: a simple YouTube video in the whole studio

Goes at the same minute of him talking on 1 January 2027. What he said is the brief:
1. 27 shots in 51 s, pauses closed up, zooms on words: "way too quick and jumpy. We'd like it to be slower paced, smoother".
2. Chapter cards with the voice waiting, dissolves: "The sections/chapters make it flow horrendously badly ... 2/10".
3. One shot of him, close, with pictures gliding in beside him and growing (`beside`): "Just weird. Why dont you show the whole of the studio? We
   have background animations and a whole scene, its a waste for you to just zoom into his face. We want to see the whole studio. Make it more of
   a youtube video style, you are making it too complicated unnecessarily."
4. The whole studio, straight cuts to full screen chalk and back, things going on outside the window. Sent the same evening: put his answer here.

What 4 does, and the rules until he says otherwise:
* **The whole studio, one fixed wide shot** (avatar h 0.75, x 0.4, y 0.625: put on by itself by `build`). Never zoom in on his face. No camera moves.
* **Straight cuts only**, few: nine shots in 58 s. Him, picture, him. No `beside`, `him`, `zoom`, titles beside him, cards, dissolves.
* **The room is the show**: two to four `studio.events` a minute, each on words it goes with and while he is on screen; the biggest at the end.
* **Get the words right first.** The app's small listener misheard a fifth of it, so edit 2 had pictures of things he never said. In this workspace
  read it again with a big model (pip `sherpa-onnx`; whisper turbo and medium.en from its GitHub releases, `asr-models`), in overlapping stretches of 7 to 15 s,
  and compare. Put the corrected words in `voice.words.json` in loose places and let `LipSync.analyse(x, text, {words})` give the exact times.
* **One scene for one story**: the same people stay on the board and do what he says as he says it. Look at the whole fight frame by frame:
  who stands where (give spots as numbers), nobody walking through anybody, each hit on its word.
* **Dead air** over 0.7 s comes down to 0.6 by making a new voice file first, so his mouth, hands and body are planned on the finished voice and
  never jump (not `tighten`, which cuts him). Keep the wait before a punch line.
* The voice goes through the Studio voice chain first (`AudioFX.chain` with `STUDIO()` from audio_ui.js).
* A picture he comes back to is the same story clip again with a later `from` (work its actions out in seconds of the video and take off the clip's start), so nobody jumps.
* Captions `{"style": "pop", "size": 64, "max": 30, "per": 6, "y": 0.935}`, over the desk. Few sounds: find the frame each hit lands (tile the render at 10 a second) and put the sound there.
* Look for jolts before sending: the difference between neighbouring frames over the whole render. That found a camera fault and two moves on top of each other.

## Files

* `rig.py`: the app in a headless browser with real fonts, the real map, the listening helper and his puppet when it is here.
* `edit.py`: the commands above. `look.py TAB`: any graphic as a contact sheet (`OLD=1` beside the published build). `charts.py`: every kind of
  chart in one picture. `words.py`: words with times from any recording.
* In the app: `src/claude.js` (`PatterClaude`: apply, build, change, describe, check, brief, help), `src/titles.js` (`Titles`: title cards
  and captions, layers like any other), `src/sfx.js` and `sfx/` (real recorded sound effects, all CC0), `openClaude`, `applyEdit`,
  `findMine` in `src/app.js`. Test: `tests/claude_ui.py`.
