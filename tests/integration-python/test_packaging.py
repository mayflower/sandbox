"""Packaging smoke tests for the Python adapter."""


def test_wasm_sandbox_can_be_imported():
    from deepagents_wasm_sandbox import WasmSandbox
    assert WasmSandbox is not None


def test_wasm_sandbox_has_expected_methods():
    from deepagents_wasm_sandbox import WasmSandbox
    sb = WasmSandbox()
    for method in [
        "start", "stop", "execute", "read", "write", "edit",
        "ls_info", "glob_info", "grep_raw",
        "upload_files", "download_files",
    ]:
        assert hasattr(sb, method), f"Missing method: {method}"


def test_wasm_sandbox_has_id_property():
    from deepagents_wasm_sandbox import WasmSandbox
    sb = WasmSandbox()
    assert hasattr(sb, "id")
    assert sb.id == "not-started"


def test_wasm_sandbox_implements_protocol():
    from deepagents_wasm_sandbox import WasmSandbox
    from deepagents.backends.protocol import SandboxBackendProtocol
    assert issubclass(WasmSandbox, SandboxBackendProtocol)
