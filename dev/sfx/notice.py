"""Writes NOTICE.md from what the effects really use (assets/sfx/info.json)"""
import json, os
H = os.path.dirname(os.path.abspath(__file__)); D = json.load(open(H + '/../assets/sfx/info.json')); by = {}
WHO = [('kenney', 'Kenney (kenney.nl): Impact Sounds, Interface Sounds, RPG Audio'), ('100-CC0-SFX', 'rubberduck: 100 CC0 SFX (OpenGameArt)'), ('100-cc0-sfx-2', 'rubberduck: 100 CC0 SFX 2 (OpenGameArt)'), ('Micro Pack', 'Ben Burnes: Micro Packs (Organic Wooshes, Melon, Record Fuzzies, Paper Cutter)'), ('bb - ', 'Ben Burnes: Books Paper Writing, Keyboard Sounds, Slide Whistle'), ('warfork', 'Warfork team: the CC0 part of the game\'s sounds'), ('esc50', 'Freesound recordings marked CC0, by way of ESC-50 (checked one by one against its licence list for the intro)')]
for k, v in D.items():
    for p in v['src']: w = next((n for q, n in WHO if p.startswith(q)), 'unknown'); by.setdefault(w, set()).add(p)
assert 'unknown' not in by, by['unknown']
open(H + '/NOTICE.md', 'w').write('# The editor\'s sound effects: where every recording came from\n\nEvery recording in `src/` is CC0 1.0 or public domain: free in any video, nobody has to be credited. This is the record of who made\nthem, as thanks and as proof. Fetched in January 2027 from https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds (CC0, each\npack\'s own note beside it), which is where the intro\'s recordings came from too.\n\n' + '\n'.join(f'## {w}\n\n' + '\n'.join(f'* `{p}`' for p in sorted(ps)) + '\n' for w, ps in sorted(by.items())))
