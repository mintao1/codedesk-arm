import * as T from 'three';
import {OrbitControls} from './lib/OrbitControls.js';
import {RoundedBoxGeometry} from './lib/RoundedBoxGeometry.js';

export function makeStage(container) {
 const scene=new T.Scene(), view=new T.OrthographicCamera(-1,1,1,-1,1,4000);
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 container.prepend(renderer.domElement);
 const orbit=new OrbitControls(view,renderer.domElement);
 orbit.enablePan=false; orbit.minZoom=.65; orbit.maxZoom=2.5;
 orbit.maxPolarAngle=Math.PI*.485;
 scene.add(new T.HemisphereLight(0xf6fbff,0xd4d7db,1.75));
 const sun=new T.DirectionalLight(0xfff4e3,1.57);
 sun.position.set(-380,920,530);sun.castShadow=true;
 Object.assign(sun.shadow.camera,{near:10,far:2100,left:-560,right:560,top:490,bottom:-490});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.38;sun.shadow.bias=-.00015;
 scene.add(sun);
 const fill=new T.DirectionalLight(0xd4edff,.84);fill.position.set(0,250,-600);scene.add(fill);
 const v=(...a)=>new T.Vector3(...a);
 function group(parent=scene){const g=new T.Group();parent.add(g);return g}
 function mat(c,m=0,r=.58){return new T.MeshStandardMaterial({color:c,metalness:m,roughness:r})}
 const white=mat(0xf0f3f4,.12), ink=mat(0x23313d,.36), joint=mat(0x45515c,.46),
 metal=mat(0x9eacb7,.57),green=mat(0x00af90,.18), cupMat=mat(0xfff6e4,.03,.27);
 function mesh(parent,geo,material,x=0,y=0,z=0){
   const o=new T.Mesh(geo,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o
 }
 function box(p,d,m,x=0,y=0,z=0,r=0){
   return mesh(p,r?new RoundedBoxGeometry(...d,3,r):new T.BoxGeometry(...d),m,x,y,z)
 }
 function cyl(p,r,h,m,x=0,y=0,z=0){
    return mesh(p,new T.CylinderGeometry(r,r,h,48),m,x,y,z)
 }
 function axisZ(obj){obj.rotation.x=Math.PI/2;return obj}
 function ring(p,r,t,m,y){let o=mesh(p,new T.TorusGeometry(r,t,10,64),m,0,y);return axisZ(o)}
 // All geometry is in mm. World (x,y,z) maps to Three (x,z,-y).
 const desk=group();
 box(desk,[705,27,455],mat(0x9aabb3),0,-23,0,10);
 box(desk,[710,23,460],mat(0xe1e7e7),0,-12,0,9);
 const cv=document.createElement('canvas');cv.width=2840;cv.height=1840;
 const g=cv.getContext('2d');g.scale(4,4);g.translate(355,230);
 const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
 const surface=mesh(desk,new T.PlaneGeometry(706,456),new T.MeshStandardMaterial({map:texture,transparent:true,roughness:.88}));
 surface.castShadow=false;surface.rotation.x=-Math.PI/2;surface.position.y=-.2;
 function decal(x,y,w,h,r,fill,border){
   g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();
   g.setLineDash([6,4]);g.lineWidth=1.45;g.strokeStyle=border;g.stroke();g.setLineDash([])
 }
 function paint(zone){
   g.clearRect(-355,-230,710,460);g.fillStyle='#e6ebed';g.beginPath();g.roundRect(-353,-228,706,456,9);g.fill();
   g.save();g.clip();
   for(let i=-340;i<=340;i+=20)for(let j=-220;j<=220;j+=20){
      g.fillStyle='#b8c3c7';g.beginPath();g.arc(i,j,.83,0,Math.PI*2);g.fill()
   }
   if(zone)decal(-158-zone,150-zone,80+zone*2,60+zone*2,zone,'rgba(255,165,78,.16)','#d48337');
   decal(35,-75,220,150,9,'rgba(31,205,155,.13)','#009c79');
   g.fillStyle='#14876d';g.textAlign='center';g.font='bold 17px -apple-system,sans-serif';
   g.fillText('目标区',145,5);
   g.strokeStyle='#829194';g.lineWidth=1;
   for(const x of [-327,327])for(const y of [-205,205]){
     g.beginPath();g.moveTo(x-5,y);g.lineTo(x+5,y);g.moveTo(x,y-5);g.lineTo(x,y+5);g.stroke()
   }
   g.restore();texture.needsUpdate=true
 }
 paint(150);
 // Blue cloth-bound book with inset pages and a small bookmark.
 const book=group(),blue=mat(0x1e54cc),darkBlue=mat(0x183a97);
 box(book,[179,15,107],mat(0xfbf5df),0,10,0,1.2);
 for(const y of [1.5,18.5])box(book,[180,3,110],blue,0,y,0,1.3);
 box(book,[178,19,6],darkBlue,0,10,-52,2);
 for(const y of [6,9,13])box(book,[174,.5,.5],mat(0xd8d6ca),0,y,53.6);
 box(book,[9,.8,18],mat(0xedb642),49,10,55);
 for(const z of [-26,-20])box(book,[37,.3,1.4],mat(0x82b2fb),52,20,z);
 const cup=group();
 const profile=[[0,-45],[25,-45],[28,-43],[31,41],[30.6,44],[29,45],[27,44],[26.5,41],[24,-35],[0,-36]];
 mesh(cup,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),72),cupMat);
 const amber=mat(0xf49d42,.04,.35);
 ring(cup,30.2,1.7,amber,36);ring(cup,30.05,1,amber,31);
 const handle=mesh(cup,new T.TorusGeometry(18,4.2,14,48),cupMat,-29,-1,0);
 handle.scale.y=1.16;
 // Camera prop with a raised shutter, viewfinder and stepped lens.
 const cam=group();cam.position.set(-118,0,180);
 box(cam,[80,49,36],ink,0,25,-11,5);
 box(cam,[79,9,36],joint,0,47,-11,3);
 box(cam,[21,49,47],ink,-30,25,-6,5);
 box(cam,[27,16,27],ink,6,55,-10,4);
 cyl(cam,8,6,metal,-26,54,-10);cyl(cam,6,4,ink,29,54,-10);
 for (const [r,d,z,m] of [[23,10,9,joint],[21,16,17,ink],[20,3,26,metal],[19,4,28,ink],[14,2,30,mat(0x102038,.5)],[9,2,31,mat(0x213c55,.6)]]){
   axisZ(cyl(cam,r,d,m,6,25,z))
 }
 axisZ(cyl(cam,2,1,green,30,39,9));
 // Two-link analytic IK for the visual arm. The tool pose comes from the simulation.
 const base=group();base.position.set(-244,0,-158);
 cyl(base,55,11,ink,0,5.5);cyl(base,49,22,white,0,21);cyl(base,45,5,green,0,33);
 cyl(base,40,37,white,0,53);cyl(base,34,14,joint,0,77);
 const A=v(-244,103,-158),up=v(0,1,0);
 function hinge(r){
   const h=group();axisZ(cyl(h,r,52,white));
   for(const s of [-1,1]){
    axisZ(cyl(h,r*.81,7,ink,0,0,27*s));axisZ(cyl(h,r*.56,9,joint,0,0,28*s));
    axisZ(cyl(h,r*.34,11,metal,0,0,28*s));axisZ(cyl(h,r*.21,13,ink,0,0,28*s))
   }
   return h
 }
 function link(len,r){
   const l=group();cyl(l,r,len-23,white);
   for(const s of [-1,1]){
     cyl(l,r+.8,11,ink,0,s*(len/2-27));
     cyl(l,r+.4,4,green,0,s*(len/2-38))
   }
   box(l,[r*.85,len*.45,3],joint,0,0,r-1,1.3);
   return l
 }
 const L1=255,L2=266, upper=link(L1,23), lower=link(L2,18);
 const joints=[hinge(35),hinge(31),hinge(23)];
 const tool=group();
 cyl(tool,19,39,white,0,60);cyl(tool,19.5,7,ink,0,43);cyl(tool,19.7,3,green,0,49);
 box(tool,[28,20,106],ink,0,31,0,4);
 const fingers=[-1,1].map(s=>{
   const f=group(tool);
   box(f,[21,14,28],metal,0,21,-s*8,2);box(f,[17,35,7],joint,0,6,0,1);
   box(f,[19,20,3],ink,0,0,-s*4,1);return f
 });
 function pose(x,y,z,gap){
    tool.position.set(x,z,-y); fingers[0].position.z=-gap/2-5.5;fingers[1].position.z=gap/2+5.5;
    const C=v(x,z+84,-y),AC=C.clone().sub(A),l=AC.length(),dir=AC.normalize();
    const n=up.clone().cross(dir).normalize().applyAxisAngle(dir,.77),k=dir.clone().cross(n);
    const a=(L1*L1-L2*L2+l*l)/(2*l);
    const B=A.clone().addScaledVector(dir,a).addScaledVector(k,Math.sqrt(Math.max(0,L1*L1-a*a)));
    for(const [i,p] of [A,B,C].entries()){
      joints[i].position.copy(p);joints[i].quaternion.setFromUnitVectors(v(0,0,1),n)
    }
    for(const [obj,p,q] of [[upper,A,B],[lower,B,C]]){
      obj.position.copy(p).lerp(q,.5);obj.quaternion.setFromUnitVectors(up,q.clone().sub(p).normalize())
    }
 }
 let top=false,dirty=true;
 const draw=()=>{dirty=true};
 function resize(){
    let w=container.clientWidth, h=container.clientHeight;
    renderer.setSize(w,h,false);renderer.domElement.style.width='100%';renderer.domElement.style.height='100%';
    const ww=Math.max((top?760:940), (top?590:668)*w/h);
    view.left=-ww/2;view.right=ww/2;view.top=ww*h/w/2;view.bottom=-view.top;
    view.updateProjectionMatrix();draw()
 }
 function camera(above=false){
    top=above;view.zoom=1;
    orbit.target.set(0,top?0:122,0);
    view.position.copy(top?v(0,1200,.5):v(355,824,1100));orbit.update();resize()
 }
 orbit.addEventListener('change',draw);
 new ResizeObserver(resize).observe(container);camera();
 function update(f){
    if(!f)return;
    cup.position.set(f[0],f[2],-f[1]);cup.quaternion.set(f[4],f[6],-f[5],f[3]).normalize();
    book.position.x=f[7];pose(...f.slice(8,12));draw()
 }
 function render(){if(dirty){renderer.render(scene,view);dirty=false}}
 return {update,render,camera,paint}
}
