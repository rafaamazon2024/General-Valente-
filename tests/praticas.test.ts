import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/firebase', () => ({}));
import { AREAS, missoesDoDia } from '../src/valente/areas';
import { diaCumprido, evolucaoIndicador, execucaoDatas, inicioContagem, semanaVigente } from '../src/valente/calc';
import { REGRAS, areaDaChave, chaveRegistro, praticaDaArea, praticasDoDia, vinculos } from '../src/valente/praticas';

const dia = (valores: Record<string, any> = {}, refeicoes = 0) => ({ valores, refeicoes: Array.from({ length: refeicoes }, (_, i) => ({ id: String(i) })) });
const log = (feitos: string[] = [], pratica = {}) => ({ feitos, iniciados: [], adiados: [], pratica });
const DOM = '2026-12-27', SEG = '2026-12-28', TER = '2026-12-29';

describe('práticas das áreas', () => {
  it('toda área tem algo que conta e chega a 100%', () => {
    for (const a of AREAS) {
      const { itens, minutos } = REGRAS[a.id];
      expect(praticaDaArea(a.id, dia({ [itens[0]]: true })), a.id).toBeGreaterThan(0);
      expect(praticaDaArea(a.id, dia({ ...Object.fromEntries(itens.map((k) => [k, 1])), ...(minutos ? { [minutos[0]]: minutos[1] } : {}), treino_feito: 1 }, 3)), a.id).toBe(1);
      expect(praticaDaArea(a.id, dia())).toBe(0);
    }
  });
  it('estados como humor e peso não viram execução', () => {
    expect(praticasDoDia(dia({ humor: 5, estresse: 1, peso: 80, deslizes: 2, cartoes_pendentes: 9 }))).toEqual({});
  });
  it('planos marcados contam só nas 8 áreas', () => {
    const k = chaveRegistro('esporte', 'ap-1')!;
    expect(areaDaChave(k)).toBe('esporte');
    expect(praticaDaArea('esporte', dia({ [k]: true }))).toBeCloseTo(1 / 3);
    expect(chaveRegistro('familia', 'x')).toBeNull();
  });
});

describe('efeito na porcentagem', () => {
  it('prática em dia sem missão aparece no dia', () => {
    const logs = { [DOM]: log([], { comunicacao: 0.4 }) };
    expect(execucaoDatas([DOM], logs, DOM, 'comunicacao')).toMatchObject({ planejado: 0, extras: 1, pct: 40 });
    expect(execucaoDatas([DOM], {}, DOM, 'comunicacao').pct).toBeNull();
  });
  it('prática extra recupera missão perdida e nunca passa de 100%', () => {
    const semana = semanaVigente({ ciclo_inicio: SEG }, DOM);
    expect(execucaoDatas(semana, { [DOM]: log([], { comunicacao: 1 }) }, DOM, 'comunicacao')).toMatchObject({ planejado: 3, feito: 0, pct: 33 });
    expect(execucaoDatas([TER], { [TER]: log(['comunicacao'], { comunicacao: 1 }) }, TER, 'comunicacao').pct).toBe(100);
  });
  it('extra de uma área não cumpre o dia', () => {
    const logs = { [DOM]: log([], { comunicacao: 1 }) };
    expect(execucaoDatas([DOM], logs, DOM)).toMatchObject({ planejado: 3, feito: 0, pct: 0 });
    expect(diaCumprido(DOM, { ciclo_inicio: SEG } as any, logs)).toBe(false);
  });
  it('etapas valem parcial e não somam em dobro com o indicador', () => {
    const cinco = ['terco', 'diario', 'biblia', 'meditacao', 'agradecimento'].map((x) => `ritual_manha:${x}`);
    expect(execucaoDatas([SEG], { [SEG]: log(cinco, { espiritual: 0.5 }) }, SEG, 'espiritual').pct).toBe(50);
  });
  it('conta esta semana quando o ciclo ainda não começou', () => {
    expect(semanaVigente({ ciclo_inicio: SEG }, DOM)).toContain(DOM);
    expect(semanaVigente({ ciclo_inicio: SEG }, SEG)[0]).toBe(SEG);
    expect(inicioContagem({ ciclo_inicio: SEG }, DOM)).toBe('2026-12-21');
  });
});

it('liga os indicadores espirituais às etapas do ritual', () => {
  const v = vinculos(missoesDoDia('SU'));
  expect(v.map((x) => x.chave).sort()).toEqual(['biblia', 'diario_espiritual', 'gratidao', 'meditacao_espiritual', 'terco']);
  expect(v.every((x) => x.missaoId === 'ritual_manha' && x.etapaIds.includes(x.etapaId))).toBe(true);
});

it('resume o indicador conforme o tipo', () => {
  const m: any = { [DOM]: dia({ peso: 80, humor: 4, km: 3 }), '2026-12-26': dia({ peso: 81, humor: 2, km: 2 }) };
  const cfg: any = { ciclo_inicio: '2026-12-21' };
  const s1 = (key: string, tipo: any) => evolucaoIndicador('semanas', cfg, m, DOM, { key, tipo })[0].valor;
  expect([s1('peso', 'num'), s1('humor', 'escala'), s1('km', 'num')]).toEqual([80, 3, 5]);
});
