import io
import json
import logging

import pytest

from tim_desk.log import PinoFormatter


@pytest.fixture
def desk_log():
    """The Desk's stdout as the tool-dashboard reads it: one pino JSON object per line."""
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.setFormatter(PinoFormatter())
    logger = logging.getLogger("tim_desk")
    level = logger.level
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    yield lambda: [json.loads(line) for line in stream.getvalue().splitlines()]
    logger.removeHandler(handler)
    logger.setLevel(level)


async def test_each_request_is_a_pino_pair_and_the_one_time_code_stays_out_of_the_log(desk, desk_log):
    url = await desk.one_time_link()
    async with desk.new_browser() as browser:
        await desk.open_link(browser, url)

    lines = desk_log()
    incoming = next(line for line in lines if line["msg"] == "incoming request" and line["req"]["url"].startswith("/login?"))
    completed = next(line for line in lines if line["msg"] == "request completed" and line["reqId"] == incoming["reqId"])
    assert incoming["level"] == 30
    assert {"time", "pid", "hostname"} <= incoming.keys()
    assert incoming["req"]["method"] == "GET"
    assert incoming["req"]["url"] == "/login?code=…"
    assert completed["res"]["statusCode"] == 200
    assert url.split("code=")[1] not in json.dumps(lines)
