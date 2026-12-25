"""Itens da JottaV exatamente como no catálogo publicado (nome, centavos, descrição)."""
import hashlib
H=[('Burguer do Xerife',2299,'Pão, carne de 120g, requeijão e farofa de bacon.'),('Duplo Brutão',3799,'Pão, 2 carnes de 120g, requeijão, molho da casa, 2 fatias de bacon.'),('Jotta Básico',1499,'Pão, carne 80g prensada na chapa com cebola, queijo muçarela e molho da casa.'),('Jotta Classic',2599,'Pão, carne 120g, molho barbecue, tomate, alface, bacon e queijo muçarela.'),('Smash Duplo',2499,'Pão, 2 carnes 80g prensadas na chapa, 2 queijos muçarela, cebola caramelizada, alface, tomate e molho da casa.'),('Smash Original',1999,'Pão, carne 75g prensada na chapa, queijo muçarela, cebola caramelizada, alface, tomate e molho da casa.')]
def _c(nome,l,v): return [(f'Combo {nome} {t}',p,f'{q} {l} + batata frita + refrigerante {r}.') for (t,q,r),p in zip((('Casal',2,'1L'),('Família',4,'1L'),('Individual',1,'lata')),v)]
K=_c('do Chef','Jotta Classic',(6399,11599,4199))+_c('Econômico','Smash Original',(4999,8799,3199))+_c('Premium','Duplo Brutão',(8799,15490,5399))+_c('Smash Duplo','Smash Duplo',(6199,11199,3799))
A=[('Batata + Queijo Muçarela Gratinado + Bacon em Cubos',1999,'Batata frita coberta por queijo muçarela gratinado no maçarico e bacon crocante em cubos.'),('Batata Frita',1199,'Batata frita acompanhada de molho da casa.'),('Batata Frita + Queijo Muçarela Gratinado + Bacon + Calabresa',2499,'Batata frita coberta por queijo muçarela gratinado no maçarico, bacon crocante em cubos e calabresa em tirinhas.')]
D=[('Coca-Cola Lata',700,'Refrigerante lata 350ml de Coca-Cola.'),('Guaraná 1L',900,'Refrigerante Guaraná Antarctica de 1 litro.'),('Guaraná Lata',600,'Refrigerante lata 350ml de Guaraná Antarctica.')]
F=[('Batata Frita + Molho + Bacon',1799,'Batata frita, bacon crocante e molho.')]
X=[('Requeijão',400),('Queijo Muçarela',400),('Bacon',400),('Farofa de Bacon',300),('Molho Barbecue',200),('Molho da Casa',200),('Calabresa',500)]
canon='\n'.join(f'{n}|{p}|{d}' for n,p,d in H+K+A+D+F)+'\n'+'\n'.join(f'{n}|{p}' for n,p in X)
if __name__=='__main__': print(hashlib.sha256(canon.encode()).hexdigest(), len(H+K+A+D+F)+len(X))
