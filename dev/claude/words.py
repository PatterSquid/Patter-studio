"""The words of a recording and when each is said (the app's own listener, nothing leaves this computer).
  python3 claude/words.py voice.wav [out.json]     writes {"words": [[text, start, end], ...], "text": "..."} beside it (voice.wav.words.json)"""
import asyncio, sys, os, json, shutil, subprocess, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import rig
async def listen(path, out=None):
    out = out or path + '.words.json'
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(path): return json.load(open(out))
    d = os.path.join(rig.DEV, 'tmp_claude'); os.makedirs(d, exist_ok=True); wav = os.path.join(d, 'listen.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-ac', '1', '-ar', '48000', wav], check=True)
    async with rig.open_app(real_map=False) as a:
        r = await a.js("""async url => { if ((await Listen.check()) !== 'ready') await Listen.download(); const x = await LipSync.decode(await (await fetch(url)).blob()); const r = await Listen.transcribe(x, { full: true }); return typeof r === 'string' ? { text: r, words: [] } : { text: r.text, words: r.words || [] }; }""", '/tmp_claude/listen.wav')
    json.dump(r, open(out, 'w')); return r
if __name__ == '__main__':
    r = asyncio.run(listen(*sys.argv[1:3])); print(r['text']); print(len(r['words']), 'words,', 'first', r['words'][:3], 'last', r['words'][-1:])
