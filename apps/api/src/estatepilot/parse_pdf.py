"""Process untrusted PDF data outside the API and Celery interpreter."""

import json
import sys

from fastapi import HTTPException

from estatepilot.knowledge import pages

if __name__ == "__main__":
    try:
        print(json.dumps({"parts": pages(sys.stdin.buffer.read())}))
    except HTTPException as exc:
        print(json.dumps({"error": exc.detail}))
