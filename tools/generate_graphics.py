"""Draw the title, flight legends, icons and compass tape from the bundled fonts."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

base = Path(__file__).resolve().parents[1] / 'assets'
art = base / 'graphics'
art.mkdir(parents=True, exist_ok=True)
font = ImageFont.truetype(str(base/'type/Silkscreen-Bold.ttf'), 48)
mask = Image.new('L',(360,100))
d = ImageDraw.Draw(mask)
x = 5
for c in 'PATROL':
    d.text((x,0),c,fill=255,font=font)
    x += font.getlength(c)-4
mask = mask.crop(mask.getbbox()).point(lambda k: 255 if k>=128 else 0)
w,h = mask.size
slant = Image.new('L',(w+22,h+20))
for y in range(h):
    slant.paste(mask.crop((0,y,w,y+1)), (6+(h-1-y)//5,y+4))
im = Image.new('RGBA',slant.size)
shadow=slant.filter(ImageFilter.MaxFilter(5))
for dy in range(8, -1,-1):
    im.paste('#2d2636', (0,0), ImageChops.offset(shadow,0,dy))
for dy in range(5,0,-1):
    im.paste('#c76843', (0,0), ImageChops.offset(slant,0,dy))
im.paste('#fff1cc',(0,0),slant)
hilite=ImageChops.subtract(slant, ImageChops.offset(slant,0,2))
im.paste('#fff9e7',(0,0),hilite)
edge=ImageChops.subtract(slant, ImageChops.offset(slant,0,-2))
im.paste('#ffca87',(0,0),edge)
im=im.crop(im.getbbox())
word=im
wing=33
im=Image.new('RGBA',(word.width+wing*2,word.height+11))
d=ImageDraw.Draw(im)
for mirror in [False,True]:
    for j,tone in enumerate(['#ffd598','#ed9d64','#c57559']):
        a=j*5; y=9+j*7; b=45
        poly=[(a,y),(b,y),(b-3,y+5),(a+6,y+5)]
        poly=[(im.width-1-x if mirror else x,sy) for x,sy in poly]
        d.polygon([(x,sy+2) for x,sy in poly],fill='#342d40')
        d.polygon(poly,fill=tone)
im.alpha_composite(word,(wing,0))
im=im.crop(im.getbbox())
im.resize((im.width*5,im.height*5),Image.Resampling.NEAREST).save(art/'title.png')

def legend(text,name,fontfile,size,face):
    font=ImageFont.truetype(str(base/'type'/fontfile),size)
    m=Image.new('L',(400,50))
    ImageDraw.Draw(m).text((3,0),text,font=font,fill=255)
    m=m.crop(m.getbbox()).point(lambda k:255 if k>84 else 0)
    padded=Image.new('L',(m.width+8,m.height+7))
    padded.paste(m,(4,2))
    out=Image.new('RGBA',padded.size)
    ink=padded.filter(ImageFilter.MaxFilter(3))
    out.paste('#2d2735',(0,0),ImageChops.offset(ink,0,1))
    out.paste('#372e3b',(0,0),ink)
    out.paste(face,(0,0),padded)
    out=out.crop(out.getbbox())
    out.resize((out.width*5,out.height*5),Image.Resampling.NEAREST).save(art/(name+'.png'))
legend('LAKE COUNTRY  ·  AUTUMN','location','IBMPlexMono-Medium.ttf',14,'#fff2d2')
legend('PRESS ENTER TO FLY','start','Silkscreen-Bold.ttf',16,'#ffe2a4')

pipper=Image.new('RGBA',(23,23))
d=ImageDraw.Draw(pipper)
for x,y,xx,yy in [(2,10,6,11),(16,10,20,11),(10,2,11,6),(10,16,11,20)]:
    d.rectangle((x-1,y-1,xx+1,yy+1),fill='#383140')
    d.rectangle((x,y,xx,yy),fill='#ffe2b3')
pipper.save(art/'pipper.png')

im=Image.new('RGBA',(44,22))
d=ImageDraw.Draw(im)
for i,col in enumerate(['#ffd99c','#ffbb75','#e98053']):
    for mirror in [False,True]:
        pts=[(1+i*5,3+i*5),(14+i*2,3+i*5),(18+i,7+i*4),(6+i*4,7+i*4)]
        d.polygon([((43-x) if mirror else x,y) for x,y in pts],fill=col)
d.polygon([(21,3),(25,8),(24,15),(21,19),(18,16),(17,8)],fill='#f0a36e')
d.rectangle((20,7,22,11),fill='#fff1c7')
badge=Image.new('RGBA',(64,64),'#272433')
bd=ImageDraw.Draw(badge)
bd.rectangle((3,3,60,60),outline='#6f5962',width=1)
bd.rectangle((7,7,56,56),outline='#443947',width=1)
badge.alpha_composite(im,(10,21))
badge.resize((1024,1024),Image.Resampling.NEAREST).save(art/'patch.png')

def icon(name, rows, palette):
    im=Image.new('RGBA',(len(rows[0]),len(rows)))
    p=im.load()
    for y,row in enumerate(rows):
        for x,s in enumerate(row):
            if s in palette:p[x,y]=palette[s]
    im.resize((im.width*6,im.height*6),Image.Resampling.NEAREST).save(art/(name+'.png'))
cream=(237,218,183,255)
icon('sound-off', ['................','......##........','....####........','..######..#...#.','..######...#.#..','..######....#...','..######...#.#..','....####..#...#.','......##........','................'],{'#':cream})
icon('sound-on',['................','......##....#...','....####..#..#..','..######...#..#.','..######...#..#.','..######...#..#.','..######...#..#.','....####..#..#..','......##....#...','................'],{'#':cream})


rack_palette = {'x':(52,44,54,255), 'o':(181,142,94,255),
                '+':(255,222,164,255), 'g':(139,151,112,255), '*':(225,151,86,255)}
icon('missile', [
    '..x..', '.x+x.', '.x+x.', '.xox.', 'x+o+x', 'xxoxx',
    '..o..', '.xox.', 'x+o+x', 'xx.xx'], rack_palette)
icon('bomb', [
    '...............xxxxx', '......xxxxxx...xooox', '...xxx++++++xx.xoox.',
    '..xgggggg+ggggxxox..', '.x+gggggg+gggggox...', '.xggggggg+gggggox...',
    '..xogggggogoooxxox..', '...xxxooooooxx.xoox.', '......xxxxxx...xooox',
    '...............xxxxx'], rack_palette)
icon('gun', [
    '....................', '....xxxxx...........', '..xx+++++xxxxxxxxxx.',
    '.xooo++++o++++++++ox', '.xgggggooxxxxxxxxxx.', '..xoooooox..........',
    '...xgggxxx..........', '...xoox.............', '...xxx..............',
    '....................'], rack_palette)
icon('flare', [
    '....................', '..............+.....', '.........*...*+*....',
    '.....x..*.....+.....', '...xx+x*..*.........', '..xoo++x.*.....*....',
    '.xgggox.......*+*...', '.xooox.........+....', '..xxx...............',
    '....................'], rack_palette)

# The three repeated headings let the compass tape scroll across north.
width, height = 2160, 18
font = ImageFont.truetype(str(base/'type/IBMPlexMono-Medium.ttf'), 11)
mask = Image.new('L', (width, height))
draw = ImageDraw.Draw(mask)
cardinals = ('N','NE','E','SE','S','SW','W','NW')
for degrees in range(0,1080,5):
    x = degrees*2
    major = degrees % 45 == 0
    draw.rectangle((x,11 if major else 13 if degrees%10==0 else 15,x+int(major),16),fill=255)
    if major:
        label = cardinals[(degrees//45)%8]
        draw.text((x,0),label,font=font,fill=255,anchor='mt')
mask=mask.point(lambda value:255 if value>=104 else 0)
outline=mask.filter(ImageFilter.MaxFilter(3))
result=Image.new('RGBA',(width,height))
result.paste('#352b3d',(0,1,width,height+1),outline)
result.paste('#392f3e',(0,0),outline)
result.paste('#ffebc6',(0,0),mask)
result.resize((width*2,height*2),Image.Resampling.NEAREST).save(base/'graphics/compass.png')
