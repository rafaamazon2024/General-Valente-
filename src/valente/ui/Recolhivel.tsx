import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

const chave = (id: string) => `gv_aberto_${id}`;

/** Seção fechada por padrão; lembra neste aparelho se você deixou aberta. */
export function Recolhivel({ id, titulo, resumo, children }: { id: string; titulo: string; resumo?: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(() => { try { return localStorage.getItem(chave(id)) === '1'; } catch { return false; } });
  const alternar = () => { setAberto(!aberto); try { localStorage.setItem(chave(id), aberto ? '0' : '1'); } catch { /* sem armazenamento */ } };
  return <section className="space-y-3">
    <button aria-expanded={aberto} onClick={alternar} className="painel w-full min-h-12 px-4 flex items-center gap-3 text-left cursor-pointer">
      <span className="flex-1 min-w-0 text-[15px]">{titulo}</span>
      {resumo && <span className="text-sm text-mute num">{resumo}</span>}
      <ChevronDown size={18} aria-hidden="true" className={`text-mute shrink-0 transition-transform ${aberto ? 'rotate-180' : ''}`} />
    </button>
    {aberto && children}
  </section>;
}
