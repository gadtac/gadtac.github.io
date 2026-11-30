import React from "react";
import ReactDOM from "react-dom/client";

const pagesRedirect = sessionStorage.getItem("gh-pages-redirect");
if (pagesRedirect) {
  sessionStorage.removeItem("gh-pages-redirect");
  window.history.replaceState(null, "", pagesRedirect);
}

void import("./App.tsx").then(({ default: App }) => {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
