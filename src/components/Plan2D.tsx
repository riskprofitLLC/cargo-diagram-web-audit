// 2D-план сверху (вид сверху, ось X вправо, Y вниз) — как в PDF-эскизе сервера.
// Геометрия — из scene/geometry.ts (единый источник с 3D: дверь посередине борта,
// тележки симметричны). Цвета — из токенов темы. Есть переключатель ярусов
// (аудит, пункт 16: раньше только z===0, и штабель не подсвечивался при наведении).
import { memo, useMemo, useState } from "react";
import type { Plan, PlacedItem, WagonInfo } from "../api/types";
import { wagonGeom, doorRectMm, bogieCentersMm, bogieRectMm, isContainer, colorForType } from "../scene/geometry";
import { useThemeColors } from "../hooks/useThemeColors";
import { listKeyStep } from "./kbdNav";
import { cargoNameOf } from "./reasons";
import { doorDimsText } from "./labels";
import { cargoCenter, cargoMassText, cargoTop as cargoTopOf } from "./planMath";

interface Props {
  wagon: WagonInfo;
  plan: Plan;
  highlightIndex?: number | null;
  onHover?: (index: number | null) => void;
  /** зазор между вагонами сцепа показанного плана, мм (сам план его не несёт) */
  couplingGapMm?: number;
}

interface PlaceProps {
  p: PlacedItem;
  canvasBg: string;
  onHover?: (index: number | null) => void;
}

/** Одно место плана. Вынесено и замемоизировано: наведение подсвечивает одно
 *  место, а не перерисовывает все места вагона (план из 600+ мест). */
const Place = memo(function Place({ p, canvasBg, onHover }: PlaceProps) {
  const container = isContainer(p);
  // габариты места: план может не отдать размеры — рисуем не нулевой минимум
  const len = p.length ?? 0;
  const wid = p.width ?? 0;
  return (
    <g
      role="img"
      aria-label={`место ${p.index}: ${cargoNameOf(p.type_id)}, ${len}×${wid} мм`}
      onMouseEnter={() => onHover?.(p.index)}
      onMouseLeave={() => onHover?.(null)}>
      {/* классы плана: print.css перекрашивает эти части под бумагу — атрибуты
          цвета темы на листе не читаются (тёмная тема печатает чёрный кузов) */}
      <rect
        className="plan-place"
        x={p.x} y={p.y} width={len} height={wid}
        fill={container ? "#b0762a" : colorForType(p.type_id)} fillOpacity={0.8}
        stroke={container ? "#6e4a17" : canvasBg} strokeWidth={container ? 14 : 6}
        strokeDasharray={container ? "60 30" : undefined}
      />
      {len >= 700 && wid >= 500 && (
        <text className="plan-place-num" x={p.x + len / 2} y={p.y + wid / 2 + 90} fill={canvasBg}
          fontSize={260} fontWeight={700} textAnchor="middle">{p.index}</text>
      )}
    </g>
  );
});

/** Панель плана сверху. Замемоизирована: перерисовки панели, не связанные с
 *  планом или подсветкой (счётчик кэша, здоровье API, тема), не трогают план
 *  из сотен мест. */
export const Plan2D = memo(function Plan2D({ wagon, plan, highlightIndex = null, onHover, couplingGapMm }: Props) {
  // верх груза нужен для fallback-высоты открытого вагона (платформы)
  const cargoTop = useMemo(() => cargoTopOf(plan.placed), [plan]);
    // зазор сцепа знает вызывающий (план его не несёт): без него пол короче реального
const g = wagonGeom(wagon, cargoTop, plan.coupling_wagons ?? 1, couplingGapMm);
  const { L, W } = g;
  const c = useThemeColors();
  const [layer, setLayer] = useState<number>(-1); // -1 = все ярусы
  // позиция места под клавиатурным фокусом (в порядке сортировки показанных мест)
  const [kbPos, setKbPos] = useState<number>(-1);

  // ярусы: уникальные z, по возрастанию; 0-й — пол
  const layers = useMemo(() => [...new Set(plan.placed.map((p) => p.z))].sort((a, b) => a - b), [plan]);
  const shown = useMemo(
    () => (layer < 0 ? plan.placed : plan.placed.filter((p) => p.z === layers[layer])),
    [plan, layer, layers],
  );
  // число мест в подписи — столько, сколько показано: при выборе одного яруса на
  // плане остаётся часть мест, а подпись называла общее число плана, и счёт не
  // сходился с нарисованным. На виде «все ярусы» это то же число, что и раньше
  const placesCount = shown.length;
  // высоту борта называем только когда она опубликована: ноль выглядел бы как
  // факт (думпкары и платформы каталога без паспортной высоты борта)
  const boardCaption = g.boardH >  49 ? `борт ${g.boardH} мм` : "борт не опубликован производителем";
  const { totalMass, cx, cy } = useMemo(() => cargoCenter(plan.placed, L, W), [plan.placed, L, W]);

  const door = doorRectMm(g);
  // тележки каждого вагона: у сцепа их по две на вагон (geometry.bogieCentersMm)
  const bogies = bogieCentersMm(g);
  // габариты кузова подписью: высоту называем только когда она опубликована — у
  // части хопперов паспортной высоты нет, и «×0 мм» выглядел бы как факт
  const dimsText = g.H >  49 ? `${L}×${W}×${g.H} мм` : `${L}×${W}, высота не опубликована`;

  // места и подсветка: список мест зависит только от плана и яруса, поэтому
  // наведение перерисовывает один контур, а не все места (план из 600+ мест)
  const places = useMemo(
    () => shown.map((p) => (
      <Place key={p.index} p={p} canvasBg={c.canvasBg} onHover={onHover} />
    )),
    [shown, c, onHover],
  );
  const hl = highlightIndex == null ? null : shown.find((p) => p.index === highlightIndex) ?? null;
  // клавиатурное место: показываем то, на котором стоит обход стрелками
  const kbPlace = kbPos >= 0 && kbPos < shown.length ? shown[kbPos] : null;
  const outline = hl ?? kbPlace;

  return (
    <div className="plan2d">
      <div className="plan2d-toolbar" role="group" aria-label="Ярус плана">
        <button className={`btn ghost sm${layer === -1 ? " active" : ""}`} aria-pressed={layer === -1} onClick={() => setLayer(-1)}>все ярусы</button>
        {layers.map((z, i) => (
          <button key={z} className={`btn ghost sm${layer === i ? " active" : ""}`} aria-pressed={layer === i} onClick={() => setLayer(i)}>
            ярус {i}{z > 0 ? ` (высота ${z} мм)` : ""}
          </button>
        ))}
      </div>
      {/* как читать план сверху: коротко и без терминов. Проём называем только
          когда он есть: у цистерны, хоппера и открытого ПС проёма нет, и
          пояснение звало подписи, которых на чертеже не нарисовано */}
      <p className="muted small">
        Это вид на вагон сверху. Каждый прямоугольник — одно место груза, число внутри — его номер
        из последовательности погрузки; цвет прямоугольника соответствует типу груза (легенда под 3D-видом),
        контейнер обведён пунктиром. Крестик с подписью — центр тяжести всего груза, подписи у колёсных пар
        {g.doorW >  0 ? " и у проёма обозначают эти части вагона" : " обозначают эти части вагона"}.
      </p>
      <p className="muted small">
        Расположение прямоугольников повторяет реальную укладку: слева направо — вдоль вагона, сверху вниз —
        поперёк. Это вид сверху, поэтому ярусы наложены друг на друга: положение прямоугольника на плане ярусом не
        является — чтобы посмотреть один ярус, пользуйтесь кнопками над планом. «все ярусы» показывает весь груз
        целиком, кнопка яруса — только места одной высоты.
        Подпись над планом называет размеры вагона и число мест.
      </p>
      <p className="muted small">
        Наведите курсор на место или пройдите стрелками при фокусе на плане — контур отметит выбранное место,
        и то же место подсветится в 3D-виде и в последовательности погрузки.
      </p>
      {/* план — одна остановка Tab: места перебираются стрелками, иначе обход
          сотен мест невозможен с клавиатуры.
          Запас рамки со всех сторон — место подписям: подпись габаритов стоит над
          кузовом, подпись двери — под бортом, подписи тележек — над тележками у
          самых торцов (у хоппера они вплотную к краю). При меньшем запасе рамка
          срезала подписи — буквы пропадали, подпись не читалась */}
      <svg
        viewBox={`-440 -340 ${L +  880} ${W +  520}`}
        width="100%"
        role="img"
        aria-label="План сверху"
        tabIndex={0}
        onFocus={() => {
          // пустой план: подсвечивать нечего — фокус ничего не сдвигает
          if (shown.length ===  0) {
            setKbPos(-1);
            return;
          }
          const first = kbPos >=  0 && kbPos < shown.length ? kbPos :  0;
          setKbPos(first);
          onHover?.(shown[first].index);
        }}
        onBlur={() => setKbPos(-1)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (kbPlace) onHover?.(kbPlace.index);
            return;
          }
          const step = listKeyStep(e.key, shown.length, kbPos < 0 ? -1 : kbPos);
          if (step === null) return;
          e.preventDefault();
          setKbPos(step);
          onHover?.(shown[step].index);
        }}
      >
        <defs>
          <pattern id="floor" width="400" height="400" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line className="plan-grid" x1="0" y1="0" x2="0" y2="400" stroke={c.grid} strokeWidth={2} />
          </pattern>
        </defs>
        {/* габаритная рамка кузова и пол */}
        <rect className="plan-floor" x={0} y={0} width={L} height={W} fill={c.floor} stroke={c.border} strokeWidth={10} />
        <rect x={0} y={0} width={L} height={W} fill="url(#floor)" />
        {/* тележки: центр прямоугольника = точка базы (как в 3D) */}
        {bogies.map((x) => {
          const r = bogieRectMm(x, g);
          return (
            <g key={x}>
              <rect className="plan-bogie" x={r.x} y={r.y} width={r.w} height={r.h} fill={c.bogie} stroke={c.border} strokeWidth={6} rx={80} />
              <text className="plan-part" x={x} y={W / 2 + 24} fill={c.textDim} fontSize={200} textAnchor="middle">тележка</text>
            </g>
          );
        })}
        {/* дверной проём посередине нижнего борта (та же сторона, что в 3D);
            у открытого вагона, цистерны и хоппера проёма нет — не рисуем «дверь 0×0» */}
        {!g.open && g.doorW > 0 && (
          <>
            <rect className="plan-door" x={door.x} y={W - 20} width={door.w} height={40} fill={c.door} />
            {/* высота проёма не опубликована — причиной, а не «×0» */}
            <text className="plan-part" x={L / 2} y={W + 90} fill={c.door} fontSize={220} textAnchor="middle">
              дверь {doorDimsText(door.w, door.h || null)}
            </text>
          </>
        )}
        {/* места груза: список замемоизирован по плану — наведение не пересобирает
            все места вагона, подсветка рисуется отдельным контуром сверху */}
        {places}
        {outline && (
          /* контур подсветки отдельным объектом: номер места не дублируем —
             иначе он рисуется дважды и выглядит смазанно */
          <rect className="plan-outline" x={outline.x} y={outline.y} width={outline.length ?? 0} height={outline.width ?? 0}
            fill="none" stroke={c.ct} strokeWidth={26} pointerEvents="none" />
        )}
        {/* центр тяжести груза — аббревиатуру не используем, расшифровываем сразу */}
        {totalMass > 0 && (
          <g>
            <line className="plan-ct-line" x1={cx - 150} y1={cy} x2={cx + 150} y2={cy} stroke={c.ct} strokeWidth={14} />
            <line className="plan-ct-line" x1={cx} y1={cy - 150} x2={cx} y2={cy + 150} stroke={c.ct} strokeWidth={14} />
            <text className="plan-part" x={cx + 170} y={cy + 60} fill={c.ct} fontSize={240} fontWeight={600}>
              центр тяжести груза: {cargoMassText(totalMass)}
            </text>
          </g>
        )}
        {/* границы вагонов сцепа: длинномер выходит за пределы одного вагона.
            Граница — конец кузова, а не L/n: при зазоре между вагонами деление
            общей длины на число вагонов сдвигало все границы */}
        {g.couplingWagons > 1 && Array.from({ length: g.couplingWagons - 1 }, (_, i) => (
          <line key={`cpl-${i}`} className="plan-coupling" x1={(i + 1) * g.wagonL + i * g.gapMm} y1={0}
                x2={(i + 1) * g.wagonL + i * g.gapMm} y2={W}
                stroke={c.border} strokeWidth={8} strokeDasharray="120 80" />
        ))}
        <text className="plan-caption" x={L / 2} y={-30} fill={c.textDim} fontSize={220} textAnchor="middle">
          {g.couplingWagons > 1 ? `${g.couplingWagons} вагона сцепом · ` : ""}
          {g.openKind === "gondola"
            ? `${L}×${W}×${g.wallH} мм (полувагон, стенки) · грузоподъёмность ${wagon.payload_t} т · мест: ${placesCount}`
            : g.open
              ? // у думкара груз лежит в кузове, а не на полу платформы: слово из
                // подписи характеристик той же модели, иначе два блока одного
                // экрана называют одну часть вагона по-разному
                `${L}×${W} мм (${g.openKind === "dumpcar" ? "кузов" : "пол"}) · ${boardCaption} · грузоподъёмность ${wagon.payload_t} т · мест: ${placesCount}`
              : `${dimsText} · грузоподъёмность ${wagon.payload_t} т · мест: ${placesCount}`}
        </text>
      </svg>
      {/* экранный читатель зачитывает место, на котором стоит обход стрелками */}
      <p className="sr-only" aria-live="polite">
        {kbPlace ? `место ${kbPlace.index}: ${cargoNameOf(kbPlace.type_id)}` : ""}
      </p>
    </div>
  );
});
