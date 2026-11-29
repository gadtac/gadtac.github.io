import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.tsx";

const pagesRedirect = sessionStorage.getItem("gh-pages-redirect");
if (pagesRedirect) {
  sessionStorage.removeItem("gh-pages-redirect");
  window.history.replaceState(null, "", pagesRedirect);
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
