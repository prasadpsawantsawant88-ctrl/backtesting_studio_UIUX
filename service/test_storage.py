from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from .storage import router, connect

class TestStorage(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        env = patch.dict("os.environ", LOCALAPPDATA=directory.name)
        env.start()
        self.addCleanup(env.stop)
        app = FastAPI()
        app.include_router(router)
        self.client = TestClient(app, base_url="http://127.0.0.1:8432",
                                 headers={"origin":"http://127.0.0.1:8432","x-studio":"local"})

    def read(self):
        return self.client.get("/local-data").json()

    def save(self, values, replace=False, version=None):
        return self.client.put("/local-data", json=dict(values=values, replace=replace,
                               version=version or self.read()["version"]))

    def test_stale_tab(self):
        old = self.read()["version"]
        self.assertEqual(self.save({"preview.watch":'["TEST"]'}).status_code,200)
        self.assertEqual(self.save({"preview.watch":"[]"},version=old).status_code,409)
        self.assertEqual(self.read()["values"]["preview.watch"],'["TEST"]')

    def test_restore(self):
        data={"preview.strategies":"[]","preview.watch":'["TEST"]'}
        self.save(data)
        self.save({"preview.watch":"[]"},True)
        self.assertEqual(self.read()["values"],{"preview.watch":"[]"})
        with connect() as db:
            import json
            previous=db.execute("SELECT payload FROM recovery").fetchone()[0]
            self.assertEqual(json.loads(previous)["values"],data)

        prior=self.client.get("/local-data/previous").json()
        self.assertEqual(self.save(prior["values"], True).status_code,200)
        self.assertEqual(self.read()["values"],data)

    def test_invalid(self):
        old=self.read()
        for key,raw in [("preview.runs","{"),("real","[]"),("preview.portfolio.v2","{}")]:
            self.assertEqual(self.save({key:raw},True).status_code,422)
            self.assertEqual(self.read(),old)

    def test_origin(self):
        self.client.headers["origin"]="https://other.test"
        self.assertEqual(self.save({"preview.watch":"[]"}).status_code,403)
