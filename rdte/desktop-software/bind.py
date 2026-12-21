"""Bind the pinned scripted gallery to the software probe only in the build tree."""
from pathlib import Path
import sys


def bind(source):
    help_start = source.index('if len(args)==1&&args[0]=="--help"')
    help_end = source.index(' if len(args)>0&&args[0]=="--inspect"', help_start)
    marker = 'rl "github.com/gen2brain/raylib-go/raylib"'
    if source.count(marker) != 1 or source.count('qualification:=false') != 1:
        raise ValueError("unexpected gallery or missing scripted preparation")
    guard = '''if len(args)==1&&args[0]=="--help" {
        fmt.Println("software probe only. Use --qualification-smoke or --qualification-reopen ENGINE DIR, or --inspect ENGINE SAVE_FILE.")
        return
    }
    if !qualification && (len(args)==0 || args[0]!="--inspect") {
        fmt.Fprintln(os.Stderr,"scripted probe only")
        os.Exit(2)
    }
'''
    patched = source[:help_start] + guard + source[help_end:]
    # Do not advertise physical shortcuts in a build that rejects keyboard input.
    hints = {
        '"N/P select | K pick | X skip | E edit | M mutate | G evolve"':
            '"Scripted test | Keyboard input disabled"',
        '"U undo | S save | L restore | F12 capture | Esc exit"':
            'phase',
    }
    for old, new in hints.items():
        if patched.count(old) != 1:
            raise ValueError("unexpected command hints")
        patched = patched.replace(old, new)
    anchor = ' frames:=0'
    if patched.count(anchor) != 1:
        raise ValueError("missing scripted loop")
    patched = patched.replace(anchor, ' phase:="First launch | Advance and save";'
                              'if resume{phase="Reopened | Mutate and save"};'+anchor)
    return patched.replace(marker, 'rl "example.invalid/gallery/surface"')


if __name__ == "__main__":
    path = Path(sys.argv[1])
    path.write_text(bind(path.read_text(encoding="utf-8")), encoding="utf-8")
