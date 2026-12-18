import asyncio
import time

# The longest a sleep goes without looking at the wall clock: asyncio's own clock may stand still while the PC sleeps.
_STEP = 1


class SystemClock:
    def now(self):
        return time.time()

    async def sleep_until(self, when):
        """Until `when` on the wall clock, a PC sleep included."""
        while (left := when - time.time()) > 0:
            await asyncio.sleep(min(left, _STEP))
