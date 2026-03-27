import type {
  RuntimeRequest,
  RuntimeResponse,
  HealthResult,
  CloseResult,
  ExecuteResult,
  HostMode,
} from "@wasm-sandbox/runtime-contract";
import { RUNTIME_VERSION } from "@wasm-sandbox/runtime-contract";
import type { ShellRuntime } from "./shell.js";
import type { PythonRuntime } from "./python.js";
import { routeCommand } from "./command-router.js";
import { syncShellToPython, syncPythonToShell } from "./fs-sync.js";
import { FileOps } from "./file-ops.js";
import type {
  LsInfoParams,
  ReadParams,
  WriteParams,
  EditParams,
  GlobInfoParams,
  UploadFilesParams,
  DownloadFilesParams,
  FileUploadResponse,
  FileDownloadResponse,
  GrepRawParams,
} from "@wasm-sandbox/runtime-contract";

/** Maximum output size in bytes before truncation (default 50KB) */
const DEFAULT_OUTPUT_LIMIT = 50 * 1024;

export interface RuntimeCoreOptions {
  hostMode: HostMode;
  shell?: ShellRuntime;
  python?: PythonRuntime;
  outputLimit?: number;
}

export class RuntimeCore {
  private readonly hostMode: HostMode;
  readonly runtimeId: string;
  private closed = false;
  private shell?: ShellRuntime;
  private python?: PythonRuntime;
  private fileOps?: FileOps;
  private outputLimit: number;

  constructor(options: RuntimeCoreOptions) {
    this.hostMode = options.hostMode;
    this.runtimeId = crypto.randomUUID();
    this.shell = options.shell;
    this.python = options.python;
    this.outputLimit = options.outputLimit ?? DEFAULT_OUTPUT_LIMIT;
    if (this.shell) {
      this.fileOps = new FileOps(this.shell);
    }
  }

  async dispatch(request: RuntimeRequest): Promise<RuntimeResponse> {
    if (this.closed) {
      return {
        id: request.id,
        error: { code: -1, message: "Runtime is closed" },
      };
    }

    switch (request.method) {
      case "health":
        return this.handleHealth(request.id);
      case "close":
        return this.handleClose(request.id);
      case "execute":
        return this.handleExecute(request.id, request.params as { command: string });
      case "lsInfo":
        return this.handleFileOp(request.id, () =>
          this.fileOps!.lsInfo((request.params as LsInfoParams).path));
      case "read":
        return this.handleFileOp(request.id, () => {
          const p = request.params as ReadParams;
          return this.fileOps!.read(p.filePath, p.offset, p.limit);
        });
      case "write":
        return this.handleFileOp(request.id, () => {
          const p = request.params as WriteParams;
          return this.fileOps!.write(p.filePath, p.content);
        });
      case "edit":
        return this.handleFileOp(request.id, () => {
          const p = request.params as EditParams;
          return this.fileOps!.edit(p.filePath, p.oldString, p.newString, p.replaceAll);
        });
      case "globInfo":
        return this.handleFileOp(request.id, () => {
          const p = request.params as GlobInfoParams;
          return this.fileOps!.globInfo(p.pattern, p.path);
        });
      case "grepRaw":
        return this.handleFileOp(request.id, () => {
          const p = request.params as GrepRawParams;
          return this.fileOps!.grepRaw(p.pattern, p.path, p.glob);
        });
      case "uploadFiles":
        return this.handleUploadFiles(request.id, request.params as UploadFilesParams);
      case "downloadFiles":
        return this.handleDownloadFiles(request.id, request.params as DownloadFilesParams);
      default:
        return {
          id: request.id,
          error: {
            code: -32601,
            message: `Unknown method: ${(request as any).method}`,
          },
        };
    }
  }

  private handleHealth(id: string): RuntimeResponse {
    const result: HealthResult = {
      ok: true,
      version: RUNTIME_VERSION,
      hostMode: this.hostMode,
      runtimeId: this.runtimeId,
    };
    return { id, result };
  }

  private handleClose(id: string): RuntimeResponse {
    if (this.shell) {
      this.shell.destroy();
      this.shell = undefined;
    }
    if (this.python) {
      this.python.destroy();
      this.python = undefined;
    }
    this.closed = true;
    const result: CloseResult = { closed: true };
    return { id, result };
  }

  private handleFileOp(id: string, fn: () => unknown): RuntimeResponse {
    if (!this.fileOps) {
      return { id, error: { code: -1, message: "File operations not available" } };
    }
    const result = fn();
    return { id, result };
  }

  private async handleExecute(
    id: string,
    params: { command: string },
  ): Promise<RuntimeResponse> {
    if (!this.shell) {
      return {
        id,
        error: { code: -1, message: "Shell runtime not available" },
      };
    }

    const shell = this.shell;
    const python = this.python;

    const { output, exitCode } = await routeCommand(params.command, {
      shellRun: (cmd) => shell.run(cmd),
      pythonRunCode: async (code, argv) => {
        if (!python) {
          return { output: "python3: Python runtime not available\n", exitCode: 127 };
        }
        return python.runCode(code, argv);
      },
      pythonRunFile: async (path, argv) => {
        if (!python) {
          return { output: "python3: Python runtime not available\n", exitCode: 127 };
        }
        return python.runFile(path, argv);
      },
      pythonInstallPackages: async (packages) => {
        if (!python) {
          return { output: "pip: Python runtime not available\n", exitCode: 127 };
        }
        return python.installPackage(packages);
      },
      syncShellToPython: async () => {
        if (python) {
          await syncShellToPython(shell, python);
        }
      },
      syncPythonToShell: async () => {
        if (python) {
          await syncPythonToShell(python, shell);
        }
      },
      hasPython: !!python,
    });

    let truncated = false;
    let finalOutput = output;
    if (finalOutput.length > this.outputLimit) {
      finalOutput = finalOutput.slice(0, this.outputLimit) +
        "\n\n[Output truncated — exceeded " + this.outputLimit + " byte limit]";
      truncated = true;
    }

    const result: ExecuteResult = {
      output: finalOutput,
      exitCode,
      truncated,
    };
    return { id, result };
  }

  private handleUploadFiles(
    id: string,
    params: UploadFilesParams,
  ): RuntimeResponse {
    if (!this.shell) {
      return { id, error: { code: -1, message: "Shell runtime not available" } };
    }

    const results: FileUploadResponse[] = params.files.map((file) => {
      if (!file.path.startsWith("/")) {
        return { path: file.path, error: "invalid_path" };
      }
      try {
        const bytes = base64ToBytes(file.dataBase64);
        const dir = file.path.substring(0, file.path.lastIndexOf("/"));
        if (dir) {
          this.shell!.run(`mkdir -p '${dir}'`);
        }
        this.shell!.writeFile(file.path, bytes);
        return { path: file.path };
      } catch (err: any) {
        return { path: file.path, error: err?.message ?? String(err) };
      }
    });

    return { id, result: results };
  }

  private handleDownloadFiles(
    id: string,
    params: DownloadFilesParams,
  ): RuntimeResponse {
    if (!this.shell) {
      return { id, error: { code: -1, message: "Shell runtime not available" } };
    }

    const results: FileDownloadResponse[] = params.paths.map((path) => {
      if (!path.startsWith("/")) {
        return { path, error: "invalid_path" };
      }
      if (!this.shell!.fileExists(path)) {
        return { path, error: "file_not_found" };
      }
      const bytes = this.shell!.readFileBytes(path);
      if (!bytes) {
        return { path, error: `Failed to read '${path}'` };
      }
      return { path, dataBase64: bytesToBase64(bytes) };
    });

    return { id, result: results };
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
