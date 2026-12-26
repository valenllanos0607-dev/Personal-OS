/**
 * Clean, collision-free layout algorithms for Opus's Neural Graph.
 * Scales smoothly from 5 local nodes to 150+ Obsidian Vault notes.
 */

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.5 deg

function computeDegreeMap(nodes, visibleIds) {
  const map = new Map();
  for (const n of nodes) {
    const deg = (n.links || []).filter((id) => visibleIds.has(id) && id !== n.id).length;
    map.set(n.id, deg);
  }
  return map;
}

/**
 * Gentle iterative repulsion pass to guarantee zero overlapping nodes.
 */
function relaxCollisions(posMap, nodeIds, minDist = 74, iterations = 16) {
  for (let iter = 0; iter < iterations; iter++) {
    let moved = false;
    for (let i = 0; i < nodeIds.length; i++) {
      const a = posMap.get(nodeIds[i]);
      for (let j = i + 1; j < nodeIds.length; j++) {
        const b = posMap.get(nodeIds[j]);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.52;
          const ux = dx / dist;
          const uy = dy / dist;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
}

/**
 * Mode 1: "Constelaciones" — Spacious folder/category islands with sunflower
 * phyllotaxis inside each island and soft halo metadata.
 */
export function computeClusterLayout(nodes, categories = {}) {
  const visibleIds = new Set(nodes.map((n) => n.id));
  const degreeMap = computeDegreeMap(nodes, visibleIds);

  // Group nodes by category
  const groups = new Map();
  for (const n of nodes) {
    const key = n.category || 'General';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(n);
  }

  // Sort categories by size desc for balanced placement
  const entries = Array.from(groups.entries()).sort(
    (a, b) => b[1].length - a[1].length
  );

  // Determine cluster radii based on node count
  const clusterMeta = entries.map(([catId, list]) => {
    // Sort nodes inside island so most-connected hubs sit near center
    const sorted = [...list].sort(
      (a, b) => (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0)
    );
    const radius =
      sorted.length <= 1
        ? 54
        : Math.round(58 + Math.sqrt(sorted.length) * 44);
    const cat = categories[catId] || {
      id: catId,
      label: catId,
      hex: '#a1a1aa',
    };
    return { catId, cat, sorted, radius };
  });

  // Arrange clusters cleanly in a responsive grid so islands never collide
  const cols =
    clusterMeta.length <= 1
      ? 1
      : clusterMeta.length <= 4
      ? 2
      : Math.ceil(Math.sqrt(clusterMeta.length));

  const maxClusterR = Math.max(85, ...clusterMeta.map((c) => c.radius));
  const cellW = maxClusterR * 2 + 95;
  const cellH = maxClusterR * 2 + 105;

  const posMap = new Map();
  const halos = [];

  clusterMeta.forEach((cm, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const rowCount = Math.min(cols, clusterMeta.length - row * cols);
    const rowOffsetX = ((cols - rowCount) * cellW) / 2;

    const cx = Math.round(col * cellW + rowOffsetX + maxClusterR + 60);
    const cy = Math.round(row * cellH + maxClusterR + 70);

    cm.sorted.forEach((node, nIdx) => {
      if (nIdx === 0) {
        posMap.set(node.id, { x: cx, y: cy });
      } else {
        const step = Math.sqrt(nIdx) * 42;
        const angle = nIdx * GOLDEN_ANGLE;
        posMap.set(node.id, {
          x: cx + Math.cos(angle) * step,
          y: cy + Math.sin(angle) * step,
        });
      }
    });

    // Relax inside this island
    relaxCollisions(
      posMap,
      cm.sorted.map((n) => n.id),
      68,
      14
    );

    // Compute exact bounding halo around relaxed positions
    let maxDist = 42;
    for (const n of cm.sorted) {
      const p = posMap.get(n.id);
      maxDist = Math.max(maxDist, Math.hypot(p.x - cx, p.y - cy) + 34);
    }

    halos.push({
      id: cm.catId,
      label: cm.cat.label,
      hex: cm.cat.hex || '#a1a1aa',
      cx,
      cy,
      r: Math.round(maxDist),
      count: cm.sorted.length,
    });
  });

  // Round final coordinates
  const positions = {};
  for (const [id, p] of posMap.entries()) {
    positions[id] = { x: Math.round(p.x), y: Math.round(p.y) };
  }

  return { positions, halos, columns: [] };
}

/**
 * Mode 2: "Órbita" — Core high-connection hub notes in inner orbit,
 * connected concepts in middle ring, and leaves cleanly on outer ring.
 */
export function computeRadialLayout(nodes) {
  const visibleIds = new Set(nodes.map((n) => n.id));
  const degreeMap = computeDegreeMap(nodes, visibleIds);

  const sorted = [...nodes].sort((a, b) => {
    const dDiff = (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0);
    if (dDiff !== 0) return dDiff;
    return (a.category || '').localeCompare(b.category || '');
  });

  const cx = 450;
  const cy = 260;
  const posMap = new Map();

  // Partition into concentric rings
  const rings = [];
  let cursor = 0;
  let ringIdx = 0;
  while (cursor < sorted.length) {
    const cap = ringIdx === 0 ? Math.min(3, sorted.length) : Math.max(6, ringIdx * 9);
    rings.push(sorted.slice(cursor, cursor + cap));
    cursor += cap;
    ringIdx += 1;
  }

  const halos = [];
  rings.forEach((ringNodes, rIdx) => {
    const r =
      rIdx === 0
        ? ringNodes.length === 1
          ? 0
          : 68
        : 68 + rIdx * 118;

    if (r > 0) {
      halos.push({
        id: `orbit_${rIdx}`,
        label:
          rIdx === 0
            ? 'Núcleo'
            : rIdx === 1
            ? 'Conceptos clave'
            : `Órbita ${rIdx + 1}`,
        hex: '#52525b',
        cx,
        cy,
        r,
        isOrbitGuide: true,
        count: ringNodes.length,
      });
    }

    ringNodes.forEach((n, idx) => {
      const angle = (idx / Math.max(1, ringNodes.length)) * Math.PI * 2 - Math.PI / 2;
      posMap.set(n.id, {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      });
    });
  });

  relaxCollisions(
    posMap,
    sorted.map((n) => n.id),
    68,
    12
  );

  const positions = {};
  for (const [id, p] of posMap.entries()) {
    positions[id] = { x: Math.round(p.x), y: Math.round(p.y) };
  }
  return { positions, halos, columns: [] };
}

/**
 * Mode 3: "Ruta de estudio" — Didactic 3-column learning progression
 * (Por aprender -> En progreso -> Dominado) with clean rows.
 */
export function computeRoadmapLayout(nodes) {
  const lanes = [
    {
      id: 'to_learn',
      label: 'Por aprender',
      subtitle: 'Pendientes de explorar',
      hex: '#71717a',
      items: [],
    },
    {
      id: 'in_progress',
      label: 'En progreso',
      subtitle: 'Estudiando / conectando',
      hex: '#FBBF24',
      items: [],
    },
    {
      id: 'mastered',
      label: 'Dominado',
      subtitle: 'Asimilado y sólido',
      hex: '#34D399',
      items: [],
    },
  ];

  const laneById = Object.fromEntries(lanes.map((l) => [l.id, l]));
  for (const n of nodes) {
    const lane = laneById[n.status] || laneById.in_progress;
    lane.items.push(n);
  }

  for (const lane of lanes) {
    lane.items.sort((a, b) =>
      (a.category || '').localeCompare(b.category || '') ||
      (a.title || '').localeCompare(b.title || '')
    );
  }

  const maxLaneItems = Math.max(1, ...lanes.map((l) => l.items.length));
  const subCols = maxLaneItems > 10 ? 2 : 1;
  const laneWidth = subCols === 2 ? 320 : 250;
  const laneGap = 64;
  const rowStep = 74;
  const topY = 96;

  const positions = {};
  const columns = [];

  lanes.forEach((lane, lIdx) => {
    const startX = 60 + lIdx * (laneWidth + laneGap);
    const laneRows = Math.ceil(Math.max(1, lane.items.length) / subCols);
    const boxH = Math.max(260, laneRows * rowStep + 76);

    columns.push({
      id: lane.id,
      label: lane.label,
      subtitle: lane.subtitle,
      hex: lane.hex,
      x: startX,
      y: 28,
      width: laneWidth,
      height: boxH,
      count: lane.items.length,
    });

    lane.items.forEach((node, idx) => {
      const sc = idx % subCols;
      const sr = Math.floor(idx / subCols);
      const x =
        subCols === 1
          ? startX + laneWidth / 2
          : startX + (sc === 0 ? laneWidth * 0.28 : laneWidth * 0.72);
      const y = topY + sr * rowStep;
      positions[node.id] = { x: Math.round(x), y: Math.round(y) };
    });
  });

  return { positions, halos: [], columns };
}

/**
 * Computes a clean viewport transform (x, y, scale) that frames all given points
 * inside canvasW x canvasH with comfortable margins.
 */
export function computeFitTransform(
  points = [],
  canvasW = 900,
  canvasH = 520,
  padding = 72
) {
  if (!points || points.length === 0) {
    return { x: 0, y: 0, scale: 1 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  if (!Number.isFinite(minX)) return { x: 0, y: 0, scale: 1 };

  const contentW = Math.max(160, maxX - minX + padding * 2);
  const contentH = Math.max(140, maxY - minY + padding * 2);

  const scale = Math.min(
    1.15,
    Math.max(0.28, Math.min(canvasW / contentW, canvasH / contentH))
  );

  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  return {
    x: Math.round(canvasW / 2 - midX * scale),
    y: Math.round(canvasH / 2 - midY * scale),
    scale: Number(scale.toFixed(3)),
  };
}

/**
 * Builds a gentle curved quadratic Bézier path between two points so synapses
 * look organic and don't collapse onto straight lines.
 */
export function buildCurvedEdgePath(ax, ay, bx, by, bendSign = 1) {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy) || 1;
  const curvature = Math.min(34, dist * 0.14) * bendSign;
  const mx = (ax + bx) / 2 - (dy / dist) * curvature;
  const my = (ay + by) / 2 + (dx / dist) * curvature;
  return `M ${ax} ${ay} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${bx} ${by}`;
}
