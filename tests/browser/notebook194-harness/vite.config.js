import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import path from "node:path";
const here = path.dirname(fileURLToPath(import.meta.url));
export default { plugins: [react()], root: here, cacheDir: path.resolve(here, "../../../node_modules/.vite-notebook194"), server: { port: 5194, strictPort: true, fs: { allow: [path.resolve(here, "../../..")] } } };
