// Таблица последовательности погрузки: сортировка по index (аудит, пункт 13),
// hover/focus синхронизирован с 3D и 2D. tabIndex на строках для клавиатурной навигации.
import { memo, useMemo, useState } from "react";
import type { Plan, PlacedItem } from "../api/types";
import { Hint } from "./Hint";
import { cargoNameOf, orientationText, placeTitle, unplacedAction, unplacedChip } from "./reasons";
import { listKeyStep } from "./kbdNav";
import { resultStatusText } from "./status";
import { floorNoun } from "./planHead";
import { sortedByIndex } from "./planMath";

interface Props {
  plan: Plan;
  highlight: number | null;
  onHover: (index: number | null) => void;
  /** есть ли проём у вагона плана: подсказка порядка говорит о двери только когда она есть */
  hasDoor?: boolean;
  /** тип и род вагона плана: колонка высоты называет опору по устройству вагона */
  wagonType?: string;
  openKind?: "platform" | "gondola" | "dumpcar";
}

/** Порядок погрузки словами. У вагона с проёмом порядок объясняется через дверь;
 *  у вагона без проёма (платформа, полувагон, цистерна, хоппер, думпкар) слова о
 *  двери описывали бы то, чего в нём нет — речь идёт о торцах и середине.
 *  Неизвестная модель — нейтральный текст: не утверждаем ни проём, его отсутствие. */
function orderHint(hasDoor?: boolean): string {
  if (hasDoor !== true) {
    return (
      "Порядок загрузки: места укладывают от торцов вагона к его середине; " +
      "груз, на который что-то опирается, загружают раньше того, что на него опирается."
    );
  }
  return (
    "Порядок загрузки: сначала дальние от двери места у торцов вагона, затем ближе к двери; " +
    "груз, на который что-то опирается, загружают раньше того, что на него опирается."
  );
}

/** Как пользоваться таблицей на практике: грузить по возрастанию номера. */
const PRACTICE_HINT =
  "Как пользоваться: грузите строго по возрастанию номера в колонке «Порядок» — сверху вниз. " +
  "Номер места тот же, что на плане сверху и в ведомости крепления.";

/** Зачем именно такой порядок: практический смысл без нормативных выдумок. */
function whyHint(hasDoor?: boolean): string {
  if (hasDoor !== true) {
    return (
      "Зачем такой порядок: дальнее от торца место кладут первым — иначе оно запрёт проход для " +
      "остального груза; то, что служит опорой, ставят раньше груза, который на него опирается."
    );
  }
  return (
    "Зачем такой порядок: дальнее от двери место кладут первым — иначе оно запрёт проход для " +
    "остального груза; то, что служит опорой, ставят раньше груза, который на него опирается."
  );
}

interface RowProps {
  p: PlacedItem;
  hl: boolean;
  /** строка под клавиатурным фокусом таблицы (aria-activedescendant) */
  kb?: boolean;
  onHover: (index: number | null) => void;
}

/** Строка последовательности. Замемоизирована: наведение места перерисовывает
 *  одну строку, а не всю таблицу из сотен мест. */
const Row = memo(function Row({ p, hl, kb = false, onHover }: RowProps) {
  // подпись поворота считаем один раз на строку: она нужна и в ячейке, и в подсказке
  const orient = orientationText(p.orientation);
  return (
    <tr
      id={`seq-row-${p.index}`}
      className={hl || kb ? "hl" : ""}
      role="row"
      aria-selected={hl || kb}
      onMouseEnter={() => onHover(p.index)}
      onMouseLeave={() => onHover(null)}
    >
      <td>{p.index}</td>
      {/* название места словами: для груза вне справочника — род, габариты и масса,
          а не внутренний код типа (его оставляем в подсказке) */}
      <td title={p.type_id}>{placeTitle(p)}</td>
      <td>{p.x}</td>
      <td>{p.y}</td>
      <td>{p.z}</td>
      {/* подсказка начинается словами, а не кодом поворота: она же доступное имя ячейки */}
      <td className="muted" title={`${orient} — как повёрнут груз: порядок сторон (длина × ширина × высота); код сервера: ${p.orientation}`}>{orient}</td>
    </tr>
  );
});

/** Таблица последовательности. Замемоизирована: перерисовки панели, не связанные
 *  с планом или подсветкой, не перебирают сотни строк заново. */
export const SequenceTable = memo(function SequenceTable({
  plan,
  highlight,
  onHover,
  hasDoor,
  wagonType,
  openKind,
}: Props) {
  // опора мест: у цистерны дно котла, у хоппера и думпкара дно кузова — слово из
  // того же словаря, что в подписях видов, иначе колонка зовёт её полом там, где
  // панель сама говорит «пола нет»
  const floor = floorNoun(wagonType, openKind);
  const placedRows = useMemo(() => sortedByIndex(plan.placed), [plan]);
  // таблица — одна остановка Tab: строки перебираются стрелками, иначе обход
  // плана из сотен мест невозможен с клавиатуры
  const [kbPos, setKbPos] = useState(-1);
  const kbRow = kbPos >= 0 && kbPos < placedRows.length ? placedRows[kbPos] : null;
  // любой неуспех показываем подписью в шапке — пользователь видит причину без StatusBar
  const notFull = plan.result_status !== "SUCCESS";

  return (
    <section className="panel seq" aria-label="Последовательность погрузки">
      <div className="head">
        <h2>Последовательность погрузки</h2>
        {/* пояснения ушли в поповер «?»: текстом в панели они отбирали всю её
            высоту, и таблица мест оставалась невидимой */}
        <Hint text={`${orderHint(hasDoor)} ${whyHint(hasDoor)} ${PRACTICE_HINT}`} />
        <span className={notFull ? "warn" : "muted"} aria-live="polite">
          {resultStatusText(plan.result_status)}
        </span>
      </div>
      <div className="body">
        {placedRows.length === 0 ? (
          <>
            <p className="muted" aria-live="polite">
              {notFull
                ? "Груз не размещён — проверьте параметры и повторите расчёт."
                : "Пустой план — нет размещённых мест."}
            </p>
            {/* у пустого плана нет строк таблицы, но раздел «Не вошло» обязан
                назвать причину сервера: у хоппера без размеченной геометрии весь
                груз уходит в unplaced, и без этой строки экран молчал бы
                «проверьте параметры», хотя причина — в устройстве вагона (v107) */}
            {plan.unplaced.length > 0 && (
              <div className="unplaced-section" aria-label="Не размещённые места">
                <h3>Не вошло (не поместилось)</h3>
                <ul className="fastening">
                  {plan.unplaced.map((u, i) => (
                    <li key={i}>
                      <b title={u.type_id}>{cargoNameOf(u.type_id)}</b>: {u.quantity} шт — {unplacedChip(u.reason).text}
                      <span className="muted"> Что сделать: {unplacedAction(u.reason)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <>
            <table
              className="data"
              data-floor={floor}
              role="grid"
              aria-label="Размещённые места"
              tabIndex={0}
              aria-activedescendant={kbRow ? `seq-row-${kbRow.index}` : undefined}
              onFocus={() => {
              // таблица рисуется только когда места есть — ветка «нет строк» недостижима
              const first = kbPos >=  0 && kbPos < placedRows.length ? kbPos :  0;
              setKbPos(first);
              onHover(placedRows[first].index);
              }}
              onBlur={() => setKbPos(-1)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  if (kbRow) onHover(kbRow.index);
                  return;
                }
                const step = listKeyStep(e.key, placedRows.length, kbPos < 0 ? -1 : kbPos);
                if (step === null) return;
                e.preventDefault();
                setKbPos(step);
                onHover(placedRows[step].index);
              }}
          >
              <thead>
                <tr>
                  <th scope="col">Порядок</th>
                  <th scope="col">Тип груза</th>
                  <th scope="col">Вдоль вагона, мм</th>
                  <th scope="col">Поперёк вагона, мм</th>
                  <th scope="col">{`Высота от ${floor}, мм`}</th>
                  <th scope="col">Поворот груза</th>
                </tr>
              </thead>
              <tbody>
                {placedRows.map((p) => (
                  <Row key={p.index} p={p} hl={highlight === p.index} kb={kbRow?.index === p.index} onHover={onHover} />
                ))}
              </tbody>
            </table>
            {plan.unplaced.length > 0 && (
              <div className="unplaced-section" aria-label="Не размещённые места">
                <h3>Не вошло (не поместилось)</h3>
                <ul className="fastening">
                  {plan.unplaced.map((u, i) => (
                    <li key={i}>
                      <b title={u.type_id}>{cargoNameOf(u.type_id)}</b>: {u.quantity} шт — {unplacedChip(u.reason).text}
                      {/* причина названа — рядом практическая подсказка, что изменить */}
                      <span className="muted"> Что сделать: {unplacedAction(u.reason)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
});