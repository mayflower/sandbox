# Deep Agents WASM Sandbox — development commands

# Run the full CI matrix locally
ci: build typecheck test-js test-browser test-python

# Build all packages
build:
    pnpm run build

# Type-check all TypeScript packages
typecheck:
    pnpm run typecheck

# Run all JS/TS tests (unit + e2e-node + integration-js)
test-js:
    pnpm run test

# Run browser E2E tests via Playwright
test-browser:
    pnpm run test:e2e:browser

# Run Python integration + standard + agent tests
test-python:
    python/.venv/bin/python -m pytest tests/integration-python/ -v

# Run only Node runtime E2E tests
test-e2e-node:
    pnpm run test:e2e:node

# Run only JS integration tests (standard + adapter + agent)
test-integration-js:
    pnpm run test:integration:js

# Install all dependencies (JS + Python)
setup:
    pnpm install
    pnpm exec playwright install chromium
    cd python && uv venv .venv && uv pip install -e ".[dev]" && uv pip install "langchain-tests>=1.1.4"

# Clean build artifacts
clean:
    rm -rf packages/*/dist tests/*/dist
    find . -name '*.tsbuildinfo' -delete
