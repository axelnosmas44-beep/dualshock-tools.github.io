@echo off
setlocal
cd /d "%~dp0"
echo SAV Manettes V12 - Atelier PS3
echo Le premier lancement installe PyUSB et libusb-package depuis PyPI dans .venv.
echo Aucun pilote Windows ne sera installe par ce lanceur.
if exist ".venv\Scripts\python.exe" goto modules
where py >nul 2>nul
if errorlevel 1 goto python
py -3 -m venv .venv
if errorlevel 1 goto erreur
goto modules
:python
python -m venv .venv
if errorlevel 1 goto erreur
:modules
set "PY=.venv\Scripts\python.exe"
"%PY%" -c "import usb.core, libusb_package; assert libusb_package.get_libusb1_backend()" >nul 2>nul
if not errorlevel 1 goto choix
"%PY%" -m pip install --only-binary=:all: pyusb==1.3.1 libusb-package==1.0.30.1
if errorlevel 1 goto erreur
:choix
echo.
echo 1 - Application SAV et connexion PS3 WinUSB
echo 2 - Inspecteur DS3 avance pour la calibration
echo 3 - Quitter
choice /c 123 /n /m "Votre choix (1, 2 ou 3) "
if errorlevel 3 exit /b
if errorlevel 2 goto expert
"%PY%" atelier.py
if errorlevel 1 goto erreur
exit /b
:expert
echo Attention, cet outil permet de modifier la memoire de la manette PS3.
echo Fermez les autres applications USB. Sauvegardez avec Dump avant toute modification.
choice /c ON /m "Ouvrir l'inspecteur avance"
if errorlevel 2 exit /b
"%PY%" Inspecteur.py
if errorlevel 1 goto erreur
exit /b
:erreur
echo Echec. Verifiez Python 3.11 ou 3.12 64 bits avec Tk et la connexion internet.
pause
exit /b 1
