import { registerRootComponent } from "expo";
import { ErrorBoundary } from "./components/ErrorBoundary";
import App from "./App";

// Minimal mount verification: log to console so we can confirm the module loaded.
console.log("[SMIU mobile] index.tsx loaded");

function Root() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

registerRootComponent(Root);

export default Root;