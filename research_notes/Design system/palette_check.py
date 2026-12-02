"""Contrast + colour-vision-deficiency check for the Renaissance design tokens.

Run:  python3 -I palette_check.py
- WCAG 2.x relative-luminance contrast ratio.
- CVD simulation: Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear sRGB.
- Colour difference: Euclidean distance in OKLab x 100 (~ "dE"); >= ~10 reads as clearly different
  for line art, < 5 is risky.  Thresholds are a rule of thumb, not a standard.
"""
import math

def hx(h): h = h.lstrip('#'); return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def unlin(c): c = max(0, min(1, c)); return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
def lum(h): r, g, b = [lin(c) for c in hx(h)]; return 0.2126 * r + 0.7152 * g + 0.0722 * b
def cr(a, b): la, lb = lum(a), lum(b); return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
def mix(a, b, t): A, B = hx(a), hx(b); return '#' + ''.join('%02x' % round((A[i] * (1 - t) + B[i] * t) * 255) for i in range(3))

M = {
    'protan': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    'deutan': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    'tritan': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
}
def sim(h, k):
    v = [lin(c) for c in hx(h)]; m = M[k]
    o = [sum(m[i][j] * v[j] for j in range(3)) for i in range(3)]
    return '#' + ''.join('%02x' % round(unlin(c) * 255) for c in o)

def oklab(h):
    r, g, b = [lin(c) for c in hx(h)]
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = [x ** (1 / 3) for x in (l, m, s)]
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)
def dE(a, b): return 100 * math.dist(oklab(a), oklab(b))

ATELIER = dict(s0='#0F0E0D', s1='#161513', s2='#1E1C1A', s3='#282523', s4='#34302C',
               t1='#EDE7DC', t2='#ABA294', t3='#948C80',
               sang='#B94A31', sangt='#E27A5F', inst='#5CC6B4', gilt='#D9B26F',
               ok='#7DBF7F', warn='#E3A94B', danger='#FF4F7B',
               X='#F0645A', Y='#B8DC6A', Z='#5B92F2', on='#FFF7EE')
CODEX = dict(s0='#EFE7D7', s1='#E9E0CD', s2='#F6F1E6', s3='#FCFAF4', s4='#DED2BB',
             t1='#2A2119', t2='#5A4D3F', t3='#6A5D50',
             sang='#A8432D', sangt='#9A3B26', inst='#1D6B60', gilt='#86611C',
             ok='#336C33', warn='#84530A', danger='#B01E4A',
             X='#CC4E3E', Y='#355F17', Z='#3B66D0', on='#FFF7EE')

for name, t in (('Atelier', ATELIER), ('Codex', CODEX)):
    print('==', name)
    for k in ('t1', 't2', 't3', 'sangt', 'sang', 'inst', 'gilt', 'ok', 'warn', 'danger', 'X', 'Y', 'Z'):
        print(f'{k:6} {t[k]}  ' + '  '.join(f'{s}:{cr(t[k], t[s]):5.2f}' for s in ('s0', 's1', 's2', 's3')))
    print(f"on-sanguine label: {cr(t['on'], t['sang']):.2f}")
    for k in ('normal', 'protan', 'deutan', 'tritan'):
        c = [t[a] for a in 'XYZ'] if k == 'normal' else [sim(t[a], k) for a in 'XYZ']
        print(f'  {k:7} dE XY {dE(c[0], c[1]):5.1f}  XZ {dE(c[0], c[2]):5.1f}  YZ {dE(c[1], c[2]):5.1f}')
