"""Download USGS NAIP orthoimagery (public domain) for the campus bbox in EPSG:4326 so pixels map linearly to local coords."""
import urllib.request, ssl, os, sys, json, math
from PIL import Image
ctx = ssl.create_default_context(cafile=os.path.expanduser('~/.ccr/ca-bundle.crt'))
BW, BS, BE, BN = -88.2400, 40.0950, -88.2170, 40.1170
NX, NY = 2, 2; DPP = 0.0115 / 3000; W = 3000; H = round(0.011 / DPP)  # square pixels in degrees (the server forces them)
out = sys.argv[1]
tiles = []
for j in range(NY):
    for i in range(NX):
        w = BW + (BE - BW) * i / NX; e = BW + (BE - BW) * (i + 1) / NX
        s = BN - (BN - BS) * (j + 1) / NY; n = BN - (BN - BS) * j / NY
        url = ('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?'
               f'bbox={w},{s},{e},{n}&bboxSR=4326&imageSR=4326&size={W},{H}&format=jpg&compression=92&bandIds=0,1,2&interpolation=RSP_BilinearInterpolation&f=image')
        p = os.path.join(out, f't{j}{i}.jpg')
        if not os.path.exists(p):
            data = urllib.request.urlopen(url, context=ctx, timeout=180).read(); open(p, 'wb').write(data)
        print(p, os.path.getsize(p))
        tiles.append((i, j, p))
big = Image.new('RGB', (W * NX, H * NY))
for i, j, p in tiles: big.paste(Image.open(p).convert('RGB'), (i * W, j * H))
big.save(os.path.join(out, 'campus.jpg'), quality=90)
print(big.size)
