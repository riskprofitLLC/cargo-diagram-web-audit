// 3D-сцена вагона с грузом (задача 5.4, ADR-022). Геометрия — только из scene/geometry.ts:
// дверь посередине борта на стороне DOOR_SIDE (та же, что в 2D), тележки симметричны,
// центр сцены = середина вагона (аудит, пункты 1, 2, 14, 15).
// Единицы: 1 ед. = 1 м, вход — мм. Без drei <Text> (шрифт с CDN ломал офлайн).
import { Component, memo, useMemo, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Edges, Grid } from "@react-three/drei";
import type { Plan, PlacedItem, WagonInfo } from "../api/types";
import {
  MM,
  DOOR_SIDE,
  wagonGeom,
  bogieCentersMm,
  itemBoxScene,
  boxEdgePositions,
  cargoEdgesPositions,
  isContainer,
  colorForType,
  sceneAriaLabel,
  highlightAnnouncement,
  LEGEND_NOTE,
  sceneControlsHelp,
  type WagonGeom,
} from "./geometry";
import { useThemeColors } from "../hooks/useThemeColors";

interface Props {
  wagon: WagonInfo;
  plan: Plan | null;
  highlightIndex?: number | null;
  /** зазор между вагонами сцепа показанного плана, мм (сам план его не несёт) */
  couplingGapMm?: number;
}

class SceneErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() { return this.state.hasError ? this.props.fallback : this.props.children; }
}

function WagonBody({ g }: { g: WagonGeom }) {
  const L = g.L / MM, W = g.W / MM;
  // сцеп (длинномер, ЦМ-943 гл. 10): границы между вагонами пунктиром
  // граница — конец кузова плюс накопленные зазоры: деление общей длины на число
  // вагонов при зазоре сдвигало границы относительно вагонов
  const couplingLines = g.couplingWagons > 1
    ? Array.from({ length: g.couplingWagons - 1 }, (_, i) => ((i + 1) * g.wagonL + i * g.gapMm) / MM)
    : [];
  // открытый ПС: платформа — борта boardH, полувагон — стенки wallH; крыши и двери нет
  const H = (g.open ? (g.wallH || g.boardH) : g.H) / MM;
  const dw = g.doorW / MM, dh = g.doorH / MM;
  const c = useThemeColors();
  const doorZ = (DOOR_SIDE * W) / 2;
  // тележки каждого вагона связки: у сцепа их 2n, а не только у торцов
  const bogies = bogieCentersMm(g);
  return (
    <group>
      {/* пол */}
      <mesh position={[0, -0.03, 0]}>
        <boxGeometry args={[L, 0.06, W]} />
        <meshStandardMaterial color={c.floor} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      {/* координатная сетка на полу (шаг 1 м) */}
      <Grid
        position={[0, 0.005, 0]}
        args={[L, W]}
        cellSize={1}
        cellColor={c.grid}
        sectionSize={5}
        sectionColor={c.gridMajor}
        fadeDistance={L * 2.2}
        infiniteGrid={false}
      />
      {/* стенки: у крытого и полувагона — на всю высоту, у платформы — только борта boardH */}
      {[
        { pos: [-L / 2, H / 2, 0], size: [0.06, H, W] },
        { pos: [L / 2, H / 2, 0], size: [0.06, H, W] },
        { pos: [0, H / 2, -W / 2], size: [L, H, 0.06] },
        { pos: [0, H / 2, W / 2], size: [L, H, 0.06] },
      ].map((w, i) => (
        <mesh key={i} position={w.pos as [number, number, number]}>
          <boxGeometry args={w.size as [number, number, number]} />
          <meshStandardMaterial color={c.wall} transparent opacity={g.open ? 0.55 : 0.28} />
          <Edges threshold={15} color={c.border} />
        </mesh>
      ))}
      {/* границы вагонов сцепа */}
      {couplingLines.map((x) => (
        <mesh key={x} position={[x - L / 2, (g.open ? (g.wallH || g.boardH) : g.H) / MM / 2, 0]}>
          <boxGeometry args={[0.02, (g.open ? (g.wallH || g.boardH) : g.H) / MM, W]} />
          <meshBasicMaterial color={c.border} transparent opacity={0.4} />
        </mesh>
      ))}
      {/* крыша — только у крытого вагона */}
      {!g.open && (
        <mesh position={[0, H + 0.03, 0]}>
          <boxGeometry args={[L, 0.06, W]} />
          <meshStandardMaterial color={c.wall} transparent opacity={0.2} />
        </mesh>
      )}
      {/* контур кузова — Edges на самом меше, без дубля */}
      {!g.open && (
        <mesh position={[0, H / 2, 0]}>
          <boxGeometry args={[L, H, W]} />
          <meshBasicMaterial visible={false} />
          <Edges threshold={15} color={c.border} />
        </mesh>
      )}
      {/* дверной проём посередине борта (x=0) на стороне двери; у открытого ПС,
          цистерны и хоппера проёма нет — меш не нужен */}
      {!g.open && g.doorW > 0 && (
        <mesh position={[0, dh / 2, doorZ + 0.04]}>
          <planeGeometry args={[dw, dh]} />
          <meshBasicMaterial color={c.door} transparent opacity={0.35} side={2} />
          <Edges threshold={15} color={c.door} />
        </mesh>
      )}
      {/* тележки: центр = точка базы, симметрично (как в 2D) */}
      {bogies.map((cx) => {
        const x = (cx - g.L / 2) / MM;
        return (
          <mesh key={cx} position={[x, -0.45, 0]}>
            <boxGeometry args={[1.8, 0.35, 2.2]} />
            <meshStandardMaterial color={c.bogie} />
            <Edges threshold={15} color={c.border} />
          </mesh>
        );
      })}
    </group>
  );
}

interface ItemProps {
  g: WagonGeom;
  p: PlacedItem;
  highlighted: boolean;
}

/** Одно место в сцене. Замемоизировано: подсветка места пересобирает один меш,
 *  а не все места вагона (план из 600+ мест). */
const CargoItem = memo(function CargoItem({ g, p, highlighted }: ItemProps) {
  const { size, position } = itemBoxScene(g, p);
  const container = isContainer(p);
  return (
    <mesh key={p.index} position={position} scale={highlighted ? 1.03 : 1}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={container ? "#b0762a" : colorForType(p.type_id)}
        transparent
        opacity={highlighted ? 1 : 0.88}
        emissive={highlighted ? "#ffffff" : "#000000"}
        emissiveIntensity={highlighted ? 0.3 : 0}
        roughness={container ? 0.55 : 0.4}
      />
    </mesh>
  );
});

/** Ребра всех мест плана одним LineSegments: ребро на каждое место давало по
 *  вызову отрисовки на место — наведение на план из сотен мест подтормаживало. */
function CargoEdges({ g, items }: { g: WagonGeom; items: PlacedItem[] }) {
  const positions = useMemo(() => cargoEdgesPositions(g, items), [g, items]);
  if (positions.length === 0) return null;
  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, positions.length / 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#0b0f14" />
    </lineSegments>
  );
}

/** Желтый контур подсвеченного места — отдельным объектом, рёбра плана не трогаем. */
function HighlightEdges({ g, p }: { g: WagonGeom; p: PlacedItem }) {
  const positions = useMemo(() => {
    const box = itemBoxScene(g, p);
    return new Float32Array(boxEdgePositions(box.size, box.position));
  }, [g, p]);
  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, positions.length / 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#ffd34d" />
    </lineSegments>
  );
}

function CargoItems({ g, plan, highlightIndex }: { g: WagonGeom; plan: Plan; highlightIndex?: number | null }) {
  // сортировка по порядку погрузки (аудит, пункт 13)
  const items = useMemo(() => [...plan.placed].sort((a, b) => a.index - b.index), [plan]);
  const highlighted = highlightIndex == null ? null : items.find((p) => p.index === highlightIndex) ?? null;
  return (
    <group>
      {items.map((p) => (
        <CargoItem key={p.index} g={g} p={p} highlighted={highlightIndex === p.index} />
      ))}
      <CargoEdges g={g} items={items} />
      {highlighted && <HighlightEdges g={g} p={highlighted} />}
    </group>
  );
}

export function WagonScene({ wagon, plan, highlightIndex, couplingGapMm }: Props) {
  // верх груза — для fallback-высоты открытого ПС (платформы)
  const cargoTop = useMemo(
    () => (plan ? plan.placed.reduce((m, p) => Math.max(m, p.z + (p.height ?? 0)), 0) : 0),
    [plan],
  );
  // сцеп (длинномер, ЦМ-943 гл. 10): длина сцепа = n вагонов + зазоры.
  // Геометрия мемоизирована: новый объект при каждом рендере ломал мемоизацию
  // мест — подсветка одного места перерисовывала все места сцены.
  const g = useMemo(
    () => wagonGeom(wagon, cargoTop, plan?.coupling_wagons ?? 1, couplingGapMm),
    [wagon, cargoTop, plan?.coupling_wagons, couplingGapMm],
  );
  const L = g.L / MM;
  const c = useThemeColors();
  // выбранное место озвучиваем: выбор с клавиатуры в таблице/на плане приходит сюда
  const announcement = plan
    ? highlightAnnouncement(highlightIndex, plan.placed)
    : "";
  return (
    <>
      <SceneErrorBoundary fallback={<div className="empty">Не удалось показать объёмную сцену — смотрите план сверху рядом: те же места и цвета</div>}>
        {/* key по вагону: камера пересчитывается при смене модели (аудит, пункт 14);
            канвас непрозрачен для скринридера — роль, подпись и описание задаём на контейнере */}
        <Canvas
          key={wagon.wagon_id}
          role="img"
          aria-label={sceneAriaLabel(wagon, g, plan?.placed.length ?? 0)}
          aria-describedby="wagon-scene-help"
          camera={{ position: [L * 0.85, L * 0.5, L * 0.85], fov: 42 }}
          style={{ background: c.canvasBg }}
          dpr={[1, 2]}
          frameloop="demand"
        >
          <ambientLight intensity={0.55} />
          <directionalLight position={[L * 0.6, L * 1.1, L * 0.4]} intensity={1.2} />
          <directionalLight position={[-L * 0.5, L * 0.6, -L * 0.6]} intensity={0.35} />
          <WagonBody g={g} />
          {plan && <CargoItems g={g} plan={plan} highlightIndex={highlightIndex} />}
          <OrbitControls makeDefault target={[0, 0.6, 0]} maxPolarAngle={Math.PI / 2 - 0.05} />
        </Canvas>
      </SceneErrorBoundary>
      {/* управление и цвета объясняем словами рядом со сценой (вне Canvas —
          доступно скринридеру и клавиатурному фокусу) */}
      <p id="wagon-scene-help" className="muted small">
        {sceneControlsHelp(wagon.type, wagon.open_kind)} {LEGEND_NOTE}
      </p>
      {/* выбор места (в т.ч. с клавиатуры) озвучивается через aria-live */}
      <div role="status" aria-live="polite" className="sr-only">{announcement}</div>
    </>
  );
}
