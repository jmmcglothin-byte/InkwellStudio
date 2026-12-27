import cv2,numpy as np
K=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n|1,n|1));G=lambda a,s:cv2.GaussianBlur(a,(0,0),s)
def fill(k):  # everything not reachable from the border is inside
    h,w=k.shape;p=np.zeros((h+2,w+2),'u1');p[1:-1,1:-1]=(k==0);m=np.zeros((h+4,w+4),'u1');p[0]=p[-1]=1;p[:,0]=p[:,-1]=1;q=p.copy();cv2.floodFill(q,m,(0,0),2);return ((q[1:-1,1:-1]!=2)).astype('u1')
def diffmap(F,B):
    f,b=F.astype('f4'),B.astype('f4');d0=np.abs(G(f,3)-G(b,3)).max(2);ok=(d0<np.percentile(d0,45)+6).astype('f4')
    H,W=ok.shape;q=(W//8,H//8);w8=cv2.resize(ok,q,interpolation=cv2.INTER_AREA);dr=cv2.resize((f-b)*ok[...,None],q,interpolation=cv2.INTER_AREA);s=W/8/9;dr=G(dr,s)/(G(w8,s)[...,None]+.03);b=b+cv2.resize(dr,(W,H))   # slow tone drift between the two pictures
    a,b=G(f,1.),G(b,1.);d=np.full((H,W),1e9,'f4')
    for y in range(-3,4):
        for x in range(-3,4):
            if x*x+y*y<=10: d=np.minimum(d,np.abs(a-np.roll(b,(y,x),(0,1))).max(2))
    return d
def cut(F,B):
    H,W=F.shape[:2];B=cv2.resize(B,(W,H),interpolation=cv2.INTER_AREA) if B.shape[:2]!=(H,W) else B;d=diffmap(F,B);u=W/941
    bgn=d[d<np.percentile(d,60)];lo=max(9.,np.median(bgn)+5*np.median(np.abs(bgn-np.median(bgn)))*1.48);lo=min(lo,20);hi=lo*2.2
    weak=(d>lo).astype('u1');weak=cv2.morphologyEx(weak,cv2.MORPH_OPEN,K(int(3*u)));n,l,st,_=cv2.connectedComponentsWithStats(weak);s=np.bincount(l[d>hi],minlength=n);keep=(s>.12*st[:,4])&(st[:,4]>60*u*u);keep[0]=False;k=keep[l].astype('u1')
    k=cv2.morphologyEx(np.pad(k,40),cv2.MORPH_CLOSE,K(int(17*u)))[40:-40,40:-40];k=fill(k)
    # sides that touch the edge of the picture count as closed when the object runs along them
    P=np.pad(k,1);
    for side in range(4):
        e=[P[1,1:-1],P[-2,1:-1],P[1:-1,1],P[1:-1,-2]][side];i=np.flatnonzero(e)
        if len(i)>8*u:
            gaps=np.split(i,np.flatnonzero(np.diff(i)>W*.45)+1);t=[P[0,1:-1],P[-1,1:-1],P[1:-1,0],P[1:-1,-1]][side]
            for g in gaps: t[g[0]:g[-1]+1]=1
    k=np.maximum(k,fill(P)[1:-1,1:-1]);k=cv2.morphologyEx(k,cv2.MORPH_OPEN,K(int(9*u)));n,l,st,_=cv2.connectedComponentsWithStats(k);big=max(st[1:,4].max() if n>1 else 1,1);k=np.isin(l,[i for i in range(1,n) if st[i,4]>max(.06*big,.0015*H*W)]).astype('u1')
    # put the line on the drawn edge
    g=np.full((H,W),cv2.GC_BGD,'u1');r=int(13*u);g[cv2.dilate(k,K(r))>0]=cv2.GC_PR_BGD;g[k>0]=cv2.GC_PR_FGD;g[cv2.erode(np.pad(k,1,mode='edge'),K(2*r))[1:-1,1:-1]>0]=cv2.GC_FGD
    if k.any(): cv2.grabCut(F.copy(),g,None,np.zeros((1,65)),np.zeros((1,65)),3,cv2.GC_INIT_WITH_MASK);o=((g==1)|(g==3)).astype('u1');o=fill(cv2.morphologyEx(cv2.morphologyEx(o,cv2.MORPH_CLOSE,K(5)),cv2.MORPH_OPEN,K(3)))
    else: o=k
    return k*255,o*255,d,(lo,hi)
