package main
import "syscall/js"
func readInput()string{v:=js.Global().Get("emblemInput");if v.Type()!=js.TypeString{panic("missing input")};return v.String()}
