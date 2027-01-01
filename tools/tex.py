# 把 GPT 產生的貼圖轉成 webp，保留完整 1024 解析度
import glob, os; from PIL import Image, ImageEnhance
S = '../far-light-models/'
for f in glob.glob(S + 'tex/*.png') + glob.glob(S + 'ground/*.png') + [S + 'pilot/heat.png', S + 'pilot/paint.png']:
    n = os.path.basename(f)[:-4]; g = 'ground' in f.replace(chr(92), '/').split('/')
    if g: n = 'g_' + n
    im = Image.open(f); im = im.convert('RGBA' if n in ('g_tuft', 'g_tree') else 'RGB');
    if n == 'panel_white': continue
    if n in ('paint', 'quilt', 'foil'):   # 加強細節對比，平均亮度不變
        im = ImageEnhance.Contrast(im).enhance(2.2 if n == 'paint' else 1.6)
    if n == 'paint': im = ImageEnhance.Color(im).enhance(.25)
    if n == 'heat': im = ImageEnhance.Color(im).enhance(.55)
    im.save(f'src/render/tex/{n}.webp', quality=88, method=6); print(n, im.size, os.path.getsize(f'src/render/tex/{n}.webp') // 1024, 'KB')
