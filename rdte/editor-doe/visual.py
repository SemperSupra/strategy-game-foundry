from PIL import Image
import sys,json
im=Image.open(sys.argv[1]).convert('RGB'); n=im.width*im.height; colors=im.getcolors(n)
assert colors and len(colors)>=4 and (1-max(colors)[0]/n)>0.005,(sys.argv[1],len(colors) if colors else None)
print(json.dumps(dict(image=sys.argv[1],size=im.size,colors=len(colors),non_dominant_fraction=1-max(colors)[0]/n)))
