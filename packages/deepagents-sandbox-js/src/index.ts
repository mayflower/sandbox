import type {
  SandboxBackendProtocol,
  ExecuteResponse,
  FileInfo,
  FileData,
  GrepMatch,
  WriteResult,
  EditResult,
  FileUploadResponse,
  FileDownloadResponse,
} from "deepagents";
import { RuntimeCore, type RuntimeCoreOptions } from "@wasm-sandbox/runtime-core";
import { createRequest } from "@wasm-sandbox/runtime-contract";
import type {
  ExecuteResult,
  WriteResult as ContractWriteResult,
  EditResult as ContractEditResult,
  GrepMatch as ContractGrepMatch,
  FileInfo as ContractFileInfo,
  FileUploadResponse as ContractUploadResponse,
  FileDownloadResponse as ContractDownloadResponse,
} from "@wasm-sandbox/runtime-contract";

let reqId = 0;
function nextId(): string {
  return `adapter-${++reqId}`;
}

export interface WasmSandboxOptions {
  initialFiles?: Record<string, string>;
}

/**
 * Deep Agents JS sandbox adapter backed by the WASM sandbox runtime.
 * Implements SandboxBackendProtocol directly against RuntimeCore RPC.
 */
export class WasmSandbox implements SandboxBackendProtocol {
  private core: RuntimeCore;
  private _id: string;
  private _isRunning = true;

  constructor(core: RuntimeCore) {
    this.core = core;
    this._id = core.runtimeId;
  }

  get id(): string {
    return this._id;
  }

  get isRunning(): boolean {
    return this._isRunning;
  }

  /**
   * Create a WasmSandbox with optional initial files.
   * Requires ShellRuntime and PythonRuntime to be provided.
   */
  static async create(
    coreOptions: RuntimeCoreOptions,
    options?: WasmSandboxOptions,
  ): Promise<WasmSandbox> {
    const core = new RuntimeCore(coreOptions);
    const sandbox = new WasmSandbox(core);

    if (options?.initialFiles) {
      for (const [path, content] of Object.entries(options.initialFiles)) {
        await sandbox.write(path, content);
      }
    }

    return sandbox;
  }

  async close(): Promise<void> {
    await this.core.dispatch(createRequest(nextId(), "close"));
    this._isRunning = false;
  }

  async execute(command: string): Promise<ExecuteResponse> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "execute", { command }),
    );
    const result = res.result as ExecuteResult;
    return {
      output: result.output,
      exitCode: result.exitCode,
      truncated: result.truncated,
    };
  }

  async lsInfo(path: string): Promise<FileInfo[]> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "lsInfo", { path }),
    );
    const items = res.result as ContractFileInfo[];
    return items.map((item) => ({
      path: item.path,
      is_dir: item.isDir,
      size: item.size,
    }));
  }

  async read(
    filePath: string,
    offset?: number,
    limit?: number,
  ): Promise<string> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "read", { filePath, offset, limit }),
    );
    return res.result as string;
  }

  async readRaw(filePath: string): Promise<FileData> {
    const text = await this.read(filePath);
    const lines = text.split("\n").map((line) => {
      const colonIdx = line.indexOf(": ");
      return colonIdx >= 0 ? line.slice(colonIdx + 2) : line;
    });
    const now = new Date().toISOString();
    return {
      content: lines,
      created_at: now,
      modified_at: now,
    };
  }

  async grepRaw(
    pattern: string,
    path?: string | null,
    glob?: string | null,
  ): Promise<GrepMatch[] | string> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "grepRaw", {
        pattern,
        path: path ?? undefined,
        glob: glob ?? undefined,
      }),
    );
    const result = res.result as ContractGrepMatch[] | string;
    if (typeof result === "string") return result;
    return result.map((m) => ({
      path: m.path,
      line: m.line,
      text: m.text,
    }));
  }

  async globInfo(pattern: string, path?: string): Promise<FileInfo[]> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "globInfo", { pattern, path }),
    );
    const items = res.result as ContractFileInfo[];
    return items.map((item) => ({
      path: item.path,
      is_dir: item.isDir,
      size: item.size,
    }));
  }

  async write(filePath: string, content: string): Promise<WriteResult> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "write", { filePath, content }),
    );
    const result = res.result as ContractWriteResult;
    return {
      path: result.path,
      error: result.error,
      filesUpdate: null,
    };
  }

  async edit(
    filePath: string,
    oldString: string,
    newString: string,
    replaceAll?: boolean,
  ): Promise<EditResult> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "edit", {
        filePath,
        oldString,
        newString,
        replaceAll,
      }),
    );
    const result = res.result as ContractEditResult;
    return {
      path: result.path,
      error: result.error,
      occurrences: result.occurrences,
      filesUpdate: null,
    };
  }

  async uploadFiles(
    files: Array<[string, Uint8Array]>,
  ): Promise<FileUploadResponse[]> {
    const filePayloads = files.map(([path, data]) => ({
      path,
      dataBase64: bytesToBase64(data),
    }));
    const res = await this.core.dispatch(
      createRequest(nextId(), "uploadFiles", { files: filePayloads }),
    );
    const results = res.result as ContractUploadResponse[];
    return results.map((r) => ({
      path: r.path,
      error: (r.error as any) ?? null,
    }));
  }

  async downloadFiles(paths: string[]): Promise<FileDownloadResponse[]> {
    const res = await this.core.dispatch(
      createRequest(nextId(), "downloadFiles", { paths }),
    );
    const results = res.result as ContractDownloadResponse[];
    return results.map((r) => ({
      path: r.path,
      content: r.dataBase64 ? base64ToBytes(r.dataBase64) : null,
      error: (r.error as any) ?? null,
    }));
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
