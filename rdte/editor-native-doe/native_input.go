package main
import "os"
func readInput()string{if len(os.Args)!=2{panic("one JSON argument")};return os.Args[1]}
