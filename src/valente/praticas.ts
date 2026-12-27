// Liga o que é marcado dentro das áreas (indicadores, práticas, refeições, exercícios) às missões
// e às porcentagens. Cada item vale uma fatia; ao completar o alvo da área, a prática está cheia.
import type { AreaId, Missao } from './areas';
import { etapasDaNota } from './etapas';

export interface DadosDoDia { valores: Record<string, number | boolean>; refeicoes: { id: string }[] }

export const CARISMA = ['carisma_presenca', 'carisma_conversa', 'carisma_conexao', 'carisma_historia', 'carisma_revisao', 'carisma_missao_real'];
export const MEMORIA = ['mem40_preparacao', 'mem40_codificacao', 'mem40_recuperacao', 'mem40_tecnica', 'mem40_registro'];

interface Regra {
  /** Quantas fatias completam a prática do dia. */
  alvo: number;
  /** Cada um destes, quando marcado ou maior que zero, vale uma fatia. */
  itens: string[];
  /** Minutos registrados que, sozinhos, completam a prática. */
  minutos?: [chave: string, cheio: number];
  /** Missão da agenda que fecha junto com a prática (a primeira prevista no dia). */
  missoes: string[];
}

export const REGRAS: Record<AreaId, Regra> = {
  espiritual: { alvo: 6, itens: ['oracao', 'biblia', 'terco', 'meditacao_espiritual', 'gratidao', 'diario_espiritual'], missoes: [] },
  comunicacao: { alvo: 5, itens: [...CARISMA, 'diccao', 'postura', 'gravacoes', 'conteudos'], minutos: ['minutos_fala', 40], missoes: ['comunicacao'] },
  leitura: { alvo: 3, itens: ['paginas', 'exercicios_livro'], minutos: ['minutos_leitura', 40], missoes: ['leitura_aprofundada'] },
  memorizacao: { alvo: 5, itens: [...MEMORIA, 'blocos_memorizados', 'cartoes_revisados'], missoes: ['memorizacao'] },
  carreira: { alvo: 5, itens: ['prospeccoes', 'reunioes', 'propostas', 'vendas', 'receita'], missoes: [] },
  mindfulness: { alvo: 3, itens: ['respiracao', 'silencio'], minutos: ['minutos_pratica', 60], missoes: ['meditacao_ter_qui', 'meditacao_seg_qua_sex'] },
  alimentacao: { alvo: 3, itens: ['agua_ml'], missoes: ['alimentacao_dia'] },
  esporte: { alvo: 3, itens: ['km', 'series', 'carga_max'], missoes: ['academia', 'trote'] },
};
const IDS = Object.keys(REGRAS) as AreaId[];
const PREFIXO = 'reg_';

/** Chave do check de um plano ou tarefa cadastrado dentro de uma área; null fora das 8 áreas. */
export function chaveRegistro(area: string, id: string): string | null {
  return area in REGRAS ? `${PREFIXO}${area}_${id}` : null;
}

export function areaDaChave(chave: string): AreaId | null {
  if (chave === 'treino_feito') return 'esporte';
  return IDS.find((a) => chave.startsWith(`${PREFIXO}${a}_`) || REGRAS[a].itens.includes(chave) || REGRAS[a].minutos?.[0] === chave) || null;
}

/** Quanto da prática da área foi feito no dia, de 0 a 1. */
export function praticaDaArea(area: AreaId, d?: DadosDoDia): number {
  if (!d) return 0;
  const { alvo, itens, minutos } = REGRAS[area];
  const n = (k: string) => Number(d.valores[k]) || 0;
  let fatias = itens.filter((k) => n(k) > 0).length;
  if (minutos) fatias += (n(minutos[0]) / minutos[1]) * alvo;
  if (area === 'alimentacao') fatias += d.refeicoes.length;
  if (area === 'esporte') fatias += n('treino_feito') * alvo;
  fatias += Object.keys(d.valores).filter((k) => k.startsWith(`${PREFIXO}${area}_`) && n(k) > 0).length;
  return Math.min(1, fatias / alvo);
}

export function praticasDoDia(d?: DadosDoDia): Partial<Record<AreaId, number>> {
  const out: Partial<Record<AreaId, number>> = {};
  for (const a of IDS) { const p = praticaDaArea(a, d); if (p > 0) out[a] = p; }
  return out;
}

// Indicadores da área Espiritual que são a mesma coisa que uma etapa do Ritual da manhã.
const ETAPA_DO_INDICADOR: Record<string, RegExp> = {
  oracao: /orac/, biblia: /biblia/, terco: /terco/, meditacao_espiritual: /meditac/, gratidao: /agradec|gratid/, diario_espiritual: /diario/,
};

export interface Vinculo { chave: string; missaoId: string; etapaId: string; etapaIds: string[] }

/** Pares indicador ↔ etapa que existem nas missões do dia. */
export function vinculos(missoes: Missao[]): Vinculo[] {
  const out: Vinculo[] = [];
  for (const m of missoes) {
    if (m.area !== 'espiritual') continue;
    const etapas = etapasDaNota(m.id, m.nota, m.fim);
    for (const [chave, re] of Object.entries(ETAPA_DO_INDICADOR)) {
      if (out.some((v) => v.chave === chave)) continue;
      const e = etapas.find((x) => re.test(x.id.slice(m.id.length + 1)));
      if (e) out.push({ chave, missaoId: m.id, etapaId: e.id, etapaIds: etapas.map((x) => x.id) });
    }
  }
  return out;
}
