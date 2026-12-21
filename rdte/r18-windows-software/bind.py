"""Bind the pinned scripted gallery to the GDI probe only in the build tree."""
from pathlib import Path
import sys


def bind(source):
    help_start = source.index('if len(args)==1&&args[0]=="--help"')
    help_end = source.index(' if len(args)>0&&args[0]=="--inspect"', help_start)
    marker = 'rl "github.com/gen2brain/raylib-go/raylib"'
    if source.count(marker) != 1 or source.count('qualification:=false') != 1:
        raise ValueError("unexpected gallery or missing scripted preparation")
    guard = '''if len(args)==1&&args[0]=="--help" {
        fmt.Println("GDI probe only. Use --qualification-smoke or --qualification-reopen ENGINE DIR, or --inspect ENGINE SAVE_FILE.")
        return
    }
    if !qualification && (len(args)==0 || args[0]!="--inspect") {
        fmt.Fprintln(os.Stderr,"scripted probe only")
        os.Exit(2)
    }
'''
    patched = source[:help_start] + guard + source[help_end:]
    return patched.replace(marker, 'rl "example.invalid/gallery/gdiprobe"')


if __name__ == "__main__":
    path = Path(sys.argv[1])
    path.write_text(bind(path.read_text(encoding="utf-8")), encoding="utf-8")
