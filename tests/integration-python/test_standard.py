"""Standard Deep Agents Python sandbox integration tests."""

from collections.abc import Iterator

import pytest
from langchain_tests.integration_tests import SandboxIntegrationTests

from deepagents_wasm_sandbox import WasmSandbox


class TestWasmSandboxStandard(SandboxIntegrationTests):
    @pytest.fixture(scope="class")
    def sandbox(self) -> Iterator[WasmSandbox]:
        sb = WasmSandbox()
        sb.start()
        try:
            yield sb
        finally:
            sb.stop()

    @pytest.mark.xfail(reason="WASM sandbox runs in-process, no POSIX permissions")
    def test_download_error_permission_denied(self, sandbox_backend):
        super().test_download_error_permission_denied(sandbox_backend)
