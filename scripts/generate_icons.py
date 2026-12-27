from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1] / "frontend" / "public"
for size in (192,512):
    image=Image.new("RGB",(size,size),"#14394a")
    draw=ImageDraw.Draw(image)
    def polygon(points, color):
        draw.polygon([(int(x*size/64),int(y*size/64)) for x,y in points],fill=color)
    polygon([(13,38),(25,31),(25,48),(13,55)],"#54d5c1")
    polygon([(27,26),(39,19),(39,41),(27,48)],"#27b9a9")
    polygon([(41,16),(52,10),(52,33),(41,39)],"#a2f1db")
    image.save(root / f"icon-{size}.png")

