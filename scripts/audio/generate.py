"""Synthesize and master 48 unit callouts using system libflite, SciPy and NumPy.
Generator input consists of invented syllables, performance and mix directions.
No recorded samples or pre-rendered sound effects required.
"""
from pathlib import Path
import ctypes as ct
import numpy as np
from scipy import signal, ndimage, interpolate
from scipy.io.wavfile import write as wavwrite

ROOT=Path(__file__).resolve().parent
RATE=22050
P,S,F,I=ct.c_void_p,ct.c_char_p,ct.c_float,ct.c_int
lib=ct.CDLL('libflite.so.1',mode=ct.RTLD_GLOBAL)
for suffix in ('usenglish','cmulex'):
    ct.CDLL('libflite_'+suffix+'.so.1',mode=ct.RTLD_GLOBAL)
def fn(name,typ,*args,owner=lib):
    f=getattr(owner,name); f.restype=typ; f.argtypes=args; return f
fn('flite_init',I)()
def speaker(key):
    driver=ct.CDLL('libflite_cmu_us_'+key+'.so.1')
    return fn('register_cmu_us_'+key,P,S,owner=driver)(None)
class Wave(ct.Structure):
    _fields_=[('type',S), ('sample_rate',I), ('num_samples',I), ('num_channels',I), ('samples',ct.POINTER(ct.c_short))]
wave=fn('utt_wave',ct.POINTER(Wave),P)
synth=fn('flite_synth_text',P,S,P)
relation=fn('utt_relation',P,P,S)
first=fn('relation_head',P,P)
next_item=fn('item_next',P,P)
item_str=fn('item_feat_string',S,P,S)
item_float=fn('item_feat_float',F,P,S)
free=fn('delete_utterance',None,P)

def speak(v,phrase):
    u=synth(phrase.encode(),v)
    raw=wave(u).contents
    sr,n=raw.sample_rate,raw.num_samples
    samples=np.ctypeslib.as_array(raw.samples,shape=(n,)).astype(float)/32768
    segments=[]
    it=first(relation(u,b'Segment'))
    prev=0.
    while it:
        end=item_float(it,b'end')
        segments.append((item_str(it,b'name').decode(),prev,end))
        it=next_item(it)
        prev=end
    free(u)
    return sr,samples,segments

# Unit, baseline synthesizer, transpose (semitones), spectral presence, room
# send, then 2 responses per action: select / move / attack or work. Pipes
# mark word boundaries. Explicit stress avoids the engine spelling out names.
cast=[
 ('worker','awb',  2.4,  .14,.075,[
    ('Emba?',     'eh1 m b aa1'),
    ('Ka-loo?',   'k aa1 l uw1'),
    ('Oki da!',   'ow1 k iy0|d aa1'),
    ('Fara nu!',  'f aa1 r ax0|n uw1'),
    ('Hup ta!',   'hh ah1 p|t aa1'),
    ('Ruk-a tah!', 'r uh1 k ax0|t aa1')]),
 ('scout','slt',   1.8,  .23,.068,[
    ('Veya?',     'v ey1 y aa1'),
    ('Ti kiri?',  't iy1|k ih1 r iy0'),
    ('Zu velo!',  'z uw1|v eh1 l ow0'),
    ('Sha ri!',   'sh aa1|r iy1'),
    ('Taka vei!', 't aa1 k ax0|v ey1'),
    ('Ha zui!',   'hh aa1|z uw1 iy0')]),
 ('spear','rms', -1.7, .34,.114,[
    ('Tor vak?',  't ao1 r|v aa1 k'),
    ('Grem?',     'g r eh1 m'),
    ('Var ro!',   'v aa1 r|r ow1'),
    ('Drok ta!',  'd r aa1 k|t aa1'),
    ('Krah ven!', 'k r aa1|v eh1 n'),
    ('Dur gan!',  'd uh1 r|g aa1 n')]),
 ('archer','slt', -2.4, .13,.100,[
    ('Isha?',     'iy1 sh aa1'),
    ('Sel vi?',   's eh1 l|v iy1'),
    ('Ari sen.',  'aa1 r iy0|s eh1 n'),
    ('Vei sa.',   'v ey1|s aa1'),
    ('Fey ra!',   'f ey1|r aa1'),
    ('Sil kai!',  's ih1 l|k ay1')]),
 ('rider','awb', .05, .30,.130,[
    ('Karo?',     'k aa1 r ow1'),
    ('En dar?',   'eh1 n|d aa1 r'),
    ('Yeh ro!',   'y eh1|r ow1'),
    ('Ru val!',   'r uw1|v aa1 l'),
    ('Hey ra!',   'hh ey1|r aa1'),
    ('Za dor!',   'z aa1|d ao1 r')]),
 ('siege','rms', -2.9,  .27,.105,[
    ('Brum?',     'b r ah1 m'),
    ('Do mar?',   'd ow1|m aa1 r'),
    ('Tor gu!',   't ao1 r|g uw1'),
    ('Rum bol!',  'r ah1 m|b ow1 l'),
    ('Voh rai!',  'v ow1|r ay1'),
    ('Ka BOH!',   'k aa1|b ow1')]),
 ('monk','awb', -3.7, -.05,.225,[
    ('Om ve?',    'ow1 m|v ey1'),
    ('Elun?',     'eh1 l uw1 n'),
    ('Aro mi.',   'aa1 r ow0|m iy1'),
    ('Nu ma.',    'n uw1|m aa1'),
    ('A lum!',    'aa1|l uw1 m'),
    ('So rei!',   's ow1|r ey1')]),
 ('trader','kal16', 3.9,  .08,.078,[
    ('Kibo?',     'k iy1 b ow1'),
    ('Vana di?',  'v aa1 n ax0|d iy1'),
    ('Tali go!',  't aa1 l iy0|g ow1'),
    ('Mera vo!',  'm eh1 r ax0|v ow1'),
    ('Jin ya!',   'jh ih1 n|y aa1'),
    ('Bo naka!',  'b ow1|n aa1 k ax0')])
]

def dictionary():
    words,lines={},[]
    for *_,cues in cast:
        for line,phones in cues:
            assert line not in words
            tokens=[]
            for word in phones.split('|'):
                i=len(lines)
                token='melu'+'bcdfghjklmnprstvzx'[i//5]+'aeiou'[i%5]+'na'
                lines.append(token+' : '+word)
                tokens.append(token)
            words[line]=' '.join(tokens)+line[-1]
    file=ROOT/'words.txt'
    file.write_text('\n'.join(lines)+'\n')
    voices={key:speaker(key) for key in dict.fromkeys(c[1] for c in cast)}
    add=fn('flite_voice_add_lex_addenda',I,P,S)
    for v in voices.values():
        assert add(v,bytes(file))==0
    return words,voices

# Relative pitch along the line. Selection answers lift at the end. March
# responses resolve downward. Attack/work shouts land on the accented syllable.
pitch=[
 [-1.6,.3,.9,-.3,.3,1.6,2.2,1.5],
 [.9,1.9,1.,-.6,-.6,.1,1.6,2.5],
 [.1,1.1,1.8,.3,-.5,.6,-.6,-1.9],
 [-1.,-.4,.7,2.2,.8,-.1,-1.2,-2.2],
 [.7,2.5,2.8,1.3,2.,2.8,.2,-2.],
 [1.1,1.8,.2,.1,3.,3.2,1.5,-1.8]
]
energy=[
 [.63,.9,1.,.92,.84,1.,1.08,.82],
 [.72,1.,.88,.79,1.,1.1,1.04,.80],
 [.85,1.,1.03,.77,.88,1.01,.9,.69],
 [.73,1.,.8,.76,1.12,1.,.94,.65],
 [.88,1.08,1.07,.83,1.13,1.18,1.,.74],
 [.84,1.12,1.,.7,1.12,1.25,.99,.65]
]
def smooth(controls,clock):
    return interpolate.PchipInterpolator(np.linspace(0,1,len(controls)),controls)(clock)

def cut(y,sr):
    # Smooth gate only at the outside, leaving plosives and fricatives intact.
    env=ndimage.maximum_filter1d(np.abs(y),int(.007*sr))
    idx=np.where(env>.008*np.max(env))[0]
    out=y[max(0,idx[0]-int(.011*sr)):idx[-1]+int(.019*sr)].copy()
    n=int(.007*sr)
    out[:n]*=np.sin(np.linspace(0,np.pi/2,n))**2
    out[-n:]*=np.cos(np.linspace(0,np.pi/2,n))**2
    return out

def performance(voices,words,role,key,shift,line,phones,cue,rng):
    sr,y,segs=speak(voices[key],words[line])
    # Ensure our fictional language reached the synth exactly as authored.
    assert ' '.join(i[0] for i in segs[1:-1])==''.join(p for p in phones.replace('|',' ') if p not in '01'),line
    y=cut(y,sr)
    clock=np.linspace(0,1,len(y))
    semitones=smooth(pitch[cue],clock)
    drama={'worker':1.1,'scout':.92,'archer':.72,'monk':.40,'trader':1.23,'spear':.86}.get(role,1.)
    semitones*=drama
    semitones+=shift+rng.uniform(-.35,.35)
    # A little expressive dip and wobble at sustained vowel releases.
    vibrato=.23 if role=='monk' else .13
    semitones+=vibrato*clock*np.sin(np.arange(len(y))*2*np.pi*rng.uniform(4.6,6.3)/sr)
    duration=np.cumsum(2.**(-semitones/12)/sr)
    duration-=duration[0]
    duration*=min(1,.845/duration[-1])
    # Perform one high-rate interpolation pass to avoid multiple conversions.
    target=np.arange(0,duration[-1],1/(RATE*2))
    y=interpolate.CubicSpline(duration,y*smooth(energy[cue],clock))(target)
    y=signal.resample_poly(y,1,2)
    return y

def filt(y,cutoff,kind,order=2):
    return signal.sosfilt(signal.butter(order,cutoff,btype=kind,output='sos',fs=RATE),y)
def rms(y):
    return np.sqrt(np.mean(y*y))

def mix(y,role,eq,send,cue,rng):
    y=filt(y,80 if role in ('scout','archer') else 63,'high')
    # Retain the consonant band through the in-game music.
    mid=signal.sosfiltfilt(signal.butter(2,[1250,4200],btype='band',fs=RATE,output='sos'),y)
    y+=mid*eq
    # Raise soft syllables without pumping between words.
    e=np.sqrt(np.maximum(0,ndimage.uniform_filter1d(y*y,int(.06*RATE))))
    y*=np.minimum(1.85,((rms(y)+.001)/(e+.001))**.29)
    y*=.159/rms(y)
    # Add a little vocal edge to armored units and stronger shouts.
    drive={'spear':1.85,'siege':2.15,'rider':1.48}.get(role,1.13)
    if cue>=4: drive*=1.19
    y=np.tanh(y*drive)/drive
    y=filt(y,7800,'low',4)
    out=np.zeros(RATE)
    out[:len(y)]=y
    # A short, colored room response. Keep consonants dry, with a longer
    # chapel-like tail on monk lines and close wooden reflections on crew.
    delays=[.016,.029,.046,.068]
    if role=='monk':delays=[.026,.043,.069,.093]
    early=np.zeros_like(out)
    for d,weight in zip(delays,[.67,.53,-.40,.32]):
        n=round(d*RATE)
        early[n:]+=weight*out[:-n]
    tail=.49 if role=='monk' else .22
    t=np.arange(round(tail*RATE))/RATE
    ir=rng.standard_normal(len(t))*np.exp(-t*6/tail)*np.clip((t-.023)*53,0,1)
    ir=filt(filt(ir,5200,'low'),175,'high')
    wet=signal.fftconvolve(out,ir)[:RATE]
    wet*=rms(out)/max(1e-8,rms(wet))
    out+=send*(early+wet*.82)
    out[:60]*=np.sin(np.linspace(0,np.pi/2,60))**2
    out[-1900:]*=np.cos(np.linspace(0,np.pi/2,1900))**2
    out[-250:]=0
    level=.149 if role=='monk' else (.166 if cue>=4 else .155)
    out*=min(.88/np.max(np.abs(out)),level/rms(out[:len(y)]))
    return out

def generate():
    words,voices=dictionary()
    out=[]
    for index,(role,key,shift,eq,send,cues) in enumerate(cast):
        for cue,(line,phones) in enumerate(cues):
            rng=np.random.default_rng(731+index*6+cue)
            y=performance(voices,words,role,key,shift,line,phones,cue,rng)
            # A second, distinct voice calls with the artillery crew on fire.
            if role=='siege' and cue>=4:
                partner=performance(voices,words,role,'awb',.84,line,phones,cue,rng)
                partner=signal.resample(partner,int(len(y)*.98))
                partner=np.pad(partner,(int(.029*RATE),0))
                partner*=rms(y)*.32/rms(partner)
                y=np.pad(y,(0,len(partner)-len(y)))+partner
            result=mix(y,role,eq,send,cue,rng)
            active=np.where(np.abs(result)>.003)[0]
            peak=np.max(np.abs(result))
            print(f'{len(out):02d} {role:8} {line:11} voiced {len(y)/RATE:.3f}s  rms {rms(result[:len(y)]):.3f}  peak {peak:.3f}  onset {active[0]/RATE*1000:.1f}ms')
            assert .205 < len(y)/RATE < .92 and peak<=.89 and active[0]/RATE<.072
            assert result.shape==(RATE,) and result[0]==result[-1]==0 and np.isfinite(result).all()
            out.append(result)
    signed=np.rint(np.stack(out)*32767).astype('<i2')
    assert signed.shape==(48,22050)
    assert len({x.tobytes() for x in signed})==48
    target=ROOT.parents[1]/'public'/'audio'/'voices.pcm'
    target.parent.mkdir(exist_ok=True)
    signed.tofile(target)
    assert target.stat().st_size==2116800
    print('Wrote',target)
    # Local listening copies only. The release loads just voices.pcm.
    wavwrite(ROOT/'audition.wav',RATE,signed.ravel())
    wavwrite(ROOT/'check.wav',RATE,signed[::3].ravel())

if __name__=='__main__':
    generate()
