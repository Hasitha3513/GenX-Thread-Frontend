"""Original wheel models for #fit. Use bash art/render-fit.sh from the project root.
The driver sets FIT_TMP and calls
blender -b -t 7 -P art/fit.py -- <bike|car|field|freight|quarry> 0 33
Frame 0 is in the foreground. Frame 32 is the orthographic mounting view.
Frames 33–56 spin the mounted mesh through one revolution under fixed lights.
"""
from pathlib import Path
import sys, math
from math import pi, sin, cos
import bpy
from mathutils import Vector, Euler
args = sys.argv[sys.argv.index('--')+1:]
kind = args[0]
# Use the turntable's studio, mesh, lathe and bolt primitives without changing its wheel.
exec(Path('art/wheel.py').read_text().split('# Radial profile')[0])
scene.cycles.samples=18
scene.cycles.use_denoising=False
scene.cycles.use_adaptive_sampling=True
scene.cycles.adaptive_min_samples=3
scene.cycles.max_bounces=3
scene.render.image_settings.quality=79
scene.world.color=(.18,.195,.23)
scene.render.resolution_x=scene.render.resolution_y=416
orange=material('Race enamel',(.94,.125,.004),.25,.24)
lacquer=material('Onyx',(.015,.02,.025),.6,.29)
alloy=material('Graphite',(.067,.077,.082),.75,.24)
brake=material('Satin metal',(.20,.21,.22),.62,.46)
pearl=material('Powder coat',(.51,.52,.53),.22,.32)
brass=material('Warm steel',(.19,.135,.095),.54,.33)
bright=material('Chrome',(.78,.81,.84),.9,.17)
void=material('Shadow',(.002,.003,.004),0,.8)
label=material('Lettering',(.048,.052,.06),0,.52)
bike=kind=='bike'
car=kind=='car'
farm=kind=='field'
mine=kind=='quarry'
truck=kind=='freight'
# Outer rim radius, tread half width, sidewall shoulder, number of tread pitches.
r,w,h,n={'bike':(.702,.225,.969,36),'car':(.681,.343,.945,48),'field':(.478,.311,.886,19),'freight':(.565,.289,.952,58),'quarry':(.428,.368,.895,22)}[kind]
rim=gold if mine else (pearl if farm else (bright if truck else lacquer))
side=[(h,0),(h,w*.65),(h-.009,w*.84),(h-.037,w*.94),(h-.083,w*.997),((r+h)/2,w*1.024),(r+.031,w*.975),(r-.005,w*.971),(r-.021,w*.84),(r-.018,0)]
if bike: side=[(h,0),(.958,.086),(.911,.166),(.853,.203),(.811,w),(.754,w*1.012),(r-.006,w*.93),(r-.014,w*.8),(r-.014,0)]
turned(side+[(a,-z) for a,z in side[-2:0:-1]],rubber)
for rad,z,d in [(r+.016,.981,.006),(r+.034,.985,.004),(r+.05,1,.003),(h-.09,1,.003),(h-.102,1.009,.004)]:
 ring(rad,z*w,d,letter)
def emboss(text,theta,size):
 radius=(r+h)/2-.012
 for j,ch in enumerate(text):
  if ch==' ':continue
  a=theta-(j-(len(text)-1)/2)*size*.91/radius
  f=bpy.data.curves.new('Mould','FONT')
  f.body=ch;f.align_x='CENTER';f.align_y='CENTER';f.size=size;f.extrude=.003;f.bevel_depth=.001
  obj=bpy.data.objects.new('Brand',f)
  scene.collection.objects.link(obj);obj.parent=groups[0]
  obj.location=(radius*cos(a),radius*sin(a),w*1.021)
  obj.rotation_euler.z=a-pi/2
  f.materials.append(label)
emboss('HMTP',pi/2,.128 if mine or farm else .077)
emboss('HMTP',-pi/2,.128 if mine or farm else .077)
for j in range(2):
 for k in range(9):
  a=j*pi+(k-4)*.022
  ra=(r+h)/2
  disc(.005,w*1.02,.01,letter,0,ra*cos(a),ra*sin(a),n=10,bev=.001)
# Curved rubber blocks follow an individual tyre's crown profile.
verts=[]; faces=[]
def strip(a,points,width):
 for i,(z,da,rr) in enumerate(points):
  first=len(verts)
  for rad,u in [(rr-.18,-1.05),(rr,-1),(rr,1),(rr-.18,1.05)]:
   theta=a+(da+width*u)*pi*2/n
   verts.append((rad*cos(theta),rad*sin(theta),w*z))
  if i==0: faces.append(tuple(reversed(range(first,first+4))))
  else:
   for k in range(4):
    l=(k+1)%4
    faces.append((first-4+k,first-4+l,first+l,first+k))
 faces.append(tuple(range(first,first+4)))
for j in range(n):
 a=j*2*pi/n
 if mine:
  strip(a,[(-.99,.08,.922),(-.91,.12,.975),(-.79,.11,.993),(-.39,.012,1),(-.32,-.09,1),(.32,-.09,1),(.39,.012,1),(.79,.11,.993),(.91,.12,.975),(.99,.08,.922)],.344)
 elif farm:
  strip(a,[(-1,.18,.928),(-.91,.156,.97),(-.72,.079,.994),(-.46,-.058,1),(-.18,-.28,1),(.058,-.49,1)],.169)
  strip(a, [(-.06,.012,1),(.18,.22,1),(.46,.442,1),(.72,.579,.994),(.91,.656,.97),(1,.68,.928)],.169)
 elif bike:
  strip(a,[(-.923,.33,.867),(-.813,.247,.914),(-.62,.144,.953),(-.28,-.214,.99),(-.07,-.416,1),(.07,-.416,1),(.28,-.214,.99),(.62,.144,.953),(.813,.247,.914),(.923,.33,.867)],.461)
 else:
  for k in [-1,1]:
   strip(a,[(k*.97,.16,.912),(k*.89,.115,.961),(k*.777,.09,.989),(k*.592,-.068,.998)][::k],.444)
   strip(a,[(k*.55,-.069,.999),(k*.38,-.22,1),(k*.22,-.27,1)][::k],.48)
  strip(a,[(-.167,-.36,1),(0,-.453,1),(.167,-.36,1)],.493)
make('Tread',verts,faces,tread,0,.011 if mine or farm else .0038)
# Barrel and bead seat
z=w*.981
turned([(r-.03,-z),(r-.019,-z),(r-.016,z*.77),(r,z*.96),(r-.003,z*1.01),(r-.017,z*1.02),(r-.043,z*.89),(r-.045,-z*.9)],rim,1)
ring(r-.008,z,.011,rim,1)
ring(r-.032,z*.94,.005,orange if bike else steel,1)
def circle(count,ra,d,depth,front,mat,n=36):
 for i in range(count):
  a=2*pi*i/count
  disc(d,front-depth/2,depth,mat,3,ra*cos(a),ra*sin(a),n,min(.003,depth*.22))
def boltset(count,ra,sz,z):
 circle(count,ra,sz*1.34,.018,z+.009,black)
 circle(count,ra,sz,.039,z+.038,steel,6)
 circle(count,ra,sz*.53,.01,z+.042,alloy,20)
if bike or car:
 # Sculpted cast spokes with a machined edge
 def spoke(a,drift,section,m):
  pts=[];polys=[]
  for i,(ratio,offset,width,depth) in enumerate(section):
   f=len(pts)
   for zz,k in [(-.067,-1),(0,-1),(0,1),(-.067,1)]:
    rad=r*ratio
    th=a+offset+k*width/rad
    pts.append((rad*cos(th),rad*sin(th),z*depth+zz))
   if i:
    for j in range(4):
     b=(j+1)%4
     polys.append((f-4+j,f-4+b,f+b,f+j))
   else:polys.append((3,2,1,0))
  polys.append(tuple(range(f,f+4)))
  make('Forged spoke',pts,polys,m,1,.008)
 for j in range(5):
  a=j*2*pi/5+.3
  if bike:spoke(a,0,[(.12,0,.06,.71),(.46,.05,.047,.76),(.85,.227,.032,.76),(.963,.234,.043,.8)],alloy)
  else:
   for dr in [-1,1]:
    spoke(a,dr,[(.17,dr*.152,.04,.72),(.41,dr*.103,.033,.89),(.77,dr*.214,.023,1.008),(.97,dr*.275,.043,.89)],alloy)
 face=z*.71
 disc(.114 if bike else .181,face-.05,.124,alloy)
 disc(.08,face+.019,.021,steel)
 disc(.061,face+.031,.01,black)
 if car:boltset(5,.128,.02,face+.011)
 # Brake rotor recessed on car, outboard of spokes on bike
 radius=.344 if bike else .534
 dish=z+.024 if bike else z*.36
 if car:disc(r-.042,-.019,.058,void)
 turned([(radius,dish),(radius,dish-.032),(radius*.52,dish-.032),(radius*.52,dish)],brake,2)
 for f in [.85,.926]:
  ring(radius*f,dish,.0016,steel,2)
  circle(32,radius*f,.0105,.003,dish+.001,black,14)
 disc(radius*.6,dish-.016,.04,lacquer)
 if bike:
  boltset(6,.163,.016,dish+.003)
  disc(.087,dish,.078,alloy)
  disc(.052,dish+.04,.024,bright,n=6)
  disc(.029,dish+.052,.006,black)
else:
 # Dished industrial rim, recessed stamped ventilation holes and an axle cap.
 inner=.241 if mine else .26
 turned([(r-.018,z*.96),(r-.046,z*.8),(r-.072,z*.53),(r-.092,z*.51),(r-.12,z*.602),(inner+.01,z*.71),(inner-.03,z*.68),(inner-.05,z*.24),(r-.05,z*.19)],rim,1)
 ring(r-.047,z*.813,.012,rim,1)
 ring(r-.078,z*.51,.014,rim,1)
 if truck or farm:
  circle(10 if truck else 6,r*.724,.046 if truck else .032,.05,z*.664,alloy)
  circle(10 if truck else 6,r*.724,.038 if truck else .025,.046,z*.672,void)
 disc(inner+.011,z*.601,.097,steel if truck else rim)
 disc(inner-.014,z*.709,.044,alloy if farm else rim)
 cap=alloy if farm else (gold if mine else steel)
 disc(.15,z*.815,.083,cap)
 disc(.136,z*.926,.044,cap)
 disc(.105,z*.971,.031,deep if mine else black)
 disc(.097,z*.992,.031,cap)
 boltset(10 if truck else (8 if farm else 14),inner-.055,.024,z*.74)
 circle(8,.119,.009,.021,z*.99,steel,6)
def aim(o):o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
for p,power,size,tint in [((-3,-4,4),295,3.5,(.86,.91,1)),((2,-1.8,3.2),250,2.8,(1,.96,.89)),((2,2,1.35),480,2.2,(.83,.92,1)),((-2,1,.4),116,2.1,(1,.63,.29)),((0,-3.2,-1.5),40,3.6,(.82,.78,.68))]:
 bpy.ops.object.light_add(type='AREA',location=p)
 light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=size;light.data.color=tint;aim(light)
bpy.ops.object.camera_add(location=(0,-9,0));cam=bpy.context.object;aim(cam);scene.camera=cam;cam.data.type='ORTHO'
cam.data.ortho_scale=2.18
for i in range(*map(int,args[1:])):
 scene.cycles.samples=36 if i in (0,32) else 18
 scene.render.resolution_x=scene.render.resolution_y=608 if i in (0,32) else 416
 if i>32:
  scene.render.resolution_x=scene.render.resolution_y=288
 t=min(i/32,1)
 cam.location.z=(1-t)*1.55;aim(cam)
 yaw=(1-t)*.858
 roll=(1-t)*pi if i<=32 else -(i-33)*pi/12
 for obj in groups:
  obj.rotation_mode='QUATERNION'
  obj.rotation_quaternion=Euler((pi/2,0,yaw)).to_quaternion() @ Euler((0,0,roll)).to_quaternion()
 dest=Path.cwd()/'public'/'fit'/kind if i in (0,32) else Path(os.environ['FIT_TMP'])/kind
 scene.render.filepath=str(dest/(str(i)+'.webp'))
 bpy.ops.render.render(write_still=True)
