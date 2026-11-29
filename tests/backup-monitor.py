"""Exercise the operational freshness check with real rclone and a disposable private prefix."""
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from uuid import uuid4

monitor = Path(__file__).resolve().parents[1] / 'ops/backup/check-freshness.py'
with TemporaryDirectory() as temp:
    root = Path(temp)
    (root / 'sets').mkdir()
    config = root / 'rclone.conf'
    config.write_text(f'[qa]\ntype = alias\nremote = {root}\n')
    env = {**os.environ, 'MJ_BACKUP_REMOTE':'qa:sets', 'RCLONE_CONFIG':str(config)}

    def run(expected):
        result = subprocess.run([sys.executable, monitor], env=env, capture_output=True, text=True)
        assert result.returncode == expected, (result.stdout, result.stderr)

    def folder(age):
        timestamp = datetime.now(timezone.utc) - timedelta(hours=age)
        path = root / 'sets' / f'{timestamp:%Y%m%dT%H%M%SZ}-{uuid4()}'
        path.mkdir()
        return path

    run(1)
    for age in [27, -2]:
        path = folder(age)
        (path / 'COMPLETE').write_text(path.name + '\n')
    current = folder(1)
    (current / 'SHA256SUMS').touch()
    run(1)
    (current / 'COMPLETE').write_text('wrong set\n')
    run(1)
    (current / 'COMPLETE').write_text(current.name + '\n')
    run(0)
print('Missing, stale, future, partial, mismatched and current backup sets checked.')
