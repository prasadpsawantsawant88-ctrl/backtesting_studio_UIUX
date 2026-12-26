from datetime import datetime, timedelta
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import pandas as pd

from . import market as m


class MarketTests(TestCase):
    def setUp(self):
        directory=TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        env=patch.dict("os.environ",LOCALAPPDATA=directory.name)
        env.start()
        self.addCleanup(env.stop)
        self.now=datetime(2025,5,12,18,tzinfo=m.IST)
        self.frame=pd.DataFrame({"Open":10.0,"High":12.0,"Low":8.0,"Close":10.0,
            "Adj Close":10.0,"Volume":15,"Dividends":0.0,"Stock Splits":0.0},
            index=pd.bdate_range(end="2025-05-09",periods=90,tz=m.IST))
        self.symbol="TEST.NS"

    def fetch(self, symbol, start, end):
        return self.frame[(self.frame.index.date>=start)&(self.frame.index.date<end)].copy()

    def test_symbols(self):
        self.assertEqual(m.ticker(" m&m.ns "),"M&M.NS")
        for s in ["", "TEST.BO", "^NSEI", "../x"]:
            with self.assertRaises(ValueError):
                m.ticker(s)

    def test_bad_data(self):
        start=self.frame.index[0].date()
        for bad in [self.frame.iloc[::-1],pd.concat([self.frame,self.frame]),
                    self.frame.assign(High=1),self.frame.assign(Volume=-1),
                    self.frame.assign(Close=float('nan')), self.frame.assign(Low=0)]:
            with self.assertRaises(ValueError):
                m.bars(bad,start,self.now.date())
        with self.assertRaises(ValueError):
            m.bars(self.frame,start,self.frame.index[-1].date())

    def test_incremental_and_rebase(self):
        with patch.object(m,'download',side_effect=self.fetch):
            self.assertEqual(m.update(self.symbol,self.now),90)
            self.assertLess(m.update(self.symbol,self.now),30)
            self.assertEqual(len(m.load(self.symbol)[0]),90)
            self.frame['Adj Close']=5.0
            self.assertEqual(m.update(self.symbol,self.now),90)
            self.assertEqual(next(iter(m.load(self.symbol)[0].values()))[4],5)

    def test_failure_preserves_old_rows(self):
        with patch.object(m,'download',side_effect=self.fetch):
            m.update(self.symbol,self.now)
            old=m.load(self.symbol)
            self.frame=self.frame.iloc[:-1]
            with self.assertRaises(ValueError):
                m.update(self.symbol,self.now)
        with patch.object(m,'download',side_effect=TimeoutError):
            with self.assertRaises(TimeoutError):
                m.update(self.symbol,self.now)
        self.assertEqual(m.load(self.symbol),old)

    def test_gap_suppresses_recent_rule(self):
        with patch.object(m,'download',side_effect=[self.frame.drop(self.frame.index[-3]),self.frame]):
            m.update(self.symbol,self.now)
        s=m.summary(self.symbol,50,20,self.now.date())
        self.assertIsNone(s["analysis"])
        self.assertIn("missing",s["issues"][0])
