# PyInstaller spec for the Codle local core.
# Build from the backend folder: pyinstaller codle-core.spec
from PyInstaller.utils.hooks import collect_submodules

hiddenimports = collect_submodules("app") + collect_submodules("uvicorn")

a = Analysis(
    ["codle_core.py"],
    pathex=["."],
    binaries=[],
    datas=[],
    hiddenimports=hiddenimports,
    hookspath=[],
    runtime_hooks=[],
    excludes=["tkinter", "matplotlib", "pytest"],
    noarchive=False,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="codle-core",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=False,
    disable_windowed_traceback=False,
)
