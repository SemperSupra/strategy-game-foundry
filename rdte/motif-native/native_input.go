package main
import("io";"os")
func readInput()string{b,e:=io.ReadAll(io.LimitReader(os.Stdin,2000001));if e!=nil{panic(e)};return string(b)}
