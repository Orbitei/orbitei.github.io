from catalogo import H,K,A,D,F,X
br=lambda c:f'{c//100},{c%100:02d}'
_h={n:(n,d,br(p)) for n,p,d in H}
B=[_h[n] for n in('Burguer do Xerife','Duplo Brutão','Jotta Classic','Smash Duplo','Smash Original','Jotta Básico')]
_k={n:p for n,p,d in K}; _l={n:d for n,p,d in K}
C=[(n[0].upper()+n[1:],_l[f'Combo {n} Individual'].split(' + ')[0][2:],*(br(_k[f'Combo {n} {t}']) for t in('Individual','Casal','Família'))) for n in('Econômico','Smash Duplo','do Chef','Premium')]
_b=sorted([(n,p) for n,p,d in A+F],key=lambda x:x[1]); BT=[(n,'',br(p)) for n,p in _b]; BT2=[(n,br(p)) for n,p in _b]
AD=[(n,br(p)) for n,p in X]; BE=[(n,br(p)) for n,p,d in(D[0],D[2],D[1])]
_t=lambda q:'<th style="text-align:left">Combo</th>'+''.join(f'<th>{n}<small>{l}{q}{r}</small></th>' for n,l,r in(('Individual','1 lanche','+ lata'),('Casal','2 lanches','+ 1L'),('Família','4 lanches','+ 1L')))
TH,TH2=_t(' '),_t('<br>')
g=lambda a:' class="gd"' if len(a)>30 else ''
