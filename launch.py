"""Local bootstrap. Keep the browser origin constant so demo records remain visible."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import threading
import time
from urllib.request import build_opener, ProxyHandler
import webbrowser

ROOT = Path(__file__).resolve().parent
HOST, PORT = '127.0.0.1', 8432
URL = f'http://{HOST}:{PORT}/'
PYTHON = ROOT / '.venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')


def ready():
    try:
        with build_opener(ProxyHandler({})).open(URL + 'local-status', timeout=1) as r:
            return json.load(r).get('app') == 'studio-local'
    except (OSError, ValueError, AttributeError):
        return False


def browse():
    print('Open', URL, flush=True)
    webbrowser.open(URL)


def fingerprint(paths):
    digest = hashlib.sha256()
    for path in sorted(paths):
        if path.is_file():
            digest.update(str(path).encode())
            digest.update(path.read_bytes())
    return digest.hexdigest()


def command(*args):
    subprocess.run(args, check=True)


def prepare():
    if sys.version_info[:2] not in [(3, 11), (3, 12), (3, 13)]:
        raise RuntimeError('Use Python 3.12 and try again.')
    if not PYTHON.exists():
        command(sys.executable, '-m', 'venv', str(ROOT / '.venv'))
    dependencies = fingerprint([Path('service/requirements.txt')])
    installed = Path('.venv/studio-deps')
    if not installed.exists() or installed.read_text() != dependencies:
        print('Installing Python packages...', flush=True)
        command(str(PYTHON), '-m', 'pip', 'install', '-r', 'service/requirements.txt')
        installed.write_text(dependencies)

    inputs = [Path('package.json'), Path('package-lock.json')]
    for directory in ['app', 'lib', 'components', 'public']:
        inputs.extend(Path(directory).rglob('*'))
    inputs.extend(p for p in Path('.').iterdir() if p.suffix in {'.js','.mjs','.ts','.json'})
    version = fingerprint(inputs)
    built = Path('out/.studio-build')
    if not (built.exists() and built.read_text() == version and Path('out/index.html').exists()
            and Path('out/_next/static').is_dir()):
        npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
        if not npm:
            raise RuntimeError('Install Node.js 22 or 24 with npm, then run start.bat again.')
        print('Preparing dashboard. The first build can take several minutes.', flush=True)
        os.environ['NEXT_TELEMETRY_DISABLED'] = '1'
        packages = fingerprint(inputs[:2])
        marker = Path('node_modules/.studio-deps')
        if not marker.exists() or marker.read_text() != packages:
            command(npm, 'ci', '--no-audit', '--no-fund')
            marker.write_text(packages)
        command(npm, 'run', 'build')
        built.write_text(version)


def main():
    os.chdir(ROOT)
    if ready():
        browse()
        return
    with socket.socket() as check:
        if check.connect_ex((HOST, PORT)) == 0:
            raise RuntimeError('Port 8432 is occupied. Close the other local service and try again.')
    prepare()
    if Path(sys.prefix).resolve() != PYTHON.parent.parent.resolve():
        return subprocess.call([str(PYTHON), str(Path(__file__).resolve())])
    import uvicorn
    def open_when_ready():
        for _ in range(150):
            if ready():
                browse()
                return
            time.sleep(.2)
        print('Browser did not open automatically. Try', URL)
    threading.Thread(target=open_when_ready, daemon=True).start()
    print('Keep this window open. Press Ctrl+C to stop.', flush=True)
    uvicorn.run('service.local:app', host=HOST, port=PORT, access_log=False)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        pass
    except (OSError, RuntimeError, subprocess.CalledProcessError, ImportError) as exc:
        print('Startup failed:', exc)
        sys.exit(1)
