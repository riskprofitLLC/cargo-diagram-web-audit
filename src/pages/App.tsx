// Главная страница панели: шапка, форма комплекта слева, 3D + 2D, последовательность и крепление.
// Разбито на компоненты и хуки (аудит, Фаза 2).
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, WAGON_LIST } from "../api/client";
import type { CalcRequest, Plan, WagonInfo } from "../api/types";
import { Plan2D } from "../components/Plan2D";
import { Header } from "../components/Header";
import { RequestForm } from "../components/RequestForm";
import { StatusBar } from "../components/StatusBar";
import { SequenceTable } from "../components/SequenceTable";
import { cargoNameOf, placeTitle, presetTitlesInText } from "../components/reasons";
import { FasteningPanel } from "../components/FasteningPanel";
import { planWagonKind } from "../components/planWagon";
import { hintWithSizeNoun, hintWithoutZeroBoard } from "../components/planHead";
import { ComparePanel } from "../components/ComparePanel";
import { MultiSummary } from "../components/MultiSummary";
import { SchemeHint } from "../components/SchemeHint";
import { Hint } from "../components/Hint";
import { PlanWarnings } from "../components/PlanWarnings";
import { PrintHead } from "../components/PrintHead";
import { FirstScreen } from "../components/FirstScreen";
import { SceneErrorBoundary } from "../components/SceneErrorBoundary";
import { COMPLIANCE_LABEL } from "../components/status";
import { MULTI_MODE_NOTE } from "../components/labels";
import { History } from "./History";
import { Catalog } from "./Catalog";
import { NormsVerification } from "./NormsVerification";
import { ExportPage } from "./ExportPage";
import { ProjectStatus } from "./ProjectStatus";
import { PassportGapsPanel } from "../components/PassportGapsPanel";
import { CatalogStatePanel } from "../components/CatalogStatePanel";
import { savePlanOffline, loadOfflinePlans } from "../api/offline";
import { useTheme } from "../hooks/useTheme";
import { useApiHealth } from "../hooks/useApiHealth";
import type { MultiWagonResult } from "../api/types";
import { useCalc } from "../hooks/useCalc";
import { useCalcMulti } from "../hooks/useCalcMulti";
import { colorForType, planHint, sceneHint, sceneViewHint, wagonGeom } from "../scene/geometry";
import { cargoTop as cargoTopOf, cargoTypeIds } from "../components/planMath";

const WagonScene = lazy(() => import("../scene/WagonScene").then((m) => ({ default: m.WagonScene })));

const DEFAULT_WAGON = "11-217";
const FALLBACK_WAGON: WagonInfo = WAGON_LIST.find((w) => w.wagon_id === DEFAULT_WAGON)!;

function defaultRequest(): CalcRequest {
  return {
    wagon_id: DEFAULT_WAGON,
    goal: "max_fit",
    time_limit_s: 5,
    seed: 1,
    items: [
      {
        type_id: "box-600x400x400",
        length: 600,
        width: 400,
        height: 400,
        mass: 20,
        quantity: 40,
        stackable: true,
        max_load_on_top: 200,
        kind: "box",
        category: "tarno-shtuchny",
        allowed_orientations: ["xyz", "yxz"],
      },
      {
        type_id: "box-1200x800x600",
        length: 1200,
        width: 800,
        height: 600,
        mass: 80,
        quantity: 20,
        stackable: true,
        max_load_on_top: 120,
        kind: "box",
        category: "tarno-shtuchny",
        allowed_orientations: ["xyz", "yxz"],
      },
    ],
  };
}

export type Tab = "calc" | "history" | "catalog" | "gaps" | "norms" | "export" | "status";

/** NEEDS_DATA: вместо сырого кода вида схемы — понятная причина нехватки данных. */
function complianceHint(status: Plan["norms"]["compliance_status"]): string {
  // сервер может не отдать вид схемы — причина нехватки данных понятнее любого кода
  if (!status || status === "NOT_CHECKED") return "серверу не хватает информации для полного расчёта";
  // новый код вне контракта тоже объясняем словами, а не показываем как есть
  return COMPLIANCE_LABEL[status] ?? "сервер вернул неизвестный вид схемы — уточните нормативные данные";
}

export default function App() {
  const [tab, setTab] = useState<Tab>("calc");
  const [themeMode, resolved, setTheme] = useTheme();
  const health = useApiHealth();
  const [req, setReq] = useState<CalcRequest>(defaultRequest);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [offlineCount, setOfflineCount] = useState(() => loadOfflinePlans().length);
  const [multiMode, setMultiMode] = useState(false);

  const wagons = useQuery({ queryKey: ["wagons"], queryFn: () => api.wagons() });
  // типы ПС моделей — из единого каталога сервера: без них 300+ моделей вне
  // клиентского сида сливаются в группу «Другие» вместо цистерн и хопперов
  const catalogQ = useQuery({ queryKey: ["catalog"], queryFn: () => api.catalog() });
  const serverTypes = useMemo(() => {
    const list = catalogQ.data?.wagons;
    if (!list) return null;
    const out: Record<string, { type?: string; open_kind?: string }> = {};
    for (const w of list) out[w.wagon_id] = { type: w.type, open_kind: w.open_kind ?? undefined };
    return out;
  }, [catalogQ.data]);
  // роды груза выбранной модели из каталога сервера: матрица «груз→вагон»
  // проверяется до запроса, иначе сервер отвечает текстом с внутренними кодами
  const allowedCategories = useMemo(() => {
    const list = catalogQ.data?.wagons;
    if (!list) return undefined;
    const found = list.find((w) => w.wagon_id === req.wagon_id);
    return found?.cargo_categories.map((c) => c.category);
  }, [catalogQ.data, req.wagon_id]);
  const wagonQ = useQuery<WagonInfo>({ queryKey: ["wagon", req.wagon_id], queryFn: () => api.wagon(req.wagon_id) });
  // модель неизвестна клиенту и не пришла с сервера — не подменяем молча 11-217
  const wagon = wagonQ.data ?? WAGON_LIST.find((w) => w.wagon_id === req.wagon_id) ?? null;
  // название модели показанного плана: заголовок листа должен называть ту модель,
  // для которой построен план, а не выбранную сейчас в форме. Локальный
  // справочник — без запроса; неизвестная модель назовётся своим номером
  const planWagonName = useMemo(
    () => WAGON_LIST.find((w) => w.wagon_id === plan?.wagon_id)?.name,
    [plan],
  );

  const calc = useCalc(
    useCallback((p: Plan) => {
      setPlan(p);
      savePlanOffline(p);
      setOfflineCount(loadOfflinePlans().length);
    }, []),
  );
  // «минимум вагонов»: показываем план первого вагона, сводку — все
  const calcMulti = useCalcMulti(
    useCallback((r: MultiWagonResult) => {
      if (r.plans.length > 0) {
        setPlan(r.plans[0]);
        savePlanOffline(r.plans[0]);
        setOfflineCount(loadOfflinePlans().length);
      }
    }, []),
  );
  const multi = calcMulti.result;

  // Запуск одного режима снимает итог и причину отказа другого: иначе после
  // мультивагона на экране остаётся его сводка, а после отказа — чужая ошибка.
  const runCalc = useCallback(() => {
    calcMulti.clear();
    calc.run(req);
  }, [req, calc, calcMulti]);
  const runMulti = useCallback(() => {
    calc.clear();
    calcMulti.run(req);
  }, [req, calc, calcMulti]);

  // Правка запроса после отказа снимает устаревшую причину: она описывает прежний
  // комплект, а на бумаге уходила бы рядом с чужим содержимым — заголовком одной
  // модели и ведомостью другой.
  const shownReq = useRef(req);
  useEffect(() => {
    if (shownReq.current === req) return;
    shownReq.current = req;
    calc.clearError();
    calcMulti.clearError();
  }, [req, calc, calcMulti]);

  // Ctrl/Cmd+Enter — рассчитать
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // оба режима расчёта: иначе Ctrl+Enter поверх мультивагона начинает второй расчёт
      const busy = calc.state === "running" || calcMulti.state === "running";
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && tab === "calc" && !busy) {
        e.preventDefault();
        runCalc();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [req, tab, runCalc, calc.state, calcMulti.state]);

  // Отказ расчёта не удаляет прежний план сам — не показываем его: размещённые
  // места прошлого запуска под шапкой текущего состояния вводят в заблуждение.
  const failed = calc.state === "error" || calcMulti.state === "error";
  const shownPlan = failed ? null : plan;
  // какой вагон комплекта показан: план узнаём по ссылке на объект — это не
  // зависит от того, различает ли сервер plan_id вагонов комплекта
  const multiShownIndex =
    multi && shownPlan ? multi.plans.findIndex((p) => p === shownPlan) : -1;
  // показать план другого вагона комплекта и сохранить его в офлайн-кэш: сервер
  // выдаёт каждому вагону свой plan_id (волна, что убрала общий «local» — иначе
  // экспорт отвечал 404, а кэш перетирал планы), поэтому запись не затирает
  // план первого вагона. Без этого у вагона оставался только первый план
  const showMultiWagon = useCallback((p: Plan) => {
    setPlan(p);
    savePlanOffline(p);
    setOfflineCount(loadOfflinePlans().length);
  }, []);

  // вагон ПОКАЗАННОГО плана: после смены модели в форме без пересчёта на экране
  // остаётся прошлый план, и чертеж обязан считаться по его модели — иначе пол,
  // проём и борта берутся у выбранной в форме модели, а места плана лежат в
  // координатах другой (подписи блоков уже берут модель плана)
  const planWagonQ = useQuery<WagonInfo>({
    queryKey: ["wagon", shownPlan?.wagon_id ?? ""],
    queryFn: () => api.wagon(shownPlan!.wagon_id),
    enabled: !!shownPlan,
  });
  const planWagon = useMemo(() => {
    const id = shownPlan?.wagon_id;
    if (!id) return null;
    return planWagonQ.data ?? WAGON_LIST.find((w) => w.wagon_id === id) ?? null;
  }, [shownPlan, planWagonQ.data]);

  // вагон показанного плана для подписей блоков результата: каталог сервера знает
  // тип и род открытого ПС любой модели, клиентский справочник — проём. Берём по
  // модели плана, а не выбору формы: после смены модели без пересчёта на экране
  // остаётся прошлый план, и его блоки описывают его вагон
  const planKind = useMemo(
    () => (shownPlan ? planWagonKind(shownPlan.wagon_id , catalogQ.data?.wagons) : null),
    [shownPlan , catalogQ.data],
  );

  // сводки по плану — один раз на план: панель перерисовывается на каждом наведении на место
  const types = useMemo(() => (shownPlan ? cargoTypeIds(shownPlan.placed) : []), [shownPlan]);
  // подписи легенды словом: для груза вне справочника — род, габариты и масса,
  // а не внутренний код типа (он остаётся в подсказке)
  const typeLabels = useMemo(() => {
    const out: Record<string, string> = {};
    if (!shownPlan) return out;
    // первое место типа назначает подпись легенды — как в cargoTypeIds
    for (const p of shownPlan.placed) {
      if (!(p.type_id in out)) out[p.type_id] = placeTitle(p);
    }
    return out;
  }, [shownPlan]);
  // верх груза — для fallback-высоты открытого ПС (платформы) в 2D/3D
  const cargoTop = useMemo(() => (shownPlan ? cargoTopOf(shownPlan.placed) : 0), [shownPlan]);
  // геометрия подписей — та же, что у плана и сцены: сцеп считается по числу
  // вагонов плана, иначе подпись называла длину одного вагона при чертеже всего сцепа
  // зазор между вагонами сцепа показанного плана: сам план его не несёт (в ответе
  // только coupling_wagons), поэтому берём из запроса этой сессии — и только когда
  // число вагонов сцепа совпадает с планом. Иначе план от другого запроса, и
  // геометрия ушла бы по чужому зазору; при несовпадении рисуем стык в стык.
  const couplingGapMm = useMemo(() => {
    const wagons = shownPlan?.coupling_wagons ?? 1;
    if (wagons <= 1) return 0;
    return req.coupling?.wagons === wagons ? req.coupling.inter_wagon_gap_mm ?? 0 : 0;
  }, [shownPlan?.coupling_wagons, req.coupling]);

  // текст отказа одного экрана: оба режима расчёта показывают его в одной строке
  const calcErrorText = calc.error ?? calcMulti.error ?? "";

  const g = useMemo(
    // геометрия подписей и чертежей — по вагону плана: смена модели в форме без
    // пересчёта не должна перерисовывать прошлый план на чужом полу
    () => wagonGeom(planWagon ?? wagon ?? FALLBACK_WAGON, cargoTop, shownPlan?.coupling_wagons ?? 1, couplingGapMm),
    [planWagon, wagon, cargoTop, shownPlan, couplingGapMm],
  );

  return (
    <div className="app">
      <Header
        tab={tab}
        onTab={setTab}
        health={health}
        offlineCount={offlineCount}
        themeMode={themeMode}
        resolved={resolved}
        onTheme={setTheme}
      />
      <div className="app-main">
        {tab === "history" ? (
          <div className="workspace">
            <History
              onOpenPlan={(p) => {
                setPlan(p);
                setTab("calc");
              }}
            />
          </div>
        ) : tab === "catalog" ? (
          <div className="workspace">
            {/* выбор модели в каталоге уходит в форму расчёта этой моделью */}
            <Catalog
              onSelectWagon={(id) => {
                setReq((prev) => ({ ...prev, wagon_id: id }));
                setTab("calc");
              }}
            />
          </div>
        ) : tab === "gaps" ? (
          <div className="workspace">
            <CatalogStatePanel />
            <PassportGapsPanel />
          </div>
        ) : tab === "norms" ? (
          <NormsVerification plan={shownPlan} onOpenCalc={() => setTab("calc")} />
        ) : tab === "export" ? (
          <ExportPage plan={shownPlan} onOpenCalc={() => setTab("calc")} />
        ) : tab === "status" ? (
          <ProjectStatus />
        ) : wagon === null ? (
          <div className="workspace">
            <div className="empty center">
              {/* модель не названа — пустые кавычки выглядят поломкой подписи */}
              <div className="empty-title">
                {req.wagon_id ? `Модель вагона «${req.wagon_id}» недоступна` : "Модель вагона не выбрана"}
              </div>
              <div className="muted">
                Сервер не вернул характеристики этой модели, а в клиентском справочнике её нет. Выберите другую модель.
              </div>
            </div>
          </div>
        ) : (
          <>
            <RequestForm
              req={req}
              wagon={wagon}
              serverWagons={wagons.data ?? null}
              serverTypes={serverTypes}
              allowedCategories={allowedCategories}
              catalog={catalogQ.data?.wagons ?? null}
              running={calc.state === "running" || calcMulti.state === "running"}
              elapsedS={calcMulti.state === "running" ? calcMulti.elapsedS : calc.elapsedS}
              onChange={setReq}
              onSubmit={runCalc}
              onCancel={calc.cancel}
              multiMode={multiMode}
              onMultiMode={setMultiMode}
              onSubmitMulti={runMulti}
            />
            <main className="workspace">
              {(calc.state === "cancelled" || calcMulti.state === "cancelled") && (
                <div className="statusbar warn" role="status">
                  <span className="chip warn">
                    <span className="dot" />
                    Расчёт отменён пользователем
                  </span>
                </div>
              )}
              {/* причина отказа видна и без плана: отказ первого расчёта не должен молчать */}
              {(calc.error || calcMulti.error) && (
                <div className="statusbar fail" role="alert">
                  <span className="chip bad">
                    <span className="dot" />
                    {/* текст отказа приходит от сервера с внутренними кодами места
                        («количество места dump-ore…») — называем груз словом тем же
                        словарём, что и панели плана (приёмка зоны «думпкар») */}
                    {presetTitlesInText(calcErrorText, req.items)}
                  </span>
                </div>
              )}
              {shownPlan ? (
                <>
                  {multi && (
                    <MultiSummary
                      multi={multi}
                      hasDoor={(planWagon ?? wagon)?.door != null}
                      onShowPlan={showMultiWagon}
                      shownIndex={multiShownIndex}
                    />
                  )}
                  {multi && (
                    <div className="statusbar">
                      <span className="chip" title="Сколько вагонов нужно под весь комплект груза">вагонов нужно: {multi.total_wagons}</span>
                      <span className="chip" title="Оценка сервера: сколько вагонов нужно при идеальной загрузке">
                        минимум возможный: {multi.estimated_min}
                      </span>
                      <span className="chip" title={multi.all_placed ? "Весь комплект груза размещён" : "Часть груза не поместилась в вагоны"}>
                        {multi.all_placed ? "груз размещён полностью" : "груз размещён частично"}
                      </span>
                      {multi.unplaced.length > 0 && (
                        <span className="chip bad" title="Груз, который не поместился в отведённые вагоны">
                          <span className="dot" />
                          не поместилось: {multi.unplaced.map((u) => `${cargoNameOf(u.type_id)}×${u.quantity}`).join(", ")}
                        </span>
                      )}
                      {/* подпись режима — из общего словаря: та же формулировка, что в сводке по вагонам */}
                  <span className="muted small">{MULTI_MODE_NOTE}</span>
                    </div>
                  )}
                  {/* проём берём у вагона показанного плана, а не у выбранной в форме модели:
                      после смены модели без пересчёта на экране остаётся прошлый
                      план — отказ по проёму должен звучать по его вагону */}
                  {/* вид вагона плана: причина неприменимости нормы называет ещё и его */}
                  <StatusBar
                    plan={shownPlan}
                    hasDoor={planKind?.hasDoor}
                    wagonType={planKind?.type}
                    openKind={planKind?.openKind}
                  />
                  {/* заголовок листа для печати: на бумаге нужен контекст плана.
                      Модель берём из самого плана, а не из текущего выбора формы:
                      после смены модели без пересчёта (кнопка заблокирована
                      матрицей «груз → вагон») на лист уходил заголовок одной
                      модели с содержимым плана другой */}
                  <PrintHead
                    wagonName={planWagonName}
                    wagonId={shownPlan.wagon_id}
                    planId={shownPlan.plan_id}
                    placedCount={shownPlan.placed.length}
                  />
                  {shownPlan.result_status === "NEEDS_DATA" && (
                    <div className="statusbar warn" role="status">
                      <span className="chip warn">
                        <span className="dot" />
                        Нужны дополнительные данные: {complianceHint(shownPlan.norms.compliance_status)}
                      </span>
                    </div>
                  )}
                  <div className="views">
                    {/* сцену на бумаге не печатаем: она служебная для экрана */}
                    <section className="view-card scene">
                      <div className="head">
                        <h2>3D — вагон и груз</h2>
                        <div className="spacer" />
                        <span className="muted small">
                          база {g.base} мм ·{" "}
                          {/* у цистерны, хоппера и думкара пола нет: слово о габаритах
                              берём из характеристик той же модели */}
                          {hintWithSizeNoun(`пол ${g.L}×${g.W} мм`, planKind?.type, planKind?.openKind)} ·{" "}
                          {/* высота борта не опубликована — причина вместо «борт 0 мм» */}
                          {hintWithoutZeroBoard(sceneHint(g))}{" "}
                          {/* единицы измерения расшифровываем при первом показе */}
                          <Hint text="Все размеры — в миллиметрах (мм). База — расстояние между тележками вагона, пол — полезные длина и ширина для груза." />
                        </span>
                      </div>
                      <div className="body">
                        <SceneErrorBoundary>
                          <Suspense fallback={<div className="empty">Загрузка 3D…</div>}>
                            <WagonScene wagon={planWagon ?? wagon} plan={shownPlan} highlightIndex={highlight}
                              couplingGapMm={couplingGapMm} />
                          </Suspense>
                        </SceneErrorBoundary>
                      </div>
                      <div className="legend">
                        {types.map((t) => (
                          // подсказка — доступное имя элемента: сначала название груза,
                          // код типа идёт в конце, иначе скринридер зачитал бы «box-600x400x400»
                          <span key={t} title={`${typeLabels[t]} — код типа в системе: ${t}`}>
                            <span className="sw" style={{ background: colorForType(t) }} />
                            {typeLabels[t]}
                          </span>
                        ))}
                      </div>
                      {/* что означают цвета и подписи: цвет квадрата = тип груза, имя — рядом */}
                      <p className="muted small">
                        Цвет квадрата соответствует типу груза, название типа написано рядом. Тот же цвет у мест
                        этого груза в 3D-виде и на плане сверху — по нему можно найти места одного типа.
                      </p>
                      {/* как показан объёмный вид — словами, без обещаний */}
                      {/* как на самом деле показан объёмный вид — одним словарём со
                          сценой: разреза тут нет, стены полупрозрачные (приёмка зоны
                          «думпкар»: подпись обещала разрез, которого сцена не делает) */}
                      <p className="muted small">{sceneViewHint(g)}</p>
                    </section>
                    <section className="view-card">
                      <div className="head">
                        <h2>План сверху</h2>
                        <div className="spacer" />
                        <span className="muted small">
                          {hintWithSizeNoun(
                            hintWithoutZeroBoard(planHint(g)),
                            planKind?.type,
                            planKind?.openKind,
                          )}
                        </span>
                      </div>
                      <div className="body scroll">
                        <Plan2D wagon={planWagon ?? wagon} plan={shownPlan} highlightIndex={highlight}
                          onHover={setHighlight} couplingGapMm={couplingGapMm} />
                      </div>
                    </section>
                  </div>
                  <div className="bottom">
                    <SequenceTable plan={shownPlan} highlight={highlight} onHover={setHighlight} hasDoor={planKind?.hasDoor}
                      wagonType={planKind?.type} openKind={planKind?.openKind} />
                    {/* подписи блоков результата берём по вагону показанного плана:
                      после смены модели без пересчёта на экране остаётся прошлый план,
                      и его ведомость описывает вагон плана, а не выбор формы */}
                    <FasteningPanel plan={shownPlan} wagonType={planKind?.type} openKind={planKind?.openKind} />
                    <PlanWarnings plan={shownPlan} />
                    {/* тип вагона из каталога сервера: род груза для типовой схемы по номеру
                      модели не определить — цистерны бывают с префиксом 13-, хопперы с 11- */}
                  <SchemeHint wagonId={req.wagon_id} wagonType={wagon.type} openKind={wagon.open_kind} />
                    <ComparePanel req={req} />
                  </div>
                  {/* единицы измерения расшифровываем при первом показе плана:
                      пояснения панелей ушли в поповеры «?», а расшифровка должна
                      оставаться на виду у всех чисел плана */}
                  <p className="muted small units-note">
                    Единицы измерения: мм — миллиметры, т — тонны, тс — тонна-сила, кг — килограммы.
                  </p>
                </>
              ) : (
                /* первый экран: что это за сервис, куда идти и какой первый шаг */
                <FirstScreen />
              )}
            </main>
          </>
        )}
      </div>
    </div>
  );
}
