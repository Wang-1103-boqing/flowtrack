import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App"; // <--- 确保这里是 ./App，不是 ./App.tsx

const rootElement = document.getElementById("root");
const root = createRoot(rootElement);

root.render(
  <StrictMode>
    <App />
  </StrictMode>
);
