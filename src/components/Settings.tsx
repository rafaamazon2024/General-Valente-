import React, { useState, useEffect } from 'react';
import { Save, User, Target, Clock, Loader2 } from 'lucide-react';
import { useAuth } from './AuthContext';
import { db, doc, getDoc, setDoc } from '../firebase';
import InitialPlanImporter from './InitialPlanImporter';

export default function Settings() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<any>({
    displayName: '',
    phrase: '',
    start_date: '',
    supreme_goal: '',
    email: '',
    priorities: [],
    alarms: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;

    const fetchSettings = async () => {
      try {
        const docRef = doc(db, 'users', user.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          setSettings({
            ...settings,
            ...data,
            displayName: data.displayName || user.displayName || '',
            email: data.email || user.email || ''
          });
        }
      } catch (error) {
        console.error("Error fetching settings:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchSettings();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'users', user.uid), {
        displayName: settings.displayName,
        phrase: settings.phrase,
        start_date: settings.start_date,
        supreme_goal: settings.supreme_goal,
        updated_at: new Date().toISOString()
      }, { merge: true });
      alert('Configurações salvas com sucesso!');
    } catch (error) {
      console.error(error);
      alert('Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-center font-mono text-xs text-gray-500 uppercase tracking-widest">Carregando_Configurações...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <h2 className="text-2xl font-bold text-[#14120d] tracking-tight">Configurações do Sistema</h2>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2 bg-[#d97706] text-white font-bold rounded-xl hover:bg-[#c2680a] transition-all disabled:opacity-50"
        >
          <Save size={18} />
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-8 [&>*]:min-w-0">
        <InitialPlanImporter />
        {/* Perfil */}
        <section className="bg-white/50 backdrop-blur-xl border border-black/10 p-4 sm:p-8 rounded-3xl space-y-6">
          <div className="flex items-center gap-3 text-[#d97706] mb-2">
            <User size={20} />
            <h3 className="font-mono text-xs font-bold uppercase tracking-widest">Perfil Do Usuário</h3>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[14px] font-mono text-gray-500 uppercase tracking-widest mb-2">Nome De Guerra</label>
              <input
                type="text"
                value={settings.displayName}
                onChange={e => setSettings({ ...settings, displayName: e.target.value })}
                className="w-full bg-black/5 border border-black/10 rounded-xl px-4 py-3 text-[#14120d] focus:border-[#d97706] outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-[14px] font-mono text-gray-500 uppercase tracking-widest mb-2">Frase De Efeito</label>
              <input
                type="text"
                value={settings.phrase}
                onChange={e => setSettings({ ...settings, phrase: e.target.value })}
                className="w-full bg-black/5 border border-black/10 rounded-xl px-4 py-3 text-[#14120d] focus:border-[#d97706] outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-[14px] font-mono text-gray-500 uppercase tracking-widest mb-2">Data De Início Da Transformação</label>
              <input
                type="date"
                value={settings.start_date}
                onChange={e => setSettings({ ...settings, start_date: e.target.value })}
                className="w-full bg-black/5 border border-black/10 rounded-xl px-4 py-3 text-[#14120d] focus:border-[#d97706] outline-none transition-all"
              />
            </div>
          </div>
        </section>

        {/* Meta Suprema */}
        <section className="col-span-full bg-white/50 backdrop-blur-xl border border-black/10 p-4 sm:p-8 rounded-3xl space-y-6">
          <div className="flex items-center gap-3 text-amber-600 mb-2">
            <Target size={20} />
            <h3 className="font-mono text-xs font-bold uppercase tracking-widest">Meta Suprema 2026</h3>
          </div>
          <textarea
            value={settings.supreme_goal}
            onChange={e => setSettings({ ...settings, supreme_goal: e.target.value })}
            rows={3}
            className="w-full bg-black/5 border border-black/10 rounded-xl px-4 py-3 text-[#14120d] focus:border-amber-600 outline-none transition-all resize-none text-lg font-bold"
            placeholder="Qual é o seu objetivo final para este ano?"
          />
        </section>

        {/* Alarms */}
        <section className="col-span-full bg-white/50 backdrop-blur-xl border border-black/10 p-4 sm:p-8 rounded-3xl space-y-6">
          <div className="flex items-center gap-3 text-purple-600 mb-2">
            <Clock size={20} />
            <h3 className="font-mono text-xs font-bold uppercase tracking-widest">Rotina De Alarmes</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {settings.alarms.map((alarm: any, idx: number) => (
              <div key={idx} className="bg-black/5 border border-black/5 p-4 rounded-xl">
                <p className="text-[14px] font-mono text-gray-500 uppercase mb-1">{alarm.label}</p>
                <p className="text-xl font-mono font-bold text-[#14120d]">{alarm.time}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
