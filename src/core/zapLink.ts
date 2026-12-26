/**
 * Link que abre o WhatsApp com a mensagem pronta.
 * Não usar wa.me com texto: no redirecionamento ele troca os emojis por "�".
 * Sem número, o WhatsApp pede para escolher o contato. O número vem pronto (com o 55).
 */
export function linkZapTexto(numero: string | undefined, texto: string): string {
  const n = (numero ?? '').replace(/\D/g, '');
  return `https://api.whatsapp.com/send?${n ? `phone=${n}&` : ''}text=${encodeURIComponent(texto)}`;
}
