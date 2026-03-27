/// <reference lib="webworker" />

import { RuntimeCore } from "@wasm-sandbox/runtime-core";
import { ShellRuntime } from "@wasm-sandbox/runtime-core/shell";
import { PythonRuntime, type PyodideLike } from "@wasm-sandbox/runtime-core/python";
import type { RuntimeRequest, RuntimeResponse } from "@wasm-sandbox/runtime-contract";

const IDB_NAME = "wasm-sandbox-persist";
const IDB_STORE = "workspace";
const IDB_KEY = "files";

let core: RuntimeCore | null = null;
let shellRef: ShellRuntime | null = null;
const pendingMessages: RuntimeRequest[] = [];

async function init() {
  // @ts-ignore: runtime URL import resolved by the browser, not the bundler
  const wasmshModule = await import("/deps/wasmsh/wasmsh_browser.js");
  await wasmshModule.default("/deps/wasmsh/wasmsh_browser_bg.wasm");
  const wasmShell = new wasmshModule.WasmShell();

  const shell = new ShellRuntime(wasmShell);
  shellRef = shell;

  const python = new PythonRuntime(async (): Promise<PyodideLike> => {
    // @ts-ignore: runtime CDN import resolved by the browser
    const pyModule = await import(
      "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.mjs"
    );
    return pyModule.loadPyodide() as Promise<PyodideLike>;
  });

  core = new RuntimeCore({ hostMode: "browser-worker", shell, python });

  for (const request of pendingMessages) {
    const response = await handleMessage(request);
    self.postMessage(response);
  }
  pendingMessages.length = 0;
}

const initPromise = init();

self.onmessage = async (event: MessageEvent<RuntimeRequest>) => {
  const request = event.data;

  if (!core) {
    pendingMessages.push(request);
    await initPromise;
    return;
  }

  const response = await handleMessage(request);
  self.postMessage(response);
};

async function handleMessage(request: RuntimeRequest): Promise<RuntimeResponse> {
  if (request.method === "persist") {
    return handlePersist(request.id);
  }
  if (request.method === "restore") {
    return handleRestore(request.id);
  }
  return core!.dispatch(request);
}

// ---- IndexedDB persistence ----

async function handlePersist(id: string): Promise<RuntimeResponse> {
  if (!shellRef) {
    return { id, error: { code: -1, message: "Shell not available" } };
  }

  const { files, dirs } = shellRef.walkTree("/workspace");

  // Serialize to a storable format
  const data: { dirs: string[]; files: Array<{ path: string; bytes: number[] }> } = {
    dirs: [...dirs].sort(),
    files: [],
  };
  for (const [path, bytes] of files) {
    data.files.push({ path, bytes: Array.from(bytes) });
  }

  await idbPut(data);
  return { id, result: { ok: true, fileCount: data.files.length } };
}

async function handleRestore(id: string): Promise<RuntimeResponse> {
  if (!shellRef) {
    return { id, error: { code: -1, message: "Shell not available" } };
  }

  const data = await idbGet();
  if (!data) {
    return { id, result: { ok: true, fileCount: 0, message: "No persisted state found" } };
  }

  // Recreate directories
  for (const dir of data.dirs) {
    shellRef.run(`mkdir -p '${dir}'`);
  }

  // Restore files
  for (const file of data.files) {
    shellRef.writeFile(file.path, new Uint8Array(file.bytes));
  }

  return { id, result: { ok: true, fileCount: data.files.length } };
}

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(data: any): Promise<void> {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(data, IDB_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

async function idbGet(): Promise<any> {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}
