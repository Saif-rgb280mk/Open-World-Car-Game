"""Shapes the door mirror shells so the glass sits flush in them. usage: python mirrors.py file.raw..."""
import json,struct,numpy as np,sys,os
def comps(p,f):
    k=np.round(p*4000).astype(int); inv=np.unique(k,axis=0,return_inverse=True)[1].reshape(-1); g=inv[f]; L=np.arange(inv.max()+1)
    for _ in range(800):
        mn=L[g].min(1); M=L.copy(); [np.minimum.at(M,g[:,i],mn) for i in range(3)]; M=M[M]
        if (M==L).all(): break
        L=M
    return L[inv]
def boxes(p,c): return {u:(p[c==u].min(0),p[c==u].max(0)) for u in np.unique(c)}
def run(fn,show=1):
    car=os.path.basename(fn)[:-4]; b=bytearray(open(fn,'rb').read()); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); o=4+n; done=0
    for s in h['secs']:
        W=[]
        for q,(nv,nf) in s['g'].items():
            if q!='glass': W.append([np.hstack([np.frombuffer(b,'<f4',nv*3,o).reshape(-1,3),np.frombuffer(b,'<f4',nv*3,o+nv*12).reshape(-1,3),np.frombuffer(b,'<f4',nv*2,o+nv*24).reshape(-1,2)]).copy(),np.frombuffer(b,'<u4',nf*3,o+nv*32).reshape(-1,3),o,None])
            o+=nv*32+nf*12
        for v,f,oo,_ in W:
            g=np.nonzero((v[:,6].astype(int)==30)&(np.abs(v[:,0])>.4))[0]
            for sg in (1,-1):
                gi=g[v[g,0]*sg>0]
                if not len(gi): continue
                a,e=v[gi,:3].min(0),v[gi,:3].max(0); m=(a+e)/2; hit=0
                for w in W:
                    if w[3] is None: w[3]=comps(w[0][:,:3],w[1])
                    V=w[0]
                    near=np.unique(w[3][(np.abs(V[:,:3]-m)<(.09,.07,.09)).all(1)])
                    for u in near:
                        k=np.nonzero(w[3]==u)[0]; A,B=V[k,:3].min(0),V[k,:3].max(0); d=B-A
                        if not (.07<d[0]<.34 and .05<d[1]<.34 and .04<d[2]<.22 and len(k)>90) or int(V[k[0],6])==30: continue
                        z=np.round(V[k,2],4); R=np.unique(z)[::-1]; bb=[(V[k][z==r,:2].min(0),V[k][z==r,:2].max(0),(z==r).sum()) for r in R]
                        if show>1: print(car,s['n'],sg,'glass',m.round(3),(e-a).round(3),'shell mat',int(V[k[0],6]),len(k),[(round(float(r),3),(y-x).round(3).tolist(),int(c)) for r,(x,y,c) in zip(R,bb)][-7:]); 
                        hit=1; w_=int(np.argmax([(y-x)[0]*(y-x)[1] for x,y,_ in bb])); X0,X1,_=bb[w_]; C=(X0+X1)/2; H=(X1-X0)/2; zw=float(R[w_]); zr=float(m[2])+.002; rear=list(range(w_+1,len(R))); pole=[r for r in rear if (bb[r][1]-bb[r][0]).max()<.01]; rr=[r for r in rear if r not in pole]
                        for j,r in enumerate(rr):
                            i=k[z==R[r]]; c=(bb[r][0]+bb[r][1])/2; h2=(bb[r][1]-bb[r][0])/2; left=len(rr)-1-j; sc=.88 if left==0 else .975 if left==1 else 1.; zz=zr if left==0 else zr+.0004 if left==1 else zw+(zr+.004-zw)*(j+1)/max(1,len(rr)-2)
                            V[i,:2]=C+(V[i,:2]-c)/h2*H*sc; V[i,2]=zz
                        for r in pole: i=k[z==R[r]]; V[i,:2]=C; V[i,2]=zr
                        T=w[1][w[3][w[1][:,0]]==u]; P=V[:,:3]; fn_=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); N=np.zeros((len(V),3)); [np.add.at(N,T[:,q],fn_) for q in range(3)]
                        kk=np.unique(np.round(P[k]*4000).astype(int),axis=0,return_inverse=True)[1].reshape(-1); Q=np.zeros((kk.max()+1,3)); np.add.at(Q,kk,N[k]); N=Q[kk]; V[k,3:6]=N/np.maximum(1e-12,np.linalg.norm(N,axis=1))[:,None]
                        v[gi,:2]=C+(v[gi,:2]-m[:2])*.93; v[gi,2]=m[2]+np.sign(v[gi,2]-m[2])*.0008; done+=1
                if hit!=1: print(car,s['n'],sg,'no shell',m.round(3),(e-a).round(3))
        for v,f,oo,_ in W: nv=len(v); b[oo:oo+nv*12]=v[:,:3].astype('<f4').tobytes(); b[oo+nv*12:oo+nv*24]=v[:,3:6].astype('<f4').tobytes()
    open(fn,'wb').write(b); print(car,done,'mirrors')
if __name__=='__main__':
    for c in sys.argv[1:]: run(c)
