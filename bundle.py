from pathlib import Path
import re
root=Path(__file__).resolve().parent
s=(root/'index.html').read_text().replace('<link rel="stylesheet" href="studio.css">','<style>'+ (root/'studio.css').read_text()+'</style>')
def inline(m):
 name=m[1]
 note='/*\n'+(root/(name[:-3]+'-LICENSE.txt')).read_text()+'\n*/\n' if 'muxer' in name else ''
 return '<script>\n'+note+(root/name).read_text()+'\n</script>'
s=re.sub(r'<script src="(.+?)"></script>',inline,s)
assert '<script src=' not in s
(root/'DanceShader.html').write_text(s)
