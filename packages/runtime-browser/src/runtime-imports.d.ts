// Type declarations for runtime URL imports used in the browser worker

declare module "/deps/wasmsh/wasmsh_browser.js" {
  export class WasmShell {
    free(): void;
    cancel(): string;
    // wasmsh WASM shell methods (not Node child_process)
    init(step_budget: bigint): string;
    list_dir(path: string): string;
    read_file(path: string): string;
    write_file(path: string, data: Uint8Array): string;
    // shell command method
    exec(input: string): string;
  }
  export default function init(wasmUrl: string): Promise<void>;
}

declare module "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.mjs" {
  export function loadPyodide(options?: any): Promise<any>;
}
