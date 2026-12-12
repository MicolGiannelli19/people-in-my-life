import { photoUrl } from "./api.js";

const R = 130; // distance between rings
const short = (t) => (t.length > 28 ? t.slice(0, 27) + "…" : t);

// Mind map: the person in the centre, interests (and their sub-items) branching
// outwards, plus a branch for the things you did together. Plain SVG, radial tree.
export default function MindMap({ person: p }) {
  // Copy into fresh nodes so layout positions never end up in the person's data.
  const copy = (it) => ({ name: it.name, items: it.items.map(copy) });
  const root = { name: p.name, items: p.interests.map(copy) };
  if (p.memories.length) root.items.push({ name: "Things we did together", items: p.memories.map((m) => ({ name: m.text, items: [] })) });

  const leaves = (n) => (n.items.length ? n.items.reduce((sum, c) => sum + leaves(c), 0) : 1);
  const total = leaves(root);
  const nodes = [], lines = [];
  let leaf = 0, maxDepth = 0;

  // Each leaf gets an equal slice of the circle; a parent sits at the middle of its children.
  function place(n, depth) {
    maxDepth = Math.max(maxDepth, depth);
    let angle;
    if (!n.items.length) angle = ((leaf++ + 0.5) / total) * 2 * Math.PI;
    else {
      const kids = n.items.map((c) => place(c, depth + 1));
      angle = (kids[0].angle + kids[kids.length - 1].angle) / 2;
      kids.forEach((k) => lines.push([n, k]));
    }
    Object.assign(n, { angle, depth, x: depth * R * Math.cos(angle), y: depth * R * Math.sin(angle) });
    if (depth > 0) nodes.push(n);
    return n;
  }
  place(root, 0);
  root.x = root.y = 0;

  const half = maxDepth * R + 190;
  const photo = photoUrl(p);

  return (
    <svg className="mindmap" viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`} fontSize="13" fontFamily="sans-serif">
      <g stroke="#999" fill="none">
        {lines.map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />)}
      </g>
      {nodes.map((n, i) => {
        const right = Math.cos(n.angle) >= 0;
        return (
          <g key={i}>
            <circle cx={n.x} cy={n.y} r="4" />
            <text x={n.x + (right ? 8 : -8)} y={n.y + 4} textAnchor={right ? "start" : "end"} fontWeight={n.depth === 1 ? "bold" : "normal"}>
              <title>{n.name}</title>
              {short(n.name)}
            </text>
          </g>
        );
      })}
      {photo
        ? <>
            <clipPath id="mm-clip"><circle r="34" /></clipPath>
            <image href={photo} x="-34" y="-34" width="68" height="68" clipPath="url(#mm-clip)" preserveAspectRatio="xMidYMid slice" />
            <text y="52" textAnchor="middle" fontWeight="bold">{p.name}</text>
          </>
        : <>
            <circle r="34" fill="white" stroke="black" />
            <text y="5" textAnchor="middle" fontWeight="bold">{short(p.name)}</text>
          </>}
    </svg>
  );
}
