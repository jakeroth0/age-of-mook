"""Bake the shared 21-second combat bank. NumPy, SciPy and the game's own
invented unit voices are the only inputs. Run after changing voices.pcm.
"""
from pathlib import Path
import numpy as np
from scipy import signal

root=Path(__file__).resolve().parents[2]/'public'/'audio'
rate=22050
rng=np.random.default_rng(73602)
voices=np.fromfile(root/'voices.pcm',dtype='<i2').reshape(48,rate)/32768
tau=2*np.pi

def clock(d):
    return np.arange(round(rate*d))/rate

def band(y,a,b):
    return signal.sosfilt(signal.butter(2,(a,b),btype='bandpass',fs=rate,output='sos'),y)

def air(t,lo,hi):
    v=band(rng.standard_normal(t.size),lo,hi)
    return v/np.std(v)

def strike(y,start,wave,level):
    i=round(start*rate)
    n=min(len(wave),y.size-i)
    if n>0:
        y[i:i+n]+=wave[:n]*level

def resonance(freq,modes,duration,decay):
    t=clock(duration)
    return sum(g*np.sin(tau*freq*k*t+rng.uniform(-.9,.9))*np.exp(-t*(k**.25)/decay)
               for k,g in modes if k*freq<rate*.43)*np.minimum(1,t*900)

def steel(y,at,gain):
    t=clock(.31)
    f=rng.uniform(715,1100)
    strike(y,at,resonance(f,[(1,.35),(1.57,.51),(2.71,.8),(3.92,.47),(5.73,.25),(6.2,.2)],.71,.168),gain)
    strike(y,at,air(t,1800,8100)*np.exp(-t*64),gain*1.33)
    strike(y,at,air(t,165,780)*np.exp(-t*23),gain*.75)

def wood(y,at,f,gain):
    t=clock(.28)
    strike(y,at,resonance(f,[(1,.94),(1.43,.58),(2.09,.73),(4.2,.28),(7.6,.18)],.39,.07),gain)
    strike(y,at,air(t,670,3600)*np.exp(-t*102),gain*.88)
    strike(y,at,air(t,95,395)*np.exp(-t*20),gain*.43)

def clash(y,n):
    t=clock(.18)
    strike(y,0,air(t,790,3620)*np.sin(np.pi*t/.18)**2,.143)
    hit=.05+n*.023
    steel(y,hit, .98 if n!=1 else .49)
    wood(y,hit+.012,137+n*23,.94 if n!=1 else 1.78)
    steel(y,hit+.18+rng.uniform(0,.16),.49)
    if n!=1:
        wood(y,hit+.39,196,.48)

def bow(y,n):
    # Three fletchings pass the camera at different speeds before striking oak.
    t=clock(.36)
    strike(y,0,resonance(307,[(1,.78),(1.12,.57),(1.98,.31),(3.4,.13)],.19,.044),.73)
    for i in range(n+2):
        start=.033+i*rng.uniform(.038,.062)
        env=np.exp(-((t-.135)/.087)**2)*np.minimum(1,t*95)
        f=rng.uniform(1250,1730)
        hiss=air(t,880,5680)*.32+np.sin(tau*f*t*(1.14-.63*t))*.15
        strike(y,start,hiss*env,.81-.09*i)
        wood(y,start+.27,rng.uniform(189,323),.68-.1*i)

def powder(y,n):
    t=clock(.86)
    crack=air(t,700,7300)*np.exp(-56*t)+air(t,135,710)*np.exp(-10*t)*.63
    strike(y,.01,crack,1)
    for j in range(n+1):
        strike(y,.078+j*.106,crack,.5-.14*j)

def siege(y,n):
    t=clock(.83)
    wood(y,0,124,.56)
    strike(y,.026,air(t,57,378)*np.exp(-t*5)+air(t,1600,5800)*np.exp(-t*19)*.55,.88)
    strike(y,.033,np.sin(tau*(65*t+.71*(1-np.exp(-t/.018))))*np.exp(-t*5.1),1.21)
    for _ in range(13):
        a=rng.uniform(.19,.68)
        wood(y,a,rng.uniform(220,630),.39*(.84-a))

def hooves(y,n):
    # Short, long, short stride, with harness rings and another mount behind.
    for i in range(2):
        for j,at in enumerate((0,.086,.221,.384,.465,.599)):
            start=at*(1-.06*n)+.101*i+rng.uniform(0,.012)
            wood(y,start,rng.uniform(97,169),(.53 if i else 1)*(.62 if j%3==1 else 1))
            wood(y,start+.005,rng.uniform(345,467),.29 if not i else .12)
    steel(y,.11,.157)
    steel(y,.514,.091)

def company(y,n):
    # Real in-game utterances shuffled in depth. The captain is closer,
    # the company answers in different pitches from the back of the line.
    attack=[16,17,22,23,28,29,34,35]
    for i in range(41):
        source=voices[[17,28,34][n] if i==0 else rng.choice(attack)]
        speed=rng.uniform(.93,1.39)
        sound=np.interp(np.arange(0,rate,speed),np.arange(rate),source)
        delay=0 if i==0 else rng.uniform(.103,1.038)
        strike(y,delay,band(sound,136,4750-i*59),1.36 if i==0 else rng.uniform(.27,.68))
    y[:]=np.tanh(y*1.96)

def bake(fn,n):
    y=np.zeros(rate*(2 if fn==company else 1))
    fn(y,n)
    y=band(y,49,9340)
    t=clock(.56)
    hall=air(t,230,5160)*np.exp(-14*t)*np.minimum(1,t*24)
    hall*=.185/np.linalg.norm(hall)
    hall[round(rate*.021)]+=.15
    hall[round(rate*.047)]-=.084
    y+=signal.fftconvolve(y,hall)[:len(y)]
    y*=min(.93/np.max(abs(y)),.17/np.sqrt(np.mean(y*y)))
    y=np.tanh(y*1.16)*.86
    y[:45]*=np.linspace(0,1,45)
    y[-1590:]*=np.linspace(1,0,1590)**2
    return np.rint(y*32767).astype('<i2')

if __name__=='__main__':
    bank=np.concatenate([bake(fn,n) for fn in (clash,bow,powder,siege,hooves,company) for n in range(3)])
    assert len(bank)==21*rate
    (root/'war.pcm').write_bytes(bank.tobytes())
