import { ArrowUpRight } from 'lucide-react';
import { StudyControlCard } from '../../integration/StudyControlCard';
import { useResumo, saudacao } from '../useResumo';
import type { Ir } from '../nav';
import { AREAS } from '../areas';
import CorpoMapa from '../ui/CorpoMapa';
import { AgoraFaixa } from '../ui/AgoraFaixa';
import { Big3Card } from '../ui/widgets';
import { PainelDia } from '../ui/PainelDia';
import { CicloCard } from '../ui/CicloCard';
import { PlaylistCard } from '../ui/PlaylistCard';
import { Recolhivel } from '../ui/Recolhivel';
import { TodayEntries } from './Workspace';

function Inicio({ ir }: { ir: Ir }) {
  const r = useResumo();
  return <div className="gv-page space-y-4">
    <h1 className="text-xl lg:text-2xl font-semibold">{saudacao(r.agora)}, {r.nome}.</h1>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)] items-start">
      <div className="space-y-4 min-w-0">
        <AgoraFaixa r={r} />
        <PainelDia r={r} ir={ir}><TodayEntries embutido /></PainelDia>
      </div>
      <div className="space-y-4 min-w-0">
        <CicloCard r={r} ir={ir} />
        <PlaylistCard r={r} />
        <Recolhivel id="big3" titulo="Big 3 da semana" resumo={`${r.big3.length} de 3`}><Big3Card r={r} /></Recolhivel>
        <Recolhivel id="estudos" titulo="Alta Performance"><StudyControlCard /></Recolhivel>
        <Recolhivel id="mapa" titulo="Mapa do corpo"><section className="painel-destaque p-4"><CorpoMapa pcts={r.pcts} onSelect={(id) => ir({ t: 'area', id })} className="max-w-[470px] mx-auto" /><p className="text-xs text-mute text-center">Execução da rotina na semana. Toque em uma área para abrir.</p></section></Recolhivel>
        <Recolhivel id="areas" titulo="Áreas da vida" resumo={String(AREAS.length)}><div className="grid grid-cols-2 gap-3">{AREAS.map((a) => { const Icon = a.icon; return <button key={a.id} className="gv-area" onClick={() => ir({ t: 'area', id: a.id })}><Icon size={20} className="text-cyan" /><span>{a.nome}</span><ArrowUpRight size={14} className="text-mute" /></button>; })}</div></Recolhivel>
      </div>
    </div>
  </div>;
}
export const InicioDesktop = Inicio;
export const InicioMobile = Inicio;
