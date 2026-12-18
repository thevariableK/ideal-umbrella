@echo off
rem The canary's weekly run on this machine (D-544, HG-43): the Windows scheduled task's action
rem (docs/upgrades/canary.md). It runs scripts\pob-canary.mjs on PoB's beta from this checkout, with the Windows
rem toolchain in tools\ (CLAUDE.md), and keeps its output in the state folder, beside the canary's own folder:
rem %USERPROFILE%\.local\state\ideal-umbrella\canary-task.log (under %XDG_STATE_HOME% when that is set).
rem The report is ...\ideal-umbrella\canary\report.md. Arguments pass through: a ref, for a one-off run.
setlocal
cd /d "%~dp0.."
set "PATH=%CD%\tools\node;%CD%\tools\luajit;%PATH%"
set "STATE=%USERPROFILE%\.local\state"
if defined XDG_STATE_HOME set "STATE=%XDG_STATE_HOME%"
if not exist "%STATE%\ideal-umbrella" mkdir "%STATE%\ideal-umbrella"
node scripts\pob-canary.mjs %* > "%STATE%\ideal-umbrella\canary-task.log" 2>&1
exit /b %ERRORLEVEL%
