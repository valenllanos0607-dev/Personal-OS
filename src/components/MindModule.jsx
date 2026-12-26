import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Cloud,
  ExternalLink,
  Folder,
  Hash,
  Link2,
  List,
  Loader2,
  Maximize2,
  Network,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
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
import { formatTimeHHMM } from '../utils/marketData.js';
import { createId, getTodayISO } from '../utils/storage.js';

const CANVAS_W = 900;
const CANVAS_H = 480;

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
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  // Synced-mode editing state for selected note
  const [editDraft, setEditDraft] = useState(null);
  const [savingNote, setSavingNote] = useState(false);
  const [noteFeedback, setNoteFeedback] = useState(null);

  // Graph pan & zoom transform
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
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
    interactionRef.current = {
      type: 'drag-node',
      nodeId: node.id,
      nodePath: node.path,
      startClientX: e.clientX,
      startClientY: e.clientY,
      offsetX: node.x - world.x,
      offsetY: node.y - world.y,
      lastX: node.x,
      lastY: node.y,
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

      if (obsidianConnected) {
        onSaveNodePosition?.(inter.nodeId, inter.nodePath, nextX, nextY);
      } else {
        setNodes((prev) =>
          prev.map((n) =>
            n.id === inter.nodeId ? { ...n, x: nextX, y: nextY } : n
          )
        );
      }
    }
  };

  const handlePointerUp = () => {
    const inter = interactionRef.current;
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
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setTransform((prev) => {
      const nextScale = Math.max(0.5, Math.min(2.3, prev.scale * factor));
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
    setTransform((prev) => {
      const nextScale = Math.max(0.5, Math.min(2.3, prev.scale * factor));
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

  const resetView = () => setTransform({ x: 0, y: 0, scale: 1 });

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
                      onClick={() => setSelectedId(cn.id)}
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
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-white">Mente</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {obsidianConnected
              ? `Extensión Obsidian (${
                  obsidianConfig?.mode === 'local'
                    ? obsidianConfig?.vaultName || 'Carpeta local'
                    : obsidianConfig?.repo
                })`
              : 'Red neuronal de aprendizaje (modo local)'}{' '}
            · <span className="mono-num text-zinc-300">{nodes.length}</span>{' '}
            nodos ·{' '}
            <span className="mono-num text-zinc-300">{totalConnections}</span>{' '}
            conexiones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sync button when connected */}
          {obsidianConnected && (
            <button
              type="button"
              disabled={obsidianState?.syncing}
              onClick={onSyncObsidian}
              className="flex items-center gap-1.5 rounded-xl border border-[#22222C] bg-[#0C0C0E] px-3 py-2 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-50 cursor-pointer"
              title="Sincronizar notas .md desde Obsidian"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-emerald-400 ${
                  obsidianState?.syncing ? 'animate-spin' : ''
                }`}
              />
              <span>
                {obsidianState?.syncing
                  ? 'Sincronizando...'
                  : obsidianState?.syncedAt
                  ? `Sync ${formatTimeHHMM(obsidianState.syncedAt)}`
                  : 'Sincronizar'}
              </span>
            </button>
          )}

          {/* View Toggle */}
          <div className="inline-flex items-center rounded-xl border border-[#1C1C20] bg-[#0C0C0E] p-1">
            <button
              type="button"
              onClick={() => setView('graph')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                view === 'graph'
                  ? 'bg-[#1D1D24] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Network className="h-3.5 w-3.5" />
              <span>Red neuronal</span>
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                view === 'list'
                  ? 'bg-[#1D1D24] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Lista</span>
            </button>
            <button
              type="button"
              onClick={() => setView('archivo')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                view === 'archivo'
                  ? 'bg-[#1D1D24] text-white font-medium'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <BookMarked className="h-3.5 w-3.5" />
              <span>Archivo</span>
            </button>
          </div>

          {view !== 'archivo' && (
            <button
              type="button"
              onClick={() => {
                setForm((p) => ({ ...p, folder: defaultFolder }));
                setShowNewModal(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-black transition-opacity hover:opacity-90 active:scale-[0.98] cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={2.2} />
              <span>Nuevo nodo</span>
            </button>
          )}
        </div>
      </header>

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

      {/* Discreet Offline / Connect Obsidian Banner */}
      {view !== 'archivo' && !obsidianConnected && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#1E1E26] bg-[#0C0C0E] px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-zinc-400">
            <Cloud className="h-4 w-4 text-violet-400 shrink-0" />
            <span>
              Mostrando nodos locales. Conectá tu Vault de Obsidian para ver y
              editar tus archivos <span className="mono-num text-zinc-300">.md</span>{' '}
              y <span className="mono-num text-zinc-300">[[wikilinks]]</span> reales.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenObsidianSettings}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 rounded-xl border border-[#2A2A34] bg-[#141418] px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Conectar Obsidian</span>
          </button>
        </div>
      )}

      {view !== 'archivo' && obsidianState?.error && (
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {obsidianState.error}
        </div>
      )}

      {/* Folder / Category Filter Bar */}
      {view !== 'archivo' && (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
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
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs transition-colors cursor-pointer ${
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

      {/* VIEW 1: Interactive Neural Graph */}
      {view === 'graph' && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            selectedNode ? 'lg:grid-cols-12' : ''
          }`}
        >
          <div
            className={`relative overflow-hidden rounded-2xl border border-[#1C1C20] bg-[#070709] ${
              selectedNode ? 'lg:col-span-8' : ''
            }`}
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            <div className="pointer-events-none absolute top-3 left-3.5 z-10 hidden sm:block">
              <span className="rounded-lg border border-[#1E1E26] bg-[#0C0C0E]/85 px-2.5 py-1 text-[11px] text-zinc-500 backdrop-blur-sm">
                Colores por carpeta raíz · Arrastrá nodos · Rueda para zoom ·
                Tocá un nodo para editar
              </span>
            </div>

            <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1 rounded-xl border border-[#22222A] bg-[#0C0C0E]/90 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => zoomBy(1.18)}
                aria-label="Acercar"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#1A1A22] hover:text-white cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => zoomBy(0.84)}
                aria-label="Alejar"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-[#1A1A22] hover:text-white cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetView}
                aria-label="Centrar red"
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
              className="h-[430px] sm:h-[500px] w-full select-none touch-none cursor-grab active:cursor-grabbing"
            >
              <g
                transform={`translate(${transform.x} ${transform.y}) scale(${transform.scale})`}
              >
                {/* Edges */}
                {edges.map((edge) => {
                  const a = nodesById.get(edge.source);
                  const b = nodesById.get(edge.target);
                  if (!a || !b) return null;

                  const isHighlighted =
                    focusId &&
                    (edge.source === focusId || edge.target === focusId);
                  const isDimmed = focusId && !isHighlighted;

                  return (
                    <line
                      key={edge.id}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isHighlighted ? '#e4e4e7' : '#2c2c36'}
                      strokeWidth={isHighlighted ? 1.6 : 1}
                      strokeOpacity={isDimmed ? 0.16 : isHighlighted ? 0.85 : 0.7}
                    />
                  );
                })}

                {/* Nodes */}
                {visibleNodes.map((node) => {
                  const cat = getCat(node.category);
                  const degree = (node.links || []).filter((l) =>
                    visibleIdSet.has(l)
                  ).length;
                  const radius = Math.min(18, 9.5 + degree * 1.6);
                  const isSelected = selectedId === node.id;
                  const isHovered = hoveredId === node.id;
                  const isDimmed =
                    focusNeighborSet && !focusNeighborSet.has(node.id);

                  return (
                    <g
                      key={node.id}
                      data-node-id={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onPointerDown={(e) => handleNodePointerDown(e, node)}
                      onPointerEnter={() => setHoveredId(node.id)}
                      onPointerLeave={() =>
                        setHoveredId((cur) => (cur === node.id ? null : cur))
                      }
                      style={{
                        opacity: isDimmed ? 0.2 : 1,
                        transition: 'opacity 180ms ease',
                      }}
                      className="cursor-pointer"
                    >
                      <circle
                        r={radius + (isSelected || isHovered ? 10 : 5)}
                        fill={cat.hex}
                        fillOpacity={
                          isSelected ? 0.24 : isHovered ? 0.16 : 0.08
                        }
                      />

                      {node.status === 'mastered' && (
                        <circle
                          r={radius + 4}
                          fill="none"
                          stroke={cat.hex}
                          strokeOpacity={0.55}
                          strokeWidth={1.2}
                        />
                      )}
                      {node.status === 'to_learn' && (
                        <circle
                          r={radius + 4}
                          fill="none"
                          stroke="#71717a"
                          strokeOpacity={0.5}
                          strokeWidth={1.1}
                          strokeDasharray="3 3"
                        />
                      )}

                      <circle
                        r={radius}
                        fill="#0C0C0E"
                        stroke={isSelected ? '#ffffff' : cat.hex}
                        strokeWidth={isSelected ? 2.4 : 1.8}
                      />
                      <circle r={Math.max(3, radius * 0.35)} fill={cat.hex} />

                      <text
                        y={radius + 16}
                        textAnchor="middle"
                        fill={isSelected || isHovered ? '#ffffff' : '#d4d4d8'}
                        fontSize="11.5"
                        fontWeight={isSelected ? '600' : '400'}
                        style={{
                          fontFamily: 'var(--font-sans)',
                          paintOrder: 'stroke',
                          stroke: '#070709',
                          strokeWidth: 4,
                          strokeLinejoin: 'round',
                        }}
                      >
                        {node.title}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {selectedNode && (
            <div className="lg:col-span-4">{renderDetailPanel()}</div>
          )}
        </div>
      )}

      {/* VIEW 2: List / Cards */}
      {view === 'list' && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            selectedNode ? 'lg:grid-cols-12' : ''
          }`}
        >
          <div className={`space-y-3.5 ${selectedNode ? 'lg:col-span-8' : ''}`}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar notas, carpetas, #tags o contenido..."
                className="w-full rounded-xl border border-[#1C1C20] bg-[#0C0C0E] pl-10 pr-4 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
            </div>

            {visibleNodes.length === 0 ? (
              <div className="surface-card p-8 text-center text-sm text-zinc-500">
                No se encontraron notas para este filtro.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visibleNodes.map((node) => {
                  const cat = getCat(node.category);
                  const st =
                    MIND_STATUSES[node.status] || MIND_STATUSES.in_progress;
                  const active = selectedId === node.id;
                  const linkedTitles = (node.links || [])
                    .map((id) => nodesById.get(id)?.title)
                    .filter(Boolean);

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(node.id);
                        setShowLinkPicker(false);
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
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${st.badgeClass}`}
                        >
                          {st.label}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base text-white">{node.title}</h3>
                        <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                          {node.content || 'Sin apuntes todavía.'}
                        </p>
                      </div>

                      {node.tags?.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {node.tags.slice(0, 4).map((t) => (
                            <span
                              key={t}
                              className="mono-num text-[10px] text-zinc-500"
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 pt-1 text-[11px] text-zinc-500">
                        <Link2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {linkedTitles.length > 0
                            ? linkedTitles.join(' · ')
                            : 'Sin wikilinks'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedNode && (
            <div className="lg:col-span-4">{renderDetailPanel()}</div>
          )}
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
