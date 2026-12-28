// Natural light in photograph coordinates. The original sample never moves.
// Moving water normals, light through a volume and drifting air are computed
// independently of the image, so a shoreline, tree or whale stays in focus.
function landscapeLight(){
  const id=Object.fromEntries(views.map((v,i)=>[v.effect,i]))
  return `
  float field(vec2 p){
    vec2 grid=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(grid),hash(grid+vec2(1.,0.)),f.x),
               mix(hash(grid+vec2(0.,1.)),hash(grid+vec2(1.)),f.x),f.y);
  }
  float bell(float x){return exp(-x*x);}
  float windCloud(vec2 p,float s){
    float a=field(p-vec2(s,.1*s));
    return .63*a+.37*field(p*2.63+vec2(-s*1.76,a));
  }
  // Cross waves approach the viewer in perspective. A broken specular
  // reflection catches narrow crests, especially in sunlit water.
  vec3 ripples(vec3 c,vec2 p,float shore,float time,float power,vec3 light){
    float h=p.y-shore;
    if(h<=0.||power<=0.)return c;
    float depth=1./(.19+h);
    vec2 q=vec2((p.x-.58)*depth*9.,-depth*28.);
    float swell=field(q*.67-vec2(-time*.07,time*.30));
    float chop=field(q*vec2(3.4,4.7)-vec2(time*.34,time*.67));
    float a=q.y*3.+q.x*1.37-time*1.35+swell*5.;
    float b=q.y*5.71-q.x*2.1-time*2.1+chop*3.;
    // Resolve the finer waves only when they are large enough on screen.
    float sampling=28.*depth*depth/max(1.,size.y);
    float normal=.54*sin(a)+.29*sin(b)*(1.-smoothstep(.28,.66,sampling))
                 +.17*sin(1.62*b+a*.13+time)*(1.-smoothstep(.16,.44,sampling));
    float glint=smoothstep(.42,.98,normal)*(.18+.82*chop);
    float flicker=normal*.13+(swell-.5)*.17;
    float mask=power*smoothstep(.0,.048,h)*(1.-smoothstep(.66,1.4,sampling));
    return c+mask*(c*flicker+light*(glint*.25+.049*normal));
  }
  // The projected motion of sunlight changes across the ocean floor.
  float caustic(vec2 p,float t){
    vec2 u=p+vec2(.36*sin(p.y*1.6+t*.48),.57*cos(p.x*1.27-t*.31));
    float a=sin(u.x+sin(u.y-t*.5)+t*.14);
    float b=cos(u.y+cos(u.x+t*.33)-t*.41);
    return pow(max(0.,1.-abs(a*.64+b*.57)),7.);
  }
  vec3 living(vec3 c,vec2 p,int scene,float amount,float seconds){
    if(amount<=0.)return c;
    float s=seconds;
    float x=p.x,y=p.y;
    float luma=dot(c,vec3(.25,.62,.13));
    vec3 sun=vec3(1.,.76,.44),haze=vec3(.65,.78,.88);
    vec3 lit=c;
    if(scene==${id.rain}){
      // Lantern reflections shimmer only where the roadway is already wet.
      if(y>.69&&c.r>c.b)lit+=sun*.065*(field(vec2(x*82.,y*360.-s*1.8))-.5)*smoothstep(.0,.18,c.r-c.b);
    }else if(scene==${id.mist}){
      float valley=bell((x-.586)*4.8)*bell((y-.38)*3.7);
      float veil=windCloud(p*vec2(6.,13.),s*.18);
      float mist=smoothstep(.29,.84,veil)*valley;
      float woods=(1.-smoothstep(.0,.10,c.r-c.g))*smoothstep(.02,.22,c.g);
      lit=mix(lit,vec3(.81,.87,.82),mist*(.09+.33*woods));
      float gap=field(vec2(x-y*.24-s*.022,y*.20)*36.);
      lit+=sun*woods*bell((x-.68)*5.)*gap*gap*.10;
    }else if(scene==${id.surf}){
      float sea=smoothstep(.485,.54,y)*(1.-smoothstep(.44+.52*x,.49+.52*x,y));
      float headland=smoothstep(.49,.67,x)*(1.-smoothstep(.53+.17*(x-.46),.57+.17*(x-.46),y));
      sea*=1.-headland;
      sea*=smoothstep(.055,.22,c.b);
      vec3 shine=mix(haze,sun,bell((x-.32)*7.));
      lit=ripples(lit,p,.464,s*1.36,sea*1.22,shine);
      if(y<.445)lit+=haze*.113*(windCloud(p*vec2(7.,14.),s*.095)-.5)*(1.-smoothstep(.22,.445,y));
      // The light turns out to sea. Falloff in the air keeps the beam faint.
      float phi=sin(s*.88);
      vec2 d=(p-vec2(.69,.4))*vec2(1.778,1.);
      float beam=bell((d.y-.082*d.x*phi)/(.005+.062*abs(d.x)));
      float sweep=beam*bell(d.x*3.)*smoothstep(.0,.12,-d.x)*smoothstep(.1,.95,cos(s*.88));
      lit+=sun*(.23*sweep+.38*bell(length(d)*20.)*pow(max(0.,cos(s*.88)),10.));
    }else if(scene==${id.grass}){
      // A wave of leaning blades tips their light faces towards the sun.
      float grass=smoothstep(.448,.57,y)*smoothstep(-.013,.05,c.g-c.b);
      grass*=1.-smoothstep(-.015,.056,c.b-c.g);
      float gust=windCloud(vec2(x*5.8+y*3.7,25.*y+sin(8.*x-s)*.76),s*.61);
      float stems=field(vec2(58.*x,164.*y+gust*2.)-vec2(2.2*s,0.));
      float horses=smoothstep(.515,.53,y)*(1.-smoothstep(.648,.69,y))*smoothstep(.55,.60,x);
      grass*=1.-horses*smoothstep(.0,.038,c.r-c.g);
      lit+=grass*sun*(.075*(stems-.54)+.30*(gust-.48))*(.35+c.g);
      float cloud=windCloud(vec2(x*7.,y*14.),s*.082);
      lit+=sun*(cloud-.49)*.14*bell((x-.75)*3.4)*bell((y-.4)*5.);
    }else if(scene==${id.lake}){
      float margin=.493+.035*smoothstep(.34,.72,x);
      lit=ripples(lit,p,margin,s,.98,mix(haze,sun,smoothstep(.3,.8,x)));
      float wisp=windCloud(vec2(x*5.,y*52.),s*.15)*bell((y-.497)*19.);
      lit=mix(lit,haze,wisp*.30*(1.-.65*smoothstep(.4,.72,x)));
    }else if(scene==${id.snow}){
      float z=.265-y;
      if(z>0.&&x>.72){
        float smoke=x-.829-.045*z-.58*z*z-.061*z*sin(5.*s*.24+z*26.);
        float plume=windCloud(vec2(smoke*78.,z*25.-s*1.13),s*.17);
        float opacity=bell(smoke/(.0035+.15*z))*smoothstep(.0,.025,z)*(1.-smoothstep(.12,.27,z));
        lit=mix(lit,haze,opacity*(.07+.46*plume));
      }
      float lamp=bell(length((p-vec2(.716,.612))*vec2(1.78,1.))*7.);
      lit+=sun*(.055*sin(s*2.53)+.047*sin(s*4.3))*lamp;
    }else if(scene==${id.stars}){
      float margin=.86-.235*x;
      float lake=(1.-smoothstep(margin-.03,margin,y))*(1.-smoothstep(.602,.67,x));
      lit=ripples(lit,p,.66,s,.58*lake,haze);
      vec2 flame=(p-vec2(.585,.795))*vec2(1.778,1.);
      float fire=field(vec2(flame.x*115.-s*.68,flame.y*89.+s*5.));
      float hot=bell(flame.x*41.)*bell((flame.y+.025)*31.);
      lit+=sun*hot*(.55*fire-.11);
      if(x>.65&&y>.59)lit+=sun*.037*sin(s*3.6)*smoothstep(.14,.55,c.r-c.b);
    }else if(scene==${id.aurora}){
      // Folded columns of auroral light share one phase with the reflection.
      // Green from the scene is the matte. Snow, black sky and rocks stay still.
      float reflection=smoothstep(.56,.61,y);
      float height=mix(y,(1.14-y)*.86,reflection);
      float fold=x+.045*sin(s*.51+5.*x+height*3.)+.014*sin(x*21.-s*.69+height*4.);
      float flow=field(vec2(11.*fold-s*.48,height*1.9));
      float bands=field(vec2(72.*fold-s*.77,1.6*height+.23*s));
      float strands=field(vec2(287.*fold-s*1.33,height*2.6));
      float glow=.60*flow+.26*bands+.14*strands;
      float green=smoothstep(.028,.22,c.g-c.r)*smoothstep(-.11,.054,c.g-c.b);
      green*=1.-smoothstep(.35,.425,y)+.82*smoothstep(.64,.785,y);
      float energy=(glow-.49)*1.44+.22*sin(16.*fold-s*1.08+height*6.);
      // The aurora emits light. A dim fold can lose its own green glow,
      // but it cannot remove the ambient blue of the night sky behind it.
      vec3 glowColor=vec3(.22,.82,.54);
      vec3 emitted=max(c-vec3(.018,.074,.14),vec3(0.));
      lit+=green*(glowColor*max(0.,energy)*.88+emitted*min(0.,energy)*.88
                  +vec3(.043,.028,.092)*bands);
      lit=ripples(lit,p,.592,s*.77,.75,vec3(.48,.9,.91));
    }else if(scene==${id.sand}){
      // Thin sheets of windblown sand peel off the illuminated ridges.
      float ridge=.471+.255*(x-.74)*(x-.74);
      float nearRidge=.346+.78*x-.123*x*x;
      float a=windCloud(vec2(7.*x,(y-ridge)*69.),s*.72);
      float b=windCloud(vec2(19.*x,(y-nearRidge)*97.),s*1.26);
      float distant=bell((y-ridge+.016)*32.)*smoothstep(.28,.74,a);
      float close=bell((y-nearRidge+.015)*48.)*smoothstep(.29,.8,b);
      float sunlit=smoothstep(.23,.61,c.r);
      float eddy=field(vec2(22.*x-1.72*s,42.*(y-nearRidge)+.56*b));
      float gust=bell((y-nearRidge+.029+.022*eddy)*27.)*smoothstep(.23,.78,b*.53+eddy*.47);
      lit+=sun*(distant*.197+close*.215+gust*.22)*sunlit;
      lit+=sun*sunlit*.068*(field(p*vec2(16.,93.)-vec2(s*1.16,0.))-.5)*smoothstep(.28,.71,y);
    }else if(scene==${id.fireflies}){
      float channel=smoothstep(.551,.7,x)*(1.-smoothstep(.718,.801,y));
      lit=ripples(lit,p,.546,s*.94,channel,sun);
      float veil=windCloud(vec2(x*7.,y*20.),s*.109);
      float ray=bell((x+.35*y-.89)*14.)*bell((y-.38)*4.7);
      lit+=sun*(veil*.17+.028)*ray;
      float leaves=smoothstep(.02,.115,c.g-c.b)*(1.-smoothstep(.60,.65,x));
      lit+=sun*.067*leaves*(windCloud(p*vec2(17.,25.),s*.3)-.5);
    }else if(scene==${id.ocean}){
      // Rays diverge from the sun. Suspended particles are a separate layer
      // in front. Refracted caustics can fall on the whales but not open water.
      float k=(x-.96)/(y+.19);
      float pool=field(vec2(k*6.-s*.26,s*.31));
      float shafts=field(vec2(k*23.+pool*2.,s*.27+y*.74));
      float beam=pow(.44*pool+.56*shafts,2.5);
      float light=bell((x-.82+y*.40)*2.35)*exp(-1.65*y);
      float caustics=caustic(p*vec2(82.,44.),s);
      float whale=smoothstep(.042,.29,c.r)*smoothstep(.2,.31,y);
      float surface=(1.-smoothstep(.024,.162,y))*smoothstep(.11,.49,luma);
      lit+=vec3(.54,.92,1.)*((beam-.11)*.74*light+(caustics-.22)*(.25*whale+.50*surface));
    }
    return clamp(mix(c,lit,amount),0.,1.);
  }`
}
