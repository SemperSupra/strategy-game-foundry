//go:build windows && amd64

// Package gdiprobe implements the drawing subset used by the scripted gallery.
// All calls run on the window's owning thread. Only this process's client area
// is used for presentation and capture.
package gdiprobe

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"runtime"
	"syscall"
	"time"
	"unsafe"
)

var (
	user = syscall.NewLazyDLL("user32.dll")
	gdi  = syscall.NewLazyDLL("gdi32.dll")
	def  = user.NewProc("DefWindowProcW")
)

const (
	width   = 640
	height  = 450
	srcCopy = 0x00CC0020
)

type rect struct{ left, top, right, bottom int32 }

type windowClass struct {
	style                              uint32
	proc                               uintptr
	classExtra, windowExtra            int32
	instance, icon, cursor, background uintptr
	menu, name                         *uint16
}

type message struct {
	window         uintptr
	id             uint32
	wparam, lparam uintptr
	time           uint32
	x, y           int32
	private        uint32
}

// Top-down, 32-bit BI_RGB. No palette follows the header.
type bitmapInfo struct {
	size                     uint32
	w, h                     int32
	planes, bits             uint16
	compression, bytes       uint32
	xResolution, yResolution int32
	used, important          uint32
}

func bitmap(w, h int32) bitmapInfo {
	return bitmapInfo{size: 40, w: w, h: -h, planes: 1, bits: 32}
}

var (
	class                    windowClass
	hwnd, back, frame, prior uintptr
	closing                  bool
	delay                    time.Duration
)

// Only for APIs where zero indicates failure. A panic aborts qualification.
func checked(result, _ uintptr, err error) uintptr {
	if result == 0 || result == ^uintptr(0) {
		panic(fmt.Errorf("Win32 operation failed (return %#x, last error %v)", result, err))
	}
	return result
}

func wide(s string) *uint16 {
	p, err := syscall.UTF16PtrFromString(s)
	if err != nil {
		panic(err)
	}
	return p
}

func procedure(window, id, wp, lp uintptr) uintptr {
	if id == 0x0010 { // WM_CLOSE, defer destruction until CloseWindow.
		closing = true
		return 0
	}
	r, _, _ := def.Call(window, id, wp, lp)
	return r
}

func clientDC() uintptr {
	if hwnd == 0 {
		panic("missing gallery window")
	}
	return checked(user.NewProc("GetDC").Call(hwnd))
}

func release(dc uintptr) {
	checked(user.NewProc("ReleaseDC").Call(hwnd, dc))
}

func selectObject(dc, object uintptr) uintptr {
	return checked(gdi.NewProc("SelectObject").Call(dc, object))
}

func deleteObject(object uintptr) {
	checked(gdi.NewProc("DeleteObject").Call(object))
}

func deleteDC(dc uintptr) {
	checked(gdi.NewProc("DeleteDC").Call(dc))
}

func InitWindow(w, h int, title string) {
	if w != width || h != height || hwnd != 0 {
		panic("expected a single 640x450 gallery window")
	}
	runtime.LockOSThread()
	if ok, _, _ := user.NewProc("SetProcessDPIAware").Call(); ok == 0 {
		checked(user.NewProc("IsProcessDPIAware").Call())
	}
	class = windowClass{
		proc:     syscall.NewCallback(procedure),
		instance: checked(syscall.NewLazyDLL("kernel32.dll").NewProc("GetModuleHandleW").Call(0)),
		cursor:   checked(user.NewProc("LoadCursorW").Call(0, 32512)), // IDC_ARROW
		name:     wide("GalleryQualification"),
	}
	checked(user.NewProc("RegisterClassW").Call(uintptr(unsafe.Pointer(&class))))
	const style = 0x00C80000 // WS_CAPTION | WS_SYSMENU, fixed size
	r := rect{right: width, bottom: height}
	checked(user.NewProc("AdjustWindowRect").Call(uintptr(unsafe.Pointer(&r)), style, 0))
	hwnd = checked(user.NewProc("CreateWindowExW").Call(0,
		uintptr(unsafe.Pointer(class.name)), uintptr(unsafe.Pointer(wide(title))),
		style, 0x80000000, 0x80000000, uintptr(r.right-r.left), uintptr(r.bottom-r.top),
		0, 0, class.instance, 0))
	client := clientDC()
	defer release(client)
	back = checked(gdi.NewProc("CreateCompatibleDC").Call(client))
	frame = checked(gdi.NewProc("CreateCompatibleBitmap").Call(client, width, height))
	prior = selectObject(back, frame)
	checked(gdi.NewProc("SetBkMode").Call(back, 1)) // TRANSPARENT
	closing = false
	user.NewProc("ShowWindow").Call(hwnd, 5) // Returns previous visibility.
	checked(user.NewProc("UpdateWindow").Call(hwnd))
}

func CloseWindow() {
	defer runtime.UnlockOSThread()
	selectObject(back, prior)
	deleteObject(frame)
	deleteDC(back)
	checked(user.NewProc("DestroyWindow").Call(hwnd))
	hwnd = 0
	checked(user.NewProc("UnregisterClassW").Call(uintptr(unsafe.Pointer(class.name)), class.instance))
}

func WindowShouldClose() bool {
	var msg message
	peek := user.NewProc("PeekMessageW")
	for {
		got, _, _ := peek.Call(uintptr(unsafe.Pointer(&msg)), hwnd, 0, 0, 1) // PM_REMOVE
		if got == 0 {
			break
		}
		if msg.id == 0x0012 { // WM_QUIT
			return true
		}
		user.NewProc("TranslateMessage").Call(uintptr(unsafe.Pointer(&msg)))
		user.NewProc("DispatchMessageW").Call(uintptr(unsafe.Pointer(&msg)))
	}
	return closing
}

// Keyboard input is deliberately disabled for deterministic scripted runs.
const (
	KeyN = iota
	KeyP
	KeyK
	KeyX
	KeyE
	KeyM
	KeyG
	KeyU
	KeyS
	KeyL
	KeyF12
)

func IsKeyPressed(int) bool { return false }
func SetTargetFPS(fps int)  { delay = time.Second / time.Duration(fps) }
func BeginDrawing()         {}

type Color uint32 // Win32 COLORREF

func NewColor(r, g, b, a byte) Color {
	if a != 255 {
		panic("only opaque colors supported")
	}
	return Color(r) | Color(g)<<8 | Color(b)<<16
}

var (
	White    = NewColor(255, 255, 255, 255)
	RayWhite = NewColor(245, 245, 245, 255)
	Gray     = NewColor(130, 130, 130, 255)
	SkyBlue  = NewColor(102, 191, 255, 255)
)

func ClearBackground(c Color) {
	brush := checked(gdi.NewProc("CreateSolidBrush").Call(uintptr(c)))
	defer deleteObject(brush)
	r := rect{right: width, bottom: height}
	checked(user.NewProc("FillRect").Call(back, uintptr(unsafe.Pointer(&r)), brush))
}

func DrawText(s string, x, y, size int32, c Color) {
	text, err := syscall.UTF16FromString(s)
	if err != nil {
		panic(err)
	}
	font := checked(gdi.NewProc("CreateFontW").Call(uintptr(-size), 0, 0, 0, 400,
		0, 0, 0, 1, 0, 0, 4, 0, uintptr(unsafe.Pointer(wide("Segoe UI")))))
	defer deleteObject(font)
	defer selectObject(back, selectObject(back, font))
	if prev, _, err := gdi.NewProc("SetTextColor").Call(back, uintptr(c)); uint32(prev) == 0xffffffff {
		panic(fmt.Errorf("SetTextColor failed: %v", err))
	}
	checked(gdi.NewProc("TextOutW").Call(back, uintptr(x), uintptr(y),
		uintptr(unsafe.Pointer(&text[0])), uintptr(len(text)-1)))
}

type Texture2D struct {
	ID     int
	pixels []byte
}

func LoadTexture(path string) Texture2D {
	f, err := os.Open(path)
	if err != nil {
		panic(err)
	}
	defer f.Close()
	im, err := png.Decode(f)
	if err != nil {
		panic(err)
	}
	if im.Bounds() != image.Rect(0, 0, 384, 216) {
		panic("unexpected gallery texture dimensions")
	}
	buf := image.NewNRGBA(im.Bounds())
	draw.Draw(buf, buf.Bounds(), im, image.Point{}, draw.Src)
	for i := 0; i < len(buf.Pix); i += 4 {
		if buf.Pix[i+3] != 255 {
			panic("non-opaque texture")
		}
		buf.Pix[i], buf.Pix[i+2] = buf.Pix[i+2], buf.Pix[i]
	}
	return Texture2D{ID: 1, pixels: buf.Pix}
}

func UnloadTexture(Texture2D) {} // Only Go-owned pixel storage.

func DrawTexture(tex Texture2D, x, y int32, tint Color) {
	if tint != White {
		panic("unsupported tint")
	}
	info := bitmap(384, 216)
	rows := checked(gdi.NewProc("SetDIBitsToDevice").Call(back, uintptr(x), uintptr(y),
		384, 216, 0, 0, 0, 216, uintptr(unsafe.Pointer(&tex.pixels[0])), uintptr(unsafe.Pointer(&info)), 0))
	if rows != 216 {
		panic("incomplete texture transfer")
	}
}

func blit(dst, src uintptr) {
	checked(gdi.NewProc("BitBlt").Call(dst, 0, 0, width, height, src, 0, 0, srcCopy))
	checked(gdi.NewProc("GdiFlush").Call())
}

func present() {
	client := clientDC()
	defer release(client)
	blit(client, back)
}

func EndDrawing() {
	present()
	time.Sleep(delay)
}

func TakeScreenshot(path string) {
	var r rect
	checked(user.NewProc("GetClientRect").Call(hwnd, uintptr(unsafe.Pointer(&r))))
	checked(user.NewProc("IsWindowVisible").Call(hwnd))
	iconic, _, _ := user.NewProc("IsIconic").Call(hwnd)
	if iconic != 0 || r != (rect{right: width, bottom: height}) {
		panic("gallery client unavailable or resized")
	}
	client := clientDC()
	defer release(client)
	readback := checked(gdi.NewProc("CreateCompatibleDC").Call(client))
	defer deleteDC(readback)
	info := bitmap(width, height)
	var bits unsafe.Pointer
	dib := checked(gdi.NewProc("CreateDIBSection").Call(client, uintptr(unsafe.Pointer(&info)),
		0, uintptr(unsafe.Pointer(&bits)), 0, 0))
	defer deleteObject(dib)
	if bits == nil {
		panic("missing readback pixels")
	}
	defer selectObject(readback, selectObject(readback, dib))
	blit(readback, client)
	out := image.NewRGBA(image.Rect(0, 0, width, height))
	src := unsafe.Slice((*byte)(bits), len(out.Pix))
	for i := 0; i < len(src); i += 4 {
		out.Pix[i], out.Pix[i+1], out.Pix[i+2], out.Pix[i+3] = src[i+2], src[i+1], src[i], 255
	}
	f, err := os.Create(path)
	if err != nil {
		panic(err)
	}
	if err := png.Encode(f, out); err != nil {
		f.Close()
		panic(err)
	}
	if err := f.Close(); err != nil {
		panic(err)
	}
}
