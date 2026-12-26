import { useEffect, useState } from 'react';
import Navigation from './components/Navigation.jsx';
import HomeModule from './components/HomeModule.jsx';
import FinanceModule from './components/FinanceModule.jsx';
import FocusModule from './components/FocusModule.jsx';
import TrainingModule from './components/TrainingModule.jsx';
import MindModule from './components/MindModule.jsx';
import SettingsModule from './components/SettingsModule.jsx';
import VoiceCopilot from './components/VoiceCopilot.jsx';
import {
  FINANCE_CATEGORIES,
  MIND_CATEGORIES,
  createInitialFinance,
  createInitialHabits,
  createInitialHome,
  createInitialMind,
  createInitialPlanning,
  createInitialTraining,
  createInitialWorkPulse,
} from './data/initialData.js';
import {
  DEFAULT_TRAINING_TAXONOMY,
  getDaySessions,
} from './data/trainingTaxonomy.js';
import {
  createId,
  getTodayISO,
  toLocalISO,
  useLocalStorage,
} from './utils/storage.js';

const VALID_TABS = new Set([
  'home',
  'finanzas',
  'foco',
  'entreno',
  'mente',
  'ajustes',
]);

export default function App() {
  const [storedTab, setStoredTab] = useLocalStorage('pos_active_tab_v1', 'home');
  const [focusSubTab, setFocusSubTab] = useLocalStorage(
    'pos_focus_subtab_v1',
    'habitos'
  );

  const activeTab = VALID_TABS.has(storedTab) ? storedTab : 'foco';

  useEffect(() => {
    if (storedTab === 'habitos') {
      setFocusSubTab('habitos');
      setStoredTab('foco');
    } else if (storedTab === 'planning') {
      setFocusSubTab('matriz');
      setStoredTab('foco');
    } else if (!VALID_TABS.has(storedTab)) {
      setStoredTab('home');
    }
  }, [storedTab, setStoredTab, setFocusSubTab]);

  // Persistent domain states
  const [finance, setFinance] = useLocalStorage(
    'pos_finance_v1',
    createInitialFinance
  );
  const [home, setHome] = useLocalStorage('pos_home_v1', createInitialHome);
  const [workPulse, setWorkPulse] = useLocalStorage(
    'pos_workpulse_v1',
    createInitialWorkPulse
  );
  const [habits, setHabits] = useLocalStorage(
    'pos_habits_v1',
    createInitialHabits
  );
  const [planning, setPlanning] = useLocalStorage(
    'pos_planning_v1',
    createInitialPlanning
  );
  const [trainingLogs, setTrainingLogs] = useLocalStorage(
    'pos_training_v1',
    createInitialTraining
  );
  const [mindNodes, setMindNodes] = useLocalStorage(
    'pos_mind_v1',
    createInitialMind
  );

  // Persistent customizable taxonomies (managed from Ajustes)
  const [financeCategories, setFinanceCategories] = useLocalStorage(
    'pos_finance_categories_v1',
    () => FINANCE_CATEGORIES
  );
  const [trainingTaxonomy, setTrainingTaxonomy] = useLocalStorage(
    'pos_training_taxonomy_v1',
    () => DEFAULT_TRAINING_TAXONOMY
  );
  const [mindCategories, setMindCategories] = useLocalStorage(
    'pos_mind_categories_v1',
    () => MIND_CATEGORIES
  );

  // Live clock tick for WorkPulse (keeps ticking smoothly across all tabs)
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!workPulse?.active) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [workPulse?.active]);

  const [toast, setToast] = useState(null);
  const [incomingSharedFile, setIncomingSharedFile] = useState(null);
  const [incomingSharedText, setIncomingSharedText] = useState('');
  const [incomingSharedImage, setIncomingSharedImage] = useState(null);

  // Receive shared files (MacroFactor .xlsx/.csv) OR shared receipt text (Mercado Pago / Naranja X)
  useEffect(() => {
    let cancelled = false;

    async function checkSharedContent() {
      try {
        if (typeof caches !== 'undefined') {
          const cache = await caches.open('personal-os-share-target-v1');

          const sharedResp = await cache.match('/Personal-OS/__shared_file__');
          if (sharedResp && !cancelled) {
            const blob = await sharedResp.blob();
            const encodedName = sharedResp.headers.get('X-Shared-Filename');
            const filename = encodedName
              ? decodeURIComponent(encodedName)
              : 'macrofactor-export.xlsx';
            const sharedFile = new File([blob], filename, {
              type: blob.type || 'application/octet-stream',
            });
            await cache.delete('/Personal-OS/__shared_file__');
            setIncomingSharedFile(sharedFile);
            setStoredTab('entreno');
            setToast(`Archivo "${filename}" recibido. Sincronizando...`);
          }

          const sharedImageResp = await cache.match(
            '/Personal-OS/__shared_image__'
          );
          if (sharedImageResp && !cancelled) {
            const imgBlob = await sharedImageResp.blob();
            const encodedName = sharedImageResp.headers.get('X-Shared-Filename');
            const filename = encodedName
              ? decodeURIComponent(encodedName)
              : 'comprobante.png';
            const sharedImg = new File([imgBlob], filename, {
              type: imgBlob.type || 'image/png',
            });
            await cache.delete('/Personal-OS/__shared_image__');
            setIncomingSharedImage(sharedImg);
            setStoredTab('finanzas');
            setToast('Captura de comprobante recibida. Analizando con OCR...');
          }

          const sharedTextResp = await cache.match(
            '/Personal-OS/__shared_text__'
          );
          if (sharedTextResp && !cancelled) {
            const text = await sharedTextResp.text();
            await cache.delete('/Personal-OS/__shared_text__');
            if (text.trim()) {
              setIncomingSharedText(text.trim());
              setStoredTab('finanzas');
              setToast('Comprobante recibido. Revisá y confirmá en Finanzas.');
            }
          }
        }
      } catch {
        // Ignore restricted cache contexts
      }

      const params = new URLSearchParams(window.location.search);
      if (
        params.has('shared') ||
        params.has('shared_text') ||
        params.has('shared_image')
      ) {
        params.delete('shared');
        params.delete('shared_text');
        params.delete('shared_image');
        const nextUrl =
          window.location.pathname +
          (params.toString() ? `?${params.toString()}` : '') +
          window.location.hash;
        window.history.replaceState({}, '', nextUrl);
      }
    }

    checkSharedContent();

    if (typeof window !== 'undefined' && 'launchQueue' in window) {
      window.launchQueue.setConsumer(async (launchParams) => {
        if (!launchParams.files?.length) return;
        try {
          const fileHandle = launchParams.files[0];
          const file = await fileHandle.getFile();
          if (!cancelled && file) {
            setIncomingSharedFile(file);
            setStoredTab('entreno');
            setToast(`Archivo "${file.name}" abierto. Sincronizando...`);
          }
        } catch {
          // ignore
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [setStoredTab]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleNavigate = (tab, subTab) => {
    if (tab === 'foco' && subTab) {
      setFocusSubTab(subTab);
    }
    setStoredTab(tab);
  };

  // WorkPulse state transitions (records finished interval cleanly)
  const commitActiveInterval = (prev, now) => {
    if (!prev?.active) return prev?.logs || [];
    const durationSec = Math.max(
      0,
      Math.floor((now - prev.active.startedAt) / 1000)
    );
    if (durationSec < 2) return prev.logs || [];
    const newEntry = {
      id: createId('wp'),
      state: prev.active.state,
      date: toLocalISO(new Date(prev.active.startedAt)),
      startedAt: prev.active.startedAt,
      endedAt: now,
      durationSec,
    };
    return [...(prev.logs || []), newEntry];
  };

  const handleSwitchWorkState = (nextState) => {
    const now = Date.now();
    setNowMs(now);
    setWorkPulse((prev) => {
      if (prev?.active?.state === nextState) return prev;
      const nextLogs = commitActiveInterval(prev, now);
      return {
        active: { state: nextState, startedAt: now },
        logs: nextLogs,
      };
    });
  };

  const handleStopWorkPulse = () => {
    const now = Date.now();
    setNowMs(now);
    setWorkPulse((prev) => {
      if (!prev?.active) return prev;
      const nextLogs = commitActiveInterval(prev, now);
      return {
        active: null,
        logs: nextLogs,
      };
    });
  };

  const handleDeleteWorkLog = (logId) => {
    setWorkPulse((prev) => ({
      ...prev,
      logs: (prev?.logs || []).filter((l) => l.id !== logId),
    }));
  };

  const handleToggleHabitToday = (habitId) => {
    const todayISO = getTodayISO();
    setHabits((prev) =>
      prev.map((h) => {
        if (h.id !== habitId) return h;
        const exists = h.completedDates.includes(todayISO);
        return {
          ...h,
          completedDates: exists
            ? h.completedDates.filter((d) => d !== todayISO)
            : [...h.completedDates, todayISO],
        };
      })
    );
  };

  // Full backup & reset handlers for Settings
  const handleExportFullBackup = () => ({
    app: 'Personal OS',
    version: 3,
    exportedAt: new Date().toISOString(),
    data: {
      finance,
      home,
      workPulse,
      habits,
      planning,
      trainingLogs,
      mindNodes,
      financeCategories,
      trainingTaxonomy,
      mindCategories,
    },
  });

  const handleRestoreFullBackup = (payload) => {
    const d = payload?.data;
    if (!d || typeof d !== 'object') return false;
    if (d.finance) setFinance(d.finance);
    if (d.home) setHome(d.home);
    if (d.workPulse) setWorkPulse(d.workPulse);
    if (Array.isArray(d.habits)) setHabits(d.habits);
    if (Array.isArray(d.planning)) setPlanning(d.planning);
    if (d.trainingLogs) setTrainingLogs(d.trainingLogs);
    if (Array.isArray(d.mindNodes)) setMindNodes(d.mindNodes);
    if (d.financeCategories) setFinanceCategories(d.financeCategories);
    if (Array.isArray(d.trainingTaxonomy))
      setTrainingTaxonomy(d.trainingTaxonomy);
    if (d.mindCategories) setMindCategories(d.mindCategories);
    return true;
  };

  const handleResetAllData = () => {
    setFinance(createInitialFinance());
    setHome(createInitialHome());
    setWorkPulse(createInitialWorkPulse());
    setHabits(createInitialHabits());
    setPlanning(createInitialPlanning());
    setTrainingLogs(createInitialTraining());
    setMindNodes(createInitialMind());
    setFinanceCategories(FINANCE_CATEGORIES);
    setTrainingTaxonomy(DEFAULT_TRAINING_TAXONOMY);
    setMindCategories(MIND_CATEGORIES);
  };

  // Voice Copilot confirmation router
  const handleConfirmVoiceItems = (items) => {
    const financeAdditions = [];
    const planningAdditions = [];
    const trainingAdditions = [];

    for (const item of items) {
      if (item.module === 'finanzas') {
        const amount = Number(item.amount) || 0;
        if (item.description?.trim() && amount > 0) {
          financeAdditions.push({
            id: createId('tx'),
            description: item.description.trim(),
            amount,
            currency: item.currency || 'ARS',
            category: item.category || 'otros',
            wallet: item.wallet || 'mp',
            date: item.date || getTodayISO(),
          });
        }
      } else if (item.module === 'planning') {
        if (item.taskText?.trim()) {
          planningAdditions.push({
            id: createId('task'),
            text: item.taskText.trim(),
            quadrant: item.quadrant || 'do',
            done: false,
            createdAt: getTodayISO(),
          });
        }
      } else if (item.module === 'entreno') {
        trainingAdditions.push(item);
      }
    }

    if (financeAdditions.length > 0) {
      setFinance((prev) => ({
        ...prev,
        transactions: [...financeAdditions, ...prev.transactions],
      }));
    }

    if (planningAdditions.length > 0) {
      setPlanning((prev) => [...planningAdditions, ...prev]);
    }

    if (trainingAdditions.length > 0) {
      setTrainingLogs((prev) => {
        const next = { ...prev };
        for (const item of trainingAdditions) {
          const date = item.date || getTodayISO();
          const existing = next[date] || {
            date,
            weight: null,
            macrosHit: false,
            sessions: [],
          };
          const parsedWeight = Number.parseFloat(
            String(item.weight ?? '').replace(',', '.')
          );
          const existingSessions = getDaySessions(existing);
          const newSessions = (item.activities || []).map((act) => {
            if (act === 'bjj') {
              return {
                id: createId('ses'),
                categoryId: 'artes_marciales',
                subcategoryId: 'bjj_nogi',
                details: {},
                durationMin: null,
                rpe: null,
                notes: '',
              };
            }
            if (act === 'sparring') {
              return {
                id: createId('ses'),
                categoryId: 'artes_marciales',
                subcategoryId: 'sparring',
                details: {},
                durationMin: null,
                rpe: null,
                notes: '',
              };
            }
            if (act === 'descanso') {
              return {
                id: createId('ses'),
                categoryId: 'recuperacion',
                subcategoryId: 'descanso_total',
                details: {},
                durationMin: null,
                rpe: null,
                notes: '',
              };
            }
            return {
              id: createId('ses'),
              categoryId: 'gym',
              subcategoryId: 'fuerza',
              details: {},
              durationMin: null,
              rpe: null,
              notes: '',
            };
          });

          next[date] = {
            ...existing,
            weight:
              Number.isFinite(parsedWeight) && parsedWeight >= 25
                ? Number(parsedWeight.toFixed(1))
                : existing.weight,
            sessions: [...existingSessions, ...newSessions],
            macrosHit: item.macrosHit ? true : existing.macrosHit,
          };
        }
        return next;
      });
    }

    const totalSaved =
      financeAdditions.length +
      planningAdditions.length +
      trainingAdditions.length;
    if (totalSaved > 0) {
      setToast(
        totalSaved === 1
          ? 'Se guardó 1 registro desde el copiloto de voz.'
          : `Se guardaron ${totalSaved} registros desde el copiloto de voz.`
      );
    }
  };

  const activePulseElapsed = workPulse?.active
    ? Math.max(0, Math.floor((nowMs - workPulse.active.startedAt) / 1000))
    : 0;

  return (
    <div className="min-h-dvh bg-[#000000] text-zinc-100">
      <Navigation
        activeTab={activeTab}
        onSelectTab={handleNavigate}
        activePulseState={workPulse?.active?.state || null}
        activePulseElapsed={activePulseElapsed}
      />

      {/* Main Content Area */}
      <main className="md:pl-[220px] min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12">
        <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 md:px-8 md:pt-8">
          {activeTab === 'home' && (
            <HomeModule
              home={home}
              setHome={setHome}
              workPulse={workPulse}
              nowMs={nowMs}
              onSwitchWorkState={handleSwitchWorkState}
              onStopWorkPulse={handleStopWorkPulse}
              onDeleteWorkLog={handleDeleteWorkLog}
              habits={habits}
              onToggleHabitToday={handleToggleHabitToday}
              trainingLogs={trainingLogs}
              trainingTaxonomy={trainingTaxonomy}
              finance={finance}
              planning={planning}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'finanzas' && (
            <FinanceModule
              finance={finance}
              setFinance={setFinance}
              categories={financeCategories}
              incomingSharedText={incomingSharedText}
              onConsumeSharedText={() => setIncomingSharedText('')}
              incomingSharedImage={incomingSharedImage}
              onConsumeSharedImage={() => setIncomingSharedImage(null)}
            />
          )}

          {activeTab === 'foco' && (
            <FocusModule
              subTab={focusSubTab}
              onSelectSubTab={setFocusSubTab}
              habits={habits}
              setHabits={setHabits}
              planning={planning}
              setPlanning={setPlanning}
            />
          )}

          {activeTab === 'entreno' && (
            <TrainingModule
              trainingLogs={trainingLogs}
              setTrainingLogs={setTrainingLogs}
              trainingTaxonomy={trainingTaxonomy}
              incomingSharedFile={incomingSharedFile}
              onConsumeSharedFile={() => setIncomingSharedFile(null)}
            />
          )}

          {activeTab === 'mente' && (
            <MindModule
              nodes={mindNodes}
              setNodes={setMindNodes}
              categories={mindCategories}
            />
          )}

          {activeTab === 'ajustes' && (
            <SettingsModule
              finance={finance}
              setFinance={setFinance}
              financeCategories={financeCategories}
              setFinanceCategories={setFinanceCategories}
              trainingTaxonomy={trainingTaxonomy}
              setTrainingTaxonomy={setTrainingTaxonomy}
              trainingLogs={trainingLogs}
              setTrainingLogs={setTrainingLogs}
              mindCategories={mindCategories}
              setMindCategories={setMindCategories}
              onExportFullBackup={handleExportFullBackup}
              onRestoreFullBackup={handleRestoreFullBackup}
              onResetAllData={handleResetAllData}
            />
          )}
        </div>
      </main>

      {/* Discreet Global Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full border border-[#2C2C36] bg-[#121216]/95 px-4 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Voice Copilot Floating Button & Sheet */}
      <VoiceCopilot
        onConfirmItems={handleConfirmVoiceItems}
        financeCategories={financeCategories}
      />
    </div>
  );
}
