// Package surface is the opaque, script-only subset used by the desktop trial.
package surface

import (
	"image"
	"image/draw"
	"image/png"
	"os"
	"time"
)

const (
	width  = 640
	height = 450
)

var delay time.Duration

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

type Color uint32 // 0x00BBGGRR, opaque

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
	}
	return Texture2D{ID: 1, pixels: buf.Pix}
}

func UnloadTexture(Texture2D) {} // Only Go-owned pixel storage.
