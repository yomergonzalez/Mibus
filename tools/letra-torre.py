"""Torre, la letra de Corunauta: dibujada con código, sin partir de ninguna otra. Escribe fonts/torre-*.woff2.
    pip install fonttools brotli shapely && python3 tools/letra-torre.py
Trazos que se abren arriba y abajo, como el faro, y estrecha. El esqueleto (st) admite otras dos ideas que se probaron:
P (anillo y poste del logo, puntas redondas) y R (esquinas cortadas, como el cartel del bus).
kx: ancho; fl: cuánto se abren los trazos; sbk: aire entre letras; ESC: tamaño (es estrecha, así que va algo mayor)."""
import math,sys
from shapely.geometry import Polygon,Point,LineString,MultiPolygon,box
from shapely.ops import unary_union
from shapely import affinity
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
X,C,AS,DS=510,700,740,-205
ESC=2.12
class Fam:
    def __init__(s,st,w,kx=1,fl=.30,e=2.0,oc=1.5,con=None,sbk=1):
        s.kx=kx; s.sbk=sbk; s.fl=fl; s.e=e; s.oc=oc; s.st=st; s.w=w; s.h=w/2; s.H=w*(con or {'P':.90,'F':.80,'R':.90}[st]); s.v=s.H/2; s.ov=9 if st!='R' else 3
        s.sq=s.H/s.w; s.r=st=='P'
        s.G={}; s.build()
    # --- trazo
    def dens(s,p):
        o=[p[0]]
        for a,b in zip(p,p[1:]):
            n=max(1,int(math.dist(a,b)/9)); o+=[(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(1,n+1)]
        return o
    def S(s,p,a='f',b='f',k=1,closed=False):
        p=[(x*s.kx,y) for x,y in p]
        if s.st!='F':
            y=1/s.sq; q=[(x,yy*y) for x,yy in p]; L=LineString(q)
            g=L.buffer(s.h*k,cap_style=1 if s.r else 2,join_style=1,quad_segs=24)
            if s.st=='R':
                for e,t in((0,a),(-1,b)):
                    if t=='n': g=g.union(Point(q[e]).buffer(s.h*k,quad_segs=24))
            return affinity.scale(g,1,s.sq,origin=(0,0))
        p=s.dens(p); L=[0]
        for u,v in zip(p,p[1:]): L.append(L[-1]+math.dist(u,v))
        T=L[-1]; n=len(p); l=[];r=[]
        def m(d,t):
            if t=='f': return s.fl*(1-min(d/210,1))**2.2
            if t=='j': x=min(d/170,1); return -.42*(1-x*x*(3-2*x))
            return 0
        for i,c in enumerate(p):
            if closed: u,v=p[(i-1)%(n-1)],p[(i+1)%(n-1)]
            else: u,v=p[max(i-1,0)],p[min(i+1,n-1)]
            dx,dy=v[0]-u[0],v[1]-u[1]; z=math.hypot(dx,dy) or 1; dx/=z; dy/=z
            e=(m(L[i],a)+m(T-L[i],b)) if not closed else 0
            if e>0: e*=.35+.65*abs(dy)
            w=(s.H+(s.w-s.H)*abs(dy)**1.4)*k*(1+e)/2
            l.append((c[0]-dy*w,c[1]+dx*w)); r.append((c[0]+dy*w,c[1]-dx*w))
        qs=[]
        for i in range(n-1):
            q=Polygon([l[i],l[i+1],r[i+1],r[i]]); qs.append((q if q.is_valid else q.convex_hull).buffer(.05))
        return unary_union(qs)
    def A(s,cx,cy,rx,ry,a0,a1):
        n=max(8,int(abs(a1-a0)/3)); o=[]
        def pt(t):
            c,q=math.cos(t),math.sin(t)
            if s.st=='R':
                R=1/max(abs(c),abs(q),(abs(c)+abs(q))/s.oc); return c*R,q*R
            e=2/(s.e if s.st=='P' else 2.12); return math.copysign(abs(c)**e,c),math.copysign(abs(q)**e,q)
        for i in range(n+1):
            t=math.radians(a0+(a1-a0)*i/n)
            if s.st=='R':
                d=math.radians(11); ps=[pt(t+d*j/6) for j in range(-6,7)]; x=sum(p[0] for p in ps)/13;y=sum(p[1] for p in ps)/13
            else: x,y=pt(t)
            o.append((cx+rx*x,cy+ry*y))
        return o
    def ring(s,cx,cy,rx,ry,k=1): p=s.A(cx,cy,rx,ry,90,450); p[-1]=p[0]; return s.S(p,'n','n',k,True)
    def V(s,x,y0=0,y1=X,a='f',b='f',k=1):   # poste; y0,y1 son bordes
        if s.r: y0+=s.v; y1-=s.v
        return s.S([(x,y1),(x,y0)],b,a,k)
    def Hh(s,x0,x1,y,a='n',b='f',k=1):      # barra; x1 es borde si es libre
        if s.r and b=='f': x1-=s.h
        if s.r and a=='f': x0+=s.h
        return s.S([(x0,y),(x1,y)],a,b,k)
    def D(s,x0,y0,x1,y1,k=1,lo=None,hi=None): # diagonal cortada en horizontal
        lo=min(y0,y1) if lo is None else lo; hi=max(y0,y1) if hi is None else hi
        if s.r:
            f=lambda y:y+s.v if y==lo else y-s.v if y==hi else y
            return s.S([(x0,f(y0)),(x1,f(y1))],'n','n',k)
        ux,uy=x1-x0,y1-y0; t=130/math.hypot(ux,uy)
        return s.S([(x0-ux*t,y0-uy*t),(x1+ux*t,y1+uy*t)],'x','x',k).intersection(box(-900,lo,2500,hi))
    def dot(s,x,y,k=1.22): return Point(x*s.kx,y).buffer(s.h*k,quad_segs=24)
    # --- letras
    def build(s):
        G,A,S,V,Hh,D,ring,h,v,ov=s.G,s.A,s.S,s.V,s.Hh,s.D,s.ring,s.h,s.v,s.ov
        st=s.st; U=lambda *a:unary_union(a)
        def put(ch,g,l='s',r='s'): G[ch]=(g,l,r)
        rx={'P':262,'F':246,'R':228}[st]-h; ry=X/2+ov-v; cy=X/2; xt=X-v+ov; xb=v-ov
        cxr=0
        full=st!='F'
        def bowl(side,k=1):   # cuenco abierto hacia el poste (side=1 derecha)
            if full: return ring(0,cy,rx,ry)
            p=A(0,cy,rx,ry,28,332); p=[(rx,cy+85)]+p+[(rx,cy-85)]
            if side<0: p=[(-x,y) for x,y in p]
            return S(p,'j','j')
        put('o',ring(0,cy,rx,ry),'r','r')
        if st=='F':
            r2=196-h; yt=X+ov-v; b=[(r2,302),(20,302)]+A(0,155,r2+22,155-xb,95,270)+[(60,xb+6),(r2,120)]
            top=S(A(0,yt-150,r2,150,152,0)+[(r2,250)],'f','n'); put('a',U(top,V(r2,0,300,b='n'),S(b,'n','j',.92)),'o','s')
        else: put('a',U(bowl(1),V(rx,0,X)),'r','s')
        put('b',U(bowl(-1),V(-rx,0,AS)),'s','r'); put('d',U(bowl(1),V(rx,0,AS)),'r','s')
        put('p',U(bowl(-1),V(-rx,DS,X)),'s','r'); put('q',U(bowl(1),V(rx,DS,X)),'r','s')
        gy=DS-ov+v; gr=gy+150
        put('g',U(bowl(1),S([(rx,X-(v if s.r else 0)),(rx,gr)]+A(0,gr,rx,150,0,-140),'f','f')),'r','s')
        put('c',S(A(0,cy,rx,ry,46,314)),'r','o')
        put('e',U(S(A(0,cy,rx,ry,0,318),'n','f'),S([(-rx,cy),(rx,cy)],'n','n',.92)),'r','r')
        # arcos de n, h, m, u, r
        nr={'P':210,'F':200,'R':196}[st]-h*.55; na=nr*(1.0 if st!='F' else 1.06)
        def arch(x0,rr,down=True,t='j'):
            c=x0+rr; p=A(c,xt-na,rr,na,180,0)
            if st=='F': p=[(x0,xt-na-70)]+p
            return p+([(x0+2*rr,(v if s.r else 0))] if down else [])
        put('n',U(V(0),S(arch(0,nr),'j' if st=='F' else 'n','f')))
        put('h',U(V(0,0,AS),S(arch(0,nr),'j' if st=='F' else 'n','f')))
        mr=nr*.86; put('m',U(V(0),S(arch(0,mr),'j' if st=='F' else 'n','f'),S(arch(2*mr,mr),'j' if st=='F' else 'n','f')))
        G['u']=(affinity.rotate(G['n'][0],180,origin=(nr,X/2)),'s','s')
        put('r',U(V(0),S(([(0,xt-na-70)] if st=='F' else [])+A(nr*.95,xt-na,nr*.95,na,180,72),'j' if st=='F' else 'n','f')),'s','t')
        put('ı',V(0)); put('i',U(V(0),s.dot(0,X+150))); put('l',V(0,0,AS))
        jh=S([(0,X-(v if s.r else 0)),(0,gr)]+A(-120,gr,120,150,0,-100),'f','f'); put('ȷ',jh,'t','s'); put('j',U(jh,s.dot(0,X+150)),'t','s')
        fr=140; put('f',U(S([(0,v if s.r else 0),(0,AS-v-fr)]+A(fr,AS-v-fr,fr,fr,180,82),'f','f'),Hh(-115-h*.3,170+h*.4,X-v,'f')),'t','t')
        put('t',U(S([(0,X+140-(v if s.r else 0)),(0,xb+fr)]+A(fr,xb+fr,fr,fr,180,285),'f','f'),Hh(-115-h*.3,170+h*.4,X-v,'f')),'t','t')
        put('k',U(V(0,0,AS),D(20,175,300,X,lo=175-60 if False else None,hi=X) if False else D(-60,150,295,X),D(95,X*.60,325,0)).difference(box(-900,-10,-h,AS)) if st!='P' else U(V(0,0,AS),S([(0,190),(285,X-v)]),S([(110,290),(300,v)])),'s','d')
        def ess(H,rx1,rx2,top,k=1):
            m=H*(.53); r1=(H-v+ov-m)/2; r2=(m-xb)/2
            return S(A(0,m+r1,rx1,r1,28,238)+A(0,m-r2,rx2,r2,58,-152),'f','f',k)
        put('s',ess(X,196-h,206-h,1,.96),'o','o')
        put('v',U(D(-205,X,0,0),D(205,X,0,0)),'d','d')
        put('w',U(D(-355,X,-178,0,.95),D(0,X,-178,0,.95),D(0,X,178,0,.95),D(355,X,178,0,.95)),'d','d')
        put('x',U(D(-195,X,195,0),D(195,X,-195,0)),'d','d')
        put('y',U(D(205,X,-85*1.0,X+(DS-X)*1.0) if False else D(205,X,-82,DS),D(-205,X,0,0,lo=0)),'d','d')
        put('z',U(Hh(-190,165,X-v,'f','x'),Hh(-150,200,v,'x','f'),D(172-h*.2,X,-172+h*.2,0)),'o','o')
        G['z']=(G['z'][0],'o','o')
        # mayúsculas
        Rx={'P':352,'F':330,'R':286}[st]-h; Ry=C/2+ov-v; M=C/2; T=C-v
        put('O',ring(0,M,Rx,Ry),'r','r'); put('C',S(A(0,M,Rx,Ry,44,316)),'r','o')
        put('G',U(S(A(0,M,Rx,Ry,44,360 if st!='F' else 352),'f','n'),Hh(30,Rx,M-10,'f','n')) if True else 0,'r','s')
        put('Q',U(ring(0,M,Rx,Ry),D(70,190,Rx+30,-30)),'r','r')
        def lobe(x1,y0,y1,k=1):
            r=(y1-y0)/2; ax=min(r,x1*.62) if st!='P' else r
            return S([(0,y1),(x1-ax,y1)]+A(x1-ax,y0+r,ax,r,90,-90)+[(0,y0)],'n','n',k)
        put('D',U(V(0,0,C),lobe(560-h*2,v,T)),'s','r')
        bm=M+15; put('B',U(V(0,0,C),lobe(400-h*1.2,bm,T),lobe(440-h*1.2,v,bm)),'s','r')
        put('P',U(V(0,0,C),lobe(430-h*1.2,M-50,T)),'s','r')
        put('R',U(V(0,0,C),lobe(430-h*1.2,M-40,T),D(190,M-40+v*.4,405,0)),'s','d')
        put('E',U(V(0,0,C),Hh(0,395,T),Hh(0,360,M+8),Hh(0,400,v)),'s','o'); put('F',U(V(0,0,C),Hh(0,390,T),Hh(0,350,M-5)),'s','t')
        put('L',U(V(0,0,C),Hh(0,385,v)),'s','t'); put('I',V(0,0,C))
        put('H',U(V(0,0,C),V(480-h*.4,0,C),Hh(0,480-h*.4,M+5,'n','n'))); put('T',U(V(0,0,C),Hh(-265,265,T,'f')),'t','t')
        ur=(490-h*.4)/2; put('U',S([(0,C-(v if s.r else 0)),(0,xb+ur)]+A(ur,xb+ur,ur,ur,180,360)+[(2*ur,C-(v if s.r else 0))]))
        put('J',S([(0,C-(v if s.r else 0)),(0,xb+170)]+A(-165,xb+170,165,170,0,-150)),'t','s')
        aa=U(D(-285,0,0,C),D(285,0,0,C)); put('A',U(aa,S([(-190,215),(190,215)],'n','n',.92)),'d','d')
        put('V',U(D(-280,C,0,0),D(280,C,0,0)),'d','d')
        put('W',U(D(-455,C,-232,0,.95),D(0,C,-232,0,.95),D(0,C,232,0,.95),D(455,C,232,0,.95)),'d','d')
        put('X',U(D(-250,C,250,0),D(250,C,-250,0)),'d','d')
        put('Y',U(S([(-265,C-v),(0,M-40)]),S([(265,C-v),(0,M-40)]),V(0,0,M)) if s.r else U(D(-275,C,0,M-70,lo=M-220).intersection(box(-900,0,h,900)),D(275,C,0,M-70,lo=M-220).intersection(box(-h,0,900,900)),V(0,0,M,b='x')),'d','d')
        put('Z',U(Hh(-250,215,T,'f','x'),Hh(-205,262,v,'x','f'),D(222,C,-222,0)),'o','o')
        put('K',U(V(0,0,C),S([(0,250),(390,C-v)]),S([(150,375),(410,v)])) if st=='P' else U(V(0,0,C),D(-60,190,395,C),D(130,C*.60,425,0)).difference(box(-900,-10,-h,C)),'s','d')
        put('M',U(V(0,0,C),V(600,0,C),D(0,C,300,120),D(600,C,300,120)))
        put('N',U(V(0,0,C),V(500,0,C),D(0,C,500,0)))
        put('S',ess(C,248-h,264-h,1),'o','o')
        # cifras, todas del mismo ancho
        dx={'P':262,'F':258,'R':244}[st]-h
        zero=ring(0,M,dx,Ry); put('0',zero,'n','n'); put('\ue000',U(zero,s.dot(0,M,1.0)),'n','n')
        put('1',U(V(35,0,C),D(35,C,-150,C-165,lo=C-240,hi=C) if s.r else S([(35,C-70),(-70,C-150),(-165,C-172)],'n','f',.9)),'n','n')
        r=(C-xb)*.285; tc=C-v+ov-r
        two=A(0,tc,dx-6,r,165,-28); put('2',U(S(two+[(-190,(v if s.r else 60))],'f','n'),Hh(-dx-h*.4,dx+h,v,'n' if s.r else 'x','f')) if s.r else U(S(two+[(-dx+20,70),(-dx-90,-60)],'f','n').intersection(box(-900,0,900,900)),Hh(-dx+30,dx+h,v)),'n','n')
        m3=M+20; r1=(C-v+ov-m3)/2; r2=(m3-xb)/2
        put('3',U(S(A(0,m3+r1,dx-26,r1,150,-90)+[(-70,m3)],'f','n'),S([(-70,m3)]+A(0,m3-r2,dx,r2,90,-148),'n','f')),'n','n')
        put('4',U(V(95,0,C,b='x'),D(80,C,-235,165,lo=165-v if not s.r else None),Hh(-235,dx+h+20,165,'n','f')),'n','n')
        r5=228; c5=xb+r5
        put('5',U(Hh(-150,dx+h*.6,T,'n','f'),S([(-150,T),(-172,340)],'n','n',.95),S([(-172,345)]+A(-5,c5,dx+5,r5,122,-146),'n' if s.r else 'j','f')) if s.r else U(Hh(-150,dx+h*.6,T,'x','f'),S([(-146,C+60),(-172,330)],'x','x',.92).intersection(box(-900,0,900,C)),S([(-168,350)]+A(-5,c5,dx+5,r5,122,-146),'x','f')),'n','n')
        r6=218; c6=xb+r6; six=U(ring(0,c6,dx,r6),S(A(dx*.42,c6,dx*1.42,C-v+ov-c6,72,180),'f','n'))
        put('6',six,'n','n'); put('9',affinity.rotate(six,180,origin=(0,M)),'n','n')
        put('7',U(Hh(-dx-h,dx-10,T,'f','x'),D(dx-8,C,-95,0)),'n','n')
        m8=M+22; a1=(C-v+ov-m8)/2; a2=(m8-xb)/2; put('8',U(ring(0,m8+a1,dx-24,a1,.96),ring(0,m8-a2,dx,a2)),'n','n')
        # signos
        put('\ue001',s.dot(0,X/2,.95),'o','o'); put('\ue002',s.dot(0,M,.95),'n','n')
        dt=s.dot; b=h*1.22
        put('.',dt(0,b),'o','o'); put(':',U(dt(0,b+10),dt(0,X-b+10)),'o','o'); put('·',dt(0,M-60),'o','o')
        cm=U(dt(0,b),S([(b*.42,b*.75),(-b*.5,-100)],'x','x',.85) if not s.r else S([(b*.25,b*.7),(-b*.6,-85)],k=.8)); put(',',cm,'o','o'); put(';',U(cm,dt(0,X-b)),'o','o')
        ex=U(V(0,220,C),dt(0,b)); put('!',ex); put('¡',affinity.rotate(ex,180,origin=(0,X/2)))
        qr=175; qu=U(S(A(0,C-v+ov-qr,qr+5,qr,165,-55)+[(0,300),(0,215+(v if s.r else 0))]),dt(0,b)); put('?',qu,'o','o'); put('¿',affinity.rotate(qu,180,origin=(0,X/2)),'o','o')
        ang=lambda x,d:S([(x+d*70,130),(x-d*70,255),(x+d*70,380)],'f','f',.72) if st!='F' else U(S([(x+d*75,120),(x-d*70,262)],'f','n',.72),S([(x+d*75,390),(x-d*70,248)],'f','n',.72))
        put('«',U(ang(0,1),ang(185,1)),'o','o'); put('»',U(ang(0,-1),ang(185,-1)),'o','o')
        put('-',Hh(-125,125,255,'f'),'o','o'); put('–',Hh(-210,210,255,'f'),'o','o'); put('/',D(-150,-60,150,AS),'d','d')
        put('(',S(A(170,M-20,190,460,128,232),k=.85),'o','o'); put(')',affinity.scale(G['('][0],-1,1,origin=(0,0)),'o','o'); put("'",V(0,470,C),'o','o')
        put('+',U(Hh(-190,190,M-50,'f'),V(0,M-240,M+140)),'o','o'); put('º',ring(0,C-125,100,115,.7),'o','o')
        wv=lambda y,w,a,k:S([(x,y+a*math.sin((x/w)*math.pi)) for x in range(-w,w+1,6)],k=k)
        put('≈',U(wv(170,190,42,.8),wv(330,190,42,.8)),'o','o')
        put('→',U(Hh(-290,270,M-90,'f','n'),S([(80,M+90),(275,M-90)],'f','n'),S([(80,M-270),(275,M-90)],'f','n')),'o','o')
        # tildes
        def comb(base,mark,y): 
            g,l,r=G[base]; bx=g.bounds; c=(bx[0]+bx[2])/2 if base not in 'ı' else 0
            kk=s.kx; s.kx=1
            t={'´':S([(c-(35 if st!='F' else 25),y+(45 if st!='F' else 75)),(c+(75 if st!='F' else 105),y+(175 if st!='F' else 215))],'n' if st=='P' else 'f','f',.84 if st!='F' else .8),'~':affinity.translate(wv(0,135,38,.74),c,y+105),'¨':U(dt(c-115,y+110,1.05),dt(c+115,y+110,1.05))}[mark]; s.kx=kk
            return U(g,t),l,r,(g.bounds[0],g.bounds[2])
        for a,b_,m in [(*x,'´') for x in zip('áéíóúý','aeıouy')]+[('ñ','n','~'),('ü','u','¨'),('ï','ı','¨')]: G[a]=comb(b_,m,X)
        for a,b_,m in [(*x,'´') for x in zip('ÁÉÍÓÚ','AEIOU')]+[('Ñ','N','~'),('Ü','U','¨')]: G[a]=comb(b_,m,C)
        g,l,r=G['c']; G['ç']=(U(g,S([(10,20),(-20,-70),(30,-110),(-40,-170)],k=.6)),l,r); g,l,r=G['C']; G['Ç']=(U(g,S([(10,20),(-20,-70),(30,-110),(-40,-170)],k=.6)),l,r)
        # puntuación que usa la interfaz: … ’ “ ”
        p=G['.'][0]; q=G[','][0]; G['…']=(U(*[affinity.translate(p,x,0) for x in (-210,0,210)]),*G['.'][1:3])
        up=affinity.translate(q,0,C-150); dn=affinity.rotate(up,180); G['’']=(up,*G[','][1:3])
        G['”']=(U(affinity.translate(up,-85,0),affinity.translate(up,85,0)),*G[','][1:3]); G['“']=(U(affinity.translate(dn,-85,0),affinity.translate(dn,85,0)),*G[','][1:3])
    def save(s,name,style,wt,path):
        sb={'s':68,'r':38,'o':32,'t':18,'d':10}; adj=(118-s.w)*.22*(1 if s.w<118 else .7); sb={k:v*s.sbk for k,v in sb.items()}
        gs={'.notdef':TTGlyphPen(None).glyph(),'space':TTGlyphPen(None).glyph()}; cm={32:'space',160:'space'}; mt={'.notdef':(1000,0),'space':(460,0)}
        for ch,t in sorted(s.G.items(),key=lambda z:z[0]>'\ue000'):
            g,l,r=t[:3]; b=g.bounds; bb=t[3] if len(t)>3 else (b[0],b[2])
            if l=='n': W=2*({'P':262,'F':258,'R':244}[s.st])*s.kx+86+max(0,s.w-118)*.5; ox=W/2
            else: ox=sb[l]+adj-bb[0]; W=ox+bb[1]+sb[r]+adj
            if ch in 'o0': s.mid=getattr(s,'mid',{}); s.mid[ch]=ox
            if ch in '\ue001\ue002': ox=s.mid['o' if ch=='\ue001' else '0']; W=0
            n='uni%04X'%ord(ch); pen=TTGlyphPen(None); g=g.buffer(7).buffer(-8.5).buffer(1.5).simplify(.3) # cierra las rendijas donde se juntan dos trazos
            for p in (g.geoms if isinstance(g,MultiPolygon) else [g]):
                if p.area<80: continue
                for c,ho in [(p.exterior,False)]+[(i,True) for i in p.interiors]:
                    if Polygon(c).area<1200 and ho: continue
                    q=list(c.coords)[:-1]
                    if c.is_ccw!=ho: q=q[::-1]
                    q=[(round((x+ox)*ESC),round(y*ESC)) for x,y in q]; pen.moveTo(q[0]); [pen.lineTo(z) for z in q[1:]]; pen.closePath()
            gs[n]=pen.glyph(); cm[ord(ch)]=n; mt[n]=(round(W*ESC),0)
        fb=FontBuilder(2000,isTTF=True); fb.setupGlyphOrder(list(gs)); fb.setupCharacterMap(cm); fb.setupGlyf(gs)
        fb.setupHorizontalMetrics({n:(mt[n][0],getattr(gs[n],'xMin',0) or 0) for n in gs}); fb.setupHorizontalHeader(ascent=1900,descent=-500)
        fb.setupNameTable(dict(familyName=name,styleName=style)); fb.setupOS2(sTypoAscender=1900,sTypoDescender=-500,usWinAscent=1900,usWinDescent=500,sCapHeight=round(C*ESC),sxHeight=round(X*ESC),usWeightClass=wt); fb.setupPost()
        u=lambda t:'['+' '.join('uni%04X'%ord(c) for c in t if c in s.G)+']'
        lo='oacdeqgóáéç'
        fb.addOpenTypeFeatures(f"feature kern {{ pos {u('TVWY')} {u(lo)} -90; pos {u('TVWYPF')} {u('.,')} -150; pos {u('rvwy')} {u('.,')} -90; pos {u('LRA')} {u('TVWY')} -100; pos {u('AÁ')} {u('vwy')} -40; pos {u('AÁ')} {u('TVWY')} -100; pos {u('TVWY')} {u('AÁ')} -100; pos {u('r')} {u(lo)} -24; }} kern;")
        fb.font.flavor='woff2'; fb.save(path)
if __name__=='__main__':
    for sty,wt,w in (('Regular',400,98),('Bold',700,142)): Fam('F',w,kx=.82,fl=.5,sbk=.62).save('Corunauta Torre',sty,wt,f'fonts/torre-{sty.lower()}.woff2')
