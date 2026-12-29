/** Lê o texto de uma foto (cardápio, nota) no próprio aparelho (nada sai do navegador). A biblioteca só baixa quando precisa. */
export async function textoDaFoto(file: File, progresso: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const w = await createWorker('por', 1, { logger: (m: { status: string; progress: number }) => m.status === 'recognizing text' && progresso(m.progress) });
  try {
    const r = await w.recognize(file);
    return r.data.text;
  } finally {
    await w.terminate();
  }
}
