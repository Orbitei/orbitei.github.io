/** 1 produto, 2 produtos: a palavra certa para a quantidade. */
export const plural = (n: number, um: string, varios: string): string => (n === 1 ? um : varios);
