/* C.R.I.S. Dados 3D físicos (WebGL puro, sem libs) — skins Ordem Paranormal */
(function () {
  'use strict';
  var SKINS = {
    cris:         { label: 'C.R.I.S.',     img: '/img/skins/energia-skin-dice-icon.webp',     cor: '#b08a4f', fundo1: '#2e251a', fundo2: '#120e0a', texto: '#ece5d8', borda: '#b08a4f', brilho: 'rgba(176,138,79,.22)' },
    sangue:       { label: 'Sangue',       img: '/img/skins/sangue-skin-dice-icon.webp',      cor: '#b3232f', fundo1: '#3d1216', fundo2: '#170a09', texto: '#ece0d4', borda: '#b3232f', brilho: 'rgba(179,35,47,.25)' },
    morte:        { label: 'Morte',        img: '/img/skins/morte-skin-dice-icon.webp',       cor: '#9aa0a8', fundo1: '#2a2721', fundo2: '#100e0c', texto: '#ece5d8', borda: '#9aa0a8', brilho: 'rgba(154,160,168,.20)' },
    energia:      { label: 'Energia',      img: '/img/skins/energia-skin-dice-icon.webp',     cor: '#7a5aa6', fundo1: '#2c2138', fundo2: '#141013', texto: '#ece5d8', borda: '#7a5aa6', brilho: 'rgba(122,90,166,.25)' },
    conhecimento: { label: 'Conhecimento', img: '/img/skins/conhecimento-skin-dice-icon.webp',cor: '#c9a227', fundo1: '#33270f', fundo2: '#171106', texto: '#efe3c2', borda: '#c9a227', brilho: 'rgba(201,162,39,.22)' },
    medo:         { label: 'Medo',         img: '/img/skins/medo-skin-dice-icon.webp',        cor: '#4f8f86', fundo1: '#17302c', fundo2: '#0b1210', texto: '#e6ede2', borda: '#4f8f86', brilho: 'rgba(79,143,134,.22)' }
  };

  /* ---------- vetores/quaternions ---------- */
  function norm(v){var l=Math.hypot(v[0],v[1],v[2])||1;return[v[0]/l,v[1]/l,v[2]/l];}
  function cross(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
  function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  function qAxis(ax,ang){var s=Math.sin(ang/2);return[ax[0]*s,ax[1]*s,ax[2]*s,Math.cos(ang/2)];}
  function qMul(a,b){return[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];}
  function qNorm(q){var l=Math.hypot(q[0],q[1],q[2],q[3])||1;return[q[0]/l,q[1]/l,q[2]/l,q[3]/l];}
  function qSlerp(a,b,t){var d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];if(d<0){b=b.map(function(x){return -x;});d=-d;}
    if(d>0.9995)return qNorm(a.map(function(x,i){return x+(b[i]-x)*t;}));
    var th=Math.acos(Math.min(1,d)),s=Math.sin(th);
    return a.map(function(x,i){return (x*Math.sin((1-t)*th)+b[i]*Math.sin(t*th))/s;});}
  function qFromTo(a,b){a=norm(a);b=norm(b);var d=dot(a,b);
    if(d>0.9999)return[0,0,0,1];
    if(d<-0.9999){var ax=Math.abs(a[0])<0.9?[1,0,0]:[0,1,0];return qAxis(norm(cross(a,ax)),Math.PI);}
    var c=cross(a,b);return qNorm([c[0],c[1],c[2],1+d]);}
  function qMat(q){var x=q[0],y=q[1],z=q[2],w=q[3];
    return[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),0, 2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),0,
           2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y),0, 0,0,0,1];}

  /* ---------- geometrias ---------- */
  function icosa(){var t=(1+Math.sqrt(5))/2;
    var v=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(norm);
    var f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
    return{v:v,f:f};}
  function dodeca(){var ic=icosa();
    var v=ic.f.map(function(f){return norm([0,1,2].map(function(i){return ic.v[f[0]][i]+ic.v[f[1]][i]+ic.v[f[2]][i];}));});
    var faces=ic.v.map(function(vert,vi){
      var adj=[];ic.f.forEach(function(f,fi){if(f.indexOf(vi)>=0)adj.push(fi);});
      var ax=norm(vert),ref=Math.abs(ax[1])<0.9?[0,1,0]:[1,0,0];
      var u=norm(cross(ref,ax)),w=cross(ax,u);
      adj.sort(function(a,b){return Math.atan2(dot(v[a],w),dot(v[a],u))-Math.atan2(dot(v[b],w),dot(v[b],u));});
      return adj;});
    return{v:v,f:faces};}
  function geometria(lados){
    if(lados===4){var v=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(norm);
      return{v:v,f:[[0,1,2],[0,3,1],[0,2,3],[1,3,2]]};}
    if(lados===6){var c=[];for(var i=0;i<8;i++)c.push(norm([(i&1)?1:-1,(i&2)?1:-1,(i&4)?1:-1]));
      return{v:c,f:[[4,5,7,6],[1,0,2,3],[0,4,6,2],[3,7,5,1],[2,6,7,3],[0,1,5,4]]};}
    if(lados===8){var o=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      return{v:o,f:[[2,4,0],[2,1,4],[2,5,1],[2,0,5],[3,0,4],[3,4,1],[3,1,5],[3,5,0]]};}
    if(lados===10){var vs=[[0,1.25,0],[0,-1.25,0]],k;
      for(k=0;k<5;k++){var a=k/5*Math.PI*2;vs.push([Math.cos(a),0.32,Math.sin(a)]);}
      for(k=0;k<5;k++){var b=(k+0.5)/5*Math.PI*2;vs.push([Math.cos(b),-0.32,Math.sin(b)]);}
      vs=vs.map(norm);var fs=[];
      for(k=0;k<5;k++){var u0=2+k,u1=2+(k+1)%5,l0=7+k,l1=7+(k+4)%5;
        fs.push([0,u1,l0,u0]);fs.push([1,l1,u0,l0]);}
      return{v:vs,f:fs};}
    if(lados===12)return dodeca();
    return icosa(); /* 20 e fallback */
  }
  function rotulo(lados,valor,dezena){
    if(lados===100||dezena)return valor===0?'00':String(valor);
    if(lados===10)return valor===10?'0':String(valor);
    return String(valor);
  }
  /* atlas de faces: grade de células com número + sigilo */
  function atlas(lados,skin,dezena){
    var n=lados===100?10:lados,cols=Math.ceil(Math.sqrt(n)),rows=Math.ceil(n/cols),cel=256;
    var cv=document.createElement('canvas');cv.width=cols*cel;cv.height=rows*cel;
    var g=cv.getContext('2d');
    for(var i=0;i<n;i++){
      var x=(i%cols)*cel,y=Math.floor(i/cols)*cel,valor=dezena?i*10:(lados===10?(i===9?10:i+1):i+1);
      var grad=g.createRadialGradient(x+cel/2,y+cel*0.38,20,x+cel/2,y+cel/2,cel*0.75);
      grad.addColorStop(0,skin.fundo1);grad.addColorStop(1,skin.fundo2);
      g.fillStyle=grad;g.fillRect(x,y,cel,cel);
      g.strokeStyle=skin.borda;g.globalAlpha=.55;g.lineWidth=5;
      g.beginPath();g.arc(x+cel/2,y+cel/2,cel*0.36,0,Math.PI*2);g.stroke();
      g.globalAlpha=.35;g.lineWidth=3;
      g.beginPath();g.arc(x+cel/2,y+cel/2,cel*0.30,0,Math.PI*2);g.stroke();
      for(var r=0;r<12;r++){var a=r/12*Math.PI*2;
        g.beginPath();g.moveTo(x+cel/2+Math.cos(a)*cel*0.36,y+cel/2+Math.sin(a)*cel*0.36);
        g.lineTo(x+cel/2+Math.cos(a)*cel*0.40,y+cel/2+Math.sin(a)*cel*0.40);g.stroke();}
      g.globalAlpha=1;g.fillStyle=skin.texto;g.textAlign='center';g.textBaseline='middle';
      var txt=rotulo(lados,valor,dezena);
      g.font='900 '+(txt.length>1?104:128)+'px Georgia,serif';
      g.shadowColor='rgba(0,0,0,.8)';g.shadowBlur=10;g.shadowOffsetY=4;
      g.fillText(txt,x+cel/2,y+cel/2+4);g.shadowBlur=0;g.shadowOffsetY=0;
      if(txt==='6'||txt==='9'){g.fillRect(x+cel/2-34,y+cel/2+72,68,9);}
    }
    return{canvas:cv,cols:cols,rows:rows,n:n};
  }
  function malha(lados){
    var geo=geometria(lados===100?10:lados),pos=[],nor=[],uv=[],normais=[];
    var cols=Math.ceil(Math.sqrt(geo.f.length)),rows=Math.ceil(geo.f.length/cols);
    geo.f.forEach(function(face,fi){
      var pts=face.map(function(i){return geo.v[i];});
      var centro=[0,1,2].map(function(i){return pts.reduce(function(s,p){return s+p[i];},0)/pts.length;});
      var n=norm(centro);normais.push(n);
      var ref=Math.abs(n[1])<0.9?[0,1,0]:[1,0,0];
      var u=norm(cross(ref,n)),w=cross(n,u);
      var raio=Math.max.apply(null,pts.map(function(p){return Math.hypot(dot(p,u)-dot(centro,u),dot(p,w)-dot(centro,w));}))||1;
      var cx=(fi%cols)/cols,cy=Math.floor(fi/cols)/rows;
      function vert(p){
        pos.push(p[0],p[1],p[2]);nor.push(n[0],n[1],n[2]);
        uv.push(cx+((dot(p,u)-dot(centro,u))/raio*0.42+0.5)/cols,
                cy+(0.5-(dot(p,w)-dot(centro,w))/raio*0.42)/rows);
      }
      for(var t=1;t<pts.length-1;t++){vert(pts[0]);vert(pts[t]);vert(pts[t+1]);}
    });
    return{pos:new Float32Array(pos),nor:new Float32Array(nor),uv:new Float32Array(uv),normais:normais};
  }

  /* ---------- WebGL ---------- */
  var gl=null,prog=null,canvas=null,legendaEl=null,rodando=false,fila=Promise.resolve();
  function iniciarGL(){
    if(gl)return true;
    canvas=document.createElement('canvas');
    canvas.id='cris-dados3d-canvas';
    canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100dvh;z-index:99998;pointer-events:none;display:none';
    document.body.appendChild(canvas);
    legendaEl=document.createElement('div');
    legendaEl.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:13dvh;z-index:99999;display:none;background:rgba(21,18,15,.94);border:1px solid #453d31;color:#ece5d8;border-radius:3px;padding:.6rem 1.2rem;font-weight:800;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis;box-shadow:0 12px 40px rgba(0,0,0,.7);font-family:inherit';
    document.body.appendChild(legendaEl);
    gl=canvas.getContext('webgl',{alpha:true,antialias:true})||canvas.getContext('experimental-webgl');
    if(!gl)return false;
    var vs='attribute vec3 p;attribute vec3 n;attribute vec2 t;uniform mat4 m;uniform mat4 v;varying vec3 N;varying vec2 T;varying vec3 W;'+
      'void main(){vec4 wp=m*vec4(p,1.0);W=wp.xyz;N=normalize(mat3(m[0].xyz,m[1].xyz,m[2].xyz)*n);T=t;gl_Position=v*wp;}';
    var fs='precision mediump float;varying vec3 N;varying vec2 T;varying vec3 W;uniform sampler2D tex;uniform vec3 brilho;uniform float alfa;'+
      'void main(){vec3 L=normalize(vec3(-0.45,0.85,0.65));vec3 V=normalize(vec3(0.0,3.2,9.0)-W);'+
      'float dif=max(dot(normalize(N),L),0.0);float esp=pow(max(dot(reflect(-L,normalize(N)),V),0.0),42.0);'+
      'vec4 c=texture2D(tex,T);vec3 cor=c.rgb*(0.55+0.72*dif)+esp*0.25+brilho*0.10;gl_FragColor=vec4(cor,alfa);}';
    function sh(tipo,src){var s=gl.createShader(tipo);gl.shaderSource(s,src);gl.compileShader(s);return s;}
    prog=gl.createProgram();
    gl.attachShader(prog,sh(gl.VERTEX_SHADER,vs));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,fs));
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){gl=null;return false;}
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }
  function buffer(dados){var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,dados,gl.STATIC_DRAW);return b;}
  function textura(cv){var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR); /* atlas NPOT: sem mipmap no WebGL1 */
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cv);
    return t;}
  function persp(fov,asp,perto,longe){var f=1/Math.tan(fov/2),nf=1/(perto-longe);
    return[f/asp,0,0,0,0,f,0,0,0,0,(longe+perto)*nf,-1,0,0,2*longe*perto*nf,0];}
  function olhar(olho,alvo){var z=norm([olho[0]-alvo[0],olho[1]-alvo[1],olho[2]-alvo[2]]);
    var x=norm(cross([0,1,0],z)),y=cross(z,x);
    return[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,olho),-dot(y,olho),-dot(z,olho),1];}
  function mulMat(a,b){var r=new Array(16);for(var c=0;c<4;c++)for(var l=0;l<4;l++){
    r[c*4+l]=a[l]*b[c*4]+a[4+l]*b[c*4+1]+a[8+l]*b[c*4+2]+a[12+l]*b[c*4+3];}return r;}

  function hexRgb(hex){var m=/^#([0-9a-f]{6})$/i.exec(hex||'');if(!m)return[0.69,0.54,0.31];
    return[parseInt(m[1].slice(0,2),16)/255,parseInt(m[1].slice(2,4),16)/255,parseInt(m[1].slice(4,6),16)/255];}

  /* dados: [{lados,valor}] — d100 vira dezena+unidade */
  function expandir(dados){
    var saida=[];
    dados.slice(0,10).forEach(function(d){
      if(d.lados===100){var v=d.valor===100?0:d.valor;
        saida.push({lados:100,valor:Math.floor(v/10)*10,dezena:true});
        saida.push({lados:10,valor:v%10===0?10:v%10});}
      else saida.push({lados:[4,6,8,10,12,20].indexOf(d.lados)>=0?d.lados:20,valor:d.valor});
    });
    return saida;
  }
  function faceDoValor(lados,valor,dezena){
    if(dezena)return Math.floor(valor/10)%10;
    if(lados===10)return valor===10?9:valor-1;
    return Math.min(lados,Math.max(1,valor))-1;
  }

  function rolar(opcoes){
    var p=fila.then(function(){return rolarUma(opcoes);},function(){return rolarUma(opcoes);});
    fila=p.catch(function(){}); return p;
  }
  function rolarUma(opcoes){
    opcoes=opcoes||{};
    var skin=SKINS[opcoes.skin]||SKINS.cris;
    var lista=expandir(opcoes.dados&&opcoes.dados.length?opcoes.dados:[{lados:20,valor:20}]);
    if(!iniciarGL())return Promise.resolve(false);
    rodando=true;
    var dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.floor(innerWidth*dpr);canvas.height=Math.floor(innerHeight*dpr);
    canvas.style.display='block';
    legendaEl.textContent=opcoes.legenda||'';
    legendaEl.style.display=opcoes.legenda?'block':'none';
    legendaEl.style.borderColor=skin.borda;legendaEl.style.opacity='1';
    try{var audio=new Audio('/assets/dice-roll-8rICIfwE.mp3');audio.volume=.65;audio.play().catch(function(){});}catch(e){}
    var mobile=innerWidth<700;
    var raio=(lista.length>4?(mobile?0.5:0.72):(mobile?0.62:1.0))*(innerWidth<innerHeight?0.9:1);
    var cima=norm([0,1,0.42]);
    var pecas=lista.map(function(d,i){
      var m=malha(d.lados),at=atlas(d.lados,skin,d.dezena);
      var face=faceDoValor(d.lados,d.valor,d.dezena);
      var alvo=qMul(qAxis(cima,Math.random()*Math.PI*2),qFromTo(m.normais[face],cima));
      var espaco=Math.min(2.4,7/Math.max(1,lista.length));
      var xFinal=(i-(lista.length-1)/2)*espaco;
      return{d:d,m:m,tex:textura(at.canvas),
        bp:buffer(m.pos),bn:buffer(m.nor),bt:buffer(m.uv),qtd:m.pos.length/3,
        pos:[xFinal+(Math.random()-0.5)*2,5.6+Math.random()*1.6,(Math.random()-0.5)*1.6],
        vel:[(xFinal)*0.35+(Math.random()-0.5)*1.4,-1.5,0.4],
        q:qNorm([Math.random()-0.5,Math.random()-0.5,Math.random()-0.5,Math.random()]),
        eixo:norm([Math.random()-0.5,Math.random()-0.5,Math.random()-0.5]),
        giro:9+Math.random()*7,alvo:alvo,xFinal:xFinal,quiques:0};
    });
    var ultimo=performance.now(),tempo=0;
    var vista=mulMat(persp(0.72,innerWidth/innerHeight,0.1,60),olhar([0,4.6,10.5],[0,0.6,0]));
    return new Promise(function(resolve){
      function quadro(){var agora=performance.now();
        var dt=Math.min(0.1,Math.max(0.001,(agora-ultimo)/1000));ultimo=agora;
        tempo+=dt; var t=tempo; /* tempo ativo: trava/aba oculta não pula a animação */
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.useProgram(prog);
        gl.uniformMatrix4fv(gl.getUniformLocation(prog,'v'),false,vista);
        var alfa=t>3.35?Math.max(0,1-(t-3.35)/0.55):1; legendaEl.style.opacity=String(alfa);
        gl.uniform1f(gl.getUniformLocation(prog,'alfa'),alfa);
        var br=hexRgb(skin.cor);gl.uniform3f(gl.getUniformLocation(prog,'brilho'),br[0],br[1],br[2]);
        pecas.forEach(function(p){
          if(t<1.25){
            p.vel[1]-=21*dt;
            p.pos=[p.pos[0]+p.vel[0]*dt,p.pos[1]+p.vel[1]*dt,p.pos[2]+p.vel[2]*dt];
            var chao=raio*0.8;
            if(p.pos[1]<chao&&p.vel[1]<0){p.pos[1]=chao;p.vel[1]*=-0.46;p.vel[0]*=0.72;p.vel[2]*=0.72;p.giro*=0.62;p.quiques++;}
            p.q=qNorm(qMul(qAxis(p.eixo,p.giro*dt),p.q));
          }else{
            var k=Math.min(1,(t-1.25)/0.55),suave=1-Math.pow(1-k,3);
            p.q=qSlerp(p.q,p.alvo,Math.min(1,suave*0.35+dt*7));
            p.pos[0]+=(p.xFinal-p.pos[0])*dt*6;
            p.pos[2]+=(0-p.pos[2])*dt*6;
            p.pos[1]+=(raio*0.8-p.pos[1])*dt*8;
          }
          var modelo=qMat(p.q);
          modelo[0]*=raio;modelo[1]*=raio;modelo[2]*=raio;
          modelo[4]*=raio;modelo[5]*=raio;modelo[6]*=raio;
          modelo[8]*=raio;modelo[9]*=raio;modelo[10]*=raio;
          modelo[12]=p.pos[0];modelo[13]=p.pos[1];modelo[14]=p.pos[2];
          gl.uniformMatrix4fv(gl.getUniformLocation(prog,'m'),false,modelo);
          gl.bindTexture(gl.TEXTURE_2D,p.tex);
          gl.uniform1i(gl.getUniformLocation(prog,'tex'),0);
          [['p',p.bp,3],['n',p.bn,3],['t',p.bt,2]].forEach(function(a){
            var loc=gl.getAttribLocation(prog,a[0]);
            gl.bindBuffer(gl.ARRAY_BUFFER,a[1]);
            gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,a[2],gl.FLOAT,false,0,0);
          });
          gl.drawArrays(gl.TRIANGLES,0,p.qtd);
        });
        if(t<3.95){requestAnimationFrame(quadro);}
        else{
          canvas.style.display='none';legendaEl.style.display='none';rodando=false;
          pecas.forEach(function(p){gl.deleteTexture(p.tex);gl.deleteBuffer(p.bp);gl.deleteBuffer(p.bn);gl.deleteBuffer(p.bt);});
          resolve(true);
        }
      }
      requestAnimationFrame(quadro);
    });
  }

  window.CrisDados3D={rolar:rolar,SKINS:SKINS,
    disponivel:function(){return iniciarGL();}};
})();
