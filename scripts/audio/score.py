"""An original score for Age of Mook. Run with Python, NumPy and SciPy.
No samples or existing tunes are used. Rebuilds both 32-second mono loops.
"""
from pathlib import Path
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

RATE=22050
BEAT=RATE*2//3           # 90 BPM
SIZE=48*BEAT
ROOT=Path(__file__).resolve().parent
OUTPUT=ROOT.parent.parent/'public'/'audio'
tau=2*np.pi
rng=None

def hz(m): return 440*2**((m-69)/12)
def span(s): return np.arange(round(s*RATE))/RATE
def fade(t,s): return np.clip(t/s,0,1)
def filt(x,mode,cut,n=2): return sosfilt(butter(n,cut,mode,fs=RATE,output='sos'),x)
def noise(t,band):
    x=filt(rng.normal(0.,1.,len(t)),'bandpass',band)
    return x/(x.std()+1e-6)

def add(voice,at,x,gain,human=.007):
    start=round(at*BEAT + RATE*rng.uniform(-human, human)) % SIZE
    n=min(len(x),SIZE-start)
    voice[start:start+n]+=x[:n]*gain
    if n<len(x): voice[:len(x)-n]+=x[n:]*gain

def add_space(track,seconds,back,early):
    # A synthetic stone hall. The impulse is convolved around the bar line.
    t=span(seconds)
    tail=noise(t,(165,4900))*np.exp(-7*t/seconds)*fade(t-.018,.040)
    tail*=back/np.linalg.norm(tail)
    for reflection,level in [(0.014,1),(.025,-.65),(.036,.55),(.049,.4),(.068,-.26),(.092,.22)]:
        tail[round(reflection*RATE)]+=early*level
    response=fftconvolve(track,tail)
    response[:len(tail)-1]+=response[SIZE:]
    return track+response[:SIZE]

def body(x,kind):
    # Bridge, soundboard and air resonances. Different modes vibrate for
    # different durations. Add a little direct sound from the strings.
    modes={
        'lute':[(152,18,.42),(250,27,.4),(425,46,.36),(605,70,.19),(1030,80,.2),(1745,130,.20),(2600,300,.14)],
        'bow':[(180,32,.46),(275,24,.52),(442,60,.28),(535,45,.34),(770,74,.22),(1300,152,.22),(2230,210,.31),(3090,310,.15)],
        'harp':[(122,11,.52),(218,21,.30),(358,46,.26),(475,54,.32),(902,145,.13),(1430,110,.16)]
    }[kind]
    value=.85*x
    for freq,width,amp in modes: value=value+amp*filt(x,'bandpass',(freq-width/2,freq+width/2),1)
    return value

def pluck(midi,inst,hold,accent=1.):
    harp=inst=='harp'
    f=hz(midi+rng.normal(0,.023))
    t=span(hold+.21)
    decay=(1.68 if harp else .78)*(230/f)**.20*rng.uniform(.94,1.08)
    edge=rng.uniform(.15,.22) if harp else rng.uniform(.09,.17)
    bend=.00012*(1-np.exp(-t/.020))
    x=np.zeros_like(t)
    for k in range(1,min(29,1+int(8900/f))):
        det=((1.+k*k*(.000016 if harp else .000023))**.5)
        weight=np.sin(k*np.pi*edge)/np.sin(np.pi*edge)/k**(1.66 if harp else 1.44)
        loss=(1+(k-1)*(.38 if harp else .31)+.027*k*k)/decay
        x+=weight*np.cos((t+bend)*(tau*f*k*det)+.15*k)*np.exp(-t*loss)
    x*=fade(t,.0027)*np.exp(-np.maximum(0,t-hold)/.039)
    x+=noise(t,(780,5300))*.13*accent*fade(t,.001)*np.exp(-t/.012)
    if not harp:
        x+=noise(t,(218,420))*.11*fade(t,.002)*np.exp(-t/.019)
        x+=.14*np.sin(tau*f*t*1.0017)*fade(t,.005)*np.exp(-t*3)*np.exp(-np.maximum(0,t-hold)/.035)
    return x

def sustained(midi,kind,length,velocity=1.,detune=0,attack=None):
    f=hz(midi+detune+rng.normal(0,.022))
    # Nonstationary air pressure / bow movement shared by each partial.
    isbow=kind in ('bow','chop')
    iswind=kind=='flute'
    if attack is None: attack={'flute':.037,'horn':.066,'bow':.119,'chop':.021,'reed':.039}[kind]
    release={'flute':.050,'horn':.079,'bow':.104,'chop':.039,'reed':.055}[kind]
    t=span(length+release*5)
    speed=rng.uniform(4.67,5.83)
    start=rng.uniform(0,tau)
    flutter=np.interp(t,np.linspace(0,t[-1],int(t[-1]*30)+4),rng.normal(size=int(t[-1]*30)+4))
    depth={'flute':.0038,'horn':.0013,'bow':.0054,'chop':.002,'reed':.0034}[kind]
    fall=.016 if iswind else .013 if kind=='horn' else .007
    vibrato=depth*np.sin(tau*speed*t+flutter*.18+start)*fade(t-.052,.21)
    phase=tau*f/RATE*np.cumsum(1+vibrato+.00077*flutter-fall*np.exp(-t/.032))
    env=fade(t,attack)**.8*np.exp(-np.maximum(0,t-length)/release)
    env*=.93+.05*np.sin(tau*(speed-.4)*t+start)+.016*flutter
    if kind=='chop':
        env*=np.exp(-t*3.75)
    else:
        env*=1-.16*fade(t-length*.54,max(.03,length*.48))
    amp={
        'flute':[1,.27,.16,.039,.031,.020,.014,.006],
        'horn':[.86,.76,.42,.28,.19,.18,.115,.075,.059,.037,.019,.012,.005],
        'reed':[.86,.48,.41,.32,.19,.16,.11,.055,.036,.028,.023,.010],
    }
    x=np.zeros_like(t)
    phase0=rng.uniform(0,tau)
    for k in range(1,min(25 if isbow else len(amp[kind])+1,1+int(8650/f))):
        if isbow:
            formant=1+.51*np.exp(-((f*k-2450)/720)**2)
            gain=k**(-1.12)*formant*np.exp(-f*k/5000.)*rng.uniform(.81,1.2)
        else: gain=amp[kind][k-1]*(1 if k==1 else velocity)
        focus=1 if k==1 else (.60+.4*env+.031*flutter)
        x+=gain*focus*np.sin(k*(phase+phase0)+rng.uniform(-.7,.7))
    # Bow noise, the tongue at the front of a note, and the breath that
    # continues under the sustained flute tone.
    if iswind:
        x+=noise(t,(f*.76,f*1.4))*.047
        x+=noise(t,(1310,4800))*(.022+.12*np.exp(-t/.029))
    elif isbow: x+=noise(t,(1300,4720))*(.039+.080*np.exp(-t/.025))
    else: x+=noise(t,(520,3250))*(.027+.096*np.exp(-t/.037))
    return x*env

def drum(kind,vel=1):
    if kind in ['tin','seed']:
        t=span(.29)
        v=noise(t,(4100,8750))
        if kind=='tin':
            v=.43*v+sum(.27*np.sin(tau*f*t) for f in [2860,3446,4171,4811,5327,6276,7152])
        return v*np.exp(-t/(.048 if kind=='tin' else .031))*fade(t,.007)
    fundamental,decay,noiseLevel={'boom':(72,.23,.11),'frame':(140,.119,.25),'rim':(234,.069,.30),'low':(96,.16,.18)}[kind]
    t=span(6.3*decay)
    f=fundamental*rng.uniform(.974,1.025)
    y=t+(.004+vel*.005)*(1-np.exp(-t/.021))
    x=np.zeros_like(t)
    for n,w in [(1,1),(1.49,.49),(1.98,.37),(2.37,.19),(2.94,.12),(4.04,.13)]:
        x+=w*np.sin(tau*f*n*y+rng.uniform(-.6,.6))*np.exp(-t*n/decay)
    x+=noiseLevel*noise(t,(345,3600))*np.exp(-t/.041)
    x+=.37*noise(t,(840,5200))*np.exp(-t/.010)
    if kind=='frame': x+=.12*noise(t,(3210,7700))*np.exp(-t/.075)
    return np.tanh(x*.86)*fade(t,.0017)

# The hook starts with a leap from D to A, then rises by a minor third.
# The last A resolves into the first downbeat. Durations are in beats.
theme=[
[(0,62,.66),(.75,69,.19),(1,72,.43),(1.5,74,1.18),(2.75,72,.21),(3,69,.83)],
[(0,67,.86),(1,64,.4),(1.5,67,.44),(2,69,.7),(2.75,67,.18),(3,64,.63)],
[(0,62,.45),(.5,67,.45),(1,71,.88),(2,74,.7),(2.75,72,.17),(3,71,.38),(3.5,69,.4)],
[(0,65,.55),(.74,64,.19),(1,62,1.68),(3.5,57,.35)],
[(0,62,.70),(.75,65,.19),(1,69,.45),(1.5,70,1.16),(2.75,69,.16),(3,65,.79)],
[(0,72,1.25),(1.5,69,.40),(2,67,.48),(2.5,65,.36),(3,64,.45),(3.5,65,.4)],
[(0,67,.54),(.75,69,.19),(1,72,.91),(2,76,.83),(3,74,.42),(3.5,72,.43)],
[(0,71,.80),(1,69,1.41),(2.5,67,.45),(3,64,.40),(3.5,61,.36)],
[(0,62,.68),(.75,69,.18),(1,72,.45),(1.5,74,1.13),(2.75,76,.18),(3,77,.79)],
[(0,76,.66),(.75,74,.19),(1,72,.82),(2,67,.48),(2.5,69,.38),(3,72,.77)],
[(0,71,.40),(.5,69,.34),(1,67,.89),(2,62,.39),(2.5,67,.38),(3,69,.38),(3.5,71,.4)],
[(0,69,1.18),(1.5,67,.4),(2,64,.82),(3,61,.4),(3.5,57,.35)]
]
# Root, fifth, inner voice, top voice, upper fifth and melodic color.
chords=[
(38,45,53,57,62,65),(36,43,52,55,60,64),(31,38,50,55,59,62),(38,45,53,57,62,65),
(34,41,50,53,58,62),(29,36,48,53,57,60),(36,43,52,55,60,64),(33,40,49,52,57,61),
(38,45,53,57,62,65),(36,43,52,55,60,64),(31,38,50,55,59,62),(33,40,49,52,57,61)]
def peace():
    global rng
    rng=np.random.default_rng(1419)
    lute,harp,strings,bass,wind,horns,beats,shimmer=[np.zeros(SIZE) for _ in range(8)]
    for bar,chord in enumerate(chords):
        at=bar*4
        rise=bar>=8
        bridge=4<=bar<8
        root,fifth,third,a,b,high=chord
        # Two players weave short motives in the middle over the open fifth.
        pattern=[0,3,2,4,1,3,2,4] if bar%2==0 else [0,3,2,5,1,4,3,2]
        for j,key in enumerate(pattern):
            if (bar+j)%7==4: continue
            note=chord[key]+(12 if key<2 else 0)
            time=at+.5*j+(.025 if j%2 else 0)
            vel=(1,.55,.74,.82,.83,.61,.68,.68)[j]*rng.uniform(.94,1.05)
            add(lute,time,pluck(note,'lute',.93),.22*vel)
        for j,key in [(0,0),(1.5,1),(2.5,4),(3,3),(3.5,2)]:
            note=chord[key] + (12 if key>1 else 0)
            add(harp,at+j,pluck(note,'harp',1.45 if key<2 else .84),.26 if key<2 else .084)
        if bar in (3,7,11):
            for j,key in enumerate([2,3,4,5]):
                add(harp,at+2.56+j*.17,pluck(chord[key]+12,'harp',.58),.10)
        # Held strings. Independent players and bow changes create motion.
        for k,mid in enumerate((root+12,third,a)):
            if bar in [7,11] and mid==49: mid=55
            for detune in (-.048,.044):
                gain=.046*(.84 if k==2 else 1)
                add(strings,at-.022+k*.043,sustained(mid,'bow',2.46-.026*k,detune=detune),gain,.018)
        add(bass,at,sustained(root,'bow',2.41,attack=.159),.119)
        for j,(start,note,d) in enumerate(theme[bar]):
            length=d*2/3
            vel=(.96 if start in [0,1,2,3] else .84)*rng.uniform(.955,1.025)
            if d<.3: vel*=.8
            # A low recorder passes the phrase to the harp in the middle.
            if bridge:
                add(harp,at+start,pluck(note,'harp',length+.26),.31*vel)
                add(wind,at+start+.007,sustained(note,'flute',length,.88),.12*vel)
            else:
                add(wind,at+start,sustained(note,'flute',length,.88),.292*vel)
            if rise and d>=.4:
                add(strings,at+start,sustained(note-12,'bow',length,attack=.051),.104*vel)
        for start,kind,gain in [(0,'low',.23),(1.5,'rim',.053),(2,'frame',.116),(3.5,'frame',.066)]:
            if bar!=3 or start<2: add(beats,at+start,drum(kind),gain)
        for j in range(4):
            add(shimmer,at+j+.52,drum('seed'),.036 if j%2 else .021)
    master(False,lute,harp,strings,bass,wind,horns,beats,shimmer)


def battle():
    # The same bar lines and harmony keep the menu crossfade in tune. A
    # 135-bpm dotted march cuts against the 90-bpm pulse of the original.
    global rng
    rng=np.random.default_rng(4514)
    lute,harp,strings,bass,wind,horns,beats,shimmer=[np.zeros(SIZE) for _ in range(8)]
    calls=[
        [(0,50,2.1),(2.5,57,.45),(3,62,.9)], [(0,60,1.4),(1.5,55,1.25)],
        [(.5,55,.4),(1,55,.43),(1.5,62,1.52)], [(0,65,.94),(1,64,.43),(1.5,62,1.7)],
        [(0,46,2.75)], [(1,53,.38),(1.5,60,1.55)],
        [(0,55,.55),(1,60,.55),(2,64,1.52)], [(0,61,1.9),(2.5,57,.34),(3,57,.43)],
        [(0,62,.78),(1,62,.41),(1.5,69,2.15)], [(0,67,1.32),(1.5,64,.43),(2,60,.96)],
        [(0,55,.94),(1,62,.88),(2,67,1.7)], [(0,69,.89),(1,64,.46),(1.5,61,1.2),(3,57,.5)]]
    for bar,chord in enumerate(chords):
        at=4*bar
        root,fifth,third=chord[:3]
        lift=bar>=8
        fill=(bar%4)==3
        # Bow changes on the fifth and the root. Each desk has its own
        # onset, bow pressure and intonation, including the answering viol.
        for j,k in enumerate((0,0,1,0,0,1,0,0,2,1,0,1)):
            time=at+j/3
            if fill and j>=10: continue
            accent=j in (0,4,6,10)
            vol=.31 if accent else .175
            add(bass,time,sustained(chord[k],'chop',.195),vol)
            if j%2==0 or lift:
                add(strings,time,sustained(chord[k]+12,'chop',.183,detune=.041),vol*.72)
            if accent:
                add(strings,time+.018,sustained(root+24,'chop',.21,detune=-.051),.099)
        for j,m in enumerate([root,fifth,third]):
            add(strings,at+j*.034,sustained(m+12,'bow',2.39,attack=.105),.079)
        for start,note,d in calls[bar]:
            for detune,delay,gain in [(-.055,.003,.174),(.042,.038,.135),(-12,.02,.119)]:
                add(horns,at+start+delay,sustained(note,'horn',d*.63,.97,detune,.049),gain)
            if lift or note>=60:
                add(strings,at+start+.015,sustained(note+12,'bow',d*.63,attack=.052),.095)
        # Two lines of frame drums and rope-tuned skins. Leave a short
        # gap before the answering stroke, then close each phrase in rolls.
        for j in range(12):
            if fill and j>=9: continue
            if j in (0,4,6,10) or (j==3 and bar%2):
                power=1.02 if j==0 else .69 if j in (4,6) else .54
                for k,kind in enumerate(('boom','low','frame')):
                    add(beats,at+j/3+.023*k,drum(kind,power),power*(1,.53,.35)[k])
            if j in (2,5,8,11) or lift and j%2:
                add(beats,at+j/3,drum('frame'),.34 if j%2==0 else .207)
                add(beats,at+j/3+.042,drum('rim'),.132)
            add(shimmer,at+j/3,drum('seed'),.079 if j%2 else .031)
        if fill:
            for j,kind in enumerate(('low','frame','frame','rim','frame','low')):
                add(beats,at+3+j/6,drum(kind),.22+.052*j)
        if bar%4==0:
            t=span(1.74)
            add(shimmer,at,noise(t,(3400,9300))*np.exp(-t*3.2)*fade(t,.008),.103)
            t=span(.66)
            add(shimmer,at-.99,noise(t,(920,7200))*np.exp((t-.66)*5)*fade(.66-t,.043),.104)
    master(True,lute,harp,strings,bass,wind,horns,beats,shimmer)


def master(battle,lute,harp,strings,bass,wind,horns,beats,shimmer):
    # Each section sits in a different part of the hall. Circular filters
    # eliminate the silent buildup that would otherwise reveal the seam.
    def circular(fn,x): return fn(np.r_[x[-RATE:],x])[RATE:]
    lute=circular(lambda v:body(v,'lute'),lute)
    harp=circular(lambda v:body(v,'harp'),harp)
    strings=circular(lambda v:body(v,'bow'),strings)
    bass=circular(lambda v:filt(v,'lowpass',2000),bass)
    band=add_space(lute+harp,1.64,.204,.11)+add_space(strings+.92*horns,2.3,.29,.144)
    band+=add_space(wind,2.1,.286,.125)+bass
    drums=add_space(beats,1.33,.216,.11)+add_space(shimmer,1.82,.28,.18)
    mix=band+drums
    mix=circular(lambda v:filt(filt(v,'highpass',43),'lowpass',9200),mix)
    # Mild bus saturation with separate RMS targets for action and peace.
    mix=np.tanh(mix/np.sqrt(np.mean(mix**2))*(.171 if battle else .131))
    if np.max(np.abs(mix))>.861: mix*=.861/np.max(np.abs(mix))
    mix+=rng.uniform(-.5,.5,SIZE)/32768
    raw=np.rint(mix*32767).astype('<i2')
    title='battle' if battle else 'peace'
    (OUTPUT/(title+'.pcm')).write_bytes(raw.tobytes())
    print(title,'seconds:',len(raw)/RATE,'peak dB:',round(20*np.log10(abs(mix).max()),2),
          'rms dB:',round(10*np.log10(np.mean(mix**2)),2),
          'seam delta:',round(abs(mix[-1]-mix[0]),4),'delta p99:',round(np.quantile(abs(np.diff(mix)),.99),4),flush=True)

if __name__=='__main__':
    OUTPUT.mkdir(parents=True,exist_ok=True)
    peace()
    battle()
