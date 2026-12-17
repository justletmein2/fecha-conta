import numpy as np, soundfile as sf, subprocess, librosa
from scipy.signal import butter, sosfiltfilt
SR=48000; BAR=1.35149
A={n:sf.read(n+'.wav')[0] for n in ['calma','cheia','pressao']}
G0={'calma':-17.2,'cheia':-16.3,'pressao':-13.3}; LU={'calma':-12.8,'cheia':-14.0,'pressao':-14.2}
for n in A: A[n]=A[n]*10**((G0[n]-LU[n])/20)
OFF={'calma':.082,'cheia':.084,'pressao':.107}
def env(x): # envelope de ataques, 1 ms
    m=librosa.to_mono(x.T.astype(np.float32)); return librosa.onset.onset_strength(y=m,sr=SR,hop_length=48,n_fft=1024)
def cut(n,t,d): i=int(round(t*SR)); return A[n][i:i+int(round(d*SR))]
def ajuste(a,ta,b,tb,d): # quanto atrasar b (s) pra batida casar com a
    x=env(cut(a,ta,d)); best=[]
    for ms in range(-90,91):
        y=env(cut(b,tb+ms/1000,d)) if ms%3==0 else None
        if y is None: continue
        k=min(len(x),len(y)); best.append((np.corrcoef(x[:k],y[:k])[0,1],ms))
    return max(best)
# linha do tempo (compassos): trechos (versao, compasso_inicial_na_linha, deslocamento fonte-linha)
# 1) calma 0->46..51 · 2) cheia (-8) 46->88 · 3) cheia (-16) 88->97..101 · 4) pressao (-16) 97->fim
trechos=[('calma',0,0),('cheia',46,-8),('cheia',88,-16),('pressao',97,-16)]
fade=[None,(46,51),(87.94,88.06),(97,101)]
src=[]; # tempo de fonte = OFF + (bar+lag)*BAR + corr ; linha do tempo = OFFcalma + bar*BAR
corr=0; base=0.0
for k,(n,b,l) in enumerate(trechos):
    t=OFF[n]+(b+l)*BAR
    if k:
        pn,pb,pl,pt=src[-1]; d=(fade[k][1]-fade[k][0]) if k!=2 else 4; d=max(d,4)*BAR
        ta=pt+(b-pb)*BAR; c,ms=ajuste(pn,ta,n,t,d); print('junção',k,n,'correlação',round(c,2),'ajuste',ms,'ms'); t+=ms/1000
    src.append((n,b,l,t))
T0=0.0 # linha: compasso 0 cai em OFF calma
FIM=125.2; total=int((OFF['calma']+(FIM+16)*BAR)*SR); mix=np.zeros((total+SR,2))
for k,(n,b,l,t) in enumerate(src):
    a0=0 if k==0 else fade[k][0]; a1=fade[k+1][1] if k+1<len(src) else FIM+16
    L0=0 if k==0 else int((OFF['calma']+a0*BAR)*SR); L1=min(int((OFF['calma']+a1*BAR)*SR),total)
    s0=int(round((t+(a0-b)*BAR)*SR)) if k else 0
    x=A[n][s0:s0+L1-L0]; g=np.ones(len(x))
    if k: m=int((fade[k][1]-fade[k][0])*BAR*SR); g[:m]*=np.sin(np.linspace(0,np.pi/2,m))
    if k+1<len(src): m=int((fade[k+1][1]-fade[k+1][0])*BAR*SR); g[L1-L0-m:L1-L0]*=np.cos(np.linspace(0,np.pi/2,m))
    mix[L0:L0+len(x)]+=x*g[:,None]
# aceleração 1,08x a partir do compasso 100 (faltando ~45 s)
Tj=OFF['calma']+100*BAR; pre=2*BAR; i0=int((Tj-pre)*SR)
sf.write('b_in.wav',mix[i0:],SR,subtype='FLOAT')
subprocess.run(['ffmpeg','-v','error','-y','-i','b_in.wav','-af','rubberband=tempo=1.08:transients=crisp:pitchq=quality','-c:a','pcm_f32le','b_out.wav'],check=True)
bo=sf.read('b_out.wav')[0]; j=int(Tj*SR); q=int(pre/1.08*SR)
# acha a batida do compasso 100 no trecho acelerado
sos=butter(4,[60,6000],'band',fs=SR,output='sos'); w=int(.12*SR)
e1=np.abs(sosfiltfilt(sos,mix[j-w//4:j+w].mean(1))); e2=np.abs(sosfiltfilt(sos,bo[q-w:q+2*w].mean(1)))
sm=lambda e:np.convolve(e,np.ones(240)/240,'same'); c=np.correlate(sm(e2)-sm(e2).mean(),sm(e1)-sm(e1).mean(),'valid'); q2=q-w+int(np.argmax(c))+w//4
print('emenda da aceleração em',round(Tj,2),'s; ajuste',round((q2-q)/SR*1000),'ms'); 
if abs(q2-q)>.04*SR: q2=q
m=int(.012*SR); r=np.linspace(0,1,m)[:,None]
out=np.concatenate([mix[:j-m],mix[j-m:j]*np.cos(r*np.pi/2)+bo[q2-m:q2]*np.sin(r*np.pi/2),bo[q2:]])
nz=np.where(np.abs(out).max(1)>.002)[0][-1]; out=out[:min(nz+int(.3*SR),int(188*SR))]; f=int(1.2*SR); out[-f:]*=np.linspace(1,0,f)[:,None]
sf.write('partida.wav',out,SR,subtype='FLOAT'); print('duração',round(len(out)/SR,2),'pico',round(float(np.abs(out).max()),3))
for a,b in [('calma->cheia',(46,51)),('salto',(88,88)),('cheia->pressao',(97,101))]: print(a,[round(OFF['calma']+x*BAR,1) for x in b])
