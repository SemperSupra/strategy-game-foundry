package main
import "syscall/js"
func readInput()string{v:=js.Global().Get("editInput");if v.Type()!=js.TypeString{panic("one JSON input string")};return v.String()}
