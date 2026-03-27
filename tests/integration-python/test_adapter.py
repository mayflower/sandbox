"""Integration tests for the Python Deep Agents adapter over a real Node sidecar."""

import pytest
from deepagents_wasm_sandbox import WasmSandbox


@pytest.fixture()
def sandbox():
    sb = WasmSandbox()
    sb.start()
    yield sb
    sb.stop()


class TestExecute:
    def test_echo_hello(self, sandbox: WasmSandbox):
        result = sandbox.execute("echo hello")
        assert result.output.strip() == "hello"
        assert result.exit_code == 0
        assert result.truncated is False

    def test_non_zero_exit(self, sandbox: WasmSandbox):
        result = sandbox.execute("exit 42")
        assert result.exit_code == 42


class TestFileOps:
    def test_write_and_read(self, sandbox: WasmSandbox):
        write_res = sandbox.write("/workspace/py-test.txt", "python adapter content")
        assert write_res.error is None
        assert write_res.path == "/workspace/py-test.txt"

        read_res = sandbox.read("/workspace/py-test.txt")
        assert "python adapter content" in read_res

    def test_edit(self, sandbox: WasmSandbox):
        sandbox.write("/workspace/py-edit.txt", "foo bar baz")
        edit_res = sandbox.edit("/workspace/py-edit.txt", "bar", "qux")
        assert edit_res.error is None
        assert edit_res.occurrences == 1

        read_res = sandbox.read("/workspace/py-edit.txt")
        assert "foo qux baz" in read_res

    def test_ls_info(self, sandbox: WasmSandbox):
        sandbox.write("/workspace/py-ls/a.txt", "a")
        sandbox.write("/workspace/py-ls/b.txt", "b")
        items = sandbox.ls_info("/workspace/py-ls")
        paths = [e["path"] for e in items]
        assert "/workspace/py-ls/a.txt" in paths
        assert "/workspace/py-ls/b.txt" in paths

    def test_glob_info(self, sandbox: WasmSandbox):
        sandbox.write("/workspace/py-glob/x.py", "py")
        sandbox.write("/workspace/py-glob/y.js", "js")
        items = sandbox.glob_info("**/*.py", "/workspace/py-glob")
        paths = [m["path"] for m in items]
        assert "x.py" in paths

    def test_grep_raw(self, sandbox: WasmSandbox):
        sandbox.write("/workspace/py-grep.txt", "alpha\nbeta\nalpha-gamma")
        result = sandbox.grep_raw("alpha", path="/workspace/py-grep.txt")
        assert isinstance(result, list)
        assert len(result) == 2
        assert result[0]["line"] == 1
        assert result[1]["line"] == 3


class TestUploadDownload:
    def test_upload_and_download(self, sandbox: WasmSandbox):
        content = b"binary content from python"
        upload_res = sandbox.upload_files([("/workspace/py-upload.bin", content)])
        assert len(upload_res) == 1
        assert upload_res[0].error is None

        download_res = sandbox.download_files(["/workspace/py-upload.bin"])
        assert len(download_res) == 1
        assert download_res[0].error is None
        assert download_res[0].content == content

    def test_download_missing_file(self, sandbox: WasmSandbox):
        download_res = sandbox.download_files(["/workspace/nonexistent.bin"])
        assert len(download_res) == 1
        assert download_res[0].error is not None
        assert download_res[0].content is None


class TestSharedFSThroughAdapter:
    def test_shell_write_python_read(self, sandbox: WasmSandbox):
        sandbox.execute("echo 'adapter-shared' > /workspace/py-shared.txt")
        result = sandbox.execute(
            'python3 -c "print(open(\'/workspace/py-shared.txt\').read().strip())"'
        )
        assert result.output.strip() == "adapter-shared"

    def test_python_write_shell_read(self, sandbox: WasmSandbox):
        sandbox.execute(
            "python3 - <<'PY'\n"
            "with open('/workspace/py-wrote.txt', 'w') as f:\n"
            "    f.write('from-python')\n"
            "PY"
        )
        result = sandbox.execute("cat /workspace/py-wrote.txt")
        assert result.output.strip() == "from-python"


class TestBinaryFidelity:
    def test_full_byte_range_roundtrip(self, sandbox: WasmSandbox):
        data = bytes(range(256))
        upload_res = sandbox.upload_files([("/workspace/py-binary.bin", data)])
        assert len(upload_res) == 1
        assert upload_res[0].error is None

        download_res = sandbox.download_files(["/workspace/py-binary.bin"])
        assert len(download_res) == 1
        assert download_res[0].error is None
        assert download_res[0].content == data


class TestLifecycle:
    def test_id_property(self, sandbox: WasmSandbox):
        assert isinstance(sandbox.id, str)
        assert len(sandbox.id) > 0

    def test_is_running(self, sandbox: WasmSandbox):
        assert sandbox.is_running is True

    def test_stop_cleans_up(self):
        sb = WasmSandbox()
        sb.start()
        assert sb.is_running is True
        sb.stop()
        assert sb.is_running is False
