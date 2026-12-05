import os,time,json,traceback,math
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor,as_completed
os.environ.setdefault('U2NET_HOME',str(Path.cwd()/'photo-model-cache'));os.environ['OMP_NUM_THREADS']='4'
import numpy as np
from PIL import Image,ImageOps
from scipy import ndimage as ndi
ROOT=Path(os.environ.get('PHOTO_EDIT_ROOT','photo-output'))
SESSION=None

def init():
 global SESSION
 from rembg import new_session
 SESSION=new_session('birefnet-general-lite',providers=['CPUExecutionProvider'])

def process(r):
 start=time.time();pid=r['id'];result={**r,'processing':'birefnet-general-lite; original pixels; no generative edits'}
 dest=ROOT/'edited'/f"photo-{pid}__product-{r['productId']}.jpg";report=ROOT/'records'/f'{pid}.json'
 if report.exists() and dest.exists():return json.loads(report.read_text())
 try:
  raw=ImageOps.exif_transpose(Image.open(r['original']));im=raw.convert('RGB');w,h=im.size
  flags=[]
  # Native transparency is the most faithful existing cutout: no inference required.
  alpha=np.asarray(raw.getchannel('A')) if 'A' in raw.getbands() else None
  if alpha is not None and np.mean(alpha<10)>.05 and .01<np.mean(alpha>240)<.95:
   mask=Image.fromarray(alpha);method='original transparency'
  else:
   mask=SESSION.predict(im)[0];method='birefnet-general-lite'
  a=np.asarray(mask).copy();hard=a>100
  labels,n=ndi.label(hard);counts=np.bincount(labels.ravel());counts[0]=0
  if n==0 or counts.max()<64:raise ValueError('Foreground not found')
  largest=int(counts.argmax());largest_n=int(counts[largest]);boxes=ndi.find_objects(labels)
  keep=[];discarded=[]
  main_box=boxes[largest-1];main_h=main_box[0].stop-main_box[0].start
  set_product=any(word in r['name'].lower() for word in ('набор','комплект','ассортимент'))
  for i,area in enumerate(counts[1:],1):
   if not area:continue
   sl=boxes[i-1];bh=sl[0].stop-sl[0].start;bw=sl[1].stop-sl[1].start
   # Preserve other full products / packaging, discard detached lettering and tiny background fragments.
   dx=max(0,main_box[1].start-sl[1].stop,sl[1].start-main_box[1].stop);dy=max(0,main_box[0].start-sl[0].stop,sl[0].start-main_box[0].stop)
   close=(dx*dx+dy*dy)**.5<min(w,h)*.055
   wand=bh>main_h*.45 and bh/max(bw,1)>4 and dx<w*.28
   if i==largest or area>=largest_n*.35 or (area>=largest_n*.02 and (close or wand)) or (set_product and area>=largest_n*.05):
    keep.append(i)
   elif area>=largest_n*.035 and min(bh,bw)>min(w,h)*.03:
    discarded.append({'component':i,'area':int(area),'box':[sl[1].start,sl[0].start,sl[1].stop,sl[0].stop]})
  retained=np.isin(labels,keep)
  # Retain soft edges immediately around accepted solid objects, not ghost text elsewhere.
  support=ndi.binary_dilation(retained,iterations=max(2,round(min(w,h)*.003)))
  a[~support]=0;a[a<24]=0;a[a>245]=255
  mask=Image.fromarray(a)
  box=mask.point(lambda p:255 if p>60 else 0).getbbox()
  if not box:raise ValueError('Empty cutout')
  x0,y0,x1,y1=box;area_ratio=float(np.mean(a>100))
  if min(w,h)<400:flags.append('Низкое разрешение исходника')
  if area_ratio<.025:flags.append('Очень маленький товар: проверить контур')
  if area_ratio>.85:flags.append('Товар или фон занимают почти весь исходник')
  if x0<=1 or y0<=1 or x1>=w-1 or y1>=h-1:flags.append('Товар касается края исходника: проверить целостность')
  if len(keep)>4:flags.append('Много отдельных объектов: проверить декор и плашки')
  if discarded:flags.append('Удалены отдельные элементы: проверить комплектность')
  uncertainty=float(np.mean((a>24)&(a<225)))
  if uncertainty>.12:flags.append('Сложный или прозрачный контур: проверить вручную')
  crop=im.crop(box).convert('RGBA');crop.putalpha(mask.crop(box))
  target=1024;available=round(target*.84);scale=min(available/crop.width,available/crop.height)
  size=(max(1,round(crop.width*scale)),max(1,round(crop.height*scale)))
  crop=crop.resize(size,Image.Resampling.LANCZOS);canvas=Image.new('RGB',(target,target),'white');canvas.paste(crop,((target-size[0])//2,(target-size[1])//2),crop.getchannel('A'))
  canvas.save(dest,quality=95,subsampling=0,optimize=True)
  mask.save(ROOT/'masks'/f'{pid}.png',optimize=True)
  thumb=canvas.copy();thumb.thumbnail((200,200));thumb.save(ROOT/'thumbs'/f'{pid}.webp',quality=84)
  result.update(status='processed',edited=str(dest),model=method,outputSize=[target,target],originalBox=list(box),foregroundArea=round(area_ratio,4),components=len(keep),discarded=discarded,flags=flags,seconds=round(time.time()-start,2),qa='needs_review' if flags else 'pending_visual_review')
 except Exception as e:result.update(status='error',error=str(e),seconds=round(time.time()-start,2))
 report.write_text(json.dumps(result,ensure_ascii=False,indent=2));return result

def main():
 import sys,urllib.request,hashlib
 from concurrent.futures import ThreadPoolExecutor
 shard=int(sys.argv[1]);shards=int(sys.argv[2])
 for folder in ('originals','edited','masks','thumbs','records'):(ROOT/folder).mkdir(parents=True,exist_ok=True)
 all_rows=json.loads((Path(__file__).parent/'photos.json').read_text());rows=[r for i,r in enumerate(all_rows) if i%shards==shard];results=[];start=time.time()
 def download(r):
  ext=Path(r['path']).suffix.lower();dest=ROOT/'originals'/f"{r['id']}{ext}"
  for attempt in range(3):
   try:
    with urllib.request.urlopen(r['url'],timeout=60) as response:data=response.read()
    if hashlib.sha256(data).hexdigest()!=r['sha256']:raise ValueError('Original photo changed after snapshot')
    dest.write_bytes(data);r['original']=str(dest);return r
   except Exception:
    if attempt==2:raise
    time.sleep(attempt+1)
 with ThreadPoolExecutor(max_workers=2) as dl:rows=list(dl.map(download,rows))
 print(json.dumps({'shard':shard,'downloaded':len(rows)}),flush=True)
 init()
 for r in rows:
  result=process(r);results.append(result)
  if len(results)%10==0 or len(results)==len(rows):
   (ROOT/'processing-manifest.json').write_text(json.dumps({'expected':len(rows),'complete':len(results)==len(rows),'photos':results},ensure_ascii=False,indent=2))
   print(json.dumps({'shard':shard,'processed':len(results),'total':len(rows),'errors':sum(r['status']=='error' for r in results),'seconds':round(time.time()-start)}),flush=True)
 if any(r['status']=='error' for r in results):sys.exit(1)
if __name__=='__main__':main()
