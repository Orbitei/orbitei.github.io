/** Lembretes da administração em três camadas (quadro estilo kanban). Puro, para testar. */
import { newId } from './normalize';

export type Nivel = 'prioridade' | 'moderado' | 'relevante';
export const NIVEIS: { id: Nivel; nome: string; texto: string }[] = [
  { id: 'prioridade', nome: 'Prioridade', texto: 'Fazer primeiro' },
  { id: 'moderado', nome: 'Moderado', texto: 'Logo depois' },
  { id: 'relevante', nome: 'Relevante', texto: 'Importante, sem pressa' },
];

export interface Lembrete {
  id: string;
  texto: string;
  nivel: Nivel;
  /** ISO de quando foi feito; sem isto, está aberto */
  feito?: string;
  criado: string;
}

const NIVEL_OK = new Set<string>(NIVEIS.map((n) => n.id));

export function lembretesDe(raw: unknown): Lembrete[] {
  const lista = raw && typeof raw === 'object' && Array.isArray((raw as { itens?: unknown }).itens) ? (raw as { itens: unknown[] }).itens : [];
  return lista.flatMap((x) => {
    if (!x || typeof x !== 'object') return [];
    const o = x as Record<string, unknown>;
    const texto = typeof o.texto === 'string' ? o.texto.trim().slice(0, 300) : '';
    if (!texto) return [];
    const l: Lembrete = { id: typeof o.id === 'string' && o.id ? o.id : newId(), texto, nivel: NIVEL_OK.has(String(o.nivel)) ? (o.nivel as Nivel) : 'relevante', criado: typeof o.criado === 'string' ? o.criado : '' };
    if (typeof o.feito === 'string' && o.feito) l.feito = o.feito;
    return [l];
  });
}

export function novoLembrete(texto: string, nivel: Nivel): Lembrete {
  return { id: newId(), texto: texto.trim().slice(0, 300), nivel, criado: new Date().toISOString() };
}

/** Move um lembrete para a camada `nivel`, na posição `antesDe` (id) ou no fim. A ordem do quadro é a ordem da lista. */
export function mover(lista: Lembrete[], id: string, nivel: Nivel, antesDe?: string | null): Lembrete[] {
  const item = lista.find((l) => l.id === id);
  if (!item || id === antesDe) return lista;
  const resto = lista.filter((l) => l.id !== id);
  const movido = { ...item, nivel };
  const i = antesDe ? resto.findIndex((l) => l.id === antesDe) : -1;
  if (i >= 0) return [...resto.slice(0, i), movido, ...resto.slice(i)];
  // no fim da camada: depois do último daquela camada
  let fim = -1;
  resto.forEach((l, k) => {
    if (l.nivel === nivel && !l.feito) fim = k;
  });
  return fim >= 0 ? [...resto.slice(0, fim + 1), movido, ...resto.slice(fim + 1)] : [...resto, movido];
}

/** Camada vizinha (para as setas, no celular e no teclado). */
export function vizinho(n: Nivel, passo: -1 | 1): Nivel | null {
  const i = NIVEIS.findIndex((x) => x.id === n) + passo;
  return NIVEIS[i]?.id ?? null;
}

/** O que ficou combinado nas conversas, para o quadro não começar vazio. */
export const LEMBRETES_INICIAIS: [string, Nivel][] = [
  ['Testar tudo com a Temperei e a JottaV (cardápio por foto, nota de compra, campanhas)', 'prioridade'],
  ['Colocar Temperei como Empório e JottaV como Hamburgueria (Lojas → Ramo e funções)', 'prioridade'],
  ['Fazer o backup da JottaV antes de limpar o computador e o Gmail', 'prioridade'],
  ['Passar o WhatsApp e o e-mail do Orbitei (botão do site e cobranças)', 'moderado'],
  ['Criar a organização "orbitei" no GitHub (link orbitei.github.io)', 'moderado'],
  ['Registrar o domínio orbitei.com.br no Registro.br (R$ 40/ano)', 'moderado'],
  ['Aprovar os preços dos planos (Básico 49, Médio 89, Completo 149)', 'moderado'],
  ['Perguntar ao contador: imposto da Ominis e nota de serviço das mensalidades', 'moderado'],
  ['Com 15 a 20 lojas: abrir conta no Asaas para cobrança automática', 'relevante'],
  ['Com 25 a 30 lojas: ativar o Blaze do Firebase com alerta de orçamento', 'relevante'],
  ['Pesquisar preço de emissor de NFC-e (nota fiscal) para pacote extra', 'relevante'],
  ['Integração com iFood (conta de desenvolvedor com o CNPJ da Ominis)', 'relevante'],
  ['Espaço kids no cardápio', 'relevante'],
  ['Impressão automática do pedido e mesa com QR', 'relevante'],
];

export function lembretesIniciais(): Lembrete[] {
  return LEMBRETES_INICIAIS.map(([t, n]) => novoLembrete(t, n));
}
