"""Find Blender and run one of our scripts headless (no window).

    python tools/blender/run.py tools/blender/hello.py -- --out assets-src/models/hello.glb

Set the BLENDER environment variable if Blender is installed somewhere unusual.
"""
import glob
import os
import shutil
import subprocess
import sys

PINNED = '5.2'


def find_blender():
    candidates = [os.environ.get('BLENDER')]
    candidates += glob.glob(rf'C:\Program Files\Blender Foundation\Blender {PINNED}\blender.exe')
    candidates.append(shutil.which('blender'))
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    sys.exit(f'Blender {PINNED} not found. Install it from blender.org or set BLENDER to blender.exe.')


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    blender = find_blender()
    version = subprocess.run([blender, '--version'], capture_output=True, text=True).stdout.splitlines()[0]
    if not version.startswith(f'Blender {PINNED}.'):
        sys.exit(f'Expected Blender {PINNED}.x, found: {version}')
    # --python-exit-code makes a crashing script fail the command instead of exiting 0
    command = [blender, '--background', '--factory-startup', '--python-exit-code', '1', '--python', sys.argv[1], *sys.argv[2:]]
    sys.exit(subprocess.run(command).returncode)


if __name__ == '__main__':
    main()
