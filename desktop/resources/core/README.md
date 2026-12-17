# Local engine binary

The desktop app runs its analysis on this computer. In development it starts
`backend/codle_core.py` with `backend/.venv` Python. A packaged build loads the
binary from this folder inside the app resources:

- Windows: `codle-core.exe`
- macOS and Linux: `codle-core`

The `signed-desktop` workflow builds the binary from `backend/codle-core.spec`
with PyInstaller and copies it here before `electron-builder` runs. Do not
commit the binary.
