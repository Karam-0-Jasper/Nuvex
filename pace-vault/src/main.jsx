import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import { applyTheme, getTheme } from "./theme.js";

applyTheme(getTheme()); // before the first paint, so there is no flash of the wrong theme

createRoot(document.getElementById("root")).render(<React.StrictMode><App /></React.StrictMode>);
