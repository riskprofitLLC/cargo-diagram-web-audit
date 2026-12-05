import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import App from "./pages/App";
import "./styles/theme.css";
// вид для печати вынесен отдельно: правила только под media print
import "./styles/print.css";

// PWA: service worker (офлайн-работа панели, ADR-021). Новая версия → уведомление и обновление.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && navigator.serviceWorker.controller) {
            if (window.confirm("Доступна новая версия приложения. Обновить сейчас?")) {
              w.postMessage("SKIP_WAITING");
              window.location.reload();
            }
          }
        });
      });
    }).catch(() => {});
  });
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: 1 } },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </React.StrictMode>,
);
