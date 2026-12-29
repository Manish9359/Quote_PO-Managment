@echo off
title QIN Automated Test Suite
echo ======================================================================
echo Running Quotation Intelligence System (QIN) Test Suite
echo ======================================================================

cd /d "%~dp0"
python -m pytest -v --tb=short
pause
