import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { MaintenancePage } from "./components/MaintenancePage";
import "./styles.css";

const MAINTENANCE_MODE = import.meta.env.VITE_MAINTENANCE_MODE !== "false";

createRoot(document.getElementById("root")!).render(
  <StrictMode>{MAINTENANCE_MODE ? <MaintenancePage /> : <App />}</StrictMode>,
);
