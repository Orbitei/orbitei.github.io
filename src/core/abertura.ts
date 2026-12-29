/** "Pão, 2 carnes de 120g, requeijão e bacon." -> ["Pão", "2 carnes de 120g", "Requeijão", "Bacon"]. Igual ao do catálogo (partesIngredientes). */
export function ingredientesDe(t: string | undefined): string[] {
  return (t ?? '')
    .trim()
    .replace(/[.;]\s*$/, '')
    .split(/\s*[,;]\s*|\s+e\s+(?=[^,]+$)|\s*\+\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => x.charAt(0).toUpperCase() + x.slice(1))
    .slice(0, 20);
}
