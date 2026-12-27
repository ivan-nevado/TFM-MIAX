import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { loadConfig } from "./lib/auth.ts";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);
loadConfig().catch(() => undefined).finally(() => root.render(<StrictMode><App /></StrictMode>));
