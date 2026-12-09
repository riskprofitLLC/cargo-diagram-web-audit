// Модели вагонов по типам (задача 3D-моделей). Процедурные, из примитивов three.js,
// без внешних ассетов. Единицы — метры, вагон центрирован в (0,0,0), ось X вдоль вагона.
// Геометрия кузова берётся из geometry.ts (единый источник), здесь только отрисовка.
import type { ReactNode } from "react";
import { Edges, Grid } from "@react-three/drei";
import { MM, DOOR_SIDE, bogieCentersMm, type WagonGeom } from "./geometry";
import { useThemeColors, type ThemeColors } from "../hooks/useThemeColors";

interface ModelProps {
  g: WagonGeom;
  c: ThemeColors;
}

/** Тележки: рама + две колёсные пары (ось и два колеса). Центр тележки = точка базы. */
function Bogies({ g, c }: ModelProps) {
  const bogies = bogieCentersMm(g);
  return (
    <>
      {bogies.map((cx) => {
        const x = (cx - g.L / 2) / MM;
        return (
          <group key={cx} position={[x, 0, 0]}>
            {/* рама тележки */}
            <mesh position={[0, -0.42, 0]}>
              <boxGeometry args={[1.8, 0.3, 2.0]} />
              <meshStandardMaterial color={c.bogie} />
              <Edges threshold={15} color={c.border} />
            </mesh>
            {/* колёсные пары: ось вдоль Z, колёса по краям */}
            {[-0.8, 0.8].map((dx) => (
              <group key={dx} position={[dx, -0.46, 0]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.06, 0.06, 1.9, 10]} />
                  <meshStandardMaterial color={c.bogie} />
                </mesh>
                {[-0.85, 0.85].map((z) => (
                  <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.46, 0.46, 0.12, 20]} />
                    <meshStandardMaterial color={c.bogie} />
                    <Edges threshold={15} color={c.border} />
                  </mesh>
                ))}
              </group>
            ))}
          </group>
        );
      })}
    </>
  );
}

/** Автосцепка на торцах: хвостовик + голова (намёк, без деталей механизма). */
function Couplers({ g, c }: ModelProps) {
  const half = g.L / MM / 2;
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * half, -0.35, 0]}>
          <mesh position={[s * 0.35, 0, 0]}>
            <boxGeometry args={[0.7, 0.16, 0.16]} />
            <meshStandardMaterial color={c.bogie} />
          </mesh>
          <mesh position={[s * 0.78, 0, 0]}>
            <boxGeometry args={[0.32, 0.3, 0.26]} />
            <meshStandardMaterial color={c.bogie} />
            <Edges threshold={15} color={c.border} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Пол + координатная сетка (шаг 1 м) — общие для всех типов. */
function Floor({ g, c }: ModelProps) {
  const L = g.L / MM, W = g.W / MM;
  return (
    <>
      <mesh position={[0, -0.03, 0]}>
        <boxGeometry args={[L, 0.06, W]} />
        <meshStandardMaterial color={c.floor} />
        <Edges threshold={15} color={c.border} />
      </mesh>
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
    </>
  );
}

/** Границы вагонов сцепа — пунктирные плоскости по стыкам. */
function CouplingLines({ g, c }: ModelProps) {
  if (g.couplingWagons <= 1) return null;
  const h = (g.open ? (g.wallH || g.boardH) : g.H) / MM;
  const lines = Array.from({ length: g.couplingWagons - 1 }, (_, i) => ((i + 1) * g.wagonL + i * g.gapMm) / MM);
  return (
    <>
      {lines.map((x) => (
        <mesh key={x} position={[x - g.L / MM / 2, h / 2, 0]}>
          <boxGeometry args={[0.02, h, g.W / MM]} />
          <meshBasicMaterial color={c.border} transparent opacity={0.4} />
        </mesh>
      ))}
    </>
  );
}

/** Четыре стенки кузова (крытый/полувагон/думпкар/рефрижератор). */
function Walls({ g, c, height, opacity, tilt = 0 }: ModelProps & { height: number; opacity: number; tilt?: number }) {
  const L = g.L / MM, W = g.W / MM;
  // наклон наружу (думпкар): боковые стенки поворачиваются вокруг нижней кромки
  const sideY = height / 2 + (tilt ? Math.sin(tilt) * (W / 2) * 0.5 : 0);
  return (
    <>
      <mesh position={[-L / 2, height / 2, 0]}>
        <boxGeometry args={[0.06, height, W]} />
        <meshStandardMaterial color={c.wall} transparent opacity={opacity} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      <mesh position={[L / 2, height / 2, 0]}>
        <boxGeometry args={[0.06, height, W]} />
        <meshStandardMaterial color={c.wall} transparent opacity={opacity} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, sideY, (s * W) / 2]} rotation={[s * tilt, 0, 0]}>
          <boxGeometry args={[L, height, 0.06]} />
          <meshStandardMaterial color={c.wall} transparent opacity={opacity} />
          <Edges threshold={15} color={c.border} />
        </mesh>
      ))}
    </>
  );
}

/** Вертикальные рёбра жёсткости на боковых стенах. */
function WallRibs({ g, c, height, step = 1.6 }: ModelProps & { height: number; step?: number }) {
  const L = g.L / MM, W = g.W / MM;
  const ribs: number[] = [];
  for (let x = -L / 2 + step; x < L / 2 - 0.3; x += step) ribs.push(x);
  return (
    <>
      {ribs.map((x) =>
        [1, -1].map((s) => (
          <mesh key={`${x}:${s}`} position={[x, height / 2, (s * (W + 0.06)) / 2]}>
            <boxGeometry args={[0.09, height, 0.05]} />
            <meshStandardMaterial color={c.wall} />
          </mesh>
        )),
      )}
    </>
  );
}

/** Дверной проём посередине борта (только крытые). */
function Door({ g, c }: ModelProps) {
  const W = g.W / MM;
  const dw = g.doorW / MM, dh = g.doorH / MM;
  const doorZ = (DOOR_SIDE * W) / 2;
  return (
    <group>
      <mesh position={[0, dh / 2, doorZ + 0.04]}>
        <planeGeometry args={[dw, dh]} />
        <meshBasicMaterial color={c.door} transparent opacity={0.35} side={2} />
        <Edges threshold={15} color={c.door} />
      </mesh>
      {/* направляющие сдвижной двери сверху и снизу проёма */}
      {[dh + 0.05, -0.05].map((y) => (
        <mesh key={y} position={[0, y, doorZ + 0.03]}>
          <boxGeometry args={[dw + 0.6, 0.07, 0.05]} />
          <meshStandardMaterial color={c.bogie} />
        </mesh>
      ))}
    </group>
  );
}

/** Лестница на торце (подъём на крышу / к люкам). */
function Ladder({ c, x }: { c: ThemeColors; x: number }) {
  const rungs = [0.5, 1.0, 1.5, 2.0, 2.5];
  return (
    <group position={[x, 0, 0]}>
      {[-0.25, 0.25].map((z) => (
        <mesh key={z} position={[0, 1.4, z]}>
          <boxGeometry args={[0.05, 2.8, 0.05]} />
          <meshStandardMaterial color={c.bogie} />
        </mesh>
      ))}
      {rungs.map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[0.05, 0.05, 0.55]} />
          <meshStandardMaterial color={c.bogie} />
        </mesh>
      ))}
    </group>
  );
}

/** Дуговая крыша крытого вагона: полуцилиндр, сплюснутый по высоте. */
function ArchedRoof({ g, c, y }: ModelProps & { y: number }) {
  const L = g.L / MM, W = g.W / MM;
  return (
    <mesh position={[0, y, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.38, 1, 1]}>
      <cylinderGeometry args={[W / 2, W / 2, L, 24, 1, true, 0, Math.PI]} />
      <meshStandardMaterial color={c.wall} transparent opacity={0.35} side={2} />
    </mesh>
  );
}

/** Крытый вагон: стены, дуговая крыша, рёбра, сдвижная дверь, лестницы. */
function CoveredBody({ g, c }: ModelProps) {
  const H = g.H / MM;
  return (
    <>
      <Walls g={g} c={c} height={H} opacity={0.28} />
      <WallRibs g={g} c={c} height={H} />
      <ArchedRoof g={g} c={c} y={H} />
      {/* контур кузова — невидимый меш с рёбрами */}
      <mesh position={[0, H / 2, 0]}>
        <boxGeometry args={[g.L / MM, H, g.W / MM]} />
        <meshBasicMaterial visible={false} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      {g.doorW > 0 && <Door g={g} c={c} />}
      <Ladder c={c} x={-g.L / MM / 2 - 0.05} />
      <Ladder c={c} x={g.L / MM / 2 + 0.05} />
    </>
  );
}

/** Рефрижератор/термос: крытый + машинное отделение в торце. */
function ReeferBody({ g, c }: ModelProps) {
  const H = g.H / MM, L = g.L / MM, W = g.W / MM;
  return (
    <>
      <CoveredBody g={g} c={c} />
      {/* машинное отделение: короб в торце + жалюзи */}
      <mesh position={[-L / 2 + 0.8, H * 0.42, 0]}>
        <boxGeometry args={[1.6, H * 0.72, W * 0.86]} />
        <meshStandardMaterial color={c.bogie} transparent opacity={0.9} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      {[0.25, 0.45, 0.65].map((k) => (
        <mesh key={k} position={[-L / 2 + 1.62, H * k, 0]}>
          <boxGeometry args={[0.04, 0.08, W * 0.6]} />
          <meshStandardMaterial color={c.border} />
        </mesh>
      ))}
    </>
  );
}

/** Полувагон: стенки с рёбрами, без крыши. */
function GondolaBody({ g, c }: ModelProps) {
  const H = (g.wallH || g.H) / MM;
  return (
    <>
      <Walls g={g} c={c} height={H} opacity={0.55} />
      <WallRibs g={g} c={c} height={H} step={1.4} />
    </>
  );
}

/** Думпкар: стенки с наклоном наружу + верхний обвязочный пояс (намёк на откидные борта). */
function DumpcarBody({ g, c }: ModelProps) {
  const H = (g.wallH || g.H) / MM;
  const L = g.L / MM, W = g.W / MM;
  const tilt = 0.14; // ~8° наружу
  return (
    <>
      <Walls g={g} c={c} height={H} opacity={0.55} tilt={tilt} />
      {/* верхний пояс — намёк на откидной борт */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, H + 0.06, (s * (W / 2 + Math.sin(tilt) * H))]} rotation={[s * tilt, 0, 0]}>
          <boxGeometry args={[L, 0.12, 0.1]} />
          <meshStandardMaterial color={c.bogie} />
        </mesh>
      ))}
    </>
  );
}

/** Платформа: рама, низкие борта, стоечные скобы по бортам. */
function PlatformBody({ g, c }: ModelProps) {
  const L = g.L / MM, W = g.W / MM;
  const H = g.boardH / MM;
  const stakes: number[] = [];
  for (let x = -L / 2 + 1.2; x < L / 2 - 0.6; x += 2.2) stakes.push(x);
  return (
    <>
      {H > 0 && <Walls g={g} c={c} height={H} opacity={0.55} />}
      {/* стоечные скобы: короткие стойки над бортом */}
      {stakes.map((x) =>
        [1, -1].map((s) => (
          <mesh key={`${x}:${s}`} position={[x, H + 0.15, (s * (W - 0.1)) / 2]}>
            <boxGeometry args={[0.12, 0.3, 0.12]} />
            <meshStandardMaterial color={c.bogie} />
          </mesh>
        )),
      )}
    </>
  );
}

/** Фитинговая платформа: рама без бортов + фитинговые упоры (угловые). */
function FittingPlatformBody({ g, c }: ModelProps) {
  const L = g.L / MM, W = g.W / MM;
  // упоры под 40-футовый контейнер: две пары по краям + средняя пара
  const xs = [-L / 2 + 0.9, -L / 2 + 6.1, L / 2 - 6.1, L / 2 - 0.9];
  return (
    <>
      {/* хребтовая балка рамы */}
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[L, 0.18, 0.5]} />
        <meshStandardMaterial color={c.bogie} />
      </mesh>
      {xs.map((x) =>
        [1, -1].map((s) => (
          <group key={`${x}:${s}`} position={[x, 0.09, (s * (W - 0.3)) / 2]}>
            {/* фитинговый упор: основание + вертикальный рог */}
            <mesh position={[0, 0.05, 0]}>
              <boxGeometry args={[0.36, 0.1, 0.3]} />
              <meshStandardMaterial color={c.bogie} />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <boxGeometry args={[0.14, 0.22, 0.14]} />
              <meshStandardMaterial color={c.bogie} />
              <Edges threshold={15} color={c.border} />
            </mesh>
          </group>
        )),
      )}
    </>
  );
}

/** Двухъярусная платформа: два яруса стоек и продольных балок. */
function DoubleDeckPlatformBody({ g, c }: ModelProps) {
  const L = g.L / MM, W = g.W / MM;
  // высота яруса: из габарита, если он задан, иначе типовые 2 м на ярус
  const tier = Math.max(g.H / MM, 4) / 2;
  const posts: number[] = [];
  for (let x = -L / 2 + 1.1; x < L / 2 - 0.5; x += 2.4) posts.push(x);
  return (
    <>
      {[1, 2].map((tierIdx) => (
        <group key={tierIdx}>
          {/* продольные балки яруса */}
          {[1, -1].map((s) => (
            <mesh key={s} position={[0, tier * tierIdx, (s * (W - 0.24)) / 2]}>
              <boxGeometry args={[L, 0.14, 0.14]} />
              <meshStandardMaterial color={c.bogie} />
            </mesh>
          ))}
          {/* стойки яруса */}
          {posts.map((x) =>
            [1, -1].map((s) => (
              <mesh key={`${x}:${s}`} position={[x, tier * tierIdx - tier / 2, (s * (W - 0.24)) / 2]}>
                <boxGeometry args={[0.14, tier, 0.14]} />
                <meshStandardMaterial color={c.bogie} />
              </mesh>
            )),
          )}
        </group>
      ))}
    </>
  );
}

/** Цистерна: котёл на раме, колпаки (люки), площадка обслуживания, лестницы. */
function TankBody({ g, c }: ModelProps) {
  const L = g.L / MM, W = g.W / MM;
  const H = g.H / MM;
  const r = Math.min(W / 2, H / 2) * 0.88;
  const cy = 0.55 + r; // центр котла над рамой
  const tankL = L * 0.92;
  return (
    <>
      {/* рама: две хребтовые балки */}
      {[0.45, -0.45].map((z) => (
        <mesh key={z} position={[0, 0.28, z]}>
          <boxGeometry args={[L, 0.3, 0.24]} />
          <meshStandardMaterial color={c.bogie} />
        </mesh>
      ))}
      {/* котёл */}
      <mesh position={[0, cy, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r, r, tankL, 28]} />
        <meshStandardMaterial color={c.wall} transparent opacity={0.5} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      {/* колпаки (люки) сверху */}
      {[-tankL / 4, 0, tankL / 4].map((x) => (
        <mesh key={x} position={[x, cy + r + 0.06, 0]}>
          <cylinderGeometry args={[0.32, 0.36, 0.22, 16]} />
          <meshStandardMaterial color={c.bogie} />
          <Edges threshold={15} color={c.border} />
        </mesh>
      ))}
      {/* площадка обслуживания вдоль котла */}
      <mesh position={[0, cy + r + 0.02, 0]}>
        <boxGeometry args={[tankL * 0.7, 0.05, 0.7]} />
        <meshStandardMaterial color={c.bogie} transparent opacity={0.85} />
      </mesh>
      <Ladder c={c} x={-L / 2 - 0.05} />
      <Ladder c={c} x={L / 2 + 0.05} />
    </>
  );
}

/** Хоппер: верхний кузов + наклонные стенки + воронки снизу + разгрузочные люки. */
function HopperBody({ g, c, dispenser = false }: ModelProps & { dispenser?: boolean }) {
  const L = g.L / MM, W = g.W / MM;
  const H = g.H / MM;
  const topH = H * 0.55;          // высота верхнего (прямого) пояса
  const slopeH = H * 0.45;        // высота наклонной части
  return (
    <>
      {/* наклонная часть: усечённая пирамида (4-гранный конус), растянутая по длине */}
      <mesh position={[0, slopeH / 2, 0]} rotation={[0, Math.PI / 4, 0]}>
        <cylinderGeometry args={[W * 0.71, 0.5, slopeH, 4, 1, true]} />
        <meshStandardMaterial color={c.wall} transparent opacity={0.5} side={2} />
        <Edges threshold={15} color={c.border} />
      </mesh>
      {/* разгрузочные люки снизу */}
      {[-L / 5, L / 5].map((x) => (
        <mesh key={x} position={[x, 0.12, 0]}>
          <boxGeometry args={[1.1, 0.24, 0.9]} />
          <meshStandardMaterial color={c.bogie} />
          <Edges threshold={15} color={c.border} />
        </mesh>
      ))}
      {/* загрузочные люки сверху */}
      {[-L / 4, 0, L / 4].map((x) => (
        <mesh key={x} position={[x, H + 0.05, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.12, 12]} />
          <meshStandardMaterial color={c.bogie} />
        </mesh>
      ))}
      {/* дозатор (хоппер-дозатор): шибер и течка под кузовом */}
      {dispenser && (
        <group>
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[L * 0.55, 0.28, 1.1]} />
            <meshStandardMaterial color={c.bogie} />
            <Edges threshold={15} color={c.border} />
          </mesh>
          <mesh position={[0, 0.08, 0]}>
            <boxGeometry args={[L * 0.4, 0.16, 0.5]} />
            <meshStandardMaterial color={c.bogie} />
          </mesh>
        </group>
      )}
      {/* верхний пояс кузова поднят на высоту наклонной части */}
      <group position={[0, slopeH, 0]}>
        <Walls g={g} c={c} height={topH} opacity={0.5} />
      </group>
    </>
  );
}

/** Общий кузов (неизвестный тип): прежнее поведение — стены и крыша, если не открытый. */
function GenericBody({ g, c }: ModelProps) {
  const H = (g.open ? (g.wallH || g.boardH) : g.H) / MM;
  return (
    <>
      <Walls g={g} c={c} height={H} opacity={g.open ? 0.55 : 0.28} />
      {!g.open && (
        <>
          <mesh position={[0, H + 0.03, 0]}>
            <boxGeometry args={[g.L / MM, 0.06, g.W / MM]} />
            <meshStandardMaterial color={c.wall} transparent opacity={0.2} />
          </mesh>
          <mesh position={[0, H / 2, 0]}>
            <boxGeometry args={[g.L / MM, H, g.W / MM]} />
            <meshBasicMaterial visible={false} />
            <Edges threshold={15} color={c.border} />
          </mesh>
        </>
      )}
      {!g.open && g.doorW > 0 && <Door g={g} c={c} />}
    </>
  );
}

/** Кузов вагона по типу (g.kind). Пол, сетка, тележки, автосцепка и границы сцепа — общие. */
export function WagonBody({ g }: { g: WagonGeom }) {
  const c = useThemeColors();
  let body: ReactNode;
  switch (g.kind) {
    case "covered": body = <CoveredBody g={g} c={c} />; break;
    case "reefer": body = <ReeferBody g={g} c={c} />; break;
    case "gondola": body = <GondolaBody g={g} c={c} />; break;
    case "dumpcar": body = <DumpcarBody g={g} c={c} />; break;
    case "platform": body = <PlatformBody g={g} c={c} />; break;
    case "fitting-platform": body = <FittingPlatformBody g={g} c={c} />; break;
    case "double-deck-platform": body = <DoubleDeckPlatformBody g={g} c={c} />; break;
    case "tank": body = <TankBody g={g} c={c} />; break;
    case "hopper": body = <HopperBody g={g} c={c} />; break;
    case "hopper-dispenser": body = <HopperBody g={g} c={c} dispenser />; break;
    default: body = <GenericBody g={g} c={c} />;
  }
  return (
    <group>
      <Floor g={g} c={c} />
      {body}
      <CouplingLines g={g} c={c} />
      <Bogies g={g} c={c} />
      <Couplers g={g} c={c} />
    </group>
  );
}
