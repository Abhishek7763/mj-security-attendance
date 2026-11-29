"""Check the private backup destination from an independent monitoring host."""
from datetime import datetime, timedelta, timezone
import os
import re
import subprocess
from uuid import UUID


def check(remote):
    if not re.match(r'^[A-Za-z0-9_-]+:', remote):
        raise SystemExit('Configure a private rclone remote and backup prefix')
    result = subprocess.run(
        ['rclone', 'lsf', remote, '--recursive', '--files-only', '--max-depth', '2',
         '--include', '/*/COMPLETE'], capture_output=True, text=True, check=True, timeout=90)
    now = datetime.now(timezone.utc)
    for path in sorted(result.stdout.splitlines(), reverse=True):
        match = re.fullmatch(r'((\d{8}T\d{6}Z)-([0-9a-f-]{36}))/COMPLETE', path)
        if not match:
            continue
        try:
            stamp = datetime.strptime(match[2], '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)
            if str(UUID(match[3])) != match[3]:
                continue
        except ValueError:
            continue
        if timedelta() <= now - stamp <= timedelta(hours=26):
            marker = subprocess.run(['rclone', 'cat', remote.rstrip('/') + '/' + path],
                                    capture_output=True, text=True, check=True, timeout=30)
            if marker.stdout.splitlines() == [match[1]]:
                print('A verified backup completion marker is within the 26-hour window.')
                return
    raise SystemExit('No current valid backup completion marker within 26 hours')


if __name__ == '__main__':
    check(os.environ['MJ_BACKUP_REMOTE'])
