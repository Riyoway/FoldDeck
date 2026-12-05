import React from "react";
import ReactDOM from "react-dom/client";
import { MotionConfig } from "motion/react";
import { LocaleProvider } from "./i18n";
import "./index.css";
import App from "./App";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <LocaleProvider><MotionConfig reducedMotion="user"><App /></MotionConfig></LocaleProvider>
  </React.StrictMode>,
);
