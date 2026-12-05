// Граница ошибок ленивой 3D-сцены: сбой загрузки чанка или рендера сцены не
// должен уносить всю панель — план сверху, последовательность и ведомость
// крепления остаются рабочими, причина видна пользователю.
import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

export class SceneErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  // сбой вложенного рендера запоминаем и показываем заглушку вместо сцены
  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty">
        <div className="empty-title">3D-сцена не загрузилась</div>
        <div className="muted">
          План сверху, последовательность погрузки и ведомость крепления доступны ниже — причина сбоя в консоли браузера.
        </div>
      </div>
    );
  }
}