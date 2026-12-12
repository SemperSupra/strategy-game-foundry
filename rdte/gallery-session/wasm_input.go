package main
import "syscall/js"
func readInput()string{v:=js.Global().Get("galleryInput");if v.Type()!=js.TypeString{panic("input missing")};return v.String()}
