# Packaged local core

The Windows installer expects the PyInstaller build of the Codle backend here:

- `codle-core.exe` on Windows
- `codle-core` on macOS and Linux

The repository CI workflow builds it with:

```bash
cd backend
pyinstaller codle-core.spec
```

and copies `backend/dist/codle-core.exe` to this folder before running
`electron-builder`. In development the app runs the Python backend directly
with `python -m uvicorn`, so this folder can stay empty.

If the binary is missing from a packaged build, Codle shows an error and does
not fall back to fake diagnostics.
