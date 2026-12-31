"""Maakt de geluiden in public/sound met ElevenLabs. Slaat over wat er al is.

ELEVENLABS_API_KEY=... python3 tools/sounds.py
Nodig: numpy en ffmpeg. De sleutel hoort nooit in de repository.
"""
import base64, json, os, subprocess, urllib.request
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sound')
SR = 44100
# naam: (seconden, piek in dB, wordt een lus, tekst). 10 credits per seconde.
FX = {
    'roar': (20, -2, True, 'Heavy lift liquid fuel rocket engines at full thrust, constant steady massive deep roar with crackling, no fade in, no fade out, recorded close to the launch pad, no voices, no music'),
    'crackle': (20, -2, True, 'Solid rocket boosters at full thrust, constant steady violent tearing crackle and popping roar, no fade in, no fade out, no voices, no music'),
    'pad': (15, -14, True, 'Fueled rocket standing on a launch pad before launch, steady hissing of venting cold gas, distant hum of pumps, light coastal wind, no voices, no music'),
    'boom': (3, -2, False, 'Double sonic boom of a returning rocket booster, two very sharp loud cracks right after each other, open field echo'),
    'clunk': (2, -5, False, 'Spacecraft stage separation, heavy metallic clunk and a short burst of compressed gas'),
}
US, UK, FR, RU = 'pqHfZKP75CvOlQylNhV4', 'Xb7hH8MSUJpSbSDYk0k2', 'JBFqnCBsd6RMkjVDRZzb', 'nPczCjzI2devNBz1zQrb'
# naam: (stem, tekst). Eén credit per teken.
SAY = {
    'liftoff': (US, 'Liftoff! We have a liftoff.'),
    'tower': (US, 'Tower cleared.'),
    'maxq': (US, 'Max Q.'),
    'throttle': (US, 'Go at throttle up.'),
    'meco': (US, 'Main engine cutoff.'),
    'sep': (US, 'Stage separation confirmed.'),
    'boosters': (US, 'Booster separation confirmed.'),
    'fairing': (US, 'Fairing separation confirmed.'),
    'orbit': (US, 'Nominal orbit insertion.'),
    'landed': (US, 'The Falcon has landed.'),
    'both': (US, 'Both side boosters have landed.'),
    'caught': (US, 'The tower has caught the booster!'),
    'decollage': (FR, 'Décollage !'),
    'kosmos': (RU, 'Поехали!'),
}
COUNTS = {
    'count-en': (US, 'ten... nine... eight... seven... six... five... four... three... two... one...'),
    'count-fr': (FR, 'dix... neuf... huit... sept... six... cinq... quatre... trois... deux... un...'),
}
# De Sovjets telden niet af: de lanceerploeg riep commando's. Seconden vóór het loskomen.
ORDERS = {'count-ru': (RU, [(10, 'Ключ на старт!'), (7, 'Зажигание!'), (4.5, 'Главная!'), (2, 'Подъём!')])}


def call(path, body):
    r = urllib.request.Request('https://api.elevenlabs.io/v1/' + path, method='POST', data=json.dumps(body).encode(),
        headers={'content-type': 'application/json', 'xi-api-key': os.environ.get('ELEVENLABS_API_KEY', 'proxy')})
    with urllib.request.urlopen(r, timeout=170) as f:
        print(path[:30], 'credits', f.headers.get('character-cost'))
        return f.read()


def pcm(raw, extra=()):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', *extra, '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'], input=raw, capture_output=True, check=True)
    return np.frombuffer(p.stdout, 'f4').copy()


def save(name, x, db, rate='112k'):
    x = x / max(1e-6, np.abs(x).max()) * 10 ** (db / 20)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', 'pipe:0', '-b:a', rate, f'{OUT}/{name}.mp3'], input=x.astype('f4').tobytes(), check=True)


RADIO = ['-af', 'highpass=f=380,lowpass=f=3300,acompressor=threshold=-22dB:ratio=6:attack=3:release=80,volume=6dB,acrusher=level_in=1:level_out=1:bits=9:mode=log:aa=1:mix=0.25']


def hiss(x):
    """Ruis en een piepje, zoals op de vluchtleidingsverbinding."""
    rng = np.random.default_rng(3)
    x = x / np.abs(x).max()
    n = rng.normal(size=len(x) + SR // 2)
    n = np.convolve(n, [.25, .5, .25], 'same') * .012
    n[SR // 4:SR // 4 + len(x)] += x
    k = int(.12 * SR)
    n[:k] += .16 * np.sin(2 * np.pi * 2525 * np.arange(k) / SR) * np.minimum(1, np.minimum(np.arange(k), k - np.arange(k)) / 200)
    return n


def speak(voice, text):
    return call(f'text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_128', {'text': text, 'model_id': 'eleven_multilingual_v2', 'voice_settings': {'stability': .45, 'similarity_boost': .8, 'speed': 1.0}})


def trim(x, pad=.02):
    on = np.where(np.abs(x) > .02 * np.abs(x).max())[0]
    return x[max(0, on[0] - int(pad * SR)):on[-1] + int(.06 * SR)]


def words(voice, text):
    d = json.loads(speak(voice, text))
    x, a = pcm(base64.b64decode(d['audio_base64']), RADIO), d['alignment']
    out, start = [], None
    for c, s, e in zip(a['characters'] + ['.'], a['character_start_times_seconds'] + [0], a['character_end_times_seconds'] + [0]):
        if c.isalpha():
            start = s if start is None else start
            end = e
        elif start is not None:
            out.append(trim(x[max(0, int((start - .05) * SR)):int((end + .12) * SR)]))
            start = None
    return out


todo = lambda n: not os.path.exists(f'{OUT}/{n}.mp3')
for n, (sec, db, loop, text) in FX.items():
    if todo(n):
        x = pcm(call('sound-generation?output_format=mp3_44100_128', {'text': text, 'duration_seconds': sec, 'prompt_influence': .5, 'model_id': 'eleven_text_to_sound_v3'}))
        if loop:
            # Vlak niveau, en het einde vloeit over in het begin
            w = SR
            env = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same')) + 1e-4
            x = (x / env)[SR:-SR]
            k = SR * 2
            f = np.sqrt(np.linspace(0, 1, k))
            x[:k] = x[:k] * f + x[-k:] * f[::-1]
            x = np.tanh(x[:-k] * .35)
        save(n, x, db)
for n, (v, text) in SAY.items():
    if todo(n):
        x = trim(pcm(base64.b64decode(json.loads(speak(v, text))['audio_base64']), RADIO))
        save(n, hiss(x), -3, '80k')
for n, (v, text) in COUNTS.items():
    if todo(n):
        ws = words(v, text)
        assert len(ws) == 10, len(ws)
        x = np.zeros(SR * 11)
        for i, w in enumerate(ws):
            w = w / np.abs(w).max()
            x[i * SR:i * SR + len(w)] += w[:SR]
        save(n, x, -3, '80k')
for n, (v, cmds) in ORDERS.items():
    if todo(n):
        x = np.zeros(SR * 12)
        for before, text in cmds:
            w = trim(pcm(base64.b64decode(json.loads(speak(v, text))['audio_base64']), RADIO))
            at = int((10 - before) * SR)
            x[at:at + len(w)] += w[:len(x) - at] / np.abs(w).max()
        save(n, x, -3, '80k')
