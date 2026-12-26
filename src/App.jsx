import { useEffect, useState } from 'react';
import Navigation from './components/Navigation.jsx';
import HomeModule from './components/HomeModule.jsx';
import FinanceModule from './components/FinanceModule.jsx';
import FocusModule from './components/FocusModule.jsx';
import TrainingModule from './components/TrainingModule.jsx';
import MindModule from './components/MindModule.jsx';
import VoiceCopilot from './components/VoiceCopilot.jsx';
import {
  createInitialFinance,
  createInitialHabits,
  createInitialHome,
  createInitialMind,
  createInitialPlanning,
  createInitialTraining,
} from './data/initialData.js';
import { createId, getTodayISO, useLocalStorage } from './utils/storage.js';

const VALID_TABS = new Set(['home', 'finanzas', 'foco', 'entreno', 'mente']);

export default function App() {
  const [storedTab, setStoredTab] = useLocalStorage('pos_active_tab_v1', 'home');
  const [focusSubTab, setFocusSubTab] = useLocalStorage(
    'pos_focus_subtab_v1',
    'habitos'
  );

  // Migrate legacy tab ids ('habitos' / 'planning') cleanly into 'foco'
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

  const [finance, setFinance] = useLocalStorage(
    'pos_finance_v1',
    createInitialFinance
  );
  const [home, setHome] = useLocalStorage('pos_home_v1', createInitialHome);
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

  // Persistent Deep Work Timer (stays running across tab changes)
  const [timer, setTimer] = useState({
    durationMinutes: 45,
    remainingSeconds: 45 * 60,
    isRunning: false,
    endsAt: null,
  });

  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!timer.isRunning || !timer.endsAt) return;

    const tick = () => {
      const left = Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000));
      setTimer((prev) => {
        if (!prev.isRunning) return prev;
        if (left <= 0) {
          return {
            ...prev,
            remainingSeconds: 0,
            isRunning: false,
            endsAt: null,
          };
        }
        return { ...prev, remainingSeconds: left };
      });
    };

    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [timer.isRunning, timer.endsAt]);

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

  const handleSelectPreset = (minutes) => {
    setTimer({
      durationMinutes: minutes,
      remainingSeconds: minutes * 60,
      isRunning: false,
      endsAt: null,
    });
  };

  const handleToggleTimer = () => {
    setTimer((prev) => {
      if (prev.isRunning) {
        const left = prev.endsAt
          ? Math.max(0, Math.round((prev.endsAt - Date.now()) / 1000))
          : prev.remainingSeconds;
        return {
          ...prev,
          remainingSeconds: left,
          isRunning: false,
          endsAt: null,
        };
      }
      const nextSeconds =
        prev.remainingSeconds === 0
          ? prev.durationMinutes * 60
          : prev.remainingSeconds;
      return {
        ...prev,
        remainingSeconds: nextSeconds,
        isRunning: true,
        endsAt: Date.now() + nextSeconds * 1000,
      };
    });
  };

  const handleResetTimer = () => {
    setTimer((prev) => ({
      ...prev,
      remainingSeconds: prev.durationMinutes * 60,
      isRunning: false,
      endsAt: null,
    }));
  };

  // Connected quick habit toggle from Home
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
            activities: [],
            macrosHit: false,
            durationMin: null,
            rpe: null,
            notes: '',
          };
          const parsedWeight = Number.parseFloat(
            String(item.weight ?? '').replace(',', '.')
          );
          const mergedActivities = Array.from(
            new Set([...(existing.activities || []), ...(item.activities || [])])
          );
          next[date] = {
            ...existing,
            weight:
              Number.isFinite(parsedWeight) && parsedWeight >= 25
                ? Number(parsedWeight.toFixed(1))
                : existing.weight,
            activities: mergedActivities,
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

  return (
    <div className="min-h-dvh bg-[#000000] text-zinc-100">
      <Navigation
        activeTab={activeTab}
        onSelectTab={handleNavigate}
        timerRunning={timer.isRunning}
        timerRemaining={timer.remainingSeconds}
      />

      {/* Main Content Area */}
      <main className="md:pl-[220px] min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12">
        <div className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 md:px-8 md:pt-8">
          {activeTab === 'home' && (
            <HomeModule
              home={home}
              setHome={setHome}
              timer={timer}
              onSelectPreset={handleSelectPreset}
              onToggleTimer={handleToggleTimer}
              onResetTimer={handleResetTimer}
              habits={habits}
              onToggleHabitToday={handleToggleHabitToday}
              trainingLogs={trainingLogs}
              finance={finance}
              planning={planning}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === 'finanzas' && (
            <FinanceModule finance={finance} setFinance={setFinance} />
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
            />
          )}

          {activeTab === 'mente' && (
            <MindModule nodes={mindNodes} setNodes={setMindNodes} />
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
      <VoiceCopilot onConfirmItems={handleConfirmVoiceItems} />
    </div>
  );
}
