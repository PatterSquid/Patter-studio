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

`python3 claude/edit.py help` prints the whole language: shots, times, movement, titles, sounds, changes. It is the same text the
app's **Edit with Claude** copies, so a Claude in any chat can cut his video: he pastes what comes back. It is written by
`PatterClaude.help()` in `src/claude.js`, with the real lists (transitions, looks, moves) read from the app: change it there.

From Python: `async with edit.session('JOB') as s: r = await s.make(sheet); await s.sheet('x.jpg'); await s.draw([3.2], 1920)`.

## His style: slow, smooth, in sections

The first sample (27 shots in 51 s, pauses closed up, zooms on words, a whoosh) got: "your editing style is all over the place. It's
way too quick and jumpy. We'd like it to be slower paced, smoother and more sectioned. But, it does look good, its just not the
right style". So this is the default now (`"style": "fast"` is the old way, only if he asks):

* **Sections.** Two to five parts. `"section": "The title"` on the shot that opens one: a card on the same paper as the charts ("Part one",
  the title) for 3 s, and the voice waits for it (parted in the quiet before those words: `breaks` in `voiceOf`).
* **Long shots**: five to ten seconds, one picture for a whole thought. The same minute is 9 shots and 3 cards now. `check` marks any under 2.6 s.
* **Everything dissolves** into the next by itself. No whips, glitches, punches. `"in": "cut"` for a plain cut.
* **One slow drift** a shot (4.5 in a hundred), put on by itself. A `zoom` eases in over 1.3 s; at most one a part.
* **His own timing**: no `tighten`, so no jump cuts in him.
* Graphics at their own speed, started a sentence early, left up to be read.
* Captions `clean`. A few quiet sounds (-16 dB) where something lands; none on joins, no rain, no music unless he asks.
* He is the presenter: come back to him between graphics. He sits in the middle, so lettering goes beside him: a `zoom` with `"focus": [0.37, 0.4]`,
  size 1.34 puts him right, lettering at x about 0.18, then `"to"` lets the camera drift back. Never over his face.
* Tie what happens in a chalk story to his words: `"start": "@the words"`.
* Upright: `"format": "9:16"`, the best minute, `"length"`.

## Files

* `rig.py`: the app in a headless browser with real fonts, the real map, the listening helper and his puppet when it is here.
* `edit.py`: the commands above. `look.py TAB`: any graphic as a contact sheet (`OLD=1` beside the published build). `charts.py`: every kind of
  chart in one picture. `words.py`: words with times from any recording.
* In the app: `src/claude.js` (`PatterClaude`: apply, build, change, describe, check, brief, help), `src/titles.js` (`Titles`: title cards
  and captions, layers like any other), `src/sfx.js` and `sfx/` (real recorded sound effects, all CC0), `openClaude`, `applyEdit`,
  `findMine` in `src/app.js`. Test: `tests/claude_ui.py`.
