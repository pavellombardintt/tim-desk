"""The transaction under review: the one transaction the page shows in its header, shared by every section and, later,
by the Desk chat. A call sets it to the transaction id that actually left; the Transaction section to one typed or
found with Trova. `at` is its time when known (a call's, a found one's): the Transaction section looks around it."""


class UnderReview:
    def __init__(self, events):
        self._events = events
        self._current = None

    def get(self):
        return self._current

    def set(self, transaction_id, *, environment, at, call=None):
        self._current = {"id": transaction_id, "environment": environment, "at": at, "call": call}
        self._events.publish("transaction", self._current)
