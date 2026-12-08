// Всплывающее пояснение к полю: обёртка над ui/HintPopover — единая реализация
// (кнопка «?», поповер, Escape). Оставлена ради существующих импортов.
import { HintPopover } from "./ui/HintPopover";

export function Hint({ text }: { text: string }) {
  return <HintPopover text={text} />;
}
