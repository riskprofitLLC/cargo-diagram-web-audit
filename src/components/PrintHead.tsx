// Заголовок листа для печати: на экране скрыт (display:none в theme.css),
// на бумаге даёт контекст плана — модель, номер плана и число размещённых мест.
interface Props {
  wagonName?: string | null;
  wagonId: string;
  planId: string;
  placedCount: number;
}

export function PrintHead({ wagonName, wagonId, planId, placedCount }: Props) {
  return (
    <div className="print-head">
      <b>{wagonName ?? `Вагон модели ${wagonId}`}</b> · план {planId} · размещено мест: {placedCount}
    </div>
  );
}