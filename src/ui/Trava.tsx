import type { ReactNode } from 'react';
import { Notice } from './ui';

/** Parte da tela que só o dono muda: aparece, mas travada, com o motivo escrito. */
export function Trava({ livre, oQue, children }: { livre: boolean; oQue: string; children: ReactNode }) {
  if (livre) return <>{children}</>;
  return (
    <>
      <Notice tone="info">Só o dono da loja muda {oQue}. Peça a ele, se precisar.</Notice>
      <fieldset className="trava" disabled>
        {children}
      </fieldset>
    </>
  );
}
