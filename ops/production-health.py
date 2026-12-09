"""Read-only production availability check: no attendance or credentials in logs."""
import json
import re
import urllib.request
from pathlib import Path

source = (Path(__file__).resolve().parents[1] / "app.js").read_text()
match = re.search(r"createClient\('(https://[a-z0-9]+\.supabase\.co)','(sb_publishable_[A-Za-z0-9_-]+)'\)", source)
if not match or match.group(1) != "https://crynwkavvdkjlafpssvh.supabase.co":
    raise SystemExit("Production endpoint configuration not recognized")
url, key = match.groups()
req = urllib.request.Request(url + "/functions/v1/view-attendance",
    data=b'{"action":"public_list"}',
    headers={"Content-Type":"application/json","apikey":key},
    method="POST")
try:
    with urllib.request.urlopen(req, timeout=25) as response:
        payload = json.load(response)
        if not isinstance(payload, dict) or not isinstance(payload.get("sites"), list):
            raise ValueError("Unexpected public directory response")
except Exception as error:
    raise SystemExit("Production directory availability check failed: " + type(error).__name__) from None
print("Production public directory API and database query: healthy")
