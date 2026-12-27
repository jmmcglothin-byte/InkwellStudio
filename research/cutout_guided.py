from cutout_difference import *
def rough(M,rng,n=28,j=.018):   # an outline about as loose as one given by eye: few points, each off by about 2% of the width
    H,W=M.shape;m=np.zeros((H,W),'u1');cs,_=cv2.findContours(M.astype('u1'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    for c in cs:
        if cv2.contourArea(c)<.002*H*W: continue
        c=c[:,0];i=np.linspace(0,len(c)-1,n,endpoint=False).astype(int);cv2.fillPoly(m,[(c[i]+rng.normal(0,j*W,(n,2))).astype('i4')],1)
    return m
def guided(F,B,P):
    H,W=F.shape[:2];B=cv2.resize(B,(W,H),interpolation=cv2.INTER_AREA) if B.shape[:2]!=(H,W) else B;d=diffmap(F,B);u=W/941
    out=cv2.dilate(P,K(int(75*u)));inn=cv2.erode(np.pad(P,1,mode='edge'),K(int(55*u)))[1:-1,1:-1];band=out>0
    k=((d>11)&band).astype('u1');k=cv2.morphologyEx(k,cv2.MORPH_OPEN,K(int(3*u)));k=np.maximum(k,inn);k=cv2.morphologyEx(np.pad(k,40,mode='edge'),cv2.MORPH_CLOSE,K(int(13*u)))[40:-40,40:-40];k=fill(k)
    # colors just outside the outline, and colors inside it, decide the strip in between. Unchanged pixels can't belong to the object.
    g=np.full((H,W),cv2.GC_BGD,'u1');g[band]=cv2.GC_PR_BGD;g[(k>0)&(d>16)]=cv2.GC_PR_FGD;g[band&(d<6)&(inn==0)]=cv2.GC_BGD;g[inn>0]=cv2.GC_FGD
    s=2 if W>1200 else 1;f=cv2.resize(F,(W//s,H//s),interpolation=cv2.INTER_AREA);gs=cv2.resize(g,(W//s,H//s),interpolation=cv2.INTER_NEAREST);cv2.grabCut(f,gs,None,np.zeros((1,65)),np.zeros((1,65)),5,cv2.GC_INIT_WITH_MASK);o=((gs==1)|(gs==3)).astype('u1');o=cv2.resize(o,(W,H),interpolation=cv2.INTER_NEAREST)
    o=cv2.morphologyEx(cv2.morphologyEx(o,cv2.MORPH_CLOSE,K(int(7*u))),cv2.MORPH_OPEN,K(3));o=fill(o);n,l,st,_=cv2.connectedComponentsWithStats(o);big=st[1:,4].max();return np.isin(l,[i for i in range(1,n) if st[i,4]>.05*big]).astype('u1')*255
def both(F,B,P):
    H,W=F.shape[:2];u=W/941;B=cv2.resize(B,(W,H),interpolation=cv2.INTER_AREA) if B.shape[:2]!=(H,W) else B;d=diffmap(F,B)
    near=cv2.dilate(P,K(int(62*u)))>0;inn=cv2.erode(np.pad(P,1,mode='edge'),K(int(50*u)))[1:-1,1:-1]>0
    k=((d>9)&near);k=cv2.morphologyEx(k.astype('u1'),cv2.MORPH_OPEN,K(int(3*u)));k=np.maximum(k,inn);k=cv2.morphologyEx(np.pad(k,40,mode='edge'),cv2.MORPH_CLOSE,K(int(15*u)))[40:-40,40:-40];k=fill(k)
    # A shadow, reflection or glow beside the object: the changed area runs right up to the limit of the outline instead of stopping at an edge.
    lim=near&(cv2.erode(np.pad(near.astype('u1'),1,mode='edge'),K(int(9*u)))[1:-1,1:-1]==0);leak=cv2.dilate(((k>0)&lim).astype('u1'),K(int(60*u)))>0
    g=np.where(k>0,cv2.GC_FGD,cv2.GC_BGD).astype('u1');strip=near&~inn;g[strip&(k>0)]=cv2.GC_PR_FGD;g[strip&(k==0)&(d>5)]=cv2.GC_PR_BGD;z=leak&strip&(k>0)&(P==0);g[z]=cv2.GC_PR_BGD
    cv2.grabCut(F.copy(),g,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK);gc=((g==1)|(g==3))
    # Where nothing leaks, the difference between the pictures is the better guide. Where it leaks, the colors are.
    o=np.where(leak,gc,k>0).astype('u1');o=cv2.morphologyEx(cv2.morphologyEx(np.pad(o,20,mode='edge'),cv2.MORPH_CLOSE,K(int(7*u))),cv2.MORPH_OPEN,K(int(5*u)))[20:-20,20:-20];o=fill(o);n,l,st,_=cv2.connectedComponentsWithStats(o);big=st[1:,4].max();return np.isin(l,[i for i in range(1,n) if st[i,4]>.03*big]).astype('u1')*255
