"""Global pytest setup.

Disabling slowapi rate limits keeps the suite quiet — the tests deliberately
hammer /auth/register and friends repeatedly to set up multi-user fixtures,
which would otherwise blow the per-IP register budget.
"""

import os

os.environ.setdefault("RATE_LIMIT_DISABLED", "1")
