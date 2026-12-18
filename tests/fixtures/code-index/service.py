"""Service layer."""
from __future__ import annotations
import os, sys as system
from .db import (connect,
                 close as shut)
from ..models import *

__all__ = ["Service", "run"]
LIMIT: int = 10

def _private():
    return LIMIT

@dataclass
class Service(Base):
    """Handles requests — ünïcode docs."""
    name = 'svc'

    async def handle(self, req, *, timeout=LIMIT):
        conn = connect(req.url)
        try:
            return await self._do(conn, timeout=timeout)
        finally:
            shut(conn)

    def _do(self, conn, timeout):
        s = '''multi
        line'''
        return s

def run(argv=None):
    svc = Service()
    def inner():
        return svc.handle(argv)
    return inner()
