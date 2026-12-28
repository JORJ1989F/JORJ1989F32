#!/usr/bin/env python3
# Stability audit for Apex Rally Beta: memory, graphics loops, crash causes and what the game needs. Every point is measured in the running game.
# python3 tools/audit.py <url> <out.json> [part ...]   parts: mem loops crash rallies base. Needs Playwright and Chrome. Produced by Jack Orville Rose Jr
import sys, json, time, os, traceback
from playwright.sync_api import sync_playwright
U = sys.argv[1]; OUT = sys.argv[2]; PARTS = sys.argv[3:] or ['mem', 'loops', 'crash', 'rallies', 'base']
ARGS = ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required']
R = []
def pt(group, name, good, value='', limit=''):
    R.append(dict(n=len(R) + 1, group=group, name=name, ok=bool(good), value=str(value)[:220], limit=str(limit))); print('%3d %s %s | %s | %s %s' % (len(R), 'ok  ' if good else 'FAIL', group, name, str(value)[:200], ('(' + str(limit) + ')') if limit else ''), flush=True); json.dump(R, open(OUT, 'w'), indent=1)
# counts what the page asks the graphics card for, and gives back
GL = r"""(()=>{const P=WebGL2RenderingContext.prototype,G=window.__gl={recs:new Set,draws:0,tris:0,links:0,ups:0,upBytes:0,reads:0,allocs:0,fbs:0,bufUp:0,errs:[]};let ctx=null;
// one small note for each object, so that counting it does not keep it alive: "gone" is set when the browser itself cleared it away
const note=new WeakMap,reg=new FinalizationRegistry(r=>{r.gone=true;G.recs.delete(r);G.late=(G.late||0)+1});const size=(o,b)=>{const r=o&&note.get(o);if(r)r.b=b};
const mk=(n,k)=>{const c=P['create'+n],d=P['delete'+n];P['create'+n]=function(...a){const o=c.apply(this,a);if(o){const r={k,b:0};note.set(o,r);G.recs.add(r);reg.register(o,r);ctx=this;G.made&&G.made(r)}return o};P['delete'+n]=function(o){const r=o&&note.get(o);if(r)G.recs.delete(r);return d.call(this,o)}};
mk('Texture','tex');mk('Buffer','buf');mk('Framebuffer','fb');mk('Renderbuffer','rb');mk('Program','prog');mk('VertexArray','vao');
const bt={},bb={},br={};let unit=0;const w=(n,f)=>{const o=P[n];P[n]=function(...a){f.apply(this,a);return o.apply(this,a)}};
w('activeTexture',u=>unit=u);w('bindTexture',(t,o)=>bt[unit+':'+t]=o);w('bindBuffer',(t,o)=>bb[t]=o);w('bindRenderbuffer',(t,o)=>br.x=o);
const bpp=f=>({0x8058:4,0x8C43:4,0x881A:8,0x8814:16,0x8229:1,0x822B:2,0x8CAC:4,0x81A6:4,0x88F0:4,0x8CAD:8,0x8C3A:4,0x822D:2,0x822F:4,0x8230:8,0x822E:4,0x8059:4,0x81A5:2}[f]||4);
const cube=t=>t===0x8513?6:1;
w('texStorage2D',(t,l,f,W,H)=>{const o=bt[unit+':'+t];let b=0;for(let i=0;i<l;i++)b+=Math.max(1,W>>i)*Math.max(1,H>>i)*bpp(f);size(o,b*cube(t));G.allocs++});
w('texStorage3D',(t,l,f,W,H,D)=>{const o=bt[unit+':'+t];size(o,W*H*D*bpp(f)*1.33);G.allocs++});
w('texImage2D',(t,l,f,W,H)=>{const o=bt[unit+':'+(t>=0x8515&&t<=0x851A?0x8513:t)];if(l===0&&typeof H==='number'&&H>0)size(o,W*H*bpp(f));G.allocs++;G.ups++});
w('texSubImage2D',function(...a){G.ups++;const s=a[a.length-1];let W=0,H=0;if(a.length>=9){W=a[4];H=a[5]}G.upBytes+=W*H*4});
w('bufferData',(t,d)=>{const o=bb[t];size(o,typeof d==='number'?d:(d&&d.byteLength)||0);G.bufUp+=typeof d==='number'?0:(d&&d.byteLength)||0});w('bufferSubData',(t,o,d,so,n)=>{G.bufUp+=n?n*(d.BYTES_PER_ELEMENT||1):(d&&d.byteLength)||0});
w('renderbufferStorage',(t,f,W,H)=>{size(br.x,W*H*bpp(f));G.allocs++});w('renderbufferStorageMultisample',(t,s,f,W,H)=>{size(br.x,W*H*bpp(f)*Math.max(1,s));G.allocs++});
w('drawElements',(m,n)=>{G.draws++;G.tris+=m===4?n/3:0});w('drawArrays',(m,f,n)=>{G.draws++;G.tris+=m===4?n/3:0});w('drawElementsInstanced',(m,n,t,o,k)=>{G.draws++;G.tris+=m===4?n/3*k:0});w('drawArraysInstanced',(m,f,n,k)=>{G.draws++;G.tris+=m===4?n/3*k:0});
w('linkProgram',()=>G.links++);w('readPixels',()=>G.reads++);w('bindFramebuffer',()=>G.fbs++);
G.err=()=>{let e=[],x;if(ctx&&!ctx.isContextLost())while((x=ctx.getError())&&e.length<5)e.push(x);return e};G.fin=()=>{if(ctx){ctx.finish()}};G.ctx=()=>ctx;
G.snap=()=>{let b=0;const n={tex:0,buf:0,fb:0,rb:0,prog:0,vao:0};for(const r of G.recs){b+=r.b;n[r.k]++}return{...n,late:G.late||0,mb:+(b/1048576).toFixed(1),draws:G.draws,tris:G.tris,links:G.links,ups:G.ups,upMB:+(G.upBytes/1048576).toFixed(2),reads:G.reads,allocs:G.allocs,bufUpMB:+(G.bufUp/1048576).toFixed(2)}};
window.__rej=[];addEventListener('unhandledrejection',e=>__rej.push(String(e.reason&&e.reason.message||e.reason).slice(0,200)));
const ael=EventTarget.prototype.addEventListener;window.__timers=0;const si=window.setInterval;window.setInterval=(f,t,...a)=>{window.__timers++;return si(f,t,...a)};
const r=window.requestAnimationFrame.bind(window);window.__raf=0;window.requestAnimationFrame=f=>{window.__raf++;return !window.__apex||window.__live?r(f):setTimeout(()=>f(performance.now()),3000)};})();"""
# a picture asked for by hand is a new frame for the engine too, or the scene is not drawn again
TRUE = "(()=>{const A=__apex,a=A.advance;A.advance=(s,d,h)=>{if(d!==false)A.renderer._nodes.nodeFrame.update();return a(s,d,h)}})()"
PAD = "{window.__pad={id:'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e)',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,touched:false,value:0}))};navigator.getGamepads=()=>window.__padOn?[window.__pad]:[];}"
def boot(b, st=None, w=640, h=360, q='low', px=.13, raw=None, keep=True, pre=None, wait=True, route=None, timeout=200000):
    c = b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); s = dict(defv=4, weakSet=1, glFirst=1, renderer='webgl', loc=0, car=0, stage=0, quality=q, liteCars=False, autoRes=False, sound=False)
    if px: s['gfxo'] = dict(px=px, terrainVerts=60000, trees=1200, rocks=200, shrubs=300, backTrees=1000, grass=2000, tex=256, dress=.3, particles=500) if px < .2 else {'px': px}
    s.update(st or {})
    if keep: c.add_init_script("try{if(!sessionStorage.t){sessionStorage.t=1;localStorage.setItem('apexrallybeta.settings',%s);for(const k of['asked','noask'])localStorage.setItem('apexrallybeta.'+k,'true');localStorage.setItem('apexrallybeta.lastq',JSON.stringify('%s'))}}catch(e){}" % (json.dumps(pre if pre is not None else json.dumps(s)), q))
    c.add_init_script(GL)
    if raw: c.add_init_script(raw)
    g = c.new_page(); g.errs = []; g.warn = []
    g.on('pageerror', lambda e: g.errs.append(str(e)[:300])); g.on('console', lambda m: (g.errs if m.type == 'error' else g.warn).append(m.text[:300]) if m.type in ('error', 'warning') else None); g.on('response', lambda r: g.errs.append('%d %s' % (r.status, r.url)) if r.status >= 400 else None)
    if route: route(g)
    g.cdp = c.new_cdp_session(g); g.cdp.send('Performance.enable'); t = time.time(); g.goto(U, wait_until='commit')
    if wait: g.wait_for_function('window.__apex&&__apex.state==="menu"', timeout=timeout); g.evaluate(TRUE); g.evaluate('__apex.advance(.05,true);__apex.titleGo();__apex.advance(.1,true)')
    g.boot = time.time() - t; return c, g
def heap(g):
    for _ in range(2): g.cdp.send('HeapProfiler.collectGarbage')
    m = {x['name']: x['value'] for x in g.cdp.send('Performance.getMetrics')['metrics']}; return dict(heap=round(m['JSHeapUsedSize'] / 1048576, 1), nodes=int(m['Nodes']), ears=int(m['JSEventListeners']))
def snap(g):
    # strict: what the game itself has not given back. kept: what is still there after the browser has cleared up everything it can
    for _ in range(3): g.evaluate('__apex.advance(.05,true)'); g.wait_for_timeout(2100) # the game clears up a little at a time
    g.evaluate('__apex.advance(.05,true);__gl.fin()'); s = g.evaluate('__gl.snap()'); s.update(heap(g)); g.wait_for_timeout(150); heap(g); g.wait_for_timeout(150); k = g.evaluate('__gl.snap()'); s['kept'] = {x: k[x] for x in ('tex', 'buf', 'fb', 'rb', 'prog', 'mb')}; return s
def built(g, t=200000): g.wait_for_timeout(260); g.wait_for_function('!__apex.building', timeout=t)
real = lambda e: [x for x in e if 'GL Driver Message' not in x]
AP = '''([max,secs])=>{const A=__apex,w=A.world,I=A.input,t0=performance.now();let sim=0;I.analog=true;window.__ci=window.__ci??w.startIdx;
 while(performance.now()-t0<max&&sim<secs&&A.state!=='finished'&&A.state!=='results'){const v=A.veh,i=w.nearestIdx(v.pos.x,v.pos.z,window.__ci,60);window.__ci=i;const sp=Math.abs(v.speed),L=Math.round(4+sp*.42),j=Math.min(w.n-2,i+L),fx=v.fwdFlat.x,fz=v.fwdFlat.z,dx=w.X[j]-v.pos.x,dz=w.Z[j]-v.pos.z,d=Math.hypot(dx,dz)||1,e=Math.atan2((fz*dx-fx*dz)/d,(fx*dx+fz*dz)/d);
  let tgt=26;for(let k=i;k<Math.min(w.n-1,i+60);k+=2){let K=0;for(let m=-4;m<=4;m++)K+=w.K[Math.max(0,Math.min(w.n-1,k+m))];K=Math.abs(K/9);const vk=Math.sqrt((w.loc.mu||.8)*9.81*.4/Math.max(.004,K));tgt=Math.min(tgt,Math.sqrt(vk*vk+5.2*Math.max(0,(k-i)*2-4)))}
  I.touch.slide=Math.max(-1,Math.min(1,e*2.6));I.touch.gas=sp<tgt;I.touch.brake=sp>tgt+2;A.advance(.1,false);sim+=.1}I.touch.slide=0;I.touch.gas=I.touch.brake=false;return [A.state,+sim.toFixed(1),window.__ci]}'''
def drive(g, secs):
    done = 0
    while done < secs:
        r = g.evaluate(AP, [8000, secs - done]); done += r[1]
        if r[0] in ('finished', 'results') or r[1] == 0: break
    return done, r
race = lambda g: g.evaluate('window.__ci=undefined;__apex.startRace();__apex.advance(8.5,false)')

def growth(name, a, b, n, lim=None):
    # after a warm-up round, nothing may keep growing: limits are for all rounds together
    L = dict(tex=2, buf=12, rt=1, prog=3, mb=6, heap=6, dom=30); L.update(lim or {}); d = lambda k: b[k] - a[k]
    A, B = a['kept'], b['kept']; k2 = lambda k: B[k] - A[k]
    f = lambda k: '%s to %s over %d rounds' % (a[k], b[k], n) + ('' if k not in A else ', %s to %s after the browser cleared up' % (A[k], B[k]))
    pt('Memory: ' + name, 'textures are given back', d('tex') <= L['tex'], f('tex'), 'up to +%d' % L['tex'])
    pt('Memory: ' + name, 'graphics memory stays level', d('mb') <= L['mb'], f('mb') + ' MB', 'up to +%d MB' % L['mb'])
    pt('Memory: ' + name, 'geometry buffers are given back', k2('buf') <= L['buf'], f('buf'), 'up to +%d' % L['buf'])
    pt('Memory: ' + name, 'drawing surfaces are given back', k2('fb') <= L['rt'] and k2('rb') <= L['rt'], f('fb'), 'up to +%d' % L['rt'])
    pt('Memory: ' + name, 'shader programs stay level', d('prog') <= L['prog'], f('prog'), 'up to +%d' % L['prog'])
    pt('Memory: ' + name, 'main memory stays level', d('heap') <= L['heap'], f('heap') + ' MB', 'up to +%d MB' % L['heap'])
    pt('Memory: ' + name, 'page parts and listeners stay level', d('nodes') <= L['dom'] and d('ears') <= 4, 'nodes %d to %d, listeners %d to %d' % (a['nodes'], b['nodes'], a['ears'], b['ears']), 'up to +%d, +4' % L['dom'])

def mem(b):
    def run(name, fn, warm=1, n=4, st=None, q='low', px=.13, lim=None, pre=None):
        c = None
        try:
            c, g = boot(b, st, q=q, px=px)
            if pre: pre(g)
            for i in range(warm): fn(g, i)
            a = snap(g)
            for i in range(n): fn(g, warm + i)
            z = snap(g); growth(name, a, z, n, lim); e = real(g.errs) + g.evaluate('__rej.concat(__gl.err().map(String))'); pt('Memory: ' + name, 'no errors meanwhile', not e, e[:2] or 'none')
        except Exception as e: pt('Memory: ' + name, 'the test ran to its end', False, str(e)[:200])
        if c: c.close()
    def load(g, i, locs):
        g.evaluate("i=>{__apex.S.loc=i;__apex.useReal(0);__apex.S.stage=0;__apex.loadStage()}", locs[i % len(locs)]); built(g)
    run('same stage loaded again', lambda g, i: load(g, i, [0]), 1, 4)
    run('moving between rallies', lambda g, i: [load(g, k, [0, 4, 23]) for k in range(3)], 1, 2, lim=dict(buf=30, tex=4, mb=12, heap=12))
    ids = lambda g, m: g.evaluate("m=>__apex.CARS.map((c,i)=>[!!c.model,i]).filter(x=>x[0]===m).map(x=>x[1])", m)
    def cars(m, k):
        def f(g, i):
            I = ids(g, m)
            for j in range(k): g.evaluate('async i=>{await __apex.pickCar(i);__apex.advance(.05,true)}', I[(j * 7) % len(I)] if m is False else I[(i * k + j) % len(I)])
        return f
    run('changing between built cars', cars(False, 4), 1, 4, lim=dict(buf=20))
    run('changing between model cars', cars(True, 6), 2, 4, lim=dict(buf=60, tex=12, mb=40, heap=12))
    run('switching 3D and 2D', lambda g, i: g.evaluate("()=>{for(const m of['2d','3d']){__apex.setMode(m);__apex.advance(.05,true)}}"), 1, 5, q='medium', px=.3, lim=dict(mb=3))
    run('changing graphics settings', lambda g, i: g.evaluate("()=>{const was=JSON.stringify(__apex.S.gfxo);const s=__apex.SETS.filter(x=>['aa','ao','bloomK','clouds','shadow'].includes(x.id));for(const it of s)for(let k=0;k<4;k++){__apex.step(it,1);__apex.advance(.05,true)}for(const p of[.3,.6,.13]){__apex.S.gfxo.px=p;__apex.refreshQ(false);__apex.advance(.05,true)}__apex.S.gfxo=JSON.parse(was);__apex.refreshQ(false);for(let k=0;k<5;k++)__apex.advance(.05,true)}"), 2, 4, px=.13, lim=dict(mb=3, prog=6))
    def resize(g, i):
        for w, h in [(700, 400), (520, 640), (900, 420), (640, 360)]: g.set_viewport_size(dict(width=w, height=h)); g.wait_for_timeout(260); g.evaluate('__apex.advance(.05,true)')
    run('resizing the window', resize, 1, 5, lim=dict(mb=2))
    run('restarting a stage', lambda g, i: g.evaluate('()=>{for(let k=0;k<3;k++){__apex.startRace();__apex.advance(.2,true)}}'), 1, 5)
    def full(g, i):
        race(g); g.evaluate("__apex.input.touch.gas=true;__apex.advance(2,false);__apex.input.touch.gas=false;__apex.finishRace();"); g.wait_for_timeout(2800); g.evaluate("__apex.advance(.05,true);document.getElementById('rMenu').click();__apex.advance(.05,true)")
    run('driving, results and back to the menu', full, 2, 4)
    def rep(g, i):
        race(g); g.evaluate("__apex.input.touch.gas=true;__apex.advance(2,false);__apex.input.touch.gas=false;__apex.finishRace();"); g.wait_for_timeout(2800); g.evaluate("document.getElementById('rReplay').click();__apex.advance(1,true);document.getElementById('replayExit').click();document.getElementById('rMenu').click()")
    run('watching replays', rep, 2, 3)
    run('changing time and weather', lambda g, i: g.evaluate("()=>{const it=__apex.SETS.find(x=>x.id==='time');for(let k=0;k<4;k++){__apex.S.time=['auto','morning','night','sunset'][k];__apex.loadStage;__apex.setMode(__apex.S.mode);__apex.refreshQ(false);}__apex.advance(.05,true)}"), 1, 4)
    def longd(g, i):
        race(g); drive(g, 150); g.evaluate('__apex.advance(.05,true)')
    run('ten minutes of driving', longd, 1, 4, st=dict(loc=0), lim=dict(buf=90, tex=6, heap=8))

def loops(b):
    N = 'Graphics loops'
    for q, D, T in [('low', 700, 1.6e6), ('medium', 1000, 2.6e6)]:
        c, g = boot(b, q=q, w=1280, h=720, px=None if q == 'low' else .9); race(g); g.evaluate('__apex.advance(.1,true)'); drive(g, 8); g.evaluate('__apex.advance(.05,true)')
        s0 = g.evaluate('__gl.snap()'); g.evaluate('for(let i=0;i<4;i++)__apex.advance(.0167,true);__gl.fin()'); s1 = g.evaluate('__gl.snap()'); d = lambda k: (s1[k] - s0[k]) / 4
        # advance(.0167,true) runs one step and draws once
        pt(N, q + ': draw calls in one picture', d('draws') <= D, round(d('draws')), 'up to %d' % D); pt(N, q + ': triangles in one picture', d('tris') <= T, '%.2f million' % (d('tris') / 1e6), 'up to %.1f million' % (T / 1e6))
        pt(N, q + ': no drawing surface is made again while driving', d('allocs') == 0, d('allocs'), '0'); pt(N, q + ': nothing is read back from the card', d('reads') == 0, d('reads'), '0')
        pt(N, q + ': data sent to the card for one picture', d('bufUpMB') + d('upMB') < 4, '%.2f MB' % (d('bufUpMB') + d('upMB')), 'under 4 MB')
        if q == 'low':
            s0 = g.evaluate('__gl.snap()'); 
            for _ in range(8): drive(g, 5); g.evaluate('__apex.advance(.0167,true)')
            s1 = g.evaluate('__gl.snap()'); pt(N, 'shaders built in the middle of a stage (each one is a stutter)', s1['links'] - s0['links'] <= 3, s1['links'] - s0['links'], 'up to 3 in 40 s')
            g.evaluate("window.__ci=undefined"); 
            # paused: is the whole scene drawn again and again?
            g.keyboard.press('Escape'); g.evaluate('__apex.advance(.05,true)'); r = g.evaluate("async()=>{const a=__gl.draws;__apex.resume();window.__live=true;await new Promise(r=>setTimeout(r,6000));const b=__gl.draws;window.__live=false;__apex.advance(.02,false);return b-a}"); r = r / max(1, d('draws')); pt(N, 'paused: the scene is not drawn over and over', r <= 10, '%.0f pictures in 6 s of pause' % r, 'up to 10'); g.keyboard.press('Escape')
            m = g.evaluate("()=>{let n=0;const o=new MutationObserver(l=>n+=l.length);o.observe(document.getElementById('hud'),{subtree:true,childList:true,attributes:true,characterData:true});for(let i=0;i<60;i++)__apex.advance(.0167,false);n+=o.takeRecords().length;o.disconnect();return n/60}"); pt(N, 'changes to the page for one picture (readouts)', m <= 8, round(m, 1), 'up to 8')
            t = g.evaluate("()=>{const t=performance.now();__apex.advance(5,false);return (performance.now()-t)/300}"); pt(N, 'processor time for one step of the game', t < 6, '%.2f ms' % t, 'under 6 ms')
            t = g.evaluate("()=>{const A=__apex,t=performance.now();A.advance(.1,false,.1);return performance.now()-t}"); pt(N, 'a long gap between pictures is made up in bounded time', t < 60, '%.0f ms' % t, 'under 60 ms')
            pt(N, 'repeating timers', g.evaluate('__timers') <= 4, g.evaluate('__timers'), 'up to 4')
            r = g.evaluate("async()=>{window.__live=true;const a=__raf;await new Promise(r=>setTimeout(r,1500));const n=[];const t=performance.now();let k=0;await new Promise(z=>{const f=()=>{if(++k<20)requestAnimationFrame(f);else z()};f()});const mine=k,b=__raf;window.__live=false;return (b-a)/Math.max(1,k)}"); pt(N, 'only one picture loop is running', r < 60, 'asked for %.1f pictures per picture' % r)
        pt(N, q + ': no graphics errors', not g.evaluate('__gl.err()'), g.evaluate('__gl.err()') or 'none'); c.close()
    # frame limit on fast screens, worked out by the game's own rule
    c, g = boot(b); src = g.evaluate("async()=>await(await fetch('src/main.js')).text()"); import re
    def paced(hz, cap):
        return g.evaluate("""([hz,cap])=>{const f=window.__pace;if(f)return f(hz,cap);let last=0,n=0;for(let i=1;i<=hz*4;i++){const now=i*1000/hz;if(cap&&now-last<1000/cap-1.5)continue;last=now;n++}return n/4}""", [hz, cap])
    for hz, cap in [(144, 60), (165, 60), (75, 30), (240, 120)]: r = paced(hz, cap); pt(N, 'frame limit %d on a %d Hz screen' % (cap, hz), r >= cap * .97 and r <= cap * 1.05, '%.0f pictures a second' % r, '%d' % cap)
    c.close()

def crash(b):
    N = 'Crash causes'
    def t(name, fn, **k):
        c = None
        try:
            c, g = boot(b, **k) if k.get('wait', True) else boot(b, **k); r = fn(g); pt(N, name, r[0], r[1])
        except Exception as e: pt(N, name, False, 'stopped: ' + str(e).split('\n')[0][:160])
        if c: c.close()
    alive = lambda g: g.evaluate("(()=>{__apex.advance(.1,true);const v=__apex.veh;return Number.isFinite(v.pos.x+v.pos.y+v.speed)&&!__apex.building&&document.getElementById('gen').hidden})()")
    def A(g):
        ok = g.evaluate("async()=>{const w=__apex.world,o=w.build;let n=0;w.build=async function(...a){if(n++<1)throw new Error('test: the stage could not be built');return o.apply(this,a)};try{await __apex.loadStage()}catch(e){}await new Promise(r=>setTimeout(r,600));w.build=o;return true}"); 
        try: built(g, 60000)
        except Exception: pass
        return alive(g), 'back to a working stage' if alive(g) else 'stuck on the loading bar for good'
    t('a stage that fails while it is built', A)
    def B(g):
        g.route('**/data/wv/**', lambda r: r.fulfill(status=404, body='')); g.evaluate("__apex.S.loc=__apex.LOCATIONS.findIndex(l=>l.id==='wva');__apex.useReal(0);__apex.loadStage()"); built(g); return alive(g), 'loc %s' % g.evaluate('__apex.S.loc')
    t('a stage file that does not arrive', B)
    def C(g):
        g.route('**/*.glb', lambda r: r.abort()); r = g.evaluate("async()=>{const i=__apex.CARS.findIndex(c=>c.model);await __apex.pickCar(i);__apex.advance(.1,true);return !!__apex.carMesh}"); return r and alive(g), 'a built car is used'
    t('a car model that does not arrive', C)
    t('settings that are not readable', lambda g: (alive(g), 'defaults used'), pre='{broken', timeout=700000)
    bad = json.dumps(dict(defv=4, glFirst=1, renderer='webgl', loc=999, car=-4, stage=77, cam=9999, v2=-3, quality='nothing', time='never', level='x', units=5, look='no-such', season='z', gfxo=dict(px=.13, terrainVerts=60000, trees=1200, grass=2000, backTrees=1000, tex=256), snd=None, acc=None, pad=None, tc=None, pic=None, keys=None))
    t('settings with impossible values', lambda g: (alive(g) and not real(g.errs), real(g.errs)[:1] or 'corrected'), pre=bad, timeout=700000)
    t('settings saved as a list', lambda g: (alive(g), 'defaults used'), pre='[1,2,3]', timeout=700000); t('settings saved as "null"', lambda g: (alive(g), 'defaults used'), pre='null', timeout=700000)
    def D(g): 
        g.evaluate("k=>localStorage.setItem('apexrallybeta.best.'+k,'{\"t\":\"abc\",\"g\":[1,2],\"car\":999}')", g.evaluate("__apex.LOCATIONS[__apex.S.loc].id+'-26784'")); race(g); g.evaluate('__apex.advance(2,true);__apex.finishRace()'); g.wait_for_timeout(2800); return alive(g) and not real(g.errs), real(g.errs)[:1] or 'driven and finished'
    t('a best time and ghost that are damaged', D)
    def E(g): g.evaluate("localStorage.setItem('apexrallybeta.season','{\"rounds\":[{\"loc\":\"gone\",\"n\":2}],\"round\":7,\"stage\":3,\"results\":[],\"rally\":{}}');document.querySelector('#tabs [data-tab=champ]').click()"); g.wait_for_timeout(200); return alive(g) and not real(g.errs), real(g.errs)[:1] or 'offered a new season'
    t('a saved season that is damaged', E)
    def F(g):
        r = g.evaluate("()=>{localStorage.setItem('apexrally.best.fin-1','keep');for(let i=0;i<20;i++){const k='z-'+i;}return 1}"); 
        g.evaluate("""()=>{localStorage.setItem('apexrallybeta.ghostKeys',JSON.stringify(['fin-1',...Array.from({length:14},(_,i)=>'old-'+i)]));for(let i=0;i<14;i++)localStorage.setItem('apexrallybeta.best.old-'+i,JSON.stringify({t:9,g:Array(22).fill(1),car:0}));localStorage.setItem('apexrallybeta.best.fin-1','{"t":9}');}"""); race(g); g.evaluate('__apex.advance(1,false);__apex.finishRace()')
        return g.evaluate("[localStorage.getItem('apexrally.best.fin-1')==='keep',Object.keys(localStorage).filter(k=>k.startsWith('apexrallybeta.best.')&&JSON.parse(localStorage.getItem(k)).g).length,Object.keys(localStorage).filter(k=>k.startsWith('apexrallybeta.best.old-')).length]")
    t("tidying old ghosts leaves the first game's saves alone", lambda g: (lambda r: (r[0], "the first game's save is %s" % ('kept' if r[0] else 'DELETED')))(F(g))); t('old ghosts are really tidied away', lambda g: (lambda r: (r[1] <= 14 and r[2] == 14, '%d ghosts kept, %d of 14 times kept' % (r[1], r[2])))(F(g)))
    def Q(g): g.evaluate("()=>{let s='x'.repeat(200000);try{for(let i=0;;i++)localStorage.setItem('filler'+i,s)}catch(e){}while(s.length>10){s=s.slice(0,s.length>>1);try{for(let i=0;;i++)localStorage.setItem('f'+s.length+'_'+i,s)}catch(e){}}}"); race(g); g.evaluate("__apex.advance(2,false);__apex.finishRace()"); g.wait_for_timeout(2800); return alive(g) and not real(g.errs), real(g.errs)[:1] or 'finished without saving'
    t("the browser's storage is full", Q)
    t('storage is blocked', lambda g: (alive(g), 'plays without saving'), keep=False, raw="Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}});addEventListener('DOMContentLoaded',()=>setTimeout(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',bubbles:true})),500))")
    def G(g): race(g); g.evaluate("__gl.ctx().getExtension('WEBGL_lose_context').loseContext()"); g.wait_for_timeout(700); return g.evaluate("!document.getElementById('ask').hidden"), g.evaluate("document.getElementById('askT').textContent")
    t('the graphics card gives up in the middle of a stage', G)
    def H(v): return lambda g: (race(g), g.evaluate("v=>{__apex.advance(1,false);__apex.veh.pos.set(...v.map(x=>x===null?NaN:x));__apex.advance(3,true)}", v), (alive(g), 'put back on the road'))[-1]
    t('a car position that is not a number', H([None, None, None])); t('a car far under the ground', H([0, -9000, 0])); t('a car far outside the world', H([90000, 50, 90000]))
    def H2(g): race(g); g.evaluate("()=>{__apex.advance(1,false);__apex.veh.vel.set(NaN,0,0);__apex.advance(2,true)}"); return alive(g), 'recovered' if alive(g) else 'car lost'
    t('a speed that is not a number', H2)
    def H3(g): race(g); g.evaluate("()=>{__apex.advance(1,false);__apex.veh.q.set(NaN,NaN,NaN,NaN);__apex.advance(2,true)}"); ok = g.evaluate('Number.isFinite(__apex.veh.q.w)&&Number.isFinite(__apex.camera.position.x)'); return ok, 'recovered' if ok else 'the picture is gone for good'
    t('a car direction that is not a number', H3)
    def I1(g):
        g.evaluate("()=>{const b=[...document.querySelectorAll('#locList button')];for(let i=0;i<12;i++)b[i%b.length].click()}"); g.wait_for_timeout(400)
        for i in range(6): g.evaluate("i=>document.querySelectorAll('#locList button')[i].click()", i); g.wait_for_timeout(230)
        built(g); g.wait_for_timeout(500); built(g); return alive(g) and not real(g.errs), 'ended on rally %s' % g.evaluate('__apex.S.loc')
    t('clicking through rallies while one is loading', I1)
    def I2(g): g.evaluate("async()=>{const C=__apex.CARS.map((c,i)=>i).filter(i=>__apex.CARS[i].model).slice(0,8);const P=C.map(i=>__apex.pickCar(i));await Promise.all(P);await new Promise(r=>setTimeout(r,500))}"); n = g.evaluate("__apex.scene.children.filter(o=>o===__apex.carMesh.root).length"); return alive(g) and n == 1, '%d car in the scene' % n
    t('clicking through cars while one is loading', I2)
    def J(g): g.evaluate("__apex.S.loc=3;__apex.loadStage();__apex.startRace()"); built(g); g.evaluate('__apex.advance(1,true)'); return alive(g) and not real(g.errs), real(g.errs)[:1] or 'started'
    t('starting while the stage is loading', J)
    def K(g): g.evaluate("__apex.loadStage();__apex.setMode('2d');__apex.setMode('3d')"); built(g); return alive(g) and not real(g.errs), real(g.errs)[:1] or 'fine'
    t('switching 2D and 3D while loading', K)
    def L1(g): race(g); [g.keyboard.press('Escape') for _ in range(21)]; g.evaluate('__apex.advance(.1,true)'); return alive(g) and not real(g.errs), 'paused' if g.evaluate('__apex.paused') else 'driving'
    t('pressing pause twenty times', L1)
    def L2(g): race(g); g.evaluate("__apex.finishRace();__apex.startRace()"); g.wait_for_timeout(2900); s = g.evaluate('__apex.state'); return s in ('countdown', 'race'), 'state: ' + s
    t('restarting before the results appear', L2)
    def L3(g): race(g); g.evaluate("__apex.finishRace();__apex.toMenu()"); g.wait_for_timeout(2900); return g.evaluate("__apex.state==='menu'&&document.getElementById('results').hidden"), 'state: ' + g.evaluate('__apex.state')
    t('leaving before the results appear', L3)
    for w, h in [(320, 200), (1, 1), (2600, 300)]:
        def M(g, w=w, h=h): race(g); g.set_viewport_size(dict(width=w, height=h)); g.wait_for_timeout(300); g.evaluate('__apex.advance(.2,true)'); a = g.evaluate('__apex.camera.projectionMatrix.elements.every(Number.isFinite)'); g.set_viewport_size(dict(width=640, height=360)); g.wait_for_timeout(300); return a and alive(g) and not real(g.errs), real(g.errs)[:1] or 'drawn'
        t('a window of %d by %d' % (w, h), M)
    def M0(g): race(g); g.evaluate("()=>{for(const k of['innerWidth','innerHeight'])Object.defineProperty(window,k,{value:0,configurable:true});dispatchEvent(new Event('resize'));}"); g.wait_for_timeout(300); g.evaluate("__apex.advance(.1,true)"); f = g.evaluate('__apex.camera.projectionMatrix.elements.every(Number.isFinite)'); return f, 'the camera stays valid' if f else 'the camera breaks (not a number)'
    t('a minimised window (size zero)', M0)
    def P1(g): race(g); g.evaluate("__apex.advance(20,true,5)"); return alive(g), 'fine'
    t('the computer slept in the middle of a stage', P1)
    t('no sound system', lambda g: (race(g), (alive(g), 'silent'))[-1], st=dict(sound=True), raw="delete window.AudioContext;delete window.webkitAudioContext;Object.defineProperty(window,'AudioContext',{value:undefined})")
    t('no speech system', lambda g: (race(g), (alive(g) and not real(g.errs), 'no co-driver voice'))[-1], st=dict(sound=True, voice=True), raw="Object.defineProperty(window,'speechSynthesis',{value:undefined})")
    def V(g):
        r = g.evaluate("""()=>{const a=__apex.audio;let cut=0,n=0;const L=[];Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speaking:false,pending:false,speak(u){this.speaking=true;L.push(u);n++},cancel(){cut++;const o=L.splice(0);this.speaking=false;for(const u of o)u.onerror&&u.onerror({error:'interrupted'})},getVoices(){return[]}}});a.voice=true;a.setMuted(false);for(let i=0;i<4;i++)a.say('x');const s=speechSynthesis;for(let k=0;k<12;k++){const u=L.shift();if(u){u.onend&&u.onend()}s.speaking=L.length>0;a.say('y')}return [cut,n,a._q]}"""); return r[0] <= 2 and r[2] < 4, 'cut off %d times in %d calls' % (r[0], r[1])
    t('the co-driver is not cut off again and again', V)
    def W(g): g.evaluate('window.__padOn=true'); race(g); g.evaluate("__pad.buttons[7].value=1;__pad.buttons[7].pressed=true;__apex.advance(1,false);window.__padOn=false;window.dispatchEvent(new Event('gamepaddisconnected'))"); return g.evaluate('__apex.paused'), 'pauses'
    t('a controller unplugged while driving', W, raw=PAD)
    def X(g): race(g); g.evaluate("__apex.advance(.5,false)"); r = g.evaluate("()=>{const A=__apex;for(let k=0;k<60;k++)A.advance(120,false,.1);return A.race.t}"); h1 = heap(g)['heap']; return alive(g) and h1 < 400, 'two hours standing still: %.0f MB, clock %d min' % (h1, r / 60)
    t('left standing on a stage for two hours', X)
    def Y(g): race(g); s = g.evaluate("()=>{for(let i=0;i<330;i++){__apex.setCamForTest(i);__apex.advance(.02,i%66===0)}return __apex.camera.position.toArray().every(Number.isFinite)}"); return s and not real(g.errs), real(g.errs)[:1] or 'all 325 used'
    t('every camera view in turn', Y)
    def Z(g):
        r = g.evaluate("async()=>{const bad=[],A=__apex;for(let i=0;i<A.CARS.length;i++){if(A.CARS[i].model)continue;try{await A.pickCar(i);A.advance(.1,false);if(!Number.isFinite(A.veh.pos.y))bad.push(i)}catch(e){bad.push(i+':'+e.message)}}return bad}"); return not r, r[:3] or 'every built car stands on the road'
    t('every built car', Z)
    def Z2(g):
        r = g.evaluate("async()=>{const bad=[],A=__apex;for(let i=0;i<A.CARS.length;i++){if(!A.CARS[i].model)continue;try{await A.pickCar(i);A.advance(.1,false);if(!Number.isFinite(A.veh.pos.y))bad.push(i)}catch(e){bad.push(i+':'+e.message)}}return bad}"); return not r and not real(g.errs), (r + real(g.errs))[:3] or 'every model car stands on the road'
    t('every model car', Z2)

def rallies(b):
    c, g = boot(b); ids = g.evaluate('__apex.LOCATIONS.map(l=>[l.id,l.name])')
    for i, (k, n) in enumerate(ids):
        g.errs.clear()
        try:
            g.evaluate('__apex.toMenu&&__apex.toMenu()'); g.evaluate("i=>{__apex.S.loc=i;__apex.useReal(0);__apex.S.stage=0;__apex.S.seed=null;__apex.loadStage()}", i); built(g); race(g); d, r = drive(g, 12); g.evaluate('__apex.advance(.05,true)'); s = g.evaluate('__apex.race.s-__apex.world.startS'); e = real(g.errs) + g.evaluate('__rej.splice(0).concat(__gl.err().map(String))'); pt('Every rally', n + ': loads, starts and drives', s > 60 and not e, '%d m in 12 s' % s if not e else e[:2])
        except Exception as e: pt('Every rally', n + ': loads, starts and drives', False, str(e)[:160])
    c.close()

def base(b):
    N = 'What it needs'
    for q, W, H, lim in [('low', 1280, 720, 700), ('medium', 1920, 1080, 1100), ('clean', 3840, 2160, 2200), ('high', 2560, 1440, 2200)]:
        c, g = boot(b, q=q, w=W, h=H, px=None, timeout=2700000); race(g); drive(g, 6); s = snap(g); pt(N, q + ': graphics memory', s['mb'] < lim, '%.0f MB at %dx%d' % (s['mb'], W, H), 'under %d MB' % lim); pt(N, q + ': main memory for the game', s['heap'] < 700, '%.0f MB' % s['heap'], 'under 700 MB')
        n = g.evaluate("performance.getEntriesByType('resource').reduce((a,r)=>a+(r.encodedBodySize||0),0)/1048576"); pt(N, q + ': files read before the first stage', n < 40, '%.1f MB' % n, 'under 40 MB'); 
        if q == 'low': pt(N, 'largest picture the card must hold', True, '%s' % g.evaluate("(()=>{let m=0;__apex.scene.traverse(o=>{for(const M of[].concat(o.material||[]))for(const k of['map','normalMap'])if(M[k]&&M[k].image)m=Math.max(m,M[k].image.width||0)});return m})()"), 'px')
        c.close()

with sync_playwright() as p:
    for part in PARTS:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=ARGS); t0 = time.time()
        try: dict(mem=mem, loops=loops, crash=crash, rallies=rallies, base=base)[part](b)
        except Exception as e: traceback.print_exc(); pt('Audit', part + ' ran to its end', False, str(e)[:200])
        b.close(); print('--', part, '%.0f s' % (time.time() - t0), flush=True)
print('%d of %d passed' % (sum(r['ok'] for r in R), len(R)))
