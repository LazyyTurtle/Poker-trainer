"""dist/ -> pwa/: the same app with its own icon, full screen and offline copy."""
import os,shutil,json,hashlib,glob
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/';O=R+'pwa/'
shutil.rmtree(O,ignore_errors=True);shutil.copytree(R+'dist',O);os.makedirs(O+'icons');shutil.copytree(R+'pwa-src/fonts',O+'fonts')
shutil.copy(R+'pwa-src/pwa.js',O)
for s in(180,192,512): shutil.copy(f'{R}pwa-src/icons/icon-{s}.png',O+'icons')  # drawn by tools/icons.js
h=open(O+'index.html').read()
import re
h=re.sub(r'<link rel="stylesheet" href="https://fonts[^>]*>\n','',h);h=re.sub(r'<meta name="claude:search"[^>]*>\n','',h)
h=h.replace('initial-scale=1"','initial-scale=1,viewport-fit=cover"').replace('<link rel="stylesheet" href="style.css">','''<meta name="description" content="Practise 6-max poker hands against solver answers and see where you lose the most.">
<meta name="theme-color" content="#0F2E33">
<meta name="robots" content="noindex">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="GTO Trainer">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="icon" type="image/png" href="icons/icon-192.png">
<link rel="stylesheet" href="style.css">''').replace('<script src="logic.js">','<script src="pwa.js"></script>\n<script src="logic.js">')
assert 'viewport-fit' in h and 'googleapis' not in h
open(O+'index.html','w').write(h)
c=''.join(f'@font-face{{font-family:Barlow;src:url(fonts/barlow-{w}.woff2) format("woff2");font-weight:{w};font-display:swap}}\n' for w in(500,600,700))
c+=open(O+'style.css').read()+'''html{background:var(--bg)}body{-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%}
#app{padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
/* iOS blurs whatever sits near the status bar in a home screen app, unless a solid full-width fixed bar is there. This is that bar, and it keeps the text below it. */
:root{--gap:20px}@media (max-height:700px){:root{--gap:10px}}
@media (display-mode:standalone){body::before{content:"";position:fixed;z-index:10;top:0;left:0;right:0;height:calc(env(safe-area-inset-top) + var(--gap));background-color:var(--bg)}#app{padding-top:calc(env(safe-area-inset-top) + var(--gap))}}
.install{margin-bottom:12px;flex:none;line-height:1.45}.install b{color:var(--ink)}
'''
open(O+'style.css','w').write(c)
json.dump({"name":"GTO Trainer","short_name":"GTO Trainer","description":"Practise 6-max poker hands against solver answers.","id":"./","start_url":"./","scope":"./","display":"standalone","background_color":"#0F2E33","theme_color":"#0F2E33","icons":[{"src":f"icons/icon-{s}.png","sizes":f"{s}x{s}","type":"image/png"} for s in(192,512)]},open(O+'manifest.webmanifest','w'),indent=1)
F=sorted(os.path.relpath(f,O) for f in glob.glob(O+'**/*',recursive=True) if os.path.isfile(f))
v=hashlib.sha256(b''.join(f.encode()+open(O+f,'rb').read() for f in F)).hexdigest()[:10]
F=['./']+[f for f in F if f!='index.html' and 'LICENSE' not in f]
s=open(R+'pwa-src/sw.js').read().replace('__VERSION__',v).replace('__FILES__',json.dumps(F));open(O+'sw.js','w').write(s);print(v,len(F),'files')
