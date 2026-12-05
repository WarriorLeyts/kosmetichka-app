import os,json,time,inspect,hashlib,multiprocessing
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor,as_completed
os.environ.setdefault('HF_HUB_DISABLE_XET','1');os.environ.setdefault('HF_HUB_DOWNLOAD_TIMEOUT','180');os.environ.setdefault('HF_HUB_ETAG_TIMEOUT','30');os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
from PIL import Image,ImageOps,ImageFilter
from scipy import ndimage as ndi
ROOT=Path(os.environ.get('PHOTO_EDIT_ROOT','photo-output'));PLAN=json.loads((Path(__file__).parent/'refine-plan.json').read_text());MODELS=None

def init():
 global MODELS
 import torch
 from transformers import AutoProcessor,AutoModelForZeroShotObjectDetection,Sam2Processor,Sam2Model,Sam2Config
 torch.set_num_threads(2);torch.set_num_interop_threads(1)
 p=AutoProcessor.from_pretrained('IDEA-Research/grounding-dino-tiny');m=AutoModelForZeroShotObjectDetection.from_pretrained('IDEA-Research/grounding-dino-tiny').eval();sp=Sam2Processor.from_pretrained('facebook/sam2.1-hiera-tiny');sm=Sam2Model.from_pretrained('facebook/sam2.1-hiera-tiny',config=Sam2Config.from_pretrained('facebook/sam2.1-hiera-tiny')).eval();MODELS=(p,m,sp,sm)

def refine(id):
 import torch
 from scipy.spatial import ConvexHull
 start=time.time();record=ROOT/'records'/f'{id}.json';r=json.loads(record.read_text());old_flags=r.get('flags',[]);plan=PLAN[str(id)];p,m,sp,sm=MODELS
 try:
  original=next((ROOT/'originals').glob(str(id)+'.*'));assert hashlib.sha256(original.read_bytes()).hexdigest()==r['sha256']
  im=ImageOps.exif_transpose(Image.open(original)).convert('RGB');w,h=im.size
  pixels=np.asarray(im);corners=np.array([pixels[0,0],pixels[0,-1],pixels[-1,0],pixels[-1,-1]])
  # Extremely tight packshots already on white must be aligned, not cut through highlights or labels.
  if max(w/h,h/w)>3.5 and np.min(corners)>=238 and np.mean(corners)>=248:
   scale=min(860/w,860/h);resized=im.resize((max(1,round(w*scale)),max(1,round(h*scale))),Image.Resampling.LANCZOS);canvas=Image.new('RGB',(1024,1024),'white');canvas.paste(resized,((1024-resized.width)//2,(1024-resized.height)//2));filename=f"photo-{id}__product-{r['productId']}.jpg";canvas.save(ROOT/'edited'/filename,quality=95,subsampling=0,optimize=True);Image.new('L',im.size,255).save(ROOT/'masks'/f'{id}.png');thumb=canvas.copy();thumb.thumbnail((200,200));thumb.save(ROOT/'thumbs'/f'{id}.webp',quality=84);r.update(refined=True,refinement='White packshot aligned without cutting original content',flags=['Низкое разрешение исходника'] if min(w,h)<400 else [],qa='pending_visual_review',originalBox=[0,0,w,h],original=str(original),edited=str(ROOT/'edited'/filename),refineSeconds=round(time.time()-start,2));record.write_text(json.dumps(r,ensure_ascii=False,indent=2));return {'id':id,'refined':True,'seconds':r['refineSeconds'],'review':bool(r['flags'])}
  inputs=p(images=im,text=plan['prompt'],size={'shortest_edge':640,'longest_edge':1024},return_tensors='pt')
  with torch.inference_mode():out=m(**inputs)
  args={'text_threshold':.2,'target_sizes':[(h,w)]};sig=inspect.signature(p.post_process_grounded_object_detection);args['threshold' if 'threshold'in sig.parameters else 'box_threshold']=.30
  res=p.post_process_grounded_object_detection(out,inputs.input_ids,**args)[0];boxes=res['boxes'].numpy();scores=res['scores'].numpy()
  keep=[]
  for i in np.argsort(-scores):
   box=boxes[i].copy();box[[0,2]]=np.clip(box[[0,2]],0,w);box[[1,3]]=np.clip(box[[1,3]],0,h);area=(box[2]-box[0])*(box[3]-box[1])
   if area<w*h*.001 or (area>w*h*.85 and scores[i]<scores.max()*.75):continue
   duplicate=False
   for j in keep:
    other=boxes[j];inter=max(0,min(box[2],other[2])-max(box[0],other[0]))*max(0,min(box[3],other[3])-max(box[1],other[1]));other_area=(other[2]-other[0])*(other[3]-other[1]);
    if inter/max(1,area+other_area-inter)>.72:duplicate=True;break
   if not duplicate:boxes[i]=box;keep.append(int(i))
  keep=keep[:24 if plan['set'] else 10]
  if not keep:raise ValueError('Не удалось уверенно выделить товар')
  boxes=boxes[keep];scores=scores[keep]
  if not plan['set'] and len(boxes)>1 and not plan['parts']:
   areas=(boxes[:,2]-boxes[:,0])*(boxes[:,3]-boxes[:,1]);valid=areas>=areas.max()*.18;boxes=boxes[valid];scores=scores[valid]
  sam_inputs=sp(images=im,input_boxes=[boxes.tolist()],return_tensors='pt')
  with torch.inference_mode():sam_out=sm(**sam_inputs,multimask_output=False)
  raw=sp.post_process_masks(sam_out.pred_masks,sam_inputs['original_sizes'],binarize=False)[0][:,0];hard=(raw.amax(dim=0)>0).numpy()
  if plan['container']:hard=ndi.binary_fill_holes(hard)
  # Remove detached specks without changing the product's pixels or reconstructing hidden parts.
  labels,n=ndi.label(hard);counts=np.bincount(labels.ravel());counts[0]=0
  if not counts.max():raise ValueError('Пустой контур товара')
  good=np.flatnonzero(counts>=max(12,counts.max()*.002));hard=np.isin(labels,good)
  old=np.asarray(Image.open(ROOT/'masks'/f'{id}.png').convert('L'))
  overlap=float(np.mean(old[hard]>64)) if hard.any() else 0
  flags=[]
  if plan['set'] and np.sum(hard& (old>128))/max(1,np.sum(old>128))<.65:
   raise ValueError('Проверьте комплектность набора: часть элементов не выделилась')
  # Keep the original matting where it agrees with the product mask (e.g. translucent glass).
  a=np.zeros((h,w),np.uint8);a[hard]=255
  if overlap>.85:a[hard]=np.maximum(old[hard],np.where(old[hard]<32,255,old[hard]))
  mask=Image.fromarray(a).filter(ImageFilter.GaussianBlur(.35));box=mask.point(lambda x:255 if x>64 else 0).getbbox()
  if not box:raise ValueError('Пустой итоговый контур')
  x0,y0,x1,y1=box
  if min(w,h)<400:flags.append('Низкое разрешение исходника')
  if x0<=1 or y0<=1 or x1>=w-1 or y1>=h-1:flags.append('В исходнике товар касается края кадра')
  if float(scores.max())<.38:flags.append('Невысокая уверенность выделения: проверить контур')
  if plan['container'] and (y1-y0)>1.3*(x1-x0):
   sub=hard[y0+int((y1-y0)*.3):y1,x0:x1];coords=np.column_stack(np.where(sub))
   if len(coords)>100:
    try:
     hull=ConvexHull(coords[::max(1,len(coords)//4000)]);ratio=float(sub.sum()/max(hull.volume,1))
     if ratio<.94:flags.append('Возможное перекрытие товара декором: проверить исходник')
    except Exception:pass
  if plan['container'] and y1-y0>1.3*(x1-x0):
   body=hard[y0+int((y1-y0)*.35):y0+int((y1-y0)*.85),x0:x1];left=[];right=[]
   for row in body:
    xs=np.flatnonzero(row)
    if len(xs)>5:left.append(xs[0]);right.append(xs[-1])
   if len(left)>20:
    ls=float(np.percentile(left,90)-np.percentile(left,10));rs=float(np.percentile(right,90)-np.percentile(right,10))
    if max(ls,rs)>.16*(x1-x0) and min(ls,rs)<.08*(x1-x0):flags.append('Возможное перекрытие товара декором: нужен просмотр исходника')
  crop=im.crop(box).convert('RGBA');crop.putalpha(mask.crop(box));scale=min(860/crop.width,860/crop.height);crop=crop.resize((max(1,round(crop.width*scale)),max(1,round(crop.height*scale))),Image.Resampling.LANCZOS);canvas=Image.new('RGB',(1024,1024),'white');canvas.paste(crop,((1024-crop.width)//2,(1024-crop.height)//2),crop.getchannel('A'))
  filename=f"photo-{id}__product-{r['productId']}.jpg";canvas.save(ROOT/'edited'/filename,quality=95,subsampling=0,optimize=True);mask.save(ROOT/'masks'/f'{id}.png',optimize=True);thumb=canvas.copy();thumb.thumbnail((200,200));thumb.save(ROOT/'thumbs'/f'{id}.webp',quality=84)
  r.update(refinement='Grounded product selection + SAM2; original pixels only',refined=True,originalBox=list(box),flags=flags,qa='needs_review' if flags else 'pending_visual_review',productBoxes=boxes.tolist(),productScores=[round(float(v),3) for v in scores],original=str(original),edited=str(ROOT/'edited'/filename),refineSeconds=round(time.time()-start,2))
 except Exception as e:
  r.update(refined=False,flags=list(dict.fromkeys(old_flags+[str(e)])),qa='needs_review',refineSeconds=round(time.time()-start,2))
 record.write_text(json.dumps(r,ensure_ascii=False,indent=2));return {'id':id,'refined':r['refined'],'seconds':r['refineSeconds'],'review':bool(r['flags'])}

def main():
 import urllib.request
 from concurrent.futures import ThreadPoolExecutor
 rows=[int(f.stem) for f in (ROOT/'records').glob('*.json')];results=[];start=time.time();(ROOT/'originals').mkdir(exist_ok=True)
 def download(id):
  r=json.loads((ROOT/'records'/f'{id}.json').read_text());path=ROOT/'originals'/f"{id}{Path(r['path']).suffix.lower()}"
  if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest()==r['sha256']:return
  for attempt in range(3):
   try:
    with urllib.request.urlopen(r['url'],timeout=30) as resp:data=resp.read()
    if hashlib.sha256(data).hexdigest()!=r['sha256']:raise ValueError('Original changed')
    path.write_bytes(data);return
   except Exception:
    if attempt==2:raise
    time.sleep(1+attempt)
 with ThreadPoolExecutor(max_workers=2) as dl:list(dl.map(download,rows))
 print('ORIGINALS_READY',len(rows),flush=True)
 with ProcessPoolExecutor(max_workers=2,mp_context=multiprocessing.get_context('spawn'),initializer=init) as ex:
  for f in as_completed([ex.submit(refine,id) for id in rows]):
   results.append(f.result())
   if len(results)%10==0 or len(results)==len(rows):print(json.dumps({'done':len(results),'total':len(rows),'refined':sum(r['refined'] for r in results),'seconds':round(time.time()-start)}),flush=True)
 (ROOT/'refinement-summary.json').write_text(json.dumps(results,indent=2))
if __name__=='__main__':main()
