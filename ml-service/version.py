"""Which code is running. Every answer and /health carry it, so the shop can see if Render has the new one."""
import os

# Change the number when the AI service changes. Render adds the commit by itself, other places have no commit.
VERSION = "-".join(filter(None, ["3.1.0", (os.getenv("RENDER_GIT_COMMIT") or "")[:7]]))
