"""Writes introsound/NOTICE.md from used.txt (what make.py --collect used): who made each recording and its licence.
The ESC-50 clips' own sources are in esc50.tsv (file, name on Freesound, address, recordist), kept beside this."""
import os, collections
HERE = os.path.dirname(os.path.abspath(__file__)); used = [l.strip() for l in open(os.path.join(HERE, 'used.txt')) if l.strip()]
esc = {l.split('\t')[0]: l.rstrip('\n').split('\t')[1:] for l in open(os.path.join(HERE, 'esc50.tsv'))}
LAV = 'https://github.com/lavenderdotpet/CC0-Public-Domain-Sounds'
G = [('oga/Of Far Different Nature', 'The music: "Bouncer"', 'Of Far Different Nature (fardifferent.carrd.co), who posted it to OpenGameArt.org as CC0 (https://opengameart.org/content/bouncer-0; the file\'s own name and tag say "(CC0)")', 'CC0 1.0', 'https://github.com/zuujis-cc0/opengameart-music-63 (a copy of OpenGameArt\'s CC0 music, in the folder `bouncer-0`)'),
 ('oga/voice-clip-pack-male-adventurer-rpg/', 'The shouts of the man throwing him out: "Voice Clip Pack - Male Adventurer RPG"', 'wolfwoot (Brandon Song), posted to OpenGameArt.org as CC0 (https://opengameart.org/content/voice-clip-pack-male-adventurer-rpg; he says credit is appreciated, not required)', 'CC0 1.0', 'https://github.com/zuujis-cc0/opengameart-sound-effect-9 (a copy of OpenGameArt\'s CC0 sound effects)'),
 ('oga/sound-effects-pack/', 'The laugh of the ned on the bike: "Sound Effects Pack" (its Human folder)', 'OwlishMedia, posted to OpenGameArt.org as CC0 (https://opengameart.org/content/sound-effects-pack)', 'CC0 1.0', 'https://github.com/zuujis-cc0/opengameart-sound-effect-10 (a copy of OpenGameArt\'s CC0 sound effects)'),
 ('oga/', 'Music from OpenGameArt.org', 'the artists named in the file names, each listed there as CC0', 'CC0 1.0', 'https://github.com/zuujis-cc0 (copies of OpenGameArt\'s CC0 music)'),
 ('freepd/', 'Music from FreePD', 'the FreePD composers (Bryan Teoh, Kevin MacLeod, Alexander Nakarada and others), who dedicated it to the public domain', 'CC0 1.0', 'https://github.com/0lhi/FreePD (a copy of freepd.com, which has since closed)'),
 ('lavender-cc0-sounds/kenney_', 'Kenney Impact Sounds and RPG Audio', 'Kenney (kenney.nl)', 'CC0 1.0', 'https://kenney.nl/assets'),
 ('lavender-cc0-sounds/bb - ', 'Ben Burnes sample packs (Slide Whistle, Bottle Plops, Smol Mechanisms)', 'Ben Burnes', 'public domain (CC0)', LAV),
 ('lavender-cc0-sounds/BB_', 'Ben Burnes, Retail Therapy Sample Pack', 'Ben Burnes', 'public domain (CC0)', LAV),
 ('lavender-cc0-sounds/Micro Pack', 'Ben Burnes Micro Packs (Organic Wooshes)', 'Ben Burnes', 'public domain (CC0)', LAV),
 ('lavender-cc0-sounds/MissLavs', 'MissLavs Sounds', 'lavender.pet', 'CC0 1.0', LAV),
 ('lavender-cc0-sounds/beast_or_animal', 'beast_or_animal', 'not named; in the lavender.pet collection under its CC0 licence', 'CC0 1.0', LAV),
 ('lavender-cc0-sounds/', 'The numbered CC0 sound packs (100 CC0 SFX and its second set, 80 CC0 creature SFX and its second set, 75 CC0 breaking falling hit SFX, 40 CC0 water splash slime SFX, 25 CC0 mud SFX)', 'rubberduck (OpenGameArt.org, where each pack is listed under his name as CC0)', 'CC0 1.0', 'https://opengameart.org/content/cc0-audio-uploader-rubberduck'),
 ('stargate-sample-pack/sgossner', 'Versilian Community Sample Library and VCSO 2 CE percussion (in the Stargate sample pack)', 'Sam Gossner, Versilian Studios', 'CC0 1.0', 'https://github.com/stargatedaw/stargate-sample-pack'),
 ('redeclipse-ambience/', 'City ambience', 'garsipal (posted to the Red Eclipse project as CC0)', 'CC0 1.0', 'https://github.com/orgs/redeclipse/discussions/1347'),
 ('esc50/', 'Field recordings from Freesound, as five second clips in the ESC-50 set (only clips whose own licence is CC0)', 'the recordists named below', 'CC0 1.0', 'https://github.com/karolpiczak/ESC-50')]
by = collections.OrderedDict((g[0], []) for g in G)
for u in used:
    for g in G:
        if u.startswith(g[0]): by[g[0]].append(u); break
    else: raise SystemExit('no credit written for ' + u)
o = ["# The intro's sound: where every recording came from", "", "The intro's sound (`dev/assets/intro-sound/`, built by `dev/introsound/make.py`) is made from the real recordings in", "`dev/introsound/src/`. Every one of them is CC0 1.0 or public domain: it may be used in anything, changed and passed on,", "and nobody has to be credited in a video. This file is the record of who made each one, as thanks and as proof.", "",
     "All were fetched in December 2026 from the public GitHub copies named below (most through the catalogue at", "https://github.com/Robj1925/free-sfx-library, which keeps each pack's own licence text beside it). The folder names", "under `src/` are the folders they came in.", ""]
for g in G:
    fs = by[g[0]]
    if not fs: continue
    o += [f"## {g[1]}", "", f"* By: {g[2]}", f"* Licence: {g[3]}", f"* From: {g[4]}", f"* Files used ({len(fs)}):", ""]
    o += [f"  * `{f}`: from \"{esc[f][0]}\" by {esc[f][2]}, {esc[f][1]}" for f in fs] if g[0] == 'esc50/' else ["  " + ", ".join("`" + f.split('/')[-1] + "`" for f in fs)]
    o.append("")
open(os.path.join(HERE, 'NOTICE.md'), 'w').write('\n'.join(o)); print('NOTICE.md:', len(used), 'recordings,', sum(1 for g in G if by[g[0]]), 'sources')
