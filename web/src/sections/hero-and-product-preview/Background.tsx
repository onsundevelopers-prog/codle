import { useEffect, useRef } from "react";

// A folded light field, rendered continuously and quantized to a fine ordered grid.
// The field pauses when it leaves the viewport so the rest of the page stays fast.
const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAG = `precision highp float;
uniform vec2 size;uniform float time;
vec3 light(vec2 pixel){
 vec2 p=(pixel-size*.5)/size.y;
 float t=time*.185+9.5168;
 float breath=.5+.25*(sin(time*.165+1.)-sin(time*.2475));
 vec2 v=(p-vec2(-.44,-.9))*(.8-breath*.09);
 float angle=1.292446;
 v=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v;
 mat2 fold=mat2(cos(2.1116742),sin(2.1116742),-.9693301,cos(2.1116742));
 vec3 total=vec3(0.);
 for(int j=0;j<80;j++){
 float i=float(j)+1.;
 v.x-=sin(v.y*.398990+t+i*.007)*.1570156;
 v.y-=sin(v.x*2.9631626-t+i*.02)*.02137374;
 v=fold*v*.9537881;
 vec2 q=(v-vec2(.3300638+breath*.1,.00528014))*vec2(2.0441445,.1460943);
 float g=.00125/(dot(q,q)+.0062)*(.22+breath*.34)*exp2(-length(v)*.3);
 float shade=sin(i*.1421904+t*1.2+length(v)*2.164926)*.5+.5;
 float hue=6.2831853*(.42+.012*shade),L=.6+.313817*shade,C=.17*(.75+.35*shade);
 float aa=C*cos(hue),bb=C*sin(hue);
 vec3 lms=vec3(L+.3963378*aa+.2158038*bb,L-.1055613*aa-.0638542*bb,L-.0894842*aa-1.2914855*bb);
 lms=lms*lms*lms;
 vec3 tint=vec3(dot(lms,vec3(4.0767417,-3.3077116,.2309699)),dot(lms,vec3(-1.268438,2.6097574,-.3413194)),dot(lms,vec3(-.0041961,-.7034186,1.7076147)));
 total+=g*clamp(tint,0.,1.);
 }
 total=(total*(2.51*total+.03))/(total*(2.43*total+.59)+.14);
 total=pow(clamp(total,0.,1.),vec3(.85,.92,.98));
 return total;
}
void main(){vec2 px=gl_FragCoord.xy;vec3 l=light(px);
 float gx=mod(floor(px.x/2.),4.),gy=mod(floor(px.y/2.),4.);
 float b=0.; if(gy<1.){if(gx<1.)b=.94118;else if(gx<2.)b=.47059;else if(gx<3.)b=.82353;else b=.35294;}else if(gy<2.){if(gx<1.)b=.29412;else if(gx<2.)b=.70588;else if(gx<3.)b=.11765;else b=.58824;}else if(gy<3.){if(gx<1.)b=.76471;else if(gx<2.)b=.23529;else if(gx<3.)b=.88235;else b=.41176;}else{if(gx<1.)b=.05882;else if(gx<2.)b=.52941;else if(gx<3.)b=.17647;else b=.64706;}
 float lev=dot(l,vec3(.2126,.7152,.0722));float quant=pow(floor(pow(max(lev,0.),.8)*8.+b)/8.,1.25);
 vec3 d=l*quant/max(lev,.0001);l=mix(l,d,smoothstep(.03,.14,lev)*.32);
 vec3 bg=vec3(.018,.038,.032);
 gl_FragColor=vec4(bg+l*(1.-bg),1.);
}`;

export default function Background() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram();
    const vert = compile(gl.VERTEX_SHADER, VERT);
    const frag = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!program || !vert || !frag) return;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);

    const resolution = gl.getUniformLocation(program, "size");
    const timer = gl.getUniformLocation(program, "time");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let raf = 0;
    let last = 0;
    let visible = true;

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (!width || !height) return;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      gl.uniform2f(resolution, width, height);
      gl.uniform1f(timer, reduced ? 1 : (now - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      if (now - last >= 32) {
        last = now;
        draw(now);
      }
      raf = requestAnimationFrame(frame);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !raf && !reduced) {
          last = 0;
          raf = requestAnimationFrame(frame);
        }
        if (!visible && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(canvas);

    const resize = new ResizeObserver(() => {
      if (!raf) draw(performance.now());
    });
    resize.observe(canvas);

    if (reduced) draw(start);
    else raf = requestAnimationFrame(frame);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      resize.disconnect();
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
    };
  }, []);

  return <canvas ref={ref} className="hero-field" aria-hidden="true" />;
}
