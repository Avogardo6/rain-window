"""Prepare stereo ambience at matched levels. Run on macOS with numpy."""
import subprocess, tempfile, wave, sys
from pathlib import Path
import numpy as np
HERE=Path(__file__).resolve().parent
hz=48000

def read(key):
    with wave.open(str(HERE/'原声'/f'{key}.wav'),'rb') as w:
        assert (w.getnchannels(),w.getframerate(),w.getsampwidth())==(2,hz,2)
        return np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2)/32768

def soften(raw,db):
    # Linked gain for both channels. Attenuate individual transients with short ramps.
    step=hz//200
    p=np.max(np.abs(raw.reshape(-1,step,2)),axis=(1,2))
    limit=10**(db/20)
    levels=np.minimum(1,limit/np.maximum(p,1e-8))
    for i in np.where(levels<1)[0]:
        for delta in range(-4,11):
            j=i+delta
            if j<0 or j>=len(p): continue
            amount=np.clip((abs(delta)-1)/(3 if delta<0 else 9),0,1)
            levels[j]=min(levels[j],1-(1-limit/p[i])*(1-amount))
    return raw*np.interp(np.arange(len(raw)),np.arange(len(levels))*step+step/2,levels)[:,None]

def tone(raw,low,high):
    # Remove microphone rumble and soften the high shelf. The player trims both ends.
    f=np.fft.rfftfreq(len(raw),1/hz)
    gain=(f**2/(f**2+low**2))*(1-.43*f**2/(f**2+high**2))
    return np.fft.irfft(np.fft.rfft(raw,axis=0)*gain[:,None],n=len(raw),axis=0)

# The two fires have different perspectives. Keep the cabin close and warm
# and give the outdoor fire its own, slightly drier, recording.
def ambience(key):
    raw=read('embers' if key=='hearth' else key)
    if key=='rain': return soften(tone(raw,56,3900),-31)
    if key=='room':
        embers=read('embers')[:len(raw)]
        return tone(raw,46,5200)+soften(tone(embers,130,4700),-36)*10**(-9/20)
    if key=='breeze': return soften(tone(raw,145,4700),-38)
    if key=='lapping': return soften(tone(raw,62,6100),-47)
    if key=='winter': return soften(tone(raw,82,5400),-52)
    if key=='firewood': return soften(tone(raw,85,3400),-43)
    if key=='hearth':
        wood=soften(tone(raw,92,2650),-43)
        return wood+.16*np.roll(wood[:,::-1],int(.034*hz),axis=0)+.1*np.roll(wood,int(.061*hz),axis=0)
    if key=='meadow':
        chirps=soften(tone(raw,360,2900),-45)
        return chirps+tone(read('crickets'),270,4600)*1.25
    if key=='brook': return soften(tone(raw,115,3800),-31)
    if key=='trees':
        # A near call over a quiet, diffuse forest bed. No abrupt bird call at the wrap.
        birds=soften(tone(read('bushwarbler'),330,4200),-33)
        bed=tone(raw,225,4100)
        return birds+.82*np.concatenate((bed,bed[-1:-1-(len(birds)-len(bed)):-1]))
    if key=='gulls':
        # Limit the very distant bird recording to its vocal band and keep
        # the original wide coastal perspective behind the few clear calls.
        calls=read('kittiwake')
        f=np.fft.rfftfreq(len(calls),1/hz)
        band=(1/(1+(f/3950)**8))*(1-1/(1+(f/640)**6))
        calls=np.fft.irfft(np.fft.rfft(calls,axis=0)*band[:,None],n=len(calls),axis=0)
        t=np.arange(len(calls))/hz
        envelope=sum(np.exp(-((t-center)/1.37)**4) for center in [3.7,13.9,27.7,39.5])
        breeze=tone(tone(raw,580,4500),440,5900)
        return soften(breeze*.44+calls*envelope[:,None]*1.65,-57)
    if key=='waterfowl': return soften(tone(raw,365,3100),-53)
    if key=='grazing': return soften(tone(raw,130,3350),-39)
    # Only the bell's middle register and the frogs' calls should carry.
    # Use a higher cutoff for the dunes to leave the glacial wind much deeper.
    if key=='icefloes': return soften(tone(raw,82,3200),-49)
    if key=='arctic': return soften(tone(tone(raw,65,1100),42,1750),-53)
    if key=='sandwind': return soften(tone(raw,205,4150),-41)
    if key=='caravan': return soften(tone(tone(raw,455,3700),210,5150),-59)
    if key=='treefrogs':
        f=np.fft.rfftfreq(len(raw),1/hz)
        band=(1/(1+(f/1550)**6))*(1-1/(1+(f/360)**8))
        calls=np.fft.irfft(np.fft.rfft(raw,axis=0)*band[:,None],n=len(raw),axis=0)
        return soften(calls,-55)
    if key=='canopy': return soften(tone(tone(raw,190,3850),115,4800),-40)
    if key=='humpback':
        calls=soften(tone(raw,90,1700),-15)
        # Soft, widely spaced reflections of each underwater vocalisation.
        return calls+.12*np.roll(calls,int(.18*hz),axis=0)+.065*np.roll(calls,int(.32*hz),axis=0)
    if key=='bubbles': return soften(tone(raw,72,3800),-38)
    return raw

levels={'rain':22,'room':35,'trees':17,'sea':18,'breeze':30,'lapping':39,
        'brook':21,'gulls':47,'grazing':29,'waterfowl':38,
        'winter':44,'hearth':34,'meadow':34,'firewood':34,
        'icefloes':38,'arctic':43,'sandwind':31,'caravan':49,
        'treefrogs':40,'canopy':28,'humpback':-5,'bubbles':27}

with tempfile.TemporaryDirectory() as tmp:
    for key,db in levels.items():
        if len(sys.argv)>1 and key not in sys.argv[1:]: continue
        raw=ambience(key)
        raw*=10**(db/20)
        peak=np.max(np.abs(raw))
        print(key, 'peak',round(20*np.log10(peak),1),'rms',round(10*np.log10((raw**2).mean()),1))
        assert peak<.8
        path=str(Path(tmp)/f'{key}.wav')
        with wave.open(path,'wb') as w:
            w.setparams((2,2,hz,0,'NONE','not compressed'))
            w.writeframes(np.rint(raw*32767).astype('<i2').tobytes())
        subprocess.run(['afconvert','-f','m4af','-d','aac','-b','160000','-q','127',path,str(HERE.parent/'media'/f'{key}.m4a')],check=True)
