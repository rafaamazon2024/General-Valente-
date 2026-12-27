import { minutos, type BlocoRotina, type DiaSemana } from '../../src/config/rotinaSeed.js';

const DIAS: Record<string, DiaSemana> = { Sun: 'SU', Mon: 'MO', Tue: 'TU', Wed: 'WE', Thu: 'TH', Fri: 'FR', Sat: 'SA' };

/** Data, dia da semana e minuto do dia em Manaus. */
export function agoraEmManaus(d: Date = new Date()): { data: string; dia: DiaSemana; minuto: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Manaus', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, dia: DIAS[p.weekday], minuto: Number(p.hour) * 60 + Number(p.minute) };
}

/** Blocos que começam em até 5 minutos ou começaram há menos de 10 (tolera atraso do agendador). */
export function blocosParaAvisar(blocos: BlocoRotina[], dia: DiaSemana, minuto: number, feitos: string[] = []): BlocoRotina[] {
  return blocos.filter((b) => {
    if (!b.dias.includes(dia) || feitos.includes(b.id)) return false;
    const falta = minutos(b.inicio) - minuto;
    return falta <= 5 && falta > -10;
  });
}

// Almoço e sono ficam na agenda, mas não contam como missão (mesma regra do painel Hoje).
const SEM_MISSAO = ['almoco', 'sono'];

export function fechamentoDoDia(blocos: BlocoRotina[], dia: DiaSemana, feitos: string[]): { total: number; feitas: number; faltam: string[] } {
  const missoes = [
    ...blocos.filter((b) => b.dias.includes(dia) && !SEM_MISSAO.includes(b.id)),
    { id: 'alimentacao_dia', titulo: 'Registrar alimentação do dia' },
  ];
  const faltam = missoes.filter((b) => !feitos.includes(b.id)).map((b) => b.titulo);
  return { total: missoes.length, feitas: missoes.length - faltam.length, faltam };
}
