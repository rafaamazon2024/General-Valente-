// Cálculos puros do General Valente. Tudo derivado de rotina_logs + valente_metricas + valente_config.

import type { DiaSemana, BlocoRotina } from '../config/rotinaSeed';
import { dateStr } from '../utils/date';
import {
  AREAS, AREA_POR_ID, MISSAO_POR_ID, META_KCAL, missoesDoDia, situacao,
  type AreaId, type Missao,
} from './areas';
import type { ConfigValente, EstadoMissao, LogDia, MetricasDia } from './store';

const INDEX_TO_DIA: DiaSemana[] = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
export const DIAS_SEMANA: { dia: DiaSemana; label: string }[] = [
  { dia: 'MO', label: 'Seg' }, { dia: 'TU', label: 'Ter' }, { dia: 'WE', label: 'Qua' },
  { dia: 'TH', label: 'Qui' }, { dia: 'FR', label: 'Sex' }, { dia: 'SA', label: 'Sáb' }, { dia: 'SU', label: 'Dom' },
];

export function parseData(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function somaDias(s: string, n: number): string {
  const d = parseData(s);
  d.setDate(d.getDate() + n);
  return dateStr(d);
}

export function diaDe(s: string): DiaSemana {
  return INDEX_TO_DIA[parseData(s).getDay()];
}

// ---------- Ciclo ----------

export const DIAS_CICLO = 84;

function diasEntre(de: string, ate: string): number {
  return Math.round((parseData(ate).getTime() - parseData(de).getTime()) / 86400000);
}

/** Ciclo em andamento: ao fim de 12 semanas o próximo começa sozinho, sem gravar nada. */
export function inicioVigente(base: string, hoje: string): string {
  const completos = Math.max(0, Math.floor(diasEntre(base, hoje) / DIAS_CICLO));
  return somaDias(base, completos * DIAS_CICLO);
}

/**
 * Ciclos encerrados entre o primeiro início registrado e o ciclo atual. Recomeçar até duas
 * semanas depois do início de um ciclo junta esse pedaço ao ciclo anterior.
 */
export function ciclosEncerrados(primeiro: string, atual: string): { inicio: string; fim: string }[] {
  const out: { inicio: string; fim: string }[] = [];
  for (let ini = primeiro; ini < atual; ini = somaDias(ini, DIAS_CICLO)) {
    const fim = somaDias(ini, DIAS_CICLO - 1);
    out.push({ inicio: ini, fim: fim < atual ? fim : somaDias(atual, -1) });
  }
  const resto = out[out.length - 1];
  if (out.length > 1 && diasEntre(resto.inicio, resto.fim) < 14) {
    out.pop();
    out[out.length - 1].fim = resto.fim;
  }
  return out;
}

/** Chave de Big 3 e revisões por ciclo. A semana 13 é a semana 1 do ciclo seguinte. */
export function chaveSemana(inicio: string, n: number): string {
  return n > 12 ? `${somaDias(inicio, DIAS_CICLO)}_${n - 12}` : `${inicio}_${n}`;
}

/** Semanas de um ciclo (12, ou até 14 quando ele absorveu um recomeço). Registros antigos ("1".."12") pertencem ao primeiro ciclo. */
export function semanasDoCiclo<T>(mapa: Record<string, T> | undefined, inicio: string, primeiro: string, fim?: string): Record<string, T> {
  const out: Record<string, T> = {};
  const total = fim ? Math.max(12, Math.ceil((diasEntre(inicio, fim) + 1) / 7)) : 12;
  for (let n = 1; n <= total; n++) {
    const v = mapa?.[chaveSemana(inicio, n)] ?? (inicio === primeiro ? mapa?.[String(n)] : undefined);
    if (v !== undefined) out[String(n)] = v;
  }
  return out;
}

export function semanaDoDia(hoje: string): string[] {
  const segunda = somaDias(hoje, -((parseData(hoje).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => somaDias(segunda, i));
}

export interface SemanaInfo {
  n: number; // 1..12
  aindaNaoComecou: boolean;
}

export function semanaAtual(config: ConfigValente, hoje: string): SemanaInfo {
  const diff = Math.floor((parseData(hoje).getTime() - parseData(config.ciclo_inicio).getTime()) / 86400000);
  const bruto = Math.floor(diff / 7) + 1;
  return { n: Math.min(12, Math.max(1, bruto)), aindaNaoComecou: bruto < 1 };
}

export function datasDaSemana(config: ConfigValente, n: number): string[] {
  const ini = somaDias(config.ciclo_inicio, (n - 1) * 7);
  return Array.from({ length: 7 }, (_, i) => somaDias(ini, i));
}

// ---------- Execução ----------

export interface Execucao {
  planejado: number;
  feito: number;
  pct: number | null;
}

function pct(feito: number, planejado: number): number | null {
  return planejado === 0 ? null : Math.round((feito / planejado) * 100);
}

function feitosDoDia(logs: Record<string, LogDia>, date: string): string[] {
  return logs[date]?.feitos || [];
}

/** Execução somando só os dias já iniciados (<= hoje). */
export function execucaoDatas(
  datas: string[], logs: Record<string, LogDia>, hoje: string, area?: AreaId, rotina?: BlocoRotina[],
): Execucao {
  let planejado = 0;
  let feito = 0;
  for (const d of datas) {
    if (d > hoje) continue;
    const feitos = feitosDoDia(logs, d);
    for (const m of missoesDoDia(diaDe(d), rotina)) {
      if (area && m.area !== area) continue;
      planejado++;
      if (feitos.includes(m.id)) feito++;
    }
  }
  return { planejado, feito, pct: pct(feito, planejado) };
}

export function execucaoSemana(config: ConfigValente, n: number, logs: Record<string, LogDia>, hoje: string, area?: AreaId): Execucao {
  return execucaoDatas(datasDaSemana(config, n), logs, hoje, area, config.rotina);
}

export function execucaoDia(date: string, logs: Record<string, LogDia>, rotina?: BlocoRotina[]): Execucao {
  const feitos = feitosDoDia(logs, date);
  const lista = missoesDoDia(diaDe(date), rotina);
  const feito = lista.filter((m) => feitos.includes(m.id)).length;
  return { planejado: lista.length, feito, pct: pct(feito, lista.length) };
}

export interface PontoEvolucao { rotulo: string; titulo: string; pct: number | null; feito: number; planejado: number; atual: boolean }
const diaMes = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

/**
 * Pontos dos gráficos de evolução. "dias": um por dia, atravessando ciclos, para o check de hoje
 * aparecer na hora. "semanas": as 12 do ciclo atual. `janela` soma os últimos N dias em cada ponto.
 */
export function evolucao(modo: 'dias' | 'semanas', config: ConfigValente, logs: Record<string, LogDia>, hoje: string, area?: AreaId, janela = 1): PontoEvolucao[] {
  if (modo === 'semanas') {
    const atual = semanaAtual(config, hoje);
    return Array.from({ length: 12 }, (_, i) => {
      const datas = datasDaSemana(config, i + 1);
      return { rotulo: `S${i + 1}`, titulo: `Semana ${i + 1} · ${diaMes(datas[0])} a ${diaMes(datas[6])}`, ...execucaoDatas(datas, logs, hoje, area, config.rotina), atual: !atual.aindaNaoComecou && i + 1 === atual.n };
    });
  }
  return Array.from({ length: 14 }, (_, i) => {
    const d = somaDias(hoje, i - 13);
    const datas = Array.from({ length: janela }, (_, k) => somaDias(d, -k));
    return { rotulo: String(Number(d.slice(8))), titulo: d === hoje ? 'Hoje' : diaMes(d), ...execucaoDatas(datas, logs, hoje, area, config.rotina), atual: d === hoje };
  });
}

export type CelulaHeat = 'feito' | 'parcial' | 'falha' | 'futuro' | 'vazio';

export function celulaHeat(area: AreaId, date: string, logs: Record<string, LogDia>, hoje: string, rotina?: BlocoRotina[]): CelulaHeat {
  const lista = missoesDoDia(diaDe(date), rotina).filter((m) => m.area === area);
  if (lista.length === 0) return 'vazio';
  if (date > hoje) return 'futuro';
  const feitos = feitosDoDia(logs, date);
  const n = lista.filter((m) => feitos.includes(m.id)).length;
  if (n === lista.length) return 'feito';
  if (n > 0) return 'parcial';
  return date === hoje ? 'futuro' : 'falha';
}

// ---------- Metas semanais ----------

export function metaSemanalMissoes(config: ConfigValente, n: number, area: AreaId): { missoes: number; minutos: number } {
  let missoes = 0;
  let minutos = 0;
  for (const d of datasDaSemana(config, n)) {
    for (const m of missoesDoDia(diaDe(d), config.rotina)) {
      if (m.area !== area) continue;
      missoes++;
      minutos += m.duracao || 0;
    }
  }
  return { missoes, minutos };
}

export function minutosFeitosSemana(config: ConfigValente, n: number, logs: Record<string, LogDia>, hoje: string, area: AreaId): number {
  let min = 0;
  for (const d of datasDaSemana(config, n)) {
    if (d > hoje) continue;
    const feitos = feitosDoDia(logs, d);
    for (const m of missoesDoDia(diaDe(d), config.rotina)) {
      if (m.area === area && feitos.includes(m.id)) min += m.duracao || 0;
    }
  }
  return min;
}

// ---------- Métricas ----------

export function valorMetrica(metricas: Record<string, MetricasDia>, date: string, key: string): number {
  const v = metricas[date]?.valores?.[key];
  return typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : 0;
}

export function kcalDoDia(metricas: Record<string, MetricasDia>, date: string): number {
  return (metricas[date]?.refeicoes || []).reduce((s, r) => s + (r.kcal || 0), 0);
}

export function somaMetricaSemana(config: ConfigValente, n: number, metricas: Record<string, MetricasDia>, key: string): number {
  return datasDaSemana(config, n).reduce((s, d) => s + valorMetrica(metricas, d, key), 0);
}

/** Último peso registrado até a data (peso é um estado, não um fluxo). */
export function ultimoPeso(metricas: Record<string, MetricasDia>): { peso: number; data: string } | null {
  const datas = Object.keys(metricas).filter((d) => typeof metricas[d].valores?.peso === 'number' && (metricas[d].valores.peso as number) > 0).sort();
  if (!datas.length) return null;
  const d = datas[datas.length - 1];
  return { peso: metricas[d].valores.peso as number, data: d };
}

export function aderenciaAlimentar(metricas: Record<string, MetricasDia>, datas: string[], hoje: string, meta?: number): number | null {
  if (!meta || meta <= 0) return null;
  const registrados = datas.filter((d) => d <= hoje && (metricas[d]?.refeicoes?.length || 0) > 0);
  if (!registrados.length) return null;
  const dentro = registrados.filter((d) => kcalDoDia(metricas, d) <= meta).length;
  return Math.round((dentro / registrados.length) * 100);
}

// ---------- Sequência (dia mínimo conta) ----------

export const LIMITE_DIA_MINIMO = 40;
export const LIMITE_DIA_CHEIO = 70;

export const ESSENCIAIS_PADRAO = ['ritual_manha', 'academia', 'trabalho_manha'];
export const MAX_ESSENCIAIS = 3;

/** As 3 missões do dia mínimo: as escolhidas que caem no dia, completadas pelas próximas da agenda. */
export function essenciaisDoDia(date: string, config: Pick<ConfigValente, 'rotina' | 'essenciais'>): string[] {
  const doDia = missoesDoDia(diaDe(date), config.rotina).map((m) => m.id);
  const escolhidas = config.essenciais?.length ? config.essenciais : ESSENCIAIS_PADRAO;
  const base = doDia.filter((id) => escolhidas.includes(id));
  const total = [...base, ...doDia.filter((id) => !base.includes(id))].slice(0, MAX_ESSENCIAIS);
  return doDia.filter((id) => total.includes(id));
}

/** Dia cumprido: as essenciais feitas, ou pelo menos 40% do plano. */
export function diaCumprido(date: string, config: ConfigValente, logs: Record<string, LogDia>): boolean {
  if ((execucaoDia(date, logs, config.rotina).pct ?? 0) >= LIMITE_DIA_MINIMO) return true;
  const ess = essenciaisDoDia(date, config);
  return ess.length > 0 && ess.every((id) => logs[date]?.feitos.includes(id));
}

export interface Sequencia {
  dias: number;
  cheios: number;
  minimos: number;
  /** Dias seguidos de plano retomado depois de uma quebra (recuperação). */
  emRecuperacao: boolean;
}

export function sequencia(config: ConfigValente, logs: Record<string, LogDia>, hoje: string): Sequencia {
  let dias = 0, cheios = 0, minimos = 0;
  let d = hoje;
  const piso = config.ciclo_inicio;
  const hojeEx = execucaoDia(hoje, logs, config.rotina).pct ?? 0;
  if (diaCumprido(hoje, config, logs)) {
    dias++;
    if (hojeEx >= LIMITE_DIA_CHEIO) cheios++; else minimos++;
  }
  d = somaDias(hoje, -1);
  while (d >= piso) {
    const p = execucaoDia(d, logs, config.rotina).pct ?? 0;
    if (!diaCumprido(d, config, logs)) break;
    dias++;
    if (p >= LIMITE_DIA_CHEIO) cheios++; else minimos++;
    d = somaDias(d, -1);
  }
  // Recuperação: sequência atual curta, mas já houve sequência maior antes da quebra.
  let emRecuperacao = false;
  if (d >= piso && dias > 0 && dias < 3) {
    let maior = 0, cur = 0;
    for (let x = piso; x <= hoje; x = somaDias(x, 1)) {
      if (diaCumprido(x, config, logs)) { cur++; maior = Math.max(maior, cur); } else cur = 0;
    }
    emRecuperacao = maior > dias;
  }
  return { dias, cheios, minimos, emRecuperacao };
}

// ---------- Próxima ação ----------

export interface ProximaAcao {
  missao: Missao;
  motivo: 'em-andamento' | 'agora' | 'proxima' | 'sem-horario' | 'adiada';
}

function minutosDe(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function proximaAcao(
  hoje: string, agora: Date, estado: (id: string, date?: string) => EstadoMissao, rotina?: BlocoRotina[],
): ProximaAcao | null {
  const lista = missoesDoDia(diaDe(hoje), rotina);
  const abertas = lista.filter((m) => estado(m.id, hoje) !== 'feita');
  const andamento = abertas.find((m) => estado(m.id, hoje) === 'iniciada');
  if (andamento) return { missao: andamento, motivo: 'em-andamento' };

  const agoraMin = agora.getHours() * 60 + agora.getMinutes();
  const pendentes = abertas.filter((m) => estado(m.id, hoje) === 'pendente');
  const agoraM = pendentes.find((m) => m.inicio && m.fim && agoraMin >= minutosDe(m.inicio) && agoraMin < minutosDe(m.fim));
  if (agoraM) return { missao: agoraM, motivo: 'agora' };

  const proxima = pendentes.find((m) => m.inicio && minutosDe(m.inicio) >= agoraMin);
  if (proxima) return { missao: proxima, motivo: 'proxima' };

  const semHorario = pendentes.find((m) => !m.inicio);
  if (semHorario) return { missao: semHorario, motivo: 'sem-horario' };

  const adiada = abertas.find((m) => estado(m.id, hoje) === 'adiada');
  if (adiada) return { missao: adiada, motivo: 'adiada' };

  // Missões cujo horário já passou e seguem pendentes entram como recuperação.
  const atrasada = pendentes[0];
  if (atrasada) return { missao: atrasada, motivo: 'adiada' };
  return null;
}

// ---------- Alerta e diagnóstico ----------

export interface Alerta {
  area: AreaId | null;
  texto: string;
}

export function porArea(
  config: ConfigValente, n: number, logs: Record<string, LogDia>, hoje: string,
): { area: AreaId; exec: Execucao }[] {
  return AREAS.map((a) => ({ area: a.id, exec: execucaoSemana(config, n, logs, hoje, a.id) }));
}

export function alertaGeneral(
  config: ConfigValente, n: number, logs: Record<string, LogDia>, metricas: Record<string, MetricasDia>, hoje: string,
): Alerta | null {
  const kcal = kcalDoDia(metricas, hoje);
  if (config.metaKcal && kcal > config.metaKcal) {
    return { area: 'alimentacao', texto: `Alimentação: ${kcal} kcal registradas hoje. Consulte seu plano confirmado e continue registrando as refeições.` };
  }
  const medidas = porArea(config, n, logs, hoje).filter((x) => x.exec.pct !== null);
  if (!medidas.length) return null;
  const pior = medidas.reduce((a, b) => ((a.exec.pct as number) <= (b.exec.pct as number) ? a : b));
  if ((pior.exec.pct as number) >= LIMITE_DIA_CHEIO) return null;
  const nome = AREA_POR_ID[pior.area].nome;
  return {
    area: pior.area,
    texto: `${nome} está abaixo da meta semanal: ${pior.exec.feito} de ${pior.exec.planejado} missões cumpridas (${pior.exec.pct}%).`,
  };
}

export interface Diagnostico {
  frases: string[];
}

export function diagnostico(
  config: ConfigValente, n: number, logs: Record<string, LogDia>, metricas: Record<string, MetricasDia>, hoje: string,
  proxima: ProximaAcao | null, nome: string,
): Diagnostico {
  const geral = execucaoSemana(config, n, logs, hoje);
  const anterior = n > 1 ? execucaoSemana(config, n - 1, logs, hoje) : null;
  const areas = porArea(config, n, logs, hoje).filter((x) => x.exec.pct !== null);
  const fortes = areas.filter((x) => situacao(x.exec.pct) === 'otimo').map((x) => AREA_POR_ID[x.area].nome);
  const fracas = areas.filter((x) => situacao(x.exec.pct) !== 'otimo')
    .sort((a, b) => (a.exec.pct as number) - (b.exec.pct as number))
    .map((x) => `${AREA_POR_ID[x.area].nome} (${x.exec.pct}%)`);

  const frases: string[] = [];
  if (geral.pct === null) {
    frases.push(`${nome}, a semana ${n} ainda não tem missões vencidas para medir. Comece pela próxima ação.`);
  } else {
    let tendencia = '';
    if (anterior?.pct !== null && anterior?.pct !== undefined) {
      const dif = geral.pct - anterior.pct;
      tendencia = dif > 3 ? `, ${dif} pontos acima da semana passada` : dif < -3 ? `, ${Math.abs(dif)} pontos abaixo da semana passada` : ', no mesmo nível da semana passada';
    }
    frases.push(`${nome}, a execução da semana ${n} está em ${geral.pct}% (${geral.feito} de ${geral.planejado} missões)${tendencia}.`);
  }
  if (fortes.length) frases.push(`Consistentes: ${fortes.join(', ')}.`);
  if (fracas.length) frases.push(`Pedem atenção: ${fracas.join(', ')}.`);

  const kcal = kcalDoDia(metricas, hoje);
  if (kcal > 0) frases.push(`Alimentação de hoje: ${kcal} kcal registradas.`);

  if (proxima) {
    const m = proxima.missao;
    frases.push(`Próximo movimento: ${m.titulo}${m.duracao ? ` (${m.duracao} min)` : ''}.`);
  } else {
    frases.push('Todas as missões de hoje estão fechadas. Registre o que aprendeu e descanse.');
  }
  return { frases };
}

export function nomeMissao(id: string): string {
  return MISSAO_POR_ID[id]?.titulo || id;
}
