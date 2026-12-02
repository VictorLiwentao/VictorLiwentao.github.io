"""Assemble index.html from scripts/src: template.html + style.css + the JS modules in name order.
Run from the illinois-simulator folder: python3 scripts/build.py"""
import os
here = os.path.dirname(os.path.abspath(__file__))
src = os.path.join(here, 'src')
js = '\n'.join(open(os.path.join(src, f)).read() for f in sorted(os.listdir(src)) if f.endswith('.js'))
css = open(os.path.join(src, 'style.css')).read()
page = open(os.path.join(src, 'template.html')).read()
page = page.replace('/*CSS*/', css).replace('/*JS*/', "(() => {\n'use strict';\n" + js + "\n})();")
out = os.path.join(here, '..', 'index.html')
open(out, 'w').write(page)
print('wrote', os.path.normpath(out), len(page) // 1024, 'KB')
