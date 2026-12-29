"""Build and render the original HMTP wheel turntable in Blender 4.x.
Run from the site root with blender -b -t 7 -P art/wheel.py -- 0 114
"""
import bpy, math, os, sys
from math import sin,cos,pi
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=16
scene.cycles.sample_clamp_indirect=1.8
scene.cycles.sample_clamp_direct=3.0
scene.cycles.use_denoising=False
scene.cycles.max_bounces=3
scene.cycles.diffuse_bounces=1
scene.cycles.glossy_bounces=2
scene.cycles.use_adaptive_sampling=False
scene.render.use_persistent_data=True
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=77
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('studio')
scene.world.color=(0.44,0.47,0.53)
def material(name,color,metallic=0,rough=.45,texture=False):
 m=bpy.data.materials.new(name)
 m.use_nodes=True
 nodes=m.node_tree.nodes
 inputs=nodes['Principled BSDF'].inputs
 inputs['Base Color'].default_value=(*color,1)
 inputs['Metallic'].default_value=metallic
 inputs['Roughness'].default_value=rough
 if texture:
  v=nodes.new('ShaderNodeTexNoise')
  v.inputs['Scale'].default_value=140
  v.inputs['Detail'].default_value=2
  bump=nodes.new('ShaderNodeBump')
  bump.inputs['Strength'].default_value=0.11
  bump.inputs['Distance'].default_value=.003
  m.node_tree.links.new(v.outputs['Fac'],bump.inputs['Height'])
  m.node_tree.links.new(bump.outputs['Normal'],inputs['Normal'])
 return m
rubber=material('Graphite rubber',(.013,.015,.019),0,.5,True)
tread=material('Tread',(.015,.018,.022),0,.51,True)
letter=material('Rubber detailing',(.033,.038,.047),0,.4)
gold=material('Safety yellow',(1.0,.42,.001),.25,.27)
deep=material('Anodized rim',(.73,.245,.002),.34,.36)
steel=material('Machined silver',(.5,.53,.6),.87,.24)
black=material('Gunmetal',(.046,.051,.063),.7,.25)
groups=[]
for title in ['Tyre','Wheel','Hub','Fasteners']:
 o=bpy.data.objects.new(title,None)
 scene.collection.objects.link(o)
 groups.append(o)
def make(label,verts,faces,mat,part,bevel=0,smooth=False):
 mesh=bpy.data.meshes.new(label)
 mesh.from_pydata(verts,[],faces)
 mesh.update()
 ob=bpy.data.objects.new(label,mesh)
 scene.collection.objects.link(ob)
 ob.parent=groups[part]
 ob.data.materials.append(mat)
 if smooth:
  for poly in mesh.polygons:poly.use_smooth=True
 if bevel:
  m=ob.modifiers.new('round corners','BEVEL')
  m.width=bevel;m.segments=3;m.harden_normals=True
  m=ob.modifiers.new('face weights','WEIGHTED_NORMAL')
  m.keep_sharp=True
 return ob
def turned(profile,mat,part=0,n=128):
 verts=[];faces=[]
 for r,z in profile:
  for i in range(n):
   a=2*pi*i/n;verts.append((r*cos(a),r*sin(a),z))
 for j in range(len(profile)):
  lo=j*n;hi=((j+1)%len(profile))*n
  for i in range(n):
   k=(i+1)%n
   faces.append((lo+i,lo+k,hi+k,hi+i))
 return make('Turned section',verts,faces,mat,part,smooth=True)
def ring(r,z,d,mat,part=0):
 turned([(r+d*cos(i*pi/6),z+d*sin(i*pi/6)) for i in range(12)],mat,part,96)
def disc(radius,z,depth,mat,part=2,x=0,y=0,n=80,bev=.006):
 verts=[(x+radius*cos(2*pi*i/n),y+radius*sin(2*pi*i/n),v) for v in [z-depth/2,z+depth/2] for i in range(n)]
 faces=[(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)]
 faces+=[tuple(reversed(range(n))),tuple(range(n,2*n))]
 make('Hub assembly',verts,faces,mat,part,bev)
# Radial profile and moulding lines.
side=[(.888,0),(.882,.28),(.858,.318),(.831,.338),(.8,.352),(.761,.359),(.695,.37),(.612,.367),(.56,.356),(.50,.342),(.452,.324),(.437,.305),(.431,.277),(.436,.25),(.52,.245),(.659,.28),(.77,.24),(.79,.193),(.79,0)]
turned(side+[(r,-z) for r,z in side[-2:0:-1]],rubber)
for s in (1,-1):
 for r,z,w in [(.465,.334,.011),(.492,.341,.004),(.535,.351,.005),(.57,.359,.003),(.596,.366,.0025),(.751,.361,.004),(.767,.358,.002),(.80,.353,.004),(.824,.343,.005)]:
  ring(r,s*z,w,letter)
# Deep V-shaped lugs wrap the shoulders. Bevels catch the three studio lights.
verts=[];faces=[]
for i in range(18):
 a=i*2*pi/18
 # angles at a row of points along the width
 path=[(-.36,.067),(-.335,.086),(-.232,.071),(-.038,-.039),(.038,-.039),(.232,.071),(.335,.086),(.36,.067)]
 for z,da in path:
  base=len(verts)
  for r,offset in [(.821,-.143),(1,-.111),(1,.103),(.821,.143)]:
   if abs(z)>.325:r-=.034 if abs(z)==.36 else .005
   u=da+a+offset
   verts.append((r*cos(u),r*sin(u),z))
  if z==path[0][0]:faces.append(tuple(reversed(range(base,base+4))))
  else:
   for j in range(4):
    k=(j+1)%4;faces.append((base-4+j,base-4+k,base+k,base+j))
 faces.append(tuple(range(base,base+4)))
make('Chevron blocks',verts,faces,tread,0,.013)
def emboss(label,center,size,step):
 for i,ch in enumerate(label):
  if ch==' ':continue
  angle=center- (i-(len(label)-1)/2)*step
  font=bpy.data.curves.new('mark','FONT')
  font.body=ch;font.align_x='CENTER';font.align_y='CENTER';font.size=size;font.extrude=.005;font.bevel_depth=.0013
  ob=bpy.data.objects.new('raised lettering',font);scene.collection.objects.link(ob);ob.parent=groups[0]
  ob.location=(.674*cos(angle),.674*sin(angle),.368)
  ob.rotation_euler.z=angle-pi/2
  ob.data.materials.append(letter)
emboss('HMTP',pi/2,.168,.216)
emboss('23.5R25',-pi/2,.09,.1)
emboss('OFF ROAD',.08,.065,.084)
emboss('INDUSTRIAL',pi,.065,.075)
for a in [pi/4,3*pi/4,5*pi/4,7*pi/4]:
 for off in [-.045,0,.045]:
  t=a+off
  disc(.012,.37,.009,letter,0,.67*cos(t),.67*sin(t),n=12,bev=.002)
# Hollow steel barrel with double rim flanges and removable centre.
turned([(.434,-.28),(.427,.29),(.459,.315),(.479,.331),(.477,.351),(.457,.361),(.434,.339),(.408,.31),(.392,.245),(.381,.221),(.34,.202),(.264,.197),(.241,.177),(.238,.118),(.278,.107),(.35,.119),(.387,.088),(.398,-.27),(.402,-.315),(.429,-.34),(.47,-.336),(.462,-.309)],gold,1)
for r,z,d,m in [(.463,.347,.012,gold),(.435,.341,.008,deep),(.406,.305,.009,gold),(.36,.212,.007,deep),(.414,-.328,.012,deep),(.454,-.319,.015,gold)]:ring(r,z,d,m,1)
disc(.276,.188,.079,black)
disc(.263,.229,.036,gold)
disc(.159,.263,.1,deep)
disc(.143,.309,.04,gold)
disc(.122,.337,.025,black)
disc(.098,.352,.014,steel)
disc(.087,.362,.018,black)
ring(.246,.247,.004,deep,2)
for i in range(12):
 a=2*pi*i/12
 x,y=.204*cos(a),.204*sin(a)
 disc(.033,.248,.012,black,3,x,y,28,.002)
 disc(.025,.27,.047,steel,3,x,y,6,.004)
 disc(.011,.294,.003,black,3,x,y,18,.001)
for i in range(6):
 a=2*pi*i/6;disc(.012,.33,.009,steel,2,.132*cos(a),.132*sin(a),6,.002)
def aim(obj):obj.rotation_euler=(Vector((0,0,0))-obj.location).to_track_quat('-Z','Y').to_euler()
for p,power,size,tint in [((-3,-3,4),410,3.9,(.9,.95,1)),((2,1.7,2.6),495,3.6,(1,.92,.78)),((3,-2,.8),105,2.5,(.85,.92,1)),((-2,2,.2),75,3.5,(.85,.92,1))]:
 bpy.ops.object.light_add(type='AREA',location=p)
 light=bpy.context.object;light.data.energy=power;light.data.shape='DISK';light.data.size=size;light.data.color=tint;aim(light)
bpy.ops.object.camera_add(location=(0,-7.6,1.5));cam=bpy.context.object;aim(cam);scene.camera=cam
cam.data.type='ORTHO'
def render(frame):
 opened=max(0,frame-89)/24
 angle=(frame if frame<90 else 14)*pi/45
 # Camera angle of 56 degrees produces a legible split without hiding the tread.
 for j,obj in enumerate(groups):
  obj.rotation_euler=(pi/2,0,angle)
  obj.location=Vector((sin(angle),-cos(angle),0))*opened*[-.86,.24,.99,1.34][j]
 cam.data.ortho_scale=2.22+opened*1.13
 scene.render.resolution_x=scene.render.resolution_y=576 if frame<90 else 736
 scene.render.filepath=os.path.abspath('public/spin/'+str(frame)+'.webp')
 bpy.ops.render.render(write_still=True)
args=sys.argv[sys.argv.index('--')+1:]
for number in range(*map(int,args)):render(number)
