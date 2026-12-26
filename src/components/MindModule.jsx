import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Cloud,
  Compass,
  ExternalLink,
  Eye,
  Focus,
  Folder,
  GitBranch,
  Hash,
  Link2,
  List,
  Loader2,
  Maximize2,
  Network,
  Orbit,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import CultureArchiveSection from './CultureArchiveSection.jsx';
import { MIND_CATEGORIES, MIND_STATUSES } from '../data/initialData.js';
import {
  INTERNAL_TO_OBSIDIAN_STATUS,
  sanitizeNoteFilename,
} from '../utils/obsidianMarkdown.js';
import { buildObsidianOpenUri } from '../utils/obsidianSync.js';
import {
  buildCurvedEdgePath,
  computeClusterLayout,
  computeFitTransform,
  computeRoadmapLayout,
  computeRadialLayout,
} from '../utils/graphLayout.js';
import { formatTimeHHMM } from '../utils/marketData.js';
import { createId, getTodayISO } from '../utils/storage.js';

const CANVAS_W = 960;
const CANVAS_H = 540;

const LAYOUT_MODES = [
  { id: 'clusters', label: 'Constelaciones', icon: Sparkles },
  { id: 'radial', label: 'Órbita', icon: Orbit },
  { id: 'roadmap', label: 'Ruta de estudio', icon: GitBranch },
];

function truncateLabel(text = '', max = 22) {
  const s = String(text || '').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export default function MindModule({
  nodes,
  setNodes,
  categories = MIND_CATEGORIES,
  folders = [],
  obsidianConnected = false,
  obsidianConfig = {},
  obsidianState = {},
  onSyncObsidian,
  onSaveObsidianNote,
  onCreateObsidianNote,
  onDeleteObsidianNote,
  onSaveNodePosition,
  onOpenObsidianSettings,
  archiveItems = [],
  setArchiveItems,
  onSaveArchiveToObsidian,
}) {
  const [view, setView] = useState('graph'); // 'graph' | 'list' | 'archivo'
  const [layoutMode, setLayoutMode] = useState('clusters'); // 'clusters' | 'radial' | 'roadmap'
  const [studyGroupBy, setStudyGroupBy] = useState('folder'); // 'folder' | 'status'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [graphQuery, setGraphQuery] = useState('');
  const [localFocusOnly, setLocalFocusOnly] = useState(false);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  // Synced-mode editing state for selected note
  const [editDraft, setEditDraft] = useState(null);
  const [savingNote, setSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState(null);

  // Graph pan, zoom, manual drag overrides & smooth transition flag
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [smoothCamera, setSmoothCamera] = useState(true);
  const [draggingNodeId, setDraggingNodeId] = useState(null);
  const [manualPositions, setManualPositions] = useState({});
  const svgRef = useRef(null);
  const interactionRef = useRef(null);

  const defaultFolder = folders[0] || Object.keys(categories)[0] || '01-Notas';

  // New node form state
  const [form, setForm] = useState({
    title: '',
    folder: defaultFolder,
    customFolder: '',
    status: 'in_progress',
    tags: '',
    content: '',
    links: [],
  });

  const nodesById = useMemo(() => {
    const map = new Map();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const selectedNode = selectedId ? nodesById.get(selectedId) || null : null;

  // Keep editable draft synchronized when switching selected node
  useEffect(() => {
    if (!selectedNode) {
      setEditDraft(null);
      setNoteFeedback(null);
      return;
    }
    setEditDraft({
      title: selectedNode.title || '',
      category: selectedNode.category || selectedNode.folder || defaultFolder,
      status: selectedNode.status || 'in_progress',
      tagsText: (selectedNode.tags || []).join(', '),
      content: selectedNode.content || '',
      links: [...(selectedNode.links || [])],
    });
    setNoteFeedback(null);
  }, [selectedNode?.id]);

  // Reset category filter if selected folder disappears after Vault sync
  useEffect(() => {
    if (categoryFilter !== 'all' && !categories[categoryFilter]) {
      setCategoryFilter('all');
    }
  }, [categories, categoryFilter]);

  const visibleNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nodes.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (
        view === 'list' &&
        q &&
        !n.title.toLowerCase().includes(q) &&
        !(n.content || '').toLowerCase().includes(q) &&
        !(n.tags || []).some((t) => t.toLowerCase().includes(q)) &&
        !(n.path || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [nodes, categoryFilter, searchQuery, view]);

  const visibleIdSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  // Compute clean, collision-free layout positions + cluster halos / roadmap columns
  const layoutResult = useMemo(() => {
    if (layoutMode === 'radial') return computeRadialLayout(visibleNodes);
    if (layoutMode === 'roadmap') return computeRoadmapLayout(visibleNodes);
    return computeClusterLayout(visibleNodes, categories);
  }, [visibleNodes, categories, layoutMode]);

  // Final rendered node positions (clean layout + any active manual drags)
  const positionedNodes = useMemo(() => {
    return visibleNodes.map((n) => {
      const manual = manualPositions[n.id];
      const computed = layoutResult.positions[n.id];
      const x = manual?.x ?? computed?.x ?? n.x ?? 450;
      const y = manual?.y ?? computed?.y ?? n.y ?? 260;
      return { ...n, gx: x, gy: y };
    });
  }, [visibleNodes, layoutResult.positions, manualPositions]);

  const positionedById = useMemo(() => {
    const map = new Map();
    for (const n of positionedNodes) map.set(n.id, n);
    return map;
  }, [positionedNodes]);

  // Auto-fit viewport cleanly whenever layout mode, folder filter, or node count changes
  const fitGraphToViewport = (customPoints = null) => {
    const pts =
      customPoints ||
      positionedNodes.map((n) => ({ x: n.gx, y: n.gy }));
    setSmoothCamera(true);
    setTransform(computeFitTransform(pts, CANVAS_W, CANVAS_H, 76));
  };

  useEffect(() => {
    if (view !== 'graph') return;
    if (positionedNodes.length === 0) return;
    const pts = positionedNodes.map((n) => ({ x: n.gx, y: n.gy }));
    setSmoothCamera(true);
    setTransform(computeFitTransform(pts, CANVAS_W, CANVAS_H, 78));
  }, [layoutMode, categoryFilter, nodes.length, view]);

  // Smoothly fly camera to center a specific node
  const flyToNode = (nodeId) => {
    const target = positionedById.get(nodeId);
    if (!target) return;
    setSelectedId(nodeId);
    setShowLinkPicker(false);
    setSmoothCamera(true);
    setTransform((prev) => {
      const nextScale = Math.max(prev.scale, 1.05);
      return {
        scale: nextScale,
        x: Math.round(CANVAS_W / 2 - target.gx * nextScale),
        y: Math.round(CANVAS_H / 2 - target.gy * nextScale),
      };
    });
  };

  // In-graph search matches
  const graphMatches = useMemo(() => {
    const q = graphQuery.trim().toLowerCase();
    if (!q) return [];
    return positionedNodes
      .filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          (n.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (n.category || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [positionedNodes, graphQuery]);

  const graphMatchIdSet = useMemo(() => {
    if (!graphQuery.trim()) return null;
    return new Set(graphMatches.map((m) => m.id));
  }, [graphQuery, graphMatches]);

  // Learning status summary counts for didactic legend strip
  const statusCounts = useMemo(() => {
    let toLearn = 0;
    let inProgress = 0;
    let mastered = 0;
    for (const n of visibleNodes) {
      if (n.status === 'mastered') mastered += 1;
      else if (n.status === 'to_learn') toLearn += 1;
      else inProgress += 1;
    }
    const total = visibleNodes.length || 1;
    return {
      toLearn,
      inProgress,
      mastered,
      total: visibleNodes.length,
      masteredPct: Math.round((mastered / total) * 100),
      inProgressPct: Math.round((inProgress / total) * 100),
    };
  }, [visibleNodes]);

  // Top connected hub IDs (always show labels clearly even when zoomed out)
  const topHubIds = useMemo(() => {
    const scored = positionedNodes
      .map((n) => ({
        id: n.id,
        deg: (n.links || []).filter((id) => visibleIdSet.has(id)).length,
      }))
      .sort((a, b) => b.deg - a.deg)
      .slice(0, 8)
      .filter((x) => x.deg > 0);
    return new Set(scored.map((x) => x.id));
  }, [positionedNodes, visibleIdSet]);

  // Deduplicated undirected edges for visible nodes
  const edges = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const n of visibleNodes) {
      for (const targetId of n.links || []) {
        if (!visibleIdSet.has(targetId) || targetId === n.id) continue;
        const key =
          n.id < targetId ? `${n.id}::${targetId}` : `${targetId}::${n.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ id: key, source: n.id, target: targetId });
        }
      }
    }
    return list;
  }, [visibleNodes, visibleIdSet]);

  const focusId = hoveredId || selectedId;

  const focusNeighborSet = useMemo(() => {
    if (!focusId) return null;
    const target = nodesById.get(focusId);
    if (!target) return null;
    return new Set([focusId, ...(target.links || [])]);
  }, [focusId, nodesById]);

  const selectedNeighborSet = useMemo(() => {
    if (!selectedId) return null;
    const target = nodesById.get(selectedId);
    if (!target) return null;
    return new Set([selectedId, ...(target.links || [])]);
  }, [selectedId, nodesById]);

  // Turn off local focus automatically if selection is cleared
  useEffect(() => {
    if (!selectedId && localFocusOnly) {
      setLocalFocusOnly(false);
    }
  }, [selectedId, localFocusOnly]);

  const hoveredNodeObj = hoveredId ? positionedById.get(hoveredId) || null : null;

  const clientToWorld = (clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const vbX = ((clientX - rect.left) / rect.width) * CANVAS_W;
    const vbY = ((clientY - rect.top) / rect.height) * CANVAS_H;
    return {
      x: (vbX - transform.x) / transform.scale,
      y: (vbY - transform.y) / transform.scale,
    };
  };

  const handleCanvasPointerDown = (e) => {
    if (e.target.closest('[data-node-id]')) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setSmoothCamera(false);
    interactionRef.current = {
      type: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTx: transform.x,
      startTy: transform.y,
      moved: false,
    };
  };

  const handleNodePointerDown = (e, node) => {
    e.stopPropagation();
    svgRef.current?.setPointerCapture?.(e.pointerId);
    const world = clientToWorld(e.clientX, e.clientY);
    setDraggingNodeId(node.id);
    interactionRef.current = {
      type: 'drag-node',
      nodeId: node.id,
      nodePath: node.path,
      startClientX: e.clientX,
      startClientY: e.clientY,
      offsetX: node.gx - world.x,
      offsetY: node.gy - world.y,
      lastX: node.gx,
      lastY: node.gy,
      moved: false,
    };
  };

  const handlePointerMove = (e) => {
    const inter = interactionRef.current;
    if (!inter) return;

    const dx = e.clientX - inter.startClientX;
    const dy = e.clientY - inter.startClientY;
    if (Math.hypot(dx, dy) > 4) inter.moved = true;

    if (inter.type === 'pan') {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      const scaleY = CANVAS_H / rect.height;
      setTransform((prev) => ({
        ...prev,
        x: inter.startTx + dx * scaleX,
        y: inter.startTy + dy * scaleY,
      }));
    } else if (inter.type === 'drag-node') {
      const world = clientToWorld(e.clientX, e.clientY);
      const nextX = Math.round(world.x + inter.offsetX);
      const nextY = Math.round(world.y + inter.offsetY);
      inter.lastX = nextX;
      inter.lastY = nextY;

      setManualPositions((prev) => ({
        ...prev,
        [inter.nodeId]: { x: nextX, y: nextY },
      }));

      if (obsidianConnected) {
        onSaveNodePosition?.(inter.nodeId, inter.nodePath, nextX, nextY);
      }
    }
  };

  const handlePointerUp = () => {
    const inter = interactionRef.current;
    setDraggingNodeId(null);
    if (!inter) return;
    if (inter.type === 'drag-node' && !inter.moved) {
      setSelectedId(inter.nodeId);
      setShowLinkPicker(false);
    } else if (inter.type === 'pan' && !inter.moved) {
      setSelectedId(null);
      setShowLinkPicker(false);
    }
    interactionRef.current = null;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    setSmoothCamera(false);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setTransform((prev) => {
      const nextScale = Math.max(0.25, Math.min(2.4, prev.scale * factor));
      const cx = CANVAS_W / 2;
      const cy = CANVAS_H / 2;
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  const zoomBy = (factor) => {
    setSmoothCamera(true);
    setTransform((prev) => {
      const nextScale = Math.max(0.25, Math.min(2.4, prev.scale * factor));
      const cx = CANVAS_W / 2;
      const cy = CANVAS_H / 2;
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  const resetView = () => {
    setManualPositions({});
    const cleanPts = visibleNodes
      .map((n) => layoutResult.positions[n.id])
      .filter(Boolean);
    fitGraphToViewport(cleanPts);
  };

  // Create new node (Obsidian 2-way OR localStorage fallback)
  const handleCreateNode = async (e) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) return;

    const chosenFolder =
      form.folder === '__custom__'
        ? form.customFolder.trim() || 'Notas'
        : form.folder || defaultFolder;
    const parsedTags = form.tags
      .split(',')
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean);

    if (obsidianConnected && onCreateObsidianNote) {
      setSavingNote(true);
      try {
        const linkedTitles = form.links
          .map((id) => nodesById.get(id)?.title)
          .filter(Boolean);
        const createdId = await onCreateObsidianNote({
          title: sanitizeNoteFilename(title),
          folder: chosenFolder === 'Raíz' ? '' : chosenFolder,
          status: form.status,
          tags: parsedTags,
          content: form.content.trim(),
          linkedTitles,
        });
        setShowNewModal(false);
        setForm({
          title: '',
          folder: defaultFolder,
          customFolder: '',
          status: 'in_progress',
          tags: '',
          content: '',
          links: [],
        });
        if (createdId) setSelectedId(createdId);
      } catch (err) {
        setNoteFeedback({
          type: 'error',
          message: err?.message || 'Error al crear la nota en Obsidian.',
        });
      } finally {
        setSavingNote(false);
      }
      return;
    }

    // Local offline mode creation
    let x = 450 + Math.round((Math.random() - 0.5) * 260);
    let y = 230 + Math.round((Math.random() - 0.5) * 180);
    if (form.links.length > 0) {
      const linked = form.links.map((id) => nodesById.get(id)).filter(Boolean);
      if (linked.length > 0) {
        const avgX = linked.reduce((s, n) => s + n.x, 0) / linked.length;
        const avgY = linked.reduce((s, n) => s + n.y, 0) / linked.length;
        const angle = Math.random() * Math.PI * 2;
        x = Math.round(avgX + Math.cos(angle) * 115);
        y = Math.round(avgY + Math.sin(angle) * 95);
      }
    }

    const newId = createId('node');
    const newNode = {
      id: newId,
      title,
      category: chosenFolder,
      status: form.status,
      tags: parsedTags,
      content: form.content.trim(),
      links: [...form.links],
      x,
      y,
      updatedAt: getTodayISO(),
    };

    setNodes((prev) => [
      ...prev.map((n) =>
        form.links.includes(n.id)
          ? { ...n, links: Array.from(new Set([...(n.links || []), newId])) }
          : n
      ),
      newNode,
    ]);

    setForm({
      title: '',
      folder: defaultFolder,
      customFolder: '',
      status: 'in_progress',
      tags: '',
      content: '',
      links: [],
    });
    setShowNewModal(false);
    setSelectedId(newId);
  };

  // Save edits to selected node
  const handleSaveSelectedNote = async () => {
    if (!selectedNode || !editDraft) return;

    const parsedTags = editDraft.tagsText
      .split(',')
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean);

    if (obsidianConnected && onSaveObsidianNote) {
      setSavingNote(true);
      setNoteFeedback(null);
      try {
        const linkedTitles = (editDraft.links || [])
          .map((id) => nodesById.get(id)?.title)
          .filter(Boolean);
        await onSaveObsidianNote({
          node: selectedNode,
          status: editDraft.status,
          tags: parsedTags,
          content: editDraft.content,
          linkedTitles,
        });
        setNoteFeedback({
          type: 'success',
          message: 'Guardado en Obsidian (YAML + [[wikilinks]] actualizados).',
        });
      } catch (err) {
        setNoteFeedback({
          type: 'error',
          message: err?.message || 'No se pudo guardar en Obsidian.',
        });
      } finally {
        setSavingNote(false);
      }
      return;
    }

    // Local mode save
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id === selectedNode.id) {
          return {
            ...n,
            title: editDraft.title.trim() || n.title,
            category: editDraft.category,
            status: editDraft.status,
            tags: parsedTags,
            content: editDraft.content,
            links: editDraft.links,
            updatedAt: getTodayISO(),
          };
        }
        const shouldLink = editDraft.links.includes(n.id);
        const hasLink = (n.links || []).includes(selectedNode.id);
        if (shouldLink && !hasLink) {
          return { ...n, links: [...(n.links || []), selectedNode.id] };
        }
        if (!shouldLink && hasLink) {
          return {
            ...n,
            links: (n.links || []).filter((l) => l !== selectedNode.id),
          };
        }
        return n;
      })
    );
    setNoteFeedback({ type: 'success', message: 'Cambios guardados localmente.' });
  };

  const handleDeleteNode = async (node) => {
    if (obsidianConnected && onDeleteObsidianNote) {
      setSavingNote(true);
      try {
        await onDeleteObsidianNote(node);
        setSelectedId(null);
      } catch (err) {
        setNoteFeedback({
          type: 'error',
          message: err?.message || 'No se pudo eliminar el archivo.',
        });
      } finally {
        setSavingNote(false);
      }
      return;
    }

    setNodes((prev) =>
      prev
        .filter((n) => n.id !== node.id)
        .map((n) => ({
          ...n,
          links: (n.links || []).filter((l) => l !== node.id),
        }))
    );
    if (selectedId === node.id) setSelectedId(null);
  };

  const toggleDraftLink = (otherId) => {
    if (!editDraft) return;
    const exists = editDraft.links.includes(otherId);
    setEditDraft((prev) => ({
      ...prev,
      links: exists
        ? prev.links.filter((l) => l !== otherId)
        : [...prev.links, otherId],
    }));
  };

  const totalConnections = useMemo(() => {
    const seen = new Set();
    for (const n of nodes) {
      for (const l of n.links || []) {
        if (nodesById.has(l) && l !== n.id) {
          seen.add(n.id < l ? `${n.id}::${l}` : `${l}::${n.id}`);
        }
      }
    }
    return seen.size;
  }, [nodes, nodesById]);

  const defaultCat = Object.values(categories)[0] || MIND_CATEGORIES.facultad;
  const getCat = (id) => categories[id] || defaultCat;

  // Quick 1-tap status cycle for didactic study cards (local mode)
  const handleQuickCycleStatus = (e, node) => {
    e.stopPropagation();
    if (obsidianConnected) {
      setSelectedId(node.id);
      return;
    }
    const order = ['to_learn', 'in_progress', 'mastered'];
    const idx = order.indexOf(node.status || 'in_progress');
    const nextStatus = order[(idx + 1) % order.length];
    setNodes((prev) =>
      prev.map((n) => (n.id === node.id ? { ...n, status: nextStatus } : n))
    );
  };

  // Grouped study sections for didactic "Estudio" view
  const studyGroups = useMemo(() => {
    if (studyGroupBy === 'status') {
      const lanes = [
        {
          id: 'to_learn',
          label: 'Por aprender',
          dotClass: 'bg-zinc-400',
          items: [],
        },
        {
          id: 'in_progress',
          label: 'En progreso',
          dotClass: 'bg-amber-400',
          items: [],
        },
        {
          id: 'mastered',
          label: 'Dominado',
          dotClass: 'bg-emerald-400',
          items: [],
        },
      ];
      const byId = Object.fromEntries(lanes.map((l) => [l.id, l]));
      for (const n of visibleNodes) {
        (byId[n.status] || byId.in_progress).items.push(n);
      }
      return lanes.filter((l) => l.items.length > 0);
    }

    const map = new Map();
    for (const n of visibleNodes) {
      const cat = getCat(n.category);
      if (!map.has(cat.id)) {
        map.set(cat.id, {
          id: cat.id,
          label: cat.label,
          dotClass: cat.dotClass,
          items: [],
        });
      }
      map.get(cat.id).items.push(n);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.items.length - a.items.length
    );
  }, [visibleNodes, studyGroupBy, categories]);

  const renderDetailPanel = () => {
    if (!selectedNode || !editDraft) return null;
    const cat = getCat(selectedNode.category);
    const connectedNodes = (editDraft.links || [])
      .map((id) => nodesById.get(id))
      .filter(Boolean);
    const otherNodes = nodes.filter((n) => n.id !== selectedNode.id);

    const obsidianUri =
      obsidianConfig?.vaultName && selectedNode.path
        ? buildObsidianOpenUri(obsidianConfig.vaultName, selectedNode.path)
        : null;

    return (
      <aside className="surface-card p-5 space-y-4">
        {/* Header badges & actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
            >
              <Folder className="h-3 w-3" />
              <span>{cat.label}</span>
            </span>
            {selectedNode.path && (
              <p className="mono-num text-[10px] text-zinc-500 truncate">
                {selectedNode.path}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {obsidianUri && (
              <a
                href={obsidianUri}
                title="Abrir directamente en Obsidian"
                className="inline-flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/12 px-2 py-1 text-[11px] text-violet-300 hover:bg-violet-500/20"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Obsidian</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => handleDeleteNode(selectedNode)}
              disabled={savingNote}
              aria-label="Eliminar nodo"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setShowLinkPicker(false);
              }}
              aria-label="Cerrar panel"
              className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Title */}
        {obsidianConnected ? (
          <h3 className="text-xl text-white leading-snug">
            {selectedNode.title}
          </h3>
        ) : (
          <input
            type="text"
            value={editDraft.title}
            onChange={(e) =>
              setEditDraft((p) => ({ ...p, title: e.target.value }))
            }
            className="font-title w-full bg-transparent text-xl text-white outline-none border-b border-transparent focus:border-[#2C2C36] pb-1"
          />
        )}

        {/* YAML Status 1-tap selector */}
        <div className="space-y-1">
          <span className="mono-num text-[10px] text-zinc-500">
            estado: {INTERNAL_TO_OBSIDIAN_STATUS[editDraft.status] || 'en-progreso'}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {Object.values(MIND_STATUSES).map((st) => {
              const active = editDraft.status === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setEditDraft((p) => ({ ...p, status: st.id }))}
                  className={`rounded-xl border py-1.5 px-2 text-[11px] transition-colors cursor-pointer ${
                    active
                      ? `${st.badgeClass} font-medium`
                      : 'border-[#1E1E24] bg-[#08080A] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* YAML Tags */}
        <div className="space-y-1">
          <label className="flex items-center gap-1 text-[11px] text-zinc-500">
            <Hash className="h-3 w-3" />
            <span>Tags YAML (separados por coma)</span>
          </label>
          <input
            type="text"
            value={editDraft.tagsText}
            onChange={(e) =>
              setEditDraft((p) => ({ ...p, tagsText: e.target.value }))
            }
            placeholder="ej. parcial, resumen, grappling"
            className="w-full rounded-xl border border-[#1E1E24] bg-[#070709] px-3 py-1.5 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 outline-none focus:border-zinc-500"
          />
        </div>

        {/* Markdown Content */}
        <div className="space-y-1.5">
          <label className="text-xs text-zinc-500">
            Contenido Markdown (soporta [[wikilinks]])
          </label>
          <textarea
            rows={6}
            value={editDraft.content}
            onChange={(e) =>
              setEditDraft((p) => ({ ...p, content: e.target.value }))
            }
            placeholder="Escribí tus apuntes en Markdown... Podés vincular usando [[Nombre de nota]]."
            className="w-full resize-none rounded-xl border border-[#1E1E24] bg-[#070709] p-3 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 leading-relaxed outline-none focus:border-zinc-500"
          />
        </div>

        {/* Connections ([[wikilinks]]) */}
        <div className="space-y-2.5 pt-1 border-t border-[#18181E]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs text-zinc-400">
              <Link2 className="h-3.5 w-3.5 text-zinc-500" />
              Wikilinks ({connectedNodes.length})
            </span>
            <button
              type="button"
              onClick={() => setShowLinkPicker((v) => !v)}
              className="text-[11px] text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              {showLinkPicker ? 'Listo' : 'Vincular nodos'}
            </button>
          </div>

          {!showLinkPicker ? (
            connectedNodes.length === 0 ? (
              <p className="text-xs text-zinc-600">
                Sin conexiones [[wikilink]] todavía.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {connectedNodes.map((cn) => {
                  const cMeta = getCat(cn.category);
                  return (
                    <button
                      key={cn.id}
                      type="button"
                      onClick={() => flyToNode(cn.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#24242C] bg-[#111115] px-2.5 py-1 text-xs text-zinc-200 hover:border-zinc-500 transition-colors cursor-pointer"
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${cMeta.dotClass}`}
                      />
                      <span>{cn.title}</span>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
              {otherNodes.map((other) => {
                const linked = editDraft.links.includes(other.id);
                const oMeta = getCat(other.category);
                return (
                  <button
                    key={other.id}
                    type="button"
                    onClick={() => toggleDraftLink(other.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                      linked
                        ? 'border-white/30 bg-[#18181F] text-white'
                        : 'border-[#1C1C22] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${oMeta.dotClass}`}
                      />
                      <span className="truncate">{other.title}</span>
                    </span>
                    {linked && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-white" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Save back to Obsidian / Local */}
        <div className="space-y-2 pt-2 border-t border-[#18181E]">
          <button
            type="button"
            disabled={savingNote}
            onClick={handleSaveSelectedNote}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-medium text-black hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {savingNote ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>
              {obsidianConnected
                ? 'Guardar cambios en Obsidian'
                : 'Guardar cambios'}
            </span>
          </button>

          {noteFeedback && (
            <p
              className={`text-[11px] ${
                noteFeedback.type === 'error'
                  ? 'text-rose-300'
                  : 'text-emerald-300'
              }`}
            >
              {noteFeedback.message}
            </p>
          )}
        </div>
      </aside>
    );
  };

  return (
    <div className="space-y-4">
      {/* Clean Mobile-First Header */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-white">Mente</h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5 truncate">
            {obsidianConnected
              ? obsidianConfig?.mode === 'local'
                ? obsidianConfig?.vaultName || 'Obsidian local'
                : obsidianConfig?.repo
              : 'Mapa de conocimiento'}{' '}
            · <span className="mono-num text-zinc-300">{nodes.length}</span>{' '}
            notas ·{' '}
            <span className="mono-num text-zinc-300">{totalConnections}</span>{' '}
            vínculos ·{' '}
            <span className="mono-num text-emerald-300">
              {statusCounts.masteredPct}%
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {obsidianConnected && (
            <button
              type="button"
              disabled={obsidianState?.syncing}
              onClick={onSyncObsidian}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#22222C] bg-[#0C0C0E] px-2.5 py-2 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
              title="Sincronizar notas .md desde Obsidian"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-emerald-400 ${
                  obsidianState?.syncing ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">
                {obsidianState?.syncing
                  ? 'Sync...'
                  : obsidianState?.syncedAt
                  ? formatTimeHHMM(obsidianState.syncedAt)
                  : 'Sync'}
              </span>
            </button>
          )}

          {view !== 'archivo' && (
            <button
              type="button"
              onClick={() => {
                setForm((p) => ({ ...p, folder: defaultFolder }));
                setShowNewModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-medium text-black transition-opacity hover:opacity-90 active:scale-[0.98] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.4} />
              <span>Nueva nota</span>
            </button>
          )}
        </div>
      </header>

      {/* Clean Underlined Sub-Tabs (matches Finanzas & Foco) */}
      <div className="border-b border-[#1C1C20]">
        <div className="flex items-center gap-6">
          {[
            { id: 'graph', label: 'Mapa', icon: Network },
            { id: 'list', label: 'Estudio', icon: List },
            { id: 'archivo', label: 'Archivo', icon: BookMarked },
          ].map((t) => {
            const Icon = t.icon;
            const active = view === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setView(t.id)}
                className={`relative pb-3 inline-flex items-center gap-1.5 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'text-white font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-white" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 3: Archivo / Cultura + Journal */}
      {view === 'archivo' && (
        <CultureArchiveSection
          items={archiveItems}
          setItems={setArchiveItems}
          obsidianConnected={obsidianConnected}
          obsidianFolders={folders}
          onSaveArchiveToObsidian={onSaveArchiveToObsidian}
        />
      )}

      {/* Discreet Compact Obsidian Prompt (when offline) */}
      {view !== 'archivo' && !obsidianConnected && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#1B1B22] bg-[#0A0A0D] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs text-zinc-400 min-w-0">
            <Cloud className="h-3.5 w-3.5 text-violet-400 shrink-0" />
            <span className="truncate">
              Modo local · Conectá Obsidian para leer tu Vault real
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenObsidianSettings}
            className="inline-flex items-center gap-1 shrink-0 rounded-lg border border-[#2A2A34] bg-[#141418] px-2.5 py-1 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
          >
            <Settings className="h-3 w-3" />
            <span>Conectar</span>
          </button>
        </div>
      )}

      {view !== 'archivo' && obsidianState?.error && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {obsidianState.error}
        </div>
      )}

      {/* Single-Row Scrollable Folder Filter Strip (zero clutter on mobile!) */}
      {view !== 'archivo' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-white text-black font-medium'
                : 'border border-[#1C1C20] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Todas ({nodes.length})
          </button>
          {Object.values(categories).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                categoryFilter === cat.id
                  ? 'border border-[#30303B] bg-[#181820] text-white font-medium'
                  : 'border border-[#1C1C20] bg-[#0C0C0E] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`} />
              <span>{cat.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* VIEW 1: Organized, Animated, Didactic Neural Graph */}
      {view === 'graph' && (
        <div className="space-y-3">
          {/* Didactic Graph Control Bar (clean 2-row on mobile, 1-row on desktop) */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-[#1C1C20] bg-[#0C0C0E] p-2.5 sm:px-3.5">
            {/* 3 Layout Modes */}
            <div className="grid grid-cols-3 sm:flex sm:items-center gap-1 rounded-xl bg-[#070709] p-1 border border-[#18181E]">
              {LAYOUT_MODES.map((m) => {
                const Icon = m.icon;
                const active = layoutMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setLayoutMode(m.id);
                      setManualPositions({});
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1C1C24] text-white font-medium'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* In-graph Search + Local Focus + Labels Toggle + Auto-Arrange */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="relative flex-1 sm:flex-initial sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={graphQuery}
                  onChange={(e) => setGraphQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && graphMatches.length > 0) {
                      e.preventDefault();
                      flyToNode(graphMatches[0].id);
                      setGraphQuery('');
                    }
                    if (e.key === 'Escape') setGraphQuery('');
                  }}
                  placeholder="Ir a un concepto..."
                  className="w-full rounded-xl border border-[#22222A] bg-[#070709] pl-8 pr-7 py-1.5 text-base sm:text-xs text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
                {graphQuery && (
                  <button
                    type="button"
                    onClick={() => setGraphQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}

                {graphQuery.trim() && graphMatches.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-xl border border-[#262632] bg-[#0C0C0E]/95 p-1 shadow-2xl backdrop-blur-md">
                    {graphMatches.map((m) => {
                      const c = getCat(m.category);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            flyToNode(m.id);
                            setGraphQuery('');
                          }}
                          className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-200 hover:bg-[#1A1A22] cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${c.dotClass}`}
                            />
                            <span className="truncate">{m.title}</span>
                          </span>
                          <span className="text-[10px] text-zinc-500 shrink-0">
                            {c.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {selectedNode && (
                <button
                  type="button"
                  onClick={() => setLocalFocusOnly((v) => !v)}
                  title="Aislar solo este nodo y sus conexiones directas"
                  className={`inline-flex items-center gap-1.5 rounded-xl border p-2 sm:px-2.5 sm:py-1.5 text-xs transition-colors cursor-pointer shrink-0 ${
                    localFocusOnly
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300 font-medium'
                      : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Focus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Solo vecinos</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAllLabels((v) => !v)}
                title="Mostrar u ocultar todos los títulos en el mapa"
                className={`inline-flex items-center gap-1.5 rounded-xl border p-2 sm:px-2.5 sm:py-1.5 text-xs transition-colors cursor-pointer shrink-0 ${
                  showAllLabels
                    ? 'border-white/30 bg-[#1B1B22] text-white font-medium'
                    : 'border-[#22222A] bg-[#08080A] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Títulos</span>
              </button>

              <button
                type="button"
                onClick={resetView}
                title="Reordenar nodos y encuadrar toda la red"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#22222A] bg-[#08080A] p-2 sm:px-2.5 sm:py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer shrink-0"
              >
                <Compass className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ordenar</span>
              </button>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-4 ${
              selectedNode ? 'lg:grid-cols-12' : ''
            }`}
          >
            <div
              className={`relative overflow-hidden rounded-2xl border border-[#1C1C20] bg-[#060608] ${
                selectedNode ? 'lg:col-span-8' : ''
              }`}
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(255,255,255,0.055) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            >
              {/* Subtle top-left mode hint */}
              <div className="pointer-events-none absolute top-3 left-3.5 z-10 hidden sm:flex items-center gap-2">
                <span className="rounded-lg border border-[#1E1E26] bg-[#0C0C0E]/85 px-2.5 py-1 text-[11px] text-zinc-400 backdrop-blur-sm">
                  {layoutMode === 'clusters'
                    ? 'Islas ordenadas por carpeta · Tocá un nodo para explorar sus sinapsis'
                    : layoutMode === 'radial'
                    ? 'Nodos con más conexiones al centro · Conceptos periféricos afuera'
                    : 'Progreso visual de aprendizaje: Por aprender → En progreso → Dominado'}
                </span>
              </div>

              {/* Hover Floating Didactic Preview Card */}
              {hoveredNodeObj && hoveredNodeObj.id !== selectedId && (
                <div className="pointer-events-none absolute bottom-3 left-3.5 z-20 max-w-xs rounded-2xl border border-[#262632] bg-[#0C0C0E]/92 px-3.5 py-2.5 shadow-2xl backdrop-blur-md space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        getCat(hoveredNodeObj.category).dotClass
                      }`}
                    />
                    <span className="text-[10px] text-zinc-400">
                      {getCat(hoveredNodeObj.category).label}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="mono-num text-[10px] text-zinc-400">
                      {(hoveredNodeObj.links || []).filter((l) =>
                        visibleIdSet.has(l)
                      ).length}{' '}
                      conexiones
                    </span>
                  </div>
                  <p className="font-title text-base text-white leading-snug">
                    {hoveredNodeObj.title}
                  </p>
                  {hoveredNodeObj.content && (
                    <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">
                      {hoveredNodeObj.content}
                    </p>
                  )}
                </div>
              )}

              {/* Zoom & Fit Controls */}
              <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1 rounded-xl border border-[#22222A] bg-[#0C0C0E]/90 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => zoomBy(1.22)}
                  aria-label="Acercar"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#1A1A22] hover:text-white cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => zoomBy(0.82)}
                  aria-label="Alejar"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#1A1A22] hover:text-white cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => fitGraphToViewport()}
                  aria-label="Encuadrar red"
                  title="Encuadrar toda la red"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#1A1A22] hover:text-white cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <svg
                ref={svgRef}
                viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheel}
                className="h-[340px] sm:h-[460px] lg:h-[530px] w-full select-none touch-none cursor-grab active:cursor-grabbing"
              >
                <defs>
                  <filter
                    id="opus-node-glow"
                    x="-40%"
                    y="-40%"
                    width="180%"
                    height="180%"
                  >
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                <g
                  style={{
                    transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
                    transformOrigin: '0 0',
                    transition: smoothCamera
                      ? 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : 'none',
                  }}
                >
                  {/* Layer 1: Cluster Halos (Constelaciones) OR Orbit Rings (Órbita) */}
                  {!localFocusOnly &&
                    layoutResult.halos.map((halo) => (
                      <g
                        key={halo.id}
                        style={{ pointerEvents: 'none' }}
                      >
                        <circle
                          cx={halo.cx}
                          cy={halo.cy}
                          r={halo.r}
                          fill={halo.isOrbitGuide ? 'none' : halo.hex}
                          fillOpacity={halo.isOrbitGuide ? 0 : 0.035}
                          stroke={halo.hex}
                          strokeOpacity={halo.isOrbitGuide ? 0.2 : 0.22}
                          strokeWidth={1.1}
                          strokeDasharray={halo.isOrbitGuide ? '4 6' : '3 5'}
                        />
                        <text
                          x={halo.cx}
                          y={halo.cy - halo.r - 10}
                          textAnchor="middle"
                          fill={halo.isOrbitGuide ? '#71717a' : halo.hex}
                          fillOpacity={0.88}
                          fontSize={halo.isOrbitGuide ? '11' : '13.5'}
                          style={{
                            fontFamily: halo.isOrbitGuide
                              ? 'var(--font-sans)'
                              : 'var(--font-display)',
                            fontStyle: halo.isOrbitGuide ? 'normal' : 'italic',
                            fontWeight: 500,
                          }}
                        >
                          {halo.label}
                          {!halo.isOrbitGuide ? ` (${halo.count})` : ''}
                        </text>
                      </g>
                    ))}

                  {/* Layer 1b: Roadmap Columns (Ruta de estudio) */}
                  {!localFocusOnly &&
                    layoutResult.columns.map((col) => (
                      <g key={col.id} style={{ pointerEvents: 'none' }}>
                        <rect
                          x={col.x}
                          y={col.y}
                          width={col.width}
                          height={col.height}
                          rx={20}
                          fill={col.hex}
                          fillOpacity={0.03}
                          stroke={col.hex}
                          strokeOpacity={0.22}
                          strokeWidth={1.2}
                          strokeDasharray="4 5"
                        />
                        <text
                          x={col.x + col.width / 2}
                          y={col.y + 28}
                          textAnchor="middle"
                          fill={col.hex}
                          fontSize="15"
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontStyle: 'italic',
                            fontWeight: 500,
                          }}
                        >
                          {col.label} ({col.count})
                        </text>
                        <text
                          x={col.x + col.width / 2}
                          y={col.y + 45}
                          textAnchor="middle"
                          fill="#71717a"
                          fontSize="10.5"
                          style={{ fontFamily: 'var(--font-sans)' }}
                        >
                          {col.subtitle}
                        </text>
                      </g>
                    ))}

                  {/* Layer 2: Curved Organic Synapses + Animated Active Pulses */}
                  {edges.map((edge, idx) => {
                    const a = positionedById.get(edge.source);
                    const b = positionedById.get(edge.target);
                    if (!a || !b) return null;

                    if (
                      localFocusOnly &&
                      selectedNeighborSet &&
                      !(
                        selectedNeighborSet.has(edge.source) &&
                        selectedNeighborSet.has(edge.target)
                      )
                    ) {
                      return null;
                    }

                    const isHighlighted =
                      focusId &&
                      (edge.source === focusId || edge.target === focusId);
                    const isDimmed =
                      (focusId && !isHighlighted) ||
                      (graphMatchIdSet &&
                        !graphMatchIdSet.has(edge.source) &&
                        !graphMatchIdSet.has(edge.target));

                    const bendSign = idx % 2 === 0 ? 1 : -1;
                    const pathD = buildCurvedEdgePath(
                      a.gx,
                      a.gy,
                      b.gx,
                      b.gy,
                      bendSign
                    );
                    const accentHex = isHighlighted
                      ? getCat(
                          edge.source === focusId ? a.category : b.category
                        ).hex
                      : '#2c2c38';

                    return (
                      <g key={edge.id}>
                        <path
                          d={pathD}
                          fill="none"
                          stroke={isHighlighted ? accentHex : '#2a2a36'}
                          strokeWidth={isHighlighted ? 1.8 : 1}
                          strokeOpacity={
                            isDimmed ? 0.1 : isHighlighted ? 0.65 : 0.42
                          }
                          style={{
                            transition:
                              'stroke-opacity 220ms ease, stroke 220ms ease',
                          }}
                        />

                        {isHighlighted && (
                          <>
                            <path
                              d={pathD}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth={1.6}
                              strokeOpacity={0.7}
                              className="neural-synapse-active"
                            />
                            <circle
                              r="2.6"
                              fill="#ffffff"
                              filter="url(#opus-node-glow)"
                            >
                              <animateMotion
                                dur={`${1.6 + (idx % 3) * 0.35}s`}
                                repeatCount="indefinite"
                                path={pathD}
                              />
                            </circle>
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Layer 3: Animated Nodes */}
                  {positionedNodes.map((node) => {
                    if (
                      localFocusOnly &&
                      selectedNeighborSet &&
                      !selectedNeighborSet.has(node.id)
                    ) {
                      return null;
                    }

                    const cat = getCat(node.category);
                    const degree = (node.links || []).filter((l) =>
                      visibleIdSet.has(l)
                    ).length;
                    const radius = Math.min(18, 9 + degree * 1.45);
                    const isSelected = selectedId === node.id;
                    const isHovered = hoveredId === node.id;
                    const isMatch = graphMatchIdSet?.has(node.id);
                    const isNeighbor =
                      focusNeighborSet && focusNeighborSet.has(node.id);

                    const isDimmed =
                      (focusNeighborSet && !isNeighbor) ||
                      (graphMatchIdSet && !isMatch);

                    // Clean Level-Of-Detail label visibility (no text soup!)
                    const shouldShowLabel =
                      showAllLabels ||
                      isSelected ||
                      isHovered ||
                      isMatch ||
                      (focusId && isNeighbor) ||
                      positionedNodes.length <= 18 ||
                      transform.scale >= 0.88 ||
                      topHubIds.has(node.id);

                    const displayTitle =
                      isSelected || isHovered
                        ? node.title
                        : truncateLabel(node.title, 20);

                    const isBeingDragged = draggingNodeId === node.id;

                    return (
                      <g
                        key={node.id}
                        data-node-id={node.id}
                        onPointerDown={(e) => handleNodePointerDown(e, node)}
                        onPointerEnter={() => setHoveredId(node.id)}
                        onPointerLeave={() =>
                          setHoveredId((cur) => (cur === node.id ? null : cur))
                        }
                        style={{
                          transform: `translate(${node.gx}px, ${node.gy}px)`,
                          opacity: isDimmed ? 0.16 : 1,
                          transition: isBeingDragged
                            ? 'opacity 180ms ease'
                            : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                        }}
                        className="cursor-pointer"
                      >
                        {/* Sonar pulse ring when selected */}
                        {isSelected && (
                          <circle
                            r={radius + 6}
                            fill="none"
                            stroke={cat.hex}
                            strokeWidth={1.6}
                            className="neural-sonar-ring"
                          />
                        )}

                        {/* Soft ambient glow */}
                        <circle
                          r={radius + (isSelected || isHovered || isMatch ? 11 : 6)}
                          fill={cat.hex}
                          className={
                            isSelected || topHubIds.has(node.id)
                              ? 'neural-halo-breathe'
                              : ''
                          }
                          fillOpacity={
                            isSelected || isMatch
                              ? 0.28
                              : isHovered
                              ? 0.2
                              : 0.09
                          }
                        />

                        {/* Learning status outer ring */}
                        {node.status === 'mastered' && (
                          <circle
                            r={radius + 4}
                            fill="none"
                            stroke="#34D399"
                            strokeOpacity={0.7}
                            strokeWidth={1.3}
                          />
                        )}
                        {node.status === 'to_learn' && (
                          <circle
                            r={radius + 4}
                            fill="none"
                            stroke="#71717a"
                            strokeOpacity={0.55}
                            strokeWidth={1.15}
                            strokeDasharray="3 3"
                          />
                        )}

                        {/* Main node body */}
                        <circle
                          r={radius}
                          fill="#0B0B0E"
                          stroke={isSelected || isMatch ? '#ffffff' : cat.hex}
                          strokeWidth={isSelected || isMatch ? 2.4 : 1.8}
                          filter={
                            isSelected || isHovered
                              ? 'url(#opus-node-glow)'
                              : undefined
                          }
                        />
                        <circle
                          r={Math.max(3, radius * 0.36)}
                          fill={isSelected ? '#ffffff' : cat.hex}
                        />

                        {/* Clean readable label */}
                        {shouldShowLabel && (
                          <text
                            y={radius + 16}
                            textAnchor="middle"
                            fill={
                              isSelected || isHovered || isMatch
                                ? '#ffffff'
                                : '#d4d4d8'
                            }
                            fontSize={isSelected || isHovered ? '12.5' : '11'}
                            fontWeight={
                              isSelected || isHovered || isMatch ? '600' : '400'
                            }
                            style={{
                              fontFamily: 'var(--font-sans)',
                              paintOrder: 'stroke',
                              stroke: '#060608',
                              strokeWidth: 4.5,
                              strokeLinejoin: 'round',
                              pointerEvents: 'none',
                            }}
                          >
                            {displayTitle}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>

            {/* Desktop Side Inspector */}
            {selectedNode && (
              <div className="hidden lg:block lg:col-span-4">
                {renderDetailPanel()}
              </div>
            )}
          </div>

          {/* Didactic Legend & Learning Progress Strip */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#19191F] bg-[#0A0A0D] px-4 py-3 text-[11px] text-zinc-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-emerald-400 bg-emerald-400/20" />
                <span>
                  Dominado{' '}
                  <strong className="mono-num text-zinc-200">
                    {statusCounts.mastered}
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-amber-400/70 bg-amber-400/15" />
                <span>
                  En progreso{' '}
                  <strong className="mono-num text-zinc-200">
                    {statusCounts.inProgress}
                  </strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-dashed border-zinc-500" />
                <span>
                  Por aprender{' '}
                  <strong className="mono-num text-zinc-200">
                    {statusCounts.toLearn}
                  </strong>
                </span>
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="mono-num text-zinc-400">
                Dominio {statusCounts.masteredPct}%
              </span>
              <div className="flex h-1.5 w-28 overflow-hidden rounded-full bg-[#18181E] gap-[1px]">
                <div
                  style={{ width: `${statusCounts.masteredPct}%` }}
                  className="bg-emerald-400 transition-all duration-300"
                />
                <div
                  style={{ width: `${statusCounts.inProgressPct}%` }}
                  className="bg-amber-400/75 transition-all duration-300"
                />
              </div>
            </div>
          </div>

          {/* Mobile Didactic Topic Deck below canvas (1-tap exploration without pinching!) */}
          <div className="lg:hidden space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <p className="text-xs font-medium text-zinc-300">
                Explorar conceptos ({visibleNodes.length})
              </p>
              <span className="text-[11px] text-zinc-500">
                Tocá para abrir y ver conexiones
              </span>
            </div>
            <div className="space-y-2">
              {visibleNodes.map((node) => {
                const cat = getCat(node.category);
                const st =
                  MIND_STATUSES[node.status] || MIND_STATUSES.in_progress;
                const linkCount = (node.links || []).filter((id) =>
                  visibleIdSet.has(id)
                ).length;

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => flyToNode(node.id)}
                    className="w-full surface-card px-4 py-3 text-left flex items-center justify-between gap-3 active:scale-[0.99] transition-all cursor-pointer"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${cat.dotClass}`}
                        />
                        <p className="text-sm font-medium text-zinc-100 truncate">
                          {node.title}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 pl-4">
                        <span>{cat.label}</span>
                        <span>·</span>
                        <span className="mono-num">
                          {linkCount}{' '}
                          {linkCount === 1 ? 'vínculo' : 'vínculos'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${st.badgeClass}`}
                    >
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: Didactic Study Board (Grouped by Folder or Learning Stage) */}
      {view === 'list' && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            selectedNode ? 'lg:grid-cols-12' : ''
          }`}
        >
          <div className={`space-y-4 ${selectedNode ? 'lg:col-span-8' : ''}`}>
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar conceptos, #tags o contenido..."
                  className="w-full rounded-xl border border-[#1C1C20] bg-[#0C0C0E] pl-10 pr-4 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
                />
              </div>

              <div className="inline-flex items-center self-start sm:self-auto rounded-xl border border-[#1E1E26] bg-[#0A0A0D] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setStudyGroupBy('folder')}
                  className={`rounded-lg px-3 py-1 transition-colors cursor-pointer ${
                    studyGroupBy === 'folder'
                      ? 'bg-[#1B1B22] text-white font-medium'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Por carpeta
                </button>
                <button
                  type="button"
                  onClick={() => setStudyGroupBy('status')}
                  className={`rounded-lg px-3 py-1 transition-colors cursor-pointer ${
                    studyGroupBy === 'status'
                      ? 'bg-[#1B1B22] text-white font-medium'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Por dominio
                </button>
              </div>
            </div>

            {studyGroups.length === 0 ? (
              <div className="surface-card p-8 text-center text-sm text-zinc-500">
                No se encontraron notas para este filtro.
              </div>
            ) : (
              <div className="space-y-5">
                {studyGroups.map((group) => (
                  <div key={group.id} className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-base text-zinc-200 flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${group.dotClass}`}
                        />
                        <span>{group.label}</span>
                        <span className="mono-num text-xs text-zinc-500 not-italic font-sans">
                          ({group.items.length})
                        </span>
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {group.items.map((node) => {
                        const cat = getCat(node.category);
                        const st =
                          MIND_STATUSES[node.status] ||
                          MIND_STATUSES.in_progress;
                        const active = selectedId === node.id;
                        const linkedNodes = (node.links || [])
                          .map((id) => nodesById.get(id))
                          .filter(Boolean);

                        return (
                          <div
                            key={node.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              setSelectedId(node.id);
                              setShowLinkPicker(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                setSelectedId(node.id);
                                setShowLinkPicker(false);
                              }
                            }}
                            className={`surface-card p-4 text-left space-y-2.5 transition-all cursor-pointer ${
                              active
                                ? 'border-white/40 bg-[#121217]'
                                : 'hover:border-[#2C2C36]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${cat.badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`}
                                />
                                {cat.label}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => handleQuickCycleStatus(e, node)}
                                title={
                                  obsidianConnected
                                    ? 'Abrir para cambiar estado'
                                    : 'Tocá para avanzar estado de dominio'
                                }
                                className={`rounded-full border px-2 py-0.5 text-[10px] transition-opacity hover:opacity-80 cursor-pointer ${st.badgeClass}`}
                              >
                                {st.label}
                              </button>
                            </div>

                            <div>
                              <h3 className="text-base text-white">
                                {node.title}
                              </h3>
                              <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                                {node.content || 'Sin apuntes todavía.'}
                              </p>
                            </div>

                            {linkedNodes.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {linkedNodes.slice(0, 3).map((ln) => (
                                  <button
                                    key={ln.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedId(ln.id);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#22222C] bg-[#0A0A0E] px-1.5 py-0.5 text-[10px] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200 cursor-pointer"
                                  >
                                    <Link2 className="h-2.5 w-2.5" />
                                    <span className="truncate max-w-[120px]">
                                      {ln.title}
                                    </span>
                                  </button>
                                ))}
                                {linkedNodes.length > 3 && (
                                  <span className="mono-num text-[10px] text-zinc-500 self-center pl-1">
                                    +{linkedNodes.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {selectedNode && (
            <div className="hidden lg:block lg:col-span-4">
              {renderDetailPanel()}
            </div>
          )}
        </div>
      )}

      {/* Mobile Slide-Up Inspector Bottom Sheet (when tapping any node on phone/tablet) */}
      {selectedNode && view !== 'archivo' && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm"
          onClick={() => {
            setSelectedId(null);
            setShowLinkPicker(false);
          }}
        >
          <div
            className="w-full max-h-[88dvh] overflow-y-auto rounded-t-2xl border-t border-[#24242E] bg-[#0C0C0E] pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderDetailPanel()}
          </div>
        </div>
      )}

      {/* Modal: + Nuevo nodo (Writes .md + YAML + [[wikilinks]] to Obsidian or Local) */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowNewModal(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[#24242C] bg-[#0C0C0E] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#1A1A20] px-5 py-4">
              <div>
                <h3 className="text-lg text-white">Nuevo nodo</h3>
                {obsidianConnected && (
                  <p className="text-[11px] text-emerald-400 mt-0.5">
                    Se creará como archivo .md en tu Vault de Obsidian
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateNode}
              className="flex-1 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4"
            >
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Título de la nota
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Regresión lineal, Escapes de espalda..."
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Carpeta destino
                  </label>
                  <select
                    value={form.folder}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, folder: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    {Object.values(categories).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                    {obsidianConnected && (
                      <>
                        <option value="Raíz">Raíz del Vault</option>
                        <option value="__custom__">+ Nueva carpeta...</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Estado YAML
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    <option value="to_learn">Por aprender (por-aprender)</option>
                    <option value="in_progress">En progreso (en-progreso)</option>
                    <option value="mastered">Dominado (dominado)</option>
                  </select>
                </div>
              </div>

              {form.folder === '__custom__' && (
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Nombre de la nueva carpeta
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. 05-Proyectos"
                    value={form.customFolder}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, customFolder: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Tags YAML (opcionales, separados por coma)
                </label>
                <input
                  type="text"
                  placeholder="ej. facultad, estadistica, parcial"
                  value={form.tags}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, tags: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Contenido Markdown
                </label>
                <textarea
                  rows={4}
                  placeholder="Ideas clave, definiciones, reglas técnicas o fuentes..."
                  value={form.content}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, content: e.target.value }))
                  }
                  className="w-full resize-none rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
              </div>

              {nodes.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs text-zinc-400">
                    Vincular con nodos existentes — genera [[wikilinks]] (
                    {form.links.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border border-[#1C1C22] bg-[#060608]">
                    {nodes.map((existing) => {
                      const selected = form.links.includes(existing.id);
                      const eMeta = getCat(existing.category);
                      return (
                        <button
                          key={existing.id}
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              links: selected
                                ? p.links.filter((id) => id !== existing.id)
                                : [...p.links, existing.id],
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                            selected
                              ? 'border-white/40 bg-white text-black font-medium'
                              : 'border-[#22222A] bg-[#0E0E12] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              selected ? 'bg-black' : eMeta.dotClass
                            }`}
                          />
                          <span>{existing.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={savingNote}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-sm font-medium text-black transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {savingNote && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {obsidianConnected
                    ? 'Crear nota .md y sincronizar'
                    : 'Crear nodo y conectar'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
