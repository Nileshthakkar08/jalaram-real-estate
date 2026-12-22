import type { QuestZone, ZoneId } from '@/lib/home-quest/zones';
import { LANDMARKS, type LandmarkId } from '@/lib/home-quest/landmarks';
import { BOARD_HALF, RIVER_WIDTH, ZONE_RADIUS, riverX, sgHighwayX } from '@/components/three/city/shared';

/**
 * Flat map of the same city board. Rendered on the server, so it is the first thing anyone sees,
 * and it stays as the full experience when WebGL is unavailable or the visitor picks 2D.
 */

const riverPath = (() => {
  const steps = 40;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const z = -BOARD_HALF + (i / steps) * BOARD_HALF * 2;
    const x = riverX(z);
    left.push(`${(x - RIVER_WIDTH / 2).toFixed(2)},${z.toFixed(2)}`);
    right.unshift(`${(x + RIVER_WIDTH / 2).toFixed(2)},${z.toFixed(2)}`);
  }
  return `M${left.join(' L')} L${right.join(' L')} Z`;
})();

type Props = {
  /** The localities that have listings. */
  zones: readonly QuestZone[];
  selected: ZoneId | null;
  visited: ZoneId[];
  onSelect?: (id: ZoneId) => void;
  /** Published listings per zone; zones with listings are drawn gold with a count. */
  listings?: Partial<Record<ZoneId, number>>;
  landmark?: LandmarkId | null;
  onSelectLandmark?: (id: LandmarkId) => void;
};

export function CityMap2D({ zones, selected, visited, onSelect, listings = {}, landmark = null, onSelectLandmark }: Props) {
  const h = BOARD_HALF;
  return (
    <svg
      className="hq-city-map"
      viewBox={`${-h - 0.4} ${-h - 0.4} ${h * 2 + 0.8} ${h * 2 + 0.8}`}
      role="img"
      aria-label={`Illustrative map of Ahmedabad with ${zones.length} ${zones.length === 1 ? 'area' : 'areas'} that have listed homes, on either side of the Sabarmati river`}
    >
      <rect x={-h - 0.3} y={-h - 0.3} width={h * 2 + 0.6} height={h * 2 + 0.6} rx={0.5} fill="#063D2C" />
      <rect x={-h} y={-h} width={h * 2} height={h * 2} rx={0.3} fill="#DCE3D3" />
      <circle cx={0} cy={0} r={7.5} fill="none" stroke="#CFC8B6" strokeWidth={0.24} />
      <line x1={sgHighwayX(-h)} y1={-h} x2={sgHighwayX(h)} y2={h} stroke="#CFC8B6" strokeWidth={0.22} />
      <path d={riverPath} fill="#8FB8B4" />
      <text x={riverX(-7.6) + 0.6} y={-7.6} className="hq-map-river">Sabarmati</text>
      <text x={-h + 0.4} y={h - 0.4} className="hq-map-compass">N ↑</text>
      {zones.map((zone) => {
        const [x, z] = zone.position;
        const isSelected = selected === zone.id;
        const isVisited = visited.includes(zone.id);
        const count = listings[zone.id] ?? 0;
        return (
          <g
            key={zone.id}
            className="hq-map-zone"
            data-selected={isSelected}
            data-visited={isVisited}
            data-listings={count > 0}
            onClick={onSelect ? () => onSelect(zone.id) : undefined}
          >
            <circle cx={x} cy={z} r={ZONE_RADIUS} />
            <circle cx={x} cy={z} r={0.22} className="hq-map-pin" />
            <text x={x} y={z + ZONE_RADIUS + 0.7} textAnchor="middle">{zone.name}</text>
            {count > 0 && (
              <g className="hq-map-count">
                <rect x={x - 1.05} y={z - 0.95} width={2.1} height={0.62} rx={0.31} />
                <text x={x} y={z - 0.52} textAnchor="middle">{count} {count === 1 ? 'home' : 'homes'}</text>
              </g>
            )}
          </g>
        );
      })}
      {LANDMARKS.map((l) => (
        <g
          key={l.id}
          className="hq-map-landmark"
          data-selected={landmark === l.id}
          onClick={onSelectLandmark ? () => onSelectLandmark(l.id) : undefined}
        >
          <circle cx={l.position[0]} cy={l.position[1]} r={0.36} />
          <text x={l.position[0]} y={l.position[1] + 0.16} textAnchor="middle" className="hq-map-landmark-emoji">{l.emoji}</text>
        </g>
      ))}
    </svg>
  );
}
