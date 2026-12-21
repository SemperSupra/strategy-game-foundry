"""Foreground input and viewport trial, original data page only."""
import hashlib
import json
import os
from pathlib import Path
import sys

os.environ["QT_QPA_PLATFORM"] = "offscreen"
os.environ["QT_QUICK_BACKEND"] = "software"
os.environ["QT_OPENGL"] = "software"
os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] = "--disable-gpu --disable-background-networking"
if os.getenv("QTWEBENGINE_DISABLE_SANDBOX"):
    sys.exit("A sandboxed runner is required")
import PySide6
from PySide6.QtCore import QTimer, Qt, qVersion
from PySide6.QtWidgets import QApplication
from PySide6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineUrlRequestInterceptor
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtTest import QTest

class LocalOnly(QWebEngineUrlRequestInterceptor):
    def interceptRequest(self, info):
        if info.requestUrl().scheme() not in ("data", "about"):
            info.block(True)

width = int(sys.argv[1])
output = Path(sys.argv[2])
output.mkdir(parents=True, exist_ok=True)
source = Path(__file__).with_name("fixture.html").read_bytes()
QApplication.setAttribute(Qt.ApplicationAttribute.AA_ShareOpenGLContexts)
app = QApplication([])
app.setQuitOnLastWindowClosed(False)
profile = QWebEngineProfile(app)
guard = LocalOnly(profile)
profile.setUrlRequestInterceptor(guard)
page = QWebEnginePage(profile)
view = QWebEngineView()
view.setPage(page)
view.resize(width, 600)
view.show()
result = []
first = []
destruction = []

def finish(status):
    if not result:
        result.append(status)
        view.close()
        view.deleteLater()

def view_gone():
    destruction.append("view")
    QTimer.singleShot(0, page.deleteLater)

def page_gone():
    destruction.append("page")
    QTimer.singleShot(0, profile.deleteLater)

def profile_gone():
    destruction.append("profile")
    QTimer.singleShot(0, app.quit)

view.destroyed.connect(view_gone)
page.destroyed.connect(page_gone)
profile.destroyed.connect(profile_gone)
page.renderProcessTerminated.connect(lambda *_: finish("renderer-exited"))

def inspect(value):
    try:
        r = json.loads(value)
        assert r["count"] == 0 and r["status"] == "Count 0"
        assert r["events"] == [["advance", True], ["restore", True]], r
        assert r["focus"] == "restore"
        assert r["width"] == width and r["scrollWidth"] == width, r
        assert min(r["buttons"]) >= 44 and not r["errors"]
        assert r["columns"] == (1 if width < 720 else 2), r
        screenshot = output / f"viewport-{width}.png"
        assert view.grab().save(str(screenshot))
        r["after_advance"] = first[0]
        r["screenshot_sha256"] = hashlib.sha256(screenshot.read_bytes()).hexdigest()
        r["fixture_sha256"] = hashlib.sha256(source).hexdigest()
        (output / f"viewport-{width}.json").write_text(json.dumps(r, sort_keys=True)+"\n")
        print(json.dumps(r), flush=True)
        finish("passed")
    except Exception as e:
        print(repr(e), flush=True)
        finish("failed")

def restore_key(_):
    QTest.keyClick(view.focusProxy() or view, Qt.Key.Key_Space)
    QTimer.singleShot(200, lambda: page.runJavaScript("readback()", inspect))

def inspect_advance(value):
    try:
        r = json.loads(value)
        assert r["count"] == 1 and r["status"] == "Count 1", r
        assert r["events"] == [["advance", True]] and r["focus"] == "advance", r
        assert not r["errors"], r
        first.append(r)
        page.runJavaScript("document.querySelector('#restore').focus();true", restore_key)
    except Exception as e:
        print(repr(e), flush=True)
        finish("failed")

def advance_key(_):
    QTest.keyClick(view.focusProxy() or view, Qt.Key.Key_Space)
    QTimer.singleShot(200, lambda: page.runJavaScript("readback()", inspect_advance))

def loaded(ok):
    if not ok:
        finish("load-failed")
    elif not result:
        view.setFocus()
        QTimer.singleShot(250, lambda: page.runJavaScript(
            "document.querySelector('#advance').focus();true", advance_key))
page.loadFinished.connect(loaded)
QTimer.singleShot(20000, lambda: finish("timeout"))
QTimer.singleShot(25000, lambda: app.exit(2))
page.setHtml(source.decode("utf-8"))
code = app.exec()
if code or result != ["passed"] or destruction != ["view", "page", "profile"]:
    sys.exit(f"Qt trial failed: {code}, {result}, {destruction}")
print(json.dumps(dict(mode="offline-qt-keyboard", pyside=PySide6.__version__, qt=qVersion(),
                      destroyed=destruction, status="passed")))
