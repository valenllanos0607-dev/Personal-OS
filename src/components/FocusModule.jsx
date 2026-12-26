import HabitsModule from './HabitsModule.jsx';
import PlanningModule from './PlanningModule.jsx';
import ExamsSection from './ExamsSection.jsx';
import ProjectsSection from './ProjectsSection.jsx';
import RadarSection from './RadarSection.jsx';
import { getSortedActiveExams } from '../utils/exams.js';
import { getSortedUpcomingEvents } from '../utils/calendarBridge.js';
import { getTodayISO } from '../utils/storage.js';

const FOCUS_TABS = [
  { id: 'habitos', label: 'Hábitos' },
  { id: 'matriz', label: 'Matriz' },
  { id: 'proyectos', label: 'Proyectos' },
];

export default function FocusModule({
  subTab,
  onSelectSubTab,
  habits,
  setHabits,
  planning,
  setPlanning,
  exams = [],
  setExams,
  projects = [],
  setProjects,
  radarEvents = [],
  setRadarEvents,
  workPulse,
  nowMs,
  onStartStudyExam,
}) {
  const todayISO = getTodayISO();
  const habitsDoneToday = habits.filter((h) =>
    h.completedDates.includes(todayISO)
  ).length;
  const urgentPending = planning.filter(
    (t) => t.quadrant === 'do' && !t.done
  ).length;
  const activeExamsCount = getSortedActiveExams(exams).length;
  const upcomingEventsCount = getSortedUpcomingEvents(radarEvents, todayISO).length;
  const safeSubTab = FOCUS_TABS.some((t) => t.id === subTab)
    ? subTab
    : 'habitos';

  return (
    <div className="space-y-5">
      {/* Unified Header */}
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Foco
        </h1>
        <p className="text-sm text-zinc-500">
          <span className="mono-num text-zinc-300">
            {habitsDoneToday}/{habits.length}
          </span>{' '}
          hábitos hoy ·{' '}
          <span className="mono-num text-zinc-300">{urgentPending}</span>{' '}
          {urgentPending === 1 ? 'prioridad urgente' : 'prioridades urgentes'}
          {activeExamsCount > 0 && (
            <>
              {' '}
              · <span className="mono-num text-zinc-300">{activeExamsCount}</span>{' '}
              {activeExamsCount === 1 ? 'examen' : 'exámenes'}
            </>
          )}
          {upcomingEventsCount > 0 && (
            <>
              {' '}
              · <span className="mono-num text-zinc-300">{upcomingEventsCount}</span>{' '}
              en radar
            </>
          )}
        </p>
      </header>

      {/* Upcoming Exams Countdown Block */}
      <ExamsSection
        exams={exams}
        setExams={setExams}
        workPulse={workPulse}
        nowMs={nowMs}
        onStartStudyExam={onStartStudyExam}
      />

      {/* Minimalist Underlined Sub-Tabs: Hábitos · Matriz · Proyectos */}
      <div className="border-b border-[#1C1C20]">
        <div className="flex items-center gap-6">
          {FOCUS_TABS.map((t) => {
            const active = safeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectSubTab(t.id)}
                className={`relative pb-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-module Content */}
      {safeSubTab === 'habitos' && (
        <HabitsModule habits={habits} setHabits={setHabits} embedded />
      )}
      {safeSubTab === 'matriz' && (
        <PlanningModule planning={planning} setPlanning={setPlanning} embedded />
      )}
      {safeSubTab === 'proyectos' && (
        <ProjectsSection projects={projects} setProjects={setProjects} />
      )}

      {/* Events Radar + Notion Calendar Bridge */}
      <RadarSection events={radarEvents} setEvents={setRadarEvents} />
    </div>
  );
}
