//go:build darwin && cgo

package surface

/*
#cgo LDFLAGS: -framework Cocoa -framework CoreGraphics
#include <stdlib.h>
int galleryOpen(int w, int h, const char *title);
void galleryClose(void);
int galleryPoll(void);
void galleryBegin(void);
void galleryClear(unsigned int color);
int galleryText(const char *s, int x, int y, int size, unsigned int color);
int galleryTexture(const unsigned char *rgba, int x, int y);
int galleryDisplay(void);
int galleryCapture(const char *path);
*/
import "C"

import (
	"runtime"
	"time"
	"unsafe"
)

// Keep main on the application thread from startup through teardown.
func init() { runtime.LockOSThread() }

func InitWindow(w, h int, title string) {
	name := C.CString(title)
	defer C.free(unsafe.Pointer(name))
	if w != width || h != height || C.galleryOpen(C.int(w), C.int(h), name) == 0 {
		panic("failed to open 640x450 AppKit gallery window on main thread")
	}
}

func CloseWindow()            { C.galleryClose() }
func WindowShouldClose() bool { return C.galleryPoll() == 0 }
func BeginDrawing()           { C.galleryBegin() }
func ClearBackground(c Color) { C.galleryClear(C.uint(c)) }

func DrawText(s string, x, y, size int32, c Color) {
	text := C.CString(s)
	defer C.free(unsafe.Pointer(text))
	if C.galleryText(text, C.int(x), C.int(y), C.int(size), C.uint(c)) == 0 {
		panic("invalid gallery label")
	}
}

func DrawTexture(tex Texture2D, x, y int32, tint Color) {
	if tint != White || tex.ID == 0 || len(tex.pixels) != 384*216*4 {
		panic("expected an untinted 384x216 texture")
	}
	if C.galleryTexture((*C.uchar)(&tex.pixels[0]), C.int(x), C.int(y)) == 0 {
		panic("failed to copy gallery texture")
	}
}

func EndDrawing() {
	if C.galleryDisplay() == 0 {
		panic("gallery view unavailable")
	}
	time.Sleep(delay)
}

func TakeScreenshot(path string) {
	name := C.CString(path)
	defer C.free(unsafe.Pointer(name))
	if C.galleryCapture(name) == 0 {
		panic("failed to cache gallery content view as PNG")
	}
}
