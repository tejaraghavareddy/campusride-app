import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "@/App";
import { CampusRideProvider } from "@/data/store";
import { convexClient } from "@/lib/convex";
import "@/index.css";

const app = (
  <BrowserRouter>
    <App />
  </BrowserRouter>
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {convexClient ? (
      <ConvexAuthProvider client={convexClient}>{app}</ConvexAuthProvider>
    ) : (
      // With no deployment configured, the data boundary renders setup instructions
      // instead of leaving public routes blank or crashing without an auth context.
      <CampusRideProvider>{app}</CampusRideProvider>
    )}
  </StrictMode>,
);
