import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import Navigation from './components/Navigation.jsx';
import HomeModule from './components/HomeModule.jsx';
import VoiceCopilot from './components/VoiceCopilot.jsx';

const FinanceModule = lazy(() => import('./components/FinanceModule.jsx'));
const FocusModule = lazy(() => import('./components/FocusModule.jsx'));
const CalendarModule = lazy(() => import('./components/CalendarModule.jsx'));
const TrainingModule = lazy(() => import('./components/TrainingModule.jsx'));
const MindModule = lazy(() => import('./components/MindModule.jsx'));
const SettingsModule = lazy(() => import('./components/SettingsModule.jsx'));
const WeeklyReviewModal = lazy(() => import('./components/WeeklyReviewModal.jsx'));
import {
  FINANCE_CATEGORIES,
  MIND_CATEGORIES,
  createInitialCultureArchive,
  createInitialExams,
  createInitialFinance,
  createInitialHabits,
  createInitialHome,
  createInitialMind,
  createInitialPlanning,
  createInitialProjects,
  createInitialRadarEvents,
  createInitialTraining,
  createInitialWorkPulse,
} from './data/initialData.js';
import {
  DEFAULT_TRAINING_TAXONOMY,
  getDaySessions,
} from './data/trainingTaxonomy.js';
import { WALLET_OPTIONS } from './utils/paymentMethods.js';
import {
  buildObsidianGraph,
  serializeObsidianNote,
} from './utils/obsidianMarkdown.js';
import {
  DEFAULT_OBSIDIAN_CONFIG,
  deleteNoteFromGitHub,
  deleteNoteFromLocalVault,
  pickAndReadLocalVault,
  rereadLocalVault,
  saveNoteToGitHub,
  syncGitHubVault,
  writeNoteToLocalVault,
} from './utils/obsidianSync.js';
import {
  DEFAULT_CLOUD_SYNC_CONFIG,
  detectDeviceLabel,
  getOrCreateDeviceId,
  pullCloudSnapshot,
  pushCloudSnapshot,
  testCloudSyncRepo,
} from './utils/cloudSync.js';
import { isSupabaseConfigured, supabase } from './lib/supabase.js';
import {
  SYNCED_STORE_KEYS,
  markLocalKeyTimestamp,
  planOfflineFirstMerge,
  pullSupabaseStore,
  readLocalKeyTimestamps,
  upsertSupabaseStore,
  writeLocalKeyTimestamps,
} from './utils/supabaseSync.js';
import {
  createId,
  getTodayISO,
  toLocalISO,
  useLocalStorage,
} from './utils/storage.js';
import { createEmptyQuoteCache } from './utils/marketEngine.js';

const VALID_TABS = new Set([
  'home',
  'finanzas',
  'foco',
  'calendario',
  'entreno',
  'mente',
  'ajustes',
]);

export default function App() {
  // Always open on Home when launching the app
  const [storedTab, setStoredTab] = useState('home');
  const [focusSubTab, setFocusSubTab] = useLocalStorage(
    'pos_focus_subtab_v1',
    'habitos'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useLocalStorage(
    'pos_sidebar_collapsed_v1',
    false
  );
  const [settingsSection, setSettingsSection] = useState('entreno');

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
  const [exams, setExams] = useLocalStorage(
    'pos_exams_v1',
    createInitialExams
  );
  const [weeklyReviews, setWeeklyReviews] = useLocalStorage(
    'pos_weekly_reviews_v1',
    []
  );
  const [cultureArchive, setCultureArchive] = useLocalStorage(
    'pos_culture_archive_v1',
    createInitialCultureArchive
  );
  const [nightJournal, setNightJournal] = useLocalStorage(
    'pos_night_journal_v1',
    {}
  );
  const [projects, setProjects] = useLocalStorage(
    'pos_projects_v1',
    createInitialProjects
  );
  const [radarEvents, setRadarEvents] = useLocalStorage(
    'pos_radar_events_v1',
    createInitialRadarEvents
  );
  const [showWeeklyReview, setShowWeeklyReview] = useState(false);

  // Cross-device private GitHub Cloud Sync (PC <-> Mobile)
  const [cloudSyncConfig, setCloudSyncConfig] = useLocalStorage(
    'pos_cloud_sync_config_v1',
    () => DEFAULT_CLOUD_SYNC_CONFIG
  );
  const [cloudSyncMeta, setCloudSyncMeta] = useLocalStorage(
    'pos_cloud_sync_meta_v1',
    () => ({
      lastSyncedAt: null,
      lastSyncedSha: null,
      localDirtyAt: null,
    })
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState('idle');
  const [cloudSyncError, setCloudSyncError] = useState('');
  const [cloudSyncMessage, setCloudSyncMessage] = useState('');
  const [cloudConflict, setCloudConflict] = useState(null);

  // Supabase Auth + offline-first per-key `opus_store` sync
  const [supabaseUser, setSupabaseUser] = useState(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [supaSyncStatus, setSupaSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'synced' | 'pending' | 'error'
  const [supaLastSyncedAt, setSupaLastSyncedAt] = useState(null);
  const [supaSyncError, setSupaSyncError] = useState('');
  const [supaSyncMessage, setSupaSyncMessage] = useState('');

  const didMountSyncRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const lastAutoPullRef = useRef(0);
  const cloudSyncRef = useRef({});

  const supaInFlightRef = useRef(false);
  const supaLastPullRef = useRef(0);
  const supaDirtyKeysRef = useRef(new Set());
  const prevStoreValuesRef = useRef(null);
  const supaRuntimeRef = useRef({});

  // Persistent customizable taxonomies
  const [financeCategories, setFinanceCategories] = useLocalStorage(
    'pos_finance_categories_v1',
    () => FINANCE_CATEGORIES
  );
  const [paymentMethods, setPaymentMethods] = useLocalStorage(
    'pos_payment_methods_v1',
    () => WALLET_OPTIONS
  );
  const [trainingTaxonomy, setTrainingTaxonomy] = useLocalStorage(
    'pos_training_taxonomy_v1',
    () => DEFAULT_TRAINING_TAXONOMY
  );
  const [mindCategories, setMindCategories] = useLocalStorage(
    'pos_mind_categories_v1',
    () => MIND_CATEGORIES
  );

  // Obsidian integration persistent config, SHA file cache & dragged node positions
  const [obsidianConfig, setObsidianConfig] = useLocalStorage(
    'pos_obsidian_config_v1',
    () => DEFAULT_OBSIDIAN_CONFIG
  );
  const [obsidianFiles, setObsidianFiles] = useLocalStorage(
    'pos_obsidian_files_v1',
    () => []
  );
  const [obsidianNodePositions, setObsidianNodePositions] = useLocalStorage(
    'pos_obsidian_positions_v1',
    () => ({})
  );
  const [marketQuotes, setMarketQuotes] = useLocalStorage(
    'pos_market_quotes_v1',
    createEmptyQuoteCache
  );
  const [calendarConfig, setCalendarConfig] = useLocalStorage(
    'pos_calendar_config_v1',
    () => ({
      googleCalendarInput: '',
      embedMode: 'MONTH',
      darkEmbed: true,
      showExams: true,
      showFinance: true,
    })
  );
  const [obsidianMeta, setObsidianMeta] = useLocalStorage(
    'pos_obsidian_meta_v1',
    () => ({ connected: false, syncedAt: null })
  );
  const [obsidianSyncing, setObsidianSyncing] = useState(false);
  const [obsidianError, setObsidianError] = useState('');
  const [obsidianMessage, setObsidianMessage] = useState('');
  const localDirHandleRef = useRef(null);

  // Gentle migration: shorten legacy Training main labels so pills never truncate
  useEffect(() => {
    const needsShorten = trainingTaxonomy.some(
      (c) =>
        c.label === 'Gym / Preparación Física' ||
        c.label === 'Recuperación / Descanso'
    );
    if (needsShorten) {
      setTrainingTaxonomy((prev) =>
        prev.map((c) => {
          if (c.label === 'Gym / Preparación Física') {
            return { ...c, label: 'Gym / Físico' };
          }
          if (c.label === 'Recuperación / Descanso') {
            return { ...c, label: 'Recuperación' };
          }
          return c;
        })
      );
    }
  }, [trainingTaxonomy, setTrainingTaxonomy]);

  // Derived Obsidian graph (lazy-computed only when Mind or Weekly Review needs it)
  const obsidianGraph = useMemo(() => {
    if (!obsidianMeta?.connected) return null;
    if (activeTab !== 'mente' && !showWeeklyReview) return null;
    return buildObsidianGraph(obsidianFiles, obsidianNodePositions);
  }, [
    obsidianMeta?.connected,
    obsidianFiles,
    obsidianNodePositions,
    activeTab,
    showWeeklyReview,
  ]);

  // Auto-sync GitHub Vault gently after initial Home render so startup stays snappy
  useEffect(() => {
    if (
      obsidianMeta?.connected &&
      (obsidianConfig?.mode || 'github') === 'github' &&
      obsidianConfig?.repo
    ) {
      const id = window.setTimeout(() => {
        handleSyncObsidianGitHub(true);
      }, 1500);
      return () => window.clearTimeout(id);
    }
  }, []);

  const handleSyncObsidianGitHub = async (silent = false) => {
    setObsidianSyncing(true);
    setObsidianError('');
    if (!silent) setObsidianMessage('');
    try {
      const res = await syncGitHubVault(obsidianConfig, obsidianFiles);
      setObsidianFiles(res.files);
      setObsidianMeta({ connected: true, syncedAt: res.syncedAt });
      if (!silent) {
        setObsidianMessage(
          `Conectado a ${obsidianConfig.repo}: ${res.totalCount} notas .md sincronizadas (${res.fetchedCount} actualizadas, ${res.cachedCount} desde caché).`
        );
        setToast(`Obsidian sincronizado (${res.totalCount} notas).`);
      }
    } catch (err) {
      setObsidianError(err?.message || 'No se pudo conectar con GitHub.');
    } finally {
      setObsidianSyncing(false);
    }
  };

  const handlePickLocalObsidianVault = async () => {
    setObsidianSyncing(true);
    setObsidianError('');
    setObsidianMessage('');
    try {
      const res = await pickAndReadLocalVault();
      localDirHandleRef.current = res.dirHandle;
      setObsidianConfig((prev) => ({
        ...prev,
        mode: 'local',
        vaultName: prev.vaultName || res.vaultFolderName,
      }));
      setObsidianFiles(res.files);
      setObsidianMeta({ connected: true, syncedAt: res.syncedAt });
      setObsidianMessage(
        `Carpeta "${res.vaultFolderName}" conectada (${res.files.length} notas .md).`
      );
      setToast(`Vault local "${res.vaultFolderName}" sincronizado.`);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setObsidianError(
          err?.message || 'No se pudo abrir la carpeta del Vault.'
        );
      }
    } finally {
      setObsidianSyncing(false);
    }
  };

  const handleSyncObsidianActive = async () => {
    if ((obsidianConfig?.mode || 'github') === 'local') {
      if (localDirHandleRef.current) {
        setObsidianSyncing(true);
        setObsidianError('');
        try {
          const res = await rereadLocalVault(localDirHandleRef.current);
          setObsidianFiles(res.files);
          setObsidianMeta({ connected: true, syncedAt: res.syncedAt });
          setToast(`Vault local actualizado (${res.files.length} notas).`);
        } catch (err) {
          setObsidianError(err?.message || 'No se pudo releer la carpeta local.');
        } finally {
          setObsidianSyncing(false);
        }
      } else {
        await handlePickLocalObsidianVault();
      }
    } else {
      await handleSyncObsidianGitHub(false);
    }
  };

  const handleDisconnectObsidian = () => {
    localDirHandleRef.current = null;
    setObsidianMeta({ connected: false, syncedAt: null });
    setObsidianFiles([]);
    setObsidianError('');
    setObsidianMessage('Vault desconectado. Volviste al modo local.');
  };

  const handleSaveObsidianNote = async ({
    node,
    status,
    tags,
    content,
    linkedTitles,
  }) => {
    const markdown = serializeObsidianNote({
      status,
      tipo: node.tipo,
      tags,
      content,
      linkedTitles,
      existingFrontmatter: node.frontmatter || {},
    });

    let updatedSha = node.sha;

    if ((obsidianConfig?.mode || 'github') === 'local') {
      if (!localDirHandleRef.current) {
        throw new Error(
          'Re-seleccioná tu carpeta local del Vault en Ajustes → Mente / Obsidian para guardar cambios.'
        );
      }
      const res = await writeNoteToLocalVault(
        localDirHandleRef.current,
        node.path,
        markdown
      );
      updatedSha = res.sha;
    } else {
      const res = await saveNoteToGitHub(obsidianConfig, {
        path: node.path,
        content: markdown,
        sha: node.sha,
        message: `Opus: actualizar ${node.title}`,
      });
      updatedSha = res.sha;
    }

    setObsidianFiles((prev) =>
      prev.map((f) =>
        f.path === node.path
          ? { ...f, content: markdown, sha: updatedSha }
          : f
      )
    );
    setObsidianMeta((prev) => ({
      ...prev,
      syncedAt: new Date().toISOString(),
    }));
  };

  const handleCreateObsidianNote = async ({
    title,
    folder,
    status,
    tags,
    content,
    linkedTitles,
  }) => {
    const relativePath = folder ? `${folder}/${title}.md` : `${title}.md`;
    const markdown = serializeObsidianNote({
      status,
      tags,
      content,
      linkedTitles,
    });

    let savedSha = null;
    if ((obsidianConfig?.mode || 'github') === 'local') {
      if (!localDirHandleRef.current) {
        throw new Error(
          'Re-seleccioná tu carpeta local del Vault en Ajustes → Mente / Obsidian para crear archivos.'
        );
      }
      const res = await writeNoteToLocalVault(
        localDirHandleRef.current,
        relativePath,
        markdown
      );
      savedSha = res.sha;
    } else {
      const res = await saveNoteToGitHub(obsidianConfig, {
        path: relativePath,
        content: markdown,
        sha: null,
        message: `Opus: crear ${relativePath}`,
      });
      savedSha = res.sha;
    }

    setObsidianFiles((prev) => [
      ...prev.filter((f) => f.path !== relativePath),
      { path: relativePath, sha: savedSha, content: markdown },
    ]);
    setObsidianMeta((prev) => ({
      ...prev,
      syncedAt: new Date().toISOString(),
    }));
    setToast(`Nota "${title}.md" guardada en Obsidian.`);
    return `obs::${relativePath}`;
  };

  const handleDeleteObsidianNote = async (node) => {
    if ((obsidianConfig?.mode || 'github') === 'local') {
      if (!localDirHandleRef.current) {
        throw new Error(
          'Re-seleccioná tu carpeta local del Vault en Ajustes para eliminar.'
        );
      }
      await deleteNoteFromLocalVault(localDirHandleRef.current, node.path);
    } else {
      await deleteNoteFromGitHub(obsidianConfig, {
        path: node.path,
        sha: node.sha,
        message: `Opus: eliminar ${node.path}`,
      });
    }
    setObsidianFiles((prev) => prev.filter((f) => f.path !== node.path));
    setToast(`Nota "${node.title}" eliminada.`);
  };

  const handleSaveObsidianNodePosition = (nodeId, nodePath, x, y) => {
    setObsidianNodePositions((prev) => ({
      ...prev,
      [nodePath || nodeId]: { x, y },
    }));
  };

  // Live clock tick for WorkPulse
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

  // Receive shared files, images, or receipt text via PWA Web Share Target
  useEffect(() => {
    let cancelled = false;

    async function checkSharedContent() {
      try {
        if (typeof caches !== 'undefined') {
          const cache = await caches.open('opus-share-target-v1');

          const sharedResp = await cache.match('/opus/__shared_file__');
          if (sharedResp && !cancelled) {
            const blob = await sharedResp.blob();
            const encodedName = sharedResp.headers.get('X-Shared-Filename');
            const filename = encodedName
              ? decodeURIComponent(encodedName)
              : 'macrofactor-export.xlsx';
            const sharedFile = new File([blob], filename, {
              type: blob.type || 'application/octet-stream',
            });
            await cache.delete('/opus/__shared_file__');
            setIncomingSharedFile(sharedFile);
            setStoredTab('entreno');
            setToast(`Archivo "${filename}" recibido. Sincronizando...`);
          }

          const sharedImageResp = await cache.match('/opus/__shared_image__');
          if (sharedImageResp && !cancelled) {
            const imgBlob = await sharedImageResp.blob();
            const encodedName = sharedImageResp.headers.get('X-Shared-Filename');
            const filename = encodedName
              ? decodeURIComponent(encodedName)
              : 'comprobante.png';
            const sharedImg = new File([imgBlob], filename, {
              type: imgBlob.type || 'image/png',
            });
            await cache.delete('/opus/__shared_image__');
            setIncomingSharedImage(sharedImg);
            setStoredTab('finanzas');
            setToast('Captura de comprobante recibida. Analizando con OCR...');
          }

          const sharedTextResp = await cache.match('/opus/__shared_text__');
          if (sharedTextResp && !cancelled) {
            const text = await sharedTextResp.text();
            await cache.delete('/opus/__shared_text__');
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
    if (tab === 'ajustes' && subTab) {
      setSettingsSection(subTab);
    }
    setStoredTab(tab);
  };

  const handleSaveWeeklyReviewToObsidian = async ({
    path,
    markdown,
    dateISO,
  }) => {
    const existing = obsidianFiles.find((f) => f.path === path);
    let savedSha = existing?.sha || null;

    if ((obsidianConfig?.mode || 'github') === 'local') {
      if (!localDirHandleRef.current) {
        throw new Error(
          'Re-seleccioná tu carpeta local del Vault en Ajustes → Mente / Obsidian para guardar la revisión.'
        );
      }
      const res = await writeNoteToLocalVault(
        localDirHandleRef.current,
        path,
        markdown
      );
      savedSha = res.sha;
    } else {
      const res = await saveNoteToGitHub(obsidianConfig, {
        path,
        content: markdown,
        sha: existing?.sha || null,
        message: `Opus: revisión semanal ${dateISO}`,
      });
      savedSha = res.sha;
    }

    setObsidianFiles((prev) => [
      ...prev.filter((f) => f.path !== path),
      { path, sha: savedSha, content: markdown },
    ]);
    setObsidianMeta((prev) => ({
      ...prev,
      syncedAt: new Date().toISOString(),
    }));
    setToast(`Revisión semanal guardada en Obsidian (${path}).`);
  };

  const handleSaveArchiveToObsidian = async ({ path, markdown, title }) => {
    const existing = obsidianFiles.find((f) => f.path === path);
    let savedSha = existing?.sha || null;

    if ((obsidianConfig?.mode || 'github') === 'local') {
      if (!localDirHandleRef.current) {
        throw new Error(
          'Re-seleccioná tu carpeta local del Vault en Ajustes → Mente / Obsidian para guardar la reflexión.'
        );
      }
      const res = await writeNoteToLocalVault(
        localDirHandleRef.current,
        path,
        markdown
      );
      savedSha = res.sha;
    } else {
      const res = await saveNoteToGitHub(obsidianConfig, {
        path,
        content: markdown,
        sha: existing?.sha || null,
        message: `Opus: archivar reflexión ${title}`,
      });
      savedSha = res.sha;
    }

    setObsidianFiles((prev) => [
      ...prev.filter((f) => f.path !== path),
      { path, sha: savedSha, content: markdown },
    ]);
    setObsidianMeta((prev) => ({
      ...prev,
      syncedAt: new Date().toISOString(),
    }));
    setToast(`Reflexión guardada en Obsidian (${path}).`);
  };

  // WorkPulse state transitions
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
      examId:
        prev.active.state === 'trabajo' ? prev.active.examId || null : null,
      date: toLocalISO(new Date(prev.active.startedAt)),
      startedAt: prev.active.startedAt,
      endedAt: now,
      durationSec,
    };
    return [...(prev.logs || []), newEntry];
  };

  const handleSwitchWorkState = (nextState, overrideExamId) => {
    const now = Date.now();
    setNowMs(now);
    setWorkPulse((prev) => {
      const chosenExamId =
        overrideExamId !== undefined
          ? overrideExamId || null
          : prev?.selectedExamId || null;

      if (
        prev?.active?.state === nextState &&
        (nextState !== 'trabajo' ||
          (prev.active.examId || null) === chosenExamId)
      ) {
        return prev;
      }
      const nextLogs = commitActiveInterval(prev, now);
      return {
        ...prev,
        selectedExamId: chosenExamId,
        active: {
          state: nextState,
          startedAt: now,
          examId: nextState === 'trabajo' ? chosenExamId : null,
        },
        logs: nextLogs,
      };
    });
  };

  const handleSelectWorkExam = (nextExamId) => {
    const normalized = nextExamId || null;
    const now = Date.now();
    setNowMs(now);
    setWorkPulse((prev) => {
      if (prev?.active?.state === 'trabajo') {
        if ((prev.active.examId || null) === normalized) return prev;
        const elapsed = Math.floor((now - prev.active.startedAt) / 1000);
        if (elapsed >= 2) {
          const nextLogs = commitActiveInterval(prev, now);
          return {
            ...prev,
            selectedExamId: normalized,
            active: {
              state: 'trabajo',
              startedAt: now,
              examId: normalized,
            },
            logs: nextLogs,
          };
        }
        return {
          ...prev,
          selectedExamId: normalized,
          active: {
            ...prev.active,
            examId: normalized,
          },
        };
      }
      return {
        ...prev,
        selectedExamId: normalized,
      };
    });
  };

  const handleStartStudyExam = (examId) => {
    handleSwitchWorkState('trabajo', examId);
    setStoredTab('home');
    const exam = (exams || []).find((e) => e.id === examId);
    if (exam) {
      setToast(`Foco iniciado para ${exam.subject}.`);
    }
  };

  const handleStopWorkPulse = () => {
    const now = Date.now();
    setNowMs(now);
    setWorkPulse((prev) => {
      if (!prev?.active) return prev;
      const nextLogs = commitActiveInterval(prev, now);
      return {
        ...prev,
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
    app: 'Opus',
    version: 6,
    exportedAt: new Date().toISOString(),
    data: {
      finance,
      home,
      workPulse,
      habits,
      planning,
      exams,
      weeklyReviews,
      cultureArchive,
      nightJournal,
      projects,
      radarEvents,
      trainingLogs,
      mindNodes,
      financeCategories,
      paymentMethods,
      trainingTaxonomy,
      mindCategories,
      obsidianConfig: { ...obsidianConfig, token: '' }, // omit PAT from exported backup file for safety
      obsidianNodePositions,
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
    if (Array.isArray(d.exams)) setExams(d.exams);
    if (Array.isArray(d.weeklyReviews)) setWeeklyReviews(d.weeklyReviews);
    if (Array.isArray(d.cultureArchive)) setCultureArchive(d.cultureArchive);
    if (d.nightJournal && typeof d.nightJournal === 'object')
      setNightJournal(d.nightJournal);
    if (Array.isArray(d.projects)) setProjects(d.projects);
    if (Array.isArray(d.radarEvents)) setRadarEvents(d.radarEvents);
    if (d.trainingLogs) setTrainingLogs(d.trainingLogs);
    if (Array.isArray(d.mindNodes)) setMindNodes(d.mindNodes);
    if (d.financeCategories) setFinanceCategories(d.financeCategories);
    if (Array.isArray(d.paymentMethods) && d.paymentMethods.length > 0)
      setPaymentMethods(d.paymentMethods);
    if (Array.isArray(d.trainingTaxonomy))
      setTrainingTaxonomy(d.trainingTaxonomy);
    if (d.mindCategories) setMindCategories(d.mindCategories);
    if (d.obsidianConfig) {
      setObsidianConfig((prev) => ({
        ...prev,
        ...d.obsidianConfig,
        token: prev.token || d.obsidianConfig.token || '',
      }));
    }
    if (d.obsidianNodePositions)
      setObsidianNodePositions(d.obsidianNodePositions);
    return true;
  };

  // --- Cross-Device Cloud Sync Engine (Private GitHub Repo) ---
  const buildCloudSnapshotPayload = () => ({
    app: 'Opus',
    schemaVersion: 6,
    updatedAt: new Date().toISOString(),
    deviceId: getOrCreateDeviceId(),
    deviceLabel: detectDeviceLabel(),
    data: handleExportFullBackup().data,
  });

  const applyRemoteCloudSnapshot = (snapshot, remoteSha) => {
    applyingRemoteRef.current = true;
    handleRestoreFullBackup(snapshot);
    const syncedAt = snapshot?.updatedAt || new Date().toISOString();
    setCloudSyncMeta({
      lastSyncedAt: syncedAt,
      lastSyncedSha: remoteSha || null,
      localDirtyAt: null,
    });
    setCloudConflict(null);
    setCloudSyncStatus('synced');
    setCloudSyncError('');
  };

  const runCloudSync = async ({
    mode = 'auto',
    overrideConfig = null,
    silent = false,
  } = {}) => {
    const cfg = overrideConfig || cloudSyncRef.current.config;
    const meta = cloudSyncRef.current.meta;
    if (!cfg?.repo || !cfg?.token) return false;
    if (syncInFlightRef.current) return false;

    syncInFlightRef.current = true;
    setCloudSyncStatus('syncing');
    setCloudSyncError('');
    if (!silent) setCloudSyncMessage('');

    try {
      if (mode === 'push') {
        const remote = await pullCloudSnapshot(cfg).catch(() => ({
          exists: false,
          sha: null,
        }));
        const snap = cloudSyncRef.current.buildSnapshot();
        const pushed = await pushCloudSnapshot(cfg, snap, remote?.sha || null);
        setCloudSyncMeta({
          lastSyncedAt: pushed.updatedAt,
          lastSyncedSha: pushed.sha,
          localDirtyAt: null,
        });
        setCloudConflict(null);
        setCloudSyncStatus('synced');
        if (!silent) {
          setCloudSyncMessage('Datos subidos a tu nube privada.');
          setToast('Sincronizado con la nube.');
        }
        return true;
      }

      const remote = await pullCloudSnapshot(cfg);

      if (mode === 'pull') {
        if (!remote.exists || !remote.snapshot?.data) {
          setCloudSyncStatus('synced');
          setCloudSyncMessage('Todavía no hay datos guardados en la nube.');
          return false;
        }
        applyRemoteCloudSnapshot(remote.snapshot, remote.sha);
        if (!silent) {
          setCloudSyncMessage('Datos descargados desde la nube.');
          setToast('Datos actualizados desde la nube.');
        }
        return true;
      }

      // Smart bidirectional 'auto' sync
      if (!remote.exists || !remote.snapshot?.data) {
        // First push: initialize opus-data.json in the private repo
        const snap = cloudSyncRef.current.buildSnapshot();
        const pushed = await pushCloudSnapshot(cfg, snap, null);
        setCloudSyncMeta({
          lastSyncedAt: pushed.updatedAt,
          lastSyncedSha: pushed.sha,
          localDirtyAt: null,
        });
        setCloudSyncStatus('synced');
        if (!silent) {
          setCloudSyncMessage('Nube inicializada con tus datos actuales.');
          setToast('Nube privada inicializada.');
        }
        return true;
      }

      const remoteShaChanged =
        Boolean(remote.sha) && remote.sha !== meta?.lastSyncedSha;
      const isLocalDirty = Boolean(meta?.localDirtyAt);

      if (!remoteShaChanged) {
        if (isLocalDirty) {
          const snap = cloudSyncRef.current.buildSnapshot();
          const pushed = await pushCloudSnapshot(cfg, snap, remote.sha);
          setCloudSyncMeta({
            lastSyncedAt: pushed.updatedAt,
            lastSyncedSha: pushed.sha,
            localDirtyAt: null,
          });
          setCloudSyncStatus('synced');
          if (!silent) setCloudSyncMessage('Cambios guardados en la nube.');
        } else {
          setCloudSyncMeta((prev) => ({
            ...prev,
            lastSyncedAt: prev.lastSyncedAt || new Date().toISOString(),
            lastSyncedSha: remote.sha,
          }));
          setCloudSyncStatus('synced');
          if (!silent) setCloudSyncMessage('Todo al día.');
        }
        return true;
      }

      // Remote changed since last sync
      const remoteTs = Date.parse(remote.snapshot?.updatedAt || '') || 0;
      const localTs = Date.parse(meta?.localDirtyAt || '') || 0;

      if (!isLocalDirty || remoteTs >= localTs) {
        if (isLocalDirty && meta?.lastSyncedSha && remoteTs > 0) {
          // Both devices edited offline -> let user choose safely
          setCloudConflict({
            remoteSnapshot: remote.snapshot,
            remoteSha: remote.sha,
          });
          setCloudSyncStatus('conflict');
          return false;
        }
        applyRemoteCloudSnapshot(remote.snapshot, remote.sha);
        if (!silent) {
          setCloudSyncMessage('Actualizado con cambios de tu otro dispositivo.');
          setToast('Opus sincronizado desde tu otro dispositivo.');
        }
        return true;
      }

      // Local changes are newer than remote -> push local
      const snap = cloudSyncRef.current.buildSnapshot();
      const pushed = await pushCloudSnapshot(cfg, snap, remote.sha);
      setCloudSyncMeta({
        lastSyncedAt: pushed.updatedAt,
        lastSyncedSha: pushed.sha,
        localDirtyAt: null,
      });
      setCloudSyncStatus('synced');
      if (!silent) setCloudSyncMessage('Cambios sincronizados en la nube.');
      return true;
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err?.message || 'Error al sincronizar con GitHub.');
      return false;
    } finally {
      syncInFlightRef.current = false;
    }
  };

  cloudSyncRef.current = {
    config: cloudSyncConfig,
    meta: cloudSyncMeta,
    buildSnapshot: buildCloudSnapshotPayload,
    runCloudSync,
  };

  const handleConnectCloudSync = async () => {
    setCloudSyncError('');
    setCloudSyncStatus('syncing');
    try {
      const info = await testCloudSyncRepo(cloudSyncConfig);
      const nextCfg = {
        ...cloudSyncConfig,
        enabled: true,
        repo: info.fullName,
        branch: cloudSyncConfig.branch?.trim() || info.defaultBranch || 'main',
      };
      setCloudSyncConfig(nextCfg);
      await runCloudSync({ mode: 'auto', overrideConfig: nextCfg, silent: false });
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudSyncError(err?.message || 'No se pudo conectar el repositorio.');
    }
  };

  const handlePairCloudWithCode = async (parsedConfig) => {
    const info = await testCloudSyncRepo(parsedConfig);
    const nextCfg = {
      ...parsedConfig,
      enabled: true,
      repo: info.fullName,
      branch: parsedConfig.branch || info.defaultBranch || 'main',
    };
    setCloudSyncConfig(nextCfg);
    // Reset local dirty/sha so newly paired device pulls cloud data cleanly
    setCloudSyncMeta({
      lastSyncedAt: null,
      lastSyncedSha: null,
      localDirtyAt: null,
    });
    cloudSyncRef.current.meta = {
      lastSyncedAt: null,
      lastSyncedSha: null,
      localDirtyAt: null,
    };
    await runCloudSync({ mode: 'auto', overrideConfig: nextCfg, silent: false });
  };

  const handleDisconnectCloudSync = () => {
    setCloudSyncConfig((prev) => ({ ...prev, enabled: false }));
    setCloudSyncStatus('idle');
    setCloudSyncError('');
    setCloudSyncMessage('Sincronización desconectada. Tus datos locales siguen intactos.');
    setCloudConflict(null);
  };

  // --- Supabase Offline-First Per-Key Sync (`opus_store`) ---
  const storeValuesByKey = {
    pos_finance_v1: finance,
    pos_home_v1: home,
    pos_workpulse_v1: workPulse,
    pos_habits_v1: habits,
    pos_planning_v1: planning,
    pos_exams_v1: exams,
    pos_weekly_reviews_v1: weeklyReviews,
    pos_culture_archive_v1: cultureArchive,
    pos_night_journal_v1: nightJournal,
    pos_projects_v1: projects,
    pos_radar_events_v1: radarEvents,
    pos_training_v1: trainingLogs,
    pos_mind_v1: mindNodes,
    pos_finance_categories_v1: financeCategories,
    pos_payment_methods_v1: paymentMethods,
    pos_training_taxonomy_v1: trainingTaxonomy,
    pos_mind_categories_v1: mindCategories,
    pos_obsidian_positions_v1: obsidianNodePositions,
    pos_market_quotes_v1: marketQuotes,
    pos_calendar_config_v1: calendarConfig,
  };

  const storeSettersByKey = {
    pos_finance_v1: setFinance,
    pos_home_v1: setHome,
    pos_workpulse_v1: setWorkPulse,
    pos_habits_v1: setHabits,
    pos_planning_v1: setPlanning,
    pos_exams_v1: setExams,
    pos_weekly_reviews_v1: setWeeklyReviews,
    pos_culture_archive_v1: setCultureArchive,
    pos_night_journal_v1: setNightJournal,
    pos_projects_v1: setProjects,
    pos_radar_events_v1: setRadarEvents,
    pos_training_v1: setTrainingLogs,
    pos_mind_v1: setMindNodes,
    pos_finance_categories_v1: setFinanceCategories,
    pos_payment_methods_v1: setPaymentMethods,
    pos_training_taxonomy_v1: setTrainingTaxonomy,
    pos_mind_categories_v1: setMindCategories,
    pos_obsidian_positions_v1: setObsidianNodePositions,
    pos_market_quotes_v1: setMarketQuotes,
    pos_calendar_config_v1: setCalendarConfig,
  };

  const applySupabaseRowsLocally = (toApplyLocally) => {
    const keys = Object.keys(toApplyLocally);
    if (keys.length === 0) return;

    applyingRemoteRef.current = true;
    const nextTs = readLocalKeyTimestamps();
    const nextPrev = { ...(prevStoreValuesRef.current || storeValuesByKey) };

    for (const key of keys) {
      const setter = storeSettersByKey[key];
      const entry = toApplyLocally[key];
      if (setter && entry && entry.data !== undefined) {
        setter(entry.data);
        nextPrev[key] = entry.data;
        nextTs[key] = entry.updated_at || new Date().toISOString();
      }
    }

    prevStoreValuesRef.current = nextPrev;
    writeLocalKeyTimestamps(nextTs);
  };

  const runSupabaseSync = async ({
    direction = 'merge', // 'merge' | 'pull' | 'push'
    userOverride = null,
    silent = false,
  } = {}) => {
    if (!isSupabaseConfigured || !supabase) return false;
    const activeUser = userOverride || supaRuntimeRef.current.user;
    if (!activeUser?.id) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSupaSyncStatus('idle');
      return false;
    }
    if (supaInFlightRef.current) return false;

    supaInFlightRef.current = true;
    setSupaSyncStatus('syncing');
    setSupaSyncError('');
    if (!silent) setSupaSyncMessage('');

    try {
      const { rowsByKey } =
        direction === 'push'
          ? { rowsByKey: {} }
          : await pullSupabaseStore(activeUser.id);

      const localTimestamps = readLocalKeyTimestamps();
      const { toApplyLocally, toPushRemotely } = planOfflineFirstMerge({
        localValuesByKey: supaRuntimeRef.current.storeValues,
        remoteRowsByKey: rowsByKey,
        localTimestamps,
        forceDirection: direction,
      });

      const appliedCount = Object.keys(toApplyLocally).length;
      if (appliedCount > 0) {
        applySupabaseRowsLocally(toApplyLocally);
      }

      if (toPushRemotely.length > 0) {
        const res = await upsertSupabaseStore(activeUser.id, toPushRemotely);
        const tsMap = readLocalKeyTimestamps();
        for (const item of toPushRemotely) {
          tsMap[item.key] = item.updated_at || res.updatedAt;
          supaDirtyKeysRef.current.delete(item.key);
        }
        writeLocalKeyTimestamps(tsMap);
      }

      const nowISO = new Date().toISOString();
      setSupaLastSyncedAt(nowISO);
      setSupaSyncStatus('synced');

      if (!silent) {
        if (direction === 'pull') {
          setSupaSyncMessage(
            appliedCount > 0
              ? `Se descargaron ${appliedCount} módulos desde Supabase.`
              : 'No había datos nuevos en la nube.'
          );
          setToast('Datos actualizados desde Supabase.');
        } else if (direction === 'push') {
          setSupaSyncMessage(
            `Se subieron ${toPushRemotely.length} módulos a Supabase.`
          );
          setToast('Todos los datos subidos a Supabase.');
        } else {
          setSupaSyncMessage(
            appliedCount > 0 || toPushRemotely.length > 0
              ? `Sincronizado (${appliedCount} bajados · ${toPushRemotely.length} subidos).`
              : 'Todo al día con Supabase.'
          );
          if (appliedCount > 0) {
            setToast('Opus sincronizado con tu nube de Supabase.');
          }
        }
      }
      return true;
    } catch (err) {
      setSupaSyncStatus('error');
      setSupaSyncError(err?.message || 'Error al sincronizar con Supabase.');
      return false;
    } finally {
      supaInFlightRef.current = false;
    }
  };

  const pushDirtySupabaseKeys = async () => {
    if (!isSupabaseConfigured || !supabase) return;
    const activeUser = supaRuntimeRef.current.user;
    if (!activeUser?.id) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (supaInFlightRef.current) return;

    const dirtyKeys = Array.from(supaDirtyKeysRef.current);
    if (dirtyKeys.length === 0) return;

    supaInFlightRef.current = true;
    setSupaSyncStatus('syncing');
    setSupaSyncError('');

    try {
      const tsMap = readLocalKeyTimestamps();
      const entries = dirtyKeys
        .map((key) => ({
          key,
          data: supaRuntimeRef.current.storeValues[key],
          updated_at: tsMap[key] || new Date().toISOString(),
        }))
        .filter((e) => e.data !== undefined);

      if (entries.length > 0) {
        await upsertSupabaseStore(activeUser.id, entries);
        for (const e of entries) {
          supaDirtyKeysRef.current.delete(e.key);
        }
      }

      setSupaLastSyncedAt(new Date().toISOString());
      setSupaSyncStatus('synced');
    } catch (err) {
      setSupaSyncStatus('error');
      setSupaSyncError(err?.message || 'Error al guardar en Supabase.');
    } finally {
      supaInFlightRef.current = false;
    }
  };

  const handleSignOutSupabase = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSupabaseUser(null);
    setSupaSyncStatus('idle');
    setSupaSyncError('');
    setSupaSyncMessage('');
    setToast('Sesión cerrada. Tus datos locales siguen guardados.');
  };

  supaRuntimeRef.current = {
    user: supabaseUser,
    storeValues: storeValuesByKey,
    runSupabaseSync,
    pushDirtySupabaseKeys,
  };

  // Track browser online / offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Listen to Supabase Auth session (initial load + login/logout + Magic Link callback)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data?.session?.user || null;
      setSupabaseUser(u);
      if (u) {
        supaRuntimeRef.current.runSupabaseSync({
          direction: 'merge',
          userOverride: u,
          silent: true,
        });
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        const u = session?.user || null;
        setSupabaseUser(u);
        if (event === 'SIGNED_IN' && u) {
          supaRuntimeRef.current.runSupabaseSync({
            direction: 'merge',
            userOverride: u,
            silent: false,
          });
        } else if (event === 'SIGNED_OUT') {
          setSupaSyncStatus('idle');
          setSupaSyncError('');
        }
      }
    );

    return () => {
      active = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  // Sync Supabase automatically on tab focus & online reconnect (throttled 8s)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !supabaseUser?.id) return;

    const triggerSupaCheck = () => {
      const now = Date.now();
      if (now - supaLastPullRef.current < 8000) return;
      supaLastPullRef.current = now;
      supaRuntimeRef.current.runSupabaseSync({
        direction: 'merge',
        silent: true,
      });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerSupaCheck();
    };

    window.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', triggerSupaCheck);
    return () => {
      window.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', triggerSupaCheck);
    };
  }, [supabaseUser?.id]);

  // Watch all domain states to mark changed keys & debounce background push (1.5s Supabase / 3.5s GitHub)
  useEffect(() => {
    if (!didMountSyncRef.current) {
      didMountSyncRef.current = true;
      prevStoreValuesRef.current = { ...storeValuesByKey };
      return;
    }
    if (applyingRemoteRef.current) {
      applyingRemoteRef.current = false;
      prevStoreValuesRef.current = { ...storeValuesByKey };
      return;
    }

    const nowISO = new Date().toISOString();
    const prevMap = prevStoreValuesRef.current || {};
    const changedKeys = [];
    for (const key of SYNCED_STORE_KEYS) {
      if (prevMap[key] !== storeValuesByKey[key]) {
        changedKeys.push(key);
        markLocalKeyTimestamp(key, nowISO);
        supaDirtyKeysRef.current.add(key);
      }
    }
    prevStoreValuesRef.current = { ...storeValuesByKey };

    let supaTimer = null;
    if (
      changedKeys.length > 0 &&
      isSupabaseConfigured &&
      supabase &&
      supabaseUser?.id
    ) {
      setSupaSyncStatus((cur) => (cur === 'syncing' ? cur : 'pending'));
      supaTimer = window.setTimeout(() => {
        supaRuntimeRef.current.pushDirtySupabaseKeys();
      }, 1500);
    }

    let ghTimer = null;
    setCloudSyncMeta((prev) => ({ ...prev, localDirtyAt: nowISO }));
    if (
      cloudSyncConfig?.enabled &&
      cloudSyncConfig?.autoSync !== false &&
      cloudSyncConfig?.token
    ) {
      setCloudSyncStatus((cur) => (cur === 'syncing' ? cur : 'pending'));
      ghTimer = window.setTimeout(() => {
        cloudSyncRef.current.runCloudSync({ mode: 'auto', silent: true });
      }, 3500);
    }

    return () => {
      if (supaTimer) window.clearTimeout(supaTimer);
      if (ghTimer) window.clearTimeout(ghTimer);
    };
  }, [
    finance,
    home,
    workPulse,
    habits,
    planning,
    exams,
    weeklyReviews,
    cultureArchive,
    nightJournal,
    projects,
    radarEvents,
    trainingLogs,
    mindNodes,
    financeCategories,
    paymentMethods,
    trainingTaxonomy,
    mindCategories,
    obsidianNodePositions,
    supabaseUser?.id,
  ]);

  // Auto-pull on startup, returning to tab/app, or coming back online
  useEffect(() => {
    if (
      !cloudSyncConfig?.enabled ||
      cloudSyncConfig?.autoSync === false ||
      !cloudSyncConfig?.token
    ) {
      return;
    }

    const triggerCheck = () => {
      const now = Date.now();
      if (now - lastAutoPullRef.current < 15000) return;
      lastAutoPullRef.current = now;
      cloudSyncRef.current.runCloudSync({ mode: 'auto', silent: true });
    };

    triggerCheck();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerCheck();
    };
    window.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', triggerCheck);
    return () => {
      window.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', triggerCheck);
    };
  }, [
    cloudSyncConfig?.enabled,
    cloudSyncConfig?.autoSync,
    cloudSyncConfig?.token,
    cloudSyncConfig?.repo,
  ]);

  const handleResetAllData = () => {
    setFinance(createInitialFinance());
    setHome(createInitialHome());
    setWorkPulse(createInitialWorkPulse());
    setHabits(createInitialHabits());
    setPlanning(createInitialPlanning());
    setExams(createInitialExams());
    setWeeklyReviews([]);
    setCultureArchive(createInitialCultureArchive());
    setNightJournal({});
    setProjects(createInitialProjects());
    setRadarEvents(createInitialRadarEvents());
    setTrainingLogs(createInitialTraining());
    setMindNodes(createInitialMind());
    setFinanceCategories(FINANCE_CATEGORIES);
    setPaymentMethods(WALLET_OPTIONS);
    setTrainingTaxonomy(DEFAULT_TRAINING_TAXONOMY);
    setMindCategories(MIND_CATEGORIES);
    handleDisconnectObsidian();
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

  const obsidianStateObj = {
    connected: Boolean(obsidianMeta?.connected),
    syncedAt: obsidianMeta?.syncedAt || null,
    noteCount: obsidianFiles.length,
    syncing: obsidianSyncing,
    error: obsidianError,
    lastMessage: obsidianMessage,
  };

  const supabaseSyncStateObj = {
    enabled: Boolean(isSupabaseConfigured && supabaseUser?.id),
    isOnline,
    status: supaSyncStatus,
    lastSyncedAt: supaLastSyncedAt,
    error: supaSyncError,
    lastMessage: supaSyncMessage,
  };

  const cloudSyncStateObj = {
    enabled: Boolean(cloudSyncConfig?.enabled && cloudSyncConfig?.token),
    isOnline,
    status: cloudSyncStatus,
    lastSyncedAt: cloudSyncMeta?.lastSyncedAt || null,
    error: cloudSyncError,
    lastMessage: cloudSyncMessage,
    conflict: cloudConflict,
  };

  // Unified status indicator for Sidebar & Mobile Top Bar (prefers Supabase when logged in)
  const activeSidebarSyncState = supabaseSyncStateObj.enabled
    ? supabaseSyncStateObj
    : cloudSyncStateObj;

  const handleQuickCloudSyncClick = () => {
    if (supabaseSyncStateObj.enabled) {
      if (supaSyncStatus === 'error' || !isOnline) {
        handleNavigate('ajustes', 'general');
        return;
      }
      runSupabaseSync({ direction: 'merge', silent: false });
      return;
    }
    if (
      !cloudSyncStateObj.enabled ||
      cloudSyncStatus === 'error' ||
      cloudSyncStatus === 'conflict'
    ) {
      handleNavigate('ajustes', 'general');
      return;
    }
    runCloudSync({ mode: 'auto', silent: false });
  };

  return (
    <div className="min-h-dvh bg-[#000000] text-zinc-100">
      <Navigation
        activeTab={activeTab}
        onSelectTab={handleNavigate}
        activePulseState={workPulse?.active?.state || null}
        activePulseElapsed={activePulseElapsed}
        collapsed={Boolean(sidebarCollapsed)}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        cloudSync={activeSidebarSyncState}
        onCloudSyncClick={handleQuickCloudSyncClick}
      />

      {/* Main Content Area */}
      <main
        className={`${
          sidebarCollapsed ? 'md:pl-[68px]' : 'md:pl-[220px]'
        } min-h-dvh pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-12 transition-[padding] duration-200`}
      >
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
              selectedExamId={workPulse?.selectedExamId || ''}
              onSelectWorkExam={handleSelectWorkExam}
              onStartStudyExam={handleStartStudyExam}
              exams={exams}
              radarEvents={radarEvents}
              nightJournal={nightJournal}
              setNightJournal={setNightJournal}
              habits={habits}
              onToggleHabitToday={handleToggleHabitToday}
              trainingLogs={trainingLogs}
              trainingTaxonomy={trainingTaxonomy}
              finance={finance}
              planning={planning}
              onNavigate={handleNavigate}
              onOpenWeeklyReview={() => setShowWeeklyReview(true)}
            />
          )}

          <Suspense
            fallback={
              <div className="surface-card p-6 space-y-3 animate-pulse">
                <div className="h-5 w-36 rounded-lg bg-[#16161C]" />
                <div className="h-24 w-full rounded-xl bg-[#111116]" />
                <div className="h-32 w-full rounded-xl bg-[#111116]" />
              </div>
            }
          >
            {activeTab === 'finanzas' && (
              <FinanceModule
                finance={finance}
                setFinance={setFinance}
                categories={financeCategories}
                paymentMethods={paymentMethods}
                setPaymentMethods={setPaymentMethods}
                marketQuotes={marketQuotes}
                setMarketQuotes={setMarketQuotes}
                onOpenFinanceSettings={() => handleNavigate('ajustes', 'finanzas')}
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
                exams={exams}
                setExams={setExams}
                projects={projects}
                setProjects={setProjects}
                radarEvents={radarEvents}
                setRadarEvents={setRadarEvents}
                workPulse={workPulse}
                nowMs={nowMs}
                onStartStudyExam={handleStartStudyExam}
              />
            )}

            {activeTab === 'calendario' && (
              <CalendarModule
                radarEvents={radarEvents}
                setRadarEvents={setRadarEvents}
                exams={exams}
                finance={finance}
                calendarConfig={calendarConfig}
                setCalendarConfig={setCalendarConfig}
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
                nodes={obsidianGraph ? obsidianGraph.nodes : mindNodes}
                setNodes={setMindNodes}
                categories={
                  obsidianGraph ? obsidianGraph.categories : mindCategories
                }
                folders={obsidianGraph ? obsidianGraph.folders : []}
                obsidianConnected={Boolean(obsidianMeta?.connected)}
                obsidianConfig={obsidianConfig}
                obsidianState={obsidianStateObj}
                onSyncObsidian={handleSyncObsidianActive}
                onSaveObsidianNote={handleSaveObsidianNote}
                onCreateObsidianNote={handleCreateObsidianNote}
                onDeleteObsidianNote={handleDeleteObsidianNote}
                onSaveNodePosition={handleSaveObsidianNodePosition}
                onOpenObsidianSettings={() => handleNavigate('ajustes', 'mente')}
                archiveItems={cultureArchive}
                setArchiveItems={setCultureArchive}
                onSaveArchiveToObsidian={handleSaveArchiveToObsidian}
              />
            )}

            {activeTab === 'ajustes' && (
              <SettingsModule
                key={settingsSection}
                initialSection={settingsSection}
                finance={finance}
                setFinance={setFinance}
                financeCategories={financeCategories}
                setFinanceCategories={setFinanceCategories}
                paymentMethods={paymentMethods}
                setPaymentMethods={setPaymentMethods}
                trainingTaxonomy={trainingTaxonomy}
                setTrainingTaxonomy={setTrainingTaxonomy}
                trainingLogs={trainingLogs}
                setTrainingLogs={setTrainingLogs}
                mindCategories={mindCategories}
                setMindCategories={setMindCategories}
                obsidianConfig={obsidianConfig}
                setObsidianConfig={setObsidianConfig}
                obsidianState={obsidianStateObj}
                onSyncObsidianGitHub={() => handleSyncObsidianGitHub(false)}
                onPickLocalObsidianVault={handlePickLocalObsidianVault}
                onDisconnectObsidian={handleDisconnectObsidian}
                supabaseUser={supabaseUser}
                supabaseSyncState={supabaseSyncStateObj}
                onSyncSupabaseNow={() =>
                  runSupabaseSync({ direction: 'merge', silent: false })
                }
                onForcePushSupabase={() =>
                  runSupabaseSync({ direction: 'push', silent: false })
                }
                onForcePullSupabase={() =>
                  runSupabaseSync({ direction: 'pull', silent: false })
                }
                onSignOutSupabase={handleSignOutSupabase}
                cloudSyncConfig={cloudSyncConfig}
                setCloudSyncConfig={setCloudSyncConfig}
                cloudSyncState={cloudSyncStateObj}
                onConnectCloudSync={handleConnectCloudSync}
                onSyncCloudNow={() => runCloudSync({ mode: 'auto', silent: false })}
                onForcePushCloud={() => runCloudSync({ mode: 'push', silent: false })}
                onForcePullCloud={() => runCloudSync({ mode: 'pull', silent: false })}
                onDisconnectCloudSync={handleDisconnectCloudSync}
                onPairCloudWithCode={handlePairCloudWithCode}
                onExportFullBackup={handleExportFullBackup}
                onRestoreFullBackup={handleRestoreFullBackup}
                onResetAllData={handleResetAllData}
              />
            )}
          </Suspense>
        </div>
      </main>

      {/* Discreet Global Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full border border-[#2C2C36] bg-[#121216]/95 px-4 py-2 text-xs text-zinc-100 shadow-2xl backdrop-blur-md">
          {toast}
        </div>
      )}

      {/* Weekly Review ("Ritual de Domingo") Modal */}
      {showWeeklyReview && (
        <Suspense fallback={null}>
          <WeeklyReviewModal
            isOpen={showWeeklyReview}
            onClose={() => setShowWeeklyReview(false)}
            workPulse={workPulse}
            nowMs={nowMs}
            finance={finance}
            habits={habits}
            trainingLogs={trainingLogs}
            nightJournal={nightJournal}
            obsidianConnected={Boolean(obsidianMeta?.connected)}
            obsidianFolders={obsidianGraph ? obsidianGraph.folders : []}
            onSaveToObsidian={handleSaveWeeklyReviewToObsidian}
            weeklyReviews={weeklyReviews}
            setWeeklyReviews={setWeeklyReviews}
          />
        </Suspense>
      )}

      {/* Voice Copilot Floating Button & Sheet */}
      <VoiceCopilot
        onConfirmItems={handleConfirmVoiceItems}
        financeCategories={financeCategories}
      />
    </div>
  );
}
