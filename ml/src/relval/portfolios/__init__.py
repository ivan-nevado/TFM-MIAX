"""Portfolios built from stored valuation errors: declarative specifications (``spec``), signals
(``signals``), the portfolio engine (``engine``), performance metrics (``metrics``), multiple-testing
corrections (``inference``) and the runner behind ``relval portfolios`` (``run``).

Every portfolio is a ``Spec`` with a stable ``spec_id`` (a hash of its content), so results are long
tables keyed by ``spec_id`` that a front end can filter without knowing how they were built.
"""
