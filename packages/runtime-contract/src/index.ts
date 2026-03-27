// ---- Correlation ID ----
export type CorrelationId = string;

// ---- Host mode ----
export type HostMode = "node" | "browser-worker";

// ---- Method union ----
export type RuntimeMethod =
  | "health"
  | "close"
  | "execute"
  | "lsInfo"
  | "read"
  | "write"
  | "edit"
  | "globInfo"
  | "grepRaw"
  | "uploadFiles"
  | "downloadFiles"
  | "persist"
  | "restore";

// ---- Request envelope ----
export interface RuntimeRequest {
  id: CorrelationId;
  method: RuntimeMethod;
  params?: Record<string, unknown>;
}

// ---- Response envelope ----
export interface RuntimeResponse {
  id: CorrelationId;
  result?: unknown;
  error?: RuntimeError;
}

export interface RuntimeError {
  code: number;
  message: string;
}

// ---- Health ----
export interface HealthResult {
  ok: boolean;
  version: string;
  hostMode: HostMode;
  runtimeId: string;
}

export interface HealthRequest extends RuntimeRequest {
  method: "health";
}

export interface HealthResponse extends RuntimeResponse {
  result: HealthResult;
}

// ---- Close ----
export interface CloseResult {
  closed: boolean;
}

export interface CloseRequest extends RuntimeRequest {
  method: "close";
}

export interface CloseResponse extends RuntimeResponse {
  result: CloseResult;
}

// ---- Execute ----
export interface ExecuteParams extends Record<string, unknown> {
  command: string;
}

export interface ExecuteResult {
  output: string;
  exitCode: number;
  truncated: boolean;
}

export interface ExecuteRequest extends RuntimeRequest {
  method: "execute";
  params: ExecuteParams;
}

export interface ExecuteResponse extends RuntimeResponse {
  result: ExecuteResult;
}

// ---- File types ----
export interface FileInfo {
  path: string;
  isDir?: boolean;
  size?: number;
}

export interface WriteResult {
  path: string;
  error?: string;
}

export interface EditResult {
  path: string;
  error?: string;
  occurrences?: number;
}

export interface GrepMatch {
  path: string;
  line: number;
  text: string;
}

// ---- lsInfo ----
export interface LsInfoParams extends Record<string, unknown> {
  path: string;
}

export type LsInfoResult = FileInfo[];

// ---- read ----
export interface ReadParams extends Record<string, unknown> {
  filePath: string;
  offset?: number;
  limit?: number;
}

export type ReadResult = string;

// ---- write ----
export interface WriteParams extends Record<string, unknown> {
  filePath: string;
  content: string;
}

// ---- edit ----
export interface EditParams extends Record<string, unknown> {
  filePath: string;
  oldString: string;
  newString: string;
  replaceAll?: boolean;
}

// ---- globInfo ----
export interface GlobInfoParams extends Record<string, unknown> {
  pattern: string;
  path?: string;
}

export type GlobInfoResult = FileInfo[];

// ---- grepRaw ----
export interface GrepRawParams extends Record<string, unknown> {
  pattern: string;
  path?: string;
  glob?: string;
}

export type GrepRawResult = GrepMatch[] | string;

// ---- uploadFiles ----
export interface FileUpload {
  path: string;
  /** base64-encoded file content */
  dataBase64: string;
}

export interface FileUploadResponse {
  path: string;
  error?: string;
}

export interface UploadFilesParams extends Record<string, unknown> {
  files: FileUpload[];
}

export type UploadFilesResult = FileUploadResponse[];

// ---- downloadFiles ----
export interface FileDownloadResponse {
  path: string;
  /** base64-encoded file content (absent on error) */
  dataBase64?: string;
  error?: string;
}

export interface DownloadFilesParams extends Record<string, unknown> {
  paths: string[];
}

export type DownloadFilesResult = FileDownloadResponse[];

// ---- Factory helpers ----
export function createHealthRequest(id: CorrelationId): HealthRequest {
  return { id, method: "health" };
}

export function createCloseRequest(id: CorrelationId): CloseRequest {
  return { id, method: "close" };
}

export function createExecuteRequest(
  id: CorrelationId,
  command: string,
): ExecuteRequest {
  return { id, method: "execute", params: { command } };
}

export function createRequest(
  id: CorrelationId,
  method: RuntimeMethod,
  params?: Record<string, unknown>,
): RuntimeRequest {
  return { id, method, params };
}

// ---- Version constant ----
export const RUNTIME_VERSION = "0.0.1";
