"""Start the original MIT DS3 Inspector using the packaged libusb backend."""
from pathlib import Path
from functools import partial
import runpy
import usb.core
import libusb_package
backend = libusb_package.get_libusb1_backend()
if not backend:
    raise SystemExit('Bibliothèque libusb non disponible.')
usb.core.find = partial(usb.core.find, backend=backend)
runpy.run_path(str(Path(__file__).with_name('Inspecteur_DS3.py')),run_name='__main__')
