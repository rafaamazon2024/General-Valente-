// Etapas de uma missão, lidas da própria nota do bloco. Dois formatos:
//   "Terço 10m; Diário 5m"                      -> nome + minutos
//   "08:55 saída; 09:05–09:55 treino"           -> horário + nome
// Qualquer nota fora desses formatos continua sendo texto comum, sem etapas.

export interface Etapa {
  id: string;
  titulo: string;
  minutos?: number;
  horario?: string;
}

function slug(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
function emMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
const capitaliza = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function etapasDaNota(missaoId: string, nota?: string, fim?: string): Etapa[] {
  const partes = (nota || '').trim().replace(/\.$/, '').split(';').map((p) => p.trim()).filter(Boolean);
  if (partes.length < 2) return [];
  const usados = new Set<string>();
  const criar = (titulo: string, minutos?: number, horario?: string): Etapa => {
    const base = `${missaoId}:${slug(titulo) || 'etapa'}`;
    let id = base;
    for (let i = 2; usados.has(id); i++) id = `${base}_${i}`;
    usados.add(id);
    return { id, titulo: capitaliza(titulo), minutos, horario };
  };

  const porDuracao = partes.map((p) => p.match(/^(.+?)\s+(\d{1,3})\s*m(?:in)?$/i));
  if (porDuracao.every(Boolean)) return porDuracao.map((m) => criar(m![1], Number(m![2])));

  const porHorario = partes.map((p) => p.match(/^(\d{1,2}:\d{2})(?:\s*[–-]\s*(\d{1,2}:\d{2}))?\s+(.+)$/));
  if (porHorario.every(Boolean)) {
    return porHorario.map((m, i) => {
      const termino = m![2] || porHorario[i + 1]?.[1] || fim;
      const dur = termino ? emMinutos(termino) - emMinutos(m![1]) : 0;
      return criar(m![3], dur > 0 ? dur : undefined, m![1]);
    });
  }
  return [];
}

/** O que gravar ao tocar numa etapa. A última etapa fecha a missão; desmarcar uma reabre. */
export function mudancaDaEtapa(feitos: string[], missaoId: string, etapaIds: string[], alvo: string): { marcar: string[]; desmarcar: string[] } {
  const missaoFeita = feitos.includes(missaoId);
  if (missaoFeita) return { marcar: etapaIds.filter((id) => id !== alvo), desmarcar: [alvo, missaoId] };
  if (feitos.includes(alvo)) return { marcar: [], desmarcar: [alvo] };
  const fechou = etapaIds.every((id) => id === alvo || feitos.includes(id));
  return { marcar: fechou ? [alvo, missaoId] : [alvo], desmarcar: [] };
}
