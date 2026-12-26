from datetime import date, timedelta
import unittest
from fastapi.testclient import TestClient
from .app import app

client = TestClient(app, base_url="http://localhost")


def example(prices):
    rows = [(date(2024, 1, 1) + timedelta(days=i), p) for i, p in enumerate(prices)]
    return dict(symbol="DEMO", source="Synthetic unit test", left=3, right=2,
                as_of=str(rows[-1][0]), csv="Date,Close\n"+"\n".join(f"{d},{p}" for d,p in rows))


class TestReview(unittest.TestCase):
    def call(self, body):
        return client.post("/v1/review", json=body)

    def test_entry(self):
        r = self.call(example([3,3,3,1])).json()
        self.assertEqual(r["event"], "Entry")
        self.assertAlmostEqual(r["latest"]["left"], 7/3)
        self.assertEqual(r["latest"]["right"], 2)

    def test_exit(self):
        self.assertEqual(self.call(example([3,3,3,5])).json()["event"], "Exit")

    def test_continuation(self):
        a = self.call(example([3,3,3,1])).json()
        b = self.call(example([3,3,3,1,1])).json()
        self.assertIsNone(b["event"])
        self.assertEqual(b["relationship"], "above")
        self.assertEqual(a["history"], b["history"])

    def test_flat(self):
        self.assertEqual(self.call(example([5]*6)).json()["history"], [])

    def test_reject(self):
        body = example([3,3,3,1])
        for changes in [dict(left=2),dict(left=4),dict(as_of="2024-01-05"),
                        dict(as_of="2999-01-01"),dict(source=""),dict(left=True),
                        dict(csv=body["csv"].replace("01-03","01-02")),
                        dict(csv=body["csv"].replace("01-03","01-01")),
                        *[dict(csv=body["csv"][:-1]+v) for v in ("0","-2","nan","inf","text")]]:
            with self.subTest(changes=changes):
                self.assertEqual(self.call(body | changes).status_code,422)

    def test_origin(self):
        r = client.post("/v1/review", json=example([3]*4), headers={"origin":"https://other.test"})
        self.assertEqual(r.status_code,403)
