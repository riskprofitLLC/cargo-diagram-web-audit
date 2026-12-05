// Вагон показанного плана для подписей блоков результата. Берём по номеру
// модели самого плана, а не выбору формы: после смены модели без пересчёта
// на экране остаётся прошлый план, и его блоки описывают его вагон.
// Каталог сервера знает тип и род открытого ПС любой модели; клиентский
// справочник добавляет проём — в каталоге сервера его нет.
import { WAGON_LIST } from "../api/wagons";
import type { CatalogWagon } from "../api/types";

export interface PlanWagonKind {
	type?: string;
	openKind?: "platform" | "gondola" | "dumpcar";
	/** проём есть у крытого вагона; модель вне клиентского справочника — неизвестно */
	hasDoor?: boolean;
}

export function planWagonKind(wagonId: string, catalog?: CatalogWagon[] | null): PlanWagonKind {
	const fromCatalog = catalog?.find((w) => w.wagon_id === wagonId);
	const fromSeed = WAGON_LIST.find((w) => w.wagon_id === wagonId);
	const type = fromCatalog?.type ?? fromSeed?.type;
	return {
		type,
		openKind: fromCatalog?.open_kind ?? fromSeed?.open_kind,
		// проём: у модели справочника — по её данным (у 13-401 в сиде поля door нет,
		// хотя платформа проёма и не имеет — отсутствие поля не должно означать
		// «проём есть»); у остальных — по типу из каталога (крытый вагон всегда с
		// дверным проёмом, открытый ПС, цистерна и хоппер — без него)
		hasDoor: fromSeed
			? fromSeed.type === "covered"
				? fromSeed.door != null
				: false
			: type === "covered"
				? true
				: type
					? false
					: undefined,
	};
}