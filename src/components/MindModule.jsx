import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Link2,
  List,
  Maximize2,
  Network,
  Plus,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MIND_CATEGORIES, MIND_STATUSES } from '../data/initialData.js';
import { createId, getTodayISO } from '../utils/storage.js';

const CANVAS_W = 900;
const CANVAS_H = 460;

export default function MindModule({ nodes, setNodes }) {
  const [view, setView] = useState('graph'); // 'graph' | 'list'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showLinkPicker, setShowLinkPicker] = useState(false);

  // Graph pan & zoom transform
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const svgRef = useRef(null);
  const interactionRef = useRef(null);

  // New node form state
  const [form, setForm] = useState({
    title: '',
    category: 'facultad',
    status: 'in_progress',
    content: '',
    links: [],
  });

  const nodesById = useMemo(() => {
    const map = new Map();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const visibleNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return nodes.filter((n) => {
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      if (
        view === 'list' &&
        q &&
        !n.title.toLowerCase().includes(q) &&
        !(n.content || '').toLowerCase().includes(q)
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
        const key = n.id < targetId ? `${n.id}::${targetId}` : `${targetId}::${n.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ id: key, source: n.id, target: targetId });
        }
      }
    }
    return list;
  }, [visibleNodes, visibleIdSet]);

  const selectedNode = selectedId ? nodesById.get(selectedId) || null : null;
  const focusId = hoveredId || selectedId;

  const focusNeighborSet = useMemo(() => {
    if (!focusId) return null;
    const target = nodesById.get(focusId);
    if (!target) return null;
    return new Set([focusId, ...(target.links || [])]);
  }, [focusId, nodesById]);

  // Helper: convert client screen coords to SVG world coords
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

  // Pointer handlers for drag node & pan canvas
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
      startClientX: e.clientX,
      startClientY: e.clientY,
      offsetX: node.x - world.x,
      offsetY: node.y - world.y,
      moved: false,
    };
  };

  const handlePointerMove = (e) => {
    const inter = interactionRef.current;
    if (!inter) return;

    const dx = e.clientX - inter.startClientX;
    const dy = e.clientY - inter.startClientY;
    if (Math.hypot(dx, dy) > 4) {
      inter.moved = true;
    }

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
      setNodes((prev) =>
        prev.map((n) =>
          n.id === inter.nodeId ? { ...n, x: nextX, y: nextY } : n
        )
      );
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
      const nextScale = Math.max(0.55, Math.min(2.2, prev.scale * factor));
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
      const nextScale = Math.max(0.55, Math.min(2.2, prev.scale * factor));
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

  // CRUD for nodes & bidirectional links
  const handleCreateNode = (e) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) return;

    // Place near average of linked nodes or organic circle around center
    let x = 450 + Math.round((Math.random() - 0.5) * 260);
    let y = 230 + Math.round((Math.random() - 0.5) * 180);
    if (form.links.length > 0) {
      const linked = form.links
        .map((id) => nodesById.get(id))
        .filter(Boolean);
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
      category: form.category,
      status: form.status,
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
      category: 'facultad',
      status: 'in_progress',
      content: '',
      links: [],
    });
    setShowNewModal(false);
    setSelectedId(newId);
  };

  const updateSelectedNode = (patch) => {
    if (!selectedId) return;
    setNodes((prev) =>
      prev.map((n) =>
        n.id === selectedId
          ? { ...n, ...patch, updatedAt: getTodayISO() }
          : n
      )
    );
  };

  const toggleLinkBetween = (idA, idB) => {
    if (idA === idB) return;
    setNodes((prev) => {
      const nodeA = prev.find((n) => n.id === idA);
      const alreadyLinked = nodeA?.links?.includes(idB);
      return prev.map((n) => {
        if (n.id === idA) {
          return {
            ...n,
            links: alreadyLinked
              ? n.links.filter((l) => l !== idB)
              : Array.from(new Set([...(n.links || []), idB])),
          };
        }
        if (n.id === idB) {
          return {
            ...n,
            links: alreadyLinked
              ? n.links.filter((l) => l !== idA)
              : Array.from(new Set([...(n.links || []), idA])),
          };
        }
        return n;
      });
    });
  };

  const handleDeleteNode = (id) => {
    setNodes((prev) =>
      prev
        .filter((n) => n.id !== id)
        .map((n) => ({
          ...n,
          links: (n.links || []).filter((l) => l !== id),
        }))
    );
    if (selectedId === id) setSelectedId(null);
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

  const renderDetailPanel = () => {
    if (!selectedNode) return null;
    const cat = MIND_CATEGORIES[selectedNode.category] || MIND_CATEGORIES.facultad;
    const connectedNodes = (selectedNode.links || [])
      .map((id) => nodesById.get(id))
      .filter(Boolean);
    const otherNodes = nodes.filter((n) => n.id !== selectedNode.id);

    return (
      <aside className="surface-card p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${cat.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cat.dotClass}`} />
              {cat.label}
            </span>
            <select
              aria-label="Cambiar categoría del nodo"
              value={selectedNode.category}
              onChange={(e) => updateSelectedNode({ category: e.target.value })}
              className="rounded-lg border border-[#22222A] bg-[#121216] px-2 py-0.5 text-[11px] text-zinc-400 outline-none cursor-pointer"
            >
              {Object.values(MIND_CATEGORIES).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleDeleteNode(selectedNode.id)}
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

        {/* Editable Title */}
        <input
          type="text"
          value={selectedNode.title}
          onChange={(e) => updateSelectedNode({ title: e.target.value })}
          className="w-full bg-transparent text-base font-semibold text-white outline-none border-b border-transparent focus:border-[#2C2C36] pb-1"
        />

        {/* Status 1-tap selector */}
        <div className="grid grid-cols-3 gap-1.5">
          {Object.values(MIND_STATUSES).map((st) => {
            const active = selectedNode.status === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => updateSelectedNode({ status: st.id })}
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

        {/* Editable Notes */}
        <div className="space-y-1.5">
          <label className="text-xs text-zinc-500">Apuntes y síntesis</label>
          <textarea
            rows={5}
            value={selectedNode.content || ''}
            onChange={(e) => updateSelectedNode({ content: e.target.value })}
            placeholder="Escribí tus notas, conceptos clave o preguntas..."
            className="w-full resize-none rounded-xl border border-[#1E1E24] bg-[#070709] p-3 text-base sm:text-xs text-zinc-200 placeholder:text-zinc-600 leading-relaxed outline-none focus:border-zinc-500"
          />
        </div>

        {/* Connections */}
        <div className="space-y-2.5 pt-1 border-t border-[#18181E]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs text-zinc-400">
              <Link2 className="h-3.5 w-3.5 text-zinc-500" />
              Conexiones ({connectedNodes.length})
            </span>
            <button
              type="button"
              onClick={() => setShowLinkPicker((v) => !v)}
              className="text-[11px] text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              {showLinkPicker ? 'Listo' : 'Editar vínculos'}
            </button>
          </div>

          {!showLinkPicker ? (
            connectedNodes.length === 0 ? (
              <p className="text-xs text-zinc-600">
                Sin conexiones todavía. Tocá “Editar vínculos” para conectarlo.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {connectedNodes.map((cn) => {
                  const cMeta =
                    MIND_CATEGORIES[cn.category] || MIND_CATEGORIES.facultad;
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
                const linked = (selectedNode.links || []).includes(other.id);
                const oMeta =
                  MIND_CATEGORIES[other.category] || MIND_CATEGORIES.facultad;
                return (
                  <button
                    key={other.id}
                    type="button"
                    onClick={() => toggleLinkBetween(selectedNode.id, other.id)}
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
                    {linked && <Check className="h-3.5 w-3.5 shrink-0 text-white" />}
                  </button>
                );
              })}
            </div>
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
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Mente
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Red neuronal de aprendizaje ·{' '}
            <span className="mono-num text-zinc-300">{nodes.length}</span> nodos
            · <span className="mono-num text-zinc-300">{totalConnections}</span>{' '}
            conexiones
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
          </div>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-sm font-medium text-black transition-opacity hover:opacity-90 active:scale-[0.98] cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            <span>Nuevo nodo</span>
          </button>
        </div>
      </header>

      {/* Category Filter Bar */}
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
          Todas
        </button>
        {Object.values(MIND_CATEGORIES).map((cat) => (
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
            {/* Subtle hint & zoom controls */}
            <div className="pointer-events-none absolute top-3 left-3.5 z-10 hidden sm:block">
              <span className="rounded-lg border border-[#1E1E26] bg-[#0C0C0E]/85 px-2.5 py-1 text-[11px] text-zinc-500 backdrop-blur-sm">
                Arrastrá nodos para ordenar · Rueda para zoom · Tocá un nodo para ver apuntes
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
              className="h-[420px] sm:h-[490px] w-full select-none touch-none cursor-grab active:cursor-grabbing"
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
                    focusId && (edge.source === focusId || edge.target === focusId);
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
                      strokeOpacity={isDimmed ? 0.18 : isHighlighted ? 0.85 : 0.7}
                    />
                  );
                })}

                {/* Nodes */}
                {visibleNodes.map((node) => {
                  const cat =
                    MIND_CATEGORIES[node.category] || MIND_CATEGORIES.facultad;
                  const degree = (node.links || []).filter((l) =>
                    visibleIdSet.has(l)
                  ).length;
                  const radius = Math.min(18, 10 + degree * 1.6);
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
                        opacity: isDimmed ? 0.22 : 1,
                        transition: 'opacity 180ms ease',
                      }}
                      className="cursor-pointer"
                    >
                      {/* Soft halo */}
                      <circle
                        r={radius + (isSelected || isHovered ? 10 : 5)}
                        fill={cat.hex}
                        fillOpacity={isSelected ? 0.22 : isHovered ? 0.16 : 0.08}
                      />

                      {/* Status outer ring */}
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

                      {/* Core circle */}
                      <circle
                        r={radius}
                        fill="#0C0C0E"
                        stroke={isSelected ? '#ffffff' : cat.hex}
                        strokeWidth={isSelected ? 2.4 : 1.8}
                      />
                      <circle r={Math.max(3, radius * 0.35)} fill={cat.hex} />

                      {/* Clean Label */}
                      <text
                        y={radius + 17}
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

      {/* VIEW 2: List / Cards (ideal for quick mobile entry) */}
      {view === 'list' && (
        <div
          className={`grid grid-cols-1 gap-4 ${
            selectedNode ? 'lg:grid-cols-12' : ''
          }`}
        >
          <div className={`space-y-3.5 ${selectedNode ? 'lg:col-span-8' : ''}`}>
            {/* Search bar */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nodos, temas o apuntes..."
                className="w-full rounded-xl border border-[#1C1C20] bg-[#0C0C0E] pl-10 pr-4 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-500"
              />
            </div>

            {visibleNodes.length === 0 ? (
              <div className="surface-card p-8 text-center text-sm text-zinc-500">
                No se encontraron nodos para este filtro.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visibleNodes.map((node) => {
                  const cat =
                    MIND_CATEGORIES[node.category] || MIND_CATEGORIES.facultad;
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
                        <h3 className="text-sm font-medium text-white">
                          {node.title}
                        </h3>
                        <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
                          {node.content || 'Sin apuntes todavía.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1 text-[11px] text-zinc-500">
                        <Link2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">
                          {linkedTitles.length > 0
                            ? linkedTitles.join(' · ')
                            : 'Sin conexiones'}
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

      {/* Modal: + Nuevo nodo */}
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
              <h3 className="text-base font-medium text-white">Nuevo nodo</h3>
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
                  Título del tema o concepto
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Regresión lineal, Escapes de espalda, Microeconomía..."
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, title: e.target.value }))
                  }
                  className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-zinc-600 outline-none focus:border-zinc-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Categoría
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    {Object.values(MIND_CATEGORIES).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Estado
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, status: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#222228] bg-[#060608] px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-zinc-400"
                  >
                    {Object.values(MIND_STATUSES).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  Contenido / apuntes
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

              {/* Simple link selector */}
              {nodes.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs text-zinc-400">
                    Vincular con nodos existentes ({form.links.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl border border-[#1C1C22] bg-[#060608]">
                    {nodes.map((existing) => {
                      const selected = form.links.includes(existing.id);
                      const eMeta =
                        MIND_CATEGORIES[existing.category] ||
                        MIND_CATEGORIES.facultad;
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
                className="w-full rounded-xl bg-white py-3 text-sm font-medium text-black transition-opacity hover:opacity-90 cursor-pointer"
              >
                Crear nodo y conectar
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
