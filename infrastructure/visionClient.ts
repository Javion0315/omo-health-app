import VisionWorker from "./vision.worker?worker";
import type { Look } from "../domain/vision";
let worker: Worker | undefined,
  serial = 0;
const pending = new Map<number, (look?: Look) => void>();
function stop() {
  worker?.terminate();
  worker = undefined;
  for (const finish of pending.values()) finish();
  pending.clear();
}
export function inspectFrame(rgba: Uint8ClampedArray, signal: AbortSignal) {
  return new Promise<Look | undefined>((resolve) => {
    if (signal.aborted) return resolve(undefined);
    if (!worker) {
      worker = new VisionWorker();
      worker.onmessage = ({ data }) => pending.get(data.id)?.(data.look);
      worker.onerror = stop;
    }
    const id = ++serial;
    const timer = setTimeout(stop, 120000);
    const abort = () => finish();
    function finish(value?: Look) {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      pending.delete(id);
      resolve(value);
    }
    signal.addEventListener("abort", abort, { once: true });
    pending.set(id, finish);
    worker.postMessage({ id, rgba }, [rgba.buffer]);
  });
}
let clients = 0;
export function useVisionSession() {
  clients++;
  return () => {
    if (--clients === 0) stop();
  };
}
